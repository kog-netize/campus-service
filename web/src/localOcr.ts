import type { ParsedCourse } from './scheduleParser';

export interface OcrLine {
  text: string;
  x: number;
  y: number;
}

const CN_NUM: Record<string, number> = {
  一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 十一: 11, 十二: 12,
};
const DAY_MAP: Record<string, number> = {
  一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 7, 天: 7,
  1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7,
};

function parseNum(token: string): number | null {
  const t = token.trim();
  if (/^\d+$/.test(t)) return Number(t);
  return CN_NUM[t] ?? null;
}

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

function detectDayColumns(lines: OcrLine[], width: number): number[] {
  const byDay = new Map<number, number>();
  for (const line of lines) {
    const t = line.text.replace(/\s/g, '');
    if (t.length > 5) continue;
    const m = t.match(/(?:星期|周)?([一二三四五六日天1-7])/);
    if (!m) continue;
    if (/星期|周/.test(t) || t.length <= 2) {
      const day = DAY_MAP[m[1]];
      if (!byDay.has(day)) byDay.set(day, line.x);
    }
  }
  if (byDay.size >= 5) {
    return [...byDay.entries()].sort((a, b) => a[1] - b[1]).map(([, x]) => x);
  }
  const left = width * 0.07;
  const colW = (width - left) / 7;
  return Array.from({ length: 7 }, (_, i) => left + colW * (i + 0.5));
}

function detectRowAnchors(lines: OcrLine[], height: number): number[] {
  const ys: number[] = [];
  for (const line of lines) {
    const t = line.text.replace(/\s/g, '');
    if (/第\s*\d+\s*[-~到]\s*\d+\s*节/.test(t) || /^\d{2}:\d{2}-\d{2}:\d{2}$/.test(t)) {
      ys.push(line.y);
    }
  }
  if (ys.length >= 3) {
    ys.sort((a, b) => a - b);
    const merged: number[] = [];
    for (const y of ys) {
      if (merged.length === 0 || y - merged[merged.length - 1] > height * 0.03) merged.push(y);
    }
    if (merged.length >= 3) return merged;
  }
  const top = height * 0.08;
  const usable = height * 0.88;
  return Array.from({ length: 5 }, (_, i) => top + (usable / 5) * (i + 0.5));
}

function nearestIndex(value: number, centers: number[]): number {
  let best = 0, dist = Infinity;
  for (let i = 0; i < centers.length; i++) {
    const d = Math.abs(value - centers[i]);
    if (d < dist) { dist = d; best = i; }
  }
  return best;
}

function isNoise(text: string): boolean {
  const t = text.replace(/\s/g, '');
  if (!t) return true;
  return /^(数据来源|节次|星期|课程名|时间|节|周次|刷新|导出|导入|留空|当前学期|第?\d+-\d+节|\d{2}:\d{2}-\d{2}:\d{2}|共\d+门|202\d|星期[一二三四五六日天])$/.test(t);
}

function parseGroup(group: string[], day: number, row: number): ParsedCourse | null {
  let name = '', weeks = '', location = '', teacher = '';
  let period: { start: number; end: number } | null = null;
  for (const raw of group) {
    const t = raw.replace(/\s+/g, ' ').trim();
    if (!t) continue;
    const weekMatch = t.match(/(\d+\s*[-~]\s*\d+\s*周|\d+\s*周|单周|双周|第?\d+-\d+周)/);
    if (weekMatch) weeks = weekMatch[1].replace(/\s/g, '');
    const pr = parsePeriodRange(t);
    if (pr) period = pr;
    if (/HD[A-Z0-9]+|[楼室河]|实验|教[一二三四五六七八九十A-E]/.test(t)) {
      location = location || t.replace(/[（(].*?[）)]/g, '').trim() || t;
    }
    if (/班|人/.test(t)) continue;
    if (/^\d|周|节/.test(t)) continue;
    if (!name && /[\u4e00-\u9fa5A-Za-z]/.test(t) && t.length >= 2 && t.length <= 40) name = t;
    else if (name && !teacher && /^[\u4e00-\u9fa5·]{2,6}$/.test(t)) teacher = t;
  }
  if (!name) name = group[0]?.replace(/\s/g, '').slice(0, 30) ?? '';
  if (!name) return null;
  const start = period?.start ?? row * 2 - 1;
  const end = period?.end ?? row * 2;
  return {
    name: name.slice(0, 80), teacher: teacher.slice(0, 60), location: location.slice(0, 60),
    dayOfWeek: day, startPeriod: Math.min(start, 12),
    endPeriod: Math.min(Math.max(end, start), 12), weeks: weeks.slice(0, 40),
  };
}

function parseCell(lines: OcrLine[], day: number, row: number): ParsedCourse[] {
  const rows = [...lines].sort((a, b) => a.y - b.y).map((l) => l.text.trim()).filter(Boolean);
  const courses: ParsedCourse[] = [];
  let group: string[] = [];
  const flush = () => {
    if (group.length === 0) return;
    const course = parseGroup(group, day, row);
    if (course) courses.push(course);
    group = [];
  };
  for (const t of rows) {
    if (/周/.test(t) && /\d|单|双|第/.test(t)) { flush(); group.push(t); }
    else group.push(t);
  }
  flush();
  return courses;
}

export function parseOcrLines(lines: OcrLine[], width: number, height: number): ParsedCourse[] {
  const dayCols = detectDayColumns(lines, width);
  const rowAnchors = detectRowAnchors(lines, height);
  const cells = new Map<string, OcrLine[]>();
  for (const line of lines) {
    if (isNoise(line.text)) continue;
    const t = line.text.replace(/\s/g, '');
    if (/^(星期|周)[一二三四五六日天1-7]$/.test(t)) continue;
    const day = nearestIndex(line.x, dayCols) + 1;
    const row = nearestIndex(line.y, rowAnchors);
    const key = `${day}-${row}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key)!.push(line);
  }
  const courses: ParsedCourse[] = [];
  for (const [key, cellLines] of cells.entries()) {
    const [day, row] = key.split('-').map(Number);
    courses.push(...parseCell(cellLines, day, row));
  }
  return courses;
}

/** 调用浏览器本地 Tesseract.js 识别图片，返回带坐标的文字行。 */
export async function recognizeLocal(
  image: string,
  onProgress?: (p: number, status: string) => void,
): Promise<{ lines: OcrLine[]; width: number; height: number }> {
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('chi_sim', 1, {
    langPath: '/tesseract/langs',
    workerPath: '/tesseract/worker.min.js',
    corePath: '/tesseract/core',
    gzip: true,
    workerBlobURL: false,
    logger: (m) => {
      if (m.status === 'recognizing text' && onProgress) onProgress(m.progress, m.status);
    },
  });
  try {
    const { data } = await worker.recognize(image);
    const lines: OcrLine[] = [];
    const blocks = (data as any).blocks ?? [];
    for (const block of blocks) {
      for (const para of block.paragraphs ?? []) {
        for (const line of para.lines ?? []) {
          const text = (line.text ?? '').trim();
          if (!text) continue;
          const words = line.words ?? [];
          if (words.length === 0) continue;
          const x0 = Math.min(...words.map((w: any) => w.bbox.x0));
          const x1 = Math.max(...words.map((w: any) => w.bbox.x1));
          const y0 = Math.min(...words.map((w: any) => w.bbox.y0));
          const y1 = Math.max(...words.map((w: any) => w.bbox.y1));
          lines.push({ text, x: (x0 + x1) / 2, y: (y0 + y1) / 2 });
        }
      }
    }
    const page = data as any;
    return { lines, width: page.width ?? 1768, height: page.height ?? 841 };
  } finally {
    await worker.terminate();
  }
}
