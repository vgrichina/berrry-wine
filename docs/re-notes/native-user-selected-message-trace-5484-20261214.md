# Authored USER poll-flood reproduction (5484): selection unresolved RED

The requested optional producer-side selected-message trace is **not
implemented**. This task adds an independent executable reproduction and
records the missing producer contract. Production USER, the observer, Worker
integration, interpreter, clocks, queues and callback continuations are
unchanged. There is no new selection usage to document in `docs/tracing.md`.

This observes only emulated Windows guest USER APIs for emulator compatibility.
It captures no physical user input. No PocketTanks, parked original, browser,
Wine, Windows oracle, remote box or deployment was used. This reproduction
does not diagnose PocketTanks' menu or resolve its historical process custody.

## Independent reproduction

Run with Node 24, normal emulator-slot admission and finite native supervision:

```sh
node test/test-native-user-poll-flood.cjs
node test/test-native-user-poll-flood.cjs --all-tids
node test/test-native-user-poll-flood.cjs --require-selection
```

The first two commands succeed when the current all-event failure is
reproduced; their JSON explicitly reports `RED-selection-unimplemented`.
The third exits nonzero at the desired unoverflowed-trace requirement, after
running and closing the authored cases. It is an expected RED criterion, not
an implemented selector. No capacity increase or JS post-overflow filtering
is used. `USER_POLL_FLOOD_MODULE` accepts an already compiled fixture module;
`USER_POLL_FLOOD_OUT` retains a newly compiled module. The ordinary commands
need neither retained runs nor game binaries. Optional
`USER_POLL_FLOOD_ARTIFACTS` writes diagnostic artifacts to an explicit directory.

The whole canonical module runs in the actual `lib/guest-worker.js` Node CPU
Worker. The generated PE's signed `load_pe` result is checked before any
authored execution. `init_thread` establishes each actual TID 1–16 and its
register/cache arena. Kernel32 imports resolve the public USER functions.
Two HWNDs are issued by CreateWindowExA, checked by IsWindow and their public
creator TID, and subclassed through SetWindowLongA. Startup messages are
drained publicly. Authored x86 code is placed in the PE's executable section
before its first execution; no third-party program is patched.

An actual x86 loop calls public PeekMessageA 20,000 times with an empty,
nonmatching message range. Each call returns zero and leaves the guarded MSG
untouched. This is a guest loop through resolved USER thunks, not a JS loop
calling private handlers or a synthetic observer event flood. A snapshot of
the output is taken **before** the test posts any selected mouse message.

The guest then posts interleaved wrong-HWND/same-message,
same-HWND/wrong-message, and selected `WM_LBUTTONDOWN` messages. Two
PM_NOREMOVE peeks retain the exact selected MSG. GetMessageA removes it and
DispatchMessageA enters the authored guest WndProc. That procedure records its
four arguments, calls public SendMessageA into the other HWND's authored
procedure, and returns `0x13572468`; the nested procedure returns
`0x24681357`. Independent result storage verifies the actual argument copies,
one execution of each handler, nested DWORD result, public return, stdcall
cleanup and preserved callee-saved registers. The remaining two unrelated
posts retain their FIFO order, and a final empty peek proves removal exactly
once. MSG and stack guards remain intact. GetTickCount returns the published
guest value, and no host input consumption receipt is fabricated for posts.

The final 48-case matrix covers off/flood, enabled/flood and short enabled
positive controls at each actual TID. All 16 enabled floods freeze at exactly
16,384 output rows with overflow 1/state 3 **before the later post**. Their
retained traces remain unchanged through the later successful transaction.
Each trace-off/flood case produces byte-identical authored result storage to
its enabled/flood pair. The short positive controls retain 124 rows and a
GetMessage API-end record without overflow. Those rows still do not provide
returned-MSG copies or guest-handler completion pairing. Diagnostic timing
can change host polling counts; identical broker-call sequences are not
claimed for this workload.

## Exact unresolved producer contract

Native ABI 1 emits only its existing polling events 1–8, with 17 fields per
row. The filter fields describe the caller's requested selection, not the
actual seven returned MSG DWORDs. In particular, posted mouse retrieval does
not acquire a hardware-input token that could substitute for that payload.
Its per-instance API/filter globals are not an immutable nested transaction
identity. DispatchMessage's x86 path transfers directly to the guest WndProc
and arranges its ordinary return to DispatchMessage's original caller; there
is no corresponding native causal dispatch-entry/WndProc-return record.

Consequently, dropping empty-poll rows in JS, selecting by the requested
range alone, or keeping API-end presence would not establish the narrow
transaction requested here. A completed implementation still needs a
versioned, mismatch-rejecting native extension that admits actual selected
returned MSG and dispatch context before either buffer saturates; bounded
immutable nesting/return pairing across real yields and cached/uop paths;
omission and uncaptured-context counters; and explicit failure on context or
output overflow. None of those extension or filter/context mutant controls
is qualified by this task. There is no silent truncated success and no
claim that an absent trace record means an operation never occurred.

The existing default ABI, overflow fail-closed behavior, single-use 64-bit
nonce, exact endpoint owner, fixed 30-second deadline and retirement fencing
remain intact. The SAB remains diagnostic output, not input or a consumption
receipt. The independent guest result assertions prove only this authored
workload's public API/handler behavior.

## Validation and evidence

Evidence is in
`scratch/runs/native-user-selected-message-trace-20261214T5484/`.
The authored and unchanged maintained-observer tests use the exact retained
fixture module SHA-256
`bec383eb945a53ddc4d50be8af8c2f470f7115add4d97a0908332b1e224604df`.
The compilation includes the existing observer test's harness exports and
the physical shared tree, including foreign WIP. Its recorded 160 compiler
inputs, Git head and binary diff qualify that module; it is not presented as
a clean module built from the eventual notes/test commit.
An in-memory reconstruction from that retained Git head, binary diff and all
160 input hashes rebuilds the fixture byte-for-byte. The reconstruction's
first attempt incorrectly compared compiler-decoded strings to raw-byte
hashes; it failed before compilation and is retained as a harness error.
The corrected proof respects the compiler's byte-decoding boundary and
never edits the shared sources.

All 27 unchanged maintained observer cases pass, including the 5160 real
FIFO/private-cache distinction, cached busy return visibility, actual TIDs,
overflow, cancellation, retirement/reinit, late publication fencing and real
30-second expiry. The unchanged 5172 retrieval-order extraction test is RED
at `unexpected seam keyboard_hook_installed`; this task does not repair or
weaken it. Additional focused checks, build/caller results and causal
workload controls are recorded in the run's validation files. Controls with
a failed mutation anchor are retained as harness errors, not causal passes.
Seven valid run-only workload mutations fail behavioral assertions: removing
the flood, changing the selected payload, changing either handler DWORD,
removing the nonremoving peek's message early, incorrect stdcall cleanup,
and reversing the unrelated posts. The Node 24 locked full build and eight
focused Worker batching, retirement, receipt, clock, adapter and loader
classifier checks pass. The caller classifier initially failed on 5476's
actively owned unchecked TLS test; that owner corrected its file, and both
the final classifier and `node tools/check-load-pe-callers.js` pass. No
foreign test or producer was changed here. Nonblocking lock denials started
no workload and are retained separately.

Each authored case owns one 512 MiB Memory and one actual joined Worker in a
separate finite child process. The final matrix records child PID/start token,
stdout/stderr EOF and physical closure. Native supervision has fixed runtime
and cleanup deadlines, a disk floor, nonblocking slot locks, and terminal
receipts; historical sampled process-discovery limits remain explicit.
Direct Worker joining and child process closure are established here;
browser Stop/memory-release ACKs are not applicable. Full runtime custody
outside those recorded scopes is not inferred. Box ID/state/expiry/create/
delete/stop receipt are all null because no remote box was created.
