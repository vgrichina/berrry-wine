# DemonStar original Windows shareware — 2026-12-19, worker 8880

Investigation evidence: `scratch/runs/demonstar-original-shareware-8880-20261219/`.
Outcome: authentic original installed normally, but launch is blocked by the
emulator's missing MIDI SysEx transport. No playable movement/consequence or
normal game Quit was reached. No permanent app registration was added.

## Authentic original package

Before acquisition, case-insensitive DemonStar/Demon.Star searches of
`lib/apps.js`, `TODOS.md` and all Markdown investigation notes found no existing
registration or note. Strict SSH pull of `origin/main` succeeded on `main`.

The [current developer page](https://www.mking.com/DemonStar.html) distinguishes
the 1997 original and 1999 edition from its modern Steam remaster. That Steam
product and paid/registered content were not acquired. The authentic legacy
[publisher shareware installer](https://www.mking.com/download/demonstar/demonshr.exe)
remains downloadable: HTTP 200, 3,476,080 bytes, SHA-256
`ce1d60a633211c29bf248af5e487073102f7ee3df0cf9e06d3d7288752e26337`.
Its Inno metadata identifies Mountain King Studios, DemonStar 4.04 and the
shareware setup, rather than a modern port or third-party installer.

The full binary from the
[2005-10-26 archived publisher URL](https://web.archive.org/web/20051026223712id_/http://www.mking.com:80/download/demonstar/demonshr.exe)
is byte-identical. Its response explicitly reports that 2005 Memento date;
`archive-identity.json`, archive response headers and `archive-cdx.json` retain
the checks. SHA-1 is `d90b4bd518175a6470ed2dae1a723dd8b505e923`, agreeing
with the historical CDX digest. The separate HTML request redirected to
[the publisher's 2022 page](https://web.archive.org/web/20220829193653id_/https://www.mking.com/DemonStar.html),
whose Demo button links the same installer. That page is **not** claimed as
2005 HTML evidence. The 2005 binary, its period metadata and included documents
establish identity.

All 15 original payload members passed Inno checksum verification. Every member
was separately extracted for size/SHA-256/timestamp inventory, then removed;
`package-manifest.json` records the full 17,212,312-byte uncompressed closure.
The retained compressed installer is the unique recovery source; its duplicate
archived download was removed only after complete byte equality. The largest
temporary member was 8,514,940 bytes. Retained downloaded bodies remain below
16 MiB. No partial payload was substituted for installation.

Members include `ds.exe`, `DSTAR.HLP`, `IFC22.dll`, `demon1.ifr`, five GLB data
files, two player bitmaps, the README and three publisher Internet shortcuts.
Their dates span 1999–2004; `ds.exe` is dated 2004-06-21. The README identifies
Mountain King Studios (1999–2003), Windows 95/98/ME/2000, DirectX 5 or later,
Pentium 200, 32 MB RAM and 40 MB disk. It directs play instructions to the
shipped help. Installation must therefore use the genuine Inno installer UI
and ordinary defaults, rather than an extracted executable shortcut.

The included README's shareware terms require purchase or deletion within
30 days. The purchased edition has additional levels and music. Individual
users may give complete copies without charge; rackware/CD distribution needs
publisher approval. Original files may not be modified, and files may not be
added to the distribution. No explicit reverse-engineering permission is
inferred. No guest disassembly, binary patch, configuration/registry seed,
paid unlock or Wine reference run was used. Any installer licence screen must
also be respected before continuing. This work concerns Windows 98 emulator
compatibility and ordinary guest input, not real input capture or security
research.

## Main build repair and actual source identity

Initial canonical source: `a247b547fbf0611dad219c108b40a8d1538a4715`.
The Git-backed read-only source view excludes physical foreign WIP. The first
Node 24.18.1 locked build failed before compilation: the published Dink feature
review `~…~x.json` anchored the old `23be…` apps hash, while the preceding
published comment-only review `~…~w.json` ended at `ad5c…`.

After the former owner released the file, this worker claimed only that review
and corrected its predecessor to the actual published hash. Its reviewed
`lib/apps.js` output hash `ba7377bd…` remains unchanged; no app/runtime code was
edited. The actual original-anchor reversion, wrong-anchor and duplicate-step
controls reject; the corrected complete chain passes. Existing chain/refusal
tests and all 14 producer-revision controls pass. Full
`flock /tmp/wine-build.lock bash tools/build.sh` passes under Node 24, including
all build gates. Commit `55279f9a5` was immediately strict-pulled and pushed.
That file's ownership was then released.

The tested canonical Git-plus-owned view retains its module, complete compiler
facts and generated map. All 162 compiler inputs and compiler/module provenance
verify. Module SHA-256:
`5d2418d167cefbd06523f3e5efd500bbcb7e7aac11738f244a87ed782f81596b`.
The shell's default Node 20 and dangling Node 24.22 symlink were bypassed using
the existing explicit Node 24.18.1 executable. An initial perf validation
against physical foreign WIP correctly refused a changed FPU source; rerunning
through the same canonical view passes without adopting or editing that WIP.

## Runtime and performance status

One fresh ordinary installer scope has a finite 600-second admission deadline:
2026-12-19 02:24:45.560 UTC. Start floors are 1.95 GB free disk and 2.5 GB
available RAM; runtime floor is 1.75 GB. All three emulator locks are required
below 2.2 GB; no partial set is held while waiting. The native supervisor and
explicit `/opt/google/chrome/chrome` use a fresh disk-backed profile and canvas.
The local installer descriptor requests real child processes through the
existing `spawnProcesses` policy; no silent no-child success route is accepted.
Clocks, rendering, quality and guest state use ordinary defaults.

`scratch/perf-suite/demonstar-original-shareware-8880/demonstar_original_shareware/recipe.json`
is an **UNREADY preparation**, validated with zero measurement recipes and
`targetMet:false`. There is no exact gameplay window, snapshot/WARP proof,
guest/presentation denominator, quiet-box CPU result or FPS claim.
No benchmark box was created: box ID/state/expiry/stop receipt are all null.

### Closed diagnostic original

Original 1 was admitted at 02:20:06.243 UTC with 2,132,471,808 bytes free and
5,247,440 KiB available RAM, holding all three locks. The installer licence was
read through its final page before acceptance. Clause 1(b) explicitly prohibits
reverse engineering/decompilation/disassembly except as allowed by law. Only
visible UI and public emulator host APIs were used; no guest code or payload
inspection was used to investigate its execution.

The genuine setup completed at its default `C:\Program Files\DemonStar_Shareware`
directory. Both installer processes exited with code 0, retired their runtimes
and released memory without forced retirement. Setup has no launch checkbox;
its completion page directs launch through the installed icons. The genuine
`demonstar (shareware)` desktop shortcut was opened using trusted ordinary mouse
clicks. No extracted substitute or borrowed installed state was launched.

At 02:26:42 UTC the guest created **DemonStar v4.04 Shareware**. The public host
import `midi_header` then threw `MIDI SysEx transport unsupported`, triggering a
fatal runtime report. `lib/host-audio.js` deliberately rejects operation 3
because its synthesizer has no SysEx receiver. The production WAT routes
`midiOutLongMsg` to that operation. The existing public synthetic regression
`test/test-midi-out-long-msg.js` passes on the exact canonical source: real
handle/header preparation reaches this rejection, while invalid handles,
invalid/unprepared headers and false-DONE controls remain enforced. This is
an independently reproduced missing transport, not evidence that ignoring the
request would be correct.

The [period Microsoft API reference](https://learn.microsoft.com/en-us/previous-versions/ms711629%28v%3Dvs.85%29)
documents Windows 95 support and delivery of a system-exclusive buffer to the
selected MIDI output device. Its completion/ownership contract requires real
transport work. No silent success, audio-disable setting or speculative error
return was substituted. A later repair needs an actual synthesizer SysEx
receiver and public lifecycle tests; any essential behavior not established by
public documentation requires a real Windows VM reference, never Wine.

The failed scope was closed immediately at 02:26:43 UTC; its endpoints were
never contacted again. Chrome exited normally with code 0, close acknowledged,
output drained and no signals. Native supervision records exit 1 for the
observed guest failure, no leaks, no guard trigger, and minimum sampled free
disk 2,052,300,800 bytes. All tracked PIDs are absent and the owned temporary
profile is removed. Locks were released by process exit. One original was run;
the reserved second original was not used because no causal transport repair
was implemented. There is no normal game Quit claim.

Selected evidence: `installer-welcome.png`, `03-license-scroll-two.png`
(no-RE clause), `12-license-scroll-end.png`, `installer-readme.png`,
`installer-complete.png`, `demonstar-sysex-fatal.png`, `events.jsonl`,
`public-sysex-contract.log`, `terminal-audit.json` and `native/receipt.json`.
The installer and full member manifest are the recovery source; rerun the
genuine installer with ordinary defaults. The README's 30-day shareware limit
continues to apply. No benchmark box was created or left running.
