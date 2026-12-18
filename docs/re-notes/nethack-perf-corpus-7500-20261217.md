# NetHack perf corpus 7500: authentic input missing

This is Windows 98 emulator guest input/render/file compatibility and
performance engineering. A fresh single-task investigation on 2026-12-17
stopped before runtime admission because the required authentic clean Save
and profile bytes could not be found. **parentOPEN**; no current-source
gameplay snapshot, active WARP or perf-suite entry was earned.

The initial strict pull of origin/main returned already up to date at
`ffb82765b92125bd814a9dfb239275fad576c8ac`. Physical peer WIP was preserved;
the run retains its compressed relevant binary Git diff. No peer Host,
Worker, recorder, delta-pipeline or FPU source was edited, compiled or run.
No agents or workers were spawned.

The official ZIP's complete SHA-256 matched the existing documented pin,
and all 13 installed files matched its decompressed bytes, including the
executable, `nhdat`, Guidebook and original configuration. The read-only
audit used Node v24.18.1 and retained only authentication metadata. It did
not write downloaded game media.

FIRST5424's 18,588-byte T:2 clean Save and its redundant 5428 import are
missing. The later 5428/5436 clean Saves and redundant 5436 import are also
missing: five documented paths all return ENOENT. Six associated
profile/admission paths are absent. Their historical results and recovery
notes survive, but the result hashes cannot substitute for original bytes.
A bounded local scan checked 303,774 files and 98,116 directories without
errors; its one exact-size raw candidate matched none of the three Save
hashes. It did not follow symlinks or claim to search every compressed or
remote backup. No failed5444 runtime or endpoint was used.

The missing input is the direct causal blocker to the requested clean
restore route. Disk was above the owner's floor in both audit samples;
resource admission was not used as a substitute blocker. No game/emulator
slot or remote box was created. Snapshot restoration, actual
START/MARK/END/FULL/GHASH, fixed work, native HOST/API/GPS/PNG and actual
guest Worker exit/awaited joins remain untested. No CPU or FPS claim follows.

[Recovery requirements and exact hashes](../perf/recipes/nethack_win32/branch-clock-7500/RECOVERY.md)
identify FIRST5424 as the preferred starting-room checkpoint. Restore its
unchanged bytes and metadata from a retained backup/laptop before another
fresh route. No Save, map, RNG, guest memory or lock was edited; no new
character or replacement Save was manufactured. Daily pruning may explain
the missing non-`.sav` exports, but no per-file deletion receipt was found.
The audit does not identify a deleting process.

Evidence: `scratch/runs/nethack-perf-corpus-20261217T7500/`, notably
`save-admission.json`, `media-authentication.json`,
`source-and-resources.json` and the run-local `audit.cjs`. This notes-only
publication needs no code build or new tracked regression test; its focused
checks authenticate inputs and verify the missing-path observations.
Final publication, Telegram API acceptance, evidence inventory and box fields
are recorded there, with `result.json` written last. Box ID, state, expiry,
create/delete time and stop receipt are all null.
