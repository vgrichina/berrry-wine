#!/usr/bin/env node
// tl;dr: the work watchdog gzips Codex rollouts that are idle (untouched for
// idleMs) and not open by any process, keeps fresh/open ones, preserves mtime,
// and the .gz round-trips to the original bytes (so `codex resume` works after
// gunzip). Runs on a temp dir, never on ~/.codex.
//   node test/test-work-watchdog-rollout-gzip.js
'use strict';
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib');
const { idleRollouts, gzipIdleRollouts } = require('../ops/work-watchdog.js');

const now = 1e12, H = 3600000;
const files = [
  { path: '/s/a.jsonl', mtimeMs: now - 3 * H },
  { path: '/s/b.jsonl', mtimeMs: now - 10 * 60000 },
  { path: '/s/c.jsonl', mtimeMs: now - 5 * H },
];
assert.deepStrictEqual(idleRollouts(files, new Set(['/s/c.jsonl']), now, 2 * H).map(f => f.path), ['/s/a.jsonl'],
  'only idle and not-open rollouts');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wd-gzip-'));
  const sub = path.join(dir, '2026', '11', '30'); fs.mkdirSync(sub, { recursive: true });
  const old = path.join(sub, 'rollout-old.jsonl'), fresh = path.join(sub, 'rollout-new.jsonl');
  const body = '{"x":1}\n'.repeat(5000);
  fs.writeFileSync(old, body); fs.writeFileSync(fresh, body);
  const oldTime = new Date(Date.now() - 3 * H); fs.utimesSync(old, oldTime, oldTime);
  const state = {};
  await gzipIdleRollouts({ config: { rolloutGzip: { dir, idleMs: 2 * H } }, state });
  assert.ok(!fs.existsSync(old) && fs.existsSync(old + '.gz'), 'idle rollout gzipped');
  assert.ok(fs.existsSync(fresh) && !fs.existsSync(fresh + '.gz'), 'fresh rollout kept');
  assert.strictEqual(zlib.gunzipSync(fs.readFileSync(old + '.gz')).toString(), body, 'round-trips');
  assert.strictEqual(Math.round(fs.statSync(old + '.gz').mtimeMs / 1000), Math.round(oldTime.getTime() / 1000), 'mtime kept');
  assert.strictEqual(state.rolloutGzip.gzipped, 1);
  const before = JSON.stringify(state);
  await gzipIdleRollouts({ config: { rolloutGzip: { dir, idleMs: 0 } }, state });
  assert.strictEqual(JSON.stringify(state), before, 'rate-limited by everyMs');
  await gzipIdleRollouts({ config: { rolloutGzip: { dir, enabled: false } }, state: {} });
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('PASS test-work-watchdog-rollout-gzip');
})().catch(e => { console.error(e); process.exit(1); });
