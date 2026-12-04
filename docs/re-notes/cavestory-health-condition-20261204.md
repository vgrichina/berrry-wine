# Cave Story: distinguish contact, tile damage and reload, 2026-12-04

**The additional discriminator is the damage helper's real caller and argument.
The ordinary tile-hazard path passes 10; the retained first post-pillar loss
passed 1 from NPC198. HP/recovery alone cannot distinguish the paths, and an
unchanged stage ID cannot exclude a reload/reset.** This note pins the tile
condition and a minimal passive classification recipe. It establishes no new
executed event or emulator defect.

Evidence: `scratch/runs/20261204-cavestory-health-condition/`. Only this new
note is owned in Git; previous notes remain intact. This is original Windows98
game compatibility engineering. No emulator/browser/game/timed run, guest
mutation, source snapshot or media copy occurred.

The [improved crossing](cavestory-health-preserved-enemy-defeat-20261203.md)
left the 4343→4639 actor unknown. The later
[first-loss observation](cavestory-first-approach-health-loss-observation-20261203.md)
already resolves its separately observed unchanged-Right continuation:
four matching real entry/acceptance/exit/return tuples prove NPC198 damage1,
HP2→1/recovery0→128 in parked4350→4351. This audit independently reads those
compact tuples; it does not retroactively attribute the older long continuation
or the [Right+Z trial](cavestory-health-preserved-door-approach-20261203.md).
The [contact contract](cavestory-original-player-contact-damage-static-20261203.md),
[loaded-stage contract](cavestory-original-loaded-stage-probe-static-20261203.md)
and [landing limit](cavestory-original-ledge-landing-geometry-static-20261203.md)
remain applicable. No stage-matched hazard tile or safe landing is identified.

## Newly pinned ordinary condition

Read in place: `test/binaries/candidates/cave-story/doukutsu/Doukutsu.exe`,
1,478,656 bytes, SHA256
`e02cc98f5914ec80abe2b6190cf158b889db08ae3fa3eb8074283495e8ad770b`.
All VAs below are original guest VAs, ImageBase0x400000, never emulator-region
bases. Requalify the actual loaded module and apply its relocation delta to
every code/data address before any future observation.

Let P=0x49e638 and F=DWORD[P+4]. The new static distinction is:

| Original condition | Exact byte pins and consequence |
| --- | --- |
| Normal-movement tile damage | `0x4162e3: a1 3c e6 49 00 25 00 04 00 00 74 0a 6a 0a e8 1a 36 00 00`: test F&0x400; if set, push10 and CALL0x419910 at0x4162f1. Actual return is **0x4162f6**. Scoped to reaching this branch in normal movement, not every movement mode. |
| Hazard collision producer | `0x417b57: 8b 55 fc 81 ca 00 04 00 00 89 55 fc` returns bit0x400 from helper0x417ae0. `0x4180df: e8 fc f9 ff ff 83 c4 08 0b 05 3c e6 49 00 a3 3c e6 49 00` calls it and accumulates its result into F. |
| Exact attribute selection | Switch0x417f04 subtracts2 and bounds at0xa1;0x417f1d indexes byte table0x418745, then DWORD table0x4186c9. Attribute **0x42** selects byte index2 and target0x4180c9 (table entry0x4186d1=`c9 80 41 00`). It is the only value2..0xa3 selecting this target. Attribute reader0x4139a0 returns PXA[map-cell byte], not the raw cell number. |
| Ordinary NPC alternative | `0x4193ab: 8b 88 c4 62 4a 00 51 e8 59 05 00 00` loads current NPC+0xa4, pushes it and calls the helper. Actual return **0x4193b7** identifies this branch; retained same-invocation NPC damage was1. The four directional contact returns remain0x4192e4/0x419316/0x419348/0x41937a. |

The hazard helper's strict tests are x−0x800 < (16*tx+4)*512,
x+0x800 > (16*tx−4)*512, y−0x800 < (16*ty+3)*512 and
y+0x800 > (16*ty−3)*512. It returns0 otherwise; equality is excluded.
These are code-derived internal coordinates, not a reconstruction of any
retained map cell. No assets were opened to guess one.

The player update runs before collision reset/tile scan/contact in the
inspected main-loop path. Therefore this tile test consumes **carried F**, not
necessarily the tile under a later parked position. Helper0x419910 uses the
same recovery gate and signed16 HP subtraction for both sources: a lone accepted
tile invocation at HP2 produces −8, not1. Thus the retained matching damage1
invocation is positive contact evidence; a nearby tile or water appearance
does not override it. This arithmetic does not exclude combinations with other
HP writes in an unobserved interval. The22 retained support-consumer tuples
end before this later loss and lack stage/load history; they cannot identify
a hazard cell or prove its absence afterward.

## Minimal ordinary observation recipe (specified, not executed)

For a separately authorized short ordinary continuation, keep the existing
crossing landmark and stop at the first HP change. Use synchronous passive
callbacks in the owning live instance; no guest writes, forced calls, new
route or input timing is prescribed here. One-batch parked HP/recovery samples
give a bracket, not one original update per CLI batch. Retain:

1. **Common damage tuple:** at real entry0x419910 copy ESP, `[ESP]` return,
   signed16`[ESP+4]` damage, caller EBP, signed16 HP[P+0x94], byte recovery[P+0x90]
   and condition[P]. At framed exit0x419b48 copy EBP, `[EBP]` saved caller EBP,
   `[EBP+4]` return, signed16`[EBP+8]` damage and the same three player fields.
   Match frame/stack, return, argument and ordered invocation before comparing
   HP. Entry ESP−4 must equal helper EBP. Pre-recovery0 plus matching post HP
   subtraction/recovery128 establishes acceptance; entry alone does not.
   A0x419935 acceptance tuple is useful but unnecessary when the matched
   entry/exit values establish the write. A missing interior tuple is no proof
   of nonexecution. Record generation/sequence, instance and parked bracket.
2. **Classify only qualified callers:** return0x4162f6 plus damage10 is the
   inspected carried tile-hazard branch; copy DWORD F at entry for its0x400
   operand. A qualified contact return identifies contact; only then read
   caller-local index `[callerEBP−4]`, require0≤i<512, derive
   N=0x4a6220+i*0xac, and copy byte N, word N+0x50 and DWORD N+0xa4 in that same
   callback. Add NPC x/y and player x/y only when geometry is the question.
   Do **not** reuse the old unconditional NPC-frame expressions for a generic
   helper observer: a tile caller's EBP−4 is not an NPC index. Unlisted return
   addresses remain **other/UNKNOWN**, not contact or tile; this is not an
   exhaustive catalogue of all damage sources.
3. **Transition/reset events, ordered with damage:** retain loader0x420be0
   entry ESP/return and four cdecl arguments, then matched epilogue0x420ec8
   EBP/saved frame/return/argument, EAX and DWORD stageID0x4a57f0. Increment a
   host-side serial on **every entry**, including failure/same-ID loads. Retain
   player-initializer0x414b50 entry/return and HP/recovery/condition around it;
   retain restore HP-store witness0x41d463 and immediate post-store0x41d46a
   with current EBP, saved HP word`[EBP−0x5f0]` and actual HP. These distinguish
   the inspected initializer/restore from ordinary subtraction. If any such
   event interleaves a damage pair, classify both explicitly, or UNKNOWN when
   ordering/pairing is incomplete. Stable stageID/position/condition alone
   cannot establish no transition or reset.

Why reset coverage is separate: `0x414b53` clears0xb4 bytes at P (including HP
and recovery), and `0x414bc8: 66 c7 05 cc e6 49 00 03 00` sets HP3. Restore
calls this initializer at0x41d407, loads the stage at0x41d419, then
`0x41d45c: 66 8b 8d 10 fa ff ff 66 89 0d cc e6 49 00` restores saved HP.
New game calls the initializer at0x41d553. Loader entry moves the player before
its success test;0x420eba commits stageID only on success. A loader success
witness therefore does not delimit the entire saved-HP restore. These pins
resolve the otherwise missing reason stageID twice is insufficient.

Classification needs event provenance, not full stage strings or geometry.
To identify an actual hazard **cell/asset**, additionally use the prior
loaded-stage note's success/transition guard and selected-row tuple, and a
same-scan0x417ae0 entry with tile x/y and player x/y. Do not select assets from
static startup defaults or borrow the later NPC tuple as earlier geometry.

Bound a future observation to the already scoped post-crossing approach,
≤296 batches, ≤128 total event tuples and ≤8 loader pairs, with no reset/rearm
or cap replenishment. Stop earlier on HP change, any transition/reset,
unqualified caller, unreadable frame, dropped/capped record, identity mismatch
or process closure. Missing matches or an HP change outside observed writes
are UNKNOWN; these limited event sites do not prove absence of all possible
indirect/script HP writes. No future run is authorized by this note itself.

## Verification and publication

`node scratch/runs/20261204-cavestory-health-condition/inspect.cjs` passes
22 exact byte assertions, both EXE hash checks, PE mapping, the two-stage
attribute-table decode, four retained same-frame damage tuples and22 retained
support tuples. It retains15 bounded code excerpts/1,016 code bytes with file
offsets/hex/hashes in `audit.json`; jump-table bytes are data. No shared code
changed, so no build or runtime test was required. Evidence includes exact Git
identity, empty original-binary Git diff, referenced evidence hashes and the
owned new-note patch; no source/media archive. Free disk stayed above6GB.

The own note is committed with the run ID and immediately strict-SSH
pulled/pushed. Publication receipts and artifact readbacks precede compact
`result.json`, written last. No Wine reference, browser/emulator/WASM, replay,
timing, download, guest mutation, Boat box, worker or deployment occurred.
Box ID/state/expiry/create/delete/stop receipt are null. Ownership and the
finite board watcher are released; single-task STOP.
