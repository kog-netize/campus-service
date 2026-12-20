import type { Request, Response } from 'express';
import { config } from '../../config.js';

export const REFRESH_COOKIE = 'refresh_token';
const MAX_AGE_MS = 7 * 24 * 3600 * 1000;

// Secure Cookie 只在 HTTPS 下有效：HTTP 部署时浏览器会直接丢弃，导致刷新令牌永远发不回来。
// 默认按 WEB_ORIGIN 协议推断，可用 COOKIE_SECURE 显式覆盖（配好 HTTPS 域名后设 true）。
function isSecure(): boolean {
  if (config.COOKIE_SECURE !== undefined) return config.COOKIE_SECURE === 'true';
  return config.WEB_ORIGIN.startsWith('https://');
}

export function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: isSecure(),
    sameSite: isSecure() ? 'strict' : 'lax',
    maxAge: MAX_AGE_MS,
    path: '/api/auth',
  });
}

export function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE, { path: '/api/auth', secure: isSecure(), sameSite: isSecure() ? 'strict' : 'lax' });
}

export function readRefreshCookie(req: Request): string | null {
  const raw = req.headers.cookie ?? '';
  for (const part of raw.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === REFRESH_COOKIE) return decodeURIComponent(rest.join('='));
  }
  return null;
}
