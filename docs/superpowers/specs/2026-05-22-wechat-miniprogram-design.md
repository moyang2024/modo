# 微信小程序版设计文档

**日期**: 2026-05-22
**状态**: Draft
**范围**: MVP — 最小可用版

## 概述

为 modo（橘子の待办）开发微信小程序版本。功能范围：微信授权登录、待办 CRUD、今日视图、日历视图（含农历）。后端复用现有 Express API，新增微信登录接口。Web 账号绑定接口预留，UI 留待后续迭代。

## 技术选型

| 层 | 技术 |
|---|---|
| 框架 | Taro 4.x (React)，锁定具体 minor 版本 |
| 语言 | TypeScript |
| UI | 手写组件，复刻 Web 版暖色 + 毛玻璃风格 |
| 后端 | 复用现有 modo-server (Express 5 + SQLite) |
| 认证 | 微信授权登录 (openid) + JWT |
| 构建 | Taro CLI + 微信开发者工具 |
| 农历库 | lunar-javascript（与 Web 版一致） |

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
        ├── lunar.ts             # 农历计算（使用 lunar-javascript）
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
3. 后端用 `code` + `appid` + `appsecret` 调用微信 `jscode2session` 接口，换取 `openid` + `session_key`
4. 后端查找 `users` 表中匹配的 `openid`：
   - 有 → 直接返回 JWT（已注册用户）
   - 没有 → 创建新用户（name="微信用户"，email=null，password_hash=null），返回 JWT
5. 小程序收到 JWT，存入 `Taro.setStorageSync('modo_token', token)`

**session_key 处理**：后端不持久化 `session_key`。MVP 阶段不涉及手机号解密等需要 session_key 的功能，如后续需要再扩展。

**unionid**：MVP 阶段不处理 unionid。当前只有一个小程序，无需跨应用识别用户。

### Web 账号绑定（Post-MVP，接口预留）

绑定功能在 MVP 阶段不做 UI，但后端接口在本次一并实现。

**绑定流程**：
1. 用户在小程序中输入 Web 版邮箱 + 密码
2. 调用 `POST /api/auth/bind-email`
3. 后端在数据库事务中执行：
   - 验证邮箱密码（bcryptjs compare）
   - 检查目标用户是否已绑定其他 openid（返回错误"该账号已绑定其他微信"）
   - 检查当前用户是否已绑定邮箱（返回错误"已绑定账号"）
   - 将小程序用户的待办迁移到目标用户下（`UPDATE todos SET user_id = ? WHERE user_id = ?`）
   - 将 openid 写入目标用户记录
   - 删除小程序创建的临时用户记录
   - 返回新 JWT（指向目标用户）
4. 绑定成功，Web 和小程序共享同一份数据

**错误场景**：
- 邮箱或密码错误 → 401 "邮箱或密码错误"
- 目标用户已有 openid → 409 "该账号已绑定其他微信"
- 当前用户已有 email → 409 "已绑定 Web 账号"
- 重复提交 → 幂等处理，已绑定状态返回当前 JWT

## 后端改动

### 新增环境变量

- `WECHAT_APPID` — 小程序 AppID
- `WECHAT_APPSECRET` — 小程序 AppSecret

### 数据库变更

SQLite 不支持 `ALTER COLUMN`，需要通过表重建迁移。在 `database.ts` 的 migration 逻辑中执行：

```sql
-- Step 1: 创建新 users 表（email 和 password_hash 改为可空）
CREATE TABLE users_new (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE,
  password_hash TEXT,
  avatar TEXT,
  openid TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Step 2: 复制数据
INSERT INTO users_new (id, name, email, password_hash, avatar, openid, created_at)
SELECT id, name, email, password_hash, avatar, NULL, created_at FROM users;

-- Step 3: 替换旧表
DROP TABLE users;
ALTER TABLE users_new RENAME TO users;

-- Step 4: 重建索引
CREATE UNIQUE INDEX idx_users_openid ON users(openid) WHERE openid IS NOT NULL;
```

迁移在服务启动时执行，通过 try/catch 保证幂等性（表已存在则跳过）。

### 新增 API 端点

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/auth/wechat-login` | 微信登录：接收 code → 换 openid → 查/创用户 → 返回 JWT |
| POST | `/api/auth/bind-email` | 绑定 Web 账号（Post-MVP UI）：事务内验证 + 迁移 + 关联 |

### 速率限制

在 `index.ts` 中为新端点注册速率限制器：

```typescript
app.post('/api/auth/wechat-login', rateLimit({ windowMs: 60000, max: 30 }), wechatLogin);
app.post('/api/auth/bind-email', authMiddleware, rateLimit({ windowMs: 60000, max: 5 }), bindEmail);
```

- `wechat-login`：每分钟 30 次（防止 code 重放攻击）
- `bind-email`：需登录 + 每分钟 5 次（防暴力破解）

### 加密兼容性

待办文本加密（AES-256-GCM）基于 `JWT_SECRET` 派生，与用户身份无关。小程序的待办数据同样享受加密保护。绑定账号时的数据迁移仅修改 `user_id`，不影响加密/解密逻辑。

### AuthedRequest 适配

现有后端 `AuthedRequest.userId` 不受影响。新增的微信用户同样通过 JWT payload 中的 `userId` 标识。后端代码中不应假设 `user.email` 存在（日志和响应中需做空值检查）。

## API 层

### request.ts

基于 `Taro.request` 封装：
- 自动从 `Taro.getStorageSync('modo_token')` 读取 JWT，注入 `Authorization: Bearer` 头
- 401 响应 → 清除本地 token → 跳转登录页
- 统一错误处理：网络错误、服务端错误通过 `Taro.showToast` 提示
- 基础 URL 从 `Taro.getEnv()` 区分环境
- 10 秒请求超时
- 页面切走时（`Taro.useDidHide`）取消未完成的请求，避免内存泄漏

### api.ts

复用 Web 版接口定义，移植类型（User, Todo 等）：
- `wechatLogin(code)`
- `getTodos(date)` / `createTodo(data)` / `updateTodo(id, data)` / `deleteTodo(id)`

日历视图拉取月度数据使用现有 `getTodos` 的 `from` + `to` 参数：
```typescript
getTodos({ from: '2026-05-01', to: '2026-05-31' })
```

## UI 设计

### 主题色系

与 Web 版一致：
- 背景：暖橙渐变 `#FFF5EB` → `#FFE8D6`
- 主色：`#FF8C42`
- 卡片：`rgba(255,255,255,0.4)` 毛玻璃（`backdrop-filter: blur()`）
- 文字：`#3D2C2C` 深棕

### 页面布局

**今日视图**：
- 顶部问候语（基于时段："早上好"/"下午好"/"晚上好" + 用户名）+ 日期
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

### 包体积控制

微信小程序主包限制 2MB。MVP 包含两个简单页面 + 组件，预计在 1MB 以内。若超出，将农历库 `lunar-javascript` 通过分包异步加载。

## 数据流与错误处理

### 数据刷新

- 每个页面通过 `Taro.useDidShow` 在页面显示时拉取最新数据
- `Taro.useDidHide` 中取消未完成请求（AbortController）
- 今日视图：进入时调 `getTodos({ date: today })`
- 日历视图：进入时调 `getTodos({ from: monthStart, to: monthEnd })`，点击日期从缓存过滤展示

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
- 缓存仅在服务端确认成功后写入（不缓存乐观更新的中间状态）
- 离线/弱网时优先展示缓存数据（只读展示，不缓存写操作）
- 网络恢复后静默刷新，覆盖缓存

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
- 数据库 migration：users 表重建（email/password_hash 可空 + 新增 openid）
- `index.ts` 中为新端点注册速率限制器
- 微信后台配置 request 合法域名

## MVP 不包含

以下功能留待后续迭代：
- 统计图表（StatsView）
- 通知提醒（微信订阅消息）
- 设置页 + Web 账号绑定 UI（后端接口已预留）
- 小程序更新检查
- 离线写操作队列
