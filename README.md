# Modo — 打工人の待办

一款暖色调的个人待办管理应用，帮助记录每一天的努力。

![](https://img.shields.io/badge/Node.js-%3E%3D18-green) ![](https://img.shields.io/badge/React-18-blue) ![](https://img.shields.io/badge/TypeScript-5.7-blue) ![](https://img.shields.io/badge/License-MIT-yellow)

## 项目结构

```
modo/
  modo-frontend/    # React + Vite + Tailwind 前端
  modo-server/      # Express 5 + SQLite 后端
  deploy-ubuntu.sh  # Ubuntu 一键部署脚本
```

## 功能一览

- **今日视图** — 专注当天的待办，统计卡片实时更新
- **日历视图** — 月历导航，按日期查看和管理待办
- **统计面板** — 完成率走势、周报、优先级分布图表
- **三级优先级** — 悠闲 / 常规 / 紧急，颜色区分
- **JWT 鉴权** — 注册/登录，Token 自动续期
- **多端适配** — 响应式布局，手机/平板/桌面均可使用

## 技术架构

```
浏览器 ──→ Nginx (:80/:443) ──→ Node.js (:3000)
                                     │
                          ┌──────────┤
                          │          │
                     前端静态文件   API 路由
                     (7天缓存)    (Gzip + 限流)
                                      │
                               SQLite (WAL)
                            better-sqlite3
```

| 层 | 技术 | 说明 |
|----|------|------|
| 前端 | React 18 + Vite + Tailwind + shadcn/ui | SPA，暖色调毛玻璃风格 |
| 后端 | Express 5 + TypeScript | API 服务 + 静态文件托管 |
| 数据库 | SQLite (better-sqlite3, WAL 模式) | 零配置，单文件，支持 1000+ 并发 |
| 安全 | Helmet + Rate Limit + JWT | 安全头、接口限流、Token 鉴权 |
| 部署 | Nginx + PM2 | 反向代理、进程管理、自动重启 |

## 快速开始

### 本地开发

```bash
# 克隆项目
git clone <your-repo-url> && cd modo

# 安装后端依赖
cd modo-server && pnpm install

# 安装前端依赖
cd ../modo-frontend && pnpm install

# 启动后端开发服务（热重载）
cd ../modo-server && pnpm dev
```

后端同时托管前端页面（开发时需先构建前端并复制到 `modo-server/public/`）。

### 生产部署（Ubuntu）

```bash
# 一键部署
sudo bash deploy-ubuntu.sh
```

脚本会自动完成：安装依赖 → 构建前后端 → 配置 Nginx → 启动 PM2 → 设置 HTTPS（可选）。

详见 [modo-server/DEPLOY.md](modo-server/DEPLOY.md)。

## 子项目

| 目录 | 说明 | 详情 |
|------|------|------|
| [modo-frontend/](modo-frontend/) | React 前端 | [README](modo-frontend/README.md) |
| [modo-server/](modo-server/) | Express 后端 | [README](modo-server/README.md) · [部署指南](modo-server/DEPLOY.md) |

## API 概览

| 方法 | 路径 | 鉴权 | 说明 |
|------|------|------|------|
| POST | `/api/auth/register` | 否 | 注册 |
| POST | `/api/auth/login` | 否 | 登录 |
| GET | `/api/todos` | 是 | 查询待办 |
| POST | `/api/todos` | 是 | 创建待办 |
| PUT | `/api/todos/:id` | 是 | 更新待办 |
| DELETE | `/api/todos/:id` | 是 | 删除待办 |
| GET | `/api/health` | 否 | 健康检查 |

## 环境变量

| 变量 | 必填 | 说明 |
|------|------|------|
| `JWT_SECRET` | **是** | JWT 签名密钥（未设置服务拒绝启动） |
| `PORT` | 否 | 端口，默认 `3000` |
| `DATABASE_PATH` | 否 | 数据库路径，默认 `./data/modo.sqlite` |

## License

MIT
