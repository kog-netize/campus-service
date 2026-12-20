import { api } from './client';
import type { AuthResponse, Classroom, Course } from '../types';

export const authApi = {
  login: (studentId: string, password: string) =>
    api.post<AuthResponse>('/api/auth/login', { studentId, password }, { skipAuth: true }),
  register: (studentId: string, password: string) =>
    api.post<AuthResponse>('/api/auth/register', { studentId, password }, { skipAuth: true }),
  logout: () => api.post<void>('/api/auth/logout'),
};

export interface ScheduleResult {
  term: string;
  courses: Course[];
}
export const getSchedule = (term?: string) =>
  api.get<ScheduleResult>(`/api/schedule${term ? `?term=${encodeURIComponent(term)}` : ''}`);

export interface EmptyClassroomResult {
  query: { building?: string; dayOfWeek: number; period: number; term: string };
  rooms: Classroom[];
}
export interface EmptyClassroomParams {
  building?: string;
  dayOfWeek: number;
  period: number;
  term?: string;
}
export const getEmptyClassrooms = (params: EmptyClassroomParams) => {
  const search = new URLSearchParams();
  if (params.building) search.set('building', params.building);
  search.set('dayOfWeek', String(params.dayOfWeek));
  search.set('period', String(params.period));
  if (params.term) search.set('term', params.term);
  return api.get<EmptyClassroomResult>(`/api/classrooms/empty?${search.toString()}`);
};
