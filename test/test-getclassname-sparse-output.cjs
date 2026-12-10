'use strict';

// Isolated production closures: public A/W handlers, registered/control lookup,
// packed PTE publication/translation, scalar stores, span staging and widening.
// Fixture seams: allocator, locks/reset/Z initialization, inactive code/watch/
// writer/GPU/fault services, and ASCII code-page decoding. No full module.
// The historical split-heap allocator seam is adversarial: it does not prove
// that today's internal heap can return an unaligned, non-affine allocation.
// Keep its failures visible, distinct from supported split caller output.
// Contracts: https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getclassnamea
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getclassnamew
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-wndclassa
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict');
const {sourceFunction} = require('./wat-source-function');
const {compile} = require('../tools/watx');
const {createWindowHost} = require('../lib/host-window');
const root = path.resolve(__dirname, '..');
const files = ['src/03-registers.wat', 'src/09a-handlers1-user.wat',
  'src/09a5b-handlers-window-late.wat', 'src/09c0-window-table.wat',
  'src/09c3-controls.wat', 'src/10-helpers.wat', 'src/01-header.wat',
  'src/07d-uop-engine.wat', 'src/13-exports.wat'];
function closure(read = p => fs.readFileSync(path.join(root, p), 'utf8')) {
  const sources = files.map(read), functions = new Map();
  const seams = {
    heap_alloc: '(param i32) (result i32)', heap_free: '(param i32)',
    host_get_window_class: '(param i32 i32 i32) (result i32)',
    lock_wnd_acquire: '', lock_wnd_release: '', wnd_slot_reset: '(param i32)',
    wnd_z_init_slot: '(param i32)', uop_win_bump: '',
    host_shared_heap: '(param i32 i32 i32 i32 i32) (result i32)',
    g2w_miss: '(param i32) (result i32)', gps_lazy_access: '(param i32 i32)',
    writer_check: '(result i32)', code_write_hit: '(param i32 i32)',
    page_watch_write_one: '(param i32)', page_watch_write: '(param i32 i32)',
    native_store_note: '(param i32 i32 i32)', invalidate_code_write: '(param i32 i32)',
    uwc_bulk_note: '(param i32 i32)', host_log_i32: '(param i32)',
    resolve_code_page: '(param i32) (result i32)',
    ansi_char_decode: '(param i32 i32 i32) (result i32)',
  };
  function add(name) {
    if (functions.has(name) || name in seams) return;
    const source = sources.find(s => s.includes('(func $' + name + ' ' ) || s.includes('(func $' + name + '\n'));
    if (!source) throw Error('Missing production dependency ' + name);
    const text = sourceFunction(source, name); functions.set(name, text);
    for (const m of text.matchAll(/\(call \$([\w]+)/g)) add(m[1]);
  }
  for (const name of ['handle_GetClassNameA', 'handle_GetClassNameW', 'guest_page_publish_range',
    'wnd_table_set', 'wnd_set_class_slot_from_name', 'class_table_register_data', 'ctrl_table_set',
    'guest_span_in', 'guest_span_writeback', 'g2w_slow']) add(name);
  // The actual macro supplies the direct-window fast path for g2w/gl8/gsN.
  const macroStart = sources[0].indexOf('(defmacro (g2w-fast');
  const macro = sources[0].slice(macroStart, sources[0].indexOf('\n  (func $g2w ', macroStart));
  // Normal-image state: production initializes both bounds to DIRECT_WINDOW's
  // end. Keep the actual declarations so g2w and span checks share that state.
  const directBounds = ['g2w_direct_end', 'g2w_hole_end'].map(name => {
    const declaration = sources[0].split('\n').find(line => line.startsWith(`  (global $${name} `));
    assert(declaration, `production declaration ${name}`);
    return declaration;
  }).join('\n');
  // PTE publication now participates in the production stable-view protocol.
  // Its unbound initial state is appropriate for this single-instance fixture;
  // retain the real protocol functions and globals rather than stubbing it.
  const publicationGlobals = sources[0].split('\n')
    .filter(line => /^  \(global \$hx_/.test(line)).join('\n');
  const diagnosticGlobals = ['virtual_leak_small_releases', 'virtual_leak_this_call',
    'selective_watch_on', 'uop_census'].map(name => {
    const declaration = sources.flatMap(source => source.split('\n'))
      .find(line => line.startsWith(`  (global $${name} `));
    assert(declaration, `production declaration ${name}`);
    return declaration;
  }).join('\n');
  const layout = sources[3].match(/\(layout WndRecord[\s\S]*?\(field state_ptr i32\)\)/)[0];
  const constants = {reg_base: 256, image_base: 0x400000, GUEST_BASE: 0x10000,
    NULL_SENTINEL: 240, GUEST_PAGE_TABLE: 0x400000, GUEST_PTE_PRESENT: 0x800,
    GUEST_PTE_PROTECT_MASK: 0x7ff, DIB_GUEST_BASE: 0x50000000,
    DIB_GUEST_CAPACITY: 0x1000, DIB_BACKING_BASE: 0x1f0000,
    CODE_PAGE_BITMAP: 0xc0000, WRITER_SESSION: 0xc3000,
    native_store_on: 0, fault_sync_epoch: 0, uwc_on: 0,
    WND_RECORDS: 0xd0000, WND_CLASS_SLOT_TABLE: 0xd1000, WND_THREAD_TABLE: 0xd2000,
    CONTROL_TABLE: 0xd3000, CLASS_RECORDS: 0xd4000, SHARED_COUNTERS: 0xd5000,
    CLASS_ATOM_BASE: 0xc000, MAX_WINDOWS: 16, MAX_CLASSES: 16, current_thread_id: 1,
    GUEST_SPAN_SCRATCH: 0x90000, GUEST_SPAN_SCRATCH_SIZE: 0x4000};
  const wat = `${Object.entries(seams).map(([n,s]) => `(import "seam" "${n}" (func $${n} ${s}))`).join('\n')}
    (memory 128 128 shared) (export "memory" (memory 0))
    (region.declare-fixed $DIRECT_WINDOW (base 0) (size 262144) (align 4096))
    (region.declare-fixed $CLASS_NAME_STRINGS (base 524288) (size 4096) (align 4096))
    (region.declare-fixed $GPS_LAZY (base 720896) (size 16) (align 8))
    (region.declare-fixed $CLASS_NAME_WIDE (base 724992) (size 16) (align 8))
    (region.declare-fixed $CLASS_SMALL_ICON (base 729088) (size 256) (align 16))
    ${directBounds}
    ${publicationGlobals}
    ${diagnosticGlobals}
    ${layout}
    ${Object.entries(constants).map(([n,v]) => `(global $${n} i32 (i32.const ${v}))`).join('\n')}
    ${Object.entries({wnd_find_hint0: -1, wnd_find_hint1: -1, gpas_why: 0,
      guest_span_cursor: 0, guest_span_overflow: 0}).map(([n,v]) => `(global $${n} (mut i32) (i32.const ${v}))`).join('\n')}
    (export "cursor" (global $guest_span_cursor))
    ${macro}
    ${sources[6].split('\n').filter(line => line.includes('(data (region.addr $CLASS_NAME_STRINGS ')).join('\n')}
    ${[...functions.values()].join('\n')}
    ${Object.entries({a:'handle_GetClassNameA', w:'handle_GetClassNameW', map:'guest_page_publish_range',
      create:'wnd_table_set', bind:'wnd_set_class_slot_from_name', register:'class_table_register_data',
      control:'ctrl_table_set', find:'wnd_table_find', translate:'g2w'}).map(([e,n]) => `(export "${e}" (func $${n}))`).join('\n')}`;
  const compiled = compile(wat, new Map(), {mode:'production'});
  assert(compiled.wasmBinary, 'tiny closure compiled');
  return {wat, bytes: compiled.wasmBinary,
    functions: Object.fromEntries(functions)};
}
function run(artifacts, read) {
  const tiny = closure(read), module = new WebAssembly.Module(tiny.bytes), cases = [];
  const check = (name, action) => {try {action(); cases.push({name,pass:true});}
    catch(error) {cases.push({name,pass:false,error:error.stack});}};
  function fixture(sparseHeap) {
    let e, allocations = 0, frees = 0, hostCalls = 0, failAllocation = false;
    const noop = () => {}, fail = () => {throw Error('Inactive fixture service invoked');};
    const seam = {heap_alloc(size) {assert(size > 0 && size <= 32768); if(failAllocation) return 0;
      allocations++; return sparseHeap ? 0x30000fff : 0x420000;},
      heap_free() {frees++;}, host_get_window_class(...args) {hostCalls++; return host(...args);},
      lock_wnd_acquire:noop, lock_wnd_release:noop, wnd_slot_reset:noop, wnd_z_init_slot:noop,
      uop_win_bump:noop, host_shared_heap:fail, g2w_miss:fail, gps_lazy_access:fail,
      writer_check:fail, code_write_hit:fail, page_watch_write_one:noop, page_watch_write:noop,
      native_store_note:fail, invalidate_code_write:noop, uwc_bulk_note:fail,
      host_log_i32(value) {throw Error(`Unexpected production diagnostic: 0x${(value >>> 0).toString(16)}`);},
      resolve_code_page:() => 1252,
      ansi_char_decode(cp,p) {const c = bytes[e.translate(p)]; assert(c < 128); return 0x10000 | c;}};
    e = new WebAssembly.Instance(module, {seam}).exports;
    const bytes = new Uint8Array(e.memory.buffer), view = new DataView(e.memory.buffer);
    const host = createWindowHost({getMemory:() => e.memory.buffer,
      renderer:{windows:{[0x20001]:{className:'HostWindow'},
        [0x20003]:{className:'H'.repeat(256)}}}}, {}).imports.get_window_class;
    for (const [guest, backing] of [[0x20000000,0x100000], [0x20001000,0x120000],
      [0x30000000,0x140000], [0x30001000,0x160000]]) {
      assert.equal(e.map(guest,4096,backing,4),1);
      assert.equal(e.translate(guest),backing,'production PTE resolves exact backing');
      assert.equal(e.translate(guest+4095),backing+4095,'whole mapped page');
    }
    for(let i=2;i<10;i++) assert.equal(e.map(0x30000000+i*4096,4096,0x180000+i*8192,4),1);
    assert.notEqual(e.translate(0x20000fff)+1, e.translate(0x20001000));
    assert.notEqual(e.translate(0x30000fff)+1, e.translate(0x30001000));
    bytes.fill(255,0xd1000,0xd1010);
    // Real class-table registration and binding, outranking Static metadata.
    bytes.set(Buffer.from('RegisteredControl\0'),0x20000);
    view.setUint32(0x21000+36,0x410000,true);
    assert(e.register(0x20000,0x21000));
    e.create(0x10001,0x401000); e.bind(0x10001,0x410000); e.control(e.find(0x10001),3,10);
    e.create(0x10002,0xffff0002); e.control(e.find(0x10002),1,11);
    return {e,bytes,view, failAllocation:() => {failAllocation=true;},
      counts:() => ({allocations,frees,hostCalls})};
  }
  for(const sparseHeap of [false,true]) for(const kind of ['a','w']) {
    check(`${kind} host oversized capacity=32768 heap=${sparseHeap}: bounded staging, all output guards`, () => {
      const {e,bytes,view,counts} = fixture(sparseHeap), out=0x21000fff, cap=32768;
      for(let i=0;i<18;i++) {assert.equal(e.map(0x21000000+i*4096,4096,0x200000+i*8192,4),1);
        bytes.fill(0xa7,0x200000+i*8192,0x202000+i*8192);}
      const width=kind==='a'?1:2, expected=Buffer.from('HostWindow\0',kind==='a'?'latin1':'utf16le');
      for(let i=-8;i<cap*width+8;i++) bytes[e.translate(out+i)]=0xcc;
      view.setUint32(272,0x430000,true); e[kind](0x20001,out,cap,0,0,0);
      assert.equal(view.getUint32(256,true),10); assert.equal(view.getUint32(272,true),0x430010);
      for(let i=-8;i<cap*width+8;i++) assert.equal(bytes[e.translate(out+i)],
        i>=0&&i<expected.length?expected[i]:0xcc,`guest byte ${i}`);
      for(let i=0;i<18;i++) for(let j=4096;j<8192;j++) assert.equal(bytes[0x200000+i*8192+j],0xa7,'physical neighbor');
      assert.equal(e.cursor.value,0); assert.equal(counts().allocations,counts().frees);
    });
  }
  for (const sparseHeap of [false,true]) for (const [hwnd,name] of [[0x10001,'RegisteredControl'],[0x10002,'Button'],[0x20001,'HostWindow'],[0x20002,''],[0x20003,'H'.repeat(256)]]) {
    for (const kind of ['a','w']) for (const offset of [4080,4094,4095]) for (const cap of new Set([-1,0,1,2,5,name.length,name.length+1,32])) {
      check(`${kind} ${name} heap=${sparseHeap?'split':'direct'} offset=${offset} cap=${cap}`, () => {
        // A failing write must not contaminate the next case's backing or PTEs.
        const f = fixture(sparseHeap), {e,bytes,view} = f;
        const width = kind === 'a' ? 1 : 2, count = cap > 0 ? Math.min(name.length,cap-1) : 0;
        const expected = cap > 0 ? Buffer.from(name.slice(0,count)+'\0',kind === 'a'?'latin1':'utf16le') : Buffer.alloc(0);
        const outputs = [];
        for (const base of [0x411000,0x20000000]) {
          const out = base+offset;
          // Guard full output neighborhood and the physical neighbor that a
          // mistaken contiguous write reaches, including the staging neighbor.
          bytes.fill(0xa7,0x100000,0x104000); bytes.fill(0xa7,0x120000,0x121000);
          bytes.fill(0xb9,0x140000,0x144000); bytes.fill(0xb9,0x160000,0x161000);
          for(let i=-8;i<cap*width+8;i++) bytes[e.translate(out+i)] = 0xcc;
          const before = bytes.slice(0x101000,0x104000), stageGuard = bytes.slice(0x141000,0x144000);
          for(let i=0;i<8;i++) view.setUint32(256+i*4,0x55000000+i,true);
          view.setUint32(272,0x430000,true);
          const old = f.counts(); e[kind](hwnd,out,cap,0,0,0);
          assert.equal(view.getUint32(256,true),count,'EAX count');
          assert.equal(view.getUint32(272,true),0x430010,'stdcall ESP+16');
          for(const i of [1,2,3,5,6,7]) assert.equal(view.getUint32(256+i*4,true),0x55000000+i,'other register');
          const actual = Buffer.from(Array.from({length:expected.length},(_,i) => bytes[e.translate(out+i)]));
          assert.deepEqual(actual,expected,'contents and terminator');
          for(let i=-8;i<cap*width+8;i++) if(i<0 || i>=expected.length) assert.equal(bytes[e.translate(out+i)],0xcc,'caller canary');
          assert.deepEqual(bytes.slice(0x101000,0x104000),before,'physical output neighbor');
          assert.deepEqual(bytes.slice(0x141000,0x144000),stageGuard,'physical stage neighbor');
          assert.equal(e.cursor.value,0,'span arena released');
          const after = f.counts(); assert.equal(after.allocations,after.frees,'heap released');
          if(cap>0) assert.equal(after.hostCalls-old.hostCalls,hwnd>=0x20001?1:0,'local lookup before host');
          outputs.push(actual);
        }
        assert.deepEqual(outputs[0],outputs[1],'contiguous vs split');
      });
    }
  }
  for(const base of [0x411000,0x20000000]) for(const cap of [1,32]) {
    check(`W allocation failure base=${base.toString(16)} cap=${cap}: initial terminator and guards`, () => {
      const {e,bytes,view,failAllocation,counts} = fixture(false), out=base+4095;
      bytes.fill(0xa7,0x101000,0x104000);
      for(let i=-4;i<cap*2+4;i++) bytes[e.translate(out+i)]=0xcc;
      const neighbor=bytes.slice(0x101000,0x104000);
      failAllocation(); view.setUint32(272,0x430000,true); e.w(0x10001,out,cap,0,0,0);
      assert.equal(view.getUint32(256,true),0); assert.equal(view.getUint32(272,true),0x430010);
      assert.equal(bytes[e.translate(out)],0); assert.equal(bytes[e.translate(out+1)],0);
      for(let i=-4;i<cap*2+4;i++) if(i<0 || i>=2) assert.equal(bytes[e.translate(out+i)],0xcc);
      assert.deepEqual(bytes.slice(0x101000,0x104000),neighbor);
      assert.deepEqual(counts(),{allocations:0,frees:0,hostCalls:0});
    });
  }
  const summary = {pass:cases.filter(c=>c.pass).length,fail:cases.filter(c=>!c.pass).length,cases};
  assert.equal(cases.length, 464, 'complete historical sparse matrix executed');
  if(artifacts) {fs.mkdirSync(artifacts,{recursive:true}); fs.writeFileSync(path.join(artifacts,'tiny.wat'),tiny.wat);
    fs.writeFileSync(path.join(artifacts,'tiny.wasm'),tiny.bytes); fs.writeFileSync(path.join(artifacts,'checks.json'),JSON.stringify(summary,null,2));}
  console.log(`GetClassName sparse output: ${summary.pass} PASS ${summary.fail} FAIL`);
  for(const c of cases.filter(c=>!c.pass).slice(0,4)) console.error(c.name+'\n'+c.error);
  return {...summary,tiny};
}
if(require.main===module) {const result=run(process.argv[2]); process.exitCode=result.fail?1:0;}
module.exports={run,closure,files};
