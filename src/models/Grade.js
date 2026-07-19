const mongoose = require("mongoose");

// A Grade is the academic level (Nursery, KG-I, ... 10th). Fees, subjects, and exams
// are all configured at the Grade level and apply identically to every Section under it —
// Sections exist only to split students into manageable groups.
const gradeSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    order: { type: Number, required: true }, // controls display/sort order (Nursery=0, 10th=12, ...)
    monthlyFee: { type: Number, required: true, min: 0 },
    subjects: [{ type: mongoose.Schema.Types.ObjectId, ref: "Subject" }],
    academicYear: { type: String, required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Grade", gradeSchema);
