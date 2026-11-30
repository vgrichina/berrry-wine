#!/usr/bin/env node
'use strict';
// tl;dr: write the Diablo shareware dungeon route into a routes JSON file
// (--write=FILE, entry "diablo_dun"). The menu/town part was recorded by
// stepping a --control --frozen session on the box (batch numbers are the
// ones ctl reported): Single Player, Warrior, name GAL, walk north from the
// spawn through the graveyard to the cathedral's west door (~3600), level 1
// loads with the block budget raised to 200000 (3960..4160), then the window
// walks the hero around the first rooms of dungeon level 1.
const fs = require('fs');
const ev = [];
const click = (b, x, y) => ev.push(`${b}:mousemove:${x}:${y}`, `${b + 2}:mousedown:${x}:${y}`, `${b + 4}:mouseup:${x}:${y}`);
const click4 = (b, x, y) => ev.push(`${b}:mousemove:${x}:${y}`, `${b + 4}:mousedown:${x}:${y}`, `${b + 8}:mouseup:${x}:${y}`);
click4(1500, 320, 213);                       // Single Player
click4(1700, 348, 446);                       // Choose Class: Warrior OK
ev.push('1900:keydown:71', '1900:keypress:103', '1910:keydown:65', '1910:keypress:97', '1920:keydown:76', '1920:keypress:108');
click4(2000, 348, 446);                       // Enter Name OK -> Tristram
ev.push('2400:keydown:9', '2402:keyup:9');    // (automap: "not available in town")
click(2420, 600, 120);
ev.push('2520:mousemove:290:30', '2522:mousedown:290:30', '3020:mousemove:120:30', '3220:mouseup:80:20');
click(3222, 140, 60);
click(3300, 400, 40);
click(3380, 270, 20);
click(3460, 200, 320);
click(3510, 40, 300);
click(3560, 40, 120);                         // cathedral door
ev.push('3960:set-batch-size:200000', '4160:set-batch-size:50000', '4160:mousemove:120:300', '4162:mousedown:120:300', '4260:mouseup:120:300');
// window: walk the first rooms of level 1
const dests = [[500, 250], [420, 330], [200, 140], [560, 200], [330, 300], [150, 240], [470, 120], [300, 200]];
for (let b = 4300, k = 0; b < 6600; b += 60, k++) click(b, ...dests[k % dests.length]);
const w = (process.argv.find(a => a.startsWith('--write=')) || '').slice(8);
const entry = { b: 6600, win: '4300:6600', args: ['--app=diablo_shareware', '--batch-size=50000', '--tick-ms-per-batch=50'], input: ev };
if (w) { const r = fs.existsSync(w) ? JSON.parse(fs.readFileSync(w, 'utf8')) : {}; r.diablo_dun = entry; fs.writeFileSync(w, JSON.stringify(r, null, 1) + '\n'); }
else console.log(JSON.stringify(entry));
