import { Router, type Request, type Response } from "express";
import { get, run } from "../config/database.js";
import { authMiddleware } from "../middleware/auth.js";
import { logger } from "../config/logger.js";
import type { SettingsRow } from "../types/index.js";

const router = Router();
router.use(authMiddleware);

interface AuthedRequest extends Request {
  userId: string;
}

// GET /settings
router.get("/", (req: Request, res: Response) => {
  try {
    const { userId } = req as AuthedRequest;
    const row = get<SettingsRow>("SELECT * FROM user_settings WHERE user_id = ?", [userId]);

    if (!row) {
      res.json({ dailyReminderEnabled: true, dailyReminderTime: "09:00" });
      return;
    }

    res.json({
      dailyReminderEnabled: row.daily_reminder_enabled === 1,
      dailyReminderTime: row.daily_reminder_time,
    });
  } catch (err) {
    logger.error("Failed to get settings:", err);
    res.status(500).json({ error: "获取设置失败" });
  }
});

// PUT /settings
router.put("/", (req: Request, res: Response) => {
  try {
    const { userId } = req as AuthedRequest;
    const { dailyReminderEnabled, dailyReminderTime } = req.body as {
      dailyReminderEnabled?: boolean;
      dailyReminderTime?: string;
    };

    const enabled = dailyReminderEnabled !== undefined ? (dailyReminderEnabled ? 1 : 0) : 1;
    const time = dailyReminderTime && /^\d{2}:\d{2}$/.test(dailyReminderTime)
      ? dailyReminderTime
      : "09:00";

    run(
      "INSERT INTO user_settings (user_id, daily_reminder_enabled, daily_reminder_time) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET daily_reminder_enabled = excluded.daily_reminder_enabled, daily_reminder_time = excluded.daily_reminder_time",
      [userId, enabled, time]
    );

    res.json({
      dailyReminderEnabled: enabled === 1,
      dailyReminderTime: time,
    });
  } catch (err) {
    logger.error("Failed to update settings:", err);
    res.status(500).json({ error: "更新设置失败" });
  }
});

export default router;
