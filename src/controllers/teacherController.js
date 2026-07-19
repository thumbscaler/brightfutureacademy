const asyncHandler = require("express-async-handler");
const Teacher = require("../models/Teacher");
const Student = require("../models/Student");
const Attendance = require("../models/Attendance");
const Assignment = require("../models/Assignment");
const Result = require("../models/Result");
const Exam = require("../models/Exam");
const Notice = require("../models/Notice");

async function getTeacherProfileOrThrow(userId) {
  const teacher = await Teacher.findOne({ user: userId }).populate([
    { path: "user", select: "name email phone profilePicture" },
    { path: "subjects", select: "name grade" },
    { path: "sections", populate: { path: "grade", select: "name" } },
  ]);
  if (!teacher) {
    const err = new Error("Teacher profile not found for this account");
    err.statusCode = 404;
    throw err;
  }
  return teacher;
}

// @desc    Get the logged-in teacher's own profile
// @route   GET /api/teacher/profile
const getMyProfile = asyncHandler(async (req, res) => {
  const teacher = await getTeacherProfileOrThrow(req.user._id);
  res.json({ success: true, data: teacher });
});

// @desc    List students in a section the teacher teaches
// @route   GET /api/teacher/students?section=<sectionId>
const getMyStudents = asyncHandler(async (req, res) => {
  const teacher = await Teacher.findOne({ user: req.user._id });
  const sectionIds = req.query.section ? [req.query.section] : teacher.sections;

  const students = await Student.find({ section: { $in: sectionIds }, status: "active" })
    .populate([
      { path: "user", select: "name email profilePicture" },
      { path: "grade", select: "name" },
      { path: "section", select: "name" },
    ])
    .sort("rollNumber");

  res.json({ success: true, count: students.length, data: students });
});

// @desc    Bulk mark attendance for a section on a given date
// @route   POST /api/teacher/attendance
// @body    { section, date, records: [{ student, status, remarks }] }
const markAttendance = asyncHandler(async (req, res) => {
  const teacher = await Teacher.findOne({ user: req.user._id });
  const { section: sectionId, date, records } = req.body;

  if (!sectionId || !date || !Array.isArray(records)) {
    res.status(400);
    throw new Error("section, date, and records[] are required");
  }

  const operations = records.map(({ student, status, remarks }) => ({
    updateOne: {
      filter: { student, date: new Date(date) },
      update: { $set: { section: sectionId, status, remarks, markedBy: teacher._id } },
      upsert: true,
    },
  }));

  await Attendance.bulkWrite(operations);
  res.json({ success: true, message: `Attendance saved for ${records.length} student(s)` });
});

// @desc    View attendance already recorded for a section/date
// @route   GET /api/teacher/attendance?section=&date=
const getAttendanceForClass = asyncHandler(async (req, res) => {
  const { section: sectionId, date } = req.query;
  const filter = {};
  if (sectionId) filter.section = sectionId;
  if (date) filter.date = new Date(date);

  const records = await Attendance.find(filter).populate({
    path: "student",
    populate: { path: "user", select: "name" },
  });
  res.json({ success: true, count: records.length, data: records });
});

// @desc    Create a homework/assignment for a section
// @route   POST /api/teacher/assignments
const createAssignment = asyncHandler(async (req, res) => {
  const teacher = await Teacher.findOne({ user: req.user._id });
  const { title, description, section: sectionId, subject, dueDate } = req.body;

  if (!title || !sectionId || !subject || !dueDate) {
    res.status(400);
    throw new Error("title, section, subject, and dueDate are required");
  }

  const assignment = await Assignment.create({
    title,
    description,
    section: sectionId,
    subject,
    teacher: teacher._id,
    dueDate,
    attachment: req.file ? `/uploads/assignments/${req.file.filename}` : undefined,
  });

  res.status(201).json({ success: true, data: assignment });
});

// @desc    List assignments the teacher has created
// @route   GET /api/teacher/assignments
const getMyAssignments = asyncHandler(async (req, res) => {
  const teacher = await Teacher.findOne({ user: req.user._id });
  const filter = { teacher: teacher._id };
  if (req.query.section) filter.section = req.query.section;

  const assignments = await Assignment.find(filter)
    .populate([{ path: "section", populate: { path: "grade", select: "name" } }, "subject"])
    .populate({ path: "submissions.student", populate: { path: "user", select: "name" } })
    .sort("-createdAt");

  res.json({ success: true, count: assignments.length, data: assignments });
});

// @desc    Grade a student's assignment submission
// @route   PATCH /api/teacher/assignments/:id/grade
// @body    { studentId, grade, feedback }
const gradeSubmission = asyncHandler(async (req, res) => {
  const { studentId, grade, feedback } = req.body;
  const assignment = await Assignment.findById(req.params.id);
  if (!assignment) {
    res.status(404);
    throw new Error("Assignment not found");
  }

  const submission = assignment.submissions.find((s) => s.student.toString() === studentId);
  if (!submission) {
    res.status(404);
    throw new Error("Submission not found for this student");
  }

  submission.grade = grade;
  submission.feedback = feedback;
  await assignment.save();

  res.json({ success: true, data: assignment });
});

// @desc    Delete an assignment created by this teacher
// @route   DELETE /api/teacher/assignments/:id
const deleteAssignment = asyncHandler(async (req, res) => {
  const teacher = await Teacher.findOne({ user: req.user._id });
  const assignment = await Assignment.findOneAndDelete({ _id: req.params.id, teacher: teacher._id });
  if (!assignment) {
    res.status(404);
    throw new Error("Assignment not found");
  }
  res.json({ success: true, message: "Assignment deleted" });
});

function computeGrade(percentage) {
  if (percentage >= 90) return "A+";
  if (percentage >= 80) return "A";
  if (percentage >= 70) return "B";
  if (percentage >= 60) return "C";
  if (percentage >= 50) return "D";
  if (percentage >= 33) return "E";
  return "F";
}

// @desc    List exams for the grades this teacher's sections belong to (used to pick an exam before entering results)
// @route   GET /api/teacher/exams
const getMyExams = asyncHandler(async (req, res) => {
  const teacher = await Teacher.findOne({ user: req.user._id }).populate("sections");
  const gradeIds = [...new Set(teacher.sections.map((s) => s.grade.toString()))];
  const filter = { grade: { $in: gradeIds } };
  if (req.query.grade) filter.grade = req.query.grade;

  const exams = await Exam.find(filter).populate(["grade", "subject"]).sort("-examDate");
  res.json({ success: true, count: exams.length, data: exams });
});

// @desc    Upload/enter exam results for a set of students (bulk)
// @route   POST /api/teacher/results/bulk
// @body    { exam, subject, entries: [{ student, marksObtained, remarks }] }
const uploadResults = asyncHandler(async (req, res) => {
  const { exam: examId, subject: subjectId, entries } = req.body;
  if (!examId || !subjectId || !Array.isArray(entries)) {
    res.status(400);
    throw new Error("exam, subject, and entries[] are required");
  }

  const exam = await Exam.findById(examId);
  if (!exam) {
    res.status(404);
    throw new Error("Exam not found");
  }

  const operations = entries.map(({ student, marksObtained, remarks }) => {
    const percentage = (marksObtained / exam.totalMarks) * 100;
    return {
      updateOne: {
        filter: { student, exam: examId, subject: subjectId },
        update: {
          $set: { marksObtained, remarks, grade: computeGrade(percentage), publishedBy: req.user._id },
        },
        upsert: true,
      },
    };
  });

  await Result.bulkWrite(operations);
  res.json({ success: true, message: `${entries.length} result(s) saved` });
});

// @desc    Track a student's performance (attendance rate + results history)
// @route   GET /api/teacher/students/:studentId/performance
const getStudentPerformance = asyncHandler(async (req, res) => {
  const { studentId } = req.params;

  const [attendanceRecords, results] = await Promise.all([
    Attendance.find({ student: studentId }),
    Result.find({ student: studentId, isPublished: true }).populate(["exam", "subject"]),
  ]);

  const present = attendanceRecords.filter((r) => r.status === "present").length;
  const attendancePercentage = attendanceRecords.length
    ? Math.round((present / attendanceRecords.length) * 100)
    : 0;

  res.json({
    success: true,
    data: {
      attendancePercentage,
      totalAttendanceRecords: attendanceRecords.length,
      results,
    },
  });
});

// @desc    Publish a notice (to students in general or a specific grade)
// @route   POST /api/teacher/notices
const publishNotice = asyncHandler(async (req, res) => {
  const { title, content, audience, targetGrade, expiresAt } = req.body;
  const notice = await Notice.create({
    title,
    content,
    audience: audience || "grade",
    targetGrade,
    expiresAt,
    postedBy: req.user._id,
  });
  res.status(201).json({ success: true, data: notice });
});

module.exports = {
  getMyProfile,
  getMyStudents,
  markAttendance,
  getAttendanceForClass,
  createAssignment,
  getMyAssignments,
  gradeSubmission,
  deleteAssignment,
  getMyExams,
  uploadResults,
  getStudentPerformance,
  publishNotice,
};
