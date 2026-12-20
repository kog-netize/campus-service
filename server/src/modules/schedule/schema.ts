import { z } from 'zod';

export const termSchema = z.object({
  term: z.string().regex(/^\d{4}-\d{4}-[12]$/, '学期格式应为 2026-2027-1').optional(),
});

export function currentTerm(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  // 9 月及以后为秋季学期(1)，1-8 月为春季学期(2)
  return month >= 9 ? `${year}-${year + 1}-1` : `${year - 1}-${year}-2`;
}
