# MDK2 current-main verdict, 2026-12-07

Evidence: `scratch/runs/mdk2-tier-a-current-main-verdict-20261207T1264/`.
This is Windows 98 emulator compatibility and ordinary guest-input engineering.
No guest executable, Lua, memory, media, or configuration was patched.

## Source, installed media and route

The registered `mdk2_demo` route directly runs `mdk2Main.exe` as
`c:\mdk2demo\mdk2main.exe`, with `c:\mdk2demo` working directory and the
registered browser inventory. `MDK2.exe` is the hardware launcher, not this
game executable. The native `Patchw32.dll`, archives, English `local.zip`,
music and relative paths remain those in the registry.

The maintained manual recipe recovered the absent original source from
`https://archive.org/download/Mdk2Demo/MDK2Demo.exe`. Before extraction, its
86,442,069 bytes and historical SHA-1
`981cd1f0774c6dae690cdf97bf08d975a43f8e81` matched. Its observed SHA-256 is
`2e79797c00038b3c02f9536c5e9cd1e32f13950557b4a59db970bdaf0bbac25f`.
It remains at `test/binaries/candidates/mdk2-demo/sources/MDK2Demo.exe`.
The source is an IS6 self-extractor; named cabinet streams were recovered,
selected paths checked, and `unshield` extracted only Minimum and english
into a task-owned temporary directory. All **26 registered original payload
files compare byte for byte with this authenticated source**. Extraction
copies were removed; the installed tree was never replaced.

The separately prepared launcher output remains exactly 88 bytes, SHA-256
`87261f003683d21f366e28e3c37c89d85804e69daaa2348b17da15bfe8e902ba`:

```text
chSetVideoMode(640, 480, 16, 16, 60, 1, 1, 0.8, 0, 1, 0, 0)\r\n
chSndForceSoftwareMode(1)\r\n
```

The inventory remains SHA-256
`a0c90df1480e9e81c5734dca97a8e8b308c3709e87964433fe1f4df5875c6316`;
the original game is 761,856 bytes, SHA-256
`b3e0226e411abff17ddabb723e493e95579490cb49bfe3787b1eade1144e27c1`.
`source.json`, `media.json`, `safe-cabinet-paths.json` and
`installed-source-comparison.json` retain the recovery and comparisons.
This run establishes these payload identities; it does not rewrite the
maintained planner's historical incomplete-payload metadata.

## Current module and scope separation

Pinned main is `dd3a0b5b96f9513a40fa590bf02e212da1d59eac`. Its freshly compiled
canonical module is 2,645,132 bytes, SHA-256
`46144a11e52cb8ff66f4e37b8ef321ab62c723a285ef89cc06507b257cf25c22`.
Compiler and runtime sources come from Git blobs in memory, using the existing
Diablo II/Claw method; there is no checkout copy, branch, worktree or reset.
The recovery audit checks 6,152 Git blobs, all 153 WAT compiler inputs, the
module and installed media. Foreign runtime WIP is excluded from the second
original and preserved in place, with a relevant binary diff retained.
This compile is not a full shared-working-tree build qualification.

Three queue corrections are retained. The inheritance correction raced
admission: the first actual original reached ACK 340, then the owned launcher
cancellation propagated SIGTERM. Its final passive log reports 342. Runtime
source inheritance was missing, so this scope used working-tree runtime
sources and is **refused as current-main evidence**. The host exited zero,
but there was no ordinary Quit ACK. The controller and native supervisor
report cancellation/failure; both pipes reached EOF and gzip/fsync completed,
with no native leak. No endpoint was contacted after failure. The following
launcher hit exclusive `outer-logs` creation before another native spawn;
that EEXIST harness failure is retained, not counted as another original.

The second and final original explicitly inherits the Git overlay through
supervisor, controller, CLI and its Node workers. It uses the above module,
cooperative guest threads, software OpenGL, 100,000-block batches and a
20-ms batch clock, frozen stdio control, five batches at most per request,
55-second ACK bound, CLI wall guard 850 seconds and native envelope 900 seconds.
It holds one global weighted slot: this app has 512 MiB and no `bigMemory`.
Heroes III had already acquired its pair; the queue also checks its admission
before competing. Admission is finite 900 seconds, with no preemption and a
1.53-GB disk guard. The separate outer/controller/native deadlines remain finite.

At **batch 780**, the personally reviewed image shows the original MDK2 title
and legal text with closed icon wells. Native state is `startscreen`,
selected zero, `freeze=1`, title scheme, no pending scheme, load flag zero,
idle 0.258. No input is sent to this frozen title. A no-input 220-batch
interval requests the documented opening animation below the ten-second
idle threshold. Its subsequent smaller-quantum request and all final scope
results are recorded in the evidence.

## Verdict: menu control reached; lifetime blocker before gameplay

At 1000 the personally reviewed screen has open icon wells, the red gamepad
highlight and **New Game** text. Native freeze is nil, selected zero, title
scheme, no pending load, idle 5.054. The supported `set-batch-size:10000`
control applies before the next five steps. At 1005 the readiness predicates
still pass. A balanced WM Enter pulse spans 1005–1045; its native UP dequeues
and dispatches at 1046. The maintained passive observer records **19 positive
DIK 28 queries, then 20 released queries**. The resulting 1085 image is
personally reviewed **Select Difficulty, Medium highlighted**, with menu
scheme, current `diff`, effective showmenu one and physicalUp true.

The supplemental `di-keydown/up:28` was an author input mistake: the CLI takes
a VK, not a scan code. Both edges are preserved and balanced. Ordinary WM
VK13 supplied native Enter state; no success is attributed to the extra VK28.
No new input-family qualification is claimed.

At **2026-12-07 14:01:36.532 UTC**, supervisor PID 2583674 receives SIGTERM,
before its native deadline **14:05:29.785 UTC** and before the outer deadline.
Sender and siginfo are UNKNOWN. The signal propagates to the controller and
CLI. The CLI exits zero after host shutdown, but **ordinary Quit is absent**;
the controller does not finish in the native five-second grace and is killed.
Native exit is SIGKILL / outer status137, not a successful runtime verdict.
All four log streams have actual EOF, completed gzip, CRC and fsync receipts;
native tracking reports no leak and every known owned PID is nonrunning.
Slot3 is released at 14:01:41.610. Sampled runtime free space stays above
5,246,701,568 bytes. The separately owned board watcher is stopped and joined.

The Medium-confirmation plan was prepared after the incoming signal; it has
no ACK and was never consumed. There is no post-failure endpoint contact,
third original, New Game/Medium completion, actual gameworld, movement, jump,
fire, encounter consequence or gameplay pass. No causal emulator defect is
demonstrated, so no production fix is proposed. The external signal is not
claimed deterministic or explained by the title's substantial host work.

Filed blocker **MDK2-CURRENT-MAIN-LIFETIME-20261207T1264** is retained in
`release-blocker.json`, with exact launch/run vectors, source/module/media
identities, last ACK, native receiver/deadline and missing release gates.
The first failed stage is host lifetime after reviewed Medium, before its
confirmation. Reproduce the retained menu route in a separately authorized
fresh scope, establish uninterrupted lifetime and normal Quit, then continue
to responsive actual gameplay. The historical December 2/4/5 scopes, saves,
rejections and parts remain untouched.

The current CLI also warns that `test/binaries/dlls/ole32.dll` is absent.
No maintained source/hash was identified for that optional native-DLL path;
its hash/source are null in the blocker. No reached ordinal crash or causal
connection to the incoming signal is observed. No arbitrary DLL was fetched.

## Checks and release limits

The nine maintained menu/relative-mouse checks pass against pinned Git:

```sh
node --require ./scratch/runs/mdk2-tier-a-current-main-verdict-20261207T1264/preload.cjs \
  --test tools/mdk2-menu-key.test.cjs test/test-relative-mouse-input.js
```

There is no production source change. No full locked build is claimed for
this documentation-only publication. The per-app entry at
`scratch/perf-suite/mdk2_demo/tier-a-current-main-verdict-20261207T1264/mdk2_demo/recipe.json`
is accepted only as preparation; actual `loadRecipe` measurement admission
refuses it. CPU and FPS are null, with no promotion.

Current gameplay, a quiet current-module gameplay save, strict full-memory /
all-globals / all-instances / all-19-host-parts restore, a complete input-bearing
FULL WARP with presentation denominators, both-engine repeated quiet-box CPU,
browser/Worker input, audible audio, parity and distribution gates remain
unproved. Historical saves and runtimes are context only and were never restored.
No heavy capture, local WARP/full-memory hash, timed benchmark, Wine or worker
spawn occurred. Box ID/state/expiry/create/delete/stop receipt are all null.

Menu-route reproduction starts with `prepare-reproduction.cjs` in the run: it
creates only a fresh task-input folder, rehydrates source from pinned Git in
memory, and prints compilation/launch vectors with explicit `NODE_OPTIONS`.
It copies only the three executed plans and schedules normal Quit after them;
it does not reproduce or invent the unknown external signal.
It neither copies source trees nor reopens closed endpoints. Source/media
recovery and owned new-file patches accompany it. `result.json` is written last.
