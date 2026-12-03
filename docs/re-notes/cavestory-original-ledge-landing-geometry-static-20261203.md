# Cave Story original ledge/landing geometry, 2026-12-03

**Missing input: a loaded-stage identity tied to the retained support/release
candidate4327→4328. No exact stage geometry or ordinary-key jump/landing segment
is justified from the scoped evidence.** The investigation stops before opening
PXM/PXA/PXE assets. No jump, safe landing, absent call or emulator defect is claimed.

Evidence: `scratch/runs/20261203-cavestory-original-ledge-landing-geometry-static/`.
This finite static audit serves original-game compatibility in the Windows98
WebAssembly emulator. It performs no game/browser/emulator/WASM/build/replay,
WARP, timing, Boat, download, media/module/snapshot copy, guest write, patch,
forced call, old-controller invocation, cleanup mutation or worker launch.

Read CLAUDE, current board, re-notes README, the base
[current execution](cave-story-current-execution-20261202.md), preparation,
[original eligibility](cavestory-original-jump-eligibility-static-20261203.md),
[support/release observation](cavestory-original-support-release-observation-20261203.md)
and [first approach loss](cavestory-first-approach-health-loss-observation-20261203.md).
The README index currently has no Cave Story entry; the required notes' base
execution links identify the base note. Only this new note changes in Git;
the base and index remain untouched under the assigned ownership restriction.

## Stage gate and retained geometry inputs

| Required input | Retained evidence | Limit |
| --- | --- | --- |
| Loaded stage / exact PXM | Support run's17-field observer schema,22 tuples, parked samples and command/ACK records | No stage identifier, map pointer/content or load filename retained by these reads. |
| Stage-load filename evidence | Support `guest.log.gz`,8,714 compressed /277,303 expanded bytes | Bounded scan finds no PXM/PXA/PXE/TSC filename record. This does not mean no asset was loaded. |
| Stage identity corroboration | Earlier improved-route player/enemy samples at4307 and4343; base note | Earlier samples also lack stage identity; “starting cave” and visible terrain descriptions do not establish an exact map basename at4328. |
| Candidate player | Sequence21 in4327→4328: x/y260790/294912, vx/vy797/0, HP2/recovery0 | Position/support are retained; tile collision extents and map cells are not. No pixel or tile conversion is assumed. |
| Candidate enemy geometry | Earlier enemy centers; later accepted contact from slot198 at4350→4351 | Neither is a simultaneous candidate-phase extent/direction/overlap-branch sample. No slot continuity or stationary enemy is assumed. |
| Solid/slope/hazard neighborhood and landing surface | Requires stage-matched PXM plus selected PXA and relevant PXE records | UNKNOWN; no asset selection, parsing, tile diagram or safety interval is fabricated. |

A435-file media inventory proves available bytes matched their pins. It does
not prove which stage the game selected. The support consumer schema is
`ESP,return,A,C,F,M,x,y,vx,vy,H,T,Q,J,G,HP,recovery`; none identifies a stage.
The static executable can describe loaders and collision consumers but cannot
supply the missing runtime stage selection from these player coordinates alone.
The existing22 tuples and candidate are preserved without repeating settled
jump/contact predicate analysis. No new tuple in4328→4329 remains an incomplete
observation, with no inference of an absent call or emulator defect.

## Exact missing input and stopping point

The first required input is **one already retained original loaded-stage
identifier or transition/load filename record valid at4327→4328, with enough
stage-table context to select its exact PXM, PXA and PXE**. A basename inferred
from screenshots, default startup, asset availability or unrelated later state
is insufficient. No other maps were scouted and no asset was opened.

Once stage identity is supplied, the remaining geometry work needs original
player tile-collision extents and matching enemy overlap extents/direction and
branch, plus candidate-phase enemy state or explicit uncertainty bounds. The
later slot198 contact record supplies its earlier documented actor/position,
not candidate-phase overlap geometry. This task does not request or run a new
route to acquire these inputs. It proposes no new key segment because the
required loaded-stage gate failed.

## Checks and closure

`node scratch/runs/20261203-cavestory-original-ledge-landing-geometry-static/inspect.cjs`
passes the original EXE SHA256 before/after:
`e02cc98f5914ec80abe2b6190cf158b889db08ae3fa3eb8074283495e8ad770b`,
1,478,656 bytes, PE base0x400000. It reads310 original bytes at bounded,
already identified consumer spans `0x417095..0x41715b` and
`0x417e40..0x417eb0` (exclusive ends), retaining their hex, offsets and hashes
in `audit.json`. These are original guest VAs, not emulator region bases.
No new collision classification is assigned from those spans. Retained
runtime identity is a reference, not a fresh runtime qualification.

The audit checks22 tuples, the17-field schema,196 matching command/ACK sequence
counts, candidate values, parked-field omissions and the bounded support-log
filename scan. A first local log read used a262,144-byte decompression cap,
smaller than the declared277,303-byte output, and failed. After reading the
gzip footer, a finite1,048,576-byte cap succeeded. This is a checker-bound error,
not a runtime failure or automatic-review rejection.

Evidence stays below1MB; fresh free-space checks enforce6GB before work.
No code changed, so no build or runtime test was performed. Exact Git identity,
relevant EXE diff, own-note patch, reference hashes and publication receipts
retain recovery provenance. Explicit own-note commit with the run ID is followed
immediately by strictSSH pull/push; artifact readbacks and `result.json` are
written last. The owned board watcher is stopped and ownership released.
Box ID/state/expiry/create/delete/stop receipt are all null. STOP.
