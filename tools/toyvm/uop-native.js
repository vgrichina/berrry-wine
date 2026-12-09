#!/usr/bin/env node
'use strict';
// What do SpiderMonkey Ion and V8 TurboFan make of E1's `$run` under the
// current locals knobs (TOYVM_TEMPLOC / WINSLOT / PROMOTE / RANGE / PACK /
// CALLSAFE, read from the environment like every toyvm run)?
//
//   node tools/toyvm/uop-native.js [--engine=sm,v8] [--json=OUT] [--listing=DIR]
//   TOYVM_NATMARK=1 node tools/toyvm/uop-native.js ...    # + per-variant arms
//
// Builds the E1 module exactly as a run would (uop-wasm.js e1Wat), compiles
// it in each engine's optimizing tier through tools/wasm-native.js, and
// reports for `$run`, on THIS host's architecture: code bytes, instructions,
// memory accesses, stack (spill/fill) accesses split into those within a few
// instructions of a call -- callSafe's save/restore and the ABI around host
// calls, off the hot path -- and the rest (`hot`), which are loop-body spills.
//
// With TOYVM_NATMARK=1 every E1 case opens with a marker store (uop-wasm.js
// loopWat), and each variant's native arm is attributed: instructions, memory
// accesses and stack accesses from its marker to the next one in address
// order, the marker itself not counted, plus the dispatch head that every µop
// runs. A marker is one more store per arm, so a NATMARK build is for counting
// structure, never for timing. uop-memops.js --native weighs the arms by the
// dynamic census into native instructions per µop.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const arg = (n, d) => { const h = process.argv.find((a) => a.startsWith(`--${n}=`)); return h ? h.slice(n.length + 3) : d; };
const root = path.join(__dirname, '..', '..');
const WN = require(path.join(root, 'tools', 'wasm-native.js'));
const W = require('./uop-wasm');
const { compileWat } = require(path.join(root, 'lib', 'compile-wat.js'));

const x86 = process.arch === 'x64';
const isCall = (mn) => (x86 ? /^call/.test(mn) : /^blr?$/.test(mn));
const isMem = (mn, ops) => (x86 ? /\(/.test(ops) && mn !== 'lea' && !/^nop/.test(mn) : /^(ld|st)/.test(mn));
// SpiderMonkey arm64 addresses its wasm frame through x20 (a copy of sp)
const stackRe = (engine) => (x86 ? /\((%rsp|%rbp)/ : engine === 'sm' ? /\[(sp|x20|x29)\b/ : /\[(sp|x29)\b/);
const NEAR = 12;

function version(engine, shell) {
  if (engine === 'sm') return execFileSync(shell, ['--version'], { encoding: 'utf8' }).trim();
  const f = path.join(os.tmpdir(), `uop-native-v-${process.pid}.js`);
  fs.writeFileSync(f, 'print(version())');
  try { return 'V8 ' + execFileSync(shell, [f], { encoding: 'utf8' }).trim(); } finally { fs.unlinkSync(f); }
}

function perArm(ins, re) {
  const marks = [];
  ins.forEach((x, i) => {
    if (x86) {
      const m = /\$0x5ea([0-9a-f]{5})\b/.exec(x.ops);
      if (m) marks.push({ i, k: parseInt(m[1], 16), n: 1 });
      return;
    }
    // arm64: mov wN, #lo ; movk wN, #0x5ea0, lsl #16 ; str wN, [...]
    const m = /^([wx]\d+), #0x5ea0, lsl #16$/.exec(x.ops);
    if (x.mn !== 'movk' || !m) return;
    let lo = 0, first = i;
    for (let j = i - 1; j >= Math.max(0, i - 3); j--) {
      const q = new RegExp('^' + m[1] + ', #(0x[0-9a-f]+|\\d+)$').exec(ins[j].ops);
      if (ins[j].mn === 'mov' && q) { lo = Number(q[1]); first = j; break; }
    }
    marks.push({ i: first, k: lo, n: i - first + 2 });
  });
  const keys = W.e1Keys();
  const isBr = (x) => (x86 ? x.mn === 'jmp' && /\*/.test(x.ops) : x.mn === 'br');
  const isUncond = (x) => (x86 ? x.mn === 'jmp' && !/\*/.test(x.ops) : x.mn === 'b');
  const tgt = (x) => { const m = /(?:^|[ ,])0x([0-9a-f]+)\b/.exec(x.ops); return m ? parseInt(m[1], 16) : null; };
  const count = (body) => ({ insns: body.length, mem: body.filter((x) => isMem(x.mn, x.ops)).length,
    stack: body.filter((x) => isMem(x.mn, x.ops) && re.test(x.ops)).length });
  const byKey = {};
  marks.sort((a, b) => a.i - b.i);
  for (let q = 0; q < marks.length; q++) {
    const { i, k, n } = marks[q];
    byKey[keys[k].replace(/:m*$/, "")] = count(ins.slice(i + n, q + 1 < marks.length ? marks[q + 1].i : ins.length));
  }
  // the head: the commonest back-jump target, to the first table jump after it
  const cnt = new Map();
  for (const x of ins) if (isUncond(x)) { const t = tgt(x); if (t !== null) cnt.set(t, (cnt.get(t) || 0) + 1); }
  const headAt = cnt.size ? [...cnt].sort((a, b) => b[1] - a[1])[0][0] : -1;
  const h = ins.findIndex((x) => x.a === headAt);
  let e = h;
  while (e >= 0 && e < ins.length && !isBr(ins[e])) e++;
  const head = h >= 0 ? ins.slice(h, e + 1) : [];
  return { head: { ...count(head), listing: head.map((x) => `${x.mn} ${x.ops}`) },
    marks: marks.length, variants: keys.length, byKey };
}

async function main() {
  const wat = W.e1Wat();
  const bytes = await compileWat((f) => { if (f !== 'e1.wat') throw new Error(f); return wat; }, { files: ['e1.wat'] });
  const wasm = path.join(os.tmpdir(), `uop-native-${process.pid}.wasm`);
  fs.writeFileSync(wasm, Buffer.from(bytes));
  const sha = crypto.createHash('sha256').update(Buffer.from(bytes)).digest('hex');
  const objdump = WN.findTool('OBJDUMP', ['/opt/homebrew/opt/binutils/bin/objdump', '/usr/bin/objdump'], 'binutils');
  const knobs = Object.fromEntries(Object.entries(process.env).filter(([k]) => /^TOYVM_/.test(k)));
  const out = { arch: process.arch, wasmSha256: sha, wasmBytes: bytes.length, knobs, engines: [] };
  for (const engine of arg('engine', 'sm,v8').split(',')) {
    const shell = engine === 'v8'
      ? WN.findTool('D8', [path.join(os.homedir(), '.jsvu/bin/v8')], 'npx jsvu --engines=v8')
      : WN.findTool('SM', [path.join(os.homedir(), '.jsvu/bin/sm')], 'npx jsvu --engines=spidermonkey');
    const bin = path.join(os.tmpdir(), `uop-native-${process.pid}-${engine}.bin`);
    const segs = engine === 'v8' ? WN.extractV8(shell, wasm, bin) : WN.extract(shell, wasm, 'ion', bin);
    // $run is the module's one big defined function
    const [idx, begin, end] = segs.slice().sort((a, b) => (b[2] - b[1]) - (a[2] - a[1]))[0];
    const text = WN.disassemble(objdump, bin, begin, end);
    fs.unlinkSync(bin);
    const ins = [];
    for (const l of text.split('\n')) {
      const m = l.match(/^\s*([0-9a-f]+):\t([0-9a-f ]+)\t(\S+)\s*(.*)$/);
      if (!m) continue;
      const a = parseInt(m[1], 16);
      if (a >= begin && a < end) ins.push({ a, mn: m[3], ops: m[4].replace(x86 ? /\s+#.*$/ : /\s+\/\/.*$/, '') });
    }
    const calls = ins.map((x, i) => (isCall(x.mn) ? i : -1)).filter((i) => i >= 0);
    const near = (i) => calls.some((c) => Math.abs(c - i) <= NEAR);
    const re = stackRe(engine);
    let mem = 0, stack = 0, hot = 0;
    const hotList = [];
    ins.forEach((x, i) => {
      if (!isMem(x.mn, x.ops)) return;
      mem++;
      if (!re.test(x.ops)) return;
      stack++;
      if (!near(i)) { hot++; if (hotList.length < 40) hotList.push(`${(x.a - begin).toString(16)} ${x.mn} ${x.ops}`); }
    });
    const row = { engine, version: version(engine, shell), tier: engine === 'v8' ? 'turbofan' : 'ion', funcIndex: idx,
      bytes: end - begin, insns: ins.length, mem, calls: calls.length, stack, hotStack: hot, hotList };
    if (process.env.TOYVM_NATMARK === '1') row.arms = perArm(ins, re);
    out.engines.push(row);
    if (arg('listing', null)) {
      fs.mkdirSync(arg('listing'), { recursive: true });
      fs.writeFileSync(path.join(arg('listing'), `run-${process.arch}-${engine}.txt`),
        ins.map((x) => `${(x.a - begin).toString(16)}\t${x.mn}\t${x.ops}`).join('\n') + '\n');
    }
    console.log(`${engine.padEnd(3)} ${process.arch} ${row.version} ${row.tier}: $run ${row.bytes}B ${row.insns} insns`
      + ` mem ${mem} calls ${row.calls} stack ${stack} (hot ${hot})`
      + (row.arms ? ` | head ${row.arms.head.insns} insns ${row.arms.head.mem} mem, ${row.arms.marks}/${row.arms.variants} arms marked` : ''));
  }
  fs.unlinkSync(wasm);
  console.log(`wasm sha256 ${sha} ${bytes.length}B knobs ${JSON.stringify(knobs)}`);
  if (arg('json', null)) fs.writeFileSync(arg('json'), JSON.stringify(out, null, 1));
}
main().catch((e) => { console.error(e); process.exit(1); });
