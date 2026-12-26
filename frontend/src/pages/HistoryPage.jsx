import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  BookOpenCheck,
  MessageSquareText,
  Search,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { SkeletonList } from '../components/Skeleton.jsx';

export function HistoryPage() {
  const { showToast } = useToast();
  const [conversations, setConversations] = useState([]);
  const [attempts, setAttempts] = useState([]);
  const [stats, setStats] = useState(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadHistory = useCallback(async () => {
    setLoading(true);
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
      showToast(err?.message || 'Failed to load study history.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const filteredConversations = conversations.filter((c) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      c.title.toLowerCase().includes(q) ||
      (c.lastMessagePreview || '').toLowerCase().includes(q) ||
      (c.document?.title || '').toLowerCase().includes(q)
    );
  });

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
      {/* Learning Statistics Summary */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="surface-card rounded-2xl p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Total Study Chats
          </p>
          <p className="mt-2 text-3xl font-bold">{stats?.totalConversations ?? 0}</p>
          <p className="mt-1 text-xs text-muted">Saved conversation threads</p>
        </div>
        <div className="surface-card rounded-2xl p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Quizzes Completed
          </p>
          <p className="mt-2 text-3xl font-bold">{stats?.quizzesAttempted ?? 0}</p>
          <p className="mt-1 text-xs text-muted">Graded MCQ attempts</p>
        </div>
        <div className="surface-card rounded-2xl p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Overall Accuracy
          </p>
          <p className="mt-2 text-3xl font-bold">
            {stats?.averageScore !== null && stats?.averageScore !== undefined
              ? `${stats.averageScore}%`
              : '—'}
          </p>
          <p className="mt-1 text-xs text-muted">Mean score across all attempts</p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Conversation Archive */}
        <section className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold">Past Conversations</h2>
            <search className="relative w-full sm:w-64">
              <Search className="h-4 w-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Search chat history"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search chats..."
                className="w-full rounded-xl surface-elevated pl-9 pr-3 py-2 text-xs outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </search>
          </div>

          {loading ? (
            <SkeletonList rows={4} />
          ) : filteredConversations.length === 0 ? (
            <div className="surface-card rounded-2xl p-8 text-center text-sm text-muted">
              No matching conversations found.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredConversations.map((conv) => (
                <div
                  key={conv.id}
                  className="surface-card rounded-2xl p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <MessageSquareText className="h-4 w-4 text-indigo-500 shrink-0" />
                      <h3 className="text-sm font-bold truncate">{conv.title}</h3>
                    </div>
                    {conv.lastMessagePreview && (
                      <p className="text-xs text-muted mt-1 line-clamp-1">
                        {conv.lastMessagePreview}
                      </p>
                    )}
                    <p className="text-[11px] text-muted mt-1.5">
                      {conv.document?.title || 'All Documents'} • {conv.messageCount} messages •{' '}
                      {new Date(conv.updatedAt).toLocaleString()}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      to={`/chat?conversation=${conv.id}`}
                      className="inline-flex items-center gap-1 rounded-xl bg-indigo-600/10 text-indigo-500 px-3 py-1.5 text-xs font-semibold hover:bg-indigo-600/20"
                    >
                      Open
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(conv)}
                      aria-label={`Delete ${conv.title}`}
                      className="rounded-xl p-1.5 text-muted hover:text-red-500 hover:bg-red-500/10"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Quiz Performance Breakdown */}
        <section className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Quiz Performance</h2>
            <Link to="/quizzes" className="text-xs font-semibold text-indigo-500 hover:underline">
              Open Quiz Generator
            </Link>
          </div>

          {loading ? (
            <SkeletonList rows={3} />
          ) : attempts.length === 0 ? (
            <div className="surface-card rounded-2xl p-8 text-center text-sm text-muted">
              <Award className="mx-auto h-8 w-8 text-muted opacity-60 mb-2" />
              No quiz attempts recorded yet.
            </div>
          ) : (
            <div className="surface-card rounded-2xl p-4 space-y-4">
              {attempts.slice(0, 10).map((attempt) => {
                const pct = Number(attempt.percentage) || 0;
                return (
                  <div key={attempt.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-semibold truncate flex items-center gap-1.5">
                        <BookOpenCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                        {attempt.quizzes?.title || 'Quiz'}
                      </span>
                      <span className="font-bold shrink-0">
                        {attempt.score}/{attempt.total_questions} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full surface-elevated overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          pct >= 75
                            ? 'bg-emerald-500'
                            : pct >= 50
                            ? 'bg-amber-500'
                            : 'bg-red-500'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(4, pct))}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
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
