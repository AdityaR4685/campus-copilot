import {
  createConversationRecord,
  createMessageRecord,
  deleteConversationRecord,
  getConversationById,
  getConversationMessages,
  listConversationsByUser,
  touchConversation,
  updateConversationRecord,
} from '../repositories/conversationRepository.js';
import { getDocumentById } from '../repositories/documentRepository.js';
import { streamRagAnswer } from '../services/geminiService.js';
import {
  isPureAbstentionAnswer,
  retrieveRelevantChunks,
} from '../services/ragService.js';
import { badRequest } from '../utils/errors.js';

function deriveConversationTitle(question) {
  const cleaned = question.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= 52) return cleaned;
  return `${cleaned.slice(0, 49).trim()}...`;
}

export async function listConversations(req, res) {
  const conversations = await listConversationsByUser(req.user.id);
  res.json({ conversations });
}

export async function createConversation(req, res) {
  const { title, documentId } = req.body || {};
  if (documentId) {
    await getDocumentById(documentId, req.user.id);
  }
  const conversation = await createConversationRecord({
    userId: req.user.id,
    title: typeof title === 'string' && title.trim() ? title.trim() : 'New Study Chat',
    documentId: documentId || null,
  });
  res.status(201).json({ conversation });
}

export async function getConversation(req, res) {
  const conversation = await getConversationById(req.params.id, req.user.id);
  const messages = await getConversationMessages(conversation.id, req.user.id);
  res.json({ conversation, messages });
}

export async function updateConversation(req, res) {
  const { title, documentId } = req.body || {};
  if (documentId) {
    await getDocumentById(documentId, req.user.id);
  }
  const conversation = await updateConversationRecord({
    conversationId: req.params.id,
    userId: req.user.id,
    title,
    documentId,
  });
  res.json({ conversation });
}

export async function deleteConversation(req, res) {
  await deleteConversationRecord(req.params.id, req.user.id);
  res.json({ deleted: true, conversationId: req.params.id });
}

async function prepareRagTurn(req) {
  const userId = req.user.id;
  const { conversationId, message, documentId } = req.body || {};

  const question = typeof message === 'string' ? message.trim() : '';
  if (!question) {
    throw badRequest('Please enter a question to ask Campus Copilot.');
  }
  if (question.length > 4000) {
    throw badRequest('Question exceeds the maximum length of 4000 characters.');
  }

  let conversation;
  if (conversationId) {
    conversation = await getConversationById(conversationId, userId);
  } else {
    if (documentId) {
      await getDocumentById(documentId, userId);
    }
    conversation = await createConversationRecord({
      userId,
      title: deriveConversationTitle(question),
      documentId: documentId || null,
    });
  }

  const effectiveDocumentId =
    documentId !== undefined ? documentId || null : conversation.document_id;

  const priorMessages = await getConversationMessages(conversation.id, userId);

  // If this is the first user message in a default-titled conversation, set a smart title
  if (priorMessages.length === 0 && conversation.title === 'New Study Chat') {
    conversation = await updateConversationRecord({
      conversationId: conversation.id,
      userId,
      title: deriveConversationTitle(question),
      documentId: effectiveDocumentId,
    });
  } else if (documentId !== undefined && documentId !== conversation.document_id) {
    conversation = await updateConversationRecord({
      conversationId: conversation.id,
      userId,
      documentId: effectiveDocumentId,
    });
  }

  // Retrieve relevant chunks BEFORE persisting? Or save user message then retrieve:
  // Either way, validate Gemini/Supabase config via retrieveRelevantChunks before SSE headers if possible!
  const { selectedDocument, chunks, sources } = await retrieveRelevantChunks({
    userId,
    query: question,
    documentId: effectiveDocumentId,
    matchCount: 8,
  });

  const userMessage = await createMessageRecord({
    conversationId: conversation.id,
    userId,
    role: 'user',
    content: question,
    sources: [],
  });

  return {
    userId,
    conversation,
    question,
    priorMessages,
    userMessage,
    selectedDocument,
    chunks,
    sources,
  };
}

export async function sendChatMessage(req, res) {
  const {
    userId,
    conversation,
    question,
    priorMessages,
    userMessage,
    selectedDocument,
    chunks,
    sources,
  } = await prepareRagTurn(req);

  const answerText = await streamRagAnswer({
    question,
    history: priorMessages,
    chunks,
    selectedDocumentTitle: selectedDocument?.title || null,
  });

  const finalSources = isPureAbstentionAnswer(answerText) ? [] : sources;

  const assistantMessage = await createMessageRecord({
    conversationId: conversation.id,
    userId,
    role: 'assistant',
    content: answerText,
    sources: finalSources,
  });

  await touchConversation(conversation.id, userId);

  res.json({
    conversation,
    userMessage,
    assistantMessage,
  });
}

export async function streamChatMessage(req, res) {
  const {
    userId,
    conversation,
    question,
    priorMessages,
    userMessage,
    selectedDocument,
    chunks,
    sources,
  } = await prepareRagTurn(req);

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (eventName, payload) => {
    res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  sendEvent('meta', {
    conversation,
    userMessage,
    sources,
  });

  try {
    const answerText = await streamRagAnswer({
      question,
      history: priorMessages,
      chunks,
      selectedDocumentTitle: selectedDocument?.title || null,
      onChunk: (delta) => {
        sendEvent('token', { delta });
      },
    });

    const finalSources = isPureAbstentionAnswer(answerText) ? [] : sources;

    const assistantMessage = await createMessageRecord({
      conversationId: conversation.id,
      userId,
      role: 'assistant',
      content: answerText,
      sources: finalSources,
    });

    await touchConversation(conversation.id, userId);

    sendEvent('done', {
      conversation,
      assistantMessage,
      sources: finalSources,
    });
  } catch (err) {
    sendEvent('error', {
      code: err?.code || 'STREAM_ERROR',
      message: err?.message || 'Failed to stream response.',
    });
  } finally {
    res.end();
  }
}
