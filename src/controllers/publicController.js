const asyncHandler = require("express-async-handler");
const ContactMessage = require("../models/ContactMessage");
const Newsletter = require("../models/Newsletter");
const Admission = require("../models/Admission");
const Teacher = require("../models/Teacher");
const Gallery = require("../models/Gallery");
const Grade = require("../models/Grade");
const Section = require("../models/Section");
const Subject = require("../models/Subject");
const ApiFeatures = require("../utils/apiFeatures");
const sendEmail = require("../utils/sendEmail");

// @desc    Submit the public contact form
// @route   POST /api/public/contact
// @access  Public
const submitContactMessage = asyncHandler(async (req, res) => {
  const { name, email, phone, subject, message } = req.body;
  if (!name || !email || !message) {
    res.status(400);
    throw new Error("Name, email, and message are required");
  }

  const contactMessage = await ContactMessage.create({ name, email, phone, subject, message });

  sendEmail({
    to: process.env.SMTP_USER,
    subject: `New contact form submission: ${subject || "General inquiry"}`,
    html: `<p><b>From:</b> ${name} (${email})</p><p>${message}</p>`,
  }).catch((err) => console.error("Failed to send contact notification email:", err.message));

  res.status(201).json({ success: true, message: "Message received. We'll get back to you soon!", data: contactMessage });
});

// @desc    Subscribe to the newsletter
// @route   POST /api/public/newsletter
// @access  Public
const subscribeNewsletter = asyncHandler(async (req, res) => {
  const { email } = req.body;
  if (!email) {
    res.status(400);
    throw new Error("Email is required");
  }

  const existing = await Newsletter.findOne({ email: email.toLowerCase() });
  if (existing) {
    if (!existing.isActive) {
      existing.isActive = true;
      await existing.save();
    }
    return res.json({ success: true, message: "You're subscribed!" });
  }

  await Newsletter.create({ email });
  res.status(201).json({ success: true, message: "You're subscribed!" });
});

// @desc    Unsubscribe from the newsletter
// @route   POST /api/public/newsletter/unsubscribe
// @access  Public
const unsubscribeNewsletter = asyncHandler(async (req, res) => {
  const { email } = req.body;
  await Newsletter.findOneAndUpdate({ email: email?.toLowerCase() }, { isActive: false });
  res.json({ success: true, message: "You've been unsubscribed." });
});

// @desc    Submit an admission application
// @route   POST /api/public/admissions
// @access  Public
const submitAdmission = asyncHandler(async (req, res) => {
  const {
    studentName,
    dateOfBirth,
    gender,
    appliedForClass,
    guardianName,
    guardianEmail,
    guardianPhone,
    address,
    previousSchool,
  } = req.body;

  if (!studentName || !dateOfBirth || !appliedForClass || !guardianName || !guardianEmail || !guardianPhone) {
    res.status(400);
    throw new Error("Missing required admission application fields");
  }

  const admission = await Admission.create({
    studentName,
    dateOfBirth,
    gender,
    appliedForClass,
    guardianName,
    guardianEmail,
    guardianPhone,
    address,
    previousSchool,
  });

  await sendEmail({
    to: guardianEmail,
    subject: "Admission application received — Bright Future Academy",
    html: `<p>Dear ${guardianName},</p><p>We've received the admission application for ${studentName} (applying for ${appliedForClass}). Our admissions team will contact you shortly.</p>`,
  }).catch((err) => console.error("Failed to send admission confirmation email:", err.message));

  res.status(201).json({ success: true, message: "Admission application submitted successfully.", data: admission });
});

// @desc    List active teachers for the public "Teachers" page
// @route   GET /api/public/teachers
// @access  Public
const getPublicTeachers = asyncHandler(async (req, res) => {
  const features = new ApiFeatures(
    Teacher.find({ status: "active" }).populate("user", "name email profilePicture").populate("subjects", "name"),
    req.query
  )
    .filter()
    .sort()
    .paginate();

  const teachers = await features.query;
  res.json({ success: true, count: teachers.length, data: teachers });
});

// @desc    List gallery images, optionally filtered by category
// @route   GET /api/public/gallery
// @access  Public
const getPublicGallery = asyncHandler(async (req, res) => {
  const features = new ApiFeatures(Gallery.find(), req.query).filter().sort().paginate();
  const images = await features.query;
  res.json({ success: true, count: images.length, data: images });
});

// @desc    List grades/subjects for the public "Courses" page
// @route   GET /api/public/courses
// @access  Public
const getPublicCourses = asyncHandler(async (req, res) => {
  const grades = await Grade.find().select("name academicYear order").sort("order");
  const subjects = await Subject.find().select("name grade").populate("grade", "name");
  res.json({ success: true, data: { grades, subjects } });
});

// @desc    List grades and their sections — used by the student registration form
// @route   GET /api/public/grades-sections
// @access  Public
const getGradesAndSections = asyncHandler(async (req, res) => {
  const [grades, sections] = await Promise.all([
    Grade.find().select("name order").sort("order"),
    Section.find().select("grade name"),
  ]);
  res.json({ success: true, data: { grades, sections } });
});

module.exports = {
  submitContactMessage,
  subscribeNewsletter,
  unsubscribeNewsletter,
  submitAdmission,
  getPublicTeachers,
  getPublicGallery,
  getPublicCourses,
  getGradesAndSections,
};
