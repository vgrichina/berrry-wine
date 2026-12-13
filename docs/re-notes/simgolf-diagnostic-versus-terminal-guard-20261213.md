# SimGolf diagnostic versus terminal guard (5164)

Windows 98 emulator compatibility, using emulator metadata, public API
scalars and public canvas PNGs only. Evidence is local:
`scratch/runs/simgolf-diagnostic-versus-terminal-guard-fix-20261213T5164/`.
No emulator semantic change or SimGolf rendering/root fix is claimed.

The actual 5148 run-only harness classified every `[fault]` console line as
fatal for the original, whereas its authored branch exempted that prefix.
Its last public state was running with no guest terminal event. That was a
harness decision, not evidence of an unhandled guest exception.

The new run exports `actual-harness.cjs:run`, derived from that actual browser,
selector, server and ordinary Worker path. Both authored and original runs use
the same corrected guard. Recognized reserved/first-chance diagnostic text
remains observational; it does not certify health. All console messages and
locations remain in the event log. Unknown fault text, runtime/endpoint fatal
reports, page errors, cancellation, deadline and finite-cap exhaustion close
the scope. Public state and presentation progress continue to be observed under
the unchanged lease. Stop retires observation before teardown, and subsequent
calls through the actual guarded evaluate path are rejected before contacting
the page. No maintained product guard was shown to cause guest terminal state;
the fix stays run-only. Existing SEH, translation, callback results and console
error reporting are unchanged.

Before any original, the existing authored initial-miss public PE fixture
reserved a page, caused the actual missing-PTE/sentinel diagnostic, slept, then
called ExitProcess(0). The legacy guard stopped it while still running. The
corrected exported harness retained the diagnostic, observed the running
interval and then captured the real exit code 0. ExitProcess(7) and a real
authored UD2/Wasm unreachable trap separately proved terminal closure after
the same diagnostic. Actual browser controls also cover pageerror, SIGTERM
cancellation, unchanged deadline, real endpoint retirement, a finite 128-message
diagnostic cap and prevention of post-Stop guarded contact. These are actual
Worker/harness runs, not solely parser tests. Authored scopes fetched no
original media. Every fixture load is checked with
`checkLoadPeEntry(e.load_pe(n))`; the existing native PE matrix additionally
passed all 12 cases and actual initialized TIDs 1..16, default-off operation
and finite/invalid-cap controls. The 59d4 initial-miss and 8274 copy observers
were reused with their existing finite limits.

The first focused invocation omitted the external native/slot wrapper; its
passing checks are retained but are not the final admission evidence. The
final checks were repeated under finite native supervision and two jointly
acquired nonblocking emulator slots after the published module changed.
An initial observation-loop test ended one second before its lease and thus
failed to identify deadline expiry. The corrected current-module deadline
control records expiry at the original deadline. The initial endpoint control
also unnecessarily awaited its retirement promise; a fresh control requests
retirement and observes the host's actual fatal result. Preparation failures
and analysis-script filename-selection correction remain disclosed in evidence.

The Node 24.18.1 locked full build and eleven focused checks, including LoadPE,
host Stop, stack/bootstrap, SEH, GDI copy, GL provenance and 4788 composition,
passed. The sole original used published
`e8c6a7c71336b877f6e86643b29af816a3207351`, canonical module
`d02ab94991322e0f9fd527a35d7ddca2cde6242d9059b9d183a9c415b7289138`.
The full build is that exact prefix plus the 37-byte layout custom section,
SHA-256 `8849b026cedb091f60fd2c732764dbaedc74ef7ba0d7e85fa08bc4d8ca3422d7`.
All 160 published source inputs, nine compiler pins and 1,763 local media pins
were verified before launch. The critical exit/trap controls used that exact
canonical module. Foreign WIP was preserved.

The new primary deadline was fixed once at twelve minutes with thirty seconds
reserved for Stop. The original kept the ordinary 512 MiB Worker, expanded
cache, default clock/CPU backend/audio/software fallback, private VFS and
`defaultViewport:null`. There were zero gameplay inputs, no restart and no
postfix original. It stopped normally after 100.289 seconds, following twenty
seconds of bounded observation after computed GL activity. The final public
canvas shows **Dolphin Coast MC, March 2001**, colored grass/water/trees, the
welcome panel and 120,000 cash. All 760 public progress observations and the
final pre-Stop state contain no terminal event. No reserved diagnostic or
initial-miss event occurred in this original; the historical TID 2
`7ef60000/c1d04a` and 5148's earlier TID 3 miss therefore remain unresolved.
This establishes a fresh startup/course outcome, not that removing the guard
alone cured an original fault or that the historical access was benign.

The existing finite copy boundary records initial GL stores
444,693 / 444,461 nonblack, a full 800x600 cache save, and a full window
conversion with 480,000 stores / 420,032 nonblack. A later cache restore
requests destination `(64,40,768,580)` from source `(0,0,768,580)`, SRCCOPY,
between 800x600 top-down 16-bit surfaces with pitch 1600 and zero origins.
The recorded 824,320 bulk bytes are consistent with clipping to the destination
extent, 736x560x2. The following full cache save and window conversion retain
435,743 nonblack stores. Bulk-copy zero scalar color counts do not mean black
pixels. These are already-computed metadata, not private pixel reads or a
complete write history. The initial boundary retained its actual 256 records
and reported 204 suppressed records; five copy edges and 320 bounded rows were
retained at the last snapshot. No wrong emulator operation or causal renderer
RED emerged. Historical black-course copy causality remains unknown; no
cross-course A/B or placement followed.

Original native/outer/Chrome exits were all 0 with null signals. Stop released
memory without a pin; individual render/audio ACKs remain null. The server
closed and the private profile was removed. All fifteen supervised native
scopes closed without recorded leaks; all fourteen browser scopes acknowledged
memory release, and 542 recorded PIDs were absent at closure audit. Sampling
limitations of the first focused invocation remain explicit. No Boat box was
created: ID/state/expiry/create/delete/stop receipt are all null. CI and Windows
parity are unverified. Prior 5116 outer SIGTERM sender UNKNOWN is preserved.
All frozen actions, including the rejected exact 5148 cleanup and its leftover
file, remain untouched. EA assets remain local-only; there was no private
original analysis, media download, new license, Wine, WARP, performance run,
deployment or subworker. `result.json` is written last.
