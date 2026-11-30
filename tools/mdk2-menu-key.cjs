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
async function select({validate,arm,down,observe,closeScope=()=>{},now=Date.now,
  monotonic=()=>performance.now()}) {
  await validate();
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
module.exports={select,installPollObserver};
