# HyperBall installed and retained; first board blocked at black menu (9528)

2026-12-19. The original shareware installer now has a retained installation:
**84 files, 9,532,911 bytes**, including every one of its **83** `File Copy`
entries plus `install.log`. First-board play and ordinary guest Quit remain
unproved. No emulator code, app catalog or deployment changed.

Evidence: `scratch/runs/hyperball-installed-first-board-9528-20261219/`.
Read the preceding [9512 destination/copy observation](hyperball-destination-blocker-9512-20261219.md).
Its normal installer exit did not retain VFS; the missing historical installation
is not a regression. This task armed maintained `test/run.js --save-vfs=DIR
--save-vfs-prefix=C:\xtreme\hypersw` **before** ordinary installer launch.
The existing exporter tests passed, including prefix isolation, and source
inspection confirmed the export call in normal runner finalization.

## Original installation

Reused the existing 2,819,250-byte `package/hypersw.exe` in
`scratch/runs/hyperball-original-8928-20261219/`, SHA-256
`585f28719af9630a3fdedf019077055421306954da8f42b50e01acf4b667b555`.
The original outer ZIP/member manifest remains in that run; no source media,
module or expanded installation was duplicated. The exported installation is
retained at `installed/xtreme/hypersw/` in this task's evidence directory, with
per-file size/SHA-256 and copy-log closure in `installed-manifest.json`.

Ordinary Enter at batch 1100 opened the default destination; a click on its
visible OK button at batch 1300 started copying. The installer terminated
normally with guest code 0 and native code 0, no signal or leak, both streams
at EOF. Its export preserved `hyper.exe` (529,920 bytes, SHA-256
`c0c21e77a3ecb22566512f9c6997fa376380641860c49a7f20aae7c071b9c9cd`),
all ten level files, graphics, MIDI, WAVs, README and order form. No separate
license file appears in either the complete exported tree or original copy
log; the original documents are retained without invented terms.

The README attributes development to Abscissa Software, programming to Nick
Sabalausky and publication to Xtreme Games. It describes ten shareware levels,
Start Game/difficulty selection, arrows and Space for keyboard play, mouse
movement/button play, and Escape/Exit Game. No cheat or configuration edit was
used. All input, API inspection and original-binary disassembly served Windows
98 emulator compatibility; no guest patch, bypass or Wine reference was used.

## Installed launch and concrete stopping condition

A separate fresh ordinary launch used the exported `hyper.exe`, original
working directory and complete `--vfs-tree`, without altered assets or saves.
The game created its visible 640x480 **HyperBall** window and repeatedly played
`midi\dand27.mid`, but the client remained black through 26,000 batches.
Ordinary Enter, Space, a client click, Escape and balanced Alt+F4 did not reach
a visible menu, board or exit. `installed-game-black-menu.png`, snapshots and
the input/MCI log retain this result. The installer artwork is not gameplay.

Read-only inspection establishes a local control-flow blocker, not a proved
emulator API root cause:

- The guest is in phase 1 (`0x4785bc == 1`) and its message loop repeatedly
  calls `PeekMessageA`; the final count is 206,709 APIs. It is not a fatal trap.
- The menu update at original VA `0x412cf0` first tests `0x47fd54`; when that
  is zero, it tests `0x47fd58` and returns before input/drawing if both are zero.
  Both values were observed zero. The phase entry resets both fields.
- The original WndProc's WM_PAINT branch (`msg == 0x0f`, `0x4086fc`) calls
  BeginPaint, sets `0x47fd54=1`, and calls EndPaint. The menu's paint path then
  sets its ready field `0x47fd58=1`. Thus the observed zero fields directly
  explain why menu input/drawing is skipped.
- At closure, the emulator reported client paint flag 0, dirty paint count 0,
  internal-paint count 0 and paint audit mismatch 0. No pending client paint
  would advance that path. Why the game reaches this state, including paint
  timing relative to phase initialization, remains unresolved. No synthetic
  WM_PAINT, guest-field write or speculative compatibility change was used.

The diagnostic run closed through **harness Quit**, native code 0, no signal,
no leaks and both EOFs. This is **not** ordinary guest Quit. Both fresh endpoints
19528/19529 are permanently closed; old endpoint 19512 was never contacted.
Two failed read-only eval expressions (wrong local name/container shape) did
not execute guest changes; their corrected observations are retained. No
second gameplay run was attempted.

## Build, resources and publication

After 9520's explicit canonical build release, both launches verified all 163
compiler input hashes against Git `a577eefd26fee33e94fbb6d91965ee8b39fd24e4`
and used its canonical source reader excluding foreign WIP. Loaded module:
2,918,789 bytes, SHA-256
`61f3f983eaff7905b30cabb47620e416c85dea923081cd9d6eac859b76663784`;
facts SHA-256 `e392d043fe37c005c723d53ce7d5769c49880b00ffcd93794a00eb554c0d7ad2`.
9520 supplied the passing full locked build; this task made no code change or
new build claim. Node 24.18.1, headless/frozen CLI, batch size 10,000, maintained
native supervision, max 20,000,000 batches/600 seconds, emulator slot 2 and
the build read lock bounded both scopes. Actual tick/clock state is retained
in snapshots; no mid-run clock change occurred.

Preflight counted 9,666,071 requested write bytes in the previous installer
trace before allocating a 32 MiB whole-operation reserve. Disk remained above
the 1,500,000,000-byte floor; supervision and final resource samples are in the
run. No cleanup, filesystem setting, download, source snapshot, worker or
remote box was used. Box ID/state/expiry/stop receipt are all null. Build and
emulator locks were released to 9520 before documentation publication. Only
this dated note is committed; exact audit/publication/Telegram receipts and
`result.json` (written last) remain in the evidence directory.
