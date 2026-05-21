# 浏览器通知提醒 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为「橘子の待办」添加浏览器桌面通知功能（单条待办提醒 + 每日固定提醒）

**Architecture:** 后端新增 user_settings 表和 reminder_time 字段，新增 /api/notifications/check、/api/settings 路由。前端轮询 + Notification API 弹窗，用 tag + useRef Set 去重。

**Tech Stack:** Express 5, better-sqlite3, React 18, Notification API, lucide-react

**Spec:** docs/superpowers/specs/2026-05-19-browser-notification-design.md

---

## File Structure

### Server

| File | Action | Purpose |
|------|--------|---------|
| modo-server/src/config/database.ts | Modify | 添加 user_settings 表, todos 加 reminder_time 列 |
| modo-server/src/types/index.ts | Modify | TodoRow/Todo 加 reminder_time, 新增 SettingsRow |
| modo-server/src/routes/settings.ts | Create | GET/PUT /api/settings |
| modo-server/src/routes/notifications.ts | Create | GET /api/notifications/check |
| modo-server/src/routes/todos.ts | Modify | 支持 reminder_time 的创建和更新 |
| modo-server/src/index.ts | Modify | 注册新路由 |

### Frontend

| File | Action | Purpose |
|------|--------|---------|
| modo-frontend/src/app/api.ts | Modify | 新增 checkNotifications/getSettings/updateSettings, TodoResponse 加 reminder_time |
| modo-frontend/src/app/components/NotificationManager.tsx | Create | 权限请求 + 轮询 + 弹通知 |
| modo-frontend/src/app/components/SettingsView.tsx | Create | 每日提醒配置 UI |
| modo-frontend/src/app/components/Navbar.tsx | Modify | ViewId 加 settings, 加设置 tab |
| modo-frontend/src/app/components/TodoList.tsx | Modify | 待办项加铃铛图标 + 时间选择器 |
| modo-frontend/src/app/App.tsx | Modify | 加 /settings 路由, 挂载 NotificationManager |

---

### Task 1: 数据库迁移 — 添加 reminder_time 和 user_settings 表

**Files:**
- Modify: modo-server/src/config/database.ts

- [ ] **Step 1: 在 database.ts 的 SCHEMA 中添加 user_settings 表和 reminder_time 列**

在 SCHEMA 字符串的 todos 表定义末尾（done INTEGER NOT NULL DEFAULT 0 之后）添加 reminder_time 列，并在 changelogs 表之后添加 user_settings 表和迁移逻辑。

在 todos 表的 `done INTEGER NOT NULL DEFAULT 0` 行后添加：
```sql
reminder_time TEXT,
```

在 SCHEMA 字符串最后一个分号前（changelogs 表后），追加：
```sql
CREATE TABLE IF NOT EXISTS user_settings (
  user_id TEXT PRIMARY KEY,
  daily_reminder_enabled INTEGER NOT NULL DEFAULT 1,
  daily_reminder_time TEXT NOT NULL DEFAULT '09:00',
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
```

在 `db.exec(SCHEMA);` 之后添加迁移逻辑（为已有数据库添加 reminder_time 列）：
```typescript
// Migrate: add reminder_time column to todos if not exists
try {
  db.exec("ALTER TABLE todos ADD COLUMN reminder_time TEXT");
  logger.info("Migration: added reminder_time column to todos");
} catch {
  // Column already exists, ignore
}
```

- [ ] **Step 2: 启动服务验证迁移无报错**

Run: `cd e:/code/modo/modo-server && npx tsx src/index.ts`
Expected: 控制台输出 "Database initialized" 无错误

- [ ] **Step 3: Commit**

```bash
git add modo-server/src/config/database.ts
git commit -m "feat: add reminder_time column and user_settings table"
```

---

### Task 2: 服务器类型更新

**Files:**
- Modify: modo-server/src/types/index.ts

- [ ] **Step 1: 更新 TodoRow 和 Todo 接口，新增 SettingsRow**

```typescript
export interface Todo {
  id: string;
  text: string;
  done: boolean;
  priority: "low" | "mid" | "high";
  date: string;
  reminder_time: string | null;
}

export interface TodoRow {
  id: string;
  user_id: string;
  text: string;
  done: number;
  priority: "low" | "mid" | "high";
  date: string;
  reminder_time: string | null;
  created_at: string;
  updated_at: string;
}

export interface SettingsRow {
  user_id: string;
  daily_reminder_enabled: number;
  daily_reminder_time: string;
}

export interface AuthPayload {
  userId: string;
}
```

- [ ] **Step 2: Commit**

```bash
git add modo-server/src/types/index.ts
git commit -m "feat: add reminder_time to types, add SettingsRow interface"
```

---

### Task 3: Settings 路由 — GET/PUT /api/settings

**Files:**
- Create: modo-server/src/routes/settings.ts
- Modify: modo-server/src/index.ts

- [ ] **Step 1: 创建 settings.ts 路由文件**

```typescript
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
```

- [ ] **Step 2: 在 index.ts 注册路由**

在 index.ts 的路由注册区添加：
```typescript
import settingsRoutes from "./routes/settings.js";
```

在 `app.use("/api/changelogs", changelogRoutes);` 之后添加：
```typescript
app.use("/api/settings", settingsRoutes);
```

- [ ] **Step 3: 验证**

Run: `cd e:/code/modo/modo-server && npx tsx src/index.ts`
用 curl 测试 GET /api/settings（需带 JWT token）

- [ ] **Step 4: Commit**

```bash
git add modo-server/src/routes/settings.ts modo-server/src/index.ts
git commit -m "feat: add GET/PUT /api/settings for daily reminder config"
```

---

### Task 4: Notifications 路由 — GET /api/notifications/check

**Files:**
- Create: modo-server/src/routes/notifications.ts
- Modify: modo-server/src/index.ts

- [ ] **Step 1: 创建 notifications.ts 路由文件**

```typescript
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

    // 查今天未完成且 reminder_time <= 当前时间的待办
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

    // 查用户每日提醒设置
    const settings = get<SettingsRow>("SELECT * FROM user_settings WHERE user_id = ?", [userId]);
    const dailyEnabled = settings ? settings.daily_reminder_enabled === 1 : true;
    const dailyTime = settings?.daily_reminder_time ?? "09:00";

    // 查今日待办总数和紧急数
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
```

- [ ] **Step 2: 在 index.ts 注册路由**

```typescript
import notificationRoutes from "./routes/notifications.js";
```

在 settings 路由之后添加：
```typescript
app.use("/api/notifications", notificationRoutes);
```

- [ ] **Step 3: 验证**

Run: `cd e:/code/modo/modo-server && npx tsx src/index.ts`
用 curl 测试 GET /api/notifications/check

- [ ] **Step 4: Commit**

```bash
git add modo-server/src/routes/notifications.ts modo-server/src/index.ts
git commit -m "feat: add GET /api/notifications/check endpoint"
```

---

### Task 5: Todos 路由 — 支持 reminder_time

**Files:**
- Modify: modo-server/src/routes/todos.ts

- [ ] **Step 1: 更新 rowToTodo 函数，映射 reminder_time**

在 rowToTodo 函数中添加 reminder_time 字段：

```typescript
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
```

- [ ] **Step 2: POST /todos 支持 reminder_time**

在 POST handler 的 body 解构中添加 `reminder_time`：
```typescript
const { text, priority, date, reminder_time } = req.body as {
  text?: string;
  priority?: string;
  date?: string;
  reminder_time?: string | null;
};
```

修改 INSERT 语句：
```typescript
run(
  "INSERT INTO todos (id, user_id, text, done, priority, date, reminder_time) VALUES (?, ?, ?, 0, ?, ?, ?)",
  [id, userId, encryptTodoText(text), priority, date, reminder_time ?? null]
);
```

- [ ] **Step 3: PUT /todos/:id 支持 reminder_time**

在 PUT handler 的 updates 类型中添加 reminder_time：
```typescript
const updates = req.body as Partial<Pick<Todo, "text" | "done" | "priority"> & { reminder_time: string | null }>;
```

在 sets/values 构建逻辑中添加（在 priority 处理之后）：
```typescript
if (updates.reminder_time !== undefined) {
  sets.push("reminder_time = ?");
  values.push(updates.reminder_time);
}
```

- [ ] **Step 4: 验证**

Run: `cd e:/code/modo/modo-server && npx tsx src/index.ts`
测试创建/更新待办时带 reminder_time 字段

- [ ] **Step 5: Commit**

```bash
git add modo-server/src/routes/todos.ts
git commit -m "feat: support reminder_time in todo create/update"
```

---

### Task 6: 前端 API 扩展

**Files:**
- Modify: modo-frontend/src/app/api.ts

- [ ] **Step 1: 更新 TodoResponse 接口，添加 reminder_time**

```typescript
export interface TodoResponse {
  id: string;
  text: string;
  done: boolean;
  priority: "low" | "mid" | "high";
  date: string;
  reminder_time: string | null;
}
```

- [ ] **Step 2: 更新 createTodo 和 updateTodo 方法**

```typescript
createTodo: (text: string, priority: string, date: string, reminder_time?: string | null) =>
  request<TodoResponse>("/todos", {
    method: "POST",
    body: JSON.stringify({ text, priority, date, reminder_time: reminder_time ?? null }),
  }),

updateTodo: (
  id: string,
  updates: Partial<{ text: string; done: boolean; priority: string; reminder_time: string | null }>
) =>
  request<TodoResponse>(`/todos/${id}`, {
    method: "PUT",
    body: JSON.stringify(updates),
  }),
```

- [ ] **Step 3: 添加 settings 和 notifications API 方法**

在 api 对象中 getChangelogs 之后添加：

```typescript
// Settings
getSettings: () =>
  request<{ dailyReminderEnabled: boolean; dailyReminderTime: string }>("/settings"),

updateSettings: (settings: { dailyReminderEnabled?: boolean; dailyReminderTime?: string }) =>
  request<{ dailyReminderEnabled: boolean; dailyReminderTime: string }>("/settings", {
    method: "PUT",
    body: JSON.stringify(settings),
  }),

// Notifications
checkNotifications: () =>
  request<{
    todos: { id: string; text: string; priority: string; date: string }[];
    daily: { shouldNotify: boolean; total: number; urgent: number };
  }>("/notifications/check"),
```

- [ ] **Step 4: Commit**

```bash
git add modo-frontend/src/app/api.ts
git commit -m "feat: add notification/settings API methods and reminder_time to TodoResponse"
```

---

### Task 7: NotificationManager 组件

**Files:**
- Create: modo-frontend/src/app/components/NotificationManager.tsx

- [ ] **Step 1: 创建 NotificationManager 组件**

```typescript
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { api } from "../api";

function toKey(d: Date) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function NotificationManager() {
  const [permission, setPermission] = useState<NotificationPermission>(
    "Notification" in window ? Notification.permission : "denied"
  );
  const firedRef = useRef<Set<string>>(new Set());
  const todayKeyRef = useRef(toKey(new Date()));
  const navigate = useNavigate();

  useEffect(() => {
    if (permission !== "granted") {
      Notification.requestPermission().then((result) => {
        setPermission(result);
      });
    }
  }, [permission]);

  useEffect(() => {
    if (permission !== "granted") return;

    const check = async () => {
      try {
        const today = toKey(new Date());
        if (today !== todayKeyRef.current) {
          firedRef.current.clear();
          todayKeyRef.current = today;
        }

        const data = await api.checkNotifications();

        data.todos.forEach((t) => {
          const key = `todo-${t.id}-${today}`;
          if (firedRef.current.has(key)) return;
          firedRef.current.add(key);

          const n = new Notification("橘子の待办", {
            body: `⏰ ${t.text}`,
            tag: key,
          });
          n.onclick = () => {
            window.focus();
            navigate("/today");
          };
        });

        if (data.daily.shouldNotify) {
          const key = `daily-${today}`;
          if (firedRef.current.has(key)) return;
          firedRef.current.add(key);

          const n = new Notification(
            `橘子の待办 — 今日 ${data.daily.total} 项 / ${data.daily.urgent} 项紧急`,
            {
              body: "早上好，来看看今天的计划吧",
              tag: key,
            }
          );
          n.onclick = () => {
            window.focus();
            navigate("/today");
          };
        }
      } catch (err) {
        console.error("Notification check failed:", err);
      }
    };

    check();
    const interval = setInterval(check, 30000);
    return () => clearInterval(interval);
  }, [permission, navigate]);

  return null;
}
```

- [ ] **Step 2: Commit**

```bash
git add modo-frontend/src/app/components/NotificationManager.tsx
git commit -m "feat: add NotificationManager component with polling and dedup"
```

---

### Task 8: SettingsView 组件

**Files:**
- Create: modo-frontend/src/app/components/SettingsView.tsx

- [ ] **Step 1: 创建 SettingsView 组件**

```typescript
import { useState, useEffect } from "react";
import { motion } from "motion/react";
import { Bell, BellOff, Clock, Save } from "lucide-react";
import { api } from "../api";

export function SettingsView() {
  const [enabled, setEnabled] = useState(true);
  const [time, setTime] = useState("09:00");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api.getSettings().then((s) => {
      setEnabled(s.dailyReminderEnabled);
      setTime(s.dailyReminderTime);
    }).catch(console.error);
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setSaved(false);
    try {
      const result = await api.updateSettings({
        dailyReminderEnabled: enabled,
        dailyReminderTime: time,
      });
      setEnabled(result.dailyReminderEnabled);
      setTime(result.dailyReminderTime);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      console.error("Failed to save settings:", err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: "easeOut" }}
      className="space-y-6"
    >
      {/* 每日提醒开关 */}
      <div className="overflow-hidden rounded-3xl border border-orange-100/70 bg-white/80 p-6 shadow-[0_10px_40px_-15px_rgba(251,146,60,0.2)] backdrop-blur">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-orange-400 to-amber-400 text-white shadow-md shadow-orange-300/40">
            <Bell className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-stone-800">每日提醒</h3>
            <p className="text-sm text-stone-500">每天定时推送今日待办汇总</p>
          </div>
        </div>

        <div className="space-y-4">
          <label className="flex items-center justify-between rounded-2xl border border-orange-100 bg-orange-50/40 px-4 py-3">
            <div className="flex items-center gap-3">
              {enabled ? (
                <Bell className="h-4 w-4 text-orange-500" />
              ) : (
                <BellOff className="h-4 w-4 text-stone-400" />
              )}
              <span className="text-sm text-stone-700">
                {enabled ? "已开启" : "已关闭"}
              </span>
            </div>
            <button
              onClick={() => setEnabled(!enabled)}
              className={`relative h-6 w-11 rounded-full transition-colors ${
                enabled ? "bg-orange-400" : "bg-stone-300"
              }`}
            >
              <motion.div
                animate={{ x: enabled ? 20 : 2 }}
                transition={{ type: "spring", stiffness: 500, damping: 30 }}
                className="absolute top-1 h-4 w-4 rounded-full bg-white shadow-sm"
              />
            </button>
          </label>

          {enabled && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="flex items-center gap-3 rounded-2xl border border-orange-100 bg-orange-50/40 px-4 py-3"
            >
              <Clock className="h-4 w-4 text-orange-500" />
              <span className="text-sm text-stone-600">提醒时间</span>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="ml-auto rounded-xl border border-orange-200 bg-white px-3 py-1.5 text-sm text-stone-700 outline-none focus:border-orange-400"
              />
            </motion.div>
          )}
        </div>

        <div className="mt-5 flex justify-end">
          <motion.button
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-5 py-2 text-sm text-white shadow-md shadow-orange-300/40 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? "保存中..." : saved ? "已保存" : "保存"}
          </motion.button>
        </div>
      </div>

      {/* 浏览器通知权限提示 */}
      <div className="rounded-2xl border border-orange-100/70 bg-white/60 px-5 py-4 text-sm text-stone-500 backdrop-blur">
        <p>通知需要浏览器授权。如果未收到通知，请在浏览器设置中允许本站点的通知权限。</p>
      </div>
    </motion.div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add modo-frontend/src/app/components/SettingsView.tsx
git commit -m "feat: add SettingsView for daily reminder configuration"
```

---

### Task 9: Navbar 更新 — 添加设置 Tab

**Files:**
- Modify: modo-frontend/src/app/components/Navbar.tsx

- [ ] **Step 1: 更新 ViewId 类型和 NAV_ITEMS**

修改 ViewId 类型：
```typescript
export type ViewId = "today" | "calendar" | "stats" | "settings";
```

添加 Settings 图标导入：
```typescript
import { CalendarDays, ListTodo, BarChart3, LogOut, Sparkles, Info, Settings } from "lucide-react";
```

在 NAV_ITEMS 数组末尾添加 settings 项：
```typescript
const NAV_ITEMS: { id: ViewId; label: string; icon: typeof ListTodo }[] = [
  { id: "today", label: "今日", icon: ListTodo },
  { id: "calendar", label: "日历", icon: CalendarDays },
  { id: "stats", label: "统计", icon: BarChart3 },
  { id: "settings", label: "设置", icon: Settings },
];
```

- [ ] **Step 2: Commit**

```bash
git add modo-frontend/src/app/components/Navbar.tsx
git commit -m "feat: add settings tab to Navbar"
```

---

### Task 10: App.tsx 更新 — 路由 + 挂载 NotificationManager

**Files:**
- Modify: modo-frontend/src/app/App.tsx

- [ ] **Step 1: 添加 settings 到 VIEW_META、PATH_TO_VIEW、VIEW_TO_PATH**

导入 SettingsView 和 NotificationManager：
```typescript
import { SettingsView } from "./components/SettingsView";
import { NotificationManager } from "./components/NotificationManager";
```

在 VIEW_META 中添加 settings：
```typescript
settings: {
  eyebrow: "SETTINGS · CONFIG",
  title: "通知与提醒",
  sub: "按你的节奏来",
},
```

在 PATH_TO_VIEW 添加：
```typescript
"/settings": "settings",
```

在 VIEW_TO_PATH 添加：
```typescript
settings: "/settings",
```

- [ ] **Step 2: 在 Dashboard 组件中挂载 NotificationManager 并渲染 SettingsView**

在 Dashboard return 的 div 中（Navbar 之后、header 之前），添加 NotificationManager：
```typescript
<NotificationManager />
```

在 view 渲染区域添加 settings 分支：
```typescript
{view === "settings" && <SettingsView />}
```

- [ ] **Step 3: 添加 /settings 路由**

在 Routes 中添加：
```typescript
<Route
  path="/settings"
  element={(
    <RequireAuth>
      <Dashboard />
    </RequireAuth>
  )}
/>
```

- [ ] **Step 4: 验证**

Run: `cd e:/code/modo/modo-frontend && pnpm dev`
验证所有 tab 切换正常，settings 页面渲染正常

- [ ] **Step 5: Commit**

```bash
git add modo-frontend/src/app/App.tsx
git commit -m "feat: add /settings route and mount NotificationManager in Dashboard"
```

---

### Task 11: TodoList 更新 — 铃铛图标 + 时间选择器

**Files:**
- Modify: modo-frontend/src/app/components/TodoList.tsx

- [ ] **Step 1: 添加 Bell/BellRing 图标导入和 reminder_time 支持**

更新导入：
```typescript
import { Check, Plus, Trash2, Pencil, Sparkles, Bell, BellRing } from "lucide-react";
```

在 Todo 接口中添加 reminder_time：
```typescript
export interface Todo {
  id: string;
  text: string;
  done: boolean;
  priority: "low" | "mid" | "high";
  date: string;
  reminder_time: string | null;
}
```

更新 TodoListProps，添加 onSetReminder 回调：
```typescript
interface TodoListProps {
  date: Date;
  todos: Todo[];
  onAdd: (text: string, priority: Todo["priority"]) => void;
  onToggle: (id: string) => void;
  onUpdate: (id: string, text: string) => void;
  onDelete: (id: string) => void;
  onSetReminder: (id: string, time: string | null) => void;
}
```

- [ ] **Step 2: 添加 reminder 状态和弹窗 UI**

在 TodoList 组件中添加状态：
```typescript
const [reminderTodoId, setReminderTodoId] = useState<string | null>(null);
```

在待办项的操作按钮区域（编辑/删除按钮旁），添加铃铛按钮：
```typescript
<button
  onClick={() => setReminderTodoId(reminderTodoId === todo.id ? null : todo.id)}
  className={`rounded-lg p-1.5 ${
    todo.reminder_time
      ? "text-orange-500 hover:bg-orange-50"
      : "text-stone-400 hover:bg-orange-50 hover:text-orange-500"
  }`}
>
  {todo.reminder_time ? (
    <BellRing className="h-3.5 w-3.5" />
  ) : (
    <Bell className="h-3.5 w-3.5" />
  )}
</button>
```

铃铛按钮后面紧跟时间选择器（仅当 reminderTodoId === todo.id 时显示）：
```typescript
{reminderTodoId === todo.id && (
  <div className="flex items-center gap-1">
    <input
      type="time"
      value={todo.reminder_time ?? ""}
      onChange={(e) => {
        if (e.target.value) {
          onSetReminder(todo.id, e.target.value);
        }
      }}
      className="w-24 rounded-lg border border-orange-200 bg-white px-2 py-1 text-xs outline-none focus:border-orange-400"
    />
    {todo.reminder_time && (
      <button
        onClick={() => {
          onSetReminder(todo.id, null);
          setReminderTodoId(null);
        }}
        className="rounded-lg px-1.5 py-1 text-xs text-stone-400 hover:bg-rose-50 hover:text-rose-500"
      >
        清除
      </button>
    )}
    <button
      onClick={() => setReminderTodoId(null)}
      className="rounded-lg px-1.5 py-1 text-xs text-stone-400 hover:bg-orange-50"
    >
      收起
    </button>
  </div>
)}
```

- [ ] **Step 3: 更新 TodayView 传递 onSetReminder prop**

在 TodayView 中需要从 Dashboard 接收并传递 onSetReminder。先在 TodayView 的 props 中添加：
```typescript
interface TodayViewProps {
  todos: Todo[];
  onAdd: (text: string, priority: Todo["priority"]) => void;
  onToggle: (id: string) => void;
  onUpdate: (id: string, text: string) => void;
  onDelete: (id: string) => void;
  onSetReminder: (id: string, time: string | null) => void;
}
```

传递给 TodoList：
```typescript
<TodoList
  date={today}
  todos={todos}
  onAdd={onAdd}
  onToggle={onToggle}
  onUpdate={onUpdate}
  onDelete={onDelete}
  onSetReminder={onSetReminder}
/>
```

- [ ] **Step 4: 更新 Dashboard 的 makeHandlers 添加 onSetReminder**

在 App.tsx 的 makeHandlers 函数中添加：
```typescript
onSetReminder: async (id: string, reminder_time: string | null) => {
  setTodosByDate((prev) => ({
    ...prev,
    [targetKey]: (prev[targetKey] ?? []).map((t) =>
      t.id === id ? { ...t, reminder_time } : t
    ),
  }));
  try {
    await api.updateTodo(id, { reminder_time });
  } catch {
    await loadTodos();
  }
},
```

在渲染 TodayView 时传递 onSetReminder：
```typescript
{view === "today" && (
  <TodayView todos={todayTodos} {...todayHandlers} />
)}
```

在渲染 calendar 的 TodoList 时同样传递：
```typescript
<TodoList
  date={selectedDate}
  todos={todos}
  {...calendarHandlers}
/>
```

makeHandlers 已返回 onSetReminder，通过 spread 自动传递。

- [ ] **Step 5: 验证**

Run: `cd e:/code/modo/modo-frontend && pnpm dev`
验证：点击待办铃铛 -> 弹出时间选择器 -> 设时间 -> 铃铛变实心橙色 -> 清除 -> 恢复空心

- [ ] **Step 6: Commit**

```bash
git add modo-frontend/src/app/components/TodoList.tsx modo-frontend/src/app/components/TodayView.tsx modo-frontend/src/app/App.tsx
git commit -m "feat: add reminder bell icon and time picker to todo items"
```

---

### Task 12: 端到端验证

- [ ] **Step 1: 启动前后端，完整测试**

Run: `cd e:/code/modo/modo-server && npx tsx src/index.ts`
Run: `cd e:/code/modo/modo-frontend && pnpm dev`

测试清单：
1. 创建待办并设置提醒时间（已过的时间），验证 30 秒内收到浏览器通知
2. 通知点击后跳转到 /today 页面
3. 设置页面：关闭每日提醒 -> 保存 -> 刷新 -> 确认关闭状态保持
4. 设置页面：修改每日提醒时间 -> 保存 -> 确认生效
5. 清除待办提醒时间，验证铃铛恢复空心
6. 跨天后验证 firedRef 重置，通知可再次触发

- [ ] **Step 2: 构建并部署测试**

```bash
cd e:/code/modo/modo-frontend && pnpm build
cp -r dist/* ../modo-server/public/
cd ../modo-server && npm run build && node dist/index.js
```

- [ ] **Step 3: Final commit**

```bash
git add -A
git commit -m "feat: browser notification with daily reminder and per-todo reminders"
```
