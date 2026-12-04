# Browser shortcut arguments across reload, 2026-12-04

Evidence: `scratch/runs/20261204-shortcut-browser-argument-fixture/`.
This tests emulated Windows installer/shortcut compatibility for original games.
No original media, restored executable, game or WASM guest was run.

Extended the existing single kept-game scenario in
`test/test-web-installed-shortcuts.js`; no matrix or helper-only substitute was
added. The authored ANSI ShellLink has a complete ShellLink CLSID,
SW_SHOWNORMAL, HasArguments, length-prefixed Name / RelativePath / WorkingDir /
Arguments strings in flag order, and an ExtraData terminal block. Its literal
target is `C:\Program Files\Example Game\Game Run.EXE`, its distinct working
directory is `C:\Program Files\Example Game\Game Data`, and its exact arguments
are `-profile "Player One" -level "First Room"`.

The finished-installer filesystem still goes through production
`wineShell.unregisterRunningApp` / shortcut publication, real MediaLibrary
catalog persistence, and an OPFS overlay journal. An actual page reload restores
the kept icon and entry. Three independent assertions require the exact
normalized target `c:\program files\example game\game run.exe`, normalized CWD
`c:\program files\example game\game data\` (including trailing backslash), and
the unchanged quoted argument string. The existing unsaved-session,
never-saved-target pruning, kept identity/mount, and media-removal/reload checks
remain. The two-byte journal token is synthetic and never executed.

The single real-browser attempt passed all ten checks, including all three new
field assertions, in 7.220 seconds including joined cleanup. It used installed
Node v20.20.2 and Google Chrome 151.0.7922.108 headless, slot 1 under flock,
`--disable-dev-shm-usage`, a unique disk-backed `/tmp/wa-lnk-*` profile root, and
the existing loopback port-0 static server. The external runner bounded the
attempt at 55 seconds with finite cleanup; its receipt records exit 0, no
timeout or SKIP, zero residual owned processes, and removal of the temporary
profile root. No retry or stale endpoint contact occurred.

`node test/test-installed-shortcuts.js` passed all 12 maintained cases. The
prior `installed-shortcut-reload-contract-20261204.md` helper control was read
and was not repeated. `flock /tmp/wine-build.lock bash tools/build.sh` passed,
as did syntax and diff checks; logs retain a nonfatal build wall-time warning.
Production files remained read only; the relevant foreign WIP
binary diff was identical before and after the browser attempt. Git base,
owned patch, relevant foreign diff, and source hashes provide recovery without
a source-tree snapshot. Free space remained above 6 GiB.

This proves browser publication and page/OPFS reload of the synthetic installed
shortcut, not original-game installation, executable boot, or Windows command
line parsing. No Boat box was created; box ID, state, expiry, creation/deletion
times and stop receipt are null.
