# Alpha Centauri Mine completion predicate, 2026-12-06

Evidence: `scratch/runs/alpha-centauri-mine-completion-condition-20261206T051623/`.
Read-only guest-behavior analysis for Windows emulator compatibility. **No new
runtime, original restore, fixture qualification, input, advance or save occurred.**
Actual gameplay completion and a new countdown remain unverified.

The ONE admission attempt, bounded to300seconds with two weighted slots,
failed its unchanged1,520,000,000-byte disk reserve before acquiring slots:
free1,509,396,480bytes at05:17:05.075Z. This exceeds the owner's1.5GB floor
but cannot admit the run conservatively. No admission retry or cleanup was
attempted. The original gate stayed closed; no runtime/compiler/MIDI pin
preparation or transport was needed or claimed. No UNKNOWN or stale endpoint.

## Exact completion predicate

`mine-branch.txt` is bounded original-executable disassembly of the already
identified4c9880 routine; the separate helper and return excerpts are also
bounded. Addresses are original guest EXE VAs, not emulator region bases.
For Mine order6, dispatcher arguments are(unit9,action2,mode1).

* 4c997c loads rate from[6822b8+32*action]. Mine action2 bypasses the
  action3..10 adjustment switch. 4c9a40..63 can reduce a nonhuman faction's
  rate by1 when difficulty>3 and rate>3. 4c9a64 stores **threshold=2*rate**
  in[EBP-2c].
* Mode1 can merge work from other same-tile units with the matching order
  (4c9ba3..b2); it then adds the low byte of its computed increment to the
  current work byte at4c9d18..1f. The stored addition wraps to8bits.
* A special tile gate at4c9d34..5a clears the order and returns0 when
  tile.flags bit0 is set and(tile.byte2&15)<8. **Order0 alone is consequently
  insufficient evidence of terrain completion.** That gate is false at S7270.
* At **4c9d61..69**, the new work is zero-extended to8bits and compared
  against[EBP-2c]: **new_work>=threshold** branches to4c9d8e. Otherwise the
  routine redraws/updates and returns0 at4c9d85..8d without terrain completion.
* Completion resets current work to0 at4c9d91, clears matching orders in
  the same-tile chain at4c9ddc, then clears the action's removal mask through
  575130(x,y,clearMask,0) at4c9e05 and sets its addition mask through
  575130(x,y,setMask,1) at4c9e18. `terrain-set-clear-helper.txt` verifies that
  helper ANDs with the complement or ORs the flags DWORD at tile+8.
  The completion route eventually returns1 at4ca4a8.

`selected-fields.json` reads only named fields from the existing snapshot's
sparse MEMM payload in memory; no guest was instantiated and no full memory
or binary dump was emitted. Original snapshot SHA256 was verified, selected
META/MEMM payload hashes and container trailer checked. Other chunk payloads
were not independently decompressed/verified in this task. The compiler's
region-layout reader supplied GUEST_BASE; the declaration source hash matches
saved module facts. The original EXE preferred image base and unit9's known
position/order/work were asserted before using the direct-window translation.

The selected S7270 fields establish:

| Field | Saved value |
| --- | --- |
| Selected unit | Scout0 |
| Formers9 | position46,22; owner1; order6; work12; spent3 |
| Mine table | rate8; setMask0x10; clearMask2178941008 |
| Human mask / difficulty | 2 /0; rate remains8 |
| Completion threshold | **16** |
| Tile flags | 1052674; **Mine bit0x10 absent**; special abort false |

Thus S7270 is **four work units short of the16 threshold**, and its terrain
has no Mine bit. Earlier +2 increments suggest two further productive work
executions if the increment and same-tile state stay unchanged; this is a
conditional prediction, **not two proven turns or completed gameplay**.
A future runtime should corroborate the threshold crossing with work reset,
order transition, Mine terrain flag and a freshly inspected map/order display,
then make an early ordinary save DONE. It should not rely on work12 or order0.

## Next ordinary UI action and recovery

Personally inspected the predecessor's existing `game/07-action.png` without
copying it. It visibly shows **Scout Patrol / No Orders / Moves1 / TURN COMPLETE**,
with Action > Skip Turn offered. At its1024x768 dimensions, the historical
coordinates are **Menu(63,538), Action(40,430), Skip Turn(247,430)**. The
concatenated coordinate strings in the handoff must not be interpreted as
Menu(635,38) or Action(404,30). This is inspection of a historical image, not
fresh confirmation of an active session. **Freshly inspect each menu after a
qualified restore before selecting Skip Turn for the waiting Scout**; resolve
subsequent ordinary unit/turn prompts while preserving Formers9's Mine.
No choice was sent here, and no repeated Space loop is prescribed.

`restore-recipe.json` preserves the predecessor's **verbatim restoreArgs** and
S7270 SHA256 `9cc8b87555f3a2091ff944fae51f68c7cf4988f1ddca1606811d4ad745407801`.
The referenced original module SHA256
`613b8a3ed691958abcb7aecf253161b2f16402fbc3fc36e5993c380208f10cb6`
was rechecked. Full512MiB,3saved instances,4411globals each and19host parts
remain the historical strict-restore requirements; none was runtime restored
here. All512media were not rehashed this task. A future original remains gated
on an awaited harmless fixture qualifying the exact final commands, queries
and save paths, with complete fresh prospective runtime/compiler/MIDI/build
pins, absolute guarded Node24.18.1 in every child, max5TOTAL advances per
command and55sACK. Historical host identity/signal gaps remain historical.

No emulator defect or source fix was established, so no maintained code change,
focused runtime test or build was justified. Only this note is tracked. Offline
scripts used explicit Node24.18.1 with own executable SHA/zstd round-trip guards.
No workers, WARP, boxes, guest writes, media/module copies, runtime process or
held slot. Box ID/state/expiry/stop receipt are null. Ownership is released after
document publication; result.json is written last.
