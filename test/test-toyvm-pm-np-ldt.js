'use strict';

// A DPMI loader's demand load: an LDT data segment created not-present, loaded
// into a segment register, made present by the #NP handler, and the load
// restarted.
//
// Borland's RTM (DPMI16BI, the host Tyrian 2000 runs on) creates every NE
// segment not present and fills it from its #NP handler on first touch. Three
// things had to be right for that, and this program needs all three:
//
//   1. an LDT selector is bounded by the LDT's limit, not the GDT's -- the
//      selector here (44h) is past the GDT limit (1Fh), which used to read it
//      as the real-mode paragraph 44h;
//   2. MOV Sreg through a not-present descriptor raises #NP(selector) at the
//      MOV, before the register changes, and the MOV restarts after the
//      handler's IRET;
//   3. #NP pushes an error code, a frame the module does not build itself; it
//      is posted to the host's checked delivery (paging-exec.js deliver via
//      $pm_req) and the handler sees the selector as its error code.
//
// The handler counts itself, records the error code, sets the present bit and
// returns; the program then writes 'A' through FS (base B8000h, so the cell
// only lands if the descriptor's base was used) and the handler count and the
// error code's low byte as text: "A1D" ('1' run once, 'D' = 44h).
//
// Fixed linear layout: GDT 80000h, LDT 80020h, IDT 80080h, protected-mode code
// 80100h, handler 80200h.

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const RUN = path.join(__dirname, '..', 'tools', 'toyvm', 'run-dos.js');

const BLOB_SEG = 0x8000, BLOB_LIN = BLOB_SEG << 4;
const GDT = BLOB_LIN, LDT = BLOB_LIN + 0x20, IDT = BLOB_LIN + 0x80;
const PM = BLOB_LIN + 0x100, HANDLER = BLOB_LIN + 0x200;
const STACK = 0x7F000, COUNTER = 0x7F800, ERRCODE = 0x7F804;
const SEL_CODE = 0x08, SEL_DATA = 0x10, SEL_LDT = 0x18;
const LDT_INDEX = 8, SEL_LAZY = (LDT_INDEX << 3) | 4;   // 44h: TI=1, RPL 0

const lo = (v) => v & 0xFF;
const hi = (v) => (v >> 8) & 0xFF;
const d32 = (v) => [v & 0xFF, (v >> 8) & 0xFF, (v >> 16) & 0xFF, (v >>> 24) & 0xFF];
function desc(base, limit, access, gran) {
  return [lo(limit), hi(limit), lo(base), hi(base), (base >> 16) & 0xFF, access,
    gran | ((limit >> 16) & 0x0F), (base >>> 24) & 0xFF];
}
function gate(sel, off) {
  return [lo(off), hi(off), lo(sel), hi(sel), 0x00, 0x8E, (off >> 16) & 0xFF, (off >>> 24) & 0xFF];
}

function build() {
  const blob = new Array(0x300).fill(0);
  const put = (at, bytes) => { for (let i = 0; i < bytes.length; i++) blob[at + i] = bytes[i]; };

  put(0x08, desc(0, 0xFFFFF, 0x9A, 0x80));          // 16-bit code, 4GB
  put(0x10, desc(0, 0xFFFFF, 0x92, 0xC0));          // 32-bit data, 4GB
  put(0x18, desc(LDT, 0x47, 0x82, 0x00));           // the LDT, nine entries
  // LDT entry 8: data at B8000h, present bit CLEAR.
  put(0x20 + LDT_INDEX * 8, desc(0xB8000, 0xFFFF, 0x12, 0x00));
  for (let v = 0; v < 16; v++) put(0x80 + v * 8, gate(SEL_CODE, HANDLER));

  // Protected-mode code, 16-bit segment at EIP 801xxh: every near branch is o32.
  const c = [];
  const w = (...x) => c.push(...x);
  w(0xB8, lo(SEL_DATA), hi(SEL_DATA));               // mov ax, 10h
  w(0x8E, 0xD8, 0x8E, 0xC0, 0x8E, 0xD0);             // mov ds/es/ss, ax
  w(0x66, 0xBC, ...d32(STACK));                      // mov esp, STACK
  w(0xB8, lo(SEL_LDT), hi(SEL_LDT));                 // mov ax, 18h
  w(0x0F, 0x00, 0xD0);                               // lldt ax
  w(0x66, 0xBF, ...d32(COUNTER));                    // mov edi, COUNTER
  w(0x67, 0xC6, 0x07, 0x00);                         // mov byte [edi], 0
  w(0xB8, lo(SEL_LAZY), hi(SEL_LAZY));               // mov ax, 44h
  w(0x8E, 0xE0);                                     // mov fs, ax   <- #NP, then restart
  w(0xB8, 0x41, 0x07);                               // mov ax, 0741h ('A')
  w(0x64, 0xA3, 0x00, 0x00);                         // mov fs:[0], ax
  w(0x67, 0x8A, 0x07);                               // mov al, [edi]   (handler count)
  w(0x04, 0x30, 0xB4, 0x07);                         // add al, '0' / mov ah, 07h
  w(0x64, 0xA3, 0x02, 0x00);                         // mov fs:[2], ax
  w(0x66, 0xBF, ...d32(ERRCODE));                    // mov edi, ERRCODE
  w(0x67, 0x8A, 0x07);                               // mov al, [edi]   (error code low)
  w(0x24, 0x0F, 0x04, 0x40, 0xB4, 0x07);             // and al,0Fh / add al,40h ('D' for 4) / mov ah,07h
  w(0x64, 0xA3, 0x04, 0x00);                         // mov fs:[4], ax
  w(0x66, 0xEB, 0xFD);                               // o32 jmp $
  assert.ok(c.length <= 0x100);
  put(0x100, c);

  // #NP handler (any vector lands here; only #NP is expected).
  const h = [];
  const hw = (...x) => h.push(...x);
  hw(0x66, 0x50, 0x66, 0x57);                        // push eax / push edi
  hw(0x66, 0xBF, ...d32(COUNTER));                   // mov edi, COUNTER
  hw(0x67, 0xFE, 0x07);                              // inc byte [edi]
  hw(0x66, 0x67, 0x8B, 0x44, 0x24, 0x08);            // mov eax, [esp+8]  (the error code)
  hw(0x66, 0xBF, ...d32(ERRCODE));                   // mov edi, ERRCODE
  hw(0x67, 0x88, 0x07);                              // mov [edi], al
  hw(0x66, 0xBF, ...d32(LDT + LDT_INDEX * 8 + 5));   // mov edi, &LDT[8].access
  hw(0x67, 0x80, 0x0F, 0x80);                        // or byte [edi], 80h  (present)
  hw(0x66, 0x5F, 0x66, 0x58);                        // pop edi / pop eax
  hw(0x66, 0x83, 0xC4, 0x04);                        // add esp, 4  (drop the error code)
  hw(0x66, 0xCF);                                    // iretd
  put(0x200, h);

  // Real-mode bootstrap: copy the blob to 8000:0, load GDTR/IDTR, set PE, far jump.
  const b = [];
  const rw = (...x) => b.push(...x);
  rw(0xFA, 0x8C, 0xC8, 0x8E, 0xD8);                  // cli / mov ax,cs / mov ds,ax
  const siAt = b.length + 1;
  rw(0xBE, 0x00, 0x00);                              // mov si, <blob>
  rw(0xB8, lo(BLOB_SEG), hi(BLOB_SEG), 0x8E, 0xC0);  // mov ax,8000h / mov es,ax
  rw(0x31, 0xFF);                                    // xor di, di
  rw(0xB9, lo(blob.length), hi(blob.length));        // mov cx, len
  rw(0xF3, 0xA4);                                    // rep movsb
  const lgdtAt = b.length + 3;
  rw(0x0F, 0x01, 0x16, 0x00, 0x00);                  // lgdt [gdtr]
  const lidtAt = b.length + 3;
  rw(0x0F, 0x01, 0x1E, 0x00, 0x00);                  // lidt [idtr]
  rw(0x0F, 0x20, 0xC0, 0x0C, 0x01, 0x0F, 0x22, 0xC0); // mov eax,cr0 / or al,1 / mov cr0,eax
  rw(0x66, 0xEA, ...d32(PM), lo(SEL_CODE), hi(SEL_CODE));
  const gdtrOff = 0x100 + b.length;
  rw(0x1F, 0x00, ...d32(GDT));                       // GDT limit 1Fh: 44h is past it
  const idtrOff = 0x100 + b.length;
  rw(0x7F, 0x00, ...d32(IDT));
  const blobOff = 0x100 + b.length;
  rw(...blob);
  const put16 = (i, v) => { b[i] = v & 0xFF; b[i + 1] = (v >> 8) & 0xFF; };
  put16(siAt, blobOff); put16(lgdtAt, gdtrOff); put16(lidtAt, idtrOff);
  return Buffer.from(b);
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toyvm-pmnp-'));
try {
  const exe = path.join(dir, 'PMNP.COM');
  fs.writeFileSync(exe, build());
  const out = execFileSync(process.execPath, [RUN, exe, '--dispatches=2m', '--report', '--text'],
    { encoding: 'utf8', timeout: 180000 });
  assert.match(out, /^A1D/m, `expected "A1D" on the first text row (FS base B8000h used, `
    + `#NP handler ran once, error code 44h):\n${out}`);
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log('PASS test-toyvm-pm-np-ldt: LDT selector past the GDT limit, #NP(44h) on MOV FS, restart after IRETD');
