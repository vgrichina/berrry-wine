# MDK2 current published-main tutorial and original Quit, 2026-12-20

Run `scratch/runs/P1-mdk2-current-release-20261220/` freshly reaches
controllable Kurt through the registered `mdk2_demo` original New Game / Medium
route. Forward movement, chain-gun firing and generated nonzero audio work.
The original pause Quit / Yes, followed by title Quit / Yes and the demo's
promotional exit screen, produces **guest exit 0 with unforced retirement**.
Target damage, a completed tutorial and full-speed operation remain unproved.
December 18's forced host Stop remains host Stop; this run does not relabel it.

The tested published Git source is
`24578998a473b93e79e44ce0cc35aab3c0b8cdf2`; its module SHA-256 is
`03de806d6d2bba635143e4743d60dc81d9330968be7d373d261996b55b635f61`
(2,938,135 bytes). The established Git source reader excludes the fourteen
foreign modified source/test/tool paths and untracked helpers. All 295 consumed
tracked inputs, including 163 compiler inputs, match the later published
`3d6fa9729beaac7ee78ad563456c6d7df0a59966`; all 178 served source/module
records verify. The compiler-only locked build and eight existing menu-helper
tests pass. No production code changes or full `tools/build.sh` pass are claimed.

All 29 installed fixture/inventory pins match before and after. The original
761,856-byte `mdk2Main.exe` remains SHA-256
`b3e0226e411abff17ddabb723e493e95579490cb49bfe3787b1eade1144e27c1`;
the 88-byte `save/config.lua` remains
`87261f003683d21f366e28e3c37c89d85804e69daaa2348b17da15bfe8e902ba`.
No recovery download, registry entry, executable/Lua/configuration/clock patch
or alternate fixture was needed. Guest input and read-only original analysis
here implement Windows 98 emulator compatibility, not real input capture.

Chrome 151.0.7922.108 uses the existing browser route, default clocks, sound,
512 MiB memory and both guest Workers. WebGL is unavailable, so the maintained
software executor renders the game. This is rendered browser evidence, not
null-GPU CLI evidence. Only `DBUS_SESSION_BUS_ADDRESS` is omitted from the Chrome
child environment; startup/protocol timeouts remain 15,000 ms. A page-only CSS
change hides the debug overlay for screenshots. No emulator setting is altered.

The title's initial idle timer entered `playdemo=1` before the attempted New
Game selection; that interval is explicitly excluded. Escape returned to the
original title. The accepted selection visibly opens Select Difficulty / Medium
(`browser/06-select-reviewed-new-game.png`), with owning-Worker state
`current=diff`, menu scheme and no `playdemo`. A balanced **400 ms Enter**
confirms Medium. Balanced Escape skips the original comic and cinematics;
one skip reaches Pause, and original Continue resumes the tutorial. The accepted
game state is `file=l1`, scheme `game`, `showmenu=0`, `loadFlag=0`, no pending
scheme and `playdemo=null` (`17-controllable-game-state-read.json`).

A balanced one-second Up hold moves the generation-checked original player
from Y=124 to Y=137.22517395, with HP=100 before and after, and reaches the
shooting instruction (`19-actual-tutorial-forward.png`; owning-Worker player
reads 18 and 20). Ordinary Mouse1 holds fire the chain gun. The selected
in-hold canvas capture `fire-held-450.png` shows the raised firing arm, blue
discharge and airborne casing. The two tutorial targets remain visible;
no target hit, damage or destruction is established. The master audio analyser
reports running AudioContext, 256 samples, peak **0.0604415052** and RMS
**0.0174641198** (`22-tutorial-generated-audio-audio.json`). This proves
generated nonzero samples, not subjective audio quality.

The gameplay-only diagnostic window lasts **8,035.155 ms**, wholly before
Pause. It records 159 presentation notifications (**19.788 Hz**), with interval
median 44.575 ms, p90 75.720 ms and maximum 109.300 ms; browser RAF is 59.986 Hz.
The notification kind `gpu` names the stream path, not physical GPU execution.
Read-only observations between main-Worker slices give 315 samples and 156
distinct observed original timer values. Raw timestep median is 43 ms, p90
79 ms, maximum 124 ms; simulation timestep maximum is 100 ms. All sampled pause
flags are zero. Original game time advances 7.987839 s across 7.987700 s of
Worker observation time.

The original timer at `455f30` takes a QPC difference, maintains raw timestep
`4b0f78`, and clamps the simulation timestep `4b0f74` to approximately
**1–100 ms**; the original update path consumes that variable timestep.
The retained disassembly and `24-gameplay-only-diagnostic-cadence-*` records
support that pacing comparison. The launcher's 60 Hz video-mode parameter
does not establish a 60 Hz logical-frame cap. Observations can repeat or miss
updates, so **exact logical FPS is unknown**. These shared-host software
numbers are diagnostic only: no CPU throughput, hardware, sustained busy-scene,
fixed-work performance or full-speed claim, and no quiet benchmark box.

For exact normal Quit, Escape opens the original Pause menu; Up selects Quit,
Enter opens `quitconfirm`, Up selects Yes, and Enter returns toward the title.
A transient loading sequence and Escape precede the reviewed title state;
the original read then proves `file=startscreen`, `playdemo=null`, title scheme
and selected item 4. Left selects the red-X Quit item, and Enter opens
**`exitconfirm`**, distinguished from `quitconfirm` by the read-only original
state (`41-inspect-original-exit-program-confirm-read.json`). Its default Yes
is confirmed with balanced 400 ms Enter. The original promotional screen
(`original-demo-exit-promo.png`) runs and exits without another input.

At 17:20:58 UTC, `natural-retirement.json` records process exit 0, stopped,
memory null, guest Worker absent, guest/render retired, **forced=false**, and
no retirement errors. There is no `stop.json` and no host Stop call on this
path. Browser exit is 0 with both pipes at EOF; native supervisor and scope
exit 0 with no leaked processes, all tracked PIDs absent and profile removed.
The outer exec session, polled after completion, separately reports 143; its
cause is unattributed and no wrapper-zero claim is made. The independently
retained normal guest exit and native/browser receipts precede that observation.
One page-read command remained unconsumed after natural exit and is retained
as `unexecuted-after-natural-exit.json`; no stale endpoint was contacted.

The original fourteen foreign diffs remain byte-identical. The broader final
diff additionally contains the concurrently owned LF2 preparation edit, which
this worker neither changes nor adopts. Recovery scripts, exact source reads,
binary diffs and lifecycle receipts stay in the ignored run directory. All
three emulator locks are released. No Boat box was created: box ID, state,
expiry and stop receipt are all null.
