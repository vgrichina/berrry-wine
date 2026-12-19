# NSIS shared API-name observer / Start Menu, bounded8888 — 2026-12-19

**Task goal UNACHIEVED. Zero originals ran.** The finite authored-preflight
admission expired without acquiring the required emulator-lock set. The
run-local copy fix passes Node controls, but Chromium baseline/fixed decoding
and the production Worker proof remain **UNRUN**. No working browser observer,
first failing guest API, owning guest thread or StartMenu repair is claimed.

Evidence: `scratch/runs/nsis-shared-trace-startmenu-8888-20261219/`.
This task prepared and partially checked the ignored run-local observer fix
before any genuine package admission. Earlier closed scopes remain unchanged:
[8848](nsis-startmenu-api-cause-8848-20261219.md),
[Rival Ball 8824](rival-ball-installed-first-board-8824-20261219.md), and
[DX-Ball 2 8816](dxball2-installed-first-board-8816-20261219.md).

The 8848 failure is an observer defect. Chromium rejects a
SharedArrayBuffer-backed view passed directly to `TextDecoder.decode`.
`observer.js` now copies just the existing bounded public API-name diagnostic
payload with `new Uint8Array(sharedView)` before decoding. The copy has an
ordinary ArrayBuffer; `SharedArrayBuffer.slice` is not used. No production
source was changed to obtain tracing, and the observer reads no proprietary
strings, code, DLL contents or guest-memory dumps.

The retained, **unexecuted** Chromium test `decoder-controls.js` is designed
to check actual shared and ordinary WebAssembly.Memory: baseline rejection
only for shared memory, correct offset and length, zero length, 256-byte truncation, embedded
NUL and mutation isolation. Synthetic nested and interleaved calls check
per-instance/TID/sequence pairing, original receiver and exact argument
forwarding, exactly one call to the original hook, and its returned value.
Added diagnostic metadata is stripped before the original page hooks.
The **unexecuted** `authored.cjs` uses the existing public kernel32 PE fixture
generator to call SetLastError/GetLastError on real TIDs 1 and 2 through the production browser
Worker path, expecting separate values 33 and 44. API handler exits with a
nonzero yield are not asserted to be completed API calls.

The complete retained 8800 acquisition bodies, 41-member manifest, integrity
result, README/licence and historical module/map/facts pins were checked
read-only without invoking its mutating verification helper. The package
pinned for the unadmitted diagnostic is the existing 6,144,240-byte
`Rival Ball Demo Install.exe`, SHA-256
`451bd58080e4afa7e08fb02116cfd8d303777c3271864e6a876706228d01f5cf`.
No download, package copy, extracted launch, silent setup, guest patch,
configuration/registry seed, forced return, version/renderer change or Wine
reference is permitted. API and input handling implement emulated Windows 98
compatibility, not real input capture or security research.

The source base for preparation is `55279f9a5057784897ec870a23c913f9aaeae70c`.
Under the build lock, Node 24.18.1 verified all 163 canonical compiler inputs,
compiler/build fingerprints, retained module, map and facts. Module SHA-256 is
`5d2418d167cefbd06523f3e5efd500bbcb7e7aac11738f244a87ed782f81596b`.
The retained 8824 module is reused; this does not claim a new full build.
The prepared canonical Git source view excludes foreign WIP; no runtime source
was served. `relevant-diff.patch`
records the relevant dirty tree as excluded evidence, not adopted source.

Public upstream NSIS 3.01 v301, commit
`6bfeb7c879212a7c91cc467a26e54de20f7e46f7`, remains a contract lead only.
Its StartMenu DLL is not proved identical to this package's proprietary DLL.
Real Windows VM requests TG6228/6230/6242/6243 remain pending; no undocumented
native behavior may be guessed from this source or substituted with Wine.

## Executed controls and bounded closure

Node **24.18.1** ran `unit-node.cjs`, using the actual observer and the same
control function with only Chromium's expected baseline-rejection assertion
omitted. Both shared and ordinary WebAssembly.Memory passed offset, length,
zero length, NUL, truncation, isolation and fixed-copy decode checks. The
synthetic instance/TID/sequence and exact prior-hook receiver, arguments,
call-count and return checks passed. Node accepted the shared baseline, as
in 8848; this deliberately does **not** substitute for Chromium. The full
Node result is in `node-controls.json`.

The authored-preflight queue was finite **02:16:05.789–02:26:05.789 UTC**,
with actual expiry recorded at **02:26:06.729 UTC** after its final poll.
It preserved the 1.95 GB startup, 2.5 GiB available-RAM, 1.75 GB runtime and
1.5 GB owner floors. Each qualifying poll attempted the existing three
emulator locks ascending/nonblocking because disk was below 2.2 GB; no
partial set was retained between attempts. No eligible lock set admitted the
preflight. Active peers were never interrupted and no foreign cleanup or
resource waiver occurred. The deadline was not extended or reopened.

Native supervision exited **75**, without signal, guard trigger or tracked
leaks. Its sole tracked queue PID and receiver PID are absent after exit.
The 120 queue polls recorded a minimum 3,623,284 KiB available RAM; native
supervision sampled a minimum **2,058,682,368 bytes** free disk.
There was no Chrome process, temporary browser profile, guest memory, API
record, installer input or guest retirement to qualify. The observer remains
**not admitted for a genuine package** until the browser and authored Worker
controls can run in a separately authorized fresh scope. This scope is closed.

The actual StartMenu API/contract blocker remains **UNKNOWN**; no API mismatch
was established and no production implementation, public-x86 baseline-FAIL /
fixed-PASS repair pair or repaired-original run occurred. Installation, Finish,
shortcut, offline board, paddle/ball/brick/score and normal Quit remain
**UNTESTED**. This is not a repeated StartMenu-page observation: no genuine
package was launched.

Performance is **UNREADY**, with one preparation and zero measurements. No
eligible gameplay window, snapshot, WARP or CPU/FPS claim exists. No external
box was created: box ID, state, expiry and stop receipt are all null. All closed
parent evidence, protected recovery maps, patches and RAW donors are unchanged.
The Node scripts and exact prepared browser/observer hashes remain in the
ignored run. This documentation is the only tracked change; no new full build
is claimed for a notes-only publication.
