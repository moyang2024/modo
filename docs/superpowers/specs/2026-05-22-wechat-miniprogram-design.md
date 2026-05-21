# 微信小程序版设计文档

**日期**: 2026-05-22
**状态**: Draft
**范围**: MVP — 最小可用版

## 概述

为 modo（橘子の待办）开发微信小程序版本。功能范围：微信授权登录、待办 CRUD、今日视图、日历视图（含农历）。后端复用现有 Express API，新增微信登录和账号绑定接口。

## 技术选型

| 层 | 技术 |
|---|---|
| 框架 | Taro 4 (React) |
| 语言 | TypeScript |
| UI | 手写组件，复刻 Web 版暖色 + 毛玻璃风格 |
| 后端 | 复用现有 modo-server (Express 5 + SQLite) |
| 认证 | 微信授权登录 (openid) + JWT |
| 构建 | Taro CLI + 微信开发者工具 |

## 项目结构

```
modo-miniprogram/
├── package.json
├── project.config.json          # 微信开发者工具配置
├── babel.config.js
├── config/
│   ├── dev.js                   # 开发环境配置
│   ├── prod.js                  # 生产环境配置
│   └── index.js                 # Taro 构建配置
└── src/
    ├── app.config.ts            # 页面路由、tabBar、window 配置
    ├── app.ts                   # 入口，初始化认证检查
    ├── app.scss                 # 全局样式（暖色主题变量）
    ├── components/
    │   ├── TodoItem/            # 单条待办组件
    │   ├── StatCard/            # 统计卡片
    │   ├── CalendarGrid/        # 日历网格 + 农历
    │   └── GlassCard/           # 毛玻璃容器组件
    ├── pages/
    │   ├── index/               # 今日视图（首页 tab）
    │   ├── calendar/            # 日历视图（第二个 tab）
    │   └── login/               # 登录页（微信授权）
    ├── services/
    │   ├── request.ts           # Taro.request 封装，JWT 自动注入
    │   └── api.ts               # 所有 API 调用（auth/todos）
    ├── store/
    │   └── auth.ts              # 认证状态管理 + token 持久化
    └── utils/
        ├── lunar.ts             # 农历计算
        └── date.ts              # 日期格式化工具
```

## 页面路由与导航

**tabBar 配置**（底部两个 tab）：

| tab | 页面 | 图标 |
|---|---|---|
| 今日 | pages/index/index | 待办图标 |
| 日历 | pages/calendar/index | 日历图标 |

**导航流程**：
1. 启动 → `app.ts` 检查本地 token
2. token 有效 → 进入首页
3. token 无效/过期 → 跳转登录页 → 微信授权登录 → 返回首页

## 认证设计

### 微信登录流程

1. 小程序调用 `Taro.login()` 获取临时 `code`
2. 将 `code` 发送到 `POST /api/auth/wechat-login`
3. 后端用 `code` + `appid` + `appsecret` 调用微信 `jscode2session` 接口，换取 `openid`
4. 后端查找 `users` 表中匹配的 `openid`：
   - 有 → 直接返回 JWT（已绑定用户）
   - 没有 → 创建新用户（name="微信用户"，无邮箱/密码），返回 JWT
5. 小程序收到 JWT，存入 `Taro.setStorageSync('modo_token', token)`

### Web 账号绑定

小程序用户可在设置中绑定已有 Web 账号，绑定后两端共享数据：

1. 用户输入邮箱 + 密码
2. 调用 `POST /api/auth/bind-email`
3. 后端验证邮箱密码后：
   - 将 openid 写入该邮箱对应的用户记录
   - 将小程序创建的待办数据迁移到目标用户下
   - 返回新 JWT
4. 绑定成功，Web 和小程序共享同一份数据

## 后端改动

### 新增环境变量

- `WECHAT_APPID` — 小程序 AppID
- `WECHAT_APPSECRET` — 小程序 AppSecret

### 数据库变更

`users` 表新增字段：

```sql
ALTER TABLE users ADD COLUMN openid TEXT;
CREATE UNIQUE INDEX idx_users_openid ON users(openid) WHERE openid IS NOT NULL;
```

### 新增 API 端点

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/auth/wechat-login` | 微信登录：接收 code → 换 openid → 查/创用户 → 返回 JWT |
| POST | `/api/auth/bind-email` | 绑定 Web 账号：验证邮箱密码 → 关联 openid → 迁移数据 → 返回新 JWT |

## API 层

### request.ts

基于 `Taro.request` 封装：
- 自动从 `Taro.getStorageSync('modo_token')` 读取 JWT，注入 `Authorization: Bearer` 头
- 401 响应 → 清除本地 token → 跳转登录页
- 统一错误处理：网络错误、服务端错误通过 `Taro.showToast` 提示
- 基础 URL 从 `Taro.getEnv()` 区分环境
- 10 秒请求超时

### api.ts

复用 Web 版接口定义，移植类型（User, Todo 等）：
- `wechatLogin(code)`
- `bindEmail(email, password)`
- `getTodos(date)` / `createTodo(data)` / `updateTodo(id, data)` / `deleteTodo(id)`

## UI 设计

### 主题色系

与 Web 版一致：
- 背景：暖橙渐变 `#FFF5EB` → `#FFE8D6`
- 主色：`#FF8C42`
- 卡片：`rgba(255,255,255,0.4)` 毛玻璃（`backdrop-filter: blur()`）
- 文字：`#3D2C2C` 深棕

### 页面布局

**今日视图**：
- 顶部问候语 + 日期
- 3 个 StatCard（剩余/已完成/紧急），毛玻璃背景
- 待办列表（TodoItem 组件）
- 底部浮动 "+" 按钮 → 弹出新增待办弹窗
- 空状态：温馨插画 + 提示文字

**日历视图**：
- 月历网格：公历 + 农历显示
- 点击日期展示当日待办列表
- 左右滑动切换月份

**登录页**：
- 橘子品牌 logo + 应用名
- 微信一键登录按钮（调用 `Taro.login()`）

### 组件

**TodoItem**：三色优先级标识、圆形勾选框、已完成删除线、左滑删除
**GlassCard**：毛玻璃容器（blur + 半透明白 + 圆角 + 阴影）
**StatCard**：统计数字 + 标签，毛玻璃背景
**CalendarGrid**：月历网格 + 农历 + 待办圆点指示

### 新增待办弹窗

底部半屏弹窗：文本输入框 + 三个优先级按钮 + 确认按钮。默认日期为今天。

## 数据流与错误处理

### 数据刷新

- 每个页面通过 `Taro.useDidShow` 在页面显示时拉取最新数据
- 今日视图：进入时调 `getTodos(today)`
- 日历视图：进入时调 `getTodos(month)`，点击日期从缓存过滤展示

### 乐观更新

与 Web 版一致：
- 勾选/取消：先更新 UI，API 失败回滚 + toast 提示
- 新增：先插入本地列表（临时 ID），成功后替换为真实 ID
- 删除：先移除，失败则恢复
- 编辑：先更新本地文本，失败恢复原文

### 错误处理

- 网络异常 → `Taro.showToast({ title: '网络不给力~', icon: 'none' })`
- 服务端错误 → 显示后端错误信息
- 请求超时 → 10 秒超时 + toast 提示
- 重复提交 → 按钮点击后立即 disabled

### 本地缓存

- `Taro.setStorageSync('modo_todos', data)` 缓存最近待办数据
- 离线/弱网优先展示缓存，网络恢复后静默刷新

## 开发与部署

### 开发环境

- `pnpm dev:weapp` 启动 Taro 编译，产出 `dist/`
- 微信开发者工具指向 `dist/`，实时预览调试
- 开发阶段后端地址 `http://localhost:3000`（开发者工具勾选"不校验合法域名"）

### 构建

- `pnpm build:weapp` → 生成生产代码到 `dist/`
- 上传代码到微信后台 → 提交审核 → 发布

### 后端部署调整

- 新增环境变量 `WECHAT_APPID`、`WECHAT_APPSECRET`
- 数据库 migration：`users` 表新增 `openid` 列
- 微信后台配置 request 合法域名

## MVP 不包含

以下功能留待后续迭代：
- 统计图表（StatsView）
- 通知提醒（微信订阅消息）
- 设置页（含 Web 账号绑定入口，MVP 阶段绑定接口预留但不做 UI）
- 小程序更新检查
