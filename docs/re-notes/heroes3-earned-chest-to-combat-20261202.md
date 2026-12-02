# Heroes III earned chest-to-combat attempt, 2026-12-02

**Fresh 1,000-gold reward and southward travel observed; no encounter,
attack, damage or victory proved.** The one original scope closed under
SIGTERM before explicit quit. Its sender remains UNKNOWN. This does not
demonstrate an emulator defect or justify promotion.

Evidence: `scratch/runs/20261202-heroes3-earned-chest-to-combat/`.
Task T-c2; app `heroes3_demo`; candidate `heroes-3-demo-installer`.
These are ordinary guest controls inside the Windows 98 emulator, not real
user input capture.

## Admission and provenance

One supervised `flock -w 2400` request started at 20:17:37.154Z. Under
the acquired lock, its sole admission at 20:37:06.577Z measured
1,550,778,368 bytes free against 1,519,451,024 required: the actual
1,500,000,000-byte floor, 19,201,024 bytes of measured replacement-output
and conservative transient workspace, and 250,000 bytes of retained evidence.
No retry or second admission occurred. The stable lock covered the full
`bash tools/build.sh`, maintained provenance checks, and original game.
Heroes III uses one default-memory emulator slot, not bigMemory.

The full build passed with 152 compiler inputs. Source was main
`160acdd1409f2e328af2525ecbc862386ce4a1c6` plus `source.diff.gz` and
`new-source.patch.gz`. Actual WebAssembly compilation used SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
All 345 runtime file observations matched postflight. The observer omits
callback `fs.readFile`; this is not coverage of every media read. All 24
original-media pins and seven canonical performance pins remain unchanged.
No module, facts, media, snapshot or WARP was copied.

## Inspected route and limits

Before admission, the author read the workflow, CLI, base-game and two
required prior notes, Dashboard requests, original Readme and HLP controls,
and personally viewed the prior map/chest and earlier route captures.
`preparation.json` records the finite route and contingencies.
`command.json` records 800×600, 200,000-block batches, 100 ms ticks,
one thread slice, frozen stdin control, CLI 600 seconds and native 660 seconds.

1. Established intro/menu/objective inputs reached batch 4700. Explicit
   pointer travel to (368,312), two four-batch held clicks and intervening
   steps produced the actual chest dialog at **4913** (`chest.png`).
2. Pointer travel and held clicks at (336,365), then (400,477), selected
   1,000 gold and accepted. Southward controls at (272,408) followed by the
   previously proposed (276,410) endpoint produced the southern map at
   **5827**, not combat. A personally inspected full-size temporary capture
   showed gold **21,500**, the hero beside another chest, and a recentered
   camera. The provisional `encounter` name did not describe an encounter.
3. Clicking the suspected area at (309,284) opened **Orrin's character
   panel** at 6110. Escape returned to the map; hovering (330,280) produced
   the original rollover label **Flowers** at **6184**. `hover.png` retains
   the final selected map scene. No combat screen was observed.

The original HLP distinguishes a horse-shaped movement cursor from the
sword cursor indicating enemies. The earlier “centaur-shaped creature”
interpretation is therefore doubtful; a wandering stack was not established
by this route. Opening the hero panel is not an attack. No assertion that a
creature joined, fled, died or was damaged follows from these images.

Two selected PNGs are full-image 320×240 nearest-neighbor reductions with
RGB 3:3:2 display quantization. Full-size temporary views were personally
inspected, hashed and removed. The duplicate southern map and provisional
character-panel capture were inspected and discarded after recording their
identities in `selected-evidence.json`. These small images are scene evidence,
not pixel-parity or readable full-resolution text evidence.

## Closed scope

The game supervisor started at 20:37:52.115Z. Both queue and game supervisors
recorded `supervisor SIGTERM` at **20:43:22**, before their deadlines.
The game's sampled disk minimum was **1,540,390,912 bytes**, with no disk
trigger or monitor failure. The upstream sender/cause remains UNKNOWN.
Both receipts report `leaked:false`; tracked processes are no longer running.
Game and outer exit status were 143. Build provenance, media and tools matched
postflight; the build and slot locks were released.

There are **118 commands and 118 matched ACKs**, with balanced held inputs.
The pre-request terminal-receipt check blocked the planned fourth request
before its file was written or any command sent. No closed endpoint was
contacted. Explicit quit ACK, individual EOF records and child-close record
are absent and remain unproved. `game.log.gz` contains only its ten-byte
header because SIGTERM prevented controller flushing.

Source-only production-input and control-session checks passed. The focused
postflight check validates the actual interrupted outcome, pins, ACKs and
no-leak receipts; it does not certify combat or normal shutdown. No second
original, speculative repair, download, guest-state edit, performance timing,
worker, public deployment or Boat box occurred. Box ID/state/expiry,
creation/deletion times and stop receipt are all null. Only this note is
committed; `result.json` is written last after publication and artifact checks.
