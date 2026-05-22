const winston = require("winston");
const path = require("path");

// Create logs directory if it doesn't exist
const fs = require("fs");
const logsDir = path.join(__dirname, "..", "logs");
if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir);
}

const logger = winston.createLogger({
    level: "info",
    format: winston.format.combine(
        winston.format.timestamp({
            format: "YYYY-MM-DD HH:mm:ss",
        }),
        winston.format.errors({ stack: true }),
        winston.format.splat(),
        winston.format.json(),
    ),
    defaultMeta: { service: "nodejs-webapp" },
    transports: [
        // Write all logs to console
        new winston.transports.Console({
            format: winston.format.combine(
                winston.format.colorize(),
                winston.format.simple(),
            ),
        }),

        // Write all logs to combined.log
        new winston.transports.File({
            filename: path.join(logsDir, "combined.log"),
        }),

        // Write error logs to error.log
        new winston.transports.File({
            filename: path.join(logsDir, "error.log"),
            level: "error",
        }),

        // Write security events to security.log
        new winston.transports.File({
            filename: path.join(logsDir, "security.log"),
        }),
    ],
});

module.exports = logger;
