const mongoose = require("mongoose");

const studentSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    admissionNumber: { type: String, required: true, unique: true, trim: true }, // GR Number
    rollNumber: { type: String, trim: true },
    grade: { type: mongoose.Schema.Types.ObjectId, ref: "Grade" },
    section: { type: mongoose.Schema.Types.ObjectId, ref: "Section" },
    dateOfBirth: { type: Date },
    gender: { type: String, enum: ["male", "female", "other"] },
    bloodGroup: { type: String, trim: true },
    address: { type: String, trim: true },
    admissionDate: { type: Date, default: Date.now },

    // No separate parent accounts — guardian details live directly on the student record.
    guardian: {
      name: { type: String, trim: true },
      phone: { type: String, trim: true },
      email: { type: String, trim: true, lowercase: true },
      occupation: { type: String, trim: true },
      cnic: { type: String, trim: true },
    },

    documents: [
      {
        name: { type: String, trim: true },
        url: { type: String, trim: true },
        uploadedAt: { type: Date, default: Date.now },
      },
    ],
    status: {
      type: String,
      enum: ["active", "inactive", "graduated", "transferred"],
      default: "active",
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Student", studentSchema);
