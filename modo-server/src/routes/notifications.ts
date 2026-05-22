import { Router, type Request, type Response } from "express";
import crypto from "crypto";
import type Database from "better-sqlite3";
import { all, get, run } from "../config/database.js";
import { authMiddleware } from "../middleware/auth.js";
import { logger } from "../config/logger.js";
import { decryptTodoText } from "../config/secrets.js";
import type { TodoRow, SettingsRow } from "../types/index.js";

const router = Router();
router.use(authMiddleware);

interface AuthedRequest extends Request {
  userId: string;
}

// GET /notifications/check
router.get("/check", (req: Request, res: Response) => {
  try {
    const { userId } = req as AuthedRequest;

    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const hhmm = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");

    // Todos with reminder_time <= now that are not done
    const reminderRows = all<TodoRow>(
      "SELECT * FROM todos WHERE user_id = ? AND date = ? AND done = 0 AND reminder_time IS NOT NULL AND reminder_time <= ? ORDER BY reminder_time",
      [userId, today, hhmm]
    );

    const todos = reminderRows.map((row) => ({
      id: row.id,
      text: decryptTodoText(row.text),
      priority: row.priority,
      date: row.date,
    }));

    // User daily reminder settings
    const settings = get<SettingsRow>("SELECT * FROM user_settings WHERE user_id = ?", [userId]);
    const dailyEnabled = settings ? settings.daily_reminder_enabled === 1 : true;
    const dailyTime = settings?.daily_reminder_time ?? "09:00";

    // Today's undone todos count
    const todayRows = all<TodoRow>(
      "SELECT * FROM todos WHERE user_id = ? AND date = ? AND done = 0",
      [userId, today]
    );
    const total = todayRows.length;
    const urgent = todayRows.filter((r) => r.priority === "high").length;

    const shouldNotify = dailyEnabled && hhmm >= dailyTime;

    res.json({
      todos,
      daily: { shouldNotify, total, urgent },
    });
  } catch (err) {
    logger.error("Failed to check notifications:", err);
    res.status(500).json({ error: "检查通知失败" });
  }
});

// POST /notifications/subscribe
router.post("/subscribe", (req: Request, res: Response) => {
  try {
    const { userId } = req as AuthedRequest;
    const { tickset } = req.body;

    if (!tickset) {
      res.status(400).json({ error: "tickset is required" });
      return;
    }

    const user = get<{ openid: string | null }>("SELECT openid FROM users WHERE id = ?", [userId]);
    if (!user || !user.openid) {
      res.status(400).json({ error: "WeChat openid required" });
      return;
    }

    const id = crypto.randomUUID();
    run("INSERT INTO subscribe_tokens (id, user_id, tickset) VALUES (?, ?, ?)", [id, userId, tickset]);

    res.json({ success: true });
  } catch (err) {
    logger.error("Failed to subscribe:", err);
    res.status(500).json({ error: "订阅失败" });
  }
});

// In-memory access_token cache
let accessToken = "";
let tokenExpiresAt = 0;

async function getAccessToken(): Promise<string> {
  if (accessToken && Date.now() < tokenExpiresAt) return accessToken;
  const appid = process.env.WECHAT_APPID;
  const secret = process.env.WECHAT_APPSECRET;
  if (!appid || !secret) throw new Error("WECHAT_APPID or WECHAT_APPSECRET not set");
  const res = await fetch(
    `https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=${appid}&secret=${secret}`
  );
  const data = await res.json() as any;
  if (!data.access_token) throw new Error(`WeChat access_token error: ${JSON.stringify(data)}`);
  accessToken = data.access_token;
  tokenExpiresAt = Date.now() + (data.expires_in - 300) * 1000;
  return accessToken;
}

export async function sendDailyNotifications(db: Database.Database): Promise<void> {
  const templateId = process.env.WECHAT_SUBSCRIBE_TEMPLATE_ID;
  if (!templateId) return;

  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = now.getMinutes();
  const currentHHMM = `${hh}:${String(mm).padStart(2, "0")}`;
  const prevHHMM = `${hh}:${String(Math.max(0, mm - 1)).padStart(2, "0")}`;
  const nextHHMM = `${hh}:${String(Math.min(59, mm + 1)).padStart(2, "0")}`;

  // Find users whose reminder time is within +/- 1 minute of now
  const users = (db as any).prepare(`
    SELECT us.user_id, u.openid
    FROM user_settings us
    JOIN users u ON u.id = us.user_id
    WHERE us.daily_reminder_enabled = 1
      AND u.openid IS NOT NULL
      AND us.daily_reminder_time IN (?, ?, ?)
  `).all(prevHHMM, currentHHMM, nextHHMM) as Array<{ user_id: string; openid: string }>;

  for (const user of users) {
    // Skip if already sent today
    const alreadySent = (db as any).prepare(
      "SELECT id FROM notification_log WHERE user_id = ? AND date(sent_at) = date(?)"
    ).get(user.user_id, today);
    if (alreadySent) continue;

    // Get oldest tickset
    const token = (db as any).prepare(
      "SELECT id, tickset FROM subscribe_tokens WHERE user_id = ? ORDER BY created_at ASC LIMIT 1"
    ).get(user.user_id) as { id: string; tickset: string } | undefined;
    if (!token) continue;

    // Get today's todo stats
    const todos = (db as any).prepare(
      "SELECT done, priority FROM todos WHERE user_id = ? AND date = ?"
    ).all(user.user_id, today) as Array<{ done: number; priority: string }>;
    const total = todos.length;
    const done = todos.filter(t => t.done).length;
    const urgent = todos.filter(t => t.priority === "high" && !t.done).length;

    try {
      const at = await getAccessToken();
      await fetch(`https://api.weixin.qq.com/cgi-bin/message/subscribe/send?access_token=${at}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          touser: user.openid,
          template_id: templateId,
          page: "pages/index/index",
          data: {
            thing1: { value: `今日有${total}项待办，${urgent}项紧急` },
            time2: { value: currentHHMM },
            thing3: { value: `已完成${done}项，加油！` },
          },
        }),
      });
      (db as any).prepare("INSERT INTO notification_log (id, user_id, status) VALUES (?, ?, ?)")
        .run(crypto.randomUUID(), user.user_id, "sent");
    } catch {
      (db as any).prepare("INSERT INTO notification_log (id, user_id, status) VALUES (?, ?, ?)")
        .run(crypto.randomUUID(), user.user_id, "failed");
    }

    // Always consume tickset
    (db as any).prepare("DELETE FROM subscribe_tokens WHERE id = ?").run(token.id);
  }
}

export default router;
