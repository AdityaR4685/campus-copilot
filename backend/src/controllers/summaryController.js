import { isValidUuid } from '../middleware/validateUuid.js';
import {
  createSummaryRecord,
  deleteSummaryRecord,
  formatSummaryRecord,
  getSummaryById,
  listSummariesByUser,
} from '../repositories/summaryRepository.js';
import { generateSummaryFromExcerpts } from '../services/geminiService.js';
import { getExcerptsForGeneration } from '../services/ragService.js';
import { badRequest } from '../utils/errors.js';

/**
 * Derives a clear human-readable title for a persisted study summary.
 */
export function deriveSummaryTitle({ documentTitle, topic }) {
  const cleanTopic = String(topic || '').trim();
  const cleanDoc = String(documentTitle || '').trim();

  if (cleanTopic && cleanDoc && cleanDoc !== 'Uploaded Study Materials') {
    return `${cleanTopic} — ${cleanDoc}`.slice(0, 160);
  }
  if (cleanTopic) {
    return `${cleanTopic} Summary`.slice(0, 160);
  }
  if (cleanDoc) {
    return `${cleanDoc} Summary`.slice(0, 160);
  }
  return 'Study Summary';
}

function resolveSourceDocumentTitle(document, excerpts) {
  if (document?.title) return document.title;
  const uniqueTitles = [
    ...new Set((excerpts || []).map((e) => e.document_title).filter(Boolean)),
  ];
  if (uniqueTitles.length === 1) return uniqueTitles[0];
  if (uniqueTitles.length > 1) return 'All Study Materials';
  return 'Uploaded Study Materials';
}

/**
 * Factory creating summary route handlers (supports dependency injection for tests).
 */
export function createSummaryController(deps = {}) {
  const {
    listByUser = listSummariesByUser,
    getById = getSummaryById,
    createRecord = createSummaryRecord,
    deleteRecord = deleteSummaryRecord,
    getExcerpts = getExcerptsForGeneration,
    generateWithGemini = generateSummaryFromExcerpts,
  } = deps;

  async function listSummaries(req, res) {
    const summaries = await listByUser(req.user.id);
    res.json({ summaries });
  }

  async function generateSummary(req, res) {
    const { documentId, topic = '' } = req.body || {};
    const cleanTopic = String(topic || '').trim();
    const normalizedDocumentId =
      typeof documentId === 'string' && documentId.trim()
        ? documentId.trim()
        : null;

    if (normalizedDocumentId && !isValidUuid(normalizedDocumentId)) {
      throw badRequest('Invalid documentId identifier format.');
    }

    if (!normalizedDocumentId && !cleanTopic) {
      throw badRequest(
        'Please select a document or enter a topic from your study materials.'
      );
    }

    const { document, excerpts } = await getExcerpts({
      userId: req.user.id,
      documentId: normalizedDocumentId,
      topic: cleanTopic,
      maxChunks: 18,
    });

    const geminiDocTitle =
      document?.title ||
      excerpts[0]?.document_title ||
      'Uploaded Study Materials';

    const summaryText = await generateWithGemini({
      excerpts,
      documentTitle: geminiDocTitle,
      topic: cleanTopic,
    });

    const pagesReferenced = [
      ...new Set(excerpts.map((e) => e.page_number).filter(Boolean)),
    ].sort((a, b) => a - b);

    const sourceDocumentTitle = resolveSourceDocumentTitle(document, excerpts);
    const title = deriveSummaryTitle({
      documentTitle: sourceDocumentTitle,
      topic: cleanTopic,
    });

    const saved = await createRecord({
      userId: req.user.id,
      documentId: document?.id || null,
      documentTitle: sourceDocumentTitle,
      title,
      topic: cleanTopic,
      pagesReferenced,
      content: summaryText,
    });

    const formatted = formatSummaryRecord(saved, { includeContent: true });
    res.status(201).json(formatted);
  }

  async function getSummary(req, res) {
    const row = await getById(req.params.id, req.user.id);
    res.json({ summary: formatSummaryRecord(row, { includeContent: true }) });
  }

  async function deleteSummary(req, res) {
    await deleteRecord(req.params.id, req.user.id);
    res.json({ deleted: true, summaryId: req.params.id });
  }

  return {
    listSummaries,
    generateSummary,
    getSummary,
    deleteSummary,
  };
}

const defaultController = createSummaryController();

export const listSummaries = defaultController.listSummaries;
export const generateSummary = defaultController.generateSummary;
export const getSummary = defaultController.getSummary;
export const deleteSummary = defaultController.deleteSummary;
