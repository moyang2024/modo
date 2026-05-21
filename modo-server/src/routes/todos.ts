import { Router, type Request, type Response } from "express";
import { randomUUID } from "crypto";
import { run, get, all } from "../config/database.js";
import { authMiddleware } from "../middleware/auth.js";
import { logger } from "../config/logger.js";
import { encryptTodoText, decryptTodoText } from "../config/secrets.js";
import type { Todo, TodoRow } from "../types/index.js";

const router = Router();
router.use(authMiddleware);

interface AuthedRequest extends Request {
  userId: string;
}

function rowToTodo(row: TodoRow): Todo {
  return {
    id: row.id,
    text: decryptTodoText(row.text),
    done: row.done === 1,
    priority: row.priority,
    date: row.date,
    reminder_time: row.reminder_time,
  };
}

// GET /todos?date=YYYY-MM-DD  or  GET /todos?from=YYYY-MM-DD&to=YYYY-MM-DD
router.get("/", (req: Request, res: Response) => {
  try {
  const { userId } = req as AuthedRequest;
  const { date, from, to } = req.query as Record<string, string | undefined>;

  let rows: TodoRow[];

  if (date) {
    rows = all<TodoRow>("SELECT * FROM todos WHERE user_id = ? AND date = ? ORDER BY created_at", [userId, date]);
  } else if (from && to) {
    rows = all<TodoRow>("SELECT * FROM todos WHERE user_id = ? AND date BETWEEN ? AND ? ORDER BY date, created_at", [userId, from, to]);
  } else {
    rows = all<TodoRow>("SELECT * FROM todos WHERE user_id = ? ORDER BY date DESC, created_at", [userId]);
  }

  const todosByDate: Record<string, Todo[]> = {};
  for (const row of rows) {
    const todo = rowToTodo(row);
    if (!todosByDate[row.date]) todosByDate[row.date] = [];
    todosByDate[row.date].push(todo);
  }

  res.json(todosByDate);
  } catch (err) {
    logger.error("Failed to get todos:", err);
    res.status(500).json({ error: "获取待办失败" });
  }
});

// POST /todos
router.post("/", (req: Request, res: Response) => {
  try {
  const { userId } = req as AuthedRequest;
  const { text, priority, date, reminder_time } = req.body as {
    text?: string;
    priority?: string;
    date?: string;
    reminder_time?: string | null;
  };

  if (!text || !priority || !date) {
    res.status(400).json({ error: "缺少必填字段" });
    return;
  }

  if (!["low", "mid", "high"].includes(priority)) {
    res.status(400).json({ error: "优先级无效" });
    return;
  }

  const id = randomUUID();
  run(
    "INSERT INTO todos (id, user_id, text, done, priority, date, reminder_time) VALUES (?, ?, ?, 0, ?, ?, ?)",
    [id, userId, encryptTodoText(text), priority, date, reminder_time ?? null]
  );

  const row = get<TodoRow>("SELECT * FROM todos WHERE id = ?", [id])!;
  res.status(201).json(rowToTodo(row));
  } catch (err) {
    logger.error("Failed to create todo:", err);
    res.status(500).json({ error: "创建待办失败" });
  }
});

// PUT /todos/:id
router.put("/:id", (req: Request, res: Response) => {
  try {
  const { userId } = req as AuthedRequest;
  const { id } = req.params as { id: string };
  const updates = req.body as Partial<Pick<Todo, "text" | "done" | "priority"> & { reminder_time: string | null }>;

  const existing = get<TodoRow>("SELECT * FROM todos WHERE id = ? AND user_id = ?", [id, userId]);

  if (!existing) {
    res.status(404).json({ error: "待办不存在" });
    return;
  }

  const sets: string[] = [];
  const values: unknown[] = [];

  if (updates.text !== undefined) { sets.push("text = ?"); values.push(encryptTodoText(updates.text)); }
  if (updates.done !== undefined) { sets.push("done = ?"); values.push(updates.done ? 1 : 0); }
  if (updates.priority !== undefined) {
    if (!["low", "mid", "high"].includes(updates.priority)) {
      res.status(400).json({ error: "优先级无效" });
      return;
    }
    sets.push("priority = ?"); values.push(updates.priority);
  }

  if (updates.reminder_time !== undefined) {
    sets.push("reminder_time = ?");
    values.push(updates.reminder_time);
  }

  if (sets.length === 0) {
    res.json(rowToTodo(existing));
    return;
  }

  sets.push("updated_at = datetime('now')");
  values.push(id, userId);

  run(`UPDATE todos SET ${sets.join(", ")} WHERE id = ? AND user_id = ?`, values);

  const row = get<TodoRow>("SELECT * FROM todos WHERE id = ?", [id])!;
  res.json(rowToTodo(row));
  } catch (err) {
    logger.error("Failed to update todo:", err);
    res.status(500).json({ error: "更新待办失败" });
  }
});

// DELETE /todos/:id
router.delete("/:id", (req: Request, res: Response) => {
  try {
  const { userId } = req as AuthedRequest;
  const { id } = req.params as { id: string };

  const row = get<TodoRow>("SELECT id FROM todos WHERE id = ? AND user_id = ?", [id, userId]);
  if (!row) {
    res.status(404).json({ error: "待办不存在" });
    return;
  }

  run("DELETE FROM todos WHERE id = ? AND user_id = ?", [id, userId]);
  res.json({ success: true });
  } catch (err) {
    logger.error("Failed to delete todo:", err);
    res.status(500).json({ error: "删除待办失败" });
  }
});

export default router;
