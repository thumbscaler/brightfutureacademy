const mongoose = require("mongoose");

// A Section (A, B, C, ...) subdivides a Grade's students for attendance, timetable,
// and a homeroom teacher. It carries no fee/subject/exam configuration of its own.
const sectionSchema = new mongoose.Schema(
  {
    grade: { type: mongoose.Schema.Types.ObjectId, ref: "Grade", required: true },
    name: { type: String, required: true, trim: true }, // e.g. "A"
    classTeacher: { type: mongoose.Schema.Types.ObjectId, ref: "Teacher" },
    capacity: { type: Number, default: 40 },
    room: { type: String, trim: true },
  },
  { timestamps: true }
);

sectionSchema.index({ grade: 1, name: 1 }, { unique: true });

module.exports = mongoose.model("Section", sectionSchema);
