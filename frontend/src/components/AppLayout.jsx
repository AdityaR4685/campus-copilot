import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpenCheck,
  FileText,
  GraduationCap,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  Moon,
  Settings,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { ConfigBanner } from './ConfigBanner.jsx';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/chat', label: 'AI Chat', icon: MessageSquareText },
  { to: '/documents', label: 'My Documents', icon: FileText },
  { to: '/quizzes', label: 'Quiz Generator', icon: BookOpenCheck },
  { to: '/summaries', label: 'Summaries', icon: Sparkles },
  { to: '/history', label: 'Chat History', icon: History },
  { to: '/settings', label: 'Profile / Settings', icon: Settings },
];

export function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, profile, signOut } = useAuth();
  const { resolvedScheme, toggleComfortTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const currentNav =
    NAV_ITEMS.find((item) => location.pathname.startsWith(item.to)) || NAV_ITEMS[0];

  const displayName =
    profile?.fullName ||
    user?.user_metadata?.full_name ||
    user?.email?.split('@')[0] ||
    'Student';

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  const renderNavLinks = (onSelect) => (
    <nav aria-label="Primary navigation" className="flex-1 space-y-1 px-3 py-4">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onSelect}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                isActive
                  ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/25'
                  : 'text-muted hover:bg-slate-500/10 hover:text-[var(--text-primary)]'
              }`
            }
          >
            <Icon className="h-[18px] w-[18px] shrink-0" />
            <span>{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen surface-canvas flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 surface-card border-r border-t-0 border-b-0 border-l-0 z-30">
        <div className="flex items-center gap-3 px-5 py-5 border-b border-subtle">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight leading-none">Campus Copilot</p>
            <p className="text-[11px] text-muted mt-1">RAG Study Workspace</p>
          </div>
        </div>

        {renderNavLinks(undefined)}

        <div className="p-3 border-t border-subtle space-y-2">
          <div className="flex items-center gap-3 rounded-xl px-3 py-2.5 surface-elevated">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-600/15 text-indigo-500 text-xs font-bold uppercase">
              {displayName.slice(0, 2)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold">{displayName}</p>
              <p className="truncate text-[11px] text-muted">{user?.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-muted hover:bg-red-500/10 hover:text-red-500 transition"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Mobile Sidebar Drawer */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 surface-card transform transition-transform duration-200 ease-out lg:hidden flex flex-col ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-subtle">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <GraduationCap className="h-4 w-4" />
            </div>
            <span className="font-bold text-sm">Campus Copilot</span>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-muted hover:bg-slate-500/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {renderNavLinks(() => setMobileOpen(false))}

        <div className="p-3 border-t border-subtle">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-red-500 hover:bg-red-500/10 transition"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 surface-card border-b border-t-0 border-l-0 border-r-0 backdrop-blur-md">
          <div className="flex items-center justify-between px-4 sm:px-6 h-16">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden rounded-xl p-2 surface-elevated hover:opacity-90"
              >
                <Menu className="h-5 w-5" />
              </button>
              <h1 className="text-base sm:text-lg font-bold tracking-tight">
                {currentNav.label}
              </h1>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={toggleComfortTheme}
                aria-label={
                  resolvedScheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
                }
                title={
                  resolvedScheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
                }
                className="inline-flex items-center justify-center rounded-xl p-2 surface-elevated hover:opacity-90 transition"
              >
                {resolvedScheme === 'dark' ? (
                  <Sun className="h-4 w-4 text-amber-400" />
                ) : (
                  <Moon className="h-4 w-4 text-indigo-500" />
                )}
              </button>

              <NavLink
                to="/documents"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition shadow-sm"
              >
                <FileText className="h-3.5 w-3.5" />
                Upload PDF
              </NavLink>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <ConfigBanner />
          <Outlet />
        </main>
      </div>
    </div>
  );
}
