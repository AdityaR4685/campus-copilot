import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpenCheck,
  Eye,
  EyeOff,
  FileSearch,
  GraduationCap,
  Moon,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { ConfigBanner } from '../components/ConfigBanner.jsx';
import { Button } from '../components/ui/button.jsx';
import { Input } from '../components/ui/input.jsx';

const HIGHLIGHTS = [
  {
    icon: FileSearch,
    title: 'Private PDF Library',
    description: 'Your uploaded lecture slides and textbooks are isolated per student account.',
  },
  {
    icon: Sparkles,
    title: 'Instant Study Guides',
    description: 'Synthesize key concepts, definitions, and formulas in clean Markdown.',
  },
  {
    icon: BookOpenCheck,
    title: 'Practice Assessments',
    description: 'Track quiz scores over time and review explanations linked to source pages.',
  },
];

export function RegisterPage() {
  const { user, signUp } = useAuth();
  const { resolvedScheme, toggleComfortTheme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmationSent, setConfirmationSent] = useState(false);

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  const passwordTooShort = passwordTouched && password.length > 0 && password.length < 8;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!fullName.trim()) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    if (password.length < 8) {
      setPasswordTouched(true);
      setErrorMsg('Password must be at least 8 characters long.');
      return;
    }

    setSubmitting(true);
    try {
      const data = await signUp({
        fullName,
        email: email.trim(),
        password,
      });

      if (data?.session) {
        showToast('Account created! Welcome to Campus Copilot.', 'success');
        navigate('/dashboard', { replace: true });
      } else {
        setConfirmationSent(true);
        showToast('Check your email to confirm your student account.', 'info');
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground grid grid-cols-1 lg:grid-cols-2 relative">
      <div className="fixed top-4 right-4 z-20">
        <Button
          variant="outline"
          size="icon-sm"
          onClick={toggleComfortTheme}
          aria-label={resolvedScheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        >
          {resolvedScheme === 'dark' ? (
            <Sun className="h-4 w-4 text-amber-400" />
          ) : (
            <Moon className="h-4 w-4 text-primary" />
          )}
        </Button>
      </div>

      {/* Supporting Product Panel (Desktop) */}
      <aside className="hidden lg:flex flex-col justify-between p-12 border-r border-border bg-card">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight leading-none">Campus Copilot</p>
            <p className="text-xs text-muted-foreground mt-0.5">AI Learning Workspace</p>
          </div>
        </div>

        <div className="max-w-md space-y-8">
          <div className="space-y-3">
            <h2 className="text-3xl font-bold tracking-tight leading-tight">
              Build a smarter study workflow in minutes.
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Create your student workspace to upload course PDFs, chat with inline page citations, and prepare for exams with targeted quizzes.
            </p>
          </div>

          <div className="space-y-4">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="flex items-start gap-3.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary mt-0.5">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">{item.title}</p>
                    <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <p className="text-xs text-muted-foreground">
          Built with Supabase pgvector retrieval and Gemini AI.
        </p>
      </aside>

      {/* Registration Form Column */}
      <main className="flex flex-col justify-center px-4 sm:px-8 py-12">
        <div className="mx-auto w-full max-w-md space-y-5">
          <ConfigBanner />

          <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-xs">
            <div className="flex items-center gap-3 mb-6">
              <div className="flex lg:hidden h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <GraduationCap className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight">Create student account</h1>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Start chatting with your lecture slides and textbooks
                </p>
              </div>
            </div>

            {confirmationSent ? (
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-5 text-sm space-y-3">
                <p className="font-semibold text-emerald-600 dark:text-emerald-400">
                  Verification Email Sent
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  We sent a confirmation link to <strong className="text-foreground">{email}</strong>.
                  Confirm your email address, then sign in to access your study workspace.
                </p>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                >
                  Go to Sign In <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ) : (
              <>
                {errorMsg && (
                  <div
                    role="alert"
                    className="mb-5 rounded-lg border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs sm:text-sm text-red-500"
                  >
                    {errorMsg}
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label htmlFor="full-name" className="block text-xs font-semibold mb-1.5">
                      Full name
                    </label>
                    <Input
                      id="full-name"
                      name="full_name"
                      type="text"
                      autoComplete="name"
                      enterKeyHint="next"
                      required
                      value={fullName}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        if (errorMsg) setErrorMsg('');
                      }}
                      placeholder="Alex Rivera"
                    />
                  </div>

                  <div>
                    <label htmlFor="email" className="block text-xs font-semibold mb-1.5">
                      Email address
                    </label>
                    <Input
                      id="email"
                      name="email"
                      type="email"
                      autoComplete="username"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      enterKeyHint="next"
                      required
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (errorMsg) setErrorMsg('');
                      }}
                      placeholder="alex@university.edu"
                    />
                  </div>

                  <div>
                    <label htmlFor="new-password" className="block text-xs font-semibold mb-1.5">
                      Password
                    </label>
                    <div className="relative">
                      <Input
                        id="new-password"
                        name="new_password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        minLength={8}
                        enterKeyHint="done"
                        aria-invalid={passwordTooShort}
                        aria-describedby="password-hint"
                        required
                        value={password}
                        onBlur={() => setPasswordTouched(true)}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (errorMsg) setErrorMsg('');
                        }}
                        placeholder="Create a strong password"
                        className="pr-10"
                      />
                      <button
                        type="button"
                        aria-pressed={showPassword}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                    <p
                      id="password-hint"
                      className={`mt-1.5 text-xs ${
                        passwordTooShort ? 'text-red-500 font-medium' : 'text-muted-foreground'
                      }`}
                    >
                      {passwordTooShort
                        ? `Password needs ${8 - password.length} more character(s) (minimum 8).`
                        : 'At least 8 characters.'}
                    </p>
                  </div>

                  <Button type="submit" disabled={submitting} className="w-full" size="lg">
                    {submitting ? 'Creating account...' : 'Create Account'}
                    {!submitting && <ArrowRight className="h-4 w-4" />}
                  </Button>
                </form>
              </>
            )}

            <p className="mt-6 pt-5 border-t border-border text-center text-xs sm:text-sm text-muted-foreground">
              Already have an account?{' '}
              <Link to="/login" className="font-semibold text-primary hover:underline">
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
