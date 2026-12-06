#!/usr/bin/env node
'use strict';

/**
 * Pure, advisory storage preflight for a native profile BATCH (not a collector).
 * Callable: require('./wasm-replay-profile-storage.cjs').planProfileStorage(config)
 * CLI: node tools/wasm-replay-profile-storage.cjs plan CONFIG.json
 *      node tools/wasm-replay-profile-storage.cjs --help
 *
 * Workflow:
 * 1. Pin known replay/module/sidecar paths, bytes and SHA-256 in inputs. Trials
 *    reference those paths; shared paths transfer once. No filesystem discovery.
 * 2. Supply fresh availableBytes for two DISTINCT filesystems/destinations,
 *    their floors, explicit cumulative remote captureMaxBytes (including native
 *    dumps, perf and postprocessor output), packMaxBytes, local retrievalCapBytes,
 *    and metadataMaxBytes/writeOverheadBytes for each. Existing remote inputs
 *    may be credited ONLY by explicit already verified existingInputPaths.
 * 3. Enforce those caps at the writers. This helper neither enforces capture
 *    limits nor changes collect/postProcess/packClosedEvidence defaults. Run
 *    strict collect AND postProcess to closed completion, then call existing
 *    packClosedEvidence ONCE with all closed trial evidence, maxBytes equal to
 *    packMaxBytes, and its unchanged default guard. Deduplication is by chunks;
 *    neither compressed size nor savings can be inferred from input sizes.
 * 4. After verifyRetainedEvidence succeeds remotely, supply packed with verified:
 *    true, path, bytes, sha256 from its receipt, and this plan's batchIdentitySha256.
 *    That binding is the caller's attestation of which closed batch was verified;
 *    the planner cannot authenticate a receipt or qualify native/endpoint data.
 * 5. Replan with fresh local free space. Retrieve only if local.canRetrieve.
 *    Stream compressed bytes directly into one exclusive temporary file on the
 *    final filesystem; enforce exact verified length/hash AND retrievalCapBytes,
 *    calling checkStorageWrite with fresh free space BEFORE EACH write. Include
 *    outstanding metadata and allocation slack in that check. Refuse unknown,
 *    changed, oversized or overflowing results; unlink only your own partial.
 *    Verify retained contents there before same-filesystem atomic publication.
 *    Never extract locally, copy raw inputs, or create a second staging archive.
 *
 * Reservations are upper BOUNDS, not predictions or proof of required bytes.
 * Historical estimates are advisory only, never admission criteria. Free-space
 * observations are not reservations: concurrent writers require repeated checks.
 * No allocation, network calls, writes, collector or strict schema changes here.
 */
const crypto = require('node:crypto');
const path = require('node:path').posix;
const OWNER_FLOOR_BYTES = 1500000000;
const PACKER_GUARD_BYTES = 1560000000;
const MAX_PACK_BYTES = 100000000;
const MIN_WRITE_OVERHEAD_BYTES = 4096;
const check = (v, message) => { if (!v) throw new Error(message); };
const hex = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
function bytes(v, name, minimum = 0) {
  check(Number.isSafeInteger(v) && v >= minimum, 'invalid ' + name);
  return v;
}
function sum(values, name) {
  return values.reduce((a, b) => bytes(a + b, name + ' overflow'), 0);
}
function text(v, name) {
  check(typeof v === 'string' && v.length > 0 && v.length <= 4096 && !v.includes('\0'), 'invalid ' + name);
  return v;
}
function filePath(v) {
  text(v, 'path');
  check(path.normalize(v) === v && v !== '.' && !v.endsWith('/') && !v.split('/').includes('..'), 'noncanonical path');
  return v;
}

// For a fresh observation immediately before a bounded write. bytes includes
// all outstanding writes in this operation, not just already written bytes.
function checkStorageWrite({ availableBytes, floorBytes, bytes: writeBytes, writeOverheadBytes }) {
  bytes(availableBytes, 'availableBytes');
  bytes(floorBytes, 'floorBytes', OWNER_FLOOR_BYTES);
  bytes(writeBytes, 'write bytes');
  bytes(writeOverheadBytes, 'writeOverheadBytes', MIN_WRITE_OVERHEAD_BYTES);
  const boundedWriteBytes = sum([writeBytes, writeOverheadBytes], 'bounded write');
  const requiredAvailableBytes = sum([floorBytes, boundedWriteBytes], 'required available');
  return { allowed: availableBytes >= requiredAvailableBytes, availableBytes, floorBytes,
    boundedWriteBytes, requiredAvailableBytes,
    shortfallBytes: Math.max(0, requiredAvailableBytes - availableBytes) };
}

function planProfileStorage(config) {
  check(config && config.version === 1, 'storage plan version must be 1');
  const { inputs, trials, remote, local, archive } = config;
  check(Array.isArray(inputs) && inputs.length > 0 && inputs.length <= 10000, 'explicit known inputs required');
  check(Array.isArray(trials) && trials.length > 0 && trials.length <= 10000, 'explicit trials required');
  check(remote && local && archive, 'remote, local and archive required');
  const identities = new Map();
  for (const row of inputs) {
    const name = filePath(row.path);
    check(!identities.has(name) && hex(row.sha256), 'duplicate path or invalid input identity');
    identities.set(name, { path: name, bytes: bytes(row.bytes, 'input bytes'), sha256: row.sha256 });
  }
  const used = new Set(), trialIds = new Set();
  const batchTrials = trials.map(trial => {
    text(trial.id, 'trial id');
    check(!trialIds.has(trial.id), 'duplicate trial id'); trialIds.add(trial.id);
    check(Array.isArray(trial.inputPaths) && trial.inputPaths.length > 0, 'trial inputPaths required');
    const seen = new Set();
    for (const name of trial.inputPaths) {
      check(identities.has(name) && !seen.has(name), 'unknown or duplicate trial input');
      seen.add(name); used.add(name);
    }
    return { id: trial.id, inputPaths: [...seen].sort() };
  }).sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  check(used.size === identities.size, 'unused known input');
  const knownInputs = [...identities.values()].sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  const batchIdentitySha256 = crypto.createHash('sha256').update(JSON.stringify({ inputs: knownInputs, trials: batchTrials })).digest('hex');
  const knownInputBytes = sum(knownInputs.map(row => row.bytes), 'known inputs');
  const archivePath = filePath(archive.path);
  text(remote.destination, 'remote destination'); text(local.destination, 'local destination');
  check(remote.destination !== local.destination, 'distinct remote/local destinations required (shared storage needs joint accounting)');
  bytes(remote.floorBytes, 'remote floor', OWNER_FLOOR_BYTES);
  bytes(local.floorBytes, 'local floor', OWNER_FLOOR_BYTES);
  bytes(remote.captureMaxBytes, 'captureMaxBytes', 1);
  bytes(remote.packMaxBytes, 'packMaxBytes', 1);
  check(remote.packMaxBytes <= MAX_PACK_BYTES, 'packMaxBytes exceeds existing packer limit');
  bytes(local.retrievalCapBytes, 'retrievalCapBytes', 1);
  bytes(remote.metadataMaxBytes, 'remote metadataMaxBytes');
  bytes(local.metadataMaxBytes, 'local metadataMaxBytes');
  const present = remote.existingInputPaths === undefined ? [] : remote.existingInputPaths;
  check(Array.isArray(present) && new Set(present).size === present.length && present.every(p => identities.has(p)), 'invalid existingInputPaths');
  const existing = new Set(present);
  const inputTransferBytes = sum(knownInputs.filter(row => !existing.has(row.path)).map(row => row.bytes), 'input transfer');
  const remoteWriteBytes = sum([inputTransferBytes, remote.captureMaxBytes, remote.packMaxBytes, remote.metadataMaxBytes], 'remote budget');
  const remoteBudget = checkStorageWrite({ ...remote, floorBytes: Math.max(remote.floorBytes, PACKER_GUARD_BYTES), bytes: remoteWriteBytes });
  const capBudget = checkStorageWrite({ ...local, bytes: sum([local.retrievalCapBytes, local.metadataMaxBytes], 'local cap budget') });
  let actualPackedBytes = null, packedSha256 = null, actualBudget = null;
  if (config.packed !== undefined && config.packed !== null) {
    const p = config.packed;
    check(p.verified === true && p.batchIdentitySha256 === batchIdentitySha256 && p.path === archivePath && hex(p.sha256), 'verified packed batch identity required');
    actualPackedBytes = bytes(p.bytes, 'actual packed bytes', 1); packedSha256 = p.sha256;
    check(actualPackedBytes <= remote.packMaxBytes, 'actual packed bytes exceed remote pack cap');
    actualBudget = checkStorageWrite({ ...local, bytes: sum([actualPackedBytes, local.metadataMaxBytes], 'local actual budget') });
  }
  let estimateBytes = null;
  if (archive.estimateBytes !== undefined && archive.estimateBytes !== null) estimateBytes = bytes(archive.estimateBytes, 'advisory estimate');
  const withinCap = actualPackedBytes !== null && actualPackedBytes <= local.retrievalCapBytes;
  return {
    version: 1, batchIdentitySha256, inputs: knownInputs, trials: batchTrials, knownInputBytes,
    archive: { path: archivePath, count: 1, retention: 'one cross-trial chunk-deduplicated archive',
      estimateBytes, estimateIsAdmissionCriterion: false, actualPackedBytes, packedSha256 },
    remote: { destination: remote.destination, inputTransferBytes, captureMaxBytes: remote.captureMaxBytes,
      packMaxBytes: remote.packMaxBytes, metadataMaxBytes: remote.metadataMaxBytes,
      declaredFloorBytes: remote.floorBytes, packerGuardBytes: PACKER_GUARD_BYTES,
      budget: remoteBudget, canCaptureAndPack: remoteBudget.allowed,
      requiresEnforcedCaptureCap: true },
    local: { destination: local.destination, rawCopyBytes: 0, stagingCopyBytes: 0,
      retrievalCapBytes: local.retrievalCapBytes, metadataMaxBytes: local.metadataMaxBytes,
      capBudget, canReserveRetrievalCap: capBudget.allowed, actualBudget,
      canRetrieve: withinCap && actualBudget.allowed,
      retrievalReason: actualPackedBytes === null ? 'unknown-actual-packed-size' : !withinCap ? 'retrieval-cap-exceeded' : !actualBudget.allowed ? 'local-floor-refusal' : 'verified-size-within-cap-and-floor' },
    writePolicy: 'fresh destination free-space check before every capped write; exact size/hash verification before atomic publication; no raw local extraction',
  };
}

if (require.main === module) {
  const [command, file, ...extra] = process.argv.slice(2);
  if (command === '--help') {
    console.log(require('node:fs').readFileSync(__filename, 'utf8').split('/**')[1].split('*/')[0].replace(/^ \* ?/gm, '').trim());
  } else {
    try {
      check(command === 'plan' && file && extra.length === 0, 'usage: wasm-replay-profile-storage.cjs plan CONFIG.json | --help');
      console.log(JSON.stringify(planProfileStorage(JSON.parse(require('node:fs').readFileSync(file, 'utf8'))), null, 2));
      // Exit zero means valid plan, NOT admission. Inspect each phase explicitly.
    } catch (e) { console.error(e.message); process.exitCode = 1; }
  }
}
module.exports = { planProfileStorage, checkStorageWrite, OWNER_FLOOR_BYTES, PACKER_GUARD_BYTES };
