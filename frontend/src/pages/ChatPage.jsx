import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  ExternalLink,
  FileText,
  Loader2,
  MessageSquarePlus,
  MessageSquareText,
  PanelLeftClose,
  PanelLeftOpen,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { apiRequest, streamChatRequest } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { MarkdownRenderer } from '../components/MarkdownRenderer.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';

const STARTER_PROMPTS = [
  'Summarize the core concepts and key takeaways from my notes.',
  'Explain the most important definitions with simple examples.',
  'What step-by-step methods or formulas are covered?',
  'List potential exam questions based on this material.',
];

export function ChatPage() {
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [documents, setDocuments] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(
    () => searchParams.get('conversation') || null
  );
  const [selectedDocId, setSelectedDocId] = useState(
    () => searchParams.get('document') || ''
  );
  const [messages, setMessages] = useState([]);

  const [input, setInput] = useState('');
  const [loadingSidebar, setLoadingSidebar] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [chatError, setChatError] = useState('');
  const [showSidebar, setShowSidebar] = useState(true);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [inspectedSource, setInspectedSource] = useState(null);

  const messagesEndRef = useRef(null);
  const abortRef = useRef(null);
  const sourceDialogRef = useRef(null);
  const sourceTitleId = useId();

  const readyDocs = documents.filter((d) => d.status === 'ready');

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, streaming, scrollToBottom]);

  useEffect(() => {
    const dlg = sourceDialogRef.current;
    if (!dlg) return;
    if (inspectedSource && !dlg.open) dlg.showModal();
    if (!inspectedSource && dlg.open) dlg.close();
  }, [inspectedSource]);

  const loadInitialData = useCallback(async () => {
    setLoadingSidebar(true);
    try {
      const [docsRes, convsRes] = await Promise.all([
        apiRequest('/documents'),
        apiRequest('/conversations'),
      ]);
      setDocuments(docsRes.documents || []);
      setConversations(convsRes.conversations || []);
    } catch (err) {
      showToast(err?.message || 'Failed to load study chat data.', 'error');
    } finally {
      setLoadingSidebar(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  const loadConversation = useCallback(
    async (convId) => {
      if (!convId) {
        setMessages([]);
        return;
      }
      setLoadingMessages(true);
      setChatError('');
      try {
        const data = await apiRequest(`/conversations/${convId}`);
        setMessages(data.messages || []);
        if (data.conversation?.document_id) {
          setSelectedDocId(data.conversation.document_id);
        }
      } catch (err) {
        setChatError(err?.message || 'Unable to load conversation messages.');
      } finally {
        setLoadingMessages(false);
      }
    },
    []
  );

  useEffect(() => {
    if (activeConvId) {
      loadConversation(activeConvId);
    } else {
      setMessages([]);
    }
  }, [activeConvId, loadConversation]);

  const handleSelectConversation = (convId) => {
    setActiveConvId(convId);
    setSearchParams(convId ? { conversation: convId } : {});
  };

  const handleNewChat = () => {
    if (streaming && abortRef.current) {
      abortRef.current.abort();
    }
    setActiveConvId(null);
    setMessages([]);
    setChatError('');
    setSearchParams(selectedDocId ? { document: selectedDocId } : {});
  };

  const handleSend = async (promptOverride) => {
    const text = (typeof promptOverride === 'string' ? promptOverride : input).trim();
    if (!text || streaming) return;

    setChatError('');
    if (typeof promptOverride !== 'string') setInput('');

    const tempUserId = `temp-user-${Date.now()}`;
    const tempAssistantId = `temp-assistant-${Date.now()}`;

    setMessages((prev) => [
      ...prev,
      { id: tempUserId, role: 'user', content: text, sources: [] },
      { id: tempAssistantId, role: 'assistant', content: '', sources: [], isStreaming: true },
    ]);
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      let currentConvId = activeConvId;

      await streamChatRequest({
        conversationId: activeConvId,
        message: text,
        documentId: selectedDocId || null,
        signal: controller.signal,
        onMeta: ({ conversation, userMessage, sources }) => {
          if (conversation?.id && conversation.id !== currentConvId) {
            currentConvId = conversation.id;
            setActiveConvId(conversation.id);
            setSearchParams({ conversation: conversation.id });
          }
          setMessages((prev) =>
            prev.map((m) => {
              if (m.id === tempUserId && userMessage) return userMessage;
              if (m.id === tempAssistantId) return { ...m, sources: sources || [] };
              return m;
            })
          );
        },
        onToken: ({ delta }) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId ? { ...m, content: m.content + delta } : m
            )
          );
        },
        onDone: ({ assistantMessage, sources }) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId
                ? { ...(assistantMessage || m), sources: sources || m.sources, isStreaming: false }
                : m
            )
          );
        },
      });

      const convsRes = await apiRequest('/conversations');
      setConversations(convsRes.conversations || []);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      const msg = err?.message || 'Failed to get AI response.';
      setChatError(msg);
      setMessages((prev) =>
        prev.filter((m) => m.id !== tempAssistantId || m.content.trim().length > 0)
      );
      showToast(msg, 'error');
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  const confirmDeleteConversation = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/conversations/${deleteTarget.id}`, { method: 'DELETE' });
      setConversations((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      if (activeConvId === deleteTarget.id) {
        handleNewChat();
      }
      showToast('Conversation deleted.', 'success');
      setDeleteTarget(null);
    } catch (err) {
      showToast(err?.message || 'Failed to delete conversation.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const openOriginalDocument = async (documentId) => {
    try {
      const data = await apiRequest(`/documents/${documentId}/signed-url`);
      if (data?.signedUrl) {
        window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      showToast(err?.message || 'Could not open PDF.', 'error');
    }
  };

  return (
    <div className="flex h-[calc(100vh-8.5rem)] min-h-[34rem] gap-4">
      {/* Conversations Sidebar */}
      {showSidebar && (
        <aside className="w-72 shrink-0 surface-card rounded-3xl flex flex-col overflow-hidden hidden md:flex">
          <div className="p-4 border-b border-subtle flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold">Conversations</h2>
            <button
              type="button"
              onClick={handleNewChat}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 transition"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              New Chat
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
            {loadingSidebar ? (
              <div className="p-4 text-xs text-muted">Loading conversations...</div>
            ) : conversations.length === 0 ? (
              <div className="p-5 text-center text-xs text-muted">
                No conversations yet. Ask a question to start your first study thread.
              </div>
            ) : (
              conversations.map((conv) => {
                const isActive = conv.id === activeConvId;
                return (
                  <div
                    key={conv.id}
                    className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-xs transition cursor-pointer ${
                      isActive
                        ? 'bg-indigo-600/15 text-indigo-500 font-semibold'
                        : 'hover:bg-slate-500/10'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectConversation(conv.id)}
                      className="flex-1 min-w-0 text-left"
                    >
                      <p className="truncate">{conv.title}</p>
                      <p className="text-[11px] text-muted font-normal mt-0.5 truncate">
                        {conv.document?.title || 'All Documents'} • {conv.messageCount} msgs
                      </p>
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete conversation ${conv.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteTarget(conv);
                      }}
                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 rounded-lg p-1 text-muted hover:text-red-500 hover:bg-red-500/10 transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      )}

      {/* Main Chat Window */}
      <section className="flex-1 surface-card rounded-3xl flex flex-col overflow-hidden min-w-0">
        {/* Chat Header / Document Scope Bar */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-subtle flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowSidebar((v) => !v)}
              aria-label={showSidebar ? 'Hide chat sidebar' : 'Show chat sidebar'}
              className="hidden md:inline-flex rounded-xl p-2 surface-elevated hover:opacity-90"
            >
              {showSidebar ? (
                <PanelLeftClose className="h-4 w-4" />
              ) : (
                <PanelLeftOpen className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={handleNewChat}
              className="md:hidden inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              New
            </button>
            <div>
              <p className="text-sm font-bold leading-none">RAG Study Assistant</p>
              <p className="text-[11px] text-muted mt-1">
                {readyDocs.length} ready PDF{readyDocs.length === 1 ? '' : 's'} indexed
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="chat-doc-scope" className="text-xs font-medium text-muted">
              Scope:
            </label>
            <select
              id="chat-doc-scope"
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
              className="rounded-xl surface-elevated px-3 py-1.5 text-xs font-medium outline-none focus:ring-2 focus:ring-indigo-500 max-w-[14rem]"
            >
              <option value="">All Uploaded Documents</option>
              {readyDocs.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Messages Thread */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {loadingMessages ? (
            <div className="flex items-center justify-center py-12 text-sm text-muted gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading conversation...
            </div>
          ) : messages.length === 0 ? (
            <div className="max-w-xl mx-auto py-8 text-center space-y-5">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600/15 text-indigo-500">
                <Sparkles className="h-7 w-7" />
              </div>
              <div>
                <h3 className="text-lg font-bold">Ask anything about your study PDFs</h3>
                <p className="text-sm text-muted mt-1.5 leading-relaxed">
                  Campus Copilot searches your uploaded documents via pgvector semantic retrieval
                  and cites exact document titles and page numbers.
                </p>
              </div>

              {readyDocs.length === 0 ? (
                <div className="rounded-2xl surface-elevated p-4 text-xs text-muted">
                  You don&apos;t have any indexed PDFs yet. Head over to{' '}
                  <strong className="text-[var(--text-primary)]">My Documents</strong> to upload
                  your first study PDF.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => handleSend(prompt)}
                      className="surface-elevated rounded-2xl p-3.5 text-xs font-medium hover:border-indigo-500/50 transition text-left"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3.5 ${
                      isUser
                        ? 'bg-indigo-600 text-white rounded-br-md shadow-sm'
                        : 'surface-elevated rounded-bl-md'
                    }`}
                  >
                    {isUser ? (
                      <p className="text-sm whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                    ) : (
                      <>
                        {msg.content ? (
                          <MarkdownRenderer content={msg.content} />
                        ) : (
                          <div className="flex items-center gap-2 text-xs text-muted py-1">
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-500" />
                            Searching study materials & generating answer...
                          </div>
                        )}

                        {msg.isStreaming && msg.content && (
                          <span className="inline-block w-2 h-4 bg-indigo-500 animate-pulse ml-1 align-middle" />
                        )}

                        {Array.isArray(msg.sources) && msg.sources.length > 0 && !msg.isStreaming && (
                          <div className="mt-3.5 pt-3 border-t border-subtle">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted mb-2 flex items-center gap-1.5">
                              <BookOpen className="h-3.5 w-3.5" />
                              Referenced Sources
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {msg.sources.map((src, i) => (
                                <button
                                  key={`${src.documentId}-${src.pageNumber}-${i}`}
                                  type="button"
                                  onClick={() => setInspectedSource(src)}
                                  className="inline-flex items-center gap-1.5 rounded-lg surface-card px-2.5 py-1 text-[11px] font-medium hover:border-indigo-500/60 transition"
                                >
                                  <FileText className="h-3 w-3 text-indigo-500" />
                                  <span className="truncate max-w-[11rem]">
                                    {src.documentTitle}
                                  </span>
                                  <span className="text-indigo-500 font-semibold">
                                    p. {src.pageNumber}
                                  </span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Error & Input Area */}
        <div className="p-3 sm:p-4 border-t border-subtle space-y-2.5">
          {chatError && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs text-red-500"
            >
              {chatError}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-end gap-2.5"
          >
            <label htmlFor="chat-question-input" className="sr-only">
              Ask a question about your study documents
            </label>
            <textarea
              id="chat-question-input"
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent?.isComposing) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="Ask a question or follow-up (Enter to send, Shift+Enter for new line)..."
              className="flex-1 resize-none rounded-2xl surface-elevated px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-indigo-500 max-h-36"
            />
            <button
              type="submit"
              disabled={streaming || !input.trim()}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-600 text-white hover:bg-indigo-500 transition disabled:opacity-50"
              aria-label="Send message"
            >
              {streaming ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </button>
          </form>
        </div>
      </section>

      {/* Source Excerpt Inspector Modal */}
      <dialog
        ref={sourceDialogRef}
        closedby="any"
        aria-labelledby={sourceTitleId}
        onClose={() => setInspectedSource(null)}
        className="m-auto w-[min(92vw,34rem)] rounded-3xl p-6 shadow-2xl"
      >
        {inspectedSource && (
          <div>
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-subtle">
              <div>
                <h1 id={sourceTitleId} className="text-base font-bold">
                  {inspectedSource.documentTitle}
                </h1>
                <p className="text-xs text-muted mt-0.5">
                  Page {inspectedSource.pageNumber} •{' '}
                  {Math.round((inspectedSource.similarity || 0) * 100)}% semantic match
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedSource(null)}
                aria-label="Close source preview"
                className="rounded-lg p-1.5 text-muted hover:bg-slate-500/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 surface-elevated rounded-2xl p-4 text-sm leading-relaxed whitespace-pre-wrap">
              {inspectedSource.snippet}
            </div>

            <div className="mt-4 flex justify-end gap-2">
              {inspectedSource.documentId && (
                <button
                  type="button"
                  onClick={() => openOriginalDocument(inspectedSource.documentId)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open PDF
                </button>
              )}
              <button
                type="button"
                onClick={() => setInspectedSource(null)}
                className="rounded-xl surface-elevated px-3.5 py-2 text-xs font-medium"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </dialog>

      {/* Delete Conversation Confirm Modal */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete conversation?"
        description={
          deleteTarget
            ? `This will permanently delete "${deleteTarget.title}" and all its messages.`
            : ''
        }
        confirmLabel="Delete Chat"
        destructive
        loading={deleting}
        onCancel={() => !deleting && setDeleteTarget(null)}
        onConfirm={confirmDeleteConversation}
      />
    </div>
  );
}
