'use strict';
// tl;dr: a small folded-WAT -> wasm binary encoder for the runtime µop JIT
// (tools/uop-jit-rt.js, docs/uop-tier-design.md §53). It knows only the
// subset the generator emits: one module, one imported shared memory, one
// exported function (i32 i32) -> i32 with i32/i64 locals, structured control
// with named labels, i32/i64 integer ops, loads/stores with offset=, select.
// A real JIT would emit bytes directly; this keeps the generator readable
// and costs one tokenizer pass (measured separately as "encode").
//
//   encodeModule({ locals: [[name, 'i32'|'i64'], ...], body: '(...) (...)', memMax })
//     -> Uint8Array. Params are $pc and $budget.

const OPC = {
  unreachable: 0x00, nop: 0x01, return: 0x0f, drop: 0x1a, select: 0x1b,
  'i32.eqz': 0x45, 'i32.eq': 0x46, 'i32.ne': 0x47, 'i32.lt_s': 0x48, 'i32.lt_u': 0x49, 'i32.gt_s': 0x4a, 'i32.gt_u': 0x4b,
  'i32.le_s': 0x4c, 'i32.le_u': 0x4d, 'i32.ge_s': 0x4e, 'i32.ge_u': 0x4f,
  'i64.eqz': 0x50, 'i64.eq': 0x51, 'i64.ne': 0x52, 'i64.lt_s': 0x53, 'i64.lt_u': 0x54, 'i64.gt_s': 0x55, 'i64.gt_u': 0x56,
  'i64.le_s': 0x57, 'i64.le_u': 0x58, 'i64.ge_s': 0x59, 'i64.ge_u': 0x5a,
  'i32.clz': 0x67, 'i32.ctz': 0x68, 'i32.popcnt': 0x69, 'i32.add': 0x6a, 'i32.sub': 0x6b, 'i32.mul': 0x6c,
  'i32.div_s': 0x6d, 'i32.div_u': 0x6e, 'i32.rem_s': 0x6f, 'i32.rem_u': 0x70, 'i32.and': 0x71, 'i32.or': 0x72, 'i32.xor': 0x73,
  'i32.shl': 0x74, 'i32.shr_s': 0x75, 'i32.shr_u': 0x76, 'i32.rotl': 0x77, 'i32.rotr': 0x78,
  'i64.add': 0x7c, 'i64.sub': 0x7d, 'i64.mul': 0x7e, 'i64.div_s': 0x7f, 'i64.div_u': 0x80, 'i64.rem_s': 0x81, 'i64.rem_u': 0x82,
  'i64.and': 0x83, 'i64.or': 0x84, 'i64.xor': 0x85, 'i64.shl': 0x86, 'i64.shr_s': 0x87, 'i64.shr_u': 0x88,
  'i32.wrap_i64': 0xa7, 'i64.extend_i32_s': 0xac, 'i64.extend_i32_u': 0xad,
  'i32.extend8_s': 0xc0, 'i32.extend16_s': 0xc1,
};
// memory ops: opcode, natural alignment (log2)
const MEM = {
  'i32.load': [0x28, 2], 'i64.load': [0x29, 3], 'i32.load8_s': [0x2c, 0], 'i32.load8_u': [0x2d, 0],
  'i32.load16_s': [0x2e, 1], 'i32.load16_u': [0x2f, 1],
  'i32.store': [0x36, 2], 'i64.store': [0x37, 3], 'i32.store8': [0x3a, 0], 'i32.store16': [0x3b, 1],
};

class W {
  constructor() { this.b = new Uint8Array(4096); this.n = 0; }
  byte(x) { if (this.n === this.b.length) { const t = new Uint8Array(this.b.length * 2); t.set(this.b); this.b = t; } this.b[this.n++] = x; }
  u(x) { x >>>= 0; do { let c = x & 0x7f; x >>>= 7; if (x) c |= 0x80; this.byte(c); } while (x); }
  s32(x) { x |= 0; for (;;) { const c = x & 0x7f; x >>= 7; if ((x === 0 && !(c & 0x40)) || (x === -1 && (c & 0x40))) { this.byte(c); return; } this.byte(c | 0x80); } }
  s64(v) { let x = BigInt.asIntN(64, v); for (;;) { const c = Number(x & 0x7fn); x >>= 7n; if ((x === 0n && !(c & 0x40)) || (x === -1n && (c & 0x40))) { this.byte(c); return; } this.byte(c | 0x80); } }
  bytes(a) { for (const x of a) this.byte(x); }
  out() { return this.b.subarray(0, this.n); }
}

// Tokenize folded WAT: '(' ')' and atoms. Comments are not emitted by the generator.
function tokenize(s) {
  const t = [];
  const n = s.length;
  let i = 0;
  while (i < n) {
    const c = s.charCodeAt(i);
    if (c === 40 || c === 41) { t.push(c === 40 ? '(' : ')'); i++; continue; }
    if (c <= 32) { i++; continue; }
    let j = i + 1;
    while (j < n) { const d = s.charCodeAt(j); if (d <= 32 || d === 40 || d === 41) break; j++; }
    t.push(s.slice(i, j));
    i = j;
  }
  return t;
}

function encodeBody(text, localIdx, w) {
  const t = tokenize(text);
  let p = 0;
  const labels = [];
  const depthOf = name => {
    for (let k = labels.length - 1; k >= 0; k--) if (labels[k] === name) return labels.length - 1 - k;
    throw new Error('unknown label ' + name);
  };
  const local = name => { const k = localIdx.get(name); if (k === undefined) throw new Error('unknown local ' + name); return k; };
  const num = s => (s.startsWith('0x') || s.startsWith('-0x') ? parseInt(s, 16) : Number(s));
  function expr() {
    if (t[p] !== '(') throw new Error('expected ( at token ' + p + ': ' + t.slice(p, p + 8).join(' '));
    p++;
    const op = t[p++];
    if (op === 'block' || op === 'loop') {
      const lab = t[p][0] === '$' ? t[p++] : null;
      w.byte(op === 'block' ? 0x02 : 0x03); w.byte(0x40);
      labels.push(lab);
      while (t[p] !== ')') expr();
      labels.pop(); w.byte(0x0b); p++; return;
    }
    if (op === 'if') {
      const lab = t[p][0] === '$' ? t[p++] : null;
      let bt = 0x40;
      if (t[p] === '(' && t[p + 1] === 'result') { bt = TYPE[t[p + 2]]; p += 4; }
      // condition: every child before (then ...)
      while (!(t[p] === '(' && t[p + 1] === 'then')) expr();
      w.byte(0x04); w.byte(bt);
      labels.push(lab);
      p += 2; while (t[p] !== ')') expr(); p++;
      if (t[p] === '(' && t[p + 1] === 'else') { w.byte(0x05); p += 2; while (t[p] !== ')') expr(); p++; }
      labels.pop(); w.byte(0x0b);
      if (t[p] !== ')') throw new Error('if: trailing ' + t.slice(p - 12, p + 6).join(' ')); p++; return;
    }
    if (op === 'br' || op === 'br_if') {
      const lab = t[p++];
      while (t[p] !== ')') expr();
      w.byte(op === 'br' ? 0x0c : 0x0d); w.u(depthOf(lab)); p++; return;
    }
    if (op === 'br_table') {
      const labs = [];
      while (t[p] !== '(' && t[p] !== ')') labs.push(t[p++]);
      while (t[p] !== ')') expr();
      w.byte(0x0e); w.u(labs.length - 1); for (const l of labs) w.u(depthOf(l)); p++; return;
    }
    if (op === 'local.get' || op === 'local.set' || op === 'local.tee') {
      const k = local(t[p++]);
      while (t[p] !== ')') expr();
      w.byte(op === 'local.get' ? 0x20 : op === 'local.set' ? 0x21 : 0x22); w.u(k); p++; return;
    }
    if (op === 'i32.const') { w.byte(0x41); w.s32(num(t[p++])); p++; return; }
    if (op === 'i64.const') { w.byte(0x42); const s = t[p++]; w.s64(s.startsWith('0x') ? BigInt(s) : BigInt(s)); p++; return; }
    if (MEM[op]) {
      let off = 0;
      if (t[p] && t[p].startsWith('offset=')) off = num(t[p++].slice(7));
      while (t[p] !== ')') expr();
      w.byte(MEM[op][0]); w.u(MEM[op][1]); w.u(off); p++; return;
    }
    const c = OPC[op];
    if (c === undefined) throw new Error('unknown op ' + op);
    while (t[p] !== ')') expr();
    w.byte(c); p++;
  }
  while (p < t.length) expr();
}

const TYPE = { i32: 0x7f, i64: 0x7e };

function section(w, id, inner) { w.byte(id); w.u(inner.n); w.bytes(inner.out()); }
function name(w, s) { w.u(s.length); for (let i = 0; i < s.length; i++) w.byte(s.charCodeAt(i)); }

function encodeModule({ locals, body, memMax = 65536 }) {
  const w = new W();
  w.bytes([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0]);
  { const s = new W(); s.u(1); s.byte(0x60); s.u(2); s.byte(0x7f); s.byte(0x7f); s.u(1); s.byte(0x7f); section(w, 1, s); }
  { const s = new W(); s.u(1); name(s, 'e'); name(s, 'm'); s.byte(0x02); s.byte(0x03); s.u(1); s.u(memMax); section(w, 2, s); }
  { const s = new W(); s.u(1); s.u(0); section(w, 3, s); }
  { const s = new W(); s.u(1); name(s, 'f'); s.byte(0x00); s.u(0); section(w, 7, s); }
  {
    const localIdx = new Map([['$pc', 0], ['$budget', 1]]);
    const f = new W();
    // locals grouped in runs of one type
    const runs = [];
    for (const [n, ty] of locals) {
      localIdx.set(n, localIdx.size);
      if (runs.length && runs[runs.length - 1][1] === ty) runs[runs.length - 1][0]++; else runs.push([1, ty]);
    }
    f.u(runs.length); for (const [k, ty] of runs) { f.u(k); f.byte(TYPE[ty]); }
    encodeBody(body, localIdx, f);
    f.byte(0x0b);
    const s = new W(); s.u(1); s.u(f.n); s.bytes(f.out()); section(w, 10, s);
  }
  return w.out().slice();
}

// The trampoline module: imports the memory, owns a growable funcref table
// (exported "t"), exports "call" (slot, pc, budget) -> call_indirect.
function encodeTrampoline(memMax = 65536, tableMin = 64) {
  const w = new W();
  w.bytes([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0]);
  { const s = new W(); s.u(2);
    s.byte(0x60); s.u(2); s.byte(0x7f); s.byte(0x7f); s.u(1); s.byte(0x7f);
    s.byte(0x60); s.u(3); s.byte(0x7f); s.byte(0x7f); s.byte(0x7f); s.u(1); s.byte(0x7f); section(w, 1, s); }
  { const s = new W(); s.u(1); name(s, 'e'); name(s, 'm'); s.byte(0x02); s.byte(0x03); s.u(1); s.u(memMax); section(w, 2, s); }
  { const s = new W(); s.u(1); s.u(1); section(w, 3, s); }
  { const s = new W(); s.u(1); s.byte(0x70); s.byte(0x00); s.u(tableMin); section(w, 4, s); }
  { const s = new W(); s.u(2); name(s, 'call'); s.byte(0x00); s.u(0); name(s, 't'); s.byte(0x01); s.u(0); section(w, 7, s); }
  { const f = new W(); f.u(0);
    // (call_indirect (type 0) (local.get 1) (local.get 2) (local.get 0))
    f.bytes([0x20, 1, 0x20, 2, 0x20, 0, 0x11, 0, 0, 0x0b]);
    const s = new W(); s.u(1); s.u(f.n); s.bytes(f.out()); section(w, 10, s); }
  return w.out().slice();
}

module.exports = { encodeModule, encodeTrampoline, tokenize };
