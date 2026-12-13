'use strict';
// Authored public OpenGL 2.1 compatibility; literal projected scenes, no game data.
// Rules: sections 2.12, 2.14.1, 3.3.1, 3.4.1, 3.5.1 and 3.5.4.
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
    assert.equal(args.length, apis.find(a => a.name === name).nargs, name + ' public argument count');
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
  async function qualify(){
    api('glColor4f',f(1),0,0,f(1));state();
    // Freeze the zero-area witness first. Projected window vertices are exactly
    // (8.25,8.25),(16.25,8.25),(24.25,8.25). Area is zero under BOTH conventions.
    // Size-one points occupy floor(x),floor(y); none touch a pixel boundary.
    const degenerate=[[-.484375,-.484375,0,1],[.015625,-.484375,0,1],[.515625,-.484375,0,1]];
    for(const front of [CCW,CW])for(const cull of [F,B,FB])for(const mode of [POINT,LINE,FILL])for(const reverse of [false,true]){
      setup(front,cull,1,mode,mode);clear();draw(reverse?degenerate.slice().reverse():degenerate);
      const survives=cull===F;
      const checks=mode===POINT?[rect(8,8,1,1,survives?R:K),rect(16,8,1,1,survives?R:K),rect(24,8,1,1,survives?R:K)]:
        mode===LINE&&survives?[{band:[11,7,10,3]}]:[rect(10,7,12,3,K)];
      pixels('zero-area '+front+' '+cull+' '+mode+' '+reverse,[...checks,rect(10,12,12,4,K)]);
    }
    for(const front of [CCW,CW]){
      setup(front,B,0,FILL,POINT);clear();draw(degenerate);
      pixels('zero-area back mode '+front,[rect(8,8,1,1,R),rect(16,8,1,1,R),rect(24,8,1,1,R),rect(12,12,8,4,K)]);
    }
    // Collinear 3D triangle crosses near AND far. The visible point-mode
    // boundary has literal window X=12.25,16.25,20.25 at Y=8.25.
    const clippedDegenerate=[[-.484375,-.484375,-2,1],[.015625,-.484375,0,1],[.515625,-.484375,2,1]];
    for(const front of [CCW,CW])for(const reverse of [false,true]){
      setup(front,F,1,POINT,POINT);clear();draw(reverse?clippedDegenerate.slice().reverse():clippedDegenerate);
      pixels('clipped zero-area '+front+' '+reverse,[rect(12,8,1,1,R),rect(16,8,1,1,R),rect(20,8,1,1,R),rect(8,8,1,1,K),rect(24,8,1,1,K)]);
    }
    const projection=input(Buffer.from(new Float32Array([1,0,0,0,0,1,0,0,0,0,-1.5,-1,0,0,-2.5,0]).buffer));
    const scenes=[
      {name:'perspective triangle',v:[[-1.5,-1.5,-2,1],[2.25,-2.25,-3,1],[0,3,-4,1]],top:4,projection:true},
      // Behind-eye apex clips into an upper trapezoid. For the surviving
      // region x=14..18,y=10..14 is strictly inside; orientation is CCW.
      {name:'eye crossing triangle',v:[[-.75,-.75,0,1],[.75,-.75,0,1],[0,1.5,0,-1]],top:4},

      {name:'identity triangle',v:triangle,top:4},
      {name:'identity convex',v:square,top:9},
      // Same literal projected triangle: each coordinate is multiplied by its
      // positive W. No renderer clip/area helper is consulted by this oracle.
      {name:'varying W triangle',v:[[-.75,-.75,0,1],[1.5,-1.5,0,2],[0,3,0,4]],top:4},
      {name:'mirrored triangle',v:triangle,top:4,mirror:true},
      {name:'partial right convex',v:[[-.75,-.75,0,1],[1.5,-.75,0,1],[1.5,.75,0,1],[-.75,.75,0,1]],top:9},
      {name:'partial bottom convex',v:[[-.75,-1.5,0,1],[.75,-1.5,0,1],[.75,.75,0,1],[-.75,.75,0,1]],top:9},
      {name:'partial top convex',v:[[-.75,-.75,0,1],[.75,-.75,0,1],[.75,1.5,0,1],[-.75,1.5,0,1]],top:9},
      {name:'partial right triangle',v:[[-.75,-.75,0,1],[1.5,-.75,0,1],[0,.75,0,1]],top:4},
      {name:'partial bottom triangle',v:[[-.75,-1.5,0,1],[.75,-1.5,0,1],[0,.75,0,1]],top:4},
      {name:'partial top triangle',v:[[-.75,-.75,0,1],[.75,-.75,0,1],[0,1.5,0,1]],top:4},
      {name:'partial left convex',v:[[-1.5,-.75,0,1],[.75,-.75,0,1],[.75,.75,0,1],[-1.5,.75,0,1]],top:9},
      // Near-only z=x-.75 cuts x=-.25 (window12). Far-only z=x+.75
      // cuts x=.25 (window20). The combined z=2x cuts window x=8 and24.
      {name:'partial near convex',v:[[-.75,-.75,-1.5,1],[.75,-.75,0,1],[.75,.75,0,1],[-.75,.75,-1.5,1]],top:9},
      {name:'partial far convex',v:[[-.75,-.75,0,1],[.75,-.75,1.5,1],[.75,.75,1.5,1],[-.75,.75,0,1]],top:9},
      {name:'partial near far convex',v:square.map(([x,y])=>[x,y,2*x,1]),top:9},
      {name:'partial near triangle',v:[[-.75,-.75,0,1],[.75,-.75,0,1],[0,.75,-2,1]],top:4},
      {name:'partial far triangle',v:[[-.75,-.75,0,1],[.75,-.75,0,1],[0,.75,2,1]],top:4},
      {name:'partial side triangle',v:[[-1.5,-.75,0,1],[.75,-.75,0,1],[0,.75,0,1]],top:4},
    ];
    for(const s of scenes)for(const reverse of [false,true])for(const front of [CCW,CW])for(const cull of [F,B,FB])for(const enabled of [0,1]){
      identity();if(s.projection){api('glMatrixMode',0x1701);api('glLoadMatrixf',projection);api('glMatrixMode',0x1700);}if(s.mirror)api('glScalef',f(-1),f(1),f(1));
      const isCCW=!(reverse!==!!s.mirror),isFront=isCCW===(front===CCW);
      const visible=!enabled||(cull!==FB&&cull!==(isFront?F:B));
      setup(front,cull,enabled);clear();draw(reverse?s.v.slice().reverse():s.v,s.top);
      const cuts=s.name==='partial near convex'?[rect(8,10,2,8,K)]:s.name==='partial far convex'?[rect(23,10,2,8,K)]:
        s.name==='partial near far convex'?[rect(4,10,2,8,K),rect(26,10,2,8,K)]:
        /partial (near|far) triangle/.test(s.name)?[rect(14,20,4,4,K)]:[];
      pixels(s.name+' '+reverse+' '+front+' '+cull+' '+enabled,[visible?inside:emptyInside,outside,...cuts]);
    }
    identity();
    for(const [name,v]of [['near',square.map(([x,y])=>[x,y,-2,1])],['far',square.map(([x,y])=>[x,y,2,1])],['left',square.map(([x,y])=>[x-3,y,0,1])],['right',square.map(([x,y])=>[x+3,y,0,1])],['bottom',square.map(([x,y])=>[x,y-3,0,1])],['top',square.map(([x,y])=>[x,y+3,0,1])]]){
      for(const mode of [POINT,LINE,FILL]){setup(CW,F,0,mode,mode);clear();draw(v,9);pixels('fully clipped '+name+' '+mode,[rect(0,0,32,32,K)]);}
    }
    // Boundary of the clipped convex rectangle is window x=8..24,y=4..28.
    // Check all four edges in bounded bands and exclude triangulation diagonals.
    const clipped=square.map(([x,y])=>[x,y,2*x,1]);
    for(const reverse of [false,true])for(const front of [CCW,CW])for(const mode of [POINT,LINE,FILL]){
      const isFront=(!reverse)===(front===CCW);
      setup(front,B,0,isFront?mode:FILL,isFront?FILL:mode);clear();draw(reverse?clipped.slice().reverse():clipped,9);
      const checks=mode===FILL?[rect(11,9,10,12,R),rect(4,9,2,12,K),rect(26,9,2,12,K)]:mode===LINE?
        [{band:[7,9,3,14]},{band:[23,9,3,14]},{band:[11,3,10,3]},{band:[11,27,10,3]},rect(12,10,8,12,K)]:
        [rect(8,4,1,1,R),rect(24,4,1,1,R),rect(24,28,1,1,R),rect(8,28,1,1,R),rect(11,8,10,16,K)];
      pixels('clipped full boundary '+reverse+' '+front+' '+mode,checks);
    }
    // State save/restore encloses list execution. A
    // geometry-only list which must consume the caller's current winding/modes.
    setup(CCW,B,1,FILL,LINE);api('glPushAttrib',8);setup(CW,F,0,POINT,FILL);api('glPopAttrib');state(CCW,B,1,[FILL,LINE]);
    const list=api('glGenLists',2);assert(list); api('glDeleteLists',list+2,0);
    try{
      api('glNewList',list,0x1300);draw(triangle);api('glEndList');state(CCW,B,1,[FILL,LINE]);
      for(const front of [CCW,CW,CCW]){setup(front,B,1,FILL,POINT);clear();api('glCallList',list);pixels('geometry list '+front,[front===CCW?inside:emptyInside,outside]);}
      api('glNewList',list+1,0x1300);setup(CW,F,0,POINT,FILL);api('glEndList');
      setup(CCW,B,1,FILL,LINE);api('glPushAttrib',8);api('glCallList',list+1);state(CW,F,0,[POINT,FILL]);api('glPopAttrib');state(CCW,B,1,[FILL,LINE]);
      api('glNewList',list+1,0x1301);setup(CW,F,0,POINT,FILL);api('glEndList');state(CW,F,0,[POINT,FILL]);
      setup();api('glCallList',list+1);state(CW,F,0,[POINT,FILL]);
      // Compile and execute geometry which crosses two clip planes. Caller
      // cull/mode changes after compilation must apply during every playback.
      api('glNewList',list,0x1300);draw(clipped,9);api('glEndList');
      for(const front of [CCW,CW]){setup(front,B,1);clear();api('glCallList',list);pixels('clipped geometry list '+front,[front===CCW?inside:emptyInside,outside,rect(4,10,2,8,K)]);}
      // Rejected state setters are absent from both COMPILE and
      // COMPILE_AND_EXECUTE lists, preserving later ordinary pixels.
      for(const compileMode of [0x1300,0x1301]){
        setup(CCW,B,1);api('glNewList',list+1,compileMode);
        api('glFrontFace',0x777);api('glCullFace',0x777);api('glEndList');
        const rejected=api('glGetError');if(rejected!==0x500)failures.push({label:'invalid list '+compileMode,message:'expected INVALID_ENUM, got '+rejected});
        if(rejected===0x500)state(CCW,B,1,[FILL,FILL]);api('glCallList',list+1);if(rejected===0x500)state(CCW,B,1,[FILL,FILL]);clear();draw(triangle);pixels('invalid setters list '+compileMode,[inside,outside]);
      }
    }finally{api('glDeleteLists',list,2);}
    function expectError(value,label){const actual=api('glGetError');if(actual!==value){failures.push({label,message:'error '+actual+' expected '+value});console.log(JSON.stringify({validationFailure:failures.at(-1)}));}}
    // Invalid setters must not replace the retained valid convention/mode.
    setup(CCW,B,1);api('glFrontFace',0x777);expectError(0x500,'invalid front enum');clear();draw(triangle);pixels('invalid front retains pixels',[inside,outside]);
    setup(CCW,B,1);api('glCullFace',0x777);expectError(0x500,'invalid cull enum');clear();draw(triangle.slice().reverse());pixels('invalid cull retains pixels',[emptyInside,outside]);
    setup(CCW,B,1);api('glPolygonMode',0x777,LINE);expectError(0x500,'invalid polygon face');clear();draw(triangle);pixels('invalid polygon face retains pixels',[inside,outside]);
    api('glPolygonMode',F,0x777);expectError(0x500,'invalid polygon mode');state(CCW,B,1,[FILL,FILL]);
    assert.deepEqual(failures, [], 'pre-Begin literal pixels and rejected setters');
    for(const name of ['glFrontFace','glCullFace','glPolygonMode']){
      setup(CCW,B,1);clear();api('glBegin',4);
      if(name==='glFrontFace')api(name,CW);else if(name==='glCullFace')api(name,F);else api(name,F,POINT);
      for(const v of triangle)api('glVertex4f',...v.map(f));api('glEnd');expectError(0x502,'inside Begin '+name);
      pixels('inside Begin retains pixels '+name,[inside,outside]);
    }
    setup(CCW,B,1,FILL,LINE);api('glPushAttrib',0x2000);setup(CW,F,0,POINT,FILL);api('glPopAttrib');state(CW,F,1,[POINT,FILL]);
    setup(CCW,B,1,FILL,LINE);assert.equal(api('wglMakeCurrent',0,0),1);assert.equal(api('wglMakeCurrent',dc,context),1);state(CCW,B,1,[FILL,LINE]);
    const second=api('wglCreateContext',dc);assert(second);
    try{assert.equal(api('wglMakeCurrent',dc,second),1);state();setup(CW,FB,1,POINT,LINE);assert.equal(api('wglMakeCurrent',dc,context),1);state(CCW,B,1,[FILL,LINE]);}
    finally{assert.equal(api('wglMakeCurrent',dc,context),1);assert.equal(api('wglDeleteContext',second),1);}
    const vec=v=>input(Buffer.from(new Float32Array(v).buffer));
    const zero=vec([0,0,0,1]),red=vec([1,0,0,1]),green=vec([0,1,0,1]);
    api('glLightModelfv',0xb53,zero);
    for(const pname of [0x1200,0x1201,0x1202])api('glMaterialfv',FB,pname,zero);
    api('glMaterialfv',F,0x1600,red);api('glMaterialfv',B,0x1600,green);
    api('glLightModeli',0xb52,1);api('glEnable',0xb50);
    for(const reverse of [false,true])for(const front of [CCW,CW])for(const v of [triangle,clipped]){
      setup(front,B,0);clear();draw(reverse?v.slice().reverse():v,v===clipped?9:4);
      pixels('two-sided material '+reverse+' '+front+' '+v.length,[rect(14,10,4,4,((!reverse)===(front===CCW))?R:G),outside]);
    }
    for(const mirror of [false,true])for(const front of [CCW,CW]){
      identity();if(mirror)api('glScalef',f(-1),f(1),f(1));setup(front,B,0);clear();draw(triangle);
      pixels('mirrored material '+mirror+' '+front,[rect(14,10,4,4,((!mirror)===(front===CCW))?R:G),outside]);
    }
    identity();
    for(const front of [CCW,CW]){
      setup(front,B,0,POINT,POINT);clear();draw(degenerate);
      pixels('zero-area material '+front,[rect(8,8,1,1,G),rect(16,8,1,1,G),rect(24,8,1,1,G)]);
    }
    api('glDisable',0xb50);
    setup();identity();clear();draw(triangle);pixels('ordinary restored pixels',[inside,outside]);
    assert.equal(e.render_observe_field(0),0,'diagnostics default off');
    for(let i=0;i<42;i++)assert.equal(e.render_observe_field(i),0,'default-off diagnostic field '+i);
    if(failures.length)console.log(JSON.stringify({failures}));
  }
  try {
    gl = invoke(r(iat('LoadLibraryA')), [str('opengl32.dll')]); assert(gl); libraries.push(gl);
    user = invoke(r(iat('LoadLibraryA')), [str('user32.dll')]); assert(user); libraries.push(user);
    hwnd = api('CreateWindowExA', 0, str('STATIC'), str('Cull both faces transition'), 0x10000000,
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
  console.log('PASS face cull clipping polygon contract ' + JSON.stringify({moduleSHA256, calls, observations, resourcesClosed:true}));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
