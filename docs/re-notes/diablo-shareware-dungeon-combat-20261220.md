# Diablo Shareware: earned cathedral combat, 2026-12-20

Evidence: `scratch/runs/P1-diablo-dungeon-combat-20261220/`. Fresh public
`diablo_shareware`, ordinary browser input, published source
`00c68d91b95675ae6cf116b63f6a43c3a10edf22`. This is Windows 98 emulator
compatibility work: guest input and read-only state inspection concern the
emulated game. No guest edits, teleport, cheats, optimization or deployment.

## Runtime and route

All 163 compiler inputs match the reviewed published module
`03de806d6d2bba635143e4743d60dc81d9330968be7d373d261996b55b635f61`
(2,938,135 bytes). The existing Git source reader excludes foreign WIP;
all 118 served source/module hashes were independently checked. The original
`diablo_s.exe` SHA-256 is
`3a18ec0771def2ee8d536f9c097bc9abca42991637bcef3527e77042e62ede2a`.
Media paths/hashes, initial status and relevant binary diff are retained.
Final pulled main `3c946cac157e7ab703c12f8504e55d7ac8088ec5` has the same
163 compiler inputs and every served runtime file; intervening changes are
documentation. `publication-runtime-equivalence.json` records that check.

Headful Chrome uses X11, the normal Worker backend, Auto slice and app
defaults. Only the Chrome child's `DBUS_SESSION_BUS_ADDRESS` is omitted;
startup remains 15,000 ms. Both browser scopes take all three emulator locks.
The successful native scope runs 15:27:45–15:34:28 UTC. No prior browser
endpoint, save or snapshot is resumed.

The retained November route supplies the direction, but its batch numbers
are not browser timing. After Single Player → Warrior → GAL → OK, actual
read-only player tiles and reviewed pictures establish this route:

| Checkpoint | Player tile | Selected screenshot in `fresh-gameplay/browser-complete/` |
|---|---|---|
| Fresh Tristram | 75,68 | `browser-06-town.png` |
| North past cottages | 74,63; 66,61 | `browser-08-north.png`, `browser-10-northway.png` |
| Graveyard/cathedral approach | 31,35 | `browser-14-graveyard.png` |
| Cathedral door | 26,31 | `browser-15-cathedral-door.png` |
| Level 1 entrance stairs | 61,46 | `browser-16-enter-cathedral.png` |
| First room, automap says Level 1 | 62,53 | `browser-19-first-room.png`, `browser-20-map.png` |
| Two-skeleton encounter | 66,52 | `browser-22-east-room.png` |

The ordinary ground targets are recorded in `commands.jsonl`, with resulting
tile/audio/window states in the corresponding JSON files. After the initial
(600,120) target, northward targets include (290,30), (120,30), (140,60),
(400,40), and repeated (270,20). A long held click stopped at its destination
in this browser run; repeated ground clicks continued the walk. Clicking
(330,115) at the reviewed cathedral door enters Level 1, then (120,300)
and (500,250) move through its first room. These are earned scene transitions,
not an injected dungeon state.

## Combat and completed updates

Two skeletons are present before the sample and in its reviewed midpoint and
end pictures (`browser-23-first-combat-mid.png`, `browser-23-first-combat.png`).
Balanced Shift plus a held ordinary left button at (270,160) runs for the
12-second sample. Different sword poses show attack animation; the selected
enemy is labelled Skeleton. The life orb visibly drains: red-dominant pixels
in the same screenshot rectangle fall from 5,564 before combat to 1,606 at
the midpoint and 627 at the end. `life-orb-evidence.json` records that image
measurement; it is not a numeric guest-HP reading. No kill is claimed:
the tooltip still says Total kills: 0. A later ordinary potion/attack input
is retained separately and is outside the measurement.

The completion marker is **0x40ff5f**, after the update call returns, with
verifier 0 and host `presentCap:0`. No debugger count observer is enabled.
The established original target is **20 Hz / 50 ms**, as documented in
`diablo-shareware-performance-20261220.md`. Twenty bracketed dungeon readings
over 4.218 seconds give 84 completions and 4,200 ms deadline advance. Every
bracket permits the same exact relation:

`deadline(0x48f7e0) = 50 × completionCount + 244248`.

During combat, unbracketed reading order sometimes sees one additional
50-ms deadline boundary. All 12 raw readings have offset 244248 or 244298;
the first/last deadline difference is 11,500 ms. Raw counter/deadline rows
and the bracket intersection are retained, without adjusting observations.

| Measured quantity | Result |
|---|---:|
| Completed update returns, first to last reading | 229 |
| Actual first-to-last interval | 11.448150 s |
| Completed updates/s | **20.003232** |
| Approximately one-second bin updates/s, p10 / median / minimum | 19.593596 / 19.870050 / 19.365583 |
| Presentations over the same counter interval | 229 |
| Presentation interval, p10 / median | **44.830 / 49.580 ms** |
| Presentation interval, p90 / p99 / maximum | 56.605 / 65.720 / 67.745 ms |

Presentation intervals use 229 non-null-slot DirectDraw callbacks within
those same first/last reading bounds, giving 228 intervals. Slot-null duplicate
notifications are excluded; the HUD presentation-count delta independently
equals 229. `lib/frame-intervals.js` computes the quantiles. The complete raw
callback stream is retained in `sample-23-first-combat.json`. A selected
midpoint screenshot occurs inside the sample, so its diagnostic overhead is
included. The full callback span also remains recoverable; its p10/median
44.480/49.625 ms differs slightly from the precisely matched counter window.

This is actual Level 1 combat with two enemies at the native simulation
target on the shared ops host. It closes the town-only scene gap for this
encounter. It does not establish a larger-crowd stress result, physical display
FPS, quiet CPU, or a full-game performance guarantee. Presentation intervals
are not per-update execution-time quantiles.

## Audio, Quit, snapshot and closure

The AudioContext advances from town through dungeon/combat. The existing
master analyser later records 256 actual output samples: peak **0.158264**,
RMS **0.076455**, context running at 372.634 seconds. This proves generated
nonzero browser audio, not physical speaker quality.

Escape opens the ordinary game menu; visible Quit Diablo at (320,315)
produces **ExitProcess(0)** and Ready/no app Worker/windows, captured in
`browser-28-quit-zero.png`. Browser closure follows that guest exit. Native
receipt: exit 0, signal/termination null, no leaks; all 27 tracked PIDs are
absent and the private Chrome profile is deleted. Minimum free disk is
12,448,972,800 bytes, above 8 GiB. Emulator locks are released.

An earlier fresh scope is preserved separately at the run root. Escape was
sent after its logo had already reached the main menu, causing ordinary
menu ExitProcess(0). This is an input-route mistake, not an emulator blocker
or gameplay proof. That scope also has native exit 0, no leaks, all tracked
PIDs absent and profile removed; its endpoint was closed before the fresh
successful scope began. Optional absent `build-info.js` HTTP 500 and late
sliceDone diagnostics remain in both console records.

No dungeon WASNAP was saved: the existing browser host has no snapshot entry
point (`docs/snapshot.md`, Gaps). No refusal was relaxed or captured state
rewritten. Selected scene/input/counter/audio evidence is retained. The known
full-512 observer timeout was not retried. There is no completed fixed-work
original/record/replay batch here, so no perf-suite measurement or CPU median
was invented; that separate gap remains. No benchmark box was created:
box ID/state/expiry/stop receipt are all null.

Validation: scoped Git-source reader PASS; existing logical-frame observer
50/50 PASS; both scopes' served hashes, native receipts, absent tracked PIDs
and removed profiles PASS. Documentation-only change; no production fix or
code build is claimed.
