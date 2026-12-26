import { getSupabaseAdmin } from '../config/supabase.js';
import { notFound, serviceUnavailable } from '../utils/errors.js';

/**
 * Builds a clean single-line plain-text preview from Markdown summary content.
 */
export function buildSummaryPreview(content, maxLength = 180) {
  const plain = String(content || '')
    .replace(/^#{1,6}\s+([^\r\n]+)/gm, (_match, heading) => {
      const cleanHeading = heading.trim();
      return /[.!?:]$/.test(cleanHeading) ? cleanHeading : `${cleanHeading}:`;
    })
    .replace(/[*_`~>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (plain.length <= maxLength) return plain;
  return `${plain.slice(0, maxLength - 3).trim()}...`;
}

/**
 * Normalizes a database summary row into the API response shape.
 */
export function formatSummaryRecord(row, { includeContent = true } = {}) {
  const document = row.documents || null;
  const documentTitle =
    document?.title || row.document_title || 'Uploaded Study Materials';
  const base = {
    id: row.id,
    title: row.title,
    documentId: row.document_id ?? null,
    documentTitle,
    document,
    topic: row.topic || '',
    pagesReferenced: Array.isArray(row.pages_referenced)
      ? row.pages_referenced
      : [],
    preview: buildSummaryPreview(row.content),
    createdAt: row.created_at,
  };

  if (includeContent) {
    base.content = row.content;
    base.summary = row.content;
  }

  return base;
}

const SUMMARY_SELECT = `
  id,
  user_id,
  document_id,
  document_title,
  title,
  topic,
  pages_referenced,
  content,
  created_at,
  documents ( id, title, file_name )
`;

/**
 * Factory for summary repository (allows injecting a Supabase client in tests).
 */
export function createSummaryRepository(getClient = getSupabaseAdmin) {
  async function createSummaryRecord({
    userId,
    documentId = null,
    documentTitle = '',
    title,
    topic = '',
    pagesReferenced = [],
    content,
  }) {
    const supabase = getClient();
    const { data, error } = await supabase
      .from('summaries')
      .insert({
        user_id: userId,
        document_id: documentId || null,
        document_title: documentTitle || '',
        title,
        topic: topic || '',
        pages_referenced: Array.isArray(pagesReferenced) ? pagesReferenced : [],
        content,
      })
      .select(SUMMARY_SELECT)
      .single();

    if (error) {
      throw serviceUnavailable(`Failed to save generated summary: ${error.message}`);
    }
    return data;
  }

  async function listSummariesByUser(userId) {
    const supabase = getClient();
    const { data, error } = await supabase
      .from('summaries')
      .select(SUMMARY_SELECT)
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      throw serviceUnavailable(`Failed to list saved summaries: ${error.message}`);
    }
    return (data || []).map((row) =>
      formatSummaryRecord(row, { includeContent: false })
    );
  }

  async function getSummaryById(summaryId, userId) {
    const supabase = getClient();
    const { data, error } = await supabase
      .from('summaries')
      .select(SUMMARY_SELECT)
      .eq('id', summaryId)
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      throw serviceUnavailable(`Failed to load summary: ${error.message}`);
    }
    if (!data) {
      throw notFound('Summary not found.');
    }
    return data;
  }

  async function deleteSummaryRecord(summaryId, userId) {
    const supabase = getClient();
    const { error, count } = await supabase
      .from('summaries')
      .delete({ count: 'exact' })
      .eq('id', summaryId)
      .eq('user_id', userId);

    if (error) {
      throw serviceUnavailable(`Failed to delete summary: ${error.message}`);
    }
    if (count === 0) {
      throw notFound('Summary not found.');
    }
  }

  return {
    createSummaryRecord,
    listSummariesByUser,
    getSummaryById,
    deleteSummaryRecord,
  };
}

const defaultRepo = createSummaryRepository();

export const createSummaryRecord = defaultRepo.createSummaryRecord;
export const listSummariesByUser = defaultRepo.listSummariesByUser;
export const getSummaryById = defaultRepo.getSummaryById;
export const deleteSummaryRecord = defaultRepo.deleteSummaryRecord;
