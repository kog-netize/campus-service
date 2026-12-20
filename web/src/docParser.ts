import type { ParsedCourse } from './scheduleParser';

/**
 * 文档导入：支持正方教务导出的课表文档。
 * 常见格式：.doc / .rtf（实为 RTF 文本，中文用 \uNNNN 转义），或纯文本二维课表。
 * 全程在浏览器本地解析，不上传服务器。
 */

/** 把 RTF 文本转为可读文本：还原 \uNNNN 中文、处理常见控制字与换行 */
function rtfToText(raw: string): string {
  // 仅当看起来是 RTF 时才解码
  if (!/^\s*\{\\rtf/i.test(raw)) return raw;

  let out = '';
  // 跳过 RTF 控制字/符号，但保留 \uNNNN 与段落/换行标记
  const re = /\\u(-?\d+)\s*\?|\\(par|line|tab|pard|sect|row|cell)\b|\\'([0-9a-fA-F]{2})|\\[a-zA-Z]+\*?(\-[0-9]+)?\s?|\{|\}|[\r\n]+/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    out += raw.slice(last, m.index);
    last = re.lastIndex;
    if (m[1] !== undefined) {
      // \uNNNN：Unicode 码点（负数按 65536 回绕）
      let code = parseInt(m[1], 10);
      if (code < 0) code += 65536;
      out += String.fromCharCode(code);
    } else if (m[2]) {
      // 段落/换行
      if (m[2] === 'par' || m[2] === 'line' || m[2] === 'sect' || m[2] === 'row') out += '\n';
      else if (m[2] === 'tab' || m[2] === 'cell') out += '|';
    } else if (m[3]) {
      // \'xx 十六进制字节：按 latin-1 处理（RBG 编码此路径一般不用）
      out += String.fromCharCode(parseInt(m[3], 16));
    } else if (m[0] === '\n' || m[0] === '\r' || m[0] === '\r\n') {
      // RTF 源码里的物理换行通常无意义，忽略
    } else {
      // 其他控制字、花括号：丢弃
    }
  }
  out += raw.slice(last);
  return out;
}

/**
 * 解析二维课表文本（正方导出格式）。
 * 结构：表头「节次/星期|星期一|...|星期日」，随后每个节次块「第X-Y节\n时间|格1|格2|...|格7」。
 * 每个格内多门课用 ------------ 分隔；每门课 5 行：课程名 / 周次[节次] / [教师] / 班级 / 教室[人数]。
 * 注意 [一,二] 是节次标记，不是星期；星期由列位置决定。
 */
export function parseScheduleDocument(text: string): { courses: ParsedCourse[]; skipped: number; term: string } {
  const content = rtfToText(text);

  // 学期
  const termMatch = content.match(/(\d{4}-\d{4}-[12])/);
  const term = termMatch ? termMatch[1] : '';

  // 节次块起点：第X-Y节 + 时间 + |
  const blockRe = /第(\d+)\s*[-~]\s*(\d+)\s*节\s*\n?\s*\d{1,2}:\d{2}\s*[-~]\s*\d{1,2}:\d{2}\s*\|/g;
  const blocks: { startP: number; endP: number; matchStart: number; contentEnd: number }[] = [];
  let bm: RegExpExecArray | null;
  while ((bm = blockRe.exec(content)) !== null) {
    blocks.push({
      startP: Number(bm[1]),
      endP: Number(bm[2]),
      matchStart: bm.index,
      contentEnd: bm.index + bm[0].length,
    });
  }

  const courses: ParsedCourse[] = [];
  let skipped = 0;

  if (blocks.length === 0) {
    // 不是二维表格，退回逐行解析
    return { courses: parseFlatLines(content), skipped: 0, term };
  }

  for (let bi = 0; bi < blocks.length; bi++) {
    const blk = blocks[bi];
    const bodyEnd = bi + 1 < blocks.length ? blocks[bi + 1].matchStart : content.length;
    const body = content.slice(blk.contentEnd, bodyEnd);
    const cells = body.split('|');
    for (let di = 0; di < 7; di++) {
      const cell = cells[di] ?? '';
      for (const chunk of cell.split('------------')) {
        const lines = chunk.split('\n').map((l) => l.trim()).filter(Boolean);
        if (lines.length < 2) continue;
        // 课程名可能混入 RTF 字体表残留的纯数字前缀（如 "0000110 教师语言训练"），去掉
        const name = lines[0].replace(/^[\d\s]+(?=[\u4e00-\u9fa5A-Za-z])/, '').trim();
        const weeks = lines[1].replace(/\[[^\]]*\]/g, '').trim();
        let teacher = '';
        let location = '';
        for (const l of lines.slice(2)) {
          const tm = l.match(/^\[([^\]]+)\]$/);
          if (tm) teacher = tm[1];
          if (/人\]/.test(l)) location = l.replace(/\[\d+人\]/g, '').trim();
        }
        if (!name) { skipped++; continue; }
        courses.push({
          name,
          teacher,
          location,
          dayOfWeek: di + 1,
          startPeriod: blk.startP,
          endPeriod: blk.endP,
          weeks,
        });
      }
    }
  }

  // 合并同类项：课程名+教师+星期+节次 相同 → 周次、教室合并去重（导入上限 60）
  const merged = new Map<string, ParsedCourse>();
  for (const c of courses) {
    const key = `${c.name}|${c.teacher}|${c.dayOfWeek}|${c.startPeriod}|${c.endPeriod}`;
    const exist = merged.get(key);
    if (!exist) {
      merged.set(key, { ...c, weeks: c.weeks, location: c.location });
    } else {
      const ws = exist.weeks.split(';').filter(Boolean);
      if (c.weeks && !ws.includes(c.weeks)) ws.push(c.weeks);
      exist.weeks = ws.join(';').slice(0, 40);
      const ls = exist.location.split(' / ').filter(Boolean);
      if (c.location && !ls.includes(c.location)) ls.push(c.location);
      exist.location = ls.join(' / ').slice(0, 60);
    }
  }

  return { courses: Array.from(merged.values()), skipped, term };
}

/** 非二维表格时，按「每行一门课」的宽松格式解析 */
function parseFlatLines(content: string): ParsedCourse[] {
  const DAY_MAP: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 7, 天: 7 };
  const out: ParsedCourse[] = [];
  for (const line of content.split(/\r?\n/)) {
    const l = line.trim();
    if (!l) continue;
    const dm = l.match(/周([一二三四五六日天])|星期([一二三四五六日天])/);
    const pm = l.match(/(\d+)\s*[-~]\s*(\d+)\s*节/);
    if (!dm || !pm) continue;
    const day = DAY_MAP[dm[1] ?? dm[2]] ?? 0;
    const parts = l.replace(/周[一二三四五六日天]|星期[一二三四五六日天]/g, '')
      .replace(/\d+\s*[-~]\s*\d+\s*节/g, '').split(/\s+/).filter(Boolean);
    const wm = l.match(/(\d+\s*[-~]\s*\d+\s*周|\d+周)/);
    out.push({
      name: parts[0] ?? '',
      teacher: parts[1] ?? '',
      location: parts[2] ?? '',
      dayOfWeek: day,
      startPeriod: Number(pm[1]),
      endPeriod: Number(pm[2]),
      weeks: wm ? wm[1].replace(/\s/g, '') : '',
    });
  }
  return out;
}

/** 从文件读取文本；支持 .doc/.rtf（按文本+RTF解码）、.txt/.docx（docx 提示另存） */
export async function readDocument(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.docx')) {
    throw new Error('暂不支持 .docx，请在教务系统导出为 .doc/.rtf，或另存为纯文本 .txt 后上传。');
  }
  return await file.text();
}
