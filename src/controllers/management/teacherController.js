const asyncHandler = require("express-async-handler");
const crypto = require("crypto");
const Teacher = require("../../models/Teacher");
const User = require("../../models/User");
const Section = require("../../models/Section");
const Subject = require("../../models/Subject");
const sendEmail = require("../../utils/sendEmail");
const { ROLES, APPROVAL_STATUS } = require("../../utils/constants");

const populate = [
  { path: "user", select: "name email phone profilePicture isActive" },
  { path: "subjects", select: "name grade", populate: { path: "grade", select: "name" } },
  { path: "sections", populate: { path: "grade", select: "name" } },
];

// @desc    List teachers (search by name/email/employee ID, paginate)
// @route   GET /api/management/teachers
const getTeachers = asyncHandler(async (req, res) => {
  const { search, page: pageParam, limit: limitParam, sort, fields, ...filterParams } = req.query;

  const baseFilter = { ...filterParams };
  if (search) {
    const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    const matchingUserIds = await User.find({ role: ROLES.TEACHER, name: regex }).distinct("_id");
    baseFilter.$or = [{ employeeId: regex }, { user: { $in: matchingUserIds } }];
  }

  const page = Math.max(parseInt(pageParam, 10) || 1, 1);
  const limit = Math.min(parseInt(limitParam, 10) || 20, 100);

  const [data, total] = await Promise.all([
    Teacher.find(baseFilter)
      .populate(populate)
      .sort(sort ? sort.split(",").join(" ") : "-createdAt")
      .skip((page - 1) * limit)
      .limit(limit),
    Teacher.countDocuments(baseFilter),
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

// @desc    Get a single teacher, including which grade/section(s) they're the class teacher of
// @route   GET /api/management/teachers/:id
const getTeacher = asyncHandler(async (req, res) => {
  const teacher = await Teacher.findById(req.params.id).populate(populate);
  if (!teacher) {
    res.status(404);
    throw new Error("Teacher not found");
  }

  const classTeacherOf = await Section.find({ classTeacher: teacher._id }).populate("grade", "name");

  res.json({ success: true, data: { ...teacher.toObject(), classTeacherOf } });
});

// @desc    Create a teacher: makes a User account + Teacher profile
// @route   POST /api/management/teachers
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

// @desc    Update a teacher's profile fields, including personal info (name/email/phone),
//          which subjects/sections/class-teacher assignments they hold. Subjects and
//          class-teacher slots belong to exactly one teacher at a time, so reassigning
//          them here automatically un-assigns whoever had them before.
// @route   PUT /api/management/teachers/:id
const updateTeacher = asyncHandler(async (req, res) => {
  const teacher = await Teacher.findById(req.params.id);
  if (!teacher) {
    res.status(404);
    throw new Error("Teacher not found");
  }

  const simpleFields = ["qualification", "experienceYears", "address", "salary", "bio", "status"];
  simpleFields.forEach((field) => {
    if (req.body[field] !== undefined) teacher[field] = req.body[field];
  });

  if (req.body.sections !== undefined) {
    teacher.sections = req.body.sections;
  }

  if (req.body.subjects !== undefined) {
    const newSubjectIds = req.body.subjects.map(String);
    const oldSubjectIds = teacher.subjects.map(String);
    const removed = oldSubjectIds.filter((id) => !newSubjectIds.includes(id));
    const added = newSubjectIds.filter((id) => !oldSubjectIds.includes(id));

    if (removed.length) await Subject.updateMany({ _id: { $in: removed } }, { $unset: { teacher: 1 } });
    if (added.length) await Subject.updateMany({ _id: { $in: added } }, { teacher: teacher._id });
    teacher.subjects = newSubjectIds;
  }

  await teacher.save();

  if (req.body.classTeacherOf !== undefined) {
    const newSectionIds = req.body.classTeacherOf.map(String);
    const currentSectionIds = (await Section.find({ classTeacher: teacher._id }).select("_id")).map((s) =>
      s._id.toString()
    );
    const removed = currentSectionIds.filter((id) => !newSectionIds.includes(id));
    const added = newSectionIds.filter((id) => !currentSectionIds.includes(id));

    if (removed.length) await Section.updateMany({ _id: { $in: removed } }, { $unset: { classTeacher: 1 } });
    if (added.length) await Section.updateMany({ _id: { $in: added } }, { classTeacher: teacher._id });
  }

  const { name, phone, email } = req.body;
  if (name || phone || email) {
    if (email) {
      const existing = await User.findOne({ email: email.toLowerCase(), _id: { $ne: teacher.user } });
      if (existing) {
        res.status(409);
        throw new Error("Another account already uses this email");
      }
    }

    await User.findByIdAndUpdate(teacher.user, {
      ...(name && { name }),
      ...(phone && { phone }),
      ...(email && { email: email.toLowerCase() }),
    });
  }

  const refreshed = await Teacher.findById(teacher._id).populate(populate);
  const classTeacherOf = await Section.find({ classTeacher: teacher._id }).populate("grade", "name");
  res.json({ success: true, data: { ...refreshed.toObject(), classTeacherOf } });
});

// @desc    Delete a teacher (and its user account)
// @route   DELETE /api/management/teachers/:id
const deleteTeacher = asyncHandler(async (req, res) => {
  const teacher = await Teacher.findById(req.params.id);
  if (!teacher) {
    res.status(404);
    throw new Error("Teacher not found");
  }
  await User.findByIdAndDelete(teacher.user);
  await Section.updateMany({ classTeacher: teacher._id }, { $unset: { classTeacher: 1 } });
  await teacher.deleteOne();
  res.json({ success: true, message: "Teacher deleted" });
});

module.exports = { getTeachers, getTeacher, createTeacher, updateTeacher, deleteTeacher };
