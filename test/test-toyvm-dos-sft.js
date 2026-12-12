'use strict';

// The job file table and system file table, read the way DJGPP's fstat()
// reads them: the PSP's JFT (far pointer at PSP+34h) maps a handle to an SFT
// index, and the SFT chain starts at the far pointer at LoL+4 (INT 21h
// AH=52h). Quake 1.06 stopped on "Error fstating c:/id1/pak0.pak" because the
// JFT byte for its handle was not there. A hand-assembled .COM creates a file,
// writes 10 bytes, copies the JFT byte and the SFT entry it names, closes the
// file and reads the JFT byte again.

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { runDos } = require('../tools/toyvm/run-dos');
const { PSP_SEG } = require('../tools/toyvm/dos');

function sftProbeCom() {
  const code = [
    0xB4, 0x3C, 0x31, 0xC9, 0xBA, 0x80, 0x01, 0xCD, 0x21,   // create "T.DAT"
    0xA3, 0x90, 0x01, 0x89, 0xC3,                           // [190] = bx = handle
    0xB4, 0x40, 0xB9, 0x0A, 0x00, 0xBA, 0x80, 0x01, 0xCD, 0x21, // write 10 bytes
    0xC4, 0x3E, 0x34, 0x00,                                 // les di, [PSP+34h]
    0x8B, 0x1E, 0x90, 0x01, 0x26, 0x8A, 0x01, 0xA2, 0x92, 0x01, // [192] = JFT[h]
    0xB4, 0x52, 0xCD, 0x21,                                 // es:bx = LoL
    0x26, 0xC4, 0x5F, 0x04,                                 // les bx, es:[bx+4]
    0xA0, 0x92, 0x01, 0xB1, 0x3B, 0xF6, 0xE1,               // ax = index * 3Bh
    0x01, 0xC3, 0x83, 0xC3, 0x06, 0x89, 0xDE,               // si = entry
    0xBF, 0xA0, 0x01, 0xB9, 0x3B, 0x00,                     // di = 1A0, cx = 3Bh
    0x1E, 0x06, 0x1F, 0x07, 0xF3, 0xA4, 0x0E, 0x1F,         // copy it, ds = cs
    0xB4, 0x3E, 0x8B, 0x1E, 0x90, 0x01, 0xCD, 0x21,         // close
    0xC4, 0x3E, 0x34, 0x00,
    0x8B, 0x1E, 0x90, 0x01, 0x26, 0x8A, 0x01, 0xA2, 0x93, 0x01, // [193] = JFT[h]
    0xB8, 0x00, 0x4C, 0xCD, 0x21,
  ];
  const com = new Uint8Array(0x100 + 0x3B);
  com.set(code, 0);
  com.set([...Buffer.from('T.DAT'), 0], 0x80);
  return com;
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toyvm-sft-'));
  const exe = path.join(dir, 'SFT.COM');
  fs.writeFileSync(exe, sftProbeCom());
  const r = await runDos({ exe, budget: 200000, seconds: 5, sound: false, log() {} });
  assert.equal(r.machine.exited, true, 'exits through DOS');
  const mem = r.vm.mem, at = (PSP_SEG << 4) + 0x100;
  const handle = mem[at + 0x90] | mem[at + 0x91] << 8, entry = at + 0xA0;
  assert.ok(handle >= 5, `created a file handle (${handle})`);
  assert.equal(mem[at + 0x92], handle, 'JFT maps the open handle to its SFT entry');
  assert.equal(mem[entry] | mem[entry + 1] << 8, 1, 'SFT entry is referenced');
  assert.equal(mem[entry + 0x11] | mem[entry + 0x12] << 8, 10, 'SFT size is the bytes written');
  assert.equal(mem[entry + 0x15], 10, 'SFT position is past the write');
  assert.equal(Buffer.from(mem.subarray(entry + 0x20, entry + 0x2B)).toString('latin1'), 'T       DAT', 'SFT name in FCB form');
  assert.equal(mem[entry + 0x05] & 0x80, 0, 'a file, not a device');
  assert.equal(mem[at + 0x93], 0xFF, 'closing frees the JFT slot');
  console.log('PASS test-toyvm-dos-sft: JFT at PSP+34h maps handles into the SFT chain at LoL+4 (size, position, FCB name), freed on close');
})().catch(e => { console.error(e); process.exitCode = 1; });
