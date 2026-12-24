# Disciples II: ordinary UI save retained; battle continuation incomplete

Run `P1-disciples2-quest-save-onward-20261224` made one fresh actual demo guest. It reached The Search for Timmoria, made a normal UI Save, moved Huun’reh from Move 20/20 to 16/20 and then 0/20, and entered the real battle against two Peasants (40 HP each) and a Thug (65 HP). The optional profiler caller failed before the first attack. The scope was closed without retry. **No enemy defeat, XP increase, onward day/map consequence, ordinary quest/program Quit, or actual `client.finish()` is proved by this run.** This is a caller failure, not evidence of a game regression.

## Retained guest save

The ordinary route was Escape → Options → right bottom Save icon → Save Game → unused name `s` → Enter. The game displayed **Game saved successfully** (`38-save-success.png`). Read-only VFS inspection initially observed the file while writing, then its complete 208,644-byte contents after acknowledgement. Read-only export preserved those existing bytes as:

- Guest path: `c:\savegame\s.sg`.
- Evidence: `scratch/runs/P1-disciples2-quest-save-onward-20261224/earned-save.sg`.
- SHA-256: `5d77703fd4de2d31a00dfd2b841674505076520c3fd0902e6de66acf8858fe9a`.
- Receipt: `earned-save.json`; export command/response 105.

This is the early Day 1 checkpoint after the initial story dialogs, **before movement and battle**. It is not a post-victory save. It was never loaded, imported, patched, or overwritten. The separate `host-only-save-export-fixture.sg` is a host test fixture and must not be mistaken for this save. Recovery details are in the run’s `RECOVERY.md`; restoring the save remains untested and was outside the one-guest authorization.

## Runtime and original media

ROOT admitted the source/runtime handoff after MDK’s published feature `1619e0ca9baf6db7af0914400ccf05e31fa0d528`. Strict pull refreshed the actual original to published `c97637f588f68d36be9a42a5ea360a4bbaba6ab5`. Browser and Node imports were served from pinned published Git objects, excluding the 17 recorded foreign modified paths. Their hashes remained unchanged through this worker’s runtime window.

The actual compiled module was canonical99d5, 2,950,424 bytes, SHA-256 `99d5d191074b377976ec1ba769092697621a7c2cfb8ae51b4998af374495f804`. All 176 retained actual compiler inputs matched the published source before reuse. No fresh build or physical dirty module was used. Node was v24.18.1. `source-config.json`, `compiler-equivalence.json`, `compiled.json`, `source-audit.jsonl`, and the HTTP audit preserve the authority.

The existing demo corpus was rechecked: 128 payloads, 174,933,888 bytes, and all 127 mount rows match the retained pins. The reconstructed inventory is explicitly `NEW_DERIVED_RECONSTRUCTION`; historical extraction receipts listed in `original-authentication.json` are absent. This run does not invent a new extraction or publisher-authentication receipt. EXE SHA-256 is `adba242a0a3563651baffa6ec7d9a6c0978b7ae844a1cccedb2a1f4e8eb7b1f8`; manifest SHA-256 is `b4846a76502b858f9138a35ead5c0e0b074aae9ad0e9fc33dfbc54ac4fb975cf`.

## Reviewed route and audio

The guest used normal Single Player → New Quest → The Search for Timmoria → Undead Hordes → Warrior Lord/Average. Enter accepted the Day 1 income, default first leader name, and five story dialogs. The early save completed before continuing. Tab selected Huun’reh; ordinary plotted ground movement caused visible displacement and movement expenditure (`41-leader-selected.png`, `43-displaced.png`). The reviewed human-army path and Continue move control caused further displacement, Move 0/20, and the battle scene (`44-enemy-route.png`, `46-continue-tooltip.png`, `47-battle.png`, `48-battle-ready.png`). Huun’reh still had 150/150 HP at battle entry.

Each dependent input followed personal image review, recorded in `personally-reviewed.jsonl`. Native canvas-only PNGs lagged the active compositor after loading; they were excluded from outcome evidence. Selected full 1000×800 browser PNGs are retained without resizing or truncation. No guest state or assets were changed to produce the route.

The passive audio samples show nonzero peak/RMS and advancing AudioContext time over the quest route, including battle entry. The offline evidence audit counted 1,024 positive samples: 830 in the initial phase, 193 in the quest phase, and one after the battle phase label. The single battle-labelled sample alone does not establish a battle-phase time interval. No listening-quality assessment or external/generated audio was used.

## Optional profile failure and offline correction

At `ctl-139`, `profilestart battle-animation` asserted `owning Worker script present`. The caller supplied an unversioned `/lib/guest-worker.js`; all four actual page-owned Worker descriptors had `/lib/guest-worker.js?v=dev`. The maintained profiler correctly requires exact origin, path, query and page ownership. No candidate passed, no `Profiler.start` was sent, and no CPU profile was produced. The intended attack and subsequent commands were never sent.

The failed caller is preserved byte-for-byte in the original run namespace. A separate `next-caller-offline/browser.cjs` changes only the expected URL to the runtime’s ordinary `WineAssembly.versionedUrl('lib/guest-worker.js')`, resolved against the page URL. Eight offline checks reproduce the old rejection, admit the exact retained versioned descriptors, select one mocked tid1/image400000 owner among four same-script child descriptors, and retain rejection of foreign parent, query, origin and path. These are host-only fixture checks, not an actual profile or renewed guest qualification. No maintained source was edited, so no code commit or new physical FULL build is claimed.

The UI/route caller’s 23 focused host controls and existing finish/capability/order controls passed during preparation. Two read-only admission-format mismatches were corrected before any browser/guest spawn and retained separately. The existing native, atomic-response, file PNG, local review and retirement controls were reused; no new custody framework or unchanged harness requalification was introduced.

## Physical closure and limitations

The failed endpoint was never contacted again. The existing bounded queue sent SIGTERM and then SIGKILL to its controller after failure; the native owner and client exited 1. This was forced host cleanup, **not ordinary guest Quit or `client.finish()`**. All nine native receipts report no leaks/poll error. All 85 recorded PIDs, including the detached owner/client/watchdog, were absent. Outer/client/controller streams reached EOF, gzip finish and fsync. Temporary workspace and FIFO were removed. The independent watchdog exited naturally without signals. All five heavy/build/emulator locks were observed free at handoff. ROOT’s guardian was untouched.

The minimum observed free disk was 6,858,518,528 bytes and minimum available RAM across both guards was 2,886,832,128 bytes, above the required 6 GB / 2.5 GB floors. Output peaked at 41,156,608 bytes. The earlier below-6GB prelaunch attempt and earlier first victory without a save remain separate closed scopes. This run neither reopens them nor inherits their victory claim.

No simulation FPS was measured. Presentation/turn callback counts are not simulation FPS. No final CPU or A/B performance claim is made on this shared box. No second actual guest, endpoint retry, Wine, Python, timer2164, cheat, state/asset patch, snapshot import, generated audio, perf box, deployment, or agent spawning occurred. Box ID/state/expiry/stop receipt are all null.

Evidence is under `scratch/runs/P1-disciples2-quest-save-onward-20261224/`: `failed-closure-audit.json`, `failed-evidence-audit.json`, selected screenshots, complete save, frozen callers, exact foreign binary diffs, source/module/media pins, queue exchanges, failure records and whole gzip logs. `RECOVERY.md` and `result.json` close the evidence. The overall result is **harness-error / incomplete**, with ordinary UI Save and movement/battle entry proved.
