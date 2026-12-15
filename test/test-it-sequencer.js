'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../lib/it-sequencer'), 'utf8');
const api = require('../lib/it-sequencer');
const plain = x => JSON.parse(JSON.stringify(x));
const cell = (channel, command = null, parameter = null, extra = {}) =>
  ({channel, note: null, instrument: null, volume: null, command, parameter, ...extra});
function fixture(rowLists = [[]], values = [0, 255], defaults = {}) {
  const header = {compatibleVersion: 0x214, flags: 13, initialSpeed: 3, initialTempo: 125,
    instrumentCount: 2, sampleCount: 2, channels: Array.from({length: 64}, (_, index) => ({index, muted: index === 63})), ...defaults};
  const table = {compatibleVersion: header.compatibleVersion, flags: header.flags,
    orders: values.map((value, index) => ({index, value, kind: value === 255 ? 'end' : value === 254 ? 'skip' : 'pattern',
      pattern: value < 254 ? value : null})), patterns: rowLists.map((r, index) =>
      ({index, rowCount: 32, rows: Array.from({length: 32}, (_, i) => r[i] || [])}))};
  return {header, table};
}
function suite(d) {
  const make = (f, options) => d.createSequencer(f.header, f.table, options);
  const bad = (fn, code) => assert.throws(fn, e => e.name === 'ITSequenceError' && (!code || e.code === code));
  const take = (seq, n) => seq.advance({maxTicks: n}).events;
  let f = fixture([[[cell(0, null, null, {note: 0, instrument: 0, volume: 0}), cell(63, 4, 0)]]]);
  let seq = make(f), ev = take(seq, 5);
  assert.deepEqual(plain(ev.map(e => [e.row, e.tick, e.speed, e.tempo, e.startFrame, e.endFrame])),
    [[0, 0, 3, 125, 0, 882], [0, 1, 3, 125, 882, 1764], [0, 2, 3, 125, 1764, 2646],
      [1, 0, 3, 125, 2646, 3528], [1, 1, 3, 125, 3528, 4410]]);
  assert.equal(ev[0].commands[0].note, 0); assert.equal(ev[0].commands[0].instrument, 0);
  assert.equal(ev[0].commands[0].volume, 0); assert.equal(ev[0].commands[0].disposition, 'voice-pending');
  assert.equal(ev[0].commands[1].muted, true); assert.equal(ev[0].commands[1].parameter, 0);
  assert.equal(ev[1].commands.length, 0); assert.equal(ev[3].rowStart, true);
  // Neither caller input, returned event, nor state snapshot may edit transport.
  f.table.patterns[0].rows[0][0].note = 77; f.header.initialSpeed = 99;
  ev[0].commands[0].note = 88; const snap = seq.getState(); snap.loops[0].start = 30; snap.tempoMemory[0] = 15;
  seq.reset(); ev = take(seq, 1); assert.equal(ev[0].commands[0].note, 0); assert.equal(ev[0].speed, 3);
  assert.equal(seq.getState().loops[0].start, 0); assert.equal(seq.getState().tempoMemory[0], 0);

  // Rightmost speed/tempo wins, A00 is no-op, tick zero takes new BPM.
  f = fixture([[[cell(0, 1, 2), cell(1, 1, 4), cell(2, 20, 100), cell(3, 20, 150)],
    [cell(0, 1, 0), cell(1, 20, 0)]]]); seq = make(f); ev = take(seq, 6);
  assert.deepEqual(plain(ev.map(e => [e.row, e.tick, e.speed, e.tempo, e.frames])),
    [[0, 0, 4, 150, 735], [0, 1, 4, 150, 735], [0, 2, 4, 150, 735], [0, 3, 4, 150, 735],
      [1, 0, 4, 150, 735], [1, 1, 4, 150, 735]]);
  // Tempo slide memory is channel-local, survives tempo set, and T10 sets 0.
  f = fixture([[[cell(0, 20, 0x12)], [cell(0, 20, 200)], [cell(0, 20, 0)],
    [cell(0, 20, 0x10)], [cell(0, 20, 0)], [cell(1, 20, 0)], [cell(0, 20, 3)]]]);
  ev = take(make(f), 21);
  assert.deepEqual(plain(ev.map(e => e.tempo)),
    [125, 127, 129, 200, 200, 200, 200, 202, 204, 204, 204, 204, 204, 204, 204, 204, 204, 204, 204, 201, 198]);
  f = fixture([[[cell(0, 20, 32)], [cell(0, 20, 15)], [cell(0, 20, 255)],
    [cell(0, 20, 31), cell(1, 20, 15)]]]); ev = take(make(f), 12);
  assert.deepEqual(plain(ev.map(e => e.tempo)), [32,32,32,32,32,32,255,255,255,255,240,240]);

  // C is binary row number; B and C combine in either channel order. FE is
  // skipped, FF terminates, and row beyond target pattern goes to row zero.
  for (const commands of [[cell(0, 2, 1), cell(1, 3, 0x12)], [cell(0, 3, 0x12), cell(1, 2, 1)]]) {
    f = fixture([[commands], []], [0, 254, 1, 255]); ev = take(make(f), 4);
    assert.deepEqual(plain(ev.slice(3).map(e => [e.order, e.pattern, e.row, e.tick])), [[2,1,18,0]]);
  }
  f = fixture([[[cell(0, 3, 255)]], []], [0,1,255]); ev = take(make(f), 4); assert.equal(ev[3].row, 0);
  f = fixture([[[cell(0, 3, 0)]], []], [0,1,255]); ev = take(make(f), 4); assert.equal(ev[3].order, 1);
  f = fixture([[[cell(0, 2, 1), cell(1, 2, 2), cell(2, 3, 1), cell(3, 3, 2)]], [], []], [0,1,2,255]);
  ev = take(make(f), 4); assert.deepEqual([ev[3].order, ev[3].row], [2,2]);
  f = fixture([[[cell(0, 2, 250)]]]); seq = make(f); ev = take(seq, 4); assert.equal(ev.length, 3); assert.equal(seq.getState().status,'ended');
  // Empty patterns take time, including complete 32-row traversal.
  seq = make(fixture([[]], [254,0,254,255])); ev = take(seq, 100);
  assert.equal(ev.length, 96); assert.equal(ev[95].row,31); assert.equal(seq.getState().endReason,'end-order');
  assert.equal(take(seq, 1).length,0);
  seq = make(fixture([[]], [0])); assert.equal(take(seq,100).length,96); assert.equal(seq.getState().endReason,'order-list-end');
  for (const values of [[],[255],[254,255],[254,254]]) {
    seq = make(fixture([[]],values),{loop:true}); assert.equal(take(seq,2).length,0); assert.equal(seq.getState().status,'ended');
  }
  seq = make(fixture([[]], [0,254,255]),{loop:true}); ev=take(seq,98);
  assert.equal(ev[96].row,0); assert.equal(ev[96].startFrame,84672); assert.equal(seq.getState().restarts,1);

  // Explicit B00 continues only bounded increments. reset clears time/memory.
  f = fixture([[[cell(0, 2, 0)]]]); seq=make(f,{maxTicksPerAdvance:7,maxOutputs:6});
  ev=seq.advance().events; assert.equal(ev.length,6); assert.deepEqual(plain(ev.map(e=>e.tick)),[0,1,2,0,1,2]);
  assert.equal(take(seq,2)[0].startFrame,5292); seq.reset(); assert.equal(take(seq,1)[0].startFrame,0);
  const limited=make(f,{maxTicks:2}); assert.equal(take(limited,2).length,2); bad(()=>take(limited,1),'LIMIT');
  bad(()=>take(limited,1),'STATE'); limited.reset(); assert.equal(take(limited,2).length,2);

  // SB0/SB2 repeats a span twice, then advances the per-channel target.
  f=fixture([[[cell(0,19,0xb0)], [cell(0,19,0xb2)], [cell(0,3,0)]]]);
  ev=take(make(f),30); assert.deepEqual(plain(ev.filter(e=>e.rowStart).map(e=>e.row)),[0,1,0,1,0,1,2]);
  f=fixture([[[],[cell(0,19,0xb1)], [cell(0,19,0xb1)], [cell(0,3,0)]]]);
  ev=take(make(f),40); assert.deepEqual(plain(ev.filter(e=>e.rowStart).map(e=>e.row)),[0,1,0,1,2,2,3]);
  // Loop cancels earlier B/C; later C ignored; later B overrides loop.
  for(const list of [[cell(0,2,1),cell(1,19,0xb1)], [cell(0,3,0),cell(1,19,0xb1)],
    [cell(0,19,0xb1),cell(1,3,0)]]) {
    ev=take(make(fixture([[list],[]],[0,1,255])),4); assert.equal(ev[3].order,0); assert.equal(ev[3].row,0);
  }
  ev=take(make(fixture([[[cell(0,19,0xb1),cell(1,2,1)]],[]],[0,1,255])),4); assert.equal(ev[3].order,1);
  // IT loop targets survive order transitions; they are not ST3 pattern resets.
  f=fixture([[[],[cell(0,19,0xb0),cell(1,3,0)]], [[],[],[cell(0,19,0xb1)]]],[0,1,255]);
  ev=take(make(f),21); assert.deepEqual(plain(ev.filter(e=>e.rowStart).map(e=>[e.order,e.row])),
    [[0,0],[0,1],[1,0],[1,1],[1,2],[1,1],[1,2]]);
  // SE2 has three cycles, no repeated note/first-tick commands, slides skip
  // each cycle's tick zero. First SE0 suppresses any later SEx.
  f=fixture([[[cell(0,20,0x11),cell(1,19,0xe2)],[]]]); ev=take(make(f),10);
  assert.deepEqual(plain(ev.map(e=>[e.row,e.tick,e.rowCycle,e.rowStart,e.tempo])),
    [[0,0,0,true,125],[0,1,0,false,126],[0,2,0,false,127],
      [0,0,1,false,127],[0,1,1,false,128],[0,2,1,false,129],
      [0,0,2,false,129],[0,1,2,false,130],[0,2,2,false,131],[1,0,0,true,131]]);
  assert.equal(ev.slice(1,9).flatMap(e=>e.commands).length,0);
  f=fixture([[[cell(0,19,0xe0),cell(1,19,0xe3)]]]); assert.equal(take(make(f),4)[3].row,1);
  f=fixture([[[cell(0,19,0xe1),cell(1,19,0xe3)]]]); assert.equal(take(make(f),7)[6].row,1);
  f=fixture([[[cell(0,19,0xe3),cell(1,3,0)]],[]],[0,1,255]); assert.equal(take(make(f),4)[3].order,1);

  // Every tick truncates separately: 44100*2.5/127 = 868 + 14/127.
  // A fractional-carry scheduler would give 8681 at tick10: deliberately wrong.
  seq=make(fixture([[]],[0,255],{initialTempo:127})); ev=take(seq,300);
  assert.equal(ev[95].endFrame,83328); assert.ok(ev.every(e=>e.frames===868));
  for(const rate of [8000,44101,48000,192000]) {
    seq=make(fixture([[]],[0,255],{initialTempo:127}),{sampleRate:rate}); ev=take(seq,96);
    assert.equal(ev[95].endFrame,96*Math.floor(rate*5/254));
  }
  // Whole-call budgets lowerable to zero. A row is atomic and waits if its
  // commands do not fit. No state/timing advances on budget exhaustion.
  f=fixture([[[cell(0,1,2),cell(1,20,100)]]]); seq=make(f);
  assert.equal(seq.advance({maxCommands:1}).yieldReason,'command-budget'); assert.equal(seq.getState().totalTicks,0);
  assert.equal(seq.advance({maxOutputs:0}).events.length,0); assert.equal(seq.getState().totalTicks,0);
  const part=seq.advance({maxTicks:2,maxCommands:2}); assert.equal(part.commandsUsed,2); assert.equal(part.events.length,2);
  assert.equal(seq.advance({maxTicks:1,maxCommands:0}).events[0].row,1);
  for(const key of Object.keys(d.LIMITS)) bad(()=>make(f,{[key]:d.LIMITS[key]+1}),'INVALID');
  bad(()=>make(f,{maxCells:1}),'LIMIT'); bad(()=>make(f,{maxRows:0}),'LIMIT');
  bad(()=>make(f,{sampleRate:7999})); bad(()=>make(f,{loop:1}));
  bad(()=>seq.advance({maxTicks:5000})); bad(()=>seq.advance({maxCommands:-1}));
  // Malformed input, undefined effects and ambiguous timing fail with context.
  for(const param of [0x02,0x01,0xf1]) {
    const q=make(fixture([[[cell(7,19,param)]]]));
    assert.throws(()=>take(q,1),e=>e.code==='UNSUPPORTED'&&e.context.order===0&&e.context.pattern===0&&e.context.row===0&&e.context.channel===7&&e.context.parameter===param);
  }
  // First tick suppressed by SE0 is observable even for higher-channel A/T/B.
  ev=take(make(fixture([[[cell(0,19,0xe0),cell(1,1,7),cell(2,20,99),cell(3,2,1)]]])),8);
  assert.equal(ev[0].commands[0].applied,true); assert.equal(ev[0].commands[1].applied,false);
  assert.equal(ev[0].commands[1].timingApplied,true);
  assert.equal(ev[0].speed,7); assert.equal(ev[0].tempo,125); assert.equal(ev[7].order,0); assert.equal(ev[7].row,1);
  // Break is immediate after this cycle, but SE2 carries two more suppressed
  // cycles into the destination pattern (three cycles there, no new notes).
  ev=take(make(fixture([[[cell(0,19,0xe2),cell(1,3,7)]],[]],[0,1,255])),16);
  assert.deepEqual(plain(ev.filter(e=>e.tick===0).map(e=>[e.order,e.row,e.rowStart])),
    [[0,0,true],[1,7,false],[1,7,false],[1,7,false],[1,8,true],[1,9,true]]);
  for (const commands of [[cell(0,19,0xb1),cell(1,19,0xe1)], [cell(0,19,0xe1),cell(1,19,0xb1)]]) {
    ev=take(make(fixture([[commands]])),10);
    assert.deepEqual(plain(ev.filter(e=>e.tick===0).map(e=>[e.row,e.rowStart])),
      [[0,true],[0,false],[1,true],[2,true]]);
  }
  for(const cmd of [27,28,29,30,31]) bad(()=>take(make(fixture([[[cell(0,cmd,0)]]])),1),'UNSUPPORTED');
  for(const update of [x=>x.header.initialSpeed=0,x=>x.header.initialTempo=31,
    x=>x.table.flags=0,x=>x.table.orders[0].pattern=3,x=>x.table.patterns[0].rowCount=33,
    x=>x.table.patterns[0].rows[0]=[cell(1),cell(0)],x=>x.table.patterns[0].rows[0]=[cell(0),cell(0)],
    x=>x.table.patterns[0].rows[0]=[cell(64)],x=>x.table.patterns[0].rows[0]=[cell(0,1,null)],
    x=>x.table.patterns[0].rows[0]=[cell(0,null,null,{instrument:3})],
    x=>x.table.patterns[0].rows[0]=[cell(0,null,null,{volume:125})]]) {
    f=fixture(); update(f); bad(()=>make(f));
  }
  // Irregular advancement must yield exactly the same event sequence.
  f=fixture([[[cell(0,20,0x12)], [cell(0,19,0xe2)], [cell(0,3,0)]]]);
  const whole=take(make(f),100), pieces=[], q=make(f);
  for(let i=0;i<50&&q.getState().status==='running';i++) pieces.push(...take(q,i%4+1));
  assert.deepEqual(plain(pieces),plain(whole));
}
suite(api);
const context={}; vm.runInNewContext(source,context); suite(context.ITSequencer);
const mutants=[
  ['tick-zero tempo','if (p >= 32) s.tempo = p;','if (p >= 32) s.tempo = 125;'],
  ['speed no-op','if (e.command === 1 && e.parameter) s.speed = e.parameter;','if (false) s.speed = e.parameter;'],
  ['tempo memory','s.slides[c] = s.tempoMemory[c];','s.slides[c] = p ? s.tempoMemory[c] : 0;'],
  ['slides on tick zero','if (s.tick !== 0) {','if (true) {'],
  ['C binary row','s.breakRow = p;','s.breakRow = Math.floor(p / 16) * 10 + p % 16;'],
  ['B ignored','s.jump = p;','s.jump = null;'],
  ['loop count','l.count = n; take = true;','l.count = n + 1; take = true;'],
  ['delay last wins','if (!s.rowDelaySet) { s.rowDelaySet = true; s.delayRemaining = n; }','s.rowDelaySet = true; s.delayRemaining = n;'],
  ['fractional rounding','Math.floor(sampleRate * 5 / (2 * s.tempo))','Math.round(sampleRate * 5 / (2 * s.tempo))'],
  ['unsupported discard',"if (e.command !== null && e.command > 26)","if (false)"],
  ['command cap','if (count > commands - used)','if (false)'],
  ['row cycle retrigger','if (s.delayRemaining) { s.delayRemaining--; s.rowCycle++; }','if (false) { s.delayRemaining--; s.rowCycle++; }']
];
for(const [name,from,to] of mutants) {
  assert.ok(source.includes(from),name);const c={};vm.runInNewContext(source.replace(from,to),c);
  assert.throws(()=>suite(c.ITSequencer),undefined,name+' must be RED');
}
console.log('PASS IT sequencer authored timing/control/budget/browser fixtures; '+mutants.length+' corrupted-control mutants RED');
