#!/usr/bin/env node
/**
 * Reproducible Concurrency & Load Verification Script for Student Fee & Due Ledger
 *
 * Usage:
 *   node scripts/load-test.mjs
 *   BASE_URL=http://localhost:8080 CONCURRENCY=20 node scripts/load-test.mjs
 */

import { randomUUID } from 'node:crypto';

const BASE_URL = (process.env.BASE_URL ?? 'http://localhost:8080').replace(/\/+$/, '');
const CONCURRENCY = Number(process.env.CONCURRENCY ?? 20);

async function apiJson(path, options = {}) {
  const started = performance.now();
  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  });
  const elapsedMs = performance.now() - started;
  const text = await response.text();
  let body = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  return { status: response.status, body, elapsedMs };
}

function summarizeLatencies(label, values) {
  if (values.length === 0) return;
  const sorted = [...values].sort((a, b) => a - b);
  const avg = values.reduce((a, b) => a + b, 0) / values.length;
  const p50 = sorted[Math.floor(sorted.length * 0.5)];
  const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
  console.log(
    `[METRIC] ${label}: count=${values.length} avg=${avg.toFixed(1)}ms p50=${p50.toFixed(1)}ms p95=${p95.toFixed(1)}ms max=${sorted[sorted.length - 1].toFixed(1)}ms`
  );
}

async function main() {
  console.log(`Checking API health at ${BASE_URL}/health ...`);
  const health = await apiJson('/health');
  if (health.status !== 200) {
    console.error(`Backend readiness check failed (HTTP ${health.status}). Ensure PostgreSQL & Redis are running and .env is configured.`);
    console.error(JSON.stringify(health.body, null, 2));
    process.exit(1);
  }

  const runTag = randomUUID().slice(0, 8);

  const branchRes = await apiJson('/branches', {
    method: 'POST',
    body: JSON.stringify({ name: `LoadBranch-${runTag}` }),
  });
  if (branchRes.status !== 201) {
    throw new Error(`Failed to create branch: HTTP ${branchRes.status}`);
  }
  const branch = branchRes.body;

  const progRes = await apiJson('/programs', {
    method: 'POST',
    body: JSON.stringify({
      name: `LoadProgram-${runTag}`,
      courses: [
        { name: `Course A-${runTag}`, fee: 6000 },
        { name: `Course B-${runTag}`, fee: 4000 },
      ],
    }),
  });
  if (progRes.status !== 201) {
    throw new Error(`Failed to create program: HTTP ${progRes.status}`);
  }
  const program = progRes.body;
  const courseIds = program.courses.map((c) => c.id);

  // 1. Admit N independent students concurrently
  const admitStart = performance.now();
  const admitResults = await Promise.all(
    Array.from({ length: CONCURRENCY }, (_, idx) =>
      apiJson('/students', {
        method: 'POST',
        body: JSON.stringify({
          branchId: branch.id,
          name: `Load Student ${runTag}-${idx + 1}`,
          mobile: `017${String(10000000 + idx).slice(-8)}`,
          programId: program.id,
          courseIds,
          discountPercent: 10,
        }),
      })
    )
  );
  const admitElapsed = performance.now() - admitStart;
  const failedAdmits = admitResults.filter((r) => r.status !== 201);
  if (failedAdmits.length > 0) {
    throw new Error(`${failedAdmits.length} concurrent admissions failed`);
  }
  const students = admitResults.map((r) => r.body);
  summarizeLatencies(`Concurrent Admissions (${CONCURRENCY})`, admitResults.map((r) => r.elapsedMs));
  console.log(`[THROUGHPUT] Admissions: ${((CONCURRENCY / admitElapsed) * 1000).toFixed(1)} req/s`);

  // 2. Concurrent single payments across N distinct students (contention on BranchReceiptCounters)
  const multiPayStart = performance.now();
  const multiPayResults = await Promise.all(
    students.map((student) =>
      apiJson(`/students/${student.id}/payments`, {
        method: 'POST',
        headers: { 'Idempotency-Key': randomUUID() },
        body: JSON.stringify({ branchId: branch.id, amount: 4500 }),
      })
    )
  );
  const multiPayElapsed = performance.now() - multiPayStart;
  const payFailures = multiPayResults.filter((r) => r.status !== 201);
  if (payFailures.length > 0) {
    throw new Error(`${payFailures.length} distinct-student concurrent payments failed`);
  }
  const receipts1 = multiPayResults.map((r) => r.body.receiptNumber);
  if (new Set(receipts1).size !== CONCURRENCY) {
    throw new Error('Duplicate receipt numbers generated under multi-student load');
  }
  summarizeLatencies(`Multi-Student Payments (${CONCURRENCY})`, multiPayResults.map((r) => r.elapsedMs));
  console.log(`[THROUGHPUT] Distinct-Student Payments: ${((CONCURRENCY / multiPayElapsed) * 1000).toFixed(1)} req/s`);

  // 3. Hot-student overpayment race: student[0] has 4500 due remaining; send 10 concurrent 1500-BDT payments
  //    Expected: exactly 3 succeed (201), 7 rejected (422), 0 server errors (5xx), zero gaps.
  const hotStudent = students[0];
  const raceResults = await Promise.all(
    Array.from({ length: 10 }, () =>
      apiJson(`/students/${hotStudent.id}/payments`, {
        method: 'POST',
        headers: { 'Idempotency-Key': randomUUID() },
        body: JSON.stringify({ branchId: branch.id, amount: 1500 }),
      })
    )
  );
  const raceCreated = raceResults.filter((r) => r.status === 201);
  const raceOverpay = raceResults.filter((r) => r.status === 422);
  const raceServerErr = raceResults.filter((r) => r.status >= 500);
  console.log(
    `[CONCURRENCY] Hot-student race (10x1500 on 4500 due): 201=${raceCreated.length}, 422=${raceOverpay.length}, 5xx=${raceServerErr.length}`
  );
  if (raceCreated.length !== 3 || raceOverpay.length !== 7 || raceServerErr.length !== 0) {
    throw new Error('Hot-student concurrency invariant violated');
  }

  // 4. Read queries load test: GET /students and GET /branches/{id}/collections
  const todayDhaka = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  const readResults = await Promise.all([
    ...Array.from({ length: CONCURRENCY }, () => apiJson(`/students?search=${encodeURIComponent(runTag)}`)),
    ...Array.from({ length: CONCURRENCY }, () => apiJson(`/branches/${branch.id}/collections?date=${todayDhaka}`)),
  ]);
  if (readResults.some((r) => r.status !== 200)) {
    throw new Error('Read query failed during load run');
  }
  summarizeLatencies('GET /students + GET /collections', readResults.map((r) => r.elapsedMs));
  console.log('[SUCCESS] All load & concurrency invariants passed.');
}

main().catch((err) => {
  console.error('[FAILED]', err);
  process.exit(1);
});
