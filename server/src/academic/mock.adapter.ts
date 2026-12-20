import type { AcademicGateway } from './gateway.js';
import type { Classroom, Course, EmptyClassroomQuery } from '../types.js';

const COURSE_POOL = [
  { name: '高等数学（二）', teacher: '张明远', location: '教三-401', startPeriod: 1, endPeriod: 2 },
  { name: '数据结构与算法', teacher: '李文静', location: '信息楼-305', startPeriod: 3, endPeriod: 4 },
  { name: '大学英语（三）', teacher: 'Emily Chen', location: '外语楼-202', startPeriod: 5, endPeriod: 6 },
  { name: '计算机网络', teacher: '王建国', location: '信息楼-410', startPeriod: 1, endPeriod: 2 },
  { name: '马克思主义基本原理', teacher: '赵雪', location: '文科楼-108', startPeriod: 3, endPeriod: 4 },
  { name: '操作系统', teacher: '陈志强', location: '信息楼-302', startPeriod: 7, endPeriod: 8 },
  { name: '概率论与数理统计', teacher: '刘芳', location: '教三-512', startPeriod: 5, endPeriod: 6 },
  { name: '体育（篮球）', teacher: '周涛', location: '体育馆-1', startPeriod: 7, endPeriod: 8 },
];

const BUILDINGS = ['教三', '信息楼', '文科楼', '外语楼', '理科楼'];

/** 由学号派生稳定伪随机序列，保证同一学号每次看到相同课表 */
function seedOf(value: string): number {
  let h = 0;
  for (let i = 0; i < value.length; i++) h = (h * 31 + value.charCodeAt(i)) >>> 0;
  return h;
}

export class MockAcademicAdapter implements AcademicGateway {
  async authenticate(studentId: string, password: string): Promise<{ name: string } | null> {
    // Mock 规则：任意 8-12 位数字学号 + 长度 >= 6 的密码即可通过
    if (!/^\d{8,12}$/.test(studentId) || password.length < 6) return null;
    return { name: `同学${studentId.slice(-4)}` };
  }

  async getSchedule(studentId: string, term: string): Promise<Course[]> {
    const seed = seedOf(studentId + term);
    const count = 5 + (seed % 3);
    const courses: Course[] = [];
    for (let i = 0; i < count; i++) {
      const template = COURSE_POOL[(seed + i * 3) % COURSE_POOL.length];
      courses.push({
        id: `${term}-${studentId}-${i}`,
        name: template.name,
        teacher: template.teacher,
        location: template.location,
        dayOfWeek: ((seed + i) % 5) + 1,
        startPeriod: template.startPeriod,
        endPeriod: template.endPeriod,
        weeks: i % 2 === 0 ? '1-16周' : '1-8周',
        term,
      });
    }
    return courses;
  }

  async getEmptyClassrooms(query: EmptyClassroomQuery): Promise<Classroom[]> {
    const seed = seedOf(`${query.term}-${query.dayOfWeek}-${query.period}-${query.building ?? ''}`);
    const buildings = query.building ? [query.building] : BUILDINGS;
    const rooms: Classroom[] = [];
    for (const building of buildings) {
      const count = 3 + (seed % 4);
      for (let i = 0; i < count; i++) {
        const roomNo = 101 + ((seed + i * 7) % 20) * 2;
        rooms.push({
          building,
          room: `${building}-${roomNo}`,
          capacity: 40 + ((seed + i) % 4) * 20,
          type: roomNo % 3 === 0 ? '多媒体' : '普通',
        });
      }
    }
    return rooms;
  }
}
