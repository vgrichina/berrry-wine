# KKnD Xtreme demo media restored, 2026-12-18

Owner request 1028 covers both KKnD and KKnD2. The registered Windows
`kknd_xtreme_demo` lacked its installed media on this box. The earlier installer
and payload-manifest paths were also absent. The public installer and complete
16-file game tree are now restored; fresh gameplay remains untested.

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
