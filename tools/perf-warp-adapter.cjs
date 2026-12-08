#!/usr/bin/env node
'use strict';

// Compile-free upstream WARP CLI invocation builder / output parser.
// NOT a perf-suite --runner: upstream JSON does not attest nested engine exit,
// capture identity, engine version/tier, guest time, or presented frame counts.
// CLI: node tools/perf-warp-adapter.cjs parse < observation-input.json
// Input: { child: {status,signal,stdout,stderr}, expected: {...} }.
// expected: engine (d8|spidermonkey), firstMark,lastMark,runCalls,hash:[u32,u32].
// All expected correctness values must come from reviewed capture evidence.
// No child processes, engines, wasm imports or auto-compilation in this module.
const path = require('node:path');
function check(ok, message) { if (!ok) throw new Error(message); }
function uint(n) { return Number.isInteger(n) && n >= 0 && n <= 0xffffffff; }
function words(value) { return Array.isArray(value) && value.length === 2 && value.every(uint); }
function engineName(name) {
  check(['d8', 'spidermonkey'].includes(name), 'unsupported suite engine');
  return name === 'spidermonkey' ? 'sm' : 'd8';
}
function invocation({ replayCli, wasm, log, engine, executable, transport }) {
  const shell = engineName(engine);
  for (const p of [replayCli, wasm, log, executable]) {
    check(typeof p === 'string' && path.isAbsolute(p) && !p.includes('\0'), 'absolute input paths required');
  }
  const command = { executable: process.execPath,
    args: [replayCli, 'replay', `--log=${log}`, `--wasm=${wasm}`, `--engine=${shell}`, '--reps=1'],
    env: { [`WARP_${shell.toUpperCase()}`]: executable } };
  if (transport !== undefined) {
    check(transport.compression === 'gzip' && ['transport-host-and-native-shell','engine-process'].includes(transport.cpuScope) &&
      Number.isSafeInteger(transport.maxSegmentBytes) && transport.maxSegmentBytes >= 32 &&
      transport.maxSegmentBytes <= 536870912, 'unsupported compressed transport/cap/CPU scope');
    command.args.push('--log-compression=gzip', '--gzip-max-segment-bytes=' + transport.maxSegmentBytes);
  }
  return command;
}
function microseconds(ms) {
  check(typeof ms === 'number' && Number.isFinite(ms) && ms >= 0, 'missing/invalid process CPU');
  const us = Math.round(ms * 1000);
  check(Number.isSafeInteger(us) && Math.abs(ms * 1000 - us) < 0.00001,
    'process CPU must have microsecond precision');
  return us;
}
function parse(child, expected) {
  check(child && child.status === 0 && child.signal === null && !child.error,
    'outer replay CLI failed or has unknown termination');
  check(typeof child.stdout === 'string' && typeof child.stderr === 'string', 'child streams required');
  const lines = child.stdout.trim().split(/\r?\n/);
  check(lines.length === 1 && lines[0].length > 0, 'expected exactly one upstream JSON receipt');
  const r = JSON.parse(lines[0]);
  const compressed = expected?.cpuScope === 'transport-host-and-native-shell';
  check(expected?.cpuScope === undefined || compressed || expected.cpuScope === 'engine-process',
    'unsupported expected CPU scope');
  const nativeGzip=expected?.cpuScope==='engine-process'&&r.logCompression==='gzip';
  check(compressed ? r.cpuScope === expected.cpuScope && r.logCompression === 'gzip' : nativeGzip?
    r.cpuScope==='engine-process':r.cpuScope === undefined && r.logCompression === undefined, 'CPU scope/transport mismatch');
  check(expected && r && r.engine === engineName(expected.engine) && r.rep === 0 && r.engineArgs === '',
    'engine/rep/options mismatch');
  check(r.ok === true && r.hashMode === 'full' && r.hash?.ok === true &&
    words(r.hash.recorded) && words(r.hash.replayed) && words(expected.hash) &&
    expected.hash.every((n, i) => n === r.hash.recorded[i] && n === r.hash.replayed[i]),
  'missing or mismatched verified full-memory hash');
  check(Array.isArray(r.settings) && r.settings.length === 0 && r.flushed === false &&
    r.looseMismatches && typeof r.looseMismatches === 'object' && !Array.isArray(r.looseMismatches) &&
    Object.keys(r.looseMismatches).length === 0, 'changed replay settings');
  for (const k of ['firstMark', 'lastMark', 'runCalls']) {
    check(Number.isSafeInteger(expected[k]) && expected[k] >= 0 && r[k] === expected[k], `fixed work mismatch: ${k}`);
  }
  check(r.lastMark > r.firstMark && r.runCalls > 0 && Number.isSafeInteger(r.marks) && r.marks >= 2,
    'missing replay boundary marks/work');
  check(r.counts && ['xcalls', 'icalls', 'mem', 'memBytes', 'insts'].every(k =>
    Number.isSafeInteger(r.counts[k]) && r.counts[k] >= 0) && r.counts.insts > 0 &&
    r.counts.xcalls >= r.runCalls, 'invalid crossing counts');
  const cpu = { source: 'process-user-system', scope: 'whole-process', allThreads: true,
    descendants: 'none', counterApi: 'wait4(child).ru_utime+ru_stime', target: 'engine-process',
    userMicroseconds: microseconds(r.procUserMs), systemMicroseconds: microseconds(r.procSysMs) };
  if (compressed) Object.assign(cpu, { scope: 'transport-host-and-native-shell',
    target: 'transport-host-and-native-shell', descendants: 'waited-native-shell' });
  check(Number.isSafeInteger(cpu.userMicroseconds + cpu.systemMicroseconds) &&
    cpu.userMicroseconds + cpu.systemMicroseconds > 0, 'invalid CPU total');
  return { kind: 'warp-cli-observation', engine: expected.engine, cpu,
    engineTermination: { status: 'unknown' },
    correctness: { hash: r.hash.replayed, firstMark: r.firstMark, lastMark: r.lastMark,
      runCalls: r.runCalls, counts: r.counts },
    limitations: ['Nested engine exit status is absent from upstream CLI output.',
      'Guest time, presentation counts, capture/artifact identity and engine metadata require independent evidence.'] };
}
// Injection is mandatory: no default executor can accidentally launch upstream's
// auto-compiling cpurun. Production child-status attestation remains unsupplied.
async function observe(job, expected, execute) {
  check(typeof execute === 'function', 'explicit executor required; no bundled live runner');
  return parse(await execute(invocation(job)), expected);
}
module.exports = { invocation, parse, observe };
if (require.main === module) {
  if (process.argv.length !== 3 || process.argv[2] !== 'parse') {
    console.error('Usage: perf-warp-adapter.cjs parse < JSON; observation parser only, not a suite --runner');
    process.exitCode = 1;
  } else {
    try {
      const { child, expected } = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
      console.log(JSON.stringify(parse(child, expected)));
    } catch (error) { console.error(`perf-warp-adapter: ${error.message}`); process.exitCode = 1; }
  }
}
