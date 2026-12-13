# GlyphRotationReference5236: runnable Windows reference preparation

This packet addresses only the unresolved 90-degree GetGlyphOutlineA/W bitmap
question in [GlyphOutline5224](glyphoutline-family-contract-5224-20261213.md).
It uses authored public GDI calls for Windows 98 emulator compatibility. No
Windows execution, Wine, original game or private binary analysis, production
semantic change, rasterizer change, or delivered owner request is part of this
preparation. Root reviews the concrete packet before requesting an owner VM run.

Generate with Node 24, from the recorded published commit:

```
node tools/gen-glyphrotation-reference.js NEW_NONEXISTENT_DIRECTORY
```

The directory must not already exist. Dependencies are the tracked generator,
`test/helpers/mini-pe.js`, and `test/fixtures/ttc-ebdt/bitmap.ttf`; no external C
compiler is needed here or on the VM. The PE is x86 PE32, subsystem 3/version 4,
fixed base, timestamp zero, with only KERNEL32/GDI32 Win98 imports, no CRT,
installer, TLS, resource, relocation, delay import or managed-code dependency.
GetGlyphOutlineA/W are resolved dynamically so unsupported W is logged explicitly.

The original authored CC0 font is copied unchanged as `B5236.TTF`, SHA-256
`d3592211c34594d3bb37e72c987dd05cd01f2c47210f508639ad43d4f1ebc81d`.
The packet also contains `GR5236.EXE`, `REQUEST.TXT`, `PROTOCOL.JSN`,
`RECOVER.TXT`, and `HASHES.TXT`. The latter hashes every other packet file;
its own hash belongs in the run seal, avoiding a recursive hash definition.
Regenerating in two fresh directories must produce byte-identical contents.
The review packet is `packet-sealed/` in the evidence directory below:
GR5236.EXE is 28,672 bytes, SHA-256
`d8e89e66bb3870d5e3242a53b233d4310da69c8e07a4b84d7f82fb15b88dd2b7`;
HASHES.TXT SHA-256 is
`e8f2e0d77d5fa3b561c50544ce57a5c2c27af35457f511c408fccc2feee6fe7b`.

The host creates `G5236H.TXT` using CREATE_NEW and temporarily registers just
its own supplied font with AddFontResourceA. Its child creates `G5236D.TXT`
using CREATE_NEW, records OSVERSIONINFOA/GetACP and BITSPIXEL/PLANES, creates a
compatible DC, requests Fixture Bitmap at height -20, and logs registration,
CreateFontA, SelectObject, exact actual GetTextFaceA bytes and TEXTMETRICA.
A failed prerequisite or exact face mismatch stops the probe with an explicit
status. The owner must report the actual VM edition/build separately from the
API-reported version. No font registry write, permanent installation, WM
broadcast, locale/settings change, elevation or admin requirement is introduced.

There are twelve ordered cases: A then W, identity then rotation, formats
GGO_METRICS=0, GGO_BITMAP=1, GGO_NATIVE=2, all on character 65. The raw MAT2
bytes are independently pinned: identity integers {1,0,0,1}; rotation integers
{0,1,-1,0}; every FIXED fraction zero. Each case first sizes with NULL output,
then calls with exactly that returned capacity and a valid guarded pointer,
even for zero capacity. Every call initializes all 20 GLYPHMETRICS bytes to
A7 and the full 4128-byte backing to A9; logs return, immediately captured
LastError (initial sentinel 76543210), all 20 metrics bytes, the entire backing
including 16-byte prefix, 4096-byte payload budget, unused tail and 16-byte
suffix, and post-call MAT2. No native-derived count controls a logging loop or
allocation. Counts above 4096, above the supplied payload capacity, GDI_ERROR,
and ERROR_CALL_NOT_IMPLEMENTED stop with explicit statuses after the raw dump.
Metrics, advance, rounding, stride and contours remain raw observations. There
are no invalid-pointer or argument-precedence trials.

Statuses are 0 completed, 32 unsupported API, 33 count bound, 34 face fallback,
35 prerequisite failure (including font registration), 36 cleanup API failure,
37 child join failure, 38 GDI_ERROR, 90 output creation/write failure, and 124
child timeout. The host waits 45000ms; on timeout/wait failure it terminates
its child and joins for 1000ms, then removes only its successful font add and
closes its child handles/output. The child restores its selected object,
deletes its font/DC and closes its output. I/O failure uses a nonlogging
cleanup path; custody is dropped before cleanup logging to prevent duplicate
font removal or handle disposal. A host crash/reboot or failed cleanup is a
failed/partial reference, never a native answer or successful cleanup claim.
These are finite API waits, not a hard external watchdog against a hung OS API.

Root's prepared manual owner request, also in REQUEST.TXT: copy GR5236.EXE and
B5236.TTF plus the support/hash files unchanged to a fresh short ASCII directory
such as `C:\GR5236` on the real VM. Open a command prompt there and run exactly:

```
GR5236.EXE
```

Return both `G5236H.TXT` and `G5236D.TXT` unchanged, HASHES.TXT, the owner's
actual VM edition/build, and any visible error/missing output. Use a new directory
for every attempt; do not overwrite logs or interrupt host font cleanup. Stop
on unsupported/fallback/failure and retain partial evidence. No request has been
sent from this task.

Validation uses `node test/test-glyphrotation-reference.js` and the optional
`--seam` mode. Literal structural checks independently parse PE imports/layout,
MAT2 bytes, exact font SHA and deterministic support hashes. Authored x86 API
seams run the emitted machine code through checked `load_pe`, replacing every
external call. They exercise all 24 calls, complete raw bytes and untouched
tails, order, LastError capture before logging clobbers it, zero/GDI_ERROR/
unsupported/oversize/overcapacity returns, font failure/fallback, host normal/
timeout/failed join/CreateProcess failure, failed restoration/removal, and every individual WriteFile failure in both
branches. Actual initialized TIDs 1..16 repeat the full child protocol. Seams
prove this packet's protocol only; they cannot establish Windows parity.

The existing emulator rotated bitmap failure remains explicitly RED. The
literal authored rectangle geometry and the known emulator failure are not
native oracles. No native expected pixel/metric/payload answer is invented and
no rotation expectation is relaxed. Windows answers and CI remain unverified.

Evidence is in
`scratch/runs/glyphrotation-real-windows-reference-probe-20261213T5236/`:
the concrete packet, focused and build logs/finite supervisor receipts, source
and dependency hashes, own-path patch recovery, publication receipts and final
hash seal. The tested shared build includes frozen foreign resource WIP; its
physical source pins are recorded without a clean published-module identity
claim. No bench box is created: box ID/state/expiry/create/delete/stop receipt
are all null. Final closure and publication facts are in result.json, written last.
