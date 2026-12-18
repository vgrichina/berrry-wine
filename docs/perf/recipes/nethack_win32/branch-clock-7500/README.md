# NetHack branch-clock corpus 7500: input blocked

Status on 2026-12-17: **parentOPEN; no qualified suite entry**.

The requested current-source gameplay snapshot and active WARP could not
start: the authentic clean Save and profile bytes recorded by 5424, 5428
and 5436 are absent locally. The retained historical results describe
successful Saves; they are not the Save bytes. This is input loss before
guest admission, not a measured emulator regression or a failed restore.

Run evidence: `scratch/runs/nethack-perf-corpus-20261217T7500/`.
See [recovery requirements](RECOVERY.md) and the
[dated investigation](../../../../re-notes/nethack-perf-corpus-7500-20261217.md).

The read-only Node 24 audit authenticated the official 2,046,488-byte ZIP
with SHA-256
`c067acbca513961640e0064da21ec41359fda5150533ed53132012d188184ff7`.
All 13 installed files, including the executable, Guidebook and unchanged
`defaults.nh`, match its contents byte for byte. Downloaded media stayed in
memory; no media copy was retained.

All five documented clean Save copies return ENOENT. Six associated
profile/admission paths are also absent. A finite metadata-first scan of
`scratch/` and `test/binaries/candidates/nethack-win32/` covered 303,774 files
and 98,116 directories without errors. It hashed the one file having a
matching Save size; that file matches none of the three Save hashes.
There were no matching Save/profile filenames. Symlinks were not followed;
unindexed compressed payloads and backups on other hosts were not searched.

No source compilation, guest, snapshot restoration, recorder, native replay
or remote box was started. START/MARK/END/FULL/GHASH, fixed work, native
HOST/API/GPS/PNG equality and actual guest Worker exit/join remain unearned.
There is deliberately no `recipe.json` or partial entry in
`scratch/perf-suite/nethack_win32/`.

The preliminary incremental disk cap was 300 MiB with the owner's
1,500,000,000-byte floor. Audit samples were 2,047,766,528 and
2,047,737,856 bytes free, with over 5,400,000 KiB available RAM. No emulator
slots were acquired. These are admission observations, not a bound for a
future recording. A recovered-input investigation must budget its actual
chosen controller and full output chain before launch.
