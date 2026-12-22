# Dune 2000 registered data-CUE inheritance

Current follow-up, 2026-12-22: the registered caller, context library and
authored regression are published together after five focused media suites
and the normal full locked Node 24 build pass. Evidence:
`scratch/runs/P0-dune-cue-publish-20261222/`. The earlier failed original scope
remains closed, and no new original Dune runtime is claimed. Historical
uncommitted/sync/admission statuses below describe their dated attempts.

The demonstrated registered-launcher ownership gap is fixed in source and
covered by authored fixtures. The fix is tested WIP, **not committed or pushed**:
the initial and final strict pulls both refused to overwrite held
`src/07d-uop-engine.wat` / `src/07e-uop-compiler.wat` changes.

Evidence: `scratch/runs/P4-dune2000-registered-cd-inheritance-20261221/`.
This is Windows 98 emulator filesystem/process compatibility. No original game,
emulator, snapshot load, production capture, benchmark or full-disc recovery ran.
The failed original launcher run remains closed; there is no new claim about
the DAT child, menu, gameplay, sound, input, normal Quit or release readiness.

## Cause and change

The previous original run reached `CreateProcessA` at batch 0, then failed
`readonly media drive has no source ownership: d` before creating the child.
The registered `ASSET_ENTRY.cdAudio` data/mixed-CUE branch mounted its import
plan without registering the real readonly providers. Child capture correctly
refused that unowned drive. See
[first launch](dune2000-first-launch-20261221.md).

That one CLI branch now calls `readonly-media-context.mountCue` and registers
process-exit closure of the returned real media providers. The helper opens
each exact source separately so partial-open failure can close earlier handles,
pins the full sources before analysis, analyzes/mounts through the existing CUE
importer and remembers those live owners. Analysis, mount or registration failure
closes every acquired provider and rethrows the error.

The CUE recipe retains the exact resolved source paths and drive in
`cueOptions`, with `exePath: null`. A registered data CD does not need an
executable candidate. Restore reopens that bundle through the same CUE parser,
without the generic launch-selection API. Existing source-pin validation,
provider identity, namespace collision, directory/file layout, volume/audio
metadata, FILETIME and readonly checks still gate adoption. Prepared restore
uses the existing one-use full-digest capability; no source helper changed.
`tools/h3-scoped-git-source.cjs` remains SHA-256
`2f19b94e56c9eba982ef42904ffcc2af579a6e4e8a70aa05f2404f167910d304`.

The generic `MEDIA_MOUNTS`, explicit ISO and registered pure-audio branches
retain their behavior. The peer CLI Stop hunks in `test/run.js` are byte-identical
to the initial diff. No registry, held WAT, source-helper or laptop-owned file
was edited.

## Tests and limits

`test/test-cli-registered-cue-inheritance.js` executes the actual registered CLI
mount block with tiny authored discs, without bootstrapping an emulator. Its
first RED reproduced the original missing-ownership error. Final GREEN covers:

- MODE1/2048 data-only and MODE1/2352 mixed data/audio CDs with no executable,
  including a nondefault drive and the disc's actual ISO volume label.
- Source-backed lazy VFS entries, separate reopened child providers, ordinary
  and prepared capture/restore, bytes, audio loading, volume/track/index metadata,
  FILETIMEs, empty directories and readonly create/write/delete refusal.
- Changed source/pins, entry replacement, changed metadata/permissions, unsafe
  namespace and child collisions; failed restores leave the child untouched.
- Failed analysis, partial open and source change during analysis close actual
  descriptors. CLI retirement closes parent providers; child retirement revokes
  its ownership while the parent's providers remain live.
- The existing registered pure-audio path and registry-supplied audio label.

An initial Node 24 mutation control failed because immediate same-size fixture
writes shared filesystem timestamps. That failed supervised attempt is retained.
The fixture now sets a definite changed mtime before asserting stat-identity
rejection. No production pin check was relaxed.

The final Node 24 suite passed all 12 checks: the new regression, existing
authored readonly-child host checks, explicit ISO host inheritance, CUE import,
CD audio/MCI, media CLI selection, disc identity, autorun, async ISO progress,
media sniffing, test discovery and the no-scratch test-dependency gate. The new
`.js` test is discovered in the maintained CLI/e2e tier. Its final regression
also passed on Node 20.

The normal full command `flock /tmp/wine-build.lock bash tools/build.sh` passed
under native supervision on Node 24, exit 0/no signal/no tracked leaks, with a
sampled minimum 8,732,626,944 bytes free above the unchanged 8 GiB guard. This
validates the shared local tree plus WIP, not canonical fetched-main execution.
Build source and module identity are recorded; no module was instantiated here.

## Publication and cleanup

Local HEAD stayed `03e4ad3b43da8e9f7476da71b10b86ed13097193`, fetched main
`c54390e0d0d15c5f6aa3d2646962dda95d567306`. Final fetch exited 0 and pull
exited 2 on the protected WAT files. No staging, commit, push, stash, reset,
held-file adoption or merge bypass occurred. The tested implementation, focused
test and this note remain in the shared checkout. The run retains exact Git
diffs, owned new-file patches, source hashes and recovery instructions.

All supervised test/build scopes are terminal with `leaked: false`; final cleanup
checks tracked/receiver PID absence, owned temporary directories and the board
watcher. No box was created: box ID/state/expiry/stop receipt are all null.
The maintained evidence checker and final cleanup receipts are in the run.

## 2026-12-22 publication follow-up

The synchronization conflict is repaired. At current main `8327172ed`, Node
24.18.1 passes the actual registered-CUE source-block regression with its authored
data/mixed/audio media, child remount and failure/retirement controls. This does
not launch an emulator or original game. Syntax/discovery checks and the
source-reader's authored controls also pass. The existing CLI/media candidate
is unchanged. Evidence: `scratch/runs/P0-host-ready-20261222/`.

Free disk is 8,570,105,856 bytes, below the unchanged 8 GiB guard, so the required
full locked build is not admitted. No native scope, compile, stage, commit or
push occurs. Owner1049's inheritance fix remains uncommitted; corpus peer files
are preserved. Historical failed original endpoints remain closed, and no new
DAT-child/menu/gameplay/audio/Quit claim is made. Box fields remain null.


## 2026-12-22 actual publication gate

Evidence: `scratch/runs/P0-host-tests-publish-20261222/`. The latest owner floor
is 8,000,000,000 bytes, superseding the earlier task's 8 GiB guard. Node 24.18.1
passes the normal full locked shared-tree build under all three emulator locks
and finite supervised disk monitoring. Five actual caller/fixture/CUE/source-reader
suites pass, including source-owned data/mixed/audio remount and Worker controls.
A separate canonical compile uses published `8327172ed` compiler/WAT sources
with exact owned host/test candidates declared separately. Held WIP supplies
no native acceptance. Root's subsequent corpus publication is `626edec72`.

The actual native control stops in its first `positive` case:
`test/test-perf-production-cli-quit.cjs:59` rejects `spawnSync ... ETIMEDOUT`
from the unchanged 60,000 ms subprocess bound. Original/record scalar closures
contain batch-3 acknowledgments, released inputs and null signals; the record
child reports code 0 and joined streams. These partial observations do not
override the failed assertion or prove all eight cases. No timing cause or
emulator defect is inferred. The scope closes with exit 1, null signal,
`leaked:false`, and no disk trigger. It is not retried.

The remaining CLI cases, MDK2 residency/active-reader destroy/helper-startup
failure suites and maintained renderer checks are **NOT RUN in this task**.
Historical passes remain historical. No host files are staged, committed or
pushed after this actual failed publication gate. Existing code/tests and
held14 hashes stay unchanged; only the four owned follow-up notes change.
No stale endpoint, original game, performance claim, public deployment or box
is involved. Ownership is released; all box fields remain null.
