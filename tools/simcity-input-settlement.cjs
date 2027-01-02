'use strict';
// Read-only bounded observation after a completed balanced stroke. No clearing,
// input dispatch, focus setting or identity rebinding is permitted here.
const a=require('node:assert/strict'),F=require('./simcity-focus-target.cjs');
function safe(t,kind='key'){
 a(['key','mouse'].includes(kind),'explicit pending input kind');
 const f=t.inputFacts;
 a(f&&f.complete===true&&f.valid===true,'complete valid input operands');
 a.equal(t.keyboardOwners.valid,true,'valid press fences');
 a.equal(t.keyboardOwners.active,0,'active press owner refuses settlement');
 a.equal(f.physical.active,0,'physical key held');
 a.equal(f.mouse.value,0,'mouse button held');
 for(const e of f.queue.entries){
  a.equal(e.valid,true,'malformed queued input');
  a.equal(e.type,kind,'only the completed input kind may settle');
  a.equal(e.ownerMatches,true,'foreign queued owner');
  a.equal(e.processMatches,true,'foreign queued process');
  a.equal(e.processExited,false,'dead queued process');
 }
 a.equal(t.neutral,f.queue.length===0,'neutral agrees with full operands');
 return f;
}
async function settle({request,review,observe,wait,checkpoint=()=>{},now=Date.now,timeoutMs=1500,maxSamples=61,kind='key'}){
 a(Number.isInteger(timeoutMs)&&timeoutMs>0&&timeoutMs<=1500);
 a(Number.isInteger(maxSamples)&&maxSamples>0&&maxSamples<=61);
 a(['key','mouse'].includes(kind));
 const until=now()+timeoutMs;
 for(let i=0;i<maxSamples;i++){
  checkpoint();const t=await observe(kind+'-settlement'); // caller fsyncs RAW first
  a(now()<until,'text settlement deadline');
  F.checkIdentity(request,review,t);safe(t,kind);
  if(kind==='key')a.equal(t.keyboardOwners.state,'map','completed stroke requires recorded press fences');
  if(t.neutral)return {samples:i+1,settled:true};
  a(i+1<maxSamples,'text settlement sample bound');
  await wait(Math.min(25,until-now()));
 }
 throw Error('text settlement sample bound');
}
// A click can legitimately open a different focused guest child. This is a
// read-only drain before a new screenshot/review, never an input authorization.
// Preserve process incarnation and all live DOM/window/operand checks while
// observing that transition; no capture or review identity is fabricated.
async function settleMouse({observe,wait,checkpoint=()=>{},now=Date.now,timeoutMs=1500,maxSamples=61,processId,processIncarnation}){
 a(Number.isInteger(processId)&&processId>0);a(/^[a-f0-9-]{36}$/.test(processIncarnation));
 a(Number.isInteger(timeoutMs)&&timeoutMs>0&&timeoutMs<=1500);
 a(Number.isInteger(maxSamples)&&maxSamples>0&&maxSamples<=61);
 const until=now()+timeoutMs;
 for(let i=0;i<maxSamples;i++){
  checkpoint();const t=await observe('mouse-settlement');a(now()<until,'mouse settlement deadline');
  a.equal(t.processId,processId);a.equal(t.processIncarnation,processIncarnation);
  for(const k of ['running','documentFocused','domIdentityMatches','ownerMatches','processIdentityMatches'])a.equal(t[k],true,k);
  a.equal(t.canvasFocused,t.domFocus==='canvas','raw canvas focus consistency');
  a.equal(t.stopped,false);a.deepEqual(t.observationErrors,[]);
  F.binding('mouse-drain','0'.repeat(64),t); // validate current relationships only
  safe(t,'mouse');
  if(t.neutral)return {samples:i+1,settled:true};
  a(i+1<maxSamples,'mouse settlement sample bound');await wait(Math.min(25,until-now()));
 }
 throw Error('mouse settlement sample bound');
}
module.exports={safe,settle,settleMouse};
