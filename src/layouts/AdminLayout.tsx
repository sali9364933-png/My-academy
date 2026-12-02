import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarClock,
  ClipboardCheck,
  FileText,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  MonitorSmartphone,
  Users,
  X,
} from 'lucide-react';
import { AcademyLogo } from '../components/AcademyLogo';
import { useAuth } from '../context/AuthContext';

export function AdminLayout() {
  const { adminRecord, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navItems = [
    { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/admin/admissions', label: 'Admissions', icon: ClipboardCheck },
    { to: '/admin/students', label: 'Students', icon: Users },
    { to: '/admin/batches', label: 'Batches (16)', icon: Layers },
    { to: '/admin/routines', label: 'Class Routines', icon: CalendarClock },
    { to: '/admin/homework', label: 'PDF Homework', icon: FileText },
    { to: '/admin/announcements', label: 'Notice Board', icon: Bell },
    { to: '/admin/visitors', label: 'Visitors & Devices', icon: MonitorSmartphone },
  ];

  const handleLogout = async () => {
    await logout();
    navigate('/admin/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#070B14] text-[#E5E7EB] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col border-r border-white/10 bg-[#0D1525] shrink-0">
        <div className="h-16 px-5 border-b border-white/10 flex items-center gap-3">
          <AcademyLogo size="sm" />
          <div className="min-w-0">
            <p className="font-display text-sm font-semibold text-white truncate">
              Maayer Doya Academy
            </p>
            <p className="text-xs text-[#A855F7]">Teacher / Admin Panel</p>
          </div>
        </div>

        <div className="p-4 border-b border-white/10">
          <p className="text-xs text-slate-400">Administrator</p>
          <p className="mt-0.5 text-sm font-semibold text-white truncate">
            {adminRecord?.displayName ?? 'Admin'}
          </p>
          <p className="mt-0.5 text-xs text-slate-400 truncate font-mono-tabular">
            {adminRecord?.email}
          </p>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#0B3D91] text-white'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 space-y-1">
          <Link
            to="/"
            className="block rounded-lg px-3 py-2 text-xs text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
          >
            View Public Website
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-rose-300 hover:bg-rose-500/10 transition-colors"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/70" onClick={() => setSidebarOpen(false)} />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-[#0D1525] border-r border-white/10 flex flex-col">
            <div className="h-16 px-4 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <AcademyLogo size="sm" />
                <span className="font-display text-sm font-semibold text-white">Admin Panel</span>
              </div>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close menu"
                className="p-2 text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setSidebarOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                        isActive
                          ? 'bg-[#0B3D91] text-white'
                          : 'text-slate-300 hover:bg-white/5 hover:text-white'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
            <div className="p-3 border-t border-white/10">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-rose-300 hover:bg-rose-500/10"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="lg:hidden h-14 px-4 border-b border-white/10 bg-[#0D1525] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="p-2 rounded-lg border border-white/10 text-slate-200 min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              <Menu className="h-5 w-5" />
            </button>
            <AcademyLogo size="sm" />
            <span className="font-display text-sm font-semibold text-white">Admin Panel</span>
          </div>
          <span className="text-xs text-[#A855F7] font-medium truncate max-w-[120px]">
            {adminRecord?.username}
          </span>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
