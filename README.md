# 校园服务 · 课表 / 空教室查询 + 大模型智能助手

一个可直接投产的全栈校园服务应用：课表查询、空教室查询、用户登录注册，以及**真实调用大模型、带工具调用与多步推理的智能助手**。后端 Node.js + TypeScript + Express，前端 React + Vite + TypeScript，数据层 SQLite，教务系统通过**网关适配器**对接（开发期用 Mock，拿到正方教务凭证后可无缝切换）。

线上地址：http://43.136.73.123:3001　演示账号：`20261001` / `demo123456`

## 一、功能说明

**基础服务**
- 学号注册 / 登录（JWT 短时效访问令牌 + httpOnly Cookie 刷新令牌，支持轮换与撤销）
- 课表查询（按学期，7 天网格化展示，可「按周切换」只显示该周有课的科目）
- 空教室查询（按教学楼 / 星期 / 节次）
- 课表来源：优先读用户导入课表，未导入时回退教务网关

**三种课表导入**（全部在浏览器本地解析，服务器不碰教务账号）
- 文字粘贴：粘贴正方教务复制的课表文字，解析预览后入库
- 照片识别：Tesseract.js 本地 OCR，中文语言包与内核已本地化，免密钥免付费
- 文档导入：解析正方导出的 `.doc`/`.rtf`/`.txt` 二维表格，自动识别学期、合并同类项
- 三者共用「可编辑预览表」，识别结果可逐项修正后确认导入

**大模型智能助手**
- 用自然语言问课表、空教室，模型自主决定是否调用工具（function calling）
- 三个工具：`get_current_context`（相对时间）、`query_schedule`（课表）、`query_empty_classrooms`（空教室）
- ReAct 风格多步推理循环（最多 5 轮），支持一次并行调用多个工具
- 前端展示完整工具调用轨迹（工具名、参数、返回数据），回答可核对

## 二、技术方案

```
浏览器 (React SPA)
   │  REST JSON / JWT
   ▼
Express API 层      helmet · CORS · Zod 校验 · requireAuth · 统一错误处理
   ├── /api/auth          注册、登录、刷新、退出
   ├── /api/schedule      课表查询、导入、OCR、清空
   ├── /api/classrooms    空教室查询
   └── /api/agent/chat    智能体对话
            │
            ▼
   智能体层：系统提示词 + ReAct 工具编排 + DeepSeek API (OpenAI 兼容协议)
            │ 工具执行复用业务服务，不绕过业务层
            ▼
   业务服务层：scheduleService · classroomService · 课程仓储
            ▼
   数据层：SQLite (better-sqlite3) · AcademicGateway 适配器 · 浏览器本地解析能力
```

- **智能体设计**：系统提示词原文见 `server/src/modules/agent/prompt.ts`（角色边界、禁止编造数据、五步推理流程、输出风格）；工具 JSON Schema 与执行逻辑见 `tools.ts`；推理循环见 `service.ts`。提示词由服务端固定注入，用户消息无法覆盖。
- **模型与协议**：`deepseek-chat`（接口实际解析 `deepseek-flash`），OpenAI 兼容 `chat/completions` + `tool_choice: auto`，密钥经 `DEEPSEEK_API_KEY` 环境变量注入，不写入代码。
- **安全**：helmet/CSP、CORS 白名单、类型化错误与统一 JSON 错误、结构化日志（requestId）、密码与令牌自动脱敏；`.gitignore` 排除 `.env` 与临时脚本。
- **教务对接**：适配器模式，业务层只依赖 `AcademicGateway` 接口；`MockAcademicAdapter` 用于演示，`ZhengfangAdapter` 预留三个 TODO。

## 三、目录结构

```
server/src/
  config.ts              集中配置与环境变量校验
  app.ts                 Express 装配、CSP、路由挂载
  db.ts                  SQLite 连接与建表
  errors.ts              类型化错误体系
  academic/
    gateway.ts           教务网关接口
    mock.adapter.ts       Mock 实现
    zhengfang.adapter.ts  正方教务适配器（预留）
    ocr/                 OCR 解析（后端备用）
  middleware/            认证 / 校验 / 日志 / 错误处理
  modules/
    auth/                注册登录、令牌、Cookie
    schedule/            课表查询、导入、仓储、校验
    classroom/           空教室查询
    agent/               ★ 智能体：prompt.ts / tools.ts / service.ts / schema.ts / controller.ts
web/src/
  api/                   类型化 fetch 客户端（401 自动刷新）
  auth/                  认证上下文
  components/Layout.tsx  顶部导航
  pages/                 登录 / 课表 / 空教室 / 智能助手
  scheduleParser.ts      文字粘贴解析
  docParser.ts           文档（RTF）解析
  localOcr.ts            浏览器本地 OCR
  weekUtils.ts           周次解析（单双周、分段周次）
  public/tesseract/       本地化中文语言包与识别内核
AI协作对话记录.md         ★ 开发过程 AI 协作记录（提示词原文 + 工作纪要）
智能体开发与实战报告_校园服务智能助手.docx   ★ 课程报告
```

## 四、运行方法

**本地开发**
```bash
npm install
cp .env.example .env      # 修改 JWT 密钥，填入 DEEPSEEK_API_KEY
npm run dev:server        # 后端 http://localhost:3001
npm run dev:web           # 前端 http://localhost:5173
```

**构建与生产启动**
```bash
npm run build             # 编译前后端
npm start                 # 同源托管前端 + API，监听 3001
```

**Docker 部署**
```bash
docker build --build-arg NPM_REGISTRY=https://registry.npmmirror.com -t campus-service:latest .
docker compose up -d
```
详见 [`DEPLOY.md`](./DEPLOY.md) 与 `.env.example`。健康检查 `/health`、就绪检查 `/ready`。

**智能体接口**
```
POST /api/agent/chat
Authorization: Bearer <access_token>
{ "message": "我周三有哪些课？", "history": [] }
→ { answer, toolCalls, model, usage, rounds }
```

## 五、测试用例

| 类型 | 输入 | 期望 |
| --- | --- | --- |
| 正常 | 我周三有哪些课？ | 调用 `query_schedule(dayOfWeek=3)`，返回周三课程 |
| 正常 | 今天下午我有课吗？ | 先 `get_current_context` 再按星期与教学周查课表 |
| 正常 | 周一第3节有哪些空教室？ | 调用 `query_empty_classrooms`，按容量推荐 |
| 组合 | 周三第5节没课的话去哪自习？ | 并行调用 3 个工具，先确认无课再就近推荐 |
| 边界 | 帮我写一首诗 | 不调用工具，礼貌拒绝并引导回教务话题 |
| 边界 | 查一下空教室 | 不臆造参数，主动追问星期与节次 |
| 多轮 | 我这周周一有什么课？→ 那周二呢？ | 继承「这周」上下文，正确查询周二 |

智能体端到端测试脚本见 `_tmp_sched/test_agent.mjs`（本地忽略目录，不计入提交材料）；课程报告第三章含 8 组用例的真实输入输出与截图。

## 六、提交材料清单

- **源码**：本仓库全部工程代码（根目录含本 README）
- **文档**：本 README（功能说明 / 技术方案 / 目录结构 / 运行方法 / 测试用例）、`AI协作对话记录.md`
- **报告**：`智能体开发与实战报告_校园服务智能助手.docx`
- **打包**：源码、文档、报告合并为一个 zip，命名「学号-姓名-班级-智能体名称」

## 七、切换到正方教务

1. 在 `.env` 设置 `ACADEMIC_ADAPTER=zhengfang` 及 `ZHENGFANG_*` 凭证；
2. 在 `server/src/academic/zhengfang.adapter.ts` 中补齐三个 TODO（认证 / 课表 / 空教室）；
3. 业务层与智能体工具代码无需改动——它们只依赖 `AcademicGateway` 接口与业务服务。
