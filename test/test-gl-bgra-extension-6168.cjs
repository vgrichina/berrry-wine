'use strict';
// Checked public PE scaffold adapted from 6160; new EXT_bgra witnesses/oracles.
// Emulator graphics compatibility only. Khronos EXT_bgra SHA bb232ff93274d46d
// cb1b2a2074448c86acb5c75430629d61e9ca2f55ac3514a3; original packed EXT
// component-count Errors interaction, not GL1.2 or REV/565.
// Original GL_EXT_packed_pixels, Khronos rev1.21; independent integer oracles.
// GL 1.1: §2.1 ordering; §3.8 pp92–93 subimages; §3.8.4 names/deletion;
// §3.8.5 table 3.10 RGBA REPLACE/MODULATE; §5.5 completion.
// https://registry.khronos.org/OpenGL/specs/gl/glspec11.pdf
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Worker } = require('node:worker_threads');
const hash = b => crypto.createHash('sha256').update(b).digest('hex');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm');
  const direct = process.env.GL6168_DIRECT === '1', control = process.env.GL6168_CONTROL || '';
  assert(['','color','alpha','stride','swap','subrect','stale','internal-alpha','normalization','component-order'].includes(control));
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
      'glClearColor','glClear','glDeleteTextures'],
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
    let name=0x2000, group=0;
    for(const [dll,names] of Object.entries(groups)) {
      const desc=raw(0x1200+group*20), lookup=0x1400+group*0x100, table=0x1700+group*0x100;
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
  const e = h.exports, authoredPE = makeFixture(), pe = process.env.GL6168_LOAD_PE
    ? fs.readFileSync(process.env.GL6168_LOAD_PE) : authoredPE, allocations = [], inputs = [];
  assert.deepEqual(pe,authoredPE,'saved authored PE identity');
  if(process.env.GL6168_PE)fs.writeFileSync(process.env.GL6168_PE,pe);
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
  let hwnd=0,dc=0,context=0,peer=0,texture=0;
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
  // Scalar controls: full 16-bit UNSIGNED_SHORT components, not packed words.
  // Repeated-byte words make byte/65535 normalization exact after byte rounding.
  const old=[17,68,153,34, 238,85,51,221, 102,187,255,0, 204,119,136,255];
  const changed=[17,68,153,34, 34,204,85,119, 102,187,255,0, 221,51,170,68];
  const generation=[51,170,34,204, 136,17,238,85, 255,102,68,153, 85,221,119,17];
  const oldMod=[9,17,77,17, 119,21,26,111, 51,47,128,0, 102,30,68,128];
  const newMod=[26,43,17,102, 68,4,119,43, 128,26,34,77, 43,55,60,9];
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
  function draw(x) {
    api('glBegin',7);
    for(const [px,py,s,t] of [[x,1,0,0],[x+2,1,1,0],[x+2,3,1,1],[x,3,0,1]]) {
      api('glTexCoord2f',f(s),f(t));api('glVertex2f',f(px/4-1),f(py/2-1));
    }
    api('glEnd');
  }
  function unpack(align=8,row=3,skipRows=1,skipPixels=1,swap=1) {
    for(const [p,v] of [[0xcf5,align],[0xcf2,row],[0xcf3,skipRows],[0xcf4,skipPixels],[0xcf0,swap]])api('glPixelStorei',p,v);
  }
  function scalar(values,width=2) {
    const b=Buffer.alloc(112,0x79); // RGBA ushort: pitch24, start32, two rows.
    for(let y=0;y<2;y++)for(let x=0;x<width;x++)for(let c=0;c<4;c++)
      b.writeUInt16BE(values[(y*width+x)*4+c]*257,32+y*24+x*8+c*2);
    return input(b);
  }
  function image(values,internal=0x1908,level=0) {
    unpack();api('glTexImage2D',0xde1,level,internal,2,2,0,0x1908,0x1403,scalar(values));error();
  }
  function stored(values,label,level=0) {
    put(output,Buffer.alloc(160,0xa7));api('glGetTexImage',0xde1,level,0x1908,0x1401,output+16);error();
    const want=Buffer.alloc(160,0xa7);want.set(values,16);
    assert.deepEqual(read(output,160),want,label+': whole stored RGBA and guards');
  }
  function levelValue(level,pname,want) {
    put(query,Buffer.alloc(48,0xa7));api('glGetTexLevelParameteriv',0xde1,level,pname,query+16);error();
    const b=Buffer.alloc(48,0xa7);b.writeUInt32LE(want,16);assert.deepEqual(read(query,48),b,'level metadata and guards');
  }
  function text(p){const a=[];for(let i=0;i<256;i++){const c=e.guest_read8(p+i);if(!c)return Buffer.from(a).toString();a.push(c);}throw Error('unterminated GL string');}
  const refused=[];
  function packedFeature() {
    // Integer division/remainder oracle, independent of production bit shifts,
    // float conversion and endian handling. Byte framebuffer precision is known.
    const types=[{t:0x8032,n:1,f:0x80e0,bits:[3,3,2],words:[0x32,0xc5,0x78,0xff],literal:[36,146,170,255,219,36,85,255,109,219,0,255,255,255,255,255]},
      {t:0x8033,n:2,f:0x80e1,bits:[4,4,4,4],words:[0x1492,0xe53d,0x6bf0,0xc78f],literal:[17,68,153,34,238,85,51,221,102,187,255,0,204,119,136,255]},
      {t:0x8034,n:2,f:0x80e1,bits:[5,5,5,1],words:[0x08a2,0xf843,0x07c0,0x003f],literal:[8,16,140,0,255,8,8,255,0,255,0,0,0,0,255,255]},
      {t:0x8035,n:4,f:0x80e1,bits:[8,8,8,8],words:[0x11449922,0xee5533dd,0x66bbff00,0xcc7788ff],literal:old},
      {t:0x8036,n:4,f:0x80e1,bits:[10,10,10,2],words:[0x0040200c,0xffc00003,0x003ff000,0x00000fff],literal:[0,0,1,0,255,0,0,255,0,255,0,0,0,0,255,255]}];
    const rb=rgba=>rgba.flatMap((v,i)=>i%4===0?[rgba[i+2]]:i%4===2?[rgba[i-2]]:[v]);
    for(const d of types)d.literal=rb(d.literal);
    const decode=(word,bits)=>{let divisor=2**bits.reduce((a,b)=>a+b,0);const rgba=[];for(const width of bits){divisor/=2**width;rgba.push(Math.floor((Math.floor(word/divisor)%(2**width))*255/(2**width-1)+.5));}if(rgba.length===3)rgba.push(255);return rb(rgba);};
    const pack=(rgba,bits)=>{let word=0;bits.forEach((width,c)=>word=word*2**width+Math.floor(rgba[[2,1,0,3][c]]*(2**width-1)/255+.5));return word;};
    const packState=(align=1,row=0,skipRows=0,skipPixels=0,swap=0)=>{for(const [p,v] of [[0xd05,align],[0xd02,row],[0xd03,skipRows],[0xd04,skipPixels],[0xd00,swap]])api('glPixelStorei',p,v);};
    const encode=(words,n,swap,pitch=0,start=0,width=words.length)=>{const b=Buffer.alloc(start+(pitch||width*n)*Math.ceil(words.length/width)+16,0x79);words.forEach((v,i)=>{let at=start+Math.floor(i/width)*(pitch||width*n)+(i%width)*n;for(let j=0;j<n;j++)b[at+j]=Math.floor(v/2**(8*(swap?n-1-j:j)))%256;});return b;};
    const scratch=alloc(262176);
    function get(want,target,level,format,type,offset=16,total=want.length+32) {
      put(scratch,Buffer.alloc(total,0xa7));api('glGetTexImage',target,level,format,type,scratch+offset);error();
      const expected=Buffer.alloc(total,0xa7);expected.set(want,offset);
      assert.deepEqual(read(scratch,total),expected,'EXT whole stored RGBA/packed bytes and guards');
    }
    function packedOut(d,rgba,target,level,swap) {
      packState(8,3,1,1,swap);const pitch=Math.ceil(3*d.n/8)*8,start=pitch+d.n;
      const want=Buffer.alloc(start+pitch+2*d.n,0xa7);
      for(let y=0;y<2;y++)for(let x=0;x<2;x++) {
        const word=pack(rgba.slice((y*2+x)*4,(y*2+x+1)*4),d.bits);
        for(let j=0;j<d.n;j++)want[start+y*pitch+x*d.n+j]=Math.floor(word/2**(8*(swap?d.n-1-j:j)))%256;
      }
      get(want,target,level,d.f,d.t);packState();
    }
    let completed=0;
    for(const d of types) {
      assert.deepEqual(d.words.flatMap(w=>decode(w,d.bits)),d.literal,'independently authored literal vectors');
      for(const swap of [0,1]) {
        const mark=inputs.length, pitch=Math.ceil(3*d.n/8)*8,start=pitch+d.n;
        unpack(8,3,1,1,swap);packState();
        api('glTexImage2D',0xde1,0,0x1908,2,2,0,d.f,d.t,input(encode(d.words,d.n,swap,pitch,start,2)));error();
        get(Buffer.from(d.literal),0xde1,0,0x1908,0x1401);packedOut(d,d.literal,0xde1,0,swap);
        // Both mips and partial subrect use the same normalized source contract.
        api('glTexImage2D',0xde1,1,4,2,2,0,d.f,d.t,input(encode(d.words,d.n,swap,pitch,start,2)));error();
        get(Buffer.from(d.literal),0xde1,1,0x1908,0x1401);
        unpack(1,0,0,0,swap);api('glTexSubImage2D',0xde1,0,1,0,1,2,d.f,d.t,input(encode([d.words[3],d.words[0]],d.n,swap)));error();
        const changed=[...d.literal.slice(0,4),...d.literal.slice(12,16),...d.literal.slice(8,12),...d.literal.slice(0,4)];
        get(Buffer.from(changed),0xde1,0,0x1908,0x1401);
        // A 1D public upload and partial update, with PACK to original type.
        api('glBindTexture',0xde0,0);unpack(8,3,1,1,swap);
        api('glTexImage1D',0xde0,0,4,2,0,d.f,d.t,input(encode(d.words.slice(0,2),d.n,swap,pitch,start,2)));error();
        get(Buffer.from(d.literal.slice(0,8)),0xde0,0,0x1908,0x1401);
        unpack(1,0,0,0,swap);api('glTexSubImage1D',0xde0,0,1,1,d.f,d.t,input(encode([d.words[2]],d.n,swap)));error();
        get(Buffer.from([...d.literal.slice(0,4),...d.literal.slice(8,12)]),0xde0,0,0x1908,0x1401);
        // Render original nonuniform texels through actual production software
        // draw transport; ReadPixels independently packs the exact whole frame.
        api('glTexImage2D',0xde1,0,4,2,2,0,d.f,d.t,input(encode(d.words,d.n,swap)));error();
        clear();draw(1);draw(5);api('glFinish');capture(expectedFrame(d.literal,d.literal),'EXT sampled '+d.t+' swap'+swap);
        // DrawPixels uses the public raster path and no texture state.
        api('glDisable',0xde1);clear();api('glRasterPos2f',f(-.75),f(-.5));
        api('glDrawPixels',2,2,d.f,d.t,input(encode(d.words,d.n,swap)));error();api('glFinish');
        capture(expectedFrame(d.literal,[...black,...black,...black,...black]),'EXT DrawPixels '+d.t+' swap'+swap);
        const full=expectedFrame(d.literal,[...black,...black,...black,...black]);
        for(const outSwap of [0,1]) {
          packState(8,9,1,1,outSwap);const rowPitch=Math.ceil(9*d.n/8)*8,skip=rowPitch+d.n,total=skip+rowPitch*3+8*d.n+32;
          put(scratch,Buffer.alloc(total,0xa7));api('glReadPixels',0,0,8,4,d.f,d.t,scratch+16);error();
          const expected=Buffer.alloc(total,0xa7);
          for(let y=0;y<4;y++)for(let x=0;x<8;x++) {const word=pack([...full.subarray((y*8+x)*4,(y*8+x+1)*4)],d.bits);
            for(let j=0;j<d.n;j++)expected[16+skip+y*rowPitch+x*d.n+j]=Math.floor(word/2**(8*(outSwap?d.n-1-j:j)))%256;}
          assert.deepEqual(read(scratch,total),expected,'EXT literal ReadPixels all bytes and guards');
        }
        packState();api('glEnable',0xde1);inputs.splice(mark);completed++;
      }
      // All 8/16-bit words, every field/alpha rail; 32-bit component boundaries.
      const mark=inputs.length,words=d.n<4?Array.from({length:2**(8*d.n)},(_,i)=>i):[0,0xffffffff,...d.words,...d.bits.flatMap((bits,c)=>{const shift=d.bits.slice(c+1).reduce((a,b)=>a+b,0);return [0,1,2,2**(bits-1)-1,2**(bits-1),2**bits-2,2**bits-1].map(v=>v*2**shift);})];
      while(words.length%2)words.push(0);
      const width=d.n===1?16:d.n===2?256:2,height=words.length/width;
      // NPOT boundary corpus is padded to the next power-of-two rectangle.
      const h=2**Math.ceil(Math.log2(height));while(words.length<width*h)words.push(0);
      for(const inSwap of [0,1]) {
        unpack(1,0,0,0,inSwap);packState();api('glTexImage2D',0xde1,0,4,width,h,0,d.f,d.t,input(encode(words,d.n,inSwap)));error();
        get(Buffer.from(words.flatMap(w=>decode(w,d.bits))),0xde1,0,0x1908,0x1401);
      }
      for(const swap of [0,1]) {
        packState(1,0,0,0,swap);
        const quantized=words.map(w=>pack(decode(w,d.bits),d.bits));
        get(encode(quantized,d.n,swap).subarray(0,words.length*d.n),0xde1,0,d.f,d.t);
      }
      packState();
      inputs.splice(mark);
      // Packed external components are normalized before internal component
      // selection. Scalar readback expansion differs from sampler expansion.
      for(const [internal,base] of [[1,'L'],[2,'LA'],[3,'RGB'],[4,'RGBA'],[0x1906,'A'],[0x1909,'L'],[0x190a,'LA'],[0x8049,'I'],[0x2a10,'RGB'],[0x803c,'A'],[0x8040,'L'],[0x8045,'LA'],[0x8051,'RGB'],[0x8058,'RGBA'],[0x804b,'I']]) {
        const checkpoint=inputs.length;unpack(1,0,0,0,0);
        api('glTexImage2D',0xde1,0,internal,2,2,0,d.f,d.t,input(encode(d.words,d.n,0)));error();
        const values=[];
        for(let i=0;i<16;i+=4){const [r,g,b,a]=d.literal.slice(i,i+4);
          values.push(...(base==='RGBA'?[r,g,b,a]:base==='RGB'?[r,g,b,255]:base==='A'?[0,0,0,a]:base==='LA'?[r,0,0,a]:[r,0,0,255]));}
        get(Buffer.from(values),0xde1,0,0x1908,0x1401);inputs.splice(checkpoint);
      }
      console.log('EXHAUSTIVE '+JSON.stringify({type:d.t,words:words.length,smallerWordsComplete:d.n<4}));
    }
    // Packed 32-bit upload/subimage/delete/name reuse: queued old draws retain
    // their earlier texels. These words are literal component-order witnesses.
    const packedImage=values=>{
      unpack(1,0,0,0,0);
      const b=Buffer.alloc(values.length);
      for(let i=0;i<values.length;i+=4)b.set([values[i+3],values[i],values[i+1],values[i+2]],i);
      api('glTexImage2D',0xde1,0,4,2,2,0,0x80e1,0x8035,input(b));error();
    };
    packedImage(old);clear();draw(1);
    unpack(1,0,0,0,1);
    api('glTexSubImage2D',0xde1,0,1,0,1,2,0x80e1,0x8035,input(Buffer.from([85,204,34,119,170,51,221,68])));error();
    draw(5);api('glFinish');capture(expectedFrame(old,changed),'EXT packed old-left/new-right');
    capture(expectedFrame(old,changed),'EXT retained packed frame');
    packedImage(old);clear();api('glTexEnvi',0x2300,0x2200,0x2100);draw(1);
    const deleted=Buffer.alloc(4);deleted.writeUInt32LE(texture);api('glDeleteTextures',1,input(deleted));
    assert.equal(api('glIsTexture',texture),0);api('glBindTexture',0xde1,texture);parameters();
    packedImage(control==='stale'?old:generation);draw(5);api('glFinish');capture(expectedFrame(oldMod,newMod),'EXT packed MODULATE delete/reuse');
    api('glTexEnvi',0x2300,0x2200,0x1e01);
    // A word crosses two deliberately nonaffine mapped guest pages, on both
    // upload and pack/readback; each byte must be translated independently.
    const mapped=[];let mappedGuard;
    try {
      for(const at of [0x44000000,0x45000000,0x44001000]) {
        assert.equal(api('VirtualAlloc',at,4096,0x3000,4),at);mapped.push(at);
      }
      assert.notEqual(e.guest_to_wasm(0x44001000)>>>0,(e.guest_to_wasm(0x44000000)>>>0)+4096);
      const at=0x44000fff,b=Buffer.alloc(48,0x79);b.set([0x12,0x94,0xed,0x35,0x60,0xfb,0xcf,0x87],16);
      put(at-16,b);mappedGuard={p:at-16,expected:b};inputs.push(mappedGuard);unpack(1,0,0,0,0);
      api('glTexImage2D',0xde1,0,4,2,2,0,0x80e1,0x8033,at);error();stored(old,'EXT nonaffine packed upload');
      inputs.splice(inputs.indexOf(mappedGuard),1);mappedGuard=null;
      put(at-16,Buffer.alloc(48,0xa7));packState();api('glGetTexImage',0xde1,0,0x80e1,0x8033,at);error();
      const want=Buffer.alloc(48,0xa7);want.set([0x12,0x94,0xed,0x35,0x60,0xfb,0xcf,0x87],16);
      assert.deepEqual(read(at-16,48),want,'EXT nonaffine packed output guards');
    } finally {if(mappedGuard)inputs.splice(inputs.indexOf(mappedGuard),1);for(const at of mapped.reverse())assert.equal(api('VirtualFree',at,0,0x8000),1);}
    // Errors precede any guest pointer access or release/mutation.
    image(old);packState();
    for(const [type,format,err] of [[0x1a00,0x80e1,0x500],[0x140a,0x80e0,0x500],[0x1401,0x80e2,0x500],...[0x8363,0x8364,0x8365,0x8366,0x8367,0x8368].flatMap(t=>[0x80e0,0x80e1].map(f=>[t,f,0x500])),[0x8363,0x1907,0x500],[0x8364,0x1907,0x500],[0x8365,0x1908,0x500],[0x8366,0x1908,0x500],[0x8367,0x1908,0x500],[0x8368,0x1908,0x500],...types.flatMap(d=>[0x1903,0x1904,0x1905,0x1906,0x1909,0x190a,d.f===0x80e0?0x80e1:0x80e0,d.f===0x80e0?0x1908:0x1907].map(format=>[d.t,format,0x502]))]) {
      for(const [name,args] of [['glTexImage2D',[0xde1,0,4,2,2,0,format,type,0xffffffff]],['glTexSubImage2D',[0xde1,0,0,0,2,2,format,type,0xffffffff]],['glTexImage1D',[0xde0,0,4,2,0,format,type,0xffffffff]],['glTexSubImage1D',[0xde0,0,0,2,format,type,0xffffffff]],['glGetTexImage',[0xde1,0,format,type,0xffffffff]],['glReadPixels',[0,0,2,2,format,type,0xffffffff]],['glDrawPixels',[2,2,format,type,0xffffffff]]]) {
        api(name,...args);assert.equal(api('glGetError'),err,name+' atomic unsupported or mismatch');error();stored(old,'error atomic texture');
      }
    }
    console.log('EXT_COMPLETE '+completed);
    unpack();packState();
  }


  function scalarBgraFeature() {
    // Separate input and output arithmetic. Literal byte expectations precede
    // hashes; signed inputs follow GL1.1 table 3.4 (2c+1)/(2^b-1).
    const packState=(align=1,row=0,rows=0,pixels=0,swap=0)=>{
      for(const [p,v] of [[0xd05,align],[0xd02,row],[0xd03,rows],[0xd04,pixels],[0xd00,swap]])api('glPixelStorei',p,v);
    };
    const scratch=alloc(2048),rgba=[0,17,255,0, 68,153,34,255, 238,85,51,119, 102,187,221,34];
    const types=[{t:0x1400,n:1,signed:true},{t:0x1401,n:1},{t:0x1402,n:2,signed:true},
      {t:0x1403,n:2},{t:0x1404,n:4,signed:true},{t:0x1405,n:4},{t:0x1406,n:4,float:true}];
    function source(d,n,swap,width=2,height=2) {
      const pitch=Math.ceil(3*n*d.n/8)*8,start=pitch+n*d.n,b=Buffer.alloc(start+pitch*height+16,0x79),want=[];
      for(let y=0;y<height;y++)for(let x=0;x<width;x++) {
        const at=(y*2+x)*4,v=rgba.slice(at,at+4);if(n===3)v[3]=255;
        for(let c=0;c<n;c++) {
          const byte=v[[2,1,0,3][c]],max=2**(8*d.n)-1;
          const value=d.float?byte/255:d.signed?Math.floor((byte/255*max-1)/2):Math.round(byte/255*max);
          const buf=Buffer.alloc(d.n);
          if(d.float)buf.writeFloatLE(value);else if(d.signed)buf.writeIntLE(value,0,d.n);else buf.writeUIntLE(value,0,d.n);
          const norm=d.float?buf.readFloatLE():d.signed?(2*value+1)/max:value/max;
          v[[2,1,0,3][c]]=Math.floor(Math.max(0,Math.min(1,Math.fround(norm)))*255+.5);
          if(swap)buf.reverse();buf.copy(b,start+y*pitch+x*n*d.n+c*d.n);
        }
        want.push(...v);
      }
      // All chosen byte rails quantize exactly, independently checked here.
      const literal=d.signed&&d.n===1?[0,17,255,0,67,153,33,255,237,85,51,119,101,187,221,33]:rgba;
      const selected=[];for(let y=0;y<height;y++)for(let x=0;x<width;x++)selected.push(...literal.slice((y*2+x)*4,(y*2+x+1)*4));
      assert.deepEqual(want,selected.map((v,i)=>n===3&&i%4===3?255:v),'scalar literal normalization rails');
      return {b,want};
    }
    function get(want,target=0xde1,level=0) {
      put(scratch,Buffer.alloc(2048,0xa7));packState();api('glGetTexImage',target,level,0x1908,0x1401,scratch+16);error();
      const expected=Buffer.alloc(2048,0xa7);expected.set(want,16);assert.deepEqual(read(scratch,2048),expected,'BGRA scalar whole stored RGBA/guards');
    }
    const nearestEven=x=>{const low=Math.floor(x);return x-low===.5?low+(low%2!==0):Math.floor(x+.5);};
    function output(d,n,swap,want,width,height,readFramebuffer=false) {
      packState(8,3,1,1,swap);const pitch=Math.ceil(3*n*d.n/8)*8,start=pitch+n*d.n,total=16+start+pitch*height+16;
      put(scratch,Buffer.alloc(total,0xa7));const format=n===3?0x80e0:0x80e1;
      if(readFramebuffer)api('glReadPixels',1,1,width,height,format,d.t,scratch+16);
      else api('glGetTexImage',0xde1,0,format,d.t,scratch+16);error();
      const expected=Buffer.alloc(total,0xa7);
      for(let y=0;y<height;y++)for(let x=0;x<width;x++)for(let c=0;c<n;c++) {
        const byte=want[(y*width+x)*4+[2,1,0,3][c]],max=2**(8*d.n)-1,buf=Buffer.alloc(d.n);
        if(d.float)buf.writeFloatLE(byte/255);
        else if(d.signed)buf.writeIntLE(nearestEven((byte/255*max-1)/2),0,d.n);
        else buf.writeUIntLE(Math.round(byte/255*max),0,d.n);
        if(swap)buf.reverse();buf.copy(expected,16+start+y*pitch+x*n*d.n+c*d.n);
      }
      assert.deepEqual(read(scratch,total),expected,'BGRA scalar independent output bytes/guards');packState();
    }
    for(const d of types)for(const n of [3,4])for(const swap of [0,1]) {
      const mark=inputs.length,format=n===3?0x80e0:0x80e1,{b,want}=source(d,n,swap);
      unpack(8,3,1,1,swap);packState();api('glTexImage2D',0xde1,0,4,2,2,0,format,d.t,input(b));error();get(want);
      for(const outSwap of [0,1])output(d,n,outSwap,want,2,2);
      clear();draw(1);draw(5);api('glFinish');capture(expectedFrame(want,want),'BGRA scalar sampled '+d.t+' n'+n+' swap'+swap);
      unpack(8,3,1,1,swap);api('glTexImage2D',0xde1,1,4,2,2,0,format,d.t,input(b));error();get(want,0xde1,1);
      const one=source(d,n,swap,1,2);unpack(8,3,1,1,swap);
      api('glTexSubImage2D',0xde1,0,1,0,1,2,format,d.t,input(one.b));error();
      get([...want.slice(0,4),...one.want.slice(0,4),...want.slice(8,12),...one.want.slice(4,8)]);
      api('glBindTexture',0xde0,0);api('glTexImage1D',0xde0,0,4,2,0,format,d.t,input(b));error();get(want.slice(0,8),0xde0);
      api('glTexSubImage1D',0xde0,0,1,1,format,d.t,input(b));error();get([...want.slice(0,4),...want.slice(0,4)],0xde0);
      // DrawPixels conversion shares execution-time transfers with textures.
      api('glDisable',0xde1);clear();api('glRasterPos2f',f(-.75),f(-.5));
      api('glDrawPixels',2,2,format,d.t,input(b));error();api('glFinish');
      capture(expectedFrame(want,[...black,...black,...black,...black]),'BGRA scalar DrawPixels '+d.t+' n'+n+' swap'+swap);
      for(const outSwap of [0,1])output(d,n,outSwap,want,2,2,true);
      api('glEnable',0xde1);
      for(const [internal,base] of [[3,'RGB'],[4,'RGBA'],[0x1906,'A'],[0x1909,'L'],[0x190a,'LA']]) {
        unpack(8,3,1,1,swap);api('glTexImage2D',0xde1,0,internal,2,2,0,format,d.t,input(b));error();
        const selected=[];for(let i=0;i<16;i+=4){const [r,g,b,a]=want.slice(i,i+4);
          selected.push(...(base==='RGBA'?[r,g,b,a]:base==='RGB'?[r,g,b,255]:base==='A'?[0,0,0,a]:base==='LA'?[r,0,0,a]:[r,0,0,255]));}get(selected);
      }
      inputs.splice(mark);
    }
    const mapped=[];try {
      for(const at of [0x46000000,0x47000000,0x46001000]) {assert.equal(api('VirtualAlloc',at,4096,0x3000,4),at);mapped.push(at);}
      assert.notEqual(e.guest_to_wasm(0x46001000)>>>0,(e.guest_to_wasm(0x46000000)>>>0)+4096);
      const at=0x46000fff,b=Buffer.alloc(64,0x79);for(let i=0;i<16;i++)b.writeUInt16BE(old[(i-i%4)+[2,1,0,3][i%4]]*257,16+i*2);
      put(at-16,b);unpack(1,0,0,0,1);api('glTexImage2D',0xde1,0,4,2,2,0,0x80e1,0x1403,at);error();get(old);
      put(at-16,Buffer.alloc(64,0xa7));packState(1,0,0,0,1);api('glGetTexImage',0xde1,0,0x80e1,0x1403,at);error();
      const expected=Buffer.alloc(64,0xa7);b.subarray(16,48).copy(expected,16);assert.deepEqual(read(at-16,64),expected,'BGRA scalar nonaffine both directions');
    }finally{for(const at of mapped.reverse())assert.equal(api('VirtualFree',at,0,0x8000),1);}
    unpack();packState();console.log('BGRA_SCALARS_COMPLETE 28 input cases/56 output byte orders per API');
  }

  function parameters() {for(const p of [0x2800,0x2801])api('glTexParameteri',0xde1,p,0x2600);}
  function clear(){api('glClearColor',f(0),f(0),f(0),f(1));api('glClear',0x4000);}
  let primaryFailure;
  try {
    hwnd=api('CreateWindowExA',0,str('STATIC'),str('GL6168 authored ordering'),0x10000000,0,0,8,4,0,0,0,0);assert(hwnd);
    dc=api('GetDC',hwnd);assert(dc);context=api('wglCreateContext',dc);assert(context);
    assert.equal(api('wglMakeCurrent',dc,context),1);
    if(!direct) {
      manager=new Manager({module:h.module,memory,sigs,imageBase:e.get_image_base(),
        sourceVersion:'gl6168-'+hash(wasm),reclaimHeap:head=>e.d3d_render_adopt_free_list(head),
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
    api('glColor4f',f(.5),f(.25),f(.5),f(.5));api('glTexEnvi',0x2300,0x2200,0x1e01);
    const version=text(api('glGetString',0x1f02)),extensions=text(api('glGetString',0x1f03));
    assert.match(version,/^1\.1 /);
    assert(extensions.split(/\s+/).includes('GL_EXT_packed_pixels'));
    assert.equal(extensions.split(/\s+/).includes('GL_EXT_bgra'),!process.env.GL6168_BASELINE&&!process.env.GL6168_PRE_ADVERTISE);
    console.log('CONTRACT '+JSON.stringify({version,extensions,packedPixelsSupported:!process.env.GL6168_BASELINE}));
    if(process.env.GL6168_BASELINE) {
      image(old);unpack(1,0,0,0,1);
      api('glTexImage2D',0xde1,0,4,2,2,0,0x80e1,0x8035,input(Buffer.from(generation)));
      assert.equal(api('glGetError'),0x502,'actual old packed BGRA INVALID_OPERATION');
      console.log('BASELINE_INVALID_OPERATION 1282');
      stored(generation,'same saved PE old baseline literal RED');
      throw Error('baseline unexpectedly accepted packed image');
    }
    if(process.env.GL6168_PAIR_PROBE) {
      // Valid allocated bytes isolate pair rejection from the separate invalid
      // pointer atomicity probes. A disabled validator must fail at this query.
      image(old);unpack(1,0,0,0,0);
      api('glTexImage2D',0xde1,0,4,2,2,0,0x1907,0x8033,input(Buffer.alloc(64)));
      assert.equal(api('glGetError'),0x502,'packed pair validation required');
      stored(old,'pair probe preserves texture');
    }
    scalarBgraFeature();
    if(!process.env.GL6168_SCALAR_ONLY)packedFeature();
    image(control==='color'?[34,...old.slice(1)]:old);image(old,0x1908,1);stored(old,'initial scalar');
    clear();error();draw(1);draw(5);api('glFinish');
    capture(expectedFrame(old,old),'packed refusals preserve already submitted and subsequent draws');
    capture(expectedFrame(old,old),'retained prior frame');
    // Actual supported subimage: old left draw precedes shared storage mutation.
    clear();draw(1);const patch=[34,204,85,119,221,51,170,68];
    const p=scalar(control==='alpha'?[34,204,85,17,...patch.slice(4)]:patch,1);
    unpack(8,control==='stride'?2:3,1,1,1);
    api('glTexSubImage2D',0xde1,0,control==='subrect'?0:1,0,1,2,0x1908,0x1403,p);error();
    draw(5);api('glFinish');capture(expectedFrame(old,changed),'scalar subimage old-left/new-right');stored(changed,'scalar subimage');
    // Non-repeated ushort bytes independently exercise swapping/normalization.
    const asym=Buffer.from(control==='component-order'?[0x20,0,0x10,0,0x08,0,0x40,0]:[control==='normalization'?0x07:0x08,0,0x10,0,0x20,0,0x40,0]);
    unpack(1,0,0,0,control==='swap'?0:1);
    api('glTexSubImage2D',0xde1,0,0,0,1,1,0x1908,0x1403,input(asym));error();
    const asymChanged=[8,16,32,64,...changed.slice(4)];stored(asymChanged,'nonrepeated ushort normalized');
    // Public mappings deliberately split a ushort over nonaffine pages.
    const mapped=[];let mappedInput;
    try {
      for(const at of [0x42000000,0x43000000,0x42001000]) {
        assert.equal(api('VirtualAlloc',at,4096,0x3000,4),at);mapped.push(at);
      }
      assert.notEqual(e.guest_to_wasm(0x42001000)>>>0,(e.guest_to_wasm(0x42000000)>>>0)+4096);
      const at=0x42000ffd,b=Buffer.alloc(64,0x79);old.forEach((v,i)=>b.writeUInt16BE(v*257,16+i*2));
      put(at-16,b);mappedInput={p:at-16,expected:b};inputs.push(mappedInput);unpack(1,0,0,0,1);
      api('glTexImage2D',0xde1,0,0x1908,2,2,0,0x1908,0x1403,at);error();stored(old,'nonaffine ushort crossing');
    } finally {if(mappedInput)inputs.splice(inputs.indexOf(mappedInput),1);for(const at of mapped.reverse())assert.equal(api('VirtualFree',at,0,0x8000),1);}
    image(old);clear();api('glTexEnvi',0x2300,0x2200,0x2100);draw(1);
    const name=Buffer.alloc(4);name.writeUInt32LE(texture);api('glDeleteTextures',1,input(name));
    assert.equal(api('glIsTexture',texture),0);integer(0x8069,0);api('glBindTexture',0xde1,texture);parameters();
    image(control==='stale'?old:generation);draw(5);api('glFinish');
    capture(expectedFrame(oldMod,newMod),'delete/reuse MODULATE generation');
    image(old,control==='internal-alpha'?0x1908:0x1907);clear();api('glTexEnvi',0x2300,0x2200,0x1e01);draw(1);draw(5);api('glFinish');
    const rgb=old.map((v,i)=>i%4===3?128:v);capture(expectedFrame(rgb,rgb),'RGB internal preserves fragment alpha');
    peer=api('wglCreateContext',dc);assert(peer);assert.equal(api('wglMakeCurrent',dc,peer),1);
    integer(0x8069,0);assert.equal(api('glIsTexture',texture),0);api('glDrawBuffer',0x405);api('glReadBuffer',0x405);clear();
    assert.equal(api('wglMakeCurrent',dc,context),1);integer(0x8069,texture);
    capture(Buffer.from(Array.from({length:32},()=>black).flat()),'peer clear');error();
    if(encoder) {
      assert(encoder.stats.glQueued>=8,'actual software draws queued');assert.equal(encoder.stats.fallbacks,0);
      const update=boundaries.find(b=>b.name==='glTexSubImage2D'&&b.after.fences>b.before.fences);assert(update,'successful public subimage fences prior draws');
      assert.equal(update.after.completed,update.after.submitted);
      assert.equal(Atomics.load(encoder.control,CTRL.COMPLETED),encoder.lastSubmitted);
      assert.equal(Atomics.load(encoder.control,CTRL.COMMANDS),encoder.stats.glQueued);
      console.log('QUEUE '+JSON.stringify({stats:encoder.snapshot(),boundaries,callsToTransport,traffic}));
    }
    console.log('REFUSALS '+JSON.stringify(refused));
  } catch(error) {primaryFailure=error;console.error('FIRST_FAILURE',error);throw error;} finally {
    // Public context destruction fences its outstanding software work before
    // deleting texture storage. Manager Stop then retires/adopts the heap,
    // and joins terminate(); actual exit and output EOF are checked separately.
    const errors=[],clean=fn=>{try{fn();}catch(error){errors.push(error);}};
    if(context) {
      clean(()=>assert.equal(api('wglMakeCurrent',dc,context),1));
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
  if(process.env.GL6168_PIXELS)fs.writeFileSync(process.env.GL6168_PIXELS,Buffer.concat(frames));
  console.log('PASS GL6168 '+JSON.stringify({moduleSHA256:hash(wasm),direct,control,observations}));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
