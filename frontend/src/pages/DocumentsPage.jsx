import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  FileText,
  Loader2,
  MessageSquareText,
  Trash2,
  UploadCloud,
  X,
  AlertCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { SkeletonList } from '../components/Skeleton.jsx';

const MAX_SIZE_BYTES = 20 * 1024 * 1024;

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DocumentsPage() {
  const { showToast } = useToast();
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [customTitle, setCustomTitle] = useState('');

  const [previewDoc, setPreviewDoc] = useState(null);
  const [previewChunks, setPreviewChunks] = useState([]);
  const [previewLoading, setPreviewLoading] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fileInputRef = useRef(null);
  const previewDialogRef = useRef(null);
  const previewTitleId = useId();

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest('/documents');
      setDocuments(data.documents || []);
    } catch (err) {
      showToast(err?.message || 'Failed to load documents.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  useEffect(() => {
    const dlg = previewDialogRef.current;
    if (!dlg) return;
    if (previewDoc && !dlg.open) dlg.showModal();
    if (!previewDoc && dlg.open) dlg.close();
  }, [previewDoc]);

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
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      if (customTitle.trim()) {
        formData.append('title', customTitle.trim());
      }

      const res = await apiRequest('/documents/upload', {
        method: 'POST',
        body: formData,
      });

      showToast(res.message || 'PDF uploaded and indexed successfully!', 'success');
      setSelectedFile(null);
      setCustomTitle('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      await loadDocuments();
    } catch (err) {
      showToast(err?.message || 'Failed to upload and index PDF.', 'error');
      await loadDocuments();
    } finally {
      setUploading(false);
    }
  };

  const openPreview = async (doc) => {
    setPreviewDoc(doc);
    setPreviewChunks([]);
    setPreviewLoading(true);
    try {
      const data = await apiRequest(`/documents/${doc.id}`);
      setPreviewDoc(data.document);
      setPreviewChunks(data.previewChunks || []);
    } catch (err) {
      showToast(err?.message || 'Could not load document preview.', 'error');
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
      <section className="surface-card rounded-3xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-lg font-bold">Upload Study Material</h2>
            <p className="text-xs text-muted mt-0.5">
              PDFs are stored in your private bucket, chunked by page, and embedded for RAG.
            </p>
          </div>
          <span className="text-xs font-medium text-muted surface-elevated px-3 py-1 rounded-full self-start">
            Max 20 MB • PDF only
          </span>
        </div>

        <form onSubmit={handleUpload} className="space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const file = e.dataTransfer?.files?.[0];
              validateAndStageFile(file);
            }}
            className={`rounded-2xl border-2 border-dashed p-6 text-center transition ${
              dragActive
                ? 'border-indigo-500 bg-indigo-500/10'
                : 'border-[var(--border-subtle)] hover:border-indigo-500/50'
            }`}
          >
            <input
              ref={fileInputRef}
              id="pdf-upload-input"
              type="file"
              accept="application/pdf,.pdf"
              className="sr-only"
              onChange={(e) => validateAndStageFile(e.target.files?.[0])}
            />
            <UploadCloud className="mx-auto h-9 w-9 text-indigo-500" />
            {selectedFile ? (
              <div className="mt-3 space-y-1">
                <p className="text-sm font-semibold">{selectedFile.name}</p>
                <p className="text-xs text-muted">{formatBytes(selectedFile.size)}</p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFile(null);
                    setCustomTitle('');
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  className="text-xs text-red-500 hover:underline mt-1"
                >
                  Remove selection
                </button>
              </div>
            ) : (
              <div className="mt-3">
                <p className="text-sm font-medium">
                  Drag and drop a PDF here, or{' '}
                  <label
                    htmlFor="pdf-upload-input"
                    className="cursor-pointer font-semibold text-indigo-500 hover:underline"
                  >
                    browse files
                  </label>
                </p>
                <p className="text-xs text-muted mt-1">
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
                <input
                  id="doc-title"
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="e.g., CS101 Week 4 — Dynamic Programming"
                  className="w-full rounded-xl surface-elevated px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <button
                type="submit"
                disabled={uploading}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 transition disabled:opacity-60"
              >
                {uploading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Processing & Embedding...
                  </>
                ) : (
                  <>
                    <UploadCloud className="h-4 w-4" />
                    Upload & Index PDF
                  </>
                )}
              </button>
            </div>
          )}
        </form>
      </section>

      {/* Documents List */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold">Your Library ({documents.length})</h3>
        </div>

        {loading ? (
          <SkeletonList rows={4} />
        ) : documents.length === 0 ? (
          <div className="surface-card rounded-2xl p-10 text-center">
            <FileText className="mx-auto h-10 w-10 text-muted opacity-60" />
            <p className="mt-3 font-semibold">No documents uploaded yet</p>
            <p className="mt-1 text-sm text-muted">
              Upload your first PDF above to unlock RAG Q&A, quizzes, and summaries.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3">
            {documents.map((doc) => {
              const isReady = doc.status === 'ready';
              const isFailed = doc.status === 'failed';
              return (
                <div
                  key={doc.id}
                  className="surface-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-500">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-bold text-sm sm:text-base truncate">{doc.title}</h4>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            isReady
                              ? 'bg-emerald-500/15 text-emerald-500'
                              : isFailed
                              ? 'bg-red-500/15 text-red-500'
                              : 'bg-amber-500/15 text-amber-500'
                          }`}
                        >
                          {isReady ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : isFailed ? (
                            <AlertCircle className="h-3 w-3" />
                          ) : (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          )}
                          {doc.status}
                        </span>
                      </div>
                      <p className="text-xs text-muted mt-1 truncate">
                        {doc.file_name} • {formatBytes(doc.file_size)} •{' '}
                        {doc.page_count || 0} pages • {doc.chunk_count || 0} chunks •{' '}
                        {new Date(doc.created_at).toLocaleDateString()}
                      </p>
                      {isFailed && doc.error_message && (
                        <p className="text-xs text-red-500 mt-1">{doc.error_message}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isReady && (
                      <Link
                        to={`/chat?document=${doc.id}`}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600/10 text-indigo-500 px-3 py-2 text-xs font-semibold hover:bg-indigo-600/20 transition"
                      >
                        <MessageSquareText className="h-3.5 w-3.5" />
                        Ask AI
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => openPreview(doc)}
                      className="inline-flex items-center gap-1.5 rounded-xl surface-elevated px-3 py-2 text-xs font-medium hover:opacity-90 transition"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Inspect
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(doc)}
                      aria-label={`Delete ${doc.title}`}
                      className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-red-500 hover:bg-red-500/10 transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Document Info & Excerpt Preview Modal */}
      <dialog
        ref={previewDialogRef}
        closedby="any"
        aria-labelledby={previewTitleId}
        onClose={() => setPreviewDoc(null)}
        className="m-auto w-[min(94vw,42rem)] rounded-3xl p-6 shadow-2xl"
      >
        {previewDoc && (
          <div>
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-subtle">
              <div>
                <h1 id={previewTitleId} className="text-lg font-bold">
                  {previewDoc.title}
                </h1>
                <p className="text-xs text-muted mt-1">
                  {previewDoc.file_name} • {previewDoc.page_count} pages •{' '}
                  {previewDoc.chunk_count} vector chunks
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                aria-label="Close document preview"
                className="rounded-lg p-1.5 text-muted hover:bg-slate-500/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                Extracted Text Preview
              </span>
              <button
                type="button"
                onClick={() => openSignedPdf(previewDoc.id)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 transition"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open Original PDF
              </button>
            </div>

            <div className="mt-3 max-h-80 overflow-y-auto space-y-3 pr-1">
              {previewLoading ? (
                <div className="py-8 text-center text-sm text-muted">
                  Loading extracted chunks...
                </div>
              ) : previewChunks.length === 0 ? (
                <div className="py-8 text-center text-sm text-muted">
                  No extracted text chunks stored for this document.
                </div>
              ) : (
                previewChunks.map((chunk) => (
                  <div key={chunk.id} className="surface-elevated rounded-xl p-3.5 text-xs">
                    <div className="flex items-center justify-between text-muted font-semibold mb-1.5">
                      <span>Page {chunk.page_number}</span>
                      <span>Chunk #{chunk.chunk_index + 1}</span>
                    </div>
                    <p className="leading-relaxed whitespace-pre-wrap">{chunk.content}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </dialog>

      {/* Delete Confirmation Modal */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete study document?"
        description={
          deleteTarget
            ? `This will permanently delete "${deleteTarget.title}", its private PDF file, and all ${deleteTarget.chunk_count || 0} indexed pgvector chunks.`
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
