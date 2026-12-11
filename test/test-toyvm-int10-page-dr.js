#!/usr/bin/env node
'use strict';

// Two toy VM fixes from the second DOS desktop batch, through the desktop
// driver (tools/toyvm/dos-app-run.js) with one small .COM:
//
// 1. MOV DRn, r32 / MOV r32, DRn (0F 23 / 0F 21). The decoder gave up on them,
//    and CWSDPMI (Quake) clears the debug registers before it starts a
//    client. They are registers: a value written reads back, DR4/DR5 alias
//    DR6/DR7, and DR6 reads with its reserved bits set.
// 2. INT 10h AH=05h in EGA mode 0Dh. Page 1 starts at plane byte 2000h (the
//    mode's 8 KB regen size, CRTC in byte mode). The text formula put it at
//    800h, which is how Duke Nukem II's picture came out shifted after its
//    first page flip.

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const DRIVER = path.join(__dirname, '..', 'tools', 'toyvm', 'dos-app-run.js');
const NAME = 0x1C0, BUF = 0x200;
const w = v => [v & 0xff, (v >> 8) & 0xff];
const code = [
  0x66, 0xB8, 0x78, 0x56, 0x34, 0x12,         // mov eax,12345678h
  0x0F, 0x23, 0xC8,                           // mov dr1,eax
  0x66, 0x31, 0xC0,                           // xor eax,eax
  0x0F, 0x21, 0xC8,                           // mov eax,dr1
  0x66, 0xA3, ...w(BUF),                      // mov [BUF],eax
  0x0F, 0x21, 0xF0,                           // mov eax,dr6
  0x66, 0xA3, ...w(BUF + 4),                  // mov [BUF+4],eax
  0x66, 0xB8, 0x00, 0x00, 0x00, 0x00,         // mov eax,0
  0x0F, 0x23, 0xF8,                           // mov dr7,eax (no breakpoint enabled)
  0x0F, 0x21, 0xE0,                           // mov eax,dr4 (alias of dr6)
  0x66, 0xA3, ...w(BUF + 8),                  // mov [BUF+8],eax
  0xB8, 0x0D, 0x00, 0xCD, 0x10,               // mov ax,000Dh / int 10h
  0xB8, 0x01, 0x05, 0xCD, 0x10,               // mov ax,0501h / int 10h
  0xB8, 0x40, 0x00, 0x8E, 0xC0,               // mov ax,40h / mov es,ax
  0x26, 0xA1, 0x4E, 0x00, 0xA3, ...w(BUF + 12), // mov ax,es:[4Eh] / mov [BUF+12],ax
  0x26, 0xA0, 0x62, 0x00, 0xA2, ...w(BUF + 14), // mov al,es:[62h] / mov [BUF+14],al
  0xB4, 0x3C, 0x31, 0xC9, 0xBA, ...w(NAME), 0xCD, 0x21,             // create OUT.BIN
  0x89, 0xC3, 0xB4, 0x40, 0xB9, 16, 0x00, 0xBA, ...w(BUF), 0xCD, 0x21, // write 16
  0xB4, 0x3E, 0xCD, 0x21, 0xB8, 0x00, 0x4C, 0xCD, 0x21,             // close, exit
];
assert(code.length <= NAME - 0x100, 'code fits below the name');
const COM = Buffer.concat([Buffer.from(code), Buffer.alloc(NAME - 0x100 - code.length), Buffer.from('OUT.BIN\0', 'latin1')]);

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toyvm-dr-page-'));
try {
  fs.writeFileSync(path.join(dir, 'T.COM'), COM);
  const saved = path.join(dir, 'saved'), json = path.join(dir, 'run.json');
  execFileSync(process.execPath, [DRIVER, `--root=${dir}`, '--exe=T.COM', '--guest-seconds=1', '--seconds=60',
    `--save-files=${saved}`, `--json=${json}`, `--input=0.5:png:${path.join(dir, 'shot.png')}`],
  { stdio: 'pipe', timeout: 90000 });
  const b = fs.readFileSync(path.join(saved, 'out.bin'));
  assert.strictEqual(b.readUInt32LE(0), 0x12345678, 'DR1 reads back what was written');
  assert.strictEqual(b.readUInt32LE(4), 0xFFFF0FF0, 'DR6 reads with its reserved bits set');
  assert.strictEqual(b.readUInt32LE(8), 0xFFFF0FF0, 'DR4 is DR6');
  assert.strictEqual(b.readUInt16LE(12), 0x2000, 'BDA page offset: page 1 of mode 0Dh is 2000h');
  assert.strictEqual(b[14], 1, 'BDA active page');
  const r = JSON.parse(fs.readFileSync(json, 'utf8'));
  assert.strictEqual(r.pngs[0].video.start, 0x2000, 'CRTC start address shows page 1 at 2000h');
  console.log('PASS MOV DRn round trip, DR4/DR6 alias; INT 10h AH=05 page 1 of mode 0Dh at 2000h');
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
