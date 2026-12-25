'use strict';
const assert = require('node:assert/strict');
const {assertRetiredState, assertEmptyCensus, createReadiness} = require('../tools/disciples2-retirement.cjs');
function state(link = null) {
  const owner = key => ({key,dead:false,memoryBytes:0,nativeBytes:0});
  return {exitCode:0,process:{exited:true,exitCode:0},stopped:true,running:false,memoryReleased:true,runtimeRetired:true,pinned:null,forcedRetirement:false,
    retirement:{workerPresent:false,startingWorkerPresent:false,threadManagerPresent:false,renderManagerPresent:false,guestError:null,renderError:null,retainedLink:link},
    input:{physicalKeys:{13:false},pending:0,queue:[],owners:['wasm','mainWasm','_keyboardInputWasm'].map(owner),held:[owner('Enter')]}};
}
function census() {
  const empty = () => ({present:false,nativeInstancePresent:false,memoryBytes:0,nativeBytes:0});
  return {pending:0,events:[],physicalKeys:{13:false},aliases:['wasm','mainWasm','_keyboardInputWasm'].map(key=>({key,...empty()})),held:[{key:'Enter',keyboardOwner:empty(),keyboardProcessPresent:false}]};
}
const audit = c => ({retirementAudit:true,pass:true,identityPurity:true,census:c});
let count=0;
for (const link of [null,{retirementComplete:true,stopped:true,workerPresent:false,legacyEndpointPresent:false}]) {
  const r=createReadiness(); assertRetiredState(state(link)); r.observe({action:'state'},state(link)); assert(r.stateReady&&!r.finishReady); r.before({action:'retirement-audit'}); assert.throws(()=>r.before({finish:true}));
  r.observe({action:'retirement-audit'},audit(census())); assert(r.finishReady); r.before({finish:true});
  r.observe({action:'capture'},{after:state(link)}); assert(r.stateReady&&!r.finishReady); assert.throws(()=>r.before({finish:true}));
  r.observe({action:'retirement-audit'},audit(census())); r.observe({action:'read'},{after:{runtimeRetired:true}}); assert(!r.stateReady&&!r.finishReady); count++;
}
const mutations={undefinedLink:s=>s.retirement.retainedLink=undefined,missingLink:s=>delete s.retirement.retainedLink,falseLink:s=>s.retirement.retainedLink=false,
  liveLink:s=>s.retirement.retainedLink={retirementComplete:true,stopped:true,workerPresent:true,legacyEndpointPresent:false},
  exit:s=>s.exitCode=1,process:s=>s.process.exited=false,processExit:s=>s.process.exitCode=1,stopped:s=>s.stopped=false,running:s=>s.running=true,
  memory:s=>s.memoryReleased=false,runtime:s=>s.runtimeRetired=false,forced:s=>s.forcedRetirement=true,pin:s=>s.pinned='pin',
  worker:s=>s.retirement.workerPresent=true,startingWorker:s=>s.retirement.startingWorkerPresent=true,thread:s=>s.retirement.threadManagerPresent=true,render:s=>s.retirement.renderManagerPresent=true,
  guestError:s=>s.retirement.guestError='error',renderError:s=>s.retirement.renderError='error',unknownError:s=>delete s.retirement.guestError,
  physical:s=>s.input.physicalKeys[13]=true,pending:s=>s.input.pending=1,queue:s=>s.input.queue.push({}),owners:s=>s.input.owners=[],owner:s=>s.input.owners[0].memoryBytes=1,native:s=>s.input.owners[0].nativeBytes=1,dead:s=>s.input.held[0].dead=true,heldOwner:s=>s.input.held[0].present=true,heldProcess:s=>s.input.held[0].keyboardProcessPresent=true};
for(const [name,mutate] of Object.entries(mutations)){const s=state();mutate(s);assert.throws(()=>assertRetiredState(s),undefined,name);const r=createReadiness();r.observe({action:'state'},state());r.observe({action:'retirement-audit'},audit(census()));r.observe({action:'mouse'},{after:s});assert(!r.stateReady&&!r.finishReady,name);assert.throws(()=>r.before({action:'retirement-audit'}),undefined,name);count++;}
for(const mutate of [c=>c.aliases=[],c=>delete c.aliases[0].present,c=>c.aliases[0].present=true,c=>c.aliases[0].nativeInstancePresent=true,c=>c.aliases[0].memoryBytes=1,c=>c.aliases[0].nativeBytes=1,c=>c.held[0].keyboardOwner.present=true,c=>c.held[0].keyboardProcessPresent=true,c=>c.events.push({}),c=>c.pending=1,c=>c.physicalKeys[13]=true]){const c=census();mutate(c);assert.throws(()=>assertEmptyCensus(c));const r=createReadiness();r.observe({action:'state'},state());assert.throws(()=>r.observe({action:'retirement-audit'},audit(c)));assert(!r.finishReady);count++;}
const r=createReadiness();assert.throws(()=>r.before({action:'retirement-audit'}));assert.throws(()=>r.before({finish:true}));r.observe({action:'capture'},{after:state()});r.before({action:'retirement-audit'});r.observe({action:'retirement-audit'},audit(census()));r.observe({action:'state'},state());assert(r.stateReady&&!r.finishReady);assert.throws(()=>r.before({finish:true}));
console.log(`Disciples retirement ${count+1} controls passed (self-contained fixtures)`);
