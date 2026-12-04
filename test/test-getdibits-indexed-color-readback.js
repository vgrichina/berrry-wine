'use strict';

// One compiled x86 guest using only public GDI imports. No raster-path oracle.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');

const source = String.raw`
typedef unsigned long U; typedef unsigned char B; typedef void* P;
#define API __declspec(dllimport) __stdcall
P API CreateCompatibleDC(P); P API CreateDIBSection(P,P,U,P,P,U);
P API SelectObject(P,P); int API GetDIBits(P,P,U,U,P,P,U);
int API DeleteObject(P); int API DeleteDC(P);
struct Header { U size; int w,h; unsigned short planes,bpp;
  U compression,image; int xp,yp; U used,important; };
struct Report { U dc,bitmap,bits,old,deselected,lines,deleted,dcDeleted;
  B sourceInfo[104],outputInfo[72],output[56],pointer[36],sourceAfter[8]; };
static struct Report r;
static const U palette[8] = {0x00395771,0x00112233,0x00e14223,0x0045a167,
  0x0029b4ef,0x008231b7,0x00c6d519,0x003e79ad};
static const B indices[8] = {1,3,5,0xd7,2,4,6,0xe9};
P start(void) {
  for (U j=0;j<sizeof(r);++j) ((B*)&r)[j]=0xa5;
  struct Header* s=(struct Header*)(r.sourceInfo+16);
  struct Header* o=(struct Header*)(r.outputInfo+16);
  for (int j=0;j<40;++j) ((B*)s)[j]=((B*)o)[j]=0;
  s->size=o->size=40; s->w=o->w=3; s->h=-2; o->h=2;
  s->planes=o->planes=1; s->bpp=8; o->bpp=24; s->used=8;
  for(int j=0;j<8;++j) ((U*)(r.sourceInfo+56))[j]=palette[j];
  P dc=CreateCompatibleDC(0); r.dc=(U)dc;
  P bitmap=CreateDIBSection(dc,s,0,r.pointer+16,0,0);
  r.bitmap=(U)bitmap; B* bits=*(B**)(r.pointer+16); r.bits=(U)bits;
  if(!dc||!bitmap||!bits) return &r;
  P old=SelectObject(dc,bitmap); r.old=(U)old;
  for(int j=0;j<8;++j) bits[j]=indices[j];
  r.deselected=(U)SelectObject(dc,old);
  r.lines=GetDIBits(dc,bitmap,0,2,r.output+16,o,0);
  for(int j=0;j<8;++j) r.sourceAfter[j]=bits[j];
  r.deleted=DeleteObject(bitmap); r.dcDeleted=DeleteDC(dc);
  return &r;
}
`;

function buildFixture(dir) {
  fs.writeFileSync(path.join(dir, 'fixture.c'), source);
  fs.writeFileSync(path.join(dir, 'gdi32.def'), 'LIBRARY gdi32.dll\nEXPORTS\n' +
    ['CreateCompatibleDC@4', 'CreateDIBSection@24', 'SelectObject@8',
      'GetDIBits@28', 'DeleteObject@4', 'DeleteDC@4'].join('\n') + '\n');
  const run = (cmd, args) => cp.execFileSync(cmd, args, { cwd: dir, timeout: 15000 });
  run('llvm-dlltool', ['-m', 'i386', '-k', '-d', 'gdi32.def', '-l', 'gdi32.lib']);
  run('clang', ['--target=i686-pc-windows-msvc', '-ffreestanding', '-fno-stack-protector',
    '-fno-builtin', '-O1', '-Wall', '-Wextra', '-Werror', '-c', 'fixture.c', '-o', 'fixture.obj']);
  run('ld', ['-mi386pe', '--entry', '_start', '--subsystem', 'windows',
    '--disable-dynamicbase', '--no-insert-timestamp', '-o', 'fixture.exe', 'fixture.obj', 'gdi32.lib']);
  return fs.readFileSync(path.join(dir, 'fixture.exe'));
}

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'getdibits-indexed-'));
  try {
    const pe = buildFixture(dir);
    const wasm = process.env.GETDIBITS_INDEXED_MODULE
      ? fs.readFileSync(process.env.GETDIBITS_INDEXED_MODULE)
      : require('./compile-src').compileSrcWasm();
    const { exports: e, memory } = await bootRenderHarness({
      prebuiltModule: new WebAssembly.Module(wasm), width: 3, height: 2,
    });
    new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(e.load_pe(pe.length)); e.set_api_log(0);
    const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
    const stack = (e.guest_alloc(4096) >>> 0) + 2048;
    e.guest_write32(stack, 0);
    e.guest_write32(stack + 4, 0xabcd1234); e.set_esp(stack); e.clear_yield();
    for (let j = 0; j < 256 && e.get_eip(); j++) e.run(256);
    assert.equal(e.get_eip(), 0, 'bounded compiled guest returned');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'guest stack balanced');
    // The guest may use memory below ESP for its ordinary compiled frame.
    assert.equal(e.guest_read32(stack) >>> 0, 0, 'return address preserved');
    assert.equal(e.guest_read32(stack + 4) >>> 0, 0xabcd1234, 'upper stack guard');
    const report = read(e.get_eax() >>> 0, 308);
    const values = Array.from({ length: 8 }, (_, j) => report.readUInt32LE(j * 4));
    const [dc, bitmap, bits, old, deselected, lines, deleted, dcDeleted] = values;
    assert(dc && bitmap && bits && old, 'public setup succeeded');
    assert.equal(deselected, bitmap, 'source deselected before GetDIBits');
    assert.equal(lines, 2, 'two returned scanlines');
    assert.equal(deleted, 1); assert.equal(dcDeleted, 1);
    function header(height, bpp) {
      const b = Buffer.alloc(40); b.writeUInt32LE(40); b.writeInt32LE(3, 4);
      b.writeInt32LE(height, 8); b.writeUInt16LE(1, 12); b.writeUInt16LE(bpp, 14);
      return b;
    }
    const sourceInfo = Buffer.alloc(104, 0xa5), sh = header(-2, 8);
    sh.writeUInt32LE(8, 32); sh.copy(sourceInfo, 16);
    Buffer.from('71573900332211002342e10067a14500efb42900b731820019d5c600ad793e00', 'hex')
      .copy(sourceInfo, 56);
    assert.deepEqual(report.subarray(32, 136), sourceInfo, 'caller header/palette and guards invariant');
    const outputInfo = Buffer.alloc(72, 0xa5), oh = header(2, 24);
    oh.writeUInt32LE(24, 20); oh.copy(outputInfo, 16);
    assert.deepEqual(report.subarray(136, 208), outputInfo, '24bpp BI_RGB header/image size and guards');
    const output = report.subarray(208, 264);
    assert.deepEqual(output.subarray(0, 16), Buffer.alloc(16, 0xa5), 'output leading guard');
    assert.deepEqual(output.subarray(40), Buffer.alloc(16, 0xa5), 'output trailing guard');
    assert.deepEqual(output.subarray(16, 25), Buffer.from('2342e1efb42919d5c6', 'hex'), 'literal bottom BGR row');
    assert.deepEqual(output.subarray(28, 37), Buffer.from('33221167a145b73182', 'hex'), 'literal top BGR row');
    // DWORD row padding [25,28) and [37,40) is unspecified, with no oracle.
    const pointer = Buffer.alloc(36, 0xa5); pointer.writeUInt32LE(bits, 16);
    assert.deepEqual(report.subarray(264, 300), pointer, 'bits pointer output guards');
    assert.deepEqual(report.subarray(300, 308), Buffer.from('010305d7020406e9', 'hex'), 'source indices/padding invariant');
    const sha = b => crypto.createHash('sha256').update(b).digest('hex');
    const result = { passed: true, cases: 1, readbacks: 1, pixels: 6, lines,
      sourceBpp: 8, outputBpp: 24, outputStride: 12, paddingOracle: null,
      visibleRowsHex: [output.subarray(16, 25).toString('hex'), output.subarray(28, 37).toString('hex')],
      sourceAndPaletteInvariant: true, allocationGuards: true,
      moduleSHA256: sha(wasm), peSHA256: sha(pe), reportHex: report.subarray(0, 308).toString('hex') };
    console.log(JSON.stringify(result)); return result;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { main, buildFixture };
