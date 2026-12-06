# Alpha tracing coverage, 2026-12-06

Evidence: `scratch/runs/alpha-trace-callback-instance-coverage-20261206T021952/`.
This is emulator compatibility engineering. Authored guest instruction traces
explain the emulated program; Alpha Centauri was not launched or advanced.

The missing observations have a concrete diagnostic explanation. `--trace-at`
samples main EIP after a run returns. It cannot observe a synchronous callback
that already returned or an entry on another instance. Delayed breakpoint
arming did reach existing cooperative instances; that did not extend reporting.
These are scope limitations, not evidence that the game skipped a unit or store.

There was also a reproduced defect within main coverage: main runs between
thread slices happened after the sole reporting point. A tiny authored PE
incremented three independent counters at known main, callback and cooperative
entries. After strict restore at batch 31 and arming at 35, the original sampler
reported zero events although counters advanced from [18,36,36] to [68,136,136]
between batches 36 and 136. The callback was a real nested property-page
callback, with `syncDepth=1`, invoked twice per main loop. Imports deliberately
resolve by API name through the built-in handler, without loading comctl32 PE.
An initial control that loaded real comctl32 produced `syncDepth=0`; its logs
are retained separately and are not the synchronous proof.

The maintained change moves the existing formatter to one observer called once
after every ordinary or interleaved main run. All calls share the original
limit and dump history. A breakpoint halt at an entry already exposed by the
preceding one-block return is suppressed; the guest has not executed that
entry again. Callback and other-instance scope is unchanged and now explicit
in the tracing table. No emulator instruction, Win32 API or game state fix.

`test/test-cli-trace-at-coverage.cjs` authors its own PE and snapshots, checks
every restored memory page and mutable primary/cooperative global before diagnostic rearming,
and relies on the maintained restore's host-part digest check. It covers
ordinary main, cooperative interleaving and real Worker interleaving after
restore/delayed arming. Each yields exactly three numbered records with three
distinct guest counter receipts; further execution does not replenish the cap.
The EIP hook independently records 50 main, 100 synchronous callback and 100
cooperative target entries in the measured interval, matching the actual
guest increments (101 cooperative records include one from the preceding arming
batch). Real Worker private-global adoption uses the maintained restore path;
the independent hook compares the main/cooperative instances, not Worker-private
globals. Its copied-entry mode retains four records total and reports
suppression; a wide busy range can exhaust that budget before a useful site.

A usable future diagnostic is the existing synchronous hook:
`--trace-eip-range=0x4c9880-0x4c9880 --trace-eip-detail
--trace-eip-from=B --trace-to=E --trace-eip-dump=0x91e9cc:52`.
Use the already verified unit9 record base and site identities from the retained
Alpha recipe; the address here is unit9+0, not a new layout guess. Select B/E
around an independently authorized, finite ordinary query, not another end turn.
The main line copies registers, flags and sync depth at the entry; `EIP Tn`
copies that cooperative instance's registers and the narrow shared record.
Use exact LO=HI for one decision/helper site at a time. Detail mode has no
process record cap: bound its batch window; copied-entry mode's four UTF16
argument records are inappropriate for arbitrary mine-work routines. Neither
mode supplies call-pair tokens, Worker/child coverage, interior-store evidence,
or an absence proof. Unit9 attribution and actual helper/allowance EAX remain
required before drawing a mine-work conclusion.

The focused regression, eight EIP observer groups, existing breakpoint-boundary
audit and locked full build passed. Evidence retains ordinary exit/EOF and
native supervision receipts, exact module/Node hashes and owned patches.
No original Alpha launch, historical endpoint contact, second turn, game writes,
full dump, WARP, module/media copy, worker delegation or benchmark box occurred.
Box ID, state, expiry and stop receipt are null. The previously rejected
temporary-deletion action was left untouched.
