#!/usr/bin/env bash
# ============================================================
# Modo 一键部署脚本 — Ubuntu 20.04 / 22.04 / 24.04
# 用法: sudo bash deploy-ubuntu.sh [域名] [SMTP授权码] [微信AppSecret]
# 示例: sudo bash deploy-ubuntu.sh todo.example.com YOUR_SMTP_CODE YOUR_WECHAT_APPSECRET
#
# 可重复执行 — 首次自动克隆，后续自动拉取最新代码
# ============================================================

set -euo pipefail

DOMAIN="${1:-}"
SMTP_CODE="${2:-}"
WECHAT_APPSECRET="${3:-}"
WECHAT_APPID="wxe5928be156a32cb7"
APP_DIR="/opt/modo"
APP_USER="${SUDO_USER:-$(whoami)}"
NODE_MAJOR=20
TIMESTAMP=$(date +%Y%m%d-%H%M%S)

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo "========================================="
echo "  Modo 一键部署 — Ubuntu"
echo "========================================="
echo ""

# ----------------------------------------------------------
# 0. 预检查
# ----------------------------------------------------------
echo "[0/9] 预检查..."

# 必须 root 运行
if [[ "$(id -u)" -ne 0 ]]; then
  echo -e "${RED}错误: 请使用 sudo 运行此脚本${NC}"
  exit 1
fi

# 检查可用磁盘空间 (>500MB)
AVAIL=$(df -BM --output=avail /opt 2>/dev/null | tail -1 | tr -d ' M' || df -BM --output=avail / | tail -1 | tr -d ' M')
if [[ "$AVAIL" -lt 500 ]]; then
  echo -e "${YELLOW}警告: 磁盘可用空间不足 500MB (当前: ${AVAIL}MB)${NC}"
fi

echo "  检查通过 ✓"

# 确定 git 仓库地址
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
if git -C "$SCRIPT_DIR" rev-parse --is-inside-work-tree &>/dev/null; then
  REPO_URL="$(git -C "$SCRIPT_DIR" remote get-url origin)"
else
  REPO_URL="https://gitee.com/moyang2024/modo.git"
fi

# ----------------------------------------------------------
# 1. 系统依赖
# ----------------------------------------------------------
echo ""
echo "[1/9] 安装系统依赖..."

# 只在首次运行时更新 apt 缓存
if [[ ! -f /var/cache/apt/pkgcache.bin ]] || [[ "$(find /var/cache/apt/pkgcache.bin -mmin +60 2>/dev/null)" ]]; then
  apt-get update -qq
fi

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
echo "[2/9] 部署代码到 ${APP_DIR}..."

cd "$APP_DIR" 2>/dev/null || true

if [[ -d "$APP_DIR/.git" ]]; then
  # 已存在仓库：备份数据库，然后拉取最新代码
  echo "  备份数据库..."
  if [[ -f "$APP_DIR/modo-server/data/modo.sqlite" ]]; then
    mkdir -p "$APP_DIR/modo-server/data/backups"
    cp "$APP_DIR/modo-server/data/modo.sqlite" \
       "$APP_DIR/modo-server/data/backups/modo-${TIMESTAMP}.sqlite"
    echo "  数据库已备份 ✓"
  fi

  echo "  检查远程更新..."
  cd "$APP_DIR"
  git fetch origin 2>/dev/null || {
    echo -e "${YELLOW}  警告: 无法连接远程仓库（检查网络或认证），使用本地代码继续${NC}"
  }

  LOCAL=$(git rev-parse HEAD 2>/dev/null || echo "")
  REMOTE=$(git rev-parse origin/master 2>/dev/null || echo "")

  if [[ -n "$LOCAL" && -n "$REMOTE" && "$LOCAL" == "$REMOTE" ]]; then
    echo "  已是最新版本，跳过代码更新 ✓"
  else
    echo "  拉取最新代码..."
    # 保存本地修改（如有），保留 .env 等意外修改
    git stash --include-untracked 2>/dev/null || true
    git reset --hard origin/master 2>/dev/null || {
      echo -e "${RED}  错误: 代码拉取失败，尝试回滚...${NC}"
      git reset --hard "$LOCAL" 2>/dev/null || true
      exit 1
    }
    echo "  代码已更新到最新版本 ✓"
  fi
else
  # 首次部署：克隆仓库
  echo "  克隆仓库..."
  rm -rf "$APP_DIR"
  git clone "$REPO_URL" "$APP_DIR" 2>/dev/null || {
    echo -e "${RED}  错误: 克隆失败，请检查仓库地址和网络${NC}"
    echo "  仓库地址: $REPO_URL"
    exit 1
  }
  cd "$APP_DIR"
  echo "  仓库克隆完成 ✓"
fi

# 记录当前 commit 用于回滚提示
CURRENT_COMMIT=$(git -C "$APP_DIR" rev-parse --short HEAD 2>/dev/null || echo "unknown")
PREV_COMMIT=$(git -C "$APP_DIR" rev-parse --short HEAD~1 2>/dev/null || echo "")

# ----------------------------------------------------------
# 3. 安装依赖
# ----------------------------------------------------------
echo ""
echo "[3/9] 安装依赖..."

cd "$APP_DIR/modo-server"
pnpm install --frozen-lockfile 2>/dev/null || pnpm install
echo "  后端依赖 ✓"

cd "$APP_DIR/modo-frontend"
pnpm install --frozen-lockfile 2>/dev/null || pnpm install
echo "  前端依赖 ✓"

cd "$APP_DIR/modo-miniprogram"
pnpm install --frozen-lockfile 2>/dev/null || pnpm install
echo "  小程序依赖 ✓"

# ----------------------------------------------------------
# 4. 构建
# ----------------------------------------------------------
echo ""
echo "[4/9] 构建项目..."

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

# 构建小程序
cd "$APP_DIR/modo-miniprogram"
pnpm build:weapp
echo "  小程序构建 ✓ (产物在 modo-miniprogram/dist/)"

# ----------------------------------------------------------
# 5. 配置环境变量
# ----------------------------------------------------------
echo ""
echo "[5/9] 配置环境变量..."

cd "$APP_DIR/modo-server"

# 保留已有的 JWT_SECRET（避免用户 token 全部失效）
if [[ -f .env.production ]]; then
  EXISTING_JWT=$(grep "^JWT_SECRET=" .env.production 2>/dev/null | cut -d'=' -f2- || true)
fi
if [[ -z "${EXISTING_JWT:-}" && -f .env ]]; then
  EXISTING_JWT=$(grep "^JWT_SECRET=" .env 2>/dev/null | cut -d'=' -f2- || true)
fi

if [[ -n "${EXISTING_JWT:-}" ]]; then
  JWT_SECRET="$EXISTING_JWT"
  echo "  复用已有 JWT_SECRET ✓"
else
  JWT_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
  echo "  生成新的 JWT_SECRET ✓"
fi

# SMTP 固定配置（163 邮箱）
SMTP_HOST="smtp.163.com"
SMTP_USER="moyanghualing@163.com"
SMTP_FROM="Modo <moyanghualing@163.com>"

# 保留已有的加密 SMTP 密码（除非传入了新的授权码）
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
elif [[ -f .env.production ]]; then
  EXISTING_PASS=$(grep "^SMTP_PASS=" .env.production 2>/dev/null | cut -d'=' -f2- || true)
  if [[ -n "${EXISTING_PASS:-}" ]]; then
    SMTP_PASS="$EXISTING_PASS"
    echo "  复用已有 SMTP 密码 ✓"
  else
    SMTP_PASS=""
    echo -e "${YELLOW}  未配置 SMTP，邮件功能不可用${NC}"
  fi
else
  SMTP_PASS=""
  echo -e "${YELLOW}  未配置 SMTP，邮件功能不可用${NC}"
fi

# 微信小程序配置
if [[ -n "$WECHAT_APPSECRET" ]]; then
  echo "  微信 AppSecret 已配置 ✓"
elif [[ -f .env.production ]]; then
  EXISTING_WX=$(grep "^WECHAT_APPSECRET=" .env.production 2>/dev/null | cut -d'=' -f2- || true)
  if [[ -n "${EXISTING_WX:-}" ]]; then
    WECHAT_APPSECRET="$EXISTING_WX"
    echo "  复用已有微信 AppSecret ✓"
  else
    WECHAT_APPSECRET=""
    echo -e "${YELLOW}  未配置微信 AppSecret，小程序登录不可用${NC}"
  fi
else
  WECHAT_APPSECRET=""
  echo -e "${YELLOW}  未配置微信 AppSecret，小程序登录不可用${NC}"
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
WECHAT_APPID=${WECHAT_APPID}
WECHAT_APPSECRET=${WECHAT_APPSECRET}
EOF

# 同步 .env（PM2 直接使用）
cp .env.production .env

echo "  .env.production 已更新 ✓"

# 确保数据目录存在
mkdir -p data logs

# ----------------------------------------------------------
# 6. PM2 启动
# ----------------------------------------------------------
echo ""
echo "[6/9] 启动 PM2..."

# 判断是否首次启动
if pm2 list 2>/dev/null | grep -q "modo"; then
  # 已运行：零停机 reload
  echo "  重新加载服务（零停机）..."
  pm2 reload ecosystem.config.cjs --env production --update-env
  echo "  服务已重载 ✓"
else
  # 首次启动
  pm2 start ecosystem.config.cjs --env production
  echo "  服务已启动 ✓"
fi

pm2 save

# 设置开机自启（只执行一次）
if [[ ! -f /etc/systemd/system/pm2-${APP_USER}.service ]]; then
  pm2 startup systemd -u "$APP_USER" --hp "/home/$APP_USER" 2>/dev/null || true
fi

# 安装并配置 pm2-logrotate
if ! pm2 list 2>/dev/null | grep -q "pm2-logrotate"; then
  pm2 install pm2-logrotate
fi
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 15
pm2 set pm2-logrotate:compress true

echo "  日志轮转已配置（保留15天） ✓"

# ----------------------------------------------------------
# 7. Nginx 配置
# ----------------------------------------------------------
echo ""
echo "[7/9] 配置 Nginx..."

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

# 启用站点（幂等操作）
ln -sf "$NGINX_CONF" /etc/nginx/sites-enabled/modo
rm -f /etc/nginx/sites-enabled/default

nginx -t && systemctl reload nginx
echo "  Nginx 配置完成 ✓"

# ----------------------------------------------------------
# 8. 防火墙 + HTTPS
# ----------------------------------------------------------
echo ""
echo "[8/9] 防火墙配置..."

if command -v ufw &>/dev/null; then
  # ufw 在重复执行时不会重复添加规则
  ufw --force enable 2>/dev/null || true
  ufw allow 22/tcp 2>/dev/null || true
  ufw allow 80/tcp 2>/dev/null || true
  ufw allow 443/tcp 2>/dev/null || true
  echo "  UFW 防火墙已配置 ✓"
fi

# HTTPS（仅在提供了域名时）
if [[ -n "$DOMAIN" && "$DOMAIN" != "_" ]]; then
  echo ""
  echo "检测到域名: $DOMAIN"

  if ! command -v certbot &>/dev/null; then
    echo "  安装 certbot..."
    apt-get install -y -qq certbot python3-certbot-nginx >/dev/null
  fi

  # 检查是否已有证书
  if [[ -d "/etc/letsencrypt/live/$DOMAIN" ]]; then
    echo "  HTTPS 证书已存在，跳过申请"
  else
    echo "  正在申请 HTTPS 证书..."
    certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email 2>/dev/null && \
      echo "  HTTPS 配置完成 ✓" || \
      echo -e "${YELLOW}  HTTPS 配置失败，请确保域名 DNS 已指向此服务器${NC}"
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
echo "  提交: ${CURRENT_COMMIT}"
if [[ -n "$PREV_COMMIT" ]]; then
  echo "  回滚: git -C $APP_DIR reset --hard $PREV_COMMIT"
fi
echo ""

# 验证
sleep 2
HEALTH=$(curl -s http://localhost:3000/api/health 2>/dev/null || echo "failed")
if [[ "$HEALTH" == *"ok"* ]]; then
  echo -e "  健康检查: ${GREEN}${HEALTH}${NC}"
else
  echo -e "  健康检查: ${RED}${HEALTH}${NC}"
fi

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
echo "  微信小程序:"
echo "    构建产物: $APP_DIR/modo-miniprogram/dist/"
echo "    上传方式: 用微信开发者工具打开 dist/ 目录 → 上传 → 提交审核"
if [[ -z "$WECHAT_APPSECRET" ]]; then
  echo -e "  ${YELLOW}提示: 未配置微信 AppSecret，下次部署请传入第三个参数${NC}"
fi
echo ""
