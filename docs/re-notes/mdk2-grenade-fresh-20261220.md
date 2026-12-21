# MDK2 fresh grenade consequence and normal Quit, 2026-12-20

**Scoped gameplay PASS in the third fresh original run.** Both targets died;
Kurt collected and used the grenade; its visible projectile was followed by
original stage7 and the “Smashing!” jump/parachute instruction. Generated audio
was nonzero, and the original full program quit normally through its menus.
Two earlier runs failed with allocation errors and remain failed. No production
repair, leak fix, performance gain or complete tutorial pass is claimed.

Evidence: `scratch/runs/P1-mdk2-grenade-fresh-20261220/`. Guest input and
read-only original-code inspection serve emulator compatibility only. Cancelled
worker243826's preparation was untested, not an original admission or game
result. Reused helpers were reviewed and adapted into separate fresh scopes;
no old endpoint was contacted.

## Successful fresh original

The `ordinary-quit/` scope admitted at 22:38:08 UTC, after the earlier scopes
closed, with all three emulator slots and more than 3GiB available RAM. Strict
pull and locked canonical compilation followed admission. Published main was
`fd197528c6977b62fec1e18744c05ba7679b61df`. The 2,946,937-byte module SHA-256 is
`2e3ca3776214b22a8a999c0cb3375b05c5e5b157219ed146f0f62af9b477e824`.
Native scope: 22:38:37.629–22:50:09.213 UTC.

The original media, default configuration, original rendering, Workers and
67,108,864-byte software Device budget were preserved. The registered MDK2 Demo
used the ordinary software fallback when browser WebGL was unavailable. No
nullGPU, quality/budget change, guest write, private call or cheat was used.
Only the host debug HUD was hidden. A helper connection briefly resized the
host viewport; 1000×800 was restored before Medium selection and credited
play. The guest render target remained 640×480.

Initial title/attract reloads receive no gameplay credit. The reviewed finite
`ready-title-v3.cjs` selects the actual main Worker by its exported thread id,
observes original title readiness and sends ordinary trusted browser keyboard
input. Earlier helper-only attempts selected a secondary Worker or expired
while loading; they were not runtime failures. The helper does not invoke
original game functions or write guest state.

The retained `Enter-title-dialog.png` shows the original difficulty menu with
Medium selected; command11 confirmed it. Ordinary Escape input skipped the
reviewed comic/cinematic screens. Screenshot25 shows the movement instruction;
29 shows both targets and the shooting instruction. No target-userdata reader
was used before those targets visibly existed. The later reader checks original
code pins, userdata identity and live generation, and treats retired targets as
absent. Knockback was not credited as death.

The first target was absent with task1/2 in read40. Read50 recorded the other
with hitcount11/dead1, still awaiting its death completion; read51 then proved
**both absent and original stage5**, with the original grenade created at
(0,117,0.5). Screenshot57 shows the gold **Grenade** pickup notification and
inventory icon. Read58 proves stage6, task1/2 and pickup removal. The reviewed
original default maps DIK13 (Equals, `=`) to Use Item.

Command59 used Equals. Screenshots59–60 show the original red projectile/trail
and consumed inventory icon. Screenshot61 visibly says “Smashing! Now, let's
learn to jump and use your parachute.” Its read records **stage7**. The original
`level1.lua` explosion handler checks `OBJ_GRENADE`, removes the handler and
starts the timer that completes stage6 and advances to stage7; bounded original
script snippets/member hashes are in `original-grenade-controls.json`.
This proves a projectile consequence beyond the old two-death/state5 frontier.
No instantaneous orange explosion still or grenade target damage is claimed
for this successful scope.

Generated audio sample62 was running, 256 samples, peak **0.6554791331** and
RMS **0.2185131303**. This proves generated nonzero audio, not subjective
listening or complete audio accuracy.

## Original full-program Quit

Screenshots63–66 show original Pause, Quit and its selected Yes confirmation.
Enter67 returned to the title. The finite title helper observed readiness and
sent Escape before the ten-second attract timeout. `Escape-title-dialog.png`
and its state receipt show the original title `exitconfirm`, with Yes selected.
Enter68 accepted that visible confirmation.

At **22:50:08.939 UTC**, the guest logged `[ExitProcess] code: 0` and
`--- Program exited ---`. There was no allocation/fatal/trap in this scope.
`observed-retirement.json` records exit0, forced=false, guest/render Workers
retired, memory released, no guest Worker, no windows and Ready status. No host
Stop was used. Native exit0/leaked=false, Chrome close0 with both output EOFs,
profile removal and released slot locks corroborate normal program exit.

## Earlier failed scopes and bounded inventory

The first ordinary run used published main
`2d6ae58356e52669241e43af6bc8f7cf2ff14bac`, the same canonical module, and ran
22:04:31–22:17:05 UTC. It proved both deaths49, pickup58, Equals projectile60,
stage7/instruction61 and generated audio62 (peak0.0231578108,
RMS0.0095343179). Its later title/attract reload failed at 22:17:03.750:
**67,105,252 bytes live + 5,312 requested > 67,108,864**, in tile flush,
followed by a guest trap. Its subsequent exit0/forced=false and native exit0
prove retirement only; they do not make that run normal Quit.

That actual fault justified one bounded fresh observational inventory scope,
`fault-inventory/`, on published `205ea3ed03d5557d9e3c61141302cd36e22815ec`.
Only run-local served diagnostics observed allocation/resource/tile state;
the guard, budget and rendering decisions were unchanged. It independently
reached both deaths58, pickup64, grenade projectile66 and a **visible orange
blast67**. Later read69 was **stage8b**, not stage7. Audio68 was nonzero
(peak0.2508229613, RMS0.0640490518). This run also failed before full Quit,
at 22:34:40.168 with native raster allocation pressure, followed by a trap.
Its closed endpoint was not contacted again.

Four earlier actual guard attempts requested 6,144/5,760 bytes while charged
storage was 67,104,722–67,106,240 bytes. Resident images held
57,343,812–57,360,196 bytes (final about **54.7MiB**), in 1,227–1,228 mip keys.
`resident-resource-mapping.json` proves every captured key maps to one of the
206–207 live frontend resources at its current generation and listed key;
there were no orphan keys, stale generations or `:bgra` twins in these bundles.
This does not demonstrate a leak or establish a safe eviction policy. About
0.39–0.40MB remains unclassified; the last tile-phase observation may be stale.
The four guard attempts are not themselves four fatal runs. No previous finite
RELEASE/leak hypothesis or rejected native-padding pressure fixture was rerun.

## Validation, preservation and closure

Each scope's audit verifies all297 consumed source paths, 165 compiler WAT
inputs, 178 served responses and all29 unchanged original-media pins. Consumed
sources also match later audited main `74175ef9d292629b2cc5fe74a6f4cd678c2e65b4`.
Additional preflight pins cover the original HTML and helpers. The protected14
foreign proposals remained byte-identical and were excluded from consumed
sources. The successful scope used an identity diagnostic transform.

All three canonical compiles and eight maintained menu-helper tests passed.
An initial nonexistent test-path invocation was a preparation command error.
This is a documentation-only publication; no production code or full locked
build pass is claimed. All222 command ACKs were identity/hash verified before
intermediate PNG removal. Selected named screenshots, JSON receipts, unique
module bytes and recovery instructions remain; Git is the source archive.

`cleanup.json` verifies all81 recorded scope/native/launcher PIDs and both
owned board-watch PIDs absent, all guest/render Workers retired, profiles
removed, and no owned locks retained. Free disk was over9.7GB. No workers,
benchmark boxes, public deployment or `/dev/shm` scratch were created.
Box id/state/expiry/stop receipt are all null. `result.json` is written last,
after publication and cleanup. Ownership is released and this task stops.
