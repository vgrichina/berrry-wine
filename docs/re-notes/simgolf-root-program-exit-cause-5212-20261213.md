# SimGolf public root terminal provenance — 2026-12-13 (5212)

This is original-game Windows 98 emulator compatibility and lifecycle work.
Only public API/process identities and already-computed emulator lifecycle
scalars were inspected. No original instruction/stack/private-buffer reads,
disassembly, asset decoding, game patch, game input or media fetch was used.
Evidence: `scratch/runs/simgolf-root-program-exit-cause-20261213T5212/`.

## The retained 5200 terminal has a specific source boundary

The retained message is **Program exited (worker)**, rather than the plain
message emitted by the browser's `exit` import. Its receipt names selected
root PID 1000, endpoint 1, no children, running at emission, unknown exit code,
and two active secondary thread records. The exact branch in `host.js`
requires `!r.threadSendPending && !r.eip && !r.yield`, logs, then calls Stop.
`r` is the first result of `Promise.all([runMainThenEnd(), runThreads()])`;
secondary completions are the second result. The main result comes from the
owning GuestThreadHost/WorkerLink slice, matched by its pending request sequence.
WorkerLink ignores messages after `_stopped`, and the host checks `running`
before reaching the terminal branch. These are source guards against a stopped
owner reporting completion. However, 5200 retained neither the terminal reply
sequence nor the consuming TID/incarnation: stale-generation provenance cannot
be positively certified or diagnosed from that historical receipt. Authored
controls record the actual endpoint, slice sequence and consuming incarnation;
none of those new receipts can be backfilled into 5200.

The lifecycle source files in published35512bfee and published317d3499c are
byte-identical. `source-boundary.json` retains their hashes and the exact
terminal branch. Existing source and the retained message therefore identify
the **main Worker zero-EIP/zero-yield host transition**. They do not identify
the historical consuming operation, certify an ordinary entry return, or turn
EAX 260 into an exit code. The last 5200 raster trace predates its terminal.
Historical5176 outer SIGTERM after native0 and historical TID2/3 initial-miss
diagnostics remain separate.

## Qualification uses the actual browser Worker path

No production diagnostic extension or semantic change was needed. A run-only,
default-off Worker binding arms the published `configure_terminal_transfer`
channel once before execution. It records public API-name dispatches and scalar
`exit`, `exit_thread`, and `process_ctl` arguments, forwarding receivers,
arguments and results unchanged. At the actual terminal reply it copies the
existing transfer enum, real TID, endpoint incarnation, yield, pending-send,
recognized ThreadProc-return flag and returned DWORD if present. It neither
decodes guest instructions nor reads call frames. Each endpoint retains at
most 64 ordinary records and one reserved terminal record; suppression is
explicit. No diagnostic guest-clock sampling or extra guest callback is added.

Forwarded guest/API tracing stays off: the production forwarding option also
reads guest call frames. Only the emulator-owned public API-name bytes are
copied for decoding. A page listener records the actual slice reply before
the owning host logs its terminal; the host receipt is synchronous before
Stop. Main attribution requires the selected root host and its slot-0 endpoint.
Secondary replies cannot replace that process's recorded main reply.

The child controls caught a real **observer** defect: `WineAssembly` has no
`.parent` field. Testing that field labels ordinary child hosts as roots.
The corrected binding uses the explicitly selected root and the existing
tracked child process-object relationship. It does not change process creation
or completion. The retained 5200 scope had only the selected host and no child,
so this defect does not turn its terminal into a child completion.

Seventeen qualified discrimination cases include:

- Root ExitProcess(0/23) and self-TerminateProcess(29): distinct public API
  receipts, scalar exit import, known code, then host terminal before Stop.
- Main-entry RET versus NULL JMP: distinct consuming enums, TID1/generation1,
  actual zero-EIP/zero-yield reply before terminal before Stop, unknown code.
- Secondary ExitThread(37) and recognized ThreadProc return(41): real owning
  TIDs, correct per-thread state, with the selected root still running.
- All fifteen secondary owners initialized together: actual browser TIDs2–16,
  recognized return41 and matching consuming TID/incarnation for each.
- Ordinary child exit0, exit43 and entry return: child PID1001/parent1000,
  completed process object, and root still running without a root terminal.
- Child exit43 followed by root RET: separate process receipts in the correct
  order. Root RET with a live sibling also retains its own slot-0 reply.
- Ordinary host Stop, explicit controller cancel, and default-off exit23:
  no invented guest/root terminal for Stop/cancel and no Worker observer rows
  with the binding disabled.

The sole-thread public ExitThread(37) control takes the existing main-loop
unsupported-yield2 fatal path. That is a separately identified compatibility
boundary, not the zero-yield 5200 message and not Windows parity evidence.
Raw PE-entry return intent and Windows98 reference behavior were not inferred
from an emulator fixture. No causal emulator repair is established by these
discrimination controls.

Initial authored scopes retained a startup-only early Stop and an observer
TextDecoder shared-view trap; both were closed before any original. Copying
the public name bytes and waiting for running Worker readiness repaired the
harness. Two initial child scopes using the absent `.parent` property were
also closed and excluded. An aggregate assertion caught a fixture started
before explicit expanded-cache configuration; a fresh authored expanded-cache
root/live-sibling control passed. Nonblocking admission denials started no
supervisor/emulator and remain WAIT, not original attempts.

## Pins and validation

The qualified published source is
`317d3499c76f3bf59236819c6ed978d6c2eb8944`; canonical module SHA-256 is
`f6726fcbf053e9f2bbb3a9d043de6b3c563dbaf5ccbac3d9156dabd6508698cd`.
All 160 WAT inputs, compiler inputs, served lifecycle sources and 1,763 local
media files were pinned and checked before the original allowance. Compiler-only
canonical bytes have no optional region-layout custom section; that does not
claim parity with a differently stamped module. Earlier authored harness
attempts used a separately retained published2126b974 module and are not
relabeled as final qualification.

The locked Node24 full build passed. Focused checks passed for terminal Stop,
Worker-main exit registers, Worker slice retirement, independent host/Worker
lifecycle, terminal-transfer provenance and checked LoadPE callers. The final
terminal-transfer test explicitly selected the retained canonical module;
the initial focused invocation used the ordinary build module and is recorded
separately. The binding's literal unit controls cover default-off behavior,
shared public-name decoding, receiver/argument/result forwarding, cap exhaustion
and its reserved terminal. No CI or Windows parity claim is made.

## Sole fresh original: no reproduction, deadline custody failure

The one authorized diagnostic original started at 16:20:30.761 UTC with a
fixed 16:32:30.761 primary deadline and 16:33:00.761 cleanup deadline. Admission
slot1 was WAIT before any supervisor/emulator; slot2 admitted the sole actual
original. It used the qualified published canonical pin, 512MiB browser Worker,
explicit expanded cache, default clock/CPU/audio/software fallback, private
VFS, defaultViewport:null and zero inputs. The immutable helper hashes and
source/compiler/media receipts are retained.

The natural course was **Christmas Pines MC**, with a black public play area
and an advancing public calendar. This differs from 5200's colored Ocean's
Edge; it is no matched course comparison or terrain diagnosis. The last scalar
receipt is 3.235 seconds before the fixed primary deadline: selected PID1000,
main endpoint1, two active secondary records, no children, five initialization
rows, running true, no Worker errors and no root terminal. Running alone is
not a progress claim. No consuming terminal scalar or known guest exit code
was produced. The 5200 consuming primitive remains UNKNOWN.

The outer tool session then ended with **143**, without the launcher's final
receipt, native receipt, Chrome terminal receipt, or Stop memory-release ACK.
The sender and native termination cause are UNKNOWN; this is not a guest
terminal and is not the historical5176 native0/outerSIGTERM sequence. The
original scope was closed FAILED/UNKNOWN and was never contacted again.
Chrome PID324603 remained alive after its controller disappeared. A separate
finite local cleanup verified the recorded PID, exact owned profile and
process start identities, then terminated only that Chrome tree. An initial
identity assertion sent no signals because Chrome rewrites argv into one
string; correcting the comparison permitted cleanup. All ten recorded Chrome
PIDs disappeared, and its owned profile was removed. Cleanup finished at
16:33:21.775, **21.014 seconds beyond the fixed cleanup deadline**. This is a
custody/cleanup failure, not a successful 720+30 run. The missing original
native receiver PID and Stop/Chrome ACKs cannot be reconstructed or claimed.

Twenty-five completed authored/build/focused native receipts have no leaks;
physical checks find all 1,122 recorded PIDs absent, including the manually
closed original tree and known helpers. The original missing native receipt
is excluded from those 25 successful custody receipts. Discovery is sampled,
not an exhaustive process-history journal; the initial load-only check also
has the stated unretained-PID limitation. No owned original-profile argv
references remain. Box ID/state/expiry/stop receipt are all null: no box was
created.

## Resulting boundary

The historical root message is explained at the host decision boundary:
**the selected root main Worker returned no pending thread send, EIP0 and
yield0, and the host logged before Stop**. It is not the public ExitProcess
import message, ordinary child completion, or a scheduler completion selected
instead of the main result. The retained evidence cannot distinguish the
consuming RET/JMP/CALL, identify a public guest exit operation, or assign a
known guest exit code. The actual browser authored controls qualify those
distinctions for a terminal that is captured; the sole fresh original did not
supply one and ended with failed deadline custody. No semantic lifecycle or
renderer repair is justified, no production code was changed, and no second
original or post-fix original was run. Evidence is sealed with result.json
written last. Git contains this note and the appended demo index only.
