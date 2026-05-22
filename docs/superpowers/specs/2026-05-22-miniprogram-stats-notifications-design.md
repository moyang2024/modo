# Miniprogram Stats View & WeChat Daily Notification

## Overview

Add two features to the modo-miniprogram (Taro WeChat miniprogram):

1. **Statistics view** — full replication of the web frontend's StatsView, as a new tab bar page
2. **WeChat daily subscription message** — push a once-daily todo summary notification at a user-configured time

## Part 1: Statistics View

### Navigation

Add a third tab to the existing tab bar:

| Tab | Label | Path | Icon |
|---|---|---|---|
| 1 | 今日 | pages/index/index | tab-todo |
| 2 | 日历 | pages/calendar/index | tab-calendar |
| 3 | **统计** | pages/stats/index | tab-stats (new) |

New icon assets needed: `tab-stats.png` and `tab-stats-active.png` in `src/assets/`.

### Page Layout

```
pages/stats/index.tsx
├── stats__header         — "统计" title
├── stats__summary        — 3x StatCard row
│   ├── 整体完成率 (overallRate)   — gradient: "remaining"
│   ├── 累计完成 (totalDone)       — gradient: "done"
│   └── 活跃天数 (activeDays)     — gradient: "urgent"
├── stats__section        — weekly bar chart (last 7 days)
├── stats__bottom-row
│   ├── stats__trend      — 14-day completion rate trend (area/line chart)
│   └── stats__priority   — priority distribution donut chart
```

### Data Flow

1. `useDidShow` lifecycle hook calls `api.getTodos()` (no params) to fetch all todos
2. `useMemo` computes derived data (identical logic to web `StatsView.tsx`):
   - `weekData`: 7-element array `{ day, 完成, 待办 }` for the stacked bar chart
   - `monthTrend`: 14-element array `{ date, 完成率 }` for the area chart
   - `priorityData`: 3-element array `{ name, value, color }` for the pie chart
   - `overallRate`, `totalDone`, `activeDays` for summary cards
3. Reuse existing `StatCard` component for the 3 summary cards
4. Render charts using ECharts (echarts-for-weixin)

### Charts (ECharts via echarts-for-weixin)

Use `echarts-for-weixin` (official ECharts WeChat adapter). Create a single reusable `EChart` wrapper component that accepts ECharts option objects as props, with three usage instances in the stats page.

**EChart component** (`src/components/EChart/`):
- Wraps `ec-canvas` from echarts-for-weixin
- Props: `option: EChartsOption`, `height: string`
- Handles Canvas 2D initialization and resize

| Chart | ECharts type | Data | Colors |
|---|---|---|---|
| Weekly bar | stacked `bar` series | `weekData` | Orange (done) + light orange (pending) |
| 14-day trend | `line` with `areaStyle` | `monthTrend` | Orange gradient fill |
| Priority pie | `pie` with `radius: ['40%', '70%']` (donut) | `priorityData` | Yellow/orange/red (low/mid/high) |

All charts use the project's warm orange color palette (`#FF8C42`, `#fb923c`, `#f59e0b`, `#f43f5e`).

### Files to Create/Modify

- **New**: `src/pages/stats/index.tsx`, `src/pages/stats/index.scss`
- **New**: `src/components/EChart/` (single reusable ECharts wrapper for all three charts)
- **New**: `src/assets/tab-stats.png`, `src/assets/tab-stats-active.png`
- **Modify**: `src/app.config.ts` — add stats page + tab bar entry, keep login page in pages array
- **Modify**: `package.json` — add `echarts` + `echarts-for-weixin` dependencies

## Part 2: WeChat Daily Subscription Message

### Flow

```
User opens miniprogram
       ↓
App calls Taro.requestSubscribeMessage()
       ↓
User taps "允许" → tickset sent to POST /api/notifications/subscribe
       ↓
Backend stores tickset in subscribe_tokens table
       ↓
Cron job (every minute) checks: current time == user's daily_reminder_time?
       ↓
Yes → fetch today's todo summary → call WeChat subscribeMessage.send API
       ↓
Delete consumed tickset
```

### Backend Changes

#### New table: `subscribe_tokens`

```sql
CREATE TABLE IF NOT EXISTS subscribe_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  tickset TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
);
```

Multiple ticksets per user are allowed. The cron job selects the oldest unconsumed tickset per user, uses it, and deletes that specific row by `id`. This avoids race conditions if the user opens the miniprogram while the cron is processing.

#### New route: `POST /api/notifications/subscribe`

- Auth required
- Body: `{ tickset: string }`
- Reads `openid` from `users` table (already stored from wechat-login)
- Returns 400 if user has no `openid` (web-only users)
- Inserts new row into `subscribe_tokens` (allows multiple per user)
- Returns `{ success: true }`

#### Scheduled task (runs every 60 seconds)

1. Query users where `daily_reminder_enabled = true` AND `daily_reminder_time` matches current HH:MM (with a 1-minute tolerance window to avoid misses)
2. For each matched user:
   a. Select the oldest tickset from `subscribe_tokens` for this user (by `created_at ASC LIMIT 1`)
   b. Query today's todos: total count, done count, urgent (high priority + undone) count
   c. Call `subscribeMessage.send` with the tickset + template data
   d. Delete the tickset by its `id` (not by user_id) regardless of success or error, to prevent retry loops on permanently invalid ticksets
3. Use a `notification_log` table to track last sent time per user, preventing duplicate sends within the same day:
   ```sql
   CREATE TABLE IF NOT EXISTS notification_log (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL REFERENCES users(id),
     sent_at TEXT DEFAULT (datetime('now')),
     status TEXT NOT NULL  -- 'sent' or 'failed'
   );
   ```
   Before sending, check if user already has a log entry for today. Skip if so.

#### WeChat access_token management

- In-memory variable with timestamp check (simplest; access_token refreshes automatically on restart)
- Refresh when expired (2-hour lifetime)
- Uses appid + appsecret from existing environment variables

#### Environment variables

- `WECHAT_APPID` (already used for wechat-login in auth.ts)
- `WECHAT_APPSECRET` (already used for wechat-login in auth.ts)
- `WECHAT_SUBSCRIBE_TEMPLATE_ID` (required, validated at startup)

#### Message template

Must be registered in WeChat MP admin console. Suggested template fields:

- `{{thing1}}` — summary text, e.g. "今日有5项待办，2项紧急"
- `{{time2}}` — reminder time, e.g. "09:00"
- `{{thing3}}` — status note, e.g. "已完成2项，加油！"

#### Scheduler implementation

Use `setInterval` in the Express process (60-second interval). On each tick:
1. Get current HH:MM
2. Query eligible users
3. Process sends with dedup via `notification_log`

This is sufficient for a single-server deployment. If the process restarts, the missed minute is covered by the tolerance window on the next tick.

### Miniprogram Changes

1. **`src/app.ts`** — on launch, only call `Taro.requestSubscribeMessage({ tmplIds: [TEMPLATE_ID] })` after auth check AND if the user's `dailyReminderEnabled` setting is true. Gate on the setting to avoid annoying users who haven't opted in. Silently ignore if user declines.

2. **`src/services/api.ts`** — add `subscribeNotification(tickset: string)` method calling `POST /api/notifications/subscribe`.

3. **Settings page** — the existing `dailyReminderEnabled` and `dailyReminderTime` settings (already in backend) are reused. A settings UI is out of scope for this spec; the notification respects whatever the user has configured via the web frontend.

### Limitations

- One-time subscription: each authorization allows exactly one message. The tickset must be replenished each time the user opens the miniprogram.
- Template must be pre-approved in the WeChat MP admin console before use.
- If the user hasn't opened the miniprogram since the last notification, no tickset is available and the notification won't fire.

## Files Summary

### New files

| File | Purpose |
|---|---|
| `modo-miniprogram/src/pages/stats/index.tsx` | Stats page component |
| `modo-miniprogram/src/pages/stats/index.scss` | Stats page styles |
| `modo-miniprogram/src/components/EChart/index.tsx` | Reusable ECharts wrapper (echarts-for-weixin ec-canvas) |
| `modo-miniprogram/src/components/EChart/index.scss` | Chart styles |
| `modo-miniprogram/src/assets/tab-stats.png` | Stats tab icon |
| `modo-miniprogram/src/assets/tab-stats-active.png` | Stats tab icon (active) |

### Modified files

| File | Change |
|---|---|
| `modo-miniprogram/src/app.config.ts` | Add stats page to pages array + tab bar entry (keep login page) |
| `modo-miniprogram/src/app.ts` | Add subscribe message request on launch (gated on dailyReminderEnabled) |
| `modo-miniprogram/src/services/api.ts` | Add `subscribeNotification()` |
| `modo-miniprogram/package.json` | Add `echarts` + `echarts-for-weixin` dependencies |
| `modo-server/src/config/database.ts` | Add `subscribe_tokens` + `notification_log` tables (in existing SCHEMA + migration pattern) |
| `modo-server/src/routes/notifications.ts` | Add `POST /subscribe` route + daily send logic (append to existing file) |
| `modo-server/src/index.ts` | Add setInterval scheduler, register new route |

### Not modified

- Web frontend (no changes needed)
- Existing miniprogram pages (index, calendar, login)
