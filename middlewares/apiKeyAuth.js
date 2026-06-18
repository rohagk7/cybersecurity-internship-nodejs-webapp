// In-memory API key store
const apiKeys = new Map([
  [
    "dev_key_12345",
    { name: "Development Client", permissions: ["read", "write"] },
  ],
  ["mobile_app_key_67890", { name: "Mobile App", permissions: ["read"] }],
]);

// Load from environment variable if available
if (process.env.API_KEYS) {
  const envKeys = process.env.API_KEYS.split(",");
  envKeys.forEach((key, index) => {
    apiKeys.set(key.trim(), {
      name: `Env Key ${index + 1}`,
      permissions: ["read", "write"],
    });
  });
}

const apiKeyAuth = (req, res, next) => {
  // Skip API key check for browser users (they use JWT)
  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith("Bearer ")
  ) {
    return next();
  }

  const apiKey = req.headers["x-api-key"] || req.query.api_key;

  if (!apiKey) {
    return res.status(401).json({
      error: "API key required",
      message: "Please provide an API key via X-API-Key header",
    });
  }

  const keyData = apiKeys.get(apiKey);

  if (!keyData) {
    return res.status(403).json({
      error: "Invalid API key",
    });
  }

  req.apiKey = keyData;
  req.authType = "apikey";

  next();
};

const requirePermission = (permission) => {
  return (req, res, next) => {
    if (
      req.authType === "apikey" &&
      !req.apiKey.permissions.includes(permission)
    ) {
      return res.status(403).json({
        error: "Insufficient permissions",
        required: permission,
      });
    }
    next();
  };
};

module.exports = { apiKeyAuth, requirePermission, apiKeys };
