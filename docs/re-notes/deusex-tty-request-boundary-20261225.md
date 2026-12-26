# Deus Ex terminal request boundary, 2026-12-25

Evidence: `scratch/runs/P1-P2-deusex-tty-request-boundary-20261225/`.
This is Windows98 emulator guest-input/debug compatibility work. No real-user
input is captured and no real system is targeted. The earlier
`P1-deusex-main-exit-original-20261225/prepared-v1` remains permanently closed
and failed; its endpoints were never contacted by this task.

The earlier client attempted a 11,965-byte JSON line containing the qualified
owning-reader expression. It failed `JSON.parse` before queue publication.
Its actual received line was not retained, and whole stdout/stderr cannot
recover its length. Archived wholeTTY output does echo the exact 11,964-byte
payload followed by CRLF and the parse failure. Echo does not establish what
readline received. Exact historical truncation therefore remains unknown.

The owned game-free real-PTY fixture measures the boundary directly. Under
unchanged canonical terminal settings, that exact legacy packet produces a
4,095-byte received prefix (newline excluded), then the same parse failure;
the diagnostic never dispatches. A 31-byte named request arrives as all 30
payload bytes. The final named route exercises the actual client body,
`test/control-session.js` encoder including its reply ID, browser dispatch,
and the unchanged reader. The reader expression SHA256 is
`d0a86516cf927a801239c6268b44e43cc12d7d6f911691ccd0d8774486584535`.
Synthetic unavailable owning state in this fixture is not game evidence.

The correction is confined to the new run-local caller. Its producer refuses
serialized requests above 2,048 UTF-8 bytes before output or TTY writes. The
receiver persists and fsyncs complete raw lines before parsing, and explicitly
fails oversized input. `owning-diagnostic` is a closed registered operation
whose frozen handler supplies the exact qualified reader internally. Only a
bounded downstream transport reply ID is accepted as additional metadata.
There is no truncation, chunking, content substitution or terminal-mode change.

Nonce-before-Boot, ordinary input, TTY cancellation, full raw protocol reply
persistence, complete input/host censuses before assertions and identity/resource
guards remain in force. Eighteen unchanged helpers match their qualified
predecessors exactly, including the reader, census wrapper, native input,
retirement inspectors and raw fleet recorder. Reader18/census3 controls are
reused by source equality; affected encoder/receiver/dispatch, startup12,
ordinary-input25, diagnostic7, constructor16, guardian7 and native-identity9
checks pass. Preparatory assertion, cross-realm, syntax and artifact-name
errors are retained separately and corrected. No maintained code edit or
new browser/emulator/native-window fixture campaign was needed.

After prior worker515298's whole RELEASE and ROOT's distinct sole-worker
handoff, one fresh maintained-picker investigation ran on published
`7952087807b79082a3dec46335d2c6f123d76600`, using qualified module SHA256
`bbcd84bf64beb8938bb338f92c37cae93d3d3dea3dca1046f6166e2ea301fa9e`.
All seven leases preceded source/media/module reads. The real TTY's fresh
nonce and exact client identity were durably accepted before Boot.
Training loaded; balanced W800 movement visibly brought the doorway/emblem
nearer and shifted the pillars. Audio time advanced 224.8 to 242.3 seconds
with nonzero peak/RMS. This is measured output, not a listening claim.

Ordinary Escape/menu Exit/Yes removed the game window. Complete paired input
and host censuses at 00:11:09.483 and 00:12:21.797 UTC both succeeded before
assertions: three 512-MiB input aliases, all 16 host fields/seven aliases,
no pending or held physical input, `running=true`, `runtimeRetired=false`,
and no windows. Shutdown therefore failed despite the window disappearing.

Between those censuses, `terminal-received-066.raw` retained the exact
30-byte named payload. Response065 and the complete unmodified V8 reply
`owning-reader-1.v8` prove dispatch to the same reader. Its 00:11:34.800–.841
owning query observed main scheduler0/Win32ID1 active on slot0/endpoint1,
`threadReturned=0`, yield0, EIP `0x11a23a92`, previous EIPs `0x11a23a60`
and `0x11a23a0f`. The separate core query sampled `0x11a23a0f`; these are
asynchronous queries, not a single simultaneous register snapshot.
Shared DLL row9 bounds contain these addresses; the actual startup log
names its exact base `0x11a00000` as `extension.dll`. Original-file
disassembly maps the extended EIP to `0x10023a92`, within a removal helper
called repeatedly from `0x10023a07`–`0x10023a17`. This locates main's sampled
work but does not prove which emulator behavior prevents its completion.

Secondary scheduler1 had already returned and completed its own cleanup;
its retired slot1/endpoint2 is distinct from live scheduler3's reused
slot1/endpoint4. Live scheduler2/Win32ID3 sampled synthetic thunk
`0x17a067d0`, yield7, previous EIPs `0x11f3d80d`/`0x11f3d800`; its start
and previous addresses lie in shared row13, whose exact startup base names
`galaxy.dll`. Scheduler3/Win32ID4 sampled thunk `0x17a069e8`, yield0,
previous `0x11f4368c`/`0x11f43657`, also within Galaxy bounds. Its host
sleep deadline changed during the asynchronous queries. No third DLL or
unobserved wait target is inferred from either synthetic thunk.

All live owning reads reported wait-handle/pointer and critical-section
wait-address/owner zero; the reader found no wait targets or critical
sections. A stored timeout of `0xffffffff` does not establish an active
wait. Main's pending CRT atexit count was two, secondary counts zero.
Current CRT depth/owner and paired terminal-API entry/return getters do
not exist, so active callback/completed-return evidence remains unavailable.
No main ExitThread, process termination or all-thread teardown is credited.

The failed process scope was closed after its final census, with no later
endpoint request or retry. Exact-owned launch SIGTERM was intentional
cancellation. Actual awaited outer/native/client exits were failure1;
Chrome joined with SIGTERM and the independent watchdog joined with code0.
No finish was submitted because retirement was not earned. All 196 recorded
runtime PIDs are absent; all seven locks were reacquired together and
released. Postclosure checks verified 7,842 source entries, 135 actual reads,
315 HTTP responses, 167 compiler/eight frontend inputs, all 59 frozen
callers, unchanged foreign binary diffs, absent temporary workspace and
complete fsynced gzip streams. Source freeze/heavy ownership is released.

The caller fix and complete evidence remain in the owned run directory;
this report is the only tracked change. No maintained code/full-build
change, runtime retry, emulator defect fix, performance result or deployment
is claimed. Preparatory producer output includes unsent reviewed plans;
actual received raw lines and queued commands are the send/dispatch record.

No test box was created: box ID/state/expiry/stop receipt are null.
