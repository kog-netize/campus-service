import { z } from 'zod';

export const emptyClassroomSchema = z.object({
  building: z.string().max(20).optional(),
  dayOfWeek: z.coerce.number().int().min(1, '星期应在 1-7 之间').max(7, '星期应在 1-7 之间'),
  period: z.coerce.number().int().min(1, '节次应在 1-12 之间').max(12, '节次应在 1-12 之间'),
  term: z.string().regex(/^\d{4}-\d{4}-[12]$/, '学期格式应为 2026-2027-1').optional(),
});
