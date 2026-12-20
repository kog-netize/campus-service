# 腾讯云 CVM 部署指南

目标：**GitHub 托管源码 → GitHub Actions 自动构建 → 腾讯云服务器上线 → 公网链接访问**。

## 一、准备 GitHub 仓库

```bash
cd 项目目录
git init
git add .
git commit -m "init: campus service"
git branch -M main
git remote add origin https://github.com/<你的用户名>/campus-service.git
git push -u origin main
```

> `.env` 已在 `.gitignore` 中，不会被提交；只提交 `.env.example` 占位值。

## 二、腾讯云 CVM 初始化（一次性）

以 Ubuntu 22.04 为例，SSH 登录后执行：

```bash
# 1. 安装 Docker 与 Compose 插件
curl -fsSL https://get.docker.com | bash
sudo apt install -y docker-compose-plugin
sudo systemctl enable --now docker

# 2. 创建部署目录
sudo mkdir -p /opt/campus-service && sudo chown -R $USER:$USER /opt/campus-service
cd /opt/campus-service

# 3. 编写生产环境变量（真实密钥只在这里）
cat > .env <<'EOF'
JWT_ACCESS_SECRET=<生成一个强随机32位以上字符串>
JWT_REFRESH_SECRET=<再生成一个不同的强随机字符串>
WEB_ORIGIN=https://你的域名或公网IP
ACADEMIC_ADAPTER=mock
EOF
chmod 600 .env

# 4. 编写 docker-compose.yml（从仓库拷贝后按需调整）
# 5. 安全组开放 3001 端口，或按下文用 Nginx 反代 80/443
```

生成随机密钥：`openssl rand -hex 32`。

## 三、配置 GitHub Actions 密钥

在 GitHub 仓库 **Settings → Secrets and variables → Actions** 添加：

| Secret | 说明 |
|---|---|
| `CVM_HOST` | 腾讯云 CVM 公网 IP |
| `CVM_USER` | SSH 用户名（如 ubuntu / root） |
| `CVM_SSH_KEY` | 对应私钥内容（无密码短语） |
| `GITHUB_TOKEN` | 系统自动提供，无需手动添加（如报权限不足，自建 PAT 填入） |

推送到 `main` 分支即触发构建与部署。

## 四、Nginx 反向代理 + HTTPS（推荐）

```nginx
server {
    listen 80;
    server_name your-domain.com;
    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

HTTPS 用 `certbot --nginx -d your-domain.com` 免费申请。配好后公网链接：`https://your-domain.com`。

## 五、验证与运维

```bash
curl http://公网IP:3001/health     # {"status":"ok",...}
curl http://公网IP:3001/ready      # {"status":"ready"}
docker logs -f campus-service     # 查看结构化日志
docker compose up -d              # 更新后重启
```

## 六、上线前加固清单

- [ ] `.env` 中 JWT 密钥为强随机值且未提交
- [ ] CORS `WEB_ORIGIN` 设为真实域名（禁止 `*`）
- [ ] 生产环境 Cookie `secure=true`、`sameSite=strict`（代码已按 NODE_ENV 自动处理）
- [ ] 安全组仅开放必要端口，HTTPS 已启用
- [ ] 切换到正方教务前在适配器补齐接口并做真实环境冒烟
