import { randomUUID } from 'node:crypto';
import { db } from '../../db.js';
import type { Course } from '../../types.js';

interface CourseRow {
  id: string;
  user_id: string;
  term: string;
  name: string;
  teacher: string;
  location: string;
  day_of_week: number;
  start_period: number;
  end_period: number;
  weeks: string;
}

function toCourse(row: CourseRow): Course {
  return {
    id: row.id,
    name: row.name,
    teacher: row.teacher,
    location: row.location,
    dayOfWeek: row.day_of_week,
    startPeriod: row.start_period,
    endPeriod: row.end_period,
    weeks: row.weeks,
    term: row.term,
  };
}

export interface CourseInput {
  name: string;
  teacher?: string;
  location?: string;
  dayOfWeek: number;
  startPeriod: number;
  endPeriod: number;
  weeks?: string;
}

export const courseRepository = {
  findByUserAndTerm(userId: string, term: string): Course[] {
    const rows = db.prepare(
      'SELECT * FROM user_courses WHERE user_id = ? AND term = ? ORDER BY day_of_week, start_period',
    ).all(userId, term) as CourseRow[];
    return rows.map(toCourse);
  },

  countByUserAndTerm(userId: string, term: string): number {
    const row = db.prepare(
      'SELECT COUNT(*) AS n FROM user_courses WHERE user_id = ? AND term = ?',
    ).get(userId, term) as { n: number };
    return row.n;
  },

  replaceForUserAndTerm(userId: string, term: string, courses: CourseInput[]): Course[] {
    const insert = db.prepare(`
      INSERT INTO user_courses
        (id, user_id, term, name, teacher, location, day_of_week, start_period, end_period, weeks)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const replace = db.transaction(() => {
      db.prepare('DELETE FROM user_courses WHERE user_id = ? AND term = ?').run(userId, term);
      for (const c of courses) {
        insert.run(
          randomUUID(), userId, term, c.name, c.teacher ?? '', c.location ?? '',
          c.dayOfWeek, c.startPeriod, c.endPeriod, c.weeks ?? '',
        );
      }
    });
    replace();
    return this.findByUserAndTerm(userId, term);
  },

  clearByUserAndTerm(userId: string, term: string): number {
    return db.prepare('DELETE FROM user_courses WHERE user_id = ? AND term = ?').run(userId, term).changes;
  },
};
