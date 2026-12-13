'use strict';
// INT 21h AH=42h (lseek) answered in wasm (fix 33, emit.js $lseek_fast /
// $stub_fast) against dos.js's own int21 AH=42h.
//
// FS.COM creates DATA.BIN (300 bytes), then makes three passes of 400 rounds
// of ten seeks -- AL 0/1/2, signed CX:DX, past either end, a bad handle,
// AL=3 -- with a one-byte read after some, folding AX, DX (and their high
// halves), the flags and SP into ESI. Pass 1 calls the host's vector
// directly (the INT path); pass 2 goes through an INT 21h hook that chains
// with JMP FAR, and pass 3 through one that chains with PUSHF / CALL FAR and
// IRETs itself (both reach the stub by a transfer, $stub_fast), with IF set
// so timer IRQs land around the calls. It writes ESI, dword [2Ch] (the
// environment segment and the PSP:2Eh stack stamp) and the SFT entry's
// position for handle 5 to OUT.BIN. Both runs must write the same bytes, and
// the wasm run must answer nearly all of the 9,600 plain seeks itself.
//
//   org 100h / cpu 386
//     mov ah,3Ch / xor cx,cx / mov dx,fname / int 21h / mov [h],ax
//     mov bx,ax / mov ah,40h / mov cx,300 / mov dx,100h / int 21h
//     xor esi,esi / call rounds
//     mov ax,3521h / int 21h / mov [old],bx / mov [old+2],es / push ds / pop es
//     mov ax,2521h / mov dx,hook_jmp / int 21h / sti / call rounds
//     mov ax,2521h / mov dx,hook_call / int 21h / call rounds
//     push ds / lds dx,[old] / mov ax,2521h / int 21h / pop ds
//     ; ESI, [2Ch], dword [0C2h:6+5*3Bh+15h] -> OUT.BIN, exit
//   hook_jmp:  jmp far [cs:old]
//   hook_call: pushf / call far [cs:old] / iret
//   rounds: 400 x for each case (al, cx, dx, bad handle, read):
//     mov eax,0DEAD4200h / mov al,[case] / mov bx,[h] (or 99)
//     mov ecx,0CAFE0000h / mov cx,.. / mov edx,0F00D0000h / mov dx,.. / int 21h
//     pushf / pop di / and di,0EFFh / fold eax, edx, edi, sp into esi
//     (read: mov ah,3Fh / mov cx,1 / int 21h / fold the byte)
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { runDos } = require('../tools/toyvm/run-dos');

const FS_COM = [
  'b43c31c9ba8402cd21a36f0289c3b440b92c01ba0001cd216631f6e87f00b82135cd21891e73028c0675021e07b82125ba91',
  '01cd21fbe86400b82125ba9601cd21e859001ec5167302b82125cd211f668936780266a12c0066a37c021eb8c2008ed866a1',
  '42011f66a38002b43e8b1e6f02cd21b43c31c9ba8d02cd2189c3b440b90c00ba7802cd21b43ecd21b8004ccd212eff2e7302',
  '9c2eff1e7302cfc70671029001bd290266b80042adde8a46008b1e6f02807e05007403bb630066b90000feca8b4e0166ba00',
  '000df08b5603cd219c5f81e7ff0e6601c666c1c6036601d666c1c6036601fe66c1c603660fb7fc6601fe807e0600741f6656',
  'b43f8b1e6f02b90100ba7702cd21665e660fb60677026601c666c1c60583c50781fd6f027286ff0e71020f857bffc3000000',
  '0a0000010100000500000101fffff0ff00010200000000000002ffff00ff0001000000e803000001ff7f0000000000ffffff',
  'ff00010000001400010003000007000001000000000000000000000000000000000000000000444154412e42494e004f5554',
  '2e42494e00',
].join('');

async function run(variant, fastSeek) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toyvm-fastseek-'));
  try {
    const exe = path.join(dir, 'FS.COM');
    fs.writeFileSync(exe, Buffer.from(FS_COM, 'hex'));
    const r = await runDos({ exe, variant, fileRoot: dir, budget: 400e6, seconds: 60, sound: false,
      log() {}, fastSeek });
    assert.equal(r.machine.exited, true, `${variant} fastSeek=${fastSeek}: exits`);
    // Files the guest creates live in the machine's overlay (run-dos --save-files).
    const saved = path.join(dir, 'saved');
    require('../tools/toyvm/save-files').saveFiles(saved, r.machine.tempFiles);
    return { out: fs.readFileSync(path.join(saved, 'out.bin')).toString('hex'), r };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

(async () => {
  for (const variant of ['tailcall', 'switch']) {
    const host = await run(variant, false), fast = await run(variant, true);
    assert.equal(fast.out, host.out, `${variant}: OUT.BIN (checksum, PSP:2Eh, SFT position)`);
    assert.equal(host.r.intsFast, 0, `${variant}: the host run answers every seek itself`);
    // A stub-chained seek with an IRQ owed and IF set in its frame is the
    // host's (the IRQ goes first), so a few of the 9,600 may hand back.
    assert.ok(fast.r.intsFast >= 9550, `${variant}: seeks answered in wasm: ${fast.r.intsFast}`);
    assert.ok(fast.r.handbacks * 1.8 < host.r.handbacks, `${variant}: ${fast.r.handbacks} vs ${host.r.handbacks} handbacks`);
    console.log(`PASS INT 21h AH=42h in wasm (${variant}): out ${fast.out} identical, `
      + `${fast.r.intsFast} answered in wasm, ${fast.r.handbacks} vs ${host.r.handbacks} handbacks`);
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
