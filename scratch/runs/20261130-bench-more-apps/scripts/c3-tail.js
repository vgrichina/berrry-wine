#!/usr/bin/env node
'use strict';
// tl;dr: print the Caesar III window-phase inputs (JSON array) for routes:
// more house drags along the road at 2960..3100, then every 400 batches from
// 3200 an arrow key held 40 batches (cycling right, down, left, up) so the
// map scrolls while the city simulates.
const ev = [];
const drag = (b, x0, y0, x1, y1) => ev.push(`${b}:mousemove:${x0}:${y0}`, `${b + 10}:mousedown:${x0}:${y0}`,
  `${b + 20}:mousemove:${(x0 + x1) >> 1}:${(y0 + y1) >> 1}`, `${b + 30}:mousemove:${x1}:${y1}`, `${b + 40}:mouseup:${x1}:${y1}`);
drag(2960, 540, 430, 590, 410);
drag(3010, 150, 590, 200, 570);
drag(3060, 420, 520, 470, 500);
const keys = [39, 40, 37, 38];
for (let b = 3200, k = 0; b < 6900; b += 400, k++) ev.push(`${b}:keydown:${keys[k % 4]}`, `${b + 40}:keyup:${keys[k % 4]}`);
// right-click on the sidebar relief every 200 batches: closes a message
// window ("First fire" pauses the city otherwise), harmless when none is up.
// (rclick did not close it; 528,485 is its scroll arrow; the exit arrow is 534,511)
// The later "Fire in the city" window is narrower: its exit arrow is 496,511.
for (let b = 3300; b < 6950; b += 200) ev.push(`${b}:mousemove:534:511`, `${b + 4}:mousedown:534:511`, `${b + 8}:mouseup:534:511`,
  `${b + 100}:mousemove:496:511`, `${b + 104}:mousedown:496:511`, `${b + 108}:mouseup:496:511`);
ev.sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
// --write=ROUTES.json: replace the c3 entry's inputs from batch 2960 on.
const w = (process.argv.find(a => a.startsWith('--write=')) || '').slice(8);
if (w) {
  const fs = require('fs');
  const r = JSON.parse(fs.readFileSync(w, 'utf8'));
  r.c3.input = [...r.c3.input.filter(s => parseInt(s, 10) < 2960), ...ev];
  fs.writeFileSync(w, JSON.stringify(r, null, 1) + '\n');
} else console.log(JSON.stringify(ev));
