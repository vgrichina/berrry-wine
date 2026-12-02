#!/usr/bin/env node
'use strict';
// tl;dr: writes route-finder rtd's routes.json (quake2_demo, castle_gm5,
// spelunky_classic) for vroute.js. Inputs are generated from small repeating
// key cycles: each cycle is a list of [offset, action, vk] presses, repeated
// every PERIOD batches from FIRST until the route's last batch.
//   node rtd-routes.js OUT.json
const fs = require('fs');

// cycle: [[offset, holdBatches, vk], ...] -> keydown at offset, keyup after hold
function cycles(first, last, period, presses) {
  const out = [];
  for (let t = first; t + period <= last; t += period)
    for (const [off, hold, vk] of presses) {
      out.push(`${t + off}:keydown:${vk}`, `${t + off + hold}:keyup:${vk}`);
    }
  return out;
}

const VK = { ENTER: 13, SPACE: 32, LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40,
  A: 65, D: 68, S: 83, W: 87, Z: 90, X: 88, SHIFT: 16, CTRL: 17 };

const routes = {
  // Quake II demo, ref_soft, map demo1 (Outer Base). Batch clock at 20 ms per
  // batch: on the default service clock a frame is worth ~8 guest seconds and
  // loading never leaves "loopback: client_connect". In game by batch 1000.
  // Cycle: walk forward, turn right, fire, back up, turn left, strafe.
  quake2_demo: {
    b: 4200, win: '1200:4200',
    args: ['--app=quake2_demo', '--args=+set vid_ref soft +map demo1',
      '--batch-size=100000', '--tick-ms-per-batch=20'],
    // Before the window: console (`), "god", Enter, console off -- the
    // courtyard guard otherwise kills the player and the reload lands in the
    // window.
    input: ['1000:keydown:192', '1003:keyup:192', '1010:keydown:71', '1013:keyup:71',
      '1016:keydown:79', '1019:keyup:79', '1022:keydown:68', '1025:keyup:68',
      '1030:keydown:13', '1033:keyup:13', '1045:keydown:192', '1048:keyup:192',
    ].concat(cycles(1100, 4200, 320, [
      [0, 90, VK.W], [95, 30, VK.RIGHT], [130, 20, VK.ENTER],
      [160, 60, VK.S], [225, 30, VK.LEFT], [260, 40, VK.A], [305, 10, VK.ENTER]])),
  },
  // Castle of Elite (GM5). Window 3800, title 4000, Enter -> level select,
  // click Easy 1 (screen 160,122) -> "1-1: The basics" by 4450. Cycle: run
  // right with a jump, run left with a jump, place a brick (left click) and
  // destroy it (right click) in the open area above the floor.
  castle_gm5: {
    b: 5300, win: '4600:5300',
    args: ['--app=castle_gm5', '--batch-size=100000'],
    input: ['4100:keydown:13', '4105:keyup:13', '4400:mousemove:160:122',
      '4402:mousedown:160:122', '4406:mouseup:160:122']
      .concat(cycles(4500, 5400, 120, [[0, 40, VK.RIGHT], [10, 4, VK.UP],
        [50, 40, VK.LEFT], [60, 4, VK.UP]]))
      .concat(...Array.from({ length: 6 }, (_, i) => {
        const t = 4500 + i * 120 + 95;
        return [`${t}:mousemove:250:230`, `${t + 1}:mousedown:250:230`, `${t + 4}:mouseup:250:230`,
          `${t + 12}:rclick:250:230`];
      })),
  },
  // Spelunky Classic (GM8, D3D8). Same boot as gen-input-classic.js, but under
  // --branch-clock the 25040-27440 Left hold walks the player past START
  // (x~165 of 1024 at 27740, door ~225-280), so Up hit nothing and the old
  // window stayed in the title room. Release Left at 27200 instead (walk is
  // ~0.278 px/batch, ~40 px slide; stops in front of the door), Up
  // 27560-27800 -> tutorial. The guest stops polling input for ~158 of every
  // ~375 batches (GM8 pacing wait at 0x4081c0/0x49a6bf, e.g. 27505-27663), so
  // an Up shorter than that gap (27560-27620) reaches the guest as one
  // keydown+keyup pair in the same poll and the door ignores it.
  spelunky_classic: {
    b: 28900, win: '28500:28900',
    args: ['--app=spelunky_classic', '--d3d9-gps=null', '--screen=1024x768',
      '--batch-size=100000'],
    input: ['21000:keydown:13', '21020:keyup:13', '22020:keydown:13', '22040:keyup:13',
      '25040:keydown:37', '27200:keyup:37', '27560:keydown:38', '27800:keyup:38']
      // The tutorial level is up by ~28300 (27900:28300 is the load: 16
      // presents). In the level a batch is ~75 ms user and ~0.43 presents, and
      // the pacing wait almost never sleeps, so the guest polls every ~2
      // batches: short holds land. 100-batch cycle: run right + jump + whip,
      // run left + jump + whip.
      .concat(cycles(28300, 28900, 100, [[0, 40, VK.RIGHT], [10, 10, VK.Z],
        [45, 5, VK.X], [50, 40, VK.LEFT], [60, 10, VK.Z], [95, 4, VK.X]])),
  },
};

const extra = process.env.RTD_EXTRA ? JSON.parse(fs.readFileSync(process.env.RTD_EXTRA, 'utf8')) : {};
Object.assign(routes, extra);
fs.writeFileSync(process.argv[2], JSON.stringify(routes, null, 1) + '\n');
// Exactness variant: same routes plus --uop-opt=0x6ffdb7 --no-fpu-direct
// (vroute's XC arm has no --no-fpu-direct), written beside as *-xcn.json.
const xcn = {};
for (const [k, r] of Object.entries(routes))
  xcn[k] = { ...r, args: [...r.args, '--uop-opt=0x6ffdb7', '--no-fpu-direct'] };
fs.writeFileSync(process.argv[2].replace(/\.json$/, '-xcn.json'), JSON.stringify(xcn, null, 1) + '\n');
// Visual variant: --d3d9-gps=null draws nothing, so captures come from a
// software-executor run of the same route (its Stats must equal the null run).
const vis = {};
for (const [k, r] of Object.entries(routes))
  vis[k] = { ...r, args: r.args.map(a => a === '--d3d9-gps=null' ? '--d3d9-gps=software' : a) };
fs.writeFileSync(process.argv[2].replace(/\.json$/, '-vis.json'), JSON.stringify(vis, null, 1) + '\n');
console.log(Object.keys(routes).map(k => `${k}: ${routes[k].input.length} inputs`).join('\n'));
