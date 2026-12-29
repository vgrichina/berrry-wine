# Cave Story: ordinary save to Polar Star; combat and closure fail

One fresh current-module original reached Hermit Gunsmith and earned the Polar
Star through ordinary controls. The changed lower-spike route succeeded without
damage. The later combat attempt ended in contact death without an observed
enemy HP decrease. The author then incorrectly invoked the live-only pause
helper on the death screen, terminally failing the caller. Ordinary Quit, full
retirement censuses, actual `client.finish()` and normal whole closure were
**not completed**. This is a partial gameplay result and failed caller run,
not P1 acceptance or evidence of an emulator defect.

Evidence is in `scratch/runs/P1-cave-polar-star-after-lf2-20261229/` (RUN,
ignored). Guest controls and read-only original binary/state inspection serve
Windows 98 emulator compatibility testing. No production source, original game
asset, saved byte, clock, guard or registry was changed. There was one original,
one guest death, no ordinary retry, no old snapshot, and no contact with the
failed scope after its terminal error.

## Current qualification and ordinary save

The run authenticated P0 after-upstream-merge `result.json` and
`build-summary.json`, normal locked FULL and four focused test exits, all 167
actual compiler inputs, compiler facts, and both physical/retained modules.
Runtime HEAD was `6b9b62f3890d410bebfbdfd791d926e92678ca36`, with only report
changes after P0's qualified source. The browser actually compiled the current
3,001,149-byte tail module:

`cce0305e5b769bb1870100aa3e37e2f6ee75b495d1ef1f523fcd1d7443032d57`.

The 3,004,229-byte compatibility module remained
`45b0fb9150075b15d98cf42a63298a08cd2f4f2556544b782c98de748b66803f`.
All 196 canonical static pins and 439 original assets matched; the original
assets were also compared independently with the normally closed predecessor's
complete list. Ten actual local HTTP dependency reads passed. Final endpoint-free
checks found the same source, inputs, modules, static files and assets through
actual runtime closure. Later runtime source changes need current qualification.

The normally closed predecessor's ordinary `Profile.dat` is 1,540 bytes,
SHA-256 `1f0180be31b97ba7efdcc0c6f81d788bef65eaccfaeacb34ccc6ea13a9ebbfce`.
Its before-absent observation, ordinary save and visible confirmation were
verified. This save is Start Point, stage 13, earned en route to First Cave;
it is not a saved stage 12 checkpoint. The maintained VFS imported these exact
bytes before the first guest slice, closed its handle and verified readback.
Ordinary Load actually restored stage 13, HP 3, x240.195/y112, weapon 0.
The personally reviewed `03-ordinary-load.png` and response 004 retain the
fresh cross-profile load. No save bytes were modified or reconstructed.

## Admission, caller controls and actual route

The worker stayed LIGHT behind SimCity until ROOT's distinct native and browser
handoff at 03:22:00Z. The genuinely new ROOT context was
`P0-P1-future-guards-20261229T024519/context.json`, with actual observer
identities/script hashes and fixed 06:06:24Z expiries authenticated. Old guards
and their 04:11 expiries were untouched. Runtime/cleanup/whole deadlines were
04:10:00/04:20:00/04:25:00Z, providing the required 45+10+5 minutes.
The fresh launch began 03:23:01Z in real TTY 90856 after its writable nonce
check. Thirty-one caller inputs were frozen and remained byte-exact.

Sixty-five actual offline controls passed before admission: 22 authority,
seven persistent-client, two Chrome-close, 14 spike-safety/actual movement-body,
and 20 exact ordinary-save/concrete-route cases, including the actual maintained
VirtualFS import. All 31 callers passed syntax. These checks did not qualify
death-screen Quit orchestration. The live-only pause guard remained strict.

The changed route used the predecessor's seven retained trajectories and
original stage geometry, with fresh observations at every movement boundary.
Coordinates below are read-only observations, not injected destinations.

| Actual replies | Result |
| --- | --- |
| 005–014 | Ordinary upper route and Down door reached First Cave, stage 12, x592/y176, HP 3. `04-first-cave-arrival.png` was reviewed. |
| 015–029 | First spike crossed; short descent/brake/settle brackets reached x378.590/y288, HP 3, stationary dry support, released input. |
| 032–036 | Reviewed `05-lower-supported-launch.png`; eight-counter Left run-up, three-counter Left+Z, then two 12-counter Left brackets cleared the previously fatal floor spike. Neutral settling reached x255.209/y368, HP 3. |
| 038–053 | Descending corridor reached x402.227/y592. Bat contact reduced HP 3 to HP 2. |
| 055–063 | Initial jump fell short safely at x499/y608; return reached dry x419.732/y597.865. Eight-counter Right run-up plus held Right+Z crossed the barricade. Contact reduced HP 2 to HP 1; settling reached x606.033/y611.018. |
| 065–081 | Supported step jump reached the east shore. Two jumps encountered the entrance ledge; fresh short lift crossed its edge. From dry x819/y613.5, vertical Z 26 then Right+Z 18 and neutral 25 landed x843.271/y576, HP 1. |
| 083–088 | Ordinary Down entered Hermit Gunsmith, stage 90. `08-hermit-room-visible.png` shows the original room, sleeping gunsmith and chest. Ordinary movement reached x221.736/y144. |
| 090–095 | Down opened the chest; Z dialogue awarded weapon 2, level 1. Reviewed `11-polar-star-award-complete.png` visibly says “Got the Polar Star!” |
| 098–116 | Original stage 18 transmission and Z dialogue returned to stage 90; ordinary Down returned to First Cave, x848/y576, HP 1, weapon 2. Reviewed `17-armed-first-cave-return.png` shows the armed player. |
| 118–126 | Westward combat approach crossed the lower shore but overshot into x543.568/y640 beside the jumping critter. Up+X and a later horizontal volley did not reduce any observed enemy HP. Critter contact killed the player at x530.914/y640. |

`route-outcome.json` retains the commands and actual milestone states. Across
49 samples in the two firing replies, original slot 185/type 64 remained HP 2;
the other observed enemy slots also show no HP decrease. Firing and acquisition
are not counted as enemy damage. `18-combat-contact-death.png` visibly says
“You have died.” No second life was attempted.

Original audio was nonzero during Load, gameplay, award and return. For example,
the award reply 093 has AudioContext time 1048.636s, peak 0.66961 and RMS
0.39025; the transmission legitimately contains a silent sample as well.
Movement and reviewed pauses retain balanced physical keys and drained input.
Required pause acknowledgements and selected named gameplay scenes are retained;
some duplicate pause images rendered black in the viewer despite byte equality
to the personally reviewed menu PNG, SHA-256
`41960fad67a82ec4f4017339b89a0e815928729d8a9b5c5d8fc9eee674b8f655`.

## Terminal caller failure and containment

After the death scene, `observation-close` succeeded and drained/stopped the
observer. The author then sent `pause-original`, which calls a helper requiring
a live controllable guest. The current death state was HP 0/flags 4 with the
emulator still running. Its exact rejection was:

`pause requires live controllable guest, HP alone is insufficient`.

This command failed before sending Escape. The queue correctly treated the
exception as terminal. No further endpoint command, Quit, retirement-audit,
finish request or reconnect was attempted. The new current prerequisite is
caller orchestration for ordinary Quit from an original death screen. It is
unresolved; this report does not weaken the live gameplay guard or claim a
production emulator cause. `test-death-state.js` reproduces the rejection
offline from the actual response 127 death state, verifies zero key edges and
absence of retirement/finish receipts. The failed runtime was not reopened.

Actual queue, client, native and launch exits were 1. The real TTY joined at
03:45:07Z. Whole and queue stdout/stderr reached EOF, finished gzip and fsync,
but these are failed joins. Chrome's close request was UNKNOWN; supervised
SIGTERM drained it with exit 0 and `normal:false`. Its exit 0 does not establish
normal closure. There is no full current raw 16-host/7-alias/input retirement
census, no actual awaited `client.finish()`, no guest retirement proof and no
normal whole result.

`endpoint-free-closure.json` proves containment separately: 22 recorded runtime
process identities and eight additional tracked native PIDs absent, all seven
leases simultaneously reacquired and released, 31 frozen callers unchanged,
196 static pins/439 assets/167 inputs and both module pairs exact. Maintained
browser workspace cleanup completed and removed its disk-backed temporary root.
The owned board watcher was stopped. No manual browser-profile cleanup was used.
Peak owned RSS was 2,216,898,560 bytes; minimum available RAM 3,187,822,592;
minimum free disk 7,079,817,216; peak allocated output 71,778,304. Neither
resource guard triggered. Source freeze/runtime leases were released after this
audit; remaining report publication was LIGHT only.

`authored-errors.json` also retains the earlier LIGHT HEAD/readiness race,
the corrected closed-handle tombstone fixture assumption, and a local malformed
move-condition refusal before runtime delivery. The death-screen pause call is
the material runtime error. No source fix or extra runtime is claimed. This
report-only change uses the authenticated P0 build, the 65 pre-admission controls,
actual original route, endpoint-free audit and exact offline failure reproduction;
no new production build was needed. Explicit-path report publication, Git/binary
delta, caller patches, recovery recipe and SHA-256 evidence manifest are retained
in RUN. External box ID/state/expiry/stop receipt are all null.
