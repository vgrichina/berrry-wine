'use strict';
// Authored public NE imports and real far Pascal callbacks, no game media.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { fixture: clientImage } = require('./test-win16-dde-progman');
const { image: mdiImage } = require('./test-win16-mdi-create');
const { neLifecycleImage } = require('./helpers/ne-lifecycle-image');
const { bootRenderHarness } = require('./render-helper');
function serverImage() {
  const b = clientImage({service:'COLLISION',topic:'TOPIC'});
  neLifecycleImage({dependencies:['DDEML','USER']}).copy(b,0x80+0x90,0x80+0x90,0x200);
  b.writeUInt16LE(2,0x80+0x1e);
  b.fill(0,0x200,0x2200);
  const c=[],rel=[],emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255);
  const push=v=>{emit(0x68);word(v);},far=o=>{emit(0x1e);push(o);};
  const mem=o=>{emit(0xff,0x36);word(o);},save=o=>{emit(0xa3);word(o);};
  const call=(o,m=1)=>{emit(0x9a);rel.push([c.length,o,m]);word(0xffff);word(0);};
  const id=()=>{push(0);mem(0x40);};
  emit(0xbb,0x34,0x12,0xbe,0x78,0x56,0xbf,0xbc,0x9a,0xbd,0xad,0x0b);
  far(0x40);emit(0x0e);push(0x800);push(0);push(0x10);push(0);push(0);call(2);save(0x22);
  id();far(0x100);push(0);call(21);save(0x44);
  id();push(0);mem(0x44);push(0);push(0);push(1);call(27);save(0x46);
  id();far(0x600);push(0);push(6);push(0);push(0);push(0);push(0);push(1);push(0);call(14);save(0x48);
  const loop=c.length;
  emit(0x8b,0xc4);save(0x20);far(0x700);push(0);push(0);push(0);call(108,2);
  emit(0x8b,0xc4);save(0x24);
  for(const [modrm,o] of [[0x1e,0x90],[0x36,0x92],[0x3e,0x94],[0x2e,0x96]]) {emit(0x89,modrm);word(o);}
  emit(0xe9);word(loop-c.length-2);
  assert(c.length<0x800);b.set(c,0x200);
  // Callback stack: return IP/CS, dwData2/1, hData, HSZ2/1, hConv,
  // format, type. Record connect/request, then return a public data handle.
  const cb=[],labels={},fix=[];
  const ce=(...v)=>cb.push(...v),label=n=>{labels[n]=cb.length;};
  const branch=(op,n)=>{ce(op,0);fix.push([cb.length-1,n]);};
  ce(0x55,0x8b,0xec,0x8b,0x46,32,0x3d,0x62,0x10);branch(0x75,'request');
  ce(0xff,6,0xa0,0,0xb8,1,0);branch(0xeb,'return');
  label('request');ce(0x3d,0xb0,0x20);branch(0x75,'execute');
  ce(0xff,6,0xa2,0,0xa1,0x48,0);branch(0xeb,'return');
  label('execute');ce(0xb8,0,0x80);
  label('return');ce(0x31,0xd2,0xc9,0xca,28,0);
  for(const [at,n] of fix){const distance=labels[n]-at-1;assert(distance>=-128&&distance<128);cb[at]=distance&255;}
  b.set(cb,0xa00);b.write('REPLY\0',0x2300+0x600,'latin1');
  b.writeUInt16LE(rel.length,0x2200);
  rel.forEach(([at,o,m],i)=>{const p=0x2202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(at,p+2);b.writeUInt16LE(m,p+4);b.writeUInt16LE(o,p+6);});
  return b;
}
function requestImage() {
  const b=clientImage({service:'COLLISION',topic:'TOPIC',type:0x20b0});
  const marker=Buffer.from([0xc7,6,0x78,0,0x0d,0x60,0xeb,0xfe]);
  const at=b.indexOf(marker,0x200);assert(at>=0&&at<0x2200);
  const c=[],rel=[],emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255);
  const push=v=>{emit(0x68);word(v);},mem=o=>{emit(0xff,0x36);word(o);};
  // Public DdeGetData reads the actual callback answer, after disconnect.
  push(0);mem(0x54);emit(0x1e);push(0x900);push(0);push(6);push(0);push(0);
  emit(0x9a);rel.push(c.length);word(0xffff);word(0);emit(0xa3,0xa8,0);
  for(const [modrm,o] of [[0x0e,0xb0],[0x1e,0xb2],[0x06,0xb4],[0x16,0xb6],[0x26,0xb8],[0x2e,0xba]]){emit(0x8c,modrm);word(o);}
  emit(...marker);b.set(c,0x1200);b[at]=0xe9;b.writeInt16LE(0x1200-at-3,at+1);
  let count=b.readUInt16LE(0x2200);for(const off of rel){const p=0x2202+count++*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(0x1000+off,p+2);b.writeUInt16LE(1,p+4);b.writeUInt16LE(16,p+6);}b.writeUInt16LE(count,0x2200);
  b.fill(0xa5,0x2300+0x8fc,0x2300+0x910);
  return b;
}
function mdiHookImage() {
  const b=mdiImage('SendMessage'),rel=[];
  const marker=Buffer.from([0xc7,6,0x30,0,1,0]),at=b.indexOf(marker,0x200);
  assert(at>=0&&at<0x1200);
  const setup=[],emit=(...v)=>setup.push(...v),word=v=>emit(v&255,v>>>8&255),push=v=>{emit(0x68);word(v);};
  emit(...marker);push(4);emit(0x0e);push(0xe00);push(0);push(0);emit(0x9a);rel.push([0xe80+setup.length,291]);word(0xffff);word(0);
  emit(0xe9);word(at+6-0x200-(0xe80+setup.length+2));
  b.set(setup,0x1080);b[at]=0xe9;b.writeInt16LE(0x1080-at-3,at+1);
  // Guest WH_CALLWNDPROC observes only MDI NCCREATE's actual far return.
  const hook=[0x55,0x8b,0xec,0x06,0x56,0x8b,0x76,6,0x8e,0x46,8,
    0x26,0x81,0x7c,6,0x81,0,0x75,23,
    0xff,6,0x42,0,0x8b,0x46,2,0xa3,0x44,0,0x8b,0x46,4,0xa3,0x46,0,
    0x26,0x8b,0x44,8,0xa3,0x48,0,
    0x5e,0x07,0xc9,0x31,0xc0,0x31,0xd2,0xca,8,0];
  b.set(hook,0x1000);
  const done=Buffer.from([0xc7,6,0x7e,0,0x0d,0x60,0xeb,0xfe]),end=b.indexOf(done,0x200);assert(end>=0&&end<0x1000);
  const finish=[0x0e,0x68,0,0x0e,0x9a,0xff,0xff,0,0,0xa3,0x4a,0,...done];
  rel.push([0xf00+5,292]);b.set(finish,0x1100);b[end]=0xe9;b.writeInt16LE(0x1100-end-3,end+1);
  let count=b.readUInt16LE(0x1200);for(const [off,ordinal]of rel){const p=0x1202+count++*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(off,p+2);b.writeUInt16LE(1,p+4);b.writeUInt16LE(ordinal,p+6);}b.writeUInt16LE(count,0x1200);
  return b;
}
function recordMdiReturn(b) {
  const callback=b.readUInt16LE(0x205),at=0x200+callback;
  assert.deepEqual([...b.subarray(at,at+3)],[0x55,0x8b,0xec]);
  // Preserve the original prologue and observe NCCREATE's real return frame.
  const c=[0x55,0x8b,0xec,0x81,0x7e,12,0x81,0,0x75,12,
    0x8b,0x46,2,0xa3,0x7c,0,0x8b,0x46,4,0xa3,0x4e,0,0xe9,0,0];
  const stub=0xd00;c[c.length-2]=(callback+3-stub-c.length)&255;c[c.length-1]=(callback+3-stub-c.length)>>>8&255;
  b.set(c,0x200+stub);b[at]=0xe9;b.writeInt16LE(stub-callback-3,at+1);return b;
}
async function boot(module,b,wire,frames) {
  let h;
  h=await bootRenderHarness({prebuiltModule:module,fonts:'none',extraHostOverrides:{
    real_time_ms:()=>1,net_link_open:()=>1,
    net_frame_send:(p,n)=>{const f=Buffer.from(new Uint8Array(h.memory.buffer,p,n));frames.push(f);wire.peer.push(f);return 1;},
    net_frame_peek:(p,cap)=>{const f=wire[0];if(!f)return 0;assert(f.length<=cap);new Uint8Array(h.memory.buffer,p,f.length).set(f);return f.length;},
    net_frame_commit:()=>{wire.shift();},
  }});
  const e=h.exports;new Uint8Array(h.memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length)>0);
  const d=e.win16_seg_base_of(3),w=o=>e.guest_read8(d+o)|(e.guest_read8(d+o+1)<<8);
  const selectors=['cs','ds','es','ss'].map(n=>e['get_sreg_'+n]());
  const stack=e.win16_seg_base_of(selectors[3]>>>3);
  for(const off of [0xf000,0xff00])for(let i=0;i<16;i++)e.guest_write8(stack+off+i,0xa5);
  for(const [n,v] of Object.entries({ebx:0x12340000,esi:0x23450000,edi:0x34560000,ebp:0x45670000}))e['set_'+n](v);
  return {...h,w,data:d,stack,selectors};
}
async function run(bytes) {
  const module=bytes instanceof WebAssembly.Module?bytes:new WebAssembly.Module(bytes);
  const a=[],b=[],sent=[];a.peer=b;b.peer=a;
  const s=await boot(module,serverImage(),a,sent);
  let c;
  try {
    for(let i=0;i<80;i++){s.exports.clear_yield();s.exports.run(1);}
    assert.equal(s.w(0x22),0,'public server DdeInitialize');assert.equal(s.w(0x46),1,'public service registration');assert(s.w(0x48),'public callback reply data handle');
    c=await boot(module,requestImage(),b,sent);
    s.exports.set_vlan_local_ip(0x0a000001);c.exports.set_vlan_local_ip(0x0a000002);
    for(let i=0;i<800&&c.w(0x78)!==0x600d;i++) {
      for(const h of [s,c]) {h.exports.clear_yield();try {h.exports.run(1);} catch(error) {assert.fail('public DDE pump routing must complete without entering MDI continuation: '+error.message);}}
    }
    assert.equal(c.w(0x78),0x600d,'public DDE pump routing completes caller '+JSON.stringify({server:[s.w(0xa0),s.w(0xa2)],client:[c.w(0x24),c.w(0x54)],frames:sent.map(f=>[f.readUInt32LE(4),f.subarray(28).toString('hex')]),eip:[s.exports.get_eip(),c.exports.get_eip()]} ));
    assert(c.w(0x24),'public connect returns a conversation');assert.equal(c.w(0x26),0);
    assert.equal(c.w(0xa8),6,'public DdeGetData reply length');
    assert.deepEqual(Array.from({length:6},(_,i)=>c.exports.guest_read8(c.data+0x900+i)),[82,69,80,76,89,0],'public reply bytes');
    for(const off of [0x8fc,0x906])for(let i=0;i<(off===0x8fc?4:10);i++)assert.equal(c.exports.guest_read8(c.data+off+i),0xa5,'reply buffer perimeter');
    assert.deepEqual([0xb0,0xb2,0xb4,0xb6,0xb8,0xba].map(c.w),[...c.selectors,0,0],'client selectors survive public pump');
    for(const [n,v] of Object.entries({ebx:0x12341234,esi:0x23455678,edi:0x34569abc,ebp:0x45670bad}))assert.equal(c.exports['get_'+n]()>>>0,v,'full preserved '+n);
    for(const h of [s,c])for(const off of [0xf000,0xff00])for(let i=0;i<16;i++)assert.equal(h.exports.guest_read8(h.stack+off+i),0xa5,'far stack perimeter');
    assert(c.w(0x54),'public request returns callback data handle');assert.equal(c.w(0x56),0);
    assert.equal(s.w(0xa0),1,'real far CONNECT callback');assert.equal(s.w(0xa2),1,'real far REQUEST callback');
    assert(sent.some(f=>f.readUInt32LE(4)===5&&f.subarray(28).equals(Buffer.from('REPLY\0'))),'real callback reply payload');
    assert.deepEqual([0x20,0x28,0x72].map(c.w),[0xff00,0xff00,0xff00],'client Pascal stack');
    assert.equal(s.w(0x20),s.w(0x24),'server callback/pump Pascal stack');
    for(const h of [s,c])assert.deepEqual([0x90,0x92,0x94,0x96].map(h.w),[0x1234,0x5678,0x9abc,0x0bad],'preserved callback registers');
    assert.equal(c.w(0x70),1,'public disconnect');assert.equal(c.w(0x74),0,'retired conversation rejects transaction');
  } finally {s.hostCtx.stopAudio?.();c?.hostCtx.stopAudio?.();}
  for(const hook of [false,true]) {
  const h=await bootRenderHarness({prebuiltModule:module,fonts:'none'});
  try {
    const e=h.exports,f=recordMdiReturn(hook?mdiHookImage():mdiImage('SendMessage'));new Uint8Array(h.memory.buffer).set(f,e.get_staging());assert(e.load_ne(f.length));
    const d=e.win16_seg_base_of(3),w=o=>e.guest_read8(d+o)|(e.guest_read8(d+o+1)<<8);
    for(let i=0;i<200&&w(0x7e)!==0x600d;i++){e.clear_yield();e.run(100);}
    assert.equal(w(0x7e),0x600d);assert(w(8),'MDI continuation returns child HWND');assert.equal(w(0x28),1,'public IsWindow child');assert.equal(w(0x2a),w(6),'public GetParent client');assert.equal(w(0x72),w(8),'public active MDI child');assert.equal(w(0x78),0,'public destroy retires child');assert.equal(w(0x24),w(0x26),'MDI Pascal stack');
    assert.equal(w(0x7c),0xfff0,'actual MDI far callback continuation');assert.equal(w(0x4e),e.win16_thunk_sel(),'actual MDI return selector');
    if(hook){assert.equal(w(0x42),1,'MDI NCCREATE filter once');assert.equal(w(0x44),0xff6c,'distinct retained MDI hook continuation');assert.equal(w(0x46),e.win16_thunk_sel());assert.equal(w(0x48),w(8),'hook sees same child');assert.equal(w(0x4a),1,'public hook removal');}
  } finally {h.hostCtx.stopAudio?.();}
  }
  console.log('PASS public NE DDE pump/connect/request/far callback reply and MDI child continuation');
}
if(require.main===module)run(require('./compile-src').compileSrcWasm(undefined,{tailCalls:!process.argv.includes('--compat')})).catch(e=>{console.error(e);process.exitCode=1;});
module.exports={run,serverImage};
