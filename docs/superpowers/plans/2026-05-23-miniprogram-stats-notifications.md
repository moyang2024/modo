# Miniprogram Stats View & WeChat Daily Notification - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a statistics tab page to the miniprogram (matching web StatsView) and implement WeChat daily subscription message push notifications.

**Architecture:** Client-side stats aggregation (same as web). ECharts via echarts-for-weixin for charts. Backend stores subscribe tokens and sends daily WeChat subscription messages via a setInterval scheduler.

**Tech Stack:** Taro 4 + React 18, ECharts/echarts-for-weixin, Express 5, WeChat subscribeMessage API

**Note:** This project has no test infrastructure. Verification is done via build checks and manual testing.

---

## File Structure

### New files (miniprogram)
- `src/pages/stats/index.tsx` -- Stats page component + data aggregation
- `src/pages/stats/index.scss` -- Stats page styles
- `src/pages/stats/index.config.ts` -- Page config (echarts native component)
- `src/components/EChart/index.tsx` -- Reusable ECharts wrapper
- `src/components/EChart/index.scss` -- EChart styles
- `src/ec-canvas/` -- echarts-for-weixin native component (copied from npm)
- `src/assets/tab-stats.png` -- Tab icon (inactive)
- `src/assets/tab-stats-active.png` -- Tab icon (active)

### Modified files (miniprogram)
- `src/app.config.ts` -- Add stats page + tab bar entry
- `src/app.ts` -- Add subscribe message request on launch
- `src/services/api.ts` -- Add subscribeNotification + getSettings methods
- `package.json` -- Add echarts dependency

### Modified files (backend)
- `src/config/database.ts` -- Add subscribe_tokens + notification_log tables
- `src/routes/notifications.ts` -- Add POST /subscribe + scheduler logic
- `src/index.ts` -- Start scheduler interval
- `src/types/index.ts` -- Add SubscribeTokenRow type

---

## Task 1: Install echarts and setup ec-canvas native component

**Files:**
- Modify: `modo-miniprogram/package.json`

- [ ] **Step 1: Install echarts**

```bash
cd modo-miniprogram && pnpm add echarts
```

- [ ] **Step 2: Setup ec-canvas native component**

Install echarts-for-weixin and copy ec-canvas into src:

```bash
cd modo-miniprogram
pnpm add echarts-for-weixin
mkdir -p src/ec-canvas
cp -r node_modules/echarts-for-weixin/ec-canvas/* src/ec-canvas/
```

The ec-canvas directory should contain: `ec-canvas.js`, `ec-canvas.json`, `ec-canvas.wxml`, `ec-canvas.wxss`.

- [ ] **Step 3: Verify build**

```bash
cd modo-miniprogram && pnpm dev:weapp
```

Expected: Build succeeds with no errors.

- [ ] **Step 4: Commit**

```bash
git add package.json pnpm-lock.yaml src/ec-canvas/
git commit -m "feat(miniprogram): add echarts + ec-canvas native component"
```

---

## Task 2: Create EChart wrapper component

**Files:**
- Create: `modo-miniprogram/src/components/EChart/index.tsx`
- Create: `modo-miniprogram/src/components/EChart/index.scss`

- [ ] **Step 1: Create EChart component**

The wrapper initializes echarts via ec-canvas and exposes a setOption callback. In Taro, the ec-canvas native component is rendered in JSX and initialized via a ref callback.

The component:
- Registers required ECharts modules (BarChart, LineChart, PieChart, GridComponent, TooltipComponent, LegendComponent, TitleComponent, CanvasRenderer)
- Provides an `initChart` function that creates echarts instance on canvas
- Accepts `option` (ECharts option object) and `height` props
- Updates chart via `setOption` when option prop changes

Note: The actual rendering uses the `ec-canvas` native component registered in the page config via `usingComponents`. The EChart wrapper manages the echarts instance lifecycle and option updates.

- [ ] **Step 2: Create EChart styles**

```scss
.echart {
  width: 100%;
  position: relative;
}
```

- [ ] **Step 3: Commit**

```bash
git add src/components/EChart/
git commit -m "feat(miniprogram): add EChart wrapper component"
```

---

## Task 3: Create stats page with data aggregation

**Files:**
- Create: `modo-miniprogram/src/pages/stats/index.tsx`
- Create: `modo-miniprogram/src/pages/stats/index.config.ts`

- [ ] **Step 1: Create page config**

`src/pages/stats/index.config.ts`:
```ts
export default definePageConfig({
  navigationBarTitleText: "统计",
  usingComponents: {
    "ec-canvas": "../../ec-canvas/ec-canvas",
  },
});
```

- [ ] **Step 2: Create stats page component**

`src/pages/stats/index.tsx` contains:

1. **Data fetching**: `useDidShow` calls `api.getTodos()` (no params) to get all todos grouped by date
2. **Data aggregation** (identical to web StatsView.tsx):
   - `weekData`: 7-day stacked bar chart data with done/pending counts per day
   - `monthTrend`: 14-day completion rate percentage array
   - `priorityData`: all-time priority distribution (low/mid/high counts)
   - `overallRate`, `totalDone`, `activeDays` for summary cards
3. **Layout**: 3 StatCards + 3 charts in GlassCard containers
4. **Charts**: EChart component with bar/line/pie options

The helper function `toDateKey(d)` formats Date to YYYY-MM-DD string (same as web).

Chart options (ECharts format):

**Weekly bar chart:**
```ts
{
  grid: { left: 10, right: 10, top: 20, bottom: 30 },
  xAxis: { type: "category", data: weekData.map(d => d.day) },
  yAxis: { type: "value", show: false },
  series: [
    { name: "done", type: "bar", stack: "a", data: weekData.map(d => d.done), itemStyle: { color: "#fb923c" } },
    { name: "pending", type: "bar", stack: "a", data: weekData.map(d => d.pending), itemStyle: { color: "#fed7aa" } },
  ],
}
```

**14-day trend:**
```ts
{
  grid: { left: 10, right: 10, top: 20, bottom: 30 },
  xAxis: { type: "category", data: monthTrend.map(d => d.date) },
  yAxis: { type: "value", min: 0, max: 100 },
  series: [{
    type: "line", data: monthTrend.map(d => d.rate),
    areaStyle: { color: "rgba(251,146,60,0.2)" },
    lineStyle: { color: "#fb923c", width: 2 },
    itemStyle: { color: "#fb923c" },
  }],
}
```

**Priority pie:**
```ts
{
  series: [{
    type: "pie", radius: ["40%", "70%"],
    data: priorityData.map(p => ({ name: p.name, value: p.value, itemStyle: { color: p.color } })),
  }],
}
```

- [ ] **Step 3: Commit**

```bash
git add src/pages/stats/
git commit -m "feat(miniprogram): add stats page with data aggregation"
```

---

## Task 4: Create stats page styles

**Files:**
- Create: `modo-miniprogram/src/pages/stats/index.scss`

- [ ] **Step 1: Create styles**

```scss
@import "../../styles/keyframes";

.stats {
  padding: 24px 32px 120px;
  height: 100vh;
  overflow-y: auto;
  box-sizing: border-box;

  &__header {
    margin-bottom: 32px;
    animation: fadeIn 0.4s both;
  }

  &__title {
    font-size: 36px;
    font-weight: 700;
    color: #3D2C2C;
  }

  &__summary {
    display: flex;
    gap: 20px;
    margin-bottom: 32px;

    > .stat-card {
      flex: 1;
      min-width: 0;
      animation: fadeInUp 0.4s both;
      &:nth-child(1) { animation-delay: 0.05s; }
      &:nth-child(2) { animation-delay: 0.12s; }
      &:nth-child(3) { animation-delay: 0.19s; }
    }
  }

  &__section {
    margin-bottom: 32px;
    animation: fadeInUp 0.4s 0.25s both;
  }

  &__section-label {
    display: block;
    font-size: 22px;
    color: rgba(251, 146, 60, 0.8);
    letter-spacing: 4px;
    margin-bottom: 16px;
  }

  &__bottom-row {
    display: flex;
    gap: 20px;
    animation: fadeInUp 0.4s 0.35s both;
  }

  &__trend {
    flex: 3;
    min-width: 0;
  }

  &__priority {
    flex: 2;
    min-width: 0;
  }

  &__chart-title {
    font-size: 26px;
    font-weight: 600;
    color: #3D2C2C;
    margin-bottom: 12px;
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add src/pages/stats/index.scss
git commit -m "feat(miniprogram): add stats page styles"
```

---

## Task 5: Add stats tab to app.config.ts

**Files:**
- Modify: `modo-miniprogram/src/app.config.ts`
- Create: `src/assets/tab-stats.png`, `src/assets/tab-stats-active.png`

- [ ] **Step 1: Update app.config.ts**

Add `"pages/stats/index"` to pages array. Add third tab bar entry with icon paths. Keep the login page in the pages array.

- [ ] **Step 2: Create tab icons**

Create tab icons at `src/assets/tab-stats.png` and `src/assets/tab-stats-active.png`. Simple bar chart icon, 81x81px, matching existing icon style. Inactive: gray (#999999). Active: orange (#FF8C42).

- [ ] **Step 3: Verify build + tab bar shows 3 tabs**

```bash
cd modo-miniprogram && pnpm dev:weapp
```

Expected: Build succeeds, 3 tabs visible in miniprogram.

- [ ] **Step 4: Commit**

```bash
git add src/app.config.ts src/assets/tab-stats*.png
git commit -m "feat(miniprogram): add stats tab to tab bar"
```

---

## Task 6: Backend -- Add subscribe_tokens + notification_log tables

**Files:**
- Modify: `modo-server/src/config/database.ts`

- [ ] **Step 1: Add table schemas**

Append to the existing `SCHEMA` constant in `database.ts`:

```sql
CREATE TABLE IF NOT EXISTS subscribe_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  tickset TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS notification_log (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  sent_at TEXT DEFAULT (datetime('now')),
  status TEXT NOT NULL
);
```

- [ ] **Step 2: Verify server starts and tables are created**

```bash
cd modo-server && pnpm dev
```

Expected: Server starts, no SQL errors.

- [ ] **Step 3: Commit**

```bash
git add src/config/database.ts
git commit -m "feat(server): add subscribe_tokens + notification_log tables"
```

---

## Task 7: Backend -- Add POST /subscribe route

**Files:**
- Modify: `modo-server/src/routes/notifications.ts`
- Modify: `modo-server/src/types/index.ts`

- [ ] **Step 1: Add types**

In `src/types/index.ts`, add:

```ts
export interface SubscribeTokenRow {
  id: string;
  user_id: string;
  tickset: string;
  created_at: string;
}

export interface NotificationLogRow {
  id: string;
  user_id: string;
  sent_at: string;
  status: string;
}
```

- [ ] **Step 2: Add POST /subscribe route**

In `src/routes/notifications.ts`, append a new route that:
1. Validates tickset is present in body
2. Reads user openid from users table, returns 400 if null
3. Inserts new row into subscribe_tokens
4. Returns `{ success: true }`

- [ ] **Step 3: Verify endpoint**

```bash
cd modo-server && pnpm dev
# Test: curl -X POST http://localhost:3000/api/notifications/subscribe
#   -H "Authorization: Bearer TOKEN"
#   -H "Content-Type: application/json"
#   -d '{"tickset":"test"}'
```

Expected: `{ "success": true }`

- [ ] **Step 4: Commit**

```bash
git add src/routes/notifications.ts src/types/index.ts
git commit -m "feat(server): add POST /notifications/subscribe route"
```

---

## Task 8: Backend -- Add daily send scheduler + access_token management

**Files:**
- Modify: `modo-server/src/routes/notifications.ts`
- Modify: `modo-server/src/index.ts`

- [ ] **Step 1: Add access_token helper**

In `notifications.ts`, add in-memory access_token caching:
- Variable: `accessToken` + `tokenExpiresAt`
- Function: `getAccessToken()` calls WeChat API, caches for 2 hours (minus 5 min buffer)
- Uses `process.env.WECHAT_APPID` and `process.env.WECHAT_APPSECRET` (already existing env vars)

- [ ] **Step 2: Add sendDailyNotifications function**

Export a `sendDailyNotifications(db)` function that:
1. Gets current HH:MM
2. Queries users with `daily_reminder_enabled = true` AND matching reminder time (+- 1 min tolerance)
3. For each user: checks notification_log for today, skips if already sent
4. Gets oldest tickset from subscribe_tokens
5. Queries today todos for stats (total, done, urgent)
6. Calls WeChat subscribeMessage.send API
7. Logs result in notification_log (sent or failed)
8. Deletes tickset by id regardless of success/failure

- [ ] **Step 3: Start scheduler in index.ts**

```ts
import { sendDailyNotifications } from "./routes/notifications.js";
setInterval(() => {
  sendDailyNotifications(db).catch(console.error);
}, 60_000);
```

- [ ] **Step 4: Verify server starts**

```bash
cd modo-server && pnpm dev
```

Expected: Server starts, no errors.

- [ ] **Step 5: Commit**

```bash
git add src/routes/notifications.ts src/index.ts
git commit -m "feat(server): add daily notification scheduler"
```

---

## Task 9: Miniprogram -- Add API methods

**Files:**
- Modify: `modo-miniprogram/src/services/api.ts`

- [ ] **Step 1: Add subscribeNotification and getSettings methods**

```ts
subscribeNotification: (tickset: string) =>
  request<{ success: boolean }>({
    url: "/notifications/subscribe",
    method: "POST",
    data: { tickset },
  }),

getSettings: () =>
  request<{ dailyReminderEnabled: boolean; dailyReminderTime: string }>({
    url: "/settings",
  }),
```

- [ ] **Step 2: Commit**

```bash
git add src/services/api.ts
git commit -m "feat(miniprogram): add subscribeNotification + getSettings API methods"
```

---

## Task 10: Miniprogram -- Add subscribe message request in app.ts

**Files:**
- Modify: `modo-miniprogram/src/app.ts`

- [ ] **Step 1: Update app.ts**

After auth check, fetch settings. If `dailyReminderEnabled` is true, call `Taro.requestSubscribeMessage` with the template ID. On success (user allowed), call `api.subscribeNotification(tickset)`. Silently ignore failures.

The template ID constant should be defined at module level and match the backend env var.

- [ ] **Step 2: Verify build**

```bash
cd modo-miniprogram && pnpm dev:weapp
```

Expected: Build succeeds.

- [ ] **Step 3: Commit**

```bash
git add src/app.ts
git commit -m "feat(miniprogram): add subscribe message request on app launch"
```

---

## Task 11: Final integration test

- [ ] **Step 1: Build and test miniprogram**

```bash
cd modo-miniprogram && pnpm build:weapp
```

Open in WeChat DevTools, verify:
- 3 tabs visible
- Stats page shows summary cards with correct values
- Charts render correctly
- Subscribe message prompt appears on launch (if dailyReminderEnabled)

- [ ] **Step 2: Build and test backend**

```bash
cd modo-server && pnpm build && pnpm start
```

Verify:
- Server starts without errors
- Existing endpoints still work
- POST /notifications/subscribe works
- Scheduler logs show it is running

- [ ] **Step 3: Final commit**

```bash
git add -A
git commit -m "feat: miniprogram stats view + WeChat daily notification integration"
```
