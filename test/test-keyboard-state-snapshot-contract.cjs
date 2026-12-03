'use strict';

// Small, verbatim production closure only. Heap allocation and guest page
// translation are explicit seams; host imports and renderer input publication
// are real. No full runtime, message retrieval, Windows oracle or game claim.
// Contracts: Microsoft Learn winuser Get/SetKeyboardState and GetAsyncKeyState.
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict');
const {compile} = require('../tools/watx');
const {sourceFunction} = require('./wat-source-function');
const {createWindowHost} = require('../lib/host-window');
const {installInputHandlers} = require('../lib/renderer-input');
const root = path.resolve(__dirname, '..');
class Input {}
installInputHandlers(Input);
const R = 256, INPUT = 4096, OUTPUT = 8192;
function closure(source = fs.readFileSync(path.join(root, 'src/09a-handlers3-sync.wat'), 'utf8')) {
  const names = ['input_sync_toggle_mask', 'input_sync_toggle_bit',
    'input_sync_keyboard_reset', 'input_sync_key_word', 'input_sync_key_down',
    'input_sync_key_set', 'input_sync_keyboard_note', 'input_sync_vk_mk',
    'handle_GetKeyState', 'handle_GetKeyboardState', 'handle_SetKeyboardState',
    'handle_ToAsciiEx', 'handle_ToAscii', 'handle_ToUnicode', 'handle_ToUnicodeEx'];
  const header = fs.readFileSync(path.join(root, 'src/01-header.wat'), 'utf8');
  const imports = ['get_keyboard_state', 'get_key_down_state', 'set_key_down_state'].map(n =>
    header.split('\n').find(l => l.includes(`(import "host" "${n}"`)));
  assert.ok(imports.every(Boolean));
  const funcs = Object.fromEntries(names.map(n => [n, sourceFunction(source, n)]));
  const wat = `${imports.join('\n')}
    (import "seam" "gl8" (func $gl8 (param i32) (result i32)))
    (import "seam" "gs8" (func $gs8 (param i32 i32)))
    (import "seam" "alloc" (func $heap_alloc (param i32) (result i32)))
    (import "seam" "free" (func $heap_free (param i32)))
    (memory 1) (export "memory" (memory 0))
    (global $reg_base i32 (i32.const ${R}))
    (global $last_error (mut i32) (i32.const 0))
    (global $input_sync_mk (mut i32) (i32.const 0))
    (global $input_sync_toggles (mut i32) (i32.const 0))
    ${[0,1,2,3].map(i => `(global $input_sync_keys${i} (mut i64) (i64.const 0))`).join('\n')}
    (func $g2w (param $p i32) (result i32) (local.get $p))
    ${Object.values(funcs).join('\n')}
    ${names.map(n => `(export "${n}" (func $${n}))`).join('\n')}
    (func (export "error") (result i32) (global.get $last_error))`;
  const compiled = compile(wat, new Map(), {mode:'production'});
  assert.ok(compiled.success, `Keyboard snapshot fixture compilation failed: ${compiled.error}`);
  return {wat, funcs, bytes: compiled.wasmBinary};
}
function fixture(module, renderer) {
  let e, oom = false, live = 0, hostMode = 'normal';
  const reads = [], writes = [], setters = [], snapshots = [];
  // A deliberately nonaffine adjacent guest-page boundary for gl8/gs8.
  const wa = p => p >= 0x30000000 && p < 0x30002000
    ? (p < 0x30001000 ? 16384 + p - 0x30000000 : 32768 + p - 0x30001000) : p;
  const ctx = {renderer, getMemory: () => e.memory.buffer};
  const host = createWindowHost(ctx, {}).imports;
  e = new WebAssembly.Instance(module, {host: {
    get_keyboard_state(p) {
      snapshots.push(p);
      if (hostMode === 'fail') {new Uint8Array(e.memory.buffer)[p] = 0x19; return 0;}
      return host.get_keyboard_state(p);
    },
    get_key_down_state: host.get_key_down_state,
    set_key_down_state(k,d) {setters.push([k,d]);host.set_key_down_state(k,d);}
  }, seam: {
    gl8(p) {reads.push(p);return new Uint8Array(e.memory.buffer)[wa(p)];},
    gs8(p,v) {writes.push(p);new Uint8Array(e.memory.buffer)[wa(p)] = v;},
    alloc(n) {assert.equal(n,511);if(oom)return 0;live++;return 12289;},
    free(p) {assert.equal(p,12289);live--;}
  }}).exports;
  const mem = new Uint8Array(e.memory.buffer), dv = new DataView(e.memory.buffer);
  function invoke(name, ...args) {
    for(let i=0;i<8;i++)dv.setUint32(R+i*4,0x12340000+i,true);
    dv.setUint32(R+16,2048,true);
    const stack = mem.slice(2048,2112);
    e[name](...Array.from({length:6},(_,i)=>args[i]||0));
    const pop = name==='handle_ToAscii'?24:name==='handle_ToUnicodeEx'?32:
      name.startsWith('handle_To')?28:8;
    assert.equal(dv.getUint32(R+16,true),2048+pop,'stdcall cleanup');
    for(const i of [1,2,3,5,6,7])assert.equal(dv.getUint32(R+i*4,true),0x12340000+i);
    assert.deepEqual(mem.slice(2048,2112),stack,'stack unchanged');
    assert.equal(live,0,'balanced allocation seam');
    return dv.getUint32(R,true);
  }
  return {e, mem, dv, wa, host, setters, snapshots, reads, writes, invoke,
    mode(v) {hostMode=v;}, oom(v) {oom=v;},
    table(bytes,p=INPUT) {bytes.forEach((v,i)=>{mem[wa(p+i)]=v;});return p;},
    snapshot(p=OUTPUT) {assert.equal(invoke('handle_GetKeyboardState',p),1);
      return Array.from({length:256},(_,i)=>mem[wa(p+i)]);}};
}
function run(extracted = closure(), artifacts = null) {
  const module = new WebAssembly.Module(extracted.bytes), cases = [];
  const check = (name, body) => {try {body();cases.push({name,pass:true});}
    catch(e) {cases.push({name,pass:false,error:e.message});}};
  const fresh = () => Object.assign(new Input(),{windows:{},inputQueue:[],_physicalKeys:{}});
  for(const [vk,scan,side] of [[16,0x2a,160],[17,0x1d,162],[18,0x38,164]]) {
    const r=fresh(), a=fixture(module,r), b=fixture(module,r), table=Array(256).fill(0);
    table[vk]=table[side]=0x80;
    a.table(table);a.invoke('handle_SetKeyboardState',INPUT);
    check(`modifier ${vk}: caller scalar/snapshot`,()=>{
      assert.equal(a.invoke('handle_GetKeyState',vk),0x8000);assert.equal(a.snapshot()[vk],0x80);
      assert.equal(a.snapshot()[side],0x80);
    });
    check(`modifier ${vk}: other queue stays up`,()=>{
      assert.equal(b.invoke('handle_GetKeyState',vk),0);assert.equal(b.snapshot()[vk],0);
    });
    check(`modifier ${vk}: no manufactured async down`,()=>assert.equal(r.getAsyncKeyState(vk),0));
    check(`modifier ${vk}: no renderer setter publication`,()=>assert.equal(a.setters.length,0));
    // Real synthetic system-input producer consults physical Alt before A.
    // No Get/PeekMessage code is extracted or executed here.
    check(`modifier ${vk}: subsequent A remains ordinary input`,()=>{
      assert.equal(b.host.queue_keyboard_input(0x41,0x1e,0,0,0),1);
      const event=r.inputQueue.at(-1);
      assert.equal(event.msg,0x100);assert.equal(event.lParam & 0x20000000,0);
    });
    a.table(Array(256).fill(0));a.invoke('handle_SetKeyboardState',INPUT);
    check(`modifier ${vk}: clear preserves genuine A and press latch`,()=>{
      assert.equal(r.getAsyncKeyState(0x41),0x8001);assert.equal(r.getAsyncKeyState(0x41),0x8000);
    });
    // Physical release precedes processing the queued down transition.
    r.pokeKeyDownState(vk,true,{code:vk===16?'ShiftLeft':vk===17?'ControlLeft':'AltLeft'});
    r.pokeKeyDownState(vk,false,{code:vk===16?'ShiftLeft':vk===17?'ControlLeft':'AltLeft'});
    a.e.input_sync_keyboard_note(vk===18?0x104:0x100,vk,scan<<16);
    check(`modifier ${vk}: removed down survives physical release`,()=>{
      assert.equal(a.snapshot()[vk],0x80);assert.equal(a.snapshot()[side],0x80);
      assert.equal(a.invoke('handle_GetKeyState',vk),0x8000);assert.equal(r.peekKeyDownState(vk),0);
      assert.equal(b.snapshot()[vk],0);
    });
    a.e.input_sync_keyboard_note(vk===18?0x105:0x101,vk,scan<<16);
    check(`modifier ${vk}: removed release clears snapshot`,()=>assert.equal(a.snapshot()[vk],0));
  }
  const r=fresh(), a=fixture(module,r), p=0x30000f81;
  check('all 256 high bits, nonaffine input/output, boundaries and ABI',()=>{
    const input=Array.from({length:256},(_,i)=>i);
    a.table(input,p);assert.equal(a.invoke('handle_SetKeyboardState',p),1);
    assert.deepEqual(Array.from({length:256},(_,i)=>a.mem[a.wa(p+i)]),input,'input unchanged');
    assert.deepEqual(a.reads.slice(-256),Array.from({length:256},(_,i)=>p+i));
    const out=a.snapshot(p);
    for(let i=0;i<256;i++)if(![1,2,4,5,6].includes(i)) {
      assert.equal(out[i]&0x80,input[i]&0x80,`VK ${i}`);
      assert.equal(a.invoke('handle_GetKeyState',i)&0x8000,(input[i]&0x80)<<8);
    }
    assert.deepEqual(a.writes.slice(-256),Array.from({length:256},(_,i)=>p+i));
    assert.ok(a.snapshots.every(n=>n%256===0));
  });
  check('NULL setter fails without reads/publication',()=>{
    const n=a.reads.length,s=a.setters.length;
    assert.equal(a.invoke('handle_SetKeyboardState',0),0);
    assert.equal(a.reads.length,n);assert.equal(a.setters.length,s);
  });
  check('snapshot allocation failure: no host/output, error 8',()=>{
    const n=a.snapshots.length;a.mem.fill(0x55,OUTPUT,OUTPUT+256);a.oom(true);
    assert.equal(a.invoke('handle_GetKeyboardState',OUTPUT),0);a.oom(false);
    assert.equal(a.e.error(),8);assert.equal(a.snapshots.length,n);
    assert.ok(a.mem.slice(OUTPUT,OUTPUT+256).every(v=>v===0x55));
  });
  check('host failure preserves existing prefix/suffix compatibility',()=>{
    a.mode('fail');a.mem.fill(0x55,OUTPUT,OUTPUT+256);
    assert.equal(a.invoke('handle_GetKeyboardState',OUTPUT),0);a.mode('normal');
    assert.equal(a.mem[OUTPUT],0x19);assert.ok(a.mem.slice(OUTPUT+1,OUTPUT+256).every(v=>v===0x55));
  });
  check('ToAscii/Unicode still consume supplied Shift snapshot',()=>{
    const table=Array(256).fill(0);table[16]=0x80;a.table(table);a.invoke('handle_SetKeyboardState',INPUT);
    a.snapshot();
    for(const name of ['ToAsciiEx','ToAscii','ToUnicode','ToUnicodeEx']) {
      a.mem.fill(0xcc,10000,10004);
      assert.equal(a.invoke('handle_'+name,0x41,0,OUTPUT,10000,2),1);
      assert.equal(a.dv.getUint16(10000,true),0x41);assert.equal(a.mem[10002],0xcc);
    }
  });
  const report={passed:cases.filter(c=>c.pass).length,failed:cases.filter(c=>!c.pass).length,cases};
  if(artifacts) {fs.mkdirSync(artifacts,{recursive:true});fs.writeFileSync(path.join(artifacts,'tiny.wat'),extracted.wat);
    fs.writeFileSync(path.join(artifacts,'tiny.wasm'),extracted.bytes);fs.writeFileSync(path.join(artifacts,'checks.json'),JSON.stringify(report,null,2)+'\n');}
  return report;
}
if(require.main===module) {const report=run();console.log(JSON.stringify(report,null,2));if(report.failed)process.exitCode=1;}
module.exports={closure,run};
