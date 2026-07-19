const asyncHandler = require("express-async-handler");
const Grade = require("../../models/Grade");
const Section = require("../../models/Section");
const Subject = require("../../models/Subject");
const Timetable = require("../../models/Timetable");
const { getAll, getOne, updateOne, deleteOne } = require("../../utils/crudFactory");
const { monthlyFeeForGrade, SUBJECT_MASTER_LIST } = require("../../utils/constants");

const gradePopulate = [{ path: "subjects", select: "name" }];
const sectionPopulate = [
  { path: "grade", select: "name order" },
  { path: "classTeacher", populate: { path: "user", select: "name email" } },
];

module.exports = {
  // Grades
  getGrades: getAll(Grade, { searchFields: ["name"], populate: gradePopulate }),
  getGrade: getOne(Grade, { populate: gradePopulate }),

  // @desc    Create a grade (defaults its monthly fee from the standard band unless overridden)
  // @route   POST /api/management/grades
  createGrade: asyncHandler(async (req, res) => {
    const { name, order, academicYear, monthlyFee } = req.body;
    if (!name || order === undefined || !academicYear) {
      res.status(400);
      throw new Error("name, order, and academicYear are required");
    }
    const grade = await Grade.create({
      name,
      order,
      academicYear,
      monthlyFee: monthlyFee ?? monthlyFeeForGrade(name),
    });
    res.status(201).json({ success: true, data: grade });
  }),

  updateGrade: updateOne(Grade),
  deleteGrade: deleteOne(Grade),

  // @desc    Set which subjects (from the fixed master list) apply to a grade
  // @route   PUT /api/management/grades/:id/subjects
  // @body    { subjectIds: [...] }  -- Subject docs must already exist for this grade
  setGradeSubjects: asyncHandler(async (req, res) => {
    const grade = await Grade.findByIdAndUpdate(
      req.params.id,
      { subjects: req.body.subjectIds || [] },
      { new: true }
    ).populate(gradePopulate);
    if (!grade) {
      res.status(404);
      throw new Error("Grade not found");
    }
    res.json({ success: true, data: grade });
  }),

  getSubjectMasterList: asyncHandler(async (req, res) => {
    res.json({ success: true, data: SUBJECT_MASTER_LIST });
  }),

  // Sections
  getSections: getAll(Section, { populate: sectionPopulate }),
  getSection: getOne(Section, { populate: sectionPopulate }),
  createSection: asyncHandler(async (req, res) => {
    const { grade, name, capacity, room } = req.body;
    if (!grade || !name) {
      res.status(400);
      throw new Error("grade and name are required");
    }
    const section = await Section.create({ grade, name, capacity, room });
    const populated = await Section.findById(section._id).populate(sectionPopulate);
    res.status(201).json({ success: true, data: populated });
  }),
  updateSection: updateOne(Section),
  deleteSection: deleteOne(Section),

  // Subjects
  getSubjects: getAll(Subject, {
    populate: [{ path: "grade", select: "name" }, { path: "teacher", populate: { path: "user", select: "name" } }],
  }),
  getSubject: getOne(Subject, { populate: ["grade", "teacher"] }),

  // @desc    Attach a subject (from the fixed master list) to a grade
  // @route   POST /api/management/subjects
  createSubject: asyncHandler(async (req, res) => {
    const { name, grade, teacher } = req.body;
    if (!name || !grade) {
      res.status(400);
      throw new Error("name and grade are required");
    }
    if (!SUBJECT_MASTER_LIST.includes(name)) {
      res.status(400);
      throw new Error(`Subject must be one of: ${SUBJECT_MASTER_LIST.join(", ")}`);
    }
    const subject = await Subject.create({ name, grade, teacher });
    await Grade.findByIdAndUpdate(grade, { $addToSet: { subjects: subject._id } });
    res.status(201).json({ success: true, data: subject });
  }),
  updateSubject: updateOne(Subject),

  // @desc    Detach/delete a subject from its grade
  // @route   DELETE /api/management/subjects/:id
  deleteSubject: asyncHandler(async (req, res) => {
    const subject = await Subject.findByIdAndDelete(req.params.id);
    if (!subject) {
      res.status(404);
      throw new Error("Subject not found");
    }
    await Grade.findByIdAndUpdate(subject.grade, { $pull: { subjects: subject._id } });
    res.json({ success: true, message: "Subject removed" });
  }),

  // Timetables
  getTimetables: getAll(Timetable, {
    populate: [
      { path: "section", populate: { path: "grade", select: "name" } },
      { path: "periods.subject", select: "name" },
      { path: "periods.teacher", populate: { path: "user", select: "name" } },
    ],
  }),
  getTimetable: getOne(Timetable, { populate: ["section", "periods.subject", "periods.teacher"] }),
  createTimetable: asyncHandler(async (req, res) => {
    const timetable = await Timetable.create(req.body);
    res.status(201).json({ success: true, data: timetable });
  }),
  updateTimetable: updateOne(Timetable),
  deleteTimetable: deleteOne(Timetable),
};
