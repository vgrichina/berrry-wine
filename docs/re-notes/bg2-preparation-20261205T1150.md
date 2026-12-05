# BG2 own-harness preparation repair (offline)

The 1124 preparation failure is repaired in task-owned helpers at
`scratch/runs/bg2-preparation-20261205T1150/`. No emulator, slot, supervisor,
watcher, gameplay, CPU measurement, WARP or WASNAP was started. Input helpers
exist only for compatibility of the emulated Windows 98 guest.

From `/home/user/wine-assembly`, execute:

```sh
scratch/runs/bg2-preparation-20261205T1150/recovery.cjs
```

This executable JavaScript recipe stops on the first failed stage. It never
runs the historical launcher. `reconstruct.cjs` parses each file and hunk,
checks counts, positions and context, and preserves byte values, CRLF and
`\ No newline at end of file` markers. `prepare.cjs` reconstructs and checks
all 13 intended own helpers against 1124's patch, manifest and retained files
before writing recovered own helpers and `owned-harness-recovery.json`.
The recovered originals remain exact, including the original unsafe start;
use this run's new preparation gate, not that historical entry point.
No production source tree is copied or changed.

`start.cjs` exports `prepareThenStart(prepare, launch)`: the synchronous
preparation must finish with an all-match receipt before the supplied launcher
can be reached. Its CLI only prepares and reports; it supplies no real launcher.
This replaces the fall-through shell sequencing. A future dungeon task must
perform its own current admission and post-queue checks; this offline repair
provides no gameplay authorization or runtime qualification.

Focused checks cover ten synthetic patch cases and all 13 actual hashes.
They include newline addition/removal, no final newline on both old/new sides,
CRLF and non-UTF8 bytes, deletion, multiple hunks, malformed counts/context,
and duplicate-file rejection. The actual patch covers multiple files.
Separate child checks inject reconstruction failure while a previous receipt
exists and reject a malformed receipt: launcher/supervisor counters stay zero.
A positive inert callback control reaches both counters. No real launcher or
supervisor is used by these tests. An initial test fixture used the wrong cwd;
correcting its import/cwd setup yielded the passing retained checks.

In-memory reconstruction also verifies all 166 historical host inputs from
Git `8aff1f1989565463523338519e5c84c39e7676e8` and 0427's retained patches.
All 707 retained input hashes and seven native helper pins match 1124's
recorded evidence. Retained game/module/save inputs are reused in place.
Qualified and ALL OPEN inputs, SQLite and rejected actions are untouched.

Writes are bounded by a 5,000,000-byte cap including 2,000,000 bytes for
closure. Every preparation stage/write checks the live whole-batch reservation
in `scratch/usage-watch/goal12-refill-20261205T1022-reservation.json` above the
6,000,000,000-byte floor. Refusal latches and stops work; none occurred.
Free space between samples is not established. No box was created;
box ID/state/expiry/stop receipt are null. Only this note is tracked; the code
is ignored run-local JavaScript, so no production build is required.
