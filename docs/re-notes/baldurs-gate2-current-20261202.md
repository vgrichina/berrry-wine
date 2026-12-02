# Baldur’s Gate II current original route, 2026-12-02

Task: T-c2cdfca7 / T-797f7d86. Evidence is in
`scratch/runs/20261202-bg2-current-live/`. This investigation runs the original
Windows game in the WebAssembly Windows 98 emulator for compatibility and
performance engineering. No Wine reference, guest patch, imported save or
configuration substitution is used.

The fresh locked full build passed. `command.json`, `head.txt`, `source.patch`,
`source-files.json`, `module.json` and `media.json` identify the tested shared
tree and retained module. BGMain.exe SHA-256 is
`944db091d82c6144db8c9a21c085e4504bdc549fca8003c31e309646567bb98b`.
The preceding preparation verified all 645 originals; no media was fetched or
copied. Historical preparation and the November 10 terminal failure are
preserved. Neither is used as current gameplay evidence.

## Reviewed current route

The fresh CLI uses the registered `baldurs_gate2_demo`, 800×600 capture,
100,000-block batches, cooperative guest threads and an explicit virtual
clock of 10 ms per batch. It is frozen between commands. Every game process
is supervised by `tools/native-supervise.cjs` with a finite deadline after
acquiring the assigned `/tmp/wine-goal12-lf2.lock`.

`commands.jsonl` retains the exact request, acknowledged batch and response.
Ordinary mouse edges are separated by ten executed batches, followed by
eighty batches for the normal menu observation. Captures are reviewed before
dependent choices. The current New Game transition succeeds:

- Main menu at 2100; Single Player at (183,245), down 2100/up 2110.
- Single Player submenu at 2200; New Game at (183,245), down 2200/up 2210.
  Character generation is visible at 2700. The historical unchanged submenu
  does not reproduce in this fresh cooperative CLI route.
- Gender → Male → Done → portrait Done; Race → Human → Done;
  Class → Fighter → Done; Alignment → Lawful Good → Done.
- Accept the displayed ability roll without changing it. Skills assigns six
  proficiency points, two each to Bastard Sword, Long Sword and Short Sword.
- Appearance Done → default Sound Done → Name.
- `name-modal.png` at 5130 positively shows the Name modal and insertion
  caret. Ordinary keydown 65 at 5130, keyup 65 at 5140 inserts `a`, confirmed
  by `name-typed.png` at 5220. Name Done at (520,367), then Accept at (437,570)
  down 5310/up 5320.
- Loading Area at 5820; dungeon opening at 6820. Captures at 8320, 9820,
  11320 and 12820 show advancing actors, spells, Irenicus dialogue and the
  golem. These are cutscene progress, not player-directed movement.
- Imoen dialogue is active by 14320. Reply 1 at 14320; Continue at 14410;
  reply 3 at 14500 and 14590; Continue at 14680, 14770 and 14860;
  reply 1 at 14950; Continue at 15040 and 15130; End Dialogue at 15220.
  All keyboard releases are ten batches after their downs. End Dialogue
  triggers the game's own automatic save; no save file is substituted.
- The normal dungeon HUD and both portraits are visible at 15930. Select
  the hero portrait at (760,50), down 15930/up 15940. The first target
  (242,380), down 16020/up 16030, produces no visible displacement at 16430.
  The second target (439,373), down 16430/up 16440, moves the named hero `a`
  to the lower-right walkway by 16940. Imoen remains beside the cage and the
  cage platform geometry remains fixed. Moving the pointer away yields
  `movement-confirmed.png` at 16991, showing the hero's green selection ring
  at approximately (439,374), apart from Imoen at approximately (298,315).
  This is reviewed player-directed movement, not an ACK or cutscene.

## Snapshot correctness

The live session saves `gameplay.wasnap` at 16992. It exits normally through
the control quit command: native receipt exit 0, no signal, no leaks. The
outer exec reports 143 despite the completed native receipt; all four owned
launcher/supervisor/game PIDs are absent. This scope is permanently closed;
no endpoint is reused. Separate finite restore/capture processes follow.

`capture.cjs` restores that snapshot, re-saves it at 16992 as `A.wasnap`, and
continues to 17012 for A. C restores A and reaches the same comparison batch;
R restores A and immediately saves it again. `restore-verdict.json` passes
memory hashes, import-crossing count/digest, all host-part digests and exact
A/C end PNG bytes. Original→A and A→R non-META snapshot chunks also match.
The interactive live PNG is the 800×600 composite, while ordinary `--png`
produces the game's 640×480 DirectDraw primary. Thus live/comparison PNG
bytes differ; this is explicitly recorded as `liveEndPNG: false`, not hidden
or counted as a same-image comparison. A and C use the same capture path.

## Qualification status

Current original movement and reusable actual fixed-work capture pass. The
canonical `scratch/perf-suite/baldurs_gate2_demo/recipe.json` is now a validated
game-measurement recipe. Its former preparation recipe is preserved as
`preparation.recipe.20261202.json`; `preparation.md` remains historical.

The first 10 ms-clock capture requested 16992→17792, but its 250-second
runner bound stopped at 17092. The supervisor's unchanged 260-second bound
sent TERM then KILL; native SIGKILL, leaked false, owned PIDs absent. Its
incomplete `window.warp` has no final boundary and was never replayed or used
as a suite entry. `capture-failure.json` and the complete failed receipt remain.

A separately named setup applies the supported harness `tick-ms:200` input
at 16992 and saves the real resulting state at 16993. No guest memory,
configuration, save or presentation counter is edited. Its initial verifier
incorrectly compared a clock-transition run including the preceding batch
against a run starting from the new snapshot: 6038 versus 5799 crossings.
Memory, host parts and PNG were equal. Its round-trip difference was solely
`run-loop.inputArg`, because one command included the tick input and the
other omitted it. That failed `clock200/failure.json` is retained. The corrected
`clock200-verified/` starts both arms at 16993 with identical CLI input
metadata. All comparisons pass, including the unmodified non-META round trip.

The completed WARP starts at 16993 and ends at 17043:

- Actual guest clock: 193155→203168 ms, **10013 guest milliseconds**.
- Actual presentation boundaries: 5129→5159, **30 presented frames**.
- Six instances; **659 run calls**, 25100 export crossings, 14122 import
  crossings, 35 replay memory records containing 2227 bytes.
- Full-memory Node replay matches **1720045959:2242639932** exactly. The
  correctness-only runner disables its clock and reads no process CPU counter.
- `snapshot.wasm` is the actual snapshot run-depth/globals twin of retained
  `tested.wasm`, produced by the same `prepareModuleBytes` implementation as
  the save session. It is not an ordinary gexport substitute.
- All four corrected capture processes and the Node correctness process exit
  0 with leaked false. The gameplay and record-end images were personally
  reviewed. The window is a post-movement dungeon scene, not combat or an
  animation-only stand-in for demonstrated control.

No final performance number has been taken on the busy ops box. The owner’s
quiet benchmark box rule supersedes the earlier local CPU examples. The
canonical recipe is ready for the shared quiet batch; actual native V8 and
SpiderMonkey full-hash/count and whole-process CPU receipts are pending.
The remaining cause is benchmark tooling, not a reproduced BG2 runtime
blocker: the first shared helper uses GNU time at 10 ms resolution and jsvu
wrappers, rather than the task-required native executable identity and
`perf-suite.js` / bundled `perf-warp-runner.cjs` wait4 receipts. The coordinator
explicitly queued that correction to the sole benchmark worker at 08:39:12Z
and instructed this author to finalize the capture with quiet timing pending.
No helper CPU number is accepted by this note. The immutable canonical
capture has the planner’s exact `replayWindow` hash/count contract and an
explicit empty segment list. Its recipe SHA-256 after that metadata addition
is `46d8dc1e2449352c622c2e208ee83260112d0b1edb10e00b30903f6c145f8d84`.

No box has been created or controlled by this worker: own box ID, state,
expiry and stop receipt are null. The shared benchmark owner separately
created `bx_874k86kn` (`wine-bench-gameplay-202612020838`, created
08:38:37.070Z, expiry 11:28:37.070Z), with its own finite cleanup watchdog.
At this author’s close it is running; deletion evidence belongs to that
owner and is not claimed here. Audio, browser Worker parity, native CPU
qualification and release promotion are not established by this cooperative
CLI run. All thirteen owned native scopes are closed with no leaks; the
one earlier failed recording remains honestly retained.
