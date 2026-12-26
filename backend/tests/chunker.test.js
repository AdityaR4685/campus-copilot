import test from 'node:test';
import assert from 'node:assert/strict';
import { chunkPages, validatePdfFile } from '../src/utils/chunker.js';
import { extractAndChunkPdf } from '../src/services/pdfService.js';

/**
 * Generates a minimal, spec-compliant PDF buffer with real text operators
 * so pdf-parse v2 can be exercised end-to-end without external fixture files.
 */
function buildMinimalPdfBuffer(pagesText) {
  const objects = [];
  const pageIds = [];
  const contentIds = [];

  // 1: Catalog, 2: Pages
  let nextId = 3;
  const fontId = nextId++;

  for (let i = 0; i < pagesText.length; i++) {
    pageIds.push(nextId++);
    contentIds.push(nextId++);
  }

  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;
  objects[fontId] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';

  for (let i = 0; i < pagesText.length; i++) {
    const safeText = pagesText[i].replace(/[()\\]/g, '\\$&');
    const stream = `BT /F1 12 Tf 72 720 Td (${safeText}) Tj ET`;
    objects[pageIds[i]] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentIds[i]} 0 R >>`;
    objects[contentIds[i]] =
      `<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream`;
  }

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = Buffer.byteLength(pdf, 'utf8');
    pdf += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length}\n`;
  pdf += '0000000000 65535 f \n';
  for (let id = 1; id < objects.length; id++) {
    pdf += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}

test('validatePdfFile accepts valid PDF buffer and rejects invalid inputs', () => {
  const validBuf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF');
  assert.doesNotThrow(() =>
    validatePdfFile({
      buffer: validBuf,
      originalName: 'lecture-1.pdf',
      mimeType: 'application/pdf',
      maxBytes: 1024 * 1024,
    })
  );

  assert.throws(
    () =>
      validatePdfFile({
        buffer: Buffer.alloc(0),
        originalName: 'empty.pdf',
        mimeType: 'application/pdf',
        maxBytes: 1024,
      }),
    /empty/i
  );

  assert.throws(
    () =>
      validatePdfFile({
        buffer: validBuf,
        originalName: 'notes.txt',
        mimeType: 'text/plain',
        maxBytes: 1024 * 1024,
      }),
    /\.pdf/i
  );

  assert.throws(
    () =>
      validatePdfFile({
        buffer: Buffer.from('NOT A REAL PDF'),
        originalName: 'fake.pdf',
        mimeType: 'application/pdf',
        maxBytes: 1024 * 1024,
      }),
    /signature/i
  );

  assert.throws(
    () =>
      validatePdfFile({
        buffer: Buffer.alloc(2048, 65),
        originalName: 'huge.pdf',
        mimeType: 'application/pdf',
        maxBytes: 1024,
      }),
    /maximum allowed size/i
  );
});

test('chunkPages preserves page numbers and creates overlapping chunks for long text', () => {
  const longParagraph = Array.from({ length: 45 }, (_, i) =>
    `Sentence ${i + 1} explains dynamic programming and memoization concepts.`
  ).join(' ');

  const chunks = chunkPages(
    [
      { pageNumber: 1, text: 'Short intro on page one.' },
      { pageNumber: 2, text: '   \n\n  ' },
      { pageNumber: 3, text: longParagraph },
    ],
    { chunkSize: 500, overlap: 100, minChunkSize: 150 }
  );

  assert.equal(chunks[0].pageNumber, 1);
  assert.equal(chunks[0].chunkIndex, 0);
  assert.match(chunks[0].content, /Short intro/);

  const page3Chunks = chunks.filter((c) => c.pageNumber === 3);
  assert.ok(page3Chunks.length >= 3, 'Expected page 3 to split into multiple chunks');
  assert.equal(chunks.filter((c) => c.pageNumber === 2).length, 0);
});

test('extractAndChunkPdf extracts text per page from a real PDF buffer', async () => {
  const pdfBuffer = buildMinimalPdfBuffer([
    'Campus Copilot Page One Binary Search Trees',
    'Campus Copilot Page Two Graph Traversal BFS DFS',
  ]);

  const result = await extractAndChunkPdf(pdfBuffer);
  assert.equal(result.pageCount, 2);
  assert.equal(result.chunks.length, 2);
  assert.equal(result.chunks[0].pageNumber, 1);
  assert.match(result.chunks[0].content, /Binary Search Trees/);
  assert.equal(result.chunks[1].pageNumber, 2);
  assert.match(result.chunks[1].content, /Graph Traversal/);
});
