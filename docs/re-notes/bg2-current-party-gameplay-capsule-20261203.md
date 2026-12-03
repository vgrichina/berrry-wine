# BG2 current party gameplay capsule, 2026-12-03

**Party walking and both snapshot restores passed; strict FULL replay failed,
so this recording is not queued for performance measurement.** No concrete
released-source defect was established and no production code was changed.

Evidence: `scratch/runs/20261203-bg2-current-party-gameplay-capsule/`.
This is original-game compatibility/performance work in the Windows 98
emulator. Ordinary guest input does not capture real-user input.

The ordinary full `flock /tmp/wine-build.lock bash tools/build.sh` passed,
and the build lock was released before gameplay. The current canonical module
is SHA256 `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`;
its maintained snapshot twin is
`81160253c01e0b30e7de87aa4c97f7e955f385ec3e4b027e24ad14068fae3217`.
Qualified absolute Node 24.18.1/libuv 1.52.1, the current original 644-file
support manifest, all 645 original files and actual CLI-mounted standard
inputs were checked. No historical module was substituted.

The earned checkpoint, batch 14751 / SHA256
`4f93a81cf806c1ecacb49bbec6b42d542bf5f41270f13d993034b1c088665cf7`,
restored successfully on the current ordinary build: six instances, 19 host
parts, with module, run configuration, host schema and restored-part digest
validation enforced. No fresh opening fallback was needed. Ordinary Select
All (balanced VK187) selected both party portraits. A fresh snapshot saved at
14772 and then restored successfully in a separate recording process.

The personally inspected rolling captures show both selected party actors
walking along the dungeon walkway after ordinary ground clicks. At batch
14972 they have moved from the cage-side start to the lower-right walkway;
at 15172 they have moved farther along the right side. The cage geometry
stays fixed. Dialogue choices have ended; the small message history remains
visible. This establishes player-directed group movement, without a combat,
audio or browser claim.

The recorded window is 14772..15772, original guest time 164255..175728 ms:
**11,473 guest ms and 343 presentation events**, corroborated by the original
CLI counters, all six raw mutable-global observations, snapshot GLOB and WARP
getter returns. Main advances 4271→4614; the other five counters stay zero.
The 1001 batch MARKs and 7137 run calls are not frames. The retained final
capture is batch 15773, one ordinary batch after END; its review journal also
records the inspected intermediate positions. Only one PNG is retained.

The maintained WARP audit confirms one SNAP, balanced crossings, contiguous
MARKs, final HASH/END and exact EOF. The single WARP is 139351500 bytes,
SHA256 `c95b574d5183ef1acc00cae8bd060efe70ee5dfedf1efa7655f17000157bfd9a`.
However, maintained strict replay diverges at event 1117966, word 34837843,
after batch 15772: full memory `604e0383:8b9e0894` versus recorded
`90eabc53:480b64be`. Every crossing and both all-mutable-global boundary
comparisons completed before the hash failure. This does not qualify WARP
correctness. The allocation-aware bounded export-scan policy is retained;
whether its coverage or another recorder behavior caused the mismatch is
unresolved. No historical module, changed hash mode, relaxed comparison or
modified WARP was substituted. No measurement recipe or quiet queue was
published; existing suite files were untouched.

The first owned proof checker compared END memory at the last MARK, before
the recorder's final synchronization. That failed scope is retained. A fresh
proof corrected only this observation order and reached the actual maintained
FULL-hash rejection above. Replay timing was disabled (`now:()=>0`); no CPU
counters were collected. Neither proof failure was a game-process failure.

Finite bounds were declared before launch. The checkpoint scope used action
480s, ACK45s, independent quit540s, CLI600s, native620s and cleanup630s. The
record scope used action1200s, ACK90s, independent quit1260s, CLI1320s,
native1340s and cleanup1350s; max16000 batches, unchanged batch100000 and
10ms batch clock. Proof scopes had native620s/cleanup630s. The copied
`command.json` bounds subobject has stale inherited values; actual arguments,
executed controller, board declaration and `plan.json` retain the true bounds.
Each scope held one weighted slot; disk guard reserved 400MB above the 6GB
floor. Lowest sampled free space was 7227879424 bytes.

All 55 actual CLI commands ACKed; keys and mouse pairs balance. Both game
processes acknowledged quit, finished stdin, reached both EOFs and closed0.
Their four native receipts closed0/no leaks; both proof receipts closed1/no
leaks. All 16 tracked PIDs are absent; slot1 was free at postflight. The
recording's outer tool returned143 after successful native closure; its
signal cause is UNKNOWN. No retired endpoint was contacted.

Capture Git identity is `5c597140cf840e1de8772732c8ed789c3991f31e` plus the
retained binary/new-source patches. All 645 originals, 27 standard inputs and
826 actually read paths matched postflight. Shared actual reads also match
the predecessor handoff. One broader source pin, `tools/fetch-fixture.js`,
changed under its other owner after preparation; it was not an actual runtime
read. These are observed identities, not a source lease or blanket
immutability claim. `capsule-recipe.json` and `RECOVERY.md` preserve the
failed-capture recipe and recovery paths. No browser, download, guest write
or patch, forced call, alternate clock, worker, benchmark box or deployment
was used. Box ID/state/expiry/create/delete/stop receipt are all null.
