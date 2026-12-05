# Homeworld mission checkpoint and capacity admission, 2026-12-04

Evidence: `scratch/runs/20261204-homeworld-mission-progress/`. This is ordinary
Windows 98 emulator gameplay work. Homeworld's licence forbids guest reverse
engineering/disassembly. Only ordinary guest input, images, API delivery logs
and supported whole-state snapshot/VFS codecs were used. No guest disassembly,
memory-state probes, patches, cheats, Wine or public deployment.

## Inventory before execution

The original installed media remain present: all 15 manifest sizes match;
19 existing media/provenance files were hashed, without copying media.
The executable retains SHA-256
`84b4f03bdb06a6639f26ae527084754b1aec2aa0b6d93b283863d87c6bb55796`.
`media.json` and `frozen-inventory.json` retain the exact inventory. The frozen
corpus root recipe is now a preparation explicitly excluding its former
capsule; the December 2 current-gameplay note's historical qualification is
not permission to execute that excluded capsule. Its retained S5850 has
module `7c221afe...` and VFS version 1. The clean ordinary-gameplay S5851,
its compressed seed and corrected roundtrip snapshot described by
`homeworld-ordinary-gameplay-20261202.md` are absent locally. The ordinary
nested recipe is also preparation-only. No retained compatible gameplay
checkpoint or qualified representative replay was adopted or overridden.

## One ordinary opening and new recovery

One fresh original opening used 100,000 blocks/batch, explicit batch clock
and 200 guest milliseconds/batch, cooperative threads, seed 5289186,
640×480 software renderer, guest root cwd and executable. Its base module is
SHA-256 `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`;
the actual compiled snapshot twin is
`bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea`.
`prepareModuleBytes(base)` matches that retained actual twin exactly.
`runtime.json`, `source.patch`, `runtime-new-files.patch`, actual module
records and loaded-source hashes identify the tested inputs. No emulator
code was changed and no fresh build is claimed.

Personally inspected full-canvas captures show the main menu at 1400,
default Kushan fleet picker at 1510, training alert at 1620, loading at 2630,
shipyard intro at 4630 and the fleet beside Kharak at 5540. Ordinary held
button edges followed the documented route; Escape down/up at 4630/4640
skipped the intro. This task did not repeat the already qualified Scout move.

The supported save completed at **5541**, not the requested parked boundary
5540: `mission-opening.wasnap`, SHA-256
`29d6080468bb849389fad340b27843136c07d516839831d840b8997da198c380`.
Its 19 host parts, three actual instances, VFS version 2 and complete
container hashes pass offline verification. Its fingerprint is retained
verbatim in `opening-checkpoint-proof.json`; no restore override is allowed.
The log's 11,991 pages are nonzero **4 KiB codec pages**, not 64 KiB Wasm
pages. The codec header represents exactly 512 MiB memory; one weighted slot
is correct. The initial mistaken inference of larger memory was corrected
on the board; a subsequent two-slot admission was conservative and never
started a guest.

The guest itself created
`c:\savedgames\singleplayer\01 - kharak system` (674,889 bytes). Its
unchanged bytes were extracted with the supported snapshot VFS codec to
`authentic-save/01 - kharak system`; `authentic-save.json` pins the exact
bytes and source snapshot. It has no `.sav` extension, so the opening's
`.sav`-filtered exit extraction did not retain it automatically. This is an
authentic autosave, not a constructed or patched guest save. Container
integrity and extraction do not establish that a later ordinary Load Game
or whole-state restore has succeeded.

The opening closed after an ordinary CLI quit ACK, guest exit 0 and native
exit 0/no leaks. Its supervisor was detached with file stdio, 1,200-second
slot-admission bound, 2,000-second guest bound, 3,600-second total deadline,
finite cleanup and independent 6,000,000,000-byte disk guard.

## Continuation and perf status

Three continuation admissions closed before any guest process or
endpoint existed because free disk was below the 6.15 GB opening/restore
budget. The first acquired two conservative weighted slots; the second
and third acquired the correctly established one slot. All returned exit
1/no leaks. The last fresh admission followed closed-peer compression but
the available headroom changed again before guest startup. An allocation-free
five-minute capacity waiter was cancelled before it could launch anything;
its more conservative full-capture threshold was unnecessary for the small
continuation. No further runtime admission was attempted after the third
refusal. The precise blocker is shared storage headroom, not a demonstrated
guest or emulator API fault.
Shared free space also fell below the user's 6 GB floor while this worker's
guest was already closed. No floor was lowered, foreign evidence removed,
closed endpoint contacted or failed guest runtime retried.

The installed quick-reference card documents selecting a Resource Collector
then **H** to harvest, and **D** to dock with the nearest capable vessel.
These are useful prospective ordinary fleet actions. They have not yet been
issued or visibly verified by this task, and the objectives screen has not
yet been inspected. No mission action, objective completion or causal
emulator API defect is claimed.

A separate nested perf preparation is under
`scratch/perf-suite/homeworld_demo/mission-progress-20261204/homeworld_demo/`.
It preserves the new checkpoint, exact modules and recovery identities while
leaving the 69 inventoried frozen corpus files unchanged. No new WARP was
started or strict replay qualified: the historical full-window estimate is
about 600 MB plus reserve, beyond observed safe headroom. It must not be
presented as a representative 10-second measurement. All external benchmark
box fields are null; no CPU, FPS or browser/audio correctness claim is made.
