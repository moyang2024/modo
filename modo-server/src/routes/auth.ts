import { Router, type Request, type Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { randomUUID } from "crypto";
import { run, get, transaction } from "../config/database.js";
import { sendVerificationCode, isMailerConfigured } from "../config/mailer.js";
import { logger } from "../config/logger.js";
import { authMiddleware } from "../middleware/auth.js";
import type { AuthPayload } from "../types/index.js";

const router = Router();
const secret = process.env.JWT_SECRET;

if (!secret) {
  logger.error("FATAL: JWT_SECRET is not set. Refusing to start.");
  process.exit(1);
}

interface RegisterBody {
  name: string;
  email: string;
  password: string;
  code: string;
}

interface LoginBody {
  email: string;
  password: string;
}

interface EmailVerification {
  id: string;
  email: string;
  code: string;
  expires_at: string;
  used: number;
  attempts: number;
  created_at: string;
}

router.post("/send-code", async (req: Request<object, object, { email: string; type?: string }>, res: Response) => {
  const { email, type = "register" } = req.body;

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
  if (type === "reset") {
    if (!existing) {
      res.status(404).json({ error: "该邮箱未注册" });
      return;
    }
  } else {
    if (existing) {
      res.status(400).json({ error: "该邮箱已注册" });
      return;
    }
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

  try {
    await sendVerificationCode(email, code);
  } catch (err) {
    logger.error("Failed to send verification email:", err);
    res.status(500).json({ error: "发送失败，请稍后重试" });
    return;
  }

  run("INSERT INTO email_verifications (id, email, code, expires_at) VALUES (?, ?, ?, datetime('now', '+15 minutes'))", [id, email, code]);

  res.json({ message: "验证码已发送" });
});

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

  const result = transaction<{ success: boolean; error?: string; status?: number; token?: string; user?: unknown }>(() => {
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

    const existing = get<{ id: string }>("SELECT id FROM users WHERE email = ?", [email]);
    if (existing) {
      return { success: false, error: "该邮箱已注册", status: 409 };
    }

    run("UPDATE email_verifications SET used = 1 WHERE id = ?", [verification.id]);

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

  logger.info("New user registered: %s", email);
  res.status(201).json({ token: result.token, user: result.user });
});

router.post("/reset-password", (req: Request<object, object, { email: string; code: string; newPassword: string }>, res: Response) => {
  const { email, code, newPassword } = req.body;

  if (!email || !code || !newPassword) {
    res.status(400).json({ error: "请填写所有字段" });
    return;
  }

  if (newPassword.length < 6) {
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

    const passwordHash = bcrypt.hashSync(newPassword, 10);
    run("UPDATE users SET password_hash = ? WHERE email = ?", [passwordHash, email]);

    return { success: true };
  });

  if (!result.success) {
    res.status(result.status!).json({ error: result.error });
    return;
  }

  logger.info("Password reset for: %s", email);
  res.json({ message: "密码已重置" });
});

router.post("/login", (req: Request<object, object, LoginBody>, res: Response) => {
  const { email, password } = req.body;

  if (!email || !password) {
    res.status(400).json({ error: "请填写所有字段" });
    return;
  }

  const row = get<{ id: string; name: string; email: string; avatar: string | null; password_hash: string }>(
    "SELECT id, name, email, avatar, password_hash FROM users WHERE email = ?",
    [email]
  );

  if (!row || !bcrypt.compareSync(password, row.password_hash)) {
    logger.warn("Login failed for email: %s", email);
    res.status(401).json({ error: "邮箱或密码错误" });
    return;
  }

  const token = jwt.sign({ userId: row.id } satisfies AuthPayload, secret, { expiresIn: "7d" });

  res.json({
    token,
    user: { id: row.id, name: row.name, email: row.email, avatar: row.avatar },
  });
});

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

// --- Bind Email (link WeChat user to Web account) ---

interface BindEmailBody {
  email: string;
  password: string;
}

router.post("/bind-email", authMiddleware, (req: Request<object, object, BindEmailBody>, res: Response) => {
  const { email, password } = req.body;
  const userId = (req as Request & { userId: string }).userId;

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

export default router;
