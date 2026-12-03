# BG2 DirectInput export coverage: strict FULL pass, 2026-12-03

**One corrected same-route capture passes strict FULL replay.** Adding only
the compiler-facts-derived `$DI_MOUSE_INPUT_STATE` seed to the custom export
coverage eliminates the predecessor's mouse-state divergence. No core
recorder/replayer defect or source correction was required. A genuine
maintained perf-suite recipe is validated for later quiet-box timing; no
performance measurement or queue was created.

Evidence: `scratch/runs/20261203-bg2-directinput-export-coverage-capture/`.
Predecessors: [page localization](bg2-replay-divergent-page-localization-20261203.md),
[gameplay capsule](bg2-current-party-gameplay-capsule-20261203.md), and
[presentation-window review](perf-suite-presentation-window-code-review-20261203.md).
This is guest DirectInput compatibility in the Windows 98 emulator, not
real-user input capture or security work.

## Corrected capture

The exact earned S14772 snapshot remains SHA256
`98642b565cecacef8907419f243ad55cf52e762bf560785d271030df147c8907`.
Current maintained module/configuration/schema/part-digest checks passed on
the actual restore: six instances, 19 host parts. Canonical module SHA256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`
and snapshot twin
`81160253c01e0b30e7de87aa4c97f7e955f385ec3e4b027e24ad14068fae3217`
match the earned state. No historical override or alternate module ran.
Absolute qualified Node24.18.1/libuv1.52.1, original645 files, the644-entry
support manifest and actual CLI-mounted27 standard inputs passed preflight.
All823 audited runtime inputs and originals matched postflight.

`controller.cjs` selects exactly one region named `$DI_MOUSE_INPUT_STATE`
from admitted compiler facts after maintained build-provenance verification,
and appends `[region.base, region.base + region.size)` to the existing seed
ranges. Its288-byte size is checked; its moving address is never hardcoded.
`export-coverage.json` retains the measured build-specific seed. The maintained
chunk expansion adds exactly one64KiB export chunk. `coverage-validation.json`
compares the new and predecessor reports: original seed coverage, full
impure-import scan, purity list, heavy policy, allocation-map contract and
zero mapped allocations are retained. Nothing normalizes mouse state, changes
purity/import/scan semantics, flushes differences or relaxes HASH.

All45 actual CLI sends match the predecessor after normalizing the rolling
PNG path. The five original waypoints are (429,413), (516,333), (354,405),
(229,321), (405,421), with original10-batch mouse phases and170-batch
remainder (first split50+120). Window14772..15772, batch100000,10ms batch
clock and800×600 remain unchanged. The maintained page-hash observation is
retained for bounded localization if replay fails. One ordinary batch and
rolling PNG follow END before quit, exactly as before.

New WARP:139351700 bytes, SHA256
`244ca5fe7a8615df2a6463e53388ca38a203b215f51e6ddff14f41011a0bb9d6`;
200 bytes larger than its predecessor. There is one WARP and one sparse
`.final`, with no duplicate capture archive. All131072 original page hashes
and30836 sparse END records reconstruct the recorded FULL hash before replay.

## Strict result and presentation evidence

The single maintained replay uses `now:()=>0`, `hash:'full'`, empty settings
and loose lists, and `flush:false`. It passes every crossing and HASH/END:
recorded and replayed FULL are both `90eabc53:480b64be`. All mutable globals
of all six instances match at both endpoints. Starting FULL memory and final
memory after the recorder's final synchronization match the original boundary
observations. The old seven-byte mismatch is eliminated without changing
original END state. No new divergent pages or paired-byte samples were needed.
The predecessor's failed strict result remains preserved in its own run.

The new capture independently preserves the original boundary evidence:
guest164255→175728ms, **11473 guest milliseconds**; main presentation counter
4271→4614, **343 presentation events**; the other five instances contribute
zero each. Raw unsigned counters for every recorded instance are corroborated
by snapshot GLOB, both original CLI boundary rows and the exact two WARP getter
returns per instance. The complete typed WARP audit establishes SNAP, balanced
crossings, contiguous batch MARKs, HASH/END and exact EOF. Its1001 MARKs and7137
run calls are not frames. No logical-game-frame or browser-FPS claim is made.

The final PNG at15773 was personally reviewed: normal dungeon HUD, both
selected portraits and both party actors' green rings on the lower walkway.
It matches the predecessor final image. The prior source-backed movement
evidence remains applicable to the identical ordinary route; no combat/audio
or browser qualification is added.

## Maintained recipe and recovery

`baldurs_gate2_demo/recipe.json` is a real schema-v1 `game-measurement` recipe.
Both maintained `loadRecipe` and `projectCapture` pass, including the stronger
explicit `warp-loop-boundaries` producer path reviewed above. It binds the
exact new WARP, current compatible snapshot twin, earned snapshot, actual input
provenance, source commit plus binary/new-source patch, strict correctness,
complete typed audit, original streams and all-instance presentation ledger.
`recipe-validation.json` records its hash and projected work. The original
canonical module is identified separately from the prepared snapshot twin.

Existing snapshot/module files are referenced by hard links to the same
device/inode, verified by hash, with no byte copy or alternate module archive.
`baldurs_gate2_demo/references.json` records these references and forbids writing
through the aliases. The workspace budget counts both names even though their
storage is shared. No game media is copied. `RECOVERY.md`, current compiler
facts, original input pins and exact source patches retain recovery provenance.
This recipe is ready for a later authorized quiet-box batch; timing, engine
CPU receipts, browser performance and any optimization claim remain absent.

## Validation and closure

The ordinary full `flock /tmp/wine-build.lock bash tools/build.sh` passed,
and its lock was released before gameplay. Five focused recorder suites pass:
export-ranges, absorb-copy, late-file-writes, retained-input and writers.
Tests, the one finite route and the one finite correctness replay each hold
an available weighted slot under finite native supervision. BG2 uses512MiB,
one slot; no slot is held while waiting on another owned scope.

Initial forecast355524288 bytes is below400MB; pre-record free6926487552
bytes minus the full400MB reservation exceeds6GB. Post-capture reference
assembly forecast354900684 bytes also stays below400MB. The native scopes
enforce disk guards above the6GB floor. Action/ACK/quit/CLI/native/outer bounds
are1200/90/1260/1320/1340/1360 seconds; maxstep2000, actual maximum170.
Replay has a finite640s native deadline/660s cleanup and timing disabled.
All45 ACKs, five balanced mouse pairs, quitACK, stdinfinish, childclose0 and
bothEOF are observed. Test/game/replay native receipts close0 with no leaks;
all31 tracked PIDs are absent. Both game and proof used slot2 and their joined
flock children released it. The sampled free minimum is6706704384 bytes;
the retained workspace is about349MB including existing-inode references.
`closure.json` retains the process identities. No failed game/replay endpoint
is reused.

A compiler-region selector's dollar prefix was corrected before launch; one
read-only workspace-size expression had a syntax typo and was corrected.
Neither consumed another game/replay scope. No production source or tracked
test was changed. Publication commits only this note with immediate strict-SSH
pull/push; evidence/result.json is written last. No workers, guest writes,
forced calls, patched saves, synthetic progress, browser, downloads, Wine,
Boat or public deployment. Box ID/state/expiry/create/delete/stop receipt are
all null. Ownership, processes and slots are released at task end.
