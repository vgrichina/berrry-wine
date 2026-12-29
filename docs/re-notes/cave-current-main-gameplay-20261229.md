# Cave Story: fresh current-main gameplay and normal closure, 2026-12-29

The bounded fresh route reached **First Cave**, using original input and audio,
and made an ordinary Start Point save. **Polar Star and active enemy combat were
not reached:** three spike deaths ended the route. Ordinary Quit, the full
retirement census, actual awaited `client.finish()` and all normal process joins
passed. This is partial gameplay evidence with successful normal closure, not
acceptance of the full Polar Star/combat objective or an emulator regression.

Evidence is in `scratch/runs/P1-cave-current-main-gameplay-20261229/` (ignored).
Guest input and read-only game asset/state inspection served emulator
compatibility. No production source changed in this task.

## Current source, assets and authorization

Runtime used main `ebda8a9b759d30bf49bd094cce2034a253bd977e`, after P2 published
its canonical static dependency fix and focused tests/normal locked FULL PASS.
The canonical reader authenticated all 196 current Git pins, including the four
replay scripts, manifest/icons and API table; ten actual HTTP dependencies
returned 200 with matching bytes and hashes. All 439 declared local Cave Story
asset paths were present with matching sizes and hashes, including original
audio. The 128 actual web scripts, shared assets and 167 P0 compiler inputs were
checked. `published-dependency-preflight.json`, `web-source.json`, `assets.json`,
`released-module.json` and `worker-dependency-check.json` record the binding.

The browser actually compiled P0's newly released December 29 module,
3,000,691 bytes, SHA-256
`bd92fc70f3a8269ba62dac7a2f3cd5fd2f154fb32bb2e96be2d83e00ac709623`
(`original/compiled.json`). It came from
`scratch/runs/P0-resume-build-20261229/wine-assembly.wasm`; P0's FULL receipt and
P2's later FULL/publication were verified against unchanged compiler inputs.
The initial P0 binding remains separately retained. December 27 modules,
snapshots, authority IDs, guardians and endpoints were not promoted to current.
The December 27/25 Cave reports supplied route guidance only; their failures
remain unchanged. SimCity's preceding failed namespace was never contacted.

After runtime had closed, the required publication pull imported origin
`e18c331c2` and produced merge `27eb9bd56`. Its 21-file delta includes runtime
and compiler sources (`lib/apps.js`, host imports, region map, WAT files and
the API table). This Cave run does **not** validate those newer changes or make
P0's retained module current for that source. ROOT was notified immediately;
later workers need fresh source/build binding. Publication deltas are retained
separately from the runtime's immutable source evidence.

Light preparation reported READY before runtime. ROOT issued the distinct fresh
handoff at 01:35:58Z after the preceding SimCity scope closed and P2 released its
fix. The same registered live worker, PID 1073992/start 233280262, retained this
assignment. The handoff allowed runtime until 02:23:58.500Z, cleanup until
02:33:58.500Z and whole joins until 02:38:58.500Z. Admission at 01:36:03Z checked
the actual current guards/registry, available resources and all seven existing
runtime/build/emulator leases. No native/browser/large capture/performance work
preceded that grant. Caller bodies were frozen at launch; all 21 hashes remained
unchanged through closure. No runtime retry, relaunch or caller hot edit occurred.

## Ordinary gameplay and observed limits

| Evidence under `original/` | Actual outcome |
| --- | --- |
| Responses 003–018; `03-new-selection.png`, `04-opening.png`, `05-opening-progress.png` | Ordinary New and Z advanced the opening to Start Point, stage 13, HP 3. |
| Responses 024–033; `06-save-prompt.png`, `07-save-confirmation.png` | Profile.dat absent before save; ordinary Down and Z produced **Game saved.** The resulting `c:\\profile.dat` was 1,540 bytes. |
| Responses 054–061; `08-first-cave-arrival.png`, `09-first-cave-route.png` | Ordinary upper-door Down reached First Cave, stage 12, HP 3; first floor spike crossed to approximately (454,240). |
| Response 062; `10-spike-death.png` | First death near (390.48,226.34), HP 3 → −2, after jumping into the overhead spike. |
| Responses 064–068 | Ordinary **Want to retry?** confirmation loaded the save earned in this same session, returning to Start Point (240,112), HP 3. |
| Responses 078–082 | First Cave reached again; lower floor spike killed the player near (359.66,296.59). Releasing Left while airborne retained horizontal momentum. |
| Responses 083–087 | Second ordinary Retry returned to that same earned save, HP 3. ROOT explicitly confirmed ordinary in-game Retry was within the existing handoff while the emulator remained healthy. |
| Responses 093–096; `13-final-spike-death.png` | Final bounded life reached First Cave and crossed the first spike again. The y-threshold plan observed the lower landing too late to jump; floor spike death near (358.71,296.59), HP −2. |
| Responses 098–103; `14-ordinary-quit-menu.png` | Ordinary Escape menu visibly showed **ESC:Quit / F1:Resume / F2:Reset**. Observation poll stopped/drained, then Escape performed normal Quit. |

`ordinary-Profile.dat` is a read-only export of the game's ordinary save, SHA-256
`1f0180be31b97ba7efdcc0c6f81d788bef65eaccfaeacb34ccc6ea13a9ebbfce`.
`ordinary-save.json` links the before/after responses and confirmation image.
The two same-session ordinary loads were observed; persistence across a new
browser profile and compatibility with historical snapshots were not tested.

Original game audio was enabled, with advancing audio time, playing worklet
voices and nonzero analyser samples during live play. For example response 094
recorded time 1208.6683, peak 0.24108 and RMS 0.09947. This establishes live
nonzero output, not a subjective listening or recording-quality judgment.
Balanced canonical DOM/CDP Left/Right/Down/Z/Escape/F1 controls drove the guest.
Personally reviewed ordinary pause menus preceded gated long inspection; bounded
movement used the maintained move planner. No guest health, event, weapon, clock,
save bytes or other state was patched; no snapshot was saved or restored.

All three deaths were ordinary game outcomes while the browser/emulator/queue
remained responsive. Full raw movement traces are retained, including the actual
conditions and frame bounds. No caller/API defect was established by those
outcomes. The weapon remained 0, the Gunsmith room was not reached, and no armed
enemy damage is claimed. The task stopped after the announced final retry.

## Closure and validation

Quit yielded guest/process exit code 1, stopped true, running false,
memoryReleased true and runtimeRetired true, with no forced retirement, pinned
runtime, guest/render error, remaining guest worker, thread manager or render
manager. Both `retirement-*` and `finish-*` raw censuses contain all 16 host
fields, seven renderer aliases and pending/held/physical input. All retained
memory/native-instance references were absent, pending input empty and physical
keys released. The weak diagnostic link reported retirement complete with no
worker/legacy endpoint; this is retirement evidence, not a garbage-collection
claim.

`finish-submitted.json` was written only after the actual queue client's
`client.finish()` promise returned. It is explicitly not a fabricated success
receipt. The independent evidence is queue `pass:true`, quitAcknowledged true,
control-quit and child code 0; native exit 0 with no signal, termination,
terminationCause, leak or poll error; Chrome Browser.close ACK, normal true,
code 0 and no signals; client, owner and launcher actual normal joins.
Queue and launcher pipes reached EOF, finished gzip and were fsynced. The native
logs closed before owner completion. The temporary disk-backed browser workspace
was removed after the process joins.

Whole completion was **01:57:58Z**, before all deadlines. Independent post-close
inspection found all 21 observed PID/start identities absent, all 21 frozen
callers unchanged and all seven leases simultaneously acquirable, then released.
The native supervisor additionally tracked its own transient process scope and
reported `leaked:false`. `post-close-independent.json`, `launch-join.json`,
`original/owner-complete.json`, `original/native-result.json`,
`original/queue/report.json`, `original/chrome-close.json` and
`original/workspace-cleanup.json` retain the receipts. ROOT was notified that
runtime/source freeze had ended so it could schedule the next fresh worker.

Owned pre-runtime fixes addressed a missing pending-pause file read and ensured
forced Chrome closure could not pass as normal. Actual-body offline controls
passed: seven persistent-client/input/awaited-finish cases, ten authority cases
and two normal/forced-close cases. The original host-only fixture/parse failures
remain in `authored-errors.json`; corrected controls and syntax checks are
retained. No source fix or tracked test was needed, so this report-only change
does not claim an additional FULL build. P0/P2 own the production FULL evidence.

Resource monitoring recorded peak owned process-tree RSS 2,164,588,544 bytes,
minimum available RAM 3,014,275,072 bytes and minimum free disk 6,772,310,016 bytes.
These are resource observations, not FPS or performance results. No benchmark or
external box was created: box ID/state/expiry/stop receipt are all null. Recovery
uses the recorded current Git commit, asset provenance/hash manifests and P0
retained module recipe; the owned callers and exact patches are retained in the
run, without a source-tree or media copy. Any future gameplay attempt needs a
new ordinary runtime allocation and must preserve these deaths and scope closure.
