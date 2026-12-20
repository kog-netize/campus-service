import { Router } from 'express';
import { asyncHandler } from '../../middleware/asyncHandler.js';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { scheduleService } from './service.js';
import { termSchema } from './schema.js';

export const scheduleRouter = Router();

scheduleRouter.use(requireAuth);

scheduleRouter.get('/', validate(termSchema, 'query'), asyncHandler(async (req, res) => {
  const term = (req.query as { term?: string }).term;
  res.json(await scheduleService.getSchedule(req.user!.studentId, term));
}));
