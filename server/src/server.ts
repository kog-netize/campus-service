import { createApp } from './app.js';
import { config } from './config.js';
import { logger } from './logger.js';
import { db } from './db.js';

const app = createApp();

const server = app.listen(config.PORT, config.HOST, () => {
  logger.info({ port: config.PORT, host: config.HOST, env: config.NODE_ENV }, 'server started');
});

function shutdown(signal: string): void {
  logger.info({ signal }, 'shutting down');
  server.close(() => {
    db.close();
    logger.info('server closed gracefully');
    process.exit(0);
  });
  // 兜底：10 秒内未退出则强制结束
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
