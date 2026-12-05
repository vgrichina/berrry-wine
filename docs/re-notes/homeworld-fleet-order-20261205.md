# Homeworld fleet-order admission, 2026-12-05

Evidence: `scratch/runs/20261205-homeworld-fleet-order/`. This task is ordinary
Windows 98 emulator compatibility engineering using original game controls,
reviewed images and emulator API delivery only. The licence forbids guest
reverse engineering/disassembly. No guest disassembly, private memory probes,
patches, cheats or Wine were used.

The requested new bounded route was: normally restore retained mission S5541,
inspect objectives, select a Resource Collector and issue the documented **H**
harvest order if appropriate, review its visible consequence, save ordinary
progress and verify normal restore. None of those runtime steps occurred.

## Verified retained recovery

The predecessor is published in `33b9b9575` and documented in
[homeworld-mission-progress-20261204.md](homeworld-mission-progress-20261204.md).
New offline checks matched all 19 original media/provenance identities, all 69
frozen corpus identities and all 129 recorded loaded JavaScript identities.
The retained S5541 snapshot SHA-256 is
`29d6080468bb849389fad340b27843136c07d516839831d840b8997da198c380`.
Supported container verification passed; META still names 19 host parts and
three actual instances, and the VFS header remains version 2.

Only the supported memory codec's size header was inspected: 131,072 codec
pages × 4,096 bytes = **536,870,912 bytes**, exactly 512 MiB. The 11,991 nonzero
codec pages are not Wasm pages. One globally flocked emulator slot would be
required. No private guest memory was decoded or interpreted.

The retained base module remains
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`;
`prepareModuleBytes(base)` equals the retained actual snapshot twin byte for
byte. The authentic guest autosave remains 674,889 bytes with SHA-256
`7365dfae4d8964652e1c3b1bc9f8c89f6b63600110e53c63eac89c80040216e8`.
These are integrity checks, not a successful runtime restore or Load Game.

## Exact admission blocker

The new task preserves the explicit **6,000,000,000-byte actual free floor**
and reserves 1,400,000,000 bytes for the corpus, 300,000,000 bytes for peer
output and 200,000,000 bytes for this ordinary route. Therefore ordinary
admission requires **7,900,000,000 bytes** before guest startup or allocation.
The actual admission sample was **5,970,046,976 bytes**, a shortfall of
**1,929,953,024 bytes**. `admission.json` records refusal before any guest,
slot or endpoint existed. Shared free space was already below 6 GB; this
worker made no large allocation or foreign cleanup and did not lower a guard.

No native game scope was launched, so no native runtime success/failure
receipt is invented. The predecessor's three closed continuation admissions
and stale endpoints were never contacted or retried. No restore override,
alternate old checkpoint, new opening or source change was attempted.

The new nested entry at
`scratch/perf-suite/homeworld_demo/fleet-order-20261205/homeworld_demo/`
is explicitly preparation-only. It retains recovery identities using hardlinks
and passes the loader with `allowPreparations`; default measurement loading
refuses it. A prospective roughly ten-guest-second capsule still needs full
memory/crossing coverage and all mutable globals at both original endpoints
for every actual instance. No WARP or strict proof was created, and no CPU,
FPS, mission progress, objective review or successful restore is claimed.

There was no demonstrated causal emulator defect and no code change or new
build. All task helper processes are closed, with zero emulator processes,
slots, endpoints or workers. No benchmark box was created: box ID, state,
expiry and stop receipt are all null. The exact blocker is storage admission;
the retained checkpoint and authentic save remain available unchanged.
