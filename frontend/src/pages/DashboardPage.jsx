import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  BookOpenCheck,
  Clock,
  FileText,
  MessageSquareText,
  Sparkles,
  TrendingUp,
  Upload,
} from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { SkeletonCard, SkeletonList } from '../components/Skeleton.jsx';

export function DashboardPage() {
  const { profile, user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest('/dashboard')
      .then((res) => {
        if (active) {
          setData(res);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Could not load dashboard metrics.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const firstName =
    (profile?.fullName || user?.user_metadata?.full_name || 'Student').split(' ')[0];

  const stats = data?.stats || {
    totalDocuments: 0,
    readyDocuments: 0,
    totalPages: 0,
    totalConversations: 0,
    quizzesAttempted: 0,
    averageScore: null,
  };

  const statCards = [
    {
      label: 'Uploaded Documents',
      value: stats.totalDocuments,
      sub: `${stats.readyDocuments} indexed • ${stats.totalPages} pages`,
      icon: FileText,
      accent: 'text-indigo-500 bg-indigo-500/10',
    },
    {
      label: 'AI Conversations',
      value: stats.totalConversations,
      sub: 'Grounded RAG study chats',
      icon: MessageSquareText,
      accent: 'text-sky-500 bg-sky-500/10',
    },
    {
      label: 'Quizzes Attempted',
      value: stats.quizzesAttempted,
      sub:
        stats.averageScore !== null
          ? `Avg. accuracy ${stats.averageScore}%`
          : 'No quiz attempts yet',
      icon: BookOpenCheck,
      accent: 'text-emerald-500 bg-emerald-500/10',
    },
    {
      label: 'Average Quiz Score',
      value: stats.averageScore !== null ? `${stats.averageScore}%` : '—',
      sub: 'Across graded MCQ sessions',
      icon: TrendingUp,
      accent: 'text-violet-500 bg-violet-500/10',
    },
  ];

  const quickActions = [
    {
      title: 'Upload Study PDF',
      description: 'Ingest lecture slides, papers, or textbook chapters for instant RAG search.',
      to: '/documents',
      icon: Upload,
      color: 'from-indigo-600 to-violet-600',
    },
    {
      title: 'Start AI Study Chat',
      description: 'Ask questions and get answers with exact document names and page citations.',
      to: '/chat',
      icon: MessageSquareText,
      color: 'from-sky-600 to-indigo-600',
    },
    {
      title: 'Generate Practice Quiz',
      description: 'Test yourself with 5, 10, or 15 AI-generated MCQs from your notes.',
      to: '/quizzes',
      icon: BookOpenCheck,
      color: 'from-emerald-600 to-teal-600',
    },
  ];

  return (
    <div className="space-y-8">
      {/* Hero greeting */}
      <section className="surface-card rounded-3xl p-6 sm:p-8 relative overflow-hidden">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/10 px-3 py-1 text-xs font-semibold text-indigo-500 mb-3">
            <Sparkles className="h-3.5 w-3.5" />
            Study Command Center
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Welcome back, {firstName}
          </h2>
          <p className="mt-2 text-sm sm:text-base text-muted leading-relaxed">
            {profile?.studyGoal
              ? `Current goal: ${profile.studyGoal}`
              : 'Upload your course PDFs, ask citation-backed questions, generate practice quizzes, and master key concepts faster.'}
          </p>
        </div>
      </section>

      {error && (
        <div className="rounded-2xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-500">
          {error}
        </div>
      )}

      {/* Stat Cards */}
      <section aria-label="Study metrics">
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {statCards.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.label}
                  className="surface-card rounded-2xl p-5 transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                      {card.label}
                    </span>
                    <div className={`rounded-xl p-2 ${card.accent}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                  </div>
                  <p className="mt-3 text-3xl font-bold tracking-tight">{card.value}</p>
                  <p className="mt-1.5 text-xs text-muted">{card.sub}</p>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Quick Actions */}
      <section aria-label="Quick actions">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold">Quick Actions</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.title}
                to={action.to}
                className="group surface-card rounded-2xl p-5 flex flex-col justify-between transition hover:border-indigo-500/50 hover:shadow-md"
              >
                <div>
                  <div
                    className={`inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${action.color} text-white shadow-sm`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <h4 className="mt-4 font-bold text-base flex items-center justify-between">
                    {action.title}
                    <ArrowUpRight className="h-4 w-4 text-muted group-hover:text-indigo-500 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
                  </h4>
                  <p className="mt-1.5 text-sm text-muted leading-relaxed">
                    {action.description}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Recent Activity */}
      <section aria-label="Recent activity">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold">Recent Activity</h3>
          <Link to="/history" className="text-xs font-semibold text-indigo-500 hover:underline">
            View full history
          </Link>
        </div>

        {loading ? (
          <SkeletonList rows={4} />
        ) : data?.recentActivity?.length > 0 ? (
          <div className="surface-card rounded-2xl divide-y divide-[var(--border-subtle)] overflow-hidden">
            {data.recentActivity.map((item) => (
              <Link
                key={item.id}
                to={item.link}
                className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-slate-500/5 transition"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl surface-elevated">
                    {item.type === 'document' ? (
                      <FileText className="h-4 w-4 text-indigo-500" />
                    ) : item.type === 'chat' ? (
                      <MessageSquareText className="h-4 w-4 text-sky-500" />
                    ) : (
                      <BookOpenCheck className="h-4 w-4 text-emerald-500" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{item.title}</p>
                    <p className="text-xs text-muted mt-0.5">{item.meta}</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-xs text-muted shrink-0">
                  <Clock className="h-3.5 w-3.5" />
                  {new Date(item.timestamp).toLocaleDateString()}
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <div className="surface-card rounded-2xl p-8 text-center">
            <p className="font-semibold">No study activity yet</p>
            <p className="text-sm text-muted mt-1">
              Upload your first PDF lecture or textbook to start chatting and generating quizzes.
            </p>
            <Link
              to="/documents"
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 transition"
            >
              <Upload className="h-4 w-4" />
              Upload PDF
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}
