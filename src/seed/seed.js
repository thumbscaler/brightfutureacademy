// Seeds the database with a working management account, the full grade ladder
// (with default fees and a starter set of subjects/sections), a teacher, and a
// student — enough to explore every portal.
require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../config/db");

const User = require("../models/User");
const Student = require("../models/Student");
const Teacher = require("../models/Teacher");
const Grade = require("../models/Grade");
const Section = require("../models/Section");
const Subject = require("../models/Subject");
const Notice = require("../models/Notice");
const {
  ROLES,
  APPROVAL_STATUS,
  DEFAULT_GRADES,
  monthlyFeeForGrade,
  SUBJECT_MASTER_LIST,
  DEFAULT_GRADE_SUBJECTS,
} = require("../utils/constants");

const ACADEMIC_YEAR = "2026-2027";

async function destroy() {
  await connectDB();
  await Promise.all([
    User.deleteMany(),
    Student.deleteMany(),
    Teacher.deleteMany(),
    Grade.deleteMany(),
    Section.deleteMany(),
    Subject.deleteMany(),
    Notice.deleteMany(),
  ]);
  console.log("All seeded collections cleared.");
  await mongoose.connection.close();
}

async function seed() {
  await connectDB();

  const existingManagement = await User.findOne({ role: ROLES.MANAGEMENT });
  if (existingManagement) {
    console.log("Database already contains a management account — skipping seed. Run with --destroy first to reset.");
    await mongoose.connection.close();
    return;
  }

  console.log("Seeding database...");

  const management = await User.create({
    name: "School Management",
    email: process.env.SEED_ADMIN_EMAIL || "management@brightfutureacademy.edu",
    password: process.env.SEED_ADMIN_PASSWORD || "ChangeMe123!",
    role: ROLES.MANAGEMENT,
    isEmailVerified: true,
    approvalStatus: APPROVAL_STATUS.APPROVED,
  });

  // Full grade ladder, each with its band-default monthly fee, starter sections A-C
  // (Management can add more, e.g. D/E, or delete unused ones), and the school's standard
  // subject set for that grade (Management can also adjust these later).
  const grades = [];
  const subjectsByGrade = {};
  for (let i = 0; i < DEFAULT_GRADES.length; i++) {
    const name = DEFAULT_GRADES[i];
    const grade = await Grade.create({
      name,
      order: i,
      academicYear: ACADEMIC_YEAR,
      monthlyFee: monthlyFeeForGrade(name),
    });
    grades.push(grade);
    await Section.insertMany(
      ["A", "B", "C"].map((sectionName) => ({ grade: grade._id, name: sectionName }))
    );

    const subjectDocs = [];
    for (const subjectName of DEFAULT_GRADE_SUBJECTS[name] || []) {
      subjectDocs.push(await Subject.create({ name: subjectName, grade: grade._id }));
    }
    grade.subjects = subjectDocs.map((s) => s._id);
    await grade.save();
    subjectsByGrade[name] = subjectDocs;
  }

  const grade5 = grades.find((g) => g.name === "5th");
  const subjectDocs = subjectsByGrade["5th"];
  const section5A = await Section.findOne({ grade: grade5._id, name: "A" });

  const teacherUser = await User.create({
    name: "Sarah Johnson",
    email: "sarah.johnson@brightfutureacademy.edu",
    password: "Teacher123!",
    role: ROLES.TEACHER,
    isEmailVerified: true,
    approvalStatus: APPROVAL_STATUS.APPROVED,
  });
  const mathsSubject = subjectDocs.find((s) => s.name === "Maths");
  const teacher = await Teacher.create({
    user: teacherUser._id,
    employeeId: "EMP-00000001",
    qualification: "M.Sc. Mathematics",
    experienceYears: 8,
    sections: [section5A._id],
    subjects: [mathsSubject._id],
  });

  mathsSubject.teacher = teacher._id;
  await mathsSubject.save();
  section5A.classTeacher = teacher._id;
  await section5A.save();

  const studentUser = await User.create({
    name: "Emily Davis",
    email: "emily.davis@example.com",
    password: "Student123!",
    role: ROLES.STUDENT,
    isEmailVerified: true,
    approvalStatus: APPROVAL_STATUS.APPROVED,
  });
  const student = await Student.create({
    user: studentUser._id,
    admissionNumber: "STU-00000001",
    rollNumber: "5A-01",
    grade: grade5._id,
    section: section5A._id,
    dateOfBirth: new Date("2015-04-12"),
    gender: "female",
    guardian: {
      name: "Michael Davis",
      phone: "+92-300-1234567",
      email: "michael.davis@example.com",
      occupation: "Engineer",
    },
  });

  await Notice.create({
    title: "Welcome to the new academic year!",
    content: `Classes for the ${ACADEMIC_YEAR} academic year begin Monday. Please check your timetable.`,
    audience: "all",
    postedBy: management._id,
    pinned: true,
  });

  console.log(`\nSeed complete. Grades ${DEFAULT_GRADES[0]}–${DEFAULT_GRADES[DEFAULT_GRADES.length - 1]} created with default sections.`);
  console.log(`Subjects available: ${SUBJECT_MASTER_LIST.join(", ")}`);
  console.log("\nSample accounts (all pre-verified and pre-approved):");
  console.log(`  Management | ${management.email} | ${process.env.SEED_ADMIN_PASSWORD || "ChangeMe123!"}`);
  console.log(`  Teacher    | ${teacherUser.email} | Teacher123!`);
  console.log(`  Student    | ${studentUser.email} | Student123!`);

  await mongoose.connection.close();
}

const shouldDestroy = process.argv.includes("--destroy");

(shouldDestroy ? destroy() : seed()).catch((err) => {
  console.error("Seeding failed:", err);
  process.exit(1);
});
