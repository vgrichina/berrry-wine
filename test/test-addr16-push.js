'use strict';
// Address-size override on PUSH r/m16 and r/m32; original live FS:[0] form.
const fs = require('fs');
const assert = require('assert/strict');
const le = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
const gp = ['eax', 'ecx', 'edx', 'ebx', 'esp', 'ebp', 'esi', 'edi'];
function pe() {
  const b = Buffer.alloc(1024), p = 128, o = p + 24, s = o + 224;
  b.writeUInt16LE(0x5a4d); b.writeUInt32LE(p, 60); b.writeUInt32LE(0x4550, p);
  b.writeUInt16LE(0x14c, p + 4); b.writeUInt16LE(1, p + 6);
  b.writeUInt16LE(224, p + 20); b.writeUInt16LE(0x102, p + 22); b.writeUInt16LE(0x10b, o);
  for (const [k, v] of [[16,4096],[28,0x400000],[32,4096],[36,512],[56,8192],[60,512],[72,0x100000],[76,4096],[92,16]]) b.writeUInt32LE(v, o + k);
  b.write('.text', s);
  for (const [k, v] of [[8,4096],[12,4096],[16,512],[20,512],[36,0xe0000020]]) b.writeUInt32LE(v, s + k);
  b[512] = 0xc3; return b;
}

async function main() {
  const mod=await WebAssembly.compile(fs.readFileSync(process.argv[2]||'build/wine-assembly.wasm'));
  const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true}), imports={}; let logs=[];
  for(const i of WebAssembly.Module.imports(mod))(imports[i.module]||={})[i.name]=i.kind==='memory'?memory:(...args)=>{if(i.name==='log_i32')logs.push(args[0]>>>0);return 0;};
  const e=new WebAssembly.Instance(mod,imports).exports, mem=new Uint8Array(memory.buffer),dv=new DataView(memory.buffer),g=a=>e.guest_to_wasm(a)>>>0;
  const input=pe();mem.set(input,e.get_staging());assert(e.load_pe(input.length)>=0);e.test_virtual_map_commit(0,0x20000);e.set_fs_base(0x1200000);e.set_fault_unmapped(2);e.set_uop(0);
  let pc=0x2000000,cases=0;const stack=0x1108000;
  function program(bytes){const at=pc;pc+=64;mem.set([...bytes,0xeb,0],g(at));return at;}
  function run(at){e.clear_yield();e.set_eip(at);e.run(1);}
  const live=program([0x64,0x67,0xff,0x36,0,0]);dv.setUint32(g(0x1200000),0x89abcdef,true);e.set_esp(stack);
  try{run(live);}catch(error){console.error(JSON.stringify({literal:'64 67 ff 36 00 00',logs,error:String(error)}));throw error;}
  assert.equal(e.get_esp()>>>0,stack-4);assert.equal(dv.getUint32(g(stack-4),true),0x89abcdef);cases++;
  for(const width of [16,32])for(const fsPrefix of [false,true])for(const direct of [false,true])for(const reg of [0,4]){
    const prefix=[...(width===16?[0x66]:[]),...(fsPrefix?[0x64]:[])],disp=0x8023,target=(fsPrefix?0x1200000:0)+disp;
    const a=program([...prefix,0x67,0xff,direct?0xf0|reg:0x36,...(direct?[]:le(disp).slice(0,2))]);
    const b=program([...prefix,0xff,direct?0xf0|reg:0x35,...(direct?[]:le(disp))]);
    function execute(at,cached){e.set_esp(stack);e.set_eax(cached?0x76543210:0x89abcdef);dv.setUint32(g(target),cached?0xfedcba98:0x12345678,true);mem.fill(0xa5,g(stack-8),g(stack+4));const hit=e.get_page_hits(),store=e.get_cache_stores();run(at);assert.equal(e.get_page_hits()-hit,cached?1:0);assert.equal(e.get_cache_stores()-store,cached?0:1);assert.equal(e.get_esp()>>>0,stack-width/8);const expected=direct?(reg===4?stack:(cached?0x76543210:0x89abcdef)):(cached?0xfedcba98:0x12345678);assert.equal(width===16?dv.getUint16(g(stack-2),true):dv.getUint32(g(stack-4),true),width===16?expected&65535:expected>>>0);assert.equal(mem[g(stack-8)],0xa5);assert.equal(mem[g(stack)],0xa5);return [...mem.subarray(g(stack-8),g(stack+4))];}
    for(const cached of [0,1]){assert.deepEqual(execute(a,cached),execute(b,cached));cases++;}
  }
  for(const bytes of [[0x67,0xff,0x30],[0x67,0xff,0x3e,0,0],[0x67,0xd7]]){logs=[];const at=program(bytes);e.set_esp(stack);assert.throws(()=>run(at),WebAssembly.RuntimeError);assert(logs.includes(bytes[2]===0x30?0xca5e1667:0xca5e0067));cases++;}
  console.log('PASS addr16 PUSH: '+cases+' literal, width, segment, register/ESP, cache and refusal cases');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
