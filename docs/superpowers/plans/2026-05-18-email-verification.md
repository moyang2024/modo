# Email Verification Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add 6-digit email verification code to the registration flow, sent via Nodemailer SMTP, stored in SQLite.

**Architecture:** New `email_verifications` SQLite table stores codes. New `POST /api/auth/send-code` endpoint sends codes via SMTP. Register endpoint modified to require and verify the code before creating a user. Frontend register form adds email-first flow with countdown button.

**Tech Stack:** Nodemailer (SMTP), better-sqlite3, Express 5, React 18, TypeScript

**Spec:** `docs/superpowers/specs/2026-05-18-email-verification-design.md`

---

## File Structure

| Action | File | Responsibility |
|--------|------|----------------|
| Modify | `modo-server/package.json` | Add nodemailer + @types/nodemailer |
| Create | `modo-server/src/config/mailer.ts` | SMTP transporter and sendVerificationCode utility |
| Modify | `modo-server/src/config/database.ts` | Add `email_verifications` table to SCHEMA |
| Modify | `modo-server/src/routes/auth.ts` | Add send-code route, modify register with verification logic |
| Modify | `modo-server/src/index.ts` | Wire authLimiter to send-code, init nodemailer transporter |
| Modify | `modo-frontend/src/app/api.ts` | Add `sendCode()`, update `register()` to include code |
| Modify | `modo-frontend/src/app/components/AuthContext.tsx` | Update `register` signature to include code |
| Modify | `modo-frontend/src/app/components/AuthPage.tsx` | Add verification code UI with countdown button |

---

### Task 1: Install nodemailer dependency

**Files:**
- Modify: `modo-server/package.json`

- [ ] **Step 1: Install nodemailer**

Run from `modo-server/`:
```bash
cd modo-server && pnpm add nodemailer && pnpm add -D @types/nodemailer
```

- [ ] **Step 2: Verify installation**

Run: `cat modo-server/package.json | grep nodemailer`
Expected: two entries — `"nodemailer": "^..."` in dependencies and `"@types/nodemailer"` in devDependencies

- [ ] **Step 3: Commit**

```bash
git add modo-server/package.json modo-server/pnpm-lock.yaml
git commit -m "chore: add nodemailer dependency for email verification"
```

---

### Task 2: Add email_verifications table to database schema

**Files:**
- Modify: `modo-server/src/config/database.ts`

- [ ] **Step 1: Add table to SCHEMA constant**

Append to the `SCHEMA` string in `modo-server/src/config/database.ts` (after the `CREATE INDEX IF NOT EXISTS idx_todos_user_date` line):

```sql
CREATE TABLE IF NOT EXISTS email_verifications (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  code TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_ev_email ON email_verifications(email);
```

- [ ] **Step 2: Verify server starts**

Run: `cd modo-server && npx tsx src/index.ts &` then kill after seeing "Modo running at" message. Alternatively `pnpm dev` and check console output.
Expected: "Database initialized (better-sqlite3 + WAL)" and "Modo running at http://localhost:3000" with no errors.

- [ ] **Step 3: Commit**

```bash
git add modo-server/src/config/database.ts
git commit -m "feat: add email_verifications table to database schema"
```

---

### Task 3: Create SMTP mailer utility and send-code endpoint

**Files:**
- Create: `modo-server/src/config/mailer.ts`
- Modify: `modo-server/src/routes/auth.ts`
- Modify: `modo-server/src/index.ts`

- [ ] **Step 1: Create mailer config**

Create `modo-server/src/config/mailer.ts`:

```typescript
import nodemailer from "nodemailer";

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT) || 465,
  secure: process.env.SMTP_SECURE !== "false",
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

export async function sendVerificationCode(to: string, code: string): Promise<void> {
  const from = process.env.SMTP_FROM || `"Modo" <${process.env.SMTP_USER}>`;
  await transporter.sendMail({
    from,
    to,
    subject: "Modo 注册验证码",
    text: `你的验证码是: ${code}，15分钟内有效。`,
    html: `<div style="font-family:sans-serif;max-width:400px;margin:0 auto;padding:20px;">
      <h2 style="color:#ea580c;">Modo 注册验证</h2>
      <p>你的验证码是:</p>
      <div style="font-size:32px;font-weight:bold;letter-spacing:8px;color:#ea580c;margin:16px 0;">${code}</div>
      <p style="color:#78716c;font-size:14px;">验证码 15 分钟内有效，请勿泄露。</p>
    </div>`,
  });
}

export function isMailerConfigured(): boolean {
  return !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}
```

- [ ] **Step 2: Add send-code route to auth.ts**

In `modo-server/src/routes/auth.ts`:

Add imports at top:
```typescript
import { randomBytes } from "crypto";
import { sendVerificationCode, isMailerConfigured } from "../config/mailer.js";
```

Add `EmailVerification` interface after existing interfaces:
```typescript
interface EmailVerification {
  id: string;
  email: string;
  code: string;
  expires_at: string;
  used: number;
  attempts: number;
  created_at: string;
}
```

Add the send-code route BEFORE the register route:

```typescript
router.post("/send-code", async (req: Request<object, object, { email: string }>, res: Response) => {
  const { email } = req.body;

  if (!email) {
    res.status(400).json({ error: "请输入邮箱" });
    return;
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: "请输入正确的邮箱格式" });
    return;
  }

  if (!isMailerConfigured()) {
    res.status(500).json({ error: "邮件服务未配置" });
    return;
  }

  const existing = get<{ id: string }>("SELECT id FROM users WHERE email = ?", [email]);
  if (existing) {
    res.status(400).json({ error: "该邮箱已注册" });
    return;
  }

  const recent = get<EmailVerification>(
    "SELECT id FROM email_verifications WHERE email = ? AND created_at > datetime('now', '-60 seconds')",
    [email]
  );
  if (recent) {
    res.status(429).json({ error: "请稍后再试" });
    return;
  }

  run("DELETE FROM email_verifications WHERE email = ? AND (used = 1 OR expires_at < datetime('now'))", [email]);

  const code = String(Math.floor(100000 + Math.random() * 900000));
  const id = randomUUID();
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  try {
    await sendVerificationCode(email, code);
  } catch (err) {
    console.error("Failed to send verification email:", err);
    res.status(500).json({ error: "发送失败，请稍后重试" });
    return;
  }

  run("INSERT INTO email_verifications (id, email, code, expires_at) VALUES (?, ?, ?, ?)", [id, email, code, expiresAt]);

  res.json({ message: "验证码已发送" });
});
```

- [ ] **Step 3: Wire authLimiter to send-code in index.ts**

In `modo-server/src/index.ts`, add after the existing `app.use("/api/auth/register", authLimiter);` line:

```typescript
app.use("/api/auth/send-code", authLimiter);
```

- [ ] **Step 4: Verify the server starts**

Run: `cd modo-server && pnpm dev`
Expected: Server starts without errors. (Send-code endpoint exists but will return "邮件服务未配置" without SMTP env vars — this is expected.)

- [ ] **Step 5: Commit**

```bash
git add modo-server/src/config/mailer.ts modo-server/src/routes/auth.ts modo-server/src/index.ts
git commit -m "feat: add send-code endpoint with SMTP email sending"
```

---

### Task 4: Modify register endpoint to require verification code

**Files:**
- Modify: `modo-server/src/routes/auth.ts`

- [ ] **Step 1: Update imports**

In `modo-server/src/routes/auth.ts`, update the database import line to add `transaction`:

```typescript
import { run, get, transaction } from "../config/database.js";
```

- [ ] **Step 2: Update RegisterBody interface**

In `modo-server/src/routes/auth.ts`, change `RegisterBody` to include `code`:

```typescript
interface RegisterBody {
  name: string;
  email: string;
  password: string;
  code: string;
}
```

- [ ] **Step 3: Replace register handler**

Replace the entire `router.post("/register", ...)` handler with:

```typescript
router.post("/register", (req: Request<object, object, RegisterBody>, res: Response) => {
  const { name, email, password, code } = req.body;

  if (!name || !email || !password || !code) {
    res.status(400).json({ error: "请填写所有字段" });
    return;
  }

  if (password.length < 6) {
    res.status(400).json({ error: "密码至少6位" });
    return;
  }

  if (!isMailerConfigured()) {
    res.status(500).json({ error: "邮件服务未配置" });
    return;
  }

  const result = transaction<{ success: boolean; error?: string; status?: number }>(() => {
    const verification = get<EmailVerification>(
      "SELECT * FROM email_verifications WHERE email = ? AND used = 0 AND expires_at > datetime('now') ORDER BY created_at DESC LIMIT 1",
      [email]
    );

    if (!verification) {
      return { success: false, error: "验证码已过期或不存在", status: 400 };
    }

    if (verification.attempts >= 5) {
      run("UPDATE email_verifications SET used = 1 WHERE id = ?", [verification.id]);
      return { success: false, error: "验证码已失效，请重新获取", status: 400 };
    }

    if (verification.code !== code) {
      run("UPDATE email_verifications SET attempts = attempts + 1 WHERE id = ?", [verification.id]);
      return { success: false, error: "验证码错误", status: 400 };
    }

    run("UPDATE email_verifications SET used = 1 WHERE id = ?", [verification.id]);

    const existing = get<{ id: string }>("SELECT id FROM users WHERE email = ?", [email]);
    if (existing) {
      return { success: false, error: "该邮箱已注册", status: 409 };
    }

    const id = randomUUID();
    const passwordHash = bcrypt.hashSync(password, 10);
    run("INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)", [id, name, email, passwordHash]);

    const token = jwt.sign({ userId: id } satisfies AuthPayload, secret, { expiresIn: "7d" });
    const user = get("SELECT id, name, email, avatar FROM users WHERE id = ?", [id]);

    return { success: true, token, user };
  });

  if (!result.success) {
    res.status(result.status!).json({ error: result.error });
    return;
  }

  res.status(201).json({ token: (result as any).token, user: (result as any).user });
});
```

Note: the `transaction()` return type needs to be widened to accommodate both success and error paths. The `as any` casts on the success path are pragmatic — alternatively, define a proper discriminated union.

- [ ] **Step 4: Verify server starts**

Run: `cd modo-server && pnpm dev`
Expected: Server starts without TypeScript compilation errors.

- [ ] **Step 5: Commit**

```bash
git add modo-server/src/routes/auth.ts
git commit -m "feat: require verification code in register endpoint"
```

---

### Task 5: Update frontend API client and AuthContext

**Files:**
- Modify: `modo-frontend/src/app/api.ts`
- Modify: `modo-frontend/src/app/components/AuthContext.tsx`

- [ ] **Step 1: Update api.ts**

In `modo-frontend/src/app/api.ts`:

Add `sendCode` method to `api` object and update `register`:

```typescript
export const api = {
  sendCode: (email: string) =>
    request<{ message: string }>("/auth/send-code", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),

  register: (name: string, email: string, password: string, code: string) =>
    request<AuthResponse>("/auth/register", {
      method: "POST",
      body: JSON.stringify({ name, email, password, code }),
    }),

  // ... rest unchanged
```

- [ ] **Step 2: Update AuthContext.tsx**

In `modo-frontend/src/app/components/AuthContext.tsx`:

Update the `AuthContextValue` interface:
```typescript
interface AuthContextValue {
  user: User | null;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string, code: string) => Promise<void>;
  logout: () => void;
}
```

Update the `register` function:
```typescript
const register = async (name: string, email: string, password: string, code: string) => {
  const res = await api.register(name, email, password, code);
  persist(res.user, res.token);
};
```

- [ ] **Step 3: Verify frontend builds**

Run: `cd modo-frontend && pnpm build`
Expected: Build succeeds (there will be a TypeScript error in AuthPage.tsx because it still calls `register(name, email, password)` without code — this is expected and will be fixed in Task 6). If the build fails due to the AuthPage error, that's fine — proceed to Task 6.

- [ ] **Step 4: Commit**

```bash
git add modo-frontend/src/app/api.ts modo-frontend/src/app/components/AuthContext.tsx
git commit -m "feat: update frontend API and AuthContext for email verification"
```

---

### Task 6: Update AuthPage register form with verification code UI

**Files:**
- Modify: `modo-frontend/src/app/components/AuthPage.tsx`

- [ ] **Step 1: Add verification code state and send-code handler**

In `AuthPage.tsx`, update the existing lucide-react import on line 3 to add `Send`:
```typescript
import { Mail, Lock, User as UserIcon, Loader2, Sparkles, Send } from "lucide-react";
```

Add state variables after existing state declarations:
```typescript
const [code, setCode] = useState("");
const [codeSent, setCodeSent] = useState(false);
const [countdown, setCountdown] = useState(0);
const [sendingCode, setSendingCode] = useState(false);
```

Add `sendCode` handler function before `submit`:
```typescript
const handleSendCode = async () => {
  setError(null);
  if (!email) {
    setError("请先输入邮箱");
    return;
  }
  if (!EMAIL_RE.test(email)) {
    setError("请输入正确的邮箱格式");
    return;
  }
  setSendingCode(true);
  try {
    await api.sendCode(email);
    setCodeSent(true);
    setCountdown(60);
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  } catch (e: any) {
    setError(e?.message ?? "发送失败");
  } finally {
    setSendingCode(false);
  }
};
```

Add `api` import — update the import line:
```typescript
import { useAuth } from "./AuthContext";
import { api } from "../api";
```

- [ ] **Step 2: Update submit handler**

Replace the `submit` function to include code validation and pass code to register:

```typescript
const submit = async () => {
  setError(null);

  if (!email || !password) {
    setError("请把信息填写完整哦");
    return;
  }

  if (!EMAIL_RE.test(email)) {
    setError("请输入正确的邮箱格式");
    return;
  }

  if (password.length < 6) {
    setError("密码至少需要 6 位");
    return;
  }

  if (mode === "register") {
    if (!name) {
      setError("请把信息填写完整哦");
      return;
    }
    if (!code) {
      setError("请输入验证码");
      return;
    }
  }

  setLoading(true);
  try {
    if (mode === "login") await login(email, password);
    else await register(name, email, password, code);
    navigate("/today", { replace: true });
  } catch (e: any) {
    setError(e?.message ?? "出错了，请稍后再试");
  } finally {
    setLoading(false);
  }
};
```

- [ ] **Step 3: Update the form JSX**

In the `<div className="relative space-y-3">` section, restructure the register form fields:

Replace the entire `<div className="relative space-y-3">` block content with:

```tsx
<div className="relative space-y-3">
  <AnimatePresence mode="popLayout">
    {mode === "register" && (
      <motion.div
        key="name"
        initial={{ opacity: 0, height: 0 }}
        animate={{ opacity: 1, height: "auto" }}
        exit={{ opacity: 0, height: 0 }}
        transition={{ duration: 0.25 }}
      >
        <InputField
          icon={<UserIcon className="h-4 w-4" />}
          placeholder="昵称"
          value={name}
          onChange={setName}
        />
      </motion.div>
    )}
  </AnimatePresence>

  <InputField
    icon={<Mail className="h-4 w-4" />}
    placeholder="邮箱"
    type="email"
    value={email}
    onChange={setEmail}
  />

  <AnimatePresence mode="popLayout">
    {mode === "register" && (
      <motion.div
        key="code"
        initial={{ opacity: 0, height: 0 }}
        animate={{ opacity: 1, height: "auto" }}
        exit={{ opacity: 0, height: 0 }}
        transition={{ duration: 0.25 }}
      >
        <div className="flex items-center gap-2">
          <div className="group flex flex-1 items-center gap-2 rounded-2xl border border-orange-100 bg-white/70 px-4 py-3 transition focus-within:border-orange-300 focus-within:bg-white focus-within:shadow-md focus-within:shadow-orange-200/40">
            <Send className="h-4 w-4 text-orange-400" />
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="验证码"
              maxLength={6}
              className="flex-1 bg-transparent text-sm text-stone-700 outline-none placeholder:text-stone-400"
            />
          </div>
          <button
            type="button"
            disabled={countdown > 0 || sendingCode}
            onClick={handleSendCode}
            className="shrink-0 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-3 text-xs text-white shadow-md shadow-orange-200/50 transition disabled:opacity-50 disabled:shadow-none"
          >
            {sendingCode ? "发送中..." : countdown > 0 ? `${countdown}s` : "发送验证码"}
          </button>
        </div>
      </motion.div>
    )}
  </AnimatePresence>

  <InputField
    icon={<Lock className="h-4 w-4" />}
    placeholder="密码"
    type="password"
    value={password}
    onChange={setPassword}
    onEnter={submit}
  />

  <AnimatePresence>
    {error && (
      <motion.div
        initial={{ opacity: 0, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0 }}
        className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-500"
      >
        {error}
      </motion.div>
    )}
  </AnimatePresence>

  <motion.button
    whileHover={{ scale: 1.02 }}
    whileTap={{ scale: 0.98 }}
    disabled={loading}
    onClick={submit}
    className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-orange-500 via-orange-500 to-amber-500 px-4 py-3 text-sm text-white shadow-lg shadow-orange-300/50 transition disabled:opacity-60"
  >
    {loading && <Loader2 className="h-4 w-4 animate-spin" />}
    {mode === "login" ? "登 录" : "创建账户"}
  </motion.button>

  <p className="pt-2 text-center text-xs text-stone-400">
    登录即代表你愿意每天都对自己温柔一点 🍊
  </p>
</div>
```

Key changes from the original:
- Name field moved to top of register form
- Email field is always visible (both login and register)
- Verification code row with inline "发送验证码" button only shows in register mode
- Code input filters to digits only, max 6 chars
- Password field at the bottom

- [ ] **Step 4: Verify frontend builds**

Run: `cd modo-frontend && pnpm build`
Expected: Build succeeds with no TypeScript errors.

- [ ] **Step 5: Commit**

```bash
git add modo-frontend/src/app/components/AuthPage.tsx
git commit -m "feat: add verification code UI to register form"
```

---

### Task 7: Add SMTP environment variables documentation

**Files:**
- Modify: existing `.env.example` or README if present, otherwise add a comment in `mailer.ts`

- [ ] **Step 1: Check if .env.example exists, create if not**

If `.env.example` doesn't exist in `modo-server/`, create it:

```
# JWT
JWT_SECRET=your-secret-key

# Database
DATABASE_PATH=./data/modo.sqlite

# SMTP (required for email verification)
SMTP_HOST=smtp.example.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=your@email.com
SMTP_PASS=your-password
SMTP_FROM="Modo <noreply@example.com>"
```

If it already exists, add the SMTP section.

- [ ] **Step 2: Commit**

```bash
git add modo-server/.env.example
git commit -m "docs: add SMTP environment variables to .env.example"
```

---

### Task 8: End-to-end manual test

**Files:** None (testing only)

- [ ] **Step 1: Configure SMTP in `.env`**

Set real SMTP credentials in `modo-server/.env`:
```
SMTP_HOST=smtp.your-provider.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=your@email.com
SMTP_PASS=your-password
SMTP_FROM="Modo <your@email.com>"
```

- [ ] **Step 2: Start backend**

Run: `cd modo-server && pnpm dev`

- [ ] **Step 3: Start frontend dev server**

Run: `cd modo-frontend && pnpm dev`

- [ ] **Step 4: Test send-code**

1. Open the app in browser
2. Switch to register mode
3. Enter an email, click "发送验证码"
4. Expected: button shows 60s countdown, check email inbox for 6-digit code

- [ ] **Step 5: Test register with code**

1. Enter the received code, a name, and password
2. Click "创建账户"
3. Expected: account created, auto-redirected to /today

- [ ] **Step 6: Test error cases**

1. Try sending code to same email within 60s → should get "请稍后再试"
2. Try registering with wrong code → should get "验证码错误"
3. Try sending code to already-registered email → should get "该邮箱已注册"
4. Try registering without code → should get "请输入验证码"
