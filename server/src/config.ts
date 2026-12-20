import { z } from 'zod';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
// 生产环境由容器注入环境变量；开发环境从项目根目录 .env 载入
dotenv.config({ path: path.resolve(dir, '../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().max(65535).default(3001),
  HOST: z.string().default('0.0.0.0'),
  WEB_ORIGIN: z.string().min(1).default('http://localhost:5173'),
  DATABASE_PATH: z.string().default('./data/campus.db'),
  JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET 至少 16 位'),
  JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET 至少 16 位'),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_TTL: z.string().default('7d'),
  ACADEMIC_ADAPTER: z.enum(['mock', 'zhengfang']).default('mock'),
  ZHENGFANG_BASE_URL: z.string().optional().default(''),
  ZHENGFANG_USERNAME: z.string().optional().default(''),
  ZHENGFANG_PASSWORD: z.string().optional().default(''),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  COOKIE_SECURE: z.enum(['true', 'false']).optional(),
  // 腾讯云 OCR（照片导入课表）。未配置时 OCR 接口返回明确的提示，不影响其它功能。
  TENCENT_OCR_SECRET_ID: z.string().optional().default(''),
  TENCENT_OCR_SECRET_KEY: z.string().optional().default(''),
  TENCENT_OCR_REGION: z.string().default('ap-guangzhou'),
  // 大模型智能体（DeepSeek，OpenAI 兼容协议）。未配置 Key 时智能体接口返回明确提示。
  DEEPSEEK_API_KEY: z.string().optional().default(''),
  DEEPSEEK_BASE_URL: z.string().default('https://api.deepseek.com'),
  DEEPSEEK_MODEL: z.string().default('deepseek-chat'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
  console.error(`[config] 环境变量校验失败:\n${issues}`);
  process.exit(1);
}

export const config = Object.freeze(parsed.data);
export type Config = typeof config;
