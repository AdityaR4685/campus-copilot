import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  LogOut,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  Save,
  ShieldCheck,
  Sun,
  User,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card.jsx';
import { Input } from '../components/ui/input.jsx';
import { cn } from '@/lib/utils.js';

export function SettingsPage() {
  const { user, profile, setProfile, backendStatus, checkBackendHealth, signOut } = useAuth();
  const { preference, systemScheme, setTheme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [studyGoal, setStudyGoal] = useState('');
  const [saving, setSaving] = useState(false);
  const [checkingHealth, setCheckingHealth] = useState(false);

  useEffect(() => {
    setFullName(profile?.fullName || user?.user_metadata?.full_name || '');
    setStudyGoal(profile?.studyGoal || '');
  }, [profile, user]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const data = await apiRequest('/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: fullName.trim(),
          studyGoal: studyGoal.trim(),
          preferredTheme: preference,
        }),
      });
      setProfile(data.user);
      showToast('Profile and theme preferences saved.', 'success');
    } catch (err) {
      showToast(err?.message || 'Failed to update profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRefreshHealth = async () => {
    setCheckingHealth(true);
    try {
      await checkBackendHealth();
    } finally {
      setCheckingHealth(false);
    }
  };

  const handleLogout = async () => {
    await signOut();
    showToast('Signed out of Campus Copilot.', 'info');
    navigate('/login');
  };

  const themeOptions = [
    {
      value: 'system',
      label: 'System',
      hint: `Follows OS (${systemScheme})`,
      icon: Monitor,
    },
    { value: 'light', label: 'Light', hint: 'Clean daylight workspace', icon: Sun },
    { value: 'dark', label: 'Dark', hint: 'Low-glare night mode', icon: Moon },
  ];

  const isBackendUnreachable = !backendStatus || backendStatus.status === 'unreachable';
  const joinedDate = profile?.createdAt || user?.created_at;

  return (
    <div className="max-w-3xl space-y-6">
      {/* Section 1: Student Profile & Theme Preferences */}
      <form onSubmit={handleSave} className="space-y-6">
        <Card>
          <CardHeader className="flex flex-row items-center gap-3 pb-4 border-b border-border">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <User className="h-4 w-4" />
            </div>
            <div>
              <CardTitle>Student Profile</CardTitle>
              <CardDescription className="mt-1">
                Personalize your greeting and current semester focus
              </CardDescription>
            </div>
          </CardHeader>

          <CardContent className="pt-5 space-y-4">
            <div>
              <label htmlFor="settings-name" className="block text-xs font-semibold mb-1.5">
                Full Name
              </label>
              <Input
                id="settings-name"
                type="text"
                autoComplete="name"
                maxLength={120}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your name"
              />
            </div>

            <div>
              <label htmlFor="settings-goal" className="block text-xs font-semibold mb-1.5">
                Current Study Goal
              </label>
              <Input
                id="settings-goal"
                type="text"
                maxLength={300}
                value={studyGoal}
                onChange={(e) => setStudyGoal(e.target.value)}
                placeholder="e.g., Ace Algorithms Midterm & Complete Biology Notes"
              />
            </div>
          </CardContent>
        </Card>

        {/* Section 2: Account Information */}
        <Card>
          <CardHeader className="pb-4 border-b border-border">
            <CardTitle>Account Information</CardTitle>
            <CardDescription className="mt-1">
              Managed through Supabase Authentication
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="settings-email" className="block text-xs font-semibold mb-1.5">
                Account Email
              </label>
              <Input
                id="settings-email"
                type="email"
                disabled
                value={user?.email || ''}
              />
            </div>
            <div>
              <label htmlFor="settings-joined" className="block text-xs font-semibold mb-1.5">
                Member Since
              </label>
              <Input
                id="settings-joined"
                type="text"
                disabled
                value={joinedDate ? new Date(joinedDate).toLocaleDateString() : 'Active session'}
              />
            </div>
          </CardContent>
        </Card>

        {/* Section 3: Theme Preferences */}
        <Card>
          <CardHeader className="flex flex-row items-center gap-3 pb-4 border-b border-border">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-500/12 text-violet-600 dark:text-violet-400">
              <Palette className="h-4 w-4" />
            </div>
            <div>
              <CardTitle>Theme Preferences</CardTitle>
              <CardDescription className="mt-1">
                Choose your workspace appearance and sync it with your profile
              </CardDescription>
            </div>
          </CardHeader>

          <CardContent className="pt-5 space-y-5">
            <fieldset>
              <legend className="sr-only">Color Theme</legend>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {themeOptions.map((opt) => {
                  const Icon = opt.icon;
                  const active = preference === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setTheme(opt.value)}
                      aria-pressed={active}
                      className={cn(
                        'flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all cursor-pointer',
                        active
                          ? 'border-primary bg-primary/8 text-foreground shadow-2xs'
                          : 'border-border bg-secondary/25 hover:border-primary/40'
                      )}
                    >
                      <div
                        className={cn(
                          'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                          active ? 'bg-primary text-primary-foreground' : 'bg-card text-muted-foreground border border-border'
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold">{opt.label}</p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">{opt.hint}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div className="flex justify-end pt-2 border-t border-border">
              <Button type="submit" disabled={saving}>
                <Save className="h-4 w-4" />
                {saving ? 'Saving...' : 'Save Preferences'}
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>

      {/* Section 4: Application Configuration Status */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3 pb-4 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <CardTitle>Application Configuration Status</CardTitle>
              <CardDescription className="mt-1">
                Live diagnostics for Supabase storage, pgvector, and Gemini AI
              </CardDescription>
            </div>
          </div>

          <Button
            variant="outline"
            size="xs"
            onClick={handleRefreshHealth}
            disabled={checkingHealth}
          >
            <RefreshCw className={cn('h-3.5 w-3.5', checkingHealth && 'animate-spin')} />
            Refresh
          </Button>
        </CardHeader>

        <CardContent className="pt-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-border bg-secondary/35 p-3.5 flex items-center justify-between gap-2">
              <span className="font-medium">Supabase Auth &amp; pgvector</span>
              {isBackendUnreachable ? (
                <Badge variant="destructive">
                  <XCircle className="h-3 w-3" /> API Offline
                </Badge>
              ) : backendStatus?.config?.supabaseConfigured ? (
                <Badge variant="success">
                  <CheckCircle2 className="h-3 w-3" /> Connected
                </Badge>
              ) : (
                <Badge variant="warning">
                  <XCircle className="h-3 w-3" /> Missing Keys
                </Badge>
              )}
            </div>

            <div className="rounded-xl border border-border bg-secondary/35 p-3.5 flex items-center justify-between gap-2">
              <span className="font-medium">Google Gemini AI</span>
              {isBackendUnreachable ? (
                <Badge variant="destructive">
                  <XCircle className="h-3 w-3" /> API Offline
                </Badge>
              ) : backendStatus?.config?.geminiConfigured ? (
                <Badge variant="success">
                  <CheckCircle2 className="h-3 w-3" /> Connected
                </Badge>
              ) : (
                <Badge variant="warning">
                  <XCircle className="h-3 w-3" /> Missing Key
                </Badge>
              )}
            </div>
          </div>

          {!isBackendUnreachable && backendStatus?.config && (
            <div className="rounded-xl border border-border bg-secondary/20 p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <p className="text-[11px] text-muted-foreground">Chat Model</p>
                <p className="font-semibold font-mono mt-0.5 truncate">
                  {backendStatus.config.geminiModel}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">Embeddings Model</p>
                <p className="font-semibold font-mono mt-0.5 truncate">
                  {backendStatus.config.geminiEmbeddingModel}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">Max PDF Size</p>
                <p className="font-semibold mt-0.5 tabular-nums">
                  {backendStatus.config.maxFileSizeMb} MB
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Section 5: Session & Logout */}
      <Card>
        <CardContent className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold">Sign Out</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              End your current Campus Copilot session on this device.
            </p>
          </div>
          <Button variant="outline" onClick={handleLogout} className="text-red-500 hover:text-red-500 hover:bg-red-500/10 border-red-500/25 shrink-0">
            <LogOut className="h-4 w-4" />
            Sign Out
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
