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
- **密钥轮换注意**: 此密钥与 SMTP 密钥均派生自 JWT_SECRET。若 JWT_SECRET 轮换，两套密文同时失效。生产环境中 JWT_SECRET 不应随意变更。

### 输入约束

- `text` 最大长度 2000 字符（加密后密文约 1.4x + 80 字节固定开销，完全在 SQLite TEXT 范围内）
- POST/PUT 路由中 `!text` 校验已拒绝空字符串，保持现有行为不变

### 代码改动

#### 1. `secrets.ts` — 新增加密/解密函数

使用独立的密钥派生前缀 `"modo-todo-enc:"`，不复用现有的 `deriveKey`（其前缀为 `"modo-secret-key:"`）。新增两个独立函数：

- `encryptTodoText(plaintext: string): string` — 加密明文，返回 `ENC:...` 格式
- `decryptTodoText(ciphertext: string): string` — 解密密文；非 `ENC:` 前缀的直接返回（兼容明文数据）

#### 2. `todos.ts` — 解密集中在 `rowToTodo`

解密逻辑统一放在 `todos.ts` 中现有的 `rowToTodo()` 辅助函数里。该函数被所有路由共享进行行转换，在其中对 `row.text` 调用 `decryptTodoText()` 即可覆盖所有读取路径。

#### 3. `todos.ts` 路由 — 写入前加密

- `POST /api/todos`: `text` 经 `encryptTodoText()` 加密后入库
- `PUT /api/todos/:id`: `text` 经 `encryptTodoText()` 加密后更新

#### 4. 前端 — 无改动

加解密完全在服务端完成，前端收发的仍然是明文 JSON。

### 数据迁移

服务启动时自动迁移，在监听端口之前执行：

1. 分批查询 `todos` 表中 `text` 不以 `ENC:` 开头的记录（每批 500 条，避免内存问题）
2. 在单次事务中逐条加密 `text` 并 UPDATE
3. 记录迁移数量到日志
4. 单进程保证：应用以 PM2 单实例运行（ecosystem.config.cjs），不存在多进程并发迁移风险

`decryptTodoText` 的 passthrough 行为保证迁移期间的渐进兼容。

### 传输安全

已由 HTTPS 覆盖（部署脚本支持 Let's Encrypt）。开发环境走 localhost 代理。无需额外改动。

### 错误处理

- 解密失败（密钥错误/数据损坏）: 返回 500，日志记录异常，不暴露原始密文
- 迁移失败: 记录失败行 ID，跳过继续，不阻塞启动
