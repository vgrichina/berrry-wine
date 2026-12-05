'use strict';
const {performance}=require('perf_hooks');
const {validateInputCommand}=require('./control-input-command.cjs');
// Bytes are retained until LF; a fatal decoder runs only on complete frames.
// Lifetime limits bound even consumed commands, ids and reply count.
function createQueue({send,publish,guard=()=>{},stop=()=>{},timeoutMs=60000,maxCommands=256,maxBytes=262144,maxLineBytes=4096,now=()=>performance.now()}){
 for(const n of [timeoutMs,maxCommands,maxBytes,maxLineBytes])if(!Number.isSafeInteger(n)||n<=0||n>2147483647)throw Error('positive finite limits required (at most 2147483647)');
 let fragment=Buffer.alloc(0),bytes=0,count=0,ids=new Set(),waiting=[],busy=false,timer,deadline=0,quitAcknowledged=false;
 const state={failure:null,lastAcknowledgedBatch:null,lastAcknowledgedId:null,pending:null,guestExit:null,guestEOF:false,controllerExit:null};
 function fail(e){if(!state.failure){state.failure=String(e);state.controllerExit=1;waiting=[];fragment=Buffer.alloc(0);clearTimeout(timer);try{stop()}catch{}}return false}
 function boundary(){if(state.failure||state.guestEOF||state.guestExit)return false;if(busy&&now()>=deadline)return fail(Error('ACK timeout; completion UNKNOWN'));try{guard();if(state.failure||state.guestEOF||state.guestExit)return false;if(busy&&now()>=deadline)return fail(Error('ACK timeout; completion UNKNOWN'));return true}catch(e){return fail(e)}}
 function command(v){
  if(!v||typeof v!=='object'||Array.isArray(v))throw Error('command object required');
  if(Object.hasOwn(v,'cmd'))return validateInputCommand(v);
  if(typeof v.action!=='string'||!v.action||Object.hasOwn(v,'id'))throw Error('action envelope required');
  // run.js owns action vocabulary, including action:png and snapshot-load.
  return v;
 }
 function feed(chunk){
  if(!boundary())return false;
  if(quitAcknowledged)return fail(Error('quit already acknowledged'));
  try{
   const b=Buffer.from(chunk);if(bytes+b.length>maxBytes)throw Error('queue byte limit');bytes+=b.length;
   let start=0;
   for(let i=0;i<b.length;i++)if(b[i]===10){
    const line=Buffer.concat([fragment,b.subarray(start,i)]);fragment=Buffer.alloc(0);start=i+1;
    if(line.length>maxLineBytes)throw Error('frame byte limit');
    const q=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(line));
    if(!q||!Object.hasOwn(q,'id')||!Object.hasOwn(q,'cmd')||Object.keys(q).length!==2||typeof q.id!=='string'||! /^[A-Za-z0-9_-]{1,80}$/.test(q.id))throw Error('invalid queue envelope');
    if(ids.has(q.id))throw Error('duplicate id');if(++count>maxCommands)throw Error('command count limit');
    ids.add(q.id);waiting.push({id:q.id,cmd:command(q.cmd)});
   }
   fragment=Buffer.concat([fragment,b.subarray(start)]);if(fragment.length>maxLineBytes)throw Error('partial frame byte limit');
   void drain();return true;
  }catch(e){return fail(e)}
 }
 async function drain(){
  if(busy||!waiting.length||!boundary())return;
  if(quitAcknowledged){fail(Error('commands after quit'));return}
  const q=waiting.shift();busy=true;deadline=now()+timeoutMs;state.pending={...q,status:'UNKNOWN'};
  timer=setTimeout(()=>fail(Error('ACK timeout; completion UNKNOWN')),timeoutMs);
  try{
   const value=await send(q.cmd);
   if(!boundary())return;
   state.lastAcknowledgedId=q.id;
   if(Number.isSafeInteger(value?.batch))state.lastAcknowledgedBatch=value.batch;
   state.pending.status='ACKNOWLEDGED';
   // Publisher must be synchronous and atomic: no asynchronous success race.
   const result=publish(q.id,{ok:true,value});
   if(result?.then)throw Error('asynchronous publisher forbidden');
   if(q.cmd.action==='quit')quitAcknowledged=true;
   state.pending=null;
  }catch(e){fail(e)}finally{clearTimeout(timer);busy=false;if(!state.failure)void drain()}
 }
 function eof(){state.guestEOF=true;if(!quitAcknowledged||state.pending||waiting.length||fragment.length)fail(Error(fragment.length?'EOF with partial frame':'guest EOF'));else if(!state.failure&&state.guestExit?.code===0)state.controllerExit=0}
 function exit(code,signal=null){state.guestExit={code,signal};if(code!==0||signal)fail(Error('guest exit failure'));else if(state.guestEOF&&quitAcknowledged&&!state.failure)state.controllerExit=0}
 return {feed,fail,check:boundary,eof,exit,state:()=>JSON.parse(JSON.stringify(state)),inputEnd(){if(fragment.length)fail(Error('queue EOF with partial frame'))}};
}
module.exports={createQueue};
