import crypto from 'node:crypto';
import { env, getConfigStatus } from '../config/env.js';
import { validatePdfFile } from '../utils/chunker.js';
import { extractAndChunkPdf } from '../services/pdfService.js';
import { embedTexts } from '../services/geminiService.js';
import {
  buildStoragePath,
  createSignedPdfUrl,
  deletePdfFromStorage,
  uploadPdfToStorage,
} from '../services/storageService.js';
import {
  createDocumentRecord,
  deleteDocumentRecord,
  getDocumentById,
  getDocumentChunks,
  insertDocumentChunks,
  listDocumentsByUser,
  markDocumentFailed,
  markDocumentReady,
} from '../repositories/documentRepository.js';
import { badRequest, configurationError } from '../utils/errors.js';

export async function listDocuments(req, res) {
  const documents = await listDocumentsByUser(req.user.id);
  res.json({ documents });
}

export async function getDocumentDetails(req, res) {
  const doc = await getDocumentById(req.params.id, req.user.id);
  const chunks = await getDocumentChunks(doc.id, req.user.id, 10);
  res.json({
    document: doc,
    previewChunks: chunks,
  });
}

export async function getDocumentSignedUrl(req, res) {
  const doc = await getDocumentById(req.params.id, req.user.id);
  const signedUrl = await createSignedPdfUrl(doc.storage_path, 300);
  res.json({ signedUrl, expiresInSeconds: 300 });
}

export async function uploadDocument(req, res) {
  if (!req.file) {
    throw badRequest('Please select a PDF file to upload.');
  }

  const userId = req.user.id;
  const { buffer, originalname, mimetype, size } = req.file;

  validatePdfFile({
    buffer,
    originalName: originalname,
    mimeType: mimetype,
    maxBytes: env.maxFileSizeBytes,
  });

  const configStatus = getConfigStatus();
  if (!configStatus.geminiConfigured) {
    throw configurationError(['GEMINI_API_KEY']);
  }

  const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const defaultTitle = originalname.replace(/\.pdf$/i, '').trim() || 'Untitled Document';
  const title = (rawTitle || defaultTitle).slice(0, 140);

  const documentId = crypto.randomUUID();
  const storagePath = buildStoragePath(userId, documentId, originalname);

  // 1. Upload raw PDF to private Supabase Storage bucket
  await uploadPdfToStorage({
    storagePath,
    buffer,
    mimeType: 'application/pdf',
  });

  // 2. Create metadata record in PostgreSQL
  await createDocumentRecord({
    id: documentId,
    userId,
    title,
    fileName: originalname,
    fileSize: size,
    mimeType: 'application/pdf',
    storagePath,
  });

  try {
    // 3. Extract text page-by-page & chunk with overlap
    const { pageCount, chunks } = await extractAndChunkPdf(buffer);

    // 4. Generate Gemini vector embeddings
    const embeddings = await embedTexts(
      chunks.map((c) => c.content),
      'RETRIEVAL_DOCUMENT'
    );

    // 5. Store chunks + embeddings in pgvector
    const chunkRows = chunks.map((chunk, idx) => ({
      document_id: documentId,
      user_id: userId,
      page_number: chunk.pageNumber,
      chunk_index: chunk.chunkIndex,
      content: chunk.content,
      token_estimate: chunk.tokenEstimate,
      embedding: embeddings[idx],
    }));

    await insertDocumentChunks(chunkRows);

    const readyDoc = await markDocumentReady({
      documentId,
      userId,
      pageCount,
      chunkCount: chunkRows.length,
    });

    res.status(201).json({
      document: readyDoc,
      message: `Processed ${pageCount} pages into ${chunkRows.length} searchable chunks.`,
    });
  } catch (err) {
    await markDocumentFailed({
      documentId,
      userId,
      errorMessage: err?.message || 'Document processing failed.',
    }).catch(() => {});
    throw err;
  }
}

export async function deleteDocument(req, res) {
  const userId = req.user.id;
  const doc = await getDocumentById(req.params.id, userId);

  // Remove private Storage file first (ignore already-missing storage object edge case gracefully only if needed, otherwise surface error)
  await deletePdfFromStorage(doc.storage_path);
  await deleteDocumentRecord(doc.id, userId);

  res.json({
    deleted: true,
    documentId: doc.id,
    message: `"${doc.title}" and all associated embeddings were deleted.`,
  });
}
