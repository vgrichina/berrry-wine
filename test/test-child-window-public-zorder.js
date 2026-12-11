'use strict';
// Ordinary documented guest child Z order through real loaded-PE public thunks.
// No destroyed insertion target, private rank writes, or test-only WAT exports.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const u32 = v => [v, v >>> 8, v >>> 16, v >>> 24].map(b => b & 255);

async function run(suppliedBytes) {
  const moduleBytes = suppliedBytes || (process.argv[2] ? fs.readFileSync(process.argv[2])
    : require('./compile-src').compileSrcWasm());
  console.log('module SHA256=' + crypto.createHash('sha256').update(moduleBytes).digest('hex'));
  const { exports: e, memory, renderer, canvas } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(moduleBytes),
  });
  const fixture = makeFixture();
  new Uint8Array(memory.buffer).set(fixture, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(fixture.length))); e.set_api_log(0);
  const allocations = [], codeImages = [], guarded = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const raw = (p, n) => new Uint8Array(memory.buffer, e.guest_to_wasm(p) >>> 0, n);
  const wr = (p, v) => e.guest_write32(p, v >>> 0);
  const rd = p => e.guest_read32(p) >>> 0;
  const words = (p, n) => Array.from({ length: n }, (_, i) => rd(p + i * 4));
  function output(n) {
    const base = alloc(n + 64), p = base + 32;
    raw(base, n + 64).fill(0xa5); raw(p, n).fill(0);
    guarded.push([base, n]); return p;
  }
  function code(b) {
    const p = alloc(b.length); raw(p, b.length).set(b);
    codeImages.push([p, Buffer.from(b)]); return p;
  }
  function str(s) { const b = Buffer.from(s + '\0'), p = alloc(b.length); raw(p, b.length).set(b); return p; }
  const stackBase = alloc(16384), stack = stackBase + 12288;
  let calls = 0, moveWindowEntry = 0;
  function call(entry, args) {
    raw(stackBase, 16384).fill(0xa5);
    wr(stack, 0); args.forEach((v, i) => wr(stack + 4 + i * 4, v));
    const upper = Buffer.from(raw(stack, 4096));
    const saved = [0x1337abcd, 0x23456789, 0x3456789a, 0x456789ab];
    ['ebx', 'ebp', 'esi', 'edi'].forEach((r, i) => e['set_' + r](saved[i]));
    e.set_esp(stack); e.clear_yield(); e.set_eip(entry);
    for (let i = 0; i < 128 && e.get_eip(); i++) e.run(2048);
    assert.equal(e.get_eip(), 0, 'finite public x86 return');
    assert.equal(e.get_yield_reason(), 0, 'no spurious exit or yield');
    assert.equal(e.get_esp() >>> 0, stack + 4 + args.length * 4, 'stdcall ESP');
    assert.equal(e.get_sync_msg_depth(), 0, 'callback depth released');
    ['ebx', 'ebp', 'esi', 'edi'].forEach((r, i) => assert.equal(e['get_' + r]() >>> 0, saved[i], r));
    // MoveWindow pops its arguments before synchronous callbacks, which may
    // use that consumed stack space. The caller-owned suffix remains guarded.
    const consumed = entry === moveWindowEntry ? 4 + args.length * 4 : 0;
    assert.deepEqual(Buffer.from(raw(stack + consumed, 4096 - consumed)),
      upper.subarray(consumed), 'caller-owned frame and upper guards');
    assert(raw(stackBase, 4096).every(b => b === 0xa5), 'lower stack perimeter');
    calls++; return e.get_eax() >>> 0;
  }
  const library = call(rd(iat('GetModuleHandleA')), [str('user32.dll')]); assert(library);
  const entries = {};
  for (const name of ['CreateWindowExA','SetWindowLongA','SetWindowPos','DestroyWindow',
    'IsWindow','IsWindowVisible','IsWindowEnabled','GetParent','GetWindow','GetTopWindow',
    'GetWindowLongA','GetWindowRect','SetFocus','GetFocus','SetCapture','GetCapture',
    'ReleaseCapture','SendMessageA','InvalidateRect','UpdateWindow','MoveWindow','GetDC','ReleaseDC']) {
    entries[name] = call(rd(iat('GetProcAddress')), [library,str(name)]); assert(entries[name], name);
  }
  moveWindowEntry = entries.MoveWindow;
  const gdi = call(rd(iat('GetModuleHandleA')), [str('gdi32.dll')]); assert(gdi);
  entries.PtVisible = call(rd(iat('GetProcAddress')), [gdi,str('PtVisible')]); assert(entries.PtVisible);
  const api = (name,...args) => call(entries[name],args);
  const quiet = code([0x31,0xc0,0xc2,16,0]), klass = str('STATIC'), title = str('Child Z order');
  const windows = [], failures = [];
  const check = (name,fn) => {
    try { fn(); console.log('PASS '+name); }
    catch (error) { failures.push(name+': '+error.message); console.log('FAIL '+name+' '+error.message); }
  };
  function window(parent=0,style=parent?0x50000000:0x90000000,x=parent?20:100,y=parent?20:80,w=100,h=80,native=false) {
    const hwnd=api('CreateWindowExA',0,klass,title,style,x,y,w,h,parent,0,0x400000,0);
    assert(hwnd); windows.push(hwnd);
    if (!native) assert(api('SetWindowLongA',hwnd,-4,quiet));
    return hwnd;
  }
  function walk(parent,reverse=false) {
    let h=api('GetTopWindow',parent); const out=[];
    if(reverse&&h)h=api('GetWindow',h,1);
    while(h) {
      assert(out.length<16&&!out.includes(h),'bounded acyclic sibling chain');
      assert(api('IsWindow',h));assert.equal(api('GetParent',h),parent);out.push(h);
      h=api('GetWindow',h,reverse?3:2);
    }
    return out;
  }
  const rendered = p => Object.values(renderer.windows).filter(w=>w.isChild&&w.parentHwnd===p)
    .sort((a,b)=>b.zOrder-a.zOrder).map(w=>w.hwnd);
  const rect = h => { const p=output(16);assert(api('GetWindowRect',h,p));return words(p,4); };
  const state = h => [api('IsWindow',h),api('IsWindowVisible',h),api('IsWindowEnabled',h),
    api('GetParent',h),api('GetWindowLongA',h,-16),api('GetWindowLongA',h,-4),...rect(h)];
  // A host import name is not a global-order effect. Inspect the real public
  // top-level chain (including owned popups) and the independent compositor.
  const topOrder = () => {
    const out=[]; let h=api('GetTopWindow',0);
    while(h) {
      assert(out.length<16&&!out.includes(h),'bounded global chain');
      assert.equal(api('GetWindowLongA',h,-16)&0x40000000,0,'no child in global chain');
      out.push(h); h=api('GetWindow',h,2);
    }
    return out;
  };
  const topRanks = () => Object.values(renderer.windows).filter(w=>!w.isChild)
    .map(w=>[w.hwnd,w.zOrder]).sort((a,b)=>a[0]-b[0]);
  let boundary=null;
  function preserveGlobal(label) {
    if(!boundary)return;
    assert.deepEqual(topOrder(),boundary.order,label+' public global order');
    assert.deepEqual(topRanks(),boundary.ranks,label+' absolute compositor top-level ranks');
    assert.equal(api('GetWindow',owned,4),parent,label+' popup ownership');
    for(let i=0;i<boundary.order.length;i++) {
      const h=boundary.order[i];
      assert.deepEqual([0,1,2,3].map(c=>api('GetWindow',h,c)),
        [boundary.order[0],boundary.order.at(-1),boundary.order[i+1]||0,boundary.order[i-1]||0],
        label+' global FIRST/LAST/NEXT/PREV');
    }
  }
  function establishGlobal(want) {
    boundary=null;
    for(const h of want.slice().reverse())assert(api('SetWindowPos',h,0,0,0,0,0,0x41b));
    assert.deepEqual(topOrder(),want,'literal independent global control');
    boundary={order:want,ranks:topRanks()}; preserveGlobal('established');
  }
  const pos=(h,after,flags=0x41b)=>{
    assert(api('SetWindowPos',h,after,0,0,0,0,flags));
    preserveGlobal('SetWindowPos '+h+' after '+after+' flags '+flags);
  };
  function expect(name,parent,want) {
    const actual=walk(parent), reverse=walk(parent,true), mirror=rendered(parent);
    console.log('OBS '+JSON.stringify({name,want,actual,reverse,mirror}));
    check(name+' forward',()=>assert.deepEqual(actual,want));
    check(name+' reverse',()=>assert.deepEqual(reverse,want.slice().reverse()));
    check(name+' renderer publication',()=>assert.deepEqual(mirror,want));
    check(name+' all public relations',()=>{
      assert.equal(api('GetWindow',parent,5),want[0]||0);
      for(let i=0;i<want.length;i++)assert.deepEqual([0,1,2,3].map(c=>api('GetWindow',want[i],c)),
        [want[0],want.at(-1),want[i+1]||0,want[i-1]||0]);
    });
  }
  const parent=window(0,0x90000000,100,80,320,240);
  const sibling=window(parent),target=window(parent),spectator=window(parent);
  const other=window(0,0x90000000,440,80),otherA=window(other),otherB=window(other);
  const nested=window(target),hidden=window(other,0x40000000);
  const owned=window(parent,0x90000000,500,200,80,60);
  assert.equal(api('GetWindow',owned,4),parent,'popup is owned, not a child');
  assert.equal(renderer.windows[owned].isChild,false);
  // Establish this group's order publicly too; do not assume creation order
  // has already synchronized the independent renderer representation.
  pos(otherB,1);pos(otherA,0);
  api('SetFocus',spectator);api('SetCapture',spectator);
  establishGlobal([owned,other,parent]);
  const registrations=windows.map(h=>renderer.windows[h]);
  const stable=windows.map(state),otherBefore=walk(other),nestedBefore=walk(target);
  // The exact retained 1406 prerequisite, before any destruction callback.
  pos(sibling,1);pos(target,0);pos(spectator,0);
  expect('1406 ordinary prerequisite',parent,[spectator,target,sibling]);
  for(const [name,h,after,want] of [
    ['TOP',sibling,0,[sibling,spectator,target]],
    ['BOTTOM',sibling,1,[spectator,target,sibling]],
    ['explicit middle',sibling,spectator,[spectator,sibling,target]],
    ['explicit last',spectator,target,[sibling,target,spectator]],
    ['explicit upward',spectator,sibling,[sibling,spectator,target]],
    ['repeated TOP',sibling,0,[sibling,spectator,target]],
    ['self insertion',spectator,spectator,[sibling,spectator,target]],
    ['BOTTOM target',target,1,[sibling,spectator,target]],
  ]) {pos(h,after);expect(name,parent,want);}
  const before=walk(parent),mirrorBefore=rendered(parent);
  for(const after of [0,1,target,0x76543210,otherA])pos(sibling,after,0x41f);
  check('NOZORDER preserves public and renderer order',()=>{
    assert.deepEqual(walk(parent),before);assert.deepEqual(rendered(parent),mirrorBefore);
  });
  // MoveWindow changes geometry while retaining both sibling and global order.
  for(const [x,y,w,h,repaint,want] of [
    [45,35,115,90,0,[145,115,260,205]],
    [20,20,100,80,1,[120,100,220,180]],
  ]) {
    assert(api('MoveWindow',target,x,y,w,h,repaint));
    assert.deepEqual(rect(target),want,'MoveWindow public child screen rectangle');
    assert.deepEqual(walk(parent),before,'MoveWindow sibling order');
    assert.deepEqual(rendered(parent),mirrorBefore,'MoveWindow renderer order');
    preserveGlobal('MoveWindow repaint='+repaint);
  }
  for(const h of [parent,other,owned]) {
    pos(h,1,0x41f);
    assert.deepEqual(walk(parent),before,'top-level NOZORDER leaves children alone');
    assert.deepEqual(rendered(parent),mirrorBefore);
  }
  check('child set and unrelated parent/descendant preserved',()=>{
    assert.deepEqual(walk(parent).slice().sort(),[sibling,target,spectator].sort());
    assert.deepEqual(walk(other),otherBefore);assert.deepEqual(walk(target),nestedBefore);
  });
  check('geometry visibility enabled style procedure focus capture preserved',()=>{
    assert.deepEqual(windows.map(state),stable);assert.equal(api('GetFocus'),spectator);
    assert.equal(api('GetCapture'),spectator);
    windows.forEach((h,i)=>assert.equal(renderer.windows[h],registrations[i],'same renderer registration'));
  });
  // Hidden direct children participate in ordering; visibility does not filter queries.
  pos(hidden,0);expect('hidden TOP',other,[hidden,otherA,otherB]);
  pos(hidden,otherA);expect('hidden explicit sibling',other,[otherA,hidden,otherB]);
  check('hidden remains hidden',()=>assert.equal(api('IsWindowVisible',hidden),0));
  expect('singleton descendant',target,[nested]);
  expect('empty child set',spectator,[]);
  // Real WAT-native STATIC paints with overlapping opaque rectangles and
  // WS_CLIPSIBLINGS, then the production canvas compositor. Colors are literal
  // independent oracles, rather than a sort of private numeric ranks.
  boundary=null; // Creating a new top-level intentionally extends the list.
  const paintParent=window(0,0x90000000,100,340,240,120);
  const black=window(paintParent,0x54000004,20,20,100,60,true);
  const white=window(paintParent,0x54000006,20,20,100,60,true);
  establishGlobal([paintParent,owned,other,parent]);
  function paint(name,want) {
    api('InvalidateRect',paintParent,0,1);api('UpdateWindow',paintParent);
    for(const h of [black,white]) {
      api('InvalidateRect',h,0,1);api('UpdateWindow',h);
    }
    renderer.repaint();
    const pixel=Array.from(canvas.getContext('2d').getImageData(150,380,1,1).data);
    console.log('PIXEL '+JSON.stringify({name,pixel}));
    check(name+' actual canvas pixel',()=>assert.deepEqual(pixel,want));
    if(process.env.WINE_ZORDER_CAPTURE && name !== 'white-after')
      fs.writeFileSync(process.env.WINE_ZORDER_CAPTURE+'-'+name+'.png',canvas.toBuffer('image/png'));
  }
  pos(black,1);pos(white,0);
  const blackDC=api('GetDC',black),whiteDC=api('GetDC',white);assert(blackDC&&whiteDC);
  function clips(name,blackVisible,whiteVisible) {
    // These DCs remain acquired across reorders: system clips must refresh.
    assert.equal(!!api('PtVisible',blackDC,30,20),blackVisible,name+' retained black DC overlap');
    assert.equal(!!api('PtVisible',whiteDC,30,20),whiteVisible,name+' retained white DC overlap');
    for(const dc of [blackDC,whiteDC]) {
      assert.equal(api('PtVisible',dc,-1,20),0,name+' left perimeter');
      assert.equal(api('PtVisible',dc,100,20),0,name+' right perimeter');
    }
    preserveGlobal(name);
    console.log('PASS '+name+' retained sibling clips and unrelated global order');
  }
  clips('white-top',false,true);paint('white-top',[255,255,255,255]);
  pos(black,0);clips('black-top',true,false);paint('black-top',[0,0,0,255]);
  pos(black,1,0x41f);clips('NOZORDER',true,false);paint('NOZORDER',[0,0,0,255]);
  assert(api('MoveWindow',black,20,20,100,60,0));
  clips('MoveWindow FALSE',true,false);
  assert(api('MoveWindow',black,20,20,100,60,1));
  clips('MoveWindow TRUE',true,false);paint('MoveWindow',[0,0,0,255]);
  pos(black,white);clips('white-after',false,true);paint('white-after',[255,255,255,255]);
  assert(api('ReleaseDC',black,blackDC));assert(api('ReleaseDC',white,whiteDC));
  console.log('PASS child reorders, NOZORDER and MoveWindow preserve public global order including owned popup');
  api('ReleaseCapture');api('SetFocus',0);
  for(const h of windows.slice().reverse())if(api('IsWindow',h))assert(api('DestroyWindow',h));
  check('public teardown removes every registration',()=>{
    for(const h of windows){assert.equal(api('IsWindow',h),0);assert.equal(renderer.windows[h],undefined);}
  });
  for(const [p,b]of codeImages)assert.deepEqual(Buffer.from(raw(p,b.length)),b,'guest code unchanged');
  for(const [p,n]of guarded){assert(raw(p,32).every(v=>v===0xa5));assert(raw(p+32+n,32).every(v=>v===0xa5));}
  for(const p of allocations.slice().reverse())e.guest_free(p);
  console.log('public calls='+calls+' failures='+failures.length);
  assert.deepEqual(failures,[],'ordinary child public Z order contract');
}
if(require.main===module)run().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
module.exports={run};
