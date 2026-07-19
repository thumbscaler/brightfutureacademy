const asyncHandler = require("express-async-handler");
const User = require("../../models/User");
const Student = require("../../models/Student");
const Teacher = require("../../models/Teacher");
const ApiFeatures = require("../../utils/apiFeatures");

// @desc    List all user accounts (filterable by role, active status; searchable by name/email)
// @route   GET /api/admin/users
const getUsers = asyncHandler(async (req, res) => {
  const features = new ApiFeatures(User.find(), req.query)
    .search(["name", "email"])
    .filter()
    .sort()
    .paginate();

  const [data, total] = await Promise.all([features.query, User.countDocuments()]);

  res.json({
    success: true,
    count: data.length,
    total,
    page: features.pagination.page,
    pages: Math.ceil(total / features.pagination.limit),
    data: data.map((u) => u.toSafeObject()),
  });
});

// @desc    Get a single user account
// @route   GET /api/admin/users/:id
const getUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) {
    res.status(404);
    throw new Error("User not found");
  }
  res.json({ success: true, data: user.toSafeObject() });
});

// @desc    Activate or deactivate a user account
// @route   PATCH /api/admin/users/:id/status
const setUserActiveStatus = asyncHandler(async (req, res) => {
  const { isActive } = req.body;
  const user = await User.findByIdAndUpdate(
    req.params.id,
    { isActive: Boolean(isActive), $inc: { refreshTokenVersion: isActive ? 0 : 1 } },
    { new: true }
  );
  if (!user) {
    res.status(404);
    throw new Error("User not found");
  }
  res.json({ success: true, data: user.toSafeObject() });
});

// @desc    Delete a user account and its associated role profile
// @route   DELETE /api/admin/users/:id
const deleteUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) {
    res.status(404);
    throw new Error("User not found");
  }

  if (user.role === "management") {
    res.status(403);
    throw new Error("Management accounts cannot be deleted through this endpoint");
  }

  const profileModel = { student: Student, teacher: Teacher }[user.role];
  if (profileModel) {
    await profileModel.findOneAndDelete({ user: user._id });
  }
  await user.deleteOne();

  res.json({ success: true, message: "User account deleted" });
});

module.exports = { getUsers, getUser, setUserActiveStatus, deleteUser };
