# MCI stopped WAV seek then play, 2026-12-04

Run: `scratch/runs/20261204-refill-1335-mci-stop-seek-play/`.
This is guest Windows 98 multimedia compatibility work inside Wine Assembly.

One uncovered public `mciSendCommandA` transition reproduced a defect: after
stopping a notified WAV play, seeking to 250 ms correctly reported stopped
position 250, but play without `MCI_FROM` restarted at 0. The isolated repair
changes only `_waveSchedule`'s unspecified-position fallback from paused-only
position retention to `dev.playPositionMs`. The existing end-position
normalization, source lifecycle and notification code are unchanged.

The [MCI_PLAY contract](https://learn.microsoft.com/en-us/windows/win32/multimedia/mci-play)
defaults an omitted `MCI_FROM` to current position and omitted `MCI_TO` to
media end. [MCI_SEEK](https://learn.microsoft.com/en-us/windows/win32/multimedia/mci-seek)
uses the current time format and finishes stopped.
[MM_MCINOTIFY](https://learn.microsoft.com/en-us/windows/win32/multimedia/mm-mcinotify)
defines abort for a command that prevents a pending operation's completion.
No Wine or Windows execution supplied an oracle.

Existing `test-mci-paused-seek-notify.js` covers paused seek and A/W pause/resume;
`test-mci-sequencer-notify.js` covers MIDI stop/close/supersession. The WAV block
in `test-midi-mci.js` covers pause/resume/stop but not seek then ordinary play.
The alias lifetime fixture covers close/reopen, not this transition. The new
fixture therefore selects only command A, one valid interior seek and one
authored WAV, without expanding an API or format matrix.

The authored PE loads public DLL exports via `LoadLibraryA`/`GetProcAddress`.
The 4044-byte PCM8 mono WAV has 4000 frames at 8000 Hz, exactly 500 ms. A
deterministic guest clock drives actual completion pumping. The first play
requests notification, advances 125 ms and stops. A real guest window receives
exactly one `MM_MCINOTIFY(ABORTED, guestDeviceId)` through `PeekMessageA`.
Seek sets 250 ms, remains stopped across another 37 ms, then ordinary play
without FROM or NOTIFY reports 250 immediately, 375 after 125 ms, 499 after
another 124 ms, and 500 after one more ms. Length stays 500. Later pumping
reports stopped at 500 and never delivers the retired play's success or a
duplicate abort. The second play deliberately requests no notification so a
stale completion cannot hide behind an identical new request.

The new fixture passes 47 public calls and 20 status queries, checking complete
96-byte parameter/output allocations (including all 28 MSG bytes), all 4096
call-stack bytes, 128 call-code bytes, stdcall cleanup, nonvolatile registers,
unchanged authored media and zero retained/overflowed guest spans. Public MCI
close, window destruction and DLL frees run with guest allocation/VFS/audio
cleanup even on failure. Private MCI maps are inspected only for cleanup.

All focused checks pass: the new fixture, unchanged paused-seek fixture (69
calls), alias close/reopen (16 calls), sequencer notifications and MIDI/WAV
controls. Mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passes.
The build and focused tests use module SHA-256
`23af183798377320dd476597d208cf6ff9da134929b54df8ec4ad20b757b97de`.
The callback census passes with a separate hash-chain companion reviewing only
the scalar fallback change; no asynchronous producer or owner was added.

Earlier failed scopes are retained: the initial fixture omitted MSG timestamp
and point writes in its expected buffer; pinning the guest tick clock and
checking the full structure corrected that harness error. The subsequent
reproduction fails at expected 250 versus actual 0. The first repaired run
then reached exact end position but still reported playing, reflecting the
existing 100 ms completion grace. The final fixture asserts position at the
exact remaining media duration and stopped mode well beyond that grace. It
does not qualify completion latency or change the grace policy.

The shared host audio file already contains foreign unpublished fixes. The
repair, dependent test and hash review remain **uncommitted**, preserving that
WIP. Only this note is published. `own-function.patch` is a reverse-checked
one-line patch; removing it reproduces the initial full host-file hash
`174fe4133c6e98b443862e7748f62f3ea1b23127301e34e2c83fdd47ccef7688`,
proving all foreign bytes, including alias and paused-seek fixes, are preserved.
Evidence retains exact HEADs, relevant binary Git diffs, new-file patches,
logs, supervisor receipts and build provenance. Recovery of the host change
uses Git plus those diffs; no module, media or source-tree copy was made.
The tested module is identified by hash, but this task's limited patch set
does not independently reconstruct every unrelated foreign compiler input.

Limits: synthetic command A waveaudio with default milliseconds and no live
AudioContext; no audible output, browser/game run, new A/W/string/format/seek
boundary qualification, wall-clock benchmark or Windows reference. Processes
use one global emulator slot, none while waiting for the build lock. Disk
guards enforce the 6000000000-byte floor at sampled intervals; samples do not
prove free space between samples. No workers or Boat boxes were created;
box ID/state/expiry/create/stop receipt are all null.

## Bounded functional follow-up, 19:07 UTC

Run: `scratch/runs/20261204-refill-1907-mci-stopped-seek/`.
The original one-line repair and all original public x86 fixture assertions
remain present. The same test now accepts `--host-only`, which calls the real
`createAudioHost` imports without loading a compiled module. It checks the
stopped seek250/default play transition with a deterministic clock both without
an AudioContext and with a fake WebAudio context. The latter asserts source
start offset 0.25 seconds and duration 0.25 seconds. Position checks retain
250/375/499/500 ms, the existing completion grace, full status/play parameter
guards, and exactly one old ABORTED notification with no later success.
Paused seek, bounded string play/pause/resume and mixed-case alias close/reopen
are adjacent controls; all devices, aliases and timers are released.

Temporarily restoring only the old production fallback reproduced position 0
instead of 250 in this new host control. Restoring the repair passed both
variants. Fresh MIDI/WAV controls, valid-score timing and the cancelled MIDI
timer callback regression also passed. No source, module or media copies were
used. The original guest fixture body is byte-for-byte unchanged; host-only
results do not establish its x86 ABI assertions or canonical/compat execution.

The sole build admission under `/tmp/wine-build.lock` found 5,995,401,216 free
bytes, below the hard 6 GB floor and the 6.3 GB nonmarginal admission threshold.
No compiler or guest emulator was launched, and admission was not retried.
The mandatory full build and fresh canonical/compat guest tests remain NOT RUN.
The callback census fails on a later shared host-file revision; this task did
not adopt or alter peer audio lifetimes to make its hash chain pass. The earlier
build and census results above are historical, not follow-up validation.
Repair, test, exact review and this note remain uncommitted; there is no new
publication. No worker, emulator slot or Boat box was used; box ID, state,
expiry and stop receipt are null.

## Single-task follow-up, 19:38 UTC

Run: `scratch/runs/20261204-refill-20261204T193839-mci-stopped-seek/`. The prior repair and host-only addition remain
uncommitted, with the original 47-call/20-query guest assertions preserved.
No newer published successor was found at HEAD `941a3678a8d8be4f84b998e68a94110900444250`.
A single admission under the global build lock found 5,867,540,480 free bytes,
below the required 6 GB floor and 6.3 GB nonmarginal build threshold. The
compiler was not launched; focused, adjacent and canonical/compat tests were
not run in this task. Earlier PASS results are historical only. No commit,
pull or push occurred. Exact own patches remain in this run; peer host
functions, callback reviews and the shared index were preserved. No emulator
slots, workers or boxes were used; box ID/state/expiry/stop receipt are null.

## Fresh validation, 22:55 UTC

Run: `scratch/runs/20261204-refill-20261204T225529-mci-stopped-seek/`.
Released 20:19 and 20:45 evidence and exact patches were checked before work;
no newer publication was found. The fallback and complete test still match
the retained patch. The original guest body SHA-256 remains
`ab98237c64fe651cf30a18b563e86a4da07623dd307e88c8b3f116e3d48219a8`;
all original 47-call/20-query assertions are preserved.

Fresh `--host-only` validation passed both clock-only and fake WebAudio
variants, including stopped seek250/default play, remaining source duration,
paused seek, bounded range and alias controls. The mandatory full build then
ran once under `/tmp/wine-build.lock` with `WINE_BUILD_JOBS=1` and failed at
`callback-census`: `changed producer lib/host-audio.js:host-file (sha256);
review its lifetime`. This was a gate failure, not lock contention or storage
failure; 47 later build steps did not start. The supervisor sampled at least
7,984,320,512 free bytes and reported no leaked processes.

The failed prerequisite closes this task without retries. Fresh compiled
canonical/compat and separate adjacent tests were NOT RUN; earlier results
are historical only. No commit, pull or push occurred. No peer audio hunks,
callback reviews or index entries were changed. Exact WIP remains preserved;
only this note was extended. No emulator slots or boxes were used, and box
ID/state/expiry/stop receipt are null.

## Publication dependency check, 23:00 UTC

Run: `scratch/runs/20261204-refill-20261204T230059-mci-stopped-seek/`.
Fresh production host-only controls passed both clock-only and fake WebAudio
variants; adjacent MIDI/MCI and valid-score timing suites passed. The original
test still has SHA-256 `aa36d48b8649a930fd0a7b44426c1a2b399b6e421038efff570a2fe7591a0e76`,
including the unchanged original guest assertions.

The WaveOut author repaired the common callback prerequisite and published
`33ff440427b8238a52c526540cbd27946e612e57`. This task then queued its own mandatory
locked build. Before that build acquired the lock, a separate in-memory
projection of exactly that HEAD plus only this task's fallback failed the
unchanged host-only assertion at line 235: stopped seek(250) reported position
0 instead of 250, before the next PLAY. HEAD lacks the shared unpublished
`mci_command` MCI_SEEK arm. The shared-tree PASS therefore cannot establish
that the permitted one-line publication works independently.

This new failed prerequisite closes the task. The queued build was cancelled
through its native supervisor (exit 143, no leaked tracked processes); no
build gate or compiler ran for this task, and canonical/compat guest tests
were not run. No retry, peer-hunk adoption, assertion edit, callback hash
refresh, staging, commit or publication occurred. The exact fallback and
host-only addition remain WIP. No emulator slots, workers or boxes were used;
box ID/state/expiry/stop receipt are null.

## Complete seek feature projection, 23:06 UTC

Run: `scratch/runs/20261204-next-20261204T2304-mci-seek-complete-feature/`.
The owner explicitly authorized the released `mci_command` MCI_SEEK arm
together with the unspecified-position fallback. Both were projected in
memory onto exact HEAD `7218247b4836f9ede99e0697c842891afa41eae4`;
no paused/range/alias/MIDI hunks were adopted. This is a materially complete
seek projection, not a repeat of the known incomplete fallback projection.

The unchanged host-only test progressed through stopped seek250, default
play250/375/499/500, old notify ABORTED once with no late duplicate, and
paused seek250/STOP then resume375. It then failed the distinct alias control
at line 251: `play sCoRe1335 from 125 to 375` returned 262
(`MCIERR_INVALID_DEVICE_ID`) instead of zero after opening `Score1335`.
HEAD's string dispatcher uses an exact-case Map lookup; the shared tree's
separate case-insensitive alias lookup remains unpublished. The failure
occurred in the first clock-only variant, before bounded-range and fake
WebAudio controls could finish. No overall host-only PASS is claimed.

This new publication dependency closes the task under the owner's blocker
rule. Preserve and publish the distinct alias feature first, then a fresh
task can test the complete seek projection against that HEAD with all
original assertions intact. The original fixture remains byte-identical
SHA-256 `aa36d48b8649a930fd0a7b44426c1a2b399b6e421038efff570a2fe7591a0e76`.
No build, canonical/compat runtime, or separate adjacent suite was run after
this failed prerequisite; prior shared-tree passes are not qualification.
No staging, commit, pull, push, retry, or assertion edit occurred. The exact
two-hunk patch, relevant binary diff, retained original test patch, callback
lifetime review, projection hashes, log and native receipt are retained.
The supervisor exited 1 with no tracked process leaks and 7,947,476,992
minimum sampled free bytes. No emulator slots or boxes were used; box
ID/state/expiry/stop receipt are null.

## Complete alias + seek publication, 23:13 UTC

Run `20261204-next-2309-mci-complete-alias-seek` follows the released2304
failure with explicitly expanded scope. The complete feature consists of the
waveaudio `MCI_SEEK|MCI_TO` arm, `_waveSchedule`'s stored-position default,
and case-insensitive string alias resolution. Alias creation retains the
original spelling; resolution shares `mciGetDeviceID`'s namespace and CLOSE
uses the existing device/alias retirement path. No new asynchronous producer
or guest invocation is introduced. Pending callback ownership is unchanged.

Exact HEAD `7d8471913` plus those three hunks passes the unchanged original
host-only clock and fake-WebAudio variants, stopped/paused seek, mixed-case
alias, range and notification assertions. The unchanged public seek fixture
passes47calls/20queries; the unchanged alias fixture passes16calls/2queries.
After this task's own fresh globally locked serial `tools/build.sh` PASS,
13 focused suites/variants pass in that isolated host projection: host-only,
seek and alias on canonical/compat, original paused-seek, bounded range with
WebAudio on canonical/compat, get-device-ID, status-options, compound-element,
MIDI/WAV and cancelled MIDI timer. Every literal oracle is retained. The
canonical/compat module identities and bounded native receipts are in the run.
No shared audio lifecycle hunks are included in this publication.

The projected host-audio callback chain and producer shape pass with general
ownership still pending. Initial evidence-only review harness checks exposed
an unrelated tracked host-imports anchor and then missing exported-name context;
these failed diagnostics are retained. The corrected host-audio-specific check
uses exact HEAD WAT exports, the unchanged census and the exact projected source.
The ordinary full shared-tree census also passed during the mandatory build.
No census control, inventory or pending ownership was weakened.

One slot admission found all3 emulator locks occupied and exited75 before
starting a runtime; the subsequent finite slot wait ran the full suite once.
All runtime/build receipts report no tracked leaks. There was no game boot,
Wine/Windows reference, worker, benchmark box or deployment. Box ID/state/
expiry/stop receipt are null. Publication excludes foreign snapshot, stream,
ring, decode, MIDI and spatial audio WIP; exact feature/relevant binary patches
and original fixture hashes are retained. This section supersedes the earlier
unpublished status only for this complete alias+seek feature and its fixtures.
