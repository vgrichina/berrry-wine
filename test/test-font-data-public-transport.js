'use strict';
// CC0-1.0: all sfnt bytes below are authored here; no external font assets.
// This qualifies public Win32 compatibility, not Windows undocumented precedence.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {MiniPe}=require('./helpers/mini-pe');
const {bootRenderHarness}=require('./render-helper');
const {createHostImports}=require('../lib/host-imports');
const {checkLoadPeEntry}=require('../lib/process-boot');
const {systemOperation}=require('../lib/shared-heap');
const eq=(a,b,s)=>{stats.checks++;assert.deepEqual(a,b,s);};
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const stats={cases:0,checks:0,tids:[],rejoins:0,crossAuthority:0};
const hex=s=>Buffer.from(s.replace(/\s/g,''),'hex');
// Unhinted empty glyph; fixed metrics; one literal Unicode name. F520 is
// deliberately longer than two pages, with an odd tail and distinctive bytes.
const payload=hex('00112233445566778899aabbccddeeff1023456789abcdef55aa7e8013c9462bd0fa');
const data=Buffer.concat([Buffer.concat(Array(257).fill(payload)),hex('de')]);
function font(second=false,cjk=false) {
 const tables=[
 ['cmap',hex('00000001000300010000000c00040020000000040004000100000041ffff00000041ffffffc0000100000000')],
 ['glyf',hex('000000000000000000000000')],
 ['head',hex('0001000000010000000000005f0f3cf5000003e800000000000000000000000000000000000000000000000000000000000000000000')],
 ['hhea',hex('000100000320ff3800000258000000000000000100000000000000000000000000000001')],
 ['hmtx',hex('02580000')],['loca',hex('00000006')],
 ['maxp',hex('0001000000010000000000000000000000000000000000000000000000000000')],
 ['name',hex(cjk?'0000000100120003000104090001001000000050004d0069006e0067004c00690055':'0000000100120003000104090001000e00000046004400350032003000380041')],
 ['F520',second?Buffer.from(data).reverse():data]];
 const sum=b=>{let s=0;for(let i=0;i<b.length;i+=4){let n=0;for(let j=0;j<4;j++)n=n*256+(b[i+j]||0);s=(s+n)>>>0;}return s;};
 let cursor=12+16*tables.length;const b=Buffer.alloc(cursor+tables.reduce((n,[,v])=>n+((v.length+3)&~3),0));
 hex('000100000009008000030010').copy(b);let head;
 tables.forEach(([tag,v],i)=>{const p=12+16*i;b.write(tag,p,'ascii');b.writeUInt32BE(sum(v),p+4);b.writeUInt32BE(cursor,p+8);b.writeUInt32BE(v.length,p+12);v.copy(b,cursor);if(tag==='head')head=cursor;cursor+=(v.length+3)&~3;});
 b.writeUInt32BE((0xb1b0afba-sum(b))>>>0,head+8);eq(sum(b),0xb1b0afba,'authored checksum');return b;
}
const fonts=[font(),font(true)];
const cjkFont=font(false,true);
// Remove the table's last byte and padding. Directory remains literal and
// unchanged. Raw file is still readable; selected F520 must be rejected.
const truncated=fonts[0].subarray(0,fonts[0].length-4);
const raster=hex('00028f0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000080000000000000000900100000008000008000800414100000000000000008600000000000000000000000008007e00000086003c3c3c3c3c3c3c3c466978656473797300');
const pe=new MiniPe({imports:{'GDI32.dll':['GetFontData','GetTextMetricsA','GetTextFaceA','CreateCompatibleDC','DeleteDC','CreateFontA','CreateFontIndirectW','SelectObject','DeleteObject','GetCurrentObject','GetStockObject','SaveDC','RestoreDC'],
 'KERNEL32.dll':['GetCurrentThreadId','GetCurrentProcessId','HeapCreate','HeapAlloc','HeapFree','HeapDestroy','HeapSize','HeapValidate','VirtualAlloc','VirtualFree','SetLastError','GetLastError']}});
pe.label('entry');pe.ret();const image=pe.build('entry');
const word=n=>[n&255,n>>>8&255,n>>>16&255,n>>>24];
async function actor(module,pid) {
 const contexts=[],allocations=[],blocks=[],maps=[],frames=new Map(),trace=[];
 let terminal=false,refusal=null;
 const service=(...a)=>{if(refusal&&(a[0]===10||a[0]===11)){trace.push([a[0],a[1]>>>0,a[2]]);if(a[0]===refusal.op&&(a[1]>>>0)===refusal.p)throw Object.assign(Error('authored authority refusal'),{code:'ESHAREDHEAP_ACCESS'});}return systemOperation(...a);};
 const f=await bootRenderHarness({prebuiltModule:module,fonts:'none',width:1,height:1,beforeInstantiate(ctx){ctx.sharedHeapOperation=service;}});
 const {exports:e,memory,hostCtx,renderer}=f;contexts.push(hostCtx);
 Object.assign(hostCtx,{instance:f.instance,wasmMemory:memory,processId:pid});
 for(const [name,b]of [['arial',fonts[0]],['times',fonts[1]],['arialbd',truncated],['cjk',cjkFont]])hostCtx.vfs.files.set('c:\\windows\\fonts\\'+name+'.ttf',{data:new Uint8Array(b),attrs:0x20});
 hostCtx.vfs.files.set('c:\\windows\\fonts\\fixedsys.fon',{data:new Uint8Array(raster),attrs:0x20});
 new Uint8Array(memory.buffer).set(image,e.get_staging());assert(checkLoadPeEntry(e.load_pe(image.length)));e.set_api_log(0);e.set_process_id(pid);
 const put=(t,p,b)=>b.forEach((v,i)=>t.guest_write8(p+i,v));
 const read=(t,p,n)=>Buffer.from(Array.from({length:n},(_,i)=>t.guest_read8(p+i)));
 const authority=(p,n)=>Buffer.from(Array.from({length:n},(_,i)=>systemOperation(10,p+i,1,0,0).value));
 // Independent host inspection: authority storage for shared addresses, raw
 // translated page bytes elsewhere. No GetFontData/span helper is the oracle.
 function inspect(p,n){if(p>=0x80000000&&p<0x81000000)return authority(p,n);const b=Buffer.alloc(n);for(let i=0;i<n;){const k=Math.min(n-i,4096-((p+i)&4095));b.set(new Uint8Array(memory.buffer,e.guest_to_wasm(p+i)>>>0,k),i);i+=k;}return b;}
 const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);allocations.push(p);return p;};
 function api(t,name,args=[]) {
  assert(!terminal,'terminal runtime is closed');
  if(!frames.has(t))frames.set(t,[alloc(128),alloc(4096)]);
  const [pc,sp]=frames.get(t),body=[];
  for(const a of [...args].reverse())body.push(0x68,...word(a));body.push(0xff,0x15,...word(pe.iat.get(name)),0xc3);
  const code=Buffer.alloc(128,0xcc);Buffer.from(body).copy(code);put(t,pc,code);t.invalidate_code_range(pc,128);
  const stack=Buffer.alloc(4096,0xa5);stack.writeUInt32LE(0,3072);put(t,sp,stack);
  args.forEach((v,i)=>stack.writeUInt32LE(v>>>0,3072-4*args.length+4*i));stack.writeUInt32LE(pc+body.length-1,3068-4*args.length);
  const saved={ebx:0x12345678,ebp:0x3456789a,esi:0x456789ab,edi:0x56789abc};for(const [r,v]of Object.entries(saved))t['set_'+r](v);
  t.clear_yield();t.set_esp(sp+3072);t.set_eip(pc);
  try {for(let i=0;i<128&&t.get_eip()&&!t.get_yield_reason();i++)t.run(256);}catch(error){terminal=true;throw error;}
  eq(t.get_eip(),0,'finite public return');eq(t.get_yield_reason(),0,'synchronous');eq(t.get_esp()>>>0,sp+3076,'stdcall');
  for(const [r,v]of Object.entries(saved))eq(t['get_'+r]()>>>0,v,'nonvolatile '+r);
  if(name==='GetFontData') {eq(read(t,sp,4096),stack,'entire stack');eq(read(t,pc,128),code,'entire call code');}
  eq(t.guest_span_cursor_bytes(),0,'span release');eq(t.guest_span_overflow_count(),0,'span bound');return t.get_eax()>>>0;
 }
 const direct=alloc(16384),heap=api(e,'HeapCreate',[0x04000000,4096,0]);assert(heap);
 const shared=api(e,'HeapAlloc',[heap,8,16384]);assert(shared);blocks.push(shared);
 eq(api(e,'HeapSize',[heap,0,shared]),16384,'shared size');eq(api(e,'HeapValidate',[heap,0,shared]),1,'shared live');
 const pair=[];for(let i=0;i<2;i++){const p=api(e,'HeapAlloc',[heap,8,64]);assert(p);blocks.push(p);pair.push(p);}eq(pair[1],pair[0]+64,'adjacent valid shared blocks');
 for(const p of [0x30000000,0x30800000,0x30010000]){eq(api(e,'VirtualAlloc',[p,65536,0x3000,4]),p,'sparse');maps.push(p);}
 assert.notEqual(e.guest_to_wasm(maps[2])>>>0,(e.guest_to_wasm(maps[0])>>>0)+65536);
 const spans=[[direct,16384],[shared,16384],[pair[0],128],[maps[0]+61440,16384],[maps[1],4096]];
 const str=s=>{const p=alloc(64);put(e,p,Buffer.from(s+'\0'));return p;};
 const handles=[];
 for(const [face,weight]of [['Arial',400],['Times New Roman',400],['Arial',700]]){const h=api(e,'CreateFontA',[-12,0,0,0,weight,0,0,0,0,0,0,0,0,str(face)]);assert(h);handles.push(h);}
 const lf=alloc(92),log=Buffer.alloc(92);log.writeInt32LE(-12);log.writeInt32LE(400,16);Buffer.from('Times New Roman\0','utf16le').copy(log,28);put(e,lf,log);
 handles.push(api(e,'CreateFontIndirectW',[lf]));assert(handles[3]);handles.push(api(e,'GetStockObject',[16]));
 handles.push(api(e,'CreateFontA',[-8,0,0,0,400,0,0,0,0,0,0,0,0,str('Fixedsys')]));assert(handles[5]);
 const dc=api(e,'CreateCompatibleDC',[0]),dc2=api(e,'CreateCompatibleDC',[0]);assert(dc&&dc2);
 const old=api(e,'SelectObject',[dc,handles[0]]),old2=api(e,'SelectObject',[dc2,handles[1]]);
 function rasterProbe(){api(e,'SelectObject',[dc,handles[4]]);eq(api(e,'GetTextMetricsA',[dc,direct]),1,'public raster metrics');eq(read(e,direct,56)[51]&4,0,'TMPF_TRUETYPE clear');eq(api(e,'GetTextFaceA',[dc,64,direct]),8,'public raster face length');eq(read(e,direct,9),Buffer.from('Fixedsys\0'),'public raster face');query(e,{font:4});}
 function cjk(){e.set_ansi_code_page(950);const h=api(e,'GetStockObject',[12]);api(e,'SelectObject',[dc,h]);for(const [tag,source]of [[0,cjkFont],[0x30323546,data]]){put(e,direct,Buffer.alloc(16384,0xa7));eq(api(e,'GetFontData',[dc,tag,0,direct+17,0xffffffff]),source.length,'CP950 scalable stock return');const expected=Buffer.alloc(16384,0xa7);source.copy(expected,17);eq(inspect(direct,16384),expected,'CP950 scalable stock all bytes');eq(api(e,'GetCurrentObject',[dc,6]),h,'CP950 stock identity');stats.cases++;}e.set_ansi_code_page(1252);api(e,'SelectObject',[dc,handles[0]]);}
 function thread(tid) {
  if(tid===1)return e;
  const ctx={getMemory:()=>memory.buffer,renderer,vfs:hostCtx.vfs,processId:pid,wasmMemory:memory,sharedHeapOperation:service};contexts.push(ctx);
  const imports=createHostImports(ctx);imports.host.memory=memory;const instance=new WebAssembly.Instance(module,imports),t=instance.exports;Object.assign(ctx,{exports:t,instance});
  t.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());t.set_api_log(0);return t;
 }
 function query(t,{font=0,tag=0x30323546,off=0,n=data.length,p=shared+4095,target=dc,extra=[]}={}) {
  const source=tag===0?(font===2?truncated:fonts[font===1||font===3?1:0]):font===1||font===3?Buffer.from(data).reverse():data;
  const error=font>=4||target===0||tag===0x7a7a7a7a||tag===0x66637474||(font===2&&tag!==0)||off>source.length;
  const answer=error?0xffffffff:p?Math.min(n>>>0,source.length-off):source.length-off;
  api(t,'SelectObject',[target||dc,handles[font]]);
  const regions=[...spans,...extra];regions.forEach(([s,len],i)=>put(t,s,Buffer.alloc(len,0x91+i)));
  const expected=regions.map(([,len],i)=>Buffer.alloc(len,0x91+i));
  if(p&&answer!==0xffffffff)for(let i=0;i<answer;i++){const j=regions.findIndex(([s,len])=>p+i>=s&&p+i<s+len);assert(j>=0);expected[j][p+i-regions[j][0]]=source[off+i];}
  const selected=api(t,'GetCurrentObject',[dc,6]);api(t,'SetLastError',[0x76543210]);
  eq(api(t,'GetFontData',[target,tag,off,p,n]),answer,'literal return '+JSON.stringify({pid,font,tag,off,n,p}));
  eq(api(t,'GetLastError'),0x76543210,'last error unchanged');eq(api(t,'GetCurrentObject',[dc,6]),selected,'selection unchanged');
  regions.forEach(([s,len],i)=>eq(inspect(s,len),expected[i],'every byte including guards/tail/decoy '+i));stats.cases++;
 }
 function matrix(t=e,small=false) {
  for(const font of small?[0,1]:[0,1,2,3,4,5])for(const tag of [0,0x30323546]) {
   const size=tag===0?(font===2?truncated.length:fonts[0].length):data.length;
   for(const off of small?[0,1,size]:[0,1,size-1,size,size+1,0xffffffff])for(const n of small?[0,31,0xffffffff]:[0,1,17,size-1,size,size+19,0xffffffff])
    for(const p of [0,direct+17,shared+4095,maps[0]+65535])query(t,{font,tag,off,n,p});
  }
  if(!small){
   for(const cut of [0,1,2,3,15,16,17,31,32,33,63,64])for(const p of [shared+4096-cut,maps[0]+65536-cut])query(t,{p});
   for(const cut of [0,1,2,3,17,31,32])query(t,{p:pair[0]+64-cut,n:32});
   for(const tag of [0x7a7a7a7a,0x66637474])query(t,{tag});query(t,{target:0});
   eq(api(t,'SaveDC',[dc]),1,'save');api(t,'SelectObject',[dc,handles[1]]);eq(api(t,'RestoreDC',[dc,-1]),1,'restore');eq(api(t,'GetCurrentObject',[dc,6]),handles[0],'restored selection');
   query(t,{font:1,target:dc2});eq(api(t,'GetCurrentObject',[dc2,6]),handles[1],'independent DC');
  }
 }
 function fault(mode){
  const [kind,prefixText]=mode.split(':'),prefix=Number(prefixText),p=shared+4095,t=thread(16);
  eq(api(t,'GetCurrentThreadId'),16,'fault actual TID');put(t,p,Buffer.alloc(6,0xa7));
  refusal={op:kind==='read'?10:11,p:p+prefix};let error;
  try{api(t,'GetFontData',[dc,0x30323546,0,p,6]);}catch(e){error=e;}
  assert(terminal&&error);eq(error.code,'ESHAREDHEAP_ACCESS','terminal refusal');refusal=null;
  // Host authority inspection only after a failed scope: never call exports.
  const published=kind==='write'?prefix:prefix===0?0:1,expected=Buffer.alloc(6,0xa7);data.copy(expected,0,0,published);
  eq(authority(p,6),expected,'existing page/read/write publication prefix');
  const expectedTrace=[];
  for(let start=0;start<6;){const count=start===0?1:5;
   for(let i=0;i<count;i++){expectedTrace.push([10,p+start+i,1]);if(kind==='read'&&start+i===prefix){eq(trace,expectedTrace,'read prefix');stats.cases++;return;}}
   for(let i=0;i<count;i++){expectedTrace.push([11,p+start+i,1]);if(kind==='write'&&start+i===prefix){eq(trace,expectedTrace,'write prefix');stats.cases++;return;}}
   start+=count;
  }assert.fail('fault not reached');
 }
 function cleanup(){if(!terminal){api(e,'SelectObject',[dc,old]);api(e,'SelectObject',[dc2,old2]);eq(api(e,'DeleteDC',[dc]),1,'DC');eq(api(e,'DeleteDC',[dc2]),1,'DC2');for(const h of handles.filter((_,i)=>i!==4))eq(api(e,'DeleteObject',[h]),1,'font');for(const p of maps)eq(api(e,'VirtualFree',[p,0,0x8000]),1,'sparse free');for(const p of blocks.reverse())eq(api(e,'HeapFree',[heap,0,p]),1,'shared free');eq(api(e,'HeapDestroy',[heap]),1,'heap destroy');for(const p of allocations.reverse())eq(e.guest_free(p),1,'ordinary free');}for(const ctx of contexts){ctx.stopAudio?.();ctx.vfs?.closeAllDiskHandles();}}
 return {e,memory,thread,api,query,matrix,fault,rasterProbe,cjk,shared,cleanup};
}
async function main(){
 const file=process.argv[2]||path.join(__dirname,'../build/wine-assembly.wasm'),bytes=fs.readFileSync(file),module=new WebAssembly.Module(bytes);
 Object.assign(stats,{moduleSHA256:hash(bytes),fontSHA256:fonts.map(hash),peSHA256:hash(image)});
 const a=await actor(module,5208);let b;
 try {
  const mode=process.argv.find(s=>s.startsWith('--fault='));if(mode){a.fault(mode.slice(8));return;}
  a.cjk();if(process.argv.includes('--cjk'))return;
  a.rasterProbe();if(process.argv.includes('--probe')){a.query(a.e);return;}
  a.matrix();b=await actor(module,5209);eq(a.memory.buffer.byteLength,512*1024*1024,'A512');eq(b.memory.buffer.byteLength,512*1024*1024,'B512');assert.notEqual(a.memory.buffer,b.memory.buffer);
  for(const c of [a,b]){for(let tid=1;tid<=16;tid++){const t=c.thread(tid);eq(c.api(t,'GetCurrentThreadId'),tid,'actual TID');eq(c.api(t,'GetCurrentProcessId'),c===a?5208:5209,'process');c.query(t,{font:tid%2,p:c.shared+4096-tid});stats.tids.push([c===a?5208:5209,tid]);}c.matrix(c.thread(16),true);stats.rejoins++;}
  const privateBefore=hash(new Uint8Array(a.memory.buffer));
  for(const tag of [0,0x30323546])b.query(b.thread(16),{font:1,tag,p:a.shared+4095,extra:[[a.shared,16384]]});
  eq(hash(new Uint8Array(a.memory.buffer)),privateBefore,'cross authority leaves owner private memory intact');stats.crossAuthority=2;
 }finally{b?.cleanup();a.cleanup();stats.closed=true;}
}
if(require.main===module)main().then(()=>console.log(JSON.stringify(stats))).catch(error=>{console.error(error.stack);console.log(JSON.stringify(stats));process.exitCode=1;});
