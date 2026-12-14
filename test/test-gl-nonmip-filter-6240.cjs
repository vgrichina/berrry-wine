'use strict';
// GL1.1 ordinary MIN/MAG selection. Public checked PE/ABI/actual Worker scaffold from6228.
// Independent nonuniform RGBA inputs and literal full-frame expectations; no retained-run dependencies.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Worker } = require('node:worker_threads');
const hash = b => crypto.createHash('sha256').update(b).digest('hex');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm');
  const direct = process.env.GL6240_DIRECT === '1', control = process.env.GL6240_CONTROL || '';
  assert(['','alpha','base','unit-order','attrib','list','stale'].includes(control));
  // Pin before requiring the helper/producer or constructing the real Worker.
  const files = [__filename, 'test/render-helper.js', 'test/helpers/gl-owned-host.js',
    'src/09a8b-handlers-opengl.wat','src/09a8t-gl-texture.wat','src/09a8g-gl-raster.wat','src/01-header.wat', 'lib/process-boot.js', 'lib/host-imports.js',
    'lib/dll-loader.js', 'lib/render-worker.js', 'lib/d3d-command-stream.js',
    'lib/d3d-render-worker.js', 'lib/gpu-stream-render-worker.js',
    'lib/host-import-sigs.generated.json', 'lib/gl-command-stream.js', 'src/api_table.json'];
  console.log('IDENTITY ' + JSON.stringify({moduleSHA256:hash(wasm), direct, control,
    files:files.map(file => ({file,sha256:hash(fs.readFileSync(file))}))}));
  const { bootRenderHarness } = require('./render-helper');
  const { ownedGlCall } = require('./helpers/gl-owned-host');
  // Independently authored PE32 with real public GL imports, no private probe.
  const groups = {
    'opengl32.dll': ['wglCreateContext','wglMakeCurrent','wglGetCurrentContext','wglDeleteContext',
      'glGetString','glGetError','glViewport','glDrawBuffer','glReadBuffer','glMatrixMode','glLoadIdentity',
      'glPixelStorei','glGenTextures','glBindTexture','glIsTexture','glTexParameteri','glEnable','glColor4f',
      'glTexImage1D','glTexSubImage1D','glDrawPixels','glRasterPos2f','glDisable','glTexEnvi','glTexImage2D','glTexSubImage2D','glGetTexImage','glGetTexLevelParameteriv',
      'glReadPixels','glGetIntegerv','glBegin','glTexCoord2f','glVertex2f','glEnd','glFinish','glFlush',
      'glClearColor','glClear','glDeleteTextures','glTexEnvf','glTexEnvfv','glTexEnviv','glGetTexEnviv','glGetTexEnvfv','glActiveTextureARB','glMultiTexCoord2fARB','glPushAttrib','glPopAttrib','glGenLists','glNewList','glEndList','glCallList','glDeleteLists','glLightModelfv','glMaterialfv','glTexGeni','glTexGenfv','glScalef',...(process.env.GL6240_RETAINED_ONLY?[]:['glVertex4f','glTexCoord4f','glMultiTexCoord4fARB','glTranslatef','glRotatef','glLoadMatrixf','glTexGeniv','glTexGendv','glTexGenf','glTexGend','glGetTexGeniv','glGetTexGenfv','glGetTexGendv','glPushMatrix','glPopMatrix','glNormal3f','glEnableClientState','glDisableClientState','glVertexPointer','glNormalPointer','glTexCoordPointer','glDrawArrays','glClientActiveTextureARB'])],
    'user32.dll': ['CreateWindowExA','GetDC','ReleaseDC','DestroyWindow'],
    'kernel32.dll': ['VirtualAlloc','VirtualFree','GetCurrentThreadId']};
  const addresses = new Map(), BASE = 0x400000;
  function makeFixture() {
    const b=Buffer.alloc(0x6200), nt=0x80, opt=nt+24, sec=opt+224;
    const w=(p,v)=>b.writeUInt32LE(v>>>0,p), raw=r=>r-0x1000+0x200;
    b.writeUInt16LE(0x5a4d);w(0x3c,nt);w(nt,0x4550);b.writeUInt16LE(0x14c,nt+4);
    b.writeUInt16LE(1,nt+6);b.writeUInt16LE(224,nt+20);b.writeUInt16LE(0x102,nt+22);
    b.writeUInt16LE(0x10b,opt);w(opt+16,0x1000);w(opt+28,BASE);w(opt+32,4096);w(opt+36,512);
    w(opt+56,0x7000);w(opt+60,512);b.writeUInt16LE(3,opt+68);w(opt+72,0x100000);w(opt+76,4096);w(opt+92,16);
    w(opt+104,0x1200);w(opt+108,80);b.write('.scene',sec);w(sec+8,0x6000);w(sec+12,0x1000);
    w(sec+16,0x6000);w(sec+20,512);w(sec+36,0xe0000060);b[raw(0x1000)]=0xc3;
    let name=0x3000, group=0;
    for(const [dll,names] of Object.entries(groups)) {
      const desc=raw(0x1200+group*20), lookup=0x1400+group*0x200, table=0x1a00+group*0x200;
      w(desc,lookup);w(desc+12,0x1300+group*32);w(desc+16,table);b.write(dll+'\0',raw(0x1300+group*32));
      names.forEach((n,i)=>{w(raw(lookup+i*4),name);w(raw(table+i*4),name);
        b.write(n+'\0',raw(name+2));addresses.set(n,BASE+table+i*4);name+=(n.length+4)&~1;});group++;
    }
    assert(name<0x6000);return b;
  }
  const { checkLoadPeEntry } = require('../lib/process-boot');
  const { Manager } = require('../lib/render-worker');
  const { Encoder, CTRL } = require('../lib/d3d-command-stream');
  const apis = require('../src/api_table.json');
  const sigs = require('../lib/host-import-sigs.generated.json').sigs;
  let memory, encoder, manager, worker, workerExit, workerEOF, workerId;
  const traffic = [], callsToTransport = [], observations = [], boundaries = [];
  const h = await bootRenderHarness({fonts:'none',width:8,height:4,
    prebuiltModule:new WebAssembly.Module(wasm), extraHostOverrides:{
      gpu_gl_call:ownedGlCall(() => memory, {gps:0,d3d(op,at,bytes) {
        if (!encoder) return 0;
        const before = encoder.snapshotState();
        const result = encoder.call(op,at,bytes);
        callsToTransport.push({op,result,before:{submitted:before.lastSubmitted,
          completed:before.control.find(([i]) => i === CTRL.COMPLETED)[1]},
          after:{submitted:encoder.lastSubmitted,completed:Atomics.load(encoder.control,CTRL.COMPLETED)}});
        return result;
      }})}});
  memory = h.memory;
  assert(memory.buffer instanceof SharedArrayBuffer);
  let e = h.exports;
  const authoredPE = makeFixture(), pe = process.env.GL6240_LOAD_PE
    ? fs.readFileSync(process.env.GL6240_LOAD_PE) : authoredPE, allocations = [], inputs = [];
  assert.deepEqual(pe,authoredPE,'saved authored PE identity');
  if(process.env.GL6240_PE)fs.writeFileSync(process.env.GL6240_PE,pe);
  console.log('AUTHORED_FIXTURE ' + JSON.stringify({bytes:pe.length,sha256:hash(pe)}));
  new Uint8Array(memory.buffer).set(pe,e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const alloc = n => {const p=e.guest_alloc(n)>>>0;assert(p);allocations.push(p);return p;};
  const put = (p,b) => b.forEach((v,i) => e.guest_write8(p+i,v));
  const read = (p,n) => Buffer.from(Array.from({length:n},(_,i) => e.guest_read8(p+i)));
  const r = p => e.guest_read32(p)>>>0;
  function input(b) {
    const p=alloc(b.length+32),expected=Buffer.alloc(b.length+32,0x79);
    expected.set(b,16);put(p,expected);inputs.push({p,expected});return p+16;
  }
  const str = s => input(Buffer.from(s+'\0'));
  const stackArea=alloc(4096),stack=stackArea+2048;
  // Same checked stdcall fixture pattern as 5744; the scene/oracles below
  // are independently authored and never consult candidate framebuffer bytes.
  function invoke(entry,args) {
    const body=[],word=v=>{const b=Buffer.alloc(4);b.writeUInt32LE(v>>>0);body.push(...b);};
    for(const arg of args.slice().reverse()){body.push(0x68);word(arg);}
    body.push(0xb8);word(entry);body.push(0xff,0xd0,0xc3);
    const code=input(Buffer.from(body));
    put(stackArea,Buffer.alloc(4096,0xa5));e.guest_write32(stack,0);
    const expected=read(stackArea,4096),base=stack-args.length*4;
    args.forEach((v,i)=>expected.writeUInt32LE(v>>>0,base-stackArea+i*4));
    expected.writeUInt32LE(code+body.length-1,base-stackArea-4);
    const saved={ebx:0x12345678,esi:0x23456789,edi:0x3456789a,ebp:0x456789ab};
    for(const [reg,v] of Object.entries(saved))e['set_'+reg](v);
    e.set_esp(stack);e.clear_yield();e.set_eip(code);
    for(let i=0;i<64&&e.get_eip();i++) {
      e.run(64);
      if(e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(),5);
        const out=require('../lib/dll-loader').serviceDllUnload({exports:e,memoryBuffer:memory.buffer});
        assert(out&&!out.terminal);
      }
    }
    assert.equal(e.get_eip(),0,'bounded guest return');
    assert.equal(e.get_esp()>>>0,stack+4,'stdcall cleanup');
    assert.deepEqual(read(stackArea,4096),expected,'caller stack/guards');
    for(const [reg,v] of Object.entries(saved))assert.equal(e['get_'+reg]()>>>0,v,reg);
    for(const {p,expected:b} of inputs)assert.deepEqual(read(p,b.length),b,'input/code guards');
    assert.equal(e.guest_span_cursor_bytes(),0);
    return e.get_eax()>>>0;
  }
  let hwnd=0,dc=0,context=0,peer=0,texture=0,list=0;
  const cache=new Map();
  function api(name,...args) {
    const spec=apis.find(a=>a.name===name);assert.equal(args.length,spec.nargs,name);
    if(!cache.has(name)) {
      const p=r(addresses.get(name));assert(p,name);
      assert.equal(r(p+4),spec.id,'PE imported public export identity');cache.set(name,p);
    }
    const before=encoder ? {queued:encoder.stats.glQueued||0,submitted:encoder.lastSubmitted,
      completed:Atomics.load(encoder.control,CTRL.COMPLETED),fences:encoder.stats.fences} : null;
    const value=invoke(cache.get(name),args);
    if(encoder&&['glTexSubImage2D','glDeleteTextures','glFinish','wglDeleteContext'].includes(name))
      boundaries.push({name,before,after:{queued:encoder.stats.glQueued||0,submitted:encoder.lastSubmitted,
        completed:Atomics.load(encoder.control,CTRL.COMPLETED),fences:encoder.stats.fences}});
    return value;
  }
  const f=x=>new Uint32Array(new Float32Array([x]).buffer)[0];
  const output=alloc(160),query=alloc(48),frames=[];
  const error=()=>assert.equal(api('glGetError'),0);
  function integer(pname,want) {
    put(query,Buffer.alloc(48,0xa7));api('glGetIntegerv',pname,query+16);
    const expected=Buffer.alloc(48,0xa7);expected.writeUInt32LE(want,16);
    assert.deepEqual(read(query,48),expected,'public binding and guards');
  }
  const black=[0,0,0,255];
  function expectedFrame(left,right) {
    const b=Buffer.from(Array.from({length:32},()=>black).flat());
    for(let y=0;y<2;y++)for(let x=0;x<2;x++) {
      b.set(left.slice((y*2+x)*4,(y*2+x+1)*4),((y+1)*8+x+1)*4);
      b.set(right.slice((y*2+x)*4,(y*2+x+1)*4),((y+1)*8+x+5)*4);
    }
    return b;
  }
  function capture(want,label) {
    put(output,Buffer.alloc(160,0xa7));
    api('glReadPixels',0,0,8,4,0x1908,0x1401,output+16);error();
    const expected=Buffer.alloc(160,0xa7);expected.set(want,16);
    assert.deepEqual(read(output,160),expected,label+': literal whole-frame RGBA and guards');
    const counts=b=>{const out={};for(let at=0;at<b.length;at+=4){const key=b.subarray(at,at+4).toString('hex');out[key]=(out[key]||0)+1;}return out;};
    const actual=read(output+16,128),pixelCounts=counts(actual);
    assert.deepEqual(pixelCounts,counts(want),'literal pixel counts');
    assert.equal(Object.values(pixelCounts).reduce((a,b)=>a+b,0),32);
    frames.push(actual);observations.push({label,pixelCounts,sha256:hash(actual)});
  }
  let fixedCoords=null;
  function draw(x) {
    api('glBegin',7);
    for(const [px,py,s,t] of [[x,1,0,0],[x+2,1,1,0],[x+2,3,1,1],[x,3,0,1]]) {
      api('glTexCoord2f',f(fixedCoords?.[0]??s),f(fixedCoords?.[1]??t));api('glMultiTexCoord2fARB',0x84c1,f(fixedCoords?.[0]??s),f(fixedCoords?.[1]??t));api('glVertex2f',f(px/4-1),f(py/2-1));
    }
    api('glEnd');
  }
  function text(p){const a=[];for(let i=0;i<512;i++){const c=e.guest_read8(p+i);if(!c)return Buffer.from(a).toString();a.push(c);}throw Error('unterminated GL string');}
  function parameters() {for(const p of [0x2800,0x2801])api('glTexParameteri',0xde1,p,0x2600);}
  function clear(){api('glClearColor',f(0),f(0),f(0),f(1));api('glClear',0x4000);}
  let primaryFailure;
  try {
    hwnd=api('CreateWindowExA',0,str('STATIC'),str('GL6240 authored ordering'),0x10000000,0,0,8,4,0,0,0,0);assert(hwnd);
    dc=api('GetDC',hwnd);assert(dc);context=api('wglCreateContext',dc);assert(context);
    assert.equal(api('wglMakeCurrent',dc,context),1);
    if(!direct) {
      manager=new Manager({module:h.module,memory,sigs,imageBase:e.get_image_base(),
        sourceVersion:'gl6240-'+hash(wasm),reclaimHeap:head=>e.d3d_render_adopt_free_list(head),
        workerFactory() {
          worker=new Worker(path.resolve(__dirname,'../lib/d3d-render-worker.js'),{stdout:true,stderr:true});
          workerId=worker.threadId;
          workerExit=new Promise(resolve=>worker.once('exit',resolve));
          workerEOF=Promise.all([new Promise(resolve=>worker.stdout.once('end',resolve)),
            new Promise(resolve=>worker.stderr.once('end',resolve))]);
          worker.stdout.pipe(process.stdout,{end:false});worker.stderr.pipe(process.stderr,{end:false});
          worker.on('message',m=>traffic.push({direction:'from',t:m.t,endpointId:m.endpointId,
            transportId:m.transportId,event:m.message?.t,heapHead:m.heapHead}));
          const post=worker.postMessage.bind(worker);
          worker.postMessage=(m,...rest)=>{traffic.push({direction:'to',t:m.t,endpointId:m.endpointId,
            transportId:m.transportId,event:m.message?.t,seq:m.message?.seq,commands:m.message?.commands});return post(m,...rest);};
          return worker;
        }});
      await manager.ready;
      const endpoint=manager.createEndpoint({api:'legacy',backend:'software'});await endpoint.ready;
      encoder=new Encoder({memory,module:h.module,sigs,getImageBase:()=>e.get_image_base(),
        explicitFence:true,strictReady:true,workerFactory:()=>endpoint});
      assert.equal(encoder.ready(),true);
      console.log('WORKER_READY '+JSON.stringify({threadId:workerId,entry:'lib/d3d-render-worker.js',
        endpointId:endpoint.id,api:endpoint.options.api,sharedBytes:memory.buffer.byteLength}));
    }
    api('glViewport',0,0,8,4);api('glDrawBuffer',0x405);api('glReadBuffer',0x405);
    for(const mode of [0x1700,0x1701]){api('glMatrixMode',mode);api('glLoadIdentity');}
    api('glPixelStorei',0xcf5,1);api('glPixelStorei',0xd05,1);
    api('glGenTextures',1,query+16);texture=r(query+16);assert(texture);
    api('glBindTexture',0xde1,texture);parameters();api('glEnable',0xde1);
    const unit=n=>api('glActiveTextureARB',0x84c0+n);
    const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
    const matrix=m=>{api('glMatrixMode',0x1702);api('glLoadMatrixf',input(Buffer.from(new Float32Array(m).buffer)));api('glMatrixMode',0x1700);};
    const palettes=[[[17,25,33,241],[80,88,96,176],[9,11,13,-7]],[[31,43,59,223],[94,106,122,158],[7,9,11,-5]]];
    const texel=(u,x,y)=>{const [a,b,d]=palettes[u],v=(x&1)?b:a;return v.map((c,i)=>c+((y&1)?d[i]:0));};
    const textures=[null,null];
    function setup(u,w=16,h=4,border=0,target=0xde1){
      unit(u);api('glDisable',0xde0);api('glDisable',0xde1);
      api('glBindTexture',target,texture+u+(target===0xde0?10:0));api('glEnable',target);matrix(identity);
      api('glTexEnvi',0x2300,0x2200,0x1e01);
      const data=Buffer.from(Array.from({length:(w+2*border)*(h+2*border)},(_,i)=>texel(u,i%(w+2*border)-border,Math.floor(i/(w+2*border))-border)).flat());
      if(target===0xde0)api('glTexImage1D',target,0,4,w,0,0x1908,0x1401,input(Buffer.from(Array.from({length:w},(_,x)=>texel(u,x,0)).flat())));
      else api('glTexImage2D',target,0,4,w+2*border,h+2*border,border,0x1908,0x1401,input(data));
      for(const p of [0x2802,0x2803])api('glTexParameteri',target,p,0x2901);
      textures[u]={w,h,target};filters(u,0x2600,0x2601);error();
    }
    function filters(u,min,mag){unit(u);const target=textures[u].target;api('glTexParameteri',target,0x2801,min);api('glTexParameteri',target,0x2800,mag);}
    const inputDefinition=Buffer.from(JSON.stringify({palettes,format:'RGBA8',widths:[16,4,8],heights:[4,16,2],borders:[0,1]}));
    if(process.env.GL6240_TEXTURE_LOAD)assert.deepEqual(fs.readFileSync(process.env.GL6240_TEXTURE_LOAD),inputDefinition);
    if(process.env.GL6240_TEXTURE_SAVE)fs.writeFileSync(process.env.GL6240_TEXTURE_SAVE,inputDefinition);
    // Coordinates and literal scalar sampling are authored in texel units.
    // No production sampler/helper, candidate image or hash supplies an oracle.
    const affine=(a,b,c=0,d=0,ox=.5,oy=.5)=>(x,y)=>[a*x+b*y+ox,c*x+d*y+oy];
    function sample(u,uv,linear){
      const {w,h}=textures[u],wrap=(n,k)=>((n%k)+k)%k;
      if(!linear)return texel(u,wrap(Math.floor(uv[0]),w),wrap(Math.floor(uv[1]),h));
      const [x,y]=uv.map(v=>v-.5),ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy;
      const cs=[[ix,iy],[ix+1,iy],[ix,iy+1],[ix+1,iy+1]].map(([a,b])=>texel(u,wrap(a,w),wrap(b,h)));
      return cs[0].map((_,c)=>Math.floor((cs[0][c]*(1-fx)+cs[1][c]*fx)*(1-fy)+(cs[2][c]*(1-fx)+cs[3][c]*fx)*fy));
    }
    const literal=(u,coords,linear)=>Buffer.from(Array.from({length:32},(_,i)=>sample(u,coords(i%8+.5,Math.floor(i/8)+.5),linear)).flat());
    function polygon(coords,coords1=coords,options={}){
      api('glBegin',7);
      for(const [x,y] of [[0,0],[8,0],[8,4],[0,4]]){
        const v=coords(x,y),v1=coords1(x,y),q=options.q?.(x,y)??1,q1=options.q1?.(x,y)??q;
        api('glTexCoord4f',f(v[0]/textures[0].w),f(v[1]/textures[0].h),f(0),f(q));
        api('glMultiTexCoord4fARB',0x84c1,f(v1[0]/textures[1].w),f(v1[1]/textures[1].h),f(0),f(q1));
        const w=options.w?.(x,y)??1;api('glVertex4f',f((x/4-1)*w),f((y/2-1)*w),f(0),f(w));
      }api('glEnd');
    }
    function scene(label,u,coords,linear,options={}){
      clear();polygon(u===0?coords:affine(0,0),u===1?coords:affine(0,0),options);
      capture(literal(u,options.expected||coords,linear),label);error();
    }
    setup(0);setup(1,8,2);unit(1);api('glDisable',0xde1);unit(0);
    // Unique permitted rho=1.25, but old area is0 and chose linear MAG.
    if(!process.env.GL6240_UNIT1_ONLY)scene('rankone unit0 literal MIN nearest',0,affine(1.25,0),false);
    unit(0);api('glDisable',0xde1);unit(1);api('glEnable',0xde1);
    scene('unit1 literal MIN nearest disabled unit0',1,affine(1.25,0),false);
    if(!process.env.GL6240_UNIT1_ONLY) {
      const shapes=[['constantT magnification',affine(.25,0),false],['boundary rho1 MAG',affine(1,0),false],
        ['constantT minification',affine(1.25,0),true],['constantS minification',affine(0,0,0,2.25),true],
        ['rotated screen90',affine(0,2.25),true],['parallel gradients bounds2..2.125',affine(2,0,.125,0),true],
        ['highaspect bounds2..2.0625',affine(2,0,0,.0625),true],['signed oblique',affine(-2.25,.25,0,0,.625),true]];
      for(const u of [0,1]){
        unit(1-u);api('glDisable',0xde1);unit(u);api('glEnable',0xde1);
        for(const [min,mag] of [[0x2600,0x2601],[0x2601,0x2600],[0x2600,0x2600],[0x2601,0x2601]]){
          filters(u,min,mag);
          for(const [label,coords,small] of shapes)scene('unit'+u+' '+min+'/'+mag+' '+label,u,coords,(small?min:mag)===0x2601);
        }
        filters(u,0x2600,0x2601);
        scene('unit'+u+' equation3.11 policy edge rho sqrt1.125 allowed.75..1.5',u,affine(.75,0,.75,0),false);
        // Positive constant projectiveQ2 uniquely rho.625 -> MAG; un-divided
        // derivatives incorrectly choose MIN. Binary fractions keep byte margins.
        scene('unit'+u+' positive projective Q2 MAG',u,affine(1.25,0),true,{q:()=>2,expected:(x,y)=>affine(1.25,0)(x,y).map(v=>v/2)});
        scene('unit'+u+' positive varying Q MIN',u,affine(2.25,0),false,{q:x=>1+x/64,expected:(x,y)=>affine(2.25,0)(x,y).map(v=>v/(1+x/64))});
        // W varies but S/w and Q/w interpolate; use the independently solved
        // horizontal projective mapping h(x)=x/(1.125-x/64).
        scene('unit'+u+' perspective W MIN',u,affine(2.25,0),false,{w:x=>1+x/64,expected:(x,y)=>affine(2.25,0)(x/(1.125-x/64),y)});
        matrix([2,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
        scene('unit'+u+' texturematrix MIN',u,affine(.625,0,0,0,.25),false,{expected:affine(1.25,0)});matrix(identity);
      }
      // Dimensions and interior border size change rho, not sampler texel input.
      unit(1);api('glDisable',0xde1);
      for(const [w,h,border] of [[4,16,0],[8,2,1]]){
        setup(0,w,h,border);scene('dimensions '+w+'x'+h+' border'+border+' S',0,affine(1.25,0),false);
        scene('dimensions '+w+'x'+h+' border'+border+' T',0,affine(0,0,0,1.25),false);
        if(border)scene('border interior rho1 MAG',0,affine(1,0),true);
      }
      setup(0);setup(1,8,2);filters(0,0x2601,0x2600);filters(1,0x2600,0x2601);
      unit(1);api('glTexEnvi',0x2300,0x2200,0x104);
      const ca=affine(2.25,0),cb=affine(.25,0);
      clear();polygon(ca,cb);
      const a=literal(0,ca,true),b=literal(1,cb,true);
      capture(Buffer.from(a.map((v,i)=>i%4===3?Math.floor(v*b[i]/255):Math.min(255,v+b[i]))),'both units mixed filters sizes MIN and MAG');
      unit(1);api('glDisable',0xde1);unit(0);filters(0,0x2600,0x2601);
      // Actual queue owns filter, matrix and texture state before mutation.
      clear();polygon(affine(1.25,0));filters(0,0x2601,0x2600);matrix([4,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
      capture(literal(0,affine(1.25,0),false),'queued filtermatrix state capture');matrix(identity);filters(0,0x2600,0x2601);
      clear();polygon(affine(1.25,0));
      api('glTexSubImage2D',0xde1,0,0,0,16,4,0x1908,0x1401,input(Buffer.alloc(256,123)));
      capture(literal(0,affine(1.25,0),false),'queued texturemutation capture');
      clear();polygon(affine(1.25,0));capture(Buffer.alloc(128,123),'new texturemutation visible');setup(0);
      list=api('glGenLists',1);assert(list);api('glNewList',list,0x1300);polygon(affine(1.25,0));api('glEndList');
      clear();api('glCallList',list);capture(literal(0,affine(1.25,0),false),'displaylist nonmip selection');
      // Client array inputs are captured at DrawArrays, before caller mutation.
      const vertices=input(Buffer.from(new Float32Array([-1,-1,1,-1,1,1,-1,1]).buffer));
      const tc=input(Buffer.from(new Float32Array([[0,0],[8,0],[8,4],[0,4]].flatMap(([x,y])=>{const [s,t]=affine(1.25,0)(x,y);return [s/16,t/4];})).buffer));
      api('glEnableClientState',0x8074);api('glEnableClientState',0x8078);api('glVertexPointer',2,0x1406,0,vertices);api('glTexCoordPointer',2,0x1406,0,tc);
      clear();api('glDrawArrays',7,0,4);
      const clientInput=inputs.find(r=>r.p+16===tc);assert(clientInput);
      const clientBefore=Buffer.from(clientInput.expected);clientInput.expected.fill(0,16,clientInput.expected.length-16);put(clientInput.p,clientInput.expected);
      capture(literal(0,affine(1.25,0),false),'queued clientarray captures before caller mutation');
      clientInput.expected=clientBefore;put(clientInput.p,clientBefore);
      api('glDisableClientState',0x8074);api('glDisableClientState',0x8078);
      peer=api('wglCreateContext',dc);assert(peer);assert.equal(api('wglMakeCurrent',dc,peer),1);api('glViewport',0,0,8,4);
      clear();polygon(affine(2.25,0));capture(Buffer.alloc(128,255),'fresh context disabled texture guard');
      assert.equal(api('wglMakeCurrent',dc,context),1);scene('context restores mixed filters',0,affine(1.25,0),false);
      api('glViewport',-8,0,16,4);scene('viewport clipped horizontal stretch rho1.125',0,affine(2.25,0),false,{expected:affine(1.125,0,0,0,9.5)});api('glViewport',0,0,8,4);
      unit(0);api('glDisable',0xde1);clear();polygon(affine(2.25,0));capture(Buffer.alloc(128,255),'disabled defined texture guard');
      api('glEnable',0xde1);api('glBindTexture',0xde1,texture+50);
      api('glTexImage2D',0xde1,0,4,16,4,0,0x1908,0x1401,input(Buffer.from(Array.from({length:64},(_,i)=>texel(0,i%16,Math.floor(i/16))).flat())));
      api('glTexParameteri',0xde1,0x2801,0x2600); // Default MAG remains LINEAR.
      scene('default MAG nonmip guard magnification',0,affine(.25,0),true);
      scene('default MAG nonmip guard minification',0,affine(1.25,0),false);setup(0);
      // Existing 1D independently uses c=0. T does not affect its footprint.
      for(const u of [0,1]){
        unit(1-u);api('glDisable',0xde1);api('glDisable',0xde0);setup(u,16,1,0,0xde0);
        for(const [min,mag] of [[0x2600,0x2601],[0x2601,0x2600]]){filters(u,min,mag);for(const rho of [.25,1,1.25])scene('1D unit'+u+' '+min+'/'+mag+' rho'+rho,u,affine(rho,0), (rho>1?min:mag)===0x2601);}
        unit(u);api('glDisable',0xde0);
      }
      setup(0);unit(1);api('glDisable',0xde1);unit(0);
      assert.equal(api('GetCurrentThreadId'),1);const first=e;
      for(let tid=2;tid<=16;tid++){
        assert.equal(api('wglMakeCurrent',0,0),1);e=new WebAssembly.Instance(h.module,{host:h.host,gdi:h.gdi}).exports;
        e.init_thread(tid-1,first.get_image_base(),first.get_code_start(),first.get_code_end(),first.get_thunk_base(),first.get_thunk_end(),first.get_num_thunks(),first.get_rsrc_rva());e.set_api_log(0);h.hostCtx.exports=e;
        assert.equal(api('GetCurrentThreadId'),tid);assert.equal(api('wglMakeCurrent',dc,context),1);scene('actual guest TID '+tid,0,affine(1.25,0),false);
      }
      assert.equal(api('wglMakeCurrent',0,0),1);e=first;h.hostCtx.exports=e;assert.equal(api('wglMakeCurrent',dc,context),1);
    }
    api('glFinish');
    if(encoder) {
      assert(encoder.stats.glQueued>=1);assert.equal(encoder.stats.fallbacks,0);
      const update=boundaries.find(b=>b.name==='glTexSubImage2D'&&b.after.fences>b.before.fences);if(!process.env.GL6240_UNIT1_ONLY)assert(update);
      if(update)assert.equal(update.after.completed,update.after.submitted);
      assert.equal(Atomics.load(encoder.control,CTRL.COMPLETED),encoder.lastSubmitted);
      assert.equal(Atomics.load(encoder.control,CTRL.COMMANDS),encoder.stats.glQueued);
      console.log('QUEUE '+JSON.stringify({stats:encoder.snapshot(),boundaries,callsToTransport,traffic}));
    }
  } catch(error) {primaryFailure=error;console.error('FIRST_FAILURE',error);throw error;} finally {
    // Public context destruction fences its outstanding software work before
    // deleting texture storage. Manager Stop then retires/adopts the heap,
    // and joins terminate(); actual exit and output EOF are checked separately.
    const errors=[],clean=fn=>{try{fn();}catch(error){errors.push(error);}};
    if(context) {
      clean(()=>assert.equal(api('wglMakeCurrent',dc,context),1));
      if(list)clean(()=>api('glDeleteLists',list,1));
      if(texture)clean(()=>{const b=Buffer.alloc(4);b.writeUInt32LE(texture);api('glDeleteTextures',1,input(b));});
      clean(()=>assert.equal(api('wglMakeCurrent',0,0),1));
      clean(()=>assert.equal(api('wglDeleteContext',context),1));
    }
    if(peer)clean(()=>assert.equal(api('wglDeleteContext',peer),1));
    if(manager) {
      let stop;try{stop=await manager.stop();}catch(error){errors.push(error);}
      const exit=await workerExit;await workerEOF;
      clean(()=>assert(manager._workerTermination&&manager._finished&&manager._retired));
      await manager._workerTermination;
      clean(()=>assert(worker.stdout.readableEnded&&worker.stderr.readableEnded));
      clean(()=>assert.equal(manager.pending.size,0));clean(()=>assert.equal(manager.ports.size,0));
      const sent=traffic.filter(m=>m.direction==='to'&&m.transportId).map(m=>m.transportId);
      const done=traffic.filter(m=>m.direction==='from'&&m.t==='render-done').map(m=>m.transportId);
      clean(()=>assert.deepEqual(done,sent,'each actual accepted message completed in order'));
      console.log('WORKER_JOIN '+JSON.stringify({threadId:workerId,exit,terminatePromiseJoined:true,
        stdoutEOF:worker.stdout.readableEnded,stderrEOF:worker.stderr.readableEnded,stop,
        pending:manager.pending.size,ports:manager.ports.size,traffic,
        packetSlots:encoder.buffers.map(b=>({sequence:b.seq,leased:!!b.lease,
          consumed:b.seq<=Atomics.load(encoder.control,CTRL.COMPLETED)}))}));
      clean(()=>assert.throws(()=>encoder.worker.postMessage({t:'legacy-fence',seq:999}),/closed/));
    }
    if(dc)clean(()=>assert.equal(api('ReleaseDC',hwnd,dc),1));
    if(hwnd)clean(()=>assert.equal(api('DestroyWindow',hwnd),1));

    clean(()=>assert.equal(e.guest_span_cursor_bytes(),0));clean(()=>assert.equal(e.guest_span_overflow_count(),0));
    for(const p of allocations.reverse())clean(()=>e.guest_free(p));
    if(errors.length){const failure=new AggregateError(errors,'public/Worker cleanup');if(primaryFailure)console.error('CLEANUP_FAILURE',failure);else throw failure;}
    assert.equal(allocations.length>0,true);
    console.log('CLEANUP public textures/contexts/DC/window/allocations PASS');
  }
  if(process.env.GL6240_PIXELS)fs.writeFileSync(process.env.GL6240_PIXELS,Buffer.concat(frames));
  console.log('PASS GL6240 '+JSON.stringify({moduleSHA256:hash(wasm),direct,control,observations}));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
