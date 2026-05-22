const express = require("express");
const User = require("../models/user.model");
const Post = require("../models/post.model");
const router = express.Router();
const { requireAuth, isAdmin } = require("../middlewares/auth.middleware.js");
const validator = require("validator");
const logger = require("../utils/logger");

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

module.exports = router;
