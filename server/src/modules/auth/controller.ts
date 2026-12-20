import { Router } from 'express';
import { asyncHandler } from '../../middleware/asyncHandler.js';
import { validate } from '../../middleware/validate.js';
import { UnauthorizedError } from '../../errors.js';
import { authService } from './service.js';
import { credentialsSchema } from './schema.js';
import { clearRefreshCookie, readRefreshCookie, setRefreshCookie } from './cookie.js';

export const authRouter = Router();

// 刷新令牌只在 httpOnly Cookie 中传递，访问令牌在响应体中返回（前端仅存内存）
function sendAuth(res: import('express').Response, result: Awaited<ReturnType<typeof authService.login>>): void {
  setRefreshCookie(res, result.refreshToken);
  res.json({ user: result.user, accessToken: result.accessToken });
}

authRouter.post('/register', validate(credentialsSchema), asyncHandler(async (req, res) => {
  const result = await authService.register(req.body.studentId, req.body.password);
  sendAuth(res, result);
}));

authRouter.post('/login', validate(credentialsSchema), asyncHandler(async (req, res) => {
  const result = await authService.login(req.body.studentId, req.body.password);
  sendAuth(res, result);
}));

authRouter.post('/refresh', asyncHandler(async (req, res) => {
  const token = readRefreshCookie(req);
  if (!token) throw new UnauthorizedError('缺少刷新令牌');
  const result = await authService.refresh(token);
  sendAuth(res, result);
}));

authRouter.post('/logout', asyncHandler(async (req, res) => {
  const token = readRefreshCookie(req);
  if (token) await authService.logout(token);
  clearRefreshCookie(res);
  res.status(204).end();
}));
