import { env } from '../config/env.js';
import { embedTexts } from './geminiService.js';
import {
  getDocumentById,
  getDocumentChunks,
  searchSimilarChunks,
} from '../repositories/documentRepository.js';
import { badRequest } from '../utils/errors.js';

/**
 * Default minimum cosine similarity calibrated for gemini-embedding-001 (768 dims).
 * Empirical evaluation showed out-of-domain queries score <= 0.49, off-topic corpus
 * chunks <= 0.58, and same-domain unanswerable queries <= 0.61, while direct and
 * paraphrased grounded queries score >= 0.65.
 */
export const DEFAULT_SIMILARITY_THRESHOLD = 0.62;

/**
 * Keeps only chunks meeting the required cosine similarity threshold.
 */
export function filterRelevantChunks(
  chunks,
  similarityThreshold = env.ragSimilarityThreshold ?? DEFAULT_SIMILARITY_THRESHOLD
) {
  if (!Array.isArray(chunks) || chunks.length === 0) return [];
  return chunks.filter((chunk) => Number(chunk?.similarity ?? 0) >= similarityThreshold);
}

/**
 * Detects whether an assistant answer explicitly abstained without citing any excerpts.
 */
export function isPureAbstentionAnswer(answerText) {
  if (typeof answerText !== 'string' || !answerText.trim()) return false;
  const hasAbstentionPhrase =
    /your uploaded study materials do not contain enough (?:relevant )?information/i.test(
      answerText
    );
  const hasInlineCitation = /\[[^,\]]+,\s*p\.\s*\d+\]/i.test(answerText);
  return hasAbstentionPhrase && !hasInlineCitation;
}

/**
 * Formats retrieved pgvector chunks into deduplicated UI-ready source citations.
 */
export function buildSourcesFromChunks(chunks, minSimilarity = 0) {
  const qualified = filterRelevantChunks(chunks, minSimilarity);
  if (qualified.length === 0) return [];

  const byDocPage = new Map();
  for (const chunk of qualified) {
    const docId = chunk.document_id || chunk.documentId;
    const pageNumber = chunk.page_number ?? chunk.pageNumber ?? 1;
    const key = `${docId}:${pageNumber}`;
    const similarity = Number(chunk.similarity ?? 0);

    const existing = byDocPage.get(key);
    if (!existing || similarity > existing.similarity) {
      byDocPage.set(key, {
        documentId: docId,
        documentTitle: chunk.document_title || chunk.documentTitle || 'Study Document',
        fileName: chunk.file_name || chunk.fileName || '',
        pageNumber,
        similarity: Number(similarity.toFixed(3)),
        snippet:
          chunk.content.length > 280
            ? `${chunk.content.slice(0, 277).trim()}...`
            : chunk.content,
      });
    }
  }

  return Array.from(byDocPage.values()).sort((a, b) => b.similarity - a.similarity);
}

/**
 * Retrieves the most relevant chunks owned by the authenticated user.
 */
export async function retrieveRelevantChunks({
  userId,
  query,
  documentId = null,
  matchCount = 8,
  similarityThreshold = env.ragSimilarityThreshold ?? DEFAULT_SIMILARITY_THRESHOLD,
}) {
  let selectedDoc = null;
  if (documentId) {
    selectedDoc = await getDocumentById(documentId, userId);
    if (selectedDoc.status !== 'ready') {
      throw badRequest(
        `Document "${selectedDoc.title}" is currently ${selectedDoc.status} and cannot be queried yet.`
      );
    }
  }

  const [queryEmbedding] = await embedTexts([query], 'RETRIEVAL_QUERY');
  const rawChunks = await searchSimilarChunks({
    queryEmbedding,
    userId,
    documentId: selectedDoc ? selectedDoc.id : null,
    matchCount,
    similarityThreshold,
  });

  const chunks = filterRelevantChunks(rawChunks, similarityThreshold);

  return {
    selectedDocument: selectedDoc,
    chunks,
    sources: buildSourcesFromChunks(chunks, similarityThreshold),
  };
}

/**
 * Selects grounded excerpts for quiz or summary generation (by topic vector search
 * if a topic is given, or evenly sampled across the document's chunks).
 */
export async function getExcerptsForGeneration({
  userId,
  documentId,
  topic = '',
  maxChunks = 16,
}) {
  let doc = null;
  if (documentId) {
    doc = await getDocumentById(documentId, userId);
    if (doc.status !== 'ready') {
      throw badRequest(`Document "${doc.title}" is not ready yet (status: ${doc.status}).`);
    }
  }

  if (topic && topic.trim()) {
    const [topicEmbedding] = await embedTexts([topic.trim()], 'RETRIEVAL_QUERY');
    const matched = await searchSimilarChunks({
      queryEmbedding: topicEmbedding,
      userId,
      documentId: doc ? doc.id : null,
      matchCount: maxChunks,
      similarityThreshold: 0.12,
    });
    if (matched.length > 0) {
      return {
        document: doc,
        excerpts: matched,
      };
    }
  }

  if (!doc) {
    throw badRequest('Please select a ready PDF document or enter a topic matching your documents.');
  }

  const rawChunks = await getDocumentChunks(doc.id, userId, 60);
  if (rawChunks.length === 0) {
    throw badRequest(`No text chunks found for "${doc.title}".`);
  }

  // Sample evenly across the document so long PDFs cover beginning, middle, and end
  let selected = rawChunks;
  if (rawChunks.length > maxChunks) {
    const step = rawChunks.length / maxChunks;
    selected = [];
    for (let i = 0; i < maxChunks; i++) {
      selected.push(rawChunks[Math.floor(i * step)]);
    }
  }

  return {
    document: doc,
    excerpts: selected.map((c) => ({
      ...c,
      document_title: doc.title,
      file_name: doc.file_name,
    })),
  };
}

/**
 * Pure helper to score a student's quiz submission accurately.
 */
export function gradeQuizSubmission(questions, submittedAnswers) {
  if (!Array.isArray(questions) || questions.length === 0) {
    throw badRequest('Quiz has no questions to grade.');
  }

  const answersMap = new Map();
  if (Array.isArray(submittedAnswers)) {
    submittedAnswers.forEach((ans, idx) => {
      if (typeof ans === 'number' || ans === null) {
        answersMap.set(idx + 1, ans);
      } else if (ans && typeof ans === 'object') {
        const qId = Number(ans.questionId ?? idx + 1);
        answersMap.set(qId, ans.selectedIndex);
      }
    });
  } else if (submittedAnswers && typeof submittedAnswers === 'object') {
    for (const [k, v] of Object.entries(submittedAnswers)) {
      answersMap.set(Number(k), v);
    }
  }

  let score = 0;
  const results = questions.map((q, idx) => {
    const qId = Number(q.id ?? idx + 1);
    const rawSelected = answersMap.has(qId) ? answersMap.get(qId) : null;
    const selectedIndex =
      Number.isInteger(rawSelected) && rawSelected >= 0 && rawSelected <= 3
        ? rawSelected
        : null;
    const isCorrect = selectedIndex === q.correctIndex;
    if (isCorrect) score += 1;

    return {
      questionId: qId,
      question: q.question,
      options: q.options,
      selectedIndex,
      correctIndex: q.correctIndex,
      isCorrect,
      explanation: q.explanation,
      sourcePage: q.sourcePage,
    };
  });

  const totalQuestions = questions.length;
  const percentage = Number(((score / totalQuestions) * 100).toFixed(2));

  return {
    score,
    totalQuestions,
    percentage,
    results,
  };
}
