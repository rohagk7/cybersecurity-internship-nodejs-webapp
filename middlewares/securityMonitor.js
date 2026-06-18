const winston = require("winston");
const path = require("path");

// Configure Winston logger for security events
const securityLogger = winston.createLogger({
  level: "info",
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json(),
  ),
  transports: [
    new winston.transports.File({
      filename: path.join(__dirname, "../logs/security.log"),
      level: "warn",
    }),
    new winston.transports.Console({
      format: winston.format.simple(),
    }),
  ],
});

// Store failed login attempts in memory (in production, use Redis or database)
const failedAttempts = new Map();

// Configuration
const MAX_FAILED_ATTEMPTS = 5;
const BLOCK_DURATION = 15 * 60 * 1000; // 15 minutes in milliseconds
const ATTEMPT_WINDOW = 10 * 60 * 1000; // 10 minutes window

class SecurityMonitor {
  // Log a failed login attempt
  static logFailedAttempt(ip, username, reason) {
    const now = Date.now();

    if (!failedAttempts.has(ip)) {
      failedAttempts.set(ip, []);
    }

    const attempts = failedAttempts.get(ip);
    attempts.push({ timestamp: now, username, reason });

    // Clean old attempts outside the window
    const validAttempts = attempts.filter(
      (attempt) => now - attempt.timestamp < ATTEMPT_WINDOW,
    );
    failedAttempts.set(ip, validAttempts);

    // Log the attempt
    securityLogger.warn("Failed login attempt", {
      ip,
      username,
      reason,
      attemptCount: validAttempts.length,
      timestamp: new Date().toISOString(),
    });

    // Check if IP should be blocked
    if (validAttempts.length >= MAX_FAILED_ATTEMPTS) {
      this.blockIP(ip);
    }
  }

  // Block an IP address
  static blockIP(ip) {
    const blockUntil = Date.now() + BLOCK_DURATION;
    failedAttempts.set(`blocked_${ip}`, blockUntil);

    securityLogger.error("IP BLOCKED due to multiple failed attempts", {
      ip,
      blockedUntil: new Date(blockUntil).toISOString(),
      duration: "15 minutes",
    });
  }

  // Check if IP is blocked
  static isBlocked(ip) {
    const blockKey = `blocked_${ip}`;
    if (failedAttempts.has(blockKey)) {
      const blockUntil = failedAttempts.get(blockKey);
      if (Date.now() < blockUntil) {
        return true;
      } else {
        // Block expired, remove it
        failedAttempts.delete(blockKey);
        failedAttempts.delete(ip);
        return false;
      }
    }
    return false;
  }

  // Log successful login
  static logSuccessfulLogin(ip, username) {
    securityLogger.info("Successful login", {
      ip,
      username,
      timestamp: new Date().toISOString(),
    });
    // Clear failed attempts on success
    failedAttempts.delete(ip);
  }

  // Log suspicious activity
  static logSuspiciousActivity(ip, activity, details) {
    securityLogger.warn("Suspicious activity detected", {
      ip,
      activity,
      details,
      timestamp: new Date().toISOString(),
    });
  }

  // Get current blocked IPs (for admin dashboard)
  static getBlockedIPs() {
    const blocked = [];
    for (const [key, value] of failedAttempts.entries()) {
      if (key.startsWith("blocked_")) {
        const ip = key.replace("blocked_", "");
        blocked.push({
          ip,
          blockedUntil: new Date(value).toISOString(),
          remainingTime: Math.ceil((value - Date.now()) / 1000) + " seconds",
        });
      }
    }
    return blocked;
  }
}

module.exports = SecurityMonitor;
