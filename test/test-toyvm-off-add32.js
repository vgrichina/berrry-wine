'use strict';

// A word or dword at a 32-bit offset ending in FFFFh must continue into the
// next 64K page, not wrap back to the start of its own.
//
// The byte-wise fallback of the wide accessors stepped the offset with
// $off_add, which wrapped the low 16 bits and kept bits 16-30. For a 16-bit
// offset that is the 8086's wrap; for a 32-bit one it read the word at 1AFFFFh
// as [1AFFFFh] | [1A0000h] << 8. Death Rally's LZW decoder reads its code
// window with `lodsw / lodsb` at a flat ESI, crossed 1B0000h 78KB into the
// loading picture, decoded garbage past its 640x480 buffer over PMODE/W's heap
// header, and every later allocation failed: "ESP Fatal Error 13: Unable to
// allocate sufficient amount of Heap Memory!".
//
// The program below plants bytes either side of DS:20000h and a decoy at
// DS:10000h (where the wrapped read lands), reads and writes across the
// boundary with 0x67-prefixed forms, checks the 16-bit wrap at DS:FFFFh is
// still the 8086's, and exits with the number of the first failed check, or 42.

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const RUN = path.join(__dirname, '..', 'tools', 'toyvm', 'run-dos.js');

function build() {
  const b = [];
  const w = (...x) => b.push(...x);
  let check = 0;
  const failUnless = (jcc) => { check++; w(jcc, 0x05, 0xB8, check, 0x4C, 0xCD, 0x21); };
  const movEbx = (v) => w(0x66, 0xBB, v & 0xFF, (v >> 8) & 0xFF, (v >> 16) & 0xFF, 0);
  const movEsi = (v) => w(0x66, 0xBE, v & 0xFF, (v >> 8) & 0xFF, (v >> 16) & 0xFF, 0);

  w(0x8C, 0xC8, 0x8E, 0xD8);               // mov ax, cs / mov ds, ax
  movEbx(0x1FFFE);
  w(0x67, 0xC6, 0x03, 0x77);               // mov byte [ebx], 77h      (1FFFEh)
  w(0x67, 0xC6, 0x43, 0x01, 0x11);         // mov byte [ebx+1], 11h    (1FFFFh)
  w(0x67, 0xC6, 0x43, 0x02, 0x22);         // mov byte [ebx+2], 22h    (20000h)
  w(0x67, 0xC6, 0x43, 0x03, 0x88);         // mov byte [ebx+3], 88h    (20001h)
  movEsi(0x10000);
  w(0x67, 0xC6, 0x06, 0x33);               // mov byte [esi], 33h      (the decoy)

  // 1: mov ax, [ebx] at 1FFFFh reads 11h then 22h, not 11h then 33h.
  movEbx(0x1FFFF);
  w(0x67, 0x8B, 0x03);                     // mov ax, [ebx]
  w(0x3D, 0x11, 0x22); failUnless(0x74);   // cmp ax, 2211h / je

  // 2: lodsw with a 32-bit ESI -- Death Rally's own instruction.
  movEsi(0x1FFFF);
  w(0x67, 0xAD);                           // lodsw (ESI)
  w(0x3D, 0x11, 0x22); failUnless(0x74);

  // 3: a word store across the boundary lands its high byte at 20000h...
  w(0xB8, 0x66, 0x55);                     // mov ax, 5566h
  w(0x67, 0x89, 0x03);                     // mov [ebx], ax
  w(0x67, 0x8A, 0x43, 0x01);               // mov al, [ebx+1]
  w(0x3C, 0x55); failUnless(0x74);

  // 4: ...and not on the decoy.
  movEsi(0x10000);
  w(0x67, 0x8A, 0x06);                     // mov al, [esi]
  w(0x3C, 0x33); failUnless(0x74);

  // 5: a dword read straddling 20000h.
  movEbx(0x1FFFE);
  w(0x66, 0x67, 0x8B, 0x03);               // mov eax, [ebx]
  w(0x66, 0x3D, 0x77, 0x66, 0x55, 0x88); failUnless(0x74);

  // 6: a 16-bit offset still wraps like an 8086: [FFFFh] then [0000h].
  w(0xC6, 0x06, 0xFF, 0xFF, 0x44);         // mov byte [0FFFFh], 44h
  w(0xC6, 0x06, 0x00, 0x00, 0x99);         // mov byte [0000h], 99h
  w(0xA1, 0xFF, 0xFF);                     // mov ax, [0FFFFh]
  w(0x3D, 0x44, 0x99); failUnless(0x74);

  w(0xB8, 42, 0x4C, 0xCD, 0x21);           // mov ax, 4C2Ah / int 21h
  return { bytes: Buffer.from(b), checks: check };
}

const { bytes, checks } = build();
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toyvm-offadd32-'));
const exe = path.join(dir, 'OFFADD32.COM');
fs.writeFileSync(exe, bytes);

const out = execFileSync('node', [RUN, exe, '--dispatches=2m', '--report'],
  { encoding: 'utf8', timeout: 120000 });
fs.rmSync(dir, { recursive: true, force: true });

assert.ok(!/stuck at/.test(out), `the program parked on an instruction the decoder refused:\n${out}`);
const code = /exited=true code=(\d+)/.exec(out);
assert.ok(code, `the program never exited:\n${out}`);
assert.strictEqual(Number(code[1]), 42,
  `check ${code[1]} of ${checks} failed (see the numbered checks in build()):\n${out}`);
console.log(`PASS test-toyvm-off-add32: ${checks} checks over word/dword access across a 64K page at a 32-bit offset`);
