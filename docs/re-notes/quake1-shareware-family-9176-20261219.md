# Original Quake shareware family (9176, 2026-12-19)

Local registrations: `dos_quake` (existing ID, recovered original media),
`winquake_shareware` (original Windows software renderer), and
`glquake_shareware` (original GLQuake). No desktop/public-list or deployment
change. These are compatibility observations, not performance measurements.

## Original media and recovery

The three complete original packages remain at
`scratch/runs/coordinator-quake1-media-20261219T0718Z/`. Provenance is the
idstuff mirror on gamers.org; publisher authentication is **UNKNOWN**.

| Package | Bytes | SHA-256 |
|---|---:|---|
| quake106.zip | 9094045 | ec6c9d34b1ae0252ac0066045b6611a7919c2a0d78a3a66d9387a8f597553239 |
| wq100.zip | 344416 | 5c8809247c65d627608a71bed3b1ca9ecabe06843051ba2c75b6753dba698944 |
| glq1114.exe | 402432 | a0396e30d68b0df469080466b0ec26baf8e69e4e73c0fbdcee21680f432321b8 |

Sources: `https://www.gamers.org/pub/idgames/idstuff/quake/quake106.zip`,
`https://www.gamers.org/pub/idgames/idstuff/quake/wq100.zip`, and
`https://www.gamers.org/pub/idgames/idstuff/unsup/glq1114.exe`.

7-Zip 23.01 extracts both ZIPs, the embedded LZH archive at offset 1945 in
`resource.1`, and the PE resource/MsLZ GLQuake payload. No installer was
executed. Original `deice.exe`, `install.bat`, `resource.dat` and the SFX are
retained in their complete original archives. The run retains extraction logs.

Recovery uses the verified packages above, not a source port or retail data:

```sh
mkdir -p scratch/runs/quake1-recovery/media test/binaries/shareware/quake1-original/quake
7z x -oscratch/runs/quake1-recovery/media quake106.zip
7z x -otest/binaries/shareware/quake1-original/quake scratch/runs/quake1-recovery/media/resource.1
7z x -otest/binaries/shareware/quake1-original/quake wq100.zip
7z x -oscratch/runs/quake1-recovery/gl glq1114.exe
# The nested MsLZ output named GLQUAKE is the original GLQUAKE.EXE.
cp scratch/runs/quake1-recovery/gl/GLQUAKE test/binaries/shareware/quake1-original/quake/GLQUAKE.EXE
7z x -tPE -oscratch/runs/quake1-recovery/resources glq1114.exe '.rsrc/DLL/*'
7z x -oscratch/runs/quake1-recovery/notes scratch/runs/quake1-recovery/resources/.rsrc/DLL/GLQNOTES.TXT
7z x -oscratch/runs/quake1-recovery/3dfx scratch/runs/quake1-recovery/resources/.rsrc/DLL/3DFX.TXT
cp scratch/runs/quake1-recovery/notes/GLQNOTES test/binaries/shareware/quake1-original/quake/GLQNOTES.TXT
cp scratch/runs/quake1-recovery/3dfx/3DFX test/binaries/shareware/quake1-original/quake/3DFX.TXT
node tools/gen-tree-manifest.js test/binaries/shareware/quake1-original --exe=quake/QUAKE.EXE
mkdir -p test/binaries/dos-games/quake
# Only when the old path is absent, create the local same-media alias:
ln -s ../../shareware/quake1-original/quake test/binaries/dos-games/quake/game
node test/test-quake1-shareware-family.js
```

Run from the repository root; the first three commands expect the verified
package paths supplied explicitly (or packages in the current directory).
Never overwrite an existing shared inode. No game executable/data was patched.

`SLICNSE.TXT`, `LICINFO.TXT`, original README/READV106/HELP/TECHINFO/ORDER,
WinQuake's WQREADME/WQ.BAT, and GLQNOTES/3DFX notices are retained. The
shareware license restricts disassembly and public/commercial use; this task
used runtime observations only and publishes no game media. WQREADME lists
seven required runtime files including the executable (six companions); all
nine ZIP members are retained. Both Windows entries use `c:\quake` as cwd
and executable directory. GLQNOTES identifies GLQuake v0.97 / Quake v1.09 and
explicitly says not to install the bundled OPENGL32.DLL on non-3dfx systems.
That driver stays inside the retained original package/resources, outside the
mounted game tree; GLQuake uses the emulator's system OpenGL implementation.

## One shareware PAK

All three variants read this same physical file:
`test/binaries/shareware/quake1-original/quake/ID1/PAK0.PAK`.
The retained DOS root `binaries/dos-games/quake/game` is a filesystem alias
to that same directory; `dos-final-alias-proof.json` proves the complete
16-file DOS closure resolves to the same original physical media. This
preserves the existing DOS-root contract. The first run used the direct
common root; both root spellings yield the same guest-relative file names.

Its length is **18689235**, SHA-256
**35a9c55e5e5a284a159ad2a62e0e8def23d829561fe2f54eb402dbc0a9a946af**.
The run's `pak-inventory.json` records every one of the 339 directory entries,
its offset, length and full content SHA-256. Bounds and directory framing
were checked. There is one PAK in the mounted tree, no pak1, no loose
registered `gfx/pop.lmp`, and no episode 2/3/4 maps. No retail data or mods
were added. The DOS normal-exit screen explicitly reports one fourth of the
epic. The Windows generated manifest maps the same host PAK to
`c:\quake\id1\pak0.pak`; DOS mounts that host path as `ID1/PAK0.PAK`.

## Runtime and evidence

Evidence root: `scratch/runs/quake1-shareware-family-9176-20261219/`.
All variants receive separate fresh finite 600-second native supervisor
scopes (GLQuake also receives its one authorized corrected scope), 580-second in-process limits and one weighted emulator lock, run
sequentially. Default registered CPU/clock/audio/video settings are preserved.
DOS retains its pre-existing 15 MIPS/386, BLASTER and `-nocdaudio` registration.
Windows uses batch size 20000, max batches 1000000, service-clock defaults;
no safe-mode/disabled-audio or video fallback flags were introduced.

Canonical Git source is pinned in `source-base.txt`; the maintained prior
Git source-view loader is reused with only owned registry/metadata/test/review
files admitted. Foreign WIP is excluded without changing it. The Node 24
full build log, all 163 canonical compiler-input hashes, actual module hash,
per-process source-read ledgers and observed module hashes are retained.
Closed build hash ledgers use verified gzip (`source-ledger-storage.json`);
`resource1-recovery.json` records the byte-verified ZIP recovery of the
retired derived LZH staging file. The base module is
`90891bc0609bac33acb4b7fe6189310f0e302a06f5470d47ea456a6d46919cf0`;
the actual snapshot-control runtime twin is
`d8bcf0086801fbefe67d762308428ea60c017101110b8f5526d9d3879b342d27`
and is retained separately, reproduced by the maintained module transform.
The initial runtime registry overlay is recoverable from `own.patch`
(SHA-256 of apps.js `f01f2d9d36bf01bf0be22831f358df57864839bac3d603e309c6f37af34286c2`);
the final overlay keeps the DOS root alias
(`3bae69c02679d256cbe75da4a2eaada7cd638eb5f52c84c66008e1e5ff5fb448`). The
registry test is discovered in the unit tier and verifies the common PAK
mount, cwd, required manifest, companion/notices and system-OpenGL selection.
File-size generation retains dormant corpus records; only 13 new companion paths are
added. Whole-file callback review records registration-only changes.

DOS: fresh original starts CWSDPMI, reaches attract playback, Escape →
Single Player → New Game, then the start map. `world.png` → `moved.png`
shows ordinary Up movement; Control firing reduces shells **25 → 22** in
`fired.png`. Escape → Up → Enter displays the genuine Quit prompt; Y
returns to the shareware DOS end screen. `guest.json` reports `stop=exited`
at guest second 72.27, VGA modes 3 → 13 → 3; native exit 0, no signal,
no tracked leaks. Audio samples were nonzero. No FPS/CPU claim is made.

WinQuake: startup dialog and original PAK reads occur, followed by DirectDraw,
WDIR32/PMPRO32 loading. DllMain traps with `ESHAREDHEAP_ACCESS` at guest
EIP `0x07500b10`, ESP `0x074ffb28`, EAX `0x007714b0`. The loader reports
`DLL initializer did not return: module=0x667000`; precise nested-module/
caller cause is **UNKNOWN**. No gameplay or normal Quit. The control socket
closes during stepping after last acknowledged batch 800; the local driver
records UNKNOWN and cancels its own process group. Native receipt records
SIGTERM and no tracked leaks. No later endpoint contact or second scope.
No silent fallback, guard relaxation or untested runtime repair was made.

GLQuake: original default startup creates its 15-bit inverse palette, then
renders the attract demo. Escape → Single Player → New Game reaches the
start map. Up moves toward the portal; Control visibly fires the shotgun
and creates white wall-impact particles. The corrected scope's personally
reviewed `world.png`, `moved.png`, `fired.png` and `quit-prompt.png` retain
these stages. Escape → Up → Enter displays the genuine credits/Quit prompt;
Y produces guest `ExitProcess(0)` / `[Exit] code=0` at batch 23496.

First GL scope: those guest outcomes occurred, but the control client treated
normal HTTP closure after ExitProcess as UNKNOWN and sent SIGTERM during
host teardown; native signal SIGTERM is retained honestly. A focused test
proved the CLI terminal-marker matcher against that actual output and
failure negatives. The **one authorized second GL scope** used a new
600-second deadline and port 19178 (first scope 19177 stayed closed), with
the entire concrete route bound before execution. It repeated world,
movement, firing and Quit, and **native exit 0, signal null, no tracked
leaks**, 2026-12-19 07:37:44.480–07:40:31.701 UTC. The expected final control
socket closure is explicitly recorded with `normalGuestExit:true`; it is not
a replay or snapshot-verification claim. The sampled disk minimum was
1506160640 bytes, above the unchanged 1.5 GB owner floor.

DOS and GLQuake therefore meet this task's gameplay/action/Quit goal;
WinQuake remains **UNREADY**. No second WinQuake scope was spent because
there is no demonstrated local harness cause or tested emulator repair for
its initializer failure. A future WinQuake investigation needs the exact
shared-heap operation/address and nested DLL identity from a fresh bounded
runtime trace, and a real Windows VM if reference behavior is needed.
No runtime code or game binaries were changed to mask it.


## Snapshots and performance

All three perf-suite entries are **UNREADY preparations**, not runnable
measurement recipes. No FPS, fixed-work CPU sample, snapshot verification or
complete WARP is claimed. At runtime the disk had roughly 1.54–1.60 GB free,
only tens of MB above the owner's 1.5 GB floor. Full Win32 512 MiB memory/
host/global snapshots plus WARP capture cannot be admitted with that bound.
The maintained compressed WASNAP/reference storage is understood, but no
compression estimate is treated as guaranteed capacity for a complete WARP.
No partial-state proof substitutes for full memory and all globals.

For a future explicitly authorized scope after storage admission: retain the
exact module/facts and original media hashes; write the complete future input
plan before saving; reach a reviewed player-controlled world; save a bounded
quiet snapshot; use `tools/snapshot-verify.js` with that exact future plan;
record the entire chosen movement/firing/Quit window through the maintained
WARP path, retaining full memory, host state and globals. Validate complete
replay equivalence, then queue quiet-box V8/SpiderMonkey fixed-work engine CPU
measurement. DOS uses the toy VM and needs its own complete-state capture
contract; a Win32 WASNAP recipe must not be assigned to it.

The exact observed DOS toy-VM module was reproduced by the maintained
`tools/toyvm/vm.js --variant=tailcall` compiler, retained as
`toyvm-tailcall.wasm`, and verified byte-hash equal to the original live
compile: `2c51a30bef08848f8064a4a571ef21e67e9c8d84574dbe10318908ec614498d8`.

No Boat box was created: box ID/state/expiry/create/stop receipt are all null.
