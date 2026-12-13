# Warcraft III Prologue: bounded first-quest attempt, 13 December 2026

Run `warcraft3-prologue-first-quest-20261213T4884` reaches the second visible
Prophet circle through three ordinary right-click orders. **No quest/objective
text update or completion is verified.** No guest fault or emulator cause was
reproduced, and no production code changed. This is original-game Win98
compatibility/rendering/input work; no tracing or disassembly was needed.

## Tested identity and route

Initial source HEAD is `701a6028fbba494c22cd9a64bb433ca873d228d5` on main.
The initial relevant source patch is empty. Strict Node 24.22.1
`tools/watx-facts.js --verify-build` verifies all 160 source inputs, compiler
and build fingerprints, and the canonical 2,809,025-byte module SHA-256
`76018fbe64569f4286b8b2fb3a1b1be5b21761a5f7eb58ceabd3f8eea5bae40a`.
The retained module was served at the actual requested WASM URL with that hash;
no WAT source was served. Later foreign CursorPoint work is not attributed to
this module. Compiler facts, Git reference, HTTP hashes and exact driver bytes
are retained. No fresh full-build or CI receipt is claimed.

All twelve registered media paths exist and have before/after matching hashes.
The EXE/Game.dll/Storm.dll/MPQ hashes match the recorded original pins. There
is no `.wine-assembly-browser.json` in this candidate root; the unchanged
`lib/apps.js` entry supplies the complete registered manifest. No media,
configuration, fixture, registry or census files were changed.

One fresh Chrome 151.0.7922.108 headless session uses the normal documented
SwiftShader GL harness, `defaultViewport:null`, a 1280×913 actual content
viewport, default Worker/audio/clock/CPU/memory/backend settings, registered
`warcraft3_demo`, `-opengl -window`, and expanded Worker code cache.
Live metadata confirms Workers, 536,870,912-byte memory, expanded cache and a
running requested AudioContext. No sound-quality claim follows. The auxiliary
renderer-stat queries returned null/empty; a specific live GL producer identity
was not independently recovered. No renderer override was supplied.

The visually reviewed route is Single Player → type printable profile `a` →
Create → Campaign → Prologue: Exodus of the Horde (Normal) → Chasing Visions
loading → visible PRESS ANY KEY prompt → Space → actual opening cinematic →
Escape. Inputs use ordinary DOM mouse/keyboard events. Screenshots are raw
composited DOM captures clipped to live geometry: canvas rectangle
`x=10,y=194,width=940,height=681`, backing size 800×600. Coordinates below are
observations for this run only.

## Visible progress and exact limit

`14-thrall-before.png` shows selected Thrall, Level 1 Far Seer, near image
`(334,430)`, 500/500 HP and 285/285 mana. F9 opens the real quest panel:
**Find The Prophet**, with both objectives **Follow the narrator's directions**
and **Find The Prophet**. Description: the troubling dreams foretell a dark
presence; find the Prophet to quell Thrall's worries. `15-quest-before.png`
retains the actual text. Done closes the panel, and the game displays the
ordinary right-click movement hint.

1. DOM right-click `(565,403)` moves Thrall into the first visible glowing
   circle, near image `(554,205)` in `17-after-order1.png`. The original rocks,
   path, stone circle and camera stay fixed. The Prophet disappears from that
   circle. The settled frame adds the tutorial's camera-scroll hints, including
   use of the UP/DOWN/LEFT/RIGHT arrow keys. This is tutorial progression, not
   evidence that either quest objective changed.
2. DOM right-click `(610,251)` moves Thrall north along the currently visible
   path, near image `(597,53)` in `19-after-order2.png`. The first circle and
   rocks remain fixed. Two separate 250 ms Up-arrow presses follow the visible
   camera hint; these pan the terrain and reveal the next Prophet circle.
   That camera displacement is not counted as hero movement.
3. DOM right-click `(625,380)` targets the newly visible circle. Ten seconds
   later Thrall stands in it near image `(614,179)` in `22-after-order3.png`,
   with the second circle, nearby rock cluster and path fixed relative to the
   preceding camera view. Fog reveals nearby terrain as he arrives. The Prophet
   is no longer visible there. HP/mana remain 500/500 and 285/285.

The final ordinary F9 inspection (`23-quest-after.png`) has exactly the same
quest title, two objectives and description. There is no completion marker,
new quest, visible hostile or combat. Zero attack orders were issued. The
three-order limit ends the attempt; there is no fourth movement, hidden-map
inspection, guest write, teleport, save edit, forced clock or second original.

## Closure failure and validation

The original fixed 20-minute hard deadline was set before launch, with a
separate cleanup deadline twenty seconds later. The session ended earlier,
08:15:27 UTC. All issued mouse/key gestures had paired release edges. The
task-local quit handler then attempted an extra Puppeteer mouse-up without
checking held state. Puppeteer threw **'left' is not pressed** before the
handler reached Stop All. Its terminal flag prevented another stop attempt.
This is a harness cleanup defect, not a guest/emulator blocker or a successful
normal shutdown. Executed driver bytes and `error.json` remain unchanged.
No normal Stop, memory-release, render-retirement or audio-release ACK exists.
Browser close/page lifecycle is not substituted for those receipts.

The finally block closed Chrome and the HTTP server and removed the fresh
profile. Native supervision reports exit 1, signal null, no termination cause,
and `leaked:false`. Independent postflight finds all 25 tracked runtime PIDs
absent, no server listener and no profile. The command sender subsequently
times out waiting for the missing quit reply; no endpoint was recontacted.
Process discovery is sampled. Native disk samples stayed above 10.3 GB;
weighted emulator slot 1 was released after native closure. The initial RAM
check showed 5,287 MiB available. No Boat box was created: box ID/state/expiry/
create/delete/stop receipt are all null.

Node 24 `check-load-pe-callers` passes, with its documented sixteen unchecked
string/template/comment sites. No new PE or authored emulator regression was
needed. RED/GREEN/reversion and a post-fix original are inapplicable because
there is no production fix. Two read-only postflight helper attempts initially
threw ESRCH on already absent PIDs; the corrected filesystem-only check passes.
The retained HTTP 404s concern build-info/auth/font bundle/stdole32.tlb and its
part probe; none names a registered Warcraft media file. No guest fault was
observed and these misses are not assigned a causal role.

Recovery uses the recorded Git commit and empty initial source patch, retained
module/compiler facts, exact run scripts and original media path/hash list.
All frozen rejected actions, including the 4840 cleanup scope, remain untouched.
