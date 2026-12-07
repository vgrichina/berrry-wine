# Diablo II demo: fresh main gameplay, release gates open

Run: `scratch/runs/diablo2-tier-a-current-main-verdict-20261207T1224/`.
Parent: `T-c2cdfca7-6fdf-4927-aa08-823742849143`.

One fresh original run on main pinned at
`4bb14f437561ecc56554c42b90fdf891fdcae4ce` accepted the name TEST, loaded
Rogue Encampment and responded to an ordinary ground click. The personally
inspected name, town, idle and movement images show the Barbarian, NPCs,
terrain, both orbs and camera displacement. The maintained full-route test
passed at batch 3474. Equal 44-batch intervals changed 6,950 pixels while
idle and 250,283 after the click. This proves town movement on the CLI
Direct3D software route; it does not qualify combat, audio or all renderers.

This is Windows 98 emulator compatibility engineering. No guest executable,
save, guest memory, input implementation or emulator source was patched.
No causal emulator defect was established, so no speculative fix was made.

## Runtime and source identity

The tested module is 2,643,021 bytes, SHA-256
`b25166f527db978d729ca74875a7fdd08af51c24c969f43192d7c48538824038`.
Node was `/opt/actions-runner/externals/node24/bin/node`, v24.22.1. The route
used cooperative guest threads, 50,000 blocks/batch, explicit batch clock,
200 ms/batch and entropy seed 42. The dynamically initialized
`d2direct3d.dll` proves renderer selection; merely loading `d2ddraw.dll`
would not. Final renderer census reports 156 frames, 14,826 draws, no
readbacks and no declines. These counts are diagnostics, not FPS.

Extensive foreign runtime WIP was present. A task-local preload fetched
committed source bytes with Git `cat-file` and served compiler/runtime
reads and CommonJS modules from memory, refusing unpublished source paths.
It inherited the inventory into Workers. It created no checkout, worktree,
source-tree snapshot or source archive. `compile.json` pins the available
6,151-file Git inventory and the 153 compiler inputs; the inventory is a
superset, not a claim that every file executed. Offline recovery re-read
every declared Git blob and matched its size and SHA-256. The unique module
was compiled with the committed canonical WATX closure and layout stamping.
Its layout hash is `fdcc71c454050a29`. The runtime selected that retained
module through `WINE_ASSEMBLY_WASM`; the changing shared build was unused.
There was no separate WebAssembly.compile byte observer in this scope.

`entry-status.txt` and `excluded-foreign-wip.patch` disclose the initial
shared tree. That patch was **excluded**, not applied to the tested runtime.
No foreign file, rejected action or rejected part was changed or retried.
The maintained test source was used unchanged; the preload added bounded
ACK handling, input/ACK journaling and lossless stdout/stderr custody.

All 25 registered installed files passed their immutable main fixture pins
before and after execution: 135,378,002 bytes. `immutable-media-pins.json`
records every exact path, size and hash. No media fetch/copy was needed.
The recorded recovery source remains Blizzard's shareware installer at
`https://archive.org/download/DiabloIiDemo/DiabloIIDemo.exe`, installer SHA-256
`89352716523e474514553e2092a1ae9349c5c7ff9e79c7861dd65fe19be88b61`.
The first installed-only preflight used the existing uncommitted verifier
extension; the separate immutable-fixture audit independently verified the
registered set. That verifier WIP did not enter the guest runtime.

## Input and process closure

The original log records all four WM_CHAR letters being consumed and
dispatched. The ground-click move and button down/up are consumed by
`0x10001`; down/up dispatch at batch 3434 precedes the changed view.
Explicit key and mouse presses have matching releases, including the
double-click's generated final release. No new input family or coordinate
qualification sweep was introduced. Existing name-readiness controls reject
animation/caret/pointer false positives, and the renderer-route controls
include six negatives; both passed against committed main sources.

Admission was finite 900 seconds, weight one for this ordinary 512 MiB app,
after Heroes1216's prior two-slot admission, with no preemption. Slot 3 was
held from 13:11:33 to 13:13:13 UTC and released after cleanup. The native
supervisor imposed an independent 1,100-second deadline, cleanup deadline
and disk guard; its observed minimum free space was 5,714,907,136 bytes.
Nine selected PNGs were retained, without a frame series or WARP capture.

Normal quit ACK `d2g-319` is in the original log. Original runtime, maintained
test and native supervisor exited zero. BOTH original streams and BOTH
outer streams reached EOF, completed gzip, passed decompression CRC and
were fsynced. All four native-tracked descendants plus the supervisor are
nonrunning in the final check. Native custody is sampled `pdeathsig`, not
a complete kernel fork journal. The enclosing tool shell separately returned
143 **after** the joined successful runtime receipts and slot-release record;
its sender/cause is unknown. That shell status is preserved rather than
substituted for the recorded child exits. No failed endpoint was reused.

## Filed release blocker

- [ ] **D2-CURRENT-MAIN-RELEASE-GATES-20261207T1224** — qualify current-main
  snapshot/replay, performance and remaining release gates.
  Parent: `T-c2cdfca7-6fdf-4927-aa08-823742849143`. Status: open.

`release-blocker.json` records the runtime/source/media identities, actual
observations and exact missing gates. The unique per-app receipt is
`scratch/perf-suite/diablo2_demo/tier-a-current-main-verdict-20261207T1224.json`;
its nested `diablo2_demo/recipe.json` is explicitly **game-preparation**.
The maintained loader accepts it with `allowPreparations:true`. Ordinary
measurement admission reproducibly refuses:

```sh
node -e 'require("./tools/perf-suite.js").loadRecipe("scratch/perf-suite/diablo2_demo/tier-a-current-main-verdict-20261207T1224/diablo2_demo")'
```

Observed: `diablo2_demo: preparation only; authentic snapshot/replay/CPU
evidence unavailable`. This is a missing-evidence gate, **not** an observed
current recorder failure or game failure. No current-main snapshot was
attempted: snapshot control was not armed in this ordinary maintained test.
Quiet save, A/C/R equivalence, input-bearing strict FULL WARP with complete
END and observed guest-time/presentation denominator, and repeated quiet
V8/SpiderMonkey CPU receipts remain untested. Browser/default-Worker input
and audio, renderer parity, broad correctness and distribution/package
release review also remain untested. The startup warning about absent
optional `shell32.dll` is retained; no ordinal failure occurred on this route.

The next task must use a fresh owned temporary capture box for heavy work,
arm snapshot control before the maintained ordinary route, release input,
and save at the first quiet batch in a bounded window after movement.
Then verify restore and qualify an input-bearing 8..12k observed guest-ms
window before quiet replay-only benchmarking. It must not repeat oversized
local recording/fullhash attempts. The Dec 2 allocation-shadow repair later
qualified the historical capsule; the earlier timeout notes are historical
and are not asserted as current blockers. That capsule and canonical recipe
were preserved and never executed as current-main evidence here.

CPU and FPS are null. No promotion, benchmark box, heavy capture, public
deployment, Wine reference run or additional worker was used. Box ID, state,
expiry, create/delete times and stop receipt are all null. This publication
changes only this note: no code fix, code commit or locked full-build claim
is made. The author performed the focused checks, original run and custody
audit in this task and stops after this verdict.
