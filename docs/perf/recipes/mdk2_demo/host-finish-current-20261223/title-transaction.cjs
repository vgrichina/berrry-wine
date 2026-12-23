'use strict';
const {retiredOrRetiring}=require('./retirement-caller.cjs');
function ready(v,key){return v?.file==='startscreen'&&v.scheme==='title'&&v.pending===null&&v.freeze===null&&v.loadFlag===0&&v.showmenu===0&&v.idle>=0&&v.idle<9&&(key!=='Enter'||v.selected===0);}
async function titleTransaction({key,name,host,read,edge,wait,capture,now=Date.now,deadline,record}){
 if(!['Enter','Escape'].includes(key))throw Error('title key');
 const rows=[];let sent=false;
 async function current(){const h=await host();if(retiredOrRetiring(h))throw Error('title transaction guest retiring');const r=await read();rows.push(r);return r.value||{};}
 async function balanced(k){await edge(k,true);try{await wait(400);}finally{await edge(k,false);}}
 try{
  const initial=await current();
  if(!(initial.scheme==='menu'&&initial.current==='exitconfirm'&&initial.showmenu===1&&initial.loadFlag===0&&initial.pending===null))throw Error('reviewed original exit dialog required before cancel/title transaction');
  await balanced('Escape');
  for(;;){
   if(now()>=deadline)throw Error('finite title transaction readiness deadline');
   const v=await current();
   if(ready(v,key)){
    await capture(name+'-ready');
    // Capture is asynchronous: it cannot authorize a later key by itself.
    const fresh=await current();
    if(ready(fresh,key)){
     sent=true;await balanced(key);await wait(900);
     const dialog=await current();await capture(name+'-dialog');
     return {normalTrustedKey:true,dialog};
    }
   }
   await wait(120);
  }
 }finally{record({rows,normalTrustedKey:sent,retainedOnFailure:true,at:new Date(now()).toISOString()});}
}
module.exports={titleTransaction,ready};
