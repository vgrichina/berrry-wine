'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { runFingerprint } = require('../lib/snapshot/session');

test('snapshot counters may select complete histogram output after restore', () => {
  const saved = ['--app=generated', '--batch-size=10000', '--entropy-seed=42'];
  assert.deepEqual(runFingerprint([...saved, '--handler-hist-thread=all',
    '--handler-hist-start=10', '--handler-hist-stop=12', '--hist-json=window.json',
    '--hist-json-blocks=0', '--hot-block-dump=blocks.txt', '--trace-api-counts']), runFingerprint(saved));
  // µop tier flags and --uop-census are translation-only (META.translation)
  assert.deepEqual(runFingerprint([...saved, '--uop=0', '--uop-census']), runFingerprint(saved));
  assert.notDeepEqual(runFingerprint([...saved, '--aggressive-stack']), runFingerprint(saved));
  assert.notDeepEqual(runFingerprint([...saved, '--tick-ms-per-batch=100']), runFingerprint(saved));
  assert.notDeepEqual(runFingerprint([...saved, '--hist-json-execution-change=1']), runFingerprint(saved));
});
