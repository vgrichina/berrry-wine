# Original MechCommander demo: launcher and first setup blocker (2026-12-18)

**Installation and gameplay remain incomplete.** The unchanged original
launcher renders and its Install button launches the bundled original setup.
That setup cancels decompression when its own 120-second deadline expires
under the default modeled CPU capacity. It reports Error 112. No emulator
API/interpreter defect or production repair was established; no mission,
owned-mech movement/fire, normal game Quit, gameplay snapshot or replay was
earned. Performance preparation is **UNREADY**.

Evidence: `scratch/runs/mechcommander-8200-20261218/`. This was private Win98
emulator compatibility work. Guest binary inspection and input were used only
to establish behavior the emulator must implement. No Wine reference, guest
patch, trial/license bypass, clock or CPU-rate adjustment, replacement edition,
public redistribution/deployment, external box or subworker was used.

## Package and edition

Pulled `origin/main` first; read AGENTS/CLAUDE, CLI/API/lifecycle/workflow,
tracing/performance docs and the earlier metadata-only source note. The owner
explicitly authorized this original-demo acquisition, superseding that note's
old inferred acquisition gates. Current tracked and working TODOS searches
did not locate a MechCommander tier-C row; the retained original T-b8 source
task was also inspected. The current assignment supplies the gameplay target.
Local fixture filename searches found no candidate before downloading.

Current [Archive metadata](https://archive.org/metadata/MCDEMO) still names
[MCDEMO.zip](https://archive.org/download/MCDEMO/MCDEMO.zip), 110187888 bytes,
MD5 `e79a2deecd2f9ed6dcf9430e28bc9406`, SHA-1
`6419fb7d7d953959a52a46c244db9329e14af5df`. The actual complete download matches
both hashes and the size. Computed SHA-256 is
`14004331be21c44a0a1d586bd0d30c708fb8280b8d0b07eea72f486f6217a519`,
whole-ZIP CRC32 `23328676`. All 100 catalog paths, including 91 files, pass
the existing ZIP reader's path validation; every file was inflated in memory,
CRC checked and SHA-256 hashed. Catalog and member hashes are retained.
Uncompressed contents total **121191664 bytes**. Archive's `filecount=91`
counts files, not the nine directory entries.

Bundled README.DOC is RTF titled *Welcome to the MechCommander Demo*, with
April 1998 creation/revision metadata and FASA Interactive attribution. It
describes the forthcoming summer full release, Play Demo, deployment, mech
selection/movement/fire and demo limitations. SETUP/LICENSE.TXT identifies
FASA Interactive Technologies and a demo-use license: it describes conditional
free copying with notices, prohibits sale/rental/sublicensing and modification,
translation/reverse engineering/derivative works, and includes termination
and no-warranty provisions. Those are the actual bundled terms, not an
assertion of permission for this archive's hosting or any public deployment.
No additional license was inferred.

AUTORUN.EXE is i386 PE32, 503296 bytes, image base 00400000, entry RVA 1430,
timestamp April 22, 1998. MECHCMDR.EXE is i386 PE32, 3492668 bytes, image base
00600000, entry RVA 1519b0, timestamp April 27, 1998. SETUP/SETUP.EXE is the
44928-byte NE InstallShield bootstrap (linker 5.60, entry 1:657c). Exact hashes
and headers are in package-verified.json. These identities and readme support
identification as the original pre-release demo rather than Gold, Desperate
Measures, MechCommander 2, retail or a community rebuild. They do not prove
publisher byte authenticity. In particular, the wrapper also contains a German
magazine-style INFO.TXT describing two exclusive missions. The Archive upload
is third-party and dates to 2014; its `source: original` classification does
not authenticate publisher distribution. No numeric game version is inferred
from PE image-version fields or RTF editing-version metadata.

## Actual route and causal observations

The original AUTORUN.INF names AUTORUN.EXE. Scope1 starts that executable with
the unchanged ZIP lazily mounted at C:\MCSOURCE, its real guest path and CWD,
`--real-calendar`, default service clock, finite native supervision and
`--spawn-processes --child-transport=memory`. The inspected launcher.png shows
Install enabled and Play disabled. A normal click at (250,385) launches
C:\MCSOURCE\SETUP\SETUP.EXE. AUTORUN exits 0; its real native child displays
preparation, then logs Error 112 and exits. This is not successful setup.
The controller correctly records completion UNKNOWN because natural exit
precedes its requested quit ACK. Both pipes nevertheless reach actual EOF,
finish gzip and fsync. No failed endpoint was contacted again.

Separate fresh diagnose and causal scopes launch the same original SETUP.EXE
at its original mounted path/CWD. They reproduce Error 112. The causal scope
adds existing passive Win16 tracing and bounded read-only value probes;
its setup-pre-error.png shows preparation at 4%, not a completed wizard.
Addresses below are original NE segment:offsets, not allocated emulator bases:

- 1:39ab calls GetTickCount; 1:39b0 adds 120000 ms and stores the absolute
  deadline at DS:0d88/0d8a. All 17 observed timer probes read **121173 ms**.
- 1:3a59 compares the current tick against that deadline. The final observation
  is **126580 ms** (previous 118916). Expiry takes 1:3a67 into 1:41c6, then
  1:420c calls DestroyWindow. The guest posts WM_QUIT and its progress callback
  returns DX:AX ffff:ffff; the prior 16 callback returns were zero.
- At 1:35c9 the decompressor tests that callback result. The negative branch
  at 1:35cd executes once and stores -11 at DS:0d7c, leading to Error 112.
- All **18** output writes observed at 1:3613 return **4096 bytes** (73728
  total). The short-write branch at 1:361e has zero hits. Input read traces
  also show successful refills. This identifies cancellation rather than an
  observed disk-full or short-write failure; it does not prove complete output.

Six independent between-batch ledger samples at 0, 100000, 200000, 300000,
400000 and 500000 retired blocks equal get_blocks_now() exactly, with paused
charge zero. The unchanged default is 5000 blocks/s, so 600000 blocks consume
120 guest seconds. No duplicate charging, paused-time inflation or scheduler
starvation was established. Existing service-clock WAT/host contract tests
pass (wrapping, idle/pause, rate accounting, nested fallback, no double count).
The failure resembles the documented Settlers III and Icewind Dale installer
capacity limit; that precedent is context, not a MechCommander repair.

## Recovery, validation and storage

Keep MCDEMO.zip unchanged at the evidence path above. If missing, recover from
the exact Archive URL, recheck all full hashes, catalog paths and member CRCs,
then extract only the selected launch executable through lib/zip-mount.js.
Use the existing `--zip` mount with `--exe` and `--exe-guest-path`, not
`--zip-exe`: the latter expands the whole source tree in the current runner.
The original launcher and setup command JSONs retain exact arguments.
Use fresh run directories and new controls; all recorded scopes are closed.

Initial actual free space was 1901191168 bytes. Contents were measured before
any installed-prefix allocation. No expanded source tree, giant VFS export,
installed overlay or snapshot was allocated. Only selected launch executables,
small readme/license inspection files, one tested module and named screenshots
were retained alongside the ZIP. Final free space remains above the 1.5 GB
floor; runtime disk guard stayed 1550000000 bytes. Native scopes and their
independent finite deadlines, RAM admission and weighted slot receipts are
retained, including refused lock acquisitions that launched no emulator.
The original launcher plus setup child held two slots only while needed.

The locked Node 24 full build passes using canonical Git
`9d5e75ab5dd69b410d517db77767c646c7cbbc2d`, excluding foreign shared WIP via
Git-backed source reads and preserving per-process source manifests. The tested
2873657-byte canonical.wasm SHA-256 is
`5220d223a6de48abcc85f67b5872d4ac1947369965a7deceae0657ec7296f5ed`.
No production source or tracked regression test changed; the existing clock
test and run-dependent package/causal/closure checks are the focused validation.

The requested first repair and mission are **not achieved**. A larger modeled
CPU capacity is a possible subsequent configuration experiment, as documented
for another InstallShield route; it was not applied here under the instruction
to preserve the clock. Do not patch the guest deadline, suppress timers, bypass
the installer with host extraction, or claim a generic defect without evidence.
After the original installer succeeds, measure its actual installed workspace,
persist only its writable output using the existing overlay format, run the
normal game launcher, and earn actual mech movement/fire before snapshot/WARP
qualification. The [perf preparation](../perf/recipes/mechcommander_demo/original-8200/README.md)
records UNREADY honestly. No benchmark box was created: box ID/state/expiry/
stop receipt are all null.
