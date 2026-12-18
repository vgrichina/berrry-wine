# Giants original Loading Giants boundary — 2026-12-18, support8072

**UNREADY.** This bounded investigation did not reach a player menu or a playable
world, establish responsive movement/attack, or identify a proven emulator defect
to fix. No production change, gameplay snapshot, WARP or performance measurement
was made. The concrete new finding is an archive-handle lifetime boundary before
the loader becomes API-silent; its underlying cause remains unresolved.

This work concerns Windows 98 emulator compatibility for the original demo.
Only emulator source, API traces and read-only emulator state were inspected;
no Giants disassembly, guest patch or Wine reference run was used. The existing
reflection-vector implementation was not reinvestigated. GetAttachedSurface
NOTFOUND is not used as causal evidence.

## Source and original media

Strict pull ran first, preserving peer WIP. The source pin was
`e0cb27cbed41026f88f371d0ac07a9df47989e9d`; its tracked compiler/host/runtime
code is identical to `4152cce28d61613c7016ef59574ac4d2845124d4`.
The existing canonical module was reused without copying:
`scratch/runs/deus-ex-cpu-8064-20261218/control.wasm`, SHA-256
`abfdc0b628e0760f934b660823da4d72ba866855bb1270f8104f2889dae8cd9d`.
The existing Git-source preload selected canonical tracked build/runtime inputs;
its owned-source set was empty. Read audits and the initial relevant binary diff
are retained. Unadopted FPU, 07d/07e, Delphi, replay and other peer WIP were excluded.

`fetch-fixture.js giants_demo --plan` reported **local-complete** by presence and
recorded sizes; that result is not native-installation proof. Independently,
before/after SHA-256 manifests confirm all 257 installed files, 127,348,896 bytes,
were unchanged. Original Bin/Stream layout and INI were preserved.

## Observed boundary

The default 1,000-block-budget run reached 35,000 batches and 47,035 loading
presents. T1 was in an audio event wait; T2 remained active, repeatedly sampled
at EIP `0x00544aa4`, yield zero, with about 46 million worker blocks. No held
critical section established a deadlock. The screen still said Loading Giants.
This differs from the earlier December 11 report of a loader exit; it is not
silently combined with that report.

Fresh, separately supervised diagnostics used the historical documented
100,000-block batch budget, with the service clock, rendering quality, original
registration and thread defaults unchanged. API traces reproduced this sequence:

1. T2 opens `Bin\\XX_EFX.gzp` as handle `0x70000043` and reads archive headers,
   including offsets `0x00311611`, `0x0031179b`, `0x00311925`.
2. Main-thread API #68482 calls `CloseHandle(0x70000043)` from return PC
   `0x0053eb85`; its raw EAX is one.
3. T2 subsequently calls `SetFilePointer(0,0x00311aaf,0,FILE_BEGIN)` and
   `ReadFile(0,...,16,...)`, then repeats with further header offsets.
   The host-result trace returns error six, ERROR_INVALID_HANDLE. The inspected
   filesystem bridge correctly rejects handle zero; suppressing CloseHandle or
   inventing successful reads would not be a justified compatibility fix.
4. By batch 80, T2's API count is 3,723 and no longer advances, while its block
   count grows. EIP is sampled at `0x00544f21` in the 100,000-budget scopes.
   The default-budget scope samples another boundary, `0x00544aa4`.

T2 brackets its archive reads with critical section `0x005e4148`; no main-thread
acquisition of that section appears around the close. This is a trace observation,
not proof of a broken critical-section implementation or guest cache policy.
The separate narrow clock trace shows `timeGetTime()` returning `0x00362bf8`
(3,550,200 ms, about 59 minutes) shortly before the close. Cache expiry, scheduling
and clock/capacity hypotheses remain unproven. No rate override was tried to
hide this boundary. Host-wrapper logs are immediate whereas API rows are buffered;
ordering claims above use API rows, not their mixed interleaving with host logs.

## Closure and evidence

Evidence is in `scratch/runs/giants-loading-8072-20261218/`. The narrow final
trace is `clock-boundary-logs/stdout.gz`, with `clock-close-boundary.txt` and
`clock-boundary-state-{75,80,100}.json`. `filebridge-logs/stdout.gz` provides
host-result errors. `scheduler-state-35000.json` and `scheduler-35000.png`
retain the default-budget boundary. Selected PNGs were visually inspected and
show only Loading Giants, never gameplay.

All five native scopes are closed, their tracked PIDs absent, both output pipes
at EOF and no leaks reported. The first controller failed after batch 10,000
because it sent unsupported action `status`. A separate targeted trace failed
at batch 120 on its 24 MiB raw-log cap. Both failures are retained; neither scope's
endpoint was reused. Scheduler, filebridge and final clock-boundary controllers
closed normally with quit acknowledgement and native exit zero. Process/controller
success does not mean game success.

This is a documentation-only negative result. No new code tests or locked full
build are claimed. The perf-suite entry is schema-valid preparation only and is
refused for measurement. See the [recovery recipe](../perf/recipes/giants_demo/loading-8072/README.md).
No bench box was created: box ID/state/expiry/stop receipt are all null.
