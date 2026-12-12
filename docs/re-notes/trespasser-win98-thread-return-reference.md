# Authored Windows 98 ThreadProc return reference (4092)

**Windows 98 result: PENDING. No emulator semantic repair is authorized by
these fixtures or the emulator comparison.** The owner must run the concrete
probe in a real Windows 98 VM and return the receipt below first. No Wine run
is a reference. A modern Windows result, if obtained separately, must identify
that OS and remains unqualified for Win98.

This is Windows 98 emulator compatibility engineering using public KERNEL32
APIs and our own ordinary entry code. It contains no game bytes, media, reader,
disassembly, patch, deliberately faulting NULL jump or security target.

## Question and scope

Trace4080 (`d29c8504bf1e88d4fc3aa980a1fa8a50c07702ae`; latest
[Trespasser notes](trespasser-demo.md)) recorded an actual plain `RET` at
`005DFF9E`, from entry `005DFE20`, consuming zero at preESP=stackTop-8,
postESP=stackTop-4, EAX=`FFFFFFFF`. Its thread record supplied parameter
`00B2DD44` (`diagnosis.json`, threads entry with startAddr=6159904,
endpoint=3). Existing 26 authored emulator controls distinguish the transfer
but cannot establish native Windows entry-wrapper behavior.

The probe passes that same numeric parameter **as an opaque scalar, never
dereferenced**. Each authored entry records its actual `[ESP+4]`, saves its
entry ESP, checks a temporary stack sentinel, removes only that sentinel and
leaves the incoming frame intact. Its final instructions are:

| EXE | ThreadProc ending | Intended distinction |
| --- | --- | --- |
| `r4.exe` | `MOV EAX,FFFFFFFF; RET 4` | valid WINAPI control |
| `ret.exe` | `MOV EAX,FFFFFFFF; RET` | plain-return ABI question |
| `exit.exe` | `MOV EAX,FFFFFFFF; PUSH EAX; CALL [ExitThread]` | explicit-exit control |

No OS return address is replaced or examined. The native wrapper supplies its
own normal return address; the probe does not seed a NULL return on Windows.
It therefore tests wrapper behavior rather than manufacturing the emulator's
zero sentinel. No process fault handler is installed and no OS code is changed.
Even a successful receipt establishes behavior only for the identified OS
build and this minimal entry; it does not certify every game continuation.

## Files and recovery

Tracked source: [generator](../../tools/gen-thread-return-reference.js),
[focused test](../../test/test-thread-return-reference.js), and unchanged
`test/helpers/mini-pe.js`. Generated PE32s have fixed image base `00400000`,
one section, i386, subsystem version 4.0, no CRT/TLS/resources/exports, and
only ordinary KERNEL32 imports. EXEs are 4,096 bytes each; the native runner
is 5,120 bytes. The fixed base and RWX section are the existing mini-pe fixture
format. They contain only imports, bounded data and authored ordinary x86.

Evidence folder:
`scratch/runs/trespasser-win98-thread-return-reference-probe-20261212T4092/`.
The **final** VM inputs are in `vm/`; `vm/SHA256SUMS` and
`vm/probe-manifest.json` give exact hashes, sizes and conservative output bounds.
Any `draft-marker-vm/` artifacts belong to an earlier local preflight with a
different opaque scalar and are not the VM request.

From the repository root, using Node 24, regenerate into a new empty directory:

```sh
node tools/gen-thread-return-reference.js /chosen/empty/TR4092
sha256sum /chosen/empty/TR4092/*.exe
node test/test-thread-return-reference.js
```

Recovery is deterministic: the four generated EXEs must match `vm/SHA256SUMS`.
Node/JS is only needed to recover/build them, not inside the Windows VM.

## Owner's Windows 98 run

Copy exactly the four final `vm/*.exe` files into a newly chosen local VM
folder such as `C:\TR4092`. The current directory must be that folder. Each
file opens only its fixed relative text filename (`r4.txt`, `ret.txt`,
`exit.txt`, `runner.txt`) using CreateFileA/WriteFile; existing same-name text
would be replaced, hence use a new folder. There are no network, registry,
system-file, hook or installation actions.

Run **`runner.exe` once**, from that folder. For example, in the VM command
prompt:

```bat
C:
CD \TR4092
START /W RUNNER.EXE
TYPE RUNNER.TXT
TYPE R4.TXT
TYPE RET.TXT
TYPE EXIT.TXT
```

Do not run the children separately: the runner is their process-level deadline.
It starts each case in a separate process with CreateProcessA and no inherited
handles, waits at most 10,000 ms per child, and on a nonzero wait result calls
TerminateProcess on **that child only**, then waits at most 1,000 ms. Unknown
cleanup stops the runner with result 31 instead of launching another child.
No unbounded waits or looped launches occur. The child itself uses a 5,000 ms
WaitForSingleObject on its single thread and exits its process after reporting.
Allow 40 seconds in a normally advancing VM; if the runner has not finished,
stop this probe scope and report incomplete/host timeout without rerunning.
The owner should keep an independent finite VM-host deadline (45 seconds);
VM suspension or an OS/API hang is outside the runner's timing guarantee.

The parent records each child's process CreateProcess return/LastError,
completion wait, GetExitCodeProcess BOOL/DWORD, and any termination/cleanup
wait. `runner.result=00000000` means all three children returned process code
zero. Result 1 means a child timed out or had a nonzero/unknown result, 30
means launch failed, 31 means cleanup remained unknown, 90 means output I/O
failed. `START`/shell ERRORLEVEL is not the process receipt; the parent logs
are the receipt.

Each child uses CREATE_SUSPENDED so CreateThread handle, LastError, TID and
caller-sentinel results are written before ResumeThread permits the entry.
LastError is cleared before each measured operation; a success-side value
is recorded without interpreting it as an error. It then records entry
parameter/ESP/sentinel, resume count, thread completion wait and
GetExitCodeThread BOOL/LastError/DWORD. Caller ESP and stack sentinel must
survive the public calls. The formatter preserves all registers with
PUSHAD/POPAD; every synchronous WriteFile checks BOOL and exact byte count.
Each log buffer/count slot is separate, and each line is written at most once.
The conservative child output bound is 528 bytes; runner bound is 610 bytes.

Child `process.result`: 0 = thread completed, parameter matched and exit DWORD
was `FFFFFFFF`; 20 = CreateThread failed; 21 = completion/parameter/exit value
differed; 22 = caller or entry stack-sentinel failed; process exit 90 = I/O
failed (possibly no result line). An OS exception or fault dialog can leave a
partial child log; retain it and the runner's deadline/process result.
`FFFFFFFF` is a legitimate thread exit DWORD, not STILL_ACTIVE (`00000103`).

Return this precise receipt to the coordinator:

1. Real OS identity: Windows 98 or 98 SE, exact build/version, VM software and
   run date; a `winver` screenshot or equivalent existing OS evidence. No game
   installation or game execution is needed.
2. The exact four input EXEs (or round-trip copies for host SHA256 verification)
   and their hashes matching final `vm/SHA256SUMS`.
3. Raw `runner.txt`, `r4.txt`, `ret.txt`, `exit.txt`, including partial/missing
   logs; report missing explicitly. Record any crash dialog and whether a
   child was terminated or the 45-second host deadline fired. No memory dumps.
4. Start/end times, whether the runner completed, its final result line, and
   confirmation that all probe processes ended. If cleanup is unknown, stop
   this scope and report that fact without another run.

The decisive comparison is successful valid WINAPI and explicit ExitThread
controls, plus the plain-RET entry parameter, thread Wait/GetExitCode result
and actual process result on that same Windows build. Documentation quotation
alone does not satisfy this receipt. No repair should proceed on an incomplete
receipt or failed controls.

## Local validation and limits

The focused test independently parses the PE headers/import names and checks
case isolation and exact terminal instruction distinctions. It loads authored
PEs with `checkLoadPeEntry(e.load_pe(n))`, executes the public child APIs and
bounded WriteFile output, and checks parameter/sentinel/completion distinctions
on the production cooperative ThreadManager. It also executes the authored
RET4 entry body on real initialized TIDs 1..16; its file-handle setup is a VFS
test seam. No synthetic large TIDs are used.

The local emulator comparison reports `r4`/`exit` thread DWORD `FFFFFFFF`,
process result 0; `ret` thread DWORD 1, process result 21. All three receive
`00B2DD44`, signal their thread handle, succeed GetExitCodeThread, and preserve
the caller/entry sentinels. These expected local observations freeze the
current behavior and do **not** make it a Windows oracle. The native runner's
process creation/deadline behavior remains unqualified until the VM run.
No Trespasser launch/replay, emulator behavior/default/diagnostic change,
Wine run, game RE, external box or deployment occurs in this task.
