#!/usr/bin/env node
'use strict';

// A blocking key read must see a key that is still on its way through IRQ 1.
//
// With an INT 15h hook installed, a key reaches the INT 16h queue only after
// the BIOS IRQ 1 handler has run the hook (Machine.biosKeyboardIntercept).
// A program parked in INT 21h AH=08h used to stop the session as "waiting for
// a key", and a key pressed then was never delivered: no guest code ran, so
// the IRQ never fired. The Hexen demo's DOS/4GW installs such a hook, and its
// "Press any key to continue" ignored every key. The fix delivers IRQ 1 into
// the wait, as a BIOS waiting with interrupts on does.
//
// This test uses a .COM run through the desktop driver
// (tools/toyvm/dos-app-run.js). It hooks INT 15h with a pass-through
// (stc / retf 2), reads one key with AH=08h, and writes it to OUT.BIN. The
// key is pressed a second after the read has blocked.

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const DRIVER = path.join(__dirname, '..', 'tools', 'toyvm', 'dos-app-run.js');
const HANDLER = 0x170, NAME = 0x180, BUF = 0x200;
const w = v => [v & 0xff, (v >> 8) & 0xff];
const code = [
  0xB8, 0x15, 0x25, 0xBA, ...w(HANDLER), 0xCD, 0x21,              // set INT 15h -> handler
  0xB4, 0x08, 0xCD, 0x21,                                         // read key, no echo
  0xA2, ...w(BUF),                                                // mov [BUF],al
  0xB4, 0x3C, 0x31, 0xC9, 0xBA, ...w(NAME), 0xCD, 0x21,           // create OUT.BIN
  0x89, 0xC3, 0xB4, 0x40, 0xB9, 1, 0x00, 0xBA, ...w(BUF), 0xCD, 0x21, // write 1
  0xB4, 0x3E, 0xCD, 0x21, 0xB8, 0x00, 0x4C, 0xCD, 0x21,           // close, exit
];
assert(code.length <= HANDLER - 0x100, 'code fits below the handler');
const COM = Buffer.concat([Buffer.from(code), Buffer.alloc(HANDLER - 0x100 - code.length),
  Buffer.from([0xF9, 0xCA, 0x02, 0x00]), Buffer.alloc(NAME - HANDLER - 4), Buffer.from('OUT.BIN\0', 'latin1')]);

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toyvm-keywait-'));
try {
  fs.writeFileSync(path.join(dir, 'K.COM'), COM);
  const saved = path.join(dir, 'saved');
  const out = execFileSync(process.execPath, [DRIVER, `--root=${dir}`, '--exe=K.COM', '--guest-seconds=4',
    '--seconds=60', `--save-files=${saved}`, '--input=1:key:a'], { stdio: 'pipe', timeout: 90000 }).toString();
  assert(!/waiting for a key/.test(out), `the key reached the read:\n${out}`);
  const b = fs.readFileSync(path.join(saved, 'out.bin'));
  assert.strictEqual(b[0], 0x61, 'AH=08h returned the key pressed through IRQ 1 and the INT 15h hook');
  console.log('PASS blocking key read with INT 15h hooked takes a key delivered by IRQ 1 into the wait');
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
