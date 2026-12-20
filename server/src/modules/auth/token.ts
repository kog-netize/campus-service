import jwt from 'jsonwebtoken';
import { createHash, randomBytes } from 'node:crypto';
import { config } from '../../config.js';
import { UnauthorizedError } from '../../errors.js';
import type { AuthUser } from '../../types.js';

export function signAccessToken(user: AuthUser): string {
  return jwt.sign(
    { studentId: user.studentId, name: user.name, role: user.role },
    config.JWT_ACCESS_SECRET,
    { subject: user.id, expiresIn: parseTtl(config.JWT_ACCESS_TTL) },
  );
}

export function verifyAccessToken(token: string): AuthUser {
  try {
    const payload = jwt.verify(token, config.JWT_ACCESS_SECRET) as jwt.JwtPayload;
    if (!payload.sub) throw new Error('missing sub');
    return {
      id: payload.sub,
      studentId: String(payload.studentId),
      name: String(payload.name),
      role: payload.role === 'admin' ? 'admin' : 'student',
    };
  } catch {
    throw new UnauthorizedError();
  }
}

export function generateRefreshToken(): { token: string; hash: string; expiresAt: number } {
  const token = randomBytes(48).toString('base64url');
  return {
    token,
    hash: createHash('sha256').update(token).digest('hex'),
    expiresAt: Math.floor(Date.now() / 1000) + parseTtl(config.JWT_REFRESH_TTL),
  };
}

export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function parseTtl(ttl: string): number {
  const match = /^(\d+)([smhd])$/.exec(ttl);
  if (!match) return 7 * 24 * 3600;
  const value = Number(match[1]);
  const unit = match[2] as 's' | 'm' | 'h' | 'd';
  const factor = { s: 1, m: 60, h: 3600, d: 86400 }[unit];
  return value * factor;
}
