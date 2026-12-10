# Heroes III observed media identity and file-only recovery

Run: `scratch/runs/heroes3-observed-media-identity-contract-and-recovery-20261210T2596/`.
Maintained contract fix: `35f59f8a4`. This task concerns Windows 98 emulator
compatibility recovery from retained sealed2297 evidence. No guest, captures,
CPU replay, boxes, workers, archived-box contacts or state/queue edits occur.

The erroneous2580 receipt was produced by `prepare2580.cjs`, which copied
2556's `identity.json` as text and applied the global replacement `728` → `696`
for the remaining-batch field. That replacement also changed `1728` inside
the MSS32.DLL SHA to `1696`. Applying that replacement to the retained parent
identity reproduces the complete erroneous receipt SHA exactly. Neither old
helper was executed. Its original receipt bytes, SHA declarations and producer
source remain unchanged.

The invalid `$.media[2]` declaration is328704bytes and
`09e2dec3d1e996571fb2c95e5de393410d486f1696c86473b550282edd83588c`.
The actual DLL, parent map and installed-input plan independently agree on
328704bytes and
`09e2dec3d1e996571fb2c95e5de393410d486f1728c86473b550282edd83588c`.
The old observation is **invalid**, not repaired or newly verified.

`recovery-document-builder.cjs` now admits an explicit
`observed-media-receipt-v1` contract: the complete original receipt pin,
explanation, fixed caveat and all authoritative media pins are required.
Only that exact receipt's validated `media` array is observational; every
other dependency inside it remains strict. All media paths must have unique,
complete authoritative coverage, and those actual bytes are validated normally.
Every conflicting observation is reported using typed declaration fields,
without presenting its erroneous SHA as another runtime pin. A bare
`observedAfterRun` flag never changes closure semantics.

The prearchive custody seal has a separate explicit
`immutable-evidence-leaf-v1` contract with its complete original byte pin and
explanation. Its historical run-directory listing includes closed failures,
protected histories and disposable transports; it is not the installed runtime
manifest. Its declarations remain literal diagnostic evidence. The2154 input
inventory, all1942 parent pins, frozen419 runtime, actual media and all110
permanent origins are required independently. Ordinary conflicting pins still
fail, including references elsewhere to a contracted media input. Existing
diagnostic and historical-transport semantics are unchanged.

Static discovery across the historical graph found67 observed receipts and
one conflicting observation. The contracted current whole-reference audit
then checked2174 declared paths/113107 references/26 observed receipts, with
that same single conflict, no ordinary conflicts and no missing dependencies.
The first incomplete static audit and its source/diagnostic are retained;
its untyped traversal into historical custody listings was not retried.
No old closed integration or restoration helper was edited or executed.

Seven focused Node24.22.1 checks and the locked build pass. Fixtures cover
multiple conflicts in both traversal orders, complete authority coverage,
ordinary input conflicts, non-media dependencies, malformed contracts,
receipt tampering, role registration timing, atomic generation coherence,
arbitrary cwd, hostile paths, exact restoration, and the private read-only
staged loader. Tests use synthetic inputs rather than retained run paths.

The ONE NEW file-only integration passed. NEWunique2596 atomically selected
`v1-proved-sealed2297` only after executable candidate recovery and the full
staged proof passed. Its2357 required files include every1942 parent pin with
identical origins, all986 original pins,721 installed inputs,988 recoverable
objects and all110 verified permanent origins. The102 ordinary tar containers
and8 evidence gzip archives remain **VERIFIED**; the separate53 historical
container-byte declarations remain **UNVERIFIED**. No ordinary input was
dropped. The new reviewed `restore2596.cjs` uses retained recipe data; closed
restoration helpers are evidence only and must never be executed.

Both44-segment chains were inspected from the stage, including all88 endpoints
per phase: full512MiB memory hashes including zero pages,8 instances, all4469
live global words against4468 canonical saved globals plus separate depth0,
19 HOST parts/23 chunks, all joins/crossings/input coverage/publication pixels,
genuine canonical and layer copies, and exact heldmouse1/input queues. The
retained actual eight native closures remain0/null/no leaks; no guest or native
replay ran here. Each chain remains49 genuine publications/522120 crossings/
13878504 abstract guest milliseconds. Selected metadata bytes and next index44,
OWN2297..2305,696b/87segments remaining per phase were checked without a guest.
The executable selected-generation verifier also validates the complete strict
closure. The redundant owned stage is removed only after these proofs.

Original selected unique2556/sealed2265, all3507 protected files, all167 final2592
files (3677 unique protected paths in this task), all48 final2588/all1940
final2580, and every closed source/diagnostic remain unchanged. Frozen419/
source3c265875b/canonicalad3073dd/twin4841/map0004/Node24.22.1 and actual queues
are unchanged. No release, drain, redraw, state edits or weakened checks.

Prepared136 publications/five USER windows/source abstract-clock caveats/
40 diagnostic FAIL/prior watchdog GAP are unchanged. This establishes exact
file-only recoverability, not restored live authority or new performance.
Full2993/native5d8+5SM/corpus completion remain incomplete. New box id, state,
expiry and stop receipt are null; prior bx_q8gc5f8x remains archived per retained
stop_877af6493aae4c36 with no contact. Publication and final preservation receipts
are recorded in the run's `result.json`, written last before release/STOP.
