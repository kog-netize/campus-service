#!/usr/bin/env bash
# 在服务器上执行：cd /opt/campus-service && bash update.sh
set -euo pipefail
echo "===== 更新校园服务（照片识别版）====="

cd /opt/campus-service

# 1. 拉取最新代码
echo "[1/4] 拉取最新代码..."
git fetch origin
git reset --hard origin/main

# 2. 构建新镜像（本地构建，避免 GHCR 拉取慢）
echo "[2/4] 构建镜像（含本地 OCR 内核，约 33MB）..."
docker build --network=host \
  --build-arg NPM_REGISTRY=https://registry.npmmirror.com \
  -t campus-service:latest . 2>&1 | tail -25

# 3. 重启服务：改用本地镜像
echo "[3/4] 重启服务..."
# 确保 compose 使用本地构建的镜像
if grep -q 'image: ghcr.io' docker-compose.yml; then
  sed -i 's#image: ghcr.io/kog-netize/campus-service:latest#image: campus-service:latest#' docker-compose.yml
fi
# 注入必要环境变量（若尚无 .env）
if [ ! -f .env ]; then
  cat > .env <<EOF
WEB_ORIGIN=http://43.136.73.123:3001
JWT_ACCESS_SECRET=$(openssl rand -hex 32)
JWT_REFRESH_SECRET=$(openssl rand -hex 32)
EOF
fi
docker compose down 2>/dev/null || true
docker compose up -d

# 4. 验证
echo "[4/4] 验证..."
sleep 8
curl -s http://127.0.0.1:3001/health && echo ""
echo "容器状态："
docker ps --format '{{.Names}} {{.Status}}'
echo "===== 完成 ====="
