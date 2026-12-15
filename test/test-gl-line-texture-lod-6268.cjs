'use strict';
// GL1.1 line texture LOD. Public checked PE/ABI/actual Worker scaffold from6252.
// Independent nonuniform RGBA inputs and literal full-frame expectations; no retained-run dependencies.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Worker } = require('node:worker_threads');
const hash = b => crypto.createHash('sha256').update(b).digest('hex');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm');
  const direct = process.env.GL6268_DIRECT === '1', control = process.env.GL6268_CONTROL || '';
  assert(['','mip','nonmip','all-old'].includes(control));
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
      'glLineWidth','glLineStipple','glGetString','glGetError','glViewport','glDrawBuffer','glReadBuffer','glMatrixMode','glLoadIdentity',
      'glPixelStorei','glGenTextures','glBindTexture','glIsTexture','glTexParameteri','glEnable','glColor4f',
      'glTexImage1D','glTexSubImage1D','glDrawPixels','glRasterPos2f','glDisable','glTexEnvi','glTexImage2D','glTexSubImage2D','glGetTexImage','glGetTexLevelParameteriv',
      'glReadPixels','glGetIntegerv','glBegin','glTexCoord2f','glVertex2f','glEnd','glFinish','glFlush',
      'glClearColor','glClear','glDeleteTextures','glTexEnvf','glTexEnvfv','glTexEnviv','glGetTexEnviv','glGetTexEnvfv','glActiveTextureARB','glMultiTexCoord2fARB','glPushAttrib','glPopAttrib','glGenLists','glNewList','glEndList','glCallList','glDeleteLists','glLightModelfv','glMaterialfv','glTexGeni','glTexGenfv','glScalef',...(process.env.GL6268_RETAINED_ONLY?[]:['glBlendFunc','glAlphaFunc','glFogf','glFogfv']),'glVertex4f','glTexCoord4f','glMultiTexCoord4fARB','glTranslatef','glRotatef','glLoadMatrixf','glTexGeniv','glTexGendv','glTexGenf','glTexGend','glGetTexGeniv','glGetTexGenfv','glGetTexGendv','glPushMatrix','glPopMatrix','glNormal3f','glEnableClientState','glDisableClientState','glVertexPointer','glNormalPointer','glTexCoordPointer','glDrawArrays','glClientActiveTextureARB'],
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
  const authoredPE = makeFixture(), pe = process.env.GL6268_LOAD_PE
    ? fs.readFileSync(process.env.GL6268_LOAD_PE) : authoredPE, allocations = [], inputs = [];
  assert.deepEqual(pe,authoredPE,'saved authored PE identity');
  if(process.env.GL6268_PE)fs.writeFileSync(process.env.GL6268_PE,pe);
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
  const codeCache=new Map();
  function inputGuards(){for(const {p,expected:b} of inputs)assert.deepEqual(read(p,b.length),b,'entire input/code guards');}
  // Same checked stdcall fixture pattern as 5744; the scene/oracles below
  // are independently authored and never consult candidate framebuffer bytes.
  function invoke(entry,args) {
    const body=[],word=v=>{const b=Buffer.alloc(4);b.writeUInt32LE(v>>>0);body.push(...b);};
    for(const arg of args.slice().reverse()){body.push(0x68);word(arg);}
    body.push(0xb8);word(entry);body.push(0xff,0xd0,0xc3);
    const key=Buffer.from(body).toString('hex');
    if(!codeCache.has(key))codeCache.set(key,input(Buffer.from(body)));
    const code=codeCache.get(key);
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
    assert.deepEqual(read(code,body.length),Buffer.from(body),'executed caller code');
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
    if(encoder&&['glTexImage1D','glTexImage2D','glTexParameteri','glDeleteTextures','glFinish','wglDeleteContext'].includes(name))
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
  const failures=[];
  async function captureFrame(want,label) {
    if(manager)await new Promise(setImmediate); // Drain real asynchronous ACK bookkeeping between literal frames.
    inputGuards();
    put(output,Buffer.alloc(160,0xa7));
    api('glReadPixels',0,0,8,4,0x1908,0x1401,output+16);error();
    const expected=Buffer.alloc(160,0xa7);expected.set(want,16);
    const actualFull=read(output,160);
    console.log('PIXEL_LITERAL '+JSON.stringify({label,actual:[...actualFull.subarray(16,144)],expected:[...want]}));
    if(control==='all-old'){try{assert.deepEqual(actualFull,expected,label)}catch(e){failures.push(label)}return;}
    assert.deepEqual(actualFull,expected,label+': literal whole-frame RGBA and guards');
    const counts=b=>{const out={};for(let at=0;at<b.length;at+=4){const key=b.subarray(at,at+4).toString('hex');out[key]=(out[key]||0)+1;}return out;};
    const actual=read(output+16,128),pixelCounts=counts(actual);
    assert.deepEqual(pixelCounts,counts(want),'literal pixel counts');
    assert.equal(Object.values(pixelCounts).reduce((a,b)=>a+b,0),32);
    frames.push(actual);observations.push({label,pixelCounts,sha256:hash(actual)});
    if(frames.length%64===0)console.log('LITERAL_PROGRESS '+JSON.stringify({frames:frames.length,label}));
    inputGuards();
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
    hwnd=api('CreateWindowExA',0,str('STATIC'),str('GL6268 authored ordering'),0x10000000,0,0,8,4,0,0,0,0);assert(hwnd);
    dc=api('GetDC',hwnd);assert(dc);context=api('wglCreateContext',dc);assert(context);
    assert.equal(api('wglMakeCurrent',dc,context),1);
    if(!direct) {
      manager=new Manager({module:h.module,memory,sigs,imageBase:e.get_image_base(),
        sourceVersion:'gl6268-'+hash(wasm),reclaimHeap:head=>e.d3d_render_adopt_free_list(head),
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
    const colors=[[224,32,16,255],[32,224,16,255],[16,32,224,255],[208,160,48,255],[160,48,208,255],[48,208,160,255],[112,96,80,255]];
    const definition=Buffer.from(JSON.stringify({colors,width:64,height:8,lines:[[1,1,7,1],[2,0,2,4]]}));
    if(process.env.GL6268_TEXTURE_LOAD)assert.deepEqual(fs.readFileSync(process.env.GL6268_TEXTURE_LOAD),definition);
    if(process.env.GL6268_TEXTURE_SAVE)fs.writeFileSync(process.env.GL6268_TEXTURE_SAVE,definition);
    api('glTexEnvi',0x2300,0x2200,0x1e01);
    function upload(nonuniform=false,w0=64,h0=8,target=0xde1) {
      for(let l=0;l<=Math.log2(Math.max(w0,h0));l++) {
        const w=Math.max(1,w0>>l),h=target===0xde0?1:Math.max(1,h0>>l);
        const data=input(Buffer.from(Array.from({length:w*h},(_,i)=>nonuniform&&l===0?(i%2?[0,255,0,255]:[255,0,0,255]):colors[l]).flat()));
        if(target===0xde0)api('glTexImage1D',target,l,0x1908,w,0,0x1908,0x1401,data);
        else api('glTexImage2D',target,l,0x1908,w,h,0,0x1908,0x1401,data);
      }error();
    }
    function line(x0,y0,x1,y1,s0,t0,s1,t1,width=1,mode=1) {
      api('glLineWidth',f(width));api('glBegin',mode);
      for(const [x,y,s,t] of [[x0,y0,s0,t0],[x1,y1,s1,t1]]){
        api('glTexCoord2f',f(s),f(t));api('glMultiTexCoord2fARB',0x84c1,f(s),f(t));api('glVertex2f',f(x/4-1),f(y/2-1));
      }api('glEnd');
    }
    function frame(axis,color,width=1) {
      const b=Buffer.from(Array.from({length:32},()=>black).flat());
      if(axis==='x')for(let y=0;y<=Math.floor((width-1)/2);y++)for(let x=1;x<7;x++)b.set(color,(y*8+x)*4);
      else for(let y=0;y<3;y++)for(let x=2-Math.floor((width-1)/2);x<=2+Math.ceil((width-1)/2);x++)b.set(color,(y*8+x)*4);
      return b;
    }
    if(control!=='nonmip') {
      upload();api('glTexParameteri',0xde1,0x2801,0x2700);api('glTexParameteri',0xde1,0x2800,0x2600);
      for(const axis of ['x','y'])for(const width of [1,3]){
        clear();if(axis==='x')line(1,1,7,1,0,.5,.75,.5,width);else line(2,0,2,4,0,.5,.5,.5,width);
        await captureFrame(frame(axis,colors[3],width),'mip rho8 '+axis+' width'+width);
      }
    }
    if(control!=='mip') {
      upload(true);api('glTexParameteri',0xde1,0x2801,0x2600);api('glTexParameteri',0xde1,0x2800,0x2601);
      for(const axis of ['x','y'])for(const width of [1,3]) {
        clear();if(axis==='x')line(1,1,7,1,1/256,.5,.75+1/256,.5,width);else line(2,0,2,4,1/256,.5,.5+1/256,.5,width);
        await captureFrame(frame(axis,[255,0,0,255],width),'nonmip MIN nearest rho8 '+axis+' width'+width);
      }
    }
    if(!control && !process.env.GL6268_RETAINED_ONLY){
      function reset(){for(const u of [0,1]){unit(u);api('glDisable',0xde0);api('glDisable',0xde1);api('glMatrixMode',0x1702);api('glLoadIdentity');}unit(0);api('glMatrixMode',0x1700);api('glLineWidth',f(1));}
      // All mip filters, both units, both changing coordinates and dimensions.
      for(const u of [0,1])for(const axis of ['s','t'])for(const min of [0x2700,0x2701,0x2702,0x2703])for(const mag of [0x2600,0x2601]) {
        reset();unit(u);api('glBindTexture',0xde1,texture+100+u);api('glEnable',0xde1);api('glTexEnvi',0x2300,0x2200,0x1e01);
        upload(false,axis==='s'?64:8,axis==='t'?64:8);
        api('glTexParameteri',0xde1,0x2801,min);api('glTexParameteri',0xde1,0x2800,mag);
        clear();line(1,1,7,1,0,0,axis==='s'?.75:0,axis==='t'?.75:0);
        await captureFrame(frame('x',colors[3]),'unit'+u+' changing'+axis+' mip'+min+' mag'+mag);
      }
      // Existing 1D path remains independently exercised, without a new policy.
      for(const u of [0,1])for(const min of [0x2600,0x2601,0x2700,0x2701,0x2702,0x2703]) {
        reset();unit(u);api('glBindTexture',0xde0,texture+200+u);api('glEnable',0xde0);api('glTexEnvi',0x2300,0x2200,0x1e01);
        upload(false,64,1,0xde0);api('glTexParameteri',0xde0,0x2801,min);api('glTexParameteri',0xde0,0x2800,0x2600);
        clear();line(1,1,7,1,0,0,.75,0);await captureFrame(frame('x',colors[min<0x2700?0:3]),'1D existing unit'+u+' filter'+min);
      }
      // Opposite ordinary filters at high rho and zero rho on each unit.
      for(const u of [0,1])for(const min of [0x2600,0x2601])for(const rho of [0,8]) {
        reset();unit(u);api('glBindTexture',0xde1,texture+100+u);api('glEnable',0xde1);api('glTexEnvi',0x2300,0x2200,0x1e01);upload(true);
        const mag=min===0x2600?0x2601:0x2600;api('glTexParameteri',0xde1,0x2801,min);api('glTexParameteri',0xde1,0x2800,mag);
        clear();line(1,1,7,1,1/256,.5,1/256+rho*6/64,.5);
        const linear=(rho?min:mag)===0x2601;
        await captureFrame(frame('x',linear?[191,63,0,255]:[255,0,0,255]),'ordinary unit'+u+' min'+min+' rho'+rho);
      }
      reset();api('glBindTexture',0xde1,texture);api('glEnable',0xde1);api('glTexEnvi',0x2300,0x2200,0x1e01);upload();api('glTexParameteri',0xde1,0x2801,0x2700);api('glTexParameteri',0xde1,0x2800,0x2600);
      for(const mode of [1,3,2]){clear();line(1,1,7,1,0,.5,.75,.5,1,mode);const want=frame('x',colors[3]);if(mode===2)want.set(colors[3],7*4);await captureFrame(want,'line primitive '+mode);}
      clear();line(7,1,1,1,.75,.5,0,.5);const reversed=frame('x',colors[3]);reversed.set(black,4);reversed.set(colors[3],28);await captureFrame(reversed,'reversed endpoints');
      // A real preceding triangle must never supply this segment's derivatives.
      clear();fixedCoords=[.125,.375];draw(1);fixedCoords=null;clear();line(1,1,7,1,0,.5,.75,.5);
      await captureFrame(frame('x',colors[3]),'fresh line planes after constant triangle');
      // Conversely the line directional mode must end before a triangle.
      clear();line(2,0,2,4,0,.5,.5,.5);clear();draw(1);
      const triangleFrame=Buffer.from(Array.from({length:32},()=>black).flat());
      for(const y of [1,2])for(const x of [1,2])triangleFrame.set(colors[5],(y*8+x)*4);
      await captureFrame(triangleFrame,'triangle max columns after vertical line');
      // GL1.1 3.8.2 c=.5: S stays at a nonuniform base-level texel boundary,
      // while T supplies rho. Both axis-aligned cases have unique permitted rho.
      upload(true);api('glTexParameteri',0xde1,0x2800,0x2601);
      for(const [rho,color] of [[1.25,[191,63,0,255]],[1.75,colors[1]]]){
        clear();line(1,1,7,1,1/256,0,1/256,rho*6/8);await captureFrame(frame('x',color),'MIN MAG half-level boundary rho'+rho);
      }upload();api('glTexParameteri',0xde1,0x2800,0x2600);
      // Positive projective Q/W: large constant footprint margin isolates level clamp.
      for(const kind of ['Q','W']) {
        clear();api('glBegin',1);
        for(const [x,scale] of [[1,1],[7,2]]) {
          const q=kind==='Q'?scale:1,w=kind==='W'?scale:1;
          api('glTexCoord4f',f((x-1)*16*q),f(.5*q),f(0),f(q));
          api('glVertex4f',f((x/4-1)*w),f(-.5*w),f(0),f(w));
        }api('glEnd');await captureFrame(frame('x',colors[6]),'positive projective '+kind+' level clamp');
      }
      // Non-clamped positive projective cases differentiate numerator and denominator.
      for(const kind of ['Q','W']) {
        clear();api('glBegin',1);
        for(const [x,k] of [[1,1],[7,2]]){const w=kind==='W'?k:1,q=kind==='Q'?k:1;
          api('glTexCoord4f',f(x===1?0:.75),f(.5*q),f(0),f(q));
          api('glVertex4f',f((x/4-1)*w),f(-.5*w),f(0),f(w));}api('glEnd');
        const want=frame('x',colors[0]),levels=kind==='Q'?[3,2,2,2,1,1]:[2,2,3,3,3,4];
        levels.forEach((l,i)=>want.set(colors[l],(i+1)*4));await captureFrame(want,'quotient '+kind+' nonclamped policy');
      }
      for(const min of [0x2700,0x2701,0x2702,0x2703]){api('glTexParameteri',0xde1,0x2801,min);clear();line(1,1,7,1,0,.5,Math.pow(2,2.3)*6/64,.5);await captureFrame(frame('x',min<0x2702?colors[2]:[73,70,171,255]),'fractional lambda2.3 policy filter'+min);}api('glTexParameteri',0xde1,0x2801,0x2700);
      // Actual texture matrix scaling, queued with the draw before its reset.
      api('glMatrixMode',0x1702);api('glLoadIdentity');api('glScalef',f(8),f(1),f(1));clear();line(1,1,7,1,0,.5,6/64,.5);api('glLoadIdentity');
      await captureFrame(frame('x',colors[3]),'queued texture matrix scale8');api('glMatrixMode',0x1700);
      // A 6-by-3 oblique line has length sqrt45, rho=64*.625/sqrt45.
      // This equation3.12 policy case selects level3 with ample mip margin.
      clear();line(1,0,7,3,0,.5,.625,.5);
      const oblique=Buffer.from(Array.from({length:32},()=>black).flat());
      for(const [x,y] of [[3,0],[4,0],[5,1],[6,1]])oblique.set(colors[3],(y*8+x)*4);
      await captureFrame(oblique,'oblique equation3.12 policy');
      // Line strip and loop with three collinear vertices test each segment setup.
      for(const mode of [3,2]){clear();api('glBegin',mode);for(const x of [1,4,7]){api('glTexCoord2f',f((x-1)/8),f(.5));api('glVertex2f',f(x/4-1),f(-.5));}api('glEnd');const want=frame('x',colors[3]);if(mode===2)want.set(colors[3],28);await captureFrame(want,'three vertices segment mode'+mode);}
      // Incomplete selected2D must bypass its environment even with complete1D.
      api('glBindTexture',0xde0,texture+201);upload(false,64,1,0xde0);api('glEnable',0xde0);
      api('glBindTexture',0xde1,texture+300);api('glTexParameteri',0xde1,0x2801,0x2700);
      const data=input(Buffer.from(Array.from({length:64*8},()=>colors[0]).flat()));api('glTexImage2D',0xde1,0,0x1908,64,8,0,0x1908,0x1401,data);
      clear();line(1,1,7,1,0,.5,.75,.5);await captureFrame(frame('x',[255,255,255,255]),'incomplete2D priority overcomplete1D line');
      api('glDisable',0xde1);api('glDisable',0xde0);clear();line(1,1,7,1,0,.5,.75,.5);await captureFrame(frame('x',[255,255,255,255]),'disabled line units');
      // Both stages with distinct dimensions and the existing 1D/2D priority.
      for(const targets of [[0xde1,0xde1],[0xde0,0xde1],[0xde1,0xde0]]) {
        reset();for(const u of [0,1]){unit(u);const target=targets[u];api('glBindTexture',target,texture+400+u+(target===0xde0?20:0));api('glEnable',target);upload(false,u?16:64,u?1:8,target);api('glTexParameteri',target,0x2801,u?0x2701:0x2700);api('glTexParameteri',target,0x2800,u?0x2601:0x2600);api('glTexEnvi',0x2300,0x2200,u?0x2100:0x1e01);}
        clear();line(1,1,7,1,0,.5,.75,.5);await captureFrame(frame('x',[26,141,3,255]),'mixed units dimensions '+targets.join('/'));
      }
      reset();api('glBindTexture',0xde1,texture);api('glEnable',0xde1);upload();api('glTexParameteri',0xde1,0x2801,0x2700);api('glTexParameteri',0xde1,0x2800,0x2600);api('glTexEnvi',0x2300,0x2200,0x1e01);
      // Actual queued filter capture followed by a different ordinary filter.
      clear();line(1,1,7,1,0,.5,.75,.5);api('glTexParameteri',0xde1,0x2801,0x2600);await captureFrame(frame('x',colors[3]),'queued MIN filter mutation');
      clear();line(1,1,7,1,0,.5,.75,.5);await captureFrame(frame('x',colors[0]),'next line sees new MIN');api('glTexParameteri',0xde1,0x2801,0x2700);
      // Image mutation fences the already queued draw; its successor sees new pixels.
      clear();line(1,1,7,1,0,.5,.75,.5);const replacement=input(Buffer.from(Array.from({length:8},()=>colors[5]).flat()));api('glTexSubImage2D',0xde1,3,0,0,8,1,0x1908,0x1401,replacement);await captureFrame(frame('x',colors[3]),'queued mip image mutation');
      clear();line(1,1,7,1,0,.5,.75,.5);await captureFrame(frame('x',colors[5]),'next line sees mip image');upload();
      list=api('glGenLists',1);assert(list);api('glNewList',list,0x1300);line(1,1,7,1,0,.5,.75,.5);api('glEndList');clear();api('glCallList',list);await captureFrame(frame('x',colors[3]),'display list line execution');
      const vertices=input(Buffer.from(new Float32Array([-.75,-.5,.75,-.5]).buffer)),coords=input(Buffer.from(new Float32Array([0,.5,.75,.5]).buffer));
      api('glEnableClientState',0x8074);api('glEnableClientState',0x8078);api('glVertexPointer',2,0x1406,0,vertices);api('glTexCoordPointer',2,0x1406,0,coords);
      clear();api('glDrawArrays',1,0,2);const replacementCoords=Buffer.from(new Float32Array([0,.5,0,.5]).buffer);put(coords,replacementCoords);inputs.find(i=>i.p+16===coords).expected.set(replacementCoords,16);await captureFrame(frame('x',colors[3]),'client array coordinates captured before mutation');
      clear();api('glDrawArrays',1,0,2);await captureFrame(frame('x',colors[0]),'next client array sees new coordinates');api('glDisableClientState',0x8074);api('glDisableClientState',0x8078);
      api('glPushAttrib',0x40000);api('glTexParameteri',0xde1,0x2801,0x2600);clear();line(1,1,7,1,0,.5,.75,.5);api('glPopAttrib');await captureFrame(frame('x',colors[0]),'attribute captured ordinaryfilter');clear();line(1,1,7,1,0,.5,.75,.5);await captureFrame(frame('x',colors[3]),'attribute restores mipfilter');
      peer=api('wglCreateContext',dc);assert(peer);assert.equal(api('wglMakeCurrent',dc,peer),1);api('glViewport',0,0,8,4);clear();line(1,1,7,1,0,.5,.75,.5);await captureFrame(frame('x',[255,255,255,255]),'second context disabled texture');assert.equal(api('wglMakeCurrent',dc,context),1);clear();line(1,1,7,1,0,.5,.75,.5);await captureFrame(frame('x',colors[3]),'first context mipfilter preserved');
      clear();api('glViewport',0,0,4,4);line(1,1,7,1,0,.5,.75,.5);api('glViewport',0,0,8,4);
      const small=Buffer.from(Array.from({length:32},()=>black).flat());for(const x of [0,1,2])small.set(colors[4],x*4);await captureFrame(small,'viewport width scales window length');
      clear();api('glBegin',1);for(const [x,z,s] of [[1,-2,0],[7,0,.75]]){api('glTexCoord2f',f(s),f(.5));api('glVertex4f',f(x/4-1),f(-.5),f(z),f(1));}api('glEnd');
      const clipped=Buffer.from(Array.from({length:32},()=>black).flat());for(const x of [4,5,6])clipped.set(colors[3],x*4);await captureFrame(clipped,'near clipped line derivative');
      api('glEnable',0xb24);api('glLineStipple',1,0x5555);clear();line(1,1,7,1,0,.5,.75,.5,3);
      const stipple=frame('x',colors[3],3);for(const y of [0,1])for(const x of [2,4,6])stipple.set(black,(y*8+x)*4);await captureFrame(stipple,'stipple keeps wide line coverage');api('glDisable',0xb24);
      // Attribute controls use exact zero/one factors, avoiding rounding policy.
      api('glTexEnvi',0x2300,0x2200,0x2100);api('glColor4f',f(0),f(1),f(0),f(1));
      clear();line(1,1,7,1,0,.5,.75,.5);await captureFrame(frame('x',[0,160,0,255]),'line color modulation');
      api('glEnable',0xbc0);api('glAlphaFunc',0x204,f(0));api('glColor4f',f(1),f(1),f(1),f(0));
      clear();line(1,1,7,1,0,.5,.75,.5);await captureFrame(Buffer.from(Array.from({length:32},()=>black).flat()),'line alpha rejects after mip selection');
      api('glColor4f',f(1),f(1),f(1),f(1));clear();line(1,1,7,1,0,.5,.75,.5);await captureFrame(frame('x',colors[3]),'line alpha accepts mip');api('glDisable',0xbc0);
      api('glEnable',0xbe2);api('glBlendFunc',0x302,0x303);api('glColor4f',f(1),f(1),f(1),f(0));
      clear();line(1,1,7,1,0,.5,.75,.5);await captureFrame(Buffer.from(Array.from({length:32},()=>black).flat()),'line alpha blend preserves destination');api('glDisable',0xbe2);api('glColor4f',f(1),f(1),f(1),f(1));
      clear();api('glClear',0x100);api('glEnable',0xb71);api('glDisable',0xde1);api('glColor4f',f(0),f(0),f(1),f(1));line(1,1,7,1,0,.5,.75,.5);
      api('glEnable',0xde1);api('glColor4f',f(1),f(1),f(1),f(1));line(1,1,7,1,0,.5,.75,.5);await captureFrame(frame('x',[0,0,255,255]),'line depth preserves earlier equal-depth fragment');api('glDisable',0xb71);
      api('glTexEnvi',0x2300,0x2200,0x1e01);api('glFogf',0xb65,f(0x2601));api('glFogf',0xb63,f(0));api('glFogf',0xb64,f(.5));api('glFogfv',0xb66,input(Buffer.from(new Float32Array([0,0,1,1]).buffer)));api('glEnable',0xb60);
      clear();api('glBegin',1);for(const [x,s] of [[1,0],[7,.75]]){api('glTexCoord2f',f(s),f(.5));api('glVertex4f',f(x/4-1),f(-.5),f(-.5),f(1));}api('glEnd');
      await captureFrame(frame('x',[0,0,255,255]),'line fog applies after texture');api('glDisable',0xb60);
      const first=e;assert.equal(api('GetCurrentThreadId'),1);
      for(let tid=2;tid<=16;tid++){
        assert.equal(api('wglMakeCurrent',0,0),1);e=new WebAssembly.Instance(h.module,{host:h.host,gdi:h.gdi}).exports;
        e.init_thread(tid-1,first.get_image_base(),first.get_code_start(),first.get_code_end(),first.get_thunk_base(),first.get_thunk_end(),first.get_num_thunks(),first.get_rsrc_rva());e.set_api_log(0);h.hostCtx.exports=e;
        assert.equal(api('GetCurrentThreadId'),tid);assert.equal(api('wglMakeCurrent',dc,context),1);clear();line(1,1,7,1,0,.5,.75,.5);await captureFrame(frame('x',colors[3]),'actual guest TID '+tid);
      }
      assert.equal(api('wglMakeCurrent',0,0),1);e=first;h.hostCtx.exports=e;assert.equal(api('wglMakeCurrent',dc,context),1);
      reset();
    }
    if(control==='all-old')assert.equal(failures.length,0,'old literal failures '+failures.join(','));
    assert(frames.length>0);
    api('glFinish');
    if(encoder) {
      assert(encoder.stats.glQueued>=1);assert.equal(encoder.stats.fallbacks,0);
      const update=boundaries.find(b=>b.name==='glDeleteTextures'&&b.after.fences>b.before.fences);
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
  if(process.env.GL6268_PIXELS)fs.writeFileSync(process.env.GL6268_PIXELS,Buffer.concat(frames));
  console.log('PASS GL6268 '+JSON.stringify({moduleSHA256:hash(wasm),direct,control,observations}));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
