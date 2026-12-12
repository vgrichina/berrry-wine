'use strict';

// Whole canonical module, loader-resolved public x86 Win32 calls. No WAT
// replacements/exports. Host wrappers observe the actual lifecycle imports.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {bootRenderHarness} = require('./render-helper');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');
const u32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];

async function run({bytes: suppliedBytes} = {}) {
  const file = process.argv.find(a => a.endsWith('.wasm')) || process.env.WINE_TEST_WASM;
  const bytes = suppliedBytes || (file ? fs.readFileSync(file) : require('./compile-src').compileSrcWasm());
  console.log('module SHA256=' + crypto.createHash('sha256').update(bytes).digest('hex'));
  const module = new WebAssembly.Module(bytes), failures = [];
  let ticks = 0, onDestroy;
  const trace = [];
  const {exports:e, memory, renderer} = await bootRenderHarness({fonts:'none', prebuiltModule:module,
    extraHostOverrides:{get_ticks:()=>ticks}, beforeInstantiate:(_ctx, host)=>{
      for (const name of ['destroy_window','activate_window','set_window_class','exit']) {
        const original = host[name];
        host[name] = (...args) => {
          trace.push([name,...args]);
          const result = original(...args);
          if (name === 'destroy_window' && onDestroy) onDestroy(args[0]);
          return result;
        };
      }
    }});
  const fixture = makeFixture(); new Uint8Array(memory.buffer).set(fixture,e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(fixture.length))); e.set_api_log(0);
  const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);return p;};
  const raw=(p,n)=>new Uint8Array(memory.buffer,e.guest_to_wasm(p)>>>0,n);
  const wr=(p,v)=>e.guest_write32(p,v>>>0), rd=p=>e.guest_read32(p)>>>0;
  const input=b=>{const p=alloc(b.length);raw(p,b.length).set(b);return p;};
  const str=s=>input(Buffer.from(s+'\0'));
  let stack=alloc(16384)+12288;
  function call(entry,...args) {
    wr(stack,0);args.forEach((v,i)=>wr(stack+4+i*4,v));wr(stack+4+args.length*4,0xa5c3a5c3);
    const saved={ebx:0x12345678,esi:0x23456789,edi:0x3456789a,ebp:0x456789ab};
    for(const [r,v] of Object.entries(saved))e['set_'+r](v);
    e.set_esp(stack);e.set_eip(entry);e.clear_yield();
    for(let i=0;i<64&&e.get_eip()&&!e.get_yield_reason();i++)e.run(2048);
    assert.equal(e.get_eip(),0,'public x86 return');assert.equal(e.get_yield_reason(),0,'no spurious exit/yield');
    assert.equal(e.get_esp(),stack+4+args.length*4,'exact stdcall cleanup');
    assert.equal(rd(stack+4+args.length*4),0xa5c3a5c3,'caller guard');
    for(const [r,v] of Object.entries(saved))assert.equal(e['get_'+r]()>>>0,v,'preserved '+r);
    assert.equal(e.get_sync_msg_depth(),0,'no callback frame remains');return e.get_eax()>>>0;
  }
  const user=call(rd(iat('GetModuleHandleA')),str('user32.dll')),entries={};
  for(const name of ['CreateWindowExA','RegisterClassA','DestroyWindow','IsWindow','SetTimer','KillTimer',
    'PeekMessageA','PostMessageA','SetFocus','GetFocus','SetCapture','GetCapture','PostQuitMessage']) {
    entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
  }
  const api=(name,...args)=>call(entries[name],...args);
  const error=()=>call(rd(iat('GetLastError'))), setError=v=>call(rd(iat('SetLastError')),v);
  const count=alloc(4);wr(count,0);
  // Count every real guest notification; WM_NCCREATE must return TRUE.
  const proc=input([0xff,0x05,...u32(count),0x31,0xc0,0x81,0x7c,0x24,8,0x81,0,0,0,
    0x75,5,0xb8,1,0,0,0,0xc2,16,0]);
  const klass=str('DestroyInvalidGuest'), wc=alloc(40);raw(wc,40).fill(0);
  wr(wc+4,proc);wr(wc+16,0x400000);wr(wc+36,klass);assert(api('RegisterClassA',wc));
  const title=str('Destroy lifetime'), native=str('STATIC'), msg=alloc(28);
  const create=(parent=0,cls=klass)=>api('CreateWindowExA',0,cls,title,
    parent?0x50000000:0x90000000,0,0,40,30,parent,0,0x400000,0);
  const check=(name,fn)=>{try {fn();console.log('PASS '+name);}catch(error){
    failures.push({name,error:error.stack});console.error('FAIL '+name+'\n'+error.stack);
  }};
  const main=create(), child=create(main);assert(main&&child);
  const peek=(min,max)=>api('PeekMessageA',msg,0,min,max,1)?[0,4,8,12].map(o=>rd(msg+o)):null;
  for(const [name,target] of [['NULL',0],['never valid even',0x7bad1234],['negative',-1]])check(name+' fails atomically',()=>{
    api('SetFocus',child);api('SetCapture',child);
    const timer=api('SetTimer',0,0,10,0);assert(timer);
    api('PostMessageA',main,0x8051,0x1234,0x5678);
    const before={count:rd(count),main:e.get_main_hwnd(),quit:e.get_quit_flag(),windows:Object.keys(renderer.windows)};
    renderer.inputQueue.push({hwnd:main,type:'destroy-invalid-sentinel'});
    const inputBefore=renderer.inputQueue.slice();trace.length=0;setError(0x12345678);
    const result=api('DestroyWindow',target), lastError=error();
    const actual={result,lastError,count:rd(count),main:e.get_main_hwnd(),quit:e.get_quit_flag(),
      focus:api('GetFocus'),capture:api('GetCapture'),windows:Object.keys(renderer.windows),trace:trace.slice()};
    ticks+=10;
    const posted=peek(0x8051,0x8051), timed=peek(0x113,0x113);api('KillTimer',0,timer);
    console.log('OBS '+name+' '+JSON.stringify({before,actual,posted,timed}));
    assert.equal(actual.result,0);assert.equal(actual.lastError,1400);
    assert.equal(actual.count,before.count);assert.equal(actual.main,before.main);assert.equal(actual.quit,before.quit);
    assert.equal(actual.focus,child);assert.equal(actual.capture,child);assert.deepEqual(actual.trace,[]);
    assert.deepEqual(actual.windows,before.windows);assert.deepEqual(renderer.inputQueue,inputBefore);
    assert.deepEqual(posted,[main,0x8051,0x1234,0x5678]);assert.deepEqual(timed,[0,0x113,timer,0]);
  });
  check('live native child succeeds and repeated destruction fails without callbacks',()=>{
    const h=create(main,native);assert(h);assert.equal(api('DestroyWindow',h),1);
    assert.equal(api('IsWindow',h),0);const before=rd(count);trace.length=0;setError(77);
    assert.equal(api('DestroyWindow',h),0);assert.equal(error(),1400);assert.equal(rd(count),before);assert.deepEqual(trace,[]);
  });
  check('retired row rejects destruction even while renderer publication remains',()=>{
    const h=create(main),generation=e.wnd_lookup_generation(h);assert(renderer.windows[h]);
    assert(api('SetTimer',h,9,10,0));
    e.wnd_lookup_retire(h);assert.equal(e.wnd_lookup_live(h),0);assert.equal(e.wnd_lookup_retired(h),1);
    const before=rd(count), publication=renderer.windows[h];trace.length=0;setError(77);
    assert.equal(api('DestroyWindow',h),0);assert.equal(error(),1400);assert.equal(rd(count),before);
    assert.equal(e.wnd_lookup_generation(h),generation);assert.equal(renderer.windows[h],publication);assert.deepEqual(trace,[]);
    assert.equal(api('KillTimer',h,9),1,'invalid destroy preserved existing registration');
    // Existing direct lifecycle route releases the deliberately retired fixture.
    e.destroy_dialog_frame(h);
  });
  check('live row with zero WNDPROC remains a valid lifecycle',()=>{
    const h=0x6bad1235;e.wnd_table_set(h,0);assert.equal(e.wnd_lookup_live(h),1);
    assert.equal(api('DestroyWindow',h),1);assert.equal(e.wnd_lookup_live(h),0);
    assert.equal(api('DestroyWindow',h),0);assert.equal(error(),1400);
  });
  check('registered renderer-only lifecycle remains destructible without a local row',()=>{
    const h=0x6bad1234;renderer.createWindow(h,0x90000000,0,0,40,30,'renderer publication',0);
    assert.equal(e.wnd_lookup_live(h),0);assert.equal(e.wnd_lookup_generation(h),0n);
    assert.equal(api('IsWindow',h),1);assert.equal(api('DestroyWindow',h),1);assert(!renderer.windows[h]);
  });
  check('valid guest tree notifies and retires descendants with capture/timers',()=>{
    const h=create(main),c=create(h),g=create(c);assert(h&&c&&g);
    api('SetCapture',g);assert(api('SetTimer',h,7,10,0));assert(api('SetTimer',g,7,10,0));
    const before=rd(count);assert.equal(api('DestroyWindow',h),1);assert.equal(rd(count)-before,12,'two destruction notifications per HWND plus six documented ancestor notifications');
    for(const dead of [h,c,g]){assert.equal(api('IsWindow',dead),0);assert(!renderer.windows[dead]);}
    assert.equal(api('GetCapture'),0);ticks+=10;assert.equal(peek(0x113,0x113),null);
    assert.equal(api('KillTimer',h,7),0);assert.equal(api('KillTimer',g,7),0);
  });
  check('host retirement reentry rejects retired HWND without duplicate notifications',()=>{
    const h=create(main),nested=alloc(16384)+12288;let seen=0;
    onDestroy=target=>{
      if(target!==h)return;onDestroy=null;
      // Host import marks this lifetime retired before final table removal.
      assert.equal(e.wnd_lookup_retired(h),1,'real host import retired the row');
      const saved={};for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])saved[r]=e['get_'+r]();
      const outer=stack,before=rd(count);stack=nested;
      try{assert.equal(api('DestroyWindow',h),0);assert.equal(error(),1400);assert.equal(rd(count),before);seen++;}
      finally{stack=outer;for(const [r,v]of Object.entries(saved))e['set_'+r](v);}
    };
    assert.equal(api('DestroyWindow',h),1);assert.equal(seen,1);assert.equal(api('IsWindow',h),0);
  });
  check('main succession preserves explicit quit and real focus callback BOOL',()=>{
    const successor=create();assert(successor);api('SetFocus',child);api('PostQuitMessage',42);
    assert.equal(api('DestroyWindow',main),1);assert.equal(e.get_main_hwnd(),successor);
    assert.equal(api('GetFocus'),successor);assert.equal(e.get_quit_flag(),2);
    assert.equal(peek(0,0)[1],0x12,'explicit WM_QUIT remains');
    assert.equal(api('DestroyWindow',successor),1);assert.equal(e.get_main_hwnd(),0);
    assert.equal(api('DestroyWindow',0),0);assert.equal(error(),1400);
  });
  assert.equal(failures.length,0,JSON.stringify(failures,null,2));
  console.log('PASS whole public module DestroyWindow invalid/retired/NULL HWND contract');
  require('./test-destroywindow-invalid-window.cjs').run();
}
if(require.main===module)run().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
module.exports={run};
