import crypto from "crypto";

const ENCRYPTED_PREFIX = "ENC:";

function deriveKey(secret: string): Buffer {
  return crypto.createHash("sha256").update("modo-secret-key:" + secret).digest();
}

export function encrypt(plaintext: string): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is required to encrypt secrets");

  const key = deriveKey(secret);
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);

  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  return ENCRYPTED_PREFIX + [iv, tag, encrypted].map((b) => b.toString("base64url")).join(":");
}

export function decrypt(raw: string): string {
  if (!raw.startsWith(ENCRYPTED_PREFIX)) return raw;

  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is required to decrypt secrets");

  const parts = raw.slice(ENCRYPTED_PREFIX.length).split(":");
  if (parts.length !== 3) throw new Error("Invalid encrypted secret format");

  const [iv, tag, encrypted] = parts.map((p) => Buffer.from(p, "base64url"));
  const key = deriveKey(secret);

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);

  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}

export function resolveSecret(value: string | undefined): string {
  if (!value) return "";
  return value.startsWith(ENCRYPTED_PREFIX) ? decrypt(value) : value;
}

function deriveTodoKey(secret: string): Buffer {
  return crypto.createHash("sha256").update("modo-todo-enc:" + secret).digest();
}

export function encryptTodoText(plaintext: string): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is required for todo encryption");

  const key = deriveTodoKey(secret);
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);

  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  return ENCRYPTED_PREFIX + [iv, tag, encrypted].map((b) => b.toString("base64url")).join(":");
}

export function decryptTodoText(raw: string): string {
  if (!raw.startsWith(ENCRYPTED_PREFIX)) return raw;

  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is required for todo decryption");

  const parts = raw.slice(ENCRYPTED_PREFIX.length).split(":");
  if (parts.length !== 3) throw new Error("Invalid encrypted todo format");

  const [iv, tag, encrypted] = parts.map((p) => Buffer.from(p, "base64url"));
  const key = deriveTodoKey(secret);

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);

  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}
