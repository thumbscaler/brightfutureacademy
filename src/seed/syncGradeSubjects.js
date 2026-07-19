// One-off/maintenance script: ensures every grade has the school's standard subject
// set (DEFAULT_GRADE_SUBJECTS in utils/constants.js). Adds whatever's missing; never
// deletes existing subjects, since they may already be referenced by exams/assignments.
require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const Grade = require("../models/Grade");
const Subject = require("../models/Subject");
const { DEFAULT_GRADE_SUBJECTS } = require("../utils/constants");

async function run() {
  await connectDB();

  let totalCreated = 0;
  const extrasReport = [];

  for (const [gradeName, desiredSubjects] of Object.entries(DEFAULT_GRADE_SUBJECTS)) {
    const grade = await Grade.findOne({ name: gradeName });
    if (!grade) {
      console.log(`Grade "${gradeName}" not found — skipping`);
      continue;
    }

    const existing = await Subject.find({ grade: grade._id });
    const existingNames = new Set(existing.map((s) => s.name));

    const idsForGrade = [];
    for (const subjectName of desiredSubjects) {
      if (existingNames.has(subjectName)) {
        idsForGrade.push(existing.find((s) => s.name === subjectName)._id);
        continue;
      }
      const created = await Subject.create({ name: subjectName, grade: grade._id });
      idsForGrade.push(created._id);
      totalCreated += 1;
      console.log(`+ ${gradeName}: added "${subjectName}"`);
    }

    const extras = existing.filter((s) => !desiredSubjects.includes(s.name));
    if (extras.length) {
      extrasReport.push({ grade: gradeName, extras: extras.map((e) => e.name) });
    }

    const allIds = new Set([
      ...(grade.subjects || []).map((id) => id.toString()),
      ...idsForGrade.map((id) => id.toString()),
    ]);
    grade.subjects = Array.from(allIds);
    await grade.save();
  }

  console.log(`\nDone. ${totalCreated} subject(s) newly created.`);
  if (extrasReport.length) {
    console.log("\nSubjects already on a grade but outside the standard list (left untouched — review manually):");
    extrasReport.forEach((r) => console.log(`  ${r.grade}: ${r.extras.join(", ")}`));
  } else {
    console.log("No extra/unexpected subjects found on any grade.");
  }

  await mongoose.connection.close();
}

run().catch((err) => {
  console.error("Sync failed:", err);
  process.exit(1);
});
