const dns = require("dns");
const mongoose = require("mongoose");

// Some networks/routers hand out a DNS server that can't answer SRV queries (used by
// mongodb+srv:// URIs), even though it resolves plain A records fine. Node's own resolver
// then fails with ECONNREFUSED on querySrv. Point it at public resolvers as a fallback.
if (process.env.MONGO_URI?.startsWith("mongodb+srv://")) {
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
}

async function connectDB() {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    throw new Error("MONGO_URI is not set in environment variables");
  }

  mongoose.set("strictQuery", true);

  const conn = await mongoose.connect(uri);
  console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);

  mongoose.connection.on("error", (err) => {
    console.error("MongoDB connection error:", err);
  });

  return conn;
}

module.exports = connectDB;
