# Settlers III native DSOUND PE exports, 8640

2026-12-18. **Tested causal emulator correction; startup progresses to the title
and demo-information screens. Gameplay remains UNREADY.** After continuing
from demo information, the original reports `80070716`, `hbm != NULL`,
`D:\Siedler3\DirectX\Ddraw.cpp` line 907. The exact failed bitmap/resource
request is not captured. Both authorized original runs are closed; no further
original run or bypass is part of this task.

Evidence: `scratch/runs/settlers3-dsound-exports-8640-20261218/`; `result.json`
is published last. This is unchanged original-game Windows 98 emulator
compatibility work. Guest instruction and input observation identifies emulator
behavior needed by the genuine demo. No real-system target, game patch, forced
IAT/EAX/export success, skipped exception, registry bypass, frozen 4696 action,
Moto 8552 action, acquisition, Wine reference, subworker or deployment is used.

## Captured cause

The [8608 handoff](settlers3-ready-binding-8608-20261218.md) established the
header-as-function binding but lacked the intervening resolution path. This
baseline arms the existing SAFE instruction observer at the actual DSOUND
GetModuleHandleA return. Its complete 131-instruction ring starts at return
PC `0x7b52c8` and ends at the original `MOV [EDI],EAX` at `0x7b567e`.
Raw ordinal 1, receiver, arguments and registers are retained.

| Original instruction | Baseline | Corrected original |
|---|---|---|
| `0x7b5330 MOV EAX,[EAX+0x78]` | Export RVA 0 | Export RVA `0x1000` |
| `0x7b5356 ADD EAX,ESI` | MZ header treated as export directory | Real export directory |
| `0x7b537d SUB EAX,[ESI+0x10]` | Raw ordinal 1 minus zero | Raw ordinal 1 minus OrdinalBase 1 |
| `0x7b5381 MOV EDI,[ESI+0x1c]` | EAT RVA 0 | EAT RVA `0x1100` |
| `0x7b53ce MOV EAX,[EDI+EAX*4]` | Zero from header+4 | Entry RVA `0x1800` |
| `0x7b53d2 ADD EAX,EDI` | Module header `0x7da3e4` | Executable entry `0x7dbbe4` |
| `0x7b567e MOV [EDI],EAX` | IAT `0x5f8044` becomes header | Same IAT becomes entry |

Both stores have native watch epoch 4 to 5, width 4, invalid/overflow zero.
No intervening GetProcAddress call supplies the answer. The baseline then calls
through the IAT into MZ and traps at `0x7da3e6`. Missing native export metadata
is therefore causal. The corrected original's unchanged PE walker consumes
the new metadata and reaches visible startup. Actual named resolution by the
original is not claimed; public named lookup is tested with authored fixtures.

## Production change and tests

`src/08-pe-loader.wat` builds an 8192-byte native DSOUND PE before publishing
its shared module identity. Its export directory exposes the existing supported
map: DirectSoundCreate ordinal 1, DirectSoundEnumerateA ordinal 2,
DirectSoundCreate8 ordinal 11. Names are sorted, ordinal holes remain zero,
and executable jump entries sit outside the export-directory forwarder span.
They dispatch through ordinary native thunk records using the existing
`src/08b-dll-loader.wat` ordinal mapping. Static named and ordinal imports bind
to the same entries. Thunk capacity is checked before allocation/publication.

`src/09a1-comctl-handlers.wat` resolves native DSOUND names and ordinals through
that PE directory, including absent names and holes. The frozen
GetProcAddress-pinned implementation is untouched. Other native DLL export
surfaces are unchanged.

The new discovered unit test `test/test-dsound-native-exports.js` fails on the
public baseline because DSOUND has no export directory, then passes on the
corrected production module. Five authored PE cases cover dynamic loading,
named/ordinal imports and stripped OriginalFirstThunk. Tests compare public
GetProcAddress, static IATs, PE tables and an actual x86 PE walker; exercise
ordinary executable entries and real DirectSound interfaces; check holes,
missing/case-sensitive names, LastError, nonvolatile registers, stack guards,
stdcall cleanup, repeated identity and a second Wasm thread context.

Seven passing focused invocations cover that regression plus kernel32 import
identity, 1031 public A/W module API cases with 40405 checks, DirectSound
ordinals, DirectX ordinals, native-DLL execution policy and DllMain context.
The baseline failure is an additional expected invocation. Two earlier new-test
attempts had incorrect assumptions about legacy DirectSoundCreate null outputs
and synchronous FreeLibrary completion; their logs are retained. The final test
uses valid interface outputs and leaves host-yield lifecycle coverage to the
existing public module API control. `tools/test-tiers.js --check` passes and
finds the new test in unit. `flock /tmp/wine-build.lock bash tools/build.sh`
passes with canonical Git plus the exact owned correction.

## Original route, identity and limits

Initial strict pull selected `2fc9569b342ca2544b4f864e1ef0a338fdc55206`.
All 162 baseline compiler inputs matched the retained coherent 8592 module:
SHA-256 `eb075a294e7f5595d93cc2801791b355b9571c2b05f94fc90597373bfe533a7c`.
The final locked correction module SHA-256 is
`5d68788249b1f83fce4cc6ccdeccc3ad165f421ae647b83b6d178c54923af8d9`.
Both use map SHA-256
`2fb85bf97f356ecf817b7c3e691f8c33ac647ae43dcdcf5092944e19a9715ddd`.
Compressed compiler facts recover exactly with gunzip; the final changed input
set is precisely the two owned production files. The pinned source reader
excludes foreign WIP. HTTP audits pass for baseline 260 responses/116 paths and
corrected 327 responses/117 paths. The original 81 files (57854015 bytes) and
29703680-byte package remain hash-identical; license/media are unchanged.

The existing finalized browser/module/controller and SAFE observer are reused.
Observer changes only move the trigger from LoadLibrary to the actual DSOUND
GetModuleHandle return and increase the ring from 64 to 1024. The authority
reader and forwarding remain intact. Fresh trigger-hook controls preserve
receiver/arguments/registers/return/raw ordinal; earlier main/Worker controls
are explicitly reused parent evidence. The later 250001-step observer cap
occurs after the complete short binding path and is not a full-game trace.

Both originals use explicit `/opt/google/chrome/chrome`, Chrome151, normal
Auto/clocks/quality and unchanged default installation through FileConverter
to s3Demo. The fixed run receives ordinary mouse input at title and demo info.
The title was visually inspected; the demo-info and subsequent error screenshots
are retained. No game menu, gameplay, gameplay action or normal Quit is proved.
On the error dialog the worker closes the scope with a recorded owned SIGTERM;
no error-dismissal bypass or stale endpoint contact follows.

Admission uses 1950000000 free bytes, 2621440 KiB RAM and the three existing
locks ascending/nonblocking/full release below 2.2 GB; each queue is bounded
at 600 seconds. Baseline starts with 1952768000 bytes/RAM5223236KiB; corrected
starts with 1954664448 bytes/RAM4084928KiB. Runtime minima are 1801236480 and
1762693120 bytes; the 1750000000 guard never triggers and the 1500000000 owner
floor is preserved. No waiver, extension, foreign cleanup or peer abort occurs.
Only this task's recoverable generated concatenation and compressed evidence
are removed/replaced, with hashes and recovery instructions retained.

Both native receipts exit1/no leaks. Baseline Chrome exits0; corrected Chrome
closes with SIGKILL/both EOFs. Both profiles are removed and every tracked runtime
PID is absent. Full guest/render/audio retirement acknowledgement is UNKNOWN;
the corrected game's final live sample still has memory before browser closure.
This is not normal Quit. No external box is created: ID/state/expiry/stop receipt
are null. Performance remains an honest UNREADY preparation: no WASNAP/WARP,
restore proof or CPU measurement, because the new resource error stops the
route before a usable gameplay checkpoint and no extra original is authorized.
