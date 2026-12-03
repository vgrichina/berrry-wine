# Dungeon Keeper current objective glyph and panel — 2026-12-03

**Positive ordinary glyph tuple and visible objective text.** One fresh
original-demo run on current main reached batch290. I personally inspected
`final.png`: the bottom panel visibly reads “Money sits at the root of all Evil”
and the following Empire/Treasure Room instructions. Lower lines extend below
the visible panel edge; this is not a complete-panel qualification. No emulator
bug or source fix is established.

This is Windows 98 WebAssembly rendering compatibility work. Passive original
guest instruction/memory inspection determines what the emulator must support.
No guest writes, forced calls, patches, save edits or synthetic progress occurred.
Evidence: `scratch/runs/20261203-dungeon-keeper-current-objective-glyph-capture/`.

## Correct ordinary admission, then one run

The [previous attempt](dungeon-keeper-ordinary-glyph-tuple-observation-20261203.md)
remains an authored pre-guest harness failure. Its audit incorrectly expected
the snapshot-export twin. This run's harness instead uses the maintained
**inactive** `session.prepareBytes`: the prelaunch check proves `active:false`
and returns the identical canonical input buffer, without compile/instance
creation. The actual CLI compile argument was then recorded and accepted as
2,624,624 bytes, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
There was one successful compile and one CLI launch; no old endpoint was used.

The original `KEEPER95.EXE` SHA-256 is
`4d3cd6a7866520f360288b08440e0f20379b4b39216a9576c388e42fcdf72c84`.
Loaded/original PE bases are both `0x400000`; loaded callback, ordinary glyph
entry and ordinary/tinted call-edge bytes match original anchors at20/288/290.
The actual CLI-mounted standard inventory includes27 inputs, including the
successfully read `fonts/System.fon`; all168 original-media/installer/manifest
pins and admitted runtime inputs match postflight. No fixture search or repair.

## Positive tuple and small passive reads

Armed at288, the maintained main-instance ordered observer retains this
ordinary `0x783c10` event, sequence87, generation1, with all16 values readable:

```text
cursor=0x593c28 char=0x4d return=0x4cf6eb x=13 y=0
record=0xc224b8 data=0xc23c83 width=12 height=22
F=0xcb80ac P=640 L=200 T=320 CW=400 CH=78 flags=0x100
```

The entry-time formatted cursor contains the exact original244 objective bytes
plus NUL, beginning “Money sits at the root of all Evil”; the objective and
display buffers match too. Selected font is `0xc223a4`, and the six-byte record
is exactly font+276 (record46 for `M`), with fixed-up source pointer and12×22
dimensions. All208 live source bytes equal original `FONT2-1.DAT[4511:4719]`.
This checks the live record/source against the
[existing static discriminator](dungeon-keeper-glyph-destination-static-20261203.md),
without repeating its decoder or expanding into other branches.

Flags have flip/mode/tint mask`0x4f` clear, and the glyph rectangle lies wholly
inside the measured local clip. The inherited six blank leading rows therefore
put the candidate first opaque span at `0xceb081`, using
`F+(T+y+6)*P+L+x`. Its ten passive **entry-time** bytes are
`02 02 02 91 91 02 03 03 02 02`. These precede stores: no write execution,
before/after change, mapping-to-surface identity or publication chain is claimed.
An origin-pixel comparison would remain inconclusive.

By290, the aggregate callback report contains two
`(0x6e51dd,0x0d,0xc223a4,0xc223a4)` entries; turn is47. The final image was
requested after this report and personally reviewed. The ordered budget stayed
process-wide256, generation1:581 observed,256 retained,325 suppressed. The
positive tuple is retained before suppression. Other sprite calls include
unreadable cursor expressions; they are not objective evidence. Coverage is
main instance only; cooperative/Worker instances and children are outside it.
There is no complete invocation pairing, absence, cross-thread, selected-store
or same-surface publication inference from the order or histograms.

## Preserved failure, checks and closure

All164 maintained route requests match the earlier sequence after capture-path
normalization. The original **batch288** tutorial assertion still fails with
`bottomOrange=262`; its failure and logs are preserved. Cleanup's already-planned
288→290 advance produces the new positive panel capture, with no extra step or
input variant. All172 actual control replies succeed, including explicit quit
ACK. Stdin finish, actual CLI exit/close0 and both output EOFs are recorded.
Controller/native exit1 preserves the288 assertion failure. The actual native
receipt reports no leaks, termination or poll error; all recorded owned PIDs
are absent, the weighted slot and watcher have closed.

The full ordinary `flock /tmp/wine-build.lock bash tools/build.sh` passed
(finite600s lock wait); its lock was released before gameplay. Qualified
Node24.18.1 ran the canonical build on Git
`638bef6132e6d1dc519c1f32b20b07afa971edf6`, with strict152-input compiler
provenance, retained module/facts and relevant binary source patches.
Predeclared bounds: queue600s, action330s, ACK30s, independent quit340s,
CLI360s/300 batches, native380s, cleanup390s,230 commands, step≤20,
one passive glyph snapshot and one retained final PNG. No bound was extended.
Minimum sampled free disk was7,546,642,432 bytes, above6GB plus the small reserve.

Only this note is committed and immediately strictly pulled/pushed on main.
Artifact hash/size/containment checks and publication receipts precede small
`result.json`, written last. There is no matching corpus candidate association.
No further run, browser, download, WARP/replay, performance work, box, worker,
deployment or automatic-review rejection/retry occurred. Box ID/state/expiry/
create/delete/stop receipt are all null. Ownership is released, then STOP.
