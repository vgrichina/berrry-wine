# Disciples II browser gameplay attempt, 2026-12-02

Task `T-c2cdfca7`; evidence:
`scratch/runs/20261202-disciples2-browser-gameplay/`.
**Browser gameplay and original audio remain unverified: the maintained launcher
failed before server, Chrome or guest creation because `puppeteer` is absent.**
This is a local tooling prerequisite, not a demonstrated emulator/game defect.
No compatibility fix or gameplay success is claimed.

## Attempt and observed limit

Read `CLAUDE.md`, Dashboard requests, the original Disciples II notes, the
2026-12-02 first-victory note, and the relevant browser/evidence/readiness tools.
Guest input and binary inspection in this project serve Windows 98 emulator
compatibility engineering. The intended ordinary registered route was New Quest /
The Search for Timmoria / Undead Hordes, leader selection and east/northeast
movement followed by an encounter. Prior CLI victory and historical browser
movement were context only; no historical module, save, playback or timing ran.

The exact attempted command is retained in `command.json` and
`native/receipt.json`. It invoked maintained `tools/web-input-probe.js` with
`--app=disciples2_demo --headful`, a private 1000×780 viewport, local static
server, ordinary-input command queue, a 20-second protocol bound and native
480/505-second runtime/cleanup bounds. `observe.js` was prepared to log actual
module compilation identities and at most four actual AudioBufferSourceNode
submissions, including small PCM samples. It was never executed in a browser.
No synthesized sound, decoded audio or output recording exists.

At **17:10:27.530–17:10:27.646 UTC**, the launcher failed at its top-level
`require('puppeteer')`, before `main()` could open its server. The retained
`MODULE_NOT_FOUND` stack names `tools/web-input-probe.js:89`. The repository
declares `puppeteer: 25.7.0`; a read-only package search found neither puppeteer
nor puppeteer-core under /home/user, /opt or /tmp. No dependencies were installed
and this closed process scope was not restarted. There were **zero guest
inputs, zero command ACKs and zero screenshots**. Personally reviewed PNG is
therefore **null**. No overworld movement, encounter, combat, decoded original
audio, audible playback or normal guest Quit was established.

Next prerequisite: restore the declared browser tooling dependency, verify its
resolution before launching, then authorize a fresh finite ordinary browser
attempt. Do not retry this endpoint or treat this prelaunch result as a game
regression. No endpoint was created.

## Build, media and closure

All **128 original installed media files** matched their retained sizes and
SHA-256 hashes before launch and after closure; no media copy/fetch was needed.
Original EXE SHA-256:
`adba242a0a3563651baffa6ec7d9a6c0978b7ae844a1cccedb2a1f4e8eb7b1f8`.
Authorized DirectX source SHA-256:
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
No rejected action/source was retried.

The fresh full `flock /tmp/wine-build.lock bash tools/build.sh` passed.
All compiler input hashes remained stable. Output module SHA-256:
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`,
2,624,624 bytes; compiler fingerprint
`559b8fe961a0f3060e460b51099f9cc8f3eeb4d5ebae1f1dd01c5448dc3e313a`.
This is the fresh build output, **not an actually loaded browser module**.
The run records exact Git HEAD, relevant binary diff and untracked source patch;
Git plus those diffs remains the source archive. Foreign shared WIP was preserved.

Two common weighted flock slots covered the attempt. The independent
1,650,000,000-byte disk guard did not trigger; its minimum was
**1,684,291,584 bytes**. Native supervisor receipt: child **exit 1**, signal null,
`leaked:false`; the outer launcher returned 0 while preserving that child failure.
The tracked child was verified absent/non-running. No server/browser/game
process, public deployment, benchmark box, worker, snapshot or WARP was created.
Box ID/state/expiry/create/delete/stop receipt are all **null**.

## Preparation and release limits

The new immutable app-named entry is
`scratch/perf-suite/disciples2_demo/browser-gameplay-20261202/disciples2_demo/recipe.json`.
Maintained `loadRecipe` **refuses by default** as preparation only;
`allowPreparations:true` **passes**. It contains no recording or timing.
Canonical qualified recipe `9a482465…` remains unchanged and loader-admitted;
prior current-battle and first-victory preparations remain unchanged.

Missing qualification includes representative browser gameplay recording,
snapshot/exact twin, full-memory/crossing/host-part A/C/R and exact roundtrip,
complete approximately 10-second WARP/END/sidecars, strict FULL replay/all
mutable globals at both endpoints plus failing negative control, independently
verified guest duration ≥8000 ms and presentation delta ≥1, actual loaded
source/module/media/input binding, and quiet V8/SpiderMonkey whole-engine CPU
with engine identities and native closure. No old timing is borrowed.

`readiness.json` retains the maintained release-readiness tool's current-catalog
output with this attempt and an explicit open tooling prerequisite. This task
passes no gameplay/input/correctness/performance/distribution/package release
gate. It neither edits the central release review nor promotes the game. The
finite task ends with a truthful tooling blocker; the browser objective remains
open, and original audio was **not audibly verified or decoded on this route**.
