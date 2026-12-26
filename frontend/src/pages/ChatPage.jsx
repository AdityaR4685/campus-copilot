import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowUp,
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  FileText,
  GraduationCap,
  History,
  Loader2,
  MessageSquarePlus,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  RefreshCw,
  Search,
  Sparkles,
  Square,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { apiRequest, streamChatRequest } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { MarkdownRenderer } from '../components/MarkdownRenderer.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { ModalDialog } from '../components/ModalDialog.jsx';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { cn } from '@/lib/utils.js';

const STARTER_PROMPTS = [
  {
    title: 'Core Concepts',
    prompt: 'Summarize the core concepts and key takeaways from my notes.',
  },
  {
    title: 'Key Definitions',
    prompt: 'Explain the most important definitions with simple examples.',
  },
  {
    title: 'Methods & Formulas',
    prompt: 'What step-by-step methods or formulas are covered?',
  },
  {
    title: 'Exam Prep',
    prompt: 'List potential exam questions based on this material.',
  },
];

function groupConversationsByDate(list) {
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

  for (const conv of list) {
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
  const [convSearch, setConvSearch] = useState('');
  const [loadingSidebar, setLoadingSidebar] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [chatError, setChatError] = useState('');
  const [showSidebar, setShowSidebar] = useState(true);
  const [showContextPanel, setShowContextPanel] = useState(true);
  const [mobileConvsOpen, setMobileConvsOpen] = useState(false);

  const [editingConvId, setEditingConvId] = useState(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [savingTitle, setSavingTitle] = useState(false);

  const [copiedMsgId, setCopiedMsgId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [inspectedSource, setInspectedSource] = useState(null);

  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);
  const abortRef = useRef(null);
  const skipNextConvLoadRef = useRef(null);
  const sourceTitleId = useId();

  const readyDocs = useMemo(
    () => documents.filter((d) => d.status === 'ready'),
    [documents]
  );

  const scopedDoc = useMemo(
    () => readyDocs.find((d) => d.id === selectedDocId) || null,
    [readyDocs, selectedDocId]
  );

  const filteredConversations = useMemo(() => {
    const q = convSearch.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        (c.title || '').toLowerCase().includes(q) ||
        (c.document?.title || '').toLowerCase().includes(q) ||
        (c.lastMessagePreview || '').toLowerCase().includes(q)
    );
  }, [conversations, convSearch]);

  const groupedConversations = useMemo(
    () => groupConversationsByDate(filteredConversations),
    [filteredConversations]
  );

  // Deduplicated sources across the active conversation for the Document Context panel
  const conversationSources = useMemo(() => {
    const map = new Map();
    for (const m of messages) {
      if (m.role !== 'assistant' || !Array.isArray(m.sources)) continue;
      for (const s of m.sources) {
        const key = `${s.documentId}-${s.pageNumber}`;
        if (!map.has(key)) {
          map.set(key, s);
        }
      }
    }
    return Array.from(map.values());
  }, [messages]);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, streaming, scrollToBottom]);

  useEffect(() => {
    if (!mobileConvsOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMobileConvsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileConvsOpen]);

  // Auto-resize composer textarea cleanly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [input]);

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

  const loadConversation = useCallback(async (convId) => {
    if (!convId) {
      setMessages([]);
      return;
    }
    setLoadingMessages(true);
    setChatError('');
    try {
      const data = await apiRequest(`/conversations/${convId}`);
      setMessages(data.messages || []);
      setSelectedDocId(data.conversation?.document_id || '');
    } catch (err) {
      setChatError(err?.message || 'Unable to load conversation messages.');
    } finally {
      setLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    const paramConv = searchParams.get('conversation') || null;
    const paramDoc = searchParams.get('document') || '';
    if (paramConv && paramConv !== activeConvId) {
      setActiveConvId(paramConv);
    } else if (!paramConv && paramDoc && paramDoc !== selectedDocId && !activeConvId) {
      setSelectedDocId(paramDoc);
    }
  }, [searchParams, activeConvId, selectedDocId]);

  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    if (skipNextConvLoadRef.current === activeConvId) {
      skipNextConvLoadRef.current = null;
      return;
    }
    loadConversation(activeConvId);
  }, [activeConvId, loadConversation]);

  const handleSelectConversation = (convId) => {
    if (streaming && abortRef.current) {
      abortRef.current.abort();
    }
    setActiveConvId(convId);
    setMobileConvsOpen(false);
    setSearchParams(convId ? { conversation: convId } : {});
  };

  const handleNewChat = () => {
    if (streaming && abortRef.current) {
      abortRef.current.abort();
    }
    setActiveConvId(null);
    setMessages([]);
    setChatError('');
    setMobileConvsOpen(false);
    setSearchParams(selectedDocId ? { document: selectedDocId } : {});
    textareaRef.current?.focus();
  };

  const handleSaveTitle = async (convId) => {
    const trimmed = editingTitle.trim();
    if (!trimmed) {
      setEditingConvId(null);
      return;
    }
    setSavingTitle(true);
    try {
      const res = await apiRequest(`/conversations/${convId}`, {
        method: 'PATCH',
        body: JSON.stringify({ title: trimmed }),
      });
      setConversations((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, title: res.conversation.title } : c))
      );
      setEditingConvId(null);
      showToast('Conversation renamed.', 'success');
    } catch (err) {
      showToast(err?.message || 'Failed to rename conversation.', 'error');
    } finally {
      setSavingTitle(false);
    }
  };

  const handleCopyMessage = async (msg) => {
    if (!msg?.content) return;
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedMsgId(msg.id);
      setTimeout(() => setCopiedMsgId(null), 1800);
    } catch {
      showToast('Clipboard access denied.', 'error');
    }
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
    let metaReceived = false;

    try {
      let currentConvId = activeConvId;

      await streamChatRequest({
        conversationId: activeConvId,
        message: text,
        documentId: selectedDocId || null,
        signal: controller.signal,
        onMeta: ({ conversation, userMessage, sources }) => {
          metaReceived = true;
          if (conversation?.id && conversation.id !== currentConvId) {
            currentConvId = conversation.id;
            skipNextConvLoadRef.current = conversation.id;
            setActiveConvId(conversation.id);
            setSearchParams({ conversation: conversation.id }, { replace: true });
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
      if (err?.name === 'AbortError') {
        setMessages((prev) =>
          prev
            .map((m) => (m.id === tempAssistantId ? { ...m, isStreaming: false } : m))
            .filter((m) => m.id !== tempAssistantId || m.content.trim().length > 0)
        );
        return;
      }

      const msg = err?.message || 'Failed to get AI response.';
      setChatError(msg);
      if (!metaReceived) {
        setMessages((prev) =>
          prev.filter((m) => m.id !== tempUserId && m.id !== tempAssistantId)
        );
        if (typeof promptOverride !== 'string') {
          setInput(text);
        }
      } else {
        setMessages((prev) =>
          prev
            .map((m) => (m.id === tempAssistantId ? { ...m, isStreaming: false } : m))
            .filter((m) => m.id !== tempAssistantId || m.content.trim().length > 0)
        );
      }
      showToast(msg, 'error');
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  const handleRegenerateLatest = () => {
    if (streaming || messages.length === 0) return;
    // Find the last user message to re-run through the RAG pipeline
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'user' && messages[i].content?.trim()) {
        handleSend(messages[i].content);
        return;
      }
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

  const activeConv = conversations.find((c) => c.id === activeConvId) || null;

  const renderSidebarBody = () => (
    <>
      <div className="p-3 border-b border-border space-y-2.5">
        <Button onClick={handleNewChat} className="w-full justify-start" size="sm">
          <MessageSquarePlus className="h-4 w-4" />
          New Conversation
        </Button>

        <search className="relative block">
          <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            aria-label="Search conversations"
            value={convSearch}
            onChange={(e) => setConvSearch(e.target.value)}
            placeholder="Search conversations..."
            className="h-8 w-full rounded-lg border border-border bg-secondary/60 pl-8 pr-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:bg-card focus:outline-none transition-colors"
          />
        </search>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-4">
        {loadingSidebar ? (
          <div className="p-3 space-y-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-10 rounded-lg bg-secondary/70 animate-pulse-subtle" />
            ))}
          </div>
        ) : conversations.length === 0 ? (
          <div className="p-5 text-center text-xs text-muted-foreground space-y-1.5">
            <p className="font-medium text-foreground">No conversations yet</p>
            <p>Ask a question to start your first citation-backed study thread.</p>
          </div>
        ) : groupedConversations.length === 0 ? (
          <div className="p-5 text-center text-xs text-muted-foreground space-y-2">
            <p>No threads match &ldquo;{convSearch}&rdquo;</p>
            <button
              type="button"
              onClick={() => setConvSearch('')}
              className="text-primary font-medium hover:underline cursor-pointer"
            >
              Clear filter
            </button>
          </div>
        ) : (
          groupedConversations.map(([groupLabel, groupItems]) => (
            <div key={groupLabel} className="space-y-0.5">
              <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                {groupLabel}
              </p>
              {groupItems.map((conv) => {
                const isActive = conv.id === activeConvId;
                const isEditing = editingConvId === conv.id;

                return (
                  <div
                    key={conv.id}
                    className={cn(
                      'group flex items-center justify-between gap-1.5 rounded-lg px-2.5 py-2 text-xs transition-colors',
                      isActive
                        ? 'bg-primary/10 text-primary font-semibold'
                        : 'text-foreground hover:bg-secondary/80'
                    )}
                  >
                    {isEditing ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleSaveTitle(conv.id);
                        }}
                        className="flex-1 flex items-center gap-1 min-w-0"
                      >
                        <input
                          type="text"
                          autoFocus
                          disabled={savingTitle}
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') setEditingConvId(null);
                          }}
                          aria-label="Conversation title"
                          className="flex-1 min-w-0 rounded-md border border-primary bg-card px-2 py-1 text-xs outline-none text-foreground"
                        />
                        <button
                          type="submit"
                          disabled={savingTitle}
                          aria-label="Save title"
                          className="p-1 rounded text-emerald-500 hover:bg-emerald-500/10 cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingConvId(null)}
                          aria-label="Cancel rename"
                          className="p-1 rounded text-muted-foreground hover:bg-secondary cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </form>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => handleSelectConversation(conv.id)}
                          className="flex-1 min-w-0 text-left cursor-pointer"
                        >
                          <p className="truncate">{conv.title}</p>
                          <p className="text-[11px] text-muted-foreground font-normal mt-0.5 truncate">
                            {conv.document?.title || 'All Documents'} • {conv.messageCount} msgs
                          </p>
                        </button>
                        <div className="flex items-center opacity-100 md:opacity-0 md:group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                          <button
                            type="button"
                            aria-label={`Rename ${conv.title}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingConvId(conv.id);
                              setEditingTitle(conv.title);
                            }}
                            className="rounded-md p-1 text-muted-foreground hover:text-primary hover:bg-primary/10 cursor-pointer"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete conversation ${conv.title}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteTarget(conv);
                            }}
                            className="rounded-md p-1 text-muted-foreground hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          ))
        )}
      </div>
    </>
  );

  const lastAssistantIdx = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'assistant') return i;
    }
    return -1;
  }, [messages]);

  return (
    <div className="flex h-[calc(100dvh-4.5rem)] sm:h-[calc(100dvh-5rem)] lg:h-[calc(100dvh-5.5rem)] min-h-[32rem] rounded-xl border border-border bg-card shadow-xs overflow-hidden relative">
      {/* Desktop Conversation Sidebar */}
      {showSidebar && (
        <aside className="w-72 shrink-0 border-r border-border bg-card flex-col hidden md:flex">
          {renderSidebarBody()}
        </aside>
      )}

      {/* Mobile Conversations Drawer */}
      {mobileConvsOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs md:hidden"
            onClick={() => setMobileConvsOpen(false)}
            aria-hidden="true"
          />
          <aside
            aria-label="Study conversations"
            className="fixed inset-y-0 left-0 z-50 w-80 max-w-[85vw] bg-card border-r border-border flex flex-col md:hidden shadow-2xl"
          >
            <div className="px-4 h-14 border-b border-border flex items-center justify-between">
              <span className="text-sm font-semibold">Conversations</span>
              <button
                type="button"
                onClick={() => setMobileConvsOpen(false)}
                aria-label="Close conversations drawer"
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderSidebarBody()}
          </aside>
        </>
      )}

      {/* Center Workspace: Header + Scrollable Messages + Prompt Composer */}
      <section className="flex-1 flex flex-col min-w-0 bg-background/40">
        {/* Top Workspace Toolbar */}
        <div className="h-13 px-3 sm:px-4 border-b border-border bg-card flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setShowSidebar((v) => !v)}
              aria-label={showSidebar ? 'Hide chat sidebar' : 'Show chat sidebar'}
              className="hidden md:inline-flex"
            >
              {showSidebar ? (
                <PanelLeftClose className="h-4 w-4" />
              ) : (
                <PanelLeftOpen className="h-4 w-4" />
              )}
            </Button>

            <Button
              variant="outline"
              size="xs"
              onClick={() => setMobileConvsOpen(true)}
              aria-label="Open conversations list"
              className="md:hidden"
            >
              <History className="h-3.5 w-3.5" />
              Chats ({conversations.length})
            </Button>

            <Button
              variant="default"
              size="xs"
              onClick={handleNewChat}
              className="md:hidden"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              New
            </Button>

            <div className="hidden sm:flex items-center gap-2 min-w-0">
              <p className="text-sm font-semibold truncate max-w-[14rem] lg:max-w-xs">
                {activeConv?.title || 'New Study Thread'}
              </p>
              <Badge variant="secondary" className="hidden lg:inline-flex">
                {readyDocs.length} PDF{readyDocs.length === 1 ? '' : 's'} indexed
              </Badge>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1.5">
              <label htmlFor="chat-doc-scope" className="sr-only">
                Document scope
              </label>
              <select
                id="chat-doc-scope"
                value={selectedDocId}
                onChange={(e) => setSelectedDocId(e.target.value)}
                className="h-8 rounded-lg border border-border bg-secondary/70 px-2.5 text-xs font-medium text-foreground outline-none focus:border-primary max-w-[11rem] sm:max-w-[15rem]"
              >
                <option value="">All Uploaded PDFs</option>
                {readyDocs.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.title}
                  </option>
                ))}
              </select>
            </div>

            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setShowContextPanel((v) => !v)}
              aria-label={showContextPanel ? 'Hide document context panel' : 'Show document context panel'}
              title={showContextPanel ? 'Hide context panel' : 'Show context panel'}
              className="hidden xl:inline-flex"
            >
              {showContextPanel ? (
                <PanelRightClose className="h-4 w-4" />
              ) : (
                <PanelRightOpen className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>

        {/* Scrollable Message Stream */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
          <div className="max-w-3xl mx-auto space-y-6">
            {loadingMessages ? (
              <div className="flex items-center justify-center py-16 text-sm text-muted-foreground gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                Loading conversation...
              </div>
            ) : messages.length === 0 ? (
              <div className="py-8 sm:py-12 space-y-8">
                <div className="text-center space-y-3 max-w-lg mx-auto">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary border border-primary/20">
                    <Sparkles className="h-6 w-6" />
                  </div>
                  <h2 className="text-xl font-bold tracking-tight">
                    Ask anything about your study materials
                  </h2>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Answers are grounded in your uploaded PDFs via pgvector semantic search and include clickable page citations.
                  </p>
                </div>

                {readyDocs.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border bg-card p-6 text-center max-w-md mx-auto space-y-3">
                    <p className="text-sm font-semibold">No indexed PDFs yet</p>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Upload your lecture slides, notes, or textbook chapters first to enable citation-backed RAG answers.
                    </p>
                    <Link
                      to="/documents"
                      className="inline-flex items-center gap-1.5 h-8 rounded-lg bg-primary px-4 text-xs font-medium text-primary-foreground hover:opacity-92 transition"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Upload Study PDF
                    </Link>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {STARTER_PROMPTS.map((item) => (
                      <button
                        key={item.title}
                        type="button"
                        onClick={() => handleSend(item.prompt)}
                        className="group rounded-xl border border-border bg-card p-3.5 text-left hover:border-primary/45 transition-colors cursor-pointer shadow-2xs"
                      >
                        <p className="text-xs font-semibold text-primary">{item.title}</p>
                        <p className="mt-1 text-xs text-muted-foreground group-hover:text-foreground transition-colors leading-snug">
                          {item.prompt}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              messages.map((msg, idx) => {
                const isUser = msg.role === 'user';
                const isLatestAssistant = idx === lastAssistantIdx;

                if (isUser) {
                  return (
                    <div key={msg.id} className="flex justify-end gap-3">
                      <div className="max-w-[85%] sm:max-w-[75%] rounded-2xl rounded-tr-sm bg-primary px-4 py-2.5 text-primary-foreground shadow-xs">
                        <p className="text-sm whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                      </div>
                      <div className="hidden sm:flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary border border-border text-muted-foreground mt-0.5">
                        <User className="h-3.5 w-3.5" />
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={msg.id} className="flex items-start gap-3">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/12 border border-primary/20 text-primary mt-0.5">
                      <GraduationCap className="h-4 w-4" />
                    </div>

                    <div className="flex-1 min-w-0 space-y-3">
                      <div className="rounded-xl border border-border bg-card px-4 py-3.5 shadow-2xs">
                        {msg.content ? (
                          <MarkdownRenderer
                            content={msg.content}
                            sources={msg.sources}
                            onCitationClick={setInspectedSource}
                          />
                        ) : (
                          <div className="flex items-center gap-2 text-xs text-muted-foreground py-1">
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                            Searching course documents &amp; synthesizing grounded answer...
                          </div>
                        )}

                        {msg.isStreaming && msg.content && (
                          <span className="inline-block w-1.5 h-4 bg-primary animate-pulse ml-1 align-middle rounded-xs" />
                        )}

                        {!msg.isStreaming && msg.content && (
                          <div className="mt-3 pt-2.5 border-t border-border flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleCopyMessage(msg)}
                                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors cursor-pointer"
                              >
                                {copiedMsgId === msg.id ? (
                                  <>
                                    <Check className="h-3 w-3 text-emerald-500" />
                                    Copied
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" />
                                    Copy
                                  </>
                                )}
                              </button>

                              {isLatestAssistant && (
                                <button
                                  type="button"
                                  disabled={streaming}
                                  onClick={handleRegenerateLatest}
                                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors cursor-pointer disabled:opacity-40"
                                >
                                  <RefreshCw className="h-3 w-3" />
                                  Regenerate
                                </button>
                              )}
                            </div>

                            {Array.isArray(msg.sources) && msg.sources.length > 0 && (
                              <span className="text-[11px] text-muted-foreground">
                                {msg.sources.length} source{msg.sources.length === 1 ? '' : 's'} cited
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Source Reference Cards */}
                      {!msg.isStreaming &&
                        Array.isArray(msg.sources) &&
                        msg.sources.length > 0 && (
                          <div className="space-y-1.5">
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5 px-0.5">
                              <BookOpen className="h-3 w-3" />
                              Referenced Sources
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {msg.sources.map((src, i) => (
                                <button
                                  key={`${src.documentId}-${src.pageNumber}-${i}`}
                                  type="button"
                                  onClick={() => setInspectedSource(src)}
                                  className="group rounded-lg border border-border bg-card p-2.5 text-left hover:border-primary/45 transition-colors cursor-pointer"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground truncate">
                                      <FileText className="h-3.5 w-3.5 text-primary shrink-0" />
                                      <span className="truncate">{src.documentTitle}</span>
                                    </span>
                                    <Badge variant="default" className="shrink-0">
                                      p. {src.pageNumber}
                                    </Badge>
                                  </div>
                                  {src.snippet && (
                                    <p className="mt-1 text-[11px] text-muted-foreground line-clamp-2 leading-snug">
                                      {src.snippet}
                                    </p>
                                  )}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Bottom Docked Prompt Composer */}
        <div className="px-3 sm:px-6 pb-3 sm:pb-4 pt-2 bg-gradient-to-t from-card/95 via-card/80 to-transparent">
          <div className="max-w-3xl mx-auto space-y-2">
            {chatError && (
              <div
                role="alert"
                className="rounded-lg border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-500 flex items-center justify-between gap-2"
              >
                <span>{chatError}</span>
                <button
                  type="button"
                  onClick={() => setChatError('')}
                  aria-label="Dismiss error"
                  className="p-0.5 rounded hover:bg-red-500/10 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="rounded-xl border border-border bg-card shadow-sm focus-within:border-primary transition-colors p-2.5"
            >
              <label htmlFor="chat-question-input" className="sr-only">
                Ask a question about your study documents
              </label>
              <textarea
                ref={textareaRef}
                id="chat-question-input"
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent?.isComposing) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder={
                  scopedDoc
                    ? `Ask about "${scopedDoc.title}"...`
                    : 'Ask a question across your study PDFs...'
                }
                className="w-full resize-none bg-transparent px-1.5 py-1 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none max-h-40"
              />

              <div className="mt-2 pt-2 border-t border-border/70 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Link
                    to="/documents"
                    title="Upload or manage study PDFs"
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
                  >
                    <Upload className="h-3 w-3" />
                    <span className="hidden sm:inline">Upload PDF</span>
                  </Link>
                  <span className="text-[11px] text-muted-foreground truncate">
                    Scope:{' '}
                    <strong className="font-medium text-foreground">
                      {scopedDoc ? scopedDoc.title : 'All Documents'}
                    </strong>
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="hidden md:inline text-[11px] text-muted-foreground">
                    Enter to send
                  </span>
                  {streaming ? (
                    <Button
                      type="button"
                      variant="destructive"
                      size="icon-sm"
                      onClick={() => abortRef.current?.abort()}
                      aria-label="Stop generating"
                      title="Stop generating"
                    >
                      <Square className="h-3.5 w-3.5 fill-current" />
                    </Button>
                  ) : (
                    <Button
                      type="submit"
                      size="icon-sm"
                      disabled={!input.trim()}
                      aria-label="Send message"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      </section>

      {/* Collapsible Document Context Panel (xl+ screens) */}
      {showContextPanel && (
        <aside className="hidden xl:flex xl:w-72 shrink-0 border-l border-border bg-card flex-col">
          <div className="h-13 px-4 border-b border-border flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Document Context
            </span>
            <Link to="/documents" className="text-xs font-medium text-primary hover:underline">
              Library
            </Link>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-5">
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Active Scope
              </p>
              {scopedDoc ? (
                <div className="rounded-lg border border-border bg-secondary/50 p-3 space-y-1.5">
                  <div className="flex items-start gap-2">
                    <FileText className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <p className="text-xs font-semibold leading-snug">{scopedDoc.title}</p>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {scopedDoc.page_count || 0} pages • {scopedDoc.chunk_count || 0} chunks
                  </p>
                  <button
                    type="button"
                    onClick={() => openOriginalDocument(scopedDoc.id)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer"
                  >
                    Open PDF <ExternalLink className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <div className="rounded-lg border border-border bg-secondary/40 p-3 text-xs text-muted-foreground">
                  Searching across all{' '}
                  <strong className="text-foreground">{readyDocs.length}</strong> ready PDFs in your library.
                </div>
              )}
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Citations in Thread ({conversationSources.length})
              </p>
              {conversationSources.length === 0 ? (
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Cited pages and semantic matches from this conversation will appear here.
                </p>
              ) : (
                <div className="space-y-2">
                  {conversationSources.map((src, i) => (
                    <button
                      key={`${src.documentId}-${src.pageNumber}-${i}`}
                      type="button"
                      onClick={() => setInspectedSource(src)}
                      className="w-full rounded-lg border border-border bg-secondary/40 p-2.5 text-left hover:border-primary/45 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium truncate">{src.documentTitle}</span>
                        <span className="text-[11px] font-semibold text-primary shrink-0">
                          p. {src.pageNumber}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-muted-foreground line-clamp-2">
                        {src.snippet}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </aside>
      )}

      {/* Source Excerpt Inspector Modal */}
      <ModalDialog
        open={Boolean(inspectedSource)}
        titleId={sourceTitleId}
        title={inspectedSource?.documentTitle}
        subtitle={
          inspectedSource
            ? `Page ${inspectedSource.pageNumber} • ${Math.round(
                (inspectedSource.similarity || 0) * 100
              )}% semantic match`
            : ''
        }
        maxWidthClass="w-[min(92vw,34rem)]"
        onClose={() => setInspectedSource(null)}
      >
        {inspectedSource && (
          <div>
            <div className="mt-4 rounded-xl border border-border bg-secondary/60 p-4 text-sm leading-relaxed whitespace-pre-wrap max-h-72 overflow-y-auto">
              {inspectedSource.snippet}
            </div>

            <div className="mt-4 flex justify-end gap-2">
              {inspectedSource.documentId && (
                <Button
                  size="sm"
                  onClick={() => openOriginalDocument(inspectedSource.documentId)}
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open PDF
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => setInspectedSource(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </ModalDialog>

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
