# Watchdog census: unrelated exit preparation, 2026-12-27

This change supports emulator host supervision shared by the SimCity and Cave
Story callers. Evidence is in `scratch/runs/P2-census-row-transition-20261227/`.
No game, browser or native runtime qualification was performed.

## Historical failure and role

Work began read-only. The SimCity `terminal-fresh-runtime-closure.json` proves
all 474 recorded runtime PIDs absent, all seven leases reacquired/released and
whole-stream EOF. The 06:27:04 board entry explicitly releases SOURCEFREEZE.
The failed scope remains failed; neither its authority nor endpoints were reused.

Published base `67c7030ba37529a6027aae20a5b00bcf50c711f7` reproduces the
original flags refusal (`8 !== 0`) using its actual checker body and the exact
retained gzip-decoded raw sample, with its byte count and SHA-256 verified.
See `old-raw-refusal.json`. The source raw remains in the SimCity run as
`watchdog-raw-2769912-2178716945912835-1.json`, decoded SHA-256
`a171d96d7661b51a89998ae9ac402b1d68aef382506c4e032de32a022d49f5d0`.

PID 2769919/start 217871695 was an already execed Node census bridge helper,
`watchdog-bridge.cjs --child`, parent 2766719 (the admitted owner). It was
neither registered watchdog 94040/start 184463216 nor its inherited fork,
had no PF_FORKNOEXEC bit, and its argv did not name `work-watchdog.js`.
Its bracket retained PID/start/parent/UID/argv and R state, while flags changed
4194304 to 4194312. The actual collector did not request CWD for this unrelated
row. The registered watchdog retained its identity in both scan and boundary.

The host reports Linux `6.8.0-117-generic`. Upstream Linux v6.8 defines bit 8 as
PF_POSTCOREDUMP in [sched.h](https://raw.githubusercontent.com/torvalds/linux/v6.8/include/linux/sched.h).
In [kernel/exit.c](https://raw.githubusercontent.com/torvalds/linux/v6.8/kernel/exit.c),
`coredump_task_exit` sets it unconditionally in ordinary exit processing,
before `do_exit` sets PF_EXITING and before `exit_notify` establishes zombie
state. Thus R-to-R is consistent with exit preparation; the bit alone proves
neither a crash nor a produced core dump. These are upstream matching-version
semantics; distribution headers were unavailable locally.

## Decision rule

The complete-row flag mask is unchanged. Only the exact one-way XOR-8
transition on a live, untracked, non-watchdog row whose parent is not the
registered watchdog can mark a scan incomplete. PF_FORKNOEXEC is prohibited.
All ordinary bracket checks still run, including any collected CWD equality.
Every other row, discovery membership and the fresh authenticated boundary
must validate. Any tracked child or watchdog-like candidate in this incomplete
scan refuses immediately. Collection-error reconciliation and boundary-row
decoding retain their strict decoder behavior.

An eligible transition discards the entire scan as an acceptance source. The
existing guarded wait/count/deadline limits require a new observation, with
its own complete-current boundary. No row, absence proof or fork transition
is carried from the unstable scan. No flag mask, threshold, authentication
identity, caller, or resource guard was expanded.

The new checker also processes the exact historical raw, but with one
observation allowed it refuses as incomplete/timeout. See
`new-raw-incomplete.json`. There is no retrospective acceptance or invented
historical follow-up observation.

## Validation and recovery

`node test/test-watchdog-census.js` passes 327 checks in the normal unit tier.
These use the actual decoder/checker with synthetic procfs data, covering new
complete scans after transition, critical identities, tracked/inherited forks,
mixed hostile rows, duplicate/malformed/partial/I/O data, durable recording,
guards and original timing bounds. Tracked tests read no retained run files.
`full.log` records the required normal Node v24.18.1 locked build.

Git plus the run's explicit owned binary diff/new-file patch recover the change;
foreign tracked differences are retained separately and left untouched. A
mistaken extra check invoked nonexistent `tools/check-test-tiers.js`; the real
discovery assertion and build's `tools/test-tiers.js` gate cover membership.
Publication and final hashes are in the run's result, written last. No test box
was created: box ID/state/expiry/stop receipt are all null.
