import { useEffect, useState } from 'react';
import { CheckCircle2, Monitor, Moon, Save, ShieldCheck, Sun, XCircle } from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

export function SettingsPage() {
  const { user, profile, setProfile, backendStatus } = useAuth();
  const { preference, systemScheme, setTheme } = useTheme();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState('');
  const [studyGoal, setStudyGoal] = useState('');
  const [saving, setSaving] = useState(false);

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
      showToast('Profile settings saved.', 'success');
    } catch (err) {
      showToast(err?.message || 'Failed to update profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const themeOptions = [
    {
      value: 'system',
      label: `System (Currently ${systemScheme})`,
      icon: Monitor,
    },
    { value: 'light', label: 'Light', icon: Sun },
    { value: 'dark', label: 'Dark', icon: Moon },
  ];

  return (
    <div className="max-w-3xl space-y-6">
      <section className="surface-card rounded-3xl p-6 sm:p-7">
        <h2 className="text-lg font-bold">Student Profile</h2>
        <p className="text-xs text-muted mt-0.5">
          Manage your display name, semester goal, and appearance preferences.
        </p>

        <form onSubmit={handleSave} className="mt-5 space-y-4">
          <div>
            <label htmlFor="settings-email" className="block text-xs font-semibold mb-1.5">
              Account Email
            </label>
            <input
              id="settings-email"
              type="email"
              disabled
              value={user?.email || ''}
              className="w-full rounded-xl surface-elevated px-3.5 py-2.5 text-sm opacity-75 cursor-not-allowed"
            />
          </div>

          <div>
            <label htmlFor="settings-name" className="block text-xs font-semibold mb-1.5">
              Full Name
            </label>
            <input
              id="settings-name"
              type="text"
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your name"
              className="w-full rounded-xl surface-elevated px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label htmlFor="settings-goal" className="block text-xs font-semibold mb-1.5">
              Current Study Goal
            </label>
            <input
              id="settings-goal"
              type="text"
              value={studyGoal}
              onChange={(e) => setStudyGoal(e.target.value)}
              placeholder="e.g., Ace Algorithms Midterm & Complete Biology Notes"
              className="w-full rounded-xl surface-elevated px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <fieldset className="pt-2">
            <legend className="text-xs font-semibold mb-2.5">Color Theme</legend>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {themeOptions.map((opt) => {
                const Icon = opt.icon;
                const active = preference === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setTheme(opt.value)}
                    aria-pressed={active}
                    className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition ${
                      active
                        ? 'border-indigo-500 bg-indigo-500/10 text-indigo-500'
                        : 'border-[var(--border-subtle)] surface-elevated hover:opacity-90'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 transition disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        </form>
      </section>

      {/* System Health & Integration Diagnostics */}
      <section className="surface-card rounded-3xl p-6">
        <div className="flex items-center gap-2.5 mb-4">
          <ShieldCheck className="h-5 w-5 text-indigo-500" />
          <h3 className="text-base font-bold">Service Connectivity</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="surface-elevated rounded-2xl p-4 flex items-center justify-between">
            <span>Supabase Auth & pgvector</span>
            {backendStatus?.config?.supabaseConfigured ? (
              <span className="inline-flex items-center gap-1 text-emerald-500 font-semibold">
                <CheckCircle2 className="h-4 w-4" /> Connected
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-amber-500 font-semibold">
                <XCircle className="h-4 w-4" /> Missing Keys
              </span>
            )}
          </div>

          <div className="surface-elevated rounded-2xl p-4 flex items-center justify-between">
            <span>Google Gemini AI</span>
            {backendStatus?.config?.geminiConfigured ? (
              <span className="inline-flex items-center gap-1 text-emerald-500 font-semibold">
                <CheckCircle2 className="h-4 w-4" /> Connected
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-amber-500 font-semibold">
                <XCircle className="h-4 w-4" /> Missing Key
              </span>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
