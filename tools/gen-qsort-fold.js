#!/usr/bin/env node
// Generates src/10-helpers-qsort-fold-gen.wat: handler 396 ($th_qsort), the
// msvcr70.dll qsort (VC7, 0x7c00317f in its own image) run as WAT over the
// guest's registers, flags and stack, one x86 instruction at a time, with the
// game's comparator entered as its compiled µop program (docs/
// uop-tier-design.md §54). Run it after editing the listing or a template:
//
//   node tools/gen-qsort-fold.js            write the .wat
//   node tools/gen-qsort-fold.js --check    exit 1 if the .wat is stale
//
// The listing below is the function's every instruction (tools/disasm-cfg.js
// over the DLL), main piece and its two BBT stubs. Offsets are from P, the
// first byte of the main piece (0x7c002f9e in the image, base 0x7c000000);
// the code has no relocations, so the bytes are the same at any load base.
// The FNV-1a of those bytes is the signature 10-helpers-qsort-fold.wat
// checks before it registers a copy (printed here, pasted there).
//
// Every jump target, the entry and each call's return site is a state: a
// label of one br_table loop. A transfer charges one block like the threaded
// terminator it stands for ($branch_end_at, $jcc_end) and leaves with $eip
// at its target once the budget is spent; the five byte-swap loops are one
// native swap each, charged per iteration. Each `call [esp+N]` is the
// comparator: its µop program runs in place ($uop_run); with none, or when
// it leaves anywhere but the return site, the driver leaves at the call
// target and the threaded code takes over until a return site's block
// (which carries op 396 too) enters the driver again.
'use strict';
const fs = require('fs');
const path = require('path');

const LISTING = `
7c002f9e  8b fb                        mov edi, ebx
7c002fa0  e9 15 01 00 00               jmp 0x7c0030ba
7c002fa5  3b da                        cmp ebx, edx
7c002fa7  73 14                        jnb short 0x7c002fbd
7c002fa9  8b 4c 24 18                  mov ecx, [esp+0x18]
7c002fad  89 5c 8c 20                  mov [esp+ecx*4+0x20], ebx
7c002fb1  89 94 8c 98 00 00 00         mov [esp+ecx*4+0x98], edx
7c002fb8  41                           inc ecx
7c002fb9  89 4c 24 18                  mov [esp+0x18], ecx
7c002fbd  3b c6                        cmp eax, esi
7c002fbf  0f 83 26 02 00 00            jnb 0x7c0031eb
7c002fc5  8b 5c 24 10                  mov ebx, [esp+0x10]
7c002fc9  89 74 24 14                  mov [esp+0x14], esi
7c002fcd  e9 f3 01 00 00               jmp 0x7c0031c5
7c002fd2  5f                           pop edi
7c002fd3  5e                           pop esi
7c002fd4  5d                           pop ebp
7c002fd5  5b                           pop ebx
7c002fd6  81 c4 00 01 00 00            add esp, 0x100
7c002fdc  c3                           ret
7c002fdd  d1 e8                        shr eax, 1
7c002fdf  0f af c5                     imul eax, ebp
7c002fe2  03 c3                        add eax, ebx
7c002fe4  8b f8                        mov edi, eax
7c002fe6  57                           push edi
7c002fe7  53                           push ebx
7c002fe8  ff 94 24 28 01 00 00         call [esp+0x128]
7c002fef  83 c4 08                     add esp, 0x8
7c002ff2  85 c0                        test eax, eax
7c002ff4  7e 22                        jle short 0x7c003018
7c002ff6  3b df                        cmp ebx, edi
7c002ff8  8b c7                        mov eax, edi
7c002ffa  74 1c                        jz short 0x7c003018
7c002ffc  8b cb                        mov ecx, ebx
7c002ffe  2b cf                        sub ecx, edi
7c003000  8b f5                        mov esi, ebp
7c003002  8a 18                        mov bl, [eax]
7c003004  8a 14 01                     mov dl, [ecx+eax]
7c003007  88 1c 01                     mov [ecx+eax], bl
7c00300a  88 10                        mov [eax], dl
7c00300c  40                           inc eax
7c00300d  4e                           dec esi
7c00300e  75 f2                        jnz short 0x7c003002
7c003010  8b 5c 24 10                  mov ebx, [esp+0x10]
7c003014  8b 74 24 14                  mov esi, [esp+0x14]
7c003018  56                           push esi
7c003019  53                           push ebx
7c00301a  ff 94 24 28 01 00 00         call [esp+0x128]
7c003021  83 c4 08                     add esp, 0x8
7c003024  85 c0                        test eax, eax
7c003026  0f 8f 4d 02 00 00            jg 0x7c003279
7c00302c  56                           push esi
7c00302d  57                           push edi
7c00302e  ff 94 24 28 01 00 00         call [esp+0x128]
7c003035  83 c4 08                     add esp, 0x8
7c003038  85 c0                        test eax, eax
7c00303a  7e 1e                        jle short 0x7c00305a
7c00303c  3b fe                        cmp edi, esi
7c00303e  8b c6                        mov eax, esi
7c003040  74 18                        jz short 0x7c00305a
7c003042  8b cf                        mov ecx, edi
7c003044  2b ce                        sub ecx, esi
7c003046  8b f5                        mov esi, ebp
7c003048  8a 18                        mov bl, [eax]
7c00304a  8a 14 01                     mov dl, [ecx+eax]
7c00304d  88 1c 01                     mov [ecx+eax], bl
7c003050  88 10                        mov [eax], dl
7c003052  40                           inc eax
7c003053  4e                           dec esi
7c003054  75 f2                        jnz short 0x7c003048
7c003056  8b 5c 24 10                  mov ebx, [esp+0x10]
7c00305a  8b 74 24 14                  mov esi, [esp+0x14]
7c00305e  8b ff                        mov edi, edi
7c003060  eb 58                        jmp short 0x7c0030ba
7c003062  2b f5                        sub esi, ebp
7c003064  3b f7                        cmp esi, edi
7c003066  76 10                        jbe short 0x7c003078
7c003068  57                           push edi
7c003069  56                           push esi
7c00306a  ff 94 24 28 01 00 00         call [esp+0x128]
7c003071  83 c4 08                     add esp, 0x8
7c003074  85 c0                        test eax, eax
7c003076  7f ea                        jg short 0x7c003062
7c003078  3b de                        cmp ebx, esi
7c00307a  0f 87 9b 00 00 00            ja 0x7c00311b
7c003080  8b c6                        mov eax, esi
7c003082  74 2e                        jz short 0x7c0030b2
7c003084  8b 8c 24 1c 01 00 00         mov ecx, [esp+0x11c]
7c00308b  8b eb                        mov ebp, ebx
7c00308d  2b ee                        sub ebp, esi
7c00308f  89 4c 24 1c                  mov [esp+0x1c], ecx
7c003093  8d 09                        lea ecx, [ecx]
7c003095  8a 0c 28                     mov cl, [eax+ebp]
7c003098  8a 10                        mov dl, [eax]
7c00309a  88 14 28                     mov [eax+ebp], dl
7c00309d  88 08                        mov [eax], cl
7c00309f  8b 4c 24 1c                  mov ecx, [esp+0x1c]
7c0030a3  40                           inc eax
7c0030a4  49                           dec ecx
7c0030a5  89 4c 24 1c                  mov [esp+0x1c], ecx
7c0030a9  75 ea                        jnz short 0x7c003095
7c0030ab  8b ac 24 1c 01 00 00         mov ebp, [esp+0x11c]
7c0030b2  3b fe                        cmp edi, esi
7c0030b4  0f 84 e4 fe ff ff            jz 0x7c002f9e
7c0030ba  3b fb                        cmp edi, ebx
7c0030bc  76 1f                        jbe short 0x7c0030dd
7c0030be  03 dd                        add ebx, ebp
7c0030c0  3b df                        cmp ebx, edi
7c0030c2  73 19                        jnb short 0x7c0030dd
7c0030c4  57                           push edi
7c0030c5  53                           push ebx
7c0030c6  ff 94 24 28 01 00 00         call [esp+0x128]
7c0030cd  83 c4 08                     add esp, 0x8
7c0030d0  85 c0                        test eax, eax
7c0030d2  7e ea                        jle short 0x7c0030be
7c0030d4  3b fb                        cmp edi, ebx
7c0030d6  77 8a                        ja short 0x7c003062
7c0030d8  e9 7a b5 00 00               jmp 0x7c00e657
7c0030dd  8b 44 24 14                  mov eax, [esp+0x14]
7c0030e1  03 dd                        add ebx, ebp
7c0030e3  3b d8                        cmp ebx, eax
7c0030e5  0f 87 77 ff ff ff            ja 0x7c003062
7c0030eb  57                           push edi
7c0030ec  53                           push ebx
7c0030ed  ff 94 24 28 01 00 00         call [esp+0x128]
7c0030f4  83 c4 08                     add esp, 0x8
7c0030f7  85 c0                        test eax, eax
7c0030f9  7e e2                        jle short 0x7c0030dd
7c0030fb  8d 1b                        lea ebx, [ebx]
7c0030fd  e9 60 ff ff ff               jmp 0x7c003062
7c003102  57                           push edi
7c003103  56                           push esi
7c003104  ff 94 24 28 01 00 00         call [esp+0x128]
7c00310b  83 c4 08                     add esp, 0x8
7c00310e  85 c0                        test eax, eax
7c003110  74 0f                        jz short 0x7c003121
7c003112  3b fe                        cmp edi, esi
7c003114  72 2b                        jb short 0x7c003141
7c003116  e9 43 b5 00 00               jmp 0x7c00e65e
7c00311b  03 f5                        add esi, ebp
7c00311d  3b fe                        cmp edi, esi
7c00311f  73 06                        jnb short 0x7c003127
7c003121  2b f5                        sub esi, ebp
7c003123  3b f7                        cmp esi, edi
7c003125  77 db                        ja short 0x7c003102
7c003127  8b 44 24 10                  mov eax, [esp+0x10]
7c00312b  2b f5                        sub esi, ebp
7c00312d  3b f0                        cmp esi, eax
7c00312f  76 14                        jbe short 0x7c003145
7c003131  57                           push edi
7c003132  56                           push esi
7c003133  ff 94 24 28 01 00 00         call [esp+0x128]
7c00313a  83 c4 08                     add esp, 0x8
7c00313d  85 c0                        test eax, eax
7c00313f  74 e6                        jz short 0x7c003127
7c003141  8b 44 24 10                  mov eax, [esp+0x10]
7c003145  8b 54 24 14                  mov edx, [esp+0x14]
7c003149  8b ca                        mov ecx, edx
7c00314b  8b fe                        mov edi, esi
7c00314d  2b cb                        sub ecx, ebx
7c00314f  2b f8                        sub edi, eax
7c003151  3b f9                        cmp edi, ecx
7c003153  0f 8c 4c fe ff ff            jl 0x7c002fa5
7c003159  3b c6                        cmp eax, esi
7c00315b  73 14                        jnb short 0x7c003171
7c00315d  8b 4c 24 18                  mov ecx, [esp+0x18]
7c003161  89 44 8c 20                  mov [esp+ecx*4+0x20], eax
7c003165  89 b4 8c 98 00 00 00         mov [esp+ecx*4+0x98], esi
7c00316c  41                           inc ecx
7c00316d  89 4c 24 18                  mov [esp+0x18], ecx
7c003171  3b da                        cmp ebx, edx
7c003173  73 76                        jnb short 0x7c0031eb
7c003175  8b 74 24 14                  mov esi, [esp+0x14]
7c003179  89 5c 24 10                  mov [esp+0x10], ebx
7c00317d  eb 46                        jmp short 0x7c0031c5
7c00317f  8b 44 24 08                  mov eax, [esp+0x8]
7c003183  81 ec 00 01 00 00            sub esp, 0x100
7c003189  83 f8 02                     cmp eax, 0x2
7c00318c  0f 82 44 fe ff ff            jb 0x7c002fd6
7c003192  53                           push ebx
7c003193  55                           push ebp
7c003194  8b ac 24 14 01 00 00         mov ebp, [esp+0x114]
7c00319b  85 ed                        test ebp, ebp
7c00319d  56                           push esi
7c00319e  57                           push edi
7c00319f  0f 84 2d fe ff ff            jz 0x7c002fd2
7c0031a5  8b 9c 24 14 01 00 00         mov ebx, [esp+0x114]
7c0031ac  8d 70 ff                     lea esi, [eax-0x1]
7c0031af  0f af f5                     imul esi, ebp
7c0031b2  90                           nop
7c0031b3  03 f3                        add esi, ebx
7c0031b5  c7 44 24 18 00 00 00 00      mov [esp+0x18], 0x0
7c0031bd  89 5c 24 10                  mov [esp+0x10], ebx
7c0031c1  89 74 24 14                  mov [esp+0x14], esi
7c0031c5  8b c6                        mov eax, esi
7c0031c7  2b c3                        sub eax, ebx
7c0031c9  33 d2                        xor edx, edx
7c0031cb  f7 f5                        div ebp
7c0031cd  40                           inc eax
7c0031ce  83 f8 08                     cmp eax, 0x8
7c0031d1  0f 87 06 fe ff ff            ja 0x7c002fdd
7c0031d7  8b 84 24 20 01 00 00         mov eax, [esp+0x120]
7c0031de  50                           push eax
7c0031df  55                           push ebp
7c0031e0  53                           push ebx
7c0031e1  8b c6                        mov eax, esi
7c0031e3  e8 2b 00 00 00               call 0x7c003213
7c0031e8  83 c4 0c                     add esp, 0xc
7c0031eb  8b 44 24 18                  mov eax, [esp+0x18]
7c0031ef  48                           dec eax
7c0031f0  89 44 24 18                  mov [esp+0x18], eax
7c0031f4  0f 88 d8 fd ff ff            js 0x7c002fd2
7c0031fa  8b 54 84 20                  mov edx, [esp+eax*4+0x20]
7c0031fe  8b 84 84 98 00 00 00         mov eax, [esp+eax*4+0x98]
7c003205  89 54 24 10                  mov [esp+0x10], edx
7c003209  89 44 24 14                  mov [esp+0x14], eax
7c00320d  8b da                        mov ebx, edx
7c00320f  8b f0                        mov esi, eax
7c003211  eb b2                        jmp short 0x7c0031c5
7c003213  8b 4c 24 04                  mov ecx, [esp+0x4]
7c003217  55                           push ebp
7c003218  8b 6c 24 0c                  mov ebp, [esp+0xc]
7c00321c  57                           push edi
7c00321d  8b f8                        mov edi, eax
7c00321f  3b f9                        cmp edi, ecx
7c003221  76 32                        jbe short 0x7c003255
7c003223  53                           push ebx
7c003224  56                           push esi
7c003225  8d 34 29                     lea esi, [ecx+ebp]
7c003228  3b f7                        cmp esi, edi
7c00322a  8b d9                        mov ebx, ecx
7c00322c  77 19                        ja short 0x7c003247
7c00322e  53                           push ebx
7c00322f  56                           push esi
7c003230  ff 54 24 24                  call [esp+0x24]
7c003234  83 c4 08                     add esp, 0x8
7c003237  85 c0                        test eax, eax
7c003239  7e 02                        jle short 0x7c00323d
7c00323b  8b de                        mov ebx, esi
7c00323d  03 f5                        add esi, ebp
7c00323f  3b f7                        cmp esi, edi
7c003241  76 eb                        jbe short 0x7c00322e
7c003243  8b 4c 24 14                  mov ecx, [esp+0x14]
7c003247  3b df                        cmp ebx, edi
7c003249  8b c7                        mov eax, edi
7c00324b  75 0b                        jnz short 0x7c003258
7c00324d  2b fd                        sub edi, ebp
7c00324f  3b f9                        cmp edi, ecx
7c003251  77 d2                        ja short 0x7c003225
7c003253  5e                           pop esi
7c003254  5b                           pop ebx
7c003255  5f                           pop edi
7c003256  5d                           pop ebp
7c003257  c3                           ret
7c003258  85 ed                        test ebp, ebp
7c00325a  74 f1                        jz short 0x7c00324d
7c00325c  8b cb                        mov ecx, ebx
7c00325e  2b cf                        sub ecx, edi
7c003260  8b f5                        mov esi, ebp
7c003262  8d 24 24                     lea esp, [esp]
7c003265  8a 18                        mov bl, [eax]
7c003267  8a 14 01                     mov dl, [ecx+eax]
7c00326a  88 1c 01                     mov [ecx+eax], bl
7c00326d  88 10                        mov [eax], dl
7c00326f  40                           inc eax
7c003270  4e                           dec esi
7c003271  75 f2                        jnz short 0x7c003265
7c003273  8b 4c 24 14                  mov ecx, [esp+0x14]
7c003277  eb d4                        jmp short 0x7c00324d
7c003279  3b de                        cmp ebx, esi
7c00327b  8b c6                        mov eax, esi
7c00327d  0f 84 a9 fd ff ff            jz 0x7c00302c
7c003283  8b cb                        mov ecx, ebx
7c003285  2b ce                        sub ecx, esi
7c003287  8b f5                        mov esi, ebp
7c003289  8a 18                        mov bl, [eax]
7c00328b  8a 14 01                     mov dl, [ecx+eax]
7c00328e  88 1c 01                     mov [ecx+eax], bl
7c003291  88 10                        mov [eax], dl
7c003293  40                           inc eax
7c003294  4e                           dec esi
7c003295  75 f2                        jnz short 0x7c003289
7c003297  8b 5c 24 10                  mov ebx, [esp+0x10]
7c00329b  8b 74 24 14                  mov esi, [esp+0x14]
7c00329f  e9 88 fd ff ff               jmp 0x7c00302c
7c00e657  8b ff                        mov edi, edi
7c00e659  e9 7f 4a ff ff               jmp 0x7c0030dd
7c00e65e  8d 24 24                     lea esp, [esp]
7c00e661  e9 c1 4a ff ff               jmp 0x7c003127
`;

const P0 = 0x7c002f9e;           // the main piece in the image
const ENTRY = 0x7c00317f;        // the qsort export
// The byte-swap loops: head -> form. A: bl=[eax], dl=[ecx+eax], esi counts.
// B: cl=[eax+ebp], dl=[eax], the count in [esp+0x1c] and reloaded into ecx.
const SWAPS = { 0x7c003002: 'A', 0x7c003048: 'A', 0x7c003095: 'B', 0x7c003265: 'A', 0x7c003289: 'A' };

const REGS = ['eax', 'ecx', 'edx', 'ebx', 'esp', 'ebp', 'esi', 'edi'];
const hex = (n, w = 3) => '0x' + (n >>> 0).toString(16).padStart(w, '0');

function parse() {
  const out = [];
  for (const line of LISTING.split('\n')) {
    const m = /^([0-9a-f]{8})  ((?:[0-9a-f]{2} )+)\s+(\S+)\s*(.*)$/.exec(line);
    if (!m) continue;
    const va = parseInt(m[1], 16);
    const bytes = m[2].trim().split(' ').map(b => parseInt(b, 16));
    const ops = m[4] ? m[4].replace(/^short /, '').split(/,\s*/) : [];
    out.push({ va, bytes, mn: m[3], ops, next: va + bytes.length, off: va - P0 });
  }
  return out;
}

function fnv(bytes) {
  let h = 0x811c9dc5;
  for (const b of bytes) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}

const isReg = s => REGS.includes(s);
const R = r => `(local.get $${r})`;
const I = n => `(i32.const ${hex(n >>> 0, 1)})`;
const off = va => va - P0;
const at = va => `(i32.add (local.get $P) ${I(off(va))})`;

// [esp+d] or [esp+r*4+d]: the guest address, and whether it needs the window
// test (an index the guest supplies).
function memAddr(s) {
  const m = /^\[esp(?:\+(e[a-z]{2})\*4)?(?:\+(0x[0-9a-f]+))?\]$/.exec(s);
  if (!m) throw new Error('memory operand ' + s);
  const d = m[2] ? parseInt(m[2], 16) : 0;
  let e = `(i32.add ${R('esp')} ${I(d)})`;
  if (m[1]) e = `(i32.add ${e} (i32.shl ${R(m[1])} (i32.const 2)))`;
  return { e, indexed: !!m[1] };
}
function leaAddr(s) {
  const m = /^\[(e[a-z]{2})(?:([+-])(e[a-z]{2}|0x[0-9a-f]+))?\]$/.exec(s);
  if (!m) throw new Error('lea operand ' + s);
  if (!m[2]) return R(m[1]);
  const b = isReg(m[3]) ? R(m[3]) : I(parseInt(m[3], 16));
  return `(i32.${m[2] === '+' ? 'add' : 'sub'} ${R(m[1])} ${b})`;
}

function gen() {
  const ins = parse();
  const byVa = new Map(ins.map(x => [x.va, x]));
  const main = ins.filter(x => x.va < 0x7c00e000), stubs = ins.filter(x => x.va >= 0x7c00e000);
  const mainBytes = main.flatMap(x => x.bytes), stubBytes = stubs.flatMap(x => x.bytes);
  // contiguity: the hash covers [P, P+len) and [stub, stub+len) byte for byte
  for (const piece of [main, stubs])
    for (let i = 1; i < piece.length; i++)
      if (piece[i].va !== piece[i - 1].next) throw new Error('gap at ' + piece[i].va.toString(16));

  // states: jump targets, the entry, call targets and return sites
  const swapBody = new Set();
  for (const h of Object.keys(SWAPS).map(Number)) {
    let x = byVa.get(h);
    while (!(x.mn === 'jnz' && parseInt(x.ops[0], 16) === h)) { swapBody.add(x.va); x = byVa.get(x.next); }
    swapBody.add(x.va);
  }
  const states = new Set([ENTRY]);
  const entries = new Set([ENTRY]);
  for (const x of ins) {
    if (swapBody.has(x.va)) continue;
    if (/^j/.test(x.mn) || (x.mn === 'call' && /^0x/.test(x.ops[0]))) states.add(parseInt(x.ops[0], 16));
    if (x.mn === 'call') { states.add(x.next); entries.add(x.next); }
  }
  for (const s of states) if (swapBody.has(s)) throw new Error('state inside a swap loop ' + s.toString(16));
  const order = [...states].sort((a, b) => a - b);
  const idx = new Map(order.map((va, i) => [va, i]));

  const L = [];
  const emit = s => L.push('      ' + s);
  // Transfers. xe = where to leave, xc = 1 when the exit is not a transfer
  // of its own (the bail re-adds the block $branch_end charges).
  const toInt = va => `(if (i32.le_s (local.get $bud) (i32.const 0)) (then (local.set $xe ${at(va)}) (local.set $xc (i32.const 0)) (br $X))) ` +
    `(local.set $bud (i32.sub (local.get $bud) (i32.const 1))) (local.set $st (i32.const ${idx.get(va)})) (br $L)`;
  const fallCharge = va => `(if (i32.le_s (local.get $bud) (i32.const 0)) (then (local.set $xe ${at(va)}) (local.set $xc (i32.const 0)) (br $X))) ` +
    `(local.set $bud (i32.sub (local.get $bud) (i32.const 1)))`;
  const bail = va => `(local.set $xe ${at(va)}) (local.set $xc (i32.const 1)) (br $X)`;
  const leaveTo = e => `(local.set $xe ${e}) (local.set $xc (i32.const 0)) (br $X)`;

  let trk = null;   // the last flag write in straight-line code: 'sub' | 'logic' | 'add' | 'inc' | 'dec'
  const setFlags = (kind, a, b, rExpr) => {
    emit(`(local.set $fa ${a}) (local.set $fb ${b}) (local.set $fr ${rExpr})`);
    const call = { add: '(call $set_flags_add (local.get $fa) (local.get $fb) (local.get $fr))',
                   sub: '(call $set_flags_sub (local.get $fa) (local.get $fb) (local.get $fr))',
                   logic: '(call $set_flags_logic (local.get $fr))',
                   inc: '(call $set_flags_inc (local.get $fa) (local.get $fr))',
                   dec: '(call $set_flags_dec (local.get $fa) (local.get $fr))' }[kind];
    emit(call);
    trk = kind;
  };
  const CC = { jo: 0, jno: 1, jb: 2, jnb: 3, jz: 4, jnz: 5, jbe: 6, ja: 7, js: 8, jns: 9, jl: 12, jge: 13, jle: 14, jg: 15 };
  const cond = mn => {
    const fa = '(local.get $fa)', fb = '(local.get $fb)', fr = '(local.get $fr)';
    const zs = { jz: `(i32.eqz ${fr})`, jnz: `(i32.ne ${fr} (i32.const 0))`,
                 js: `(i32.lt_s ${fr} (i32.const 0))`, jns: `(i32.ge_s ${fr} (i32.const 0))` };
    if (trk === 'sub') {
      const t = { jb: `(i32.lt_u ${fa} ${fb})`, jnb: `(i32.ge_u ${fa} ${fb})`, jbe: `(i32.le_u ${fa} ${fb})`,
                  ja: `(i32.gt_u ${fa} ${fb})`, jl: `(i32.lt_s ${fa} ${fb})`, jge: `(i32.ge_s ${fa} ${fb})`,
                  jle: `(i32.le_s ${fa} ${fb})`, jg: `(i32.gt_s ${fa} ${fb})`, ...zs }[mn];
      if (t) return t;
    }
    if (trk === 'logic') {
      const t = { jle: `(i32.le_s ${fr} (i32.const 0))`, jg: `(i32.gt_s ${fr} (i32.const 0))`,
                  jl: `(i32.lt_s ${fr} (i32.const 0))`, jge: `(i32.ge_s ${fr} (i32.const 0))`,
                  jb: '(i32.const 0)', jnb: '(i32.const 1)', ...zs }[mn];
      if (t) return t;
    }
    if ((trk === 'add' || trk === 'inc' || trk === 'dec') && zs[mn]) return zs[mn];
    return `(call $eval_cc (i32.const ${CC[mn]}))`;
  };

  const stackLoad = (s, va) => {
    const { e, indexed } = memAddr(s);
    if (!indexed) return `(i32.load (i32.add ${e} (local.get $sd)))`;
    emit(`(local.set $a ${e})`);
    emit(`(if (i32.gt_u (i32.sub (local.get $a) (local.get $wlo)) (i32.const ${hex(0x2a0 - 4)})) (then ${bail(va)}))`);
    return '(i32.load (i32.add (local.get $a) (local.get $sd)))';
  };
  const stackStore = (s, v, va) => {
    const { e, indexed } = memAddr(s);
    if (!indexed) { emit(`(i32.store (i32.add ${e} (local.get $sd)) ${v})`); return; }
    emit(`(local.set $a ${e})`);
    emit(`(if (i32.gt_u (i32.sub (local.get $a) (local.get $wlo)) (i32.const ${hex(0x2a0 - 4)})) (then ${bail(va)}))`);
    emit(`(i32.store (i32.add (local.get $a) (local.get $sd)) ${v})`);
  };
  const push = v => { emit(`(local.set $esp (i32.sub ${R('esp')} (i32.const 4)))`); emit(`(i32.store (i32.add ${R('esp')} (local.get $sd)) ${v})`); };
  const val = s => isReg(s) ? R(s) : I(parseInt(s, 16));

  const blocks = [];   // per state: its code lines
  let cur = null;
  let prevVa = null;
  let prevMn = null;
  const pageOf = va => va >>> 12;
  // A cut: straight-line code running into an address threaded code has a
  // block at (every state but a return site is a branch target; a swap head
  // is its back-edge's). The decoder ends the block before it ($fuse_stop),
  // which costs a block off the branch clock -- as 07e $uc_block_ends charges
  // it. A JMP/RET/CALL does not fall; a Jcc's fall is charged as its own.
  const fallsIn = () => prevMn !== null && !['jmp', 'ret', 'call'].includes(prevMn) && CC[prevMn] === undefined;
  const cutCharge = va => `(if (i32.eqz (global.get $branch_clock)) (then ${fallCharge(va)}))`;
  for (let i = 0; i < ins.length; i++) {
    const x = ins[i];
    if (swapBody.has(x.va) && !SWAPS[x.va]) continue;
    if (states.has(x.va)) {
      if (cur && fallsIn()) cur.push('      ;; cut: falls into a block start', '      ' + cutCharge(x.va));
      cur = [];
      blocks.push({ va: x.va, lines: cur });
      L.length = 0; trk = null;
    }
    const before = L.length;
    if (!states.has(x.va) && prevVa !== null && pageOf(x.va) !== pageOf(prevVa)) {
      // a page seam the threaded decoder ends a block at ($th_block_end):
      // net zero under --branch-clock, one block otherwise
      emit(`;; page seam`);
      emit(`(if (i32.eqz (global.get $branch_clock)) (then ${fallCharge(x.va)}))`);
    }
    if (SWAPS[x.va] && !states.has(x.va) && fallsIn()) { emit(';; cut: falls into the swap head'); emit(cutCharge(x.va)); }
    prevVa = x.va;
    prevMn = x.mn;
    emit(`;; ${x.va.toString(16)}  ${[x.mn, x.ops.join(', ')].join(' ').trim()}`);
    const [d, s] = x.ops;
    if (SWAPS[x.va]) {
      // the whole loop; x.va is its head, ft the instruction after its jnz
      let j = x; while (!(j.mn === 'jnz' && parseInt(j.ops[0], 16) === x.va)) j = byVa.get(j.next);
      const ft = j.next;
      const form = SWAPS[x.va];
      emit(`;; native byte swap (form ${form}) through ${j.va.toString(16)}`);
      emit(`(local.set $m (select (local.get $bud) (i32.const 0) (i32.gt_s (local.get $bud) (i32.const 0))))`);
      if (form === 'A') {
        emit(`(local.set $n ${R('esi')})`);
        emit(`(local.set $k (select (local.get $n) (i32.add (local.get $m) (i32.const 1)) (i32.le_u (local.get $n) (local.get $m))))`);
        emit(`(if (i32.or (i32.eqz (local.get $n)) (i32.eqz (call $qs_swap ${R('eax')} ${R('ecx')} (local.get $k)))) (then ${bail(x.va)}))`);
        emit(`(local.set $eax (i32.add ${R('eax')} (local.get $k)))`);
        emit(`(local.set $esi (i32.sub (local.get $n) (local.get $k)))`);
        emit(`(local.set $ebx (i32.or (i32.and ${R('ebx')} (i32.const -256)) (global.get $uop_qs_ba)))`);
        emit(`(local.set $edx (i32.or (i32.and ${R('edx')} (i32.const -256)) (global.get $uop_qs_bd)))`);
      } else {
        emit(`(local.set $n (i32.load (i32.add (i32.add ${R('esp')} (i32.const 0x1c)) (local.get $sd))))`);
        emit(`(local.set $k (select (local.get $n) (i32.add (local.get $m) (i32.const 1)) (i32.le_u (local.get $n) (local.get $m))))`);
        emit(`(if (i32.or (i32.eqz (local.get $n)) (i32.eqz (call $qs_swap ${R('eax')} ${R('ebp')} (local.get $k)))) (then ${bail(x.va)}))`);
        emit(`(local.set $eax (i32.add ${R('eax')} (local.get $k)))`);
        emit(`(local.set $ecx (i32.sub (local.get $n) (local.get $k)))`);
        emit(`(i32.store (i32.add (i32.add ${R('esp')} (i32.const 0x1c)) (local.get $sd)) ${R('ecx')})`);
        emit(`(local.set $edx (i32.or (i32.and ${R('edx')} (i32.const -256)) (global.get $uop_qs_ba)))`);
      }
      // the last iteration's inc then dec; INC/DEC keep the CF from before the loop
      emit(`(call $set_flags_dec (i32.add (i32.sub (local.get $n) (local.get $k)) (i32.const 1)) (i32.sub (local.get $n) (local.get $k)))`);
      trk = null;
      emit(`(global.set $uop_qs_swaps (i32.add (global.get $uop_qs_swaps) (i32.const 1)))`);
      emit(`(if (i32.gt_u (local.get $n) (local.get $m))`);
      emit(`  (then (local.set $bud (i32.sub (local.get $bud) (local.get $m)))`);
      emit(`        ${leaveTo(`(select ${at(x.va)} ${at(ft)} (i32.lt_u (local.get $k) (local.get $n)))`)}))`);
      emit(`(local.set $bud (i32.sub (local.get $bud) (local.get $n)))`);
      i = ins.indexOf(byVa.get(ft)) - 1;
      prevVa = j.va;
      prevMn = j.mn;
      cur.push(...L.splice(before));
      continue;
    }
    switch (x.mn) {
      case 'mov':
        if (isReg(d) && isReg(s)) { if (d !== s) emit(`(local.set $${d} ${R(s)})`); }
        else if (isReg(d)) emit(`(local.set $${d} ${stackLoad(s, x.va)})`);
        else stackStore(d, val(s), x.va);
        break;
      case 'lea': if (leaAddr(s) !== R(d)) emit(`(local.set $${d} ${leaAddr(s)})`); break;
      case 'nop': break;
      case 'push': push(R(d)); break;
      case 'pop':
        emit(`(local.set $${d} (i32.load (i32.add ${R('esp')} (local.get $sd))))`);
        emit(`(local.set $esp (i32.add ${R('esp')} (i32.const 4)))`);
        break;
      case 'add': case 'sub': case 'cmp': {
        const k = x.mn === 'add' ? 'add' : 'sub';
        setFlags(k, R(d), val(s), `(i32.${k} (local.get $fa) (local.get $fb))`);
        if (x.mn !== 'cmp') emit(`(local.set $${d} (local.get $fr))`);
        break;
      }
      case 'test': setFlags('logic', R(d), R(s), `(i32.and (local.get $fa) (local.get $fb))`); break;
      case 'xor': setFlags('logic', R(d), R(s), `(i32.xor (local.get $fa) (local.get $fb))`); emit(`(local.set $${d} (local.get $fr))`); break;
      case 'inc': case 'dec':
        setFlags(x.mn, R(d), '(i32.const 1)', `(i32.${x.mn === 'inc' ? 'add' : 'sub'} (local.get $fa) (i32.const 1))`);
        emit(`(local.set $${d} (local.get $fr))`);
        break;
      case 'imul': emit(`(local.set $${d} (call $qs_imul ${R(d)} ${R(s)}))`); trk = null; break;
      case 'shr':
        if (s !== '1') throw new Error('shr count');
        emit(`(local.set $${d} (call $qs_shr1 ${R(d)}))`); trk = null; break;
      case 'div':
        emit(`(if (i32.eqz ${R(d)}) (then ${bail(x.va)}))`);
        emit(`(local.set $q (i64.or (i64.extend_i32_u ${R('eax')}) (i64.shl (i64.extend_i32_u ${R('edx')}) (i64.const 32))))`);
        emit(`(if (i64.gt_u (i64.div_u (local.get $q) (i64.extend_i32_u ${R(d)})) (i64.const 0xFFFFFFFF)) (then ${bail(x.va)}))`);
        emit(`(local.set $eax (i32.wrap_i64 (i64.div_u (local.get $q) (i64.extend_i32_u ${R(d)}))))`);
        emit(`(local.set $edx (i32.wrap_i64 (i64.rem_u (local.get $q) (i64.extend_i32_u ${R(d)}))))`);
        break;
      case 'jmp': emit(toInt(parseInt(d, 16))); break;
      case 'ret':
        emit(`(local.set $t (i32.load (i32.add ${R('esp')} (local.get $sd))))`);
        emit(`(local.set $esp (i32.add ${R('esp')} (i32.const 4)))`);
        // back into the driver only at shortsort's return site; else out
        emit(`(if (i32.eq (local.get $t) ${at(0x7c0031e8)}) (then ${toInt(0x7c0031e8)}))`);
        emit(leaveTo('(local.get $t)'));
        break;
      case 'call':
        if (/^0x/.test(d)) { push(at(x.next)); emit(toInt(parseInt(d, 16))); break; }
        {
          const { e } = memAddr(d);
          emit(`(local.set $t (i32.load (i32.add ${e} (local.get $sd))))`);
          push(at(x.next));
          emit(`(if (i32.le_s (local.get $bud) (i32.const 0)) (then ${leaveTo('(local.get $t)')}))`);
          emit(`(local.set $k (call $qs_cmp_prog (local.get $t)))`);
          emit(`(if (i32.eqz (local.get $k)) (then ${leaveTo('(local.get $t)')}))`);
          emit(`(qs-flush)`);
          emit(`(local.set $bud (i32.sub (local.get $bud) (i32.const 1)))`);
          emit(`(global.set $eip (local.get $t))`);
          emit(`(global.set $block_budget (local.get $bud))`);
          emit(`(local.set $r (call $uop_run (local.get $k) (local.get $bud)))`);
          emit(`(local.set $k (call $qs_cmp_after (local.get $t) (local.get $r) ${at(x.next)} (i32.add ${R('esp')} (i32.const 4)) (local.get $gen)))`);
          emit(`(if (i32.eq (local.get $k) (i32.const 1)) (then (return)))`);
          emit(`(if (i32.eq (local.get $k) (i32.const 2)) (then (return_call $branch_end)))`);
          emit(`(qs-load)`);
          // 3: the driver ran the comparator's RET (one block)
          emit(`(local.set $bud (i32.sub (local.get $r) (i32.eq (local.get $k) (i32.const 3))))`);
          trk = null;
        }
        break;
      default:
        if (CC[x.mn] !== undefined) {
          emit(`(if ${cond(x.mn)} (then ${toInt(parseInt(d, 16))}))`);
          emit(fallCharge(x.next));
          break;
        }
        throw new Error('no template for ' + x.mn + ' at ' + x.va.toString(16));
    }
    cur.push(...L.splice(before));
  }

  const n = order.length;
  const o = [];
  o.push(';; GENERATED by tools/gen-qsort-fold.js from its msvcr70 qsort listing. Do not edit;');
  o.push(';; edit the generator and run it. docs/uop-tier-design.md §54.');
  o.push(`;; main piece [P, P+${hex(mainBytes.length)}) FNV-1a ${hex(fnv(mainBytes), 8)}, stubs [P+${hex(off(stubs[0].va))}, +${hex(stubBytes.length)}) FNV-1a ${hex(fnv(stubBytes), 8)}`);
  o.push('');
  o.push('  (defmacro (qs-flush)');
  o.push('    ' + REGS.map((r, i) => `(i32.store offset=${i * 4} (global.get $reg_base) (local.get $${r}))`).join('\n    ') + ')');
  o.push('  (defmacro (qs-load)');
  o.push('    ' + REGS.map((r, i) => `(local.set $${r} (i32.load offset=${i * 4} (global.get $reg_base)))`).join('\n    ') + ')');
  o.push('');
  o.push('  ;; The states 396 is emitted at (the entry and each return site): state');
  o.push('  ;; index, or -1. A block starting at P+off runs the driver from there.');
  o.push('  (func $qs_entry_state (param $off i32) (result i32)');
  for (const va of [...entries].sort((a, b) => a - b))
    o.push(`    (if (i32.eq (local.get $off) ${I(off(va))}) (then (return (i32.const ${idx.get(va)}))))`);
  o.push('    (i32.const -1))');
  o.push('');
  o.push(`  ;; 396: the msvcr70 qsort driver. op = state (${n} of them), next word P.`);
  o.push('  (func $th_qsort (param $op i32)');
  o.push('    (local $nx_fn i32) (local $nx_op i32)');
  o.push('    ' + REGS.map(r => `(local $${r} i32)`).join(' '));
  o.push('    (local $P i32) (local $sd i32) (local $wlo i32) (local $bud i32) (local $st i32) (local $gen i32)');
  o.push('    (local $xe i32) (local $xc i32) (local $t i32) (local $k i32) (local $m i32) (local $n i32)');
  o.push('    (local $a i32) (local $r i32) (local $fa i32) (local $fb i32) (local $fr i32) (local $q i64)');
  o.push('    (local.set $P (read-thread-word))');
  o.push('    ;; declined: the threaded block after this op runs as if it were not here');
  o.push('    (local.set $esp (i32.load offset=16 (global.get $reg_base)))');
  o.push(`    (local.set $wlo (i32.sub (local.get $esp) (i32.const ${hex(0x140)})))`);
  o.push('    (local.set $sd (call $qs_enter (local.get $wlo) (local.get $op)))');
  o.push('    (if (i32.eqz (local.get $sd)) (then (dispatch-next)))');
  o.push('    (local.set $sd (i32.sub (local.get $sd) (local.get $wlo)))');
  o.push('    (qs-load)');
  o.push('    (local.set $bud (global.get $block_budget))');
  o.push('    (local.set $gen (global.get $uop_qs_gen))');
  o.push('    (local.set $st (local.get $op))');
  o.push('    (block $X');
  o.push('    (loop $L');
  o.push('      ' + order.slice().reverse().map(va => `(block $s_${off(va).toString(16)}`).join(' '));
  o.push('      (br_table ' + order.map(va => `$s_${off(va).toString(16)}`).join(' ') + ' $X (local.get $st))');
  for (const b of blocks) {
    o.push(`      ) ;; ---- state ${idx.get(b.va)}: P+${hex(off(b.va))} (${b.va.toString(16)})${entries.has(b.va) ? ' entry' : ''}`);
    o.push(...b.lines);
  }
  o.push('      (unreachable)))');
  o.push('    ;; leave at $xe: a transfer ($xc 0: $branch_end stops on a spent budget or');
  o.push('    ;; charges the block) or a bail inside a block ($xc 1, charged back)');
  o.push('    (qs-flush)');
  o.push('    (global.set $eip (local.get $xe))');
  o.push('    (global.set $block_budget (i32.add (local.get $bud) (local.get $xc)))');
  o.push('    (call $qs_leave (local.get $xc))');
  o.push('    (return_call $branch_end))');
  if (blocks.length !== n) throw new Error(`blocks ${blocks.length} != states ${n}`);
  blocks.forEach((b, i) => { if (b.va !== order[i]) throw new Error('state order'); });
  return { text: o.join('\n') + '\n', mainLen: mainBytes.length, stubOff: off(stubs[0].va), stubLen: stubBytes.length,
           fnvMain: fnv(mainBytes), fnvStub: fnv(stubBytes), states: n, entries: entries.size };
}

const g = gen();
const out = path.join(__dirname, '..', 'src', '10-helpers-qsort-fold-gen.wat');
if (process.argv.includes('--check')) {
  const have = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : '';
  if (have !== g.text) { console.error(`${out} is stale: node tools/gen-qsort-fold.js`); process.exit(1); }
} else {
  fs.writeFileSync(out, g.text);
}
console.log(`states ${g.states} (entries ${g.entries}); main ${hex(g.mainLen)} bytes fnv ${hex(g.fnvMain, 8)}; ` +
  `stubs P+${hex(g.stubOff)} ${hex(g.stubLen)} bytes fnv ${hex(g.fnvStub, 8)}`);
