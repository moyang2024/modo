import { Router, type Request, type Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { randomUUID } from "crypto";
import { run, get } from "../config/database.js";
import type { AuthPayload } from "../types/index.js";

const router = Router();
const secret = process.env.JWT_SECRET;

if (!secret) {
  console.error("FATAL: JWT_SECRET is not set. Refusing to start.");
  process.exit(1);
}

interface RegisterBody {
  name: string;
  email: string;
  password: string;
}

interface LoginBody {
  email: string;
  password: string;
}

router.post("/register", (req: Request<object, object, RegisterBody>, res: Response) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    res.status(400).json({ error: "请填写所有字段" });
    return;
  }

  if (password.length < 6) {
    res.status(400).json({ error: "密码至少6位" });
    return;
  }

  const existing = get<{ id: string }>("SELECT id FROM users WHERE email = ?", [email]);
  if (existing) {
    res.status(409).json({ error: "该邮箱已注册" });
    return;
  }

  const id = randomUUID();
  const passwordHash = bcrypt.hashSync(password, 10);

  run("INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)", [id, name, email, passwordHash]);

  const token = jwt.sign({ userId: id } satisfies AuthPayload, secret, { expiresIn: "7d" });
  const user = get("SELECT id, name, email, avatar FROM users WHERE id = ?", [id]);

  res.status(201).json({ token, user });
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
    res.status(401).json({ error: "邮箱或密码错误" });
    return;
  }

  const token = jwt.sign({ userId: row.id } satisfies AuthPayload, secret, { expiresIn: "7d" });

  res.json({
    token,
    user: { id: row.id, name: row.name, email: row.email, avatar: row.avatar },
  });
});

export default router;
