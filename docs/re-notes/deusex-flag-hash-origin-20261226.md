# Deus Ex original XFlag hash origin, 2026-12-26

The authenticated original constructor and insertion routines compute their hashes separately. This establishes a more precise observation boundary, not an emulator defect or a shutdown repair. The predecessor's two asynchronous zero-hash observations and one natural post-FindFlag EAX=0 observation do not establish an original writer, a coherent snapshot or a paired call trace.

This work implements Windows 98 emulator compatibility for the original game. Original guest disassembly, input and memory tracing do not capture real-user input or investigate security protections.

## Authenticated original path

The source media are the installed demo's `extension.dll` (SHA-256 `0a0185105e75210455054304a62370da480fe4d21e78f4fc46fd8eedcaaceac1`) and `core.dll` (`2de35e0b4cf498e3587c76c0d0d332e5c29e1915986a79fa1521d8124a4c6167`). The local analysis independently verifies these against predecessor pinned media, actual HTTP receipts, loader messages and owning module rows. Evidence is in ignored `scratch/runs/P1-P2-deusex-flag-hash-origin-20261226/`.

Addresses below are preferred original image addresses. In the predecessor, Extension loaded at `11a00000`, Core at `10bca000`. The saved Core return decimal `281125065` is runtime **`10c1a0c9`**, mapping to original **`101500c9`**, immediately after the ConditionalDestroy virtual call at `101500c6`. The earlier `10c1fcc9` transcription is incorrect.

* Constructor `10023730` initializes the FName at flag+28, calculates the uppercase UTF-16 CRC using Core's imported GCRCTable, and stores ECX into flag+2c at `100237dd`. It initializes owner+30 and next+34 to zero, then optionally calls AddFlag, returning at `10023804`.
* AddFlag `10023b00` calls FindName `10024e40`. FindName independently calculates a name CRC and selects its bucket using the low six bits. Insertion `10023b6c..10023b76` links the flag and sets owner; it never stores the flag hash.
* The default XFlag constructor `1001a370` does not initialize fields +28..+3c. The copy constructor and assignment operator copy the hash at `1001a3ae` and `1001a3f8` respectively.
* XFlagBase Destroy `100239d0` invokes Core UObject::Destroy first, then drains 64 buckets through RemoveFlag. RemoveFlag `10023a60` uses FindFlag `10024f30`, which selects the bucket from the flag's stored hash. Successful removal clears owner and next, not hash. Its failed lookup leaves the bucket head unchanged, explaining the observed repeated destruction path without identifying its cause.
* UObject::Destroy `1014fce0` invokes ExitProperties `10152500`, which walks class properties and calls virtual DestroyValue using each property's offset. Actual property identity, object identity and destination are needed before attributing any field clearing to this path.

Therefore a stored zero hash and insertion bucket 43 could disagree already at construction, or a later write could change the hash or relevant identity. Neither is inferred from asynchronous predecessor samples.

## Bounded observation

Commit `07feb95f3` adds an opt-in wrapper around the Worker's existing log_eip hook. Three authenticated original block-entry sites capture constructor CRC/return caller, AddFlag entry/return caller, and insertion link/bucket plus the flag's scalar fields. It is restricted to the current owning main endpoint, nonce, module generation, original size/preferred base/instruction signatures, at most 16 records and 60000 ms. Whole-file authentication comes from the caller's pinned original media; instruction signatures alone are not whole-file authentication.

The observation writes no guest memory, registers or guest clocks and calls no guest function. Its diagnostic disarm settles only at queued owning boundaries with no callback reservation, frame or root send. Retirement bypass invalidates without export access. A closed observation with pending disarm still refuses snapshots. Captured scalar copies are synchronous for this CPU's hook; other CPU writes and allocation reuse are not excluded. They are not a complete writer history or a paired-call trace.

A follow-up one-line correction in `d6558cbcc` allows the original constructor's optional null owner. Focused checks passed: 23 new controls including actual queued await/fence expiry, existing wait-reservation checks, 25 retirement checks, snapshot refusal allowlist and ownership census mutation checks. The new `test/test-deusex-flag-origin.js` is discovered in the unit tier. The final normal locked FULL, including the null-owner correction, passed. Earlier FULL refusals for the Worker ownership hash and a synthetic test address coinciding with a declared region were corrected; their raw logs are retained.

## Actual original and limits

ROOT's distinct refreshed handoff authenticated published `d6558cbcc`, sole-worker admission, current module/source/media identities, eight guardians and all seven leases. The original ran through the exact qualified `whole.cjs` real-TTY/native-supervise wrapper. The fresh client persisted the exact nonce/identity probe before Boot. Preflight authenticated the retained clean module `bbcd84bf64beb8938bb338f92c37cae93d3d3dea3dca1046f6166e2ea301fa9e`; held foreign compiler WIP was not used for this runtime.

**The producer observation missed.** Arm succeeded at 01:15:22.658 UTC against current Extension `11a00000`, row 9, generation 1, owning endpoint 1. Its deadline was 01:16:22.658. The ordinary mouse click did not select Training. I then navigated Load Game → Settings → Training with balanced keyboard pulses, but accepted Training after the observation deadline. The raw status and close responses both report `closed: true`, `reason: deadline`, `failed: false`, `pendingStop: false`, **zero records**. This confirms bounded disarm, not a constructor/caller/writer observation. There was no rearm, extended window or second original.

Training subsequently rendered its hall and HUD. W800 movement made the door and wall emblem larger in the selected before/after screenshots. Audio advanced with nonzero samples, including Training time 150.19 → 172.92 → 192.45 seconds. The first exit confirmation canceled exit after my left-arrow navigation. Reopening it and accepting the bright default Yes removed the game window. Automatic getters and the performance poll were already closed before confirmation.

Both complete input/host censuses were saved before assertions. The actual `client.finish()` submitted final handler `ctl-68`, which rejected `retained alias capability: wasm`; the client submission receipt is not a successful finish receipt. At the final census there were no game windows, but guest state and aliases remained retained. This is a failure of the observed ordinary-retirement acceptance boundary; it does not prove a specific infinite loop or reproduce the prior flag mismatch. The current owning CPU sample and all eight finite flag-field probes were outside authenticated Extension; zero flag words and no post-FindFlag return were available. No nearest-module or guessed-object interpretation was used.

## Necessary next observation

Use the published observer unchanged. First personally inspect the current menu with **Training highlighted** through the established keyboard route. Then, inside one narrowly qualified named browser operation, arm the owning trace, persist the complete raw arm response and immediately submit a balanced ordinary Enter pulse. Avoid a model round trip or mouse-selection experiment during the 60-second window. Keep the existing nonce, module generation, identity, retirement, source/module/media, resource and terminal safeguards. ROOT queued that separate fresh scope; this task did not allocate or contact it.

The required evidence remains: natural constructor CRC/return caller and AddFlag entry/insertion records with the same flag/name/object identity. If the stored hash already differs from the recomputed insertion bucket, observe the constructor CRC operands/table entries next. If initial hashes agree, a last-writer observation for the known reciprocal object through ConditionalDestroy is necessary. A zero-record window supports neither branch. Allocation reuse and other CPU writes remain outside the current scalar-copy guarantee.

## Closure and evidence

Actual outer tool 37354 exited 1; native exit 1 reported `leaked: false`; client joined 0; controller joined SIGKILL. The corrected whole wrapper retained actual parent close receipts for launch exit 1 and watchdog exit 0, plus complete fsynced/gunzip-verified stdout/stderr EOF. The whole success Boolean remains false. **Chrome's own close/join receipt is unavailable**: failure cleanup logged `close-unknown`, and the controller's five-second kill deadline expired while Chrome's close path could require ten seconds of grace plus escalation. Chrome and every other recorded runtime PID are independently absent; that is resource-closure evidence, not a fabricated Chrome parent-join receipt.

The offline closure audit verified 245 recorded PIDs absent, all seven leases simultaneously reacquired and released, temporary workspace absent, 7,845 frozen source identities, 135 actual source reads, 316 HTTP receipts, 110 media pins, 167 compiler plus eight frontend identities, all 62 frozen caller scripts and the exact held foreign binary diff. Controller, whole and telemetry gzip streams were decoded and verified. SOURCEFREEZE/runtime ownership was released at 01:22:04 UTC. No failed endpoint was contacted afterward.

Raw evidence and recovery recipes are retained in the ignored run directory. The source archive is Git; owned code commits are `07feb95f3` and `d6558cbcc`, each immediately published with strict pull/push after focused checks and normal locked FULL. No behavioral repair, guest state/clock edit, forcedQuit, performance credit, deployment, worker or test box was created. Box ID/state/expiry/stop receipt are all null.
