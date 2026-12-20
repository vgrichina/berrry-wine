'use strict';

// Microsoft Windows 3.0 SDK Reference vol. 1, GetMessage: HWND filtering,
// inclusive WORD min/max, NULL/0/0 default, nonzero message / zero WM_QUIT.
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#getmessage
// -1 HWND is NOT documented there: test existing h32 sentinel transport only.
// This tiny production-extracted adapter/bridge/finish closure deliberately
// replaces handle_GetMessageA with a HANDLER-OBSERVATION SEAM. It proves the
// adapter's actual arguments, never the handler's filtering implementation.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {sourceFunction}=require('./wat-source-function');
const {compile}=require('../tools/watx');
const root=path.resolve(__dirname,'..');
const R=256, HANDLES=4096, SEGMENTS=8192, STACK=0x14120, TOP=0x20000, TMP=0x24000;
const DC_TABLE=0x3000, DC_META=0x4000;
const DEST=0x30000+0x9abc, CS=0x370000;
const names=['win16_GetMessage','win16_getmessage_finish','win16_msg_pt_narrow',
  'win16_arg16','win16_h32','win16_h16','win16_api_key','win16_api_return',
  'win16_metafile_h32','win16_metafile_stream',
  'win16_call32_begin','win16_call32_end','win16_call32_waited'];
const signatures=[['gl16',1,1],['gl32',1,1],['gs16',2,0],['gs32',2,0],['g2w',1,1],
  ['win16_bridge_scratch_top',1,1],['win16_set_sreg',2,0],['cs_pop',0,0],['host_log_i32',1,0],
  ['win16_handle_table',0,1],['win16_handle_next_get',0,1],['win16_handle_next_set',1,0],
  ['handle_GetMessageA',6,0],['win16_dde_ask_next',0,1],['win16_dde_ask_enter',1,0],
  ['win16_mm_timer_run_due',0,1],['win16_mouse_input_start',3,1],['zero_memory',2,0],
  ['win16_msg_wparam16',2,1],['win16_msg_lparam16_cmd',3,1],['dc_apply_client_erase_clip',2,0],
  ['heap_alloc',1,1],['host_crash_unimplemented',4,0]];

function closure(){
  const src=fs.readFileSync(path.join(root,'src/09e-win16-api.wat'),'utf8');
  const loader=fs.readFileSync(path.join(root,'src/08c-ne-loader.wat'),'utf8');
  const metafile=fs.readFileSync(path.join(root,'src/10e-gdi-metafile.wat'),'utf8');
  const helpers=fs.readFileSync(path.join(root,'src/10-helpers.wat'),'utf8');
  const functions=[...names.map(n=>sourceFunction(src,n)),
    sourceFunction(metafile,'gdi_dc_meta_entry'),sourceFunction(helpers,'crash_unimplemented'),
    ...['win16_far_to_guest','win16_sel_to_index','win16_seg_base'].map(n=>sourceFunction(loader,n))].join('\n');
  const globals=[...new Set([...functions.matchAll(/\(global\.(?:get|set) \$([^\s()]+)/g)].map(m=>m[1]))];
  const values={reg_base:R,GUEST_STACK:TMP,WIN16_HANDLE_BASE:256,WIN16_HANDLE_MAX:64,
    WIN16_SEG_TABLE:SEGMENTS,WIN16_SEG_MAX:64,WIN16_SEL_MAX:128,seg_base_cs:CS,
    win16_last_module:2,win16_last_ordinal:108};
  // Keep the new h32 recording-DC guard and its metadata lookup verbatim.
  // Relocate only the table storage; use production bounds, not zero globals
  // that would make the guard unreachable. Allocation is forbidden below:
  // this dependency only looks up existing metadata (create=0).
  const bounds=fs.readFileSync(path.join(root,'src/10f-gdi-dc.wat'),'utf8')+
    fs.readFileSync(path.join(root,'src/01-header.wat'),'utf8');
  for(const name of ['GDI_DC_HANDLE_FIRST','GDI_DC_HANDLE_LIMIT','GDI_DC_SAVE_COUNT']){
    const match=bounds.match(new RegExp(`\\(global \\$${name} i32 \\(i32.const (0x[0-9a-fA-F]+|[0-9]+)\\)`));
    assert.ok(match,`production literal ${name}`);values[name]=Number(match[1]);
  }
  values.GDI_DC_SAVE_TABLE=DC_TABLE;
  const wat=`(memory 4 4 shared) (export "memory" (memory 0))
    ${signatures.map(([n,p,r])=>`(import "seam" "${n}" (func $${n} ${p?`(param ${Array(p).fill('i32').join(' ')})`:''} ${r?'(result i32)':''}))`).join('\n')}
    ${globals.map(n=>`(global $${n} (mut i32) (i32.const ${values[n]??0}))`).join('\n')}
    ${functions}
    (export "adapter" (func $win16_GetMessage))
    ${['eip','yield_reason','win16_in_call32'].map(n=>`(export "${n}" (global $${n}))`).join('\n')}`;
  const built=compile(wat,new Map(),{mode:'production'});assert.ok(built.success,built.error||built.message);
  return {wat,bytes:built.wasmBinary,functions};
}

function fixture(module,handler){
  let e,next=3,pops=0,mode='message',result=1;
  const calls=[],reads=[],snapshots=[],crashes=[];
  const dv=()=>new DataView(e.memory.buffer);
  const read=p=>dv().getUint32(p,true),write=(p,v)=>dv().setUint32(p,v,true);
  const word=(p,v)=>dv().setUint16(p,v,true);
  const snapshot=(p,n)=>Buffer.from(new Uint8Array(e.memory.buffer,p,n)).toString('hex');
  const seams={gl16:p=>{reads.push(p);return dv().getUint16(p,true);},gl32:read,gs16:word,gs32:write,g2w:p=>p,
    win16_handle_table:()=>HANDLES,win16_handle_next_get:()=>next,win16_handle_next_set:v=>{next=v;},
    win16_bridge_scratch_top:n=>{assert.equal(n,4);assert.equal(e.win16_in_call32.value,0);return TOP;},
    win16_set_sreg:(which,sel)=>{assert.equal(which,1);assert.equal(sel,0x27);assert.equal(e.win16_in_call32.value,0);},
    cs_pop:()=>{pops++;},host_log_i32:v=>assert.fail(`unexpected diagnostic ${v>>>0}`),
    win16_dde_ask_next:()=>-1,win16_dde_ask_enter:()=>assert.fail('DDE disabled'),
    win16_mm_timer_run_due:()=>0,win16_mouse_input_start:(dst,tmp,kind)=>{assert.deepEqual([dst,tmp,kind],[DEST,TMP,0]);return 0;},
    zero_memory:(p,n)=>new Uint8Array(e.memory.buffer,p,n).fill(0),
    // Narrowing policy for special handle-bearing messages is outside scope;
    // test messages use scalar params. Real finish, h16 and pt narrowing run.
    win16_msg_wparam16:(msg,wp)=>wp,win16_msg_lparam16_cmd:(msg,wp,lp)=>lp,
    dc_apply_client_erase_clip:()=>assert.fail('erase disabled'),
    heap_alloc:()=>assert.fail('handle validation must not allocate DC metadata'),
    // The extracted production crash helper calls the host then traps.
    host_crash_unimplemented:(...args)=>{crashes.push(args.map(x=>x>>>0));},
    handle_GetMessageA:(...args)=>{
      assert.equal(e.win16_in_call32.value,1);assert.equal(read(R+16),TOP-20);
      assert.equal(read(TOP-20),0);assert.equal(e.eip.value,0x123456);
      assert.equal(snapshot(STACK-4,24),snapshots.at(-1));
      calls.push(args.map(x=>x>>>0));
      let payload={message:[0x10001,0x401,0x89ab,0x12345678,0x76543210,-12,70000],result,wait:mode==='wait'?7:0};
      if(handler)payload=handler(...args);
      if(payload.message)payload.message.forEach((v,i)=>write(args[0]+4*i,v));
      write(R,payload.result);e.yield_reason.value=payload.wait||0;
      if(!payload.wait)write(R+16,read(R+16)+20);
    }};
  e=new WebAssembly.Instance(module,{seam:seams}).exports;
  write(HANDLES+4,0x10001);write(HANDLES+8,0x20001);write(HANDLES+12,0x30001);
  write(SEGMENTS+5*16,0x30000); // selector 0x2f, nonzero far offset 0x9abc
  function invoke(hwnd,min,max){
    for(let i=0;i<8;i++)write(R+i*4,0xa5a50000+i);
    write(R+16,STACK);e.eip.value=0x123456;e.yield_reason.value=0;
    word(STACK,0x4567);word(STACK+2,0x27);
    [max,min,hwnd,0x9abc,0x2f].forEach((v,i)=>word(STACK+4+i*2,v));
    new Uint8Array(e.memory.buffer,DEST-2,22).fill(0xa5);
    new Uint8Array(e.memory.buffer,TMP,28).fill(0xcc);
    const before=snapshot(STACK-4,24);snapshots.push(before);const oldPops=pops;
    e.adapter();
    assert.equal(snapshot(STACK-4,24),before,'far Pascal frame untouched');
    assert.equal(read(R+16),STACK+14,'far return plus ten argument bytes');
    assert.equal(e.eip.value,CS+0x4567);assert.equal(pops,oldPops+1);
    assert.equal(e.win16_in_call32.value,0);assert.equal(e.yield_reason.value,0);
    for(const i of [1,2,3,5,6,7])assert.equal(read(R+4*i),0xa5a50000+i,`register ${i}`);
    assert.equal(dv().getUint16(DEST-2,true),0xa5a5);assert.equal(dv().getUint16(DEST+18,true),0xa5a5);
    return {eax:read(R),msg:[dv().getUint16(DEST,true),dv().getUint16(DEST+2,true),
      dv().getUint16(DEST+4,true),read(DEST+6),read(DEST+10),
      dv().getInt16(DEST+14,true),dv().getInt16(DEST+16,true)]};
  }
  return {e,calls,reads,crashes,invoke,mode:v=>{mode=v;},result:v=>{result=v;},
    dc:(handle,stream,metadata=true)=>{
      write(HANDLES+12,handle);write(DC_TABLE,handle);
      write(DC_TABLE+4,metadata?DC_META:0);write(DC_META+44,stream);
    }};
}

function run(artifacts){
  const c=closure(),module=new WebAssembly.Module(c.bytes),cases=[];
  const check=(name,fn)=>{try{fn();cases.push({name,pass:true});}catch(e){cases.push({name,pass:false,error:e.stack});}};
  for(const [name,h,min,max,expected] of [
    ['mapped HWND A',0x101,0,0,[0x10001,0,0]],['mapped HWND B',0x102,0,0,[0x20001,0,0]],
    ['NULL exact range',0,0x113,0x113,[0,0x113,0x113]],
    ['mapped HWND range',0x102,0x100,0x120,[0x20001,0x100,0x120]],
    ['unsigned high WORD range',0x101,0x8001,0xfffe,[0x10001,0x8001,0xfffe]],
    ['max WORD 0xffff',0,0,0xffff,[0,0,0xffff]],
    ['reversed range forwarded',0,0x9000,0x100,[0,0x9000,0x100]],
    ['-1 HWND existing sentinel transport (historical meaning unverified)',0xffff,0x401,0x402,[0xffffffff,0x401,0x402]],
    ['small HWND passthrough',5,0,0,[5,0,0]],
    ['default NULL/0/0 unchanged',0,0,0,[0,0,0]],
  ])check(name,()=>{const f=fixture(module);const r=f.invoke(h,min,max);
    assert.deepEqual(f.calls[0],[TMP,...expected,0,0]);assert.equal(r.eax,1);});
  check('far MSG narrowing and exact eighteen-byte destination',()=>{const f=fixture(module);
    assert.deepEqual(f.invoke(0,0,0),{eax:1,msg:[0x101,0x401,0x89ab,0x12345678,0x76543210,-12,4464]});});
  for(const value of [0,1,0x8001,0xabcd0000,-1])check(`existing result low WORD preserved ${value}`,()=>{
    const f=fixture(module);f.result(value);assert.equal(f.invoke(0,0,0).eax,value&0xffff);});
  check('wait then fresh reentry rereads caller filters and keeps existing idle result',()=>{
    const f=fixture(module);f.mode('wait');const a=f.invoke(0x102,0x113,0x113);
    assert.deepEqual(a,{eax:1,msg:[0,0,0,0,0,0,0]});
    f.mode('message');const b=f.invoke(0x101,0x8001,0xfffe);
    assert.equal(b.eax,1);assert.deepEqual(f.calls.map(x=>x.slice(1,4)),[[0x20001,0x113,0x113],[0x10001,0x8001,0xfffe]]);
  });
  check('ordinary DC metadata and missing metadata preserve handle transport',()=>{
    for(const metadata of [false,true]){
      const f=fixture(module);f.dc(0x310001,0,metadata);f.invoke(0x103,0x401,0x402);
      assert.deepEqual(f.calls[0],[TMP,0x310001,0x401,0x402,0,0]);assert.deepEqual(f.crashes,[]);
    }
  });
  check('live recording DC traps before bridge/destination; retired stream permits reuse',()=>{
    const f=fixture(module);f.dc(0x310001,0x18000);
    assert.throws(()=>f.invoke(0x103,0x401,0x402),WebAssembly.RuntimeError);
    assert.deepEqual(f.crashes,[[0,STACK,0x123456,0xa5a50005]]);
    assert.equal(f.calls.length,0);assert.equal(f.e.win16_in_call32.value,0);
    const view=new DataView(f.e.memory.buffer);
    assert.equal(view.getUint32(R+16,true),STACK,'trap leaves caller frame in place');
    assert(new Uint8Array(f.e.memory.buffer,DEST-2,22).every(v=>v===0xa5));
    f.dc(0x310001,0);assert.equal(f.invoke(0x103,0x401,0x402).eax,1);
    assert.deepEqual(f.calls[0],[TMP,0x310001,0x401,0x402,0,0]);
  });
  check('recording metadata cannot classify a non-DC HWND as a recording DC',()=>{
    const f=fixture(module);f.dc(0x30001,0x18000);f.invoke(0x103,0x401,0x402);
    assert.deepEqual(f.calls[0],[TMP,0x30001,0x401,0x402,0,0]);assert.deepEqual(f.crashes,[]);
  });
  if(artifacts){fs.mkdirSync(artifacts,{recursive:true});fs.writeFileSync(path.join(artifacts,'closure.wat'),c.wat);
    fs.writeFileSync(path.join(artifacts,'closure.wasm'),c.bytes);fs.writeFileSync(path.join(artifacts,'cases.json'),JSON.stringify(cases,null,2)+'\n');}
  console.log(JSON.stringify(cases,null,2));assert.equal(cases.filter(x=>!x.pass).length,0,'Win16 GetMessage forwards caller filters');
}
if(require.main===module)run(process.argv[2]);
module.exports={closure,fixture,run};
