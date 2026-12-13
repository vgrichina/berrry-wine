# OpenProcess child baseline and prerequisite boundaries (5272)

**The requested implementation is not delivered. Production code is unchanged.**
An independent authored parent/child pair proves that OpenProcess cannot open
the live emulated child PID returned by public CreateProcessA. Separate authored
controls expose browser named-event and CREATE_SUSPENDED prerequisites that
prevent the requested complete acceptance pass within the assigned narrow
OpenProcess/process-table scope. No substitute handshake, broader event/thread
implementation, or partial all-access issuer was introduced.

This is Windows 98 emulator process API compatibility. All PIDs and handles
below name guest objects. No original games, real OS process targets, private
guest memory/stack/opcode observations, Wine reference, Windows VM, external
process service, filesystem target or network target was used. A loopback HTTP
server only serves the emulator and authored PE inputs to Chromium.

## Public contracts consulted

Microsoft's [OpenProcess contract](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-openprocess)
specifies an existing process object, the requested access and inheritance flag,
a process handle on success, NULL on failure, and CloseHandle when finished.
Its contemporary access-control discussion is not a Windows 98 ACL/token
specification. Microsoft's archived [KB Q175030](https://ftp.zx.net.nz/pub/archive/ftp.microsoft.com/MISC/KB/en-us/175/030.HTM)
explicitly includes Windows 95/98 and describes using a PID with OpenProcess.
No NT privilege, protected-process or modern-only access-mask behavior is inferred.

The established [process rights](https://learn.microsoft.com/en-us/windows/win32/procthread/process-security-and-access-rights)
used by the proposed controls are PROCESS_QUERY_INFORMATION (0x0400) and
SYNCHRONIZE (0x00100000). Existing E6 metadata can store these masks and an
inheritance Boolean. That observation does **not** qualify access granting,
cross-process inheritance, or arbitrary other masks. No rights-based blocker
or native access-denial policy is invented here.

Microsoft's [CreateEventA contract](https://learn.microsoft.com/en-us/windows/win32/api/synchapi/nf-synchapi-createeventa)
opens an existing named event when the name matches. Its remarks describe
different processes sharing an event through its name.
[CREATE_SUSPENDED](https://learn.microsoft.com/en-us/windows/win32/procthread/process-creation-flags)
requires the primary thread to remain suspended until ResumeThread.

## Independently executed baseline controls

Evidence: `scratch/runs/openprocess-emulated-child-handle-contract-20261213T5272/`.
Every browser scope uses the production launchApp and real main Workers, the
retained pre-edit module, authored MiniPe inputs and public KERNEL32 calls.
Parent plus child takes two nonblocking emulator slots; native-supervise owns
finite execution, disk guard and native cleanup. All runs are separate page/
browser scopes. An expected guest FAIL marker is a baseline verdict, not a
runtime trap or unknown native termination.

* `baseline-child`: CreateProcessA succeeds, then OpenProcess of its returned
  PID with QUERY_INFORMATION | SYNCHRONIZE returns NULL. The child may still
  be asynchronously booting in this control; this alone is not a live-Worker
  qualification.
* `baseline-live`: the initial attempted named-event handshake fails before
  reaching OpenProcess. It is retained as an early prerequisite failure and
  **is not counted as another OpenProcess reproduction**.
* `named-event-prerequisite`: both parent and child reach real Workers. Child
  SetEvent succeeds and emits `child:SetEvent:success`. Later the parent emits
  `parent:before-event-poll`, but a zero-time wait on its same-named manual-reset
  event returns WAIT_TIMEOUT, failing the expected signaled result. This is an
  isolated public named-event prerequisite test. It does not repair or bridge
  the two event objects through a test observer.
* `root-live`: the child emits the same successful public SetEvent marker and
  stays in a Sleep loop. After a finite Sleep the parent independently queries
  its CreateProcess handle: BOOL 1, DWORD 259; its zero-time process wait is
  WAIT_TIMEOUT. It emits `parent:live-query-and-unsignaled-wait`, then
  OpenProcess of the returned PID with 0x00100400 returns NULL. This proves the
  live-child root defect without relying on equality-to-259 completion guessing.
* `suspended-prerequisite`: CreateProcessA is called with CREATE_SUSPENDED (4).
  The child's public successful SetEvent marker appears before the parent's
  `parent:before-ResumeThread` marker. ResumeThread on the public primary-thread
  handle does not return the expected previous suspend count 1. This is a
  separately isolated existing creation/suspension defect, not an OpenProcess
  lifetime result.

The observer-off live-root control is retained separately. The observer only
records Worker replies and public named-event verdict markers; it does not read
guest RAM or change a guest API result. All baseline inputs and verdict/closure
receipts are retained. The final result records observer equivalence and exact
terminal checks rather than assuming success from console output.

## Source boundary and remaining work

`src/09a0-handlers-base.wat:handle_OpenProcess` still compares only
current_process_id, synthesizes an E2 identity using twelve PID bits, and ignores
access/inherit. 5252 explicitly left that issuer unchanged. No production
ownership was taken and no issuer, duplicate, close or query function was edited.

`lib/thread-manager.js` constructs a per-manager `_namedSyncObjects` map and a
sync table in that process's own memory. Browser hosts do not enable the
cross-process named-event authority. The existing enabled authority path uses
the Node-only `lib/named-event-authority.js`; introducing it in the browser is
outside an OpenProcess/process-table patch and outside the task's ban on external
process services. `handle_CreateProcessA` calls `pipe_create_process` without
passing dwCreationFlags; that helper and process_spawn do not transmit the
CREATE_SUSPENDED request. These are source explanations of the independently
observed prerequisites, not fixes or native parity claims.

The existing `_duplicateProcessHandle` records `inherit` on an E6 alias, but
browser process_spawn does not transfer that alias table to a child. Storing a
Boolean alone therefore cannot qualify actual process-handle inheritance. No
independent inheritance behavior or full access-granting contract is claimed.

Consequently this task has no GREEN implementation, exact changed-function
reversion, mutants, completed 0/37/259/high-DWORD OpenProcess matrix, independent
open/duplicate/close qualification, or build/CI/native parity claim. These remain
undelivered requirements. The authored candidate regression sources are retained
as an evidence patch, not installed as a failing normal tracked test. A future
implementation needs an explicit scope decision on these demonstrated browser
prerequisites or on different acceptance requirements before production edits.
5252's BOOL/DWORD, pseudo-handle, NULL-output and closed/reused thread-record
semantics, 5232 primary handles, other workers' functions and all frozen scopes
remain untouched. No original-game causal claim is made.

The retained physical module includes shared-tree work. Compiler facts identify
its 160 source inputs and module hash; observed source hashes and binary diffs
are retained separately. No clean-published-tree module identity is asserted.
This is a documentation-only publication; no full shared build was needed or
claimed. No Boat box was created: box ID/state/expiry/create/delete/stop receipt
are all null. See result.json, artifact hashes and PID closure checks in the run.
