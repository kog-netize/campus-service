import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const onLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">校</span>
          <span>校园服务</span>
        </div>
        <nav className="nav">
          <NavLink to="/schedule" className={({ isActive }) => (isActive ? 'active' : '')}>
            我的课表
          </NavLink>
          <NavLink to="/classrooms" className={({ isActive }) => (isActive ? 'active' : '')}>
            空教室查询
          </NavLink>
          <NavLink to="/agent" className={({ isActive }) => (isActive ? 'active' : '')}>
            智能助手
          </NavLink>
        </nav>
        <div className="user-area">
          <span className="user-name">{user?.name}</span>
          <button className="btn-ghost" onClick={onLogout}>退出登录</button>
        </div>
      </header>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
