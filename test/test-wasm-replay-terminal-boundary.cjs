#!/usr/bin/env node
'use strict';

// Tiny authored WARP streams, no retained recordings or game execution.
// A valid final hash must not hide an unconsumed suffix or segment tail.
const assert = require('node:assert/strict');
const { compile } = require('../tools/watx.js');
const Sigs = require('../tools/wasm-replay/wasm-sigs.js');
const L = require('../tools/wasm-replay/log-format.js');
const Replay = require('../tools/wasm-replay/replay-core.js');
const wasm = compile(`
  (import "host" "memory" (memory 1 1 shared))
  (func (export "set_mode") (param i32) (effects))
  (func (export "run") (effects))
`, new Map(), { mode: 'production' }).wasmBinary;
const sigs = Sigs.parse(wasm);
const runIndex = sigs.exports.findIndex(e => e.name === 'run');
const memory = new Uint32Array(65536 / 4);
const full = L.hashWords(memory, 0, memory.length);
const guest = L.hashSpans(memory, [0, 65536], []);
let checks = 0;
const checked = (name, f) => { f(); checks++; console.log('PASS ' + name); };

function fixture(version, settings, segmented) {
  const header = [L.MAGIC, version, 1, 1, sigs.funcImports.length,
    sigs.exports.length, wasm.length, L.fnvBytes(wasm)];
  const setup = [L.T_SNAP, 1, 0, 0, L.T_MARK, 1, 10];
  const end = [L.T_XCALL, runIndex, 0, L.T_XRET, L.T_MARK, 1, 11,
    L.T_HASH, ...full,
    ...(version >= 2 ? [L.T_GHASH, 1, 0, 65536, 0, 0, ...guest] : []), L.T_END];
  return {
    log: new Uint32Array([...header, ...setup, ...(segmented ? [L.T_SEG, 1] : end)]),
    continuation: new Uint32Array([L.SEG_MAGIC, 1, header[7], ...end]),
    settings, segmented
  };
}
function replay(f, overrides = {}) {
  return Replay.run({ wasm, log: f.log, WasmSigs: Sigs, WarpLog: L,
    now: () => 0, hash: f.settings ? 'guest' : 'full',
    set: f.settings ? [{ name: 'set_mode', value: 0 }, { name: 'set_mode', value: 1 }] : [],
    segment: n => { assert.equal(n, 1); return f.continuation; }, ...overrides });
}
const append = (words, tail) => new Uint32Array([...words, ...tail]);
for (const version of [1, 2, 3]) for (const settings of [false, true]) {
  if (settings && version === 1) continue;
  for (const segmented of version === 3 ? [false, true] : [false]) {
    const f = fixture(version, settings, segmented);
    const label = `v${version}/${settings ? 'settings guest' : 'ordinary full'}/${segmented ? 'chain' : 'single'}`;
    checked(label + ' valid exact boundary', () => {
      const r = replay(f);
      assert.equal(r.ok, true);
      assert.equal(r.runCalls, 1);
      assert.equal(r.firstMark, 10);
      assert.equal(r.lastMark, 11);
    });
    for (const suffix of [[0], [L.T_END], [L.T_MARK, 1, 12], [L.T_SEG, 2]]) {
      checked(label + ' rejects END suffix ' + suffix.join(','), () => {
        const bad = { ...f };
        const field = segmented ? 'continuation' : 'log';
        bad[field] = append(f[field], suffix);
        assert.throws(() => replay(bad), e => e instanceof Replay.ReplayDivergence && /END.*trailing/.test(e.message));
      });
    }
    checked(label + ' rejects missing END', () => {
      const field = segmented ? 'continuation' : 'log';
      assert.throws(() => replay({ ...f, [field]: f[field].slice(0, -1) }), Replay.ReplayDivergence);
    });
    if (segmented) {
      for (const suffix of [[0], [L.T_END], [L.T_MARK, 1, 12]]) {
        checked(label + ' rejects SEG suffix before loading successor', () => {
          let reads = 0;
          assert.throws(() => replay({ ...f, log: append(f.log, suffix) }, {
            segment: () => { reads++; return f.continuation; }
          }), e => e instanceof Replay.ReplayDivergence && /SEG.*trailing/.test(e.message));
          assert.equal(reads, 0);
        });
      }
      checked(label + ' rejects truncated SEG', () => {
        assert.throws(() => replay({ ...f, log: f.log.slice(0, -1) }), Replay.ReplayDivergence);
      });
      checked(label + ' rejects foreign continuation', () => {
        const bad = f.continuation.slice(); bad[2] ^= 1;
        assert.throws(() => replay({ ...f, continuation: bad }), /is not segment 1 of this log/);
      });
    }
  }
}
// Conversion must validate before publishing, including when --out is used.
// Each case owns a tiny disk directory; no retained logs or engine processes.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { splitLog } = require('../tools/wasm-replay/segment.js');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'warp-split-terminal-'));
const bytes = words => Buffer.from(new Uint32Array(words).buffer);
function tree(p) {
  return fs.readdirSync(p).sort().map(n => [n, fs.readFileSync(path.join(p, n)).toString('hex')]);
}
function noDescriptors(f) {
  const open = fs.openSync, close = fs.closeSync, live = new Set();
  fs.openSync = (...args) => { const fd = open(...args); live.add(fd); return fd; };
  fs.closeSync = fd => { close(fd); live.delete(fd); };
  try { f(); assert.equal(live.size, 0, 'all opened descriptors closed'); }
  finally {
    fs.openSync = open; fs.closeSync = close;
    for (const fd of live) close(fd);
  }
}
try {
  let serial = 0;
  const single = fixture(2, false, false).log;
  const header = [...single.slice(0, L.HEADER_WORDS)];
  const malformed = [
    ['trailing word', bytes([...single, 0])],
    ['second END', bytes([...single, L.T_END])],
    ['trailing byte', Buffer.concat([bytes(single), Buffer.from([1])])],
    ['open export', bytes([...header, L.T_XCALL, runIndex, 0, L.T_END])],
    ['mismatched return', bytes([...header, L.T_XCALL, runIndex, 0, L.T_IRET, L.T_END])],
    ['mismatched throw', bytes([...header, L.T_XCALL, runIndex, 0, L.T_ITHROW, L.T_END])],
    ['missing END', bytes(single.slice(0, -1))],
    ['truncated header', bytes(header.slice(0, 7))],
    ['truncated mark', bytes([...header, L.T_MARK])],
    ['truncated memory', bytes([...header, L.T_MEM, 1, 0, 16, 1])],
    ['oversized memory length', bytes([...header, L.T_MEM, 1, 0, 0xffffffff, L.T_END])],
    ['truncated pages', bytes([...header, L.T_SNAP, 1, 0, L.SNAP_PAGES_FOLLOW, L.T_PAGES, 1])],
    ['unterminated pages', bytes([...header, L.T_SNAP, 1, 0, L.SNAP_PAGES_FOLLOW, L.T_END])],
    ['truncated call', bytes([...header, L.T_XCALL, runIndex])],
    ['bad magic', bytes([0, ...single.slice(1)])]
  ];
  for (const [label, input] of malformed) for (const mode of ['in place', 'existing output', 'new output']) {
    checked(`split rejects ${label}/${mode} and preserves artifacts`, () => {
      const p = path.join(dir, String(serial++)); fs.mkdirSync(p);
      const log = path.join(p, 'in.warp'), out = mode === 'in place' ? undefined : path.join(p, 'out.warp');
      fs.writeFileSync(log, input);
      fs.writeFileSync(log + '.s1', 'old input continuation');
      fs.writeFileSync(log + '.split-tmp', 'old staging name is not ours');
      if (mode === 'existing output') {
        fs.writeFileSync(out, 'old destination'); fs.writeFileSync(out + '.s1', 'old continuation');
      }
      const before = tree(p);
      noDescriptors(() => assert.throws(() => splitLog({ log, out, wasm, segmentBytes: 1 }), /split:/));
      assert.deepEqual(tree(p), before, 'source, existing destinations and directory entries unchanged');
    });
  }
  for (const alias of ['relative', 'symlink', 'hardlink', 'continuation', 'continuation hardlink']) for (const malformed of [false, true]) {
    checked(`split rejects source ${alias} alias/${malformed ? 'unfinished' : 'valid'} without mutation`, () => {
      const p = path.join(dir, String(serial++)); fs.mkdirSync(p);
      let log = path.join(p, 'in.warp'), out = path.join(p, 'out.warp');
      if (alias === 'continuation') log = out + '.s1';
      fs.writeFileSync(log, bytes(malformed ? single.slice(0, -1) : single));
      if (alias === 'relative') out = p + '/./in.warp';
      if (alias === 'symlink') fs.symlinkSync('in.warp', out);
      if (alias === 'hardlink') fs.linkSync(log, out);
      if (alias === 'continuation hardlink') fs.linkSync(log, out + '.s1');
      const before = tree(p), links = fs.readdirSync(p).map(n => fs.lstatSync(path.join(p, n)).ino);
      noDescriptors(() => assert.throws(() => splitLog({ log, out, wasm, segmentBytes: 1 }), malformed ? /aliases the source|ends without END/ : /aliases the source/));
      assert.deepEqual(tree(p), before);
      assert.deepEqual(fs.readdirSync(p).map(n => fs.lstatSync(path.join(p, n)).ino), links);
    });
  }
  checked('split cleans staged files and descriptors after a write failure', () => {
    const p = path.join(dir, String(serial++)); fs.mkdirSync(p);
    const log = path.join(p, 'in.warp'), out = path.join(p, 'out.warp');
    fs.writeFileSync(log, bytes(single)); fs.writeFileSync(out, 'old output');
    const before = tree(p), write = fs.writeSync;
    try {
      fs.writeSync = () => { throw new Error('authored write failure'); };
      noDescriptors(() => assert.throws(() => splitLog({ log, out, wasm, segmentBytes: 1 }), /authored write failure/));
    } finally { fs.writeSync = write; }
    assert.deepEqual(tree(p), before);
  });
  // Exercise actual splitLog publication, with a different valid recording
  // already at the destination. A shared module fingerprint cannot detect a
  // mixture of these two chains, so check both bytes and replayed marks.
  const readWords = file => {
    const b = fs.readFileSync(file);
    return Uint32Array.from({ length: b.length / 4 }, (_, i) => b.readUInt32LE(i * 4));
  };
  for (const mode of ['existing chain', 'new output', 'in place']) {
    for (const failure of ['continuation 1', 'continuation 3', 'continuation 6', 'entry', 'none']) {
      checked(`split publication ${failure}/${mode} preserves or replaces recording`, () => {
        const p = path.join(dir, String(serial++)); fs.mkdirSync(p);
        const log = path.join(p, 'in.warp'), dest = mode === 'in place' ? log : path.join(p, 'out.warp');
        const fresh = single.slice();
        for (let i = L.HEADER_WORDS; i < fresh.length; i++) {
          if (fresh[i] === L.T_MARK) { fresh[i + 2] += 10; i += 2; }
        }
        fs.writeFileSync(log, bytes(single));
        if (mode === 'existing chain') splitLog({ log, out: dest, wasm, segmentBytes: 1 });
        fs.writeFileSync(log, bytes(fresh));
        if (mode === 'in place') fs.writeFileSync(dest + '.s1', 'preexisting unused continuation');
        // These names belong to other work, including unused old successors.
        fs.writeFileSync(dest + '.s99', 'unrelated successor');
        fs.writeFileSync(dest + '.split-tmp', 'foreign staging');
        fs.mkdirSync(path.join(p, '.warp-split-foreign'));
        fs.writeFileSync(path.join(p, '.warp-split-foreign', 'keep'), 'foreign');
        const snapshot = () => fs.readdirSync(p).sort().map(n => [n,
          fs.statSync(path.join(p, n)).isDirectory() ? fs.readdirSync(path.join(p, n)) : fs.readFileSync(path.join(p, n)).toString('hex')]);
        const before = snapshot(), rename = fs.renameSync;
        const failPath = failure === 'entry' ? dest : dest + '.s' + failure.split(' ')[1];
        let injected = 0;
        try {
          fs.renameSync = (from, to) => {
            if (failure !== 'none' && to === failPath && !injected++) {
              const e = new Error('authored publication EACCES'); e.code = 'EACCES'; throw e;
            }
            return rename(from, to);
          };
          noDescriptors(() => {
            const convert = () => splitLog({ log, out: mode === 'in place' ? undefined : dest, wasm, segmentBytes: 1 });
            if (failure === 'none') assert.ok(convert().segments > 3);
            else assert.throws(convert, /authored publication EACCES/);
          });
        } finally { fs.renameSync = rename; }
        if (failure !== 'none') {
          assert.ok(injected > 0, 'fault reached actual publication');
        }
        if (failure === 'none' || mode === 'existing chain') {
          const r = replay({ ...fixture(2, false, false), log: readWords(dest) }, {
            segment: n => readWords(L.segmentPath(dest, n))
          });
          assert.equal(r.ok, true);
          assert.equal(r.firstMark, failure === 'none' ? 20 : 10, 'prior destination must still replay its original marks after publication failure');
          assert.equal(r.lastMark, failure === 'none' ? 21 : 11);
        }
        if (failure !== 'none') assert.deepEqual(snapshot(), before, 'failed publication restores all prior bytes and names');
        if (mode !== 'in place') assert.deepEqual(fs.readFileSync(log), bytes(fresh));
        assert.equal(fs.readFileSync(dest + '.s99', 'utf8'), 'unrelated successor');
        assert.equal(fs.readFileSync(dest + '.split-tmp', 'utf8'), 'foreign staging');
        assert.deepEqual(fs.readdirSync(p).filter(n => n.startsWith('.warp-split-')), ['.warp-split-foreign']);
      });
    }
  }
  for (const failure of ['backup', 'rollback']) {
    checked(`split ${failure} failure preserves originals or retains recovery links`, () => {
      const p = path.join(dir, String(serial++)); fs.mkdirSync(p);
      const log = path.join(p, 'in.warp'), dest = path.join(p, 'out.warp');
      fs.writeFileSync(log, bytes(single));
      splitLog({ log, out: dest, wasm, segmentBytes: 1 });
      const before = tree(p), oldS3 = fs.readFileSync(dest + '.s3');
      const link = fs.linkSync, rename = fs.renameSync;
      let faults = 0, error;
      try {
        fs.linkSync = (from, to) => {
          if (failure === 'backup' && to.endsWith('previous-3')) {
            faults++; throw new Error('authored backup failure');
          }
          return link(from, to);
        };
        fs.renameSync = (from, to) => {
          if (failure === 'rollback' && (to === dest + '.s6' || from.endsWith('previous-3'))) {
            faults++; throw new Error('authored ' + (from.endsWith('previous-3') ? 'rollback' : 'publication') + ' failure');
          }
          return rename(from, to);
        };
        noDescriptors(() => {
          try { splitLog({ log, out: dest, wasm, segmentBytes: 1 }); }
          catch (e) { error = e; }
          assert.ok(error, 'fault must fail the conversion');
        });
      } finally { fs.linkSync = link; fs.renameSync = rename; }
      assert.equal(faults, failure === 'backup' ? 1 : 2);
      if (failure === 'backup') {
        assert.match(error.message, /authored backup failure/);
        assert.deepEqual(tree(p), before);
      } else {
        assert.ok(error instanceof AggregateError);
        assert.match(error.message, /recovery files retained/);
        assert.match(error.cause.message, /publication/);
        assert.equal(error.errors.length, 2);
        const stages = fs.readdirSync(p).filter(n => n.startsWith('.warp-split-'));
        assert.equal(stages.length, 1);
        assert.deepEqual(fs.readFileSync(path.join(p, stages[0], 'previous-3')), oldS3);
        assert.deepEqual(fs.readFileSync(log), bytes(single));
      }
    });
  }
  // Faults apply only during splitLog and only to its source/window, source/
  // copy buffer or staged output buffer. Real syscalls perform the short
  // transfers, including advancing the implicit write position by actual bytes.
  for (const site of ['window', 'copy', 'flush']) {
    for (const fault of ['short', 'zero', 'partial then zero', 'partial then error']) {
      for (const mode of ['existing chain', 'in place', 'new output']) for (const segmentBytes of [1, 1 << 20]) {
        checked(`split IO ${site}/${fault}/${mode}/${segmentBytes}`, () => {
          const p = path.join(dir, String(serial++)); fs.mkdirSync(p);
          const log = path.join(p, 'in.warp'), dest = mode === 'in place' ? log : path.join(p, 'out.warp');
          fs.writeFileSync(log, bytes(single));
          if (mode === 'existing chain') splitLog({ log, out: dest, wasm, segmentBytes });
          // A pristine conversion is also the byte oracle, not just a hash.
          const oracle = path.join(p, 'oracle.warp');
          const expected = splitLog({ log, out: oracle, wasm, segmentBytes });
          const expectedBytes = Array.from({ length: expected.segments }, (_, n) => fs.readFileSync(n ? L.segmentPath(oracle, n) : oracle));
          fs.writeFileSync(dest + '.s99', 'foreign successor');
          fs.writeFileSync(dest + '.split-tmp', 'foreign staging');
          fs.linkSync(log, path.join(p, 'source-hardlink'));
          fs.symlinkSync('in.warp', path.join(p, 'source-symlink'));
          const before = tree(p), sourceInode = fs.statSync(log).ino;
          const read = fs.readSync, write = fs.writeSync;
          let calls = 0, transferred = 0, result;
          const transfer = (fn, fd, b, offset, length, position) => {
            calls++;
            // This guard turns an accidental retry-on-zero spin into a finite
            // test failure; tiny fixtures never need this many real calls.
            assert.ok(calls <= single.byteLength * 2, 'bounded IO attempts');
            if (fault === 'zero' || (fault === 'partial then zero' && calls > 1)) return 0;
            if (fault === 'partial then error' && calls > 1) throw new Error('authored mid-transfer IO error');
            const count = fn(fd, b, offset, Math.min(length, [1, 3, 7][(calls - 1) % 3]), position);
            transferred += count;
            return count;
          };
          noDescriptors(() => {
            try {
              fs.readSync = (fd, b, offset, length, position) => {
                const match = b.length === (site === 'window' ? 1 << 23 : 1 << 24);
                if (site !== 'flush' && match && fs.fstatSync(fd).ino === sourceInode)
                  return transfer(read, fd, b, offset, length, position);
                return read(fd, b, offset, length, position);
              };
              fs.writeSync = (fd, b, offset, length, position) => {
                if (site === 'flush' && b.length === 1 << 24)
                  return transfer(write, fd, b, offset, length, position);
                return write(fd, b, offset, length, position);
              };
              const convert = () => splitLog({ log, out: mode === 'in place' ? undefined : dest, wasm, segmentBytes });
              if (fault === 'short') result = convert();
              else assert.throws(convert, fault === 'partial then error' ? /authored mid-transfer IO error/ : /split:.*(EOF|progress)/);
            } finally { fs.readSync = read; fs.writeSync = write; }
          });
          assert.ok(calls > 0, 'fault reached actual splitter IO');
          if (fault.startsWith('partial')) assert.ok(transferred > 0 && calls === 2, 'fault followed real partial progress');
          if (fault === 'short') {
            assert.equal(result.outBytes, expectedBytes.reduce((n, b) => n + b.length, 0));
            assert.equal(result.segments, expected.segments);
            expectedBytes.forEach((b, n) => assert.deepEqual(fs.readFileSync(n ? L.segmentPath(dest, n) : dest), b));
            const r = replay({ ...fixture(2, false, false), log: readWords(dest) }, {
              segment: n => readWords(L.segmentPath(dest, n))
            });
            assert.equal(r.ok, true); assert.equal(r.firstMark, 10); assert.equal(r.lastMark, 11);
          } else {
            assert.deepEqual(tree(p), before, 'failed transfer preserves every prior byte and path');
            if (mode === 'existing chain') assert.equal(replay({ ...fixture(2, false, false), log: readWords(dest) }, {
              segment: n => readWords(L.segmentPath(dest, n))
            }).ok, true);
          }
          if (mode !== 'in place' || fault !== 'short') assert.deepEqual(fs.readFileSync(log), bytes(single));
          assert.deepEqual(fs.readFileSync(path.join(p, 'source-hardlink')), bytes(single));
          assert.equal(fs.lstatSync(path.join(p, 'source-hardlink')).ino, sourceInode);
          assert.equal(fs.readlinkSync(path.join(p, 'source-symlink')), 'in.warp');
          assert.equal(fs.readFileSync(dest + '.s99', 'utf8'), 'foreign successor');
          assert.equal(fs.readFileSync(dest + '.split-tmp', 'utf8'), 'foreign staging');
          assert.ok(fs.readdirSync(p).every(n => !n.startsWith('.warp-split-')));
        });
      }
    }
  }
  for (const version of [1, 2, 3]) for (const mode of ['in place', 'explicit same path', 'output']) for (const segmentBytes of [1, 1 << 20]) {
    checked(`split valid v${version}/${mode}/${segmentBytes} publishes replayable output`, () => {
      const p = path.join(dir, String(serial++)); fs.mkdirSync(p);
      const log = path.join(p, 'in.warp'), out = mode === 'output' ? path.join(p, 'out.warp') : mode === 'explicit same path' ? log : undefined;
      const f = fixture(version, false, false), original = bytes(f.log);
      fs.writeFileSync(log, original);
      let result;
      noDescriptors(() => { result = splitLog({ log, out, wasm, segmentBytes }); });
      const dest = out || log;
      const read = file => {
        const b = fs.readFileSync(file), a = [];
        for (let i = 0; i < b.length; i += 4) a.push(b.readUInt32LE(i));
        return Uint32Array.from(a);
      };
      assert.equal(result.segments > 1, segmentBytes === 1);
      assert.equal(read(dest)[1], 3);
      const r = replay({ ...f, log: read(dest) }, { segment: n => read(L.segmentPath(dest, n)) });
      assert.equal(r.ok, true); assert.equal(r.runCalls, 1);
      if (mode === 'output') assert.deepEqual(fs.readFileSync(log), original);
      assert.ok(fs.readdirSync(p).every(n => !n.startsWith('.warp-split-')));
    });
  }
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
console.log(`test-wasm-replay-terminal-boundary: ${checks} checks passed`);
