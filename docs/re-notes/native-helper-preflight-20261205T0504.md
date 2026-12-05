# Native supervision helper preflight: run-local omission

Evidence: `scratch/runs/native-helper-preflight-20261205T0504/`.

The Quake II 0454 qualification gap is a concrete run-local inventory omission,
not a demonstrated defect in a reusable recovery implementation. Its
`scratch/runs/quake2-progress-20261205T0454/prepare.cjs` reconstructs an inherited
229-file guest-host inventory, then separately checks exactly one hard-coded
native file, `tools/native-supervise.cjs`. That last check does not traverse
imports. The supervisor imports `./native-proc.cjs`, which imports extensionless
`../lib/cli-child-observation`. The latter was already in the guest inventory;
native-proc was not. The later postflight check cannot qualify either earlier
guest retrospectively. Leave the 0454 limitation and all its evidence intact.

The actual reusable physical-Node preflight available in this checkout is
`preflightNodeCommands` in `tools/gltron-qualified-run-loader.cjs`. It traverses
literal relative imports recursively with Node resolution, including extensionless
imports, syntax-checks sources without executing them, and returns SHA-256 pins.
It checks supplied expected hashes and refuses missing dependencies. It is an
inventory/hash preflight, **not** a Git recovery checker or source freezer.
Computed imports need explicit `dependencies`; changes to dependency loading need
fresh review. No such computed import is present in this supervisor closure.

This function is currently foreign uncommitted WIP. It was neither edited nor
adopted in this task. Evidence retains its exact binary diff against
`104b6eaa1bb6c131bf93655e897e1c09cbb1cb73`, and independently reconstructed
the loader in memory from that Git base plus diff, matching SHA-256
`80b23e34ac5e85bfb995f3457f62fd0535d4585cc23871be408f42692a44feeb`.
Do not assume the function exists at an arbitrary clean main revision.

## Safe recipe for the next separately authorized guest

1. Retain the actual Node argv, executable pin, launch HEAD and existing guest
   host recovery inventory. Preserve all qualified/open inputs. Include the
   preflight implementation itself in the recovery inputs (Git base plus exact
   diff if dirty). Use the pinned implementation above or review a later version.
2. Before launching any supervisor/guest, call `preflightNodeCommands` with the
   actual supervisor argv and script index. Include separately spawned JS
   controllers as additional commands and any computed imports as explicit
   dependencies. For the ordinary CLI supervisor, the basic descriptor is:

   ```js
   const command = {
     argv: [process.execPath, require('node:path').resolve('tools/native-supervise.cjs'),
       /* actual supervisor arguments, --, actual guest argv */],
     scriptIndex: 1
   };
   const audit = preflightNodeCommands([command]);
   ```

3. Merge **every** `audit.files` row into the recovery inventory, not just the
   argv script. The current native closure is exactly these three files:

   - `tools/native-supervise.cjs`
   - `tools/native-proc.cjs`
   - `lib/cli-child-observation.js`

   For each clean tracked file, record a full Git base SHA, prove its binary
   diff against that base is empty, reconstruct with `git show BASE:PATH`, and
   compare reconstructed and current byte hashes to the audit pin. For dirty
   or new files, retain the exact binary diff/new-file patch and independently
   reconstruct and hash it before launch; otherwise refuse launch. Do not edit
   the shared tree to perform recovery. Keep existing guest-host recovery too.
4. Persist the complete recovery proof before starting the process. Immediately
   before each launch repeat preflight with the saved pins as `expected`, and
   require exactly the same file set as well as matching hashes. A new dependency
   changes the set even if old hashes match. Refuse on drift or missing recovery.
   Keep the shared-source mutation limitation explicit: checking physical files
   does not freeze them for a later Node read. A postflight check is additional
   evidence, never a replacement for this prelaunch gate.

## Offline validation and limits

Run-local `check.cjs` calls the actual reusable preflight and compares its result
with the actual CommonJS load graph obtained by requiring supervisor exports
only. The `require.main` guard prevents CLI execution; no supervision operation,
game, emulator, browser, box or worker was launched. All three native files are
clean and independently Git-recovered with matching hashes, recorded in
`proof.json`. Wrong expected native-proc hash and missing explicit dependency
both reject. Loader Git-plus-diff recovery also passes. No reusable defect was
found requiring a production code change; only this note is committed. A locked
build is not required for this documentation-only result and was not run.

The first offline invocation stopped at its whole-reservation headroom assertion
before helper qualification; a later offline check passed after free space
recovered (6,193,582,080 bytes at admission, 6,193,577,984 after). This is not a
failed guest/runtime retry. The assigned 0504 whole reservation remains unchanged
at 158,649,223 bytes, floor 6,000,000,000 bytes, task cap 3,000,000 bytes including
final metadata. No retained inputs were removed or archived. No automatic review
rejection occurred. Box ID/state/expiry/stop receipt are all null.
