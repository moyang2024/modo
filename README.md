# Modo — 橘子の待办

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
- **日历视图** — 月历导航，农历与节假日显示，按日期查看和管理待办
- **统计面板** — 完成率走势、周报、优先级分布图表
- **三级优先级** — 悠闲 / 常规 / 紧急，颜色区分
- **拖拽排序** — 自由拖拽调整待办顺序
- **邮件验证** — 注册时邮箱验证码校验，支持 SMTP 发送
- **密码重置** — 忘记密码时通过邮箱验证码重置
- **更新日志** — 内置 About 对话框，查看版本更新记录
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
| 邮件 | Nodemailer + AES-256-GCM 加密 | 验证码发送，SMTP 密码加密存储 |
| 日志 | Winston + 按天轮转 | 结构化日志，15 天保留 |
| 安全 | Helmet + Rate Limit + JWT | 安全头、接口限流、Token 鉴权 |
| 部署 | Nginx + PM2 | 反向代理、进程管理、零停机重载 |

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
| POST | `/api/auth/register` | 否 | 注册（需邮箱验证码） |
| POST | `/api/auth/login` | 否 | 登录 |
| POST | `/api/auth/send-code` | 否 | 发送邮箱验证码（注册 / 重置密码） |
| POST | `/api/auth/reset-password` | 否 | 通过验证码重置密码 |
| GET | `/api/todos` | 是 | 查询待办 |
| POST | `/api/todos` | 是 | 创建待办 |
| PUT | `/api/todos/:id` | 是 | 更新待办 |
| DELETE | `/api/todos/:id` | 是 | 删除待办 |
| GET | `/api/changelogs` | 否 | 获取更新日志 |
| GET | `/api/health` | 否 | 健康检查 |

## 环境变量

| 变量 | 必填 | 说明 |
|------|------|------|
| `JWT_SECRET` | **是** | JWT 签名密钥（未设置服务拒绝启动） |
| `PORT` | 否 | 端口，默认 `3000` |
| `DATABASE_PATH` | 否 | 数据库路径，默认 `./data/modo.sqlite` |
| `SMTP_HOST` | 否 | SMTP 服务器地址 |
| `SMTP_PORT` | 否 | SMTP 端口，默认 `465` |
| `SMTP_SECURE` | 否 | 使用 TLS，默认 `true` |
| `SMTP_USER` | 否 | SMTP 登录用户名 |
| `SMTP_PASS` | 否 | SMTP 密码（支持明文或 `ENC:<iv>:<tag>:<data>` 加密格式） |
| `SMTP_FROM` | 否 | 发件人显示名称及地址 |

> 未配置 SMTP 时，注册将跳过邮箱验证步骤。

## License

MIT
