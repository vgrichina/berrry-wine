# Zuma Deluxe: recovered route; next level remains untested

The single fresh original on 2026-12-05 ended during startup, before any guest
input or screenshot. There is no new Level 1-2 gameplay or demonstrated emulator
compatibility defect. Evidence is under
`scratch/runs/zuma-next-level-visible-gameplay-20261205T222859/`.

The retained [Level 1-1 completion](zuma-first-level-progression-20261202.md)
remains historical proof. This worker personally inspected its `after-third.png`
(empty chain, score 1044, green meter, +140 COMBO ×2) and `final.png`
(Level 1-1 Stats: points 19640, combos 5, max combo 4). Neither image shows
Level 1-2. The Stats OK button is visible; no transition click was recorded.

## Exact historical input recovery

`prior-route.json` recovers the submitted ordinary command arrays from completed
events in `scratch/usage-watch/goal12-20261202-zuma-first-level-progression/events.jsonl.gz`,
pins that compressed log, and checks the accumulated batch boundaries. This
recovers profile/menu timings absent from the earlier prose. It executes no guest.

Historical execution used cooperative threads, 512 MiB, 1024×768,
`--batch-size=200000 --tick-ms-per-batch=16.6666666667 --entropy-seed=1234`.
Its module was SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.

| Batch before action | Historical command and subsequent advance |
| --- | --- |
| 0 | Eight `step 100` requests; title capture at 800. |
| 800 | Click (510,725); advance 30; ordinary G/A/L keypresses; advance 10. |
| 840 | Click profile OK (387,400); advance 30. |
| 870 | Click Adventure (830,204); advance 45. |
| 915 | Click stage Play (918,727); advance 90. |
| 1005 | Click instructions OK (894,727); advance 90. |
| 1095 | Click (510,450); advance 180 to active chain at 1275. |
| 1275 | Move (220,550); advance 1; click; advance 225 to score 762 at 1501. |
| 1501 | Move (840,260); advance 1; click; advance 205 to score 960 at 1707. |
| 1707 | Move (840,80); advance 1; click; advance 100 to empty chain at 1808. |
| 1808 | Advance 300; Stats capture at 2108, then ordinary quit. |

These are historical batch boundaries, not frame counts or performance. The
game's installed readme documents mouse aim, left fire, right swap, matching
three balls and clearing the remaining chain after filling the meter. A future
attempt must visually gate each scene and split advances into at most five
total outstanding guest batches, with balanced consumed input edges. Replacing
the historical convenience clicks with separated edges may change the timings.

## Recovery limits and sole current attempt

The earlier `ordinary3/gameplay.wasnap.gz` at batch 1502 is missing at its
recorded path. The completion run saved no snapshot. Its recorded module path,
`build/wine-assembly.wasm`, now contains another module. Its recorded compressed
source patches and preflight pins are also absent from that run directory.
Their recovery is unknown; no fingerprint was overridden, no snapshot was
restored or copied, and no existing evidence was changed.

The current maintained module passed `watx-facts --verify-build` with 153 inputs:
SHA-256 `d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
The actual Node was v24.18.1. The original executable and BASS retain the hashes
in the [earlier gameplay note](zuma-current-gameplay-20261202.md). All 380 game
tree files and four shared DLLs were pinned and checked unchanged after closure.
Runtime source identities, Git identity, relevant binary diff and untracked
runtime-source patches are retained; there was no production source change.

Admission observed 1,552,367,616 bytes free, estimated 4 MB peak writes and used
a 1,510,000,000-byte native disk guard above the owner's 1.5 GB floor. No build,
WARP, memory dump, snapshot, module/media copy or download was made. Slot 1 was
held through the maintained native supervisor; slot admission was bounded at
180 seconds, CLI at 570 seconds and native runtime at 600 seconds.

The persistent nonce channel submitted immutable atomic requests and awaited
each ACK, with at most five outstanding batches. Ping and 45 five-batch requests
were acknowledged through batch 225. The next five-batch request had no ACK.
At 22:31:57.282 UTC the supervisor received SIGTERM and forwarded it to its
owned guest process. Its sender is unknown. The receipt excludes its own
deadline and disk guard as the recorded cause; minimum sampled free space was
1,542,447,104 bytes. The CLI logged orderly signal shutdown at batch 227,
native exit was 0, and both output streams reached EOF. This does not establish
completion of the outstanding request or normal gameplay quit. Controller
outcome is UNKNOWN; it closed without resend, stale contact or another original.

All owned processes were verified absent, the emulator slot was released, and
no watcher remained. There are no new gameplay screenshots, level transition,
score/input consequence, persistence or performance claims. Box ID, state,
expiry and stop receipt are null. The recovered historical route is the useful
output; next-level gameplay remains unfinished.
