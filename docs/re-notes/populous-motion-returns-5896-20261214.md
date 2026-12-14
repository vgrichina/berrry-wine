# Populous motion returns 5896: original withheld at return-observer gate

**Cause remains unknown. Zero original launches and zero calibration moves.**
The bounded authored prerequisite established a concrete tracing gap: a parked
`WaitForSingleObject(handle,5)` emits `log_api_exit` **before** its eventual
result and stdcall stack cleanup. Its eventual timeout emits no second API-exit
callback. An early EAX of zero must not be interpreted as a successful wait.
This is an observation limitation, not an emulator semaphore/scheduler defect.

This task concerns Windows 98 emulator guest DirectInput/semaphore compatibility.
Original-binary inspection was read-only and solely to identify emulator
requirements; no security research, real-host input capture or exploit work.
No original media, installer, configuration, save or agreement was changed.
Evidence: `scratch/runs/populous-motion-returns-20261214T5896/`.

## Existing capabilities and exact missing seam

Inspection covered the required workflow/tracing/messages/CLI/lifecycle notes,
5884's exact EXE/layout analysis and 5880's actual cursor evidence. Main
`test/run.js` installs an EAX-reading `log_api_exit`. The cooperative setup
installs the separate worker API logger; its `coop:N`/scheduler slot is not
itself a guest TID. `get_current_thread_id()` supplies the latter.
`--trace-api-mem` reads entry arguments, `--trace-at` samples main run boundaries,
and `log_eip` observes block entries. None alone observes an interior store.

The existing passive `tools/jig-owning-api-observer.js` pairs dispatch entries
and exits on a pinned owning instance and explicitly rejects yielded handlers.
The new task helper reuses it, copying actual TID, saved return PC, EAX,
entry/exit ESP, EBP, setup arguments and completed DI count/output scalars.
At most ten 16-byte DI records are copied before caller rewrite. It installs
no hooks by default, adds no WAT or production source change, reads no clocks,
and makes no guest writes, calls, pauses, extra yields or snapshot exceptions.
It caps its copies at 256 rows/64 KiB, with the underlying observer's stricter
128-total/24-per-API limits and explicit loss/error reporting. Hook retirement
restores only its own exact wrappers; replacement hooks are preserved.

The final parked result is applied by the existing
`ThreadManager.resolveWait` / `_completeWait`, which clears yield and stores
EAX/ESP/EIP outside `log_api_exit`. These functions were inspected and used by
the authored driver, not edited or wrapped. The active 5888 allocator/schema
work and every foreign hunk were preserved. The existing committed-return
ring was also inspected: it is selected-target, eight-record transfer evidence,
does not copy DI output, and is not qualified here for scheduler completion
or coordinate stores. No new VM-return/store seam was implemented or qualified.

## Authored evidence

The generated PE contains no original game code. It uses public
`DirectInputCreateA`, the system mouse GUID, COM CreateDevice, the seven-object
relative 16-byte mouse format, NULL/background-nonexclusive cooperative flags
10, event notification, buffer-size property 32 and Acquire. A normal authored
CALL/RET supplies the driver input checkpoint. The driver seeds two guest DI
ring words there; the observer only reads. Public GetDeviceData requests ten
16-byte records. The same fixture creates a real production ThreadManager
semaphore with initial/max count 1, waits twice for 5 ms, stores each returned
result in guest memory and closes its handles/releases its COM objects.

The final successful test observed:

| Observation | Result |
| --- | --- |
| DI creation/setup/Acquire/read | Completed handlers, EAX 0, actual guest TID 1 |
| DI output | Count 2; `(offset 0, data +16)`, `(offset 4, data -16)` |
| First semaphore wait | Completed handler, EAX 0, ESP popped by 12 |
| Second handler-exit callback | EAX **0**, yield **1**, ESP **unchanged** |
| Ordinary finite timeout resolution | Final result **258 / 0x102**, ESP +12 |
| Callback at that actual completion | **None**; observer snapshot unchanged |
| Guest continuation | Stored first result 0, second 258; ExitProcess(37) |

The deterministic driver clock and ordinary scheduler completion are fixture
machinery, not observer clock reads or forced game behavior. On/off runs have
identical full 512 MiB memory SHA-256, all exported public globals, CPU register
values, API call counts and guest result/once fields. Scalar controls separately
cover actual-TID selection (9 versus a context label), transient-buffer copying,
caller rewrite, caps, disabled import identity, duplicate close and preservation
of a foreign replacement hook. This establishes only these authored paths,
not actual cooperative game-thread, original writer or Windows behavior.

Three initial finite authored assertions failed before readiness: the first
driver omitted entry/stack initialization; after that correction it still
omitted the CLI's `init_dx_com_thunks` startup step. A third diagnostic retained
EIP 0/API count 1 and identified the missing vtable initialization. Those failed
process scopes are retained and closed; there was no trap, unknown signal,
deadline, custody loss or original launch. The corrected test and its final
idempotent-cleanup verification passed. No failure was relabeled as game evidence.

## Disposition and limits

The helper always reports `originalEligible:false`: it is a bounded handler
probe, **not** a qualified complete return/branch observer. No original was
launched to consume the single authorized diagnostic opportunity with this
known missing channel. No calibration, click, gameplay, retry or retained5880
replay occurred. No immutable original runtime/module/media admission claim is
made. The authored module is the physical locked-build artifact, containing
foreign WIP; source pins and relevant diffs identify that limit.

Still missing for the **same original event**: actual mouse-instance readiness
and device identity; completed read/count/records; re-Acquire order; the final
5ms semaphore result; coordinate commit and any matching setter overwrite.
Exact writer branches remain unavailable with this probe. Successful DI output
plus an early zero wait EAX would **not** establish gate success, and failed
legitimate waits alone would **not** establish a scheduler defect. A separately
qualified final-return and writer observation seam remains the prerequisite.
No independent API defect, causal fix/reversion or real Windows contract was
established. Historical 5880's two empty late-event ledgers remain limitations.

Validation: scalar and actual-module authored controls, checked-load-PE caller
scan and Node 24 PATH locked full build. Native supervision/EOF/PID retirement
receipts, first failures and bounded gzip logs are retained. The fixtures use
one weighted slot each; no guest Workers or endpoints were created. Memory
release evidence is process exit; there is no browser/audio/render ACK claim.
No performance, CI, clean-module, Windows parity or gameplay claim. No remote
box: ID/state/expiry/stop receipt/watchdog all null.
