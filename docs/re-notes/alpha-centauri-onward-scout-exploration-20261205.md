# Alpha Centauri demo: onward Scout exploration, 2026-12-05

Evidence: `scratch/runs/alpha-centauri-onward-scout-exploration-20261205T223742/`
(ignored). Windows 98 emulator compatibility engineering: guest input serves
the original game's emulated Windows APIs.

## Personally viewed useful consequence

The one original scope restored the retained quiet **S3331** normally. Its
initial capture `game/01-restored.png` shows Scout Patrol at **(46,22)**,
`Moves: 1`, `No Orders`. Ordinary balanced Arrow Right down/up was consumed
at batches **3331/3336**, with extended scan 0x4d and correct release bits.
By **3441**, `game/02-arrow-right.png` shows the Scout at **(48,22)** and
additional textured terrain and coastline east of the previous revealed area.
After pointer withdrawal to (2,2) and 20 further batches,
`game/03-scout-settled.png` at **3461** retains that position and terrain.
All three captures were personally viewed. This meets the additional-revealed-
terrain goal. No later turn completion is claimed; differing mission-year UI
panels are insufficient to establish exact turn state.

## Exact normal restore

Recovered the prior run's `game1/command.json`, `media.json`, preserved
`current.wasm` and `game1/scout-diagnostic.wasnap` directly, without copies.
Module SHA-256:
`613b8a3ed691958abcb7aecf253161b2f16402fbc3fc36e5993c380208f10cb6`.
Saved execution fingerprint and recovered argv agree exactly:

```
--app=alpha_centauri_demo --batch-size=100000 --clock=batch
--dx-present-min-ms=160 --entropy-seed=797 --no-threads
--repaint-every=1 --screen=1024x768 --tick-ms-per-batch=16
```

All original flags were retained, adding only normal `--snapshot-load` naming
the existing file. No probe flags, fingerprint override, retry or new boot.
Production restore reported batch 3331, three instances, 19 parts. The previous
probe-addition refusal is preserved; this is a distinct authorized normal
restore, without weakening admission. All **512** media pins and the module
and snapshot hashes passed before and after. Host settings are the recovered
argv, not a byte-identical historical host-source claim: the prior run did not
hash every host module at load, and shared host drift remains unqualified.
Preflight Git and relevant binary diffs/new-file patches are retained locally.

## Input validation and closure limitation

Maintained Node **24.18.1**, persistent immutable nonce, atomic sequenced
requests and maximum **five total guest batches/request**. The six-batch
negative was refused before transport. Before the original, the small fixture
consumed balanced arrow and mouse edges and completed ordinary quit with exit
0, both EOF and native supervision exit 0. Request/trace audit passed.

After both useful original captures, an optional diagnostics eval incorrectly
used `require.cache`; `require` is unavailable in this evaluator. Request 32
failed at 3461. The controller terminated its child and exited 1; the runtime
closed with code 0/both EOF, native receipt `leaked:false`. **Ordinary quit was
not sent in the original scope.** No resend, stale quit, further endpoint
contact or second original followed. This is a caller diagnostics error after
observed progress, not an emulator defect or clean ordinary original closure.

Native supervision, 180-second admission/600-second runtime bounds, fixed
512-MiB admission and the global weighted flock slots were used. All tracked
owned PIDs and slot holders were absent after closure; board watcher stopped.
Disk guard minima remained above 1.5 GB decimal. No compatibility defect was
established, so no emulator code or MapVirtualKey change was made. Keypad gate
remains unresolved as in the preceding investigation. No WARP, new snapshot,
media/module copy, canonical/performance claim, Wine, workers or boxes.
Box ID/state/expiry/create/delete/stop receipt: null.
