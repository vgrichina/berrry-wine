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

The original run published this note as `d02f45d74`, leaving the font repair and
dependent regression uncommitted alongside another owner's bitmap change.

Follow-up run: `20261204-refill-1807-gdi-selected-font-finish`.
Successor and ownership checks found no subsequent font implementation commit.
The adopted type-4 arm and fixture are byte-for-byte unchanged from the released
repair. The 192-pixel oracle, literal 8x8 metrics, SaveDC/RestoreDC and successful
deselected deletion assertions are unchanged.

A private-index projection from `941a3678a` contains only the font arm, dependent
fixture and six necessary downstream deletion-site line pins. Bitmap and palette
pins, bitmap source bytes and variant attributions are excluded from that
projection. The bitmap owner confirmed disjoint ownership and agreed to regenerate
its own projection after any font commit. The font production patch applies to
the current shared index without changing it.

Three mandatory build scopes were terminated by the hard 6,000,000,000-byte disk
guard, with sampled minima 5,986,779,136, 5,997,789,184 and 5,993,484,288 bytes.
Their result is UNKNOWN, not a build pass. No follow-up guest assertions ran;
focused, adjacent and font-only isolation scripts are retained but unexecuted.
A separately observed foreign palette fragment error was corrected by its owner.
No unchanged failed guest assertion was retried, and the original run's passes
are historical evidence rather than follow-up validation.

The source, fixture, six pins and this updated note remain uncommitted together.
Exact own patches and relevant binary diffs are retained in the follow-up run;
publication still requires a successful locked build and focused/adjacent checks
with sufficient disk headroom. Foreign WIP and the shared index are preserved.
No game, browser, Windows/Wine reference, benchmark box or worker was launched.
Box ID, state, expiry and stop receipt are null. The historical rejected temporary
file cleanup was not retried.

Follow-up preparation: `20261204-refill-1825-gdi-selected-font-finish`.
The latest released `own-combined.patch` was inspected before ownership was
claimed. HEAD remained `941a3678a`; the active linked API owner confirmed that
its type-3 bitmap guard, dimensions lifecycle and relative six-line pin changes
are disjoint from this type-4 arm and its six downstream fifteen-line shifts.
The new four-path projection was derived from that HEAD, preserving every
bitmap byte, foreign union attribution and shared-index entry. The original
fixture remains byte-identical (SHA-256
`4a231389ea1efb51f1cb013741b2364e2ba67c283448d34fef48d0be95086da4`).

Fixture syntax, no-Python and tracked-test scratch-dependency checks pass.
Fresh build and guest checks require recovered disk headroom; earlier runs'
passes are not validation of this follow-up. The unchanged font fixture has
no shared-heap calls, so the supported in-process SharedHeapAuthority route
does not provide an applicable overhead reduction. No host route or fixture
oracle was changed. The exact repair, original fixture, six pins and this note
remain uncommitted pending the mandatory locked build and focused/adjacent
checks. No source/module/media copies, workers, Wine reference, benchmark box
or historical rejected cleanup action were used.

The 300-second headroom watch closed after 150 samples: free space ranged from
5,831,839,744 to 6,085,955,584 bytes, never reaching the 6,300,000,000-byte
launch buffer. Shared disk-floor breaches occurred during lightweight work.
No new compiler, mandatory build or guest-test process was launched; those
checks remain NOT RUN, not PASS. Ownership and the watcher were released, with
no emulator slots or build locks held. The exact combined patch and resource
record are retained in the 1825 run. Publication remains incomplete.

Follow-up preparation: `20261204-refill-1834-gdi-selected-font-finish`.
Read the released 1825 result and exact `own-combined.patch` first; the board's
`own4path-combined.patch` filename does not exist. No functional successor was
found at HEAD `941a3678a`. Active `api-linked-finish-1830` acknowledged disjoint
ownership of the type-3 bitmap arm, dimensions lifecycle and relative six-line
pins. This run projects only the unchanged type-4 font arm, original fixture,
six fifteen-line downstream pins derived from current HEAD, and this note.
All bitmap bytes, foreign variant attributions and the shared index remain
unchanged. The fixture retains SHA-256 `4a231389ea1efb51f1cb013741b2364e2ba67c283448d34fef48d0be95086da4`;
its literal pixels, metrics, SaveDC/RestoreDC and deletion oracles are untouched.
No shared-heap calls exist in this fixture, so no in-process authority route
substitution applies. Fresh build and runtime status belongs to this run's
result; no predecessor pass is transferred.

The 1834 readiness watch ended after 90 samples over 180 seconds, ranging from
5,786,062,848 to 6,050,189,312 free bytes. It never reached the stable
6,300,000,000-byte launch buffer, and shared usage repeatedly crossed below the
hard 6,000,000,000-byte floor during lightweight work. No compiler, mandatory
build or guest-test process was launched. Fresh focused canonical/compat,
adjacent and isolation checks remain NOT RUN; there is no new runtime/build
PASS and no commit or publication. Syntax, no-Python, scratch-dependency and
exact font-only projection checks pass. All processes and ownership were
released; the precise four-path patch is retained in the 1834 run. No cleanup
rejection was retried, and no benchmark box was created (all box fields null).

Completion validation: `20261204-refill-20261204T230059-gdi-selected-font-finish`.
After the WaveOut author repaired and published the callback-census prerequisite
as `33ff44042`, this run performed its own fresh mandatory locked build: PASS.
The original fixture remains byte-identical (SHA-256
`4a231389ea1efb51f1cb013741b2364e2ba67c283448d34fef48d0be95086da4`).
Canonical and compatibility modules both pass all 49 public calls and the
literal 192-pixel oracle. A fresh in-memory HEAD-plus-font-arm projection
also passes that unchanged fixture, independently of neighboring bitmap WIP.
Adjacent selected-pen, selected-brush, public-font (7 checks) and DC-state
tests pass. All supervised scopes exit zero without tracked process leaks;
the hard 6 GB disk guard remains active throughout build and runtime checks.

The publication projection includes only the type-4 deletion arm, its original
fixture, six relative fifteen-line union pins and this note. Foreign type-3
bitmap/dimensions work, variant attributions and index entries are preserved.
Exact patches, compiler facts, module hashes and fresh receipts are retained
in the run; publication status is recorded in its final result. No source,
module or media copies, game/browser routes, workers or benchmark boxes were
created. Box ID, state, expiry and stop receipt are null.
