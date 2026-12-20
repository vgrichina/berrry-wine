'use strict';

// Whole canonical module, unchanged public exports and real x86 USER thunks.
// Synthetic PE/NE guests isolate window lifetime; only the host clock and a
// deterministic host teardown reentry are seams. No extracted/stubbed USER.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {bootRenderHarness} = require('./render-helper');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');
const {modalImage} = require('./helpers/ne-modal-destroy-image');
const u32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];

// Two real DialogBoxIndirect lifetimes reuse narrow HWNDs and table slots.
// Each root installs ID zero and a far callback timer, its child has the same
// callback ID, and WM_DESTROY rearms the root timer. A NULL-HWND timer survives.
function timerImage() {
  const {b} = modalImage();
  b.fill(0, 0x200, 0x1800);
  const c=[], labels={}, refs=[], relocs=[];
  const emit=(...v)=>c.push(...v), word=v=>emit(v&255,v>>>8&255);
  const push=v=>{emit(0x68);word(v);};
  const label=n=>{labels[n]=c.length;};
  const ptr=n=>{emit(0x0e,0x68);refs.push({at:c.length,n});word(0);};
  const jump=(op,n)=>{emit(op);refs.push({at:c.length,n,relative:true});emit(0);};
  const api=(ordinal,module=1)=>{emit(0x9a);relocs.push({at:c.length,ordinal,module});word(0xffff);word(0);};
  const store=(o,v)=>emit(0xc7,0x06,o,0,v&255,v>>>8&255);
  const save=o=>emit(0xa3,o,0);
  const timer=(hwnd,id,callback=false)=>{
    emit(...hwnd);push(id);push(10);
    if(callback)ptr('timer');else {push(0);push(0);}
    api(10);
  };
  // Native global-memory dialog template, with one STATIC child.
  push(0);push(0);push(64);api(15,2);save(0);
  emit(0x8e,0xc0,0x33,0xff,0xb9,32,0,0x33,0xc0,0xf3,0xab);
  const esword=(o,v)=>emit(0x26,0xc7,0x06,o,0,v&255,v>>>8&255);
  const esbyte=(o,v)=>emit(0x26,0xc6,0x06,o,0,v);
  esword(0,0x80);esword(2,0x80c8);esbyte(4,1);esword(9,100);esword(11,60);
  esword(16,8);esword(18,8);esword(20,64);esword(22,20);
  esword(24,7);esword(28,0x5000);esbyte(30,0x82);
  timer([0x6a,0],0);save(6);
  emit(0x8b,0xc4);save(0x20);
  for(const phase of [1,2]) {
    emit(0x1e,0xff,0x36,0,0);push(0);ptr('dialog');api(218);save(2);
    emit(0x8b,0xc4);save(0x22);store(0x7e,phase);
    label('wait'+phase);emit(0x83,0x3e,0x7c,0,phase);jump(0x75,'wait'+phase);
  }
  label('done');jump(0xeb,'done');
  label('dialog');emit(0x55,0x8b,0xec,0x53,0x56,0x57,0x06);
  emit(0x81,0x7e,12,0x10,1);jump(0x75,'notInit');
  emit(0x8b,0x46,14);save(8);emit(0x50);push(7);api(91);save(10);
  timer([0xff,0x76,14],0);timer([0xff,0x76,14],2,true);
  timer([0xff,0x36,10,0],2);
  emit(0xff,0x76,14);push(42);api(88);jump(0xeb,'return');
  label('notInit');emit(0x83,0x7e,12,2);jump(0x75,'return');
  emit(0xff,0x06,0x10,0);timer([0xff,0x76,14],2,true);
  label('return');emit(0xb8,1,0,0x33,0xd2,0x07,0x5f,0x5e,0x5b,0xc9,0xca,10,0);
  label('timer');emit(0xff,0x06,0x12,0,0xca,10,0);
  for(const r of refs) {
    assert.notEqual(labels[r.n],undefined);
    const v=r.relative?labels[r.n]-r.at-1:labels[r.n];
    if(r.relative)assert(v>=-128&&v<128,'short jump '+r.n);
    c[r.at]=v&255;if(!r.relative)c[r.at+1]=v>>>8;
  }
  assert(c.length<0x1000);b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);
  relocs.forEach((r,i)=>{
    const p=0x1202+8*i;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);
    b.writeUInt16LE(r.module,p+4);b.writeUInt16LE(r.ordinal,p+6);
  });
  return b;
}

async function main({tailCalls = !process.argv.includes('--compat')} = {}) {
  // Keep the handed-off extraction assertions in the default maintained unit
  // entrypoint as well; the whole-module cases below are the runtime proof.
  require('./test-win16-window-timer-lifetime.cjs').run(undefined, {tailCalls, setupControls: true});
  const file=process.argv.find(a=>a.endsWith('.wasm')) || process.env.WINE_TEST_WASM;
  const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm(undefined, {tailCalls});
  console.log('module SHA256='+crypto.createHash('sha256').update(bytes).digest('hex'));
  const module=new WebAssembly.Module(bytes), failures=[];
  const check=(name,fn)=>{try {fn();console.log('PASS '+name);}catch(error){
    failures.push({name,error:error.stack});console.error('FAIL '+name+'\n'+error.stack);
  }};
  let ticks=0, onRetire;
  const {exports:e,memory}=await bootRenderHarness({fonts:'none',prebuiltModule:module,
    extraHostOverrides:{get_ticks:()=>ticks,set_window_class:(h,cls)=>{
      if(cls===-2&&onRetire)onRetire(h);
    }}});
  const fixture=makeFixture();new Uint8Array(memory.buffer).set(fixture,e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(fixture.length)));e.set_api_log(0);
  const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);return p;};
  const raw=(p,n)=>new Uint8Array(memory.buffer,e.guest_to_wasm(p)>>>0,n);
  const wr=(p,v)=>e.guest_write32(p,v>>>0), rd=p=>e.guest_read32(p)>>>0;
  const input=b=>{const p=alloc(b.length);raw(p,b.length).set(b);return p;};
  const str=s=>input(Buffer.from(s+'\0'));
  let stack=alloc(16384)+12288;
  function call(entry,...args) {
    wr(stack,0);args.forEach((v,i)=>wr(stack+4+i*4,v));
    e.set_esp(stack);e.set_eip(entry);e.clear_yield();
    for(let i=0;i<64&&e.get_eip()&&!e.get_yield_reason();i++)e.run(2048);
    assert.equal(e.get_eip(),0,'public x86 return');assert.equal(e.get_yield_reason(),0);
    assert.equal(e.get_esp(),stack+4+args.length*4,'stdcall stack cleanup');
    assert.equal(e.get_sync_msg_depth(),0,'callback frame retired');return e.get_eax()>>>0;
  }
  const user=call(rd(iat('GetModuleHandleA')),str('user32.dll')), entries={};
  for(const name of ['CreateWindowExA','DestroyWindow','IsWindow','SetTimer','KillTimer',
    'PeekMessageA','DispatchMessageA','PostMessageA']) {
    entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
  }
  const api=(name,...args)=>call(entries[name],...args);
  const klass=str('STATIC'), title=str('Timer retirement');
  const create=parent=>api('CreateWindowExA',0,klass,title,parent?0x40000000:0x80000000,
    0,0,40,30,parent,0,0x400000,0);
  const main=create(0), unrelated=create(main), msg=alloc(28);
  const set=(h,id,cb=0)=>assert(api('SetTimer',h,id,10,cb));
  const peek=(h=0,remove=1)=>{
    raw(msg,28).fill(0xa5);
    return api('PeekMessageA',msg,h,0x113,0x113,remove)?[rd(msg),rd(msg+4),rd(msg+8),rd(msg+12)]:null;
  };
  const thread=api('SetTimer',0,0,10,0);assert(thread);
  set(unrelated,2);
  for(const [route,destroy] of [
    ['public dialog frame',h=>e.destroy_dialog_frame(h)],
    ['native tree',h=>e.wnd_destroy_tree(h)],
    ['public DestroyWindow',h=>assert.equal(api('DestroyWindow',h),1)],
  ]) check(route+' retires root/child and preserves unrelated/thread timers',()=>{
    const h=create(main),child=create(h),gen=e.wnd_lookup_generation(h);
    let replacement=0;
    try {
    ticks+=20;set(h,0);set(h,2);set(child,2);
    ticks+=10;
    assert.equal(e.next_timer_due_ms(),0,'readiness observes due work');
    destroy(h);assert.equal(e.wnd_lookup_live(h),0);assert.equal(e.wnd_lookup_live(child),0);
    replacement=create(main);assert.notEqual(e.wnd_lookup_generation(replacement),gen);
    assert.equal(peek(replacement),null,'new slot generation inherits no timer');
    const delivered=[];for(let i=0;i<16;i++){const m=peek();if(!m)break;delivered.push(m);}
    assert.deepEqual(delivered,[[0,0x113,thread,0],[unrelated,0x113,2,0]],'no dead-window timer emitted');
    assert.equal(api('KillTimer',h,0),0);assert.equal(api('KillTimer',h,2),0);
    } finally {
      // Isolate failures on the old module: public KillTimer removes only
      // this case's registrations, never the queues or unrelated timers.
      for(const [target,id]of [[h,0],[h,2],[child,2]])api('KillTimer',target,id);
      if(replacement)api('DestroyWindow',replacement);
      e.destroy_dialog_frame(h);
    }
  });
  check('zero/unknown direct removal preserves thread timers and window generations',()=>{
    const gen=e.wnd_lookup_generation(main);e.destroy_dialog_frame(0);e.destroy_dialog_frame(0x7bad1234);
    assert.equal(e.wnd_lookup_generation(main),gen);ticks+=10;
    assert.deepEqual(peek(-1),[0,0x113,thread,0]);
  });
  check('synthetic numeric HWND reuse gets a fresh timer lifetime',()=>{
    const h=create(main),generation=e.wnd_lookup_generation(h);
    set(h,4);e.destroy_dialog_frame(h);
    // Production HWND allocation is monotonic. This existing public table
    // fixture export deliberately reissues the number to test the stronger
    // generation invariant without changing the allocator or patching memory.
    e.wnd_table_set(h,0);
    assert.notEqual(e.wnd_lookup_generation(h),generation);
    ticks+=20;assert.equal(peek(h),null,'new generation inherits no registration');
    set(h,4);ticks+=10;assert.deepEqual(peek(h),[h,0x113,4,0]);
    e.destroy_dialog_frame(h);e.destroy_dialog_frame(h);
    assert.equal(api('KillTimer',h,4),0,'idempotent retirement');
    ticks+=10;assert.deepEqual(peek(-1),[0,0x113,thread,0],'thread registration still live');
  });
  check('teardown host reentry cannot leave a timer behind final removal',()=>{
    const h=create(main),nested=alloc(16384)+12288;let reentered=0;
    onRetire=target=>{
      if(target!==h)return;
      onRetire=null;reentered++;
      const saved={};for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])saved[r]=e['get_'+r]();
      const outer=stack;stack=nested;
      try {set(h,6);}finally {stack=outer;for(const [r,v]of Object.entries(saved))e['set_'+r](v);}
    };
    api('DestroyWindow',h);assert.equal(reentered,1);ticks+=20;
    assert.equal(peek(h),null,'timer rearmed during host teardown must be retired');
    assert.equal(api('KillTimer',h,6),0);
  });
  check('direct removal retires timers before host reentry can pump messages',()=>{
    const h=create(main),nested=alloc(16384)+12288;let reentered=0;
    set(h,6);ticks+=10;
    onRetire=target=>{
      if(target!==h)return;
      onRetire=null;reentered++;
      const saved={};for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])saved[r]=e['get_'+r]();
      const outer=stack;stack=nested;
      try {
        assert.equal(peek(h,0),null,'host cannot observe retired window timer');
        set(h,6);
      } finally {stack=outer;for(const [r,v]of Object.entries(saved))e['set_'+r](v);}
    };
    e.destroy_dialog_frame(h);assert.equal(reentered,1);ticks+=10;
    assert.equal(peek(h),null,'rearmed registration retired before slot release');
    assert.equal(api('KillTimer',h,6),0);
  });
  check('KillTimer preserves posted timer message and retrieved callback remains dispatchable',()=>{
    const count=alloc(4);wr(count,0);
    const callback=input([0xff,0x05,...u32(count),0xc2,16,0]);
    const h=create(main);set(h,9,callback);ticks+=10;
    assert.deepEqual(peek(h),[h,0x113,9,callback]);
    const saved=Buffer.from(raw(msg,28));
    assert.equal(api('KillTimer',h,9),1);assert.equal(peek(h),null);
    raw(msg,28).set(saved);api('DispatchMessageA',msg);assert.equal(rd(count),1);
    set(h,9);assert.equal(api('PostMessageA',h,0x113,9,0x7654),1);
    assert.equal(api('KillTimer',h,9),1);
    assert.deepEqual(peek(h),[h,0x113,9,0x7654],'already posted WM_TIMER stays queued');
    assert.equal(peek(h),null);api('DestroyWindow',h);
  });
  // Separate ordinary NE process, same compiled public module. No WAT exports
  // are added and the guest enters USER.218/88/10 through loader relocations.
  ticks=0;
  const {exports:n,memory:nm}=await bootRenderHarness({fonts:'none',prebuiltModule:module,
    extraHostOverrides:{get_ticks:()=>ticks}});
  const image=timerImage();new Uint8Array(nm.buffer).set(image,n.get_staging());assert(n.load_ne(image.length));
  const data=n.win16_seg_base_of(3),get=o=>n.guest_read8(data+o)|(n.guest_read8(data+o+1)<<8);
  let firstHandle;
  for(const phase of [1,2]) check('real Win16 modal lifetime '+phase+' retires rearmed timers',()=>{
    if(phase===2)n.guest_write8(data+0x7c,1);
    for(let i=0;i<80&&get(0x7e)!==phase;i++)n.run(200);
    assert.equal(get(0x7e),phase,'NE modal guest reached checkpoint');
    assert.equal(get(2),42,'EndDialog result');assert.equal(get(0x20),get(0x22),'Pascal/modal stack restored');
    assert.equal(get(0x10),phase,'WM_DESTROY really rearmed a timer each lifetime');
    if(phase===1)firstHandle=get(8);
    else assert.equal(get(8),firstHandle,'narrow HWND recycled');
    ticks+=20;
    const due=[];
    for(let i=0;i<16&&n.test_timer_check(data+0x100,1);i++)
      due.push([0,4,8,12].map(o=>n.guest_read32(data+0x100+o)>>>0));
    assert.deepEqual(due,[[0,0x113,get(6),0]],'only the legitimate NULL-HWND timer survives');
    assert.equal(n.test_timer_check(data+0x100,0),0,'readiness has no stale HWND timer');
    assert.equal(get(0x12),0,'no callback was silently dispatched during teardown');
  });
  assert.equal(failures.length,0,JSON.stringify(failures,null,2));
  console.log('PASS whole public module window timer lifetime, modal/reentry, reuse and retained messages');
}
if (require.main === module) main().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
module.exports = {main, timerImage};
