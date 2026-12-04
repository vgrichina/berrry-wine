# LF2 single Deep attack attempt, 2026-12-04

**PRE_RESTORE_SOURCE_PIN_FAILURE.** The sole newly authorized runner launch
failed before reaching snapshot restore. No new arena image, released batch,
S edge or other guest input occurred. The requested ordinary attack observation
was **not achieved**. This is emulated Windows guest input/rendering compatibility,
not real input capture or security research. Evidence:
`scratch/runs/20261204-lf2-single-deep-attack-observation/`.

The run-local preloader rejected `test/main-timing-waits.js` with
`UNPINNED_SOURCE`. I reused the prior runtime inventory, which enumerated
`lib/`, host and selected runner files, and tightened the compiler observer to
require every consumed local file to have a prelaunch pin. I failed to include
this required test helper in that inventory. This was an investigation setup
failure, not an observed emulator compatibility failure. The helper's compiler
body was not executed. Its later disk hash is explicitly **post-close**, not a
fabricated prelaunch/consumed pin. The sole process scope is closed; no repair,
second launch, stale endpoint contact or fallback boot followed.

Prelaunch static checks passed for the exact retained base
`fda8874264be78d387d16968cc9c7408af4726bb223069d8295cccbca8288287`,
checkpoint `d5b7c833d6b0c20e2bca5e0f3a9c8ad84a1ce6196d7fbf8abc287c73a9eced09`,
and snapshot twin
`1d10fd46f669645241527e4f8e2b375270f21a7f73adcc989ee93f3c953ae90c`.
Production container parsing found batch **1131**, schema `e3e00e329920801b`,
19 parts and matching execution fingerprint. Twin transformation matched.
All **517** media declarations, app manifest (512 MiB, no bigMemory),
installer/EXE and reduced-index pins matched. **Production restore and restored
part digest checks were not reached**; static acceptance is not a successful
restore. No checks were bypassed and no module was replaced or built.

`admission.json` records prelaunch Git revision, Node executable identity,
232 runtime inventory entries and source differences from acquisition.
`consumed.ndjson` records 23 actual CommonJS compiler inputs; all matched disk
and their pins before compilation and after closure. The first unlisted helper
caused the failure. No dynamic `/proc/stat` was hashed as source.
`runtime-current.patch` and `runtime-untracked.patch`, plus the recorded
acquisition commit/patches and recipe, recover relevant runtime state;
`failed-source.patch` covers the missed helper relative to acquisition.
The tracked runtime patch passed reverse application checking. Recovery references
existing exact modules and media paths/hashes without copying them.
No claim is made about unused current WAT matching the retained module.

The prior [sprite evidence](lf2-retained-sprite-identity-20261204.md) establishes
Deep standing pic1 above tag 2 and John walking pic5 above blue Com in its one
retained image. Old Template/Deep appearance labels are superseded. No image or
declaration matrix was repeated, and no new live identity, frame state,
groundedness, facing, HP or overlap was observed here. Attack animation, recoil,
AI movement, contact, damage and defeat remain **UNKNOWN**. Declared projected
overlap and the old 48/12 proximity gate do not establish original depth
acceptance or a measured hitbox. There is no KO or performance claim.

One weighted slot (slot 1) was acquired with finite nonblocking probes. The
attempt requested one cooperative frozen stdin runner with a 60-second active
guard, 18-batch bound, native-supervise termination at 84 seconds and cleanup at
90 seconds. The native scope lasted about 0.074 seconds. Prelaunch free disk
was 10,429,755,392 bytes; the supervisor's sampled minimum was 10,485,084,160,
both above 6 GB. These samples do not prove continuous free space.

The **actual child exited 1**, and the **supervisor exited 1**. Both stdout and
stderr EOF events arrived. No command or quit was sent before failure. The
stdin finish event was **false**, so this is not claimed as graceful stdin
completion; the pipe closed with the failed supervisor. All keys were balanced
because none were sent. Runner PID 732986 and slot-holder PID 732968 were
absent; native receipt reports no tracked leaks, and an immediate nonblocking
slot probe succeeded. The run-local observer's exit 0 does not override either
exit 1. Its `close.json.failure:null` also does not override the retained
`consumed-failure.json` or native failure. The board watcher was retired.

Only this owned note is committed. Production, media and prior evidence stayed
read only. No code change/full build, download, fresh boot, probe, browser,
benchmark, Boat box or workers. Box ID/state/expiry/create/stop receipt are all
**null**. The previously rejected deletion of `/tmp/lf2-lane-board-read.txt`
remains closed; that file was untouched. Scoped evidence checks precede writing
`result.json` last. Ownership is released and this sole attempt stops.
