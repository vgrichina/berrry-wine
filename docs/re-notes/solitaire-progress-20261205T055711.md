# Solitaire: sole launch scope closed before guest

Run `scratch/runs/solitaire-progress-20261205T055711/` did **not** make a
new legal card move. Read-only inspection of qualified0508 S1090's retained
PNG showed a different legal candidate: column-two 2♦ to foundation A♦.
This differs from 0542's already-observed 2♠ move. No fresh board or score
was viewed, and no input command was sent. Guest input/read-only inspection
serve Windows98 emulator compatibility.

All279 inherited pins and244 guest/native-helper sources reconstructed in
memory from Git23267d8c8a0ee5e832ebece5679695c2e93100df plus the unchanged0542
tracked/untracked patches before the native launch. They matched again after
closure. `inherited-recovery-pins.json` records verified recovery bundle hashes.
Exact Node `/usr/bin/node`20.20.2, original0025 module SHA-256
1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9,
and qualified0508 snapshot SHA-256
a4917cb2a192c0f0d7493107b76869ed717940d15e555a88c7a6040c852adfb4
remain pinned. Exact proposed argv is in `recovery-command.json`; it was never
launched. Module derivation remains unclaimed.

The single native supervisor returned1 with
`native-supervise: DISK_FLOOR_BEFORE_WRITE`. Its terminal receipt write was
refused, leaving an empty `supervisor/receipt.json.pending`. The preceding
native termination cause, numeric low-space sample, exit and tracked-leak
receipt are **unknown**. No driver journal or admission receipt exists.
No guest launch request was submitted. No failed/closed runtime was contacted
or retried. A terminal receipt failure must not be presented as proof that the
supervisor never started its driver. No task-specific process remains visible.

The unchanged valid055711 reservation is95,000,000 bytes for the whole proposed
batch, including full caps and10MB margin; obsolete totals were not added.
Task cap5MB includes0.5MB final reserve; own writes use a4.5MB cap and actual6GB
floor checks. Before native invocation the sampled free space was6,055,452,672
bytes, **below whole-batch headroom6,095,000,000**. The intended driver would
wait before admission, but the supervisor encountered terminal failure first.
No whole-batch guest admission occurred. Continuous disk-floor compliance is
unproven; postfailure samples recovered above6GB. Native/cleanup deadlines
were900/920seconds; the unexecuted driver limited weighted admission to900seconds
and one slot for Solitaire. Actual acquisition is unknown without its journal.

Qualified capsules and all open-comparison inputs remain unchanged. No new
WASNAP/WARP, large staging, CPU measurement, game patch, cheat, forced call,
worker, box, archive, SQLite/rejected-cleanup change, source fix or deployment.
Box ID/state/expiry/stop receipt are null. No automatic review rejection.
Documentation-only publication needs no build or guest test. Final evidence
is written last after publication, preservation verification and release.
Outcome: unmet; stop after this one closed scope.
