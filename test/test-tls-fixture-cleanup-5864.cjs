'use strict';
// Real named-event service Workers; no process-exit substitute for a join.
const assert = require('node:assert/strict'), fs = require('node:fs');
const path = require('node:path'), os = require('node:os');
const { spawn } = require('node:child_process');
const helper = path.resolve(__dirname, 'helpers/tls-fixture-cleanup-5864.cjs');
const cleanupHunk = "  finally {\n    try { await require('../../lib/thread-manager').ThreadManager.retireNamedEventInfrastructure(); }\n    catch (error) { if (!failure) failure = error; }\n  }\n";
async function actor(mode) {
  const { ThreadManager } = require('../lib/thread-manager');
  const semantic = Error('5864:first-guest-assertion');
  const run = async () => {
    assert(ThreadManager.sharedHeapOperation(0, 0, 0, 0, 0));
    if (mode !== 'success' && mode !== 'cleanup-only') throw semantic;
    return 37;
  };
  if (mode === 'combined' || mode === 'cleanup-only') {
    const retire = ThreadManager.retireNamedEventInfrastructure;
    ThreadManager.retireNamedEventInfrastructure = async () => {
      await retire.call(ThreadManager);
      throw Error('5864:cleanup-after-real-joins');
    };
  }
  let withCleanup = require(helper);
  if (mode === 'reverted') {
    const source = fs.readFileSync(helper, 'utf8');
    assert.equal(source.split(cleanupHunk).length, 2, 'exact cleanup implementation hunk');
    const Module = require('node:module'), m = new Module(helper, module);
    m.filename = helper; m.paths = Module._nodeModulePaths(path.dirname(helper));
    m._compile(source.replace(cleanupHunk, ''), helper);
    withCleanup = m.exports;
  }
  let value, failure;
  try { value = await (mode === 'before' ? run() : withCleanup(run)); }
  catch (error) { failure = error; }
  if (mode === 'success') assert.equal(value, 37);
  else if (mode === 'cleanup-only') assert.equal(failure?.message, '5864:cleanup-after-real-joins');
  else assert.equal(failure, semantic, 'first assertion error identity survives cleanup');
  const terminal = { mode, at: process.hrtime.bigint().toString(), error: failure?.message ?? null };
  fs.writeFileSync(path.join(process.env.EVIDENCE_DIR, 'fixture-terminal.json'), JSON.stringify(terminal));
  if (failure) { console.error(failure.message); process.exitCode = 1; }
}
async function main() {
  const base = process.env.EVIDENCE_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'tls-cleanup-5864-'));
  for (const mode of ['before', 'success', 'failure', 'combined', 'cleanup-only', 'reverted']) {
    const dir = path.resolve(base, mode), workers = path.join(dir, 'workers');
    fs.mkdirSync(workers, { recursive: true });
    const now = Date.now() / 1000;
    const args = ['tools/native-supervise.cjs', path.join(dir, 'native'), String(now + 12), String(now + 20), '--grace=2', '--',
      process.execPath, '--require', path.resolve(__dirname, 'helpers/cli-worker-observer.cjs'), __filename, '--actor=' + mode];
    const p = spawn(process.execPath, args, { env: { ...process.env, EVIDENCE_DIR: dir, CLI_WORKER_RECEIPTS: workers }, stdio: ['ignore', 'pipe', 'pipe'] });
    const token = pid => { try { const s = fs.readFileSync(`/proc/${pid}/stat`, 'utf8'); return s.slice(s.lastIndexOf(')') + 2).split(' ')[19]; } catch { return null; } };
    const start = token(p.pid);
    let stdout = '', stderr = ''; p.stdout.on('data', b => stdout += b); p.stderr.on('data', b => stderr += b);
    const terminal = await new Promise((resolve, reject) => { p.once('error', reject); p.once('close', (code, signal) => resolve({ pid: p.pid, start, code, signal, stdoutEOF: p.stdout.readableEnded, stderrEOF: p.stderr.readableEnded })); });
    fs.writeFileSync(path.join(dir, 'terminal.json'), JSON.stringify({ terminal, args, stdout, stderr }, null, 2));
    assert(terminal.stdoutEOF && terminal.stderrEOF); assert(start && token(p.pid) !== start);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'native/receipt.json'))).leaked, false);
    assert.equal(terminal.code, mode === 'success' ? 0 : 1, stderr);
    const end = JSON.parse(fs.readFileSync(path.join(dir, 'fixture-terminal.json')));
    const rows = fs.readdirSync(workers).flatMap(f => fs.readFileSync(path.join(workers, f), 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse));
    const created = rows.filter(r => r.type === 'worker-created'); assert.equal(created.length, 2);
    const gap = mode === 'before' || mode === 'reverted';
    for (const c of created) {
      assert.match(c.label, /^named-event-(client|authority)$/);
      for (const type of ['worker-exit', 'terminate-joined']) {
        const joined = rows.some(r => r.type === type && r.pid === c.pid && r.id === c.id && BigInt(r.at) < BigInt(end.at));
        assert.equal(joined, !gap, c.label + ' ' + type + ' before fixture terminal');
      }
    }
    console.log('PASS', mode, gap ? 'actual missing client/domain joins' : 'both actual exits and terminate Promise joins before terminal');
  }
}
const mode = process.argv.find(a => a.startsWith('--actor='))?.slice(8);
(mode ? actor(mode) : main()).catch(error => { console.error(error); process.exitCode = 1; });
