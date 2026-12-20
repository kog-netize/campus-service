import { randomUUID } from 'node:crypto';
import { db } from '../../db.js';
import type { AuthUser, Role } from '../../types.js';

interface UserRow {
  id: string;
  student_id: string;
  name: string;
  password_hash: string;
  role: Role;
}

function toUser(row: UserRow): AuthUser {
  return { id: row.id, studentId: row.student_id, name: row.name, role: row.role };
}

export interface UserWithPassword extends AuthUser {
  passwordHash: string;
}

function toUserWithPassword(row: UserRow): UserWithPassword {
  return { ...toUser(row), passwordHash: row.password_hash };
}

export const userRepository = {
  findByStudentId(studentId: string): UserWithPassword | null {
    const row = db.prepare('SELECT * FROM users WHERE student_id = ?').get(studentId) as UserRow | undefined;
    return row ? toUserWithPassword(row) : null;
  },

  create(studentId: string, name: string, passwordHash: string): AuthUser {
    const user: UserRow = { id: randomUUID(), student_id: studentId, name, password_hash: passwordHash, role: 'student' };
    db.prepare('INSERT INTO users (id, student_id, name, password_hash, role) VALUES (?, ?, ?, ?, ?)').run(
      user.id, user.student_id, user.name, user.password_hash, user.role,
    );
    return toUser(user);
  },
};

export const refreshRepository = {
  save(userId: string, hash: string, expiresAt: number): void {
    db.prepare('INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)').run(
      randomUUID(), userId, hash, expiresAt,
    );
  },

  /** 校验并轮换刷新令牌：事务内撤销旧令牌，防止重放 */
  rotate(hash: string): { userId: string } | null {
    const rotateTx = db.transaction(() => {
      const row = db.prepare(
        'SELECT id, user_id, expires_at, revoked FROM refresh_tokens WHERE token_hash = ?',
      ).get(hash) as { id: string; user_id: string; expires_at: number; revoked: number } | undefined;

      if (!row || row.revoked || row.expires_at < Math.floor(Date.now() / 1000)) return null;
      db.prepare('UPDATE refresh_tokens SET revoked = 1 WHERE id = ?').run(row.id);
      return { userId: row.user_id };
    });
    return rotateTx();
  },

  revoke(hash: string): void {
    db.prepare('UPDATE refresh_tokens SET revoked = 1 WHERE token_hash = ?').run(hash);
  },

  findUserById(id: string): AuthUser | null {
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as UserRow | undefined;
    return row ? toUser(row) : null;
  },
};
