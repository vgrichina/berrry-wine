# Baldur's Gate II demo

## Original New Game reaches first movement (2026-12-11)

Run `bg2-current-main-first-gameplay-blocker-fix-20261211T3492` personally
verified first player-directed movement from a fresh original New Game on
committed main `bb1ed98a5ff31f005b0bd92ce0cad9663bdeaa5f`. The maintained
scoped Git source loader excluded concurrent foreign WIP without changing
the shared checkout. The canonical compiled module SHA-256 is
`3ff04f698668e1d42e25ea06a4e42cb83418ff1358efd9c34ec75fc4c07fd79a`.
Node 24.18.1, the registered `baldurs_gate2_demo` CLI app, 800×600 output,
100000 blocks/batch and the unchanged default service clock were used.

Missing media was recovered with `tools/fetch-candidate-corpus.js` from the
seven registered SOURCES parts (647670892 bytes), using the pinned extraction
chain. All 645 installed size/SHA-256 identities matched the comparison
inventory. BGMain.exe retains SHA-256
`944db091d82c6144db8c9a21c085e4504bdc549fca8003c31e309646567bb98b`.
No imported saves, game patches, guest-memory writes or settings/clock/caps
overrides were used. Ordinary guest input here implements Win98 game
compatibility; it does not capture real user input.

The observed route was Single Player → New Game → male Human Fighter,
Lawful Good → default abilities → six proficiency points → default appearance
and sound → positively reviewed Name modal → keydown/keyup → Name Done →
Accept. Held inputs autorepeated, producing a repeated-`a` name and a valid
five-point Bastard Sword/one-point Long Sword allocation. The opening scene
and Imoen dialogue completed normally, followed by hero portrait selection,
an explicit pause/unpause check and keyboard `1` selection/recentering.

`before-movement.png` at batch 11510 shows the hero beside the central cage
and Imoen. Earlier floor targets showed no displacement; their commands and
ACKs remain in the journal and are not movement evidence. A brief ordinary
click on the observed right walkway at (520,355), batch 11940, followed by
1000 batches produced visible hero displacement to that walkway.
`after-movement.png` at 12941 shows the hero to the right of the cage while
Imoen and the cage geometry remain fixed. A lingering name tooltip covers
his feet, but his displaced upper body is visible. This proves first movement;
it does not establish why the earlier targets failed or require a click-cadence
fix. No current emulator fault was found, and no engine change was made.

The canonical quit was acknowledged, the guest exited 0, and both finite
native-supervise scopes closed with exit 0 and `leaked:false`; the outer
terminal separately reported 143 and is retained as a launcher discrepancy.
Node 24 locked full build and the corrected LoadPE caller gate passed. The
full build included shared WIP; the gameplay module used the committed source
identity above. Five selected PNGs, original inputs/replies, compressed logs,
module and recovery/closure receipts are in the run. Stop at this bounded CLI
first-movement proof: no new browser, combat, deeper gameplay or performance
claim is made. Historical failures below retain their original scope.

- 2026-12-07 [committed-main family verdict](baldurs-gate-tier-a-current-main-verdict-20261207T1256.md): Node24.22 named-wait startup failure preserved; correct Node24.18.1 reaches initial character generation, then SIGKILL before creation inputs. Current dungeon gameplay/release remains unproved; both allowed scopes closed.

- 2026-12-05 [Minsc reaches an observed dungeon floor destination](bg2-dungeon-onward-gameplay-20261205.md): original S75301 restored; personally observed arrival at the selected open floor spot. No quest, combat, area-transition or timing claim.

- 2026-12-05 [original S75301 restore and observed party movement](bg2-original-party-gameplay-20261205.md): exact published six-mount configuration fully restored; personally observed party displacement against fixed crystal scenery. One native run, no new timing claim.

- 2026-12-05 [recovered desktop startup diagnosis and maintained source-transfer fix](bg2-worker-startup-diagnosis-20261205.md): inherited preload prerequisites exceed the desktop deadline; original desktop round trip passes with preparation removed from Worker startup. Dungeon input and full game runtime remain unverified.

## Maintained read-only fixture recovery plan (2026-12-05)

`node tools/fetch-fixture.js baldurs_gate2_demo --plan` now reports the
authentic original recovery chain. The default invocation is also read-only:
no downloads, extraction, installation, helper execution or manifest writes.
This covers the December 2 Tier A fixture task and recovery preparation for
perf-suite **T-797f7d86**. Evidence:
`scratch/runs/fixture-next-recovery-20261205T1600/`.

The collection 7z (7169873753 bytes, SHA-1
`c53417bcc617790d9671ec385c49ee6f018846c9`) is separate from the seven
installer parts under `source/`, their concatenation, inner setup media, and
the installed root `BGMain.exe`. Source parts total 647670892 bytes, ordered
EXE then W02–W07. The sealed `docs/bg2-recovery-20261015.json` supplies each
member URL, size, SHA-1 and SHA-256; it explicitly distinguishes the EXE's
preexisting digest from the six parts measured during October acquisition.
These are historical observations, not publisher authentication. Collection
SHA-256, concatenated-installer SHA-256, and the complete inner setup pinset
remain **UNKNOWN** (`null`/`false` in the plan).

The separate sealed comparison record
`test/candidate-corpus/baldurs-gate2-demo-files.json` contains 645 installed
size/SHA-256 identities totaling 850839386 bytes, including the documented
75-byte alias reconstruction. Every listed installed identity is checked;
`installed.identitiesVerified` reports that comparison separately. The
browser manifest's size/SHA-256 remain **UNKNOWN**. Its mutable contents are
never parsed, including during partial laptop sync. Consequently the plan
does not certify local completeness, browser readiness or gameplay, even
when installed comparison identities match.

Prefer the unchanged retained installed tree; preserve characters, save/mpsave
files, original modules and all peer WIP. If only source parts survive,
separately authorized recovery must use fresh helpers/channels in an empty
destination: ordered parts → pinned REWise → MAINDIR → pinned unshield →
documented hd0 group mapping, case-insensitive Extra overlays, original CD2
and aliases → complete installed comparison → separate browser metadata
generation. Historical receipts/controllers are **DATA only**; their old
scripts and endpoints are never resumed by this recipe. Reject unsafe paths
and links before extraction; do not overwrite a partial or concurrent sync.

Focused synthetic checks exercise provenance/mapping drift, malformed partial
metadata, save preservation, later sync additions, symlink/ancestor and
hardlink refusal, same-size corruption, and file replacement before opening
or during hashing. Pin reads verify descriptor and final path identity and
timestamps; a changed file cannot be certified from the old descriptor. These
checks do not make a whole-tree scan an atomic snapshot of concurrent writes.
No media, installer or game was executed for this change. Existing qualified,
OPEN, UNKNOWN and rejected scopes, modules and saves retain their prior
status; no new gameplay, CPU result or perf-suite measurement is claimed.

## Retained fixture metadata verification (2026-10-15, resumed work)

The merged generator at `8ef8e1073` regenerated the retained local fixture's
browser manifest with 644 support entries. Its existing manifest already had
644 entries; parsed file records remained identical (only serialization changed).
All 645 required installed files matched their recorded hashes both before and
after generation. The extra file is host browser metadata. This is a local
metadata check, not a new game run or deployment. Before/after manifests and
hash receipt are preserved in `scratch/runs/20261015-bg2-manifest-regeneration`.

`fetch-candidate-corpus.js --id=baldurs-gate2-demo --prepare` verifies the
645 required installed files before regenerating browser metadata. It does not
repeat extraction or require the moved source directory. Extra save files and
metadata are preserved; changed or missing required files stop preparation
without replacing them. The coordinator verified the retained 645-file install
plus its metadata, and synthetic changed/missing-file and extra-save cases.

## Recovery evidence refresh (2026-10-15)

The original local split package and the 2026-10-09/10 extraction receipts
referenced below are no longer present. The retained installed candidate still
contains all 644 browser-manifest support files at their recorded sizes, plus
the original BGMain.exe: 645 files, 850839386 bytes. Fresh SHA256 measurements
are in `docs/bg2-retained-inventory-20261015.json`; these are a comparison target
measured from the retained fixture, not the missing historical inventory.
BGMain independently matches the original SHA256 recorded below.

The Internet Archive member listing at
https://archive.org/download/win-98-games-a-d.-7z/Win98_Games-A-D.7z/
exposes all seven original parts. Acquisition evidence and complete member URLs
are in `docs/bg2-recovery-20261015.json`. The EXE digest has a preexisting pin;
the six W02–W07 digests are fresh source measurements. The containing archive
metadata records 7169873753 bytes and SHA1
`c53417bcc617790d9671ec385c49ee6f018846c9`.

Recovery must concatenate EXE, W02, W03, W04, W05, W06, W07 in that order,
extract with the historical REWise revision below, then extract the inner
InstallShield cabinets and reproduce the original group destinations and
case-insensitive Extra overlay. Preserve CD2. The retained 75-byte `baldur.ini`
contains only `[Alias]`, `HD0:=C:\`, and `CD1:=C:\CD1\` through
`CD4:=C:\CD4\`, each line terminated by CRLF. Do not synthesize gameplay settings.

Acquisition alone does not establish a repeatable assembly recipe. Exact
REWise invocation and installer group mapping need reinspection because the
historical assembly script/audit is missing. Compare every assembled file to
the fresh 645-file retained inventory before marking recovery reproducible.
No extraction, build, or game runtime was performed for this acquisition step.

The pinned REWise source is now checked out cleanly at
`bx_tgbme2h7:/home/user/bg2-recovery-20261015/REWise`. Its README confirms
ordered concatenation and `rewise -x OUTPUT -p -t TMP INPUT`; the Makefile lists
nine C source units and places `-lz` before objects. The prepared
`tools/bg2-source-recovery.js` compiles those same units with `-lz` last,
preserves all original parts, checks their pins and the extractor identity,
and records extraction logs and hashed outer/inner inventories. It refuses
an existing extraction directory and requires 6 GiB free. `plan ROOT` is
read-only. The compile/extract path remains **unexecuted**, pending a separate
resource grant; use the external 1500-second timeout recorded in the JSON.

The controller stops before assembly. `setup.inx`, group inventory, and Extra
paths must establish the exact mapping first. Its `compare INSTALLED
INVENTORY.json` mode compares all file sizes/hashes case-insensitively and
rejects missing, unexpected, duplicate-case, or changed files. Compare the
645-file assembled tree before adding the generated browser manifest.

### Fresh extraction completed; assembly queued

Controller `145974` exited 0 at `2026-10-15T00:37:17.048Z`. The pinned nine-unit
gcc build succeeded with `-lz` last. REWise produced 46 files directly under
`extraction/outer/MAINDIR`; no alternate-path fallback was needed. unshield
produced 651 files under `extraction/inner`. Complete commands, source hashes,
extractor hash and all output hashes are in `docs/bg2-extraction-20261015.json`.
No compiler or extractor processes remained at source-slot release.

`data1.hdr` SHA256 `1b006399559c55ff08fa517e8b721bfba33825175be9e37562b3c53fd6029c6d`
explicitly pairs `hd0_cab` with `<TARGETDIR>` and the seven other `hd0_*`
groups with `cache`, `characters`, `data`, `music`, `override`, `scripts`,
and `sounds` beneath it. `setup.inx` SHA256
`5acac56439c38e52d506916c9f3ccd7a94b69bb8742e65a700c4220a24172dfd`
contains root README/license/autorun copy names at offsets 0x4dea–0x4e78,
Extra root and subdirectory overlay names at 0x4e9c–0x50a1, and HD0/CD1–CD4
aliases. The outer original CD2 tree contains three resource files.

An explicit `assemble ROOT INVENTORY.json` mode implements this mapping,
checks both metadata hashes, applies case-insensitive overlays, writes only
the documented 75-byte CRLF alias file, and requires the complete byte
comparison before success. The helper's case-insensitive directory/file
overwrite behavior passed a small synthetic test.

### Exact installed-tree recovery verified

Assembly-only controller `150474` exited 0 at `2026-10-15T00:41:16.986Z`.
The first source-backed mapping passed without adjustments: **645 expected,
645 actual, zero missing/extra/changed files**, totaling 850839386 bytes.
All contents match the fresh retained inventory by SHA256. The 663 source
copies include 19 case-insensitive replacements; the separately reconstructed
alias file is exactly 75 bytes and matches the retained original layout.
Receipt and exact copy/overwrite history: `docs/bg2-assembly-20261015.json`.
Recovered tree: `bx_tgbme2h7:/home/user/bg2-recovery-20261015/installed`.

The corpus recipe now pins all seven source URLs/digests, retains source media
and recovery receipts in a sibling `.bg2-recovery-*` directory, runs the pinned
REWise and unshield stages, and requires the full installed-tree comparison
before publishing. It preserves the existing root fixture layout and hence
the 644-support-file browser manifest. Dependencies are git, gcc, zlib headers,
and the pinned `/usr/bin/unshield` binary from Debian package 1.5.1-1; dependency
or identity mismatches fail explicitly. `recover ROOT` wraps the individual
steps for a fresh directory containing the seven original parts.

The individual original-media extraction and assembly stages are tested.
The newly connected generic fetcher route has only source-level validation
so far; a fresh end-to-end `fetch-candidate-corpus.js --id=baldurs-gate2-demo
--force` remains pending a separate extraction grant. This recovery does not
add a browser/gameplay/audio/FPS claim.

Distinct from the Baldur's Gate 1 previews in baldurs-gate-demos.md. No BG2
entry exists in the inspected DESKTOP_APPS list or current app registry.

Original local package directory:
`test/binaries/win98-games-a-d/Baldurs-Gate-2_demo-SW-OpenGL/`.
Seven split Wise installer files are present: `bg2demogs.EXE` and
`bg2demogs.W02` through `bg2demogs.W07`. The first six are102400000 bytes each;
W07 is33270892 bytes, total647670892. EXE header strings identify Wise and
"Baldur's Gate II Demo". No payload modification or installation yet.

Run `20261009T0852Z-bg2-installer-preflight` contains exact paths, sizes and
SHA256 for every part. Initial executable SHA256:
`772c67fd2d73599e60a43c74466df11641a55f68ccce02fb82b38e26e666f689`.

Next: transfer the original split package to a temporary boat, inspect the
installer route and extract/install there. Keep all split siblings mounted
together. Installed executable/support paths remain unknown until this is
done. Local disk is near the2GiB floor, so do not extract locally. Serialize
runtime behind Alice; no concurrent second worker under the budget policy.

Acceptance requires registered launch, ordinary input changing gameplay and
a reviewed screenshot with original media/build identity. Installer, menu and
automatic cinematic captures do not qualify. No public deployment or approval
of agreements is authorized by this task.

Original-media transfer started21:12:13Z to bx_42ztf6q5:/home/user/bg2-original-20261009. SCP was unavailable to this API key; existing authorized exec-based file transfer is used instead. Local controller2285616 has immutable21:42:13Z deadline and per-file original/remote SHA256 checks. Receipt scratch/bg2-transfer-20261009/receipt.json is authoritative; partial transfer is not installation. This only copies original files while the one guest-runtime slot stays serialized.

## Remote media staged (2026-10-09T21:38:58Z)

Resumed controller2307995 completed all seven original Wise parts,647670892 bytes, with per-file SHA256 verification on bx_42ztf6q5:/home/user/bg2-original-20261009. Receipt and initial file inspection retained in scratch/runs/20261009T2139Z-bg2-staged-media/. Remote box lacks 7z and unshield; archive listing did not run, even though the piped shell returned0. Next obtain a suitable extractor on the temporary box, inspect the Wise package and determine installed executable/support paths. No installer acceptance, game run or gameplay evidence yet. Boat expires22:04:59Z.

## Outer Wise package extracted

REWise c3d3b68903a90ec53ff7b0a4ae704adc6302814b from https://codeberg.org/CYBERDEV/REWise documents concatenating split W02/W03 files. Original part hashes were rechecked during concatenation. Its default Makefile placed -lz before objects and failed linking; relinking identical objects with -lz last succeeded. Controller131426 completed21:56:59Z. Run20261009T2157Z-bg2-extracted retains extractor revision, exact build command/controller, original hashes and46-file inventory;659095831 extracted bytes. Original failed build129175 is retained remotely, no installer payload was touched by that attempt.

The outer package is a wrapper around another InstallShield installer: /home/user/bg2-extract-v2-20261009/files/MAINDIR/data1.cab, data1.hdr anddata2.cab. Extract those next with unshield; final game asset tree remains unknown. Extra/BGMain.exe is7139374 bytes SHA256944db091d82c6144db8c9a21c085e4504bdc549fca8003c31e309646567bb98b. Extra appears to contain demo overrides, not a complete independently runnable installation; do not launch it with missing resources or silently synthesize config. No game run or agreement acceptance.

Inner InstallShield extraction134145 completed21:59:27Z,651 files830851985 bytes, evidence run20261009T2200Z-bg2-inner-extracted. Grouped files are under /home/user/bg2-inner-20261009/files: hd0_cab contains BGMain.exe/BGConfig.exe/Keymap.ini, plus hd0_data, hd0_music, hd0_override, hd0_scripts, hd0_characters, hd0_sounds andhd0_cache. InstallShield engine groups are also present; do not mistake them for game assets. Next confirm installer destination/group mapping and demo Extra overrides, assemble the original installed tree and run normal startup. No gameplay or final installed layout claim yet.

Named snapshot alice-bg2-20261009 saved3864395776 bytes before temporary-box expiry. Fork bx_hx8msa33 created22:01:05Z, expires23:01:05Z; verify all source/media paths after hydration. Old bx_42ztf6q5 has no live guest/build.

## Main-build character creation and opening dungeon (2026-10-09)

Original installer layout assembled at /home/user/bg2-installed-v2-20261009 on bx_hx8msa33. Main280d28eb1/module527004d9 reaches character creation, opening dungeon and completed Imoen dialogue using ordinary inputs; run20261009T2227Z-bg2-opening-dungeon. Movement not yet verified: prior controller28492/28499 exited22:31:39Z before request59 executed. Fresh bounded movement replay32192 now runs /tmp/bg2-movement-play.js; collect response59 and cleanup. Original demo BGMain SHA944db091; no guest patches or approvals. Register and verify browser after movement; local installed candidate path remains missing.

Installer setup.inx strings confirm hd0 group destinations, Extra overrides and Alias HD0/CD1-CD4 paths. Assembly script/audit are retained in scratch/runs/20261009T2209Z-bg2-install-layout. Windows case-insensitive overlay semantics applied; only installer path aliases synthesized, no gameplay settings changed. Chitin.key references76 files absent from the demo after case-insensitive resolution; exact names in assembly.json, not yet an observed runtime failure. The complete original demo overlay executable SHA256 is944db091d82c6144db8c9a21c085e4504bdc549fca8003c31e309646567bb98b.

Name entry needs ordinary keydown/keyup (65 inserted a); keypress alone did not populate this field. Ended Imoen dialogue with visible ordinary responses, step58 shows dungeon and both party portraits. Prior run request59 has no response and must not count as movement. First character-creation controller24705/24712 also terminated before its late requests46-49; retained run20261009T2221Z-bg2-character-creation distinguishes them.

## Ordinary player movement verified (2026-10-09T22:36Z)

Original BG2 demo native player movement verified on main280d28eb1/module527004d9, run20261009T2236Z-bg2-player-movement; photo978. Ordinary creation/dialogue, select hero via portrait, ground click moves hero away from cage while companion remains nearby.32192/32199 terminal0 at22:36:40Z. Next register complete original media then browser/audio/FPS; frozen native run is not FPS evidence. Installed tree /home/user/bg2-installed-v2-20261009 on bx_hx8msa33; missing local test/binaries/candidates/baldurs-gate2-demo. CLI warnings name missing remote test/binaries/dlls/{shell32,comctl32,ole32}.dll; restore exact fixtures for follow-up. Alice remains second lane under one-worker budget.

Run controller replayed only previously acknowledged ordinary inputs1-58. Request59 clicked terrain; camera shift alone was insufficient proof. Request60 selected the hero portrait (603,41); request61 clicked walkable ground (186,319), advancing200 batches. Reviewed step59/61 show the green-armored player move from beside the central cage to the lower-left walkway while the cage stays fixed and the companion remains behind. This is player control, not an automatic cinematic. Exact source, original executable hash, all inputs/responses, controller, output and clean termination are retained in the self-contained run.

Two existing Baldur Chapters I/II compatibility patches refused unexpected bytes for this different executable, explicitly logged, so those patches were not applied. Three missing real-system-DLL warnings also remain; gameplay proof is scoped to the recorded native route, not complete Windows DLL coverage or browser parity.

## Registered browser route (2026-10-09T23:57Z)

Added local-only app `baldurs_gate2_demo` and corpus candidate `baldurs-gate2-demo`. The complete support manifest contains 644 files (original executable separate), including audio. Installer path aliases resolve against C:\. On temporary bx_hx8msa33, original-main module527004d9 and default browser Worker/WebGL render the menu; ordinary Single Player/New Game clicks reach character generation. Run `20261009T2357Z-bg2-browser-registration` records this partial browser evidence. Browser gameplay, sound quality and FPS remain unverified. The bounded controller61300 is still active; do not launch another browser until it is terminal.

Local media copy remains incomplete. API transfer stopped at23:47:12Z on the2GiB disk guard. Private SSH connection timed out; both processes exited and its temporary authorized key was removed at23:55:10Z. Port forwarding is unavailable to this API key. Compressed, per-chunk/per-file-hashed API transfer now resumes verified files using `scratch/bg2-transfer-20261009/download-compressed.js`, with a45-minute deadline and disk guard; its receipt must prove completion before publishing the local manifest. Original inventory is645 files850839386 bytes. Remote complete fixture is unaffected. Local comctl32.dll exists but shell32.dll/ole32.dll are absent; none were substituted in this browser run.

## Browser opening scene stalls (2026-10-10)

Run `20261010T0014Z-bg2-browser-cutscene` preserves complete ordinary inputs, captures, logs, controller and served-module identity. Character import explicitly says disabled for demo. Created male human lawful-good fighter through normal menus, allocated original proficiency points, named him with ordinary A key, and accepted. Opening dungeon renders, but repeated captures show the same magic-particle pattern. Escape does not establish a skip. A20.032-second observation records0 guest presents/uploads while769116 blocks execute; logical FPS is unknown. This is a browser presentation/progress blocker, not evidence of player control or a diagnosed cause. No runtime exception appears in captured browser errors. Native cooperative gameplay does not resolve this Worker-route difference.

Controller61300 and Chrome61312 ended cleanly at00:14:37.156Z on immutable1200-second deadline. The later thread-popup request arrived after termination and produced no capture; it is not evidence. Fresh diagnostic controller73552 replays only the same ordinary inputs through Accept (omits Escape), then takes8 read-only scheduler snapshots30 seconds apart plus presentation counters. It has its own1500-second guard and private browser output `/home/user/bg2-browser-diagnostic-20261010`; collect that controller before any further runtime. No guest-state edits or speculative fix.

Diagnostic73552/73564 finished00:33:36.758Z, terminal0. **Replay did not reach dungeon**: name was not accepted, final reviewed image is character creation. Run `20261010T0033Z-bg2-browser-thread-stall` records this harness mismatch honestly. Its607 presentations over20.052s and8 stable thread snapshots are a healthy-menu control, not stall evidence. Main previous EIP00912326 leads to PeekMessageA (IAT00a065e0); worker00434d10 follows Sleep (00a06448),00434d9a follows SuspendThread (00a06380), and00434e62 precedes WaitForSingleObject (00a06454). Those states alone cannot identify a broken scheduler. Disassembly excerpts include unaligned leading instructions; only the explicit aligned API-call boundaries support these mappings.

Follow-up controller79682 uses the same original input replay, then explicitly reopens Name, enters A, completes it and accepts, with screenshots and8 read-only thread/register/clock/game-object samples. No guest writes. Output `/home/user/bg2-browser-deep-20261010`,1500-second immutable deadline. Boat extended to archiveAfter01:43:39Z. Media transfer hit its45-minute deadline00:41:21Z after83 completed files799219683 transferred bytes (plus prior verified files); prior receipt preserved, terminal verified, a new bounded resume now copies only missing files. Complete local manifest remains unpublished pending full645-file hash verification.

## Local media complete; replay input mismatch localized

Resumed transfer completed00:48:34.888Z: all645 original installed files850839386 bytes SHA256 verified. The644-support-file `.wine-assembly-browser.json` and `.original-inventory.json` are now published under local `test/binaries/candidates/baldurs-gate2-demo`. Run `20261010T0054Z-bg2-installed-media` preserves both transfer receipts and inventory. This removes the missing-local-media blocker; it does not establish browser gameplay.

Second diagnostic79682/79694 completed00:52:22.833Z, terminal0, but again remained in character creation. Reviewed replay030 shows the Name button; replay031 after its click does not show the modal; replay032 after A still has no name. Run `20261010T0052Z-bg2-browser-replay-mismatch` retains these exact checkpoints plus8 clock/register/memory samples, all scoped to the menu. Manual Appearance click worked. Subsequent manual Done/Name sequence arrived after controller shutdown and produced no capture. Next instrument ordinary click delivery and positively confirm the Name modal before typing, then capture the original dungeon stall. Do not infer its scheduler cause from the menu snapshots. All runtimes and transfers are terminal.

Diagnostic correction: `get_sleep_yielded` in `src/13-exports.wat` reads **and clears** the flag. The second replay's8 memory samples called it; their earlier read-only description is incorrect and those samples may perturb scheduler state. Preserve them as tainted menu diagnostics, not causal evidence. First replay's standard thread snapshots did not call it. Follow-up90293 stops its replay before Name and enables only the existing renderer-input observer; it contains neither these memory samples nor this getter.

## Actual dungeon critical-section stall (2026-10-10T01:23Z)

Controller90293 stopped replay before Name, revealing an earlier divergence: character was a cleric with alignment/abilities/skills unfinished, so Name was unavailable. The visible state was completed manually through normal inputs; renderer observer confirms pointer packets at expected guest coordinates. Confirmed Name modal, ordinary A, Done and Accept reach the dungeon. This is a harness sequencing problem, not a demonstrated broken Name control. The current cleric differs from the earlier fighter, so do not call it an identical character comparison.

Cutscene visibly advances through intruder dialogue and character movement, then stops before player dialogue, **without Escape**. Run `20261010T0123Z-bg2-dungeon-critical-section` preserves actual dungeon evidence. A20.028s late sample records0 presents/uploads despite898086 executed blocks. Browser errors are empty. Read-only registers show main/active-worker clocks advancing by roughly10 seconds between snapshots; no frozen-clock explanation is established.

Worker slot5 (guest tid6) repeatedly parks at EnterCriticalSection thunk07500528, return0045b374, guest CS00c1d816 / WASM0082f816. Direct lock words at01:23Z are debug0, LockCount-1, recursion1, owner1, semaphore0, spin0. Main guest thread1 is polling PeekMessageA around00912326. The original0045b360 wrapper enters its object+8 CS; caller path0063870d →0099ecfa invokes the object's virtual lock method. Owner/recursion evidence narrows the next investigation, but does not prove who failed to release or whether an ownership transition is incorrect. Trace acquisition/release and initialization for this lock before any runtime patch. These live probes omit the destructive sleep getter; their controllers are preserved.

Ordinary stop completed90293/Chrome90305 at01:23:50.174Z, terminal0. All runtime/transfer jobs are terminal. Native player movement remains valid; browser player movement, sound quality and logical gameplay FPS remain unverified. Local media is complete, so no fixture-transfer blocker remains.
# Concurrent packed critical-section reproduction (2026-10-10)

The browser's stuck section at guest `00c1d816` is misaligned by two bytes.
The original implementation avoids a WebAssembly unaligned-atomic trap by
using an unprotected load/store for the owner claim. A standalone test with
two actual Node workers sharing the original main module `527004d9…` reproduces
overlapping owners, lost protected increments, and a final owner with
recursion 1 but LockCount -1. The aligned control completes 100,000 increments
without overlap and releases normally. Evidence:
`scratch/runs/20261010T0131Z-unaligned-cs-race`.

The candidate serializes packed owner claim/release using the existing
split-lock mutex, held only for memory accesses, never across guest execution,
host imports, callbacks or parking. Aligned sections retain their CAS path.
Canonical build and concurrent Enter/TryEnter/recursive tests across offsets
0,1,2,3,5,6,7 pass, as do the original reproducer and 26 existing CS checks.
Candidate module: `9b307a5c28acffd256dceacf43e261e3997a171cb21a01d1804ebba1cc61774c`.
Browser verification on that candidate now passes the opening cutscene and
Imoen's dialogue, followed by two ordinary player-directed floor movements.
Run `20261010T0146Z-bg2-browser-lock-fix` contains reviewed before/after images,
trusted input records, and the served module hash. The worker that previously
parked on the corrupt section now waits normally on its event. Controller
101560 and Chrome 101572 exited cleanly at 01:45:36Z. Final concurrency tests
also exercise non-owner Leave and abandoned-section reuse for packed layouts.

Audio and logical gameplay FPS remain unqualified. A pointer alignment issue
is visible after entering gameplay: the guest cursor does not match the page
click location. Keyboard dialogue choices and floor clicks still establish
control, but coordinate mapping needs its own investigation. Do not describe
the game as fully qualified from this run alone.

### Pointer diagnostic correction and current-main repeat

`Puppeteer.connect()` defaults mutate the attached page viewport. The live
probe therefore was not browser-layout-neutral even though its guest exports
were reads. A fresh diagnostic measured the canvas CSS rectangle changing
from 660x568 to 460x336 after attachment. Use `defaultViewport: null` when
attaching to an existing browser. Explicitly restoring the original 1000x800
viewport removed the discrepancy without changing runtime input code.

Run `20261010T0208Z-bg2-pointer-geometry` repeats the complete cutscene,
ordinary dialogue click and floor-directed player movement with the viewport
preserved, on integrated-main module
`b84324ed9ad9c04a780d418348b22a065642cdea08422a74b06d2635019116de`.
The earlier setup replay diverged during the diagnostic resize and was
completed manually as a dwarf fighter. Controller107744/Chrome107756 exited
normally at02:08:22Z. The pointer mismatch is a harness side effect, not a
remaining demonstrated game-input defect. Gameplay qualification is complete;
audio and logical FPS remain separate follow-ups.

## Current-main Cell02 release (2026-12-04)

[Minsc cell-release continuation](bg2-minsc-current-gameplay-20261204.md) recovers
the documented original opening on current module1ed327e8, then uses ordinary
dialogue to open Cell02 and reach Minsc's free-state conversation. Viewed frames,
the guest-produced two-member baseline save and final guest-thread state are
retained. External SIGTERM ended the run before recruitment; no new membership,
combat, raw Cell02 flag or emulator defect is claimed.

## Ordinary Minsc recruitment (2026-12-04)

[Minsc recruitment and retained quicksave](bg2-minsc-recruitment-20261204.md)
loads the authentic guest autosave through the normal menu on current1ed327e8,
opens Cell02, recruits Minsc, and demonstrates independent party control.
The guest's three-member quicksave and current7209 checkpoint are retained.
The separate WARP queue closed on its disk guard before starting a guest;
the new nested perf-suite entry is preparation only, with no new timing claim.

- 2026-12-04 recruited-party continuation: [Jaheira quest, authentic quicksave reload, checkpoint restore and strict 10s all-instance gameplay capsule](bg2-party-progress-20261204.md). No combat or area-transition claim; no CPU timing.

- 2026-12-05 [next quest-action attempt](bg2-next-quest-20261205T0027.md): single300s exclusive budget wait expired before guest startup; no new action, save or restore claim. Checkpoint10531 remains the predecessor's latest verified state.

- 2026-12-05 [western equipment-table key pickup](bg2-dungeon-progression-20261205T0100.md): new yellow-key transfer, authentic quicksave reloaded with key retained, and new normal S13859 restored with byte-identical PNG plus20 continuation. No Jaheira release claim; supersedes S10531 for this party route while retaining prior pins.

- 2026-12-05 [Jaheira rescue from S13859](bg2-progress-20261205T0123.md): already acquired key opens her cage, relief dialogue and fourth party portrait verified; new eight-file authentic quicksave reloads normally, and S18525 normal restore is PNG byte-identical with20-batch continuation. Prior qualified inputs retained; no combat claim.

- 2026-12-05 [original-party dungeon movement fixed-work replay](bg2-gameplay-perf-replay-20261205.md): S75301 exact full restore; Minsc floor arrival personally reviewed; 300-batch WARP passes full memory and all six instances' globals on V8/SpiderMonkey; S77202 recovery checkpoint saved. Actual 3766ms is a supplemental short window, excluded from the canonical 8..12s perf corpus. Original recipes/pins and historical UNKNOWN/rejected scopes preserved.

- 2026-12-05 [canonical 9820ms gameplay window](bg2-canonical-gameplay-window-20261205.md): S77202 full restore crosschecked against WARP SNAP memory/all globals; 296 presentations and strict FULL both-engine replay; separate loadRecipe-compatible canonical entry. Party continuation observed in-window; directly selected Minsc floor arrival is explicitly post-END. Original four recipes/pins unchanged.
