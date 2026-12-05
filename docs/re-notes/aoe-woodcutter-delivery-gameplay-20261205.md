# AoE selected Woodcutter delivery, 2026-12-05

Evidence: `scratch/runs/aoe-woodcutter-delivery-gameplay-20261205T223043/`.
One original process normally restores quiet S6988 and demonstrates delivery
of the selected worker's **10 wood** to the **Hatti Town Center**. Global wood
changes **41 to 51** while that worker's carried-resource row disappears.
No emulator fix or concrete compatibility blocker was needed or established.
The inputs implement guest Windows mouse input inside the emulator.

## Observed route

- `ordinary/01-restored.png`, S6988: selected Hatti Woodcutter, 25/25 HP,
  weapon3 and a separate carried wood10 row. Stock is wood41, food256.
- Balanced left click at (320,180), S6988..6993:
  `02-target.png` positively identifies Hatti Town Center, 600/600 HP.
- The worker starts returning automatically. A click at its previous position
  (430,65), S6993..6998, selects Tree Forest instead. This is not a worker
  selection failure: the worker has moved southwest. A balanced click at
  (407,79), S6998..7003, reselects that moving Woodcutter;
  `04-worker-returning.png` shows wood10 and stock41.
- Balanced right click to the confirmed Town Center (320,180),
  S7003..7008. Consume move, step1, down, step2, up, step2. The trace records
  right down at7004 and right up at7006, both consumed.
- Restore observation budget200000, then three separate acknowledged
  step5 requests reach7013,7018,7023. `07-near-target.png` at7018 still
  shows the same selected worker carrying10, stock41, beside the Town Center.
  `08-at-target.png` at7023 shows stock51 and no carried-resource row;
  weapon3 remains. The worker remains selected at the Town Center's northeast
  side. This paired load loss and matching stock gain supports attribution
  to the selected Woodcutter, within the five-batch interval.

Food stays256 throughout this continuation. No new Hunter food delivery is
claimed. The exact deposit batch within7019..7023 was not sampled. The
automatic return began before the explicit order, so the order is a valid
ordinary route, not evidence that manual intervention was required.

## Exact configuration and lifecycle

Launch args are recovered from the predecessor's `ordinary/argv.json`, with
only the snapshot path changed to its `ordinary/progress.wasnap`. Its SHA-256
is `386c08d109907d998b2641430a2c0c861e78da4c97599c4ea81b312fd3978fd1`;
module SHA-256 remains
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
Normal load reports S6988,15726 pages,two instances,19 parts. No fingerprint
override. Full memory/global equality was not tested in this low-write run.

Initial fingerprint arguments remain batch200000, clock=batch, tick50.
The predecessor journal explicitly changed tick to200 atS6832; this run
reapplies ordinary `tick-ms:200` before advancing. Input brackets use ordinary
`set-batch-size:20000`; observation resumes200000 atS7008. All changes and
ACKs are retained in `ordinary/commands.jsonl`, not inferred from snapshots.

Actual Node24.18.1, maintained native supervisor,180s slot admission,600s
runtime limit, one global slot2. Immutable atomic request files, persistent
nonce checks, at most5 TOTAL guest batches outstanding, balanced consumed
left/right edges. Normal quit at7023, native0, both EOFs, no UNKNOWN or resend,
no tracked leaks, owned PIDs absent and slot2 reacquired/released in verification.
All137 input pins pass postflight. Source inputs were pinned and frozen in
memory; recovery is Git plus retained binary diff and untracked-file patch.

Estimated writes8MB; only five selected PNGs and compact logs retained. Native
disk guard1,515,000,000 bytes; minimum sampled free1,543,266,304, above owner
floor1.5GB. No WARP, full-memory dumps, new saves/snapshots, source/media copies,
workers, Wine references, boxes or CPU benchmarks. Existing checkpoints,
canonical captures and foreign recorder/GDI work remain untouched. This useful
ordinary gameplay does not qualify historical recordings as representative
captures. Box ID/state/expiry/stop receipt and CPU are null.
