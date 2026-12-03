# GTA2 original driving perf capture — 2026-12-03

**Withheld: the approximately ten-guest-second WARP contains zero original
presentation events.** One original vehicle route earned an exact-restoring
driving snapshot. Its bounded WARP passes strict FULL replay, but the personally
inspected recording start/end images are identical. The genuine maintained
recipe loader rejects `recipe.work.presentedFrames: invalid integer` for the
truthful zero count. No recipe was queued and no timing was performed.

Evidence: `scratch/runs/20261203-gta2-original-driving-perf-capture/`.
`queue.json` records WITHHELD. The candidate `gta2_demo/recipe.json` is
**unqualified**, retained to reproduce the maintained loader rejection. Strong
`projectCapture` was not run because genuine `loadRecipe` rejects the recipe
first; no count, schema, purity, flush or verification rule was weakened.

This is original guest DirectInput/rendering compatibility inside Wine
Assembly's Windows 98 emulator. It does not capture real-user input. No
production source or tracked test was changed, and no core optimization or
concrete maintained capture-tool defect was demonstrated.

## Snapshot and single route

The retained ordinary vehicle controller from
[the first vehicle interaction](gta2-first-vehicle-interaction-20261203.md)
supplied the same 104 control commands through batch 2707, omitting its
intermediate screenshots. Configuration: original `gta2_demo`, batch size
10000, `--branch-clock`, DirectDraw slot 7, cooperative guest threads,
640×480, qualified absolute Node 24.18.1/libuv 1.52.1. The actual current CLI
selects the **service clock**, at its unchanged default 5000 CPU blocks per
second; the retained legacy `--branch-clock` flag does not make batches ms.
`command.json`, `retained-route.json` and `lifecycle.json` retain the route.

The bounded maintained save request was `2707+50`; it saved exactly at 2707
without a refusal. `gta2_demo/gameplay.wasnap` is 15,356,180 bytes, SHA-256
`3dc16f1e94fc6668d215e3959e7e16e54566ea65f7737d0aff9f39091b3628a2`.
It contains 15,893 nonzero memory pages, two instances and 19 host parts.
The original start image shows the east-facing brown WELLARD beneath the
gantry, $50 and five hearts, matching the retained forward-driving endpoint.
This task does not repeat walking/entry acceptance as its result.

A separate fresh ordinary restore checked the maintained module/config/schema
and part digests, then saved immediately without running another guest batch.
Every non-META chunk was byte-identical: memory, all mutable globals and host
parts, 23 chunks total. `exact-restore.json` records this exact round trip;
the redundant task-owned round-trip snapshot was removed after comparison.
This is exact restore evidence, not a multi-batch continuation comparison.

## Actual recording endpoints and blocker

Read-only host clock observations at 2586 and 2707 returned 22,381,244 and
23,478,933 guest ms: 1,097,689 ms over 121 batches. That observation sized
one bounded capture batch; it was not treated as its final denominator.
The actual WARP/CLI loop-top observations establish:

| Observation | Start | END | Difference |
|---|---:|---:|---:|
| Batch MARK | 2707 | 2708 | 1 batch |
| Original guest ms | 23,478,933 | 23,487,845 | **8,912 ms** |
| Main original presentations | 487 | 487 | **0** |
| Cooperative T1 presentations | 0 | 0 | **0** |

There are two batch MARKs and eight `run` calls. Neither is a frame count.
The complete typed audit reaches balanced crossings, HASH/END and exact EOF.
Every original presentation counter is corroborated by raw mutable globals
at both boundaries, snapshot GLOB at start, and the actual WARP getter
returns and original CLI boundary rows for both live instances.

Ordinary Up+Right was delivered at 2707. Both keys were released at 2708 and
the releases executed in one additional ordinary batch, outside END, before
quit at 2709. The extra batch is not attributed to the recorded window.
`recording-start-b2707.png` and `recording-end-b2708.png` were personally
inspected and are byte-identical. They establish no world-relative driving
inside this window. The actual short clock window completed no presentation;
extending it or changing its starting batch was not attempted. The precise
unresolved prerequisite is a roughly ten-guest-second original driving
window that also contains original presenting work under this configuration.

## Strict replay, identities and recovery

The 67,859,180-byte WARP has SHA-256
`bbfd2b1f9089f80bed2d2f278342111876e7cf4cd014774da19a0771337da922`.
One maintained `Replay.run` correctness replay passes FULL
`4003326678:994986467`, every crossing, and all mutable globals of both
instances at both endpoints. Starting FULL memory and final FULL memory
match the actual original endpoint observations. All 131,072 final page
hashes and the 15,893 sparse END records reconstruct the recorded FULL hash.
Settings and loose lists are empty, `flush:false`, `hash:'full'`, and
`now:()=>0`; no CPU counters were collected. Capture used ordinary heavy
full export scans, all impure imports and unchanged purity probes, with no
custom moving-address ranges. `proof-result.json`, the typed producer
receipts, `.pages` and the single sparse `.final` preserve this evidence.

Current canonical module SHA-256:
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
The actual snapshot twin derived from it is
`81160253c01e0b30e7de87aa4c97f7e955f385ec3e4b027e24ad14068fae3217`.
The candidate module artifact references an existing identical twin inode,
independently checked against current `prepareModuleBytes`; no historical
module ran and no module/media byte copy was made. Never write through the
alias. `gta2_demo/references.json` records its source and inode.

`build-identity.json` records the tested Git commit and module; Git plus
`source.diff.gz`, `new-source.patch.gz` and the owned note patch recover source.
The 394 source pins, canonical module, 71 original registered media and 27
actual CLI-mounted standard inputs all matched afterward. Source observations
are before/after pins, not an exclusive lease or complete actual-read journal.
The original EXE is
`97ad743b6ec9ea1be95282053c3127084acd764a7f37a3e57e2268af52d02ae3`.
Authentic 73-file installer provenance remains UNKNOWN, distinct from the
available 71-file gameplay closure; no installer/download/source hunt ran.

## Validation and closure

The full ordinary flock build passed and released its lock before the route.
Maintained control-session, CLI source-input, all five GTA2 DllMain clock
checks, and five recorder suites passed; runtime tests held a free weighted
slot. Exact restore, recording and correctness replay also held slots under
finite native supervision. The app uses one weighted slot, with no bigMemory
flag. Maxstep was 2000, ACK 180 s, action 1700 s for the route/1500 s for
continuations, quit/close 90 s, CLI 1800 s, and finite native deadlines and
cleanup allowances. There was no stale endpoint reuse or second vehicle route.

All 110 route, two restore and ten capture ACKs match their raw streams.
The 50 route and four continuation key edges are balanced and executed.
Each controlled CLI has actual quit ACK, stdin finish, both EOFs and child
close 0. All five native scopes exit 0 without leaks; all 45 tracked PIDs are
absent. Used slot 1/2 locks were available at the final probe.

The pre-record forecast was 232,468,363 bytes, below 300 MB, with free disk
minus the full reservation above 6 GB. Retained evidence is about 162 MB;
native sampled minimum free was 6,287,810,560 bytes. A task-owned producer
generation comment caused a syntax error before analysis executed; it was
corrected offline without another game or replay. No maintained tool fix was
needed. Incidental CLI/native timing fields are diagnostics, not benchmarks.
Publication commits only this note with immediate strict-SSH pull/push;
`result.json` is written last. No guest writes, forced calls, patched saves,
synthetic progress, browser, deployment, workers, rejected-action retry or
benchmark box. Box ID/state/expiry/create/delete/stop receipt are all null.
