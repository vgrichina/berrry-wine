#!/usr/bin/env node
'use strict';
// tl;dr: prints the MechWarrior 3 demo benchmark input route (JSON array) for
// routes.json, branch clock, batch-size 200000. MW3 draws its own menu
// cursor from DirectInput deltas. A menu click: relmousemove -2000,-2000
// (pins the Win32 cursor at 0,0 and MW3's cursor at its 9,9 clamp), then an
// absolute mousemove to ((x-9)/SX, (y-9)/SY) -- its delta moves MW3's
// cursor to (x,y) -- then mousedown, a gap, mouseup at the same point.
// SX/SY measured in a CLI capture (Win32 0..65,0..210 -> MW3 84,272).
// Fixed batch times replace the old wait-canvas-dark-pixels waits. The
// gameplay part (from G) cycles throttle/turn/target/fire keys.
//   node rta-gen-mw3.js [G=0 (menu only)] [END]
// env: MW3_SX/MW3_SY, MW3_LAUNCH (launch click batch), MW3_SHOTS + MW3_PNG
const G = Number(process.argv[2] || 0), END = Number(process.argv[3] || 0);
const out = [];
const SX = Number(process.env.MW3_SX || 1.154), SY = Number(process.env.MW3_SY || 1.252);
const click = (b, x, y) => {
  const cx = Math.round((x - 9) / SX), cy = Math.round((y - 9) / SY);
  // The slam and the move must land in different guest frames, or MW3 reads
  // their sum (-2000 + move) and stays at the clamp.
  out.push(`${b}:relmousemove:-2000:-2000`, `${b + 15}:mousemove:${cx}:${cy}`,
    `${b + 25}:mousedown:${cx}:${cy}`, `${b + 40}:mouseup:${cx}:${cy}`);
};
const key = (b, vk, hold = 10) => out.push(`${b}:keydown:${vk}`, `${b + hold}:keyup:${vk}`);
// Main menu -> Instant Action -> Pilot Entry, name "ACE" -> ... -> Launch.
// Target points are the original route's (tools/uop-game-ab.js mw3).
click(200, 65, 210);
key(270, 65); key(300, 67); key(330, 69);
click(370, 423, 320); // Pilot Entry: Accept -> Instant Action screen
click(470, 423, 320); // Instant Action: Accept -> loading
click(Number(process.env.MW3_LAUNCH || 900), 576, 432);
if (G) {
  // Gameplay: 50% throttle, target nearest enemy, then repeat a cycle of
  // turn left / fire / turn right / fire / retarget.
  // In the cockpit one batch is ~200 guest-ms (the default tick), so these
  // holds are 0.4-0.8 guest-s.
  key(G, 53, 2);
  for (let b = G + 4; b + 20 <= END; b += 20) {
    key(b, 69, 1);
    key(b + 2, 37, 4);
    key(b + 7, 32, 2);
    key(b + 10, 39, 4);
    key(b + 15, 32, 2);
  }
}
for (const b of (process.env.MW3_SHOTS || '').split(',').filter(Boolean)) out.push(`${b}:png:${process.env.MW3_PNG}/b${b}.png`);
const n = s => parseInt(s, 10);
console.log(JSON.stringify(out.map((s, k) => [s, k]).sort((x, y) => n(x[0]) - n(y[0]) || x[1] - y[1]).map(x => x[0])));
