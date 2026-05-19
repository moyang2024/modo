# 待办文本加密设计

**日期**: 2026-05-19
**状态**: 已批准

## 背景

Modo 待办应用的 `text` 字段以明文存储在 SQLite 中。若数据库文件泄露（备份外泄、文件系统被访问等），所有用户的待办内容直接暴露。需要对 `text` 字段做透明加密存储。

## 威胁模型

**主要威胁**：SQLite 数据库文件被拷贝或泄露，攻击者可直接读取待办内容。
**不在范围内**：网络传输窃听（已由 HTTPS 覆盖）、服务器管理员窥探（需要 E2E 加密，复杂度过高）。

## 方案

复用 `secrets.ts` 中已有的 AES-256-GCM 模式，对 `todos.text` 做透明字段加密。

### 加密参数

- **算法**: AES-256-GCM（认证加密，防篡改）
- **密钥派生**: `SHA-256("modo-todo-enc:" + JWT_SECRET)` — 独立前缀，与 SMTP 密钥隔离
- **存储格式**: `ENC:<iv>:<tag>:<data>`（base64url 编码）
- **IV**: 每次加密随机生成，确保相同明文产生不同密文

### 代码改动

#### 1. `secrets.ts` — 新增加密/解密函数

- `encryptTodoText(plaintext: string): string` — 加密明文，返回 `ENC:...` 格式
- `decryptTodoText(ciphertext: string): string` — 解密密文；非 `ENC:` 前缀的直接返回（兼容明文数据）

#### 2. `todos.ts` 路由 — 写入加密、读取解密

- `POST /api/todos`: `text` 加密后入库
- `PUT /api/todos/:id`: `text` 加密后更新
- `GET /api/todos`: 返回结果中 `text` 字段解密

#### 3. 前端 — 无改动

加解密完全在服务端完成，前端收发的仍然是明文 JSON。

### 数据迁移

服务启动时自动迁移：

1. 查询 `todos` 表中 `text` 不以 `ENC:` 开头的记录
2. 逐条加密 `text` 并 UPDATE
3. 记录迁移数量到日志
4. 迁移失败时跳过该行并记录错误，不阻塞启动

`decryptTodoText` 的 passthrough 行为保证迁移期间的渐进兼容。

### 传输安全

已由 HTTPS 覆盖（部署脚本支持 Let's Encrypt）。开发环境走 localhost 代理。无需额外改动。

### 错误处理

- 解密失败（密钥错误/数据损坏）: 返回 500，日志记录异常，不暴露原始密文
- 迁移失败: 记录失败行 ID，跳过继续，不阻塞启动
