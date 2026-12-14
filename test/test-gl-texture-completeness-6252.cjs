'use strict';
// GL1.1 texture completeness and disabled-unit environment application. Public checked PE/ABI/actual Worker scaffold from6228.
// Independent nonuniform RGBA inputs and literal full-frame expectations; no retained-run dependencies.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Worker } = require('node:worker_threads');
const hash = b => crypto.createHash('sha256').update(b).digest('hex');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm');
  const direct = process.env.GL6252_DIRECT === '1', control = process.env.GL6252_CONTROL || '';
  assert(['','missing-base','missing-middle','missing-last','width','height','format','border',
    'filter-requirement','unit','disabled-env','delete-reuse','queued-state'].includes(control));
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
      'glClearColor','glClear','glDeleteTextures','glTexEnvf','glTexEnvfv','glTexEnviv','glGetTexEnviv','glGetTexEnvfv','glActiveTextureARB','glMultiTexCoord2fARB','glPushAttrib','glPopAttrib','glGenLists','glNewList','glEndList','glCallList','glDeleteLists','glLightModelfv','glMaterialfv','glTexGeni','glTexGenfv','glScalef',...(process.env.GL6252_RETAINED_ONLY?[]:['glVertex4f','glTexCoord4f','glMultiTexCoord4fARB','glTranslatef','glRotatef','glLoadMatrixf','glTexGeniv','glTexGendv','glTexGenf','glTexGend','glGetTexGeniv','glGetTexGenfv','glGetTexGendv','glPushMatrix','glPopMatrix','glNormal3f','glEnableClientState','glDisableClientState','glVertexPointer','glNormalPointer','glTexCoordPointer','glDrawArrays','glClientActiveTextureARB'])],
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
  const authoredPE = makeFixture(), pe = process.env.GL6252_LOAD_PE
    ? fs.readFileSync(process.env.GL6252_LOAD_PE) : authoredPE, allocations = [], inputs = [];
  assert.deepEqual(pe,authoredPE,'saved authored PE identity');
  if(process.env.GL6252_PE)fs.writeFileSync(process.env.GL6252_PE,pe);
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
  async function captureFrame(want,label) {
    if(manager)await new Promise(setImmediate); // Drain real asynchronous ACK bookkeeping between literal frames.
    inputGuards();
    put(output,Buffer.alloc(160,0xa7));
    api('glReadPixels',0,0,8,4,0x1908,0x1401,output+16);error();
    const expected=Buffer.alloc(160,0xa7);expected.set(want,16);
    assert.deepEqual(read(output,160),expected,label+': literal whole-frame RGBA and guards');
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
    hwnd=api('CreateWindowExA',0,str('STATIC'),str('GL6252 authored ordering'),0x10000000,0,0,8,4,0,0,0,0);assert(hwnd);
    dc=api('GetDC',hwnd);assert(dc);context=api('wglCreateContext',dc);assert(context);
    assert.equal(api('wglMakeCurrent',dc,context),1);
    if(!direct) {
      manager=new Manager({module:h.module,memory,sigs,imageBase:e.get_image_base(),
        sourceVersion:'gl6252-'+hash(wasm),reclaimHeap:head=>e.d3d_render_adopt_free_list(head),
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
    const primary=[51,102,153,204],texel=[80,120,160,192];
    const bases=[[0x1906,'A'],[0x1909,'L'],[0x190a,'LA'],[0x8049,'I'],[0x1907,'RGB'],[0x1908,'RGBA']];
    const modes=[0x1e01,0x2100,0x104],mins=[0x2600,0x2601,0x2700,0x2701,0x2702,0x2703];
    const definition=Buffer.from(JSON.stringify({primary,texel,bases,modes,mins,interior:[8,4],last:3}));
    if(process.env.GL6252_TEXTURE_LOAD)assert.deepEqual(fs.readFileSync(process.env.GL6252_TEXTURE_LOAD),definition);
    if(process.env.GL6252_TEXTURE_SAVE)fs.writeFileSync(process.env.GL6252_TEXTURE_SAVE,definition);
    const mul=(a,b)=>Math.floor((a*b+127)/255);
    function combine(incoming,base,mode,t=texel) {
      const rgb=['L','LA','I'].includes(base)?[t[0],t[0],t[0]]:t.slice(0,3);
      const alpha=base==='I'?t[0]:t[3];
      const out=base==='A'?incoming.slice(0,3):mode===0x1e01?rgb:
        mode===0x104?rgb.map((v,i)=>Math.min(255,incoming[i]+v)):rgb.map((v,i)=>mul(incoming[i],v));
      const a=['RGB','L'].includes(base)?incoming[3]:mode===0x1e01?alpha:
        mode===0x104&&base==='I'?Math.min(255,incoming[3]+alpha):mul(incoming[3],alpha);
      return [...out,a];
    }
    assert.deepEqual(combine(primary,'RGBA',0x104),[131,222,255,154]);
    assert.deepEqual(combine(primary,'A',0x1e01),[51,102,153,192]);
    const frame=c=>Buffer.from(Array.from({length:32},()=>c).flat());
    function polygon(){
      api('glColor4f',...primary.map(c=>f(c/255)));api('glBegin',7);
      for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
        // Constant interior coordinates isolate completeness even under MAG.
        api('glTexCoord2f',f(.5),f(.5));api('glMultiTexCoord2fARB',0x84c1,f(.5),f(.5));
        api('glVertex2f',f(x),f(y));
      }api('glEnd');
    }
    async function renderScene(label,color){clear();polygon();await captureFrame(frame(color),label);error();}
    let serial=100;
    const newName=()=>texture+(serial++);
    function reset(){for(const u of [0,1]){unit(u);api('glDisable',0xde0);api('glDisable',0xde1);}}
    function image(target,l,internal=0x1908,w=Math.max(1,8>>l),h=Math.max(1,4>>l),border=0,color=texel){
      const width=w? w+2*border:0,height=h? h+2*border:0;
      const data=input(Buffer.from(Array.from({length:Math.max(1,width*(target===0xde0?1:height))},()=>color).flat()));
      if(target===0xde0)api('glTexImage1D',target,l,internal,width,border,0x1908,0x1401,data);
      else api('glTexImage2D',target,l,internal,width,height,border,0x1908,0x1401,data);
      error();
    }
    function levelValue(target,l,pname,want){
      put(query,Buffer.alloc(48,0xa7));api('glGetTexLevelParameteriv',target,l,pname,query+16);error();
      const expected=Buffer.alloc(48,0xa7);expected.writeUInt32LE(want,16);
      assert.deepEqual(read(query,48),expected,'literal texture metadata and guards');
    }
    function setup(u,target=0xde1,internal=0x1908,min=0x2700,mag=0x2600,border=0,mode=0x1e01){
      unit(u);api('glBindTexture',target,newName());api('glEnable',target);
      api('glTexParameteri',target,0x2801,min);api('glTexParameteri',target,0x2800,mag);
      api('glTexEnvi',0x2300,0x2200,mode);
      for(let l=0;l<=3;l++)image(target,l,internal,Math.max(1,8>>l),Math.max(1,4>>l),border);
      return r(query+16);
    }
    async function runWitness(kind,target=0xde1,u=0){
      reset();setup(u,target);await renderScene(kind+' complete before',texel);
      if(kind==='missing-base')image(target,0,0x1908,0);
      if(kind==='missing-middle')image(target,1,0x1908,0);
      if(kind==='missing-last')image(target,3,0x1908,0);
      if(kind==='width')image(target,1,0x1908,2);
      if(kind==='height')image(target,1,0x1908,4,1);
      if(kind==='format')image(target,1,0x8058); // Same RGBA base, different exact symbolic internalformat.
      if(kind==='border')image(target,1,0x1908,4,2,1);
      await renderScene(kind+' disabled unit'+u+' target'+target,primary);
      const l=kind==='missing-base'?0:kind==='missing-last'?3:1;
      levelValue(target,l,0x1000,kind.startsWith('missing-')?0:kind==='width'?2:kind==='border'?6:4);
      levelValue(target,l,0x1003,kind==='format'?0x8058:0x1908);
      levelValue(target,l,0x1005,kind==='border'?1:0);
      for(let l=0;l<=3;l++)image(target,l);
      await renderScene(kind+' repaired',texel);
    }
    const cases=['missing-base','missing-middle','missing-last','width','height','format','border'];
    for(const kind of cases)if(!control||control===kind)await runWitness(kind);
    if(control==='unit')await runWitness('missing-middle',0xde1,1);
    if(control==='filter-requirement')await runWitness('missing-middle');
    if(control==='disabled-env'){
      reset();setup(0,0xde1,0x1908,0x2700,0x2600,0,0x104);
      image(0xde1,1,0x1908,0);await renderScene('disabled ADD bypass',primary);
    }
    if(control==='delete-reuse'){
      reset();setup(0);await renderScene('before deletion complete',texel);
      api('glGetIntegerv',0x8069,query+16);const name=r(query+16);
      api('glDeleteTextures',1,input(Buffer.from(new Uint32Array([name]).buffer)));
      api('glBindTexture',0xde1,name);await renderScene('delete reuse disabled',primary);
    }
    if(control==='queued-state'){
      reset();setup(0);image(0xde1,1,0x1908,0);api('glTexParameteri',0xde1,0x2801,0x2600);
      clear();polygon();api('glTexParameteri',0xde1,0x2801,0x2700);
      await captureFrame(frame(texel),'queued captured nonmip still complete');
    }
    if(!control){
      for(const target of [0xde0,0xde1])for(const u of [0,1]){
        for(const [internal,base] of bases)for(const mode of modes){
          reset();setup(u,target,internal,0x2700,0x2600,0,mode);
          await renderScene('base/env complete '+[target,u,base,mode],combine(primary,base,mode));
          image(target,2,internal,0);
          await renderScene('base/env disabled bypass '+[target,u,base,mode],primary);
          image(target,2,internal);await renderScene('base/env repaired '+[target,u,base,mode],combine(primary,base,mode));
        }
        for(const min of mins)for(const mag of [0x2600,0x2601]){
          reset();setup(u,target,0x1908,min,mag);await renderScene('filter complete '+[target,u,min,mag],texel);
          image(target,3,0x1908,0);await renderScene('filter last absent '+[target,u,min,mag],min<0x2700?texel:primary);
          image(target,3);await renderScene('filter repaired '+[target,u,min,mag],texel);
          image(target,0,0x1908,0);await renderScene('null base every filter '+[target,u,min,mag],primary);
        }
        for(const kind of cases.filter(k=>target===0xde1||k!=='height'))await runWitness(kind,target,u);
        reset();setup(u,target,0x1908,0x2703,0x2601,1);await renderScene('border1 complete '+[target,u],texel);
        image(target,1,0x1908,4,2,0);await renderScene('border1 mismatch '+[target,u],primary);
        image(target,1,0x1908,4,2,1);await renderScene('border1 repair '+[target,u],texel);
        image(target,4,0x1907,1,1,0);await renderScene('levels above p ignored '+[target,u],texel);
      }
      // Initial default textures are null, with default mip MIN and linear MAG.
      reset();unit(0);api('glBindTexture',0xde1,0);api('glEnable',0xde1);api('glTexEnvi',0x2300,0x2200,0x104);
      await renderScene('empty default ADD bypass',primary);
      reset();setup(0);
      // Upload/query acceptance is independent of completeness. Invalid image
      // requests leave a complete chain intact; valid mismatches stay stored.
      for(const [w,h,b] of [[3,4,0],[8,3,0],[8,4,2]]){
        api('glTexImage2D',0xde1,0,0x1908,w,h,b,0x1908,0x1401,0xffffffff);
        assert.equal(api('glGetError'),0x501);levelValue(0xde1,0,0x1000,8);
        await renderScene('invalid NPOT/border leaves prior complete '+[w,h,b],texel);
      }
      // Changing base size changes p; former higher levels are insignificant.
      image(0xde1,0,0x1908,1,1);await renderScene('redefined1x1 base ignores all upper levels',texel);
      image(0xde1,0,0x1908,16,4);await renderScene('larger base requires new chain',primary);
      for(let l=0;l<=4;l++)image(0xde1,l,0x1908,Math.max(1,16>>l),Math.max(1,4>>l));
      await renderScene('larger redefined base repaired',texel);
      for(const u of [0,1]){
        reset();setup(u,0xde0);setup(u,0xde1);await renderScene('2D higher priority complete '+u,texel);
        image(0xde1,1,0x1908,0);await renderScene('incomplete2D does not fall through to complete1D '+u,primary);
        api('glDisable',0xde1);await renderScene('disable2D reveals complete1D '+u,texel);
        image(0xde0,1,0x1908,0);await renderScene('1D incomplete '+u,primary);
      }
      // Per-unit environment bypass preserves the other stage, including ADD.
      for(const bad of [0,1])for(const mode of modes){
        reset();setup(0,0xde1,0x1908,0x2700,0x2600,0,mode);setup(1,0xde1,0x1908,0x2700,0x2600,0,mode);
        const one=combine(primary,'RGBA',mode);await renderScene('mixed complete '+[bad,mode],combine(one,'RGBA',mode));
        unit(bad);image(0xde1,1,0x1908,0);await renderScene('mixed incomplete bypass only unit'+[bad,mode],one);
        image(0xde1,1);await renderScene('mixed repaired '+[bad,mode],combine(one,'RGBA',mode));
      }
      reset();setup(0);clear();polygon();image(0xde1,1,0x1908,0);
      await captureFrame(frame(texel),'queued complete before image mutation');await renderScene('new incomplete image visible',primary);
      clear();polygon();image(0xde1,1);await captureFrame(frame(primary),'queued incomplete before image repair');await renderScene('repair visible',texel);
      image(0xde1,1,0x1908,0);api('glTexParameteri',0xde1,0x2801,0x2600);
      clear();polygon();api('glTexParameteri',0xde1,0x2801,0x2700);await captureFrame(frame(texel),'queued nonmip before filter mutation');
      clear();polygon();api('glTexParameteri',0xde1,0x2801,0x2600);await captureFrame(frame(primary),'queued mip before filter mutation');
      // Real deletion fences old draw; reused name starts empty/default state.
      const binding=alloc(4);api('glGetIntegerv',0x8069,binding);const deleted=r(binding);
      clear();polygon();api('glDeleteTextures',1,input(Buffer.from(new Uint32Array([deleted]).buffer)));
      api('glBindTexture',0xde1,deleted);await captureFrame(frame(texel),'queued complete before deletion reuse');
      await renderScene('delete reuse empty default',primary);image(0xde1,0);await renderScene('reuse default mip still incomplete',primary);
      api('glTexParameteri',0xde1,0x2801,0x2600);await renderScene('reuse base ordinary complete',texel);
      api('glTexParameteri',0xde1,0x2801,0x2700);for(let l=1;l<=3;l++)image(0xde1,l);
      await renderScene('reuse repaired complete',texel);
      list=api('glGenLists',1);assert(list);api('glNewList',list,0x1300);polygon();api('glEndList');
      image(0xde1,2,0x1908,0);clear();api('glCallList',list);await captureFrame(frame(primary),'list uses execution incomplete state');
      image(0xde1,2);clear();api('glCallList',list);await captureFrame(frame(texel),'list uses repaired complete state');
      const vertices=input(Buffer.from(new Float32Array([-1,-1,1,-1,1,1,-1,1]).buffer));
      api('glEnableClientState',0x8074);api('glVertexPointer',2,0x1406,0,vertices);
      clear();api('glDrawArrays',7,0,4);image(0xde1,3,0x1908,0);await captureFrame(frame(texel),'client array queued complete state');
      clear();api('glDrawArrays',7,0,4);image(0xde1,3);await captureFrame(frame(primary),'client array queued incomplete state');
      api('glDisableClientState',0x8074);
      peer=api('wglCreateContext',dc);assert(peer);assert.equal(api('wglMakeCurrent',dc,peer),1);api('glViewport',0,0,8,4);
      reset();unit(1);api('glEnable',0xde1);api('glTexEnvi',0x2300,0x2200,0x104);await renderScene('second context empty unit1',primary);
      setup(1);await renderScene('second context complete unit1',texel);image(0xde1,1,0x1908,0);await renderScene('second context incomplete unit1',primary);
      assert.equal(api('wglMakeCurrent',dc,context),1);await renderScene('first context remains complete',texel);
      const first=e;
      for(let tid=2;tid<=16;tid++){
        assert.equal(api('wglMakeCurrent',0,0),1);e=new WebAssembly.Instance(h.module,{host:h.host,gdi:h.gdi}).exports;
        e.init_thread(tid-1,first.get_image_base(),first.get_code_start(),first.get_code_end(),first.get_thunk_base(),first.get_thunk_end(),first.get_num_thunks(),first.get_rsrc_rva());e.set_api_log(0);h.hostCtx.exports=e;
        assert.equal(api('GetCurrentThreadId'),tid);assert.equal(api('wglMakeCurrent',dc,context),1);
        await renderScene('actual TID complete '+tid,texel);image(0xde1,1,0x1908,0);await renderScene('actual TID incomplete '+tid,primary);image(0xde1,1);
      }
      assert.equal(api('wglMakeCurrent',0,0),1);e=first;h.hostCtx.exports=e;assert.equal(api('wglMakeCurrent',dc,context),1);
    }

    if(!control)assert.equal(frames.length,605,'all authored literal frames executed');
    else assert(frames.length>0,'selected literal witness executed');
    api('glFinish');
    if(encoder) {
      assert(encoder.stats.glQueued>=1);assert.equal(encoder.stats.fallbacks,0);
      const update=boundaries.find(b=>b.name==='glDeleteTextures'&&b.after.fences>b.before.fences);if(!control)assert(update);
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
  if(process.env.GL6252_PIXELS)fs.writeFileSync(process.env.GL6252_PIXELS,Buffer.concat(frames));
  console.log('PASS GL6252 '+JSON.stringify({moduleSHA256:hash(wasm),direct,control,observations}));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
