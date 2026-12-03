# Snapshot session structural identity review — 2026-12-03

One CPU-light review of published `db02a8ce67202b55bf622b877984462d7ee245b7`.
Evidence: `scratch/runs/20261203-snapshot-session-preflight-identity-code-review/`.
This is Windows 98 emulator snapshot compatibility engineering. Only tiny
authored sessions, real Memory/Global objects and production JavaScript run;
no original game, emulator route, browser, Worker or child process executes.

## Finding: unknown DIGS identities escape preflight (P2, fixed)

`preflight` checked that every registered part had a digest, but accepted
additional digest identities. Later, `restoreFrom` enumerated **all** saved
digest keys. An unknown key necessarily differed from the current digest map;
the diagnostic then called `registry.get(id).save` on an absent part.

`review.cjs` loads the immutable published session source directly from Git
into a Node module with its actual production dependencies. It saves batch 7
through the production saver, adds just `DIGS.ghost = "extra"` to that valid
container through the production format writer, and restores it. The same
control uses an own `constructor` digest key. Both refuse with
`Cannot read properties of undefined (reading 'save')` **after** `beforeMemory`
and host restoration: memory byte 91, mutable global 23, host value 37, and
`loadedMeta()` non-null. `before.json` asserts and records these observations.
This is a digest/registered-part identity mismatch, not malformed part payload
contents, a callback failure or a rollback requirement.

The fix checks every own DIGS key against the registry before any restore
hook. Together with the existing required-key checks this makes the digest
identity set equal the registered part set. It preserves the parsed digest
object and existing digest-value verification. `after.json` asserts both
controls now refuse with no callbacks, zeroed memory/global/host state, and
null `loadedMeta()`. Maintained regressions also cover an own `__proto__`
key, using computed properties so it survives JSON serialization.

## Other reviewed boundaries

- Required META/MEMM/GLOB/DIGS cardinality is by tag. Their IDs are deliberately
  informational; changing a singleton ID alone still restores correctly.
- HOST uses a Map of exact string IDs, checks duplicates and the complete
  registered set, decodes all parts and checks versions before restoring any.
  The resulting parsed HOST objects reach registry restore without reparsing.
- WRKR IDs must equal `String(descriptor.slot)`, where the slot is a positive
  safe integer; duplicate descriptors and string aliases refuse before hooks.
  The actual backend creates and retrieves links in Maps keyed by numeric slot.
- TREE and optional TFIL use the same exact descriptor tag identity that
  `process-tree.restore` searches. Missing, unmatched and duplicate identities
  refuse. Production CLI child descriptions write string hexadecimal PID tags.
- Registry, session, process-tree, run-wiring, ThreadManager's cooperative
  instance hook, GuestThreadHost's saver/create/adopt methods and the three
  transient preflight coverage entries were read. No other concrete defect
  or rejection of ordinary saver output was demonstrated.

The maintained suite retains valid minimal saver, Worker/tree with optional
files, local sends without Workers, restore-at-start recovery and cooperative
instance controls. The authored review additionally restores an untouched
production save and the informational-singleton-ID variant on both versions.
The review does not repeat codec framing/decompression work. Arbitrary
payload schemas, callback rollback, unavailable backends and recursive child
restoration remain outside this structural fix.

## Validation and recovery

- `node --test test/test-snapshot-session-preflight.cjs`: 41 TAP tests pass
  (40 subcases and their parent), including three new early-refusal cases.
- `node test/test-snapshot-codec.js`: existing codec/registry controls pass.
- `node --test test/test-snapshot-control-config.cjs`: both controls pass.
- Full ordinary `flock /tmp/wine-build.lock bash tools/build.sh`: see the
  retained `build.log` and final `result.json` for exit status.

Only session preflight, its maintained test and this note are changed. The
prior author's explicit 02:09:43 UTC RELEASE was verified before claiming
source ownership. Foreign gameplay WIP is preserved. Recovery uses the pinned
Git source, retained own patch and authored script/inputs; no source archive
or game media is copied. The review script refreshes its small fixture files
on each invocation; before/after observations and its assertions are retained.
Publication, artifact hashes and free disk are recorded in `result.json`,
written last. No box was created: ID/state/expiry/create/delete/stop receipt
are all null. No delegation, replay, benchmark, download, deployment or
automatic-review rejection/retry occurred.
