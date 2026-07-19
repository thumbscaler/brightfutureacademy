const asyncHandler = require("express-async-handler");
const Student = require("../../models/Student");
const Teacher = require("../../models/Teacher");
const User = require("../../models/User");
const Fee = require("../../models/Fee");
const Attendance = require("../../models/Attendance");
const Admission = require("../../models/Admission");
const { APPROVAL_STATUS } = require("../../utils/constants");

// @desc    Aggregate stats for the management dashboard overview
// @route   GET /api/management/dashboard/stats
const getDashboardStats = asyncHandler(async (req, res) => {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const [
    totalStudents,
    activeTeachers,
    pendingFeesAgg,
    monthlyRevenueAgg,
    newAdmissionsThisMonth,
    attendanceLast30Days,
    pendingRegistrations,
  ] = await Promise.all([
    Student.countDocuments({ status: "active" }),
    Teacher.countDocuments({ status: "active" }),
    Fee.aggregate([
      { $match: { status: { $in: ["pending", "overdue", "partial"] } } },
      { $group: { _id: null, total: { $sum: { $subtract: ["$amountDue", "$amountPaid"] } } } },
    ]),
    Fee.aggregate([
      { $match: { paidDate: { $gte: startOfMonth } } },
      { $group: { _id: null, total: { $sum: "$amountPaid" } } },
    ]),
    Admission.countDocuments({ createdAt: { $gte: startOfMonth } }),
    Attendance.aggregate([
      { $match: { date: { $gte: thirtyDaysAgo } } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    User.countDocuments({ approvalStatus: APPROVAL_STATUS.PENDING }),
  ]);

  const attendanceBreakdown = attendanceLast30Days.reduce((acc, cur) => {
    acc[cur._id] = cur.count;
    return acc;
  }, {});
  const totalAttendanceRecords = Object.values(attendanceBreakdown).reduce((a, b) => a + b, 0);
  const presentCount = attendanceBreakdown.present || 0;
  const attendanceRate = totalAttendanceRecords ? Math.round((presentCount / totalAttendanceRecords) * 100) : 0;

  res.json({
    success: true,
    data: {
      totalStudents,
      activeTeachers,
      pendingFees: pendingFeesAgg[0]?.total || 0,
      monthlyRevenue: monthlyRevenueAgg[0]?.total || 0,
      newAdmissionsThisMonth,
      pendingRegistrations,
      attendance: {
        last30Days: attendanceBreakdown,
        attendanceRatePercent: attendanceRate,
      },
    },
  });
});

module.exports = { getDashboardStats };
