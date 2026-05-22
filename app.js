const express = require("express");
const sequelize = require("./database/sequelize-connect.js");
const authRoute = require("./routes/auth.route.js");
const userRoute = require("./routes/user.route.js");
const homeRoute = require("./routes/home.route.js");
const adminRoute = require("./routes/admin.route.js");
const cookieParser = require("cookie-parser");
const path = require("path");
const { isAdmin } = require("./middlewares/auth.middleware.js");

const app = express();
const helmet = require("helmet");
app.use(
    helmet({
        contentSecurityPolicy: false, // Allow inline scripts (for tabs to work)
        crossOriginEmbedderPolicy: false, // Allow file uploads
    }),
);
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(cookieParser());

// const csrf = require("csurf");
// const csrfProtection = csrf({ cookie: true });
// app.use(csrfProtection);
// app.use((req, res, next) => {
//     res.locals.csrfToken = req.csrfToken();
//     next();
// });
// app.use((err, req, res, next) => {
//     if (err.code === "EBADCSRFTOKEN") {
//         // CSRF token validation failed
//         res.status(403).send("Invalid CSRF token. Form submission rejected.");
//     } else {
//         next(err);
//     }
// });
const port = process.env.PORT || 5000;

// Mount authentication routes under /auth
app.use("/auth", authRoute);
app.use("/user", userRoute);
app.use("/admin", isAdmin, adminRoute);
app.use("/", homeRoute);

app.use(express.static(path.join(__dirname, "static")));

// Set EJS as the template engine
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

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
