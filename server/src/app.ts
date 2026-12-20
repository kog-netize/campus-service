import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { requestContext } from './middleware/requestContext.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { authRouter } from './modules/auth/controller.js';
import { scheduleRouter } from './modules/schedule/controller.js';
import { classroomRouter } from './modules/classroom/controller.js';
import { agentRouter } from './modules/agent/controller.js';
import { db } from './db.js';

const dir = path.dirname(fileURLToPath(import.meta.url));

export function createApp(): express.Express {
  const app = express();

  app.disable('x-powered-by');
  // upgrade-insecure-requests 会让浏览器把 HTTP 资源升级为 HTTPS；纯 HTTP 部署下
  // 前端 JS/CSS 会被升级到不存在的 HTTPS 端点，导致白屏。仅在 HTTPS 站点启用。
  const isSecureOrigin = config.WEB_ORIGIN.startsWith('https://');
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        'default-src': ["'self'"],
        'base-uri': ["'self'"],
        'font-src': ["'self'", 'https:', 'data:'],
        'form-action': ["'self'"],
        'frame-ancestors': ["'self'"],
        'img-src': ["'self'", 'data:', 'blob:'],
        'object-src': ["'none'"],
        // Tesseract.js 用 blob worker 加载识别内核，需放行 blob: 与 wasm
        'script-src': ["'self'", "'unsafe-eval'", 'blob:'],
        'worker-src': ["'self'", 'blob:'],
        'script-src-attr': ["'none'"],
        'style-src': ["'self'", "'unsafe-inline'", 'https:'],
        // helmet 默认会合并该指令，必须显式设为 null 才能在 HTTP 站点移除它
        'upgrade-insecure-requests': isSecureOrigin ? [] : null,
      },
    },
  }));
  app.use(cors({
    origin: config.WEB_ORIGIN.split(',').map((o) => o.trim()),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  }));
  // 课表照片以 base64 传输，需放宽 body 限制（图片上限约 12MB）
  app.use(express.json({ limit: '16mb' }));
  app.use(requestContext);

  // 健康检查
  app.get('/health', (_req, res) => res.json({ status: 'ok', uptime: process.uptime() }));
  app.get('/ready', (_req, res) => {
    try {
      db.prepare('SELECT 1').get();
      res.json({ status: 'ready' });
    } catch {
      res.status(503).json({ status: 'not_ready' });
    }
  });

  // API 路由
  app.use('/api/auth', authRouter);
  app.use('/api/schedule', scheduleRouter);
  app.use('/api/classrooms', classroomRouter);
  app.use('/api/agent', agentRouter);

  // 生产环境同源托管前端构建产物
  const webDist = path.resolve(dir, '../../web/dist');
  if (fs.existsSync(webDist)) {
    app.use(express.static(webDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(webDist, 'index.html'));
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
