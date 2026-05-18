import { type Request, type Response, type NextFunction } from "express";
import jwt from "jsonwebtoken";
import type { AuthPayload } from "../types/index.js";
import { logger } from "../config/logger.js";

const secret = process.env.JWT_SECRET;

export function authMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!secret) {
    res.status(500).json({ error: "服务配置错误" });
    return;
  }

  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    res.status(401).json({ error: "未登录" });
    return;
  }

  try {
    const token = header.slice(7);
    const payload = jwt.verify(token, secret) as AuthPayload;
    (req as Request & { userId: string }).userId = payload.userId;
    next();
  } catch (err) {
    logger.warn("JWT verification failed: %s", (err as Error).message);
    res.status(401).json({ error: "登录已过期" });
  }
}
