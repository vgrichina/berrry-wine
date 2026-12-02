# Captain Claw: first Officer defeated, 2026-12-02

Run `scratch/runs/20261202-claw-first-officer-battle/` personally observes
an ordinary sword attack followed by the first purple Officer being thrown
away and disappearing. This is original-game compatibility testing inside
the Windows 98 WebAssembly emulator. No emulator repair, guest patch, cheat,
forced state or imported save was used.

## Visible consequence

All thirteen retained 640×480 captures were personally inspected. At 1700,
Claw has health 100, ammunition 10 and score zero. At 1735 the purple,
white-plumed Officer stands beside the crate and paired barrels. Jumping
into this encounter costs health: 90 at 1748, 80 at 1765, 70 at 1779.

The first sword input at 1749–1752 faces left while Claw is above the
Officer. It is not credited as enemy damage. Later captures show the
relative heights and facing corrected through ordinary arrows and Space.
At 1784, Claw stands by the crate facing right, with his sword extended
through the Officer's position. Two further Ctrl presses, 1787–1789 and
1792–1794, precede `sword-consequence-check.png`: the Officer is airborne
to the right, tilted back with a white impact burst, and treasure appears
beside Claw. `officer-fallen.png` at 1804 and `officer-absent.png` at 1824
show the same corridor without the Officer. Claw remains alive, health 70
and ammunition 10, throughout these final frames.

This establishes an attack/defeat consequence through the identified
Officer's visible reaction and persistent removal. No numerical enemy
health was read, and no individual sword hit damage is claimed. Score
1500 at 1769 is the ring treasure, not enemy damage evidence. Later scores
11500 at 1794/1804 and 19100 at 1824 accompany treasure effects and are
not used alone to infer damage. Level completion and promotion remain open.

## Reproduction and closure

The maintained CLI used the registered `captain_claw_demo`, frozen stdio
control, cooperative threads, 10,000-block batches, explicit 100-ms ticks,
entropy 42, calendar 946684800000, 640×480 and repaint interval 1000000.
The app registry identifies Space as jump and Ctrl as sword. The exact
adaptive route is in `game-command.json`, `intents.jsonl` and
`commands.jsonl`; it is not a newly qualified reusable replay recipe.

Start with step 500, click Single Player at (320,233), step 1200. Hold
Right 1700–1735 with Space 1720–1725; Right+Space 1735–1740, then settle
to 1748. Brief Left/Right corrections, jumps and separated Ctrl presses
position Claw beside the Officer. The capture-batch table in
`verification.json` brackets every observed attack. After the final 1824
capture, ordinary `quit` is acknowledged. All 73 requests have ACKs, and
every DirectInput keydown has a matching keyup.

Exactly one fresh original-game scope ran, 17:15:43.421–17:17:41.752 UTC,
under finite `tools/native-supervise.cjs` and one maintained global weighted
slot (this app is not bigMemory). Supervisor and game exit 0, no signal,
`leaked:false`; both tracked PIDs are absent. No failed scope was restarted
or old endpoint contacted. The independent game-external 1.56-GB disk guard
did not trigger; its minimum was 1,583,423,488 bytes, above the 1.5-GB floor.
Evidence remains below the 8-MB allowance excluding the fresh module.
No snapshot, WARP, media copy, source-tree copy, CPU measurement or FPS was
produced. No worker, deployment or benchmark box was created; box ID,
state, expiry, creation/deletion times and stop receipt are all null.

## Current build and original fixture

Fresh `flock /tmp/wine-build.lock bash tools/build.sh` passed before launch.
`admission.json` records the exact Git commit, all 152 compiler input hashes,
all three installer-produced gameplay payload hashes and prior perf hashes.
`source.patch` and `runtime-new.patch` retain relevant shared dirty changes;
this author adopts none of that foreign WIP. `compiled-facts.json.gz` is
the losslessly compressed fresh compiler facts, not a source archive.

The actual compiled/retained fresh module is
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
The DirectX input matches allowed
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
Historical/rejected modules or inputs were not executed or rebuilt.
The original installer-produced `clawdemo.exe`, `clawdemo.rez` and
`mss32.dll` match all three maintained gameplay-test pins before and after.
All four actual loaded media buffers, including shared `comctl32.dll`, match
the clean original fixture's `provenance-validation.json` and post-run files.
`original-four-media-check.json` retains that comparison; the shared DLL was
verified at its actual read and afterward, not separately before launch.
No fetch or media copying was needed. Task-local read/compile observations
verify the actual module, loaded source and payload identities; recovery
uses the recorded Git commit, patches, retained module and media by hash.

## Perf-suite entry

All 125 prior files under `scratch/perf-suite/captain_claw_demo/`, including
the qualified canonical `clean-20261202` recipe and prior preparations,
remain byte-identical. The maintained loader accepts the canonical recipe.
The new nested `first-officer-battle-20261202/captain_claw_demo/recipe.json`
is explicitly `game-preparation`: loading with `allowPreparations:true`
passes, while default measurement loading refuses it. Its limitations
require a new recording, restore/replay proof and quiet timing; none is
borrowed from the canonical route. `perf-entry-check.json` retains validation.

`result.json` is published last with artifact hashes and closure checks.
This is a documentation-only change; no speculative source fix was needed.
