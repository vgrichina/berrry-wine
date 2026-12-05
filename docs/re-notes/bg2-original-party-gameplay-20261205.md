# Original S75301 restore and observed party movement

Evidence: `scratch/runs/bg2-original-party-gameplay-20261205T175023/`.
One fresh native run restored the original S75301 and demonstrated ordinary
party movement in the crystal chamber. This is Windows 98 WebAssembly emulator
compatibility work; guest input serves only the emulated game.

The published `tools/bg2-saved-config.cjs` from `aaf24df01` constructed exactly
the six original autosave mounts. The eight unintended quicksave mounts were
excluded, while all eight files stayed unchanged. Fingerprint checking was
unchanged. The original module SHA-256 remains
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`;
the original S75301 remains
`9fea6df80ae52cf263abdc60ad56194482542301b7fd88d3a9013d75b9aedb9f`.

Fresh run-local preparation authenticated all 166 historical source rows
(148 unique) from `8aff1f1989565463523338519e5c84c39e7676e8` plus the original
0427 patches. Published `tools/bg2-runtime-startup.cjs` from `122bc3823`
transferred those bytes in memory to Workers, without inherited recovery
preloads. No historical launcher or predecessor1854 script was executed.
Parent imports refused unprepared repository sources. The runtime import
receipt separately identifies current pngjs dependency bytes; these are not
claimed as recovered historical package identities.

On Node 24.18.1, the unmodified snapshot session completed full restore at
S75301: 47,816 pages, six instances and 19 host parts. Personally inspected
`before.png` before any game input. It exactly matches the historical restored
scene SHA-256
`02d293c2a067d58f51a8426f2c454f1620a02049743584715c4236d310b55ee5`.
This closes the reconstruction task's offline-only full-restore question for
this recorded native configuration.

## Visible consequence and limits

Every command was acknowledged before its dependent command. The first portrait
click `(755,49)` and ground order `(502,123)` did not establish movement in the
first 500-batch interval. Balanced Space down/up visibly paused the game;
a click at `(377,58)` and another balanced Space down/up unpaused it.
The complete 22-command sequence, exact batches and replies are retained in
`commands.ndjson`, `acks.json` and `guest.log.gz`.

Personally compared `selected.png` at S75321 with `visible-selected.png` at
S76401: the right-side party sprite moved up-left, with its ring moving from
approximately `(698,202)` to `(649,178)`. The crystal pixels in rectangle
`[220,210,480,390)` are byte-identical across those captures (46,800 pixels),
so this is movement against fixed scenery. The displaced sprite and ring,
rather than an ACK or cursor change, establish the consequence. Further ordinary
continuation reached S77401; `movement.png` was also personally inspected.
No arrival at a particular destination, new quest, combat, area transition,
strict memory/import identity, browser parity or audio qualification is claimed.

## Checks, preservation and closure

All 665 original input pins matched before the run and after shutdown, including
645 installed game files, module, snapshot, six autosaves, eight quicksave files
and the four original T-797f7d86 recipes. Constructor tests passed eight checks;
the startup loader passed four focused tests; the locked project build passed.
No emulator code change was needed.

The single run held weighted slots 1 and 2, with a 600-second native deadline,
finite cleanup and `/home` disk monitor at 1,560,000,000 bytes. It quit by
acknowledged command; guest, native supervisor and launcher exited 0.
All recorded child PIDs and the launcher were absent afterward, the watcher
closed and both slots were released. Guest output inherited one PTY; separate
stdout/stderr EOFs were not independently observed. No stale endpoint was used.
The disk monitor sampled a minimum 5,838,057,472 bytes free; this is a sampled
minimum, not a continuous-space guarantee.

Historical1322 remains UNKNOWN. Rejected BG0416 EVERY part, including
`/tmp/bg2-0416-reading.txt`, was untouched; qualified/OPEN/UNKNOWN evidence and
peer WIP were preserved. No new snapshot, WARP, media/source copy, worker,
Wine reference or box was created. Box ID/state/expiry/stop receipt are null.
The supplemental original-game perf-suite entry links the four unchanged
recipes and this movement evidence; no CPU measurement is claimed.
