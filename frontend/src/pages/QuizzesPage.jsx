import { useCallback, useEffect, useState } from 'react';
import {
  Award,
  BookOpenCheck,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { SkeletonList } from '../components/Skeleton.jsx';

export function QuizzesPage() {
  const { showToast } = useToast();
  const [documents, setDocuments] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [documentId, setDocumentId] = useState('');
  const [topic, setTopic] = useState('');
  const [questionCount, setQuestionCount] = useState(5);
  const [generating, setGenerating] = useState(false);

  const [activeQuiz, setActiveQuiz] = useState(null);
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [gradedResult, setGradedResult] = useState(null);

  const readyDocs = documents.filter((d) => d.status === 'ready');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [docsRes, quizRes] = await Promise.all([
        apiRequest('/documents'),
        apiRequest('/quizzes'),
      ]);
      const docs = docsRes.documents || [];
      setDocuments(docs);
      setQuizzes(quizRes.quizzes || []);
      setAttempts(quizRes.attempts || []);
      const firstReady = docs.find((d) => d.status === 'ready');
      if (firstReady) {
        setDocumentId((prev) => prev || firstReady.id);
      }
    } catch (err) {
      showToast(err?.message || 'Failed to load quizzes.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!documentId && !topic.trim()) {
      showToast('Select a ready PDF document or enter a topic.', 'error');
      return;
    }

    setGenerating(true);
    setGradedResult(null);
    try {
      const data = await apiRequest('/quizzes/generate', {
        method: 'POST',
        body: JSON.stringify({
          documentId: documentId || null,
          topic: topic.trim(),
          questionCount,
        }),
      });
      setActiveQuiz(data.quiz);
      setSelectedAnswers({});
      showToast(`Generated ${data.quiz.questions.length}-question quiz!`, 'success');
      await loadAll();
    } catch (err) {
      showToast(err?.message || 'Failed to generate quiz.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleOpenQuiz = async (quizId) => {
    try {
      const data = await apiRequest(`/quizzes/${quizId}`);
      setActiveQuiz(data.quiz);
      setSelectedAnswers({});
      setGradedResult(null);
    } catch (err) {
      showToast(err?.message || 'Failed to load quiz.', 'error');
    }
  };

  const handleReviewAttempt = async (quizId, attemptId) => {
    try {
      const data = await apiRequest(`/quizzes/${quizId}/attempts/${attemptId}`);
      setActiveQuiz(null);
      setGradedResult(data);
    } catch (err) {
      showToast(err?.message || 'Failed to load attempt review.', 'error');
    }
  };

  const handleSubmitQuiz = async (e) => {
    e.preventDefault();
    if (!activeQuiz) return;

    const answersPayload = activeQuiz.questions.map((q) => ({
      questionId: q.id,
      selectedIndex:
        selectedAnswers[q.id] !== undefined ? Number(selectedAnswers[q.id]) : null,
    }));

    setSubmitting(true);
    try {
      const result = await apiRequest(`/quizzes/${activeQuiz.id}/submit`, {
        method: 'POST',
        body: JSON.stringify({ answers: answersPayload }),
      });
      setGradedResult(result);
      setActiveQuiz(null);
      showToast(`Quiz scored: ${result.score}/${result.totalQuestions} (${result.percentage}%)`, 'success');
      await loadAll();
    } catch (err) {
      showToast(err?.message || 'Failed to submit quiz.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteQuiz = async (quizId) => {
    try {
      await apiRequest(`/quizzes/${quizId}`, { method: 'DELETE' });
      setQuizzes((prev) => prev.filter((q) => q.id !== quizId));
      showToast('Quiz deleted.', 'success');
    } catch (err) {
      showToast(err?.message || 'Failed to delete quiz.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Generator Form */}
      <section className="surface-card rounded-3xl p-6">
        <div className="flex items-center gap-2.5 mb-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold">AI Quiz Generator</h2>
            <p className="text-xs text-muted">
              Generate grounded 4-option multiple choice quizzes from your study PDFs.
            </p>
          </div>
        </div>

        <form onSubmit={handleGenerate} className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-4">
            <label htmlFor="quiz-doc" className="block text-xs font-semibold mb-1.5">
              Source Document
            </label>
            <select
              id="quiz-doc"
              value={documentId}
              onChange={(e) => setDocumentId(e.target.value)}
              className="w-full rounded-xl surface-elevated px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">Search across all ready PDFs</option>
              {readyDocs.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.title}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4">
            <label htmlFor="quiz-topic" className="block text-xs font-semibold mb-1.5">
              Topic Focus (optional)
            </label>
            <input
              id="quiz-topic"
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g., Backpropagation, Eigenvalues"
              className="w-full rounded-xl surface-elevated px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="quiz-count" className="block text-xs font-semibold mb-1.5">
              Questions
            </label>
            <select
              id="quiz-count"
              value={questionCount}
              onChange={(e) => setQuestionCount(Number(e.target.value))}
              className="w-full rounded-xl surface-elevated px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value={5}>5 Questions</option>
              <option value={10}>10 Questions</option>
              <option value={15}>15 Questions</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={generating || readyDocs.length === 0}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 transition disabled:opacity-50"
            >
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Building...
                </>
              ) : (
                'Generate'
              )}
            </button>
          </div>
        </form>
      </section>

      {/* Active Quiz Player */}
      {activeQuiz && (
        <section className="surface-card rounded-3xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-subtle">
            <div>
              <h3 className="text-lg font-bold">{activeQuiz.title}</h3>
              <p className="text-xs text-muted mt-0.5">
                {activeQuiz.questions.length} Questions • Select one option per question
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveQuiz(null)}
              className="rounded-xl surface-elevated px-3 py-1.5 text-xs font-medium"
            >
              Close Quiz
            </button>
          </div>

          <form onSubmit={handleSubmitQuiz} className="space-y-6">
            {activeQuiz.questions.map((q, idx) => (
              <fieldset
                key={q.id}
                className="surface-elevated rounded-2xl p-5 space-y-3 border border-subtle"
              >
                <legend className="text-sm font-bold px-1">
                  {idx + 1}. {q.question}
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {q.options.map((opt, optIdx) => {
                    const checked = selectedAnswers[q.id] === optIdx;
                    return (
                      <label
                        key={optIdx}
                        className={`flex items-start gap-3 rounded-xl border p-3 text-sm cursor-pointer transition ${
                          checked
                            ? 'border-indigo-500 bg-indigo-500/10 font-medium'
                            : 'border-[var(--border-subtle)] hover:border-indigo-500/40'
                        }`}
                      >
                        <input
                          type="radio"
                          name={`question-${q.id}`}
                          value={optIdx}
                          checked={checked}
                          onChange={() =>
                            setSelectedAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                          }
                          className="mt-1 shrink-0"
                        />
                        <span>{opt}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ))}

            <div className="flex items-center justify-between gap-4">
              <p className="text-xs text-muted">
                Answered {Object.keys(selectedAnswers).length} of {activeQuiz.questions.length}
              </p>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 transition disabled:opacity-60"
              >
                {submitting ? 'Grading...' : 'Submit & Grade Quiz'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Graded Result & Explanations */}
      {gradedResult && (
        <section className="surface-card rounded-3xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-subtle">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500">
                <Award className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold">{gradedResult.quizTitle} — Results</h3>
                <p className="text-sm text-muted">
                  Score: <strong>{gradedResult.score}</strong> / {gradedResult.totalQuestions} (
                  <strong>{gradedResult.percentage}%</strong>)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setGradedResult(null)}
              className="rounded-xl surface-elevated px-3.5 py-2 text-xs font-medium"
            >
              Dismiss Review
            </button>
          </div>

          <div className="space-y-4">
            {gradedResult.results.map((item, idx) => (
              <div
                key={item.questionId}
                className={`rounded-2xl border p-4 space-y-2.5 ${
                  item.isCorrect
                    ? 'border-emerald-500/40 bg-emerald-500/5'
                    : 'border-red-500/40 bg-red-500/5'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-bold">
                    {idx + 1}. {item.question}
                  </p>
                  {item.isCorrect ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-500 shrink-0">
                      <CheckCircle2 className="h-4 w-4" /> Correct
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-500 shrink-0">
                      <XCircle className="h-4 w-4" /> Incorrect
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {item.options.map((opt, optIdx) => {
                    const isRight = optIdx === item.correctIndex;
                    const isPicked = optIdx === item.selectedIndex;
                    return (
                      <div
                        key={optIdx}
                        className={`rounded-xl px-3 py-2 border ${
                          isRight
                            ? 'border-emerald-500/60 bg-emerald-500/15 font-semibold'
                            : isPicked
                            ? 'border-red-500/60 bg-red-500/15'
                            : 'border-[var(--border-subtle)] surface-card'
                        }`}
                      >
                        {opt}
                        {isRight && ' (Correct)'}
                        {isPicked && !isRight && ' (Your choice)'}
                      </div>
                    );
                  })}
                </div>

                <p className="text-xs text-muted leading-relaxed">
                  <strong>Explanation (p. {item.sourcePage}):</strong> {item.explanation}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Saved Quizzes & Attempt History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="space-y-3">
          <h3 className="text-base font-bold">Your Quizzes ({quizzes.length})</h3>
          {loading ? (
            <SkeletonList rows={3} />
          ) : quizzes.length === 0 ? (
            <div className="surface-card rounded-2xl p-6 text-center text-sm text-muted">
              No quizzes generated yet. Generate one from your study documents above.
            </div>
          ) : (
            <div className="space-y-2.5">
              {quizzes.map((q) => (
                <div
                  key={q.id}
                  className="surface-card rounded-2xl p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-sm truncate">{q.title}</p>
                    <p className="text-xs text-muted mt-0.5 truncate">
                      {q.questionCount} questions • {q.attemptsCount} attempt
                      {q.attemptsCount === 1 ? '' : 's'}
                      {q.bestScore !== null ? ` • Best: ${q.bestScore}%` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenQuiz(q.id)}
                      className="inline-flex items-center gap-1 rounded-xl bg-indigo-600/10 text-indigo-500 px-3 py-1.5 text-xs font-semibold hover:bg-indigo-600/20"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {q.attemptsCount > 0 ? 'Retake' : 'Take'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteQuiz(q.id)}
                      aria-label={`Delete ${q.title}`}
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

        <section className="space-y-3">
          <h3 className="text-base font-bold">Recent Attempts ({attempts.length})</h3>
          {loading ? (
            <SkeletonList rows={3} />
          ) : attempts.length === 0 ? (
            <div className="surface-card rounded-2xl p-6 text-center text-sm text-muted">
              Complete a quiz to track your scores and review explanations.
            </div>
          ) : (
            <div className="space-y-2.5">
              {attempts.slice(0, 8).map((attempt) => (
                <div
                  key={attempt.id}
                  className="surface-card rounded-2xl p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-sm truncate">
                      {attempt.quizzes?.title || 'Study Quiz'}
                    </p>
                    <p className="text-xs text-muted mt-0.5">
                      {attempt.score}/{attempt.total_questions} ({Number(attempt.percentage)}%) •{' '}
                      {new Date(attempt.completed_at).toLocaleDateString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleReviewAttempt(attempt.quiz_id, attempt.id)}
                    className="inline-flex items-center gap-1 rounded-xl surface-elevated px-3 py-1.5 text-xs font-semibold hover:opacity-90 shrink-0"
                  >
                    <BookOpenCheck className="h-3.5 w-3.5 text-emerald-500" />
                    Review
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
