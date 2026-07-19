const Fee = require("../models/Fee");
const Student = require("../models/Student");
const Grade = require("../models/Grade");
const Notice = require("../models/Notice");
const { LATE_FEE_AFTER_15TH, LATE_FEE_AFTER_MONTH_END } = require("./constants");

function currentMonthKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function monthEndDate(monthKey) {
  const [year, month] = monthKey.split("-").map(Number);
  return new Date(year, month, 0, 23, 59, 59); // last day of `month` (1-indexed)
}

function fifteenthOfMonth(monthKey) {
  const [year, month] = monthKey.split("-").map(Number);
  return new Date(year, month - 1, 15);
}

// Creates a Fee invoice for every active student for the given month (defaults to
// the current month), skipping students who already have one for that month.
async function generateMonthlyFees(monthKey = currentMonthKey()) {
  const students = await Student.find({ status: "active" }).populate("grade");
  const dueDate = fifteenthOfMonth(monthKey);
  let created = 0;

  for (const student of students) {
    if (!student.grade) continue; // can't bill a student with no grade assigned yet

    const exists = await Fee.findOne({ student: student._id, month: monthKey });
    if (exists) continue;

    const invoiceNumber = `INV-${monthKey}-${student.admissionNumber}`;
    const baseAmount = student.grade.monthlyFee;

    await Fee.create({
      student: student._id,
      academicYear: student.grade.academicYear,
      month: monthKey,
      invoiceNumber,
      baseAmount,
      amountDue: baseAmount,
      dueDate,
      status: "pending",
    });
    created += 1;
  }

  return { monthKey, created, totalStudents: students.length };
}

// Applies the two-stage late fee: +100 once past the 15th, an additional +200
// (300 total) once the invoice's month has fully ended. Idempotent — safe to run daily.
async function applyLateFees(referenceDate = new Date()) {
  const unpaidFees = await Fee.find({ status: { $in: ["pending", "partial", "overdue"] } });
  let stage1Applied = 0;
  let stage2Applied = 0;

  for (const fee of unpaidFees) {
    const due = fifteenthOfMonth(fee.month);
    const monthEnd = monthEndDate(fee.month);
    let changed = false;

    if (fee.lateFeeStage < 1 && referenceDate > due) {
      fee.lateFee += LATE_FEE_AFTER_15TH;
      fee.lateFeeStage = 1;
      changed = true;
      stage1Applied += 1;
    }

    if (fee.lateFeeStage < 2 && referenceDate > monthEnd) {
      fee.lateFee += LATE_FEE_AFTER_MONTH_END;
      fee.lateFeeStage = 2;
      changed = true;
      stage2Applied += 1;
    }

    if (changed) {
      fee.recomputeAmountDue();
      fee.recomputeStatus();
      await fee.save();
    }
  }

  return { checked: unpaidFees.length, stage1Applied, stage2Applied };
}

// Adds a one-off additional fee to every active student in a grade/section (or a single
// student) for the current month's invoice, creating the invoice first if it doesn't exist
// yet, and posts a Notice announcing it.
async function addAdditionalFee({ label, amount, gradeId, sectionId, studentId, addedBy }) {
  const monthKey = currentMonthKey();
  const filter = { status: "active" };
  if (studentId) filter._id = studentId;
  if (gradeId) filter.grade = gradeId;
  if (sectionId) filter.section = sectionId;

  const students = await Student.find(filter).populate("grade");
  let affected = 0;

  for (const student of students) {
    let fee = await Fee.findOne({ student: student._id, month: monthKey });

    if (!fee) {
      if (!student.grade) continue;
      fee = new Fee({
        student: student._id,
        academicYear: student.grade.academicYear,
        month: monthKey,
        invoiceNumber: `INV-${monthKey}-${student.admissionNumber}`,
        baseAmount: student.grade.monthlyFee,
        amountDue: student.grade.monthlyFee,
        dueDate: fifteenthOfMonth(monthKey),
        status: "pending",
      });
    }

    fee.additionalFees.push({ label, amount, addedBy });
    fee.recomputeAmountDue();
    // A newly added charge can push an already-"paid" invoice back into partial/pending —
    // this is exactly what makes the student show up as owing money for the new fee.
    fee.recomputeStatus();
    await fee.save();
    affected += 1;
  }

  if (affected > 0) {
    await Notice.create({
      title: `New fee added: ${label}`,
      content: `An additional fee of Rs. ${amount} ("${label}") has been added to this month's invoice.`,
      audience: gradeId ? "grade" : "students",
      targetGrade: gradeId || undefined,
      postedBy: addedBy,
    });
  }

  return { affected, monthKey };
}

module.exports = {
  currentMonthKey,
  monthEndDate,
  fifteenthOfMonth,
  generateMonthlyFees,
  applyLateFees,
  addAdditionalFee,
};
