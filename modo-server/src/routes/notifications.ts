import { Router, type Request, type Response } from "express";
import { all, get } from "../config/database.js";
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

export default router;
