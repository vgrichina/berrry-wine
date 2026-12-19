# Settlers III installed bitmap error, 8712 — 2026-12-19

The actual installed image72 is absent, and the original demo deliberately
handles that condition using ERROR_FILE_NOT_FOUND. The emulator discarded
that file-open error in LoadImageA and exposed the preceding resource error
1814 instead. This is the proved defect; source-manifest absence alone was
insufficient evidence in 8688. This investigation implements the Windows 98
API used by the original guest game; its input, memory observations and
instruction decoding concern emulator compatibility only.

## Exact selection and file dataflow

One bounded baseline used the unchanged original installer, its normal
FileConverter and demo. The actual Worker endpoint8/slot2 owning guest TID
was **2** in this run (parent8688 observed3). At return PC0x568451:

| File suffix | LoadImageA arguments | Result | LastError | Installed/open/read |
| --- | --- | --- | --- | --- |
| 70.f8007e01f.dat | NULL, full path, IMAGE_BITMAP, 0,0,0x2010 | 0x410006 | 1814 | present, open succeeds, 481078 bytes read |
| 71.f8007e01f.dat | same except71 | 0x410007 | 1814 | present, open succeeds, 481078 bytes read |
| 72.f8007e01f.dat | same except72 | NULL | 1814 | absent, open fails with error2; no read/parse |

The full request is
`c:\bluebyte\settlers3demo\gfx\Siedler3_72.f8007e01f.dat`.
VFS resolution is the same lowercase path. The parent directory exists;
GENERIC_READ/OPEN_EXISTING/attributes128 returns `{handle:0,error:2}` at
process1003/context4. The Worker import returns INVALID_HANDLE_VALUE, so
there is no file72 byte length, hash, header, decoder input or bitmap output:
these are null because the file is absent, not unknown observations.

70 SHA256: `4c0ab5b0bf7635e5fa2996b3b685f052caaf07c7c25723cfca36f0ab27537737`.
71 SHA256: `35934df455483eaba407c67ea69580e72505b58618d828956dae85dc4206a5ca`.
Both are real BMPs despite the `.dat` suffix: header begins
`424d36570700000000003604000028000000200300005802000001000800`;
800x600, 8bpp, stride800, pixel offset1078, length481078. Installed hashes
match source bytes. Actual size/read/import captures and returned bitmap
handles demonstrate their successful path, without inferring72 from them.

The ordinary mouse-up reaches block0x4784e0. It increments `[esi-0x6c]`
(the owning object root+0xb0) to2; the next captured call sees EDX2 (old1 follows from the captured
increment and result).
At0x47861a, the caller pushes `[root+0xb0]` and `[root+0xac]` into its
formatting call. The actual formatter at0x5c6270 receives arguments7 and2,
returns to0x478644, and writes `Siedler3_72.f8007e01f.dat`. Thus72 is the
next information-page probe after71. The format string itself was not read;
no guessed string or patched selection is used. A bounded existing CPU trace
observed8107 block entries and retained its last4096, not every instruction.

The actual unpacked caller tries the expected resource lookup first, then
flags0x2010 file fallback. Its file-failure path calls GetLastError at
0x56845d, returns at0x56845f and compares EAX with2. Error2 enters its
ordinary C++ missing-file exception path; another error reaches the
assertion at0x5684b5. Baseline GetLastError returned1814 there. Successful
70/71 retaining1814 was never itself a failure: the error matters only on
the NULL result. The actual PE has no RT_BITMAP, as established in8688.
Baseline console delivery omitted observer sequence36/37 (the72 resource
entry/exit);72 file entry38, import39, exit40 and GetLastError41/42 are
retained. Do not claim a fresh72 resource pair from this gap.

## Genuine producer relationship

The normal installer starts FileConverter process1002 with `Gfx 565to555`.
It completes normally, exit0, without a forced stop. Actual opens/writes and
final close hashes show34 `.7c003e01f.dat` outputs for groups00–17,20–27,
30–37. The converter performs343 observed file-write-result calls; the installer
performs4039 (4382 total). It does not open,
create or write image72. For example, converted group00 is993674 bytes, SHA256
`fe385a67402c3a88589685eb94f4b3ded939b62fa407ee9dd9171351573c7f47`,
with header prefix
`041304000c000000000000005400000020000000400000000000000010000000007c0000e00300001f000000`.
All34 output lengths, hashes and96-byte headers are retained in
`causal-audit.json`. The converter VFS contains77 gfx entries after
completion; the installed game fork contains43 original gfx entries.
File70/71 are unchanged installer-supplied BMPs. Both contexts lack72.
The converter and game start concurrently, so this evidence does not claim
its34 newly produced files propagated into the already launched game fork.

All81 source files and the original29703680-byte installer remain unchanged.
Installer SHA256:
`f7a2c2cc25d81cf712e628597114afebf4e3a988d4f5b8d89cd6cb17bbd4f3f4`.
No acquisition, extracted-asset fallback, guest bitmap fabrication, configuration
change, forced handle, ignored exception, guest patch or clock/yield change
was used. No Wine reference run was used.

## General repair and validation

Only `$load_image_bitmap_file` in `src/09a7-handlers-dispatch.wat` changes:
it uses the existing result-bearing file-open import and propagates the
actual error on INVALID_HANDLE_VALUE. A missing file still returns NULL.
Resource helpers and the frozen5216 fixtures, pinned4696 GetProcAddress and
Moto8552 actions are untouched. Successful loading, parsing and lazy-read
behavior are unchanged. Microsoft's [LoadImageA contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-loadimagea)
defines NULL as failure and GetLastError as its extended-error channel.

The new discoverable unit test `test/test-loadimage-file-open-error.js`
**fails on the public baseline** (1814 instead of2) and **passes16 cases on
the repair**: actual missing-file2/missing-parent3/access-denied5 under
0x10/0x2010, different seeded errors, case-folded `.dat` BMP loading,
DDB/DIB-section pixels, ordinary bitmap deletion and file-handle closure.
The tiny authored BMP is a unit-test control only; the original receives
only its genuine installed assets.
The existing bitmap test passes12 checks, including streamed-read park/fill/
retry, resource fallback, geometry and DIBSECTION output.
`flock /tmp/wine-build.lock ... bash tools/build.sh` passes all gates using
canonical Git plus the owned helper/test; no foreign WIP is compiled.

Pulled main was abaab06ffcfc53b5d9f9aa3cf23cc33de3c74498, containing published
DSOUND5760eceb0 and system-dialog672b2a457. All162 canonical compiler input
hashes match retained8656 integration facts, so baseline reuses that module
and map rather than rebuilding. Baseline module SHA256:
`ae063e77204329fc88d4fd19ec1e4959b6efbf10f0b81878ae044c0cf170dd07`.
The locked repaired build changes only the owned09a7 compiler input; its
module SHA256 is
`94ac5662c18324aebc667f939d745a79f0ee61e6e85d126c6dc601c0bdd0c762`.
A section/body comparison confirms only code body4830 changes,355 to371
bytes; every other function and section (including imports/exports/data)
is identical. Region map SHA256 remains
`2fb85bf97f356ecf817b7c3e691f8c33ac647ae43dcdcf5092944e19a9715ddd`.

## Original repaired run and limits

The reserved second original proves **startup FAIL → PASS**. At the same
file72 return PC0x568451, endpoint8/slot2/TID2 now returns NULL/error2; the
following actual GetLastError returns2. The normal guest missing-file path
reaches the real main menu. Selecting Tutorial loads the actual640x480
settlement, HQ, resources and moving settlers. Normal arrow-button clicks
advance five instruction pages; ArrowRight pans the map and ArrowLeft
returns it, as shown by the selected screenshots. This is actual owned
gameplay input/rendering progress, not an installer or title-only result.
A mouse click on the HQ did not establish a selection or order. The
tutorial remained at its map-navigation instruction; no construction/order
or demo-scenario progress is claimed. Desktop icons remain visible over
the upper-left game area, so this is not a claim of perfect rendering.

At00:39:00 the native supervisor receives an incoming SIGTERM, sender
**UNKNOWN**. No guest fatal, renderer/yield failure, deadline or disk guard
trigger precedes it. The game was still active in the last live sample.
Native terminal status143/noLeaks; Chrome SIGKILL/bothEOF; profile removed;
all30 recorded runtime/supervisor/watchdog PIDs are absent. Explicit game
retirement and render/audio ACK are UNKNOWN for this interrupted run.
The independent finite watchdog observes closure. A queued computer-menu
click is refused locally by the existing closed-scope helper before any
endpoint contact. There is no retry or third original. Normal Quit is
unproved. No signal-custody investigation is added.

Second-run admission:1989586944 bytes and5469612KiB available RAM; all3
existing locks held. Minimum1788510208 bytes,1.75GB guard untriggered. Both
runs use explicit Chrome, normal Auto/Threads/app-default quality and
unchanged clocks. Runtime source hashes match115 pinned Git files per run;
all327 baseline and393 repaired HTTP records match canonical Git or the
explicit observer/module/map overlays. Both source81 and original archive
hash audits pass after the runs.

Performance remains **UNREADY**: no stable gameplay recipe, WASNAP/WARP
restore, CPU measurement or normal Quit is earned. Perf-suite validation
reports zero runnable recipes and one honest preparation. No benchmark box
is created.

Evidence is ignored `scratch/runs/settlers3-installed-bitmap-8712-20261219/`:
`causal-audit.json`, `module-reuse.json`, `fixed-module.json`,
`baseline1/files.jsonl.gz`, `baseline1/04-installed-after-converter-read.json`,
`baseline1/bitmap-8-38.json.gz`, `baseline1/bitmap-8-40.json.gz`,
`fixed-causal-audit.json`, `closure-audit.json`, `module-binary-diff.json`,
`selected-screenshots.json`, `bitmap-failure-caller.txt`, `selection-disassembly.*.gz`, public FAIL/PASS
logs, `bitmap-controls.log`, `full-build.log.gz`, source-view logs and native
closure receipts. The wrapper is retained as a patch against pinned Git;
no source-tree snapshot or media copy is retained. The unique repaired
module/facts/map and original package paths supply recovery inputs.

Baseline native exit0/noLeaks; Chrome exit0/bothEOF; profile removed; all
four host memories released after an explicit owned forced stop of the
asserting game. Full render/audio ACK is unknown. Its independent finite
watchdog observes closure. Startup disk2017243136 bytes/RAM5481072KiB;
minimum disk1868709888, runtime guard1.75GB untriggered. All3 existing
emulator locks were held. No external box was created: id/state/expiry/
stop receipt are null.
