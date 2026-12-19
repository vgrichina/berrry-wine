# WinQuake startup 9192: UNREADY preparation

The original registered `winquake_shareware` executable, companions and common
shareware PAK are retained unchanged. [The investigation](../../../../re-notes/winquake-startup-9192-20261219.md)
records source/media identity, the unresolved default READ32 heap-guard failure,
and the one explicit `-dibonly` GDI scope: START world, movement, shells 25→23,
normal guest Quit/native exit 0. Visible colored pixel artifacts remain.
This is neither default-path repair nor a correct-rendering promotion.

`suite/winquake_shareware/recipe.json` deliberately validates as **one
preparation and zero runnable measurements**. No seed, snapshot verification,
WARP, CPU or FPS is claimed. The exact base/facts stay in the completed 9176
run; all 163 compiler inputs were checked against this task's canonical Git
201e30fca7137e10ecb7ed041b6824e21c276a7a. Foreign WIP was excluded using the
retained source-view loader, without editing it.

Reproduce the recorded validation against that captured source (Node 24):

```sh
FPC1031_BASE=201e30fca7137e10ecb7ed041b6824e21c276a7a \
NODE_OPTIONS=--require=./scratch/runs/winquake-startup-9192-20261219/source-view.cjs \
node tools/perf-suite.js validate \
  --suite=docs/perf/recipes/winquake_shareware/startup-9192/suite
```

Retained commands are evidence, not authorization to reopen closed endpoints.
For a future separately authorized ordinary run after resource admission:

```sh
node test/run.js --app=winquake_shareware --args=-dibonly \
  --batch-size=20000 --max-batches=1000000 --max-seconds=580 \
  --quiet-api --quiet-blocks
```

Use the maintained native supervisor with a new absolute 600-second deadline
and 620-second cleanup deadline, one weighted emulator lock, >2.5 GB available
RAM and >1.5 GB free disk throughout. Keep default clocks, sound and quality.
Do not silently assign `-dibonly` to the default registration. No new run is
authorized by this preparation alone.

Future complete input/capture plan: bind numeric VK pairs and all screenshots
before launch; reach attract/menu/Single Player/New Game; review the START world
and release every key. Use the actual observed world batch (14739 in this run)
as the requested save with a **200-batch maximum quiet slide**. Translate all
later input times from the actual saved boundary, preserving ordering and the
recorded 400-batch Up/Control holds and sufficient software-frame settling.
The actual journal includes menu navigation, movement, firing, Escape/Up/Enter
and Y down/up through ExitProcess, with no external Quit shortcut. Verification
should cover the complete nonterminal movement/firing window and separately
prove the terminal continuation against the bound final Quit plan using the
maintained tools; never claim an at-exit snapshot if it is unsupported.

Before saving, admit storage for **all** memory, mutable globals and host parts
in maintained compressed WASNAP plus complete WARP and its transport metadata.
The retained 9192 `bound-future-plan.json` and `dibonly/controls.jsonl` provide
intent and actual route; they are not saved-state or replay artifacts.
Run `tools/snapshot-verify.js` with the exact complete future input plan, retain
the exact snapshot twin, record and validate the entire selected active window
through the maintained WARP path, then prove complete replay equivalence.
No estimated compression ratio, partial memory, dropped global or host field
may stand in for storage admission or equivalence.

Only then prepare a runnable recipe and batch enough quiet-box V8/SpiderMonkey
replays for whole-engine CPU medians. Fix and verify the rendering defects
before treating this explicit mode as correctly playable. No CPU lever is
proposed by 9192.
