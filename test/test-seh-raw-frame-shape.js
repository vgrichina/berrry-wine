'use strict';
// A raw SEH frame may have mapped saved words after its two-word registration.
const fs=require('fs'), assert=require('assert/strict');
const le=n=>[n&255,n>>>8&255,n>>>16&255,n>>>24];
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

async function main(){
 const mod=await WebAssembly.compile(fs.readFileSync(process.argv[2]||'build/wine-assembly.wasm'));
 const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true}),imports={};
 for(const i of WebAssembly.Module.imports(mod))(imports[i.module]||={})[i.name]=i.kind==='memory'?memory:()=>0;
 const e=new WebAssembly.Instance(mod,imports).exports,m=new Uint8Array(memory.buffer),d=new DataView(memory.buffer),g=a=>e.guest_to_wasm(a)>>>0;
 const input=pe();m.set(input,e.get_staging());assert(e.load_pe(input.length)>=0);
 const stack=0x1108000,frame=stack+0x100,fsbase=0x1200000,out=0x1300000,handler=0x2200000;
 const put=(a,v)=>d.setUint32(g(a),v>>>0,true),get=a=>d.getUint32(g(a),true);
 // A real cdecl guest handler records the exception and redirects CONTEXT.Eip.
 m.set([0x8b,0x44,0x24,4,0x8b,0x08,0x89,0x0d,...le(out),
  0x8b,0x48,12,0x89,0x0d,...le(out+4),0x8b,0x44,0x24,12,
  0x8b,0x88,0xc4,0,0,0,0x89,0x0d,...le(out+8),
  0x8b,0x90,0xb8,0,0,0,0x03,0x15,...le(out+16),0x89,0x90,0xb8,0,0,0,
  0x31,0xc0,0xc3],g(handler));
 let cases=0;
 for(const shape of [0,1,2,3,4])for(const uop of [0,1])for(const prefix of [[],[0x66],[0x64]])for(const form of [[0xff],[0x3d,0,0,0,0],[0x78,0],[0xb8,0,0,0,0]])for(const cached of [0,1]){
  const at=0x2000000+Math.floor(cases/2)*128,bytes=[...prefix,0xff,...form],resume=at+bytes.length;
  if(!cached)m.set([...bytes,0xeb,0xfe],g(at));
  e.set_uop(uop);e.set_fs_base(fsbase);put(fsbase,frame);put(frame,0xffffffff);put(frame+4,handler);put(frame+8,0x2300000);put(frame+12,0);put(0x2300000,[0x03ea20cd,0,1,0xffffffff,0xffffffff][shape]);put(0x2300004,shape===3?0xf1230000:handler);put(0x2300008,shape===4?0xf1230000:resume);
  for(const a of [out,out+4,out+8])put(a,0);put(out+16,bytes.length);
  e.set_esp(stack);e.set_edi(0x76543210);e.set_eax(0xf1230000);put(stack,0xdeadbeef);
  e.clear_yield();e.set_eip(at);let n=0;do{e.run(1);}while((e.get_eip()>>>0)!==resume&&++n<100);
  assert.equal(get(out),0xc000001d,'raw handler must execute despite mapped saved word and small following word');
  assert.equal(get(out+4),at,'ExceptionAddress is the faulting prefixed instruction');
  assert.equal(get(out+8),stack,'CONTEXT preserves pre-fault ESP');
  assert.equal(e.get_eip()>>>0,resume,'guest handler resumes the next instruction');
  assert.equal(e.get_esp()>>>0,stack,'no invalid POP side effect');assert.equal(e.get_edi()>>>0,0x76543210);assert.equal(get(stack),0xdeadbeef);assert.equal(get(fsbase),frame);cases++;
 }
 // A valid active MSVC entry retains its existing structured dispatch path.
 for(const uop of [0,1]){
  const at=0x2600000+uop*128,filter=0x2400000,body=0x2500000;
  m.set([0xff,0xff],g(at));m.set([0xb8,1,0,0,0,0xc3],g(filter));m.set([0xeb,0xfe],g(body));
  put(out,0);put(fsbase,frame);put(frame,0xffffffff);put(frame+4,handler);put(frame+8,0x2300100);put(frame+12,0);
  put(0x2300100,0xffffffff);put(0x2300104,filter);put(0x2300108,body);
  e.set_fs_base(fsbase);e.set_esp(stack);e.set_uop(uop);e.clear_yield();e.set_eip(at);
  let n=0;do{e.run(1);}while((e.get_eip()>>>0)!==body&&++n<100);
  assert.equal(e.get_eip()>>>0,body);assert.equal(get(out),0,'valid MSVC scope keeps structured path');
  assert.equal(e.get_esp()>>>0,frame);assert.equal(get(fsbase),0xffffffff);cases++;
 }
 console.log('PASS raw SEH frame shape: '+cases+' real guest SEH, operand/prefix/uop/cache and precise-stack cases');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
