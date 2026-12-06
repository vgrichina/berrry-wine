# GTA2 restored ordinary WELLARD entry; driving interrupted — 2026-12-06

One strict normal S501 restore reached visible ordinary vehicle entry.
`ordinary/vehicle-settled-b2354.png` shows **WELLARD**, $50, and the player
inside the brown car. Driving and steering were not reached: an incoming
controller SIGTERM closed the scope before the forward command was published.
No concrete emulator defect or maintained fix was established.

This is Windows 98 emulator input/rendering compatibility engineering. Numeric
DirectInput controls apply only inside the guest GTA2 game. Evidence is in
`scratch/runs/gta2-restored-vehicle-entry-steering-20261206T031023/`.
No workers were launched.

## Restore and ordinary route

Used the exact complete argv from the predecessor's `checkpoint-recovery.json`,
including its unchanged 3001 hard batch cap, explicit Node 24.18.1 path,
canonical module and S501 `ordinary/gameplay.wasnap`. Snapshot SHA-256:
`61c0d40ad81cbbc0e5b50e80d46014560a8e4af185546f9232e42c50d8a939b1`.
Before any gameplay action, restore checks compared every byte of the full
512 MiB memory, all 4,411 saved globals in each of two instances, and all 19
host part digests. All passed. These checks used task-local wrappers around
the normal restore functions; the canonical source and module were unchanged.
`restore-proof.json`, the strict checks, argv and raw load log retain evidence.

No startup Enter edges were replayed. Nineteen idle advances reached S520;
the acknowledged stairs/alley/road route reached S951, S1200 and S1522.
Left 20, forward 140 and one released advance reached S1683. Inspected
captures match the retained route. Two brown cars were southwest of the
player. The prior right80/forward50 escape approach was not repeated.

A queued normal save completed at **S1684**, before any entry attempt:
`ordinary/near-traffic.wasnap`, SHA-256
`33863c6d4bef2af1d2bb258caf8f1799b4635427d206ead58062b46136e674cc`.
`snapshot-status` acknowledged `done:true`, batch 1684, no refusal.
`near-traffic-recovery.json` records exact complete argv, module identity,
fingerprint, chunks and dependency pin references. Offline decoding checked
all chunk hashes and the trailer; this new checkpoint was not restored again.
All startup controls are complete in this checkpoint too.

The subsequent nine acknowledged gameplay choices, including the four route
waypoints, are recorded in `route-actions.jsonl`:

- Forward20, Enter10, released idle70: S1784 shows a knocked-down player on
  the median, $0, no vehicle name. This first attempt is unsuccessful.
- Idle150: S1934 shows recovery beside a brown car.
- Forward40: S1974 shows the player immediately beside its north door.
- Enter10, released idle150: S2134 shows $50 and a person outside the door.
- Idle220: S2354 shows WELLARD and $50, establishing entry. The outside
  person is consistent with the ejected driver, rather than the player.

All nine retained PNGs were inspected. S951 was inspected after the next
fixed alley-route command had begun; later captures preceded the next choice.
The Dec3 WELLARD route informed the investigation but was not assumed to
describe current traffic. Centered sprites or NPC traffic are not credited
as controlled driving. No Up or steering input was delivered after entry.
There is **no checkpoint after entry** because termination arrived immediately
after the final capture; only the earlier normal near-traffic save survives.

## Identity, bounds and closure

Canonical module SHA-256 is
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`;
matching facts verified all 153 compiler inputs. Preflight Git HEAD was
`134d81a3927dc061b666fc30a2e0204f09c08ce4`.
`identity.json`, `compiler-inputs.json`, `source.diff.gz` and
`untracked-source.patch.gz` retain the relevant source recovery view.
No build or module/media copy was needed.

Fixture and original shared 385 runtime pins, including actual MIDI-service
dependencies, frozen before transport. All 136 fixture and 145 original
actual CommonJS loads were pinned; postflight hashes matched. The 99 input
pins cover 71 registered game files, 27 standard mounted inputs and the
authored harmless fixture. These observations do not establish historical
installer provenance or new installer acceptance. Every Node child used
`/home/user/.nvm/versions/node/v24.18.1/bin/node`; runtime entry verified
executable SHA-256 `f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a`
and native zstd round trip.

Fresh fixture qualification covered concrete ping/nonce/memory reads,
read-only `action:snapshot`, PNG, ordinary and DirectInput numeric keys
13/32/37/38/39, parked async-key states, balanced left/right mouse,
queued snapshot-save DONE before quit, and ordinary quit with exit 0 and
both EOFs. All 140 fixture requests received matching replies. Slot admission
and runtime readiness preceded the first request and its 55-second reply
timer; slot acquisition was bounded. Original used one weighted slot (2),
fixture slot 1. Every immutable atomic job had at most five TOTAL advances.

The original made 1,853 advances from S501 to S2354, nine acknowledged
gameplay choices, and 856 matching raw wire replies. Executed DirectInput
edges balance. This stayed below 2,500 advances, 12 choices and 15 minutes,
with the hard cap unchanged. The attempted tenth choice was refused locally
as `scope closed`, before publishing any command.

At 03:15:16.580Z the controller's signal handler journaled its own cleanup
SIGTERM intent toward the supervisor. The supervisor recorded receipt and
forwarding to the runtime. **The sender of the initial controller signal is
UNKNOWN**; the journal attributes only our forwarding. Neither deadline nor
disk guard triggered. Child exit 0 and both EOFs were observed, but closure
was not ordinary quit. Controller exit 1 reflects the closed-scope guard.
Historical UNKNOWN signal attribution remains unchanged. No UNKNOWN resend,
stale endpoint contact or second original occurred.

All owned runtime/controller PIDs and board watcher were absent after cleanup;
owned slot locks were released. Minimum sampled /home free space was
3,195,498,496 bytes, above 1.5 GB. Box ID/state/expiry/stop receipt are null.
No WARP, benchmarks, boxes, guest writes, full dumps, module/media copies,
broad discovery, unrelated LF2 edits or maintained-code changes occurred.
Only this standalone note is committed. `verification.json` covers evidence
and cleanup; it does not claim driving/steering acceptance. `result.json` is
written last.
