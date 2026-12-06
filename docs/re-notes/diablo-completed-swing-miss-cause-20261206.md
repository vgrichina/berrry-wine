# Diablo completed swing: ordinary native miss path

Run `scratch/runs/diablo-completed-swing-miss-cause-20261206T060659/`
establishes a concrete normal-game explanation for the completed swing with
no monster HP loss. **No emulator mismatch is established.** This is original
game compatibility/input engineering inside Wine Assembly, using a narrow
read-only native-code query and selected saved scalars. No original or fixture
was needed or launched; there were no guest queries, guest writes or input.

The [preceding combat observation](diablo-healthy-doorway-isolated-combat-20261206.md)
records monster45 at (74,63), rawHP512, occupancy46, with player at (73,62),
facing0. Mode4 reaches hitFrame9 at S5475, frame16 at S5484 and idle at
S5485; target HP remains512. The next save S5486 records player rawHP3701
and mode7. Those observations are retained facts, not a sampled hit-roll or
native-call history. All diagnostic counters were unarmed; zero counts
establish neither presence nor absence of calls.

## Native causal chain

All addresses here are original DIABDEMO guest VAs, not emulator region bases.
The installed EXE matches the maintained original identity, SHA-256
`a3fa860165b4fe1add7b89f46173328e33b251087e7b240268f62c13fab0c872`.

- Melee update `0x48f248..0x48f24e` gates resolution on frame == hitFrame.
  `0x48f269..0x48f2cb` adds direction-table offsets at `0x4b5328` and
  `0x4b5348` to the player's current tile. Selected saved direction0 entries
  are (+1,+1), so the observed facing points exactly to (74,63).
  Positive occupancy is decremented to a monster index and passed to
  `0x48e958` by the call at `0x48f30d`; occupancy46 identifies monster45.
- `0x48e96e..0x48e98d` rejects a monster without positive whole-HP health.
  `0x48e99b..0x48ea21` computes absolute current-coordinate differences
  using `0x497810` and normally requires each to be less than2. The observed
  differences (1,1) pass. State15 has a special exemption; neither saved
  endpoint has that state.
- `0x48ea43..0x48ea4d` calls `0x443ba2` with100 and retains its result.
  That helper calls CRT random `0x497830`, then returns its remainder modulo
  the supplied bound. CRT output is masked to15 nonnegative bits. State15
  overrides the roll to0; this is not present at the saved endpoints.
- `0x48ea73..0x48eb31` builds a signed threshold from player fields and
  monster armor, adds20 when class byte is0, adds the additional player
  modifier, and floors a negative total at0. Before the roll comparison,
  monster flag4 has a separate special return; both saved endpoints instead
  have flags1.
- At `0x48eb92..0x48eba5`, a signed **threshold > roll** proceeds to the
  hit branch. Otherwise, when debug override `0x4b35e0` is0, it jumps to
  `0x48f104`, returns the initially zero result and bypasses damage.
  GNU objdump independently confirms these exact comparison/branch bytes.

The selected operands at **both S5460 and S5486** are:

| Operand | Value |
| --- | ---: |
| signed byte `0x60b980` | 1 |
| dword `0x60b94c` | 60 |
| signed monster45 byte `0x4e4828 + 45*196` | 10 |
| dword `0x60b938`, arithmetic shifted right2 | 20 >> 2 = 5 |
| class byte `0x60b925` | 0, adds20 |
| additional dword `0x60f5b8` | 0 |
| debug override `0x4b35e0` | 0 |

Thus the endpoint-derived threshold is `1 + 60 - 10 + 5 + 20 = 76`.
With these operands, rolls0..75 pass and76..99 miss. This is a set of
24 rejected roll values, not a claim of an exact uniform24% probability:
the CRT remainder distribution need not be perfectly uniform. The ordinary
miss path permits unchanged monster HP while the attack animation completes.

## Limits and disposition

The actual S5475 roll and interior execution were not recorded. Endpoint
agreement does not prove every intermediate operand was identical; last-hit
result0 at both endpoints does not prove a call occurred. The observed
facing/range therefore fit the native logic, and a normal roll rejection is
a specific sufficient explanation, **not a proven reconstruction of the
historical roll**. These data do not establish an emulator defect or justify
a speculative fix. No prior click/mode admission analysis was repeated.

Both checkpoints were verified offline by SHA,23 chunks,19 decoded host
parts,512MiB sparse-memory metadata and3 sets of4411 saved globals. Only
selected scalars were output; no expanded memory image was written. Mapping
comes from the current generated region map. This is not a new strict live
restore. The predecessor recovery recipe and healthy S5460 checkpoint remain
unchanged and referenced in place, without media/module/snapshot copies.

Helpers use explicit Node24.18.1 with their own executable SHA-256 and zstd
round-trip guards. Fresh offline dependency pins, relevant Git binary diff,
owned new-file patches, native listings and assertions are retained. Runtime
closure/harmless-fixture qualification is not claimed because there was no
guest operation. No slots, admission wait, original advances, attacks, saves,
UNKNOWN runtime, automatic-review rejection, workers, heavy recordings,
WARP, boxes or deployment occurred. Box ID/state/expiry/stop receipt are null.

Documentation only; no maintained code changed and no build is applicable.
**Perf-suite: not run.** No CPU-time or FPS result is claimed. Evidence
`result.json` is written last after publication and cleanup.
