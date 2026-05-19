import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import compression from "compression";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import morgan from "morgan";
import { initDatabase } from "./config/database.js";
import { logger, stream } from "./config/logger.js";
import authRoutes from "./routes/auth.js";
import todoRoutes from "./routes/todos.js";
import changelogRoutes from "./routes/changelogs.js";

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = process.env.PORT || 3000;

app.set("trust proxy", 1);

app.use(morgan("short", { stream }));

app.use(helmet({ contentSecurityPolicy: false }));
app.use(compression());
app.use(express.json({ limit: "1mb" }));

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "请求过于频繁，请稍后再试" },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "登录尝试过多，请15分钟后再试" },
});

app.use("/api", apiLimiter);
app.use("/api/auth/login", authLimiter);
app.use("/api/auth/register", authLimiter);
app.use("/api/auth/send-code", authLimiter);

app.use("/api/auth", authRoutes);
app.use("/api/todos", todoRoutes);
app.use("/api/changelogs", changelogRoutes);
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", uptime: process.uptime() });
});

const publicDir = path.join(__dirname, "../public");
app.use(express.static(publicDir, { maxAge: "7d", immutable: true }));

app.get("{*splat}", (_req, res) => {
  res.sendFile(path.join(publicDir, "index.html"));
});

function start() {
  initDatabase();

  const server = app.listen(port, () => {
    logger.info(`Modo running at http://localhost:${port}`);
  });

  server.timeout = 30000;
  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;
}

start();
