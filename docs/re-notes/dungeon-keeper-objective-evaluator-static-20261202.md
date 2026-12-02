# Dungeon Keeper objective evaluator: static mapping, 2026-12-02

The original executable supports a concrete path from `GAME_TURN` through
condition evaluation and `QUICK_OBJECTIVE` dispatch to two text buffers. The
latest empty panel cause remains **UNKNOWN**: none of these instructions was
observed executing in this task. This bounded original-game disassembly is
compatibility engineering for the Windows 98 WebAssembly emulator.

The [trigger predecessor](dungeon-keeper-tutorial-trigger-static-20261202.md)
already pins the map's turn-40 objective; its script/string census is not
repeated here. The [diagnostic](dungeon-keeper-tutorial-diagnostic-run-20261202.md)
failed unchanged `bottomOrange=262 > 3000`, with captures at batches 280/288.
That result establishes neither guest turn nor objective dispatch. This work
supports Dashboard Tier B strategy cluster `T-5289186c-5512-4022-ba58-e57ad13604a8`;
it supplies no gameplay acceptance or performance result.

## Identity and address convention

Original paths are beneath
`test/binaries/win98-games-a-d/Dungeon Keeper Demo-SWonly/installed/`.
`KEEPER95.EXE`: 1,389,056 bytes, SHA-256
`4d3cd6a7866520f360288b08440e0f20379b4b39216a9576c388e42fcdf72c84`.
`LEVELS/MAP00001.TXT`: 10,058 bytes, SHA-256
`f0659295f78d8c3a79194f0b464058abd8ca87f1fc68be12e58a01aed8287556`.
Recover originals using the [fixture recipe](dungeon-keeper-fixture-recovery-20261202.md),
then verify these hashes. No originals were copied or downloaded.

All addresses below are **original PE guest VAs**, image base `0x400000`, not
WASM region addresses. Within `.text`, file offset = VA minus `0x400c00`;
within the file-backed `.data` used here, offset = VA minus `0x401c00`.
The turn, records and text buffers are zero-fill data with no original file
bytes. Their addresses are supported by instruction operands, not file dumps.
Packed tables and strings are data, never code breakpoints.

## Parser, condition and action

| Static evidence | Meaning |
| --- | --- |
| `.data` `0x4f8562` / file `0xf6962`: `e4784f004e414120202020202c` | QUICK_OBJECTIVE descriptor: string pointer, eight-byte `NAA     ` signature, command ID `0x2c`. Parser `0x422430` searches 13-byte descriptors (`0x422534`: `83c00d`). |
| `.data` `0x4f81fd` / file `0xf65fd`: `dc7e4f0005` | GAME_TURN vocabulary maps to variable type 5 in five-byte records; `0x4229f8`: `83c005`; `0x422a04` reads the matched type byte. |
| Parser jump tables `0x4223dc` / `0x42232c` | ID 44 selects index 28, target `0x421edc`; calls `0x4247b0` with objective index, text and location vocabulary. |
| `0x424824..0x424839`, then `0x424984` / file `0x23d84`: `6a2c`; `0x424986`: `e825f0ffff` | Copies the NUL-terminated text into `0x524068 + index*512`, then calls action builder `0x4239b0` with ID 44. Objective 1's slot is `0x524268`. |
| `0x4228c0`, called at `0x421591` | IF builder. Writes 12-byte condition records at `0x6e3586`, count at `0x6e3886`; current parent condition is signed word `0x509834`. |
| `0x448bd0`, called at `0x4164c0` | Evaluator: iterates conditions, gates nested parents, evaluates values, updates condition flags, then dispatches eligible actions. |
| Variable getter `0x449cf0`, table `0x44a350` | Type 5 selects `0x449d38` / file `0x49138`: `a186fb6d00`, loading dword `0x6dfb86`. Direct increment `0x41672a` / file `0x15b2a`: `ff0586fb6d00`. This identifies actual turn storage, without inferring turns per host batch. |
| Operator vocabulary `0x4f8289`: `5c7d4f0006` | `>=` has ID 6. Evaluator table `0x44920c` selects `0x448e7a` / file `0x4827a`: `3946080f9ec0`, `cmp [esi+8],eax; setle al`: signed RHS <= current value. |
| Action dispatcher `0x449230`, tables `0x44987c` / `0x449810` | ID 44 selects index 15, target `0x449688`. Constructs text-slot pointer and calls `0x44a3e0` at `0x44969e` / file `0x48a9e`: `e83d0d0000`. |

A condition record has parent word +0, flags byte +2 (current truth bit 0),
player +3, variable type +4, auxiliary word +5, comparison ID +7 and RHS dword
+8. PLAYER0 vocabulary maps to zero. Thus a **candidate** turn-40 record has
player 0/type 5/comparison 6/RHS 40; identify it by these fields, not by an
assumed record index. `0x448e80` merges the result and maintains additional
latch/edge bits; this is more than a bare comparison.

`0x4239b0` dispatches immediately if parent is -1; otherwise it stores a
16-byte action at `0x6e2f82`, count `0x6e3582`: flags +0, condition byte +1,
command +2, signed parameter +3, dwords +4/+8/+12. The evaluator gates its
parent truth at `0x4490b0`, calls `0x449230` at `0x4490d6`, then marks ordinary
one-shot actions done. For this objective, command 44 and text index 1 are
supported expectations; live record creation/parent linkage remain unobserved.

## Text handoff and remaining boundary

`0x44a3e0` receives text pointer/location/coordinates. It calls `0x4c2950` at
`0x44a44a` / file `0x4984a` (`e801850700`), then notification machinery
`0x4c2370`. The text copier scans for NUL and copies to `0x6e49dd`:
`0x4c296a` / file `0xc1d6a`: `bfdd496e00`; it sets byte `0x50a920` to 1 at
`0x4c2978` (`c60520a9500001`). A later branch at `0x4c3017` loads that buffer
(`bfdd496e00`) and copies it into `0x6e51dd` (`0x4c3030`: `bfdd516e00`).
The latter is also referenced by UI data descriptors. This establishes text
handoff to a panel-facing buffer; it does **not** identify the final font,
glyph draw, clip rectangle, panel visibility decision or output pixels.
Notification selection and which later branch executes remain unresolved.

## One later unchanged-route observation set

Use the maintained route once, unchanged thresholds/capture order, only when
separately authorized. First verify loaded instruction bytes/base and the
observed guest instance. Existing `--value-probe` supports block-entry reads:

- `0x449cf0`: `[esp+4]|b[esp+8]|[0x6dfb86]` identifies player/type/turn reads.
- `0x448e7a`: `esi|b[esi+3]|b[esi+4]|[esi+8]|eax` records >= operands; filter
  player 0/type 5/RHS 40. `0x448e80` can additionally record `eax&255` and the
  same record fields for the comparison's returned truth value.
- `0x449230`: `[esp]|[esp+4]|[esp+12]|[esp+16]` identifies caller, command,
  text index and location; filter command 44/index 1.
- `0x4c2950`: `[esp]|[esp+4]|b[[esp+4]]` identifies caller/text pointer and
  whether its first byte is nonzero.

These are five probe slots; no guest writes, forced calls or timing claims.
At the existing two capture points, bounded memory reads of turn (4 bytes),
objective slot `0x524268`, handoff `0x6e49dd`, display buffer `0x6e51dd`
(at most 512 bytes each), and pending byte `0x50a920` can distinguish where
text disappears. Parse original text bytes rather than equating nonzero with
correct text. Observe the actual map-load path/success using the route's
existing file diagnostics; no new map loader entry was identified here.
Probes are instance-bound: verify that instance runs the evaluator, and retain
thread coverage limits. Zero counts alone do not prove zero guest execution.
Histograms are not an ordered event trace; retain batch labels for memory
reads. Do not equate any of these observations with input consumption.

Evidence: `scratch/runs/20261202-dungeon-keeper-objective-evaluator-static/`.
`verify.cjs` checks original hashes, packed fields, six-way/table selections
and exact instruction bytes; selected disassembly/xrefs retain small excerpts.
Git plus relevant diff and own-note patch is the source recovery record.
Only this note is published. No source/tests/TODOS/media/config edits, build,
emulator/game/browser/native guest/replay/profile/download/bench/timing,
workers or rejected-action retries occurred. No box was created: box ID/state,
expiry/create/delete times and stop receipt are all null. `result.json` is last.
