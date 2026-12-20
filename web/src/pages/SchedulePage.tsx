import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  clearImportedSchedule,
  getSchedule,
  importSchedule,
} from '../api/queries';
import { DAY_LABELS, type Course } from '../types';
import { parseScheduleText, type ParsedCourse } from '../scheduleParser';
import { recognizeLocal, parseOcrLines } from '../localOcr';
import { parseScheduleDocument, readDocument } from '../docParser';
import { isActiveInWeek, inferMaxWeek } from '../weekUtils';

const PERIODS = Array.from({ length: 12 }, (_, i) => i + 1);

type ImportTab = 'text' | 'photo' | 'doc';

export default function SchedulePage() {
  const [term, setTerm] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [tab, setTab] = useState<ImportTab>('text');

  // 文本导入状态
  const [rawText, setRawText] = useState('');

  // 照片导入状态
  const [imagePreview, setImagePreview] = useState('');
  const [recognizing, setRecognizing] = useState(false);
  const [recognizeProgress, setRecognizeProgress] = useState(0);
  const [rawLines, setRawLines] = useState<string[]>([]);

  // 文档导入状态
  const [docName, setDocName] = useState('');
  const [docTerm, setDocTerm] = useState('');
  const docInputRef = useRef<HTMLInputElement>(null);

  // 按周切换：0 表示「全部周」
  const [selectedWeek, setSelectedWeek] = useState(0);

  // 共用的可编辑预览
  const [parsed, setParsed] = useState<ParsedCourse[] | null>(null);
  const [skipped, setSkipped] = useState(0);
  const [importError, setImportError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['schedule', term],
    queryFn: () => getSchedule(term || undefined),
  });

  const importMutation = useMutation({
    mutationFn: () => {
      const targetTerm = docTerm || data?.term || term || '2026-2027-1';
      return importSchedule(targetTerm, parsed ?? []).then((res) => ({ ...res, targetTerm }));
    },
    onSuccess: (res) => {
      // 导入后自动切到导入所用的学期，避免页面查另一个学期导致“看不到/日期对不上”
      setTerm(res.targetTerm);
      queryClient.invalidateQueries({ queryKey: ['schedule'] });
      resetImport();
    },
    onError: (e) => setImportError((e as Error).message),
  });

  const clearMutation = useMutation({
    mutationFn: () => clearImportedSchedule(data?.term),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['schedule'] }),
  });

  const allCourses = data?.courses ?? [];
  const isImported = data?.source === 'imported';
  const maxWeek = inferMaxWeek(allCourses.map((c) => c.weeks));
  // 按周过滤：选「全部周」时显示所有课，否则只显示该周有课的
  const courses = selectedWeek === 0
    ? allCourses
    : allCourses.filter((c) => isActiveInWeek(c.weeks, selectedWeek));
  const weekCourseCount = courses.length;

  const resetImport = () => {
    setShowImport(false);
    setRawText('');
    setImagePreview('');
    setRawLines([]);
    setDocName('');
    setDocTerm('');
    setParsed(null);
    setSkipped(0);
    setImportError('');
  };

  const handleParseText = () => {
    const result = parseScheduleText(rawText);
    setParsed(result.courses);
    setSkipped(result.skipped);
    setImportError('');
  };

  const handleSelectImage = (file?: File) => {
    if (!file) return;
    setImportError('');
    if (!file.type.startsWith('image/')) {
      setImportError('请选择图片文件');
      return;
    }
    setParsed(null);
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      setImagePreview(dataUrl);
      const img = new Image();
      img.onload = () => {
        // 大图等比压缩到宽 1600，减少本地识别耗时
        const maxW = 1600;
        const scale = img.naturalWidth > maxW ? maxW / img.naturalWidth : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.naturalWidth * scale);
        canvas.height = Math.round(img.naturalHeight * scale);
        canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
        setImagePreview(canvas.toDataURL('image/jpeg', 0.9));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleRecognize = async () => {
    if (!imagePreview) return;
    setRecognizing(true);
    setRecognizeProgress(0);
    setImportError('');
    try {
      const { lines, width, height } = await recognizeLocal(imagePreview, (p) => setRecognizeProgress(p));
      const courses = parseOcrLines(lines, width, height);
      setParsed(courses);
      setRawLines(lines.map((l) => l.text));
      setSkipped(0);
      if (courses.length === 0) {
        setImportError('没有从照片中识别出课程，请换一张更清晰的截图，或用文字粘贴导入。');
      }
    } catch (e) {
      setImportError('识别失败：' + (e as Error).message);
    } finally {
      setRecognizing(false);
    }
  };

  const handleSelectDoc = async (file?: File) => {
    if (!file) return;
    setImportError('');
    setParsed(null);
    try {
      const text = await readDocument(file);
      const result = parseScheduleDocument(text);
      setDocName(file.name);
      setDocTerm(result.term);
      setParsed(result.courses);
      setSkipped(result.skipped);
      setRawLines([]);
      if (result.courses.length === 0) {
        setImportError('没有从文档中解析出课程。请确认这是正方教务导出的课表文档（.doc/.rtf），或改用文字粘贴导入。');
      }
    } catch (e) {
      setImportError((e as Error).message);
    }
  };

  const updateCourse = (index: number, field: keyof ParsedCourse, value: string | number) => {
    setParsed((prev) => {
      if (!prev) return prev;
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const removeCourse = (index: number) => {
    setParsed((prev) => prev?.filter((_, i) => i !== index) ?? null);
  };

  return (
    <div>
      <div className="page-head">
        <div>
          <h2>我的课表</h2>
          <p className="subtitle">
            数据来源：{isImported ? '已从教务系统导入' : '教务网关（当前为 Mock 适配器）'}
          </p>
        </div>
        <div className="head-controls">
          <input
            className="term-input"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="留空为当前学期"
          />
          <button className="btn-ghost" onClick={() => refetch()}>刷新</button>
          <button className="btn-primary" onClick={() => setShowImport((v) => !v)}>
            {showImport ? '收起导入' : '导入课表'}
          </button>
        </div>
      </div>

      {showImport && (
        <div className="import-panel">
          <h3>导入课表</h3>
          <div className="import-tabs">
            <button
              className={`import-tab ${tab === 'text' ? 'active' : ''}`}
              onClick={() => { setTab('text'); setParsed(null); setImportError(''); }}
            >文字粘贴</button>
            <button
              className={`import-tab ${tab === 'photo' ? 'active' : ''}`}
              onClick={() => { setTab('photo'); setParsed(null); setImportError(''); }}
            >照片识别</button>
            <button
              className={`import-tab ${tab === 'doc' ? 'active' : ''}`}
              onClick={() => { setTab('doc'); setParsed(null); setImportError(''); }}
            >文档导入</button>
          </div>

          {tab === 'text' ? (
            <div className="import-source">
              <p className="muted">
                在校园网内登录正方教务 → 打开课表页面 → 选中课表内容复制 → 粘贴到下方。
                账号密码只留在你自己的浏览器，本站不接触。
              </p>
              <textarea
                className="import-textarea"
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={'示例格式（每行一门课）：\n周一 1-2节 教师语言训练 张伟 教三-101 1-16周\n星期二 3-4节 计算机组成原理 李四 A栋205'}
                rows={6}
              />
              <div className="import-actions">
                <button className="btn-ghost" onClick={handleParseText} disabled={!rawText.trim()}>解析预览</button>
              </div>
            </div>
          ) : tab === 'photo' ? (
            <div className="import-source">
              <p className="muted">
                上传正方教务课表截图 → 在本机自动识别（不上传服务器）→ 下方核对修正 → 确认导入。首次识别需下载中文识别包，请稍候；识别可能有误差，请务必核对。
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden-file-input"
                onChange={(e) => {
                  handleSelectImage(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <button className="btn-ghost" onClick={() => fileInputRef.current?.click()}>
                {imagePreview ? '重新选择照片' : '选择课表照片'}
              </button>
              {imagePreview && (
                <div className="image-preview-wrap">
                  <img src={imagePreview} alt="课表预览" className="image-preview" />
                  <button className="btn-primary" onClick={handleRecognize} disabled={recognizing}>
                    {recognizing
                      ? `识别中… ${recognizeProgress > 0 ? Math.round(recognizeProgress * 100) + '%' : '加载识别包'}`
                      : '开始识别'}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="import-source">
              <p className="muted">
                上传正方教务导出的课表文档（.doc / .rtf / .txt）→ 在本机自动解析（不上传服务器）→ 下方核对修正 → 确认导入。
                同一门课不同周次/教室会自动合并，可再手动调整。
              </p>
              <input
                ref={docInputRef}
                type="file"
                accept=".doc,.rtf,.txt"
                className="hidden-file-input"
                onChange={(e) => {
                  handleSelectDoc(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <button className="btn-ghost" onClick={() => docInputRef.current?.click()}>
                {docName ? `重新选择文档（当前：${docName}）` : '选择课表文档'}
              </button>
              {docTerm && <div className="doc-term-badge">识别到学期：{docTerm}</div>}
            </div>
          )}

          {parsed && (
            <div className="import-preview">
              <div className="muted">
                共识别 {parsed.length} 门课程{skipped > 0 ? `，跳过 ${skipped} 行` : ''}，可直接修改后导入。
              </div>
              <div className="preview-table">
                <div className="preview-head">
                  <span>星期</span><span>节次</span><span>课程名</span><span>教师</span><span>教室</span><span>周次</span><span />
                </div>
                {parsed.map((c, i) => (
                  <div className="preview-row" key={i}>
                    <select value={c.dayOfWeek} onChange={(e) => updateCourse(i, 'dayOfWeek', Number(e.target.value))}>
                      {DAY_LABELS.map((d, idx) => <option value={idx + 1} key={d}>{d}</option>)}
                    </select>
                    <div className="preview-period">
                      <input type="number" min={1} max={12} value={c.startPeriod}
                        onChange={(e) => updateCourse(i, 'startPeriod', Number(e.target.value))} />
                      <span>-</span>
                      <input type="number" min={1} max={12} value={c.endPeriod}
                        onChange={(e) => updateCourse(i, 'endPeriod', Number(e.target.value))} />
                    </div>
                    <input value={c.name} onChange={(e) => updateCourse(i, 'name', e.target.value)} placeholder="课程名" />
                    <input value={c.teacher} onChange={(e) => updateCourse(i, 'teacher', e.target.value)} placeholder="教师" />
                    <input value={c.location} onChange={(e) => updateCourse(i, 'location', e.target.value)} placeholder="教室" />
                    <input value={c.weeks} onChange={(e) => updateCourse(i, 'weeks', e.target.value)} placeholder="周次" />
                    <button className="btn-remove" onClick={() => removeCourse(i)} title="删除">×</button>
                  </div>
                ))}
              </div>
              <div className="import-actions">
                <button
                  className="btn-primary"
                  onClick={() => importMutation.mutate()}
                  disabled={parsed.length === 0 || importMutation.isPending}
                >
                  {importMutation.isPending ? '导入中…' : `确认导入 ${parsed.length} 门课程`}
                </button>
              </div>
            </div>
          )}

          {rawLines.length > 0 && (
            <details className="raw-lines">
              <summary>查看识别到的原始文字（{rawLines.length} 行）</summary>
              <pre>{rawLines.join('\n')}</pre>
            </details>
          )}

          {importError && <div className="alert error">{importError}</div>}
          {isImported && (
            <button
              className="btn-ghost"
              onClick={() => clearMutation.mutate()}
              disabled={clearMutation.isPending}
            >
              清空导入，恢复演示数据
            </button>
          )}
        </div>
      )}

      {isLoading && <div className="center-state">加载课表中…</div>}
      {isError && (
        <div className="alert error">
          {(error as Error).message}
          <button className="btn-ghost" onClick={() => refetch()}>重试</button>
        </div>
      )}

      {data && (
        <>
          <div className="term-badge">学期：{data.term} · 共 {allCourses.length} 门课程</div>

          <div className="week-nav">
            <button className="btn-ghost" onClick={() => setSelectedWeek((w) => Math.max(0, w - 1))} disabled={selectedWeek <= 0}>‹ 上一周</button>
            <span className="week-current">{selectedWeek === 0 ? '全部周' : `第 ${selectedWeek} 周`}</span>
            <button className="btn-ghost" onClick={() => setSelectedWeek((w) => Math.min(maxWeek, w + 1))} disabled={selectedWeek >= maxWeek}>下一周 ›</button>
            <select value={selectedWeek} onChange={(e) => setSelectedWeek(Number(e.target.value))}>
              <option value={0}>全部周</option>
              {Array.from({ length: maxWeek }, (_, i) => i + 1).map((w) => (
                <option value={w} key={w}>第 {w} 周</option>
              ))}
            </select>
            <span className="week-count">{selectedWeek === 0 ? '显示全部课程' : `本周 ${weekCourseCount} 门课`}</span>
          </div>

          <div className="schedule-grid">
            {/* 表头：第1行，第1列空角 + 7 天 */}
            <div className="grid-corner" style={{ gridColumn: 1, gridRow: 1 }}>节次</div>
            {DAY_LABELS.slice(0, 7).map((d, idx) => (
              <div className="grid-day" key={d} style={{ gridColumn: idx + 2, gridRow: 1 }}>{d}</div>
            ))}
            {/* 节次标签：第1列，第2行起 */}
            {PERIODS.map((p) => (
              <div className="grid-period" key={p} style={{ gridColumn: 1, gridRow: p + 1 }}>第{p}节</div>
            ))}
            {/* 课程块：显式定位到 (星期列, 节次行)，按节次跨度合并；同一格多门课只显示一门 */}
            {Array.from(
              courses.reduce((map, c) => {
                const key = `${c.dayOfWeek}-${c.startPeriod}`;
                if (!map.has(key)) map.set(key, c);
                return map;
              }, new Map<string, Course>()).values(),
            ).map((c) => {
              const span = Math.max(1, Math.min(c.endPeriod - c.startPeriod + 1, PERIODS.length - c.startPeriod + 1));
              return (
                <div
                  className="course-cell"
                  key={c.id}
                  style={{ gridColumn: c.dayOfWeek + 1, gridRow: `${c.startPeriod + 1} / span ${span}` }}
                  title={`${c.name} · ${DAY_LABELS[c.dayOfWeek - 1]} 第${c.startPeriod}-${c.endPeriod}节 · ${c.weeks}`}
                >
                  <strong>{c.name}</strong>
                  <span>{c.location}</span>
                  <span>{c.teacher}{c.weeks ? ` · ${c.weeks}` : ''}</span>
                </div>
              );
            })}
          </div>
          <div className="course-list">
            <h3>{selectedWeek === 0 ? '全部课程' : `第 ${selectedWeek} 周课程`}（{courses.length}）</h3>
            {courses.length === 0 && <div className="muted">这一周没有课，好好休息～</div>}
            {courses.map((c) => (
              <div className="course-item" key={c.id}>
                <span className="course-dot" />
                <div>
                  <strong>{c.name}</strong>
                  <div className="muted">
                    {DAY_LABELS[c.dayOfWeek - 1]} 第{c.startPeriod}-{c.endPeriod}节
                    {c.location && ` · ${c.location}`}
                    {c.teacher && ` · ${c.teacher}`}
                    {c.weeks && ` · ${c.weeks}`}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
