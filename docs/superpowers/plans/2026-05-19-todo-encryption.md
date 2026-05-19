# 待办文本加密 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 对 todos.text 字段做 AES-256-GCM 透明加密，防止 SQLite 文件泄露后待办内容暴露。

**Architecture:** 复用 secrets.ts 中已有的 AES-256-GCM 模式，新增独立的加密/解密函数（使用不同密钥前缀）。解密集中在 `rowToTodo()` 中，加密在写入前调用。启动时自动迁移明文数据。

**Tech Stack:** Node.js crypto (内置), better-sqlite3

**Spec:** `docs/superpowers/specs/2026-05-19-todo-encryption-design.md`

---

### Task 1: 新增加密/解密函数

**Files:**
- Modify: `modo-server/src/config/secrets.ts`

- [ ] **Step 1: 添加 todo 专用密钥派生和加密/解密函数**

在 `secrets.ts` 末尾（`resolveSecret` 之后）添加：

```ts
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
```

- [ ] **Step 2: 验证编译通过**

Run: `cd modo-server && npx tsc --noEmit`
Expected: 无错误

- [ ] **Step 3: Commit**

```bash
git add modo-server/src/config/secrets.ts
git commit -m "feat: add encryptTodoText/decryptTodoText with isolated key"
```

---

### Task 2: 在 todos 路由中接入加密/解密

**Files:**
- Modify: `modo-server/src/routes/todos.ts`

- [ ] **Step 1: 导入加密函数**

在 `todos.ts` 顶部 import 区（第 1-6 行之间）添加：

```ts
import { encryptTodoText, decryptTodoText } from "../config/secrets.js";
```

- [ ] **Step 2: 在 rowToTodo 中解密 text**

修改 `rowToTodo` 函数（第 15-23 行），将 `row.text` 改为 `decryptTodoText(row.text)`：

```ts
function rowToTodo(row: TodoRow): Todo {
  return {
    id: row.id,
    text: decryptTodoText(row.text),
    done: row.done === 1,
    priority: row.priority,
    date: row.date,
  };
}
```

- [ ] **Step 3: POST 路由加密 text**

修改 POST handler 中 INSERT 语句（第 76-79 行），将 `text` 替换为 `encryptTodoText(text)`：

```ts
  const id = randomUUID();
  run(
    "INSERT INTO todos (id, user_id, text, done, priority, date) VALUES (?, ?, ?, 0, ?, ?)",
    [id, userId, encryptTodoText(text), priority, date]
  );
```

- [ ] **Step 4: PUT 路由加密 text**

修改 PUT handler 中 text 更新行（第 106 行），加密后再入库：

```ts
  if (updates.text !== undefined) { sets.push("text = ?"); values.push(encryptTodoText(updates.text)); }
```

- [ ] **Step 5: 验证编译通过**

Run: `cd modo-server && npx tsc --noEmit`
Expected: 无错误

- [ ] **Step 6: Commit**

```bash
git add modo-server/src/routes/todos.ts
git commit -m "feat: encrypt todo text on write, decrypt on read"
```

---

### Task 3: 启动时自动迁移明文数据

**Files:**
- Modify: `modo-server/src/index.ts`（仅此一个文件）

> 迁移逻辑放在 `index.ts` 中以避免 database.ts → secrets.ts 的循环依赖。两个新 import 加在文件顶部模块级 scope。

- [ ] **Step 1: 添加顶层 import**

在 `index.ts` 文件顶部的 import 区域添加两行：

```ts
import { encryptTodoText } from "./config/secrets.js";
import { getDb } from "./config/database.js";
```

- [ ] **Step 2: 添加 migrateEncryptTodos 函数**

在文件底部（`start()` 函数之后）添加：

```ts
function migrateEncryptTodos(): void {
  const db = getDb();
  const BATCH_SIZE = 500;
  let migrated = 0;

  while (true) {
    const rows = db.prepare(
      "SELECT id, text FROM todos WHERE text NOT LIKE 'ENC:%' LIMIT ?"
    ).all(BATCH_SIZE) as { id: string; text: string }[];

    if (rows.length === 0) break;

    const update = db.prepare("UPDATE todos SET text = ? WHERE id = ?");
    db.transaction(() => {
      for (const row of rows) {
        try {
          update.run(encryptTodoText(row.text), row.id);
        } catch (err) {
          logger.error(`Failed to encrypt todo ${row.id}:`, err);
        }
      }
    })();

    migrated += rows.length;
  }

  if (migrated > 0) {
    logger.info(`Migrated ${migrated} todos to encrypted storage`);
  }
}
```

注意：`encryptTodoText` 不太可能对合法文本失败，但 try/catch 遵循 spec 的"记录失败行 ID，跳过继续"要求。

> **已知边界情况：** 若用户的明文待办恰好以 `ENC:` 开头（极罕见），迁移会跳过该行，`decryptTodoText` 的 passthrough 会原样返回该明文，不会导致错误。

- [ ] **Step 3: 在 start() 中调用迁移**

在 `start()` 函数内，`initDatabase()` 之后、`app.listen` 之前添加一行：

```ts
  initDatabase();
  migrateEncryptTodos();
```

- [ ] **Step 4: 验证编译通过**

Run: `cd modo-server && npx tsc --noEmit`
Expected: 无错误

- [ ] **Step 5: Commit**

```bash
git add modo-server/src/index.ts
git commit -m "feat: auto-migrate plaintext todos to encrypted storage on startup"
```

---

### Task 4: 手动验证

- [ ] **Step 1: 启动服务**

Run: `cd modo-server && JWT_SECRET=test-secret pnpm dev`
Expected: 服务正常启动，日志中如果有明文数据会显示 `Migrated N todos to encrypted storage`

- [ ] **Step 2: 创建待办，检查数据库**

通过前端或 curl 创建一个待办，然后检查 SQLite 文件：

```bash
sqlite3 data/modo.sqlite "SELECT id, text FROM todos LIMIT 5;"
```

Expected: `text` 字段显示 `ENC:...` 格式的密文

- [ ] **Step 3: 验证 GET 返回明文**

通过前端或 curl 获取待办列表，确认 `text` 字段显示正常明文。

- [ ] **Step 4: Commit (如有修复)**
