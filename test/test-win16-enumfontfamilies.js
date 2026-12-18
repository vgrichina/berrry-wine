'use strict';
// Original authored NE, loader-relocated GDI.330 and genuine FAR Pascal
// callbacks. No retained run, game binary, synthetic font or API result.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {bootRenderHarness}=require('./render-helper');
const {modalImage}=require('./helpers/ne-modal-destroy-image');
function image({family=null,stop=0xffff,ret=0x1234,nested=false,ordinal=330,receiver=false}={}){
 const b=Buffer.from(modalImage().b),c=[],rels=[],refs=[],labels={};b.fill(0,0x200,0x1c00);
 const e=(...v)=>c.push(...v),w=v=>e(v&255,v>>>8&255),push=v=>{e(0x68);w(v);},save=o=>{e(0xa3);w(o);},mem=o=>{e(0xff,0x36);w(o);};
 const api=(o,m=1)=>{e(0x9a);rels.push({at:c.length,o,m});w(0xffff);w(0);};
 const ptr=n=>{e(0x0e,0x68);refs.push({at:c.length,n});w(0);};
 // Add GDI as module3 without altering USER/KERNEL indices.
 b.writeUInt16LE(3,0x80+0x1e);b.writeUInt16LE(12,0x80+0x94);b[0x80+0xbc]=3;b.write('GDI',0x80+0xbd);
 if(receiver){
 // A real independent per-instance DS, supplied by the receiving task.
 // The same callback code is usable with task-local data, not code-owner
 // DGROUP. Leave the original data zero so choosing it cannot pass.
 push(0);push(0);push(4096);api(15,2);e(0x8e,0xd8);
 }
 push(0);api(66);save(0); // GetDC(NULL), real mapped HDC
 if(family!==null){push(0);push(0);push(64);api(15,2);save(0x28);e(0x8e,0xc0);for(const [i,ch]of [...Buffer.from(family+'\0')].entries())e(0x26,0xc6,6,i,0,ch);}
 e(0x8c,0xc0);save(26);
 e(0x8c,0xd8);save(2);e(0x8c,0xd0);save(4);e(0x8b,0xc4);save(6);
 e(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0xbd,0x4d,0x4d);
 mem(0);if(family===null){push(0);push(0);}else{mem(0x28);push(0);}
 ptr('callback');push(0x89ab);push(0xcdef);api(ordinal,3);save(8);
 e(0x8b,0xc4);save(10);e(0x8c,0xd8);save(12);e(0x8c,0xd0);save(14);
 for(const [mod,o] of [[0x1e,16],[0x36,18],[0x3e,20],[0x2e,22]]){e(0x89,mod);w(o);}
 e(0x8c,0x06);w(24);push(0);mem(0);api(68);e(0xc7,6,0x7e,0,0x0d,0x60,0xeb,0xfe);
 labels.callback=c.length;
 // Callback deliberately clobbers ES/nonvolatile registers; bridge restores
 // the API caller. DS is recorded before the usual application prologue.
 e(0x55,0x8b,0xec,0x8c,0xd8);save(0x30);e(0x8c,0xd0);save(0x32);
 e(0xff,0x06,0x34,0); // callback count
 for(const [at,o]of [[6,0x36],[8,0x38],[10,0x3a],[12,0x3c],[14,0x3e],[16,0x40],[18,0x42]]){e(0x8b,0x46,at);save(o);}
 // Copy actual ELF16 and NTM16 via their independent FAR pointers.
 e(0x1e,0x1e,0x07,0xc5,0x76,16,0xbf,0x00,0x02,0xb9,146,0,0xf3,0xa4,0x1f);
 e(0x1e,0x1e,0x07,0xc5,0x76,12,0xbf,0xa0,0x02,0xb9,41,0,0xf3,0xa4,0x1f);
 if(nested){
   // Reenter the same public ordinal from its callback; inner returns zero.
   mem(0);e(0x1e);push(0x120);ptr('inner');push(0x7654);push(0x3210);api(330,3);save(0x44);
 }
 e(0xbb,0x11,0x11,0xbe,0x22,0x22,0xbf,0x33,0x33);
 e(0xb8);w(ret);e(0x81,0x3e,0x34,0);w(stop);e(0x75,2,0x33,0xc0,0x6a,0,0x1f,0x5d,0xca,14,0);
 labels.inner=c.length;
 e(0x55,0x8b,0xec,0xff,0x06,0x46,0,0x8b,0x46,6);save(0x48);e(0x8b,0x46,8);save(0x4a);e(0x33,0xc0,0x5d,0xca,14,0);
 refs.forEach(r=>{c[r.at]=labels[r.n]&255;c[r.at+1]=labels[r.n]>>>8;});assert(c.length<0x1000);b.set(c,0x200);b.writeUInt16LE(rels.length,0x1200);
 rels.forEach((r,i)=>{const p=0x1202+8*i;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(r.m,p+4);b.writeUInt16LE(r.o,p+6);});
 b.write((family||'')+'\0',0x1900);b.write('Arial\0',0x1920);return {b};
}
async function run(){
 if(!process.argv.includes('--tid')){const cp=require('node:child_process');for(let tid=1;tid<=16;tid++){const r=cp.spawnSync(process.execPath,[__filename,'--tid',String(tid)],{encoding:'utf8',timeout:15000,maxBuffer:2<<20});if(r.status!==0)throw Error('TID '+tid+' '+r.stdout+r.stderr);}console.log('PASS Win16 GDI.330 public callbacks, families/stop/nesting/packed structures/context on actual init_thread TIDs 1..16');return;}
 const tid=Number(process.argv[process.argv.indexOf('--tid')+1]);
 const module=new WebAssembly.Module(fs.readFileSync(process.env.WINE_TEST_WASM||__dirname+'/../build/wine-assembly.wasm'));
 for(const opts of [{family:null},{family:''},{family:'aRiAl'},{family:'no such installed face'},{family:null,stop:1},{family:null,stop:2,ret:0xffff},{family:'Arial',nested:true},{family:'Arial',ret:0xffff},{family:'Arial',receiver:true}]){
  const diagnostics=[];const f=await bootRenderHarness({fonts:'all',prebuiltModule:module,beforeInstantiate(ctx,host){const log=host.log_i32;host.log_i32=v=>{diagnostics.push(v>>>0);return log(v);};}});
  try{const e=f.exports,{b}=image(opts);new Uint8Array(f.memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));
   const registers=Object.fromEntries(['eax','ebx','ecx','edx','esp','ebp','esi','edi'].map(n=>[n,e['get_'+n]() ]));
   e.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),1);
   for(const [name,value]of Object.entries(registers))e['set_'+name](value);assert.equal(e.get_current_thread_id(),tid);
   const ownerData=e.win16_seg_base_of(3);let data=ownerData;if(opts.receiver){for(let i=0;i<30&&e.get_sreg_ds()===e.get_sreg_ss();i++){e.clear_yield();e.run(1);}data=e.win16_seg_base_of(3);}const get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8),bytes=(o,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(data+o+i))),str=(o,n)=>bytes(o,n).toString('latin1').split('\0')[0];
   try{for(let i=0;i<100&&get(0x7e)!==0x600d;i++){e.clear_yield();e.run(500);}}catch(error){console.error(JSON.stringify({opts,diagnostics,eip:e.get_eip()}));throw error;}
   assert.equal(get(0x7e),0x600d,'NE completion '+JSON.stringify(opts));
   const count=get(0x34),missing=opts.family==='no such installed face';assert.equal(get(8),missing||opts.stop!==undefined?0:(opts.ret??0x1234),'last callback AX');
   assert.equal(get(6),get(10),'Pascal SP');assert.equal(get(2),get(12),'caller DS');assert.equal(get(4),get(14),'caller SS');assert.equal(get(24),get(26),'caller ES');
   assert.deepEqual([16,18,20,22].map(get),[0x5a5a,0x6b6b,0x7c7c,0x4d4d],'nonvolatile registers');
   if(missing){assert.equal(count,0);continue;}
   assert(count>0);if(opts.stop)assert.equal(count,opts.stop,'stop count');if(opts.family)assert.equal(count,1,'named face count');
   if(opts.receiver)assert.equal(e.guest_read8(ownerData+0x34),0,'code-owner data remains untouched');assert.equal(get(0x30),get(2),'callback receiving DS');assert.equal(get(0x32),get(4),'callback receiving SS');
   assert.equal(get(0x36),0xcdef);assert.equal(get(0x38),0x89ab,'full lParam');assert([1,4].includes(get(0x3a)),'real font type');
   assert.equal(get(0x3e),get(4),'TM far selector');assert.equal(get(0x42),get(4),'ELF far selector');assert.notEqual(get(0x3c),get(0x40),'independent structures');
   assert(str(0x212,32).length>0,'LOGFONT16 face');assert(str(0x232,64).length>0,'ELF16 full name');assert.equal(str(0x272,32),'Regular','ELF16 style');
   assert(get(0x2a0)>0,'TM16 height');assert.equal(get(0x208),get(0x2ae),'weight matches');assert.equal(e.guest_read8(data+0x20d),e.guest_read8(data+0x2b8),'charset layout');
   if(opts.family==='aRiAl'||opts.nested)assert.equal(str(0x212,32),'Arial');
   if(opts.nested){assert.equal(get(0x44),0);assert.equal(get(0x46),count);assert.equal(get(0x48),0x3210);assert.equal(get(0x4a),0x7654);}
  }finally{f.hostCtx.stopAudio?.();}
 }
 console.log('PASS Win16 GDI.330: NULL/empty/named/missing families, genuine callbacks, stop/last AX/full lParam, packed ELF/TM, nested invocation and caller context');
}
if(require.main===module)run().catch(e=>{console.error(e.stack||e);process.exitCode=1;});module.exports={image,run};
