# ---------- 构建阶段 ----------
FROM node:22-alpine AS builder
ARG NPM_REGISTRY=https://registry.npmjs.org
WORKDIR /app
RUN apk add --no-cache python3 make g++
RUN npm config set registry ${NPM_REGISTRY}
COPY package.json package-lock.json* ./
COPY server/package.json server/
COPY web/package.json web/
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# ---------- 运行阶段 ----------
FROM node:22-alpine AS runner
ARG NPM_REGISTRY=https://registry.npmjs.org
WORKDIR /app
ENV NODE_ENV=production
RUN apk add --no-cache python3 make g++
RUN npm config set registry ${NPM_REGISTRY}
COPY package.json package-lock.json* ./
COPY server/package.json server/
COPY web/package.json web/
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force

COPY --from=builder /app/server/dist server/dist
COPY --from=builder /app/web/dist web/dist

# 生产密钥由环境变量注入，禁止写入镜像
EXPOSE 3001
CMD ["node", "server/dist/server.js"]
