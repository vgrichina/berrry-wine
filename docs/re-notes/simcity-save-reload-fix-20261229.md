# SimCity Windows 3.0 save/reload directory fix, 2026-12-29

An authored Win16 executable reproduces and fixes a concrete USER.100
`DlgDirList` defect. Original SCWv1.0 confirmation failed its fresh remote desktop prerequisite
before Chrome or guest start; Save ACK alone remains insufficient proof of a durable city.
This work concerns Windows 98 emulator compatibility, including read-only
inspection of original file API calls, not the separate SimCity 3000 candidate.

## Evidence and falsifiable explanation

The predecessor's new RIVER city, two road tiles, funds 20000→19980, advancing
Jan1900→Mar1902 simulation, Save ACK, typed/list-selected reload failures,
ordinary Exit and normal whole closure are retained in
`P1-simcity-first-state-after-picker-20261229`. Its root-only VFS query omitted
subdirectories. It cannot establish that saving failed or that the file vanished.
An earlier CLI run actually wrote and reopened 27248 bytes at `c:\river.cty`.
The failure screenshot lists both RIVER.CTY and SIMWHERE.CTY with an empty
“City in” path; the latter is mounted in `C:\CITY`, suggesting a directory-state
mismatch rather than an absent saved file. This remains an original-specific
hypothesis until complete VFS and actual I/O paths are observed together.

Read-only NE relocation/disassembly inspection identifies SCW segment20:0799
Save `OpenFile(...,0x1040)` and segment32:07a1/07d9 Load existence/open styles
`0x4040`/`0x2840`. Segment32:012a calls USER.100 with list0x72, static0x71 and
attributes0x4010. No original binary, input, guest memory, save data or clock was
patched. The inspection script and text outputs are recoverable in the run.
No Wine reference was used.

The native USER.100 adapter previously populated the list from a full path but
left the current directory, caller path buffer and static path label unchanged.
The Windows 3.0 SDK requires the function to change the current directory,
update that label and remove the directory prefix from the caller buffer.
[Microsoft Windows 3.0 SDK reference, DlgDirList](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#dlgdirlist).
Consequently a listed `C:\CITY\RIVER.CTY` could fail a subsequent bare-name
`OpenFile("RIVER.CTY")` from `C:\`.

## Change and authored verification

USER.100 now shares the existing bounded native USER.195 path preparation,
current-directory and static-label implementation. Its own native enumeration
continues to supply its established file/drive policy. The Thunder adapter is
unchanged. No API stub, budget, gate, callback table or region was added.

`test/test-win16-save-list-reopen.js` authors a small NE executable with actual
public Win16 KERNEL/USER imports. It creates `C:\CITY\RIVER.CTY`, writes and
closes sixteen known bytes, lists the directory, and performs both typed and
USER.99 list-selected existence/open/read/close sequences using the original's
OpenFile styles. It checks exact bytes, path/label mutation, shared DOS AH3B
current-directory semantics, relative paths, invalid-path atomicity, successful
empty listings, zero control IDs and closed handles. Host instrumentation records
real VFS calls without replacing their behavior. The test reads no run artifacts.
The existing directory-dialog ABI, drive-row, selector, stack, bounds and failure
checks remain active; its USER.100 path-output oracle now follows the SDK contract.

Before the fix, the exact saved bytes exist in `C:\CITY` and the list contains
RIVER.CTY, but cwd remains `c:\`, label remains `seed`, path is unmodified and
both existence/open fail with file-not-found. After the fix, both reopen forms
read the exact sixteen bytes from `c:\city`; cwd, wildcard and label agree.
Eight focused checks pass across the tail and compatibility modules: new
save/list/reopen, directory dialog ABI, DOS LFN chdir and interleaved file copy.
The normal Node24.18.1 flocked full build passed with all gates intact.

Evidence: `scratch/runs/P1-owner1072-simcity-save-reload-fix-20261229/`, notably
`authored-before.json`, `authored-after-final.json`, `focused-results.json` and
`full-build-final.log`. Tail module SHA-256:
`8431564c7ac161f8c9beffaa35cbccfa34752fb457759c084f0685cf4462e0a3`.

## Original and lifecycle limits

ROOT supplied a fresh stage-only grant and then the distinct runtime handoff
for **bx_ef963ecm**, fresh boot269a1915-1982-44b5-b632-1a6a3122fc35,
namespace `/home/user/simcity-owner1072-runtime`. Exact Node24.18.1,
196 canonical pins,43 authorized nonmusic files, both new modules and mechanical
controller closure were staged once. All276 final pin lengths/hashes and actual
remote driver initialization passed, including expected unsupported-command and
missing direct/transitive dependency refusals. Local driver boot controls caught
and corrected an inherited default-display override before READY. No WAT source
checkout, .git, credentials, music or game download was transferred.

The runtime handoff was used once at07:14:39 UTC. Both actual remote native queue
fixtures passed: normal close/actual finish and intentional refusal/closed scope.
The original desktop wrapper then failed before creating Chrome: `spawn Xvfb
ENOENT`. The wrapper tried to read a start token from that failed spawn's
undefined PID; the outer owner then dereferenced its null browser-join result.
This fresh box lacked the private desktop prerequisite. Local authored controls
had not tested that real host executable prerequisite or the null spawn/join
failure. These are preparation/wrapper failures, not an emulator regression or
proof about SaveCity. The failed scope is permanently closed; no endpoint command,
original attempt, unchanged retry or in-place repair followed.

Original queue/native/whole exit1 is retained honestly. Whole stdout/stderr reached
EOF, gzip completion and fsync; the independent finite watchdog exited0 after
observing the owner absent. These prove failed-scope drainage, **not normal game
closure**. No actual browser module compile, full VFS census, file I/O bridge,
new city, Save ACK/content, reopen, ordinary Exit, BOTH raw retirement census or
original client.finish was earned. The earlier cce0 original's achievements stay
historical; they do not qualify this changed module. Supplemental DC-color
baseline failure remains OPEN; audio/performance remain unproved.

All52 unique remote evidence files (71337 bytes) were copied, independently
SHA-256 read back and fsynced locally. Read-only postflight checks show all eight
scope PIDs absent, all276 frozen pins unchanged, and all seven lease files free
by device/inode comparison against /proc/locks. The actual owner failure handler
used maintained queue AbortSignal cancellation and removed its failed temporary
workspace after a nonleaking native join; normalClosure remains false. No manual
remote cleanup or stale endpoint contact occurred.

Evidence includes `remote/evidence/desktop-spawn-error.json`,
`remote/evidence/desktop-error.json`, `remote/evidence/owner-error.json`,
`remote/fixtures-native/receipt.json`, `remote/whole-closure.json`,
`remote-evidence-copy.json` and `postflight-readonly.json` in the run.
Source fix publication: **74367535f27a952b9e9e2eb615e67739728d12ff**, strict
pull/push successful. The retained build/source closure authenticates all167
compiler inputs, both physical/retained new modules and raw facts955a2823…;
old1e87/6874 modules were not used to qualify changed code.

ROOT owns the box lifecycle. Fixed expiry is **2026-12-29T10:00:54.422Z**;
last observed box state is idle and the stop receipt is null in this author's
scope. ROOT verified the evidence and released the runtime/source freeze at
07:17:48 UTC, retaining lifecycle authority for future distinct scopes. No public deployment, other-box access or worker spawning occurred.
The production directory-state fix is published and locally verified; original
SimCity save/reload and whole P1 acceptance remain **unproved**.
