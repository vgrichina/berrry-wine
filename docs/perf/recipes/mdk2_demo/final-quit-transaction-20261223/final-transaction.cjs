'use strict';
const {retiredOrRetiring}=require('./retirement-caller.cjs');
function titleReady(v,key){
 return v?.file==='startscreen'&&v.scheme==='title'&&v.pending===null&&v.freeze===null&&v.loadFlag===0&&Number.isFinite(v.idle)&&v.idle>=0&&v.idle<9&&
  (key==='Escape'||(key==='Enter'&&v.showmenu===0&&v.selected===0));
}
function exitReady(v,yes=false){return v?.file==='startscreen'&&v.scheme==='menu'&&v.current==='exitconfirm'&&v.showmenu===1&&v.loadFlag===0&&v.pending===null&&v.freeze===null&&v.activeMenu>0&&v.activeMenu===v.exitMenu&&(!yes||v.highlight===0);}
async function transaction({mode,key='Escape',name,host,read,edge,wait,capture,arm,latch,now=Date.now,deadline,record}){
 const rows=[],keys=[];let sent=false;
 const check=()=>{if(now()>=deadline)throw Error('finite transaction deadline');};
 async function current(){check();const h=await host();if(retiredOrRetiring(h))throw Error('guest retiring');const r=await read();rows.push(r);check();if(r.hostOnly||!r.value||!Number.isFinite(r.value.at)||now()-r.value.at<0||now()-r.value.at>1000)throw Error('failed or stale observation');return r.value;}
 async function balanced(k){check();const release=arm(()=>edge(k,false),1500);try{keys.push({key:k,down:true,at:now()});await edge(k,true);await wait(400);}finally{try{await release.finish();}finally{keys.push({key:k,down:false,at:now()});}}}
 try{
  if(mode==='finalyes'){
   if(!exitReady(await current(),true))throw Error('active original exitconfirm selected Yes required');
   await capture(name+'-guard');
   if(!exitReady(await current(),true))throw Error('final Yes changed during capture');
   check();latch();sent=true;await balanced('Enter');
   return {normalTrustedKey:true,hostOnly:true,state:await host()};
  }
  if(!['title','returntitle','canceltitle'].includes(mode)||!['Enter','Escape'].includes(key))throw Error('transaction mode/key');
  if(mode==='canceltitle'){
   if(!exitReady(await current()))throw Error('reviewed active exit dialog required');
   await balanced('Escape');
  }else if(mode==='returntitle'){
   const v=await current();if(!(v.file==='l1'&&v.scheme==='game'&&v.loadFlag===0&&v.pending===null&&v.playdemo===null))throw Error('loaded attract required before title return');
   await balanced('Escape');
  }
  for(;;){
   const v=await current();
   if(titleReady(v,key)){
    await capture(name+'-ready');
    if(titleReady(await current(),key)){
     check();sent=true;await balanced(key);await wait(900);
     const dialog=await current();await capture(name+'-dialog');return {normalTrustedKey:true,dialog};
    }
   }
   await wait(120);
  }
 }finally{record({mode,key,rows,keys,normalTrustedKey:sent,retainedOnFailure:true,at:new Date(now()).toISOString()});}
}
module.exports={transaction,titleReady,exitReady};
