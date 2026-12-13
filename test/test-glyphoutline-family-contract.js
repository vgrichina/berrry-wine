'use strict';
// Original CC0 geometry and FNT rows; public authored PE only. No private
// binaries, Wine oracle, or assumptions about invalid-argument precedence.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {MiniPe}=require('./helpers/mini-pe');
const {bootRenderHarness}=require('./render-helper');
const {createHostImports}=require('../lib/host-imports');
const {checkLoadPeEntry}=require('../lib/process-boot');
const {systemOperation}=require('../lib/shared-heap');
const stats={cases:0,checks:0,tids:[],rejoins:0,crossAuthority:0};
const eq=(a,b,s)=>{stats.checks++;assert.deepEqual(a,b,s);};
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const identity=Buffer.from('00000100000000000000000000000100','hex');
const rows=[0x18,0x24,0x42,0x7e,0x42,0x42,0x42,0];
function raster(){const b=Buffer.alloc(143);b.writeUInt16LE(0x200);b.writeUInt32LE(b.length,2);b.writeUInt16LE(8,74);b.writeUInt16LE(400,83);b.writeUInt16LE(8,88);b.writeUInt16LE(8,91);b.writeUInt16LE(8,93);b[95]=b[96]=65;b.writeUInt32LE(134,105);b.writeUInt16LE(8,118);b.writeUInt16LE(126,120);b.writeUInt16LE(134,124);b.set(rows,126);b.write('Fixedsys\0',134);return b;}
const rasterBytes=raster();
// This retained font is original CC0 artwork. At 20ppem its four outline
// points are exactly (2,0),(8,0),(8,14),(2,14), advance (12,0).
const outlineBytes=fs.readFileSync(path.join(__dirname,'fixtures/ttc-ebdt/bitmap.ttf'));
eq(hash(outlineBytes),'d3592211c34594d3bb37e72c987dd05cd01f2c47210f508639ad43d4f1ebc81d','authored font pin');

// A name-only derivative registers the same CC0 embedded strike as PMingLiU.
function renamedFont(family,advance){const tables=[];for(let i=0;i<outlineBytes.readUInt16BE(4);i++){const p=12+16*i,tag=outlineBytes.toString('ascii',p,p+4),off=outlineBytes.readUInt32BE(p+8),n=outlineBytes.readUInt32BE(p+12);tables.push([tag,Buffer.from(outlineBytes.subarray(off,off+n))]);}const name=Buffer.from(family,'utf16le');for(let i=0;i<name.length;i+=2)[name[i],name[i+1]]=[name[i+1],name[i]];const table=Buffer.alloc(18+name.length);[0,1,18,3,1,0x409,1,name.length,0].forEach((v,i)=>table.writeUInt16BE(v,2*i));name.copy(table,18);tables.find(t=>t[0]==='name')[1]=table;if(advance)tables.find(t=>t[0]==='hmtx')[1].writeUInt16BE(advance,0);const sum=b=>{let s=0;for(let i=0;i<b.length;i+=4){let n=0;for(let j=0;j<4;j++)n=n*256+(b[i+j]||0);s=(s+n)>>>0;}return s;};let off=12+tables.length*16,head;const b=Buffer.alloc(off+tables.reduce((n,[,v])=>n+((v.length+3)&~3),0));outlineBytes.copy(b,0,0,12);tables.forEach(([tag,v],i)=>{if(tag==='head')v.writeUInt32BE(0,8);const p=12+16*i;b.write(tag,p);b.writeUInt32BE(sum(v),p+4);b.writeUInt32BE(off,p+8);b.writeUInt32BE(v.length,p+12);v.copy(b,off);if(tag==='head')head=off;off+=(v.length+3)&~3;});b.writeUInt32BE((0xb1b0afba-sum(b))>>>0,head+8);eq(sum(b),0xb1b0afba,'derivative checksum');return b;}
const cjkBytes=renamedFont('PMingLiU'),otherBytes=renamedFont('Fixture Other',800);
const pe=new MiniPe({imports:{'GDI32.dll':['GetGlyphOutlineA','GetGlyphOutlineW','CreateCompatibleDC','DeleteDC','CreateFontA','SelectObject','DeleteObject','GetCurrentObject','GetStockObject','GetTextFaceA','GetTextMetricsA','SaveDC','RestoreDC'],
 'KERNEL32.dll':['GetCurrentThreadId','GetCurrentProcessId','HeapCreate','HeapAlloc','HeapFree','HeapDestroy','HeapSize','HeapValidate','VirtualAlloc','VirtualFree','SetLastError','GetLastError']}});
pe.label('entry');pe.ret();const image=pe.build('entry');
const word=n=>[n&255,n>>>8&255,n>>>16&255,n>>>24];
function metrics(values){const b=Buffer.alloc(20);values.slice(0,4).forEach((v,i)=>b.writeInt32LE(v,4*i));b.writeInt16LE(values[4],16);b.writeInt16LE(values[5],18);return b;}
// Independent legal public polygon encoding, including every FIXED fraction.
function polygon(points){const b=Buffer.alloc(64);b.writeUInt32LE(64);b.writeUInt32LE(24,4);b.writeInt32LE(points[0][0]*65536,8);b.writeInt32LE(points[0][1]*65536,12);for(let i=0;i<4;i++){const p=16+i*12,q=points[(i+1)%4];b.writeUInt16LE(1,p);b.writeUInt16LE(1,p+2);b.writeInt32LE(q[0]*65536,p+4);b.writeInt32LE(q[1]*65536,p+8);}return b;}
function expectation(font,format,transform=0){
 const advance=font===1?16:12,base=format&127,indexed=!!(format&128),r=font===2||font===3;
 if(font===4){assert(base<=1);const data=Buffer.alloc(20);[0xa8,0x50,0xf8,0x50,0xa8].forEach((x,i)=>data[i*4]=x);return {gm:metrics([5,5,-1,7,9,0]),data:base?data:Buffer.alloc(0)};}
 if(r){if(indexed||base>1||transform)return {result:0xffffffff};const stock=font===3,gm=metrics(stock?[12,14,2,15,15,0]:[6,7,1,8,8,0]),data=Buffer.alloc(stock?56:28);if(stock){for(let y=0;y<14;y++)for(let x=0;x<12;x++)if(rows[Math.floor(y*8/15)]&(128>>Math.floor((x+2)*8/15)))data[y*4+(x>>3)]|=128>>(x&7);}else [0x30,0x48,0x84,0xfc,0x84,0x84,0x84].forEach((x,i)=>data[i*4]=x);return {gm,data:base?data:Buffer.alloc(0)};}
 if(base===3||base>6)return {result:0xffffffff};
 const points=[[2,0],[8,0],[8,14],[2,14]].map(([x,y])=>transform===1?[x/2,y]:transform===2?[-x,y]:transform===3?[x+y/4,y]:transform===4?[-y,x]:transform===5?[-x/2,y]:[x,y]);
 const left=Math.floor(Math.min(...points.map(p=>p[0]))),right=Math.ceil(Math.max(...points.map(p=>p[0]))),width=right-left;
 const top=Math.ceil(Math.max(...points.map(p=>p[1]))),bottom=Math.floor(Math.min(...points.map(p=>p[1]))),height=top-bottom;const gm=metrics([width,height,left,top,transform===1?advance/2:transform===2?-advance:transform===4?0:transform===5?-advance/2:advance,transform===4?advance:0]);
 if(base===0)return {gm,data:Buffer.alloc(0)};
 if(base===2)return {gm,data:polygon(points)};
 // Bitmap/gray independent oracle is limited to axis-aligned solid geometry.
 // The explicit --rotation-bitmap-probe retains a RED pending native probe;
 // default qualification checks rotation through metrics/native only.
 assert.notEqual(transform,3,'sheared payload uses native contour oracle only');
 const stride=base===1?4:(width+3)&~3,data=Buffer.alloc(stride*height);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(base===1)data[y*stride+(x>>3)]|=128>>(x&7);else data[y*stride+x]=base===4?4:base===5?16:64;
 return {gm,data};
}
async function actor(module,pid){
 const contexts=[],allocations=[],blocks=[],maps=[],frames=new Map();let terminal=false,refusal=null;const trace=[];const service=(...a)=>{if(refusal&&(a[0]===10||a[0]===11)){trace.push([a[0],a[1]>>>0,a[2]]);if(a[0]===refusal.op&&(a[1]>>>0)===refusal.p)throw Object.assign(Error('authored authority refusal'),{code:'ESHAREDHEAP_ACCESS'});}return systemOperation(...a);};
 const f=await bootRenderHarness({prebuiltModule:module,fonts:'none',width:1,height:1,beforeInstantiate(ctx){ctx.sharedHeapOperation=service;}});
 const {exports:e,memory,hostCtx,renderer}=f;contexts.push(hostCtx);Object.assign(hostCtx,{instance:f.instance,wasmMemory:memory,processId:pid});
 for(const name of ['arial','times'])hostCtx.vfs.files.set('c:\\windows\\fonts\\'+name+'.ttf',{data:new Uint8Array(name==='times'?otherBytes:outlineBytes),attrs:0x20});
 hostCtx.vfs.files.set('c:\\windows\\fonts\\cjk.ttf',{data:new Uint8Array(cjkBytes),attrs:0x20});
 hostCtx.vfs.files.set('c:\\windows\\fonts\\fixedsys.fon',{data:new Uint8Array(rasterBytes),attrs:0x20});
 new Uint8Array(memory.buffer).set(image,e.get_staging());assert(checkLoadPeEntry(e.load_pe(image.length)));e.set_api_log(0);e.set_process_id(pid);
 const put=(t,p,b)=>b.forEach((v,i)=>t.guest_write8(p+i,v));
 // Authority bytes are inspected directly; normal/sparse backing is read by
 // translated page chunks. Neither outline nor span helper is the oracle.
 function inspect(p,n){if(p>=0x80000000&&p<0x81000000)return Buffer.from(Array.from({length:n},(_,i)=>systemOperation(10,p+i,1,0,0).value));const b=Buffer.alloc(n);for(let i=0;i<n;){const k=Math.min(n-i,4096-((p+i)&4095));b.set(new Uint8Array(memory.buffer,e.guest_to_wasm(p+i)>>>0,k),i);i+=k;}return b;}
 const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);allocations.push(p);return p;};
 function api(t,name,args=[]){assert(!terminal,'terminal scope closed');if(!frames.has(t))frames.set(t,[alloc(128),alloc(4096)]);const [pc,sp]=frames.get(t),body=[];for(const a of [...args].reverse())body.push(0x68,...word(a));body.push(0xff,0x15,...word(pe.iat.get(name)),0xc3);const code=Buffer.alloc(128,0xcc);Buffer.from(body).copy(code);put(t,pc,code);t.invalidate_code_range(pc,128);const stack=Buffer.alloc(4096,0xa5);stack.writeUInt32LE(0,3072);put(t,sp,stack);args.forEach((v,i)=>stack.writeUInt32LE(v>>>0,3072-4*args.length+4*i));stack.writeUInt32LE(pc+body.length-1,3068-4*args.length);const saved={ebx:0x12345678,ebp:0x3456789a,esi:0x456789ab,edi:0x56789abc};for(const [r,v]of Object.entries(saved))t['set_'+r](v);t.clear_yield();t.set_esp(sp+3072);t.set_eip(pc);try{for(let i=0;i<128&&t.get_eip()&&!t.get_yield_reason();i++)t.run(256);}catch(error){terminal=true;throw error;}eq(t.get_eip(),0,'finite return');eq(t.get_yield_reason(),0,'synchronous');eq(t.get_esp()>>>0,sp+3076,'stdcall');for(const [r,v]of Object.entries(saved))eq(t['get_'+r]()>>>0,v,'nonvolatile '+r);if(name.startsWith('GetGlyphOutline')){eq(inspect(sp,4096),stack,'entire stack');eq(inspect(pc,128),code,'call code');}eq(t.guest_span_cursor_bytes(),0,'span released');eq(t.guest_span_overflow_count(),0,'span bound');return t.get_eax()>>>0;}
 const direct=alloc(2048),heap=api(e,'HeapCreate',[0x04000000,4096,0]);assert(heap);
 const grants=[];for(let i=0;i<3;i++){const p=api(e,'HeapAlloc',[heap,8,128]),q=api(e,'HeapAlloc',[heap,8,128]);assert(p&&q);blocks.push(p,q);grants.push(p);eq(q,p+128,'valid adjacent grants');eq(api(e,'HeapSize',[heap,0,p]),128,'grant size');eq(api(e,'HeapValidate',[heap,0,p]),1,'grant valid');}
 for(const p of [0x30000000,0x31000000,0x30010000,0x32000000,0x33000000,0x32010000,0x34000000,0x35000000,0x34010000]){eq(api(e,'VirtualAlloc',[p,65536,0x3000,4]),p,'sparse');maps.push(p);}assert.notEqual(e.guest_to_wasm(maps[2])>>>0,(e.guest_to_wasm(maps[0])>>>0)+65536);
 const fonts=[];const str=s=>{const p=alloc(64);put(e,p,Buffer.from(s+'\0'));return p;};
 for(const [face,h]of [['Arial',-20],['Times New Roman',-20],['Fixedsys',8]])fonts.push(api(e,'CreateFontA',[h,0,0,0,400,0,0,0,0,0,0,0,0,str(face)]));fonts.push(api(e,'GetStockObject',[16]));fonts.push(api(e,'GetStockObject',[12]));fonts.forEach(h=>assert(h));
 const dc=api(e,'CreateCompatibleDC',[0]),dc2=api(e,'CreateCompatibleDC',[0]);assert(dc&&dc2);const old=api(e,'SelectObject',[dc,fonts[3]]);eq(api(e,'GetTextMetricsA',[dc,direct]),1,'install public stock raster');eq(api(e,'GetTextFaceA',[dc,64,direct]),8,'raster face count');eq(inspect(direct,9),Buffer.from('Fixedsys\0'),'raster selected');api(e,'SelectObject',[dc,fonts[0]]);
 function thread(tid){if(tid===1)return e;const ctx={getMemory:()=>memory.buffer,renderer,vfs:hostCtx.vfs,processId:pid,wasmMemory:memory,sharedHeapOperation:service};contexts.push(ctx);const imports=createHostImports(ctx);imports.host.memory=memory;const instance=new WebAssembly.Instance(module,imports),t=instance.exports;Object.assign(ctx,{exports:t,instance});t.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());t.set_api_log(0);return t;}
 function query(t,{w=false,font=0,format=2,transform=0,layout='direct',cut=1,cap,queryNull=false,character,dest=grants}={}){
  api(t,'SelectObject',[dc,fonts[font]]);eq(api(t,'GetCurrentObject',[dc,6]),fonts[font],'provider identity');
  const spans=layout==='shared'?dest.map(p=>[p,256]):layout==='sparse'?[0,3,6].map(i=>[maps[i]+65536-128,256]):[[direct,256],[direct+512,256],[direct+1024,256]];
  spans.forEach(([p,n],i)=>put(t,p,Buffer.alloc(n,0xa7+i)));const offsets=layout==='direct'?[17,21,19]:[128-cut,128-cut,128-cut];const [gm,mat,buf]=spans.map(([p],i)=>p+offsets[i]);
  const matrix=Buffer.from(identity);if(transform===1)matrix.writeInt32LE(0x8000,0);if(transform===2)matrix.writeInt32LE(-65536,0);if(transform===3)matrix.writeInt32LE(0x4000,8);if(transform===4){matrix.writeInt32LE(0,0);matrix.writeInt32LE(65536,4);matrix.writeInt32LE(-65536,8);matrix.writeInt32LE(0,12);}if(transform===5)matrix.writeInt32LE(-32768,0);put(t,mat,matrix);
  const expected=spans.map(([p,n])=>inspect(p,n)),want=expectation(font,format,transform),size=cap===undefined?(want.data?.length||0):cap;
  if(want.gm)want.gm.copy(expected[0],offsets[0]);let result=want.result??want.data.length;
  if(want.data?.length&&!queryNull&&size>0){if(size<want.data.length)result=0xffffffff;else want.data.copy(expected[2],offsets[2]);}
  const label=JSON.stringify({pid,w,font,format,transform,layout,cut,size,queryNull});api(t,'SetLastError',[0x76543210]);
  eq(api(t,w?'GetGlyphOutlineW':'GetGlyphOutlineA',[dc,character??(format&128?2:65),format,gm,size,queryNull?0:buf,mat]),result,'result '+label);
  eq(api(t,'GetLastError'),0x76543210,'LastError '+label);spans.forEach(([p,n],i)=>eq(inspect(p,n),expected[i],'whole struct/payload/guards '+i+' '+label));stats.cases++;
 }
 function controls(){for(const font of [0,2])for(const w of [false,true])for(const format of font===0?[0,2]:[0,1])query(e,{font,w,format});console.log('CONTROLS literal raster/scalable metrics+bitmap PASS');}
 function matrix(t=e,small=false){for(const w of [false,true])for(const font of [0,1,2,3])for(const format of [0,1,2,3,4,5,6,128,129,130,256,257,258]){const want=expectation(font,format),n=want.data?.length||0;for(const layout of small?['shared']:['direct','sparse','shared'])for(const cut of layout==='direct'?[1]:small?[1,3]:Array.from({length:19},(_,i)=>i+1)){for(const cap of [...new Set([0,n? n-1:0,n,n+7,0xffffffff])])query(t,{w,font,format,layout,cut,cap});query(t,{w,font,format,layout,cut,cap:n+7,queryNull:true});}}
  for(const w of [false,true])for(const transform of [1,2,3,4,5])for(const format of transform===3||transform===4?[0,2,130]:[0,1,2,4,5,6,130])for(const layout of ['direct','shared'])query(t,{w,transform,format,layout,cut:3});
 }
 function providers(){for(const cp of [932,950]){e.set_ansi_code_page(cp);for(const font of [0,2,3])for(const w of [false,true])query(e,{font,w,format:1});}e.set_ansi_code_page(950);api(e,'SelectObject',[dc,fonts[4]]);eq(api(e,'GetTextFaceA',[dc,64,direct]),8,'CP950 scalable stock face');eq(inspect(direct,9),Buffer.from('PMingLiU\0'),'CP950 realized provider');for(const w of [false,true])for(const format of [0,1,128,129])for(const layout of ['direct','shared'])query(e,{w,font:4,format,layout,character:w&&!(format&128)?0x4e46:undefined});e.set_ansi_code_page(1252);const s=api(e,'SaveDC',[dc]);api(e,'SelectObject',[dc,fonts[1]]);eq(api(e,'RestoreDC',[dc,s]),1,'restore');query(e,{format:2});eq(api(e,'GetCurrentObject',[dc2,6]),old,'independent DC');}
 function fault(spec){
  const [field,kind,cutText]=spec.split('-'),prefix=+cutText,t=e;
  api(t,'SelectObject',[dc,fonts[2]]);const gm=grants[0]+127,mat=grants[1]+127,buf=direct+256;
  put(t,gm,Buffer.alloc(20,0xa7));put(t,mat,identity);put(t,buf,Buffer.alloc(64,0xa9));
  const p=field==='gm'?gm:mat;refusal={op:kind==='read'?10:11,p:p+prefix};let error;
  try{api(t,'GetGlyphOutlineA',[dc,65,1,gm,28,buf,mat]);}catch(e){error=e;}
  assert(terminal&&error);eq(error.code,'ESHAREDHEAP_ACCESS','terminal refusal');refusal=null;
  // A failed scope permits only independent host storage inspection.
  const expected=Buffer.alloc(20,0xa7);if(field==='gm'&&kind==='write')expectation(2,1).gm.copy(expected,0,0,prefix);
  eq(inspect(gm,20),expected,'metrics publication prefix');eq(inspect(mat,16),identity,'matrix immutable');
  const payload=Buffer.alloc(64,0xa9);if(kind==='write')expectation(2,1).data.copy(payload);
  eq(inspect(buf,64),payload,'payload before metrics publication');
  const expectedTrace=[];let stopped=false;for(const [op,start,n]of [[10,gm,20],[10,mat,16],[11,gm,20]]){for(let i=0;i<n;i++){expectedTrace.push([op,start+i,1]);if(op===(kind==='read'?10:11)&&start===p&&i===prefix){stopped=true;break;}}if(stopped)break;}
  eq(trace,expectedTrace,'ordered authority prefix');stats.fault={spec,trace,gm:inspect(gm,20).toString('hex'),payload:inspect(buf,64).toString('hex')};stats.cases++;
 }
 function cleanup(){if(!terminal){api(e,'SelectObject',[dc,old]);for(const d of [dc,dc2])eq(api(e,'DeleteDC',[d]),1,'delete DC');for(const h of fonts.slice(0,3))eq(api(e,'DeleteObject',[h]),1,'delete font');for(const p of maps)eq(api(e,'VirtualFree',[p,0,0x8000]),1,'sparse free');for(const p of blocks.reverse())eq(api(e,'HeapFree',[heap,0,p]),1,'grant free');eq(api(e,'HeapDestroy',[heap]),1,'heap destroy');for(const p of allocations.reverse())eq(e.guest_free(p),1,'ordinary free');}for(const ctx of contexts){ctx.stopAudio?.();ctx.vfs?.closeAllDiskHandles();}}
 return {e,memory,api,thread,query,matrix,providers,controls,fault,cleanup,grants};
}
async function main(){const bytes=fs.readFileSync(process.argv[2]||path.join(__dirname,'../build/wine-assembly.wasm')),module=new WebAssembly.Module(bytes);Object.assign(stats,{moduleSHA256:hash(bytes),fontSHA256:hash(outlineBytes),rasterSHA256:hash(rasterBytes),cjkSHA256:hash(cjkBytes),otherFontSHA256:hash(otherBytes),peSHA256:hash(image)});const a=await actor(module,5224);let b;try{a.controls();const fault=process.argv.find(s=>s.startsWith('--fault='));if(fault){a.fault(fault.slice(8));return;}if(process.argv.includes('--provider-probe')){a.providers();return;}if(process.argv.includes('--rotation-bitmap-probe')){a.query(a.e,{transform:4,format:1});return;}if(process.argv.includes('--bearing-probe')){a.query(a.e,{format:1});return;}if(process.argv.includes('--probe')){a.query(a.e,{font:2,format:1,layout:'shared'});return;}a.matrix();a.providers();b=await actor(module,5225);eq(a.memory.buffer.byteLength,512*1024*1024,'A512');eq(b.memory.buffer.byteLength,512*1024*1024,'B512');assert.notEqual(a.memory.buffer,b.memory.buffer);for(const c of [a,b]){for(let tid=1;tid<=16;tid++){const t=c.thread(tid);eq(c.api(t,'GetCurrentThreadId'),tid,'real TID');eq(c.api(t,'GetCurrentProcessId'),c===a?5224:5225,'PID');for(const format of [0,1,2,4,5,6])for(const w of [false,true])c.query(t,{w,font:tid%2,format,layout:'shared',cut:tid});stats.tids.push([c===a?5224:5225,tid]);}c.matrix(c.thread(16),true);stats.rejoins++;}const before=hash(new Uint8Array(a.memory.buffer));for(const format of [0,1,2,4,5,6])for(const w of [false,true])b.query(b.thread(16),{w,font:1,format,layout:'shared',dest:a.grants});eq(hash(new Uint8Array(a.memory.buffer)),before,'cross authority private memory unchanged');stats.crossAuthority=12;}finally{b?.cleanup();a.cleanup();stats.closed=true;}}
if(require.main===module)main().then(()=>console.log(JSON.stringify(stats))).catch(error=>{console.error(error.stack);console.log(JSON.stringify(stats));process.exitCode=1;});
