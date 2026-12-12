# Cave Story current execution, 2026-12-02

## Original startup audio: initial PCM verified, 2026-12-11 (2960)

**Initial Organya source PCM and passive host-output PCM tap PASS. No
demonstrated emulator contract defect; no runtime fix. Physical speaker output,
device mixing, real-time continuity and audiovisual synchronization remain
unverified.** This is original Windows 98 guest sound compatibility inspection,
not real-system input capture or exploitation. Only the original startup/title
ran; no keys, menu selection, route, checkpoint or guest-state patch.

Evidence: `scratch/runs/cave-story-original-audio-20261211T2960/`.
Read `verification.json`, `guest3.log.gz`, `audio3.jsonl`, `state3.json`,
`initial-audio.png` and `native3/receipt.json`. The personally viewed 640×480
primary image shows the original Japanese title and New/Continue menu.

The tested source is committed main
`cfa8a5230907e9e53fce63257e8b80d88c0cf919`; 157 WAT inputs are individually
verified against Git. The canonical compiler/protection/layout helper compiled
them **in memory**, yielding module SHA-256
`c68a2157c2fd170488fdbfa549087182bf85c7ec00c5902bfea0f7fb7490e8cd`
(2,755,328 bytes), supplied at the normal module-read boundary. No module or
media copy was retained. This excludes the other worker's pending message-filter
WAT changes without editing their files or the shared build. The 15 relevant
host/compiler files inventoried at verification match that commit; this is not
an exhaustive runtime-read audit. All 436 manifest/media inventory paths match
their before-run hashes, including the registered manifest. `Doukutsu.exe`
remains `e02cc98f5914ec80abe2b6190cf158b889db08ae3fa3eb8074283495e8ad770b`.

Node 24.18.1, registered `cave_story`, ACP932 and existing Japanese font,
512 MiB, cooperative threads, default 1,000-block batches and service CPU rate
5,000 were preserved. No locale, DLL, manifest, renderer, sound option, gain,
clock, service price, RAM, batch budget or runtime bound was changed. Normal
startup probes find no `Config.dat` or `mute`; no replacement was supplied.

### Actual original contract

- `DirectSoundCreate(NULL,...)` and cooperative level 3 return success.
  All **472** buffer creations return S_OK: one primary plus **471** PCM
  secondaries, each PCM tag 1, mono, 22,050 Hz, block alignment 1, unsigned
  8-bit. Sizes vary with the original instrument/effect synthesis.
- All **471** Lock/Unlock pairs are ordered on the same object and owner and
  return zero. Actual locks start at offset zero, fit their allocated buffer,
  and their Unlock byte totals equal the requested spans. No wrap/refill is
  requested in this bounded initial path. There are **zero** host
  `voice_refresh_ring` calls: these are prefilled instruments, not a software
  mixer continuously refilling one output ring.
- Original `0x41b380` loads `WAVE`/`WAVE100` and copies 0x6400 waveform bytes.
  Organya buffer construction returns through `0x41a9d4`, Lock through
  `0x41aab8`, Unlock through `0x41ab3d`. PixTone construction uses
  `0x42095e`/`0x420ba4`; its initial 1,000-byte loop is valid unsigned-8 silence
  (all 128), not evidence that the later musical voices are silent.
- Original resource loads request `ORG`/`XXXX`, then title `ORG`/`Curly`.
  `timeBeginPeriod` and periodic `timeSetEvent(128,10,0x41c230,0,1)` followed
  by `(92,10,0x41c230,0,1)` succeed. The actual T1 trace calls DirectSound
  Play/Stop/SetCurrentPosition. There are **9,889** Play entries and matching
  total completed host play calls (one initial silent loop plus 9,888 music
  calls). No waveOut, mmio or MCI calls were observed in the selected API trace.
  WinMM is the note timer here; it is not a waveOut PCM stream.

First non-silent source: voice 720898, 128 bytes, 122 non-silent samples,
range 94..158, format 22,050/mono/8, selected frequency 26,560 Hz,
SHA-256 `3d29984e5aa5059a49a4775027b5b6c313547a7c10219d45e15880bee51da055`.
The real host Play completes with zero and marks the voice playing. Other
initial voices include a 64-byte waveform (63 non-silent samples) and a
10,000-byte percussion sample (8,987 non-silent samples).

The existing passive host PCM tap was attached only to hash output submissions;
it creates no AudioContext, recorder, fake driver or output device and does not
change playback scheduling. Its first emitted span has **20,291 bytes**, 19,341
non-silent samples, range 94..158 and SHA-256
`aa57cd7ad7d79352f29a2390c0b7fbbaad722a31e8befbd1626c94b345f7cee3`.
The accompanying actual gains are L 0.3050174122152026 / R 0.2672106857276376.
Of the first 64 tap records, 63 contain non-silent samples; the remaining
record is one sample equal to midpoint 128. All 64 have nonzero gains.
These are **pre-gain, pre-device PCM bytes with gain metadata**, not mixed
speaker PCM. The headless AudioContext is null. The 998 ordered diagnostic
records preserve synchronous host completions; their `thread:0` field is a
missing-context-ID fallback and must not be used to attribute cooperative T1.

This establishes actual initial nonzero audio data beyond successful init or
title pixels. It does not establish correct tempo, hardware consumption,
callback timing relative to Windows, uninterrupted playback or sound-effect
audibility. The large default-service guest-time advances and rapid note work
are not a calibration result; any timing-quality claim still needs the owner's
laptop/real-Windows reference work, without a rate hack here.

### Failed scopes, checks and closure

Scope 1's oversized 100,000-STEP request exceeded the unchanged 60-second
controller ACK deadline; completion is UNKNOWN. It ended at batch 64,832 with
native/controller exit 1 and no tracked leaks. Its first observer wrapped the
outer audio-host object instead of its imports, so its empty counters are not
PCM evidence. Its shared-build inventory was `e8f3110c...`, already different
from committed-main `c68a...`; it is excluded from current-main qualification.
There is no proof of a change between inventory and the actual module read.

Scope 2 compiled canonical main successfully but failed before guest startup:
the authored preload also compiled in the desktop Worker, delaying readiness
until `Process desktop: ETIMEDOUT`. It exits 1/no tracked leaks. Scope 3 fixes
only that authored observer setup by excluding helper Workers. Every ordinary
STEP grants 1,000 batches; at the first returned boundary with nonzero PCM it
captures title at 60,000, advances ten more batches, acknowledges Quit and
exits 0/no tracked leaks. Both failed endpoints remain closed and were never
contacted again. All recorded native identities are absent; slot 1 is released.

Run-local `verify.cjs` passes Git/media identity, actual formats, valid ordered
Lock/Unlock completions, nonzero source and tap checksums/gains, host completion
order, normal final Quit and all three receipts. Two earlier checker assumptions
are retained as failures: equating the foreign shared-build inventory with the
intentional main compile, and requiring every PCM span to contain a nonzero
sample (the one-byte midpoint span disproves that). Neither was an emulator
regression. No tracked regression or new full-build claim is appropriate for
this documentation-only result; no production files changed.

The recovered launchers retain finite native/disk watchdogs. No snapshots,
WARP, replay, benchmark, box, deeper cave, input qualification or public
deployment. Box ID/state/expiry/create/delete/stop receipt are all null.

Task `T-c2cdfca7-6fdf-4927-aa08-823742849143`. Evidence lives in
`scratch/runs/20261202-cavestory-current-exec/`. This is Windows 98 emulator
compatibility work: ordinary JP guest input exercises the original game,
not the host user's keyboard. No public deployment is involved.

The registered app is `cave_story`, candidate `cave-story`. All 435 manifest
entries are present and hashed in `registered-media.json`. The executable
matches SHA-256 `e02cc98f5914ec80abe2b6190cf158b889db08ae3fa3eb8074283495e8ad770b`.
No media was fetched or copied into evidence.

The full locked build failed at `callback-census` before compilation. Its
exact changed, unknown and stale producer diagnostics are in `build.log`.
The worker did not refresh census hashes or modify foreign code. A diagnostic
module compiled by the Caesar III worker from the shared current sources is
retained as `current.wasm`, SHA-256
`c343bec435d201d9c9864b593bfa3aba1a316bf5ccddc3b8080f96efdae68644`, with the
producer compile log. The coordinator subsequently repaired the census and
perf-live's full locked build passed; `shared-build-after-repair.log` retains
that result. Its canonical module is byte-identical to the retained diagnostic
module (the SHA-256 above). The earlier failure remains recorded. The build
repair does not supply gameplay or performance evidence or justify promotion.

## Fresh gameplay and input

The supervised current-source original reached a playable starting cave room.
Personal review of `gameplay-a.png` (batch 842) and `gameplay-b.png` (885)
shows the character moving from the central platform to the lower right.
Ordinary Right down/up was delivered at batches 844/887 and Z down/up at
851/862. The maintained test's movement assertion passed before the added
snapshot request. These are gameplay/input evidence, not a performance result.

The added save then failed at `lib/snapshot/format.js:50` with
`TypeError: zlib.zstdCompressSync is not a function` on Node 20.20.2.
The process scope closed with exit 1, no signal and no leaked processes;
`guest.log`, `route.log` and `supervisor/receipt.json` retain the exact cause.
No failed endpoint was contacted again. Two earlier run-local wrapper path
mistakes stopped before guest startup; their scripts/logs/receipts are retained
with `preflight-skip-` and `preflight-pathfail-` prefixes. They are harness
preflight failures, not game regressions.

## Verified snapshot and WARP

The dedicated snapshot worker restored the missing host integration and
fixed Node 20's optional-zstd compatibility in `daeb4075c`. Initial missing
flag checks and the failed original save remain evidence of resolved shared
prerequisites. No emulator or game-route correction was needed by this worker.

A fresh deterministic route reuses the observed Z-event batches. At batch
841 it changes the execution budget to 100 blocks, then requests a bounded
`842+10` save. The actual save is batch 842: 4,376 pages, two cooperative
instances and 19 host parts. Its personally reviewed image shows the playable
starting cave. `fresh-save/command.json`, `input.txt`, source patch and native
supervisor receipt retain the exact reproduction.

`verify-record/verify/verdict.json` proves uninterrupted versus restored
continuation through batch 967: identical memory, all host-part digests,
6,284 crossings, exact end PNG and all non-META round-trip chunks. All three
verification children exited 0 without leaks.

The first recording, 842–967, passed full-memory replay but spans **23,766
guest milliseconds**. It is retained as calibration, not the requested
window. The final shorter recording is:

| Field | Actual evidence |
| --- | --- |
| App / window | `cave_story`, batches 842–895 |
| Guest duration | 11,372 ms, from original replay-boundary clocks |
| Presentation events | 1, summed `frameEnds` delta across both instances |
| Run calls / instances | 335 / 2 |
| Full-memory replay hash | `2032051906:54687773`, recorded = replayed |
| Snapshot SHA-256 | `f6e2fc72d38464bd6a7a9fbd5b31916a54140427b127c276fc9c319f1a272236` |
| Snapshot twin SHA-256 | `08c54b7678067b060f07db85992516226b0d1a16b17dc7d049a6267de1210cb8` |
| WARP SHA-256 | `804e7464cbd9ea5e6f4043f29a01dbf479b3bc4c9ea8581dfb715ac4884844c9` |

The end image was personally reviewed as the same playable cave. The short
window includes ordinary Right/Z input; independent original before/after
images establish responding gameplay input. One presentation event is a
small denominator and does not establish physical FPS or steady-state speed.

The canonical capture is `scratch/perf-suite/cave_story/recipe.json`, with
hashed snapshot, exact twin, WARP, input, patch, capture evidence and logs.
The old preparation recipe is preserved byte-for-byte as
`preparation-recipe-20261202.json`. `loadRecipe` and suite validation pass;
validation correctly reports `targetMet:false` without engine receipts.
Source basis is `74d6b235f` plus the retained patch; the relevant source patch
is byte-identical at the documentation-only descendant `5d1343ebb`.

## Quiet benchmark handoff and limitations

The latest owner instruction reserves final CPU measurement for the single
quiet benchmark worker. The complete capture and hashes were posted to that
worker on the messageboard. Both native engine binaries exist locally, but
this worker performed no native d8/SpiderMonkey benchmark. Incidental timing
fields in correctness-tool logs are not performance evidence. Final CPU
ms/guest-second and CPU/presented-frame remain null pending the quiet batch.
No benchmark box was created here: ID/state/expiry/create/delete/stop receipt
are all null.

The owner changed serialization while a legacy correctness scope acquired its
lock. Its childless cancellation check correctly refused; no signal was sent.
That scope completed verification and calibration, then naturally reached its
finite measurement-assembly deadline because the marker permitting local CPU
execution was deliberately withheld. The fresh short capture used the shared
three-slot helper, exited normally and leaked no processes. This expected
wrapper deadline is not a guest or snapshot failure.

Japanese dialogue correctness, original-package integrity and distribution
review remain unresolved release gates. No promotion or public deployment
occurred. This task changed only this investigation note; foreign WIP was
preserved.

## Fresh main verdict, 2026-12-07

[Current-main verdict](cave-story-tier-a-current-main-verdict-20261207T1232.md):
fresh Git-only boot reaches First Cave through its ordinary door and responds
to movement, health 3. Garbled room-title text and a published input source-test
failure are reproduced. Replay/browser/audio/package/performance gates remain
open; CPU/FPS null. The earlier failed scope and historical capsules retain
their original status.

## CP932 and Japanese font correction, 2026-12-07

[Locale and outline-font correction](cave-story-cp932-locale-and-japanese-font-rendering-20261207T1308.md)
records the generic decoder/charset/font chain, licensed retained subset and
bounded current-game validation. Its exact source and remaining release gates
are separate from historical capsules above.

## Authenticated maintained First Cave continuation, 2026-12-07

[First Cave onward attempt](cave-story-first-cave-onward-and-polar-star-20261207T1420.md): exact 1348 FIRST3099 restores with full 512 MiB, both instances' 4,415 globals and all 19 complete host parts before STEP, then exact +40. One service-clock Left hold reaches a floor spike and death; diagnostic3161+40 shows the native Japanese death message. Normal QUIT, no new healthy FIRST/BEST, room or Polar Star; unchanged 1348 healthy save recommended.

## Default service-clock safe-opening readiness, 2026-12-08 (2120)

[Current service-window investigation](../perf/cave-story-service-gameplay-performance-window-20261208T2120.md)
pins published eb3/canonical065bad and registered Japanese ACP932/font/media.
A fresh Z-only boot earns safe Start Point stage13 HP3 without route progress;
ordinary budget partitioning supplies a new seed at the default service5000.
Exact saved endpoints, completed DD, pre-STEP full512/all actual META globals/
all19 host parts, independent +40 and producer/preparation outcomes are in the
linked note and run evidence. CPU/FPS remain null pending authorized full
faithful original/independent-record capture, replay and quiet V8/SM medians.
Historical 2012 failures remain literal; 2072's old clock/module is not loaded.

## Prepared Start Point numeric performance, 2026-12-08 (2212)

Quiet box measurement now supplies numeric metrics for the existing 2120 safe
Start Point window: **4.7411565577 CPU-derived fps**, **0.1029124215 guestFps**,
and **210.919 USER CPU ms per completed compositor frame**. This is actual
repeat 3 of five, sorted by USER CPU (207.332–243.426 ms/frame); SYS comes from
the same sample. One authentic 800×600 DirectDraw publication, sequence
323→324, spans 9,717 guest ms and 48,581 retired blocks (paused time 399 ms).
No batches were counted as frames. Physical monitor FPS and logical game-frame
count remain unknown. No jumping, Polar Star or deeper gameplay occurred.

Five observer-free native prepared-loop process.cpuUsage deltas exclude boot,
initial compilation, restore, full observers, endpoint hashing and capture hooks;
all process threads, ordinary WASM/host JS/compositor and concurrent tier-up
inside the window are included. Five separate authentic captures match the
canonical renderer endpoints and exact 2120 event chain. All ten ordinary CLI
stop911 scopes finish runtime0/supervisor0/leakedfalse. Prior 2120 full-memory,
all-globals/19-parts/+40 and acknowledged Quit943 proof remains historical.

Published main was verified remotely as c53aabb7. Its current host/CLI active
paths are equivalent for these arguments, but its WAT runtime differs. The
measured module remains historical eb3/canonical065bad/actual twin1952; snapshot
compatibility with the current WAT runtime is unproven. These are not current
WAT runtime numbers. Independent WARP/replay/crossings, SpiderMonkey performance
and native guest ExitProcess gates remain caveats. No optimization is claimed.

Evidence: scratch/runs/cave-story-prepared-window-performance-numbers-20261208T2212/;
numeric suite: scratch/perf-suite/cave_story/prepared-window-performance-numbers-20261208T2212.json.
Hardware/engine/module/source hashes, every sample and closure receipt are
retained. All 45 small evidence files were retrieved, SHA-256/length verified
and fsynced before archiving owned bx_2pks8gam (three-hour independent TTL).
Historical inputs and foreign WIP remain unchanged.

## Actual published-main runtime numbers, 2026-12-08 (2240)

[Current-published runtime measurement](../perf/cave-story-current-published-runtime-performance-numbers-20261208T2240.md) closes the current-WAT gap: exact published3894/canonicalb727b55c/twin68f14984, fresh ordinary safe Start Point seed, **11.0560764196 CPU-derived fps**, **0.1029124215 guestFps**, **90.448 USER CPU ms per completed publication** (actual middle repeat3/5). One authentic800×600 DirectDraw publication323→324 spans9717 service5000 guest ms/48581 blocks. Five CPU plus five separate authentic captures match all23 canonical chunks/event chains; all corrected native scopes exit0 without leaks. Prior failed/excluded observers remain literal. Physical/logical FPS, WARP/SM/native guest exit and broader release gates remain open; no unlike-window speedup or deeper gameplay claim.

## Default browser New Game and interrupted first movement, 2026-12-12 (4336)

**Fresh browser startup → New Game → initial Start Point PASS; first movement
UNVERIFIED.** The primary native supervisor received SIGTERM before the single
ArrowRight request. Its sender is unknown. Cancellation propagated normally;
the controller subsequently refused the request locally without contacting the
closed endpoint. No movement key reached the guest, no original was repeated,
and no causal emulator defect or runtime correction was established.

Evidence: `scratch/runs/cave-story-default-browser-first-movement-runtime-fix-20261212T4336/`.
This is Win98 emulator compatibility work with ordinary guest input only,
never host-user capture. One original invocation used a fresh temporary browser
profile and run-only VFS/registry. All **436** original/media/registered-manifest
pins from 2960's `identity.json` match before and after; all **435** registered
mounts were preserved. No recovery, substitute assets/DLL, new terms acceptance,
imported save, snapshot, guest patch or option override occurred. `Profile.dat`,
`Config.dat` and `mute` were absent in both neutral VFS observations.

Personally reviewed `browser-game/title.png` shows the original Japanese title
with New Game selected. Ten balanced, trusted Z pairs total selected New Game
and advanced only visibly reviewed opening dialogue. The last reaches Start
Point with health 3; no further Z, jump, door, weapon, item or NPC action was
sent. `dialogue9.png` records the room title; `neutral-a.png` and `neutral-b.png`
show the player standing on the initial central ledge. Four tile/door regions
and the player region have zero changed pixels between neutral views; the
save disk/heart region has 376 changing pixels from autonomous animation.
Both views have all physical keys up and an empty renderer input queue.
These observations establish the scene and neutral state, not displacement.

The actual browser preserved registered ACP932/font, 512 MiB, default enabled
guest Workers, Auto slice, sound, renderer and clock/CPU settings. Chrome used
the ordinary 937×773 viewport, DPR1, with a 640×480 DirectDraw backing and
597×537 visible presentation. Capture reads the visible canvas without
serializing the OffscreenCanvas backing or changing focus/geometry. The guest
path is CPU/Canvas2D DirectDraw composition. The UI selected WebGL, but the
original's browser-compositor GPU identity and software GPU fallback were not
collected before cancellation and remain unknown. No hardware-acceleration,
FPS, performance, physical audio or audio-quality claim is made.

Module SHA-256:
`d5d66076cabdb5f52b8cead57380bb5d208d20ed1f0483a912fffdece70846d6`.
The tested base was `f59b489dffb34fc2a2cce29def0b252074ca3bba` plus the
retained `source.patch` and new IT-player patch, including foreign audio and
volume-label work without editing it. All 1,021 served pins match preflight;
all 158 compiler and 579 tracked runtime inputs subsequently match published
`df6beb4267d00ac3d6aaea75d0b0131a80524896`. This is exact input identity,
not a claim that the initial base commit alone built this module.

Node 24.18.1 locked full build, five focused input/clock/Stop/load-PE checks,
authored capture and prearmed ArrowRight release/stale-endpoint controls pass.
Authored lease baseline RED / candidate GREEN / exact reversion RED and six
negative controls retain primary death, cancellation, deadline, disk and live
endpoint enforcement while excluding incidental ancestors. Three authored
collector controls pass. None of these authored results qualifies original
movement. An initial nonblocking slot-1 admission exited 1 before any controller
or browser; the actual sole original took slot 2. That failed admission remains
in its separate native receipt.

`browser-main-native/receipt.json` records actual primary
`1957397:92652608` receiving SIGTERM at **18:38:25.352 UTC**, before its
960-second deadline and without a disk trigger (sampled minimum 4,108,537,856
bytes). It propagated to controller 1957430 and browser 1957946. This was an
actual primary signal, not an incidental-ancestor disappearance or auxiliary
watcher failure. Native child signal is SIGTERM; outer tool exit is 143;
the controller's separate exit status is unknown. Browser close reports
SIGKILL and both pipe EOFs. Normal Stop, memory ACK, guest/render/nested-helper
retirement and collector flush are **UNKNOWN**: Stop and flush both encountered
a detached Frame. Six incomplete collector records contain no observed
exception, which does not establish an exception-free completed scope.

All six native receipts have `leaked:false`; all 95 recorded PIDs are no longer
live. The owned server/profile/temp and slot were released, with no auxiliary
watcher or global watchdog change. The known Sam4328 signal remains unresolved
and was not retried. Only this note changes; no invented production regression
or fix. CI status is recorded separately as unverified. No WARP, replay,
benchmark, deeper play, public deployment or Boat box: box ID/state/expiry/
create/delete/stop receipt are all null. `result.json` is written last.
