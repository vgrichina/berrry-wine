'use strict';
// A loop materializes its fall-through instructions before entering them.
// Speculative decoding must not reject the old bytes before the stores run.
const fs = require('fs'), assert = require('assert/strict');
const le = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
function pe() {
  const b = Buffer.alloc(1024), p = 128, o = p + 24, s = o + 224;
  b.writeUInt16LE(0x5a4d); b.writeUInt32LE(p,60); b.writeUInt32LE(0x4550,p);
  b.writeUInt16LE(0x14c,p+4); b.writeUInt16LE(1,p+6); b.writeUInt16LE(224,p+20);
  b.writeUInt16LE(0x102,p+22); b.writeUInt16LE(0x10b,o);
  for (const [k,v] of [[16,4096],[28,0x400000],[32,4096],[36,512],[56,8192],[60,512],[72,0x100000],[76,4096],[92,16]]) b.writeUInt32LE(v,o+k);
  b.write('.text',s); for (const [k,v] of [[8,4096],[12,4096],[16,512],[20,512],[36,0xe0000020]]) b.writeUInt32LE(v,s+k);
  b[512]=0xc3; return b;
}
async function main() {
  const mod = await WebAssembly.compile(fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm'));
  const memory = new WebAssembly.Memory({initial:8192, maximum:8192, shared:true}), imports = {};
  let logs = [];
  for (const i of WebAssembly.Module.imports(mod)) (imports[i.module] ||= {})[i.name] = i.kind === 'memory' ? memory : (...args) => { if(i.name === 'log_i32') logs.push(args[0] >>> 0); return 0; };
  const e = new WebAssembly.Instance(mod,imports).exports, mem = new Uint8Array(memory.buffer), g = a => e.guest_to_wasm(a) >>> 0;
  const input = pe(); mem.set(input,e.get_staging()); assert(e.load_pe(input.length) >= 0);
  let cases = 0;
  for (const uop of [0,1]) for (const seam of [false,true]) {
    e.set_uop(uop); e.set_esp(0x1108000); e.set_eax(0);
    const start = 0x2000000 + cases * 0x10000 + (seam ? 0xff0 : 0), payload = start + 16;
    const plain = [0xb8,0x27,0x33,0x22,0x11,...Array(74).fill(0x90),0xeb,0xfe];
    const encoded = plain.map((b,i) => (b - (81-i)) & 255);
    assert.deepEqual(encoded.slice(0,2),[0x67,0xd7]); // unsupported before the loop writes it
    mem.set([0xbf,...le(payload),0xb9,...le(81),0x00,0x0f,0x47,0x49,0x75,0xfa,...encoded],g(start));
    mem[g(payload)-17] = 0xa5; mem[g(payload)+81] = 0x5a;
    e.clear_yield(); e.set_eip(start); let blocks=0;
    try { while ((e.get_eip() >>> 0) !== payload+79 && blocks++ < 200) e.run(1); }
    catch(error) { console.error(JSON.stringify({uop,seam,blocks,logs,error:String(error)})); throw error; }
    assert(blocks < 200,'bounded loop completes');
    assert.equal(e.get_eax() >>> 0,0x11223327,'execute generated MOV');
    assert.equal(e.get_ecx(),0); assert.equal(e.get_edi() >>> 0,payload+81);
    assert.deepEqual([...mem.subarray(g(payload),g(payload)+81)],plain,'all stores executed');
    assert.equal(mem[g(payload)-17],0xa5); assert.equal(mem[g(payload)+81],0x5a); cases++;
  }
  // Read-only conditional chains still use the address-ordered run optimization.
  e.set_eax(0);
  const at=0x2100000, code=[0x3d,0,0,0,0,0x75,5,0xb8,0x78,0x56,0x34,0x12,0xeb,0xfe];
  mem.set(code,g(at)); e.clear_yield(); e.set_eip(at);
  const ft=e.get_page_ft_blocks(); e.run(10);
  assert(e.get_page_ft_blocks()>ft,'read-only fall-through remains eligible');
  assert.equal(e.get_eax() >>> 0,0x12345678); cases++;
  // An actually entered unsupported instruction must still fail loudly.
  const invalid=0x2200000; mem.set([0x67,0xd7],g(invalid));
  e.clear_yield(); e.set_eip(invalid); logs=[];
  assert.throws(() => e.run(1),WebAssembly.RuntimeError); assert(logs.includes(0xca5e0067)); cases++;
  console.log(`PASS store fall-through: ${cases} generated-code, page-seam, uop and fail-fast cases`);
}
main().catch(error => { console.error(error); process.exitCode=1; });
