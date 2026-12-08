'use strict';

// The E1 locals knobs (docs/toyvm-uop-locals.md) against L1, the oracle. Each
// knob is read when uop-wasm.js loads, so every configuration runs in its own
// child process: temps in locals (@tmp), window slots (@win), per-loop register
// promotion (@promo), the loop-entry range proof (@range), the packed µop head
// (@pack), all of them stacked, and callSafe off (@spill). Each child runs the
// µop-only programs most likely to break a knob -- window wraps and the VGA
// key block (range), self-modifying code (range proof invalidation, slot
// homes), narrow writes to promoted registers, far calls (callSafe saves) --
// in the loop and naive shapes, and must leave every register, all of RAM, the
// frame, the screen and the dispatch count exactly as L1 does.

const assert = require('assert');
const path = require('path');
const { execFileSync } = require('child_process');

const CONFIGS = {
  tmp: { TOYVM_TEMPLOC: '1' },
  win: { TOYVM_TEMPLOC: '1', TOYVM_WINSLOT: '1' },
  promo: { TOYVM_TEMPLOC: '1', TOYVM_WINSLOT: '1', TOYVM_PROMOTE: '1' },
  range: { TOYVM_TEMPLOC: '1', TOYVM_WINSLOT: '1', TOYVM_RANGE: '1' },
  pack: { TOYVM_PACK: '1' },
  all: { TOYVM_TEMPLOC: '1', TOYVM_WINSLOT: '1', TOYVM_PROMOTE: '1', TOYVM_RANGE: '1', TOYVM_PACK: '1' },
  spill: { TOYVM_CALLSAFE: '0' },
};

async function child(name) {
  const W = require('../tools/toyvm/uop-wasm');
  const wat = W.e1Wat();
  const env = CONFIGS[name];
  // the knob is really in the module
  if (env.TOYVM_TEMPLOC) assert.ok(/\(local \$t0 i32\)/.test(wat), `${name}: no temp locals`);
  if (env.TOYVM_PACK) assert.ok(/\(local \$w i64\)/.test(wat) && /i64\.load/.test(wat), `${name}: no packed head`);
  if (env.TOYVM_RANGE) {
    assert.ok(W.e1Keys().some((k) => /^(ld|st)p/.test(k)), `${name}: no proved ld/st variants`);
    assert.ok(/\(local \$wok i32\)/.test(wat), `${name}: no proof mask`);
  }
  const { same, farCallProgram, twoStoreProgram, narrowHiProgram, repProgram, pmEntryProgram } = require('./test-toyvm-uop-only');
  const { segloads, memShifts, wraps } = require('./test-toyvm-uop');
  const { patchProgram, sideExitProgram } = require('./test-toyvm-uop-live');
  const NAIVE = { label: 'naive', shape: 'loop', passes: 'naiveR', linePasses: 'naiveR' };
  for (const shape of ['loop', NAIVE]) {
    const p = await same('PATCH', patchProgram(), shape);
    assert.ok(p.invalidated >= 1, `PATCH (${name}): no program was dropped when the guest rewrote it`);
    await same('SIDEEXIT', sideExitProgram(), shape);
    await same('SEGLOADS', segloads(255).com, shape);
    await same('MEMSHIFTS', memShifts(60).com, shape);
    await same('WRAPS', wraps(250).com, shape);
    await same('TWOSTORE', twoStoreProgram(), shape);
    await same('FARCALL', farCallProgram(), shape);
    await same('PMENTRY', pmEntryProgram(), shape, 2e6);
    if (narrowHiProgram) await same('NARROWHI', narrowHiProgram(), shape);
    if (shape === NAIVE) await same('REP', repProgram(), shape);
  }
  console.log(`locals ${name}: ok`);
}

function main() {
  for (const name of Object.keys(CONFIGS)) {
    const env = { ...process.env };
    for (const k of Object.keys(env)) if (/^TOYVM_(TEMPLOC|WINSLOT|PROMOTE|RANGE|PACK|CALLSAFE)$/.test(k)) delete env[k];
    Object.assign(env, CONFIGS[name]);
    const out = execFileSync(process.execPath, [__filename, `--child=${name}`], { env, encoding: 'utf8' });
    process.stdout.write(out.split('\n').filter((l) => /^locals /.test(l)).join('\n') + '\n');
  }
  console.log('test-toyvm-uop-locals: ok');
}

const c = process.argv.find((a) => a.startsWith('--child='));
if (c) child(c.slice(8)).catch((e) => { console.error(e); process.exit(1); });
else main();
