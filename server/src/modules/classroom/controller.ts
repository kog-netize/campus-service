import { Router } from 'express';
import { asyncHandler } from '../../middleware/asyncHandler.js';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { classroomService } from './service.js';
import { emptyClassroomSchema } from './schema.js';

export const classroomRouter = Router();

classroomRouter.use(requireAuth);

classroomRouter.get('/empty', validate(emptyClassroomSchema, 'query'), asyncHandler(async (req, res) => {
  const q = req.query as unknown as {
    building?: string;
    dayOfWeek: number;
    period: number;
    term?: string;
  };
  res.json(await classroomService.findEmpty(q));
}));
