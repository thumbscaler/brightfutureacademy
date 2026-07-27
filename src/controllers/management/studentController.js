const asyncHandler = require("express-async-handler");
const crypto = require("crypto");
const Student = require("../../models/Student");
const User = require("../../models/User");
const Grade = require("../../models/Grade");
const Section = require("../../models/Section");
const sendEmail = require("../../utils/sendEmail");
const { ROLES, APPROVAL_STATUS } = require("../../utils/constants");
const { buildStudentImportTemplate, parseStudentImportFile } = require("../../utils/studentExcel");
const { generateUniqueSecretKey } = require("../../utils/secretKey");

const populate = [
  { path: "user", select: "name email phone profilePicture isActive" },
  { path: "grade", select: "name academicYear" },
  { path: "section", select: "name" },
];

// Fuller populate for the single-student detail page — includes fields (verification
// status, last login, account created date) the list/CSV views don't need.
const populateDetail = [
  { path: "user", select: "name email phone profilePicture isActive isEmailVerified lastLogin createdAt" },
  { path: "grade", select: "name academicYear monthlyFee" },
  { path: "section", select: "name room capacity" },
];

const GUARDIAN_FIELDS = ["name", "phone", "email", "occupation", "cnic"];

function pickGuardian(body) {
  const guardian = {};
  GUARDIAN_FIELDS.forEach((field) => {
    const key = `guardian${field.charAt(0).toUpperCase()}${field.slice(1)}`;
    if (body[key] !== undefined) guardian[field] = body[key];
  });
  return guardian;
}

// @desc    List students (search by name/admission/roll number, filter by grade/section/status, paginate)
// @route   GET /api/management/students
const getStudents = asyncHandler(async (req, res) => {
  const { search, page: pageParam, limit: limitParam, sort, fields, ...filterParams } = req.query;

  // Name/email live on the linked User doc, not Student, so a plain Mongo filter on
  // Student can't reach them — resolve matching users first, then fold their ids in.
  const baseFilter = { ...filterParams };
  if (search) {
    const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    const matchingUserIds = await User.find({ role: ROLES.STUDENT, name: regex }).distinct("_id");
    baseFilter.$or = [
      { admissionNumber: regex },
      { rollNumber: regex },
      { user: { $in: matchingUserIds } },
    ];
  }

  const page = Math.max(parseInt(pageParam, 10) || 1, 1);
  const limit = Math.min(parseInt(limitParam, 10) || 20, 100);

  const [data, total] = await Promise.all([
    Student.find(baseFilter)
      .select("+secretKey")
      .populate(populate)
      .sort(sort ? sort.split(",").join(" ") : "-createdAt")
      .skip((page - 1) * limit)
      .limit(limit),
    Student.countDocuments(baseFilter),
  ]);

  res.json({
    success: true,
    count: data.length,
    total,
    page,
    pages: Math.ceil(total / limit),
    data,
  });
});

// @desc    Get a single student
// @route   GET /api/management/students/:id
const getStudent = asyncHandler(async (req, res) => {
  const student = await Student.findById(req.params.id).select("+secretKey").populate(populateDetail);
  if (!student) {
    res.status(404);
    throw new Error("Student not found");
  }
  res.json({ success: true, data: student });
});

// @desc    Create a student: makes a User account + Student profile in one step (auto-approved)
// @route   POST /api/management/students
const createStudent = asyncHandler(async (req, res) => {
  const { name, email, phone, grade, section, dateOfBirth, gender, bloodGroup, address, rollNumber } = req.body;

  if (!name || !email) {
    res.status(400);
    throw new Error("Name and email are required");
  }

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    res.status(409);
    throw new Error("A user with this email already exists");
  }

  const tempPassword = crypto.randomBytes(6).toString("hex");
  const user = await User.create({
    name,
    email,
    phone,
    password: tempPassword,
    role: ROLES.STUDENT,
    isEmailVerified: true,
    approvalStatus: APPROVAL_STATUS.APPROVED,
  });

  const admissionNumber = `STU-${Date.now().toString().slice(-8)}`;
  const secretKey = await generateUniqueSecretKey();
  const student = await Student.create({
    user: user._id,
    admissionNumber,
    secretKey,
    rollNumber,
    grade: grade || undefined,
    section: section || undefined,
    dateOfBirth,
    gender,
    bloodGroup,
    address,
    guardian: pickGuardian(req.body),
  });

  await sendEmail({
    to: user.email,
    subject: "Your Bright Future Academy student account",
    html: `<p>Hi ${name},</p><p>An account has been created for you. Admission number: <b>${admissionNumber}</b>.</p><p>Temporary password: <b>${tempPassword}</b></p><p>Please log in and change your password immediately.</p>`,
  }).catch((err) => console.error("Failed to send student welcome email:", err.message));

  const populated = await Student.findById(student._id).select("+secretKey").populate(populate);
  res.status(201).json({ success: true, data: populated, tempPassword, secretKey });
});

// @desc    Update a student's profile fields
// @route   PUT /api/management/students/:id
const updateStudent = asyncHandler(async (req, res) => {
  const allowedFields = [
    "rollNumber",
    "grade",
    "section",
    "dateOfBirth",
    "gender",
    "bloodGroup",
    "address",
    "status",
  ];
  const updates = {};
  allowedFields.forEach((field) => {
    if (req.body[field] !== undefined) updates[field] = req.body[field];
  });

  const guardianUpdates = pickGuardian(req.body);
  Object.keys(guardianUpdates).forEach((field) => {
    updates[`guardian.${field}`] = guardianUpdates[field];
  });

  const student = await Student.findByIdAndUpdate(req.params.id, updates, {
    new: true,
    runValidators: true,
  })
    .select("+secretKey")
    .populate(populateDetail);

  if (!student) {
    res.status(404);
    throw new Error("Student not found");
  }

  if (req.body.name || req.body.phone) {
    await User.findByIdAndUpdate(student.user._id || student.user, {
      ...(req.body.name && { name: req.body.name }),
      ...(req.body.phone && { phone: req.body.phone }),
    });
  }

  res.json({ success: true, data: student });
});

// @desc    Assign a fresh parent secret key to a student (first-time backfill, or
//          reset after a key is lost/compromised)
// @route   PATCH /api/management/students/:id/secret-key/regenerate
const regenerateSecretKey = asyncHandler(async (req, res) => {
  const student = await Student.findById(req.params.id);
  if (!student) {
    res.status(404);
    throw new Error("Student not found");
  }
  student.secretKey = await generateUniqueSecretKey();
  await student.save();
  res.json({ success: true, secretKey: student.secretKey });
});

// @desc    Delete a student (and its user account)
// @route   DELETE /api/management/students/:id
const deleteStudent = asyncHandler(async (req, res) => {
  const student = await Student.findById(req.params.id);
  if (!student) {
    res.status(404);
    throw new Error("Student not found");
  }
  await User.findByIdAndDelete(student.user);
  await student.deleteOne();
  res.json({ success: true, message: "Student deleted" });
});

// @desc    Export all students to CSV
// @route   GET /api/management/students/export/csv
const exportStudentsCsv = asyncHandler(async (req, res) => {
  const students = await Student.find().select("+secretKey").populate(populate);

  const header = [
    "Admission Number",
    "Name",
    "Email",
    "Phone",
    "Grade",
    "Section",
    "Status",
    "Roll Number",
    "Guardian Name",
    "Guardian Phone",
    "Parent Secret Key",
  ];
  const escape = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;

  const rows = students.map((s) =>
    [
      s.admissionNumber,
      s.user?.name,
      s.user?.email,
      s.user?.phone,
      s.grade?.name,
      s.section?.name,
      s.status,
      s.rollNumber,
      s.guardian?.name,
      s.guardian?.phone,
      s.secretKey,
    ]
      .map(escape)
      .join(",")
  );

  const csv = [header.map(escape).join(","), ...rows].join("\n");

  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", `attachment; filename="students-${Date.now()}.csv"`);
  res.send(csv);
});

// @desc    Download the Excel template for bulk student import
// @route   GET /api/management/students/import/template
const downloadImportTemplate = asyncHandler(async (req, res) => {
  const buffer = await buildStudentImportTemplate();
  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );
  res.setHeader("Content-Disposition", 'attachment; filename="student-import-template.xlsx"');
  res.send(Buffer.from(buffer));
});

// @desc    Bulk-create new students from an uploaded Excel file
// @route   POST /api/management/students/import
const importStudents = asyncHandler(async (req, res) => {
  if (!req.file) {
    res.status(400);
    throw new Error("An Excel file is required");
  }

  const rows = await parseStudentImportFile(req.file.buffer);
  if (!rows.length) {
    res.status(400);
    throw new Error("No data rows found in the uploaded file");
  }

  const [grades, sections] = await Promise.all([Grade.find(), Section.find()]);
  const gradeByName = new Map(grades.map((g) => [g.name.toLowerCase(), g]));

  const created = [];
  const failed = [];

  for (const { rowNumber, data } of rows) {
    try {
      if (!data.name || !data.email) {
        throw new Error("Name and Email are required");
      }

      const existingUser = await User.findOne({ email: data.email.toLowerCase() });
      if (existingUser) {
        throw new Error(`Email ${data.email} is already in use`);
      }

      const grade = data.grade ? gradeByName.get(data.grade.toLowerCase()) : null;
      if (data.grade && !grade) {
        throw new Error(`Unknown grade "${data.grade}"`);
      }
      const section = grade
        ? sections.find((s) => s.grade.toString() === grade._id.toString() && s.name.toLowerCase() === data.section?.toLowerCase())
        : null;
      if (data.section && grade && !section) {
        throw new Error(`Unknown section "${data.section}" for grade "${data.grade}"`);
      }

      const tempPassword = crypto.randomBytes(6).toString("hex");
      const user = await User.create({
        name: data.name,
        email: data.email,
        phone: data.phone,
        password: tempPassword,
        role: ROLES.STUDENT,
        isEmailVerified: true,
        approvalStatus: APPROVAL_STATUS.APPROVED,
      });

      const admissionNumber = data.grNumber || `STU-${Date.now().toString().slice(-8)}-${rowNumber}`;
      const secretKey = await generateUniqueSecretKey();
      const student = await Student.create({
        user: user._id,
        admissionNumber,
        secretKey,
        rollNumber: data.rollNumber,
        grade: grade?._id,
        section: section?._id,
        dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : undefined,
        gender: data.gender || undefined,
        bloodGroup: data.bloodGroup,
        address: data.address,
        guardian: {
          name: data.guardianName,
          phone: data.guardianPhone,
          email: data.guardianEmail,
          occupation: data.guardianOccupation,
        },
      });

      created.push({ rowNumber, admissionNumber: student.admissionNumber, email: data.email, secretKey });
    } catch (err) {
      failed.push({ rowNumber, reason: err.message });
    }
  }

  res.json({
    success: true,
    message: `${created.length} student(s) created, ${failed.length} row(s) failed`,
    created,
    failed,
  });
});

module.exports = {
  getStudents,
  getStudent,
  createStudent,
  updateStudent,
  deleteStudent,
  regenerateSecretKey,
  exportStudentsCsv,
  downloadImportTemplate,
  importStudents,
};
