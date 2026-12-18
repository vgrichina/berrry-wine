# Settlers III original demo: browser installation progress, 2026-12-18

The original bootstrap reaches its normal setup wizard in the browser without a clock override or emulator change. The earlier [CLI Error 112 deadline](settlers3-error112-8144-20261218.md) remains a CLI result, not evidence that the browser cannot install this demo. Normal browser installation progresses through Welcome and destination selection and launches the original graphics converter and game. The game then traps before gameplay; a completed installation, responsive tutorial, normal game Quit and performance corpus remain unproved.

Evidence: scratch/runs/coordinator-settlers3-browser-20261218T1613Z/. This is private Windows 98 emulator compatibility work on the unchanged original demo. No guest patch, trial bypass, timer suppression, registry success value or system dependency substitution was used. No public assets or desktop/deploy-list changes were made.

## Actual original route

All 81 original extracted files (57,854,015 bytes) were reused and their SHA-256/lengths checked before and after the run. The archive identity remains SHA-256 f7a2c2cc25d81cf712e628597114afebf4e3a988d4f5b8d89cd6cb17bbd4f3f4. Source mounts are C:\ with unchanged SETUP.EXE and working directory C:\. A runtime-only local candidate entry supplies exact URLs/VFS paths; app.json and source-assets.json retain it. DESKTOP_APPS and production registration are untouched.

Headful Chrome 151.0.7922.108 uses the normal page launch with Threads enabled, Auto slice and other default settings. A local isolated server serves canonical Git de4239a8c JavaScript, excluding unrelated worktree changes through the existing Git-backed read view. Its explicit WASM route serves retained Myst fixed3.wasm (SHA-2565220d223a6de48abcc85f67b5872d4ac1947369965a7deceae0657ec7296f5ed); de4239a8c changes only documentation after that module's 9d5e75ab5 source. Input events use the browser's actual mouse route and are recorded as trusted. No CLI CPU-service or app-specific capacity setting was added. This is a compatibility result, not a browser performance measurement.

The launch starts the unchanged NE bootstrap and the real decompressed InstallShield child. At 16:11:28 the original child presents an Information dialog saying DirectX 6.0 is required. Ordinary OK continues to the Welcome wizard; the notice did not itself prevent installation. No DirectX version value was injected and no claim is made that every DirectX 6 API is implemented.

Normal Welcome Next opens Choose Destination Location with C:\BlueByte\Settlers3Demo\. Accepting that destination proceeds to copy/launch activity. At 16:12:27–28, the trace records launching C:\bluebyte\settlers3demo\fileconverter.exe and queuing/starting C:\bluebyte\settlers3demo\s3demo.exe from the caller's filesystem. The converter shows its original window, titled Siedler3 GFX-File converter. These are original process launches from setup, not direct execution of unpacked source to skip installation. No final Finish/registry/output inventory or durable installed-prefix export was captured.

## Next actual fault and limits

At 16:12:29 the guest worker reports unreachable at EIP 0x7b1f38, previousEIP 0x7b1f38, ESP 0x074fffd8, EAX 0xb7754920, EBX/EBP 0x007b1000, ECX 0x1a75, EDX 0x4bad8c10 and ESI/EDI 0x7b8932. The original s3Demo.exe has image base 0x400000 and entry RVA 0x3b1000. Static file bytes at the fault location decode as packed-looking instructions; they do not prove the actual live bytes or instruction that faulted. Runtime unpacking, interpreter handling and other causes remain unproved. Do not prescribe an instruction fix, disable protection, swallow the trap or treat static bytes as a live memory dump. Original-binary tracing here serves only emulator compatibility.

The monitor sees the stopped current guest and closes the browser. Native exit is 1 with no tracked leaks, all 26 tracked PIDs are absent, the temporary profile is removed and both weighted slots are released. The guard sampled a minimum 1,675,616,256 free bytes and did not fire. Guest-level normal Quit and complete Worker retirement joins were not observed; closing the browser after the fault does not establish those. Source assets remain unchanged. No installed state was exported, no failed endpoint is reused, and no snapshot or CPU claim follows.

## Recovery and next work

Use the retained browser.cjs/supervise.cjs/source-view.cjs and app.json as recovery source for a new bounded scope with new output names. Reuse the original extracted files without another download or expansion. Normal visible route: Launch, original DirectX notice OK, Welcome Next, destination Next. Diagnose the live game fault while preserving the original installer/converter flow and recording actual runtime bytes before retirement. The old CLI deadline has not been repaired and need not be worked around to reproduce this browser route.

[Performance preparation](../perf/recipes/settlers3_demo/browser-20261218/README.md) remains UNREADY. This result prompted a fresh MechCommander normal-browser task because its original installer exhibited the same CLI deadline; no MechCommander browser success is inferred from this run. Telegram milestone settlers3-normal-browser-20261218 is delivered. No bench box was created.
