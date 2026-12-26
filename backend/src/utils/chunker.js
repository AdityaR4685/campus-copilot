import { badRequest } from './errors.js';

const PDF_MAGIC_HEADER = Buffer.from('%PDF-');
const ALLOWED_MIME_TYPES = new Set(['application/pdf', 'application/x-pdf']);

/**
 * Validates that an uploaded file is a genuine, non-empty PDF within size bounds.
 */
export function validatePdfFile({ buffer, originalName, mimeType, maxBytes }) {
  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw badRequest('Uploaded PDF file is empty.');
  }

  if (maxBytes && buffer.length > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    throw badRequest(`File exceeds the maximum allowed size of ${maxMb} MB.`);
  }

  const normalizedName = (originalName || '').trim().toLowerCase();
  if (!normalizedName.endsWith('.pdf')) {
    throw badRequest('Only .pdf files are supported.');
  }

  if (mimeType && !ALLOWED_MIME_TYPES.has(mimeType.toLowerCase())) {
    throw badRequest('Invalid file MIME type. Expected application/pdf.');
  }

  const headerSlice = buffer.subarray(0, 1024);
  if (!headerSlice.includes(PDF_MAGIC_HEADER)) {
    throw badRequest('Invalid PDF file signature. Please upload a valid PDF document.');
  }
}

/**
 * Normalizes extracted PDF page text while keeping paragraph boundaries intact.
 */
export function normalizePageText(text) {
  if (!text || typeof text !== 'string') return '';
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/**
 * Finds a natural split index near targetEnd (paragraph -> sentence -> whitespace).
 */
function findNaturalBreak(text, start, targetEnd, minLength) {
  if (targetEnd >= text.length) return text.length;

  const minSplit = start + Math.max(1, Math.floor(minLength));
  const windowText = text.slice(start, targetEnd);

  // 1. Prefer paragraph break in the second half of the window
  const paraIdx = windowText.lastIndexOf('\n\n');
  if (paraIdx !== -1 && start + paraIdx >= minSplit) {
    return start + paraIdx + 2;
  }

  // 2. Prefer sentence boundary
  const sentenceMatch = [...windowText.matchAll(/[.!?]\s+/g)].pop();
  if (sentenceMatch && start + sentenceMatch.index >= minSplit) {
    return start + sentenceMatch.index + sentenceMatch[0].length;
  }

  // 3. Fallback to line break or word boundary
  const lineIdx = windowText.lastIndexOf('\n');
  if (lineIdx !== -1 && start + lineIdx >= minSplit) {
    return start + lineIdx + 1;
  }

  const spaceIdx = windowText.lastIndexOf(' ');
  if (spaceIdx !== -1 && start + spaceIdx >= minSplit) {
    return start + spaceIdx + 1;
  }

  return targetEnd;
}

/**
 * Splits page-indexed PDF text into overlapping chunks while preserving exact page numbers.
 *
 * @param {Array<{ pageNumber: number, text: string }>} pages
 * @param {{ chunkSize?: number, overlap?: number, minChunkSize?: number }} [options]
 * @returns {Array<{ pageNumber: number, chunkIndex: number, content: string, tokenEstimate: number }>}
 */
export function chunkPages(pages, options = {}) {
  const chunkSize = options.chunkSize ?? 900;
  const overlap = options.overlap ?? 180;
  const minChunkSize = options.minChunkSize ?? 250;

  if (!Array.isArray(pages) || pages.length === 0) {
    return [];
  }

  const chunks = [];
  let globalChunkIndex = 0;

  for (const page of pages) {
    const cleanText = normalizePageText(page.text);
    if (!cleanText) continue;

    if (cleanText.length <= chunkSize) {
      chunks.push({
        pageNumber: page.pageNumber,
        chunkIndex: globalChunkIndex++,
        content: cleanText,
        tokenEstimate: Math.ceil(cleanText.length / 4),
      });
      continue;
    }

    let cursor = 0;
    while (cursor < cleanText.length) {
      const targetEnd = Math.min(cursor + chunkSize, cleanText.length);
      const splitEnd = findNaturalBreak(cleanText, cursor, targetEnd, minChunkSize);
      const slice = cleanText.slice(cursor, splitEnd).trim();

      if (slice.length > 0) {
        chunks.push({
          pageNumber: page.pageNumber,
          chunkIndex: globalChunkIndex++,
          content: slice,
          tokenEstimate: Math.ceil(slice.length / 4),
        });
      }

      if (splitEnd >= cleanText.length) break;

      const nextCursor = Math.max(cursor + 1, splitEnd - overlap);
      cursor = nextCursor;
    }
  }

  return chunks;
}
