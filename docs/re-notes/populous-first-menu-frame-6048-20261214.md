# Populous first menu frame 6048 — 2026-12-14

**Goal unmet; zero originals and zero guest input.** The actual checked-PE CLI
gate reaches post-init center and a live DirectInput consumer, but the default
CLI publishes no menu frame. The prerequisite therefore fails. The original
is not admitted; no clock override, capture sweep or presenter repair is used.

This is Windows 98 emulator guest-input compatibility work. Read-only game
inspection solely learns emulator requirements, with no host input capture or
security research. Read with the game note and the 5976, 5992, 6004 and 6036
notes. Evidence: `scratch/runs/populous-first-menu-frame-20261214T6048/`.

The inspected mouse consumer accumulates relative axes while iterating records
at 0x4fbbe1..0x4fbd24. Button processing calls 0x4fc080 to copy the current
software coordinates at 0x4fbc3d and changes the button through 0x4fc010 at
0x4fbca9. Motion commits only after the record loop, through 0x4fbe30 at
0x4fbd68 and its semaphore gate. Thus a motion record preceding down in the
same GetDeviceData result does not establish that the button sees the moved
position. The controller requires a subsequent matched publication, the actual
target cursor and a consumed motion receipt before down. Up requires another
normal publication, a consumed down and the guest held state. No same-batch
down/up is admitted.

`tools/populous-menu-frame-controller.cjs` wraps only the caller's actual
renderer instance's maintained `observePresentationPublication` hook. It is
off by default and performs no renderer access when off. It accepts only the
same canonical 640x480 source/output canvas, reads three text-bearing ROIs,
and checks their exact RGBA hashes against caller-supplied pixels. At most64
ROI inspections and8 matched callbacks are allowed. A deferred host boundary
must prove no guest run is on the stack, the exact publication is still current,
and instance, state and ROI pixels are unchanged. Motion uses the observed
guest cursor to derive `(0,-97)` toward `(320,143)`. The ordinary renderer
handlers supply one gesture and one down/up pair. Only after an accepted
action can the caller save a PNG. Exact retirement restores the previous own
descriptor or inherited hook, preserving a foreign replacement. No presenter,
guest code, clock, service rate, or frozen5356 scope is changed.

The tracked test uses authored pixels only. Its unit controls cover the staged
three-event path, default/explicit off, premature initialization, nonmenu,
shifted geometry, stale publication/instance, foreign hook/replacement,
zero/64 caps and unsafe boundaries. These modeled receipts are unit evidence;
they do not qualify actual DirectInput consumption or authorize an original.
It also exports an independently authored checked-PE fixture: primary fixed100
initialization, signed-dimension centering, delayed GDI menu and cooperative
DirectInput consumer. Runtime evidence and final disposition follow below.

The canonical CLI's `LIVE_PRESENT` defaults to false. Node renderer
`scheduleRepaint()` defers composition; the CLI loop calls `presentDxIfDirty`
and `flushRepaint` only when that flag is true. Public PNG capture explicitly
publishes, which explains why a capture observer can see a menu without an
ordinary display-publication observer seeing it. Maintained `--live-present`
would change this diagnostic path. It has not been silently enabled under the
required default graphics configuration.

## Actual default-path prerequisite and stop

Code is LOCAL `1fb260bb42083dbc5e682b73ecc22fc7acfb0495`. Node24.18.1
PATH-locked full build, LoadPE caller gate and the focused authored unit controls
pass. The physical build includes foreign work and is not described as clean.
A fresh immutable committed-main compiler/module is independently pinned:
SHA256 `abc0e0bf8c2ae58e280703c3e775aee9cd3141d98892779a73cb98df04e05096`,
2,842,110 bytes. The tracked fixture is loaded by the actual canonical CLI with
checked LoadPE, default service5000/batch/memory/graphics/audio and cooperative
scheduling. It is not an eval-only simulation or a modified service clock.

The actual primary initialization trace is `[100,100,320,240]`. At phase2 the
mouse object/vtable, bounds and live cooperative consumer are authenticated;
its public TID is2, internal scheduler slot1. Over a bounded751ms normal host
idle window after observing phase2, publication sequence remains0. There are
zero candidate inspections, matches, relative gestures, downs, ups and DI
records. The actual GDI draw completes before phase2 in the authored code;
no display publication follows under the default CLI path. This establishes
the concrete presentation gap for this fixture/configuration, not permanent
absence of a game menu or an emulator API defect.

The gate uses owned port/PID/start/socket custody and exact stdout READY before
all36 commands:35 read-only snapshots and normal public quit. CLI
PID/start `2667577/108493652` runs14:34:57.365–14:35:05.846 UTC, exit0,
signalnull, both EOFs, no termination or leaked process. Both actual Workers
have observed termination exits and fulfilled terminate joins (code1), with
their event inventory retained. Caller hooks, API forwarding, main run/loader
facades and factories retire exactly. Weighted slot1 is released. Memory
lifetime is native process exit, not a browser Stop ACK.

The matching source view has one parent Git batch and zero Worker Git batches;
all385 archive payloads, extras0, archive SHA1
`abf9dcba52eac145ae5a893565ec0061c88b6210`,112 physical inputs and23Win98
oracles match before/after. Six output collisions spawn zero children; a
positive output control and both explicit recorder-environment omission
controls pass. The retained6036 and5992 seals and bounded gzip recoveries
verify. The personally reviewed5856 menu is a positive ROI control; retained
Loading/Bullfrog and world frames reject. No original media is copied or
modified and no snapshot/replay is run.

The initial compile fails before any guest because this task's launcher omits
the required recorder environment. Its closed native receipt is retained; a
fresh compile scope with explicit recorder environment passes. Two offline
validator failures expose the different inherited gzip-manifest schemas;
bounded schema-aware checks then pass without rewriting historical evidence.
An initial documentation patch has an unmatched context and changes no file.
A trailing blank-line warning in the tracked test is not a claimed whitespace
check pass. These authoring failures do not launch an original.

The immediate one strict-SSH normal pull stops on foreign `lib/host-imports.js`,
exit2; push is not attempted. The code and this review companion remain local.
No foreign repair, stash, reset, rebase or alternate publication occurs. A
finite board watcher starts only during final review; it does not supply
continuous earlier coordination evidence. Exact own paths remain isolated.
That watcher subsequently receives incoming SIGTERM at14:37:15.999, before
its deadline, and closes with both EOFs/no tracked leak. The receipt names
`supervisor SIGTERM` but sender/cause are UNKNOWN; no restart, endpoint reuse
or cause hunt occurs. A later stop-file write is not a normal-exit receipt.

An ordinary-input positive checked-PE path, original consumer/pressed-reset
lifetime, default-off real-guest architecture/count equality, original current
menu matching, balanced click, selection and next interactive frontend are
**unqualified**. The gate failure prohibits the one original. The optional
question about maintained `--live-present` receives no answer before this
scope stops, and no such override is applied. Diagnostic hooks/readbacks spend
host cost; ordinary pacing equivalence is not claimed. Historical5880 remains
unqualified; two late empty ledgers and four raw cache/MEMM exclusions remain
historical limits, not fresh equality results. CI, performance, Windows,
browser and audio correctness are untested. No remote box exists: box ID,
state, expiry, create/delete times, stop receipt and watchdog are all null.

Evidence uses exact Git/source pins, owned committed patches, relevant binary
diff, selected retained-frame references, native receipts and SHA/length seals;
`result.json` is written last. All parked/frozen/rejected scopes,6040 effects
and6044 decoder ownership, physicalzzz1a/zzz2 and `/tmp/tls5624-board-read.txt`
are untouched. No agents, Codex workers, Python, Wine, Telegram, Chrome,
remote execution, public deployment or Caesar run. Only6048 ownership is
released; this single-task worker stops at the failed prerequisite.
