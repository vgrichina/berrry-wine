'use strict';

// Verbatim production registry + enumeration closure. Guest callback frames and
// CACA002B routing are real WAT; JS simulates stdcall callback return/EAX. No
// x86 callback execution, Windows reference, locks, scheduler or concurrent
// registry mutation is claimed. Addresses and lifecycle setup are fixtures.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {sourceFunction} = require('./wat-source-function');
const {compile} = require('../tools/watx');
const root = path.resolve(__dirname, '..');
const R = 256, S = 2048, W = 4096, T = 5100, O = 5200, CB = 0x401000, RET = 0x402000, THUNK = 0x7501000;
const A = 0x10001, B = A + 1, C = A + 2, D = A + 3, E = A + 4, F = A + 5;
const hash = s => crypto.createHash('sha256').update(s).digest('hex');

function closure() {
  const late = fs.readFileSync(path.join(root, 'src/09a5b-handlers-window-late.wat'), 'utf8');
  const registry = fs.readFileSync(path.join(root, 'src/09c0-window-table.wat'), 'utf8');
  const header = fs.readFileSync(path.join(root, 'src/01-header.wat'), 'utf8');
  const controls = fs.readFileSync(path.join(root, 'src/09c3-controls.wat'), 'utf8');
  const dispatch = fs.readFileSync(path.join(root, 'src/09b-dispatch.wat'), 'utf8');
  const functions = [];
  for (const n of ['handle_EnumWindows', 'handle_EnumThreadWindows', 'handle_EnumChildWindows',
    'enum_child_is_descendant', 'enum_child_finish', 'enum_child_dispatch', 'enum_child_continue', 'enum_window_walk_begin',
    ...(late.includes('(func $enum_window_walk_begin_mode ') ? ['enum_window_walk_begin_mode'] : [])])
    functions.push([n, sourceFunction(late, n)]);
  for (const n of ['wnd_record_addr', 'wnd_table_find', 'wnd_table_set', 'wnd_thread_addr', 'wnd_get_thread',
    'wnd_get_parent', 'wnd_get_style', 'wnd_set_parent', 'wnd_set_style', 'wnd_set_owner', 'wnd_get_owner', 'wnd_is_child'])
    functions.push([n, sourceFunction(registry, n)]);
  functions.push(['wnd_slot_hwnd', sourceFunction(controls, 'wnd_slot_hwnd')]);
  const arm = dispatch.match(/\(if \(i32.eq \(local.get \$name_rva\) \(i32.const 0xCACA002B\)\)[\s\S]*?\(return\)\)\)/)[0];
  const globals = header.match(/\(global \$enum_child_[^\n]+/g).join('\n');
  const hints = ['wnd_find_hint0', 'wnd_find_hint1'].map(n =>
    registry.match(new RegExp(`\\(global \\$${n} \\(mut i32\\) \\(i32.const -1\\)\\)`))[0]).join('\n');
  const layout = registry.match(/\(layout WndRecord[\s\S]*?\(field state_ptr i32\)\)/)[0];
  const wat = `(import "seam" "noop" (func $lock_wnd_acquire))
    (import "seam" "noop" (func $lock_wnd_release))
    (import "seam" "slot" (func $wnd_slot_reset (param i32)))
    (import "seam" "slot" (func $wnd_z_init_slot (param i32)))
    (import "seam" "noop" (func $gdi_refresh_window_dc_system_clips))
    (memory 1 1 shared) (export "memory" (memory 0)) ${layout} ${globals} ${hints}
    (global $reg_base i32 (i32.const ${R})) (global $MAX_WINDOWS i32 (i32.const 8))
    (global $WND_RECORDS i32 (i32.const ${W})) (global $WND_THREAD_TABLE i32 (i32.const ${T}))
    (global $OWNER_TABLE i32 (i32.const ${O}))
    (global $current_thread_id (mut i32) (i32.const 99)) (export "current" (global $current_thread_id))
    (global $eip (mut i32) (i32.const 0)) (export "eip" (global $eip))
    (global $steps (mut i32) (i32.const 0)) (export "steps" (global $steps))
    (export "depth" (global $enum_child_depth)) (export "slot" (global $enum_child_slot))
    (export "parent" (global $enum_child_parent)) (export "callback" (global $enum_child_cb))
    (export "payload" (global $enum_child_lparam)) (export "ret" (global $enum_child_ret))
    (func $gl32 (param $p i32) (result i32) (i32.load (local.get $p)))
    (func $gs32 (param $p i32) (param $v i32) (i32.store (local.get $p) (local.get $v)))
    ;; Foreign desktop imports are outside this local-only extracted fixture.
    ;; A snapshot request has no foreign rows; allocating/freeing or dispatching
    ;; one here is a fixture error. Whole-module tests cover those paths.
    (func $host_get_window_info (param i32 i32) (result i32) (i32.const 0))
    (func $host_is_child (param i32 i32) (result i32) (unreachable))
    (func $heap_free (param i32) (unreachable))
    (func $wnd_lookup_live (param $h i32) (result i32)
      (i32.ge_s (call $wnd_table_find (local.get $h)) (i32.const 0)))
    (func $wnd_lookup_retired (param i32) (result i32) (i32.const 0))
    ${functions.map(([, s]) => s).join('\n')}
    (func (export "stride") (result i32) (size-of WndRecord))
    (func (export "route") (param $name_rva i32) ${arm} (unreachable))
    (func (export "init") (global.set $enum_child_thunk (i32.const ${THUNK})))
    ${[['thread','handle_EnumThreadWindows'],['windows','handle_EnumWindows'],['child','handle_EnumChildWindows'],
      ['set','wnd_table_set'],['find','wnd_table_find'],['owner','wnd_get_thread'],['style','wnd_set_style'],
      ['setParent','wnd_set_parent'],['setOwner','wnd_set_owner'],['getOwner','wnd_get_owner']]
      .map(([e,n]) => `(export "${e}" (func $${n}))`).join('\n')}`;
  return {wat, bytes: compile(wat, new Map(), {mode: 'production'}).wasmBinary,
    hashes: Object.fromEntries([...functions, ['continuation-arm', arm], ['globals', globals], ['layout', layout]].map(([n,s]) => [n,hash(s)]))};
}

function fixture(module) {
  const e = new WebAssembly.Instance(module, {seam: {noop() {}, slot() {}}}).exports;
  e.init(); const view = new DataView(e.memory.buffer);
  const read = p => view.getUint32(p, true), write = (p,v) => view.setUint32(p,v,true);
  function create(h, tid, style = 0, parent = 0, owner = 0) {
    e.current.value = tid; e.set(h, 0); assert.equal(e.owner(h) >>> 0, tid >>> 0);
    e.style(h, style); e.setParent(h, parent); e.setOwner(h, owner); e.current.value = 99;
  }
  function seed() {
    create(A, 7, 0x10000000); create(B, 16); create(C, 7, 0x40000000, A);
    create(D, 7, 0x80000000, 0, A); create(E, 7); create(F, 16, 0x40000000, C);
    assert.equal(e.getOwner(D), A); // Owned top-level popup, separate owner table.
  }
  let registryBefore;
  function start(kind, id, payload = 0x87654321, callback = CB, incomingEax = 0xa0000000) {
    registryBefore = Buffer.from(e.memory.buffer.slice(W, O + 32));
    for (let i=0;i<32;i+=4) write(R+i, 0xa0000000+i);
    write(R+16,S); write(S,RET); write(S-64,0xdeadbeef); write(S+16,0xf00dcafe);
    write(R,incomingEax);
    e.steps.value=123;
    if (kind==='windows') e.windows(callback,payload,0,0,0,0);
    else e[kind](id,callback,payload,0,0,0);
  }
  function finish(kind, payload = 0x87654321, stop = 0, hook, callbackValue = 0x80000002) {
    const seen=[]; let safety=0;
    while ((e.eip.value >>> 0) === CB) {
      assert.ok(++safety<=8, 'finite walk');
      const esp=read(R+16); assert.equal(read(esp),THUNK); assert.equal(read(esp+8),payload>>>0);
      assert.equal(esp,S+(kind==='windows'?12:16)-36-12,'callback below invocation spill');
      assert.deepEqual(Array.from({length:9},(_,i)=>read(esp+12+i*4)),Array(9).fill(0),'saved outer walk state'); assert.equal(e.steps.value,0);
      const hwnd=read(esp+4); seen.push(hwnd);
      if(hook) hook(seen.length,hwnd);
      // Simulated x86 RET 8: pop the real production callback frame, publish EAX.
      write(R+16,esp+12); write(R,stop===seen.length ? 0 : callbackValue);
      e.route(0xCACA002B);
    }
    assert.equal(e.eip.value,RET); assert.equal(read(R+16),S+(kind==='windows'?12:16));
    assert.equal(e.depth.value,0); assert.equal(read(S-64),0xdeadbeef); assert.equal(read(S+16),0xf00dcafe);
    assert.deepEqual(Buffer.from(e.memory.buffer.slice(W, O + 32)),registryBefore);
    for(const i of [4,8,12,20,24,28]) assert.equal(read(R+i),0xa0000000+i);
    return {seen,result:read(R)};
  }
  return {e,read,write,create,seed,start,finish};
}

function run(artifacts) {
  const c=closure(), module=new WebAssembly.Module(c.bytes), cases=[];
  const check=(name,fn)=>{try {fn();cases.push({name,pass:true});}catch(error){cases.push({name,pass:false,error:error.stack});}};
  const all=[A,B,D,E];
  // Every run checks production frame args, EIP, ESP, steps, non-EAX registers,
  // stack sentinels, registry bytes, and completion/reset of the active mode.
  for(const payload of [0,1,0x80000000,0xffffffff]) for(const value of [1,2,0x80000000,0xffffffff])
    for(const stop of [0,1,2,4,5])check('windows payload='+payload+' callback='+value+' stop='+stop,()=>{
      const f=fixture(module);f.seed();f.start('windows',0,payload);
      assert.deepEqual(f.finish('windows',payload,stop,undefined,value),
        {seen:stop?all.slice(0,stop):all,result:stop>0&&stop<=all.length?0:1});
    });
  for(const incoming of [0,1,0xffffffff])check('empty windows succeeds incoming EAX='+incoming,()=>{
    const f=fixture(module);f.start('windows',0,undefined,undefined,incoming);
    assert.deepEqual(f.finish('windows'),{seen:[],result:1});
  });
  check('nonempty registry with no top-level match succeeds',()=>{
    const f=fixture(module);f.create(A,7,0x40000000,B);f.create(B,7,0x40000000,C);
    f.start('windows',0,undefined,undefined,0);assert.deepEqual(f.finish('windows'),{seen:[],result:1});
  });
  check('holes and final table slot callback FALSE remain failure',()=>{
    const f=fixture(module);for(let n=0;n<8;n++)f.create(A+n,7);
    f.write(W,0);f.write(W+3*f.e.stride(),0);f.start('windows',0);
    assert.deepEqual(f.finish('windows',undefined,6),{seen:[B,C,E,F,A+6,A+7],result:0});
  });
  for(const kind of ['child','thread']) for(const stop of [0,1,2,3,4])check(kind+' compatibility stop='+stop,()=>{
    const f=fixture(module);f.seed();f.start(kind,kind==='thread'?7:A);
    const seen=kind==='thread'?[A,D,E]:[C,F];
    const result=kind==='thread'&&stop>0&&stop<=seen.length?0:1;
    assert.deepEqual(f.finish(kind,undefined,stop),{seen:stop?seen.slice(0,stop):seen,result});
  });
  for(const stop of [0,1,2,4])check('NULL-parent child top-level selection legacy unused result stop='+stop,()=>{
    const f=fixture(module);f.seed();f.start('child',0);
    assert.deepEqual(f.finish('child',undefined,stop),{seen:stop?all.slice(0,stop):all,result:1});
  });
  // Child API's return value is documented as unused, including the NULL-parent
  // equivalence. Pin its existing value as compatibility, not a Windows claim.
  for(const kind of ['child','thread'])check(kind+' empty compatibility',()=>{
    const f=fixture(module);f.start(kind,7);assert.deepEqual(f.finish(kind),{seen:[],result:kind==='thread'?0:1});
  });
  for(const tid of [7,16,99,0,0x80000002])check('thread creator filter '+tid,()=>{
    const f=fixture(module);f.seed();f.create(A+6,0x80000002);f.start('thread',tid);
    const seen=tid===7?[A,D,E]:tid===16?[B]:tid===0x80000002?[A+6]:[];
    assert.deepEqual(f.finish('thread'),{seen,result:seen.length?1:0});
  });
  check('thread excludes WS_CHILD with NULL parent',()=>{
    const f=fixture(module);f.create(A,7,0x40000000);f.start('thread',7);
    assert.deepEqual(f.finish('thread'),{seen:[],result:0});
  });
  check('registry creator survives update and changes on retirement/reuse',()=>{
    const f=fixture(module);f.create(A,7);f.e.current.value=16;f.e.set(A,0x401001);
    f.start('thread',7);assert.deepEqual(f.finish('thread'),{seen:[A],result:1});
    f.write(W+f.e.find(A)*f.e.stride(),0);f.create(A,16);f.start('thread',7);
    assert.deepEqual(f.finish('thread'),{seen:[],result:0});
    f.start('thread',16);assert.deepEqual(f.finish('thread'),{seen:[A],result:1});
  });
  for(const outer of ['windows','thread','child'])for(const inner of ['windows','thread','child'])
    for(const stop of [0,1])check('nested independent outer='+outer+' inner='+inner+' stop='+stop,()=>{
      const f=fixture(module);f.seed();f.start(outer,outer==='thread'?7:A);
      const r=f.finish(outer,undefined,stop,(n)=>{
        if(n!==1)return;
        const keys=['depth','slot','parent','callback','payload','ret'];
        const state=keys.map(k=>f.e[k].value),esp=f.read(R+16);
        const saved=Buffer.from(f.e.memory.buffer.slice(esp,esp+16)),nested=1500;
        f.write(nested,0x403000);f.write(R+16,nested);
        if(inner==='windows')f.e.windows(CB,3,0,0,0,0);else f.e[inner](16,CB,3,0,0,0);
        const nestedSeen=[];
        while((f.e.eip.value>>>0)===CB){
          assert(nestedSeen.length<8,'bounded nested walk');
          const sp=f.read(R+16);assert.equal(f.read(sp),THUNK);assert.equal(f.read(sp+8),3);
          nestedSeen.push(f.read(sp+4));f.write(R+16,sp+12);f.write(R,0x80000002);f.e.route(0xCACA002B);
        }
        assert.deepEqual(nestedSeen,inner==='thread'?[B]:inner==='windows'?all:[]);
        assert.equal(f.e.eip.value,0x403000);assert.equal(f.read(R+16),nested+(inner==='windows'?12:16));
        assert.equal(f.read(R),inner==='thread'&&nestedSeen.length===0?0:1);
        assert.deepEqual(keys.map(k=>f.e[k].value),state);
        assert.deepEqual(Buffer.from(f.e.memory.buffer.slice(esp,esp+16)),saved);
        f.write(R+16,esp);f.e.eip.value=CB;
      });
      const seen=outer==='windows'?all:outer==='thread'?[A,D,E]:[C,F];
      assert.deepEqual(r,{seen:stop?seen.slice(0,stop):seen,result:stop&&outer!=='child'?0:1});
    });
  check('repeated mixed calls including stopped, empty, NULL-parent and thread walks',()=>{
    const f=fixture(module);f.seed();
    for(let n=0;n<3;n++)for(const [kind,id,stop,seen,result] of [
      ['windows',0,1,[A],0],['child',A,1,[C],1],['thread',16,0,[B],1],
      ['windows',0,0,all,1],['thread',99,0,[],0],['child',0,0,all,1],
      ['windows',0,4,all,0],['thread',7,1,[A],0],['child',A,0,[C,F],1]]) {
      f.start(kind,id);assert.deepEqual(f.finish(kind,undefined,stop),{seen,result});
    }
  });
  for(const kind of ['windows','thread','child'])check(kind+' NULL callback compatibility seam',()=>{
    const f=fixture(module);f.seed();f.start(kind,7,0,0);
    // The literal NULL-callback guard returns 1 for every mode. This is an
    // emulator compatibility check, not an outcome promised by Windows.
    assert.equal(f.read(R),1);assert.equal(f.e.eip.value,RET);
    assert.equal(f.e.depth.value,0);assert.equal(f.read(R+16),S+(kind==='windows'?12:16));
  });
  const summary={passed:cases.filter(c=>c.pass).length,failed:cases.filter(c=>!c.pass).length,hashes:c.hashes,cases};
  if(artifacts){fs.mkdirSync(artifacts,{recursive:true});fs.writeFileSync(path.join(artifacts,'closure.wat'),c.wat);
    fs.writeFileSync(path.join(artifacts,'closure.wasm'),c.bytes);fs.writeFileSync(path.join(artifacts,'cases.json'),JSON.stringify(summary,null,2)+'\n');}
  console.log(JSON.stringify(summary,null,2));assert.equal(summary.failed,0,'EnumWindows production tiny closure');
}
if(require.main===module)run(process.argv[2]);
module.exports={closure,run};
