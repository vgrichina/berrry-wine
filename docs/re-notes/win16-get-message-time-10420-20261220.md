# Win16 USER.120 GetMessageTime

Task 10420, 2026-12-20. Win98 emulator guest message API compatibility.
Original WinRisk imports USER.120; actual reachability remains UNKNOWN.
No original game run, startup/gameplay result or game-fix claim.

Microsoft's [Windows 3.1 SDK WINDOWS.H mirror](https://gist.github.com/markusbkk/8028606096290b965e69a552fc1bde72)
declares `LONG WINAPI GetMessageTime(void)`; WINAPI expands to `_far _pascal`.
[Microsoft C 6.0, section 12.8](https://www.pcjs.org/documents/books/mspl13/c/cadvprg/)
defines long results in DX:AX and the far/Pascal return frame.
The [Windows 3.0 SDK GetMessageTime reference](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#getmessagetime)
uses DWORD spelling, has no arguments, and describes elapsed milliseconds
from boot to message creation, with wraparound. LONG and DWORD have the same
32-bit ABI here. No initial/unretrieved timestamp value is asserted.

Fetched in RAM: header SHA256 ecde3a105e3e4af9706b799ab2f31745b8d282ed725941cbb6ece0442c5991c7;
SDK manual df52bfe330c6f3ab90067f223f9174c4fdef8af17d4d63056d907acad5ad3b87;
C manual 0944c79185f5349da1639a46091c8a5e623f0eacfb2283147de0a330f6bc842a.

The existing 32-bit backend returns instance-global last_msg_time. Successful
Get/Peek currently sample the host clock during retrieval, including
PM_NOREMOVE; they do not retain the post's creation time. The binding must
preserve this policy, without substituting current ticks or pretending to fix
creation-time or thread-local Windows parity. Queue partitioning remains per
thread. Native keyboard removal tests already pin retrieval-time sampling.

The independent unit test generates an NE in RAM, loads through public load_pe,
checks ordinal/selector relocations and executes genuine far USER calls.
PostMessage, PeekMessage and GetMessage establish timestamps and payloads;
controlled host get_ticks supplies high-WORD/high-bit values. Repeated queries,
PM_NOREMOVE/REMOVE, empty filtered queries, queue partitions and the existing
global timestamp policy are exercised. DX:AX halves, Pascal zero-argument far
return, nonresult register/selector and stack/MSG guards are checked. Register
preservation beyond the historical ABI is emulator policy, not Windows parity.
No source replacement, extra exports, backend state writes or retained assets.

Initial canonical normal/compat RED: CA16A9F1/key00020078 at USER.120, after
PostMessage/PeekMessage/MSG16 timestamp and payload pass.
Normal module SHA256 9e3e34454ff9cf405d79c2689737980b502113f671125a99b3172c1ec83ffb11;
compat bf5cd15fde2df157604c45c54c708733feec5a73c7d5c107d856cc3b93aedf69.
Test tier discovery: unit. Existing native keyboard removal PASS. Existing
keyboard-thread-toggle-state: 41 PASS/30 FAIL; native keyboard toggle removal
FAIL 32768 vs 32769 after first removal, both before own production edits.
These failures are preserved, not repaired or counted as passing.

Initial free disk 1482498048 < 1500000000 bytes. No capacity polling, cleanup,
full build, game, persistent module, media or run allocation. Required normal
Node24 locked WINE_SKIP_COMBINED_WAT=1 tools/build.sh is UNRUN; no commit,
pull or push without it. Conditional scratch/runs/win16-get-message-time-10420-20261220/result.json
is ABSENT, not fabricated. Base aec78a900e4a098c8d1aff74d17742e124d7c2e9.
No boxes: box ID/state/expiry/stop receipt null. No workers or deployment.

Additional prepared mixed consumer test: ordinary PE public PostMessageA /
PeekMessageA / GetMessageTime imports, maintained createNeLifecycle and
invokeNeEntrySync, authored NE DLL with USER.120 import. Canonical execution
reaches the missing ordinal after public Win32 retrieval; no new dispatch path
or test-only production export. Existing Win16 GetMessage filter fixture
also fails before own source edits: extracted closure lacks
$win16_metafile_stream. Preserved; no out-of-scope fixture modification.

## Implementation and verification

RGN134 FINAL released all seven dependent files at 06:44:02 UTC. Explicit
adoption/ownership preceded this worker's 09e edit. Palette3, Debug115 and
Rgn134 source/tests/notes remain preserved. Rome5/native2/offlineHLP3/
nativeHelp3 WIP remains unadopted. This task adds only USER.120 recognition
and a no-argument call32 begin/end adapter to handle_GetMessageTime. The
32-bit result is split into DX:AX, with zero Pascal argument bytes removed.
No new API index, clock sampling, timestamp reset or alternate dispatch route.

Node24 full-source RAM compilation passes normal and compat: 42 real far
calls each, high-WORD-only 0x00010000, high bit 0x80000000, 0xffffffff,
wrap to zero, opaque posted payloads, PM_NOREMOVE/REMOVE, GetMessage, empty
filtered lookup and repeated queries while current time changes. Scheduler
thread-id selection checks existing queue partitions/global timestamp policy;
it does not claim concurrent-thread or Windows per-thread timestamp parity.
The mixed PE/NE case passes in both modes: public Win32 retrieval updates
the actual NE DLL USER.120 consumer; subsequent public Win32 GetMessageTime
observes the same retained state. Fixture hash
8f6b2d062fcc415f452e13673f2b85644b674e66a9254b1715b88fe80e74e6d7.
Candidate hashes normal bcdded10790c7dd57fc43a6c38699e8c0b1c26bd43e2cb61c4152419f3534a61;
compat f2326150ef803bf05843e8b515d0272dae24c06197698c54a2a22b9b2427db08.
Five RAM-only mutants caught: current-clock substitution, constant zero,
missing high WORD, swapped halves and two-byte Pascal over-pop.

Adopted public NE regressions pass against each exact source candidate:
Palette37, Debug17/seven exact logs, Rgn43/24 queries. Their JSON argv flags
reflect the orchestrator's argv, not module mode; the explicit mode headers
and candidate hashes identify normal versus compat accurately. Backend
region19, rectangle bridge4, palette1133, Win32 OutputDebugString and
DebugBreak/FatalAppExit neighbors pass. Win16 queue-status14 and modal timer
routing/110 extracted cases pass. Manifest/fragments/logicalAND/handlerESP/
parens/silent-stubs/noPython/scratchdeps/unit-tier/NEimage+sources pass;
callback census remains497 with mutation/review-chain controls passing.
A preliminary check-parens invocation without a file failed because combined
WAT is absent; the explicit src/09e check passes. This was an ordinary CLI
error, not an automatic review rejection.

Required locked full build remains UNRUN; canonical binaries remain unchanged
and RED. All nine owned/adopted paths are uncommitted WIP. No commit/pull/push
or result.json is claimed. Next: material safe disk headroom, required normal
Node24 WINE_SKIP_COMBINED_WAT=1 locked full build, canonical focused reruns,
explicit owned-path commit and immediate strict-SSH pull/push.

The public Win32 GetClipBox/GetRgnBox regression passed 116 queries/919
calls against each exact candidate, supplied through an ordinary RAM pipe.
An initial spawnSync socket-fed /dev/stdin attempt failed ENXIO before any
assertions; an ordinary shell pipe worked. The verbose result was truncated
by the tool, so a bounded rerun captures only mode/status/hash/summary to
retain unambiguous per-mode verification. No module file was written.

Telegram sendMessage API accepted message 6863; owner read status UNKNOWN.
Final release covers shared09e plus Palette3/Debug115/Rgn134 tests/notes
and this task's test/note (nine paths total), all uncommitted. No owned
watcher, temporary files, emulator process or box remains. Result directory
and result.json remain absent under the disk-floor limit. Source diffs,
new-file patches and hashes are retained in the session; no binary diff
exists because canonical binaries were never rewritten.
