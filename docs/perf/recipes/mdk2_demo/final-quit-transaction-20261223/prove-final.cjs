'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {transaction,titleReady,exitReady}=require('./final-transaction.cjs'),{observe}=require('./retirement-caller.cjs');
const browser=fs.readFileSync(__dirname+'/browser.cjs','utf8');
const wrapper=browser.match(/async function workerRead\(kind,allowStartupPending=false\)\{return observe\(\{host:state,guest:k=>liveWorkerRead\(k,allowStartupPending\),kind,finalOnly\}\);\}/)[0];
const implementation=browser.slice(browser.indexOf('function armRelease('),browser.indexOf('const rl=readline'));
const live={stopped:false,runtimeRetired:false,memoryReleased:false,settings:{mainWorker:true}},title={file:'startscreen',scheme:'title',pending:null,freeze:null,loadFlag:0,showmenu:0,idle:1,selected:0},exit={...title,scheme:'menu',current:'exitconfirm',showmenu:1,activeMenu:100,exitMenu:100,highlight:0},attract={...title,file:'l1',scheme:'game',current:'quitconfirm',idle:-1,playdemo:null};
async function prove(){
 const rows=[];
 async function one(name,sequence,opts={}){
  let t=0,n=0,keys=[],captures=[],receipt,error=null,latch=false,releaseFired=0;
  const timers=[];
  const context={setTimeout:(fn,ms)=>{const timer={active:true,at:t+ms,fn:async()=>{releaseFired++;await fn();}};timers.push(timer);return timer;},clearTimeout:timer=>{timer.active=false;},assert,observe,finalOnly:false,retiredOrRetiring:require('./retirement-caller.cjs').retiredOrRetiring,readyToFinish:()=>false,wc:{deadline:30000},Date:class extends Date{static now(){return t;}},life:{checkpoint(){},async run(_,fn){return fn();}},failed:null,log(){},save:(name,v)=>receipt=v,transaction:args=>transaction({...args,now:()=>t}),retirementState:async()=>opts.retire&&n>0?{...live,stopped:true}:live,state:async()=>opts.retire&&n>0?{...live,stopped:true}:live,liveWorkerRead:async()=>{if(opts.readFail&&n>0)throw Error('observation failed');const v=sequence[Math.min(n++,sequence.length-1)];return {value:{...v,at:opts.stale?-5000:t}};},edge:async(k,down)=>{keys.push({k,down,t});if(down&&opts.downFail){t+=1600;for(const timer of timers)if(timer.active&&timer.at<=t){timer.active=false;await timer.fn();}throw Error('delayed DOWN failure');}},delay:async ms=>{t+=ms;if(opts.holdFail&&keys.length)throw Error('hold failed');},capture:async name=>{captures.push(name);if(opts.captureGap)t+=opts.captureGap;},armRelease:up=>{const timer={active:true,at:t+1500,async fn(){releaseFired++;await up();}};timers.push(timer);return {async finish(){if(timer.active){timer.active=false;await up();}}};}};
  vm.createContext(context);vm.runInContext(wrapper+'\n'+implementation+'\nthis.invoke=handle;',context);
  try{await context.invoke({action:opts.final?'finalyes':'transaction',mode:opts.mode||'title',key:opts.key||'Escape',name:'proof'});}catch(e){error=String(e);}
  latch=vm.runInContext('finalOnly',context);
  assert.equal(keys.some(k=>k.k===(opts.final?'Enter':opts.key||'Escape')&&k.down),!!opts.sent,name+' '+error);
  assert.equal(keys.filter(k=>k.down).length,keys.filter(k=>!k.down).length,name+' balanced release');
  assert(receipt?.retainedOnFailure,name+' evidence');
  if(opts.final)assert.equal(latch,!!opts.sent,name+' host-only latch');
  if(opts.downFail)assert.equal(releaseFired,1,name+' independent timer');
  rows.push({name,guestReads:n,keys,captures,receipt,error,latch,releaseFired});
 }
 const prior=JSON.parse(fs.readFileSync(__dirname+'/retained-title-sequence.json'));
 assert.equal(prior.provenance.totalRows,143);
 const loading=prior.loading.value,loaded=prior.loaded.value;
 assert.equal(loaded.showmenu,1);assert.equal(loaded.current,'pause');assert(titleReady(loaded,'Escape'));assert(!titleReady(loaded,'Enter'));
 await one('retained loading then title stale Pause permits Escape',[loading,loaded,loaded,exit],{sent:true});
 await one('loading never sends key',[loading],{});
 await one('stale Pause never authorizes Enter',[loaded],{key:'Enter'});
 await one('inactive quitconfirm is not active dialog',[attract],{final:true});
 await one('active visible native exitconfirm selected Yes',[exit,exit],{final:true,sent:true});
 await one('selected No refuses final Yes',[{...exit,highlight:1}],{final:true});
 await one('native active pointer disagreement refuses',[{...exit,activeMenu:101}],{final:true});
 await one('confirmation changed during capture',[exit,{...exit,current:'pause'}],{final:true});
 await one('capture then 10s attract transition refuses Escape',[title,attract],{captureGap:10001});
 await one('capture-stale Enter selected change',[title,{...title,selected:1}],{key:'Enter'});
 await one('failed observation refuses key',[title],{readFail:true});
 await one('stale observation refuses key',[title],{stale:true});
 await one('retirement suppresses later guest reads',[title],{retire:true});
 await one('bounded deadline refuses late capture',[title],{captureGap:30001});
 await one('hold failure still releases Escape',[title],{sent:true,holdFail:true});
 await one('independent release fires during delayed DOWN failure',[title],{sent:true,downFail:true});
 await one('reviewed cancel and immediate New Game',[exit,title,title,{...exit,current:'diff'}],{mode:'canceltitle',key:'Enter',sent:true});
 await one('loaded attract return through stale Pause to final dialog',[attract,loading,loaded,loaded,exit],{mode:'returntitle',sent:true});
 return {pass:true,at:new Date().toISOString(),kind:'actual handle/finalTransaction/workerRead wrapper with injected transports, not runtime proof',cases:rows.length,retainedSequence:{provenance:prior.provenance,loading,loaded},rows};
}
module.exports={prove};if(require.main===module)prove().then(r=>console.log(JSON.stringify(r,null,2))).catch(e=>{console.error(e);process.exitCode=1;});
