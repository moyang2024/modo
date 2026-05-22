import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import compression from "compression";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import morgan from "morgan";
import { initDatabase, getDb } from "./config/database.js";
import { encryptTodoText } from "./config/secrets.js";
import { logger, stream } from "./config/logger.js";
import authRoutes from "./routes/auth.js";
import todoRoutes from "./routes/todos.js";
import changelogRoutes from "./routes/changelogs.js";
import settingsRoutes from "./routes/settings.js";
import notificationRoutes, { sendDailyNotifications } from "./routes/notifications.js";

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

const wechatLoginLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "请求过于频繁，请稍后再试" },
});
app.use("/api/auth/wechat-login", wechatLoginLimiter);

const bindEmailLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "操作过于频繁，请稍后再试" },
});
app.use("/api/auth/bind-email", bindEmailLimiter);

app.use("/api/auth", authRoutes);
app.use("/api/todos", todoRoutes);
app.use("/api/changelogs", changelogRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/notifications", notificationRoutes);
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
  migrateEncryptTodos();

  const db = getDb();

  // Daily notification scheduler — runs every 60 seconds
  setInterval(() => {
    sendDailyNotifications(db).catch(err => console.error("Notification scheduler error:", err));
  }, 60_000);

  const server = app.listen(port, () => {
    logger.info(`Modo running at http://localhost:${port}`);
  });

  server.timeout = 30000;
  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;
}

function migrateEncryptTodos(): void {
  const db = getDb();
  const BATCH_SIZE = 500;
  const select = db.prepare(
    "SELECT id, text FROM todos WHERE text NOT LIKE 'ENC:%' LIMIT ?"
  );
  const update = db.prepare("UPDATE todos SET text = ? WHERE id = ?");
  const migrateBatch = db.transaction((rows: { id: string; text: string }[]) => {
    for (const row of rows) {
      update.run(encryptTodoText(row.text), row.id);
    }
  });

  let migrated = 0;

  while (true) {
    const rows = select.all(BATCH_SIZE) as { id: string; text: string }[];
    if (rows.length === 0) break;

    try {
      migrateBatch(rows);
      migrated += rows.length;
    } catch (err) {
      logger.error(`Migration batch failed (${rows.length} rows), stopping:`, err);
      break;
    }
  }

  if (migrated > 0) {
    logger.info(`Migrated ${migrated} todos to encrypted storage`);
  }
}

start();
