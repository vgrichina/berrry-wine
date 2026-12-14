# Queue/timer Windows reference packet (5524)

This prepares one authored PE32 packet for the owner's real Windows 98 VM.
It supplies **no native answers** and changes no production semantics or 5512
assertions. All experiments concern their own windows, queues and threads;
there is no real-user input capture, security work, original game or browser.
The eight uncommitted 5512 paths remain untouched. No worker sends Telegram;
root reviews the sealed packet before sending any owner request.

Evidence and the transferable packet live in
`scratch/runs/user-queue-timer-windows-reference-20261214T5524/`.
The packet subdirectory is `packet/`; the EXE is `Q5524.EXE`, its exclusive
output is `Q5524OUT\Q5524.LOG` beside the EXE. `SHA256SUMS` covers the EXE,
two sufficient source files, schema, inventory, README and short owner request.
`SHA256SUMS.sha256` seals that manifest. Exact EXE/manifest hashes and the
publication outcome are in the run's final `result.json`.

## Cases and evidence boundary

The focused 5488/5500/5512 notes and exact interval/queued-quit fixtures were
read first. The retained nine quit conflicts have NULL-HWND queued WM_QUIT,
an unrelated B HWND filter, range 0x400..0x400, and Get/Peek keep/Peek remove
across ring/wrapped/overflow setups. Prefix counts are **3/3/66**, respectively.
Windows' native ring position is not publicly controllable: ring and wrapped
therefore map to the same API sequence. The inventory explicitly maps all nine
conflicts onto six native cases, without inventing expected outcomes.

There are **45 queue cases**. Controls distinguish PostQuitMessage from
PostMessage(NULL/B/C, WM_QUIT), matching and unrelated HWNDs, parent B selecting
child C, NULL and -1 filters, excluded and containing ranges, Get and both Peek
removal modes. Each case creates an owned thread and hidden, labeled A/B/C
windows; C is B's child. Public window-role records identify raw HWNDs and
creator TIDs. Primary MSG records preserve all seven DWORDs, raw return DWORD,
last-error sentinel, filter and call start/end ticks. Later scoped peeks retain
queue contents and final empty queries; they do not assert a global FIFO merge.
The later 0x10..0x12 scan also captures a containing-range fallback left queued
after a quit return. A final static guard checks both endpoints. This was caught
after the initial local packet commit; the corrected packet is regenerated,
tested and committed separately, with the original publication failure retained.

The **ten timer cases** use 0/1/9/10/55/65535/0x7ffffffe/0x7fffffff/
0x80000000/0xffffffff. All 18 retained modern assertions map explicitly to five
distinct public UINT patterns: the two extraction routes and signed/2^32 JS
aliases do not create different public SetTimer arguments. The other inputs
provide controls around small and high values. Each timer uses main's owned B
HWND, explicit ID and NULL TIMERPROC, samples at most four matching deliveries
or 600 ms, calls KillTimer with the original HWND/ID, and records bounded later
WM_TIMER retrieval. Zero observations mean **NOTOBSERVED**, not inferred clamp.
No public API exposes Windows' internal stored timer interval.

Microsoft's [GetMessageA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getmessagea)
and [PeekMessageA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-peekmessagea)
documentation supplies interface/filter intent, including the WM_QUIT range
exception. [PostQuitMessage](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-postquitmessage)
is a void thread-quit API. [PostMessageA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-postmessagea)
advises against posting WM_QUIT; those cases are expressly discouraged-usage
characterization of the retained ambiguity, not documented predictions.
[SetTimer](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-settimer)
and [KillTimer](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-killtimer)
define the public arguments and cancellation pairing. Modern documentation and
modern Windows runs cannot establish Windows 98 outcomes. Wine is never used.

## Bounds, cleanup and metadata

Main never enters GetMessage. After a ready/start handshake, it waits 200 ms
for the worker's returned event, posts an owned matching fallback if necessary,
signals continuation, and waits at most 2000 ms for the thread. Fallback uses
0x400 (excluded range) or 0x10 (containing range), wParam 0xfab05524 and lParam
0x5524; NULL/-1 filters use dynamically resolved PostThreadMessageA. Missing
that API emits UNAVAILABLE and skips affected queue cases, including Peek cases
whose infrastructure fallback would require it. Source/target TIDs, HWND,
timestamps, post result/error, ready/returned waits, event results, join and
thread exit information are separate from MSG results. Fallback is never
interpreted as WM_QUIT success.

The worker resolves its HWND before signaling ready, and retains windows and
thread identity through the continuation gate. Expired synchronization waits
abort the entire owned process through flush/close/ExitProcess; they cannot
release a target while main could still post to it. An atomic exchange on
authored storage admits one finalizer; a losing owned thread exits normally
through ExitThread. Normal cleanup destroys C/B/A on their creating thread,
returns stdcall4, joins it and closes all thread/event handles. Infrastructure
abort is explicitly status35/active1, not a naturally joined or native-answer
claim. There is no TerminateThread, global discard pump or foreign endpoint.

The fixed elapsed budget is 55 seconds with bounded steps (the longest parent
case waits total 3700 ms); the intended internal limit is below 60 seconds and
the owner's outer limit is 75 seconds. This is not a hard real-time guarantee
against suspended VMs or stalled OS I/O. There are no long sleeps: Sleep(1)
only supplies scheduling opportunities. At most 4094 staged records plus two
reserved terminal records produce **524288 bytes**. Main normally writes the
file after staging. An abnormal finalizer uses separate buffers and snapshots
only fully published records, so an unjoined writer cannot corrupt that prefix.
Short writes, flush/close failure, existing directory/file, deadline and failed
infrastructure are failures, never semantic passes. All output is new/exclusive.

GetVersionExA records actual OS/build/platform/CSD. Optional VERSION exports
record USER32.dll's public fixed file version or UNAVAILABLE. A 128-sample
GetTickCount/Sleep(1) context records positive tick deltas and elapsed ticks;
this captures scheduling/coalescing/VM jitter context, not precise hardware
resolution. No timeBeginPeriod, settings, registry, network, clipboard, global
hook, automation, OS-memory inspection or undocumented structure is involved.

Unmeasured: internal stored intervals; high-input eventual delivery; every
11/54/56 adjacent value; replacement/capacity/thread timer/TIMERPROC; A/W parity;
Win16; native internal queue storage; original-game behavior.

## Recovery and validation

On a development machine with Node 24, from the checkout or included sources:

```sh
node tools/gen-queue-timer-reference.cjs NEW_NONEXISTENT_DIRECTORY
node test/test-queue-timer-reference.cjs
node test/test-queue-timer-reference.cjs --selftest
```

The generator refuses even an existing empty directory. Source-copy recovery
reproduces the complete manifest byte for byte. Static tests inspect the PE32
headers, fixed base, import allowlist, no CRT/installer/DLL payload, stdcall
worker/default callback and API argument order, own-thread fallback, bounded
writer, single finisher, inventory coverage and malformed protocol rejection.
The checked LoadPE synthetic run traps all experiment imports and exercises
only `/selftest` file writing: exact records, exclusive refusal, saved registers,
stack guards, data cap, separate emergency finalization, short-write rejection
and malformed PE rejection. Emulator responses never answer queue/timer cases.

Node 24.22.1 PATH-locked full build and LoadPE caller checking are required before
the own-path commit. The run preserves actual logs, tested module SHA, source
pins, exact new-file patches, supervised closure, admission misses and limits.
The first matrix-refinement test accidentally changed a header-offset assertion
from 48 to 45; that failure is retained, corrected, and not a native result.
Initial 48-case packets were development artifacts; the sealed inventory is 45.
One two-slot admission miss launched no runtime. Runtime scopes close on actual
child completion and pipe EOF; PID/resource discovery is sampled. No frozen
fixture is invoked, no foreign review is repaired, and no clean published module,
Windows answer, CI, deployment or performance result is claimed. No remote box
was created: box ID/state/expiry/create/delete/stop receipt are all null.
