'use strict';

// A second EXEC into the memory a first child ran from must not run the first
// child's compiled code.
//
// The toy VM caches compiled traces per (cs, entry ip) and drops them when the
// GUEST stores into them ($smc). An EXEC'd image is written by the host, which
// no store check sees, and a child loaded after an earlier one exits lands at
// the same PSP -- so the same cs:ip. One Must Fall 2097's launcher runs
// SETUP.EXE and then FILE0001.EXE at that one segment; FILE0001 ran SETUP's
// traces and wandered off into garbage after its first INT 21h
// (docs/re-notes/dos-omf2097.md). dos.js now records host writes and
// dos-loop.js drops compiled code under them after every service.
//
// The guest: PARENT.COM EXECs A.COM (`mov ax,4C11h; int 21h`) and then B.COM
// (`mov ax,4C22h; int 21h`), collects each exit code with AH=4Dh and writes
// the two bytes to OUT.BIN. Stale code gives 11h 11h; correct is 11h 22h.
//
//   org 100h
//     mov [pblock+4],cs
//     mov dx,nameA
//     call run
//     mov [res],al
//     mov dx,nameB
//     call run
//     mov [res+1],al
//     mov ah,3Ch / xor cx,cx / mov dx,fname / int 21h
//     mov bx,ax / mov ah,40h / mov cx,2 / mov dx,res / int 21h
//     mov ah,3Eh / int 21h
//     mov ax,4C00h / int 21h
//   run:
//     mov ax,4B00h / push cs / pop es / mov bx,pblock / int 21h
//     jc fail
//     mov ah,4Dh / int 21h / ret
//   fail:
//     mov al,0FFh / ret
//   pblock dw 0,tail,0,0,0,0,0
//   tail   db 0,0Dh
//   nameA db 'A.COM',0 / nameB db 'B.COM',0 / fname db 'OUT.BIN',0 / res db 0,0

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const RUN = path.join(__dirname, '..', 'tools', 'toyvm', 'run-dos.js');
const PARENT = [
  '8c0e4c01ba5801e82a00a26c01ba5e01e82100a26d01b43c31c9ba6401cd2189c3',
  'b440b90200ba6c01cd21b43ecd21b8004ccd21b8004b0e07bb4801cd217205b44d',
  'cd21c3b0ffc30000560100000000000000000000000d412e434f4d00422e434f4d',
  '004f55542e42494e000000',
].join('');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toyvm-exec-stale-'));
try {
  fs.writeFileSync(path.join(dir, 'PARENT.COM'), Buffer.from(PARENT, 'hex'));
  fs.writeFileSync(path.join(dir, 'A.COM'), Buffer.from('b8114ccd21', 'hex'));
  fs.writeFileSync(path.join(dir, 'B.COM'), Buffer.from('b8224ccd21', 'hex'));
  const saved = path.join(dir, 'saved');
  const report = execFileSync(process.execPath, [RUN, path.join(dir, 'PARENT.COM'), `--file-root=${dir}`,
    '--dispatches=2m', '--report', '--trace-int', `--save-files=${saved}`], { encoding: 'utf8', timeout: 90000 });
  // Both children at one PSP is the premise: without it the test proves nothing.
  const psps = [...report.matchAll(/exec \S+ \(\d+ bytes\) at psp ([0-9a-f]+)/g)].map(m => m[1]);
  assert.strictEqual(psps.length, 2, `expected two EXECs:\n${report}`);
  assert.strictEqual(psps[0], psps[1], `children loaded at different PSPs (${psps}); the test needs one`);
  const out = fs.readFileSync(path.join(saved, 'out.bin'));
  assert.strictEqual(out[0], 0x11, 'A.COM exit code');
  assert.strictEqual(out[1], 0x22, 'B.COM exit code: 11h means B ran A\'s cached code');
  console.log(`PASS exec over a previous child: exit codes ${out[0].toString(16)}h ${out[1].toString(16)}h at psp ${psps[0]}`);
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
