import { env } from '../config/env.js';
import { getSupabaseAdmin } from '../config/supabase.js';
import { notFound, serviceUnavailable } from '../utils/errors.js';

export async function createDocumentRecord({
  id,
  userId,
  title,
  fileName,
  fileSize,
  mimeType,
  storagePath,
}) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('documents')
    .insert({
      id,
      user_id: userId,
      title,
      file_name: fileName,
      file_size: fileSize,
      mime_type: mimeType,
      storage_path: storagePath,
      status: 'processing',
    })
    .select('*')
    .single();

  if (error) {
    throw serviceUnavailable(`Failed to create document record: ${error.message}`);
  }
  return data;
}

export async function insertDocumentChunks(rows) {
  if (!rows.length) return;
  const supabase = getSupabaseAdmin();
  const batchSize = 100;

  for (let i = 0; i < rows.length; i += batchSize) {
    const batch = rows.slice(i, i + batchSize);
    const { error } = await supabase.from('document_chunks').insert(batch);
    if (error) {
      throw serviceUnavailable(`Failed to save document embeddings: ${error.message}`);
    }
  }
}

export async function markDocumentReady({ documentId, userId, pageCount, chunkCount }) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('documents')
    .update({
      status: 'ready',
      page_count: pageCount,
      chunk_count: chunkCount,
      error_message: null,
    })
    .eq('id', documentId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error) {
    throw serviceUnavailable(`Failed to update document status: ${error.message}`);
  }
  return data;
}

export async function markDocumentFailed({ documentId, userId, errorMessage }) {
  const supabase = getSupabaseAdmin();
  await supabase
    .from('documents')
    .update({
      status: 'failed',
      error_message: String(errorMessage || 'Processing failed').slice(0, 500),
    })
    .eq('id', documentId)
    .eq('user_id', userId);
}

export async function listDocumentsByUser(userId) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('documents')
    .select(
      'id, user_id, title, file_name, file_size, mime_type, page_count, chunk_count, status, error_message, created_at, updated_at'
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    throw serviceUnavailable(`Failed to fetch documents: ${error.message}`);
  }
  return data || [];
}

export async function getDocumentById(documentId, userId) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('documents')
    .select('*')
    .eq('id', documentId)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw serviceUnavailable(`Failed to fetch document: ${error.message}`);
  }
  if (!data) {
    throw notFound('Document not found or you do not have access to it.');
  }
  return data;
}

export async function getDocumentChunks(documentId, userId, limit = 30) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('document_chunks')
    .select('id, document_id, page_number, chunk_index, content, token_estimate')
    .eq('document_id', documentId)
    .eq('user_id', userId)
    .order('chunk_index', { ascending: true })
    .limit(limit);

  if (error) {
    throw serviceUnavailable(`Failed to fetch document chunks: ${error.message}`);
  }
  return data || [];
}

export async function searchSimilarChunks({
  queryEmbedding,
  userId,
  documentId = null,
  matchCount = 8,
  similarityThreshold = env.ragSimilarityThreshold,
}) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.rpc('match_document_chunks', {
    query_embedding: queryEmbedding,
    match_count: matchCount,
    filter_user_id: userId,
    filter_document_id: documentId || null,
    similarity_threshold: similarityThreshold,
  });

  if (error) {
    throw serviceUnavailable(`Vector similarity search failed: ${error.message}`);
  }
  return data || [];
}

export async function deleteDocumentRecord(documentId, userId) {
  const supabase = getSupabaseAdmin();

  // Explicitly remove chunks first (also cascaded by FK) and then the document
  const { error: chunkErr } = await supabase
    .from('document_chunks')
    .delete()
    .eq('document_id', documentId)
    .eq('user_id', userId);

  if (chunkErr) {
    throw serviceUnavailable(`Failed to delete document chunks: ${chunkErr.message}`);
  }

  const { error: docErr } = await supabase
    .from('documents')
    .delete()
    .eq('id', documentId)
    .eq('user_id', userId);

  if (docErr) {
    throw serviceUnavailable(`Failed to delete document record: ${docErr.message}`);
  }
}
