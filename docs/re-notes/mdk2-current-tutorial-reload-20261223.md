# MDK2 current tutorial, reload and Quit, 2026-12-23

**Gameplay, completed post-game attract reload and original ExitProcess(0)
observed; full host-finalization contract incomplete.** Both targets completed
their deaths, Kurt collected and used the grenade, the original grenade
explosion callback advanced the tutorial, and Mouse2 produced a jump. Generated
audio advanced with nonzero samples. A caller then requested a menu observation
after natural guest/render Worker retirement, closing the queue before the final
host-state receipt and separate finish. This is not a full release or perf entry.

Evidence: `scratch/runs/P1-mdk2-current-tutorial-reload-20261223/`, especially
`original-proof.json`, `runtime-audit.json` and `original-ready/closed-scope.json`.
Ordinary configured guest input and read-only original Lua/actor observations
serve Windows 98 emulator compatibility, never real-user capture. No production
emulator bug or repair is established by these runs.

## Published inputs and admission

All 27 installed payloads, the main EXE anchor, 88-byte config and 3,760-byte
manifest match the [permanent published pins](../perf/recipes/mdk2_demo/published-tutorial-20261223/README.md#retained-original-recovery-pins).
The 29 payload/config/manifest rows were reauthenticated after both runs. No
download or extraction occurred. The prior preparation namespace supplied
reviewed knowledge only; no retired endpoint was contacted.

The second original used published main
`2c28a319fab3447d126d55c334747914ba58b228`. All 188 historical compiler reads,
165 WAT facts and the compiler/source inventory match the referenced canonical
2,950,067-byte module, SHA-256
`2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`.
The browser's actual compiled bytes match that module. This is published-source
equivalence, not a new compile or full build. Dirty build, held14 and foreign
D3D9-volume work were excluded; all 16 initial foreign tracked files remain
byte-identical.

ROOT admitted MDK2 only after Cave180 and LF2 whole closure. The first original
failed before New Game: the title helper was armed during a loading transition
and its unchanged 30-second readiness wait expired without sending Enter.
Intervening poll rows were not retained, so its exact intervening unreadiness
remains unknown. Direct Chrome/Worker acknowledgments are missing in that scope;
its independently verified physical closure does not replace them.

ROOT explicitly authorized one separately named `original-ready/` scope after
that closure. Its run-local helper retains readiness rows in `finally`, waits
for independently observed title readiness, and finishes failed-scope cleanup
before publishing the failed ACK. The isolated loading/ready caller checks pass;
they are not emulator tests. Normal Medium, Workers, 640×480, default clocks and
quality, software fallback and the 67,108,864-byte Device budget were preserved.
The browser has no maintained snapshot entry point, so both boots were fresh.

## Earned original results

The second native scope ran 11:50:08.839–12:04:36.073 UTC. Response numbers below
refer to `original-ready/responses/`. Initial attract/menu activity receives no
gameplay credit. Actual New Game reached the original Medium dialog; response14
confirmed it. The original loading comic and cinematics were skipped with
balanced Escape presses. Response19 proves `l1`, game scheme, completed load,
no pending scheme and nil `playdemo`; responses31/34 prove controlled movement.

Response42 records one completed target removal and one remaining target.
Response44 proves **both absent and stage5**, with the original grenade spawned.
Knockback was not counted as death. Screenshot `16-grenade-collected.png` shows
the inventory and Use Item instruction; response54 proves pickup removal and
stage6. Command55 uses the configured Equals key. The inventory disappears and
response58 reaches **stage7**. Pinned original `level1.lua` establishes the
causal path: `OnShotExploded(OBJ_GRENADE)` sets timer3, whose timer completes
stage6. This proves the original projectile's explosion consequence. The stills
show the throw pose/red pickup arrow, not a separately verified projectile or
instantaneous blast; neither image claim is made.

`19-next-objective.png` shows the lowest-floating-platform jump instruction.
Original Mouse2 command61 produces Kurt's jump; response63 records z=2.8956,
against the earlier floor z≈0.0286, with HP100. The platform objective itself
was not completed. Audio observations18/21/32/43/52/60 are running, each with
256 nonzero waveform samples and strictly advancing context time. For example,
response52 has peak0.55648/RMS0.21178; response60 has time400.312s,
peak0.03225/RMS0.01159. This proves generated audio, not subjective accuracy.

Pause/Quit/selected Yes and Enter80 lead to startscreen81, then a **new attract
`l1` with `playdemo=1` during loading83**, and completed load86 at the same new
Level identity. Screenshots29/30 show autonomous movement/fire with no gameplay
input between them. The original `mdk2.lua` starts `mdkPlayDemo` and immediately
clears `playdemo`; its nil value after load is expected. The older recipe's
simultaneous `playdemo=1`/load0 condition was incorrect. No literal “Demo” overlay
was observed in these stills.

## Original Quit and caller failure

Escape returned from attract with a stale Pause overlay while the actual control
scheme was title. Although Quit appeared highlighted, Enter101 opened difficulty
selection103. It was cancelled106 without confirming another game or difficulty.
This navigation error is retained, not counted as a second Pause/Quit sequence.

Independent readiness107 preceded the unchanged title-Escape helper. Screenshot
`36-final-exit-dialog.png` shows original Yes selected; response109 confirms
`exitconfirm`. Balanced Enter110 is followed by the original promotional screen.
Response113 briefly sees another attract request in flight; this does not refute
the later exit. At **12:04:00.896–.898 UTC**, the guest logs one ExitProcess(0)
twice through the UI and then `--- Program exited ---`. All three recorded
guest/render Workers detach naturally by **12:04:01.611**, before caller114 at
12:04:25.668. No guest allocation failure, fatal error or trap is recorded.

Caller114 incorrectly requires a live main Worker after the program has exited.
Its “actual current main guest Worker absent” assertion closes the queue. No
endpoint is contacted afterward. Final `memoryReleased`, forced-retirement flag
and the separate queue finish were **not observed**, so the full task contract
does not pass. The [recovery recipe](../perf/recipes/mdk2_demo/current-tutorial-reload-20261223/README.md)
uses host-only state/waits after accepting final Yes, then a separate finish.

## Preservation and closure

All 122 completed exchanges across both scopes match their exact request/response
archives. All served source/media and reconstructed bundle bytes match pinned
inputs. The second scope has actual native/client exit1, browser-child SIGTERM
join, direct Chrome exit0 with both EOFs, and queue EOF/gzip/fsync receipts.
Failed-ACK cleanup ordering retained the Chrome join this time. The native
supervisor reports no leaks. Both scopes together have 77 known PIDs and four
owned process groups absent, all TMP removed and four leases free at release.
The second resource guard never triggered: minimum available RAM2.793GB,
disk6.576GB, maximum combined allocated output50.50MB.

ROOT released MDK2 to offline closeout and admitted BGII. No further MDK2 runtime,
test, build, decoder or lease probe followed that handoff. Selected named images,
exact exchanges, caller/source/module pins and recovery instructions remain.
No workers, boxes, public deployment or `/dev/shm` scratch were created. Box
id/state/expiry/stop receipt are null. Evidence `result.json` is written last
after publication and cleanup; ownership is then released and this worker stops.
