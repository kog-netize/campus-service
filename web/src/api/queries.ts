import { api } from './client';
import type { AuthResponse, Classroom, Course } from '../types';
import type { ParsedCourse } from '../scheduleParser';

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
  source: 'imported' | 'gateway';
}
export const getSchedule = (term?: string) =>
  api.get<ScheduleResult>(`/api/schedule${term ? `?term=${encodeURIComponent(term)}` : ''}`);

export interface ImportResult {
  term: string;
  courses: Course[];
  source: 'imported';
}
export const importSchedule = (term: string, courses: ParsedCourse[]) =>
  api.post<ImportResult>('/api/schedule/import', { term, courses });

export const clearImportedSchedule = (term?: string) =>
  api.delete<{ term: string; cleared: number }>(`/api/schedule/import${term ? `?term=${encodeURIComponent(term)}` : ''}`);

export interface OcrResult {
  courses: ParsedCourse[];
  rawLines: string[];
}
export interface RecognizeOptions {
  width?: number;
  height?: number;
}
export const recognizeScheduleImage = (image: string, options?: RecognizeOptions) =>
  api.post<OcrResult>('/api/schedule/ocr', { image, ...options });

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

export interface AgentToolCall {
  name: string;
  arguments: Record<string, unknown>;
  result: unknown;
}
export interface AgentReply {
  answer: string;
  toolCalls: AgentToolCall[];
  model: string;
  usage: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
  rounds: number;
}
export interface ChatTurn { role: 'user' | 'assistant'; content: string }
export const chatWithAgent = (message: string, history: ChatTurn[] = []) =>
  api.post<AgentReply>('/api/agent/chat', { message, history });
