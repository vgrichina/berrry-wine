'use strict';
// Host-side observation only. No focus setters, message injection or guest writes.
const a=require('node:assert/strict');
const fields=['capture','sha256','processId','processIncarnation','focusHwnd','foregroundHwnd','modalHwnd','mainHwnd','domFocus','domBinding','windows'];
function validate(t){
 a(t&&typeof t==='object'&&!Array.isArray(t),'target object');
 a.deepEqual(Object.keys(t).sort(),[...fields].sort(),'complete target operands');
 a(/^[a-z0-9-]{1,70}$/.test(t.capture));a(/^[a-f0-9]{64}$/.test(t.sha256));
 a(Number.isInteger(t.processId)&&t.processId>0);a(/^[a-f0-9-]{36}$/.test(t.processIncarnation));
 for(const k of ['focusHwnd','foregroundHwnd','modalHwnd','mainHwnd'])a(Number.isInteger(t[k])&&t[k]>=0);
 a(t.focusHwnd>0&&t.foregroundHwnd>0&&t.mainHwnd>0);a(['canvas','body','html','guest-keyboard-proxy'].includes(t.domFocus),'unrelated DOM focus');a(Array.isArray(t.windows)&&t.windows.length>0&&t.windows.length<=32);
 if(t.domFocus==='guest-keyboard-proxy'){
  a(t.domBinding&&typeof t.domBinding==='object','DOM binding required');
  for(const k of ['proxyIdentityMatches','proxyDocumentMatches','proxyConnected','proxyAncestryMatches','keyboardOwnerMatches'])a.equal(t.domBinding[k],true,k);
  a.equal(t.domBinding.activeTag,'TEXTAREA');a.equal(t.domBinding.activeId,'mobile-keyboard-proxy');
  a.equal(t.domBinding.caretHwnd,t.focusHwnd,'current caret is focused guest control');a.equal(t.domBinding.caretVisible,true,'current live caret');
 }
 const seen=new Set();for(const w of t.windows){a.deepEqual(Object.keys(w).sort(),['hwnd','generation','parent','owner','style','processId','owned'].sort());a(Number.isInteger(w.hwnd)&&w.hwnd>0&&!seen.has(w.hwnd));seen.add(w.hwnd);a(/^[1-9][0-9]*$/.test(w.generation));for(const k of ['parent','owner','style','processId'])a(Number.isInteger(w[k])&&w[k]>=0);a.equal(w.processId,t.processId);a.equal(w.owned,true);}
 const row=h=>t.windows.find(w=>w.hwnd===h);
 const path=(h,kind)=>{const visited=new Set();while(h){a(!visited.has(h),'window relationship cycle');visited.add(h);const w=row(h);a(w,'complete relationship');if(kind==='parent'&&!(w.style&0x40000000))return h;h=w[kind];}return 0;};
 a(row(t.mainHwnd),'current main window');a(!(row(t.mainHwnd).style&0x40000000),'main top-level');a(row(t.foregroundHwnd));a(!(row(t.foregroundHwnd).style&0x40000000),'foreground top-level');
 const top=path(t.focusHwnd,'parent');
 // Owned popup focus may retain its owner's foreground. Never accept an
 // unrelated same-process window, or a child outside an active modal.
 let h=top;const visited=new Set();while(h!==t.foregroundHwnd){a(h&&!visited.has(h),'focus/foreground relationship');visited.add(h);h=path(row(h)?.owner,'parent');}
 // An owned popup may belong to a child (for example an MDI client).
 // Resolve each owner through its complete child-parent ancestry.
 // Every admitted focus tree must still terminate at this process's exact main.
 let root=top;const owners=new Set();while(root!==t.mainHwnd){a(root&&!owners.has(root),'focused owner chain reaches current main');owners.add(root);root=path(row(root)?.owner,'parent');}
 if(t.domFocus!=='canvas'){
  a(t.focusHwnd!==top,'noncanvas focus requires guest dialog child');
  a(row(top).style&0x80000000,'noncanvas focus requires owned popup');
  a(top!==t.mainHwnd&&row(top).owner>0,'noncanvas popup ownership');
 }
 if(t.modalHwnd){a.equal(top,t.modalHwnd,'focus in current modal');a(row(t.modalHwnd));}
 for(const w of t.windows){path(w.hwnd,'parent');path(w.hwnd,'owner');}
 if(t.domFocus!=='guest-keyboard-proxy')a.equal(t.domBinding,null,'nonproxy DOM binding');
 return t;
}
function binding(name,sha256,current){const t={capture:name,sha256,...Object.fromEntries(fields.slice(2).map(k=>[k,k==='domBinding'&&current.domFocus!=='guest-keyboard-proxy'?null:current[k]]))};validate(t);return t;}
function checkIdentity(request,review,current){validate(request);a(review,'personally reviewed capture binding required');a.deepEqual(request,review,'stale/foreign review target');
 for(const k of ['running','documentFocused','domIdentityMatches','ownerMatches','processIdentityMatches'])a.equal(current[k],true,k);
 a(Array.isArray(current.observationErrors)&&current.observationErrors.length===0,'read-only observation errors');a.equal(current.canvasFocused,current.domFocus==='canvas','raw canvas focus consistency');a.equal(current.stopped,false);a.deepEqual(binding(request.capture,request.sha256,current),request,'stale focused window identity');
}
function check(request,review,current){checkIdentity(request,review,current);require('./simcity-input-settlement.cjs').safe(current);a.equal(current.neutral,true,'neutral');}
// This function is serialized into the browser. The WeakRefs and UUID are
// created once by the ordinary-launch binding, outside guest memory.
function inspect(){
 const w=window.__ownedSimCity,r=sharedRenderer,c=document.getElementById('screen'),owner=r._keyboardInputWasm||r.wasm,e=owner?.exports,id=window.__simcityTargetIdentity;
 const own=o=>!!o&&(o===w?.instance|| (!!w?._processObject&&r._inputOwnerProcess(o)===w._processObject));
 const focusHwnd=e?.get_focus_hwnd?.()>>>0,foreground=r._foregroundWindow,foregroundHwnd=foreground?.hwnd>>>0,modalHwnd=e?.modal_dialog_hwnd?.()>>>0;
 const mainHwnd=e?.get_main_hwnd?.()>>>0,active=document.activeElement,proxy=document.getElementById('mobile-keyboard-proxy');
 const ancestry=[];let ancestryComplete=true;for(let n=active;n;n=n.parentElement){if(ancestry.length>=32){ancestryComplete=false;break;}ancestry.push(n);}
 const proxyIdentityMatches=!!proxy&&id?.keyboardProxy?.element?.deref()===proxy&&active===proxy;
 const domBinding={activeTag:active?.tagName||null,activeId:active?.id||null,ancestry:ancestry.map(n=>({tag:n.tagName||null,id:n.id||null})),ancestryComplete,
  proxyIdentityMatches,proxyDocumentMatches:!!proxy&&proxy.ownerDocument===document,proxyConnected:proxy?.isConnected===true,
  proxyAncestryMatches:proxyIdentityMatches&&ancestryComplete&&ancestry.length===id.keyboardProxy.ancestry.length&&ancestry.every((n,i)=>id.keyboardProxy.ancestry[i].deref()===n),
  caretHwnd:e?.get_caret_hwnd?.()>>>0,caretVisible:!!e?.get_caret_visible?.(),keyboardOwnerMatches:own(owner)};
 const domFocus=active===c?'canvas':active===document.body?'body':active===document.documentElement?'html':proxyIdentityMatches?'guest-keyboard-proxy':'unrelated';
 const domIdentityMatches=!!id&&!!c&&id.document?.deref()===document&&id.canvas?.deref()===c&&id.body?.deref()===document.body&&id.html?.deref()===document.documentElement&&id.renderer?.deref()===r;
 const keyboardOwners={state:'absent',entries:[],valid:true,active:0};
 if('_keyboardPressOwners' in r){keyboardOwners.state='map';try{for(const [key,value]of Map.prototype.entries.call(r._keyboardPressOwners)){const released=value===null,valid=typeof key==='string'&&(released||(typeof value==='object'&&value!==null&&!Array.isArray(value)&&Object.hasOwn(value,'keyboardOwner')));keyboardOwners.entries.push({key:typeof key==='string'?key:String(key),released,ownerType:typeof value,valid,ownerPresent:value?.keyboardOwner!=null,processPresent:value?.keyboardProcess!=null,ownerMatches:released?null:own(value?.keyboardOwner),processMatches:released?null:!!value?.keyboardProcess&&value.keyboardProcess===w?._processObject,processExited:released?null:value?.keyboardProcess?.exited===true});if(!released)keyboardOwners.active++;if(!valid)keyboardOwners.valid=false;}}catch(e){keyboardOwners.state='malformed';keyboardOwners.valid=false;keyboardOwners.error=String(e);}}

 // Every aggregate operand is retained without exposing object capabilities.
 // Descriptor reads reject accessors and malformed/oversized state, never repair it.
 const data=(o,k)=>{const d=Object.getOwnPropertyDescriptor(o,k);if(!d)return {kind:'absent'};if(!Object.hasOwn(d,'value'))return {kind:'accessor'};return {kind:'data',value:d.value};};
 const scalar=v=>v===undefined?{kind:'undefined'}:v===null||['string','number','boolean'].includes(typeof v)?{kind:typeof v,value:v}:{kind:typeof v};
 const inputFacts={complete:true,valid:true,queue:{},physical:{},mouse:{}};
 const fail=()=>{inputFacts.valid=false;};
 try{
  const q=data(r,'inputQueue');inputFacts.queue.state=q.kind;
  if(q.kind!=='data'||!Array.isArray(q.value)||q.value.length>4096){fail();inputFacts.complete=false;}else{
   const queue=inputFacts.queue;queue.state='array';queue.length=q.value.length;queue.entries=[];
   for(let i=0;i<q.value.length;i++){
    const d=data(q.value,String(i)),event=d.value,row={index:i,valid:d.kind==='data'&&!!event&&typeof event==='object'&&!Array.isArray(event),operands:{}};queue.entries.push(row);
    if(row.valid){
     const keys=Reflect.ownKeys(event);if(keys.length>64)row.valid=false;
     for(const k of keys.slice(0,64)){
      if(typeof k!=='string'){row.valid=false;continue;}const v=data(event,k);if(v.kind!=='data'){row.operands[k]={kind:v.kind};row.valid=false;continue;}
      if(k==='keyboardOwner')row.operands[k]={present:v.value!=null,matches:own(v.value)};
      else if(k==='keyboardProcess'||k==='pointerProcess'){
       // Compare the actual capability in this realm. Numeric PID/HWND, an
       // absent owner or an opaque serialization can never establish identity.
       const p=v.value,exited=p&&typeof p==='object'?data(p,'exited'):{kind:'absent'};
       row.operands[k]={present:p!=null,matches:!!p&&p===w?._processObject,exited:exited.value===true,exitState:exited.kind};
       if(exited.kind!=='data'||typeof exited.value!=='boolean')row.valid=false;
      }
      else if(k==='modifierSides'&&v.value&&typeof v.value==='object'){
       row.operands[k]={};for(const sk of Reflect.ownKeys(v.value)){const sd=data(v.value,sk);if(typeof sk!=='string'||sd.kind!=='data'||!['boolean','number'].includes(typeof sd.value)){row.valid=false;break;}row.operands[k][sk]=scalar(sd.value);}
      }else{row.operands[k]=scalar(v.value);if(v.value!=null&&!['string','number','boolean','undefined'].includes(typeof v.value))row.valid=false;}
     }
     row.type=data(event,'type').value??null;
     const value=k=>data(event,k).value;
     const int=(k,min,max)=>data(event,k).kind==='data'&&Number.isSafeInteger(value(k))&&value(k)>=min&&value(k)<=max;
     const mouse=row.type==='mouse',processField=mouse?'pointerProcess':'keyboardProcess';
     const p=value(processField),exit=p&&typeof p==='object'?data(p,'exited'):{kind:'absent'};
     row.processMatches=!!p&&p===w?._processObject;row.processExited=exit.value===true;
     row.ownerMatches=mouse?row.processMatches:own(value('keyboardOwner'));
     if(!row.processMatches||exit.kind!=='data'||exit.value!==false||!row.ownerMatches)row.valid=false;
     if(!int('msg',0,0xffff)||!int('wParam',0,0xffffffff)||!int('lParam',-0x80000000,0xffffffff))row.valid=false;
     if(mouse){
      // Only the ordinary left-button route needed here. All operands stamped
      // by _dispatchMouseEvent are mandatory, even when their value is zero.
      const required=['type','hwnd','msg','wParam','lParam','pointerProcess','mouseX','mouseY','mouseButtons','cursorWarpSerial'];
      const allowed=[...required,'queuedAt','extraInfo'];
      if(required.some(k=>data(event,k).kind!=='data')||keys.some(k=>!allowed.includes(k)))row.valid=false;
      if(![0x200,0x201,0x202].includes(value('msg'))||!int('hwnd',1,0xffffffff)||!int('mouseX',-0x80000000,0x7fffffff)||!int('mouseY',-0x80000000,0x7fffffff)||!int('mouseButtons',0,127)||!int('cursorWarpSerial',0,Number.MAX_SAFE_INTEGER))row.valid=false;
      if(Object.hasOwn(event,'extraInfo')&&!int('extraInfo',0,0xffffffff))row.valid=false;
      if(Object.hasOwn(event,'queuedAt')&&(!Number.isFinite(value('queuedAt'))||value('queuedAt')<0))row.valid=false;
      const h=value('hwnd');row.targetLive=Number.isInteger(h)&&!!e?.wnd_lookup_live?.(h);
      row.targetGeneration=row.targetLive?String(e.wnd_lookup_generation(h)):null;
      if(!row.targetLive||!(/^[1-9][0-9]*$/).test(row.targetGeneration))row.valid=false;
     }else if(row.type==='key'){
      if(!int('hwnd',0,0xffffffff)||![0x100,0x101,0x102,0x104,0x105,0x106].includes(value('msg')))row.valid=false;
      if(keys.some(k=>!['type','hwnd','msg','wParam','lParam','keyboardOwner','keyboardProcess','keyboardProcessId','modifierDown','modifierSides','asyncPressPublished'].includes(k)))row.valid=false;
      // handleKeyUp stamps the modifier's queued timeline state, even false.
      // Observe the full production packet; settlement still requires all
      // physical keys and press owners released and natural queue draining.
      const modifier=[16,17,18].includes(value('wParam'))&&[0x100,0x101,0x104,0x105].includes(value('msg'));
      const modifierRelease=modifier&&[0x101,0x105].includes(value('msg'));
      if(modifierRelease&&(data(event,'modifierDown').kind!=='data'||typeof value('modifierDown')!=='boolean'))row.valid=false;
      if(Object.hasOwn(event,'modifierDown')&&(!modifierRelease||typeof value('modifierDown')!=='boolean'))row.valid=false;
      if(modifier||Object.hasOwn(event,'modifierSides')){
       const sides=data(event,'modifierSides');
       if(!modifier||sides.kind!=='data'||!sides.value||typeof sides.value!=='object')row.valid=false;
       else{
        const sideKeys=Reflect.ownKeys(sides.value),left=data(sides.value,'left'),ld=data(sides.value,'leftDown'),rd=data(sides.value,'rightDown');
        if(sideKeys.length!==3||sideKeys.some(k=>!['left','leftDown','rightDown'].includes(k))||left.kind!=='data'||left.value!==160+(value('wParam')-16)*2||ld.kind!=='data'||typeof ld.value!=='boolean'||rd.kind!=='data'||typeof rd.value!=='boolean')row.valid=false;
       }
      }
      if(Object.hasOwn(event,'keyboardProcessId')&&(!int('keyboardProcessId',1,0xffffffff)||value('keyboardProcessId')!==w.processId))row.valid=false;
      if(Object.hasOwn(event,'asyncPressPublished')&&typeof value('asyncPressPublished')!=='boolean')row.valid=false;
     }else row.valid=false;
    }
    if(!row.valid)fail();
   }
  }
  const p=data(r,'_physicalKeys'),physical=inputFacts.physical;physical.state=p.kind;physical.entries=[];physical.active=0;
  if(p.kind==='data'&&p.value&&typeof p.value==='object'&&!Array.isArray(p.value)&&(Object.getPrototypeOf(p.value)===null||Object.getPrototypeOf(Object.getPrototypeOf(p.value))===null)){
   physical.state='object';const keys=Reflect.ownKeys(p.value);if(keys.length>512){fail();inputFacts.complete=false;}
   for(const k of keys.slice(0,512)){const v=data(p.value,k),valid=typeof k==='string'&&/^[0-9]+$/.test(k)&&v.kind==='data'&&typeof v.value==='boolean';physical.entries.push({key:String(k),...scalar(v.value),valid});if(v.value===true)physical.active++;if(!valid)fail();}
  }else if(p.kind!=='absent'||keyboardOwners.state!=='absent'||inputFacts.queue.length!==0)fail();
  const m=data(r,'_mouseButtonsMask');inputFacts.mouse={state:m.kind,...scalar(m.value)};
  if(m.kind!=='data'||!Number.isInteger(m.value)||m.value<0||m.value>127)fail();
 }catch(error){inputFacts.complete=false;fail();inputFacts.error=String(error);}
 const observationErrors=[];const windows=[],pending=[focusHwnd,foregroundHwnd,modalHwnd,mainHwnd],seen=new Set();
 for(let i=0;i<pending.length;i++){const h=pending[i];if(!h||seen.has(h))continue;if(seen.size>=32){observationErrors.push('window relationship bound');break;}seen.add(h);
  if(!e?.wnd_lookup_live?.(h)){observationErrors.push('focused relationship window not live '+h);continue;}
  const win=r.windows?.[h],style=e.wnd_get_style_export(h)>>>0,parent=(style&0x40000000)?e.wnd_get_parent(h)>>>0:0,ownerHwnd=e.wnd_get_owner(h)>>>0;
  const owned=(!win||own(win.wasm||r.wasm))&&(!win?._lookupProcess||win._lookupProcess===w?._processObject)&&(!win?.processId||win.processId===w?.processId);
  windows.push({hwnd:h,generation:String(e.wnd_lookup_generation(h)),parent,owner:ownerHwnd,style,processId:w?.processId??0,owned});pending.push(parent,ownerHwnd);
 }
 windows.sort((a,b)=>a.hwnd-b.hwnd);
 return {processId:w?.processId??0,processIncarnation:id?.nonce??'',processIdentityMatches:!!id&&id.process.deref()===w?._processObject&&id.instance.deref()===w?.instance&&!w?._processObject?.exited,running:!!w?.running,stopped:!!w?._stopped,documentFocused:document.hasFocus(),canvasFocused:active===c,domIdentityMatches,domFocus,domBinding,mainHwnd,ownerMatches:own(owner)&&own(foreground?.wasm||r.wasm),focusHwnd,foregroundHwnd,modalHwnd,windows,observationErrors,keyboardOwners,inputFacts,neutral:inputFacts.valid&&inputFacts.complete&&Array.isArray(r.inputQueue)&&r.inputQueue.length===0&&!Object.values(r._physicalKeys||{}).some(Boolean)&&!r._mouseButtonsMask&&keyboardOwners.valid&&keyboardOwners.active===0};
}
module.exports={validate,binding,check,checkIdentity,inspect};
