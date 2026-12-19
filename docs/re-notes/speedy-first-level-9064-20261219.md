# Speedy Eggbert Demo first-level attempt 9064 — 2026-12-19

**New blocker: the genuine installed shortcut reaches the supplied eGames
launcher, but its advertising-helper chain exits without displaying the game.**
One fresh default installation and one actual shortcut launch were observed.
First level, owned movement, jump, collectible/world consequence and normal
game Quit remain **UNTESTED**. No emulator API gap or repair was established.

Evidence: `scratch/runs/speedy-first-level-9064-20261219/`.
This is Windows 98 emulator guest compatibility/input/rendering work through
ordinary original UI and public emulator host observations. No guest
disassembly, code/data analysis, targeted memory inspection, dump, patch,
Wine oracle, launcher substitution or bypass was used.

## Original and evaluation terms

Used the retained 8760 `spdegb.zip`, with no download or source hunt:

| Object | Bytes | SHA-256 |
| --- | ---: | --- |
| `spdegb.zip` | 8,593,240 | `d51451fff5d3909366df7fd027ce20b601edc848a4a64dd4c28aa6bcbb74c03d` |
| original `spdegb.exe` member | 8,898,019 | `a182963bcffe487d228340e5870499f4a48fe542b5106288b7d3ae23d1076118` |

Fresh Node 24 verification checked exact ZIP local/central boundaries, two
safe unique entries, lengths, CRCs and hashes. The already retained, unchanged
9048 extraction of the original named installer member was mounted as the
installer; no installed state was borrowed. Before/after source hashes match.
Developer-download byte authentication remains **UNKNOWN**.

The fresh UI again identifies **Speedy Eggbert Demo** and displays the same
evaluation-on-one-CPU licence, including advertising technology and occasional
Internet-use notice. Acceptance relied on the prior personally reviewed ten
pages recorded in 9048, with the fresh opening licence page also inspected.
This task does not claim another ten-page review. No trial reset, clock,
settings, audio, quality or renderer seeds were supplied. No payment, unlock,
full ISO, remake, alternate release or archived-download retry was used.

## Fresh installation and actual shortcut route

Normal Welcome → I Agree → DirectX information → unchanged destination →
Start Installation → successful completion → Finish created the real desktop
shortcut `speedy eggbert demo`. The original RunNow prompt was declined so the
newly created shortcut could be used. Installer and RunNow exited with code 0.

At **04:40:56.348 UTC**, two trusted locator clicks activated that sole shortcut.
Its actual `data-app` was
`lnk:c:\program files\egames\speedy eggbert demo\egames.exe`;
the public shortcut log independently names the same target. The path was
reconfirmed from this installation, not guessed or invoked directly.

The public host log then records:

- The shortcut's `eGames.exe` host starting, including its normal imported
  modules and `CreateThread` observation.
- At 04:40:56.592, its `CreateProcess` of the installed
  `C:\Program Files\TimeSink\AdGateway\TSAdBot.exe`, with `/AdInstant` and
  the Speedy Eggbert directory/`egames.exe` in the original arguments.
- At 04:40:56.593, `ExitProcess` code **0** from the launcher.
- Advertising-helper activity, including another normal `TsAdBot.exe` child;
  the last helper ends at 04:40:56.951 with `ExitProcess` code **5470791**.

No game window, first level, game control or ordinary game Quit appeared.
Personally inspected post-launch capture
`09-post-shortcut-ready-no-game.png` shows the Ready desktop and shortcut.
The corresponding public sample has no guest windows or fatal report.
No guest instructions or opaque package contents were inspected to explain
the numeric exit code. This is a precise observed launcher-chain blocker,
with an **unproven cause**, not a demonstrated missing API, licence rejection,
network diagnosis or repaired interruption. The publisher launcher was retained.

One-second host samples missed the short-lived launcher/helper records.
Their executions and exits are evidenced by the ordinary console log; there
is no claim that those samples independently prove every helper's memory
retirement. The three retained installer/RunNow host records were stopped,
retired and memory-absent before host cleanup. That is not normal game Quit.

## Opaque installed-file recovery

Before Finish and before shortcut launch, public VFS file copying recovered
**164 game-directory files, 24,865,489 bytes**, under `installed-pristine/`.
`installed-manifest.json` records every copied path, length and SHA-256;
`installed-verification.json` verifies every retained opaque file. These are
original installed files/defaults, not an extractor launch or a seeded run.
No copied file was modified or interpreted, and they were never used to launch.

**Package-wide recovery is incomplete.** TimeSink and Windows-directory
companions and the generated shortcut file were not copied. A later attempted
extension refused the closed scope before connecting; its refusal is retained.
Do not treat the 164-file game-directory inventory as the complete installation.
No installed README was opened; author/version details beyond the displayed
edition remain unverified.

Recovery recipe: retain the original ZIP above; recover only its named
`spdegb.exe` member with `unzip -p`, verify both recorded identities, then run
the original normal default installation. Use its genuine RunNow or created
shortcut, including the supplied eGames launcher. `recovery.md` in this run
records evidence/source recovery and the opaque-copy boundaries. Mirror
identification is not publisher-byte authentication. This recipe authorizes
no new download, altered defaults or direct installed-executable bypass.

## Later host interruption and cleanup

At **04:41:56.646868591 UTC**, after the launcher chain had returned to Ready,
the native supervisor received SIGTERM. Existing
`tools/launcher-signal-audit.cjs` was attached using native-supervise's existing
`onChild` hook; it reported READY and captured Linux SA_SIGINFO:
sender PID **1126422**, UID **1000**, receiver PID **1129552**, signal 15,
signal code 0. The sender equals the supervisor's recorded parent PID.
Subsequent ordinary process metadata identifies that still-live parent as
`codex`, with start token `148106854`. The sender's intent remains **UNKNOWN**.
No new audit framework, ptrace or peer signalling was used.

This later signal must remain separate from the preceding launcher outcome
and from 9048's unknown-sender interruption. No guest/API fault follows from
it. Neither the finite deadline nor disk monitor triggered. Native exit was
143, leaked=false; Chrome ended with SIGKILL, drained=true, normal=false,
close request not requested. No normal browser-close ACK is claimed.

All 30 tracked native identities plus the supervisor receiver were absent on
terminal audit, the temporary profile was gone, and all three emulator locks
were observed free. No stale endpoint was contacted. No second original scope
was started because no actual owned repair was demonstrated and tested.

Admission was 04:38:49.690 UTC, with 1,827,172,352 bytes free and
5,211,168 KiB available RAM. Guards were selected before launch: 1.8 GB
admission, 1.65 GB runtime floor, 2.5 GiB available RAM and a 600-second browser
deadline, reserving all three weighted emulator slots for child processes.
Sampled minimum disk was **1,672,433,664 bytes**, above that guard and the
owner's 1.5 GB floor. No guard was relaxed during the scope or foreign file
cleaned. No benchmark box was created: ID, state, expiry and stop receipt null.

## Build, performance and publication

Initial strict SSH pull passed. Actual runtime source was canonical main
`c2579b2f80eefc7e0eb8a85a99424bb4efef0af9`, through the existing Git-pinned
source adapter with zero production overlays. Foreign WIP and untracked
reviews were preserved and excluded. Node **24.18.1** full build passed under
`/tmp/wine-build.lock`, retaining the coherent module/map/facts inside the lock;
all **163** compiler inputs and **116** distinct served pins verify.

Module SHA-256:
`c76d9c9b05b41f13baa221800ddae04e9b6d66fe0803655d8ec469ba4212ed03`.
The current-main follow-up full locked build at
`56457f84d54103d460092dc094df27a5312191ef` also passed; module, map and facts
were byte-identical to the actual runtime's retained artifacts. No source fix,
baseline-FAIL/fixed-PASS pair, compatibility improvement or support registration
is claimed. Only this note is committed, with explicit own-path publication.

Performance remains **UNREADY**: maintained perf-suite validation reports one
preparation and zero measurement recipes. There is no eligible fixed gameplay
window, snapshot, WARP, CPU/FPS measurement or benchmark box. Source read logs
are losslessly gzipped with recovery hashes; Git remains the source archive.
All foreign WIP, DemonStar9056 capture/recipe, frozen actions/media, recovery
maps, patches, RAW donors and root0358/0400/idle0408 archives were preserved.
The worker publishes, sends the Telegram outcome, releases its exact files,
seals `result.json` last and stops.
