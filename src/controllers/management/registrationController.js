const asyncHandler = require("express-async-handler");
const User = require("../../models/User");
const Student = require("../../models/Student");
const Teacher = require("../../models/Teacher");
const Parent = require("../../models/Parent");
const sendEmail = require("../../utils/sendEmail");
const { APPROVAL_STATUS } = require("../../utils/constants");

// @desc    List self-registered accounts awaiting (or resolved for) approval
// @route   GET /api/management/registrations?status=pending
const getRegistrations = asyncHandler(async (req, res) => {
  const status = req.query.status || APPROVAL_STATUS.PENDING;
  const users = await User.find({ approvalStatus: status }).sort("-createdAt");

  const withProfiles = await Promise.all(
    users.map(async (user) => {
      const obj = user.toSafeObject();
      if (user.role === "student") {
        obj.profile = await Student.findOne({ user: user._id }).populate([
          { path: "grade", select: "name" },
          { path: "section", select: "name" },
        ]);
      } else if (user.role === "teacher") {
        obj.profile = await Teacher.findOne({ user: user._id });
      } else if (user.role === "parent") {
        obj.profile = await Parent.findOne({ user: user._id }).populate({
          path: "children",
          populate: [
            { path: "user", select: "name" },
            { path: "grade", select: "name" },
          ],
        });
      }
      return obj;
    })
  );

  res.json({ success: true, count: withProfiles.length, data: withProfiles });
});

// @desc    Approve a pending registration
// @route   PATCH /api/management/registrations/:id/approve
const approveRegistration = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) {
    res.status(404);
    throw new Error("User not found");
  }

  user.approvalStatus = APPROVAL_STATUS.APPROVED;
  user.approvedBy = req.user._id;
  user.approvedAt = new Date();
  await user.save();

  await sendEmail({
    to: user.email,
    subject: "Your Bright Future Academy account has been approved",
    html: `<p>Hi ${user.name},</p><p>Your account has been approved by school management. You can now log in.</p>`,
  }).catch((err) => console.error("Failed to send approval email:", err.message));

  res.json({ success: true, data: user.toSafeObject() });
});

// @desc    Reject a pending registration
// @route   PATCH /api/management/registrations/:id/reject
const rejectRegistration = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) {
    res.status(404);
    throw new Error("User not found");
  }

  user.approvalStatus = APPROVAL_STATUS.REJECTED;
  user.approvedBy = req.user._id;
  user.approvedAt = new Date();
  await user.save();

  await sendEmail({
    to: user.email,
    subject: "Your Bright Future Academy registration",
    html: `<p>Hi ${user.name},</p><p>Your registration could not be approved. Please contact the school administration for details.</p>`,
  }).catch((err) => console.error("Failed to send rejection email:", err.message));

  res.json({ success: true, data: user.toSafeObject() });
});

module.exports = { getRegistrations, approveRegistration, rejectRegistration };
