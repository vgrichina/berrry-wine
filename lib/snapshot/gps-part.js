'use strict';
// snapshot/gps-part.js -- the `gps` snapshot part: GPU stream v2 consumers
// (Glide, D3DIM, GL, D3D9 bridges; docs/snapshot.md, stage C).
//
//   tl;dr
//   The SOFTWARE executor keeps every pixel, depth sample and texture level
//   in the main wasm memory (Native.Device allocates through guest_alloc),
//   so its JS side is plain data: resource/shader/layout/sampler tables and
//   block descriptors that point into the restored memory. Saved whole;
//   restore opens a fresh executor on the bridge (a canvas, no allocation)
//   and assigns the saved tables, the native device rebuilt without its
//   constructor (which would allocate in the restored heap).
//   Refuses: a WebGL executor (S10 re-upload not built), a render-Worker or
//   Node render-owner route, a dump tee.
const codec = require('./codec');

const EXEC_WIRING = new Set(['options', 'canvas', 'nowMs']);
const DEVICE_WIRING = new Set(['options']);

function registerGpsPart(registry, ctx) {
  const SoftwareExec = require('../gpu-stream-software');
  const Native = require('../d3d9-software-backend');
  const bridges = () => {
    const out = [];
    const add = (api, b) => { if (b) out.push([api, b]); };
    add('glide', ctx.glideBridge);
    add('d3dim', ctx.d3dimBridge);
    add('gl', ctx.getGlGpsBridge && ctx.getGlGpsBridge());
    add('d3d9', ctx.getD3d9GpsBridge && ctx.getD3d9GpsBridge());
    return out;
  };
  const opened = b => !!(b.executor || b.nodeOwner || b.endpointReady || b.endpoint);
  const softwareExecutor = b => b.executor instanceof SoftwareExec.Executor;
  const pick = () => bridges().filter(([, b]) => opened(b)).map(([api, b]) => {
    const ex = b.executor, o = {};
    for (const k of Object.keys(ex)) if (!EXEC_WIRING.has(k) && typeof ex[k] !== 'function') o[k] = ex[k];
    return [api, { exec: o, stats: b.stats }];
  });
  const copts = {
    classes: { NativeDevice: Native.Device },
    // *CpuMs are wall-clock profiling tallies, not state.
    skip: (k, v, path) => typeof v === 'function' || /CpuMs$/.test(k) ||
      (/^\$\[\d+\]\[1\]\.exec\.native$/.test(path) && DEVICE_WIRING.has(k)),
  };
  registry.register({
    id: 'gps', version: 1, stage: 'C', owner: 'lib/gpu-stream-host.js', after: ['renderer'],
    claims: ['Bridge', 'Executor'],
    quiesce: () => {
      for (const [api, b] of bridges()) {
        if (!opened(b)) continue;
        if (b.nodeOwner || b.endpointReady || b.endpoint) return `${api}: GPU stream render-Worker route (stage C: not saved)`;
        if (b.dump) return `${api}: GPU stream dump tee attached`;
        if (!softwareExecutor(b)) return `${api}: WebGL GPU stream executor (S10 texture re-upload not built)`;
        if (b.workerAsyncError) return `${api}: pending executor error`;
      }
      return null;
    },
    save: () => codec.encode(pick(), copts),
    digest: () => codec.digest(pick(), copts),
    restore: ({ json, blobs }) => {
      const saved = codec.decode(json, blobs, copts);
      const live = new Map(bridges());
      for (const [api, b] of live) if (opened(b) && b._closeLocal) b._closeLocal();
      for (const [api, rec] of saved) {
        let b = live.get(api);
        if (!b && api === 'd3dim' && ctx.ensureD3dimGpsBridge) b = ctx.ensureD3dimGpsBridge();
        if (!b && api === 'gl' && ctx.ensureGlGpsBridge) b = ctx.ensureGlGpsBridge();
        if (!b && api === 'd3d9' && ctx.ensureD3d9GpsBridge) b = ctx.ensureD3d9GpsBridge();
        if (!b) throw new Error(`snapshot gps: no ${api} bridge after boot`);
        const ex = b._openLocal();
        if (!(ex instanceof SoftwareExec.Executor)) throw new Error(`snapshot gps: ${api} bridge opened a non-software executor on restore`);
        Object.assign(ex, rec.exec);
        if (ex.native) {
          ex.native.options = { width: ex.native.width, height: ex.native.height,
            getExports: ex.options.getExports, getMemory: ex.options.getMemory };
          if (ex.canvas) { ex.canvas.width = ex.width; ex.canvas.height = ex.height; }
        }
        b.executor = ex;
        codec.assignInPlace(b.stats, rec.stats);
      }
    },
  });
}

module.exports = { registerGpsPart };
