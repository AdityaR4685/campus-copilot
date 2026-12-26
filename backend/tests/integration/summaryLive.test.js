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

test('Real Gemini + Supabase E2E persistent summary lifecycle, RLS isolation, and cleanup', async () => {
  assert.ok(fs.existsSync(FRONTEND_ENV_PATH), 'frontend/.env required for publishable Supabase auth key');
  const frontendEnv = dotenv.parse(fs.readFileSync(FRONTEND_ENV_PATH, 'utf8'));
  const supabaseAdmin = getSupabaseAdmin();

  const runId = crypto.randomBytes(4).toString('hex');
  const userAEmail = `summary-a-${runId}@example.com`;
  const userBEmail = `summary-b-${runId}@example.com`;
  const testPassword = `CampusCopilot!${runId}99`;
  const docTitle = 'Operating Systems Memory Notes';

  let server = null;
  let userAId = null;
  let userBId = null;
  let uploadedDocId = null;
  let uploadedStoragePath = null;
  let createdSummaryId = null;

  try {
    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    // Create User A and User B
    const [{ data: userARes, error: errA }, { data: userBRes, error: errB }] =
      await Promise.all([
        supabaseAdmin.auth.admin.createUser({
          email: userAEmail,
          password: testPassword,
          email_confirm: true,
          user_metadata: { full_name: 'Summary Test User A' },
        }),
        supabaseAdmin.auth.admin.createUser({
          email: userBEmail,
          password: testPassword,
          email_confirm: true,
          user_metadata: { full_name: 'Summary Test User B' },
        }),
      ]);
    if (errA) throw errA;
    if (errB) throw errB;
    userAId = userARes.user.id;
    userBId = userBRes.user.id;

    const publicClient = createClient(
      frontendEnv.VITE_SUPABASE_URL,
      frontendEnv.VITE_SUPABASE_PUBLISHABLE_KEY,
      { auth: { persistSession: false, autoRefreshToken: false } }
    );

    const { data: signInA, error: signErrA } = await publicClient.auth.signInWithPassword({
      email: userAEmail,
      password: testPassword,
    });
    if (signErrA || !signInA?.session?.access_token) {
      throw new Error(`User A sign-in failed: ${signErrA?.message}`);
    }
    const tokenA = signInA.session.access_token;

    const { data: signInB, error: signErrB } = await publicClient.auth.signInWithPassword({
      email: userBEmail,
      password: testPassword,
    });
    if (signErrB || !signInB?.session?.access_token) {
      throw new Error(`User B sign-in failed: ${signErrB?.message}`);
    }
    const tokenB = signInB.session.access_token;

    const userASupabase = createClient(
      frontendEnv.VITE_SUPABASE_URL,
      frontendEnv.VITE_SUPABASE_PUBLISHABLE_KEY,
      {
        global: { headers: { Authorization: `Bearer ${tokenA}` } },
        auth: { persistSession: false, autoRefreshToken: false },
      }
    );
    const userBSupabase = createClient(
      frontendEnv.VITE_SUPABASE_URL,
      frontendEnv.VITE_SUPABASE_PUBLISHABLE_KEY,
      {
        global: { headers: { Authorization: `Bearer ${tokenB}` } },
        auth: { persistSession: false, autoRefreshToken: false },
      }
    );

    // 1. Upload PDF as User A
    const pdfBuffer = buildPdfBuffer([
      [
        'Virtual Memory and Paging',
        'Virtual memory separates logical address space from physical RAM using page tables.',
        'A Translation Lookaside Buffer (TLB) caches recent virtual-to-physical page translations.',
        'When a requested page is not resident in physical memory, the MMU raises a page fault.',
      ].join('\n'),
      [
        'Page Replacement Policies',
        'Least Recently Used (LRU) evicts the page that has not been accessed for the longest time.',
        'Thrashing occurs when a process spends more time paging than executing instructions.',
      ].join('\n'),
    ]);

    const form = new FormData();
    form.append('title', docTitle);
    form.append('file', new Blob([pdfBuffer], { type: 'application/pdf' }), `os_${runId}.pdf`);

    const uploadRes = await fetch(`${baseUrl}/api/documents/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: form,
    });
    const uploadJson = await uploadRes.json();
    assert.equal(uploadRes.status, 201);
    uploadedDocId = uploadJson.document.id;
    uploadedStoragePath = uploadJson.document.storage_path;
    assert.equal(uploadJson.document.status, 'ready');

    // 2. Generate and save summary via real Gemini + Supabase
    const genRes = await fetch(`${baseUrl}/api/summaries/generate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenA}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        documentId: uploadedDocId,
        topic: 'Virtual Memory and Paging',
      }),
    });
    const genJson = await genRes.json();
    assert.equal(genRes.status, 201);
    createdSummaryId = genJson.id;
    assert.ok(createdSummaryId);
    assert.equal(genJson.documentId, uploadedDocId);
    assert.equal(genJson.documentTitle, docTitle);
    assert.match(genJson.title, /Virtual Memory and Paging/);
    assert.ok(genJson.summary && genJson.summary.length > 40);
    assert.equal(genJson.content, genJson.summary);
    assert.ok(Array.isArray(genJson.pagesReferenced) && genJson.pagesReferenced.length >= 1);

    // 3. Verify record exists in public.summaries directly (Admin + User A RLS + User B RLS blocked)
    const { data: adminRow, error: adminRowErr } = await supabaseAdmin
      .from('summaries')
      .select('*')
      .eq('id', createdSummaryId)
      .single();
    if (adminRowErr) throw adminRowErr;
    assert.equal(adminRow.user_id, userAId);
    assert.equal(adminRow.document_id, uploadedDocId);
    assert.equal(adminRow.content, genJson.summary);

    const { data: rlsRowsA, error: rlsErrA } = await userASupabase
      .from('summaries')
      .select('id, title')
      .eq('id', createdSummaryId);
    if (rlsErrA) throw rlsErrA;
    assert.equal(rlsRowsA.length, 1);

    const { data: rlsRowsB, error: rlsErrB } = await userBSupabase
      .from('summaries')
      .select('id, title')
      .eq('id', createdSummaryId);
    if (rlsErrB) throw rlsErrB;
    assert.equal(rlsRowsB.length, 0, 'RLS must prevent User B from seeing User A summary');

    // 4. Verify listing & retrieval via API for User A
    const listResA = await fetch(`${baseUrl}/api/summaries`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(listResA.status, 200);
    const listJsonA = await listResA.json();
    assert.ok(listJsonA.summaries.some((s) => s.id === createdSummaryId));

    const getResA = await fetch(`${baseUrl}/api/summaries/${createdSummaryId}`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(getResA.status, 200);
    const getJsonA = await getResA.json();
    assert.equal(getJsonA.summary.id, createdSummaryId);
    assert.equal(getJsonA.summary.content, genJson.summary);

    // 5. Verify User B cannot list, retrieve, or delete User A's summary via API
    const listResB = await fetch(`${baseUrl}/api/summaries`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(listResB.status, 200);
    const listJsonB = await listResB.json();
    assert.equal(listJsonB.summaries.some((s) => s.id === createdSummaryId), false);

    const getResB = await fetch(`${baseUrl}/api/summaries/${createdSummaryId}`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(getResB.status, 404);

    const delResB = await fetch(`${baseUrl}/api/summaries/${createdSummaryId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(delResB.status, 404);

    // 6. Verify error handling (invalid UUID & missing payload)
    const badUuidRes = await fetch(`${baseUrl}/api/summaries/not-a-uuid`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(badUuidRes.status, 400);

    const badBodyRes = await fetch(`${baseUrl}/api/summaries/generate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenA}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ documentId: null, topic: '' }),
    });
    assert.equal(badBodyRes.status, 400);

    // 7. Delete summary as User A and verify removal from Supabase
    const delResA = await fetch(`${baseUrl}/api/summaries/${createdSummaryId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(delResA.status, 200);

    const { data: afterDeleteRow, error: afterDeleteErr } = await supabaseAdmin
      .from('summaries')
      .select('id')
      .eq('id', createdSummaryId)
      .maybeSingle();
    if (afterDeleteErr) throw afterDeleteErr;
    assert.equal(afterDeleteRow, null);
    createdSummaryId = null;
  } finally {
    if (server) {
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(resolve));
    }
    if (createdSummaryId) {
      try {
        await supabaseAdmin.from('summaries').delete().eq('id', createdSummaryId);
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
    if (userAId) {
      try {
        await supabaseAdmin.auth.admin.deleteUser(userAId);
      } catch {}
    }
    if (userBId) {
      try {
        await supabaseAdmin.auth.admin.deleteUser(userBId);
      } catch {}
    }
  }
});
