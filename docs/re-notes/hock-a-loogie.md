# Hock-A-Loogie: original package and runtime evidence

Current status (2026-10-21): bounded original-game startup, input and visible
0/20 → 5/20 scoring evidence is accepted on the explicit-EXE route, integrated
at `2e2c363e8`. Candidate registration and the provenance-based BG corpus gate
correction are independently accepted together. Actual corpus list/dry-run now
reports Hock LOCAL with zero skips; original extraction, all 39 file hashes and
38 companion mappings pass. See the [combined acceptance](../reviews/hock-corpus-independent-integration-20261021.md).
No app-selector or registered-route runtime qualification is claimed.

## Historical startup placement repair (2026-10-21)

The original BBLOOGIE.EXE now leaves its startup sizing loop and displays the
"Choose Beavis or Butt-head to start" screen. This is a bounded startup repair;
input, gameplay and audio are untested. Independent review is required before
integration. No main merge or public deployment was performed by that task.

## Cause and repair

First checked trace semantics on exact main
`7e5cf3535946e0a7bf42179b728a8471dc9f6b67`: `test/run.js` formats call arguments
inside `h.log` before dispatch, but formats `out:` parameters inside
`h.log_api_exit` afterward. Entry-time pointer contents are not return values.
The baseline's **out** records really show an outer rectangle `(358,0,358,480)`
with client size 632×434. This was a feedback-loop consequence, not evidence
that GetWindowRect itself wrote the wrong rectangle.

The guest sizing function at `0x004067d0` computes non-client extents from
GetWindowRect minus GetClientRect, scales its desired dimensions to the screen,
calls SetWindowPlacement, and compares the resulting client dimensions at
`0x00406919`. Mismatch branches at `0x00406921` / `0x0040692b` return to
`0x0040681a`. Source and disassembly evidence are sealed with the run.

`$handle_SetWindowPlacement` moved the host's outer rectangle but omitted the
CLIENT_RECT refresh used by SetWindowPos. `get_window_client_size` in
`lib/host-window.js` prefers WAT's initialized client rectangle, so the guest
continued to see 632×434 while its outer width shrank. The renderer's own
client computation also preferred that stale WAT record.

Ten added lines in `src/09a5b-handlers-window-late.wat` recalculate the standard
non-client geometry **after** the host move and synchronize the host client
rectangle before the existing show-state path. The repair uses existing
helpers, introduces no callbacks, and preserves existing show-state handling.
No game-specific condition, output, API stub or asset change is involved.

### Remaining right-edge crop: no WM_SIZE after SetWindowPlacement

(Recovered from branch commit 0730e511, Oct 2026. Since fixed: SetWindowPlacement
now uses USER's positioning transaction and startup SIZE reads current client
geometry, see `docs/reviews/hock-qualified-notify-integration-20261021.md`.) After the
CLIENT_RECT repair the timer was still cropped at the right. The guest
stretches its 320×240 picture to its **cached WM_SIZE** dimensions (632×434,
minus a 20 px status bar → 632×414) while the settled client is 556×434:
startup delivers the creation-time size, and the later SetWindowPlacement
sends no correcting WM_SIZE. A normal host resize at the same 564×480 outer
size updates the guest to 556 and shows the whole timer, so the fix belongs
in SetWindowPlacement's size notification, not renderer scaling or an ad hoc
queued message.

## Verification

- New `test/test-window-placement-client.js` runs the real source-compiled WAT
  handler and renderer imports without a game binary. It checks 15 growth,
  shrink, move-only, repeat and client-size convergence cases across visible
  captioned, visible borderless and initially hidden windows, including stdcall
  cleanup and renderer client origin/extent.
- Exact-main baseline fails: client 392×272 rather than 500×348 after resize.
  Candidate passes. Moving recalculation before the host move fails the same
  assertion; deleting host synchronization fails the renderer-mirror assertion.
  Both controls exit 1 with AssertionError, and candidate source is restored.
- Existing child first-show, secondary top-level first-show and ShowWindowAsync
  tests pass. Owner gate verifies 267 owners; callback census verifies all 401
  boundaries unchanged. Fragment, A/W and test-tier gates pass, without refresh.
- Canonical remote `bash tools/build.sh` passes all gates, Boat
  `cmd_uydlnnqxmerz`. Heavy compilations and runtime tests were remote only.
- Original 39-file assets verified. Candidate diagnostic
  `cmd_exlluiryqq9s` shows two SetWindowPlacement calls; returned client width
  changes 632 → 561 → 556, then guest advances beyond the loop. Outer rect
  settles at `(38,0,602,480)`. Five-second/250-batch and 30-second captures have
  identical SHA256 `98f22f8f8e19a6c2cbece7092db349e0618513c070bebb5ea758debca839e649`.
- The 30-second run `cmd_vdlyav4tmyy9` completes 3315 batches / 75,746 API calls;
  baseline had 138,161 batches / 86,305,741 calls and remained solid teal.
  Both baseline and candidate screenshots were actually inspected. Candidate
  shows title/menu chrome and the start screen; the right character is partly
  clipped, so this does not establish complete rendering or playability.

The existing missing-comctl32.dll warning remains; neither run trapped on a
missing ordinal. It is not the cause of this placement loop. No unrelated fix
was attempted. An initial full-file upload hit the local argv-size limit and
never reached Boat; its prematurely labeled candidate test reran baseline and
failed. The subsequent patch upload and source/module seals distinguish the
actual passing candidate. Local and remote patch text differs only in Git's
object-ID abbreviation length, independently normalized and verified.

## Identity and handoff

Accepted baseline source tree: `934a1ecde8ab26582e5dfc0b911f2ea2dc96adae`.
Candidate differs in one tracked source file plus the new regression test;
all 7,132 baseline tracked-file hashes were compared. Reports are not compiled.

| Artifact | SHA256 |
|---|---|
| Baseline canonical WASM | `7ebd28d0ee057c6aec01be9775b456726113083f2e76a4dd9767bb93e2a0b2bd` |
| Candidate canonical WASM (1,878,114 bytes) | `eafeaa142c98fe60c489865c89a676c20afffe51002fe36799f42aa46d19ac2c` |
| Candidate compat WASM | `f5ade4a49be77b9976fb3542d9a9d39ca1ffe9614346affddd8098d70e1c3ca9` |
| Candidate changed source file | `8ea5110a9b36749a6dadc3ae0fbf8f205e2e55efcf93fad39d39ebac3097a8d0` |
| Original EXE | `974f1b5ff82cfdb87f05b9840ae03cd2ed6ceebe2c8ed547253dadaf1a871ef4` |
| Original archive | `e10d150131258641af11609249ac7f1c430e67e4138943d175b0365ba64be00b` |

Run: `scratch/runs/20261021-hock-placement-loop-repair` (receipt, result,
RECOVERY.md, command receipts, complete source/package seals, logs, captures).
Compact committed evidence:
[`../reviews/hock-placement-loop-repair-20261021-evidence.tgz`](../reviews/hock-placement-loop-repair-20261021-evidence.tgz).
Baseline evidence remains in `20261021-hock-accepted-canonical-runtime`, published
as `d71f4ca951b40be17e060c0d36afeb062265839d` on
`task/hock-accepted-canonical-runtime-oct21`.

SAME running Boat `bx_3f3x23m3`, TTL 05:56:19.894Z, Node v24.18.1 / CLI fullVM /
JS raster canvas. Baseline root `/home/user/hock-accepted-canonical-runtime`
is untouched. Candidate root `/home/user/hock-placement-loop-repair` retains
repo, dependencies, modules, logs, mutation driver and recovery seals. Coordinator
alone owns lifecycle; no stop/snapshot/resume/fork/create/delete was issued.
Task branch: `task/hock-placement-loop-repair-oct21`. No workers were spawned.

## Original scoring evidence (2026-10-21)

The later qualified module on source `776d37d5` (identical production inputs
to integrated `d2034ccf`) accepts real left-mouse charge/release input and shows
score **0/20 → 5/20**. See the [scoring runtime report](../reviews/hock-scoring-runtime-20261021.md)
for the two bounded routes, screenshots, seals and recovery. `0x401c20` starts
the charge; `0x402ce9`–`0x402d21` holds/releases it, capped at 61 logical ticks;
`0x403060` uses charge for projectile travel. Read-only score cell is `0x41a030`.
The package lacks the EXE's named `..\Bbgame.hlp`. Exact struck target and
collision instant, completion, sound quality, FPS and Windows parity remain
unqualified. No guest bytes/state or production source were changed.

## Original candidate package contract (2026-10-21)

The accepted `hock-a-loogie-1995` candidate recipe is local-only proprietary
Viacom New Media material; it grants no redistribution or public deployment.
Source is the archival wrapper at
`https://archive.org/download/Hock-A-Loogie-1995/beavislg.zip`, not an
authenticated publisher master. Version resources say 1.00, fixed 1.0.1.0,
internal/original `bbmini.exe`; distributed executable is `BBLOOGIE.EXE`.

Retained intake: `scratch/runs/20261020-hock-loogie-original-intake-oct20/`.
Its `SHA256SUMS` digest is
`31230f2aa354498853120b39417e1385d5f218e623bdf15e4493b49b9db9dfa7`.
Outer archive: 1,256,578 bytes, SHA-256
`e10d150131258641af11609249ac7f1c430e67e4138943d175b0365ba64be00b`,
SHA-1 `68be591b75813f81409314ad1944d64927835be5`.
Extract to `distribution`, then extract `distribution/BEAVISLG.ZIP`
(1,254,275 bytes, SHA-256
`24da14e65b7a5418f9f4099a8ec6dcf6998004c350f365936b8d9ef0b6a3f05e`)
to `game`. Outer survey HTML/text are not game assets.

The original package has 39 files / 2,224,918 bytes: EXE, `BBLOOGIE.000`,
`SOS9502.DLL` and 36 AIFs. Every name/size/SHA-256 is pinned in
`test/test-hock-a-loogie-local-registration.js`. EXE SHA-256 is
`974f1b5ff82cfdb87f05b9840ae03cd2ed6ceebe2c8ed547253dadaf1a871ef4`;
SOS9502.DLL SHA-256 is
`a706691cd04bc66fd290977fc5a863b99c004e06f8980b6fc8a04d2bc4f26b7e`.
The candidate fixture root is `test/binaries/candidates/hock-a-loogie-1995/`.
CLI `vfsInclude: ["**/*"]` resolves all files beside `game/BBLOOGIE.EXE`;
the runner roots relative paths at `C:\`. Browser inventory excludes the
separately loaded EXE and maps all 38 companions to `c:\<filename>`.
No registry seeds or DLL substitutions. No durable fixture installation.

PE32 i386 GUI, image base `0x400000`, entry RVA `0x1366f`, subsystem 4.0.
Imports include COMCTL32 ordinal 6; the supplied SOS DLL uses waveOut,
multimedia timers, MIDI and threading. Strings naming absent `sos32s02.dll`
and `DISPDIB.DLL` do not justify substitutions. Registry strings
`Software\ViacomNewMedia\BeavisAndButthead` and `LoogieHiScore` do not
establish a preseed requirement or persistence acceptance.

Run the registration regression with the retained intake (no build/runtime):

```sh
node test/test-hock-a-loogie-local-registration.js --intake=/home/user/wine-assembly/scratch/runs/20261020-hock-loogie-original-intake-oct20
```

Without the intake option only metadata checks run and package checks explicitly
skip. The historical registration review records actual fetcher/planner/VFS checks
and the then-unresolved corpus blocker, now resolved by the combined acceptance.
Historical runtime/publication holds in saved
candidate `86ffa207` are superseded; this task has no runtime allocation.
Accepted startup/input/scoring evidence above is from an explicit-EXE route,
not this registry recipe. Completion, persistence, audio quality, FPS, Windows
parity and registered/browser route runtime acceptance remain unqualified.


## Registered CLI timeout repair (2026-10-21; branch review pending)

On exact main d4ba733 the registered 3000 × 100000-block smoke overspent its
120-second deadline while repeatedly running the already-visible startup loop.
Measured batches returned normally; this was not a single-call hang. Reusing the
prior successful driver's normal 1000-block quantum retains all 3000 batches
and completes the actual registered child in 23.307 seconds. The corpus now
uses SIGKILL at its unchanged deadline and matches complete CRASH/STUCK tokens,
not the conditional missing-DLL warning word “crashes”. Genuine fatal and timeout
controls remain blocked. The oversized-workload actual registered control
returns ETIMEDOUT/SIGKILL rather than hanging past the deadline.

The actual `test/test-cli-candidate-corpus.js --id=hock-a-loogie-1995 --strict`
route passes 1 READY / zero blocked/skipped/harness failures. A separate replay
adding only the normal PNG output flag shows the original character-selection
screen; that image matches the explicit-EXE diagnostic captures. Canonical
all-gates rebuild retains SHA256 728e1de8…, original 39 files / 38 companions
remain intact. No registered input/scoring, browser route, completion, audio
quality, persistence, FPS or Windows parity claim follows. Missing-comctl32
advisory remains visible. See the [repair report](../reviews/hock-registered-timeout-repair-20261021.md)
for exact source/module identity, negative controls, failed exploratory steps,
evidence and same-box recovery. Independent review is required before merging
`task/hock-registered-timeout-repair-oct21`.

## Offline scoring publication qualification (2026-10-25)

The [scoring report](../reviews/hock-scoring-runtime-20261021.md) and exact sealed
archive were already present on pinned main `eeb4b337`; independent review
accepts historical explicit-EXE real-input 0/20 → 5/20 evidence only. The
5,017-input mapping joins historical runtime `776d37d5` to historical main
`d2034ccf`, not today's build. Exact target/collision, completion, audio, FPS,
Windows parity and broad goal completion remain unqualified. No runtime access,
new build or registration qualification was performed; the former scoring box
is coordinator-reported stopped.

## Fresh registered local browser attempt (2026-12-12; UNKNOWN)

Run `hock-loogie-original-browser-first-control-runtime-fix-20261212T4096`
used published main `0ecefc17a0e26130dcce87d3f6383411a0e050e8` and freshly
full-built WASM SHA-256
`54df14dc42e770c5d24b9c2e24aa9a3871d385c2f8dbe4ca2ce3d520ccdd09e8`.
The existing `hock_a_loogie` registry and actual selector/Launch button were
used on a loopback-only server. Source responses came from that Git commit;
the actual module response hash was verified before compilation. No selector
promotion or production change was needed.

Both runtime/static app notes and the historical original-control observations
in `docs/reviews/hock-scoring-runtime-20261021.md` were read before input.
The exact package still contains no `Bbgame.hlp` or control-instruction file.
The historical observations identify horizontal mouse aiming and left-button
charge/release; they are not fresh disassembly or Windows reference evidence.

The fixture directory and historical intake were absent. Recovered only missing
originals from the requested archive: outer 1,256,578 bytes, SHA-1
`68be591b75813f81409314ad1944d64927835be5`, SHA-256
`e10d150131258641af11609249ac7f1c430e67e4138943d175b0365ba64be00b`;
inner `BEAVISLG.ZIP` 1,254,275 bytes, SHA-256
`24da14e65b7a5418f9f4099a8ec6dcf6998004c350f365936b8d9ef0b6a3f05e`.
All 39 names/sizes/hashes match the existing registration test's literal pins,
totalling 2,224,918 bytes. Generated only the existing browser inventory format:
38 original companions at `c:\\<filename>`, with the EXE loaded separately.
No registry seeds, DLL replacements, version mixing or fixture INI/save files.
Historical intake-seal replay was unavailable; the current recovery separately
checks both archive layers and every payload hash.

Chrome used a fresh profile, `defaultViewport:null`, ordinary registered
Worker/audio/clock defaults and 512 MiB guest memory. Character selection
rendered with both characters and the complete prompt. Samples establish
`backend:worker`, `deadlineClock:true`, a running 22,050 Hz AudioContext whose
time advances, and a real `waveOut` open (mono, 8 bit). Sound quality and callback
correctness are unqualified. The existing missing-COMCTL32 advisory appeared;
it was not a fatal event. No Win32s identity forcing or optional-probe DLL
substitution was attempted.

At 13:05:35Z one trusted physical click at browser `(90,600)`, held 80 ms,
delivered guest `WM_LBUTTONDOWN`/`WM_LBUTTONUP` and returned the host button mask
to zero. The later observation still shows character selection; **no character
selection advance or first gameplay control is proved**. Two later offline
control-file requests were never consumed and are not input evidence.

At 13:06:24.735Z the native supervisor received SIGTERM before its 13:19:59Z
runtime deadline. Its receipt records `incoming-signal`, unavailable sender
siginfo, no disk trigger, and no leaked tracked process. The browser received
SIGKILL and both pipes reached EOF; the owned profile was removed and the
private server closed. Guest-memory release acknowledgement is unavailable.
No guest fault, unexpected zero EIP, transport failure or causal emulator
blocker was observed before that signal. Existing terminal-transfer diagnostics
were opted in for a possible first zero-EIP event; no such event was recorded.
The failed process scope is closed and was not retried. Sender attribution,
the click's lack of selection advance, and gameplay remain UNKNOWN; no core
fix is justified by this evidence.

Node v24.18.1 locked full build and LoadPE caller gate passed; all 158 compiler
inputs were pinned under the same lock. Eight focused checks passed: local
registration metadata/11 negative controls (historical intake option skipped),
window-placement client behavior, Worker input-event slots, foreground routing,
cooperative deadline clock, input clock domain, service-clock rate changes and
the LoadPE caller gate. These checks do not qualify original gameplay.
No scoring, full round, deeper stage, performance, canonical capture,
persistence or Windows parity claim is added. No new EULA acceptance, public
deployment, Boat box or workers. Evidence retains the signal audit, exact
served-byte receipts, selected title screenshots, native closure, recovery
recipe, package pins and tests; `result.json` is written last.

## Character-selection coordinate investigation (2026-12-12; UNKNOWN)

Run `hock-character-selection-input-runtime-fix-20261212T4116` first inspected
both retained 4096 title PNGs offline. The old CSS `(90,600)` lies inside the
visible left character's torso, approximately CSS x75..104 / y536..678. The
recorded canvas backing size 640×612 and CSS rectangle `(10,164,597,571)` map
that point to screen `(85.76,467.31)`, consistent with the recorded renderer
`(85,467)`. This is evidence against an off-character page-coordinate mistake;
it does not establish the game's private hit-test rectangle. The old log did
not retain WM lParam or actual owner Get/Dispatch/callback completion. Neither
the black background nor a host dequeue alone establishes those facts.

One fresh registered local browser investigation served published Git
`1deeafd5ba2b418215ad3a9902a03a10bffa7a9f`, including supervisor audit propagation
`cca4c26d9`, and module `54df14dc42e770c5d24b9c2e24aa9a3871d385c2f8dbe4ca2ce3d520ccdd09e8`.
Every one of that retained module's 158 compiler-input hashes matched the
published Git inputs. A fresh full build passed but included another owner's
unpublished FullPath work, so that newly built module was deliberately not the
browser artifact. Published source responses and the actual WASM response were
pinned separately. All 39 originals / 2,224,918 bytes and the 38-companion C:\
inventory remained unchanged; no media recovery or candidate state writes.

The inspected fresh title had the same viewport and canvas geometry. Its actual
Win32 client origin was `(4,80)`, extent 632×493, HWND `0x10001`, owning TID 1.
A single selection click at the verified visible torso used the historical
ordinary-selection route's 250 ms hold. Host dequeue records give client
`(81,387)`, lParam `0x01830051`, for the move and DOWN; the NCHITTEST record uses
screen coordinates separately. The existing native USER causal observer records
TID 1 PeekMessage with PM_REMOVE accepting the DOWN (`0x201`). These records
belong to the failed diagnostic scope described next, not a clean successful
selection or callback-completion qualification.

The run-only API-entry logger was faulty: it passed a SharedArrayBuffer-backed
view directly to TextDecoder. Chrome rejected that view with TypeError at
13:29:21.050Z, before the selection gesture finished. This is an authored
instrumentation failure, not a reproduced generic input/USER/GDI/callback
blocker. The planned gesture's mouse.up call completed, but its DOM UP,
owner-queue UP, neutral state, selection transition and callback result are not
proved in a clean scope. A later post-error reply reports host button mask zero
and an empty renderer queue, but cannot repair the failed causal observation.
The immediate input sample contains no UP; the attempted after-input JSON
serialized as `undefined`, and its PNG still shows character selection
with the diagnostic errors in the log. No clean post-failure observation or
emulator fix is inferred. The controller closed the process scope automatically
at 13:29:21.836Z; a later local stop-file request was never consumed. There was
no original restart, gameplay action, score objective or stale-endpoint contact.

The browser exited 0 with both pipes at EOF, its private server closed and
profile removed. Native supervision reports child exit 1, no incoming signal,
no deadline/disk trigger and no tracked leak; guest-memory release acknowledgement
is unavailable. The new own-path signalAudit option was enabled with nested
inheritance; no outgoing send was recorded and no sender/delivery join exists.
Historical 4096 SIGTERM attribution therefore remains UNKNOWN. Windows 98 plain
RET semantics remain pending the real-VM probe `60541ae9e`.

Node 24.18.1 locked full build and nine focused checks passed, including LoadPE
caller gate and its regression test, registration metadata, placement, Worker
input slots, foreground routing and clock-domain checks. Historical intake
package replay explicitly skipped; the current exact 39-file pins were checked
separately. An initial build-pin helper rejected the unrelated unpublished
compiler input; that failure is retained, not relabeled as a game regression.
Only these findings are committed. No production input, renderer, callback,
clock/audio default, registry or original binary was changed. First gameplay
control remains UNKNOWN; no performance, full-game, Windows-parity or public
release claim. No Boat box was created.

## Authored logger repair and one selection trace (2026-12-12; UNKNOWN)

Run `hock-shared-log-selection-trace-fix-20261212T4128` removes the previous
run helper's redundant `h.log` wrapper. Its direct SharedArrayBuffer view was
the diagnosed TextDecoder failure. The existing product logger already copies
at most 256 bytes into a private array before decoding; no production fix or
new tracked tracing framework was needed. A harmless isolated Chrome page and
actual Worker reproduced the old wrapper's TypeError, then passed the same
payload through the unchanged product logger. Controls passed for UTF-8, NUL,
empty reads, the 256-byte cap, unchanged source bytes and disabled tracing.
Out-of-bounds and negative lengths remained explicit RangeErrors at the
authored preflight boundary, with no guest API result invented or fault hidden.

Exactly one registered default browser launch served published Git
`375d55623d2ec289a7c9057ae6733f1b3be8cbe0` and module
`2a294cc45e4c5efdbb757fdd7a4eb9b324ea9cdb007ad08cf92490f99378020a`.
All 158 compiler-input hashes matched that Git revision; 189 served resources
and all 39 original files / 2,224,918 bytes were verified. The 38 companions,
C:\\ root, ordinary Worker/deadline clock, 22,050 Hz audio and
`defaultViewport:null` were preserved. The separate required shared-tree build
included foreign SearchPath work and was not served to this original run.

The inspected title retained the previously verified geometry. One balanced
250 ms physical click used the measured visible left torso at CSS `(90,600)`,
screen `(85,467)`, client `(81,387)`, lParam `0x01830051`, HWND `0x10001`.
Built-in renderer tracing records DOWN and its matching UP. The built-in
native USER observer records slot 0, TID 1 accepting each edge with
PeekMessage PM_REMOVE, immediately followed by native handler return EAX=1
without yield (DOWN native sequences 45/46; UP 115/116). Its single scope
was explicitly cancelled after the gesture: 376 native records, 5,154 total
records, no overflow or logger error. The built-in API logger retained 145
entry lines, including DispatchMessage. These copied API stacks do not pair
an exact WndProc entry and return. The document capture listener retained
DOM DOWN but no DOM UP; physical mouse.up completed and the renderer matching-UP
path is observed, so complete DOM edge-pair coverage is not claimed.

The left character visibly raises a hand, but the selection prompt remains
in both inspected later captures. Buttons are zero and the renderer queue is
empty at both observations. No selection advance, first gameplay control or
exact callback completion is proved; the next boundary is beyond the clean
native owner acceptance/return and Dispatch entry evidence. The game's private
hit rectangle remains UNKNOWN. No second click, game disassembly, private
state read, forced callback, guest patch or clock/input behavior change was
used to fill that gap.

At 13:44:06.863Z the supervisor received SIGTERM before its deadline, about
35 seconds after the diagnostic scope had closed. Browser SIGKILL and both
pipe EOFs, private-server closure, removed profile and no tracked native leak
are recorded; guest-memory release acknowledgement is unavailable. Own signal
auditing records subsequent supervisor propagation attempts only, with delivery
unverified. Incoming and historical senders remain UNKNOWN. A later local
STOP-writing attempt refused on the existing closure file before writing or
contacting an endpoint. There was no original retry. Windows 98 plain RET
reference `60541ae9e` remains pending; no thread-semantics claim is added.

Node 24.18.1 locked full build and the nine required focused checks, including
LoadPE caller and regression gates, passed. Additional worker-import logger
controls and API-exit observer checks passed. Two additional unchanged published
tests failed and are retained honestly: worker API batching expects the old
counter object without `waitMs`, and the native USER observer fixture fails its
cached-path assertion. Neither assertion nor fixture setup was patched. These
limit tracing qualification; no all-tests-pass or emulator repair claim is made.
No new media, candidate writes, registry/licence changes, deployment, performance
claim or Boat box.
