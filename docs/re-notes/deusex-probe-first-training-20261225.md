# Deus Ex demo: probe-first startup, 2026-12-25

The operator ordering is corrected and qualified. The one fresh current-main
guest attempt then stops before Training at **unimplemented `_isnan`**.
No production code changed. Training, ordinary gameplay/audio, normal Quit,
full retirement census, awaited actual `client.finish()` and normal whole
joins remain unproved.

Evidence: `scratch/runs/P1-deusex-probe-first-training-20261225/`.
This is emulated Win98 guest compatibility input, with no real-user input
capture or security research. The preceding
[date/time task](deusex-crt-date-20261225.md) and its failed caller remain
permanently closed; neither its endpoint nor its terminal worker was resumed.

## Correct first-command sequence

The fresh run-local client requires a local `transportProbe` command as its
first published-startup step. Its nonce comes from that namespace's new
`scope-plan.json`. The receipt is exclusively created, fsynced and read back
before Boot can reach the control queue. It records real TTY status, nonce,
PID/start/parent/UID, Node identity and a fresh client-session token.

The operator separately reads the persisted receipt and verifies the exact
live client identity before producing Boot. The client verifies the receipt's
exact bytes and SHA-256 again immediately before queue submission. Stale,
missing, refused, non-TTY, wrong-nonce, wrong-identity and wrong-session
receipts refuse before Chrome/game. Duplicate probe and Boot also refuse.

Twelve focused groups execute the actual client body and operator functions
with controlled TTY/queue inputs; the positive case proves receipt persistence
before queue submission. A deferred finish control proves the client still
awaits the actual queue client's `finish()` method. These are preparation
controls, not actual runtime finish or game acceptance.

In the real TTY runtime, client PID `389631`, start `206166611`, persisted its
positive receipt at `21:53:54.040Z`. The separate operator verification passed;
the client recorded acceptance at `21:54:00.608Z`, before browser Boot at
`21:54:00.640Z`. Receipt SHA-256:
`8f9174ce5c31dd64b09482508960ad00d254798f9fdb51cc168f2a827af15e41`.
The first browser command is Boot because the preceding probe is local.
The operator's emission ledger retains probe followed by Boot.

## Current-main original and blocker

The tested published source is `566db19f674984751cafbc576b3aa9d636bb31d0`.
Date/time APIs remain `acdba7a1e`; the authenticated clean module is
`ddca56e2d7e15b6787f5efb4032e02a5887b8e3a44af1fd43f72a2ad44235e43`.
The prior published compiler proof authenticates 167 actual source inputs
and eight frontend inputs. The pinned HTTP reader served this exact module;
guest Worker instantiation is logged. The post-launch binding/compiled
receipt was never reached and is explicitly absent.

Each maintained launcher gesture was followed by a personally inspected
full-browser image and an explicit review. Search found exactly one
`Deus Ex Demo` result, selection updated the toolbar, and ordinary Launch
logged `Launching deus_ex_demo.exe`. There were no guessed selectors,
automatic review receipts, private guest calls, clock/binding changes or
gameplay controls after failure.

At `21:55:00.210Z`, the actual browser console reports
`UNIMPLEMENTED API: _isnan`, followed by the guest Worker trap at runtime
EIP/previous EIP `0x10bed770`. The raw console events are retained in
`original-startup-failure.json`; they establish this startup dependency,
not an implementation contract or a requested fix. The maintained launch
readiness wait subsequently timed out without retry. Its already in-flight
read-only page polling continued until that timeout; this is not a claim of
zero endpoint traffic after the guest trap. No new operator command was sent
after identifying the failure. No Training image or audio/input outcome was earned.

## Preparation, closure and limits

Thirty-five unchanged run-local helpers match the previous qualified source
exactly, including the browser, maintained picker adapter, ordinary input,
16-field host/seven-alias census and final handler. Ten earlier proof records
are reused by exact source equality. The modified client is separately tested.
Identity-dependent admission/guardian checks passed; the selected namespace
parses all 49 scripts, 134 generated expressions and 22 shell delivery plans.
No duplicate unchanged native fixture ran.

Two earlier namespaces are preserved closed. Namespace one stopped before
source/module/media/native startup because this author missed an old run-ID
comparison. Its actual outer/launcher exits were 1, watchdog 0; both pipes
drained, 11 recorded PIDs were absent and all seven leases were released
before namespace two existed. Namespace two was LIGHT only: its authored
test mock omitted the `node:fs` alias and failed before admission. All tools
joined before the corrected third namespace. Neither consumed a guest run.
The third namespace contains the sole actual runtime; it is permanently closed.

Outer TTY session `53422`, native supervisor, client and launcher exited 1;
the finite watchdog exited 0. Both whole/controller streams reached EOF and
their gzip/fsync receipts verify. The controller required SIGKILL after its
bounded SIGTERM grace. Chrome's actual join is **UNKNOWN**, so normal whole
joins are **false**. The late operator stop identity check found the native
owner already absent and sent no signal. No stale endpoint was contacted.

Post-close audit verifies all 172 recorded runtime/preparation/helper PIDs
absent, all seven leases reacquired/released, and temporary workspace/base
removed. All 49 frozen callers, 7,839 Git source identities, 130 actual
runtime source/dependency reads, 227 served responses, 110 media pins plus
the Git control INI, module/compiler pins and 18 foreign dirty-file/diff
identities match. Three aggregate WAB1 responses are verified through the
unchanged maintained handler in memory, without HTTP or another runtime.
The initial audit's omitted aggregate-route handling is retained as a failed
audit; its corrected separate audit passes. The source freeze was released
only after these checks. All 278 passive samples and compressed streams verify.

Only this report is committed and published through strict pull/push; the
run-local correction and evidence remain ignored. No build was requested or
run for this documentation-only publication. No performance claim, media or
source copy, Python, deployment or test box was used. Box ID/state/expiry/stop
receipt are all null. Final publication and artifact hashes are in the run's
`publication.json`, `manifest.json` and last-written `result.json`.
