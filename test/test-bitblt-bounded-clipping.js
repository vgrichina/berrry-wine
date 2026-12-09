'use strict';

// Public BitBlt bounded iteration, alignment, clipping and write guards.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const zlib = require('node:zlib');
const { bootRenderHarness } = require('./render-helper');
const { compileSrcWasm } = require('./compile-src');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

async function main() {
  const file = process.env.BITBLT_TEST_MODULE;
  const bytes = file ? (file.endsWith('.gz') ? zlib.gunzipSync(fs.readFileSync(file)) : fs.readFileSync(file)) : compileSrcWasm();
  console.log(JSON.stringify({moduleSha256:require('node:crypto').createHash('sha256').update(bytes).digest('hex')}));
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none', prebuiltModule: new WebAssembly.Module(bytes) });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const alloc = n => { const p=e.guest_alloc(n)>>>0; assert(p); return p; };
  const w=(p,v)=>e.guest_write32(p,v), r=p=>e.guest_read32(p)>>>0;
  const str=s=>{const p=alloc(s.length+1);Buffer.from(s+'\0').forEach((v,i)=>e.guest_write8(p+i,v));return p;};
  const stack=alloc(4096)+2048, entries={}; let calls=0,cases=0,checks=0;
  function call(entry,args) {
    w(stack-4,0x1234abcd);w(stack,0);args.forEach((v,i)=>w(stack+4+i*4,v));w(stack+4+args.length*4,0xabcd1234);
    e.set_esp(stack);e.clear_yield();e.set_eip(entry);
    for(let i=0;i<64&&e.get_eip();i++)e.run(64);
    assert.equal(e.get_eip(),0,'public thunk returns');
    assert.equal(e.get_esp()>>>0,stack+4+args.length*4,'stdcall ESP');
    assert.equal(r(stack-4),0x1234abcd);assert.equal(r(stack+4+args.length*4),0xabcd1234);
    assert.deepEqual(args.map((_,i)=>r(stack+4+i*4)),args.map(v=>v>>>0),'arguments preserved');
    calls++;return e.get_eax()>>>0;
  }
  const dlls={}; for(const name of ['gdi32.dll','user32.dll']){dlls[name]=call(r(iat('LoadLibraryA')),[str(name)]);assert(dlls[name]);}
  function api(name,...args) {
    if(!entries[name]){entries[name]=call(r(iat('GetProcAddress')),[dlls[/^(GetDC|GetDCEx|ReleaseDC|CreateWindowExA|DestroyWindow|ClientToScreen)$/.test(name)?'user32.dll':'gdi32.dll'],str(name)]);assert(entries[name],name);}
    return call(entries[name],args);
  }
  const W=16,H=12,bmi=alloc(40),out=alloc(4),point=alloc(8);
  function dib(bottom=false,bpp=32) {
    const dc=api('CreateCompatibleDC',0);assert(dc);
    for(let i=0;i<40;i+=4)w(bmi+i,0);
    w(bmi,40);w(bmi+4,W);w(bmi+8,bottom?H:-H);w(bmi+12,1|(bpp<<16));
    const bitmap=api('CreateDIBSection',dc,bmi,0,out,0,0);assert(bitmap);
    const old=api('SelectObject',dc,bitmap);assert(old);
    return {dc,bitmap,old,bits:r(out),bottom,bpp,stride:((W*bpp+31)>>>5)*4};
  }
  const addr=(d,x,y)=>d.bits+(d.bottom?H-1-y:y)*d.stride+x*(d.bpp/8);
  const color=(x,y,seed)=>((seed+x*0x170b+y*0x31207)&0xffffff);
  function put(d,x,y,value){const p=addr(d,x,y);for(let i=0;i<d.bpp/8;i++)e.guest_write8(p+i,value>>>(8*i));}
  function fill(d,seed=0x231547){for(let y=0;y<H;y++)for(let x=0;x<W;x++)put(d,x,y,color(x,y,seed));}
  const close=d=>{assert(api('SelectObject',d.dc,d.old));assert.equal(api('DeleteObject',d.bitmap),1);assert.equal(api('DeleteDC',d.dc),1);};
  const MAX=2147483647,MIN=-2147483648;
  const src=dib(true);fill(src,0x713927);
  const pattern=dib();fill(pattern,0x923167);
  const brush=api('CreatePatternBrush',pattern.bitmap);assert(brush);close(pattern);
  const clip=api('CreateRectRgn',1,1,14,10),hole=api('CreateRectRgn',5,4,9,8),empty=api('CreateRectRgn',0,0,0,0);
  assert(api('CombineRgn',clip,clip,hole,4));
  const readPixel=(d,x,y)=>{let v=0;for(let i=0;i<3;i++)v|=e.guest_read8(addr(d,x,y)+i)<<(8*i);return v;};
  const snapshot=d=>Array.from({length:W*H},(_,i)=>readPixel(d,i%W,Math.floor(i/W)));
  // Include every byte in the DIB allocation's first page, including unused
  // tail bytes. Expected changes are confined to complete destination pixels.
  const raw=d=>Array.from({length:4096},(_,i)=>e.guest_read8(d.bits+i));
  function rop(code,p,s,d){let value=0;for(let i=0;i<8;i++)if(code&(1<<i))value|=(i&4?p:~p)&(i&2?s:~s)&(i&1?d:~d);return value&0xffffff;}
  function state(dc){const s={};for(const name of ['GetMapMode','GetTextColor','GetBkColor','GetBkMode','GetROP2','GetStretchBltMode'])s[name]=api(name,dc);for(const name of ['GetBrushOrgEx','GetCurrentPositionEx','GetWindowOrgEx','GetViewportOrgEx']){assert(api(name,dc,point));s[name]=[r(point),r(point+4)];}return s;}
  function exercise(a,{dx=0,dy=0,width=MAX,height=MAX,sx=0,sy=0,code=0xcc,source=src.dc,clipped=false,translation=false,expectedReturn=1}={}){
    fill(a);fill(src,0x713927);const before=raw(a),expected=before.slice(),input=snapshot(source===a.dc?a:src),srcBefore=raw(src);
    const destState=state(a.dc),srcState=state(src.dc),save=api('SaveDC',a.dc);assert(save);
    const mdx=dx+(translation?3:0),mdy=dy+(translation?2:0),msx=sx,msy=sy;
    if(expectedReturn)for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const ix=x-mdx,iy=y-mdy,xx=msx+ix,yy=msy+iy;
      if(ix<0||iy<0||ix>=width||iy>=height)continue;
      if(clipped==='empty'||(clipped&&(x<1||x>=14||y<1||y>=10||(x>=5&&x<9&&y>=4&&y<8))))continue;
      if(source&&(xx<0||xx>=W||yy<0||yy>=H))continue;
      const value=rop(code,color((x-2+W)%W,(y+1)%H,0x923167),source?input[yy*W+xx]:0,readPixel(a,x,y));
      const offset=addr(a,x,y)-a.bits;for(let k=0;k<a.bpp/8;k++)expected[offset+k]=value>>>(8*k)&255;
    }
    if(process.env.BITBLT_TRACE)console.log(JSON.stringify({cases,dx,dy,width,height,sx,sy,code,source,clipped}));
    assert.equal(api('BitBlt',a.dc,dx,dy,width,height,source,sx,sy,code<<16),expectedReturn,'public result');
    assert.deepEqual(raw(a),expected,'exact pixels and all allocation tail guards');checks+=4096;
    assert.deepEqual(raw(src),srcBefore,'separate source unchanged');checks+=4096;
    assert.deepEqual(state(a.dc),destState);assert.deepEqual(state(src.dc),srcState);
    assert(api('RestoreDC',a.dc,save));assert.deepEqual(state(a.dc),destState);cases++;
  }
  for(const bpp of [32,24])for(const bottom of [false,true]){
    const a=dib(bottom,bpp);const oldBrush=api('SelectObject',a.dc,brush);assert(oldBrush);assert(api('SetBrushOrgEx',a.dc,2,-1,0));
    const sizes=[{width:8,height:6},{width:65535,height:5},{width:65536,height:5},{width:MAX,height:5},{width:5,height:MAX},{},
      {dx:-3,dy:-2,sx:1,sy:1},{dx:-MAX+8,dy:0,sx:-MAX+8,sy:0},
      {dx:0,dy:-MAX+6,sx:0,sy:-MAX+6},{dx:MAX,dy:0},{dx:MIN,dy:0},{dx:0,dy:MAX},{dx:0,dy:MIN},
      {dx:2,dy:2,sx:MAX,sy:0},{dx:2,dy:2,sx:0,sy:MAX},{dx:-10,dy:-10,sx:MAX,sy:MAX},
      {dx:MIN+2,sx:MIN+2},{dy:MIN+2,sy:MIN+2},{sx:-3,sy:-2},
      {width:8,height:6,dx:2,dy:2,sx:MAX,sy:MAX}];
    for(const clipped of [false,true,'empty']){
      assert(api('SelectClipRgn',a.dc,clipped==='empty'?empty:clipped?clip:0));
      for(const code of [0xcc,0x33,0x66,0x88,0xee,0xb8])for(const size of sizes)exercise(a,{...size,code,clipped});
      for(const code of [0,0xff,0xf0,0x5a])for(const size of sizes.slice(0,7))exercise(a,{...size,code,source:0,clipped});
      for(const [dx,dy,sx,sy]of [[3,2,1,1],[1,1,3,2],[2,3,2,1],[2,1,2,3],[-3,-2,-1,-1]])for(const code of [0xcc,0x66,0xb8])exercise(a,{dx,dy,sx,sy,code,source:a.dc,clipped});
    }
    assert(api('SelectClipRgn',a.dc,0));
    assert(api('SetViewportOrgEx',a.dc,3,2,0));exercise(a,{dx:-3,dy:-2,translation:true});assert(api('SetViewportOrgEx',a.dc,0,0,0));
    for(const options of [{source:0,expectedReturn:0},{source:0xdead,expectedReturn:0},{width:0,expectedReturn:0},{height:-1,expectedReturn:0}])exercise(a,options);
    assert(api('SelectObject',a.dc,oldBrush));close(a);
  }
  // Real public window DCs exercise independent system and app regions.
  const hwnd=api('CreateWindowExA',0,str('STATIC'),str('bounded BitBlt'),0x10000000,23,31,W,H,0,0,0x400000,0);assert(hwnd);
  w(point,0);w(point+4,0);assert(api('ClientToScreen',hwnd,point));const ox=r(point)|0,oy=r(point+4)|0;
  const screen=api('GetDC',hwnd);assert(screen);assert.equal(api('PatBlt',screen,0,0,W,H,0x00000042),1);
  const colorref=rgb=>((rgb&255)<<16)|(rgb&0xff00)|((rgb>>>16)&255);
  const solid=api('CreateSolidBrush',colorref(0x359b71));assert(solid);
  for(const system of ['none','rect','empty'])for(const app of ['none','hole','empty']){
    // GetDCEx consumes its region; create a fresh one for each acquired DC.
    const sys=system==='none'?0:api('CreateRectRgn',ox+2,oy+2,system==='empty'?ox+2:ox+12,system==='empty'?oy+2:oy+9);
    const dc=api('GetDCEx',hwnd,sys,system==='none'?0:0x80);assert(dc);
    assert(api('SelectClipRgn',dc,app==='empty'?empty:app==='hole'?clip:0));
    const old=api('SelectObject',dc,solid);assert(old);
    for(const code of [0xcc,0x33,0x66,0xb8,0xf0,0x5a,0,0xff])for(const options of [
      {width:8,height:6}, {width:MAX,height:MAX},
      {dx:-3,dy:-2,sx:1,sy:1,width:MAX,height:MAX},
      {dx:MIN+2,sx:MIN+2,width:MAX,height:MAX},
      {dx:2,dy:2,sx:MAX,sy:MAX,width:MAX,height:MAX},
      {dx:MAX,width:MAX,height:MAX},
    ]){
      const {dx=0,dy=0,sx=0,sy=0,width,height}=options;
      const source=[0xf0,0x5a,0,0xff].includes(code)?0:src.dc;
      assert.equal(api('BitBlt',screen,0,0,W,H,src.dc,0,0,0xcc0020),1);
      const before=state(dc),sourceState=state(src.dc),sourceBytes=raw(src),saved=api('SaveDC',dc);assert(saved);
      assert.equal(api('BitBlt',dc,dx,dy,width,height,source,sx,sy,code<<16),1);
      for(let y=0;y<H;y++)for(let x=0;x<W;x++){
        const ix=x-dx,iy=y-dy,xx=sx+ix,yy=sy+iy;
        const visible=system!=='empty'&&app!=='empty'&&
          (system!=='rect'||(x>=2&&x<12&&y>=2&&y<9))&&
          (app!=='hole'||(x>=1&&x<14&&y>=1&&y<10&&!(x>=5&&x<9&&y>=4&&y<8)))&&
          ix>=0&&ix<width&&iy>=0&&iy<height&&(!source||(xx>=0&&xx<W&&yy>=0&&yy<H));
        const initial=color(x,y,0x713927);
        const expected=visible?rop(code,0x359b71,source?color(xx,yy,0x713927):0,initial):initial;
        assert.equal(api('GetPixel',screen,x,y),colorref(expected),JSON.stringify({system,app,code,...options,x,y}));checks++;
      }
      assert.deepEqual(raw(src),sourceBytes);checks+=4096;
      assert.deepEqual(state(dc),before);assert.deepEqual(state(src.dc),sourceState);
      assert(api('RestoreDC',dc,saved));assert.deepEqual(state(dc),before);cases++;
    }
    assert(api('SelectObject',dc,old));assert.equal(api('ReleaseDC',hwnd,dc),1);
  }
  assert.equal(api('DeleteObject',solid),1);assert.equal(api('ReleaseDC',hwnd,screen),1);assert.equal(api('DestroyWindow',hwnd),1);
  close(src);for(const h of [brush,clip,hole,empty])assert.equal(api('DeleteObject',h),1);
  console.log(JSON.stringify({passed:true,cases,calls,checks}));
}
if(require.main===module)main().catch(e=>{console.error(e.stack);process.exitCode=1;});
module.exports={main};
