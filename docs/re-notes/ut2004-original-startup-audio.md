# UT2004 original startup with audio

## Original recovery and license boundary (2026-12-12, task 4048)

The requested audio-enabled startup is **unverified**. Recovery encountered
the original demo EULA before any installer or game execution. Owner approval
was requested; no acceptance is inferred from historical installer results.
This is a media/license prerequisite, not an emulator failure.

The registered `ut2004_demo` entry still uses `-d3d -window -nosound`.
The authorized diagnostic removes only `-nosound`; renderer, window, clock
and CPU defaults must remain intact. No production source or launch profile
changed in this investigation. UT2003 fog/death work remains separate.

The candidate directory initially held only empty installed directories:
no installed executable, companions or browser manifest survived. The exact
original package was recovered from
`https://archive.org/download/UnrealTournament2004Demo/Ut2004-NewDemo.exe`:

- Size: **296049152 bytes**.
- SHA-1: `5e224a3de711da9085cddd9929499789690043c7`.
- Retained once at
  `test/binaries/candidates/unreal-tournament-2004-demo/Ut2004-NewDemo.exe`.

Only the archive listing and original `System/DemoLicense.int`,
`System/License.int`, and `Help/ReadMe-demo.int.txt` were extracted for review.
`DemoLicense.int` begins with an end-user license agreement and says
"BY USING OR INSTALLING THIS SOFTWARE" constitutes agreement; its opening
also covers placing/copying the software on storage. No Setup.exe, original
game executable, license control or game input was executed. The task's
explicit new-EULA approval requirement stops dependent execution here.

The installed executable's expected SHA-256 remains
`2a95e2fa8c22ae94eb1c361fdb49ea8ec44c5e2a93faa00831308c01e951db8d`;
it was **not newly verified**. The candidate manifest and
`tools/install-unreal-demo.js` record the original UnrealSetup recipe and
its own shipped MSVCR71 dependency. That tool was not run: it automatically
clicks through pages, validates a game launch, rewrites configured INIs and
replaces its output tree. A future approved recovery must instead keep
installer/generated INI/save/registry state in a fresh run-only VFS, retain
original companions, validate identities and copy only missing originals.
No installed payload, substitute DLL or generated candidate state was added.

Earlier API causes and routes are in
[unreal-family-demos.md](unreal-family-demos.md). In particular, UT2003's
browser private-DLL resolver repair already allows mounted native Vorbis
dependencies, while its CLI music-fade timing observation is distinct.
Neither establishes UT2004 audio compatibility without its original run.
No missing API, loader/audio root cause, RED/GREEN fixture, audible output,
menu or first world is claimed by this recovery-only result.

The Node 24 locked full build passes. Eight focused checks pass: browser
mounted-DLL resolution, browser launch options, DirectSound buffer format,
DirectSound lock contract, protected GetKeyNameText output API, terminal
Stop, AudioWorklet release and `tools/check-load-pe-callers.js`. These are
existing compatibility guards, not UT2004 startup evidence. The build emits
its ordinary wall-time budget warning; all required build gates pass.

Evidence is in ignored
`scratch/runs/ut2004-original-startup-audio-runtime-fix-20261212T4048/`:
source/media pins, original license/manual text, recovery recipe, native
supervisor receipts, checks, publication/CI and final closure record.
No browser, server, remote box, worker, guest patch, disassembly, dump,
performance run or public deployment was created. Box ID/state/expiry and
stop receipt are null. Audio diagnosis requires explicit EULA approval and
recovery of the original installed fixture before a fresh bounded run.
