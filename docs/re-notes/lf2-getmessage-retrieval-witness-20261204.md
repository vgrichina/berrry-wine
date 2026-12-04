# LF2 GetMessage retrieval witness, 2026-12-04

**Retrieval remains UNKNOWN. The prerequisite guard stopped before game launch.**
This task concerns original LF2's emulated Windows input API compatibility
within Wine Assembly. Evidence is retained in
`scratch/runs/20261204-lf2-getmessage-retrieval-witness/`.

Static admission verified all 517 original local media pins, the original EXE,
the retained checkpoint1131 container, schema, 19 parts, execution fingerprint,
and the exact base/module twin. Base SHA-256 is
`fda8874264be78d387d16968cc9c7408af4726bb223069d8295cccbca8288287`;
checkpoint SHA-256 is
`d5b7c833d6b0c20e2bca5e0f3a9c8ad84a1ce6196d7fbf8abc287c73a9eced09`.
The retained module imports `host.log` and `host.log_api_exit`, and exports
the existing `set_api_log`, `get_eax`, `get_esp`, and `get_image_base` used by
the CLI trace. An initial static diagnostic used the wrong export name
`set_api_log_off`; inspecting the production caller corrected that diagnostic
to `set_api_log`. Neither diagnostic launched the guest.

The latest successful finite controller was reused in the owned run directory:
released8, one S down/step2/up/step2/step2/quit, with the same PNG and living
fighter review gate and per-command deadlines. Only existing
`--trace-api=GetMessageA --trace-from=1138 --trace-to=1145` was added beside
the existing host input trace. Maximum batch was tightened to 1145; active
60s, independent supervisor80s and cleanup90s bounded the proposed scope.
Its terminal-receipt/pipe liveness gates were preserved.

At **2026-12-04T06:25:42.521Z**, the controller's final identity check failed
on `lib/filesystem.js`, before acquiring an emulator slot or spawning a
supervisor/guest. Admission expected SHA-256
`9c6f7986d58c797bd4d91b4eba981210f39ca9c9eae921fae7bbb70af0ed1991`;
the live file was
`e243d5f9895b3b68e995ca98324adf7211ef562c7d96109ebbb662c22a70c52b`.
The board identifies concurrent CreateDirectory work owning this file.
`lifecycle.ndjson` preserves the exact assertion and stack. This is a changed
runtime prerequisite, not evidence of an LF2 regression. Per the assigned
stop rule, admission was not refreshed and the controller was not retried.

There was **no restore, no pulse, no new host edge or guest output record**.
The [previous host observation](lf2-single-pulse-dispatch-trace-20261204.md)
remains the last observed boundary: S down/up dequeued at batches1139/1141,
routed to focus hwnd0x10001, with no dispatch entry observed. Those records
are explicitly historical and retained separately as such in this evidence.
No GetMessageA exit with caller return0x4392da, positive EAX and output MSG
`{hwnd:0x10001,message:0x100,wParam:0x53,lParam:0x1f0001}` was collected.
Even that exact witness would establish retrieval/removal only; loaded
binding, wndproc completion, action sampling and attack remain UNKNOWN.

Only this independent note is committed. No production/source/test edit,
build, new probe, media fetch/copy, forced snapshot compatibility, browser,
benchmark, Wine reference, worker or Boat box was used. No emulator slot was
acquired because the prerequisite assertion precedes acquisition; no owned
runtime child or endpoint exists to clean up. Free disk exceeded6GiB.
Box ID/state/expiry/create/stop receipt are all null. Evidence checks and
strict SSH immediate pull/push publication precede `result.json`, written
last; ownership is released and this single task stops.
