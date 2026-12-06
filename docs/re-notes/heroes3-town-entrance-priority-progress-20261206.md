# Whistledale entrance tile from unchanged S7469

Evidence: `scratch/runs/heroes3-town-entrance-priority-progress-20261206T053543/`.
Read-only compatibility/input investigation inside the Windows emulator; no
workers or guest writes. No fixture, original, transport, slot or box started.
No town arrival, army transfer, object visit or new checkpoint is claimed.

**Whistledale's interaction tile is zero-based (18,17,0)**. Its placed Castle
artwork anchor in `Maps/H3demo.h3m` is (20,17,0). Template 240,
`AVCcasx0.def`, object type98/subtype0, has visit mask
`00 00 00 00 00 20`: one visit square two columns west of the anchor on the
bottom row. The map contains 289 templates ending at decompressed byte35104,
then 755 objects. The unique Castle placement header is at byte42465.

This offset is corroborated by all three saved town records, not inferred
only from artwork: Coldsoul's anchor (34,33,0) corresponds to saved (32,33,0),
Whistledale's (20,17,0) to saved (18,17,0), and Lost Hold's (6,14,1) to saved
(4,14,1). The three records have stride352. Whistledale's record begins at
WASM byte27737540, has id1/owner0/faction0 and position bytes18,17,0 at +5.
The inline name at +185 identifies Whistledale directly. These are offsets
in this exact saved memory, not portable allocator bases or future probe
addresses. `entrance.cjs` asserts all three map-to-save correspondences.

Caitlin's name occurs in a state record at WASM byte6279081; shorts at
name-31/-29/-27 are19/18/0. Treat this as a coordinate candidate, not an
independently traced hero-layout contract. It agrees with the prior personally
reviewed S7595 image showing her southeast of the gate. In that unchanged
historical viewport, approximately (273,240) is the entrance hover candidate;
the prior (305,248) is about one column east. Screen coordinates need fresh
hover/status/path-cursor confirmation after exiting town and selecting Caitlin.
The old castle-artwork selection does not prove a movement order. Confirm
visiting-hero arrival separately before transferring the14 recruited Pikemen;
do not recruit again. Keep the four-approach limit before an unguarded-object
fallback, and save through exact-path DONE immediately after useful progress.

Runtime admission failed locally before slots: free /home bytes1517563904,
only17563904 above the owner's1500000000 floor, versus the existing32535627-byte
checkpoint plus an8000000-byte evidence allowance. No cleanup was attempted;
the previously rejected npm-cache cleanup remains untouched. Admission was a
single immediate resource check, within the300-second ceiling. No runtime
dependency or command-shape qualification is claimed for this offline task.

Offline decoding reverified all23 chunks, full512MiB memory,44 instances,
4410 saved globals per instance,19 host parts and the exact fingerprint.
Memory SHA is `bfad8d1554be5fbd6eba35b0c8dbe1c236065a1d04c50db292d581187ebdeb67`.
Snapshot SHA remains
`2bab5f4a478f2eb322b6bef7d5cd5acee84c6b2ec3c81a70b9485acb61965bec`;
historical module SHA remains
`a3fcf80caa8229a279b3db2090a9f7782c87840c82d77c6928a5509b69b3ccba`,
matching facts SHA
`2d65854fc4879daf46993c4522859099fa3e0b78da7718dbe6703c94dd2665b6`.
The historical late-pin provenance gap remains unresolved. Every Node
preparation/inspection invocation uses absolute Node24.18.1 with its own
executable SHA/native-zstd guard. No supervisor/runtime Node process ran.

Recovery: the predecessor's `checkpoint-resume-recipe.json` is copied VERBATIM,
including exact argv, fingerprint and references. S7469 remains the newest
recovery point, inside town after recruitment, gold21160, Caitlin outside.
No second original, stale endpoint, resend, WARP, benchmark, module/media copy,
memory dump file or emulator fix. Box ID/state/expiry/stop receipt are null.
