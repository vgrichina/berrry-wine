'use strict';

// Isolated verbatim production closure: public handler, packed PTE publisher,
// translator and scalar accessors. No full module/dispatcher/CPU execution. Scaffold informed by the readonly
// InflateRect/OffsetRect fixtures; neither fixture is acceptance evidence here.
// Fixture relocates globals/regions; all pages are valid committed RW memory.
// Fault, shared heap, lazy GPU, code watch and writer services are inactive
// seams. This is a guest-access regression, not a Windows overflow oracle.
// Contract read before edit:
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-intersectrect
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict');
const {sourceFunction} = require('./wat-source-function');
const {compile} = require('../tools/watx');
const root = path.resolve(__dirname, '..');
const files = ['src/03-registers.wat', 'src/09a-handlers4-late.wat', 'src/09a-handlers.wat', 'src/07d-uop-engine.wat'];
function closure(read = p => fs.readFileSync(path.join(root, p), 'utf8')) {
  const sources = files.map(read), functions = new Map();
  const seams = {
    host_shared_heap:'(param i32 i32 i32 i32 i32) (result i32)',
    g2w_miss:'(param i32) (result i32)', gps_lazy_access:'(param i32 i32)',
    writer_check:'(result i32)', code_write_hit:'(param i32 i32)',
    page_watch_write_one:'(param i32)', page_watch_write:'(param i32 i32)',
    native_store_note:'(param i32 i32 i32)', invalidate_code_write:'(param i32 i32)',
    hx_writer_enter:'(result i32)', hx_writer_leave:'(result i32)',
  };
  function add(name) {
    if (functions.has(name) || name in seams) return;
    const source = sources.find(s => new RegExp('\\(func \\$'+name+'[\\s(]').test(s));
    if (!source) throw Error('Missing production dependency '+name);
    const text = sourceFunction(source, name); functions.set(name, text);
    for (const match of text.matchAll(/\(call \$(\w+)/g)) add(match[1]);
  }
  const exports = {intersect:'handle_IntersectRect', map:'guest_page_publish_range', translate:'g2w'};
  // g2w_slow is a dependency of the actual g2w-fast macro; keep helper closure
  // identical in baseline/fixed even though only the fixed handler uses it.
  for (const name of [...Object.values(exports), 'gl32', 'gs32', 'g2w_slow']) add(name);
  const start = sources[0].indexOf('(defmacro (g2w-fast');
  const macro = sources[0].slice(start, sources[0].indexOf('\n  (func $g2w ', start));
  const layout = sources[2].match(/\(layout Rect[\s\S]*?\(field bottom i32\)\)/)[0];
  const constants = {reg_base:256, image_base:0x400000, GUEST_BASE:0x10000,
    NULL_SENTINEL:240, GUEST_PAGE_TABLE:0x400000, GUEST_PTE_PRESENT:0x800,
    GUEST_PTE_PROTECT_MASK:0x7ff, DIB_GUEST_BASE:0x50000000,
    DIB_GUEST_CAPACITY:0x1000, DIB_BACKING_BASE:0x1f0000,
    CODE_PAGE_BITMAP:0xc0000, WRITER_SESSION:0xc3000, UOP_WIN_EPOCH:0xc4000, native_store_on:0,
    fault_sync_epoch:0, eip_redirected:0,
    // Normal-image direct bounds; real publication in never-bound mode.
    // Writer seams trap, so publication cannot silently become a fake mapper.
    g2w_direct_end:262144, g2w_hole_end:262144, hx_control:0, hx_retired:0,
    virtual_leak_small_releases:0, virtual_leak_this_call:0,
    selective_watch_on:0, uop_census:0};
  const wat = `${Object.entries(seams).map(([n,s]) => `(import "seam" "${n}" (func $${n} ${s}))`).join('\n')}
    (memory 128 128 shared) (export "memory" (memory 0))
    (region.declare-fixed $DIRECT_WINDOW (base 0) (size 262144) (align 4096))
    (region.declare-fixed $GPS_LAZY (base 720896) (size 16) (align 8))
    ${layout}
    ${Object.entries(constants).map(([n,v]) => `(global $${n} i32 (i32.const ${v}))`).join('\n')}
    (global $hx_ticket i64 (i64.const 0))
    ${macro}
    ${[...functions.values()].join('\n')}
    ${Object.entries(exports).map(([e,n]) => `(export "${e}" (func $${n}))`).join('\n')}`;
  const compiled = compile(wat, new Map(), {mode:'production'});
  assert(compiled.wasmBinary, 'tiny closure compiled');
  return {wat, bytes:compiled.wasmBinary, functions:Object.fromEntries(functions)};
}
function run(artifacts, read) {
  const tiny=closure(read), cases=[], specimens=[];
  const fail=()=>{throw Error('Inactive fixture service invoked');}, noop=()=>{};
  const seam={host_shared_heap:fail,g2w_miss:fail,gps_lazy_access:fail,
    writer_check:fail,code_write_hit:fail,page_watch_write_one:noop,page_watch_write:noop,
    native_store_note:fail,invalidate_code_write:noop,hx_writer_enter:fail,hx_writer_leave:fail};
  const e=new WebAssembly.Instance(new WebAssembly.Module(tiny.bytes),{seam}).exports;
  const bytes=new Uint8Array(e.memory.buffer),view=new DataView(e.memory.buffer);
  const modes=['direct','packed-contiguous','packed-separated','packed-reverse'];
  const pairs=[
    [[1,2,31,42],[10,12,50,60]], [[-90,-80,-10,-5],[-60,-70,0,20]],
    [[-30,-20,20,40],[-10,5,50,60]], [[1,2,31,42],[50,60,70,80]],
    [[1,2,31,42],[31,2,50,42]], [[1,2,31,42],[1,42,31,60]],
    [[0,0,0,0],[-10,-10,10,10]], [[9,-7,9,23],[0,-20,40,40]],
    [[40,60,-10,-20],[-100,-100,100,100]],
    [[-2147483648,-2147483648,2147483647,2147483647],[-7,-9,11,13]],
    [[-100,-100,100,100],[40,60,-10,-20]],
    [[-100,-100,100,100],[9,-7,9,23]],
  ];
  // 4081..4095 covers all three byte splits of each LONG and each field edge.
  const offsets=[16,17,18,19,...Array.from({length:17},(_,i)=>4080+i)];
  const check=(name,f)=>{try{f();cases.push({name,pass:true});}catch(err){cases.push({name,pass:false,error:err.message});}};
  for(const mode of modes) {
    const maps=Array.from({length:3},(_,i)=>{
      const a=0x100000+i*0x50000;
      return {guest:mode==='direct'?0x410000+i*0x4000:0x20000000+i*0x10000,
        a:mode==='direct'?0x20000+i*0x4000:a,
        b:mode==='direct'?0x21000+i*0x4000:mode==='packed-contiguous'?a+4096:mode==='packed-separated'?a+0x20000:a-0x20000};
    });
    for(const m of maps){
      if(mode!=='direct')for(let p=0;p<2;p++){
        assert.equal(e.map(m.guest+p*4096,4096,p?m.b:m.a,4),1);
        assert.equal(view.getUint32(0x400000+((m.guest>>>12)+p)*4,true),(p?m.b:m.a)|0x804,'real packed PTE');
      }
      assert.equal(e.translate(m.guest),m.a);assert.equal(e.translate(m.guest+4096),m.b);
    }
    // Re-publication uses the real production invalidation, with no CPU active.
    assert.equal(view.getUint32(0xc4000,true),Math.max(0,modes.indexOf(mode)-1)*6,'publication epoch');
    const physical=(m,j)=>j<4096?m.a+j:m.b+j-4096;
    for(const role of ['source1','source2','destination'])for(const offset of offsets)
      for(const [pairIndex,pair] of pairs.entries())for(const alias of ['separate','source1','source2']){
        const positions=[64,64,64];positions[{source1:0,source2:1,destination:2}[role]]=offset;
        let pointers=maps.map((m,i)=>({m,offset:positions[i]}));
        if(alias!=='separate'){
          const i=alias==='source1'?0:1;
          // Destination crossing in alias cases necessarily crosses its source too.
          if(role==='destination')pointers[i].offset=offset;
          pointers[2]=pointers[i];
        }
        const label=`${mode} ${role} offset=${offset} pair=${pairIndex} alias=${alias}`;
        const ranges=maps.flatMap(m=>m.b===m.a+4096?[[m.a-4096,m.b+8192]]:
          [[m.a-4096,m.a+8192],[m.b-4096,m.b+8192]]);
        for(const [a,b] of ranges)for(let j=a;j<b;j++)bytes[j]=(j*29+(j>>>8)+0xa7)&255;
        const put=(ptr,data)=>{for(let j=0;j<data.length;j++)bytes[physical(ptr.m,ptr.offset+j)]=data[j];};
        const pack=values=>{const b=Buffer.alloc(16);values.forEach((v,i)=>b.writeInt32LE(v,i*4));return b;};
        put(pointers[0],pack(pair[0]));put(pointers[1],pack(pair[1]));
        const [a,b]=pair;
        const rect=[Math.max(a[0],b[0]),Math.max(a[1],b[1]),Math.min(a[2],b[2]),Math.min(a[3],b[3])];
        const bool=Number(rect[0]<rect[2]&&rect[1]<rect[3]),wanted=pack(bool?rect:[0,0,0,0]);
        const expected=ranges.map(([a,b])=>bytes.slice(a,b));
        const guestExpected=maps.map(m=>Buffer.from(Array.from({length:8192},(_,j)=>bytes[physical(m,j)])));
        for(let j=0;j<16;j++){
          const p=physical(pointers[2].m,pointers[2].offset+j);
          ranges.forEach(([a,b],k)=>{if(p>=a&&p<b)expected[k][p-a]=wanted[j];});
          for(let k=0;k<maps.length;k++)for(let page=0;page<2;page++){
            const base=page?maps[k].b:maps[k].a;
            if(p>=base&&p<base+4096)guestExpected[k][page*4096+p-base]=wanted[j];
          }
        }
        for(let j=0x38000;j<0x39000;j++)bytes[j]=(j*11+57)&255;
        const esp=0x428080,stack=0x38080,args=pointers.map(p=>p.m.guest+p.offset);
        [0x76543210,args[2],args[0],args[1]].forEach((v,i)=>view.setUint32(stack+i*4,v,true));
        const expectedStack=bytes.slice(0x38000,0x39000),registers=[];
        for(let i=0;i<64;i++){const v=i===4?esp:0x55000000+i*0x103;registers.push(v);view.setUint32(256+i*4,v,true);}
        e.intersect(args[2],args[0],args[1],0xdead,0xbeef,0xfeed);
        const actual=Buffer.from(Array.from({length:16},(_,j)=>bytes[physical(pointers[2].m,pointers[2].offset+j)]));
        if(pairIndex===0&&alias==='separate'&&offset===4092){
          const changes=[];ranges.forEach(([a,b],k)=>{for(let p=a;p<b;p++)if(bytes[p]!==expected[k][p-a])changes.push({physical:p,expected:expected[k][p-a],actual:bytes[p]});});
          specimens.push({mode,role,offset,pointers,args,input:pair,expected:[...wanted],actual:[...actual],mismatchedPhysicalBytes:changes});
        }
        check(label+' BOOL/ESP/registers/stack',()=>{
          assert.equal(view.getUint32(256,true),bool,'BOOL');assert.equal(view.getUint32(272,true),esp+16,'ESP');
          for(let i=1;i<64;i++)if(i!==4)assert.equal(view.getUint32(256+i*4,true),registers[i],`register ${i}`);
          assert.equal(Buffer.compare(bytes.slice(0x38000,0x39000),expectedStack),0,'whole caller stack page');
        });
        check(label+' RECT',()=>assert.equal(Buffer.compare(actual,wanted),0));
        check(label+' full guest pages',()=>maps.forEach((m,k)=>assert.equal(Buffer.compare(Buffer.from(Array.from({length:8192},(_,j)=>bytes[physical(m,j)])),guestExpected[k]),0)));
        check(label+' full backing/physical neighbor canaries',()=>ranges.forEach(([a,b],k)=>assert.equal(Buffer.compare(bytes.slice(a,b),expected[k]),0)));
      }
  }
  const groups=Object.fromEntries(modes.map(m=>[m,{pass:cases.filter(c=>c.name.startsWith(m+' ')&&c.pass).length,fail:cases.filter(c=>c.name.startsWith(m+' ')&&!c.pass).length}]));
  const summary={calls:cases.length/4,pass:cases.filter(c=>c.pass).length,fail:cases.filter(c=>!c.pass).length,groups,specimens,cases};
  if(artifacts){fs.mkdirSync(artifacts,{recursive:true});fs.writeFileSync(path.join(artifacts,'tiny.wat'),tiny.wat);fs.writeFileSync(path.join(artifacts,'tiny.wasm'),tiny.bytes);fs.writeFileSync(path.join(artifacts,'checks.json'),JSON.stringify(summary,null,2));}
  console.log(`IntersectRect: ${summary.calls} calls ${summary.pass} PASS ${summary.fail} FAIL`);
  for(const c of cases.filter(c=>!c.pass).slice(0,4))console.error(c.name+'\n'+c.error);
  return {...summary,tiny};
}
if(require.main===module){const result=run(process.argv[2]);process.exitCode=result.fail?1:0;}
module.exports={run,closure,files};
