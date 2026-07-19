const asyncHandler = require("express-async-handler");
const { verifyAccessToken } = require("../utils/generateTokens");
const User = require("../models/User");

const protect = asyncHandler(async (req, res, next) => {
  let token;
  const authHeader = req.headers.authorization;

  if (authHeader && authHeader.startsWith("Bearer ")) {
    token = authHeader.split(" ")[1];
  }

  if (!token) {
    res.status(401);
    throw new Error("Not authorized — no token provided");
  }

  let decoded;
  try {
    decoded = verifyAccessToken(token);
  } catch (err) {
    res.status(401);
    throw new Error("Not authorized — invalid or expired token");
  }

  const user = await User.findById(decoded.id);
  if (!user || !user.isActive) {
    res.status(401);
    throw new Error("Not authorized — user not found or inactive");
  }

  if (user.refreshTokenVersion !== decoded.tokenVersion) {
    res.status(401);
    throw new Error("Not authorized — session has been invalidated");
  }

  req.user = user;
  next();
});

module.exports = { protect };
