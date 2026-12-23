'use strict';
// Real sessions, a tiny Wasm import, two instances per process and a nested
// fork tree. No game files or retained run artifacts are needed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { fork } = require('node:child_process');
const { createSnapshotSession } = require('../lib/snapshot/session');
const format = require('../lib/snapshot/format');

const section = (id, bytes) => [id, bytes.length, ...bytes];
// (import "env" "hit" (func (param i32) (result i32)))
// (global (mut i32) (i32.const 0))
// (func (export "run") (param i32) local.get 0 call 0 drop)
const source = Buffer.from([0,97,115,109,1,0,0,0,
  ...section(1, [2,96,1,127,1,127,96,1,127,0]),
  ...section(2, [1,3,101,110,118,3,104,105,116,0,0]),
  ...section(3, [1,1]), ...section(6, [1,127,1,65,0,11]),
  ...section(7, [1,3,114,117,110,0,1]),
  ...section(10, [1,7,0,32,0,16,0,26,11])]);

function make(args, depth = 2, changedDepth = -1) {
  const session = createSnapshotSession({ getArg: (n,d) => args[n] ?? d,
    hasFlag: n => args[n] === true, log: () => {}, fingerprint: ['authored-import-window'] });
  const bytes = session.prepareBytes(source), instances = [], children = [], calls = [];
  session.bindMemory(new WebAssembly.Memory({ initial: 1 }));
  session.registry.register({ id: 'authored', version: 1,
    quiesce: ({batch}) => args.refuseAt === batch
      ? require('../lib/snapshot/refusals').nonHermetic('control-lease', 'authored external lease until batch 3') : null,
    save: () => ({ json: { complete: true }, blobs: [Uint8Array.of(7,8,9)] }),
    restore: ({json,blobs}) => { assert.deepEqual(json, {complete:true}); assert.deepEqual(blobs, [Uint8Array.of(7,8,9)]); } });
  for (let i = 0; i < 2; i++) {
    const host = session.wrapImports({ hit: value => { calls.push(value); return value + 1; } }, i);
    const instance = new WebAssembly.Instance(new WebAssembly.Module(bytes), { env: host });
    session.addInstance(instance.exports, i ? 'coop' : 'main', i);
    instances.push(instance.exports);
  }
  function spawn(loadFile, desc = { tag: 'child', depth: depth - 1 }) {
    const child = fork(__filename, [...session.treeChildArgs(),
      ...(loadFile ? ['--snapshot-load=' + loadFile] : [])], {
      env: { ...process.env, SNAP_WINDOW_CHILD: '1', SNAP_WINDOW_DEPTH: String(desc.depth),
        SNAP_WINDOW_CHANGED: String(changedDepth) }, stdio: ['ignore','inherit','inherit','ipc'] });
    const joined = new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('close', (code, signal) => code === 0 && !signal ? resolve() : reject(Error(`child ${code}/${signal}`)));
    });
    children.push({ child, joined });
    session.tree.adopt(child, desc.tag, () => ({ desc, files: null }), loadFile);
  }
  session.tree.setRespawn((desc, file) => spawn(file, desc));
  return { session, calls,
    async start() { const b = await session.restoreAtStart(); if (!args['snapshot-load'] && depth) spawn(); return b; },
    run(batch) { instances.forEach((e,i) => e.run(batch * 10 + i + (depth === changedDepth && batch === 4 ? 1 : 0))); },
    async close() { session.finish(); await Promise.all(children.map(c => c.joined)); },
    kill() { session.tree.release(); for (const {child} of children) child.kill(); } };
}

async function childMain() {
  const args = Object.fromEntries(process.argv.slice(2).map(a => { const i = a.indexOf('='); return [a.slice(2,i), a.slice(i+1)]; }));
  const m = make(args, +process.env.SNAP_WINDOW_DEPTH, +process.env.SNAP_WINDOW_CHANGED);
  try {
    for (let batch = await m.start();; batch++) {
      await m.session.atLoopTop(batch);
      if (m.session.tree.released) break;
      m.run(batch);
    }
    await m.close(); process.disconnect();
  } catch (e) { m.kill(); throw e; }
}

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'snapshot-crossing-window-'));
  const listeners = new Set(process.listeners('exit'));
  async function phase(name, args, changedDepth = -1) {
    const report = path.join(dir, name + '.json');
    const m = make({ ...args, 'snapshot-verify-at': '6:' + report }, 2, changedDepth);
    try {
      for (let batch = await m.start(); batch <= 6; batch++) {
        if (await m.session.atLoopTop(batch) === 'stop') break;
        m.run(batch);
      }
      await m.close();
      return { report: JSON.parse(fs.readFileSync(report)),
        parts: JSON.parse(fs.readFileSync(path.join(dir, name + '.parts.json'))), calls: m.calls };
    } catch (e) { m.kill(); throw e; }
  }
  function assertWindow(result, from) {
    const visit = (report, parts) => {
      assert.equal(report.from, from);
      assert.equal(report.batch, 6);
      assert.equal(report.crossings, (6 - from) * 2, 'every instance import after S counts, including before endpoint save');
      assert.equal(report.instances, 2);
      if (parts) for (const child of Object.values(parts.tree.json)) visit(child);
    };
    visit(result.report, result.parts);
  }
  try {
    const seed = path.join(dir, 'seed.wasnap'), s = path.join(dir, 'S.wasnap');
    const earn = make({ 'snapshot-save': '1:' + seed, 'snapshot-save-exit': true });
    for (let b = await earn.start();; b++) {
      if (await earn.session.atLoopTop(b) === 'stop') break;
      earn.run(b);
    }
    await earn.close();
    const a = await phase('A', { 'snapshot-load': seed,
      'snapshot-save': `3:${s},4:${path.join(dir,'middle.wasnap')},6:${path.join(dir,'end.wasnap')}` });
    const c = await phase('C', { 'snapshot-load': s, 'snapshot-save': '6:' + path.join(dir,'c-end.wasnap') });
    assert(a.calls.includes(10) && a.calls.includes(20), 'A really executes authentic imports between seed and S');
    assert(!c.calls.includes(20), 'C starts at the newly earned checkpoint');
    assertWindow(a, 3); assertWindow(c, 3);
    assert.deepEqual(a.report, c.report, 'equal actual S..END import windows pass');
    assert.deepEqual(a.parts, c.parts, 'nested process reports use the same actual boundary');
    const nested = format.readSnapshot(s).find(x => x.tag === 'TREE');
    const childSnapshot = path.join(dir, 'child.wasnap');
    fs.writeFileSync(childSnapshot, nested.data);
    const nestedAgain = format.readSnapshot(childSnapshot).find(x => x.tag === 'TREE');
    assert(nestedAgain, 'real grandchild participates in save/restore');
    for (const depth of [2,1,0]) {
      const bad = await phase('changed-' + depth, { 'snapshot-load': s }, depth);
      assert.equal(bad.report.crossings, c.report.crossings);
      assert.notDeepEqual(bad.report, c.report, 'changed post-S import fails at depth ' + depth);
      if (depth === 2) assert.notDeepEqual(bad.report.crossingDigest, c.report.crossingDigest);
      else assert.notEqual(bad.report.parts.tree, c.report.parts.tree);
    }
    const ordinary = await phase('ordinary', { 'snapshot-save': '3:' + path.join(dir,'ordinary.wasnap') });
    assertWindow(ordinary, 3);
    assert.deepEqual(ordinary.report, c.report, 'ordinary no-seed mode stays correct');
    const slid = await phase('slide', { 'snapshot-load': seed, refuseAt: 2,
      'snapshot-save': '2+2:' + path.join(dir,'slide.wasnap') });
    assertWindow(slid, 3); assert.deepEqual(slid.report, c.report, 'arm at actual successful S after refusal, not requested batch');
    const reuse = await phase('reuse', { 'snapshot-load': s, 'snapshot-save': '6:' + path.join(dir,'reuse-end.wasnap') });
    assertWindow(reuse, 3); assert.deepEqual(reuse.report, c.report, 'reuse keeps load origin through endpoint save');
    console.log('PASS snapshot crossing window: authentic pre/post-S imports, two instances, nested tree, post-S negatives, ordinary and reuse');
  } finally {
    for (const listener of process.listeners('exit')) if (!listeners.has(listener)) process.removeListener('exit', listener);
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

(process.env.SNAP_WINDOW_CHILD ? childMain() : main()).catch(e => { console.error(e); process.exitCode = 1; });
