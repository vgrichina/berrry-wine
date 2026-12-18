# Deadlock installed gameplay — 2026-12-18, worker 8616

This task concerns original Windows game compatibility in Wine Assembly.
Guest binary inspection and input serve only to implement the emulator behavior
needed by the original game. Evidence is retained in
`scratch/runs/deadlock-installed-gameplay-8616-20261218/`.

Main was pulled first and was already current at
`95426a02aaffbb9f6563fd08e1dbb0015879055c`. The actual published browser repair
was inspected: normal application/current/system/Windows directory search for
mounted private DLLs. Its retained browser JS SHA-256 is
`cbd40e7c60805284b59d47e33b6d0d92c06e4adb6f842039597b23d38315a2aa`,
identical to that commit. It adds no BWCC success stub or guest patch.
The production resolver regression passed again under pinned Git source in
this task; the parent baseline FAIL/fixed PASS, six controls and full build
results are explicitly reused, not claimed as fresh runs.

The original downloadable demo 1.20 package and installer are reused from
[run 8568](deadlock-demo-8568-20261218.md). The retained single package remains
7,305,599 bytes, SHA-256
`fff4b2d08229bac59498a5dfc67571c7b8ce8c496da4925cdc615a1d5937b8b4`;
all 13 installer file sizes and hashes were verified against its retained
catalog. The parent catalog records all 135 original InstallShield members.
No alternate edition, new download, direct-payload installation, fabricated
registry/save/configuration or injected API success is used.

The canonical module is reused from
`scratch/runs/settlers3-guarded-binding-8592-20261218/fixed.wasm`, SHA-256
`eb075a294e7f5595d93cc2801791b355b9571c2b05f94fc90597373bfe533a7c`.
All 162 compiler input hashes match the pinned main commit. The compiler/build
source is unchanged from that module's recorded base `2632b1fbc`; only a
non-compilation callback review was added under tools. The module matches its
compiler facts and the retained region map matches canonical Git. This is
verified reuse of the parent's passing locked build, not a new build claim.
Git remains the source archive; foreign WIP and review files are preserved.

The retained browser/controller/native-supervise helpers are reused for the
genuine default installer and created shortcut route. Chrome is explicitly
`/opt/google/chrome/chrome`, with a disk-backed profile, Threads Auto and
ordinary clocks and quality. Admission requires 1,950,000,000 free disk bytes
and 2,621,440 KiB available RAM. Below 2.2 GB the queue takes all three existing
emulator locks in ascending order, nonblocking with full release on contention.
Its deadline is 600 seconds with no extension; runtime disk guard is
1,750,000,000 bytes and the owner floor remains 1,500,000,000 bytes.

The required route remains: genuine default installer → created shortcut →
Cancel at the CD prompt as the original README instructs → ordinary new colony
→ owned construction and its turn consequence → normal game Quit. The parent
proved default installation and shortcut launch, then failed at BWCCRegister;
its repaired original run was never admitted. The exact installed BWCC DLL path
and the repair's effect on the original game still require runtime evidence.

## Bounded outcome

The finite queue admitted the first original scope at 23:08:23 UTC, before
its 600-second deadline, with 1,961,103,360 free disk bytes and sufficient RAM.
All three emulator locks were held. The genuine installer again completed its
default installation; the created shortcut identified
`C:\Program Files\Accolade\Deadlock\Deadlock.EXE` and was double-clicked
through ordinary browser mouse input.

The published repair changes the observed failure: the loader now admits
`bwcc32.dll`, patches the executable's BWCC32 imports to the original DLL,
and calls its real entry point. The retained loader log identifies this
module at run-local base `0x812000`, with entry `0x822000` (original image
base `0x10000`). Its process-attach call returns `EAX=0`; the loader then
performs detach/unwind and reports **DLL_PROCESS_ATTACH returned FALSE**.
WAIL32 and MPSOUND attach returned one before BWCC failed. These are runtime
module addresses, not emulator memory-region constants. No success return was
forced. The exact installed BWCC guest pathname was not captured; DLL identity
and its attach failure are demonstrated by the retained runtime loader log.
The underlying reason inside BWCC initialization is not established.

This is the concrete tested next blocker. The game never reached its CD
prompt or menu. No new colony, construction, turn consequence or normal game
Quit was earned. The earlier unresolved-BWCCRegister failure is superseded by
this original-DLL initialization failure, not by a gameplay pass. No emulator
source change was made in this task, and the repair-only second original
allowance was not used. No public FAIL/PASS repair claim is made for this new
blocker.

The failed scope was closed immediately without further endpoint contact.
Native supervision returned one with no leaks at 23:09:31 UTC; Chrome exited
zero, both streams reached EOF, and its disk-backed profile was removed. All
owned runtime processes are absent and process exit released all three locks.
This browser cleanup is not normal game Quit. Minimum free disk was
1,839,648,768 bytes; the 1.75 GB guard did not trigger. A single final audit
verified pinned source manifests and all 213 served source/module/map reads.
The production resolver regression passed; perf validation reports zero
measurement recipes and one preparation, and measurement refuses it.

The local perf-suite entry is `kind: game-preparation`, with zero runnable
measurement recipes and one UNREADY preparation. No gameplay WASNAP, verified
restore, WARP replay or CPU measurement was earned. See the
[recovery recipe](../perf/recipes/deadlock_demo/installed-gameplay-8616/README.md).
No benchmark box was created; box ID, state, expiry and stop receipt are null.
