'use strict';

// Protected-mode segment-register loads check the descriptor's type and
// privilege and raise #GP(selector) before anything changes (Intel 80386 PRM,
// MOV/POP Sreg):
//
//   SS          a writable data segment, RPL = DPL = CPL
//   DS/ES/FS/GS data or readable code; for data and nonconforming code,
//               RPL <= DPL and CPL <= DPL
//
// The toy VM used to check only the present bit, so a load of the wrong kind
// simply succeeded. Doug Huffman's DOS extender (Beneath a Steel Sky) relies
// on the fault: every vector nobody hooked points into a row of
// `push cs / pop ss` pairs, and its #GP handler maps the faulting EIP back to
// the interrupt number to reflect. Without the fault a chained IRQ 0 slid
// down the whole row with SS = a code selector, into zeros, and the extender
// stopped with "Fatal System Error".
//
// Ring 0, nonpaged, 16-bit code at linear 80100h, IDT gates to one handler
// that counts the faults, records each error code and skips the faulting
// instruction by a length the program stores first. Cases:
//
//   push cs / pop ss       #GP(08h)  code segment into SS; SP must not move,
//                                    so the next `pop ax` reads back CS (8)
//   mov ds, 18h            #GP(18h)  execute-only code
//   mov ss, 13h            #GP(10h)  data, but RPL 3 != CPL 0
//   mov es, 20h            no fault  readable code is a legal data load
//   mov fs, 2Bh            #GP(28h)  RPL 3 > DPL 0
//
// Printed: fault count, each error code as '@' + (code >> 3), the popped CS
// as a digit: "4ACBE8".

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const RUN = path.join(__dirname, '..', 'tools', 'toyvm', 'run-dos.js');

const BLOB_SEG = 0x8000, BLOB_LIN = BLOB_SEG << 4;
const GDT = BLOB_LIN, IDT = BLOB_LIN + 0x80;
const PM = BLOB_LIN + 0x100, HANDLER = BLOB_LIN + 0x200;
const STACK = 0x7F000, COUNTER = 0x7F800, ERRS = COUNTER + 4, SKIP = COUNTER + 0x0C, POPPED = COUNTER + 0x10;
const SEL_CODE = 0x08, SEL_DATA = 0x10;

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

  put(0x08, desc(0, 0xFFFFF, 0x9A, 0x80));          // 16-bit code, readable
  put(0x10, desc(0, 0xFFFFF, 0x92, 0xC0));          // 32-bit data, DPL 0
  put(0x18, desc(0, 0xFFFFF, 0x98, 0x80));          // execute-only code
  put(0x20, desc(0, 0xFFFFF, 0x9A, 0x80));          // readable code
  put(0x28, desc(0, 0xFFFFF, 0x92, 0xC0));          // data, DPL 0
  for (let v = 0; v < 16; v++) put(0x80 + v * 8, gate(SEL_CODE, HANDLER));

  const c = [];
  const w = (...x) => c.push(...x);
  const skip = (n) => w(0x67, 0xC6, 0x07, n);       // mov byte [edi], n  (edi = SKIP)
  w(0xB8, lo(SEL_DATA), hi(SEL_DATA));               // mov ax, 10h
  w(0x8E, 0xD8, 0x8E, 0xC0, 0x8E, 0xD0);             // mov ds/es/ss, ax
  w(0x66, 0xBC, ...d32(STACK));                      // mov esp, STACK
  w(0x66, 0xBF, ...d32(COUNTER));                    // mov edi, COUNTER
  w(0x67, 0xC6, 0x07, 0x00);                         // mov byte [edi], 0
  w(0x66, 0xBF, ...d32(SKIP));                       // mov edi, SKIP
  skip(1);
  w(0x0E, 0x17);                                     // push cs / pop ss   <- #GP(08h)
  w(0x58);                                           // pop ax  (CS, if SP did not move)
  w(0x66, 0xBB, ...d32(POPPED), 0x67, 0x88, 0x03);   // mov ebx, POPPED / mov [ebx], al
  skip(2);
  w(0xB8, 0x18, 0x00, 0x8E, 0xD8);                   // mov ax, 18h / mov ds, ax   <- #GP(18h)
  w(0xB8, 0x13, 0x00, 0x8E, 0xD0);                   // mov ax, 13h / mov ss, ax   <- #GP(10h)
  w(0xB8, 0x20, 0x00, 0x8E, 0xC0);                   // mov ax, 20h / mov es, ax   (legal)
  w(0xB8, 0x2B, 0x00, 0x8E, 0xE0);                   // mov ax, 2Bh / mov fs, ax   <- #GP(28h)
  // DS and SS are still 10h: write the result through them.
  w(0x66, 0xBB, ...d32(0xB8000));                    // mov ebx, B8000h
  w(0x66, 0xBE, ...d32(COUNTER));                    // mov esi, COUNTER
  w(0xB4, 0x07);                                     // mov ah, 07h
  w(0x67, 0x8A, 0x06, 0x04, 0x30);                   // mov al, [esi] / add al, '0'
  w(0x67, 0x89, 0x03);                               // mov [ebx], ax
  for (let k = 0; k < 4; k++) {
    w(0x67, 0x8A, 0x46, 4 + k);                      // mov al, [esi+4+k]
    w(0xC0, 0xE8, 0x03, 0x04, 0x40);                 // shr al, 3 / add al, '@'
    w(0x67, 0x89, 0x43, 2 + 2 * k);                  // mov [ebx+2+2k], ax
  }
  w(0x67, 0x8A, 0x46, 0x10, 0x04, 0x30);             // mov al, [esi+10h] / add al, '0'
  w(0x67, 0x89, 0x43, 0x0A);                         // mov [ebx+0Ah], ax
  w(0x66, 0xEB, 0xFE);                               // o32 jmp $
  assert.ok(c.length <= 0x100);
  put(0x100, c);

  // Fault handler: 32-bit interrupt gate, frame = error code, EIP, CS, EFLAGS.
  const h = [];
  const hw = (...x) => h.push(...x);
  hw(0x66, 0x50, 0x66, 0x57);                        // push eax / push edi
  hw(0x66, 0xBF, ...d32(COUNTER));                   // mov edi, COUNTER
  hw(0x66, 0x67, 0x0F, 0xB6, 0x07);                  // movzx eax, byte [edi]
  hw(0x67, 0xFE, 0x07);                              // inc byte [edi]
  hw(0x66, 0xBF, ...d32(ERRS));                      // mov edi, ERRS
  hw(0x66, 0x01, 0xC7);                              // add edi, eax
  hw(0x66, 0x67, 0x8B, 0x44, 0x24, 0x08);            // mov eax, [esp+8]  (error code)
  hw(0x67, 0x88, 0x07);                              // mov [edi], al
  hw(0x66, 0xBF, ...d32(SKIP));                      // mov edi, SKIP
  hw(0x66, 0x67, 0x0F, 0xB6, 0x07);                  // movzx eax, byte [edi]
  hw(0x66, 0x67, 0x01, 0x44, 0x24, 0x0C);            // add [esp+0Ch], eax  (return EIP)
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
  rw(0x2F, 0x00, ...d32(GDT));                       // six descriptors
  const idtrOff = 0x100 + b.length;
  rw(0x7F, 0x00, ...d32(IDT));
  const blobOff = 0x100 + b.length;
  rw(...blob);
  const put16 = (i, v) => { b[i] = v & 0xFF; b[i + 1] = (v >> 8) & 0xFF; };
  put16(siAt, blobOff); put16(lgdtAt, gdtrOff); put16(lidtAt, idtrOff);
  return Buffer.from(b);
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toyvm-sload-gp-'));
try {
  const exe = path.join(dir, 'SLOADGP.COM');
  fs.writeFileSync(exe, build());
  const out = execFileSync(process.execPath, [RUN, exe, '--dispatches=2m', '--report', '--text'],
    { encoding: 'utf8', timeout: 180000 });
  assert.match(out, /^\s*\|?4ACBE8/m, `expected "4ACBE8" on the first text row (four #GP faults with `
    + `error codes 08h/18h/10h/28h, readable code accepted into ES, SP unmoved by the faulting POP SS):\n${out}`);
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log('PASS test-toyvm-sload-gp: #GP(selector) on SS/DS/FS loads of the wrong type or privilege, legal code load into ES');
