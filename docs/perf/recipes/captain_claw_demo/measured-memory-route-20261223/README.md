# Captain Claw measured-memory admission refusal

Evidence: `scratch/runs/P1-claw-measured-memory-route-20261223/`.
Outcome: [fresh note](../../../../re-notes/claw-measured-memory-route-20261223.md).

This is a closed pre-runtime resource admission, not a gameplay replay,
checkpoint or runtime command. Do not execute its frozen callers again.
No Chrome, guest, native supervisor, queue, persistent runtime client,
workspace or live sampler started. The finite owner joined exit 2 and released
all four locks. Its actual RAM sample was 4,117,614,592 bytes against the chosen
4 GiB admission threshold. This does not prove physical impossibility of the
requested 3584 MiB summed-RSS ceiling, and it is not an emulator regression.

Recover published sources from Git commit
`8cb5efdb0f70b01f5531b947bb3176b68d7e30c6`, the exact source config/read audit
and retained held-source binary diff. No source-tree copy is needed. The
three original installed Claw files and three present shared-media files are
referenced by paths and digests in `media.json`/`browser-inventory.json`.

Canonical module 2d63 remains by reference at
`scratch/runs/P1-diablo-published-queue-gameplay-20261222/current.wasm`,
2,950,067 bytes, SHA-256
`2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`.
`compiler-equivalence.json` authenticates its actual 188 compiler reads,
176 distinct inputs and 165 facts inputs against this published main.
No shared dirty build or held source was used. Reauthentication here is a
preparation result; there is no actual browser compiled-module receipt.

`capacity-plan.json` fixes the requested 3584 MiB RSS ceiling, physical
MemAvailable floor of 2,500,000,000 bytes, output cap of 256 MiB across evidence
and external short disk workspace, exact 6 GB / 250 ms disk floor, 2400-second
original / 2420-second cleanup / 15-second startup bounds. The task chose an
additional 4 GiB pre-spawn RAM threshold. None was relaxed after refusal.
`runtime-admission.json`, `admission-blocker.json`, `closed-scope.json` and
`callers-frozen.json` preserve the actual refusal and cleanup.

Host-only checks prove an actual 85-byte private disk Unix socket, combined
allocated-output accounting and API HTTP. Separate idle-client closed-queue
and SIGTERM cases actually join with both EOFs. All fixture roots are removed.
No gameplay, audio, normal Quit, busy cadence, snapshot, WARP or performance
entry follows from these checks. Box ID/state/expiry/stop receipt are null.
