# Caesar III Well coverage and housing water predicates, 2026-12-02

**An active Well sets basic-water access for building IDs found within a
clipped square extending two map tiles in each direction. Basic-water housing
requirements accept Well OR fountain access; fountain requirements accept only
fountain access. Neither this mapping nor the information text establishes any
live house's service, occupancy or evolution.**

This is bounded original-game static inspection for Windows 98 emulator
compatibility. Evidence: `scratch/runs/20261202-caesar3-water-service-predicate-static/`.
No game, emulator, browser, replay, build, download, timing or worker ran.
The sampled-release route expired its ACK deadline before the gesture: it adds
no cancellation result. That route and the known cancellation chain were not
retried or reanalysed. No rejected action was attempted or rerouted.

## Identity and reproduction

Original installed files under `test/binaries/candidates/caesar-3-demo/installed/`:

| File | Bytes | SHA-256 |
|---|---:|---|
| `c3.exe` | 1,343,488 | `d7c73f21d3837b1fc465a6035f4fea6ab5a7eddf62907c72c4dd076a5193d236` |
| `c3.eng` | 121,860 | `9cf68b9bc3a03b998907ded54bde688a81fa6cf7fbfda7674e6483936d3d2f82` |

All code addresses below are **original PE VAs**, image base `0x400000`.
For the cited `.text` ranges, file offset = VA − `0x400c00`.
These are not WASM region bases or loaded-state observations. The requested
`caesar3.md` and `caesar3-occupied-housing-water-20261202.md` do not exist.
I read [the established note](caesar3-demo.md), the required Normal-water,
right-button and sampled-release notes, and the occupied-housing run's retained
`result.json` instead. That run published no tracked note and leaves service
unknown. Retained evidence was read-only.

Run the owned `inspect.cjs` from the repository root to reproduce 17 bounded
excerpts (3,013 code bytes), 13 exact instruction-byte controls, seven relative
thunk checks and 15 selected resource entries. `ranges.json` records each
half-open VA range, file offset, bytes, hex and hash; `excerpts.txt` contains
aligned instructions. `xrefs.json` is a heuristic candidate census, not proof
of instruction boundaries. Only explicitly decoded instructions support the
relationships below. No whole-game dump or media copy is retained.

## Well → coverage → building field

Use `B(i) = 0x7daae0 + 0x80*i`, the building-record arithmetic actually used
by these instructions. Relevant fields are state byte `+0`, housing discriminator
byte `+5`, x/y bytes `+6/+7`, type word `+0xa`, model index word `+0xc`,
fountain-access byte **`F=+0x2d`**, Well-access byte **`W=+0x37`**, and
inspection-reason byte `+0x73`. Names are inferred from their consumers and
resource associations; `+5 != 0` is **not** a positive occupant-count test.

- **Service pass `0x441d82–0x441ee6`, file `0x41182`:** loops building IDs
  1 through 1999, requiring state `==1`. Type `0x5c` is queued as a Well;
  resource group 41/index 92 is `Well` (ENG file `0x3f6b`), corroborated by
  the type-`0x5c` panel dispatch at `0x4b8605–0x4b8623` (file `0xb7a05`)
  to `0x402a18 → 0x4c0f33`, whose title uses group 109/index 0, `Well`.
  The queue saturates its count at 499. Other active records with `+5 !=0`
  have F and W cleared at `0x441e26–0x441e3f`; the following `0x2000`
  map-flag query may restore F. Each queued Well calls
  **`0x4018f2 → 0x46c738` with radius 2** at `0x441ed3–0x441ede`.
- **Coverage helper `0x46c738–0x46c876`, file `0x6bb38`:** forms inclusive
  `[x−r,x+r] × [y−r,y+r]`, clipping to zero and map width/height minus one.
  Its map index is `[0x7516c0]+x+162*y`. For every nonzero signed-word building
  ID from `0x780000+2*index`, it writes **W=1** at `0x46c868`.
  This is a square scan, including corners, not a road-distance or walker
  route. A footprint tile mapping to the same building ID can confer coverage;
  the helper does not require the house origin itself to be inside the square.
  It does not filter target type, state, population, employment or roads.

Thus construction purchase alone is insufficient evidence, but the inspected
service pass's Well eligibility is state `1` plus type `0x5c`. There is no
labor, road or walker requirement in this caller/helper chain. This does not
prove how a newly constructed record enters state 1, when the pass executes,
or that any retained city's houses were in range. Road access and immigration
may matter elsewhere; they were not investigated here.

## Well information is a separate predicate

The Well panel calls **`0x402810 → 0x46c877` with radius 2** at `0x4c0fbd–0x4c0fcb`.
This helper (file `0x6bc77`, ending `0x46c9fb`) scans the same clipped square,
but considers only positive building IDs with `B(i)+5 !=0`. It counts matched
map tiles, not unique households or occupants. For each such tile it tests
word-map flag **`0x2000`** at `0x7933c0+2*index`:

| Return | Instruction-backed condition | Panel resource and ENG file offset |
|---:|---|---|
| 0 | At least one matching tile lacks `0x2000` | 109/1, `0x12b3c`: citizens without fountain access can use wells |
| 1 | At least one matching tile; all have `0x2000` | 109/2, `0x12bb8`: Well redundant because served houses use a fountain |
| 2 | No matching tile | 109/3, `0x12c29`: no houses within service range |

The return branches and resource arguments are at `0x4c0fd1`, `0x4c1010`,
`0x4c1021`, `0x4c1060`, `0x4c10a7` (panel file `0xc0333`). The text's
word “houses” does not add an occupancy test to these instructions. Nor does
this panel predicate itself set W. The exact `0x2000` footprint query used to
set F was not expanded; its aggregation can differ from this per-tile check.

## Housing requirement and status handoff

The model's water requirement is read from **`0x527f14 + 0x50*modelIndex`**.
No runtime table values or a particular tent's requirement are inferred here.

- **Eligibility function `0x43f81d`**, file `0x3ec1d`, uses the current model
  index, adding one when its second argument is nonzero. Its water block at
  `0x43f905–0x43f98e` (file `0x3ed05`) allows F immediately; without F it
  returns zero for requirement `>=2`, or for requirement `==1` when W is zero.
  It continues to other requirements otherwise. Calls through `0x4010a0`
  at `0x43e0e2` and `0x43e10c` test current and next requirements and consume
  that return (`0x43e0d9–0x43e118`, file `0x3d4d9`). These are actual
  executable predicate relationships, **not evidence of their execution**.
  The remaining conditions, scheduling and eventual house mutation are outside
  this bounded mapping.
- **Inspection reason function `0x43fe83`**, file `0x3f283`, reached through
  `0x402f59` from the house information setup at `0x4b72a0`, independently
  checks the same fields. Current requirement 1 with F=W=0 writes reason 1
  (`0x43ffcb–0x440006`); current requirement 2 with F=0 writes reason 2
  (`0x440007–0x440030`). After the current checks, `0x4403c1–0x4403d8`
  advances the model row; corresponding next-row failures write reason 31
  and 32 at `0x4404ed` and `0x440517` (block file `0x3f88d`). Earlier
  desirability decisions and later service requirements can take precedence.
- **Normal house status rendering `0x4c75c6–0x4c7617`**, file `0xc69c6`,
  reads reason, adds 40, and passes group 127 and that index to
  `0x402e55 → 0x4a09bb`. This gives the precise resource correspondence:

| Reason | Group/index | ENG file offset | Meaning of displayed status |
|---:|---|---|---|
| 1 | 127/41 | `0x16158` | Will devolve: lacks even primitive water |
| 2 | 127/42 | `0x161b6` | Will devolve: lacks fountain water |
| 31 | 127/71 | `0x16f0b` | Cannot evolve: lacks even primitive water |
| 32 | 127/72 | `0x16f6d` | Cannot evolve: lacks fountain water |

The separate H2O display block `0x4c6376–0x4c64b5`, file `0xc5776`, also
reads F before W and compares the next model requirement. This corroborates
the two supplies' distinction; its display values do not prove receipt or
an executed evolution check. A Well can remove a basic-water failure while
leaving a fountain-water failure and other evolution requirements unresolved.

Resource resolution is anchored, not just string searching: the original
loader at `0x4a67ee–0x4a682b` (file `0xa5bee`) reads a 28-byte header,
8,000-byte index into `0x6bd4a0`, then text into `0x5c2f00`. Thus text starts
at ENG file `0x1f5c`; group entries are at `28+8*group` (109: `0x384`,
127: `0x414`). `0x49f13c–0x49f1be` (file `0x9e53c`) resolves group plus
entry by the stored offset and NUL separators; `0x4a09bb–0x4a09f2`
(file `0x9fdbb`) calls that resolver before rendering. Selected full strings
and hashes are retained in `strings.json`.

## One later visible consequence; unresolved boundaries

**After normal construction cancellation is resolved**, one useful ordinary
gameplay comparison is the same positively occupied house's readable needs
panel before and after a normally built Well covers its footprint. If its
initial status is 127/71 (primitive-water failure), the concrete consequence
to look for after a service update is replacement of that message by the
next actual requirement or status. Do not require evolution: W alone cannot
satisfy a fountain requirement or the other services. This is one conditional
observation, not a new gameplay gate or a prescription of control variants.

The smallest missing observations are: a current house panel with positive
occupants and exact needs text; the house/Well map coordinates and footprint
IDs if coverage is disputed; and one read-only observation of the service-pass
handoff to that house's W/F bytes if text and geometry disagree. The static
`+5` discriminator does not establish occupied housing. Service scheduling,
construction-to-active transition, model values for the actual house, the
map-query aggregation behind F, and eventual evolution remain unresolved.
No prior red marker, population count, constant or display string supplies
those missing observations. Input repair and Tier A promotion remain unclaimed.

Only this note is committed. Static byte/resource controls passed; no runtime
tests or build apply to this docs-only change. Exact Git identity, relevant
working diff, owned new-note patch and read-input hashes are in the run.
Evidence is below 10 MB and observed free disk remains above 6 GB.
`result.json` is written last. No box was created: ID/state/expiry/create/delete/
stop receipt are all null. After strict pull/push, ownership is released and
this single-task worker stops.
