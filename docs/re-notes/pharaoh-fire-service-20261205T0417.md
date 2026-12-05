# Pharaoh: Municipal is disabled by the Nubt fire tutorial gate

Evidence: `scratch/runs/pharaoh-fire-service-20261205T0417/`.

**One concrete availability/input boundary established.** Municipal's tooltip
does not imply an enabled construction menu. In both retained pre-fire states,
S48161 (0310) and S55646 (0346), the original game has disabled its Municipal
button because none of category 9's entries are available. Firehouse is entry
0, building ID 167. Its Nubt tutorial flag is still zero. This explains the
0346 no-list observation without establishing an emulator input defect.

This was read-only inspection of the original Windows 98 game binary and
existing snapshot containers solely to identify emulator compatibility
requirements. No guest ran, no input was sent, and no patches, cheats,
forced calls or writes to guest state were made. In particular S60962 was
**only decoded offline**, never started or restored. There is no new gameplay,
fire service, delivery, protection or checkpoint claim. Prior meat production
and the 0346 road intervention are not recounted as new progress.

## Original executable boundary

Addresses below are original PE guest VAs, image base `0x400000`, not allocator
region addresses. EXE SHA-256 remains
`4159e2e8b7aee3e682b01d8f9cc27a75d8b752305b298887e96e48337427e5ee`.

- `0x402980` computes building availability. It initially allows Firehouse
  (`0x402a2c` compares ID `0xa7`, then branches to `0x402d42`). The early
  tutorial override at `0x40308b–0x4030d5` subsequently replaces matching
  entries with the boolean tutorial flag when mission <=4 and the bypass
  field is zero. Table row 0 at `0x52b048` is mission 0, count 1, list
  `0x52af30 = [167]`; its flag is byte `0x65bb60`.
- Availability is stored at `0x65ec14 + 120*category + 4*entry`; immutable
  building IDs are at `0x551704 + 120*category + 4*entry`. Category 9 begins
  `[167,81,55,86,...]`. All fourteen real Municipal entries are unavailable
  in both pre-fire containers. Category 3 contains Well ID 5, available=1.
- `0x4027d0` counts available entries. `0x403160` clears each sidebar
  record's byte at offset `0x18` when that count is zero. Municipal record
  `0x54add8` has category 9 at offset `0x1c`; its enabled byte is zero in
  both pre-fire states. The alternate layout's corresponding record is
  `0x54b018` and agrees. Health/Well records remain enabled.
- The ordinary button dispatcher `0x4177c0` tests offset `0x18` before
  pointer highlighting (`0x41780d`) and callback dispatch (`0x4178d7`). A
  disabled record is skipped; its construction callback is not invoked.
  The separate geometric hit routine at `0x4179e0` does not test this byte.
  Thus tooltip recognition and actionable construction are distinct paths.

## Trigger and retained cross-check

The building fire-risk path reaches threshold **1000** at `0x45329b`, sets
the following status word to 1 at `0x4532bb`, and, if tutorial flag 0 is
clear, calls **`0x4110b0(0)`** at `0x4532df–0x4532e0`. That function sets
the flag, recalculates availability and sidebar enablement, and posts the
associated original tutorial message. This is a static path identification,
not a newly observed timing or a guarantee the affected lodge can be saved.

| Retained container, decoded offline | Flag 0 | Firehouse availability | Municipal enabled |
|---|---:|---:|---:|
| 0310 S48161 | 0 | 0 | 0 |
| 0346 S55646, qualified road intervention | 0 | 0 | 0 |
| 0334 S60962, existing burning-lodge setback | 1 | 1 | 1 |

All three have mission 0 and bypass 0. Flag 1 is already set in all three,
consistent with the prior food unlock. The post-fire state independently
confirms that the original gate eventually changed; no unchanged waiting
route was repeated. I personally viewed 0346's retained Municipal tooltip
capture and 0334's Burning ruin query. No new screenshots were created.

## Verification, retention and closure

`static.cjs` uses the production hash-checking container reader under absolute
Node **v24.18.1**. It reads the saved 4096-byte sparse memory pages directly,
without instantiating or executing the emulator. Before interpreting fields,
it compares 256 original executable bytes and 1560 immutable menu-table bytes
against the PE, proving the direct-address translation. Assertions verify
the exact batch/flag/availability/button states and the positive Well control.
All checks pass. No new normal restore or build is claimed or needed for this
docs-only diagnosis. Original runtime arguments and the retained module stay
unchanged in the predecessor evidence.

All **335** predecessor pins match. Qualified capsules, original modules,
snapshots, media and open inputs remain at their original paths; none were
archived or replaced. Recovery is recorded Git plus `inspection-source.patch`,
the owned helper/doc patches and the unchanged hash-pinned originals. Full
objdump output is gzip-compressed with an exact hash and regeneration recipe;
`boundary-disassembly.txt` retains the focused readable extracts. No source
tree or media archive was made.

Evidence is approximately 3 MB within the **35 MB** cap, with **3 MB** reserved
for finalization; write guards preserve the 6 GB free-disk floor. The supplied
707 MB whole-fleet launch reservation was honored at initial admission.
No emulator slot, guest, native game scope, endpoint, worker or box was opened;
the finite board watcher is closed. Box ID/state/expiry/stop receipt are all
null. No automatic-review rejection occurred. Ownership is released and
`result.json` is written last after publication.
