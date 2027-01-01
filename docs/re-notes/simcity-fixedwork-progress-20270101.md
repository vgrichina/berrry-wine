# SimCity: bounded scheduler and visible-owner progress, 1 January 2027

Run: `P1-simcity-fixedwork-progress-20270101T2025`.

This task exercises ordinary emulated Windows compatibility and guest input in
SimCity for Windows 3.0. It requests earned-city Load, commercial growth,
Save/reload, audio/input review and normal Exit. No Windows reference behavior
is inferred from Wine. No focus/state patches or input-guard relaxation are used.

## Personally reviewed predecessors and current source

The unpublished `P1-simcity-fixedwork-load-20270101T2010` prototype was read as
code and evidence, not adopted as a published result. The retained original
1940 screenshots were personally opened: `city-02.png` shows the ordinary Load
a City dialog with `C:\POWER.CTY` entered, and `city-03.png` shows a blank gray
client after Load. Neither image establishes a playable city. The associated
inspector observations retain the hidden ancestor; a visible focused child does
not qualify that relationship for ordinary input.

The actual NEW schema in current P0 run
`P0-after-apps-upstream-20270101T1905/result.json` was checked against its source
binding, full normal join, build-step ledger and focused joins. All 2,602
extended physical/Git paths, 169 compiler inputs, 196 canonical inputs and
three retained build artifacts match. The P0 claim is FULL53 and focused9;
it grants no game or runtime authority. Fresh preparation started at
`aeba61eeabbec08d15117cbd77d8ce4385c8ef6a`.

## Scheduling and local caller checks

The produced caller reuses the bounded work helper and visible-owner guard.
`WineFrozen.step(128)` is legal only when both the maintained page status and
owned host already report frozen. Live mode waits for maintained scheduled
work; it never freezes the guest or changes the guest clock. The five work
operations and six hidden-owner observations remain bounded per original.
`_stepTicks` counts completed drive-loop cycles, including main message waits;
`_runSliceCount` counts the main runnable branch. Counter progress alone does
not establish city growth. Current `host.js` has no `stepPaused` property:
the actual hidden continuation is `_pausedStep`, the frozen continuation is
`_frozenStep`, and `_paused` is a separate host flag. Presence and absence in
observations must remain explicit.

Seven tests execute the actual produced browser `handle` with immutable
retained inspectors and image fixtures: live qualification after work,
permanently hidden live state, frozen hidden state, terminal refusal, queued
input refusal, pending fixed-work refusal and live no-work deadline. All pass.
The frozen case advances 640 retired ticks through five maintained steps;
the live hidden case advances through scheduled waits and exhausts. No input
is sent while unqualified. Twenty-one affected caller suites also pass with
actual normal zero/null exits, both output EOFs and fsync receipts. The sealed
packet has 152 syntax-checked caller files, 356 manifest entries, 838 agreement checks and a
92-file resolved runtime dependency closure. Existing Node24 and immutable
fixtures are reused; no Node or toolchain tree was copied.

A local preparation invocation initially used system Node20 and failed the
parser's required Node24 check before any API operation. The same operation
then passed using the already installed pinned Node24; the failure is recorded
in `preparation-invocation-error.json`.

Before any remote operation, review found that the inherited stage proof would
copy the existing Node executable into the new remote namespace. I interpreted
the no-copy constraint conservatively before execution. ROOT later clarified
that it forbids local test-fixture copies and permits authenticated remote cache
copies; no policy violation occurred. The only staging change replaces that copy
with a verified hard link; source/destination hashes, executable mode and inode
are checked, and other exclusive file-copy semantics remain unchanged. The
actual stage-proof fixture passes with the same Node device/inode, unchanged
bytes/mode, and a distinct ordinary fixture inode. Its initial umask0700 fixture
failure is retained separately. Unused initial proposals and grants are retained;
fresh exact grants are required for the revised helper. No remote operation was
attempted under the superseded proposal.

The actual refreshed-grant consumer test passed. File-only stage handle
`21135` completed with actual exit 0/null and all 356 file hashes checked.
The retained local stage and same-handle poll joined normally with both EOFs
and fsync receipts. The postflight request contains 363 source/metadata rows.
This is file-stage evidence only: browser, emulator, original and Boot counts
remain zero at this checkpoint.

## Actual original: bounded failure after ordinary Load

ROOT supplied distinct current host/binding, refreshed file grants, all four
runtime entry grants, an independent watcher and the startup observer/marker.
The actual original was `23504` on `bx_dn6y8tb7`, boot
`cdafc0ea-f28b-48fb-a7c8-1f27cb987fe5`, namespace
`/home/user/sc-progress-2025`. Its initial same-handle whole poll and exact
file-only startup proof were verified before Boot. That same submitted Boot
was genuinely awaited to normal zero/null completion. No later Boot or original
was allocated. The real TTY prearm joined normally.

I personally opened the actual original desktop, title, Load dialog, entered
filename and post-Load full images. The title's ordinary Load a City click,
ordinary `C:\POWER.CTY` entry and ordinary Load-button click succeeded after
separate current visible-owner qualification and review. A local first-click
proposal used an unsupported nested `point` operand and was rejected before
any remote call or key/mouse edge. Its failed local receipt is preserved;
the corrected supported `x/y` proposal then passed the maintained guard.
That local preflight failure was not a failed runtime or a restarted original.

The post-Load image is the same blank gray client seen in the predecessor.
The actual produced caller's six bounded read-only observations all retained
hidden ancestor `65549` of focused child `65550`. Five maintained live waits
advanced **10,907 retired ticks and 10,907 runnable main slices**, with **525 ms**
of guest-clock advancement. Their deltas were 2328, 2127, 2192, 2151 and 2109.
Both page and owned-host frozen flags were false throughout; frozen steps and
`WineFrozen.step` calls were zero. `_pendingStep` was a present function;
`stepPaused` was absent in every actual scheduling observation. The sampled
`_paused`, `_hiddenPaused` and `_pausedStep` own properties were absent too;
their absence is not a recorded boolean false. Thus the
bounded settle demonstrates real scheduled guest advancement, while failing
to produce an acceptable visible city. The raw `polls` result field is a
zero-based loop index: five retained `poll-0` records prove five actual waits.

Exhaustion returned `qualified:false`, `reviewAuthorized:false` and
`inputAuthorized:false`. No city input, focus/state patch, forced visibility,
guard relaxation or observation-budget reset followed. Commercial growth,
Save/reload, audio acceptance, normal Exit, paired full host/alias/input
censuses around an actual finish and all normal runtime joins are **unproved**.
The frozen branch is tested in the produced-caller fixtures; this actual
original exercised only live scheduling. No performance claim is made.

The author cancelled original `23504` exactly once through the maintained
retained poll entry. Its actual stop receipt records `143/SIGTERM`; that
local cancellation caller joined 0/null with both EOFs and fsync. This is a
bounded failed route, not normal guest Exit. Guest Exit calls and finish calls
are both zero. No guest endpoint or further API was contacted after cancellation.
The complete closed evidence and final physical cleanup were requested from
ROOT using `ROOT-failed-original-custody-request.json`.

## Closed evidence and cleanup

The complete closed original retains 232 nonmanifest files (4,430,544 bytes),
including all five original PNGs. The author verified the actual 30 raw
file-transfer command responses, HTTP status/hash, zero/null collector exits,
nontruncation, before/after inventory equality, every decoded file's byte count
and SHA-256, and four gzip streams through EOF. The 1,287,986-byte packed archive
has SHA-256 `580a7721dbd1e7697c575b607f3e0e1d70a765722a90fdfeb40ad7794e06510c`.
The retained whole child, native controller and browser actually exited 1/null;
the queue reports parent cancellation and `quitAcknowledged:false`. These
records establish failure and termination, not normal guest retirement.

The first cleanup proof's 588 physical pins matched the complete union of
363 author source/metadata rows and 232 closed files. Author verification found
that its 61-process list omitted whole-run watchdog PID 23521, although that
watchdog's actual waited SIGTERM join was retained. The failed author check and
initial proof are preserved, and a complete file-only absence proof was requested.
No runtime restart, guest endpoint or additional input was authorized.

The corrected delivery was verified from fresh raw command bytes: all 588
cache pins match the full physical union, all 62 recorded process IDs
(including the watchdog, native descendants and waited joins) are absent,
and all seven locks are simultaneously free. The original namespace, owned
workspace and display `:1` files are absent; platform display `:0` was preserved.
The independent ROOT watcher is absent, source/runtime ownership is released,
and the verified files now reside in ROOT's retained cache
`/home/user/root-cache-simcity-current-2025`. This is cleanup evidence only.

No box was created by this author. ROOT retains assigned box `bx_dn6y8tb7`;
its actual API state is `idle`, with expiry `2027-01-01T23:09:40.128Z`.
It was not stopped or archived by this worker; the author box-stop receipt
is null. The original-process cancellation receipt is separate from box state.

## Recovery and publication

This publication changes only this report; no production code or tracked test
is changed. The run preserves the exact source binding, relevant binary diff,
owned staging-helper patch, derivation pins, original caller scripts, immutable
fixture references, and the actual tested module hashes. Recover source from
the recorded main commit and diffs rather than from a source-tree snapshot.
The local seven-case caller test and 21 affected suites, real stage/grant tests,
actual original route observations, complete-file verification and corrected
physical verification were performed by this author. Run-dependent tests remain
inside the ignored run and are not represented as a new automated test tier.

The final `result.json` is written after report publication and evidence
verification. Its outcome is **failed**, with reviewed bounded guest progress;
it does not claim city acceptance, commercial growth, Save/reload, audio,
ordinary Exit, awaited finish, paired retirement censuses or normal joins.
