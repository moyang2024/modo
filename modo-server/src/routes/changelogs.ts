import { Router } from "express";
import { all, get, run } from "../config/database.js";
import { logger } from "../config/logger.js";

const router = Router();

interface ChangelogRow {
  id: string;
  version: string;
  text: string;
  created_at: string;
}

const SEED: { version: string; text: string }[] = [
  { version: "0.5", text: "浏览器通知提醒，不再错过重要待办" },
  { version: "0.5", text: "响应式布局优化，移动端体验更流畅" },
  { version: "0.4", text: "新增密码重置流程" },
  { version: "0.4", text: "新增邮箱验证注册，保障账号安全" },
  { version: "0.4", text: "日历视图增加农历与节日展示" },
  { version: "0.3", text: "新增统计视图，可视化任务完成情况" },
  { version: "0.2", text: "支持拖拽排序，管理待办更灵活" },
  { version: "0.1", text: "首个版本发布，基础待办管理与用户系统" },
];

function seedIfEmpty() {
  const existing = get<{ cnt: number }>(
    "SELECT COUNT(*) as cnt FROM changelogs"
  );
  if (existing && existing.cnt > 0) return;

  logger.info("Seeding changelogs...");
  for (const item of SEED) {
    run("INSERT INTO changelogs (id, version, text) VALUES (?, ?, ?)", [
      crypto.randomUUID(),
      item.version,
      item.text,
    ]);
  }
}

seedIfEmpty();

router.get("/", (_req, res) => {
  try {
    const rows = all<ChangelogRow>(
      "SELECT version, text, created_at FROM changelogs ORDER BY created_at DESC LIMIT 10"
    );
    res.json(
      rows.map((r) => ({
        version: r.version,
        date: r.created_at.slice(0, 10),
        text: r.text,
      }))
    );
  } catch (err) {
    logger.error("Failed to get changelogs:", err);
    res.status(500).json({ error: "获取更新日志失败" });
  }
});

export default router;
