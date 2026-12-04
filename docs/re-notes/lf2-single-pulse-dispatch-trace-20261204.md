# LF2 single S pulse dispatch observation, 2026-12-04

**HOST DEQUEUE/FOCUS OBSERVED; NO DISPATCH ENTRY OBSERVATION IN THIS WINDOW.**
This is emulated Windows guest input compatibility for original LF2, never
real-user input capture. Evidence:
`scratch/runs/20261204-lf2-single-pulse-dispatch-trace/`.

One launch restored the exact retained `base.wasm` and `combat.wasnap` from
`20261204-lf2-current-contact-checkpoint/`. Base SHA-256:
`fda8874264be78d387d16968cc9c7408af4726bb223069d8295cccbca8288287`.
Container/module-twin/fingerprint and all 517 media pins passed. Unmodified
production restore accepted batch 1131, schema `e3e00e329920801b`, all 19
parts and their restored digests. All 811 pinned identities stayed unchanged.
The static CommonJS closure includes `test/main-timing-waits.js` and
`test/input-consumption-trace.js`; 152 actual compiler records / 137 unique
paths matched current-source pins. Acquisition differences and relevant binary
patches remain retained; no source overlay, guard bypass or substituted build.

The prior completed run's finite controller was reused with a living-fighter
visual gate only. Before PNG, eight released batches, opening PNG, ONE ordinary
S down, step2, S up, step2, released PNG, step2, final PNG, quit completed:
11 commands / 11 matching successful ACKs, 14 guest batches, 1131–1145.
The full opening 800×600 image showed upright P2 and Com with nonempty HUD
bars; review accepted at +22.840s. No contact/damage/facing gate or repeat.
Key ACKs prove queueing; subsequent step ACKs prove completed guest work.

The exact retained input boundary is:

```
[check_input] msg=0x100 wParam=0x53 lParam=0x1f0001 packed=0x530100
[check_input_hwnd] keyboard → focus 0x10001
[check_input] msg=0x101 wParam=0x53 lParam=0xc01f0001 packed=0x530101
[check_input_hwnd] keyboard → focus 0x10001
```

Trace dequeue IDs 1/2 observed renderer events at batches 1139/1141,
guestMs 227800/228200, lastGuestTick 227612/228012. Both raw hwnd values
were `0x0`; their focus and routed hwnd were `0x10001`. Full trace fields
are preserved in `input-observations.txt`, JSON and original stdout.
There were **zero `[dispatch-input]` records**, and no trace-limit suppression.
Dispatch MSG hwnd/message/wParam/lParam are therefore unavailable, not zero.
Absence means only no observation in this bounded main-CLI trace window.
Schedule-to-renderer and dequeue-to-dispatch correlation remain **unavailable**.
Even a DispatchMessageA/W entry would not establish wndproc completion,
loaded S binding, polling consumption or attack proof; those remain UNKNOWN.

PNG/key/quit ACKs met 2s bounds, all step2 ACKs met 4s; opening step8 met
its fixed 12s bound. Quit ACK at +23.212s followed release and released steps.
Active CLI 60s / independent supervisor 110s / cleanup 120s were not extended.
Owner exec session 55480 was kept alive and joined with exit0. Actual child
849220 and supervisor849207 exited0; stdin finish/close, stdout/stderr end/close
and supervisor exit/close were recorded. First terminal event retired the
endpoint; no stale stdin writes or cleanup commands followed.

One weighted slot (slot1, 512MiB cooperative frozen stdin) was released;
owned PID absence and slot reacquisition passed. Supervisor sampled minimum
free disk 10,091,827,200 bytes, above 6GiB. Four selected PNGs and exact ACK,
command, lifecycle, source/media/module and native receipts are retained.
No runtime proof is inferred from captured poses. Only this note is published;
no source/tests/build changes, probes, memory edits, disassembly, Wine, browser,
perf, Boat, workers, media copies/deletion or second launch. Foreign/prior
evidence is preserved. Box ID/state/expiry/create/stop receipt: null.
`result.json` is written last after publication and cleanup; ownership released.
