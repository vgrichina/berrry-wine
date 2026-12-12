# Homeworld default browser: first owned-ship selection incomplete

Run `scratch/runs/homeworld-browser-first-owned-ship-selection-20261212T4424/`
started one fresh registered `homeworld_demo` browser execution. It reached
the main menu, Single Player, default Kushan fleet setup, the training alert,
and the mission-loading screen. **The actual player fleet and an owned-ship
selection were not reached or proved.** Incoming SIGTERM closed the primary
execution during loading; there was no original retry or emulator change.

## Original inputs and defaults

All 17 registered local executable/manifest/asset hashes match the recorded
3576 originals. The executable SHA-256 is
`84b4f03bdb06a6639f26ae527084754b1aec2aa0b6d93b283863d87c6bb55796`;
the 15-entry manifest SHA-256 is
`a2bcc08a4b3610fb93461b2a06bb6147a8b78f5b29123750a82c0d410f785518`.
No missing originals required fetching. No installer ran and no new terms
were accepted: payload identity does not establish native installer acceptance.
The recorded media remained unchanged afterwards.

Node 24.18.1 ran a fresh locked `tools/build.sh`, which passed, plus the
Worker-startup, launch-progress (29 cases), and LoadPE caller checks. The
actual served module SHA-256 was
`4304c4c1064d35eadd3518dd3c4de5f733d1059c51c375a5eb7b9c7e1ecb3495`
(2,798,414 bytes). All 158 compiler inputs and 2,185 tracked runtime/source
pins match published main `3f3c1a2a2ed8b0ac01a1f1a6adf72c70892e8e36`.
The build initially included the other worker's then-unpublished SYSTEMTIME
change; admission waited for its exact publication. No foreign source was edited.
The run retains its own actual served module, compiler facts and initial diff.

Fresh-profile browser defaults remained unchanged: WebGL selected, app-default
software quality, isolated Worker threads, 512 MiB guest memory, Auto slice,
registered audio/clock/CPU settings and the default Skip intro setting. The
browser log reports `Starting run slice=100000`. No save, snapshot, previous
capture, compiled module, registry override or guest patch was reused. Generated
guest writes remained in the fresh VFS; the temporary browser profile was removed.
Only local Single Player was used. Input concerns the emulated Win98 guest;
there was no host-user input capture, guest disassembly or memory dump.

Authored controls passed before the original: actual Worker startup stages,
import failure and unchanged 20-second readiness timeout; trusted balanced
mouse input (506.435 ms), visible RELEASED capture and stale-endpoint refusal;
and the proven adapter's pending/loading/generic-404 versus real PE, Worker,
page, cancellation and deadline cases. There was no new controller policy.

## Visible route and limit

`03-startup-later.png` shows the rendered main menu. One click at browser
(309,449) selected Single Player; `05-single-player-response.png` shows default
Kushan and New Game. One click at (528,661) opened the training alert
(`06-default-kushan-start.png`). One click at (312,491) selected its START;
`08-mission-loading.png` shows mission loading. All three clicks have finally
release receipts and matching guest `WM_LBUTTONDOWN`/`WM_LBUTTONUP` logs.
The initial black screen progressed normally to the menu and is not qualified
as a GL defect. No difficulty setting was changed.

The last live sample records buttons zero, no physical keys held and queue zero.
There were no intro-dismissal inputs, fleet comparison views, ship-selection
clicks, movement orders or deeper gameplay. A click receipt alone is not
selection proof. Fleet arrival, selection box/unit-name change and persistence
all remain unverified.

The actual HTTP-body audit matches 205 static responses and three complete
bundle hashes. Original-only fonts and other supplemental assets (29 paths)
were verified after execution against the actual recorded body hashes and
published Git; they were not individually in the preflight map. No media bundle
copies were retained. `original-identity.json` records that qualification and
the initial verifier's missing-font correction. A separate verifier date-type
correction has no runtime or causal RED/GREEN meaning.

Chrome reports ANGLE/Mesa **llvmpipe software rendering**, not a hardware GPU.
DirectDraw presentation metadata and rendered menu/loading pixels were observed;
the guest's selected renderer was not independently traced. This run makes no
FPS, performance or audio-quality claim.

## Closure and attribution

The native supervisor records incoming SIGTERM at **2026-12-12 20:30:47.518
UTC**, receiver **2162853**, start token **93328672**, before any previous
termination reason. Its finite deadline was 20:47:57.647 UTC; the disk guard
did not trigger (sampled minimum 3,492,548,608 bytes). The sender is **unknown**:
Node's callback provides no siginfo. The supervisor propagated SIGTERM to its
owned process tree; the controller records SIGTERM at 20:30:47.525 UTC.
Outer tool session **90869** returned 143. This establishes cancellation of the
actual primary, not merely an incidental ancestor or auxiliary watcher failure.
It does not identify the original sender or justify a watchdog/signal bypass.

Browser close reports SIGKILL with both stdout/stderr EOF. The normal host-stop
attempt failed with `TargetCloseError`; the final Worker-observer flush also
failed on a detached frame. Memory-release, renderer/nested-Worker retirement
and voice-worklet acknowledgements are **unknown**. The page collector recorded
no terminal exception or sink error before closure, but final coverage is not
guaranteed. The auxiliary board watcher separately ended 143, sender unknown.
Native receipts report `leaked:false`; the recorded native/primary PIDs were
checked absent. Server and temporary-profile closure were recorded. A subsequent
capture command was refused locally by the closed-scope guard before any
endpoint contact. No stale endpoint was reused.

An initial slot-3 `flock -n` admission returned 1 before any driver, browser or
guest started. That failed wrapper has its own receipt. The sole original
execution then used free slot 1; this was not a second guest run. The authored
scope exited zero. All three native scopes and the admission failure remain
separate in `closure-audit.json`.

No causal emulator defect was demonstrated, so there is no speculative fix,
authored emulator RED/GREEN claim or post-fix original. The missing evidence is
the enclosing execution service's termination audit for receiver
2162853:93328672 around 20:30:47.518 UTC: operation, actual target and sender
identity. The older 3576/session33687 failure remains FAILED/UNKNOWN; this new
event cannot reconstruct it, and no new shutdown-stress control was run.
No Boat box was created: box ID/state/expiry/create/delete/stop receipt are null.
CI remains unverified; no queued or successful CI result is asserted.
