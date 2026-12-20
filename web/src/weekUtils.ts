/**
 * 周次解析：把正方导出的 weeks 字段解析成「在第几周上课」的集合。
 * 支持格式：9-16周 / 1-4;6;8-10;12周 / 11-11周 / 2-14 双周 / 单周 / 中文分号
 */
export function parseWeeks(weeks?: string): Set<number> {
  const result = new Set<number>();
  if (!weeks || !weeks.trim()) return result;

  for (const rawPart of weeks.split(/[;；]/)) {
    const part = rawPart.trim();
    if (!part) continue;

    let evenOnly = false;
    let oddOnly = false;
    if (/双周/.test(part)) evenOnly = true;
    if (/单周/.test(part)) oddOnly = true;

    const cleaned = part.replace(/单周|双周|每周|周/g, '').replace(/\s/g, '');

    const rangeRe = /(\d+)\s*[-~—－至]\s*(\d+)/g;
    let m: RegExpExecArray | null;
    while ((m = rangeRe.exec(cleaned)) !== null) {
      let a = parseInt(m[1], 10);
      let b = parseInt(m[2], 10);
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

/** 某门课在指定周是否有课。无周次信息视为每周都有。 */
export function isActiveInWeek(weeks: string | undefined, week: number): boolean {
  if (!weeks || !weeks.trim()) return true;
  const set = parseWeeks(weeks);
  if (set.size === 0) return true;
  return set.has(week);
}

/** 从所有课程推断最大周数（至少 20） */
export function inferMaxWeek(weeksList: (string | undefined)[]): number {
  let max = 20;
  for (const w of weeksList) {
    for (const n of parseWeeks(w)) if (n > max) max = n;
  }
  return max;
}
