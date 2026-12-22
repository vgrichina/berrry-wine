// Native core of the GPU stream v2 software executor (lib/gpu-stream-software.js):
// draw snapshots onto the production WAT shader VM and quad rasterizer.
// JavaScript performs bounded format packing/ownership only: no shader execution,
// triangle coverage, interpolation, depth testing or pixel shading lives here.
// (The old D3D9 command-stream host part went with lib/d3d9-host.js, 2026-11-17.)
(function(root, factory) {
  const node = typeof module !== 'undefined' && module.exports;
  const api = factory(node ? require('./d3d-shader-ir') : root.D3DShaderIR,
    node ? require('./d3d-geometry-batches') : root.D3DGeometryBatches,
    node ? require('./render-clear') : root.RenderClear);
  if (node) module.exports = api; else root.D3D9SoftwareBackend = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function(IR, Geometry, Clear) {
  'use strict';
  function invalid(message) { throw new Error(`D3D9 software: ${message}`); }
  // A private, frozen copy of a draw snapshot, charged against `budget`
  // bytes, so nothing the caller still holds can change a draw in flight.
  // Typed-array elements cannot be frozen; only this device reads the copies.
  function copyPayload(value, budget) {
    const ancestors = new Set(), copies = new WeakMap();
    let bytes = 0;
    const charge = n => { bytes += n; if (bytes > budget) invalid('render payload exceeds available byte budget'); };
    function copy(v) {
      if (v === null || v === undefined || typeof v === 'boolean' || typeof v === 'number') { charge(8); return v; }
      if (typeof v === 'string') { charge(8 + v.length * 2); return v; }
      if (typeof v !== 'object') invalid('render payload must contain only data');
      if (ancestors.has(v)) invalid('cyclic render payload');
      if (copies.has(v)) return copies.get(v);
      if (ArrayBuffer.isView(v)) {
        charge(16 + v.byteLength);
        const buffer = new Uint8Array(v.buffer, v.byteOffset, v.byteLength).slice().buffer;
        const result = v instanceof DataView ? new DataView(buffer) : new v.constructor(buffer);
        copies.set(v, result); return result;
      }
      if (v instanceof ArrayBuffer || (typeof SharedArrayBuffer !== 'undefined' && v instanceof SharedArrayBuffer)) {
        charge(16 + v.byteLength);
        const result = new Uint8Array(v).slice().buffer;
        copies.set(v, result); return result;
      }
      const proto = Object.getPrototypeOf(v);
      if (!Array.isArray(v) && proto !== Object.prototype && proto !== null) invalid('render payload contains a host object');
      ancestors.add(v);
      charge(16);
      const result = Array.isArray(v) ? [] : {};
      for (const key of Object.keys(v)) {
        const descriptor = Object.getOwnPropertyDescriptor(v, key);
        if (!Object.prototype.hasOwnProperty.call(descriptor, 'value')) invalid('render payload accessors are not allowed');
        charge(8 + key.length * 2);
        Object.defineProperty(result, key, { value: copy(descriptor.value), enumerable: true });
      }
      ancestors.delete(v);
      copies.set(v, result);
      return Object.freeze(result);
    }
    return { value: copy(value), bytes };
  }
  // What a sampler reads when the shader samples a stage with no texture bound.
  // D3D9 calls that result UNDEFINED and keeps the device usable; transparent
  // black is the conservative reading of undefined, contributing nothing to
  // whatever the shader does with it. Shared and never written.
  const UNBOUND_SAMPLER = Object.freeze({ width: 1, height: 1, pixels: new Uint8Array(4) });
  // D3DDECLTYPE, indexed by its own enum value: how many components the element
  // carries, how many bytes it occupies, and how to read component c as a float.
  //
  // Only FLOAT1..4 and D3DCOLOR used to be modelled, and everything else was
  // refused all the way back in $d3d9_declaration_create -- silently, so a game
  // using one lost the draw with no error anywhere. Black & White 2's land does
  // exactly that. The rest of the table is the D3D9 definition, not a guess.
  //
  // D3DCOLOR is the one entry that is NOT a plain byte read: its producer has
  // already swapped bytes 0 and 2, so the D3DCOLOR bytes arrive here in RGBA
  // order. UBYTE4 and UBYTE4N must not get that treatment, which is why they
  // read straight through.
  const half = bits => {
    const sign = bits & 0x8000 ? -1 : 1, exponent = (bits >> 10) & 0x1f, mantissa = bits & 0x3ff;
    if (exponent === 0) return sign * mantissa * 2 ** -24;              // subnormal and zero
    if (exponent === 31) return mantissa ? NaN : sign * Infinity;
    return sign * (1 + mantissa / 1024) * 2 ** (exponent - 15);
  };
  // Each reader is (view, at, c) -> number, where `at` is the element's first byte.
  const f32 = (v, at, c) => v.getFloat32(at + c * 4, true);
  const u8 = (v, at, c) => v.getUint8(at + c);
  // UDEC3/DEC3N pack three components into one dword, 10 bits each.
  const dec3 = (v, at, c) => (v.getUint32(at, true) >>> (c * 10)) & 0x3ff;
  const dec3n = (v, at, c) => { const raw = dec3(v, at, c); return (raw > 511 ? raw - 1024 : raw) / 511; };
  const DECL_TYPES = [
    { components: 1, bytes: 4, read: f32 },                                        //  0 FLOAT1
    { components: 2, bytes: 8, read: f32 },                                        //  1 FLOAT2
    { components: 3, bytes: 12, read: f32 },                                       //  2 FLOAT3
    { components: 4, bytes: 16, read: f32 },                                       //  3 FLOAT4
    { components: 4, bytes: 4, read: (v, at, c) => u8(v, at, c) / 255 },           //  4 D3DCOLOR
    { components: 4, bytes: 4, read: u8 },                                         //  5 UBYTE4
    { components: 2, bytes: 4, read: (v, at, c) => v.getInt16(at + c * 2, true) }, //  6 SHORT2
    { components: 4, bytes: 8, read: (v, at, c) => v.getInt16(at + c * 2, true) }, //  7 SHORT4
    { components: 4, bytes: 4, read: (v, at, c) => u8(v, at, c) / 255 },           //  8 UBYTE4N
    { components: 2, bytes: 4, read: (v, at, c) => v.getInt16(at + c * 2, true) / 32767 },   //  9 SHORT2N
    { components: 4, bytes: 8, read: (v, at, c) => v.getInt16(at + c * 2, true) / 32767 },   // 10 SHORT4N
    { components: 2, bytes: 4, read: (v, at, c) => v.getUint16(at + c * 2, true) / 65535 },  // 11 USHORT2N
    { components: 4, bytes: 8, read: (v, at, c) => v.getUint16(at + c * 2, true) / 65535 },  // 12 USHORT4N
    { components: 3, bytes: 4, read: dec3 },                                       // 13 UDEC3
    { components: 3, bytes: 4, read: dec3n },                                      // 14 DEC3N
    { components: 2, bytes: 4, read: (v, at, c) => half(v.getUint16(at + c * 2, true)) },    // 15 FLOAT16_2
    { components: 4, bytes: 8, read: (v, at, c) => half(v.getUint16(at + c * 2, true)) },    // 16 FLOAT16_4
  ];
  // Software quality (docs/software-quality.md): opt-in relaxations that
  // trade fidelity for speed. 'exact' is the default and what every frame
  // hash records. Flags are src/09ag-d3d-shader-vm.wat $d3d_sw_quality:
  // 1 point filter, 2 point mip, 4 +1 LOD bias.
  const SOFTWARE_QUALITY = Object.freeze({exact: 0, fast: 1, fastest: 7});
  function softwareQualityFlags(value) {
    if (value === undefined || value === null || value === '') {
      const page = typeof globalThis !== 'undefined' && globalThis.WineD3D && globalThis.WineD3D.softwareQuality;
      const q = !page && typeof location !== 'undefined' && location.search
        ? new URLSearchParams(location.search).get('sw-quality') : null;
      value = page || q || 'exact';
    }
    if (typeof value === 'string' && /^(?:[0-9]|[12][0-9]|3[01])$/.test(value)) value = Number(value);
    if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 31) return value;
    if (Object.prototype.hasOwnProperty.call(SOFTWARE_QUALITY, value)) return SOFTWARE_QUALITY[value];
    throw new Error('software quality must be exact, fast, fastest or flags 0..31, not ' + value);
  }
  class Device {
    constructor(options) {
      this.options = options; this.kind = 'software';
      this.quality = softwareQualityFlags(options.softwareQuality);
      this.width = options.width; this.height = options.height;
      if (![21,22,23].includes(options.format ?? 21)) invalid('invalid target format');
      this.format = options.format??21;
      this.pitch = this.width * 4;
      this.budget = options.maxBytes === undefined ? 64 * 1024 * 1024 : options.maxBytes;
      this.fixedCacheLimit=options.fixedCacheBytes??Math.min(262144,Math.floor(this.budget/16));
      this.fixedCache=0;
      this.quadBudget = options.quadBudget === undefined ? 256 : options.quadBudget;
      this.bytes = 0; this.active = null; this.destroyed = false;
      this.completedSamples=0n;this.lastDrawSamples=0n;
      this.queries=new Map();
      this.depthSurfaces=new Map();
      this.colorSurfaces=new Map();
      // Converted keyed mips. An owner resolver permits reclaiming an unused
      // native duplicate and reconstructing a later key-only use. Without
      // that resolver only explicit releases retire entries. ':bgra' names
      // the swizzled copy needed alongside sampled render targets.
      this.residentTextures=new Map();
      this.residency={evictions:0,evictedBytes:0};
      if (!Number.isInteger(this.width) || this.width < 1 || this.width > 2048
          || !Number.isInteger(this.height) || this.height < 1 || this.height > 2048
          || !Number.isSafeInteger(this.budget) || this.budget < 1
          || !Number.isInteger(this.fixedCacheLimit)||this.fixedCacheLimit<0||this.fixedCacheLimit>1048576
          || !Number.isInteger(this.quadBudget) || this.quadBudget < 1 || this.quadBudget > 65536)
        invalid('invalid target size or execution budget');
      const e = this.exports();
      for (const name of ['guest_alloc','guest_free','guest_map_alloc','guest_map_free','guest_to_wasm',
        'd3d_shader_ir_compile','d3d_shader_ir_free','d3d_shader_vm_compile','d3d_shader_vm_free',
        'd3d_fixed_compile','d3d_fixed_compile_vertex','d3d_fixed_compile_pixel','d3d_fixed_free',
        'd3d_fixed_cache_create','d3d_fixed_cache_free','d3d_fixed_compile_cached','d3d_fixed_light_cached',
        'd3d_software_bind_scissor',
        'd3d_render_arena_alloc','d3d_render_arena_free','d3d_render_arena_scope_begin','d3d_render_arena_scope_end','d3d_render_arena_stat',
        'd3d_software_samples','d3d_software_allocation_bound','d3d_software_retained_bound','d3d_software_bind_texture_mips',
        'd3d_software_bind_depth_format','d3d_software_quantize_depth','d3d_software_bind_stencil','d3d_software_clear_stencil','d3d_software_bind_fill','d3d_software_bind_points',
        'd3d_software_create','d3d_software_step','d3d_software_free','d3d_software_cancel','d3d_software_clear','d3d_software_bind_texture','d3d_software_bind_projection','d3d_software_bind_bump','d3d_software_bind_blend','d3d_software_bind_alpha'])
        if (typeof e[name] !== 'function') invalid(`missing native export ${name}`);
      if(this.format===23&&typeof e.d3d_software_bind_color_format!=='function')invalid('native RGB565 precision unavailable');
      this.armHeap();
      try {
        this.target = this.alloc(this.pitch * this.height, true);
        this.depth = this.alloc(this.pitch * this.height, true);
        this.clear([0,0,0,1], 3);
        if(this.fixedCacheLimit){
          if(this.bytes+32+this.fixedCacheLimit>this.budget)invalid('fixed cache reservation exceeds allocation budget');
          this.fixedCache=e.d3d_fixed_cache_create(this.fixedCacheLimit)>>>0;
          if(!this.fixedCache)invalid('native fixed cache allocation failed');
          // Reserve the complete native cache capacity, not only occupied
          // nodes: native admission/eviction cannot overspend this device.
          this.bytes+=this.fixedCacheLimit+32;
        }
      } catch (error) { this.free(this.target); this.free(this.depth); throw error; }
    }
    exports() { return this.options.getExports(); }
    colorResource(resource){
      if(!resource||!Number.isInteger(resource.id)||resource.id<=0||!Number.isInteger(resource.width)||!Number.isInteger(resource.height)||
        resource.width<1||resource.height<1||resource.width>2048||resource.height>2048||![21,22,23].includes(resource.format))invalid('invalid color resource');
      const old=this.colorSurfaces.get(resource.id);
      if(resource.format===23&&typeof this.exports().d3d_software_bind_color_format!=='function')invalid('native RGB565 precision unavailable');
      if(old&&(old.width!==resource.width||old.height!==resource.height||old.format!==resource.format))invalid('color identity changed');
      return old;
    }
    createColor(resource,pixels=null,pitch=resource.width*(resource.format===23?2:4)){
      this.idle();if(this.colorResource(resource))invalid('duplicate color resource');
      if(pixels!==null)this.colorPixels(resource,pixels,pitch);
      const block=this.alloc(resource.width*resource.height*4,true);
      Object.assign(block,{id:resource.id,width:resource.width,height:resource.height,format:resource.format,pitch:resource.width*4});
      const bytes=new Uint8Array(this.memory(),block.wa,block.bytes);bytes.fill(0);
      if(resource.format!==21)for(let i=3;i<bytes.length;i+=4)bytes[i]=255;
      this.colorSurfaces.set(resource.id,block);
      if(pixels!==null)this.updateColor(resource,pixels,pitch);return 1;
    }
    colorPixels(resource,pixels,pitch){
      if(!(pixels instanceof Uint8Array)||!Number.isInteger(pitch)||pitch<resource.width*(resource.format===23?2:4)||pixels.length!==pitch*resource.height)invalid('invalid color upload');
    }
    updateColor(resource,pixels,pitch,rect){
      this.idle();const target=this.colorSurface(resource);
      resource=resource??{width:this.width,height:this.height,format:this.format===23?23:22};
      const r=rect??{x:0,y:0,width:resource.width,height:resource.height};
      if(![r.x,r.y,r.width,r.height].every(Number.isInteger)||r.x<0||r.y<0||r.width<=0||r.height<=0||
        r.width>resource.width-r.x||r.height>resource.height-r.y)invalid('invalid color upload rectangle');
      pitch=pitch??r.width*(resource.format===23?2:4);this.colorPixels({...resource,width:r.width,height:r.height},pixels,pitch);
      const bytes=new Uint8Array(this.memory(),target.wa,target.bytes);
      if(resource.format===23){
        for(let y=0;y<r.height;y++)for(let x=0;x<r.width;x++){
          const at=y*pitch+x*2,word=pixels[at]|pixels[at+1]<<8,b=word&31,g=word>>>5&63,red=word>>>11;
          bytes.set([(b<<3)|(b>>>2),(g<<2)|(g>>>4),(red<<3)|(red>>>2),255],(y+r.y)*target.pitch+(x+r.x)*4);
        }
        return 1;
      }
      for(let y=0;y<r.height;y++)bytes.set(pixels.subarray(y*pitch,y*pitch+r.width*4),(y+r.y)*target.pitch+r.x*4);
      if(resource.format===22)for(let y=0;y<r.height;y++)for(let x=0;x<r.width;x++)
        bytes[(y+r.y)*target.pitch+(x+r.x)*4+3]=255;return 1;
    }
    colorSurface(resource){if(resource==null)return {...this.target,width:this.width,height:this.height,pitch:this.pitch,format:this.format};
      const target=this.colorResource(resource);if(!target)invalid('unknown color attachment');return target;}
    readColor(resource){this.idle();const target=this.colorSurface(resource),pixels=new Uint8Array(this.memory(),target.wa,target.pitch*target.height).slice();
      if(target.format===22)for(let i=3;i<pixels.length;i+=4)pixels[i]=255;
      if(target.format===23){
        const pitch=target.width*2,packed=new Uint8Array(pitch*target.height);
        for(let y=0;y<target.height;y++)for(let x=0;x<target.width;x++){
          const at=y*target.pitch+x*4,word=(pixels[at+2]>>>3)<<11|(pixels[at+1]>>>2)<<5|(pixels[at]>>>3),out=y*pitch+x*2;
          packed[out]=word;packed[out+1]=word>>>8;
        }
        return {pixels:packed,width:target.width,height:target.height,pitch,format:23};
      }
      return {pixels,width:target.width,height:target.height,pitch:target.pitch,format:target.format};}
    releaseColor(id){this.idle();const target=this.colorSurfaces.get(id);this.free(target);this.colorSurfaces.delete(id);return 1;}
    depthSurface(metadata,targetWidth=this.width,targetHeight=this.height){
      if(metadata===undefined)return {...this.depth,format:0,pitch:this.pitch};
      if(metadata===null)return null;
      const {id,width,height,format}=metadata;
      if(!Number.isInteger(id)||id<1||!Number.isInteger(width)||!Number.isInteger(height)||
        width<targetWidth||height<targetHeight||width>2048||height>2048||![70,80,75,77].includes(format))invalid('invalid depth attachment');
      let surface=this.depthSurfaces.get(id);
      if(surface){if(surface.width!==width||surface.height!==height||surface.format!==format)invalid('depth identity metadata changed');return surface;}
      surface=this.alloc(width*height*(format===75?5:4),true);Object.assign(surface,{width,height,format,pitch:width*4,
        stencil:format===75?surface.wa+width*height*4:0});
      if(this.exports().d3d_software_clear(0,width,height,width*4,0,surface.wa,width*4,1,2)!==0){this.free(surface);invalid('depth initialization failed');}
      if(surface.stencil&&this.exports().d3d_software_clear_stencil(surface.stencil,width,height,width,0)!==0){this.free(surface);invalid('stencil initialization failed');}
      this.depthSurfaces.set(id,surface);return surface;
    }
    memory() { return this.options.getMemory(); }
    freeFixedCache(){if(this.fixedCache){this.exports().d3d_fixed_cache_free(this.fixedCache);this.fixedCache=0;this.bytes-=this.fixedCacheLimit+32;}}
    idle() { if (this.destroyed) invalid('device destroyed'); if (this.active) invalid('draw still in flight'); }
    // Unmapped blocks come from this instance's render arena
    // (src/09ai1-d3d-render-arena.wat), never the guest heap: `persistent`
    // ones (resident texture levels) from its pool until freed by name, the
    // rest from the draw-transient stack the draw's release unwinds. Mapped
    // blocks (targets, depth and color surfaces) stay page-backed views.
    alloc(bytes, mapped = false, persistent = false) {
      if(Number.isSafeInteger(bytes)&&bytes>0)this.makeRoom(bytes);
      if (!Number.isSafeInteger(bytes) || bytes < 1 || this.bytes + bytes > this.budget) invalid(`allocation budget exceeded (${this.bytes} live + ${bytes} requested > ${this.budget})`);
      const e = this.exports();
      if (!mapped) {
        const wa = e.d3d_render_arena_alloc(bytes, persistent ? 1 : 0) >>> 0;
        if (!wa) {
          const s = i => e.d3d_render_arena_stat(i) >>> 0;
          invalid(`render arena exhausted: ${bytes} ${persistent ? 'persistent' : 'draw-transient'} bytes, ${s(6)} free`
            + ` (slot ${s(11)}, transient ${s(1)}, pool ${s(3)} live ${s(5)}, scopes ${s(12)})`);
        }
        this.bytes += bytes;
        return { guest: 0, wa, bytes, mapped: false, live: true };
      }
      const guest = e.guest_map_alloc(bytes) >>> 0;
      if (!guest) invalid('native allocation failed');
      const wa = e.guest_to_wasm(guest) >>> 0;
      if (wa < 256 || wa + bytes > this.memory().byteLength
          || (e.guest_to_wasm(guest + bytes - 1) >>> 0) !== wa + bytes - 1) {
        e.guest_map_free(guest);
        invalid('native allocation is not contiguous');
      }
      this.bytes += bytes;
      return { guest, wa, bytes, mapped, live: true };
    }
    free(block) {
      if (!block || !block.live) return;
      if (block.mapped) {
        if (this.exports().guest_map_free(block.guest) !== 1) invalid('native mapped allocation release failed');
      } else this.exports().d3d_render_arena_free(block.wa);
      // Keep the owner record intact when native release rejects it. A later
      // destroy can retry; shutdown must never report unreleased storage as 0.
      block.live = false;
      this.bytes -= block.bytes;
    }
    copy(data, owned) {
      const block = this.alloc(data.byteLength || 4); owned.push(block);
      new Uint8Array(this.memory(),block.wa,data.byteLength).set(new Uint8Array(data.buffer,data.byteOffset,data.byteLength));
      return block.wa;
    }
    program(shader, stage, draw) {
      const e = this.exports();
      let ir = 0, projection;
      try {
        if (shader && shader.irVersion === 1 && shader.nativeBytes instanceof Uint8Array) {
          const ptr = this.copy(shader.nativeBytes,draw.owned);
          projection = IR.read(this.memory(),ptr);
          ir = ptr;
        } else if (shader instanceof Uint32Array) {
          const ptr = this.copy(shader,draw.owned);
          ir = e.d3d_shader_ir_compile(ptr,shader.length) >>> 0;
          if (!ir) invalid(`native shader validation failed (${e.d3d_shader_ir_error()})`);
          projection = IR.read(this.memory(),ir);
        } else invalid('shader requires native IR or guest bytecode');
        if (projection.stage !== stage) invalid('shader stage mismatch');
        if (stage === 'pixel' && !(projection.flags & 12)) {
          // Guest ps1.x rules are lowered once, in WAT (09af1); the VM runs core
          // IR. Fixed-origin IR (flag 4, 09aj) keeps its precompiled VM shape.
          const core = e.d3d_shader_ir_canonicalize(ir) >>> 0;
          if (!core) invalid(`shader IR canonicalization declined opcode 0x${(e.d3d_shader_ir_canon_decline_op()>>>0).toString(16)}`);
          const guest = projection;
          try {
            projection = IR.read(this.memory(),core);
            const program = e.d3d_shader_vm_compile(core) >>> 0;
            if (!program) invalid('shader exceeds native VM implementation');
            draw.programs.push(program);
            return { pointer: program, ir: projection, guest };
          } finally { e.d3d_shader_ir_free(core); }
        }
        const program = e.d3d_shader_vm_compile(ir) >>> 0;
        if (!program) invalid('shader exceeds native VM implementation');
        draw.programs.push(program);
        return { pointer: program, ir: projection };
      } finally {
        if (ir && shader instanceof Uint32Array) e.d3d_shader_ir_free(ir);
      }
    }
    fixedPrograms(snapshot, viewport, draw, fixedVS=true, fixedPS=true, uvRequired=0) {
      // Only unbound stages enter this state compiler. A rejected guest
      // shader never falls back here. Descriptor packing is shared with the
      // WebGL executor (D3DShaderIR.fixedCascade); all lowering is 09aj WAT.
      let out;
      try{
        out=IR.fixedCascade({exports:()=>this.exports(),memory:()=>this.memory(),cache:this.fixedCache,
          alloc:bytes=>{const block=this.alloc(bytes);draw.owned.push(block);return block;},
          bundle:bundle=>draw.bundles.push(bundle),components:type=>DECL_TYPES[type]?.components||0},
          snapshot,viewport,fixedVS,fixedPS,uvRequired);
      }catch(error){if(/^D3D9 fixed: /.test(error.message))invalid(error.message.slice(12));throw error;}
      draw.fixedSampled=!!out.sampled;
      return [out.vertex,out.pixel];
    }
    release(draw) {
      if (!draw || draw.released) return;
      draw.released = true;
      for(const context of draw.contexts||[draw.context])if(context)this.exports().d3d_software_free(context);
      for(const block of draw.texturePins||[])block.pins--;
      draw.texturePins?.clear();
      if(draw.nativeBytes){this.bytes-=draw.nativeBytes;draw.nativeBytes=0;}
      if(draw.snapshotBytes){this.bytes-=draw.snapshotBytes;draw.snapshotBytes=0;}
      draw.setup=null;draw.finishSetup=null;
      for (const program of draw.programs) this.exports().d3d_shader_vm_free(program);
      for (const bundle of draw.bundles) this.exports().d3d_fixed_free(bundle);
      for (const block of draw.owned) this.free(block);
      // Closes the scope; a nonzero result is transient bytes nothing freed,
      // counted by the arena (stat 8) and left in place.
      if (draw.scope) { draw.scope = false; this.exports().d3d_render_arena_scope_end(); }
      if (this.active === draw) this.active = null;
    }
    releaseTextures(keys){
      // Releasing storage underneath a prepared/deferred reader is invalid.
      // The tiled adapter flushes its readers before entering this method.
      for(const key of keys)if(this.residentTextures.get(key)?.pins)invalid('texture still in flight');
      for(const key of keys){
        const block=this.residentTextures.get(key);
        if(block){this.free(block);this.residentTextures.delete(key);}
      }
    }
    // Only the stream owner can promise that a native duplicate is
    // reconstructible. Plain Device callers retain the key-only contract:
    // without an owner resolver their entries are never reclaimed.
    textureBacking(key,width,height){
      const source=this.options.getTextureLevel?.(key);
      return source&&source.width===width&&source.height===height&&
        source.pixels instanceof Uint8Array&&source.pixels.length===width*height*4?source:null;
    }
    makeRoom(bytes){
      if(bytes>this.budget||this.bytes+bytes<=this.budget||!this.options.getTextureLevel)return;
      // Oldest native upload first. No additional pixel copy or uncharged
      // backing store: the owner already retains these exact stream pixels.
      for(const [key,block]of this.residentTextures){
        if(block.pins||!block.sourceKey||!this.textureBacking(block.sourceKey,block.width,block.height))continue;
        this.free(block);this.residentTextures.delete(key);
        this.residency.evictions++;this.residency.evictedBytes+=block.bytes;
        if(this.bytes+bytes<=this.budget)break;
      }
    }
    pinTexture(draw,block){
      if(!draw)return;
      if(!draw.texturePins)draw.texturePins=new Set();
      if(!draw.texturePins.has(block)){draw.texturePins.add(block);block.pins=(block.pins||0)+1;}
    }
    // The full key identifies resource generation, face and mip. The colour
    // conversion variant has its own native entry but the same source owner.
    residentLevel(level,bgra,draw){
      const rk=level.key+(bgra?':bgra':'');
      const held=this.residentTextures.get(rk);
      if(held){
        if(held.width!==undefined&&(held.width!==level.width||held.height!==level.height))invalid('resident texture identity changed');
        this.pinTexture(draw,held);return held.wa;
      }
      if(level.pixels===undefined){
        const backing=this.textureBacking(level.key,level.width,level.height);
        if(backing)level={...level,pixels:backing.pixels};
      }
      if(!(level.pixels instanceof Uint8Array)||level.pixels.length!==level.width*level.height*4)invalid('texture not resident');
      let pixels=level.pixels;
      if(bgra){pixels=level.pixels.slice();for(let j=0;j<pixels.length;j+=4){pixels[j]=level.pixels[j+2];pixels[j+2]=level.pixels[j];}}
      const block=this.alloc(pixels.byteLength,false,true);
      new Uint8Array(this.memory(),block.wa,pixels.byteLength).set(pixels);
      Object.assign(block,{sourceKey:level.key,width:level.width,height:level.height});
      this.residentTextures.set(rk,block);
      this.pinTexture(draw,block);
      return block.wa;
    }
    residentVolumeLevel(level){
      const held=this.residentTextures.get(level.key);
      if(held)return held.wa;
      if(!(level.pixels instanceof Uint8Array)||level.pixels.length!==level.width*level.height*level.depth*4)invalid('volume not resident');
      const block=this.alloc(level.pixels.byteLength,false,true);
      new Uint8Array(this.memory(),block.wa,level.pixels.byteLength).set(level.pixels);
      this.residentTextures.set(level.key,block);
      return block.wa;
    }
    // Coalesce-on-miss for the guest's own heap (src/09ai-d3d-render-lifetime.wat).
    // Rendering no longer allocates there, but a game that used to share the
    // heap with it still depends on the merging: GTA III's own churn without
    // it spends the 288MB sparse pool by its first street (2026-12-10).
    armHeap(){const e=this.exports();if(typeof e.d3d_render_heap_miss_coalesce==='function')e.d3d_render_heap_miss_coalesce();this.heapArmed=true;}
    prepare(snapshot, deferred=false) {
      this.idle();
      if(!this.heapArmed)this.armHeap();
      const releases=snapshot.textureReleases;
      if(releases!==undefined){
        if(!Array.isArray(releases)||!releases.every(key=>typeof key==='string'))invalid('invalid texture release list');
        this.releaseTextures(releases.flatMap(key=>[key,key+':bgra']));
      }
      const clip=snapshot.userClipPlanes;
      if(clip!==undefined){
        if(!clip||clip.space!=='clip'||!Number.isInteger(clip.mask)||clip.mask<0||clip.mask>63
          ||!(clip.planes instanceof Float32Array)||clip.planes.length!==24||!clip.planes.every(Number.isFinite))
          invalid('invalid user clip-plane snapshot');
        if(clip.mask&&!snapshot.vertexShader)invalid('world-space fixed-function user clipping is not implemented');
        if(clip.mask)for(const name of ['d3d_software_create_deferred_clipped','d3d_software_clipped_allocation_bound'])
          if(typeof this.exports()[name]!=='function')invalid('native user clipping unavailable');
      }
      for(const stage of ['vertex','pixel'])for(const [kind,Type,length] of [['Integer',Int32Array,64],['Boolean',Uint32Array,16]]) {
        const values=snapshot[stage+kind+'Constants'];
        if(values!==undefined&&(!(values instanceof Type)||values.length!==length))invalid('invalid typed shader constants');
      }
      // Render-target feedback and a sampled alias that no longer exists are
      // validation errors, so reject them here, synchronously. bindTexture
      // repeats both checks, but since resumable setup (20d77477) it runs
      // inside a deferred step.
      const feedbackId=snapshot.colorAttachment?.id;
      if(Array.isArray(snapshot.textures))
        for(const texture of snapshot.textures){
          if(!texture)continue;
          for(const face of Array.isArray(texture.faces)?texture.faces:[texture])
            for(const level of Array.isArray(face?.levels)?face.levels:[face]){
              if(!level?.resource)continue;
              if(level.resource.id===feedbackId || snapshot.colorAttachments?.some(a=>a?.id===level.resource.id))invalid('render target sampler feedback');
              const resource=this.colorResource(level.resource);
              if(!resource||resource.width!==level.width||resource.height!==level.height)invalid('invalid resource mip layout');
            }
        }
      // No private copy of the snapshot: draw() runs prepare, every step and
      // release before it returns, so nothing the caller holds can change while
      // the draw is in flight. The deep copy (copyPayload, kept for callers that
      // need a frozen payload) cost ~5% of headless Spelunky's CPU per draw.
      const snapshotBytes=0;
      const maxTriangles=clip?.mask?210:256;
      const large=snapshot.primitiveCount>maxTriangles || snapshot.vertices?.byteLength/snapshot.stride>256;
      let batches;
      try{batches=large?Geometry.split(snapshot,this.budget-this.bytes-snapshotBytes,maxTriangles).batches:[snapshot];}
      catch(error){invalid(error.message);}
      // Everything the draw allocates natively from here to release(draw) is
      // draw-transient: the arena's stack, unwound by the frees in release.
      if(!this.exports().d3d_render_arena_scope_begin())invalid('render arena exhausted: no slot (sparse backing pool full)');
      const draw={owned:[],programs:[],bundles:[],contexts:[],context:0,nativeBytes:0,snapshotBytes,released:false,streamedSamples:0n,batchNativeBytes:0,scope:true};
      this.bytes+=snapshotBytes;
      try{
        if(deferred){
          for(const name of ['d3d_software_create_deferred','d3d_software_prepare_step','d3d_software_deferred_allocation_bound'])
            if(typeof this.exports()[name]!=='function')invalid('native resumable setup unavailable');
          draw.setup={snapshot,batches,large,index:0};
          // Every batch keeps its native context (~1.15 KB per triangle) until
          // the draw ends, so all batches validate before any pixel. A draw
          // whose batches cannot all be held -- Black & White 2's land, beside
          // its resident textures -- set up, rasterize and free one batch at a
          // time instead, in the same order. A later batch's failure can then
          // leave earlier batches drawn; the draw still reports the error.
          draw.streaming=large&&batches.length>1&&!this.holdsBatches(snapshot,batches);
          this.active=draw;return draw;
        }
        for(const batch of batches)this.prepareBatch(large?{...snapshot,...batch}:batch,draw);
        draw.batchIndex=0;draw.context=draw.contexts[0];
        this.active=draw;return draw;
      }catch(error){this.release(draw);throw error;}
    }
    // Whether every batch's peak native reservation fits at once. The peak
    // bound is what prepareBatch reserves, so this never under-counts.
    holdsBatches(snapshot,batches){
      const e=this.exports(),mask=snapshot.userClipPlanes?.mask||0;
      // The arena is the other limit: every held batch's context and copies
      // are draw-transient at once.
      const arena=e.d3d_render_arena_stat(6)>>>0;
      let bytes=this.bytes,transient=0;
      for(const batch of batches){
        const n=batch.vertices.length/batch.stride,count=batch.indices.length;
        const bound=(mask?e.d3d_software_clipped_allocation_bound(n,count,mask):e.d3d_software_deferred_allocation_bound(n,count))>>>0;
        // An unbounded batch fails in prepareBatch either way; keep the
        // atomic path and its error.
        if(!bound)return true;
        const held=bound+128+batch.vertices.length*16+batch.indices.byteLength;
        bytes+=held;transient+=held;
        if(bytes>this.budget||transient>arena)return false;
      }
      return true;
    }
    // Streaming: free the batch just rasterized -- its context, its native
    // reservation, and the per-batch input blocks after the first batch (the
    // first batch's blocks include constants and bindings later batches share).
    retireBatch(draw){
      draw.streamedSamples+=this.exports().d3d_software_samples(draw.context);
      this.exports().d3d_software_free(draw.context);
      draw.contexts.splice(draw.contexts.indexOf(draw.context),1);draw.context=0;
      this.bytes-=draw.batchNativeBytes;draw.nativeBytes-=draw.batchNativeBytes;draw.batchNativeBytes=0;
      if(draw.setup.index>0)for(const block of draw.owned.splice(draw.batchOwnedStart))this.free(block);
    }
    prepareBatch(snapshot,draw) {
      // Selected per draw, before any sampler binds: several devices (GL,
      // D3D9) may share one instance, each with its own quality.
      if(this.quality||typeof this.exports().d3d_shader_vm_set_quality==='function')
        this.exports().d3d_shader_vm_set_quality(this.quality);
      const pointList=snapshot.primitive===1,lineList=snapshot.primitive===2;
      // Point lists ignore polygon fill/cull state. Use the existing native
      // point sample path, with a separate topology flag for clipping/setup.
      if(pointList)snapshot={...snapshot,state:{...snapshot.state,fillMode:1,cull:1}};
      if(lineList)snapshot={...snapshot,state:{...snapshot.state,fillMode:2,cull:1}};
      const fixedVS=!snapshot.vertexShader,fixedPS=!snapshot.pixelShader,fixed=fixedVS||fixedPS;
      if(!fixed&&snapshot.fixedFunction)invalid('fixed state cannot replace bound guest shaders');
      const fog=snapshot.fogState||{enabled:snapshot.fixedFunction?.fog||false,color:snapshot.fixedFunction?.fogColor??0,
        tableMode:snapshot.fixedFunction?.fogTableMode??0,start:snapshot.fixedFunction?.fogStart??0,
        end:snapshot.fixedFunction?.fogEnd??1,density:snapshot.fixedFunction?.fogDensity??1,depthMode:0};
      if(![false,true,0,1].includes(fog.enabled)||!Number.isInteger(fog.color)||fog.color<0||fog.color>0xffffffff
        ||!Number.isInteger(fog.tableMode)||fog.tableMode<0||fog.tableMode>3)invalid('invalid raster fog state');
      if(fog.enabled&&fog.tableMode&&(fog.depthMode??0)!==0)invalid('WFOG is not advertised; production table fog requires device Z');
      if (![1,2,4,5,6].includes(snapshot.primitive) || !Number.isInteger(snapshot.primitiveCount)
          || snapshot.primitiveCount < 1 || snapshot.primitiveCount > 256)
        invalid(`only bounded point/line/triangle lists, triangle strips and fans are implemented (primitive=${snapshot.primitive}, count=${snapshot.primitiveCount}, limit=256)`);
      const state = snapshot.state || {};
      const fillMode=state.fillMode===undefined?3:state.fillMode,lastPixel=state.lastPixel===undefined?true:state.lastPixel;
      if(![1,2,3].includes(fillMode)||![false,true,0,1].includes(lastPixel))invalid('invalid fill mode/last pixel');
      if(fillMode===1&&state.pointScale!==undefined&&![false,true,0,1].includes(state.pointScale))invalid('invalid point scaling enable');
      if(fillMode===1&&state.pointScale&&!fixedVS)invalid('programmable point attenuation semantics require native-reference validation');
      if(fillMode===1&&state.pointSprite!==undefined&&![false,true,0,1].includes(state.pointSprite))invalid('invalid point sprite enable');
      if(fillMode===2&&state.antialiasedLine)invalid('antialiased wireframe is not implemented');
      // Alpha testing is an output operation for programmed and fixed stages.
      // Older neutral fixed snapshots carry these fields in fixedFunction.
      const alphaValue=(name,fallback)=>state[name]!==undefined?state[name]:
        fixed&&snapshot.fixedFunction&&snapshot.fixedFunction[name]!==undefined?
          snapshot.fixedFunction[name]:fallback;
      const alphaEnabled=alphaValue('alphaTest',false);
      if(![false,true,0,1].includes(alphaEnabled))invalid('invalid alpha-test enable flag');
      let alpha=null;
      if(alphaEnabled){
        const func=alphaValue('alphaFunc',8),reference=alphaValue('alphaRef',0);
        if(!Number.isInteger(func)||func<1||func>8)invalid('invalid alpha comparison');
        if(!Number.isInteger(reference)||reference<0||reference>0xffffffff)invalid('invalid alpha reference');
        alpha=[1,1,func,reference];
      }
      for(const key of ['blend','separateAlpha'])if(state[key]!==undefined&&![false,true,0,1].includes(state[key]))
        invalid('invalid blending enable flag');
      const writeMask=state.colorWriteMask===undefined?15:state.colorWriteMask;
      if(!Number.isInteger(writeMask)||writeMask<0||writeMask>15)invalid('invalid color write mask');
      let blend=null;
      if(state.blend){
        const value=(key,fallback)=>state[key]===undefined?fallback:state[key];
        const factor=value('blendFactor',0xffffffff);
        blend=[1,1|(state.separateAlpha?2:0),value('srcblend',2),value('dstblend',1),value('blendop',1),
          value('srcblendalpha',2),value('dstblendalpha',1),value('blendopalpha',1),factor];
        for(const i of [2,3,5,6])if(!Number.isInteger(blend[i])||blend[i]<1||blend[i]>15||
          ((i===3||i===6)&&[12,13].includes(blend[i])))invalid('unsupported blending factor');
        for(const i of [4,7])if(!Number.isInteger(blend[i])||blend[i]<1||blend[i]>5)invalid('unsupported blending operation');
        if(!Number.isInteger(factor)||factor<0||factor>0xffffffff)invalid('invalid blending constant');
      }
      // GPU stream logic op (1 + GL logic op - GL_CLEAR), applied by the
      // native output stage instead of blending.
      const logicOp=state.logicOp===undefined?0:state.logicOp;
      if(!Number.isInteger(logicOp)||logicOp<0||logicOp>16||(logicOp&&state.blend))invalid('invalid logic op');
      if(logicOp)blend=[1,logicOp<<4,2,1,1,2,1,1,0xffffffff];
      if (!(snapshot.vertices instanceof Uint8Array) || !Number.isInteger(snapshot.stride)
          || snapshot.stride < 1 || snapshot.stride > 255 || snapshot.vertices.length % snapshot.stride)
        invalid('invalid vertex bytes');
      const n = snapshot.vertices.length / snapshot.stride, count = snapshot.primitiveCount * 3;
      const sourceCount=pointList?snapshot.primitiveCount:lineList?snapshot.primitiveCount*2:snapshot.primitive===4?count:snapshot.primitiveCount+2;
      if (n < (pointList?1:lineList?2:3) || n > 256 || count > 768) invalid('vertex/index implementation limit');
      if (snapshot.indices && (!(snapshot.indices instanceof Uint16Array) || snapshot.indices.length < sourceCount)) invalid('invalid INDEX16 data');
      if (!snapshot.indices && n < sourceCount) invalid('vertex range too short');
      // The frontend already applies StartVertex/BaseVertexIndex/min-index
      // offsets. Expand only topology here, in original primitive order.
      // Keep degenerate triangles: they still advance strip winding parity.
      const sourceIndex=i=>snapshot.indices?snapshot.indices[i]:i;
      for(let i=0;i<sourceCount;i++)if(sourceIndex(i)>=n)invalid('index outside vertex snapshot');
      let nativeIndices=snapshot.indices?snapshot.indices.subarray(0,sourceCount):null;
      if(snapshot.primitive!==4){
        nativeIndices=new Uint16Array(count);
        for(let i=0;i<snapshot.primitiveCount;i++){
          // Native work records retain three index slots; flag16 makes this
          // one point sample, not a degenerate triangle or three samples.
          if(pointList){nativeIndices.fill(sourceIndex(i),i*3,i*3+3);continue;}
          // Flag32 selects two-endpoint clipping and exactly one raster edge.
          // The third ABI slot is padding, never a polygon vertex.
          if(lineList){nativeIndices.set([sourceIndex(i*2),sourceIndex(i*2+1),sourceIndex(i*2)],i*3);continue;}
          const a=snapshot.primitive===6?0:i+(i&1);
          const b=snapshot.primitive===6?i+1:i+1-(i&1);
          nativeIndices.set([sourceIndex(a),sourceIndex(b),sourceIndex(i+2)],i*3);
        }
      }
      try {
        const colorTarget=this.colorSurface(snapshot.colorAttachment),targetWidth=colorTarget.width,targetHeight=colorTarget.height;
        const vp=snapshot.viewport||{x:0,y:0,width:targetWidth,height:targetHeight,minZ:0,maxZ:1};
        const scissor=snapshot.scissor;
        if(scissor&&(![true,false,0,1].includes(scissor.enabled)||(scissor.enabled&&(
          [scissor.left,scissor.top,scissor.right,scissor.bottom].some(v=>!Number.isInteger(v))||
          scissor.left<0||scissor.top<0||scissor.right<scissor.left||scissor.bottom<scissor.top||
          scissor.right>targetWidth||scissor.bottom>targetHeight))))invalid('invalid scissor rectangle');
        for(const value of [vp.x,vp.y,vp.width,vp.height])if(!Number.isInteger(value)||value<0)invalid('invalid viewport');
        if(vp.width<1||vp.height<1||vp.x+vp.width>targetWidth||vp.y+vp.height>targetHeight
          ||!Number.isFinite(vp.minZ)||!Number.isFinite(vp.maxZ)||vp.minZ<0||vp.maxZ>1||vp.minZ>vp.maxZ)invalid('invalid viewport');
        if(!draw.shaders){
          // Validate each bound guest stage first; never recover by lowering it.
          const shaders=[fixedVS?null:this.program(snapshot.vertexShader,'vertex',draw),
            fixedPS?null:this.program(snapshot.pixelShader,'pixel',draw)];
          // The W depth/fog fragment's q lane must survive vertex lowering.
          let uvRequired=snapshot.glide&&snapshot.glide.qTexcoord>=0?1<<snapshot.glide.qTexcoord:0;
          if(fixedVS&&!fixedPS){
            // Guest opcodes, not their core lowering (09af1).
            const b=(shaders[1].guest||shaders[1].ir).nativeBytes,v=new DataView(b.buffer,b.byteOffset,b.byteLength);
            const projected=snapshot.fixedFunction.stages.map(s=>!!((s.transformFlags||0)&256));
            if(projected.some(Boolean)&&![0xffff0101,0xffff0102,0xffff0103].includes(shaders[1].ir.version))
              invalid('projected programmed pixels require PS1.1-1.3');
            for(let i=0;i<v.getUint32(16,true);i++){
              const at=32+i*128;
              const opcode=v.getUint32(at,true),destination=v.getUint32(at+20,true);
              if(projected[destination]&&(opcode===64||(opcode>=67&&opcode<=76)||(opcode>=82&&opcode<=87)))
                invalid('projected TEXCOORD/dependent texture destination is not implemented');
              for(let j=0;j<v.getUint32(at+8,true);j++)if(v.getUint32(at+16+j*16,true)===3){
                const index=v.getUint32(at+20+j*16,true);if(index>5)invalid('fixed vertex lowering supports six texture outputs');
                uvRequired|=1<<index;
              }
            }
          }
          if(snapshot.nativeFixed){
            const n=snapshot.nativeFixed;
            if(!fixedVS||!fixedPS||n.version!==1||n.profile!=='positiont-modulate'
                ||n.constants!=='embedded-def'||n.coordinates!=='d3d-clip'||fillMode!==3)
              invalid('invalid shared fixed contract');
            shaders[0]=this.program(n.vertex,'vertex',draw);
            shaders[1]=this.program(n.pixel,'pixel',draw);
            if(shaders.some(s=>s.ir.flags!==4))invalid('shared fixed IR origin mismatch');
          }else if(fixed){const lowered=this.fixedPrograms(snapshot,vp,draw,fixedVS,fixedPS,uvRequired);
            if(fixedVS)shaders[0]=lowered[0];if(fixedPS)shaders[1]=lowered[1];}
          draw.shaders=shaders;
        }
        const [vs,ps]=draw.shaders;
        if(fog.enabled){
          // ps_1_x fog is the fixed blend after the shader's colour output,
          // the same for 1.4 (shader-written depth + table fog refused below).
          if(!fixedPS&&![0xffff0101,0xffff0102,0xffff0103,0xffff0104].includes(ps.ir.version))invalid('programmed pixel fog requires PS1.1-1.4');
          if(!fixedVS&&!fog.tableMode){const bytes=vs.ir.nativeBytes,view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);let writesFog=false;
            for(let i=0;i<view.getUint32(16,true);i++)if(view.getUint32(32+i*128+16,true)===4&&view.getUint32(32+i*128+20,true)===1)writesFog=true;
            if(!writesFog)invalid('programmed vertex fog requires oFog output');}
        }
        // Does the vertex program write oD1 (destination bank 5, index 1)?
        // That write is now carried end to end: the rasterizer's vertex
        // snapshot has a second colour varying and $d3d_software_step
        // interpolates it into the pixel VM's v1. So an oD1 write no longer
        // decides whether a draw is legal -- it is simply linkage that works.
        //
        // `vs` here is the lowered program, so this answers the question for
        // fixed-function vertex processing too. What it leaves is the one
        // unsafe case: a specular producer the lowering DROPS -- a COLOR2
        // vertex attribute or fixed-function specular lighting that emits no
        // oD1 write at all. Serving zero for those would be silently wrong,
        // so the linkage check below still refuses them.
        const writesSpecular = (()=>{
          const bytes=vs.ir.nativeBytes,view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
          for(let i=0;i<view.getUint32(16,true);i++){
            const at=32+i*128;
            for(let j=0;j<view.getUint32(at+8,true);j++)
              if(view.getUint32(at+16+j*16,true)===5&&view.getUint32(at+20+j*16,true)===1)return true;
          }
          return false;
        })();
        const droppedSpecular = !writesSpecular
          && ((snapshot.attributes||[]).some(a=>a.usage===10&&a.usageIndex===1) || !!snapshot.fixedFunction?.specular);
        const sampled=new Set(),bumped=new Set();
        for(const shader of [vs,ps]) {
          const bytes=shader.ir.nativeBytes,view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
          for(let i=0;i<view.getUint32(16,true);i++) {
            const at=32+i*128,opcode=view.getUint32(at,true);
            if(shader===ps&&fog.enabled&&fog.tableMode&&(opcode===84||opcode===87||(opcode===1&&view.getUint32(at+16,true)===9)))invalid('table fog with shader-written depth needs conformance');
            const core=shader===ps&&(view.getUint32(28,true)&8)!==0;
            if(core)for(let j=1;j<view.getUint32(at+8,true);j++){
              // Core IR names bump state as constants c16+2s / c17+2s.
              const arg=at+16+j*16,index=view.getUint32(arg+4,true);
              if(opcode!==81&&view.getUint32(arg,true)===2&&index>=16&&index<28)bumped.add((index-16)>>1);
            }
            if(shader===ps && (core?opcode===66:[66,67,68,69,70,72,74,75,76,82,83].includes(opcode))){
              const stage=view.getUint32(at+(core?52:20),true);
              if(stage>15)invalid(`missing pixel sampler${stage}`);
              // Sampling a stage with no texture bound is legal D3D9, not a
              // gap in this backend: the result is UNDEFINED, and the device
              // stays usable. d3dx9's effect framework does it whenever an
              // effect has a texture parameter the application never assigned
              // -- Black & White 2's land pass is exactly this, and its own
              // trace shows the two calls back to back:
              //   SetPixelShader(dev, 0x4e206174)   <- samples t2
              //   SetTexture(dev, 2, 0x00000000)    <- then NULLs stage 2
              // Refusing the draw instead was fatal rather than merely wrong:
              // the command queue's error is sticky, so one such draw ended
              // rendering for the rest of the run (9032 submitted, 9031
              // completed, 558,381 failures after it) and the land never
              // appeared. Undefined is served here as transparent black, the
              // conservative reading -- it contributes nothing to the dp3/mad
              // the shader does with it.
              //
              // Deliberately scoped to the backend, not the shader VM: the
              // native VM keeps its strict contract (it still returns -3 for a
              // TEX with no sampler, as test-d3d-shader-vm.js pins) and simply
              // never sees the unbound state, because the substitution happens
              // where the stage is bound, below.
              //
              // The snapshot itself is left alone: copyPayload freezes
              // it, and the fixed-function lowering above has already read
              // `snapshot.textures[i]` to decide which stages are active, so a
              // stage that gains a texture here must not gain one there.
              sampled.add(stage);if(!core&&(opcode===67||opcode===68))bumped.add(stage);
            }
            for(let j=0;j<view.getUint32(at+8,true);j++) {
              const arg=at+16+j*16,bank=view.getUint32(arg,true),index=view.getUint32(arg+4,true);
              // v1 is the specular input, and PS1.1 is entitled to read it.
              // An oD1 written by the vertex program now reaches it for real,
              // and when nothing writes oD1 the value is undefined -- the
              // native VM gives the conservative answer for free: it bounds
              // bank 1 to index < 2, and $d3d_shader_vm_context memory.fills
              // the whole context, so an input register no one writes reads
              // (0,0,0,0) on every lane, and the varying carries those zeroes.
              //
              // What is left to refuse is a producer the vertex lowering
              // DROPS -- a COLOR2 attribute or fixed-function specular
              // lighting with no oD1 write to carry it. Serving zero there
              // would be silently wrong rather than merely undefined.
              if(shader===ps && bank===1 && (index>1 || (index===1&&droppedSpecular)))
                invalid('only pixel diffuse0 and unwritten specular linkage is implemented');
              if(shader===ps && bank===3 && index>5)invalid('only pixel texture0..5 linkage is implemented');
              // oD0 and oD1 both exist now; oD2 does not. Everything else
              // about the output set is unchanged.
              if(shader===vs && ((bank===4&&index>2)||(bank===5&&index>1)||(bank===6&&index>5)))invalid('only position/fog/point-size/diffuse0..1/texture0..5 outputs are implemented');
            }
          }
        }
        const native = new DataView(vs.ir.nativeBytes.buffer,vs.ir.nativeBytes.byteOffset,vs.ir.nativeBytes.byteLength);
        const inputs = new Set();
        for(let i=0;i<native.getUint32(16,true);i++) {
          const at=32+i*128;
          // DCL binds a semantic to a register; it does not read that register.
          // Cached fixed-function core VSs may declare unused FVF elements
          // absent from a later layout (UT2003: TEXCOORD1/v3). Link only the
          // data the program reads, as the WebGL core VS compiler does.
          if(native.getUint32(at,true)===31)continue;
          for(let j=0;j<native.getUint32(at+8,true);j++) {
            const arg=at+16+j*16;
            if(native.getUint32(arg,true)===1) inputs.add(native.getUint32(arg+4,true));
          }
        }
        const declarations = new Map(vs.ir.instructions.filter(ins=>ins.opcode===31)
          .map(ins=>[ins.args[1]&2047,{usage:ins.args[0]&15,usageIndex:(ins.args[0]>>>16)&15}]));
        const selected = Array(9).fill(null), registers = [0,1,2,3,4,5,6,7,8];
        let uvCount=1;const extraInputs=[];
        for(const register of inputs) {
          if(register>15)invalid('vertex register implementation limit');
          const semantic=declarations.get(register);
          const a=(snapshot.attributes||[]).find(a=>semantic
            ? a.usage===semantic.usage&&a.usageIndex===semantic.usageIndex : a.register===register);
          if(!a)invalid(`missing vertex input v${register}`);
          const slot=(a.usage===0||(fixedVS&&a.usage===9))&&a.usageIndex===0?0:a.usage===10&&a.usageIndex===0?1:a.usage===4&&a.usageIndex===0?8:
            a.usage===5&&Number.isInteger(a.usageIndex)&&a.usageIndex>=0&&a.usageIndex<6?2+a.usageIndex:-1;
          const isNormal=a.usage===3&&a.usageIndex===0,isSpecular=a.usage===10&&a.usageIndex===1;
          // A programmable vertex program reads its inputs by register; the
          // semantic only picks which attribute feeds which register. So any
          // semantic we do not have a fixed lane for (POSITION1..n, NORMAL,
          // COLOR1, BLENDWEIGHT...) gets its own appended ABI5 lane rather
          // than a refusal. Fixed function is different -- there the semantic
          // IS the meaning -- so it keeps the narrow slot map.
          if(selected[slot]||(slot<0&&fixedVS&&!isNormal&&!isSpecular))
            invalid('only one position/diffuse/PSIZE and six UV linkages are implemented');
          if(slot===8&&a.type!==0)invalid('PSIZE requires FLOAT1');
          if(!Number.isInteger(a.type)||!DECL_TYPES[a.type]||!Number.isInteger(a.offset)||a.offset<0
            ||a.offset+DECL_TYPES[a.type].bytes>snapshot.stride)invalid('invalid vertex attribute');
          if(slot<0){
            // Under fixed function a NORMAL is lit and a COLOR1 is a colour,
            // so their declared types have to make sense as those things. A
            // programmable program just reads four floats out of the lane, so
            // there the only requirement is that DECL_TYPES can unpack the
            // declared type -- which the check above already made.
            if(fixedVS&&((isNormal&&![2,3].includes(a.type))||(isSpecular&&![3,4].includes(a.type))))invalid('invalid NORMAL/specular input');
            if(extraInputs.some(x=>x.a.usage===a.usage&&x.a.usageIndex===a.usageIndex))invalid('duplicate vertex semantic');
            extraInputs.push({a,register});continue;
          }
          selected[slot]=a;registers[slot]=register;
          if(slot>=2&&slot<8)uvCount=Math.max(uvCount,slot-1);
        }
        // ABI5 appends independent NORMAL/SPECULAR lanes instead of borrowing
        // a UV lane. Preserve ABI1-4 packing for draws without extra semantics.
        const hasPsize=!!selected[8],completeInputs=extraInputs.length>0;
        let slots=2+uvCount;
        if(hasPsize){selected[slots]=selected[8];registers[slots]=registers[8];slots++;}
        for(const input of extraInputs){selected[slots]=input.a;registers[slots]=input.register;slots++;}
        if(slots>11)invalid('native vertex input count exceeds eleven');
        const packedStride=slots*16;
        // Unused inputs still need distinct native slots; do not overwrite a
        // requested v1/v2 with defaults while mapping another semantic there.
        const used=new Set(selected.map((a,i)=>a?registers[i]:-1));
        for(let s=0;s<slots;s++)if(!selected[s]){
          registers[s]=Array.from({length:16},(_,i)=>i).find(i=>!used.has(i));used.add(registers[s]);
        }
        const packed=new Float32Array(n*slots*4), source=new DataView(snapshot.vertices.buffer,snapshot.vertices.byteOffset,snapshot.vertices.byteLength);
        for(let i=0;i<n;i++)for(let s=0;s<slots;s++){
          const a=selected[s],base=i*slots*4+s*4;
          // White is the absent COLOR input default, not a declared element's
          // expansion. D3DDECLTYPE supplies missing xyz=0,w=1 for every
          // semantic, including SHORT2 in a shader's color register.
          packed.set(!a&&s===1?[1,1,1,1]:[0,0,0,1],base);
          if(a){const t=DECL_TYPES[a.type],at=i*snapshot.stride+a.offset;
            for(let c=0;c<t.components;c++)packed[base+c]=t.read(source,at,c);}
        }
        const vertices=this.copy(packed,draw.owned);
        const indices=nativeIndices?this.copy(nativeIndices,draw.owned):0;
        const constants=(values,max)=>{
          if(values===undefined)return [0,0];
          if(!(values instanceof Float32Array)||values.length%4||values.length>max*4)invalid('invalid shader constants');
          return [values.length?this.copy(values,draw.owned):0,values.length/4];
        };
        // Fixed constants are generated by the native state compiler's DEF
        // records, not the programmable constant banks currently bound by the guest.
        const [vc,pc]=draw.constants||(draw.constants=[fixedVS?[0,0]:constants(snapshot.vertexConstants,256),
          fixedPS?[0,0]:constants(snapshot.pixelConstants,32)]);
        const desc=this.alloc(128);draw.owned.push(desc);
        const u32=new Uint32Array(this.memory(),desc.wa,32),f32=new Float32Array(this.memory(),desc.wa,32);
        const extended=uvCount>1||hasPsize||completeInputs;
        let extraMap=0;for(let i=3;i<(completeInputs?slots:2+uvCount);i++)extraMap|=registers[i]<<((i-3)*4);
        if(hasPsize&&!completeInputs)extraMap|=registers[2+uvCount]<<20;
        const depth=this.depthSurface(snapshot.depthAttachment,targetWidth,targetHeight);
        u32.set([0x44535031,completeInputs?5:hasPsize?4:uvCount>4?3:extended?2:1,targetWidth,targetHeight,colorTarget.wa,colorTarget.pitch,depth?depth.wa:0,depth?depth.pitch:0,
          vertices,nativeIndices?n:count,packedStride,indices,count,vs.pointer,ps.pointer,...vc,...pc,
          vp.x,vp.y,vp.width,vp.height]);
        f32[23]=vp.minZ;f32[24]=vp.maxZ;
        const pretransformed=!snapshot.nativeFixed&&fixedVS&&selected[0].usage===9;
        u32.set([(depth&&state.zenable?(1|(state.zwrite?2:0)):0)|(pretransformed?4:0)|(fillMode===1?8:0)|(pointList?16:0)|(lineList?32:0),state.zfunc===undefined?4:state.zfunc,colorTarget.format===22?writeMask&7:writeMask,
          state.cull===undefined?1:state.cull,registers[0]|registers[1]<<4|registers[2]<<8,completeInputs?slots:extended?uvCount:0,extraMap],25);
        const clipMask=snapshot.userClipPlanes?.mask||0;
        const nativeBytes=clipMask?this.exports().d3d_software_clipped_allocation_bound(nativeIndices?n:count,count,clipMask)>>>0:
          this.exports()[draw.setup?'d3d_software_deferred_allocation_bound':'d3d_software_allocation_bound'](nativeIndices?n:count,count)>>>0;
        if(nativeBytes)this.makeRoom(nativeBytes);
        if(!nativeBytes||this.bytes+nativeBytes>this.budget)invalid('native raster allocation budget exceeded');
        this.bytes+=nativeBytes;draw.nativeBytes+=nativeBytes;draw.batchNativeBytes=nativeBytes;
        if(draw.typedConstants===undefined) {
          const fields=['vertexIntegerConstants','vertexBooleanConstants','pixelIntegerConstants','pixelBooleanConstants'];
          if(fields.some(name=>snapshot[name]!==undefined)) {
            const typed=new Uint32Array(160);
            fields.forEach((name,index)=>{if(snapshot[name])typed.set(snapshot[name],[0,64,80,144][index]);});
            draw.typedConstants=this.copy(typed,draw.owned);
          } else draw.typedConstants=0;
        }
        if(clipMask){
          if(draw.clipPlanePointer===undefined)draw.clipPlanePointer=this.copy(snapshot.userClipPlanes.planes,draw.owned);
          draw.context=this.exports().d3d_software_create_deferred_clipped(desc.wa,draw.typedConstants,draw.clipPlanePointer,clipMask)>>>0;
          if(draw.context&&!draw.setup){
            let status=1;while(status===1)status=this.exports().d3d_software_prepare_step(draw.context,1024,8);
            if(status!==0){this.exports().d3d_software_free(draw.context);draw.context=0;}
          }
        }else if(draw.setup)draw.context=this.exports().d3d_software_create_deferred(desc.wa,draw.typedConstants)>>>0;
        else if(draw.typedConstants) {
          if(typeof this.exports().d3d_software_create_typed!=='function')invalid('native typed constant constructor unavailable');
          draw.context=this.exports().d3d_software_create_typed(desc.wa,draw.typedConstants)>>>0;
        } else draw.context=this.exports().d3d_software_create(desc.wa)>>>0;
        if(!draw.context)invalid(this.exports().d3d_render_arena_stat(6)>>>0<nativeBytes?'render arena exhausted: native raster context':'native raster validation rejected');
        draw.contexts.push(draw.context);
        const finishSetup=()=>{
        // Creation reserves worst-case clipping/workspace capacity. Once native
        // validation and compaction finish, later batches need only retain this
        // context's smaller bound; all contexts are still validated before pixels.
        const retainedBytes=this.exports().d3d_software_retained_bound(draw.context)>>>0;
        if(!retainedBytes||retainedBytes>nativeBytes)invalid('invalid native retained allocation bound');
        this.bytes-=nativeBytes-retainedBytes;draw.nativeBytes-=nativeBytes-retainedBytes;draw.batchNativeBytes=retainedBytes;
        if(!this.exports().d3d_software_bind_depth_format(draw.context,depth?depth.format:0))invalid('native depth format rejected');
        if(draw.bindings){
          for(const [name,args]of draw.bindings)
            if(!this.exports()[name](draw.context,...args))invalid('native shared binding rejected');
          return;
        }
        draw.bindings=[];
        const bind=(name,...args)=>{
          if(!this.exports()[name](draw.context,...args))invalid(`native binding rejected: ${name}`);
          draw.bindings.push([name,args]);
        };
        if (snapshot.colorAttachments?.some(Boolean)) {
          const md=this.alloc(24); draw.owned.push(md);
          const words=new Uint32Array(this.memory(),md.wa,6); words.fill(0);
          snapshot.colorAttachments.forEach((attachment,i)=>{
            if (!attachment) return;
            const surface=this.colorSurface(attachment);
            if (surface.width!==targetWidth || surface.height!==targetHeight) invalid('MRT dimensions');
            words.set([surface.wa,surface.pitch],i*2);
          });
          bind('d3d_software_bind_mrt',md.wa);
        }
        bind('d3d_software_bind_fill',fillMode,lastPixel?1:0);
        bind('d3d_software_bind_scissor',scissor?.enabled?1:0,scissor?.left||0,scissor?.top||0,scissor?.right||0,scissor?.bottom||0);
        if(fillMode===1){
          const values=['pointSize','pointSizeMin','pointSizeMax'].map(key=>state[key]===undefined?1:state[key]);
          if(values.some(v=>!Number.isFinite(v)||v<0||v>2048))invalid('invalid point size bounds');
          const pd=this.alloc(32);draw.owned.push(pd);new Uint32Array(this.memory(),pd.wa,8).fill(0);
          new Uint32Array(this.memory(),pd.wa,2).set([1,state.pointSprite?1:0]);
          // Matches current guest MaxPointSize. A larger native test descriptor
          // proves implementation behavior without advertising unsupported GPU caps.
          new Float32Array(this.memory(),pd.wa+8,4).set([...values,1]);
          bind('d3d_software_bind_points',pd.wa);
        }
        if(state.stencilEnable){
          if(!depth||depth.format!==75)invalid('stencil requires D24S8 attachment');
          if(![false,true,0,1].includes(state.stencilEnable)||
            (state.twoSidedStencil!==undefined&&![false,true,0,1].includes(state.twoSidedStencil)))invalid('invalid stencil enable');
          const value=(key,def)=>state[key]===undefined?def:state[key];
          const reference=value('stencilRef',0),readMask=value('stencilMask',0xffffffff),writeMask=value('stencilWriteMask',0xffffffff);
          if([reference,readMask,writeMask].some(v=>!Number.isInteger(v)||v<0||v>0xffffffff))invalid('invalid stencil masks/reference');
          const ops=['stencilFail','stencilZFail','stencilPass','stencilFunc','ccwStencilFail','ccwStencilZFail','ccwStencilPass','ccwStencilFunc']
            .map((key,i)=>value(key,i%4===3?8:1));
          if(ops.some(v=>!Number.isInteger(v)||v<1||v>8))invalid('invalid stencil operation/comparison');
          const sd=this.alloc(64);draw.owned.push(sd);
          new Uint32Array(this.memory(),sd.wa,16).set([1,1|(state.twoSidedStencil?2:0),depth.stencil,depth.width,reference,readMask,writeMask,...ops,0]);
          bind('d3d_software_bind_stencil',sd.wa);
        }
        if(alpha){
          const ad=this.alloc(16);draw.owned.push(ad);new Uint32Array(this.memory(),ad.wa,4).set(alpha);
          bind('d3d_software_bind_alpha',ad.wa);
        }
        if(blend){
          const bd=this.alloc(36);draw.owned.push(bd);new Uint32Array(this.memory(),bd.wa,9).set(blend);
          bind('d3d_software_bind_blend',bd.wa);
        }
        if(colorTarget.format===23)bind('d3d_software_bind_color_format',23);
        for(const stage of sampled)this.bindTexture(snapshot.textures?.[stage]||UNBOUND_SAMPLER,
          stage,draw,bind,snapshot.colorAttachment?.id);
        if(fog.enabled){
          if(fog.tableMode){const fd=this.alloc(32);draw.owned.push(fd);
            new Uint32Array(this.memory(),fd.wa,8).set([1,fog.tableMode,fog.color,0,0,0,0,0]);
            new Float32Array(this.memory(),fd.wa+16,3).set([fog.start??0,fog.end??1,fog.density??1]);
            bind('d3d_software_bind_table_fog',fd.wa);
          }else bind('d3d_software_bind_fog',1,fog.color);
        }
        // The GPU stream W depth/fog fragment supplies an owned table and
        // names where screen-linear rhw lives: qTexcoord -1 = the position w
        // lane (perspective varyings), n = output texture n's x lane.
        if(snapshot.glide){
          const glide=snapshot.glide;
          if(!(glide.table instanceof Uint8Array)||glide.table.length!==64||
            !Number.isInteger(glide.depthMode)||glide.depthMode<0||glide.depthMode>3||
            (glide.depthMode===3?!(Number.isFinite(glide.wFar)&&glide.wFar>0):glide.wFar!==undefined&&glide.wFar!==0)||
            !Number.isInteger(glide.fogMode)||glide.fogMode<0||glide.fogMode>3||
            !Number.isFinite(glide.bias)||Math.abs(glide.bias)>65535||
            !Number.isInteger(glide.qTexcoord)||glide.qTexcoord<-1||glide.qTexcoord>5)
            invalid('invalid W depth/fog fragment state');
          const gd=this.alloc(96);draw.owned.push(gd);
          new Uint32Array(this.memory(),gd.wa,8).set([1,4,glide.color>>>0,glide.depthMode,0,glide.fogMode,
            glide.qTexcoord<0?12:32+16*glide.qTexcoord,0]);
          new DataView(this.memory()).setFloat32(gd.wa+16,glide.bias,true);
          // depthMode 3 (D3D W-buffer): depth = 1 / (q * wFar), f32 at +28.
          if(glide.depthMode===3)new DataView(this.memory()).setFloat32(gd.wa+28,glide.wFar,true);
          new Uint8Array(this.memory(),gd.wa+32,64).set(glide.table);
          bind('d3d_software_bind_glide',gd.wa);
        }
        for(const stage of sampled){
          const flags=fixedVS?snapshot.fixedFunction.stages[stage]?.transformFlags||0:0;
          bind('d3d_software_bind_projection',stage,flags&256?flags&255:0);
        }
        for(const stage of bumped){
          // Fixed TSS owns coefficients on the source stage; programmable
          // TEXBEM uses destination-stage state. Native binder is destination-keyed.
          const values=snapshot.bumpStates?.[fixedPS?stage-1:stage];
          if(!(values instanceof Float32Array)||values.length!==6||!values.every(Number.isFinite))
            invalid(`invalid bump coefficients for stage ${stage}`);
          const bd=this.alloc(28);draw.owned.push(bd);
          new Uint32Array(this.memory(),bd.wa,1)[0]=1;
          new Float32Array(this.memory(),bd.wa+4,6).set(values);
          bind('d3d_software_bind_bump',stage,bd.wa);
        }
        };
        if(draw.setup)draw.finishSetup=finishSetup;
        else finishSetup();
      } catch(error){throw error;}
    }
    bindTexture(texture,stage,draw,bind,feedbackId){
      const cube=texture.faces!==undefined;
      const volume=texture.depth!==undefined;
      if(volume&&(!Number.isInteger(texture.depth)||texture.depth<1||texture.depth>256||cube))invalid('invalid volume depth');
      const faces=cube?texture.faces:[texture];
      if(!Array.isArray(faces)||faces.length!==(cube?6:1))invalid('invalid cube face count');
      const chains=faces.map(face=>face?.levels===undefined?[face]:face.levels);
      const levels=chains[0];
      if(!Array.isArray(levels)||levels.length<1||levels.length>12)invalid('invalid mip level count');
      if(chains.some(chain=>!Array.isArray(chain)||chain.length!==levels.length))invalid('inconsistent cube mip counts');
      const s=texture.sampler||{},value=(key,fallback)=>s[key]===undefined?fallback:s[key];
      const uint=(n,label)=>{if(!Number.isInteger(n)||n<0||n>0xffffffff)invalid(`invalid ${label}`);return n;};
      const min=uint(value('min',1),'min filter'),mag=uint(value('mag',1),'mag filter'),mip=uint(value('mip',0),'mip filter');
      if(![1,2].includes(min)||![1,2].includes(mag)||![0,1,2].includes(mip))invalid('unsupported texture filter');
      const bias=value('lodBias',0);if(!Number.isFinite(bias)||!Number.isFinite(Math.fround(bias)))invalid('invalid LOD bias');
      const resourceLevels=chains.some(chain=>chain.some(level=>level?.resource));
      const inputFormat=texture.format===undefined?0:texture.format,format=resourceLevels?21:inputFormat;
      if(![0,62,63].includes(inputFormat)||resourceLevels&&inputFormat!==0)invalid('unsupported software texture snapshot format');
      const base=uint(texture.baseLOD===undefined?0:texture.baseLOD,'base LOD');
      if(base&&(texture.originalWidth===undefined||texture.originalHeight===undefined))invalid('resident mips require original dimensions');
      const width=uint(texture.originalWidth===undefined?texture.width:texture.originalWidth,'original width');
      const height=uint(texture.originalHeight===undefined?texture.height:texture.originalHeight,'original height');
      if(cube&&(width!==height||value('addressU',1)!==3||value('addressV',1)!==3))
        invalid('native cube sampling currently requires square CLAMP faces');
      const table=this.alloc(faces.length*levels.length*16);draw.owned.push(table);
      for(let face=0;face<faces.length;face++)for(let i=0;i<levels.length;i++){
        const level=chains[face][i];
        if(!level||!Number.isInteger(level.width)||!Number.isInteger(level.height)
          ||level.width<1||level.height<1||level.width>2048||level.height>2048
          ||(volume&&level.depth!==Math.max(1,texture.depth>>i))
          ||(!level.resource&&typeof level.key!=='string'&&(!(level.pixels instanceof Uint8Array)||level.pixels.length!==level.width*level.height*(volume?level.depth:1)*4)))invalid(`invalid four-byte mip level ${i}`);
        let pixels,pitch=level.width*4;
        if(level.resource){
          if(level.pixels!==undefined||level.key!==undefined)invalid('ambiguous resource/pixel mip');
          if(level.resource.id===feedbackId)invalid('render target sampler feedback');
          const resource=this.colorResource(level.resource);
          if(!resource||resource.width!==level.width||resource.height!==level.height||level.pitch!==undefined&&level.pitch!==resource.pitch)invalid('invalid resource mip layout');
          pixels=resource.wa;pitch=resource.pitch;
        }else if(typeof level.key==='string'){
          pixels=volume?this.residentVolumeLevel(level):this.residentLevel(level,resourceLevels,draw);
        }else if(resourceLevels){
          const bgra=level.pixels.slice();for(let j=0;j<bgra.length;j+=4){bgra[j]=level.pixels[j+2];bgra[j+2]=level.pixels[j];}
          pixels=this.copy(bgra,draw.owned);
        }else pixels=this.copy(level.pixels,draw.owned);
        new Uint32Array(this.memory(),table.wa+(face*levels.length+i)*16,4).set([pixels,level.width,level.height,pitch]);
      }
      const desc=this.alloc(64);draw.owned.push(desc);
      new Uint32Array(this.memory(),desc.wa,16).set([1,levels.length,table.wa,format,
        uint(value('addressU',1),'addressU'),uint(value('addressV',1),'addressV'),uint(value('borderColor',0),'border color'),
        min,mag,mip,0,uint(value('maxMipLevel',0),'max mip level'),base,width,height,
        volume?2|(uint(value('addressW',1),'addressW')<<4)|(texture.depth<<8):cube?1:0]);
      new DataView(this.memory()).setFloat32(desc.wa+40,bias,true);
      bind('d3d_software_bind_texture_mips',stage,desc.wa);
    }
    step(draw){
      if(draw.setup){
        const setup=draw.setup;
        if(draw.streamRaster){
          const status=this.exports().d3d_software_step(draw.context,this.quadBudget);
          if(status!==0)return status;
          draw.streamRaster=false;this.retireBatch(draw);
          if(++setup.index<setup.batches.length)return 1;
          draw.setup=null;return 0;
        }
        if(!draw.context){
          const batch=setup.batches[setup.index];draw.batchOwnedStart=draw.owned.length;
          this.prepareBatch(setup.large?{...setup.snapshot,...batch}:batch,draw);
        }
        const status=this.exports().d3d_software_prepare_step(draw.context,1024,8);
        if(status!==0)return status;
        draw.finishSetup();draw.finishSetup=null;
        if(draw.streaming){draw.streamRaster=true;return 1;}
        if(++setup.index<setup.batches.length){draw.context=0;return 1;}
        draw.setup=null;draw.batchIndex=0;draw.context=draw.contexts[0];
        // Yield between setup and raster: every split batch and binder has now
        // validated, and no guest-visible pixel has been changed by this draw.
        return 1;
      }
      const status=this.exports().d3d_software_step(draw.context,this.quadBudget);
      if(status===0&&draw.contexts&&draw.batchIndex+1<draw.contexts.length){
        draw.context=draw.contexts[++draw.batchIndex];return 1;
      }
      return status;
    }
    completeDraw(draw){
      if(draw.samplesPublished)return;
      let samples=draw.streamedSamples||0n;
      for(const context of draw.contexts){
        const count=this.exports().d3d_software_samples(context);
        if(typeof count!=='bigint'||count<0n)invalid('native sample count unavailable');
        samples+=count;
      }
      // A split command publishes once, after every batch succeeds. Retained
      // contexts still exist here; cancellation/failure never reaches this path.
      this.completedSamples+=samples;this.lastDrawSamples=samples;
      draw.samplesPublished=true;
    }
    sampleCount(){this.idle();return this.completedSamples;}
    queryId(id){if(!Number.isInteger(id)||id<1||id>0xffffffff)invalid('invalid query identity');return id;}
    queryBegin(id){
      this.idle();this.queryId(id);
      if(!this.queries.has(id)){
        if(this.queries.size>=4096||this.bytes+32>this.budget)invalid('query budget exceeded');
        this.bytes+=32;
      }
      this.queries.set(id,this.completedSamples);return 1;
    }
    queryEnd(id){
      this.idle();this.queryId(id);
      if(!this.queries.has(id))invalid('query has no begin');
      const samples=this.completedSamples-this.queries.get(id);
      // Data-only wire format works in both JSON diagnostics and structured
      // clone. Guest DWORD narrowing belongs to the native API frontend.
      return {samplesLow:Number(samples&0xffffffffn),samplesHigh:Number((samples>>32n)&0xffffffffn)};
    }
    queryRelease(id){this.idle();this.queryId(id);if(this.queries.delete(id))this.bytes-=32;return 1;}
    draw(snapshot) {
      const draw=this.prepare(snapshot,true);
      try {
        let status=1;
        while(status===1)status=this.step(draw);
        if(status!==0)invalid(`native raster execution failed (${status})`);
        this.completeDraw(draw);
        return 1;
      } finally {this.release(draw);}
    }
    clear(color,flags,depth=1,rects=null,depthAttachment=undefined,stencil=0,colorAttachment=undefined,colorMask=15) {
      return this.clearCommand({color,flags,depth,rects,depthAttachment,stencil,colorAttachment,colorMask});
    }
    clearCommand(payload) {
      this.idle();
      const {color,flags,depth,rects:regions,depthAttachment,stencil,colorAttachment,colorMask:channels}=
        Clear.command(payload,this.width,this.height);
      let colorMask=channels;
      const target=this.colorSurface(colorAttachment);
      const c=color.map(v=>Math.round(v*255));
      if(target.format===23){
        for(let i=0;i<3;i++){const shift=i===1?2:3,bits=c[i]>>>shift;c[i]=(bits<<shift)|(bits>>>(i===1?4:2));}
        c[3]=255;colorMask=(colorMask&7)|8;
      }
      const surface=flags&6?this.depthSurface(depthAttachment,target.width,target.height):null;
      if((flags&2)&&!surface)invalid('depth clear without depth attachment');
      const storedDepth=surface?this.exports().d3d_software_quantize_depth(surface.format,depth):depth;
      const packed=((target.format===22?255:c[3])<<24|c[0]<<16|c[1]<<8|c[2])>>>0;
      const mask=((colorMask&1?0xff0000:0)|(colorMask&2?0xff00:0)|
        (colorMask&4?0xff:0)|(colorMask&8?0xff000000:0))>>>0;
      for(const [left,top,right,bottom]of regions)if(right>left&&bottom>top){
        const offset=top*target.pitch+left*4;
        const clear=this.exports()[colorMask===15?'d3d_software_clear':'d3d_software_clear_masked'];
        if(clear(target.wa+offset,right-left,bottom-top,target.pitch,packed,
          surface?surface.wa+top*surface.pitch+left*4:0,surface?surface.pitch:0,storedDepth,flags&3,mask)!==0)invalid('native clear failed');
        if((flags&4)&&this.exports().d3d_software_clear_stencil(surface.stencil+top*surface.width+left,
          right-left,bottom-top,surface.width,stencil)!==0)invalid('native stencil clear failed');
      }
      return 1;
    }
    readPixels(){this.idle();return new Uint8Array(this.memory(),this.target.wa,this.pitch*this.height).slice();}
    present(){return {pixels:this.readPixels(),width:this.width,height:this.height,pitch:this.pitch};}
    cancel(){if(this.active){const draw=this.active;if(draw.context)this.exports().d3d_software_cancel(draw.context);this.release(draw);}return true;}
    destroy(){if(this.destroyed)return;this.cancel();this.bytes-=this.queries.size*32;this.queries.clear();this.freeFixedCache();this.releaseTextures([...this.residentTextures.keys()]);for(const id of this.colorSurfaces.keys())this.releaseColor(id);for(const surface of this.depthSurfaces.values())this.free(surface);this.depthSurfaces.clear();this.free(this.target);this.free(this.depth);this.destroyed=true;}
  }
  return {Device, copyPayload, softwareQualityFlags, SOFTWARE_QUALITY};
});
