# GTA2 open intersection crossing and road turn — 2026-12-06

One strict original S3323 restore crossed onto the opposite road and demonstrated
an ordinary northeast turn, followed by clockwise correction and a short
backwards counter-input with released-input observation. Settling remained
inconclusive: the nearby blue traffic car contacted the WELLARD, money changed
from $50 to $54, and the final observation still shows displacement. No complete
stop or collision-free route is claimed.

Evidence: `scratch/runs/gta2-open-intersection-turn-and-road-20261206T042846/`.
This is original-game Windows 98 emulator input/rendering compatibility work;
controls implement guest APIs only. No maintained emulator defect was evidenced,
and no production code changed.

## Qualification and exact original

The awaited harmless fixture syntax-compiled and concretely executed the exact
memory/key-list/nonce queries, numeric 37/38/39/40 held and released after
advances, read-only `action:snapshot`, capture, normal save/status DONE and Quit.
It also saved at cap3001 and strictly restored at cap6000 with equal canonical
fingerprints. No failed qualification or UNKNOWN occurred. All 120 fixture,
20 restored-fixture and 278 original wire requests matched replies. Every
immutable control request admitted at most five TOTAL advances; larger maneuvers
were split into separate requests. Admission/readiness preceded transport and
was separate from the unchanged 55-second ACK timer.

The sole original used `clear-road-recovery.json` from the predecessor VERBATIM,
including cap6000, batch-size10000, branch-clock, dx-slot7 and D9 module
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
Original snapshot SHA:
`2557b7085791bdf3d404b3f99f5a47c106dc58867a91ce64f03d84d3b109668f`.
Strict checks covered full536870912-byte memory including zero pages, both
actual instances with4411 saved globals each, and19 normal host parts.

389 pretransport pins cover runtime/MIDI/compiler closure, all seven build-path
files including watx-facts and build-compile-wat, with153 compiler inputs.
99 input pins cover71 game files, standard mounts and harmless fixture.
Actual loads were136 fixture,137 restored fixture,147 original; all matched
pins, and postflight source/input hashes remained unchanged. Git identity,
relevant binary diff and untracked-source patch preserve source recovery.

Every Node child, explicitly including all three native-supervise processes,
executed its own absolute Node24 SHA/zstd guard before transport. Executable:
`/home/user/.nvm/versions/node/v24.18.1/bin/node`, version `v24.18.1`, SHA
`f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a`.
The predecessor's missing supervisor-own guard remains a historical qualification
gap; this run does not repair that earlier evidence. Historical signal senders
remain UNKNOWN. No duplicate signal study was attempted.

## Visible progression and limits

All named captures were inspected. Median curb/tip, crosswalk, STOP lettering,
north sidewalk and building edge anchor travel; moving traffic and camera motion
alone are excluded.

1. S3323: brown occupied WELLARD west of the opposite median, approximately east.
2. Up+Left45/release5 → S3373: moves toward the median tip, small northward angle.
3. Up+Left60/release5 → S3438: further east/north displacement and rotation.
4. Up+Left60/release5 → S3503: northeast heading at the median's northwest corner.
   No collision-free claim is made for clearance around that corner.
5. Up80/release5 → S3588: car on the opposite road's crosswalk, above the median.
   Immediately normal save advanced1 → **S3589 DONE**.
6. Right60 without throttle/release5 → S3654: clockwise heading correction while
   coasting toward the north curb. Blue traffic car nearby.
7. Down20/release50 → S3724, with intermediate S3679 capture: short counter-input
   followed by observation. The installed readme documents Down as MOVE BACKWARDS,
   not handbrake. Blue car contact/sparks and money change are visible by S3724.
8. Released-input observation40 → S3764: residual displacement and blue car
   rotation remain visible. This does not establish a full stop. Normal save
   advanced1 → **S3765 DONE**; recovery recipes verified before ordinary Quit.

442 original advances, seven gameplay/observation choices, two saves and Quit
total ten choices. Both held and released key states were queried after advances.
No old entry/traffic-gap route was replayed; no guest writes, full dumps, WARP,
workers, second original, module/media copies or boxes were used.

## Normal checkpoints and recovery

Use the complete `node`, `cwd` and `args` arrays in each recovery JSON, preserving
all original arguments except the normal snapshot-load path.

| Checkpoint | Recovery JSON | SHA-256 |
|---|---|---|
| S3589 opposite road, before traffic contact | `opposite-road-recovery.json` | `783546f78aa287bed6ca58506e5a40606925d36aa46053e026ba1e11dd3d7c97` |
| S3765 final observation, traffic contact limitation | `road-turn-settled-recovery.json` | `79474f160dee46b6d66522a1629905b2d32a3984570e896625480e14790165f7` |

The second filename is operational, not proof of zero velocity. Each passed all23
chunk hashes/trailer, two-instance/4411-global/19-part metadata and canonical
fingerprint checks, without another restore. Prefer S3589 for further driving.

All three scopes Quit normally, supervisor/host exit0, both EOFs. All25 recorded
completed child PIDs were absent, board watcher stopped, and owned slot1 holder
closed. Minimum sampled /home free:1988603904 bytes. No incoming signal or
deadline/disk trigger occurred. Box ID/state/expiry/stop receipt are null.
Publication is documentation only; no code build was required. `result.json`
is written last after publication and release.
