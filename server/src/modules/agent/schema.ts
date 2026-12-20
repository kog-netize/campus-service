import { z } from 'zod';

export const agentChatSchema = z.object({
  message: z.string().min(1, '请输入问题').max(1000, '单次提问不超过 1000 字'),
  history: z.array(z.object({
    role: z.enum(['user', 'assistant']),
    content: z.string().max(2000),
  })).max(20).optional().default([]),
});
