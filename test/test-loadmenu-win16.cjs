'use strict';
// Supplement to the whole-module PE guest suite: compile the actual Win16
// LoadMenu bridge, handle map and shared LoadMenu helper. NE lookup, address
// mapping, segment restoration and allocator are explicit fixture seams.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {sourceFunction}=require('./wat-source-function');
const {compile}=require('../tools/watx');
const root=path.resolve(__dirname,'..'),R=256,SP=0x2000,TOP=0x3000,H=0x4000;
function run(){
  const files={
    '09e-win16-api.wat':['win16_LoadMenu','win16_res_arg','win16_arg16','win16_api_key','win16_call32_begin','win16_call32_end','win16_call32_waited','win16_api_return','win16_h16'],
    '09c5-menu.wat':['handle_LoadMenuA','menu_load_handle'],
  };
  const functions=Object.entries(files).flatMap(([f,ns])=>{const s=fs.readFileSync(path.join(root,'src',f),'utf8');return ns.map(n=>sourceFunction(s,n))}).join('\n');
  const sig={gl16:[1,1],gl8:[1,1],gs32:[2,0],g2w:[1,1],win16_far_to_guest:[2,1],
    win16_bridge_scratch_top:[1,1],win16_set_sreg:[2,0],cs_pop:[0,0],host_log_i32:[1,0],
    win16_handle_table:[0,1],win16_handle_next_get:[0,1],win16_handle_next_set:[1,0],
    win16_find_resource:[2,1],win16_find_resource_ex:[3,1],push_rsrc_ctx:[1,0],pop_rsrc_ctx:[0,0],
    find_resource:[2,1],find_resource_w:[2,1],menu_resource_key_remember:[1,0]};
  const globals=[...new Set([...functions.matchAll(/\(global\.(?:get|set) \$([^\s()]+)/g)].map(m=>m[1]))];
  const values={reg_base:R,code16:1,seg_base_cs:0x10000,WIN16_HANDLE_BASE:256,WIN16_HANDLE_MAX:64};
  const wat=`(memory 2) (export "memory" (memory 0))
    ${Object.entries(sig).map(([n,[p,r]])=>`(import "seam" "${n}" (func $${n} ${p?'(param '+Array(p).fill('i32').join(' ')+')':''} ${r?'(result i32)':''}))`).join('\n')}
    ${globals.map(n=>`(global $${n} (mut i32) (i32.const ${values[n]??0})) (export "g_${n}" (global $${n}))`).join('\n')}
    ${functions} (export "adapter" (func $win16_LoadMenu))`;
  const c=compile(wat,new Map(),{mode:'production'});assert(c.success,c.error||c.message);
  const module=new WebAssembly.Module(c.wasmBinary);let count=0;
  for(const named of [false,true])for(const found of [false,true]){
    let e,next=0,pops=0;const lookups=[],keys=[];
    const dv=()=>new DataView(e.memory.buffer),rd=p=>dv().getUint32(p,true),wr=(p,v)=>dv().setUint32(p,v,true),word=(p,v)=>dv().setUint16(p,v,true);
    const seam=Object.fromEntries(Object.keys(sig).map(n=>[n,()=>assert.fail('unexpected seam '+n)]));
    Object.assign(seam,{gl16:p=>dv().getUint16(p,true),gl8:p=>dv().getUint8(p),gs32:wr,g2w:p=>p,
      win16_far_to_guest:(s,o)=>{assert.equal(s,0x17);return 0x18000+o},
      win16_bridge_scratch_top:n=>{assert.equal(n,2);return TOP},win16_set_sreg:(s,v)=>{assert.equal(s,1);assert.equal(v,0x27)},cs_pop:()=>pops++,
      win16_handle_table:()=>H,win16_handle_next_get:()=>next,win16_handle_next_set:n=>{next=n},
      win16_find_resource:(t,id)=>{assert.equal(t,4);assert.equal(id,301);lookups.push('ordinal');return found?0x9000:0},
      win16_find_resource_ex:(t,id,p)=>{assert.equal(t,4);assert.equal(id,0);assert.equal(p,0x18040);lookups.push('name');return found?0x9000:0},
      menu_resource_key_remember:key=>keys.push(key)});
    e=new WebAssembly.Instance(module,{seam}).exports;
    for(let i=0;i<8;i++)wr(R+4*i,0xa5100000+i);wr(R+16,SP);
    word(SP,0x1234);word(SP+2,0x27);word(SP+4,named?0x40:301);word(SP+6,named?0x17:0);word(SP+8,0);
    new Uint8Array(e.memory.buffer,0x18040,5).set(Buffer.from('TEST\0'));
    const frame=Buffer.from(e.memory.buffer,SP,10).toString('hex');e.adapter();
    assert.equal(rd(R),found?257:0,'actual bridge narrows NULL without a handle-map allocation');
    assert.equal(next,found?1:0);if(found)assert.equal(rd(H+4),named?0x18040:0xbe012d);
    assert.deepEqual(keys,found?[named?0x18040:301]:[]);assert.deepEqual(lookups,[named?'name':'ordinal']);
    assert.equal(rd(R+16),SP+10,'far return plus Pascal arguments');assert.equal(e.g_eip.value,0x11234);
    assert.equal(e.g_win16_in_call32.value,0);assert.equal(pops,1);assert.equal(rd(TOP-12),0);
    assert.equal(Buffer.from(e.memory.buffer,SP,10).toString('hex'),frame);
    for(const i of [1,2,3,5,6,7])assert.equal(rd(R+4*i),0xa5100000+i);
    count++;console.log('PASS Win16 LoadMenu '+(named?'name':'ordinal')+' '+(found?'found':'missing'));
  }
  console.log('PASS '+count+' actual Win16 bridge/handle-map cases');
}
if(require.main===module)run();module.exports={run};
