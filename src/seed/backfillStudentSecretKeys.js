// One-off/maintenance script: assigns a unique 5-digit parent secret key (see
// utils/secretKey.js) to every existing student that doesn't already have one.
// Safe to re-run — students that already have a secretKey are left untouched.
require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const Student = require("../models/Student");
const { generateUniqueSecretKey } = require("../utils/secretKey");

async function run() {
  await connectDB();

  const students = await Student.find({
    $or: [{ secretKey: { $exists: false } }, { secretKey: null }, { secretKey: "" }],
  }).select("+secretKey admissionNumber");

  console.log(`${students.length} student(s) missing a secret key.`);

  let assigned = 0;
  for (const student of students) {
    // eslint-disable-next-line no-await-in-loop
    student.secretKey = await generateUniqueSecretKey();
    // eslint-disable-next-line no-await-in-loop
    await student.save();
    assigned += 1;
    console.log(`+ ${student.admissionNumber}: ${student.secretKey}`);
  }

  console.log(`\nDone. ${assigned} secret key(s) assigned.`);
  await mongoose.connection.close();
}

run().catch((err) => {
  console.error("Backfill failed:", err);
  process.exit(1);
});
