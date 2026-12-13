# Authored real-Windows MSVCRT reference packet (5432)

This task prepares a reproducible measurement packet for the historical BMP
classification questions left open by
[5420](msvcrt-wide-space-classification-5420-20261213.md). It changes no emulator
classification semantics. No Windows or Wine execution occurred here; there
are no actual historical classification answers in the packet or this note.

Generate with Node 24, from this checkout:

```sh
node tools/gen-msvcrt-wide-reference.js NEW_NONEXISTENT_DIRECTORY
```

The generator refuses every existing destination, including an empty one.
It emits `CW5432.EXE`, `README.TXT`, `RUNONCE.BAT`, `inventory.json`, generator
and MiniPe source, recovery instructions, `packet.json`, and `SHA256SUMS`.
The SHA manifest covers every other packet file. `packet.json` records its
payload identities; the SHA manifest additionally seals that manifest.
Generation is deterministic and requires no compiler. Recovery from supplied
sources uses the paths stated in `RECOVER.TXT`.

Retained exact packet:
`scratch/runs/msvcrt-wide-windows-reference-20261213T5432/packet/`.
Executable SHA-256:
`5a4a1ba835ac697b1bf07a2b20930bd84ba8f20a367fb4556d88956015e3c699`.
See the retained SHA manifest for all file identities.

The program measures its **own** runtime scalar calls for Windows 98 emulator
compatibility engineering. The inventory has 177 distinct WCHAR code units:
ASCII 0..127 plus 49 selected BMP spaces, neighbors, Latin-1/high-byte
decoys, surrogate code units, and FFFF/WEOF. Surrogates are code units, not
Unicode scalar values. No out-of-domain signed-int calls are made. Each of
two process-local locale phases makes at most 3,009 calls: `iswspace` and
eight masks for each of `iswctype` and `_iswctype`. The full bound is 6,018
classification calls. No expected BMP return is compiled into the image.

The masks are ZERO 0, SPACE 8, ALPHA 103, DIGIT 4, ALPHA|DIGIT|SPACE 10F,
BLANK 40, CONTROL 20, and SPACE|CONTROL 28 (hex). Every result line identifies
phase, API, input code unit, mask, and raw EAX in ASCII hex. The implicit
`iswspace` mask is explicitly recorded as 8. Missing optional exports emit
`MISSING`, and produce no result rows. Missing or unsupported locales skip
their rows; no fallback is mislabeled as that locale.

Only baseline Win32 KERNEL32 APIs are imported. MSVCRT and the optional
VERSION helpers resolve dynamically. The image requires no supplied CRT,
Node, compiler, PowerShell, installation, network, registry or service change.
It records raw GetVersionExA fields, code pages, thread/user LCIDs, actual
loaded MSVCRT path, file size, and fixed version metadata when available.
It opens only that module path for size metadata and never reads or returns
DLL contents. There is no directory scan or OS DLL hash.

The program queries LC_CTYPE=2, copies the original locale before another
CRT call can overwrite the returned storage, selects C and empty-string user
locale, and restores and compares the original string before success. The
copy bound is 255 bytes plus NUL. I/O failure also attempts restoration;
restore failure exits 91. This changes only the new process's CRT locale,
never OS regional settings, ACP or configuration.

Owner request text is retained as `owner-request.txt` in the run folder:

> On a real Windows VM, copy this packet into a NEW C:\CW5432 without any
> extra DLLs. Run RUNONCE.BAT ONCE, with an outer bound of at most 45 seconds.
> Return RUN5432\CW5432.TXT (partial output too), the supplied SHA256SUMS and
> packet.json, actual OS/build from the VM UI, and the displayed VER/exit status.
> Other Windows versions provide version-specific evidence, not Win98 proof.

The executable creates `RUN5432` and its TXT exclusively. Existing run
directory exits 80; I/O/open/close failure exits 90; locale restore failure
exits 91. Require exit 0 **and** the final COMPLETE marker. A close failure
can leave a COMPLETE marker with nonzero exit, so the marker alone is
insufficient. There are no sleeps, child processes, termination or debugging
operations; all program loops have fixed bounds.

Primary sources establish signatures/masks and process locale handling,
not an exact historical Win98 table:
[Microsoft is/isw](https://learn.microsoft.com/en-us/cpp/c-runtime-library/is-isw-routines?view=msvc-170),
[iswctype](https://learn.microsoft.com/en-us/cpp/c-runtime-library/reference/isctype-iswctype-isctype-l-iswctype-l?view=msvc-170),
[setlocale](https://learn.microsoft.com/en-us/cpp/c-runtime-library/reference/setlocale-wsetlocale?view=msvc-170),
[published mask header](https://github.com/microsoft/win32metadata/blob/main/generation/WinSDK/RecompiledIdlHeaders/ucrt/corecrt_wctype.h),
and [locale category header](https://github.com/microsoft/win32metadata/blob/main/generation/WinSDK/RecompiledIdlHeaders/ucrt/locale.h).
Modern documentation cannot qualify these historical BMP answers. Modern OS
version compatibility reporting also requires the owner's actual-build record.

`test/test-msvcrt-wide-reference.js` checks deterministic PE/packet bytes,
inventory/counts, exclusive directory refusal, manifests, independent PE/import
parsing, Win32 4.0 console ABI, checked LoadPE entry, and actual x86 cdecl
argument order/cleanup and bounded ASCII output. The emulator test replaces
only test-local IAT pointers with authored synthetic functions, including an
asymmetric scalar/mask return calculation and a reused locale return buffer.
It tests missing symbols/CRT/locale, overlong original locale, failed selection,
restore failure, short/late writes, close failure, and synthetic module-size
and version metadata. Those checks validate the packet mechanics only; they
do not test historical classification, production GetProcAddress, frozen 4696
fixtures, OS DLL loading, or real Windows file I/O. Existing 5420 ASCII checks
are not repeated. The Node 24 locked full build and LoadPE caller gate pass.

Evidence and final publication/qualification pins, process receipts, recovery
recipe and artifact seal live in the run folder. Shared frozen/foreign WIP is
preserved and is not published by this task; no clean-tree build identity is
claimed. No original/game, workers, subagents, Telegram, remote VM/Boat box,
or deployment is used. Remote box ID/state/expiry/stop receipt are all null.
