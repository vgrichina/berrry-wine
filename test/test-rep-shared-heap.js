'use strict';
// Literal x86 REP operations on public HEAP_SHARED allocations. No game media.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { MiniPe } = require('./helpers/mini-pe');
const { bootRenderHarness } = require('./render-helper');
const { checkLoadPeEntry } = require('../lib/process-boot');

async function main() {
  const h = await bootRenderHarness({ fonts: 'none',
    prebuiltModule: new WebAssembly.Module(fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm')),
    beforeInstantiate: ctx => { ctx.sharedHeapOperation = require('../lib/shared-heap').systemOperation; },
  });
  const { exports: e, memory } = h;
  const p = new MiniPe({ imports: { 'KERNEL32.dll': ['HeapCreate', 'HeapAlloc', 'HeapFree', 'HeapDestroy'] } });
  p.data('heap', 4); p.data('shared', 4);
  p.label('entry');
  p.push(0); p.push(4096); p.push(0x04000000); p.callImport('HeapCreate'); p.storeEax('heap');
  p.push(8192); p.push(8); p.pushMem('heap'); p.callImport('HeapAlloc'); p.storeEax('shared'); p.ret();
  for (const [name, op] of [['movsb', [0xf3, 0xa4]], ['movsw', [0x66, 0xf3, 0xa5]],
    ['movsd', [0xf3, 0xa5]], ['stosb', [0xf3, 0xaa]], ['stosw', [0x66, 0xf3, 0xab]], ['stosd', [0xf3, 0xab]]]) {
    for (const back of [false, true]) { p.label(name + back); p._b(back ? 0xfd : 0xfc, ...op, 0xfc, 0xc3); }
  }
  p.label('cleanup'); p.pushMem('shared'); p.push(0); p.pushMem('heap'); p.callImport('HeapFree');
  p.pushMem('heap'); p.callImport('HeapDestroy'); p.ret();
  const pe = p.build('entry');
  const codeBase = 0x401000 + ((p.dataCursor + 15) & ~15);
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  checkLoadPeEntry(e.load_pe(pe.length)); e.set_api_log(0);
  const stack = 0x740f000;
  const run = name => {
    e.set_esp(stack); e.guest_write32(stack, 0); e.clear_yield(); e.set_eip(codeBase + p.labels.get(name));
    for (let i = 0; i < 128 && e.get_eip(); i++) e.run(1000);
    assert.equal(e.get_eip(), 0, name + ' returned');
    assert.equal(e.get_esp() >>> 0, stack + 4, name + ' stack');
  };
  const put = (a, b) => b.forEach((v, i) => e.guest_write8(a + i, v));
  const get = (a, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(a + i)));
  let shared;
  try {
    run('entry'); shared = e.guest_read32(p.addr('shared')) >>> 0;
    assert(shared >= 0x80000000 && shared < 0x81000000, 'public authority allocation');
    assert.throws(() => e.guest_to_wasm(shared), /ESHAREDHEAP_LINEAR_ACCESS/, 'linear guard remains enforced');
    const linear = e.guest_alloc(8192) >>> 0; assert(linear);
    const wa = e.guest_to_wasm(linear) >>> 0;
    assert.equal(e.page_watch_acquire(wa, 8192), 1);
    const u32 = new Uint32Array(memory.buffer), u64 = new BigUint64Array(memory.buffer);
    const cell = Atomics.load(u32, (e.page_watch_root() >>> 2) + (wa >>> 22)) + ((wa >>> 12) & 1023) * 16;
    const generation = () => Atomics.load(u64, (cell + 8) >>> 3);
    let checks = 0;
    for (const w of [1, 2, 4]) for (const back of [false, true]) {
      for (const [srcBase, dstBase] of [[linear, shared], [shared, linear], [shared, shared + 256]]) {
        const n = 13, len = n * w, source = Buffer.from(Array.from({ length: len }, (_, i) => i * 7 + 3));
        put(dstBase, Buffer.alloc(96, 0x6d)); put(srcBase + 8, source);
        const before = generation();
        e.set_esi(srcBase + 8 + (back ? len - w : 0));
        e.set_edi(dstBase + 8 + (back ? len - w : 0)); e.set_ecx(n);
        run('movs' + ({1:'b',2:'w',4:'d'}[w]) + back);
        assert.deepEqual(get(dstBase + 8, len), source, 'literal MOVS bytes');
        assert.deepEqual(get(dstBase, 8), Buffer.alloc(8, 0x6d), 'lower guard');
        assert.deepEqual(get(dstBase + 8 + len, 8), Buffer.alloc(8, 0x6d), 'upper guard');
        assert.equal(e.get_ecx(), 0); assert.equal(e.get_esi() >>> 0, srcBase + 8 + (back ? -w : len));
        assert.equal(e.get_edi() >>> 0, dstBase + 8 + (back ? -w : len));
        if (dstBase === linear) assert(generation() > before, 'private backing notification retained');
        checks++;
      }
      put(shared, Buffer.alloc(128, 0x6d)); e.set_eax(0x12345678); e.set_ecx(13);
      e.set_edi(shared + 8 + (back ? 12 * w : 0)); run('stos' + ({1:'b',2:'w',4:'d'}[w]) + back);
      const expected = Buffer.alloc(13 * w); for (let i=0;i<expected.length;i++) expected[i] = (0x12345678 >>> ((i % w)*8)) & 255;
      assert.deepEqual(get(shared + 8, expected.length), expected); assert.equal(e.get_ecx(), 0); checks++;
      // Direction-sensitive overlap must replicate elements, not memmove.
      const start = shared + 512; put(start, Buffer.from(Array.from({length:128}, (_,i)=>i+1)));
      const oracle = get(start,128), s = back ? 64 : 0, d = back ? 64-w : w;
      for (let i=0;i<13;i++) { const k=back ? -i*w : i*w; const element=Buffer.from(oracle.subarray(s+k,s+k+w)); element.copy(oracle,d+k); }
      e.set_esi(start+s); e.set_edi(start+d); e.set_ecx(13); run('movs'+({1:'b',2:'w',4:'d'}[w])+back);
      assert.deepEqual(get(start,128),oracle,'x86 ordered overlap'); checks++;
    }
    // ECX=0 must not translate either invalid operand.
    e.set_esi(0x80000000); e.set_edi(0x80000000); e.set_ecx(0); run('movsdfalse');
    e.page_watch_release(wa,8192); e.guest_free(linear);
    console.log(`PASS ${checks} literal REP shared/private cases + zero count + linear guard`);
  } finally {
    if (shared) run('cleanup');
    if (h.hostCtx.stopAudio) h.hostCtx.stopAudio();
  }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
