# Heroes III scoped Worker-session caller repair (2026-12-29)

The **new local caller passes the composed attachment/input/retirement controls**.
The immutable predecessor still reproduces `ReferenceError: workerSessions is not
defined` through the maintained CDP message dispatcher and its actual scoped
callback. No browser, native owner, emulator, game, lease or box was allocated by
this task. This is Windows 98 emulator guest compatibility/input orchestration,
not real input capture. No production emulator defect is established.

Evidence and the new caller are in
`scratch/runs/P1-heroes3-worker-session-callback-fix-20261229/`.
The [predecessor](heroes3-after-runtime-import-regression-20261229.md), original
83613 FAILED/CLOSED, all 109 returned files, ROOT's 51-PID/302-pin/lock/workspace
audit and archived box remain unchanged. No old endpoint was contacted, no
frozen caller was edited, and no guest attempt was retried.

## Exact repair and lifetime

`browser.cjs` is a new derivation of the v6 browser caller, not an edit to v6.
Its immutable predecessor browser SHA-256 is
`0707592242719de2fa8a74105763649f10072888f59fe211186b38e64c8bdfc7`.
The complete derivation is reproducible with `derive.cjs --check`.

The new `worker-sessions.cjs` installs the actual `cdp.event` callback **before**
`Target.setAutoAttach`. Its session map belongs to this one CDP connection and
page session. It records scalar session/target/URL/generation facts, rejects
conflicting and retired identities, and ignores foreign outer page sessions.
There are finite 128-session/256-event bounds; the former unbounded attachment
array is removed. Matching detach retires membership. Cleanup and transport
close/error clear maps/tombstones, unregister terminal listeners and remove the
callback; late events cannot repopulate it.

The launched binding selects exactly one actual guest Worker by its page link's
resolved URL **and** the Worker's own endpoint/slot observations. Numeric endpoint
identity comes from the maintained `WorkerLink` contract, not an invented string
schema. Page link/Worker/process/instance/native-instance/renderer identities and
the Worker's actual instance are weakly tokenized and compared around awaited
reads. Only scalar tokens leave those readers; WeakMaps do not retain guest
capabilities. No collection claim is made.

Before a key DOWN the caller checks the bound live Worker and actual renderer
keyboard source/process ownership. Ordinary public CDP key dispatch still enters
the maintained browser DOM bridge and renderer. Key UP preserves the renderer's
enqueue-time press ownership; it does not query a Worker that ordinary final
Quit may already have retired. The existing command validation still rejects
invalid key lists before any partial DOWN. The closed profiling/manual-edge
commands remain closed. The full RAW16host7alias/input checks, raw-before-assert
ordering and WeakRef-only retirement observation remain intact.

## What was actually exercised

`test-composed-callback.js` passes **33 focused groups** using the complete old
and new browser caller, maintained `tools/browser-startup-lifecycle.cjs:connect`,
maintained `WorkerLink` construction (without starting a Worker), and actual
`lib/browser-input.js` and `lib/renderer-input.js` methods. The transport delivers
JSON through the maintained WebSocket message listener into the caller's
registered callback. HTTP/server/process/DOM/WebSocket boundaries are authored
inert fixtures; no real socket, server, Chrome, Worker thread or guest starts.
The harness does not replace the callback or the CDP dispatcher.

The controls reproduce the predecessor exception; retain an attachment delivered
before auto-attach replies; distinguish same-URL foreign Workers; verify exact
key queue instance/process ownership for balanced O, Space, Enter and Escape;
and exercise matching detach and actual caller cleanup. They reject ambiguous,
missing and foreign Workers, session/target reuse, wrong slots, changed process,
page/native/Worker instances, equal-looking link replacements, and changes or
detach during asynchronous Worker reads before another DOWN. Transport terminal
and finite event bounds close the scope. A final balanced Space UP after actual
renderer process-input retirement and CDP detach produces no dead-owner queue
entry and makes **zero** subsequent Worker reads.

The same composed caller executes its unchanged complete retirement-audit and
quit branches against authored retired state. It preserves queue, held-key map
and physical-key object identity. `test-preserved-census.js` also passes the six
predecessor caller/census control groups, including refusal of each of the 16
retained host and seven renderer capabilities. Its static import-address check
normalizes only the relocated control path. Unaffected DOM-key, raw-failure,
finish, native and whole controls are referenced by SHA in `reused-controls.json`,
not rerun or relabeled as original-game acceptance.

`final-checks.json` records nine exit-0 checks under exact Node 24.18.1: six
syntax checks, exact derivation, composed controls and preserved census controls.
These `test-*.js` controls intentionally remain run-local because they depend on
retained predecessor material; no tracked test reads `scratch/runs`, and no
unit-tier discovery is claimed. Development fixture failures are retained in
attempt logs: missing CommonJS wrapper/location/crypto, cross-realm comparison,
uninitialized inert key state, relocated static import checks, and an incorrect
compatibility-module filename. They were local fixture/prepublication mistakes,
not additional guest attempts. Original stderr is gzip-verified and SHA-bound
in `predecessor-failure-binding.json`; the CommonJS harness wrapper adds one
line to the local reproduction stack, while original remains line 40:92.

## Publication, recovery and the next original

This is a documentation-only publication of an ignored caller/evidence change.
No production source edit/import or code commit was made during Cave/SimCity
source freezes, so this LIGHT task does not rebuild the shared runtime. The
existing P0 normal locked FULL remains the build reference. Physical modules
remain `b3c911ef…` / `60a735cd…`; both relevant working-tree and published runtime
diffs from predecessor publication `c0ffadeca` are zero. No gameplay, performance,
profiling, capture-cost or census campaign, music fetch, snapshot or cheat ran.

`RECOVERY.json`, `owned-new-files.patch`, `runtime-binary.diff`,
`source-binding.json` and `dependency-bindings.json` preserve exact recovery.
The owned new-file patch passes reverse application checking. Git is the
repository source archive; no source-tree archive, original-media copy or game
capture bundle was created. `result.json` is written last after publication.

`FUTURE-ENTRY.md` gives the concrete future bounded-queue browser entry and the
full 30+10+5 ordinary scenario/Sylvia/chest route. It requires a separate fresh
assignment, current source/module validation, new namespace/manifests/authority,
native controls and complete custody before an original. Its box, boot, expiry,
leases and READY are unset; nothing is staged or rebound to an archived box.
The absolute local immutable-controls fallback must be replaced with that future
namespace's `HEROES_CONTROLS=NEW/controls` at admitted packaging time.

**Scenario, movement, earned 1,000 gold, original audio/input, ordinary Quit,
BOTH original RAW phases, awaited actual original finish and normal whole closure
remain OPEN.** Local controls do not establish gameplay or original client.finish.
Worker box ID/state/expiry and stop receipt are all **null**. No API or box
lifecycle action was made. Ownership is released after result sealing; STOP.
