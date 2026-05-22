# Modo 后端性能优化指南

## 当前架构概览

| 层 | 技术 |
|---|---|
| 运行时 | Node.js + TypeScript (ES2022) |
| 框架 | Express 5 |
| 数据库 | SQLite (better-sqlite3) |
| 进程管理 | PM2 (fork 单实例) |
| 部署 | 单机 Nginx 反代 + Node 直接服务静态文件 |

---

## 已有的优化措施

### SQLite 调优 (`src/config/database.ts`)

| PRAGMA | 值 | 作用 |
|--------|-----|------|
| `journal_mode` | WAL | 写前日志，允许并发读 |
| `synchronous` | NORMAL | 降低写同步频率，WAL 下安全 |
| `cache_size` | -64000 (64MB) | 页缓存 |
| `busy_timeout` | 5000ms | 等待锁释放 |
| `temp_store` | MEMORY | 临时表存内存 |
| `mmap_size` | 256MB | 内存映射 I/O |

### HTTP 层 (`src/index.ts`)

- `compression()` — gzip 压缩响应
- `express.static({ maxAge: "7d", immutable: true })` — 静态资源长缓存
- `express.json({ limit: "1mb" })` — 请求体大小限制
- `express-rate-limit` — 全局 200 次/分钟，认证接口 20 次/15 分钟
- `helmet()` — 安全头
- `trust proxy` — 支持 Nginx 反代
- Keep-Alive 超时调优：`keepAliveTimeout: 65000`, `headersTimeout: 66000`

### 数据库索引

- `idx_todos_user_date ON todos(user_id, date)` — todo 按用户+日期查询
- `idx_ev_email ON email_verifications(email)` — 邮箱验证码查询

---

## 优化建议

### P0 — 高优先级（投入少、收益大）

#### 1. 预编译 SQL 语句缓存

**问题**：当前 `run()` / `get()` / `all()` 每次调用都 `db.prepare(sql)`，better-sqlite3 的 prepared statement 本身是可复用的。

**方案**：在 `database.ts` 中加入语句缓存：

```typescript
const stmtCache = new Map<string, Database.Statement>();

function prepareCached(sql: string): Database.Statement {
  if (!stmtCache.has(sql)) {
    stmtCache.set(sql, db.prepare(sql));
  }
  return stmtCache.get(sql)!;
}

export function run(sql: string, params?: unknown[]): Database.RunResult {
  return prepareCached(sql).run(...(params ?? []));
}

export function get<T>(sql: string, params?: unknown[]): T | undefined {
  return prepareCached(sql).get(...(params ?? [])) as T | undefined;
}

export function all<T>(sql: string, params?: unknown[]): T[] {
  return prepareCached(sql).all(...(params ?? [])) as T[];
}
```

**影响范围**：仅修改 `database.ts`，所有路由自动受益。对高频的 `GET /api/todos` 查询提升最大。

#### 2. API 响应内存缓存

**问题**：`GET /api/changelogs` 返回的数据几乎不变，`GET /api/todos?date=` 在短时间内同用户重复请求时也无需每次查库。

**方案**：轻量内存缓存，无需引入 Redis：

```typescript
// src/config/cache.ts
const cache = new Map<string, { data: unknown; expires: number }>();

export function cacheGet(key: string): unknown | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expires) {
    cache.delete(key);
    return null;
  }
  return entry.data;
}

export function cacheSet(key: string, data: unknown, ttlMs: number): void {
  cache.set(key, { data, expires: Date.now() + ttlMs });
}

export function cacheDel(prefix: string): void {
  for (const key of cache.keys()) {
    if (key.startsWith(prefix)) cache.delete(key);
  }
}
```

应用示例：

| 接口 | 缓存 Key | TTL | 失效时机 |
|------|---------|-----|---------|
| `GET /api/changelogs` | `changelogs` | 5 分钟 | 写入新 changelog 时 |
| `GET /api/todos?date=` | `todos:{userId}:{date}` | 30 秒 | POST/PUT/DELETE 时清除该用户缓存 |

#### 3. PM2 集群模式

**问题**：当前 `ecosystem.config.cjs` 是单核 fork 模式，多核服务器只利用了一个 CPU。

**方案**：

```javascript
// ecosystem.config.cjs
module.exports = {
  apps: [{
    name: "modo",
    script: "dist/index.js",
    instances: "max",      // 或指定数字，如 4
    exec_mode: "cluster",
    max_memory_restart: "512M",
    // ... 其余配置不变
  }],
};
```

**注意事项**：
- SQLite WAL 模式支持多进程并发读，集群模式直接兼容
- 每个进程会有独立的数据库连接，这是正常的
- 如果用了内存缓存（建议 2），各进程缓存独立，一致性通过短 TTL + 写时失效保证

---

### P1 — 中优先级（规模增长时）

#### 4. 路由层拆分 Service 层

**问题**：当前业务逻辑（参数校验、加密解密、数据转换）直接写在路由处理函数中，代码耦合度高。

**方案**：

```
routes/todos.ts    → HTTP 层（参数提取、响应格式化）
services/todoService.ts → 业务逻辑（校验、转换、缓存）
config/database.ts      → 数据访问
```

**好处**：
- 业务逻辑可独立测试
- 未来加缓存/日志只需改 service 层
- 路由层保持薄而清晰

#### 5. 静态资源交给 Nginx

**问题**：Node.js 既处理 API 请求又服务前端静态文件，静态文件请求占用了 Node 的事件循环。

**方案**：在 Nginx 配置中直接处理静态文件：

```nginx
server {
    listen 80;
    root /path/to/modo-server/public;

    # 静态文件由 Nginx 直接服务
    location /assets/ {
        expires 30d;
        add_header Cache-Control "public, immutable";
    }

    # 其他静态文件
    location ~* \.(html|css|js|png|jpg|ico|svg|woff2)$ {
        expires 7d;
    }

    # API 请求转发给 Node
    location /api/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }

    # SPA fallback
    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

**效果**：Node 专注处理 API，静态资源由 Nginx 高效分发。

#### 6. 数据库连接优化

**当前状态**：better-sqlite3 是同步驱动，单连接，对当前规模足够。

**扩展路径**（日活 > 1 万时考虑）：

| 方案 | 适用场景 | 复杂度 |
|------|---------|--------|
| 保持 SQLite + 读写分离 | 读多写少 | 低 |
| 迁移到 PostgreSQL | 并发写频繁 | 中 |
| 引入 D1 / Turso | 边缘部署 / Serverless | 中 |

SQLite 在 WAL 模式下并发读没有问题，瓶颈在并发写（串行化）。对于 Todo 类应用，写频率不高，SQLite 可以支撑到较大规模。

---

### P2 — 低优先级（按需）

#### 7. 健康检查增强

当前 `/api/health` 只返回 uptime，建议增加数据库连通性检测：

```typescript
app.get("/api/health", (_req, res) => {
  try {
    get("SELECT 1");
    res.json({ status: "ok", uptime: process.uptime(), db: "ok" });
  } catch {
    res.status(503).json({ status: "degraded", uptime: process.uptime(), db: "error" });
  }
});
```

#### 8. 日志级别优化

生产环境 morgan 可以改为只记录慢请求：

```typescript
app.use(morgan("short", {
  stream,
  skip: (req, res) => res.statusCode < 400 && res.statusCode !== 200,
}));
```

或者使用 morgan 的 `combined` 格式 + 后处理过滤。

#### 9. bcrypt 异步化

当前 `bcrypt.hashSync()` / `bcrypt.compareSync()` 是同步调用，会阻塞事件循环。改为异步版本：

```typescript
// 登录接口中
const match = await bcrypt.compare(password, row.password_hash);
// 注册接口中
const hash = await bcrypt.hash(password, 10);
```

注意：`register` 路由在 `transaction()` 回调中使用了 `hashSync`，因为 better-sqlite3 的 transaction 是同步的。异步化需要重构 transaction 为手动 `BEGIN/COMMIT`。

#### 10. 请求体严格模式

```typescript
app.use(express.json({ limit: "1mb", strict: true }));
```

`strict: true` 拒绝非对象/数组的 JSON 顶层值（如纯字符串 `"hello"`），减少意外输入。

---

## 性能基准参考

基于类似架构（Express + better-sqlite3 + SQLite WAL）的粗略估算：

| 指标 | 单实例 (fork) | 集群 (4 核) |
|------|-------------|------------|
| 读 QPS | ~3,000-5,000 | ~12,000-20,000 |
| 写 QPS | ~500-1,000 | ~500-1,000 (SQLite 写串行) |
| 并发连接 | ~1,000 | ~4,000 |

> 注：实际数据取决于硬件、查询复杂度和响应大小。建议用 `autocannon` 或 `wrk` 做基准测试。

```bash
# 安装压测工具
npm install -g autocannon

# 压测示例
autocannon -c 100 -d 10 http://localhost:3000/api/changelogs
```

---

## 优化路线图

```
当前阶段（可用）                增长阶段（日活千级）           规模阶段（日活万级）
┌──────────────────┐     ┌──────────────────┐     ┌──────────────────┐
│ ✓ WAL + 缓存调优  │     │ → 预编译语句缓存   │     │ → PostgreSQL 迁移 │
│ ✓ 压缩 + 限流     │     │ → 内存缓存        │     │ → Redis 缓存      │
│ ✓ 静态资源长缓存   │     │ → PM2 集群模式    │     │ → 消息队列         │
│ ✓ 索引优化        │     │ → Nginx 静态托管  │     │ → 读写分离         │
│                  │     │ → Service 层拆分   │     │                  │
└──────────────────┘     └──────────────────┘     └──────────────────┘
```
