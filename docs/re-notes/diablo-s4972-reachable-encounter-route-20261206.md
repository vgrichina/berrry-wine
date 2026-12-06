# Diablo S4972: six-step route to the south door

Offline Windows 98 emulator compatibility investigation, using original demo
layouts and selected guest reads only. Evidence:
`scratch/runs/diablo-s4972-reachable-encounter-route-20261206T022917/`.
No emulator, fixture, restore, input, guest method or guest write was used.

The saved room contains no currently reachable living opponent. A concrete
next ordinary gameplay destination is **(73,61), immediately north of closed
door 89 at (73,62)**. Starting at (71,57), use these adjacent floor waypoints:

`(71,58) → (71,59) → (71,60) → (72,60) → (72,61) → (73,61)`.

All six destinations have nonzero pieces (287, 289, 285, 350, 352, 353),
zero piece solidity, zero monster/object/player occupancy. No diagonal or
corner-rule assumption is needed. This floor route was not traversed by the
retained prior gameplay; automap discovery and visibility flags were not
established. It is an exploration alternative, not a performed encounter.

The first waypoint projects to **screen (288,192)** in this saved state:
player index0 and player/camera both (71,57), all four scroll values at
`0x504c40..4c` zero, panel flags at `0x4e3f20` and `0x60b274` zero,
full-size view at `0x4b35b0` one. This reuses the already-derived original
cursor projection. A future live attempt must first confirm those values,
hover floor (71,58) with no selected object/monster, then click and observe
arrival. Re-ground each subsequent adjacent waypoint and recompute its screen
point after every arrival. Do not reuse this first screen point for the route.
Opened sarcophagus107 still has selection byte0; no new operation, reward or
enemy-spawn claim follows.

The exact checkpoint remains referenced in place:
`scratch/runs/diablo-grounded-sarcophagus-opening-20261206T020700/game2/open-sarcophagus.wasnap`,
SHA-256 `cf04f1c2819c72710fdc38a1f279b531271fa8fbf888b09483df67addf46d5a4`.
Its resume recipe is `resume-exact.json` in that run's root, not its `game2/`
directory. The requested separate collision note was absent; the earlier
findings are in the main Diablo note's “Offline cathedral collision route”
section and the retained S4506 diagnosis evidence. S4506 fields were reused
as layout guidance; every current route field was reread from S4972.

Node24.18.1 executable SHA and zstd round trip passed. Whole snapshot SHA
and decoded MEMM SHA passed. Only its 39,837,704-byte sparse MEMM chunk was
decoded in RAM; no 512 MiB image was allocated or dumped. Reads were bounded
to the local x65..93/y43..69 collision rectangle (783 cells), the active list,
19 occupancy-selected monster identities, four selected boundary objects,
and the needed player/camera/type/door fields. No object census was made.

Original code establishes monster stride196, coordinates at
`0x4e4794/98`, HP at `0x4e47fc` (positive whole HP tested with mask `~63`),
deletion flag at `0x4e47d4`, type-table pointer at `0x4e4834` and type index
at `0x4e4778`. `0x465317` iterates active count `0x4e4774` and index list
`0x4ee098`, then reads the type byte through that pointer. Initializer
`0x45a910` binds it to `0x4ee3b8 + 696*typeIndex`; definition/animation-pointer
bindings also match. All 148 active indices are unique and in range. All 19
local positive occupancies resolve as index=occupancy−1, occur in that active
list, have reciprocal coordinates, valid native type bindings, deletion0,
mode1 and positive HP. For example, living index45 at (73,68) has occupancy46,
type byte5 and raw HP512. Coordinates alone were not accepted as identity.

A flood allowing all eight directions, even omitting native corner
restrictions, reaches only 183 floor cells within x69..85/y48..61. Its entire
85-cell boundary is physically blocked by piece solidity or solid objects;
the component stays strictly inside the selected window. No living monster
is adjacent to that movement superset. Thus this is a closed-room reachability
result, not a failure to find an enemy within an arbitrary search radius.

Door89 has type2, anchor (73,62), occupancy90, selection3 and state0 at
`0x4d0668 + 116*89`. Its piece46 is solid despite objectSolid0: checking
object solidity alone would incorrectly permit walking through it. Original
dispatch maps type2 to `0x430387`, which requires |dy|=1 and |dx|≤1 and calls
`0x42f348`. That routine's state0 branch replaces the door tile with395 and
sets state1/selection2. This was inspected statically, never invoked. Floor
(73,61) satisfies the approach geometry; the door tile itself is not a
waypoint. Operation, subsequent connectivity, enemy approach and damage all
remain untested and require a separately authorized ordinary live attempt.

The earlier post-sarcophagus process remains closed after incoming SIGTERM
before any advance; initial sender UNKNOWN. Historical UNKNOWN request223
and every stale endpoint were untouched. No retry, runtime route execution,
module/media copy, WARP, benchmark, remote box or worker occurred.
