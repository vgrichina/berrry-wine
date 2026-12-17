# NetHack 3.4.3 for Windows

2026-12-17: [7712 producer repair](nethack-producer-causal-repair-7712-20261217.md)
authenticated 7692's actual block reader and added strict atomic-load effect
proofs, with full-512-MiB V8/SpiderMonkey controls. The fresh same-input S145
original still failed 180 seconds at input batch 147 and closed without leaks;
record/native/full-state/work/perf-suite remain uncompleted. No CPU gain claim.

2026-12-13: [5436 west-corridor continuation](nethack-authentic-first-new-room-5436-20261213.md)
left the starting room from the clean 5428 Save, revealed the west corridor,
and stopped at another closed door after 11 individual movement commands and
two read-only Looks. First new room remains unknown/not reached. Codex stayed
alive at HP15(15), visible T7→T15; one ordinary Save naturally exited0 and
retained authentic 18,783-byte progress. No second door action or original.

This target is the native Win32 graphical build, `NetHackW.exe`, from the
official NetHack 3.4.3 package. The official download page identifies this
package for Windows 95/98 as well as later Windows versions. It is not a DOS
build.

## Original package

- Download page: <https://www.nethack.org/v343/ports/download-win.html>
- Official archive: <https://www.nethack.org/download/3.4.3/nethack-343-win.zip>
- Size: `2,046,488` bytes
- MD5: `b91739c9f101a787220853eae904941d`
- SHA-1: `5b8e4717fb18d7888678f54b47aafd0060bf576b`
- SHA-256: `c067acbca513961640e0064da21ec41359fda5150533ed53132012d188184ff7`
- `NetHackW.exe` SHA-256:
  `0da7a494f0f3c87b20227d4ff77f5e0964609efa3d43b70e11fea87e6adcb951`
- `nhdat` SHA-256:
  `ab99c6962e4e1057390c9916f9e99a1afc887f37e2cc3b17a5b96954217d03b1`

The archive contains the graphical and console executables plus 11 companion
files. It has no installer: its own `README` instructs users to unzip every
file into one directory. The candidate fetch recipe performs that documented
installation step on the unchanged official ZIP.

The included NetHack General Public License permits verbatim redistribution
when the copyright, warranty, and license notices remain intact and the stated
source-access conditions are met. The Sources page links the official package;
the fetched runtime remains a local, gitignored compatibility fixture.

## Compatibility fixes

NetHack opens files using drive-relative names such as `C:defaults.nh` and
`C:user-Codex.0`. Win32 resolves these against that drive's current directory.
The VFS previously treated the colon-relative spelling as a literal path, so it
could not find files mounted at `C:\`.

After that path fix, a missing save file still produced NetHack's **Bad
directory or name** error. `CreateFileA/W` returned `INVALID_HANDLE_VALUE` but
left `GetLastError()` at zero. The statically linked CRT translated that stale
value to `EINVAL`. Failed opens now publish `ERROR_FILE_NOT_FOUND`, allowing the
normal new-game path to continue.

The app also needs `HACKDIR=C:\`. Registered app environments are now applied
before DLL loading in both browser guest modes and by the CLI. An explicit CLI
`--env` value overrides the registered default.

## Gameplay gate

The gate selects a random character, dismisses the release notes and character
story, captures the tile dungeon, then sends cursor movement and requires a
pixel change inside the map. It launches one frozen CLI process, controls it by
streaming JSON over stdio, and relies on the CLI's own `--max-seconds` guard.

```bash
node tools/fetch-candidate-corpus.js --id=nethack-win32
bash tools/build.sh
NETHACK_SCREENSHOT=/private/tmp/nethack-gameplay.png \
  node test/test-nethack-win32.js
```

## 2026-10-10: movement and turns verified; paints, not frames

This build runs with **`number_pad` on**: letters are commands (`l` asks
"Loot in what direction?" and then shows the direction help) and digits move.
After the gate's three clicks (Dlvl 1, T:1 at batch 620, 25,000-block
batches), typing `6` three times (keydown + char + keyup) walks the Ranger to
the east wall, picks up "g - a whistle" and advances **T:1 -> T:4**. The gate's
arrow-key check only proves the cursor moved, not a turn. Evidence:
`scratch/runs/20261010T0720Z-nethack-control-paints`.

NetHack repaints on demand per child window: across those 3 turns, 11
`BeginPaint`/`EndPaint` cycles (map `0x10003` x6, status `0x10004` x4, message
`0x10002` x1), tiles drawn with 38 `StretchBlt` and 14 masked `BitBlt`. Measure
turns and paints; there is no frame loop.

## 2026-12-12: builtin COMCTL startup export; first turn still unproved

Fresh registered browser launches on published main `5f19a19061afc788120131e420e24963b82960eb`
(module SHA-256 `1879d272a8b977ff4a561a35f341c86726fae96893539e36a449fbf2a2205b6f`)
failed with **Program initialization has failed** before character creation.
The original official source's `GetComCtlVersion` loads COMCTL32 and queries
`DllGetVersion`; absence means version 4.0, below WinMain's required 4.71.
The browser uses builtin common controls, whose existing file-version identity
is 4.72.3110.1, but that component export was missing. No game code was changed.

The fix supplies the component's legacy 20-byte `DLLVERSIONINFO` through public
`GetProcAddress` on builtin COMCTL32: major 4, minor 72, build 3110, Windows
platform 1, `S_OK`. Other static modules do not acquire this export; real image
exports retain precedence. Guest scalar accessors support direct, shared-heap,
and non-affine page mappings. `test/test-comctl-dllgetversion.js` uses real x86
calls and real TIDs 1..16. The same final fixture fails on the published module
only because the export is absent, then passes 48 valid queries on the candidate,
including complete buffer bounds, ABI, last-error preservation, unsupported
structure sizes, name/module negatives, and the real-export control.

The candidate module `15e402e167df8ecada420eb8470e6733d8790f7cd0b5da3752a8f9bdddf005b3`
passes startup in a fresh default Worker/deadline-clock browser, shows the release
notes and ordinary name dialog, and accepts typed `Codex`. It does **not** prove
character creation or a dungeon turn: subsequent ordinary dialog input remained
queued while the Worker reported yield 15. The run was stopped there, with no
direction input, second production fix, or cursor-as-turn claim. A name-entry
observer initially resized the viewport, and its following click used stale
coordinates; restoring the viewport did not advance the dialog. Some observer
samples also failed by-value serialization; sanitized observations and the helper
failures are retained. The audio observer returned null, so audio activation is
unverified. All three browser scopes closed with released memory and browser
stdout/stderr EOF.

Evidence: `scratch/runs/nethack-browser-first-turn-runtime-fix-20261212T4016/`.
The missing-only fixture recovery used the official ZIP with SHA-1
`5b8e4717fb18d7888678f54b47aafd0060bf576b`; original files/configuration remained
unchanged afterward. Packaged `defaults.nh` specifies `number_pad:2`, `time`, and
tiles; the Guidebook confirms digits move. A future first-turn run must choose a
visible valid neighboring tile, send one physical digit down/char/up, and show
both the hero moving against the fixed map and T:1 to T:2. The existing arrow
cursor test remains unchanged and cursor-scoped. No save/config/character bytes,
seed, Windows version, font, callback, input, or lifetime policy was forced.

## 2026-12-12: fresh ordinary name input and first actual turn

A fresh original browser run on published `607d206a3dda6931ac5a363d80cf1c64bc8029e3`
(module `15e402e167df8ecada420eb8470e6733d8790f7cd0b5da3752a8f9bdddf005b3`)
works through the name dialog without another emulator fix. The viewport stayed
at the browser's default 800x600 throughout; every observer connection used
`defaultViewport:null`. The visible canvas remained 640x509, displayed at
460x366. Coordinates were taken from each current screenshot, with no viewport
restoration or reuse of the previous task's endpoints.

Ordinary clicks dismissed Welcome, focused the visible name EDIT, submitted
`Codex` with OK, accepted the all-random character with Play, and dismissed the
story. Bounded trusted DOM records, renderer routing traces and an observational
`takeInput` wrapper show the five physical name keystrokes entering the owning
process and draining completely. The live Worker had focus HWND `0x10008` and
continued polling even while idle slices reported yield 15. Name OK targeted
`0x10006`; the guest's own DLGPROC called `EndDialog(0x10005,1)`, and its normal
continuation opened the character dialog. Thus yield 15 alone does not establish
an input-delivery defect. The earlier resized/stale-click run remains an honest
unresolved failure; this run does not establish its exact causal boundary.

The random lawful male human Monk reached Dlvl:1, T:1. One physical **Digit6**
down/character/up used the original `number_pad:2` setting and an open east floor
tile. The guest log records exactly WM_KEYDOWN/WM_CHAR/WM_KEYUP, each with
wParam `0x36`. The red hero tile remains at the same viewport position while
the fixed room wall moves left by one 16-pixel native tile (about 11–12 display
pixels), proving movement relative to the map. The visible status changes
**T:1 -> T:2**; the later released capture stays at T:2. No second direction
was sent. Stop then released guest memory, closed the browser with exit 0 and
both output EOFs, and removed the task's temporary profile.

Evidence: `scratch/runs/nethack-name-dialog-input-runtime-fix-20261212T4032/`.
The 13 original files and packaged configuration are unchanged; generated game
state remained in the run's VFS/registry. No new production fix or RED/GREEN
claim is warranted. The existing arrow cursor test is unchanged.

## 2026-12-13: first inventory attempt stopped at the visible launcher

Run `scratch/runs/nethack-browser-first-inventory-20261213T5396/` did **not**
reach a guest, dungeon, or inventory. The supplied Guidebook documents `i`
as listing everything carried (line 707), Escape as abort (line 537), and the
status Time field as elapsed turns (lines 383–385). No explicit inventory
turn-cost promise was found; an eventual result must compare visible counters.
No item-description action was attempted.

The exact registered app is `nethack_win32`, using the original `NetHackW.exe`,
13-file manifest and `HACKDIR=C:\\`. All original and manifest hashes match
4032 before and after this attempt, including the packaged `defaults.nh`.
The qualified source was exact Git `21f7c584c76923d9f707c450bf81ec639f265d98`,
now published, with all 160 compiler inputs verified. Its separately compiled
module SHA-256 is
`79db3f7375f5feb719563ef51dbf98061773fabcd5ac5263756371d4e95eeeb9`;
this module was prepared but **never served, compiled by the browser, or
executed**. Shared foreign/frozen WIP was excluded, and no production code
changed.

The normal desktop omits this local candidate. Static inspection also showed
that `?app=nethack_win32` automatically launches, while the required visible
launcher helper rejects direct-launch mode. Before browser creation, the
coordinator explicitly authorized ordinary `/index.html?candidates` instead.
The fresh private Chromium profile used `defaultViewport:null` on launch and
the sole observer connection; the actual viewport stayed 937×773. COOP/COEP
were set and `crossOriginIsolated` was true. The visible desktop Read Me was
inspected and closed through its own Close button before the one helper call.

NetHack's icon was at `(12,980,80,84)`, below the visible desktop. Its
`screen-wrap` parent clips overflow rather than exposing ordinary scrolling.
Helper `6c571520b2544ffbd22a1671f819ca559f60be32` refused
**control outside viewport/empty** before sending a launch gesture. No forced
click, scrolling override, resize, debug launcher, URL auto-launch, retry,
game command or configuration change followed. This is a launcher reachability
failure, not an original-game regression or an inventory result.

Chromium closed with exit 0 and both stdout/stderr EOFs; the server and private
profile closed. Native supervision recorded exit 1, no leaks, and actual
supervisor/lock waits of 1 after the helper refusal. The extra outer wrapper's
tool terminal returned 143 without writing `outer-close.json`; its final wait
and pipe receipts are missing, with no sender attribution or healthy outer
custody claim. Recorded native PIDs were checked absent afterward. Stop and
memory-release acknowledgments are **N/A because no guest was created**, not
missing acknowledgments from an active guest. The fixed 720-second runtime
and 30-second cleanup bounds were not extended. There is no carried-item list,
description, dungeon return, released game-key, or unchanged-turn claim.

## 2026-12-13: ordinary scrolled-catalog inventory list and dungeon return

Fresh scope 5416 proves one inventory list and return on published Git
`b9ed1339bf02f6e294994245572cb0db2915a97a`, including 5408's catalog-scroll CSS.
It does not retry the earlier unknown outer custody or use that scope's endpoint.
The original 13 files and manifest match 4032 before and after, including
`NetHackW.exe`, `nhdat`, the supplied Guidebook and unchanged `defaults.nh`.
The exact registered app remains `nethack_win32` with `HACKDIR=C:\\`.

The ordinary `/index.html?candidates` desktop first showed Read Me. Its visible
titlebar X was closed before a trusted wheel gesture scrolled the actual catalog
650 pixels. NetHack then occupied `(12,330,80,84)` in the unchanged 937×773
viewport; the retained capture and center hit test show it fully visible and
uncovered. The unchanged launcher helper was called once and sent its ordinary
two clicks. No forced DOM scrolling, resize, zoom, direct-launch URL, hidden
control or runtime override was used. Every browser connection used
`defaultViewport:null`; the fresh private profile was cross-origin isolated.

Ordinary Welcome, typed `Codex`, name OK, all-random Play and story OK reached
Dlvl:1, T:1 as a chaotic male elven Ranger. One trusted `i` down/up opened a
clearly drawn carried-item list. Its visible portion shows a blessed +1 elven
dagger in hand, +1 elven bow, two arrow stacks, and an uncursed +2 elven cloak
being worn. Only OK and Cancel were offered; no explicit read-only description
action was visible, so no entry was selected and no description is claimed.
The list scrollbar was not traversed; this proves the visible list, not a census
of everything carried.

One Escape down/up closed the list and restored the dungeon and status. Both
the immediate and settled released captures visibly retain **T:1**, matching the
pre-inventory capture. This is a counter comparison for this run, not a general
zero-turn guarantee inferred from the manual. The trusted key records are
balanced; the final renderer physical map marks `i`, Escape and every sampled
name key released, and the input queue is empty. No movement, item action,
save, bones, restart or second inventory command followed.

The exact published source was served without rewriting physical foreign or
frozen WIP. All 160 compiler inputs and compiler/build fingerprints match Git;
the separately compiled, served and browser-observed module is
`79db3f7375f5feb719563ef51dbf98061773fabcd5ac5263756371d4e95eeeb9`.
All 420 successful response hashes match the qualified Git view, original
manifest/media, or that module. Optional catalog/common-type-library/bundle
404s did not prevent the observed route. Actual defaults include a 512 MiB
guest, Worker backend and deadline clock; the observed AudioContext was running,
without an audio-fidelity claim. No production code, helper or tracked test
changed; this notes-only result needs no full build or new regression test.

The single original scope lasted 135.399 seconds inside its fixed 720-second
primary and 30-second cleanup bounds. Stop acknowledged stopped state and memory
release without pinning. Chromium exited 0 with both pipe EOFs; native supervision,
actual supervisor/lock waits, the outer wrapper and actual tool terminal all
returned 0. Server and task-private profile closed. All 163 recorded PID checks
are absent. Process discovery was sampled; the outer JavaScript wrapper's
historical start token and some compiler descendant tokens were not serialized,
so those entries prove literal PID absence only. Nested renderer/audio ACKs are
not independently qualified. The document listener did not retain guest-phase
mouseups; physical-key release evidence is complete. An initial static verifier
had a CommonJS variable-name syntax error, corrected without another original.
There was no remote box, worker, subagent, deployment or Windows/Wine oracle.

Evidence: `scratch/runs/nethack-scrolled-catalog-inventory-20261213T5416/`.
The qualified Git identity above is distinct from the final notes publication;
final publication, helper/media pins, selected captures, custody receipts and
artifact seal are recorded there, with `result.json` written last. This scope
is closed; no further original was run.

## 2026-12-13: authentic ordinary save and fresh restore

[Save/restore scope 5424](nethack-authentic-save-restore-5424-20261213.md)
proves capital S, reviewed ordinary confirmation, natural guest exit 0 and
clean memory release, followed by exact game-written save/profile export and
a gated fresh-profile restore. A new Codex, lawful male human Samurai, moved
T:1 → T:2 before saving; the second scope restored the same Hatamoto at T:2,
HP:15(15), matching status, map and visible carried items, then made one
clear-floor move to T:3 and stopped. No new character was created in restore.
The 18,588-byte original save was neither edited nor manufactured; no lock
remained after Save. Both scopes closed cleanly within fixed 720+30-second
bounds. See the focused note for hashes, selected pixel comparisons and custody
limits. Evidence: `scratch/runs/nethack-authentic-save-restore-20261213T5424/`.

## 2026-12-13: one authentic-checkpoint door interaction and ordinary Save

[Door interaction 5428](nethack-authentic-door-interaction-5428-20261213.md)
proves a nearby closed door opened through `o`/west, visible **The door opens**,
changed tile and T:6→T:7, followed by one clean Save. The retained game-written
checkpoint is 18,719 bytes, SHA-256
`e44ea0f09c29d90259d5cb1c95e642104ff2a11728eb8aebe95a4015105ef139`.
One fresh scope used only FIRST5424's authentic Save; no second restore
verification, new character, item action or production change.

## 2026-12-13: clean5436 western door resists; no new room

[5444's single open-west attempt](nethack-west-door-next-room-5444-20261213.md)
restored clean5436 Codex, human Samurai Hatamoto HP15(15), confirmed the west
closed door with one Look, then reviewed `o`'s direction prompt and sent west
once. **The door resists!**, unchanged door/hero geometry and T15→T16 stopped
the route. No movement, second attempt or Save; first new room remains unknown.
Explicit Stop released memory; Chrome/native/lock closed0, while actual outer
tool143 lacks its final wrapper receipt/EOFs. That custody limit is retained;
no retry or second scope. Prior clean5436 remains the checkpoint; stopped-live
exports are evidence only, never reusable level/locks. All 13 media/config,
160 compiler inputs and 420 served pins match; qualified and final identities
remain separate. Evidence: `scratch/runs/nethack-west-door-next-room-20261213T5444/`.

## Compatibility list screenshot (2026-12-15)

The compatibility page uses an earlier reviewed picture. The bounded capture commands and observations are recorded in `scratch/runs/20261215-compat-screenshots/inventory.json`.
