import { z } from 'zod';

export const termSchema = z.object({
  term: z.string().regex(/^\d{4}-\d{4}-[12]$/, '学期格式应为 2026-2027-1').optional(),
});

// 导入课表：接受结构化课程数组，字段做严格范围校验
const courseInputSchema = z.object({
  name: z.string().min(1, '课程名不能为空').max(80),
  teacher: z.string().max(60).optional().default(''),
  location: z.string().max(60).optional().default(''),
  dayOfWeek: z.number().int().min(1, '星期需在 1-7').max(7, '星期需在 1-7'),
  startPeriod: z.number().int().min(1, '节次需在 1-12').max(12, '节次需在 1-12'),
  endPeriod: z.number().int().min(1, '节次需在 1-12').max(12, '节次需在 1-12'),
  weeks: z.string().max(40).optional().default(''),
}).refine((c) => c.endPeriod >= c.startPeriod, {
  message: '结束节次不能早于开始节次',
});

export const importScheduleSchema = z.object({
  term: z.string().regex(/^\d{4}-\d{4}-[12]$/, '学期格式应为 2026-2027-1'),
  courses: z.array(courseInputSchema).min(1, '至少导入一门课程').max(60, '单次最多导入 60 门课程'),
});

// 照片识别：接收 data URL 或裸 base64，限制大小避免超大图片
export const ocrSchema = z.object({
  image: z.string().min(100, '图片数据不能为空').max(16 * 1024 * 1024, '图片过大，请压缩后重试（上限约 12MB）'),
  width: z.number().int().positive().max(20000).optional(),
  height: z.number().int().positive().max(20000).optional(),
});

export function currentTerm(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  // 9 月及以后为秋季学期(1)，1-8 月为春季学期(2)
  return month >= 9 ? `${year}-${year + 1}-1` : `${year - 1}-${year}-2`;
}
