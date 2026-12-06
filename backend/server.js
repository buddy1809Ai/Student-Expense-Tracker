const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const dotenv = require("dotenv");

dotenv.config();

const authRoutes = require("./routes/authRoutes");
const expenseRoutes = require("./routes/expenseRoutes");
const budgetRoutes = require("./routes/budgetRoutes");
const aiRoutes = require("./routes/aiRoutes");

function createApp() {
  const app = express();

  const allowedOrigin = process.env.CLIENT_URL || "http://localhost:5173";
  app.use(cors({ origin: allowedOrigin }));
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", (req, res) => {
    const dbReady = mongoose.connection.readyState === 1;
    res.json({ status: dbReady ? "ok" : "degraded", dbReady });
  });

  app.use("/api/auth", authRoutes);
  app.use("/api/expenses", expenseRoutes);
  app.use("/api/budget", budgetRoutes);
  app.use("/api/ai", aiRoutes);

  return app;
}

async function startServer() {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    console.error("MONGO_URI is missing in environment variables.");
    process.exit(1);
  }
  if (!process.env.JWT_SECRET) {
    console.error("JWT_SECRET is missing in environment variables.");
    process.exit(1);
  }

  await mongoose.connect(mongoUri);
  console.log("Connected to MongoDB");

  const port = Number(process.env.PORT || 5000);
  const app = createApp();
  app.listen(port, () => {
    console.log(`Server running on http://localhost:${port}`);
  });
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error("Server failed to start:", err.message);
    process.exit(1);
  });
}

module.exports = { createApp };
