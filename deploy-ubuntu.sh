#!/usr/bin/env bash
# ============================================================
# Modo 一键部署脚本 — Ubuntu 20.04 / 22.04 / 24.04
# 用法: sudo bash deploy-ubuntu.sh [域名] [SMTP授权码]
# 示例: sudo bash deploy-ubuntu.sh todo.example.com YOUR_SMTP_CODE
# ============================================================

set -euo pipefail

DOMAIN="${1:-}"
SMTP_CODE="${2:-}"
APP_DIR="/opt/modo"
APP_USER="${SUDO_USER:-$(whoami)}"
NODE_MAJOR=20

echo "========================================="
echo "  Modo 一键部署 — Ubuntu"
echo "========================================="
echo ""

# ----------------------------------------------------------
# 1. 系统依赖
# ----------------------------------------------------------
echo "[1/8] 安装系统依赖..."

apt-get update -qq
apt-get install -y -qq \
  curl git nginx python3 make g++ build-essential \
  ca-certificates gnupg >/dev/null

# Node.js (NodeSource)
if ! command -v node &>/dev/null || [[ "$(node -v | cut -d. -f1 | tr -d 'v')" -lt 18 ]]; then
  echo "  安装 Node.js ${NODE_MAJOR}..."
  curl -fsSL https://deb.nodesource.com/setup_${NODE_MAJOR}.x | bash - >/dev/null 2>&1
  apt-get install -y -qq nodejs >/dev/null
fi
echo "  Node.js: $(node -v)"

# pnpm
if ! command -v pnpm &>/dev/null; then
  echo "  安装 pnpm..."
  npm install -g pnpm >/dev/null
fi
echo "  pnpm: $(pnpm -v)"

# pm2
if ! command -v pm2 &>/dev/null; then
  echo "  安装 pm2..."
  npm install -g pm2 >/dev/null
fi
echo "  pm2: $(pm2 -v)"

# ----------------------------------------------------------
# 2. 部署代码
# ----------------------------------------------------------
echo ""
echo "[2/8] 部署代码到 ${APP_DIR}..."

# 如果脚本在项目目录内执行，直接复制；否则需要 git clone
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
if [[ "$SCRIPT_DIR" == "$APP_DIR" ]]; then
  echo "  已在目标目录，跳过复制"
else
  # 检查是否 git 仓库
  if git -C "$SCRIPT_DIR" rev-parse --is-inside-work-tree &>/dev/null; then
    echo "  从 git 仓库部署..."
    rm -rf "$APP_DIR"
    cp -r "$SCRIPT_DIR" "$APP_DIR"
  else
    echo "  复制项目文件..."
    rm -rf "$APP_DIR"
    cp -r "$SCRIPT_DIR" "$APP_DIR"
  fi
fi

cd "$APP_DIR"

# ----------------------------------------------------------
# 3. 安装依赖
# ----------------------------------------------------------
echo ""
echo "[3/8] 安装依赖..."

cd "$APP_DIR/modo-server"
pnpm install --frozen-lockfile 2>/dev/null || pnpm install
echo "  后端依赖 ✓"

cd "$APP_DIR/modo-frontend"
pnpm install --frozen-lockfile 2>/dev/null || pnpm install
echo "  前端依赖 ✓"

# ----------------------------------------------------------
# 4. 构建
# ----------------------------------------------------------
echo ""
echo "[4/8] 构建项目..."

# 构建前端
cd "$APP_DIR/modo-frontend"
pnpm build
echo "  前端构建 ✓"

# 复制前端产物到后端 public
rm -rf "$APP_DIR/modo-server/public"
cp -r "$APP_DIR/modo-frontend/dist" "$APP_DIR/modo-server/public"
echo "  前端产物复制 ✓"

# 构建后端
cd "$APP_DIR/modo-server"
pnpm build
echo "  后端构建 ✓"

# ----------------------------------------------------------
# 5. 配置环境变量
# ----------------------------------------------------------
echo ""
echo "[5/8] 配置环境变量..."

cd "$APP_DIR/modo-server"

JWT_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")

# SMTP 固定配置（163 邮箱）
SMTP_HOST="smtp.163.com"
SMTP_USER="moyanghualing@163.com"
SMTP_FROM="Modo <moyanghualing@163.com>"

if [[ -n "$SMTP_CODE" ]]; then
  echo "  正在加密 SMTP 授权码..."
  SMTP_PASS=$(node -e "
    const crypto = require('crypto');
    const secret = '${JWT_SECRET}';
    const plaintext = process.argv[1];
    const key = crypto.createHash('sha256').update('modo-secret-key:' + secret).digest();
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    console.log('ENC:' + [iv, tag, encrypted].map(b => b.toString('base64url')).join(':'));
  " "$SMTP_CODE")
  echo "  授权码已加密 ✓"
else
  SMTP_PASS=""
  echo "  未提供 SMTP 授权码，部署完成后请手动配置 SMTP 相关环境变量"
fi

cat > .env.production <<EOF
PORT=3000
JWT_SECRET=${JWT_SECRET}
DATABASE_PATH=./data/modo.sqlite
NODE_ENV=production
SMTP_HOST=${SMTP_HOST}
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=${SMTP_USER}
SMTP_PASS=${SMTP_PASS}
SMTP_FROM=${SMTP_FROM}
EOF

# 如果 .env 不存在也创建一份（PM2 直接使用）
if [[ ! -f .env ]]; then
  cp .env.production .env
fi

echo "  JWT_SECRET 已生成"
echo "  .env.production 已创建"

# 创建数据目录
mkdir -p data

# ----------------------------------------------------------
# 6. PM2 启动
# ----------------------------------------------------------
echo ""
echo "[6/8] 启动 PM2..."

# 停止已有实例（如果有）
pm2 delete modo 2>/dev/null || true

pm2 start ecosystem.config.cjs --env production
pm2 save

# 设置开机自启
pm2 startup systemd -u "$APP_USER" --hp "/home/$APP_USER" 2>/dev/null || true

echo "  PM2 modo 进程已启动 ✓"

# 安装并配置 pm2-logrotate（日志轮转，保留15天）
if ! pm2 list 2>/dev/null | grep -q "pm2-logrotate"; then
  pm2 install pm2-logrotate
fi
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 15
pm2 set pm2-logrotate:compress true

# 创建应用日志目录
mkdir -p "$APP_DIR"/modo-server/logs

echo "  日志轮转已配置（保留15天） ✓"

# ----------------------------------------------------------
# 7. Nginx 配置
# ----------------------------------------------------------
echo ""
echo "[7/8] 配置 Nginx..."

NGINX_CONF="/etc/nginx/sites-available/modo"

cat > "$NGINX_CONF" <<EOF
server {
    listen 80;
    server_name ${DOMAIN:-_};

    gzip on;
    gzip_types application/json text/plain text/css application/javascript image/svg+xml;
    gzip_min_length 256;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_connect_timeout 60s;
        proxy_read_timeout 60s;
        proxy_send_timeout 60s;
    }
}
EOF

# 启用站点
ln -sf "$NGINX_CONF" /etc/nginx/sites-enabled/modo
rm -f /etc/nginx/sites-enabled/default

nginx -t && systemctl reload nginx
echo "  Nginx 配置完成 ✓"

# ----------------------------------------------------------
# 8. 防火墙 + HTTPS（可选）
# ----------------------------------------------------------
echo ""
echo "[8/8] 防火墙配置..."

if command -v ufw &>/dev/null; then
  ufw --force enable
  ufw allow 22/tcp
  ufw allow 80/tcp
  ufw allow 443/tcp
  echo "  UFW 防火墙已配置 ✓"
fi

# HTTPS（仅在提供了域名时）
if [[ -n "$DOMAIN" && "$DOMAIN" != "_" ]]; then
  echo ""
  echo "检测到域名: $DOMAIN"
  if command -v certbot &>/dev/null; then
    echo "  正在配置 HTTPS..."
    certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email 2>/dev/null && \
      echo "  HTTPS 配置完成 ✓" || \
      echo "  HTTPS 配置失败，可稍后手动运行: sudo certbot --nginx -d $DOMAIN"
  else
    echo "  安装 certbot 并配置 HTTPS..."
    apt-get install -y -qq certbot python3-certbot-nginx >/dev/null
    certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email 2>/dev/null && \
      echo "  HTTPS 配置完成 ✓" || \
      echo "  HTTPS 配置失败，请确保域名 DNS 已指向此服务器"
  fi
fi

# ----------------------------------------------------------
# 完成
# ----------------------------------------------------------
echo ""
echo "========================================="
echo "  部署完成!"
echo "========================================="
echo ""

# 验证
sleep 2
HEALTH=$(curl -s http://localhost:3000/api/health 2>/dev/null || echo "failed")
echo "  健康检查: $HEALTH"
echo ""
echo "  本地访问: http://localhost:3000"
if [[ -n "$DOMAIN" && "$DOMAIN" != "_" ]]; then
  echo "  域名访问: https://$DOMAIN"
fi
echo ""
echo "  常用命令:"
echo "    查看状态:  pm2 status"
echo "    查看日志:  pm2 logs modo"
echo "    重启服务:  pm2 restart modo"
echo "    数据库备份: cp $APP_DIR/modo-server/data/modo.sqlite ~/modo-backup-\$(date +%Y%m%d).sqlite"
echo ""
