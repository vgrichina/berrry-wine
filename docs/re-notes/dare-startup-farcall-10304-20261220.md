# Dare to Dream Part I startup repair, 2026-12-20

Evidence: `scratch/runs/dare-startup-farcall-10304-20261220/`.
This bounded worker investigates original Win98 compatibility only. The original
34-file distribution, genuine Microsoft VBRUN100 and setup-created INI from
[10288](dare-first-play-10288-20261220.md) are consumed in place unchanged.
There was no download, duplicate extraction, authored configuration, Wine run,
guest patch or direct D2D payload launch. Every game scope starts DARE2DRM.EXE
and clicks its documented top option through ordinary renderer input.

## Actual cause of the far-call failure

The original batch-177 failure is not an invalid-selector implementation bug.
The VBRUN100 private dispatcher (NE segment 83:00c2/00fe) calls its segment
78:0036 far-pointer helper, then invokes a control callback. The helper loads
DX from the incoming far argument's selector; AX is the word at that address.
Thus AX=DX=0 at the final call was already a null input selector, not evidence
that the helper should manufacture a nonzero pointer.

Maintained `--trace-win16` previously dropped child task records through the
Win32 worker logger. The repaired optional fixed-size record collector exposes
those existing synchronous records without adding guest reads or callbacks.
`api-20306` identifies GlobalAlloc(0x4aa), GlobalSize -> 0x4c0, LocalInit and
LocalAlloc calls building a VB control heap in a pooled global allocation.
Later LocalAlloc grows that segment beyond its backing run. The old code only
raised its descriptor limit and zeroed the newly exposed bytes; it never
acquired the neighboring memory.

`dispatch-20310` uses maintained bounded read-only EIP detail/dumps during the
fatal batch. The control object initially starts `5c 07 0e 00 ...`, points at
its valid model and dispatches successfully (helper AX=0x14, DX=0x3ff). Between
calls its bytes become `04 04 04 04 08 88 88 88 ...`: bitmap pixels. The API
trace shows the adjacent bitmap GlobalAlloc / _LREAD / CreateDIBitmap / free
sequence. The subsequent internal request is message 0x1007, parameter 5,
with the overwritten object's first word 0x0404. That addresses a null model
entry and the far-call check rejects it. These addresses/selectors describe
this retained run only; no code depends on them. No missing library or
external callback export is established at this boundary.

The production fix acquires a new pooled run before local-heap growth,
copies the old backing, swaps descriptor entries to retain the selector,
frees the old run, and refreshes the issuing instance's DS/ES caches. LocalInit,
LocalAlloc and LocalReAlloc use that operation. Allocation failure returns
failure before changing the heap boundary. Existing far-transfer validation
is unchanged.

`test/test-win16-local-pool-growth.js` creates an authored NE using real public
KERNEL imports and the production Wasm. Its baseline RED shows LocalAlloc
zeroing an adjacent live GlobalAlloc block. Fixed cases cover growth from
LocalAlloc and LocalInit, a second growth through LocalReAlloc, stable local
handles, preserved data/neighbor ranges, DS/ES and Pascal stack integrity.
The existing default-stack heap, module-query and far-fault checks are neighbors.
The far-fault test's stale mock now supplies bindEventTree and initializes a
main import context before constructing detached imports; its ISA assertions
are unchanged.

## Next demonstrated startup blocker

With that repair, `play-20311` passes the old site, creates further controls and
opens the real `musdat03.mid` sequencer (2290 notes), then stops at batch 182.
`next-api-20314` identifies the actual unimplemented import as USER.406
CreateCursor, with genuine far AND/XOR planes and a 32x32 cursor.

The new 18-byte Pascal bridge converts its two far pointers and five WORDs
and calls the existing CreateCursor backend. The backend owns copied planes,
publication and private cursor destruction; no placeholder handle is returned.
`test/test-win16-create-cursor.js` is baseline RED at the real missing import,
then GREEN for copied planes after caller reuse, actual pixel/hotspot
publication, deselect/destroy/recreate, and preserved DS/SS/stack. Existing
native cursor publication and MCI tests cover adjacent behavior. The published
10288 MCIExecute/default-filename fix is preserved.

## Process and recovery notes

Every scope uses fresh maintained native supervision and a weighted emulator
slot, verifies media/compiler-input/module identities, and bounds aggregate
output to 5 MiB. Fatal scopes close and their endpoints are not reused.
`origin-20304` ended through host Quit after an early diagnostic breakpoint
perturbed startup; it is not natural guest exit. The other initial scopes
record guest failure 1 even when supervisor exit is 0. The entry-observer
helper scope captures only its first four hits; it does not claim to record
the final helper argument. Batch 177 executes with loop batch 176, so tracing
starting at 177 misses it. The original investigation's selected traces remain
retained unchanged.

Recovery uses the same original/runtime/setup output paths in `launch.cjs`;
rebuild the recorded shared compiler inputs with tools/build.sh. No source
snapshot, custom module or module copy is retained. Scope identity files and
patches include relevant foreign WIP identities without claiming ownership.
Final validation, original-game outcome, publication and closure are recorded
in the run's result.json, written last. No box was created; box ID/state/expiry/
stop receipt are all null.

## Observed original play and natural Quit

On the final canonical module `9e3e34454ff9cf405d79c2689737980b502113f671125a99b3172c1ec83ffb11`,
`play-20315` launches the documented wrapper, clicks its top option and New Game,
and reaches Dank Alley. Ordinary double-click takes the underwear; Inventory
lists it, shows its description and selects it. Navigation reaches Bouf's,
West Street Corner, Parking Lot and Pier 69. The pier interaction flops the
herring onto the pier; another double-click takes it, and Inventory lists and
selects Herring. Returning to Bouf's bar and using it on the upstairs door
produces the guest's fish-in-lock success message and a visibly open doorway
(`fish-door-consequence.png`). A further double-click enters Bouf's Garage
(`repair-shop.png`). This is an observed item/inventory/puzzle/world consequence,
not just a healthy window or audio result. The balloon and subsequent jar/sewer
puzzle were not completed in this bounded route.

The Remote's EXIT button opens “Do you really want to quit?”; ordinary Yes
input leads to `[Exit] code=0`, thread 1 exited, final batch count 3244. The
step request loses its socket because the guest finishes, not because host
Quit was issued. Native supervision records child exit 0, no termination,
`leaked:false`, and no disk trigger. No stale endpoint is contacted afterward.
The run lasted 04:47:58–04:54:42 UTC. Its sampled disk minimum was 1503948800 B,
above the unchanged 1500000000 B floor.

Final full Node 24 locked build (`WINE_SKIP_COMBINED_WAT=1`) passes in
`build-6.log`; all 20 corrected normal/compatibility-module and JS focused
checks pass in `focused4.log`/`focused.json`. The three new tests are discovered
in the unit tier. Earlier failed builds, stale-mock failures and corrected test
expectations remain recorded; they are not passing validation claims.
