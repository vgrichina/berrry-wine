# KerningReference5184: runnable Windows packet

This prepares a real Windows reference for the unresolved character-domain
contract in [5180](getkerningpairs-aw-selected-font-api-20261213.md).
It does not implement GetKerningPairs, change production font semantics, or
provide expected native answers. This is authored Windows GDI emulator
compatibility work, without game assets, private binaries or Wine.

Generate a new packet using Node 24, from any working directory:

```
node /path/to/wine-assembly/tools/gen-kerning-reference.js NEW_EMPTY_DIRECTORY
```

All dependencies are tracked: the generator, `tools/kerning-reference-fonts.cjs`,
`test/helpers/mini-pe.js`, and the CC0 fixture `test/fixtures/ttc-ebdt/bitmap.ttf`.
There are no scratch inputs. Existing output directories must be empty.
The four TTFs reproduce 5180's exact retained hashes, literal cmap and legacy
kern records, including the zero-valued pair. The regular, second, symbol and
no-table families are unchanged. `FONTS.JSN` records these inputs, not an
expected GDI enumeration.

The packet has one 32-bit x86 console EXE, four short-named TTFs, `HASHES.TXT`,
`PROTOCOL.JSN`, `FONTS.JSN`, `RECOVER.TXT` and `REQUEST.TXT`. All names are ASCII
8.3. No compiler, CRT, additional DLL, script, installation or registry edit is
needed on the VM. The PE uses subsystem version 4.0 and fixed ordinary
KERNEL32/GDI32 imports. GetKerningPairsA/W are resolved dynamically, so a
missing export or a returned ERROR_CALL_NOT_IMPLEMENTED is an explicit failure.
Native compatibility and native acceptance of the authored fonts remain
unverified until the owner runs the packet.

The exact manual owner request is generated as `REQUEST.TXT`: use an existing
real Windows VM, copy the five binaries to a fresh short ASCII directory such
as `C:\KR5184`, open a command prompt there, and run just:

```
KR5184.EXE
```

Return `K5184H.TXT` and `K5184D.TXT` unchanged, the actual VM Windows
edition/build, and any visible error or missing output. Use existing relevant
ACP1252, ACP932 and ACP950 environments where available; do not automatically
change the system locale or ACP. Selected charset alone is not ACP setup.
The owner request is prepared for the root's review and delivery; this worker
does not send it to Telegram.

The host registers only its four authored font files with AddFontResourceA,
starts its child role, waits 45 seconds, and on timeout requests termination
with a further finite one-second wait. It removes its own resource additions
in reverse order and closes process/thread/file handles. This legacy session
registration also works without requiring AddFontResourceEx on Win98. The
host owns the resources so it can remove them after a child timeout.
There is no permanent installation, Fonts registry change, WM_FONTCHANGE or
privileged API. The child restores the previous selected object, deletes its
fonts/DC, and closes its output. Return values and LastError are logged for
cleanup; a cleanup failure changes process status. An OS crash, externally
killed host, hung native OS call or forced VM interruption cannot be certified
as cleaned up: return that failure and partial logs, not a complete reference.
CREATE_NEW refuses to overwrite either log. Run again only in a fresh directory.

The 21 cases cover all three nonsymbol families with ANSI, SHIFTJIS and BIG5
requested charsets, each at heights -100 and -200; the symbol family uses
SYMBOL_CHARSET at both heights. The final regular-face case uses
MM_ANISOTROPIC, window extents 100:100 and viewport extents 200:100. Every
case logs the actual map mode/extents, requested height/charset, actual
TEXTMETRICA height/charset, a charset fallback flag, and the actual face name.
GetTextFaceA must match the requested full family name exactly before either
kerning API is invoked for that case. The case ID maps to the literal matrix
and families in `PROTOCOL.JSN`; the requested face pointer is an opaque process
address, not a character code. The actual system ACP is logged separately.
OSVERSIONINFOA is retained in full: these are GetVersionExA's reported
major/minor/build/platform and CSD bytes, which can reflect compatibility
version reporting on newer Windows. The owner's actual VM build is requested
separately rather than silently treating that API as an unvirtualized version.

For each API and case there are NULL-output sizing calls at capacities 0 and
1. The first total controls the non-NULL capacities 0, 1, total-1 (only when
total is positive), total and total+1, deduplicated by bounded comparisons.
Totals above 64 stop immediately after recording the call. A fixed accessible
buffer has 16 prefix bytes, 65 eight-byte slots, and 16 suffix bytes (552 bytes
total), all reset to A5 before every call. No inaccessible memory or argument
validation-precedence cases are used. LastError starts at 5184ABCD before each
kerning call. The return and LastError are saved before any logging API.
An explicit sizing error stops; a zero return with unchanged/zero LastError
is retained without claiming empty kerning. Missing prerequisites and exact
face mismatch also stop with named errors.

`call.guarded.rawHex` retains all 552 bytes in address order, including both
guards, the complete accessible output and unchanged tail, even on an API
failure. After bounded count checks, `pair.index` and `pair.raw8` retain each
returned eight-byte record in enumeration order. Bytes 0..1 and 2..3 of each
record are the two raw little-endian WORDs; bytes 4..7 are the signed LONG.
No character decoding, byte-order swap, sorting, alias removal or zero-value
filter is applied. Returned counts exceeding capacity also stop. At most
294 calls and 8064 individually logged records fit below the conservative
one-MiB text bound. Native counts never control an unbounded allocation or loop.

Statuses are 0 for completion, 32 unsupported API, 33 count/capacity bound,
34 selected-face mismatch, 35 failed prerequisite, 36 cleanup failure,
37 child cleanup-wait failure, 38 explicit sizing error, 90 output I/O failure,
and 124 host timeout (unless a subsequent cleanup failure overrides it).
Nonzero status/partial logs are evidence of failure, not Windows semantics.

Validation uses `node test/test-kerning-reference.js` for independent literal
PE/import/layout, font/table/checksum, deterministic recovery and protocol
checks. `node test/test-kerning-reference.js --seam` additionally loads the
authored PE through checkLoadPeEntry and replaces every external call with
authored synthetic machine-code seams. It checks full logging, all guard/tail
bytes, indexed raw record ordering, zero amounts, totals 0/1/2/64, deduplication,
the 294-call/8064-record maximum, explicit error exits, normal and timeout host
cleanup, expanded executable paths, stack cleanup, and actual initialized TIDs
1 through 16. These are synthetic protocol checks only. The real emulator
GetKerningPairs implementation is never invoked and there is no reference run
on this box. The first seam harness attempt failed its checked load because it
used guest writes for linear staging; that closed failure is retained, and
the corrected fresh scopes pass. Node 24 locked full build and the LoadPE gate
are required before publication.

Run evidence, the final concrete packet, hashes, exact manual request and
publication recovery information are retained at
`scratch/runs/kerningpairs-real-windows-reference-probe-20261213T5184/`.
Packet binaries remain ignored. No rejected old probe or finalization was
copied or modified. No API implementation, Windows parity, CI, performance,
WARP, Boat box, deployment or Telegram delivery is claimed.
