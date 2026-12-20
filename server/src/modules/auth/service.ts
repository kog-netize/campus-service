import bcrypt from 'bcryptjs';
import { getAcademicGateway } from '../../academic/index.js';
import { ConflictError, UnauthorizedError } from '../../errors.js';
import type { AuthUser } from '../../types.js';
import { refreshRepository, userRepository } from './repository.js';
import { generateRefreshToken, hashRefreshToken, signAccessToken } from './token.js';

export interface AuthResult {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
}

async function issueTokens(user: AuthUser): Promise<AuthResult> {
  const { token, hash, expiresAt } = generateRefreshToken();
  refreshRepository.save(user.id, hash, expiresAt);
  return { user, accessToken: signAccessToken(user), refreshToken: token };
}

export const authService = {
  async register(studentId: string, password: string): Promise<AuthResult> {
    if (userRepository.findByStudentId(studentId)) {
      throw new ConflictError('该学号已注册，请直接登录');
    }
    // 通过教务网关校验学号有效性（Mock 阶段为规则校验）
    const identity = await getAcademicGateway().authenticate(studentId, password);
    if (!identity) throw new UnauthorizedError('学号或密码无法通过学习系统验证');

    const passwordHash = await bcrypt.hash(password, 10);
    const user = userRepository.create(studentId, identity.name, passwordHash);
    return issueTokens(user);
  },

  async login(studentId: string, password: string): Promise<AuthResult> {
    const record = userRepository.findByStudentId(studentId);
    if (!record || !(await bcrypt.compare(password, record.passwordHash))) {
      throw new UnauthorizedError('学号或密码错误');
    }
    const { passwordHash: _ignored, ...user } = record;
    return issueTokens(user);
  },

  async refresh(refreshToken: string): Promise<AuthResult> {
    const hash = hashRefreshToken(refreshToken);
    const result = refreshRepository.rotate(hash);
    if (!result) throw new UnauthorizedError('刷新令牌已失效，请重新登录');

    const user = refreshRepository.findUserById(result.userId);
    if (!user) throw new UnauthorizedError('用户不存在，请重新登录');
    return issueTokens(user);
  },

  async logout(refreshToken: string): Promise<void> {
    refreshRepository.revoke(hashRefreshToken(refreshToken));
  },
};
