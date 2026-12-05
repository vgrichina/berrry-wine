# RA95 incremental gameplay recording (2026-12-05)

This is Windows 98 emulator compatibility engineering. The ordinary mouse
order is emulated game input. Evidence and recovery live in
`scratch/runs/ra95-incremental-gameplay-recording-20261205T191537/`.

The single fresh game session restores the authenticated **S32290** checkpoint.
Every resaved memory, mutable-global and host-part chunk matches the original;
META differs only in `savedAt`. The initial PNG is byte-identical. Original246
sources32 inputs and the later271-source59-input context remain unchanged
inside the prepared275-source closure. The original module, media, saves,
execution arguments and recipes are preserved. Fresh capture flags and the
S32290 input pin are recorded separately.

The maintained CLI first passes a harmless 512 MiB fixture with separate
one-step ACKs, complete WARP END, closed writer descriptor before quit, report
publication, exit0 and both EOFs. The game controller then proves an actual
persistent nonce handshake before allocation and reaches original CLI readiness.
It uses five initial one-step commands, followed by commands of at most five
steps. The recorder uses the documented `--replay-sync=heavy` policy; imports
retain the default impure-writer scanning and pure-import probes. No writer
list or memory range is guessed, and no maintained code changes.

Ordinary balanced `click:230:185` at S32295 orders the selected friendly
vehicles southwest onto visible open ground. The inspected final S32594
image shows their new positions near the destination. The enemy structure
remains standing; damage, destruction and mission completion are not established.
The complete original WARP spans S32290..S32594 and **10032 actual guest ms**
(1065537..1075569), with **146 presentation events**, two instances, 305
consecutive marks and 2432 emulator `run` calls. END is flushed and the WARP
file descriptor is closed before the controller sends quit. Quit ACKs, the
native and driver exit0 with both EOFs, and all four authenticated scanner
Workers report exit0.

The recorder report explains the practical bottleneck: 365684 export calls,
including 160099 `wnd_lookup_generation` and 160097 `get_window_thread` calls,
but only 6961 scans under `heavy`. Full export synchronization would scan
around these frequent getters as well. The actual heavy report records
144757 ms in scans, no promoted pure writer and no recording error. Small
commands continue to ACK; no blocking control-protocol defect is demonstrated.
This supports scanning overhead as the explanation for the earlier bulk-step
failure without changing that closed command's UNKNOWN completion status.
These are recording diagnostics, not final CPU performance measurements.

Strict engine and canonical-recipe outcomes are recorded in the run's final
`result.json`. CPU remains null; no benchmark box is created. Historical helper
UNKNOWN and every rejected or closed scope remain unchanged. No old endpoint
is contacted. The worker tests, publishes, releases its files and stops.

V8 15.7.57 and SpiderMonkey C158.0 both pass strict FULL validation at both
endpoints: all 512 MiB and all 4411 mutable globals in each of two instances.
Both also compare every final byte, including zero pages, to the original
sparse final-memory dump. A one-word global-only negative control is refused.
There are no loose mismatches, settings, flushes or cross-build substitutions.
The canonical entry at
`scratch/perf-suite/ra95-incremental-20261205/red_alert_95_demo/`
passes both `loadRecipe` and read-only capture projection. Original artifacts
are hardlinked into its contained paths, retaining the same inodes without
media or module copies. Its grammar audit requires complete END/EOF and a
balanced crossing stack; presentation counts derive from both instances.

The original SNAP/END clocks, not the later parked control query, determine
the duration. The latter is 33 ms beyond END; an earlier commentary figure
of 10065 ms is corrected to 10032 ms in the canonical evidence. Verification
initially over-reserved two slots: its first admission timed out without an
engine, and a second was explicitly cancelled before any engine start. The
corrected 512-MiB replay uses one global slot and runs both engines serially.
Only one actual game session is used, bounded by runtime 600s/admission 180s/
overall 780s; no runtime fails or becomes UNKNOWN in this assignment.
