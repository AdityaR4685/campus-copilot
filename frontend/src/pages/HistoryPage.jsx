import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  BookOpenCheck,
  Clock,
  MessageSquareText,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { SkeletonList } from '../components/Skeleton.jsx';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card.jsx';
import { Input } from '../components/ui/input.jsx';
import { Progress } from '../components/ui/progress.jsx';

function groupByDate(conversations) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86400000;
  const startOfWeek = startOfToday - 7 * 86400000;

  const groups = {
    Today: [],
    Yesterday: [],
    'Previous 7 Days': [],
    Older: [],
  };

  for (const conv of conversations) {
    const ts = new Date(conv.updatedAt || conv.createdAt || Date.now()).getTime();
    if (ts >= startOfToday) {
      groups.Today.push(conv);
    } else if (ts >= startOfYesterday) {
      groups.Yesterday.push(conv);
    } else if (ts >= startOfWeek) {
      groups['Previous 7 Days'].push(conv);
    } else {
      groups.Older.push(conv);
    }
  }

  return Object.entries(groups).filter(([, items]) => items.length > 0);
}

export function HistoryPage() {
  const { showToast } = useToast();
  const [conversations, setConversations] = useState([]);
  const [attempts, setAttempts] = useState([]);
  const [stats, setStats] = useState(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [convRes, quizRes, dashRes] = await Promise.all([
        apiRequest('/conversations'),
        apiRequest('/quizzes'),
        apiRequest('/dashboard'),
      ]);
      setConversations(convRes.conversations || []);
      setAttempts(quizRes.attempts || []);
      setStats(dashRes.stats || null);
    } catch (err) {
      const msg = err?.message || 'Failed to load study history.';
      setLoadError(msg);
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const filteredConversations = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        (c.title || '').toLowerCase().includes(q) ||
        (c.lastMessagePreview || '').toLowerCase().includes(q) ||
        (c.document?.title || '').toLowerCase().includes(q)
    );
  }, [conversations, query]);

  const groupedConversations = useMemo(
    () => groupByDate(filteredConversations),
    [filteredConversations]
  );

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/conversations/${deleteTarget.id}`, { method: 'DELETE' });
      setConversations((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      setDeleteTarget(null);
      showToast('Conversation deleted.', 'success');
    } catch (err) {
      showToast(err?.message || 'Failed to delete conversation.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {loadError && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-sm text-red-500 flex items-center justify-between gap-3"
        >
          <span>{loadError}</span>
          <Button variant="outline" size="xs" onClick={loadHistory}>
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </Button>
        </div>
      )}

      {/* Summary KPI Row */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-5">
          <p className="text-xs font-medium text-muted-foreground">Total Study Chats</p>
          <p className="mt-2 text-2xl sm:text-3xl font-bold tabular-nums">
            {stats?.totalConversations ?? 0}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Saved conversation threads</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-muted-foreground">Quizzes Completed</p>
          <p className="mt-2 text-2xl sm:text-3xl font-bold tabular-nums">
            {stats?.quizzesAttempted ?? 0}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Graded MCQ attempts</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-muted-foreground">Overall Accuracy</p>
          <p className="mt-2 text-2xl sm:text-3xl font-bold tabular-nums">
            {stats?.averageScore !== null && stats?.averageScore !== undefined
              ? `${stats.averageScore}%`
              : '—'}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Mean score across all attempts</p>
        </Card>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Date-Grouped Conversation Archive */}
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border">
            <div>
              <CardTitle>Past Conversations</CardTitle>
              <CardDescription className="mt-1">
                Search and resume any previous study discussion
              </CardDescription>
            </div>
            <search className="relative w-full sm:w-60">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                type="search"
                aria-label="Search chat history"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search chats..."
                className="h-8 pl-8 text-xs"
              />
            </search>
          </CardHeader>

          <CardContent className="pt-5">
            {loading ? (
              <SkeletonList rows={4} />
            ) : conversations.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-8 text-center">
                <MessageSquareText className="mx-auto h-8 w-8 text-muted-foreground/50 mb-2" />
                <p className="text-sm font-semibold">No study conversations yet</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Ask questions about your PDFs in AI Chat to build your study archive.
                </p>
                <Link
                  to="/chat"
                  className="mt-4 inline-flex items-center gap-1.5 h-8 rounded-lg bg-primary px-4 text-xs font-medium text-primary-foreground hover:opacity-92 transition"
                >
                  Start AI Chat
                </Link>
              </div>
            ) : groupedConversations.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground space-y-3">
                <p>No conversations match &ldquo;{query}&rdquo;.</p>
                <Button variant="outline" size="xs" onClick={() => setQuery('')}>
                  Clear search
                </Button>
              </div>
            ) : (
              <div className="space-y-6">
                {groupedConversations.map(([groupLabel, items]) => (
                  <div key={groupLabel} className="space-y-2.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {groupLabel}
                      </span>
                      <div className="h-px flex-1 bg-border" />
                    </div>

                    <div className="space-y-2">
                      {items.map((conv) => (
                        <div
                          key={conv.id}
                          className="rounded-xl border border-border bg-secondary/20 p-3.5 flex items-start sm:items-center justify-between gap-3 hover:border-primary/35 transition-colors"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center gap-2">
                              <MessageSquareText className="h-3.5 w-3.5 text-primary shrink-0" />
                              <h3 className="text-sm font-semibold truncate">{conv.title}</h3>
                            </div>
                            {conv.lastMessagePreview && (
                              <p className="text-xs text-muted-foreground line-clamp-1">
                                {conv.lastMessagePreview}
                              </p>
                            )}
                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              <Badge variant="secondary">
                                {conv.document?.title || 'All Documents'}
                              </Badge>
                              <span className="text-[11px] text-muted-foreground tabular-nums">
                                {conv.messageCount} messages
                              </span>
                              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground tabular-nums">
                                <Clock className="h-3 w-3" />
                                {new Date(conv.updatedAt).toLocaleString(undefined, {
                                  month: 'short',
                                  day: 'numeric',
                                  hour: 'numeric',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <Link
                              to={`/chat?conversation=${conv.id}`}
                              className="inline-flex items-center gap-1 h-7 rounded-md bg-primary/10 text-primary px-2.5 text-xs font-medium hover:bg-primary/18 transition-colors"
                            >
                              Open
                              <ArrowRight className="h-3 w-3" />
                            </Link>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => setDeleteTarget(conv)}
                              aria-label={`Delete ${conv.title}`}
                              className="text-muted-foreground hover:text-red-500 hover:bg-red-500/10"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Quiz Attempts & Score Breakdown */}
        <Card className="lg:col-span-5 self-start">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-4 border-b border-border">
            <div>
              <CardTitle>Quiz Attempts</CardTitle>
              <CardDescription className="mt-1">Click any attempt to review answers</CardDescription>
            </div>
            <Link to="/quizzes" className="text-xs font-medium text-primary hover:underline">
              Quiz Generator
            </Link>
          </CardHeader>

          <CardContent className="pt-5">
            {loading ? (
              <SkeletonList rows={3} />
            ) : attempts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
                <Award className="mx-auto h-8 w-8 text-muted-foreground/50 mb-2" />
                No quiz attempts recorded yet.
              </div>
            ) : (
              <div className="space-y-3">
                {attempts.slice(0, 10).map((attempt) => {
                  const pct = Math.round(Number(attempt.percentage) || 0);
                  const barColor =
                    pct >= 75
                      ? 'bg-emerald-500'
                      : pct >= 50
                      ? 'bg-amber-500'
                      : 'bg-red-500';
                  return (
                    <Link
                      key={attempt.id}
                      to={`/quizzes?quiz=${attempt.quiz_id}&attempt=${attempt.id}`}
                      className="block rounded-xl border border-border bg-secondary/20 p-3 hover:border-primary/40 transition-colors space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs gap-2">
                        <span className="font-semibold truncate flex items-center gap-1.5">
                          <BookOpenCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                          {attempt.quizzes?.title || 'Quiz'}
                        </span>
                        <span className="font-bold shrink-0 tabular-nums">
                          {attempt.score}/{attempt.total_questions} ({pct}%)
                        </span>
                      </div>
                      <Progress
                        value={Math.max(4, pct)}
                        indicatorClassName={barColor}
                        className="h-1.5"
                      />
                      <p className="text-[11px] text-muted-foreground tabular-nums">
                        {new Date(attempt.completed_at).toLocaleDateString()} • Click to review explanations
                      </p>
                    </Link>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete conversation?"
        description={
          deleteTarget
            ? `Permanently delete "${deleteTarget.title}" from your chat history?`
            : ''
        }
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onCancel={() => !deleting && setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
