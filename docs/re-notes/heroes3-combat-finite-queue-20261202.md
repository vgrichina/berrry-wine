# Heroes III finite-queue combat attempt, 2026-12-02

**Fresh map and chest reward dialog observed; attack, damage and victory
remain UNKNOWN.** The one original run was terminated by SIGTERM before
the gold selection or southward creature approach. The signal sender is
unknown. This is not a demonstrated emulator defect.

Evidence: `scratch/runs/20261202-heroes3-combat-finite-queue/`.
Task `T-c2`, app `heroes3_demo`, candidate `heroes-3-demo-installer`.
Ordinary pointer and keyboard controls here exercise the guest Windows 98
game inside our emulator; they do not capture real user input.

## Admission and tested build

The single supervised `flock -w 2400` request started at
19:55:56.744Z and acquired the stable build lock before the sole admission
measurement at 20:06:43.458Z. Free space was **1,569,320,960 bytes**;
the requirement was **1,511,062,416 bytes**: the actual 1,500,000,000-byte
floor, 10,812,416 bytes of measured replacement-build/PNG workspace and
250,000 bytes of retained evidence. No artificial READY dependency,
expired-request retry or second admission occurred.

`bash tools/build.sh` passed under that lock. Maintained
`verifyBuildProvenance()` passed before and after the original, with 152
compiler inputs. Source was main
`47281ed823b03eee6dffa629c263c42d31fa190e` plus `source.diff.gz` and
`new-source.patch.gz`. The actual loaded module SHA-256 was
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
The runtime observer records that compilation and 345 unchanged source/file
observations. Its callback `fs.readFile` coverage is absent; this is not a
claim that every media read was observed. All 24 original-media pins match.
No module, facts or media was copied.

## Personally inspected route

`command.json` retains the exact runner vector: 800×600,
`--batch-size=200000 --thread-slices=1 --tick-ms-per-batch=100`, frozen
stdin controls, `--max-seconds=600`, and the current build module.
The native game bound was 660 seconds. The build lock remained held through
the game; this non-bigMemory app acquired one available emulator slot (1).

1. The established held intro/menu/objective inputs reached the unobstructed
   adventure map at batch 4700. Personally viewed `map.png` shows the castle,
   surrounding island/shroud and selected hero panel.
2. Explicit pointer travel to `(368,312)`, 25 batches, a held click, 30
   batches, a second held click and 150 batches reached the chest dialog
   at batch **4913**. Each click held down for four batches. Personally
   viewed `chest.png` shows the gold/experience choices and acceptance
   button. This avoids the earlier character-panel detour, but does not
   establish a collected reward.
3. `request-2.json` contains the prepared ordinary gold-selection controls.
   It was written after the runtime had already closed, before the author
   discovered that closure. The controller never consumed it: there is no
   corresponding CLI command or ACK. No gold selection, southward walk,
   creature approach or combat is claimed. No closed endpoint was queried.

The two retained PNGs are full-image 320×240 nearest-neighbor reductions
with disclosed RGB 3:3:2 display quantization. They are small scene evidence,
not pixel-parity or readable full-resolution text evidence. No frame series
was retained.

## Interruption and closure limits

The game supervisor started at 20:07:09.005Z. At 20:10:33.360Z it recorded
`supervisor SIGTERM`; the queue supervisor independently recorded the same
termination reason. Neither deadline had expired. The game's sampled disk
minimum was **1,566,994,432 bytes**, with no disk trigger or monitor failure.
The signal sender and upstream cause remain UNKNOWN.

Both native receipts report `leaked:false`; every tracked PID is absent.
The outer request ended 143, and `scope-close.json` records game exit 143,
successful build/provenance checks, unchanged media/tools and lock release.
There are 60 matched commands/ACKs through the chest capture. There is
**no explicit quit ACK, individual EOF record or child-close record**.
Those requirements are unproved, not inferred from no-leak cleanup.
The gzip output stream contains only its ten-byte header because the
controller was terminated before flushing; it is retained as incomplete.

Source-only production input and control-session checks passed during the
queue wait. `check.cjs` checks the actual signal termination, no-leak/PID
closure, admission arithmetic, provenance, matched controls, reviewed
captures and unchanged pins; its passing consistency result is not a
passing combat or normal-shutdown result. The existing performance recipe
and all six referenced artifacts remain unchanged. No timing, promotion,
snapshot/WARP, downloads, guest-state edits, speculative emulator patch,
second original, workers or public deployment occurred.

Only this note is committed. Result metadata is written last after
publication and artifact readback. No Boat box was created: box ID, state,
expiry, creation/deletion times and stop receipt are all null.
