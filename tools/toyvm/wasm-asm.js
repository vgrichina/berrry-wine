'use strict';

// A small folded-WAT assembler for the µop tier's generated functions: the
// text the engine ops write (uop-wasm.js EOPS bodies) straight to wasm bytes,
// in one pass, with no macro language, no includes and no second pass.
//
// WHY NOT lib/compile-wat.js. That is the WATX compiler, built for the whole
// emulator: two passes over every source file, a macro expander, includes,
// a structure validator. A loop function is one function of a few KB, and
// WATX spent ~10 ms of CPU on each (box: 168 ms for DOOM's 20 loop functions,
// 177 ms for Duke3D's 17), plus the V8 compile of WATX itself, all inside the
// window where the tier is supposed to be paying for itself. The host's job in
// the toy VM is only to emit the bytes of new wasm; this emits them.
//
// The subset is exactly what the engine ops and loopfnWat write:
//   (op imm... child...)               any plain instruction, children first
//                                      (memory ops: offset=N; natural alignment)
//   (block|loop $L? (result T)? ...)   structured control, labels by name
//   (if $L? (result T)? cond... (then ...) (else ...)?)
//   i32/i64 constants (decimal or hex),
//   local.get/set/tee and call by $name, br/br_if/br_table by label name.
// Anything else -- an op it has no opcode for, a name it does not know, an
// unparenthesized instruction, an align= -- throws: the text is generated, so an unknown
// form is a generator bug, never input to tolerate.

const OP = {
  unreachable: 0x00, nop: 0x01, return: 0x0F, drop: 0x1A, select: 0x1B,
  'i32.wrap_i64': 0xA7, 'i64.extend_i32_s': 0xAC, 'i64.extend_i32_u': 0xAD,
  'i32.extend8_s': 0xC0, 'i32.extend16_s': 0xC1,
  'i64.extend8_s': 0xC2, 'i64.extend16_s': 0xC3, 'i64.extend32_s': 0xC4,
};
['eqz', 'eq', 'ne', 'lt_s', 'lt_u', 'gt_s', 'gt_u', 'le_s', 'le_u', 'ge_s', 'ge_u']
  .forEach((n, i) => { OP[`i32.${n}`] = 0x45 + i; OP[`i64.${n}`] = 0x50 + i; });
['clz', 'ctz', 'popcnt', 'add', 'sub', 'mul', 'div_s', 'div_u', 'rem_s', 'rem_u', 'and', 'or', 'xor',
  'shl', 'shr_s', 'shr_u', 'rotl', 'rotr']
  .forEach((n, i) => { OP[`i32.${n}`] = 0x67 + i; OP[`i64.${n}`] = 0x79 + i; });
// Memory ops: opcode and natural alignment (log2).
const MEM = {
  'i32.load': [0x28, 2], 'i64.load': [0x29, 3],
  'i32.load8_s': [0x2C, 0], 'i32.load8_u': [0x2D, 0], 'i32.load16_s': [0x2E, 1], 'i32.load16_u': [0x2F, 1],
  'i64.load8_s': [0x30, 0], 'i64.load8_u': [0x31, 0], 'i64.load16_s': [0x32, 1], 'i64.load16_u': [0x33, 1],
  'i64.load32_s': [0x34, 2], 'i64.load32_u': [0x35, 2],
  'i32.store': [0x36, 2], 'i64.store': [0x37, 3], 'i32.store8': [0x3A, 0], 'i32.store16': [0x3B, 1],
  'i64.store8': [0x3C, 0], 'i64.store16': [0x3D, 1], 'i64.store32': [0x3E, 2],
};
const VT = { i32: 0x7F, i64: 0x7E, f32: 0x7D, f64: 0x7C };

// A growable byte buffer.
class Bytes {
  constructor(n = 4096) { this.b = new Uint8Array(n); this.n = 0; }
  byte(x) {
    if (this.n === this.b.length) { const c = new Uint8Array(this.b.length * 2); c.set(this.b); this.b = c; }
    this.b[this.n++] = x;
  }
  u32(x) { x >>>= 0; do { let c = x & 0x7F; x >>>= 7; if (x) c |= 0x80; this.byte(c); } while (x); }
  s32(x) {
    x |= 0;
    for (;;) {
      const c = x & 0x7F; x >>= 7;
      if ((x === 0 && !(c & 0x40)) || (x === -1 && (c & 0x40))) { this.byte(c); return; }
      this.byte(c | 0x80);
    }
  }
  s64(v) {
    let x = BigInt.asIntN(64, v);
    for (;;) {
      const c = Number(x & 0x7Fn); x >>= 7n;
      if ((x === 0n && !(c & 0x40)) || (x === -1n && (c & 0x40))) { this.byte(c); return; }
      this.byte(c | 0x80);
    }
  }
  bytes(a) { for (let i = 0; i < a.length; i++) this.byte(a[i]); }
  str(s) { this.u32(s.length); for (let i = 0; i < s.length; i++) this.byte(s.charCodeAt(i)); }
  // A section or a function body: its bytes behind their length.
  sized(fn) { const inner = new Bytes(256); fn(inner); this.u32(inner.n); this.bytes(inner.view()); }
  view() { return this.b.subarray(0, this.n); }
}

// Tokens: '(' and ')' as codes 40/41, atoms as strings. ;; comments skipped.
function tokenize(text) {
  const out = [];
  const n = text.length;
  let i = 0;
  while (i < n) {
    const c = text.charCodeAt(i);
    if (c === 40 || c === 41) { out.push(c); i++; continue; }
    if (c <= 32) { i++; continue; }
    if (c === 59 && text.charCodeAt(i + 1) === 59) { while (i < n && text.charCodeAt(i) !== 10) i++; continue; }
    let j = i;
    while (j < n) { const d = text.charCodeAt(j); if (d <= 32 || d === 40 || d === 41) break; j++; }
    out.push(text.slice(i, j));
    i = j;
  }
  return out;
}

const intOf = (s) => {
  const neg = s[0] === '-';
  const t = (neg || s[0] === '+' ? s.slice(1) : s).replace(/_/g, '');
  const v = Number(t);
  if (!Number.isFinite(v) || t === '') throw new Error(`wasm-asm: bad integer ${s}`);
  return neg ? -v : v;
};
const bigOf = (s) => {
  const neg = s[0] === '-';
  const t = (neg || s[0] === '+' ? s.slice(1) : s).replace(/_/g, '');
  const v = BigInt(t);
  return neg ? -v : v;
};

// Assemble a sequence of folded instructions into `out`.
//   locals: Map name -> index; funcs: Map name -> function index.
function assemble(text, out, locals, funcs) {
  const tk = tokenize(text);
  let p = 0;
  const labels = [];
  const fail = (m) => { throw new Error(`wasm-asm: ${m} at token ${p}`); };
  const atom = () => { const t = tk[p]; if (typeof t !== 'string') fail('expected an atom'); p++; return t; };
  const close = () => { if (tk[p] !== 41) fail(`expected ) not ${tk[p]}`); p++; };
  const local = (t) => { const k = locals.get(t); if (k === undefined) fail(`unknown local ${t}`); return k; };
  const depth = (t) => {
    if (t[0] !== '$') return intOf(t);
    const k = labels.lastIndexOf(t);
    if (k < 0) fail(`unknown label ${t}`);
    return labels.length - 1 - k;
  };
  // label? (result T)? -> [label, blocktype byte]
  const head = () => {
    let label = null, bt = 0x40;
    if (typeof tk[p] === 'string' && tk[p][0] === '$') label = atom();
    if (tk[p] === 40 && tk[p + 1] === 'result') {
      p += 2; const t = atom(); bt = VT[t]; if (bt === undefined) fail(`result ${t}`); close();
    }
    return [label, bt];
  };
  const seq = () => { while (tk[p] === 40) { p++; instr(); } };
  function instr() {
    const op = atom();
    if (op === 'block' || op === 'loop') {
      const [label, bt] = head();
      out.byte(op === 'block' ? 0x02 : 0x03); out.byte(bt);
      labels.push(label);
      seq();
      labels.pop();
      close();
      out.byte(0x0B);
      return;
    }
    if (op === 'if') {
      const [label, bt] = head();
      while (tk[p] === 40 && tk[p + 1] !== 'then') { p++; instr(); }
      out.byte(0x04); out.byte(bt);
      labels.push(label);
      if (tk[p] !== 40 || tk[p + 1] !== 'then') fail('if without then');
      p += 2; seq(); close();
      if (tk[p] === 40 && tk[p + 1] === 'else') { p += 2; out.byte(0x05); seq(); close(); }
      labels.pop();
      close();
      out.byte(0x0B);
      return;
    }
    // Plain instruction: immediates, then children, then the opcode.
    const imm = [];
    while (typeof tk[p] === 'string') imm.push(atom());
    seq();
    close();
    switch (op) {
      case 'local.get': out.byte(0x20); out.u32(local(imm[0])); return;
      case 'local.set': out.byte(0x21); out.u32(local(imm[0])); return;
      case 'local.tee': out.byte(0x22); out.u32(local(imm[0])); return;
      case 'i32.const': out.byte(0x41); out.s32(intOf(imm[0])); return;
      case 'i64.const': out.byte(0x42); out.s64(bigOf(imm[0])); return;
      case 'br': out.byte(0x0C); out.u32(depth(imm[0])); return;
      case 'br_if': out.byte(0x0D); out.u32(depth(imm[0])); return;
      case 'br_table': {
        if (!imm.length) fail('br_table without labels');
        out.byte(0x0E); out.u32(imm.length - 1);
        for (const t of imm) out.u32(depth(t));
        return;
      }
      case 'call': {
        const f = funcs.get(imm[0]);
        if (f === undefined) fail(`unknown function ${imm[0]}`);
        out.byte(0x10); out.u32(f);
        return;
      }
      default: break;
    }
    const m = MEM[op];
    if (m) {
      const align = m[1];
      let offset = 0;
      for (const t of imm) {
        if (t.startsWith('offset=')) offset = intOf(t.slice(7));
        else fail(`${op} immediate ${t}`);
      }
      out.byte(m[0]); out.u32(align); out.u32(offset);
      return;
    }
    const code = OP[op];
    if (code === undefined) fail(`no opcode for ${op}`);
    if (imm.length) fail(`${op} takes no immediate (${imm[0]})`);
    out.byte(code);
  }
  seq();
  if (p !== tk.length) fail('trailing tokens');
}

// A module of ONE exported function over imported memory and functions.
//   imports: [{ name, params: ['i32',...], results: [...] }] from module "host"
//   memory:  { pages } (imported "host" "memory", min = max = pages)
//   fn:      { export, params: [[name, type]], results: [type], locals: [[name, type]], body: text }
function moduleBytes({ memory, imports, fn }) {
  const types = [], typeKey = new Map();
  const typeOf = (params, results) => {
    const k = `${params.join(',')}>${results.join(',')}`;
    if (!typeKey.has(k)) { typeKey.set(k, types.length); types.push([params, results]); }
    return typeKey.get(k);
  };
  const impTypes = imports.map((f) => typeOf(f.params, f.results));
  const fnType = typeOf(fn.params.map(([, t]) => t), fn.results);
  const funcs = new Map(imports.map((f, i) => [f.name, i]));
  const locals = new Map();
  fn.params.forEach(([n], i) => locals.set(n, i));
  fn.locals.forEach(([n], i) => locals.set(n, fn.params.length + i));

  const o = new Bytes(8192);
  o.bytes([0x00, 0x61, 0x73, 0x6D, 0x01, 0x00, 0x00, 0x00]);
  o.byte(1); o.sized((s) => {
    s.u32(types.length);
    for (const [ps, rs] of types) { s.byte(0x60); s.u32(ps.length); for (const t of ps) s.byte(VT[t]); s.u32(rs.length); for (const t of rs) s.byte(VT[t]); }
  });
  o.byte(2); o.sized((s) => {
    s.u32(imports.length + 1);
    s.str('host'); s.str('memory'); s.byte(0x02); s.byte(0x01); s.u32(memory.pages); s.u32(memory.pages);
    imports.forEach((f, i) => { s.str('host'); s.str(f.name.replace(/^\$/, '')); s.byte(0x00); s.u32(impTypes[i]); });
  });
  o.byte(3); o.sized((s) => { s.u32(1); s.u32(fnType); });
  o.byte(7); o.sized((s) => { s.u32(1); s.str(fn.export); s.byte(0x00); s.u32(imports.length); });
  o.byte(10); o.sized((s) => {
    s.u32(1);
    s.sized((b) => {
      // Runs of one type, in declaration order.
      const runs = [];
      for (const [, t] of fn.locals) {
        if (runs.length && runs[runs.length - 1][1] === t) runs[runs.length - 1][0]++;
        else runs.push([1, t]);
      }
      b.u32(runs.length);
      for (const [n, t] of runs) { b.u32(n); b.byte(VT[t]); }
      assemble(fn.body, b, locals, funcs);
      b.byte(0x0B);
    });
  });
  return o.view().slice();
}

module.exports = { assemble, moduleBytes, tokenize, Bytes };
