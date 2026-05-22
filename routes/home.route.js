const express = require("express");
const router = express.Router();
const User = require("../models/user.model.js");
const Post = require("../models/post.model.js");
const validator = require("validator"); // Add this

router.get("/", async (req, res) => {
    var users = []; // Don't expose all users
    const posts = await Post.findAll({
        limit: 10,
        order: [["createdAt", "DESC"]],
    });

    if (req.query.q) {
        const cleanQuery = validator.escape(req.query.q);
        var users = await User.findAll({
            where: {
                firstName: cleanQuery,
            },
        });
    }

    res.render("home", {
        users,
        posts: posts.map((item, index) => {
            return {
                postId: item.postId,
                title: validator.escape(item.title),
                cover: item.cover,
                content: validator.escape(item.content.substring(0, 50)),
            };
        }),
    });
});

router.get("/post/:postId", async (req, res) => {
    const postId = req.params.postId;

    // Validate postId is a number
    if (!validator.isNumeric(postId)) {
        return res.status(400).send("Invalid post ID");
    }

    const post = await Post.findOne({
        where: { postId },
    });

    if (!post) {
        return res.status(404).send("Post not found");
    }

    res.render("post", {
        post: {
            postId: post.postId,
            title: validator.escape(post.title),
            content: validator.escape(post.content),
            cover: post.cover,
            userId: post.userId,
            createdAt: post.createdAt,
        },
    });
});

module.exports = router;
