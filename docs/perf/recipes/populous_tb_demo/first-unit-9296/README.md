# Populous 9296 — UNREADY preparation

The [dated task note](../../../../re-notes/populous-first-unit-9296-20261219.md)
records one original reaching ROLLING DEMO, followed by disk-guard SIGTERM.
No New Game, tutorial YES, own unit/action or normal game Quit was achieved.
This scope and endpoint are permanently closed; 6136/9224 remain closed too.

Validate with:

```sh
node tools/perf-suite.js validate --suite=docs/perf/recipes/populous_tb_demo/first-unit-9296/suite
```

Expected: one preparation and zero runnable recipes. No snapshot, WARP,
complete memory/global/host-state restore proof, replay equivalence or CPU/FPS
measurement exists. The exact Git pin and production module SHA/length are in
the note and run plan; an in-memory canonical compile matched the whole existing
build module. No module/media copies were made. Git supplies source recovery;
recompile that exact pin with the maintained production layout stamp and verify
the recorded hash before any separately authorized future execution.

A future separately authorized route must first have sufficient sustained disk
headroom above 1.5 GB, at least 2.5 GB available RAM, actual weighted emulator
locks and exclusive serialization with build/game publication. Keep the
registered renderer, audio, guest clock, quality and app registry. Smaller
frontend observation advances are still needed: this attempt's startup
100–2,000/default-budget steps missed the brief menu. Review the current full
frame before ordinary balanced UI input; obtain tutorial YES, first own-unit
control, one causal action and original Quit as distinct evidence.

Only after a healthy gameplay checkpoint and an admitted whole storage budget,
save at bounded quiet B+200 with the maintained snapshot path, verify exact
complete memory/globals/host state using tools/snapshot-verify.js, and retain an
ordinary active 8–12-second WARP with actual boundary guest-time/presentation
counters and full replay equivalence. Without those artifacts remain UNREADY.
This task authorized no boxes or additional originals for performance; no
headless wall-time result supplies FPS or CPU performance.
