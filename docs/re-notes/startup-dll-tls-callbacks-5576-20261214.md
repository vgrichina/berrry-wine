# Startup DLL static TLS callbacks — authored 5576

This implements emulated Windows 98 guest compatibility. The independent
authored PE pair imports/exports an ordinary function and accesses its own
AddressOfIndex and FS TLS vector inside the callback. No OS binary, Wine run,
or new Windows reference answer was used. The retained Win98 TLS parser,
fixture and probe bytes are unchanged.

## Supported boundary

One startup-imported DLL with an entry point, static TLS data and a bounded,
terminated callback array; the main EXE has no TLS recipe. The checked loader
retains the original template and ordered callback VAs with the existing DLL
generation/slot recipe. Later changes to the guest source and callback array
do not change created-thread initialization. Characteristics and sparse image
restrictions remain. Callback-only/entryless and cross-module combinations
are explicitly outside this bounded path; callback targets must be in image.

Process attach invokes the TLS callback before this DLL's DllMain. Normal
created-thread attach/detach uses the existing pinned notification scheduler,
before public ThreadProc/completion respectively. The callback receives the
module, reason 1/2/3 and reserved zero in the existing stdcall frame. Its void
return does not publish or fail DllMain's BOOL initialization transaction.
Each callback independently holds its existing generation pin; restored
notifications additionally authenticate the target against the sealed recipe.
No thread-manager or guest-Worker source changes were needed.

This establishes no historical cross-DLL ordering, dynamic LoadLibrary TLS,
unload/process-detach expansion, abnormal termination semantics or Windows
parity. Extending ordering across DLLs/main-EXE TLS needs an exact real Windows
reference contract first. The native-primary profile-2 diagnostic still
authenticates DllMain's entry address, and fails closed for this extra callback
target; no continuous native profile coverage is claimed.

## Validation and controls

Evidence: `scratch/runs/startup-dll-tls-callbacks-20261214T5576/` (ignored).
Recovery: build with Node 24 and `flock /tmp/wine-build.lock bash tools/build.sh`;
generate both inputs with `test/helpers/startup-dll-tls-callbacks-5576.cjs`.
Run `node test/test-startup-dll-tls-callbacks-5576.cjs`; set
`TLS5576_NATIVE=1` for the actual guest Worker serial/parallel cases.

The initial checked-load baseline rejected the nonempty callback array before
implementation. Exact reversion recompiles only the old DLL-loader WAT through
the normal source closure/layout stamping and again rejects the final authored
fixture (checked `load_pe=4201229`, TID 1). The positive fixture covers TIDs
1..16, original template/zero fill, distinct writable blocks, callback module,
reason/reserved and stdcall continuation, ordinary exports, mixed ThreadProc
return/ExitThread DWORDs and detach before public joins.

One genuinely sleeping cooperative attach callback is captured and resumed in
a fresh instance: exact public suffix, full final memory and mutable globals
match, with once-only prefix/attach/detach counters. Invalid serialized target,
generation, owner, cursor and saved context are rejected. Live serial and
parallel CLI runs observe fifteen labelled actual guest Workers and their
exit/join events (the CLI primary remains cooperative).

Causal controls fail on lost, duplicated and skipped callbacks, erroneous BOOL
treatment of a void callback, wrong slot/template/zero fill and premature
completion. The skipped control initially had an overly specific host-side
expected-error regex; its actual guest failure was attach-before-entry/template,
and the separate adjudication preserves both the original report and failure.

Focused 5516 initial-EXE TLS, 5548 startup-DLL data, 5504 callback snapshots,
DLL completion/lifecycle/import graph, native-primary load/state/snapshot,
snapshot codec/refusal allowlist, TLS lifetime/native-fixture integrity and
checked-load callers all pass. The required Node-24 locked full build passes.
These are shared-tree checks with foreign WIP present, not clean-module or CI
claims. The evidence pins the tested module, relevant Git diffs and source
hashes. One early parallel authored run timed out because the fixture used a
racy shared readiness counter; that closed run remains failed. The corrected
fixture uses per-thread readiness flags. Other early harness assertion/reporting
errors and lock misses remain recorded; none is silently promoted to passing.
