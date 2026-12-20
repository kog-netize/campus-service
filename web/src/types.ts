export interface AuthUser {
  id: string;
  studentId: string;
  name: string;
  role: 'student' | 'admin';
}

export interface AuthResponse {
  user: AuthUser;
  accessToken: string;
}

export interface Course {
  id: string;
  name: string;
  teacher: string;
  location: string;
  dayOfWeek: number;
  startPeriod: number;
  endPeriod: number;
  weeks: string;
  term: string;
}

export interface Classroom {
  building: string;
  room: string;
  capacity: number;
  type: string;
}

export interface ApiErrorBody {
  error: { code: string; message: string; requestId?: string };
}

export const DAY_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
