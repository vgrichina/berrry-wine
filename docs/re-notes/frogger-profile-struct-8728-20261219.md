# Frogger 1997 demo: profile structure persistence, bounded8728 — 2026-12-19

Evidence: `scratch/runs/frogger-profile-struct-8728-20261219/`.
Guest input and bounded owning-CPU memory observation serve Windows 98 emulator
compatibility only. No real-system target, native game execution, access bypass,
renderer/config substitution, new acquisition or Wine reference was involved.

## Exact baseline

Reuse the complete corroborated self-extractor and six-member closure from
[bounded8696](frogger-original-demo-8696-20261218.md). The retained wrapper is
3,808,256 bytes, SHA-256
`e86bd01c9b0a7424b07229835daab1ecae8a59eefeebed05232a8839f7e8cf8b`;
the six members total 5,450,280 bytes. Only the original wrapper is mounted.
Normal WinZip defaults produce all six installed files; hashes are taken from
that actual guest VFS before normal installer exit. The existing Shell entry
then launches installed `C:\FrogDemo\Frogdemo.exe`.

Original baseline admission: 00:30:58 UTC, 1,957,617,664 free bytes,
5,402,132 KiB MemAvailable, all three emulator slots. Defaults remain Auto,
threaded guest, existing clocks/quality/WebGL renderer, explicit
`/opt/google/chrome/chrome`. Video Setup selects Glide/640×480. Its original
demo button reproduces the unimplemented API trap. A copied parent launch
command initially had an unescaped JavaScript path and returned false without
starting a guest; correcting that host command in the same scope launches it.

A bounded synchronous observer wraps existing owning-Worker log/exit/crash
imports and forwards their original calls and throws. At guest TID 1 it reads:

| Field | Actual value |
|---|---|
| API / EIP / return | `WritePrivateProfileStructA` / `004071ee` / `0040720e` |
| Arguments | `00433c10`, `00433c18`, `074ff4fc`, `4`, `0043395c` |
| Section / key | `Video` / `Valid` |
| Filename | JSON spelling `".\\\\frogger.ini"`: dot, **two** backslashes, `frogger.ini` |
| Four binary data bytes | `01 00 00 00` |

The entry and crash hooks both observe that same first call; two records are
not two completed writes. No successful baseline return is claimed. Observer
controls exercise exact strings/data, return capture, forwarding, real throw,
shared-authority refusal, overflow and bounded-size refusal. No guest memory
or return value is patched. The baseline closes immediately on the fatal:
native exit 1/no leaks, Chrome exit 0 with drained pipes/close ACK and removed
profile. Closed endpoints are never contacted.

## API repair and independent contract

`WritePrivateProfileStructA/W` append to the API table and explicit KERNEL32
exports. Both dispatch/hash generators and the KERNEL32 image generator run.
A shared WAT writer encodes each binary byte as uppercase hexadecimal and
appends the low byte of the additive checksum. W changes string arguments and
staged text, while the structure remains binary. Guest-byte authority handles
sparse/shared mappings; size/address arithmetic is bounded before allocation.
NULL data deletes a key; NULL key deletes its section without reading ignored
data/size. NULL filename stages `win.ini` in the matching string encoding.
The synchronous write-through transport has nothing pending on flush and
returns the documented FALSE without creating or changing a file.

The existing INI writer retains path resolution, case handling, disk encoding,
section preservation and filesystem persistence. A struct-only mode carries
its exact staged-text capacity beyond the ordinary setter's 260-character
value bound, and returns the existing file-writer error for LastError/BOOL
conversion. Other setters keep their prior bounds and return conventions.
No GetStruct behavior, INI/registry mapping policy or renderer is changed.

Encoding provenance is the committed **real Windows 98** serial fixture,
`test/fixtures/win98-profile-struct/native.serial.txt`, its capture metadata,
and `tools/v86-reference/probes/profile-struct.c`: the five WRITE records for
input `01 80 FE FF`, sizes 0–4, literally give `00`, `0101`, `018081`,
`0180FE7F`, `0180FEFF7E`. The new writer was not used to derive these expected
values. Microsoft's [WritePrivateProfileStructA documentation](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-writeprivateprofilestructa)
provides checksum, deletion, default file, path and flush semantics;
[GetPrivateProfileStructA](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-getprivateprofilestructa)
describes verification by the reader. No undocumented native behavior is
invented or newly measured.

The new unit-discovered `test-write-private-profile-struct.js` uses public
x86 CALLs, real VFS file writes and independent literal file-byte assertions:
50 native-literal A/W cases across linear/sparse/shared inputs and strings,
plus an authored all-256-byte structure beyond 260 encoded characters. It
checks unchanged GetStruct decoding, complete guarded data/output/code/stack,
stdcall and nonvolatile registers, span cleanup, persisted-store export/import,
file creation/path/case isolation, ANSI/Unicode disk bytes, NULL-file defaults,
key/section deletion, flush, size/address overflow, missing-parent/read-only
errors, and public GetProcAddress exports. Final result: **438 public calls
PASS**. Baseline module reaches the exact unimplemented writer trap.
An initial deletion test expected a CRLF-only file; existing transport instead
produces an empty file. The expectation was corrected without changing that
transport's text formatting.

All eight focused controls pass: storage registry, 812 native GetStruct
comparisons, whole-mapping private setters (4,120 cases / 390,269 checks),
whole-mapping private string readers (1,150 cases / 61,303 checks), quote/section
controls, full async VFS profile controls, and KERNEL32 image generation.
Existing async read tests retain pending/retry/EAX/ESP/output atomicity checks.
The writer uses the existing synchronous transport; async-only write providers
are not a new supported contract. Undocumented NULL/invalid-input and registry
mapping behavior outside the existing transport remains outside this claim.

## Build and runtime outcome

Main was pulled first. The established Git-pinned source view uses published
`abaab06ffcfc53b5d9f9aa3cf23cc33de3c74498` plus only owned files, filters
review enumeration consistently, and keys Node 24 logs by PID and threadId.
Foreign host/source/review WIP and live S3/frozen work remain untouched.
Mandatory full builds run under `/tmp/wine-build.lock`, with module, map and
compiler facts copied inside that lock. The initial gate correctly rejected a
stale KERNEL32 export image; generation fixed it. Subsequent builds pass,
including the final writer/capacity/error behavior. No benchmark or FPS is
inferred from build/test duration.

The tested module is 2,880,822 bytes, SHA-256
`034859b7e4223a2abe345f3c569d8005144778018b1b11bf2ce81b6a65e1b504`.
All 162 compiler input identities match its facts; all 162 baseline and 188
repair HTTP-served inputs match the recorded pinned/owned source, bounded
observer worker, and corresponding locked module/map. The baseline uses the
published storage transport before the owned struct extension; its API-name
metadata already includes the appended writer names. Module bytes remain the
published parent module. Installed six-file hashes match in both originals.

The second and final original is admitted at 00:40:34 UTC with 1,961,103,360
free bytes, 4,956,176 KiB MemAvailable and all three emulator slots, within its
original 600-second queue. Only closed task-owned build/baseline JSON evidence
is losslessly compressed to make room; SHA/length and roundtrip verification
are retained. No foreign cleanup, queue extension or third original occurs.
Genuine default extraction and ordinary post-exit Shell launch repeat.
No Video Setup control is changed before the demo button.

Six actual `WritePrivateProfileStructA` calls return 1, each with ESP advanced
24 bytes. Actual section/key/data are Video/Valid (4 bytes, DWORD 1),
Video/Radio (4, DWORD 2), Video/Debug (4, DWORD 0), Video/MR_RENDERER_CORE
(192 bytes), Frogger/LPMAPS (4, DWORD 0), and Frogger/FULLSCREEN (4, DWORD 1).
The renderer record contains `MRgld16R.dll`, `MRGlideSetupRenderer`, and
640×480 dimensions; the existing renderer's advertised description is retained.
The real child VFS contains a 521-byte `C:\FrogDemo\frogger.ini`, SHA-256
`6935f994c793961396227016891693a2936dbd2190c34f4b18910c81eb194176`.
Independent strict file decoding validates all six checksums and compares each
binary value directly with the bounded owning-CPU call bytes. Valid is the
literal `0100000001`; the 192-byte renderer value ends with checksum `60`.

Video Setup normally ShellExecutes `.\frogger.dat` and exits with code 3.
The child creates **Frogger vDemo** and displays the concrete next blocker:
**“Could not find rendering DLL MRgld16R.dll.”** The same child VFS contains
that genuine installed DLL: 70,144 bytes, SHA-256
`2a7010c323dc3a9a1765f94b95cfe5cedfadce36a8383eb839c062f0b11dfa29`.
Thus this is a later rendering-DLL load/initialization failure, not evidence
that the installer omitted the DLL. The precise failing loader step and API
return were not observed; they remain for a fresh task. No renderer switch,
preseeded INI, forced API result, guest patch or fabricated file is used.

Acknowledging that ordinary error dialog exits the guest with code 0; this is
an error-path exit, **not normal gameplay Quit**. Browser cleanup follows only
after all three guests report stopped/Ready; all host memories are released.
Repair native exit 0/no leaks, Chrome exit 0/drained/close ACK/no signals,
profile removed, every tracked runtime PID absent. Minimum free disk is
1,905,479,680 bytes (baseline 1,906,737,152; see authoritative native receipts);
no guard triggers. Both original scopes are closed and never contacted again.
No level, owned hops, visible gameplay consequence, snapshot/WARP or CPU result
is earned. The perf-suite entry is validated `game-preparation`, **UNREADY**,
and refuses measurement.

## Recovery and limits

Git plus the run's explicit owned patches recovers source; the parent note
recovers media without redistributing it. The unique tested module, region map,
compiler facts, source identities, binary comparison, served-input audit,
selected named screenshots, observer records and terminal receipts are retained.
No source-tree snapshot, frame series, game-media copies or performance number
is needed. No external box was created: box ID/state/expiry/stop receipt are null.
`result.json` is written last after publication, Telegram delivery and ownership
release. The worker stops after this bounded task.
