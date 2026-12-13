# GetObject real-Windows reference packet (5228)

Authored public Windows 98 GDI emulator compatibility reference preparation for
[5220's unresolved questions](gdi-getobject-family-contract-5220-20261213.md).
No emulator implementation change, original game, private binary, Wine or Windows
execution. Native acceptance and CI remain **unverified**. Root reviews the packet
and sends the VM request; this worker sends no Telegram message.

## Recover and run

From this note's source commit with Node 24, run:

```sh
node tools/gen-getobject-reference.js NEW_EMPTY_DIRECTORY
node test/test-getobject-reference.js
node test/test-getobject-reference.js --seam
```

The generator accepts only an empty output directory and writes with exclusive
creation. Its tracked input closure is the generator, `test/helpers/mini-pe.js`,
`tools/kerning-reference-fonts.cjs`, and `test/fixtures/ttc-ebdt/bitmap.ttf`.
The original fixture is CC0 artwork, as its tracked README states. Recovery uses
those committed bytes and JavaScript only; the old fixture README's historical
font-generation command is unnecessary. There are no scratch input dependencies.

The packet has six ASCII 8.3 files: `GO5228.EXE`, `G5228.TTF`, `REQUEST.TXT`,
`PROTOCOL.JSN`, `RECOVER.TXT`, `HASHES.TXT`. The manifest hashes the deterministic
PE, font and every support file (excluding itself). Compare all hashes before
transfer. The font is 1,440 bytes, SHA-256
`5b02dc049efdbcd787b4972a8e9798e8eda1068ec660562c47ac9a4205112610`.
The PE is under 64 KiB, x86 PE32, subsystem 4.0 console, with no CRT, compiler,
installer, privileged operation, TLS, relocation, resource or delay-load dependency.
Potentially unsupported W functions are resolved with `GetProcAddress`.

Copy the EXE and TTF into a fresh short ASCII directory on the VM, such as
`C:\GO5228`. Open a command prompt there and run exactly:

```text
GO5228.EXE
```

Return `G5228H.TXT` (host) and `G5228D.TXT` (child) unchanged. Both use CREATE_NEW;
existing output is refused. Also return the **actual VM edition/build**, display
depth and launch errors/missing output. The complete exact request text is
`REQUEST.TXT`, generated from the exported `REQUEST` literal in the generator.
Do not run `/child` manually. No locale/ACP/display setting change is requested.

## Observations and limits

The exact nonzero LOGFONT request is height -19, width 7, escapement 123,
orientation 321, weight 700, italic/underline/strikeout 1, charset 2, out precision
4, clip precision 16, quality 3, pitch/family 0x22. Both CreateFontIndirectA and W
receive complete raw 60/92-byte requests. Face `Authored5220` is supplied in the
CC0 sfnt. A second face comes from GetTextFaceA after selecting DEFAULT_GUI_FONT
on the actual VM; that selected face is logged before any indirect request and
then verified again against each actual selected request. Face substitution is
explicitly reported. Charset 2 is deliberate; it does not change the ACP.

Each successfully created font is queried through both GetObjectA and W, with
capacities 0,1,28,59,60,61,91,92,93 and additional pen/brush sizes. NULL output
queries use capacities 0 and 300. Stock IDs 10,11,12,13,14,16,17 are selected and
queried at the existing ACP. The OSVERSIONINFOA raw bytes, ACP, BITSPIXEL and
PLANES, creation return/LastError, selected face/TEXTMETRICA, public object type
and opaque handle identity are logged. This separates requested arbitrary-field
retention from mapper normalization/substitution; no equality is asserted as a
native answer. Unsupported W creation/query lanes are explicit and leave later
A/stock/pen/brush work reachable.

ExtCreatePen covers cosmetic width 1 and geometric width 3, each with solid/zero
styles and with PS_USERSTYLE/two entries (3,5). Creation failure is an observation,
never a fabricated EXTLOGPEN. Queries include NULL size, LOGPEN/EXTLOGPEN base,
two-style exact and oversized capacities. Pattern and DIB-pattern brushes use
tiny authored inputs. The former logs its source HBITMAP; the latter logs the
complete 2x2 one-bit DIB and DIB_RGB_COLORS usage. Returned LOGBRUSH hatch values
are raw opaque identities; nothing follows a returned address.

**Deferred:** file-mapped BI_RGB/BI_BITFIELDS DIBSECTION mapping-handle, offset,
compression/mask and bits-identity metadata. This packet creates no mapping or
temporary mapping file and claims no answer for those questions. This deliberate
scope reduction keeps the LOGFONT, pen and stock probes complete and bounded.

## Protocol and cleanup

There are 18 cases including the installed-face prerequisite, at most 578
GetObject calls, and no loop bounded by a native return value. Each call records,
in order: API width, capacity, output identity, return, LastError, **all 332 bytes**
of a freshly A5-filled buffer: 16-byte leading guard, accessible 300-byte payload,
16-byte trailing guard. This retains the entire unused tail at every capacity,
including NULL calls. No raw response is decoded by the packet and no pointer
is dereferenced from a returned structure. The combined finite logs remain
below the protocol's conservative 1 MiB bound. Raw hex preserves byte order;
scalar hex32 represents unsigned bits, including signed request fields.

| Status | Meaning |
| --- | --- |
| 0 | Protocol completed; no native-parity claim |
| 32 | Missing export or ERROR_CALL_NOT_IMPLEMENTED |
| 34 | Selected face differs from request (font fallback) |
| 35 | Failed prerequisite/creation or failed child wait |
| 36 | A cleanup API failed |
| 37 | Child cleanup wait did not signal |
| 90 | Output creation/write failed |
| 124 | Child exceeded its 45-second deadline |

All individual warnings/raw calls remain in the log; final status is a summary,
not a precedence oracle when multiple failures occur. A complete run requires
both terminal records, successful host cleanup and the child exit receipt.
An incomplete log, launch failure, crash, reboot or timeout is not acceptance.

One EXE has host/child roles. The host owns the single temporary AddFontResourceA
registration, supervises the child with a 45,000 ms wait, terminates it on timeout
or wait failure and waits 1,000 ms more, closes its process/thread handles, then
removes only its own font add. The child restores each selected font before
deleting its own GDI objects, deletes its source bitmap after the pattern brush,
and deletes its compatible DC. Failure to select HGDI_ERROR never becomes a
restorable old object. I/O failure uses nonlogging cleanup to avoid recursion.
No Fonts registry edits, permanent installs, WM broadcasts, settings changes or
deletion of input/output files occur. The host must be allowed to finish cleanup;
a host crash/reboot is explicitly unqualified.

## Validation and provenance

The independent structural test checks literal PE imports/layout, sfnt names,
cmap entries, table/whole-font checksums, glyph locations/metrics and exact
LOGFONT bytes. Deterministic two-directory generation verifies every support
file/hash, names and nonempty-directory refusal. Synthetic checks replace **all**
imported and dynamic API calls with authored machine-code seams: normal, missing,
unsupported, fallback, prerequisite, spawn, wait, timeout, cleanup and I/O paths;
exact raw request/response ordering, full canaries/tail, owned cleanup arguments
and ordering, expanded child command path, and initialized actual TIDs 1..16.
They deliberately return invented values such as ACP 999 and NULL size
0x12345678, proving protocol preservation rather than Windows behavior.

Evidence is `scratch/runs/getobject-real-windows-reference-probe-20261213T5228/`:
packet, focused/build/gate logs, native-supervise process receipts, module/source
hashes, source recovery patch, final manifest and `result.json` written last.
The required Node 24 locked build, focused protocol/font tests and LoadPE caller
gate are recorded there. The shared build includes frozen unpublished resource
WIP and possibly concurrent unrelated work; it has **no clean-published-source
identity claim**. Source hashes and exact module hashes identify what the
synthetic protocol checks used. Frozen continuation files were not edited,
retried, reverted, committed, cleaned or released. No remote box was created;
box ID/state/expiry/stop receipt are all null.
