#!/usr/bin/env node
'use strict';
// Snapshot process trees (docs/snapshot.md "Process trees"), without an
// emulator:
//   1. the lockstep IPC protocol of lib/snapshot/process-tree.js against a
//      real forked child (this file, ROLE=child): step, save, verify, arm,
//      re-fork on restore, a re-forked child that dies before restoring,
//      release;
//   2. TFIL file trees and the <tree-root> fingerprint normalization;
//   3. the desktop authority (lib/process-desktop.js): a reserved session
//      claimed by a child, the whole namespace (rows, queued cross-process
//      posts, foreground) saved by the owner's part `desktop` and restored
//      into a fresh authority, where the re-forked child claims its session
//      back and reads the message it had not read.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { fork } = require('node:child_process');
const tree = require('../lib/snapshot/process-tree');

const argOf = argv => name => {
  const a = argv.find(x => x.startsWith(`--${name}=`));
  return a ? a.slice(name.length + 3) : null;
};

if (process.env.TREE_TEST_ROLE === 'child') {
  // A child "emulator": its state is its batch counter.
  const t = tree.createProcessTree({ active: true, getArg: argOf(process.argv), log: () => {} });
  const loaded = argOf(process.argv)('snapshot-load');
  if (process.env.TREE_TEST_DIE) process.exit(7);
  let batch = loaded ? Number(fs.readFileSync(loaded, 'utf8').split(':')[1]) : 0;
  let armed = t.bornArmed;
  (async () => {
    for (;;) {
      await t.childTop({
        save: file => { fs.writeFileSync(file, `batch:${batch}`); return null; },
        verify: () => ({ batch, armed }),
        arm: () => { armed = true; },
      });
      if (t.released) break;
      batch++;
    }
    process.disconnect();
  })();
  return;
}

const children = [];
const forkChild = (args, env = {}) => {
  const c = fork(__filename, args, { env: { ...process.env, TREE_TEST_ROLE: 'child', ...env }, stdio: 'inherit' });
  children.push(c);
  return c;
};

async function protocol() {
  const parent = tree.createProcessTree({ active: true, getArg: () => null, log: () => {} });
  assert.equal(parent.isChild, false);
  assert.deepEqual(parent.childArgs({ verifying: false, armed: false }), ['--snapshot-tree-child=1']);
  assert.deepEqual(parent.childArgs({ verifying: true, armed: true }), ['--snapshot-tree-child=verify-armed']);

  const c = forkChild(parent.childArgs({ verifying: true, armed: false }));
  parent.adopt(c, '4004', () => ({ desc: { kind: 'test', tag: '4004', pid: 0x4004 },
    files: [['launch.v8', Buffer.from('payload')]] }));
  assert.equal(parent.hasChildren(), true);
  for (let i = 0; i < 3; i++) await parent.step();
  // Lockstep: three parent steps, three child batches, whatever the wall clock.
  const s = await parent.save();
  assert.equal(s.reason, null);
  assert.equal(s.children.length, 1);
  assert.equal(String(s.children[0].bytes), 'batch:3');
  assert.deepEqual(s.children[0].desc, { kind: 'test', tag: '4004', pid: 0x4004 });
  assert.deepEqual(s.children[0].files.map(([r, b]) => [r, String(b)]), [['launch.v8', 'payload']]);
  assert.deepEqual(await parent.verifyReports(), { 4004: { batch: 3, armed: false } });
  await parent.arm();
  await parent.step();
  assert.deepEqual(await parent.verifyReports(), { 4004: { batch: 4, armed: true } });

  // Load: TREE and TFIL chunks re-fork the child with --snapshot-load.
  const loading = tree.createProcessTree({ active: true, getArg: () => null, log: () => {} });
  const fil = tree.encodeFiles(s.children[0].files);
  let respawned = null;
  loading.setRespawn((desc, loadFile, filesDir) => {
    respawned = { desc, files: fs.readFileSync(path.join(filesDir, 'launch.v8'), 'utf8') };
    const r = forkChild([...loading.childArgs({ verifying: true, armed: true }), `--snapshot-load=${loadFile}`]);
    loading.adopt(r, desc.tag, () => ({ desc, files: null }), loadFile);
    fs.rmSync(filesDir, { recursive: true, force: true });
  });
  loading.restore([s.children[0].desc], [
    { tag: 'TREE', id: '4004', data: s.children[0].bytes },
    { tag: 'TFIL', id: '4004', data: Buffer.from(fil) }]);
  assert.deepEqual(respawned, { desc: s.children[0].desc, files: 'payload' });
  assert.deepEqual(await loading.verifyReports(), { 4004: { batch: 3, armed: true } });
  await loading.step();
  assert.deepEqual(await loading.verifyReports(), { 4004: { batch: 4, armed: true } });

  // A re-forked child that dies before its first loop top failed to restore.
  const broken = tree.createProcessTree({ active: true, getArg: () => null, log: () => {} });
  broken.setRespawn((desc, loadFile) => {
    broken.adopt(forkChild([`--snapshot-load=${loadFile}`, '--snapshot-tree-child=1'], { TREE_TEST_DIE: '1' }),
      desc.tag, () => ({ desc, files: null }), loadFile);
  });
  broken.restore([s.children[0].desc], [{ tag: 'TREE', id: '4004', data: s.children[0].bytes }]);
  await assert.rejects(broken.step(), /child 4004 exited before restoring/);

  // Release: the children run free and exit on their own.
  const exited = [c, children[1]].map(x => new Promise(r => x.once('exit', r)));
  parent.release(); loading.release();
  await Promise.all(exited);
  // A released tree steps nothing.
  await parent.step();
}

function files() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-test-'));
  try {
    tree.writeTree(dir, [['in/', null], ['in/c/AUTOEXEC.BAT', Buffer.from('rem')], ['reg-in.json', Buffer.from('{}')]]);
    const read = tree.readTree(dir);
    assert.deepEqual(read.map(([r, b]) => [r, b && String(b)]),
      [['in/', null], ['in/c/', null], ['in/c/AUTOEXEC.BAT', 'rem'], ['reg-in.json', '{}']]);
    const { decodeHost } = require('../lib/snapshot/format');
    const { json, blobs } = decodeHost(tree.encodeFiles(read));
    assert.deepEqual(json, [['in/', null], ['in/c/', null], ['in/c/AUTOEXEC.BAT', 0], ['reg-in.json', 1]]);
    assert.equal(Buffer.from(blobs[1]).toString(), '{}');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  assert.deepEqual(tree.normalizeTreeRoot(['--app=x', '--snapshot-tree-root=/tmp/wa-1', '--vfs-in=/tmp/wa-1/in']),
    ['--app=x', '--snapshot-tree-root=<tree-root>', '--vfs-in=<tree-root>/in']);
  assert.deepEqual(tree.normalizeTreeRoot(['--app=x']), ['--app=x']);
}

async function desktop() {
  const { ProcessDesktop } = require('../lib/process-desktop');
  const CLAIM = 'WINE_PROCESS_DESKTOP_CLAIM';
  const claimAs = (serial, make) => {
    process.env[CLAIM] = String(serial);
    try { return make(); } finally { delete process.env[CLAIM]; }
  };
  const partOf = d => { let part; d.registerSnapshot({ register: p => { part = p; } }); return part; };
  const open = [];
  try {
    const root = new ProcessDesktop(); open.push(root);
    const serial = root.reserve();
    assert.equal(serial, 2);
    // A reservation has no process behind it: it is not a peer yet.
    assert.equal(root.call({ op: 'snapshot-all' }).sessions.find(s => s.serial === 2).bound, false);
    assert.equal(root.environment({})[CLAIM], undefined);
    const child = claimAs(serial, () => new ProcessDesktop({ endpoint: root.endpoint })); open.push(child);
    assert.equal(child.processId, 996 + 2 * 4);
    assert.equal(child.hwndBase, 2 * 0x10000 + 1);
    // A claim is single-use.
    assert.throws(() => claimAs(serial, () => new ProcessDesktop({ endpoint: root.endpoint })), { code: 'EAUTH' });

    const hwnd = child.hwndBase;
    child.call({ op: 'publish', rows: [{ hwnd, generation: '7', z: 0, parent: 0, title: 'Setup' }] });
    assert.equal(root.route('post', hwnd, { msg: 0x111, wParam: 1, lParam: 0 }), 1);
    assert.equal(root.route('activate', hwnd), 1);
    // (route() republishes this process's own rows from its exports: none here.)
    root.call({ op: 'publish', rows: [{ hwnd: root.hwndBase, generation: '1', z: 0, parent: 0, title: 'Loader' }] });

    const rootPart = partOf(root), childPart = partOf(child);
    assert.equal(rootPart.quiesce(), null);
    const saved = rootPart.save(), childSaved = childPart.save();
    const digest = rootPart.digest();
    const ns = require('../lib/snapshot/codec').decode(saved.json, saved.blobs).namespace;
    assert.deepEqual(ns.sessions.map(s => [s.serial, s.self, s.rows.map(r => r.title), s.queue.map(m => [m.op, m.msg, m.session])]),
      [[1, true, ['Loader'], []], [2, false, ['Setup'], [['post', 0x111, 2], ['activate', undefined, 2]]]]);
    assert.deepEqual(ns.foreground, { serial: 2, hwnd });

    // A fresh tree: the root boots (serial 1), restores the namespace, and the
    // re-forked child claims serial 2 and finds its unread messages.
    await child.close(); await root.close(); open.length = 0;
    const root2 = new ProcessDesktop(); open.push(root2);
    const part2 = partOf(root2);
    part2.restore(saved);
    assert.equal(part2.digest(), digest);
    const child2 = claimAs(2, () => new ProcessDesktop({ endpoint: root2.endpoint })); open.push(child2);
    partOf(child2).restore(childSaved);
    assert.equal(child2.processId, 996 + 2 * 4);
    const msgs = child2.call({ op: 'poll', limit: 16 });
    assert.deepEqual(msgs.map(m => [m.op, m.hwnd, m.msg]), [['post', hwnd, 0x111], ['activate', hwnd, undefined]]);
    assert.equal(root2.call({ op: 'snapshot' }).foreground, hwnd);
    // Serials keep counting from the saved namespace: never a recycled pid.
    assert.equal(root2.reserve(), 3);
    // A child's own part carries no namespace; an owner's cannot go into a child.
    assert.throws(() => partOf(child2).restore(saved), /namespace owner/);
  } finally {
    for (const d of open) await d.close();
  }
}

(async () => {
  files();
  await protocol();
  await desktop();
  console.log('PASS test-snapshot-process-tree');
})().catch(e => {
  console.error(e);
  for (const c of children) c.kill();
  process.exit(1);
});
