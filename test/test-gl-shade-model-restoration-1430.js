'use strict';
// Windows 98 emulator rendering compatibility: public x86 SMOOTH -> FLAT -> SMOOTH on one RGB triangle.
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
  const h = await bootRenderHarness({fonts:'none', width:4, height:4,
    prebuiltModule:new WebAssembly.Module(wasm),
    extraHostOverrides:{gpu_gl_call:ownedGlCall(() => memory, {gps:0})}});
  memory = h.memory;
  const e = h.exports, pe = makeFixture(), allocations = [], inputs = [];
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (p,b) => b.forEach((v,i) => e.guest_write8(p+i,v));
  const read = (p,n) => Buffer.from(Array.from({length:n}, (_,i) => e.guest_read8(p+i)));
  const r = p => e.guest_read32(p) >>> 0;
  function input(b) {
    const p = alloc(b.length+32), expected = Buffer.alloc(b.length+32,0x79);
    expected.set(b,16); put(p,expected); inputs.push({p,expected}); return p+16;
  }
  const str = s => input(Buffer.from(s+'\0'));
  const stackArea = alloc(4096), stack = stackArea+2048;
  let calls = 0;
  function invoke(entry,args) {
    const body = [], word = v => { const b=Buffer.alloc(4); b.writeUInt32LE(v>>>0); body.push(...b); };
    for (const arg of args.slice().reverse()) { body.push(0x68); word(arg); }
    body.push(0xb8); word(entry); body.push(0xff,0xd0,0xc3);
    const code = input(Buffer.from(body));
    put(stackArea,Buffer.alloc(4096,0xa5)); e.guest_write32(stack,0);
    const expected = read(stackArea,4096), base = stack-args.length*4;
    args.forEach((v,i) => expected.writeUInt32LE(v>>>0,base-stackArea+i*4));
    expected.writeUInt32LE(code+body.length-1,base-stackArea-4);
    const saved={ebx:0x12345678,esi:0x23456789,edi:0x3456789a,ebp:0x456789ab};
    for (const [reg,v] of Object.entries(saved)) e['set_'+reg](v);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i=0;i<64 && e.get_eip();i++) {
      e.run(64);
      if (e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(),5,'only DLL unload yield');
        const out=require('../lib/dll-loader').serviceDllUnload({exports:e,memoryBuffer:memory.buffer});
        assert(out && !out.terminal);
      }
    }
    assert.equal(e.get_eip(),0,'bounded guest return');
    assert.equal(e.get_esp()>>>0,stack+4,'stdcall cleanup');
    assert.deepEqual(read(stackArea,4096),expected,'full caller stack and guards');
    for (const [reg,v] of Object.entries(saved)) assert.equal(e['get_'+reg]()>>>0,v,reg);
    for (const {p,expected:b} of inputs) assert.deepEqual(read(p,b.length),b,'full input/code and guards');
    assert.equal(e.guest_span_cursor_bytes(),0); calls++;
    return e.get_eax()>>>0;
  }
  const libraries=[],cache=new Map(); let gl=0,user=0,hwnd=0,dc=0,context=0;
  function api(name,...args) {
    const definition=apis.find(a=>a.name===name); assert(definition,name);
    assert.equal(definition.convention,'stdcall');
    assert.equal(args.length,definition.nargs,name+' public argument count');
    if (!cache.has(name)) {
      const p=invoke(r(iat('GetProcAddress')),[/^(gl|wgl)/.test(name)?gl:user,str(name)]);
      assert(p,name); assert.equal(r(p+4),definition.id,'public export identity'); cache.set(name,p);
    }
    return invoke(cache.get(name),args);
  }
  const f=x=>new Uint32Array(new Float32Array([x]).buffer)[0];
  const output=alloc(96),query=alloc(48),observations=[];
  const error=()=>assert.equal(api('glGetError'),0);
  function integers(pname,want) {
    put(query,Buffer.alloc(48,0xa7)); api('glGetIntegerv',pname,query+16);
    const expected=Buffer.alloc(48,0xa7);
    want.forEach((v,i)=>expected.writeUInt32LE(v>>>0,16+i*4));
    assert.deepEqual(read(query,48),expected,'whole query and guards');
  }
  // Bottom row first; fixed literals authored before executing the test.
  // Window vertices (0,0), (4,0), (0,4) carry R, G, B respectively.
  // At center (x+.5,y+.5): G=(x+.5)/4, B=(y+.5)/4, R=1-G-B.
  // The top-left fill convention excludes the descending diagonal centers.
  // All three vertices remain inside the clip volume.
  const K=[0,0,0,255], B=[0,0,255,255];
  const smooth=[
    [191,32,32,255], [128,96,32,255], [64,159,32,255], K,
    [128,32,96,255], [64,96,96,255], K, K,
    [64,32,159,255], K, K, K,
    K, K, K, K
  ].flat();
  const flat=[B,B,B,K, B,B,K,K, B,K,K,K, K,K,K,K].flat();
  assert.notDeepEqual(smooth,flat);
  function draw(mode,pixels,label) {
    api('glShadeModel',mode); integers(0xb54,[mode]);
    integers(0xba2,[0,0,4,4]);
    api('glClear',0x4000); api('glBegin',4);
    for (const [x,y,color] of [[-1,-1,[1,0,0,1]],[1,-1,[0,1,0,1]],[-1,1,[0,0,1,1]]]) {
      api('glColor4f',...color.map(f)); api('glVertex3f',f(x),f(y),0);
    }
    api('glEnd');
    // Current color after glEnd is a decoy, not the triangle's provoking color.
    api('glColor4f',f(1),f(1),f(0),f(1)); api('glFinish');
    put(output,Buffer.alloc(96,0xa7));
    api('glReadPixels',0,0,4,4,0x1908,0x1401,output+16); error();
    assert.equal(pixels.length,64);
    const expected=Buffer.alloc(96,0xa7); expected.set(pixels,16);
    assert.deepEqual(read(output,96),expected,label+': all 16 literal RGBA pixels and both guards');
    const rgba=Array.from(read(output+16,64));
    observations.push({label,mode,rgba}); return rgba;
  }
  try {
    gl=invoke(r(iat('LoadLibraryA')),[str('opengl32.dll')]); assert(gl); libraries.push(gl);
    user=invoke(r(iat('LoadLibraryA')),[str('user32.dll')]); assert(user); libraries.push(user);
    hwnd=api('CreateWindowExA',0,str('STATIC'),str('Shade model restoration'),0x10000000,
      0,0,4,4,0,0,0,0); assert(hwnd);
    dc=api('GetDC',hwnd); assert(dc); context=api('wglCreateContext',dc); assert(context);
    assert.equal(api('wglMakeCurrent',dc,context),1);
    api('glViewport',0,0,4,4); api('glDrawBuffer',0x405); api('glReadBuffer',0x405);
    api('glPixelStorei',0xd05,1);
    for (const mode of [0x1700,0x1701]) { api('glMatrixMode',mode); api('glLoadIdentity'); }
    api('glClearColor',f(0),f(0),f(0),f(1));
    integers(0xb54,[0x1d01]);
    const first=draw(0x1d01,smooth,'initial SMOOTH');
    const solid=draw(0x1d00,flat,'FLAT original third vertex blue');
    const restored=draw(0x1d01,smooth,'restored SMOOTH');
    assert.deepEqual(restored,first,'later smooth exactly restores every pixel');
    assert.notDeepEqual(restored,solid,'restored interpolation differs from flat');
  } finally {
    const errors=[],clean=fn=>{try {fn();} catch (error) {errors.push(error);}};
    if (context) {
      clean(()=>assert.equal(api('wglMakeCurrent',0,0),1));
      clean(()=>assert.equal(api('wglGetCurrentContext'),0));
      clean(()=>assert.equal(api('wglGetCurrentDC'),0));
      clean(()=>assert.equal(api('wglDeleteContext',context),1));
    }
    if (dc) clean(()=>assert.equal(api('ReleaseDC',hwnd,dc),1));
    if (hwnd) {
      clean(()=>assert.equal(api('DestroyWindow',hwnd),1));
      clean(()=>assert.equal(api('IsWindow',hwnd),0));
    }
    for (const library of libraries.reverse()) clean(()=>assert.equal(invoke(r(iat('FreeLibrary')),[library]),1));
    clean(()=>assert.equal(e.guest_span_cursor_bytes(),0));
    clean(()=>assert.equal(e.guest_span_overflow_count(),0));
    for (const p of allocations.reverse()) clean(()=>e.guest_free(p));
    if (errors.length) throw new AggregateError(errors,'public object/guest allocation cleanup');
    console.log('cleanup PASS context/DC/window/DLLs/guest allocations');
  }
  console.log('PASS shade model restoration '+JSON.stringify({moduleSHA256,calls,observations,resourcesClosed:true}));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
