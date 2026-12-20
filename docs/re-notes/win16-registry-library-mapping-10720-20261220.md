# Initial NE registry library mapping, 2026-12-20, task10720

Windows98 emulator compatibility, without guest modification. Initial static
imports can now consume a separately sourced NE library in both hosts.
Original Dare setup/runtime/game execution remains **UNRUN**. The registration
is a source/schema preparation result, not a successful original setup claim.

## Mapping contract

The existing `files[]` manifest is sufficient: an object explicitly mounting
`C:\WINDOWS\SYSTEM\<name>.DLL` declares that app's system-library fallback.
No bare filename, unrelated guest directory, filesystem scan or global source
search participates. No new registry field, runtime stub, copied DLL or
combined publisher package is introduced.

`lib/dll-loader.js:win16LibraryMappings` validates the declarations. Optional,
streamed/lazy, conflicting-source and conflicting-size declarations fail.
Only a selected mapping reads/fetches its source; unavailable sources fail.
`validateWin16Library` checks MZ/NE bounds, the library flag, resident module
name and ordinal0, plus declared size. Wrong-name/non-library/non-NE bytes
cannot stand in for a dependency. The existing actual WAT loader still parses,
relocates, resolves exports, loads libraries and queues initializers; no
success is invented by the new code.

CLI order is unchanged siblings, then explicit `--win16-lib`, then registry
fallback. The real initial read callback consumes the declaration before the
later VFS mount. Browser shell forwards `app.files` into `loadExe`; the host
passes that launch's files directly to `_loadWin16Dlls`. It probes siblings
in candidate order, then fetches an explicit declaration. Newly fetched
DLL imports join the queue, so recursive static imports are available before
the synchronous local or Worker loader runs. The per-app byte map is reset
even on a PE launch; declarations are local variables, not cached app state.
Guest-drive BYOM sibling discovery remains supported. Dynamic VFS staging and
the PE DLL route retain their existing mechanisms.

## Actual proof

`test/test-win16-registry-library-mapping.js` builds authored NE bytes in RAM.
The real executable contains a relocated imported FAR call; FIRST imports
SECOND; SECOND returns a literal AX value consumed and stored by the EXE.
It executes the actual extracted CLI call and read callback, browser method,
and Worker command against real WAT exports/memory. Only file access/fetch is
mocked. The Worker command executes in a VM on the actual instance, not a
spawned thread. Unexpected guest API/service host imports throw; only loader
diagnostics and void process/thread-start notifications are accepted.

`--baseline` uses real host sources from pinned Git predecessor
`aec78a900e4a098c8d1aff74d17742e124d7c2e9` in RAM: separately
declared initial imports trap independently in CLI, browser and Worker command
paths; each original-sibling positive control executes. The final24 cases
cover recursive/mixed-case imports, actual export results, original sibling
precedence, explicit CLI library precedence, unchanged no-mapping fail-fast,
missing/ambiguous/wrong-name mappings and repeated browser host loads with a
fresh execution instance. Additional controls reject wrong sizes, non-NE and
non-library inputs, check dynamic resident lookup, and execute authored PE32
code after both real host paths ignore invalid NE declarations.

`--faults` independently reproduces six intended failures: remove initial
mapping from CLI or browser (actual unreachable traps), retain another app's
byte map (missing expected trap), put mapping before CLI sibling, put mapping
before explicit CLI library, or put mapping before browser sibling (literal
export-result mismatches). These are production-source mutations in RAM,
with no replacement loader or argument-only acceptance proxy.

Final full-source RAM compilation and actual24-case execution PASS in both
modes: normal module SHA256
`38da595db4da722bdc1c5c3847b4fdfaabf9da32ebdc3cf646ed0322225d8420`,
compatibility module SHA256
`fc2c81067d511d9797d98ec06894f28267b2c6981c125378732c919c76af9384`.
No persistent module was written. These hashes identify this check, including
concurrent source changes, not a published build.

## Dare preparation and retained controls

Explicit ADOPT ALL55 released DAREREG10708 FINAL12:56:28 preceded apps/spec
edits. Only original `SBSETUP.EXE` is registered, with its33 original
companions and separate genuine Microsoft VBRUN100. All34 originals and
runtime package/mirror/member pins were reverified read-only in RAM; the
runtime's actual NE resident identity also passes the new validator. No
original executable or runtime was executed, no downloads or media writes.
The whole ZIP/runtime provenance and terms in10708 remain authoritative.

Removing just the new setup entry restores the exact actual Deadlock10688
apps source SHA256
`c9157267e6165d4d866eb859369205c0307c0fbbf726a4b2d5cb11118032b4c0`.
Prior descriptors, labels, full manifests and reviews remain intact. The
independent unregistered `proposal()` contract and all197 fault controls
remain; the test additionally checks exactly one setup registration and no
desktop entry. No prior review or census policy is weakened. The new actual
dated producer review anchors host.js, browser-shell.js, dll-loader.js and
apps.js to their actual predecessors and retains ownership pending.

Node24 focused checks PASS:197 Dare faults, all17 predecessor app specs
(including DOS32), file policy, size stamping and actual QuakeII HTTP/
loadFiles/VFS stale-size refusal, VFS seeding, dynamic selected-module path
staging,18 loader-retirement controls, protected closure, production497
boundary census and producer mutations, anchored review chain/refusals,
revision14, reconciliation14 and repaired legacy shadow controls. No-Python,
tracked-test scratch-dependency and actual unit-tier discovery are checked.

All52 inherited paths outside the intentional apps/spec/blocker-note edits
match their actual pre-edit session SHA256 inventory. Removing this task's
review yields exactly four own changed-producer diagnostics; the actual
Deadlock apps anchor passes and a deliberately stale Bang anchor is refused.
Exact Git base, relevant binary diffs, full new-file patches and path hashes
are retained in the RAM-roundtripped session capsule
`FINAL10720_PATCH_BROTLI_BASE64`; inherited10708 recovery remains intact.
No run directory or result.json was allocated below the known disk floor.

Known below1.5GB floor: RAM tests/tiny text only. Required Node24 locked
`WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh`,
commit/pull/push and publication remain **UNRUN**. Adopted and new work is
uncommitted WIP. No capacity poll, run-directory/result allocation, persistent
module/source view, original setup/game, media write, cleanup, reservation
change, Python, Wine, worker, box, CPU lever or deployment. Box id/state/
expiry/stop receipt are null. Original notes/media/maps, holds/donors/recovery
records, UT proofs and pending Windows oracles remain preserved. PTVIS10716
and all other foreign WIP remain unadopted.
