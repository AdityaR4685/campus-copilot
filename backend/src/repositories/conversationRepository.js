import { getSupabaseAdmin } from '../config/supabase.js';
import { notFound, serviceUnavailable } from '../utils/errors.js';

export async function listConversationsByUser(userId) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('conversations')
    .select(
      `
      id,
      title,
      document_id,
      created_at,
      updated_at,
      documents ( id, title, file_name ),
      messages ( id, role, content, created_at )
    `
    )
    .eq('user_id', userId)
    .order('updated_at', { ascending: false });

  if (error) {
    throw serviceUnavailable(`Failed to load conversations: ${error.message}`);
  }

  return (data || []).map((conv) => {
    const msgs = Array.isArray(conv.messages) ? conv.messages : [];
    const sorted = [...msgs].sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );
    const lastMessage = sorted[sorted.length - 1] || null;
    return {
      id: conv.id,
      title: conv.title,
      documentId: conv.document_id,
      document: conv.documents || null,
      messageCount: msgs.length,
      lastMessagePreview: lastMessage ? lastMessage.content.slice(0, 120) : '',
      createdAt: conv.created_at,
      updatedAt: conv.updated_at,
    };
  });
}

export async function createConversationRecord({ userId, title = 'New Study Chat', documentId = null }) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('conversations')
    .insert({
      user_id: userId,
      title: title.trim() || 'New Study Chat',
      document_id: documentId || null,
    })
    .select('id, user_id, title, document_id, created_at, updated_at')
    .single();

  if (error) {
    throw serviceUnavailable(`Failed to create conversation: ${error.message}`);
  }
  return data;
}

export async function getConversationById(conversationId, userId) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('conversations')
    .select('id, user_id, title, document_id, created_at, updated_at')
    .eq('id', conversationId)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw serviceUnavailable(`Failed to load conversation: ${error.message}`);
  }
  if (!data) {
    throw notFound('Conversation not found.');
  }
  return data;
}

export async function updateConversationRecord({ conversationId, userId, title, documentId }) {
  const supabase = getSupabaseAdmin();
  const updates = {};
  if (typeof title === 'string' && title.trim()) {
    updates.title = title.trim().slice(0, 140);
  }
  if (documentId !== undefined) {
    updates.document_id = documentId || null;
  }

  const { data, error } = await supabase
    .from('conversations')
    .update(updates)
    .eq('id', conversationId)
    .eq('user_id', userId)
    .select('id, user_id, title, document_id, created_at, updated_at')
    .maybeSingle();

  if (error) {
    throw serviceUnavailable(`Failed to update conversation: ${error.message}`);
  }
  if (!data) {
    throw notFound('Conversation not found.');
  }
  return data;
}

export async function touchConversation(conversationId, userId) {
  const supabase = getSupabaseAdmin();
  await supabase
    .from('conversations')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', conversationId)
    .eq('user_id', userId);
}

export async function deleteConversationRecord(conversationId, userId) {
  const supabase = getSupabaseAdmin();
  const { error, count } = await supabase
    .from('conversations')
    .delete({ count: 'exact' })
    .eq('id', conversationId)
    .eq('user_id', userId);

  if (error) {
    throw serviceUnavailable(`Failed to delete conversation: ${error.message}`);
  }
  if (count === 0) {
    throw notFound('Conversation not found.');
  }
}

export async function getConversationMessages(conversationId, userId) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('messages')
    .select('id, conversation_id, role, content, sources, created_at')
    .eq('conversation_id', conversationId)
    .eq('user_id', userId)
    .order('created_at', { ascending: true });

  if (error) {
    throw serviceUnavailable(`Failed to load conversation messages: ${error.message}`);
  }
  return data || [];
}

export async function createMessageRecord({
  conversationId,
  userId,
  role,
  content,
  sources = [],
}) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('messages')
    .insert({
      conversation_id: conversationId,
      user_id: userId,
      role,
      content,
      sources,
    })
    .select('id, conversation_id, role, content, sources, created_at')
    .single();

  if (error) {
    throw serviceUnavailable(`Failed to save message: ${error.message}`);
  }
  return data;
}
