import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError, ValidationError } from '../errors.js';
import { logger } from '../logger.js';

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: '接口不存在' } });
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  let appErr: AppError;

  if (err instanceof AppError) {
    appErr = err;
  } else if (err instanceof ZodError) {
    appErr = new ValidationError('请求参数不合法', err.issues);
  } else {
    logger.error({ requestId: req.requestId, err }, 'unhandled error');
    appErr = new AppError(500, 'INTERNAL_ERROR', '服务器内部错误，请稍后重试');
  }

  if (appErr.status >= 500) {
    logger.error({ requestId: req.requestId, err, code: appErr.code }, 'request failed');
  } else {
    logger.warn({ requestId: req.requestId, code: appErr.code, message: appErr.message }, 'request rejected');
  }

  res.status(appErr.status).json({
    error: {
      code: appErr.code,
      message: appErr.message,
      ...(appErr.details ? { details: appErr.details } : {}),
      requestId: req.requestId,
    },
  });
}
