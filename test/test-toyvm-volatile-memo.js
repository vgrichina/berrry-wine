'use strict';

// Reusing a volatile paragraph's compile when its bytes are unchanged.
//
// A paragraph the guest keeps rewriting is "volatile" (dos-loop.js): every
// entry compiles it fresh into scratch and never caches it. Scorched Earth's
// main loop rewrites the same few bytes between a handful of values, so it
// paid about 400,000 full compiles in a few guest seconds. The memo keys a
// compile on the entry and the covered bytes, and reuses it only when every
// byte still matches -- so a byte that changed must never run stale code.
//
// The guest below alternates the patched instruction between ADD BX and ADD
// SI (modrm C3/C6) with an immediate of CX&7, 3000 times: eight distinct
// byte patterns, so the memo is hit, and a stale reuse would put a sum in the
// wrong register. BX must be 6000 (odd CX) and SI 4500 (even CX).
//
//   org 100h
//     xor bx,bx
//     xor si,si
//     mov cx,3000
//   top:
//     mov ax,cx
//     and ax,7
//     mov [patch+2],ax
//     mov al,0C6h
//     test cl,1
//     jz even
//     mov al,0C3h
//   even:
//     mov [patch+1],al
//     jmp short patch
//   patch:
//     add bx,word 1234h
//     loop top
//     mov [result],bx
//     mov [result+2],si
//     mov ah,3Ch
//     xor cx,cx
//     mov dx,fname
//     int 21h
//     mov bx,ax
//     mov ah,40h
//     mov cx,4
//     mov dx,result
//     int 21h
//     mov ah,3Eh
//     int 21h
//     mov ax,4C00h
//     int 21h
//   result dw 0,0
//   fname db 'OUT.BIN',0

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const RUN = path.join(__dirname, '..', 'tools', 'toyvm', 'run-dos.js');
const SMC = [
  '31db31f6b9b80b89c883e007a31f01b0c6f6c1017402b0c3a21e01eb0081c334',
  '12e2e4891e490189364b01b43c31c9ba4d01cd2189c3b440b90400ba4901cd21',
  'b43ecd21b8004ccd21000000004f55542e42494e00',
].join('');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toyvm-volmemo-'));
try {
  fs.writeFileSync(path.join(dir, 'SMC.COM'), Buffer.from(SMC, 'hex'));
  const saved = path.join(dir, 'saved');
  const report = execFileSync(process.execPath, [RUN, path.join(dir, 'SMC.COM'), `--file-root=${dir}`,
    '--guest-seconds=2', '--report', `--save-files=${saved}`], { encoding: 'utf8', timeout: 90000 });
  const out = fs.readFileSync(path.join(saved, 'out.bin'));
  assert.strictEqual(out.readUInt16LE(0), 6000, 'BX: sums of the ADD BX patterns');
  assert.strictEqual(out.readUInt16LE(2), 4500, 'SI: sums of the ADD SI patterns');
  const m = /(\d+) uncached compiles.*?(\d+) reused/.exec(report);
  assert(m, `no volatile line in the report:\n${report}`);
  const [compiles, reused] = [Number(m[1]), Number(m[2])];
  assert(compiles > 1000, `the patched paragraph was not volatile: ${m[0]}`);
  assert(reused > compiles / 2, `the memo was not used: ${m[0]}`);
  console.log(`PASS volatile compile memo: correct sums, ${reused} of ${compiles} compiles reused`);
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
