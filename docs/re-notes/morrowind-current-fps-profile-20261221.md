# Morrowind current FPS/profile — 2026-12-21, OWNER1047

## Update after main synchronization, 2026-12-22

The owner repaired synchronization; strict pull now succeeds at
`b864b3c371100aed30f7f1d29516a0250d2cb63c`. The historical synchronization
blocker described below is resolved. A fresh file-only check still finds
only 1 of the 5,930 manifest files, with 5,929 missing, including
`installed/Morrowind.exe`. `downloads/Morrowind.iso` is also absent.
No original game was launched, so current gameplay FPS and an executing
guest-Worker CPU profile remain unknown.

Evidence: `scratch/runs/coordinator-owner-resume-20261222/media-preflight.json`.
Telegram follow-up 7119 was acknowledged by the API; read status is unknown.
The earlier delivered replies to 1046 and 1047 are preserved. The requested
next input remains the owner's complete installation under
`test/binaries/candidates/morrowind/`, or a laptop current-main gameplay FPS
sample and matching executing guest-Worker profile. Main synchronization
alone does not restore the missing media or validate old performance data.

## Original file-only investigation, 2026-12-21

**Blocked on owned media. No fresh FPS or executing guest-Worker CPU profile was obtained.** This was a file-only preflight for Windows 98 emulator compatibility/performance engineering, using the owner's original game. It did not execute the game, inspect host input, or change emulator code.

Evidence: `scratch/runs/OWNER1047-morrowind-fps-profile-20261221/`.
`media-preflight.json` records the inventory, `missing-media.json` lists every
missing manifest URL/VFS path, and `environment.json` records the local source
references and host. The bounded check finished within the first 15 minutes.

The registered `.wine-assembly-browser.json` lists 5,930 files; only
`cd/Video/bethesda logo.bik` exists (4,649,856 bytes, SHA-256
`6e87713e2670d976c58cbe52e5fdbfaecbd39a2f4eff695e4d3ca4370904d03c`).
Missing files include `installed/Morrowind.exe`, `installed/binkw32.dll`,
`installed/Data Files/`, DirectShow companions, and the CD cue/autorun/video
files. The manifest itself survives. The original executable identity from
[the static Name-consumer note](morrowind-name-consumer-20261028.md) is
3,907,584 bytes, SHA-256
`f48300e194c6917cd98d235d259ebc3ab5d7c2071e9b41d798b996a8ce4d0676`.

No usable Morrowind-named archive/install was found in the bounded downloads,
test-binaries, user Downloads/Documents or mounted-media path inventory.
`cd/Morrowind.iso` is a dangling symlink to
`/Users/vg/Documents/projects/phone/wine-assembly/downloads/Morrowind.iso`.
`downloads/Morrowind.iso` is absent. The four documented recovery-map paths
checked are absent on this box; `/home/user/backup-untrack-20261210.list`
contains no Morrowind entry. No archives were unpacked, sessions searched,
protected donors touched, media downloaded, or media copied into Git.
Available disk was 9,259,225,088 bytes, above the 8 GiB task floor.

Root's 01:23 board request to Laptop-CLAUDE already asks for the complete owned
candidate tree, or a laptop current-main normal-play measurement plus actual
guest-Worker profile. No response was present in the board tail at closure.
Root received the media-only blocker at 01:26:18 and released its temporary
Heroes III pre-record hold at 01:27:04. No Morrowind resource handoff or emulator
locks were requested or taken.

The observed local HEAD is `03e4ad3b43da8e9f7476da71b10b86ed13097193`;
the existing origin tracking reference is
`c54390e0d0d15c5f6aa3d2646962dda95d567306`. This task did not fetch, pull,
compile, serve or execute either source. Protected foreign edits still prevent
normal synchronization. The existing audited reader candidate is explicitly
actual-byte authority, SHA-256
`de7e5505c4ef9bba14c5f8dc0e70e793c8a33a4052de5aad861706a16606db3c`;
it was inspected, not loaded or relabeled as published source. This note stays
uncommitted while publication is blocked.

## Prepared continuation, requiring restored media and a new resource admission

Restore the complete candidate tree to
`test/binaries/candidates/morrowind/`; avoid a redundant ISO transfer if that
tree is complete. If only the owner's original ISO becomes available, the
documented preparation command is:

```sh
node tools/prepare-morrowind.js --iso=downloads/Morrowind.iso
```

Preparation can execute registration inside the emulator: do not run it before
root's explicit ALL3 release and a fresh RAM/disk check. Keep at least 8 GiB
free throughout restoration. Recheck all 5,930 manifest paths and original EXE
identity before launch. The complete candidate and registry must be retained;
the single surviving movie cannot substitute for them.

Freeze freshly fetched published source through the existing audited reader,
canonical module and symbols, actual consumed runtime/Worker and served bytes.
Do not use mutable checkout serving as proof of published identity. No browser
source-serving adapter or current-module symbol closure was earned here.

Existing `tools/profile-web-frames.js` accepts these measurement options:

```text
--app=morrowind --headful --threads --query=?perf --warmup=0 --seconds=20
--present-log=<owned-run>/baseline-presents.json
```

The separate matching-scene profile adds:

```text
--cpu-profile --cpu-profile-dir=<owned-run>/profiles --cpu-profile-top=30
```

These are option sets, **not an unattended approved gameplay route**. A fresh
reviewed browser-input route or exactly matching supported snapshot is still
needed. The tool's `gate:PATH@SECONDS` option waits before sampling, but its
timeout merely continues: independently enforce scene admission and stop on
failure. Do not accept a menu/load window because a gate timed out. Do not use
the helper's renderer-direct scripted input for this ordinary-input task.
Respect its browser-owner cleanup behavior; never retire another task's browser.

For an already admitted fresh browser/controller session, the exact CDP sampling
sequence is `Profiler.enable`, `Profiler.setSamplingInterval` with
`{interval:200}`, `Profiler.start`, bounded matching-scene observation, then
`Profiler.stop`. Attach to the **executing guest Worker** session, retain its
target URL/identity and raw `.cpuprofile`, and prove sampled WASM execution;
a page-only or render-Worker profile does not satisfy this request. Attribute
`wasm-function[N]` using the exact executed module's symbol map, rather than a
mutable build's index. Worker `Atomics.wait` samples are waiting, not guest CPU.

Earn the prison-ship scene through ordinary reviewed input, accept Name normally,
and verify active world/player movement. Take bounded baseline windows before
profiling, with actual elapsed time and original completed presentation counter
deltas over the active scene. Label presentation rate separately from logical
game FPS and page rAF. Record resolution, quality, clock, Auto slice, actual
Worker/backend, CPU/engine and contention. Keep software/SwiftShader and NullGL
separate; no-render profiles cannot establish rendered FPS. Profile overhead
must be labeled. Historical movement and old profiles remain historical only.

All current runtime values (FPS, presentation delta, active duration, loaded
module, backend, sampled CPU and top costs) remain unknown. No game regression,
normal Quit, gameplay release or quiet-host CPU median is claimed. No box was
created: box ID/state/expiry/stop receipt are all null. No children, browser
profiles, Workers, servers or emulator locks were created by this task.
