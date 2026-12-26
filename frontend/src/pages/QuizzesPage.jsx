import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Award,
  BookOpenCheck,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { SkeletonList } from '../components/Skeleton.jsx';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card.jsx';
import { Input, Select } from '../components/ui/input.jsx';
import { Progress } from '../components/ui/progress.jsx';
import { cn } from '@/lib/utils.js';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export function QuizzesPage() {
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [documents, setDocuments] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [documentId, setDocumentId] = useState(() => searchParams.get('document') || '');
  const [topic, setTopic] = useState('');
  const [questionCount, setQuestionCount] = useState(5);
  const [generating, setGenerating] = useState(false);

  const [activeQuiz, setActiveQuiz] = useState(null);
  const [loadingQuiz, setLoadingQuiz] = useState(false);
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [gradedResult, setGradedResult] = useState(null);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const quizPlayerRef = useRef(null);
  const questionRefs = useRef({});
  const resultRef = useRef(null);
  const deepLinkHandledRef = useRef(false);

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

  const handleReviewAttempt = useCallback(
    async (quizId, attemptId) => {
      setLoadingQuiz(true);
      try {
        const data = await apiRequest(`/quizzes/${quizId}/attempts/${attemptId}`);
        setActiveQuiz(null);
        setGradedResult(data);
        setTimeout(
          () => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
          50
        );
      } catch (err) {
        showToast(err?.message || 'Failed to load attempt review.', 'error');
      } finally {
        setLoadingQuiz(false);
      }
    },
    [showToast]
  );

  // Support deep link from History (/quizzes?quiz=...&attempt=...)
  useEffect(() => {
    if (deepLinkHandledRef.current) return;
    const quizParam = searchParams.get('quiz');
    const attemptParam = searchParams.get('attempt');
    if (quizParam && attemptParam) {
      deepLinkHandledRef.current = true;
      handleReviewAttempt(quizParam, attemptParam);
    }
  }, [searchParams, handleReviewAttempt]);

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
      setTimeout(
        () => quizPlayerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
        50
      );
    } catch (err) {
      showToast(err?.message || 'Failed to generate quiz.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleOpenQuiz = async (quizId) => {
    setLoadingQuiz(true);
    try {
      const data = await apiRequest(`/quizzes/${quizId}`);
      setActiveQuiz(data.quiz);
      setSelectedAnswers({});
      setGradedResult(null);
      setTimeout(
        () => quizPlayerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
        50
      );
    } catch (err) {
      showToast(err?.message || 'Failed to load quiz.', 'error');
    } finally {
      setLoadingQuiz(false);
    }
  };

  const handleRequestSubmit = (e) => {
    e.preventDefault();
    if (!activeQuiz) return;

    if (Object.keys(selectedAnswers).length === 0) {
      showToast('Please answer at least one question before submitting.', 'error');
      return;
    }
    setConfirmSubmitOpen(true);
  };

  const handleConfirmSubmitQuiz = async () => {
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
      setConfirmSubmitOpen(false);
      setGradedResult(result);
      setActiveQuiz(null);
      showToast(
        `Quiz scored: ${result.score}/${result.totalQuestions} (${result.percentage}%)`,
        'success'
      );
      await loadAll();
      setTimeout(
        () => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
        50
      );
    } catch (err) {
      showToast(err?.message || 'Failed to submit quiz.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDeleteQuiz = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/quizzes/${deleteTarget.id}`, { method: 'DELETE' });
      setQuizzes((prev) => prev.filter((q) => q.id !== deleteTarget.id));
      setAttempts((prev) => prev.filter((a) => a.quiz_id !== deleteTarget.id));
      if (activeQuiz?.id === deleteTarget.id) setActiveQuiz(null);
      showToast(`Deleted "${deleteTarget.title}".`, 'success');
      setDeleteTarget(null);
    } catch (err) {
      showToast(err?.message || 'Failed to delete quiz.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const answeredCount = activeQuiz
    ? activeQuiz.questions.filter((q) => selectedAnswers[q.id] !== undefined).length
    : 0;

  const progressPct = activeQuiz
    ? Math.round((answeredCount / activeQuiz.questions.length) * 100)
    : 0;

  return (
    <div className="space-y-6">
      {/* Generator Form */}
      <Card>
        <CardHeader className="flex flex-row items-center gap-3 pb-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <CardTitle>AI Quiz Generator</CardTitle>
            <CardDescription className="mt-1">
              Build grounded 4-option multiple choice assessments directly from your course PDFs.
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent>
          {!loading && readyDocs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-secondary/35 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="font-semibold text-sm">No indexed study PDFs available</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Upload and process at least one PDF first to generate grounded practice quizzes.
                </p>
              </div>
              <Link
                to="/documents"
                className="inline-flex items-center justify-center gap-1.5 h-8 rounded-lg bg-primary px-4 text-xs font-medium text-primary-foreground hover:opacity-92 transition shrink-0"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload PDF
              </Link>
            </div>
          ) : (
            <form
              onSubmit={handleGenerate}
              className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end"
            >
              <div className="md:col-span-4">
                <label htmlFor="quiz-doc" className="block text-xs font-semibold mb-1.5">
                  Source Document
                </label>
                <Select
                  id="quiz-doc"
                  value={documentId}
                  onChange={(e) => setDocumentId(e.target.value)}
                >
                  <option value="">Search across all ready PDFs</option>
                  {readyDocs.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.title}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="md:col-span-4">
                <label htmlFor="quiz-topic" className="block text-xs font-semibold mb-1.5">
                  Topic Focus {documentId ? '(optional)' : '(required for all PDFs)'}
                </label>
                <Input
                  id="quiz-topic"
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g., Backpropagation, Eigenvalues"
                />
              </div>

              <div className="md:col-span-2">
                <label htmlFor="quiz-count" className="block text-xs font-semibold mb-1.5">
                  Questions
                </label>
                <Select
                  id="quiz-count"
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                >
                  <option value={5}>5 Questions</option>
                  <option value={10}>10 Questions</option>
                  <option value={15}>15 Questions</option>
                </Select>
              </div>

              <div className="md:col-span-2">
                <Button
                  type="submit"
                  disabled={generating || readyDocs.length === 0}
                  className="w-full"
                >
                  {generating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Building...
                    </>
                  ) : (
                    'Generate Quiz'
                  )}
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      {loadingQuiz && (
        <Card className="p-8 flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          Loading quiz...
        </Card>
      )}

      {/* Active Quiz Player */}
      {activeQuiz && !loadingQuiz && (
        <Card ref={quizPlayerRef}>
          <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3 pb-4 border-b border-border">
            <div>
              <CardTitle>{activeQuiz.title}</CardTitle>
              <CardDescription className="mt-1">
                {activeQuiz.questions.length} Questions • Select the best answer for each item
              </CardDescription>
            </div>
            <Button variant="outline" size="xs" onClick={() => setActiveQuiz(null)}>
              Close Quiz
            </Button>
          </CardHeader>

          <CardContent className="pt-5 space-y-6">
            {/* Progress & Question Navigator */}
            <div className="rounded-xl border border-border bg-secondary/35 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-muted-foreground font-medium">Assessment Progress</span>
                <span className="font-semibold tabular-nums">
                  {answeredCount} / {activeQuiz.questions.length} answered ({progressPct}%)
                </span>
              </div>
              <Progress value={progressPct} />

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] text-muted-foreground mr-1">Jump to:</span>
                {activeQuiz.questions.map((q, idx) => {
                  const isAnswered = selectedAnswers[q.id] !== undefined;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() =>
                        questionRefs.current[q.id]?.scrollIntoView({
                          behavior: 'smooth',
                          block: 'center',
                        })
                      }
                      aria-label={`Jump to question ${idx + 1}${isAnswered ? ' (answered)' : ''}`}
                      className={cn(
                        'h-7 w-7 rounded-md text-xs font-semibold tabular-nums transition-colors cursor-pointer border',
                        isAnswered
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'bg-card text-muted-foreground border-border hover:border-primary/50 hover:text-foreground'
                      )}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </div>

            <form onSubmit={handleRequestSubmit} className="space-y-5">
              {activeQuiz.questions.map((q, idx) => (
                <fieldset
                  key={q.id}
                  ref={(el) => {
                    questionRefs.current[q.id] = el;
                  }}
                  className="rounded-xl border border-border bg-card p-5 space-y-3.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <legend className="text-sm font-semibold leading-snug">
                      <span className="inline-flex items-center justify-center h-5 min-w-5 px-1.5 rounded bg-secondary text-[11px] font-bold mr-2 tabular-nums">
                        Q{idx + 1}
                      </span>
                      {q.question}
                    </legend>
                    {q.sourcePage && (
                      <Badge variant="outline" className="shrink-0">
                        p. {q.sourcePage}
                      </Badge>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {q.options.map((opt, optIdx) => {
                      const checked = selectedAnswers[q.id] === optIdx;
                      return (
                        <label
                          key={optIdx}
                          className={cn(
                            'flex items-start gap-3 rounded-lg border p-3 text-sm cursor-pointer transition-all',
                            checked
                              ? 'border-primary bg-primary/8 font-medium shadow-2xs'
                              : 'border-border bg-secondary/25 hover:border-primary/40 hover:bg-secondary/50'
                          )}
                        >
                          <input
                            type="radio"
                            name={`question-${q.id}`}
                            value={optIdx}
                            checked={checked}
                            onChange={() =>
                              setSelectedAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                            }
                            className="sr-only"
                          />
                          <span
                            className={cn(
                              'flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[11px] font-bold border mt-0.5',
                              checked
                                ? 'bg-primary text-primary-foreground border-primary'
                                : 'bg-card text-muted-foreground border-border'
                            )}
                          >
                            {OPTION_LETTERS[optIdx] || optIdx + 1}
                          </span>
                          <span className="leading-snug">{opt}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              ))}

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-border">
                <p className="text-xs text-muted-foreground tabular-nums">
                  Answered {answeredCount} of {activeQuiz.questions.length} questions
                </p>
                <Button type="submit" disabled={submitting} size="lg">
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Grading...
                    </>
                  ) : (
                    'Submit & Grade Quiz'
                  )}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Graded Result & Explanations */}
      {gradedResult && !loadingQuiz && (
        <Card ref={resultRef}>
          <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-4 pb-4 border-b border-border">
            <div className="flex items-center gap-3.5">
              <div
                className={cn(
                  'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl',
                  Number(gradedResult.percentage) >= 75
                    ? 'bg-emerald-500/15 text-emerald-500'
                    : Number(gradedResult.percentage) >= 50
                    ? 'bg-amber-500/15 text-amber-500'
                    : 'bg-red-500/15 text-red-500'
                )}
              >
                <Award className="h-5 w-5" />
              </div>
              <div>
                <CardTitle>{gradedResult.quizTitle} — Results</CardTitle>
                <CardDescription className="mt-1 tabular-nums">
                  Score:{' '}
                  <strong className="text-foreground">
                    {gradedResult.score} / {gradedResult.totalQuestions}
                  </strong>{' '}
                  ({Number(gradedResult.percentage)}%)
                </CardDescription>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Badge
                variant={
                  Number(gradedResult.percentage) >= 75
                    ? 'success'
                    : Number(gradedResult.percentage) >= 50
                    ? 'warning'
                    : 'destructive'
                }
                className="tabular-nums"
              >
                {Number(gradedResult.percentage) >= 75
                  ? 'Strong Mastery'
                  : Number(gradedResult.percentage) >= 50
                  ? 'Needs Review'
                  : 'Keep Practicing'}
              </Badge>
              <Button
                variant="outline"
                size="xs"
                onClick={() => {
                  setGradedResult(null);
                  if (searchParams.has('quiz') || searchParams.has('attempt')) {
                    setSearchParams({});
                  }
                }}
              >
                Dismiss Review
              </Button>
            </div>
          </CardHeader>

          <CardContent className="pt-5 space-y-4">
            {gradedResult.results.map((item, idx) => (
              <div
                key={item.questionId}
                className={cn(
                  'rounded-xl border p-4 space-y-3',
                  item.isCorrect
                    ? 'border-emerald-500/35 bg-emerald-500/5'
                    : 'border-red-500/35 bg-red-500/5'
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-semibold">
                    {idx + 1}. {item.question}
                  </p>
                  {item.isCorrect ? (
                    <Badge variant="success" className="shrink-0">
                      <CheckCircle2 className="h-3 w-3" />
                      Correct
                    </Badge>
                  ) : (
                    <Badge variant="destructive" className="shrink-0">
                      <XCircle className="h-3 w-3" />
                      Incorrect
                    </Badge>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {item.options.map((opt, optIdx) => {
                    const isRight = optIdx === item.correctIndex;
                    const isPicked = optIdx === item.selectedIndex;
                    return (
                      <div
                        key={optIdx}
                        className={cn(
                          'rounded-lg px-3 py-2 border flex items-center justify-between gap-2',
                          isRight
                            ? 'border-emerald-500/55 bg-emerald-500/12 font-semibold'
                            : isPicked
                            ? 'border-red-500/55 bg-red-500/12'
                            : 'border-border bg-card'
                        )}
                      >
                        <span>
                          <strong className="mr-1.5">{OPTION_LETTERS[optIdx]}.</strong>
                          {opt}
                        </span>
                        {isRight && (
                          <span className="text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400 shrink-0">
                            Correct
                          </span>
                        )}
                        {isPicked && !isRight && (
                          <span className="text-[10px] font-bold uppercase text-red-600 dark:text-red-400 shrink-0">
                            Your Choice
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                <p className="text-xs text-muted-foreground leading-relaxed pt-1">
                  <strong className="text-foreground">Explanation (p. {item.sourcePage}):</strong>{' '}
                  {item.explanation}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Saved Quizzes & Attempt History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle>Your Quizzes ({quizzes.length})</CardTitle>
            <CardDescription className="mt-1">Saved practice assessments</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <SkeletonList rows={3} />
            ) : quizzes.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                No quizzes generated yet. Generate one from your study documents above.
              </div>
            ) : (
              <div className="divide-y divide-border">
                {quizzes.map((q) => (
                  <div
                    key={q.id}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-sm truncate">{q.title}</p>
                      <p className="text-xs text-muted-foreground mt-0.5 truncate tabular-nums">
                        {q.questionCount} questions • {q.attemptsCount} attempt
                        {q.attemptsCount === 1 ? '' : 's'}
                        {q.bestScore !== null ? ` • Best: ${q.bestScore}%` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        variant="secondary"
                        size="xs"
                        onClick={() => handleOpenQuiz(q.id)}
                      >
                        <RotateCcw className="h-3 w-3" />
                        {q.attemptsCount > 0 ? 'Retake' : 'Take'}
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => setDeleteTarget(q)}
                        aria-label={`Delete ${q.title}`}
                        className="text-muted-foreground hover:text-red-500 hover:bg-red-500/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle>Recent Attempts ({attempts.length})</CardTitle>
            <CardDescription className="mt-1">Review past scores and answer rationales</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <SkeletonList rows={3} />
            ) : attempts.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                Complete a quiz to track your scores and review explanations.
              </div>
            ) : (
              <div className="divide-y divide-border">
                {attempts.slice(0, 8).map((attempt) => {
                  const pct = Number(attempt.percentage) || 0;
                  return (
                    <div
                      key={attempt.id}
                      className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-sm truncate">
                          {attempt.quizzes?.title || 'Study Quiz'}
                        </p>
                        <div className="flex items-center gap-2 mt-0.5 text-xs text-muted-foreground tabular-nums">
                          <span>
                            {attempt.score}/{attempt.total_questions} ({pct}%)
                          </span>
                          <span>•</span>
                          <span>{new Date(attempt.completed_at).toLocaleDateString()}</span>
                        </div>
                      </div>
                      <Button
                        variant="outline"
                        size="xs"
                        onClick={() => handleReviewAttempt(attempt.quiz_id, attempt.id)}
                      >
                        <BookOpenCheck className="h-3 w-3 text-emerald-500" />
                        Review
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Submit Confirmation Modal */}
      <ConfirmDialog
        open={confirmSubmitOpen}
        title="Submit quiz for grading?"
        description={
          activeQuiz
            ? answeredCount < activeQuiz.questions.length
              ? `You have answered ${answeredCount} of ${activeQuiz.questions.length} questions. Unanswered questions will be marked incorrect. Submit anyway?`
              : `You have answered all ${activeQuiz.questions.length} questions. Ready to submit and view your results?`
            : ''
        }
        confirmLabel="Submit & Grade"
        loading={submitting}
        onCancel={() => !submitting && setConfirmSubmitOpen(false)}
        onConfirm={handleConfirmSubmitQuiz}
      />

      {/* Delete Quiz Modal */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete quiz?"
        description={
          deleteTarget
            ? `Permanently delete "${deleteTarget.title}" and its attempt history?`
            : ''
        }
        confirmLabel="Delete Quiz"
        destructive
        loading={deleting}
        onCancel={() => !deleting && setDeleteTarget(null)}
        onConfirm={confirmDeleteQuiz}
      />
    </div>
  );
}
