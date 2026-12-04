# Commandos demo: snow interaction, 2026-12-04

Evidence: `scratch/runs/20261204-commandos-mission-interaction-2325/`.
This work exercises ordinary controls in the original demo through the
Windows 98 emulator. No guest patch, cheat, configuration change or imported
save was used. No production compatibility defect was demonstrated or fixed.

## Media and opening

All 32 retained payload/manifest hashes match the December 2 inventory. The
self-extractor remains absent; the complete installed payload needs no fetch.
The December 2 checkpoint and exact module are retained, but normal launch
refuses the old module's `b4dcd0a277a29ac5` region fingerprint against the current
`fdcc71c454050a29` mirror before guest execution. Independently, the saved VFS
part is version 1 and the current part is version 2. Neither admission was
overridden.

One bounded ordinary opening used the current retained base module
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`,
`--batch-size=20000 --tick-ms-per-batch=16 --no-threads --screen=640x480`.
`opening-input.txt` repeats the proven welcome/menu/briefing, held portrait
selection and held ground-click route. It saves at batch 39017. The opening
exits zero, and its complete composited canvas SHA-256
`16bd104b12c0c9be47625ea3e47d91b2d713342d55ed81bca0af5686713520fc`
is exactly the December 2 walking endpoint. Normal restore admits all 19
host parts and three instances.

## Contextual mission action

The selected Green Beret starts below the snowy clearing. A held left press
at 300,330 moves him onto the visible snow. The original
[manual](https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/6800/manuals/commandos_manual.pdf)
documents F as his shovel action on snow/sand and right-click as emergence.
These are game controls, not injected game state.

| Batch | Ordinary control / inspected consequence |
|---|---|
| 39017 / 39037 | Left down/up at 300,330 |
| 39417 | Green Beret stands on snow; changed position and footprint trail |
| 39417 / 39437 | F down/up |
| 39642 | Visible digging pose on snow |
| 40142 | Green Beret hidden below the snowy surface; full canvas inspected |
| 40143 | `hidden.wasnap` saved, all 19 parts, three instances |
| 40143 | Fresh normal restore: full canvas exactly matches the hidden view |
| 40143 / 40163 | Right down/up at 300,330 |
| 40368 | Green Beret standing again; full inventory panel returns |
| 40369 | `emerged.wasnap` saved |

This advances walking to a terrain-dependent stealth interaction. It does
not establish destruction of the radio objective or mission completion.

## Recovery and recording

`opening.wasnap` resumes the earlier walk, `hidden.wasnap` resumes the earned
snow hiding state, and `emerged.wasnap` preserves the later emergence. Use
the retained `current-base.wasm` and the same app, viewport, batch budget,
16 ms batch clock and cooperative flags above. `opening-qualified-args.json`,
`gameplay-args.json`, `restore-hidden-args.json`, each control request/response
and the complete logs describe exact recovery. Snapshot admission remains
mandatory. The selected character's original media and guest VFS are retained
by the snapshots; source media is unchanged.

The requested representative recording was batch 39017–39642: 625 batches,
10,000 guest milliseconds, using ordinary movement and F input (input SHA-256
`67daa686eebcb1d6ad640094cf08abfbcaf018fd82496d78af231fab6fd6eb30`).
Its actual Git was `9a170b582ab1deda78a8e4fc78051e976aed2c3a`, with the base
module above and snapshot twin
`bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea`.
At 2026-12-04T23:53:07.012Z, the native 6 GB guard sampled 5,989,502,976 free
bytes and stopped the recording. The last logged control was F down at 39417.
The scope closed without leaks, before END; no new strict replay or replay hash
exists. The incomplete prefix was never replayed or retried. It is retained
losslessly as `representative.warp.gz`; `closed-recording-retention.json`
records verified raw SHA, size and recovery. No complete 10-second interaction
capsule is claimed.

The new nested entry is preparation only:
`scratch/perf-suite/commandos_demo/mission-interaction-20261204/suite/commandos_demo/recipe.json`
(SHA-256 `d9d895e0d7fbc23253254795ea33df7713d6bd027ca24d4b943ed2f0e9c13508`).
Preparation loading passes; measurement loading refuses it. Its capture entry
retains earned checkpoints, exact modules, controls and source recovery.
The canonical `scratch/perf-suite/commandos_demo/recipe.json` and active native
collector capsule remain unchanged (recipe SHA-256
`b9cd67d538f1bc7373ee4eb3645b4b2cfee2baaea5c19aee6f9e736808cc3770`).
`historical-walking-locator.json` separately identifies that older strict
10,000-guest-ms walking capsule: batches 38392–39017, replay SHA-256
`4c700bb6737dd608d1cee7a40135adf0db9b44570284900ef6aa77ef23bebd30`,
full replay hash `[2552213981,2380479948]`. Its recipe pins were validated;
it was not replayed in this task and does not qualify the new snow action.

All 152 compiler inputs recover from the recorded Git object and binary
diff. Actual host sources passed unchanged to Node's compiler are pinned per
phase; phase-specific Git/diffs and untracked-file patches retain recovery
without source-tree copies.

## Excluded setup scopes

The old module was refused before guest execution. A first fresh opening
admission exhausted its 120-second slot allowance without starting a guest.
A longer admission obtained a slot, but the provenance preloader's
`git ls-files` exceeded Node's default stdout buffer (`ENOBUFS`) before the
CLI loaded. Its native scope exited 1 without leaks. The scratch helper's
buffer was corrected to 16 MB; only the subsequent detached, finite scope
ran the ordinary opening. These failures are retained and are not gameplay
or emulator defects. No failed guest runtime or stale endpoint was retried.

No benchmark box, worker, Wine, Python, public deployment or `/dev/shm` scratch
was used. Final CPU performance and browser FPS are unmeasured. Box ID,
state, expiry and stop receipt are null.
