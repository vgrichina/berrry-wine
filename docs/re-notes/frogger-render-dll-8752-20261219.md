# Frogger original 1997 demo: renderer DLL initialization, bounded8752 — 2026-12-19

Evidence: `scratch/runs/frogger-render-dll-8752-20261219/`.
**Precise support blocker; no repair or gameplay claim.** The genuine renderer
is found and mapped. Its initializer requires the missing Glide export
`_grGlideShamelessPlug@4` and rejects initialization after that lookup returns
NULL. The displayed “Could not find rendering DLL” message describes this
initialization failure, rather than a missing file or spelling mismatch.

Guest input, bounded owning-CPU observations and selected in-memory static
inspection serve Windows 98 emulator compatibility only. There is no
real-system target, Wine oracle, access bypass or alteration of game bytes.

## Published parent, media and ordinary route

Main was pulled first and published parent `f923a5a23` was present/released.
Read the [8728 persistence handoff](frogger-profile-struct-8728-20261219.md)
and [8696 media/installation note](frogger-original-demo-8696-20261218.md).
The original 3,808,256-byte self-extractor still hashes to
`e86bd01c9b0a7424b07229835daab1ecae8a59eefeebed05232a8839f7e8cf8b`.
It is reused in place, without reacquisition or substituted media.

One original is admitted at 00:56:23 UTC: 1,970,401,280 free bytes,
5,203,268 KiB MemAvailable and all three existing emulator locks. The single
600-second queue begins at 00:53:24; no extension occurs. Explicit Chrome is
`/opt/google/chrome/chrome`, with ordinary Auto/Threads, fresh browser canvas,
existing clocks/quality/WebGL and balanced input calls.

Normal default WinZip extraction installs all six members. Their sizes and
SHA-256 hashes match the complete closure in 8696. After normal installer exit,
the existing Shell entry launches `C:\FrogDemo\Frogdemo.exe`. The default
Glide/640×480 demo button remains unchanged. Video Setup persists the same
521-byte INI, SHA-256
`6935f994c793961396227016891693a2936dbd2190c34f4b18910c81eb194176`,
and normally ShellExecutes `frogger.dat`. No INI, registry or renderer seed is
introduced.

## Actual owning loader observations

The existing bounded API-log entry/exit imports are wrapped in a task-local
canonical Worker, forwarding their original calls. Reads use that synchronous
owning instance's guest translator, refuse shared authority and wrapping or
unmapped ranges, and retain at most 128 selected API entries and 128 selected
host calls per endpoint. Observer controls pass for actual string/argument,
parent/return/error/yield capture, forwarding, throws, shared/wrap refusal and
caps. No guest return, memory or validation is changed.

For the game child, endpoint 3, guest TID 1:

| Observation | Actual result |
|---|---|
| `LoadLibraryA` filename | `MRgld16R.dll` |
| Parent return address | `00443ee6` |
| Mounted child VFS current directory | `c:\frogdemo\` |
| Actual matching VFS path | `c:\frogdemo\mrgld16r.dll` |
| Installed DLL size / SHA-256 | 70,144 / `2a7010c323dc3a9a1765f94b95cfe5cedfadce36a8383eb839c062f0b11dfa29` |
| Owning `fs_get_file_attributes` / `has_dll_file` | 128 / 1 |
| Initial loader transition | yield 5 at parent return; this is **not** the final asynchronous return |
| Initializer's `LoadLibraryA("glide2x.dll")` | nonzero handle, 8,309,140 |
| Initializer's required Glide procedure lookups | 47; first 46 nonzero, last NULL |
| Sole missing procedure | `_grGlideShamelessPlug@4` |
| Missing lookup's return address | `005fb961` |
| Error dialog entry LastError | 1114 (`ERROR_DLL_INIT_FAILED`) |

All 47 public `GetProcAddress` returns consume their proper 12-byte frames.
The last lookup retains stale LastError 6; the later initialization failure
sets 1114. No successful call of `grGlideShamelessPlug` or lookup/call of
`MRGlideSetupRenderer` is observed. A missing physical `glide2x.dll` does not
explain this result: its implemented module handle and 46 valid callable
exports are actually returned.

Selected static inspection reads the unchanged members into memory directly
from the retained wrapper, verifies their hashes, and writes only the selected
listings and procedure names. No extracted media copy is retained. The DLL's
observed base `005f5000` maps its return `005fb961` to original PE VA
`10006961`. Its 47-row table ends in the missing symbol. At `10006969` the
stored procedure is compared with zero; `1000696c` branches to the false
return at `1000698a`. The attach handler propagates that failure at
`100068cb`–`100068d8`, through the PE entry's BOOL return. The game's own
`00443ee6` return site stores/tests EAX and takes its rendering-DLL error
branch on zero. This corroborates the cause; the hook itself captured the
initial yield, **not final asynchronous LoadLibrary EAX or DllMain EAX**.
Those scalar returns are inferred from the static branches, observed NULL
lookup and subsequent exact error/1114, not presented as direct observations.

## Why this stops at an API contract blocker

The missing name is absent from the published API table and Glide handler.
[3dfx's released Glide 2 implementation, diglide.c](https://sources.debian.org/src/glide/2002.04.10ds1-12/glide2x/h3/glide/src/diglide.c/#L353)
implements the entry as a mode change to its shared environment. The related
[3dfx Glide reference](https://www.bitsavers.org/components/3dfx/Glide_Reference_Manual_3.0_199806.pdf)
describes the enabled feature as blending the vendor's power-shield logo into
displayed frames. These are primary implementation/manual sources, not a
measurement of this demo against a particular 1997 Windows 98 Glide build.
The emulator explicitly leaves the optional logo unsupported in its existing
`grEnable` handler. An ignored mode flag or dummy exported procedure would
therefore disguise unsupported rendering behavior.

No API stub/export-only workaround, forced LoadLibrary success, skipped table
validation, guest patch, renderer switch or DLL replacement is made. The first
precise blocker is complete `grGlideShamelessPlug` support, including its
observable mode behavior. Exact historical mode/default/output details not
established by these later sources require a real Windows VM reference before
claiming native parity; no Wine result or invented oracle is substituted.
There is no causal repair to justify a second original, so none is launched.

## Validation, cleanup and limits

The canonical Git source view pins published
`5372e73ce129dfb9b83a9e9a118d26cf18900d93`, with no owned production-source
changes and no uncommitted peer WIP adopted. Node 24.18.1 runs the full build
under `/tmp/wine-build.lock`, retaining the coherent module/map/compiler facts
inside the lock. All 162 compiler input identities match published Git.
The module is 2,880,838 bytes, SHA-256
`8883cfb548ad88237cf922efd322a1516fd2f2a7b19ddeb56d313b10ceed967f`.
The audit verifies all 188 HTTP-served inputs against the pinned source,
locked module/map and bounded observer. Observer controls and the evidence
assertions pass: complete actual installation and child closure, unchanged
INI, exactly 46 successful required lookups plus the single NULL, and 1114.
No fixed-PASS, production change or repaired-runtime result is claimed.

Ordinary error-dialog OK reaches guest `ExitProcess(0)` and Ready. This is an
error-path exit, **not gameplay Quit**. All three guests release memory and
report guest retirement; explicit render/audio retirement flags are not
separately established. Native exit 0/no leaks, Chrome exit 0/close ACK/drained
pipes/no signals, disk-backed temporary profile removed, all 25 recorded
runtime PIDs absent. Minimum free disk is 1,920,937,984 bytes; no runtime guard
fires. The original, queue and controller are terminal and never contacted
again. Ownership and the passive board watcher are released before sealing.

No level, hops, visible gameplay consequence, snapshot, WARP or CPU window is
earned. The perf-suite entry validates as `game-preparation`, **UNREADY**, and
refuses measurement. Git preserves these two owned notes; ignored evidence
preserves the selected screenshots, observations, source/module hashes and
terminal receipts. Existing 8696 media recovery remains sufficient. Frozen
5216/4696/Moto8552, peer WIP, donors and recovery maps remain untouched.
External box ID/state/expiry/stop receipt are all null. `result.json` is sealed
last after own-path publication, Telegram delivery and ownership release.
