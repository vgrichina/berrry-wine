# FIFA 98 menu consumer audit, 2026-12-13

Run `fifa98-menu-consumer-20261213T4712` is **unresolved**, with zero
original launches, no API RED and no production fix. Main Menu → Match
Select → Friendly → team/controller selection remains unproved. The new
lead corrected observation, but did not establish a concrete consumer cause
or satisfy the original-run qualification conditions.

The published-source audit used `6cb53e7c2b05c94188bb7c56255608e5f5d2c12f`,
module `fdd3addf6f20769a8be91f753d26ab935c2113dd3ca99e9311e5edf2cd17a49b`
and its 160 matching compiler inputs. All 231 original file hashes and the
retained browser manifest match. No original binary was disassembled or
executed. Original configuration, registered defaults and input mapping were
untouched; this audit does not claim that the original's 190 served paths
were served again.

Two additional observer requirements follow from the production code:

- Actual names include `IDirectInputDevice_GetDeviceState`,
  `IDirectInputDevice_GetDeviceData`, `IDirectInputDevice_Acquire`,
  `IDirectInputDevice_Unacquire` and `IDirectInputDevice2_Poll`. COM dispatch
  emits `log_i32(0xc0de0000 | api_id)` before a placeholder name. A Worker
  observer must resolve that ID through the matching API table. Correcting
  the old `IDirectInputDeviceA::...` strings alone is insufficient.
- Ordinary x86 `DispatchMessageA` places its original caller's return
  address directly on the WNDPROC stack. Handler exit precedes the callback
  RET and is not its LRESULT. The existing callback feed's RET record
  requires multimedia callback depth and the multimedia return thunk; it
  cannot witness this ordinary WNDPROC return.

An independently authored checked PE exercised public shell launch and
trusted browser mouse input on real Worker TIDs 1–16. A run-only synchronous
Worker observer traced the actual DispatchMessage return address, comparing
ESP and EAX with the guest's independently stored continuation result.
All sixteen actors retained the expected down return before UP and the
expected up return afterward; clicks lasted 85–101 ms. Actual
GetAsyncKeyState(VK_LBUTTON) results had the high bit set on down and cleared
on up. These are authored controls on retained published source `6786b73eb`
and module `38c887eeb7`, not original FIFA behavior or current-module runtime
qualification.

Six authored controller scopes ended with failure status. Preparation errors
included premature Worker identity checks, disconnected manual bootstrap,
an authored asset URL mismatch and shared-buffer TextDecoder handling.
The final scope completed all sixteen guest checks but asserted sixteen
trusted pairs while also recording the Launch button's seventeenth pair.
Its raw failure is preserved; `reviewed-controls.json` and the run-dependent
review script check the retained guest records without rerunning anything.
DirectInput COM state/buffer-result capture, owner rejoin and current-module
execution remain unqualified. No absence of original DI polling, atomic
cross-instance state, original callback LRESULT or menu acceptance is inferred.

All six native scopes finished without leaked processes; 184 recorded native
and receiver PIDs were absent. Browsers exited zero with both pipes EOF,
controllers reached EOF, servers closed and owned temporary profiles were
removed. Stop memory-release ACK is true in scopes 2–6; scope 1's ACK is
unknown because its helper called a nonexistent `whenStopped` method. No
primary SIGTERM occurred. All 86 available artifacts in the retained 4000
seal still match; its listed `watch-stop` marker is absent, with historical
absence timing unknown. Earlier evidence and frozen pointer/4696 work were
not modified. No Boat box was created; ID/state/expiry/stop receipt are null.

Further original execution requires completing the missing observer controls
and identifying a concrete consumer hypothesis. Queue delivery alone remains
insufficient evidence of acceptance. No full match or follow-on gameplay was
attempted.
