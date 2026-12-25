# Cave Story browser restore pending await

The actual hang was the final boundary release:
`ctx._audioGraphSnapshot.releaseContext()` awaited native
`AudioContext.resume()` on a newly rebuilt, suspended context in a document
without user activation. Chromium kept that Promise pending until a trusted
input gesture. All sixteen host-part restore callbacks, memory/global checks,
main/child state checks, transaction commit/finish and registry release had
already returned. The worklet module loaded in 61 ms and all five snapshot
replies returned. Neither worklets nor a particular preceding await were
inferred to be the cause.

The fresh diagnostic on published `a907613c1` is permanently failed: the
60-second abort recorded the same pending final-release/native-resume chain,
with boundary custody held; the unchanged 120-second readiness deadline then
failed. No guest input was sent. Its browser actually joined with exit zero,
both pipes ended, all seven leases closed, all 216 recorded PIDs were absent,
and an independent scope census was empty. These closure results do not turn
the failed restore into a success. The earlier P1 failed run remains failed too.

The repair, published as `08119266d`, changes `lib/host-audio.js`. A suspended
context that has never been observed running and whose document has never been
activated stays owned by the existing gesture unlock listener and context
resume watcher. Final release does not issue an uncancellable native request
in that state. Its saved running intent remains exact through subsequent
snapshot boundaries and whole audio digests. A trusted gesture starts the
restored graph normally. Contexts already observed running or documents already
activated retain the awaited native resume and its error/custody behavior.
Shutdown removes the listener; existing context identity checks reject stale
resume reactions. No snapshot schema, aliases, holders, fingerprints, digest
fields, restore stages, refusal rules or readiness deadlines changed.

An authored Chromium control reproduced the native pending request without
activation and its completion on trusted click. With the repair, release returns
while the graph is suspended, a trusted click starts it, and shutdown closes
its context and removes unlock listeners. CDP evaluation explicitly uses
`userGesture:false`; an initial Playwright evaluation control granted
activation, and a legacy autoplay-policy control did not constrain WebAudio.
Those fixture failures are retained, not counted as production failures.

The new unit regression fails against published baseline source and passes nine
production-boundary/audio controls: activation deferral, repeated boundary
intent, activated pending resume and abort custody, previously running contexts,
native failure identity, teardown before activation, late old-context reaction,
explicit suspension/shutdown, and exact whole audio digests. Existing audio
clock identity (19 cases), browser owner, thread settle and browser release
suites pass. The new `.js` test is discovered in the unit tier. Twelve earlier
run-owned participant/restore controls additionally cover delayed rollback and
verification before release. NORMAL locked FULL passed after an anchored
callback-lifetime review; its initial missing-review gate failure is retained.
The source author made the change, tested it and immediately strict-pulled and
pushed the explicit owned paths.

The fresh original on published `08119266d` returned restore before any input.
All sixteen host parts, all memory pages including zero pages, mutable globals,
main/child state and the unchanged schema `1cca7c12b4b7d2ef` verified. Before
input, the guest exactly matched the seed: stage 13, HP 3, counter 3238,
x160/y128, zero velocity and no pending input. The tracer had no pending calls,
overflow or observer errors and was removed before continuation.

Ordinary unfreeze and a trusted F1 input continued the restored guest. Audio
advanced from suspended/time zero to running with nonzero mixed samples;
movement, jumps and return to the starting platform worked at HP 3. This is
local Start Point gameplay only. First Cave, Gunsmith, Polar Star, armed audio
and combat remain **unmet**. The original had already quit when ROOT's later
route steer arrived; its closed endpoint was never contacted again.

The actual Escape Quit prompt was personally viewed, then a second ordinary
Escape exited the guest. Full retirement checked sixteen distinct host holders,
seven aliases, pending input, five held input owners and all five physical keys.
Every holder/alias was absent with zero memory and no native instance; input
was empty/released, normal runtime retirement completed without forcing, and
actual `client.finish()` was awaited. Native/client/browser/outer exits were
zero, the browser had an actual wait and both pipe EOFs, queue Quit was
acknowledged and gzip/EOF/fsync completed. All seven leases closed and the
workspace disappeared. Independent closure found all 241 recorded PIDs absent
and no scope processes. Final pins verified all 7,836 published Git entries,
445 media pins, exact seed/module and the unchanged seventeen foreign files
and their binary diff. No own resource guard fired; minimum available RAM was
3,279,667,200 bytes. There was no later original retry.

A connected authored browser continuation run timed out at its caller's finite
120-second bound after capture/continuation passed; no original launched in
that scope. Its 257 recorded PIDs joined/vanished and the independent census
was empty. A separate caller omitted its expected transport nonce file: the
boot guard rejected that scope before Chrome/original creation, then all 187
recorded PIDs vanished. Both failures remain failed. An initial census matched
its own shell argument and was corrected with actual ancestor exclusion; the
failed check is retained. The successful original used a new nonce/expected
file and a new scope, without extending any active original deadline.

A fresh published-baseline authored fixture completed injected-fault rollback,
full restore and exact continuation. Its driver differs from the original
failed suite's Node preload, so it is not treated as conclusive non-regression
proof. An instrumented candidate completed every runtime assertion, but its
watchdog fired during browser cleanup; that scope also remains failed despite
its zero exit status.

Fresh final continuation and custody fixtures both passed every original
assertion within the unchanged 120-second runtime bound, then closed normally
under an independent finite cleanup watchdog. They retain explicit published
Node helper Git OIDs, browser HTTP/source pins and the canonical module. Actual
function instrumentation preserves participant Promises. Both prove injected
restore failure with verified 16-part rollback, full restore and exact
main/child continuation, memory, globals and host state. No readiness deadline,
state fingerprint or pending-writer requirement was relaxed. The structural
browser-owner unit also passed against the pinned canonical module.

The final independent audit found all 1,363 distinct recorded process IDs
absent across 397 retained native receipts, no leaked scope processes and zero
independent census matches. The original's separate 241-PID audit and normal
whole-client finish remain the actual original completion evidence. Production
files still match published 08119266d. Evidence includes
final-independent-closure.json, evidence-manifest.json and each scope's
unaltered result and terminal receipts.

Evidence is ignored under
`scratch/runs/P2-cave-restore-pending-await-20261225/`. The retained seed remains
2,951,320 bytes, SHA-256
`96017daa0254dcdfa26f805cad592accc98cde25d339e9f76d87d0896fa95ec6`.
Originals use the canonical `e12cc98a` module only after matching actual compiler
inputs, pure published Git/HTTP pins, actual maintained leases and guardian
chain checks. The physical shared WIP module is not original-run authority.
Guest inspection and input serve Windows 98 emulator compatibility. There is
no benchmark, capture-cost or whole P1 claim.

ROOT's preadmission handoff reserved code/tests to 14:15Z, original runtime to
14:45Z, cleanup to 14:50Z and whole completion to 15:00Z. No active original
window was extended. No external box was created: box ID, state, expiry and
stop receipt are all null.
