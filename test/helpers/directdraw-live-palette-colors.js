'use strict';
// Published COM vtables in the shipped module; real production conversion.
const { checkLoadPeEntry } = require('../../lib/process-boot');
const assert=require('assert/strict'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const root=path.resolve(__dirname,'../..');
const regions=require(root+'/lib/region-map.generated'),apis=require(root+'/src/api_table.json');
module.exports=async function(){
const wasm=fs.readFileSync(process.env.WINE_PALETTE_MODULE || root+'/build/wine-assembly.wasm');
console.log('module sha256',crypto.createHash('sha256').update(wasm).digest('hex'));
let uploads=0;
const h=await require('../render-helper').bootRenderHarness({prebuiltModule:await WebAssembly.compile(wasm),fonts:'none',width:4,height:1,beforeInstantiate(ctx,host){
const upload=host.gdi_surface_upload;host.gdi_surface_upload=(...args)=>{uploads++;return upload(...args);};
}});
const e=h.exports,memory=h.memory;
const pe=fs.readFileSync(root+'/test/binaries/calc.exe');new Uint8Array(memory.buffer).set(pe,e.get_staging());assert(checkLoadPeEntry(e.load_pe(pe.length)));e.init_dx_com_thunks();
  const read = p => e.guest_read32(p) >>> 0;
  const write = (p, n) => e.guest_write32(p, n >>> 0);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); return p; };
  const snapshot = (p, n) => Array.from({ length: n }, (_, i) => e.guest_read8(p + i));
  const fill = (p, n, value) => { for (let i = 0; i < n; i++) e.guest_write8(p + i, value); };
  const stack = alloc(8192) + 4096;
  let calls = 0;
  function invoke(args, object, slot, target) {
    const code = [], word = n => code.push(n & 255, (n >>> 8) & 255, (n >>> 16) & 255, n >>> 24);
    for (const arg of args.slice().reverse()) { code.push(0x68); word(arg); }
    if (object) {
      assert(read(read(object) + slot * 4), 'published COM method');
      code.push(0xb8); word(object);
      code.push(0x8b, 0x00, 0xff, 0x90); word(slot * 4);
    } else { code.push(0xb8); word(target); code.push(0xff, 0xd0); }
    const result = alloc(8);
    code.push(0xa3); word(result);
    code.push(0x89, 0x25); word(result + 4); code.push(0xc3);
    const pc = alloc(code.length);
    code.forEach((b, i) => e.guest_write8(pc + i, b));
    e.set_esp(stack); e.call_func(pc, 0, 0, 0, 0);
    for (let n = 0; n < 100 && e.get_eip(); n++) e.run(10000);
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(read(result + 4), stack - 20, 'exact COM stdcall cleanup');
    assert.equal(e.get_esp() >>> 0, stack - 16, 'caller RET');
    calls++;
    return read(result);
  }
  const com = (obj, slot, ...args) => invoke([obj, ...args], obj, slot);
  const ok = hr => assert.equal(hr, 0);
  const guid = words => { const p = alloc(16); words.forEach((n, i) => write(p + i * 4, n)); return p; };
  const iid7 = guid([0x15e65ec0, 0x11d23b9c, 0x60002fb9, 0x5bea9797]);
  const out = alloc(4), dv = new DataView(memory.buffer);
  const thunkWa = regions.BASE.THUNK_BASE;
  const thunk = (thunkWa - e.get_guest_base() + e.get_image_base()) >>> 0;
  const saved = dv.getUint32(thunkWa + 4, true);
  try {
    dv.setUint32(thunkWa + 4, apis.find(a => a.name === 'DirectDrawCreateEx').id, true);
    ok(invoke([0, out, iid7, 0], 0, 0, thunk));
  } finally { dv.setUint32(thunkWa + 4, saved, true); }
  const dd = read(out); assert(dd); ok(com(dd, 20, 0, 8));


const hwnd=0x10001;
h.renderer.createWindow(hwnd,0x10000000,0,0,4,1,'Palette',0);
e.wnd_table_set(hwnd,0);e.ctrl_set_geom(hwnd,0,0,4,1);e.wnd_set_style_export(hwnd,0x10000000);e.test_gdi_client_rect_set(hwnd,0,0,4,1);
e.test_dx_set_process_state(4,1,8,1,hwnd,1,0);
const desc=alloc(124);fill(desc,124,0);
for(const [o,v] of [[0,124],[4,0x1007],[8,1],[12,4],[72,32],[76,0x60],[84,8],[104,0x200]])write(desc+o,v);
ok(com(dd,6,desc,out,0));const surface=read(out);
const input=alloc(1024);fill(input,1024,0);
write(input+68,0x04332211);write(input+72,0x08665544);
ok(com(dd,5,4,input,out,0));const palette=read(out);
ok(com(surface,31,palette));
// Attachment exposes the real production presentation cache, never native pixels.
let canvas;const attach=h.renderer.attachWindowSurface.bind(h.renderer);
h.renderer.attachWindowSurface=(hwnd,c,...rest)=>{canvas=c;return attach(hwnd,c,...rest);};
const lock=alloc(124);write(lock,124);ok(com(surface,25,0,lock,1,0));
const bits=read(lock+36);assert(bits);assert.equal(read(lock+16),4);
[17,18,17,18].forEach((v,i)=>e.guest_write8(bits+i,v));ok(com(surface,32,0));
assert(canvas?._waCanonicalPresentation,'real canonical DirectDraw presentation');
const presentation=canvas._waCanonicalPresentation;
assert.equal(presentation.surface.bpp,8);
assert.equal(presentation.bitsWa,e.guest_to_wasm(bits)>>>0,'same allocated surface backing');
let conversions=0;const context=canvas.getContext('2d'),put=context.putImageData.bind(context);
let uploadedRGBA;
context.putImageData=(...args)=>{conversions++;uploadedRGBA=Array.from(args[0].data);return put(...args);};
const pixels=()=>Array.from(context.getImageData(0,0,4,1).data);
assert.deepEqual(pixels(),[17,34,51,255,68,85,102,255,17,34,51,255,68,85,102,255]);
const beforeIndices=snapshot(bits,4), beforeUploads=uploads,beforeConversions=conversions;
const output=alloc(1024);ok(com(palette,4,0,0,256,output));const beforePalette=snapshot(output,1024);
write(input,0x0cca3917);ok(com(palette,6,0,17,1,input));
assert.equal(uploads,beforeUploads+1,'SetEntries produces next real upload');
assert.deepEqual(pixels(),[23,57,202,255,68,85,102,255,23,57,202,255,68,85,102,255]);
assert.equal(conversions,beforeConversions+1,'next real canonical conversion flush');
assert.deepEqual(uploadedRGBA,[23,57,202,255,68,85,102,255,23,57,202,255,68,85,102,255],
  'literal RGBA at real putImageData upload boundary');
assert.deepEqual(snapshot(bits,4),beforeIndices,'every index byte unchanged');
ok(com(palette,4,0,0,256,output));const expected=beforePalette.slice();expected.splice(68,4,23,57,202,12);
assert.deepEqual(snapshot(output,1024),expected,'one entry changes; every other palette byte unchanged');
assert.equal(com(surface,2),0);assert.equal(com(palette,2),0);assert.equal(com(dd,2),0);
console.log(JSON.stringify({passed:true,calls,uploads,conversions,beforeIndices,afterRGBA:[23,57,202,255,68,85,102,255,23,57,202,255,68,85,102,255],boundary:'production GdiSurface conversion/Canvas upload cache; native display untested'}));
};
