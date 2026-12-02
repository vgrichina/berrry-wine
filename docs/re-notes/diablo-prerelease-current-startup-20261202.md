# Diablo prerelease current-startup prerequisite, 2026-12-02

Current startup and a visible control consequence remain **unknown**. No guest
was launched. The original `diablo_demo` runtime manifest is complete, but its
source-package provenance remains unresolved. This is a prerequisite blocker,
not an observed emulator failure.

Evidence: `scratch/runs/20261202-diablo-prerelease-current-startup/`;
`fixtures.json` records exact identities and the comparison with the retained
`20261202-diablo1-tier-a/media.json`. All four files match that earlier
observed inventory (59,580,738 bytes total):

| Path beneath `test/binaries/candidates/diablo/` | Bytes | SHA-256 |
| --- | ---: | --- |
| `DIABDEMO.EXE` | 835584 | `a3fa860165b4fe1add7b89f46173328e33b251087e7b240268f62c13fab0c872` |
| `STORM.DLL` | 157696 | `19b6fd07a3ce20e0ff7aa8ef1f37f3f8e3589bae74f25412277fc6f30f3d0f7e` |
| `DIABLO.EXE` | 58586610 | `656a2d4be482d57300f09eaa95db1c8e820590140181e98eae71299950c239a2` |
| `DIABLO.TXT` | 848 | `f6a326015986968e0c49d8da996a503fc3be70c54ff3efa4253da98dde827487` |

The exact missing provenance fixture is
`test/binaries/candidates/diablo/diablopr.zip`; a case-insensitive filename
search under `test/binaries`, including ignored and hidden files, found no
`diablopr.zip`. The local `.candidate-source.json` has SHA-256
`515d6b8ee69da8c26ec7ccf76231b46735dfba23b5e202405ccf15a3d65f91c4`.
It records source page `https://archive.org/details/Diablo_1020`, package
`https://archive.org/download/Diablo_1020/diablopr.zip`, and package SHA-1
`3116e614824b7bca73e24f41e09b61c7c012ac04`. These are local source-record
claims; the remote page/package was not contacted or independently verified.
Matching the prior installed-file inventory does not prove derivation from
that package. The retained preparation explicitly makes the same distinction.
The task-grooming note's [Diablo assignment](dashboard-cpu-light-task-grooming-20261202.md)
says to reconcile installed identities with that source and stop on unresolved
provenance.

Recovery prerequisite: make the authentic package, or an independently verified
source-to-installed-file receipt, available through a separately authorized
recovery step. For the package route, verify its recorded SHA-1 first, then
compare its `DIABLO.EXE` and `DIABLO.TXT` with the installed hashes above and
establish that its original extraction yields the recorded `DIABDEMO.EXE` and
`STORM.DLL`. The local source record describes running `DIABLO.EXE` once to
extract those two files; no extraction, media replacement, download, or laptop
request occurred here. Keep the four existing payloads intact. The notes call
this August 1996 while source metadata says October 1996; this check does not
resolve that date discrepancy.

Once provenance is resolved, the already documented original route is New
Game → Warrior → ordinary WM_CHAR name and Enter → Tristram → ground walk or
inventory. [diablo-demo.md](diablo-demo.md) supplies the historical controls;
`--async-mm-timer` is required. Those historical observations are not current
gameplay evidence. Any later run must first coordinate source read ownership,
admit and pin the current full module/facts pair with the maintained helper,
and use the maintained nested route scope and native supervisor. None of those
runtime admission steps was attempted because this prerequisite failed.

No current module/facts pair was tested; loaded-build identity, actual input
batches, captures and gameplay closure metadata are null or empty in
`result.json`. No gameplay consequence was observed or inferred. No code,
tools, media, perf-suite entry, or dashboard registration was changed. The
candidate manifest still lacks `diablo-demo`; that separate registration gap
does not diagnose startup. No emulator slots or boxes were acquired, and no
closed endpoint was contacted. Evidence remains below 100 MB and free disk
above 6 GB.
