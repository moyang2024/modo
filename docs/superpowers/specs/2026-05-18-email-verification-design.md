# Email Verification for Registration

## Overview

Add email verification to the registration flow. Users must input a 6-digit verification code sent to their email before they can complete registration. This prevents fake registrations and ensures users own the email address they register with.

## Flow

1. User enters email on the registration form and clicks "Send Code"
2. Backend generates a 6-digit code, sends via Nodemailer SMTP, then stores in SQLite (insert after successful send)
3. User fills in the code + name + password and submits
4. Backend verifies the code, then creates the user and returns JWT (auto-login)

## Database

New `email_verifications` table:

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
CREATE INDEX idx_ev_email ON email_verifications(email);
```

Periodic cleanup: on every `send-code` call, delete rows where `used = 1 OR expires_at < datetime('now')` for the target email. This prevents unbounded growth without requiring a separate cron job.

## API Changes

### New: `POST /api/auth/send-code`

Request: `{ email: string }`

Behavior:
1. Validate email format
2. Check if email is already registered — if so, return 400 "该邮箱已注册"
3. Cooldown check: query for any row where `email = ? AND created_at > datetime('now', '-60 seconds')`. If found, reject with "请稍后再试"
4. Cleanup: delete expired/used rows for this email
5. Generate random 6-digit code
6. Send email via Nodemailer SMTP first
7. Only after email sends successfully, insert into `email_verifications` with 15-minute expiry
8. If SMTP fails, return 500 "发送失败，请稍后重试" — no row inserted, so user can retry immediately
9. Return `{ message: "验证码已发送" }`

Rate limit: wire `authLimiter` (20 req/15min) to this endpoint in `index.ts`.

### Modified: `POST /api/auth/register`

Request changes: `{ name, email, password, code }` (added `code` field)

Added logic before user creation, wrapped in `database.transaction()`:
1. Find latest unused, unexpired record in `email_verifications` for this email
2. If not found, return 400 "验证码已过期或不存在"
3. If `attempts >= 5`, mark as used and return 400 "验证码已失效，请重新获取"
4. If code doesn't match, increment `attempts` and return 400 "验证码错误"
5. If code matches, mark as `used = 1` and proceed with existing user creation logic

The entire verify + register must run inside `database.transaction()` to prevent race conditions on the `attempts` counter.

## Environment Variables

```
SMTP_HOST=smtp.example.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=your@email.com
SMTP_PASS=your-password
SMTP_FROM="Modo <noreply@example.com>"
```

## Frontend Changes

### AuthPage.tsx

Registration form restructured:
- Email input with "发送验证码" button at the top
- Button shows 60-second countdown after sending ("重新发送 (58s)")
- 6-digit verification code input (numeric only, maxlength 6)
- Name and password fields below
- Submit sends all four fields together
- On page reload, countdown resets but backend cooldown prevents abuse

### AuthContext.tsx

- `register(name, email, password)` becomes `register(name, email, password, code)`

### api.ts

- New method: `sendCode(email)` — `POST /api/auth/send-code`
- `register` method adds `code` to request body

## Anti-Abuse

- 60-second cooldown between code sends per email (any row created in last 60s)
- 15-minute code expiry
- 5 max verification attempts per code
- `authLimiter` (20 req/15min) applied to send-code endpoint
- Existing rate-limit continues to apply on register
- Email existence check prevents sending codes to already-registered emails

## Files Modified

| File | Change |
|------|--------|
| `modo-server/src/config/database.ts` | Add `email_verifications` table schema |
| `modo-server/src/routes/auth.ts` | Add send-code route, modify register route (with transaction) |
| `modo-server/src/index.ts` | Wire send-code route with authLimiter, add SMTP env config |
| `modo-server/package.json` | Add nodemailer dependency |
| `modo-frontend/src/app/api.ts` | Add sendCode, update register |
| `modo-frontend/src/app/components/AuthContext.tsx` | Update register to include code |
| `modo-frontend/src/app/components/AuthPage.tsx` | Add verification code UI to register form |
