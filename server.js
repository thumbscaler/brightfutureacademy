require("dotenv").config();
const app = require("./src/app");
const connectDB = require("./src/config/db");
const { startScheduledJobs } = require("./src/utils/scheduler");

const PORT = process.env.PORT || 5000;

async function start() {
  try {
    await connectDB();
    startScheduledJobs();
    app.listen(PORT, () => {
      console.log(`Bright Future Academy API running on port ${PORT} [${process.env.NODE_ENV || "development"}]`);
    });
  } catch (err) {
    console.error("Failed to start server:", err);
    process.exit(1);
  }
}

start();

process.on("unhandledRejection", (err) => {
  console.error("Unhandled Rejection:", err);
});
