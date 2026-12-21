# Cave Story English: lower First Cave route, audio and exact normal Quit

**Polar Star and armed combat remain unearned.** One fresh English run crossed
both approach spikes and the lower barricade, then reached the pool immediately
below the Hermit Gunsmith entrance. It did not enter Hermit Gunsmith, open the
chest or fire a weapon. Audio and the exact normal Quit contract passed. No
emulator defect was established, so this is findings only, without a code fix
or release/performance promotion.

Evidence: `scratch/runs/P1-cave-story-first-combat-20261220/`. Ordinary guest
input and read-only original-game observations here serve Windows 98 emulator
compatibility; they do not capture real users' input or perform security work.
No guest patch, teleport, fabricated weapon/progress or old endpoint was used.

## Published source and English identity

The initial strict pull selected published main
`3e898b1be8f4bfc516698ade872fa351b151435e`. The existing maintained Git source
reader and Git-backed browser server excluded all 14 foreign tracked WIP files.
The canonical module is SHA-256
`03de806d6d2bba635143e4743d60dc81d9330968be7d373d261996b55b635f61`;
all 163 compiler inputs match the published pin. The browser served 119 audited
paths, including the module and the maintained input helper, with no hash
mismatch. Node was v20.20.2; the actual browser command used installed Chrome,
a fresh profile, the default Worker backend, headful X11 and the unchanged
15,000 ms Chrome startup timeout. Only `DBUS_SESSION_BUS_ADDRESS` was omitted
from the Chrome child environment.

All 439 English media files match their retained hashes before and after the
run. `CaveStory/Doukutsu.exe` is 1,478,656 bytes, SHA-256
`fa18379fe942ecb5fd69360ede81675ad6bb8b743bef2120305c4b439c732218`.
No fetch command or corpus smoke ran. Japanese geometry was reference only;
`terrain.txt` and `english-scripts.json` were decoded from these actual English
assets. Their Cave event 110 leads to stage 90/Pole, and Pole event 200 awards
weapon 2 with the English “Got the =Polar Star=!” text. Those asset facts are
not runtime acquisition evidence.

## Actual ordinary route and retained failures

All three emulator locks were acquired at 16:39:12 UTC, with 4,942,768 KiB
available RAM. Deadlines began after locks; the disk guard required 8 GiB and
sampled at least 12,135,534,592 bytes free. The browser reached its interactive
phase in a fresh launch, without a snapshot or old module state.

Ordinary Z advanced the English opening. Left movement and two jumps reached
the Start Point upper door; Down entered First Cave at x592/y176, HP3. The
first spike jump reached x461.785/y237.107, HP3. An overly long lower-slope
movement hit the next spike at x358.648/y304, health -2. The visible original
“Want to retry? Yes / No” prompt and ordinary Yes restart are retained. This
was one guest death and retry within the same healthy browser scope.

The retry crossed both approach spikes alive. Short movements with the game's
Escape/F1 pause between observations reached x149.775/y432, then the lower
shore at x374.068/y583.033, still HP3. Two held jumps fell short of the lower
barricade. A return/run-up encountered a bat, reducing HP3 to HP2; a later
ordinary run-up and held jump crossed to x536.453/y583.031, HP1. This is
far-side route progress, not a supported checkpoint or a Hermit entry.

For the closely timed run-ups and short jumps, run-local commands used the
published `lib/agent-remote.js` `runCommands` keyboard path, with balanced
keydown/keyup, finite waits and read-only coordinate observations. There was
no guest-memory write or forced call. Its normal exclusive-input guard caused
command 46's Puppeteer input to be ignored: the counter did not advance. That
window is explicitly excluded. The maintained `setInputBlocked(false)` handback
restored ordinary Puppeteer input before continuing; it changed no guest state.

The route continued through x579/y626.5, x684.959/y624 and x787/y586.092.
A short step jump carried the player beyond the left entrance ledge into its
pool. The following jump attempt began before a suitable landing and did not
reach the entrance platform. The personally reviewed image
`browser/browser-55-hermit-room-approach-visible.png` shows the player in water
below the entrance, AIR93, HP1, at x881.592/y619.205. The last ordinary jump
ended at x833.135/y620.566, still stage12/HP1. No stage90 observation, chest
interaction, weapon display or firing occurred. Bat damage is retained as
unarmed enemy contact, not a pass of the requested armed-combat goal.

## Audio, native cadence and normal Quit

The actual master analyser returned 256 samples with peak **0.240314** and RMS
**0.084136**, AudioContext running. This is nonzero generated audio, not just
an advancing context clock; it was sampled while the game was paused, so it
is not specifically weapon/combat sound proof.

The English original's completed-step counter is DWORD 0x49e1ec, incremented
by its gameplay loop; its pacer advances by 20 ms, or native **50 steps/s**.
Selected original disassembly is retained. The run's short input-window samples
are route diagnostics, not a representative busy scene. Menus, pauses, water,
death/retry and transitions are excluded from gameplay cadence conclusions.
**No accepted busy-gameplay completed-steps/native50Hz sample was earned.**
The English maintained recipe and suite entry remain absent locally. No
Japanese relabeling, partial performance acceptance, full-memory recorder
retry, replacement recorder or quiet CPU benchmark was attempted.

The final Escape displayed the original Quit/Resume/Reset menu; another
ordinary Escape produced **guest exit1, stopped=true, Worker=false,
memory=null**, with no windows or audio context. This matches the original
WinMain return1, and the corrected harness required precisely that state.
`browser/browser-natural-exit.json` records it. Native supervision finished at
16:49:11 UTC with **exit0, no signal, no leaks**. All 29 tracked PIDs are absent,
the fresh profile is deleted and all three locks are released. The closed
endpoint was never contacted again. An optional `build-info.js` absent from
Git returned the retained server error; it did not prevent gameplay or Quit.

The maintained Cave Story controller and Git source-reader focused checks
passed. No tracked code changed, so no full build or new regression test is
claimed. Final source, served-file, compiler-input, media and foreign-diff
checks pass against the publication successor; foreign WIP remains byte-for-
byte unchanged. Only this owned note is committed. No worker, deployment or
benchmark box was created; box ID/state/expiry/stop receipt are all null.
