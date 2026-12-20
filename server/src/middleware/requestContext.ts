import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { logger } from '../logger.js';

export function requestContext(req: Request, res: Response, next: NextFunction): void {
  const requestId = (req.header('x-request-id') || randomUUID()).slice(0, 64);
  req.requestId = requestId;
  res.setHeader('x-request-id', requestId);

  const start = Date.now();
  res.on('finish', () => {
    logger.info(
      {
        requestId,
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        durationMs: Date.now() - start,
      },
      'request completed',
    );
  });
  next();
}
