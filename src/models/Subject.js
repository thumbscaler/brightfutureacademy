const mongoose = require("mongoose");
const { SUBJECT_MASTER_LIST } = require("../utils/constants");

const subjectSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, enum: SUBJECT_MASTER_LIST },
    grade: { type: mongoose.Schema.Types.ObjectId, ref: "Grade", required: true },
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: "Teacher" },
  },
  { timestamps: true }
);

subjectSchema.index({ name: 1, grade: 1 }, { unique: true });

module.exports = mongoose.model("Subject", subjectSchema);
