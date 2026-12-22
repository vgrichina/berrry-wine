#!/usr/bin/env node
'use strict';

// Real packed19 -> GL raster span -> GPS DRAW_UP -> native WAT software
// executor. No test-only WAT or source transforms. The independent horizontal
// oracle interpolates S/W, T/W and Q/W, then divides at each fragment.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { bootRenderHarness } = require('./render-helper');
const GS = require('../lib/gpu-stream');
const { Executor } = require('../lib/gpu-stream-software');
const { CALL_INDEX: GL } = require('../lib/gl-command-stream');
const { ownedGlCall, ownedWindow } = require('./helpers/gl-owned-host');
const N = 32, TEX = 0xde1;
const colors = [0xff2020, 0x20ff20, 0x2020ff, 0xffff20];

async function boot(module, gps) {
  let memory, executor, ring, h;
  const packets = [];
  h = await bootRenderHarness({ prebuiltModule: module, fonts: 'none', width: N, height: N,
    extraHostOverrides: {
      gpu_gl_call: ownedGlCall(() => memory, { gps }),
      gpu_stream_kick(addr, mode) {
        if (!executor) {
          executor = new Executor({ getExports: () => h.exports, getMemory: () => memory.buffer });
          const execute = executor.execute.bind(executor);
          executor.execute = rec => {
            if (rec.op === GS.OP.DRAW_UP) {
              const f = rec.fields, bytes = rec.arena(f.voff, f.vcount * f.stride);
              assert.equal(f.stride, 48);
              const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), vertices = [];
              for (let i = 0; i < f.vcount; i++) vertices.push([0,4,8,12,24,28,32].map(o => d.getFloat32(i*48+o,true)));
              packets.push(vertices);
            }
            return execute(rec);
          };
        }
        if (!ring) ring = new GS.Ring(() => memory.buffer, addr);
        GS.drain([ring], executor);
        if (mode === GS.CONST.KICK_CLOSE) { executor.close(); executor = ring = null; }
        return 1;
      },
    } });
  memory = h.memory;
  const e = h.exports;
  e.init_thread(1, 0x400000, 0, 0, 0, 0, 0); e.heap_init(0x800000);
  const wa = p => e.guest_to_wasm(p) >>> 0;
  const stack = wa(e.guest_alloc(128)), verts = wa(e.guest_alloc(76 * 6));
  function call(name, ...args) {
    const d = new DataView(memory.buffer, stack, 128);
    for (let i=0;i<32;i++) d.setUint32(i*4,0,true);
    args.forEach((v,i) => typeof v === 'object' ? d.setFloat32(4+i*4,v.f,true) : d.setUint32(4+i*4,v>>>0,true));
    const op = typeof name === 'number' ? name : GL[name]; assert.notEqual(op, undefined, name);
    return e.gl_wat_encoder_call(op, stack, /^wgl(CreateContext|MakeCurrent)$/.test(name) ? 42 : 0);
  }
  e.gl_sw_set_enabled(1); e.gl_gps_enable(gps);
  ownedWindow(e,42,N,N);
  const context=call('wglCreateContext',0);assert.ok(context,'real WGL context');
  assert.equal(call('wglMakeCurrent',0,context),1,'real WGL binding');
  call('glViewport',0,0,N,N);
  e.gl_mtx_set_mode(0x1700); e.gl_mtx_load_identity();
  e.gl_mtx_set_mode(0x1701); e.gl_mtx_load_identity(); e.gl_mtx_ortho(0,N,0,N,-1,1);
  e.gl_mtx_set_mode(0x1700);
  const p = e.guest_alloc(16) >>> 0, bytes = new Uint8Array(memory.buffer,wa(p),16);
  colors.forEach((c,i)=>bytes.set([c>>>16,(c>>>8)&255,c&255,255],i*4));
  call('glBindTexture',TEX,7); call('glTexImage2D',TEX,0,0x1908,2,2,0,0x1908,0x1401,p);
  call('glEnable',TEX);
  function draw(mode, points) {
    points.forEach((v,i)=>{
      const {x,y,z=0,w=1,s=0,t=.25,q=1,color=[1,1,1,1]} = v;
      const a = new Float32Array(memory.buffer,verts+i*76,19); a.fill(0);
      a.set([x*w,y*w,z*w,1,1,1,1,s,t]); a[14]=w; a[16]=q; a[18]=1;
      a.set(color,3); a[12]=a[13]=.25;
    });
    e.gl_sw_emit_packed19(verts,points.length,mode);
  }
  function picture() {
    call(55); if (gps) e.gl_gps_sync_front();
    const entry=e.gl_sw_front(),d=new DataView(memory.buffer),pitch=d.getUint16(entry+18,true),dib=d.getUint32(entry+20,true);
    return Array.from({length:N*N},(_,i)=>d.getUint32(dib+Math.floor(i/N)*pitch+(i%N)*4,true)&0xffffff);
  }
  function begin(c) {
    packets.length=0;
    call('glActiveTextureARB',0x84c1);call('glDisable',TEX);
    call('glActiveTextureARB',0x84c0);call('glBindTexture',TEX,7);
    call('glDisable',0xbc0);
    call('glDisable',0xc11); call('glDisable',0xb24);
    call('glClearColor',{f:0},{f:0},{f:0},{f:1}); call('glClear',0x4500);
    call('glTexParameteri',TEX,0x2800,c.linear?0x2601:0x2600);
    call('glTexParameteri',TEX,0x2801,c.linear?0x2601:0x2600);
    call('glTexParameteri',TEX,0x2802,c.wrap || 0x812f);
    call('glTexParameteri',TEX,0x2803,c.wrap || 0x812f);
    call('glTexEnvi',0x2300,0x2200,c.env || 0x1e01);
    call('glLineWidth',{f:c.width || 1}); call('glPointSize',{f:c.width || 1});
    if (c.scissor) { call('glScissor',...c.scissor); call('glEnable',0xc11); }
  }
  function solid(unit,base,rgba,env) {
    call('glActiveTextureARB',0x84c0+unit);
    call('glBindTexture',TEX,20+unit);
    bytes.set(rgba);
    call('glTexImage2D',TEX,0,base,1,1,0,0x1908,0x1401,p);
    call('glTexParameteri',TEX,0x2800,0x2600);call('glTexParameteri',TEX,0x2801,0x2600);
    call('glTexEnvi',0x2300,0x2200,env);call('glEnable',TEX);
    call('glActiveTextureARB',0x84c0);
  }
  return {e,call,draw,picture,begin,solid,packets,close(){e.gl_sw_reset();if(executor)executor.close();}};
}

function close(a,b,msg) { assert.ok(Math.abs(a-b)<2e-6,`${msg}: ${a} != ${b}`); }
function equalPixels(a,b,label,tolerance=0) {
  assert.equal(a.length,N*N); assert.equal(b.length,N*N);
  for(let i=0;i<a.length;i++)for(let shift=0;shift<24;shift+=8)
    assert.ok(Math.abs((a[i]>>>shift&255)-(b[i]>>>shift&255))<=tolerance,
      `${label} pixel (${i%N},${Math.floor(i/N)}) channel ${shift}: ${a[i].toString(16)} != ${b[i].toString(16)}`);
}
function horizontalOracle(c) {
  const [a,b]=c.points, out=Array(N*N).fill(0), y=N-a.y;
  for(let x=Math.min(a.x,b.x);x<Math.max(a.x,b.x);x++) {
    // Reversal changes the excluded endpoint under the diamond-exit rule.
    const col=a.x>b.x?x+1:x, u=(col-a.x)/(b.x-a.x);
    const q=(1-u)*a.q/(a.w||1)+u*b.q/(b.w||1);
    const s=((1-u)*a.s/(a.w||1)+u*b.s/(b.w||1))/q;
    const t=((1-u)*(a.t??.25)/(a.w||1)+u*(b.t??.25)/(b.w||1))/q;
    const index=v=>Math.min(1,Math.max(0,Math.floor(v*2)));
    if(c.scissor) {const [sx,sy,sw,sh]=c.scissor;if(col<sx||col>=sx+sw||y<N-sy-sh||y>=N-sy)continue;}
    out[y*N+col]=colors[index(t)*2+index(s)];
  }
  return out;
}

async function main() {
  const arg=process.argv.find(a=>a.startsWith('--wasm='));
  const module=new WebAssembly.Module(fs.readFileSync(arg?arg.slice(7):'build/wine-assembly.wasm'));
  const sw=await boot(module,0),gp=await boot(module,1);
  const horizontal={name:'horizontal-Q',mode:1,points:[{x:4,y:16,s:0,q:1},{x:28,y:16,s:3,q:3}]};
  const cases=[horizontal,
    {...horizontal,name:'reverse-Q',points:[...horizontal.points].reverse()},
    {...horizontal,name:'independent-W',points:[horizontal.points[0],{...horizontal.points[1],w:2}]},
    {...horizontal,name:'constant-Q',points:[{...horizontal.points[0],q:2},{...horizontal.points[1],q:2}]},
    {...horizontal,name:'fractional-Q',points:[{...horizontal.points[0],q:.5,s:.1},{...horizontal.points[1],q:1.5,s:1.4}]},
    {...horizontal,name:'both-texture-axes',points:[{...horizontal.points[0],t:0},{...horizontal.points[1],t:3}]},
    {...horizontal,name:'wide-oblique',width:3,points:[{x:3,y:7,s:.1,t:.2,q:1},{x:28,y:20,s:2.7,t:1.4,q:3}]},
    {...horizontal,name:'wide-y-major',width:5,points:[{x:8,y:4,s:.1,t:.2,q:1},{x:14,y:28,s:2.7,t:1.4,q:3}]},
    {...horizontal,name:'side-clipped',points:[{x:-8,y:16,s:0,q:1},{x:28,y:16,s:3,q:3}]},
    {...horizontal,name:'near-clipped',points:[{...horizontal.points[0],z:-2},{...horizontal.points[1],z:0}]},
    {...horizontal,name:'far-clipped',points:[{...horizontal.points[0],z:2},{...horizontal.points[1],z:0}]},
    {...horizontal,name:'scissor-offset',scissor:[9,10,14,12]},
  ];
  for(const env of [0x2100,0x2101,0x104,0xbe2])cases.push({...horizontal,name:'texenv-'+env.toString(16),env});
  for(const wrap of [0x2901,0x812f])cases.push({...horizontal,name:'linear-'+wrap.toString(16),wrap,linear:true});
  for(const q of [.5,2,4])cases.push({name:'point-Q-'+q,mode:0,width:4,points:[{x:16,y:16,s:.75*q,t:.25*q,q,w:2}]});
  cases.push({name:'point-scissored',mode:0,width:5,scissor:[15,15,2,2],points:[{x:16,y:16,s:1.5,t:.5,q:2}]});
  cases.push({name:'point-clipped',mode:0,width:5,points:[{x:-1,y:16,s:1.5,t:.5,q:2}]});
  // Return to Q=1 after every projective configuration: no stale shader/plane.
  cases.push({...horizontal,name:'plain-after-projective',points:[{x:4,y:16,s:0,q:1},{x:28,y:16,s:1,q:1}]});
  try {
    for(const c of cases) {
      sw.begin(c);gp.begin(c);sw.draw(c.mode,c.points);gp.draw(c.mode,c.points);
      const cpu=sw.picture(),actual=gp.picture();
      if(cases.indexOf(c)<6||c.name==='scissor-offset')equalPixels(cpu,horizontalOracle(c),c.name+' independent CPU oracle');
      const count=gp.packets.flat().length;
      if(c.name!=='point-clipped')assert.ok(count>0,`${c.name}: missing real GPS DRAW_UP span export; stats=${JSON.stringify(Array.from({length:80},(_,i)=>gp.e.gl_gps_stat(i)))}`);
      equalPixels(actual,cpu,c.name+' native GPS vs CPU',c.linear?1:0);
      assert.equal(gp.e.gl_gps_stat(14),0,c.name+' must stay on GPS');
      if(c.name==='horizontal-Q') {
        const vs=gp.packets.flat();assert.equal(vs.length,6);
        for(const v of vs) {
          assert.ok(v[0]===4||v[0]===28,'exact span endpoint X');
          assert.ok(v[1]===15.5||v[1]===16.5,'exact one-row quad Y');
          close(v[3],1,'position reciprocal W');close(v[4],v[0]===4?0:3,'homogeneous S');
          close(v[5],.25,'homogeneous T');close(v[6],v[0]===4?1:3,'projective Q from line plane');
        }
        equalPixels(actual,horizontalOracle(c),'independent GPS quotient oracle');
        assert.equal(actual[16*N+10],colors[1],'quarter-width boundary, not affine midpoint');
      }
      if(c.name.startsWith('point-Q-')) {
        const expected=Array(N*N).fill(0);for(let y=14;y<18;y++)for(let x=14;x<18;x++)expected[y*N+x]=colors[1];
        equalPixels(actual,expected,c.name+' constant S/Q T/Q oracle');
        for(const v of gp.packets.flat()){close(v[4],.75,'point S/Q');close(v[5],.25,'point T/Q');close(v[6],1,'point already divided Q');}
      }
      console.log('PASS '+c.name+' exact pixels and native span export ('+count+' vertices)');
    }
    // Khronos ARB_texture_env_add table3.19 / GL1.3 table3.23. Use actual
    // texture uploads and alpha tests so alpha is observable on the RGB front.
    const tri=color=>[{x:4,y:4,color},{x:28,y:4,color},{x:4,y:28,color}];
    const formats=[0x1906,0x1909,0x190a,0x8049,0x1907,0x1908];
    for(const unit of [0,1])for(const base of formats)for(const alpha of [1,.5])for(const ref of [.1,.25,.8]) {
      const label=`ADD unit${unit} base${base.toString(16)} incoming-alpha${alpha}>${ref}`;
      for(const h of [sw,gp]) {
        h.begin({});
        if(unit===1)h.solid(0,0x1908,[255,255,255,255],0x2100);
        h.solid(unit,base,[51,102,153,85],0x104);
        h.call('glAlphaFunc',0x204,{f:ref});h.call('glEnable',0xbc0);
        h.draw(4,tri([1,0,0,alpha]));
      }
      const cpu=sw.picture(),actual=gp.picture();equalPixels(actual,cpu,label);
      const alphaMult=[0x1906,0x190a,0x1908].includes(base);
      const expectedAlpha=alphaMult?alpha*85/255:base===0x8049?Math.min(1,alpha+51/255):alpha;
      const visible=expectedAlpha>ref;
      const rgb=base===0x1906?0xff0000:([0x1909,0x190a,0x8049].includes(base)?0xff3333:0xff6699);
      assert.equal(cpu[16*N+8],visible?rgb:0,label+' independent base/alpha oracle CPU');
      assert.equal(actual[16*N+8],visible?rgb:0,label+' independent base/alpha oracle GPS');
      assert.ok(gp.packets.length>0,label+' exported');assert.equal(gp.e.gl_gps_stat(14),0,label+' no fallback');
      console.log('PASS '+label);
    }
    // Cache every pair on the same live context, then revisit the pairs in
    // reverse order. Binary texels keep these exact independently of rounding.
    const modes=[0x2100,0x1e01,0x2101,0xbe2,0x104],pairs=[];
    for(const a of modes)for(const b of modes)pairs.push([a,b]);
    const combine=(d,t,m)=>m===0x104?d.map((v,i)=>Math.min(255,v+t[i])):
      m===0x1e01||m===0x2101?t:m===0xbe2?d.map((v,i)=>v*(255-t[i])/255):d.map((v,i)=>v*t[i]/255);
    for(const [a,b] of [...pairs,...pairs.slice().reverse()]) {
      const label=`mode-pair ${a.toString(16)}/${b.toString(16)}`;
      for(const h of [sw,gp]){h.begin({});h.solid(0,0x1908,[255,0,255,255],a);h.solid(1,0x1908,[0,255,255,255],b);h.draw(4,tri([0,1,0,1]));}
      const cpu=sw.picture(),actual=gp.picture(),rgb=combine(combine([0,255,0],[255,0,255],a),[0,255,255],b);
      equalPixels(actual,cpu,label);assert.equal(actual[16*N+8],rgb[0]*65536+rgb[1]*256+rgb[2],label+' independent oracle');
      assert.ok(gp.packets.length>0,label+' exported');assert.equal(gp.e.gl_gps_stat(14),0,label+' no fallback');
    }
    console.log('PASS all 25 texture-unit mode keys, forward and reverse');
    // Saturation is per stage: (204+204) clamps to255 BEFORE multiplying
    // by85/255. Delaying the clamp would produce136 instead of85.
    for(const h of [sw,gp]){h.begin({});h.solid(0,0x1908,[204,204,204,255],0x104);h.solid(1,0x1908,[85,85,85,255],0x2100);h.draw(4,tri([.8,.8,.8,1]));}
    const saturated=gp.picture();
    equalPixels(saturated,sw.picture(),'ADD per-stage saturation');
    assert.equal(saturated[16*N+8],0x555555,'independent per-stage saturation oracle');
    assert.equal(gp.e.gl_gps_stat(14),0,'stage saturation stays on GPS');
    console.log('PASS ADD saturation before second texture unit');
    // Real unsupported state retains its decline rather than dropping the draw.
    const c={...horizontal,name:'polygon-stipple-guard'};
    sw.begin(c);gp.begin(c);sw.call('glEnable',0xb42);gp.call('glEnable',0xb42);
    sw.draw(1,c.points);gp.draw(1,c.points);equalPixels(gp.picture(),sw.picture(),c.name);
    assert.ok(gp.e.gl_gps_stat(19)>0,'polygon stipple still declines reason3');
    console.log('PASS existing unsupported-state reason3 guard');
  } finally {gp.close();sw.close();}
}
main().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
