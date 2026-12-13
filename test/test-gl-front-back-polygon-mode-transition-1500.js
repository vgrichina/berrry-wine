'use strict';
// Windows 98 emulator rendering compatibility: public x86 separate FRONT/BACK fill/line swap and restore.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const { ownedGlCall } = require('./helpers/gl-owned-host');
const apis = require('../src/api_table.json');

// Independent window-space oracle. No renderer edge, clipping or snap helpers.
// GL 1.1/2.1 3.4.1: ideal open diamonds, excluding the terminal diamond.
// Our dyadic inputs avoid diamond boundaries/corners; no epsilon is needed.
function diamond(a,b) {
  const out=[];
  for(let y=0;y<8;y++) for(let x=0;x<16;x++) {
    let lo=0,hi=1;
    for(const [u,v,c] of [[a[0]+a[1],b[0]+b[1],x+y+1],
      [a[0]-a[1],b[0]-b[1],x-y]]) {
      if(u===v) { if(Math.abs(u-c)>=0.5) hi=-1; }
      else { const p=(c-0.5-u)/(v-u),q=(c+0.5-u)/(v-u);
        lo=Math.max(lo,Math.min(p,q)); hi=Math.min(hi,Math.max(p,q)); }
    }
    const terminal=Math.abs(b[0]-x-0.5)+Math.abs(b[1]-y-0.5)<0.5;
    if(lo<hi && !terminal) out.push([x,y]);
  }
  return out;
}
function fill(vertices) {
  const out=[];
  for(let y=0;y<8;y++) for(let x=0;x<16;x++) {
    const sides=vertices.map(([ax,ay],i)=> {
      const [bx,by]=vertices[(i+1)%vertices.length];
      return (bx-ax)*(y+0.5-ay)-(by-ay)*(x+0.5-ax);
    });
    assert(sides.every(s=>s!==0),'no fill sample on an edge in this witness');
    if(sides.every(s=>s>0)||sides.every(s=>s<0)) out.push([x,y]);
  }
  return out;
}
const key=([x,y])=>y*16+x;
function allowedLine(a,b,actual,label) {
  const ideal=diamond(a,b),axis=Math.abs(b[0]-a[0])>=Math.abs(b[1]-a[1])?0:1;
  assert(Math.abs(actual.length-ideal.length)<=1,label+': fragment count within one');
  assert.equal(new Set(actual.map(p=>p[axis])).size,actual.length,label+': unique major coordinates');
  for(const p of actual) assert(ideal.some(q=>Math.abs(p[0]-q[0])<=1&&Math.abs(p[1]-q[1])<=1),
    label+': corresponding diamond fragment within one in each axis');
  // Required connected coverage; a color-only envelope must not bless holes.
  const ordered=actual.slice().sort((p,q)=>p[axis]-q[axis]);
  for(let i=1;i<ordered.length;i++) {
    assert.equal(ordered[i][axis]-ordered[i-1][axis],1,label+': no major-axis hole');
    assert(Math.abs(ordered[i][1-axis]-ordered[i-1][1-axis])<=1,label+': connected');
  }
  return ideal;
}

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm');
  const moduleSHA256 = crypto.createHash('sha256').update(wasm).digest('hex');
  console.log(JSON.stringify({moduleSHA256}));
  let memory;
  const h = await bootRenderHarness({fonts:'none', width:16, height:8,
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
  const output=alloc(544),query=alloc(48),observations=[];
  const error=()=>assert.equal(api('glGetError'),0);
  function integers(pname,want) {
    put(query,Buffer.alloc(48,0xa7)); api('glGetIntegerv',pname,query+16);
    const expected=Buffer.alloc(48,0xa7);
    want.forEach((v,i)=>expected.writeUInt32LE(v>>>0,16+i*4));
    assert.deepEqual(read(query,48),expected,'whole query and guards');
  }
  // Bottom row first. Literal *ideal* rows cross-check the analytic oracle.
  // Absence of ties does not remove 3.4.1's alternate-line allowance.
  const colors={B:[0,0,255,255],R:[255,0,0,255],G:[0,255,0,255]};
  const frontFillBackLine=[
    'BBBBBBBBBBBBBBBB',
    'BRRRRRBBBGGGGGBB',
    'BRRRBBBBBGBBGBBB',
    'BRRBBBBBBGBGBBBB',
    'BRBBBBBBBGGBBBBB',
    'BBBBBBBBBBBBBBBB',
    'BBBBBBBBBBBBBBBB',
    'BBBBBBBBBBBBBBBB'];
  const frontLineBackFill=[
    'BBBBBBBBBBBBBBBB',
    'BRRRRRBBBGGGGGBB',
    'BRBBRBBBBGGGBBBB',
    'BRBRBBBBBGGBBBBB',
    'BRRBBBBBBGBBBBBB',
    'BBBBBBBBBBBBBBBB',
    'BBBBBBBBBBBBBBBB',
    'BBBBBBBBBBBBBBBB'];
  assert.notDeepEqual(frontFillBackLine,frontLineBackFill);
  const triangles=[[[1.125,1.125],[6.125,1.125],[1.125,5.125]],
    [[9.125,5.125],[14.125,1.125],[9.125,1.125]]];
  const blank=()=>Array.from({length:8},()=>Array(16).fill('B'));
  function image(parts) {
    const rows=blank();
    for(const [points,color] of parts) for(const [x,y] of points) rows[y][x]=color;
    return rows.map(row=>row.join(''));
  }
  const edges=v=>v.map((a,i)=>[a,v[(i+1)%v.length]]);
  const idealBoundary=v=>edges(v).flatMap(([a,b])=>diamond(a,b));
  assert.deepEqual(image([[fill(triangles[0]),'R'],[idealBoundary(triangles[1]),'G']]),frontFillBackLine);
  assert.deepEqual(image([[idealBoundary(triangles[0]),'R'],[fill(triangles[1]),'G']]),frontLineBackFill);
  // Direct oracle controls, including the half-open terminal-center convention.
  assert.deepEqual(diamond([1.5,2.5],[5.5,2.5]),[[1,2],[2,2],[3,2],[4,2]]);
  assert.deepEqual(diamond([5.5,2.5],[1.5,2.5]),[[2,2],[3,2],[4,2],[5,2]]);
  const horizontal=diamond([1.125,1.125],[6.125,1.125]);
  allowedLine([1.125,1.125],[6.125,1.125],horizontal,'ideal control');
  allowedLine([1.125,1.125],[6.125,1.125],horizontal.map(([x,y])=>[x,y-1]),'permitted alternate control');
  assert.throws(()=>allowedLine([1.125,1.125],[6.125,1.125],[],'missing line'),/fragment count/);
  assert.throws(()=>allowedLine([1.125,1.125],[6.125,1.125],horizontal.map(([x,y])=>[x,y+2]),
    'displaced line'),/corresponding diamond/);
  assert.throws(()=>allowedLine([1.125,1.125],[6.125,1.125],[[1,0],[1,1],[2,1],[3,1],[4,1]],
    'thick line'),/unique major/);
  const boundaries=[];
  function geometry(vertices,mode,color) {
    api('glColor4f',...color.map(f)); api('glBegin',mode);
    // Identity clip coordinates -> (x/8-1,y/4-1,0,1) -> exact window (x,y).
    for(const [x,y] of vertices) api('glVertex3f',f(x/8-1),f(y/4-1),0);
    api('glEnd');
  }
  function pixels(label) {
    api('glFinish'); put(output,Buffer.alloc(544,0xa7));
    api('glReadPixels',0,0,16,8,0x1908,0x1401,output+16); error();
    const full=read(output,544);
    assert.deepEqual(full.subarray(0,16),Buffer.alloc(16,0xa7),label+': leading output guard');
    assert.deepEqual(full.subarray(528),Buffer.alloc(16,0xa7),label+': trailing output guard');
    return full;
  }
  function lineControl(a,b,label) {
    api('glClear',0x4000); geometry([a,b],1,[1,0,0,1]);
    const full=pixels(label),points=[];
    for(let y=0;y<8;y++) for(let x=0;x<16;x++) {
      const p=Array.from(full.subarray(16+key([x,y])*4,20+key([x,y])*4));
      if(p[0]) { assert.deepEqual(p,colors.R,label+': full red RGBA'); points.push([x,y]); }
      else assert.deepEqual(p,colors.B,label+': unchanged blue clear RGBA');
    }
    const ideal=allowedLine(a,b,points,label);
    observations.push({label,a,b,ideal,points}); return points;
  }
  function boundaryControl(vertices,label) {
    return edges(vertices).flatMap(([a,b],i)=>lineControl(a,b,label+' edge '+i));
  }
  function compare(full,rows,label) {
    assert.equal(rows.length,8); rows.forEach(row=>assert.equal(row.length,16));
    const expected=Buffer.alloc(544,0xa7);
    expected.set(rows.flatMap(row=>[...row].flatMap(c=>colors[c])),16);
    assert.deepEqual(full,expected,label+': all 128 RGBA pixels and both guards');
  }
  function draw(front,back,label) {
    api('glPolygonMode',0x404,front); api('glPolygonMode',0x405,back);
    integers(0xb40,[front,back]); integers(0xba2,[0,0,16,8]);
    integers(0xb46,[0x901]);
    assert.equal(api('glIsEnabled',0xb44),0,'culling stays disabled');
    api('glClear',0x4000);
    // Left CCW: (1.125,1.125), (6.125,1.125), (1.125,5.125).
    // Right CW is the translated reversal. Geometry never changes by phase.
    geometry(triangles[0],4,[1,0,0,1]); geometry(triangles[1],4,[0,1,0,1]);
    const rows=image([[front===0x1b02?fill(triangles[0]):boundaries[0],'R'],
      [back===0x1b02?fill(triangles[1]):boundaries[1],'G']]);
    // Whole polygon boundary must equal independently constrained public lines.
    // This is relational coverage, not an exact-native diamond-pixel claim.
    compare(pixels(label),rows,label);
    const rgba=Array.from(read(output+16,512));
    observations.push({label,front,back,rows,rgba}); return rgba;
  }
  try {
    const kernel=invoke(r(iat('GetModuleHandleA')),[str('kernel32.dll')]); assert(kernel);
    const threadId=invoke(r(iat('GetProcAddress')),[kernel,str('GetCurrentThreadId')]); assert(threadId);
    assert.equal(invoke(threadId,[]),1,'this local public fixture runs on guest TID 1');
    gl=invoke(r(iat('LoadLibraryA')),[str('opengl32.dll')]); assert(gl); libraries.push(gl);
    user=invoke(r(iat('LoadLibraryA')),[str('user32.dll')]); assert(user); libraries.push(user);
    hwnd=api('CreateWindowExA',0,str('STATIC'),str('Separate front/back polygon mode transition'),0x10000000,
      0,0,16,8,0,0,0,0); assert(hwnd);
    dc=api('GetDC',hwnd); assert(dc); context=api('wglCreateContext',dc); assert(context);
    assert.equal(api('wglMakeCurrent',dc,context),1);
    api('glViewport',0,0,16,8); api('glDrawBuffer',0x405); api('glReadBuffer',0x405);
    api('glPixelStorei',0xd05,1);
    for (const mode of [0x1700,0x1701]) { api('glMatrixMode',mode); api('glLoadIdentity'); }
    api('glClearColor',f(0),f(0),f(1),f(1)); api('glColor4f',f(1),f(0),f(0),f(1));
    api('glFrontFace',0x901); api('glDisable',0xb44);
    boundaries.push(...triangles.map((v,i)=>boundaryControl(v,'triangle '+i)));
    // Second authored public control: a convex quad's boundary has no fan
    // diagonal. Its deep interior is unambiguously clear in LINE, filled in FILL.
    const quad=[[1.125,1.125],[14.125,1.125],[14.125,6.125],[1.125,6.125]];
    const quads=[quad,quad.slice().reverse()];
    const quadBoundaries=quads.map((v,i)=>boundaryControl(v,'quad '+i));
    for(const [front,back] of [[0x1b02,0x1b01],[0x1b01,0x1b02],[0x1b02,0x1b01]]) {
      api('glPolygonMode',0x404,front); api('glPolygonMode',0x405,back);
      integers(0xb40,[front,back]);
      assert.equal(api('glIsEnabled',0xb44),0,'quad culling stays disabled');
      for(const [face,mode] of [front,back].entries()) {
        const color=face?'G':'R',vertices=quads[face];
        api('glClear',0x4000); geometry(vertices,9,face?[0,1,0,1]:[1,0,0,1]);
        const full=pixels('quad');
        compare(full,image([[mode===0x1b02?fill(vertices):quadBoundaries[face],color]]),
          'quad front/back boundary versus fan');
        assert.deepEqual(Array.from(full.subarray(16+key([7,3])*4,20+key([7,3])*4)),
          mode===0x1b02?colors[color]:colors.B,'required deep interior selects each face mode');
        observations.push({label:'quad',face,front,back,mode,rgba:Array.from(full.subarray(16,528))});
      }
    }
    // 3.4.1 rule 4: same-direction connected lines neither duplicate the shared
    // endpoint nor leave a gap. Check both directions without guessing its pixel.
    for(const vertices of [[[1.125,3.125],[6.125,3.125],[14.125,3.125]],
      [[14.125,3.125],[6.125,3.125],[1.125,3.125]]]) {
      const a=lineControl(vertices[0],vertices[1],'joined first');
      const b=lineControl(vertices[1],vertices[2],'joined second');
      assert(!a.some(p=>b.some(q=>key(p)===key(q))),'half-open connected segments do not duplicate');
      const both=[...a,...b].sort((p,q)=>p[0]-q[0]);
      for(let i=1;i<both.length;i++) {
        assert.equal(both[i][0]-both[i-1][0],1,'joined segments have no gap');
        assert(Math.abs(both[i][1]-both[i-1][1])<=1,'joined continuity');
      }
    }
    const first=draw(0x1b02,0x1b01,'FRONT fill BACK line');
    const swapped=draw(0x1b01,0x1b02,'FRONT line BACK fill');
    const restored=draw(0x1b02,0x1b01,'restored FRONT fill BACK line');
    assert.deepEqual(restored,first,'both faces restore every RGBA pixel');
    assert.notDeepEqual(restored,swapped,'separate face modes change both fixed triangles');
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
  console.log('PASS separate front/back polygon mode transition '+JSON.stringify({moduleSHA256,calls,guestTIDs:[1],observations,resourcesClosed:true}));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
