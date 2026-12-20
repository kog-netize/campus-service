import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getEmptyClassrooms } from '../api/queries';
import { DAY_LABELS } from '../types';

const BUILDINGS = ['全部', '教三', '信息楼', '文科楼', '外语楼', '理科楼'];

export default function ClassroomPage() {
  const [building, setBuilding] = useState('');
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [period, setPeriod] = useState(1);
  const [submitted, setSubmitted] = useState({ building: '', dayOfWeek: 1, period: 1 });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['classrooms', submitted],
    queryFn: () => getEmptyClassrooms(submitted),
    enabled: true,
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted({ building, dayOfWeek, period });
  };

  return (
    <div>
      <div className="page-head">
        <div>
          <h2>空教室查询</h2>
          <p className="subtitle">按教学楼、星期与节次查询可用教室</p>
        </div>
      </div>

      <form className="filter-bar" onSubmit={submit}>
        <label>
          教学楼
          <select value={building} onChange={(e) => setBuilding(e.target.value)}>
            {BUILDINGS.map((b) => (
              <option value={b === '全部' ? '' : b} key={b}>{b}</option>
            ))}
          </select>
        </label>
        <label>
          星期
          <select value={dayOfWeek} onChange={(e) => setDayOfWeek(Number(e.target.value))}>
            {DAY_LABELS.map((d, i) => (
              <option value={i + 1} key={d}>{d}</option>
            ))}
          </select>
        </label>
        <label>
          节次
          <select value={period} onChange={(e) => setPeriod(Number(e.target.value))}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((p) => (
              <option value={p} key={p}>第 {p} 节</option>
            ))}
          </select>
        </label>
        <button className="btn-primary" type="submit">查询</button>
      </form>

      {isLoading && <div className="center-state">查询中…</div>}
      {isError && (
        <div className="alert error">
          {(error as Error).message}
          <button className="btn-ghost" onClick={() => refetch()}>重试</button>
        </div>
      )}

      {data && (
        <>
          <div className="result-head">
            <span className="term-badge">
              {DAY_LABELS[submitted.dayOfWeek - 1]} 第{submitted.period}节 · {submitted.building || '全部教学楼'} · {data.rooms.length} 间可用教室
            </span>
          </div>
          {data.rooms.length === 0 ? (
            <div className="center-state">该条件下暂无可用教室，试试其他节次。</div>
          ) : (
            <div className="room-grid">
              {data.rooms.map((r) => (
                <div className="room-card" key={r.room}>
                  <div className="room-name">{r.room}</div>
                  <div className="room-meta">
                    <span>{r.type}</span>
                    <span>容纳 {r.capacity} 人</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
