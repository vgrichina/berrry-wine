# Dungeon Keeper: third connected Treasure Room tile — 2026-12-05

**Ordinary construction extended the room to three connected tiles, with
gold4850.** The third placement is personally inspected in the rendered
`ordinary/third-room.png` at446. The tutorial still requests a Treasure Room;
this proves an additional connected tile, not completion of the room objective.

This is Windows98 emulator rendering and input compatibility work. Controls
affect only the guest. The run uses original installed game files, normal
startup, ordinary keys and mouse buttons, and passive cursor observations.
No guest-memory writes, binary patches or forced objective state were used.
Evidence: `scratch/runs/dungeon-keeper-third-connected-treasure-tile-20261205T233409/`.

## Admission and prepared route

The entire startup/onward route, including the third click and capture, was
prepared before the first fixture transport. It replays the predecessor's
acknowledged ordinary controls through435, then clicks at the unchanged host
mouse position, releases the button after three batches, advances three plus
five batches and captures446. This removes the manual review pause before the
previously untransmitted third placement. The original process then parks for
bounded review and ordinary quit; it was never restarted.

Before transport, all166 installed original files (19,754,866 bytes) were
compared with their members in pinned `KDDATA.EXE`. All170 input pins exactly
match the predecessor, including the canonical2637529-byte module SHA-256
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
Its strict153-input compiler provenance was verified and is retained as
`module-provenance.json`. No media or module was copied.

The219-entry runtime JS/JSON dependency inventory follows recursive literal
imports, explicit dynamic roots and the predecessor's actual loaded modules.
It includes `lib/midi-service-write-set.js` and excludes unrelated mutable
tests. The loader verifies every admitted identity before transport, freezes
the admitted bytes and refuses unlisted JS/JSON; validation is not bypassed.
All135 fixture and137 original loaded identities match the pins, including
the MIDI helper. Postflight finds zero source drift and all170 inputs intact.
Recorded Git identity, relevant source/compiler diff, new-file patches and
the dependency graph provide recovery without a source-tree archive.

## Production fixture and personally inspected gameplay

The prerequisite fixture passed numeric37/39 down/up and balanced left/right
mouse down/up, each observed in both consumed and dispatched production
traces. Its immutable nonce, atomic request publication, five TOTAL step
credits per request and pretransport rejection of six credits were checked.
All46 requests have ACKs. Ordinary quit, native/child exit0 and both EOFs pass.

The sole original uses Node24.18.1, actual fixed512MiB memory, registered
authentic app flags, frozen stdio controls, batch-size200000, batch clock100ms,
640×480 rendering and no build. CLI bounds are570s/2000 batches; native
supervision has a600s deadline,615s cleanup deadline and signal audit. Each
scope acquires one global weighted emulator slot; both acquired slot1.

| Batch | Retained image | Personally inspected result |
|---|---|---|
|288|`ordinary/dungeon-tutorial.png`|Genuinely textless panel, gold5000;262 orange pixels.|
|295|`ordinary/tutorial-stable.png`|Tutorial text, gold5000;5747 orange pixels passes unchanged threshold3000.|
|382|`ordinary/first-room.png`|First room placement, gold4950.|
|403|`ordinary/connected-two.png`|Two connected placements, gold4900.|
|435|`ordinary/exposed-floor.png`|Left held5 and Down held4 expose adjoining green floor, gold4900.|
|446|`ordinary/third-room.png`|Third click builds additional floor/pillar on that adjoining tile, gold4850.|

The third down is sent at435, up at438, followed by the capture at446.
Gold drops by exactly another50 and the previously green floor changes to
constructed Treasure Room geometry. The room display×1 is not interpreted
as a tile count. Tutorial text remains; no3×3 room or objective transition
is claimed. No emulator defect is demonstrated and no speculative fix or
tutorial assertion change was made.

## Closure and limits

All834 original requests have matching ACKs, with no outstanding request,
UNKNOWN, retry, stale endpoint contact or second original. Both scopes quit
normally with native/child exit0, both EOFs, no tracked leaks or polling errors,
and no incoming or outgoing supervisor signal. All six runtime PIDs are absent;
slot holders have exited. Minimum sampled free space is2,699,255,808 bytes,
above the1.5GB floor, and neither disk guard fired. Board watcher closure is
recorded separately after publication.

Six selected PNGs and compact lossless transaction ledgers are retained.
There is no WARP, new snapshot, media/module copy, worker, benchmark box or
performance claim. Box ID/state/expiry/create/delete/stop receipt are null.
No code changes or build were needed. Only this new note is committed and
immediately published; the game index receives an append preserving its
foreign prefix and remains uncommitted. Final evidence is written with
`final.txt` before `result.json` last, then this single assignment stops.
