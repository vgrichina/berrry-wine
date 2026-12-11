'use strict';
// Retained display DC visible regions track committed geometry even without repaint.
// Full canonical module, generated PE, real public USER/GDI thunks and literal geometry.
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
    'ReleaseCapture','SendMessageA','InvalidateRect','ValidateRect','GetUpdateRect','UpdateWindow','MoveWindow','GetDC','ReleaseDC']) {
    entries[name] = call(rd(iat('GetProcAddress')), [library,str(name)]); assert(entries[name], name);
  }
  moveWindowEntry = entries.MoveWindow;
  const gdi = call(rd(iat('GetModuleHandleA')), [str('gdi32.dll')]); assert(gdi);
  for (const name of ['PtVisible','IntersectClipRect','SelectClipRgn','GetStockObject','PatBlt','SelectObject']) {
    entries[name]=call(rd(iat('GetProcAddress')),[gdi,str(name)]);assert(entries[name],name);
  }
  const api = (name,...args) => call(entries[name],args);
  const quiet = code([0x31,0xc0,0xc2,16,0]), klass = str('STATIC'), title = str('Retained DC geometry');
  const windows = [];
  function window(parent=0,style=parent?0x50000000:0x90000000,x=parent?20:100,y=parent?20:80,w=100,h=80,native=false) {
    const hwnd=api('CreateWindowExA',0,klass,title,style,x,y,w,h,parent,0,0x400000,0);
    assert(hwnd); windows.push(hwnd);
    if (!native) assert(api('SetWindowLongA',hwnd,-4,quiet));
    return hwnd;
  }
  const dcLeases=[];
  const dc=h=>{const d=api('GetDC',h);assert(d);dcLeases.push([h,d]);return d;};
  const release=(h,d)=>{assert(api('ReleaseDC',h,d));dcLeases.splice(dcLeases.findIndex(v=>v[1]===d),1);};
  const rect=h=>{const p=output(16);assert(api('GetWindowRect',h,p));return words(p,4);};
  const parent=window(0,0x92000000,100,80,240,160); // WS_CLIPCHILDREN
  const lower=window(parent,0x54000006,20,20,100,60);
  const upper=window(parent,0x54000004,20,20,100,60);
  const nested=window(lower,0x54000000,10,10,80,40);
  const hidden=window(parent,0x44000000,20,20,100,60);
  const owned=window(parent,0x90000000,400,300,40,40);
  assert.equal(api('GetWindow',owned,4),parent,'owned popup is not child');
  const orderFlags=0x41b; // NOMOVE|NOSIZE|NOREDRAW|NOACTIVATE|NOSENDCHANGING
  assert(api('SetWindowPos',lower,1,0,0,0,0,orderFlags));
  assert(api('SetWindowPos',upper,0,0,0,0,0,orderFlags));
  const lowDC=dc(lower),upperDC=dc(upper),nestedDC=dc(nested),parentDC=dc(parent),hiddenDC=dc(hidden);
  let geometry={x:20,y:20,w:100,h:60},upperAbove=true,upperVisible=true,lowerVisible=true,appClip=false;
  const inside=(x,y,r)=>x>=r.x&&y>=r.y&&x<r.x+r.w&&y<r.y+r.h;
  const lowerRect={x:20,y:20,w:100,h:60};
  // The oracle uses requested literal parent-client rectangles, never runtime
  // geometry/clip helpers or renderer ranks. Test both exposed and covered edges.
  function visible(kind,x,y) {
    if(kind==='hidden')return 0;
    if((kind==='lower'||kind==='nested')&&!lowerVisible)return 0;
    const r=kind==='parent'?{x:0,y:0,w:240,h:160}:
      kind==='nested'?{x:lowerRect.x+10,y:lowerRect.y+10,w:80,h:40}:kind==='lower'?lowerRect:geometry;
    if(!inside(x,y,{x:0,y:0,w:r.w,h:r.h}))return 0;
    const px=x+r.x,py=y+r.y;
    if(!inside(px,py,{x:0,y:0,w:240,h:160}))return 0;
    if(kind==='parent')return +( (!lowerVisible||!inside(px,py,lowerRect))&&(!upperVisible||!inside(px,py,geometry)) );
    if(kind==='upper')return +(upperVisible&&(upperAbove||!lowerVisible||!inside(px,py,lowerRect)));
    if(appClip&&kind==='lower'&&!inside(x,y,{x:0,y:0,w:90,h:60}))return 0;
    return +(!upperVisible||!upperAbove||!inside(px,py,geometry));
  }
  let assertions=0;
  function verify(label) {
    assert.deepEqual(rect(upper),[100+geometry.x,80+geometry.y,100+geometry.x+geometry.w,80+geometry.y+geometry.h],label+' literal public RECT');
    for(const [h,retained,kind] of [[lower,lowDC,'lower'],[upper,upperDC,'upper'],
      [nested,nestedDC,'nested'],[parent,parentDC,'parent'],[hidden,hiddenDC,'hidden']]) {
      const fresh=dc(h);assert.notEqual(fresh,retained,'independent fresh DC');
      if(appClip&&kind==='lower')assert(api('IntersectClipRect',fresh,0,0,90,60));
      for(const x of [-1,0,5,9,10,15,29,30,39,40,69,79,80,89,90,95,99,100,119,120,239,240])
        for(const y of [-1,0,5,10,20,39,40,59,60,79,80,159,160]) {
          const want=visible(kind,x,y);
          assert.equal(+!!api('PtVisible',retained,x,y),want,`${label} retained ${kind} (${x},${y})`);
          assert.equal(+!!api('PtVisible',fresh,x,y),want,`${label} fresh ${kind} (${x},${y})`);
          assertions+=2;
        }
      release(h,fresh);
    }
    assert.equal(api('GetWindow',owned,4),parent,'popup owner preserved');
    assert.equal(api('GetFocus'),lower,'focus preserved');
    assert.equal(api('GetCapture'),lower,'capture preserved');
    assert.equal(api('IsWindowVisible',hidden),0,'hidden stays hidden');
    assert.equal(api('GetTopWindow',parent),upperAbove?upper:hidden,'child order preserved');
    console.log('PASS '+label+' retained/fresh literal geometry '+assertions);
  }
  api('SetFocus',lower);api('SetCapture',lower);
  // Count actual guest paint/erase/activation notifications separately from
  // documented positioning callbacks. Native painting is checked below.
  const counts=output(32);
  const proc=code([0x8b,0x44,0x24,8,
    ...[0x0f,0x14,0x85,0x88,0x06,0x1c,0x46,0x47].flatMap((msg,i)=>[0x3d,...u32(msg),0x75,6,0xff,5,...u32(counts+i*4)]),
    0x31,0xc0,0xc2,16,0]);
  for(const h of [parent,lower,upper,nested,hidden,owned])api('SetWindowLongA',h,-4,proc);
  const clean=()=>{for(const h of [parent,lower,upper,nested,hidden,owned])assert(api('ValidateRect',h,0));};
  const damage=()=>[parent,lower,upper,nested,hidden,owned].map(h=>api('GetUpdateRect',h,0,0));
  const move=(label,x,y,w,h,repaint=0,flags=null)=>{
    clean();const before=words(counts,8),beforeDamage=damage();
    if(flags===null)assert(api('MoveWindow',upper,x,y,w,h,repaint));
    else assert(api('SetWindowPos',upper,0,x,y,w,h,flags));
    if(!repaint&&(flags===null||(flags&8))) {
      assert.deepEqual(words(counts,6),before.slice(0,6),label+' no unsolicited paint/erase/activation');
      assert.deepEqual(damage(),beforeDamage,label+' no new damage');
    }
    assert.deepEqual(words(counts+16,2),before.slice(4,6),label+' no activation');
    assert.equal(rd(counts+24),before[6]+ +(flags===null||!(flags&0x400)),label+' CHANGING contract');
    assert.equal(rd(counts+28),before[7]+1,label+' CHANGED contract');
    if(repaint&&flags===null)assert(rd(counts)>before[0],label+' synchronous WM_PAINT retained');
    geometry={x:flags!==null&&(flags&2)?geometry.x:x,y:flags!==null&&(flags&2)?geometry.y:y,
      w:flags!==null&&(flags&1)?geometry.w:w,h:flags!==null&&(flags&1)?geometry.h:h};
    if(label==='MoveWindow FALSE x20->30 exposes left') {
      const fresh=dc(lower),retained=api('PtVisible',lowDC,5,20),newDC=api('PtVisible',fresh,5,20);
      release(lower,fresh);
      console.log('OBS exact reported point '+JSON.stringify({retained,fresh:newDC,literalExpected:1}));
      assert.equal(newDC,1,'fresh lower DC sees newly exposed (5,20)');
      assert.equal(retained,1,'retained lower DC sees newly exposed (5,20)');
    }
    verify(label);
  };
  verify('initial overlapping children');
  move('MoveWindow FALSE x20->30 exposes left',30,20,100,60);
  move('MoveWindow FALSE x30->20 covers left',20,20,100,60);
  move('MoveWindow TRUE right',50,20,40,60,1);
  move('MoveWindow TRUE left',20,20,40,60,1);
  move('SetWindowPos NOREDRAW NOZORDER right',50,20,40,60,0,0x1d);
  move('SetWindowPos NOREDRAW NOZORDER left',20,20,40,60,0,0x1d);
  move('SetWindowPos NOSIZE right',60,20,900,900,0,0x41d);
  move('SetWindowPos NOMOVE resize',900,900,60,60,0,0x41e);
  move('SetWindowPos NOMOVE NOSIZE no-op',900,900,900,900,0,0x41f);
  move('SetWindowPos redraw geometry',20,30,50,40,1,0x415);
  move('negative position clips moved DC to parent',-10,-5,100,60);
  move('bottom edge clips moved DC to parent',30,140,100,60);
  // Refreshes must retain the application's independent clipping region.
  assert(api('IntersectClipRect',lowDC,0,0,90,60));appClip=true;
  move('application clip survives geometry refresh',30,20,40,60);
  assert(api('SelectClipRgn',lowDC,0));appClip=false;
  // A geometry change with Z order enabled refreshes after CONTROL_GEOM,
  // whereas the pre-existing pure-reorder refresh runs before that commit.
  move('SetWindowPos geometry with TOP',50,20,40,60,0,0x419);
  assert(api('SetWindowPos',upper,1,0,0,0,0,orderFlags));upperAbove=false;
  verify('pure BOTTOM retained clips');
  assert(api('SetWindowPos',upper,0,0,0,0,0,orderFlags));upperAbove=true;
  verify('pure TOP retained clips');
  move('NOZORDER ignores BOTTOM request prerequisite',20,20,100,60);
  assert(api('SetWindowPos',upper,1,999,999,999,999,0x41f));verify('NOZORDER ignores insertion');
  // Hidden occluder movement and a hidden parent's descendant clip state.
  assert(api('SetWindowPos',upper,0,0,0,0,0,0x49f));upperVisible=false;
  move('hidden upper moves without occluding',30,20,100,60);
  assert(api('SetWindowPos',upper,0,0,0,0,0,0x45f));upperVisible=true;
  verify('upper shown at committed position');
  // Opaque public GDI fills prove explicit subsequent drawing consumes the
  // updated region; no repaint is requested by the move itself.
  const black=api('GetStockObject',4),white=api('GetStockObject',0);
  assert(black&&white);
  api('SelectObject',upperDC,black);api('SelectObject',lowDC,white);
  assert(api('PatBlt',upperDC,0,0,100,60,0x00f00021));
  assert(api('PatBlt',lowDC,0,0,100,60,0x00f00021));
  renderer.repaint();
  const pixel=(x,y)=>Array.from(canvas.getContext('2d').getImageData(x,y,1,1).data);
  assert.deepEqual(pixel(125,120),[255,255,255,255],'newly exposed left is drawable white');
  assert.deepEqual(pixel(145,120),[0,0,0,255],'overlap remains opaque black');
  move('pixel reverse covers left exposes right',10,20,100,60);
  assert(api('PatBlt',upperDC,0,0,100,60,0x00f00021));
  assert(api('PatBlt',lowDC,0,0,100,60,0x00f00021));renderer.repaint();
  assert.deepEqual(pixel(125,120),[0,0,0,255],'newly covered left stays black');
  assert.deepEqual(pixel(215,120),[255,255,255,255],'newly exposed right becomes white');
  console.log('PASS opaque sibling pixels both directions');
  clean();const beforeAncestorMove=words(counts,6),damageBeforeAncestorMove=damage();
  assert(api('MoveWindow',lower,45,30,100,60,0));lowerRect.x=45;lowerRect.y=30;
  assert.deepEqual(words(counts,6),beforeAncestorMove,'moving ancestor does not paint/activate');
  assert.deepEqual(damage(),damageBeforeAncestorMove,'moving ancestor does not add damage');
  assert.deepEqual(rect(lower),[145,110,245,170],'literal moved ancestor RECT');
  assert.deepEqual(rect(nested),[155,120,235,160],'literal descendant follows ancestor');
  verify('moved ancestor updates retained descendant');
  assert(api('SetWindowPos',lower,0,0,0,0,0,0x49f));lowerVisible=false;
  verify('hidden ancestor hides retained descendant');
  clean();const hiddenDamage=damage(),hiddenCounts=words(counts,6);
  assert(api('MoveWindow',lower,60,40,100,60,0));lowerRect.x=60;lowerRect.y=40;
  assert.deepEqual(damage(),hiddenDamage,'moving hidden ancestor adds no damage');
  assert.deepEqual(words(counts,6),hiddenCounts,'moving hidden ancestor adds no paint/activation');
  verify('hidden ancestor moves with retained DCs');
  assert(api('SetWindowPos',lower,0,0,0,0,0,0x45f));lowerVisible=true;
  verify('shown ancestor restores descendant at committed position');
  // Both entry points must still stop if CHANGING destroys the target and
  // creates another child. This is actual guest reentry through public APIs,
  // not host-table retirement or a private handle/geometry replacement.
  for(const name of ['MoveWindow','SetWindowPos']) {
    const victim=window(parent,0x54000000,180,110,20,20),replacement=output(4);
    const body=[];
    const invoke=(entry,args)=>{
      for(const value of args.slice().reverse())body.push(0x68,...u32(value));
      body.push(0xb8,...u32(entry),0xff,0xd0);
    };
    invoke(entries.DestroyWindow,[victim]);
    invoke(entries.CreateWindowExA,[0,klass,title,0x54000000,180,110,20,20,parent,0,0x400000,0]);
    body.push(0xa3,...u32(replacement));
    const destroyProc=code([0x55,0x89,0xe5,0x81,0x7d,12,...u32(0x46),0x0f,0x85,...u32(body.length),
      ...body,0x31,0xc0,0x5d,0xc2,16,0]);
    assert(api('SetWindowLongA',victim,-4,destroyProc));
    assert.equal(name==='MoveWindow'?api(name,victim,1,2,70,80,0):api(name,victim,0,1,2,70,80,0x1c),0,
      name+' rejects callback-retired target');
    assert.equal(api('IsWindow',victim),0,'old target retired');
    const newChild=rd(replacement);assert(newChild&&newChild!==victim);windows.push(newChild);
    assert.equal(api('IsWindow',newChild),1,'callback replacement survives');
    assert.deepEqual(rect(newChild),[280,190,300,210],'old move does not alter replacement');
    const newDC=dc(newChild);
    assert.equal(api('PtVisible',newDC,5,5),1,'replacement owns independent visible DC');
    assert.equal(api('PtVisible',newDC,20,5),0,'replacement size preserved');
    release(newChild,newDC);assert(api('DestroyWindow',newChild));
    verify(name+' callback destroy/replacement');
  }
  api('ReleaseCapture');api('SetFocus',0);
  for(const [h,d]of dcLeases.slice())release(h,d);
  for(const h of windows.slice().reverse())if(api('IsWindow',h))assert(api('DestroyWindow',h));
  for(const h of windows){assert.equal(api('IsWindow',h),0);assert.equal(renderer.windows[h],undefined);}
  for(const [p,b]of codeImages)assert.deepEqual(Buffer.from(raw(p,b.length)),b,'guest code unchanged');
  for(const [p,n]of guarded){assert(raw(p,32).every(v=>v===0xa5));assert(raw(p+32+n,32).every(v=>v===0xa5));}
  for(const p of allocations.slice().reverse())e.guest_free(p);
  console.log('PASS retained DC geometry public calls='+calls+' visibility assertions='+assertions+' windows/DCs/allocations released');
}
if(require.main===module)run().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
module.exports={run};
