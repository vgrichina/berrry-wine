# Pharaoh Nubt: constructed Well and gameplay capsule, 2026-12-02

One fresh original on the maintained build constructed a real Well serving
occupied housing. This implements the guest Windows APIs inside Wine Assembly;
the controls below are ordinary emulated game input, not real input capture.
No guest memory/resource edits, cheats or emulator patches were used.

Evidence: `scratch/runs/20261202-pharaoh-self-contained-well-perf/`.
The earlier well-construction helper never built or ran because its ignored
`media.json` dependency was absent. This task derives prerequisites directly
from current `lib/apps.js` and the original local media manifest. All 309 media
path checks and 2,154 source/runtime path checks passed before the sole finite
build-lock request; prerequisites were refreshed after admission. Missing
ignored evidence is archive loss, not an emulator regression.

## Personally inspected construction and service

The fresh 800×600 route was Play Demo → Predynastic Period → default name →
Nubt. Roads preceded housing. Northern road extensions connected a housing
site placed at `(208,165)`, near the fresh-water Well site `(239,135)`.

| Capture | Ordinary observation |
|---|---|
| `01-fresh-nubt.png` | January 3500 BC, population 0, treasury 13,500. |
| `03b-house-ground-query.png` | Query the northern house at **ground footprint `(208,180)`**: Small hut, 5 occupants, unable to evolve without even primitive water access. March; population 49; treasury **13,298**. The earlier roof-point query `(208,165)` did not open a panel. |
| `04-well-menu.png` | Health and Sanitation `(741,305)` offers **Well — 5 Db**. |
| `06-well-built-pointer-withdrawn.png` | Place at `(239,135)`, physically release, cancel construction and withdraw pointer. An actual Well sprite persists. Treasury is **13,293**, an exact **5-deben debit**; population 55. Green preview alone was not counted as construction. |
| `07-well-information.png` | Query ground footprint `(239,145)`: ordinary **Well** panel explains primitive well water and its desirability effect. April; no clean-water carrier or employment claim. |
| `08-same-house-after-water.png` | After closing the Well panel and 512 further batches, query the **same `(208,180)` house**: **Large hut, 7 occupants**; its next requirement is food from a local bazaar. Goods remain zero. Treasury 13,293; population 57. |
| `10-original-well-gameplay.png` | Ordinary city continues with the persistent Well and occupied housing, no information modal. |

The changed same-house panel establishes useful primitive water access and
housing development. Food delivery, shanties, mission completion, audio and
browser behavior were not qualified.

## Snapshot, recording and recovery

The compressed genuine snapshot saved at **8811**, without refusal, with four
instances and 19 host parts. Its restore/save round trip compared every
non-META chunk exactly; 16 chunks were compressed. Controls were physically up
and no modal or pointer capture was active before saving. The supported host
batch-clock cadence rebased continuously from 5 to 200 ms at batch 8760;
guest time did not jump. The input transcript retains that host command.

The validated capsule is at
`scratch/perf-suite/pharaoh_demo/working-well-current/pharaoh_demo/`.
Original SNAP/END boundaries are batches **8811–8861**, guest clocks
**53,800–63,800 ms**, and main-instance actual-present counters
**3321–3343**: **10,000 guest milliseconds and 22 presentation events**.
The other three instances contribute zero presentations. The 51 marks are
not frames; logical game frames are unknown. No CPU or FPS measurements
were taken.

The WARP chain passed strict SNAP/END/EOF, module, crossing-count and
full-memory hash verification. All mutable globals across four instances
match the original END journal; a deliberately incorrect expected word was
rejected. The genuine compressed S.wasnap restores exactly across all 22
non-META chunks. The restored screenshot is one batch after END and is
excluded from the denominators. Original and restored recording both
acknowledged explicit quit and closed 0 with both EOFs and no native leaks.

Standard suite validation loads one qualified recipe:
`node tools/perf-suite.js validate --suite=scratch/perf-suite/pharaoh_demo/working-well-current`.
`quiet-batch-queue.json` queues the immutable capsule for a later multi-game
quiet benchmark batch on both engines. No benchmark box was created.
`recovery.json`, the exact command/input transcript, original media inventory,
Git binary/new-file patches, helper patch and SHA-bound module/segment ledger
provide reconstruction without the earlier missing media.json.

The full locked build passed with **152** provenance inputs and base module
SHA-256 `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
The same lock was held through capture and validation. Source recovery
uses the recorded Git commit, binary diff and new-file patch, never a source
tree archive. Original media are pinned in place and are not copied.

Postflight found **one of 2,154** source/runtime pins changed:
`tools/watx-facts.js`, owned by another worker. All 309 media pins, all other
2,153 source/runtime pins and the built module stayed identical. Packaging
initially refused this drift, then retained its exact supplemental diff and
both SHA-256 identities in postflight/recovery metadata. The update adds build
metadata and stricter preflight; it leaves the legacy facts cache path used
here intact. The original build passed its then-current provenance verifier;
the newer strict verifier requires a rebuild and is not claimed to pass on
these legacy facts. Exact per-process helper require timestamps were not
journaled. Recover the original build using the original source patch; the
supplemental helper diff is relative to the recorded Git commit and records
the observed later helper state. This limitation does not change the retained
module, replay correctness or ordinary gameplay evidence.

## Bounds and closure

One `flock -w 2400` build request; one fresh original, CLI 900 s and native
960 s, default 512 MiB with any one of the three global weighted slots.
Admission had **8,928,534,528 bytes** free, exceeding the adopted 6 GB floor
plus 2.2 GB recording reserve. The queue's original waiting-only guard was
1.5 GB; build/game/continuation guards use the stricter 6 GB floor.

The original acknowledged explicit quit, ended stdin, and closed **0** with
both stdout/stderr EOF. Its native scope reports no leaks. The locked parent
scope and queue also closed 0, with stable-module confirmation and no leaks.
The outer terminal tool subsequently reported 143; its sender/cause is unknown
and does not replace those actual child/native closure receipts. Restoration and
recording have separate finite scopes and never contact the closed original.
Focused control-session, clock/input, snapshot codec/config/refusal and
segmented-WARP checks passed. No workers, downloads, Wine, benchmark boxes or
public deployment. All box ID/state/expiry/create/delete/stop-receipt values
are **null**.
