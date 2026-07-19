const asyncHandler = require("express-async-handler");
const Attendance = require("../../models/Attendance");

// @desc    List/browse attendance records (by section and/or date range) — management oversight & corrections
// @route   GET /api/management/attendance
const getAttendance = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.section) filter.section = req.query.section;
  if (req.query.student) filter.student = req.query.student;
  if (req.query.from || req.query.to) {
    filter.date = {};
    if (req.query.from) filter.date.$gte = new Date(req.query.from);
    if (req.query.to) filter.date.$lte = new Date(req.query.to);
  }

  const records = await Attendance.find(filter)
    .populate([
      { path: "student", populate: { path: "user", select: "name" } },
      { path: "section", populate: { path: "grade", select: "name" } },
    ])
    .sort("-date");

  res.json({ success: true, count: records.length, data: records });
});

// @desc    Correct a single attendance record
// @route   PUT /api/management/attendance/:id
const updateAttendance = asyncHandler(async (req, res) => {
  const { status, remarks } = req.body;
  const record = await Attendance.findByIdAndUpdate(
    req.params.id,
    { status, remarks },
    { new: true, runValidators: true }
  );
  if (!record) {
    res.status(404);
    throw new Error("Attendance record not found");
  }
  res.json({ success: true, data: record });
});

module.exports = { getAttendance, updateAttendance };
