# Modo 部署指南 v2.0 (Ubuntu / CentOS)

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

## 1. 服务器准备

### Ubuntu

```bash
sudo apt update && sudo apt install -y nodejs npm nginx git python3 make g++
npm install -g pnpm pm2
```

### CentOS

```bash
sudo yum install -y nodejs npm nginx git python3 make gcc-c++
npm install -g pnpm pm2
```

要求 Node.js >= 18，如版本过低：

```bash
# Ubuntu
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# CentOS
curl -fsSL https://rpm.nodesource.com/setup_20.x | sudo bash -
sudo yum install -y nodejs
```

> **注意**: better-sqlite3 是 C++ 原生模块，需要 `make`、`g++`/`gcc-c++`、`python3` 来编译。以上命令已包含这些依赖。

---

## 2. 上传代码

```bash
# 方式一：git clone（推荐）
cd /opt
sudo git clone <your-repo-url> modo-server

# 方式二：scp 上传
# 本地执行：
scp -r modo-server/ user@your-server:/opt/modo-server/
```

如果前端和后端是分开的两个仓库，目录结构为：

```
/opt/modo/          # 前端
/opt/modo-server/   # 后端
```

---

## 3. 安装依赖 & 构建

```bash
cd /opt/modo-server

# 安装后端依赖（会编译 better-sqlite3 原生模块）
pnpm install

# 构建前端（如果前后端在同一机器）
cd /opt/modo
pnpm install
pnpm build
# 复制前端产物到后端 public 目录
rm -rf /opt/modo-server/public
cp -r /opt/modo/dist /opt/modo-server/public

# 编译后端 TypeScript
cd /opt/modo-server
pnpm build
```

---

## 4. 配置环境变量

```bash
cd /opt/modo-server
cp .env .env.production
```

编辑 `.env.production`：

```env
PORT=3000
JWT_SECRET=这里换成一个随机长字符串（必须设置，否则服务无法启动）
DATABASE_PATH=./data/modo.sqlite
NODE_ENV=production
```

生成随机密钥：

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

> **重要**: `JWT_SECRET` 必须设置，否则服务启动时会报错退出。

---

## 5. 使用 PM2 管理进程

```bash
cd /opt/modo-server

# 使用 ecosystem 配置启动
pm2 start ecosystem.config.cjs --env production

# 查看状态
pm2 status

# 查看日志
pm2 logs modo

# 设置开机自启
pm2 startup
pm2 save
```

---

## 6. 配置 Nginx 反向代理

### Ubuntu

```bash
sudo nano /etc/nginx/sites-available/modo
```

### CentOS

```bash
sudo nano /etc/nginx/conf.d/modo.conf
```

写入以下内容（将 `your-domain.com` 替换为你的域名或 IP）：

```nginx
server {
    listen 80;
    server_name your-domain.com;

    # Gzip（与 Node.js compression 双重保障）
    gzip on;
    gzip_types application/json text/plain text/css application/javascript;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # WebSocket 支持（如将来需要）
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";

        # 超时设置
        proxy_connect_timeout 60s;
        proxy_read_timeout 60s;
        proxy_send_timeout 60s;
    }
}
```

### Ubuntu 启用站点

```bash
sudo ln -s /etc/nginx/sites-available/modo /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

### CentOS 直接生效

```bash
sudo nginx -t && sudo systemctl reload nginx
```

---

## 7. 配置 HTTPS（推荐）

使用 Let's Encrypt 免费证书：

```bash
# Ubuntu
sudo apt install certbot python3-certbot-nginx

# CentOS
sudo yum install certbot python3-certbot-nginx

# 自动配置 HTTPS
sudo certbot --nginx -d your-domain.com
```

---

## 8. 防火墙放行

### Ubuntu (UFW)

```bash
sudo ufw allow 80
sudo ufw allow 443
sudo ufw allow 22
```

### CentOS (firewalld)

```bash
sudo firewall-cmd --permanent --add-service=http
sudo firewall-cmd --permanent --add-service=https
sudo firewall-cmd --reload
```

---

## 9. 验证

```bash
# 本地验证服务运行
curl http://localhost:3000/api/health
# 预期: {"status":"ok","uptime":1.234}

# 外部验证
curl http://your-domain.com/api/health
```

浏览器打开 `http://your-domain.com` 即可使用。

---

## 常用运维命令

```bash
# 更新部署
cd /opt/modo && git pull && pnpm build
rm -rf /opt/modo-server/public && cp -r dist /opt/modo-server/public
cd /opt/modo-server && git pull && pnpm install && pnpm build
pm2 restart modo

# 查看日志
pm2 logs modo --lines 100

# 重启
pm2 restart modo

# 数据库备份（SQLite 在 WAL 模式下备份前建议先 checkpoint）
cd /opt/modo-server
node -e "const db = require('better-sqlite3')('./data/modo.sqlite'); db.pragma('wal_checkpoint(TRUNCATE)'); db.close();"
cp data/modo.sqlite "data/modo-$(date +%Y%m%d).sqlite"

# 定时备份（crontab -e 添加）
# 0 3 * * * cd /opt/modo-server && node -e "const db=require('better-sqlite3')('./data/modo.sqlite');db.pragma('wal_checkpoint(TRUNCATE)');db.close();" && cp data/modo.sqlite "data/modo-$(date +\%Y\%m\%d).sqlite"
```

---

## 升级说明 (v1 → v2)

从 sql.js 版本升级：

1. 拉取最新代码并安装依赖（需要 C++ 编译工具链）
2. 现有 `modo.sqlite` 数据文件**完全兼容**，无需迁移
3. 更新 `.env`，确保 `JWT_SECRET` 已设置
4. 重新构建并重启：`pnpm build && pm2 restart modo`
5. 启动后会自动生成 WAL 文件（`modo.sqlite-wal`），属于正常现象
