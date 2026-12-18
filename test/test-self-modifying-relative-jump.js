'use strict';
// Generated code reproduces a loader helper rewriting its own later JMP.
// Cache retirement alone must not leave the active decoded displacement live.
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
  for (const i of WebAssembly.Module.imports(mod)) (imports[i.module] ||= {})[i.name] = i.kind === 'memory' ? memory : () => 0;
  const e = new WebAssembly.Instance(mod,imports).exports, mem = new Uint8Array(memory.buffer), dv = new DataView(memory.buffer);
  const g = a => e.guest_to_wasm(a) >>> 0, put = (a,v) => dv.setUint32(g(a),v >>> 0,true);
  const input = pe(); mem.set(input,e.get_staging()); assert(e.load_pe(input.length) >= 0);
  assert.equal(e.get_smc_same_block(),0,'normal settings, without per-store checkpoints');
  let cases = 0;
  const failures = [];
  for (const uop of [1,0]) for (const short of [false,true]) {
    e.set_uop(uop);
    const start = 0x2000000 + cases * 0x10000, jump = start + 40;
    const end = jump + (short ? 2 : 5), targets = [end+16,end+32,end+48], sp = 0x1108000;
    const code = [0xba,...le(jump),...(short ? [0x88,0x42,1] : [0x89,0x7a,1]),
      0xb9,...le(0x12345678)];
    while (code.length < 40) code.push(0x90);
    code.push(short ? 0xeb : 0xe9,...(short ? [16] : le(16)));
    mem.set(code,g(start));
    targets.forEach((at,i) => mem.set([0xb8,...le(0x11110000+i),0xc2,(i+1)*4,0],g(at)));
    // Alternate targets and cleanup sizes at the same helper entry. Every
    // call changes the displacement before executing the branch, including
    // the cold first call; a one-target-behind dispatch corrupts ESP too.
    for (const i of [1,2,0,2,1,0]) {
      e.set_esp(sp); put(sp,0); put(sp+4,0x13572468); put(sp+8,0x24681357);
      e.set_edi(targets[i]-end); e.set_eax(targets[i]-end); e.set_ecx(0);
      e.clear_yield(); e.set_eip(start);
      let n=0; while (e.get_eip() && n++ < 50) e.run(1);
      try {
        assert(n < 50,'bounded execution returns');
        assert.equal(e.get_eax() >>> 0,0x11110000+i,'new live JMP target');
        assert.equal(e.get_esp() >>> 0,sp+4+(i+1)*4,'target-specific cleanup');
        assert.equal(e.get_ecx() >>> 0,0x12345678,'intervening instruction committed');
        assert.equal(dv.getUint32(g(sp+4),true),0x13572468,'argument guard');
      } catch (error) { failures.push({uop,short,i,eax:e.get_eax()>>>0,esp:e.get_esp()>>>0,error:error.message}); }
    }
    cases++;
  }
  assert.deepEqual(failures,[],JSON.stringify(failures));
  console.log(`PASS self-modifying relative JMP: ${cases} rel8/rel32, normal/uop-off cases, 24 target and cleanup changes`);
}
main().catch(error => { console.error(error); process.exitCode=1; });
