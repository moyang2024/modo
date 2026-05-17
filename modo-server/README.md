# Modo Server

打工人の待办 — 后端服务，基于 Express 5 + better-sqlite3 (WAL) 构建的高性能 API 服务。

## 技术栈

- **Express 5** HTTP 框架
- **better-sqlite3** 原生 C++ SQLite 绑定（WAL 模式）
- **TypeScript** 类型安全
- **JWT** 无状态鉴权
- **Helmet** 安全头 + **compression** Gzip + **express-rate-limit** 限流

## 性能

| 指标 | 预估值 |
|------|--------|
| 并发用户 | 1000+ |
| 读 QPS | 5000+ |
| 写 QPS | 500+ |
| 数据库容量 | 建议 < 10GB |

## API 接口

### 鉴权

| 方法 | 路径 | 鉴权 | 说明 |
|------|------|------|------|
| POST | `/api/auth/register` | 否 | 注册。Body: `{ name, email, password }`（密码 >= 6位） |
| POST | `/api/auth/login` | 否 | 登录。Body: `{ email, password }` |

返回: `{ token: "jwt...", user: { id, name, email, avatar? } }`

### 待办（需 Bearer Token）

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/todos` | 查询待办，按日期分组返回。参数: `?date=` / `?from=&to=` / 无参返回全部 |
| POST | `/api/todos` | 创建。Body: `{ text, priority: "low"|"mid"|"high", date }` |
| PUT | `/api/todos/:id` | 更新。Body: `{ text?, done?, priority? }` 部分更新 |
| DELETE | `/api/todos/:id` | 删除 |

### 其他

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/health` | 健康检查，返回 `{ status: "ok", uptime }` |

## 环境变量

| 变量 | 必填 | 默认值 | 说明 |
|------|------|--------|------|
| `JWT_SECRET` | **是** | — | JWT 签名密钥，未设置服务拒绝启动 |
| `PORT` | 否 | `3000` | 监听端口 |
| `DATABASE_PATH` | 否 | `./data/modo.sqlite` | SQLite 数据库文件路径 |
| `NODE_ENV` | 否 | — | 生产环境设为 `production` |

## 快速开始

```bash
# 安装依赖（需要 C++ 编译工具链: make, g++, python3）
pnpm install

# 开发模式（热重载）
pnpm dev

# 构建
pnpm build

# 生产启动
pnpm start
```

## 数据库

SQLite WAL 模式，关键优化参数：

- `journal_mode = WAL` — 读写并发
- `synchronous = NORMAL` — 平衡性能和安全
- `cache_size = -64000` — 64MB 缓存
- `busy_timeout = 5000` — 写冲突等待 5 秒
- `mmap_size = 268435456` — 256MB 内存映射

## 目录结构

```
src/
  index.ts                  # Express 入口，中间件配置
  config/
    database.ts             # 数据库连接，Schema，查询辅助函数
  middleware/
    auth.ts                 # JWT 鉴权中间件
  routes/
    auth.ts                 # 注册/登录接口
    todos.ts                # 待办 CRUD 接口
  types/
    index.ts                # TypeScript 类型定义
ecosystem.config.cjs        # PM2 配置
DEPLOY.md                   # 完整部署指南
```

## 部署

详见 [DEPLOY.md](./DEPLOY.md)，或使用项目根目录的一键部署脚本 `deploy-ubuntu.sh`。

## 限流策略

| 端点 | 限制 |
|------|------|
| 全部 API | 200 次/分钟 |
| 登录/注册 | 20 次/15 分钟 |
