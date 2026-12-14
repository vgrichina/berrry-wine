# Named-object fixture repair 5772 (2026-12-14)

This changes only the named-event and named-semaphore blocks in
`test/test-thread-manager.js`, plus an isolated causal harness. It tests Windows
98 emulator kernel-object handle compatibility. No production change was needed
or made. There was no stale named-mutex block in this broad test to repair.

The original broad test failed at line 345, `OpenEvent finds the existing named
event`: actual handle 234881024 versus expected creator handle 917504. Current
`lib/thread-manager.js` SHA-256 is
`ead4ea6f86f9e0b4a3720f15ba832b689e23ae07c87a92e187f18267e19e5a86`.
Loading the exact `83c1dad8a^` manager in memory (SHA-256
`c9c6a6af648973b4ee42ed7f63d8ff1d7d17fb6faacee622ffcdf05008c6d928`)
reproduced the same assertion and values. The failure predates the 5760
pseudo-self-suspend fix.

Create, Open, and duplicate Create now retain their individually named handles.
Only duplicate Create results lose the private high-bit marker, matching the
existing `sync_created_handle` public bridge. Handles must be valid and distinct;
public operations must demonstrate one shared object. Auto/manual event tests
check original initial state and reset mode, Set/Reset/Wait through different
aliases, individual closure, double-close rejection, retained-reference
usability, final name removal, and fresh generations. Semaphore tests check
shared count, preserved original maximum despite replacement arguments, empty
waits, rejected nonpositive/overflow releases without count changes, typed
operations, individual closure, final name removal, and stale-generation
rejection. Case-sensitive lookup and cross-type collision assertions remain.

Every byte before `const namedEventTm` and from `const sharedNamespaceTm` onward
matches the original test. This includes all thread/suspend, multiple-wait,
namespace, and frozen 5348 continuation assertions. An exact in-memory reversion
of the owned fixture hunk reconstructs the original whole test and restores the
same old OpenEvent assertion on the unchanged current manager.

`node test/test-thread-manager-named-alias-5772.cjs` runs the actual repaired
fixture text against independent in-memory manager modules. Thirteen authored
variants must fail their specific semantic assertion: disconnected event and
semaphore aliases; closed aliases still valid for each type; early name deletion
and retained-reference leaks for each type; event state reset, auto-mode reset,
manual-mode reset; semaphore count reset and maximum reset. A fresh unchanged
manager passes before and after the controls. No production file or shared
require cache is mutated by the tracked harness.

The full broad test, causal harness, cross-process event/mutex/semaphore manager
tests, load-PE caller classifier/tree scan, 5760 suspend-count contracts,
named-event API, duplicate-handle API, handle-information local API, and Node 24
`flock /tmp/wine-build.lock bash tools/build.sh` passed. The existing
caller-independent test passed all seven expected outcomes.

Two requested existing bridge tests remain independently red and untouched:

| Test | Exact stale identity assertion |
| --- | --- |
| `test/test-named-semaphore.js:138` | duplicate CreateSemaphoreA expected 917504, actual 917505 |
| `test/test-open-mutex-w.js:135` | ANSI/Unicode OpenMutex expected 917504, actual 234881024 |

These are wider fixture blockers, not evidence that production should collapse
distinct references. No additional fixture files were claimed or repaired.
The requested wider focused gate is therefore not wholly green.

An initial authored closed-handle Wait assertion also failed: actual 0 versus
WAIT_FAILED. The manager explicitly retains immediate success for unknown
handles. The repair instead checks closed-reference invalidity through public
handle-information, typed mutation, and double-close operations. The exact
failed check is retained; no wait fallback or frozen validation work was changed.
An initial evidence script had an invalid execFileSync options argument before
any test started; the corrected script reproduced the original failure.

Evidence is `scratch/runs/named-object-fixture-20261214T5772/`. Native supervisors
bounded the focused commands and build with primary/cleanup epoch deadlines.
Their receipts and actual outer close/EOF records are retained. The
caller-independent intentional failing actor exits with one Worker whose JS
exit/terminate-Promise join was not observed. Its process scope closed and native
receipt reports no tracked leaks; this does not prove that missing Worker join
or a complete fork census. That closed scope was not retried. Other observed
Workers have exit and terminate-Promise join records; natural exits were joined
by a run-local observer after exit.

No PE, original-game, browser, or CLI guest process was run. Existing WAT API
bridge tests supplied public marker/alias evidence. The 5760 serial/parallel
positive evidence is historical support for the unchanged manager, not a new
5772 runtime qualification. Five retained Win98 oracle files remain hash-identical;
no Windows parity, CI, performance, or clean-module claim is made. No remote box
was created (box ID/state/expiry/stop receipt/watchdog all null).
