'use strict';
// Public Winsock thunks and real x86 stdcall frames; no game/network assets.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {MiniPe} = require('./helpers/mini-pe');
const {bootRenderHarness} = require('./render-helper');
const {checkLoadPeEntry} = require('../lib/process-boot');
(async () => {
  const p = new MiniPe({imports: {'WSOCK32.dll':
    ['WSAStartup', 'socket', 'closesocket', 'select', 'WSAGetLastError']}});
  for (const [name, size] of [['wsa',512],['r',268],['w',268],['x',268],['tv',8]]) p.data(name,size);
  p.label('entry'); p.ret();
  const bytes = process.env.WINE_TEST_WASM ? fs.readFileSync(process.env.WINE_TEST_WASM)
    : require('./compile-src').compileSrcWasm();
  const {exports:e,memory} = await bootRenderHarness({fonts:'none',prebuiltModule:new WebAssembly.Module(bytes)});
  const pe=p.build('entry'); new Uint8Array(memory.buffer).set(pe,e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const rd=a=>e.guest_read32(a)>>>0, wr=(a,v)=>e.guest_write32(a,v>>>0);
  const base=(e.guest_alloc(16384)>>>0)+8192;
  function enter(name,args,stack=base) {
    wr(stack,0); args.forEach((v,i)=>wr(stack+4+i*4,v));wr(stack+4+args.length*4,0xbadc0ffe);
    e.set_esp(stack);e.set_eip(rd(p.iat.get(name)));e.clear_yield();
    e.set_ebx(0x12345678);e.set_esi(0x23456789);e.set_edi(0x3456789a);e.set_ebp(0x456789ab);
    return {name,args,stack};
  }
  function run(call,park=false) {
    for(let i=0;i<64&&e.get_eip()&&!e.get_yield_reason();i++)e.run(2048);
    if(park){assert.equal(e.get_yield_reason(),8,'valid unread socket parks');assert.equal(e.get_esp(),call.stack);return;}
    assert.equal(e.get_eip(),0,call.name+' returns');assert.equal(e.get_yield_reason(),0);
    assert.equal(e.get_esp(),call.stack+4+call.args.length*4,'stdcall cleanup');
    assert.equal(rd(call.stack+4+call.args.length*4),0xbadc0ffe);
    assert.deepEqual([e.get_ebx(),e.get_esi(),e.get_edi(),e.get_ebp()].map(v=>v>>>0),
      [0x12345678,0x23456789,0x3456789a,0x456789ab]);
    return e.get_eax()>>>0;
  }
  const api=(name,...args)=>run(enter(name,args));
  assert.equal(api('WSAStartup',0x101,p.addr('wsa')),0);
  const sock=()=>{const s=api('socket',2,2,17);assert.notEqual(s,0xffffffff);return s;};
  const set=(name,values)=>{const a=p.addr(name);wr(a-4,0xfacefeed);wr(a,values.length);
    values.forEach((v,i)=>wr(a+4+i*4,v));wr(a+260,0xfeedface);return a;};
  const capture=()=>['r','w','x'].map(n=>Array.from({length:67},(_,i)=>rd(p.addr(n)-4+i*4)));
  const tv=p.addr('tv');wr(tv,0);wr(tv+4,0);
  const s=sock();
  for(const kind of [0,1,2])for(const invalid of [0,0xffffffff,0x12345678,0x5300003f]) {
    const sets=['r','w','x'].map(n=>set(n,[s]));set(['r','w','x'][kind],[s,invalid]);
    const before=capture();assert.equal(api('select',-1,...sets,tv),0xffffffff,'invalid member rejects whole call');
    assert.equal(api('WSAGetLastError'),10038);assert.deepEqual(capture(),before,'no partial fd_set rewrite');
  }
  const dead=sock();assert.equal(api('closesocket',dead),0);
  assert.equal(api('select',0,set('r',[dead]),0,0,0),0xffffffff,'closed socket rejects even infinite wait');
  assert.equal(api('WSAGetLastError'),10038);
  assert.equal(api('select',0,set('r',[s]),0,0,tv),0,'valid unread socket polls');assert.equal(rd(p.addr('r')),0);
  assert.equal(api('select',0,0,set('w',[s]),0,tv),1,'valid writable socket remains ready');assert.equal(rd(p.addr('w')+4),s);
  // Park in a real public call, close the member, then retry the unchanged frame.
  const pending=sock(), read=set('r',[pending]);
  const call=enter('select',[0,read,0,0,0],base+1024);run(call,true);
  const parkedEip=e.get_eip();const before=capture();assert.equal(api('closesocket',pending),0);
  e.set_esp(call.stack);e.set_eip(parkedEip);e.clear_yield();
  assert.equal(run(call),0xffffffff,'parked call notices closure on retry');assert.equal(api('WSAGetLastError'),10038);
  assert.deepEqual(capture(),before);
  assert.equal(api('select',0,set('r',[s]),0,0,tv),0,'later valid call is independent of failed parked call');
  assert.equal(api('closesocket',s),0);
  console.log('PASS select invalid members, atomic error, close/retry, ABI and valid readiness controls');
})().catch(e=>{console.error(e);process.exitCode=1;});
