'use strict';
// Authored PE/NE public APIs for Windows emulator compatibility. No game media.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {MiniPe} = require('./helpers/mini-pe');
const {modalImage} = require('./helpers/ne-modal-destroy-image');
const {bootRenderHarness} = require('./render-helper');
const {checkLoadPeEntry} = require('../lib/process-boot');

function peImage() {
  const names = ['RegisterClassA','RegisterClassW','RegisterClassExA','RegisterClassExW',
    'CreateWindowExA','CreateWindowExW','GetClassNameA','GetClassNameW','GetClassInfoA',
    'GetClassInfoW','GetClassInfoExA','GetClassInfoExW','UnregisterClassA','UnregisterClassW',
    'DestroyWindow','SendMessageA','GetLastError','GetProcessHeap','HeapValidate'];
  const p = new MiniPe({imports:{'USER32.dll':names.filter(n=>!['GetLastError','GetProcessHeap','HeapValidate'].includes(n)),
    'KERNEL32.dll':['GetLastError','GetProcessHeap','HeapValidate']}});
  for (const [n,size] of [['caller',1024],['wc',48],['out',1024],['info',48],['procPtr',4]]) p.data(n,size);
  p.data('title','unrelated title');p.dataLabel('procPtr',0,'proc');
  p.label('entry');p.ret();
  p.label('proc');p.cmpArg(8,0x81);p.jz('create');p.movEax(0x12345678);p.ret(16);
  p.label('create');p.movEax(1);p.ret(16);
  return {p,bytes:p.build('entry')};
}

// Real USER.57/41/58/404/53/403 imports and Pascal frames, including overwrite
// before CreateWindow and another overwrite while that window remains alive.
function neImage() {
  const {b} = modalImage();b.fill(0,0x200,0x1800);b.fill(0,0x1800);
  const c=[],refs=[],relocs=[],labels={};
  const emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255);
  const push=v=>{emit(0x68);word(v);};
  const store=(o,v)=>{emit(0xc7,0x06);word(o);word(v);};
  const save=o=>{emit(0xa3);word(o);};
  const mempush=o=>{emit(0xff,0x36);word(o);};
  const ptr=o=>{emit(0x1e);push(o);};
  const api=ordinal=>{emit(0x9a);relocs.push({at:c.length,ordinal});word(0xffff);word(0);};
  const sp=o=>{emit(0x8b,0xc4);save(o);};
  emit(0x89,0x3e,0,0); // entry DI instance
  emit(0xb8);refs.push(c.length);word(0);save(0x82);emit(0x8c,0xc8);save(0x84);
  emit(0xa1,0,0);save(0x8a);store(0x96,0xc0);emit(0x8c,0xd8);save(0x98);
  emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c);
  sp(0x20);ptr(0x80);api(57);save(2);sp(0x22);
  // Reuse the original caller storage, keeping an independent class spelling.
  store(0xc0,0x2121);store(0xc2,0);
  ptr(0x100);push(0);push(0);push(0x8000);push(0);
  push(0);push(0);push(40);push(30);push(0);push(0);mempush(0);push(0);push(0);
  sp(0x24);api(41);save(4);sp(0x26);
  store(0xc0,0x3f3f);store(0xc2,0);
  mempush(4);ptr(0x180);push(64);sp(0x28);api(58);save(6);sp(0x2a);
  mempush(0);ptr(0x100);ptr(0x140);sp(0x2c);api(404);save(8);sp(0x2e);
  mempush(4);api(53);save(10);
  ptr(0x100);mempush(0);api(403);save(12);
  emit(0x89,0x1e,0x30,0,0x89,0x36,0x32,0,0x89,0x3e,0x34,0);
  store(0x7e,0x600d);emit(0xeb,0xfe);
  labels.proc=c.length;
  // WNDPROC returns TRUE for creation, preserving all nonvolatile registers.
  emit(0xb8,1,0,0x33,0xd2,0xca,10,0);
  refs.forEach(at=>{c[at]=labels.proc&255;c[at+1]=labels.proc>>>8;});
  assert(c.length<0x1000);b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);
  relocs.forEach((r,i)=>{const at=0x1202+i*8;b[at]=3;b[at+1]=1;
    b.writeUInt16LE(r.at,at+2);b.writeUInt16LE(1,at+4);b.writeUInt16LE(r.ordinal,at+6);});
  b.write('LifetimeNE\0',0x18c0,'ascii');b.write('LifetimeNE\0',0x1900,'ascii');
  return b;
}

(async()=>{
  const file=process.argv.find(a=>a.endsWith('.wasm'))||process.env.WINE_TEST_WASM;
  const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();
  console.log('module SHA256='+crypto.createHash('sha256').update(bytes).digest('hex'));
  const {exports:e,memory}=await bootRenderHarness({fonts:'none',prebuiltModule:new WebAssembly.Module(bytes)});
  const failures=[];let passed=0;
  const check=(name,fn)=>{try{fn();passed++;console.log('PASS '+name);}catch(err){failures.push(name);console.error('FAIL '+name+'\n'+err.stack);}};
  const {p,bytes:pe}=peImage();new Uint8Array(memory.buffer).set(pe,e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length)));e.set_api_log(0);
  const rd=a=>e.guest_read32(a)>>>0,wr=(a,v)=>e.guest_write32(a,v>>>0);
  const put=(a,b)=>b.forEach((v,i)=>e.guest_write8(a+i,v));
  const read=(a,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(a+i)));
  const alloc=n=>{const a=e.guest_alloc(n)>>>0;assert(a);return a;};
  const stack=alloc(16384)+12288,caller=p.addr('caller'),wc=p.addr('wc'),out=p.addr('out'),info=p.addr('info');
  function api(name,...args) {
    wr(stack,0);wr(stack-256,0xaabbccdd);wr(stack+4+args.length*4,0x89abcdef);
    args.forEach((v,i)=>wr(stack+4+i*4,v));
    e.set_esp(stack);e.set_eip(rd(p.iat.get(name)));e.clear_yield();
    const saved=[0x12345678,0x23456789,0x3456789a,0x456789ab];
    ['ebx','ebp','esi','edi'].forEach((r,i)=>e['set_'+r](saved[i]));
    for(let i=0;i<64&&e.get_eip()&&!e.get_yield_reason();i++)e.run(2048);
    assert.equal(e.get_eip(),0,'bounded public API return '+name);assert.equal(e.get_yield_reason(),0);
    assert.equal(e.get_esp(),stack+4+args.length*4,'stdcall '+name);
    assert.deepEqual(['ebx','ebp','esi','edi'].map(r=>e['get_'+r]()>>>0),saved,name+' nonvolatiles');
    assert.equal(rd(stack-256),0xaabbccdd);assert.equal(rd(stack+4+args.length*4),0x89abcdef);
    return e.get_eax()>>>0;
  }
  const heap=api('GetProcessHeap');assert(heap);
  const spelling=(s,wide)=>Buffer.from(s+'\0',wide?'utf16le':'latin1');
  const independent=(s,wide)=>{const b=spelling(s,wide),a=alloc(b.length);put(a,b);return a;};
  const register=(s,wide,ex,allowFailure=false)=>{
    const text=spelling(s,wide);put(caller,Buffer.alloc(1024,0x6d));put(caller,text);
    put(wc,Buffer.alloc(48));const base=wc+(ex?4:0);if(ex)wr(wc,48);
    wr(base,8);wr(base+4,rd(p.addr('procPtr')));wr(base+16,0x400000);wr(base+20,0x1234);
    wr(base+36,caller);if(ex)wr(wc+44,0x5678);
    const name=independent(s,wide);
    const before=read(wc,48),atom=api('RegisterClass'+(ex?'Ex':'')+(wide?'W':'A'),wc);
    if(!allowFailure)assert(atom);assert.deepEqual(read(wc,48),before,'registration keeps caller WNDCLASS const');
    put(caller,Buffer.alloc(1024,0x21));put(caller,spelling('REUSED',wide));
    return {s,wide,ex,atom,name};
  };
  const rows=[];
  for(const [wide,ex,s] of [[false,false,'LifetimeA_é'],[true,false,'LifetimeW_é'],
    [false,true,'LifetimeExA'],[true,true,'LifetimeExW']]) {
    const row=register(s,wide,ex);rows.push(row);
    row.hwnd=api('CreateWindowEx'+(wide?'W':'A'),0,row.name,0,0x80000000,0,0,40,30,0,0,0x400000,0);
    assert(row.hwnd,'create by independently held name');row.generation=e.wnd_lookup_generation(row.hwnd);
  }
  for(const row of rows) {
    const {s,wide,ex,atom,name,hwnd}=row,suffix=wide?'W':'A',text=spelling(s,wide);
    check(s+' owned registration bytes after caller reuse',()=>{
      const raw=e.wnd_lookup_class(hwnd);assert.equal(e.wnd_lookup_class_wide(hwnd),+wide);
      assert.deepEqual(Buffer.from(new Uint8Array(memory.buffer,raw,text.length)),text);
      assert.equal(e.wnd_lookup_generation(hwnd),row.generation);assert.equal(e.wnd_lookup_live(hwnd),1);
    });
    for(const key of [name,atom])check(s+' GetClassInfo name/atom '+key,()=>{
      assert.equal(api('GetClassInfo'+suffix,0x400000,key,info),1);
      assert.equal(rd(info+4),rd(p.addr('procPtr')));assert.equal(rd(info+16),0x400000);
      assert.deepEqual(read(rd(info+36),text.length),text,'pointed-to registered spelling');
      assert.notEqual(rd(info+36),caller,'private name ownership');
      if(row.owned)assert.equal(rd(info+36),row.owned,'stable name/atom referent');
      row.owned=rd(info+36);assert.equal(api('HeapValidate',heap,0,row.owned),1,'owned name live');
      assert.equal(api('GetClassInfoEx'+suffix,0x400000,key,info),1);
      assert.equal(rd(info),48);assert.equal(rd(info+44),ex?0x5678:0x1234);
      assert.deepEqual(read(rd(info+40),text.length),text);
    });
    if(!wide)for(const query of ['A','W'])check(s+' live GetClassName'+query,()=>{
      const expected=spelling(s,query==='W');put(out,Buffer.alloc(1024,0x7b));
      assert.equal(api('GetClassName'+query,hwnd,out+8,128),s.length);
      assert.deepEqual(read(out+8,expected.length),expected);assert.equal(e.guest_read8(out+7),0x7b);
      assert.equal(e.guest_read8(out+8+expected.length),0x7b);
    });
    check(s+' atom creation retains actual procedure',()=>{
      const h=api('CreateWindowEx'+suffix,0,atom,0,0x80000000,0,0,40,30,0,0,0x400000,0);assert(h);
      assert.equal(api('SendMessageA',h,0x401,7,9),0x12345678);assert.equal(api('DestroyWindow',h),1);
    });
    check(s+' live unregister guard retains identity',()=>{
      assert.equal(api('UnregisterClass'+suffix,name,0x400000),0);assert.equal(api('GetLastError'),1412);
      assert.equal(e.wnd_lookup_generation(hwnd),row.generation);
    });
  }
  // Duplicate registration replacement is an existing emulator contract, not
  // a claim that Windows permits registering an already registered class.
  const first=rows[0];const replacement=register(first.s,false,true);
  check('replacement preserves atom and existing live identity',()=>{
    assert.equal(api('HeapValidate',heap,0,first.owned),0,'replacement releases old spelling');
    assert.equal(replacement.atom,first.atom);assert.equal(e.wnd_lookup_generation(first.hwnd),first.generation);
    const expected=spelling(first.s,false);
    assert.deepEqual(Buffer.from(new Uint8Array(memory.buffer,e.wnd_lookup_class(first.hwnd),expected.length)),expected);
    assert.equal(api('GetClassInfoA',0x400000,first.atom,info),1);first.owned=rd(info+36);
    assert.equal(api('GetClassNameA',first.hwnd,out,128),first.s.length);
    assert.deepEqual(read(out,expected.length),expected);
  });
  const borrowed=rows[1];
  check('replacement can copy its own retained W name before releasing it',()=>{
    assert.equal(api('GetClassInfoW',0x400000,borrowed.atom,info),1);
    const old=rd(info+36);assert.equal(api('RegisterClassW',info),borrowed.atom);
    assert.equal(api('HeapValidate',heap,0,old),0);
    assert.equal(api('GetClassInfoW',0x400000,borrowed.atom,info),1);borrowed.owned=rd(info+36);
    assert.notEqual(borrowed.owned,old);assert.deepEqual(read(borrowed.owned,spelling(borrowed.s,true).length),spelling(borrowed.s,true));
    assert.equal(e.wnd_lookup_generation(borrowed.hwnd),borrowed.generation);
  });
  for(const row of rows) {
    assert.equal(api('DestroyWindow',row.hwnd),1);
    assert.equal(api('UnregisterClass'+(row.wide?'W':'A'),row.atom,0x400000),1);
    check(row.s+' unregister releases owned name',()=>assert.equal(api('HeapValidate',heap,0,row.owned),0));
    assert.equal(api('GetClassInfo'+(row.wide?'W':'A'),0x400000,row.name,info),0);
  }
  for(let i=0;i<70;i++) {
    const row=register('Recycled_'+i,!!(i%2),!!(i%3));
    check('unregister/reuse '+i,()=>{
      assert.equal(api('GetClassInfo'+(row.wide?'W':'A'),0x400000,row.atom,info),1);
      const expected=spelling(row.s,row.wide);assert.deepEqual(read(rd(info+36),expected.length),expected);
    });
    assert.equal(api('UnregisterClass'+(row.wide?'W':'A'),row.atom,0x400000),1);
  }
  const filled=[];let refused=false;
  for(let i=0;i<65;i++){const row=register('FullTable_'+i,false,false,true);if(!row.atom){refused=true;break;}filled.push(row);}
  check('full table refuses a new class and retains every owned name',()=>{
    assert(refused);assert(filled.length>0&&filled.length<=64);
    for(const row of filled){assert.equal(api('GetClassInfoA',0x400000,row.atom,info),1);
      assert.deepEqual(read(rd(info+36),row.s.length+1),spelling(row.s,false));}
  });
  for(const row of filled)assert.equal(api('UnregisterClassA',row.atom,0x400000),1);
  // Reinitialize through the actual NE loader; no table mutation or extra exports.
  const ne=neImage();new Uint8Array(memory.buffer).set(ne,e.get_staging());assert(e.load_ne(ne.length));
  const data=e.win16_seg_base_of(3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);
  for(let i=0;i<100&&get(0x7e)!==0x600d;i++){e.clear_yield();e.run(500);}
  check('NE public far RegisterClass caller reuse and live GetClassName',()=>{
    assert.equal(get(0x7e),0x600d,'finite NE guest');assert(get(2));assert(get(4));
    assert.equal(get(6),10);assert.deepEqual(read(data+0x180,11),Buffer.from('LifetimeNE\0'));
    assert.equal(get(8),1);assert.equal(get(10),1);assert.equal(get(12),1);
    assert.equal(get(0x20),get(0x22),'RegisterClass Pascal cleanup');
    assert.equal(get(0x26),get(0x24)+30,'CreateWindow Pascal cleanup');
    assert.equal(get(0x2a),get(0x28)+8,'GetClassName Pascal cleanup');
    assert.equal(get(0x2e),get(0x2c)+10,'GetClassInfo Pascal cleanup');
    assert.deepEqual([get(0x30),get(0x32),get(0x34)],[0x5a5a,0x6b6b,0x7c7c],'NE nonvolatile WORD registers');
  });
  console.log(JSON.stringify({passed,failed:failures.length,failures}));assert.equal(failures.length,0);
})().catch(err=>{console.error(err.stack||err);process.exitCode=1;});
