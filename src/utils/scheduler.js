const cron = require("node-cron");
const { generateMonthlyFees, applyLateFees } = require("./feeEngine");

function startScheduledJobs() {
  // 00:15 on the 1st of every month — create this month's fee invoices.
  cron.schedule("15 0 1 * *", async () => {
    try {
      const result = await generateMonthlyFees();
      console.log(`[scheduler] Monthly fees generated:`, result);
    } catch (err) {
      console.error("[scheduler] Monthly fee generation failed:", err);
    }
  });

  // 00:30 every day — apply late fees to anything still unpaid.
  cron.schedule("30 0 * * *", async () => {
    try {
      const result = await applyLateFees();
      console.log(`[scheduler] Late fees checked:`, result);
    } catch (err) {
      console.error("[scheduler] Late fee application failed:", err);
    }
  });

  console.log("[scheduler] Fee automation jobs scheduled");
}

module.exports = { startScheduledJobs };
