'use strict';
// snapshot/process-tree.js -- guest process trees in a snapshot session.
//
//   tl;dr
//   A guest CreateProcess under test/run.js forks a real child emulator: a
//   pipe child (redirected std handles, bytes over the vlan wire) or a
//   --spawn-processes child (a copy of C:\ and the registry, merged back at
//   its exit). In a snapshot session every such child is a TREE CHILD: it is
//   forked with --snapshot-tree-child=MODE, so it is a snapshot session too,
//   and it runs in LOCKSTEP. It parks at its loop top until its parent says
//   `step`, runs one batch, and parks again. A parent steps its live children
//   one at a time, in spawn order, at the top of each of its own batches,
//   after its own save/verify. Every pipe byte, desktop row and exit then
//   lands at the same batch in every run, and at a parent's loop top the
//   whole tree is parked: that is the save point.
//
//   save    the parent asks each live child to save itself to a file (a child
//           saves its own subtree the same way). The bytes become one TREE
//           chunk per child (id = guest pid); the descriptor that re-forks it
//           is in META.tree; a child's private files (a --spawn-processes
//           child's exported C:\) are a TFIL chunk.
//   load    after memory, globals and parts: re-fork each child from its
//           descriptor with --snapshot-load=<its TREE chunk>. It boots and
//           restores over its own boot, recursively.
//   verify  each child's VERIFY report (memory hash, crossings, part digests
//           and its own children's) is folded into its parent's as part
//           `tree`.
//   Without a snapshot flag nothing here runs: children run free, as before.
//
//   IPC, on the fork channel (the wire frames ride it too, so order is the
//   point: a frame sent before `step` is in the child's inbox when it runs)
//   child -> parent  {t:'tree-hello'}  first loop top (booted or restored)
//                    {t:'tree-done'}   loop top after a step
//                    {t:'tree-reply', id, ...}
//                    {t:'tree-turn'}   mid-step, blocked on another tree
//                                      process: let the rest of the tree run
//   parent -> child  {t:'tree-step'}   run one batch
//                    {t:'tree-turned'} the turn ran (parent's own service,
//                                      the other children, and up the tree)
//                    {t:'tree-req', id, op: 'save'|'verify'|'arm', file}
//                    {t:'tree-release'} the parent's loop ended: run free
const fs = require('fs');
const os = require('os');
const path = require('path');

const FLAG = 'snapshot-tree-child';
const ROOT_FLAG = 'snapshot-tree-root';
const isTreeMessage = m => m && typeof m.t === 'string' && m.t.startsWith('tree-');

// Every file under dir, as [relative path (posix), bytes], sorted.
function readTree(dir) {
  const out = [];
  const walk = rel => {
    const abs = path.join(dir, rel);
    for (const name of fs.readdirSync(abs).sort()) {
      const r = rel ? rel + '/' + name : name;
      const st = fs.statSync(path.join(abs, name));
      if (st.isDirectory()) { out.push([r + '/', null]); walk(r); }
      else out.push([r, fs.readFileSync(path.join(abs, name))]);
    }
  };
  walk('');
  return out;
}
function writeTree(dir, entries) {
  for (const [rel, bytes] of entries) {
    const abs = path.join(dir, ...rel.split('/').filter(Boolean));
    if (bytes === null) fs.mkdirSync(abs, { recursive: true });
    else { fs.mkdirSync(path.dirname(abs), { recursive: true }); fs.writeFileSync(abs, bytes); }
  }
}

function createProcessTree({ active, getArg, log = console.log }) {
  // '1' (save/load only), 'verify' (count crossings once armed) or
  // 'verify-armed' (born after the root armed: count from birth), or
  // 'verify-deferred' (an earlier seed load must wait for the root's save).
  const childMode = getArg(FLAG, null);
  const isChild = !!(childMode && process.send);
  const entries = [];
  let released = false, requestId = 0, respawn = null, scratch = null, turnHook = null;

  const wake = e => { if (e.waiter) e.waiter(); };
  const next = (e, pred) => new Promise(resolve => {
    const look = () => {
      const i = e.msgs.findIndex(pred);
      if (i >= 0) { e.waiter = null; resolve(e.msgs.splice(i, 1)[0]); }
      else if (e.closed) { e.waiter = null; resolve(null); }
      else e.waiter = look;
    };
    look();
  });
  const send = (e, msg) => {
    if (e.closed || !e.child.connected) return false;
    try { e.child.send(msg); return true; } catch (_) { return false; }
  };
  const drop = e => { const i = entries.indexOf(e); if (i >= 0) entries.splice(i, 1); };
  const hello = async e => {
    if (e.hello) return true;
    const m = await next(e, x => x.t === 'tree-hello');
    // A re-forked child that died before its first loop top failed its
    // restore: the tree is not the saved one.
    if (!m && e.loadFile) throw new Error(`snapshot: child ${e.tag} exited before restoring (see its log)`);
    if (!m) return false;
    e.hello = true;
    if (e.loadFile) { fs.rmSync(e.loadFile, { force: true }); e.loadFile = null; }
    return true;
  };
  const request = async (e, msg) => {
    const id = ++requestId;
    if (!send(e, Object.assign({ t: 'tree-req', id }, msg))) return null;
    const r = await next(e, x => x.t === 'tree-reply' && x.id === id);
    if (r && r.error) throw new Error(`snapshot tree: child ${e.tag}: ${r.error}`);
    return r;
  };
  const tmpDir = () => scratch || (scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-tree-')));
  process.once('exit', () => { if (scratch) fs.rmSync(scratch, { recursive: true, force: true }); });

  // A forked child joins the tree. describe() -> { desc (JSON, re-forks it),
  // files (a directory whose files it needs at boot, or null) }. Called by
  // test/run.js after its own listeners, so a 'close' here sees them done.
  const adopt = (child, tag, describe, loadFile = null) => {
    if (!active) return;
    const e = { child, tag, describe, msgs: [], waiter: null, hello: false, closed: false, loadFile };
    child.on('message', m => { if (isTreeMessage(m)) { e.msgs.push(m); wake(e); } });
    child.once('close', () => { e.closed = true; wake(e); });
    entries.push(e);
  };

  // Arguments a forked child gets on top of its own (snapshot- flags are not
  // in any fingerprint). armed: the root's VERIFY counts crossings already.
  const childArgs = ({ verifying, armed, deferVerifyArm }) =>
    [`--${FLAG}=${verifying ? (armed ? 'verify-armed' : deferVerifyArm ? 'verify-deferred' : 'verify') : '1'}`];

  // One child's batch. While it runs it may ask for turns (see turn()).
  const stepEntry = async e => {
    if (!send(e, { t: 'tree-step' })) return false;
    e.busy = true;
    try {
      for (;;) {
        const m = await next(e, x => x.t === 'tree-done' || x.t === 'tree-turn');
        if (!m) return false;
        if (m.t === 'tree-done') return true;
        await serveTurn(e);
        if (!send(e, { t: 'tree-turned' })) return false;
      }
    } finally { e.busy = false; }
  };
  // Parent loop top, after save/verify (or a turn): run each live child that
  // is not already mid-step one batch.
  const step = async () => {
    if (released) return;
    for (const e of entries.slice()) {
      if (e.busy) continue;
      if (!(await hello(e))) { drop(e); continue; }
      // false: it exited in that batch; its 'close' (exit code, merge) has run.
      if (!(await stepEntry(e))) drop(e);
    }
  };
  // A child of this process is blocked mid-step on the rest of the tree.
  const serveTurn = async () => {
    if (turnHook) await turnHook();
    await step();
    if (isChild && !released) await turn();
  };
  // Child side, mid-step: let the rest of the tree run once. false when
  // there is no tree to wait on (not a child, or released).
  const turn = async () => {
    if (!isChild || released) return false;
    try { process.send({ t: 'tree-turn' }); } catch (_) { released = true; return false; }
    for (;;) {
      const m = await nextFromParent();
      if (m.t === 'tree-turned') return true;
      if (m.t === 'tree-release') { release(); return false; }
    }
  };

  // -> { reason } or { reason: null, children: [{ desc, bytes, files }] }
  const save = async () => {
    const children = [];
    for (const e of entries.slice()) {
      if (!(await hello(e))) { drop(e); continue; }
      const file = path.join(tmpDir(), `save-${process.pid}-${e.tag}.wasnap`);
      const r = await request(e, { op: 'save', file });
      if (!r) require('./refusals').invariant(`child ${e.tag} exited while saving (it answered hello at this loop top)`);
      if (r.reason) return { reason: require('./refusals').assertAllowed(`tree child ${e.tag}`, `child ${e.tag}: ${r.reason}`) };
      const bytes = fs.readFileSync(file);
      fs.rmSync(file, { force: true });
      const d = e.describe();
      // files: a directory to carry whole, or [relative path, bytes] pairs.
      children.push({ desc: d.desc, bytes, files: typeof d.files === 'string' ? readTree(d.files) : d.files || null });
    }
    return { reason: null, children };
  };
  const arm = async () => { for (const e of entries.slice()) if (await hello(e)) await request(e, { op: 'arm' }); };
  // { tag: report } for every live child, its own children folded in.
  const verifyReports = async () => {
    const out = {};
    for (const e of entries.slice()) {
      if (!(await hello(e))) continue;
      const r = await request(e, { op: 'verify' });
      if (r) out[e.tag] = r.report;
    }
    return out;
  };
  // The parent's loop ended (or it is exiting): children run free from here.
  const release = () => {
    if (released) return;
    released = true;
    for (const e of entries) send(e, { t: 'tree-release' });
  };

  // Load: re-fork every saved child. respawn(desc, loadFile, filesDir) is
  // test/run.js's; it forks and calls adopt().
  const restore = (descs, chunks) => {
    if (!descs || !descs.length) return;
    if (!respawn) throw new Error('snapshot: saved with child processes; this run cannot re-fork them');
    for (const desc of descs) {
      const tree = chunks.find(c => c.tag === 'TREE' && c.id === desc.tag);
      if (!tree) throw new Error(`snapshot: no TREE chunk for child ${desc.tag}`);
      const loadFile = path.join(tmpDir(), `load-${process.pid}-${desc.tag}.wasnap`);
      let filesDir = null;
      try {
        fs.writeFileSync(loadFile, tree.data);
        const fil = chunks.find(c => c.tag === 'TFIL' && c.id === desc.tag);
        if (fil) {
          filesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-child-'));
          const { json, blobs } = require('./format').decodeHost(fil.data);
          writeTree(filesDir, json.map(([rel, i]) => [rel, i === null ? null : Buffer.from(blobs[i])]));
        }
        // The synchronous respawn callback takes ownership of filesDir on
        // success; adopt()/hello() retain and retire loadFile as before.
        respawn(desc, loadFile, filesDir);
      } catch (error) {
        // Failed staging or handoff must not leak a partial file tree. Try
        // both resources independently and keep the original restore error.
        if (filesDir) { try { fs.rmSync(filesDir, { recursive: true, force: true }); } catch {} }
        try { fs.rmSync(loadFile, { force: true }); } catch {}
        throw error;
      }
    }
  };

  // ---- child side ----
  const fromParent = [];
  let parentWaiter = null, helloSent = false;
  if (isChild) {
    process.on('message', m => { if (isTreeMessage(m)) { fromParent.push(m); if (parentWaiter) parentWaiter(); } });
    process.once('disconnect', () => { fromParent.push({ t: 'tree-release' }); if (parentWaiter) parentWaiter(); });
  }
  const nextFromParent = () => new Promise(resolve => {
    const look = () => {
      if (fromParent.length) { parentWaiter = null; resolve(fromParent.shift()); } else parentWaiter = look;
    };
    look();
  });
  // Child loop top: report the last step, then serve requests until `step`.
  // handlers: { save(file) -> reason|null, verify() -> report, arm() }.
  const childTop = async handlers => {
    if (!isChild || released) return;
    try { process.send({ t: helloSent ? 'tree-done' : 'tree-hello' }); } catch (_) { released = true; return; }
    helloSent = true;
    for (;;) {
      const m = await nextFromParent();
      if (m.t === 'tree-release') { release(); return; }
      if (m.t === 'tree-step') return;
      if (m.t !== 'tree-req') continue;
      let reply;
      try {
        if (m.op === 'save') reply = { reason: await handlers.save(m.file) };
        else if (m.op === 'verify') reply = { report: await handlers.verify() };
        else if (m.op === 'arm') { await handlers.arm(); reply = {}; }
        else reply = { error: `unknown op ${m.op}` };
      } catch (e) { reply = { error: String(e && e.stack || e).slice(0, 4000) }; }
      try { process.send(Object.assign({ t: 'tree-reply', id: m.id }, reply)); } catch (_) { /* parent gone */ }
    }
  };

  return {
    childMode, isChild, active,
    verifyMode: !!(childMode && childMode.startsWith('verify')),
    bornArmed: childMode === 'verify-armed',
    deferVerifyArm: childMode === 'verify-deferred',
    childArgs, adopt, step, turn, save, arm, verifyReports, release, restore, childTop,
    // This process's own service during a child's turn (the com part's).
    setTurnHook: fn => { turnHook = fn; },
    hasChildren: () => entries.length > 0,
    setRespawn: fn => { respawn = fn; },
    get released() { return released; },
  };
}

// The fingerprint of a child whose arguments name its private temp root
// (--snapshot-tree-root=DIR): DIR is not execution, it is where this copy of
// the child's files happens to live.
function normalizeTreeRoot(argv) {
  const root = (argv.find(a => a.startsWith(`--${ROOT_FLAG}=`)) || '').slice(ROOT_FLAG.length + 3);
  return root ? argv.map(a => a.split(root).join('<tree-root>')) : argv;
}

// TFIL chunk payload for readTree() entries (no base64: blobs).
function encodeFiles(entries) {
  const blobs = [];
  const json = entries.map(([rel, bytes]) => [rel, bytes === null ? null : blobs.push(new Uint8Array(bytes)) - 1]);
  return require('./format').encodeHost(json, blobs);
}

module.exports = { createProcessTree, normalizeTreeRoot, encodeFiles, readTree, writeTree, FLAG, ROOT_FLAG };
