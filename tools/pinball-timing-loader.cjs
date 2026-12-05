'use strict';

const path = require('node:path');
const {sha} = require('./pinball-queue-adapter.cjs');

// This pin is a newly admitted Git candidate. The original0025 census did not
// record an observed hash for this helper; do not describe it as a replay.
const candidate = Object.freeze({
  base: '6e743eb49b17d1ddad91ad85a9a8ec40c318c1f7',
  file: 'test/main-timing-waits.js',
  bytes: 1805,
  sha256: '3ec365fd8f0f01aaba54433e5b6547f0017915ecc7fbc3fe686f3a95e6e4b6d0',
  historicalObservedSha256: null,
});
const declaration = "const {serviceMainTimingWait} = require('./main-timing-waits');";
// opening-source-pins-before.json observed the runner, but omitted the helper.
// Matching this pin authenticates declaration provenance only.
const originalConsumerSha256 = 'afcff230db33f39c915b1b9cbac712e23360eaf34088cca93060b1ee770102eb';

// Extend the caller's authenticated recovery before adapter.create/run. No
// filesystem reads, global require cache or live-tree recovery is permitted.
function prepareTiming({sources, pins, root, timingBytes}) {
  if (!path.isAbsolute(root)) throw Error('ABSOLUTE_ROOT_REQUIRED');
  const entry = path.join(root, 'test/run.js');
  const helper = path.join(root, candidate.file);
  const consumer = path.join(root, 'test/.pinball-timing-consumer.cjs');
  const run = sources.get(entry);
  if (!Buffer.isBuffer(run) || !pins[entry] || sha(run) !== pins[entry]) throw Error('CONSUMER_DRIFT');
  if (!Buffer.isBuffer(timingBytes) || timingBytes.length !== candidate.bytes || sha(timingBytes) !== candidate.sha256)
    throw Error('TIMING_CANDIDATE_DRIFT');
  if (sources.has(helper) && sha(sources.get(helper)) !== candidate.sha256)
    throw Error('TIMING_EXISTING_DRIFT');
  if (pins[helper] && pins[helper] !== candidate.sha256) throw Error('TIMING_PIN_CONFLICT');
  const lines = run.toString().split('\n');
  if (lines.filter(line => line === declaration).length !== 1)
    throw Error('TIMING_CONSUMER_EDGE_MISSING');
  if (sources.has(consumer) || pins[consumer]) throw Error('TIMING_CONSUMER_COLLISION');
  // Execute the actual selected import declaration, with its original relative
  // resolution, without running any of the CLI runner's startup/body. This is
  // a derived, newly pinned module, not a claim to have imported all of run.js.
  const selected = Buffer.from(lines[lines.indexOf(declaration)] + '\nmodule.exports = {serviceMainTimingWait};\n');
  const retained = new Map([...sources].map(([file, bytes]) => [file, Buffer.from(bytes)]));
  retained.set(helper, Buffer.from(timingBytes));
  retained.set(consumer, selected);
  return {
    sources: retained,
    pins: {...pins, [helper]: candidate.sha256, [consumer]: sha(selected)},
    entry, helper, consumer,
    selectedFiles: [consumer, helper],
    selection: Object.freeze({entry, entrySha256: sha(run),
      originalDeclarationAuthenticated: sha(run) === originalConsumerSha256,
      historicalHelperIdentity: 'unknown', fullRunnerImported: false,
      line: lines.indexOf(declaration) + 1,
      declaration, consumer, consumerSha256: sha(selected), candidate}),
  };
}

// Run only inside adapter.run's admitted callback. adapter.load compiles the
// derived consumer and follows its require into the retained helper Map.
function loadTiming(context, prepared) {
  const exports = context.load('guest', prepared.consumer);
  if (typeof exports.serviceMainTimingWait !== 'function') throw Error('TIMING_EXPORT_CONTRACT');
  return exports;
}

module.exports = {candidate, originalConsumerSha256, prepareTiming, loadTiming};
