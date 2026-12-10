'use strict';

// Isolated verbatim production closure: public handler, packed PTE publisher,
// translator and scalar accessors. No full module/dispatcher/CPU execution. Scaffold informed by the readonly
// coordinate/OffsetRect fixtures; neither fixture is acceptance evidence here.
// Fixture relocates globals/regions; all pages are valid committed RW memory.
// Fault, shared heap, lazy GPU, code watch and writer services are inactive
// seams. This is a guest-access regression, not a Windows overflow oracle.
// Contract read before edit:
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-inflaterect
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
  const exports = {inflate:'handle_InflateRect', map:'guest_page_publish_range', translate:'g2w'};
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
    CODE_PAGE_BITMAP:0xc0000, WRITER_SESSION:0xc3000, native_store_on:0,
    fault_sync_epoch:0, eip_redirected:0,
    // Normal-image direct bounds, and production publication's never-bound mode.
    // Publication enter/leave are verbatim; any writer service use traps.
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
  const tiny = closure(read), module = new WebAssembly.Module(tiny.bytes), cases = [], specimens = [];
  const fail = () => { throw Error('Inactive fixture service invoked'); }, noop = () => {};
  const seam = {uop_win_bump:fail, host_shared_heap:fail, g2w_miss:fail,
    gps_lazy_access:fail, writer_check:fail, code_write_hit:fail,
    page_watch_write_one:noop, page_watch_write:noop, native_store_note:fail,
    invalidate_code_write:noop, hx_writer_enter:fail, hx_writer_leave:fail};
  const e = new WebAssembly.Instance(module, {seam}).exports;
  const bytes = new Uint8Array(e.memory.buffer), view = new DataView(e.memory.buffer);
  const check = (name, action) => {try {action(); cases.push({name, pass:true});}
    catch (error) {cases.push({name, pass:false, error:error.message});}};
  const mappings = [
    {name:'direct', guest:0x410000, a:0x20000, b:0x21000},
    {name:'packed-contiguous', guest:0x20000000, a:0x100000, b:0x101000},
    {name:'packed-separated', guest:0x21000000, a:0x120000, b:0x140000},
    {name:'packed-reverse', guest:0x22000000, a:0x180000, b:0x160000},
  ];
  for (const m of mappings) {
    if (m.name !== 'direct') {
      assert.equal(e.map(m.guest, 4096, m.a, 4), 1);
      assert.equal(e.map(m.guest+4096, 4096, m.b, 4), 1);
      for (let page=0; page<2; page++) assert.equal(view.getUint32(
        0x400000+((m.guest>>>12)+page)*4, true), (page?m.b:m.a)|0x804, 'real packed PTE');
    }
    assert.equal(e.translate(m.guest), m.a);
    assert.equal(e.translate(m.guest+4096), m.b);
  }
  const rects = [[1,2,31,42], [-91,-83,-17,-5], [-30,45,20,90],
    [0,0,0,0], [9,-7,9,23], [40,60,-10,-20],
    [2147483647,-2147483648,2147483646,-2147483647]];
  const shifts = [[17,29], [-17,-29], [-17,29], [17,-29],
    [0,0], [0,-19], [23,0], [2147483647,-2147483648], [1,-1]];
  // Every byte split of every LONG and all field boundaries; fully-contained
  // controls on either side, plus an aligned RECT ending at the page edge.
  const offsets = [16, 17, 18, 19, ...Array.from({length:17}, (_,i) => 4080+i)];
  for (const m of mappings) for (const offset of offsets)
    for (const rect of rects) for (const [dx,dy] of shifts) {
      const label = `${m.name} offset=${offset} rect=${rect} shift=${dx},${dy}`;
      const ranges = m.b===m.a+4096 ? [[m.a-4096,m.b+8192]] :
        [[m.a-4096,m.a+8192], [m.b-4096,m.b+8192]];
      for (const [a,b] of ranges) for (let j=a;j<b;j++) bytes[j]=(j*29+(j>>>8)+0xa7)&255;
      const physical = i => i<4096 ? m.a+i : m.b+i-4096;
      const input = Buffer.alloc(16), wanted = Buffer.alloc(16);
      for (let i=0;i<4;i++) {
        input.writeInt32LE(rect[i], i*4);
        // Wrap is the existing i32.add/sub behavior to preserve, not a claim about
        // undocumented Windows signed-overflow semantics.
        wanted.writeInt32LE((i<2 ? rect[i]-(i%2?dy:dx) : rect[i]+(i%2?dy:dx))|0, i*4);
      }
      for (let j=0;j<16;j++) bytes[physical(offset+j)]=input[j];
      const expected = ranges.map(([a,b]) => bytes.slice(a,b));
      const guestExpected = Buffer.from(Array.from({length:8192}, (_,j) => bytes[physical(j)]));
      for (let j=0;j<16;j++) {
        const p=physical(offset+j); guestExpected[offset+j]=wanted[j];
        for (let k=0;k<ranges.length;k++) if (p>=ranges[k][0] && p<ranges[k][1])
          expected[k][p-ranges[k][0]]=wanted[j];
      }
      // Real stdcall register bank plus caller return address/arguments and
      // entire surrounding guest stack page; the handler must not write it.
      for (let j=0x30000;j<0x31000;j++) bytes[j]=(j*11+57)&255;
      const esp=0x420080, stack=0x30080;
      [0x76543210,m.guest+offset,dx,dy].forEach((v,i)=>view.setUint32(stack+i*4,v,true));
      const expectedStack=bytes.slice(0x30000,0x31000), registers=[];
      for (let i=0;i<64;i++) {const v=i===4?esp:(0x55000000+i*0x103);
        registers.push(v); view.setUint32(256+i*4,v,true);}
      e.inflate(m.guest+offset,dx,dy,0xdead,0xbeef,0xfeed);
      if (rect===rects[0] && dx===17 && dy===29) {
        const actual=Buffer.from(Array.from({length:16},(_,j)=>bytes[physical(offset+j)]));
        const changes=[];
        for(let k=0;k<ranges.length;k++) for(let p=ranges[k][0];p<ranges[k][1];p++)
          if(bytes[p]!==expected[k][p-ranges[k][0]]) changes.push({physical:p,
            expected:expected[k][p-ranges[k][0]],actual:bytes[p]});
        specimens.push({mapping:m,offset,input:rect,dx,dy,
          expected:Array.from({length:4},(_,i)=>wanted.readInt32LE(i*4)),
          actual:Array.from({length:4},(_,i)=>actual.readInt32LE(i*4)),mismatchedPhysicalBytes:changes});
      }
      check(label+' BOOL/stdcall/registers/stack', () => {
        assert.equal(view.getUint32(256,true),1,'BOOL');
        assert.equal(view.getUint32(272,true),esp+16,'ESP+16 (return plus 3 args)');
        for (let i=1;i<64;i++) if (i!==4)
          assert.equal(view.getUint32(256+i*4,true),registers[i],`register bank word ${i}`);
        assert.equal(Buffer.compare(bytes.slice(0x30000,0x31000),expectedStack),0,'whole caller stack page');
      });
      check(label+' RECT', () => assert.equal(Buffer.compare(
        Buffer.from(Array.from({length:16}, (_,j) => bytes[physical(offset+j)])), wanted),0));
      check(label+' complete guest pages', () => assert.equal(Buffer.compare(
        Buffer.from(Array.from({length:8192}, (_,j) => bytes[physical(j)])),guestExpected),0));
      check(label+' complete backing and physical-neighbor canaries', () => {
        for (let k=0;k<ranges.length;k++) assert.equal(Buffer.compare(bytes.slice(...ranges[k]),expected[k]),0,`guarded range ${k}`);
      });
    }
  const groups=Object.fromEntries(mappings.map(m=>[m.name,{
    pass:cases.filter(c=>c.name.startsWith(m.name+' ')&&c.pass).length,
    fail:cases.filter(c=>c.name.startsWith(m.name+' ')&&!c.pass).length}]));
  const summary = {pass:cases.filter(c=>c.pass).length, fail:cases.filter(c=>!c.pass).length, groups, specimens, cases};
  if (artifacts) {
    fs.mkdirSync(artifacts,{recursive:true}); fs.writeFileSync(path.join(artifacts,'tiny.wat'),tiny.wat);
    fs.writeFileSync(path.join(artifacts,'tiny.wasm'),tiny.bytes);
    fs.writeFileSync(path.join(artifacts,'checks.json'),JSON.stringify(summary,null,2));
  }
  console.log(`InflateRect: ${summary.pass} PASS ${summary.fail} FAIL`);
  for (const c of cases.filter(c=>!c.pass).slice(0,4)) console.error(c.name+'\n'+c.error);
  return {...summary,tiny};
}
if (require.main===module) {const result=run(process.argv[2]);process.exitCode=result.fail?1:0;}
module.exports={run,closure,files};

