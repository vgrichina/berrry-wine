# Font face input mapping baseline: missing Japanese fixture

Evidence run: `font-face-input-mapping-baseline-root-cause-fix-20261213T5100`.
This is Windows 98 emulator guest GDI/font compatibility testing.

The retained 5088 failure is real, but its cause is fixture setup. On current
canonical source, the first four independent font controls successfully measure
`A`. The fifth requests `NoSuchFont-0123456789-abcdefghij`, height -14, width 3,
weight 500, italic 3 and charset 128 (`SHIFTJIS_CHARSET`). Its
`GetTextMetricsA` output has height 0, ascent -3 and average width 0;
`GetTextExtentPoint32A` returns 0. The sample still contains `41 00`, and the
same output allocation worked for the preceding fonts. The indirect LOGFONT
mapping test independently fails on the same missing prerequisite.

The A/W extent wrappers in `src/09a4-handlers-gdi.wat` translate counted inputs
and gather SIZE outputs before calling `gdi_text_extent_ex`. The measurement
core in `src/10f-gdi-dc.wat` declines a zero packed metric. The selected-font
path in `src/10b-gdi-font.wat` calls `gdi_font_wants_japanese` before ordinary
face/strike selection. In `src/10i-japanese-locale.wat`, explicit charset 128
requests Japanese independently of ACP; `gdi_japanese_mapper_face` requires a
Japanese-capable installed face and intentionally refuses the Western
catch-all when none exists. `test/render-helper.js` mounts Western subsets and
bitmap fonts by default, not optional CP932 fonts. Both mapping fixtures had
requested SHIFTJIS without mounting that prerequisite.

Adding only the manifest-selected bundled CP932 mount to an otherwise unchanged
original face-input test passes all 49,978 queries, 832,608 comparisons and 17
pixel controls, with zero control/mapping failures. The committed repair adds
that explicit mount to the two affected tests, checks its pinned SHA-256, and
leaves their charset requests and all existing assertions intact. The harness
default and every production source file remain unchanged. The existing
0700b1340 width-family and a342187ce ABC fixes remain intact.

The face-input test additionally resolves all four public extent names:
`GetTextExtentPoint32A/W` and `GetTextExtentPointA/W`. Initial independent font
controls require equal A/W/alias results, successful returns, unchanged output
guards and the existing stdcall/register/stack checks. Literal asset oracles
require Terminal `A` = 8x12 and the original CC0 fixture's 12ppem EBLC `A` =
9x12. Original localized and long family aliases, pinned source bytes, exact
DIB pixels, mapping phases, real heap/object pressure, cleanup and nested DC
lifetime controls remain enforced. No private font record is written.

For SHIFTJIS, a separate public `CreateFontIndirectA/W` selection explicitly
names `Droid Sans Fallback`. `GetFontData` for that named family must return the
entire pinned CP932 sfnt, and its metrics and extent must match the unknown-name
SHIFTJIS control. This establishes the installed prerequisite through public
selection and independently retained fixture bytes.

One initial *new* source-identity assertion incorrectly assumed that
`GetFontData` on the unknown requested name would use the charset mapper's
face. It returned 40,848 bytes rather than the Japanese font's 1,482,780 bytes.
Inspection shows that `GetFontData` directly calls `tt_face_for_logfont` with
the requested face, whereas measurement uses the Japanese mapper. That added
assertion was corrected to name the installed family explicitly. This does not
alter or relax any original assertion. The unknown-name resource/measurement
identity boundary and the absent-font `GetTextMetricsA` fallback remain outside
this repair; their desired Windows return/error/source semantics would require
an owner-supplied real Windows reference. No semantics are guessed here.

Exact test reversion restores the original file bytes and the original failure;
restoring the repair restores the passing tests. Validation receipts cover the
Node 24 locked full build, both mapping suites, focused GDI/font and CP932
regressions, the checked-load-PE gate, and the unchanged width/ABC regressions.
No new PE harness is introduced; existing PE regressions retain checked loader
results and actual thread IDs 1 through 16.

No original game, browser, performance, Windows, Wine, Boat or deployment was
run or claimed. CI is unverified without a CI receipt. No box was created;
box ID/state/expiry/create/delete/stop receipt are all null. All frozen actions
remain untouched.
