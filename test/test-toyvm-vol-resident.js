'use strict';

// Resident volatile compiles and patched immediates read from the guest bytes
// (dos-loop.js volatileResident / volatileClaims, emit.js $vguard).
//
// A paragraph the guest keeps rewriting is volatile: never cached, compiled
// per entry. Its compiles now stay resident behind a guard in wasm that
// compares the bytes each was made from, and an instruction's immediate,
// displacement is reloaded from the guest bytes at every entry (a shift count
// stays compared)
// instead of being compared -- so a wrong guard or a wrong operand claim runs
// stale code, and the guest's sums come out different.
//
// The guest is generated here, per seed: a loop that reads a schedule of
// (address, byte) patches and routine calls, applies the patches and calls
// the routine, then sums the registers and writes them and a data table to
// OUT.BIN. The schedule fuzzes:
//   R1  a straight line: every immediate, displacement and shift count, and
//       the opcode or ModRM byte that picks add/or/and/sub/xor (and the shift
//       kind), patched from outside between calls;
//   R2  a loop (code bits stay up while it runs) with patched immediates and
//       trip count;
//   R3  a straight line that stores into its own next instruction's
//       immediate, with and without a jmp between the store and it;
//   R4  a loop that rewrites its own immediate every iteration -- a write
//       into the block that is running.
// R3's and R4's ModRM bytes are patched from outside too, which no operand
// repair can absorb, so their paragraphs turn volatile and the self-writes
// land in resident code.
// Every configuration must write the same bytes: resident + operand loads
// (the default), resident comparing every byte (--no-vol-operands), the
// handback per entry (--no-vol-resident), and no volatile code at all
// (--no-volatile, drop-and-retrace on every store).

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const RUN = path.join(__dirname, '..', 'tools', 'toyvm', 'run-dos.js');

// A 16-bit assembler of exactly the bytes below: raw bytes, and labels for
// rel8 / abs16 operands resolved at the end.
function Asm(org) {
  const b = [];
  const labels = new Map();
  const fix = [];
  const pc = () => org + b.length;
  return {
    b, labels, pc,
    at(addr) { while (pc() < addr) b.push(0x90); if (pc() !== addr) throw new Error(`overlap at ${addr.toString(16)}`); },
    label(n) { labels.set(n, pc()); },
    db(...xs) { for (const x of xs) b.push(x & 0xFF); },
    dw(x) { if (typeof x === 'string') { fix.push({ at: b.length, n: x, kind: 'abs16' }); b.push(0, 0); } else b.push(x & 0xFF, (x >> 8) & 0xFF); },
    rel8(n) { fix.push({ at: b.length, n, kind: 'rel8' }); b.push(0); },
    done() {
      for (const f of fix) {
        const t = labels.get(f.n);
        if (t === undefined) throw new Error(`no label ${f.n}`);
        if (f.kind === 'abs16') { b[f.at] = t & 0xFF; b[f.at + 1] = t >> 8; } else {
          const d = t - (org + f.at + 1);
          if (d < -128 || d > 127) throw new Error(`rel8 ${f.n} out of range`);
          b[f.at] = d & 0xFF;
        }
      }
      return Buffer.from(b);
    },
  };
}

function lcg(seed) {
  let s = seed >>> 0;
  // The high bits: an LCG's low bits cycle with a short period.
  return (n) => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return n === undefined ? s : (s >>> 8) % n; };
}

// R1's word store into TABLE+0xFF writes TABLE+0x100 too, so the name keeps
// its distance.
const SUM = 0x5E0, TABLE = 0x600, FNAME = 0x710, SCHED = 0x800;

function build(seed, calls) {
  const a = Asm(0x100);
  // --- main: run the schedule ------------------------------------------------
  a.db(0xBE); a.dw(SCHED);                 // mov si, SCHED
  a.label('loop');
  a.db(0xAD);                              // lodsw
  a.db(0x3D); a.dw(2);                     // cmp ax, 2
  a.db(0x72); a.rel8('special');           // jb special
  a.db(0x89, 0xC7);                        // mov di, ax
  a.db(0xAC);                              // lodsb
  a.db(0x88, 0x05);                        // mov [di], al
  a.db(0xEB); a.rel8('loop');              // jmp loop
  a.label('special');
  a.db(0x85, 0xC0);                        // test ax, ax
  a.db(0x75); a.rel8('done');              // jnz done
  a.db(0xAD);                              // lodsw  (routine)
  a.db(0x56);                              // push si
  a.db(0xFF, 0xD0);                        // call ax
  a.db(0x5E);                              // pop si
  a.db(0x01, 0x06); a.dw(SUM);             // add [SUM], ax
  a.db(0x31, 0x1E); a.dw(SUM + 2);         // xor [SUM+2], bx
  a.db(0x01, 0x16); a.dw(SUM + 4);         // add [SUM+4], dx
  a.db(0x31, 0x2E); a.dw(SUM + 6);         // xor [SUM+6], bp
  a.db(0xEB); a.rel8('loop');              // jmp loop
  a.label('done');
  a.db(0xA3); a.dw(SUM + 8);               // mov [SUM+8], ax
  a.db(0x89, 0x1E); a.dw(SUM + 10);        // mov [SUM+10], bx
  a.db(0x89, 0x0E); a.dw(SUM + 12);        // mov [SUM+12], cx
  a.db(0x89, 0x16); a.dw(SUM + 14);        // mov [SUM+14], dx
  a.db(0x89, 0x2E); a.dw(SUM + 16);        // mov [SUM+16], bp
  a.db(0x89, 0x3E); a.dw(SUM + 18);        // mov [SUM+18], di
  a.db(0xB4, 0x3C, 0x31, 0xC9, 0xBA); a.dw(FNAME); a.db(0xCD, 0x21);   // create
  a.db(0x89, 0xC3);                                                     // mov bx, ax
  a.db(0xB4, 0x40, 0xB9); a.dw(0x120); a.db(0xBA); a.dw(SUM); a.db(0xCD, 0x21);   // write
  a.db(0xB4, 0x3E, 0xCD, 0x21);                                         // close
  a.db(0xB8, 0x00, 0x4C, 0xCD, 0x21);                                   // exit

  // Patchable bytes: [address label, kind]. 'any' takes any byte; the lists
  // keep an instruction the same length and valid.
  const pat = [];
  const any = (n) => { a.label(n); pat.push([n, 'any']); };
  const one = (n, list, v) => { a.label(n); pat.push([n, list]); a.db(v); };

  // --- R1: straight line, everything patchable -------------------------------
  a.at(0x300); a.label('R1');
  one('r1op', [0x05, 0x0D, 0x25, 0x2D, 0x35], 0x05); any('r1i0'); a.db(0x34); any('r1i1'); a.db(0x12);    // add ax, imm16
  a.db(0x81); one('r1m', [0xC3, 0xCB, 0xE3, 0xEB, 0xF3], 0xC3); any('r1i2'); a.db(0x78); any('r1i3'); a.db(0x56); // add bx, imm16
  a.db(0x83, 0xF2); any('r1i4'); a.db(0x11);                          // xor dx, imm8
  a.db(0xC1); one('r1s', [0xE5, 0xED, 0xC5, 0xCD, 0xFD], 0xE5); any('r1c'); a.db(3);   // shl bp, imm8
  a.db(0x01, 0xEB);                                                   // add bx, bp
  a.db(0x03, 0x16); any('r1d0'); a.db(0x10); a.db(TABLE >> 8);        // add dx, [TABLE+x]
  a.db(0xB9); any('r1i5'); a.db(0x22); any('r1i6'); a.db(0x33);       // mov cx, imm16
  a.db(0x01, 0xC8);                                                   // add ax, cx
  a.db(0x66, 0x05); any('r1i7'); a.db(1); any('r1i8'); a.db(2); any('r1i9'); a.db(3); any('r1i10'); a.db(4); // add eax, imm32
  a.db(0x6B, 0xC0); any('r1i11'); a.db(7);                            // imul ax, ax, imm8
  a.db(0x8D, 0x7F); any('r1d1'); a.db(5);                             // lea di, [bx+disp8]
  a.db(0x01, 0xF8);                                                   // add ax, di
  a.db(0x89, 0x1E); any('r1d2'); a.db(0x20); a.db(TABLE >> 8);        // mov [TABLE+x], bx
  a.db(0xC3);                                                         // ret

  // --- R2: a loop, immediates and trip count patchable ----------------------
  a.at(0x380); a.label('R2');
  a.db(0xB9); one('r2n', [1, 2, 3, 4, 5, 6, 7, 8], 5); a.db(0);       // mov cx, n
  a.label('r2top');
  a.db(0x05); any('r2i0'); a.db(0x40); any('r2i1'); a.db(0x01);       // add ax, imm16
  a.db(0xC1, 0xC3); any('r2c'); a.db(5);                              // rol bx, imm8
  a.db(0x83, 0xC2); any('r2i2'); a.db(9);                             // add dx, imm8
  a.db(0x31, 0xC5);                                                   // xor bp, ax
  a.db(0xE2); a.rel8('r2top');                                        // loop r2top
  a.db(0xC3);

  // --- R3: stores into its own next instruction ------------------------------
  a.at(0x400); a.label('R3');
  a.db(0x89, 0x06); a.dw('r3imm');                                    // mov [r3imm], ax
  a.db(0xEB, 0x00);                                                   // jmp $+2
  a.db(0x81); one('r3m', [0xC3, 0xCB, 0xE3, 0xEB, 0xF3], 0xC3); a.label('r3imm'); a.db(0x11, 0x11);   // add bx, imm16
  a.db(0x89, 0x1E); a.dw('r3imm2');                                   // mov [r3imm2], bx
  a.db(0x81); one('r3m2', [0xC2, 0xCA, 0xE2, 0xEA, 0xF2], 0xF2); a.label('r3imm2'); a.db(0x22, 0x22);   // xor dx, imm16 (no jmp between)
  a.db(0x01, 0xD5);                                                   // add bp, dx
  a.db(0xC3);

  // --- R4: a loop rewriting its own immediate every iteration ---------------
  a.at(0x480); a.label('R4');
  a.db(0xB9, 4, 0);                                                   // mov cx, 4
  a.label('r4top');
  a.db(0x81); one('r4m', [0xC2, 0xCA, 0xE2, 0xEA, 0xF2], 0xC2); a.label('r4imm'); a.db(0x01, 0x00);    // add dx, imm16
  a.db(0x89, 0x0E); a.dw('r4imm');                                    // mov [r4imm], cx
  a.db(0x01, 0xD0);                                                   // add ax, dx
  a.db(0xE2); a.rel8('r4top');                                        // loop r4top
  a.db(0xC3);

  a.at(FNAME); a.db(...Buffer.from('OUT.BIN\0'));
  a.at(SCHED);
  const lab = (n) => a.labels.get(n);
  // Labels are resolved before the schedule is laid out: every label above is
  // already placed, so the schedule can name addresses directly.
  const r = lcg(seed);
  const routines = ['R1', 'R1', 'R1', 'R2', 'R2', 'R3', 'R4'];
  const pool = (p) => pat.filter(([n]) => n.startsWith(p));
  const pools = { R1: pool('r1'), R2: pool('r2'), R3: pool('r3'), R4: pool('r4') };
  for (let i = 0; i < calls; i++) {
    const rt = routines[r(routines.length)];
    const pl = pools[rt];
    // Mostly operand bytes, sometimes an opcode; sometimes nothing at all, so
    // an unchanged variant is entered again.
    const np = rt === 'R1' || rt === 'R2' ? [0, 1, 1, 2, 3][r(5)] : [0, 0, 0, 1][r(4)];
    for (let k = 0; k < np; k++) {
      const [n, kind] = pl[r(pl.length)];
      const v = kind === 'any' ? r(256) : kind[r(kind.length)];
      a.dw(lab(n)); a.db(v);
    }
    a.dw(0); a.dw(lab(rt));
  }
  a.dw(1);
  return a.done();
}

// TOYVM_VOLRES_REF=<another tree's run-dos.js> adds that tree as one more
// configuration -- how the change was checked against the commit before it.
const REF = process.env.TOYVM_VOLRES_REF || null;
function run(dir, extra) {
  const ref = extra[0] === 'ref';
  if (ref) extra = extra.slice(1);
  const saved = path.join(dir, `saved${ref ? 'ref' : ''}${extra.join('')}`);
  const report = execFileSync(process.execPath, [ref ? REF : RUN, path.join(dir, 'SMC.COM'), `--file-root=${dir}`,
    '--guest-seconds=4', '--report', `--save-files=${saved}`, ...extra], { encoding: 'utf8', timeout: 120000 });
  const file = path.join(saved, 'out.bin');
  assert(fs.existsSync(file), `no OUT.BIN with ${extra.join(' ') || 'defaults'}:\n${report}`);
  return { out: fs.readFileSync(file), report };
}

// --no-cache compiles every block afresh at every entry: the reference that
// shares none of the volatile, resident or operand-patch machinery.
const CONFIGS = [[], ['--no-vol-operands'], ['--no-vol-resident'], ['--no-volatile'], ['--no-cache'],
  ...(REF ? [['ref']] : [])];
const seeds = [1, 2, 3];
for (const seed of seeds) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toyvm-volres-'));
  try {
    fs.writeFileSync(path.join(dir, 'SMC.COM'), build(seed, 2400));
    const res = CONFIGS.map((c) => run(dir, c));
    for (let i = 1; i < res.length; i++) {
      assert(res[i].out.equals(res[0].out),
        `seed ${seed}: ${CONFIGS[i].join(' ')} wrote different bytes than the default\n`
        + `default ${res[0].out.subarray(0, 20).toString('hex')}\nother   ${res[i].out.subarray(0, 20).toString('hex')}`);
    }
    const m = /\(resident: (\d+) guard hits, (\d+) misses, (\d+) installs, (\d+) resets, (\d+) operand patches\)/.exec(res[0].report);
    assert(m, `seed ${seed}: no resident line in the default report:\n${res[0].report}`);
    const [hits, , installs, , patches] = m.slice(1).map(Number);
    const n = /\(resident: (\d+) guard hits, (\d+) misses, (\d+) installs/.exec(res[1].report);
    assert(n, `seed ${seed}: no resident line with --no-vol-operands:\n${res[1].report}`);
    assert(hits > 500 && hits > 2 * installs, `seed ${seed}: the guard was hardly used: ${m[0]}`);
    assert(patches > 0, `seed ${seed}: no operand was claimed: ${m[0]}`);
    assert(installs < Number(n[3]), `seed ${seed}: operand loads did not save installs (${installs} vs ${n[3]})`);
    console.log(`PASS seed ${seed}: ${CONFIGS.length} configurations agree on ${res[0].out.length} bytes; `
      + `${hits} guard hits, ${installs} installs (${n[3]} comparing every byte), ${patches} operand patches`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
