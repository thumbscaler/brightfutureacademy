const express = require("express");
const { protect } = require("../middleware/auth");
const { authorize } = require("../middleware/role");
const { ROLES } = require("../utils/constants");
const { uploadAssignmentFile } = require("../middleware/upload");
const ctrl = require("../controllers/teacherController");

const router = express.Router();

router.use(protect, authorize(ROLES.TEACHER));

router.get("/profile", ctrl.getMyProfile);
router.get("/students", ctrl.getMyStudents);
router.get("/students/:studentId/performance", ctrl.getStudentPerformance);

router.get("/attendance", ctrl.getAttendanceForClass);
router.post("/attendance", ctrl.markAttendance);

router.get("/assignments", ctrl.getMyAssignments);
router.post("/assignments", uploadAssignmentFile.single("attachment"), ctrl.createAssignment);
router.patch("/assignments/:id/grade", ctrl.gradeSubmission);
router.delete("/assignments/:id", ctrl.deleteAssignment);

router.get("/exams", ctrl.getMyExams);
router.post("/results/bulk", ctrl.uploadResults);

router.post("/notices", ctrl.publishNotice);

module.exports = router;
