const mongoose = require("mongoose");

const noticeSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    content: { type: String, required: true },
    audience: {
      type: String,
      enum: ["all", "students", "teachers", "parents", "grade"],
      default: "all",
    },
    targetGrade: { type: mongoose.Schema.Types.ObjectId, ref: "Grade" },
    postedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    attachments: [{ name: String, url: String }],
    pinned: { type: Boolean, default: false },
    expiresAt: { type: Date },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Notice", noticeSchema);
