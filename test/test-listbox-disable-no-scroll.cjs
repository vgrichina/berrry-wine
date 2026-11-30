'use strict';
// Ordinary ANSI WS_VSCROLL versus LBS_DISABLENOSCROLL, fixed 16px rows.
// Microsoft WIN32.HLP (1992-1994), List Box Styles topic 298:
// https://thelp.zdrojak.dev/helps/Borland%20C%2B%2B%204.x/win32.json.gz
// https://learn.microsoft.com/en-us/windows/win32/controls/list-box-styles
// Shared visibility is established; regression covers disabled arrows and input.
// Client/style/SCROLLINFO are public observations, not new Windows contracts.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),http=require('node:http'),assert=require('node:assert/strict'),crypto=require('node:crypto'),zlib=require('node:zlib');
const root=path.resolve(__dirname,'..'),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const source=String.raw`
typedef unsigned long U;typedef void* P;
#define API __declspec(dllimport) __stdcall
P API GetModuleHandleA(const char*);P API CreateWindowExA(U,const char*,const char*,U,int,int,int,int,P,P,P,P);
unsigned short API RegisterClassA(const void*);long API DefWindowProcA(P,U,U,long);P API SetFocus(P);int API SetWindowTextA(P,const char*);
long API SendMessageA(P,U,U,long);int API GetMessageA(P,P,U,U);int API TranslateMessage(P);long API DispatchMessageA(P);int API InvalidateRect(P,P,int);int API UpdateWindow(P);
P API BeginPaint(P,P);int API EndPaint(P,P);int API FillRect(P,P,P);P API GetStockObject(int);P API SelectObject(P,P);int API SetBkMode(P,int);U API SetTextColor(P,U);P API CreateSolidBrush(U);int API DeleteObject(P);int API TextOutA(P,int,int,const char*,int);int API DrawEdge(P,P,U,U);
int API GetClientRect(P,P);long API GetWindowLongA(P,int);int API GetScrollInfo(P,int,P);
struct WC{U style;P proc;int cex,wex;P instance,icon,cursor,brush;const char* menu;const char* name;};
struct SI{U cb,mask;int min,max;U page;int pos,track;};
static P frame,lb[2],refs[2],status,button,instance;static int stage=-1,ready,ret[2];static char report[1500];
static const char* items[12]={"Row 00","Row 01","Row 02","Row 03","Row 04","Row 05","Row 06","Row 07","Row 08","Row 09","Row 10","Row 11"};
static int counts[16]={0,0,6,6,6,7,7,7,12,12,12,6,6,0,7,0};
static int tops[16][2]={{0,0},{0,0},{0,0},{0,0},{0,0},{0,0},{1,0},{1,1},{0,0},{6,0},{6,6},{0,0},{0,0},{0,0},{0,0},{0,0}};
void number(int n,int* at){char d[12];int k=0;if(n<0){report[(*at)++]='-';n=-n;}do{d[k++]='0'+n%10;n/=10;}while(n);while(k)report[(*at)++]=d[--k];report[(*at)++]=' ';}
void fill(P dc,int x,int y,int r,int b,U color){int rc[4]={x,y,r,b};P br=CreateSolidBrush(color);FillRect(dc,rc,br);DeleteObject(br);}
void edge(P dc,int x,int y,int r,int b,int kind){int rc[4]={x,y,r,b};DrawEdge(dc,rc,kind,15);}
void arrow(P dc,int y,int down,int disabled){fill(dc,164,y,180,y+16,0xc0c0c0);edge(dc,164,y,180,y+16,5);
 // Authored literal 4-row arrow masks; no pixels or geometry from the target.
 const int up[4][3]={{172,173,6},{171,174,7},{170,175,8},{169,176,9}};
 const int dn[4][3]={{169,176,6},{170,175,7},{171,174,8},{172,173,9}};
 for(int i=0;i<4;++i){int x=(down?dn:up)[i][0],r=(down?dn:up)[i][1],v=(down?dn:up)[i][2];if(disabled)fill(dc,x+1,y+v+1,r+1,y+v+2,0xffffff);fill(dc,x,y+v,r,y+v+1,disabled?0x808080:0);}
}
long __stdcall paint(P h,U m,U w,long l){if(m==15){unsigned char ps[80];P dc=BeginPaint(h,ps);int which=refs[1]==h,s=stage<0?0:stage,n=counts[s],top=tops[s][which],bar=which||n>6,width=bar?164:180;
 fill(dc,0,0,180,100,0xffffff);edge(dc,0,0,width,100,10);SelectObject(dc,GetStockObject(17));SetBkMode(dc,1);SetTextColor(dc,0);
 for(int row=0;row<6&&row+top<n;++row)TextOutA(dc,4,4+row*16,items[row+top],6);
 if(bar){fill(dc,164,0,180,100,0xc0c0c0);arrow(dc,0,0,n<=6);arrow(dc,84,1,n<=6);
 // Literal thumb rectangles for seven/twelve rows in a six-row viewport.
 if(n==7){int y=top?50:16;fill(dc,164,y,180,y+34,0xc0c0c0);edge(dc,164,y,180,y+34,5);}
 if(n==12){int y=top?68:16;fill(dc,164,y,180,y+16,0xc0c0c0);edge(dc,164,y,180,y+16,5);}}
 EndPaint(h,ps);return 0;}return DefWindowProcA(h,m,w,l);}
void publish(void){++stage;SetFocus(button);for(int i=0;i<2;++i){ret[i]=99;int target=counts[stage],n=SendMessageA(lb[i],0x18b,0,0);
 if(stage==13||stage==15){ret[i]=SendMessageA(lb[i],0x184,0,0);n=0;}
 while(n<target){ret[i]=SendMessageA(lb[i],0x181,(U)-1,(long)items[n]);++n;}
 while(n>target){ret[i]=SendMessageA(lb[i],0x182,n-1,0);--n;}
 if(stage==8)SendMessageA(lb[i],0x197,0,0);
 InvalidateRect(lb[i],0,1);UpdateWindow(lb[i]);InvalidateRect(refs[i],0,1);UpdateWindow(refs[i]);}
 int at=0;number(stage,&at);for(int i=0;i<2;++i){int rc[4];struct SI si={28,23,91,92,93,94,95};
 number(SendMessageA(lb[i],0x18b,0,0),&at);number(SendMessageA(lb[i],0x18e,0,0),&at);number(SendMessageA(lb[i],0x188,0,0),&at);number(ret[i],&at);
 number(GetClientRect(lb[i],rc),&at);for(int k=0;k<4;++k)number(rc[k],&at);number(GetWindowLongA(lb[i],-16),&at);
 number(GetScrollInfo(lb[i],1,&si),&at);number(si.min,&at);number(si.max,&at);number(si.page,&at);number(si.pos,&at);number(si.track,&at);
 int ok=1;for(int j=0;j<counts[stage];++j){char b[16];int n=SendMessageA(lb[i],0x189,j,(long)b);ok=ok&&n==6&&SendMessageA(lb[i],0x18a,j,0)==6;for(int k=0;k<=6;++k)ok=ok&&b[k]==items[j][k];}number(ok,&at);}
 report[at]=0;SetWindowTextA(status,report);}
long __stdcall proc(P h,U m,U w,long l){if(m==0x111&&(w&65535)==20&&!ready){ready=1;publish();return 0;}return DefWindowProcA(h,m,w,l);}
void start(void){instance=GetModuleHandleA(0);struct WC wc={0,proc,0,0,0,0,0,(P)16,0,"DisableScrollMain"};wc.instance=instance;RegisterClassA(&wc);wc.proc=paint;wc.name="DisableScrollRef";RegisterClassA(&wc);frame=CreateWindowExA(0,"DisableScrollMain","Authored list disable no scroll",0x10cf0000,10,10,850,350,0,0,instance,0);
 for(int i=0;i<2;++i){lb[i]=CreateWindowExA(0,"LISTBOX","",0x50210101|(i?0x1000:0),15+i*210,35,180,100,frame,(P)(10+i),instance,0);refs[i]=CreateWindowExA(0,"DisableScrollRef","",0x50000000,435+i*195,35,180,100,frame,(P)(30+i),instance,0);}
 button=CreateWindowExA(0,"BUTTON","Ready",0x50010000,15,180,100,26,frame,(P)20,instance,0);status=CreateWindowExA(0,"STATIC","starting",0x50000000,15,230,800,75,frame,(P)21,instance,0);
 U msg[12];while(GetMessageA(msg,0,0,0)>0){if(ready&&msg[1]==0x100&&msg[2]==0x75&&stage<15){publish();continue;}TranslateMessage(msg);DispatchMessageA(msg);}}
`;
function fixture(out){
 fs.mkdirSync(out,{recursive:true});fs.writeFileSync(out+'/fixture.c',source);
 for(const [dll,names]of Object.entries({kernel32:['GetModuleHandleA@4'],user32:['CreateWindowExA@48','RegisterClassA@4','DefWindowProcA@16','DestroyWindow@4','SetFocus@4','GetFocus@0','SetWindowTextA@8','SendMessageA@16','GetMessageA@16','TranslateMessage@4','DispatchMessageA@4','InvalidateRect@12','UpdateWindow@4','BeginPaint@8','EndPaint@8','FillRect@12','DrawEdge@16','GetClientRect@8','GetWindowLongA@8','GetScrollInfo@12'],gdi32:['GetStockObject@4','SelectObject@8','SetBkMode@8','SetTextColor@8','CreateSolidBrush@4','DeleteObject@4','TextOutA@20','GetTextMetricsA@8','GetTextExtentPoint32A@16','SaveDC@4','RestoreDC@8','IntersectClipRect@20']})){
 fs.writeFileSync(out+'/'+dll+'.def','LIBRARY '+dll+'.dll\nEXPORTS\n'+names.join('\n')+'\n');cp.execFileSync('llvm-dlltool',['-m','i386','-k','-d',out+'/'+dll+'.def','-l',out+'/'+dll+'.lib']);}
 cp.execFileSync('clang',['--target=i686-pc-windows-msvc','-ffreestanding','-fno-stack-protector','-fno-builtin','-O1','-c',out+'/fixture.c','-o',out+'/fixture.obj']);
 cp.execFileSync('ld',['-mi386pe','--entry','_start','--subsystem','windows','--disable-dynamicbase','--no-insert-timestamp','-o',out+'/disable-scroll.exe',out+'/fixture.obj',out+'/kernel32.lib',out+'/user32.lib',out+'/gdi32.lib']);return fs.readFileSync(out+'/disable-scroll.exe');
}
async function main(out,{expectOld=false}={}){
 fs.mkdirSync(out,{recursive:true});const save=(n,v)=>fs.writeFileSync(out+'/'+n,JSON.stringify(v,null,2)+'\n'),pause=ms=>new Promise(r=>setTimeout(r,ms));
 const runtime=require(root+'/tools/boids-current-runtime.cjs'),commit=cp.execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),files=runtime.gitFiles(commit);
 for(const n of files.keys())if(fs.existsSync(root+'/'+n))files.set(n,fs.readFileSync(root+'/'+n));
 for(const n of cp.execFileSync('git',['ls-tree','-r','--name-only',commit,'--','fonts','icons','images','style.css'],{encoding:'utf8'}).trim().split('\n').filter(Boolean))files.set(n,cp.execFileSync('git',['show',commit+':'+n],{maxBuffer:8e6}));
 const patch=cp.execFileSync('git',['diff','--binary',commit,'--','src','lib','host.js','tools','index.html'],{maxBuffer:20e6});fs.writeFileSync(out+'/runtime.diff',patch);
 // Compare against Git source without changing the shared checkout.
 if(process.env.CONTROL_TEST_BASELINE)for(const n of ['src/09c3-wndprocs3-listbox.wat','src/09c3-wndprocs5-edit.wat'])files.set(n,cp.execFileSync('git',['show',commit+':'+n]));
 const wasm=process.env.LIST_DISABLE_SCROLL_WASM?fs.readFileSync(process.env.LIST_DISABLE_SCROLL_WASM):runtime.compile(files),pe=fixture(out);fs.writeFileSync(out+'/tested.wasm.gz',zlib.gzipSync(wasm));files.set('build/wine-assembly.wasm',wasm);files.set('disable-scroll.exe',pe);
 save('runtime.json',{commit,moduleSHA256:sha(wasm),peSHA256:sha(pe),testSHA256:sha(fs.readFileSync(__filename)),files:[...files].map(([name,b])=>({name,size:b.length,sha256:sha(b)}))});
 assert(patch.equals(cp.execFileSync('git',['diff','--binary',commit,'--','src','lib','host.js','tools','index.html'],{maxBuffer:20e6})),'source changed during compile; reject before launch');
 const transient=require(root+'/tools/browser-transients.cjs').create(),logs=[],pending=[],workers=[],states=[],failures=[];let display,browser,wait,server;
 try{
 server=http.createServer((req,res)=>{const n=new URL(req.url,'http://local').pathname.slice(1)||'index.html',b=files.get(n);res.setHeader('Cross-Origin-Opener-Policy','same-origin');res.setHeader('Cross-Origin-Embedder-Policy','require-corp');res.setHeader('Content-Type',n.endsWith('.js')?'text/javascript':n.endsWith('.html')?'text/html':n.endsWith('.css')?'text/css':n.endsWith('.wasm')?'application/wasm':'application/octet-stream');res.statusCode=b?200:404;res.end(b||'missing');});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 display=await require(root+'/tools/gltron-headful-display.cjs').start(out);
 browser=await require(root+'/node_modules/puppeteer').launch({headless:false,defaultViewport:{width:1100,height:800},env:transient.env(display.env),userDataDir:transient.profile,executablePath:'/opt/google/chrome/chrome',args:[...transient.args,'--window-size=1250,980','--no-sandbox','--disable-dev-shm-usage','--disable-component-update','--disable-background-networking'],protocolTimeout:90000});wait=transient.watch(browser.process());browser.process().stdout?.resume();browser.process().stderr?.resume();save('browser-version.json',{version:await browser.version()});
 const page=await browser.newPage();page.setDefaultTimeout(60000);page.on('console',m=>logs.push(m.text()));page.on('pageerror',e=>logs.push(String(e)));
 page.on('workercreated',w=>{const row={url:w.url(),modules:[]};workers.push(row);const c=w.client;c.on('Debugger.scriptParsed',v=>{if(v.scriptLanguage==='WebAssembly'||v.url.startsWith('wasm://'))pending.push(c.send('Debugger.getScriptSource',{scriptId:v.scriptId}).then(r=>row.modules.push(sha(Buffer.from(r.bytecode,'base64')))));});pending.push(c.send('Debugger.enable'));});
 await page.evaluateOnNewDocument(()=>localStorage.setItem('wine-assembly.threads','1'));await page.goto('http://127.0.0.1:'+server.address().port+'/?debug&threads&no-log');await page.waitForFunction(()=>typeof WineAssembly==='function');
 await page.evaluate(async()=>{const c=document.createElement('canvas');c.width=1000;c.height=730;c.style='position:fixed;left:0;top:0;z-index:99999;width:1000px;height:730px;max-width:none;max-height:none;border:0;padding:0';document.body.append(c);window.topHost=new WineAssembly();topHost.renderer=new Win98Renderer(c);await topHost.init(c);if(!topHost.guestWorker)throw Error('production Worker required');await topHost.loadExe('/disable-scroll.exe');topHost.run();});
 await page.waitForFunction(()=>Object.values(topHost.renderer.windows).some(w=>w.title==='Ready'));await page.evaluate(()=>{browserInput.wireCanvasInput(topHost.renderer.canvas,topHost.renderer,{runningApps:[{wine:topHost}],debugMode:true});topHost.renderer.canvas.focus();});
 const native=args=>cp.execFileSync('xdotool',args,{env:display.env,timeout:5000}),wins=native(['search','--onlyvisible','--pid',String(browser.process().pid),'--class','chrome']).toString().trim().split(/\s+/);assert.equal(wins.length,1);native(['windowactivate','--sync',wins[0]]);
 // Ready is an ordinary browser click; all following operations use XTEST.
 await page.mouse.click(10+6+15+30,10+26+180+12);
 save('native-input.json',{route:'XTEST arrows/page track, F6 insert/delete/reset and public snapshots; fixed independent GDI references',window:wins[0],browserPID:browser.process().pid,readinessMs:60000});
 let desktopOrigin;
 async function sample(stage){await pause(250);const s=await page.evaluate(()=>{const h=topHost,r=h.renderer,frame=Object.values(r.windows).find(w=>w.title==='Authored list disable no scroll');const encode=a=>{let s='';for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));return btoa(s);};const surfaces=[];
 for(const col of [15,225,435,630]){const x=6+col+2,y=26+35+2,w=178,ht=96,p=frame._backCanvas._waCanonicalPresentation;surfaces.push({x:frame.x+x,y:frame.y+y,w,h:ht,pixels:encode(frame._backCanvas.getContext('2d').getImageData(x,y,w,ht).data),gdi:p?{shared:p.surface.storage.buffer===h.memory.buffer,pixels:encode(p.surface.rgbaRect(x,y,w,ht))}:null});}
 return {memoryBytes:h.memory.buffer.byteLength,report:Object.values(r.windows).find(w=>w.isChild&&w.x===15&&w.y===230)?.title,surfaces};});


 assert.equal(s.memoryBytes,536870912);const got=s.report.trim().split(/\s+/).map(Number);
 const counts=[0,0,6,6,6,7,7,7,12,12,12,6,6,0,7,0],tops=[[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[1,0],[1,1],[0,0],[6,0],[6,6],[0,0],[0,0],[0,0],[0,0],[0,0]];
 assert.equal(got[0],stage);assert.equal(got.length,35);
 s.public=[];for(let i=0;i<2;++i){const v=got.slice(1+i*17,18+i*17);assert.deepEqual(v.slice(0,3),[counts[stage],tops[stage][i],-1],'public count/top/selection');
 assert.equal(v[16],1,'public strings and lengths');assert.equal(v[4],1,'GetClientRect');assert.equal(v[9]>>>0,0x50210101|(i?0x1000:0),'creation style preserved');assert.equal(v[10],1,'GetScrollInfo succeeded');
 s.public.push({count:v[0],top:v[1],selection:v[2],mutationReturn:v[3],client:v.slice(5,9),style:v[9],scrollInfo:{min:v[11],max:v[12],page:v[13],pos:v[14],track:v[15]}});
 }
 s.stage=stage;s.got=got;
 const surfaces=s.surfaces.map((p,i)=>{assert(p.gdi?.shared);assert.equal(p.gdi.pixels,p.pixels,'shared GDI equals backing');return {name:['ordinary','disableNoScroll','fixedOrdinary','fixedDisableNoScroll'][i],x:p.x,y:p.y,w:p.w,h:p.h,bytes:Buffer.from(p.pixels,'base64')};});
 s.pairs=[surfaces[0].bytes.equals(surfaces[2].bytes),surfaces[1].bytes.equals(surfaces[3].bytes)];
 if(!s.pairs.every(Boolean))failures.push({stage,pairs:s.pairs});
 if(!s.pairs[0]){save('geometry-mismatch.json',{stage,got,pairs:s.pairs,surfaces:surfaces.map(p=>({...p,bytes:p.bytes.toString('base64')}))});fs.writeFileSync(out+'/geometry-mismatch.png',await page.screenshot());}
 assert(s.pairs[0],'ordinary WS_VSCROLL fixed GDI reference');
 const compositeBytes=await page.screenshot();require(root+'/tools/browser-transients.cjs').captureWhole(out,'stage-'+stage+'-desktop',display.env);const desktopPath=out+'/stage-'+stage+'-desktop.png';const {PNG}=require(root+'/node_modules/pngjs'),composite=PNG.sync.read(compositeBytes),desktop=PNG.sync.read(fs.readFileSync(desktopPath)),g=await page.evaluate(()=>topHost.renderer.canvas.getBoundingClientRect().toJSON());
 const match=(png,v,ox,oy)=>{const x=Math.round(ox+v.x),y=Math.round(oy+v.y);if(x<0||y<0||x+v.w>png.width||y+v.h>png.height)return false;for(let row=0;row<v.h;++row)if(!png.data.subarray(((y+row)*png.width+x)*4,((y+row)*png.width+x+v.w)*4).equals(v.bytes.subarray(row*v.w*4,(row+1)*v.w*4)))return false;return true;};
 assert(surfaces.every(v=>match(composite,v,g.x,g.y)),'compositor exact fixed geometry');const first=surfaces[2],needle=first.bytes.subarray(8*first.w*4,9*first.w*4);let origin=null;for(let at=desktop.data.indexOf(needle);at>=0;at=desktop.data.indexOf(needle,at+1)){if(at%4)continue;const ox=at/4%desktop.width-first.x,oy=Math.floor(at/4/desktop.width)-first.y-8;if(surfaces.every(v=>match(desktop,v,ox,oy))){origin={x:ox,y:oy};break;}}assert(origin,'native desktop exact all four panels at one origin');if(desktopOrigin)assert.deepEqual(origin,desktopOrigin);desktopOrigin=origin;s.fourPlanes={sharedGDI:true,backing:true,compositor:true,nativeDesktop:true,origin};

 if([0,5,11,15].includes(stage))fs.writeFileSync(out+'/stage-'+stage+'-composited.png',compositeBytes);else fs.unlinkSync(desktopPath);
 s.surfaces=surfaces.map(({bytes,...v})=>({...v,sha256:sha(bytes)}));states.push(s);save('states.json',states);
 }


 const actions=[null,{col:225,y:92},null,{col:225,y:8},{col:225,y:70},null,{col:15,y:92},{col:225,y:92},null,{col:15,y:70},{col:225,y:70},null,{col:225,y:92},null,null,null];
 for(let stage=0;stage<actions.length;++stage){
 if(stage){const a=actions[stage];if(a){assert(desktopOrigin);native(['mousemove',String(desktopOrigin.x+10+6+a.col+172),String(desktopOrigin.y+10+26+35+a.y)]);native(['click','1']);await pause(200);}native(['key','--clearmodifiers','F6']);}
 await page.waitForFunction(n=>Object.values(topHost.renderer.windows).some(w=>w.title?.startsWith(n+' ')),{timeout:15000},stage);await sample(stage);
 if(stage===0){const cpu=page.workers().find(w=>/\/guest-worker\.js(?:\?|$)/.test(w.url()));assert(cpu);save('cpu-state.json',await cpu.evaluate(()=>{const names=['get_eip','get_esp','get_ebp','get_eax','get_ebx','get_ecx','get_edx','get_esi','get_edi','get_flag_op','get_flag_a','get_flag_b','get_flag_res','get_flag_sign_shift','get_sreg_ds','get_sreg_es','get_sreg_ss','get_sreg_cs','get_fs_base'];return {memoryBytes:memory.buffer.byteLength,registers:Object.fromEntries(names.map(n=>[n,instance.exports[n]()>>>0]))};}));await Promise.all(pending);save('workers.json',workers);assert(workers.some(w=>w.modules.includes(sha(wasm))));}
 }
 save('assertions.json',{expectOld,failures,states:states.length,productionBrowserCPU:true,fourPlanes:states.every(s=>s.fourPlanes.nativeDesktop)});


 if(expectOld){assert.deepEqual(failures.map(v=>v.stage),[0,1,2,3,4,11,12,13,15]);console.log('PASS physical pre-edit disabled-scrollbar FAIL',failures.length);}
 else{assert.deepEqual(failures,[]);console.log('PASS disabled-scrollbar public state/native arrow and page clicks/fixed GDI/four planes',states.length);}
 }finally{save('browser.log.json',logs);await Promise.allSettled(pending);if(browser){await browser.close();save('browser-wait.json',await wait);}if(server)await new Promise(r=>server.close(r));save('transients.json',await transient.cleanup(out));if(display)await display.close();}
}
if(require.main===module)main(process.argv[2]?path.resolve(process.argv[2]):fs.mkdtempSync('/dev/shm/listbox-disable-no-scroll-'),{expectOld:process.argv.includes('--expect-old')}).catch(e=>{console.error(e.stack);process.exitCode=1;});module.exports={fixture,main};


