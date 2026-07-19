const mongoose = require("mongoose");

const teacherSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    employeeId: { type: String, required: true, unique: true, trim: true },
    subjects: [{ type: mongoose.Schema.Types.ObjectId, ref: "Subject" }],
    sections: [{ type: mongoose.Schema.Types.ObjectId, ref: "Section" }],
    qualification: { type: String, trim: true },
    experienceYears: { type: Number, default: 0 },
    address: { type: String, trim: true },
    joiningDate: { type: Date, default: Date.now },
    salary: { type: Number },
    bio: { type: String, trim: true },
    status: { type: String, enum: ["active", "inactive"], default: "active" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Teacher", teacherSchema);
