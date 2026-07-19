const asyncHandler = require("express-async-handler");
const Exam = require("../../models/Exam");
const Result = require("../../models/Result");
const { getAll, getOne, createOne, updateOne, deleteOne } = require("../../utils/crudFactory");

const examPopulate = [
  { path: "grade", select: "name" },
  { path: "subject", select: "name" },
];

function computeGrade(percentage) {
  if (percentage >= 90) return "A+";
  if (percentage >= 80) return "A";
  if (percentage >= 70) return "B";
  if (percentage >= 60) return "C";
  if (percentage >= 50) return "D";
  if (percentage >= 33) return "E";
  return "F";
}

module.exports = {
  getExams: getAll(Exam, { searchFields: ["name"], populate: examPopulate }),
  getExam: getOne(Exam, { populate: examPopulate }),
  createExam: createOne(Exam),
  updateExam: updateOne(Exam),
  deleteExam: deleteOne(Exam),

  // @desc    List results (filterable by exam, student)
  // @route   GET /api/management/results
  getResults: asyncHandler(async (req, res) => {
    const filter = {};
    if (req.query.exam) filter.exam = req.query.exam;
    if (req.query.student) filter.student = req.query.student;

    const results = await Result.find(filter)
      .populate([
        { path: "student", populate: { path: "user", select: "name" } },
        { path: "exam", select: "name type totalMarks passingMarks" },
        { path: "subject", select: "name code" },
      ])
      .sort("-createdAt");

    res.json({ success: true, count: results.length, data: results });
  }),

  // @desc    Bulk upsert results for a set of students in one exam/subject
  // @route   POST /api/management/results/bulk
  bulkUpsertResults: asyncHandler(async (req, res) => {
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
            $set: {
              marksObtained,
              remarks,
              grade: computeGrade(percentage),
              publishedBy: req.user._id,
            },
          },
          upsert: true,
        },
      };
    });

    await Result.bulkWrite(operations);
    res.json({ success: true, message: `${entries.length} result(s) saved` });
  }),

  // @desc    Publish or unpublish results for an exam (makes them visible to students/parents)
  // @route   PATCH /api/management/results/publish
  setResultsPublished: asyncHandler(async (req, res) => {
    const { exam: examId, subject: subjectId, isPublished } = req.body;
    const filter = { exam: examId };
    if (subjectId) filter.subject = subjectId;

    const result = await Result.updateMany(filter, { isPublished: Boolean(isPublished) });
    res.json({ success: true, message: `${result.modifiedCount} result(s) updated` });
  }),

  deleteResult: deleteOne(Result),
};
