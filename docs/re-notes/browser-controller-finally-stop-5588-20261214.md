# Browser controller failure: Stop barrier (5588, 2026-12-14)

This changes browser harness cleanup for an emulated Windows 98 guest. It
does not intercept the real user's system input. No original game, OS binary,
Wine reference or Windows oracle was used.

The sealed 5580 run-only controller asserted a 640-pixel presentation canvas
against an actual 937×739 canvas in fit mode, before its serve gesture. Its
`stopHosts()` call followed the controller on the success path. The assertion
therefore reached `browser.close()` without that call. Recorded browser/native
exit, both EOFs and PID absence were physical closure, with Stop/memory ACK
unknown. That closed run and endpoint were only read; nothing here continues,
requalifies or repairs its game route or coordinate mapping.

`tools/browser-guest-cleanup.cjs` exports `cleanupBrowserGuests({page, owned,
deadline, budgetMs})`. `owned` is an explicit caller-created JSHandle to
`{hosts: [], requested: new WeakSet()}`. Adopt each host before its `init()`;
the helper never discovers hosts through a global shell or calls stop-all.
Only include hosts owned by this controller and document. Invoke the barrier
before page/context/browser closure. The deadline is absolute epoch milliseconds
inside the caller's already-declared outer cleanup deadline; the helper takes
at most 12 seconds by default. `tools/web-input-probe.js:withProbeCleanup`
reserves three seconds of that outer deadline for browser closure.

The helper requests ordinary `stop()` once per live owned host, without
`releaseNow` or synthetic pagehide. It joins available `whenStopped()` and
production guest-runtime retirement promises, including retirement started by
a Stop that subsequently throws, then observes the host's actual memory and
instance references becoming null. Its first page reply retains Stop dispatch
separately from the later retirement/memory result. A lost page or transport,
expired deadline, failed retirement or retained memory fails closed. A known
dead page is never contacted to manufacture an acknowledgement. Missing
`whenStopped` is reported as unavailable; it does not prevent observing the
production runtime promise and memory release. Memory release means the
document's ownership references were released, with no GC claim.

The maintained manual-launch path in `tools/web-input-probe.js` installs the
owned registry before launching, including partial-init hosts and hosts later
unregistered by the shell. Its controller wrapper runs the barrier after success
or error, records its scalar receipt, then closes the browser and joins actual
child close and both pipe EOFs. Primary error identity survives successful
cleanup; multiple failures retain their original errors in an AggregateError.
Graceful-browser-close failure remains an error even if physical kill fallback
finishes. Destroying pipes is no longer treated as EOF. The probe declares a
90-second primary scope plus 20-second cleanup horizon before launch; its outer
supervisor still owns primary enforcement. Auto-launch can precede registry
installation: ownership is unavailable in that mode, so cleanup reports unknown
and fails instead of stopping globally. No auto-launch acceptance is claimed.

`test/test-browser-guest-cleanup.cjs` contains a newly authored tiny PE: increment
a private counter, Sleep(10), repeat. The real production browser/host and
guest Worker run it. The test serves no original game or OS binary. The
maintained controller seam is exercised directly. RED uses the old success-only
ordering. Exact reversion compiles the current consumer in memory, replacing
only its primary-error catch with close-and-rethrow, restoring that bypass;
the exact replacement and both source hashes are retained. The shared source
is never reverted. Authored controller AssertionErrors are raised after live
Worker startup; scalar receipts, production WorkerLink CPU/legacy termination
joins, independent browser Worker destruction, page close and actual browser
exit/EOF establish the order. The initial RED/reversion controls intentionally
have zero Stop requests before physical closure and make no memory ACK claim.

Default test invocation runs finite synthetic controls. Live invocation also
requires `--live`, `BROWSER_CLEANUP_OUT`, `BROWSER_CLEANUP_PRIMARY`, and
`BROWSER_CLEANUP_DEADLINE`, under caller-owned native supervision and an admitted
emulator lock. Use `--cases=red,controller-error,success`,
`--cases=preguest-failure,already-stopped,primary-cancel`, and
`--cases=pagegone,reversion,controller-error-nonzero` as separately predeclared
batches. The last case intentionally exits 1 with the original AssertionError
after the successful Stop/memory/Worker and browser EOF checks. Live tests use
`defaultViewport:null`, disk-backed profiles, a single 512 MiB guest at a time,
and the disk/RAM admission floors. Synthetic controls cover unavailable joins,
Stop throw, post-dispatch throw, rejected retirement, pinned memory, unresponsive
join, expired deadline, lost transport, no retry, and combined primary/cleanup
or physical-closure errors. Deadline and page-gone ACKs remain unknown.

Evidence is in `scratch/runs/browser-controller-finally-stop-20261214T5588/`.
The first broad batch completed five cases then reached its frozen 90-second
deadline during the sixth startup: native exit 143, both outer EOFs, all 129
recorded PID/start identities absent. Its interrupted case has no Stop proof.
Later batches are fresh scopes; the deadline was never extended and no stale
endpoint was reused. Exact source/module hashes and relevant foreign diffs are
retained; the physical shared module is not represented as a clean module.
Final validation and publication outcomes are recorded in that run's terminal
`result.json`. No remote box was created (ID, state, expiry, stop receipt null).
