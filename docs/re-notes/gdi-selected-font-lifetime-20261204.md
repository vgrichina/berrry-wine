# Selected font lifetime, 2026-12-04

Run: `20261204-refill-gdi-selected-font-lifetime`.

This verifies the emulator's Windows GDI behavior for guest programs. Existing
font-object, public-font, font mapping and DC state tests covered selection,
SaveDC/RestoreDC and deselected deletion, but no equivalent public selected-font
deletion refusal was found. Brush `3f8c8657c` and pen `d4803c501` cover other types.

Microsoft documents zero from [DeleteObject](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-deleteobject)
for an object currently selected in a DC, and documents font selection among the
state copied by [SaveDC](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-savedc).
The regression attempts deletion while the font is currently selected, switches
to the original font, then restores the saved selection. It makes no claim about
deletion when an object is selected only in saved state.

`test/test-gdi-selected-font-lifetime.js` uses public x86 imports resolved through
LoadLibraryA/GetProcAddress, an authored single-glyph FNT, a private CreateFontA
handle and a live memory DC. Every call checks stdcall ESP, argument bytes,
stack sentinels and EBX/ESI/EDI/EBP. Output buffers have guards. It checks actual
handle validity with GetObjectType and GetObjectA, a retained 60-byte LOGFONT,
literal 8x8 extent and metric fields, all 192 DIB pixels (32 glyph pixels), and
successful deletion plus invalidation after restoring the original selection.

The baseline returned DeleteObject=1, GetObjectType=0, GetObjectA=0,
GetTextExtentPoint32A=0, zero metric height, TextOutA=0 and incorrect pixels after
RestoreDC. The candidate returns deletion refusal, preserves public OBJ_FONT=6,
metrics, object and pixels, and passes all 49 public calls including cleanup.

The minimum repair is confined to the type-4 font arm of gdi_object_delete_full:
internal font type 4 corresponds to public OBJ_FONT type 6. Scan live DC entries
for GdiDcState.font before releasing either the record or its owned face string.
Brush and pen scanner bytes are unchanged. The concurrent bitmap guard is owned
by another worker and is preserved.
The eleven existing deletion-arm variant attribution line pins in
`tools/union-gate.js` move to their new source lines; their variant proofs and
the number of allowed sites are unchanged. The direct gate passes 207 sites.

The new regression, selected pen, selected brush, DC state and original
public-font focused tests pass (the original public-font test passes 7/7 checks).
Build and remaining original public-font results are recorded in the run metadata.
The initial mandatory locked build failed a concurrent host-audio callback review;
its log is retained without modifying that owner's files.

The shared source path contains another owner's bitmap change. The font repair
and dependent regression remain uncommitted in the shared tree with their exact
patches retained in the run; this note is independently publishable. No game,
browser, Windows/Wine reference, benchmark box or worker was launched. Box ID,
state, expiry and stop receipt are null.
