'use strict';
// Invoke the production threaded handler, with its normal dispatch return
// (steps=0). Operand bits enter in memory, never through a JS float bridge.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),a=require('node:assert/strict');
const {instrument}=require('./helpers/fpu-mem-ro-6872-fixture.cjs');
const {checkLoadPeEntry}=require('../lib/process-boot');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
async function run(file=process.env.WINE_ASSEMBLY_WASM||'build/wine-assembly.wasm',factFile='build/watx-facts.json'){
 const raw=fs.readFileSync(file),facts=JSON.parse(fs.readFileSync(factFile)),fixture=instrument(raw,facts),module=new WebAssembly.Module(fixture.bytes);
 const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true}),imports={},faults=[];let dispatches=0,executedIndexNumericOps=0;
 for(const imp of WebAssembly.Module.imports(module))(imports[imp.module]||={})[imp.name]=imp.kind==='memory'?memory:imp.name==='log_i32'?value=>{if((value>>>8)===0x6872){dispatches++;executedIndexNumericOps+=value&255;}}:imp.name==='unmapped_trace'?(addr,pc)=>faults.push([addr>>>0,pc>>>0]):imp.name==='math_log2'?Math.log2:imp.name==='math_pow2'?x=>2**x:()=>0;
 const e=new WebAssembly.Instance(module,imports).exports,m=new Uint8Array(memory.buffer),dv=new DataView(memory.buffer),G=n=>e['__ro6872g'+n],set=(n,v)=>G(n).value=v,get=n=>G(n).value;
 const pe=fs.readFileSync(path.join(__dirname,'binaries/notepad.exe'));m.set(pe,e.get_staging());a(checkLoadPeEntry(e.load_pe(pe.length)));e.set_uop(0);e.set_fault_unmapped(2);
 const guest=0xc10000,wa=e.guest_to_wasm(guest)>>>0,thread=wa+0x1000,fp=get('fpu_base'),meta=get('fpu_image_base'),mmx=get('mmx_base'),reg=get('reg_base');
 const rows=[],bits=x=>BigInt('0x'+x),hex=(at,n)=>Buffer.from(m.subarray(at,at+n)).toString('hex');
 function seed(options={}){
  faults.length=0;set('steps',0);set('eip_redirected',0);set('ip',thread);set('resume_ip',0);set('eip',0x401000);set('mmx_pend',0);set('fpu_direct',1);set('fpu_direct_on',1);set('fpu_top',0);set('fpu_tag',1);set('fpu_ext',0);set('fpu_cw',0x37f);set('fpu_sw',0);set('handler_hist_enabled',0);set('handler_hist_last',-1);set('block_budget',17);
  m.fill(0x5a,wa,wa+4096);m.fill(0,meta,meta+32);
  for(let i=0;i<8;i++){dv.setBigUint64(fp+i*8,0x4000000000000000n,true);dv.setBigUint64(mmx+i*8,0x8000000000000001n+BigInt(i),true);dv.setUint16(meta+i*2,0x3fff,true);}
  dv.setUint32(thread,0,true);dv.setUint32(reg+3*4,guest,true);dv.setBigUint64(wa,0x3fe0000000000000n,true);
  for(const [name,value]of Object.entries(options))set(name,value);
 }
 function state(){return{top:get('fpu_top'),tags:get('fpu_tag'),ext:get('fpu_ext'),cw:get('fpu_cw'),sw:get('fpu_sw'),ip:get('ip'),resume:get('resume_ip'),steps:get('steps'),budget:get('block_budget'),histLast:get('handler_hist_last'),redirect:get('eip_redirected'),eip:get('eip'),fp:hex(fp,64),mmx:hex(mmx,64),meta:hex(meta,32),operand:hex(wa,32),faults:faults.slice()};}
 function execute(label,g,r,options={},before=()=>{},expected=()=>{},base=3){
  seed(options);before();let trap=null;try{e.__ro6872((g<<8)|(r<<4)|base);}catch(error){a(error instanceof WebAssembly.RuntimeError,label);trap=error.name;}
  const result=state();expected(result,trap);rows.push({label,g,r,trap,result});return result;
 }
 const values=['4004000000000000','3ff0000000000000',null,null,'3ff8000000000000','bff8000000000000','4010000000000000','3fd0000000000000'];
 for(let r=0;r<8;r++)execute('DC literal /'+r,4,r,{},()=>{},s=>{
  if(values[r])a.equal(dv.getBigUint64(fp,true),bits(values[r]));
  a.equal(s.top,r===3?1:0);a.equal(s.tags,r===3?0:1);a.equal(s.sw,0);a.equal(s.ip,thread+4);a.equal(s.resume,thread+4);a.equal(s.steps,0);
 });
 const singles=[0,0x80000000,1,0x807fffff,0x00800000,0x7f7fffff,0x7f800000,0xff800000,0x7fc12345,0x7f800123,0xffa00001,0x3f800001];
 const doubles=['0000000000000000','8000000000000000','0000000000000001','800fffffffffffff','0010000000000000','7fefffffffffffff','7ff0000000000000','fff0000000000000','7ff8123456789abc','7ff0000000000123','fff0123456789abc','3ff0000000000001'];
 for(const [g,words]of [[0,singles],[4,doubles]])for(const word of words)for(const r of [0,1,2,3,4,5,6,7])for(const cw of [0x37f,0x27f,0x7f,0x47f,0x87f,0xc7f]){
  execute('arithmetic raw operand',g,r,{fpu_cw:cw},()=>{if(g===0)dv.setUint32(wa,word,true);else dv.setBigUint64(wa,bits(word),true);});
 }
 // FLD and FST m64 carry raw NaN payloads and signed zeros unchanged.
 for(const word of doubles){
  execute('DD FLD raw payload',5,0,{},()=>dv.setBigUint64(wa,bits(word),true),s=>{a.equal(s.top,7);a.equal(s.tags,129);a.equal(dv.getBigUint64(fp+56,true),bits(word));});
  for(const r of [2,3])execute('DD FST/P raw payload',5,r,{},()=>dv.setBigUint64(fp,bits(word),true),s=>{a.equal(dv.getBigUint64(wa,true),bits(word));a.equal(s.top,r===3?1:0);a.equal(s.tags,r===3?0:1);});
 }
 // m32 arithmetic, m32/m64 loads and stores, integer conversions, wide images,
 // division and unknown arms all stay on their original production routes.
 for(const g of [0,1,2,3,4,5,6,7])for(let r=0;r<8;r++)for(const opt of [{},{fpu_direct:0},{fpu_tag:0},{fpu_tag:255},{fpu_ext:255},{eip_redirected:1},{mmx_pend:1,fpu_direct:0}])execute('opcode/guard census control',g,r,opt);
 // Also retain the current fallback for encodings the x86 decoder never emits.
 for(let g=0;g<10;g++)for(let r=8;r<16;r++)execute('unsupported packed encoding',g,r);
 for(const [g,r]of [[0,0],[0,1],[0,3],[1,0],[1,2],[1,3],[3,0],[3,2],[3,3],[4,0],[4,1],[4,3],[5,0],[5,2],[5,3]])execute('real unmapped operand',g,r,{},()=>dv.setUint32(reg+12,0x7ff00000,true),(s,trap)=>{
  a.equal(trap,'RuntimeError');a.equal(s.top,(g===1||g===5)&&r===3?1:0,'FSTP pops before store; loads/FISTP/FCOMP have not popped at a trapping access');a.equal(s.tags,(g===1||g===5)&&r===3?0:1);
 });
 for(let base=0;base<8;base++)for(const displacement of [0,1,-1,4095,-4095,0x7fffffff,-2147483648])execute('base and displacement modular addressing',5,0,{},()=>{
  dv.setUint32(reg+base*4,(guest-displacement)>>>0,true);dv.setInt32(thread,displacement,true);
 },s=>{a.equal(s.top,7);a.equal(dv.getBigUint64(fp+56,true),0x3fe0000000000000n);a.equal(s.ip,thread+4);},base);
 for(const steps of [-1,0])for(const redirect of [0,1])execute('exhausted budget and redirect resume',5,0,{steps,eip_redirected:redirect},()=>{},s=>{a.equal(s.steps,steps);a.equal(s.budget,17);a.equal(s.resume,redirect?0:thread+4);});
 execute('next handler and history ordering',5,0,{steps:1,handler_hist_enabled:1,handler_hist_last:190,block_budget:0,branch_clock:0},()=>{
  dv.setUint32(thread+4,45,true);dv.setUint32(thread+8,0x405000,true);dv.setUint32(e.get_handler_hist_base()+45*4,0,true);
 },s=>{a.equal(s.steps,1);a.equal(s.budget,0);a.equal(s.ip,thread+12);a.equal(s.resume,0);a.equal(s.eip,0x405000);a.equal(s.histLast,45);a.equal(dv.getUint32(e.get_handler_hist_base()+45*4,true),1);});
 const rawGlobals=fixture.originalMutableGlobals.map(g=>{const value=g.type===0x7d||g.type===0x7c?e['__ro6872raw'+g.index]():e['__wrg'+g.index].value;return[g.index,typeof value==='bigint'?value.toString():Object.is(value,-0)?'-0':value];});
 const result={pass:true,cases:rows.length,rowsSHA256:sha(JSON.stringify(rows)),fullMemoryBytes:m.byteLength,fullMemorySHA256:sha(Buffer.from(m.buffer)),allRawGlobalsSHA256:sha(JSON.stringify(rawGlobals)),allRawGlobals:rawGlobals.length};
 console.log('RO6872_STATE '+JSON.stringify(result));a(dispatches>0);a.equal(executedIndexNumericOps,dispatches*fixture.numericOps);console.log(JSON.stringify({dispatches,executedIndexNumericOps,numericOpsPerDispatch:fixture.numericOps,limit:'Executed production Wasm index-expression operators, not a native instruction benchmark.'}));
 a.equal(fixture.numericOps,process.argv.includes('--allow-old-cost')?2:1,'packed dispatch must execute one index numeric operator per reached table');return result;
}
module.exports={run};
if(require.main===module)run(process.argv[2],process.argv[3]).catch(error=>{console.error(error);process.exitCode=1;});
