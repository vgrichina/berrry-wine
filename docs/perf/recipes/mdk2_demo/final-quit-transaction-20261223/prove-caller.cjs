'use strict';
const assert=require('node:assert/strict');
const {observe,readyToFinish}=require('./retirement-caller.cjs');
async function prove(){
 const fs=require('node:fs'),vm=require('node:vm');
 const browser=fs.readFileSync(__dirname+'/browser.cjs','utf8');
 const wrapper=browser.match(/async function workerRead\(kind,allowStartupPending=false\)\{return observe\(\{host:state,guest:k=>liveWorkerRead\(k,allowStartupPending\),kind,finalOnly\}\);\}/)?.[0];
 assert(wrapper,'actual caller must route all guest reads through host guard');
 assert(browser.includes("case'finalyes':return finalTransaction({...q,mode:'finalyes'});"));
 assert(browser.includes('if(!readyToFinish(s))'));
 const terminal={running:false,stopped:true,exitCode:0,runtimeRetired:true,renderRetired:true,memoryReleased:true,forcedRetirement:false,settings:{mainWorker:false},attachedWorkers:[],retirementError:null,pinned:null};
 let guestReads=0;const guest=async kind=>{guestReads++;return {kind,live:true};};
 const rows=[];
 async function check(name,state,finalOnly,expectedReads,expectedReady){const before=guestReads;const actual=vm.runInNewContext('('+wrapper+')',{observe,state:async()=>state,liveWorkerRead:guest,finalOnly});const result=await actual('menu');assert.equal(guestReads-before,expectedReads,name);assert.equal(readyToFinish(state),expectedReady,name);rows.push({name,guestReads:guestReads-before,readyToFinish:readyToFinish(state),result});}
 await check('retired host absent Worker',terminal,false,0,true);
 const live={...terminal,running:true,stopped:false,runtimeRetired:false,renderRetired:false,memoryReleased:false,settings:{mainWorker:true},attachedWorkers:[{url:'guest-worker.js'}]};
 await check('live original game',live,false,1,false);
 await check('live original attract reload',live,false,1,false);
 await check('final Yes promotional interval suppresses guest read',live,true,0,false);
 for(const [name,patch] of Object.entries({memory:{memoryReleased:false},guestWorker:{settings:{mainWorker:true}},renderWorker:{attachedWorkers:[{url:'render-worker.js'}]},runtime:{runtimeRetired:false},render:{renderRetired:false},forced:{forcedRetirement:true},error:{retirementError:'timeout'},pinned:{pinned:'held'},exit:{exitCode:1}}))await check('incomplete '+name,{...terminal,...patch},true,0,false);
 return {pass:true,rows,guestReads,actualCallerModule:require.resolve('./retirement-caller.cjs')};
}
module.exports={prove};if(require.main===module)prove().then(v=>console.log(JSON.stringify(v,null,2))).catch(e=>{console.error(e);process.exitCode=1;});
