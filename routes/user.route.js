const express = require("express");
const router = express.Router();
const User = require("../models/user.model.js");
const jwt = require("jsonwebtoken");
const { requireAuth } = require("../middlewares/auth.middleware.js");
const multer = require("multer");
const { where } = require("sequelize");
const Post = require("../models/post.model.js");
const validator = require("validator");
const bcrypt = require("bcryptjs");
const logger = require("../utils/logger");

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, "static/user_files/");
    },
    filename: function (req, file, cb) {
        cb(null, file.originalname);
    },
});
const upload = multer({ storage: storage });

router.get("/profile", requireAuth, async (req, res) => {
    const user = await User.findOne({
        where: { email: res.locals.decoded.email },
    });

    if (user) {
        // Sanitize user data before rendering
        const sanitizedUser = {
            ...user.toJSON(),
            userName: validator.escape(user.userName),
            firstName: validator.escape(user.firstName),
            lastName: validator.escape(user.lastName),
            bio: user.bio ? validator.escape(user.bio) : "",
            email: validator.escape(user.email),
            profile_image: user.profile_image,
            role: user.role,
            userId: user.userId,
            createdAt: user.createdAt,
            updatedAt: user.updatedAt,
        };

        res.render("profile", { user: sanitizedUser });
    } else {
        res.redirect("/auth/login");
    }
});

router.post(
    "/profile",
    requireAuth,
    upload.single("profile_image"),
    async (req, res) => {
        const profile_image = req.file?.originalname;
        const { firstName, lastName, bio } = req.body;
        const { current_password, new_password, confirm_new_password } =
            req.body;

        if (profile_image) {
            const static_path = `/user_files/${profile_image}`;

            await User.update(
                { profile_image: static_path },
                { where: { email: res.locals.decoded.email } },
            );
        } else if (current_password && new_password && confirm_new_password) {
            const user = await User.findOne({
                where: {
                    email: res.locals.decoded.email,
                },
            });

            const isMatch = await bcrypt.compare(
                current_password,
                user.password,
            );
            if (isMatch) {
                if (new_password === confirm_new_password) {
                    const saltRounds = 10;
                    const hashedNewPassword = await bcrypt.hash(
                        new_password,
                        saltRounds,
                    );

                    await User.update(
                        { password: hashedNewPassword },
                        { where: { email: res.locals.decoded.email } },
                    );
                    res.redirect("/user/logout");
                } else {
                    res.redirect("/user/profile");
                }
            } else {
                res.redirect("/user/profile");
            }
        } else {
            const updateData = { ...req.body };
            if (updateData.bio) {
                updateData.bio = validator.escape(updateData.bio);
            }
            delete updateData.password;
            delete updateData.email;
            delete updateData.userId;

            await User.update(updateData, {
                where: { email: res.locals.decoded.email },
            });
            res.redirect("/user/profile");
        }
        if (current_password && new_password && confirm_new_password) {
            logger.info(`Password change attempt: ${res.locals.decoded.email}`);
            const isMatch = await bcrypt.compare(
                current_password,
                user.password,
            );
            if (!isMatch) {
                logger.warn(
                    `Password change failed - wrong current password: ${res.locals.decoded.email}`,
                );
            } else {
                logger.info(
                    `Password changed successfully: ${res.locals.decoded.email}`,
                );
            }
        }
    },
);

router.get("/logout", requireAuth, (req, res) => {
    res.clearCookie("token").redirect("/auth/login");
});

router.get("/posts/create", requireAuth, (req, res) => {
    res.render("create_post");
});

router.post(
    "/posts/create",
    upload.single("cover"),
    requireAuth,
    async (req, res) => {
        const { title, content } = req.body;
        logger.info(`Post creation attempt by: ${res.locals.decoded.email}`);
        const cover = req.file?.originalname;

        if (!title || !title.trim()) {
            return res.render("create_post", { error: "Title is required" });
        }

        if (!content || !content.trim()) {
            return res.render("create_post", { error: "Content is required" });
        }

        if (title.length > 200) {
            return res.render("create_post", {
                error: "Title must be less than 200 characters",
            });
        }

        const cleanTitle = validator.escape(title);
        const cleanContent = validator.escape(content);

        const user = await User.findOne({
            where: { email: res.locals.decoded.email },
        });

        await Post.create({
            userId: user.userId,
            title: cleanTitle,
            content: cleanContent,
            cover,
        });
        logger.info(`Post created: "${cleanTitle}" by userId: ${user.userId}`);
        res.redirect("/user/profile");
    },
);

router.get("/posts", requireAuth, async (req, res) => {
    const user = await User.findOne({
        where: { email: res.locals.decoded.email },
    });
    const posts = await Post.findAll({
        where: { userId: user.userId },
    });

    // Sanitize posts before sending
    const sanitizedPosts = posts.map((post) => ({
        ...post.toJSON(),
        title: validator.escape(post.title),
        content: post.content ? validator.escape(post.content) : "",
        cover: post.cover,
        postId: post.postId,
        userId: post.userId,
        createdAt: post.createdAt,
        updatedAt: post.updatedAt,
    }));

    res.send(sanitizedPosts);
});

router.delete("/posts/:id", requireAuth, async (req, res) => {
    const { id } = req.params;
    await Post.destroy({ where: { postId: id } });
    res.send({ message: "Post has been deleted successfully!" });
});

router.get("/posts/:id", requireAuth, async (req, res) => {
    const { id } = req.params;
    const post = await Post.findOne({ where: { postId: id } });

    if (post) {
        // Sanitize post before rendering
        const sanitizedPost = {
            ...post.toJSON(),
            title: validator.escape(post.title),
            content: post.content ? validator.escape(post.content) : "",
            cover: post.cover,
            postId: post.postId,
            userId: post.userId,
            createdAt: post.createdAt,
            updatedAt: post.updatedAt,
        };

        res.render("update-post", { post: sanitizedPost });
    } else {
        res.status(404).send("Post not found");
    }
});

router.post(
    "/posts/:id",
    requireAuth,
    upload.single("cover"),
    async (req, res) => {
        const { id } = req.params;
        const { title, content } = req.body;
        const cover = req.file?.originalname;

        if (!title || !title.trim()) {
            return res.send("Title is required");
        }

        if (!content || !content.trim()) {
            return res.send("Content is required");
        }

        if (title.length > 200) {
            return res.send("Title must be less than 200 characters");
        }

        const cleanTitle = validator.escape(title);
        const cleanContent = validator.escape(content);

        await Post.update(
            { title: cleanTitle, content: cleanContent, cover },
            { where: { postId: id } },
        );
        res.redirect("/user/profile");
    },
);
module.exports = router;
