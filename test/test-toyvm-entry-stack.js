'use strict';

// The stack a program starts on is the one DOS EXEC hands over, with nothing
// pushed on top: an EXE gets its header's SS:SP exactly, a .COM gets SP=FFFE
// over a zero word (the `ret` exit to the PSP's INT 20h).
//
// Both top-level drivers -- run-dos.js and the desktop's live.js -- used to
// push one more zero word, so every program started two bytes low (an EXE at
// header SP-2, a .COM at FFFC). Beneath a Steel Sky's DOS extender (Doug
// Huffman's) pushes its file handle under header SP 100h and reads it back
// with `es: mov ebx, [0fch]`; two bytes low, it read its own load segment
// (011Ah) as the handle, failed the read and ran into zeros.
//
// Each program checks its own SP (and the .COM its return word) and exits
// with code 55h when right, and spins when wrong (the desktop driver reports
// whether the guest exited, not its code). Run through both drivers.

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const TOOLS = path.join(__dirname, '..', 'tools', 'toyvm');
const RUN = path.join(TOOLS, 'run-dos.js');
const APP = path.join(TOOLS, 'dos-app-run.js');

// MZ, two-paragraph header, SS:SP = 0000:0100 relative to the image.
function exe() {
  const code = [
    0x89, 0xE0,             // mov ax, sp
    0x3D, 0x00, 0x01,       // cmp ax, 100h
    0x75, 0x05,             // jne bad
    0xB8, 0x55, 0x4C,       // mov ax, 4C55h
    0xCD, 0x21,             // int 21h
    0xEB, 0xFE,             // bad: jmp $
  ];
  const size = 32 + code.length;
  const h = Buffer.alloc(32);
  h.write('MZ', 0, 'latin1');
  h.writeUInt16LE(size % 512, 2);
  h.writeUInt16LE(Math.ceil(size / 512), 4);
  h.writeUInt16LE(0, 6);          // relocations
  h.writeUInt16LE(2, 8);          // header paragraphs
  h.writeUInt16LE(0x10, 0x0A);    // min alloc: the 256-byte stack
  h.writeUInt16LE(0xFFFF, 0x0C);
  h.writeUInt16LE(0, 0x0E);       // SS
  h.writeUInt16LE(0x100, 0x10);   // SP
  h.writeUInt16LE(0, 0x14);       // IP
  h.writeUInt16LE(0, 0x16);       // CS
  h.writeUInt16LE(0x1C, 0x18);
  return Buffer.concat([h, Buffer.from(code)]);
}

function com() {
  return Buffer.from([
    0x89, 0xE3,             // mov bx, sp
    0x81, 0xFB, 0xFE, 0xFF, // cmp bx, 0FFFEh
    0x75, 0x0A,             // jne bad
    0x83, 0x3F, 0x00,       // cmp word [bx], 0
    0x75, 0x05,             // jne bad
    0xB8, 0x55, 0x4C,       // mov ax, 4C55h
    0xCD, 0x21,             // int 21h
    0xEB, 0xFE,             // bad: jmp $
  ]);
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toyvm-entry-stack-'));
try {
  fs.writeFileSync(path.join(dir, 'SPEXE.EXE'), exe());
  fs.writeFileSync(path.join(dir, 'SPCOM.COM'), com());
  for (const name of ['SPEXE.EXE', 'SPCOM.COM']) {
    const out = execFileSync(process.execPath, [RUN, path.join(dir, name), '--dispatches=200k', '--report'],
      { encoding: 'utf8', timeout: 120000 });
    assert.match(out, /exited=true code=85\b/, `run-dos ${name}: expected exit code 55h (85):\n${out}`);
    const live = execFileSync(process.execPath, [APP, `--root=${dir}`, `--exe=${name}`,
      '--guest-seconds=1', '--seconds=60', '--log'], { encoding: 'utf8', timeout: 120000 });
    assert.match(live, /stop=exited\b/, `dos-app-run (live.js) ${name}: expected the guest to exit:\n${live}`);
  }
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log('PASS test-toyvm-entry-stack: EXE starts at header SP, .COM at FFFE over a zero word, in run-dos and live');
