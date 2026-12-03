# Dungeon Keeper panel callback observation — 2026-12-03

The unchanged original tutorial still fails `bottomOrange=262 > 3000` at
capture **288**, with turn **45** and the exact 244-byte objective plus NUL in
all three staging buffers. I personally viewed that capture: the bottom panel
is empty. The existing main-instance callback probe records **two matching
entries by cleanup batch 290**, both:

```text
(text pointer, item flags, font resource, selected font)
(0x6e51dd, 0x0d, 0xc223a4, 0xc223a4) × 2
```

The counts at 288 were zero, so these observed entries **postdate the final
capture**, within the maintained 288→290 release/cleanup advance. There is no
capture after those entries. This does not show that an observed callback
produced an empty panel, or establish a renderer defect. Glyph data, dimensions,
layout, clipping, raster writes and publication remain unresolved.

This is Windows 98 WebAssembly emulator compatibility engineering. Original
guest instruction and input inspection serves only to make this game render
and run. No guest memory writes, forced calls, input variants or shared
source/test/config/media/TODOS changes were made.

The predecessor is
[dungeon-keeper-objective-live-probes-20261202.md](dungeon-keeper-objective-live-probes-20261202.md);
the callback/guard mapping is
[dungeon-keeper-objective-panel-text-static-20261202.md](dungeon-keeper-objective-panel-text-static-20261202.md)
(commit `089cb31a8`). Evidence is under
`scratch/runs/20261203-dungeon-keeper-panel-callback-observation/`.

## Identity, exact observation and coverage

The actual installed original `KEEPER95.EXE` has SHA-256
`4d3cd6a7866520f360288b08440e0f20379b4b39216a9576c388e42fcdf72c84`.
Original PE base and actual loaded base both equal `0x400000`.
`va('exe+0x4b85d0')` resolves to `0x4b85d0`; its seven loaded bytes match
original **`5356578b7c2410`** before route advancement and at captures 280/288.
These are original PE guest addresses, not WASM region offsets. The sole entry
probe is exactly:

```text
0x4b85d0@[[esp+4]+0x33]|b[[esp+4]]|[0x5521f4]|[0x51b514]
```

| Report batch | Cumulative main hits / WASM count | Matching rows for original text pointer `0x6e51dd` |
|---|---:|---|
| 20 | 0 / 0 | none |
| 280 | 0 / 0 | none |
| 288 | 0 / 0 | none |
| 290 | 2 / 2 | `6e51dd,d,c223a4,c223a4` twice |

`valueProbe.e === exports` is true; main guest thread ID is 1. Actual
cooperative instances for guest thread IDs **2 and 3** were active at both
captures and cleanup. The actual worker backend was false, plain count-address
list empty, and inherited setter state contained no count/probe arming.
Pinned CLI/ThreadManager source confirms this existing ValueProbe arms only
main; cooperative imports do not route its tags into this probe. Those
instances, real Workers and child processes are outside coverage. Zero main
hits at a capture cannot establish global callback absence or a failed menu
gate. The positive entries at 290 establish main-instance execution only.

Reports are capped at 32 general and 32 matching histogram keys and 16 thread
rows; the actual final histogram has one key, with **zero suppression**.
Histograms are unordered; their row order is not event order. The interval
above follows differences between cumulative reports, not histogram ordering.
No precise callback batch, callback-time turn/text contents, caller or return,
or layout execution was observed.

Flags `0x0d` have bit 3 set, so neither matching entry supports the immediate
bit-3-clear skip. Both font fields are equal and nonzero **at entry**; this does
not validate font contents or prove the selected font remains unchanged until
layout. A zero selected font would only have been a downstream guard candidate
without that continuity proof. The actual nonzero values leave glyph, clipping
and publication unresolved. No later probe or extra run was attempted.

At 280, turn is 36 and only the objective slot contains the exact text. At
288, turn is 45 and objective `0x524268`, handoff `0x6e49dd` and display
`0x6e51dd` each match all 244 original Latin-1 bytes plus NUL at offset 244.
Reads are bounded to 245 bytes per buffer and four bytes for turn. The prior
condition/action observations are inherited, not reprobed here.

## Unchanged route, closure and provenance

`analyze.cjs` compares the entire maintained request sequence with the retained
predecessor, normalizing only capture directory names: all **164 requests and
164 replies**, including 25 capture records, match. Menu/hover/down/up remain
110/136/136/139; Right-down/dungeon 280, tutorial capture/Right-up 288, cleanup
290. No small-advance splitting or new input occurred. The original tutorial
assertion fails unchanged; later gameplay assertions are not evaluated. The
single retained PNG is byte-identical to the predecessor final capture:
`281836a9b3d30a67434e202fac175969bf09dd68e27111cdc35e6e8b8258429c`.

The control-session tooling owner RELEASE was observed before requesting a
fresh lease; the intervening heap-tool source lease was respected. An ordinary
full `bash tools/build.sh` passed under `wine-build.lock`, held through the
actual run/native closure, strict postflight and watcher join. Strict provenance
verifies 152 compiler inputs and the retained module/facts pair; all source
inventory pins and 168 original-media/installer/manifest pins match afterward.
Tested Git base: `b025d36951679fe1b7aa879421ef476ed5ddd1d9`.
Module: `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
Facts: `2c2708c214fec9eafe9dcc72bb39d31ab010aa690060f2dbc6b8553aa10fed25`.
Recovery uses that Git base plus `source.diff.gz`/`new-source.patch.gz`, retained
module/facts and the existing installer recovery recipe; no source/media copies.

Before launch: CLI cap 360 seconds/300 batches, maximum maintained step 20,
230 commands, supported `ackTimeoutMs:60000`, independent controller cutoff at
330 seconds reserving cleanup, native termination/cleanup deadlines 380/390
seconds, 6 GB free-disk guard and one ordinary weighted emulator slot.
One fresh run only. No command expired, failed, retried or was rejected.
All **174 actual control replies** succeeded, including quit ACK `dk-game-174`;
stdin end and its finish event were recorded. CLI exit/close are 0 with both
EOFs and no cleanup error. Controller/native/slot/outer status **1** preserves
the original assertion failure. Native supervision used process-group plus
`setpriv` parent-death protection, reported no termination, poll error or leaks,
and closed within its finite bounds. All recorded owned run/lock/watcher PIDs
were absent; watchers joined and owned locks closed. Both build/slot free probes
succeeded immediately after closure. Minimum runtime sampled free disk was
8,343,363,584 bytes; evidence stays below 60 MB with one final capture.

Only this concise note is committed and strictly pulled/pushed on main.
Evidence includes exact observations, original failure, closure, relevant binary
diffs, own-note patch, artifact SHA-256 readbacks and containment checks;
`result.json` is written last. Global evidence validation retains 97 unrelated
errors, 62 missing references and 288 invalid historical records; no matching
corpus candidate exists, so standalone `candidateId:null` is intentional.
No browser, downloads, snapshots/WARP/replay, profiling, timing/benchmark work,
boxes, workers or deployment. Box ID/state/expiry/create/delete/stop receipt
are all null. Ownership is released on the board, then this worker stops.
