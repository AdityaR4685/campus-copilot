import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpenCheck,
  Clock,
  FileText,
  Layers,
  MessageSquareText,
  RefreshCw,
  Sparkles,
  TrendingUp,
  Upload,
} from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { SkeletonCard, SkeletonList } from '../components/Skeleton.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card.jsx';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';

function formatShortDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

function QuizChartTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 shadow-md text-xs space-y-1">
      <p className="font-semibold text-foreground max-w-[14rem] truncate">{point.title}</p>
      <p className="text-muted-foreground">
        Score:{' '}
        <span className="font-semibold text-foreground tabular-nums">
          {point.score}/{point.total} ({point.percentage}%)
        </span>
      </p>
      <p className="text-[11px] text-muted-foreground">{point.dateLabel}</p>
    </div>
  );
}

export function DashboardPage() {
  const { profile, user } = useAuth();
  const [dashboardData, setDashboardData] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const [dashRes, docsRes, convRes, quizRes] = await Promise.all([
        apiRequest('/dashboard'),
        apiRequest('/documents').catch(() => ({ documents: [] })),
        apiRequest('/conversations').catch(() => ({ conversations: [] })),
        apiRequest('/quizzes').catch(() => ({ attempts: [] })),
      ]);
      setDashboardData(dashRes);
      setDocuments(docsRes.documents || []);
      setConversations(convRes.conversations || []);
      setAttempts(quizRes.attempts || []);
      setError('');
    } catch (err) {
      setError(err?.message || 'Could not load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const firstName =
    (profile?.fullName || user?.user_metadata?.full_name || 'Student').split(' ')[0];

  const stats = dashboardData?.stats || {
    totalDocuments: 0,
    readyDocuments: 0,
    totalPages: 0,
    totalConversations: 0,
    quizzesAttempted: 0,
    averageScore: null,
  };

  const chartData = useMemo(() => {
    if (!attempts.length) return [];
    return [...attempts]
      .sort((a, b) => new Date(a.completed_at).getTime() - new Date(b.completed_at).getTime())
      .slice(-12)
      .map((a, idx) => ({
        name: `#${idx + 1}`,
        title: a.quizzes?.title || 'Study Quiz',
        percentage: Math.round(Number(a.percentage) || 0),
        score: a.score,
        total: a.total_questions,
        dateLabel: formatShortDate(a.completed_at),
      }));
  }, [attempts]);

  const bestScore = useMemo(() => {
    if (!attempts.length) return null;
    return Math.max(...attempts.map((a) => Math.round(Number(a.percentage) || 0)));
  }, [attempts]);

  const recentDocuments = useMemo(() => documents.slice(0, 4), [documents]);
  const recentConversations = useMemo(() => conversations.slice(0, 4), [conversations]);
  const recentActivity = dashboardData?.recentActivity || [];

  const statCards = [
    {
      label: 'Total Documents',
      value: stats.totalDocuments,
      sub: `${stats.readyDocuments} indexed • ${stats.totalPages} pages`,
      icon: FileText,
      iconClass: 'text-indigo-600 dark:text-indigo-400 bg-indigo-500/10',
    },
    {
      label: 'AI Conversations',
      value: stats.totalConversations,
      sub: 'Citation-backed study threads',
      icon: MessageSquareText,
      iconClass: 'text-blue-600 dark:text-blue-400 bg-blue-500/10',
    },
    {
      label: 'Quizzes Completed',
      value: stats.quizzesAttempted,
      sub:
        bestScore !== null
          ? `Personal best ${bestScore}%`
          : 'Take a quiz to track accuracy',
      icon: BookOpenCheck,
      iconClass: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10',
    },
    {
      label: 'Average Quiz Score',
      value: stats.averageScore !== null ? `${stats.averageScore}%` : '—',
      sub: 'Across graded MCQ attempts',
      icon: TrendingUp,
      iconClass: 'text-violet-600 dark:text-violet-400 bg-violet-500/10',
    },
  ];

  const quickActions = [
    {
      title: 'Ask AI Study Chat',
      description: 'Query your notes with inline page citations.',
      to: '/chat',
      icon: MessageSquareText,
      tone: 'text-indigo-600 dark:text-indigo-400 bg-indigo-500/10',
    },
    {
      title: 'Upload Study PDF',
      description: 'Index lecture slides or chapters for RAG.',
      to: '/documents',
      icon: Upload,
      tone: 'text-blue-600 dark:text-blue-400 bg-blue-500/10',
    },
    {
      title: 'Generate Practice Quiz',
      description: 'Build 5, 10, or 15 MCQs from any document.',
      to: '/quizzes',
      icon: BookOpenCheck,
      tone: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10',
    },
    {
      title: 'Create Study Summary',
      description: 'Draft structured Markdown study guides.',
      to: '/summaries',
      icon: Sparkles,
      tone: 'text-violet-600 dark:text-violet-400 bg-violet-500/10',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="rounded-xl border border-border bg-card p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-2">
            <Badge variant="default">Study Overview</Badge>
            {stats.readyDocuments > 0 && (
              <span className="text-xs text-muted-foreground">
                {stats.readyDocuments} document{stats.readyDocuments === 1 ? '' : 's'} ready for Q&amp;A
              </span>
            )}
          </div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
            Welcome back, {firstName}
          </h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {profile?.studyGoal
              ? `Current goal: ${profile.studyGoal}`
              : 'Your unified workspace for PDF indexing, citation-backed Q&A, practice quizzes, and study guides.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            to="/documents"
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-border bg-card px-3.5 text-sm font-medium hover:bg-secondary transition-colors"
          >
            <Upload className="h-4 w-4 text-muted-foreground" />
            Upload PDF
          </Link>
          <Link
            to="/chat"
            className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-xs hover:opacity-92 transition"
          >
            <MessageSquareText className="h-4 w-4" />
            Open AI Chat
          </Link>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-sm text-red-500 flex items-center justify-between gap-3"
        >
          <span>{error}</span>
          <Button variant="outline" size="xs" onClick={loadDashboard}>
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </Button>
        </div>
      )}

      {/* KPI Metrics Row */}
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
                <Card key={card.label} className="p-5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-muted-foreground">
                      {card.label}
                    </span>
                    <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${card.iconClass}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                  </div>
                  <p className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight tabular-nums">
                    {card.value}
                  </p>
                  <p className="mt-1.5 text-xs text-muted-foreground">{card.sub}</p>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Quick Actions Strip */}
      <section aria-label="Quick actions">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.title}
                to={action.to}
                className="group rounded-xl border border-border bg-card p-4 flex items-start gap-3.5 shadow-xs hover:border-primary/40 transition-colors"
              >
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${action.tone}`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <h3 className="text-sm font-semibold truncate">{action.title}</h3>
                    <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground group-hover:text-primary transition-colors shrink-0" />
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground leading-snug">
                    {action.description}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Learning Performance Chart + Workspace Health */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-8 flex flex-col">
          <CardHeader className="flex flex-row items-start justify-between gap-3 pb-3">
            <div>
              <CardTitle>Learning Performance Overview</CardTitle>
              <CardDescription className="mt-1">
                Quiz accuracy progression across your recent graded attempts
              </CardDescription>
            </div>
            {stats.averageScore !== null && (
              <Badge variant="success" className="tabular-nums shrink-0">
                Avg {stats.averageScore}%
              </Badge>
            )}
          </CardHeader>
          <CardContent className="flex-1 pt-2">
            {loading ? (
              <div className="h-60 rounded-lg bg-secondary/60 animate-pulse-subtle" />
            ) : chartData.length === 0 ? (
              <div className="h-60 rounded-lg border border-dashed border-border bg-secondary/30 flex flex-col items-center justify-center text-center p-6">
                <BookOpenCheck className="h-8 w-8 text-muted-foreground/60 mb-2.5" />
                <p className="text-sm font-semibold">No quiz performance data yet</p>
                <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                  Complete a practice quiz generated from your study PDFs to visualize your accuracy trend over time.
                </p>
                <Link
                  to="/quizzes"
                  className="mt-4 inline-flex items-center gap-1.5 h-8 rounded-lg bg-primary px-3.5 text-xs font-medium text-primary-foreground hover:opacity-92 transition"
                >
                  Generate First Quiz
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ) : (
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 8, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="quizScoreFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#4f46e5" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                    <XAxis
                      dataKey="dateLabel"
                      tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tickFormatter={(v) => `${v}%`}
                      tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<QuizChartTooltip />} />
                    <Area
                      type="monotone"
                      dataKey="percentage"
                      stroke="#4f46e5"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#quizScoreFill)"
                      activeDot={{ r: 5, fill: '#4f46e5', stroke: '#ffffff', strokeWidth: 2 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-4 flex flex-col">
          <CardHeader className="pb-3">
            <CardTitle>Knowledge Base Index</CardTitle>
            <CardDescription className="mt-1">
              Real-time status of your study library
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1 flex flex-col justify-between space-y-5">
            {loading ? (
              <SkeletonList rows={3} />
            ) : (
              <>
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground flex items-center gap-2">
                      <Layers className="h-3.5 w-3.5 text-primary" />
                      Ready PDFs
                    </span>
                    <span className="font-semibold tabular-nums">
                      {stats.readyDocuments} / {stats.totalDocuments}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-secondary overflow-hidden">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{
                        width: `${
                          stats.totalDocuments > 0
                            ? Math.round((stats.readyDocuments / stats.totalDocuments) * 100)
                            : 0
                        }%`,
                      }}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 pt-2">
                    <div className="rounded-lg border border-border bg-secondary/50 p-3">
                      <p className="text-[11px] text-muted-foreground">Pages Indexed</p>
                      <p className="mt-1 text-lg font-bold tabular-nums">{stats.totalPages}</p>
                    </div>
                    <div className="rounded-lg border border-border bg-secondary/50 p-3">
                      <p className="text-[11px] text-muted-foreground">Quiz Best</p>
                      <p className="mt-1 text-lg font-bold tabular-nums">
                        {bestScore !== null ? `${bestScore}%` : '—'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-border bg-secondary/40 p-3.5 text-xs space-y-2">
                  <p className="font-semibold text-foreground">Recommended Next Step</p>
                  <p className="text-muted-foreground leading-relaxed">
                    {stats.totalDocuments === 0
                      ? 'Upload your first lecture PDF to unlock RAG chat, summaries, and quizzes.'
                      : stats.totalConversations === 0
                      ? 'Open AI Chat to ask questions backed by page-level citations.'
                      : stats.quizzesAttempted === 0
                      ? 'Generate a 5-question practice quiz to check retention.'
                      : 'Review recent chats or generate a new summary for upcoming exams.'}
                  </p>
                  <Link
                    to={
                      stats.totalDocuments === 0
                        ? '/documents'
                        : stats.totalConversations === 0
                        ? '/chat'
                        : stats.quizzesAttempted === 0
                        ? '/quizzes'
                        : '/summaries'
                    }
                    className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                  >
                    Go there now <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Recent Documents & Recent Conversations */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Recent Documents */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle>Recent Documents</CardTitle>
              <CardDescription className="mt-1">Latest uploaded course materials</CardDescription>
            </div>
            <Link to="/documents" className="text-xs font-medium text-primary hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent>
            {loading ? (
              <SkeletonList rows={3} />
            ) : recentDocuments.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-6 text-center">
                <FileText className="mx-auto h-7 w-7 text-muted-foreground/60 mb-2" />
                <p className="text-sm font-medium">No documents uploaded</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Upload a PDF to start indexing study notes.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {recentDocuments.map((doc) => (
                  <div
                    key={doc.id}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
                        <FileText className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{doc.title}</p>
                        <p className="text-xs text-muted-foreground truncate">
                          {doc.page_count || 0} pages • {formatShortDate(doc.created_at)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge
                        variant={
                          doc.status === 'ready'
                            ? 'success'
                            : doc.status === 'failed'
                            ? 'destructive'
                            : 'warning'
                        }
                        className="capitalize"
                      >
                        {doc.status}
                      </Badge>
                      {doc.status === 'ready' && (
                        <Link
                          to={`/chat?document=${doc.id}`}
                          className="text-xs font-medium text-primary hover:underline"
                        >
                          Chat
                        </Link>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent Conversations */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle>Recent Conversations</CardTitle>
              <CardDescription className="mt-1">Resume your latest study threads</CardDescription>
            </div>
            <Link to="/history" className="text-xs font-medium text-primary hover:underline">
              All chats
            </Link>
          </CardHeader>
          <CardContent>
            {loading ? (
              <SkeletonList rows={3} />
            ) : recentConversations.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-6 text-center">
                <MessageSquareText className="mx-auto h-7 w-7 text-muted-foreground/60 mb-2" />
                <p className="text-sm font-medium">No conversations yet</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Ask a question in AI Chat to start a thread.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {recentConversations.map((conv) => (
                  <Link
                    key={conv.id}
                    to={`/chat?conversation=${conv.id}`}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3 group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-blue-600 dark:text-blue-400">
                        <MessageSquareText className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate group-hover:text-primary transition-colors">
                          {conv.title}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          {conv.document?.title || 'All Documents'} • {conv.messageCount} msgs
                        </p>
                      </div>
                    </div>
                    <span className="text-xs text-muted-foreground shrink-0 tabular-nums">
                      {formatShortDate(conv.updatedAt)}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Recent Learning Activity Timeline */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <div>
            <CardTitle>Recent Learning Activity</CardTitle>
            <CardDescription className="mt-1">
              Combined timeline across uploads, AI study chats, and graded quizzes
            </CardDescription>
          </div>
          <Link to="/history" className="text-xs font-medium text-primary hover:underline">
            Full archive
          </Link>
        </CardHeader>
        <CardContent>
          {loading ? (
            <SkeletonList rows={4} />
          ) : recentActivity.length > 0 ? (
            <div className="divide-y divide-border">
              {recentActivity.map((item) => (
                <Link
                  key={item.id}
                  to={item.link}
                  className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0 hover:bg-secondary/40 -mx-2 px-2 rounded-lg transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary">
                      {item.type === 'document' ? (
                        <FileText className="h-4 w-4 text-primary" />
                      ) : item.type === 'chat' ? (
                        <MessageSquareText className="h-4 w-4 text-blue-500" />
                      ) : (
                        <BookOpenCheck className="h-4 w-4 text-emerald-500" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{item.title}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{item.meta}</p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground shrink-0 tabular-nums">
                    <Clock className="h-3 w-3" />
                    {formatShortDate(item.timestamp)}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-border p-8 text-center">
              <p className="font-semibold text-sm">No study activity recorded yet</p>
              <p className="text-xs text-muted-foreground mt-1">
                Upload your first PDF lecture or textbook to start chatting and generating quizzes.
              </p>
              <Link
                to="/documents"
                className="mt-4 inline-flex items-center gap-1.5 h-8 rounded-lg bg-primary px-4 text-xs font-medium text-primary-foreground hover:opacity-92 transition"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload PDF
              </Link>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
