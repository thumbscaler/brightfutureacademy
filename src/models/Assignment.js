const mongoose = require("mongoose");

const assignmentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    section: { type: mongoose.Schema.Types.ObjectId, ref: "Section", required: true },
    subject: { type: mongoose.Schema.Types.ObjectId, ref: "Subject", required: true },
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: "Teacher", required: true },
    dueDate: { type: Date, required: true },
    attachment: { type: String },
    submissions: [
      {
        student: { type: mongoose.Schema.Types.ObjectId, ref: "Student", required: true },
        fileUrl: { type: String, required: true },
        submittedAt: { type: Date, default: Date.now },
        grade: { type: String, trim: true },
        feedback: { type: String, trim: true },
      },
    ],
  },
  { timestamps: true }
);

module.exports = mongoose.model("Assignment", assignmentSchema);
