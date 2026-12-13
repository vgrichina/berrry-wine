# Warcraft III deferred Saving diagnosis, 13 December 2026 (5072)

**The one original completed Save before the diagnostic gate. The repeated
stall's cause remains UNKNOWN; no emulator repair or regression is claimed.**
`river5072` was exported unchanged while live, host-hash/reread verified, then
the game stopped normally. The new export has not been restore-tested.

Evidence: `scratch/runs/warcraft3-deferred-saving-stall-cause-fix-20261213T5072/`.
Read `result.json` last; `runtime-analysis.json`, `retained-comparison.json`,
`checkpoint-river5072/sequence.json`, `export.json`, `inbox-audit.json`,
`served-validation.json` and `all-process-closure.json` retain the boundaries.

## Retained evidence and deferred gate

5052's actual completion predicate required observed Saving, its subsequent
disappearance and three stable, valid selected-file metadata samples before
live export. Its319samples remained visibly Saving through the guard, ending
at2,067,238bytes. 5004 similarly retained451.921seconds of stable-size visible
Saving at1,880,005bytes. Neither has execution/wait evidence identifying why.
Stable size does not establish completion. 5024's observer was armed before
both successful Saves; that difference establishes neither observer causality
nor queue overflow, lost completion or a race. The exact5024 camp three-file
export is now ordinary-restore-proved by5036 and5052.

5072 reused the published `fcb8a7869` atomic sender/receiver, exact-once Stop
and Save/export ordering. Its run-only diagnostic remained off unless Saving
and nonzero selected metadata stayed unchanged for45seconds. The planned
boundary retained the immediately preceding frame, visible predicate/metadata
and existing passive slice state before any Worker request. At most12samples,
at least5seconds apart, would read existing owning Worker register, EIP,
yield/wait and block counters plus16stack DWORDs per owner and selected open
save-handle metadata. No diagnostic clock getter, execution observer or VFS-call
wrapper ran on the normal route. Such asynchronous samples could perturb scheduling
and would not be an atomic register/stack cut.

The actual helper's finite simulation passed the gate,12sample cap, no
`get_tick_count` request and verified-export-before-Stop ordering. This is
diagnostic-helper coverage, not an emulator defect regression. No production
observer or emulator code changed. **The live gate was never reached: zero
execution/wait samples and no first-diagnostic boundary artifact exist.**

## One ordinary restore, river route and new Save

Launch Git `795ba325b3e63f21118ebe1dcff9ff753034dd93`; canonical module
`39aa53cfa98bb87b44ef33a9eed4a4f892f8cb8d764863a2582495539606a66b`.
All160source inputs/compiler fingerprints,393served code responses and12media
pins match. The retained published5056 canonical module avoids unrelated WAT
work in the shared tree. Node24 LoadPE caller gates pass before and after the
run; no production edit or full build was needed for this diagnostic/docs task.

The unchanged5024 camp inputs passed host and in-page hashes, then ordinary
Load Game restored Thrall Level2/550HP330mana and group1 selected all four.
The proven south-road route reached the waterfall. Earlier fixed page orders
stopped at its west edge; actual image review showed the mismatch before Save.
One ordinary revealed-terrain order crossed to the murlocs. Automatic combat
resolved them, all four survived (Thrall briefly511HP), and a right-click on
the actually visible chest picked up Potion of Mana. Inventory tooltip and
narrator verify pickup; no spell or potion was used. Thrall returned to550HP
and330mana. The earlier coordinate-only pickup attempt did not collect an item.

New-name Save command070 was accepted exactly once at12:30:47.968UTC, with
about482.5seconds of primary lead. It showed Saving from the first sample at
12:31:04.914 through12:31:24.062. The first not-Saving sample is12:31:26.008;
three stable not-Saving samples completed at12:31:29.383. The file reached
its final size only in the last Saving sample, so the45second gate never approached
admission. This is a **nonreproduction**, not a captured live stall or a fix.

Live export completed12:31:30.112; host reread verification12:31:30.145 preceded
normal Stop. The exported unchanged selected files are:

| File | Bytes | SHA-256 |
|---|---:|---|
| `campaigns.w3p` | 309 | `690c56f28d1e841a457402825a03790bf6671d4a1a5a8a62a65fb4848a0e5550` |
| `campaigns.w3v` | 102 | `fe6ce189a800fa713434ce0da2f893793046550a410683ba59cb976e14f81ddf` |
| `river5072.w3z` | 2,062,343 | `0d5bec8a0fb413736d70ea943139172e68ed754227d9ac2dc536a39f44823584` |

All70commands were accepted once and replied; no sender timeout, replay or
malformed JSON occurred. There was one original, no extra save-only probe,
later mission loop or postfix original. No execution/wait cause can be inferred
from this completed Save, and5004/5052 remain unresolved.

The fixed primary12:18:50.477–12:38:50.477UTC plus40seconds cleanup remained.
Normal Stop closed at12:31:31.302, releasing runtime/render/memory/audio with
no forced retirement or pin; native exit0/null signal/leaked=false. Recorded
process absence, profile removal, server closure, finite watcher release and
minimum free disk are verified in the closure receipt. Process discovery is
sampled; audio quality and CI remain unverified.

Normal defaults/privateVFS/Worker512MiB/expandedcache/SwiftShader/audio/clock/
CPU/backend/`defaultViewport:null` remained. No private unit/map arrays, hidden
map, save decoding/editing, guest writes, config/asset patch, host snapshot,
WARP, performance run, Boat box or stale endpoint was used. Box ID/state/expiry/
create/delete/stop receipt are all null. All frozen actions, including4840,
entire4896 and exact5008/5056 temporary removals, remain untouched.
