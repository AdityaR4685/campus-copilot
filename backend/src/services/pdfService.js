import { PDFParse } from 'pdf-parse';
import { chunkPages } from '../utils/chunker.js';
import { badRequest } from '../utils/errors.js';

/**
 * Extracts text page-by-page from a PDF buffer and creates overlapping chunks
 * while preserving exact 1-based page numbers.
 *
 * @param {Buffer} buffer
 * @returns {Promise<{
 *   pageCount: number,
 *   pages: Array<{ pageNumber: number, text: string }>,
 *   chunks: Array<{ pageNumber: number, chunkIndex: number, content: string, tokenEstimate: number }>
 * }>}
 */
export async function extractAndChunkPdf(buffer) {
  const parser = new PDFParse({ data: buffer });

  try {
    const result = await parser.getText();
    const rawPages = Array.isArray(result?.pages) ? result.pages : [];
    const pageCount = Number(result?.total) || rawPages.length || 0;

    const pages = rawPages.map((p, idx) => ({
      pageNumber: Number(p.num) || idx + 1,
      text: typeof p.text === 'string' ? p.text : '',
    }));

    const chunks = chunkPages(pages, {
      chunkSize: 900,
      overlap: 180,
      minChunkSize: 250,
    });

    if (chunks.length === 0) {
      throw badRequest(
        'No extractable text was found in this PDF. Scanned image-only PDFs without an embedded text layer are not supported yet.'
      );
    }

    return {
      pageCount: pageCount || pages.length,
      pages,
      chunks,
    };
  } catch (err) {
    if (err?.statusCode === 400) throw err;
    throw badRequest(
      `Unable to parse PDF file: ${err?.message || 'The file may be corrupted or password-protected.'}`
    );
  } finally {
    await parser.destroy().catch(() => {});
  }
}
