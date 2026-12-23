'use strict';

const assert = require('assert');
const { createRunnerExperiments } = require('./runner-experiments');

function config(args, appPolicy = () => null) {
  const env = {}, messages = [];
  const experiments = createRunnerExperiments({
    hasFlag: name => args.includes(`--${name}`),
    getArg: (name, fallback = null) => {
      const hit = args.find(arg => arg.startsWith(`--${name}=`));
      return hit ? hit.slice(name.length + 3) : fallback;
    }, env, appPolicy, log: (...args) => messages.push(args.join(' ')),
  });
  return { experiments, env, messages };
}

function settings(experiments, copySuperops = false, ctx = null) {
  const calls = [], inherited = {};
  const exports = new Proxy({}, { get: (_, name) => (...args) => calls.push([name, ...args]) });
  experiments.applyMain({ exports }, { copySuperops, ctx });
  experiments.recordInherited((name, ...args) => { inherited[name] = args; },
    { copySuperops, verbose: false });
  return { calls, inherited };
}

// With no flags the runner writes nothing: every default lives in the module.
const defaults = config([]);
assert.deepStrictEqual(settings(defaults.experiments).calls, []);
assert.deepStrictEqual(defaults.env, {});
// Registry policies are resolved after creating the runner configuration. The
// same setting must reach the main instance and every subsequently restored
// or spawned guest thread, while explicit experiment flags take precedence.
let appEntry = null;
const appConfig = config([], () => appEntry);
appEntry = { uopGate: { strikeRegime: 64 } };
for (const [experiments, expected] of [
  [appConfig.experiments, 64],
  [config(['--uop-evict-strikes=2:4096:2048'], () => appEntry).experiments, 2048],
  [config(['--uop-evict-strikes=2'], () => appEntry).experiments, undefined],
  [config(['--no-app-uop-gate'], () => appEntry).experiments, undefined],
]) {
  const { calls, inherited } = settings(experiments, false, {});
  assert.deepStrictEqual(calls.filter(call => call[0] === 'set_uop_strike_regime'),
    expected === undefined ? [] : [['set_uop_strike_regime', expected]]);
  assert.deepStrictEqual(inherited.set_uop_strike_regime,
    expected === undefined ? undefined : [expected]);
}
// Flags of the deleted x87/MMX line folds fail loudly instead of A/B-ing a
// build against itself.
for (const retired of ['--x87-folds', '--x87-fusion', '--no-x87-fusion', '--x87-fuse-debug=31',
  '--no-fold-probe', '--no-x87-island-predecode', '--no-mmx-fill-superops']) {
  assert.throws(() => config([retired]), /is retired/, retired);
}
const flags = config(['--loop-superops', '--no-loop-superops', '--lut-superops', '--no-lut-superops',
  '--copy-superops', '--no-copy-superops', '--tree-fold', '--trace-tree-fold', '--trace-loopmatch=0x1234',
  '--block-exec-region-max=8', '--no-block-exec-regions', '--tree-fold-min-ops=0',
  '--page-desc-rg-reserve=0', '--alu8-sib', '--implode-cmp-run']);
const result = settings(flags.experiments, true);
assert.strictEqual(flags.env.DBG_INV, '1');
assert.strictEqual(flags.messages.length, 1);
assert.match(flags.messages[0], /deprecated/);
for (const expected of [['set_loop_emit', 0], ['set_loop_lut_emit', 0], ['set_loop_copy_emit', 0],
  ['set_block_exec', 1], ['set_block_exec_regions', 0], ['set_tree_fold_min_ops', 0],
  ['set_page_desc_rg_reserve', 0], ['set_alu8_sib', 1], ['set_implode_cmp_run', 1],
  ['set_loop_trace', 1, 0x1234]]) {
  assert.deepStrictEqual(result.calls.filter(call => call[0] === expected[0]).at(-1), expected);
  assert.deepStrictEqual(result.inherited[expected[0]], expected.slice(1));
}
// Optional exports allow older pinned artifacts to keep working.
flags.experiments.applyMain({ exports: {} }, { copySuperops: false });
flags.experiments.report({ exports: {} }, null, false, () => assert.fail('unexpected report'));

// Main and cooperative-worker counters must both be reported, preserving labels.
const reporting = config(['--loopmatch-stats']).experiments;
function loopExports(n) {
  return { get_loop_selfloop_blocks: () => n, get_loop_matched_blocks: () => 0 };
}
const lines = [];
reporting.report({ exports: loopExports(7) },
  { threads: new Map([[1, { tid: 1, instance: { exports: loopExports(11) } }]]) },
  false, (...args) => lines.push(args.join(' ')));
assert(lines.some(line => line.includes('M ') && line.includes('7')));
assert(lines.some(line => line.includes('T1') && line.includes('11')));
console.log('PASS runner experiments: defaults, overrides, worker inheritance, optional exports, per-thread reports');

// Two independent settings, for the ordering and failure checks below.
const TWO = ['--no-jump-table', '--no-rle-run'];
(async()=>{
  for(const args of [[],['--no-jump-table','--no-rle-run'],['--no-uop-retry-ladder','--uop-icg-mega=3'],
    ['--loop-superops','--no-loop-superops','--tree-fold-min-ops=0','--no-rle-run']]){
    const sync=config(args).experiments,asyncConfig=config(args).experiments;
    const expected=[],actual=[];
    sync.applyMain({exports:new Proxy({}, {get:(_,name)=>(...values)=>expected.push([name,...values])})},
      {copySuperops:true,ctx:{}});
    await asyncConfig.applyMainOwned({supports:()=>true,call:async(name,...values)=>{
      await Promise.resolve();actual.push([name,...values]);
    }},{copySuperops:true,ctx:{}});
    assert.deepStrictEqual(actual,expected,'identical order and zero-valued overrides: '+args);
  }
  let resume;
  const calls=[];
  const pending=config(TWO).experiments.applyMainOwned({supports:()=>true,call:(name,...values)=>{
    calls.push([name,...values]);
    if(calls.length===1)return new Promise(resolve=>{resume=resolve;});
  }},{copySuperops:false});
  assert.strictEqual(calls.length,1,'second setting cannot overtake a pending first setting');
  resume();await pending;assert.strictEqual(calls.length,2);
  let attempts=0;
  const failing=config(TWO).experiments;
  await assert.rejects(failing.applyMainOwned({supports:()=>true,call:async()=>{
    attempts++;throw new Error('owner failed');
  }},{copySuperops:false,ctx:{}}),/owner failed/);
  assert.strictEqual(attempts,1,'failure prevents later settings');
  assert.doesNotThrow(()=>failing.report({exports:{}},null,false,()=>{}),
    'failed application does not publish enabled uop reporting state');
  await config(TWO).experiments.applyMainOwned({supports:()=>false,call:()=>assert.fail('absent optional export called')},
    {copySuperops:false,ctx:{}});
  // set_fold_off_mask is written unguarded once --no-fold names a mask bit,
  // so an owner that has the first setting but not it must fail before any call.
  await assert.rejects(config(['--no-jump-table','--no-fold=xlat-stosb']).experiments.applyMainOwned({
    supports:name=>name==='set_jump_table',call:()=>assert.fail('partial configuration before validation'),
  },{copySuperops:false}),/missing required experiment export: set_fold_off_mask/);
  assert.throws(()=>config(['--no-fold=mmx-copy64']),/unknown fold/,'the deleted copy64 fold is no longer a --no-fold name');
  console.log('PASS owned experiments: local parity, ordered awaits, absent exports and failure propagation');
})().catch(error=>{console.error(error);process.exitCode=1;});
