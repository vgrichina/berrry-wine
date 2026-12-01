'use strict';
// Viewport coordinates go through the current renderer. An unanswered page
// request cannot extend the input lease or authorize a later observation.
function point({x,y,hwnd,processId}) {
 const w=window.fixtureWine||runningApps.find(a=>a?.name==='mdk2_demo'||a?.name==='live_input_fixture')?.wine;
 const r=w?.renderer,g=w?._browserNativeInput,s=g?.snapshot(),win=r?.windows[s?.scene?.[2]];
 if(!w?.running||w._stopped||w.processId!==processId||!win?.visible||win.hwnd!==hwnd||
    win.processId!==processId||win.wasm!==w.instance||!document.hasFocus()||document.visibilityState!=='visible')
   throw Error('motion current native owner/focus unavailable');
 const rect=r.canvas.getBoundingClientRect();
 if(!Number.isFinite(x)||!Number.isFinite(y)||x<rect.left||x>=rect.right||y<rect.top||y>=rect.bottom)
   throw Error('motion outside current canvas');
 const cx=Math.floor((x-rect.left)*r.canvas.width/rect.width),cy=Math.floor((y-rect.top)*r.canvas.height/rect.height);
 const p=r._mapExclusiveInputPoint(cx,cy),o=r._clientOriginScreen(hwnd),q=r._applyCursorClip?.(p.x,p.y)||p;
 if(p.outside||q.x!==p.x||q.y!==p.y||p.x-o.x<0||p.y-o.y<0||
    r.peekKeyDownState(1)||r.peekKeyDownState(2))throw Error('motion clipped/outside/held');
 return {x,y,canvas:{x:cx,y:cy},native:{x:p.x,y:p.y,clientX:p.x-o.x,clientY:p.y-o.y},
   hwnd,processId,scene:s.scene,rect:rect.toJSON(),snapshot:s};
}
async function motion({intent,evaluate,send,session,prepare,observe,release,now=Date.now,
  monotonic=()=>performance.now(),closeScope=()=>{}}) {
 if(intent.kind!=='motion'||intent.code!==1||intent.button!==0||intent.mode!=='game'||
    intent.reviewed!==true||!Number.isSafeInteger(intent.reviewedAt)||
    !/^[a-f0-9]{64}$/.test(intent.imageSHA256||'')||!intent.nonce)throw Error('motion intent refused');
 let closed=false;
 const close=e=>{if(!closed){closed=true;closeScope(e);}};
 const fresh=()=>{if(now()-intent.reviewedAt<0||now()-intent.reviewedAt>=15000)throw Error('motion review expired');};
 // Each caller-provided operation is invoked once. After timeout only the
 // independently armed UP participant may communicate with the browser.
 async function bounded(fn,wallEnd,monoEnd,label){
  const left=()=>Math.min(wallEnd-now(),monoEnd-monotonic());let timer;
  try{
   if(closed||left()<=0)throw Error('UNKNOWN motion '+label+' deadline');
   const value=await Promise.race([Promise.resolve().then(fn),new Promise((_,reject)=>{
    timer=setTimeout(()=>reject(Error('UNKNOWN motion '+label+' deadline')),left());
   })]);
   if(left()<=0)throw Error('UNKNOWN motion '+label+' deadline');
   return value;
  }catch(e){close(e);throw e;}finally{clearTimeout(timer);}
 }
 fresh();const reviewEnd=intent.reviewedAt+15000,
   reviewMonoEnd=monotonic()+Math.max(0,reviewEnd-now());
 const mapping=await bounded(()=>evaluate('('+point+')('+JSON.stringify(intent)+')'),
   reviewEnd,reviewMonoEnd,'mapping');fresh();
 let armed;try{armed=await bounded(()=>release.arm(intent),reviewEnd,reviewMonoEnd,'release arm');}
 catch(e){close(e);throw e;}
 let sent=false,receipt,error;
 try{
  fresh();const prepareEnd=Math.min(reviewEnd,now()+500),
    prepareMonoEnd=Math.min(reviewMonoEnd,monotonic()+500);
  const prepared=await bounded(()=>prepare(intent),prepareEnd,prepareMonoEnd,'producer');
  if(prepared.state!=='PREPARED')throw Error('motion preparation '+prepared.state);
  // The public native status omits its private intent deadline. Starting our
  // 500ms fence before preparation is conservative even when that status is
  // the only receipt; never turn an absent deadline into a NaN timer.
  const nativeEnd=prepared.prepared?.deadline;
  const end=Number.isFinite(nativeEnd)?Math.min(prepareEnd,nativeEnd):prepareEnd,
    monoEnd=Math.min(prepareMonoEnd,monotonic()+Math.max(0,end-now()));
  fresh();if(now()>=end)throw Error('motion intent deadline');
  sent=true;await bounded(()=>send('Input.dispatchMouseEvent',{type:'mouseMoved',x:intent.x,y:intent.y,buttons:0},session),end,monoEnd,'dispatch');
  receipt=await bounded(()=>observe(intent.nonce,end),end,monoEnd,'native consumption');
  if(receipt.state!=='CONSUMED')throw Error('motion native consumption refused/deadline');
  release.due(intent.nonce,Math.max(armed.at,now()));
 }catch(e){error=e;close(e);if(!sent)release.cancel(intent.nonce);}
 let up;try{up=await release.finish(intent.nonce);}catch(e){error??=e;close(e);}
 if(error)throw error;
 return {mapping,receipt,up,ordinaryMotionOnly:true,mouseDowns:0};
}
module.exports={point,motion};
