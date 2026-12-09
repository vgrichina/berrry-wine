'use strict';
// Public PE fixture: no private tooltip state or test-only wndproc exports.
// Microsoft WIN32.HLP TOOLINFO / TTM_GETTOOLINFO / ENUMTOOLS / GETCURRENTTOOL,
// mirrored at techshelps.github.io/Win32/html/{3cq6jv,1rkm7u,1sky01,ixqrke}.htm.
// V1=40 (4.0), V2=44 (4.70), V3=48 (6.0), per Microsoft's
// https://learn.microsoft.com/windows/win32/controls/common-control-versions .
// Bounded structure output and rejected cbSize values are asserted below;
// text/callback/show behavior remains covered by test-tooltip.js.
// Reserved V3 storage is initialized to NULL.
const { checkLoadPeEntry } = require('../lib/process-boot');
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),http=require('node:http'),assert=require('node:assert/strict'),crypto=require('node:crypto'),zlib=require('node:zlib');
const root=path.resolve(__dirname,'..'),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const cases=[];
for(const stored of [40,44,48])for(const size of [40,44,48])for(const msg of [0x408,0x40e,0x40f])cases.push({stored,size,msg,index:0,missing:0,empty:0,ok:1});
for(const size of [40,44,48])for(const c of [{msg:0x408,missing:1},{msg:0x40e,index:1},{msg:0x40e,index:-1},{msg:0x40e,index:2147483647},{msg:0x40f,empty:1}])cases.push({stored:48,size,index:0,missing:0,empty:0,ok:0,...c});
const source=String.raw`
typedef unsigned long U;typedef void* P;
#define API __declspec(dllimport) __stdcall
P API GetModuleHandleA(const char*);P API CreateWindowExA(U,const char*,const char*,U,int,int,int,int,P,P,P,P);
unsigned short API RegisterClassA(const void*);long API DefWindowProcA(P,U,U,long);int API SetWindowTextA(P,const char*);int API DestroyWindow(P);
long API SendMessageA(P,U,U,long);int API GetMessageA(P,P,U,U);int API TranslateMessage(P);long API DispatchMessageA(P);P API GetDC(P);int API ReleaseDC(P,P);int API FillRect(P,const void*,P);
struct WC{U style;P proc;int cex,wex;P instance,icon,cursor,brush;const char* menu;const char* name;};
struct Case{int stored,size,msg,index,missing,empty,ok;};static struct Case cases[]=CASES;
static P frame,tip,status;static int stage=-1;static char report[1000];static U input[12],buf[24],before[24],unrelated[16];
void num(U n,int*at){char b[12];int k=0;do{b[k++]='0'+n%10;n/=10;}while(n);while(k)report[(*at)++]=b[--k];report[(*at)++]=' ';}
void paint(int x,U* ti,int a,int b,int c,int d){P dc=GetDC(frame);int r[4]={x,60,x+240,220};FillRect(dc,r,(P)16);r[0]=x+ti[4];r[1]=60+ti[5];r[2]=x+ti[6];r[3]=60+ti[7];FillRect(dc,r,(P)7);int bits[4]={a,b,c,d};for(int j=0;j<4;j++){r[0]=x+8;r[1]=160+j*12;r[2]=x+8+(bits[j]?210:35);r[3]=168+j*12;FillRect(dc,r,(P)7);}ReleaseDC(frame,dc);}
void query(void){++stage;if(stage>=42)return;struct Case c=cases[stage];if(tip)DestroyWindow(tip);tip=CreateWindowExA(0,"tooltips_class32","",0,0,0,0,0,frame,0,GetModuleHandleA(0),0);
 for(int j=0;j<12;j++)input[j]=0;input[0]=c.stored;input[2]=(U)frame;input[3]=37;input[4]=23;input[5]=17;input[6]=147;input[7]=79;input[10]=c.stored>=44?0x12345678:0;
 if(!c.empty){SendMessageA(tip,0x404,0,(long)input);U msg[7]={(U)frame,0x200,0,(30<<16)|30,0,30,30};SendMessageA(tip,0x407,0,(long)msg);}
 for(int j=0;j<24;j++)buf[j]=0xa5a5a5a5;U* ti=buf+4;for(int j=0;j<c.size/4;j++)ti[j]=0;ti[0]=c.size;ti[2]=(U)frame;ti[3]=c.missing?999:37;for(int j=0;j<24;j++)before[j]=buf[j];for(int j=0;j<16;j++)unrelated[j]=0x81818181+j;
 int ok=SendMessageA(tip,c.msg,c.index,(long)ti),guards=1,unchanged=1,other=1,fields=1;for(int j=0;j<24;j++)if((j<4||j>=4+c.size/4)&&buf[j]!=before[j])guards=0;for(int j=0;j<24;j++)if(buf[j]!=before[j])unchanged=0;for(int j=0;j<16;j++)if(unrelated[j]!=0x81818181+j)other=0;
 for(int j=1;j<c.size/4;j++)if(ti[j]!=input[j])fields=0;int good=(ok==c.ok)&&guards&&other&&ti[0]==c.size&&(c.ok?fields:unchanged);
 U expected[12];for(int j=0;j<12;j++)expected[j]=c.ok?input[j]:before[4+j];expected[0]=c.size;
 paint(15,ti,guards,ti[0]==c.size,other,good);paint(400,expected,1,1,1,1);
 int at=0;num(stage,&at);num(ok,&at);num(guards,&at);num(ti[0],&at);num(other,&at);num(fields,&at);num(unchanged,&at);num(good,&at);for(int j=0;j<12;j++)num(ti[j],&at);report[at]=0;SetWindowTextA(status,report);
}
void start(void){P i=GetModuleHandleA(0);struct WC wc={0,DefWindowProcA,0,0,0,0,0,(P)16,0,"ToolInfoSize"};wc.instance=i;RegisterClassA(&wc);frame=CreateWindowExA(0,"ToolInfoSize","TOOLINFO bounded output",0x10cf0000,30,30,900,400,0,0,i,0);status=CreateWindowExA(0,"STATIC","ready",0x50000000,15,260,860,100,frame,(P)20,i,0);U msg[12];while(GetMessageA(msg,0,0,0)>0){if(msg[1]==0x100&&msg[2]==0x75){query();continue;}TranslateMessage(msg);DispatchMessageA(msg);}}
`;
function fixture(out){
 fs.writeFileSync(out+'/fixture.c','#define CASES {'+cases.map(c=>'{'+[c.stored,c.size,c.msg,c.index,c.missing,c.empty,c.ok]+'}').join(',')+'}\n'+source);
 for(const [dll,names]of Object.entries({kernel32:['GetModuleHandleA@4'],user32:['CreateWindowExA@48','RegisterClassA@4','DefWindowProcA@16','SetWindowTextA@8','DestroyWindow@4','SendMessageA@16','GetMessageA@16','TranslateMessage@4','DispatchMessageA@4','GetDC@4','ReleaseDC@8','FillRect@12']})){
 fs.writeFileSync(out+'/'+dll+'.def','LIBRARY '+dll+'.dll\nEXPORTS\n'+names.join('\n')+'\n');cp.execFileSync('llvm-dlltool',['-m','i386','-k','-d',out+'/'+dll+'.def','-l',out+'/'+dll+'.lib']);}
 cp.execFileSync('clang',['--target=i686-pc-windows-msvc','-ffreestanding','-fno-stack-protector','-fno-builtin','-O1','-c',out+'/fixture.c','-o',out+'/fixture.obj']);
 cp.execFileSync('ld',['-mi386pe','--entry','_start','--subsystem','windows','--disable-dynamicbase','--no-insert-timestamp','-o',out+'/toolinfo-size.exe',out+'/fixture.obj',out+'/kernel32.lib',out+'/user32.lib']);return fs.readFileSync(out+'/toolinfo-size.exe');
}
async function main(out,{expectOld=false}={}){
 fs.mkdirSync(out,{recursive:true});const save=(n,v)=>fs.writeFileSync(out+'/'+n,JSON.stringify(v,null,2)+'\n'),pause=ms=>new Promise(r=>setTimeout(r,ms));
 const runtime=require(root+'/tools/boids-current-runtime.cjs'),commit=cp.execFileSync('git',['rev-parse','HEAD']).toString().trim(),files=runtime.gitFiles(commit);
 for(const n of files.keys())if(fs.existsSync(root+'/'+n))files.set(n,fs.readFileSync(root+'/'+n));
 for(const n of cp.execFileSync('git',['ls-tree','-r','--name-only',commit,'--','fonts','icons','images','style.css']).toString().trim().split('\n').filter(Boolean))files.set(n,cp.execFileSync('git',['show',commit+':'+n],{maxBuffer:8e6}));
 const wasm=process.env.TOOLINFO_WASM?fs.readFileSync(process.env.TOOLINFO_WASM):runtime.compile(files),pe=fixture(out);fs.writeFileSync(out+'/tested.wasm.gz',zlib.gzipSync(wasm));files.set('build/wine-assembly.wasm',wasm);files.set('toolinfo-size.exe',pe);
 fs.writeFileSync(out+'/runtime.diff',cp.execFileSync('git',['diff','--binary','HEAD','--','src','lib','tools','index.html','host.js'],{maxBuffer:32e6}));
 save('runtime.json',{commit,moduleSHA256:sha(wasm),peSHA256:sha(pe),testSHA256:sha(fs.readFileSync(__filename)),cases,files:[...files].map(([name,b])=>({name,size:b.length,sha256:sha(b)}))});
 // Keep Chromium's Unix socket path short while using disk-backed storage.
 const transient=require(root+'/tools/browser-transients.cjs').create({directory:'/tmp'}),logs=[],pending=[],workers=[],states=[],failures=[];let display,browser,wait,server,closedUnknown=false;
 try{
 server=http.createServer((req,res)=>{const n=new URL(req.url,'http://local').pathname.slice(1)||'index.html',b=files.get(n);res.setHeader('Cross-Origin-Opener-Policy','same-origin');res.setHeader('Cross-Origin-Embedder-Policy','require-corp');res.setHeader('Content-Type',n.endsWith('.js')?'text/javascript':n.endsWith('.html')?'text/html':n.endsWith('.css')?'text/css':n.endsWith('.wasm')?'application/wasm':'application/octet-stream');res.statusCode=b?200:404;res.end(b||'missing');});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 display=await require(root+'/tools/gltron-headful-display.cjs').start(out);
 browser=await require(root+'/node_modules/puppeteer').launch({headless:false,ignoreDefaultArgs:['about:blank'],defaultViewport:{width:1150,height:800},env:transient.env(display.env),userDataDir:transient.profile,executablePath:'/opt/google/chrome/chrome',args:[...transient.args,'--app=http://127.0.0.1:'+server.address().port+'/?debug&threads&no-log','--window-size=1250,980','--no-sandbox','--disable-dev-shm-usage','--disable-component-update','--disable-background-networking'],protocolTimeout:30000});wait=transient.watch(browser.process());browser.process().stdout?.resume();browser.process().stderr?.resume();save('browser-version.json',{version:await browser.version()});
 const pages=await browser.pages();assert.equal(pages.length,1);const [page]=pages;page.on('console',m=>logs.push(m.text()));page.on('pageerror',e=>logs.push(String(e)));
 page.on('workercreated',w=>{const row={url:w.url(),modules:[]};workers.push(row);const c=w.client;c.on('Debugger.scriptParsed',v=>{if(v.scriptLanguage==='WebAssembly'||v.url.startsWith('wasm://'))pending.push(c.send('Debugger.getScriptSource',{scriptId:v.scriptId}).then(r=>row.modules.push(sha(Buffer.from(r.bytecode,'base64')))));});pending.push(c.send('Debugger.enable'));});
 await page.evaluateOnNewDocument(()=>localStorage.setItem('wine-assembly.threads','1'));await page.goto('http://127.0.0.1:'+server.address().port+'/?debug&threads&no-log');await page.waitForFunction(()=>typeof WineAssembly==='function');
 await page.evaluate(async()=>{const c=document.createElement('canvas');c.width=1120;c.height=650;c.style='position:fixed;left:0;top:0;z-index:99999;width:1120px;height:650px;max-width:none;max-height:none;border:0;padding:0';document.body.append(c);window.toolHost=new WineAssembly();toolHost.renderer=new Win98Renderer(c);await toolHost.init(c);if(!toolHost.guestWorker)throw Error('production Worker required');await toolHost.loadExe('/toolinfo-size.exe');toolHost.run();});
 await page.waitForFunction(()=>Object.values(toolHost.renderer.windows).some(w=>w.title==='ready'),{timeout:15000});await page.evaluate(()=>{browserInput.wireCanvasInput(toolHost.renderer.canvas,toolHost.renderer,{runningApps:[{wine:toolHost}],debugMode:true});toolHost.renderer.canvas.focus();});
 const native=args=>cp.execFileSync('xdotool',args,{env:display.env,timeout:5000}),wins=native(['search','--onlyvisible','--pid',String(browser.process().pid),'--class','chrome']).toString().trim().split(/\s+/);assert.equal(wins.length,1);native(['windowactivate','--sync',wins[0]]);save('native-input.json',{route:'private display XTEST F6 -> production canvas -> PE public SendMessageA',window:wins[0],browserPID:browser.process().pid});
 async function checkpoint(label){const cpu=page.workers().find(w=>/\/guest-worker\.js(?:\?|$)/.test(w.url()));assert(cpu);const state=await cpu.evaluate(()=>{const names=['get_eip','get_esp','get_ebp','get_eax','get_ebx','get_ecx','get_edx','get_esi','get_edi','get_flag_op','get_flag_a','get_flag_b','get_flag_res','get_flag_sign_shift','get_sreg_ds','get_sreg_es','get_sreg_ss','get_sreg_cs','get_fs_base'];return {memoryBytes:memory.buffer.byteLength,registers:Object.fromEntries(names.map(n=>[n,instance.exports[n]()>>>0]))};});assert.equal(state.memoryBytes,536870912);assert.equal(Object.keys(state.registers).length,19);save('cpu-'+label+'.json',state);await Promise.all(pending);save('workers.json',workers);assert(workers.some(w=>w.modules.includes(sha(wasm))));assert(workers.every(w=>w.modules.every(h=>h===sha(wasm))));}
 await checkpoint('initial');
 for(let stage=0;stage<cases.length;stage++){
 native(['key','--clearmodifiers','F6']);try{await page.waitForFunction(stage=>Object.values(toolHost.renderer.windows).some(w=>w.isChild&&w.x===15&&w.y===260&&Number(w.title.split(' ')[0])===stage),{timeout:7000},stage);}catch(e){closedUnknown=true;save('closed-unknown.json',{stage,error:String(e),noReplay:true});throw e;}
 await pause(100);const s=await page.evaluate(()=>{const h=toolHost,frame=Object.values(h.renderer.windows).find(w=>w.title==='TOOLINFO bounded output'),p=frame._backCanvas._waCanonicalPresentation;return {frame:{x:frame.x,y:frame.y,w:frame.w,h:frame.h,pixels:Array.from(frame._backCanvas.getContext('2d').getImageData(0,0,frame.w,frame.h).data),gdi:p?{shared:p.surface.storage.buffer===h.memory.buffer,pixels:Array.from(p.surface.rgbaRect(0,0,frame.w,frame.h))}:null},report:Object.values(h.renderer.windows).find(w=>w.isChild&&w.x===15&&w.y===260)?.title};});
 const got=s.report.trim().split(/\s+/).map(Number);s.stage=stage;s.case=cases[stage];s.got=got;s.publicPass=got[7]===1;const p=s.frame;assert(p.gdi?.shared);assert(Buffer.from(p.gdi.pixels).equals(Buffer.from(p.pixels)),'canonical shared GDI/backing');delete p.gdi;
 const crop=(x,y,w,h)=>{const b=Buffer.alloc(w*h*4),pix=Buffer.from(p.pixels);for(let row=0;row<h;++row)pix.copy(b,row*w*4,((y+row)*p.w+x)*4,((y+row)*p.w+x+w)*4);return {x:p.x+x,y:p.y+y,w,h,bytes:b};};
 const surfaces=[crop(21,86,240,160),crop(406,86,240,160)];s.consumerPair=surfaces[0].bytes.equals(surfaces[1].bytes);
 const compositeBytes=await page.screenshot(),encoded=require(root+'/tools/browser-transients.cjs').encodeXwd(cp.execFileSync('xwd',['-root','-silent'],{env:display.env,timeout:3000,maxBuffer:16e6})),{PNG}=require(root+'/node_modules/pngjs'),composite=PNG.sync.read(compositeBytes),desktop=PNG.sync.read(encoded.png),g=await page.evaluate(()=>toolHost.renderer.canvas.getBoundingClientRect().toJSON());
 const match=(png,v,ox,oy)=>{const x=Math.round(ox+v.x),y=Math.round(oy+v.y);if(x<0||y<0||x+v.w>png.width||y+v.h>png.height)return false;for(let row=0;row<v.h;++row)if(!png.data.subarray(((y+row)*png.width+x)*4,((y+row)*png.width+x+v.w)*4).equals(v.bytes.subarray(row*v.w*4,(row+1)*v.w*4)))return false;return true;};
 assert(surfaces.every(v=>match(composite,v,g.x,g.y)),'compositor exact geometry');const first=surfaces[1],needle=first.bytes.subarray(24*first.w*4,25*first.w*4);let origin=null;
 for(let at=desktop.data.indexOf(needle);at>=0;at=desktop.data.indexOf(needle,at+1)){if(at%4)continue;const x=at/4%desktop.width-first.x,y=Math.floor(at/4/desktop.width)-first.y-24;if(surfaces.every(v=>match(desktop,v,x,y))){origin={x,y};break;}}
 assert(origin,'native desktop exact geometry');s.fourPlanes={sharedGDI:true,backing:true,compositor:true,nativeDesktop:true,origin};s.surfaces=surfaces.map(({bytes,...v})=>({...v,sha256:sha(bytes)}));delete p.pixels;states.push(s);save('states.json',states);if([0,3,6,26,41].includes(stage))fs.writeFileSync(out+'/stage-'+stage+'-desktop.png',encoded.png);if(!s.publicPass||!s.consumerPair)failures.push({stage,got,consumerPair:s.consumerPair});
 }
 await checkpoint('final');save('assertions.json',{expectOld,failures,states:states.length,productionBrowserCPU:true,allFourPlanes:states.every(s=>s.fourPlanes.nativeDesktop)});
 if(expectOld){assert(states.some(s=>!s.publicPass&&!s.consumerPair&&s.got[2]===0),'physical preedit bounded-output oldFAIL');console.log('PASS physical preedit oldFAIL',failures.length);}else{assert.deepEqual(failures,[]);console.log('PASS public TOOLINFO size/canaries/consumer/four planes',states.length);}
 }finally{save('browser.log.json',logs);if(!closedUnknown)await Promise.allSettled(pending);if(browser){await browser.close();save('browser-wait.json',await wait);}if(server)await new Promise(r=>server.close(r));save('transients.json',await transient.cleanup(out));if(display)await display.close();}
}

// This complementary route covers rejected/truncated cbSize values without
// private tooltip helpers. Setup-only exports resolve public USER32 APIs;
// every control creation, query and destruction runs x86 through its API thunk.
const extraWat = String.raw`
 (func (export "tc_regs") (result i32) (global.get $reg_base))
 (func (export "tc_module") (param i32) (result i32)
  (call $handle_GetModuleHandleA (local.get 0) (i32.const 0) (i32.const 0)
   (i32.const 0) (i32.const 0) (i32.const 0)) (i32.load (global.get $reg_base)))
 (func (export "tc_resolve") (param i32 i32) (result i32)
  (call $handle_GetProcAddress (local.get 0) (local.get 1) (i32.const 0)
   (i32.const 0) (i32.const 0) (i32.const 0)) (i32.load (global.get $reg_base)))
`;
async function runPublic({expectOld=false,moduleBytes=null}={}) {
 const prebuiltModule=moduleBytes?await WebAssembly.compile(moduleBytes):null;
 const {exports:e,memory}=await require('./render-helper').bootRenderHarness({
  extraWat:prebuiltModule?'':extraWat,prebuiltModule,fonts:'none'});
 const pe=require('../tools/kernel32-native-fixture').makeFixture();
 new Uint8Array(memory.buffer).set(pe,e.get_staging());assert(checkLoadPeEntry(e.load_pe(pe.length)));e.set_api_log(0);
 const dv=new DataView(memory.buffer),mem=new Uint8Array(memory.buffer),regs=e.tc_regs()>>>0;
 const wa=p=>e.guest_to_wasm(p>>>0)>>>0,alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);return p;};
 const str=s=>{const p=alloc(s.length+1);Buffer.from(s+'\0').forEach((v,i)=>e.guest_write8(p+i,v));return p;};
 const stackBase=alloc(512),stack=stackBase+64,entries=new Map();
 dv.setUint32(regs+16,stack,true);const mod=e.tc_module(str('USER32.DLL'))>>>0;assert(mod);
 assert.equal(e.guest_read32(mod)&65535,0x5a4d);
 const nt=mod+(e.guest_read32(mod+60)>>>0);assert.equal(e.guest_read32(nt),0x4550);
 const dir=mod+(e.guest_read32(nt+120)>>>0),count=e.guest_read32(dir+24)>>>0;
 assert.equal(count,0,'USER32 identity PE has no named EAT; GPA uses API-name fallback');
 const functions=mod+(e.guest_read32(dir+28)>>>0),names=mod+(e.guest_read32(dir+32)>>>0),ordinals=mod+(e.guest_read32(dir+36)>>>0);
 for(const name of ['CreateWindowExA','SendMessageA','DestroyWindow']) {
  dv.setUint32(regs+16,stack,true);const entry=e.tc_resolve(mod,str(name))>>>0;
  let actual=0;
  for(let i=0;i<count;i++) {const p=mod+(e.guest_read32(names+i*4)>>>0);let n='';for(let j=0;j<128;j++){const c=e.guest_read8(p+j);if(!c)break;n+=String.fromCharCode(c);}if(n===name){const ord=e.guest_read8(ordinals+i*2)|(e.guest_read8(ordinals+i*2+1)<<8);actual=mod+(e.guest_read32(functions+ord*4)>>>0);break;}}
  assert.equal(actual,0,'no fabricated USER32 EAT entry');assert(entry,name+' public GetProcAddress fallback');
  const row=require('../src/api_table.json').find(r=>r.name===name);
  const thunk=e.guest_read8(entry)===0xe9?(entry+5+(e.guest_read32(entry+1)|0))>>>0:entry;
  assert.equal(e.guest_read32(thunk+4),row.id,name+' API thunk');assert.equal(row.convention,'stdcall');
  entries.set(name,{entry,nargs:row.nargs});
 }
 const stats={calls:0,queries:0,valid:0,rejected:0,missing:0,null:0,sizeFailures:0,controlFailures:0,examples:[]};
 function call(name,args) {
  const row=entries.get(name);assert.equal(args.length,row.nargs);
  mem.fill(0x6d,wa(stackBase),wa(stackBase)+512);e.guest_write32(stack,0);
  args.forEach((v,i)=>e.guest_write32(stack+4+i*4,v));
  const before=Buffer.from(mem.subarray(wa(stackBase),wa(stackBase)+512));
  const seed=[0x81234567,0x12345678,0x23456789,0x3456789a,stack,0x456789ab,0x56789abc,0x6789abcd];
  seed.forEach((v,i)=>dv.setUint32(regs+i*4,v,true));e.clear_yield();e.set_eip(row.entry);
  for(let i=0;i<128&&e.get_eip();i++)e.run(32);
  assert.equal(e.get_eip()>>>0,0,name+' x86 return');assert.equal(e.get_esp()>>>0,stack+4+4*args.length,name+' stdcall ESP');
  for(const i of [1,2,3,5,6,7])assert.equal(dv.getUint32(regs+i*4,true),seed[i],name+' preserved register '+i);
  assert(Buffer.from(mem.subarray(wa(stackBase),wa(stackBase)+512)).equals(before),name+' stack bytes');stats.calls++;return e.get_eax()>>>0;
 }
 const cls=str('tooltips_class32'),empty=str(''),text=str('bounded tooltip');
 const send=(h,m,w=0,p=0)=>call('SendMessageA',[h,m,w,p]);
 const create=()=>{const h=call('CreateWindowExA',[0,cls,empty,0,0,0,0,0,0,0,0,0]);assert(h);return h;};
 const input=alloc(48),output=alloc(160),unrelated=alloc(64),relay=alloc(28);
 const read=(p,n)=>Buffer.from(mem.subarray(wa(p),wa(p)+n));
 const put=(p,b)=>mem.set(b,wa(p));
 const messages=[0x408,0x40e,0x40f];
 // Include every truncated size, intermediate non-versions and huge values.
 // Invalid versions must leave the ENTIRE output, including cbSize, intact.
 const sizes=[...Array.from({length:50},(_,i)=>i),64,0x7fffffff,0x80000000,0xffffffff];
 for(const stored of [40,44,48]) {
  const h=create(),record=Buffer.alloc(48);
  [stored,0x10,0x10001,37,23,17,147,79,0,text,stored>=44?0x12345678:0,0].forEach((v,i)=>record.writeUInt32LE(v>>>0,i*4));
  put(input,record);assert.equal(send(h,0x404,0,input),1,'add historical TOOLINFO');
  assert.equal(send(h,0x40d),1,'count');
  const msg=Buffer.alloc(28);[0x10001,0x200,0,(30<<16)|30,0,30,30].forEach((v,i)=>msg.writeUInt32LE(v,i*4));put(relay,msg);assert.equal(send(h,0x407,0,relay),0);
  for(const size of sizes)for(const message of messages)for(const offset of [16,17]) {
   const before=Buffer.alloc(160,0xa5),ti=output+offset;before.writeUInt32LE(size>>>0,offset);
   before.writeUInt32LE(0x10001,offset+8);before.writeUInt32LE(37,offset+12);put(output,before);
   const neighbor=Buffer.from(Array.from({length:64},(_,i)=>(i*13+0x81)&255));put(unrelated,neighbor);
   const valid=[40,44,48].includes(size),expected=Buffer.from(before);
   if(valid)record.copy(expected,offset+4,4,size);
   const result=send(h,message,0,ti),got=read(output,160);
   stats.queries++;stats[valid?'valid':'rejected']++;
   if(result!==(valid?1:0)||!got.equals(expected)) {stats.sizeFailures++;if(stats.examples.length<12)stats.examples.push({stored,size,message,offset,result,expectedResult:valid?1:0,got:got.toString('hex'),expected:expected.toString('hex')});}
   assert(read(unrelated,64).equals(neighbor),'unrelated allocation unchanged');
   assert(read(input,48).equals(record),'query does not alter input record');
  }
  for(const message of messages) {assert.equal(send(h,message,0,0),0,'NULL output rejected');stats.null++;}
  for(const size of [40,44,48])for(const [message,index,id]of [[0x408,0,999],[0x40e,1,37],[0x40e,-1,37],[0x40e,0x7fffffff,37]]) {
   const before=Buffer.alloc(160,0xa5);before.writeUInt32LE(size,16);before.writeUInt32LE(0x10001,24);before.writeUInt32LE(id,28);put(output,before);
   assert.equal(send(h,message,index,output+16),0,'missing tool/index rejected');assert(read(output,160).equals(before),'missing output entirely unchanged');stats.missing++;
  }
  assert.equal(send(h,0x405,0,input),1,'delete tool');assert.equal(send(h,0x40d),0,'empty count');
  for(const message of messages) {const b=Buffer.alloc(160,0xa5);b.writeUInt32LE(48,16);b.writeUInt32LE(0x10001,24);b.writeUInt32LE(37,28);put(output,b);assert.equal(send(h,message,0,output+16),0,'empty tooltip');assert(read(output,160).equals(b));stats.missing++;}
  assert.equal(call('DestroyWindow',[h]),1,'destroy tooltip');
 }
 console.log(JSON.stringify(stats));
 if(expectOld)assert(stats.sizeFailures>0,'published old must fail bounded/versioned output');
 else assert.equal(stats.sizeFailures,0,'all public TOOLINFO sizes, fields and whole-allocation guards');
 return stats;
}

if(require.main===module && process.argv.includes('--public'))runPublic({expectOld:process.argv.includes('--expect-old')}).catch(e=>{console.error(e.stack);process.exitCode=1;});
else if(require.main===module)main(process.argv[2]?path.resolve(process.argv[2]):fs.mkdtempSync('/tmp/tooltip-toolinfo-size-'),{expectOld:process.argv.includes('--expect-old')}).catch(e=>{console.error(e.stack);process.exitCode=1;});module.exports={fixture,main,cases,runPublic,extraWat};
