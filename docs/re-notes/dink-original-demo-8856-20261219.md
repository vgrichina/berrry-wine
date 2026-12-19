# Dink Smallwood original 1.01 shareware — 2026-12-19, worker 8856

**First-room player movement and normal guest Quit passed.** The original 1.01
shareware is registered locally as `dink_original_demo`, with the complete
unmodified package. No production emulator compatibility repair was needed.

Evidence: `scratch/runs/dink-original-demo-8856-20261219/`.
No earlier Dink title was found by a case-insensitive Dink/Smallwood search of
`lib/apps.js`, `TODOS.md` and all Markdown investigation notes, including dated
notes and the index. Strict SSH pull on main passed before acquisition.

## Original package and licence

[RTSoft's Seth-maintained Dink page](https://www.rtsoft.com/wiki/doku.php?id=dink)
links The Dink Network. Its
[official versions archive](https://www.dinknetwork.com/file/dink_smallwood/versions/)
credits RTSoft and identifies 1.01 Demo as the October 15, 1997 shareware
archive. The [version page](https://www.dinknetwork.com/file/dink_smallwood/version/1_01_demo/)
provides the actual
[original ZIP download](https://www.dinknetwork.com/download/dink_smallwood-1_01_demo.zip).
The complete response was HTTP 200, application/zip, 10,962,185 bytes;
SHA-256 `b409b502efc8c1dd908e521fc6a7673ec54f0f93dc0e2a7038f97fc03cba5932`.
Archive CRC testing passed all 2,591 members. Full uncompressed closure is
38,346,134 bytes, preserved with per-file sizes and SHA-256 in
`package-manifest.json`; ZIP central-directory details are retained losslessly
as `archive-directory.txt.gz`. All retained source bodies total 10,996,080 bytes,
within the 32 MiB cap. The first size-limited preflight refused the advertised
ZIP Content-Length before retaining any body; one subsequent complete bounded
GET fetched it. No Range, 403/429 retry or unknown-fixture retry occurred.
No upstream cryptographic signature was offered or independently verified.

The included README identifies V1.01 shareware and documents unzipping with
all directories then launching `dink.exe` normally. The archive has no
installer. This direct launch is the original documented installation path;
no installed executable was substituted. Requirements include DirectX 5.
The included licence was read before execution. It identifies RTSoft's
copyright and requires the complete unmodified shareware package, with no
renaming, merging, deletions or additions to the original files. No explicit
reverse-engineering ban appears in that text. No guest disassembly or memory
inspection was needed. Original paths and bytes are preserved; encoding URL
transport does not rename guest files. No modified game, full retail image,
HD/FreeDink/SDL/community upgrade or 1.04 fallback was acquired.

The README documents arrow movement, Ctrl for weapon, Space for look/talk,
Shift for magic, Enter for item selection, and Escape for load/quit options.
Its shareware boundary is the small initial area, with fists and learned magic;
no attempt to cross the boundary occurred.

## Canonical build and first diagnostic

Pinned source commit: `121f9bc86bdd788df7ed4e932ec8996dadee8a0d`.
A fresh Node 24.22.1 build passed under `flock /tmp/wine-build.lock`, using
retained Git source-view reads and canonical enumeration to exclude foreign
WIP. Complete compiler provenance, actual compiler inputs, module, facts and
map were verified and retained. The module SHA-256 is
`5d2418d167cefbd06523f3e5efd500bbcb7e7aac11738f244a87ed782f81596b`.
No production source was changed or foreign WIP adopted.

The first ordinary browser launch used explicit `/opt/google/chrome/chrome`
(Chrome 151.0.7922.108), a fresh disk-backed profile/canvas, production launch
and native supervisor, default clocks/audio/rendering and the isolated guest
Worker. All three emulator locks were acquired in ascending order because
free disk was below 2.2 GB. Admission was 1,953,480,704 bytes with more than
2.5 GB available RAM; the runtime guard was 1,750,000,000 bytes.

This diagnostic exposed **an error in this worker's new local manifest**:
raw `LEVEL#` URL paths caused the browser to treat the remainder as a
fragment. Ten original level-number BMPs could not be fetched; the page
showed a download-problem dialog. This is not evidence of an x86 or DirectX
compatibility gap. The source archive is complete. No Retry or guessed guest
input was sent. The run was closed: native exit 0/no tracked leaks, normal
Chrome close, forced guest retirement and released memory. Host Stop is not
normal game Quit. That failed endpoint remains closed.

The corrected manifest encodes individual URL path components and leaves the
original guest paths untouched. All 2,591 URL/path roundtrips passed; all ten
`#` filenames passed actual HTTP 200 plus exact-byte SHA comparison, recorded
in `url-controls.json`. The second and final fresh launch used only
this tested correction and the same absolute admission deadline,
02:03:54.659 UTC. It admitted at 01:59:02.547 with 1,950,064,640 bytes free
and 5,049,092 KiB available RAM. Owned build logs and facts were stored as
lossless gzip with exact decompression SHA verification to recover space;
`facts-lossless-storage.json` and `lossless-log-storage.json` retain recipes.
No deadline extension, peer cleanup or third original occurred.


## Actual gameplay, controls and normal Quit

The second launch reached the rendered v1.01 title menu and then the original
first room with fireplace, table, beds, player and moving NPC. The initial
absolute Start click did not activate it: this game uses relative mouse
motion for its menu cursor. A small ordinary pointer delta visibly moved
the guest cursor by the same amount; a subsequent relative delta moved it
onto Start, producing the shipped highlight/arrow. Clicking in place then
started the game. The archive's original START.C/START-1.C and ESCAPE.C were
read only to establish their menu and Quit route for Windows 98 emulator
compatibility. No guest disassembly, dumps or patching occurred.

Selected before/after screenshots in `second/` show the blue/green player
near screen x355 beside the fireplace, then x503 at the right wall after
450 ms Right, remaining there after release/no further input. A separate
160 ms Left moved him back to x442. The room geometry remained fixed and
the red/brown NPC moved separately. This establishes player-owned movement
with persistent world-position consequence beyond the menu. It does not
establish combat, quest completion, saving, another level or full playability.
All mouse/key inputs used ordinary balanced native Puppeteer events.

Escape opened game options; two separate 60 ms Down presses selected Quit
to Windows, Ctrl selected it, then Ctrl confirmed the visible Yes choice.
At 02:02:40.352 UTC the guest logged ExitProcess code 0 and Program exited.
The retained `normal-quit-state.json` and screenshot show Ready, no windows,
running false, stopped true, Worker retired, no memory, and forced false.
This happened before any host Stop or later process termination. The README's
emergency Q key was not used.

**Surrounding teardown anomaly:** at 02:02:50.382 the native supervisor
received SIGTERM from an unknown sender. Chrome ended by SIGKILL and the
scope returned 143; its receipt says no tracked leaks. This occurred about
ten seconds after successful guest Quit; neither the browser close nor the
whole native scope is claimed as a normal close. The failed/closed endpoint
was never contacted again. The second authoritative disk guard sampled
a minimum of 1,895,219,200 bytes in 1,811 samples, with no trigger/failure.
No source attribution for the external signal is inferred.

## Local corpus registration and validation

After genuine gameplay and Quit, the package directory was renamed (no
asset copying or modification) into
`test/binaries/shareware/dink-original-101/`. The ZIP remains in the run
folder. Recovery is an ordinary unzip with directories into that location;
verify every file against `package-manifest.json` before reuse. Media are
ignored and are not held in Git. Original README/licence are included.

`lib/dink-original-demo-files.json` lists the complete 2,591-member closure,
including the executable and all documentation. The local app entry uses
the same executable guest path and working directory as the successful run.
Its ten exact guest-path overrides encode the original LEVEL# URLs for the
browser and retain raw filesystem paths for Node; the maintained manifest
merge replaces those ten raw entries. Independent native/browser registry
controls verify 2,591 unique guest mappings, all sizes and all SHA-256 values
against the tested package. No new guest execution is implied by these
registration controls. The app appears only in LOCAL_CANDIDATE_APPS;
DESKTOP_APPS is untouched. No deployment or public promotion occurred.

The app-file policy, feed, and loading-audit neighbors passed. The first
post-change build correctly required an apps.js whole-file callback census
review; a feature-owned hash-anchored metadata review records that registry
descriptor mapping introduces no asynchronous/guest callback lifetime. The
final canonical Git+OWNED Node 24 build and reviewed metadata are retained
separately. The sizes generator initially removed 922 unrelated recorded rows;
the final metadata preserves every baseline row and adds exactly the ten
Dink descriptors. A final locked build runs against that settled source view.
The callback review-chain controls passed. The broader callback-census
mutation test fails at its pre-existing host-file mutation target on both
pinned baseline and registered source; it is not claimed passing or repaired.
No API/x86 repair or baseline-FAIL/fixed-PASS CPU claim is made.

The perf-suite entry remains UNREADY game-preparation: there is no eligible
fixed-work snapshot/WARP window or measured CPU/FPS. Actual first movement
and normal Quit do not supply performance numbers. Preparation admission
and measurement refusal were checked. No benchmark or external box was
created; box ID/state/expiry/create/delete/stop receipt are all null. Frozen
paths, foreign WIP, recovery maps/patches and RAW donors were preserved.
