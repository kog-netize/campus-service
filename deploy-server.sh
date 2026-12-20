#!/usr/bin/env bash
# 校园服务一键部署脚本（腾讯云 CVM / Ubuntu 22.04）
# 用法：在服务器终端粘贴执行：bash <(curl -fsSL https://raw.githubusercontent.com/kog-netize/campus-service/main/deploy-server.sh)
set -euo pipefail

echo "=========================================="
echo " 校园服务一键部署（腾讯云 CVM / Ubuntu）"
echo "=========================================="

# 1. 安装 Docker
if ! command -v docker >/dev/null 2>&1; then
  echo "[1/7] 安装 Docker..."
  curl -fsSL https://get.docker.com | bash
else
  echo "[1/7] Docker 已安装，跳过"
fi
systemctl enable --now docker

# 2. 安装 Compose 插件
if ! docker compose version >/dev/null 2>&1; then
  echo "[2/7] 安装 Docker Compose 插件..."
  apt-get update -y && apt-get install -y docker-compose-plugin
else
  echo "[2/7] Compose 插件已就绪，跳过"
fi

# 3. 自动获取公网 IP（腾讯云元数据优先）
echo "[3/7] 获取公网 IP..."
PUBLIC_IP=$(curl -s --max-time 10 http://metadata.tencentyun.com/latest/meta-data/public-ipv4 || true)
if [ -z "$PUBLIC_IP" ]; then
  PUBLIC_IP=$(curl -s --max-time 10 ifconfig.me || echo "localhost")
fi
echo "      公网 IP: $PUBLIC_IP"

# 4. 生成配置（JWT 密钥用 openssl 随机生成，不落明文到仓库）
echo "[4/7] 生成生产配置..."
mkdir -p /opt/campus-service
cd /opt/campus-service
ACCESS_SECRET=$(openssl rand -hex 32)
REFRESH_SECRET=$(openssl rand -hex 32)
cat > .env <<EOF
JWT_ACCESS_SECRET=$ACCESS_SECRET
JWT_REFRESH_SECRET=$REFRESH_SECRET
WEB_ORIGIN=http://$PUBLIC_IP:3001
ACADEMIC_ADAPTER=mock
EOF
chmod 600 .env

# 5. 写入 compose 文件（自包含，不依赖 raw.githubusercontent.com）
echo "[5/7] 写入 docker-compose.yml..."
cat > docker-compose.yml <<'COMPOSE'
services:
  campus-service:
    image: ghcr.io/kog-netize/campus-service:latest
    container_name: campus-service
    restart: unless-stopped
    ports:
      - "3001:3001"
    environment:
      NODE_ENV: production
      PORT: 3001
      HOST: 0.0.0.0
      WEB_ORIGIN: ${WEB_ORIGIN:-http://localhost}
      DATABASE_PATH: /app/data/campus.db
      JWT_ACCESS_SECRET: ${JWT_ACCESS_SECRET:?请在 .env 设置}
      JWT_REFRESH_SECRET: ${JWT_REFRESH_SECRET:?请在 .env 设置}
      ACADEMIC_ADAPTER: ${ACADEMIC_ADAPTER:-mock}
      LOG_LEVEL: info
    volumes:
      - campus-data:/app/data
COMPOSE

# 6. 拉取并启动应用（GHCR 若为私有包，用 GHCR_TOKEN 登录）
echo "[6/7] 拉取镜像并启动应用..."
if [ -n "${GHCR_TOKEN:-}" ]; then
  echo "      使用 GHCR_TOKEN 登录..."
  echo "$GHCR_TOKEN" | docker login ghcr.io -u kog-netize --password-stdin
fi
if ! docker compose pull; then
  echo "      匿名拉取失败，镜像可能为私有。请设置 GHCR_TOKEN 后重试："
  echo "      GHCR_TOKEN=<你的PAT> bash deploy-server.sh"
  exit 1
fi
docker compose up -d

# 7. 启动 Watchtower：以后 GitHub 推送新镜像会自动拉取重启
echo "[7/7] 启动自动更新 Watchtower..."
docker rm -f watchtower >/dev/null 2>&1 || true
docker run -d --name watchtower --restart unless-stopped \
  -v /var/run/docker.sock:/var/run/docker.sock \
  containrrr/watchtower campus-service --interval 60 --cleanup

echo ""
echo "=========================================="
echo " 部署完成！"
echo " 访问地址: http://$PUBLIC_IP:3001"
echo " 健康检查: http://$PUBLIC_IP:3001/health"
echo "=========================================="
echo ""
echo "若打不开，请在腾讯云控制台「安全组」放行 TCP 3001 端口（0.0.0.0/0）。"
