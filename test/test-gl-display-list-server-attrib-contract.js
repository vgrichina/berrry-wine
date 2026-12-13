'use strict';
// Authored public OpenGL 2.1 compatibility; literal projected scenes, no game data.
// Rules: sections 5.4, 6.1.15 and A.1 item 9.
// https://registry.khronos.org/OpenGL/specs/gl/glspec21.pdf
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const { ownedGlCall } = require('./helpers/gl-owned-host');
const apis = require('../src/api_table.json');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm');
  const moduleSHA256 = crypto.createHash('sha256').update(wasm).digest('hex');
  console.log(JSON.stringify({moduleSHA256}));
  let memory;
  const h = await bootRenderHarness({fonts:'none', width:32, height:32,
    prebuiltModule:new WebAssembly.Module(wasm),
    extraHostOverrides:{gpu_gl_call:ownedGlCall(() => memory, {gps:0})}});
  memory = h.memory;
  assert.equal(memory.buffer.byteLength, 512 * 1024 * 1024, 'one weighted emulator slot');
  const e = h.exports, pe = makeFixture(), allocations = [], inputs = [];
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const read = (p, n) => Buffer.from(Array.from({length:n}, (_, i) => e.guest_read8(p + i)));
  const r = p => e.guest_read32(p) >>> 0;
  function input(b) {
    const p = alloc(b.length + 32), expected = Buffer.alloc(b.length + 32, 0x79);
    expected.set(b, 16); put(p, expected); inputs.push({p, expected}); return p + 16;
  }
  const str = s => input(Buffer.from(s + '\0'));
  const stackArea = alloc(4096), stack = stackArea + 2048;
  let calls = 0; const stubs = new Map();
  function invoke(entry, args) {
    const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
    for (const arg of args.slice().reverse()) { body.push(0x68); word(arg); }
    body.push(0xb8); word(entry); body.push(0xff, 0xd0, 0xc3);
    const key=Buffer.from(body).toString('hex');
    if (!stubs.has(key)) stubs.set(key,input(Buffer.from(body)));
    const code=stubs.get(key);
    put(stackArea, Buffer.alloc(4096, 0xa5)); e.guest_write32(stack, 0);
    const expected = read(stackArea, 4096), base = stack - args.length * 4;
    args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, base - stackArea + i * 4));
    expected.writeUInt32LE(code + body.length - 1, base - stackArea - 4);
    const saved = {ebx:0x12345678, esi:0x23456789, edi:0x3456789a, ebp:0x456789ab};
    for (const [reg, v] of Object.entries(saved)) e['set_' + reg](v);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 64 && e.get_eip(); i++) {
      e.run(64);
      if (e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(), 5, 'only DLL unload yield');
        const out = require('../lib/dll-loader').serviceDllUnload({exports:e, memoryBuffer:memory.buffer});
        assert(out && !out.terminal);
      }
    }
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall cleanup');
    assert.deepEqual(read(stackArea, 4096), expected, 'full caller stack and guards');
    for (const [reg, v] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, v, reg);

    assert.equal(e.guest_span_cursor_bytes(), 0); calls++;
    return e.get_eax() >>> 0;
  }
  const libraries = [], cache = new Map(); let gl = 0, user = 0, hwnd = 0, dc = 0, context = 0;
  function api(name, ...args) {
    assert.equal(args.length, name === 'glDepthRange' ? 4 : apis.find(a => a.name === name).nargs, name + ' public stack words');
    if (!cache.has(name)) {
      const p = invoke(r(iat('GetProcAddress')), [/^(gl|wgl)/.test(name) ? gl : user, str(name)]);
      assert(p, name); assert.equal(r(p + 4), apis.find(a => a.name === name).id, 'public export identity');
      cache.set(name, p);
    }
    try { return invoke(cache.get(name), args); } catch(error) { error.message=name+'('+args.join(',')+'): '+error.message; throw error; }
  }
  const f = x => new Uint32Array(new Float32Array([x]).buffer)[0];
  const output = alloc(32*32*4+32), query = alloc(48), observations = [], failures = [];
  const error = () => assert.equal(api('glGetError'), 0);
  const K=[0,0,0,255], R=[255,0,0,255], G=[0,255,0,255];
  const F=0x404,B=0x405,FB=0x408,CCW=0x901,CW=0x900,FILL=0x1b02,LINE=0x1b01,POINT=0x1b00;
  function queryInts(pname, values) {
    const expected=Buffer.alloc(48,0xa7); values.forEach((v,i)=>expected.writeUInt32LE(v,16+4*i));
    put(query,Buffer.alloc(48,0xa7));api('glGetIntegerv',pname,query+16);
    assert.deepEqual(read(query,48),expected,'guarded state query '+pname);
  }
  function state(front=CCW,cull=B,enabled=0,modes=[FILL,FILL]) {
    queryInts(0xb46,[front]);queryInts(0xb45,[cull]);queryInts(0xb40,modes);
    assert.equal(api('glIsEnabled',0xb44),enabled);
  }
  function setup(front=CCW,cull=B,enabled=0,frontMode=FILL,backMode=FILL) {
    api('glFrontFace',front);api('glCullFace',cull);api(enabled?'glEnable':'glDisable',0xb44);
    api('glPolygonMode',F,frontMode);api('glPolygonMode',B,backMode);
  }
  function pixels(label, checks) {
    api('glFinish');put(output,Buffer.alloc(4128,0xa7));
    api('glReadPixels',0,0,32,32,0x1908,0x1401,output+16);error();
    const all=read(output,4128),im=all.subarray(16,4112);
    assert(all.subarray(0,16).every(v=>v===0xa7)&&all.subarray(4112).every(v=>v===0xa7),'pixel guards');
    const pixel=(x,y)=>Array.from(im.subarray((y*32+x)*4,(y*32+x+1)*4));
    let checked=0;
    try {
      for(const check of checks){
        if(check.band){
          const [x,y,w,h]=check.band;
          // Allowed line implementations can deviate by one pixel. Require a
          // continuous edge within a three-pixel band, away from endpoints.
          if(w>h)for(let i=x;i<x+w;i++)assert(Array.from({length:h},(_,j)=>pixel(i,y+j)).some(p=>p.join()===R.join()),label+' boundary column '+i);
          else for(let j=y;j<y+h;j++)assert(Array.from({length:w},(_,i)=>pixel(x+i,j)).some(p=>p.join()===R.join()),label+' boundary row '+j);
          checked+=w*h;
        }else{
          const [x,y,w,h,color]=check;
          for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){assert.deepEqual(pixel(i,j),color,label+' literal '+i+','+j);checked++;}
        }
      }
    }catch(err){failures.push({label,message:err.message});console.log(JSON.stringify({pixelFailure:failures.at(-1)}));}
    observations.push({label,checked,sha256:crypto.createHash('sha256').update(im).digest('hex')});
    console.log(JSON.stringify({label,checked,failed:failures.at(-1)?.label===label}));
  }
  const rect=(x,y,w,h,color)=>[x,y,w,h,color];
  const outside=rect(0,0,3,3,K),inside=rect(14,10,4,4,R),emptyInside=rect(14,10,4,4,K);
  const triangle=[[-.75,-.75,0,1],[.75,-.75,0,1],[0,.75,0,1]];
  const square=[[-.75,-.75,0,1],[.75,-.75,0,1],[.75,.75,0,1],[-.75,.75,0,1]];
  function draw(vertices,topology=4){api('glBegin',topology);for(const v of vertices)api('glVertex4f',...v.map(f));api('glEnd');}
  function clear(){api('glClear',0x4000);}
  function identity(){for(const mode of [0x1701,0x1700]){api('glMatrixMode',mode);api('glLoadIdentity');}}
  function floats(pname, values) {
    put(query,Buffer.alloc(48,0xa7));api('glGetFloatv',pname,query+16);
    const expected=Buffer.alloc(48,0xa7);values.forEach((v,i)=>expected.writeFloatLE(v,16+4*i));
    assert.deepEqual(read(query,48),expected,'literal float query '+pname);
  }
  const double=x=>{const b=Buffer.alloc(8);b.writeDoubleLE(x);return [b.readUInt32LE(0),b.readUInt32LE(4)];};
  const color=(r,g,b)=>api('glColor4f',f(r),f(g),f(b),f(1));
  const depth=()=>queryInts(0xbb0,[0]);
  const expectError=v=>assert.equal(api('glGetError'),v,'documented GL error');
  async function qualify(){
    const list=api('glGenLists',32);assert(list);let second=0;
    const compile=(n,body,mode=0x1300)=>{api('glNewList',n,mode);body();api('glEndList');};
    try {
      color(1,0,0);
      // Minimal independent public PE reproduction; compilation must not save state.
      compile(list,()=>{api('glPushAttrib',1);color(0,1,0);api('glPopAttrib');});
      error();depth();floats(0xb00,[1,0,0,1]);
      for(const [rgb,rgba] of [[[1,0,0],R],[[0,0,1],[0,0,255,255]]]){
        color(...rgb);api('glCallList',list);error();depth();floats(0xb00,[...rgb,1]);
        clear();draw(triangle);pixels('replay-time caller '+rgb,[rect(14,10,4,4,rgba),outside]);
      }
      // Geometry before, inside, after: fixed green middle, caller-colored sides.
      color(1,0,0);clear();draw(triangle);
      compile(list+1,()=>{api('glPushAttrib',0x801);api('glViewport',10,0,10,32);color(0,1,0);draw(square,7);api('glPopAttrib');});
      pixels('COMPILE leaves existing red geometry intact',[inside,outside]);
      for(const [rgb,rgba] of [[[1,0,0],R],[[0,0,1],[0,0,255,255]]]){
        api('glViewport',0,0,32,32);clear();color(...rgb);api('glViewport',0,0,10,32);draw(square,7);
        api('glCallList',list+1);queryInts(0xba2,[0,0,10,32]);floats(0xb00,[...rgb,1]);depth();
        api('glViewport',22,0,10,32);draw(square,7);
        pixels('three literal panels '+rgb,[rect(3,10,3,6,rgba),rect(13,10,3,6,G),rect(25,10,3,6,rgba),outside]);
      }
      api('glViewport',0,0,32,32);
      // Unbalanced push/pop lists distinguish capture from execution, and count effects.
      compile(list+2,()=>api('glPushAttrib',1));depth();
      compile(list+3,()=>api('glPopAttrib'));depth();error();
      color(1,0,0);compile(list+4,()=>{api('glPushAttrib',1);color(0,1,0);},0x1301);
      queryInts(0xbb0,[1]);floats(0xb00,[0,1,0,1]);api('glCallList',list+3);depth();floats(0xb00,[1,0,0,1]);
      color(0,0,1);api('glCallList',list+4);queryInts(0xbb0,[1]);api('glPopAttrib');depth();floats(0xb00,[0,0,1,1]);
      api('glCallList',list+3);expectError(0x504);depth();
      // Pop during COMPILE does not underflow. COMPILE_AND_EXECUTE errors now and records.
      compile(list+5,()=>{api('glPopAttrib');expectError(0);});expectError(0);
      api('glCallList',list+5);expectError(0x504);
      compile(list+6,()=>api('glPopAttrib'),0x1301);expectError(0x504);
      api('glPushAttrib',0);api('glCallList',list+6);error();depth();
      for(let i=0;i<16;i++)api('glCallList',list+2);
      queryInts(0xbb0,[16]);error();
      compile(list+7,()=>api('glPushAttrib',0));expectError(0);queryInts(0xbb0,[16]);
      api('glCallList',list+7);expectError(0x503);queryInts(0xbb0,[16]);
      for(let i=0;i<16;i++)api('glCallList',list+3);depth();error();
      // Unknown mask bits select nothing; they are not INVALID_VALUE/ENUM.
      for(const mask of [0,0x80000000]){
        compile(list+8,()=>{api('glPushAttrib',mask);color(0,1,0);api('glPopAttrib');});
        color(1,0,0);api('glCallList',list+8);error();floats(0xb00,[0,1,0,1]);depth();
      }
      // Literal supported server groups, including ALL_ATTRIB_BITS and unused bits.
      const setA=()=>{color(1,0,0);setup(CCW,B,1,FILL,LINE);api('glViewport',1,2,24,26);api('glDepthRange',...double(.125),...double(.375));
        api('glScissor',2,3,20,21);api('glEnable',0xc11);api('glFogf',0xb62,f(.25));api('glDisable',0xb60);
        api('glAlphaFunc',0x204,f(.25));api('glEnable',0xbc0);api('glEnable',0xb71);api('glDepthMask',0);
        api('glActiveTextureARB',0x84c0);api('glEnable',0xde1);api('glTexParameteri',0xde1,0x2801,0x2600);};
      const setB=()=>{color(0,1,0);setup(CW,F,0,POINT,FILL);api('glViewport',4,5,16,18);api('glDepthRange',...double(.5),...double(1));
        api('glScissor',6,7,10,11);api('glDisable',0xc11);api('glFogf',0xb62,f(.75));api('glEnable',0xb60);
        api('glAlphaFunc',0x201,f(.75));api('glDisable',0xbc0);api('glDisable',0xb71);api('glDepthMask',1);
        api('glDisable',0xde1);api('glTexParameteri',0xde1,0x2801,0x2601);};
      for(const mask of [0xfffff,0xffffffff]){
        setA();compile(list+9,()=>{api('glPushAttrib',mask);setB();api('glPopAttrib');});
        error();state(CCW,B,1,[FILL,LINE]);api('glCallList',list+9);error();depth();
        floats(0xb00,[1,0,0,1]);state(CCW,B,1,[FILL,LINE]);queryInts(0xba2,[1,2,24,26]);floats(0xb70,[.125,.375]);
        queryInts(0xc10,[2,3,20,21]);assert.equal(api('glIsEnabled',0xc11),1);floats(0xb62,[.25]);assert.equal(api('glIsEnabled',0xb60),0);
        queryInts(0xbc1,[0x204]);floats(0xbc2,[.25]);assert.equal(api('glIsEnabled',0xbc0),1);assert.equal(api('glIsEnabled',0xb71),1);queryInts(0xb72,[0]);
        assert.equal(api('glIsEnabled',0xde1),1);put(query,Buffer.alloc(48,0xa7));api('glGetTexParameteriv',0xde1,0x2801,query+16);assert.equal(r(query+16),0x2600);
      }
      setB();api('glDisable',0xb60);api('glDisable',0xde1);api('glDisable',0xb71);api('glDisable',0xbc0);api('glDepthMask',1);
      api('glViewport',0,0,32,32);api('glDepthRange',...double(0),...double(1));setup();
      // Nested selective frames: child restores green to parent; outer restores red.
      compile(list+10,()=>{api('glPushAttrib',1);color(0,0,1);api('glPopAttrib');});
      compile(list+11,()=>{api('glPushAttrib',1);color(0,1,0);api('glCallList',list+10);draw(triangle);api('glPopAttrib');});
      color(1,0,0);clear();api('glCallList',list+11);depth();floats(0xb00,[1,0,0,1]);pixels('nested child restores parent green',[rect(14,10,4,4,G),outside]);
      compile(list+12,()=>{api('glPushAttrib',8);setup(CW,F,1,POINT,LINE);color(0,1,0);api('glPopAttrib');});
      setup();color(1,0,0);api('glCallList',list+12);state();floats(0xb00,[0,1,0,1]);depth();
      compile(list+13,()=>{api('glPushAttrib',0x2000);api('glEnable',0xb44);api('glFrontFace',CW);api('glPopAttrib');});
      setup();api('glCallList',list+13);state(CW,B,0);depth();
      // Invalid Begin/End placement is an execution error, retained by a list.
      for(const op of ['glPushAttrib','glPopAttrib']){
        const args=op==='glPushAttrib'?[1]:[];
        compile(list+14,()=>{api('glBegin',4);api(op,...args);api('glEnd');});expectError(0);depth();
        api('glCallList',list+14);expectError(0x502);depth();
        compile(list+14,()=>{api('glBegin',4);api(op,...args);api('glEnd');},0x1301);expectError(0x502);depth();
        api('glCallList',list+14);expectError(0x502);depth();
        api('glBegin',4);api(op,...args);api('glEnd');expectError(0x502);depth();
      }
      // A legal list can be called within an external Begin: execution rejects the pair.
      api('glBegin',4);api('glCallList',list);api('glEnd');expectError(0x502);depth();
      // Redefinition/deletion only own command bytes; never save or discard frames.
      api('glCallList',list+2);queryInts(0xbb0,[1]);compile(list+2,()=>{});queryInts(0xbb0,[1]);
      api('glDeleteLists',list+2,1);queryInts(0xbb0,[1]);api('glCallList',list+3);depth();
      compile(list+2,()=>api('glPushAttrib',1));depth();
      // Client stack remains immediate and does not become recorded server state.
      api('glPixelStorei',0xcf5,4);
      compile(list+15,()=>{api('glPushClientAttrib',1);api('glPixelStorei',0xcf5,1);});
      queryInts(0xbb1,[1]);queryInts(0xcf5,[1]);api('glPopClientAttrib');queryInts(0xcf5,[4]);
      api('glCallList',list+15);queryInts(0xbb1,[0]);queryInts(0xcf5,[4]);error();
      // Two real public WGL contexts own different list namespaces and live frames.
      setup();color(1,0,0);api('glCallList',list+2);color(0,1,0);
      second=api('wglCreateContext',dc);assert(second);assert.equal(api('wglMakeCurrent',dc,second),1);depth();
      compile(list+2,()=>api('glPushAttrib',1));compile(list+3,()=>api('glPopAttrib'));
      color(0,0,1);api('glCallList',list+2);color(0,1,0);queryInts(0xbb0,[1]);
      assert.equal(api('wglMakeCurrent',dc,context),1);queryInts(0xbb0,[1]);floats(0xb00,[0,1,0,1]);api('glCallList',list+3);floats(0xb00,[1,0,0,1]);depth();
      assert.equal(api('wglMakeCurrent',dc,second),1);queryInts(0xbb0,[1]);api('glCallList',list+3);floats(0xb00,[0,0,1,1]);depth();
      api('glCallList',list+2); // context deletion reclaims a live attrib frame.
      assert.equal(api('wglMakeCurrent',dc,context),1);depth();api('glCallList',list+11);depth();error();
    } catch (error) {
      console.error('fixture primary failure:', error);
      throw error;
    } finally {
      if(second){assert.equal(api('wglMakeCurrent',dc,context),1);assert.equal(api('wglDeleteContext',second),1);}
      api('glDeleteLists',list,32);
    }
  }
  try {
    gl = invoke(r(iat('LoadLibraryA')), [str('opengl32.dll')]); assert(gl); libraries.push(gl);
    user = invoke(r(iat('LoadLibraryA')), [str('user32.dll')]); assert(user); libraries.push(user);
    const kernel=invoke(r(iat('GetModuleHandleA')),[str('kernel32.dll')]);assert(kernel);
    const tidEntry=invoke(r(iat('GetProcAddress')),[kernel,str('GetCurrentThreadId')]);assert(tidEntry);
    console.log(JSON.stringify({path:'public PE DLL exports, local Node main instance',tid:invoke(tidEntry,[]),worker:false}));
    hwnd = api('CreateWindowExA', 0, str('STATIC'), str('Server attrib display list'), 0x10000000,
      0, 0, 32, 32, 0, 0, 0, 0); assert(hwnd);
    dc = api('GetDC', hwnd); assert(dc);
    context = api('wglCreateContext', dc); assert(context);
    assert.equal(api('wglMakeCurrent', dc, context), 1);
    api('glViewport', 0, 0, 32, 32); api('glDrawBuffer', 0x405); api('glReadBuffer', 0x405);
    api('glPixelStorei', 0xd05, 1);
    for (const mode of [0x1700,0x1701]) { api('glMatrixMode', mode); api('glLoadIdentity'); }
    api('glClearColor', 0, 0, 0, f(1));
    await qualify();
    assert.deepEqual(failures, [], 'independent pixel contract failures');
  } finally {
    const errors = [], clean = fn => { try { fn(); } catch (error) { errors.push(error); } };
    if (context) {
      clean(() => assert.equal(api('wglMakeCurrent', 0, 0), 1));
      clean(() => assert.equal(api('wglGetCurrentContext'), 0));
      clean(() => assert.equal(api('wglGetCurrentDC'), 0));
      clean(() => assert.equal(api('wglDeleteContext', context), 1));
    }
    if (dc) clean(() => assert.equal(api('ReleaseDC', hwnd, dc), 1));
    if (hwnd) {
      clean(() => assert.equal(api('DestroyWindow', hwnd), 1));
      clean(() => assert.equal(api('IsWindow', hwnd), 0));
    }
    for (const library of libraries.reverse()) clean(() => assert.equal(invoke(r(iat('FreeLibrary')), [library]), 1));
    clean(() => assert.equal(e.guest_span_cursor_bytes(), 0));
    clean(() => assert.equal(e.guest_span_overflow_count(), 0));
    for (const {p, expected:b} of inputs) clean(() => assert.deepEqual(read(p,b.length),b,'full immutable input/code guards'));
    for (const p of allocations.reverse()) clean(() => e.guest_free(p));
    if (h.hostCtx.audio?.cleanup) clean(() => h.hostCtx.audio.cleanup());
    if (h.hostCtx.vfs?.close) clean(() => h.hostCtx.vfs.close());
    if (errors.length) throw new AggregateError(errors, 'public object/guest allocation cleanup');
    console.log('cleanup PASS context/DC/window/DLLs/guest allocations');
  }
  console.log('PASS display list server attrib contract ' + JSON.stringify({moduleSHA256, calls, observations, resourcesClosed:true}));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
