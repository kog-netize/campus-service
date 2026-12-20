import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getSchedule } from '../api/queries';
import { DAY_LABELS, type Course } from '../types';

const PERIODS = [1, 2, 3, 4, 5, 6, 7, 8];

export default function SchedulePage() {
  const [term, setTerm] = useState('');
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['schedule', term],
    queryFn: () => getSchedule(term || undefined),
  });

  const courses = data?.courses ?? [];

  const cellAt = (day: number, period: number): Course | undefined =>
    courses.find((c) => c.dayOfWeek === day && period >= c.startPeriod && period <= c.endPeriod && c.startPeriod === period);

  return (
    <div>
      <div className="page-head">
        <div>
          <h2>我的课表</h2>
          <p className="subtitle">数据来源：教务网关（当前为 Mock 适配器）</p>
        </div>
        <div className="head-controls">
          <input
            className="term-input"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="留空为当前学期"
          />
          <button className="btn-ghost" onClick={() => refetch()}>刷新</button>
        </div>
      </div>

      {isLoading && <div className="center-state">加载课表中…</div>}
      {isError && (
        <div className="alert error">
          {(error as Error).message}
          <button className="btn-ghost" onClick={() => refetch()}>重试</button>
        </div>
      )}

      {data && (
        <>
          <div className="term-badge">学期：{data.term} · 共 {courses.length} 门课程</div>
          <div className="schedule-grid">
            <div className="grid-corner">节次</div>
            {DAY_LABELS.slice(0, 5).map((d) => (
              <div className="grid-day" key={d}>{d}</div>
            ))}
            {PERIODS.map((p) => (
              <div className="grid-row" key={p} style={{ display: 'contents' }}>
                <div className="grid-period">第{p}节</div>
                {[1, 2, 3, 4, 5].map((day) => {
                  const course = cellAt(day, p);
                  return course ? (
                    <div className={`course-cell span-${course.endPeriod - course.startPeriod + 1}`} key={`${day}-${p}`}>
                      <strong>{course.name}</strong>
                      <span>{course.location}</span>
                      <span>{course.teacher} · {course.weeks}</span>
                    </div>
                  ) : (
                    <div className="empty-cell" key={`${day}-${p}`} />
                  );
                })}
              </div>
            ))}
          </div>
          <div className="course-list">
            <h3>课程列表</h3>
            {courses.map((c) => (
              <div className="course-item" key={c.id}>
                <span className="course-dot" />
                <div>
                  <strong>{c.name}</strong>
                  <div className="muted">{DAY_LABELS[c.dayOfWeek - 1]} 第{c.startPeriod}-{c.endPeriod}节 · {c.location} · {c.teacher} · {c.weeks}</div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
