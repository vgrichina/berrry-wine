# Captain Claw current-main gameplay input — 6396

The runnable suite is `scratch/perf-suite/captain_claw_demo/current-main-6396-20261215/suite/`; its sole entry is `captain_claw_demo/`. This directory tracks exact mirrors of that entry's recipe and recovery metadata. Binaries, snapshots, WARP segments and evidence remain ignored. Relative artifact paths in `recipe.json` resolve inside the runnable entry, not this documentation directory.

Fresh original-game boot earned S1500 on canonical main `25cfaec9f3eaae84e0cd3d4405f70aca94dd66b7`, including published FTOL fix `8961279c7`. The Node 24 required build passed with no foreign overlays. The maintained snapshot verifier proved continuation and round-trip restore. Ordinary held Right, Jump, Sword and Fire inputs produce scrolling La Roca gameplay, score 0→10,100 and health 100→90.

The accepted window is **1500:1548, 384 run calls, 10,329 guest milliseconds and 73 presentations**. Both native instances actually export branch-clock=1. Warm, native cold default and independent cold null each pass complete END, every crossing/return, FULL 512 MiB memory, GHASH, and all 5,150 mutable globals in both instances under Node, V8 and SpiderMonkey. Cold default/null also match all 21 native HOST parts, including every byte of five backing blobs (16,814,208 bytes); only the maintained full-census shared-heap physical-identity mapping is used.

Every new cold producer must use **`--branch-clock --snapshot-retranslate` before recording**. Replay the resulting cold WARP strictly without another flush. Flushing a warm WARP after SNAP reproduces the historical `get_eip` 0x63e2ec/0x63e305 failure. It is not accepted as a cold trace. Warm and cold raw states remain distinct and fully retained; this entry makes no cross-policy whole-state gate claim.

Use Node 24 or newer:

```text
node tools/perf-suite.js validate --suite=scratch/perf-suite/captain_claw_demo/current-main-6396-20261215/suite --required-apps=captain_claw_demo
```

`recovery.json` pins the exact original commands, module, S, native cold start, complete raw WARP chain, authenticated gzip archive and three unchanged installer-produced runtime files. It also names the canonical Git reader and observational harness. On a shared tree with foreign WIP, use the retained source reader with its pinned `source.json`; the artifact-reader variant exposes only this task's owned artifact directory to directory scans. Recover into a fresh owned run directory, never these immutable artifacts. The normal raw perf-suite consumer is used; no compressed measurement-plan evidence is invented.

The longer 60-batch capture passed replay but measured 12,902 guest milliseconds, outside the standard 8–12-second suite policy. It is retained separately as rejected diagnostic preparation and is not this recipe's input. Earlier incoming-SIGTERM capture and premature MARK observer assertion are retained excluded failures. Final MARK precedes one trailing service-clock memory byte; exact comparisons use complete END.

No CPU baseline, PMU result, optimization win, app gate or browser qualification is claimed. Shared-ops CPU receipts are diagnostic. Boat box ID/state/expiry/stop receipt are all null. See [the report](../../../claw-current-main-perf-suite-6396-20261215.md).
