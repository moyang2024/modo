# WeChat Mini Program Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a WeChat Mini Program version of modo (橘子の待办) with WeChat login, todo CRUD, today view, and calendar view.

**Architecture:** Standalone Taro 4 project in `modo-miniprogram/` that shares the existing Express backend. Backend gets two new routes (wechat-login, bind-email) and a database migration for nullable email + openid support.

**Tech Stack:** Taro 4 (React) + TypeScript + SCSS for frontend; Express 5 + SQLite backend changes; lunar-javascript for calendar.

**Spec:** `docs/superpowers/specs/2026-05-22-wechat-miniprogram-design.md`

---

## File Map

### Backend modifications (modo-server)

| File | Action | Purpose |
|---|---|---|
| `modo-server/src/config/database.ts` | Modify | Add users table migration (nullable email/password_hash, openid column) |
| `modo-server/src/routes/auth.ts` | Modify | Add wechat-login and bind-email route handlers |
| `modo-server/src/types/index.ts` | Modify | Update User type (email optional, add openid) |
| `modo-server/src/index.ts` | Modify | Register new auth routes with rate limiting |

### New frontend project (modo-miniprogram)

| File | Action | Purpose |
|---|---|---|
| `modo-miniprogram/package.json` | Create | Project manifest, Taro deps |
| `modo-miniprogram/project.config.json` | Create | WeChat DevTools config |
| `modo-miniprogram/babel.config.js` | Create | Babel config |
| `modo-miniprogram/config/index.js` | Create | Taro build config |
| `modo-miniprogram/config/dev.js` | Create | Dev environment overrides |
| `modo-miniprogram/config/prod.js` | Create | Prod environment overrides |
| `modo-miniprogram/src/app.ts` | Create | Entry point, auth check on launch |
| `modo-miniprogram/src/app.config.ts` | Create | Page routes, tabBar config |
| `modo-miniprogram/src/app.scss` | Create | Global styles, theme variables |
| `modo-miniprogram/src/services/request.ts` | Create | Taro.request wrapper with JWT injection |
| `modo-miniprogram/src/services/api.ts` | Create | API client (auth + todos) |
| `modo-miniprogram/src/store/auth.ts` | Create | Auth state + token persistence |
| `modo-miniprogram/src/utils/date.ts` | Create | Date formatting helpers |
| `modo-miniprogram/src/utils/lunar.ts` | Create | Lunar calendar (port from Web) |
| `modo-miniprogram/src/components/GlassCard/index.tsx` | Create | Glassmorphism container |
| `modo-miniprogram/src/components/StatCard/index.tsx` | Create | Statistics card |
| `modo-miniprogram/src/components/TodoItem/index.tsx` | Create | Single todo row |
| `modo-miniprogram/src/components/CalendarGrid/index.tsx` | Create | Monthly calendar grid |
| `modo-miniprogram/src/components/AddTodoSheet/index.tsx` | Create | Bottom sheet for adding todos |
| `modo-miniprogram/src/pages/login/index.tsx` | Create | WeChat login page |
| `modo-miniprogram/src/pages/index/index.tsx` | Create | Today view (home tab) |
| `modo-miniprogram/tsconfig.json` | Create | TypeScript config |
| `modo-miniprogram/src/pages/calendar/index.tsx` | Create | Calendar view (second tab) |

---



## Task 1: Backend — Database Migration for WeChat Users

**Files:**
- Modify: `modo-server/src/config/database.ts`
- Modify: `modo-server/src/types/index.ts`

The existing `users` table has `email TEXT NOT NULL UNIQUE` and `password_hash TEXT NOT NULL`. WeChat-only users have neither. SQLite doesn't support `ALTER COLUMN`, so we rebuild the table.

- [ ] **Step 1: Update User type**

In `modo-server/src/types/index.ts`, make `email` optional and add `openid`:

```typescript
export interface User {
  id: string;
  name: string;
  email?: string | null;
  avatar?: string;
  openid?: string | null;
}
```

- [ ] **Step 2: Add migration in database.ts**

After the existing `reminder_time` migration block (line 81-86), add a new migration. Check for `openid` column existence to make it idempotent:

```typescript
// Migrate: rebuild users table for nullable email/password_hash + openid
try {
  const userColumns = all<{ name: string }>("PRAGMA table_info(users)");
  const hasOpenid = userColumns.some(col => col.name === "openid");
  if (!hasOpenid) {
    db.exec(`
      CREATE TABLE users_new (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT UNIQUE,
        password_hash TEXT,
        avatar TEXT,
        openid TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO users_new (id, name, email, password_hash, avatar, openid, created_at)
        SELECT id, name, email, password_hash, avatar, NULL, created_at FROM users;
      DROP TABLE users;
      ALTER TABLE users_new RENAME TO users;
    `);
    logger.info("Migration: rebuilt users table (nullable email/password_hash, added openid)");
  }
} catch (err) {
  logger.error("Users table migration failed:", err);
  process.exit(1);
}

try {
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_openid ON users(openid) WHERE openid IS NOT NULL");
} catch {
  // Index already exists
}
```

- [ ] **Step 3: Build and verify**

Run: `cd modo-server && pnpm build`
Expected: Clean compilation, no errors.

- [ ] **Step 4: Start server and verify migration**

Run: `cd modo-server && pnpm dev`
Expected: Server starts, logs migration message on first run. On second run, no migration log (idempotent). Existing Web users can still log in.

- [ ] **Step 5: Commit**

```bash
git add modo-server/src/config/database.ts modo-server/src/types/index.ts
git commit -m "feat(server): migrate users table for WeChat login (nullable email + openid)"
```

---

## Task 2: Backend — WeChat Login Route

**Files:**
- Modify: `modo-server/src/routes/auth.ts`
- Modify: `modo-server/src/index.ts`

Add `POST /api/auth/wechat-login` that exchanges a WeChat `code` for `openid`, finds or creates a user, and returns a JWT.

- [ ] **Step 1: Add wechat-login handler in auth.ts**

Add after the existing `/login` handler, before `export default router`:

```typescript
// --- WeChat Mini Program Login ---

interface WechatLoginBody {
  code: string;
}

router.post("/wechat-login", async (req: Request<object, object, WechatLoginBody>, res: Response) => {
  const { code } = req.body;

  if (!code) {
    res.status(400).json({ error: "缺少登录凭证" });
    return;
  }

  const appid = process.env.WECHAT_APPID;
  const appsecret = process.env.WECHAT_APPSECRET;

  if (!appid || !appsecret) {
    logger.error("WeChat login attempted but WECHAT_APPID/WECHAT_APPSECRET not configured");
    res.status(500).json({ error: "微信登录未配置" });
    return;
  }

  let openid: string;
  try {
    const wxUrl = `https://api.weixin.qq.com/sns/jscode2session?appid=${appid}&secret=${appsecret}&js_code=${code}&grant_type=authorization_code`;
    const wxRes = await fetch(wxUrl);
    const wxData = await wxRes.json() as { openid?: string; errcode?: number; errmsg?: string };

    if (!wxData.openid) {
      logger.warn("WeChat jscode2session failed: errcode=%s, errmsg=%s", wxData.errcode, wxData.errmsg);
      res.status(401).json({ error: "微信登录失败" });
      return;
    }
    openid = wxData.openid;
  } catch (err) {
    logger.error("WeChat API request failed:", err);
    res.status(500).json({ error: "微信服务异常" });
    return;
  }

  let user = get<{ id: string; name: string; email: string | null; avatar: string | null }>(
    "SELECT id, name, email, avatar FROM users WHERE openid = ?",
    [openid]
  );

  if (!user) {
    const id = randomUUID();
    run("INSERT INTO users (id, name, openid) VALUES (?, ?, ?)", [id, "微信用户", openid]);
    user = { id, name: "微信用户", email: null, avatar: null };
    logger.info("New WeChat user created: %s", id);
  }

  const token = jwt.sign({ userId: user.id } satisfies AuthPayload, secret, { expiresIn: "7d" });

  res.json({
    token,
    user: { id: user.id, name: user.name, email: user.email, avatar: user.avatar },
  });
});
```

- [ ] **Step 2: Register wechat-login rate limiter in index.ts**

In `modo-server/src/index.ts`, after line 52, add:

```typescript
const wechatLoginLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "请求过于频繁，请稍后再试" },
});
app.use("/api/auth/wechat-login", wechatLoginLimiter);
```

- [ ] **Step 3: Build and verify**

Run: `cd modo-server && pnpm build`
Expected: Clean compilation.

- [ ] **Step 4: Commit**

```bash
git add modo-server/src/routes/auth.ts modo-server/src/index.ts
git commit -m "feat(server): add WeChat mini program login endpoint"
```


## Task 3: Backend - Bind Email Route

**Files:**
- Modify: `modo-server/src/routes/auth.ts`
- Modify: `modo-server/src/index.ts`

Add `POST /api/auth/bind-email` for linking a WeChat user to an existing Web account. Post-MVP UI, but backend is implemented now.

- [ ] **Step 1: Add authMiddleware import in auth.ts**

At the top of `modo-server/src/routes/auth.ts`, add:

```typescript
import { authMiddleware } from "../middleware/auth.js";
```

- [ ] **Step 2: Add bind-email handler in auth.ts**

Add after the wechat-login handler, before export default router. The handler:
1. Requires authMiddleware (user must be logged in via JWT)
2. Looks up current user - if already has email, return current token (idempotent)
3. Finds target Web user by email + verifies password
4. Checks target user does not already have an openid bound
5. In a transaction: migrates todos, binds openid, deletes WeChat-only user
6. Returns new JWT pointing to the Web user

Error cases: 400 (missing fields), 401 (wrong email/password), 409 (target already bound).

Full implementation code:

```typescript
interface BindEmailBody {
  email: string;
  password: string;
}

router.post("/bind-email", authMiddleware, (req: Request<object, object, BindEmailBody> & { userId: string }, res: Response) => {
  const { email, password } = req.body;
  const userId = req.userId;

  if (!email || !password) {
    res.status(400).json({ error: "请填写邮箱和密码" });
    return;
  }

  const result = transaction<{ success: boolean; error?: string; status?: number; token?: string; user?: unknown }>(() => {
    const currentUser = get<{ id: string; openid: string | null; email: string | null }>(
      "SELECT id, openid, email FROM users WHERE id = ?", [userId]
    );
    if (!currentUser) {
      return { success: false, error: "用户不存在", status: 404 };
    }

    // Already bound - idempotent, return current token
    if (currentUser.email) {
      const token = jwt.sign({ userId: currentUser.id } satisfies AuthPayload, secret, { expiresIn: "7d" });
      const user = get("SELECT id, name, email, avatar FROM users WHERE id = ?", [currentUser.id]);
      return { success: true, token, user };
    }

    const targetUser = get<{ id: string; password_hash: string; openid: string | null }>(
      "SELECT id, password_hash, openid FROM users WHERE email = ?", [email]
    );
    if (!targetUser) {
      return { success: false, error: "邮箱或密码错误", status: 401 };
    }

    if (!bcrypt.compareSync(password, targetUser.password_hash)) {
      return { success: false, error: "邮箱或密码错误", status: 401 };
    }

    if (targetUser.openid) {
      return { success: false, error: "该账号已绑定其他微信", status: 409 };
    }

    // Migrate todos from WeChat user to Web user
    run("UPDATE todos SET user_id = ? WHERE user_id = ?", [targetUser.id, userId]);
    // Migrate settings (delete Web user settings first to avoid PK conflict)
    run("DELETE FROM user_settings WHERE user_id = ?", [targetUser.id]);
    run("UPDATE user_settings SET user_id = ? WHERE user_id = ?", [targetUser.id, userId]);

    // Bind openid to Web user
    run("UPDATE users SET openid = ? WHERE id = ?", [currentUser.openid, targetUser.id]);

    // Delete WeChat-only user
    run("DELETE FROM users WHERE id = ?", [userId]);

    const token = jwt.sign({ userId: targetUser.id } satisfies AuthPayload, secret, { expiresIn: "7d" });
    const user = get("SELECT id, name, email, avatar FROM users WHERE id = ?", [targetUser.id]);

    return { success: true, token, user };
  });

  if (!result.success) {
    res.status(result.status!).json({ error: result.error });
    return;
  }

  logger.info("WeChat user bound to email: %s", email);
  res.json({ token: result.token, user: result.user });
});
```

Note: `authMiddleware` is applied directly in the route handler (second argument). No need to add it separately in `index.ts` - the rate limiter registered there applies to all requests, and the middleware runs within the route.

- [ ] **Step 3: Register bind-email rate limiter in index.ts**

Add after the wechat-login limiter in `modo-server/src/index.ts`:

```typescript
const bindEmailLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "操作过于频繁，请稍后再试" },
});
app.use("/api/auth/bind-email", bindEmailLimiter);
```

- [ ] **Step 4: Build and verify**

Run: `cd modo-server && pnpm build`
Expected: Clean compilation.

- [ ] **Step 5: Commit**

```bash
git add modo-server/src/routes/auth.ts modo-server/src/index.ts
git commit -m "feat(server): add bind-email endpoint for WeChat-to-Web account linking"
```


---

## Task 4: Taro Project Scaffolding

**Files:**
- Create: `modo-miniprogram/package.json`
- Create: `modo-miniprogram/project.config.json`
- Create: `modo-miniprogram/babel.config.js`
- Create: `modo-miniprogram/config/index.js`
- Create: `modo-miniprogram/config/dev.js`
- Create: `modo-miniprogram/config/prod.js`
- Create: `modo-miniprogram/tsconfig.json`

Scaffold the Taro 4 project manually (without taro init to avoid interactive prompts).

- [ ] **Step 1: Create directory structure**

```bash
mkdir -p modo-miniprogram/src/pages/index
mkdir -p modo-miniprogram/src/pages/calendar
mkdir -p modo-miniprogram/src/pages/login
mkdir -p modo-miniprogram/src/components
mkdir -p modo-miniprogram/src/services
mkdir -p modo-miniprogram/src/store
mkdir -p modo-miniprogram/src/utils
mkdir -p modo-miniprogram/config
mkdir -p modo-miniprogram/src/assets
```

- [ ] **Step 2: Create package.json**

Dependencies: @tarojs/components, @tarojs/helper, @tarojs/plugin-platform-weapp, @tarojs/react, @tarojs/runtime, @tarojs/shared, @tarojs/taro (all 4.0.9), lunar-javascript ^1.7.7, react ^18.3.1, react-dom ^18.3.1
DevDependencies: @tarojs/cli 4.0.9, @tarojs/webpack5-runner 4.0.9, @types/react ^18.3.0, sass ^1.77.0, typescript ^5.4.0, webpack ^5.91.0
Scripts: dev:weapp (taro build --type weapp --watch), build:weapp (taro build --type weapp)

- [ ] **Step 3: Create tsconfig.json**

Standard Taro tsconfig: target es2017, module commonjs, jsx react-jsx, paths alias @/* to ./src/*.

- [ ] **Step 4: Create project.config.json**

WeChat DevTools config: miniprogramRoot ./dist, appid touristappid (replace with real appid later), urlCheck true, es6 false.

- [ ] **Step 5: Create config files**

config/index.js: Taro build config - designWidth 750, framework react, compiler webpack5, sourceRoot src, outputRoot dist. Include postcss pxtransform and url loader config.

config/dev.js: NODE_ENV development, defineConstants API_BASE http://localhost:3000
config/prod.js: NODE_ENV production, defineConstants API_BASE empty (set real domain in production)

- [ ] **Step 6: Create babel.config.js**

```javascript
module.exports = {
  presets: [["taro", { framework: "react", ts: true }]],
};
```

- [ ] **Step 7: Install dependencies**

Run: `cd modo-miniprogram && pnpm install`

- [ ] **Step 8: Verify Taro builds**

Run: `cd modo-miniprogram && pnpm build:weapp`
Expected: Build completes (may warn about missing app.ts - that is fine for now).

- [ ] **Step 9: Commit**

```bash
git add modo-miniprogram/
git commit -m "feat(miniprogram): scaffold Taro project structure"
```


---

## Task 5: App Entry, Config, and Global Styles

**Files:**
- Create: `modo-miniprogram/src/app.ts`
- Create: `modo-miniprogram/src/app.config.ts`
- Create: `modo-miniprogram/src/app.scss`

- [ ] **Step 1: Create app.config.ts**

Page routes + tabBar with two tabs (today + calendar) + login page. Tab icons are simple PNGs in assets/. Window config with navigationBarBackgroundColor #FFF5EB, title text.

- [ ] **Step 2: Create app.scss**

Global styles with theme CSS variables matching Web version:
- Background: warm gradient #FFF5EB to #FFE8D6
- Primary: #FF8C42
- Text: #3D2C2C
- Card: rgba(255,255,255,0.4) with backdrop-filter blur

- [ ] **Step 3: Create app.ts**

Entry point that checks auth on launch via Taro.useLaunch. If no token in storage, redirect to login page.

- [ ] **Step 4: Create placeholder tab icons**

Create 4 simple 81x81 PNG icons in src/assets/: tab-todo.png, tab-todo-active.png, tab-calendar.png, tab-calendar-active.png. Use a simple approach: create minimal solid-color circle PNGs via an online tool or use single-pixel base64 placeholders initially. These can be replaced with proper icons later.

**Note:** Do not launch the app in DevTools between Task 5 and Task 10. The auth redirect in app.ts will try to navigate to the login page which doesn't exist yet.

- [ ] **Step 5: Verify build**

Run: `cd modo-miniprogram && pnpm dev:weapp`
Expected: Compiles without errors.

- [ ] **Step 6: Commit**

```bash
git add modo-miniprogram/src/
git commit -m "feat(miniprogram): add app entry, config, and global styles"
```

---

## Task 6: Services Layer (request.ts + api.ts + auth store)

**Files:**
- Create: `modo-miniprogram/src/services/request.ts`
- Create: `modo-miniprogram/src/services/api.ts`
- Create: `modo-miniprogram/src/store/auth.ts`

- [ ] **Step 1: Create request.ts**

Wrap Taro.request with: JWT auto-injection from storage, 401 redirect to login (skip for auth endpoints), unified error handling via Taro.showToast, 10s timeout. BASE_URL from defineConstants API_BASE.

- [ ] **Step 2: Create api.ts**

API client mirroring Web version: wechatLogin(code), getTodos(params), createTodo(data), updateTodo(id, updates), deleteTodo(id). Port type interfaces AuthResponse and TodoResponse.

- [ ] **Step 3: Create store/auth.ts**

Simple auth helpers: getToken(), setAuth(token, user), clearAuth(), getUser(). All using Taro.getStorageSync/setStorageSync.

- [ ] **Step 4: Commit**

```bash
git add modo-miniprogram/src/services/ modo-miniprogram/src/store/
git commit -m "feat(miniprogram): add request wrapper, API client, and auth store"
```

---

## Task 7: Utility Functions (date.ts + lunar.ts)

**Files:**
- Create: `modo-miniprogram/src/utils/date.ts`
- Create: `modo-miniprogram/src/utils/lunar.ts`

- [ ] **Step 1: Create date.ts**

Helper functions: formatDate(d) for Chinese date display, toDateKey(d) for YYYY-MM-DD, getGreeting() for time-based greeting, getMonthRange(year, month) for calendar API params, todayKey().

- [ ] **Step 2: Create lunar.ts**

Port directly from modo-frontend/src/app/utils/lunar.ts - identical code using lunar-javascript library. Functions: getLunarInfo(date), getLunarDisplay(info). Types: LunarInfo interface.

- [ ] **Step 3: Commit**

```bash
git add modo-miniprogram/src/utils/
git commit -m "feat(miniprogram): add date and lunar calendar utilities"
```

---

## Task 8: Shared Components (GlassCard, StatCard, TodoItem, AddTodoSheet)

**Files:**
- Create: `modo-miniprogram/src/components/GlassCard/index.tsx` + `index.scss`
- Create: `modo-miniprogram/src/components/StatCard/index.tsx` + `index.scss`
- Create: `modo-miniprogram/src/components/TodoItem/index.tsx` + `index.scss`
- Create: `modo-miniprogram/src/components/AddTodoSheet/index.tsx` + `index.scss`

- [ ] **Step 1: Create GlassCard**

Reusable glassmorphism container: backdrop-filter blur + semi-transparent white bg + rounded corners + subtle shadow. Props: children. Match Web version visual style.

- [ ] **Step 2: Create StatCard**

Props: label, value, gradient colors. Shows icon area + large number + label text. Uses GlassCard internally. Three priority gradients matching Web: orange-amber (remaining), emerald-teal (done), rose-orange (urgent).

- [ ] **Step 3: Create TodoItem**

Props: todo (TodoResponse), onToggle(id), onDelete(id), onUpdate(id, text). Renders: priority color bar (vertical strip) + circular checkbox + text. Done state: strikethrough + reduced opacity. Double-tap to edit (replaces text with input). Swipe left for delete button (use touch events: onTouchStart/Move/End tracking horizontal distance).

- [ ] **Step 4: Create AddTodoSheet**

Props: visible, onClose, onSubmit(text, priority, date). Bottom sheet with: textarea input, 3 priority toggle buttons (悠闲/常规/紧急, default 常规), submit button. Date is fixed to today (no date picker in MVP - users can only add todos for today). Animate in/out with transform translateY.

- [ ] **Step 5: Commit**

```bash
git add modo-miniprogram/src/components/
git commit -m "feat(miniprogram): add GlassCard, StatCard, TodoItem, AddTodoSheet components"
```

---

## Task 9: CalendarGrid Component

**Files:**
- Create: `modo-miniprogram/src/components/CalendarGrid/index.tsx`
- Create: `modo-miniprogram/src/components/CalendarGrid/index.scss`

- [ ] **Step 1: Create CalendarGrid**

Props: selectedDate, todoCountByDate, onSelectDate, showLunar. Port calendar logic from Web CalendarCard.tsx: 42-cell grid generation, weekday headers, today/selected highlighting, lunar text overlay, todo count dots. Month navigation with prev/next buttons. Uses getLunarInfo/getLunarDisplay from utils/lunar.ts.

- [ ] **Step 2: Style CalendarGrid**

Match Web: rounded cells, gradient selected state (orange-500 to amber-500), holiday red tint, today ring indicator.

- [ ] **Step 3: Commit**

```bash
git add modo-miniprogram/src/components/CalendarGrid/
git commit -m "feat(miniprogram): add CalendarGrid component with lunar calendar"
```

---

## Task 10: Login Page

**Files:**
- Create: `modo-miniprogram/src/pages/login/index.tsx`
- Create: `modo-miniprogram/src/pages/login/index.scss`
- Create: `modo-miniprogram/src/pages/login/index.config.ts`

- [ ] **Step 1: Create page config**

navigationBarTitleText: "login"

- [ ] **Step 2: Create login page**

Centered layout: brand logo (orange emoji or image) + app name + tagline. Single WeChat login button. On tap: Taro.login() -> get code -> api.wechatLogin(code) -> setAuth(token, user) -> Taro.switchTab to today view. Loading state + error toast on failure.

- [ ] **Step 3: Style login page**

Warm gradient background, centered content, rounded orange button with white text.

- [ ] **Step 4: Commit**

```bash
git add modo-miniprogram/src/pages/login/
git commit -m "feat(miniprogram): add WeChat login page"
```

---

## Task 11: Today View (Home Page)

**Files:**
- Create: `modo-miniprogram/src/pages/index/index.tsx`
- Create: `modo-miniprogram/src/pages/index/index.scss`
- Create: `modo-miniprogram/src/pages/index/index.config.ts`

- [ ] **Step 1: Create page config**

navigationBarTitleText: today date string

- [ ] **Step 2: Create today view**

Port from Web `modo-frontend/src/app/components/TodayView.tsx` and `modo-frontend/src/app/components/TodoList.tsx`. Use Taro.useDidShow to fetch api.getTodos({ date: todayKey() }) on every page show. On Taro.useDidHide, cancel any pending requests (store AbortController refs). On first load, try reading from Taro.getStorageSync("modo_todos") for instant display, then overwrite with server data.

Compute stats (remaining/done/urgent). Show 3 StatCards + TodoItem list in GlassCard. Floating + button opens AddTodoSheet.

Optimistic update patterns (match Web version):
- Toggle: set done in local state immediately, call api.updateTodo(id, { done }), rollback on error + toast
- Create: prepend to local list with temp id ("temp-" + Date.now()), call api.createTodo(...), replace temp id with real id from response
- Delete: remove from local list, call api.deleteTodo(id), restore on error + toast
- Edit: update local text, call api.updateTodo(id, { text }), restore original text on error + toast

Cache: write to Taro.setStorageSync("modo_todos", data) only after server confirms. Never cache optimistic intermediate state.

Empty state with orange emoji + message.

- [ ] **Step 3: Style today view**

Match Web layout. GlassCard wrappers for stat cards and todo list area.

- [ ] **Step 4: Commit**

```bash
git add modo-miniprogram/src/pages/index/
git commit -m "feat(miniprogram): add today view with todo CRUD"
```

---

## Task 12: Calendar View

**Files:**
- Create: `modo-miniprogram/src/pages/calendar/index.tsx`
- Create: `modo-miniprogram/src/pages/calendar/index.scss`
- Create: `modo-miniprogram/src/pages/calendar/index.config.ts`

- [ ] **Step 1: Create page config**

navigationBarTitleText: "calendar"

- [ ] **Step 2: Create calendar view**

Use Taro.useDidShow to fetch month data via api.getTodos({ from, to }). Transform into todoCountByDate map. Show CalendarGrid + lunar toggle + selected date todo list below. Month navigation updates fetch range. Reuse TodoItem for selected date todos.

- [ ] **Step 3: Style calendar view**

CalendarGrid in GlassCard wrapper. Todo list in separate GlassCard below.

- [ ] **Step 4: Commit**

```bash
git add modo-miniprogram/src/pages/calendar/
git commit -m "feat(miniprogram): add calendar view with lunar support"
```

---

## Task 13: Integration Testing and Final Polish

- [ ] **Step 1: Full flow test in WeChat DevTools**

Start backend + miniprogram dev servers. Open WeChat DevTools pointing to dist/. Test: login -> add todo -> toggle -> edit -> delete -> switch to calendar -> select date -> view todos -> switch months -> restart app (auto-login).

- [ ] **Step 2: Verify backend migration is idempotent**

Restart server twice. Second restart should skip migration.

- [ ] **Step 3: Check package size**

Verify main package under 2MB in WeChat DevTools details panel.

- [ ] **Step 4: Fix any issues found during testing**

- [ ] **Step 5: Final commit**

```bash
git add -A
git commit -m "fix(miniprogram): integration testing fixes and polish"
```

---

## Execution Order

```
Task 1 (DB migration)
Task 2 (WeChat login)  } -> backend complete
Task 3 (Bind email)    }

Task 4 (Scaffolding)   } -> must be first frontend task
Task 5 (App entry)     }
Task 6 (Services)      } -> depends on Task 4
Task 7 (Utils)         }
Task 8 (Components)    } -> depends on Task 5-7
Task 9 (CalendarGrid)  }
Task 10 (Login page)   } -> depends on Task 6
Task 11 (Today view)   } -> depends on Task 8-10
Task 12 (Calendar view)} -> depends on Task 9-11
Task 13 (Integration)  } -> depends on all above
```
