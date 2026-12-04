#!/usr/bin/env node

'use strict';

// How many DATA-DEPENDENT indirect branches does a function really execute?
//
//   node tools/indirect-census.js --preset=block-exec
//   node tools/indirect-census.js --funcs='$next,$get_reg,$th_add_r_i32'
//   node tools/indirect-census.js --preset=block-exec --sites   # per-site detail
//   node tools/indirect-census.js --preset=block-exec --json
//
// WHY THIS EXISTS. Every argument about interpreter dispatch in this project
// ends at "the mispredicted indirect jump is the cost"
// (docs/interpreter-dispatch-perf.md). The block executor (src/07c-block-exec.wat)
// does not delete those jumps, it rearranges them: a micro-op reads R[d] and
// R[a] through a 15-arm `br_table` over locals, selects its arm through a
// 61-arm one, and writes back through a third -- against the threaded path's
// one `call_indirect` in `$next` plus the accessors' `br_table`s. Counting them
// by reading WAT is guesswork, because a small `br_table` may compile to a
// compare chain and a `return_call` to a known function compiles to an
// indirect-looking trampoline that is not data-dependent at all. This reads the
// machine code and classifies each one.
//
// WHAT IT PRINTS, per function:
//   table   a real jump table: `cmp wN,#K` + `ldr x16,[base,idx,lsl #3]` + `br x16`.
//           DATA-DEPENDENT. `arms` counts in-table indices only when a local
//           unsigned bounds guard is proved; otherwise it is null. See the
//           bounded shapes below (inclusive and exclusive limits differ).
//   tailrec a `return_call` trampoline: `adr x17,<patch>` + `br x17`. STATIC --
//           one target, patched at link time; it is not a predictor problem.
//   icall   `blr xN` -- a `call_indirect` (or an imported host call).
//   itail   any other register jump: what `return_call_indirect` compiles to,
//           i.e. `$next`'s handler dispatch. DATA-DEPENDENT.
//
// Read `table` + `icall` + `itail` as the data-dependent count and ignore
// `tailrec`.
//
// LIMITS. The disassembly is SpiderMonkey Ion for the host arch, exactly as
// tools/wasm-native.js -- read it for structure, never for a cycle count
// attributed to V8. A site count is STATIC: how many of them one micro-op
// passes through is a path question, answered by --sites plus the source.
//
// BOTH ARCHITECTURES are classified, from the instruction syntax rather than
// from `process.arch`, so a dump made elsewhere reads correctly too:
//
//              arm64                         x86-64 (AT&T)
//   table   ldr x16,[base,idx,lsl #3]     jmp *(%base,%idx,8)
//           + br x16                      preceded by cmp $K,%reg + jae
//   icall   blr xN                        call/callq *%reg or *disp(%reg)
//   itail   any other br xN               any other jmp *...
//   tailrec adr x17,<patch> + br x17      -- none: SM emits no static
//                                            trampoline on x86, so every
//                                            `jmp *` there is data-dependent
//
// This was arm64-only until 2026-09-22 and returned null for every x86
// instruction, so a run on an x86 host reported `table 0 icall 0 itail 0` --
// a plausible-looking zero -- for a module holding 521 indirect jumps. The
// quiet bench box is x86_64, i.e. the tool was wrong exactly where it is most
// likely to be run.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { findTool, nameTable, extract, disassemble, DEFAULT_WASM } =
  require('./wasm-native');

function arg(name, fallback) {
  const hit = process.argv.slice(2).find(a => a.startsWith(`--${name}=`));
  return hit === undefined ? fallback : hit.slice(name.length + 3);
}
function flag(name) { return process.argv.slice(2).includes(`--${name}`); }

// The two paths a round-14 #3(a) census compares, named once here so the doc
// and the tool cannot drift.
const PRESETS = {
  'block-exec': [
    '$th_block_exec', '$th_block_exec_leaf',
    '$next', '$get_reg', '$set_reg',
    '$th_mov_r_r', '$th_mov_r_i32', '$th_add_r_r', '$th_add_r_i32',
    '$th_lea_ro', '$th_load32_ro', '$th_store32_ro',
    '$th_load32_ro_base_ebp', '$th_store32_ro_base_ebp', '$th_lea_sib',
  ],
};

// The accessors a threaded handler reaches through a DIRECT call. Each one
// contains a `br_table` of its own, so a handler that calls two of them pays
// two data-dependent jumps that do not appear in its own row. Counted here so
// the comparison against the executor is like for like.
const ACCESSORS = new Set([
  '$get_reg', '$set_reg', '$get_reg8', '$set_reg8', '$get_reg16', '$set_reg16',
]);

function x86Register(reg) {
  if (/^r(?:[89]|1[0-5])d?$/.test(reg)) return reg.replace(/d$/, '');
  const legacy = { eax: 'rax', ebx: 'rbx', ecx: 'rcx', edx: 'rdx',
    esi: 'rsi', edi: 'rdi', ebp: 'rbp', esp: 'rsp' };
  return legacy[reg] || (/^r(?:ax|bx|cx|dx|si|di|bp|sp)$/.test(reg) ? reg : null);
}

// Only known non-index writes may separate the guard from the table load.
// Flags can change AFTER the guard: a nearer unrelated cmp supplies no bound.
function boundStep(text, index, arm) {
  if (/^nop$/.test(text)) return true;
  if (arm) {
    if (/^(?:cmp|cmn|tst)\s+.+$/.test(text)) return true;
    const m = text.match(/^(?:adr|adrp|mov|movz|movn|movk|add|sub|and|orr|eor|lsl|lsr|asr)\s+[wx](\d+),/);
    return !!m && m[1] !== index;
  }
  if (/^(?:cmp|test)[lqwb]?\s+.+$/.test(text)) return true;
  const m = text.match(/^(?:mov[lq]?|lea[lq]?)\s+.+,\s*%([a-z0-9]+)$/);
  return !!m && x86Register(m[1]) !== null && x86Register(m[1]) !== index;
}

// A local fall-through proof, within the same eight-instruction window as
// target provenance. Supported: adjacent cmp index,immediate + b.hs/b.hi or
// cmp $immediate,%index + jae/ja, branching forward past the final table jump.
// hs/jae exclude K (K arms); hi/ja include K (K+1 arms). Compare width must
// cover the 64-bit index; a 32-bit compare additionally needs an immediately
// preceding mov to that 32-bit register, proving zero extension. No partial
// registers, signed conditions, register copies, arbitrary flag tracking or
// CFG decoding. Unknown instructions/transfers/index writes fail closed.
function armsFrom(instrs, i, load, index, arm) {
  const floor = Math.max(0, i - 8);
  for (let j = load - 1; j > floor; j--) {
    const text = armText(instrs[j].text);
    const guard = text.match(arm
      ? /^b\.(hs|hi)\s+(?:0x)?([0-9a-f]+)(?:\s+<[^>]*>)?$/
      : /^(jae|ja)\s+(?:0x)?([0-9a-f]+)(?:\s+<[^>]*>)?$/);
    if (!guard) {
      if (boundStep(text, index, arm)) continue;
      return null;
    }
    const address = instrs[i].address ?? instrs[i].off;
    const target = Number.parseInt(guard[2], 16);
    if (!Number.isSafeInteger(target) || !Number.isSafeInteger(address) || target <= address) return null;
    const cmp = armText(instrs[j - 1].text).match(arm
      ? /^cmp\s+([wx])(\d+),\s*#(0x[0-9a-f]+|[0-9]+)$/
      : /^cmp([lq]?)\s+\$(0x[0-9a-f]+|[0-9]+),\s*%([a-z0-9]+)$/);
    if (!cmp) return null;
    const reg = arm ? cmp[2] : cmp[3];
    if ((arm ? reg : x86Register(reg)) !== index) return null;
    const narrow = arm ? cmp[1] === 'w' : reg !== x86Register(reg);
    if (!arm && ((cmp[1] === 'l' && !narrow) || (cmp[1] === 'q' && narrow))) return null;
    if (narrow) {
      if (j - 2 < floor) return null;
      const def = armText(instrs[j - 2].text);
      const zero = arm
        ? def.match(/^mov\s+w(\d+),\s*(?:w(?:\d+|zr)|#(?:0x[0-9a-f]+|[0-9]+))$/)
        : def.match(/^movl?\s+.+,\s*%([a-z0-9]+)$/);
      if (!zero || zero[1] !== reg) return null;
    }
    const limit = BigInt(arm ? cmp[3] : cmp[2]);
    if (narrow && limit > 0xffffffffn) return null;
    // x86-64 cmp immediates sign-extend imm32. Do not treat a printed
    // positive high-bit imm32 as an unsigned 64-bit bound.
    if (!arm && !narrow && limit > 0x7fffffffn) return null;
    const arms = limit + (guard[1] === 'hi' || guard[1] === 'ja' ? 1n : 0n);
    return arms <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(arms) : null;
  }
  return null;
}

// One x86-64 indirect branch (AT&T syntax), or null.
function classifyX86(instrs, i) {
  const cur = instrs[i].text;
  if (/\bcallq?\s+\*/.test(cur)) return { kind: 'icall' };
  if (!/\bjmpq?\s+\*/.test(cur)) return null;
  // A jump table is indexed IN the operand: jmp *(%rax,%rbx,8). A scale of 8
  // is the code-pointer stride; anything else is not one of Ion's tables.
  const table = cur.match(/\bjmpq?\s+\*\(%[a-z0-9]+,%([a-z0-9]+),8\)/);
  if (table) {
    return { kind: 'table', arms: armsFrom(instrs, i, i, table[1], false) };
  }
  // Everything else -- `jmp *%rax` after a funcref-table walk, or
  // `jmp *disp(%reg)` -- is a data-dependent tail dispatch. There is no
  // `tailrec` class here: SM emits no static trampoline on x86.
  return { kind: 'itail' };
}

// Small, fail-closed provenance check, not a general ARM64 decoder. Unknown
// instructions (including all control transfers) end the search. Only skip
// instructions whose register writes we understand; wN also kills xN, pairs
// write both destinations, and memory writeback is deliberately unsupported.
function armText(text) {
  return text.replace(/^(?:(?:[0-9a-f]{2}|[0-9a-f]{8})\s+)+/, '').trim();
}
function armDefinition(instrs, from, floor, registers) {
  for (let j = from; j >= floor; j--) {
    const text = armText(instrs[j].text);
    if (/^(?:nop|cmp\s+.+|cmn\s+.+|tst\s+.+)$/.test(text)) continue;
    // Both pre- and post-index updates may write a base register.
    if (/[\]]\s*(?:!|,)/.test(text)) return null;
    let writes;
    const pair = text.match(/^ldp\s+[wx](\d+),\s*[wx](\d+),\s*\[/);
    const single = text.match(/^(?:adr|adrp|ldr|ldur|mov|movz|movn|movk|add|sub|and|orr|eor|lsl|lsr|asr)\s+[wx](\d+),/);
    if (pair) writes = [pair[1], pair[2]];
    else if (single) writes = [single[1]];
    else return null;
    if (writes.some(r => registers.includes(r))) return { j, text };
  }
  return null;
}

// One indirect branch, classified from at most eight preceding instructions.
function classify(instrs, i) {
  const cur = instrs[i].text;
  if (/\bblr\s+x\d+/.test(cur)) return { kind: 'icall' };
  const reg = cur.match(/\bbr\s+x(\d+)/);
  if (!reg) return classifyX86(instrs, i);
  const floor = Math.max(0, i - 8);
  const def = armDefinition(instrs, i - 1, floor, [reg[1]]);
  if (!def) return { kind: 'itail' };
  // return_call trampoline: adr x17,<patch>; ldur x16,[x17,#4]; add x17,x17,x16; br x17
  // Also retain the direct adr/br shape. Arbitrary arithmetic on an adr
  // value is not proof of a static target: verify both add inputs explicitly.
  const isAdr = d => d && /^adr\s+x17,\s*(?:0x)?[0-9a-f]+(?:\s+<[^>]*>)?$/.test(d.text);
  if (reg[1] === '17') {
    if (isAdr(def)) return { kind: 'tailrec' };
    if (/^add\s+x17,\s*x17,\s*x16$/.test(def.text)) {
      const load = armDefinition(instrs, def.j - 1, floor, ['17', '16']);
      if (load && /^ldur\s+x16,\s*\[x17,\s*#(?:4|0x4)\]$/.test(load.text)
          && isAdr(armDefinition(instrs, load.j - 1, floor, ['17']))) {
        return { kind: 'tailrec' };
      }
    }
  }
  // A table load must be the reaching definition of THIS branch register.
  const tbl = def.text.match(/^ldr\s+x(\d+),\s*\[x\d+,\s*x(\d+),\s*lsl\s*#3\]$/);
  // Everything else that jumps through a register is an indirect TAIL
  // DISPATCH -- what `return_call_indirect` compiles to: the funcref table is
  // indexed far upstream (`add x8,x8,xN,lsl #4`) and the code pointer loaded
  // just before the jump, so the target is data-dependent exactly like an
  // `icall` and is counted with it.
  if (!tbl || tbl[1] !== reg[1]) return { kind: 'itail' };
  return { kind: 'table', arms: armsFrom(instrs, i, def.j, tbl[2], true) };
}

function censusOne(instrs) {
  const sites = [];
  for (let i = 0; i < instrs.length; i++) {
    const c = classify(instrs, i);
    if (c) sites.push({ off: instrs[i].off, ...c });
  }
  return sites;
}

function main() {
  const wasmPath = path.resolve(arg('wasm', DEFAULT_WASM));
  const watArg = arg('wat', null);
  const watPath = watArg === null ? null : path.resolve(watArg);
  if (!watPath && wasmPath !== DEFAULT_WASM) {
    throw Error('an alternate --wasm requires explicit --wat for function naming');
  }
  const tier = arg('tier', 'ion');
  const preset = arg('preset', null);
  const explicit = arg('funcs', null);
  let want = explicit ? explicit.split(',').map(s => s.trim()).filter(Boolean)
    : preset ? PRESETS[preset] : null;
  if (!want) {
    console.error('need --funcs=a,b or --preset=' + Object.keys(PRESETS).join('|'));
    process.exit(2);
  }

  const sm = findTool('SM', [
    path.join(os.homedir(), '.jsvu', 'bin', 'sm'),
    '/usr/local/bin/sm', '/opt/homebrew/bin/sm',
  ], 'Install it with:  npx jsvu@latest --engines=spidermonkey');
  const objdump = findTool('OBJDUMP', [
    '/opt/homebrew/bin/gobjdump', '/usr/local/bin/gobjdump',
    '/opt/homebrew/opt/binutils/bin/objdump', '/usr/bin/objdump',
  ], 'Install it with:  brew install binutils');

  const names = nameTable(watPath, wasmPath);
  const bin = path.join(os.tmpdir(), `indirect-census-${process.pid}.bin`);
  const rows = [];
  try {
    const segs = extract(sm, wasmPath, tier, bin);
    const byIndex = new Map(segs.map(s => [s[0], s]));
    for (const fn of want) {
      const idx = names.byName.get(fn);
      if (idx === undefined) { rows.push({ fn, missing: 'no such function' }); continue; }
      const seg = byIndex.get(idx);
      if (!seg) { rows.push({ fn, missing: 'not ion-compiled' }); continue; }
      const [, begin, end] = seg;
      const text = disassemble(objdump, bin, begin, end);
      const instrs = [];
      for (const l of text.split('\n')) {
        const m = l.match(/^\s*([0-9a-f]+):\t(.*)$/);
        if (!m) continue;
        const address = parseInt(m[1], 16);
        // disassemble validates that the dump includes this extent, but
        // returns the complete text. Bound both attribution and classifier
        // lookback before rebasing sites or resolving direct/accessor calls.
        if (address < begin || address >= end) continue;
        instrs.push({ off: address - begin, address, text: m[2].replace(/\s+/g, ' ').trim() });
      }
      const sites = censusOne(instrs);
      // Direct calls, resolved through the same segment table wasm-native.js
      // uses, so an accessor call is named rather than guessed at.
      const calls = [];
      for (const ins of instrs) {
        // Direct only: an x86 `call *0x20(%r14)` is an icall, already counted
        // as a site, and its displacement is not a code address.
        const m = ins.text.match(/\b(?:bl|callq?)\s+0x([0-9a-f]+)/);
        if (!m) continue;
        const t = parseInt(m[1], 16);
        const hit = segs.find(sg => t >= sg[1] && t < sg[2]);
        if (hit) calls.push(names.byIndex.get(hit[0]) || `#${hit[0]}`);
      }
      rows.push({
        fn, index: idx, bytes: end - begin, instrs: instrs.length,
        calls, accessorCalls: calls.filter(c => ACCESSORS.has(c)),
        table: sites.filter(s => s.kind === 'table').length,
        tailrec: sites.filter(s => s.kind === 'tailrec').length,
        icall: sites.filter(s => s.kind === 'icall').length,
        itail: sites.filter(s => s.kind === 'itail').length,
        sites,
      });
    }
  } finally {
    if (fs.existsSync(bin)) fs.unlinkSync(bin);
  }

  if (flag('json')) { console.log(JSON.stringify(rows, null, 2)); return; }

  console.log(`${path.relative(process.cwd(), wasmPath)}  (${tier}, host ${process.arch})`);
  console.log('');
  // A function's own data-dependent count, plus one per accessor it calls
  // (each accessor is a single `br_table`).
  const own = r => r.table + r.icall + r.itail;
  console.log('function                        bytes  instrs  table  icall  itail  tailrec  accessor  dd-total');
  console.log('-'.repeat(98));
  for (const r of rows) {
    if (r.missing) { console.log(`${r.fn.padEnd(30)}  ${r.missing}`); continue; }
    const acc = r.accessorCalls.length;
    console.log(
      `${r.fn.padEnd(30)}${String(r.bytes).padStart(6)}${String(r.instrs).padStart(8)}` +
      `${String(r.table).padStart(7)}${String(r.icall).padStart(7)}` +
      `${String(r.itail).padStart(7)}${String(r.tailrec).padStart(9)}` +
      `${String(acc).padStart(10)}${String(own(r) + acc).padStart(10)}` +
      (acc ? `   (${r.accessorCalls.join(' ')})` : ''));
  }
  if (flag('sites')) {
    for (const r of rows) {
      if (r.missing || !r.sites.length) continue;
      console.log('');
      console.log(`${r.fn}:`);
      for (const s of r.sites) {
        const arms = s.kind === 'table'
          ? s.arms === null ? '  arms=unknown' : `  arms=${s.arms} (+default => ${s.arms + 1} targets)` : '';
        console.log(`  +0x${s.off.toString(16).padStart(4, '0')}  ${s.kind}${arms}`);
      }
    }
  }
}

if (require.main === module) main();
module.exports = { classify, censusOne };
