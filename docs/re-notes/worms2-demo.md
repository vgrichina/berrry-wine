# Worms 2 October demo

The [2026-12-05 bounded opponent-combat attempt](worms2-opponent-aimed-combat-20261205.md)
normally restored a fresh current-module snapshot and teleported Fudge near
Nadger. Fudge's 100→94 was fall damage; no opponent hit or game WARP was
established before the second scope's incoming SIGTERM (sender unknown).
The two permitted scopes are closed; CPU remains null.

Local app id `worms2_demo`. The original setup media is prepared beneath
`test/binaries/candidates/worms-2-demo/installer-10oct/`; any installed browser
payload remains local and gitignored.

## Provenance and terms

- Source page: <http://www.classicdosgames.com/game/Worms_2.html>
- Direct original ZIP:
  <http://www.classicdosgames.com/files/games/team17/Worms2Demo10Oct.zip>
- ZIP size: 7,299,379 bytes.
- ZIP SHA-1: `30d3c4858cc99c412a21085e1740bd7ca9123a8a`.
- ZIP SHA-256:
  `c65d36cef69437f066a3d50d8ff26d43d228a0595d7bcc106d541375e1d3cfd8`.
- Original `SETUP.EXE` SHA-256:
  `795c2f00a669bdbcea105402c5341a1efecdb7d4e64d0a4d8d9ab3d509649e12`.

The installed README identifies the package as demo release 1.1 dated October
9, 1997. It explicitly permits redistribution when the original files remain
intact and unchanged. Wine-Assembly records links and hashes for that original
distribution; the downloaded installer and installed payload remain local
candidate fixtures rather than committed project assets.

The README also says this smaller demo has no music. Its audio evidence is the
installed DirectSound effects and speech, not a missing soundtrack.

## Installer route

`SETUP.EXE` is the original Win16 InstallShield bootstrap. It reads the
unchanged source media, writes `_INS####._MP` and `zdatai50.dll` beneath
`C:\WINDOWS\TEMP`, records its native options in `_INS####.INI`, and launches
that 32-bit engine. The emitted engine hashes to
`a4caeb938fcb6bef335af1855f582e699d7fb9b4368de01c01a06e8fafc784cf`.

`test/test-worms2-candidate.js` runs that bootstrap in Wine-Assembly and uses
`--capture-launch` before the bootstrap deletes its temporary child. The test
relocates only those emulator-produced engine/INI files beside the captured
source media so the next CLI process can mount the same `C:\` layout. It does
not open or extract an InstallShield cabinet on the host. A stdio controller
lets the guest run only while advancing between Welcome, destination, program
folder, copy, and Setup Complete; it parks at every page and clicks Finish.
The stock engine's final generic labels still show literal `%p`/`%e` template
tokens even though the package's `SETUP.INS` contains the expanded Worms-specific
completion strings. This is a remaining cosmetic InstallShield fidelity issue;
it does not affect the completed copy, Finish exit, or installed payload.

The resulting `C:\Team 17\Worms 2 Demo` tree has 158 files, including 140 WAV
files. Stable installed hashes are:

| File | SHA-256 |
|---|---|
| `worms2.dat` | `cfb393c9ae72764dd4ff85b3e679671d28017d59d5c4b852d64bee7597447caa` |
| `data/land.dat` | `d9efd28af0605566cd67f3f74b857870eb2e4fc18333fe519f6503f90d9eaeb2` |
| `data/gfx/gfx.dir` | `ac79437346dfbb00e3e22998e0dbeb356c233798bbc6cc73d27ab3ddb63bff7a` |
| `data/level/medieval/level.dir` | `02f0f1b03d3ad1d1bf279ff9decbcbdd204031452cd75351ca44b6609c396b22` |

InstallShield generates `uninst.isu` per installation, so its hash is not a
payload identity check.

## Gameplay route

Despite its extension, `worms2.dat` is the native PE32 game.
`worms2demo.exe` is a promotional wrapper which eventually calls
`CreateProcessA("worms2.dat", ...)`; the one-process browser runtime therefore
launches the installed game PE directly.

With `--tick-ms-per-batch=5`, the installed game reaches its live two-player
medieval match before the 60-second turn timer races ahead. The candidate gate
parks at gameplay, holds Left to walk Fudge off the starting shore, and captures
the resulting drowning animation. It requires more than 100,000 changed pixels,
a colorful 640x480 8-bit DirectDraw primary surface, and nonempty DirectSound
voice bytes.

Screenshots are written to `build/worms2-candidate/`:
`installer-finished.png`, `gameplay-a.png`, and `gameplay-b.png`.

## 2026-12-05 bounded fixture recovery metadata

`node tools/fetch-fixture.js worms2_demo --plan` now reports the original
distribution ZIP, extracted setup bootstrap and installed game separately.
Ordinary fetch mode returns the same manual recovery record without transport,
extraction or installer execution. The recorded HTTP addresses above remain
historical source identities; this task did not check present availability.

The ZIP belongs at
`test/binaries/candidates/worms-2-demo/Worms2Demo10Oct.zip`; verify its recorded
7,299,379 bytes, SHA-1 and SHA-256 **before** any manual extraction. Its contents
are setup media for `installer-10oct/`, not the registered `installed-10oct/`
game. Reject unsafe archive paths and links before extracting. The setup hash
above identifies only `installer-10oct/SETUP.EXE`; its size and complete source
media pinset remain unknown. The native installation route above is required;
this metadata does not authorize or implement host cabinet extraction.

The current registry requires `installed-10oct/worms2.dat` and 148 companions,
including all 140 WAV files. The historical installation's 158 files are a
different inventory. The planner seals the exact registered EXE/companion URL
and VFS mappings, lists all 149 destinations, verifies the four recorded
installed anchors, and labels the remaining 145 identities unverified. Neither
all files being present nor a matching package/bootstrap makes this incomplete
installed pinset `local-complete` or proves current gameplay. Partial laptop
syncs remain untouched. Prefer retained unchanged installed-file sync; no
promotional launcher substitution, replacement DLL or guest patch is accepted.

Validation: 67 authored fixture recovery checks passed, including original
source/path/mapping drift, separate invalid package/setup/installed states,
partial-sync identity preservation and symlink refusal. Existing pinned ZIP
verification-before-extraction, unsafe path rejection and concurrent sync tests
also pass. Locked full build passed. Evidence:
`scratch/runs/fixture-fetch-next-20261205T1538/`. No original media was acquired,
no installer or emulator ran, and no box or emulator slot was used. This is
recovery preparation for perf-suite task
`T-797f7d86-2926-4c12-9343-2d1e89762b43`; no new gameplay capsule, snapshot,
WARP entry or CPU measurement follows. Final CPU measurements still require
quiet benchmark boxes. Existing qualified capsules, OPEN exact inputs,
UNKNOWN histories and rejected actions remain unchanged.

## 2026-12-05 checkpoint and ordinary aimed missile

The [checkpoint opponent-shot attempt](worms2-checkpoint-opponent-shot-20261205.md)
proved normal S901 restoration against the actual PNG, full 512 MiB, all saved
globals and all 19 host parts. A homing target beside Nadger, ordinary missile
flight and an explosion above the opposing castle were personally viewed.
Opposing health loss and a settled crater remain unproved. The first scope
closed on incoming SIGTERM (sender UNKNOWN); the second saved quiet S1124 but
an authored second-load attempt hit the normal already-restored guard. Both
scopes are closed; neither game recording qualifies. No third scope, emulator
fix, canonical measurement or CPU claim follows; historical self/fall damage
and the permanently excluded old aimed recording remain unchanged.

## 2026-12-05 exact aimed restore and settled missed shot

The [fresh S1124 settled-shot scope](worms2-aimed-checkpoint-settled-shot-20261205.md)
proved the actual restored PNG, full 512 MiB, all 4410 saved globals and 19 host
parts before input, using exactly one normal load in a fresh process. Ordinary
Space input produced another missile and explosion above the castle. This time
the following Player 2 turn was personally viewed: Woodbine and Nadger both
remained 100, and no crater was confirmed. Normal quiet saves at 1825 and 2226
preceded ordinary quit, native 0 and both EOFs. The aimed S1124 roundtrip is
reusable under the same gates. No damaging opponent consequence was proved;
the optional recording scope was not opened, CPU remains null, and no emulator
fix follows. Earlier UNKNOWN signal history and excluded recordings stand.

## 2026-12-05 bounded representative combat recording

The [representative capture attempt](worms2-representative-combat-replay-20261205.md)
accepted ordinary missed-shot combat without forcing damage. Both fresh S1124
restores proved actual PNG, full memory, saved globals and host state, with
explicit ordinary budget-input overlays. The second scope personally showed
an explosion, settled tree cutout and the following Player 2 turn. No opponent
damage claim follows. The first scope closed on externally received SIGTERM
(sender UNKNOWN); the second hit the actual 1.56 GB disk guard at batch 2489.
Both retained WARP files lack END and are excluded by the maintained grammar
reader. There is no game strict endpoint verification, canonical recipe, CPU
measurement or proved emulator defect. Both scopes are closed without leaks;
original media, historical exclusions and S1124/S1825/S2226 remain unchanged.
