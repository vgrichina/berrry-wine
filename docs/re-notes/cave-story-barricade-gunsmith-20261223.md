# Cave Story English: lower barricade to Polar Star, 2026-12-23

Run `scratch/runs/P1-cave-barricade-gunsmith-20261223/` continued the earned
English lower-barricade save, crossed the second wall, entered Hermit Gunsmith,
obtained Polar Star, returned to First Cave and fired at a real enemy. Player
health remained positive through original pause-menu Quit. This is Windows 98
compatibility engineering using original guest input and read-only terrain,
player and enemy inspection; no guest position, health, enemy or media patching.

## Identity and admission

Pulled first at `3b842323f717bd57fbf646db1b0923befce360b2`. The published source
view contained 7,759 entries; the physical 14 foreign code diffs were preserved.
All 439 original English resource files were authenticated. The canonical module
was reused by reference from
`scratch/runs/P1-diablo-published-queue-gameplay-20261222/current.wasm`, SHA-256
`2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`.
Compiler equivalence and actual source-read evidence are retained in the run.
This notes-only task did not build or change emulator code.

ROOT's 02:33:22 queue assignment admitted this fresh worker after Claw3781479's
positive whole-scope release, ahead of LF23763575. New owner/client paths first
passed actual exec TTY finite host input (`probe`, `finish`, actual join 0).
The host-only healthy-save policy test proved HP0 returns a handled refusal
without sending a request or throwing. No retired caller or endpoint was used.
Preparatory errors were confined to host preflight: default Node20 identity,
an overbroad foreign-file gate including another owner's document, and a source
hook affecting physical diff reads. They were corrected before runtime admission;
no failed game scope was retried.

## Exact verification before continuation

The requested seed was used without substitution:
`scratch/runs/P1-cave-interactive-polar-star-20261223/continued/lower-barricade-approach.wasnap`,
batch 4189, 2,175,139 bytes, SHA-256
`92bff84a15e17c4e8ba1ce73bceb35f4e0396196b5fca20ae79a905025b079dd`.
Schema `6663464428a3beb1`; Node24.18.1; matching module, snapshot twin and flags.
Maintained `tools/snapshot-verify.js` passed A/C/R0, full 25 chunks, two instances
with 5,175 globals each, all memory/globals/HOST, crossings, roundtrip and equal
A/C PNG. Exact flags and the complete verifier argv are in the recipe and
`verify-native-joined.json`; verdict is `verify/exact/verdict.json`.

The seed was moving. Earlier before-save state was HP2 at 438.846/607.422,
vx517, all keys up. The restored control acknowledgment observed batch4188,
counter3270, x440.71875/y608, vx467, HP2. This loop-boundary observation was
recorded rather than described as stationary. Planning occurred while frozen.

## Earned route

1. Backed left onto dry support near 397/592, braked and ran right to 408.674/592.
   Held Right+Z for 45 steps, crossing the first barricade to 541.516/590.219.
   A bat contact during braking reduced HP2 to HP1. Saved positive progress.
2. Approached the next wall only to supported 576.582/627.709. A fresh held-Z
   jump crossed it to 604.188/585.521; continued and braked to 659.867/624,
   vx0, all keys up. Saved before proceeding.
3. Crossed the east shore, used two supported short jumps onto the raised door
   platform at 844.525/576, and pressed Down. Entered stage90 Hermit Gunsmith
   at 112/144, HP1. Opened the original chest and advanced original dialogue.
   Weapon2/level1 first appeared at batch5029. `09-chest-dialogue.png` visibly
   says “Got the =Polar Star=!”; weapon state persists through the original
   stage18 transmission and return to stage90.
4. Saved safely in Gunsmith at batch6693, HP1, weapon2/level1, x224/y144,
   vx0, all keys up. Returned through the original door to stage12. The first
   Down missed because of drift; ordinary repositioning and Down entered it.
5. Jumped left across the cave walls, saving another supported armed checkpoint
   near 617.543/616.771. Fired original X pulses while approaching critter slot185.
   Its type64 HP2 at 528/643 became HP1 at 536.5/611.158 after firing (batch7323).
   Up+X pulses then produced type3 at 542/609.805 with smoke/damage feedback in
   `19-post-fire-consequence.png`. This proves an armed enemy consequence;
   no stronger immutable entity-event or isolated shot-audio claim is made.

The full input/state journal is `play/input.jsonl`; the queue retained all 2,469
exact completed exchanges. Screenshot names alone are not proof:
`08-polar-star-award.png` shows opening the chest, and
`10-polar-star-equipped.png` shows transmission dialogue. Use image09,
image14 and the contemporaneous read-only weapon states for acquisition.

## Original generated audio

CLI AudioContext was absent and the usual mixer peaks stayed zero. A bounded,
passive observer on existing `ctx.audioTap` retained original emitted PCM:
234 chunks, 483,760 bytes, no dropped chunks. Host-only testing proved it did not
modify source buffers. It restored the previous tap and deleted its observer
before subsequent snapshot saves. No guest or media change supplied sound.

The unchanged maintained `writeMixedWav` implementation from `lib/cli-recorder.js`
mixed those original chunks into `original-generated-mixed.wav`: 44.1kHz,
stereo16, 612,990 frames (13.9s), peak0.352616, RMS0.060063, 897,014 nonzero
samples. SHA-256 `f8f8437515091272644a66e66b2cf4c29c97bc0bc9cd7d3f2ac3972c45e77a0c`.
`audio-result.json` records the source mixer hash and metrics. This establishes
original generated mixed PCM; live browser playback and isolated firing sound
remain unproven.

## Checkpoints and closure

Eight positive-health full snapshots were parsed, hashed and fsynced. The useful
safe checkpoint is `play/polar-star-earned.wasnap`, batch6693, 2,255,002 bytes,
SHA-256 `cc1f6907b56f1d457a5067794e6b3157f39f4b7451f3905fd5760278f219ebf6`.
The later `play/armed-enemy-consequence.wasnap`, batch7340, HP1, is moving
(vx-467), SHA-256 `281609178ef46c97d816d4943ffec0fab3cb83fee70c817c6fb18c82b11a2c02`.
All eight new saves still require maintained exact verification before reuse;
none was reloaded in this task. Full metadata is in `closed-scope.json`.

Original Escape displayed `ESC:Quit / F1:Resume / F2:Reset`; a second Escape
produced guest `[Exit] code=1` at 02:44:58.705, before separate client.finish at
02:45:07.021. Native child exit0 and actual native/client joins0 are separately
recorded. Queue completion was PASS/process-exit; both compressed pipes reached
EOF, finished and fsynced. No death, reset, cancellation or post-failure request.

Verifier and original scopes closed fully: all13 known PIDs absent, all4 locks
free at handoff; sampler stopped after native/client joins and before empty
private TMP removal. Receiver was disposed/fsynced with zero signals; no guard
trigger. Minimum available RAM3,645,149,184B, maximum scoped RSS1,017,954,304B,
maximum allocated output29,548,544B, minimum disk7,844,933,632B. Positive whole
release went to ROOT/CURRENTClaw3793737 at02:45:47, ahead of LF2 per ROOT's queue.
No bench box: id/state/expiry/stop receipt are all null. No perf/FPS claim.

Recovery metadata: [recipe](../perf/recipes/cave_story_en/barricade-gunsmith-20261223/recipe.json).
Keep the original seed, canonical module and these earned saves by reference;
Git archives the note/recipe, not game binaries or run artifacts. The consumed
owner/client namespace must never be relaunched or contacted.
