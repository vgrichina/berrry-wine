# GetGlyphIndicesA/W selected-font API (GlyphIndices5168)

This implements GDI compatibility using authored public-import PE programs
and tracked CC0 font fixtures. No original game, private binary, Wine,
Windows VM, browser, performance experiment, WARP, Boat box or deployment
is involved. Evidence lives in
`scratch/runs/getglyphindices-aw-selected-font-api-20261213T5168/`.

Current-source inspection found neither registration in `src/api_table.json`
nor either handler. Separate baseline A and W public imports reached the
actual unimplemented-import trap in module `8849b026…`. Each trapped runtime
was terminal: no cleanup exports were called afterward. Host-owned resources
closed and each finite native process exited.

Microsoft's [A contract](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getglyphindicesa)
and [W contract](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getglyphindicesw)
specify counted input, a caller-provided WORD array, the count converted on
success, `GDI_ERROR` on failure and `GGI_MARK_NONEXISTING_GLYPHS` producing
`0xffff`. The [length convention](https://learn.microsoft.com/en-us/windows/win32/gdi/specifying-length-of-text-output-string)
distinguishes A's byte count from W's UTF-16 WORD count. A DBCS character
consumes two input bytes and contributes one glyph WORD; A returns bytes
consumed. The caller still provides the documented c-WORD capacity. The
[OpenType cmap contract](https://learn.microsoft.com/en-us/typography/opentype/spec/cmap)
identifies glyph zero as the missing character. These sources document the
implemented contract, not observed Windows behavior. Microsoft lists Windows
2000 as the minimum client; emulator version identity is unchanged and real
Windows 98 parity is unverified.

Two append-only table entries and two five-argument stdcall handlers call one
new helper. Both generators were run, with their exact generated outputs
owned together. Existing registrations and handlers retain their identities.
The helper resolves the selected strike and scalable face through
`gdi_bitmap_font_selected` and `tt_gdi_index_face`, then uses the existing
wide/ANSI cmap primitives. Scalable embedded strikes therefore keep outline
glyph indexes. Symbol aliases and selected-face substitution remain the
provider's existing decisions. Missing scalable characters use glyph zero
unless the mark flag requests `0xffff`. Installed FNT strikes retain
character addressing, Unicode-to-Western conversion, and the strike's
default character for unsupported input; the mark flag overrides that default.

ANSI input follows `text_decode_cp_for_dc` and `ansi_char_decode`, including
the existing CP932/CP950 counted-pair and truncated-lead policies. The ordinary
Western path uses `tt_face_ansi_glyph`, including CP1252 punctuation and symbol
handling. This does not extend the conversion provider's supported codepages.
W processes code units without shaping or surrogate composition. Negative
counts, unknown flags, invalid DCs, required null pointers and unavailable
providers return `GDI_ERROR`; zero counts write nothing. These validation
choices follow the emulator's conservative GDI policy and preserve LastError,
without asserting undocumented Windows validation precedence.

Each output uses the unchanged `computer_name_store` checked WORD helper.
Earlier successful WORDs remain visible when a later authority check fails;
an invalid split WORD is checked before either byte is written. There is no
whole-array preflight or atomicity promise. W input reads each byte through
guest translation so a valid WORD split across adjacent shared allocations
also works. The placement implementation, its 5156 selected-cmap repair and
5144 checked-output transport are unchanged.

The new tracked regression has only tracked dependencies. It pins the CC0
sfnt and literal cmap bytes, reauthors a second face and symbol-only face,
and adds a punctuation face mapping U+201C to glyph 2 while U+0093 is absent.
That independent expectation distinguishes CP1252 byte 93, CP932 bytes 81 67
and CP950 bytes A1 A7 from byte identity. No expected glyph is obtained from
the production mapper. Cases cover ASCII, Unicode and symbol aliases,
face changes, embedded strikes, stock bitmap defaults, both missing-glyph
modes, embedded NUL, surrogate units, zero/small counts, return/LastError,
stdcall and nonvolatile registers, full stack/input/output canaries, shared
input/data and split/final output WORDs, sparse output, actual TIDs 1–16,
independent 512 MiB memories, rejoins and cross-process authority. Fonts,
DCs, heaps, shared allocations, ordinary allocations and sparse mappings
have independent cleanup. Fault cases run in separate closed processes and
perform only host-side authority inspection after the runtime becomes terminal.

The canonical and compatibility candidates each pass 110 cases / 7,621 checks.
Four A/W tail and split-tail fault cases pass their prefix checks. The Node 24
locked full build passes. Focused controls cover 5156, historical glyph and
shared placement output, 5144 controls/split/fault, selected-font lifetime,
LOGFONT shared output, font mapping, stock bitmap/fonts and LoadPE callers.
Foreign placement tests remain read-only with their existing expectations.
Exact source reversion rebuilds the byte-identical baseline module and
reproduces both import traps. Five mutants are killed independently: missing
mark removal, ANSI byte identity, wrong selected face, shortened WORD store
and returning decoded-character count for ANSI input. Source is restored
before the final locked full build. The final canonical SHA-256 is
`d054e6028ebe6397dd5f9b566f2f6b13be98dc65ac77a1c4a6bfff1c1da0204e`;
the compatibility SHA-256 is
`77ab1a27c220e35783a83160209b15541a3c650a2915668ae272fa061ae3ae62`.

An initial build used a nonexistent input-helper name and failed compilation;
it was corrected before candidate runtime tests. The first focused runner
used an unsupported `--kind=baseline` option for the 5144 harness and failed
before exercising its cases. That process closed; a new scope used the
documented controls/cuts/fault entry points. Both failures are retained in the
evidence. CI and real Windows behavior remain unverified.

No external box was created: box ID, state, expiry, creation/deletion times
and stop receipt are all null. These direct Node instances have no Worker
Stop(memory) endpoint. All frozen actions and foreign WIP remain untouched.
