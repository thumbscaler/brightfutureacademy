const express = require("express");
const { protect } = require("../middleware/auth");
const { authorize } = require("../middleware/role");
const { ensureOwnChild } = require("../middleware/ownChild");
const { ROLES } = require("../utils/constants");
const ctrl = require("../controllers/parentController");

const router = express.Router();

router.use(protect, authorize(ROLES.PARENT));

router.get("/children", ctrl.getChildren);
router.post("/children", ctrl.addChild);

router.get("/children/:childId/dashboard", ensureOwnChild, ctrl.getChildDashboard);
router.get("/children/:childId/attendance", ensureOwnChild, ctrl.getChildAttendance);
router.get("/children/:childId/fees", ensureOwnChild, ctrl.getChildFees);
router.get("/children/:childId/homework", ensureOwnChild, ctrl.getChildHomework);
router.get("/children/:childId/results", ensureOwnChild, ctrl.getChildResults);
router.get("/children/:childId/report-card/:examId", ensureOwnChild, ctrl.downloadChildReportCard);

router.get("/notices", ctrl.getNotices);

module.exports = router;
