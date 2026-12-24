#!/usr/bin/env node
'use strict';

// Public x86 COM calls into the full emulator. The oracle constructs a
// reflected source grid first, then scales that immutable grid by rational
// coordinates. It shares no stepping state, clip traversal, or pixel helpers
// with the production sampler. The three older literal pixel tests remain
// independent witnesses for the direction and original-rectangle anchor.
const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { createHostImports } = require('../lib/host-imports');
const apis = require('../src/api_table.json');
const { makeFixture } = require('../tools/kernel32-native-fixture');

async function run(wasm, fault = false) {
  const memory = new WebAssembly.Memory({ initial:8192, maximum:8192, shared:true });
  const imports = createHostImports({ getMemory:() => memory.buffer, renderer:null, resourceJson:{} });
  imports.host.memory = memory;
  const { instance:{ exports:e } } = await WebAssembly.instantiate(wasm, imports);
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length)));
  e.init_dx_com_thunks();
  const read = p => e.guest_read32(p) >>> 0;
  const write = (p,v) => e.guest_write32(p, v >>> 0);
  const bytes = (p,n) => Array.from({length:n}, (_,i) => e.guest_read8(p+i));
  const fill = (p,n,v) => { for(let i=0;i<n;i++) e.guest_write8(p+i,v); };
  const owned = [], surfaces = [];
  function alloc(n) {
    const base = e.guest_alloc(n+32) >>> 0;
    assert(base); fill(base,n+32,0xa7); owned.push({base,n}); return base+16;
  }
  function guards() {
    for(const {base,n} of owned) for(const p of [base,base+n+16])
      assert.deepEqual(bytes(p,16),Array(16).fill(0xa7),'allocation guards');
  }
  const stackBase=alloc(8192), stack=stackBase+4096, codeAt=alloc(128), result=alloc(8), out=alloc(4);
  const desc=alloc(124), dr=alloc(16), sr=alloc(16), fx=alloc(100), key=alloc(8);
  const stackLow=bytes(stackBase,3800), stackHigh=bytes(stack,4096);
  let calls=0, cases=0, aliasCases=0, failureCases=0, fastCases=0, fastFailures=0, dd=0, clipper=0;
  function call(object, slot, args, direct) {
    const code=[], word=v=>code.push(v&255,v>>>8&255,v>>>16&255,v>>>24);
    for(const v of (object?[object,...args]:args).slice().reverse()) { code.push(0x68); word(v); }
    if(object) {
      const target=read(read(object)+4*slot);
      assert.equal(read(target),0xcaca0010,'public COM thunk');
      const expected={2:'Release',4:'CreateClipper',5:'Blt',6:'CreateSurface',7:'SetClipList',20:'SetCooperativeLevel',25:'Lock',28:'SetClipper',29:'SetColorKey',32:'Unlock'};
      // Slot 7 is BltFast on a surface and SetClipList on a clipper.
      if(slot===7&&object!==clipper)expected[7]='BltFast';
      assert.equal(apis[read(target+4)].name.split('_').pop(),expected[slot]);
      code.push(0xb8); word(object); code.push(0x8b,0x00,0xff,0x90); word(slot*4);
    } else { code.push(0xb8); word(direct); code.push(0xff,0xd0); }
    code.push(0xa3); word(result); code.push(0x89,0x25); word(result+4); code.push(0xc3);
    assert(code.length<=128); code.forEach((v,i)=>e.guest_write8(codeAt+i,v));
    const nonvol={ebx:0x15473926,esi:0x26584a37,edi:0x37695b48,ebp:0x487a6c59};
    for(const [r,v] of Object.entries(nonvol))e['set_'+r](v);
    e.set_esp(stack); e.call_func(codeAt,0,0,0,0);
    for(let n=0;n<100 && e.get_eip();n++)e.run(10000);
    assert.equal(e.get_eip(),0,'bounded guest return');
    assert.equal(read(result+4),stack-20,'stdcall argument cleanup');
    assert.equal(e.get_esp()>>>0,stack-16,'caller return');
    for(const [r,v] of Object.entries(nonvol))assert.equal(e['get_'+r]()>>>0,v,r);
    assert.equal(e.guest_span_cursor_bytes(),0); assert.equal(e.guest_span_overflow_count(),0);
    assert.deepEqual(bytes(codeAt,code.length),code,'caller code immutable');
    assert.deepEqual(bytes(stackBase,3800),stackLow,'unused lower stack');
    assert.deepEqual(bytes(stack,4096),stackHigh,'unused upper stack');
    guards(); calls++; return read(result);
  }
  const ok=(obj,slot,...args)=>assert.equal(call(obj,slot,args),0,'DD_OK slot '+slot);
  const W=7,H=5;
  const rect=(p,r)=>r.forEach((v,i)=>write(p+4*i,v));
  const packed=(v,bps)=>{let n=0;for(let i=0;i<bps;i++)n+=v*2**(8*i);return n>>>0;};
  function lock(s) {
    fill(desc,124,0);write(desc,124);ok(s.obj,25,0,desc,1,0);s.locked=true;
    assert.equal(read(desc+12),W);assert.equal(read(desc+8),H);assert.equal(read(desc+84),s.bpp);
    if(s.storage){assert.equal(read(desc+36),s.storage);assert.equal(read(desc+16),s.pitch);}
    s.storage=read(desc+36);s.pitch=read(desc+16);s.size=s.pitch*H;
  }
  function unlock(s){ok(s.obj,32,0);s.locked=false;}
  function surface(bpp,system,view) {
    const s={bpp,bps:bpp/8,obj:0,storage:0,pitch:0};
    if(system){
      s.pitch=view?view.pitch:W*s.bps+7;
      s.backing=view?view.backing:{at:alloc(s.pitch*H*2),size:s.pitch*H*2};
      s.storage=s.backing.at+(view?view.offset:0);
      assert(s.storage+s.pitch*H<=s.backing.at+s.backing.size,'view inside caller allocation');
    }
    fill(desc,124,0);
    for(const [o,v] of [[0,124],[4,system?0x180f:0x1007],[8,H],[12,W],[72,32],[76,bpp===8?0x60:0x40],
      [84,bpp],[88,bpp===16?0xf800:bpp===8?0:0xff0000],
      [92,bpp===16?0x7e0:bpp===8?0:0xff00],[96,bpp===16?0x1f:bpp===8?0:0xff],[104,0x840]])write(desc+o,v);
    if(system){write(desc+16,s.pitch);write(desc+36,s.storage);}
    const before=bytes(desc,124);ok(dd,6,desc,out,0);assert.deepEqual(bytes(desc,124),before);
    s.obj=read(out);assert(s.obj);surfaces.push(s);lock(s);unlock(s);return s;
  }
  function seed(s,destination) {
    lock(s);fill(s.storage,s.size,0xa7);
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const v=y===0?(destination?[79,80,170,171,0,255,1]:[39,40,90,91,0,255,1])[x]
        :(y*43+x*19+(destination?83:7))%256;
      for(let b=0;b<s.bps;b++)e.guest_write8(s.storage+y*s.pitch+x*s.bps+b,v);
    }
    unlock(s);
  }
  const pixels=s=>Array.from({length:W*H},(_,i)=>{
    const p=s.storage+Math.floor(i/W)*s.pitch+(i%W)*s.bps;
    let n=0;for(let b=0;b<s.bps;b++)n+=e.guest_read8(p+b)*2**(8*b);return n>>>0;
  });
  function keys(s) {
    write(key,packed(40,s.bps));write(key+4,packed(90,s.bps));ok(s.obj,29,9,key);
    write(key,packed(80,s.bps));write(key+4,packed(170,s.bps));ok(s.obj,29,3,key);
  }
  const clipRects=[[0,1,2,5],[4,0,7,3]];
  function expected(c,source,dest,bps,effect) {
    const [sl,st,rr,bb]=c.source,[dl,dt,dr,db]=c.dest;
    const width=rr-sl,height=bb-st,dw=dr-dl,dh=db-dt;
    if(Math.min(width,height,dw,dh)<=0)return dest.slice();
    // Build the reflected rectangle independently, including invalid source
    // cells. Then stretch it; clipping selects destinations only afterward.
    const grid=Array.from({length:height},(_,v)=>Array.from({length:width},(_,u)=>{
      const x=sl+((effect&2)?width-u-1:u),y=st+((effect&4)?height-v-1:v);
      return x<0||y<0||x>=W||y>=H?null:source[y*W+x];
    }));
    return dest.map((old,i)=>{
      const x=i%W,y=Math.floor(i/W);
      if(x<dl||x>=dr||y<dt||y>=db)return old;
      if(c.clip&&!clipRects.some(([l,t,r,b])=>x>=l&&x<r&&y>=t&&y<b))return old;
      const u=Number(BigInt(x-dl)*BigInt(width)/BigInt(dw));
      const v=Number(BigInt(y-dt)*BigInt(height)/BigInt(dh));
      const col=grid[v][u];
      if(col===null)return old;
      if(c.sourceKey&&col>=packed(40,bps)&&col<=packed(90,bps))return old;
      if(c.destKey&&!(old>=packed(80,bps)&&old<=packed(170,bps)))return old;
      return col;
    });
  }
  const vectors=[
    {name:'entire',source:[0,0,7,5],dest:[0,0,7,5]},
    {name:'subrect',source:[1,1,6,4],dest:[1,1,6,4]},
    {name:'left-top-clip',source:[1,0,6,5],dest:[-2,-1,3,4]},
    {name:'right-bottom-clip',source:[0,0,6,4],dest:[3,3,9,7]},
    {name:'enlarge-holes',source:[1,1,4,3],dest:[-2,-1,9,7],clip:true},
    {name:'reduce-holes',source:[0,0,7,5],dest:[1,0,5,3],clip:true},
    {name:'invalid-source-cells',source:[-2,-1,6,4],dest:[0,0,8,5],clip:true},
    {name:'source-key',source:[0,0,7,5],dest:[0,0,7,5],sourceKey:true},
    {name:'dest-key',source:[0,0,7,5],dest:[0,0,7,5],destKey:true},
    {name:'both-keys',source:[0,0,7,5],dest:[0,0,7,5],sourceKey:true,destKey:true},
    {name:'both-keys-stretch-holes',source:[1,0,6,5],dest:[-1,0,8,5],sourceKey:true,destKey:true,clip:true},
    {name:'one-source-pixel',source:[2,1,3,2],dest:[-1,-1,8,6]},
    {name:'one-dest-pixel',source:[0,0,7,5],dest:[2,2,3,3]},
    {name:'empty',source:[0,0,7,5],dest:[2,0,2,5]},
    {name:'outside',source:[0,0,7,5],dest:[9,7,16,12]},
    {name:'self',source:[0,0,7,5],dest:[0,0,7,5],alias:true},
    {name:'self-down-right',source:[0,0,6,4],dest:[1,1,7,5],alias:true},
    {name:'self-up-left',source:[1,1,7,5],dest:[0,0,6,4],alias:true},
    {name:'self-stretch-holes',source:[0,0,4,3],dest:[1,0,7,5],alias:true,clip:true,sourceKey:true,destKey:true},
  ];
  let state=0x5badcafe;
  const random=n=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state%n;};
  for(let i=0;i<32;i++){
    const sl=random(5)-1,st=random(4)-1,dl=random(7)-3,dt=random(5)-2;
    vectors.push({name:'ratio-'+i,source:[sl,st,sl+1+random(9),st+1+random(7)],
      dest:[dl,dt,dl+1+random(12),dt+1+random(9)],alias:i%3===0,clip:i%4===0,sourceKey:i%2===0,destKey:i%5===0});
  }
  try {
    const iid=alloc(16);[0x15e65ec0,0x11d23b9c,0x60002fb9,0x5bea9797].forEach((v,i)=>write(iid+4*i,v));
    const thunk=e.get_thunk_base()>>>0,saved=read(thunk+4);
    try{write(thunk+4,apis.find(a=>a.name==='DirectDrawCreateEx').id);assert.equal(call(0,0,[0,out,iid,0],thunk),0);}
    finally{write(thunk+4,saved);}
    dd=read(out);assert(dd);ok(dd,20,0,8);ok(dd,4,0,out,0);clipper=read(out);assert(clipper);
    const region=alloc(64);[32,1,2,32,0,0,7,5,...clipRects.flat()].forEach((v,i)=>write(region+4*i,v));
    const regionBefore=bytes(region,64);ok(clipper,7,region,0);assert.deepEqual(bytes(region,64),regionBefore);
    if(!fault)for(const bpp of [8,16,24,32])for(const system of [true,false]){
      const source=surface(bpp,system),dest=surface(bpp,system);
      for(const s of [source,dest])keys(s);
      for(const effect of [0,2,4,6])for(const c of vectors){
        seed(source,false);if(!c.alias)seed(dest,true);
        const target=c.alias?source:dest;
        if(c.clip||target.clipped)ok(target.obj,28,c.clip?clipper:0);target.clipped=!!c.clip;
        const sourceBefore=bytes(source.storage,source.size),before=bytes(target.storage,target.size);
        const want=expected(c,pixels(source),pixels(target),source.bps,effect),after=before.slice();
        for(let i=0;i<W*H;i++)for(let b=0;b<source.bps;b++)after[Math.floor(i/W)*target.pitch+(i%W)*source.bps+b]=want[i]>>>(8*b)&255;
        rect(dr,c.dest);rect(sr,c.source);fill(fx,100,0);write(fx,100);write(fx+4,effect);
        const inputs=[bytes(dr,16),bytes(sr,16),bytes(fx,100)];
        ok(target.obj,5,dr,source.obj,sr,0x01000800|(c.sourceKey?0x8000:0)|(c.destKey?0x2000:0),fx);
        assert.deepEqual(bytes(target.storage,target.size),after,JSON.stringify({name:c.name,effect,bpp,system}));
        if(!c.alias)assert.deepEqual(bytes(source.storage,source.size),sourceBefore,'all source bytes immutable');
        assert.deepEqual([bytes(dr,16),bytes(sr,16),bytes(fx,100)],inputs,'rectangles and DDBLTFX immutable');
        cases++;
      }
      // Validation must finish without touching either surface or inputs.
      if(dest.clipped){ok(dest.obj,28,0);dest.clipped=false;}
      rect(dr,[0,0,W,H]);rect(sr,[0,0,W,H]);
      const before=bytes(dest.storage,dest.size),sourceBefore=bytes(source.storage,source.size);
      for(const [size,effect,pointer,hr] of [[100,0x80000002,fx,0x80004001],[99,2,fx,0x80070057],[100,2,0,0x80070057]]){
        fill(fx,100,0);write(fx,size);write(fx+4,effect);const input=bytes(fx,100);
        assert.equal(call(dest.obj,5,[dr,source.obj,sr,0x01000800,pointer]),hr);
        assert.deepEqual(bytes(dest.storage,dest.size),before);assert.deepEqual(bytes(source.storage,source.size),sourceBefore);
        assert.deepEqual(bytes(fx,100),input);
      }
      // Without DDBLT_DDFX, lpDDBltFx must not enable an effect.
      fill(fx,100,0);write(fx,100);write(fx+4,0x80000006);
      ok(dest.obj,5,dr,source.obj,sr,0x01000000,fx);
      assert.deepEqual(pixels(dest),pixels(source),'DDFX flag controls effects');
    }
    // Two independently created DDSD_LPSURFACE objects may alias any bytes,
    // including pixels against the other view's padding. Compute the complete
    // backing allocation from pre-call bytes, never by running another Blt.
    for(const bpp of [8,16,24,32]) {
      const bps=bpp/8,small=W*bps+7,large=W*bps+13;
      const layouts=[
        [0,2*bps,small,small], [2*bps,0,small,small],
        [0,2*bps,small,large], [2*bps,0,large,small],
        [0,0,small,large], [0,bps+1,large,small],
      ];
      for(const [so,offset,sp,dp] of layouts) {
        const backing={at:alloc(Math.max(sp,dp)*H+2*bps+32),size:Math.max(sp,dp)*H+2*bps+32};
        const source=surface(bpp,true,{backing,offset:so,pitch:sp});
        const dest=surface(bpp,true,{backing,offset,pitch:dp});
        assert.notEqual(source.obj,dest.obj,'distinct surface identities');
        assert(source.storage<dest.storage+dest.size&&dest.storage<source.storage+source.size);
        keys(source);keys(dest);
        const aliasVectors=vectors.filter(c=>['entire','subrect','left-top-clip','right-bottom-clip',
          'enlarge-holes','reduce-holes','invalid-source-cells','both-keys','both-keys-stretch-holes'].includes(c.name));
        for(const effect of [0,2,4,6])for(const c of aliasVectors) {
          fill(backing.at,backing.size,0x6b);seed(source,false);seed(dest,true);
          if(c.clip||dest.clipped)ok(dest.obj,28,c.clip?clipper:0);dest.clipped=!!c.clip;
          const before=bytes(backing.at,backing.size),after=before.slice();
          const want=expected(c,pixels(source),pixels(dest),bps,effect);
          for(let i=0;i<W*H;i++)for(let b=0;b<bps;b++)
            after[offset+Math.floor(i/W)*dp+(i%W)*bps+b]=want[i]>>>(8*b)&255;
          rect(dr,c.dest);rect(sr,c.source);fill(fx,100,0);write(fx,100);write(fx+4,effect);
          const input=[bytes(dr,16),bytes(sr,16),bytes(fx,100)];
          const flags=0x01000800|(c.sourceKey?0x8000:0)|(c.destKey?0x2000:0);
          if(fault) {
            e.mirror_test_fail(1);
            const count=e.mirror_test_count();
            assert.equal(call(dest.obj,5,[dr,source.obj,sr,flags,fx]),0x8007000e,'snapshot E_OUTOFMEMORY');
            assert.equal(e.mirror_test_count(),count+1,'exactly one failed snapshot allocation');
            assert.equal(e.mirror_test_size(),source.size,'complete original source backing requested');
            assert.deepEqual(bytes(backing.at,backing.size),before,'failed allocation writes no backing byte');
            assert.deepEqual([bytes(dr,16),bytes(sr,16),bytes(fx,100)],input,'failed inputs immutable');
            failureCases++;
            // Same ordinary call immediately succeeds with the fault disarmed.
            e.mirror_test_fail(0);
          }
          const count=fault?e.mirror_test_count():0;
          ok(dest.obj,5,dr,source.obj,sr,flags,fx);
          if(fault)assert.equal(e.mirror_test_count(),count+1,'positive allocation uses the same snapshot site');
          assert.deepEqual(bytes(backing.at,backing.size),after,JSON.stringify({name:c.name,effect,bpp,so,offset,sp,dp,fault}));
          assert.deepEqual([bytes(dr,16),bytes(sr,16),bytes(fx,100)],input,'alias inputs immutable');
          aliasCases++;
        }
      }
    }
    // BltFast has separate flag/rectangle/clipper semantics. Derive every
    // destination byte from the immutable *whole allocation*, using direct
    // byte addressing, rather than the reflected-grid Blt oracle above.
    const fastVectors=[
      {name:'entire',x:0,y:0,r:null},
      {name:'down-right',x:1,y:1,r:[0,0,6,4]},
      {name:'up-left',x:0,y:0,r:[1,1,7,5]},
      {name:'destination-tail',x:5,y:3,r:[0,0,7,5]},
      {name:'source-tail',x:0,y:0,r:[5,3,10,9]},
      {name:'empty',x:0,y:0,r:[1,1,1,4]},
      {name:'outside',x:W,y:0,r:null},
      {name:'negative-destination',x:-1,y:0,r:null},
      {name:'negative-source',x:0,y:0,r:[-1,0,4,3]},
      {name:'clipper-refused',x:0,y:0,r:null,clip:true,hr:0x80004001},
      {name:'invalid-flags',x:0,y:0,r:null,extra:4,hr:0x80070057},
    ];
    const keyModes=[
      {name:'none',bits:0},
      {name:'simple-source',bits:1,source:[40,40]},
      {name:'range-source',bits:1,source:[40,90]},
      {name:'simple-destination',bits:2,dest:[80,80]},
      {name:'range-destination',bits:2,dest:[80,170]},
      {name:'both',bits:3,source:[40,90],dest:[80,170]},
    ];
    for(const bpp of [8,16,24,32]){
      const bps=bpp/8,sp0=W*bps+7,dp0=W*bps+13;
      // Last two layouts positively exercise ordered same-view and disjoint
      // production paths, including successful calls while allocation fails.
      const layouts=[[0,2*bps,sp0,sp0],[2*bps,0,sp0,sp0],
        [0,2*bps,sp0,dp0],[2*bps,0,dp0,sp0],[0,0,sp0,dp0],
        [0,bps+1,dp0,sp0],[0,0,sp0,sp0],[0,dp0*H+16,sp0,dp0]];
      for(const [layout,[so,offset,sp,dp]]of layouts.entries()){
        const backing={at:alloc(Math.max(so+sp*H,offset+dp*H)+32),
          size:Math.max(so+sp*H,offset+dp*H)+32};
        const source=surface(bpp,true,{backing,offset:so,pitch:sp});
        const dest=surface(bpp,true,{backing,offset,pitch:dp});
        for(const mode of keyModes)for(const c of fastVectors){
          // All public key setters precede fault arming; key allocations are
          // independent of the snapshot allocator under test.
          for(const [s,flag,range]of [[source,9,mode.source||[40,40]],
            [dest,3,mode.dest||[80,80]]]){
            write(key,packed(range[0],bps));write(key+4,packed(range[1],bps));ok(s.obj,29,flag,key);
          }
          fill(backing.at,backing.size,0x6b);seed(source,false);seed(dest,true);
          if(c.clip||dest.clipped)ok(dest.obj,28,c.clip?clipper:0);dest.clipped=!!c.clip;
          const before=bytes(backing.at,backing.size),after=before.slice();
          const r=c.r||[0,0,W,H], [sx,sy,right,bottom]=r;
          const width=Math.min(right-sx,W-sx,W-c.x),height=Math.min(bottom-sy,H-sy,H-c.y);
          const active=!c.hr&&sx>=0&&sy>=0&&sx<W&&sy<H&&c.x>=0&&c.y>=0&&c.x<W&&c.y<H&&width>0&&height>0;
          const pixel=p=>before.slice(p,p+bps).reduce((n,v,b)=>n+v*2**(8*b),0)>>>0;
          if(active)for(let y=0;y<height;y++)for(let x=0;x<width;x++){
            const s=so+(sy+y)*sp+(sx+x)*bps,d=offset+(c.y+y)*dp+(c.x+x)*bps;
            const value=pixel(s),old=pixel(d);
            if((mode.bits&1)&&value>=packed(mode.source[0],bps)&&value<=packed(mode.source[1],bps))continue;
            if((mode.bits&2)&&!(old>=packed(mode.dest[0],bps)&&old<=packed(mode.dest[1],bps)))continue;
            for(let b=0;b<bps;b++)after[d+b]=before[s+b];
          }
          rect(sr,r);const input=bytes(sr,16);
          const args=[c.x,c.y,source.obj,c.r?sr:0,mode.bits|(fastCases%2?0x10:0x20)|(c.extra||0)];
          const label=JSON.stringify({BltFast:c.name,key:mode.name,bpp,layout,so,offset,sp,dp,fault});
          const snapshot=active&&layout<6;
          if(fault){
            e.mirror_test_fail(1);const count=e.mirror_test_count();
            assert.equal(call(dest.obj,7,args),snapshot?0x8007000e:(c.hr||0),label+' armed HRESULT');
            assert.equal(e.mirror_test_count(),count+(snapshot?1:0),label+' allocator routing');
            if(snapshot){
              assert.equal(e.mirror_test_size(),source.size,'BltFast complete source allocation');
              assert.deepEqual(bytes(backing.at,backing.size),before,label+' failure atomicity');
              fastFailures++;
            }else{
              assert.deepEqual(bytes(backing.at,backing.size),after,label+' armed safe-path control');
              // Restore the exact input for the disarmed call through Lock.
              lock(source);before.forEach((v,i)=>e.guest_write8(backing.at+i,v));unlock(source);
            }
            assert.deepEqual(bytes(sr,16),input,label+' armed input');
            e.mirror_test_fail(0);
          }
          const count=fault?e.mirror_test_count():0;
          assert.equal(call(dest.obj,7,args),c.hr||0,label+' HRESULT');
          if(fault)assert.equal(e.mirror_test_count(),count+(snapshot?1:0),label+' positive snapshot site');
          assert.deepEqual(bytes(backing.at,backing.size),after,label+' whole backing');
          assert.deepEqual(bytes(sr,16),input,label+' source rectangle immutable');
          fastCases++;
        }
      }
    }
  } finally {
    const errors=[],close=fn=>{try{fn();}catch(err){errors.push(err);}};
    for(const s of surfaces.slice().reverse()){
      if(s.locked)close(()=>unlock(s));if(s.clipped)close(()=>ok(s.obj,28,0));
      close(()=>assert.equal(call(s.obj,2,[]),0,'surface final Release'));
    }
    if(clipper)close(()=>assert.equal(call(clipper,2,[]),0,'clipper final Release'));
    if(dd)close(()=>assert.equal(call(dd,2,[]),0,'DirectDraw final Release'));
    close(guards);for(const {base} of owned.reverse())close(()=>e.guest_free(base));
    if(errors.length)throw new AggregateError(errors,'COM cleanup');
  }
  assert.equal(cases,fault?0:vectors.length*32);
  assert.equal(aliasCases,864);
  assert.equal(failureCases,fault?864:0);
  assert.equal(fastCases,2112);
  assert.equal(fastFailures,fault?720:0);
  console.log('PASS public COM mirror independent oracle '+JSON.stringify({cases,aliasCases,failureCases,fastCases,fastFailures,calls,fault,formats:[8,16,24,32],axes:[0,2,4,6],storage:['system','created'],moduleSHA256:crypto.createHash('sha256').update(wasm).digest('hex')}));
}

(async()=>{
  await run(fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm')));
  // A non-shipping compiler overlay replaces only the snapshot allocator call.
  // It can return NULL or delegate unchanged to heap_alloc; COM dispatch,
  // sampler, HRESULT path and all writes remain the actual production code.
  const { compileSrcWasm }=require('./compile-src');
  let sites=0;
  const wasm=compileSrcWasm((file,source)=>{
    if(file!=='09a8-handlers-directx.wat')return source;
    const site='(local.set $snapshot (call $heap_alloc (i32.wrap_i64 (local.get $end))))';
    assert.equal(source.split(site).length,2,'one snapshot allocation fault site');sites++;
    return source.replace(site,'(local.set $snapshot (call $mirror_test_alloc (i32.wrap_i64 (local.get $end))))')+`
      (global $mirror_test_armed (mut i32) (i32.const 0))
      (global $mirror_test_calls (mut i32) (i32.const 0))
      (global $mirror_test_bytes (mut i32) (i32.const 0))
      (func (export "mirror_test_fail") (param $v i32) (global.set $mirror_test_armed (local.get $v)))
      (func (export "mirror_test_count") (result i32) (global.get $mirror_test_calls))
      (func (export "mirror_test_size") (result i32) (global.get $mirror_test_bytes))
      (func $mirror_test_alloc (param $size i32) (result i32)
        (global.set $mirror_test_calls (i32.add (global.get $mirror_test_calls) (i32.const 1)))
        (global.set $mirror_test_bytes (local.get $size))
        (if (global.get $mirror_test_armed) (then (return (i32.const 0))))
        (call $heap_alloc (local.get $size)))`;
  });
  assert.equal(sites,1);await run(wasm,true);
})().catch(err=>{console.error(err.stack||err);process.exitCode=1;});
