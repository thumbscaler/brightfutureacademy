const asyncHandler = require("express-async-handler");
const crypto = require("crypto");
const User = require("../models/User");
const Student = require("../models/Student");
const Teacher = require("../models/Teacher");
const Parent = require("../models/Parent");
const { ROLES, SELF_REGISTERABLE_ROLES, APPROVAL_STATUS } = require("../utils/constants");
const sendEmail = require("../utils/sendEmail");
const { generateUniqueSecretKey } = require("../utils/secretKey");
const {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  generateRawAndHashedToken,
  hashToken,
  setRefreshTokenCookie,
  clearRefreshTokenCookie,
  REFRESH_COOKIE_NAME,
} = require("../utils/generateTokens");

async function createRoleProfile(user, extra = {}) {
  switch (user.role) {
    case ROLES.STUDENT: {
      const admissionNumber = `STU-${Date.now().toString().slice(-8)}`;
      const secretKey = await generateUniqueSecretKey();
      await Student.create({
        user: user._id,
        admissionNumber,
        secretKey,
        grade: extra.gradeId || undefined,
        section: extra.sectionId || undefined,
      });
      break;
    }
    case ROLES.TEACHER: {
      const employeeId = `EMP-${Date.now().toString().slice(-8)}`;
      await Teacher.create({ user: user._id, employeeId });
      break;
    }
    case ROLES.PARENT: {
      await Parent.create({ user: user._id, children: [extra.studentId] });
      break;
    }
    default:
      break;
  }
}

// Confirms the caller actually knows the secret key issued for the given student (handed
// out by school Management, alongside their GR #/admission number), before any account
// is linked to that student's records. Used both at parent self-registration and when an
// already-approved parent links an additional child.
async function findVerifiedChild(res, admissionNumber, secretKey) {
  if (!admissionNumber || !secretKey) {
    res.status(400);
    throw new Error("Please enter the student's GR # and secret key");
  }

  const student = await Student.findOne({ admissionNumber: admissionNumber.trim() }).select("+secretKey");
  const keyMatches = student && student.secretKey === secretKey.trim();

  if (!keyMatches) {
    res.status(400);
    throw new Error(
      "That GR # and secret key don't match our records. Please double-check them or ask the school office for help."
    );
  }

  return student;
}

// @desc    Register a new student/teacher account. Self-registered accounts start
//          "pending" and cannot log in until Management approves them. Management
//          accounts are seeded/created directly, never self-registered.
// @route   POST /api/auth/register
// @access  Public
const register = asyncHandler(async (req, res) => {
  const { name, email, password, role, phone, gradeId, sectionId, admissionNumber, secretKey } = req.body;

  if (!name || !email || !password || !role) {
    res.status(400);
    throw new Error("Name, email, password, and role are required");
  }

  if (!SELF_REGISTERABLE_ROLES.includes(role)) {
    res.status(403);
    throw new Error("This role cannot be self-registered");
  }

  if (role === ROLES.STUDENT && (!gradeId || !sectionId)) {
    res.status(400);
    throw new Error("Grade and section are required for student registration");
  }

  let verifiedChild;
  if (role === ROLES.PARENT) {
    verifiedChild = await findVerifiedChild(res, admissionNumber, secretKey);
  }

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    res.status(409);
    throw new Error("An account with this email already exists");
  }

  const { rawToken, hashedToken } = generateRawAndHashedToken();

  const user = await User.create({
    name,
    email,
    password,
    role,
    phone,
    approvalStatus: APPROVAL_STATUS.PENDING,
    emailVerificationToken: hashedToken,
    emailVerificationExpires: Date.now() + 24 * 60 * 60 * 1000,
  });

  await createRoleProfile(user, { gradeId, sectionId, studentId: verifiedChild?._id });

  const verifyUrl = `${process.env.CLIENT_URL}/verify-email/${rawToken}`;
  await sendEmail({
    to: user.email,
    subject: "Verify your Bright Future Academy account",
    html: `<p>Hi ${user.name},</p><p>Please verify your email by clicking the link below:</p><p><a href="${verifyUrl}">${verifyUrl}</a></p><p>This link expires in 24 hours.</p><p>After verifying, your registration will also need to be approved by school management before you can log in.</p>`,
  }).catch((err) => console.error("Failed to send verification email:", err.message));

  res.status(201).json({
    success: true,
    message:
      "Registration successful. Please verify your email, then wait for school management to approve your account.",
    user: user.toSafeObject(),
  });
});

// @desc    Login
// @route   POST /api/auth/login
// @access  Public
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    res.status(400);
    throw new Error("Email and password are required");
  }

  const user = await User.findOne({ email: email.toLowerCase() }).select("+password");
  if (!user || !(await user.matchPassword(password))) {
    res.status(401);
    throw new Error("Invalid email or password");
  }

  if (!user.isActive) {
    res.status(403);
    throw new Error("This account has been deactivated. Contact the school administration.");
  }

  if (user.approvalStatus === APPROVAL_STATUS.PENDING) {
    res.status(403);
    throw new Error("Your registration is awaiting approval from school management.");
  }

  if (user.approvalStatus === APPROVAL_STATUS.REJECTED) {
    res.status(403);
    throw new Error("Your registration was not approved. Contact the school administration.");
  }

  user.lastLogin = new Date();
  await user.save();

  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user);
  setRefreshTokenCookie(res, refreshToken);

  res.json({
    success: true,
    accessToken,
    // Web ignores this (it relies on the httpOnly cookie above); the mobile app has no
    // cookie jar across app restarts, so it stores this itself (e.g. SecureStore) and
    // sends it back explicitly to /auth/refresh.
    refreshToken,
    user: user.toSafeObject(),
  });
});

// @desc    Passwordless parent login used by the mobile app only: verifies a student's
//          GR # + secret key and logs straight into the parent account already linked to
//          that child, or creates one on the fly if this is the first time — no email,
//          no password, no Management approval wait. (The web Parent Portal keeps the
//          separate email/password register + approve + login flow.)
// @route   POST /api/auth/parent-login
// @access  Public
const parentDirectLogin = asyncHandler(async (req, res) => {
  const { admissionNumber, secretKey } = req.body;
  const student = await findVerifiedChild(res, admissionNumber, secretKey);

  // A student can legitimately have more than one linked Parent doc (e.g. a parent who
  // registered separately on the web portal, plus one created here). Pick deterministically
  // — the oldest — so repeated mobile logins with the same GR#+key always land in the same
  // account instead of an unpredictable one.
  let parent = await Parent.findOne({ children: student._id }).sort({ createdAt: 1 });
  let user = parent ? await User.findById(parent.user) : null;

  if (parent && !user) {
    // Orphaned Parent record — its User was deleted separately (e.g. Management removed
    // the account) without cleaning up the profile. Heal it and treat this as first-time.
    await parent.deleteOne();
    parent = null;
  }

  if (parent && user) {
    if (!user.isActive) {
      res.status(403);
      throw new Error("This account has been deactivated. Please contact the school office for help.");
    }
  } else {
    user = await User.create({
      name: student.guardian?.name || "Parent",
      email: `parent-${student.admissionNumber}@parents.internal`.toLowerCase(),
      phone: student.guardian?.phone,
      password: crypto.randomBytes(24).toString("hex"), // never used — this account only ever logs in via this endpoint
      role: ROLES.PARENT,
      isEmailVerified: true,
      approvalStatus: APPROVAL_STATUS.APPROVED,
    });
    parent = await Parent.create({ user: user._id, children: [student._id] });
  }

  user.lastLogin = new Date();
  await user.save();

  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user);
  setRefreshTokenCookie(res, refreshToken);

  res.json({ success: true, accessToken, refreshToken, user: user.toSafeObject() });
});

// @desc    Refresh access token — from the httpOnly cookie (web) or an explicitly
//          supplied refresh token (mobile, which has no persistent cookie jar)
// @route   POST /api/auth/refresh
// @access  Public (requires a valid refresh token)
const refresh = asyncHandler(async (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;
  if (!token) {
    res.status(401);
    throw new Error("No refresh token provided");
  }

  let decoded;
  try {
    decoded = verifyRefreshToken(token);
  } catch (err) {
    clearRefreshTokenCookie(res);
    res.status(401);
    throw new Error("Invalid or expired refresh token");
  }

  const user = await User.findById(decoded.id);
  if (!user || !user.isActive || user.refreshTokenVersion !== decoded.tokenVersion) {
    clearRefreshTokenCookie(res);
    res.status(401);
    throw new Error("Refresh token is no longer valid");
  }

  const accessToken = generateAccessToken(user);
  res.json({ success: true, accessToken, refreshToken: token, user: user.toSafeObject() });
});

// @desc    Logout — clears refresh cookie and bumps token version to invalidate old tokens
// @route   POST /api/auth/logout
// @access  Private
const logout = asyncHandler(async (req, res) => {
  clearRefreshTokenCookie(res);
  res.json({ success: true, message: "Logged out successfully" });
});

// @desc    Verify email via token from emailed link
// @route   GET /api/auth/verify-email/:token
// @access  Public
const verifyEmail = asyncHandler(async (req, res) => {
  const hashedToken = hashToken(req.params.token);

  const user = await User.findOne({
    emailVerificationToken: hashedToken,
    emailVerificationExpires: { $gt: Date.now() },
  }).select("+emailVerificationToken +emailVerificationExpires");

  if (!user) {
    res.status(400);
    throw new Error("Verification link is invalid or has expired");
  }

  user.isEmailVerified = true;
  user.emailVerificationToken = undefined;
  user.emailVerificationExpires = undefined;
  await user.save();

  res.json({ success: true, message: "Email verified successfully. You can now log in." });
});

// @desc    Resend verification email
// @route   POST /api/auth/resend-verification
// @access  Public
const resendVerification = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email: email?.toLowerCase() });

  if (!user || user.isEmailVerified) {
    // Do not leak account existence
    return res.json({
      success: true,
      message: "If an account with that email exists and is unverified, a new link has been sent.",
    });
  }

  const { rawToken, hashedToken } = generateRawAndHashedToken();
  user.emailVerificationToken = hashedToken;
  user.emailVerificationExpires = Date.now() + 24 * 60 * 60 * 1000;
  await user.save();

  const verifyUrl = `${process.env.CLIENT_URL}/verify-email/${rawToken}`;
  await sendEmail({
    to: user.email,
    subject: "Verify your Bright Future Academy account",
    html: `<p>Please verify your email: <a href="${verifyUrl}">${verifyUrl}</a></p>`,
  }).catch((err) => console.error("Failed to send verification email:", err.message));

  res.json({
    success: true,
    message: "If an account with that email exists and is unverified, a new link has been sent.",
  });
});

// @desc    Request a password reset link
// @route   POST /api/auth/forgot-password
// @access  Public
const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email: email?.toLowerCase() });

  if (!user) {
    return res.json({
      success: true,
      message: "If an account with that email exists, a reset link has been sent.",
    });
  }

  const { rawToken, hashedToken } = generateRawAndHashedToken();
  user.passwordResetToken = hashedToken;
  user.passwordResetExpires = Date.now() + 60 * 60 * 1000; // 1 hour
  await user.save();

  const resetUrl = `${process.env.CLIENT_URL}/reset-password/${rawToken}`;
  await sendEmail({
    to: user.email,
    subject: "Reset your Bright Future Academy password",
    html: `<p>Reset your password using the link below (valid for 1 hour):</p><p><a href="${resetUrl}">${resetUrl}</a></p><p>If you did not request this, you can ignore this email.</p>`,
  }).catch((err) => console.error("Failed to send password reset email:", err.message));

  res.json({
    success: true,
    message: "If an account with that email exists, a reset link has been sent.",
  });
});

// @desc    Reset password using token from emailed link
// @route   POST /api/auth/reset-password/:token
// @access  Public
const resetPassword = asyncHandler(async (req, res) => {
  const { password } = req.body;
  if (!password || password.length < 8) {
    res.status(400);
    throw new Error("Password must be at least 8 characters");
  }

  const hashedToken = hashToken(req.params.token);
  const user = await User.findOne({
    passwordResetToken: hashedToken,
    passwordResetExpires: { $gt: Date.now() },
  }).select("+passwordResetToken +passwordResetExpires");

  if (!user) {
    res.status(400);
    throw new Error("Reset link is invalid or has expired");
  }

  user.password = password;
  user.passwordResetToken = undefined;
  user.passwordResetExpires = undefined;
  user.refreshTokenVersion += 1; // invalidate existing sessions
  await user.save();

  clearRefreshTokenCookie(res);
  res.json({ success: true, message: "Password reset successful. Please log in again." });
});

// @desc    Get current authenticated user
// @route   GET /api/auth/me
// @access  Private
const getMe = asyncHandler(async (req, res) => {
  res.json({ success: true, user: req.user.toSafeObject() });
});

// @desc    Update password while logged in
// @route   PUT /api/auth/update-password
// @access  Private
const updatePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user._id).select("+password");

  if (!(await user.matchPassword(currentPassword))) {
    res.status(401);
    throw new Error("Current password is incorrect");
  }

  if (!newPassword || newPassword.length < 8) {
    res.status(400);
    throw new Error("New password must be at least 8 characters");
  }

  user.password = newPassword;
  user.refreshTokenVersion += 1;
  await user.save();

  clearRefreshTokenCookie(res);
  res.json({ success: true, message: "Password updated. Please log in again." });
});

module.exports = {
  register,
  login,
  parentDirectLogin,
  refresh,
  logout,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
  getMe,
  updatePassword,
  findVerifiedChild,
};
