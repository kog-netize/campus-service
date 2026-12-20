import { scheduleService } from '../schedule/service.js';
import { classroomService } from '../classroom/service.js';
import { currentTerm } from '../schedule/schema.js';
import { config } from '../../config.js';
import type { Course } from '../../types.js';

/** 工具执行上下文：当前登录用户 */
export interface ToolContext {
  userId: string;
  studentId: string;
}

/** OpenAI 兼容的 function calling 工具定义（会随请求发给大模型） */
export const TOOL_DEFINITIONS = [
  {
    type: 'function' as const,
    function: {
      name: 'get_current_context',
      description:
        '获取当前日期、星期、学期与教学周。当用户提到"今天""明天""这周""下周"等相对时间，或需要判断当前教学周时必须先调用本工具。',
      parameters: { type: 'object', properties: {}, required: [] },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'query_schedule',
      description:
        '查询当前登录学生的课表，返回课程名、星期、节次、教室、教师、周次。可按星期和教学周过滤。用于回答"我周三有什么课""这周哪天满课""某门课在哪上"等问题。日期格式：dayOfWeek 1=周一 … 7=周日。',
      parameters: {
        type: 'object',
        properties: {
          dayOfWeek: {
            type: 'integer', minimum: 1, maximum: 7,
            description: '只查该星期的课，1=周一，7=周日。不传则查全部。',
          },
          week: {
            type: 'integer', minimum: 1, maximum: 30,
            description: '只查该教学周有课的科目。课表周次含单双周、分段周次，工具会自动判断。不传则不过滤周次。',
          },
          term: {
            type: 'string',
            description: '学期，格式 2026-2027-1。不传则使用当前学期。',
          },
        },
        required: [],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'query_empty_classrooms',
      description:
        '查询指定星期与节次的空闲教室，返回楼栋、教室号、容量、类型。用于回答"明天第3节哪间教室空着""去哪上自习"等问题。',
      parameters: {
        type: 'object',
        properties: {
          dayOfWeek: { type: 'integer', minimum: 1, maximum: 7, description: '星期，1=周一，7=周日' },
          period: { type: 'integer', minimum: 1, maximum: 12, description: '节次，如 3 表示第3节' },
          building: { type: 'string', description: '限定楼栋，如"信息楼"。不传则查全部楼栋。' },
          term: { type: 'string', description: '学期，格式 2026-2027-1。不传则使用当前学期。' },
        },
        required: ['dayOfWeek', 'period'],
      },
    },
  },
];

const DAY_CN = ['一', '二', '三', '四', '五', '六', '日'];

/** 解析正方导出的周次字段，返回"有课的教学周"集合（与前端 weekUtils.ts 同一套规则） */
function parseWeeks(weeks?: string): Set<number> {
  const result = new Set<number>();
  if (!weeks || !weeks.trim()) return result;
  for (const rawPart of weeks.split(/[;；]/)) {
    const part = rawPart.trim();
    if (!part) continue;
    const evenOnly = /双周/.test(part);
    const oddOnly = /单周/.test(part);
    const cleaned = part.replace(/单周|双周|每周|周/g, '').replace(/\s/g, '');
    const rangeRe = /(\d+)\s*[-~—－至]\s*(\d+)/g;
    let m: RegExpExecArray | null;
    while ((m = rangeRe.exec(cleaned)) !== null) {
      let a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      if (a > b) [a, b] = [b, a];
      for (let w = a; w <= b; w++) {
        if (evenOnly && w % 2 !== 0) continue;
        if (oddOnly && w % 2 === 0) continue;
        result.add(w);
      }
    }
    const rest = cleaned.replace(/(\d+)\s*[-~—－至]\s*(\d+)/g, '');
    const numRe = /\d+/g;
    let n: RegExpExecArray | null;
    while ((n = numRe.exec(rest)) !== null) {
      const w = parseInt(n[0], 10);
      if (evenOnly && w % 2 !== 0) continue;
      if (oddOnly && w % 2 === 0) continue;
      result.add(w);
    }
  }
  return result;
}

function activeInWeek(weeks: string | undefined, week: number): boolean {
  if (!weeks || !weeks.trim()) return true;
  const set = parseWeeks(weeks);
  return set.size === 0 ? true : set.has(week);
}

/** 由学期起始日推算教学周；未配置时返回 null，不臆造 */
function currentTeachingWeek(): number | null {
  const start = process.env.TERM_START_DATE;
  if (!start) return null;
  const t = Date.parse(start + 'T00:00:00+08:00');
  if (Number.isNaN(t)) return null;
  const diff = Date.now() - t;
  const week = Math.floor(diff / (7 * 24 * 3600 * 1000)) + 1;
  return week >= 1 && week <= 30 ? week : null;
}

/** 精简课程对象，控制发给大模型的 token 量 */
function brief(c: Course) {
  return {
    课程: c.name,
    星期: `周${DAY_CN[c.dayOfWeek - 1] ?? '?'}`,
    节次: `第${c.startPeriod}-${c.endPeriod}节`,
    教室: c.location || '未填写',
    教师: c.teacher || '未填写',
    周次: c.weeks || '全周',
  };
}

/** 执行单个工具，返回结构化结果（既回传给大模型，也用于前端展示调用轨迹） */
export async function executeTool(
  name: string,
  args: Record<string, unknown>,
  ctx: ToolContext,
): Promise<unknown> {
  switch (name) {
    case 'get_current_context': {
      const now = new Date(Date.now() + 8 * 3600 * 1000); // 统一北京时间
      const iso = now.toISOString();
      const jsDay = now.getUTCDay(); // 0=周日
      const dayOfWeek = jsDay === 0 ? 7 : jsDay;
      return {
        日期: iso.slice(0, 10),
        星期: `周${DAY_CN[dayOfWeek - 1]}`,
        dayOfWeek,
        学期: currentTerm(),
        教学周: currentTeachingWeek(),
        说明: currentTeachingWeek() === null
          ? '未配置 TERM_START_DATE，教学周未知；涉及"这周"的问题请向用户确认或查询全部周次。'
          : `当前为第 ${currentTeachingWeek()} 教学周`,
      };
    }

    case 'query_schedule': {
      const term = typeof args.term === 'string' ? args.term : undefined;
      const result = await scheduleService.getSchedule(ctx.userId, ctx.studentId, term);
      const day = typeof args.dayOfWeek === 'number' ? args.dayOfWeek : undefined;
      const week = typeof args.week === 'number' ? args.week : undefined;
      let courses = result.courses;
      if (day) courses = courses.filter((c) => c.dayOfWeek === day);
      if (week) courses = courses.filter((c) => activeInWeek(c.weeks, week));
      return {
        学期: result.term,
        数据来源: result.source === 'imported' ? '已导入课表' : '教务模拟数据',
        过滤条件: { 星期: day ? `周${DAY_CN[day - 1]}` : '全部', 教学周: week ?? '全部' },
        共几条: courses.length,
        课程: courses.slice(0, 30).map(brief),
        ...(courses.length > 30 ? { 提示: '结果超过 30 条已截断，请缩小查询范围' } : {}),
      };
    }

    case 'query_empty_classrooms': {
      const day = Number(args.dayOfWeek);
      const period = Number(args.period);
      if (!Number.isInteger(day) || day < 1 || day > 7) return { 错误: 'dayOfWeek 必须是 1-7' };
      if (!Number.isInteger(period) || period < 1 || period > 12) return { 错误: 'period 必须是 1-12' };
      const result = await classroomService.findEmpty({
        dayOfWeek: day,
        period,
        building: typeof args.building === 'string' && args.building ? args.building : undefined,
        term: typeof args.term === 'string' ? args.term : undefined,
      });
      return {
        查询条件: { 星期: `周${DAY_CN[day - 1]}`, 节次: `第${period}节`, 楼栋: result.query.building ?? '全部', 学期: result.query.term },
        共几间: result.rooms.length,
        空教室: result.rooms.slice(0, 20).map((r) => ({ 楼栋: r.building, 教室: r.room, 容量: r.capacity, 类型: r.type })),
        数据来源: config.ACADEMIC_ADAPTER === 'mock' ? '教务模拟数据' : '教务网关',
      };
    }

    default:
      return { 错误: `未知工具 ${name}` };
  }
}
