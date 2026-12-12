'use strict';
const assert = require('node:assert/strict');
const {moduleBytes, cell, browser} = require('./test-it-renderer');
const api = require('../lib/it-renderer');
const active = p => p.getState().voice.voices.filter(v => v && !v.ended);
// Literal authored compressed IT modules. No original media/reference runtime.
function cases() {
  const out = [];
  for (const flags of [5,13,21,29,37,45,53,61]) for (const kind of ['fade','envelope']) {
    const prefix = [[cell(null,null,60,1)], [cell(null,null,kind === 'fade' ? 120 : null)], ...Array.from({length:8},()=>[cell()])];
    const env = kind === 'envelope' ? [[1,'volume',[[0,64],[2,0]]]] : [];
    for (const [action,last] of [
      ['empty',cell()], ['cut',cell(null,null,254)], ['off',cell(null,null,255)],
      ['volume',cell(null,null,null,null,32)], ['slide',cell(5,4)],
      ['note',cell(null,null,60)], ['instrument-note',cell(null,null,60,1)],
      ['G-key',cell(7,4,60)], ['G-instrument-key',cell(7,4,60,1)],
      ['G-only',cell(7,4)], ['G-instrument',cell(7,4,null,1)],
      ['L-key',cell(12,2,60)], ['volume-G-key',cell(null,null,60,null,195)],
      ['new-instrument-G',cell(7,4,60,2)]
    ]) out.push({name:`${kind}-${flags}-${action}`,flags,kind,action,speed:1,c5:[8363,8363],fadeouts:[[1,128]],envelopes:env,rows:[...prefix,[last],[cell()]],count:12});
  }
  for (const nna of [0,1,2,3]) for (const kind of ['fade','envelope']) out.push({
    name:`background-${kind}-${nna}`,kind,nna:[nna,0],speed:1,c5:[8363,8363],fadeouts:[[1,128]],
    envelopes:kind==='envelope'?[[1,'volume',[[0,64],[2,0]]]]:[],
    rows:[[cell(null,null,60,1)],[cell(null,null,kind==='fade'?120:null)],...Array.from({length:8},()=>[cell()]),[cell(null,null,60,2)],[cell()]],count:12});
  for (const action of ['G-key','G-only']) out.push({name:'physical-'+action,kind:'physical',action,speed:1,c5:[8363,8363],samples:[{pcm:[32,-32,0,0],loop:null}],rows:[[cell(null,null,60,1)],[action==='G-key'?cell(7,4,60,1):cell(7,4)]],count:3});
  for (const flags of [13,45]) for (const final of [0,32]) for (const carry of [false,true]) for (const action of ['note','G-key','G-only','G-instrument','new-instrument-G']) {
    out.push({name:`revive-${flags}-${final}-${carry}-${action}`,flags,action,kind:'revive',speed:1,c5:[8363,8363],nna:[1,0],fadeouts:[[1,128]],
      envelopes:[[1,'volume',[[0,64],[2,final]],carry?9:1],[1,'pan',[[0,0],[20,10]],9],[1,'pitch',[[0,0],[20,0]],9]],
      rows:[[cell(null,null,60,1)],...Array.from({length:8},()=>[cell()]),[cell(7,4,null,1)],
        [action==='note'?cell(null,null,60,1):action==='G-key'?cell(7,4,60,1):action==='G-only'?cell(7,4):action==='new-instrument-G'?cell(7,4,60,2):cell(7,4,null,1)], [cell(null,null,60,2)]],count:12});
  }
  for(const flags of [13,45]) for(const final of [0,32]) out.push({name:`carry-reset-${flags}-${final}`,flags,speed:1,c5:[8363,8363],envelopes:[[1,'volume',[[0,64],[2,final]],9]],rows:[[cell(null,null,60,1)],[cell()],[cell()],[cell()],[cell(null,null,60,1)]],count:6});
  out.push({name:'obsolete-renderer-guard',speed:1,c5:[8000,8000],rate:8000,rows:[[cell(null,null,60,1)],[cell()],[cell(7,4,72)]],envelopes:[[1,'volume',[[0,64],[1,0]]]],count:4});
  out.push({name:'obsolete-carry-guard',speed:1,c5:[8363,8363],envelopes:[[1,'volume',[[0,32]],9]],rows:[[cell(null,null,60,1)],[cell(null,null,62,1)]],count:3});
  out.push({name:'silent-physical-end',speed:1,c5:[8363,8363],samples:[{pcm:Array.from({length:2000},()=>32),loop:null}],fadeouts:[[1,128]],rows:[[cell(null,null,60,1)],[cell(null,null,120)]],count:16});
  out.push({name:'carry-after-cut',speed:1,c5:[8363,8363],fadeouts:[[1,128]],envelopes:[[1,'volume',[[0,64],[2,32]],9]],rows:[[cell(null,null,60,1)],[cell()],[cell()],[cell()],[cell(null,null,254)],[cell(null,null,60,1)]],count:7});
  return out;
}
function suite(r = api) {
  const make = o => r.createRenderer(moduleBytes(o),8363);
  for (const kind of ['fade','envelope']) {
    const c=cases().find(c=>c.kind===kind&&c.flags===13&&c.action==='empty'),p=make(c);
    p.render(167*10);
    const v=active(p)[0],m=p.getState().mixer.voices.find(m=>m&&m.id===v.id);
    assert.equal(v.foreground,true);assert.equal(v.noteEnded,true);assert.equal(v.ended,false);
    assert.equal(v.fade,kind==='fade'?0:65536);assert.equal(v.envelopes.volume.position,9);
    assert.equal(m.cursor,6);assert.equal(v.volumeQ16,0); // 1670 frames modulo 64.
    const id=v.id;p.render(167);assert.equal(active(p)[0].id,id);
    assert.equal(p.getState().mixer.voices.find(m=>m&&m.id===id).cursor,45);
    p.stop();assert.equal(p.getState().voice,null);p.reset();p.render(1);assert.equal(active(p)[0].noteEnded,false);p.dispose();
  }
  for (const c of cases().filter(c=>['fade','envelope'].includes(c.kind)&&c.flags===13&&['G-key','G-instrument-key','L-key','volume-G-key','note','instrument-note'].includes(c.action))) {
    const p=make(c);p.render(167*10);const id=active(p)[0].id;
    p.render(1);const v=active(p)[0];assert.notEqual(v.id,id,c.name+' fresh incarnation');
    assert.equal(v.noteEnded,false);assert.equal(v.fade,65536);assert.equal(v.envelopes.volume.position,0);
    assert.equal(p.getState().mixer.voices.find(m=>m&&m.id===v.id).cursor,1,c.name+' restart cursor');p.dispose();
  }
  for(const c of cases().filter(c=>c.name.startsWith('background-'))) {
    const p=make(c);p.render(167*10);const id=active(p)[0].id;p.render(1);
    assert.ok(!active(p).some(v=>v.id===id),c.name+' no silent tail leak');assert.equal(active(p).length,1);p.dispose();
  }
  // Instrument-only G preserves the sample owner and resets only volume at
  // logical envelope end. Carry decides which other envelope counters survive.
  for(const flags of [13,45]) for(const final of [0,32]) for(const carry of [false,true]) {
    const c=cases().find(c=>c.name===`revive-${flags}-${final}-${carry}-note`),p=make(c);
    p.render(167*9);const id=active(p)[0].id;p.render(1);let v=active(p)[0];
    assert.equal(v.id,id);assert.equal(v.envelopes.volume.position,carry?10:0);
    assert.equal(v.envelopes.pan.position,10);assert.equal(v.envelopes.pitch.position,10);
    p.render(166);p.render(1);v=active(p).find(v=>v.foreground);
    assert.notEqual(v.id,id);assert.equal(v.envelopes.volume.position,carry?11:0);
    assert.equal(v.fade,carry&&final===32?49152:65536);
    if(!carry&&final===0) assert.equal(active(p).length,2,'revived NNA background remains audible');p.dispose();
  }
  for(const c of cases().filter(c=>c.name.startsWith('carry-reset-'))) {
    const p=make(c);p.render(167*4);p.render(1);const v=active(p)[0];assert.equal(v.envelopes.volume.position,0);p.dispose();
  }
  { const p=make(cases().find(c=>c.name==='revive-13-32-false-G-instrument'));p.render(167*10+1);assert.equal(active(p)[0].fade,49152);assert.equal(active(p)[0].envelopes.volume.position,1);p.dispose(); }
  const held=make(cases().find(c=>c.name==='fade-13-empty'));held.render(167*40);
  assert.equal(active(held).length,1);assert.equal(active(held)[0].fade,0);
  assert.equal(active(held)[0].envelopes.volume.position,39);held.dispose();
  // Physical exhaustion disconnects ownership; G without a key cannot revive.
  const p=make(cases().find(c=>c.name==='physical-G-only'));p.render(335);assert.equal(active(p).length,0);p.dispose();
  // Silent NNA replacement needs a transient second slot; no implicit stealing.
  const c=cases().find(c=>c.kind==='fade'&&c.flags===13&&c.action==='G-key');
  const one=moduleBytes({...c,nna:[1,0]});const q=r.createRenderer(one,8363,{maxVoices:2});q.render(167*12);assert.equal(active(q).length,1);q.dispose();
  const exhausted=r.createRenderer(one,8363,{maxVoices:1});
  assert.throws(()=>exhausted.render(167*12),e=>e.code==='LIMIT');exhausted.dispose();
  const cut=make(cases().find(c=>c.name==='carry-after-cut'));cut.render(167*5+1);assert.equal(active(cut)[0].fade,40960);assert.equal(active(cut)[0].envelopes.volume.position,0);cut.dispose();
  const end=make(cases().find(c=>c.name==='silent-physical-end'));end.render(1670);
  assert.equal(active(end)[0].noteEnded,true);end.render(400);assert.equal(active(end).length,0);end.dispose();
  // An unrelated channel cannot take a silent foreground's owned slot.
  const two=moduleBytes({speed:1,c5:[8363,8363],fadeouts:[[1,128]],rows:[[cell(null,null,60,1)],[cell(null,null,120)],...Array.from({length:8},()=>[cell()]),[cell(null,null,60,1,null,1)]]});
  const bounded=r.createRenderer(two,8363,{maxVoices:1});bounded.render(1670);
  assert.throws(()=>bounded.render(1),e=>e.code==='LIMIT');bounded.dispose();
}
function main() {
  suite();suite(browser().renderer);
  const mutations=[
    ['foreground end','it-voice-state',"v.noteEnded = true;","v.noteEnded = true; v.ended = true;"],
    ['G after logical end','it-voice-state','!prev.noteEnded &&',''],
    ['volume reset','it-voice-state','if (resetEndedVolume) envelopes.volume.position = -1;',''],
    ['carry fade','it-voice-state','fade: endedCarry ? prev.fade : 65536','fade: 65536'],
    ['instrument-only note memory','it-voice-state','prev.noteSet = false;','prev.noteSet = true;'],
    ['NNA logical reset','it-voice-state','prev.foreground = false; prev.noteEnded = false;','prev.foreground = false;'],
    ['background leak','it-voice-state',"end(v, 'silent-background');",'v.ended = false;'],
  ];
  for(const [name,file,from,to] of mutations)assert.throws(()=>suite(browser({[file]:[from,to]}).renderer),undefined,name+' RED');
  console.log('PASS silent foreground ownership, logical end/retrigger/G, NNA retirement, physical end/reset; '+mutations.length+' mutants RED');
}
if(require.main===module)main();
module.exports={cases,suite};
