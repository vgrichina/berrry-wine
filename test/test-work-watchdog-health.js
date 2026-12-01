#!/usr/bin/env node
// tl;dr: the boat health alert must stay once-per-cooldown even when the problem
// flaps (disk free hovering around the 3 GB threshold). Before the fix a single
// healthy probe wiped lastAlertAt, so every dip re-alerted (Telegram got ~10
// alerts in an hour on 2026-11-30).
//   node test/test-work-watchdog-health.js
'use strict';
const assert = require('assert');
const { healthDecision } = require('../ops/work-watchdog.js');
const H = 3600000, t0 = 1e12;
const p = ['/ has 2.9 GB free'];
let s = {};
let d = healthDecision(p, s, t0); assert.strictEqual(d.send, true, 'first problem alerts'); s = d.record;
d = healthDecision([], s, t0 + 60000); assert.strictEqual(d.send, false); s = d.record;
assert.strictEqual(s.lastAlertAt, t0, 'healthy probe keeps lastAlertAt');
d = healthDecision(p, s, t0 + 120000); assert.strictEqual(d.send, false, 'flap inside cooldown does not re-alert'); s = d.record;
d = healthDecision(p, s, t0 + H + 1); assert.strictEqual(d.send, true, 'alerts again after cooldown');
assert.deepStrictEqual(healthDecision([], {}, t0).record, {}, 'no history stays empty');
console.log('PASS test-work-watchdog-health');
