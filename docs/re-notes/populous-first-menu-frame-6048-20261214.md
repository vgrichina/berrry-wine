# Populous first menu frame 6048 — 2026-12-14

New Game selection is not qualified. The opt-in controller and authored unit
controls are prepared; the original is prohibited until the actual checked-PE
CLI gate qualifies presentation, guest consumption and a changed frontend.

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
