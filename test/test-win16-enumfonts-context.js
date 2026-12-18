'use strict';
// Authored NE with a loader-patched MULTIPLEDATA export. GDI.70 must
// supply receiving DS in AX after its internal GetTextMetrics call.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {bootRenderHarness}=require('./render-helper');
const {modalImage}=require('./helpers/ne-modal-destroy-image');
function image(receiver=false,stop=false){
 const b=Buffer.from(modalImage().b),c=[],rels=[];b.fill(0,0x200,0x1c00);
 const e=(...v)=>c.push(...v),w=v=>e(v&255,v>>>8&255),push=v=>{e(0x68);w(v);},save=o=>{e(0x36,0xa3);w(o);};
 const api=(o,m=1)=>{e(0x9a);rels.push({at:c.length,o,m});w(0xffff);w(0);};
 b.writeUInt16LE(2,0x80+12);b.writeUInt16LE(3,0x80+0x1e);b.writeUInt16LE(12,0x80+0x94);b[0x80+0xbc]=3;b.write('GDI',0x80+0xbd);
 push(0);api(66);save(0); // GetDC(NULL)
 if(receiver){push(0);push(0);push(4096);api(15,2);e(0x8e,0xd8);}
 e(0x8c,0xd8);save(2);e(0x8b,0xc4);save(4);
 e(0x36,0xff,0x36,0,0);push(0);push(0);e(0x0e,0x68);const cbref=c.length;w(0);push(0x89ab);push(0xcdef);api(70,3);save(6);
 e(0x8b,0xc4);save(8);e(0x8c,0xd8);save(10);e(0xb8,0x0d,0x60);save(0x7e);e(0xeb,0xfe);
 const callback=c.length;c[cbref]=callback&255;c[cbref+1]=callback>>>8;
 // The loader replaces MOV AX,DS/NOP with NOPs for this export.
 e(0x8c,0xd8,0x90,0x45,0x55,0x8b,0xec,0x1e);save(0x30);
 e(0x8e,0xd8,0x8c,0xd8);save(0x32);e(0x36,0xff,0x06,0x34,0);
 for(const [at,o]of [[6,0x36],[8,0x38],[10,0x3a],[12,0x3c],[14,0x3e],[16,0x40],[18,0x42]]){e(0x8b,0x46,at);save(o);}
 e(0x1f,0x5d,0x4d,0xb8);w(stop?0:0x1234);e(0xca,14,0);
 b.set(c,0x200);b.writeUInt16LE(rels.length,0x1200);rels.forEach((r,i)=>{const p=0x1202+8*i;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(r.m,p+4);b.writeUInt16LE(r.o,p+6);});
 // One actual exported callback; entry table is outside import names.
 b.writeUInt16LE(0xc0,0x84);b.writeUInt16LE(7,0x86);b.set([1,1,1,callback&255,callback>>>8,0,0],0x140);
 return {b,callback};
}
async function run(){
 if(!process.argv.includes('--tid')){const cp=require('node:child_process');for(let tid=1;tid<=16;tid++){const r=cp.spawnSync(process.execPath,[__filename,'--tid',String(tid)],{encoding:'utf8',timeout:15000,maxBuffer:2<<20});assert.equal(r.status,0,'TID '+tid+' '+r.stdout+r.stderr);}console.log('PASS GDI.70 receiving AX/DS, loader export, continuation, lParam/frame/SP on actual TIDs1..16 (64 cases)');return;}
 const tid=Number(process.argv[process.argv.indexOf('--tid')+1]),module=new WebAssembly.Module(fs.readFileSync(process.env.WINE_TEST_WASM||__dirname+'/../build/wine-assembly.wasm'));
 for(const receiver of [false,true])for(const stop of [false,true]){const f=await bootRenderHarness({fonts:'all',prebuiltModule:module});try{const e=f.exports,{b,callback}=image(receiver,stop);new Uint8Array(f.memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));
  const regs=Object.fromEntries(['eax','ebx','ecx','edx','esp','ebp','esi','edi'].map(n=>[n,e['get_'+n]()]));e.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),1);for(const[n,v]of Object.entries(regs))e['set_'+n](v);assert.equal(e.get_current_thread_id(),tid);
  const data=e.win16_seg_base(e.get_sreg_ss()>>>3),code=e.win16_seg_base(e.get_sreg_cs()>>>3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);assert.deepEqual([0,1,2].map(n=>e.guest_read8(code+callback+n)),[0x90,0x90,0x90],'real loader-patched entry');
  for(let i=0;i<100&&get(0x7e)!==0x600d;i++){e.clear_yield();e.run(500);}assert.equal(get(0x7e),0x600d,'completion');assert(get(0x34)>0);assert.equal(get(0x30),get(2),'incoming callback AX must name receiving data instance');assert.equal(get(0x32),get(2),'callback adopted receiving DS');assert.equal(get(4),get(8),'Pascal SP');assert.equal(get(10),get(2),'caller DS restored');assert.equal(get(0x36),0xcdef);assert.equal(get(0x38),0x89ab);if(stop)assert.equal(get(0x34),1);if(receiver)assert.notEqual(get(2),e.get_sreg_ss(),'independent receiving instance');
 }finally{f.hostCtx.stopAudio?.();}}
}
if(require.main===module)run().catch(e=>{console.error(e.stack||e);process.exitCode=1;});module.exports={image,run};
