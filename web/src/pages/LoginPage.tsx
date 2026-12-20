import { useState, type FormEvent } from 'react';
import { ApiClientError } from '../api/client';
import { useAuth } from '../auth/AuthContext';

export default function LoginPage() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [studentId, setStudentId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'login') await login(studentId, password);
      else await register(studentId, password);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : '操作失败，请重试');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-head">
          <span className="brand-mark large">校</span>
          <h1>校园服务</h1>
          <p>课表查询 · 空教室查询</p>
        </div>
        <div className="tabs">
          <button className={mode === 'login' ? 'active' : ''} onClick={() => { setMode('login'); setError(''); }}>
            登录
          </button>
          <button className={mode === 'register' ? 'active' : ''} onClick={() => { setMode('register'); setError(''); }}>
            注册
          </button>
        </div>
        <form onSubmit={submit}>
          <label>
            学号
            <input
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              placeholder="8-12 位数字学号"
              inputMode="numeric"
              autoComplete="username"
            />
          </label>
          <label>
            密码
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="至少 6 位"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            />
          </label>
          {error && <div className="alert error">{error}</div>}
          <button className="btn-primary" type="submit" disabled={busy}>
            {busy ? '处理中…' : mode === 'login' ? '登录' : '注册并登录'}
          </button>
        </form>
        <p className="hint">
          {mode === 'register'
            ? '首次使用请注册，学号将通过教务网关校验。'
            : '演示环境：任意 8 位数字学号 + 6 位密码即可注册登录。'}
        </p>
      </div>
    </div>
  );
}
