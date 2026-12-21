# Baldur's Gate Chapters I–II: current-main browser gameplay, 2026-12-20

**Scoped PASS:** a fresh default browser Workers run completed ordinary manual
character creation, entered Candlekeep, responded to ground movement orders,
opened and ended readable Tutor dialogue, produced nonzero original audio, and
exited through the original Quit sequence. This is a gameplay observation, not
a full-release, chapter-completion, performance, or unpatched-game claim.

Run: `scratch/runs/P1-bg-chapters-current-gameplay-20261220/` (ignored evidence).
Candidate ID: `baldurs-gate-chapters-1-2-demo`; exact registration:
`baldurs_gate_chapters_1_2_demo`. This was neither BG1 interactive preview nor
BGII. Task began `2026-12-20T18:06:30.495Z`; ALL3 admission was
`18:21:58.841Z`, browser launch `18:22:12.215Z`, native closure `18:37:53.619Z`.
Earlier MDK/Claw/root LF2 queues were preserved. No worker, box, or deployment
was created.

## Source, media, and settings

Selected published main was `1c74e8032dd4d828db5ff991026e8cc434b0c1a1`.
The run-local Git source reader excluded working-tree WIP; compiler-only output
SHA-256 was `03de806d6d2bba635143e4743d60dc81d9330968be7d373d261996b55b635f61`
(2,938,135 bytes). `audit.json` verifies all 163 WAT/compiler inputs, 290 distinct
actual compiler/runtime source reads, and 225 served responses across 117 paths.
The read sources matched the then-current `e2c7afa7c` HEAD at runtime closure.
Before publication, laptop Braid work arrived as `d74c190b6`; 26 actually-read
paths differed (14 WAT/WATX and 12 other source/generated-data paths).
The publication precondition caught that drift before any commit. This run
therefore accepts only the named launch revision, **not** the later Braid HEAD.
`later-head-drift.json` and `later-head-source-diff.patch` preserve the exact
delta; no second runtime was launched. All 55 original media files
(653,010,356 bytes) stayed unchanged, including BGMain.exe SHA-256
`af46f2dfa8a7637a4f55b9d77024e17e5fa02a1b0ff11838ba7473adb163c10f`.
The protected foreign 14-file binary diff stayed byte-identical; laptop Braid
files were not edited. Source recovery is Git plus the actual-read manifests,
not a source-tree or media copy; see run-local `RECOVERY.md`.

Existing `lib/app-profiles.js` transition compatibility patches remained active:
`bgmain-new-game-transition` at `0x599576` and `bgmain-area-transition` at
`0x593bd4`. No guest patch was added or broadened, and no readiness bypass,
snapshot, imported character, or old gameplay fixture was used. Guest input and
read-only original ARE/CRE/DLG/TLK inspection served emulator compatibility and
route planning; static records were not counted as observed gameplay.

Fresh Chrome 151.0.7922.108 used ordinary default Workers (five guest Workers,
512 MiB), default slice/renderer settings, and the registered default Skip intro
checkbox. Visible opening movies were dismissed with ordinary Escape input.
The host FPS graph was switched off through its checkbox for legibility.
Chrome startup/protocol bounds stayed 15 seconds; only the child
`DBUS_SESSION_BUS_ADDRESS` was omitted. Each explicit evaluate had a tested
7,500 ms guard; all 659 recorded evaluates completed in at most 21 ms.

## Reviewed original route

The complete input sequence has unique command UUIDs, exact-command ACKs, and
named PNG hashes. `closure-proof.json` verifies all 68 ACKs and image bytes.
Selected screenshots were personally reviewed; these are action receipts rather
than an unattended frame series.

| Observation | Named evidence below `browser/` |
| --- | --- |
| Manual male/human/fighter, lawful good, original ability roll; bow 2/spiked 2; default sound; name displayed as `codex` | `34-name-done.png`, creation receipts 08–35 |
| New Game became character creation, then Accept loaded the Prologue and original Done entered Candlekeep | `07-new-game-load-progress.png`, `36-*`, `37-prologue-done-candlekeep.png` |
| Selected single-character party visibly moved roughly 100 screen pixels relative to fixed scenery after a ground order | `37-prologue-done-candlekeep.png`, `38-candlekeep-ground-movement.png` |
| Readable Tutor dialogue about Spacebar pausing; original End Dialog returned to the area | `54-interact-visible-blue-npc.png`, `56-tutor-end-dialogue.png` |
| Further movement after dialogue, with `codex` still 10/10 HP | `57-post-dialogue-party-movement.png` |
| Original Quit Game save prompt, return to Chapters title, title Quit confirmation, promotional pages, program exit | `60-original-quit-game.png`, `62-quit-game-transition.png`, `63-original-title-quit.png`, `64-original-final-quit-confirm.png`, `65`–`68` named exit receipts |

The filename of screenshot 54 describes the last click target, not the dialogue
speaker: the resulting panel is **Tutor**. The precise triggering input in the
preceding approach/click sequence is unresolved; no blue-NPC conversation,
additional companion, quest, combat, or victory is credited. Earlier map/key and
NPC approach inputs with incomplete effects are retained; they were not treated
as hangs or emulator regressions. New Game was given approximately 38 seconds
to reach creation, and Accept approximately 41 seconds to reach the Prologue;
this run did not reproduce the earlier controller alignment deadline failure.

Live original audio was measured with the existing master analyser, 256 samples,
AudioContext running. Candlekeep peak/RMS were
`0.012843269854784012 / 0.005096460506252772`; during Tutor dialogue they were
`0.014268921688199043 / 0.004372779203181536`. See the audio JSONs for actions 39
and 55. This proves nonzero mixed output, not intelligible voiced dialogue or
an exhaustive audio-fidelity comparison.

## Normal Quit and independent native closure

Options (`o`) → Quit Game → Quit without saving returned to the exact Chapters
title. Title Quit → original confirmation displayed three original promotional
pages; ordinary clicks advanced them. At `18:37:50.876Z`, console evidence records
`[ExitProcess] code: 0`. Screenshot 68 shows `Program exited` and host Ready.
No host Stop, retry, failed-endpoint contact, or signal termination was used.

`natural-exit.json` and `natural-retirement.json` record process exited/code 0,
stopped true, guest runtime retired true, no guest Worker, memory null, forced
false, no retirement error, and no guest windows. The separate render-retired
boolean was absent; no direct render-manager retirement receipt is claimed.
Memory release and complete native process retirement were observed.
Only after guest exit did browser cleanup run: `browser-close.json` records
Chrome exit 0 and both stdout/stderr EOF; `closed.json` records profile removal.
Maintained `tools/native-supervise.cjs` used its available pdeathsig/process-group
level and returned exit 0, no termination cause, and no leaks. All 27 recorded
runtime/supervisor/admission/launcher PIDs were independently absent. ALL3 locks
were released by `18:37:53.628Z`; later queued owners were untouched. Native disk
monitor minimum was 10,231,156,736 free bytes, above the 8 GiB guard.

Preserved limitations/logs: a run-local registry API typo was corrected before
any browser launch (`setup-correction.json`); three startup resource 404s,
deprecated-meta warning, built-in shell32/comctl32/ole32 stub warnings, and two
post-exit `unexpected message sliceDone` logs remain recorded. There was no page
crash, evaluate timeout, launch failure, renderer failure, or forced cleanup.
No demonstrated first emulator defect required a production change.

Findings-only publication: no maintained code changed, no full locked build or
maintained regression suite is claimed. Compiler-only success is explicitly
separate from a full build. Wall cadence and old fixtures establish no CPU,
native cadence, fixed-work replay, perf-suite entry, or full-release result.
Box ID/state/expiry/stop receipt are all null. `result.json` is written last and
checked with `node ops/check-run-evidence.js --run=P1-bg-chapters-current-gameplay-20261220`.
