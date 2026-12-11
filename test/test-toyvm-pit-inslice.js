#!/usr/bin/env node
'use strict';

// The PIT counter counts between clock dates (Machine.pitCount): a read is
// placed at the dispatch it happens on (Machine.audioNow), not frozen at the
// last date. Every AdLib driver of the era waits between OPL register writes
// by spinning on channel 0 for a few counts; with the counter standing still
// for a whole slice each such wait cost a full timer period, and Tyrian 2000's
// music interrupt outran its own period so the game under it never ran.
//
// A small .COM, run through the desktop driver (tools/toyvm/dos-app-run.js):
// wait for one BIOS tick (so a clock date has happened), then with interrupts
// off latch-and-read channel 0 sixteen times around a ~600-instruction delay,
// and write the readings to OUT.BIN. Interrupts off means no date in between
// unless a slice ends there, so a frozen counter reads (almost) one value.
// The readings must count down, and two runs must read identical values: the
// position is guest work, never host time.

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const DRIVER = path.join(__dirname, '..', 'tools', 'toyvm', 'dos-app-run.js');

// A tiny assembler: byte chunks and rel8 jumps to labels, org 100h.
function assemble(items) {
  const labels = {}; let at = 0x100;
  for (const it of items) {
    if (typeof it === 'string') labels[it] = at;
    else at += it.rel8 ? 2 : it.length;
  }
  const out = []; at = 0x100;
  for (const it of items) {
    if (typeof it === 'string') continue;
    if (it.rel8) {
      const d = labels[it.to] - (at + 2);
      assert(d >= -128 && d < 128, `rel8 to ${it.to}`);
      out.push(it.rel8, d & 0xff); at += 2;
    } else { out.push(...it); at += it.length; }
  }
  return { bytes: Buffer.from(out), labels };
}
const NAME = 0x180, BUF = 0x200, N = 16;
const prog = assemble([
  [0xB8, 0x40, 0x00, 0x8E, 0xC0],             // mov ax,40h / mov es,ax
  [0x26, 0xA1, 0x6C, 0x00],                   // mov ax,es:[6Ch]
  'tick', [0x26, 0x3B, 0x06, 0x6C, 0x00],     // cmp ax,es:[6Ch]
  { rel8: 0x74, to: 'tick' },                 // je tick
  [0xFA],                                     // cli
  [0xBF, BUF & 0xff, BUF >> 8],               // mov di,BUF
  [0xB9, N, 0x00],                            // mov cx,N
  'read', [0xB0, 0x00, 0xE6, 0x43],           // mov al,0 / out 43h,al (latch ch0)
  [0xE4, 0x40, 0x88, 0xC3],                   // in al,40h / mov bl,al
  [0xE4, 0x40, 0x88, 0xC7],                   // in al,40h / mov bh,al
  [0x89, 0x1D, 0x83, 0xC7, 0x02],             // mov [di],bx / add di,2
  [0x51, 0xB9, 0xC8, 0x00],                   // push cx / mov cx,200
  'delay', [0x46],                            // inc si
  { rel8: 0xE2, to: 'delay' },                // loop delay
  [0x59],                                     // pop cx
  { rel8: 0xE2, to: 'read' },                 // loop read
  [0xFB],                                     // sti
  [0xB4, 0x3C, 0x31, 0xC9, 0xBA, NAME & 0xff, NAME >> 8, 0xCD, 0x21], // create OUT.BIN
  [0x89, 0xC3, 0xB4, 0x40, 0xB9, N * 2, 0x00, 0xBA, BUF & 0xff, BUF >> 8, 0xCD, 0x21], // write
  [0xB4, 0x3E, 0xCD, 0x21, 0xB8, 0x00, 0x4C, 0xCD, 0x21],          // close, exit
]);
assert(prog.bytes.length <= NAME - 0x100, 'code fits below the name');
const COM = Buffer.concat([prog.bytes, Buffer.alloc(NAME - 0x100 - prog.bytes.length), Buffer.from('OUT.BIN\0', 'latin1')]);

function run() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toyvm-pit-'));
  try {
    fs.writeFileSync(path.join(dir, 'PIT.COM'), COM);
    const saved = path.join(dir, 'saved');
    execFileSync(process.execPath, [DRIVER, `--root=${dir}`, '--exe=PIT.COM',
      '--guest-seconds=2', '--seconds=60', `--save-files=${saved}`], { stdio: 'pipe', timeout: 90000 });
    const b = fs.readFileSync(path.join(saved, 'out.bin'));
    return Array.from({ length: N }, (_, i) => b.readUInt16LE(i * 2));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const a = run();
const show = a.map(v => v.toString(16)).join(' ');
// Channel 0 counts down from 65536; ~600 instructions at the driver's 10 MIPS
// is ~70 counts, so consecutive readings must differ (allowing one reload).
let down = 0;
for (let i = 1; i < N; i++) {
  const d = (a[i - 1] - a[i] + 0x10000) % 0x10000;
  if (d > 0 && d < 0x8000) down++;
}
assert(down >= N - 2, `channel 0 counts down between reads inside a slice: ${show}`);
assert.deepStrictEqual(run(), a, 'the readings are a function of guest work, identical run to run');

console.log(`PASS PIT in-slice: ${down}/${N - 1} reads counted down, deterministic (${show})`);
