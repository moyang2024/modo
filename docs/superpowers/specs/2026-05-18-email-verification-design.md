# Email Verification for Registration

## Overview

Add email verification to the registration flow. Users must input a 6-digit verification code sent to their email before they can complete registration. This prevents fake registrations and ensures users own the email address they register with.

## Flow

1. User enters email on the registration form and clicks "Send Code"
2. Backend generates a 6-digit code, stores it in SQLite, sends via Nodemailer SMTP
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

## API Changes

### New: `POST /api/auth/send-code`

Request: `{ email: string }`

Behavior:
- Validate email format
- Check if an unused, unexpired code already exists for this email within the last 60 seconds — if so, reject with "请稍后再试"
- Generate random 6-digit code
- Insert into `email_verifications` with 15-minute expiry
- Send email via Nodemailer SMTP
- Return `{ message: "验证码已发送" }`

Rate limit: reuse existing rate-limit middleware.

### Modified: `POST /api/auth/register`

Request changes: `{ name, email, password, code }` (added `code` field)

Added logic before user creation:
1. Find latest unused, unexpired record in `email_verifications` for this email
2. If not found, return 400 "验证码已过期或不存在"
3. If `attempts >= 5`, mark as used and return 400 "验证码已失效，请重新获取"
4. If code doesn't match, increment `attempts` and return 400 "验证码错误"
5. If code matches, mark as `used = 1` and proceed with existing user creation logic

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

### AuthContext.tsx

- `register(name, email, password)` becomes `register(name, email, password, code)`

### api.ts

- New method: `sendCode(email)` — `POST /api/auth/send-code`
- `register` method adds `code` to request body

## Anti-Abuse

- 60-second cooldown between code sends per email
- 15-minute code expiry
- 5 max verification attempts per code
- Existing rate-limit continues to apply

## Files Modified

| File | Change |
|------|--------|
| `modo-server/src/config/database.ts` | Add `email_verifications` table schema |
| `modo-server/src/routes/auth.ts` | Add send-code route, modify register route |
| `modo-server/src/index.ts` | Wire new route, add SMTP env config |
| `modo-server/package.json` | Add nodemailer dependency |
| `modo-frontend/src/app/api.ts` | Add sendCode, update register |
| `modo-frontend/src/app/components/AuthContext.tsx` | Update register to include code |
| `modo-frontend/src/app/components/AuthPage.tsx` | Add verification code UI to register form |
