# Live empty MIDI service write set (2026-12-05)

Windows 98 emulator compatibility and recorder engineering only. Evidence:
`scratch/runs/heroes3-live-empty-midi-scan-elision-20261205T224753/`.
No original game, new game/WARP/snapshot/media copy, benchmark box, Wine
reference, CPU measurement or speedup claim.

`lib/midi-service-write-set.js` associates a WeakMap declaration with
the exact production `_midiService` function. It names the same closed-over
owner that the service reads, and checks its **current** device map and memory
identity at each crossing. With no devices the existing service body cannot
enter its loop: no memory writes, nested exports, callbacks or events occur.
Only that state can omit the usual import absorb/diff comparisons. MIDI stays
in KNOWN_WRITERS and stays outside PURE_IMPORTS. Nothing is inferred from old
snapshots; opening or restoring devices revokes the declaration immediately.

The declaration is not copied onto decorators, tracing/clock/VERIFY wrappers,
bound functions or thread proxies. WeakMap lookup invokes no Proxy property
traps; an authored regression checks this refusal. Those functions retain synchronization. The historical
Heroes III recipe explicitly uses a batch clock and does not enable these
MIDI wrappers, so its ordinary main-host service identity survives the import
spread. No CLI wiring change is necessary. A different configuration can
conservatively retain scans even with an empty underlying owner.

Nonempty and unknown MIDI services retain full memory synchronization. This
also propagates through the entire nested callback export/import tree,
including light exports and bounded import policies. Completion header writes
must arrive before a nested callback consumes them; nested imports can write
anywhere. No guessed header range or notification restriction is introduced.

The new small authored test records fourteen instances over 1 MiB. Both
serial and four-scanner variants compare the same authored workload with the
declaration withheld (a forwarding function) and enabled. Each records 342
proved-empty calls plus open, queued/restarted NOP completion, event callback
with a nested second-instance export/import, and close. Six-byte host writes
cross each of the three scanner partition boundaries. Baseline comparisons
are **735**, candidate **51**, exactly **684 fewer** (two per empty call).
Import counts, every final memory byte and all fourteen mutable globals are
identical. Both recordings pass strict FULL Node, V8 and SpiderMonkey replay
and explicit whole-memory/global checks. Bounded-range recording separately
passes the same nested completion checks. Actual audio snapshot save/restore
tests cover empty -> open -> close -> restore open -> restore empty; replacing
the context alias does not change the service's real closed-over owner.

The first unobserved threaded test scope stalled and was terminated; its
generation and cause remain UNKNOWN. It is not acceptance evidence and was
not retried. A distinct workload with generation diagnostics and an independent
finite watchdog completed. The final observed test also passes against the
exact staged publication sources, excluding foreign WIP. This does not
attribute the historical game timeout to empty MIDI comparisons or explain
the first fixture stall.

Existing writer, progress, construction-cleanup, absorb-copy, MIDI lifecycle,
Worker callback, guest-RPC MIDI and audio snapshot suites pass. One bounded
512 MiB mapped-header regression, admitted with two weighted slots, passes
80,375 calls, 8,233 queries and 822,239 comparisons with zero mapping/control
failures; its process exits and slots release. The locked full build passes.
The initial build failures were the new host-file review hash and missing
classification for the WeakMap. The final contract classifies that map as
construction-time wiring; its references are rebuilt for each new host and
never cache the owner's MIDI state. Callback lifetime review remains
narrow: service behavior and existing registration/lifetime fences are unchanged.

Foreign audio, recorder, runner and scanner changes are preserved byte for
byte after removing only the owned integration hunks. Only the contract,
integration hunks, new test, note and exact publication census review are
published. The working census review has a necessary mixed-tree hash companion
for the pre-existing foreign audio bytes; it is not staged as publication
source. Evidence includes exact diffs and source hashes. No boxes were created;
box ID/state/expiry/create/delete/stop receipt are null.
