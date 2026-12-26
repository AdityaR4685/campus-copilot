import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  BookOpenCheck,
  CheckCircle2,
  ExternalLink,
  Eye,
  FileText,
  LayoutGrid,
  List,
  Loader2,
  MessageSquareText,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { apiRequest, uploadFormWithProgress } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { ModalDialog } from '../components/ModalDialog.jsx';
import { SkeletonList } from '../components/Skeleton.jsx';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card.jsx';
import { Input, Select } from '../components/ui/input.jsx';
import { Progress } from '../components/ui/progress.jsx';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table.jsx';
import { cn } from '@/lib/utils.js';

const MAX_SIZE_BYTES = 20 * 1024 * 1024;

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function StatusBadge({ status }) {
  if (status === 'ready') {
    return (
      <Badge variant="success" className="capitalize">
        <CheckCircle2 className="h-3 w-3" />
        Ready
      </Badge>
    );
  }
  if (status === 'failed') {
    return (
      <Badge variant="destructive" className="capitalize">
        <AlertCircle className="h-3 w-3" />
        Failed
      </Badge>
    );
  }
  return (
    <Badge variant="warning" className="capitalize">
      <Loader2 className="h-3 w-3 animate-spin" />
      Processing
    </Badge>
  );
}

export function DocumentsPage() {
  const { showToast } = useToast();
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [uploadStage, setUploadStage] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [customTitle, setCustomTitle] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [viewMode, setViewMode] = useState('table');

  const [previewDoc, setPreviewDoc] = useState(null);
  const [previewChunks, setPreviewChunks] = useState([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fileInputRef = useRef(null);
  const uploadAbortRef = useRef(null);
  const previewTitleId = useId();

  const loadDocuments = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) {
        setLoading(true);
        setLoadError('');
      }
      try {
        const data = await apiRequest('/documents');
        setDocuments(data.documents || []);
        setLoadError('');
      } catch (err) {
        const msg = err?.message || 'Failed to load documents.';
        if (!silent) {
          setLoadError(msg);
          showToast(msg, 'error');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  // Poll automatically while any document is still processing
  useEffect(() => {
    const hasProcessing = documents.some((d) => d.status === 'processing');
    if (!hasProcessing) return;
    const timer = setInterval(() => {
      loadDocuments({ silent: true });
    }, 4000);
    return () => clearInterval(timer);
  }, [documents, loadDocuments]);

  const filteredDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((doc) => {
      if (statusFilter !== 'all' && doc.status !== statusFilter) return false;
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        (doc.file_name || '').toLowerCase().includes(q)
      );
    });
  }, [documents, searchQuery, statusFilter]);

  const summaryStats = useMemo(() => {
    const ready = documents.filter((d) => d.status === 'ready').length;
    const totalPages = documents.reduce((s, d) => s + (Number(d.page_count) || 0), 0);
    const totalChunks = documents.reduce((s, d) => s + (Number(d.chunk_count) || 0), 0);
    return { ready, totalPages, totalChunks };
  }, [documents]);

  const validateAndStageFile = (file) => {
    if (!file) return;
    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      showToast('Only PDF files (.pdf) are supported.', 'error');
      return;
    }
    if (file.size === 0) {
      showToast('Selected PDF file is empty.', 'error');
      return;
    }
    if (file.size > MAX_SIZE_BYTES) {
      showToast('PDF exceeds the 20 MB upload limit.', 'error');
      return;
    }
    setSelectedFile(file);
    setCustomTitle(file.name.replace(/\.pdf$/i, ''));
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!selectedFile) {
      showToast('Please choose a PDF file first.', 'error');
      return;
    }

    setUploading(true);
    setUploadPercent(0);
    setUploadStage('Uploading PDF to private storage...');
    const controller = new AbortController();
    uploadAbortRef.current = controller;

    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      if (customTitle.trim()) {
        formData.append('title', customTitle.trim());
      }

      const res = await uploadFormWithProgress({
        path: '/documents/upload',
        formData,
        signal: controller.signal,
        onProgress: (pct) => {
          setUploadPercent(pct);
          if (pct >= 100) {
            setUploadStage('Extracting pages, chunking text & generating Gemini embeddings...');
          } else {
            setUploadStage(`Uploading PDF (${pct}%)...`);
          }
        },
      });

      showToast(res?.message || 'PDF uploaded and indexed successfully!', 'success');
      setSelectedFile(null);
      setCustomTitle('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      await loadDocuments({ silent: true });
    } catch (err) {
      if (err?.name === 'AbortError') {
        showToast('Upload cancelled.', 'info');
      } else {
        showToast(err?.message || 'Failed to upload and index PDF.', 'error');
      }
      await loadDocuments({ silent: true });
    } finally {
      setUploading(false);
      setUploadPercent(0);
      setUploadStage('');
      uploadAbortRef.current = null;
    }
  };

  const openPreview = async (doc) => {
    setPreviewDoc(doc);
    setPreviewChunks([]);
    setPreviewError('');
    setPreviewLoading(true);
    try {
      const data = await apiRequest(`/documents/${doc.id}`);
      setPreviewDoc(data.document);
      setPreviewChunks(data.previewChunks || []);
    } catch (err) {
      const msg = err?.message || 'Could not load document preview.';
      setPreviewError(msg);
      showToast(msg, 'error');
    } finally {
      setPreviewLoading(false);
    }
  };

  const openSignedPdf = async (docId) => {
    try {
      const data = await apiRequest(`/documents/${docId}/signed-url`);
      if (data?.signedUrl) {
        window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      showToast(err?.message || 'Could not generate private file link.', 'error');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/documents/${deleteTarget.id}`, { method: 'DELETE' });
      showToast(`Deleted "${deleteTarget.title}".`, 'success');
      setDocuments((prev) => prev.filter((d) => d.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      showToast(err?.message || 'Failed to delete document.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Upload Card */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4">
          <div>
            <CardTitle>Upload Study Material</CardTitle>
            <CardDescription className="mt-1">
              PDFs are stored in your private bucket, extracted by page, and indexed with Gemini embeddings.
            </CardDescription>
          </div>
          <Badge variant="secondary" className="self-start">
            PDF • Max 20 MB
          </Badge>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleUpload} className="space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                if (!uploading) setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                if (uploading) return;
                const file = e.dataTransfer?.files?.[0];
                validateAndStageFile(file);
              }}
              className={cn(
                'rounded-xl border-2 border-dashed p-6 sm:p-7 text-center transition-colors',
                dragActive
                  ? 'border-primary bg-primary/8'
                  : 'border-border bg-secondary/25 hover:border-primary/45'
              )}
            >
              <input
                ref={fileInputRef}
                id="pdf-upload-input"
                type="file"
                accept="application/pdf,.pdf"
                disabled={uploading}
                className="sr-only"
                onChange={(e) => validateAndStageFile(e.target.files?.[0])}
              />
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <UploadCloud className="h-5 w-5" />
              </div>

              {selectedFile ? (
                <div className="mt-3 space-y-1">
                  <p className="text-sm font-semibold">{selectedFile.name}</p>
                  <p className="text-xs text-muted-foreground">
                    PDF • {formatBytes(selectedFile.size)}
                  </p>
                  {!uploading && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFile(null);
                        setCustomTitle('');
                        if (fileInputRef.current) fileInputRef.current.value = '';
                      }}
                      className="text-xs font-medium text-red-500 hover:underline mt-1 cursor-pointer"
                    >
                      Remove selection
                    </button>
                  )}
                </div>
              ) : (
                <div className="mt-3">
                  <p className="text-sm font-medium">
                    Drag and drop a PDF here, or{' '}
                    <label
                      htmlFor="pdf-upload-input"
                      className="cursor-pointer font-semibold text-primary hover:underline"
                    >
                      browse files
                    </label>
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Lecture slides, syllabi, research papers, or textbook chapters
                  </p>
                </div>
              )}
            </div>

            {selectedFile && (
              <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
                <div className="flex-1">
                  <label htmlFor="doc-title" className="block text-xs font-semibold mb-1.5">
                    Document Title
                  </label>
                  <Input
                    id="doc-title"
                    type="text"
                    disabled={uploading}
                    maxLength={140}
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="e.g., CS101 Week 4 — Dynamic Programming"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Button type="submit" disabled={uploading} className="flex-1 sm:flex-none">
                    {uploading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        {uploadPercent < 100 ? `Uploading ${uploadPercent}%` : 'Indexing...'}
                      </>
                    ) : (
                      <>
                        <UploadCloud className="h-4 w-4" />
                        Upload &amp; Index PDF
                      </>
                    )}
                  </Button>
                  {uploading && uploadPercent < 100 && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => uploadAbortRef.current?.abort()}
                      className="text-red-500 hover:text-red-500"
                    >
                      Cancel
                    </Button>
                  )}
                </div>
              </div>
            )}

            {uploading && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-xl border border-border bg-secondary/40 p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between text-xs font-medium">
                  <span className="flex items-center gap-2">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                    {uploadStage}
                  </span>
                  <span className="tabular-nums font-semibold">{uploadPercent}%</span>
                </div>
                <Progress
                  value={Math.max(4, uploadPercent)}
                  indicatorClassName={uploadPercent >= 100 ? 'animate-pulse' : ''}
                />
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      {/* Library Section */}
      <Card>
        <CardHeader className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-border">
          <div>
            <div className="flex items-center gap-2">
              <CardTitle>Document Library ({documents.length})</CardTitle>
              {documents.length > 0 && (
                <span className="text-xs text-muted-foreground tabular-nums">
                  {summaryStats.ready} ready • {summaryStats.totalPages} pages •{' '}
                  {summaryStats.totalChunks} chunks
                </span>
              )}
            </div>
            <CardDescription className="mt-1">
              Inspect extracted chunks, open original PDFs, or launch study tools directly.
            </CardDescription>
          </div>

          {documents.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <search className="relative flex-1 sm:w-52">
                <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  type="search"
                  aria-label="Filter uploaded documents"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search PDFs..."
                  className="h-8 pl-8 text-xs"
                />
              </search>
              <Select
                aria-label="Filter by processing status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 w-auto text-xs"
              >
                <option value="all">All statuses</option>
                <option value="ready">Ready</option>
                <option value="processing">Processing</option>
                <option value="failed">Failed</option>
              </Select>

              <div className="hidden md:flex items-center rounded-lg border border-border bg-secondary/50 p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  aria-label="Table view"
                  aria-pressed={viewMode === 'table'}
                  className={cn(
                    'rounded-md p-1.5 transition-colors cursor-pointer',
                    viewMode === 'table'
                      ? 'bg-card text-foreground shadow-2xs'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <List className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  aria-label="Grid card view"
                  aria-pressed={viewMode === 'cards'}
                  className={cn(
                    'rounded-md p-1.5 transition-colors cursor-pointer',
                    viewMode === 'cards'
                      ? 'bg-card text-foreground shadow-2xs'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </CardHeader>

        <CardContent className="p-0">
          {loadError && (
            <div
              role="alert"
              className="m-5 rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-sm text-red-500 flex items-center justify-between gap-3"
            >
              <span>{loadError}</span>
              <Button variant="outline" size="xs" onClick={() => loadDocuments()}>
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </Button>
            </div>
          )}

          {loading ? (
            <div className="p-5">
              <SkeletonList rows={4} />
            </div>
          ) : documents.length === 0 ? (
            <div className="p-10 text-center">
              <FileText className="mx-auto h-9 w-9 text-muted-foreground/50" />
              <p className="mt-3 text-sm font-semibold">No documents uploaded yet</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Upload your first PDF above to unlock citation-backed chat, quizzes, and summaries.
              </p>
            </div>
          ) : filteredDocuments.length === 0 ? (
            <div className="p-8 text-center">
              <p className="font-semibold text-sm">No matching documents</p>
              <p className="text-xs text-muted-foreground mt-1">
                Try clearing your search or status filter.
              </p>
              <Button
                variant="outline"
                size="xs"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                }}
                className="mt-3"
              >
                Reset filters
              </Button>
            </div>
          ) : (
            <>
              {/* Desktop Table View */}
              {viewMode === 'table' && (
                <div className="hidden md:block">
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead>Document</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Size &amp; Pages</TableHead>
                        <TableHead>Uploaded</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredDocuments.map((doc) => {
                        const isReady = doc.status === 'ready';
                        const isFailed = doc.status === 'failed';
                        return (
                          <TableRow key={doc.id}>
                            <TableCell className="max-w-xs">
                              <div className="flex items-start gap-3">
                                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary mt-0.5">
                                  <FileText className="h-4 w-4" />
                                </div>
                                <div className="min-w-0">
                                  <p className="font-semibold text-sm truncate">{doc.title}</p>
                                  <p className="text-xs text-muted-foreground truncate">
                                    PDF • {doc.file_name}
                                  </p>
                                  {isFailed && doc.error_message && (
                                    <p className="text-xs text-red-500 mt-0.5">{doc.error_message}</p>
                                  )}
                                </div>
                              </div>
                            </TableCell>
                            <TableCell>
                              <StatusBadge status={doc.status} />
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground tabular-nums">
                              <div>{formatBytes(doc.file_size)}</div>
                              <div>
                                {doc.page_count || 0} pages • {doc.chunk_count || 0} chunks
                              </div>
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground tabular-nums">
                              {new Date(doc.created_at).toLocaleDateString()}
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center justify-end gap-1.5">
                                {isReady && (
                                  <>
                                    <Link
                                      to={`/chat?document=${doc.id}`}
                                      className="inline-flex items-center gap-1 h-7 rounded-md bg-primary/10 text-primary px-2.5 text-xs font-medium hover:bg-primary/18 transition-colors"
                                    >
                                      <MessageSquareText className="h-3 w-3" />
                                      Chat
                                    </Link>
                                    <Link
                                      to={`/quizzes?document=${doc.id}`}
                                      className="inline-flex items-center gap-1 h-7 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-2.5 text-xs font-medium hover:bg-emerald-500/18 transition-colors"
                                    >
                                      <BookOpenCheck className="h-3 w-3" />
                                      Quiz
                                    </Link>
                                    <Link
                                      to={`/summaries?document=${doc.id}`}
                                      className="inline-flex items-center gap-1 h-7 rounded-md border border-border bg-card px-2.5 text-xs font-medium hover:bg-secondary transition-colors"
                                    >
                                      <Sparkles className="h-3 w-3 text-violet-500" />
                                      Summarize
                                    </Link>
                                  </>
                                )}
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  onClick={() => openPreview(doc)}
                                  title="Inspect document details & text chunks"
                                  aria-label={`Inspect ${doc.title}`}
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  onClick={() => setDeleteTarget(doc)}
                                  title="Delete document"
                                  aria-label={`Delete ${doc.title}`}
                                  className="text-muted-foreground hover:text-red-500 hover:bg-red-500/10"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}

              {/* Cards View (always shown on mobile, or on desktop when selected) */}
              <div
                className={cn(
                  'p-4 sm:p-5 grid grid-cols-1 gap-3',
                  viewMode === 'table' ? 'md:hidden' : 'md:grid-cols-2'
                )}
              >
                {filteredDocuments.map((doc) => {
                  const isReady = doc.status === 'ready';
                  const isFailed = doc.status === 'failed';
                  return (
                    <div
                      key={doc.id}
                      className="rounded-xl border border-border bg-card p-4 flex flex-col justify-between gap-4"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                          <FileText className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h4 className="font-semibold text-sm truncate">{doc.title}</h4>
                            <StatusBadge status={doc.status} />
                          </div>
                          <p className="text-xs text-muted-foreground mt-1 truncate">
                            PDF • {doc.file_name} • {formatBytes(doc.file_size)}
                          </p>
                          <p className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
                            {doc.page_count || 0} pages • {doc.chunk_count || 0} chunks •{' '}
                            {new Date(doc.created_at).toLocaleDateString()}
                          </p>
                          {isFailed && doc.error_message && (
                            <p className="text-xs text-red-500 mt-1.5">{doc.error_message}</p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {isReady && (
                            <>
                              <Link
                                to={`/chat?document=${doc.id}`}
                                className="inline-flex items-center gap-1 h-7 rounded-md bg-primary/10 text-primary px-2.5 text-xs font-medium hover:bg-primary/18 transition-colors"
                              >
                                <MessageSquareText className="h-3 w-3" />
                                Chat
                              </Link>
                              <Link
                                to={`/quizzes?document=${doc.id}`}
                                className="inline-flex items-center gap-1 h-7 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-2.5 text-xs font-medium hover:bg-emerald-500/18 transition-colors"
                              >
                                <BookOpenCheck className="h-3 w-3" />
                                Quiz
                              </Link>
                              <Link
                                to={`/summaries?document=${doc.id}`}
                                className="inline-flex items-center gap-1 h-7 rounded-md border border-border bg-card px-2.5 text-xs font-medium hover:bg-secondary transition-colors"
                              >
                                <Sparkles className="h-3 w-3 text-violet-500" />
                                Summarize
                              </Link>
                            </>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <Button
                            variant="outline"
                            size="xs"
                            onClick={() => openPreview(doc)}
                          >
                            <Eye className="h-3 w-3" />
                            Inspect
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => setDeleteTarget(doc)}
                            aria-label={`Delete ${doc.title}`}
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
            </>
          )}
        </CardContent>
      </Card>

      {/* Document Info & Excerpt Preview Modal */}
      <ModalDialog
        open={Boolean(previewDoc)}
        titleId={previewTitleId}
        title={previewDoc?.title}
        subtitle={
          previewDoc
            ? `PDF • ${previewDoc.file_name} • ${formatBytes(previewDoc.file_size)} • ${
                previewDoc.page_count || 0
              } pages • ${previewDoc.chunk_count || 0} chunks`
            : ''
        }
        maxWidthClass="w-[min(94vw,42rem)]"
        onClose={() => setPreviewDoc(null)}
      >
        {previewDoc && (
          <div className="mt-4 pt-4 border-t border-border">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Extracted Text Preview
              </span>
              <Button size="xs" onClick={() => openSignedPdf(previewDoc.id)}>
                <ExternalLink className="h-3 w-3" />
                Open Original PDF
              </Button>
            </div>

            <div className="mt-3 max-h-80 overflow-y-auto space-y-2.5 pr-1">
              {previewLoading ? (
                <div className="py-8 text-center text-sm text-muted-foreground flex items-center justify-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  Loading extracted chunks...
                </div>
              ) : previewError ? (
                <div className="rounded-lg border border-red-500/35 bg-red-500/10 p-4 text-xs text-red-500">
                  {previewError}
                </div>
              ) : previewChunks.length === 0 ? (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  No extracted text chunks stored for this document.
                </div>
              ) : (
                previewChunks.map((chunk) => (
                  <div
                    key={chunk.id}
                    className="rounded-lg border border-border bg-secondary/40 p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between text-muted-foreground font-semibold mb-1.5">
                      <span>Page {chunk.page_number}</span>
                      <span>Chunk #{chunk.chunk_index + 1}</span>
                    </div>
                    <p className="leading-relaxed whitespace-pre-wrap text-foreground">
                      {chunk.content}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </ModalDialog>

      {/* Delete Confirmation Modal */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete study document?"
        description={
          deleteTarget
            ? `This will permanently delete "${deleteTarget.title}", its private PDF file, and all ${
                deleteTarget.chunk_count || 0
              } indexed pgvector chunks.`
            : ''
        }
        confirmLabel="Delete Document"
        destructive
        loading={deleting}
        onCancel={() => !deleting && setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
