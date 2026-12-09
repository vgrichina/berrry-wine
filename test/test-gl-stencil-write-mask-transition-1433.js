'use strict';
// Windows 98 emulator compatibility: temporal masked REPLACE draws and retained stencil.
// Contracts: https://learn.microsoft.com/en-us/windows/win32/opengl/glstencilmask
// https://learn.microsoft.com/en-us/windows/win32/opengl/glstencilop
// https://learn.microsoft.com/en-us/windows/win32/opengl/glstencilfunc
// Public x86 exports only; one initial full stencil clear, no internal state setters.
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
  const h = await bootRenderHarness({fonts:'none', width:4, height:2,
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
  const output=alloc(64),query=alloc(36),observations=[];
  const error=()=>assert.equal(api('glGetError'),0);
  function integer(pname,want) {
    put(query,Buffer.alloc(36,0xa7)); api('glGetIntegerv',pname,query+16);
    const expected=Buffer.alloc(36,0xa7); expected.writeUInt32LE(want>>>0,16);
    assert.deepEqual(read(query,36),expected,'whole integer query and guards');
  }
  function mask(value) { api('glStencilMask',value); integer(0xb98,value); error(); }
  function frame(want,label) {
    assert.equal(want.length,32);
    api('glFinish'); put(output,Buffer.alloc(64,0xa7));
    api('glReadPixels',0,0,4,2,0x1908,0x1401,output+16); error();
    const expected=Buffer.alloc(64,0xa7); expected.set(want,16);
    assert.deepEqual(read(output,64),expected,label+': all eight literal RGBA pixels and guards');
    observations.push({label,rgba:Array.from(read(output+16,32))});
  }
  const rect=(left,right)=>api('glRectf',f(left),f(-1),f(right),f(1));
  function replace(writeMask,reference,left,right) {
    mask(writeMask);
    api('glStencilFunc',0x207,reference,255); integer(0xb97,reference);
    api('glStencilOp',0x1e00,0x1e00,0x1e01);
    api('glColorMask',0,0,0,0); rect(left,right);
    api('glColorMask',1,1,1,1); error();
  }
  function reveal(reference,color) {
    // KEEP prevents these independent color observations changing stored stencil.
    api('glStencilOp',0x1e00,0x1e00,0x1e00);
    api('glStencilFunc',0x202,reference,255);
    api('glColor4ub',...color); rect(-1,1);
  }
  function background() { api('glClear',0x4000); error(); } // Color only.
  try {
    gl=invoke(r(iat('LoadLibraryA')),[str('opengl32.dll')]); assert(gl); libraries.push(gl);
    user=invoke(r(iat('LoadLibraryA')),[str('user32.dll')]); assert(user); libraries.push(user);
    hwnd=api('CreateWindowExA',0,str('STATIC'),str('Stencil write mask transition'),0x10000000,
      0,0,4,2,0,0,0,0); assert(hwnd);
    dc=api('GetDC',hwnd); assert(dc); context=api('wglCreateContext',dc); assert(context);
    assert.equal(api('wglMakeCurrent',dc,context),1);
    api('glViewport',0,0,4,2); api('glDrawBuffer',0x405); api('glReadBuffer',0x405);
    api('glPixelStorei',0xd05,1);
    for (const mode of [0x1700,0x1701]) { api('glMatrixMode',mode); api('glLoadIdentity'); }
    api('glMatrixMode',0x1700);
    for (const cap of [0xbd0,0xbe2,0xbc0,0xb71,0xb90,0xc11,0xb50,0xbf2]) api('glDisable',cap);
    integer(0xd57,8); integer(0xb98,0xffffffff);
    api('glClearColor',f(0),f(0),f(1),f(1));
    mask(255); api('glClearStencil',0xaa); api('glClear',0x4400);
    api('glEnable',0xb90);
    // aa aa aa aa -> aa a5 a5 aa. The source 05 must not erase the high bits.
    replace(0x0f,0x05,-.5,.5);
    reveal(0x05,[255,0,0,255]);
    frame([
      0,0,255,255, 0,0,255,255, 0,0,255,255, 0,0,255,255,
      0,0,255,255, 0,0,255,255, 0,0,255,255, 0,0,255,255
    ],'raw reference 05 rejected: disabled high bits retained');
    reveal(0xa5,[0,255,0,255]);
    frame([
      0,0,255,255, 0,255,0,255, 0,255,0,255, 0,0,255,255,
      0,0,255,255, 0,255,0,255, 0,255,0,255, 0,0,255,255
    ],'low-nibble REPLACE stores a5 only in middle columns');
    // Change both mask and ref: aa a5 a5 aa -> aa a5 35 3a.
    replace(0xf0,0x30,0,1); background();
    reveal(0xaa,[255,0,0,255]); reveal(0xa5,[0,255,0,255]);
    reveal(0x35,[0,255,255,255]); reveal(0x3a,[255,255,0,255]);
    frame([
      255,0,0,255, 0,255,0,255, 0,255,255,255, 255,255,0,255,
      255,0,0,255, 0,255,0,255, 0,255,255,255, 255,255,0,255
    ],'high-nibble REPLACE preserves distinct low bits and untouched columns');
    // Restore the original mask with a new ref: aa a5 35 3a -> aa a9 39 3a.
    replace(0x0f,0x09,-.5,.5); background();
    reveal(0xaa,[255,0,0,255]); reveal(0xa9,[0,255,0,255]);
    reveal(0x39,[0,255,255,255]); reveal(0x3a,[255,255,0,255]);
    frame([
      255,0,0,255, 0,255,0,255, 0,255,255,255, 255,255,0,255,
      255,0,0,255, 0,255,0,255, 0,255,255,255, 255,255,0,255
    ],'restored low mask preserves independently retained a0 and 30 high bits');
    // Restore all bits on one column, keeping the other three stored values.
    replace(255,0xc7,-1,-.5); background();
    reveal(0xaa,[255,0,255,255]); // Old value must no longer match anywhere.
    frame([
      0,0,255,255, 0,0,255,255, 0,0,255,255, 0,0,255,255,
      0,0,255,255, 0,0,255,255, 0,0,255,255, 0,0,255,255
    ],'full-mask restoration rejects overwritten aa');
    reveal(0xc7,[255,0,0,255]); reveal(0xa9,[0,255,0,255]);
    reveal(0x39,[0,255,255,255]); reveal(0x3a,[255,255,0,255]);
    frame([
      255,0,0,255, 0,255,0,255, 0,255,255,255, 255,255,0,255,
      255,0,0,255, 0,255,0,255, 0,255,255,255, 255,255,0,255
    ],'full-mask REPLACE writes c7 and retains all other stored values');
    integer(0xb98,255); integer(0xb90,1); error();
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
  console.log('PASS stencil write mask transition '+JSON.stringify({moduleSHA256,calls,observations,resourcesClosed:true}));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
