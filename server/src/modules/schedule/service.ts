import { getAcademicGateway } from '../../academic/index.js';
import type { Course } from '../../types.js';
import { currentTerm } from './schema.js';
import { courseRepository, type CourseInput } from './repository.js';

export const scheduleService = {
  async getSchedule(
    userId: string,
    studentId: string,
    term?: string,
  ): Promise<{ term: string; courses: Course[]; source: 'imported' | 'gateway' }> {
    const resolvedTerm = term ?? currentTerm();

    // 优先读用户自己导入的课表
    const imported = courseRepository.findByUserAndTerm(userId, resolvedTerm);
    if (imported.length > 0) {
      return { term: resolvedTerm, courses: imported, source: 'imported' };
    }

    // 未导入时回退到教务网关（当前为 Mock 适配器）
    const courses = await getAcademicGateway().getSchedule(studentId, resolvedTerm);
    return { term: resolvedTerm, courses, source: 'gateway' };
  },

  importSchedule(
    userId: string,
    term: string,
    courses: CourseInput[],
  ): { term: string; courses: Course[]; source: 'imported' } {
    const saved = courseRepository.replaceForUserAndTerm(userId, term, courses);
    return { term, courses: saved, source: 'imported' };
  },

  clearImported(userId: string, term: string): { term: string; cleared: number } {
    return { term, cleared: courseRepository.clearByUserAndTerm(userId, term) };
  },
};
