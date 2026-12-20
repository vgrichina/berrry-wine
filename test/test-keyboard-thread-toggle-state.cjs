'use strict';

// Tiny verbatim production closure. Memory, guest translation and allocation
// are explicit seams; host keyboard queries and renderer state are production.
// Microsoft Learn: SetKeyboardState, GetKeyboardState, GetKeyState.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {compile} = require('../tools/watx');
const {sourceFunction} = require('./wat-source-function');
const {createWindowHost} = require('../lib/host-window');
const {installInputHandlers} = require('../lib/renderer-input');
const root = path.resolve(__dirname, '..');
class Input {}
installInputHandlers(Input);
function closure(source = fs.readFileSync(path.join(root, 'src/09a-handlers3-sync.wat'), 'utf8')) {
  const names = [...source.matchAll(/\(func \$(input_sync_[\w]+)/g)].map(m=>m[1])
    .filter(n=>n!=='input_sync_note');
  names.push('handle_SetKeyboardState','handle_GetKeyboardState','handle_GetKeyState');
  const globals = source.split('\n').filter(l=>/^  \(global \$input_sync_/.test(l));
  const header = fs.readFileSync(path.join(root,'src/01-header.wat'),'utf8');
  const imports = ['get_keyboard_state','get_key_down_state','set_key_down_state'].map(n=>
    header.split('\n').find(l=>l.includes(`(import "host" "${n}"`)));
  assert.ok(imports.every(Boolean));
  const wat = `(import "seam" "memory" (memory 2 2 shared))
    (global $reg_base (mut i32) (i32.const 256))
    (func (export "set_reg") (param $r i32) (global.set $reg_base (local.get $r)))
    (import "seam" "gl8" (func $gl8 (param i32) (result i32)))
    (import "seam" "gs8" (func $gs8 (param i32 i32)))
    (import "seam" "alloc" (func $heap_alloc (param i32) (result i32)))
    (import "seam" "free" (func $heap_free (param i32)))
    (global $last_error (mut i32) (i32.const 0))
    ${imports.join('\n')}
    ${globals.join('\n')}
    (func $g2w (param $p i32) (result i32) (local.get $p))
    ${names.map(n=>sourceFunction(source,n)).join('\n')}
    ${names.map(n=>`(export "${n}" (func $${n}))`).join('\n')}`;
  return {wat,bytes:compile(wat,new Map(),{mode:'production'}).wasmBinary};
}
function run(extracted=closure()) {
  const module = new WebAssembly.Module(extracted.bytes);
  const memory = new WebAssembly.Memory({initial:2,maximum:2,shared:true});
  const mem = new Uint8Array(memory.buffer), dv=new DataView(memory.buffer);
  const renderer=Object.assign(new Input(),{windows:{},inputQueue:[],_physicalKeys:{}});
  const calls={set:0,snapshot:0};
  const host=createWindowHost({renderer,getMemory:()=>memory.buffer},{}).imports;
  const fixtures=[0,1].map(id=>{
    const reg=256+id*64, input=4096+id*1024,output=input+256,stage=16384+id*1024;
    let live=0,fail=false,oom=false;
    const wa=p=>p>=0x30000000 && p<0x30002000
      ? (p<0x30001000?32768+p-0x30000000:49152+p-0x30001000):p;
    const e=new WebAssembly.Instance(module,{host:{
      get_key_down_state:host.get_key_down_state,
      set_key_down_state(...a){calls.set++;host.set_key_down_state(...a);},
      get_keyboard_state(p){calls.snapshot++;if(fail){mem[p]=0x19;return 0;}return host.get_keyboard_state(p);}
    },seam:{memory,gl8:p=>mem[wa(p)],gs8:(p,v)=>{mem[wa(p)]=v;},
      alloc:n=>{assert.equal(n,511);if(oom)return 0;live++;return stage+1;},
      free:p=>{assert.equal(p,stage+1);live--;}}}).exports;
    e.set_reg(reg);
    function invoke(name,p) {
      for(let i=0;i<8;i++)dv.setUint32(reg+4*i,0x12340000+i,true);
      dv.setUint32(reg+16,2048+id*128,true);
      e[name](p,0,0,0,0,0);
      assert.equal(dv.getUint32(reg+16,true),2056+id*128);
      for(const i of [1,2,3,5,6,7])assert.equal(dv.getUint32(reg+4*i,true),0x12340000+i);
      assert.equal(live,0);
      return dv.getUint32(reg,true);
    }
    return {e,invoke,wa,input,output,mode(v){fail=v;},oom(v){oom=v;},
      set(table,p=input){table.forEach((v,i)=>{mem[wa(p+i)]=v;});
        assert.equal(invoke('handle_SetKeyboardState',p),1);
        assert.deepEqual(Array.from({length:256},(_,i)=>mem[wa(p+i)]),table);},
      snapshot(p=output){assert.equal(invoke('handle_GetKeyboardState',p),1);
        return Array.from({length:256},(_,i)=>mem[wa(p+i)]);}};
  });
  const [a,b]=fixtures,cases=[];
  function check(name,fn){try{fn();cases.push({name,pass:true});}
    catch(e){cases.push({name,pass:false,error:e.message});}}
  const toggles=[0x14,0x15,0x90,0x91];
  for(const vk of toggles)for(const value of [1,0x81,0x80,0]) {
    const table=Array(256).fill(0);table[vk]=value;table[0x41]=0x80;
    a.set(table);
    check(`VK ${vk} byte ${value}: setter/getter snapshot`,()=>assert.equal(a.snapshot()[vk],value));
    check(`VK ${vk} byte ${value}: scalar`,()=>assert.equal(a.invoke('handle_GetKeyState',vk),(value&0x80)<<8|value&1));
    check(`VK ${vk} byte ${value}: other shared-memory instance`,()=>{
      assert.equal(b.snapshot()[vk],0);assert.equal(b.invoke('handle_GetKeyState',vk),0);});
    check(`VK ${vk} byte ${value}: repeated reads and unrelated queue note`,()=>{
      a.e.input_sync_keyboard_note(0x100,0x42,0);a.e.input_sync_keyboard_note(0x101,0x42,0);
      assert.equal(a.snapshot()[vk],value);assert.equal(a.snapshot()[0x41],0x80);});
  }
  check('all toggle bits independent; sparse guest boundary and reserved input bits',()=>{
    for(let mask=0;mask<16;mask++) {
      const table=Array(256).fill(0x7e);
      toggles.forEach((vk,i)=>{table[vk]=0x7e|((mask>>i)&1);});
      a.set(table,0x30000f81);const out=a.snapshot(0x30000f81);
      toggles.forEach((vk,i)=>{assert.equal(out[vk]&0x81,(mask>>i)&1);
        assert.equal(a.invoke('handle_GetKeyState',vk),(mask>>i)&1);});
    }
  });
  check('reverse instance writes stay private',()=>{
    a.set(Array(256).fill(0));const t=Array(256).fill(0);toggles.forEach(vk=>{t[vk]=0x81;});b.set(t);
    toggles.forEach(vk=>{assert.equal(a.snapshot()[vk],0);assert.equal(b.snapshot()[vk],0x81);});
  });
  check('reset clears private low and down bits without touching other instance',()=>{
    a.set(Array(256).fill(0x81));a.e.input_sync_keyboard_reset();
    toggles.forEach(vk=>{assert.equal(a.snapshot()[vk],0);assert.equal(a.invoke('handle_GetKeyState',vk),0);
      assert.equal(b.snapshot()[vk],0x81);});
  });
  check('NULL setter preserves table',()=>{
    assert.equal(b.invoke('handle_SetKeyboardState',0),0);toggles.forEach(vk=>assert.equal(b.snapshot()[vk],0x81));
  });
  check('physical/async state and latch unaffected by setter or getter',()=>{
    assert.equal(host.queue_keyboard_input(0x14,0x3a,0,0,0),1);
    assert.equal(host.queue_keyboard_input(0x41,0x1e,0,0,0),1);
    const t=Array(256).fill(0);toggles.forEach(vk=>{t[vk]=1;});a.set(t);a.snapshot();
    assert.equal(renderer.getAsyncKeyState(0x14),0x8001);assert.equal(renderer.getAsyncKeyState(0x14),0x8000);
    assert.equal(renderer.getAsyncKeyState(0x41),0x8001);assert.equal(calls.set,0);
  });
  check('allocation and host failure preserve prior behavior/private state',()=>{
    a.oom(true);assert.equal(a.invoke('handle_GetKeyboardState',a.output),0);a.oom(false);
    mem.fill(0x55,a.output,a.output+256);a.mode(true);
    assert.equal(a.invoke('handle_GetKeyboardState',a.output),0);a.mode(false);
    assert.equal(mem[a.output],0x19);assert.ok(mem.slice(a.output+1,a.output+256).every(v=>v===0x55));
    toggles.forEach(vk=>assert.equal(a.snapshot()[vk],1));
  });
  check('mouse high bit reconciliation retained',()=>{
    renderer._mouseButtonsMask=1; // Explicit device-state seam, no retrieval.
    assert.equal(a.snapshot()[1],0x80);assert.equal(a.invoke('handle_GetKeyState',1),0x8000);
  });
  return {passed:cases.filter(c=>c.pass).length,failed:cases.filter(c=>!c.pass).length,cases};
}
if(require.main===module){const report=run();console.log(JSON.stringify(report,null,2));if(report.failed)process.exitCode=1;}
module.exports={closure,run};
