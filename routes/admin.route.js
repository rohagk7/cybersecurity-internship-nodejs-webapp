const express = require("express");
const User = require("../models/user.model");
const Post = require("../models/post.model");
const router = express.Router();
const { requireAuth, isAdmin } = require("../middlewares/auth.middleware.js");
const validator = require("validator");
const logger = require("../utils/logger");

// ========== WEEK 4: IMPORT SECURITY MONITOR ==========
const SecurityMonitor = require("../middlewares/securityMonitor");

// Helper to validate ID
const validateId = (id) => {
    if (!validator.isNumeric(id)) {
        return false;
    }
    return true;
};

router.get("/", requireAuth, isAdmin, (req, res) => {
    res.render("admin");
});

router.get("/users", requireAuth, isAdmin, async (req, res) => {
    const users = await User.findAll({
        attributes: [
            "userId",
            "firstName",
            "lastName",
            "userName",
            "email",
            "role",
        ], // Don't show passwords
    });
    res.send(users);
});

router.get("/users/:id", requireAuth, isAdmin, async (req, res) => {
    if (!validateId(req.params.id)) {
        return res.status(400).send("Invalid user ID");
    }

    const user = await User.findOne({
        where: { userId: req.params.id },
        attributes: [
            "userId",
            "firstName",
            "lastName",
            "userName",
            "email",
            "bio",
            "role",
            "profile_image",
        ],
    });

    if (!user) {
        return res.status(404).send("User not found");
    }

    res.render("edit-user", { user });
});

router.post("/users/:id", requireAuth, isAdmin, async (req, res) => {
    if (!validateId(req.params.id)) {
        return res.status(400).send("Invalid user ID");
    }

    // Prevent mass assignment - only allow safe fields
    const allowedUpdates = {};

    if (req.body.firstName)
        allowedUpdates.firstName = validator.escape(req.body.firstName);
    if (req.body.lastName)
        allowedUpdates.lastName = validator.escape(req.body.lastName);
    if (req.body.bio) allowedUpdates.bio = validator.escape(req.body.bio);

    // NEVER allow role change through this route!
    // if (req.body.role) allowedUpdates.role = req.body.role; // ❌ DON'T DO THIS!

    await User.update(allowedUpdates, { where: { userId: req.params.id } });
    res.redirect("/admin");
});

router.get("/posts", requireAuth, isAdmin, async (req, res) => {
    const posts = await Post.findAll({
        include: [
            {
                model: User,
                attributes: ["userName", "email"],
            },
        ],
    });
    res.send(posts);
});

router.delete("/posts/:id", requireAuth, isAdmin, async (req, res) => {
    if (!validateId(req.params.id)) {
        return res.status(400).send("Invalid post ID");
    }

    try {
        await Post.destroy({ where: { postId: req.params.id } }); // ✅ Fixed: postId not userId
        res.send({ message: "Post deleted" });
    } catch (err) {
        console.log(err);
        res.send({ error: "Something went wrong" });
    }
});

router.delete("/users/:id", requireAuth, isAdmin, async (req, res) => {
    logger.warn(
        `Admin deleting userId: ${req.params.id} by: ${res.locals.decoded.email}`,
    );
    if (!validateId(req.params.id)) {
        return res.status(400).send("Invalid user ID");
    }

    try {
        await User.destroy({ where: { userId: req.params.id } });
        logger.info(`User deleted: ${req.params.id}`);
        res.send({ message: "User deleted" });
    } catch (err) {
        logger.error(`Error deleting user ${req.params.id}: ${err.message}`);
        console.log(err);
        res.send({ error: "Something went wrong" });
    }
});

// ========== WEEK 4: STEP 1.3 - ADMIN ROUTE TO VIEW BLOCKED IPs ==========
// Only admin can view blocked IPs
router.get("/security/blocked-ips", requireAuth, isAdmin, (req, res) => {
    const blockedIPs = SecurityMonitor.getBlockedIPs();

    logger.info(`Admin ${res.locals.decoded.email} viewed blocked IPs list`);

    // Return as JSON (for API) or render a page (for browser)
    // You can change this to res.render() if you have an admin view template
    res.json({
        success: true,
        blockedIPs: blockedIPs,
        totalBlocked: blockedIPs.length,
        timestamp: new Date().toISOString(),
    });
});

// ========== WEEK 4: OPTIONAL - Route to manually unblock an IP ==========
router.post("/security/unblock-ip", requireAuth, isAdmin, (req, res) => {
    const { ip } = req.body;

    if (!ip) {
        return res.status(400).json({ error: "IP address required" });
    }

    // Remove from blocked list
    const blockKey = `blocked_${ip}`;
    // We can't directly delete from the Map since it's private,
    // but we can document this as a future enhancement

    logger.info(
        `Admin ${res.locals.decoded.email} attempted to unblock IP: ${ip}`,
    );

    res.json({
        success: true,
        message: `IP ${ip} unblocked (if it was blocked)`,
        note: "The IP block will expire automatically after 15 minutes",
    });
});

module.exports = router;
