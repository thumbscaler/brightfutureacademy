const asyncHandler = require("express-async-handler");
const Fee = require("../../models/Fee");
const { generateMonthlyFees, applyLateFees, addAdditionalFee, currentMonthKey } = require("../../utils/feeEngine");

const populate = [
  {
    path: "student",
    populate: [
      { path: "user", select: "name email" },
      { path: "grade", select: "name" },
      { path: "section", select: "name" },
    ],
  },
];

// Attaches the per-item paid/unpaid breakdown so the UI can show exactly which
// charges (monthly fee, late fee, each additional fee) are still owed.
function withBreakdown(fee) {
  const obj = fee.toObject();
  obj.breakdown = fee.getBreakdown();
  return obj;
}

// @desc    List fee invoices — search by student name/admission number, filter by month/status
// @route   GET /api/management/fees
const getFees = asyncHandler(async (req, res) => {
  const { search, month, status } = req.query;
  let fees = await Fee.find(month ? { month } : {})
    .populate(populate)
    .sort("-createdAt");

  if (status) fees = fees.filter((f) => f.status === status);

  if (search) {
    const term = search.toLowerCase();
    fees = fees.filter(
      (f) =>
        f.student?.user?.name?.toLowerCase().includes(term) ||
        f.student?.admissionNumber?.toLowerCase().includes(term) ||
        f.invoiceNumber.toLowerCase().includes(term)
    );
  }

  res.json({ success: true, count: fees.length, data: fees.map(withBreakdown) });
});

// @desc    Get a single fee invoice
// @route   GET /api/management/fees/:id
const getFee = asyncHandler(async (req, res) => {
  const fee = await Fee.findById(req.params.id).populate(populate);
  if (!fee) {
    res.status(404);
    throw new Error("Fee record not found");
  }
  res.json({ success: true, data: withBreakdown(fee) });
});

// @desc    Generate this month's (or a specified month's) fee invoices for every active student
// @route   POST /api/management/fees/generate
// @body    { month? } -- "YYYY-MM", defaults to the current month
const generateFees = asyncHandler(async (req, res) => {
  const result = await generateMonthlyFees(req.body.month || currentMonthKey());
  res.json({ success: true, message: `${result.created} invoice(s) created for ${result.monthKey}`, data: result });
});

// @desc    Manually run the late-fee sweep (also runs automatically every night)
// @route   POST /api/management/fees/apply-late-fees
const runLateFeeSweep = asyncHandler(async (req, res) => {
  const result = await applyLateFees();
  res.json({ success: true, message: "Late fees checked", data: result });
});

// @desc    Add a one-off additional fee to a student, a whole grade, or a section — announces it via Notice
// @route   POST /api/management/fees/additional
// @body    { label, amount, studentId? | gradeId? | sectionId? }
const createAdditionalFee = asyncHandler(async (req, res) => {
  const { label, amount, studentId, gradeId, sectionId } = req.body;
  if (!label || !amount) {
    res.status(400);
    throw new Error("label and amount are required");
  }
  if (!studentId && !gradeId && !sectionId) {
    res.status(400);
    throw new Error("One of studentId, gradeId, or sectionId is required");
  }

  const result = await addAdditionalFee({
    label,
    amount: Number(amount),
    studentId,
    gradeId,
    sectionId,
    addedBy: req.user._id,
  });
  res.json({ success: true, message: `Additional fee applied to ${result.affected} student(s)`, data: result });
});

// @desc    Record a payment against a fee invoice
// @route   PATCH /api/management/fees/:id/payment
const recordPayment = asyncHandler(async (req, res) => {
  const { amountPaid, paymentMethod } = req.body;
  const fee = await Fee.findById(req.params.id);
  if (!fee) {
    res.status(404);
    throw new Error("Fee record not found");
  }

  fee.amountPaid += Number(amountPaid) || 0;
  fee.paymentMethod = paymentMethod || fee.paymentMethod;
  fee.paidDate = new Date();
  fee.recomputeStatus();

  await fee.save();
  res.json({ success: true, data: withBreakdown(fee) });
});

// @desc    Mark a fee invoice fully paid in one step (search result "mark as paid" action)
// @route   PATCH /api/management/fees/:id/mark-paid
const markPaid = asyncHandler(async (req, res) => {
  const fee = await Fee.findById(req.params.id);
  if (!fee) {
    res.status(404);
    throw new Error("Fee record not found");
  }
  fee.amountPaid = fee.amountDue;
  fee.status = "paid";
  fee.paidDate = new Date();
  if (req.body.paymentMethod) fee.paymentMethod = req.body.paymentMethod;
  await fee.save();
  res.json({ success: true, data: withBreakdown(fee) });
});

// @desc    Update a fee record's fields
// @route   PUT /api/management/fees/:id
const updateFee = asyncHandler(async (req, res) => {
  const fee = await Fee.findById(req.params.id);
  if (!fee) {
    res.status(404);
    throw new Error("Fee record not found");
  }
  Object.assign(fee, req.body);
  fee.recomputeAmountDue();
  fee.recomputeStatus();
  await fee.save();
  res.json({ success: true, data: withBreakdown(fee) });
});

// @desc    Delete a fee record
// @route   DELETE /api/management/fees/:id
const deleteFee = asyncHandler(async (req, res) => {
  const fee = await Fee.findByIdAndDelete(req.params.id);
  if (!fee) {
    res.status(404);
    throw new Error("Fee record not found");
  }
  res.json({ success: true, message: "Fee record deleted" });
});

module.exports = {
  getFees,
  getFee,
  generateFees,
  runLateFeeSweep,
  createAdditionalFee,
  recordPayment,
  markPaid,
  updateFee,
  deleteFee,
};
