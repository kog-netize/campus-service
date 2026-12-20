import type { OcrLine } from './tencent.js';
import type { CourseInput } from '../../modules/schedule/repository.js';

const CN_NUM: Record<string, number> = {
  一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 十一: 11, 十二: 12,
};
const DAY_MAP: Record<string, number> = {
  一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 7, 天: 7,
  1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7,
};

interface Cell {
  day: number;
  row: number;
  lines: OcrLine[];
}

function parseNum(token: string): number | null {
  const t = token.trim();
  if (/^\d+$/.test(t)) return Number(t);
  return CN_NUM[t] ?? null;
}

/** 从周次行里解析节次，如 "1-8周 (第一,二节)" -> {start:1,end:2}。失败返回 null。 */
function parsePeriodRange(text: string): { start: number; end: number } | null {
  const m = text.match(/第?\s*([一二三四五六七八九十]+|\d+)\s*[,，、~\-到至]\s*([一二三四五六七八九十]+|\d+)\s*节/);
  if (m) {
    const a = parseNum(m[1]);
    const b = parseNum(m[2]);
    if (a && b) return { start: Math.min(a, b), end: Math.max(a, b) };
  }
  const single = text.match(/第\s*([一二三四五六七八九十]+|\d+)\s*节/);
  if (single) {
    const a = parseNum(single[1]);
    if (a) return { start: a, end: a };
  }
  return null;
}

/** 找出星期表头的列中心（x 坐标），返回长度 7 的数组（1..7），找不到则为 null。 */
function detectDayColumns(lines: OcrLine[], width: number): number[] | null {
  const candidates: { day: number; x: number }[] = [];
  for (const line of lines) {
    const t = line.text.replace(/\s/g, '');
    if (t.length > 5) continue;
    const m = t.match(/(?:星期|周)?([一二三四五六日天1-7])/);
    if (!m) continue;
    // 表头通常是独立的短文本；含"星期""周"或恰好是单个字
    if (/星期|周/.test(t) || t.length <= 2) {
      candidates.push({ day: DAY_MAP[m[1]], x: line.x });
    }
  }
  // 每天取一个代表（去掉重复），再按 x 排序
  const byDay = new Map<number, number>();
  for (const c of candidates) {
    if (!byDay.has(c.day)) byDay.set(c.day, c.x);
  }
  if (byDay.size >= 5) {
    const sorted = [...byDay.entries()].sort((a, b) => a[1] - b[1]);
    return sorted.map(([, x]) => x);
  }
  // 兜底：均分。左侧约 7% 为节次列，其余 7 等分
  const left = width * 0.07;
  const colW = (width - left) / 7;
  return Array.from({ length: 7 }, (_, i) => left + colW * (i + 0.5));
}

/** 找出节次行锚点（y 坐标）。返回每个大节的 y 中心。 */
function detectRowAnchors(lines: OcrLine[], height: number): number[] {
  const ys: number[] = [];
  for (const line of lines) {
    const t = line.text.replace(/\s/g, '');
    if (/第\s*\d+\s*[-~到]\s*\d+\s*节/.test(t) || /^\d{2}:\d{2}-\d{2}:\d{2}$/.test(t)) {
      ys.push(line.y);
    }
  }
  if (ys.length >= 3) {
    // 去重：相近 y 合并
    ys.sort((a, b) => a - b);
    const merged: number[] = [];
    for (const y of ys) {
      if (merged.length === 0 || y - merged[merged.length - 1] > height * 0.03) merged.push(y);
    }
    if (merged.length >= 3) return merged;
  }
  // 兜底：默认 5 个大节
  const top = height * 0.08;
  const usable = height * 0.88;
  return Array.from({ length: 5 }, (_, i) => top + (usable / 5) * (i + 0.5));
}

function nearestIndex(value: number, centers: number[]): number {
  let best = 0;
  let dist = Infinity;
  for (let i = 0; i < centers.length; i++) {
    const d = Math.abs(value - centers[i]);
    if (d < dist) { dist = d; best = i; }
  }
  return best;
}

/** 判断文字行是否是无用噪声（表头、节次标签、页码等）。 */
function isNoise(text: string): boolean {
  const t = text.replace(/\s/g, '');
  if (!t) return true;
  return /^(数据来源|节次|星期|课程名|时间|节|周次|刷新|导出|导入|留空|当前学期|第?\d+-\d+节|\d{2}:\d{2}-\d{2}:\d{2}|共\d+门|202\d|星期[一二三四五六日天])$/.test(t);
}

/** 解析单个格子内的一组文字行，生成 0..N 门课程。 */
function parseCell(cell: Cell): CourseInput[] {
  const rows = [...cell.lines].sort((a, b) => a.y - b.y).map((l) => l.text.trim()).filter(Boolean);
  const courses: CourseInput[] = [];
  let group: string[] = [];

  const flush = () => {
    if (group.length === 0) return;
    const course = parseGroup(group, cell.day, cell.row);
    if (course) courses.push(course);
    group = [];
  };

  for (const t of rows) {
    // 周次行意味着上一门课结束、一门新课开始
    if (/周/.test(t) && /\d|单|双|第/.test(t)) {
      flush();
      group.push(t);
    } else {
      group.push(t);
    }
  }
  flush();
  return courses;
}

/** 从一组文字里提取课程名、周次、教室、教师。 */
function parseGroup(group: string[], day: number, row: number): CourseInput | null {
  let name = '';
  let weeks = '';
  let location = '';
  let teacher = '';
  let period: { start: number; end: number } | null = null;

  for (const raw of group) {
    const t = raw.replace(/\s+/g, ' ').trim();
    if (!t) continue;
    const weekMatch = t.match(/(\d+\s*[-~]\s*\d+\s*周|\d+\s*周|单周|双周|第?\d+-\d+周)/);
    if (weekMatch) weeks = weekMatch[1].replace(/\s/g, '');
    const pr = parsePeriodRange(t);
    if (pr) period = pr;
    // 教室：含 (HDxxxx) 或 楼/室/河/实验/教
    if (/HD[A-Z0-9]+|[楼室河]|实验|教[一二三四五六七八九十A-E]/.test(t)) {
      location = location || t.replace(/[（(].*?[）)]/g, '').trim() || t;
    }
    // 班级行含"班"和"人"，忽略
    if (/班|人/.test(t)) continue;
    if (/^\d|周|节/.test(t)) continue;
    if (!name && /[\u4e00-\u9fa5A-Za-z]/.test(t) && t.length >= 2 && t.length <= 40) name = t;
    else if (name && !teacher && /^[\u4e00-\u9fa5·]{2,6}$/.test(t)) teacher = t;
  }

  if (!name) {
    // 整组没有课程名（可能全是周次/教室），取第一行兜底
    name = group[0]?.replace(/\s/g, '').slice(0, 30) ?? '';
  }
  if (!name) return null;

  // 节次：优先周次行里的节次，否则按大节推断（第 row 个大节 -> 2row-1, 2row）
  const start = period?.start ?? row * 2 - 1;
  const end = period?.end ?? row * 2;
  return {
    name: name.slice(0, 80),
    teacher: teacher.slice(0, 60),
    location: location.slice(0, 60),
    dayOfWeek: day,
    startPeriod: Math.min(start, 12),
    endPeriod: Math.min(Math.max(end, start), 12),
    weeks: weeks.slice(0, 40),
  };
}

export interface OcrParseResult {
  courses: CourseInput[];
  rawLines: string[];
}

/**
 * 把 OCR 文字行按表格行列聚类并解析为课程。
 * width/height 为图片像素尺寸，用于表头缺失时的均分兜底。
 */
export function parseOcrToCourses(lines: OcrLine[], width: number, height: number): OcrParseResult {
  const dayCols = detectDayColumns(lines, width);
  const rowAnchors = detectRowAnchors(lines, height);
  const cells = new Map<string, Cell>();

  for (const line of lines) {
    if (isNoise(line.text)) continue;
    // 表头文字不进格子
    const t = line.text.replace(/\s/g, '');
    if (/^(星期|周)[一二三四五六日天1-7]$/.test(t)) continue;
    const day = nearestIndex(line.x, dayCols!) + 1;
    const row = nearestIndex(line.y, rowAnchors);
    const key = `${day}-${row}`;
    if (!cells.has(key)) cells.set(key, { day, row, lines: [] });
    cells.get(key)!.lines.push(line);
  }

  const courses: CourseInput[] = [];
  for (const cell of cells.values()) {
    courses.push(...parseCell(cell));
  }
  return {
    courses,
    rawLines: lines.map((l) => l.text).filter(Boolean),
  };
}
