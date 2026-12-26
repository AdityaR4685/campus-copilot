import { Children, cloneElement, isValidElement, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, Copy, FileText } from 'lucide-react';

const CITATION_REGEX = /\[([^,\]]+),\s*p\.\s*(\d+)\]/g;

function CodeBlock({ className, children, ...props }) {
  const [copied, setCopied] = useState(false);
  const match = /language-(\w+)/.exec(className || '');
  const codeString = String(children).replace(/\n$/, '');

  if (!match && !codeString.includes('\n')) {
    return (
      <code className={className} {...props}>
        {children}
      </code>
    );
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codeString);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="relative group my-3">
      <div className="flex items-center justify-between rounded-t-lg bg-[#111827] px-3.5 py-1.5 text-xs text-slate-300 border border-b-0 border-[#1e293b]">
        <span className="font-mono uppercase tracking-wider text-[10px] font-medium text-slate-400">
          {match?.[1] || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-slate-300 hover:bg-white/10 hover:text-white transition cursor-pointer"
        >
          {copied ? (
            <Check className="w-3 h-3 text-emerald-400" />
          ) : (
            <Copy className="w-3 h-3" />
          )}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="!mt-0 !rounded-t-none">
        <code className={className} {...props}>
          {children}
        </code>
      </pre>
    </div>
  );
}

function findMatchingSource(sources, rawTitle, pageNum) {
  if (!Array.isArray(sources) || sources.length === 0) return null;
  const normalized = rawTitle.replace(/^["']|["']$/g, '').trim().toLowerCase();
  return (
    sources.find(
      (s) =>
        Number(s.pageNumber) === pageNum &&
        (s.documentTitle || '').trim().toLowerCase() === normalized
    ) ||
    sources.find((s) => Number(s.pageNumber) === pageNum) ||
    null
  );
}

function renderCitationsInText(text, sources, onCitationClick) {
  if (typeof text !== 'string' || !text.includes('p.')) return text;

  const parts = [];
  let lastIndex = 0;
  let match;
  CITATION_REGEX.lastIndex = 0;

  while ((match = CITATION_REGEX.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }

    const docTitle = match[1].replace(/^["']|["']$/g, '').trim();
    const pageNumber = Number.parseInt(match[2], 10);
    const matchedSource = findMatchingSource(sources, docTitle, pageNumber);

    if (matchedSource && onCitationClick) {
      parts.push(
        <button
          key={`cit-${match.index}-${pageNumber}`}
          type="button"
          onClick={() => onCitationClick(matchedSource)}
          title={`Inspect excerpt from ${matchedSource.documentTitle}, p. ${pageNumber}`}
          className="inline-flex items-center gap-1 mx-0.5 px-1.5 py-0.5 rounded-md text-[11px] font-medium bg-primary/12 text-primary border border-primary/20 hover:bg-primary/20 transition align-baseline cursor-pointer"
        >
          <FileText className="h-2.5 w-2.5 shrink-0" />
          <span>
            {docTitle}, p. {pageNumber}
          </span>
        </button>
      );
    } else {
      parts.push(
        <span
          key={`cit-${match.index}-${pageNumber}`}
          className="inline-flex items-center mx-0.5 px-1.5 py-0.5 rounded-md text-[11px] font-medium bg-primary/10 text-primary align-baseline"
        >
          {docTitle}, p. {pageNumber}
        </span>
      );
    }

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex === 0) return text;
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

function enhanceChildren(children, sources, onCitationClick) {
  return Children.map(children, (child) => {
    if (typeof child === 'string') {
      return renderCitationsInText(child, sources, onCitationClick);
    }
    if (
      isValidElement(child) &&
      child.props?.children &&
      child.type !== CodeBlock &&
      child.type !== 'code' &&
      child.type !== 'pre'
    ) {
      return cloneElement(child, {
        children: enhanceChildren(child.props.children, sources, onCitationClick),
      });
    }
    return child;
  });
}

export function MarkdownRenderer({ content, sources = [], onCitationClick }) {
  return (
    <div className="markdown-body break-words">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          code: CodeBlock,
          p: ({ children }) => <p>{enhanceChildren(children, sources, onCitationClick)}</p>,
          li: ({ children }) => <li>{enhanceChildren(children, sources, onCitationClick)}</li>,
          table: ({ children }) => (
            <div className="overflow-x-auto my-3 rounded-lg border border-border">
              <table className="!my-0">{children}</table>
            </div>
          ),
        }}
      >
        {content || ''}
      </ReactMarkdown>
    </div>
  );
}
