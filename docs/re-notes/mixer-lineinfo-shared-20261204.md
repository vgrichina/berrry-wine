# mixerGetLineInfo allocated shared output: prerequisite stop

Run: `20261204-refill-1235-mixer-lineinfo-shared` (2026-12-04).

This bounded Windows 98 emulator API compatibility task targeted one supported
`mixerGetLineInfo` line, comparing ordinary guest memory with an actual
`HeapCreate(HEAP_SHARED)` / `HeapAlloc` allocation. Production remained read-only.
No new fixture was authored and no defect was established.

Existing coverage was inspected first. `test/test-audio-mixer.js` tests host mixer
routing using a fake audio context. `test/test-mixer-control-details.js` exercises
ANSI/Unicode mixer line selection and control contracts through injected WAT
wrappers in ordinary guest memory. Neither supplies the requested guarded,
public-x86, allocated-shared line-output comparison. The existing
`test/test-waveout-volume-shared-output.js` supplies a related allocation/ABI
fixture pattern, but tests a different API.

The original audio-mixer test passed all five reported checks on this checkout.
Its fake PCM/MIDI activity belongs to that unchanged prerequisite test; no game,
browser, real audio playback, or reference Wine run was used. The original
mixer-control-details test was terminated during its bounded native scope when
the disk guard sampled 6,441,742,336 bytes available on `/home`, below the required
6 GiB (6,442,450,944 bytes). Its log contained no completed assertions. Its runtime
result is **UNKNOWN**, not a mixer failure. The supervisor recorded SIGTERM,
`terminated: "disk low space"`, and `leaked: false`.

The owner instructed stopping at an unavailable prerequisite. Accordingly there
was no retry, shared-output query, production ownership claim, source edit,
fixture implementation, or build attempt after this stop. The mandatory locked
build and focused/original passing-test conditions for a code commit were not
met; this publication contains this independent documentation only. A future
attempt needs sufficient shared disk headroom and completed original tests
before authoring the fixture. Documented identity fields may use literals;
opaque line IDs, names, manufacturer/product IDs and driver versions must remain
agreement-only. No playback/clock route is needed for the eventual query.

Evidence contains both native receipts, original audio output, the empty
interrupted-controls log, relevant working-tree binary diff and post-stop source
hashes. The interrupted in-memory compiler module was not retained: its tested
module SHA is unknown. No current `build/` module is substituted for it. Source
hashes sampled after termination are inventory, not proof of exact loaded host
bytes. The local scope wrapper initially mishandled supervisor-owned descriptor
closure and then assigned the returned receipt object to `process.exitCode`;
these outer-wrapper errors are recorded separately and do not replace the child
receipts or convert the interrupted test into a pass.

Both native scopes closed; tracked process identities were checked absent and
slot locks released. Shared activity violated the free-space floor despite this
task adding only small text evidence; no global floor-compliance claim is made.
No source/media/module copies, workers, unrelated cleanup, deployment, or boxes
were used. Box ID, state, expiry, creation/deletion times and stop receipt are null.
