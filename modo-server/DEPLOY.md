# Modo 部署指南 v3.0 (Ubuntu)

## 架构

```
用户浏览器 ──→ Nginx (:80/:443) ──→ Node.js (:3000)
                   │                     │
                   │ 静态文件 (缓存7天)   │ API + Rate Limit + Gzip
                   │                     │
                   └─── SQLite (WAL) ────┘
                            │
                     better-sqlite3
                     WAL 模式 + 内存映射
```

前后端合并部署，Node.js 同时托管 API 和前端静态文件，Nginx 做反向代理和 HTTPS。

### 性能特性

| 特性 | 说明 |
|------|------|
| 数据库 | better-sqlite3（原生 C++ 绑定，非 WASM） |
| WAL 模式 | 读写可并发，不影响读性能 |
| Gzip 压缩 | 所有 API 响应自动压缩 |
| Rate Limit | API 200次/分钟，登录/注册 20次/15分钟 |
| 安全头 | Helmet 中间件自动注入安全响应头 |
| 内存映射 | 256MB mmap 加速大数据库读取 |
| 静态缓存 | 前端资源缓存 7 天 |

### 预估性能

| 指标 | 预估值 |
|------|--------|
| 并发用户 | 1000+ |
| 读 QPS | 5000+ |
| 写 QPS | 500+ |
| 数据库容量 | 建议 < 10GB |

---

## 1. 一键部署（推荐）

在项目根目录执行：

```bash
# 基础部署
sudo bash deploy-ubuntu.sh

# 带域名 + SMTP 授权码
sudo bash deploy-ubuntu.sh todo.example.com YOUR_SMTP_CODE
```

脚本自动完成：系统依赖安装 → 拉取代码 → 构建前后端 → 配置环境变量 → PM2 启动 → Nginx 配置 → HTTPS 申请 → 防火墙配置。

**可重复执行**：后续部署只需再次运行脚本，会自动拉取最新代码并零停机重载服务。

> **注意**: 脚本需要 root 权限运行。确保服务器已安装 git 且能访问代码仓库。

---

## 2. 手动部署

### 2.1 服务器准备

```bash
# 安装系统依赖
sudo apt update && sudo apt install -y curl git nginx python3 make g++ build-essential ca-certificates gnupg

# 安装 Node.js 20
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# 安装 pnpm 和 pm2
sudo npm install -g pnpm pm2
```

> **注意**: better-sqlite3 是 C++ 原生模块，需要 `make`、`g++`、`python3` 来编译。

### 2.2 拉取代码

```bash
sudo rm -rf /opt/modo
sudo git clone https://gitee.com/moyang2024/modo.git /opt/modo
cd /opt/modo
```

### 2.3 安装依赖 & 构建

```bash
# 后端
cd /opt/modo/modo-server
pnpm install
pnpm build

# 前端
cd /opt/modo/modo-frontend
pnpm install
pnpm build

# 复制前端产物到后端 public/
rm -rf /opt/modo/modo-server/public
cp -r /opt/modo/modo-frontend/dist /opt/modo/modo-server/public
```

### 2.4 配置环境变量

```bash
cd /opt/modo/modo-server

# 生成 JWT 密钥
JWT_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")

cat > .env <<EOF
PORT=3000
JWT_SECRET=${JWT_SECRET}
DATABASE_PATH=./data/modo.sqlite
NODE_ENV=production
SMTP_HOST=smtp.163.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=moyanghualing@163.com
SMTP_PASS=
SMTP_FROM=Modo <moyanghualing@163.com>
EOF

mkdir -p data logs
```

> **重要**: `JWT_SECRET` 必须设置，否则服务无法启动。SMTP 相关配置可选，不配则邮件功能不可用。

### 2.5 PM2 启动

```bash
cd /opt/modo/modo-server

pm2 start ecosystem.config.cjs --env production
pm2 save
pm2 startup systemd -u "$(whoami)" --hp "$HOME"
pm2 install pm2-logrotate
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 15
pm2 set pm2-logrotate:compress true
```

### 2.6 Nginx 配置

```bash
sudo tee /etc/nginx/sites-available/modo <<'EOF'
server {
    listen 80;
    server_name _;

    gzip on;
    gzip_types application/json text/plain text/css application/javascript image/svg+xml;
    gzip_min_length 256;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_connect_timeout 60s;
        proxy_read_timeout 60s;
        proxy_send_timeout 60s;
    }
}
EOF

sudo ln -sf /etc/nginx/sites-available/modo /etc/nginx/sites-enabled/modo
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```

### 2.7 HTTPS（可选）

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d your-domain.com
```

### 2.8 防火墙

```bash
sudo ufw --force enable
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
```

---

## 3. 更新部署

### 方式一：重新运行部署脚本（推荐）

```bash
cd /opt/modo
sudo bash deploy-ubuntu.sh your-domain.com
```

脚本会保留已有的 JWT_SECRET 和 SMTP 密码，零停机重载服务。

### 方式二：手动更新

```bash
cd /opt/modo

# 备份数据库
cp modo-server/data/modo.sqlite modo-server/data/backups/modo-$(date +%Y%m%d-%H%M%S).sqlite

# 拉取最新代码
git fetch origin
git reset --hard origin/master

# 重新构建
cd modo-frontend && pnpm install && pnpm build
rm -rf ../modo-server/public && cp -r dist ../modo-server/public
cd ../modo-server && pnpm install && pnpm build

# 零停机重启
pm2 reload modo
```

---

## 4. 验证

```bash
# 本地
curl http://localhost:3000/api/health
# 预期: {"status":"ok","uptime":...}

# 外部（替换域名）
curl https://your-domain.com/api/health
```

---

## 5. 常用运维命令

```bash
# 查看状态
pm2 status

# 查看日志
pm2 logs modo --lines 100

# 重启服务
pm2 restart modo

# 零停机重载
pm2 reload modo

# 数据库备份（WAL 模式下建议先 checkpoint）
cd /opt/modo/modo-server
node -e "const db = require('better-sqlite3')('./data/modo.sqlite'); db.pragma('wal_checkpoint(TRUNCATE)'); db.close();"
cp data/modo.sqlite "data/backups/modo-$(date +%Y%m%d).sqlite"

# 定时备份（crontab -e 添加，每天凌晨 3 点）
# 0 3 * * * cd /opt/modo/modo-server && node -e "const db=require('better-sqlite3')('./data/modo.sqlite');db.pragma('wal_checkpoint(TRUNCATE)');db.close();" && cp data/modo.sqlite "data/backups/modo-$(date +\%Y\%m\%d).sqlite"

# 回滚到上一个版本
cd /opt/modo
git reset --hard HEAD~1
# 然后重新构建并重启

# 清理旧备份（保留最近 7 天）
find /opt/modo/modo-server/data/backups -name "modo-*.sqlite" -mtime +7 -delete
```

---

## 6. 故障排查

| 现象 | 可能原因 | 解决 |
|------|----------|------|
| 健康检查失败 | 服务未启动 | `pm2 logs modo` 查看错误日志 |
| 502 Bad Gateway | PM2 进程挂了 | `pm2 restart modo` |
| 数据库锁定 | WAL 文件损坏 | `pm2 restart modo`（重启会触发 WAL 恢复） |
| 登录后跳回登录页 | JWT_SECRET 变了 | 重新登录即可（部署脚本已自动保留密钥） |
| 邮件发送失败 | SMTP 配置不正确 | 检查 `.env` 中 SMTP 相关变量 |
| HTTPS 申请失败 | DNS 未指向服务器 | 确保域名已解析到当前服务器 IP |
| git fetch 失败 | 仓库认证问题 | 公开仓库无需认证；私有仓库需配置 SSH key |
