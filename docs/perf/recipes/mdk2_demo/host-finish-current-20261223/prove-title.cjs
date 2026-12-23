'use strict';
const assert=require('node:assert/strict'),{titleTransaction}=require('./title-transaction.cjs');
async function prove(){
 const fs=require('node:fs');
 const browser=fs.readFileSync(__dirname+'/browser.cjs','utf8');
 assert(browser.includes("const {titleTransaction}=require('./title-transaction.cjs');"));
 assert(browser.includes("case'canceltitlekey':return titleTransaction({key:q.key,name:q.name,host:retirementState,read:()=>workerRead('menu'),edge,wait:"));
 const dialog={scheme:'menu',current:'exitconfirm',showmenu:1,loadFlag:0,pending:null};
 const ready={file:'startscreen',scheme:'title',pending:null,freeze:null,loadFlag:0,showmenu:0,idle:0.1,selected:0};
 const live={stopped:false,runtimeRetired:false,memoryReleased:false,settings:{mainWorker:true}};
 const rows=[];
 async function one(name,sequence,{failWait=false,retire=false,expectKey=false}={}){
  let time=0,reads=0,keys=[],captures=[],receipt,error=null;
  try{await titleTransaction({key:'Enter',name:'proof',host:async()=>retire&&reads>0?{...live,stopped:true}:live,read:async()=>({value:sequence[Math.min(reads++,sequence.length-1)]}),edge:async(k,down)=>keys.push({k,down}),wait:async ms=>{time+=ms;if(failWait&&keys.some(x=>x.k==='Enter'&&x.down))throw Error('authored hold failure');},capture:async name=>{captures.push(name);},now:()=>time,deadline:30000,record:r=>receipt=r});}catch(e){error=String(e);}
  assert.equal(keys.some(x=>x.k==='Enter'&&x.down),expectKey,name);
  for(const key of ['Escape','Enter'])assert.equal(keys.filter(x=>x.k===key&&x.down).length,keys.filter(x=>x.k===key&&!x.down).length,name+' release');
  assert(receipt?.retainedOnFailure,name);rows.push({name,reads,keys,captures,error,retainedRows:receipt.rows.length,normalTrustedKey:receipt.normalTrustedKey});
 }
 await one('current readiness key follows capture and fresh recheck',[dialog,ready,ready,{scheme:'menu',current:'diff'}],{expectKey:true});
 await one('loading then current readiness',[dialog,{...ready,loadFlag:1},ready,ready,{scheme:'menu',current:'diff'}],{expectKey:true});
 await one('capture-stale original attract no Enter',[dialog,ready,{...ready,file:'l1',scheme:'game',idle:-1}],{});
 await one('selection changed after capture no Enter',[dialog,ready,{...ready,selected:1}],{});
 await one('old 13.2 second handoff gap expires idle eligibility',[dialog,{...ready,idle:13.655}],{});
 await one('wrong initial dialog no keys',[{...dialog,current:'diff'}],{});
 await one('retirement after cancel no guest read',[dialog,ready],{retire:true});
 await one('Enter hold failure still releases key',[dialog,ready,ready],{failWait:true,expectKey:true});
 return {pass:true,cases:rows.length,rows};
}
module.exports={prove};if(require.main===module)prove().then(r=>console.log(JSON.stringify(r,null,2))).catch(e=>{console.error(e);process.exitCode=1;});
