import { getAcademicGateway } from '../../academic/index.js';
import type { Course } from '../../types.js';
import { currentTerm } from './schema.js';

export const scheduleService = {
  async getSchedule(studentId: string, term?: string): Promise<{ term: string; courses: Course[] }> {
    const resolvedTerm = term ?? currentTerm();
    const courses = await getAcademicGateway().getSchedule(studentId, resolvedTerm);
    return { term: resolvedTerm, courses };
  },
};
