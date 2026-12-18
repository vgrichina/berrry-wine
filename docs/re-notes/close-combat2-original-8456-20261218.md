# Original Close Combat II Windows trial, 8456

December 18, 2026. **Original trial authenticated; installation and a live
single-player battle reached. Owned movement, attack and normal Quit remain
UNKNOWN after an incoming SIGTERM. No emulator blocker or repair established.**
Evidence: `scratch/runs/close-combat2-original-8456-20261218/`.
Guest input and static binary inspection here are Windows 98 emulator
compatibility engineering. No Wine, fabricated installation state, guest patch,
license substitute, extracted-game launch or subworker was used.

## Original media identity

Recovered from the [preserved Microsoft FTP directory](https://ftpmirror.your.org/pub/misc/ftp.microsoft.com/deskapps/games/public/closecombat/),
using its [MSABTF.EXE](https://ftpmirror.your.org/pub/misc/ftp.microsoft.com/deskapps/games/public/closecombat/MSABTF.EXE).
The directory separately lists the Mac `.hqx` trial, DirectX-inclusive Windows
package and retail updates; those were not used. The supplied SUNET lead
returned HTTP 404. No executable repair site supplied any payload or identity
acceptance evidence.

- Download: **16,465,856 bytes**; SHA-256
  `51a5400bbe9545ecd8718ea3fb0ab6cd2036ad6ffde73b811894fa2a6f7639d6`;
  whole-file CRC32 **523ade8a**.
- Self-extractor: PE32/i386, timestamp October 3, 1997 20:10:05 UTC,
  linker 5.2, image version 0.0. No SFX file-version resource was established.
- Embedded MSZip cabinet: 253 files, 42,334,958 expanded bytes;
  `7z t` reports `Everything is Ok`. This is archive integrity, not a
  publisher signature or an independently published historical checksum.
- Embedded `CC2Trial.exe`: 1,405,952 bytes; SHA-256
  `7a5422f5dd9379ae46cfd6135e7df5825da317e647af01f82a6f08e01f406138`;
  file version **97.00.10.0301**; Atomic Games, Inc. and Microsoft Corporation;
  product names A Bridge Too Far for Windows 95 and Windows NT 4.0.
- `READMEtrial.doc`: 41,472 bytes; SHA-256
  `f85efa2f75733ac23611b5a00b764193859ff825d066f9dea5a0091ab7f090ac`;
  identifies the Windows 95/NT trial, October 1997. Its instructions describe
  Battles, Begin, deployment, right-click unit orders and target placement.

The cabinet listing, headers, directory HTML, readme strings, PE version
strings and hashes are retained. The few extracted files in `identity/` were
used only for static authentication. Runtime mounted **only MSABTF.EXE**;
the guest self-extractor produced and launched the original setup itself.
This is the Microsoft/Atomic Windows trial, not Combat Command 2, a Mac
version, update, mod or retail release.

## Build and route

Strict pull passed before work. The locked full canonical build passed with
Git source view pinned to `62f4648fcd5e4a1ee1310ea3f80d3b1bf3f428db`.
All 32,409 recorded source reads (6,979 unique paths) matched that Git tree,
including tracked callback-review enumeration. Foreign host/FPU/uop/allocator,
Moto Win16 and S3 loader/generator WIP was excluded and left untouched.

Module SHA-256:
`c532f3efc70bd29489c92ed07cae14ca7b520cd99f5f8532ceb9ab89136aa2f5`.
Matching map SHA-256:
`2fb85bf97f356ecf817b7c3e691f8c33ac647ae43dcdcf5092944e19a9715ddd`.
Independent HTTP fetches verified the module/map before original launch.
The terminal source receipt has 116 canonical inputs; 190 served responses
were audited. No uncommitted production source was adopted.

One finite original browser scope ran 21:02:46–21:06:13 UTC using
`/opt/google/chrome/chrome`, ordinary Threads/default clocks/quality/Auto,
and weighted slots 1+2 for the installer process tree. RAM exceeded 2.5 GiB
at admission; the 1.55 GB disk guard sampled a minimum of 1,965,252,608 bytes.
The viewport was enlarged to 1400×1000 to see the full battle UI.

The original route completed:

1. MSABTF self-extraction → original setup → Install → I Agree.
2. Default `C:\Program Files\Microsoft Games\A Bridge Too Far Trial`;
   Yes to the real desktop icon; successful installation message → OK.
3. Generated `a bridge too far trial` shortcut targeting the installed
   `cc2trial.exe`; no direct extracted-game bypass.
4. Escape through the intro; Continue Quick Help; Battles / Schijndel Road,
   One Player / Allies / Veteran; Begin; dismiss deployment help; Begin battle.
5. Select the owned Bren team. The soldier panel identifies Campbell,
   McClellan, Hackett and Gill. Right-clicking its roster entry centers the
   map; right-clicking the actual team opens Move, Move Fast, Sneak, Fire,
   Smoke, Defend and Hide. Combat reports include destroyed guns/tank and
   pinned troops, establishing active simulation beyond a static menu.

Selected named input captures and their before/after state files establish
these boundaries. Autonomous combat reports do **not** prove a player-issued
attack. The Move selection/destination instructions were written after the
scope had failed and were not consumed. There is no owned movement or attack
pass, no battle victory claim, and no normal Quit pass.

## Interruption and remaining work

The native supervisor received SIGTERM at 21:06:13.440 UTC. Node supplies no
sender siginfo, so the sender is UNKNOWN. Neither its deadline nor disk guard
triggered; there was no recorded emulator trap. The browser then reported
`TargetCloseError`. Native exit was 1, no tracked descendants leaked, every
tracked PID and supervisor PID was absent in the final audit, and the task
profile was removed. Guest retirement/memory-release and Chrome pipe-EOF
receipts are missing, not reconstructed as successful Quit.

No stale endpoint was contacted after failure. The repair-only second scope
was left unused: there is no emulator defect baselineFAIL/fixedPASS or tested
repair to justify it. A future authorized original run should repeat the
installer/shortcut route, issue and verify Bren movement and Fire orders,
then complete the normal battle exit and Quit. Preserve the current positive
installation/battle evidence without upgrading the missing controls.

Recovery uses the retained original `MSABTF.EXE` or the URL above with exact
length/hash verification, pinned Git plus the run's source-view helper and
retained module/map. No installed media copy or source-tree snapshot is
required. No external Boat box was created; box ID/state/expiry/stop receipt
are all null. Telegram source report 6034 and interruption report 6037 were
delivered.

The [per-game performance preparation](../perf/recipes/close_combat2_trial/original-8456/README.md)
is **UNREADY**: zero runnable measurements, no gameplay WASNAP/WARP and no CPU
or FPS claim. This title has no registry/candidate entry yet; it was not
attached to another game's candidate record.
