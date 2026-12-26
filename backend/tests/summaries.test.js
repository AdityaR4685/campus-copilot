import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import express from 'express';
import {
  createSummaryController,
  deriveSummaryTitle,
} from '../src/controllers/summaryController.js';
import { createAuthMiddleware } from '../src/middleware/auth.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import {
  buildSummaryPreview,
  createSummaryRepository,
  formatSummaryRecord,
} from '../src/repositories/summaryRepository.js';
import { createSummaryRouter } from '../src/routes/summaryRoutes.js';

function startTestServer(app) {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${address.port}`,
      });
    });
  });
}

function closeTestServer(server) {
  return new Promise((resolve) => {
    server.closeAllConnections?.();
    server.close(() => resolve());
  });
}

function createInMemorySupabaseClient(initialRows = [], docsById = new Map()) {
  const rows = [...initialRows];

  function applyFilters(list, filters) {
    return list.filter((row) =>
      filters.every(([col, val]) => row[col] === val)
    );
  }

  function attachDoc(row) {
    const doc = row.document_id ? docsById.get(row.document_id) || null : null;
    return { ...row, documents: doc };
  }

  return {
    rows,
    from(table) {
      assert.equal(table, 'summaries');

      const state = {
        op: null,
        insertPayload: null,
        filters: [],
        orderCol: null,
        orderAsc: true,
        deleteCountMode: null,
      };

      const builder = {
        insert(payload) {
          state.op = 'insert';
          state.insertPayload = payload;
          return builder;
        },
        select() {
          if (!state.op) state.op = 'select';
          return builder;
        },
        delete(opts = {}) {
          state.op = 'delete';
          state.deleteCountMode = opts.count || null;
          return builder;
        },
        eq(col, val) {
          state.filters.push([col, val]);
          return builder;
        },
        order(col, { ascending = true } = {}) {
          state.orderCol = col;
          state.orderAsc = ascending;
          return builder;
        },
        async single() {
          if (state.op === 'insert') {
            const newRow = {
              id: crypto.randomUUID(),
              created_at: new Date().toISOString(),
              ...state.insertPayload,
            };
            rows.push(newRow);
            return { data: attachDoc(newRow), error: null };
          }
          const matched = applyFilters(rows, state.filters);
          if (matched.length !== 1) {
            return { data: null, error: { message: 'Row not found' } };
          }
          return { data: attachDoc(matched[0]), error: null };
        },
        async maybeSingle() {
          const matched = applyFilters(rows, state.filters);
          return {
            data: matched[0] ? attachDoc(matched[0]) : null,
            error: null,
          };
        },
        then(resolve, reject) {
          try {
            if (state.op === 'delete') {
              const before = rows.length;
              const remaining = rows.filter(
                (row) => !state.filters.every(([col, val]) => row[col] === val)
              );
              const deletedCount = before - remaining.length;
              rows.length = 0;
              rows.push(...remaining);
              return resolve({
                error: null,
                count: state.deleteCountMode ? deletedCount : null,
              });
            }

            let matched = applyFilters(rows, state.filters).map(attachDoc);
            if (state.orderCol) {
              matched.sort((a, b) => {
                const cmp = String(a[state.orderCol]).localeCompare(
                  String(b[state.orderCol])
                );
                return state.orderAsc ? cmp : -cmp;
              });
            }
            return resolve({ data: matched, error: null });
          } catch (err) {
            return reject(err);
          }
        },
      };

      return builder;
    },
  };
}

test('buildSummaryPreview and deriveSummaryTitle format Markdown previews and titles cleanly', () => {
  const md =
    '## Overview\nThis lecture explains **virtual memory** and page tables [p. 2].\n\n## Core Concepts\nTLB caching reduces lookup latency.';
  const preview = buildSummaryPreview(md, 95);
  assert.equal(
    preview.startsWith('Overview: This lecture explains virtual memory'),
    true
  );
  assert.equal(preview.endsWith('...'), true);
  assert.ok(preview.length <= 95);

  assert.equal(
    deriveSummaryTitle({
      documentTitle: 'Operating Systems',
      topic: 'Virtual Memory',
    }),
    'Virtual Memory — Operating Systems'
  );
  assert.equal(
    deriveSummaryTitle({ documentTitle: 'Operating Systems', topic: '' }),
    'Operating Systems Summary'
  );
  assert.equal(
    deriveSummaryTitle({
      documentTitle: 'Uploaded Study Materials',
      topic: 'Gradient Descent',
    }),
    'Gradient Descent Summary'
  );
});

test('formatSummaryRecord respects includeContent and prefers joined document title', () => {
  const row = {
    id: '00000000-0000-4000-8000-000000000101',
    user_id: 'user-a',
    document_id: '00000000-0000-4000-8000-000000000201',
    document_title: 'Old Title',
    title: 'OS Summary',
    topic: 'Paging',
    pages_referenced: [1, 3],
    content: '## Overview\nPaging maps virtual addresses.',
    created_at: '2026-12-26T00:00:00.000Z',
    documents: {
      id: '00000000-0000-4000-8000-000000000201',
      title: 'Operating Systems',
      file_name: 'os.pdf',
    },
  };

  const listShape = formatSummaryRecord(row, { includeContent: false });
  assert.equal(listShape.documentTitle, 'Operating Systems');
  assert.equal(listShape.content, undefined);
  assert.equal(listShape.summary, undefined);
  assert.match(listShape.preview, /^Overview: Paging maps/);

  const detailShape = formatSummaryRecord(row, { includeContent: true });
  assert.equal(detailShape.content, row.content);
  assert.equal(detailShape.summary, row.content);
  assert.deepEqual(detailShape.pagesReferenced, [1, 3]);
});

test('summaryRepository enforces user_id ownership on create, list, get, and delete', async () => {
  const docId = '00000000-0000-4000-8000-000000000201';
  const docs = new Map([
    [docId, { id: docId, title: 'Algorithms Notes', file_name: 'algo.pdf' }],
  ]);
  const client = createInMemorySupabaseClient([], docs);
  const repo = createSummaryRepository(() => client);

  const createdA = await repo.createSummaryRecord({
    userId: 'user-a',
    documentId: docId,
    documentTitle: 'Algorithms Notes',
    title: 'Algorithms Notes Summary',
    topic: '',
    pagesReferenced: [1, 2],
    content: '## Overview\nDynamic programming breaks problems into subproblems.',
  });

  await repo.createSummaryRecord({
    userId: 'user-b',
    documentId: null,
    documentTitle: 'Uploaded Study Materials',
    title: 'Graphs Summary',
    topic: 'Graphs',
    pagesReferenced: [4],
    content: '## Overview\nBFS uses a queue.',
  });

  const listA = await repo.listSummariesByUser('user-a');
  assert.equal(listA.length, 1);
  assert.equal(listA[0].id, createdA.id);
  assert.equal(listA[0].documentTitle, 'Algorithms Notes');

  // Cross-user get must fail with 404 NotFound
  await assert.rejects(
    () => repo.getSummaryById(createdA.id, 'user-b'),
    (err) => err.statusCode === 404
  );

  // Cross-user delete must fail with 404 and keep record intact
  await assert.rejects(
    () => repo.deleteSummaryRecord(createdA.id, 'user-b'),
    (err) => err.statusCode === 404
  );
  assert.equal(client.rows.length, 2);

  // Owner get & delete succeed
  const fetchedA = await repo.getSummaryById(createdA.id, 'user-a');
  assert.equal(fetchedA.id, createdA.id);
  await repo.deleteSummaryRecord(createdA.id, 'user-a');
  assert.equal(client.rows.length, 1);
});

test('summaries REST endpoints persist generated summaries, enforce auth & ownership, and support list/get/delete', async () => {
  const docIdA = '11111111-1111-4111-8111-111111111111';
  const docs = new Map([
    [docIdA, { id: docIdA, title: 'Compiler Design', file_name: 'compilers.pdf' }],
  ]);
  const client = createInMemorySupabaseClient([], docs);
  const repo = createSummaryRepository(() => client);

  let geminiCalls = 0;
  const controller = createSummaryController({
    ...repo,
    listByUser: repo.listSummariesByUser,
    getById: repo.getSummaryById,
    createRecord: repo.createSummaryRecord,
    deleteRecord: repo.deleteSummaryRecord,
    getExcerpts: async ({ userId, documentId, topic }) => {
      assert.equal(userId, 'user-a');
      if (documentId === docIdA) {
        return {
          document: { id: docIdA, title: 'Compiler Design', file_name: 'compilers.pdf' },
          excerpts: [
            {
              document_id: docIdA,
              document_title: 'Compiler Design',
              page_number: 3,
              content: 'SSA ensures every variable is assigned once.',
            },
            {
              document_id: docIdA,
              document_title: 'Compiler Design',
              page_number: 5,
              content: 'Phi functions merge control-flow edges.',
            },
          ],
        };
      }
      return {
        document: null,
        excerpts: [
          {
            document_id: docIdA,
            document_title: 'Compiler Design',
            page_number: 7,
            content: `Topic match for ${topic}`,
          },
        ],
      };
    },
    generateWithGemini: async ({ documentTitle, topic }) => {
      geminiCalls += 1;
      return `## Overview\nGrounded summary for ${documentTitle}${topic ? ` (${topic})` : ''} [p. 3].`;
    },
  });

  const authMiddleware = createAuthMiddleware(async (token) => {
    if (token === 'token-a') return { id: 'user-a', email: 'a@uni.edu' };
    if (token === 'token-b') return { id: 'user-b', email: 'b@uni.edu' };
    return null;
  });

  const app = express();
  app.use(express.json());
  app.use(
    '/api/summaries',
    createSummaryRouter({ authMiddleware, controller })
  );
  app.use(errorHandler);

  const { server, baseUrl } = await startTestServer(app);

  try {
    // 1. Unauthenticated access rejected
    const unauthRes = await fetch(`${baseUrl}/api/summaries`);
    assert.equal(unauthRes.status, 401);

    // 2. Validation: missing documentId and topic -> 400
    const badGenRes = await fetch(`${baseUrl}/api/summaries/generate`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ documentId: null, topic: '   ' }),
    });
    assert.equal(badGenRes.status, 400);

    // 3. Validation: invalid UUID documentId -> 400
    const badDocRes = await fetch(`${baseUrl}/api/summaries/generate`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ documentId: 'not-a-uuid', topic: 'SSA' }),
    });
    assert.equal(badDocRes.status, 400);

    // 4. Generate & persist summary for documentId + topic
    const genRes = await fetch(`${baseUrl}/api/summaries/generate`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ documentId: docIdA, topic: 'SSA Form' }),
    });
    assert.equal(genRes.status, 201);
    const created = await genRes.json();
    assert.equal(geminiCalls, 1);
    assert.ok(created.id);
    assert.equal(created.title, 'SSA Form — Compiler Design');
    assert.equal(created.documentId, docIdA);
    assert.equal(created.documentTitle, 'Compiler Design');
    assert.deepEqual(created.pagesReferenced, [3, 5]);
    assert.match(created.summary, /Grounded summary for Compiler Design \(SSA Form\)/);
    assert.equal(created.content, created.summary);

    // 5. Generate & persist summary across all documents (nullable document_id)
    const genAllRes = await fetch(`${baseUrl}/api/summaries/generate`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ documentId: null, topic: 'Register Allocation' }),
    });
    assert.equal(genAllRes.status, 201);
    const createdNullableDoc = await genAllRes.json();
    assert.equal(createdNullableDoc.documentId, null);

    // 6. List summaries for user-a vs user-b (user isolation)
    const listARes = await fetch(`${baseUrl}/api/summaries`, {
      headers: { Authorization: 'Bearer token-a' },
    });
    assert.equal(listARes.status, 200);
    const listA = await listARes.json();
    assert.equal(listA.summaries.length, 2);
    assert.equal(listA.summaries[0].content, undefined);
    assert.ok(listA.summaries[0].preview);

    const listBRes = await fetch(`${baseUrl}/api/summaries`, {
      headers: { Authorization: 'Bearer token-b' },
    });
    assert.equal(listBRes.status, 200);
    const listB = await listBRes.json();
    assert.equal(listB.summaries.length, 0);

    // 7. Invalid UUID param on GET / DELETE -> 400
    const badIdRes = await fetch(`${baseUrl}/api/summaries/invalid-id`, {
      headers: { Authorization: 'Bearer token-a' },
    });
    assert.equal(badIdRes.status, 400);

    // 8. Cross-user GET /:id -> 404
    const crossGetRes = await fetch(
      `${baseUrl}/api/summaries/${created.id}`,
      { headers: { Authorization: 'Bearer token-b' } }
    );
    assert.equal(crossGetRes.status, 404);

    // 9. Owner GET /:id -> 200 with full summary content
    const ownerGetRes = await fetch(
      `${baseUrl}/api/summaries/${created.id}`,
      { headers: { Authorization: 'Bearer token-a' } }
    );
    assert.equal(ownerGetRes.status, 200);
    const ownerGet = await ownerGetRes.json();
    assert.equal(ownerGet.summary.id, created.id);
    assert.equal(ownerGet.summary.content, created.content);

    // 10. Cross-user DELETE /:id -> 404, record remains
    const crossDelRes = await fetch(
      `${baseUrl}/api/summaries/${created.id}`,
      {
        method: 'DELETE',
        headers: { Authorization: 'Bearer token-b' },
      }
    );
    assert.equal(crossDelRes.status, 404);

    // 11. Owner DELETE /:id -> 200, then GET -> 404
    const ownerDelRes = await fetch(
      `${baseUrl}/api/summaries/${created.id}`,
      {
        method: 'DELETE',
        headers: { Authorization: 'Bearer token-a' },
      }
    );
    assert.equal(ownerDelRes.status, 200);
    const delJson = await ownerDelRes.json();
    assert.equal(delJson.deleted, true);
    assert.equal(delJson.summaryId, created.id);

    const afterDelGetRes = await fetch(
      `${baseUrl}/api/summaries/${created.id}`,
      { headers: { Authorization: 'Bearer token-a' } }
    );
    assert.equal(afterDelGetRes.status, 404);
  } finally {
    await closeTestServer(server);
  }
});
