'use strict';
// MDK2 selects through its frame's DIK list (455740), not a USER queue ACK.
// Observe the existing native keyboard query without polling or changing it.
function installPollObserver() {
  const w=runningApps.find(a=>a.name==='mdk2_demo')?.wine,r=w?.renderer;
  if(!w?.running||!r||r.__mdk2MenuPoll)throw Error('MDK2 poll observer owner unavailable');
  const original=r.directInputKeyboardBuffer;
  const state=r.__mdk2MenuPoll={serial:0,reads:[]};
  r.directInputKeyboardBuffer=function(...args){
    const value=original.apply(this,args);
    if(args[2]===14&&args[3]===28){
      state.reads.push({serial:++state.serial,at:Date.now(),dik:28,value,
        source:'native-directinput-keyboard-query'});
      if(state.reads.length>128)state.reads.shift();
    }
    return value;
  };
  return {serial:state.serial,processId:w.processId};
}
// These are original Lua predicates, not a USER/DirectInput delivery receipt.
function assertReady(s) {
  const n=s?.native,r=s?.review;
  if(!n||n.source!=='original-mdk2-menu-state'||n.file!=='startscreen'||
    n.freeze!==null||n.pending!==null||n.loadFlag!==0||!Number.isFinite(n.idle)||
    n.idle<0||n.idle>=10||!r||r.transitioning!==false||r.legal!==false)
    throw Error('NOT_READY MDK2 ordinary menu state');
  // Level.Select does not read gamecontrol.showmenu. In particular, its raw
  // Lua slot is nil: the property is supplied by a native accessor.
  if(s.phase==='newgame'&&n.scheme==='title'&&n.selected===0&&r.selection==='New Game')return;
  if(s.phase==='medium'&&n.scheme==='menu'&&n.showmenu===1&&n.current==='diff'&&r.selection==='Medium')return;
  throw Error('NOT_READY MDK2 selected New Game/difficulty');
}
// Evaluate only in the owning main guest Worker, between its synchronous slices.
// Lua 3 TValue: tag +0, union +4 (12 bytes); table: nodes +8, count +12.
// Original table marker 443460..4434a9 walks key/value pairs at stride 24.
function readMenuState(ex) {
  if(ex.get_image_base()!==0x400000||ex.get_current_thread_id()!==1)throw Error('foreign MDK2 main');
  const bytes=new Uint8Array(ex.memory.buffer),view=new DataView(bytes.buffer);
  function at(a,n=4){const w=ex.guest_to_wasm(a)>>>0;if(w===0xf0||w+n>bytes.length||a<0x400000)throw Error('unmapped menu state');return w;}
  const u=a=>view.getUint32(at(a),true),i=a=>view.getInt32(at(a),true);
  function str(p){const n=u(p+28);if(n>256)throw Error('menu string bound');let s='';for(let k=0;k<n;k++)s+=String.fromCharCode(bytes[at(p+32+k,1)]);return s;}
  function value(a){const tag=i(a);if(tag===-6)return null;if(tag===-1){const n=view.getFloat64(at(a+4,8),true);if(!Number.isFinite(n))throw Error('menu number');return n;}if(tag===-2)return str(u(a+4));return {tag,pointer:u(a+4)};}
  const state=u(0x4b7ce4);if(!state)return {source:'original-mdk2-menu-state',startup:true,reason:'Lua not initialized'};
  function global(name){const bucket=u(state+0xd4)+(name.charCodeAt(0)%61)*12,n=u(bucket),list=u(bucket+8);if(n>65536)throw Error('intern bound');let found;
    for(let k=0;k<n;k++){const p=u(list+k*4);if(!p||p===0x4aff08||i(p+12)<0||u(p+28)!==name.length)continue;if(str(p)!==name)continue;if(found!==undefined)throw Error('duplicate menu global');found=value(p+16);}
    return found===undefined?null:found;
  }
  function field(t,name){if(t===null)return null;if(t?.tag!==-3)throw Error('wrong menu table');const p=t.pointer,n=u(p+12),nodes=u(p+8);if(n>65536)throw Error('menu table bound');let found;
    for(let k=0;k<n;k++){const a=nodes+k*24;if(i(a)===-2&&str(u(a+4))===name){if(found!==undefined)throw Error('duplicate menu field');found=value(a+12);}}
    return found===undefined?null:found;
  }
  const level=global('Level'),menu=global('menu'),control=global('gamecontrol');
  return {source:'original-mdk2-menu-state',at:Date.now(),lua:state,level:level?.pointer??null,
    file:field(level,'file'),freeze:field(level,'freeze'),selected:field(level,'selected'),
    mumbotime:field(level,'mumbotime'),scheme:global('conscheme'),pending:global('newconscheme'),
    current:field(menu,'current'),rawShowmenu:field(control,'showmenu'),
    // Original 4361fe registers getter 441f80; 441fa0 loads object+8.
    showmenu:u(0x5ce048),onbutton:global('onbutton'),
    idle:view.getFloat32(at(0x4b657c),true),loadFlag:u(0x5ccb48),requestedLevel:u(0x4b712c)};
}
async function select({validate,readiness,arm,down,observe,closeScope=()=>{},now=Date.now,
  monotonic=()=>performance.now()}) {
  await validate();
  if(typeof readiness!=='function')throw Error('NOT_READY MDK2 readiness observer required');
  assertReady(await readiness());
  const release=await arm();
  const downAt=now(),end=downAt+500,monoEnd=monotonic()+500;
  let error,press,wait;
  const remaining=()=>Math.min(end-now(),monoEnd-monotonic());
  async function bounded(fn,ms){
    let t;
    try{
      if(remaining()<=0)throw Error('UNKNOWN MDK2 menu input deadline');
      const v=await Promise.race([Promise.resolve().then(fn),new Promise((_,j)=>{
        t=setTimeout(()=>j(Error('UNKNOWN MDK2 menu input deadline')),Math.min(ms,remaining()));
      })]);
      if(remaining()<=0)throw Error('UNKNOWN MDK2 menu input deadline');
      return v;
    }finally{clearTimeout(t);}
  }
  try{
    if(!Number.isFinite(release.fallback)||release.fallback<=end)
      throw Error('NOT_SENT: insufficient independent release window');
    assertReady(await bounded(readiness,250));
    await bounded(down,250);
    // A late DOWN transport ACK cannot retroactively spend the physical hold.
    // Only a new positive native DIK_RETURN query authorizes early UP.
    press=await bounded(()=>observe(end),remaining());
    if(press?.source!=='native-directinput-keyboard-query'||press.dik!==28||press.value!==1||
      !Number.isSafeInteger(press.serial)||press.serial<=0||!Number.isSafeInteger(press.at)||
      press.at<downAt||press.at>=end)
      throw Error('UNKNOWN MDK2 Enter native press absent');
    release.schedule(now());
  }catch(e){error=e;closeScope(e);}
  finally{
    try{wait=await release.finish();}catch(e){if(!error){error=e;closeScope(e);}}
  }
  if(error)throw error;
  return {downAt,press,wait,menuSelectionProved:false,
    deliveryBoundary:'positive native DIK_RETURN query before independent physical UP'};
}
module.exports={select,installPollObserver,assertReady,readMenuState};
