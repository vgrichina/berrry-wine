#!/usr/bin/env node
'use strict';

// A registry entry's dos.config (lib/apps.js) is a configuration file the
// program's own SETUP would have written -- DOOM's DEFAULT.CFG choosing the
// Sound Blaster. LiveRun seeds it into the guest's writable C: layer before
// the program starts. This runs a small .COM through the desktop driver
// (tools/toyvm/dos-app-run.js, the same LiveRun the page uses) that opens
// CFG.TXT, reads four bytes and writes them to OUT.BIN; with no seed the open
// fails and OUT.BIN holds zeros. It also checks the DOOM entry's file names
// the card the toy VM actually has.

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DRIVER = path.join(ROOT, 'tools', 'toyvm', 'dos-app-run.js');

// org 100h:
//   mov dx,140h / mov ax,3D00h / int 21h      open CFG.TXT
//   mov bx,ax / mov ah,3Fh / mov cx,4 / mov dx,150h / int 21h   read 4
//   mov ah,3Ch / xor cx,cx / mov dx,148h / int 21h               create OUT.BIN
//   mov bx,ax / mov ah,40h / mov cx,4 / mov dx,150h / int 21h    write 4
//   mov ah,3Eh / int 21h / mov ax,4C00h / int 21h
// 140h "CFG.TXT",0  148h "OUT.BIN",0  150h four-byte buffer
const COM = Buffer.concat([
  Buffer.from('ba4001b8003dcd2189c3b43fb90400ba5001cd21b43c31c9ba4801cd2189c3b440b90400ba5001cd21b43ecd21b8004ccd21', 'hex'),
  Buffer.alloc(0x140 - 0x132),
  Buffer.from('CFG.TXT\0OUT.BIN\0\0\0\0\0', 'latin1'),
]);

function run(extra) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toyvm-seed-'));
  try {
    fs.writeFileSync(path.join(dir, 'SEED.COM'), COM);
    const saved = path.join(dir, 'saved');
    execFileSync(process.execPath, [DRIVER, `--root=${dir}`, '--exe=SEED.COM',
      '--guest-seconds=2', '--seconds=60', `--save-files=${saved}`, ...extra],
      { stdio: 'pipe', timeout: 90000 });
    assert(!fs.existsSync(path.join(dir, 'CFG.TXT')), 'the seed never touches the host directory');
    return fs.readFileSync(path.join(saved, 'out.bin'), 'latin1');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

assert.strictEqual(run(['--config=CFG.TXT=SB7!']), 'SB7!', 'the guest reads the seeded file');
assert.strictEqual(run([]), '\0\0\0\0', 'without a seed there is no CFG.TXT');

// DOOM's seed: Sound Blaster for effects and music, at the base and IRQ the
// toy VM's card really uses (SB_IRQ_VEC 0x0F = IRQ 7).
const { APPS } = require(path.join(ROOT, 'lib', 'apps.js'));
const { dosLaunchSpec } = require(path.join(ROOT, 'lib', 'dos-app.js'));
const doom = dosLaunchSpec(APPS.dos_doom).config.find(c => c.name === 'DEFAULT.CFG');
assert(doom, 'dos_doom seeds DEFAULT.CFG');
const cfg = Object.fromEntries(doom.text.split(/\r?\n/).filter(Boolean).map(l => l.split(/\s+/)));
assert.deepStrictEqual([cfg.snd_sfxdevice, cfg.snd_musicdevice, cfg.snd_sbport, cfg.snd_sbirq, cfg.snd_sbdma],
  ['3', '3', '544', '7', '1']);
const dosSrc = fs.readFileSync(path.join(ROOT, 'tools', 'toyvm', 'dos.js'), 'utf8');
assert(/const SB_IRQ_VEC = 0x0F;/.test(dosSrc), 'the card raises IRQ 7; DEFAULT.CFG must follow it if that changes');

console.log('PASS seed files: guest reads a dos.config file from C:, host untouched; DOOM DEFAULT.CFG names SB 220/IRQ7/DMA1');
