# 腾讯云轻量应用服务器部署指南（无域名 · 公网 IP 访问）

目标：**代码已在 GitHub → 轻量服务器一键部署 → 公网链接访问 → 后续 push 自动更新**。

采用 Watchtower 自动更新方案，**无需在 GitHub 配置 SSH 密钥**。适用于轻量应用服务器 Ubuntu 22.04 / 26.04（2核2G 足够）。

## 一、放行防火墙端口

腾讯云控制台 → **轻量应用服务器** → 你的实例（`lhins-b47xq2q1`）→ **防火墙** → 添加规则：

| 协议 | 端口 | 来源 |
|---|---|---|
| TCP | 3001 | 0.0.0.0/0（IPv4） |

## 二、SSH 登录服务器，执行一键部署

轻量服务器可在控制台点「登录」直接用网页终端，或本地 SSH：

```bash
ssh root@你的公网IP
# 粘贴这一行执行一键部署：
bash <(curl -fsSL https://raw.githubusercontent.com/kog-netize/campus-service/main/deploy-server.sh)
```

若 raw.githubusercontent.com 访问慢，把仓库里的 `deploy-server.sh` 内容复制到服务器 `/tmp/deploy.sh`，再 `bash /tmp/deploy.sh`。

脚本自动完成：
1. 安装 Docker + Compose 插件
2. 自动获取公网 IP，用 `openssl rand -hex 32` 生成强随机 JWT 密钥写入 `.env`
3. 拉取 GHCR 镜像并启动（数据持久化到 `/opt/campus-service/data`）
4. 启动 Watchtower（每 60 秒检查新镜像，自动拉取重启）

## 三、验证

```bash
curl http://localhost:3001/health   # {"status":"ok",...}
curl http://localhost:3001/ready    # {"status":"ready"}
docker ps                           # 应看到 campus-service 和 watchtower
docker logs -f campus-service       # 查看日志
```

浏览器打开：**http://你的公网IP:3001**（公网 IP 在轻量服务器控制台首页可见）

## 四、后续更新（自动）

- 本地改代码 → `git push origin main`
- GitHub Actions 自动构建新镜像推送到 GHCR
- 服务器 Watchtower 在 60 秒内自动拉取并重启
- 全程无需手动 SSH 操作

## 五、手动运维命令

```bash
cd /opt/campus-service
docker compose pull && docker compose up -d   # 手动更新
docker compose logs -f                        # 查看日志
docker compose restart                        # 重启
cat .env                                      # 查看配置（含密钥，勿外泄）
```

## 六、上线前加固清单

- [x] JWT 密钥由脚本随机生成，未入库
- [x] CORS `WEB_ORIGIN` 自动设为公网 IP
- [x] 生产环境 Cookie `secure` / `sameSite` 自动启用
- [ ] 防火墙仅开放 3001，未用端口全部关闭
- [ ] （可选）绑定域名 + certbot 配 HTTPS 后，把 `.env` 的 `WEB_ORIGIN` 改为 `https://域名`
- [ ] 切换到正方教务前在适配器补齐接口并做真实环境冒烟

## 七、常见问题

**Q：镜像拉取失败（ghcr.io 401 / denied）**
A：本项目仓库是 public，镜像默认 public，可匿名拉取。若仓库改 private，需在服务器执行：
```bash
echo <TOKEN> | docker login ghcr.io -u kog-netize --password-stdin
```

**Q：Watchtower 没更新**
A：确认镜像 tag 是 `latest`，且 watchtower 容器在运行：`docker logs watchtower`。

**Q：想换成正方教务**
A：服务器 `.env` 设置 `ACADEMIC_ADAPTER=zhengfang` 及 `ZHENGFANG_*`，`docker compose restart`，并先在适配器补齐对接代码。
