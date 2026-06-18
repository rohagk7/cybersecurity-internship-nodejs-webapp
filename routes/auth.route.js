const express = require("express");
const router = express.Router();
const User = require("../models/user.model.js");
const ResetPassword = require("../models/reset-password.model.js");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const Mailgun = require("mailgun.js");
const formData = require("form-data");
const bcrypt = require("bcryptjs");
const validator = require("validator");
const logger = require("../utils/logger");

// ========== WEEK 4: IMPORT SECURITY MONITOR ==========
const SecurityMonitor = require("../middlewares/securityMonitor");

function generateResetToken() {
    return new Promise((resolve, reject) => {
        crypto.randomBytes(32, (err, buffer) => {
            if (err) {
                reject(err);
            } else {
                const token = buffer.toString("hex");
                resolve(token);
            }
        });
    });
}

router.get("/login", (req, res) => {
    res.render("login");
});

// ========== WEEK 4: UPDATED LOGIN WITH SECURITY MONITORING ==========
router.post("/login", async (req, res) => {
    const { email, password } = req.body;

    // Get client IP address
    const clientIP =
        req.ip ||
        req.connection.remoteAddress ||
        req.headers["x-forwarded-for"] ||
        "unknown";

    // ========== WEEK 4: CHECK IF IP IS BLOCKED ==========
    if (SecurityMonitor.isBlocked(clientIP)) {
        logger.warn(`Blocked login attempt from banned IP: ${clientIP}`);
        return res.render("login", {
            error: "Too many failed attempts. Your IP is blocked for 15 minutes. Please try again later.",
        });
    }

    logger.info(`Login attempt: ${email} from IP: ${clientIP}`);

    const user = await User.findOne({ where: { email } });
    const secretKey = process.env.JWT_SECRET || "secret"; // Use env variable if available

    if (!user) {
        // ========== WEEK 4: LOG FAILED ATTEMPT ==========
        SecurityMonitor.logFailedAttempt(clientIP, email, "User not found");
        logger.warn(`Failed login - user not found: ${email}`);
        return res.render("login", { error: "User not found!" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
        // ========== WEEK 4: LOG FAILED ATTEMPT ==========
        SecurityMonitor.logFailedAttempt(clientIP, email, "Wrong password");
        logger.warn(`Failed login - wrong password: ${email}`);
        return res.render("login", { error: "Password is incorrect!" });
    } else {
        // ========== WEEK 4: LOG SUCCESSFUL LOGIN ==========
        SecurityMonitor.logSuccessfulLogin(clientIP, email);

        const payload = {
            id: user.userId,
            email: user.email,
        };
        const token = jwt.sign(payload, secretKey, {
            expiresIn: "1h",
        });

        // ========== WEEK 4: MORE SECURE COOKIE SETTINGS ==========
        res.cookie("token", token, {
            maxAge: 3 * 60 * 60 * 1000, // 3 hours
            path: "/",
            httpOnly: true, // Prevent JavaScript access to cookie
            secure: false, // Set to true if using HTTPS (Replit uses HTTPS in production)
            sameSite: "strict", // Prevent CSRF attacks
        });

        logger.info(`Successful login: ${email}, userId: ${user.userId}`);
        res.redirect("/user/profile");
    }
});

router.get("/register", async (req, res) => {
    res.render("register");
});

router.get("/forget-password", (req, res) => {
    res.render("forget-password");
});

router.get("/forget-password/:token", (req, res) => {
    res.render("password-change", { token: req.params.token });
});

// ========== WEEK 4: UPDATED REGISTER WITH SECURITY MONITORING ==========
router.post("/register", async (req, res) => {
    const { firstName, lastName, userName, email, password } = req.body;

    const clientIP =
        req.ip ||
        req.connection.remoteAddress ||
        req.headers["x-forwarded-for"] ||
        "unknown";

    logger.info(
        `Registration attempt: ${email}, username: ${userName} from IP: ${clientIP}`,
    );

    // Validate email
    if (!validator.isEmail(email)) {
        return res.render("register", { error: "Invalid email format" });
    }

    // Validate username (alphanumeric only)
    if (!validator.isAlphanumeric(userName)) {
        return res.render("register", {
            error: "Username must contain only letters and numbers",
        });
    }

    // ========== WEEK 4: CHECK IF USER EXISTS FIRST (FIXED BUG) ==========
    const existingUser = await User.findOne({
        where: { email },
    });

    if (existingUser) {
        logger.warn(`Registration failed - user exists: ${email}`);
        return res.render("register", { error: "User Already Exists!" });
    }

    // Sanitize inputs (escape HTML)
    const cleanFirstName = validator.escape(firstName);
    const cleanLastName = validator.escape(lastName);
    const cleanUserName = validator.escape(userName);
    const cleanEmail = validator.escape(email);

    // Hash the password
    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(password, saltRounds);

    const newUser = await User.create({
        firstName: cleanFirstName,
        lastName: cleanLastName,
        userName: cleanUserName,
        password: hashedPassword,
        email: cleanEmail,
    });

    // ========== WEEK 4: FIXED BUG - USE newUser INSTEAD OF user ==========
    logger.info(`New user registered: ${email}, userId: ${newUser.userId}`);

    // ========== WEEK 4: LOG SUSPICIOUS IF MANY REGISTRATIONS FROM SAME IP ==========
    SecurityMonitor.logSuspiciousActivity(
        clientIP,
        "New registration",
        `User: ${email}`,
    );

    res.redirect("/auth/login");
});

router.post("/forget-password", async (req, res) => {
    const { email } = req.body;

    const user = await User.findOne({
        where: {
            email,
        },
    });
    if (user) {
        const token = await generateResetToken();
        console.log(token);

        await ResetPassword.create({
            email,
            token,
        });
        console.log(token);
        res.send(
            "Reset token created. Open your terminal (where node app.js is running), copy the token from the logs, and paste it into: http://localhost:3000/auth/forget-password/[TOKEN]",
        );
    } else {
        res.redirect("/auth/login");
    }
});

router.post("/forget-password/:token", async (req, res) => {
    const { token } = req.params;
    const { password } = req.body;

    const reset_password = await ResetPassword.findOne({
        where: {
            token,
        },
    });

    if (reset_password) {
        const user = await User.findOne({
            where: {
                email: reset_password.email,
            },
        });

        if (user) {
            // Hash the new password
            const saltRounds = 10;
            const hashedPassword = await bcrypt.hash(password, saltRounds);
            user.password = hashedPassword;
            await user.save();
            res.redirect("/auth/login");
        } else {
            res.redirect("/auth/login");
        }
    }
});

// Export the router so it can be used in app.js
module.exports = router;
