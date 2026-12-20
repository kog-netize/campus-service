import { getAcademicGateway } from '../../academic/index.js';
import type { Classroom, EmptyClassroomQuery } from '../../types.js';
import { currentTerm } from '../schedule/schema.js';

export const classroomService = {
  async findEmpty(query: Omit<EmptyClassroomQuery, 'term'> & { term?: string }): Promise<{
    query: EmptyClassroomQuery;
    rooms: Classroom[];
  }> {
    const resolved: EmptyClassroomQuery = { ...query, term: query.term ?? currentTerm() };
    const rooms = await getAcademicGateway().getEmptyClassrooms(resolved);
    return { query: resolved, rooms };
  },
};
