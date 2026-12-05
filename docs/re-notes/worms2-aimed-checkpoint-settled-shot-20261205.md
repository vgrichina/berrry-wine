# Worms 2: exact S1124 restore and settled missed shot

T-a3c04bfb / T-797f7d86; evidence:
`scratch/runs/worms2-aimed-checkpoint-settled-shot-20261205T214739/`.
**One fresh original scope normally restored S1124 exactly, fired and reached
the following turn. Both opposing worms still had 100 health. No weapon crater
was confirmed, so the requested damaging opponent shot remains unproved.**

This was Windows 98 WebAssembly emulator compatibility engineering using the
original Worms2 demo and ordinary guest input. No guest patch, cheat, Wine,
GetCaps action, worker, benchmark box or deployment was used. Historical
Nadger self-damage, Fudge fall damage and excluded recordings remain unchanged.

## Admission and checkpoint proof

Node v24.22.1 native zstd passed. The retained driver passed an actual harmless
CLI fixture before the game: atomic temporary JSON plus rename under 24
publishers, immutable nonce/request ID/sequence/digest matching ACKs, rejection
of six total steps before transport, and at most five total steps per request.
The fixture log proves consumed key down/up and left/right button down/up
edges. END, both full 512 MiB/4411-global recording endpoints and closed writer
FDs preceded ordinary quit, exit 0 and both EOFs. This is a fixture claim only.

All 153 compiled source pins and 158 original installed media pins matched
before and after the game. The tracked runtime and prior untracked inputs
matched the retained module provenance; changed bench-box and canonical CPU
gate sections are unrelated to the original CLI execution. The named module
remained `35dd42d74b6156e51a9f858313792feb8045dfa40be65c9e2768f849e95c3f04`,
and its normal snapshot twin remained `f677731e…`. No identity was rewritten.

The fresh process used exactly one normal snapshot load: the previous scope's
actual quiet `game2/aim-ready.wasnap`, batch 1124. Before any input, its normal
roundtrip save matched MEMM, all 4410 saved globals, all 19 HOST parts and DIGS
byte for byte; only META.savedAt differed. Reconstructed full 512 MiB SHA-256:
`3e8aaccfec6c7e1bb2a96a6f89dc6d930f86afc42bf7297b5b67728f0fc98c1c`.
Every RGB pixel of the actual 800×600 restored PNG matched the primary surface
and palette reconstructed from that saved state. `restore-proof.json` records
the comparison. The retained `game1/roundtrip.wasnap` is a reusable aimed S1124
checkpoint, subject to the same module, host and layout gates in a fresh process.

## Shot and settled inspection

The restored shore worm held the raised launcher. The saved target had already
been placed beside Nadger by the preceding ordinary-input scope; the earlier
target screenshot was personally inspected, and no stale coordinate was
reapplied here. Space was held for 100 batches, then released. A missile was
already visible at 1224; at 1294 it was travelling through the sky, at 1359 it
was descending, and at 1404 its explosion was above the opposing castle.

After the explosion cleared, ordinary camera motion exposed both opponents and
the ground. Screenshots at 1824/1825 show Woodbine 100 and Nadger 100; no new
crater can be confirmed. At 2225, the game had returned to **PLAYER 2: 7 Sec**,
Nadger was active, and both opponents still displayed 100. This is a settled
negative health result, not a damage inference from the explosion animation.
The total post-restore progress was 1102 batches at 5 ms, including the final
save step. No damaging opponent consequence or emulator defect was established.

Normal quiet saves completed at 1825 (`settled.wasnap`) and 2226
(`returned-turn.wasnap`). Ordinary quit then produced guest/native exit 0,
both EOFs and no leaked tracked processes. There was no incoming signal,
UNKNOWN request, resend, second restore or closed-endpoint contact. The earlier
scope's SIGTERM sender remains UNKNOWN.

## Limits and result

The game scope ran about 197 seconds inside the 180-second admission,
600-second runtime and 780-second overall bounds, holding one global weighted
flock slot for the 512 MiB app. Its disk guard sampled at least 1,838,571,520
free bytes and never triggered. The slot was released after native closure.

Only one of the maximum two original scopes was used. The optional second
scope was not opened because this shot yielded no useful damaging consequence
for representative recording. There is no game WARP, strict FULL V8/SM game
verification, canonical loader qualification or CPU measurement. CPU and box
ID/state/expiry/create/stop receipt are null. No maintained code was changed;
this is documentation of the bounded gameplay blocker, not an emulator fix.
