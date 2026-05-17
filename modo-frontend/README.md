# Modo Frontend

打工人の待办 — 个人待办管理应用前端，基于 React + Vite + Tailwind CSS + shadcn/ui 构建。

## 技术栈

- **React 18** + TypeScript
- **Vite 6** 构建工具
- **Tailwind CSS 4** 样式系统
- **shadcn/ui** 组件库（基于 Radix UI）
- **Framer Motion** 动画
- **Recharts** 图表
- **react-router 7** 路由
- **date-fns** 日期处理

## 功能

| 视图 | 说明 |
|------|------|
| 今日 | 当日待办列表，统计卡片（待完成/已完成/紧急项） |
| 日历 | 月历视图，按日期查看待办，日期上显示待办数量指示 |
| 统计 | 完成率、周柱状图、14天趋势图、优先级分布饼图 |

- JWT 鉴权，登录/注册
- 三级优先级（悠闲/常规/紧急）
- 乐观更新，失败自动回滚
- 暖色调毛玻璃 UI 风格

## 快速开始

```bash
# 安装依赖
pnpm install

# 开发模式
pnpm dev

# 构建
pnpm build
```

构建产物输出到 `dist/`，部署时复制到 `modo-server/public/`。

## 目录结构

```
src/
  main.tsx                        # 入口
  app/
    App.tsx                       # 路由 + Dashboard 主组件
    api.ts                        # API 请求封装 + Token 管理
    components/
      AuthContext.tsx              # 鉴权状态管理
      AuthPage.tsx                # 登录/注册页面
      Navbar.tsx                  # 顶部导航栏
      TodayView.tsx               # 今日视图
      CalendarCard.tsx            # 日历组件
      TodoList.tsx                # 待办列表（增删改查）
      StatsView.tsx               # 统计视图
      ui/                         # shadcn/ui 组件（47个）
  styles/
    index.css                     # 样式入口
    theme.css                     # 主题变量（亮/暗色）
    tailwind.css                  # Tailwind 导入
```

## API 接口

前端通过 `/api` 相对路径调用后端，需与后端同源部署或配置代理。

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/auth/register` | 注册 |
| POST | `/api/auth/login` | 登录 |
| GET | `/api/todos` | 获取待办（支持 `date`/`from`/`to` 参数） |
| POST | `/api/todos` | 创建待办 |
| PUT | `/api/todos/:id` | 更新待办 |
| DELETE | `/api/todos/:id` | 删除待办 |
