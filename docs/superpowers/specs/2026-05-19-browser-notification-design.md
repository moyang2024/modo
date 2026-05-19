# 浏览器通知提醒 — 设计文档

> 日期：2026-05-19 | 状态：待评审

## 概述

为「橘子の待办」添加浏览器桌面通知功能，支持：
1. **单条待办提醒**：用户给待办设置提醒时间，到点弹通知
2. **每日固定提醒**：用户配置每日提醒时间，到点弹今日待办汇总

技术方案：后端存储 + 前端轮询 + Notification API。通知在浏览器打开时生效（包括后台 tab / 最小化窗口）。

---

## 后端设计

### 数据库变更

**todos 表加字段：**

```sql
ALTER TABLE todos ADD COLUMN reminder_time TEXT;
-- NULL 或 "HH:mm"，如 "14:30"
```

**新建 user_settings 表：**

```sql
CREATE TABLE IF NOT EXISTS user_settings (
  user_id TEXT PRIMARY KEY,
  daily_reminder_enabled INTEGER NOT NULL DEFAULT 1,
  daily_reminder_time TEXT NOT NULL DEFAULT '09:00',
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
```

### 新路由

#### `GET /api/notifications/check`

前端轮询此接口，返回当前应触发的通知。

**请求**：无参数（基于当前服务器时间）

**响应**：
```json
{
  "todos": [
    {
      "id": "uuid",
      "text": "提交周报",
      "priority": "high",
      "date": "2026-05-19"
    }
  ],
  "daily": {
    "shouldNotify": true,
    "total": 5,
    "urgent": 1
  }
}
```

**逻辑**：
- 查询今天日期、未完成、有 `reminder_time` 且提醒时间已到的待办（当前 HH:mm >= reminder_time）
- 查询用户每日提醒配置，`shouldNotify` = (daily_reminder_enabled && 当前 HH:mm >= daily_reminder_time)
- 后端**不做去重**，`shouldNotify` 在过了提醒时间后每次轮询都返回 true，去重由浏览器 `tag` 参数保证（同 tag 不会重复弹）
- `daily.total` = 今日未完成待办总数，`daily.urgent` = 今日未完成且 priority = "high" 的待办数
- 假设服务器时区与用户时区一致（单用户/个人部署场景），`reminder_time` 仅比较 HH:mm 部分，不涉及完整日期时间

#### `GET /api/settings`

获取当前用户设置。

**响应**：
```json
{
  "dailyReminderEnabled": true,
  "dailyReminderTime": "09:00"
}
```

**注意**：无设置记录时返回默认值。

#### `PUT /api/settings`

更新用户设置。

**请求**：
```json
{
  "dailyReminderEnabled": true,
  "dailyReminderTime": "08:30"
}
```

**响应**：返回更新后的 settings 对象。

---

## 前端设计

### 新增文件

| 文件 | 用途 |
|------|------|
| `NotificationManager.tsx` | 权限请求 + 轮询 + 弹通知 |
| `SettingsView.tsx` | 每日提醒配置 UI |

### 修改文件

| 文件 | 改动 |
|------|------|
| `Navbar.tsx` | `ViewId` 加 `"settings"`，加「设置」tab |
| `App.tsx` | 加 `/settings` 路由，`Dashboard` 内挂载 `NotificationManager` |
| `TodoList.tsx` | 待办项加铃铛图标 + 时间选择器 |
| `api.ts` | 加 `checkNotifications`、`getSettings`、`updateSettings`，`TodoResponse` 加 `reminder_time` |

### NotificationManager 组件

挂载于 `Dashboard` 组件内（已登录状态），职责：

1. **权限请求**：mount 时调 `Notification.requestPermission()`，结果存 `permission` 状态
2. **轮询**：每 30 秒调 `GET /api/notifications/check`
3. **弹窗**：
   - 待办提醒：`new Notification("橘子の待办", { body: "⏰ {text}", tag: "todo-{id}-{date}" })`
   - 每日提醒：`new Notification("橘子の待办 — 今日 {total} 项 / {urgent} 项紧急", { body: "早上好，来看看今天の计划吧", tag: "daily-{date}" })`
4. **点击通知**：`notification.onclick = () => { window.focus(); navigate("/today"); }`
5. **去重**：
   - 浏览器 `tag` 保证同 tag 不会同时堆叠（同一 tag 只会保留一条）
   - 组件内用 `useRef<Set<string>>` 记录「今天已经弹过的 key」，弹过的不再弹，避免用户关掉后 30 秒再弹
   - Ref 在日期变化（跨天）时清空，保证新一天重新触发

伪代码：
```
const firedRef = useRef<Set<string>>(new Set());
const todayKeyRef = useRef(toKey(new Date()));

useEffect(() => {
  Notification.requestPermission().then(setPermission);
  const interval = setInterval(async () => {
    if (permission !== "granted") return;
    const today = toKey(new Date());
    if (today !== todayKeyRef.current) { firedRef.current.clear(); todayKeyRef.current = today; }
    const data = await api.checkNotifications();
    data.todos.forEach(t => {
      const key = `todo-${t.id}-${today}`;
      if (firedRef.current.has(key)) return;
      firedRef.current.add(key);
      new Notification("橘子の待办", { body: `⏰ ${t.text}`, tag: key });
    });
    if (data.daily.shouldNotify) {
      const key = `daily-${today}`;
      if (firedRef.current.has(key)) return;
      firedRef.current.add(key);
      new Notification(`橘子の待办 — 今日 ${data.daily.total} 项 / ${data.daily.urgent} 项紧急`, {
        body: "早上好，来看看今天の计划吧",
        tag: key,
      });
    }
  }, 30000);
  return () => clearInterval(interval);
}, [permission]);
```

### SettingsView 组件

- 与 `TodayView`、`StatsView` 同一层级，路由 `/settings`
- 一个开关切换每日提醒启用/禁用
- 一个时间选择器设置触发时间（如 `09:00`）
- 保存时调 `PUT /api/settings`

### TodoList 改动

- 每条待办右侧（编辑/删除按钮旁）加一个铃铛图标 `Bell`
- 已设提醒的铃铛显示为实心橙色 `BellRing`，未设的为空心灰色 `Bell`
- 点击铃铛弹出时间选择器（或下拉），设/改/清除提醒时间
- 创建待办时可同时设提醒时间（可选字段）
- 更新和创建请求中加 `reminder_time` 字段

### API 扩充

```typescript
// TodoResponse 加字段
export interface TodoResponse {
  // ... existing fields
  reminder_time: string | null;
}

// 新增
export const api = {
  // ... existing
  checkNotifications: () =>
    request<{
      todos: TodoResponse[];
      daily: { shouldNotify: boolean; total: number; urgent: number };
    }>("/notifications/check"),

  getSettings: () =>
    request<{ dailyReminderEnabled: boolean; dailyReminderTime: string }>("/settings"),

  updateSettings: (settings: { dailyReminderEnabled?: boolean; dailyReminderTime?: string }) =>
    request("/settings", { method: "PUT", body: JSON.stringify(settings) }),
};
```

---

## 文件清单

```
modo-server/src/
├── config/database.ts        ← ALTER TABLE todos, CREATE TABLE user_settings
├── routes/notifications.ts   ← 新建
├── routes/settings.ts        ← 新建
├── index.ts                  ← 注册新路由

modo-frontend/src/app/
├── App.tsx                   ← 加 /settings 路由, 挂载 NotificationManager
├── api.ts                    ← 加接口 + 字段
├── components/
│   ├── Navbar.tsx            ← 加 settings tab
│   ├── NotificationManager.tsx ← 新建
│   ├── SettingsView.tsx      ← 新建
│   └── TodoList.tsx          ← 加铃铛 + 时间选择器
```

---

## 边界与限制

- 仅浏览器打开时通知（tab 后台/最小化均可）
- 浏览器关闭期间的通知不补发（既往不追），但打开当天仍可触发当日未完成的提醒
- 每日提醒当天只弹一次（由 `firedRef` 保证，用户关掉后不重复弹）
- 单条待办提醒同一待办当天只弹一次（由 `firedRef` 保证）
- `tag` 防止同一通知堆叠，`firedRef` 防止用户关闭后重复弹出
- 用户拒绝通知权限后静默不弹，不反复索要
