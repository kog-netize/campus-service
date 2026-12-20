import type { Course } from './types';

export interface ParsedCourse {
  name: string;
  teacher: string;
  location: string;
  dayOfWeek: number;
  startPeriod: number;
  endPeriod: number;
  weeks: string;
}

const WEEK_MAP: Record<string, number> = {
  一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 7, 天: 7,
  1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7,
};
const CN_NUM: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 十一: 11, 十二: 12 };

function parsePeriod(s: string): number | null {
  const n = s.trim();
  if (/^\d+$/.test(n)) return Number(n);
  if (CN_NUM[n]) return CN_NUM[n];
  return null;
}

function parseDay(s: string): number | null {
  const m = s.match(/[一二三四五六日天1-7]/);
  return m ? (WEEK_MAP[m[0]] ?? null) : null;
}

/**
 * 解析从正方教务复制的课表文本。
 * 支持常见行格式，例如：
 *   周一 1-2节 教师语言训练 张伟 教三-101 1-16周
 *   计算机组成原理 星期二 3-4节 李四 A栋205
 *   星期一第5-6节 心理学 王五 教四-301
 * 无法识别的行会被跳过，返回已识别的课程与跳过行数。
 */
export function parseScheduleText(text: string): { courses: ParsedCourse[]; skipped: number } {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const courses: ParsedCourse[] = [];
  let skipped = 0;

  for (const line of lines) {
    // 跳过表头/说明行
    if (/^(星期|节次|周一|时间|课程名|第\s*\d+\s*周)/.test(line) && !/\d+\s*[-~到至]\s*\d+\s*节/.test(line)) {
      skipped++;
      continue;
    }

    // 星期：匹配 "周一" "星期二" "星期三(1)" "星期天" 或 数字前缀
    const dayMatch = line.match(/周([一二三四五六日天1-7])|星期([一二三四五六日天1-7])/);
    const day = dayMatch ? parseDay(dayMatch[1] ?? dayMatch[2]) : null;

    // 节次：匹配 "1-2节" "3-4" "第5-6节" "1~2节" "第7节"
    const periodMatch = line.match(/第?\s*(\d+|[一二三四五六七八九十]+)\s*[-~到至]\s*(\d+|[一二三四五六七八九十]+)\s*节?/)
      ?? line.match(/第\s*(\d+|[一二三四五六七八九十]+)\s*节/);
    let startPeriod: number | null = null;
    let endPeriod: number | null = null;
    if (periodMatch) {
      startPeriod = parsePeriod(periodMatch[1]);
      endPeriod = periodMatch[2] ? parsePeriod(periodMatch[2]) : startPeriod;
    }

    if (day === null || startPeriod === null || endPeriod === null) {
      skipped++;
      continue;
    }

    // 周次：匹配 "1-16周" "1-8周" "单周" "双周"
    const weeksMatch = line.match(/(\d+\s*[-~]\s*\d+\s*周|[单双]周|\d+周)/);
    const weeks = weeksMatch ? weeksMatch[1].replace(/\s/g, '') : '';

    // 去掉星期、节次、周次片段，剩余按空白切分：课程名 教师 教室
    let rest = line
      .replace(/周[一二三四五六日天1-7]|星期[一二三四五六日天1-7]/g, '')
      .replace(/第?\s*(\d+|[一二三四五六七八九十]+)\s*[-~到至]\s*(\d+|[一二三四五六七八九十]+)\s*节?/g, '')
      .replace(/第\s*(\d+|[一二三四五六七八九十]+)\s*节/g, '')
      .replace(/(\d+\s*[-~]\s*\d+\s*周|[单双]周|\d+周)/g, '')
      .replace(/[,，、|｜\t]+/g, ' ')
      .trim();
    const parts = rest.split(/\s+/).filter(Boolean);
    const name = parts[0] ?? '';
    if (!name) {
      skipped++;
      continue;
    }
    // 简单启发：末尾若像教室（含楼/栋/教/A/B/数字+室）则作为教室，中间作为教师
    let teacher = '';
    let location = '';
    const tail = parts.slice(1);
    if (tail.length >= 2 && /[楼栋教室室A-Ea-e]|\d{3,}/.test(tail[tail.length - 1])) {
      location = tail[tail.length - 1];
      teacher = tail.slice(0, -1).join(' ');
    } else if (tail.length === 1) {
      if (/[楼栋教室室A-Ea-e]|\d{3,}/.test(tail[0])) location = tail[0];
      else teacher = tail[0];
    } else if (tail.length > 2) {
      teacher = tail.slice(0, -1).join(' ');
      location = tail[tail.length - 1];
    }

    courses.push({
      name, teacher, location,
      dayOfWeek: day, startPeriod, endPeriod, weeks,
    });
  }

  return { courses, skipped };
}

export function toCourse(parsed: ParsedCourse[], term: string): Course[] {
  return parsed.map((c, i) => ({
    id: `imported-${term}-${i}`,
    name: c.name,
    teacher: c.teacher,
    location: c.location,
    dayOfWeek: c.dayOfWeek,
    startPeriod: c.startPeriod,
    endPeriod: c.endPeriod,
    weeks: c.weeks,
    term,
  }));
}
