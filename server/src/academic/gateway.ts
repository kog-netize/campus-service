import type { Classroom, Course, EmptyClassroomQuery } from '../types.js';

/**
 * 教务系统统一网关接口。
 * 所有业务层只依赖此接口，不感知底层是 Mock 还是正方教务。
 * 切换真实系统只需实现该接口并在工厂中注册，业务代码零改动。
 */
export interface AcademicGateway {
  /** 校验学号密码，返回学生姓名；凭据无效返回 null */
  authenticate(studentId: string, password: string): Promise<{ name: string } | null>;
  /** 获取指定学期课表 */
  getSchedule(studentId: string, term: string): Promise<Course[]>;
  /** 查询空教室 */
  getEmptyClassrooms(query: EmptyClassroomQuery): Promise<Classroom[]>;
}
