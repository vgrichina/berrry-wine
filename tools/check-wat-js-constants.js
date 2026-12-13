#!/usr/bin/env node

'use strict';

// Constants on the WAT/JavaScript seam are part of one ABI even though the
// languages cannot import them from each other. A stale copy still compiles;
// it just reads another fixed table, translates guest pointers to the wrong
// bytes, or encodes a GPU command with the wrong payload length. Keep the WAT
// declarations authoritative and make every JavaScript copy prove it agrees.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { WAT_FILES } = require('../lib/wat-manifest');

const ROOT = path.join(__dirname, '..');

function source(relative) {
  return fs.readFileSync(path.join(ROOT, relative), 'utf8');
}

function number(text) {
  return Number.parseInt(text.trim(), /^-?0x/i.test(text.trim()) ? 16 : 10) >>> 0;
}

function one(text, re, label) {
  const match = text.match(re);
  assert(match, `cannot find ${label}`);
  return number(match[1]);
}

function all(text, re, label) {
  const values = [...text.matchAll(re)].map(match => number(match[1]));
  assert(values.length, `cannot find ${label}`);
  return values;
}

// The WAT side of the seam, read through tools/wat-globals.js so that a mirror
// spelled `(region.addr $R 0)` resolves to the same number a literal one did.
// Since wave 3 most of these mirrors are symbolic — a literal mirror pins its
// region — and a regex for `i32.const` would simply stop finding them.
const watGlobals = require('./wat-globals.js').collect();
function watGlobal(relative, name) {
  const g = watGlobals.get(name);
  assert(g, `$${name} (expected in ${relative})`);
  assert(g.file === path.basename(relative),
    `$${name} moved to src/${g.file}; this gate expected ${relative}`);
  return g.value >>> 0;
}

function jsConst(relative, name) {
  return one(source(relative),
    new RegExp(`\\bconst\\s+${name}\\s*=\\s*(0x[0-9a-f]+|[0-9]+)`, 'i'),
    `${name} in ${relative}`);
}

function equal(actual, expected, label) {
  assert.strictEqual(actual >>> 0, expected >>> 0,
    `${label}: JS 0x${(actual >>> 0).toString(16)} != WAT 0x${(expected >>> 0).toString(16)}`);
}

function everyEqual(values, expected, label) {
  for (const [index, value] of values.entries()) equal(value, expected, `${label} #${index + 1}`);
}

const header = 'src/01-header.wat';
const directx = 'src/09a8-handlers-directx.wat';
const win16 = 'src/08c-ne-loader.wat';

const guestBase = watGlobal(header, 'GUEST_BASE');
const syncTable = watGlobal(header, 'SYNC_TABLE');
const threadRpc = watGlobal(header, 'THREAD_RPC');
const dxBase = watGlobal(directx, 'DX_OBJECTS');
const dxSize = watGlobal(directx, 'DX_OBJECTS_SIZE');
const dxSlots = watGlobal(directx, 'DX_MAX');
const win16DynamicBase = watGlobal(win16, 'WIN16_DYNAMIC_BASE');

assert.strictEqual(dxSize % dxSlots, 0, '$DX_OBJECTS_SIZE must divide evenly into $DX_MAX slots');
const dxStride = dxSize / dxSlots;

const memUtils = require('../lib/mem-utils');
const guestRpc = require('../lib/guest-rpc');
equal(memUtils.GUEST_BASE, guestBase, 'lib/mem-utils.js GUEST_BASE');
equal(guestRpc.RPC_BASE, threadRpc, 'lib/guest-rpc.js RPC_BASE');
equal(guestRpc.SYNC_TABLE, syncTable, 'lib/guest-rpc.js SYNC_TABLE');

// lib/host-imports.js's copy of $DX_OBJECTS is GONE the same way test/run.js's
// went (§6 — a conversion deletes its clause): the region is allocated now, so
// there is no literal for a regex to police, only the requirement that the
// base still comes from the generated map.
const hostImports = source('lib/host-imports.js');
assert(/\bconst\s+DX_OBJECTS_WA\s*=\s*_regionMap\.BASE\.DX_OBJECTS\b/.test(hostImports),
  'lib/host-imports.js must read DX_OBJECTS_WA from lib/region-map.generated.js, ' +
  'not retype the base');
equal(jsConst('lib/host-imports.js', 'DX_ENTRY_SIZE'), dxStride,
  'lib/host-imports.js DX_ENTRY_SIZE');
equal(jsConst('lib/host-imports.js', 'DX_SLOT_COUNT'), dxSlots,
  'lib/host-imports.js DX_SLOT_COUNT');

// test/run.js's copy of $DX_OBJECTS is GONE: d28979b2 pointed it at
// lib/region-map.generated.js, which is generated from src/00-regions.wat, so
// there is nothing left for a regex to police (docs/watx-region-safety-design.md
// §6 — a conversion deletes its clause). What is still hand-typed there is the
// SLOT COUNT and the entry STRIDE, neither of which the mirror carries, so
// those two are what this checks. The `RegionMap.BASE.DX_OBJECTS` requirement
// is asserted positively so a future edit cannot quietly retype the address.
const runSource = source('test/run.js');
assert(/RegionMap\.BASE\.DX_OBJECTS/.test(runSource),
  'test/run.js no longer reads $DX_OBJECTS from lib/region-map.generated.js; ' +
  'it must not retype the base');
assert(!/\bconst\s+DX_BASE\s*=\s*(?:0x[0-9a-f]+|[0-9]+)/i.test(runSource),
  'test/run.js has grown a literal DX_BASE again; read RegionMap.BASE.DX_OBJECTS');
everyEqual(all(runSource, /\bconst\s+DX_SLOTS\s*=\s*(0x[0-9a-f]+|[0-9]+)/gi,
  'DX_SLOTS copies in test/run.js'), dxSlots, 'test/run.js DX_SLOTS');
equal(one(runSource, /\bif\s*\(slot\s*>=\s*(0x[0-9a-f]+|[0-9]+)\)/i,
  'dxLookupThis slot bound in test/run.js'), dxSlots, 'test/run.js dxLookupThis slot bound');
const runDxEntry = runSource.match(
  /\bconst\s+entry\s*=\s*RegionMap\.BASE\.DX_OBJECTS\s*\+\s*slot\s*\*\s*(0x[0-9a-f]+|[0-9]+)/i);
assert(runDxEntry, 'cannot find dxLookupThis entry calculation in test/run.js');
equal(number(runDxEntry[1]), dxStride, 'test/run.js dxLookupThis stride');

equal(jsConst('lib/dll-loader.js', 'WIN16_DYNAMIC_BASE'), win16DynamicBase,
  'lib/dll-loader.js WIN16_DYNAMIC_BASE');

// The Worker and cooperative scheduler each translate saved guest addresses.
// They now consume the shared direct/DIB/packed-page helper, so this gate must
// reject a private affine formula rather than requiring one to exist.
const guestWorker = source('lib/guest-worker.js');
assert(/GuestWorkerMemUtils\.guestToWasm\(\s*ga,\s*ex,\s*memory,\s*msg\.imageBase/.test(guestWorker),
  'lib/guest-worker.js thread-stack translation must use shared mem-utils');
assert(/GuestWorkerMemUtils\.guestToWasm\(\s*prev,\s*ex,\s*memory,\s*imageBase/.test(guestWorker),
  'lib/guest-worker.js wait-return translation must use shared mem-utils');

const threadManager = source('lib/thread-manager.js');
assert(/_threadMemUtils\.guestToWasm\(\s*prev,\s*exports,\s*this\.memory,\s*imageBase/.test(threadManager),
  'lib/thread-manager.js wait-return translation must use shared mem-utils');
assert(/_threadMemUtils\.guestToWasm\(\s*espNow,\s*e,\s*this\.memory,\s*e\.get_image_base/.test(threadManager),
  'lib/thread-manager.js EIP=0 stack dump must use shared mem-utils');
equal(one(threadManager, /csWa\s*-\s*(0x[0-9a-f]+|[0-9]+)\s*\+\s*\(e\.get_image_base/i,
  'critical-section guest offset in lib/thread-manager.js'), guestBase,
  'lib/thread-manager.js critical-section guest offset');

// OpenProcess now asks the host for an independent typed E6 reference. Keep
// the operation numbers and issuer/consumer tags checked across the seam.
const handlers = WAT_FILES.filter(file => file.endsWith('.wat'))
  .map(file => source('src/' + file)).join('\n');
const openStart = handlers.indexOf('(func $handle_OpenProcess ');
const openProcessBody = handlers.slice(openStart, handlers.indexOf('(func ', openStart + 6));
assert(openStart >= 0 && openProcessBody.includes('$host_process_ctl'), 'OpenProcess must use process_ctl');
assert(/i32.const 16/.test(openProcessBody) && /i32.const 15/.test(openProcessBody), 'OpenProcess access/inherit operation ABI');
const hostSource = source('host.js'), importsSource = source('lib/host-imports.js');
for (const [file, text] of [['host.js', hostSource], ['lib/host-imports.js', importsSource]]) {
  assert(/op === 15 \|\| op === 16/.test(text), file + ' OpenProcess operation ABI');
  equal(one(text, /const handle = (0x[0-9a-f]+) \| /i, file + ' process reference issuer'), 0x00E60000, file + ' process reference tag');
}
equal(one(threadManager,
  /&\s*0xFFFF0000\)\s*===\s*0x00E40000\s*\|\|\s*\(\(handle\s*>>>\s*0\)\s*&\s*0xFFFF0000\)\s*===\s*(0x[0-9a-f]+)/i,
  'scheduler process-reference wait tag'), 0x00E60000, 'scheduler process-reference wait tag');
// Retained E2 query/scheduler consumers keep their existing tag. New
// OpenProcess calls never issue it.
equal(one(threadManager, /&\s*0x[f]+000\)\s*===\s*(0x[0-9a-f]+|[0-9]+)/i,
  'legacy self process tag'), 0x000E2000, 'legacy self process tag');

// The generator assigns GPU opcodes in Map insertion order; the stream
// encoder indexes ARG_WORDS by that opcode. Compare the whole ordered ABI so
// an append, insertion, or corrected nargs cannot desynchronize the pair.
const generator = source('tools/gen_dispatch.js');
const mapBody = generator.slice(generator.indexOf('const gpuApis = new Map(['),
  generator.indexOf('const gpuApiOrder'));
const gpuWords = [...mapBody.matchAll(/\['[^']+'\s*,\s*([0-9]+)\]/g)]
  .map(match => number(match[1]));
assert(gpuWords.length, 'cannot parse gpuApis from tools/gen_dispatch.js');

const stream = source('lib/gl-command-stream.js');
const wordsBody = stream.slice(stream.indexOf('const ARG_WORDS = ['),
  stream.indexOf('const BARRIERS'));
const argWords = [...wordsBody.matchAll(/\b([0-9]+)\b/g)].map(match => number(match[1]));
assert.deepStrictEqual(argWords, gpuWords,
  'lib/gl-command-stream.js ARG_WORDS must match tools/gen_dispatch.js gpuApis order and word counts');
// CALLS names the same opcodes; 55 is the one alias (gpuPresent there is
// the presentation wglSwapBuffers and GDI32!SwapBuffers both reach).
const gpuNames = [...mapBody.matchAll(/\['([^']+)'\s*,\s*[0-9]+\]/g)].map(match => match[1]);
const streamCalls = require(path.join(ROOT, 'lib/gl-command-stream.js')).CALLS
  .map((name, op) => op === 55 && name === 'gpuPresent' ? 'wglSwapBuffers' : name);
assert.deepStrictEqual(streamCalls, gpuNames,
  'lib/gl-command-stream.js CALLS must name tools/gen_dispatch.js gpuApis in order');
assert(require('./gen-gl-encoder-abi').check(),
  'native GL stack lengths/barriers are stale; run node tools/gen-gl-encoder-abi.js');

// The virtual LAN's room subnet is an ABI across three files. WAT owns it
// twice — the address it answers getsockname with, and the /24 that
// $vsock_addr_in_room will route to at all — and JavaScript hands out the
// seats inside it, in the WebRTC lobby and again in the one-page loopback
// segment. A drifted JS copy is close to undebuggable: the lobby seats
// everybody on a subnet the guest's own room check refuses, so every connect
// fails with no wrong address printed anywhere, because each half is
// internally consistent.
const winsock = source('src/09d-winsock.wat');
const roomHost = one(winsock,
  /\(global \$vsock_local_ip \(mut i32\) \(i32\.const (0x[0-9a-f]+)\)/i,
  '$vsock_local_ip default in src/09d-winsock.wat');
const roomNet = one(winsock,
  /\(i32\.const (0x[0-9a-f]+)\)+\s*;; \d+\.\d+\.\d+\.\d+\/24/i,
  'the room /24 in $vsock_addr_in_room');
equal(roomHost & 0xFFFFFF00, roomNet,
  'src/09d-winsock.wat: the host address must lie inside the room it routes');

const prefixMatch = source('lib/vlan-rtc.js')
  .match(/const ADDR_PREFIX = \[\s*([0-9]+),\s*([0-9]+),\s*([0-9]+)\s*\]/);
assert(prefixMatch, 'cannot find ADDR_PREFIX in lib/vlan-rtc.js');
const seatOctets = prefixMatch.slice(1, 4).map(number);
equal((seatOctets[0] << 24 | seatOctets[1] << 16 | seatOctets[2] << 8 | 1) >>> 0, roomHost,
  'lib/vlan-rtc.js ADDR_PREFIX seat 1 must be the WAT room host');

const shellPrefix = source('lib/browser-shell.js')
  .match(/address: `([0-9]+\.[0-9]+\.[0-9]+)\.\$\{nextLocalHost/);
assert(shellPrefix, 'cannot find the loopback segment address in lib/browser-shell.js');
assert.strictEqual(shellPrefix[1], seatOctets.join('.'),
  'lib/browser-shell.js loopback seats must use the same prefix as the lobby');

// Host JS state <-> snapshot parts (tools/check-snapshot-coverage.js), run
// here so the build does not pay another node process.
const snapshotCoverage = require('./check-snapshot-coverage').run();
if (snapshotCoverage.errors.length) process.exit(1);
// A snapshot save may refuse only for a non-hermetic state (docs/snapshot.md
// Refusals): every refusal string a part, quiesce hook, Worker reply or tree
// save can return must be a nonHermetic(key) from lib/snapshot/refusals.js.
const refusalGate = require('../test/test-snapshot-refusal-allowlist.js').run({ verbose: false });
if (!refusalGate) process.exit(1);
console.log(refusalGate);

console.log(`check-wat-js-constants: OK (${dxSlots} DX slots, ${gpuWords.length} GPU opcodes, ` +
  `vlan room ${seatOctets.join('.')}.0/24; snapshot coverage ${snapshotCoverage.holders} host state holders)`);
