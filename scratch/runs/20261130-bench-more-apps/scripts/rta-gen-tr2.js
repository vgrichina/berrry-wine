#!/usr/bin/env node
'use strict';
// tl;dr: prints the Tomb Raider II demo (Venice) benchmark input route as a
// JSON array for routes.json (branch clock, default batch). From batch S,
// repeat a cycle: hold Left (turn) T batches, hold Up (run) R batches, hold
// Right T batches, hold Up R batches, tap Alt (jump) once -- so Lara keeps
// turning and running around the alleys. Ends before END.
//   node rta-gen-tr2.js [S=1000] [END=6000] [T=60] [R=200]
const [S, END, T, R] = [1000, 6000, 60, 200].map((d, i) => Number(process.argv[2 + i] || d));
const out = [];
// The last cycle is clipped at END (every key released by END-5).
const hold = (b, vk, n) => { if (b < END - 10) out.push(`${b}:keydown:${vk}`, `${Math.min(b + n, END - 5)}:keyup:${vk}`); };
const cyc = 2 * T + 2 * R + 60;
for (let b = S; b < END; b += cyc) {
  hold(b, 37, T);
  hold(b + T + 5, 38, R);
  hold(b + T + R + 10, 39, T);
  hold(b + 2 * T + R + 15, 38, R);
  hold(b + 2 * T + 2 * R + 25, 18, 8);
}
console.log(JSON.stringify(out));
