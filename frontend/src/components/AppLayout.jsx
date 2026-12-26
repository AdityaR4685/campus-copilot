import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpenCheck,
  ChevronLeft,
  ChevronRight,
  FileText,
  GraduationCap,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  Moon,
  Plus,
  Settings,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { ConfigBanner } from './ConfigBanner.jsx';
import { Button } from './ui/button.jsx';
import { cn } from '@/lib/utils.js';

const NAV_GROUPS = [
  {
    label: 'Workspace',
    items: [
      {
        to: '/dashboard',
        label: 'Dashboard',
        subtitle: 'Overview & learning metrics',
        icon: LayoutDashboard,
      },
      {
        to: '/chat',
        label: 'AI Chat',
        subtitle: 'Citation-backed study assistant',
        icon: MessageSquareText,
      },
      {
        to: '/documents',
        label: 'Documents',
        subtitle: 'Manage & index study PDFs',
        icon: FileText,
      },
    ],
  },
  {
    label: 'Study Tools',
    items: [
      {
        to: '/quizzes',
        label: 'Quiz Generator',
        subtitle: 'Practice MCQs & answer review',
        icon: BookOpenCheck,
      },
      {
        to: '/summaries',
        label: 'Summaries',
        subtitle: 'Structured Markdown study guides',
        icon: Sparkles,
      },
      {
        to: '/history',
        label: 'Chat History',
        subtitle: 'Conversations & quiz archive',
        icon: History,
      },
    ],
  },
  {
    label: 'Account',
    items: [
      {
        to: '/settings',
        label: 'Settings',
        subtitle: 'Profile, theme & diagnostics',
        icon: Settings,
      },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

export function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const { user, profile, signOut } = useAuth();
  const { resolvedScheme, toggleComfortTheme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const currentNav =
    ALL_NAV_ITEMS.find((item) => location.pathname.startsWith(item.to)) || ALL_NAV_ITEMS[0];

  const isChatRoute = location.pathname.startsWith('/chat');

  const displayName =
    profile?.fullName ||
    user?.user_metadata?.full_name ||
    user?.email?.split('@')[0] ||
    'Student';

  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase() || 'ST';

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  const handleLogout = async () => {
    await signOut();
    showToast('Signed out of Campus Copilot.', 'info');
    navigate('/login');
  };

  const renderNavGroups = (collapsed, onSelect) => (
    <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5">
      {NAV_GROUPS.map((group) => (
        <div key={group.label} className="space-y-1">
          {!collapsed && (
            <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">
              {group.label}
            </p>
          )}
          {group.items.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onSelect}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    collapsed && 'justify-center px-2',
                    isActive
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                  )
                }
              >
                <Icon className="h-[17px] w-[17px] shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </div>
      ))}
    </nav>
  );

  const renderUserFooter = (collapsed) => (
    <div className="p-2.5 border-t border-border space-y-1.5">
      <Link
        to="/settings"
        title={collapsed ? `${displayName} (${user?.email || ''})` : undefined}
        className={cn(
          'flex items-center gap-2.5 rounded-lg px-2.5 py-2 hover:bg-secondary transition-colors',
          collapsed && 'justify-center px-1.5'
        )}
      >
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/12 text-primary text-xs font-bold">
          {initials}
        </div>
        {!collapsed && (
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-foreground">{displayName}</p>
            <p className="truncate text-[11px] text-muted-foreground">{user?.email}</p>
          </div>
        )}
      </Link>

      <button
        type="button"
        onClick={handleLogout}
        title={collapsed ? 'Sign out' : undefined}
        className={cn(
          'w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-red-500/10 hover:text-red-500 transition-colors cursor-pointer',
          collapsed && 'justify-center px-2'
        )}
      >
        <LogOut className="h-4 w-4 shrink-0" />
        {!collapsed && <span>Sign Out</span>}
      </button>
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-foreground flex">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 bg-card border-r border-border z-30 transition-[width] duration-200',
          sidebarCollapsed ? 'lg:w-[68px]' : 'lg:w-64'
        )}
      >
        <div
          className={cn(
            'flex items-center h-14 px-3.5 border-b border-border',
            sidebarCollapsed ? 'justify-center' : 'justify-between'
          )}
        >
          <Link
            to="/dashboard"
            className="flex items-center gap-2.5 min-w-0"
            title="Campus Copilot"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
              <GraduationCap className="h-4 w-4" />
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <p className="text-sm font-bold tracking-tight leading-none truncate">
                  Campus Copilot
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                  AI Learning Workspace
                </p>
              </div>
            )}
          </Link>
        </div>

        {renderNavGroups(sidebarCollapsed, undefined)}
        {renderUserFooter(sidebarCollapsed)}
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
        id="mobile-nav-drawer"
        aria-hidden={!mobileOpen}
        inert={!mobileOpen ? '' : undefined}
        className={cn(
          'fixed inset-y-0 left-0 z-50 w-72 bg-card border-r border-border transform transition-transform duration-200 ease-out lg:hidden flex flex-col shadow-xl',
          mobileOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'
        )}
      >
        <div className="flex items-center justify-between h-14 px-4 border-b border-border">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <GraduationCap className="h-4 w-4" />
            </div>
            <div>
              <span className="font-bold text-sm block leading-none">Campus Copilot</span>
              <span className="text-[11px] text-muted-foreground">AI Learning Workspace</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {renderNavGroups(false, () => setMobileOpen(false))}
        {renderUserFooter(false)}
      </aside>

      {/* Main Content Shell */}
      <div
        className={cn(
          'flex-1 flex flex-col min-w-0 transition-[padding] duration-200',
          sidebarCollapsed ? 'lg:pl-[68px]' : 'lg:pl-64'
        )}
      >
        <header className="sticky top-0 z-20 h-14 bg-card/90 backdrop-blur-md border-b border-border">
          <div className="flex items-center justify-between h-full px-4 sm:px-6">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
                aria-expanded={mobileOpen}
                aria-controls="mobile-nav-drawer"
                className="lg:hidden rounded-lg p-1.5 border border-border bg-secondary/70 text-foreground hover:bg-secondary cursor-pointer"
              >
                <Menu className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setSidebarCollapsed((v) => !v)}
                aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                className="hidden lg:inline-flex rounded-lg p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors cursor-pointer"
              >
                {sidebarCollapsed ? (
                  <ChevronRight className="h-4 w-4" />
                ) : (
                  <ChevronLeft className="h-4 w-4" />
                )}
              </button>

              <div className="min-w-0 flex items-baseline gap-2.5">
                <h1 className="text-sm sm:text-base font-semibold tracking-tight truncate">
                  {currentNav.label}
                </h1>
                <span className="hidden md:inline text-xs text-muted-foreground truncate">
                  {currentNav.subtitle}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="icon-sm"
                onClick={toggleComfortTheme}
                aria-label={
                  resolvedScheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
                }
                title={
                  resolvedScheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
                }
              >
                {resolvedScheme === 'dark' ? (
                  <Sun className="h-4 w-4 text-amber-400" />
                ) : (
                  <Moon className="h-4 w-4 text-primary" />
                )}
              </Button>

              {!isChatRoute && (
                <Link
                  to="/chat"
                  className="hidden sm:inline-flex items-center gap-1.5 h-8 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-secondary transition-colors"
                >
                  <MessageSquareText className="h-3.5 w-3.5 text-primary" />
                  New Chat
                </Link>
              )}

              <Link
                to="/documents"
                className="hidden sm:inline-flex items-center gap-1.5 h-8 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground shadow-xs hover:opacity-92 transition"
              >
                <Plus className="h-3.5 w-3.5" />
                Upload PDF
              </Link>
            </div>
          </div>
        </header>

        <main
          className={cn(
            'flex-1 w-full mx-auto',
            isChatRoute
              ? 'p-2 sm:p-3 lg:p-4 max-w-[1600px]'
              : 'p-4 sm:p-6 lg:p-8 max-w-7xl'
          )}
        >
          <ConfigBanner />
          <Outlet />
        </main>
      </div>
    </div>
  );
}
