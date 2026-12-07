# Disciples II current-main movement verdict, 2026-12-07

**Fresh responding gameplay passed; release qualification remains blocked.**
Evidence: `scratch/runs/disciples2-tier-a-current-main-verdict-20261207T1268/`.
Guest inspection and ordinary input are Windows 98 emulator compatibility
engineering. This is Dark Prophecy, not the first Disciples demo.

Two fresh original startups used Git-only main
`e54c8c9ffd1f9f62d3a9204589db7262a3e29b04`, excluding foreign runtime WIP through
the existing in-memory Git compiler/runtime method. Both independent compiles
produced the same 2,645,132-byte module, SHA-256
`46144a11e52cb8ff66f4e37b8ef321ab62c723a285ef89cc06507b257cf25c22`.
`compile.json` binds 153 compiler inputs and 6,152 Git blobs; `base.txt`,
the preload, compiler and excluded foreign diff preserve recovery without a
source-tree copy. No production code was changed. Compilation is not a claim
that the shared WIP passed the full locked build.

The maintained ordinary route was Single Player / New Quest / The Search for
Timmoria / Undead Hordes / defaults / default Huun'reh / story confirmations /
Tab leader selection. The first run's personally reviewed chooser explicitly
names Timmoria. Its map at batch 2517 shows selected Huun'reh, Move 20/20.
At 13:58:13 UTC an incoming SIGTERM interrupted its controller and supervisor
before movement. Sender remains UNKNOWN; disk guard did not trigger. The game
exited 0 during cancellation, but task completion failed and the controller
required SIGKILL cleanup after its grace. This is not a normal gameplay pass
or an established emulator defect. That scope was closed permanently.

The separately authorized second fresh startup used the same maintained
balanced route, without a snapshot, imported save or guest state write.
`original2/leader-before.png` at 2517 shows Move 20/20. Ordinary hover at
416,360 at 2518, down/up at 2528/2548, then confirmation down/up at 2648/2668
produced displacement away from the capital and Move **16/20**, personally
reviewed in `original2/leader-after.png` at 2828. Normal harness Quit at 2829
was acknowledged; game and native controller exited 0 without signal or leak.
This establishes movement, not recruitment, a new battle result or quest
completion. Five selected PNGs were personally reviewed; no coordinate sweep
or newly qualified input family was introduced.

`commands.json`, `original2/commands.json`, `next-1.json`, `next-2.json` and
`original2/input.txt` preserve the exact launch and inputs. CLI settings were
800x600, cooperative threads, batch budget 100000, tick 10 ms, entropy 42,
calendar 946684800000, frozen stdin control, and at most five steps per ACK.
Original 1 had 32 balanced press/release edges, 47 input dequeues and 39
dispatch observations; original 2 had 36 edges, 54 dequeues and 44 dispatches.
These trace boundaries and the visible movement jointly establish response;
matching tuples alone are not consumption identities.

All 128 installed files match the retained
`scratch/perf-suite/disciples2_demo/clean-20261202/media.json` before and after;
all 127 registered manifest path/size mappings match that pinset. EXE SHA-256:
`adba242a0a3563651baffa6ec7d9a6c0978b7ae844a1cccedb2a1f4e8eb7b1f8`.
The maintained `fetch-fixture.js disciples2_demo --plan` still reports missing
complete provenance because it does not consume this separate surviving
pinset. The original Wise installer remains absent at
`test/binaries/win98-games-a-d/Discipless2_demo-D3D.exe`: expected 143,913,296
bytes, SHA-256
`e37753c2319380a933fb105b28639d5cacb2ed429731f5ae53706f047c8d03b0`.
Its documented collection is `https://archive.org/details/win-98-games-a-d.-7z`;
outer size 7,169,873,753, SHA-1 `c53417bcc617790d9671ec385c49ee6f018846c9`.
Direct member URL/internal path remain unknown. Recovery requires the authentic
installer or complete pinned original installation, preserving concurrent syncs;
installed hashes do not authenticate the absent installer. The old preflight's
Nov12 runtime-pins path and Oct9 installed-files record are also absent; neither
was fabricated or restored by running an old controller.

Finite admission used one weighted slot for this registered 512-MiB app, with
900-second queue limits and no preemption. **The second admission failed the
Heroes priority policy:** its dynamic board parser read current h31260 OWN but
missed the 13:56:52 `pairRELEASED` / `now ... queue` wording and admitted slot 1
at 13:59:08. Its priority claim is withdrawn and the exact used parser/board
snapshot retained. No further admission followed. Global weighted slot limits
remained enforced. Original 1 released slot 2 at 13:58:18; original 2 released
slot 1 at 14:00:26. Both original and outer stdout/stderr reached EOF, finished
gzip, passed CRC reading and were fsynced. All twelve tracked PIDs are absent
or non-running; native receipts report no leaks. Minimum measured free space
was 5,284,052,992 bytes. `offline-audit.json` records these checks.

Focused maintained checks passed:
`node test/test-disciples2-public-consumer-observer.cjs --unit` and
`node test/test-disciples2-bounded-cli.cjs`. Synthetic observer checks do not
qualify a new native Worker consumer. No emulator repair was justified.

Filed blocker **D2-CURRENT-MAIN-RELEASE-GATES-20261207T1268** is reproduced by
`release-blocker.json` and the distinct perf preparation at
`scratch/perf-suite/disciples2_demo/tier-a-current-main-verdict-20261207T1268/disciples2_demo/recipe.json`.
Production `loadRecipe` accepts it with `allowPreparations:true` and refuses
measurement by default. Missing gates are a compatible current-module snapshot
and exact twin; strict full memory, every mutable global of every instance and
all 19 host parts with A/C/R and exact roundtrip; complete WARP END/segments/
sidecars, full replay endpoints and failing negative control; independently
proved guest duration and presentation denominator; current browser/render/
audio, Windows parity and release promotion; and quiet V8/SpiderMonkey repeated
whole-process CPU with exact versions and closure receipts. CPU and FPS are
null. Historical earned saves, runtimes and canonical perf entries remain
context only and were preserved. No heavy capture, WARP, full-memory hashing,
timed benchmark, temporary box, Wine reference run, worker or public deployment
occurred. Box ID/state/expiry/create/delete/stop receipt are all null.

All historical rejected actions **and parts**, foreign WIP and old capsules
remain untouched, including the protected old Disciples cleanup/finalization
bundle. This worker stops after this single-game verdict.
