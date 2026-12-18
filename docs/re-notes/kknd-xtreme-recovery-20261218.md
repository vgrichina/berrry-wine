# KKnD Xtreme demo media restored, 2026-12-18

Owner request 1028 covers both KKnD and KKnD2. The registered Windows
`kknd_xtreme_demo` lacked its installed media on this box. The earlier installer
and payload-manifest paths were also absent. The public installer and complete
16-file game tree are restored. The fresh menu and battlefield route below
now execute; qualified performance evidence remains pending.

The public [Windows Xtreme demo installer](https://archive.org/download/KKNDXT/KKND_XT.EXE)
has now been downloaded again and independently reopened after file and parent
directory fsync:

| Check | Recovered value |
| --- | --- |
| Bytes | 7,737,611 |
| SHA-256 | `b0974e129ab1c02d4fdf7cd202494f39f426a1e08cbd37759db125a9a114248d` |
| SHA-1 | `90222373c1ff06a02509f0d811385c0571e398df` |
| Outer executable | MZ / NE installer, NE header at offset 656 |

All three size/hash pins match the [original intake](kknd-corpus-intake-20261106.md).
The retained file is
`scratch/runs/coordinator-kknd-xtreme-recovery-20261218T0510Z/KKND_XT.EXE`;
that directory contains the bounded JavaScript recovery helper, plan, and
`result.json`. The helper requires HTTP 200, exact size and both full-file
hashes. It preserves any failed download rather than overwriting it.

The subsequent static recovery is retained in
`scratch/runs/coordinator-kknd-xtreme-install-20261218T0513Z/`. Its JavaScript
outer-container parser retains the prior structural checks with the exact
Xtreme source pins and wrapper marker. All 15 embedded ZIP members pass
bounds, framing, CRC and exact stream-consumption checks. The complete
6,991,887-byte IS5 cabinet matches the historical SHA-256. Before writing any
asset, strict chunk decoding and the maintained `tools/is5-extract.js` agree
byte for byte, and all 16 paths, lengths and SHA-256 values match the
[historical payload table](kknd-payload-recovery-20261106.md).

The restored tree is `scratch/game-media/kknd-demo-20261106/installed/`:
16 files, **15,653,500 bytes**. A separate cold process reopens the original
installer, decodes it again and compares every installed byte. Supervised
extraction exits 0 without leaks; both tracked processes are absent. The run
records its unmeasured process RSS explicitly; V8 heap limits do not establish
an RSS measurement.

The existing app's missing `.wine-assembly-browser.json` is restored with the
15 companion file mappings. Every local URL, size, SHA-256 and VFS path was
checked. No registry override is added; the original game's documented `.`
fallback remains available. `lib/apps.js` is unchanged. The source installer,
installed files and recovery evidence must be retained.

This is the Windows Xtreme demo, distinct from the original DOS demo, the
separately recovered KKnD2 demo, and the GOG builds in the owner's post.
No installer or game executed during recovery. No gameplay route is qualified,
no performance was measured, and deployment lists are unchanged. Use the
existing `kknd_xtreme_demo` entry for the next fresh gameplay task. The
historical Python helpers must not be used.


## Fresh menu and Walkover battlefield, 2026-12-18

The restored Windows demo now reaches its 640x480 menu, Evolved mission
selection and the Walkover battlefield through the existing app entry. The
first launch is retained in
`scratch/runs/coordinator-kknd-xtreme-first-launch-20261218T0848Z/`;
its exact pinned module is SHA-256
`09a6cc6d4a706e6126c264f51ce0260bbcc5fd4aa6cc38fd0066224e0ebd6d19`.
It is the shared experimental GML13 build described in
[CPU7984](spelunky-gml13-in-program-cpu-7984-20261218.md), whose retained
body-diff recovery reconstructs it from f9. The run retains compiler facts
and their SHA. Main-default regression qualification remains pending.
No executable, asset, registration or emulator source was changed here.

Use `--app=kknd_xtreme_demo --branch-clock --batch-size=100000` and the
retained module with `--no-build --wasm=...`. The following observed route
reaches the battlefield at batch 3000:

| Batch | Input |
| --- | --- |
| 1000 / 1001 | Enter down / up opens New Missions. |
| 1100, 1150 / 1152 | Move to (225,80), left down / up selects Evolved. |
| 1200, 1250 / 1252 | Move to (255,205), left down / up selects The Walkover — Easy. |
| 1350, 1400 / 1402 | Move to (175,420), left down / up presses OK. |
| 2050, 2100 / 2102 | Move to (320,430), left down / up advances Click to Continue. |

Evidence is
`scratch/runs/coordinator-kknd-xtreme-walkover-start-20261218T0902Z/`.
Its PNG shows the Evolved base, infantry and a vehicle on the battlefield.
The native supervisor records exit 0, both output EOFs, no tracked leaks,
an unchanged module and the disk/RAM observations. Each run takes one
emulator slot; the root's short launch scopes are now closed.

Two controls matter when reproducing this route. The no-input 2000-batch
run reaches credits too, so the earlier 1000-batch menu versus 2000-batch
click screenshots did not prove click causation. The matched Enter run
opens New Missions at 1100 and remains there at 2000. Both are retained in
`coordinator-kknd-xtreme-{null,enter}-20261218T0857Z` under `scratch/runs/`.
Input tracing also disproved the initial coordinate-offset inference;
coordinates were delivered unchanged. Held presses separated from release
worked for the mission controls; immediate down/up gestures did not establish
a menu selection in these attempts.

The subsequent vehicle selection/move attempt in
`scratch/runs/coordinator-kknd-xtreme-owned-move-20261218T0904Z/`
did not establish a clear displacement or owned-unit control. That remains
open, together with a verified gameplay snapshot, complete original WARP,
perf-suite entry and quiet CPU measurements. No timing or speedup claim is
made from the launch logs. The original source media and failed/negative
observations remain retained.
