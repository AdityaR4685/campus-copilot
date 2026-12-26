import { useEffect, useState } from 'react';
import { Check, Copy, Download, FileText, Loader2, Sparkles } from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { MarkdownRenderer } from '../components/MarkdownRenderer.jsx';

export function SummariesPage() {
  const { showToast } = useToast();
  const [documents, setDocuments] = useState([]);
  const [documentId, setDocumentId] = useState('');
  const [topic, setTopic] = useState('');
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);

  const readyDocs = documents.filter((d) => d.status === 'ready');

  useEffect(() => {
    apiRequest('/documents')
      .then((res) => {
        const docs = res.documents || [];
        setDocuments(docs);
        const firstReady = docs.find((d) => d.status === 'ready');
        if (firstReady) setDocumentId(firstReady.id);
      })
      .catch((err) => showToast(err?.message || 'Could not load documents.', 'error'))
      .finally(() => setLoadingDocs(false));
  }, [showToast]);

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!documentId && !topic.trim()) {
      showToast('Select a document or specify a topic from your notes.', 'error');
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
      showToast('Study summary generated!', 'success');
    } catch (err) {
      showToast(err?.message || 'Failed to generate summary.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleCopy = async () => {
    if (!result?.summary) return;
    await navigator.clipboard.writeText(result.summary);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
    showToast('Summary copied to clipboard.', 'success');
  };

  const handleDownload = () => {
    if (!result?.summary) return;
    const blob = new Blob([result.summary], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(result.documentTitle || 'study-summary').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <section className="surface-card rounded-3xl p-6">
        <div className="flex items-center gap-2.5 mb-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-500">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold">AI Study Summarizer</h2>
            <p className="text-xs text-muted">
              Generate structured headings, key definitions, and exam takeaways grounded in your PDFs.
            </p>
          </div>
        </div>

        <form onSubmit={handleGenerate} className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-5">
            <label htmlFor="summary-doc" className="block text-xs font-semibold mb-1.5">
              Document
            </label>
            <select
              id="summary-doc"
              disabled={loadingDocs}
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

          <div className="md:col-span-5">
            <label htmlFor="summary-topic" className="block text-xs font-semibold mb-1.5">
              Specific Topic or Chapter (optional)
            </label>
            <input
              id="summary-topic"
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g., Gradient Descent, Memory Management"
              className="w-full rounded-xl surface-elevated px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
            />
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
                  Drafting...
                </>
              ) : (
                'Summarize'
              )}
            </button>
          </div>
        </form>
      </section>

      {result ? (
        <article className="surface-card rounded-3xl p-6 sm:p-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-subtle">
            <div>
              <h3 className="text-lg font-bold">{result.documentTitle}</h3>
              <p className="text-xs text-muted mt-0.5">
                {result.topic ? `Topic focus: ${result.topic} • ` : ''}
                Pages referenced:{' '}
                {result.pagesReferenced?.length ? result.pagesReferenced.join(', ') : 'All'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-xl surface-elevated px-3 py-1.5 text-xs font-medium hover:opacity-90"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 rounded-xl surface-elevated px-3 py-1.5 text-xs font-medium hover:opacity-90"
              >
                <Download className="h-3.5 w-3.5" />
                Export .md
              </button>
            </div>
          </div>

          <MarkdownRenderer content={result.summary} />
        </article>
      ) : (
        <div className="surface-card rounded-3xl p-10 text-center">
          <FileText className="mx-auto h-10 w-10 text-muted opacity-60" />
          <p className="mt-3 font-semibold">Ready to create a study guide</p>
          <p className="mt-1 text-sm text-muted">
            Choose one of your uploaded PDFs above and click Summarize for structured notes.
          </p>
        </div>
      )}
    </div>
  );
}
