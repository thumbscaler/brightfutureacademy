const express = require("express");
const { protect } = require("../middleware/auth");
const { authorize } = require("../middleware/role");
const { ROLES } = require("../utils/constants");
const { uploadAssignmentFile, uploadProfilePicture } = require("../middleware/upload");
const ctrl = require("../controllers/studentController");

const router = express.Router();

router.use(protect, authorize(ROLES.STUDENT));

router.get("/dashboard", ctrl.getDashboard);
router.get("/profile", ctrl.getMyProfile);
router.put("/profile", ctrl.updateMyProfile);
router.post("/profile/picture", uploadProfilePicture.single("profilePicture"), ctrl.uploadProfilePicture);

router.get("/assignments", ctrl.getMyAssignments);
router.post("/assignments/:id/submit", uploadAssignmentFile.single("file"), ctrl.submitAssignment);

router.get("/results", ctrl.getMyResults);
router.get("/admit-card/:examId", ctrl.downloadAdmitCard);
router.get("/report-card/:examId", ctrl.downloadReportCard);
router.get("/documents", ctrl.getMyDocuments);

module.exports = router;
