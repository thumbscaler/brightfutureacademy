const asyncHandler = require("express-async-handler");
const Parent = require("../models/Parent");
const Student = require("../models/Student");
const Attendance = require("../models/Attendance");
const Assignment = require("../models/Assignment");
const Exam = require("../models/Exam");
const Result = require("../models/Result");
const Fee = require("../models/Fee");
const Notice = require("../models/Notice");
const Timetable = require("../models/Timetable");
const { streamReportCard } = require("../utils/pdfGenerator");
const { findVerifiedChild } = require("./authController");

async function getMyParentOrThrow(res, userId) {
  const parent = await Parent.findOne({ user: userId }).populate({
    path: "children",
    populate: [
      { path: "user", select: "name email phone profilePicture" },
      { path: "grade", select: "name academicYear" },
      { path: "section", select: "name" },
    ],
  });
  if (!parent) {
    res.status(404);
    throw new Error("Parent profile not found for this account");
  }
  return parent;
}

// @desc    List the logged-in parent's linked children
// @route   GET /api/parent/children
const getChildren = asyncHandler(async (req, res) => {
  const parent = await getMyParentOrThrow(res, req.user._id);
  res.json({ success: true, data: parent.children });
});

// @desc    Link an additional child by GR # + secret key
// @route   POST /api/parent/children
const addChild = asyncHandler(async (req, res) => {
  const { admissionNumber, secretKey } = req.body;
  const student = await findVerifiedChild(res, admissionNumber, secretKey);

  const parent = await Parent.findOne({ user: req.user._id });
  if (!parent.children.some((id) => id.toString() === student._id.toString())) {
    parent.children.push(student._id);
    await parent.save();
  }

  const updated = await getMyParentOrThrow(res, req.user._id);
  res.json({ success: true, data: updated.children });
});

// @desc    Dashboard summary for one linked child
// @route   GET /api/parent/children/:childId/dashboard
const getChildDashboard = asyncHandler(async (req, res) => {
  const student = req.student;

  const [attendanceRecords, upcomingExams, assignments, fees, notices, timetable] = await Promise.all([
    Attendance.find({ student: student._id }),
    Exam.find({ grade: student.grade, examDate: { $gte: new Date() } }).sort("examDate").limit(5).populate("subject", "name"),
    Assignment.find({ section: student.section, dueDate: { $gte: new Date() } }).sort("dueDate").limit(10).populate("subject", "name"),
    Fee.find({ student: student._id }).sort("-dueDate"),
    Notice.find({
      $or: [{ audience: "all" }, { audience: "parents" }, { audience: "grade", targetGrade: student.grade }],
    })
      .sort("-createdAt")
      .limit(10),
    Timetable.find({ section: student.section }).populate(["periods.subject", "periods.teacher"]),
  ]);

  const present = attendanceRecords.filter((r) => r.status === "present").length;
  const attendancePercentage = attendanceRecords.length
    ? Math.round((present / attendanceRecords.length) * 100)
    : 0;

  const mySubmittedAssignmentIds = new Set(
    assignments
      .filter((a) => a.submissions.some((s) => s.student.toString() === student._id.toString()))
      .map((a) => a._id.toString())
  );
  const pendingAssignments = assignments.filter((a) => !mySubmittedAssignmentIds.has(a._id.toString()));

  const totalDue = fees.reduce((sum, f) => sum + (f.amountDue - f.amountPaid), 0);
  const feeRecords = fees.map((f) => {
    const obj = f.toObject();
    obj.breakdown = f.getBreakdown();
    return obj;
  });

  res.json({
    success: true,
    data: {
      attendancePercentage,
      upcomingExams,
      pendingAssignments,
      feeStatus: { totalOutstanding: totalDue, records: feeRecords },
      notices,
      timetable,
    },
  });
});

// @desc    Full attendance history for one linked child
// @route   GET /api/parent/children/:childId/attendance
const getChildAttendance = asyncHandler(async (req, res) => {
  const records = await Attendance.find({ student: req.student._id }).sort("-date");
  res.json({ success: true, count: records.length, data: records });
});

// @desc    Fee records (with per-invoice breakdown) for one linked child
// @route   GET /api/parent/children/:childId/fees
const getChildFees = asyncHandler(async (req, res) => {
  const fees = await Fee.find({ student: req.student._id }).sort("-dueDate");
  const data = fees.map((f) => {
    const obj = f.toObject();
    obj.breakdown = f.getBreakdown();
    return obj;
  });
  res.json({ success: true, count: data.length, data });
});

// @desc    Homework assigned to one linked child's section, with submission status
// @route   GET /api/parent/children/:childId/homework
const getChildHomework = asyncHandler(async (req, res) => {
  const assignments = await Assignment.find({ section: req.student.section })
    .populate(["subject", { path: "teacher", populate: { path: "user", select: "name" } }])
    .sort("-createdAt");

  const withStatus = assignments.map((a) => {
    const mySubmission = a.submissions.find((s) => s.student.toString() === req.student._id.toString());
    const obj = a.toObject();
    obj.submissions = undefined;
    obj.mySubmission = mySubmission || null;
    return obj;
  });

  res.json({ success: true, count: withStatus.length, data: withStatus });
});

// @desc    Published results for one linked child
// @route   GET /api/parent/children/:childId/results
const getChildResults = asyncHandler(async (req, res) => {
  const results = await Result.find({ student: req.student._id, isPublished: true })
    .populate(["exam", "subject"])
    .sort("-createdAt");
  res.json({ success: true, count: results.length, data: results });
});

// @desc    Download a printable report card for one linked child
// @route   GET /api/parent/children/:childId/report-card/:examId
const downloadChildReportCard = asyncHandler(async (req, res) => {
  const exam = await Exam.findById(req.params.examId);
  const results = await Result.find({
    student: req.student._id,
    exam: req.params.examId,
    isPublished: true,
  }).populate(["subject", "exam"]);

  if (!results.length) {
    res.status(404);
    throw new Error("No published results found for this exam");
  }

  streamReportCard(res, { student: req.student, results, exam });
});

// @desc    Notices relevant to any of the parent's linked children
// @route   GET /api/parent/notices
const getNotices = asyncHandler(async (req, res) => {
  const parent = await getMyParentOrThrow(res, req.user._id);
  const gradeIds = parent.children.map((c) => c.grade?._id).filter(Boolean);

  const notices = await Notice.find({
    $or: [{ audience: "all" }, { audience: "parents" }, { audience: "grade", targetGrade: { $in: gradeIds } }],
  }).sort("-createdAt");

  res.json({ success: true, count: notices.length, data: notices });
});

module.exports = {
  getChildren,
  addChild,
  getChildDashboard,
  getChildAttendance,
  getChildFees,
  getChildHomework,
  getChildResults,
  downloadChildReportCard,
  getNotices,
};
