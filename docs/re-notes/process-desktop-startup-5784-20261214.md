# Authored ProcessDesktop startup diagnostic, 5784

The 5776 canonical authoring preload performs a complete synchronous Git
inventory read in **every** inherited Worker before its entry module executes.
That work exceeded the unchanged 3000 ms desktop readiness deadline in the
bounded Node-only reproduction. No product desktop protocol fault was observed.

Evidence: `scratch/runs/process-desktop-startup-20261214T5784/`, with
`result.json` written last. No original game, PE, browser, Wine or remote box
was launched. This is guest desktop initialization compatibility work for the
Windows 98 emulator, with no host input/hooks or security target.

The test uses `ProcessDesktop` directly, one owning authority and two related
clients, an empty directory query, distinct process identities, foreground
service, namespace state and actual retirement. The maintained ordinary path
passes. Canonical LOCAL `4878be079e3484468302364adf1280799b769627` supplies
the same desktop SHA-256
`0fdf2c8be551a4461d06cef23d89715d92903e845826168d9c0f82f014ea023f`.
Physical main also has those desktop bytes; other physical WIP is excluded
from the canonical source view. The build separately tests the physical tree.

The exact retained `executed-pins.cjs` and `git-view.cjs` bytes and their
metadata were relocated into this task's evidence directory. Their hashes
match 5776. This prevents their exit receipts from writing into another
owner's evidence. The extra test-only preload records scalar module and
Worker phases; no timeout, observer, role or source pin is removed. Paths,
main entry (`-e` calls the authored fixture), opt-in observation directory,
and the added diagnostic preload differ from the original CLI. NODE_OPTIONS
is absent in the authored case; the original command receipt did not record
its value. The original source inventory and canonical Worker observer are
preserved. Neither the original EXE nor WASM module is read by this fixture.

`primary-canonical/trace/` shows authority Worker 1 entering the inherited
Git batch before the main constructor throws ETIMEDOUT. The batch contains
142,819,403 bytes. The parent preload's batch took about 5.66 seconds; the
authority was still in its own synchronous batch at the fixed timeout. It
never reached the desktop entry or authority-ready notification. Main then
requested termination, observed exit 1 and joined terminate. Exit 1 here is
not evidence of an earlier uncaught authority error. The initial hypothesis
that the authority failed before readiness is therefore unproven for 5776.

`tools/worker-git-inventory.cjs` is an opt-in checked authoring helper. The
parent reads Git once, validates framing and every SHA-256, and publishes
shared packed bytes through Node's inherited environment data. Each Worker
checks the same framing and hashes before the existing GitVFS decoder uses
them. Missing Worker inventory fails closed rather than launching Git.
The helper changes no global fs, module loader, Worker constructor, desktop
transport, readiness timeout, namespace, snapshot policy or guest memory.
The shared inventory lasts for its authoring process, independently of guest
memory and desktop lifetime. It is not installed into ordinary product imports.

The retained fixed wrapper replaces only its bulk read with:

```js
const stream = require(checkedHelperPath).readPinnedGitBatch({
  root, commit: pin.commit, files, maxBuffer: 180e6
});
```

It also checks the helper source hash before loading it. The existing
GitVFS compilation and per-blob pin checks remain. `wrapper-own-hunk.patch`
records the complete change. `fixed-canonical/` passes with three actual
Worker exits and terminate joins, one authority, two sessions and no nested
Git batch. `reversion-canonical/` restores exactly the original wrapper bytes
with the **same final fixture and inventory pins**, reproduces ETIMEDOUT,
and closes its authority and socket directory. No maintained existing
producer file was edited, so no whole-file callback review anchor changed.

The tracked test also checks ordinary imports, a controlled missing Worker
entry, inherited inventory without Worker Git, absent inventory, corrupt
shared bytes, duplicate entries and invalid paths. The controlled missing
entry retains actual MODULE_NOT_FOUND after the synchronous ETIMEDOUT; the
parent event loop cannot deliver Worker error callbacks while Atomics.wait
is active. This negative validates the observer and does not classify 5776.

Two authoring failures are retained. The first probe used one file as both
preload and main, so Node's module cache prevented the fixture body from
running; its exit 0 is invalid as startup evidence. The initial corrected
probe awaited Worker joins but checked socket removal before asynchronous
observation close completed. The final fixture awaits the actual production
close promises; no sleep or protocol timing change was introduced. Both
early scopes closed, and their evidence is not reclassified as passing.
Final review also made the small inventory-control result promise reject an
actual Worker exit before its message, including watchdog termination. The
final fixed/reverted wrapper pair was each run once with that identical final
fixture hash; the focused startup check and locked build were repeated after
this test-only correction.

Validation: 13 focused commands passed: the new startup fixture; ordinary
desktop integration; constructor retirement; startup bounds; observation;
observer stall; foreground query; native-owned-command 5768; snapshot codec;
snapshot refusal allowlist; failure cleanup; CLI retirement ordering; native
process-tree routing/state. The desktop integration check uses its existing
authored WAT harness; it is separate from the Node-only primary diagnostic.
The misspelled initial failure-cleanup test path was recorded NOT_FOUND and
the existing `test/test-failure-cleanup.js` was then run. No PE-based CLI,
public-parent or caller test was added to this bounded task. Node 24.22.1 PATH
and `flock /tmp/wine-build.lock bash tools/build.sh` passed. Native receipts
retain actual root PID/start, exit, both EOF and tracked-scope closure.
Worker traces cover the primary diagnostic, not a complete census inside
all pre-existing focused tests; native process discovery is sampled.

5776 still has no Worker-local preload trace or retained Worker error.
Its same inherited wrapper and timing are consistent with this reproduced
precondition, but an exact historical attribution remains UNKNOWN. No
original runtime fix, clean canonical emulator module, Windows parity, CI,
performance result or Outwars recovery is claimed. The 5776 module
`7e13f829…`, local source baseline and current physical build remain distinct.
All five retained Windows 98 oracle sets are unchanged. No remote Boat box
was created (id/state/expiry/stop receipt/watchdog are all null).
