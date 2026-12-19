# WinQuake later QT escape, 9352 (2026-12-19)

**The exact failed execution check is identified. The guest instruction and
cause remain UNKNOWN; no repair or new original run is justified by retained
evidence. Default gameplay and colors remain UNREADY.**

Evidence: `scratch/runs/winquake-later-qt-9352-20261219/analysis.json` and its
source-only `analyze.cjs`. This continues the published
[9336 repair and original](winquake-default-thunk-9336-20261219.md).
Guest traces serve Windows98 emulator compatibility engineering. This task
does not modify game/driver bytes, configuration, authority or expectations.

## Exact failure

The retained stderr gives `$run` index16691, byte offset `0x282125`, through
compiler-generated wrapper17840 and `invokeNeQtSync`. The exact retained
module SHA256 is
`a1ba8fae4ae5e777ffde2220da408f43882c198befa944d9451242a2e4aff720`.
Read-only parsing confirms the offset is opcode0 (`unreachable`) inside
function16691, whose body spans file offsets2628981..2630575 (end exclusive).
The matching compiler facts name16691 `$run` and17840 `$__anonymous_1521`.
Neither the wrapper index nor the final Win32 QT return line identifies an
unimplemented guest instruction.

Canonical `src/13-exports.wat` contains exactly one marker `0xCA165E21`.
It precedes the trap when **code16 is nonzero and EIP lies outside**
`[win16_arena_base(), win16_arena_base() + WIN16_SEG_MAX * 65536)`.
The retained final seven `[i32]` records map to its arguments in order:

| Diagnostic | Retained value |
|---|---|
| Marker | `0xca165e21` |
| EIP rejected by the arena check | `0x074ffcd6` |
| Previous block (`dbg_prev_eip`) | `0x089b16be` |
| Previous previous block | `0x089b16b8` |
| Last dispatched Win16 module | `1` |
| Last dispatched Win16 ordinal | `171` (`0xab`) |
| ESP at rejection | `0x074ffcca` |

These are historical observed addresses, not fixed region bases to copy into
emulator code. The first rejected emulator execution contract is code16 arena
admission. Public QT execution must execute through valid selector state and
settle its caller through the validated bridge. The observation establishes
violation of this implementation's arena check; it does not establish whether
the target is invalid under the actual selector descriptors, whether a mode
transition was missed, or whether the check rejects a legitimate alias. Those
distinctions require the missing state below. No guard is removed or relaxed.

`$run` records block history before execution, and checks escape before advancing
that history again. These fields identify preceding **blocks**, not the exact
consuming x86 instruction, branch kind, effective address or pre-transfer stack.
The last module/ordinal fields are written by `win16_dispatch` and saved/restored
by bridge frames. Module1 is KERNEL; ordinal171 routes to `win16_AllocAlias`.
That is last-call metadata, not proof that alias allocation caused the escape.
The twelve-byte numerical difference between rejected EIP and current ESP
does not prove a RET, stack corruption, operand-size error or bad far return.

## Provenance and observation gap

Against Git `d83893b9cefe6c019eeb2b8e92bb1f3f5ff0f9de`, the source-only audit
checks all163 compiler inputs, exact module/facts hashes and all140 runtime
source reads from the9336 runtime ledger. All match. The inherited candidate
proof's `inputs` list holds base hashes; its immutable overlay supplies the
repaired09e1 candidate hash. Applying that recorded distinction agrees with
current Git and every compiler-facts input. Physical foreign WAT/JS is unused.
The later root1039 documentation change changed no compiled/runtime input.

The retained stdout is API tracing plus scalar escape diagnostics. No faulting
guest instruction bytes, selector descriptors, NE module/segment map, QT request
frame or live stack contents are retained for this trap. The observer writes
evidence on **shared_heap throws** only. Its bounded API-event ring is not
flushed for native `unreachable`, and no new shared-heap throw occurred.
Thus neither that observer nor the runtime source ledger fills the missing
execution state. Mapping the preceding runtime block to original DLL file
bytes without its runtime selector/module mapping would be an assumption.

The runtime source ledger records exit1. Fatal control EOF caused the controller
to send SIGTERM to the native supervisor; the native receipt consequently has
signalSIGTERM/cause incoming-signal, and launcher exit143 with both pipes EOF
and no tracked leaks. This is not ordinary Quit. The original, controller and
port19336 remain permanently closed; none was contacted or restarted here.

## Next reproduction requires a targeted observation

A future separately authorized diagnostic task should first test a bounded,
read-only observer on an authored public LoadLibrary16/GetProcAddress16/QT_Thunk
fixture. It must observe **inside synchronous NE execution**, before bridge
teardown; a returned-main-run `--trace-at` sample can miss this entire call.
Keep the original trap and exception propagation intact.

At the escape marker, capture registers, CS/DS/ES/SS, arena publication and the
relevant selector descriptors, real module/segment ownership, exact QT request
and frame identity, the two preceding blocks' bytes and a bounded stack span.
A small rolling record immediately before their consuming transfer must retain
the exact instruction start/bytes, decoded operand/address widths, actual
transfer kind/target and pre/post ESP. Post-trap ESP alone cannot recover those
operands. Bound the total diagnostic output (for example16KiB), and demonstrate
the observer's coverage and overflow behavior on authored near/far calls and
returns, including nested QT execution, before admitting any original.

Only then request one fresh default original with current complete Git/module/
media proof, ordinary settings, native supervision, weighted locks, disk floor
and finite output/deadline guards. Stop permanently at its first fatal event;
do not reuse old endpoints or infer gameplay from supervisor termination.
Use the captured consuming instruction to author a public-path baselineRED
regression before implementing a narrow repair. This is an observation plan,
not a validated runnable command or permission to launch now.

## Closure and performance

This task makes zero production/test behavior changes, runs zero originals,
builds, emulator tests or bench boxes, and spawns zero workers. Canvas9344's
heavy priority was respected. Source-only provenance/diagnostic assertions pass
under Node24; new documentation and preparation are checked separately.
No behavior GREEN or fresh fullbuild is claimed. Foreign dirty/held files,
old results, unique modules/media and recovery helpers/donors are preserved.

The [perf preparation](../perf/recipes/winquake_shareware/later-qt-9352/README.md)
is one UNREADY preparation, zero runnable recipes. There is no default gameplay
checkpoint, snapshot/WARP equivalence, CPU/FPS number or qualified gameplay
capture route. START/walk/fire/ordinaryQuit/default colors remain unproved.
Box ID/state/create/delete/expiry/stop receipt are all null. Publication,
Telegram delivery and ownership release are recorded in result.json, written
last in the evidence directory.
