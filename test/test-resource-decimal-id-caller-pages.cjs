'use strict';
// Isolated actual rsrc_find_entry, real guest accessors and packed-PTE slow
// translator. The separate publicChecks also enters the canonical PE/x86 path.
// Named matching in the closure is a controlled signature boundary, not a test of
// rsrc_name_match. Directory headers stay on one mapped page. Finite mapped
// inputs only: no fault/remap/concurrency/rendering/x86/Windows parity claim.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {compile}=require('../tools/watx');
const {sourceIndex,closure,supply,form}=require('./helpers/wat-closure-fixture');
const root=path.resolve(__dirname,'..');
const sourcePath='src/10-helpers.wat';
const rawFirst='(i32.load8_u (local.get $str_wa))';
const fixedFirst=rawFirst; // Safe single byte at the initial g2w result, unchanged.
const fixedLoop='(call $gl8 (i32.add (local.get $id)\n                  (i32.mul (local.get $j) (global.get $rsrc_name_char_stride))))';
const rawLoop='(i32.load8_u (i32.add (local.get $str_wa)\n                  (i32.mul (local.get $j) (global.get $rsrc_name_char_stride))))';
function baseline(s) {
  s=s.replaceAll('(call $rsrc_initial_wa ','(call $g2w ').replaceAll('(call $computer_name_load32 ','(call $gl32 ');
  s=s.replace('(if (result i32) (call $shared_heap_address (local.get $id))\n          (then (call $gl8 (local.get $id)))\n          (else (i32.load8_u (local.get $str_wa))))',rawFirst);
  let at;while((at=s.indexOf('(call $rsrc_directory_read16 '))>=0){const f=form(s,at);s=s.slice(0,at)+'(i32.load16_u (call $g2w '+f.slice('(call $rsrc_directory_read16 '.length,-1)+'))'+s.slice(at+f.length);}

  for(const [a,b] of [[fixedLoop,rawLoop]]) {
    assert.equal(s.split(a).length,2,'unique repair anchor');s=s.replace(a,b);
  }
  return s;
}
function build({original=false,probed=false,mutate=null}={}) {
  const index=sourceIndex(),saved=index.funcs.get('$rsrc_find_entry');
  let proc=original?baseline(saved):saved;
  if(mutate){const before=proc;proc=mutate(proc);assert.notEqual(proc,before,'mutation must apply');}
  const seams=new Map([['$rsrc_name_match',`(func $rsrc_name_match (param i32 i32) (result i32)
    (call $match (local.get 0) (local.get 1)))`]]);
  const imports=['(import "test" "match" (func $match (param i32 i32) (result i32)))'];
  if(probed) {
    imports.push('(import "test" "observe" (func $observe (param i32 i32)))');
    proc=proc.replaceAll('(call $computer_name_load32 ','(call $observe_dword ').replaceAll('(call $g2w ','(call $observe_translate ')
      .replaceAll('(call $gl8 ','(call $observe_byte ')
      .replaceAll('(call $gl32 ','(call $observe_dword ')
      .replaceAll('(i32.load16_u (call $observe_translate','(call $observe_word (call $observe_translate');
    proc=proc.replaceAll('(global.set $rsrc_matched_eid (local.get $eid))','(call $observe_publish (local.get $eid))');
    // Physical original reads are observed at their original evaluation point.
    proc=proc.replace(rawFirst,'(call $observe_raw_byte (local.get $str_wa) (local.get $id))')
      .replace(rawLoop,'(call $observe_raw_byte (i32.add (local.get $str_wa) (i32.mul (local.get $j) (global.get $rsrc_name_char_stride))) (i32.add (local.get $id) (i32.mul (local.get $j) (global.get $rsrc_name_char_stride))))');
    for(const [name,kind,op] of [['translate',0,'call $g2w'],['byte',1,'call $gl8'],['word',2,'i32.load16_u'],['dword',3,'call $gl32']])
      seams.set('$observe_'+name,`(func $observe_${name} (param $a i32) (result i32) (call $observe (i32.const ${kind}) (local.get $a)) (${op} (local.get $a)))`);
    seams.set('$observe_raw_byte','(func $observe_raw_byte (param $wa i32) (param $ga i32) (result i32) (call $observe (i32.const 1) (local.get $ga)) (i32.load8_u (local.get $wa)))');
    seams.set('$observe_publish','(func $observe_publish (param $v i32) (call $observe (i32.const 4) (local.get $v)) (global.set $rsrc_matched_eid (local.get $v)))');
  }
  const names=['rsrc_find_entry','r_base','gl8','gl16','gl32','g2w','g2w_slow','shared_heap_address','guest_page_translate','rsrc_initial_wa','rsrc_directory_read16','system_filetime_read16','computer_name_load32','memory_status_load32'].map(n=>'$'+n);
  let extracted;
  try {index.funcs.set('$rsrc_find_entry',proc);extracted=closure({real:names,roots:names,seams,passthrough:[]});}
  finally {index.funcs.set('$rsrc_find_entry',saved);}
  if(probed)for(const n of ['$rsrc_initial_wa','$rsrc_directory_read16'])extracted.selected.set(n,extracted.selected.get(n).replaceAll('(call $g2w ','(call $observe_translate ').replaceAll('(i32.load16_u (local.get $wa))','(call $observe_word (local.get $wa))')); 
  const registers=fs.readFileSync(path.join(root,'src/03-registers.wat'),'utf8');
  const macro=form(registers,registers.indexOf('(defmacro (g2w-fast'));
  let wat=`${imports.join('\n')}
    (memory 128 128 shared) (export "memory" (memory 0))
    (region.declare-fixed $DIRECT_WINDOW (base 0) (size 0x100000) (align 1))
    (global $GUEST_PAGE_TABLE i32 (i32.const 0x100000))
    (global $GUEST_BASE i32 (i32.const 0x12000))
    (global $image_base (mut i32) (i32.const 0x400000))
    (global $DIB_BACKING_BASE i32 (i32.const 0x1c000000))
    ${index.globals.get('$rsrc_name_char_stride')}
    ${macro}
    ${[...seams.values(),...extracted.selected.values(),...extracted.traps.values()].join('\n')}
    (export "invoke" (func $rsrc_find_entry)) (export "translate" (func $g2w))`;
  wat+='\n'+supply(wat,{regionTop:0x800000,regionFloor:0x710000});
  const globals=[...wat.matchAll(/\(global (\$\w+)\s/g)].map(m=>m[1]);
  wat+='\n'+globals.map(n=>`(export "global:${n}" (global ${n}))`).join('\n');
  return {wat,bytes:compile(wat,new Map(),{mode:'production'}).wasmBinary,globals,
    selected:[...extracted.selected.keys()],traps:[...extracted.traps.keys()]};
}
function fixtures() {
  const cases=[];
  const strings=['#130','#0','#65535','#65536','#42949672960','#','#13x','#00130','130','', '#-1','#12/','#12:','#00000000000000000130'];
  for(const stride of [1,2])for(const text of strings) {
    for(const reverse of [false,true])for(let cut=0;cut<=text.length*stride+1;cut++)
      cases.push({stride,text,reverse,cut,layout:'split'});
    for(const layout of ['direct','contiguous'])for(const cut of [1,2,3,7])
      cases.push({stride,text,cut,layout});
  }
  // Wide mode intentionally reads only the low byte, including the terminator.
  for(const high of [0,0x23,0xff])for(const cut of [1,2,3,7,8])
    cases.push({stride:2,text:'#130',layout:'split',cut,high,reverse:true});
  for(const id of [0,1,130,65535])for(const stride of [1,2])cases.push({id,stride,layout:'direct',text:''});
  for(const layout of ['direct','split','contiguous'])for(const reverse of [false,true])
    for(const text of ['#130','#13x','ordinary'])for(const match of [0,1])
      cases.push({stride:1,text,layout,reverse,cut:2,match,alias:true});
  for(const text of ['#130','#65536','#','#13x','ordinary'])
    cases.push({stride:2,text,layout:'split',reverse:true,cut:3,match:1,alias:true,checkpoints:true});
  return cases;
}
function run(built,cases=fixtures(),probed=false) {
  let c,p,e,model,actual,expected,wantGlobals,checks,count=0,checkpoints=0;
  const base=0x20000000,dir=0x20000,dirGa=0x420000;
  const map=ga=>{
    ga>>>=0;const direct=(ga-0x400000+0x12000)>>>0;
    if(direct<0x100000)return direct;
    const page=(ga-base)>>>12;assert.ok(page<=1,'finite two-page input');
    return (c.layout==='contiguous'?0x500000+page*4096:0x500000+(c.reverse?1-page:page)*0x4000)+(ga&4095);
  };
  const values=()=>Object.fromEntries(built.globals.map(n=>[n,e['global:'+n].value]));
  const hash=a=>createHash('sha256').update(a).digest('hex');
  const check=()=>{if(c.checkpoints){assert.deepEqual({memory:hash(new Uint8Array(e.memory.buffer)),globals:values()},checks.get(actual.length),'publication checkpoint');checkpoints++;}};
  const write=(a,ga,v,n=4)=>{for(let i=0;i<n;i++)a[map(ga+i)]=(v>>>(8*i))&255;};
  const effect=a=>{if(c.alias){a[map(p)]=0x58;write(a,dirGa+24,130);}};
  e=new WebAssembly.Instance(new WebAssembly.Module(built.bytes),{test:{
    observe:(kind,a)=>{actual.push([kind,a>>>0]);check();},
    match:(ga,off)=>{actual.push(['match',ga>>>0,off>>>0]);check();effect(new Uint8Array(e.memory.buffer));return c.match??0;},
  }}).exports;
  const u=new Uint8Array(e.memory.buffer),d=new DataView(u.buffer),failures=[];
  for(c of cases) {
    count++;actual=[];expected=[];checks=new Map();u.fill(0x6d);u.fill(0,0x100000,0x500000);
    for(let page=0;page<2;page++)d.setUint32(0x100000+((base+page*4096)>>>10),
      (c.layout==='contiguous'?0x500000+page*4096:0x500000+(c.reverse?1-page:page)*0x4000)|0x800,true);
    e['global:$rsrc_name_char_stride'].value=c.stride;
    e['global:$rsrc_matched_eid'].value=0x12345678;
    e['global:$rsrc_ctx_base'].value=0;
    p=c.layout==='direct'?0x440000+(c.cut??2):base+4096-c.cut;
    // Decoys immediately following the first physical page are finite and
    // cannot accidentally reproduce the second guest page's digits or NUL.
    for(const b of [0x500000,0x504000]){u.fill(0x78,b,b+8192);u.fill(0,b+8192,b+8196);}
    for(let j=0;j<=c.text.length;j++) {
      write(u,p+j*c.stride,j<c.text.length?c.text.charCodeAt(j):0,1);
      if(c.stride===2)write(u,p+j*c.stride+1,c.high??0xd7,1);
    }
    write(u,dirGa+12,1,2);write(u,dirGa+14,4,2);
    const entries=[[0x80000040,0x80000456],[130,0x80000130],[0,0x777],[65535,0x888],[130,0x999]];
    for(let i=0;i<entries.length;i++){write(u,dirGa+16+i*8,entries[i][0]);write(u,dirGa+20+i*8,entries[i][1]);}
    model=u.slice();wantGlobals=values();
    const event=(...a)=>{expected.push(a);if(c.checkpoints)checks.set(expected.length,{memory:hash(model),globals:{...wantGlobals}});};
    const observe=(kind,a)=>{if(probed)event(kind,a>>>0);};
    const get=(ga,n,kind)=>{observe(kind,kind===2?map(ga):ga);let v=0;for(let i=0;i<n;i++)v|=model[map(ga+i)]<<(8*i);return v>>>0;};
    let id=c.id??p,want=0;
    if((id>>>0)>=65536) {
      observe(0,id);
      if(get(id,1,1)===35) {
        let digits='',valid=true;
        // Independent BigInt decimal oracle; production's bound rejects the
        // first value above 65535 before a 32-bit multiply could overflow.
        for(let j=1;;j++) {
          const ch=get((id+j*c.stride)>>>0,1,1);
          if(!ch)break;
          if(ch<48||ch>57){valid=false;break;}
          digits+=String.fromCharCode(ch);
          if(BigInt(digits)>65535n){valid=false;break;}
        }
        if(valid&&digits.length)id=Number(BigInt(digits));
      }
    }
    observe(0,dirGa+12);const named=get(dirGa+12,2,2);
    observe(0,dirGa+14);const ids=get(dirGa+14,2,2);
    for(let i=0;i<named+ids;i++) {
      const eid=get(dirGa+16+i*8,4,3),off=get(dirGa+20+i*8,4,3);
      let found=false;
      if((id>>>0)>=65536&&(eid>>>31)) {event('match',id>>>0,eid&0x7fffffff);effect(model);found=!!c.match;}
      if((id>>>0)<65536&&eid===id)found=true;
      if(found){observe(4,eid);wantGlobals.$rsrc_matched_eid=eid|0;want=off|0;break;}
    }
    try {
      assert.equal(e.invoke(dir,c.id??p),want,'return');
      assert.deepEqual(actual,expected,'original translation/read/publication order');
      assert.equal(Buffer.compare(Buffer.from(u.buffer),Buffer.from(model)),0,'whole 8MiB memory');
      assert.deepEqual(values(),wantGlobals,'all globals');
    } catch(error) {failures.push({case:{...c},error:error.message,trap:error instanceof WebAssembly.RuntimeError});}
  }
  return {cases:count,pass:count-failures.length,fail:failures.length,traps:failures.filter(x=>x.trap).length,checkpoints,examples:failures.slice(0,3)};
}
function mutations() {
  return [
    ['raw-digits',s=>s.replace(fixedLoop,rawLoop)],
    ['missing-initial-translation',s=>s.replace('(local.set $str_wa (call $rsrc_initial_wa (local.get $id)))','')],
    ['wrong-stride',s=>s.replace('(global.get $rsrc_name_char_stride)','(i32.const 1)')],
    ['wide-load',s=>s.replace(fixedFirst,'(call $gl16 (local.get $id))')],
    ['wrong-first-byte',s=>s.replace(fixedFirst,'(call $gl8 (i32.add (local.get $id) (i32.const 1)))')],
    ['wrong-digit-address',s=>s.replace('(local.set $j (i32.const 1))','(local.set $j (i32.const 2))')],
    ['wrong-radix',s=>s.replace('(i32.const 10)','(i32.const 11)')],
    ['overflow-bound',s=>s.replace('(i32.const 0xffff)','(i32.const 0xfffe)')],
    ['empty-decimal',s=>s.replace('(i32.gt_u (local.get $j) (i32.const 1))','(i32.ge_u (local.get $j) (i32.const 1))')],
    ['invalid-digit-accepted',s=>s.replace('(i32.const 0x39)','(i32.const 0x3a)')],
    ['wrong-publication',s=>s.replaceAll('(global.set $rsrc_matched_eid (local.get $eid))','(global.set $rsrc_matched_eid (i32.const 0))')],
    ['reordered-directory-counts',s=>{const a=s.indexOf('    (local.set $named '),b=s.indexOf('    (local.set $ids ',a),z=s.indexOf('    (local.set $total ',b);return s.slice(0,a)+s.slice(b,z)+s.slice(a,b)+s.slice(z);}],
  ];
}
function publicChecks(moduleFile) {
const {MiniPe}=require('./helpers/mini-pe');
const {createHostImports}=require('../lib/host-imports');
const {VirtualFS}=require('../lib/filesystem');
const {checkLoadPeEntry}=require('../lib/process-boot');
const pe=new MiniPe({imports:{'KERNEL32.dll':['VirtualAlloc','FindResourceA','FindResourceW']}});
const r=Buffer.alloc(512),w=(o,v)=>r.writeUInt32LE(v>>>0,o),h=(o,v)=>r.writeUInt16LE(v,o);
h(12,1);h(14,1);w(16,0x80000100);w(20,0x80000030);w(24,10);w(28,0x80000030);
h(0x3c,1);h(0x3e,1);w(0x40,0x80000120);w(0x44,0x80000060);w(0x48,130);w(0x4c,0x80000060);
h(0x6e,1);w(0x70,1033);w(0x74,0x80);w(0x84,4);
for(const [off,s] of [[0x100,'TEST'],[0x120,'NAME']]){h(off,s.length);[...s].forEach((c,i)=>h(off+2+i*2,c.charCodeAt(0)));}
const ra=pe.data('resources',r);pe.label('entry');pe.ret();const image=pe.build('entry');
const optional=image.readUInt32LE(0x3c)+24;
image.writeUInt32LE(ra-0x400000,optional+112);image.writeUInt32LE(512,optional+116);
// Data RVA may point into the resource blob; only HRSRC identity is tested.
const section=optional+image.readUInt16LE(optional-4);
const raw=ra-0x400000-image.readUInt32LE(section+12)+image.readUInt32LE(section+20);image.writeUInt32LE(ra-0x400000+0x180,raw+0x80);
const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
const ctx={vfs:new VirtualFS(),getMemory:()=>memory.buffer},imports=createHostImports(ctx);imports.host.memory=memory;
const moduleBytes=fs.readFileSync(moduleFile||process.env.WINE_ASSEMBLY_WASM||path.join(root,'build/wine-assembly.wasm'));
const moduleHash=createHash('sha256').update(moduleBytes).digest('hex');
const e=new WebAssembly.Instance(new WebAssembly.Module(moduleBytes),imports).exports;ctx.exports=e;
new Uint8Array(memory.buffer).set(image,e.get_staging());assert(checkLoadPeEntry(e.load_pe(image.length)));e.set_api_log(0);assert.equal(e.get_current_thread_id(),1);
const pc=e.guest_alloc(128)>>>0,stack=e.guest_alloc(512)>>>0;
const word=n=>[n&255,n>>>8&255,n>>>16&255,n>>>24];
const put=(p,b)=>b.forEach((v,i)=>e.guest_write8(p+i,v));
function api(name,args){put(pc,[...args.slice().reverse().flatMap(v=>[0x68,...word(v)]),0xff,0x15,...word(pe.iat.get(name)),0xc3]);e.invalidate_code_range(pc,128);e.guest_write32(stack+256,0);e.set_esp(stack+256);e.set_eip(pc);e.clear_yield();for(let i=0;i<32&&e.get_eip();i++)e.run(256);assert.equal(e.get_eip(),0);assert.equal(e.get_esp()>>>0,stack+260);return e.get_eax()>>>0;}
for(const a of [0x21000000,0x22000000,0x21001000])assert.equal(api('VirtualAlloc',[a,4096,0x3000,4]),a);
const direct=e.guest_alloc(32)>>>0,split=0x21000ffe;
assert.notEqual(e.guest_to_wasm(0x21001000)>>>0,(e.guest_to_wasm(0x21000000)>>>0)+4096,
 'public VirtualAlloc pages must have nonadjacent backing');
const results=[];
for(let tid=1;tid<=16;tid++){
 if(tid>1)e.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());
 assert.equal(e.get_current_thread_id(),tid,'actual guest thread ID');
for(const wide of [false,true])for(const [text,position] of [['NAME','name'],['#130','name'],['TEST','type'],['#10','type']]){
 const literal=Buffer.from(text+'\0',wide?'utf16le':'latin1');
 put(direct,literal);put(split,literal);
 const args=p=>position==='name'?[0,p,10]:[0,130,p];
 const spelling=wide?'FindResourceW':'FindResourceA';
 const control=api(spelling,args(direct)),actual=api(spelling,args(split));assert(control,'direct literal resource exists');
 for(let i=0;i<literal.length;i++){assert.equal(e.guest_read8(direct+i),literal[i],'direct caller unchanged');assert.equal(e.guest_read8(split+i),literal[i],'split caller unchanged');}
 results.push({tid,wide,text,position,control,actual,pass:actual===control});
}
}
console.log(JSON.stringify({moduleHash,publicResourceCases:results}));
assert(results.every(r=>r.pass),'public mapped caller resource contract');
return {moduleHash,cases:results.length,tids:16};
}
function main() {
  const report={variants:{},mutations:[]},cases=fixtures();
  const dir=process.env.RESOURCE_DECIMAL_EVIDENCE;
  if(dir)fs.mkdirSync(dir,{recursive:true});
  for(const original of [false,true])for(const probed of [false,true]) {
    const name=(original?'original':'fixed')+(probed?'-probed':''),b=build({original,probed}),r=run(b,cases,probed);
    report.variants[name]={...r,closure:{selected:b.selected,traps:b.traps}};
    assert.equal(r.traps,0,name);
    if(original)assert(r.fail>0,'raw digit reversion must reject mapped decimal inputs');
    else assert.equal(r.fail,0,JSON.stringify(r));
    const controls=run(b,cases.filter(c=>c.layout!=='split'),probed);
    assert.equal(controls.fail,0,JSON.stringify(controls));
    console.error(name+': '+r.pass+'/'+r.cases+' controls='+controls.pass+'/'+controls.cases);
    if(dir){fs.writeFileSync(path.join(dir,name+'.wat'),b.wat);fs.writeFileSync(path.join(dir,name+'.wasm'),b.bytes);}
  }
  for(const [name,mutate] of mutations()) {
    const r=run(build({probed:true,mutate}),cases,true);
    assert.equal(r.traps,0,'nontrapping mutant '+name);
    assert(r.fail>0,'undetected '+name);
    console.error('mutant '+name+': rejected '+r.fail+'/'+r.cases);
    report.mutations.push({name,...r});
  }
  if(dir)fs.writeFileSync(path.join(dir,'test-report.json'),JSON.stringify(report,null,2)+'\n');
  report.public=publicChecks();
  console.log(JSON.stringify(report));return report;
}
module.exports={build,run,fixtures,baseline,mutations,sourcePath,main,publicChecks};
if(require.main===module)main();
