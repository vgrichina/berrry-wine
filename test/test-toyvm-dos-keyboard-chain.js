'use strict';

// A DOS program that hooks INT 9 and chains to the BIOS, reading keys through
// every console path a game uses, run through the desktop's own driver
// (tools/toyvm/dos-app-run.js, the LiveRun the page uses).
//
// Four toy VM fixes are pinned here (docs/dos-on-desktop.md):
//   - port 60h re-read: the INT 9 hook reads 60h and then chains to the BIOS
//     handler at F000:0300, which reads 60h again. That second read must see
//     the same byte. It used to advance the queue, so the hook never saw the
//     48h after E0h and Commander Keen never walked.
//   - no duplicate key on chaining: the BIOS handler a hook chains to must not
//     queue the INT 16h key a second time (it was already queued at keyDown).
//   - a blocking read with nothing typed waits for a key instead of answering
//     AX=0 (AL=0 is the extended-key prefix; the Lemmings menu ate it).
//   - INT 21h AH=07/08 return an extended key as 00h and then its scan code.
//
// KBPOLL.COM polls (INT 16h AH=01, INT 21h AH=0Bh) before each read, so the
// guest is running when IRQ1 arrives. KB.COM is the same program without the
// polls, so every read blocks. Both write OUT.BIN: the reads, an "INT 16h
// still has a key" byte that must be 0, then every byte the hook read from
// port 60h. KBPOLL.COM's source (KB.COM drops the p1/p2/p3 loops and w1):
//
//   org 100h
//   start:
//     mov ax,3509h
//     int 21h
//     mov [old9],bx
//     mov [old9+2],es
//     mov dx,int9
//     mov ax,2509h
//     int 21h
//   p1:
//     mov ah,1
//     int 16h
//     jz p1
//     mov ah,0
//     int 16h
//     call store_ax
//   p2:
//     mov ah,0Bh
//     int 21h
//     or al,al
//     jz p2
//     mov ah,7
//     int 21h
//     call store_al
//     mov ah,7
//     int 21h
//     call store_al
//   p3:
//     mov ah,0Bh
//     int 21h
//     or al,al
//     jz p3
//     mov ah,8
//     int 21h
//     call store_al
//     mov cx,0
//   w1:
//     loop w1
//     mov ah,1
//     int 16h
//     mov al,0
//     jz empty
//     mov al,1
//   empty:
//     call store_al
//     push ds
//     lds dx,[old9]
//     mov ax,2509h
//     int 21h
//     pop ds
//     mov ah,3Ch
//     xor cx,cx
//     mov dx,fname
//     int 21h
//     mov bx,ax
//     mov ah,40h
//     mov cx,[outp]
//     sub cx,outb
//     mov dx,outb
//     int 21h
//     mov ah,40h
//     mov cx,[nscan]
//     mov dx,scans
//     int 21h
//     mov ah,3Eh
//     int 21h
//     mov ax,4C00h
//     int 21h
//   store_ax:
//     push di
//     mov di,[outp]
//     mov [di],al
//     mov [di+1],ah
//     add word [outp],2
//     pop di
//     ret
//   store_al:
//     push di
//     mov di,[outp]
//     mov [di],al
//     inc word [outp]
//     pop di
//     ret
//   int9:
//     push ax
//     push bx
//     push ds
//     push cs
//     pop ds
//     in al,60h
//     mov bx,[nscan]
//     cmp bx,60
//     jae full
//     mov [scans+bx],al
//     inc word [nscan]
//   full:
//     pop ds
//     pop bx
//     pop ax
//     jmp far [cs:old9]
//   old9 dd 0
//   nscan dw 0
//   outp dw outb
//   fname db 'OUT.BIN',0
//   outb times 16 db 0
//   scans times 64 db 0

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const DRIVER = path.join(__dirname, '..', 'tools', 'toyvm', 'dos-app-run.js');
const KBPOLL = [
  'b80935cd21891ed0018c06d201bab001b80925cd21b401cd1674fab400cd16e8',
  '7000b40bcd2108c074f8b407cd21e87200b407cd21e86b00b40bcd2108c074f8',
  'b408cd21e85c00b90000e2feb401cd16b0007402b001e84a001ec516d001b809',
  '25cd211fb43c31c9bad801cd2189c3b4408b0ed60181e9e001bae001cd21b440',
  '8b0ed401baf001cd21b43ecd21b8004ccd21578b3ed60188058865018306d601',
  '025fc3578b3ed6018805ff06d6015fc350531e0e1fe4608b1ed40183fb3c7308',
  '8887f001ff06d4011f5b582eff2ed001000000000000e0014f55542e42494e00',
  '0000000000000000000000000000000000000000000000000000000000000000',
  '0000000000000000000000000000000000000000000000000000000000000000',
  '00000000000000000000000000000000',
].join('');
const KB = [
  'b80935cd21891eb5018c06b701ba9501b80925cd21b400cd16e85b00b407cd21',
  'e86500b407cd21e85e00b408cd21e85700b401cd16b0007402b001e84a001ec5',
  '16b501b80925cd211fb43c31c9babd01cd2189c3b4408b0ebb0181e9c501bac5',
  '01cd21b4408b0eb901bad501cd21b43ecd21b8004ccd21578b3ebb0188058865',
  '018306bb01025fc3578b3ebb018805ff06bb015fc350531e0e1fe4608b1eb901',
  '83fb3c73088887d501ff06b9011f5b582eff2eb501000000000000c5014f5554',
  '2e42494e00000000000000000000000000000000000000000000000000000000',
  '0000000000000000000000000000000000000000000000000000000000000000',
  '000000000000000000000000000000000000000000',
].join('');

function run(name, bytes) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toyvm-kbchain-'));
  try {
    fs.writeFileSync(path.join(dir, name), Buffer.from(bytes, 'hex'));
    const saved = path.join(dir, 'saved');
    execFileSync(process.execPath, [DRIVER, `--root=${dir}`, `--exe=${name}`,
      '--guest-seconds=4', '--seconds=60', `--save-files=${saved}`,
      '--input=0.3:key:ArrowUp,0.6:key:ArrowDown,0.9:key:a'], { stdio: 'pipe', timeout: 90000 });
    return [...fs.readFileSync(path.join(saved, 'out.bin'))];
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const hex2 = a => a.map(b => b.toString(16).padStart(2, '0')).join(' ');

// Blocking: AX=4800 for Up from INT 16h AH=00, then 00 50 from two AH=07
// reads of Down, 61 from AH=08, nothing left over.
const blocking = run('KB.COM', KB);
assert.deepStrictEqual(blocking.slice(0, 6), [0x00, 0x48, 0x00, 0x50, 0x61, 0x00],
  `blocking reads: ${hex2(blocking)}`);

// Polling: the same reads, and the hook saw every byte of every key once and
// in order (a's break code may land after the exit).
const polled = run('KBPOLL.COM', KBPOLL);
assert.deepStrictEqual(polled.slice(0, 6), [0x00, 0x48, 0x00, 0x50, 0x61, 0x00],
  `polled reads: ${hex2(polled)}`);
const scans = polled.slice(6);
assert.deepStrictEqual(scans.slice(0, 9), [0xE0, 0x48, 0xE0, 0xC8, 0xE0, 0x50, 0xE0, 0xD0, 0x1E],
  `port 60h bytes the INT 9 hook read: ${hex2(scans)}`);
assert(scans.length <= 10, `port 60h bytes the INT 9 hook read: ${hex2(scans)}`);

console.log('PASS INT 9 chain: port 60h re-read, no duplicate key, blocking retry, DOS extended pairs');
