# NSIS StartMenu causal investigation 8848 — 2026-12-19

**Diagnosis failed; no emulator repair or genuine installer progress was
achieved.** The one permitted fresh Rival Ball diagnostic was stopped during
installer loading after its run-local API observer threw in Chromium during
verification. The final named capture shows unpacking at 26%, before Welcome.
It produced zero valid API entry/return records. No first missing or wrong
guest API, owning guest thread, or callback/lifetime defect was established.
This is an instrumentation failure, not another reproduction of the Start
Menu page and not evidence that LoadLibrary failed.

Evidence: `scratch/runs/nsis-startmenu-api-cause-8848-20261219/`.
Prior observations remain in [Rival Ball 8824](rival-ball-installed-first-board-8824-20261219.md)
and [DX-Ball 2 8816](dxball2-installed-first-board-8816-20261219.md).
Their real-Windows reference requests TG6230/TG6228 remain pending; this task
received no Windows result.

## Public source and production review

The upstream review used **NSIS 3.01**, tag `v301`, commit
`6bfeb7c879212a7c91cc467a26e54de20f7e46f7` from NSIS-Dev/nsis.
`upstream-pins.json` records exact downloaded file sizes and SHA-256 values.
This version was chosen as an explicit review reference, not identified as
the proprietary package's plugin version. Package DLL/source equivalence is
**UNKNOWN**. No proprietary installer code/data or extracted DLL bytes were
examined, disassembled, dumped or analyzed.

The public [installer integration, `exec.c`](https://github.com/NSIS-Dev/nsis/blob/6bfeb7c879212a7c91cc467a26e54de20f7e46f7/Source/exehead/exec.c)
loads plugins through `LoadLibraryEx(..., NULL, LOAD_WITH_ALTERED_SEARCH_PATH)`
when it does not reuse an existing module, resolves their export with
`NSISGetProcAddress`, and calls the plugin with NSIS's parameters. This source
establishes a useful observation boundary, not that the genuine package
executed or failed that call.

The public [StartMenu implementation](https://github.com/NSIS-Dev/nsis/blob/6bfeb7c879212a7c91cc467a26e54de20f7e46f7/Contrib/StartMenu/StartMenu.c)
gets parent control 1018 and creates a modeless child dialog during `Init`.
It replaces the parent's dialog procedure at `DWLP_DLGPROC`, retaining the
previous procedure. `Show` pumps messages until the child receives the
plugin's completion notification, then destroys the child and restores the
previous procedure. Its parent callback chains through `CallWindowProc` and
posts completion only when the prior callback permits navigation. The public
[MUI2 integration](https://github.com/NSIS-Dev/nsis/blob/6bfeb7c879212a7c91cc467a26e54de20f7e46f7/Contrib/Modern%20UI%202/Pages/StartMenu.nsh)
uses `Init` followed by `Show`. None of these source observations identifies
which stage the genuine package reached.

Microsoft documents [module loading and failure results](https://learn.microsoft.com/en-us/windows/win32/api/libloaderapi/nf-libloaderapi-loadlibraryexa),
[modeless creation and WM_INITDIALOG](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-createdialogparama),
[dialog-procedure replacement](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowlonga),
and [CallWindowProc chaining/results](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-callwindowproca).
These are public API contracts, not a native Windows 98 execution oracle.

Maintained production review covered `host.js` API-name forwarding and
`log_api_exit`, `lib/guest-rpc.js` owning-Worker argument capture,
`lib/worker-imports.js` API logging, and the loader/GetProcAddress and
SetWindowLong dialog-procedure paths in `src/09a0-handlers-base.wat` and
`src/09a-handlers1-user.wat`. Existing code has relevant loader and dialog
branches; source inspection alone proves neither their correctness nor their
causal involvement here. No production source changed. Guest input/messages
in this work implement emulated Windows 98 APIs, not real input capture or
security research.

## Exact diagnostic and failure

Main was pulled first. The pinned canonical source was
`121f9bc86bdd788df7ed4e932ec8996dadee8a0d`. All **163** retained 8824 compiler
inputs, current canonical map, compiler/build fingerprints, facts and wasm
verified under `/tmp/wine-build.lock` with Node **24.18.1**. The unchanged
retained wasm SHA-256 is
`5d2418d167cefbd06523f3e5efd500bbcb7e7aac11738f244a87ed782f81596b`.
No new full build was run or claimed. Canonical Git source reads excluded
foreign host, GDI, fold, compiler and FPU work. Parent verification helpers
were not invoked and parent diagnostics were not rewritten.

The original retained installer was read-only:
`scratch/runs/rival-ball-demo-8800-20261219/Rival Ball Demo Install.exe`,
**6,144,240 bytes**, SHA-256
`451bd58080e4afa7e08fb02116cfd8d303777c3271864e6a876706228d01f5cf`.
Only this original was mounted, with its normal Downloads working directory.
No extracted launch, silent switches, seeded configuration/registry, forced
return, settings change, installer bypass, Wine or public deployment occurred.
No installer navigation or default-selection changes occurred before closure.

Before launch, the existing browser API trace was armed for loader, dialog,
message, thread and file APIs. A run-local extension to the existing
`lib/guest-rpc.js` logging hooks added owning TID, sequence, EAX and yield at
handler exit. This was **diagnostic instrumentation**, not canonical production
source or a repair. `rpc-observer.json` specifies the exact transformation and
canonical/served hashes; the served hash was checked against the HTTP receipt.
Handler exit with a nonzero yield was not intended to certify API completion.

The run-local page observer passed a SharedArrayBuffer-backed view directly
to `TextDecoder.decode`. Chromium rejected it with
`TypeError: The provided ArrayBufferView value must not be shared.`
The maintained main-page formatter already copies its view before decoding;
the new wrapper omitted that copy. Node's decoder accepts this operation,
so the earlier Node syntax check did not validate the Chromium constraint.
No browser control test preceded the original: this was a worker error.
The retained log contains **7,230** observer exceptions and **zero** valid
`[nsis-api]` records. Do not reuse this observer as a working diagnostic.

The scope was stopped on discovery. There was no live observer repair,
closed-endpoint contact, second diagnostic, corrected original or game run.
The later board suggestion to allow another diagnostic was not used because
the task's explicit one-diagnostic limit remained binding. No API stub,
guard weakening, version lie or speculative compatibility patch was made.

## Closure and exact remaining request

Admission: **01:51:27.542 UTC**, **2,036,133,888 bytes** free and
**5,280,316 KiB** available RAM. The fresh queue had one absolute 600-second
deadline. All three existing emulator locks were acquired ascending and
nonblocking because disk was below 2.2 GB. Native supervision retained the
1.75 GB runtime guard and 1.5 GB owner floor; sampled minimum was
**1,981,652,992 bytes**, with no guard trigger. Chrome used explicit
`/opt/google/chrome/chrome`, a new disk-backed profile and threaded execution.

Native exit0/no leaks and normal Chrome exit0/drained streams are closure
results, **not diagnostic success**. The guest required forced retirement;
its memory was released. All **29** tracked/receiver PIDs were absent, lock
holders exited, and the temporary profile was removed. The scope closed at
**01:52:07.870 UTC**. No foreign cleanup or frozen-asset change occurred.

**The first failing guest API is still UNKNOWN.** The exact first observation
requested from a real Windows VM is the original package's
`LoadLibraryExA/W(<temporary path>\\startmenu.dll, NULL, 8)` entry/return and
owning thread, if called, followed by `GetProcAddress` and the normal default
Start Menu page. If loading/resolution succeeds, capture public
`CreateDialogParamA/W` / `WM_INITDIALOG`,
`SetWindowLongA/W(parent, DWL_DLGPROC, callback)`, `CallWindowProcA/W` and
navigation-message entry/return/lifetime through Install/Finish/shortcut.
Record an absent call as absent, not a failed call; do not dump guest memory,
code or proprietary DLL bytes. Prefer Windows 98; report the actual OS.
This refines the existing TG6228/TG6230 request and does not assert that these
are the genuine package's failing APIs.

Default installation, Finish, shortcut, offline board, paddle/launch/ball
return, brick/score consequence and normal Quit remain **UNTESTED**.
No public-x86 baseline-FAIL/fixed-PASS pair exists because no API mismatch or
repair was established. Performance is **UNREADY**, with one preparation and
zero measurement windows. No benchmark box was created: box ID, state, expiry
and stop receipt are all null. `audit.cjs` checks closure, source/module/package
pins, the actual observed instrumentation hash and the failed-trace counts;
it is not a functional emulator acceptance test. Evidence is sealed with
`result.json` last after documentation publication and Telegram delivery.
