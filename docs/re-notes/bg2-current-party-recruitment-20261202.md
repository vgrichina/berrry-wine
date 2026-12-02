# Baldur’s Gate II: current ordinary startup blocker, 2026-12-02

Task T-c2cdfca7. One fresh registered `baldurs_gate2_demo` runtime stopped
before the main menu. **Recruitment failed to reach gameplay:** there is no
current cage-exit, Imoen, Minsc portrait or XP evidence from this attempt.
Evidence: `scratch/runs/20261202-bg2-current-party-recruitment/`.

The initial step ending at batch 2100 logged guest thread T5 crashing at
EIP `0x434e62`: `Missing or unsupported named wait entry`. The recorded stack
names `ThreadManager.waitSingle` (`lib/thread-manager.js:2112`), called by the
cooperative `wh.wait_single` wrapper (`test/run.js:5950`). That source guard
rejects an absent/unsupported/error-bearing entry or missing clock metadata;
which predicate failed and its upstream cause remain unknown. Both personally
reviewed 800×600 captures were uniformly opaque gray. The duplicate was removed;
`final.png` retains the final capture and `image-review.json` records both hashes.

After the first gray capture, one additional 1000-batch wait was issued in
the same shell request that retrieved the crash log, before that log was
reviewed. Final batch was 3100. Once the error was reviewed, only quit followed.
No mouse, keyboard or dialogue control was sent. No second runtime or repair
was attempted; historical recruitment descriptions supplied no current evidence.

The entry-observer owner explicitly released the runner before this cohort
was captured. A full ordinary build passed while holding `/tmp/wine-build.lock`,
retained through the route, child closure and postflight. Runtime Git was
`98d9611bc3fe49c10845f97bf4020349476e26dc`; `source.diff.gz`,
`new-source.patch.gz` and 6,091 source/dependency pins preserve the dirty cohort.
The canonical module/facts pair passed strict provenance checks for 152 inputs:

- Module SHA-256: `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
- Facts SHA-256: `2c2708c214fec9eafe9dcc72bb39d31ab010aa690060f2dbc6b8553aa10fed25`.
- BGMain.exe SHA-256: `944db091d82c6144db8c9a21c085e4504bdc549fca8003c31e309646567bb98b`.

All 645 originals (850,839,386 bytes) matched the existing retained inventory
before and after; support pins also stayed unchanged. No media was fetched,
edited or copied. The CLI's existing BG1 compatibility checks refused both
expected-byte comparisons for this executable, so neither profile patch applied.
No cheats, guest memory/register edits, forced calls, imported saves or binary
patches were used. This was emulator compatibility investigation of the original
guest game only.

The 512 MiB cooperative CLI took weighted slot 1, with caps of 350 seconds,
25,000 batches and native cleanup by 390 seconds. The batch cap allowed bounded
headroom beyond ordinary2's historical 17,701-batch movement endpoint. All six
commands received matching acknowledgements, including actual quit, followed
by stdin end. The CLI closed exit 0 with both output streams at EOF; controller,
slot, native wrappers and locked outer launcher also closed normally. Both
native receipts report no leaks, all seven owned PIDs are absent, source/media
drift is empty, the watcher joined, and both lock-release probes passed.
**Normal cleanup does not change the guest failure outcome.**

Evidence is below 60 MB and sampled free disk stayed above 6 GB. No snapshot,
WARP, browser, benchmark, timing, deployment or general playability claim.
Box ID, state, expiry, creation/deletion times and stop receipt are all null.
