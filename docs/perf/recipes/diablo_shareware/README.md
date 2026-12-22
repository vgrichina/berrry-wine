Public Diablo Shareware (`diablo_shareware`) is distinct from the August
prerelease `diablo_demo`. This remains **preparation, not a released perf entry**.
See the [published-queue report](../../../re-notes/diablo-published-queue-gameplay-20261222.md)
and `recovery.json` for exact sources, receipts and limitations.

Fresh original play passes Cathedral combat/first kill, real guest input,
nonzero original mixed audio and original normal Quit. The successful CLI route
shows XP0 becoming64, settled skeleton remains and life70/70. The fresh browser
busy-scene observation counts148 completed game updates over7.415655seconds
(19.9578Hz) and148 actual DirectDraw presentations at the original50ms deadline,
with verifier disabled and presentation cap zero. These are normal-play cadence
observations; they are not quiet CPU performance or recorder throughput.

Capture6 on published `9c13ed6cb22f1adac6cdc75df41ffb39a1e64adf` passes original
and independent-record comparison: batches5071..5271/full200/10000guestms,
168 canonical participating presentations, full512MiB includingzero, every
actual instance/global and21 canonical host parts, all crossings/input,
restoring-process preSTEP parity and record END/four scanner joins0. Actual
production26363 and deadline-watch69696 join0; native0/null/leaked:false.

Separate native-replays6 fails the unchanged V8 300000ms deadline after
requesting4of5 segments, done:false. SpiderMonkey is unrun. Both-native
qualification, the complete maintained entry and quiet CPU are unfinished.
Diagnostic profile7 uses the identical successful-capture6 full-work program;
its closed log and actual V8 native code identify the exact full-memory scanner
as dominant. The scanner already has unrolled SIMD loops; no further justified
fix, new scanner variant, engine-flag workaround or CPU claim is made. Processor
version mismatch and the incomplete single-function SpiderMonkey extraction
range are disclosed. All owned processes are closed; no box was allocated.

The canonical module is `2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`
(2950067bytes), compiled from immutable published Git after the Doom/OpenGL
merge, excluding all14 held WIP. Actual compiler custody records188 reads and
176 unique inputs (165 source files including main plus11 compiler/library
files). Every later scope checks exact compiler equivalence before using this
unique module by reference. Current browser equivalence separately verifies
165 actual served inputs and six server files against9c13ed6cb. Runtime, Node,
module and all eight original media hashes are independently retained; no
shared dirty build/source/media copy is authority.

Ordinary route: Single Player (320,213), Warrior/GAL, OK (348,446), original
Load Game; north through Tristram to Cathedral Level1. The original browser
Save Game earns a healthy70/70 entrance save. The CLI route loads that save,
walks to a skeleton and earns the healthy batch5071 checkpoint before attack.
Use complete ordinary mouse/key edges and potion keypresses; repeated balanced
attack clicks work in the browser, where holding attack alone was insufficient.
Escape opens the original menu; Quit Diablo (320,315) must produce original
ExitProcess(0). Scheduled capture stops are separate evidence.

Recover from `scratch/runs/P1-diablo-published-queue-gameplay-20261222/` using
published Git and the pinned source-reader/dependency recipe. Unique inputs are
`ordinary-natural/healthy-combat.wasnap`, the original healthy browser save,
`capture/input.txt` and the canonical modules/helpers. Successful capture-only
artifacts are in `capture6/suite/diablo_shareware/`; their maintained plan still
has bothNativeEngines:false and measurementReady:false. Capture5's earlier
capture-only success and all failed/cancelled scopes retain their own receipts.
Never reuse failed capsules or closed endpoints, rewrite metadata, patch guest
progress/health/clock, or reduce work/coverage/deadlines to pass qualification.

Published repairs `67be5e42`, `2e8b79bb`, `fd766c5e` and `2dab4c12` each have
focused tests and exact normalFULL before strict pull/push. They repair browser
endpoint publication, recording/packaging custody, observer-tool identity and
native root-cache/private-SHA parity. Original and record limits remain40min
each; exact native limits remain300000ms each. A future fresh qualification
needs a genuine code/resource change and coordinated leases/current pins.
Only a completed accepted replay can admit the prepared decent multi-game
quiet batch on approved `wine-bench-*` hosts. No quiet CPU median is admitted
from this ops box. The full owner goal stays active.
