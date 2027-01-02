# SimCity: durable four-scanner baseline attribution

**Recording remains UNKNOWN; attribution is durable, with an 11 ms deadline
sampling limit. No source repair, correctness win or CPU improvement is claimed.**
Evidence: `scratch/runs/P2-simcity-four-progress-20270102T1530/`.
The single fresh original is closed; no retry or second original occurred.
Guest input and read-only inspection implement Windows 98 emulator compatibility,
not real-user input capture. Sound remains independently open for real-Windows8317.

The useful next source investigation is the repeated `get_window_rect` crossings
**beneath `run`**. The complete MARK8013..MARK8014 interval contains 2,181
full-memory searches and corresponding scanner waits/diff-copy stages. Its one
outer `run` contains 2,026 searches: 1,000 around 500 `get_window_rect` imports,
1,024 around `svc_flush`, and two around `run` itself. The remaining 155 searches
are outside that `run`. There is no exported `menu_paint_bar` crossing in this
complete interval. These are actual normal-main progress events, not counts
reconstructed from the truncated WARP or the withdrawn candidate.

This changes where to look next: do not assume that eliminating a renderer's
exported menu paint addresses this particular batch. `gdi_window_surface_dimensions`
in `src/10f-gdi-dc.wat` is one source caller of the observed import, but the
progress API does not expose internal WAT call stacks or argument values. Its
precise internal producer and window/cache prerequisites remain unknown. No
withdrawn-candidate cache hit/miss, owned-upload count or causal comparison can
be inferred from this baseline.

## Observer qualification before allocation

A fresh run-local preload enables the existing recorder `progress:true` API.
A separate diagnostic Node thread reads only the progress side buffer and the
existing scanner control buffer; it fsyncs each JSONL sample independently of
WARP compression/drain. It retries the retained ring for transient unavailable
slots, deduplicates events by sequence, and preserves forward cursor loss.
Scanner construction, actual thread ID, assigned chunk lane, `online` delivery,
and available exit events are separately fsynced. Scanner threads inherit a
preload that records their own thread/lane entry and normal process-exit callback.
The scanner algorithm and control words are unchanged.

The authored native fixture uses real compiled WebAssembly, real recorder
scans, nested import/export crossings, four real scanner threads, and gzip
output. Observer off/on yields identical decompressed WARP, boundary globals,
final memory and report fields except measured timing/thread IDs. All 524
progress sequences persist without gaps; all four actual lane entries,
online events, exit0 events and joined recorder rows persist. An initial
fixture exposed premature reader retirement: the unreferenced reader could
outlive an awaited promise without holding Node open. Referencing it during
close fixed this; the corrected complete fixture passed before game allocation.
No renderer return observer or additional guest/export call was introduced.

Fresh authored caller checks prove sequential ACKs, pre-record quanta at most
100, recording quanta exactly one, partial-ACK retention and permanent closure
after failure. The existing input-command host tests pass; actual TTY positive
and non-TTY refusal checks pass. No tracked code or gate changed, so a new
normal FULL build was not run.

## One restored-main original

Allocation uses Node24.18.1, source349f857a3, restored tail472a5263/compat-aa89f56e,
all168 compiler inputs exact, explicit current module, fresh boot, live
presentation, actual GDI display audit, scanner4, window8000..8050 and unchanged
ACK30000ms. Subsequent HEAD80b3b3dd changes Cave documentation only; final runtime
diff remains empty. No rejected candidate was reapplied. All43 nonmusic originals
verify before/after; Music=No is preserved.

Supported import uses the genuine27,248-byte city SHA-256
`3f44904652e38455df77d29543c7dc2c4baf144ab7e42dcded2e20cfd3ad02fd`.
The export matches exactly. The first screenshot is still the title screen;
ordinary Load and later reviewed screenshots establish July1906/$16,063 and
August1906 with the developed city. No new paid-road consequence is claimed.
The adapted route initially retained a historical export destination and wrote
the same pinned bytes there. This caller mistake is recorded in
`route-path-correction.json`; a new export to this run follows in the same
healthy process. It adds one pre-record step and is not an exact replay of
either earlier route. No new Load or native scope was allocated to correct it.

The actual control archive contains179 complete consecutive exchanges, no eval
and no held edges. Accepted step ACKs end at8013. The next request, ctl180,
is exactly step1 and fails at15:34:48.373UTC with completion UNKNOWN under the
unchanged30-second total ACK deadline. MARK8014 completes in the progress trail
and stdout eventually contains ACK8014; neither is an accepted response and
neither reopens the failed scope.

Only boundary8000 is retained. It has full536,870,912-byte memory and6,312 mutable
globals for one instance. The actual original display ledger verifies641
publications/279 changed GDI publications/zero mixed at that boundary. There is
no8050 endpoint, END, recorder report, strict full replay or fixed-window
presentation/time denominator. The retained gzip authenticates8MiB ending inside
SNAP's first page payload; it contains no persisted crossing trail. Crossing
attribution comes exclusively from the independent progress log.

## Deadline and scanner evidence

The persisted progress union reaches sequence82,746. Exactly42 earlier events
(757..798) were overwritten; three transient unavailable reads are also reported.
There are **zero missing sequences** in MARK8013..MARK8014 and its ancestry.
The missing early interval prevents an exact all-recording crossing census.
`batch-attribution.json` carries the complete relevant interval and root counts.

In the final30 seconds,2,776 of2,794 samples are `scan-wait`,14 are `scan-search`,
three are `crossing` and one is `diff-copy`;2,569 samples have outer root `run`.
The observed scanner generation changes across2,160 distinct generations, with
aggregate completion counters advancing. This is repeated full-memory search
work, not evidence of one generation deadlocking for the whole deadline.
Samples are diagnostic observations, not CPU-time or bandwidth measurements.

The last sample before deadline detection,15:34:48.369, is:

`get_yield_reason` export crossing80061 → scan80074 → scan-search80075 →
scan-wait80076, generation7925/done0 of4, instance0. Its parent crossing is0;
the last completed crossing is root `svc_flush`80029 (completion80048).

The next sample,15:34:48.380, has completed `get_yield_reason` (80082) and is
in root `svc_flush`80083 → scan80084 → scan-search80085 → scan-wait80086,
generation7926/done0 of4. Both ancestry chains are complete. Because sequence
changes within this11ms bracket, the **exact crossing/substage at the deadline
instant remains UNKNOWN**; the before sample must not be presented as exact.
The intervening trail includes wait completion and diff-copy transitions.
There is no observed WARP buffered write between the two MARKs. The dominant
completed work remains the2,026-search `run`, not an inferred gzip stall.

Actual scanner thread IDs3,4,5,6 each record their own entry and host `online`.
Their chunk lanes are[0,2048),[2048,4096),[4096,6144),[6144,8192), respectively,
at64KiB per chunk: together the full512MiB. The control API exposes aggregate
done counts, not per-lane completion; it cannot identify a lagging lane.
No actual original scanner exit/join event survives forced closure, so normal
scanner retirement remains unproved despite the fixture's normal joins.
Menu/window class/owner/open-state return values at the deadline were not
collected; the earlier scene cannot establish those prerequisites.

## Closure and retained limits

Queue TERM followed by KILL after3seconds closes the CLI null/SIGKILL.
Native exit1/signal-null/terminated-null/no leak is retained; all four owned
PIDs are absent and slot2 plus the heavy lock are free. Both output pipes prove
EOF, gzip finish and fsync. Ordinary Exit fails and awaited maintained finish
count is zero. No stale endpoint is contacted after closure. The independent
progress reader has no final normal sample; every retained newline was fsynced.
Native closure finishes15:34:51.488UTC within the fixed20-minute operation plus
5-minute cleanup limits. Minimum sampled available RAM is3,210,866,688bytes and
free disk7,785,222,144bytes; no memory/disk guard triggers.

`observer-test.json`, `batch-attribution.json`, `run-audit.json`,
`closeout-validation.json`, native/queue receipts, module recovery/header checks,
source/input pins and final `result.json` bind the evidence. Git is the source
archive; retained modules are recoverable by the recorded normal build and
snapshot-twin transform. Shared runtime/gates and foreign staged documentation
remain unchanged. No source correctness repair, speed comparison, verifier,
second original, worker agent or box was run. Box ID/state/expiry/create/stop
receipt are null. The exact-instant sampling limit remains an explicit shortfall;
it does not erase the complete attribution of the work consuming this batch.
