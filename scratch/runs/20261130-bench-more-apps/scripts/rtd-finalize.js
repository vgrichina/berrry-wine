#!/usr/bin/env node
'use strict';
// tl;dr: merge rtd's generated routes (rtd-routes.js output) with the measured
// results (note, userWin, userAll, stats, sha) into routes/rtd.json.
//   node rtd-finalize.js GENERATED_ROUTES.json OUT.json
const fs = require('fs');
const routes = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const meta = {
  quake2_demo: {
    note: 'Service clock makes each frame ~7-9 guest s, so the loopback handshake never finishes ("Outer Base" console stall, not an emulator bug); --tick-ms-per-batch=20 loads demo1. God mode typed at 1000-1048; window is base1 gameplay, walk/turn/fire blaster. Exact D x2, XC+no-fpu-direct, X.',
    userWin: '33.0-37.3', userAll: '43-50',
    stats: '164345 API calls, 4200 batches',
    sha: '1e2f7e8e06af215d592820c1a2899e5a524863932862b40cbb395777134868d7',
  },
  castle_gm5: {
    note: 'Title ~4000, Enter -> level select, click Easy 1 -> "1-1: The basics". Window: walk/jump left-right, place and destroy bricks with mouse. Window blocks 274819973. Exact D x2, XC+no-fpu-direct, X. userAll is wall (box loaded).',
    userWin: '23.6-26.0', userAll: '67-74',
    stats: '10337917 API calls, 5300 batches',
    sha: '322cf607eeb48a4acbeb5411a8411968ea89a9b25adc9099bcb7a154604aa99b',
  },
  spelunky_classic: {
    note: 'Tutorial cave (first START goes to tutorial, not Mines 1-1), level up by ~28300. Window: run/jump/whip cycles every 100 batches. --d3d9-gps=null so the PNG sha is of a blank frame; a software-executor run gives identical Stats and window blocks (152094121) and the verify PNGs. Pacing wait 0x49a64c in window: 157 calls / 314 presents, 134 with 0 us, 23 of 8235 us (~0.3% of window guest time), spin loop entered 23 times: CPU-bound, no extra args. Whole run 133-169 s wall on the loaded box (loading ~110-135 s). Exact D x2, XC+no-fpu-direct, X.',
    userWin: '22.4-31.1', userAll: '133-169',
    stats: '3410500 API calls, 28900 batches',
    sha: '6a4436d8e792d22fddaf983924bb561aa9a03c9efecbd5698f2070018ffb3385',
  },
};
const out = {};
for (const [k, r] of Object.entries(routes)) out[k] = { ...r, ...meta[k] };
fs.writeFileSync(process.argv[3], JSON.stringify(out, null, 1) + '\n');
console.log(Object.keys(out).join(' '));
