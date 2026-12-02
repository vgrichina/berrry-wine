# Caesar III sampled-release diagnostic, 2026-12-02

**Inconclusive: the sole fresh route closed before the cancellation boundary.**
The controller's inherited 30-second command-ACK timer expired during
`step 720`, after the last acknowledged batch 3070. It requested SIGTERM;
the CLI performed orderly shutdown at batch 3640. This is a controller deadline
failure, not a diagnosed emulator defect. No second route or gesture was tried.

This task is Windows 98 emulator compatibility engineering. Read-only original
instruction inspection and emulated input only determine what the emulator must
implement. It follows the [static consumer chain](caesar3-right-button-consumer-static-20261202.md)
and [documented ordinary route](caesar3-sidebar-cancel-house-panel-20261202.md).
Evidence: `scratch/runs/20261202-caesar3-sampled-release-diagnostic/`.

## Observed versus unknown

The original title → Start New Game → default governor → assignment → city-entry
inputs used the predecessor's exact `request-1.json`, with balanced ordinary
left-button slices. There were 37 commands and 36 replies; the final city-entry
step had no ACK. The planned single sidebar `rclick:780:550` was **never sent**.
No capture command executed: before and final captures are unavailable, so no
image was personally reviewed and no new city/housing observation is claimed.

The single trace was delayed until batch **4590**, limit **8**. It emitted
**zero samples**, because shutdown preceded that boundary. Whole-route counter
readouts were down `0x416519=0`, up `0x416508=0`, reset `0x408230=0`.
These are observer readouts, not proof of zero guest execution. No inference
from cooperative observer silence is made. Held state, previous held state,
down/release edges, left-button priority, mode, action, gate, and reset at the
intended gesture are all **UNKNOWN**. The latest red-preview cause remains
**UNKNOWN**; the static message-held → sampled release → reset chain is neither
confirmed nor disproved by this run. No gameplay acceptance gate is added.

## Exact identity and invocation

Original `test/binaries/candidates/caesar-3-demo/installed/c3.exe` remained
**1,343,488 bytes**, SHA-256
`d7c73f21d3837b1fc465a6035f4fea6ab5a7eddf62907c72c4dd076a5193d236`.
At batch 1, existing read-only `dump-mem` captured actual loaded instructions at
`0x4aada1:154`, `0x416508:37`, and `0x408230:131`; all 322 bytes matched the
original PE at the same VAs. `loaded-instructions.json` retains bytes/hashes;
resolved counter addresses agree. Compatibility patches were disabled.

A fresh ordinary `bash tools/build.sh` passed under `/tmp/wine-build.lock`.
The documented full-lock fallback retained that lock through all child closure
and postflight; no source-read lease was claimed. Build source HEAD was
`0906ba60ae8eb351a8a0d94b9e84cfdc453f9f70`, with binary diff and untracked
source patches retained. Strict verification passed for **152** compiler inputs
and the retained module/facts pair before launch and after closure:

- Module: `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
- Facts: `2c2708c214fec9eafe9dcc72bb39d31ab010aa690060f2dbc6b8553aa10fed25`.
- All **4,264** inventoried dependency files and **114** original media hashes
  matched postflight. One unrelated tool changed during the prebuild inventory
  interval; `provenance.json` records it. No route-interval drift occurred.

Outer command:
`flock -w 600 /tmp/wine-build.lock node scratch/runs/20261202-caesar3-sampled-release-diagnostic/locked.cjs`.
The native supervisor invoked `slot.cjs`, which acquired weighted slot **1**
and launched `controller.cjs`. Its exact CLI vector is retained in `command.json`:

```text
node test/run.js --app=caesar3_demo --screen=800x600 --batch-size=50000
 --control-stdin --frozen --max-seconds=240 --max-batches=5000
 --quiet-api --quiet-blocks --no-close --repaint-every=1000000 --no-build
 --wasm=scratch/runs/20261202-caesar3-sampled-release-diagnostic/current.wasm
 --trace-at=exe+0x4aada1 --trace-at-start-batch=4590 --trace-at-limit=8
 --trace-at-dump=0x580a06:2,0x580a07:1,0x57eda1:1,0x580b21:1,0x57ebb0:1,0x580e14:1,0x57eadc:1,0x57eae8:1,0x580b7c:1,0x5287d4:4,0x8689f8:4
 --count=exe+0x416519,exe+0x416508,exe+0x408230
 --input=1:dump-mem:0x4aada1:154,1:dump-mem:0x416508:37,1:dump-mem:0x408230:131
 --clock=batch --tick-ms-per-batch=200
```

Environment: `WA_SKIP_EXE_COMPAT_PATCHES=1`, Node v20.20.2, cooperative threads.
No snapshot, browser, replay, download, guest write, forced call, gesture variant,
hittest/toolbar/input-filter/clipboard diagnostic, rejected-action retry, code/test/
TODOS/media edit, worker, performance measurement, or box was used.

## Actual closure

CLI PID **2595325** closed **0**, no signal, with both stdout/stderr EOF after
handling SIGTERM. Explicit quit, quit ACK and explicit stdin END were **not
achieved**: the inherited controller error branch terminated and awaited the
child instead. The failure was preserved: controller/flock **1**, native scope
**1**, locked wrapper **1**, outer build-lock flock **1**. CLI exit 0 does not
turn the route into success. Native custody reported no leaks or forced cleanup;
all four tracked route PIDs, watcher PID and both build-lock wrapper PIDs were
absent. The board watcher was terminated and joined, the disk poller joined,
and slot/build locks released. No failed/closed scope was contacted again.

The 270-second native deadline and 280-second cleanup bound did not trigger.
Sampled free-disk minimum was **8,432,701,440 bytes**, above 6 GB; new evidence
is below 100 MB. No screenshots existed to retain. The unique tested module,
facts, commands, full logs, source recovery patches and lifecycle receipts are
retained; `result.json` is written last. Box ID/state/expiry/create/delete/stop
receipt are all null. Only this note is published; the worker then releases
ownership and stops.
