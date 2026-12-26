import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import { createApp } from '../../src/app.js';
import { env } from '../../src/config/env.js';
import { getSupabaseAdmin } from '../../src/config/supabase.js';
import { embedTexts } from '../../src/services/geminiService.js';
import { DEFAULT_SIMILARITY_THRESHOLD } from '../../src/services/ragService.js';

const FRONTEND_ENV_PATH = path.resolve(process.cwd(), '../frontend/.env');

function buildPdfBuffer(pagesText) {
  const objects = [];
  const pageObjIds = [];
  for (let i = 0; i < pagesText.length; i++) pageObjIds.push(5 + 2 * i);

  objects[1] = '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n';
  objects[2] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pagesText.length} >>\nendobj\n`;
  objects[3] = '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n';

  const esc = (s) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  for (let i = 0; i < pagesText.length; i++) {
    let streamBody = 'BT\n/F1 11 Tf\n48 752 Td\n15 TL\n';
    for (const line of pagesText[i].split('\n')) {
      streamBody += `(${esc(line)}) Tj T*\n`;
    }
    streamBody += 'ET\n';
    const cId = 4 + 2 * i;
    const pId = 5 + 2 * i;
    objects[cId] = `${cId} 0 obj\n<< /Length ${Buffer.byteLength(streamBody, 'utf8')} >>\nstream\n${streamBody}endstream\nendobj\n`;
    objects[pId] = `${pId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${cId} 0 R >>\nendobj\n`;
  }

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = Buffer.byteLength(pdf, 'utf8');
    pdf += objects[id];
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id++) {
    pdf += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

function parseSseEvents(rawText) {
  const events = [];
  for (const block of rawText.split(/\r?\n\r?\n/)) {
    if (!block.trim()) continue;
    let event = 'message';
    const dataLines = [];
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith('event:')) event = line.slice(6).trim();
      else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
    }
    if (dataLines.length > 0) {
      const raw = dataLines.join('\n');
      let data = raw;
      try {
        data = JSON.parse(raw);
      } catch {}
      events.push({ event, data });
    }
  }
  return events;
}

test('Real Gemini + Supabase E2E RAG pipeline excludes low-relevance noise, abstains when ungrounded, and preserves accurate citations', async () => {
  assert.ok(fs.existsSync(FRONTEND_ENV_PATH), 'frontend/.env required for publishable Supabase auth key');
  const frontendEnv = dotenv.parse(fs.readFileSync(FRONTEND_ENV_PATH, 'utf8'));
  const supabaseAdmin = getSupabaseAdmin();

  const runId = crypto.randomBytes(4).toString('hex');
  const testEmail = `rag-int-${runId}@example.com`;
  const testPassword = `CampusCopilot!${runId}99`;
  const docTitle = 'Distributed Systems & Compiler Notes';
  const docFileName = `rag_int_${runId}.pdf`;

  let server = null;
  let testUserId = null;
  let uploadedDocId = null;
  let uploadedStoragePath = null;
  const createdConversationIds = [];

  try {
    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    // Authenticate real Supabase user
    const { data: userRes, error: createUserErr } = await supabaseAdmin.auth.admin.createUser({
      email: testEmail,
      password: testPassword,
      email_confirm: true,
      user_metadata: { full_name: 'Integration Test Student' },
    });
    if (createUserErr) throw createUserErr;
    testUserId = userRes.user.id;

    const publicClient = createClient(
      frontendEnv.VITE_SUPABASE_URL,
      frontendEnv.VITE_SUPABASE_PUBLISHABLE_KEY,
      { auth: { persistSession: false, autoRefreshToken: false } }
    );
    const { data: signInData, error: signInErr } = await publicClient.auth.signInWithPassword({
      email: testEmail,
      password: testPassword,
    });
    if (signInErr || !signInData?.session?.access_token) {
      throw new Error(`Sign-in failed: ${signInErr?.message || 'missing session'}`);
    }
    const accessToken = signInData.session.access_token;

    const userSupabase = createClient(
      frontendEnv.VITE_SUPABASE_URL,
      frontendEnv.VITE_SUPABASE_PUBLISHABLE_KEY,
      {
        global: { headers: { Authorization: `Bearer ${accessToken}` } },
        auth: { persistSession: false, autoRefreshToken: false },
      }
    );

    // 1. Upload 3-page test PDF via authenticated endpoint
    const pdfBuffer = buildPdfBuffer([
      [
        'CS401 Lecture 1: Distributed Consensus and the Raft Protocol',
        'In Raft, each server operates in one of three states: Leader, Follower, or Candidate.',
        'A follower starts a leader election if its randomized election timeout expires without',
        'receiving a valid AppendEntries heartbeat RPC from the current leader.',
        'Typical Raft election timeouts are configured between 150 milliseconds and 300 milliseconds.',
      ].join('\n'),
      [
        'CS401 Lecture 2: Vector Databases and HNSW Indexing in PostgreSQL',
        'Approximate nearest neighbor search in pgvector uses Hierarchical Navigable Small World (HNSW) graphs.',
        'For normalized text embeddings, cosine distance is computed with vector_cosine_ops using the <=> operator.',
        'The match_document_chunks function includes extensions in search_path so pgvector operators resolve.',
      ].join('\n'),
      [
        'CS401 Lecture 3: Static Single Assignment (SSA) in Optimizing Compilers',
        'Static Single Assignment form guarantees every variable is assigned at most once.',
        'At control-flow join points, special phi functions select the incoming variable version based on',
        'the predecessor basic block executed at runtime.',
      ].join('\n'),
    ]);

    const form = new FormData();
    form.append('title', docTitle);
    form.append('file', new Blob([pdfBuffer], { type: 'application/pdf' }), docFileName);

    const uploadRes = await fetch(`${baseUrl}/api/documents/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: form,
    });
    const uploadJson = await uploadRes.json();
    assert.equal(uploadRes.status, 201);
    uploadedDocId = uploadJson.document.id;
    uploadedStoragePath = uploadJson.document.storage_path;
    assert.equal(uploadJson.document.status, 'ready');
    assert.equal(uploadJson.document.page_count, 3);
    assert.ok(uploadJson.document.chunk_count >= 3);

    // 2. Direct RPC check with calibrated threshold
    const [raftVec] = await embedTexts(
      ['What is the typical Raft election timeout range and AppendEntries heartbeat RPC?'],
      'RETRIEVAL_QUERY'
    );
    const { data: rpcHits, error: rpcErr } = await userSupabase.rpc('match_document_chunks', {
      query_embedding: raftVec,
      match_count: 8,
      filter_user_id: testUserId,
      filter_document_id: uploadedDocId,
      similarity_threshold: DEFAULT_SIMILARITY_THRESHOLD,
    });
    if (rpcErr) throw rpcErr;
    assert.equal(rpcHits.length, 1, `Expected only Page 1 above ${DEFAULT_SIMILARITY_THRESHOLD}, got ${rpcHits.map((h) => `p.${h.page_number}:${h.similarity}`)}`);
    assert.equal(rpcHits[0].page_number, 1);

    // 3. Single-page relevant question via /api/chat: irrelevant pages (2 & 3) MUST be excluded from sources
    const chatRes1 = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        documentId: uploadedDocId,
        message: 'What is the typical Raft election timeout range and what heartbeat RPC does the leader broadcast?',
      }),
    });
    const chatJson1 = await chatRes1.json();
    assert.equal(chatRes1.status, 200);
    const convId = chatJson1.conversation.id;
    createdConversationIds.push(convId);

    assert.equal(chatJson1.assistantMessage.sources.length, 1);
    assert.equal(chatJson1.assistantMessage.sources[0].documentTitle, docTitle);
    assert.equal(chatJson1.assistantMessage.sources[0].pageNumber, 1);
    assert.ok(chatJson1.assistantMessage.sources[0].similarity >= DEFAULT_SIMILARITY_THRESHOLD);
    assert.match(chatJson1.assistantMessage.content, /150/);
    assert.match(chatJson1.assistantMessage.content, /300/);
    assert.match(chatJson1.assistantMessage.content, /AppendEntries/i);
    assert.match(chatJson1.assistantMessage.content, /\[["']?Distributed Systems & Compiler Notes["']?,\s*p\.\s*1\]/i);

    // 4. Multi-page relevant question via /api/chat/stream: BOTH relevant pages (2 & 3) preserved, page 1 excluded
    const streamRes = await fetch(`${baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        conversationId: convId,
        documentId: uploadedDocId,
        message: 'Which pgvector operator computes cosine distance, and how do SSA phi functions merge branches?',
      }),
    });
    assert.equal(streamRes.status, 200);
    const sseEvents = parseSseEvents(await streamRes.text());
    const doneEv = sseEvents.find((e) => e.event === 'done');
    assert.ok(doneEv, 'Expected SSE done event');
    const pages2 = doneEv.data.sources.map((s) => s.pageNumber).sort((a, b) => a - b);
    assert.deepEqual(pages2, [2, 3], `Expected only pages [2, 3], got ${JSON.stringify(pages2)}`);
    assert.match(doneEv.data.assistantMessage.content, /<=>|vector_cosine_ops/i);
    assert.match(doneEv.data.assistantMessage.content, /\[["']?Distributed Systems & Compiler Notes["']?,\s*p\.\s*2\]/i);
    assert.match(doneEv.data.assistantMessage.content, /\[["']?Distributed Systems & Compiler Notes["']?,\s*p\.\s*3\]/i);

    // 5. Completely unrelated question -> 0 sources, explicit abstention, no hallucination
    const unrelatedRes = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        conversationId: convId,
        documentId: uploadedDocId,
        message: 'What exact sourdough baking temperature and hydration percentage does Chapter 12 recommend for French croissants?',
      }),
    });
    const unrelatedJson = await unrelatedRes.json();
    assert.equal(unrelatedRes.status, 200);
    assert.deepEqual(unrelatedJson.assistantMessage.sources, []);
    assert.match(
      unrelatedJson.assistantMessage.content,
      /do not contain enough (?:relevant )?information/i
    );
    assert.equal(/\d+\s*(°C|°F|degrees|percent|%)/i.test(unrelatedJson.assistantMessage.content), false);

    // 6. Same-domain unanswerable question (hard negative) -> 0 sources & explicit abstention
    const hardNegRes = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        conversationId: convId,
        documentId: uploadedDocId,
        message: 'What is the CAP theorem tradeoff between consistency and availability?',
      }),
    });
    const hardNegJson = await hardNegRes.json();
    assert.equal(hardNegRes.status, 200);
    assert.deepEqual(hardNegJson.assistantMessage.sources, []);
    assert.match(
      hardNegJson.assistantMessage.content,
      /do not contain enough (?:relevant )?information/i
    );

    // 7. Chat history persistence check (8 messages total)
    const convRes = await fetch(`${baseUrl}/api/conversations/${convId}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const convJson = await convRes.json();
    assert.equal(convRes.status, 200);
    assert.equal(convJson.messages.length, 8);
    assert.deepEqual(convJson.messages[1].sources.map((s) => s.pageNumber), [1]);
    assert.deepEqual(convJson.messages[3].sources.map((s) => s.pageNumber).sort((a, b) => a - b), [2, 3]);
    assert.deepEqual(convJson.messages[5].sources, []);
    assert.deepEqual(convJson.messages[7].sources, []);

    // 8. Delete test resources via API & verify cleanup
    const delConvRes = await fetch(`${baseUrl}/api/conversations/${convId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    assert.equal(delConvRes.status, 200);
    createdConversationIds.length = 0;

    const delDocRes = await fetch(`${baseUrl}/api/documents/${uploadedDocId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    assert.equal(delDocRes.status, 200);
    uploadedDocId = null;

    const { error: delUserErr } = await supabaseAdmin.auth.admin.deleteUser(testUserId);
    if (delUserErr) throw delUserErr;
    testUserId = null;
  } finally {
    if (server) {
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(resolve));
    }
    for (const cid of createdConversationIds) {
      try {
        await supabaseAdmin.from('conversations').delete().eq('id', cid);
      } catch {}
    }
    if (uploadedStoragePath) {
      try {
        await supabaseAdmin.storage.from(env.storageBucket).remove([uploadedStoragePath]);
      } catch {}
    }
    if (uploadedDocId) {
      try {
        await supabaseAdmin.from('documents').delete().eq('id', uploadedDocId);
      } catch {}
    }
    if (testUserId) {
      try {
        await supabaseAdmin.auth.admin.deleteUser(testUserId);
      } catch {}
    }
  }
});
