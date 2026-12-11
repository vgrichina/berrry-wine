'use strict';

// Guest USER compatibility: canonical module, public imports, actual registered
// x86 WNDPROCs, and default-painted DC pixels. No Windows VM oracle is implied.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {MiniPe} = require('./helpers/mini-pe');
const {bootRenderHarness} = require('./render-helper');
const u32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];

function fixture() {
  const p = new MiniPe({imports:{'USER32.dll':[
    'RegisterClassExA','UnregisterClassA','CreateWindowExA','DestroyWindow',
    'SetSysColors','GetSysColor','GetSysColorBrush','SendMessageA','DefWindowProcA',
    'SetWindowLongA','GetWindowLongA','SetActiveWindow','GetWindowDC','GetDC',
    'ReleaseDC','GetUpdateRect','ValidateRect','PeekMessageA','DispatchMessageA',
    'IsWindow','GetParent','UpdateWindow','InvalidateRect'], 'GDI32.dll':['GetPixel','SetPixel'],
    'KERNEL32.dll':['VirtualAlloc','VirtualFree','HeapAlloc','HeapFree','HeapCreate','HeapDestroy']}});
  for (const n of ['PaletteObserver','PaletteDefault']) {
    p.data(n,n);p.data(n+'WC',48);
    const b=p.blobs.at(-1).bytes;
    b.writeUInt32LE(48,0);b.writeUInt32LE(0x400000,20);
    b.writeUInt32LE(6,32); // COLOR_WINDOW+1, the system-owned class brush
    b.writeUInt32LE(p.addr(n),40);
  }
  p.dataLabel('PaletteObserverWC',8,'proc');
  for(const n of ['continued','count','armed','forward','child','victim','self',
    'nestedResult','destroyResult','created','paint','ncpaint','answer'])p.data(n,4);
  p.data('log',32768);p.data('indices',128);p.data('values',128);
  p.data('nestedIndices',Buffer.from([5,0,0,0,15,0,0,0]));
  const values=Buffer.alloc(8);values.writeUInt32LE(0x00563412);values.writeUInt32LE(0x00123456,4);
  p.data('nestedValues',values);p.data('msg',28);p.data('rect',16);p.data('title','Palette');
  p.label('entry');p.ret();
  p.label('proc');
  for(const [msg,n] of [[15,'paint'],[0x85,'ncpaint']]) {
    p.cmpArg(8,msg);p.jnz('after'+n);p.incMem(n);p.label('after'+n);
  }
  p.cmpArg(8,0x15);p.jnz('default');
  p._b(0x53); // push ebx: invocation-owned record survives nested sends
  p.loadEax('count');p._b(0xc1,0xe0,5,0x05);p._d(p.addr('log'));p._b(0x89,0xc3);
  for(const [disp,offset] of [[8,0],[16,4],[20,8]]) {
    p._b(0x8b,0x44,0x24,disp,0x89,0x43,offset);
  }
  p.incMem('count');
  for(const [idx,off]of [[5,12],[15,16],[8,20]]) {
    p.push(idx);p.callImport('GetSysColor');p._b(0x89,0x43,off);
  }
  p.loadEax('armed');p.testEax();p.jz('forwarding');
  p.movEax(0);p.storeEax('armed');
  p.pushData('nestedValues');p.pushData('nestedIndices');p.push(2);
  p.callImport('SetSysColors');p.storeEax('nestedResult');
  p.loadEax('victim');p.testEax();p.jz('afterDestroy');
  p.pushEax();p.callImport('DestroyWindow');p.storeEax('destroyResult');
  // Replacement takes the vacated registry slot. The outer broadcast must
  // neither send to the new lifetime nor lose a later original recipient.
  for(const v of [0,0x400000,0,0,90,160,20,20,0x80000000,
    p.addr('title'),p.addr('PaletteObserver'),0])p.push(v);
  p.callImport('CreateWindowExA');p.storeEax('created');
  p.label('afterDestroy');
  p.loadEax('self');p.testEax();p.jz('forwarding');
  p._b(0xff,0x74,0x24,8);p.callImport('DestroyWindow');
  p.label('forwarding');
  p.loadEax('forward');p.testEax();p.jz('observed');
  p._b(0x8b,0x44,0x24,8); // only this parent forwards to its child
  p._b(0x3b,0x05);p._d(p.addr('forward'));p.jnz('observed');
  p.push(0);p.push(0);p.push(0x15);p.pushMem('child');p.callImport('SendMessageA');
  p.label('observed');p._b(0x5b);
  p.loadEax('answer');p.testEax();p.jz('default');p.ret(16);
  p.label('default');p.jmpImport('DefWindowProcA');
  return {p,image:p.build('entry')};
}

async function run() {
  const file=process.argv.find(a=>a.endsWith('.wasm'))||process.env.WINE_TEST_WASM;
  const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();
  console.log('module SHA256='+crypto.createHash('sha256').update(bytes).digest('hex'));
  const {p,image}=fixture();
  const {exports:e,memory,hostCtx,renderer}=await bootRenderHarness({fonts:'none',
    prebuiltModule:new WebAssembly.Module(bytes)});
  const allocations=[],windows=[],checks=[];let calls=0;
  const raw=(a,n)=>new Uint8Array(memory.buffer,e.guest_to_wasm(a)>>>0,n);
  const rd=a=>e.guest_read32(typeof a==='string'?p.addr(a):a)>>>0;
  const wr=(a,v)=>e.guest_write32(typeof a==='string'?p.addr(a):a,v>>>0);
  const alloc=n=>{const a=e.guest_alloc(n)>>>0;assert(a);allocations.push(a);return a;};
  const check=(name,actual,expected)=>{
    try {assert.deepEqual(actual,expected);checks.push({name,pass:true});}
    catch {checks.push({name,pass:false,actual,expected});console.log('FAIL '+name+' '+JSON.stringify({actual,expected}));}
  };
  try {
    new Uint8Array(memory.buffer).set(image,e.get_staging());assert(checkLoadPeEntry(e.load_pe(image.length)));e.set_api_log(0);
    const stackBase=alloc(262144),stack=stackBase+258048;
    function api(name,...args) {
      const body=args.slice().reverse().flatMap(v=>[0x68,...u32(v)]);
      body.push(0xff,0x15,...u32(p.iat.get(name)),0xff,0x05,...u32(p.addr('continued')),0xc3);
      const pc=alloc(body.length);raw(pc,body.length).set(body);
      raw(stackBase,262144).fill(0xa5);wr(stack,0);const previous=rd('continued');
      const regs={ebx:0x12345678,ebp:0x23456789,esi:0x3456789a,edi:0x456789ab};
      for(const [r,v]of Object.entries(regs))e['set_'+r](v);
      e.set_esp(stack);e.set_eip(pc);e.clear_yield();
      for(let i=0;i<128&&e.get_eip()&&!e.get_yield_reason();i++)e.run(4096);
      assert.equal(e.get_eip(),0,'finite public x86 return '+name);assert.equal(e.get_yield_reason(),0);
      assert.equal(rd('continued'),previous+1,'real caller continuation');
      assert.equal(e.get_esp()>>>0,stack+4,'stdcall ESP '+name);
      for(const [r,v]of Object.entries(regs))assert.equal(e['get_'+r]()>>>0,v,name+' '+r);
      assert.equal(e.get_sync_msg_depth(),0,'callback depth');
      assert(raw(stackBase,4096).every(b=>b===0xa5),'lower stack perimeter');
      assert(raw(stack+4,4092).every(b=>b===0xa5),'caller upper stack perimeter');
      assert.deepEqual(Buffer.from(raw(pc,body.length)),Buffer.from(body),'caller code preserved');
      calls++;return e.get_eax()>>>0;
    }
    const create=(style=0x10cf0000,parent=0,klass='PaletteObserver')=>{
      const h=api('CreateWindowExA',0,p.addr(klass),p.addr('title'),style,8,8,180,110,parent,0,0x400000,0);
      assert(h);assert.equal(api('IsWindow',h),1);windows.push(h);return h;
    };
    const records=()=>Array.from({length:rd('count')},(_,i)=>
      Array.from({length:6},(_,j)=>rd(p.addr('log')+i*32+j*4)));
    const reset=()=>{wr('count',0);raw(p.addr('log'),32768).fill(0);};
    const set=(indices,values)=>{
      indices.forEach((v,i)=>wr(p.addr('indices')+i*4,v));
      values.forEach((v,i)=>wr(p.addr('values')+i*4,v));
      const before=Buffer.from(raw(p.addr('indices'),256));
      const answer=api('SetSysColors',indices.length,p.addr('indices'),p.addr('values'));
      check('BOOL independent of WNDPROC LRESULT',answer,1);
      check('const input arrays preserved',Buffer.from(raw(p.addr('indices'),256)),before);
    };
    check('original WINDOW independent query',api('GetSysColor',5),0xffffff);
    check('original BTNFACE independent query',api('GetSysColor',15),0xc0c0c0);
    check('original WINDOWTEXT independent query',api('GetSysColor',8),0);
    wr(p.addr('PaletteDefaultWC')+8,rd(p.iat.get('DefWindowProcA')));
    for(const n of ['PaletteObserver','PaletteDefault'])assert(api('RegisterClassExA',p.addr(n+'WC')));
    const root=create(),hidden=create(0x00cf0000),owned=create(0x90000000,root),disabled=create(0x18cf0000);
    const child=create(0x50c00000,root),plain=create(0x10cf0000,0,'PaletteDefault');
    check('owned popup relation',api('GetParent',owned),root);
    check('actual child style',!!(api('GetWindowLongA',child,-16)&0x40000000),true);
    api('SetActiveWindow',root);wr('child',child);
    reset();set([5,15,2],[0x443322,0x665544,0x223344]);
    const first=records();console.log('OBS initial '+JSON.stringify(first));
    check('one notification per top-level including hidden owned disabled',first.map(r=>r[0]).sort(),[root,hidden,owned,disabled].sort());
    check('all supplied colors committed before every callback',first.map(r=>r.slice(3)),Array(4).fill([0x443322,0x665544,0]));
    check('unused message parameters are zero',first.map(r=>r.slice(1,3)),Array(4).fill([0,0]));
    check('roundtrip WINDOW',api('GetSysColor',5),0x443322);
    check('roundtrip BTNFACE',api('GetSysColor',15),0x665544);
    check('unwritten index retains default',api('GetSysColor',8),0);
    for(const answer of [1,0x76543210,0x80000000,0xffffffff]) {
      wr('answer',answer);reset();set([15],[0x665544]);
      check('full-width callback result ignored '+answer,records().length,4);
    }
    wr('answer',0);
    // DefWindowProc does not forward common-control notifications. The app
    // explicitly forwards; children must not also receive a direct broadcast.
    reset();api('SendMessageA',root,0x15,0,0);
    check('default forwarding does not notify child',records().map(r=>r[0]),[root]);
    wr('forward',root);reset();set([15],[0x123321]);
    check('explicit application forwarding reaches child exactly once',records().filter(r=>r[0]===child).length,1);
    wr('forward',0);
    // Keep old defaults/unknown-index/null-array compatibility and duplicate
    // sequential input semantics; these do not assert undocumented errors.
    reset();set([9999,5,5],[0xff00ff,0x112233,0x224466]);
    check('last duplicate wins',api('GetSysColor',5),0x224466);
    check('unknown index fallback unchanged',api('GetSysColor',9999),0xc0c0c0);
    check('unset WINDOWTEXT still default',api('GetSysColor',8),0);
    check('null arrays existing BOOL',api('SetSysColors',2,0,0),1);
    check('null arrays leave palette alone',api('GetSysColor',5),0x224466);
    // Both arrays are legitimate committed guest allocations. Interleaving
    // mappings makes their adjacent guest pages discontiguous in WASM.
    const mapped=[];
    const map=a=>{assert.equal(api('VirtualAlloc',a,4096,0x3000,4),a);mapped.push(a);};
    for(const a of [0x30000000,0x28000000,0x30001000,0x31000000,0x29000000,0x31001000])map(a);
    for(const a of [0x30000000,0x31000000])assert.notEqual(e.guest_to_wasm(a+4095)+1,e.guest_to_wasm(a+4096));
    for(const off of [4093,4094,4095]) {
      const indices=0x30000000+off,values=0x31000000+off;
      wr(indices,5);wr(indices+4,15);wr(values,0x123400+off);wr(values+4,0x654300+off);
      reset();check('sparse arrays BOOL '+off,api('SetSysColors',2,indices,values),1);
      check('sparse WINDOW '+off,api('GetSysColor',5),0x123400+off);
      check('sparse BTNFACE '+off,api('GetSysColor',15),0x654300+off);
      check('sparse callbacks see complete inputs '+off,records().map(r=>r.slice(3)),Array(4).fill([0x123400+off,0x654300+off,0]));
      check('sparse index input preserved '+off,[rd(indices),rd(indices+4)],[5,15]);
      check('sparse value input preserved '+off,[rd(values),rd(values+4)],[0x123400+off,0x654300+off]);
    }
    // The pair is allowed to share storage. Preserve the existing sequential
    // gl32 reads rather than rewriting the arrays during notification setup.
    wr('indices',5);wr(p.addr('indices')+4,15);reset();
    check('shared input storage BOOL',api('SetSysColors',2,p.addr('indices'),p.addr('indices')),1);
    check('shared input storage palette',[api('GetSysColor',5),api('GetSysColor',15)],[5,15]);
    check('shared input storage remains const',[rd('indices'),rd(p.addr('indices')+4)],[5,15]);
    for(const a of mapped)assert.equal(api('VirtualFree',a,0,0x8000),1);
    const heap=api('HeapCreate',0x04000000,4096,0),shared=api('HeapAlloc',heap,8,32);
    assert(shared>=0x80000000&&shared<0x81000000,'real HEAP_SHARED allocation');
    wr(shared,5);wr(shared+4,15);wr(shared+16,0x112244);wr(shared+20,0x336688);reset();
    check('HEAP_SHARED arrays BOOL',api('SetSysColors',2,shared,shared+16),1);
    check('HEAP_SHARED array colors',[api('GetSysColor',5),api('GetSysColor',15)],[0x112244,0x336688]);
    check('HEAP_SHARED callbacks',records().map(r=>r.slice(3)),Array(4).fill([0x112244,0x336688,0]));
    check('HEAP_SHARED input remains const',[rd(shared),rd(shared+4),rd(shared+16),rd(shared+20)],[5,15,0x112244,0x336688]);
    assert.equal(api('HeapFree',heap,0,shared),1);
    assert.equal(api('HeapDestroy',heap),1);
    // Snapshot recipients before first callback. It performs another complete
    // palette call, destroys a later target, and allocates its replacement.
    reset();wr('armed',1);wr('victim',owned);
    set([5,15],[0x102030,0x405060]);
    const nested=records();console.log('OBS nested '+JSON.stringify(nested));
    check('nested SetSysColors completes',rd('nestedResult'),1);
    check('nested DestroyWindow completes',rd('destroyResult'),1);
    check('nested palette survives outer continuation',api('GetSysColor',5),0x563412);
    check('nested second palette survives outer continuation',api('GetSysColor',15),0x123456);
    check('outer first callback sees whole outer palette',nested[0]?.slice(3),[0x102030,0x405060,0]);
    check('destroyed target only receives inner notification',nested.filter(r=>r[0]===owned).length,1);
    check('replacement excluded from outer snapshot',nested.filter(r=>r[0]===rd('created')).length,0);
    check('later original target receives both notifications',nested.filter(r=>r[0]===disabled).length,2);
    if(rd('created'))windows.push(rd('created'));
    wr('victim',0);wr('self',1);wr('armed',1);reset();
    set([5],[0x776655]);wr('self',0);
    check('sender recipient may destroy itself',api('IsWindow',root),0);
    check('self destruction does not overwrite nested palette',api('GetSysColor',5),0x563412);
    // Real default NC/client painting: no host pixel substitution. Drive the
    // ordinary deferred NC queue and UpdateWindow equivalent via WM_PAINT.
    const pixel=(h,nc,x,y)=>{const dc=api(nc?'GetWindowDC':'GetDC',h);assert(dc);
      const v=api('GetPixel',dc,x,y);assert(api('ReleaseDC',h,dc));return v;};
    api('SetActiveWindow',plain);
    api('SendMessageA',plain,0x85,1,0);api('InvalidateRect',plain,0,1);api('UpdateWindow',plain);
    check('default client reads current system class brush',pixel(plain,false,60,55),api('GetSysColor',5));
    // The existing caption gradient uses fixed classic colors, independently
    // of SetSysColors. Prove real deferred NC repaint without expanding this
    // notification fix into a caption-theme renderer change.
    let initialNC=0;
    while(api('PeekMessageA',p.addr('msg'),plain,0x83,0x85,1)) {
      assert(++initialNC<32,'finite initial NC drain');api('DispatchMessageA',p.addr('msg'));
    }
    const captionBefore=pixel(plain,true,60,10),windowDC=api('GetWindowDC',plain);
    api('SetPixel',windowDC,60,10,0xabcdef);api('ReleaseDC',plain,windowDC);
    check('NC repaint marker independently visible',pixel(plain,true,60,10),0xabcdef);
    api('ValidateRect',plain,0);reset();set([5],[0x314159]);
    check('visible default client receives damage',api('GetUpdateRect',plain,p.addr('rect'),0),1);
    let pumped=0;
    while(api('PeekMessageA',p.addr('msg'),plain,0x83,0x85,1)) {
      assert(++pumped<32,'finite NC pump');api('DispatchMessageA',p.addr('msg'));
    }
    check('default NC work scheduled',pumped>0,true);
    check('default NC painter consumes scheduled damage',pixel(plain,true,60,10),captionBefore);
    api('UpdateWindow',plain);
    check('default client renders changed system color',pixel(plain,false,60,55),0x314159);
    for(const h of windows.reverse())if(api('IsWindow',h))assert(api('DestroyWindow',h));
    for(const n of ['PaletteObserver','PaletteDefault'])assert(api('UnregisterClassA',p.addr(n),0x400000));
    check('all guest windows cleaned',Object.keys(renderer.windows).length,0);
    for(const a of allocations.reverse())e.guest_free(a);
    const summary={calls,passed:checks.filter(c=>c.pass).length,failed:checks.filter(c=>!c.pass).length,checks};
    console.log(JSON.stringify(summary));assert.equal(summary.failed,0,'SetSysColors notification');
  } finally {hostCtx.stopAudio?.();}
}
if(require.main===module)run().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
module.exports={run,fixture};
