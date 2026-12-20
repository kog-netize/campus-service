import type { NextFunction, Request, Response } from 'express';
import { ZodError, type ZodTypeAny } from 'zod';
import { ValidationError } from '../errors.js';

export function validate(schema: ZodTypeAny, source: 'body' | 'query' | 'params' = 'body') {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const err = result.error as ZodError;
      next(new ValidationError('请求参数不合法', err.issues.map((i) => ({ field: i.path.join('.'), message: i.message }))));
      return;
    }
    // 将解析后的值（含类型转换）写回请求对象
    (req as unknown as Record<string, unknown>)[source] = result.data;
    next();
  };
}
