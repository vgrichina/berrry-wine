'use strict';

// The µop tier must not move an interrupt (dos-loop.js uopChain).
//
// Every timer IRQ goes in at a slice stop, and a slice stops at the first
// point past its date where L1 TESTS the budget: a real transfer, never a
// straight line and never a jmp_syn (emit.js fix J). A µop program attached
// to a loop has to stop at exactly those points, or the IRQ lands on another
// instruction and the guest takes another (valid) path -- Tyrian 2000 did, at
// 16 guest s: L1 stopped at 22f:3f1f, the tier one dispatch earlier at the
// program's head 22f:3f18, which L1 code falls into.
//
// The guest is Tyrian's sprite blitter (1ff:3efc-3f2e, a run-length stream:
// pixels, 0FDh transparent, 0FEh end of row, 0FFh n skip), run 30,000 times
// over a fixed stream, with the PIT's IRQ 0 every 7,919 dispatches into a
// handler that logs the interrupted IP into a 2 KB ring and folds it into a
// hash. With the tier on, every arm (E1, loopfn, several slice sizes) must
// end with the same RAM (the log included), registers and dispatch count as
// L1, and the program must have run in the tier. TOYVM_UOP_ALIGN=0 restores
// the old stops, and this test then fails.

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { runDos } = require('../tools/toyvm/run-dos');
const isa = require('../tools/toyvm/isa');

function asm() {
  const b = [], labels = new Map(), fixups = [];
  const at = () => 0x100 + b.length;
  return {
    w: (...x) => { b.push(...x); },
    label(n) { labels.set(n, at()); },
    rel8(n) { fixups.push({ i: b.length, n, size: 1 }); b.push(0); },
    rel16(n) { fixups.push({ i: b.length, n, size: 2 }); b.push(0, 0); },
    abs16(n) { fixups.push({ i: b.length, n, size: 2, abs: true }); b.push(0, 0); },
    done() {
      for (const f of fixups) {
        const t = labels.get(f.n);
        assert.ok(t !== undefined, `no such label: ${f.n}`);
        const v = f.abs ? t : t - (0x100 + f.i + f.size);
        if (f.size === 1) { assert.ok(v >= -128 && v <= 127, `${f.n} out of rel8 range`); b[f.i] = v & 0xFF; }
        else { b[f.i] = v & 0xFF; b[f.i + 1] = (v >> 8) & 0xFF; }
      }
      return Buffer.from(b);
    },
  };
}

// The sprite stream: ROWS rows of WIDTH pixels (deterministic LCG).
const ROWS = 8, WIDTH = 24, ITER = 30000;
function stream() {
  let s = 12345;
  const rnd = () => { s = (s * 1103515245 + 12345) >>> 0; return (s >>> 8) / (1 << 24); };
  const out = [];
  for (let r = 0; r < ROWS; r++) {
    let left = WIDTH;
    while (left > 0) {
      const x = rnd();
      if (left > 3 && x < 0.1) { const n = 1 + Math.floor(rnd() * (left - 2)); out.push(0xFF, n); left -= n; }
      else if (left < WIDTH && x < 0.14 && r < ROWS - 1) { out.push(0xFE); left = 0; }
      else if (x < 0.35) { out.push(0xFD); left--; }
      else { out.push(Math.floor(rnd() * 0xFD)); left--; }
    }
  }
  return out;
}

function program() {
  const a = asm(), { w } = a;
  w(0xB8, 0x08, 0x25); w(0xBA); a.abs16('irq'); w(0xCD, 0x21);       // mov ax,2508h; mov dx,irq; int 21h
  // PIT channel 0 is left alone: the host's own IRQ cadence (irqEvery) drives it.
  a.label('outer');
  w(0x31, 0xC0);                                                     // xor ax,ax
  w(0xBE); a.abs16('data');                                          // mov si,data
  w(0xBF); a.abs16('dest');                                          // mov di,dest
  w(0xB3, ROWS);                                                     // mov bl,ROWS
  w(0xBA, 8, 0);                                                     // mov dx,8
  w(0xBD, WIDTH, 0);                                                 // mov bp,WIDTH
  w(0xEB); a.rel8('L16');                                            // jmp L16
  a.label('Lfc'); w(0x80, 0xFF, 0xFF); w(0x74); a.rel8('L0c');        // cmp bh,ff; jz L0c
  w(0x46, 0x01, 0xCF, 0x01, 0xD7, 0xFE, 0xCB);                       // inc si; add di,cx; add di,dx; dec bl
  w(0x74); a.rel8('L2e'); w(0xEB); a.rel8('L16');                    // jz L2e; jmp L16
  a.label('L0c'); w(0x46, 0x8A, 0x04, 0x01, 0xC7, 0x29, 0xC1, 0x46);  // inc si; mov al,[si]; add di,ax; sub cx,ax; inc si
  w(0xEB); a.rel8('L18');                                            // jmp L18
  a.label('L16'); w(0x89, 0xE9);                                     // mov cx,bp
  a.label('L18'); w(0x8A, 0x3C, 0x80, 0xFF, 0xFD);                   // mov bh,[si]; cmp bh,fd
  w(0x74); a.rel8('L24'); w(0x77); a.rel8('Lfc');                    // jz L24; ja Lfc
  w(0x88, 0x3D);                                                     // mov [di],bh
  a.label('L24'); w(0x46, 0x47, 0xE2); a.rel8('L18');                // inc si; inc di; loop L18
  w(0x01, 0xD7, 0xFE, 0xCB, 0x75); a.rel8('L16');                    // add di,dx; dec bl; jnz L16
  a.label('L2e'); w(0xFF, 0x0E); a.abs16('count');                   // dec word [count]
  w(0x75); a.rel8('outerj');
  w(0xB8, 0x00, 0x4C, 0xCD, 0x21);                                   // mov ax,4c00h; int 21h
  a.label('outerj'); w(0xE9); a.rel16('outer');                     // jmp near outer
  // IRQ 0: log the interrupted IP, fold it into the hash, EOI, IRET.
  a.label('irq');
  w(0x55, 0x89, 0xE5, 0x50, 0x53);                                   // push bp; mov bp,sp; push ax; push bx
  w(0x2E, 0x8B, 0x1E); a.abs16('ptr');                               // mov bx,[cs:ptr]
  w(0x8B, 0x46, 0x02);                                               // mov ax,[bp+2]
  w(0x2E, 0x89, 0x87); a.abs16('log');                               // mov [cs:bx+log],ax
  w(0x2E, 0xD1, 0x06); a.abs16('hash');                              // rol word [cs:hash],1
  w(0x2E, 0x31, 0x06); a.abs16('hash');                              // xor [cs:hash],ax
  w(0x83, 0xC3, 0x02, 0x81, 0xE3, 0xFE, 0x07);                       // add bx,2; and bx,7feh
  w(0x2E, 0x89, 0x1E); a.abs16('ptr');                               // mov [cs:ptr],bx
  w(0x2E, 0xFF, 0x06); a.abs16('nirq');                              // inc word [cs:nirq]
  w(0xB0, 0x20, 0xE6, 0x20, 0x5B, 0x58, 0x5D, 0xCF);                 // mov al,20h; out 20h,al; pop bx; pop ax; pop bp; iret
  a.label('count'); w(ITER & 0xFF, ITER >> 8);
  a.label('ptr'); w(0, 0);
  a.label('hash'); w(0, 0);
  a.label('nirq'); w(0, 0);
  a.label('data'); w(...stream());
  a.label('log'); w(...new Array(0x800).fill(0));
  a.label('dest'); w(...new Array(ROWS * (WIDTH + 8) + 64).fill(0));
  return a.done();
}
const build = program;

async function run(com, uop, slice) {
  const r = await runDos({ exe: com, budget: 400e6, slice, irqEvery: 7919, log: () => {}, uop });
  const regs = r.vm.getAll();
  const ram = crypto.createHash('sha256').update(Buffer.from(r.vm.mem.buffer, 0, isa.GUEST_RAM_SIZE)).digest('hex');
  return { regs, ram, dispatched: r.dispatched, uop: r.uop, mem: Buffer.from(r.vm.mem.buffer, 0, 0x100000) };
}

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toyvm-uop-irq-'));
  const com = path.join(dir, 'BLIT.COM');
  fs.writeFileSync(com, build());
  const sched = { sampleAfter: 1e6, profileFor: 2e6, every: 4e6, top: 4 };
  for (const slice of [5e4, 1e6]) {
    const off = await run(com, null, slice);
    // The program's own counters: it finished, and it was interrupted a lot.
    for (const [name, engine] of [['e1', 'e1'], ['loopfn', 'loopfn']]) {
      const on = await run(com, { ...sched, engine }, slice);
      const u = on.uop;
      assert.ok(u && u.installs >= 1, `${name}/${slice}: no µop program installed (${JSON.stringify(u && u.declined)})`);
      assert.ok(u.steps > 0.3 * on.dispatched, `${name}/${slice}: the tier ran only ${u.steps} of ${on.dispatched} dispatches`);
      assert.strictEqual(on.dispatched, off.dispatched, `${name}/${slice}: dispatches ${on.dispatched} vs L1 ${off.dispatched}`);
      for (const k of Object.keys(off.regs)) assert.strictEqual(on.regs[k], off.regs[k], `${name}/${slice}: ${k} differs`);
      if (on.ram !== off.ram) {
        let i = 0;
        while (i < off.mem.length && off.mem[i] === on.mem[i]) i++;
        assert.fail(`${name}/${slice}: guest RAM differs from L1 (first at ${i.toString(16)}): an IRQ moved`);
      }
      console.log(`${name}/${slice}: ok  ${off.dispatched} dispatches, ${(100 * u.steps / on.dispatched).toFixed(1)}% in µop,`
        + ` heads ${u.heads.map((h) => h.head).join(' ')}, entries ${u.entries}`);
    }
  }
  console.log('test-toyvm-uop-irq: ok');
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { build };
