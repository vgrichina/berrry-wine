# Microsoft Fury3 original trial LOCAL registration — bounded8936, 2026-12-19

`fury3_original_trial` is now selectable in the existing LOCAL app catalog.
It launches the original September 1995 trial directly at
`C:\FURY3X\FURY3X.EXE`, cwd `C:\FURY3X`, as the packaged Microsoft README
instructs for Windows 95. `localOnly`, `requiredFiles` and `spawnProcesses`
use the existing loaders and child lifecycle. No DESKTOP_APPS entry, public
assets or deployment was added; Hellbender remains unrelated.

One fresh **registered** launch through the visible LOCAL picker reached the
default **Normal / Councilor / Sebek / Death RARA** mission, demonstrated
steering and a Space projectile, then completed **Game > Exit** with
**ExitProcess(0)** and Ready. No emulator repair or second original run was
needed. Evidence: `scratch/runs/fury3-local-registration-8936-20261219/`.
The earlier unregistered check is documented separately in
[fury3-trial-8744-20261219.md](fury3-trial-8744-20261219.md).

## Exact media and registration

The sole retained original ZIP remains at
`scratch/runs/coordinator-fury3-intake-20261219T0044Z/FURY3X.ZIP`:
4,827,942 bytes, SHA-256
`79dffbf35711281a6ec006a7dcafff472825e2dbdee35de25b1f83871e21f28a`.
The retained 8744 manifest records 186 CRC-checked entries: 175 files and 11
directories, 9,630,595 expanded bytes. No download or extraction was repeated.
All 175 files in `test/binaries/candidates/fury3_trial/FURY3X/` were hashed
before and after this check and match that manifest.

`lib/fury3-original-trial-fixture.json` records the main EXE separately and
all 174 companion mappings, exact sizes and SHA-256 pins, including README,
Help, SETUPX, original driver profiles and SYSTEM INIs/PODs. Both loaders
resolve the same original paths. The executable is mounted once; the registry
has no inline companion overrides, hidden injected app or runtime manifest
replacement. The ordinary loading policy loads all 174 companions eagerly
(8,709,507 bytes). Media pins are regression/audit evidence; the generic local
manifest loader does not enforce these SHA fields on every future launch.

Source remains the recorded mirror:
`https://www.classicdosgames.com/files/games/terminalreality/fury3x.zip`.
The internal Microsoft September 1995 README supplies the recorded launch
instructions. **Independent publisher-wrapper corroboration remains UNKNOWN**;
there is no new publisher authenticity or signature assertion.

This is Windows 98 emulator compatibility and guest input/rendering work,
never real-user capture or security research. The licence's NO-RE rule was
respected: ordinary UI/public host diagnostics only; no guest disassembly,
code/data inspection, dumps or patches. No Wine oracle, seeded config/save/
registry, guest or emulator snapshot/resume, or setting/clock/renderer/quality/
audio change was used. The trial's Save and Resume remain visibly disabled.
The original files were never changed, including its shipped SYSTEM INIs.

## Current observed route

Chrome `/opt/google/chrome/chrome`, version **151.0.7922.108**, fresh disk
profile, 1000×800 viewport, default Auto slice, two guest Workers, 512 MiB
ordinary memory, app-default software quality. The existing debug LOCAL picker
and Launch button were driven by `tools/browser-launch-ui.cjs`. No registry
entry or option was injected by the controller.

1. Acknowledge the normal 256-color warning, leaving its suppression box off.
   Read Quick Help (F2, arrows, Space), close it, and press/release F2.
2. Keep Councilor and Normal; click Begin Mission and advance the three
   briefing pages with balanced Space presses.
3. First mission capture: distance **44.5**, sector **180,190**. Hold/release
   Right for **700 ms**: banked terrain and compass visibly change; capture
   distance **42.0**, sector **181,188**. Forward motion also contributes to
   travel; this is not attribution of all motion to turning.
4. Hold/release Space for **900 ms**. The immediate capture shows an **orange
   projectile** just below/left of the crosshair, distance **39.5**, sector
   **181,186**. SKL ammo is **INF**; finite ammo consumption and a hit are
   **UNPROVED**. No mission completion or score gain is claimed.
5. Open Game (disabled Save/Resume visible), click Exit, then balanced Enter
   confirms “Exit Fury3?”. High Score shows **your score 0**. Enter accepts
   High Score and the trial retail notice. Audio closes, ExitProcess(0) is
   logged, windows disappear and the host returns to Ready.

Host state before the controller's cleanup already reports stopped, guest
retired, memory released, unforced. The explicit render-retired field is
unpopulated; no separate status is inferred from it. Chrome close is ACK,
exit 0, streams drained, no signals, profile removed. Native supervision exits
0 with no tracked leaks; all 28 tracked PIDs, the supervisor receiver and
browser PID are absent. No closed endpoint was contacted afterward.

## Tests, build, resources and publication

`test/test-fury3-original-registration.js` is discovered in the **unit** tier.
It checks Node/browser registry equality, LOCAL-only selector behavior in all
public/local and normal/debug combinations, the exact 175-file inventory,
no duplicate EXE/guest mapping, direct paths/cwd, unchanged-default field set,
actual CLI manifest-reader execution, corresponding browser URL resolution,
and the production loading policy. It uses no private run/media dependency.
The focused test, selector and app-files-policy checks pass with Node 24.
The broader `test-app-files-ini-set.js` fails its unrelated “Unreal SE mounts
its own unreal.ini” assertion identically on published baseline and owned
views; it is not a Fury3 regression. Both logs are retained.

Current published source base for the check:
`677da9ef20574c9a5355856c02d87f080dd3952f`, with only explicitly owned
registration/test/review files overlaid. Foreign WIP was excluded using the
established Git read view, never by changing the shared checkout. Full
`flock /tmp/wine-build.lock bash tools/build.sh` passes under Node **24.18.1**;
all **163** compiler inputs match Git. Module/map/facts were retained and
verified inside the same lock. Module SHA-256:
`531f5e997748738d8a097f5b1e9f845096a1d5fba9fe98f74a91263c81ef90a3`.
All **161** served source/module/map/manifest records and **118** runtime
source records match Git plus owned files. The initial missing static-metadata
lifetime review gate failure is retained; the anchored review and full build
then pass. Review predecessors are checked against current published main
before commit, per `docs/agent-workflow.md`.

The admission queue and original browser scope each have finite 600-second
limits. Admission observed **1,976,872,960 bytes** free and **5,164,268 KiB**
MemAvailable. All three existing emulator locks were acquired ascending and
nonblocking as a whole set and held through browser closure (disk below
2.2 GB). The supervisor sampled minimum **1,899,098,112 bytes**, with no
1.75 GB guard trigger; the owner's 1.5 GB floor was preserved. No waiver,
foreign cleanup, peer abort, CPU lever or new custody framework was used.
Frozen Rainbow8088/Moto8552/8840 cleanup scopes, recovery maps/patches and RAW
donors were preserved. No external box: ID/state/expiry/stop receipt all null.

## Performance and recovery

Performance is **UNREADY**: no legal eligible fixed-work window, snapshot,
resume, WARP, quiet-box CPU measurement or FPS. The perf-suite entry at
`scratch/perf-suite/fury3-local-registration-8936/fury3_original_trial/recipe.json`
is preparation only; validation reports one preparation, zero measurement
recipes and targetMet false.

Git contains the owned source, fixture, test, static lifetime review and this
note. The run retains the exact base, owned binary diff/new-file patches,
module/map/facts, media audit, logs, selected named screenshots, process
receipts and publication record. `source-view.cjs`, `build.cjs` and
`pin-module.cjs` reproduce the build from Git plus the recorded owned patch.
The original ZIP and older extraction/manifest/app.json remain in place;
recover media only by that original SHA and exact member manifest, never by
seeding settings or substituting another Fury3 release. There is no matching
Fury3 candidate-corpus ID, so evidence is kept here rather than attached to
Hellbender or another candidate.
