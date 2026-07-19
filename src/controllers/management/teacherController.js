const asyncHandler = require("express-async-handler");
const crypto = require("crypto");
const Teacher = require("../../models/Teacher");
const User = require("../../models/User");
const ApiFeatures = require("../../utils/apiFeatures");
const sendEmail = require("../../utils/sendEmail");
const { ROLES, APPROVAL_STATUS } = require("../../utils/constants");

const populate = [
  { path: "user", select: "name email phone profilePicture isActive" },
  { path: "subjects", select: "name" },
  { path: "sections", populate: { path: "grade", select: "name" } },
];

// @desc    List teachers
// @route   GET /api/admin/teachers
const getTeachers = asyncHandler(async (req, res) => {
  const features = new ApiFeatures(Teacher.find().populate(populate), req.query).filter().sort().paginate();
  const [data, total] = await Promise.all([features.query, Teacher.countDocuments()]);
  res.json({
    success: true,
    count: data.length,
    total,
    page: features.pagination.page,
    pages: Math.ceil(total / features.pagination.limit),
    data,
  });
});

// @desc    Get a single teacher
// @route   GET /api/admin/teachers/:id
const getTeacher = asyncHandler(async (req, res) => {
  const teacher = await Teacher.findById(req.params.id).populate(populate);
  if (!teacher) {
    res.status(404);
    throw new Error("Teacher not found");
  }
  res.json({ success: true, data: teacher });
});

// @desc    Create a teacher: makes a User account + Teacher profile
// @route   POST /api/admin/teachers
const createTeacher = asyncHandler(async (req, res) => {
  const { name, email, phone, qualification, experienceYears, address, salary, subjects, sections } = req.body;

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
    role: ROLES.TEACHER,
    isEmailVerified: true,
    approvalStatus: APPROVAL_STATUS.APPROVED,
  });

  const employeeId = `EMP-${Date.now().toString().slice(-8)}`;
  const teacher = await Teacher.create({
    user: user._id,
    employeeId,
    qualification,
    experienceYears,
    address,
    salary,
    subjects: subjects || [],
    sections: sections || [],
  });

  await sendEmail({
    to: user.email,
    subject: "Your Bright Future Academy teacher account",
    html: `<p>Hi ${name},</p><p>An account has been created for you. Employee ID: <b>${employeeId}</b>.</p><p>Temporary password: <b>${tempPassword}</b></p><p>Please log in and change your password immediately.</p>`,
  }).catch((err) => console.error("Failed to send teacher welcome email:", err.message));

  const populated = await Teacher.findById(teacher._id).populate(populate);
  res.status(201).json({ success: true, data: populated, tempPassword });
});

// @desc    Update a teacher's profile fields
// @route   PUT /api/admin/teachers/:id
const updateTeacher = asyncHandler(async (req, res) => {
  const allowedFields = [
    "qualification",
    "experienceYears",
    "address",
    "salary",
    "subjects",
    "sections",
    "bio",
    "status",
  ];
  const updates = {};
  allowedFields.forEach((field) => {
    if (req.body[field] !== undefined) updates[field] = req.body[field];
  });

  const teacher = await Teacher.findByIdAndUpdate(req.params.id, updates, {
    new: true,
    runValidators: true,
  }).populate(populate);

  if (!teacher) {
    res.status(404);
    throw new Error("Teacher not found");
  }

  if (req.body.name || req.body.phone) {
    await User.findByIdAndUpdate(teacher.user._id || teacher.user, {
      ...(req.body.name && { name: req.body.name }),
      ...(req.body.phone && { phone: req.body.phone }),
    });
  }

  res.json({ success: true, data: teacher });
});

// @desc    Delete a teacher (and its user account)
// @route   DELETE /api/admin/teachers/:id
const deleteTeacher = asyncHandler(async (req, res) => {
  const teacher = await Teacher.findById(req.params.id);
  if (!teacher) {
    res.status(404);
    throw new Error("Teacher not found");
  }
  await User.findByIdAndDelete(teacher.user);
  await teacher.deleteOne();
  res.json({ success: true, message: "Teacher deleted" });
});

module.exports = { getTeachers, getTeacher, createTeacher, updateTeacher, deleteTeacher };
