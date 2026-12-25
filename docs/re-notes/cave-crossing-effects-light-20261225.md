# Cave Story: dominant dx_trace crossing and a bounded memory-only proof

The retained **COMPLETE** bank-reader cost census identifies `dx_trace` as
the dominant named crossing: **8,730 of 9,043 host callbacks (96.54%)**.
Its ordinary surface-bookkeeping branches can preserve every guest-memory
byte while changing real HOST state. A private, per-call memory-preservation
capability could remove their redundant **return** scan. The callback must
still execute; it is stateful and must not be declared readonly or empty.

**No maintained implementation is made.** Both required integration files,
`lib/host-imports.js` and `tools/perf-original-observer.cjs`, contain foreign
WIP and were explicitly excluded by this task. The precise edit and its
conditions are below. The retained census has no argument histogram or
per-instance callback identities: **the frequency of the eligible subset is
UNKNOWN**. In particular, 8,730 is not a count of safely removable scans.
This establishes a concrete proof boundary at the frequent named crossing,
not an authenticated new capability for the historical Cave run.

Evidence: `scratch/runs/P1-P2-cave-crossing-effects-light-20261225/`.
This is Windows 98 emulator guest/API compatibility and exact-state capture
engineering. The controls use two authored 64 KiB banks and published callback
definitions, without a game, Chrome, full512 fixture, WARP, new cost scope or
benchmark. No real-user capture, guest patch or protected-cryptography work.

## Complete census and source identity

`census-analysis.json` reads the terminal row of the unchanged retained
`P2-cave-exact-reader-bank-backend-20261223/cost/capture/cave_story_en/original/observer-cost.jsonl`.
It verifies complete=true, 59,107 bytes, 455 rows, 99 distinct phase/name
records, zero throws and agreement with that run's `cost-analysis.json`.
Intermediate powers-of-two rows are cumulative diagnostics and are not added.

| Terminal host-body name | Calls |
| --- | ---: |
| `dx_trace` | 8,730 |
| `get_ticks` | 98 |
| `get_window_rect` | 61 |
| Every other name combined | 154 |

The reader remains **59,229 calls / 174.074552032 seconds**. The previously
published representative full-window reader estimate is **2,853.063194
seconds**, above unchanged ORIGINAL2400. Host/export/coverage regions contain
nested work and are not added or attributed as exclusive reader cost.
The observer's 9,043 host callbacks are distinct from the verifier's 9,023
guest-import crossings. [The complete bank-reader diagnostic](cave-exact-reader-bank-backend-20261223.md)
remains the timing evidence; [whole-shadow](cave-whole-shadow-reader-20261223.md)
is separate, and the [disk-stopped parallel cost](cave-parallel-full-reader-20261223.md)
remains permanently closed. [Grouped exact comparisons](cave-exact-scan-light-20261225.md)
in `320b42c8e` are reused unchanged and remain unmeasured.

The reviewed source base is `6cb73f92b945b537236c3d77c20f9d7b140c65a8`.
`source-pins.json` records exact published digests for 18 relevant files.
The retained input explicitly selects batch clock, normal audio/rendering and
the same production gameplay window. It does not request trace-dx, trace-host,
frame statistics, gameplay-bench, frozen capture or Worker threads. Those
flags help identify the route but do not grant callback authority.

Published `tools/perf-original-observer.cjs:24-35` recognizes only the exact
live empty MIDI service, maintained CLI key-down query and empty API-exit
definition. Its private `importOwners` unwraps only its own coercing adapter.
`dx_trace` is not covered. The physical empty-log candidate is foreign,
unpublished WIP; [its prior actual-case rejection](cave-empty-log-capture-20261223.md)
is preserved. The maintained Wasm analyzer refuses imported callbacks,
including reentrant host writes; export names and static WAT effects cannot
establish this JavaScript callback's memory-preservation proof.

## Actual callback effects and the smallest safe interval

Published `lib/host-imports.js:2679` defines the default core callback. Its
`_noteDxSurfaceTraffic` at line1483 has these exact effects:

| Kind | Actual effects relevant to the proposed proof |
| --- | --- |
| 1, 2, 13 | Add the numeric destination slot to a private Set. |
| 3, 6, 11, 12, 14 | Also add the numeric related/source slot. |
| 21, DDSurface allocation | Add the slot; increment private allocation sequence; store its numeric generation in a private Map. |
| 31, final wrapper at line5051 | Replace private owed-present request with a new object containing three numeric fields, or null; return without forwarding. |
| 5 | Update presentation state, read the guest surface table and call renderer/frame/startup hooks. Excluded. |
| 22 | Call the live `host.gdi_surface_delete`, then retire bookkeeping. Excluded. |
| 30 | Call live `globalThis.WinePerf.pacedFrame` if present. Excluded. |

For the listed 1/2/3/6/11/12/13/14 branches, inspection of every reachable
statement shows no memory read, typed-array store, Wasm call, renderer call,
external callback or allocation-sequence coercion. Their Set operations use
only scalar arguments. Kind31 similarly constructs its own scalar request;
it does not mutate an existing borrowed request or source-buffer view.
These proofs assume the ordinary maintained JavaScript intrinsics, as the
existing observer does. They are not permissions for arbitrary replacements.

The Maps/Sets are private lexical objects. `gdi.dxPresentState.save()` at
line5097 exposes copies of their entries, not the containers. The actual
`dx-present` HOST registration in `lib/snapshot/host-parts.js:380` saves
live slots, allocation generations, sequence and related presenter state.
These effects must remain intact. Kind31 also changes the private request
used by later uploads; a memory-only proof neither drops it nor grants a
new HOST/schema omission. The existing observer still checks complete
endpoint HOST/schema/META/future input state.

**Restoration is a material alias condition.** `dxPresentState.restore()`
assigns `s.allocationSequence` directly. An object there makes kind21's `++`
invoke `valueOf`, which can write guest memory. Thus kind21 needs a live
numeric private-scalar check before each call, or must be excluded. In the
control, the first poisoned call writes memory and gets the full return scan;
it normalizes the sequence to a number, so the second call can qualify.
A construction-time answer or cached eligibility would be wrong.

The actual CLI adds another callback at `test/run.js:3674`. It can invoke
gameplay-bench, mutate `dxPresent.dirty`, collect statistics, charge pacing
state and invoke the trace-window gate before forwarding. It is not the
factory callback, and a forwarding closure cannot inherit the factory proof.
For the normal route, the additional proof must be issued at that exact
definition: no benchmark callback, FRAME_STATS=false, zero pause, and the
maintained scalar trace-window path. The borrowed `DX_LOCK_PAUSE.ms` must be
an own numeric data property equal to zero; an accessor can write on every
call. `dxPresent.dirty` must be the actual owner-created plain object's own
writable boolean data property; a setter can write on kind2/6. Inspecting
arbitrary supplied objects or Proxies is not a substitute for their private
construction identity. Frozen present-recorder wrappers, cooperative/thread
forwarders, tracers, proxies, bound functions and replacements need their own
proof and remain excluded here. No historical per-instance identity proof
is inferred from the census's name.

The exact redundant interval is **after a complete import-entry coverage scan
and its immediately consuming observed call, through that proven synchronous
callback's normal return**. `C.observer` already requires the same memory
buffer/length and unchanged crossing epoch, and reads all instance globals
afresh. Reentry changes the epoch; throws take the full reader. A proven
unchanged return leaves the same complete private bank state available to
`coverageAfter()`. Entry scanning, input arguments/results, every crossing,
memory outside known regions, zero banks, all globals and complete coverage
remain required. This is not a range, dirty hint or permission to skip entry.

## Small controls using actual callbacks and observer functions

`callback-controls.cjs` runs **847 assertions: 23 paired controls and seven
deliberately incorrect grant controls** on 131,072 bytes, two actual Wasm
instances and every mutable i32/i64/f32/f64 global. It loads the full published
host factory in memory, a real 8×8 renderer, the unchanged maintained block
reader and `tools/perf-compressed-endpoint-consumer.cjs` observer. Foreign
host/crossbuild JavaScript is read from the pinned Git commit; no source tree
is copied and no held WIP is executed or adopted.

The actual CLI wrapper and ORIGINAL `absorb`/`diff` function bodies are
evaluated from exact, hashed source slices, with explicit fixture bindings.
The fixture uses the adapter's native-instance shim architecture: coverage
before import, the actual observed import, then `coverageAfter`; exports have
the corresponding diff/absorb pair. This exercises the complete maintained
input-coverage grammar without generating a WARP or running `test/run.js`.
It does **not** instantiate the complete production adapter or validate an
ORIGINAL/snapshot/independent-recording source-authority receipt. The run-local
WeakMap is a proof-harness issuer, not a maintained runtime capability.

The positive kind11 control really changes HOST live slots to `[1,2]`.
Each of the ten guarded kind arms and the direct factory arm has 12→10
actual scans over two callbacks. Complete endpoints, crossing hashes,
fresh globals, actual saved DirectDraw state, the full-byte oracle and
input-coverage hashes match the fully scanning baseline. No time is measured.

Forwarders, Proxy/bound callbacks, raw final-byte writers, a sibling-instance
write/read/revert, throwing callbacks and borrowed dirty/pause accessors keep
full scans. The sibling control retains 16 crossing events and the transient
write despite an unchanged final byte. Poisoned allocation state keeps the
first scan and permits only the second, now numeric, call. Kind5's real frame
hook, kind22's live delete callback and kind30's live pacing hook each actually
write the final byte and are excluded.

Seven deliberately invalid name-only grants cover those writes and the
borrowed-state cases. Each gives a **different intermediate crossing hash and
different complete input-coverage hash while final endpoints remain equal**.
This is a concrete negative control against treating stateful `dx_trace` as
readonly, checking only endpoints, or trusting its name/forwarder.

Three initial authored-control assertions failed and their finite Node scopes
are retained: a HOST-slot assertion incorrectly included the throw arm; the
poisoned-sequence expectation incorrectly required permanent refusal after
normalization; and the deletion negative initially supplied an out-of-range
slot. Corrected controls pass. None was an emulator/game/endpoint attempt.
The additional coverage and incorrect-grant controls were then added and pass.

## Exact blocked edit and remaining evidence

The smallest maintained change needs these specific edits, after ownership
and foreign WIP are resolved:

1. In `lib/host-imports.js`, at the default dx callback and final kind31
   wrapper definitions, issue a private function-identity capability for only
   the inspected memory-preserving branches. Keep both underlying identities
   and tracing replacements distinct. For kind21, inspect the actual private
   allocation scalar on every call; initially omitting kind21 is also sound.
   Export a query only, with no public declaration/registration operation.
2. At the actual `test/run.js` CLI wrapper definition, issue a separate
   definition-owned capability after proving its reachable branch and the
   owner-created borrowed objects above. Do not copy the core's membership
   onto the existing closure. A helper extraction must own the relevant
   construction and trace-gate behavior, not accept an arbitrary purportedly
   transparent callback or caller-supplied proof predicate. Do not grant the
   additional frozen/present-recorder or worker wrappers.
3. In `tools/perf-original-observer.cjs`, resolve only its existing private
   coercing-wrapper owner, then ask for this separate live memory-only
   capability. In `tools/perf-compressed-endpoint-consumer.cjs`, give the
   capability an explicit memory-preservation channel rather than declaring
   the stateful callback readonly. Preserve the existing epoch, buffer/length,
   trap and fresh-global guards and the one-use coverage handshake.
4. Add a focused discovered `test-*.js` exercising the actual maintained
   issuer/CLI/adapter path, including the seven incorrect-grant controls and
   all retained HOST/schema/inputCoverage behavior. Its ordinary locked
   physical FULL and focused tests must pass before any code commit. The
   run-local issuer and source-slice harness cannot replace this integration.

`lib/host-imports.js` and `tools/perf-original-observer.cjs` are the exact
blocked edits, not a missing backend or a reason to modify their foreign WIP.
No maintained helper was added unused, and no existing readonly/empty-service
proof was widened. Protected foreign files retain their exact bytes and
binary diffs. The report alone is committed, with evidence/refchecks; no new
physical FULL is required or claimed for this documentation-only change.

Even after implementation, the maintained private issuer must establish the
actual final callback identity and live branch before a scan is omitted.
The retained complete census cannot quantify eligible-kind frequency; no
capture admission follows from the named total or these operation counts.
There is no timing/game gain, new module, cost retry, changed 2400-second
bound, full-capture claim or deployment. Box ID/state/expiry/stop receipt are
all null. ROOT guardian3370277/start201240116, expiry11:12:42.043Z, and the
daily watchdog are left untouched.
