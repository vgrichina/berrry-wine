'use strict';
// grGlideShamelessPlug / grEnable(GR_SHAMELESS_PLUG) ask Glide to draw a 3dfx
// logo on each swap. We ship no 3dfx artwork: the calls work, nothing is drawn.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { MiniPe } = require('./helpers/mini-pe');
const { VirtualFS } = require('../lib/filesystem');
const { createHostImports } = require('../lib/host-imports');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { systemOperation } = require('../lib/shared-heap');
const GS = require('../lib/gpu-stream');
const { Executor } = require('../lib/gpu-stream-software');
const RenderEndpoint = require('../lib/gpu-stream-render-worker');
const kernel = ['LoadLibraryA', 'GetProcAddress'];
const glide = ['grGlideInit', 'grGlideShutdown', 'grSstWinOpen', 'grSstWinClose',
  'grBufferClear', 'grBufferSwap', 'grClipWindow', 'grColorMask', 'grDepthMask',
  'grDepthBufferMode', 'grDepthBufferFunction', 'grGlideGetState', 'grGlideSetState',
  'grEnable', 'grDisable', 'grRenderBuffer', 'grSstOrigin', 'grSstIdle'];
const pe = new MiniPe({ imports: { 'KERNEL32.dll': kernel, 'glide2x.dll': glide } });
pe.label('entry'); pe.ret(); const image = pe.build('entry');
const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
const ctx = { vfs: new VirtualFS(), getMemory: () => memory.buffer, sharedHeapOperation: systemOperation };
const imports = createHostImports(ctx); imports.host.memory = memory;
const endpointMode = process.argv.includes('--endpoint');
let e, ex, endpoint, ring, ringAddr, frames = [], closes = 0, records = [];
imports.host.gpu_stream_kick = (address, mode) => {
  if (endpointMode) {
    // The production browser render endpoint, synchronously scheduled here.
    // This exercises its real software fallback and frame path; a physical
    // browser Worker/WebGL context still needs the browser integration run.
    endpoint ||= RenderEndpoint.create({ instance: { exports: e }, memory,
      backend: 'software', options: { api: 'glide' }, sendFrame(f) {
        const executor = endpoint.identity().executor;
        const raw = executor.native.readColor(executor._colorRes(executor.res.get(f.rt)));
        frames.push({ width: f.width, height: f.height, pixels: Buffer.from(f.pixels),
          raw: Buffer.from(raw.pixels), rawPitch: raw.pitch });
      } });
    const reply = endpoint.execute({ t: 'gps-kick', ring: address, mode });
    assert.equal(reply.result, 1);
    if (mode === GS.CONST.KICK_CLOSE) { endpoint.destroy(); endpoint = null; closes++; }
    return 1;
  }
  if (!ex) ex = new Executor({ getExports: () => e, getMemory: () => memory.buffer,
    presentPixels: f => frames.push({ width: f.width, height: f.height, pixels: Buffer.from(f.pixels) }) });
  if (!ring || ringAddr !== address) { ring = new GS.Ring(() => memory.buffer, address); ringAddr = address; }
  GS.drain([ring], ex, { observe: r => { records.push(r.op);
    if (r.name === 'PRESENT') {
      const raw = ex.native.readColor(ex._colorRes(ex.res.get(r.fields.rt)));
      frames.at(-1).raw = Buffer.from(raw.pixels); frames.at(-1).rawPitch = raw.pitch;
    }
  } });
  if (mode === GS.CONST.KICK_CLOSE) { ex.close(); ex = ring = null; ringAddr = 0; closes++; }
  return 1;
};
e = new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm')), imports).exports;
ctx.exports = e;
new Uint8Array(memory.buffer).set(image, e.get_staging());
assert(checkLoadPeEntry(e.load_pe(image.length))); e.set_api_log(0);
const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); return p; };
const put = (p, b) => { for (let i = 0; i < b.length; i++) e.guest_write8(p + i, b[i]); };
const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
const text = s => { const b = Buffer.from(s + '\0'), p = alloc(b.length); put(p, b); return p; };
const pc = alloc(256), stack = alloc(512), slot = alloc(4), state = alloc(400);
let calls = 0;
function api(name, args = [], target) {
  const body = []; for (const arg of [...args].reverse()) body.push(0x68, ...word(arg));
  if (target) put(slot, Buffer.from(word(target)));
  body.push(0xff, 0x15, ...word(target ? slot : pe.iat.get(name)), 0xc3);
  const code = Buffer.alloc(256, 0xcc); Buffer.from(body).copy(code); put(pc, code); e.invalidate_code_range(pc, 256);
  const frame = Buffer.alloc(512, 0x6d); frame.writeUInt32LE(0, 256); put(stack, frame);
  args.forEach((v, i) => frame.writeUInt32LE(v >>> 0, 256 - args.length * 4 + i * 4));
  frame.writeUInt32LE(pc + body.length - 1, 252 - args.length * 4);
  const saved = { ebx: 0x12345678, ebp: 0x3456789a, esi: 0x456789ab, edi: 0x56789abc };
  for (const [r, value] of Object.entries(saved)) e['set_' + r](value);
  e.clear_yield(); e.set_esp(stack + 256); e.set_eip(pc);
  for (let n = 0; n < 32 && e.get_eip(); n++) e.run(128);
  assert.equal(e.get_eip(), 0, name + ' finite x86 return');
  assert.equal(e.get_yield_reason(), 0, name + ' synchronous transport');
  assert.equal(e.get_esp() >>> 0, stack + 260, name + ' stdcall');
  assert.deepEqual(read(stack, 512), frame, name + ' whole stack');
  assert.deepEqual(read(pc, 256), code, name + ' whole code');
  for (const [r, value] of Object.entries(saved)) assert.equal(e['get_' + r]() >>> 0, value);
  calls++; return e.get_eax() >>> 0;
}
const handle = api('LoadLibraryA', [text('glide2x.dll')]); assert(handle);
const thunks = ['grGlideShamelessPlug', '_grGlideShamelessPlug@4'].map(n => api('GetProcAddress', [handle, text(n)]));
assert(thunks.every(Boolean), 'public Glide2 logo names must resolve');
assert.equal(api('GetProcAddress', [handle, text('_grGlideShamelessPlug@8')]), 0, 'reject wrong decoration');
const plug = value => api('grGlideShamelessPlug', [value], thunks[(calls & 1)]);
const open = (buffers = 2, origin = 0, resolution = 1) => assert.equal(api('grSstWinOpen', [0, resolution, 0, 0, origin, buffers, 1]), 1);
const clear = (color = 0x204060, alpha = 201) => api('grBufferClear', [color, alpha, 65535]);
const swap = () => { const n = frames.length; api('grBufferSwap', [0]); assert.equal(frames.length, n + 1); return frames.at(-1); };
const px = (f, x, y) => Array.from(f.pixels.subarray((y * f.width + x) * 4, (y * f.width + x) * 4 + 4));
const solid = f => { for (let i = 0; i < f.pixels.length; i += 4) assert.deepEqual(Array.from(f.pixels.subarray(i, i + 4)), [32,64,96,255]); };
const captureState = () => { put(state, Buffer.alloc(400, 0xa5)); api('grGlideGetState', [state + 8]); const b = read(state, 400);
  assert.deepEqual(b.subarray(0,8),Buffer.alloc(8,0xa5)); assert.deepEqual(b.subarray(392),Buffer.alloc(8,0xa5)); return b; };
const work = () => [e.glide_gps_stat(3), e.glide_gps_stat(5)];
api('grGlideInit'); open(); clear(); solid(swap());
// Every way of turning the mode on is accepted, keeps caller state, and adds
// neither pixels nor readback/upload work to a swap.
for (const on of [() => plug(1), () => plug(0xffffffff), () => api('grEnable', [3])]) {
  clear(); on(); const before = captureState(), base = work(); solid(swap());
  assert.deepEqual(work(), base, 'no logo pixel work');
  assert.deepEqual(captureState(), before, 'caller state preserved');
}
api('grDisable', [3]); plug(0); clear(); solid(swap());
// Reopening a window with the mode on is unchanged too.
plug(1); api('grSstWinClose'); assert(closes > 0); open(3, 1, 7); clear(); solid(swap());
api('grSstWinClose'); api('grGlideShutdown');
assert.equal(endpointMode ? endpoint : ex, null, 'library shutdown closes executor');
console.log(`PASS Glide shameless plug ${calls} public x86 calls (${endpointMode ? 'render endpoint software' : 'direct software'}): names/ABI/no overlay`);
