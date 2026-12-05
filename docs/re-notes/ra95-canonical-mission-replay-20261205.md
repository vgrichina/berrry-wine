# RA95 bounded canonical mission recording (2026-12-05)

This is Windows 98 emulator compatibility engineering on emulated guest input
and game state. Evidence is in
`scratch/runs/ra95-canonical-mission-replay-20261205T185852/`.

The original S30789 restores through the maintained authenticated entry and
persistent controller nonce/readiness handshake. Personally inspected baseline
and settled captures show that ordinary balanced `click:192:94` moves the
friendly vehicles west toward the selected enemy structure. The target remains
standing. No combat damage, destruction or mission completion is established.
A new ordinary checkpoint saves at **S32290**.

The second fresh session restores this new checkpoint. Every memory/global/host
part chunk matches the resave exactly; META differs only in `savedAt`. The
full rendered PNG matches byte for byte. Original246 source and original32
input pins remain intact inside the previous271-source/59-input context.
Preparation adds four original-Git replay helpers (275 total sources), with a
recursive literal-import inventory and explicit computed-site review. Sources
remain authenticated private records; no source tree or media copy is retained.
The original module, media, saves, execution arguments and historical recipes
remain unchanged. The new checkpoint and capture flags are separate additions.

The original recorder needs four memory-scan Workers. The maintained runtime
entry now transfers their authenticated source and shared buffers, validates
the exact scanner shape and observes their exits. The 70 focused checks pass
on Node20 and Node24; the locked build passes. This support does not change
the original recorder bytes or guest execution.

Recording/qualification outcome is reported in the run's final `result.json`.
A requested batch span is never treated as elapsed guest time. No CPU timing
or quiet box is used; box ID/state/expiry/stop receipt are null. Historical
helper UNKNOWN and every closed rejected scope remain unchanged.

The recording is **excluded and incomplete**. Its frozen 300-step command
exceeds the inherited controller's 195000 ms total ACK deadline. Completion
becomes UNKNOWN; the controller closes that scope, and native supervision
escalates incoming SIGTERM to SIGKILL. The native process exits 137, both
output EOFs and independent PID absence are observed, and no stale endpoint
is contacted. The retained stream ends mid-crossing after MARK S32291, with
no END and only the initial guest-clock boundary (1065537 ms). There is no
measured window duration, END-state validation, strict engine qualification
or canonical measurement entry. A preparation entry records this exclusion.
Both permitted fresh game sessions have been used; no third run is attempted.
A future assignment must choose recorder settings that fit its finite runtime
and set a sufficient finite controller ACK bound before admission. Neither
batch count nor partial progress supplies the missing 8000..12000 guest ms.
