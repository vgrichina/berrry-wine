# Solitaire: no guest launched after qualified S1090

Run `scratch/runs/solitaire-progress-20261205T0518/` resolved the qualified
[0508 checkpoint](solitaire-progress-20261205T0508.md): S1090, score85,
SHA-256 `a4917cb2a192c0f0d7493107b76869ed717940d15e555a88c7a6040c852adfb4`.
Its predecessor's actual +5 continuation to S1095 and both exact PNG pairs
remain inherited evidence. No new legal move, checkpoint or restore was
achieved here. The visibly exposed 2♠ could be considered for an ordinary
foundation move in a separately authorized task; no input was sent here.
Guest input and read-only inspection serve Windows98 emulator compatibility.

All271 retained pins matched, including the new input and predecessor PNG.
All240 guest-host/native-helper recovery entries independently reconstructed
in memory from Git `9a92b821004b4c1534d6864b985061cbe57249d9` plus retained
tracked diffs and untracked patches, SHA-256 verified before supervision and
again after closure. The closure includes native-supervise.cjs,
native-proc.cjs and lib/cli-child-observation.js. Exact argv0 `/usr/bin/node`,
version v20.20.2, and the retained module SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`
are preserved in preflight.json/recovery-command.json. No fingerprint override
or module derivation claim. Physical hashing cannot freeze shared sources
between verification and later Node reads.

One native scope had a900-second deadline,920-second cleanup deadline,
disk monitor and finite180-second pre-guest headroom wait followed by blocking
900-second weighted slot1 admission. This app needs one slot. The driver
reported SLOT1/ADMITTED, then the tool scope exited1 with
`native-supervise: DISK_FLOOR_BEFORE_WRITE`, before any launch request.
A subsequent filesystem sample was5999476736 bytes: the shared disk floor
was violated. The terminal receipt remains an empty receipt.json.pending;
native exit and authoritative leak status are unknown. Read-only process
inspection found no owned supervisor, driver, watcher or guest, and the
slot-owning process was absent. No failed-scope retry or endpoint contact.

The explicit NEW remaining reservation0518 is104437436 bytes, pinned by SHA
and unchanged; floor6000000000 bytes, cap5000000 including500000 final reserve.
The4500000-byte before-write guard passed an oversized-write negative test.
Final writes waited until free space recovered. Closure.json records samples
and limits; no continuous minimum can be claimed without a terminal receipt.
Qualified/open inputs and rejected cleanup are untouched. No archival,
WARP/CPU capture, cheat, memory patch, forced call, media/module copy, code
change, worker, box or deployment. Box ID/state/expiry/stop receipt are null.

This documentation-only result needs no build. The note is published with
own-path commit and immediate strict pull/push; result.json is written last
after resource inspection and ownership release. Overall HARNESSERROR,
requested visible action and durability not achieved; keep qualified0508.
