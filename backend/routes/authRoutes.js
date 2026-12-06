const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { getJwtSecret, requireAuth } = require("../middleware/authMiddleware");
const { DEMO_USER_EMAIL, ensureDemoUserSeeded } = require("../scripts/seedDemo");

const router = express.Router();

function createAuthToken(user) {
  return jwt.sign(
    { userId: String(user._id), isDemo: Boolean(user.isDemo) },
    getJwtSecret(),
    { expiresIn: "7d" }
  );
}

function serializeUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    isDemo: Boolean(user.isDemo),
  };
}

// POST /api/auth/register
router.post("/register", async (req, res) => {
  try {
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const email =
      typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";

    if (!name) {
      return res.status(400).json({ error: "Name is required." });
    }
    if (!email || !email.includes("@")) {
      return res.status(400).json({ error: "Valid email is required." });
    }
    if (email === DEMO_USER_EMAIL) {
      return res.status(403).json({ error: "Reserved demo email. Please use your own email." });
    }
    if (password.length < 8) {
      return res
        .status(400)
        .json({ error: "Password must be at least 8 characters long." });
    }

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({ error: "Email is already registered." });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, passwordHash });
    const token = createAuthToken(user);

    return res.status(201).json({ token, user: serializeUser(user) });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: "Email is already registered." });
    }
    return res.status(500).json({ error: "Registration failed." });
  }
});

// POST /api/auth/login
router.post("/login", async (req, res) => {
  try {
    const email =
      typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required." });
    }

    const user = await User.findOne({ email });
    if (!user || user.isDemo) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const token = createAuthToken(user);
    return res.json({ token, user: serializeUser(user) });
  } catch (err) {
    return res.status(500).json({ error: "Login failed." });
  }
});

// POST /api/auth/demo (takes NO request body inputs; issues JWT strictly for hardcoded demo account)
router.post("/demo", async (req, res) => {
  try {
    const demoUser = await ensureDemoUserSeeded();
    const token = createAuthToken(demoUser);
    return res.json({ token, user: serializeUser(demoUser) });
  } catch (err) {
    return res.status(500).json({ error: "Could not start demo session." });
  }
});

// GET /api/auth/me
router.get("/me", requireAuth, async (req, res) => {
  try {
    const user = await User.findById(req.userId).select("_id name email isDemo createdAt");
    if (!user) {
      return res.status(404).json({ error: "User not found." });
    }
    return res.json({ user: serializeUser(user) });
  } catch (err) {
    return res.status(500).json({ error: "Could not fetch user profile." });
  }
});

module.exports = router;
