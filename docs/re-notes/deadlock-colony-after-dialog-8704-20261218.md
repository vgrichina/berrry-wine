# Deadlock repaired attach and first colony — 2026-12-18 task 8704

This task concerns Windows 98 emulator compatibility only. Guest input and
read-only inspection serve the original game inside Wine Assembly.
Evidence is retained in `scratch/runs/deadlock-colony-after-dialog-8704-20261218/`;
execution occurred on December 19 UTC.

## Verified reuse and ordinary route

Main was pulled first and was current at
`6f2c8de1fdc85d40cbed6dac5620d8d28d5ef60c`. All 162 canonical compiler
inputs match the retained integration module from
[8656](deadlock-ready-attach-8656-20261218.md). Module SHA-256 is
`ae063e77204329fc88d4fd19ec1e4959b6efbf10f0b81878ae044c0cf170dd07`;
map SHA-256 is
`2fb85bf97f356ecf817b7c3e691f8c33ac647ae43dcdcf5092944e19a9715ddd`.
Build/compiler source is unchanged since the published integration repair
`672b2a457`; its passing locked build is reused, not a fresh build claim.
The served browser shell also matches canonical Git. Runtime source reads
were pinned to that commit, preserving foreign WIP, including the concurrent
Frogger shell work.

The authenticated original 1.20 package remains 7,305,599 bytes, SHA-256
`fff4b2d08229bac59498a5dfc67571c7b8ce8c496da4925cdc615a1d5937b8b4`.
The retained 135-member catalog and all 13 installer files were reused;
package and installer hashes passed before and after execution. The original
README was read, including the demo restrictions and CD-prompt Cancel route.
No acquisition, alternative edition, direct extracted-payload launch,
fabricated install/config/save, guest patch or forced API success was used.

One original scope was admitted at 00:09:12 UTC with 2,036,580,352 free disk
bytes and 5,175,548 KiB available RAM. It held all three existing emulator
locks, acquired ascending and nonblocking. Queue limit was 600 seconds;
runtime disk guard 1,750,000,000 bytes; owner floor 1,500,000,000 bytes.
Chrome was explicitly `/opt/google/chrome/chrome`, version 151.0.7922.108,
with a disk-backed profile, Threads Auto, normal clocks and app-default quality.
The existing controller and native supervisor were reused; the actual exec
session was polled during input. Input actions pair press/release.

The genuine installer completed Welcome → default destination → Finish and
created the Deadlock Demo shortcut. Ordinary double-clicks launched
`C:\Program Files\Accolade\Deadlock\Deadlock.EXE`. The observed route was
CD Cancel → demo restrictions OK → title Enter → default Human race →
planet generation → highlighted landing site OK → colony world map.

## Original repaired attach and visible progress

The unchanged bounded loader observer records the actual installed
`c:\windows\system\bwcc32.dll`, 211,488 bytes, at module `0x812000`, entry
`0x822000`. Process attach used `[return=0, hInstance=0x812000, reason=1,
reserved=1]` on Worker TID 1. It completed with **return value 1**, restored
parent EIP/ESP, registers and yield state, and the original game continued.
`bwcc-successful-attach.json` contains the exact records. Fresh authored
observer controls pass 16 main and 16 actual Worker cases, preserving
arguments, returns and caller state.

This is the first retained successful original attach after the published
system-dialog-class repair. The parent's exact zero result/taken branch
remains **inferred** from its bounded API sequence, static branch and public
baseline; this task does not turn that earlier evidence into an instruction
trace. No new API trace or production source change was needed here.

The reviewed colony capture `baseline/09-default-landing-site.png` shows the
world map, named Human Landing, starting population and resources. The guest
also creates `Events for turn 0`. Selecting Human Landing delivers ordinary
mouse down/up to the map. The final menu action, labeled `views-menu` in the
controller, actually opens **Taxes → Set Tax Rates (Alt+T)**. No construction
order or turn advancement is established by these actions.

## Interrupted scope and remaining limits

At 00:12:51 UTC, the native supervisor received an incoming SIGTERM. Its
receipt identifies the receiver and scope; Node exposes no sender siginfo,
so the sender and reason are **UNKNOWN**. No guest fatal error, disk-guard
trigger or runtime-deadline expiry was recorded. This interruption is an
operational blocker, not evidence of an emulator compatibility defect.
The next controller command refused the closed scope before endpoint contact.
No failed/stale endpoint was used and no second original was launched: the
reserved second scope required a tested causal repair, which was not earned.

Native exit was 143, with no leaks. Chrome ended with SIGKILL, both streams
at EOF, and its temporary profile was removed. All 31 recorded runtime,
supervisor and watchdog PIDs were absent. Minimum free disk was
1,908,887,552 bytes and the disk guard did not trigger. Process exit released
the emulator locks. Full guest/render/audio retirement acknowledgements are
UNKNOWN; browser/process cleanup is not normal game Quit.

The final audit passes 114 pinned source reads and 235 HTTP reads, plus the
package/installer integrity checks. Real repaired attach and the colony map
are earned; **construction/order consequence, a completed turn and normal
Quit remain UNTESTED**. No gameplay WASNAP, verified restore, WARP or CPU
measurement was earned. The local perf entry validates as zero measurement
recipes and one UNREADY preparation; measurement explicitly refuses it.
See the [recovery recipe](../perf/recipes/deadlock_demo/colony-after-dialog-8704/README.md).
No benchmark box was created: box ID, state, expiry and stop receipt are null.
