'use strict';

// Guest compatibility through compiled x86 and published COM vtables. No device,
// playback, timing benchmark, private handler export, or source instrumentation.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const {createHostImports} = require('../lib/host-imports');
const apis = require('../src/api_table.json');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

(async () => {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const memory = new WebAssembly.Memory({initial:8192, maximum:8192, shared:true});
  const ctx = {getMemory:()=>memory.buffer, renderer:null, resourceJson:{}, audioClockMs:()=>0};
  const imports = createHostImports(ctx);
  Object.assign(imports.host, {memory, create_thread:()=>0, exit_thread:()=>0, terminate_thread:()=>0,
    create_event:()=>0, set_event:()=>0, reset_event:()=>0, wait_single:()=>0, wait_multiple:()=>0,
    com_create_instance:()=>0x80004002});
  let e, root=0, buffer=0, heap=0, calls=0;
  const allocations=[], shared=[];
  try {
    ({instance:{exports:e}} = await WebAssembly.instantiate(wasm, imports)); ctx.exports=e;
    const pe=fs.readFileSync(path.join(__dirname, 'binaries/calc.exe'));
    new Uint8Array(memory.buffer).set(pe,e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)),'initialize process only; never run calculator'); e.init_dx_com_thunks();
    const rd=p=>e.guest_read32(p)>>>0, wr=(p,v)=>e.guest_write32(p,v>>>0);
    const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);allocations.push(p);return p;};
    const bytes=(p,n)=>Array.from({length:n},(_,i)=>e.guest_read8(p+i));
    const stack=alloc(8192)+4096, result=alloc(8), out=alloc(16), fmt=alloc(20), desc=alloc(20);
    function invoke(args,obj,slot,target) {
      const code=[], word=v=>code.push(v&255,v>>>8&255,v>>>16&255,v>>>24&255);
      for(const a of args.slice().reverse()){code.push(0x68);word(a);}
      if(obj){
        assert.equal(rd(rd(rd(obj)+slot*4)),0xcaca0010,'published COM thunk');
        code.push(0xb8);word(obj);code.push(0x8b,0,0xff,0x90);word(slot*4);
      }else{code.push(0xb8);word(target);code.push(0xff,0xd0);}
      code.push(0xa3);word(result);code.push(0x89,0x25);word(result+4);code.push(0xc3);
      const pc=alloc(code.length);code.forEach((v,i)=>e.guest_write8(pc+i,v));
      const saved={ebx:0x13572468,ebp:0x24681357,esi:0x35792468,edi:0x46813579};
      for(const [r,v]of Object.entries(saved))e['set_'+r](v);
      wr(stack,0xdeadbeef);e.set_esp(stack);e.call_func(pc,0,0,0,0);
      for(let i=0;i<100&&e.get_eip();i++)e.run(10000);
      assert.equal(e.get_eip(),0,'bounded guest return');
      assert.equal(rd(result+4),stack-20,'stdcall cleanup');assert.equal(e.get_esp()>>>0,stack-16,'caller RET');
      assert.equal(rd(stack),0xdeadbeef,'stack guard');
      for(const [r,v]of Object.entries(saved))assert.equal(e['get_'+r]()>>>0,v,'preserved '+r);
      assert.equal(e.guest_span_cursor_bytes(),0,'no retained span');calls++;return rd(result);
    }
    const com=(obj,slot,...args)=>invoke([obj,...args],obj,slot);
    const thunk=e.get_thunk_base()>>>0;
    function api(name,...args){const saved=rd(thunk+4);
      try{wr(thunk+4,apis.find(a=>a.name===name).id);return invoke(args,0,0,thunk);}
      finally{wr(thunk+4,saved);}
    }
    try {
      assert.equal(api('DirectSoundCreate',0,out,0),0);root=rd(out);assert(root);
      // PCM: mono, 8000 Hz, 16 bits, block alignment 2, 16000 bytes/sec, cbSize 0.
      [0x00010001,8000,16000,0x00100002,0].forEach((v,i)=>wr(fmt+i*4,v));
      [20,0,16,0,fmt].forEach((v,i)=>wr(desc+i*4,v));
      assert.equal(com(root,3,desc,out,0),0);buffer=rd(out);assert(buffer);
      const inputs=[bytes(fmt,20),bytes(desc,20)];
      heap=api('HeapCreate',0x04000000,4096,0);assert(heap);
      for(const n of [40,24]){const p=api('HeapAlloc',heap,8,n);assert(p);shared.push(p);
        assert.equal(api('HeapSize',heap,0,p),n);assert.equal(api('HeapValidate',heap,0,p),1);}
      const linear=[alloc(40),alloc(24)], areas=[...linear,...shared], sizes=[40,24,40,24];
      assert.equal(new Set(areas).size,4,'independent allocations');
      // Literal little-endian WAVEFORMATEX, deliberately independent of input reads.
      const expected=[1,0,1,0,0x40,0x1f,0,0,0x80,0x3e,0,0,2,0,16,0,0,0];
      for(const [format,count,label]of [[linear[0],linear[1],'linear/linear'],
        [linear[0],shared[1],'linear/shared'],[shared[0],linear[1],'shared/linear'],
        [shared[0],shared[1],'shared/shared'],
        [linear[0],0,'linear/optional-null'],[shared[0],0,'shared/optional-null']]){
        areas.forEach((p,a)=>{for(let i=0;i<sizes[a];i++)e.guest_write8(p+i,(0x53+17*i+31*a)&255);});
        const before=areas.map((p,a)=>bytes(p,sizes[a]));
        assert.equal(com(buffer,5,format+8,24,count ? count+8 : 0),0,label+' DS_OK');
        areas.forEach((p,a)=>{
          const wanted=before[a].slice();
          if(p===format)wanted.splice(8,18,...expected);
          if(p===count)wanted.splice(8,4,18,0,0,0);
          assert.deepEqual(bytes(p,sizes[a]),wanted,label+' exact output, guards and inactive allocation');
        });
        assert.deepEqual(bytes(fmt,20),inputs[0],'input format unchanged');
        assert.deepEqual(bytes(desc,20),inputs[1],'input descriptor unchanged');
        console.log('PASS '+label+' literal PCM WAVEFORMATEX and optional bytesWritten');
      }
      console.log(JSON.stringify({moduleSHA256:sha(wasm),loaderPESHA256:sha(pe),shared,queries:6,pcmBytes:16}));
    } finally {
      for(const p of shared)assert.equal(api('HeapFree',heap,0,p),1,'HeapFree');
      if(heap)assert.equal(api('HeapDestroy',heap),1,'HeapDestroy');
      if(buffer)assert.equal(com(buffer,2),0,'buffer Release');
      if(root)assert.equal(com(root,2),0,'DirectSound Release');
      assert(!ctx._voices || Object.keys(ctx._voices._map).length===0,'no retained voices');
      assert(!ctx._voices || ctx._voices._notifyTimer===null,'no notification timer');
      if(ctx.voiceWorkletRouter)assert.equal(ctx.voiceWorkletRouter.activeSlots(),0,'no worklet slots');
      for(const p of allocations.reverse())e.guest_free(p);
      assert.equal(e.guest_span_cursor_bytes(),0,'cleanup retains no spans');
      console.log('CLEANUP PASS COM objects, shared heap, guest allocations, audio resources');
    }
    console.log('PASS public DirectSound GetFormat shared output: '+calls+' x86 calls, guarded HRESULT/ABI');
  }finally{if(ctx.stopAudio)ctx.stopAudio();}
})().catch(error=>{console.error(error.stack);process.exitCode=1;});
