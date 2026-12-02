'use strict';
// mini-pe.js -- a tiny x86 assembler and PE32 writer for test fixtures.
//
//   tl;dr
//   const pe = new MiniPe({ imports: { 'KERNEL32.dll': ['Sleep'], ... } });
//   pe.data('name', bytesOrSize)      a labeled data blob (zero-filled size)
//   pe.label('fn'); pe.push(1); pe.callImport('Sleep'); pe.ret(4) ...
//   pe.build('entryLabel') -> Buffer  one RWX section at RVA 0x1000:
//     [import directory | data | code], image base 0x400000, GUI subsystem.
//   Only the handful of instructions the fixtures need; every jump is rel32,
//   labels resolve in build(). Deterministic: same calls, same bytes.
const IMAGE_BASE = 0x400000, SECTION_RVA = 0x1000, FILE_ALIGN = 0x200, SECT_ALIGN = 0x1000;

class MiniPe {
  constructor({ imports }) {
    this.imports = imports;
    this.code = [];          // bytes
    this.fixups = [];        // { at, label, kind: 'rel32' | 'abs32' }
    this.labels = new Map(); // code labels -> code offset
    this.blobs = [];         // { name, bytes }
    this._layoutImports();
  }

  // Imports first, so their IAT addresses are known while assembling.
  _layoutImports() {
    const dlls = Object.entries(this.imports);
    const desc = (dlls.length + 1) * 20;
    let off = desc;
    const tables = dlls.map(([dll, names]) => {
      const t = { dll, names, ilt: off };
      off += (names.length + 1) * 4;
      t.iat = off; off += (names.length + 1) * 4;
      return t;
    });
    for (const t of tables) {
      t.hints = t.names.map(n => { const at = off; off += 2 + n.length + 1; off += off & 1; return at; });
      t.name = off; off += t.dll.length + 1; off += off & 1;
    }
    const buf = Buffer.alloc(off);
    tables.forEach((t, i) => {
      buf.writeUInt32LE(SECTION_RVA + t.ilt, i * 20);
      buf.writeUInt32LE(SECTION_RVA + t.name, i * 20 + 12);
      buf.writeUInt32LE(SECTION_RVA + t.iat, i * 20 + 16);
      t.names.forEach((n, j) => {
        buf.writeUInt32LE(SECTION_RVA + t.hints[j], t.ilt + j * 4);
        buf.writeUInt32LE(SECTION_RVA + t.hints[j], t.iat + j * 4);
        buf.write(n, t.hints[j] + 2, 'latin1');
      });
      buf.write(t.dll, t.name, 'latin1');
    });
    this.importBytes = buf;
    this.importSize = desc;
    this.iat = new Map();
    for (const t of tables) t.names.forEach((n, j) => this.iat.set(n, IMAGE_BASE + SECTION_RVA + t.iat + j * 4));
    this.dataCursor = (buf.length + 15) & ~15;
    this.dataAddr = new Map();
  }

  // A labeled data blob after the imports; returns its absolute address.
  data(name, init) {
    const bytes = typeof init === 'number' ? Buffer.alloc(init)
      : typeof init === 'string' ? Buffer.from(init + '\0', 'latin1') : Buffer.from(init);
    const at = this.dataCursor;
    this.blobs.push({ at, bytes });
    this.dataCursor = (at + bytes.length + 3) & ~3;
    const addr = IMAGE_BASE + SECTION_RVA + at;
    this.dataAddr.set(name, addr);
    return addr;
  }
  addr(name) {
    if (!this.dataAddr.has(name)) throw new Error('mini-pe: no data ' + name);
    return this.dataAddr.get(name);
  }
  // A 32-bit word inside an already-declared blob (e.g. a WNDCLASS field)
  // that names a code label, resolved at build().
  dataLabel(name, offset, label) { this.fixups.push({ data: name, offset, label, kind: 'data' }); }

  _b(...bytes) { for (const b of bytes) this.code.push(b & 255); }
  _d(v) { this._b(v, v >>> 8, v >>> 16, v >>> 24); }
  _ref(v) { if (typeof v === 'string') return this.addr(v); return v >>> 0; }
  _rel(label) { this.fixups.push({ at: this.code.length, label, kind: 'rel32' }); this._d(0); }

  label(name) { if (this.labels.has(name)) throw new Error('mini-pe: label twice ' + name); this.labels.set(name, this.code.length); }
  push(imm) { this._b(0x68); this._d(imm >>> 0); }
  pushLabel(label) { this._b(0x68); this.fixups.push({ at: this.code.length, label, kind: 'abs32' }); this._d(0); }
  pushData(name) { this.push(this.addr(name)); }
  pushMem(name) { this._b(0xff, 0x35); this._d(this._ref(name)); }
  callImport(name) {
    if (!this.iat.has(name)) throw new Error('mini-pe: not imported ' + name);
    this._b(0xff, 0x15); this._d(this.iat.get(name));
  }
  jmpImport(name) { this._b(0xff, 0x25); this._d(this.iat.get(name)); }
  call(label) { this._b(0xe8); this._rel(label); }
  jmp(label) { this._b(0xe9); this._rel(label); }
  jz(label) { this._b(0x0f, 0x84); this._rel(label); }
  jnz(label) { this._b(0x0f, 0x85); this._rel(label); }
  storeEax(name) { this._b(0xa3); this._d(this._ref(name)); }
  loadEax(name) { this._b(0xa1); this._d(this._ref(name)); }
  movEax(imm) { this._b(0xb8); this._d(imm >>> 0); }
  movEcx(imm) { this._b(0xb9); this._d(imm >>> 0); }
  incMem(name) { this._b(0xff, 0x05); this._d(this._ref(name)); }
  decEcx() { this._b(0x49); }
  testEax() { this._b(0x85, 0xc0); }
  cmpEax(imm) { this._b(0x3d); this._d(imm >>> 0); }                 // cmp eax, imm32
  cmpArg(disp, imm) { this._b(0x81, 0x7c, 0x24, disp); this._d(imm >>> 0); } // cmp dword [esp+disp], imm32
  pushEax() { this._b(0x50); }
  movEcxFromEaxPtr() { this._b(0x8b, 0x08); }                  // mov ecx, [eax]
  callEcxDisp8(disp) { this._b(0xff, 0x51, disp); }           // call [ecx+disp8]
  ret(n = 0) { if (n) { this._b(0xc2, n, n >>> 8); } else this._b(0xc3); }

  build(entry) {
    const codeAt = (this.dataCursor + 15) & ~15;
    const section = Buffer.alloc(codeAt + this.code.length);
    this.importBytes.copy(section, 0);
    for (const b of this.blobs) b.bytes.copy(section, b.at);
    const code = Buffer.from(this.code);
    const where = label => {
      if (!this.labels.has(label)) throw new Error('mini-pe: no label ' + label);
      return this.labels.get(label);
    };
    for (const f of this.fixups) {
      if (f.kind === 'rel32') code.writeInt32LE(where(f.label) - (f.at + 4), f.at);
      else if (f.kind === 'abs32') code.writeUInt32LE(IMAGE_BASE + SECTION_RVA + codeAt + where(f.label), f.at);
      else section.writeUInt32LE(IMAGE_BASE + SECTION_RVA + codeAt + where(f.label), this.addr(f.data) - IMAGE_BASE - SECTION_RVA + f.offset);
    }
    code.copy(section, codeAt);
    const rawSize = (section.length + FILE_ALIGN - 1) & ~(FILE_ALIGN - 1);
    const virtSize = (section.length + SECT_ALIGN - 1) & ~(SECT_ALIGN - 1);
    const out = Buffer.alloc(FILE_ALIGN + rawSize);
    out.write('MZ', 0, 'latin1'); out.writeUInt32LE(0x40, 0x3c);
    out.write('PE\0\0', 0x40, 'latin1');
    const coff = 0x44;
    out.writeUInt16LE(0x14c, coff); out.writeUInt16LE(1, coff + 2);
    out.writeUInt16LE(0xe0, coff + 16); out.writeUInt16LE(0x010f, coff + 18);
    const opt = coff + 20;
    out.writeUInt16LE(0x10b, opt);
    out.writeUInt32LE(section.length, opt + 4);            // SizeOfCode
    out.writeUInt32LE(SECTION_RVA + codeAt + where(entry), opt + 16);
    out.writeUInt32LE(SECTION_RVA, opt + 20);              // BaseOfCode
    out.writeUInt32LE(SECTION_RVA, opt + 24);              // BaseOfData
    out.writeUInt32LE(IMAGE_BASE, opt + 28);
    out.writeUInt32LE(SECT_ALIGN, opt + 32); out.writeUInt32LE(FILE_ALIGN, opt + 36);
    out.writeUInt16LE(4, opt + 40); out.writeUInt16LE(4, opt + 48); // OS / subsystem 4.0
    out.writeUInt32LE(SECTION_RVA + virtSize, opt + 56);  // SizeOfImage
    out.writeUInt32LE(FILE_ALIGN, opt + 60);               // SizeOfHeaders
    out.writeUInt16LE(2, opt + 68);                        // GUI
    out.writeUInt32LE(0x100000, opt + 72); out.writeUInt32LE(0x1000, opt + 76);
    out.writeUInt32LE(0x100000, opt + 80); out.writeUInt32LE(0x1000, opt + 84);
    out.writeUInt32LE(16, opt + 92);
    out.writeUInt32LE(SECTION_RVA, opt + 96 + 8); out.writeUInt32LE(this.importSize, opt + 96 + 12);
    const sh = opt + 0xe0;
    out.write('.text', sh, 'latin1');
    out.writeUInt32LE(virtSize, sh + 8); out.writeUInt32LE(SECTION_RVA, sh + 12);
    out.writeUInt32LE(rawSize, sh + 16); out.writeUInt32LE(FILE_ALIGN, sh + 20);
    out.writeUInt32LE(0xe0000060, sh + 36);
    section.copy(out, FILE_ALIGN);
    return out;
  }
}

module.exports = { MiniPe, IMAGE_BASE };
