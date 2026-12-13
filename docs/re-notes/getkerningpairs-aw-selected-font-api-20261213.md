# GetKerningPairsA/W contract boundary (KerningPairs5180)

Implementation is awaiting a real Windows reference for character alias
enumeration and ANSI DBCS WORD representation. Neither API was registered or
handled at source commit `06d999b1d90e61100013afb77f05eae1e70ab819`.
Separate authored public-import PE programs reproduce the actual A and W
unimplemented-import traps in the published canonical module
`d054e6028ebe6397dd5f9b566f2f6b13be98dc65ac77a1c4a6bfff1c1da0204e`.
Every new load checks `checkLoadPeEntry(e.load_pe(n))`. Each trapped instance
is terminal: zero subsequent guest calls, host-only resource closure, and a
finite supervised process exit. This is emulator font compatibility work;
no original-game or private-binary investigation was performed.

Evidence and reproducible, original CC0 reference-font inputs are in
`scratch/runs/getkerningpairs-aw-selected-font-api-20261213T5180/`.
There is no implementation, registration, generated-output change, tracked
regression, candidate, reversion or mutation result from this task. Existing
GetGlyphIndices, selected glyph values and caller-output fixes are unchanged.

Microsoft's [A contract](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getkerningpairsa)
and [W contract](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getkerningpairsw)
specify the selected font, a NULL-output sizing query, zero on failure and
the number returned on success. They explicitly describe insufficient pair
capacity as an error. They do not specify output modification on that error,
array ordering, alias selection or invalid-argument validation precedence.
The [KERNINGPAIR contract](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/ns-wingdi-kerningpair)
defines two WORD character codes followed by a signed int amount in logical
units. Thus glyph IDs cannot simply be published as character codes.

The [OpenType kern contract](https://learn.microsoft.com/en-us/typography/opentype/spec/kern)
defines sorted glyph-index pairs with signed design-unit amounts. The
[cmap contract](https://learn.microsoft.com/en-us/typography/opentype/spec/cmap)
maps character codes to glyphs and reserves glyph zero for missing characters;
this direction is not a unique inverse. Microsoft's
[DirectWrite comparison](https://learn.microsoft.com/en-us/windows/win32/api/dwrite_1/nf-dwrite_1-idwritefontface1-getkerningpairadjustments)
explicitly acknowledges ambiguity and glyph collapse in character-based GDI
kerning. It does not specify which aliases GDI enumerates.

Current source has the following reusable seams:

- `tt_kern_subtable_lookup` binary-searches format-0 glyph pairs.
  `tt_kern_pair_fu` walks legacy subtables and returns the first nonzero
  lookup from horizontal, nonminimum format 0. `tt_kern_pair_px` applies
  `tt_scale`. No existing parser policy was changed. The separately bounded
  `tt_gdi_font_language_info` walker checks enclosing table and subtable
  lengths and pair-count fit; enumeration must retain those bounds.
- Selected strike state 2 identifies scalable faces, including embedded
  strikes. `tt_gdi_index_face` resolves selected LOGFONT, style, mapper and
  ppem. `tt_face_wide_glyph` and `tt_face_ansi_glyph` preserve the existing
  Unicode, symbol and Western mappings. They provide no inverse alias policy.
  The existing authored fixture itself maps A and U+4E46 to the same glyph.
- `text_decode_cp_for_dc` chooses the current supported conversion path;
  CP932/950 have conversion tables. Western font input uses CP1252 conversion
  in the font mapper. `ansi_char_encode` packs emitted *string bytes* with
  the first byte low. That helper ABI alone does not establish how
  GetKerningPairsA packs a DBCS character into a WORD or treats unencodable
  characters and best-fit collisions. The general
  [DBCS contract](https://learn.microsoft.com/en-us/windows/win32/intl/double-byte-character-sets)
  establishes A's use of code pages, without defining this structure's packing.
- `computer_name_store` with width 2 or 4 is the existing checked WORD/LONG
  publication seam used by placement. Each scalar is
  checked before publication; an eventual pair writer must retain earlier
  fields/pairs on a later authority failure. No whole-array atomicity or
  undocumented Windows validation precedence is inferred.

The necessary native reference is finite and uses authored fonts only.
`reference-fonts.cjs` reconstructs four small CC0 sfnts from tracked fixture
geometry, checks the original hash, independently writes cmap/kern/name tables,
and rebuilds checksums. `reference-fonts.json` records exact hashes and literal
maps. Their 1000-unit em and glyph-pair data are:

| Left glyph | Right glyph | Design-unit amount |
| --- | --- | --- |
| 2 | 3 | -100 |
| 3 | 2 | +50 |
| 4 | 5 | 0 |
| 5 | 2 | -40 |

`Kerning5180Regular` maps A→2, B→3, C→4, U+201C→5 and U+4E46→2.
`Kerning5180Second` swaps A/B glyphs and maps U+4E46→3.
`Kerning5180Symbol` has only Microsoft symbol mappings F041→2, F042→3,
F043→4 and F093→5. `Kerning5180NoTable` keeps the regular cmap without kern.
No expected public enumeration is manufactured from those glyph pairs.

On a real owner-supplied Windows VM, install and select these exact fonts
and record OS/build, system ACP, selected charset, face, height, map mode
and window/viewport extents. At MM_TEXT and heights -100 and -200, call both
APIs with NULL output and capacities 0 and a nonzero value, then non-NULL
output with capacities 0, 1, total-1, total and total+1 (deduplicate when
counts coincide). Initialize output and surrounding canaries, set a LastError
sentinel before every call, and retain return, LastError and the full raw
8-byte structures in enumeration order, including unchanged tail/canaries.

Repeat the small character-domain matrix with ANSI_CHARSET under ACP1252,
SHIFTJIS_CHARSET/ACP932 and CHINESEBIG5_CHARSET/ACP950; also test SYMBOL_CHARSET
with the symbol face. Report both ACP and selected charset so the controlling
code page is observable. The required answers are alias membership/count/order,
whether zero-valued table pairs remain present, and A's WORD encoding,
unencodable-character handling and conversion collisions. U+201C distinguishes
CP1252 byte 93 from CP932 bytes 81 67 and CP950 bytes A1 A7. Record the
observed WORDs rather than assuming either byte order. Include one mapped-DC
case with unequal horizontal extents to establish logical-unit conversion.
No inaccessible output or validation-precedence probes are needed for this
reference requirement.

A bounded implementation can then scan the supported finite character domain
once to construct an inverse map and enumerate bounded table records, rather
than searching 65536 squared pairs. The reference determines whether that map
needs one character, all aliases, or another documented provider policy per
glyph, and determines the public output order. Allocations must be bounded and
released per call. This is a proposed direction, not implemented behavior.

The first baseline admission attempt found all three emulator slots occupied
and exited 75 without starting an emulator. A later fresh attempt ran A and W
sequentially in independent 512 MiB instances; both reached the named missing
import trap and exited normally after host closure. All scopes use Node 24
and native supervision with disk monitoring. No code change means no candidate
full build or focused semantic/transport matrix is claimed. There is no
Windows parity claim, Wine reference, browser, performance experiment, WARP,
Boat box, deployment or subworker. Box ID/state/expiry/create/delete/stop receipt
and direct-Node Stop(memory) acknowledgment are all null. All frozen actions
and foreign WIP remain untouched.
