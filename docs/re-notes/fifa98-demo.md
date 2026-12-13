# FIFA 98: Road to World Cup demo

Recovery and first bounded startup, 2026-10-15, task
`USER-FIFA-DEMO-20261012`, owner `/root/new_game_refill_after_lords`.
Attract-mode rendering observed; player-controlled gameplay remains unverified.

## Original package and eligibility

Existing corpus entry `fifa98-demo` records the original Windows demo:
`https://archive.org/download/FIFAWC98/FIFAWC98.zip`, archive SHA-1
`922b626954495cc441cbe9bd9f88f6727bdf69ac`. The historical board records
16,109,580 archive bytes. The archive is not present in this checkout and its
hash was not reverified today. Recovery uses the existing corpus fetcher on a
granted remote host: `node tools/fetch-candidate-corpus.js --id=fifa98-demo`.
Do not download on the coordinator host.

The ready-to-run original tree is
`test/binaries/candidates/fifa98-demo/installed/fifa98`. The committed
[inventory](../fixtures/fifa98-demo-inventory.json) pins all 231 observed files,
23,411,290 bytes, including `FIFARTWC.EXE` (1,436,160 bytes), `EACSND.DLL`,
`UK.SKU`, and complete AUDIO/COMMON/FEPACK/INGAME trees. Both executable and
DLL pass PE32/i386 signatures. The existing browser manifest has 230 payload
entries; the registry supplies the executable separately. Their union exactly
matches the tree. No README, text licence, or installer exists in this tree.
The existing corpus licence classification remains proprietary, local-only,
with no redistribution grant; no publication is authorized.

The October 12 w4 claim is historical. Root explicitly reassigned it after the
Claude fleet stopped; prior WIP was untouched. Registration recovery commit
`949333e1f4e7f71d1461c7f774f4b0ba21d11827` expressly states no new gameplay
qualification. Audit of current `DESKTOP_APPS`, TODOS, full-text board,
reverse notes and retained run filenames found no FIFA 98 gameplay evidence.
It is absent from the public desktop list. This is an eligible unqualified
Windows demo, distinct from the separately requested console FIFA Street.

## Repeatable read-only preflight

```sh
node tools/fifa98-preflight.js /absolute/path/to/test/binaries/candidates/fifa98-demo
```

This reads and hashes the original files, rejects missing/extra files,
symlinks, duplicate paths, inconsistent VFS paths and size/PE mismatches, then
compares every byte hash with the committed inventory. It neither modifies
the fixture nor launches anything. `--inventory` prints an inspection report;
it is not permission to replace the committed original pins after a mismatch.
Manifest SHA-256:
`31400c955692e4323ae363a895d2e53879a596eb868ee1640e918334fe4ad909`.

## Next serialized runtime action

No runtime was granted to this lane. On the next coordinator grant, inventory
the remote candidate first and reuse it only if the full preflight matches.
If absent, transfer the pinned original tree and existing manifest or recover
from the corpus recipe; verify hashes before launch. Keep all runtime work on
the designated temporary box with independent idle/resource checks.

The existing private app `fifa98_demo` launches original `FIFARTWC.EXE` with
working directory `c:\fifa98` and guest EXE path
`c:\fifa98\FIFARTWC.EXE`; `requiredFiles` is true. Use the registered app,
not a bare EXE with missing assets. First bounded startup command:

```sh
node test/run.js --app=fifa98_demo --no-build --wasm=/home/user/wa-fifa98-startup/build/wine-assembly.wasm --quiet-api --max-seconds=90 --max-batches=6000 --batch-size=100000 --png=scratch/runs/UNIQUE-FIFA98-RUN/startup.png
```

The outer remote controller must preserve stdout/stderr, exit status, actual
source/WASM hashes, manifest/fixture identity and environment in that run's
folder. This first command deliberately sends no input: capture the actual
startup checkpoint before selecting controls. Inspect any original licence
screen and stop for the existing user decision policy rather than accepting
it. A runtime contract failure is a concrete blocker to report, not permission
to change guest state or bypass it.

After an ordinary menu is visible, read its controls/options and use ordinary
clicks/keys to start a match. Exact menu coordinates and player controls are
unknown; do not prelabel guessed inputs as pass/shoot/sprint. Require a live
pitch/HUD, an identifiable controlled player or ball responding to input, an
idle comparison, then a second input response. Save before/after captures and
input receipts; distinguish AI motion or camera changes from player control.
Only then add verified touch controls and record reviewed match gameplay.
Record FPS separately if measured. Startup/menu screenshots cannot complete
this task. Publish `result.json` last using the ops evidence schema and exact
candidate ID `fifa98-demo`; no fixture or bulk screenshots enter Git.

## Validation

Source preparation passed original 231-file hash/manifest/PE validation and
JavaScript syntax checks. No build, browser, VM, install, media download,
remote execution, or gameplay capture occurred. Runtime compatibility and
ordinary menu/input routes remain unknown.

## Prepared remote controller

`tools/fifa98-remote-startup.js` pins source
`7405b3f4803855e6d2e25506c74afab0d2184af9`, the actual build source of admitted
module `04ede400070b3acbdcc2ad5f3c033bcf051e3d2da9a4d28a449324d23ab0ba17`.
It creates its own `/home/user/wa-fifa98-startup` checkout from the remote IW
donor, never changes the donor, and uses that source's region-map mirror.
Every physical source file is checked against `git ls-tree -r SOURCE` before
and after launch, independently of the mutable index. All six retained donor
modules (937/a948/04ede/0dbf/e26/ca90) are hash-checked before preparation and
before/after execution, including the NE arena module at
`/home/user/wa-ne-arena-native/build/wine-assembly.wasm`. Dependencies reuse
the Darkstone node_modules tree; all 2,394 file hashes are checked against its
retained preflight receipt, itself pinned to SHA-256
`52d6d80b272fa670ef0a6c781bb4f3e7d8484d333bf0b2199a9ed106178faa30`.
No dependency installation or compilation is permitted by this controller.

Stage the three tools and committed inventory with relative layout preserved
under a separate controller directory, using scoped Boat exec/file APIs only.
After the root grant and independent idle/TTL check:

1. Run `node tools/fifa98-remote-startup.js --prepare` on the remote box. It
   refuses an existing destination, checks the admitted donor module, creates
   the exact source checkout and copies that module. No game runs here.
2. On the coordinator, `node tools/fifa98-transfer-fixture.js FIXTURE_ROOT`
   is a local plan only. With a transfer grant, append `--upload`: it uses
   `/home/user/.ascii/boat exec bx_9ef2wdsw` and explicit Node file operations
   to copy the 232 pinned files (231 payload files plus browser manifest).
   Chunks are bounded at 48 KB, final file hashes are verified, matching files
   are reused and mismatches stop without overwrite. Interrupted partial files
   remain visible for review rather than being silently replaced.
3. Run `node tools/fifa98-remote-startup.js` remotely under an outer
   `setsid --wait timeout 180s` envelope. It refuses pre-existing evidence,
   verifies idle/source/module/dependencies/fixture/free-space, then launches
   the registered game with explicit `--no-build --wasm=...`, a 90-second CLI
   guard and 120-second process-group timeout. The child starts in its own
   process group; its exact PID/PGID and terminal status are retained. Timeout
   or controller termination sends group SIGTERM, then SIGKILL after three
   seconds. Normal parent exit also cleans up surviving group descendants,
   with a bounded final process-group census. Independent idle is still
   required before releasing the lane. Inherited WINE/WA/NODE runner overrides
   are cleared and the matching region map is explicit. No inputs are sent.
4. Run `--postflight` in a separate remote invocation after the controller
   terminates. Recover `/home/user/fifa98-startup-evidence-1` before releasing
   the slot; inspect startup PNG/log and retain terminal failures. Publish ops
   `result.json` only after review. The controller leaves review pending.

Source checks passed JavaScript syntax, plan-only original inventory, and an
actual execution of the transfer helper with the Boat API mocked to isolated
temporary files: all 232 files transferred identically across multiple chunks,
the second pass reused them, and a changed existing file stopped transfer.
Actual small Node subprocess tests additionally passed normal exit-status
preservation, timeout of a TERM-resistant parent/descendant group, and cleanup
of a surviving descendant after normal parent exit. A mocked immutable-tree
test accepted original source and rejected changed physical bytes without
consulting the index.
No remote preparation or launch has occurred. Root must approve this immutable
controller revision before granting execution; a source-prepared route is not
an admitted live run.

## First startup receipt: attract-mode match, no input

Root granted controller revision `dc4b89b4db97ddf50124c3f076d0ad2f5ce255db`.
The staged controller SHA-256 was
`f37f3bc4e4f3dd3c771725129fd5025d4abe05dc683640a55c786975fcb9ac7e`.
The existing original fixture was transferred with the reviewed scoped Boat
exec helper; all 232 files including its manifest matched their pins. No
download, installer, licence choice or guest modification occurred.

Remote wrapper PID **277353** started at **17:06:08.133 UTC**. Controller
277358 launched CLI PID/PGID **277368** from the exact 7405 source with admitted
04ede module and matching map. It stopped normally at its 90-second guard:
1129 batches in 90.777 seconds, terminal status 0, no signal or forced cleanup.
Final terminal timestamp **17:07:39.786 UTC**. No input was sent.

Reviewed `startup.png` is a 640×480 rendered stadium/pitch, England 0 / Italy 0
at 00:00, “Tele Cam” and **“Demo Match”**, with officials running onto the
pitch. This is attract-mode match presentation. It is neither a menu nor
evidence of player control, and does not qualify the new-game lane. There is
no measured FPS. The log reports the Glide software backend, but this capture
does not independently qualify the rendering backend. The log also reports
554 abandoned critical-section parks; this is a retained counter, not an
established failure diagnosis.

Independent postflight at **17:07:56.250 UTC** passed: no active runtime
processes; all **6620 immutable source files**, **2394 dependencies**, **231
fixture files** and **six donor module hashes** unchanged. The runtime slot
was released. The local 60-second attach client timed out while the detached
run continued normally; subsequent terminal receipt proves its exit. Git
reported alternate-object-store nesting warnings, but immutable tree/physical
file checks passed before and after the run.

Recovered evidence:
`scratch/runs/20261015-fifa98-startup/evidence.tar.gz`, **1,845,227 bytes**,
SHA-256 `8603a25c34274f2b98eca81076631484c89a7854853860be52cd7d53c3fdabb1`.
All ten archived artifact hashes verified locally before image review.
Screenshot SHA-256:
`20a19e12a83a97f4f4703acf88c1635392f79966330e5d3a604fa1fa1f12475b`.
Run metadata labels this `startup-attract-demo`, with `gameplayQualified:false`.
The ops evidence checker found no invalid metadata or missing artifacts; its
sole containment failure is the pre-existing unrelated October 2 Zuma run.

Next action: prepare one ordinary key/menu observation to leave attract mode,
then inspect the resulting original controls/menu before selecting a match or
claiming player response. Exact menu route remains unknown. No input follow-up
was granted or executed as part of this startup receipt.

## Persistent browser/menu preparation after startup

Original `COMMON/FCENG.BIN` contains “Demo Match” at file offset `0x3b31`,
“Pause Menu” at `0x6407` and `0x6412`, and “Resume Match” at `0x6def`.
These are original interface labels, not keyboard bindings. The bundle has
no README or keyboard instruction document. The original executable's input
imports and message dispatcher were inspected, but that audit did not
establish a game-action mapping and supplies no reason to alter guest state.

The authored [Eric Dysinger FIFA 98 FAQ v1.02](https://www.cheatcodes.com/guide/faq-fifa-road-to-the-world-cup-98-pc-11899/),
sections 2 and 8, documents Escape for the pause menu, 1 for controller
selection, arrows for running, S for passing, D for shooting, A for lobbing,
and W for sprinting. This is an external PC guide, **not bundled instructions
or proof of this demo's behavior**. It supports one ordinary Escape observation
after the attract scene is re-reviewed; the actual demo response must be
inspected before further controls are used.

`tools/fifa98-browser-checkpoint.js` prepares a persistent, private browser
session without changing any file in the 7405 production checkout. It shares
the admitted source/module/fixture/dependency preflight, additionally pins the
Chrome files, and checks the actual HTTP module plus all 232 fixture paths.
The WebAssembly compile observer records the module object owned by `wine`;
its identity must equal 04ede before queued input is sent.

The helper derives a separate probe overlay from immutable Darkstone helper
commit `fc435473c71e7e5e7890b15482e6ecfe69048535`, verified against SHA-256
`f50ddeb743b8596da508c84f1abc0262ee9e1b22317fc106c259d8ac390ca973`.
Its only textual change adds ordinary `KeyS/KeyD/KeyA/KeyW/Digit1` to the
existing queue whitelist. Count, time, screenshot-containment and input
validation remain intact; raw commands and arbitrary queued eval are rejected.
The read-only renderer observer is separately pinned. The server is loopback
only on port 8321. Browser/source helpers are separate from the tested checkout.

Initial steps send **no input**: wait 90 seconds, capture `idle-a.png`, wait
three seconds, capture `idle-b.png`, then attest the owning module. The
420-second ordinary-input queue remains available so successive clearly
visible menus can be inspected without restarting the game. The browser
process group has a 480-second bound; use an outer `setsid --wait timeout 520s`
envelope. Server and browser groups have bounded TERM/KILL cleanup. The
controller may finish normally via `{ "quit": true }` in the next numbered
queue file; retain independent idle/postflight checks afterward.

After reviewing both idle captures and the actual module readout, the first
proposed command is one Escape press held 500 ms, release, a three-second
wait, and a fresh `escape-menu.png`. Inspect that result. Root authorized
autonomous ordinary visible match/controller/menu navigation within the
bounded session; that does not authorize unseen key sequences, licence
acceptance, or guessing hidden controls. Pause for review if any licence
choice appears. Input receipts and fresh screenshots remain mandatory.

For eventual gameplay evidence, first select a clearly identified human
controller through the original UI and reach a normal match. Capture an idle
interval, a held direction, a release interval, then the opposite direction
with the same identifiable player/ball. A changed animation or camera alone
does not count. Verify a pass or shot only after the actual controls match the
guide/UI. Keep this prospective route separate from the completed no-input
attract receipt; no browser or player-control claim has yet been made.

Preparation checks passed exact-base overlay verification, all permitted
ordinary keys and quit, rejection of raw/eval/F11/outside screenshots/too many
steps/excessive waits, initial no-input plan, JavaScript syntax and whitespace.
Only source preparation occurred after release of PID277353.

## Browser menu receipt, 2026-10-15

Controller commit 8119f6d1f4c9b17125e50a22be748970011376be ran in the
private persistent browser under wrapper PID 287054, probe PID/PGID 287083.
Fresh admission at 17:19:28 verified immutable 7405 source, dependencies,
original fixture, Chrome and all seven preserved modules. The owning browser
module was 04ede400070b3acbdcc2ad5f3c033bcf051e3d2da9a4d28a449324d23ab0ba17
(1,803,941 bytes). Actual outer bound was 650 seconds, child bound 480 seconds.

Two initial no-input captures showed the automated Demo Match advancing.
Queue 0 Escape opened Main Menu. Visible clicks then selected Match Select,
Friendly, and the team-selection checkmark (England versus Italy). Controller
Select showed four blank rows with left/right arrows, no named controller and
no visible continuation checkmark. One first-row left-arrow click and one
Enter press did not visibly assign a controller or advance. This establishes
ordinary menu input response, **not player-controlled gameplay**. Blank rows
alone do not establish failed device enumeration; source diagnosis remains.
Queue receipts 0 through 5 record those actions; queue 6 requested normal quit.
No licence choice, guest-memory write or engine change occurred.

Probe exited 0 at 17:25:37.992Z with no surviving group processes. Wrapper
287054 exited 0. Independent postflight at 17:25:54.287Z passed idle, immutable
source/dependency/fixture/seven-module pins and browser/helper identity.
Evidence is retained locally in scratch/runs/20261015-fifa98-browser and
remotely in /home/user/fifa98-browser-evidence-1. Recovery archive
/home/user/fifa98-browser-evidence-1.tar.gz is 4,661,792 bytes, SHA-256
2b2253fba1d3aacd754353807832f20c65b8b7a6f971220abf5b3c5d15516832.
It includes all menu captures, ordinary-input receipts, module identity, logs,
terminal and both postflights; artifact-hashes.json enumerates 38 artifacts.

Next step: inspect retained API/log evidence and original controller assets
before proposing another bounded ordinary observation or a semantic API fix.
No additional runtime is authorized by this report.

## Controller selection source audit and proposed observation

The retained console confirms Enter keydown/keyup (0x0d) and the menu mouse
messages reached the guest. Its four HTTP 404s name only build-info.js and
favicon.ico. Asset-cache messages stringify as [object Object], so this log
cannot prove which original controller sprites were decoded. Original
FEPACK/FCONTROL, CONTAROS and IGCNTROL ALL/PAK files are present and pinned;
IGCNTROL's compressed bytes include a keyb resource marker, not evidence of
its successful decoding. FCENG.BIN includes console-platform text as well as
PC labels; do not infer PC controls from all its strings.

The original PE's static imports include GetAsyncKeyState, GetKeyState,
GetKeyboardType and WinMM joyGetNumDevs/joyGetDevCapsA/joyGetPosEx. There is
no static DirectInput import (dynamic resolution remains possible). The
GetKeyboardType calls at guest VA 0x457c95/0x457ca0 only select a Japanese
layout for type7/subtype0xd01..0xd04. Admitted7405 returns enhanced type4 for
flag0; the call does not test whether a keyboard is attached.

Controller initialization at 0x4340a8 builds lists at 0x58d1cc and 0x58d1e8.
At 0x434141..0x43416c it inserts record0x58d204 with byte4=1/byte6=1 and
sets count0x58d1c1=1, before calling joystick discovery at0x4341e4. It also
adds a second type2 record after0x46f5c4, whose original body returns1.
Those record-type meanings are inferred, not proven controller identities.
The WinMM path at0x492f80 stores joyGetNumDevs in0x5ccfa0 and returns it;
zero skips its joystick loop. Zero joysticks alone cannot explain all rows
being empty, and no API change is justified.

Assignment moves records between the two lists: 0x433cb8 searches an
unassigned slot, and0x433d0c/0x433d1a transfer its selected record from
0x58d1e8 to0x58d1cc. The0x433f1c path compares available slot/list counts
and fills slot record pointers before iterating callbacks. These paths
prove additional assignment state exists, but static inspection has not yet
identified the ControllerSelect rendering/activation caller or actual live
list contents. Existing disassembly is retained as controller-source-disassembly.txt
in the recovered local run.

Proposed narrow observer tools/fifa98-controller-state.js reads980 bytes
from those source-derived guest records/lists plus joystick count. It first
requires the owning04ede module, imagebase0x400000, and exact initializer
bytes at0x434141; every guest byte uses the host's guest-address translator.
It performs no guest write, import wrapping, timer, pause or input. A changing
shared-memory snapshot is explicitly not atomic. Unit checks verify read
bounds, unchanged memory, and rejection of wrong module/signature/unmapped
addresses. This observer has **not been enabled in a controller or executed
on the remote original**.

Candidate next run, after source review and a new runtime grant: same pinned
browser/source/module, capture this snapshot once at MainMenu and once at
ControllerSelect, alongside existing screenshots and unchanged ordinary
menu route. Compare init/count/list headers and slot pointers; retain exact
bytes for source interpretation. If records exist and slots are assigned,
follow presentation/assets; if initialized records never reach the lists,
follow initialization/list operations. Do not fabricate devices or force
assignment. Additional input requires a documented activation handler or
clearly visible usable control.

## Reviewed-route controller-state capture preparation

tools/fifa98-controller-checkpoint.js is a separate source-only controller.
It uses fresh /home/user/fifa98-controller-evidence-1 and
/home/user/fifa98-controller-helper-1 directories and refuses overwrites.
It keeps immutable7405/04ede, seven donor checks, all fixture/dependency/Chrome
pins, private8321, the480-second child and independent postflight requirement.
Initial90-second/3-second captures remain input-free. The actual owning module
and initial scene must be reviewed before submitting commands.

reviewed-route.json records exactly five queue entries: Escape/main-menu
screenshot/state sample; MatchSelect click0.22,0.145; Friendly click0.84,0.295;
team checkmark0.952,0.825/controller screenshot/state sample; quit. Submit
numbered entries only after the corresponding scene matches the reviewed
route. There are no controller-arrow, Enter, Digit1 or gameplay inputs.
The original probe key whitelist is retained. Its sole overlay change adds
one exact evalfile path for the pinned safe observer. The observer's wrapper
catches exceptions and labels every sample nonAtomic; malformed receipts or
missing/failed samples are explicit in controller-state-samples.json. They
do not prevent normal process cleanup or imply a negative device finding.

Pending root runtime grant, stage the following exact files in a new
/home/user/fifa98-controller-capture-v1 helper tree, preserving relative paths
and refusing differing existing files. Hashes:

- tools/fifa98-controller-checkpoint.js: 1c825986e0b33e68d151ec6759dbd226648f4543acfba27d1985528d76a2c67f
- tools/fifa98-controller-state.js: 02eb7b1cfb13b62c0929b0354898f1e568e66203d95c151f5bfc0904436da282
- tools/fifa98-remote-startup.js: 133ae513de4b08daccd2f69d7fa9c0ec5baf37108742f518bbccdb3a87fcb5ce
- tools/fifa98-preflight.js: 5e4b68eaa4a1f3fb5b215398fd5d9d74bf415b05c2113c4b629fbc1bcf438bdc
- docs/fixtures/fifa98-demo-inventory.json: 5a7a2cb7bcd23bc3e5a31df9fec649c611d737599d2a9893c711d2735daaadab

Launch via scoped Boat exec only:

```text
boat exec bx_9ef2wdsw --detach -- setsid --wait timeout 650s node /home/user/fifa98-controller-capture-v1/tools/fifa98-controller-checkpoint.js
```

No build is invoked; only the admitted module is served, HTTP-hashed and
attested against the owning WebAssembly module. After terminal, independently
call this helper's exported startup preflight, verify all Chrome/probe/state
and wrapper hashes, preserve a new postflight receipt, and recover the whole
evidence directory plus archive hashes before releasing the runtime.

Tests: controller wiring uses the actual immutable probe validator, confirms
exact route/two snapshot positions and initial no-input, rejects changed
source hashes and unauthorized eval paths/keys/excessive waits/counts, and
executes the safe wrapper's missing-identity/throw paths. The raw observer
tests verify980-byte bounds, unchanged memory and mapping/signature rejection.
No remote staging, launch or guest observation occurred during preparation.

Environment correction: the private server and browser probe now share one
filtered environment object. Both strip WINE_*/WA_*, NODE_OPTIONS and
NODE_PATH and use the pinned Chrome path. The staging manifest above reflects
the corrected controller hash; no remote files have been staged.

## Controller-state capture receipt, 2026-10-15

Exact e5c7a2f720b32bb9b330df2e3d9a9b2204370e75 controller ran under
wrapper307000 at17:46:35.019Z; probe307029 exited0 at17:49:57.358Z.
Owningmodule04ede was attested before ordinary input. Each current screenshot
was reviewed before the next approved route entry: Escape/MainMenu,
MatchSelect, Friendly, team checkmark/ControllerSelect. Queue4 quit normally;
no controller-arrow/Enter/Digit1 or other additional input was sent.

Both980-byte snapshots passed module/imagebase/originalcode guards and are
explicitly nonAtomic. At both MainMenu and ControllerSelect, init=1 and
recordCount=2; the available list has count2/head0x58d204/tail0x58d210.
The linked records retain tags/subtypes1/1 and2/2, ordinal0/1; joystickcount0.
The assigned list count remains0. In mode0, slot pointers change from all0
to[0x58d204,0x58d210,0,0], while assignedcount0/unassignedcount4 persist.
Other modes retain zero slot pointers. Thus initialized records exist and
reach menu slot pointers. Missing enumeration alone cannot explain the
blank rows; no joystick API change is justified. These bytes do not prove
record meanings, presentation correctness or player assignment.

Reviewed ControllerSelect screenshot remains four blank rows with paired
arrows and no continuation button (SHA-256
f5b2e9ab3863754f4e0e0ce5d94a824ab24c31c27a81ba8332a4b4a3e280541b).
Next source work follows the presentation/activation consumer of those slots
to distinguish eligibility from omitted icon/resource rendering. Do not infer
that an invisible populated row authorizes a guessed control.

Independent17:50:16.560Z postflight passed active[], immutable7405 source,
dependencies, fixture, all seven prior donor modules, Chrome and helper pins.
It additionally verified Outlaws wa-ne-invoke-native module d6187fedf42d5973
and Darkstone wa-darkstone-paired module9b57583c1ca8887f, all6644 Darkstone
source rows plus generated map/build artifacts, and108 retained evidence
files unchanged against fresh admission. Wrapper terminal0 and no surviving
probe group were independently confirmed. Runtime was explicitly released.

Local evidence: scratch/runs/20261015-fifa98-controller. Remote evidence:
/home/user/fifa98-controller-evidence-1. Archive .tar.gz is4,802,204 bytes,
SHA-256 b273b9ce6838c6f16064893b2369a3e9641ec62fb7232ee95373b84d482cfff8,
with36 enumerated artifacts. Raw samples, route/input receipts, captures,
source/pin pre/postflights and interpreted capture-review are retained.
No gameplay, FPS, audio or renderer/backend qualification follows.

## Original horizontal activation gate and prepared follow-up

Original-code proof bytes and hashes are recorded in
fifa98-controller-activation.json against EXE901b23b4. ControllerSelect setup
0x44ce40 calls0x43e928 and connects drawing callbacks0x44d038/0x44cfc0 via
0x43e900. This iterates a separate UI-record list at0x5aef60; available
device records and mode-slot pointers alone do not prove a visible UI record.
The setup changes flags on the named layout objects before these callbacks.

Screen handler0x44cb58 dispatches event0x63 at0x44cd76 through0x43e808 to
0x43e494. When the matching UI record is absent,0x43e6cf extracts the
direction nibble. At0x43e701, test bl,0x0c requires horizontal movement;
otherwise it returns. Passing the gate creates a UI record through0x43e1dc,
then calls assignment0x433cb8 at0x43e793 and invokes drawing callbacks.
The first device's keyboard dispatch table at0x52d70c selects0x433480.
Its original scan table0x52d664 maps0x48/0x50/0x4b/0x4d to1/2/8/4;
the last two are Left/Right arrow scan positions and satisfy the gate.
The poll reads the game's key-state table through0x456794. This is concrete
source support for a horizontal keyboard activation test, not a claim that
the current emulator correctly delivers those states.

The blank idle rows can therefore be consistent with the original waiting
for horizontal keyboard activation. Earlier mouse clicks and Enter did not
exercise this path. A missing-resource/rendering defect is not established,
and no input API or joystick patch is justified by current evidence.

Prepared --assign-left mode keeps the reviewed route and unchanged observer,
but uses fresh /home/user/fifa98-controller-evidence-2 and
/home/user/fifa98-controller-helper-2. After the ControllerSelect before
screenshot and sample, its next proposed command holds ArrowLeft500ms,
releases, waits2s, then captures controller-left.png and the same980-byte
read-only snapshot. The final template command quits. Initial no-input
scene/module verification and review before each menu transition remain.

Root authorized continued ordinary navigation in the same bounded session
if a visible assignment enables continuation. Inspect that screen before
using its actual control. If a normal match is reached, compare idle versus
held/released/opposite arrows on an identifiable player and test guide-backed
S/D only when appropriate. Assignment mode adds only KeyS/KeyD to the
original queue key whitelist; no extra action is prequeued, no blind key
sequence, licence choice or forced assignment is authorized. Queue420s,
child480s and outer650s limits are unchanged. NonAtomic/failed samples stay
explicit; more than the three planned snapshots require review of their
labels rather than treating the exact-count completeness flag as proof.

Pending new runtime grant, stage the same five-file set from this new commit
under /home/user/fifa98-controller-assign-v2. Controller SHA-256:
c166bebd0edcf52ed931f7196b48a203ea4fc58da7336319f487e5aacab2df40
Other four file pins remain those above. Launch:

```text
boat exec bx_9ef2wdsw --detach -- setsid --wait timeout 650s node /home/user/fifa98-controller-assign-v2/tools/fifa98-controller-checkpoint.js --assign-left
```

Fresh admission and independent release must additionally preserve the new
Outlaws d6187 module and Darkstone9b575 source/map/build/evidence, as in the
307000 receipt, plus any later admitted donors. No remote staging or launch
has occurred for this follow-up. Tests cover both modes' actual validators,
fresh paths, exact one-arrow sequence, unchanged observer, initial no-input,
permittedS/D and rejectedA/W/Digit1/F11/foreign eval paths, and all prior
time/path/count/environment guards.

## External preservation preparation for the queued activation run

The reviewed e9f browser controller and its five-file staging set remain
unchanged. tools/fifa98-preserve-external.js is a separate read/hash-only
receipt helper (SHA-256 54b0827e6953a112889170345ad799efffabde7572fab2ce347c3256bda45236). It never launches a process or touches
guest state. Capture accepts hash-pinned JSON manifests, selected array keys,
explicit file pins and evidence/helper directory roots; validates existing
pins before taking a snapshot; hashes symlink targets without following them;
deduplicates identical paths and rejects conflicting pins. Verify rechecks
every captured file and writes a fresh receipt. Source/evidence rows are
bounded to30000 and directory recursion to20. Existing output is never
overwritten. Tests cover manifest/source/symlink tampering and fresh output.

The prior verified external-admission receipt can supply preserved Darkstone
source/map/build/evidence and extra donor rows: remote
/home/user/fifa98-controller-evidence-1/external-admission.json, SHA-256
e31eb3cd257377166619aef9834971270f070edc2c74d3890dbae7ef83acd5c9, keys
extra, darkstoneSource, darkstoneArtifacts, darkstoneEvidence. This is only
the prior baseline. The current corrected locomotion source manifest and
fresh evidence/helper roots must be added from the explicit release receipt
before admission; absence of a running process is not that release. Keep
Outlaws076844/d6187 source/module pins and any later donor receipt current.

A capture configuration has manifests:[{path,sha256,keys:[arrayKey]}],
pins:[{path,sha256}], roots:[absoluteDirectory]. Omitting keys requires the
manifest itself to be an array. Run the separately staged helper with
--capture CONFIG ADMISSION, then --verify ADMISSION POSTFLIGHT after the
normal browser terminal and independent idle check. This preservation check
supplements the controller's immutable source/dependency/fixture/module and
Chrome checks; it does not replace those or attest gameplay. No remote
reads, staging or capture were performed while preparing this helper.

## Original keyboard assignment observed (2026-10-15 18:20 UTC)

Reviewed e9f461 controller with c6e79c external preservation ran as wrapper
323637/probe323682, exact source7405b3f and admitted04ede module. The ordinary
Escape > Match Select > Friendly > team confirmation route reached Controller
Select. One ArrowLeft held500ms and released made a keyboard sprite and
`Config. 1` appear on England's side. Three guarded read-only nonAtomic
samples (MainMenu, ControllerSelect, afterLeft) show global assigned count
0→0→1, mode0 assigned0→0→1 and unassigned4→4→3. Existing keyboard/mouse
slot pointers persisted. This directly supports the original horizontal
activation gate; neither missing enumeration nor missing keyboard artwork
explains the initial blank rows.

One ordinary Enter held100ms and released did not advance after2000ms.
The input log shows VK0x0d delivered. No player-controlled match was reached;
next source work follows the original continuation/confirmation handler.
Do not replace controller state or add enumeration stubs. Samples remain
nonAtomic and establish only the captured fields, not all state transitions.

Probe terminal0 at18:20:58.181, no process-group survivors. Separate
postflight18:21:20.237 found active[] and preserved6620 source,231 fixture,
2394 dependency files, original7 module pins, Chrome/overlay pins and6893
external rows including current Darkstone locomotion evidence and Outlaws
native donor. Recovery verified all43 artifacts. Remote evidence is frozen:
/home/user/fifa98-controller-evidence-2; archive5637101 bytes, SHA-256
abcaed78878554925005d33c4893a6ec9e44865597943b0a6a08b18ed9be6ae7.
Local recovery: scratch/runs/20261015-fifa98-activation (archive, extracted
raw receipts, decoded-samples.json, capture-review.json and result.json).
controller-left.png SHA-256
bc57ed404ed36e62c0f3280d2da65af1a4768f151c2f7b7ccb46b40660584d65;
controller-confirm.png SHA-256
ac3b0b3c0f83d411f61431f8f80b6bcd74417215008a87e7be517b916d56ba26.

## Source-backed mode2 readiness follow-up (queued, not run)

This supersedes the unrun S-key candidate in3399ce8. ControllerSelect setup
43e928 calls437ed0(2), while keyboard action polling4334a0 requires mode1.
Consequently S is not the demonstrated readiness route for this menu.
No runtime was spent on the superseded candidate.

The original handler has a second gate:44cbd4 calls43e40c, checking readiness
bytes5aef24 for active modes. Mode2 producer4379dd calls433f1c, which polls
assigned and unassigned slots through433a50. After normal device packing,
433b76 calls46f738 for cached mouse state. Nonzero mouse buttons at433b7b
cause433b82 to OR packetbit14, independently of keyboard action polling.
Existing assigned-row code43e680 tests this bit;43e690 sets readiness5aef24.
Mouse receiver453708 converts left-button flag1 and calls46f654, storing
cached buttons at5c2eac. Exact bytes/ranges and hashes are retained in
fifa98-controller-readiness.json against original EXE901b23b.

The next test is one ordinary click on the visible assigned keyboard icon.
Reviewed screenshot bounds x190..370,y385..450 and canvas rect
x10,y194,width940,height668 put normalized(.28,.33) at(273.2,414.44),
inside the icon. Existing canvasclick validates fresh actual input and
presentation geometry, moves, holds left button60ms, then releases.
Inspect the current assigned screen before sending it; do not infer unseen
state or retry blindly if it does not advance.

--ready-click preserves the reviewed route/limits and uses fresh evidence-3
and helper-3 paths. The next queued command is canvasclick:0.28,0.33,
wait3000, controller-ready.png and the unchanged guarded observer; four
samples expected. Initial90s+3s idle, immutable source/module, filtered
environment, owned process groups, browser480s/queue420s/outer650s and
independent release remain unchanged. No new allowed actions or emulator
changes. Controller SHA-256:
11257a6d26c5e724a9dac912f9142cfb7b6894f8cf6def64c036f4c0be06d366.
Other four source/fixture pins and c6e preservation helper remain unchanged.
Stage to a fresh own directory only after runtime grant, preserving current
source/donors and all newer runtime evidence, then invoke:

```text
boat exec bx_9ef2wdsw --detach -- setsid --wait timeout 650s node /home/user/fifa98-controller-ready-v3/tools/fifa98-controller-checkpoint.js --ready-click
```

Each action stays queued for screenshot review. Ordinary visible continuation
and guide-backed player arrows/S/D may follow if a match is reached; preserve
idle/held/released evidence. Tests execute the actual validator for the exact
normalized click, fresh paths, unchanged observer, initial idle, foreign eval
rejection and existing bounds.

### Local ready-click checkpoint, 2026-10-18

Run `20261018-fifa98-local-static-identity` uses main `dddfa4d6a` and canonical module `3b5655d5d7e6046bfaa21c90d39abe34a279eff8957700f284282cd6b0fe98e3`. Original keyboard Config.1 assignment and ready click reach Stadium Select. Play does not advance after the initial reviewed click and one ordinary move/dwell follow-up. Cursor behavior suggests an input-coordinate issue, not yet proved. No match or controlled gameplay claim. Browser/controller/supervisor/tool exit0, owned PIDs absent, server closed, source pins and231 original fixture hashes unchanged. The module differs from earlier failed harness runs, so progress cannot be attributed solely to the review-gate correction.

## 2026-10-18 automatic pointer lock expiry

Merged fix `12d9d9751` releases only automatically acquired locks after guest capture expires; explicit profiles, DirectInput capture and external locks retain ownership. Focused lifecycle/latch and browser cache graph tests pass. Original evidence `scratch/runs/20261018-fifa98-auto-pointerlock-fixed-reserve` uses source `2ff28b92`, module `ce2cb0af121e6f904f4af2b6d77f171350df3663498dd790de82d277eb31a164`. Ready acquired lock, Stadium Select expired it, ordinary absolute Play input reached an active England/Italy match. Root reviewed guest-12.png and guest-13.png (Escape Pause). Browser/controller/supervisor exited0; source/controller/original pins unchanged, port closed and PIDs absent. Individual player control, audio and FPS remain unqualified. Prior reserve-guard failure is retained separately. Earlier diagnosis used module05a194de, so original before/after is not a matched-module causal experiment; source regression includes negative control.

Follow-up `20261018-fifa98-player-control-prep` reached match and captured idle/ArrowUp frames, but kickoff/camera state differed and opposite input was not captured: individual control remains inconclusive. Guard sampled 1,837,821,952 free bytes (already below2GiB) and killed its owned browser; cause of abrupt disk use is unknown. Browser SIGKILL/controller1 observed; outer exit code unknown. Independent postflight confirms three PIDs absent, port closed and all source/controller/231 original pins unchanged. Evidence retained, no identical retry; source-only peak/admission audit precedes another browser.

## 2026-10-18 bounded control follow-up

Run `20261018-fifa98-control-resume` retained source2ff28b92/modulece2cb0af. Match reached; root reviewed control-11-before.png showing Inzaghi/referee cutscene. ArrowUp and independently released key (1007ms) do not establish player motion. Opposite input was never dispatched before270s cutoff. All four exit receipts are0; independent PIDs absent/port closed/13production+8controller+231fixtures unchanged. Disk minimum4,190,121,984B; allocation log hit1MiB cap, attribution incomplete. No audio/FPS/control qualification.

Retained PLAN-NEXT.txt proposes seven ordinary reviewed menu inputs, Play by120s/match150s targets, then comparable live-play idle/ArrowUp/ArrowDown with fresh reviews and independent release. Reject cutscenes, set pieces, changed selected players/camera. Previous25s review-to-dispatch delay lost the kickoff state; no blind coordinate replay or longer unchanged run is justified. Runtime grant still required.

Follow-up `20261018-fifa98-liveplay-control` reached Play at89.441s but controller read a partially written command.json at100.424s. Browserexit0; controller/supervisor/outerexit1; PIDs absent,portclosed,pins/231fixtures unchanged,minfree4,487,061,504B. This is a harness publication race, not a guest regression. Same-directory exclusive temporary JSON plus rename now publishes commands atomically; single publisher only, existing review tokens/gates retained. Two tests (including100 concurrent-reader256KiB publications) pass independently at root. Helper SHA25636b4fab7 prefix retained in failedrun with tests and usage; fresh `20261018-fifa98-liveplay-atomic` uses unchanged controller/runtime with this publication method. Qualification pending.

Atomic follow-up `20261018-fifa98-liveplay-atomic` reached match with stable command publication. Root inspected control-18-before.png: ringed England10 on normal pitch. Camera panned during idle, subsequent cutscene/setpiece received no arrows; no causal movement proof. Browser2153078/controller2153018 exited0, outer94398 exited143 and supervisor2153010 receipts missing; first recorded controller PPID1 was16:18:08.231Z. Cause unknown, not a fully normal exit chain. IndependentallPIDs absent/portclosed/source+controller+publisher+231fixtures unchanged; minfree3,895,861,248B, no guardkill. Revised plan permits ordinary setpiece aiming/restart input with honest response-only classification, prompt directional input when liveplay appears, and keeps locomotion qualification separate. Secondary move-list transcription suggests S pass; no original demo manual recovered. No automatic retry.

Ordinary-action run `20261018-fifa98-ordinary-action` captured S at visible kickoff/keeper restart, six arrow trials and idle. Root reviewed ArrowUp20 before/sample750/released500: England5 changes position relative to penalty-area landmarks; ArrowDown13 shows selected-player movement but different identity. Evidence supports useful directional-response observations; independent acceptance review pending, no full-playability claim. All browser2170859/controller2170827/supervisor2170819/outer81923 exits0; independentPIDsabsent/portclosed/pins+231fixturesunchanged. Minfree3,452,895,232B; postfree4,205,780,992B below4GiB newbrowser admission. Telegramphoto1452 delivered reviewed20 sample750 with limitedcaption. No audio/FPS/device qualification.

Independent evidence review accepts the limited scope: match gameplay reviewed and ordinary keyboard actions exercised with visible selected-player directional response. Control20 retains ringedEngland5 throughout and displacement relativepenaltyspot/boundary differs from camera motion; Down13 corroborates, idle14 supports. A matched sameplayer idle/opposite trio is not required for this scope. Continuing movement afterrelease means no stop-on-release claim; exclusive movement causality/comprehensive controls remain unqualified. Registration exists; touchlayout is still absent and is the remaining core-task implementation, with audio/FPS/device separate.

## 2026-12-12 fresh browser attempt: current player control unresolved

Run `fifa98-browser-first-player-runtime-fix-20261212T3984` did **not**
reach a current controlled match or prove a player response. No gameplay
direction was sent, no production fix was made, and no causal RED/GREEN
experiment or already-working qualification is claimed. The historical
touch-layout statement above is superseded: `fifa98_demo` already has its
minimal d-pad, Pass/Restart and Menu layout. It was preserved without adding
another layout.

All three fresh Chrome 151 sessions used published main
`14cffe0ea6524b63d05645730ad4ff453b090c5c`, module
`6472e43860d8b9d655c3ba351521ddfc4b65b6d954808d81deb39b3af52a4a99`
(2,786,022 bytes), with the registered app, default Worker/deadline clock,
enabled audio and registered renderer. The owning module identity and all
157 compiler inputs were verified. The served source/static/original paths
matched their pins (206, 190 and 190 unique paths respectively). No cursor,
capture-ownership, renderer, clock or game-profile workaround was applied.
Audio contexts were observed running at 22050 Hz; audio quality and the
internal graphics backend were not qualified.

The partial installed tree had 116 original files. The manifest fetcher
downloaded the exact `FIFAWC98.zip` and verified its pinned SHA-1
`922b626954495cc441cbe9bd9f88f6727bdf69ac` in run-owned staging. Only the
115 missing pinned files were copied into the candidate. All 231 original
files/configs, 23,411,290 bytes, subsequently passed the full inventory,
manifest and PE preflight, including exact tree membership. The absent
candidate browser manifest was served from an identical run-local copy
(`31400c955692e4323ae363a895d2e53879a596eb868ee1640e918334fe4ad909`);
it was not written into the candidate. Runtime VFS/registry state remained
session-only. No installer, EULA choice, guest-code inspection, dump or patch
was used.

The first session used ordinary Escape, Main Menu / Match Select / Friendly
clicks and team confirmation. ArrowLeft down/up for keyboard assignment
eventually showed the keyboard at Config. 1 on England's side; an incidental
mouse assignment appeared on Italy's side. No Ready click or match followed.
A separate pointer-move helper omitted Puppeteer's `defaultViewport:null`
on attachment, inadvertently resizing the viewport and blanking the game
canvas. This is a retained harness deviation, not an emulator diagnosis.
That scope was stopped before another session was launched.

The second session kept its viewport and used controller-owned pointer
movement. Selecting Friendly briefly showed “Connection Terminated”, then
returned to Match Select. Subsequent Escape/back-control observations did
not establish further progress. A read-only host inspection found a current
renderer pointer, no active input event and an empty input queue; it did not
prove a GetCursorPos or capture bug. The third fresh ordinary attempt kept
the first session's immediate-click timing, but stayed at Main Menu despite
reviewed Match Select clicks and Enter. Both were closed as inconclusive.
These observations do not establish a common emulator root cause, and no
further runtime was launched after the final stop.

Node 24.18.1 locked `tools/build.sh`, original inventory verification,
browser Worker input/focus, host Stop and `check-load-pe-callers` passed.
Two additional **untracked historical** tests failed unchanged:
`test-pointer-lock-release.cjs` (repeated unowned button-up) and
`test-pointer-lock-pending-cancel.cjs` (cancelled acquisition). Their logs and
source patches are retained; they were not retried, edited or used to change
the frozen input policy. They are not a matched FIFA blocker reproduction.

All three browser/native runtime exits were zero, with Stop acknowledgements,
memory released, no pinned memory, stdout/stderr EOF and profiles removed.
The ten supervised scopes had no tracked leaks; all 205 recorded process
identities were absent at closure. No Boat box was created (box ID, state,
expiry and stop receipt are null). Selected PNGs, balanced preparation-input
receipts, failures, source/module/original pins and closure records remain
in the run directory; `result.json` is published last. The requested
Config. 1 → Ready → Stadium Play → one selected-player directional response
remains unachieved on this attempt.

## 2026-12-12 bounded Main Menu / Match Select consumer diagnosis

Run `fifa98-menu-input-runtime-cause-fix-20261212T4000` remains **unresolved**.
It establishes a narrower delivery path, not an actual API fault, production
fix, causal RED/GREEN result, or proved ordinary-route correction. Ready,
Stadium Play and a current match were not reached; zero gameplay directions
were sent. No original demo manual was recovered; the original visible menu
labels and previously documented route supplied the actions, without claiming
manual instructions that are absent from this fixture.

One fresh Chrome 151 scope used published source
`2dfbc6697d12c965c4f781366ff8da79ea5fc06f`, module
`a25f1742ccd4cc326cc1e065f0940225271616ffba11d42745f4bd0fef53c29f`
(2,786,251 bytes), all 157 matching compiler inputs, the registered app,
default Worker/deadline clock, registered renderer and running 22050 Hz audio.
All 190 served paths matched their pins; all 231 original files remained
unchanged. No installer, config write, EULA choice, guest-code inspection,
dump, patch, multiplayer or external network route was used.

Escape opened Main Menu. A trusted 90 ms Match Select click at browser
`(147,279)` entered the renderer at `(137,85)` and mapped through its existing
presentation transform to guest `(128,69)`. Renderer receipts show HWND
`0x18001`, button masks 1 then 0, and dequeued WM_MOUSEMOVE / WM_LBUTTONDOWN /
WM_LBUTTONUP with matching coordinates. Main Menu remained visible at the
post-action observation. A second diagnostic click within the same visible
control at browser `(170,279)`, guest `(149,69)`, opened Match Select.
These observations do not isolate why the first click failed to advance.

Read-only public MSG observations at DispatchMessageA entry identify the
expected coordinates, HWND, message and wParam. The next GetMessageA entry
follows each button dispatch. Existing native pump observations on all eight
owning CPU Workers identify **real TID 2** as the sole observed message
consumer, matching the HWND's published creator. TID 2's retained dispatch
record names WM_LBUTTONUP; its subsequent GetMessage is parked with yield 7.
This establishes delivery through the owner's public message pump and return
to that pump, not the application's internal menu acceptance or a measured
WNDPROC LRESULT. Main-instance registers were not substituted for the actor.

A single Friendly click at browser `(589,357)`, guest `(541,142)`, likewise
reached DispatchMessageA with the expected down/up pair. The initial capture
still showed Match Select; a later observation showed Friendly highlighted
with the cursor there, but no team/controller screen. No further click,
longer hold, Enter retry or new runtime followed. No Connection Terminated
graphic occurred in this scope, and no transport diagnosis follows from the
earlier scope's graphic.

The observer forwarded input unchanged and left coordinates, focus, capture
ownership, profiles and the default clock intact. Its API forwarding/logging
adds overhead, so it cannot establish a timing cause. The selected DirectInput
API names mistakenly used `IDirectInputDeviceA::...` instead of the current
table's `IDirectInputDevice_...`; **DirectInput absence is not proved**.
Native field snapshots use separate asynchronous reads and are not atomic.
Document-level DOM mouseup coverage was incomplete because the window capture
handler intercepts game releases; exact renderer up/mask-zero and public WM
receipts establish those releases. Both diagnostic limitations and helper
validation failures are retained, without policy changes or endpoint retries.

Stop completed at `2026-12-12T11:00:46.532Z`: guest memory released, no pin,
browser exit 0, both pipes EOF, temporary profile removed, server closed.
All 100 recorded process identities across three supervised scopes were
absent at closure. Node 24 locked full build, Worker input/focus, host Stop,
original inventory and `check-load-pe-callers` passed. The validation build
included the other worker's GetVersionEx WIP and is recorded separately from
the pinned runtime module. Frozen pointer tests and all frozen/rejected
actions were untouched. No Boat box was created; ID/state/expiry/stop receipt
are null. The next uncertainty is the application's menu acceptance after
correct WM dispatch; this run supplies no generic repair for it.

## 2026-12-13 menu consumer observer audit

[The bounded 4712 audit](fifa98-menu-consumer-20261213.md) identifies the
COM API-ID prefix required for correct DirectInput tracing and why ordinary
WNDPROC returns are outside the multimedia callback feed. Authored public
browser controls retain actual returns on TIDs 1–16, with explicit controller
failures and qualification gaps. Zero originals ran; menu acceptance remains
unresolved and no production fix is claimed.

## 2026-12-13 qualified consumer controls, bounded original route

[The 4728 follow-up](fifa98-qualified-menu-consumer-20261213.md) closes COM
return-output, actual owner rejoin and current-module execution gaps on
published `5acd18b0a` / module `9a41a060`. Its single actual original reached
Main Menu, then returned to Demo Match after one Match Select preparation
click. Zero Friendly clicks ran; the consumer diagnosis remains unperformed,
with no API RED or production fix. Normal primary Stop/memory ACK and Chrome
EOF are retained alongside an outer flock SIGTERM of unknown origin.

## 2026-12-13 observer armed before the first preparation

[The 4744 attempt](fifa98-first-menu-consumer-20261213.md) armed the observer
before Escape and verified Main Menu without a manual analysis pause. Its
run-only renderer logger then made the page sample unserializable after the
pointer move, before any Match Select DOWN/UP. One original closed with
helper failure, memory-release ACK and Chrome EOF; no retry or emulator patch
followed. The first transition and original DI/WNDPROC results remain unknown.

## Serializable renderer receipt attempt, 2026-12-13

[Scalar logger diagnosis and bounded stop](fifa98-serializable-menu-consumer-20261213.md)
reproduces the old logger's circular process graph/CDP undefined failure and
validates corrected real hover receipts. The sole compact smoke stopped on
an incorrect `(80,80)` coordinate oracle; actual mapping was `(79,79)`.
No DOWN/UP qualification or original run followed. MainMenu → MatchSelect
remains untested; no production API fault or repair is claimed.

## Scalar held/UP qualification and precise original stop, 2026-12-13

[The 4760 follow-up](fifa98-complete-menu-consumer-20261213.md) completes
actual CDP scalar held/UP, callback-return and DI controls with an independent
interior-pixel geometry oracle. Its one original verified Main Menu twice and
returned a valid hover receipt, then a stale Worker evaluation stopped it
before DOWN. The run-only lifetime selector was repaired and qualified in
authored controls; the original stayed closed. Match Select acceptance and
post-Escape original consumer results remain unknown; no production fix.

## Qualified live Worker controller: Main Menu → Match Select

[The 4776 follow-up](fifa98-live-worker-menu-consumer-20261213.md) completed one
actual Match Select click with the corrected current-membership controller:
89.945 ms trusted hold, 533 ms after stable Main Menu, real owner TID 2,
valid held/UP scalar and actual callback returns. The reviewed after-image
shows Match Select and Friendly. Retired endpoint 7 was skipped and replacement
9 separately armed. No Friendly click, gameplay or production patch followed.
Evidence: `scratch/runs/fifa98-live-worker-menu-consumer-20261213T4776/`.

## One Friendly consumer diagnostic, 2026-12-13

[The 4780 follow-up](fifa98-friendly-menu-consumer-20261213.md) made one
88.085 ms Friendly click 728 ms after stable Match Select. Real owner TID 2
returned from DOWN and UP with EAX 0 and matching PC/ESP; held/released scalar
receipts passed and seven uncapped observers counted no DI calls. The final
image remains Match Select with Friendly highlighted. A highlight-sensitive
classifier stopped the post-window early, 395.975 ms after UP; its false
transition flag and offline correction are retained. No team/controller page,
API repair or further original attempt is claimed; target 4000 stays unresolved.
Evidence: `scratch/runs/fifa98-friendly-menu-consumer-20261213T4780/`.

## Full Friendly observation reaches Team Select, 2026-12-13

[The 4792 follow-up](fifa98-friendly-settled-consumer-20261213.md) corrects the
white/yellow same-page classifier and retains the complete released window.
One 88.420 ms Friendly click reached the independently reviewed England/Italy
Team Select page; the final sample was 5,082.625 ms after UP. Owner 2 returned
EAX 0 for both button dispatches. Seven uncapped endpoints counted no selected
Win32 mouse queries or DI calls during the bounded interval. No team choices,
gameplay or production repair followed; the broader 4000 target remains open.
Evidence: `scratch/runs/fifa98-friendly-settled-consumer-20261213T4792/`.

## 2026-12-13 controller continuation to Stadium Select, assignment unverified

[The bounded first-player-response attempt](fifa98-browser-first-player-response-20261213.md)
reached England/Italy Controller Select with four blank rows, then Stadium
Select after one visible first-row left-arrow click. Keyboard Config. 1,
human assignment and Ready were not observed; it stopped before Play with
zero original Digit1 or directional inputs. One earlier misidentified circle
click and the corrected documented team-confirmation click are retained.
No production fault/repair or player-control qualification was established;
outer-wrapper SIGTERM and review-latency limitations remain explicit.

## 2026-12-13 prompt assignment attempt stopped at Main Menu

[The 4808 prompt assignment attempt](fifa98-prompt-keyboard-assignment-20261213.md)
used current published source/module and prepared a blank-Controller-Select
Digit1 stage without a Config. 1 precondition. Its single original reached
Main Menu, but the known Match Select click did not yield a classified Match
Select page within the bounded wait. Actual owner DOWN/UP returns and Main
Menu header comparisons are retained; the transition cause remains unknown.
Controller assignment and player response were untested. The failed scope
closed with memory release, Chrome exit 0 and recorded PID absence; no
production fix or second original followed.

## 2026-12-13 actual executed menu consumer

[The 4816 consumer diagnosis](fifa98-executed-menu-consumer-20261213.md)
traces owner 2's mouse stores through main TID 1's reader, queue/menu
update, target release callback, screen dispatch and executed acceptance
return with changed active-menu scalar. Raw end-window frames confirm
Match Select after the full bounded observation. No emulator fault was
proved. An owned stale-latency assertion stopped before Friendly DOWN;
its corrected fresh-validation helper passes finite controls, without a
second original. Keyboard assignment and player response remain untested.

## 2026-12-13 fresh-screen route reaches Team Select

[The 4828 fresh-screen route](fifa98-fresh-screen-keyboard-route-20261213.md)
uses the corrected 4816 helper and reaches England/Italy Team Select with
all three menu clicks within three seconds of current-screen validation.
The single specified `(.952,.825)` confirmation reaches owner 2 at client
`(608,426)` with actual DOWN/UP returns, but verified Controller Select does
not follow within eight seconds and the final raw image remains Team Select.
No Digit1 or later input runs. The older 4800 continuation includes other
actions and an extra center-position release; its success does not isolate
this click. Cause remains unknown, with no production defect or retry.

## 2026-12-13 TeamSelect confirmation point hits a passive footer

[The 4840 consumer diagnosis](fifa98-team-confirm-consumer-20261213.md)
proves main input reads the down/up coordinates `(608,426)`. Actual hit-test
RET PC/ESP pairs return AL 0 for the rightmost footer button, whose Y range is
370–418, and AL 1 for a passive footer object with callback 0. The specified
point misses every retained callback-bearing target. Its one original retains
all 32 bounded post frames as Team Select; no Controller Select or keyboard
input follows. The global trace cap loses later detailed acceptance records,
so closing counters/caches are not substituted for exact acceptance tuples.
No emulator defect, production fix, corrected-target run or gameplay success
is claimed.

## 2026-12-13 Corrected footer mapping, pre-confirmation guard failure

[The 4848 corrected-target run](fifa98-corrected-team-target-20261213.md)
maps through current content geometry and the renderer's actual inverse.
Ordinary host events reach guest `(609,393)`, inside the current rightmost
footer button; exact natural hit-test RET PC/ESP returns AL 1 and a later
main-reader receipt reports that button as hovered. An overly strict harness
guard required the updated hover pointer in the earlier hit-return row and
stops before confirmation. Its correction passes offline retained-receipt
replay and negative controls but has not run in an original game. No second
original, Team Select click, Digit1, emulator fix or player response is claimed.

## 2026-12-13 ordered-hover wiring, late Match Select transition

[The 4860 ordered-hover attempt](fifa98-ordered-hover-first-player-20261213.md)
wires the corrected helper before launch and passes a finite retained-receipt
replay through the actual exported route. Its sole original stops before
Friendly: the end-window image is Main Menu about 4.97 seconds after release,
then the closing raw image shows Match Select about 5.74 seconds after release.
The classifier agrees with both images; exact transition time/cause is unknown.
No Team Select stage, Digit1 or player response runs, and no emulator fix or
second original follows. Stop, memory release and 33 recorded PID absences pass.

## 2026-12-13 stable-screen waits, Friendly classifier wiring error

[The 4868 stable-screen attempt](fifa98-stable-screen-first-player-20261213.md)
retires fixed/minimum 4.5-second navigation windows in favor of current stable
frames, bounded to 30 seconds per stage within the unchanged primary deadline.
Its one original reaches England/Italy Team Select after one Match Select and
one Friendly click. The new Friendly wait uses a menu-only classifier lacking
`team`, so it expires before confirmation. The corrected combined classifier
passes retained-image and finite exported-helper checks offline only. No
Team Select confirmation, Digit1, player response, emulator RED or production
fix follows; no second original runs. Stop and 32 recorded PID absences pass.

## 2026-12-13 integrated confirmation reaches Controller Select and Digit1

[The 4880 integrated-route run](fifa98-integrated-route-first-player-20261213.md)
checks the actual exported route with retained real screens before launch. Its
single original completes the corrected Team Select confirmation and one
103.795 ms Digit1 pulse on verified Controller Select, with actual owner
DOWN/UP returns. All four assignment rows remain blank and Ready is not
visible. The finite review window ends without Ready/Play or directional
input; keyboard assignment and player response remain unverified. No emulator
RED, production fix or second original follows; Stop and 30 recorded PID
absences pass.

## 2026-12-13 Controller Select key consumer, arrow selection unperformed

[The 4892 controller-choice attempt](fifa98-controller-choice-first-player-20261213.md)
reaches Controller Select and observes owner 2's key handler plus main TID 1's
actual screen callback/event return. A reused run-only 150 ms assertion fails
after the balanced Digit1 release at 157.005 ms, before the first arrow hover.
The final page still has four blank rows and no visible Ready. Assignment,
normal arrow semantics and player response remain unestablished; no emulator
RED, production fix or second original follows. Stop and 34 recorded runtime
PID absences pass; the outer wrapper's separate SIGTERM remains unexplained.

## 2026-12-13 direct-arrow route, pre-confirmation hover guard stop

[The 4904 visible-arrow attempt](fifa98-visible-controller-arrows-20261213.md)
removes the mandatory Digit1 stage and timing assertion; its finite exported
route simulation reaches the first-row arrow directly. The sole original
stops earlier, at the reused 1800 ms Team Select ordered-hover guard, before
confirmation. Ordinary input reaches guest `(609,393)`; closing evidence has
a natural footer AL 1 return, but the required later mouse-reader tuple is
absent. No controller arrow, Ready/Play, direction, emulator RED, production
fix or second original follows. Assignment/player response remain untested.
Stop and all 42 recorded runtime PID absences pass; CI remains unverified.

## 2026-12-13 ordinary visible controller route reaches kickoff

[The 4908 visual route](fifa98-visual-controller-first-player-20261213.md)
removes mandatory low-level observer proof gates from ordinary UI navigation.
Its actual exported replay passes with empty observer receipts and no Digit1.
One original reaches Controller Select, sends one reviewed first-row left
arrow, advances to Stadium Select after a delay and uses ordinary visible
Play to reach England/Italy kickoff. No second arrow or Ready is sent.
The pitch remains at 00:00 with no visible selected England-player ring during
the bounded observation, so no direction runs. Assignment and first player
response remain unverified; no emulator RED, production fix or second original
is claimed. Arrow hold overshoot to 164.375 ms releases normally. Stop and all
31 recorded runtime PID absences pass; CI remains unverified.

## 2026-12-13 authorized kickoff S action: controller bootstrap failure

[The 4920 kickoff attempt](fifa98-kickoff-first-player-20261213.md) prepares
4908's ordinary route and one newly authorized 90 ms S pulse without a
selected-ring prerequisite. Its exported-route replay reaches simulated S,
but the sole supervised original controller fails before Chrome/FIFA starts:
its copied run lacks the top-level `controller-state.cjs` dependency. The
replay never loads that complete bootstrap and does not catch the omission.
No game input, kickoff response, emulator RED, production fix or second
supervised attempt occurs. Two earlier slot-3 lock expirations precede any
runtime; slot 1 is used for the failed attempt, respecting Warcraft's slot 3.
Native/outer exit 1, null signals, no tracked leak; owned PID absence is
verified. Raw frames, closing observers and Stop ACKs are unavailable because
no browser/host exists. Assignment and first player response remain untested;
CI remains unverified.

## 2026-12-13 complete driver dependencies pass; resource admission refuses

[The 4928 complete-bootstrap run](fifa98-complete-bootstrap-kickoff-20261213.md)
copies the missing unchanged host-readiness classifier, exports a side-effect-free
actual entry and verifies its dependency closure and finite `main()` launch
wiring under Node 24 before acquiring a lock. The unchanged 4920 route/S
replay, published source/compiler/module/231-media pins and LoadPE gate pass.
The sole supervised controller acquires slot 1 but refuses its disk/RAM
admission assertion before server, Chrome or FIFA creation. Disk samples stay
above 10 GB; RAM below the required 2.5e9 bytes is inferred, with the exact
failed value unavailable. No game input, emulator RED, production fix or retry
occurs. Raw final, closing observer and Stop ACK are null because no browser
exists. Native/outer exit 1 with both outer EOFs, null signals and no tracked
leak; owned PID absence is verified. The dependency repair is checked, but
actual kickoff and first-player response remain untested. CI is unverified.

## 2026-12-13 resource admission passes; delayed Stadium handoff stops route

[The 4932 admitted run](fifa98-admitted-kickoff-first-player-20261213.md)
records raw RAM/disk/time before resource guards, completes dependency/media
preparation before locks and admits one original at 4.786 GB available RAM.
It reaches Controller Select and sends one balanced first-row left arrow;
raw final later shows Stadium Select. The copied one-arrow helper retains its
earlier Controller frame through the finite review and lacks a fresh delayed
Stadium handoff, so no Play, kickoff S or direction runs. This is a driver gap,
not an emulator RED; no production fix or postfix original follows. Native/
outer/Chrome exit 0, Stop memory ACK and recorded PID absence pass. Actual
kickoff, assignment and first-player response remain untested; CI unverified.

## 2026-12-13 live Stadium handoff repaired; original stops before Friendly

[The 4944 handoff repair](fifa98-live-stadium-handoff-kickoff-20261213.md)
reacquires a current frame on every after-arrow observation and hands recognized
Stadium directly to Play. Actual exported entry/route/stage replay passes four
delays, transient/stale decision, no-transition and primary cancellation with
retained rows/latest images. The one admitted published original stops earlier:
one balanced Match Select click leaves Main Menu across its finite 30-second
wait and raw closing image. No Friendly/arrow/Play/S/direction runs; no emulator
RED, production fix, postfix original or retry is justified. Stop memory ACK,
Chrome0/native1/outer1 and recorded PID absence pass. Handoff is replay-tested;
live kickoff, assignment and player response remain unverified. CI unverified.

## 2026-12-13 reviewed activation route reaches pitch introduction

[The 4952 reviewed activation run](fifa98-reviewed-menu-activation-kickoff-20261213.md)
adds a narrowly reviewed optional second Main Menu activation, with finite
advance/stays/missing-review/changed-image checks. Its sole admitted current
published original advances after the first click, so no second is needed.
Friendly, England/Italy confirmation, one first-row left arrow and the repaired
live Stadium handoff lead to one Play and the pitch introduction. The inherited
30-second kickoff review expires while players are still running into position,
before verified centre kickoff; no S or direction runs. This is a run-only
review-window limit, with no emulator RED, production fix or postfix original.
Kickoff, assignment and first-player response remain unverified. Normal Stop,
memory release, Chrome/native/outer exit 0 and recorded PID absence pass;
CI remains unverified.

## 2026-12-13 primary-bounded introduction wait reaches natural live play

[The 4964 introduction wait](fifa98-introduction-to-kickoff-first-player-20261213.md)
passes the unchanged primary deadline through the actual exported route/stage/
kickoff helper, retiring ROOT's independent 30-second introduction expiry.
Four retained-frame integration cases pass (delayed kickoff, never-ready,
transient ready and primary cancellation). Its sole current-published original
reuses the proven route and retains 61.282 seconds of current kickoff-wait
frames. Centre kickoff at 00:00 is observed, then the next reviewed image is
natural live play at 00:22 before stationary-review authorization completes.
Zero S/direction runs; first controlled-player response and assignment remain
unverified. No emulator RED, production fix or postfix original follows.
Normal native/Chrome exit 0, Stop memory ACK and recorded runtime PID absence
pass; a separate outer-flock SIGTERM has unknown cause. CI remains unverified.

## 2026-12-13 live-direction path prepared; original stops at Team Select

[Live-direction preparation and Team Select limitation](fifa98-live-first-player-direction-20261213.md).
The actual exported next-input path now permits a fresh live England-player
review to authorize one balanced direction directly, without stationary kickoff
or a selected ring. Four full entry/route/stage virtual-time replays pass,
including introduction → live direction and stationary S → direction.
These are simulation receipts, not control proof.

The sole original reaches England/Italy but its one 87.550-ms confirmation
does not advance Team Select in 129 current observations over 30.465 seconds.
Both ordinary click edges reach the guest WndProc at (609,393); retained main
game mouse-reader samples remain released and no target acceptance follows.
Exact cause/emulator defect remains unproved. No arrow, Play, S or direction
runs; no repair, restart or postfix original. Requested player response remains
unachieved. Stop releases memory; Chrome exits 0; native/outer exit 1 for the
run-only route assertion with null signals/cancellation cause, no tracked leak,
and all 41 recorded runtime PIDs absent. Evidence:
`scratch/runs/fifa98-live-first-player-direction-20261213T4976/`.

## 2026-12-13 longer confirmation is consumed; first direction observed

[Finite confirmation repair and control limitation](fifa98-confirmation-consumption-first-control-20261213.md).
The run-only helper now holds Team Select confirmation for 650 ms, releases on
failure/cancel, observes a bounded settled window and permits at most one
separately reviewed additional confirmation. Nine finite integrated replays
include a 200 ms main poll, an 85 ms missed-pulse control and release controls.
The one original advances after the first confirmation: main-reader mask 1,
matched pressed/hover footer, acceptance and screen dispatch prove consumption.
One row arrow, Stadium/Play, one S and one 454.985 ms ArrowDown follow.
Before/held/released/settled frames retain live England/Italy, but camera/AI
motion, unproved selection/assignment and actor-review drift prevent first
controlled-player attribution. Raw held is black; asynchronous page held shows
pitch. S requested 90 ms but lasted 183.295 ms. No second gameplay input,
production fix or postfix original. Stop memory ACK/native0/Chrome0 and PID
absence pass; outer flock SIGTERM remains separately unknown. Evidence:
`scratch/runs/fifa98-confirmation-consumption-first-control-20261213T4984/`.

## 2026-12-13 integrated actor/capture sequence prepared; original stays at Controller

[The 4992 continuity correction](fifa98-current-actor-input-capture-continuity-20261213.md)
uses one composited page surface with capture request/completion stamps and
bracketing metadata. Ordinary pause holds the reviewed actor scene; exact fresh
paused-image validation precedes one automated resume/direction/capture sequence.
Six finite retained-frame cases plus actual entry/route/stage/kickoff integration
cover delayed review/capture, cancellation, failure, stale scene and key release.
These are simulations. The sole pinned published original reaches Controller
Select after the first 650 ms Team confirmation, but its single row-arrow click
does not advance over the bounded 30-second observation window. No Play, pause,
S or direction runs; first controlled-player response remains unproved. No
emulator RED/fix, postfix original or retry follows. Normal native/outer/Chrome
exit 0, Stop memory ACK and recorded PID absence pass. Pointer lock remains true
at the Stop sample, followed by browser/profile closure; individual runtime/
render/audio ACK, separate native EOF and CI remain unverified. Evidence:
`scratch/runs/fifa98-current-actor-input-capture-continuity-20261213T4992/`.

## 2026-12-13 balanced Controller arrow advances; pause resume remains unproved

[The 5000 finite menu activation repair](fifa98-controller-activation-first-response-20261213.md)
uses the same balanced 650 ms ordinary click across the exported menu route.
Focused integrated replay models a 200 ms poll, delayed transition, two reviewed
arrows at most, no advance and failure/cancel release, followed by the capture
continuity path. Paused validation excludes unrelated pixels outside the game
viewport while retaining changed-scene refusal. The one published original
advances after its first row-arrow click (657.220 ms DOM), reaches Play and
natural live play, and skips S. Country flags and blank controller rows do not
prove keyboard assignment.

Ordinary pause has a delayed overlay; a fresh settled Pause Menu frame is
reviewed against the frozen goalmouth. One finite continuation of the same
active original invokes the tested exported sequence: Escape resume request,
one ArrowDown 452.570 ms DOM, and before/held/released/settled composited-page
captures. Held capture completes inside the down/up interval. All four images
still show Pause Menu, so resume and in-game player response remain unproved.
The main route's stop receipt is distinct from this one separately recorded
direction. No second direction, emulator RED/fix or second original follows.
Normal Stop memory ACK, keys up, pointer lock false, native/outer/Chrome exit 0,
postflight pins and recorded PID absence pass; individual runtime/render/audio
ACK and CI remain unverified. Evidence:
`scratch/runs/fifa98-controller-activation-first-response-20261213T5000/`.

## 2026-12-13 actual Resume Match succeeds before one guarded live direction

[The 5012 resume repair](fifa98-resume-match-live-direction-20261213.md)
refreshes paused review in the actual exported path, activates visible Resume
Match with the balanced 650 ms mouse helper, and requires overlay removal plus
advancing clock and moving pitch in fresh page frames before direction. A second
activation needs a separate same-menu settled review; two maximum. Ten finite
exported kickoff/continuity simulations cover persistent overlay → zero direction,
delayed/successful resume, immediate burst, cancellation/failure release, reviewed
second activation, 200 ms polling and viewport/taskbar cases. Entry/dependency,
LoadPE, source/compiler, 231 media, manifest and postflight checks pass.

The sole published original advances after its first Controller arrow and Play,
reaches natural live play and skips S. Its 90 ms pause misses; one permitted
350 ms ordinary pause on the same active original opens Pause Menu. The main
helper refreshes that current scene and invokes its own tested exported resume
sequence, without a separate resume/direction continuation. First Resume Match
activation succeeds: fresh frames show overlay gone, 24:45 → 25:07 and pitch
motion. Exactly one trusted ArrowDown 453.930 ms follows, with held capture inside
the key interval; all four composited-page burst frames show live play and
settled 25:30. Automatic processing takes 465 ms between before-frame completion
and keydown; no model review delay intervenes.

White England number 4 remains visible across the lower pitch, but camera/AI
motion, no selection ring and unproved controller assignment prevent causal
controlled-player attribution. Input delivery and actual resume are proved;
first controlled response remains unproved. Normal Stop memory ACK, keys up,
empty queue, pointer lock false, native/outer/Chrome exit 0, postflight pins and
recorded PID absence pass. No second direction, emulator RED/fix, second original,
Boat/WARP/perf or CI claim. Individual runtime/render/audio ACK remains null.
Evidence: `scratch/runs/fifa98-resume-match-live-direction-20261213T5012/`.

## 2026-12-13 visible settings and one opposed comparison remain inconclusive

[The 5020 assignment/control investigation](fifa98-keyboard-assignment-opposed-direction-control-20261213.md)
inspects ordinary in-match Controller Select and Match Options. Controller
device rows remain blank; Options exposes Visual Indicators Off and Player
Numbers Off, without keyboard/team assignment. No options are changed. One
prepared neutral/Left/release/Right/settled sequence follows Resume Match, with
375 ms requested holds and trusted durations 382.290/378.530 ms; both held
captures complete inside their key intervals on the same composited page.

The apparent England number 4 reverses screen direction, but correcting against
the moving halfway line removes that reversal. Assignment and causal control
remain unproved. Post-review also finds a concrete inherited helper false
positive: both pre-input clock frames read 04:52, while raw background pixel
changes pass the clock gate. A post-run glyph-mask candidate rejects this pair,
accepts 5012's actual digit change and passes a focused exported resume replay;
it has no new original validation. The executed helpers remain preserved.

One original only; no emulator RED/fix/postfix original or further gameplay
sequence. Normal Stop memory ACK, keys up, empty queue, pointer lock false,
native/outer/Chrome exit 0, postflight pins and recorded PID absence pass.
CI and individual runtime/render/audio ACK remain unverified. Evidence:
`scratch/runs/fifa98-keyboard-assignment-opposed-direction-control-20261213T5020/`.

## Visible indicators option attempt, 2026-12-13 (5032)

[5032 review](fifa98-visible-indicators-first-controlled-player-20261213.md)
retains one current published original using normal defaults. Ordinary Match
Options visibly changed Visual Indicators Off -> On and Player Numbers
Off -> On with separate balanced 650 ms activations. Both states are captured.
Escape returned to Pause Menu; persistence/application after Escape is
unverified, and the bottom-right checkmark was not activated. No distinct
selection marker or floating number overlay appears in the retained play
frames. Jersey textures alone do not identify a controlled player or team.

The actual integrated strict clock guard passed visible 03:22 -> 03:45,
overlay gone and moving pitch, before one automatic Left/Right comparison.
Trusted DOM holds were 382.510/379.180 ms, with held captures inside each
interval and all releases complete. White England 4 and blue Italy 7 trend
left across the opposite holds; no marked actor or field-relative causal
reversal is established. The helper regression rejects 5020's same-clock
background-change false positive and covers genuine digit change plus
release/cancel. No emulator RED, production fix, second original or assignment
claim. Normal exit/Stop memory ACK and sampled PID absence passed; CI remains
unverified. Evidence run:
`fifa98-visible-indicators-first-controlled-player-20261213T5032`.

## Options apply helper preparation, task 5040 (2026-12-13)

[The 5040 follow-up](fifa98-applied-indicators-controlled-player-20261213.md)
prepared and tested the actual exported Options helper for balanced footer
apply, normal Pause Menu transition, reopen verification of both On values
and normal final apply. Three finite helper simulations include failed
persistence and cancellation release. The single published original stopped
before its first guest-menu click: owner/observer capture work exceeded the
route's three-second pre-DOWN freshness guard. It closed normally through
Stop with memory released, but native/outer exit 1 records the helper failure.
Options application, persistence and marked-player control remain untested;
5032's visible toggles followed by Escape still do not prove application.
No emulator defect, production fix or second original was established/run.
Evidence: `scratch/runs/fifa98-applied-indicators-controlled-player-20261213T5040/`.

## Current-menu freshness repair and semantic refusal, task 5048

[5048 current-menu activation and limits](fifa98-current-menu-options-persistence-fix-20261213.md)
retires the inherited three-second ordinary-navigation gate across exported
helpers. Each balanced 650 ms activation reacquires semantic screen and current
geometry and preserves renderer/runtime identity, cancellation, stopped-scope
and deadline checks. Six finite exported-entry cases cover delayed stable and
highlighted menus, changed screen/geometry/renderer and cancellation. A separate
actual main/route/stage/kickoff/UI simulation invokes Options footer apply,
reopen verification and final apply; it does not prove guest persistence.

The one published original closes before its first guest-menu DOWN because the
new semantic check refuses. Retained later Main Menu still shows highlighted
Match Select: the inherited RGB classifier rejects its white-to-yellow text
change despite an exact heading match. This reproducible false refusal is the
likely cause; the exact rejected capture was not retained. A post-run glyph
shape correction passes the retained highlighted exported-entry case and keeps
changed-screen refusal, but has no new original validation. Options persistence,
selection/team and control remain untested. No emulator RED, production fix,
second original or stale contact follows. Normal Stop memory ACK/keys-up,
Chrome exit 0 and recorded process absence pass; native/outer exit 1 records
the helper assertion. CI remains unverified. Evidence:
`scratch/runs/fifa98-current-menu-options-persistence-fix-20261213T5048/`.

## Hover navigation validated; transient Options check ends route, task 5060

[5060 actual hover/navigation and Options boundary](fifa98-hover-tolerant-menu-options-transition-20261213.md)
uses 5048's final hover correction and wires the authorized exact-frame ordinary
visual-review fallback into the exported menu primitive before launch. Compact
actual-entry retained-frame checks cover plain/highlighted menus, a forced
classifier disagreement resolved by actual review, changed-screen decline and
cancellation release. The single published original passes its first Main Menu
activation, Friendly, Team, one Controller arrow and Play, reaches natural live
play, pauses normally and opens Options. No live semantic refusal occurs.

Visual Indicators Off receives one balanced toggle. The immediate post-toggle
capture still shows Off under the cursor and classifies Unknown; the helper's
immediate On assertion closes the original prematurely. The later retained
final frame visibly shows On with Player Numbers still Off. Footer apply,
reopen/persistence and directions are not reached. A postrun finite transition
observation correction passes one actual exported Options replay with the exact
retained transient frame, without another original validation. No emulator RED,
production fix, second original or stale contact follows. Stop memory ACK,
keys-up, Chrome0 and sampled process absence pass; native/outer1 records the
helper failure. Evidence:
`scratch/runs/fifa98-hover-tolerant-menu-applied-options-20261213T5060/`.

## Settled Options observation and Player Numbers no effect, task 5068

[5068 settled Options observer and limits](fifa98-settled-options-apply-reopen-control-20261213.md)
replaces immediate value assertions throughout the actual exported Options path
with neutral-cursor fresh stable observation and authorized exact-frame visual
review. Five finite Options cases, uncertain-review and complete exported-entry
Options-cycle simulations pass; earlier navigation/strict-clock/release checks
are reused with unchanged helper hashes. The sole published original reaches
Options normally. Initial visually Off/Off classifies Unknown/Off, remains
pending and continues after two exact-current human reviews. Visual Indicators
then reaches settled On.

One Player Numbers click leaves seven fresh recognized On/Off samples over
3,788 ms, with a 4,372 ms observer window; settled and final images visibly agree.
The helper stops on meaningful no-effect without retoggling. Trusted DOM input
and release are proved, but the capped public renderer trace does not cover the
toggle DOWNs, so guest acceptance/no-effect cause remains unknown. Footer apply,
reopen/persistence and marked-player control are not reached; no emulator RED,
production fix or second original follows. Stop memory ACK, keys-up, Chrome0,
postflight and sampled PID absence pass; native/outer1 records the helper stop.
Evidence: `scratch/runs/fifa98-settled-options-apply-reopen-control-20261213T5068/`.

## Optional Numbers continuation prepared; Friendly review boundary, task 5080

[5080 helper behavior and failed original](fifa98-optional-numbers-apply-boundary-20261213.md)
changes the actual exported run-only Options helper so one optional Player
Numbers no-effect records status and continues to footer Apply/reopen/final
Apply while Visual Indicators On remains required. Six compact exported
Options cases pass, including Numbers Off persisting through the cycle,
required persistence failure and cancellation/release; uncertain current visual
review passes separately. Prior navigation/transition/clock/release checks are
reused with unchanged helper hashes.

The sole published original advances from Main Menu to Match Select. The
highlighted Friendly label triggers the advisory classifier fallback. Fresh
visual authorizations confirm the target, but whole-page equality changes with
the animated EA tile/debug area. The later exact current frame shows Connection
Terminated; human review declines and closes the original before Friendly DOWN.
Options application, persistence and marked-player control remain untested;
there are zero Numbers/gameplay activations. No emulator RED, production fix,
second original or stale contact follows. Normal Stop memory ACK, keys-up,
Chrome0, postflight and sampled PID absence pass; native/outer1 records the
review decline. Evidence:
`scratch/runs/fifa98-applied-visual-indicators-first-control-20261213T5080/`.

## Current-target navigation fixed; Apply/reopen persistence fails, task 5092

[5092 navigation review and Options boundary](fifa98-target-review-and-options-persistence-20261213.md)
retires whole-page equality from the actual exported ordinary navigation/review
path, accepts normal highlighted Friendly glyphs and retains distinct immutable
review frames/metadata. Current human review may authorize the mapped 650 ms
activation despite advisory classifier disagreement; changed target/modal needs
new review. Geometry/identity/cancel/stopped/deadline/release remain. Compact
actual-menu checks, six Options cases and full exported Options-cycle simulation
pass; earlier strict-clock/release checks are reused with hash verification.

The sole current published original advances normally through Friendly/Team/
one Controller arrow/Play, natural introduction and ordinary Pause/Options.
Visual Indicators and Player Numbers each reach On after one toggle; uncertain
values continue through actual human review. Footer Apply returns to Pause,
but ordinary Options reopen visibly shows Off/Off. Human review confirms
required persistence false; the original closes without retoggle, final Apply,
Resume Match or directions. Marked-player control remains untested. No emulator
cause, production fix, second original or stale contact is established. Normal
Stop memory ACK, keys-up, Chrome0, postflight and sampled PID absence pass;
native/outer1 records the persistence assertion. CI is unverified. Evidence:
`scratch/runs/fifa98-target-review-options-apply-20261213T5092/`.

## Options diagnostics did not reach Apply, 5096

[5096 diagnostic failure](fifa98-options-diagnostic-actor-and-deadline-failure-20261213.md)
retains the naturally executed Options callback `0x44d6bc` on TID 1, distinct
from window creator TID 2. Visual Indicators reached the `ops2` callback and
`0x44e348` with matched RET/ESP; both labels visibly reached On. The harness
initially filtered the wrong actor, a separate Puppeteer reconnect changed
the viewport, and its inherited deadline-minus-reserve gate closed the sole
original before Apply/reopen. These harness errors have focused corrections,
not another original's validation. The 5092 persistence cause remains unknown;
no emulator defect or production fix is claimed. Stop/memory/process closure
and source/compiler/231-media postflight checks pass with disclosed helper
changes. Evidence: `scratch/runs/fifa98-options-apply-persistence-root-cause-20261213T5096/`.

## Accepted Options OK and settings reset, 5112 (2026-12-13)

[The accepted-footer trace](fifa98-accepted-footer-settings-reset-20261213.md)
retains TID1/endpoint1 callback `0x44d6bc`, actual `ok` target, the OK branch,
true RET/ESP pairs, and the two derived row bytes returning to their initial
values before callback return. Original EXE code explicitly calls settings
initialization on that path. No emulator defect or production fix is established.
The single normal-viewport original reached On/On, accepted the footer and sent
one reopening activation, but its helper prematurely closed on the still-visible
Pause Menu after four seconds; displayed reopen values/persistence remain
unqualified. The run-only delayed-transition repair is simulation-tested only.
Evidence: `scratch/runs/fifa98-accepted-apply-settings-root-cause-20261213T5112/`.

## 2026-12-13 — effective apply destination and natural reopen (5124)

[Actual apply/reopen boundary](fifa98-effective-settings-and-reopen-cause-20261213.md):
Indicators changes the executed apply DWORD `52bd2c` from 0 to 1. Accepted OK
runs original initialization, resets row 3 to 1, and applies 0 to that destination
before the matched callback return. One natural reopen copies reset settings and
passes value 1 into rows 3/5, visibly Off/Off. The repaired exported helper completed
this live cycle and retained healthy diagnosis after failed persistence; normal
native/outer/Chrome exits were 0. No emulator RED or production fix. Numbers'
independent apply destination and downstream match-renderer consumption remain
unqualified. Evidence: `scratch/runs/fifa98-effective-settings-and-reopen-cause-20261213T5124/`.
