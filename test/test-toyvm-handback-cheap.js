'use strict';

// Two handbacks Scorched Earth's menus paid on every poll, gone -- and the
// guest must not be able to tell.
//
// Scorch polls the mouse and keyboard through a rewritten intr() stub: a far
// call into `push bp; int 33h; pop bp; retf` that the program re-patches, so
// every iteration left wasm several times (~170,000 handbacks a guest second,
// 9.2 of 10 MIPS in Chrome). Two of those exits were generic:
//
// 1. A far return whose jump-table slot another block had taken. The table is
//    direct-mapped and only a compile publishes into it, so a return address
//    compiled once and then evicted missed FOREVER: each return handed back,
//    found the code already cached, and went back in without republishing.
//    CodeCache.entryFor now refreshes the slot on that cache hit.
//
// 2. INT 21h AH=0Bh (key waiting?) and INT 33h AX=0Bh (mouse motion) went to
//    the host. With no key queued / with the mouse unmoved since the last
//    read their answers are constants, and emit.js $intfast now gives them in
//    wasm (set_intfast bits 4/16 and 8).
//
// Part 1: R1 below is a far return the return stack cannot predict (the frame
// is pushed by hand), and block B sits at an offset that hashes to R1's slot.
// Before the fix the run took one handback per iteration (20,013); after it,
// a handful. The checksum in BX proves the same path ran.
//
//   org 100h
//     mov cx,20000
//     xor bx,bx
//   top:
//     push cs
//     push word R1
//     jmp sub1
//   R1:                    ; 100:010B
//     add bx,cx
//     test cx,1
//     jnz B
//     jmp B2
//   sub1:
//     inc bx
//     retf
//     times ... nop        ; pad to 100:2E53, R1's jump-table slot
//   B:
//     xor bx,5
//   B2:
//     dec cx
//     jnz top
//     ; write BX to OUT.BIN, exit
//
// Part 2: INT 21h AH=0Bh and INT 33h AX=0Bh 5,000 times each, with every
// 32-bit register they touch (and the high halves they must leave alone), SP,
// and the PSP:2Eh stack stamp folded into a checksum. The run with $intfast
// must write the same bytes as --no-int-fast, with and without a key queued,
// and answer the calls in wasm.
//
//   org 100h
//   cpu 386
//     xor ax,ax
//     int 33h
//     xor esi,esi
//     mov bp,5000
//   l: mov eax,0DEAD0B77h
//     int 21h
//     add esi,eax / rol esi,3
//     mov eax,0BEEF000Bh
//     mov ecx,0CAFE1234h
//     mov edx,0F00D5678h
//     int 33h
//     add esi,eax / rol esi,3 / add esi,ecx / rol esi,3 / add esi,edx / rol esi,3
//     movzx edi,sp / add esi,edi
//     dec bp / jnz l
//     ; write ESI and dword [2Ch] (env seg + the 2Eh stamp) to OUT.BIN, exit

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const isa = require('../tools/toyvm/isa');

const RUN = path.join(__dirname, '..', 'tools', 'toyvm', 'run-dos.js');

const R1 = 0x10B, B = 0x2E53, COM_CS = 0x100;
const JT_HEAD = 'b9204e31db0e680b01eb0d01cbf7c101000f853e2de93e2d43cb';
const JT_TAIL = '83f305490f85aad2891e7d2eb43c31c9ba7f2ecd2189c3b440b90200ba7d2e'
  + 'cd21b43ecd21b8004ccd2100004f55542e42494e00';
const IF_COM = [
  '31c0cd336631f6bd881366b8770baddecd216601c666c1c60366b80b00efbe66b9',
  '3412feca66ba78560df0cd336601c666c1c6036601ce66c1c6036601d666c1c603',
  '660fb7fc6601fe4d75be668936770166a12c0066a37b01b43c31c9ba7f01cd2189',
  'c3b440b90800ba7701cd21b43ecd21b8004ccd2100000000000000004f55542e42',
  '494e00',
].join('');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toyvm-hbcheap-'));
const run = (com, extra) => {
  const saved = path.join(dir, `saved${extra.join('')}`);
  const report = execFileSync(process.execPath, [RUN, path.join(dir, com), `--file-root=${dir}`,
    '--guest-seconds=2', '--report', `--save-files=${saved}`, ...extra], { encoding: 'utf8', timeout: 90000 });
  const m = /(\d+) handbacks, (\d+) interrupts(?: \(\+(\d+) answered in wasm\))?/.exec(report);
  assert(m, `no handback line in the report:\n${report}`);
  assert(/stop: exited\(0\)/.test(report), `${com} did not exit cleanly:\n${report}`);
  return { out: fs.readFileSync(path.join(saved, 'out.bin')).toString('hex'),
    handbacks: Number(m[1]), fast: Number(m[3] || 0) };
};

try {
  // Part 1. If the hash ever changes, B no longer collides with R1 and this
  // would pass without testing anything: say so instead.
  assert.strictEqual(isa.jhash(COM_CS, B), isa.jhash(COM_CS, R1),
    'B must share R1\'s jump-table slot; recompute the pad for the new jhash');
  const jt = Buffer.concat([Buffer.from(JT_HEAD, 'hex'),
    Buffer.alloc(B - 0x100 - JT_HEAD.length / 2, 0x90), Buffer.from(JT_TAIL, 'hex')]);
  fs.writeFileSync(path.join(dir, 'JT.COM'), jt);
  const r = run('JT.COM', []);
  assert.strictEqual(r.out, '2010', 'BX checksum of the collision loop');
  assert(r.handbacks < 200, `far return to an evicted slot handed back every iteration: ${r.handbacks}`);
  console.log(`PASS evicted jump-table slot refreshed: ${r.handbacks} handbacks for 20,000 far returns`);

  // Part 2.
  fs.writeFileSync(path.join(dir, 'IF.COM'), Buffer.from(IF_COM, 'hex'));
  for (const keys of [[], ['--keys=x']]) {
    const fast = run('IF.COM', keys);
    const host = run('IF.COM', [...keys, '--no-int-fast']);
    assert.strictEqual(fast.out, host.out, `wasm answers differ from the host's ${keys.join(' ')}`);
    assert(fast.fast >= 10000, `INT 21h/0Bh and 33h/0Bh were not answered in wasm: ${fast.fast}`);
    assert(fast.handbacks < host.handbacks / 100, `${fast.handbacks} vs ${host.handbacks} handbacks`);
    console.log(`PASS INT 21h/0Bh + 33h/0Bh in wasm${keys.length ? ' (key queued)' : ''}: `
      + `out ${fast.out} identical, ${fast.handbacks} vs ${host.handbacks} handbacks`);
  }
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
