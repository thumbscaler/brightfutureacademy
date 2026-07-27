const express = require("express");
const { protect } = require("../middleware/auth");
const { authorize } = require("../middleware/role");
const { ROLES } = require("../utils/constants");
const { uploadGalleryImage, uploadExcel } = require("../middleware/upload");

const userCtrl = require("../controllers/management/userController");
const studentCtrl = require("../controllers/management/studentController");
const teacherCtrl = require("../controllers/management/teacherController");
const academicCtrl = require("../controllers/management/academicController");
const examResultCtrl = require("../controllers/management/examResultController");
const attendanceCtrl = require("../controllers/management/attendanceController");
const feeCtrl = require("../controllers/management/feeController");
const contentCtrl = require("../controllers/management/contentController");
const registrationCtrl = require("../controllers/management/registrationController");
const { getDashboardStats } = require("../controllers/management/dashboardController");

const router = express.Router();

router.use(protect, authorize(ROLES.MANAGEMENT));

// Dashboard
router.get("/dashboard/stats", getDashboardStats);

// User accounts
router.get("/users", userCtrl.getUsers);
router.get("/users/:id", userCtrl.getUser);
router.patch("/users/:id/status", userCtrl.setUserActiveStatus);
router.delete("/users/:id", userCtrl.deleteUser);

// Registration approvals (self-registered students/teachers)
router.get("/registrations", registrationCtrl.getRegistrations);
router.patch("/registrations/:id/approve", registrationCtrl.approveRegistration);
router.patch("/registrations/:id/reject", registrationCtrl.rejectRegistration);

// Students
router.get("/students/export/csv", studentCtrl.exportStudentsCsv);
router.get("/students/import/template", studentCtrl.downloadImportTemplate);
router.post("/students/import", uploadExcel.single("file"), studentCtrl.importStudents);
router.get("/students", studentCtrl.getStudents);
router.get("/students/:id", studentCtrl.getStudent);
router.post("/students", studentCtrl.createStudent);
router.put("/students/:id", studentCtrl.updateStudent);
router.patch("/students/:id/secret-key/regenerate", studentCtrl.regenerateSecretKey);
router.delete("/students/:id", studentCtrl.deleteStudent);

// Teachers
router.get("/teachers", teacherCtrl.getTeachers);
router.get("/teachers/:id", teacherCtrl.getTeacher);
router.post("/teachers", teacherCtrl.createTeacher);
router.put("/teachers/:id", teacherCtrl.updateTeacher);
router.delete("/teachers/:id", teacherCtrl.deleteTeacher);

// Grades
router.get("/grades", academicCtrl.getGrades);
router.get("/grades/:id", academicCtrl.getGrade);
router.post("/grades", academicCtrl.createGrade);
router.put("/grades/:id", academicCtrl.updateGrade);
router.put("/grades/:id/subjects", academicCtrl.setGradeSubjects);
router.delete("/grades/:id", academicCtrl.deleteGrade);

// Sections
router.get("/sections", academicCtrl.getSections);
router.get("/sections/:id", academicCtrl.getSection);
router.post("/sections", academicCtrl.createSection);
router.put("/sections/:id", academicCtrl.updateSection);
router.delete("/sections/:id", academicCtrl.deleteSection);

// Subjects
router.get("/subjects/master-list", academicCtrl.getSubjectMasterList);
router.get("/subjects", academicCtrl.getSubjects);
router.get("/subjects/:id", academicCtrl.getSubject);
router.post("/subjects", academicCtrl.createSubject);
router.put("/subjects/:id", academicCtrl.updateSubject);
router.delete("/subjects/:id", academicCtrl.deleteSubject);

// Timetables
router.get("/timetables", academicCtrl.getTimetables);
router.get("/timetables/:id", academicCtrl.getTimetable);
router.post("/timetables", academicCtrl.createTimetable);
router.put("/timetables/:id", academicCtrl.updateTimetable);
router.delete("/timetables/:id", academicCtrl.deleteTimetable);

// Exams
router.get("/exams", examResultCtrl.getExams);
router.get("/exams/:id", examResultCtrl.getExam);
router.post("/exams", examResultCtrl.createExam);
router.put("/exams/:id", examResultCtrl.updateExam);
router.delete("/exams/:id", examResultCtrl.deleteExam);

// Results
router.get("/results", examResultCtrl.getResults);
router.post("/results/bulk", examResultCtrl.bulkUpsertResults);
router.patch("/results/publish", examResultCtrl.setResultsPublished);
router.delete("/results/:id", examResultCtrl.deleteResult);

// Attendance
router.get("/attendance", attendanceCtrl.getAttendance);
router.put("/attendance/:id", attendanceCtrl.updateAttendance);

// Fees
router.get("/fees", feeCtrl.getFees);
router.get("/fees/:id", feeCtrl.getFee);
router.post("/fees/generate", feeCtrl.generateFees);
router.post("/fees/apply-late-fees", feeCtrl.runLateFeeSweep);
router.post("/fees/additional", feeCtrl.createAdditionalFee);
router.put("/fees/:id", feeCtrl.updateFee);
router.patch("/fees/:id/payment", feeCtrl.recordPayment);
router.patch("/fees/:id/mark-paid", feeCtrl.markPaid);
router.delete("/fees/:id", feeCtrl.deleteFee);

// Notices
router.get("/notices", contentCtrl.getNotices);
router.get("/notices/:id", contentCtrl.getNotice);
router.post("/notices", contentCtrl.createNotice);
router.put("/notices/:id", contentCtrl.updateNotice);
router.delete("/notices/:id", contentCtrl.deleteNotice);

// Gallery
router.get("/gallery", contentCtrl.getGalleryImages);
router.post("/gallery", uploadGalleryImage.single("image"), contentCtrl.createGalleryImage);
router.put("/gallery/:id", contentCtrl.updateGalleryImage);
router.delete("/gallery/:id", contentCtrl.deleteGalleryImage);

// Contact messages
router.get("/contact-messages", contentCtrl.getContactMessages);
router.patch("/contact-messages/:id/status", contentCtrl.updateContactMessageStatus);
router.delete("/contact-messages/:id", contentCtrl.deleteContactMessage);

// Admissions
router.get("/admissions", contentCtrl.getAdmissions);
router.get("/admissions/:id", contentCtrl.getAdmission);
router.patch("/admissions/:id/status", contentCtrl.updateAdmissionStatus);
router.delete("/admissions/:id", contentCtrl.deleteAdmission);

module.exports = router;
