'use strict';
// WIN32.HLP 3165/6167 and 642/3057: logical destination, pixel source.
// Positive integer scales, full-height sources, and both storage orientations.
const { checkLoadPeEntry } = require('../lib/process-boot');
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),http=require('node:http'),assert=require('node:assert/strict'),crypto=require('node:crypto'),zlib=require('node:zlib');
const root=process.cwd(),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const source=String.raw`
typedef unsigned long U;typedef void* P;
#define API __declspec(dllimport) __stdcall
P API GetModuleHandleA(const char*);P API CreateWindowExA(U,const char*,const char*,U,int,int,int,int,P,P,P,P);unsigned short API RegisterClassA(P);long API DefWindowProcA(P,U,U,long);int API GetMessageA(P,P,U,U);int API TranslateMessage(P);long API DispatchMessageA(P);int API SetWindowTextA(P,const char*);P API BeginPaint(P,P);int API EndPaint(P,P);
P API CreateCompatibleDC(P);P API CreateDIBSection(P,P,U,P,P,U);P API SelectObject(P,P);int API StretchBlt(P,int,int,int,int,P,int,int,int,int,U);int API StretchDIBits(P,int,int,int,int,int,int,int,int,P,P,U,U);int API SetMapMode(P,int);int API SetWindowExtEx(P,int,int,P);int API SetViewportExtEx(P,int,int,P);int API SetViewportOrgEx(P,int,int,P);int API SetWindowOrgEx(P,int,int,P);int API SetStretchBltMode(P,int);U API GetPixel(P,int,int);
struct WC{U style;P proc;int a,b;P instance,icon,cursor,brush;const char* menu;const char* name;};struct BMI{U size;int w,h;unsigned short planes,bpp;U compression,image;int xp,yp;U used,important;};
static P dc[8],refdc[8],frame;static char report[512];static U retained[8][3140];
void num(U n,int* at){char q[12];int k=0;do{q[k++]='0'+n%10;n/=10;}while(n);while(k)report[(*at)++]=q[--k];report[(*at)++]=' ';}
P dib(P* pixels,int bottom){struct BMI b={40,32,bottom?24:-24,1,32,0,0,0,0,0,0};P d=CreateCompatibleDC(0);P bm=CreateDIBSection(d,&b,0,pixels,0,0);if(!d||!bm||!SelectObject(d,bm))return 0;for(int j=0;j<768;++j)((U*)*pixels)[j]=0x00181716;return d;}
int map(P dc,int kind,int sx,int sy,int wx,int wy,int vx,int vy){int ok=1;ok&=SetMapMode(dc,kind?8:1)!=0;if(kind){ok&=SetWindowExtEx(dc,2,3,0)!=0;ok&=SetViewportExtEx(dc,2*sx,3*sy,0)!=0;}ok&=SetWindowOrgEx(dc,wx,wy,0)!=0;ok&=SetViewportOrgEx(dc,vx,vy,0)!=0;return ok;}
long __stdcall proc(P h,U m,U w,long l){if(m==15){U ps[16];P d=BeginPaint(h,ps);for(int k=0;k<8;++k){int x=12+(k%4)*248,y=12+(k/4)*134;StretchBlt(d,x,y,96,72,dc[k],0,0,32,24,0xcc0020);StretchBlt(d,x+102,y,96,72,refdc[k],0,0,32,24,0xcc0020);}EndPaint(h,ps);return 0;}return DefWindowProcA(h,m,w,l);}
void start(void){P inst=GetModuleHandleA(0);for(int k=0;k<8;++k){int c=k%4,bottom=k/4,at=0;P bits,refbits;dc[k]=dib(&bits,bottom);refdc[k]=dib(&refbits,bottom);U src[12];struct BMI bmi={40,4,bottom?3:-3,1,32,0,48,0,0,0,0};for(int y=0;y<3;++y)for(int x=0;x<4;++x)src[(bottom?2-y:y)*4+x]=0x005a0000|(((y+1)*0x29)<<8)|((x+1)*0x17);for(int j=0;j<12;++j)retained[k][3096+j]=src[j];for(int j=0;j<10;++j)retained[k][3120+j]=((U*)&bmi)[j];
int dxs=c==2?2:c==3?3:1,dys=c==2?3:c==3?2:1,origins=c!=0,dwx=origins?2:0,dwy=origins?3:0,dvx=origins?4:0,dvy=origins?5:0;
num(k,&at);num(dc[k]!=0&&refdc[k]!=0,&at);num(map(dc[k],c!=0,dxs,dys,dwx,dwy,dvx,dvy),&at);num(SetStretchBltMode(dc[k],3)!=0,&at);num(SetStretchBltMode(refdc[k],3)!=0,&at);
num(StretchDIBits(dc[k],3,4,4,3,0,0,4,3,src,&bmi,0,0xcc0020),&at);
/* Independent MM_TEXT destination rectangle; source pixels remain 4x3. */
num(StretchDIBits(refdc[k],dvx+(3-dwx)*dxs,dvy+(4-dwy)*dys,4*dxs,3*dys,0,0,4,3,src,&bmi,0,0xcc0020),&at);
int unchanged=1;for(int j=0;j<12;++j){retained[k][3108+j]=src[j];unchanged&=src[j]==retained[k][3096+j];}num(unchanged,&at);unchanged=1;for(int j=0;j<10;++j){retained[k][3130+j]=((U*)&bmi)[j];unchanged&=((U*)&bmi)[j]==retained[k][3120+j];}num(unchanged,&at);
int logicalMismatch=0;for(int y=4;y<7;++y)for(int x=3;x<7;++x){int j=(y-4)*4+x-3;U a=GetPixel(dc[k],x,y),b=GetPixel(refdc[k],dvx+(x-dwx)*dxs,dvy+(y-dwy)*dys);retained[k][3072+j]=a;retained[k][3084+j]=b;if(a!=b)++logicalMismatch;}num(logicalMismatch,&at);
num(map(dc[k],0,1,1,0,0,0,0),&at);int bytes=0,pixels=0;for(int j=0;j<3072;++j)if(((unsigned char*)bits)[j]!=((unsigned char*)refbits)[j])++bytes;for(int y=0;y<24;++y)for(int x=0;x<32;++x){int j=y*32+x;U a=GetPixel(dc[k],x,y),b=GetPixel(refdc[k],x,y);retained[k][1536+j]=a;retained[k][2304+j]=b;if(a!=b)++pixels;}num(bytes,&at);num(pixels,&at);
num(dxs,&at);num(dys,&at);num(1,&at);num(1,&at);for(int j=0;j<768;++j){retained[k][j]=((U*)bits)[j];retained[k][j+768]=((U*)refbits)[j];}num((U)retained[k],&at);report[at]=0;
struct WC wc={0,proc,0,0,inst,0,0,(P)16,0,"StretchDIBitsMapping"};if(k==0){RegisterClassA(&wc);frame=CreateWindowExA(0,"StretchDIBitsMapping","StretchDIBits mapping",0x10c80000,12,12,1040,650,0,0,inst,0);}CreateWindowExA(0,"STATIC",report,0x50000000,12+(k%4)*248,90+(k/4)*134,244,36,frame,(P)(100+k),inst,0);}
SetWindowTextA(frame,"StretchDIBits mapping ready");U msg[12];while(GetMessageA(msg,0,0,0)>0){TranslateMessage(msg);DispatchMessageA(msg);}}
`;
function buildFixture(out){
 fs.writeFileSync(out+'/fixture.c',source);
 const libs={kernel32:['GetModuleHandleA@4'],user32:['CreateWindowExA@48','RegisterClassA@4','DefWindowProcA@16','SetWindowTextA@8','GetMessageA@16','TranslateMessage@4','DispatchMessageA@4','BeginPaint@8','EndPaint@8'],gdi32:['CreateCompatibleDC@4','CreateDIBSection@24','SelectObject@8','StretchBlt@44','StretchDIBits@52','SetMapMode@8','SetWindowExtEx@16','SetViewportExtEx@16','SetViewportOrgEx@16','SetWindowOrgEx@16','SetStretchBltMode@8','GetPixel@12']};
 for(const[dll,names]of Object.entries(libs)){fs.writeFileSync(out+'/'+dll+'.def','LIBRARY '+dll+'.dll\nEXPORTS\n'+names.join('\n')+'\n');cp.execFileSync('llvm-dlltool',['-m','i386','-k','-d',out+'/'+dll+'.def','-l',out+'/'+dll+'.lib'],{timeout:15000});}
 cp.execFileSync('clang',['--target=i686-pc-windows-msvc','-ffreestanding','-fno-stack-protector','-fno-builtin','-O1','-Wall','-Wextra','-Werror','-Wno-unused-parameter','-c',out+'/fixture.c','-o',out+'/fixture.obj'],{timeout:15000});
 cp.execFileSync('ld',['-mi386pe','--entry','_start','--subsystem','windows','--disable-dynamicbase','--no-insert-timestamp','-o',out+'/stretchdibits-mapping.exe',out+'/fixture.obj',out+'/kernel32.lib',out+'/user32.lib',out+'/gdi32.lib'],{timeout:15000});return fs.readFileSync(out+'/stretchdibits-mapping.exe');
}
async function main(out,{expectOld=false}={}){
 fs.mkdirSync(out,{recursive:true});const save=(n,v)=>fs.writeFileSync(out+'/'+n,JSON.stringify(v,null,2)+'\n');
 const runtime=require(root+'/tools/boids-current-runtime.cjs'),commit=cp.execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),files=runtime.gitFiles(commit);
 for(const n of files.keys())if(fs.existsSync(root+'/'+n))files.set(n,fs.readFileSync(root+'/'+n));
 for(const n of cp.execFileSync('git',['ls-tree','-r','--name-only',commit,'--','fonts','icons','images','style.css'],{encoding:'utf8'}).trim().split('\n').filter(Boolean))files.set(n,cp.execFileSync('git',['show',commit+':'+n],{maxBuffer:8e6}));
 const diff=()=>cp.execFileSync('git',['diff','--binary',commit,'--','src','lib','tools','host.js','index.html'],{maxBuffer:24e6});const patch=diff();fs.writeFileSync(out+'/runtime.diff',patch);
 const wasm=process.env.STRETCHDIBITS_MAPPING_WASM?fs.readFileSync(process.env.STRETCHDIBITS_MAPPING_WASM):runtime.compile(files),pe=process.env.STRETCHDIBITS_MAPPING_PE?fs.readFileSync(process.env.STRETCHDIBITS_MAPPING_PE):buildFixture(out);fs.writeFileSync(out+'/tested.wasm.gz',zlib.gzipSync(wasm));fs.writeFileSync(out+'/stretchdibits-mapping.exe',pe);files.set('build/wine-assembly.wasm',wasm);files.set('stretchdibits-mapping.exe',pe);
 save('runtime.json',{commit,expectOld,moduleSHA256:sha(wasm),peSHA256:sha(pe),testSHA256:sha(fs.readFileSync(__filename)),files:[...files].map(([name,b])=>({name,size:b.length,sha256:sha(b)}))});assert(patch.equals(diff()),'runtime changed during compile');
 const transient=require(root+'/tools/browser-transients.cjs').create(),logs=[],pending=[],workers=[];let display,browser,wait,server;
 try{
 server=http.createServer((req,res)=>{const n=new URL(req.url,'http://local').pathname.slice(1)||'index.html',b=files.get(n);res.setHeader('Cross-Origin-Opener-Policy','same-origin');res.setHeader('Cross-Origin-Embedder-Policy','require-corp');res.setHeader('Content-Type',n.endsWith('.js')?'text/javascript':n.endsWith('.html')?'text/html':n.endsWith('.css')?'text/css':n.endsWith('.wasm')?'application/wasm':'application/octet-stream');res.statusCode=b?200:404;res.end(b||'missing');});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 display=await require(root+'/tools/gltron-headful-display.cjs').start(out);
 browser=await require('puppeteer').launch({headless:false,defaultViewport:{width:1050,height:1050},env:transient.env(display.env),userDataDir:transient.profile,executablePath:'/opt/google/chrome/chrome',args:[...transient.args,'--no-sandbox','--disable-dev-shm-usage','--disable-component-update','--disable-background-networking'],protocolTimeout:45000});wait=transient.watch(browser.process());browser.process().stdout?.resume();browser.process().stderr?.resume();
 save('browser-version.json',{version:await browser.version()});const page=await browser.newPage();page.on('console',m=>logs.push(m.text()));page.on('pageerror',e=>logs.push(String(e)));
 page.on('workercreated',w=>{const row={url:w.url(),modules:[]};workers.push(row);const c=w.client;c.on('Debugger.scriptParsed',v=>{if(v.scriptLanguage==='WebAssembly'||v.url.startsWith('wasm://'))pending.push(c.send('Debugger.getScriptSource',{scriptId:v.scriptId}).then(r=>row.modules.push(sha(Buffer.from(r.bytecode,'base64')))));});pending.push(c.send('Debugger.enable'));});
 await page.evaluateOnNewDocument(()=>localStorage.setItem('wine-assembly.threads','1'));await page.goto('http://127.0.0.1:'+server.address().port+'/?debug&threads&no-log');await page.waitForFunction(()=>typeof WineAssembly==='function');
 await page.evaluate(async()=>{const c=document.createElement('canvas');c.width=1000;c.height=1000;c.style='position:fixed;left:0;top:0;z-index:99999;width:1000px;height:1000px;max-width:none;max-height:none;border:0;padding:0';document.body.append(c);window.stretchDIBitsMappingHost=new WineAssembly();stretchDIBitsMappingHost.renderer=new Win98Renderer(c);await stretchDIBitsMappingHost.init(c);if(!stretchDIBitsMappingHost.guestWorker)throw Error('production Worker required');await stretchDIBitsMappingHost.loadExe('/stretchdibits-mapping.exe');stretchDIBitsMappingHost.run();});
 await page.waitForFunction(()=>Object.values(stretchDIBitsMappingHost.renderer.windows).some(w=>w.title==='StretchDIBits mapping ready'),{timeout:20000});await new Promise(r=>setTimeout(r,300));assert(!logs.some(s=>/UNKNOWN/.test(s)),'UNKNOWN closes scope');
 const s=await page.evaluate(()=>{const encode=a=>{let s='';for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));return btoa(s);};const h=stretchDIBitsMappingHost,r=h.renderer,w=Object.values(r.windows).find(w=>w.title==='StretchDIBits mapping ready'),p=w._backCanvas._waCanonicalPresentation;return{reports:Array.from({length:8},(_,k)=>Object.values(r.windows).find(v=>v.isChild&&v.x===12+(k%4)*248&&v.y===90+Math.floor(k/4)*134)?.title),gdi:p?{sharedGuestStorage:p.surface.storage.buffer===h.memory.buffer,pixels:encode(p.surface.rgbaRect(0,0,w.w,w.h))}:null,pixels:encode(w._backCanvas.getContext('2d').getImageData(0,0,w.w,w.h).data),width:w.w,height:w.h,frame:{x:w.x,y:w.y},canvas:r.canvas.getBoundingClientRect().toJSON()};});save('public.json',s.reports);assert(s.gdi?.sharedGuestStorage);s.dibs=await page.evaluate(reports=>reports.map(v=>{const addr=Number(v.trim().split(' ').at(-1)),b=new Uint8Array(stretchDIBitsMappingHost.memory.buffer,addr-0x400000+0x12000,12560);let text='';for(const c of b)text+=String.fromCharCode(c);return btoa(text);}),s.reports);
 const pix=Buffer.from(s.pixels,'base64'),gd=Buffer.from(s.gdi.pixels,'base64'),surfaces=[],checks=[];
 function crop(x,y,w,h){const b=Buffer.alloc(w*h*4);for(let r=0;r<h;++r){const at=((y+r)*s.width+x)*4;pix.copy(b,r*w*4,at,at+w*4);assert(pix.subarray(at,at+w*4).equals(gd.subarray(at,at+w*4)),'GDI/backcanvas');}surfaces.push({x,y,w,h,bytes:b});return b;}



 for(let k=0;k<8;++k){const c=k%4,broken=expectOld&&c>=2,nums=s.reports[k].trim().split(/\s+/).map(Number),bottom=k>=4;
  assert.deepEqual(nums.slice(0,9),[k,1,1,1,1,3,3,1,1],'public mapping/stretch returns and source preservation '+k);
  assert.equal(nums[9]===0,!broken,'logical GetPixel comparison '+k);assert.equal(nums[10],1,'reset MM_TEXT '+k);
  assert.equal(nums[11]===0,!broken,'whole 3072-byte DIB comparison '+k);assert.equal(nums[12]===0,!broken,'all 768 public GetPixel returns '+k);
  const scales=[[1,1,1,1],[1,1,1,1],[2,3,1,1],[3,2,1,1]][c];assert.deepEqual(nums.slice(13,17),scales,'destination scales; source pixel extents unchanged '+k);
  const retained=Buffer.from(s.dibs[k],'base64');assert.equal(retained.length,12560);fs.writeFileSync(out+'/dib-'+k+'.bin',retained);const actual=retained.subarray(0,3072),reference=retained.subarray(3072,6144);assert.equal(actual.equals(reference),!broken);assert.equal(actual.reduce((n,v,i)=>n+(v!==reference[i]),0),nums[11]);
  for(let y=0;y<24;++y)for(let x=0;x<32;++x){const row=bottom?23-y:y,at=(row*32+x)*4;for(const [dib,off]of [[actual,6144],[reference,9216]]){const color=(dib[at]<<16)|(dib[at+1]<<8)|dib[at+2];assert.equal(retained.readUInt32LE(off+(y*32+x)*4),color>>>0,'individual public GetPixel vs whole DIB '+k);}}
  let logicalMismatch=0;for(let j=0;j<12;++j)logicalMismatch+=retained.readUInt32LE(12288+j*4)!==retained.readUInt32LE(12336+j*4);assert.equal(logicalMismatch,nums[9]);
  assert(retained.subarray(12384,12432).equals(retained.subarray(12432,12480)),'source byte preservation '+k);assert(retained.subarray(12480,12520).equals(retained.subarray(12520,12560)),'BITMAPINFO preservation '+k);
  const [dx,dy,xs,ys]=[[3,4,1,1],[5,6,1,1],[6,8,2,3],[7,7,3,2]][c],literal=Buffer.alloc(3072);
  for(let y=0;y<24;++y)for(let x=0;x<32;++x){const inside=x>=dx&&x<dx+4*xs&&y>=dy&&y<dy+3*ys,sx=Math.floor((x-dx)/xs),sy=Math.floor((y-dy)/ys);literal.writeUInt32LE(inside?(0x005a0000|(((sy+1)*0x29)<<8)|((sx+1)*0x17)):0x00181716,((bottom?23-y:y)*32+x)*4);}
  assert(reference.equals(literal),'independent MM_TEXT reference equals literal whole DIB '+k);fs.writeFileSync(out+'/literal-'+k+'.bin',literal);
  for(let y=0;y<3;++y)for(let x=0;x<4;++x)assert.equal(retained.readUInt32LE(12384+((bottom?2-y:y)*4+x)*4),(0x005a0000|(((y+1)*0x29)<<8)|((x+1)*0x17))>>>0,'literal source '+k);
  const x=15+(k%4)*248,y=35+Math.floor(k/4)*134,a=crop(x,y,96,72),ref=crop(x+102,y,96,72);assert.equal(a.equals(ref),!broken,'physical destination/reference panels '+k);
  checks.push({k,config:c,bottomUp:bottom,scales,publicReturns:nums,wholeDIBMismatchBytes:nums[11],publicPixelMismatches:nums[12],logicalPixelMismatches:nums[9],sourceUnchanged:true,visibleEqual:a.equals(ref),actualSHA256:sha(a),referenceSHA256:sha(ref)});
 }
 save('checks.json',checks);
 const compositeBytes=await page.screenshot(),raw=cp.execFileSync('xwd',['-root','-silent'],{env:display.env,timeout:3000,maxBuffer:16e6}),encoded=require(root+'/tools/browser-transients.cjs').encodeXwd(raw);fs.writeFileSync(out+'/desktop.png',encoded.png);fs.writeFileSync(out+'/composited.png',compositeBytes);
 const{PNG}=require('pngjs'),composite=PNG.sync.read(compositeBytes),desktop=PNG.sync.read(encoded.png),match=(png,v,ox,oy)=>{const x=Math.round(ox+v.x),y=Math.round(oy+v.y);if(x<0||y<0||x+v.w>png.width||y+v.h>png.height)return false;for(let r=0;r<v.h;++r)if(!png.data.subarray(((y+r)*png.width+x)*4,((y+r)*png.width+x+v.w)*4).equals(v.bytes.subarray(r*v.w*4,(r+1)*v.w*4)))return false;return true;};assert(surfaces.every(v=>match(composite,v,s.canvas.x+s.frame.x,s.canvas.y+s.frame.y)),'compositor exact');
 let origin=null;const v=surfaces[1],needle=v.bytes.subarray(24*v.w*4,25*v.w*4);for(let at=desktop.data.indexOf(needle);at>=0;at=desktop.data.indexOf(needle,at+1)){if(at%4)continue;const ox=at/4%desktop.width-v.x,oy=Math.floor(at/4/desktop.width)-v.y-24;if(surfaces.every(v=>match(desktop,v,ox,oy))){origin={x:ox,y:oy};break;}}assert(origin,'native desktop all16 panels exact');
 const cpu=page.workers().find(w=>/\/guest-worker\.js(?:\?|$)/.test(w.url()));assert(cpu);const cpuState=await cpu.evaluate(()=>{const names=['get_eip','get_esp','get_ebp','get_eax','get_ebx','get_ecx','get_edx','get_esi','get_edi','get_flag_op','get_flag_a','get_flag_b','get_flag_res','get_flag_sign_shift','get_sreg_ds','get_sreg_es','get_sreg_ss','get_sreg_cs','get_fs_base'];return {memoryBytes:memory.buffer.byteLength,registers:Object.fromEntries(names.map(n=>[n,instance.exports[n]()>>>0]))};});save('cpu-state.json',cpuState);assert.equal(cpuState.memoryBytes,536870912);assert.equal(Object.keys(cpuState.registers).length,19);await Promise.all(pending);save('workers.json',workers);assert(workers.some(w=>w.modules.includes(sha(wasm))));assert(workers.every(w=>w.modules.every(h=>h===sha(wasm))));assert(patch.equals(diff()),'runtime changed during run');save('assertions.json',{expectOld,cases:8,physicalOldFailures:expectOld?4:0,wholeIndependentPublicRaster:true,fourPlanes:true,origin,productionCPU512MB19regsDebuggerLoadedSHA:true});if(expectOld)process.exitCode=1;assert(!logs.some(s=>/UNKNOWN/.test(s)),'UNKNOWN closes scope');console.log(expectOld?'FAIL':'PASS',expectOld?'physical preedit 4 StretchDIBits mapping failures, 4 identity controls':'8 StretchDIBits destination mapping cases',sha(wasm));
 }finally{save('browser.log.json',logs);await Promise.allSettled(pending);if(browser){await browser.close();save('browser-wait.json',await wait);}if(server)await new Promise(r=>server.close(r));save('deferred-transients.json',{root:transient.root,downloads:transient.downloads});if(display)await display.close();}
}
// One ordinary bottom-up 24bpp upload through the production x86 public
// thunks. The literal whole destination is independent of the DIB decoder.
async function publicPaddedColor(){
 const {bootRenderHarness}=require('./render-helper');
 const {makeFixture,iat}=require('../tools/kernel32-native-fixture');
 const wasm=process.env.STRETCHDIBITS_PADDED_MODULE
  ?fs.readFileSync(process.env.STRETCHDIBITS_PADDED_MODULE):require('./compile-src').compileSrcWasm();
 const {exports:e,memory}=await bootRenderHarness({prebuiltModule:new WebAssembly.Module(wasm),width:5,height:4});
 const pe=makeFixture();new Uint8Array(memory.buffer).set(pe,e.get_staging());
 assert(checkLoadPeEntry(e.load_pe(pe.length)));e.set_api_log(0);
 const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);return p;};
 const w=(p,v)=>e.guest_write32(p,v),r=p=>e.guest_read32(p)>>>0;
 const put=(p,b)=>b.forEach((v,i)=>e.guest_write8(p+i,v));
 const read=(p,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(p+i)));
 const str=s=>{const b=Buffer.from(s+'\0'),p=alloc(b.length);put(p,b);return p;};
 const stack=alloc(4096)+2048,entries={};let calls=0;
 function call(entry,args){
  w(stack-4,0x1234abcd);w(stack,0);args.forEach((v,i)=>w(stack+4+i*4,v));
  w(stack+4+args.length*4,0xabcd1234);
  e.set_esp(stack);e.clear_yield();e.set_eip(entry);
  for(let i=0;i<64&&e.get_eip();i++)e.run(64);
  assert.equal(e.get_eip(),0,'bounded public thunk returned');
  assert.equal(e.get_esp()>>>0,stack+4+args.length*4,'stdcall cleanup');
  assert.equal(r(stack-4),0x1234abcd);assert.equal(r(stack+4+args.length*4),0xabcd1234);
  assert.deepEqual(args.map((_,i)=>r(stack+4+i*4)),args.map(v=>v>>>0),'argument frame preserved');
  calls++;return e.get_eax()>>>0;
 }
 const dll=call(r(iat('LoadLibraryA')),[str('gdi32.dll')]);assert(dll);
 function api(name,...args){
  if(!entries[name]){entries[name]=call(r(iat('GetProcAddress')),[dll,str(name)]);assert(entries[name],name);}
  return call(entries[name],args);
 }
 const bmi=alloc(40),out=alloc(4),source=alloc(24);
 for(let i=0;i<40;i+=4)w(bmi+i,0);
 w(bmi,40);w(bmi+4,5);w(bmi+8,-4);w(bmi+12,1|(32<<16));
 const dc=api('CreateCompatibleDC',0);assert(dc);
 const bitmap=api('CreateDIBSection',dc,bmi,0,out,0,0);assert(bitmap);
 const old=api('SelectObject',dc,bitmap);assert(old);const bits=r(out);assert(bits);
 const U=0x7b395173,A=0x00112233,B=0x00445566,C=0x00778899;
 const D=0x009abcde,E=0x002468ac,F=0x00e1b357;
 for(let i=0;i<20;i++)w(bits+i*4,U);
 // Physical bottom row D/E/F first; 9 BGR bytes + 3 poison padding
 // bytes per DWORD-aligned row. Picture top row is A/B/C.
 const sourceBytes=Buffer.from([
  0xde,0xbc,0x9a,0xac,0x68,0x24,0x57,0xb3,0xe1,0xa5,0xb6,0xc7,
  0x33,0x22,0x11,0x66,0x55,0x44,0x99,0x88,0x77,0xd8,0xe9,0xfa,
 ]);
 put(source,sourceBytes);w(bmi+4,3);w(bmi+8,2);w(bmi+12,1|(24<<16));w(bmi+20,24);
 const header=read(bmi,40);
 assert.equal(api('StretchDIBits',dc,1,1,3,2,0,0,3,2,source,bmi,0,0x00cc0020),2,'two uploaded scanlines');
 const expected=Buffer.alloc(80);
 [U,U,U,U,U,
  U,A,B,C,U,
  U,D,E,F,U,
  U,U,U,U,U].forEach((v,i)=>expected.writeUInt32LE(v,i*4));
 const actual=read(bits,80);
 assert.deepEqual(actual,expected,'all six colors/orientation and fourteen untouched perimeter pixels');
 assert.deepEqual(read(source,24),sourceBytes,'source colors and padding preserved');
 assert.deepEqual(read(bmi,40),header,'BITMAPINFOHEADER preserved');
 assert(api('SelectObject',dc,old));assert.equal(api('DeleteObject',bitmap),1);assert.equal(api('DeleteDC',dc),1);
 const result={passed:true,control:'padded-color-rows-public',cases:1,calls,moduleSHA256:sha(wasm),destinationHex:actual.toString('hex'),sourceHex:sourceBytes.toString('hex'),destinationBytes:80,sourceBytes:24,uploadedPixels:6,preservedPixels:14};
 console.log(JSON.stringify(result));return result;
}
if(require.main===module){
 (async()=>{
  await publicPaddedColor();
  if(process.argv.includes('--padded-color-only'))return;
  assert(process.argv[2],'evidence output directory required');
  await main(path.resolve(process.argv[2]),{expectOld:process.argv.includes('--expect-old')});
 })().catch(e=>{console.error(e.stack);process.exitCode=1;});
}
module.exports={buildFixture,main,publicPaddedColor};
