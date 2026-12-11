'use strict';

// Guest Win98 USER title/control compatibility. Whole production module,
// loader-resolved public imports, actual x86 CALL/RET and registered WNDPROCs.
// All non-NULL input strings are allocated, terminated guest storage.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {bootRenderHarness} = require('./render-helper');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');
const {BASE, REGIONS} = require('../lib/region-map.generated');
const u32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];

async function run() {
  const file = process.argv.find(a => a.endsWith('.wasm')) || process.env.WINE_TEST_WASM;
  const bytes = file ? fs.readFileSync(file) : require('./compile-src').compileSrcWasm();
  console.log('module SHA256=' + crypto.createHash('sha256').update(bytes).digest('hex'));
  const effects = [], cases = [], allocations = [], images = [], live = [];
  let calls = 0;
  const {exports:e, memory, renderer, hostCtx} = await bootRenderHarness({fonts:'none',
    prebuiltModule:new WebAssembly.Module(bytes), beforeInstantiate:(_ctx, host) => {
      for (const name of ['set_window_text','destroy_window','invalidate_rect','invalidate_frame']) {
        const original = host[name];
        host[name] = (...args) => {
          effects.push([name,...args]);
          const result = original(...args);
          return result;
        };
      }
    }});
  const fixture = makeFixture(); new Uint8Array(memory.buffer).set(fixture,e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(fixture.length))); e.set_api_log(0);
  const alloc = n => {const p=e.guest_alloc(n)>>>0;assert(p);allocations.push(p);return p;};
  const raw = (p,n) => new Uint8Array(memory.buffer,e.guest_to_wasm(p)>>>0,n);
  const wr = (p,v) => e.guest_write32(p,v>>>0), rd = p => e.guest_read32(p)>>>0;
  const input = b => {const p=alloc(b.length);raw(p,b.length).set(b);return p;};
  const code = b => {const p=input(b);images.push([p,Buffer.from(b)]);return p;};
  const str = (s,wide=false) => {const b=Buffer.from(s+'\0',wide?'utf16le':'latin1'),p=alloc(b.length+128);raw(p,b.length+128).fill(0);raw(p,b.length).set(b);return p;};
  let stackSize=16384, stackBase=alloc(stackSize), stack=stackBase+12288;
  const continued=alloc(4),publicArgs=alloc(4);
  function call(entry,...args) {
    const body=[];
    for (const v of args.slice().reverse()) body.push(0x68,...u32(v));
    body.push(0x89,0x25,...u32(publicArgs),0xba,...u32(entry),0xff,0xd2,0xc7,5,...u32(continued),1,0,0,0,0xc3);
    const pc=code(body);wr(continued,0);raw(stackBase,stackSize).fill(0xa5);wr(stack,0);
    const saved={ebx:0x12345678,ebp:0x23456789,esi:0x3456789a,edi:0x456789ab};
    for(const [r,v]of Object.entries(saved))e['set_'+r](v);
    e.set_esp(stack);e.set_eip(pc);e.clear_yield();
    for(let i=0;i<128&&e.get_eip()&&!e.get_yield_reason();i++)e.run(2048);
    assert.equal(e.get_eip(),0,'finite x86 return');assert.equal(e.get_yield_reason(),0);
    assert.equal(e.get_esp()>>>0,stack+4,'stdcall ESP');assert.equal(rd(continued),1,'guest continuation');
    for(const [r,v]of Object.entries(saved))assert.equal(e['get_'+r]()>>>0,v,r);
    assert.equal(e.get_sync_msg_depth(),0,'callback depth restored');
    assert(raw(stack+4,4092).every(b=>b===0xa5),'upper stack perimeter');
    assert(raw(stackBase,4096).every(b=>b===0xa5),'lower stack perimeter');
    calls++;return e.get_eax()>>>0;
  }
  const entries={},user=call(rd(iat('GetModuleHandleA')),str('user32.dll'));
  for(const name of ['RegisterClassExA','RegisterClassExW','IsWindowUnicode','SetWindowLongW','RegisterClassA','CreateWindowExA','SetWindowLongA','GetWindowLongA',
    'SetWindowTextA','SetWindowTextW','GetWindowTextA','GetWindowTextW',
    'DestroyWindow','IsWindow','SendMessageA','SendMessageW','UnregisterClassA','UnregisterClassW',
    'DefWindowProcA','DefWindowProcW','CallWindowProcA','CallWindowProcW','RegisterClassW','CreateWindowExW']) {
    entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
  }
  const api=(name,...args)=>call(entries[name],...args);
  const check=(name,fn)=>{try{fn();cases.push({name,pass:true});console.log('PASS '+name);}
    catch(error){cases.push({name,pass:false,error:error.stack});console.error('FAIL '+name+'\n'+error.stack);}};
  // Tiny label assembler for authored stdcall WNDPROCs, never host callbacks.
  function asm() {
    const b=[],labels={},fix=[];
    return {b, emit(...v){b.push(...v);},label(n){labels[n]=b.length;},
      jump(op,n){b.push(...op);fix.push([b.length,n]);b.push(0,0,0,0);},
      finish(){for(const [p,n]of fix){assert(n in labels,n);b.splice(p,4,...u32(labels[n]-p-4));}return code(b);}};
  }
  const dest=alloc(1024),initial=str('Initial caption');
  function read(h,expected) {
    for(const suffix of ['A','W']) {
      raw(dest,1024).fill(0xa7);
      assert.equal(api('GetWindowText'+suffix,h,dest+16,400),expected.length);
      const b=Buffer.from(expected+'\0',suffix==='W'?'utf16le':'latin1');
      assert.deepEqual(Buffer.from(raw(dest+16,b.length)),b,'actual caption '+suffix);
      assert(raw(dest,16).every(b=>b===0xa7));
      assert(raw(dest+16+b.length,1024-16-b.length).every(b=>b===0xa7));
    }
  }
  const narrow=p=>{let s='';if(p)for(let i=0;i<80&&raw(p+i,1)[0];i++)s+=String.fromCharCode(raw(p+i,1)[0]);return s;};
  function procedure(wide) {
    const log=alloc(8192);raw(log,8192).fill(0);
    const a=asm(),emit=(...b)=>a.emit(...b),j=(op,n)=>a.jump(op,n);
    const push=v=>emit(0x68,...u32(v)),apiCall=n=>emit(0xb8,...u32(entries[n]),0xff,0xd0);
    // Non-text messages tail-call the encoding-matched default procedure.
    emit(0x83,0x7c,0x24,8,12);j([0x0f,0x84],'text');
    emit(0xb8,...u32(entries['DefWindowProc'+(wide?'W':'A')]),0xff,0xe0);
    a.label('text');emit(0x55,0x89,0xe5,0x83,0xec,4);
    emit(0xa1,...u32(log),0xc1,0xe0,7,0x05,...u32(log+128),0x89,0x45,0xfc,
      0xff,5,...u32(log));
    // Record the unchanged public API arguments before the callback's nested APIs.
    emit(0x8b,0x15,...u32(publicArgs));
    for(let i=0;i<4;i++)emit(0x8b,0x4a,i*4,0x89,0x0d,...u32(log+48+i*4));
    // Retain exact HWND, wParam, lParam and text before/after nested APIs.
    for(const [src,off]of [[8,0],[16,4],[20,8]])emit(0x8b,0x55,src,0x89,0x50,off);
    emit(0x8b,0x55,20,0x85,0xd2);j([0x0f,0x84],'preNull');
    emit(0x8b,0x0a,0x89,0x48,12);
    for(let i=0;i<16;i++){if(wide)emit(0x0f,0xb7,0x4a,i*2,0x66,0x89,0x48,64+i*2);else emit(0x0f,0xb6,0x4a,i,0x88,0x48,64+i);emit(0x85,0xc9);j([0x0f,0x84],'preNull');}
    emit(0x8b,0x12,0x89,0x50,12);a.label('preNull');
    // GetWindowTextA inside WNDPROC proves no premature title mutation.
    push(32);emit(0x83,0xc0,32,0x50,0xff,0x75,8);apiCall('GetWindowTextA');
    for(const [mode,label]of [[1,'refuse'],[2,'forward'],[3,'nested'],[4,'nested'],
      [5,'alter'],[6,'replace'],[7,'destroy'],[8,'nested'],[9,'chain']]) {
      emit(0x83,0x3d,...u32(log+4),mode);j([0x0f,0x84],label);
    }
    emit(0xa1,...u32(log+20));j([0xe9],'done');
    a.label('refuse');emit(0x31,0xc0);j([0xe9],'done');
    a.label('nested');emit(0x83,0x3d,...u32(log+8),0);j([0x0f,0x85],'forward');
    emit(0xc7,5,...u32(log+8),1,0,0,0,0xff,0x35,...u32(log+16),0xff,0x35,...u32(log+12),
      0xa1,...u32(log+36),0xff,0xd0,0xa3,...u32(log+40),0xc7,5,...u32(log+8),0,0,0,0);
    emit(0x83,0x3d,...u32(log+4),4);j([0x0f,0x85],'forward');
    emit(0xb8,1,0,0,0);j([0xe9],'done');
    a.label('replace');emit(0xff,0x35,...u32(log+24));push(-4);emit(0xff,0x75,8);apiCall('SetWindowLong'+(wide?'W':'A'));j([0xe9],'forward');
    a.label('destroy');emit(0xff,0x75,8);apiCall('DestroyWindow');emit(0xb8,1,0,0,0);j([0xe9],'done');
    a.label('alter');emit(0xff,0x35,...u32(log+32));push(0);push(12);emit(0xff,0x75,8);
    apiCall('DefWindowProc'+(wide?'W':'A'));emit(0x31,0xc0);j([0xe9],'done');
    a.label('chain');emit(0xff,0x75,20,0xff,0x75,16,0xff,0x75,12,0xff,0x75,8,0xff,0x35,...u32(log+28));
    apiCall('CallWindowProc'+(wide?'W':'A'));j([0xe9],'done');
    a.label('forward');emit(0xff,0x75,20,0xff,0x75,16,0xff,0x75,12,0xff,0x75,8);apiCall('DefWindowProc'+(wide?'W':'A'));
    a.label('done');emit(0x8b,0x4d,0xfc,0x89,0x41,20,0x8b,0x55,20,0x85,0xd2);j([0x0f,0x84],'postNull');
    emit(0x8b,0x02,0x89,0x41,16);
    for(let i=0;i<16;i++){if(wide)emit(0x0f,0xb7,0x42,i*2,0x66,0x89,0x41,96+i*2);else emit(0x0f,0xb6,0x42,i,0x88,0x41,96+i);emit(0x85,0xc0);j([0x0f,0x84],'postNull');}
    emit(0x8b,0x12,0x89,0x51,16);a.label('postNull');emit(0x8b,0x41,20);emit(0x89,0xec,0x5d,0xc2,16,0);
    const proc=a.finish();wr(log+20,1);return {proc,log,wide};
  }
  const classes=[];
  function create(p) {
    const name=str('CustomText'+classes.length,p.wide),wc=alloc(48);raw(wc,48).fill(0);
    wr(wc,48);wr(wc+8,p.proc);wr(wc+20,0x400000);wr(wc+40,name);
    assert(api('RegisterClassEx'+(p.wide?'W':'A'),wc));classes.push([name,p.wide]);
    const h=api('CreateWindowEx'+(p.wide?'W':'A'),0,name,p.wide?str('Initial caption',true):initial,
      0x90000000,0,0,100,60,0,0,0x400000,0);assert(h);assert.equal(api('IsWindowUnicode',h),p.wide?1:0,'registered target encoding');live.push(h);return h;
  }
  const events=p=>Array.from({length:rd(p.log)},(_,i)=>{const b=p.log+128+i*128;
    return {hwnd:rd(b),wp:rd(b+4),lp:rd(b+8),before:rd(b+12),after:rd(b+16),result:rd(b+20),caption:narrow(b+32)};});
  const reset=(p,mode)=>{raw(p.log,8192).fill(0);wr(p.log+4,mode);wr(p.log+20,1);effects.length=0;};
  const pub=h=>effects.filter(v=>v[0]==='set_window_text'&&v[1]===h);
  const snapshot=h=>({title:e.wnd_lookup_title(h),host:hostCtx._windowText.get(h),
    nc:Buffer.from(memory.buffer,BASE.NC_FLAGS,REGIONS.NC_FLAGS.size).toString('hex')});
  // Public A-to-Unicode repair plus independent matched and existing W-to-ANSI controls.
  // CP1252 uses the existing emulator conversion (byte identity for 0x80..0x9f);
  // selected accented and pound characters do not claim a complete CP1252 map.
  for(const [suffix,wide]of [['A',true],['A',false],['W',true],['W',false]]) {
    const p=procedure(wide),h=create(p),text='Outer e\xe9',input=str(text,suffix==='W'),
      innerText='Inner e\xe9',inner=str(innerText,suffix==='W'),other=procedure(wide),oh=create(other);
    const key=suffix+' API / '+(wide?'W':'A')+' procedure';
    const first=Buffer.from(text+'\0',wide?'utf16le':'latin1').readUInt32LE();
    check(key+' independent public SendMessage accept/refuse/default controls',()=>{
      // SendMessageW currently leaves custom ANSI payloads opaque; use the
      // matching procedure spelling here, independently of SetWindowTextW.
      const send='SendMessage'+(wide?'W':'A'),s=str('Initial caption',wide);
      reset(p,0);assert.equal(api(send,h,12,0,s),1);assert.equal(rd(p.log),1);read(h,'Initial caption');assert.equal(pub(h).length,0);
      reset(p,1);assert.equal(api(send,h,12,0,s),0);assert.equal(rd(p.log),1);read(h,'Initial caption');assert.equal(pub(h).length,0);
      reset(p,2);assert.equal(api(send,h,12,0,s),1);assert.equal(rd(p.log),1);read(h,'Initial caption');assert.equal(pub(h).length,1);
      const n=rd(p.log);assert.equal(api(send,h,0x401,0x12345678,s),0);assert.equal(rd(p.log),n,'ordinary message never enters text branch');
    });
    if(wide)for(const send of ['SendMessageA','SetWindowTextA'])check(send+' real Unicode input / CP1252 / empty / NULL / callback BOOL',()=>{
      for(const [text,expected]of [['ASCII','ASCII'],['caf\xe9','caf\xe9'],['Pound \xa3','Pound \xa3'],['','']]) {
        const ansi=str(text),expectedBytes=Buffer.from(expected+'\0','utf16le');
        reset(p,0);wr(p.log+20,0x40000001);
        assert.equal(api(send,...(send==='SendMessageA'?[h,12,0x2468,ansi]:[h,ansi])),0x40000001);
        assert.equal(rd(p.log),1);const ev=events(p)[0];assert.notEqual(ev.lp,ansi);
        assert.deepEqual(Buffer.from(raw(p.log+128+64,expectedBytes.length)),expectedBytes,'guest copied complete UTF16 input');
        assert.deepEqual(Buffer.from(raw(p.log+128+96,expectedBytes.length)),expectedBytes,'guest input survives callback');
        assert.deepEqual(Array.from({length:send==='SendMessageA'?4:2},(_,i)=>rd(p.log+48+i*4)),send==='SendMessageA'?[h,12,0x2468,ansi]:[h,ansi],'public caller arguments preserved at callback entry');
        assert.equal(ev.wp,send==='SendMessageA'?0x2468:0);read(h,'Initial caption');assert.equal(pub(h).length,0);
        assert.deepEqual(Buffer.from(raw(ansi,text.length+1)),Buffer.from(text+'\0','latin1'));
      }
      reset(p,0);assert.equal(api(send,...(send==='SendMessageA'?[h,12,0,0]:[h,0])),1);assert.equal(events(p)[0].lp,0);
    });
    check(key+' accept owns result without caption mutation',()=>{
      reset(p,0);wr(p.log+20,0x40000001);const before=snapshot(h);
      assert.notEqual(api('SetWindowText'+suffix,h,input),0);
      assert.equal(rd(p.log),1);read(h,'Initial caption');assert.deepEqual(snapshot(h),before);
      const ev=events(p)[0];assert.deepEqual([ev.hwnd,ev.wp,ev.before,ev.after],[h,0,first,first]);
      assert.equal(ev.caption,'Initial caption');assert.equal(pub(h).length,0);
      if(suffix==='A'&&wide)assert.notEqual(ev.lp,input,'owned converted pointer');else if(suffix==='A'||wide)assert.equal(ev.lp,input,'direct caller pointer');
      assert.deepEqual(Buffer.from(raw(input,Buffer.byteLength(text+'\0',suffix==='W'?'utf16le':'latin1'))),Buffer.from(text+'\0',suffix==='W'?'utf16le':'latin1'));
    });
    check(key+' refusal preserves caption and NC state',()=>{
      reset(p,1);const before=snapshot(h);assert.equal(api('SetWindowText'+suffix,h,input),0);
      assert.equal(rd(p.log),1);read(h,'Initial caption');assert.deepEqual(snapshot(h),before);assert.equal(pub(h).length,0);
    });
    check(key+' default forwarding publishes exactly once / owned text / NULL clear',()=>{
      reset(p,2);assert.equal(api('SetWindowText'+suffix,h,input),1);assert.equal(rd(p.log),1);
      read(h,text);assert.equal(hostCtx._windowText.get(h),text);assert.equal(events(p)[0].caption,'Initial caption');assert.equal(pub(h).length,1);
      const bytes=Buffer.from(raw(input,Buffer.byteLength(text+'\0',suffix==='W'?'utf16le':'latin1')));
      raw(input,bytes.length-(suffix==='W'?2:1)).fill(0x58);read(h,text);raw(input,bytes.length).set(bytes);
      reset(p,2);assert.equal(api('SetWindowText'+suffix,h,0),1);read(h,'');assert.equal(rd(p.log),1);
      assert.equal(events(p)[0].lp,0);assert.equal(pub(h).length,1);
    });
    check(key+' NULL acceptance/refusal do not clear without default forwarding',()=>{
      reset(p,2);assert.equal(api('SetWindowText'+suffix,h,input),1);
      for(const mode of [0,1]) {
        reset(p,mode);const before=snapshot(h);
        assert.equal(api('SetWindowText'+suffix,h,0),mode===0?1:0);
        assert.equal(rd(p.log),1);assert.equal(events(p)[0].lp,0);read(h,text);
        assert.deepEqual(snapshot(h),before);assert.equal(pub(h).length,0);
      }
    });
    check(key+' nested another window retains outer pointer and ordering',()=>{
      reset(p,3);reset(other,2);wr(p.log+12,oh);wr(p.log+16,inner);wr(p.log+36,entries['SetWindowText'+suffix]);
      assert.equal(api('SetWindowText'+suffix,h,input),1);read(h,text);read(oh,innerText);
      assert.equal(rd(p.log),1);assert.equal(rd(other.log),1);assert.equal(rd(p.log+40),1);
      assert.deepEqual([events(p)[0].before,events(p)[0].after],[first,first]);
      assert.deepEqual(effects.filter(v=>v[0]==='set_window_text').map(v=>v[1]),[oh,h]);
    });
    for(const [mode,expected]of [[4,innerText],[8,text]])check(key+' nested same window mode '+mode,()=>{
      reset(p,mode);wr(p.log+12,h);wr(p.log+16,inner);wr(p.log+36,entries['SetWindowText'+suffix]);
      assert.equal(api('SetWindowText'+suffix,h,input),1);assert.equal(rd(p.log),2);read(h,expected);
      assert.deepEqual([events(p)[0].before,events(p)[0].after],[first,first]);assert.equal(pub(h).length,mode===4?1:2);
      assert.equal(rd(p.log+40),1);
    });
    check(key+' callback changes caption then refuses outer',()=>{
      reset(p,5);wr(p.log+32,str('Chosen caption',wide));assert.equal(api('SetWindowText'+suffix,h,input),0);
      assert.equal(rd(p.log),1);read(h,'Chosen caption');assert.equal(pub(h).length,1);
    });
    check(key+' subclass chains once to original procedure',()=>{
      const sub=procedure(wide);reset(sub,9);reset(p,2);wr(sub.log+28,p.proc);
      assert.equal(api('SetWindowLong'+(wide?'W':'A'),h,-4,sub.proc),p.proc);
      assert.equal(api('SetWindowText'+suffix,h,input),1);read(h,text);
      assert.equal(rd(sub.log),1);assert.equal(rd(p.log),1);assert.equal(pub(h).length,1);
      assert.equal(api('SetWindowLong'+(wide?'W':'A'),h,-4,p.proc),sub.proc);
    });
    check(key+' subclass consumes text without reaching original or changing caption',()=>{
      const sub=procedure(wide);reset(sub,0);reset(p,2);const before=snapshot(h);
      assert.equal(api('SetWindowLong'+(wide?'W':'A'),h,-4,sub.proc),p.proc);
      assert.equal(api('SetWindowText'+suffix,h,inner),1);
      assert.equal(rd(sub.log),1);assert.equal(rd(p.log),0);read(h,text);
      assert.deepEqual(snapshot(h),before);assert.equal(pub(h).length,0);
      assert.equal(api('SetWindowLong'+(wide?'W':'A'),h,-4,p.proc),sub.proc);
    });
    check(key+' callback replaces procedure without redispatch',()=>{
      const next=procedure(wide);reset(p,6);reset(next,1);wr(p.log+24,next.proc);
      assert.equal(api('SetWindowText'+suffix,h,input),1);read(h,text);assert.equal(rd(p.log),1);assert.equal(rd(next.log),0);assert.equal(pub(h).length,1);
      assert.equal(api('SetWindowText'+suffix,h,input),0);assert.equal(rd(next.log),1);read(h,text);
      api('SetWindowLong'+(wide?'W':'A'),h,-4,p.proc);
    });
    check(key+' callback destroys target without later text or paint',()=>{
      reset(p,7);assert.equal(api('SetWindowText'+suffix,h,input),1);assert.equal(rd(p.log),1);
      assert.equal(api('IsWindow',h),0);assert.equal(e.wnd_lookup_live(h),0);
      const death=effects.findIndex(v=>v[0]==='destroy_window'&&v[1]===h);assert(death>=0);
      assert(!effects.slice(death+1).some(v=>v[1]===h),'no effects after destruction');assert.equal(pub(h).length,0);
      const n=rd(p.log);assert.equal(api('SetWindowText'+suffix,h,input),0);assert.equal(rd(p.log),n);
    });
  }
  check('direct SendMessageA Unicode default/refuse/reentry/replacement/destruction',()=>{
    const p=procedure(true),h=create(p),q=procedure(true),oh=create(q),outer=str('Outer caf\xe9'),inner=str('Inner \xa3');
    const expected=Buffer.from('Outer caf\xe9\0','utf16le');
    // Real guest stdcall adapter allows the WNDPROC to issue a nested public
    // four-argument SendMessageA using the existing two-argument test action.
    const a=asm();a.emit(0xff,0x74,0x24,8,0x6a,0,0x6a,12,0xff,0x74,0x24,16,
      0xb8,...u32(entries.SendMessageA),0xff,0xd0,0xc2,8,0);const nested=a.finish();
    reset(p,2);assert.equal(api('SendMessageA',h,12,0,outer),1);read(h,'Outer caf\xe9');assert.equal(pub(h).length,1);
    reset(p,1);assert.equal(api('SendMessageA',h,12,0,inner),0);read(h,'Outer caf\xe9');assert.equal(pub(h).length,0);
    for(const same of [false,true]) {
      reset(p,3);reset(q,2);wr(p.log+12,same?h:oh);wr(p.log+16,inner);wr(p.log+36,nested);
      assert.equal(api('SendMessageA',h,12,0,outer),1);read(h,'Outer caf\xe9');if(!same)read(oh,'Inner \xa3');
      assert.equal(rd(p.log),same?2:1);assert.equal(rd(p.log+40),1);
      assert.deepEqual(Buffer.from(raw(p.log+128+64,expected.length)),expected);
      assert.deepEqual(Buffer.from(raw(p.log+128+96,expected.length)),expected,'outer converted payload survives nested public send');
      if(same)assert.notEqual(events(p)[0].lp,events(p)[1].lp,'distinct live conversion buffers');
    }
    reset(p,2);assert.equal(api('SendMessageA',h,12,0,str('')),1);read(h,'');
    assert.equal(api('SendMessageA',h,12,0,outer),1);reset(p,2);assert.equal(api('SendMessageA',h,12,0,0),1);read(h,'');assert.equal(events(p)[0].lp,0);
    reset(p,6);reset(q,1);wr(p.log+24,q.proc);assert.equal(api('SendMessageA',h,12,0,outer),1);read(h,'Outer caf\xe9');assert.equal(rd(q.log),0);
    assert.equal(api('IsWindowUnicode',h),1);assert.equal(api('SendMessageA',h,12,0,inner),0);assert.equal(rd(q.log),1);
    api('SetWindowLongW',h,-4,p.proc);reset(p,7);assert.equal(api('SendMessageA',h,12,0,outer),1);assert.equal(api('IsWindow',h),0);assert.equal(pub(h).length,0);
  });
  check('ANSI/native builtin A/W text controls retain their existing conversion',()=>{
    for(const kind of ['STATIC','EDIT'])for(const suffix of ['A','W']) {
      const h=api('CreateWindowExA',0,str(kind),str('Before'),0x90000000,0,0,100,60,0,0,0x400000,0);assert(h);live.push(h);
      const text='Native caf\xe9';assert.equal(api('SendMessage'+suffix,h,12,0,str(text,suffix==='W')),1);read(h,text);
      assert.equal(api('SendMessage'+suffix,h,12,0,0),1);read(h,'');
    }
  });
  for(const h of live.reverse())if(e.wnd_lookup_live(h))assert.equal(api('DestroyWindow',h),1);
  for(const [name,wide]of classes)assert.equal(api('UnregisterClass'+(wide?'W':'A'),name,0x400000),1);
  assert.equal(Object.keys(renderer.windows).length,0);
  assert.equal(Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).filter(Boolean).length,0);
  for(const [p,b]of images)assert.deepEqual(Buffer.from(raw(p,b.length)),b);
  for(const h of hostCtx._windowText.keys())hostCtx.forgetWindowText(h);
  for(const p of allocations.reverse())e.guest_free(p);
  if(hostCtx.stopAudio)hostCtx.stopAudio();
  const summary={cases,calls,passed:cases.filter(c=>c.pass).length,failed:cases.filter(c=>!c.pass).length,cleanup:true};
  console.log(JSON.stringify(summary,null,2));assert.equal(summary.failed,0,'public ANSI to Unicode WM_SETTEXT');
}
if(require.main===module)run().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
module.exports={run};
