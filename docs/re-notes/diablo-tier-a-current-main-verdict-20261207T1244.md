# Diablo prerelease: fresh current-main gameplay verdict, 2026-12-07

**Gameplay passed; release remains blocked.** One fresh registered `diablo_demo`
boot accepted GAL and WM_CHAR Enter, reached Tristram, walked the documented
route into the cathedral and opened sarcophagus 107 through ordinary mouse
input. All seven retained PNGs were personally inspected. No combat, loot,
audio, browser or performance result is claimed. This is original Windows 98
game compatibility engineering; guest inspection was read-only.

Evidence: `scratch/runs/diablo-tier-a-current-main-verdict-20261207T1244/`.
The uniquely named per-app entry is
`scratch/perf-suite/diablo_demo/tier-a-current-main-verdict-20261207T1244.json`;
its nested `diablo_demo/recipe.json` is preparation only. Historical capsules,
saved games, rejected actions **and parts**, and foreign WIP were preserved.
There was one original, no restore, no fixture guest and no second original.

## Exact source and media

Pinned committed main: `fb70924117e769bf66f439c28590a9ed95f647f4`.
The existing Git-only in-memory loader pattern recovered 6,151 Git blobs,
compiled 153 inputs and served pinned runtime sources to the controller,
host and Node workers. It excluded shared uncommitted runtime changes without
changing the worktree. The retained module is 2,643,021 bytes, SHA-256
`b25166f527db978d729ca74875a7fdd08af51c24c969f43192d7c48538824038`.
`actual-source-loads.jsonl` and the audit cover 149 selected source
files. Recovery uses Git, the retained module and owned input patches; there
is no source-tree archive. `excluded-foreign-wip.patch` documents excluded
changes and must **not** be applied to reproduce this run.

All four registered paths under `test/binaries/candidates/diablo/` matched
before and after execution:

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| DIABDEMO.EXE | 835584 | a3fa860165b4fe1add7b89f46173328e33b251087e7b240268f62c13fab0c872 |
| STORM.DLL | 157696 | 19b6fd07a3ce20e0ff7aa8ef1f37f3f8e3589bae74f25412277fc6f30f3d0f7e |
| DIABLO.EXE | 58586610 | 656a2d4be482d57300f09eaa95db1c8e820590140181e98eae71299950c239a2 |
| DIABLO.TXT | 848 | f6a326015986968e0c49d8da996a503fc3be70c54ff3efa4253da98dde827487 |

This task also fetched the registered source
`https://archive.org/download/Diablo_1020/diablopr.zip` into RAM with a
90-second/80-MiB bound. Its 58,587,427 bytes matched SHA-1
`3116e614824b7bca73e24f41e09b61c7c012ac04` and SHA-256
`475b72261f3809ed1e9706a0ff0e5292a13888922e03569ec04de443d6624456`.
The stored archive matched the installed DIABLO.EXE. The maintained original
loader sector rule reproduced installed DIABDEMO/STORM exactly; UnZip and
7-Zip independently reproduced installed DIABLO.TXT from the authenticated
603-byte method-6 source member. Only that compact compressed input was
retained; no archive or expanded media copies were written. Thus the old
missing-provenance/media blocker does not apply. The first offline recovery
attempt found the historical `member-input.json` missing; its failed script
and log are retained as `source-recovery-v1.*`. Fresh source recovery resolved
that dependency without modifying the historical run.

## Current execution and consequences

Node v24.22.1, fixed 512 MiB, cooperative threads, 640×480 headless software
DirectDraw, `--async-mm-timer --batch-size=200000 --clock=batch
--tick-ms-per-batch=50 --repaint-every=20 --no-build --control-stdin --frozen
--quiet-api --quiet-blocks --no-close --trace-input-dispatch`.
`command.json` retains the exact executable, argv and module path. The
deterministic batch clock is the documented route setting; no clock clamp,
guest writes, forced calls or speculative input fix was used.

NEW GAME at 1500 and WARRIOR at 1730 used balanced 20-batch mouse holds.
Separate down/WM_CHAR/up inputs at 1960/1980/2000 produced GAL; **WM_CHAR 13
at 2030** submitted it. `name.png` and `town.png` show those actual outcomes.
At 3100 the player/camera were (75,68). The first documented ground click
(320,79) moved both to (72,65), also visibly confirmed in `moved.png`.

The ten remaining documented town clicks were (64,47), (288,31), (448,79),
(224,31), (192,15), (320,15), (224,31), (256,47), (448,47), (384,79).
Each settled for 100 batches. `doorway.png` at 4100 shows the identified
church entrance and wounded townsman. After the final entrance click and
300 further batches, `dungeon.png` at 4500 shows the cathedral interior;
player/camera are (73,50). All intermediate town coordinates match the
maintained historical route, now observed on this committed-main runtime.

Fresh read-only collision/occupancy checks found all eight documented floor
destinations clear. Eight cardinal clicks reached (72,50), (71,50), then
(71,51..56), with each settled coordinate recorded. `sarcophagus-approach.png`
at 5300 shows the still-closed highlighted SARCOPHAGUS. A fresh five-batch
hover at (288,192) selected object107, cursor (72,58), no selected monster.
One balanced click then approached (71,57) and opened the lid by **5405**.
`sarcophagus-open.png` visibly confirms opening; independent native fields
confirm selection3→0, animation delay1000→3 and frame1→5=length5. No enemy,
item drop or pickup was observed or credited.

All 22 mouse down/up pairs and all four WM_CHAR values (G,A,L,Enter) were
dequeued and entered DispatchMessage. There were 2,379 successful control
ACKs; each advance requested at most five batches. The final physical-edge
ledger was empty. Existing input families were reused; no new family or
coordinate sweep was introduced.

## Closure and open release gates

The original acknowledged ordinary QUIT and exited0. Its controller and native
supervisor exited0 without a signal or leak. Both inner and outer stdout/stderr
reached EOF; gzip CRC/finish/fsync checks passed. All recorded runtime PIDs
were absent. Weight-one slot2 was admitted after Heroes III's priority pair,
under a finite900-second queue, and released at 13:36:25Z. Native sampled
minimum free /home was 5,518,913,536 bytes. No heavy capture, WARP, full-memory
dump, benchmark, remote box, worker, Wine or Python was used. Box ID, state,
expiry, create/delete times and stop receipt are all null.

Filed blocker **DIABLO-CURRENT-MAIN-RELEASE-GATES-20261207T1244** is concrete
missing release evidence, not an emulator crash. `release-blocker.json`
retains actual commands, identities, expected preparation-only refusal and
future command templates with prerequisites explicitly marked:

- No current-main quiet save or strict full-memory/all-globals/all-instances/
  all19-host-parts restore proof, A/C/R equivalence, strict FULL WARP/END or
  observed presentation denominator. Old D9 saves were not loaded with B251.
- No quiet-box V8/SpiderMonkey repeated fixed-work CPU, browser default Worker
  and touch/keyboard qualification, audible audio, renderer parity or release
  packaging/distribution approval. CPU/FPS are null; no promotion.
- Pinned-main `test/test-cli-tick-ms-input.js --source-only` exits1 because its
  expected production DispatchMessage extraction marker is absent. This is a
  source-test harness failure, separate from the directly verified live input.
  Its test/runtime files have foreign WIP and were not edited.
- The current candidate-corpus manifest has no original prerelease candidate.
  This run uses appId `diablo_demo` without attaching it to shareware or Diablo
  II; the dashboard validator's missing candidateId limitation is explicit.

The exact-source/media/gameplay/input/lifecycle/preparation audit passed, including
the final native-supervised offline v2 check. An earlier native audit-v1 read
its own unfinished gzip output and exited1; its complete failure/EOF receipts
remain. The corrected checker excludes its active output; final post-close
CRC checks cover every gzip. This is separate from the successful original,
which was never rerun or contacted after closure.
No causal emulator or route defect required a maintained code change, so this
publication changes only this note and makes no locked-build claim. Ownership
is released after publication and final evidence; stop after this one game.
