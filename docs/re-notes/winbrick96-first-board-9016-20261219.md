# WinBrick96 original 32-bit shareware — bounded 9016 (2026-12-19)

Source acquisition blocked before any package bytes were received. No installer,
game, compatibility fixture or browser was run; first board, player-owned
paddle/ball action, brick/score consequence and normal Quit remain unverified.
No compatibility gap was demonstrated and no emulator change was made.

## Source and licence gate

The owner supplied one permitted package lead:
`https://cdrom.classicistranieri.com/1000%20Games/32BIT/WBRI9632.ZIP`.
The supplied directory description says 828637 bytes, dated 09-Feb-1998.
The supplied period page `https://www.nyx.net/~enwuke/download.htm` reportedly
identifies WinBrick96 2.05 / 803 KB and links the author's former
`members.aol.com/stkuhne/wbri9632.zip`. These are owner-provided leads, not
independently verified publisher provenance or licence evidence in this task.
The AOL destination was not contacted; no other package candidate was sought.

At 03:40:02 UTC a Node fetch of the exact permitted ZIP failed with
`TypeError: fetch failed`, before receiving response metadata or a body.
A subsequent curl request of that same URL used normal certificate verification,
no retries, no redirects, a 45-second bound and a 4194304-byte body limit.
It failed with exit 60: `SSL certificate problem: certificate has expired`;
`ssl_verify_result=10`, HTTP status 0, downloaded bytes 0, redirects 0.
This establishes a TLS-validation acquisition blocker, not a server HTTP denial.
There was no certificate-verification bypass, range request, alternate source,
whole-CD retrieval or further request after that failure.

Consequently ZIP size/hash, complete member CRCs, path closure, publisher-byte
identity, original-shareware status, README setup instructions and author licence
are all **UNKNOWN**. No full, registered, paid or unlocked release was acquired.
No executable or game data was inspected, extracted, modified or launched.

**Required next input:** the owner should supply laptop media containing the
exact original WinBrick96 32-bit SHAREWARE `WBRI9632.ZIP`, intact with its original
README and author licence. Verify its complete ZIP hash, CRCs and safe member
paths before following documented setup or normal unmodified installer UI.
Do not infer authenticity or permission from the filename. A new task is needed
for any subsequent runtime investigation; this bounded task stops at the source
gate.

## Repository and scope

Initial strict pull fetched `origin/main` but refused to merge because foreign
edits in `src/07d-uop-engine.wat` and `src/07e-uop-compiler.wat` would be overwritten.
Canonical fetched source was `39c90eb257055a6e48569868c179b0a865473099`;
local HEAD at investigation start was
`642978360caca28811477729bf6a2b31f612f4ae`. These are distinct. The task is
**unsynchronized / LOCALONLY**, with foreign work preserved. Canonical registry,
TODOS and note-path checks found no WinBrick96 / WBRI9632 entry; the registry's
unrelated `winbricks/sound.zip` comment does not identify this game.

Ownership was limited to this note,
`scratch/runs/winbrick96-first-board-9016-20261219/` and
`scratch/perf-suite/winbrick96-first-board-9016/`. No production files,
registration, TODOs or other owners' work were changed. DOS8992's `09e`,
Jardinains9008 and all recovery maps, patches, RAW donors and frozen actions
were preserved. No subworkers were launched.

Both authorized original runtime scopes were unused (0 diagnostic, 0 repair).
No guest disassembly, code/data inspection, memory dump, patch, Wine oracle,
settings/registry/save/clock change or trial restriction bypass occurred.
Input/API work, if later authorized, is Windows 98 emulator compatibility for
the guest game, never real-user capture or security research.

## Evidence and performance preparation

Evidence run: `scratch/runs/winbrick96-first-board-9016-20261219/`.
`source-fetch.json`, `source-curl.json`, `source-curl.stderr` and the empty
`source-curl-headers.txt` preserve the acquisition results; `source-check.cjs`
preserves the bounded Node request. `git-state.json`, the owned new-file patch,
publication receipt and final `result.json` record Git identity and closure.
The result is written last. There are no screenshots or gameplay claims.

Documentation/evidence checks apply only to this source-blocked route.
No code changed, so no focused API tests, Node 24 full build or coherent tested
module/map claim is applicable. No module was loaded. The source failure says
nothing about current emulator functionality.

Performance preparation is **UNREADY**: no eligible gameplay window, snapshot,
WARP, fixed-work recipe, CPU/FPS result or optimization exists. The preparation
directory records that status without changing any performance setting.
No emulator locks were acquired; no native, Chrome or guest process was started.
No benchmark box was created: box ID, state, expiry and stop receipt are all null.

Only this note is eligible for the explicit-path documentation commit. Its strict
pull/push outcome is recorded in the run's publication receipt; do not treat a
local documentation commit as a published compatibility repair.
