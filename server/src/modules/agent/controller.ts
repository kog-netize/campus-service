import { Router } from 'express';
import { asyncHandler } from '../../middleware/asyncHandler.js';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { agentChatSchema } from './schema.js';
import { chat, AgentError } from './service.js';

export const agentRouter = Router();

agentRouter.use(requireAuth);

// 智能体对话：大模型自主决定是否调用课表/空教室工具（工具调用轨迹一并返回）
agentRouter.post('/chat', validate(agentChatSchema, 'body'), asyncHandler(async (req, res) => {
  const { message, history } = req.body as { message: string; history: { role: 'user' | 'assistant'; content: string }[] };
  try {
    const reply = await chat(message, history ?? [], {
      userId: req.user!.id,
      studentId: req.user!.studentId,
    });
    res.json(reply);
  } catch (e) {
    if (e instanceof AgentError) {
      res.status(e.code === 'AGENT_NOT_CONFIGURED' ? 503 : 502).json({
        error: { code: e.code, message: e.message },
      });
      return;
    }
    throw e;
  }
}));
