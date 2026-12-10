'use strict';

// Verbatim public handler and production packed PTE/translation/scalar closure.
// Relocated fixture regions; valid committed RW pages only. Inactive services
// trap if called, except write-observer hooks with no active observers.
// No dispatcher/CPU, invalid-pointer, partial-overlap or Windows oracle claim.
// Contract: https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-copyrect
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict');
const {sourceFunction} = require('./wat-source-function');
const {compile} = require('../tools/watx');
const root = path.resolve(__dirname, '..');
const files = ['src/03-registers.wat', 'src/09a-handlers4-late.wat', 'src/09a-handlers.wat'];
function closure(read = p => fs.readFileSync(path.join(root, p), 'utf8')) {
  const sources = files.map(read), functions = new Map();
  const seams = {
    uop_win_bump:'', host_shared_heap:'(param i32 i32 i32 i32 i32) (result i32)',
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
  const exports = {copy:'handle_CopyRect', map:'guest_page_publish_range', translate:'g2w'};
  // Keep the baseline/fixed helper closure identical; g2w-fast calls g2w_slow.
  for (const name of [...Object.values(exports), 'gl32', 'gs32', 'g2w_slow']) add(name);
  const start = sources[0].indexOf('(defmacro (g2w-fast');
  const macro = sources[0].slice(start, sources[0].indexOf('\n  (func $g2w ', start));
  const layout = sources[2].match(/\(layout Rect[\s\S]*?\(field bottom i32\)\)/)[0];
  const constants = {reg_base:256, image_base:0x400000, GUEST_BASE:0x10000,
    NULL_SENTINEL:240, GUEST_PAGE_TABLE:0x400000, GUEST_PTE_PRESENT:0x800,
    GUEST_PTE_PROTECT_MASK:0x7ff, DIB_GUEST_BASE:0x50000000,
    DIB_GUEST_CAPACITY:0x1000, DIB_BACKING_BASE:0x3f0000,
    CODE_PAGE_BITMAP:0xc0000, WRITER_SESSION:0xc3000, native_store_on:0,
    fault_sync_epoch:0, eip_redirected:0,
    // Normal-image direct bounds, and the real publisher's never-bound mode.
    // Publication enter/leave remain production functions; writer seams trap.
    g2w_direct_end:524288, g2w_hole_end:524288, hx_control:0, hx_retired:0,
    virtual_leak_small_releases:0, virtual_leak_this_call:0,
    selective_watch_on:0, uop_census:0};
  const wat = `${Object.entries(seams).map(([n,s]) => `(import "seam" "${n}" (func $${n} ${s}))`).join('\n')}
    (memory 128 128 shared) (export "memory" (memory 0))
    (region.declare-fixed $DIRECT_WINDOW (base 0) (size 524288) (align 4096))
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
  const tiny = closure(read), module = new WebAssembly.Module(tiny.bytes), cases = [], witnesses = [];
  const fail = () => { throw Error('Inactive fixture service invoked'); }, noop = () => {};
  const seam = {uop_win_bump:fail, host_shared_heap:fail, g2w_miss:fail,
    gps_lazy_access:fail, writer_check:fail, code_write_hit:fail,
    page_watch_write_one:noop, page_watch_write:noop, native_store_note:fail,
    invalidate_code_write:noop, hx_writer_enter:fail, hx_writer_leave:fail};
  const e = new WebAssembly.Instance(module, {seam}).exports;
  const bytes = new Uint8Array(e.memory.buffer), view = new DataView(e.memory.buffer);
  function mapping(name, guest, a, b) {
    if (name !== 'direct') {
      assert.equal(e.map(guest,4096,a,4),1);
      assert.equal(e.map(guest+4096,4096,b,4),1);
      for (let page=0;page<2;page++) assert.equal(view.getUint32(
        0x400000+((guest>>>12)+page)*4,true),(page?b:a)|0x804,'real packed PTE');
    }
    assert.equal(e.translate(guest),a); assert.equal(e.translate(guest+4096),b);
    const ranges = b===a+4096 ? [[a-4096,b+8192]] : [[a-4096,a+8192],[b-4096,b+8192]];
    return {name,guest,a,b,ranges,physical:i=>i<4096?a+i:b+i-4096};
  }
  const sources = [mapping('direct',0x410000,0x20000,0x21000),
    mapping('packed-contiguous',0x20000000,0x100000,0x101000),
    mapping('packed-separated',0x21000000,0x120000,0x140000),
    mapping('packed-reverse',0x22000000,0x180000,0x160000)];
  const destinations = [mapping('direct',0x430000,0x40000,0x41000),
    mapping('packed-contiguous',0x30000000,0x200000,0x201000),
    mapping('packed-separated',0x31000000,0x220000,0x240000),
    mapping('packed-reverse',0x32000000,0x280000,0x260000)];
  const rects = [[1,2,31,42],[-91,-83,-17,-5],[-30,45,20,90],
    [0,0,0,0],[9,-7,9,23],[40,60,-10,-20],
    [2147483647,-2147483648,2147483646,-2147483647]];
  // All three byte splits within each of the four LONGs, all field edges,
  // aligned ending/starting controls, and a fully contained control.
  const offsets = [16,...Array.from({length:17},(_,i)=>4080+i)];
  const kinds = ['BOOL/ESP/registers/stack','RECT','complete guest pages','physical-neighbor canaries'];
  const groups = {}, totals = {pass:0,fail:0};
  const pattern = Buffer.from(Array.from({length:0x4000},(_,j)=>(j*29+(j>>>8)+0xa7)&255));
  function invoke(s,d,so,ds,rect,same) {
    const name = `${s.name}->${d.name} src=${so} dst=${ds} rect=${rect}${same?' same-pointer':''}`;
    const maps = same?[s]:[s,d], ranges=maps.flatMap(m=>m.ranges);
    for (const [a,b] of ranges) bytes.set(pattern.subarray(0,b-a),a);
    const wanted=Buffer.alloc(16);
    rect.forEach((v,i)=>wanted.writeInt32LE(v,i*4));
    for (let j=0;j<16;j++) bytes[s.physical(so+j)]=wanted[j];
    const physicalExpected=ranges.map(([a,b])=>bytes.slice(a,b));
    const guestExpected=maps.map(m=>Buffer.from(Array.from({length:8192},(_,j)=>bytes[m.physical(j)])));
    for (let j=0;j<16;j++) {
      const p=d.physical(ds+j); guestExpected[same?0:1][ds+j]=wanted[j];
      for (let k=0;k<ranges.length;k++) if (p>=ranges[k][0]&&p<ranges[k][1])
        physicalExpected[k][p-ranges[k][0]]=wanted[j];
    }
    for (let j=0x60000;j<0x61000;j++) bytes[j]=(j*11+57)&255;
    const esp=0x450080, stack=0x60080;
    [0x76543210,d.guest+ds,s.guest+so].forEach((v,i)=>view.setUint32(stack+i*4,v,true));
    const expectedStack=bytes.slice(0x60000,0x61000), registers=[];
    for (let i=0;i<64;i++) {const v=i===4?esp:(0x55000000+i*0x103);
      registers.push(v);view.setUint32(256+i*4,v,true);}
    e.copy(d.guest+ds,s.guest+so,0xdead,0xbeef,0xabcd,0xfeed);
    const checks=[],errors={};
    function check(i,action) {
      try {action();checks[i]=true;} catch(error) {checks[i]=false;errors[kinds[i]]=error.message;}
      totals[checks[i]?'pass':'fail']++;
      for (const key of [s.name+'->'+d.name,kinds[i],same?'same-pointer':'distinct-pointers']) {
        groups[key]??={pass:0,fail:0};groups[key][checks[i]?'pass':'fail']++;
      }
    }
    check(0,()=>{
      assert.equal(view.getUint32(256,true),1,'BOOL');
      assert.equal(view.getUint32(272,true),esp+12,'ESP+12 (return plus two args)');
      for (let i=1;i<64;i++) if (i!==4) assert.equal(view.getUint32(256+i*4,true),registers[i],`register bank word ${i}`);
      assert.equal(Buffer.compare(bytes.slice(0x60000,0x61000),expectedStack),0,'whole caller stack page');
    });
    check(1,()=>assert.equal(Buffer.compare(Buffer.from(Array.from({length:16},(_,j)=>bytes[d.physical(ds+j)])),wanted),0));
    check(2,()=>maps.forEach((m,k)=>assert.equal(Buffer.compare(Buffer.from(
      Array.from({length:8192},(_,j)=>bytes[m.physical(j)])),guestExpected[k]),0,`guest pages ${k}`)));
    check(3,()=>ranges.forEach(([a,b],k)=>assert.equal(Buffer.compare(bytes.slice(a,b),physicalExpected[k]),0,`guarded physical range ${k}`)));
    cases.push({name,checks,...(Object.keys(errors).length?{errors}:{})});
    if (!same && rect===rects[0] && ((s.name==='packed-separated'&&d.name==='direct'&&so===4092&&ds===16)||
      (s.name==='direct'&&d.name==='packed-separated'&&so===16&&ds===4092))) {
      const changed=[];
      for(let k=0;k<ranges.length;k++) for(let p=ranges[k][0];p<ranges[k][1];p++)
        if(bytes[p]!==physicalExpected[k][p-ranges[k][0]]) changed.push({physical:p,actual:bytes[p],expected:physicalExpected[k][p-ranges[k][0]]});
      witnesses.push({name,sourceGuest:s.guest+so,destinationGuest:d.guest+ds,
        sourceBacking:[s.a,s.b],destinationBacking:[d.a,d.b],checks,changed,
        actualDestination:Array.from({length:16},(_,j)=>bytes[d.physical(ds+j)]),expectedDestination:[...wanted]});
    }
  }
  for (const s of sources) for (const d of destinations) for (const so of offsets)
    for (const ds of offsets) for (const rect of rects) invoke(s,d,so,ds,rect,false);
  for (const m of sources) for (const offset of offsets) for (const rect of rects) invoke(m,m,offset,offset,rect,true);
  const summary={...totals,calls:cases.length,groups,cases,witnesses};
  if (artifacts) {
    fs.mkdirSync(artifacts,{recursive:true});fs.writeFileSync(path.join(artifacts,'tiny.wat'),tiny.wat);
    fs.writeFileSync(path.join(artifacts,'tiny.wasm'),tiny.bytes);
    fs.writeFileSync(path.join(artifacts,'checks.json'),JSON.stringify(summary));
  }
  console.log(`CopyRect: ${summary.pass} PASS ${summary.fail} FAIL (${summary.calls} calls)`);
  for (const c of cases.filter(c=>c.checks.includes(false)).slice(0,4)) console.error(c.name+'\n'+JSON.stringify(c.errors));
  return {...summary,tiny};
}
if (require.main===module) {const result=run(process.argv[2]);process.exitCode=result.fail?1:0;}
module.exports={run,closure,files};
