# LF2 selected attack/contact boundary, 2026-12-04

**Frame62/state3 is a sampled attack-state selection, not a contact or damage
witness. Crucially, the held sample has `object+0x70=62` but `object+0x7c=61`;
the immediate contact consumer reads individual rectangles through `+0x7c`.**
The loaded definition's contact fields and a contemporaneous candidate target
are missing. No collision failure or emulator repair is established.

This is original LF2 input, animation and combat compatibility analysis inside
the Windows emulator. Only retained original executable/profile and bounded
ordinary memory samples were read. No game execution, input, instrumentation,
checkpoint-memory expansion, download, worker, remote box or production edit.
Evidence: `scratch/runs/20261204-lf2-selected-attack-contact-contract/`.

## Provenance and evidence levels

The completed wrappers under `scratch/usage-watch/goal12-20261204-lf2-` name
the task files and published notes for `identified-action-ingestion`
(`843ad86dc`), `attack-latch-frame-samples` (`61967dd44`),
`action-animation-consumer` (`259f60a2b`) and `loaded-attack-binding`
(`79fae654d`). Their completed results and notes were read first; each task's
evidence is in the corresponding `scratch/runs/20261204-lf2-<suffix>/`.

The installed original `lf2.exe` is SHA-256
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`.
`checks.json` records exact sizes/hashes for the executable, three indexed
fighter profiles, reduced index and prior raw log/decoded samples. The
[original declarations note](lf2-original-attack-contact-contract-20261204.md)
supplies those previously retained identities and the installer recovery
recipe. All code addresses below are original PE VAs, not emulator regions.

* **Loaded/sampled:** prior `stdout.log` independently re-decodes to the prior
  dump map. At batch1141 context `0x44e328`, active slot1, pointer
  `[0x44e4c0]=0xb59fcc`, selector2 and definition `[object+0x368]=0xa2cadc`
  identify the same object. Its `+0x70/+0x74/+0x78/+0x7c` DWORDs are
  `62/62/62/61`; `+0x80=0`, signed latch `+0xbe=0`, `+0x98=0`, signed
  `+0xea=0`, `+0xec=0`, previous/current action1/1. Loaded state at
  `0xa32d70 = definition+62*376+0x784` is3, wait1, next999, hit_a0.
  The retained record span is only32 bytes starting at state. It contains
  neither center nor contact counts/pointers/rectangles. No target object,
  position/depth, team or health sample accompanies it.
* **Original declarations:** only `deep.dat` among indexed Template/Deep/John
  declares frame62. Its state/wait/next/hit_a agree with the sampled prefix.
  This is consistency, **not a proven binding of `0xa2cadc` to Deep**: no
  retained loaded ID/name or contact record establishes that binding. No
  fighter appearance, opponent identity or live position is inferred.
* **Executed evidence:** the prior run sampled frame1/state0 before the hold,
  frame62/state3 held, then frame0/state0 released. These are batch-boundary
  memory values. They prove neither a particular update/contact invocation nor
  an instruction/store, presentation, hit or damage. No execution was added.

## Literal frame62 and verified parser layout

Original Deep frame62 is `punch`, pic11, state3, wait1, next999,
dvx/dvy/dvz0, center `(24,79)`, hit_a/hit_d/hit_j0. It has one interaction:
`kind:0 x:31 y:32 w:47 h:26 dvx:2 fall:25 bdefend:30 injury:35 effect:1`.
It has two separate kind0 bodies `(9,14,31,67)` and `(2,38,60,18)`.
`arest`, `vrest`, `zwidth` are absent declarations, not textual zeros.
The exact text, decoded line and encoded-file byte span are in `checks.json`;
the 123-byte prefix/key subtraction round-trips exactly.

The original parser increments count at `definition+frame*376+0x8a4`
(`0x40fb8d..0x40fb9c`) and allocates an interaction array via pointer
`+0x8ac`. Each interaction is80 bytes; the parser zeroes all20 DWORDs
(`0x40fbfa..0x40fc08`) before reading fields. Thus absent fields in this
parser path remain zero. These are code-derived defaults, not observations
of this loaded array. Center parsers write `+0x7cc/+0x7d0` at
`0x40e39c/0x40e3f8`. Frame stride376/state `+0x784` also agrees with the
[earlier verified parser](lf2-action-animation-consumer-20261204.md).

| Interaction field | Byte offset in80-byte record | Parser destination instruction |
| --- | ---: | --- |
| kind / x / y / w / h | 0 / 4 / 8 / 12 / 16 | `0x40fcb3 / 0x40fd22 / 0x40fd91 / 0x40fe00 / 0x40fe6f` |
| dvx / fall | 20 / 28 | `0x40fede / 0x40ffbc` |
| arest / vrest | 32 / 36 | `0x41002b / 0x41009a` |
| effect / bdefend / injury / zwidth | 44 / 64 / 68 / 72 | `0x4102c5 / 0x410178 / 0x4101e7 / 0x410256` |

Tiny JavaScript assertions check each original parser string, destination
displacement and literal field value. The constructed80-byte record in the
checks is explicitly synthetic; it is never called loaded guest memory.

## Immediate original contact consumer

The bounded listing follows only the immediate pair/contact path and its
rectangle helper. No downstream damage handler or general combat survey was
decoded. Conditional references to Deep below require the missing binding.

1. `0x41b910` visits active flags at `context+4+slot`, copies active objects'
   `+0x70` into `+0x7c` (`0x41b92c`), and considers distinct active pairs
   (`0x41b9a8..0x41b9cc`), in both directed orders. Positive per-pair signed
   bytes are decremented before the preliminary call. This static copy does
   not erase the sampled62/61 distinction or establish when it executed.
2. `0x419940(context, attackerSlot, targetSlot)` rejects zero current-frame
   interaction count (`+0x8a4`) or target body count (`+0x8a8`), positive
   attacker DWORD `+0xec`, or positive signed target byte
   `+0xf0+attackerSlot` (`0x41999d..0x4199b4`). It then tests transformed
   aggregate rectangles from the `+0x7c` records with helper `0x4198f0`.
   These counters implement contact suppression at this boundary; calling
   every one of them generic invulnerability would overstate their meaning.
3. If nonzero, the caller invokes `0x419af0` (`0x41ba18`, reverse order
   `0x41ba33`). This enumerates the attacker interactions and target bodies
   from their **`+0x7c` records**, using count/pointers `+0x8a4/+0x8ac`
   and `+0x8a8/+0x8b0`. It does not accept merely because state=3.
   ID-specific exclusions precede kind checks: source definition `+0x6f4`
   in `{200,203,205,206,207,215,216}` against target209 rejects unless kind9
   (`0x419baa..0x419c09`). These IDs' broader semantics were not decoded.
4. On kind0/effect1, the other effect-specific checks for effects4/20/21/30/2
   are bypassed. Target DWORD `+8` must be zero (`0x419db0..0x419dbf`).
   There is a shared nonzero `object+0x364` affiliation/team-style filter
   (`0x419e5f..0x419ee1`), with exceptions: target states10/13 skip it;
   otherwise equal nonzero fields can reject, depending on source state18,
   target definition type `+0x6f8` (types1/2/4/6 allowed), ID212 exceptions,
   and a type0→type3 facing case. For source state3/effect1, target type0
   outside states10/13 and the ID212 exception, equal nonzero `+0x364`
   rejects. No sampled team equality or target state is available.
5. Individual x/y projection (`0x419fc8..0x41a0bf`) uses each object's
   `+0x10/+0x14`, centers from its `+0x7c` record and facing byte `+0x80`.
   Facing0 gives `x=objectX-centerx+localX`; nonzero gives
   `x=objectX+centerx-localX-width`. Both use
   `y=objectY-centery+localY`. No separate requirement to face the target
   is shown on this ordinary kind0 path; facing changes geometry.
6. Depth is separately `-Z < attacker[+0x18]-target[+0x18] < Z`, with
   interaction zwidth at `+0x48` and **zero replaced by15**
   (`0x41a0c1..0x41a0e3`). Exact ±15 is rejected for absent/zero zwidth.
   `0x4198f0` requires strict x/y interval overlap: edge touching fails.
   Both planar overlap and depth must pass (`0x41a107..0x41a119`).
   These are object coordinates, not screen-foot measurements.
7. Geometric acceptance still need not yield an accepted contact candidate.
   Target current state12 with fall≤40 sets a suppression result2
   (`0x41a147..0x41a167`); Deep's declared fall25 satisfies that conditional.
   The caller-mode/body-kind≥1000 filter (`0x41a16f..0x41a20a`) also applies
   when its mode argument is1. With kind0 and parser-default vrest0,
   `0x41a210..0x41a32b` uses the ordinary candidate-selection branch:
   suppression must be zero; target `+0x7c` state1004 has type/equipment
   alternatives; distance must beat attacker `+0x2e8` (ties call
   `0x4198a0(2)`). It records the target at attacker `+0x280`, interaction
   index at `+0x2d0`, count1 at `+0x2e4` and distance at `+0x2e8`.
   Other branches cap the candidate list at20 (`0x41a337`). These writes
   are candidate registration, **not a health subtraction**. `injury:35`
   is a literal input, not evidence that35 damage happened.

## Exact remaining witness and stop boundary

One contemporaneous identified directed-pair execution is needed: bind the
attacker definition to the original profile with loaded ID/name or actual
contact records; retain both active slots/pointers, both `+0x70/+0x7c`
indices, loaded interaction/body counts/pointers/selected records and centers,
object x/y/depth/facing, suppression fields (`+8`, `+0xec`, per-pair byte),
affiliation/type/ID and relevant target states, caller mode, and candidate
selection state/result. Show which predicate rejected or which target/index
was registered by `0x419af0`. A **damage** claim additionally requires that
registered contact's subsequent original handler and attributable target
health before/after; that downstream execution is outside retained evidence
and this decoding scope. A static35-injury declaration cannot supply it.

The precise retained-data gap is definition `0xa2cadc`'s frame61/62 contact
arrays and centers, plus a contemporaneous candidate target/decision, not
another key pulse. The old missing restore-frame221 state remains unrelated
to held-frame contact eligibility. Stop here: no broader disassembly or
runtime collector was attempted.

Reproduce: `node --check scratch/runs/20261204-lf2-selected-attack-contact-contract/check.cjs`
then run that script. It verifies1736 aligned instructions against exact PE
bytes, parser/literal offsets, raw sampled values, round-trip data decoding,
strict edge/depth negative controls and unchanged inputs. Only the ready note
is committed; no code build is required. Foreign WIP remains untouched.
No slots/boxes were acquired; box ID/state/expiry/stop receipt are null.
Publication and ownership release precede `result.json`, written last before
`final.txt`; this single offline task then stops.
