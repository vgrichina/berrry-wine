# Worms 2: bounded opponent-combat attempt, 2026-12-05

T-a3c04bfb / T-797f7d86. Evidence:
`scratch/runs/worms2-opponent-aimed-combat-20261205T211352/`.
**No opposing-worm hit, weapon terrain consequence, game WARP, or canonical
measurement was established. CPU is null.** Both authorized game scopes are
closed; no third scope was opened.

The original nonpublic `worms2_demo` ran for Windows 98 emulator game
compatibility. All 158 installed file sizes and SHA-256 hashes matched the
retained original inventory before execution and were checked again afterward.
No media, historical capsule, guest state, or rejected API implementation was
changed. Nadger's historical 100→63 self-damage remains historical self-damage;
the excluded `aimed-20261202` recording was not loaded or adapted.

## Current module and finite control fixture

Node v24.22.1 and native zstd were checked before the game. A fresh named
compilation under `/tmp/wine-build.lock` produced module
`35dd42d74b6156e51a9f858313792feb8045dfa40be65c9e2768f849e95c3f04`
and snapshot twin
`f677731e00f940b7a38929ae63ccd9867d3c0e524d9a0e1d4bd00e42ca94d1e3`.
The 153 compiled input hashes matched the source after compilation; the module
layout stamp matched the current host mirror. `identity.json`, compiler facts,
Git identity and compressed tracked/untracked patches retain provenance. This
was a named compilation, not a claim that the full build suite ran.

The first actual CLI fixture used an authored finite PE with a window,
PeekMessage/DispatchMessage and Sleep. Nonce-prefixed control IDs and a
persistent scope nonce matched ACKs; the controller rejected six total guest
steps before transport and admitted at most five per request. A key down/up
pair was consumed, and key/button edges balanced. A tiny WARP ended at batch
14; both 512 MiB / 4411-global endpoints exist. END and closed WARP/global
writer FDs were inspected before ordinary quit at batch 15. Native exit 0,
both EOFs and no tracked leaks passed. This was fresh boot plus a snapshot
save, not a restore or strict V8/SM replay claim. The scratch fixture proof
initially inherited an incorrect restore label; it was corrected explicitly.

## Original scopes and inspected observations

Both used 512 MiB, 800×600, 100000 blocks/batch, batch clock 5 ms, entropy 42,
repaint every batch, cooperative threads and frozen maintained CLI control.
Each had 180-second slot admission, a 600-second native runtime deadline,
608-second cleanup deadline and 775-second outer timer. The CLI itself used
590 seconds. One global weighted flock slot was held per scope. The native
disk guard used 1,560,000,000 bytes; observed minimum across the two original
scopes was 2,256,375,808 bytes, with no disk trigger.

1. **Fresh boot:** personally inspected Fudge 100 at the shore, the weapon
   menu and blue-team worms at the castle. A held ordinary right-button
   gesture opened the menu; an instantaneous right-click was consumed but
   did not visibly open it. Saved a quiet aligned snapshot at actual batch
   901. The authored file controller later read a request while its JSON was
   still being written and failed at batch 1401 with `Unexpected end of JSON
   input`. It terminated its guest; guest exit 0/both EOFs, controller/native
   exit 1, no tracked leaks. This is a task controller error, not a demonstrated
   emulator defect. The failed request was not resent. Request publication
   was changed to temporary-file write plus atomic rename for the fresh scope.
2. **Second and final scope:** the unmodified normal snapshot loader accepted
   the new batch-901 snapshot, module/configuration and 19 host parts. No old
   snapshot or identity bypass was used. This establishes normal admission;
   no independent full-state uninterrupted/restore comparison was performed.
   F8 four times selected the game's Teleport. Relative camera/cursor behavior
   required inspection: the first target/fire attempt left Fudge at the shore.
   After Home and four ordinary right/up pans, held left down/up at the host
   centre preserved the displayed guest cursor near the castle; Space then
   teleported Fudge. `10-teleport-result.png` shows him in the air near Nadger
   and Woodbine. `11-nearby-opponent.png` shows Fudge **94**, with the displayed
   **6** fall-damage annotation. This is not opposing damage. Finally,
   `12-player2-turn.png` at batch 2682 shows Player 2's Nadger 100 getting ready,
   with Fudge 94 beyond the ridge and Woodbine 100. No weapon crater was seen.

The second supervisor received SIGTERM at **21:24:39.533 UTC**, about 323 seconds
before its runtime deadline. Receiver PID 2010403 is recorded; sender siginfo
is unavailable and the sender remains **UNKNOWN**. Its native receipt records
incoming-signal termination, exit 0, both guest EOFs, no tracked leaks and no
disk trigger. All actual CLI requests through batch 2682 were ACKed. The
proposed homing-missile inputs were refused locally by the closed-scope guard
before transport; no stale request or unknown command was resent. An early
SIGTERM is not attributed to the guest or claimed as a reproducible emulator
compatibility defect.

## Recording and limits

The game scopes were configured for exploration/snapshot control, without a
game `--replay-record` window. No complete 8–12 guest-second game WARP exists,
and no game FULL V8/SM/all-memory/all-globals/both-endpoint verification or
canonical loader admission is claimed. The two-scope limit prevents a further
capture run in this assignment. The new isolated suite contains preparation
only; the maintained loader accepts it as preparation and rejects measurement.

The concrete blockers are the retained first-scope controller race and the
second-scope incoming signal before an opponent shot, together with the absent
game recording configuration. No emulator repair was justified. The attempted
route and exact ACK/input journals support resuming a separately authorized
investigation; they do not prove an opponent hit. No code change, full-build
claim, worker, benchmark box, CPU measurement, Wine reference or deployment
occurred. Box ID/state/expiry/create/delete/stop receipt are all null. Closure,
media postflight, publication and file hashes precede root `result.json`.
