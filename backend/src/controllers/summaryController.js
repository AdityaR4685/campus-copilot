import { generateSummaryFromExcerpts } from '../services/geminiService.js';
import { getExcerptsForGeneration } from '../services/ragService.js';
import { badRequest } from '../utils/errors.js';

export async function generateSummary(req, res) {
  const { documentId, topic = '' } = req.body || {};

  if (!documentId && !String(topic || '').trim()) {
    throw badRequest('Please select a document or enter a topic from your study materials.');
  }

  const { document, excerpts } = await getExcerptsForGeneration({
    userId: req.user.id,
    documentId: documentId || null,
    topic,
    maxChunks: 18,
  });

  const docTitle = document?.title || excerpts[0]?.document_title || 'Uploaded Study Materials';
  const summary = await generateSummaryFromExcerpts({
    excerpts,
    documentTitle: docTitle,
    topic: String(topic || '').trim(),
  });

  const pagesReferenced = [
    ...new Set(excerpts.map((e) => e.page_number).filter(Boolean)),
  ].sort((a, b) => a - b);

  res.json({
    documentId: document?.id || null,
    documentTitle: docTitle,
    topic: String(topic || '').trim(),
    pagesReferenced,
    summary,
  });
}
