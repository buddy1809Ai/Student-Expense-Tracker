const jwt = require("jsonwebtoken");

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || !secret.trim()) {
    throw new Error("JWT_SECRET environment variable is not set.");
  }
  return secret;
}

/**
 * Verifies the "Authorization: Bearer <token>" header and sets req.userId and req.isDemo.
 */
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Authorization token missing." });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({ error: "Authorization token missing." });
  }

  try {
    const payload = jwt.verify(token, getJwtSecret());
    req.userId = payload.userId;
    req.isDemo = Boolean(payload.isDemo);
    return next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid or expired token." });
  }
}

/**
 * Blocks write actions for the shared read-only demo user without touching real users.
 */
function requireNonDemo(req, res, next) {
  if (req.isDemo) {
    return res.status(403).json({
      error: "Demo account is read-only. Create your own account to add, edit, or delete data.",
    });
  }
  return next();
}

module.exports = {
  getJwtSecret,
  requireAuth,
  requireNonDemo,
};
