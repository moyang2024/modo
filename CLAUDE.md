# Modo - 橘子の待办

个人待办/任务管理 Web 应用与小程序，温暖色调、毛玻璃风格 UI。

## 技术栈

- **Web 前端**: React 18 + TypeScript + Vite 6 + Tailwind CSS 4 + shadcn/ui + Framer Motion + Recharts
- **小程序**: Taro 4 + React 18 + TypeScript + Sass + Webpack 5 (目标平台: 微信小程序)
- **后端**: Express 5 + TypeScript + better-sqlite3 (WAL 模式) + JWT
- **数据库**: SQLite (单文件, 零配置)
- **包管理**: pnpm
- **部署**: PM2 + Nginx + Ubuntu 一键脚本

## 目录结构

```
modo/
├── modo-frontend/        # React SPA 前端
│   ├── src/
│   │   ├── main.tsx      # 入口
│   │   ├── app/
│   │   │   ├── App.tsx   # 路由 + 认证门控
│   │   │   ├── api.ts    # API 调用封装 (JWT 自动注入)
│   │   │   └── components/
│   │   │       ├── AuthContext.tsx   # 认证状态管理
│   │   │       ├── AuthPage.tsx      # 登录/注册
│   │   │       ├── TodayView.tsx     # 今日视图
│   │   │       ├── CalendarCard.tsx  # 日历组件
│   │   │       ├── TodoList.tsx      # 核心待办列表
│   │   │       ├── StatsView.tsx     # 统计看板
│   │   │       └── ui/              # shadcn/ui 组件库
│   │   └── styles/       # 样式 (Tailwind v4 + CSS 变量主题)
│   └── vite.config.ts    # Vite 配置 (React, Tailwind, @ 路径别名)
├── modo-server/          # Express API 后端
│   ├── src/
│   │   ├── index.ts      # Express 应用入口 (中间件、路由、静态文件)
│   │   ├── config/
│   │   │   └── database.ts  # SQLite 初始化、Schema、查询辅助
│   │   ├── middleware/
│   │   │   └── auth.ts      # JWT 验证中间件
│   │   ├── routes/
│   │   │   ├── auth.ts      # 注册/登录路由
│   │   │   └── todos.ts     # 待办 CRUD 路由
│   │   └── types/
│   │       └── index.ts     # TypeScript 类型定义
│   ├── ecosystem.config.cjs # PM2 配置
│   └── data/               # SQLite 数据库文件 (gitignored)
├── modo-miniprogram/     # Taro 微信小程序
│   ├── src/
│   │   ├── app.ts        # 入口 (启动时检查 token，未登录跳转 login)
│   │   ├── app.config.ts # 路由、TabBar、窗口配置
│   │   ├── app.scss      # 全局样式
│   │   ├── assets/       # TabBar 图标
│   │   ├── components/
│   │   │   ├── AddTodoSheet/   # 新增待办底部弹窗
│   │   │   ├── CalendarGrid/   # 日历网格
│   │   │   ├── GlassCard/      # 毛玻璃卡片
│   │   │   ├── StatCard/       # 统计卡片
│   │   │   └── TodoItem/       # 待办条目
│   │   ├── pages/
│   │   │   ├── index/     # 今日页 (TabBar 入口)
│   │   │   ├── calendar/  # 日历页 (TabBar 入口)
│   │   │   └── login/     # 登录页
│   │   ├── services/
│   │   │   ├── api.ts     # API 端点定义
│   │   │   └── request.ts # HTTP 请求封装
│   │   ├── store/
│   │   │   └── auth.ts    # 认证状态
│   │   ├── styles/
│   │   │   └── keyframes.scss  # 动画关键帧
│   │   └── utils/
│   │       ├── date.ts    # 日期工具
│   │       └── lunar.ts   # 农历工具 (lunar-javascript)
│   ├── config/
│   │   ├── index.js       # Taro 构建配置 (designWidth=750)
│   │   ├── dev.js         # 开发环境 API_BASE
│   │   └── prod.js        # 生产环境 API_BASE
│   └── project.config.json  # 微信开发者工具配置
├── deploy-ubuntu.sh      # Ubuntu 一键部署脚本
└── README.md
```

## 常用命令

```bash
# 前端开发 (modo-frontend/)
pnpm install
pnpm dev          # Vite 开发服务器
pnpm build        # 构建到 dist/

# 后端开发 (modo-server/)
pnpm install
echo "JWT_SECRET=your-secret" > .env   # 必须设置
pnpm dev          # tsx watch 热重载
pnpm build        # tsc 编译到 dist/

# 小程序开发 (modo-miniprogram/)
pnpm install
pnpm dev:weapp    # Taro 编译，用微信开发者工具打开 dist/
pnpm build:weapp  # 生产构建

# 完整构建 & 部署
# 1. 构建 frontend -> 复制到 modo-server/public/
# 2. 构建 backend -> PM2 启动
```

## 架构要点

- **前后端一体部署**: 后端同时提供 API 和静态前端文件，未匹配路由返回 `index.html` (SPA fallback)
- **小程序共享后端**: 小程序与 Web 前端共用同一套后端 API，JWT 认证机制一致
- **认证流程**: JWT 7 天有效期，前端 localStorage 存储，`api.ts` 自动注入 Authorization header
- **数据库**: better-sqlite3 同步 API + WAL 模式，两个表 (users, todos)，外键 + 索引
- **状态管理**: React Context (AuthContext) + 组件内 useState，无全局状态库
- **乐观更新**: 前端操作先更新 UI，API 失败时回滚
- **安全**: Helmet 安全头、express-rate-limit (API 200/min、Auth 20/15min)、bcryptjs 密码哈希

## 代码规范

- **包管理器必须使用 pnpm**，禁止使用 npm 或 yarn。不要生成 `package-lock.json`
- UI 语言为中文，代码变量/注释使用英文
- 使用 shadcn/ui 组件，不重复造轮子
- 路径别名: `@/` 映射到 `modo-frontend/src/` (Web 前端) 和 `@/*` 映射到 `modo-miniprogram/src/*` (小程序)
- 后端使用 ESM 模块 (`"type": "module"`)
- 环境变量: `JWT_SECRET` (必须)、`PORT` (默认 3000)、`DATABASE_PATH` (默认 ./data/modo.sqlite)

## Git

- 完成一个功能或修复后提交代码
- 分支: master
- 提交信息使用中文或英文均可，保持简洁明确
