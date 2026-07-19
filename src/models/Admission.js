const mongoose = require("mongoose");

const admissionSchema = new mongoose.Schema(
  {
    studentName: { type: String, required: true, trim: true },
    dateOfBirth: { type: Date, required: true },
    gender: { type: String, enum: ["male", "female", "other"] },
    appliedForClass: { type: String, required: true, trim: true },
    guardianName: { type: String, required: true, trim: true },
    guardianEmail: { type: String, required: true, trim: true, lowercase: true },
    guardianPhone: { type: String, required: true, trim: true },
    address: { type: String, trim: true },
    previousSchool: { type: String, trim: true },
    documents: [{ name: String, url: String }],
    status: {
      type: String,
      enum: ["pending", "under-review", "accepted", "rejected"],
      default: "pending",
    },
    notes: { type: String, trim: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Admission", admissionSchema);
