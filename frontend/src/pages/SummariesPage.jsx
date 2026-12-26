import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  Calendar,
  Check,
  Copy,
  Download,
  FileText,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { MarkdownRenderer } from '../components/MarkdownRenderer.jsx';
import { SkeletonList } from '../components/Skeleton.jsx';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../components/ui/card.jsx';
import { Input, Select } from '../components/ui/input.jsx';
import { cn } from '@/lib/utils.js';

function formatCreatedAt(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function buildDownloadFilename(summaryItem) {
  const base = (
    summaryItem?.title ||
    summaryItem?.documentTitle ||
    'study-summary'
  )
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  return `${base || 'study-summary'}.md`;
}

export function SummariesPage() {
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const [documents, setDocuments] = useState([]);
  const [documentId, setDocumentId] = useState(
    () => searchParams.get('document') || ''
  );
  const [topic, setTopic] = useState('');
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [generating, setGenerating] = useState(false);

  const [savedSummaries, setSavedSummaries] = useState([]);
  const [loadingSummaries, setLoadingSummaries] = useState(true);
  const [summariesError, setSummariesError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [result, setResult] = useState(null);
  const [openingId, setOpeningId] = useState(null);
  const [busyActionId, setBusyActionId] = useState(null);
  const [copiedKey, setCopiedKey] = useState(null);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const viewerRef = useRef(null);

  const readyDocs = useMemo(
    () => documents.filter((d) => d.status === 'ready'),
    [documents]
  );

  const loadDocuments = useCallback(async () => {
    setLoadingDocs(true);
    try {
      const res = await apiRequest('/documents');
      const docs = res.documents || [];
      setDocuments(docs);
      const firstReady = docs.find((d) => d.status === 'ready');
      if (firstReady) {
        setDocumentId((prev) => prev || firstReady.id);
      }
    } catch (err) {
      showToast(err?.message || 'Could not load documents.', 'error');
    } finally {
      setLoadingDocs(false);
    }
  }, [showToast]);

  const loadSavedSummaries = useCallback(async () => {
    setLoadingSummaries(true);
    setSummariesError('');
    try {
      const res = await apiRequest('/summaries');
      setSavedSummaries(res.summaries || []);
    } catch (err) {
      const msg = err?.message || 'Could not load saved summaries.';
      setSummariesError(msg);
      showToast(msg, 'error');
    } finally {
      setLoadingSummaries(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadDocuments();
    loadSavedSummaries();
  }, [loadDocuments, loadSavedSummaries]);

  const filteredSummaries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return savedSummaries;
    return savedSummaries.filter((item) => {
      const sourceTitle = item.document?.title || item.documentTitle || '';
      return (
        (item.title || '').toLowerCase().includes(q) ||
        sourceTitle.toLowerCase().includes(q) ||
        (item.topic || '').toLowerCase().includes(q) ||
        (item.preview || '').toLowerCase().includes(q)
      );
    });
  }, [savedSummaries, searchQuery]);

  const resolveSummaryContent = async (item) => {
    const inlineContent = item?.summary || item?.content;
    if (inlineContent) return { item, text: inlineContent };

    if (result?.id && result.id === item?.id) {
      const activeText = result.summary || result.content;
      if (activeText) return { item: result, text: activeText };
    }

    const res = await apiRequest(`/summaries/${item.id}`);
    const full = res.summary;
    return { item: full, text: full?.summary || full?.content || '' };
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!documentId && !topic.trim()) {
      showToast(
        'Select a document or specify a topic from your notes.',
        'error'
      );
      return;
    }

    setGenerating(true);
    try {
      const data = await apiRequest('/summaries/generate', {
        method: 'POST',
        body: JSON.stringify({
          documentId: documentId || null,
          topic: topic.trim(),
        }),
      });
      setResult(data);
      setSavedSummaries((prev) => {
        const withoutDup = prev.filter((s) => s.id !== data.id);
        return [data, ...withoutDup];
      });
      showToast('Study summary generated and saved!', 'success');
    } catch (err) {
      showToast(err?.message || 'Failed to generate summary.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleOpenSummary = async (summaryId) => {
    setOpeningId(summaryId);
    try {
      const data = await apiRequest(`/summaries/${summaryId}`);
      setResult(data.summary);
      setTimeout(
        () =>
          viewerRef.current?.scrollIntoView({
            behavior: 'smooth',
            block: 'start',
          }),
        50
      );
    } catch (err) {
      showToast(err?.message || 'Failed to open saved summary.', 'error');
    } finally {
      setOpeningId(null);
    }
  };

  const handleCopy = async (target, key = 'active') => {
    if (!target) return;
    setBusyActionId(target.id || 'active');
    try {
      const { text } = await resolveSummaryContent(target);
      if (!text) return;
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
      showToast('Summary copied to clipboard.', 'success');
    } catch (err) {
      showToast(err?.message || 'Could not copy summary.', 'error');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleDownload = async (target) => {
    if (!target) return;
    setBusyActionId(target.id || 'active');
    try {
      const { item, text } = await resolveSummaryContent(target);
      if (!text) return;
      const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = buildDownloadFilename(item);
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      showToast(err?.message || 'Could not download summary.', 'error');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/summaries/${deleteTarget.id}`, { method: 'DELETE' });
      setSavedSummaries((prev) => prev.filter((s) => s.id !== deleteTarget.id));
      if (result?.id === deleteTarget.id) {
        setResult(null);
      }
      showToast(`Deleted "${deleteTarget.title}".`, 'success');
      setDeleteTarget(null);
    } catch (err) {
      showToast(err?.message || 'Failed to delete summary.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const activeContent = result?.summary || result?.content || '';
  const activeSourceDoc =
    result?.document?.title ||
    result?.documentTitle ||
    'Uploaded Study Materials';

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-center gap-3 pb-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-500/12 text-violet-600 dark:text-violet-400">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <CardTitle>AI Study Summarizer</CardTitle>
            <CardDescription className="mt-1">
              Distill lecture slides and chapters into structured headings,
              definitions, and key takeaways.
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent>
          {!loadingDocs && readyDocs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-secondary/35 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="font-semibold text-sm">
                  No indexed study PDFs available
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Upload a PDF document first to generate structured AI study
                  guides.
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
              <div className="md:col-span-5">
                <label
                  htmlFor="summary-doc"
                  className="block text-xs font-semibold mb-1.5"
                >
                  Source Document
                </label>
                <Select
                  id="summary-doc"
                  disabled={loadingDocs}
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

              <div className="md:col-span-5">
                <label
                  htmlFor="summary-topic"
                  className="block text-xs font-semibold mb-1.5"
                >
                  Topic or Chapter Focus{' '}
                  {documentId ? '(optional)' : '(required for all PDFs)'}
                </label>
                <Input
                  id="summary-topic"
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g., Gradient Descent, Memory Management"
                />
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
                      Drafting...
                    </>
                  ) : (
                    'Summarize'
                  )}
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      {generating ? (
        <Card className="p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-2 text-sm font-medium text-primary">
            <Loader2 className="h-4 w-4 animate-spin" />
            Synthesizing structured study guide from your document chunks...
          </div>
          <SkeletonList rows={3} />
        </Card>
      ) : openingId ? (
        <Card className="p-8 flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          Loading saved summary...
        </Card>
      ) : result ? (
        <Card ref={viewerRef}>
          <CardHeader className="flex flex-wrap flex-row items-start justify-between gap-3 pb-4 border-b border-border">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-lg">
                  {result.title || activeSourceDoc}
                </CardTitle>
                {result.topic && <Badge variant="violet">{result.topic}</Badge>}
              </div>
              <CardDescription className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <span className="inline-flex items-center gap-1">
                  <FileText className="h-3.5 w-3.5" />
                  {activeSourceDoc}
                </span>
                {result.createdAt && (
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    {formatCreatedAt(result.createdAt)}
                  </span>
                )}
                <span className="inline-flex flex-wrap items-center gap-1.5">
                  <span>Pages:</span>
                  {result.pagesReferenced?.length ? (
                    result.pagesReferenced.map((p) => (
                      <Badge key={p} variant="secondary" className="tabular-nums">
                        p. {p}
                      </Badge>
                    ))
                  ) : (
                    <span>All indexed pages</span>
                  )}
                </span>
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="xs"
                disabled={busyActionId === (result.id || 'active')}
                onClick={() => handleCopy(result, 'active')}
              >
                {copiedKey === 'active' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedKey === 'active' ? 'Copied' : 'Copy'}
              </Button>
              <Button
                variant="outline"
                size="xs"
                disabled={busyActionId === (result.id || 'active')}
                onClick={() => handleDownload(result)}
              >
                <Download className="h-3.5 w-3.5" />
                Export .md
              </Button>
              {result.id && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setDeleteTarget(result)}
                  aria-label={`Delete ${result.title || 'summary'}`}
                  title="Delete summary"
                  className="text-muted-foreground hover:text-red-500 hover:bg-red-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setResult(null)}
                aria-label="Close summary viewer"
                title="Close viewer"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          </CardHeader>

          <CardContent className="pt-6 sm:pt-8">
            <article className="max-w-3xl mx-auto">
              <MarkdownRenderer content={activeContent} />
            </article>
          </CardContent>
        </Card>
      ) : null}

      {/* Saved Summaries History */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border">
          <div>
            <CardTitle>
              Saved Summaries ({savedSummaries.length})
            </CardTitle>
            <CardDescription className="mt-1">
              Open, copy, download, or delete your persisted AI study guides.
            </CardDescription>
          </div>

          {savedSummaries.length > 0 && (
            <search className="relative w-full sm:w-64">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                type="search"
                aria-label="Search saved summaries"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search summaries..."
                className="h-8 pl-8 text-xs"
              />
            </search>
          )}
        </CardHeader>

        <CardContent className="pt-5">
          {summariesError && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-sm text-red-500 flex items-center justify-between gap-3"
            >
              <span>{summariesError}</span>
              <Button variant="outline" size="xs" onClick={loadSavedSummaries}>
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </Button>
            </div>
          )}

          {loadingSummaries ? (
            <SkeletonList rows={3} />
          ) : savedSummaries.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-8 text-center">
              <FileText className="mx-auto h-9 w-9 text-muted-foreground/50" />
              <p className="mt-3 text-sm font-semibold">No saved summaries yet</p>
              <p className="mt-1 text-xs text-muted-foreground max-w-md mx-auto">
                Choose one of your uploaded PDFs above and click Summarize to
                generate and save an exportable Markdown study guide.
              </p>
            </div>
          ) : filteredSummaries.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-8 text-center">
              <p className="text-sm font-semibold">No matching summaries</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Try a different title, topic, or source document keyword.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredSummaries.map((item) => {
                const sourceTitle =
                  item.document?.title ||
                  item.documentTitle ||
                  'Uploaded Study Materials';
                const isOpen = result?.id === item.id;
                const isBusy = busyActionId === item.id;
                const isCopied = copiedKey === item.id;

                return (
                  <div
                    key={item.id}
                    className={cn(
                      'rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors',
                      isOpen
                        ? 'border-primary/60 bg-primary/5'
                        : 'border-border bg-card hover:border-border/80'
                    )}
                  >
                    <div className="space-y-2 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-semibold text-sm leading-snug line-clamp-2">
                          {item.title}
                        </h3>
                        {isOpen && (
                          <Badge variant="default" className="shrink-0">
                            Open
                          </Badge>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1 min-w-0 truncate max-w-full">
                          <FileText className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{sourceTitle}</span>
                        </span>
                        {item.createdAt && (
                          <span className="inline-flex items-center gap-1 shrink-0">
                            <Calendar className="h-3.5 w-3.5 shrink-0" />
                            <span>{formatCreatedAt(item.createdAt)}</span>
                          </span>
                        )}
                        {item.topic && (
                          <Badge variant="violet" className="text-[10px]">
                            {item.topic}
                          </Badge>
                        )}
                      </div>

                      {item.preview && (
                        <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">
                          {item.preview}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/70">
                      <Button
                        variant={isOpen ? 'default' : 'secondary'}
                        size="xs"
                        disabled={openingId === item.id}
                        onClick={() => handleOpenSummary(item.id)}
                      >
                        {openingId === item.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <BookOpen className="h-3 w-3" />
                        )}
                        {isOpen ? 'Viewing' : 'Open'}
                      </Button>

                      <div className="flex items-center gap-1.5">
                        <Button
                          variant="outline"
                          size="xs"
                          disabled={isBusy}
                          onClick={() => handleCopy(item, item.id)}
                          aria-label={`Copy ${item.title}`}
                        >
                          {isCopied ? (
                            <Check className="h-3 w-3 text-emerald-500" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          {isCopied ? 'Copied' : 'Copy'}
                        </Button>
                        <Button
                          variant="outline"
                          size="xs"
                          disabled={isBusy}
                          onClick={() => handleDownload(item)}
                          aria-label={`Download ${item.title}`}
                        >
                          <Download className="h-3 w-3" />
                          Export .md
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => setDeleteTarget(item)}
                          aria-label={`Delete ${item.title}`}
                          className="text-muted-foreground hover:text-red-500 hover:bg-red-500/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete saved summary?"
        description={
          deleteTarget
            ? `Permanently delete "${deleteTarget.title}" from your saved summaries?`
            : ''
        }
        confirmLabel="Delete Summary"
        destructive
        loading={deleting}
        onCancel={() => !deleting && setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
