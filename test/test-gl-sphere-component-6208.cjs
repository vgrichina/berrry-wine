'use strict';
// Core GL1.1 per-component SPHERE_MAP software rendering. Public PE/ABI/Worker scaffold from6180.
// Independently authored equations and literal inputs; checked public PE/ABI/actual Worker scaffold from6168.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Worker } = require('node:worker_threads');
const hash = b => crypto.createHash('sha256').update(b).digest('hex');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm');
  const direct = process.env.GL6208_DIRECT === '1', control = process.env.GL6208_CONTROL || '';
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
      'glClearColor','glClear','glDeleteTextures','glTexEnvf','glTexEnvfv','glTexEnviv','glGetTexEnviv','glGetTexEnvfv','glActiveTextureARB','glMultiTexCoord2fARB','glPushAttrib','glPopAttrib','glGenLists','glNewList','glEndList','glCallList','glDeleteLists','glLightModelfv','glMaterialfv','glTexGeni','glTexGenfv','glScalef',...(process.env.GL6208_RETAINED_ONLY?[]:['glVertex4f','glTexCoord4f','glMultiTexCoord4fARB','glTranslatef','glRotatef','glLoadMatrixf','glTexGeniv','glTexGendv','glTexGenf','glTexGend','glGetTexGeniv','glGetTexGenfv','glGetTexGendv','glPushMatrix','glPopMatrix','glNormal3f','glEnableClientState','glDisableClientState','glVertexPointer','glNormalPointer','glTexCoordPointer','glDrawArrays','glClientActiveTextureARB'])],
    'user32.dll': ['CreateWindowExA','GetDC','ReleaseDC','DestroyWindow'],
    'kernel32.dll': ['VirtualAlloc','VirtualFree']};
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
  const e = h.exports, authoredPE = makeFixture(), pe = process.env.GL6208_LOAD_PE
    ? fs.readFileSync(process.env.GL6208_LOAD_PE) : authoredPE, allocations = [], inputs = [];
  assert.deepEqual(pe,authoredPE,'saved authored PE identity');
  if(process.env.GL6208_PE)fs.writeFileSync(process.env.GL6208_PE,pe);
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
    hwnd=api('CreateWindowExA',0,str('STATIC'),str('GL6208 authored ordering'),0x10000000,0,0,8,4,0,0,0,0);assert(hwnd);
    dc=api('GetDC',hwnd);assert(dc);context=api('wglCreateContext',dc);assert(context);
    assert.equal(api('wglMakeCurrent',dc,context),1);
    if(!direct) {
      manager=new Manager({module:h.module,memory,sigs,imageBase:e.get_image_base(),
        sourceVersion:'gl6208-'+hash(wasm),reclaimHeap:head=>e.d3d_render_adopt_free_list(head),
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
    const ADD=0x104,MOD=0x2100,REPLACE=0x1e01,DECAL=0x2101,BLEND=0xbe2;
    const primary=[64,128,192,128];
    const texels=[0,127,255,0, 191,128,63,255, 192,129,64,127, 255,0,128,64];
    const other=[128,64,32,64, 32,128,64,128, 64,32,128,192, 16,48,96,255];
    const internals=[[0x1906,'A'],[0x1909,'L'],[0x190a,'LA'],[0x8049,'I'],[0x1907,'RGB'],[0x1908,'RGBA'],
      [1,'L'],[2,'LA'],[3,'RGB'],[4,'RGBA'],[0x2a10,'RGB'],
      ...[0x803b,0x803c,0x803d,0x803e].map(i=>[i,'A']),
      ...[0x803f,0x8040,0x8041,0x8042].map(i=>[i,'L']),
      ...[0x8043,0x8044,0x8045,0x8046,0x8047,0x8048].map(i=>[i,'LA']),
      ...[0x804a,0x804b,0x804c,0x804d].map(i=>[i,'I']),
      ...[0x804f,0x8050,0x8051,0x8052,0x8053,0x8054].map(i=>[i,'RGB']),
      ...[0x8055,0x8056,0x8057,0x8058,0x8059,0x805a,0x805b].map(i=>[i,'RGBA'])];
    const mul=(a,b)=>Math.floor((a*b+127)/255),sat=(a,b)=>Math.min(255,a+b);
    // These are GL table equations on independent normalized byte inputs.
    // No renderer helpers, candidate readbacks or packed state generate oracle.
    function combine(source,colors,base,mode=ADD) {
      return source.flatMap((_,i)=>i%4?[]:[source.slice(i,i+4)]).flatMap((t,p)=>{
        const d=colors.length===4?colors:colors.slice(p*4,p*4+4);
        const rgb=base==='A'?[0,0,0]:['L','LA','I'].includes(base)?[t[0],t[0],t[0]]:t.slice(0,3);
        const alpha=base==='I'?t[0]:t[3];
        let out;
        if(mode===ADD)out=base==='A'?d.slice(0,3):rgb.map((v,c)=>sat(d[c],v));
        else if(mode===REPLACE)out=base==='A'?d.slice(0,3):rgb;
        else if(mode===MOD)out=base==='A'?d.slice(0,3):rgb.map((v,c)=>mul(d[c],v));
        else if(mode===BLEND)out=base==='A'?d.slice(0,3):rgb.map((v,c)=>mul(d[c],255-v)); // env black
        else out=base==='RGB'?rgb:rgb.map((v,c)=>Math.floor((v*alpha+d[c]*(255-alpha)+127)/255));
        const a=['RGB','L'].includes(base)?d[3]:mode===ADD&&base==='I'?sat(d[3],alpha):mode===REPLACE?alpha:mode===DECAL?d[3]:mode===BLEND&&base==='I'?mul(d[3],255-alpha):mul(d[3],alpha);
        return [...out,a];
      });
    }
    assert.deepEqual(combine(texels,primary,'RGBA'),[64,255,255,0,255,255,255,128,255,255,255,64,255,128,255,32],'literal RGBA ADD rails');
    assert.deepEqual(combine(texels,primary,'A'),[64,128,192,0,64,128,192,128,64,128,192,64,64,128,192,32],'literal ALPHA rails');
    assert.deepEqual(combine(texels,primary,'I'),[64,128,192,128,255,255,255,255,255,255,255,255,255,255,255,255],'literal intensity alpha');
    const setColor=c=>api('glColor4f',...c.map(v=>f(v/255)));
    const unit=n=>api('glActiveTextureARB',0x84c0+n);
    const env=m=>api('glTexEnvi',0x2300,0x2200,m);
    function envQuery(want) {
      for(const [name,value] of [['glGetTexEnviv',want],['glGetTexEnvfv',f(want)]]) {
        put(query,Buffer.alloc(48,0xa7));api(name,0x2300,0x2200,query+16);error();
        const expected=Buffer.alloc(48,0xa7);expected.writeUInt32LE(value,16);assert.deepEqual(read(query,48),expected,'env mode/query guards');
      }
    }
    function upload(data=texels,internal=0x1908,target=0xde1,level=0,format=0x1908,type=0x1401) {
      api('glPixelStorei',0xcf5,1);
      if(target===0xde1)api('glTexImage2D',target,level,internal,2,2,0,format,type,input(Buffer.from(data)));
      else api('glTexImage1D',target,level,internal,2,0,format,type,input(Buffer.from(data.slice(0,8))));
      error();
    }
    function pair(left,right,label) {clear();draw(1);draw(5);api('glFinish');error();capture(expectedFrame(left,right),label);}
    const version=text(api('glGetString',0x1f02)),extensions=text(api('glGetString',0x1f03));
    assert.match(version,/^1\.1 /);assert.equal(extensions.split(/\s+/).includes('GL_EXT_texture_env_add'),!process.env.GL6208_BASELINE&&!process.env.GL6208_PRE_ADVERTISE);
    assert(!extensions.includes('texture_env_combine'));console.log('CONTRACT '+JSON.stringify({version,extensions}));
    // Independent literal coordinates: identity projection, pixel centers
    // eye x=(-.625,-.375)|(.375,.625), y=(-.25,.25), before any q divide.
    unit(0);env(REPLACE);upload();parameters();setColor([255,255,255,255]);
    const vec=(v,kind='f')=>{const b=Buffer.alloc(v.length*(kind==='d'?8:4));v.forEach((x,i)=>kind==='d'?b.writeDoubleLE(x,i*8):kind==='i'?b.writeInt32LE(x,i*4):b.writeFloatLE(x,i*4));return input(b);};
    const mode=(axis,value=0x2400,name='glTexGeni')=>api(name,0x2000+axis,0x2500,...(name==='glTexGend'?[...new Uint32Array(new Float64Array([value]).buffer)]:[name==='glTexGenf'?f(value):value]));
    const plane=(axis,v,kind='f',pname=0x2502)=>api({f:'glTexGenfv',i:'glTexGeniv',d:'glTexGendv'}[kind],0x2000+axis,pname,vec(v,kind));
    const enable=(...axes)=>{for(let i=0;i<4;i++)api(axes.includes(i)?'glEnable':'glDisable',0xc60+i);};
    function genQuery(axis,pname,v) {
      for(const [name,kind] of [['glGetTexGenfv','f'],['glGetTexGendv','d'],['glGetTexGeniv','i']]) {
        const bytes=kind==='d'?8:4,b=Buffer.alloc(64,0xa7),out=alloc(64);put(out,b);
        api(name,0x2000+axis,pname,out+16);error();
        const nearest=x=>{const lo=Math.floor(x),frac=x-lo;return frac===.5?(lo%2===0?lo:lo+1):Math.round(x);};
        v.forEach((x,i)=>kind==='d'?b.writeDoubleLE(x,16+i*bytes):kind==='i'?b.writeInt32LE(nearest(x),16+i*bytes):b.writeFloatLE(x,16+i*bytes));
        if(!process.env.GL6208_RENDER_ORACLE_ONLY)assert.deepEqual(read(out,64),b,'typed captured plane/mode query and full guards');
      }
    }
    const tex=texels, solid=n=>Array.from({length:4},()=>tex.slice(n*4,n*4+4)).flat();
    const row=[...tex.slice(8,16),...tex.slice(8,16)],reverse=[...tex.slice(12,16),...tex.slice(8,12),...tex.slice(12,16),...tex.slice(8,12)];
    const col=[...tex.slice(8,12),...tex.slice(8,12),...tex.slice(0,4),...tex.slice(0,4)];
    let objectW=1,objectZ=.75,explicit=[.75,.75,.125,1],shape='flat',normal=[0,0,1],explicit1=null;
    // Literal column-major T(.25,-.25,0)*Rz(90)*S(.5,2,.5).
    const trs=[0,.5,0,0, -2,0,0,0, 0,0,.5,0, .25,-.25,0,1];
    function matrix(v,target=0x1700){api('glMatrixMode',target);api('glLoadMatrixf',vec(v));api('glMatrixMode',0x1700);}
    function vertexDraw(x) {
      api('glNormal3f',...normal.map(f));
      api('glBegin',7);
      for(const [px,py] of [[x,1],[x+2,1],[x+2,3],[x,3]]) {
        api('glTexCoord4f',...explicit.map(f));api('glMultiTexCoord4fARB',0x84c1,...(explicit1||explicit).map(f));
        let ox=(px/4-1)*objectW,oy=(py/2-1)*objectW,z=objectZ,w=objectW;
        if(shape==='transformed'){ox=2*((py/2-1)+.25)*w;oy=-((px/4-1)-.25)*.5*w;}
        // MV fourth row (0,0,1,1): eye w=2 with object z=1,w=1.
        if(shape==='eye-w'){ox=(px/4-1)*2;oy=(py/2-1)*2;z=1;w=1;}
        // Perspective matrix with clip w=-z=2, x/y doubled.
        if(shape==='perspective'){ox=(px/4-1)*2;oy=(py/2-1)*2;z=-2;w=1;}
        api('glVertex4f',f(ox),f(oy),f(z),f(w));
      }
      api('glEnd');
    }
    function eyePair(left,right,label) {clear();vertexDraw(1);vertexDraw(5);api('glFinish');error();capture(expectedFrame(left,right),label);}
    const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
    function reset(){
      matrix(identity);matrix(identity,0x1701);
      for(const u of [0,1]){unit(u);enable();for(let i=0;i<4;i++)mode(i);matrix(identity,0x1702);}
      unit(0);objectW=1;objectZ=.75;explicit=[.75,.75,.125,1];shape='flat';normal=[0,0,1];explicit1=null;api('glDisable',0xba1);
    }
    // Independent GL1.1 equations, not renderer helpers. For u=(3/5,0,4/5)
    // and unit n=(0,3/5,4/5): dot=16/25, r=(.6,-.768,-.224),
    // m²=6.208. No zero denominator is used as a pixel oracle.
    const u=[.6,0,.8],n=[0,.6,.8],d=2*(u[1]*n[1]+u[2]*n[2]);
    assert.deepEqual(u.map((v,i)=>Math.round((v-d*n[i])*1000)),[600,-768,-224]);
    assert.equal(Math.round(4*(.6**2+.768**2+.776**2)*1000),6208);
    const pixels=(indices,data=tex)=>indices.flatMap(i=>data.slice(i*4,i*4+4));
    const L=pixels([0,0,2,2]),R=pixels([1,1,3,3]);
    const sphere=(s=true,t=true)=>{enable(...[...(s?[0]:[]),...(t?[1]:[])]);mode(0,0x2402);mode(1,0x2402);};
    reset();sphere(true,false);
    eyePair(solid(2),solid(3),'S-only sphere keeps explicit T');
    if(!process.env.GL6208_FIRST_ONLY) {
    sphere(false,true);eyePair(pixels([1,1,3,3]),pixels([1,1,3,3]),'T-only sphere keeps explicit S');
    sphere();eyePair(L,R,'paired sphere preserved literal');
    sphere(false,false);eyePair(solid(3),solid(3),'disabled sphere keeps both explicit');
    sphere();mode(1,0x2401);plane(1,[0,0,0,.25],'f',0x2501);
    eyePair(solid(0),solid(1),'sphere S object-linear T');
    mode(1,0x2400);plane(1,[0,0,0,.75]);eyePair(solid(2),solid(3),'sphere S eye-linear T');
    mode(0,0x2401);plane(0,[0,0,0,.25],'f',0x2501);mode(1,0x2402);
    eyePair(L,L,'object-linear S sphere T');
    mode(0,0x2400);plane(0,[0,0,0,.75]);eyePair(R,R,'eye-linear S sphere T');
    reset();sphere();normal=[.6,0,.8];eyePair(L,L,'unit tilted XZ normal reflection');
    normal=[0,.6,.8];eyePair(solid(0),solid(1),'unit tilted YZ normal reflection');
    normal=[0,0,1];objectZ=-.75;eyePair(L,R,'negative eye Z nonzero reflection denominator');
    reset();sphere();api('glEnable',0xba1);normal=[0,0,2];eyePair(L,R,'NORMALIZE nonunit input');
    // M=T(.25,-.25,0)*Rz(90)*S(.5,2,.5). M^-T*(.3,1.6,0)
    // =(-.8,.6,0), a unit eye normal. Geometry uses the literal inverse M.
    normal=[.3,1.6,0];matrix(trs);shape='transformed';
    // r.x=.28*u.x+.96*u.y, r.y=.96*u.x-.28*u.y, eye z=.375.
    // Center interpolation gives bottom/top: left (0,0)/(1,1),
    // right (2,2)/(3,3), independently tabulated before execution.
    eyePair(pixels([0,0,1,1]),pixels([2,2,3,3]),'nonuniform rotated MV inverse transpose normal');
    reset();sphere(true,false);explicit=[.75,.25,.125,1];
    // Noncommuting texture map swaps S/T and sets Q=2; generated S is
    // in (0,1), so both sampled axes are below .5 after Q division.
    matrix([0,1,0,0,1,0,0,0,0,0,1,0,0,0,0,2],0x1702);
    eyePair(solid(0),solid(0),'single sphere before texture matrix projective Q');
    // R/Q generation coexists with sphere and explicit T. R=.75,Q=2;
    // texture S=R, T=.25 gives (.375,.125).
    reset();sphere(true,false);enable(0,2,3);mode(2,0x2401);mode(3,0x2400);
    plane(2,[0,0,1,0],'f',0x2501);plane(3,[0,0,0,2]);explicit=[.75,.25,.125,1];
    matrix([1,0,0,0,0,1,0,0,1,0,1,0,0,0,0,1],0x1702);
    // S=generated S+.75 divided by2: left<.5, right>.5.
    eyePair(solid(0),solid(1),'mixed sphere object R eye Q texture matrix');
    reset();sphere(true,false);api('glPushAttrib',0x40000);sphere(false,true);api('glPopAttrib');
    eyePair(solid(2),solid(3),'texture attrib restores per-axis sphere');
    list=api('glGenLists',1);assert(list);api('glNewList',list,0x1300);sphere(false,true);api('glEndList');
    eyePair(solid(2),solid(3),'COMPILE leaves sphere selection unchanged');
    api('glCallList',list);eyePair(R,R,'list playback applies T-only sphere');
    api('glNewList',list,0x1301);sphere(true,false);api('glEndList');eyePair(solid(2),solid(3),'COMPILE_AND_EXECUTE per-component sphere');
    for(const axis of [2,3]){mode(axis,0x2402);assert.equal(api('glGetError'),0x500);}
    api('glBegin',7);mode(0,0x2400);api('glEnd');assert.equal(api('glGetError'),0x502);
    eyePair(solid(2),solid(3),'invalid sphere changes remain atomic');
    clear();vertexDraw(1);sphere(false,true);vertexDraw(5);sphere(false,false);api('glFinish');
    capture(expectedFrame(solid(2),R),'queued independent sphere enable mode snapshots');
    clear();sphere();vertexDraw(1);normal=[0,.6,.8];vertexDraw(5);api('glFinish');
    capture(expectedFrame(L,solid(1)),'queued normal value capture');normal=[0,0,1];
    unit(1);api('glBindTexture',0xde1,texture+1);parameters();upload(other);api('glEnable',0xde1);env(REPLACE);sphere(true,false);
    unit(0);sphere(false,true);explicit1=[.25,.25,0,1];
    const otherSolid=i=>pixels([i,i,i,i],other);
    eyePair(otherSolid(0),otherSolid(1),'unit1 S sphere distinct unit0 T and explicit');
    enable();normal=[.6,0,.8];eyePair(otherSolid(0),otherSolid(0),'unit1 alone needs inverse normal setup');
    normal=[.3,1.6,0];matrix(trs);shape='transformed';api('glEnable',0xba1);
    eyePair(pixels([0,0,1,1],other),pixels([0,0,1,1],other),'unit1 alone nonuniform rotated normal');
    matrix(identity);shape='flat';normal=[0,0,1];api('glDisable',0xba1);sphere(false,true);
    unit(1);sphere(false,true);unit(0);eyePair(pixels([0,0,2,2],other),pixels([0,0,2,2],other),'unit1 T-only independent explicit S');
    unit(1);sphere();unit(0);eyePair(pixels([0,0,2,2],other),pixels([1,1,3,3],other),'unit1 paired sphere');
    unit(1);sphere(true,false);mode(1,0x2401);enable(0,1);plane(1,[0,0,0,.75],'f',0x2501);unit(0);
    eyePair(otherSolid(2),otherSolid(3),'unit1 sphere mixed object');
    unit(1);mode(1,0x2400);plane(1,[0,0,0,.25]);unit(0);eyePair(otherSolid(0),otherSolid(1),'unit1 sphere mixed eye');
    unit(1);matrix([0,1,0,0,1,0,0,0,0,0,1,0,0,0,0,2],0x1702);unit(0);
    eyePair(otherSolid(0),otherSolid(0),'unit1 sphere projective texture matrix');
    unit(1);matrix(identity,0x1702);env(MOD);sphere();unit(0);sphere();
    eyePair(combine(pixels([0,0,2,2],other),L,'RGBA',MOD),combine(pixels([1,1,3,3],other),R,'RGBA',MOD),'both units contribute independent sphere stages');
    unit(1);api('glDisable',0xde1);unit(0);sphere(true,false);eyePair(solid(2),solid(3),'disabled unit1 preserves unit0 sphere');
    peer=api('wglCreateContext',dc);assert(peer);api('wglMakeCurrent',dc,peer);
    api('glViewport',0,0,8,4);api('glBindTexture',0xde1,texture);parameters();upload(other);api('glEnable',0xde1);env(REPLACE);sphere(false,true);
    eyePair(pixels([1,1,3,3],other),pixels([1,1,3,3],other),'peer context T sphere');
    api('wglMakeCurrent',dc,context);eyePair(solid(2),solid(3),'original context S sphere isolation');
    // Actual client arrays own values at DrawArrays, not delayed mutable pointers.
    const vertices=vec([-.75,-.5,.75, -.25,-.5,.75, -.25,.5,.75, -.75,.5,.75]);
    const normals=vec([0,0,1, 0,0,1, 0,0,1, 0,0,1]);
    const coords=vec([.75,.75,.75,.75,.75,.75,.75,.75]);
    api('glVertexPointer',3,0x1406,0,vertices);api('glNormalPointer',0x1406,0,normals);api('glTexCoordPointer',2,0x1406,0,coords);
    for(const cap of [0x8074,0x8075,0x8078])api('glEnableClientState',cap);
    clear();api('glDrawArrays',7,0,4);
    const ownedNormal=inputs.find(v=>normals===v.p+16);for(let i=0;i<4;i++){ownedNormal.expected.writeFloatLE(.6,20+i*12);ownedNormal.expected.writeFloatLE(.8,24+i*12);}put(ownedNormal.p,ownedNormal.expected);
    for(const cap of [0x8074,0x8075,0x8078])api('glDisableClientState',cap);
    vertexDraw(5);api('glFinish');capture(expectedFrame(solid(2),solid(3)),'client normal and texcoord arrays captured before mutation');
    clear();vertexDraw(1);const name=Buffer.alloc(4);name.writeUInt32LE(texture);api('glDeleteTextures',1,input(name));api('glBindTexture',0xde1,texture);parameters();upload(other);vertexDraw(5);api('glFinish');
    capture(expectedFrame(solid(2),otherSolid(3)),'sphere retained frame and texture name reuse');
    reset();sphere(true,false);explicit=[.75,.75,0,1];
    for(const [internal,base] of internals.slice(0,6))for(const m of [ADD,MOD,REPLACE]) {
      upload(texels,internal);env(m);setColor(primary);eyePair(combine(solid(2),primary,base,m),combine(solid(3),primary,base,m),'single sphere '+base+' env '+m);
    }
    upload(texels);env(ADD);api('glLightModelfv',0xb53,vec([0,0,0,1]));api('glMaterialfv',0x408,0x1200,vec([0,0,0,1]));
    api('glMaterialfv',0x408,0x1201,vec([0,0,0,128/255]));api('glMaterialfv',0x408,0x1600,vec(primary.map(v=>v/255)));
    setColor([255,255,255,255]);api('glEnable',0xb50);
    eyePair(combine(solid(2),primary,'RGBA'),combine(solid(3),primary,'RGBA'),'lighting emission with independent sphere S');api('glDisable',0xb50);
    upload(texels);env(REPLACE);setColor([255,255,255,255]);
    const bgra=texels.flatMap((v,i)=>i%4===0?[texels[i+2]]:i%4===2?[texels[i-2]]:[v]);upload(bgra,4,0xde1,0,0x80e1);eyePair(solid(2),solid(3),'single sphere BGRA');
    const packed=texels.flatMap((_,i)=>i%4?[]:[texels[i+3],texels[i+2],texels[i+1],texels[i]]);upload(packed,4,0xde1,0,0x1908,0x8035);eyePair(solid(2),solid(3),'single sphere packed');
    // A flat texture gives a literal LINEAR result independent of rounding;
    // asymmetric nearest examples above carry the coordinate oracle.
    upload(Array.from({length:4},()=>[64,80,96,112]).flat());for(const p of [0x2800,0x2801])api('glTexParameteri',0xde1,p,0x2601);
    const flat=Array.from({length:4},()=>[64,80,96,112]).flat();eyePair(flat,flat,'single sphere LINEAR');parameters();
    api('glDisable',0xde1);api('glEnable',0xde0);api('glBindTexture',0xde0,0);for(const p of [0x2800,0x2801])api('glTexParameteri',0xde0,p,0x2600);upload(texels,4,0xde0);
    eyePair(solid(0),solid(1),'single sphere 1D');api('glDisable',0xde0);api('glEnable',0xde1);upload(texels);
    // Two independent varying generated coordinates force mip1. The existing
    // area LOD approximation cannot minify a rank-one map (constant T); that
    // separate retained gap is documented, not repaired by sphere selection.
    // GL1.1 p97 requires the SAME internal-format constant as level0's RGBA.
    api('glTexImage2D',0xde1,1,0x1908,1,1,0,0x1908,0x1401,input(Buffer.from([32,48,64,96])));api('glTexParameteri',0xde1,0x2801,0x2700);
    enable(0,1);mode(1,0x2401);plane(1,[0,16,0,0],'f',0x2501);
    matrix([32,0,0,0,0,32,0,0,0,0,1,0,0,0,0,1],0x1702);
    const mip=Array.from({length:4},()=>[32,48,64,96]).flat();eyePair(mip,mip,'single sphere mip derivatives');parameters();reset();
    }

    if(encoder&&!process.env.GL6208_FIRST_ONLY) {
      assert(encoder.stats.glQueued>=8,'actual software draws queued');assert.equal(encoder.stats.fallbacks,0);
      const update=boundaries.find(b=>b.name===(true?'glDeleteTextures':'glTexSubImage2D')&&b.after.fences>b.before.fences);assert(update,'successful public subimage fences prior draws');
      assert.equal(update.after.completed,update.after.submitted);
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
  if(process.env.GL6208_PIXELS)fs.writeFileSync(process.env.GL6208_PIXELS,Buffer.concat(frames));
  console.log('PASS GL6208 '+JSON.stringify({moduleSHA256:hash(wasm),direct,control,observations}));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
