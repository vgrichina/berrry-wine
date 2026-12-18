# Original MechCommander: native IMAGEHLP execution (2026-12-18)

The installed original demo passes its IMAGEHLP initialization and reaches the
MIS0101 mission with Hitman, Rooster and Ronin. Selected owned mechs follow
movement orders and fire in actual combat. The original game credits them with
six enemy-unit kills. Normal Main Menu → Quit calls ExitProcess(0).
Performance preparation remains UNREADY without a verified gameplay snapshot
and WARP recording.

This is Windows 98 emulator compatibility work. Guest tracing, read-only
inspection and trusted input establish emulated Windows behavior. No guest
patch, removed check, fabricated symbol export or success stub is used.

Evidence: `scratch/runs/mechcommander-imagehlp-8264-20261218/`.
The [previous normal-install investigation](mechcommander-verified-install-8240-20261218.md)
and [filename proof](mechcommander-filename-recovery-20261218.md) remain the
source/install history. The unchanged 110187888-byte `MCDEMO.zip` has SHA-256
`14004331be21c44a0a1d586bd0d30c708fb8280b8d0b07eea72f486f6217a519`.
All 91 members passed CRC/path/SHA validation again; only the 17 committed,
proved destination names are recovered. No expanded source tree is retained.

## Loader and API contract

The failure was loader policy: a recognized system DLL name selected a builtin
identity before the supplied IMAGEHLP PE could load. That identity has no
`SymInitialize` export. The genuine installed 106256-byte DLL does, with SHA-256
`cf06677fd970d454931b4dee33e50b5a57949a838c18bcb40e8f6f9c9a650147`.

IMAGEHLP now joins the existing native-capable system identities in both the
JavaScript registry and WAT LoadLibrary policy. A supplied PE uses the ordinary
native mapping, imports, DllMain and export resolution. Its actual implementation
owns symbol-handler state, module data and cleanup. An absent bare system name
retains the existing import identity; it does not acquire a fake SymInitialize.
There is no new default DLL source.

Microsoft's [LoadLibraryA contract](https://learn.microsoft.com/en-us/windows/win32/api/libloaderapi/nf-libloaderapi-loadlibrarya)
distinguishes qualified module paths and exposes DLL exports after loading.
The generic native path now rejects a missing qualified private path before a
basename/catalog alias can select a different file (NULL, error 126). Existing
builtin-only policies remain covered. This is not a blanket policy to execute
all supplied Windows DLLs.

[SymInitialize](https://learn.microsoft.com/en-us/windows/win32/api/dbghelp/nf-dbghelp-syminitialize)
requires a unique nonzero process/session key; search paths and optional module
enumeration affect subsequent symbol operations. Microsoft's
[symbol-handler initialization guide](https://learn.microsoft.com/en-us/windows/win32/debug/symbol-handler-initialization)
describes matching cleanup and independent sessions. Returning success without
that state would violate this contract. Executing the supplied implementation
preserves these semantics instead of implementing a partial API substitute.
This investigation does not claim exhaustive independent conformance testing
of every operation inside Microsoft's DLL.

The new policy string exceeded the compiler-checked string pool by four bytes.
Its declaration grows from 9248 to 9264 bytes and the generated region mirror
is updated. The next aligned region does not move. The callback review records
the synchronous missing-path rejection; successful yield-5 ownership and frame
settlement are unchanged.

## Verification

The existing production-WAT/VFS policy test fails on the previous policy
(supplied IMAGEHLP yields 0 rather than native-load yield 5), then passes with
this change. It covers bare/relative/absolute supplied paths, a missing private
path even when a basename alias exists, absent-file export failure, registry
consistency and startup dependency discovery, alongside existing builtin and
vendor controls. This fixture is not original game x86. Its synthetic PE is
used only to test routing; it does not establish symbol API implementation.
The existing missing-dependency test now expects an optional native IMAGEHLP
attempt. Both are discovered unit tests; the Worker registry test also passes.

The author ran the locked full build. Earlier attempts honestly caught the
callback review, string capacity and generated-map gates; build4 passes all
gates. Canonical Git reads pinned to
`ddb4952a100f2563d1b3f3802a54beb4ccb2a4cc` plus the explicitly owned changes
exclude foreign shared WIP. All 162 WAT/WATX compiler inputs are checked against
that source view. The tested 2875211-byte module has SHA-256
`7aba9c507c6439ff8982b227c5ad890e67d93066981bf97ee5e670bf0925dfad`.

Before publication, strict pull remained current at
`68cf90f9f379a4a942ef50ad5a3f6a2007fbafb7`. Locked build5 also passes all gates
against that canonical main plus only these owned changes (compiler 375.9 MB).
Its 2875759-byte module SHA-256 is
`7d60baf9caf8c43ff32ef7bf00e7ce5609a0a9230a74086bd34808e661391ef1`;
all 162 compiler inputs match the recorded view. Focused policy, missing
dependency and classic Worker registry tests pass on that view as well. A
mistyped Worker-test filename initially produced MODULE_NOT_FOUND; the retained
corrected invocation runs the existing `test-worker-dll-registry.js`. The
original gameplay evidence below uses the explicitly identified build4 module,
not an unrecorded claim to have rerun the later module.

Scope1 repeated the full normal AUTORUN/install/license/dependency/full/default
destination/README No/copy/restart-later/Finish route. Setup called ExitProcess(0).
The real created session shortcut launched installed MECHCMDR.EXE. Of 76
installed-prefix files, 73 equal the original source bytes; all 17 recovered
canonical payload hashes match. DEISL1.ISU, PREFS.CFG and SYSTEM.CFG are genuine
installer-generated or modified outputs.

The original game passed every required lookup and reached the menu, deployment
and MIS0101 battlefield. Passive reads of its actual function globals show
SymInitialize, SymCleanup, StackWalk, SymFunctionTableAccess, SymGetModuleBase,
SymGetSymFromAddr, SymGetLineFromAddr, SymSetOptions and SymLoadModule inside
the real module loaded at 00a10000. No fixture result is substituted for these
original-runtime observations. F1 selection and two destination orders moved
all three owned mechs and uncovered terrain.

Scope1's finite driver deadline closed it before normal Quit. Native exit 1,
no leaked processes and profile removal are retained. The final attack orders
did not establish visible firing. This scope's cleanup is not normal Quit;
its failed/closed endpoints were never reused.

Scope2 repeated the complete normal installation and real shortcut launch;
its installed census again matches all 73 source-exact files, including all 17
recovered names. A read-only layout inspection used the wrong harness-relative
file path and closed that scope (native exit 1/no leaks/profile removed). This
was an author harness error, not a guest fault. No endpoint was reused.

Fresh scope3 repeated the proper installation and actual shortcut route again.
Hitman/Firestarter-W, Rooster/Cougar A and Ronin/Raven A deployed normally.
F1 selection, destination clicks and the original Space+click Run command moved
the force to the Camp Alpha approach. Pointer inspection confirms the normal
letterboxed presentation maps to the intended guest coordinates. The original
game polls some actions slowly; held presses and settling the pointer between
commands avoid missed clicks without changing clocks or execution settings.

The reviewed combat scene shows missile salvos leaving the owned blue Cougar
and extending toward the western opponents, with impacts and wrecks appearing.
The green Rooster/Cougar A identification ties the unit to its pilot card.
The game's original battle statistics independently corroborate actual fire:
**six enemy units destroyed; Hitman 1 kill, Ronin 2, Rooster 3**. One player mech
was destroyed. Movement and attack inputs were trusted browser input; firing
includes ordinary automatic combat. Individual kill attribution is the game's
own statistic, not a claim that every attempted target click was accepted.

Esc opened the original Mission Paused dialog; Enter selected Abort Mission.
The statistics therefore say MISSION FAILED. No mission win or objective
completion is claimed. Replay Mission returned to Logistics, then Main Menu
opened the ordinary menu. Its **Quit** command produced the actual
`[ExitProcess] code: 0` at 17:50:51 UTC. Before browser cleanup, all four observed
installer/game hosts were stopped, guest-retired, memory-released and
`forced=false`, with empty retirement errors; the shell was Ready with no
running apps or windows. This is normal game Quit, unlike predecessor cleanup.

After those receipts, the outer tool session ended 143 and the native
supervisor/driver disappeared before writing their browser-close receipt.
The original native outcome is **UNKNOWN**, not native exit 0. No closed
endpoint was contacted. An independent finite 15-second watchdog bounded
cleanup of the verified owned Chrome process group; all observed members and
its crash handlers were checked gone and its profile was removed. The retained
`external-cleanup.json` distinguishes this process-cleanup interruption from
the already observed normal guest exit. No external sandbox was involved.

Selected evidence includes `scope3/33-aim-nearby-hostile.png` (salvos),
`scope3/39-camera-western-combat.png` (owned-unit identity and battlefield),
`scope3/41-normal-abort-mission.png` (original kill statistics),
`scope3/50-normal-quit-retirement-read.json` (all four natural retirements) and
the original timestamped API log. All input receipts are retained; surplus
screenshots were removed and closed-scope logs are losslessly compressed.

Normal clocks, Threads Auto, no-store original ZIP providers, 1 MiB caches,
weighted two-slot admission, >=2.5 GiB available RAM and the ordinary
1550000000-byte disk guard apply. No external box was created: box ID, state,
expiry and stop receipt are null. No CPU/FPS or benchmark claim is made.
