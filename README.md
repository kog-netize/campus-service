# 校园服务 · 课表 / 空教室查询

一个可直接投产的全栈校园服务应用：课表查询、空教室查询、用户登录注册。后端 Node.js + TypeScript + Express，前端 React + Vite，数据层 SQLite，教务系统通过**网关适配器**对接（开发期用 Mock，拿到正方教务凭证后无缝切换）。

## 功能

- 学号注册 / 登录（教务网关校验学号，JWT 短时效访问令牌 + 服务端刷新令牌）
- 课表查询（按学期，网格化展示）
- 空教室查询（按教学楼 / 星期 / 节次）
- 401 自动刷新重试、加载 / 错误态、友好错误提示
- 健康检查 `/health`、就绪检查 `/ready`、优雅停机、结构化日志

## 技术架构

```
┌─────────────┐   HTTP/JSON    ┌──────────────────────────────┐
│  React SPA  │ ────────────▶  │  Express (controller→service→repo) │
│  (Vite)     │                │  认证 / 课表 / 空教室 模块        │
└─────────────┘                └──────────────┬───────────────┘
                                              │  AcademicGateway 接口
                                   ┌──────────┴──────────┐
                                   ▼                     ▼
                            MockAcademicAdapter   ZhengfangAcademicAdapter
                             (开发期演示)           (正方教务，待凭证)
```

- 配置全部来自环境变量，启动时集中校验、快速失败
- 类型化错误类 + 全局错误处理，客户端只看到规范化错误结构
- 结构化 JSON 日志携带 requestId，密码 / 令牌自动脱敏
- 刷新令牌存服务端并支持轮换与撤销，前端不落地 localStorage

## 本地开发

```bash
npm install
cp .env.example .env          # 修改 JWT 密钥（至少 16 位）
npm run dev:server            # 后端 http://localhost:3001
npm run dev:web               # 前端 http://localhost:5173
```

演示账号：任意 8-12 位数字学号 + 6 位以上密码，首次使用先注册。

## 构建与生产启动

```bash
npm run build                 # 编译前后端
npm start                     # 同源托管前端 + API，监听 3001
```

## 部署到腾讯云 CVM

详见 [`DEPLOY.md`](./DEPLOY.md)。核心链路：GitHub 托管 → GitHub Actions 构建镜像推送 GHCR → SSH 到 CVM 拉取并 `docker compose up -d` → 公网访问。

## 切换到正方教务

1. 在 `.env` 设置 `ACADEMIC_ADAPTER=zhengfang` 及 `ZHENGFANG_*` 凭证；
2. 在 `server/src/academic/zhengfang.adapter.ts` 中补齐三个 TODO（认证 / 课表 / 空教室）；
3. 业务层代码无需改动——它只依赖 `AcademicGateway` 接口。

## 项目结构

```
server/src/
  config.ts            集中配置与校验
  errors.ts            类型化错误体系
  db.ts                SQLite 连接与迁移
  academic/            教务网关（接口 + Mock + 正方适配器 + 工厂）
  middleware/          认证 / 校验 / 日志 / 错误处理
  modules/
    auth/              注册登录、令牌、Cookie
    schedule/          课表查询
    classroom/         空教室查询
web/src/
  api/                 类型化 fetch 客户端（401 自动刷新）
  auth/                认证上下文
  pages/               登录 / 课表 / 空教室
```
