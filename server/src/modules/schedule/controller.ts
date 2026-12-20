import { Router } from 'express';
import { asyncHandler } from '../../middleware/asyncHandler.js';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { scheduleService } from './service.js';
import { currentTerm, importScheduleSchema, ocrSchema, termSchema } from './schema.js';
import { recognizeImage, OcrError } from '../../academic/ocr/tencent.js';
import { parseOcrToCourses } from '../../academic/ocr/parseOcr.js';

export const scheduleRouter = Router();

scheduleRouter.use(requireAuth);

scheduleRouter.get('/', validate(termSchema, 'query'), asyncHandler(async (req, res) => {
  const term = (req.query as { term?: string }).term;
  res.json(await scheduleService.getSchedule(req.user!.id, req.user!.studentId, term));
}));

// 导入课表：用提交的数据整体替换该学期课表
scheduleRouter.post('/import', validate(importScheduleSchema, 'body'), asyncHandler(async (req, res) => {
  const { term, courses } = req.body as { term: string; courses: never[] };
  res.json(scheduleService.importSchedule(req.user!.id, term, courses));
}));

// 清空已导入课表，恢复为教务网关数据
scheduleRouter.delete('/import', validate(termSchema, 'query'), asyncHandler(async (req, res) => {
  const term = (req.query as { term?: string }).term ?? currentTerm();
  res.json(scheduleService.clearImported(req.user!.id, term));
}));

// 照片识别课表：OCR 识别后按表格聚类，返回可编辑的课程草稿（不落库）
scheduleRouter.post('/ocr', validate(ocrSchema, 'body'), asyncHandler(async (req, res) => {
  const { image, width, height } = req.body as { image: string; width?: number; height?: number };
  const base64 = image.includes(',') ? image.slice(image.indexOf(',') + 1) : image;
  let lines;
  try {
    lines = await recognizeImage(base64);
  } catch (e) {
    if (e instanceof OcrError) {
      res.status(e.code === 'OCR_NOT_CONFIGURED' ? 503 : 502).json({
        error: { code: e.code, message: e.message },
      });
      return;
    }
    throw e;
  }
  const result = parseOcrToCourses(lines, width ?? 1768, height ?? 841);
  res.json(result);
}));
