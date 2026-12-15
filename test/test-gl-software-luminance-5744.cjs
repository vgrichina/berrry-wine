'use strict';
// Windows 98 emulator software GL internal luminance compatibility.
// OpenGL 1.1 (4 March 1997), section 3.8, tables 3.7/3.8: L=R, LA=(R,A).
// Section 3.8.5 table 3.10: L preserves fragment alpha; LA replaces/modulates it.
// https://registry.khronos.org/OpenGL/specs/gl/glspec11.pdf
// Literal reference bytes below are independent of emulator converters.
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
  console.log(JSON.stringify({moduleSHA256, inputsSHA256:Object.fromEntries([
    __filename, 'test/render-helper.js', 'test/helpers/gl-owned-host.js',
    'lib/d3dim-render-worker.js', 'lib/gl-command-stream.js', 'tools/kernel32-native-fixture.js', 'lib/process-boot.js',
    'src/09a8g-gl-raster.wat', 'src/09a8t-gl-texture.wat', 'src/09a8e-gl-state.wat',
    'src/09a8b-handlers-opengl.wat'].map(p => [p, crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')]))}));
  const queued = process.env.GL5744_QUEUED === '1', control = process.env.GL5744_CONTROL || null;
  assert([null,'red','alpha','sub-red','sub-alpha','sub-internal'].includes(control));
  let memory, replay, replayAt, replayed = 0;
  const packets = [];
  function d3d(op, at) {
    if (!queued) return 0;
    if (op === 0x20005) {
      const d = new Uint32Array(memory.buffer, at, 4);
      packets.push({state:Buffer.from(new Uint8Array(memory.buffer,d[0],d[1])),
        record:Buffer.from(new Uint8Array(memory.buffer,d[2],d[3]))});
      assert(packets.length <= 8, 'bounded queued draw count'); return 1;
    }
    if (op === 0x20001) {
      for (const packet of packets.splice(0)) {
        assert(packet.state.length + packet.record.length + 16 <= 8192);
        const desc = new Uint32Array(memory.buffer,replayAt,4);
        desc.set([replayAt+16,packet.state.length,replayAt+16+packet.state.length,packet.record.length]);
        new Uint8Array(memory.buffer,desc[0],packet.state.length).set(packet.state);
        new Uint8Array(memory.buffer,desc[2],packet.record.length).set(packet.record);
        assert.equal(replay.execute({opcode:0x20005,wa:replayAt}),1); replayed++;
      }
      return 1;
    }
    return 0;
  }
  const h = await bootRenderHarness({fonts:'none', width:4, height:2,
    prebuiltModule:new WebAssembly.Module(wasm),
    extraHostOverrides:{gpu_gl_call:ownedGlCall(() => memory, {gps:0,d3d})}});
  memory = h.memory;
  // A second instance on the same memory, using the existing render endpoint.
  // Deterministic queued entry replay; no OS Worker, browser or GPU acceptance.
  const render = queued ? await bootRenderHarness({fonts:'none',memory,
    prebuiltModule:h.module,extraHostOverrides:{gpu_gl_call:()=>{throw Error('render called host');}}}) : null;
  const e = h.exports, pe = makeFixture(), allocations = [], inputs = [];
  console.log(JSON.stringify({fixtureSHA256:crypto.createHash('sha256').update(pe).digest('hex'),queued,control}));
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  if (render) {
    render.exports.d3dim_worker_init(e.get_image_base());
    replay = require('../lib/d3dim-render-worker').create({instance:render.instance,memory});
    const area = alloc(8192); replayAt = e.guest_to_wasm(area) >>> 0;
  }
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const read = (p, n) => Buffer.from(Array.from({length:n}, (_, i) => e.guest_read8(p + i)));
  const r = p => e.guest_read32(p) >>> 0;
  function input(b) {
    const p = alloc(b.length + 32), expected = Buffer.alloc(b.length + 32, 0x79);
    expected.set(b, 16); put(p, expected); inputs.push({p, expected}); return p + 16;
  }
  const str = s => input(Buffer.from(s + '\0'));
  const stackArea = alloc(4096), stack = stackArea + 2048;
  let calls = 0;
  function invoke(entry, args) {
    const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
    for (const arg of args.slice().reverse()) { body.push(0x68); word(arg); }
    body.push(0xb8); word(entry); body.push(0xff, 0xd0, 0xc3);
    const code = input(Buffer.from(body));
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
    for (const {p, expected:b} of inputs) assert.deepEqual(read(p, b.length), b, 'full input/code and guards');
    assert.equal(e.guest_span_cursor_bytes(), 0); calls++;
    return e.get_eax() >>> 0;
  }
  const libraries = [], cache = new Map(); let gl = 0, user = 0, hwnd = 0, dc = 0, context = 0, texture = 0;
  function api(name, ...args) {
    assert.equal(args.length, apis.find(a => a.name === name).nargs, name + ' public argument count');
    if (!cache.has(name)) {
      const p = invoke(r(iat('GetProcAddress')), [/^(gl|wgl)/.test(name) ? gl : user, str(name)]);
      assert(p, name); assert.equal(r(p + 4), apis.find(a => a.name === name).id, 'public export identity');
      cache.set(name, p);
    }
    return invoke(cache.get(name), args);
  }
  const f = x => new Uint32Array(new Float32Array([x]).buffer)[0];
  const output = alloc(64), query = alloc(48), observations = [];
  const error = () => assert.equal(api('glGetError'), 0);
  function integer(name, args, value) {
    put(query, Buffer.alloc(48, 0xa7)); api(name, ...args, query + 16);
    const expected = Buffer.alloc(48, 0xa7); expected.writeUInt32LE(value, 16);
    assert.deepEqual(read(query, 48), expected, name + ': exact four output bytes and guards');
  }
  // Four texels, ordered bottom-left to top-right; every R/G/B/A differs.
  const source = [64,128,192,96, 200,80,40,160, 32,160,96,224, 240,48,128,32];
  // Subimage is one column, with UNPACK_ALIGNMENT=8 and poisoned row padding.
  const sub = [120,56,208,64, 0x79,0x79,0x79,0x79, 80,176,24,192, 0x79,0x79,0x79,0x79];
  const expected = {
    L: {
      initial: {replace:[64,64,64,128, 200,200,200,128, 32,32,32,128, 240,240,240,128],
        modulate:[32,16,32,128, 100,50,100,128, 16,8,16,128, 120,60,120,128]},
      sub: {replace:[64,64,64,128, 120,120,120,128, 32,32,32,128, 80,80,80,128],
        modulate:[32,16,32,128, 60,30,60,128, 16,8,16,128, 40,20,40,128]},
    },
    LA: {
      initial: {replace:[64,64,64,96, 200,200,200,160, 32,32,32,224, 240,240,240,32],
        modulate:[32,16,32,48, 100,50,100,80, 16,8,16,112, 120,60,120,16]},
      sub: {replace:[64,64,64,96, 120,120,120,64, 32,32,32,224, 80,80,80,192],
        modulate:[32,16,32,48, 60,30,60,32, 16,8,16,112, 40,20,40,96]},
    },
    RGB: {
      initial: {replace:[64,128,192,128, 200,80,40,128, 32,160,96,128, 240,48,128,128],
        modulate:[32,32,96,128, 100,20,20,128, 16,40,48,128, 120,12,64,128]},
      sub: {replace:[64,128,192,128, 120,56,208,128, 32,160,96,128, 80,176,24,128],
        modulate:[32,32,96,128, 60,14,104,128, 16,40,48,128, 40,44,12,128]},
    },
    RGBA: {
      initial: {replace:[64,128,192,96, 200,80,40,160, 32,160,96,224, 240,48,128,32],
        modulate:[32,32,96,48, 100,20,20,80, 16,40,48,112, 120,12,64,16]},
      sub: {replace:[64,128,192,96, 120,56,208,64, 32,160,96,224, 80,176,24,192],
        modulate:[32,32,96,48, 60,14,104,32, 16,40,48,112, 40,44,12,96]},
    },
  };
  // GL1.1 table 6.1: texture readback uses (L,0,0,1)/(L,0,0,A),
  // unlike the replicated RGB values used by texture sampling.
  const storage = {
    L: {initial:[64,0,0,255,200,0,0,255,32,0,0,255,240,0,0,255],
      sub:[64,0,0,255,120,0,0,255,32,0,0,255,80,0,0,255]},
    LA: {initial:[64,0,0,96,200,0,0,160,32,0,0,224,240,0,0,32],
      sub:[64,0,0,96,120,0,0,64,32,0,0,224,80,0,0,192]},
    RGB: {initial:[64,128,192,255,200,80,40,255,32,160,96,255,240,48,128,255],
      sub:[64,128,192,255,120,56,208,255,32,160,96,255,80,176,24,255]},
    RGBA: {initial:[64,128,192,96,200,80,40,160,32,160,96,224,240,48,128,32],
      sub:[64,128,192,96,120,56,208,64,32,160,96,224,80,176,24,192]},
  };
  function stored(want, label) {
    put(output,Buffer.alloc(64,0xa7));
    api('glGetTexImage',0xde1,0,0x1908,0x1401,output+16); error();
    const expected=Buffer.alloc(64,0xa7); expected.set(want,16);
    assert.deepEqual(read(output,64),expected,label+': literal texture return and full guards');
  }
  // Spatial expansion only: each literal texel covers two framebuffer pixels.
  const expand = texels => Buffer.concat(Array.from({length:4}, (_, i) =>
    Buffer.from([...texels.slice(i*4,i*4+4), ...texels.slice(i*4,i*4+4)])));
  function draw(mode, want, label) {
    api('glTexEnvi', 0x2300, 0x2200, mode);
    integer('glGetTexEnviv', [0x2300, 0x2200], mode);
    integer('glGetIntegerv', [0x8069], texture);
    api('glBegin', 7);
    for (const [x,y,s,t] of [[-1,-1,0,0],[1,-1,1,0],[1,1,1,1],[-1,1,0,1]]) {
      api('glTexCoord2f', f(s), f(t)); api('glVertex2f', f(x), f(y));
    }
    api('glEnd'); api('glFinish'); put(output, Buffer.alloc(64, 0xa7));
    api('glReadPixels', 0, 0, 4, 2, 0x1908, 0x1401, output + 16); error();
    const expected = Buffer.alloc(64, 0xa7); expected.set(expand(want), 16);
    assert.deepEqual(read(output, 64), expected, label + ': full literal RGBA buffer and guards');
    observations.push({label, mode, texture, rgbaSHA256:crypto.createHash('sha256').update(read(output + 16, 32)).digest('hex')});
  }
  try {
    gl = invoke(r(iat('LoadLibraryA')), [str('opengl32.dll')]); assert(gl); libraries.push(gl);
    user = invoke(r(iat('LoadLibraryA')), [str('user32.dll')]); assert(user); libraries.push(user);
    hwnd = api('CreateWindowExA', 0, str('STATIC'), str('Texture environment transition'), 0x10000000,
      0, 0, 4, 2, 0, 0, 0, 0); assert(hwnd);
    dc = api('GetDC', hwnd); assert(dc);
    context = api('wglCreateContext', dc); assert(context);
    assert.equal(api('wglMakeCurrent', dc, context), 1);
    api('glViewport', 0, 0, 4, 2); api('glDrawBuffer', 0x405); api('glReadBuffer', 0x405);
    api('glPixelStorei', 0xd05, 1);
    for (const mode of [0x1700,0x1701]) { api('glMatrixMode', mode); api('glLoadIdentity'); }
    api('glPixelStorei', 0xcf5, 1);
    // Re-specify one bound object across L, LA and RGB/RGBA control formats.
    put(query, Buffer.alloc(48, 0xa7)); api('glGenTextures', 1, query + 16);
    texture = r(query + 16); assert(texture);
    const generated = Buffer.alloc(48, 0xa7); generated.writeUInt32LE(texture, 16);
    assert.deepEqual(read(query, 48), generated, 'generated name full output and guards');
    api('glBindTexture', 0xde1, texture); assert.equal(api('glIsTexture', texture), 1);
    for (const pname of [0x2800,0x2801]) api('glTexParameteri', 0xde1, pname, 0x2600);
    api('glEnable', 0xde1); api('glColor4f', f(.5), f(.25), f(.5), f(.5)); error();
    for (const [internal, kind] of [[0x1909,'L'],[0x8040,'L'],[0x190a,'LA'],[0x8045,'LA'],
        [0x1907,'RGB'],[0x1908,'RGBA']]) {
      const src=source.slice(), subSource=sub.slice();
      if(control==='red')src[0]=72;
      if(control==='alpha' && kind==='LA')src[3]=112;
      if(control==='sub-red')subSource[0]=136;
      if(control==='sub-alpha' && kind==='LA')subSource[3]=80;
      const texels=input(Buffer.from(src)), patch=input(Buffer.from(subSource));
      api('glPixelStorei', 0xcf5, 8);
      api('glTexImage2D', 0xde1, 0, internal, 2, 2, 0, 0x1908, 0x1401, texels); error();
      integer('glGetTexLevelParameteriv', [0xde1,0,0x1003], internal);
      integer('glGetTexLevelParameteriv', [0xde1,0,0x1000], 2);
      integer('glGetTexLevelParameteriv', [0xde1,0,0x1001], 2);
      for (const [phase, values] of Object.entries(expected[kind])) {
        let selected=internal;
        if (phase === 'sub') {
          if(control==='sub-internal' && kind==='L') {
            selected=0x1908;
            api('glTexImage2D',0xde1,0,selected,2,2,0,0x1908,0x1401,texels);
          }
          api('glTexSubImage2D', 0xde1, 0, 1, 0, 1, 2, 0x1908, 0x1401, patch);
        }
        integer('glGetTexLevelParameteriv', [0xde1,0,0x1003], selected);
        draw(0x1e01, values.replace, internal.toString(16) + ' ' + phase + ' REPLACE');
        draw(0x2100, values.modulate, internal.toString(16) + ' ' + phase + ' MODULATE');
        stored(storage[kind][phase],internal.toString(16)+' '+phase);
      }
    }
  } finally {
    if (replay) { replay.fence(); replay.destroy(); }
    assert.equal(packets.length,0,'all queued draws consumed');
    const errors = [], clean = fn => { try { fn(); } catch (error) { errors.push(error); } };
    if (texture) clean(() => {
      const name = Buffer.alloc(4); name.writeUInt32LE(texture);
      api('glDeleteTextures', 1, input(name));
      assert.equal(api('glIsTexture', texture), 0);
      integer('glGetIntegerv', [0x8069], 0); error();
    });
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
    for (const p of allocations.reverse()) clean(() => e.guest_free(p));
    if (errors.length) throw new AggregateError(errors, 'public object/guest allocation cleanup');
    console.log('cleanup PASS texture/context/DC/window/DLLs/guest allocations');
  }
  assert.equal(replayed,queued ? 24 : 0,'every requested software draw used the selected route');
  console.log('PASS software internal luminance 5744 ' + JSON.stringify({moduleSHA256, calls, queued, replayed, observations, resourcesClosed:true}));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
