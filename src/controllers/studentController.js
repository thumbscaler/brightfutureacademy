const asyncHandler = require("express-async-handler");
const Student = require("../models/Student");
const User = require("../models/User");
const Attendance = require("../models/Attendance");
const Assignment = require("../models/Assignment");
const Exam = require("../models/Exam");
const Result = require("../models/Result");
const Fee = require("../models/Fee");
const Notice = require("../models/Notice");
const Timetable = require("../models/Timetable");
const { streamAdmitCard, streamReportCard } = require("../utils/pdfGenerator");

async function getStudentProfileOrThrow(userId) {
  const student = await Student.findOne({ user: userId }).populate([
    { path: "user", select: "name email phone profilePicture" },
    { path: "grade", select: "name academicYear" },
    { path: "section", select: "name" },
  ]);
  if (!student) {
    const err = new Error("Student profile not found for this account");
    err.statusCode = 404;
    throw err;
  }
  return student;
}

// @desc    Get the logged-in student's profile
// @route   GET /api/student/profile
const getMyProfile = asyncHandler(async (req, res) => {
  const student = await getStudentProfileOrThrow(req.user._id);
  res.json({ success: true, data: student });
});

// @desc    Update editable profile fields
// @route   PUT /api/student/profile
const updateMyProfile = asyncHandler(async (req, res) => {
  const student = await Student.findOne({ user: req.user._id });
  if (!student) {
    res.status(404);
    throw new Error("Student profile not found");
  }

  const { address, bloodGroup, guardianPhone, phone, name } = req.body;
  if (address !== undefined) student.address = address;
  if (bloodGroup !== undefined) student.bloodGroup = bloodGroup;
  if (guardianPhone !== undefined) student.guardian.phone = guardianPhone;
  await student.save();

  if (name || phone) {
    await User.findByIdAndUpdate(req.user._id, {
      ...(name && { name }),
      ...(phone && { phone }),
    });
  }

  const updated = await getStudentProfileOrThrow(req.user._id);
  res.json({ success: true, data: updated });
});

// @desc    Upload/replace profile picture
// @route   POST /api/student/profile/picture
const uploadProfilePicture = asyncHandler(async (req, res) => {
  if (!req.file) {
    res.status(400);
    throw new Error("An image file is required");
  }
  const url = `/uploads/profile-pictures/${req.file.filename}`;
  await User.findByIdAndUpdate(req.user._id, { profilePicture: url });
  res.json({ success: true, data: { profilePicture: url } });
});

// @desc    Dashboard summary: attendance %, upcoming exams, assignments, fee status, notices, timetable
// @route   GET /api/student/dashboard
const getDashboard = asyncHandler(async (req, res) => {
  const student = await Student.findOne({ user: req.user._id });
  if (!student) {
    res.status(404);
    throw new Error("Student profile not found");
  }

  const [attendanceRecords, upcomingExams, assignments, fees, notices, timetable] = await Promise.all([
    Attendance.find({ student: student._id }),
    Exam.find({ grade: student.grade, examDate: { $gte: new Date() } }).sort("examDate").limit(5).populate("subject", "name"),
    Assignment.find({ section: student.section, dueDate: { $gte: new Date() } }).sort("dueDate").limit(10).populate("subject", "name"),
    Fee.find({ student: student._id }).sort("-dueDate"),
    Notice.find({
      $or: [{ audience: "all" }, { audience: "students" }, { audience: "grade", targetGrade: student.grade }],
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

// @desc    Submit/upload an assignment
// @route   POST /api/student/assignments/:id/submit
const submitAssignment = asyncHandler(async (req, res) => {
  if (!req.file) {
    res.status(400);
    throw new Error("A file is required for submission");
  }
  const student = await Student.findOne({ user: req.user._id });
  const assignment = await Assignment.findById(req.params.id);
  if (!assignment) {
    res.status(404);
    throw new Error("Assignment not found");
  }

  const fileUrl = `/uploads/assignments/${req.file.filename}`;
  const existing = assignment.submissions.find((s) => s.student.toString() === student._id.toString());

  if (existing) {
    existing.fileUrl = fileUrl;
    existing.submittedAt = new Date();
  } else {
    assignment.submissions.push({ student: student._id, fileUrl });
  }

  await assignment.save();
  res.json({ success: true, message: "Assignment submitted", data: assignment });
});

// @desc    List assignments for the student's section
// @route   GET /api/student/assignments
const getMyAssignments = asyncHandler(async (req, res) => {
  const student = await Student.findOne({ user: req.user._id });
  const assignments = await Assignment.find({ section: student.section })
    .populate(["subject", { path: "teacher", populate: { path: "user", select: "name" } }])
    .sort("-createdAt");

  const withStatus = assignments.map((a) => {
    const mySubmission = a.submissions.find((s) => s.student.toString() === student._id.toString());
    const obj = a.toObject();
    obj.submissions = undefined;
    obj.mySubmission = mySubmission || null;
    return obj;
  });

  res.json({ success: true, count: withStatus.length, data: withStatus });
});

// @desc    View published results
// @route   GET /api/student/results
const getMyResults = asyncHandler(async (req, res) => {
  const student = await Student.findOne({ user: req.user._id });
  const results = await Result.find({ student: student._id, isPublished: true }).populate(["exam", "subject"]).sort("-createdAt");
  res.json({ success: true, count: results.length, data: results });
});

// @desc    Download admit card for a given exam as PDF
// @route   GET /api/student/admit-card/:examId
const downloadAdmitCard = asyncHandler(async (req, res) => {
  const student = await getStudentProfileOrThrow(req.user._id);
  const exam = await Exam.findById(req.params.examId).populate("subject", "name");
  if (!exam) {
    res.status(404);
    throw new Error("Exam not found");
  }
  streamAdmitCard(res, { student, exam });
});

// @desc    Download a printable report card (all published results for an exam) as PDF
// @route   GET /api/student/report-card/:examId
const downloadReportCard = asyncHandler(async (req, res) => {
  const student = await getStudentProfileOrThrow(req.user._id);
  const exam = await Exam.findById(req.params.examId);
  const results = await Result.find({ student: student._id, exam: req.params.examId, isPublished: true }).populate([
    "subject",
    "exam",
  ]);

  if (!results.length) {
    res.status(404);
    throw new Error("No published results found for this exam");
  }

  streamReportCard(res, { student, results, exam });
});

// @desc    List uploaded documents/certificates
// @route   GET /api/student/documents
const getMyDocuments = asyncHandler(async (req, res) => {
  const student = await Student.findOne({ user: req.user._id }).select("documents");
  res.json({ success: true, data: student?.documents || [] });
});

module.exports = {
  getMyProfile,
  updateMyProfile,
  uploadProfilePicture,
  getDashboard,
  submitAssignment,
  getMyAssignments,
  getMyResults,
  downloadAdmitCard,
  downloadReportCard,
  getMyDocuments,
};
