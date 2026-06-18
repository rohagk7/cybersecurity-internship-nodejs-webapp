const express = require("express");
const sequelize = require("./database/sequelize-connect.js");
const authRoute = require("./routes/auth.route.js");
const userRoute = require("./routes/user.route.js");
const homeRoute = require("./routes/home.route.js");
const adminRoute = require("./routes/admin.route.js");
const cookieParser = require("cookie-parser");
const path = require("path");
const { isAdmin } = require("./middlewares/auth.middleware.js");

// ========== WEEK 4: IMPORT RATE LIMITERS ==========
const {
    generalLimiter,
    authLimiter,
    passwordResetLimiter,
} = require("./middlewares/rateLimiter");

// ========== WEEK 4: IMPORT API KEY AUTH ==========
const { apiKeyAuth, requirePermission } = require("./middlewares/apiKeyAuth");

// ========== WEEK 4: IMPORT SECURITY HEADERS ==========
const securityHeaders = require("./middlewares/securityHeaders");

const app = express();

// ========== WEEK 4: APPLY SECURITY HEADERS FIRST ==========
app.use(securityHeaders);

// ========== WEEK 4: APPLY HELMET WITH CSP & HSTS ==========
const helmet = require("helmet");
app.use(
    helmet({
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                styleSrc: ["'self'", "'unsafe-inline'", "https:"],
                scriptSrc: ["'self'"],
                imgSrc: ["'self'", "data:", "https:"],
                connectSrc: ["'self'"],
                fontSrc: ["'self'", "https:"],
                objectSrc: ["'none'"],
                mediaSrc: ["'self'"],
                frameSrc: ["'none'"],
                upgradeInsecureRequests: [],
            },
        },
        hsts: {
            maxAge: 31536000, // 1 year in seconds
            includeSubDomains: true,
            preload: true,
        },
        crossOriginEmbedderPolicy: false, // Allow file uploads
        referrerPolicy: {
            policy: "strict-origin-when-cross-origin",
        },
    }),
);

// ========== WEEK 4: APPLY CORS ==========
const cors = require("cors");

const whitelist = [
    "http://localhost:3000",
    "https://your-replit-url.replit.app", // Replace with your actual Replit URL
];

const corsOptions = {
    origin: function (origin, callback) {
        if (!origin) return callback(null, true);
        if (whitelist.indexOf(origin) !== -1) {
            callback(null, true);
        } else {
            callback(new Error("Not allowed by CORS"));
        }
    },
    methods: ["GET", "POST", "PUT", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization", "X-API-Key"],
    credentials: true,
    maxAge: 86400,
};

app.use(cors(corsOptions));

// ========== WEEK 4: APPLY RATE LIMITING ==========
app.use(generalLimiter);
app.use("/auth/login", authLimiter);
app.use("/auth/register", authLimiter);
app.use("/auth/forget-password", passwordResetLimiter);

// Body parsers
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(cookieParser());

// ========== WEEK 4: API KEY PROTECTED ROUTES ==========
// Public API endpoints that require API key (for external apps)
app.get("/api/public/posts", apiKeyAuth, async (req, res) => {
    const Post = require("./models/post.model");
    try {
        const posts = await Post.findAll({
            include: [
                {
                    model: require("./models/user.model"),
                    attributes: ["userName", "email"],
                },
            ],
            limit: 10,
        });
        res.json({
            success: true,
            data: posts,
            client: req.apiKey ? req.apiKey.name : "Unknown",
        });
    } catch (error) {
        res.status(500).json({ error: "Failed to fetch posts" });
    }
});

app.post(
    "/api/public/posts",
    apiKeyAuth,
    requirePermission("write"),
    async (req, res) => {
        res.json({
            success: true,
            message: "Post created via API",
            client: req.apiKey.name,
        });
    },
);

// Mount authentication routes under /auth
app.use("/auth", authRoute);
app.use("/user", userRoute);
app.use("/admin", isAdmin, adminRoute);
app.use("/", homeRoute);

app.use(express.static(path.join(__dirname, "static")));

// Set EJS as the template engine
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

const port = process.env.PORT || 5000;

async function startServer() {
    try {
        await sequelize.authenticate();
        await sequelize.sync();
        console.log("Connected To Database Successfully!");
        app.listen(port, "0.0.0.0", () => {
            console.log(`Web Application Listening On Port ${port}`);
        });
    } catch (error) {
        console.error("Unable To Connect To The Database!", error);
        process.exit(1);
    }
}

startServer();
