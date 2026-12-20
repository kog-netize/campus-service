export type Role = 'student' | 'admin';

export interface AuthUser {
  id: string;
  studentId: string;
  name: string;
  role: Role;
}

export interface Course {
  id: string;
  name: string;
  teacher: string;
  location: string;
  dayOfWeek: number;   // 1-7，周一为 1
  startPeriod: number; // 第几节开始
  endPeriod: number;   // 第几节结束
  weeks: string;       // 如 "1-16周"
  term: string;        // 如 "2026-2027-1"
}

export interface EmptyClassroomQuery {
  building?: string;
  dayOfWeek: number;
  period: number;
  term: string;
}

export interface Classroom {
  building: string;
  room: string;
  capacity: number;
  type: string;
}

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      user?: AuthUser;
    }
  }
}
