const asyncHandler = require("express-async-handler");
const Parent = require("../models/Parent");
const Student = require("../models/Student");

// Loads the logged-in parent's own child record for :childId and attaches it as
// req.student — every parent route reads a child's data through this so a parent can
// never pull another family's records by guessing a student id.
const ensureOwnChild = asyncHandler(async (req, res, next) => {
  const parent = await Parent.findOne({ user: req.user._id });
  if (!parent || !parent.children.some((id) => id.toString() === req.params.childId)) {
    res.status(403);
    throw new Error("This child is not linked to your account");
  }

  const student = await Student.findById(req.params.childId).populate([
    { path: "user", select: "name email phone profilePicture" },
    { path: "grade", select: "name academicYear" },
    { path: "section", select: "name" },
  ]);
  if (!student) {
    res.status(404);
    throw new Error("Student not found");
  }

  req.parent = parent;
  req.student = student;
  next();
});

module.exports = { ensureOwnChild };
