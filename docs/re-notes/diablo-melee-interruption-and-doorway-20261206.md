# Diablo melee interruption: offline release and block prerequisites

Run `scratch/runs/diablo-melee-interruption-and-doorway-20261206T052820/`
took the authorized offline fallback. Its single admission, configured for
300 seconds maximum, failed the first disk guard before slot acquisition:
1,513,897,984 bytes free versus a 1,530,000,000-byte reserve (1.5 GB floor
plus 30 MB checkpoint headroom). No fixture, original, restore, transport,
gameplay advance, retreat, attack or save occurred. No complete swing or
target damage was established. No runtime source-closure qualification is
claimed; that gate was never reached.

This is Windows98 emulator compatibility engineering. Narrow original-demo
input/animation disassembly and selected saved fields explain guest behavior;
there were no guest writes, monster census, full memory output, game/module
copies, WARP, benchmarks, boxes or workers. Other agents' evidence and all
previous rejected cleanup actions were untouched.

## Healthy source remains available

Use the predecessor's `resume-source-exact.json` argv verbatim, including
max-batches6000 and max-seconds590. No cap extension was tested. The referenced
S5441 checkpoint is SHA-256
`ce61ce43e96ac5e325bc1908bc0204fd07277f566f5b790a2d77e3a1e48df07e`;
the referenced module remains
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
The current original DIABDEMO identity also matches the recipe. No copies
were made. Current offline validation checked all23 chunks, decoded19 host
parts, three sets of4411 globals and full512MiB sparse-memory metadata.
This does not replace strict live restore verification.

Selected saved state: player0 idle0, health3840 (60 HP), current/future
(73,63), direction1, animation frame5/length10, counter0/delay3, hitFrame9,
weapon branch0, block-eligibility field `0x60b8a4`=1, disabled field
`0x60b89c`=0. Door89 state1. Known CARVER45 current/future(73,64), HP512
(8 HP), mode byte1. The actual saved selected-monster field is42, **not45**.
These are saved fields, not a fresh live target or scene. Future work must
re-ground selection and occupancy visually after restore.

## Original code distinguishes release from interruption

The exact prerelease binary has these paths (guest VAs, not emulator bases):

- `0x447298` compares message `0x202` (WM_LBUTTONUP), branching at
  `0x44729f` to `0x446a4e`. That handler checks disabled state, then four UI
  flags at `0x60ad70`, `0x60b02c`, `0x60ad98`, `0x4dab7c`. All four are zero
  in S5441. With those flags clear, it returns through `0x446ac3..c5`
  without storing player mode or animation frame and without calling the
  block initializer. Thus release alone does not cancel this ordinary
  melee path under these saved conditions. UI flags must remain checked
  if a future scene changes them.
- Incoming-hit routine `0x46c784` reads player HP and monster data.
  `0x46c90e..0x46c969` explicitly permits a block roll in idle0 **or melee4**
  when `0x60b8a4` is nonzero. Otherwise it uses roll100. After the hit gate,
  `0x46cd55..0x46cd5b` compares the block threshold with that roll; the
  successful block branch derives facing from the attacker's coordinates
  and calls `0x48c12b` at `0x46cdfe`, bypassing the damage branch at
  `0x46ce08`. The initializer writes mode6 at `0x48c23a`. This is a concrete
  native mechanism for melee4 → block6 with unchanged player HP. It fits
  the predecessor's frames2..6 → block6 observation; its execution at
  S5470 is not proven by this offline examination.
- The player-update code increments animation counter at `0x491f0f`.
  `0x491f45..4b` skips frame advancement while delay >= counter; otherwise
  it clears the counter at `0x491f66`, increments frame at `0x491f85`, and
  wraps frames greater than length to1 at `0x491fdc`. These are game-update
  iterations, not a promise of one frame per CLI batch. The saved idle
  delay3 is not assumed to be the later attack delay.
- Melee update `0x48f248..4e` requires animation frame equal to hitFrame9
  before checking the facing-adjacent occupancy and calling the native hit
  routine `0x48e958` at `0x48f30d`. Its completion gate at `0x48f443..49`
  compares the frame to attack length `0x60bb40`; completion calls idle
  initialization `0x48a871` at `0x48f48b`. Neither this completion path nor
  the counter/frame increment checks whether the mouse remains held.

There is no established emulator frame-progression defect. The concrete
prerequisite is an admitted attack from idle0 that remains in melee4 through
hitFrame9, with a live creature occupying the facing-adjacent cell; a complete
swing must additionally reach its configured final frame. A successful hit
roll and reduced target HP remain separate observations.

## Next discriminating check

After the fully awaited harmless fixture qualifies every exact command/query
and strict restore/save DONE, perform the one exact S5441 restore. Observe
fresh selection, retreat by ordinary balanced clicks toward the open door,
and save early healthy progress. Once one enemy is isolated and player is
idle, issue one brief balanced attack and observe neutrally with single-batch
reads of mode/frame/length/delay/counter, facing occupancy and that target's
HP. Qualify narrowly scoped read-only call counts for `0x46cdfe` (incoming
block call), `0x48f30d` (hit call), and `0x48f48b` (normal completion).
A block count rising before frame9 discriminates incoming interruption;
frame9 plus a hit call distinguishes attempted resolution from animation
failure. If mode4 persists while its counter exceeds delay without a frame
increment, examine the player-update execution before proposing an emulator
fix. No repeated held attack into block is justified. Stop before death and
await early save DONE within the unchanged6000 cap,400advance/12choice limit,
max5 total advances/request and55s ACK deadline.

All invoked Node processes used explicit Node24.18.1 with their own executable
SHA-256 and zstd guards, including preparation/admission and offline helpers.
No supervisor or transport existed. An initial local xrefs helper incorrectly
treated its structured return as an array, failed before writing evidence,
and was corrected to `.results`; it did not involve a guest. Some initial
disassembly starts were misaligned or crossed jump-table data; only the
aligned switch/release/frame files and explicitly identified instruction
addresses above support the findings. Scratch evidence preserves those
limitations. No maintained code changed; this documentation needs no build.
Box ID/state/expiry/stop receipt are all null. Evidence `result.json` is last.
