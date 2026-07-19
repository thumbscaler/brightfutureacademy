const express = require("express");
const rateLimit = require("express-rate-limit");
const {
  submitContactMessage,
  subscribeNewsletter,
  unsubscribeNewsletter,
  submitAdmission,
  getPublicTeachers,
  getPublicGallery,
  getPublicCourses,
  getGradesAndSections,
} = require("../controllers/publicController");

const router = express.Router();

const formLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many submissions, please try again later." },
});

router.post("/contact", formLimiter, submitContactMessage);
router.post("/newsletter", formLimiter, subscribeNewsletter);
router.post("/newsletter/unsubscribe", formLimiter, unsubscribeNewsletter);
router.post("/admissions", formLimiter, submitAdmission);
router.get("/teachers", getPublicTeachers);
router.get("/gallery", getPublicGallery);
router.get("/courses", getPublicCourses);
router.get("/grades-sections", getGradesAndSections);

module.exports = router;
