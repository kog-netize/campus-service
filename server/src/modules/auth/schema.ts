import { z } from 'zod';

export const credentialsSchema = z.object({
  studentId: z.string().regex(/^\d{8,12}$/, '学号应为 8-12 位数字'),
  password: z.string().min(6, '密码至少 6 位').max(64, '密码最多 64 位'),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(20, '刷新令牌不合法'),
});
