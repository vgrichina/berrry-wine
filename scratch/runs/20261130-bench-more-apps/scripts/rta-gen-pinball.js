#!/usr/bin/env node
'use strict';
// tl;dr: prints the Space Cadet pinball benchmark input route as a JSON array
// for routes.json. Slots of P batches from batch S. Each slot: tap Enter
// (closes the game-over High Scores dialog, OK is default; nothing in play),
// every K-th slot then tap F2 (new game), then hold Space 200 batches
// (plunger, 2 guest-s at 10 ms/batch; (re)deploys a drained ball, harmless
// while a ball is in play), then alternate left (Z) / right (/) flipper taps
// every 40 batches for the rest of the slot.
//   node rta-gen-pinball.js [S=1000] [K=4] [P=600] [END=30000]
const [S, K, P, END] = [1000, 4, 600, 30000].map((d, i) => Number(process.argv[2 + i] || d));
const out = [];
let left = true;
for (let b = S, k = 0; b + P <= END; b += P, k++) {
  out.push(`${b}:keydown:13`, `${b + 3}:keyup:13`);
  if (k % K === 0) out.push(`${b + 8}:keydown:113`, `${b + 12}:keyup:113`);
  out.push(`${b + 20}:keydown:32`, `${b + 220}:keyup:32`);
  for (let t = b + 260; t + 12 < b + P - 10; t += 40) {
    const vk = left ? 90 : 191; left = !left;
    out.push(`${t}:keydown:${vk}`, `${t + 12}:keyup:${vk}`);
  }
}
console.log(JSON.stringify(out));
