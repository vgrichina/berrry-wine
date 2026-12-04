# LF2 action-to-frame consumer, 2026-12-04

**Next boundary: the identified object's attack latch and selected frame,
inside original update `0x4149d0`. Action=1 alone does not cross it.**
This is original freeware game input/animation compatibility engineering
inside the emulator. Original PE disassembly and retained memory are used
only to learn what the emulator must implement. This task was entirely offline:
no game run, input, instrumentation, production edit or worker.
Evidence: `scratch/runs/20261204-lf2-action-animation-consumer/`.

The [key witness](lf2-guest-key-byte-witness-20261204.md),
[loaded binding](lf2-loaded-attack-binding-20261204.md) and
[identified action samples](lf2-identified-action-ingestion-20261204.md)
already establish the upstream observations. Their notes do not establish
this consumer. Installed original `lf2.exe` again matches SHA-256
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`.
All VAs below are original PE VAs. Run-local `verify.cjs` uses section-wide
`objdump -d -Mintel --insn-width=16`, selects contiguous aligned spans,
checks every listed instruction against PE file bytes, checks literal parser
strings, and independently decodes the prior pulse's `stdout.log` dumps.
`verified-static-path.txt` and `verification.json` retain the checks.

The one relevant static path is:

1. The context update's active-slot loop starts at `0x42096e`. EDI points
   into `context+0x194`; `0x420993` loads ECX=`[EDI]`, and `0x420996`
   (`e8 35 40 ff ff`) calls `0x4149d0`. That entry saves ECX in ESI
   at `0x4149d2` (`8b f1`). This structurally connects the consumer to
   the same object array; it is not evidence that a particular invocation ran.
2. The routine decrements positive signed-byte latches, including `+0xbe`
   at `0x414a2e–0x414a3a`. At `0x414b3d` (`8a 86 ca 00 00 00`)
   it loads previous attack, tests it and skips the edge path when nonzero.
   `0x414b47` (`80 be d1 00 00 00 01`) requires current attack exactly 1.
   Only previous=0/current=1 sets **`object+0xbe=5`** at `0x414b54`
   (`c6 86 be 00 00 00 05`) and calls `0x414990` with argument 5.
   That small helper shifts five DWORD history entries at `+0x408..+0x418`
   and appends the argument; it does not select an animation frame.
3. Before the default attack branch, `0x414ba4–0x414be8` also permits
   the current frame's nonzero `hit_a` transition when its attack latch
   outranks the other two action latches. Other intervening helpers may
   consume/change latches or frames. Thus the edge store is an input buffer,
   not an unconditional promise that the default branch will execute.
4. The default standing/walking branch is admitted only if `object+0x98`
   is not 2 (`0x414d27/30`) and the selected frame's **state is 0 or 1**
   (`0x414d36–0x414d3f`). Its attack check is `0x414fa8`
   (`80 be d1 00 00 00 01`) followed by `0x414fb5–0x414fbd`, requiring
   **current=1 AND signed `+0xbe>0`**. Previous attack is not rechecked here;
   a still-positive latch can survive beyond the initial edge.
5. On this path the code clears `+4` and `+0x88`, then tests `+0x98`.
   For `+0x98=0`, positive signed `+0xea` selects frame **70** at
   `0x414fdc` (`c7 46 70 46 00 00 00`). Otherwise it calls `0x4198a0(2)`
   at `0x414fea`, adds 12 and multiplies by 5, then writes **`object+0x70`**
   at `0x414ff8` (`89 46 70`). For helper remainder 0/1 these are frames
   **60/65**. The helper is an original counter/table-based signed remainder
   routine, not a Windows API. Nonzero `+0x98` takes other equipment/action
   branches; that field's full semantic enum is outside this diagnosis.

Field names come from code, not presumed LF2 structures: the original loader
compares `<frame>` at `0x40dfc5` and reads its numeric index; all record
addressing computes `((index*3)<<4)-index`, then scales by 8, i.e. **376 bytes
per frame**. Parser `state:` (`0x4446c4`) writes
`definition+index*376+0x784` via `0x40e174`; parser `hit_a:` (`0x44468c`)
writes `+0x7a0` via `0x40e454`. `0x414ba4` loads the record index from
`object+0x70`, and `0x414c87` loads its state from `+0x784`.
There is no separate object-state store established here: changing `+0x70`
selects another record and hence another state. The earlier
[original declarations](lf2-original-attack-contact-contract-20261204.md)
give state 3 for frames 60/65/70 in all three reduced-index fighters;
their runtime selection and presentation remain unobserved.

The prior pulse retains exactly these object bytes at the listed samples:

| Batch | `object+0xca..0xd1`, raw hex | Previous / current |
| --- | --- | --- |
| 1131 | `0000000000000000` | 0 / 0 |
| 1139 | `0000000000000000` | 0 / 0 |
| 1141 | `0100000000000001` | 1 / 1 |
| 1143 | `0000000000000000` | 0 / 0 |
| 1145 exit | `0000000000000000` | 0 / 0 |

At all five samples: context `0x44e328` state=2, slot1 active=1,
`[0x44e4c0]=0xb59fcc`, selector=2, row marker=0, fifth binding=83,
and `[object+0x368]=0xa2cadc` (raw `dc ca a2 00`). These identities were
rechecked against the actual retained dumps. Those dumps contain **no bytes**
for `+0xbe`, `+0x70`, `+0x98`, `+0xea` or definition frame records.
No additional snapshot memory was decoded. The held 1/1 sample cannot reveal
the earlier 0/1 edge or prove/deny that the latch was set or consumed.
Sampled EIPs identify neither this consumer nor the upstream writer/helper.

**Single next observable:** one identified row-2 update execution across the
attack-selection branch `0x414fa8`, retaining object identity, current/previous
action, signed attack latch, incoming frame/state, `+0x98/+0xea`, branch outcome
and any resulting `+0x70` store with the selected record's state. This one
transition record would distinguish sampled action ingestion from attack-frame
selection (or name the failing predicate). It is a future observation, not
new instrumentation or a run performed here. Even a frame-60/65/70/state-3
selection would still leave visible presentation, hit and damage unproved.

Local script syntax, exact PE bytes, parser strings, retained-dump agreement,
input hash stability and note whitespace checks passed. Only this note is
committed; no code build is required. Foreign WIP and prior evidence remain
untouched. No emulator slots or remote boxes were acquired; box ID/state/
expiry/stop receipt are null. Publication and ownership release precede
`result.json`, written last before `final.txt`; this one task then stops.
