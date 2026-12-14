'use strict';

// AUTHORED PE32 carriers, not Windows binaries or new native observations.
// Only their static TLS data is used by test-tls-lifetime. No resources,
// exports, imports, callbacks or external files are needed. The DLL has three
// HIGHLOW relocations for its TLS VAs, for the public loader's chosen base.
const { MiniPe, IMAGE_BASE } = require('./mini-pe');

function carrier(dll = false) {
  const p = new MiniPe({ imports: {} });
  const directory = p.data('tls', 24);
  const source = p.data('source', Buffer.from(dll
    ? 'bebafecaa5a5a5a55a5a5a5a' : '78563412a5a5a5a55a5a5a5a', 'hex'));
  const guards = p.data('index', Buffer.from('0df0ad0bffffffffadfbcade', 'hex'));
  const reloc = dll ? p.data('reloc', 16) : 0;
  p.label('entry'); p.movEax(dll ? 1 : 0); p.ret(dll ? 12 : 0);
  const bytes = p.build('entry');
  const base = dll ? 0x01000000 : IMAGE_BASE;
  const optional = 0x58;
  bytes.writeUInt16LE(dll ? 0x210e : 0x010f, 0x44 + 18);
  bytes.writeUInt32LE(base, optional + 28);
  bytes.fill(0, optional + 96 + 8, optional + 96 + 16); // no imports
  bytes.writeUInt32LE(directory - IMAGE_BASE, optional + 96 + 9 * 8);
  bytes.writeUInt32LE(24, optional + 100 + 9 * 8);
  const rva = va => va - IMAGE_BASE;
  const file = va => 0x200 + rva(va) - 0x1000;
  [base + rva(source), base + rva(source) + 4, base + rva(guards) + 4,
    0, 8, 0].forEach((value, i) => bytes.writeUInt32LE(value, file(directory) + i * 4));
  if (dll) {
    bytes.writeUInt32LE(rva(reloc), optional + 96 + 5 * 8);
    bytes.writeUInt32LE(16, optional + 100 + 5 * 8);
    bytes.writeUInt32LE(0x1000, file(reloc));
    bytes.writeUInt32LE(16, file(reloc) + 4);
    for (let i = 0; i < 3; i++) bytes.writeUInt16LE(0x3000 | (rva(directory) + i * 4) & 0xfff, file(reloc) + 8 + i * 2);
  }
  return bytes;
}

module.exports = { carrier };
