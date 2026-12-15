'use strict';
// Core GL1.1 OBJECT_LINEAR software rendering. Public PE/ABI/Worker scaffold from6180.
// Independently authored equations and literal inputs; checked public PE/ABI/actual Worker scaffold from6168.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Worker } = require('node:worker_threads');
const hash = b => crypto.createHash('sha256').update(b).digest('hex');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm');
  const direct = process.env.GL6192_DIRECT === '1', control = process.env.GL6192_CONTROL || '';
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
      'glClearColor','glClear','glDeleteTextures','glTexEnvf','glTexEnvfv','glTexEnviv','glGetTexEnviv','glGetTexEnvfv','glActiveTextureARB','glMultiTexCoord2fARB','glPushAttrib','glPopAttrib','glGenLists','glNewList','glEndList','glCallList','glDeleteLists','glLightModelfv','glMaterialfv','glTexGeni','glTexGenfv','glScalef',...(process.env.GL6192_RETAINED_ONLY?[]:['glVertex4f','glTexCoord4f','glMultiTexCoord4fARB','glTranslatef','glRotatef','glLoadMatrixf','glTexGeniv','glTexGendv','glTexGenf','glTexGend','glGetTexGeniv','glGetTexGenfv','glGetTexGendv'])],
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
  const e = h.exports, authoredPE = makeFixture(), pe = process.env.GL6192_LOAD_PE
    ? fs.readFileSync(process.env.GL6192_LOAD_PE) : authoredPE, allocations = [], inputs = [];
  assert.deepEqual(pe,authoredPE,'saved authored PE identity');
  if(process.env.GL6192_PE)fs.writeFileSync(process.env.GL6192_PE,pe);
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
    hwnd=api('CreateWindowExA',0,str('STATIC'),str('GL6192 authored ordering'),0x10000000,0,0,8,4,0,0,0,0);assert(hwnd);
    dc=api('GetDC',hwnd);assert(dc);context=api('wglCreateContext',dc);assert(context);
    assert.equal(api('wglMakeCurrent',dc,context),1);
    if(!direct) {
      manager=new Manager({module:h.module,memory,sigs,imageBase:e.get_image_base(),
        sourceVersion:'gl6192-'+hash(wasm),reclaimHeap:head=>e.d3d_render_adopt_free_list(head),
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
    assert.match(version,/^1\.1 /);assert.equal(extensions.split(/\s+/).includes('GL_EXT_texture_env_add'),!process.env.GL6192_BASELINE&&!process.env.GL6192_PRE_ADVERTISE);
    assert(!extensions.includes('texture_env_combine'));console.log('CONTRACT '+JSON.stringify({version,extensions}));
    if(!process.env.GL6192_OBJECT_ONLY) {
    setColor(primary);env(MOD);upload();
    if(process.env.GL6192_BASELINE) {
      env(ADD);assert.equal(api('glGetError'),0x500,'old ADD INVALID_ENUM');envQuery(MOD);
      console.log('BASELINE_INVALID_ENUM 1280');pair(combine(texels,primary,'RGBA'),combine(texels,primary,'RGBA'),'same saved PE old ADD literal RED');
      throw Error('baseline unexpectedly rendered ADD');
    }
    // All four public setter forms, with integer and float vector capture.
    if(!process.env.GL6192_LEGACY_ONLY)for(const name of ['glTexEnvi','glTexEnvf','glTexEnviv','glTexEnvfv']) {
      env(MOD);const int=name==='glTexEnvi'||name==='glTexEnviv';let value=int?ADD:f(ADD);
      if(name.endsWith('v')){const b=Buffer.alloc(4);b.writeUInt32LE(value);value=input(b);}
      api(name,0x2300,0x2200,value);error();envQuery(ADD);
    }
    if(!process.env.GL6192_LEGACY_ONLY)for(const [internal,base] of internals) {
      const mark=inputs.length;upload(texels,internal);env(ADD);setColor(primary);
      let expected=combine(texels,primary,base);
      if(control==='alpha')expected=expected.map((v,i)=>i%4===3?0:v);
      if(control==='base')expected=combine(texels,primary,'RGBA');
      pair(expected,expected,'ADD internal '+internal+' '+base);inputs.splice(mark);
    }
    if(!process.env.GL6192_LEGACY_ONLY)for(const color of [[0,0,0,0],[255,255,255,255],[128,128,128,128],[63,126,191,64]])for(const [internal,base] of internals.slice(0,6)) {
      setColor(color);upload(texels,internal);env(ADD);const want=combine(texels,color,base);pair(want,want,'ADD primary rails '+color+' '+base);
    }
    setColor(primary);
    // Old modes retain exact byte behavior; undefined DECAL base pairs omitted.
    for(const mode of [MOD,REPLACE,BLEND,DECAL])for(const base of mode===DECAL?['RGB','RGBA']:['A','L','LA','I','RGB','RGBA']) {
      upload(texels,{A:0x1906,L:0x1909,LA:0x190a,I:0x8049,RGB:3,RGBA:4}[base]);env(mode);const expected=combine(texels,primary,base,mode);
      pair(expected,expected,'legacy '+mode+' '+base);
    }
    if(process.env.GL6192_LEGACY_ONLY)console.log('LEGACY_ONLY complete');
    else {
      env(ADD);upload();
      // Scalar/vector errors preserve prior mode. Begin errors take precedence.
      for(const args of [[0xde1,0x2200,ADD],[0x2300,0x9999,ADD],[0x2300,0x2200,0x8570],[0x2300,0x2200,0xffff]]) {
        api('glTexEnvi',...args);assert.equal(api('glGetError'),0x500);envQuery(ADD);
      }
      api('glBegin',7);env(MOD);api('glEnd');assert.equal(api('glGetError'),0x502);envQuery(ADD);
      api('glTexEnviv',0xde1,0x2200,0xffffffff);assert.equal(api('glGetError'),0x500);envQuery(ADD);
      // Per-unit context state, texture-bit restore, list compile/value capture.
      api('glPushAttrib',0x40000);env(REPLACE);api('glPopAttrib');envQuery(ADD);
      if(control==='attrib')env(REPLACE);
      pair(combine(texels,primary,'RGBA'),combine(texels,primary,'RGBA'),'texture attrib ADD restore');
      list=api('glGenLists',1);assert(list);env(MOD);api('glNewList',list,0x1300);env(ADD);api('glEndList');envQuery(MOD);
      if(control!=='list')api('glCallList',list);envQuery(ADD);pair(combine(texels,primary,'RGBA'),combine(texels,primary,'RGBA'),'list COMPILE execute ADD');
      env(MOD);api('glNewList',list,0x1301);env(ADD);api('glEndList');envQuery(ADD);
      const modeBytes=Buffer.alloc(4);modeBytes.writeFloatLE(ADD);const modePointer=input(modeBytes);
      env(MOD);api('glNewList',list,0x1300);api('glTexEnvfv',0x2300,0x2200,modePointer);api('glEndList');envQuery(MOD);
      // Deliberately change client vector after COMPILE. Stored list owns values.
      const record=inputs.find(x=>x.p+16===modePointer);modeBytes.writeFloatLE(REPLACE);put(modePointer,modeBytes);modeBytes.copy(record.expected,16);
      api('glCallList',list);envQuery(ADD);pair(combine(texels,primary,'RGBA'),combine(texels,primary,'RGBA'),'list vector captures ADD by value');
      // Queue captures ADD before later REPLACE. No held-consumer race assumed.
      clear();draw(1);env(control==='stale'?ADD:REPLACE);draw(5);api('glFinish');
      capture(expectedFrame(combine(texels,primary,'RGBA'),texels),'queued mode snapshot ADD then REPLACE');
      env(ADD);capture(expectedFrame(combine(texels,primary,'RGBA'),texels),'retained previous framebuffer');
      // Subimages fence actual earlier draw before canonical storage mutation.
      clear();draw(1);api('glTexSubImage2D',0xde1,0,1,0,1,2,0x1908,0x1401,input(Buffer.from(other.slice(0,8))));error();
      draw(5);api('glFinish');const changed=[...texels.slice(0,4),...other.slice(0,4),...texels.slice(8,12),...other.slice(4,8)];
      capture(expectedFrame(combine(texels,primary,'RGBA'),combine(changed,primary,'RGBA')),'ADD subimage mutation fence');
      // Independent constants also exercise texgen, LINEAR interpolation,
      // 1D subimages and an actually selected minification mip.
      const filterInput=[16,32,48,64, 48,64,80,96, 80,96,112,128, 112,128,144,160];
      upload(filterInput);for(const p of [0x2800,0x2801])api('glTexParameteri',0xde1,p,0x2601);
      fixedCoords=[.5,.5];const filtered=Array.from({length:4},()=>[128,208,255,56]).flat();
      pair(filtered,filtered,'LINEAR midpoint normalized ADD');fixedCoords=null;parameters();
      // Retained6180 literal constant-plane rendering failure, same imported PE.
      upload(filterInput);
      api('glTexGeni',0x2000,0x2500,0x2401);api('glTexGeni',0x2001,0x2500,0x2401);
      const plane=v=>{const b=Buffer.alloc(16);v.forEach((x,i)=>b.writeFloatLE(x,i*4));return input(b);};
      api('glTexGenfv',0x2000,0x2501,plane([0,0,0,.25]));api('glTexGenfv',0x2001,0x2501,plane([0,0,0,.75]));
      api('glEnable',0xc60);api('glEnable',0xc61);
      const generated=Array.from({length:4},()=>[144,224,255,64]).flat();pair(generated,generated,'object linear texgen ADD');
      api('glDisable',0xc60);api('glDisable',0xc61);
      if(process.env.GL6192_RETAINED_ONLY){console.log('RETAINED_CONSTANT_PASS '+JSON.stringify(observations.at(-1)));return;}
      // Complete 2x2 -> 1x1 chain; large coordinate derivatives select level1.
      upload();api('glTexImage2D',0xde1,1,0x1908,1,1,0,0x1908,0x1401,input(Buffer.from([32,48,64,96])));error();
      api('glTexParameteri',0xde1,0x2801,0x2700);fixedCoords=null;
      // Use texture matrix to increase derivatives while preserving REPEAT.
      api('glMatrixMode',0x1702);api('glLoadIdentity');
      // public Scale is added to the PE imports below.
      api('glScalef',f(8),f(8),f(1));api('glMatrixMode',0x1700);
      const mip=Array.from({length:4},()=>[96,176,255,48]).flat();pair(mip,mip,'minified level1 ADD');
      api('glMatrixMode',0x1702);api('glLoadIdentity');api('glMatrixMode',0x1700);parameters();
      upload();
      // Both unit orders and different envs prove intermediate clamping.
      unit(1);api('glBindTexture',0xde1,texture+1);parameters();api('glEnable',0xde1);upload(other);env(MOD);unit(0);upload();env(ADD);
      let first=combine(texels,primary,'RGBA');let chain=combine(other,first,'RGBA',MOD);
      if(control==='unit-order')chain=combine(texels,combine(other,primary,'RGBA',MOD),'RGBA');
      pair(chain,chain,'unit0 ADD then unit1 MODULATE saturation');
      unit(0);env(MOD);unit(1);env(ADD);unit(0);
      chain=combine(other,combine(texels,primary,'RGBA',MOD),'RGBA');pair(chain,chain,'unit0 MODULATE then unit1 ADD');
      unit(0);api('glDisable',0xde1);unit(1);env(ADD);
      for(const [internal,base] of internals.slice(0,6)) {
        upload(other,internal);const expected=combine(other,primary,base);pair(expected,expected,'unit1-only ADD '+base);
      }
      upload(other);unit(0);api('glEnable',0xde1);
      unit(1);env(ADD);unit(0);env(ADD);unit(1);api('glPushAttrib',0x40000);
      env(REPLACE);unit(0);env(MOD);api('glPopAttrib');integer(0x84e0,0x84c1);envQuery(ADD);unit(0);envQuery(ADD);
      unit(1);api('glDisable',0xde1);envQuery(ADD);unit(0);env(ADD);envQuery(ADD);
      pair(combine(texels,primary,'RGBA'),combine(texels,primary,'RGBA'),'unit1 disabled');
      api('glDisable',0xde1);const primaryTile=Array.from({length:4},()=>primary).flat();pair(primaryTile,primaryTile,'both units disabled ADD passthrough');api('glEnable',0xde1);
      // 1D uses the same base equations; vertically repeats the two texels.
      for(const [internal,base] of internals.slice(0,6)) {
        api('glDisable',0xde1);api('glEnable',0xde0);api('glBindTexture',0xde0,0);
        for(const p of [0x2800,0x2801])api('glTexParameteri',0xde0,p,0x2600);
        upload(texels,internal,0xde0);const one=[...texels.slice(0,8),...texels.slice(0,8)],want=combine(one,primary,base);
        pair(want,want,'1D ADD '+base);api('glTexSubImage1D',0xde0,0,1,1,0x1908,0x1401,input(Buffer.from(other.slice(0,4))));error();const sub=[...texels.slice(0,4),...other.slice(0,4),...texels.slice(0,4),...other.slice(0,4)],subWant=combine(sub,primary,base);pair(subWant,subWant,'1D subimage ADD '+base);api('glDisable',0xde0);api('glEnable',0xde1);
      }
      // Existing LINEAR state at exact texel centers gives unchanged literals.
      upload();for(const p of [0x2800,0x2801])api('glTexParameteri',0xde1,p,0x2601);
      pair(combine(texels,primary,'RGBA'),combine(texels,primary,'RGBA'),'LINEAR exact texel centers');parameters();
      // Distinct mip input and public subimage retain per-level base metadata.
      upload(other,0x190a,0xde1,1);upload();pair(combine(texels,primary,'RGBA'),combine(texels,primary,'RGBA'),'base level after independent mip');
      // BGR and original packed input normalizes before ADD internal selection.
      const bgra=texels.flatMap((v,i)=>i%4===0?[texels[i+2]]:i%4===2?[texels[i-2]]:[v]);
      upload(bgra,4,0xde1,0,0x80e1);pair(combine(texels,primary,'RGBA'),combine(texels,primary,'RGBA'),'BGRA ADD');
      const packed=texels.flatMap((_,i)=>i%4?[]:[texels[i+3],texels[i+2],texels[i+1],texels[i]]);
      upload(packed,4,0xde1,0,0x1908,0x8035);pair(combine(texels,primary,'RGBA'),combine(texels,primary,'RGBA'),'packed ADD');
      // Lighting produces primary from emission, not current white/vertex color.
      const vec=v=>{const b=Buffer.alloc(16);v.forEach((x,i)=>b.writeFloatLE(x,i*4));return input(b);};
      api('glLightModelfv',0xb53,vec([0,0,0,1]));api('glMaterialfv',0x408,0x1200,vec([0,0,0,1]));
      api('glMaterialfv',0x408,0x1201,vec([0,0,0,128/255]));api('glMaterialfv',0x408,0x1600,vec(primary.map(v=>v/255)));
      setColor([255,255,255,255]);api('glEnable',0xb50);
      pair(combine(texels,primary,'RGBA'),combine(texels,primary,'RGBA'),'lighting emission primary ADD');api('glDisable',0xb50);setColor(primary);
      // Deleted/reused name has new contents under ADD, old frame remains.
      clear();draw(1);const name=Buffer.alloc(4);name.writeUInt32LE(texture);api('glDeleteTextures',1,input(name));
      integer(0x8069,0);api('glBindTexture',0xde1,texture);parameters();upload(other);draw(5);api('glFinish');
      capture(expectedFrame(combine(texels,primary,'RGBA'),combine(other,primary,'RGBA')),'delete reuse ADD generation');
      peer=api('wglCreateContext',dc);assert(peer);assert.equal(api('wglMakeCurrent',dc,peer),1);envQuery(MOD);env(REPLACE);envQuery(REPLACE);
      assert.equal(api('wglMakeCurrent',dc,context),1);envQuery(ADD);unit(1);envQuery(ADD);unit(0);
    }
    }
    // Independent OBJECT_LINEAR literals. Matrices and selected texels below
    // are authored from GL1.1 equations, never from implementation coordinates.
    if(!process.env.GL6192_LEGACY_ONLY) {
      if(peer){api('wglDeleteContext',peer);peer=0;}
      unit(0);env(REPLACE);upload();parameters();setColor([255,255,255,255]);
      const vec=(v,kind='f')=>{const b=Buffer.alloc(v.length*(kind==='d'?8:4));v.forEach((x,i)=>kind==='d'?b.writeDoubleLE(x,i*8):kind==='i'?b.writeInt32LE(x,i*4):b.writeFloatLE(x,i*4));return input(b);};
      const mode=(axis,value=0x2401,name='glTexGeni')=>api(name,0x2000+axis,0x2500,...(name==='glTexGend'?[...new Uint32Array(new Float64Array([value]).buffer)]:[name==='glTexGenf'?f(value):value]));
      const plane=(axis,v,kind='f')=>api({f:'glTexGenfv',i:'glTexGeniv',d:'glTexGendv'}[kind],0x2000+axis,0x2501,vec(v,kind));
      const enable=(...axes)=>{for(let i=0;i<4;i++)api(axes.includes(i)?'glEnable':'glDisable',0xc60+i);};
      function genQuery(axis,pname,v) {
        for(const [name,kind] of [['glGetTexGenfv','f'],['glGetTexGendv','d'],['glGetTexGeniv','i']]) {
          const bytes=kind==='d'?8:4,b=Buffer.alloc(64,0xa7),out=alloc(64);put(out,b);
          api(name,0x2000+axis,pname,out+16);error();
          v.forEach((x,i)=>kind==='d'?b.writeDoubleLE(x,16+i*bytes):kind==='i'?b.writeInt32LE(Math.round(x),16+i*bytes):b.writeFloatLE(x,16+i*bytes));
          assert.deepEqual(read(out,64),b,'typed texgen query and full guards');
        }
      }
      const tex=texels, solid=n=>Array.from({length:4},()=>tex.slice(n*4,n*4+4)).flat();
      let objectW=1,objectZ=.75,explicit=[.25,.25,0,1],shape='flat';
      function vertexDraw(x) {
        api('glBegin',7);
        for(const [px,py] of [[x,1],[x+2,1],[x+2,3],[x,3]]) {
          api('glTexCoord4f',...explicit.map(f));api('glMultiTexCoord4fARB',0x84c1,...explicit.map(f));
          let ox=(px/4-1)*objectW,oy=(py/2-1)*objectW;
          // Inverse of T(.25,-.25)*Rz(90)*S(.5,2) below.
          if(shape==='transformed'){const ex=ox/objectW,ey=oy/objectW;ox=2*(ey+.25)*objectW;oy=-(ex-.25)*.5*objectW;}
          api('glVertex4f',f(ox),f(oy),f(objectZ),f(objectW));
        }
        api('glEnd');
      }
      function objectPair(left,right,label) {clear();vertexDraw(1);vertexDraw(5);api('glFinish');error();capture(expectedFrame(left,right),label);}
      const reset=()=>{for(const u of [0,1]){unit(u);enable();for(let i=0;i<4;i++){mode(i);plane(i,[0,0,0,0]);}api('glMatrixMode',0x1702);api('glLoadIdentity');}unit(0);api('glMatrixMode',0x1700);api('glLoadIdentity');objectW=1;objectZ=.75;explicit=[.25,.25,0,1];shape='flat';};
      reset();enable(0,1);plane(0,[0,0,0,.25]);plane(1,[0,0,0,.75]);
      objectPair(solid(2),solid(2),'constant object planes asymmetric texel');
      const retained=expectedFrame(solid(2),solid(2));capture(retained,'retained generated frame');
      for(const name of ['glTexGeni','glTexGenf','glTexGend']){mode(0,0x2401,name);genQuery(0,0x2500,[0x2401]);}
      for(const kind of ['f','d','i']){plane(0,[1,0,0,0],kind);genQuery(0,0x2501,[1,0,0,0]);}
      // Literal object x: left x=-.625,-.375 (repeat -> .375,.625),
      // right x=.375,.625. T=.75. Negative and scaled-bias mirror this rail.
      const rowBottom=[...tex.slice(8,16),...tex.slice(8,16)];
      plane(0,[1,0,0,0]);objectPair(rowBottom,rowBottom,'literal x selector');
      plane(0,[-1,0,0,0]);const rowReverse=[...tex.slice(12,16),...tex.slice(8,12),...tex.slice(12,16),...tex.slice(8,12)];objectPair(rowReverse,rowReverse,'negative x selector');
      plane(0,[2,0,0,.25]);objectPair(rowBottom,rowBottom,'scaled x plus bias');
      plane(0,[0,0,0,.25]);plane(1,[0,1,0,0]);
      const col=[...tex.slice(8,12),...tex.slice(8,12),...tex.slice(0,4),...tex.slice(0,4)];objectPair(col,col,'literal y selector');
      plane(0,[0,0,1,0]);plane(1,[0,0,0,.25]);objectPair(solid(1),solid(1),'literal z selector');
      // w=2, x/y are doubled to keep geometry. .375*w=.75, not .375.
      objectW=2;objectZ=.5;plane(0,[0,0,0,.375]);plane(1,[0,0,0,.125]);objectPair(solid(1),solid(1),'homogeneous object w selector');
      // R generated from z, Q from w; texture matrix routes R to S,
      // explicit T remains .25, Q=2. After matrix S=1.5 and T=.5 -> (.75,.25).
      enable(2,3);plane(2,[0,0,3,0]);plane(3,[0,0,0,1]);explicit=[.25,.25,.125,1];
      api('glMatrixMode',0x1702);api('glLoadMatrixf',vec([0,0,0,0, 0,2,0,0, 1,0,1,0, 0,0,0,1]));
      objectPair(solid(1),solid(1),'generated R Q then texture matrix projective division');
      reset();enable(0);plane(0,[0,0,0,.75]);objectPair(solid(1),solid(1),'disabled T preserves explicit');
      enable(1);plane(1,[0,0,0,.75]);objectPair(solid(2),solid(2),'disabled S preserves explicit');
      // Modelview T*R*S affects geometry only; plane coefficients and generated
      // values stay in object space. z=.75 remains .75 under this transform.
      reset();enable(0,1);plane(0,[0,0,1,0]);plane(1,[0,0,0,.25]);
      api('glTranslatef',f(.25),f(-.25),f(0));api('glRotatef',f(90),f(0),f(0),f(1));api('glScalef',f(.5),f(2),f(.5));shape='transformed';
      genQuery(0,0x2501,[0,0,1,0]);objectPair(solid(1),solid(1),'modelview does not transform object plane or vertex for generation');
      // Object x on inverse geometry = 2*(eyeY+.25), hence lower row .0,
      // upper row1.0 at pixel centers: add .25 to sample first column safely.
      plane(0,[1,0,0,.25]);objectPair(solid(0),solid(0),'object x differs from translated rotated scaled eye x');
      reset();enable(0,1);plane(0,[0,0,0,.25]);plane(1,[0,0,0,.25]);
      // Texture-bit restore owns mode/plane/enables, including both units.
      api('glPushAttrib',0x40000);plane(0,[0,0,0,.75]);mode(1,0x2400);enable(0);
      api('glPopAttrib');genQuery(0,0x2501,[0,0,0,.25]);objectPair(solid(0),solid(0),'texture attrib object plane restore');
      list=api('glGenLists',1);assert(list);const captured=vec([0,0,0,.75]);
      api('glNewList',list,0x1300);api('glTexGenfv',0x2000,0x2501,captured);api('glEndList');
      // Mutate captured client memory while maintaining its full input guard.
      const owned=inputs.find(v=>captured===v.p+16);owned.expected.writeFloatLE(.25,28);put(owned.p,owned.expected);
      genQuery(0,0x2501,[0,0,0,.25]);api('glCallList',list);genQuery(0,0x2501,[0,0,0,.75]);objectPair(solid(1),solid(1),'display list owns object plane values');
      api('glNewList',list,0x1301);plane(0,[0,0,0,.25]);api('glEndList');objectPair(solid(0),solid(0),'compile execute object plane');
      // Errors preserve object plane/mode and do not accept irrelevant pointers.
      for(const args of [[0x2004,0x2501,0xfffffff0],[0x2000,0xffff,0xfffffff0]]){api('glTexGenfv',...args);assert.equal(api('glGetError'),0x500);}
      api('glTexGeni',0x2002,0x2500,0x2402);assert.equal(api('glGetError'),0x500);
      api('glTexGeni',0x2000,0x2501,0);assert.equal(api('glGetError'),0x500);
      api('glBegin',7);api('glTexGenfv',0x2000,0x2501,vec([0,0,0,.75]));api('glEnd');assert.equal(api('glGetError'),0x502);
      genQuery(0,0x2501,[0,0,0,.25]);objectPair(solid(0),solid(0),'invalid texgen atomic rendered state');
      // No Finish between two differently generated draws: real queued
      // descriptors must own earlier plane/mode values, independent of timing.
      clear();vertexDraw(1);plane(0,[0,0,0,.75]);vertexDraw(5);api('glFinish');capture(expectedFrame(solid(0),solid(1)),'queued plane snapshot before later setter');
      // Define the EYE control explicitly now that ordinary EYE_LINEAR renders.
      // This preserves the original whole-frame bytes and every OBJECT oracle.
      api('glTexGenfv',0x2000,0x2502,vec([0,0,0,.25]));
      clear();vertexDraw(1);mode(0,0x2400);vertexDraw(5);api('glFinish');capture(expectedFrame(solid(1),solid(0)),'queued mode snapshot with explicit constant eye plane');
      mode(0);plane(0,[0,0,0,.75]);
      unit(1);api('glBindTexture',0xde1,texture+1);parameters();upload(other);api('glEnable',0xde1);env(REPLACE);enable(0,1);plane(0,[0,0,0,.25]);plane(1,[0,0,0,.75]);unit(0);
      const otherSolid=n=>Array.from({length:4},()=>other.slice(n*4,n*4+4)).flat();
      objectPair(otherSolid(2),otherSolid(2),'unit1 independently generated object planes');
      unit(1);api('glDisable',0xde1);unit(0);objectPair(solid(1),solid(1),'disabled unit preserves unit0 plane');
      peer=api('wglCreateContext',dc);assert(peer);api('wglMakeCurrent',dc,peer);genQuery(0,0x2500,[0x2400]);
      api('glViewport',0,0,8,4);api('glBindTexture',0xde1,texture);parameters();upload(other);api('glEnable',0xde1);env(REPLACE);mode(0);mode(1);enable(0,1);plane(0,[0,0,0,.25]);plane(1,[0,0,0,.75]);
      objectPair(otherSolid(2),otherSolid(2),'peer context object planes');
      api('wglMakeCurrent',dc,context);genQuery(0,0x2501,[0,0,0,.75]);objectPair(solid(1),solid(1),'original context object plane isolation');
      clear();vertexDraw(1);const name=Buffer.alloc(4);name.writeUInt32LE(texture);api('glDeleteTextures',1,input(name));api('glBindTexture',0xde1,texture);parameters();upload(other);vertexDraw(5);api('glFinish');capture(expectedFrame(solid(1),otherSolid(1)),'object plane delete reuse retained old frame');
      reset();enable(0,1);plane(0,[0,0,0,.25]);plane(1,[0,0,0,.75]);
      // Generation feeds existing sampler/base/env contracts. Texture inputs
      // vary at every texel; the oracle independently selects bottom-left.
      for(const [internal,base] of internals.slice(0,6))for(const m of [ADD,MOD,REPLACE]) {
        upload(texels,internal);env(m);setColor(primary);
        const want=combine(solid(2),primary,base,m);objectPair(want,want,'object planes '+base+' env '+m);
      }
      upload(texels);env(REPLACE);setColor([255,255,255,255]);
      for(const p of [0x2800,0x2801])api('glTexParameteri',0xde1,p,0x2601);
      objectPair(solid(2),solid(2),'object planes LINEAR texel centers');
      upload([16,32,48,64,48,64,80,96,80,96,112,128,112,128,144,160]);plane(0,[0,0,0,.5]);plane(1,[0,0,0,.5]);
      const middle=Array.from({length:4},()=>[64,80,96,112]).flat();objectPair(middle,middle,'object plane LINEAR midpoint');plane(0,[0,0,0,.25]);plane(1,[0,0,0,.75]);parameters();
      const bgra=texels.flatMap((v,i)=>i%4===0?[texels[i+2]]:i%4===2?[texels[i-2]]:[v]);
      upload(bgra,4,0xde1,0,0x80e1);objectPair(solid(2),solid(2),'object planes BGRA');
      const bgr=texels.flatMap((_,i)=>i%4?[]:[texels[i+2],texels[i+1],texels[i]]);upload(bgr,4,0xde1,0,0x80e0);
      const bgrTile=Array.from({length:4},()=>[192,129,64,255]).flat();objectPair(bgrTile,bgrTile,'object planes BGR implicit alpha');
      const packed=texels.flatMap((_,i)=>i%4?[]:[texels[i+3],texels[i+2],texels[i+1],texels[i]]);
      upload(packed,4,0xde1,0,0x1908,0x8035);objectPair(solid(2),solid(2),'object planes packed');
      api('glDisable',0xde1);api('glEnable',0xde0);api('glBindTexture',0xde0,0);
      for(const p of [0x2800,0x2801])api('glTexParameteri',0xde0,p,0x2600);
      upload(texels,4,0xde0);objectPair(solid(0),solid(0),'object planes 1D');api('glDisable',0xde0);api('glEnable',0xde1);
      // Object-linear derivatives select the distinct level1 image.
      upload(texels);
      api('glTexImage2D',0xde1,1,0x1908,1,1,0,0x1908,0x1401,input(Buffer.from([32,48,64,96])));
      api('glTexParameteri',0xde1,0x2801,0x2700);plane(0,[16,0,0,0]);plane(1,[0,16,0,0]);
      const mip=Array.from({length:4},()=>[32,48,64,96]).flat();objectPair(mip,mip,'object plane minification level1');parameters();reset();
    }

    if(encoder&&!process.env.GL6192_LEGACY_ONLY) {
      assert(encoder.stats.glQueued>=8,'actual software draws queued');assert.equal(encoder.stats.fallbacks,0);
      const update=boundaries.find(b=>b.name===(process.env.GL6192_OBJECT_ONLY?'glDeleteTextures':'glTexSubImage2D')&&b.after.fences>b.before.fences);assert(update,'successful public subimage fences prior draws');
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
  if(process.env.GL6192_PIXELS)fs.writeFileSync(process.env.GL6192_PIXELS,Buffer.concat(frames));
  console.log('PASS GL6192 '+JSON.stringify({moduleSHA256:hash(wasm),direct,control,observations}));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
