# Disciples II browser victory follow-up — 2026-12-02

**Browser gameplay remains open: disk admission failed before browser allocation.**
The bounded five-minute check took 61 samples; free `/home` space peaked at
1,649,451,008 bytes and ended at 1,645,281,280 bytes, below the required
1,800,000,000 bytes. Storage recovery reclaimed approximately 79 MB during
this interval but did not make this launch admissible. No emulator defect
was demonstrated and no compatibility change was made.

Evidence: `scratch/runs/20261202-disciples2-browser-victory/`.
Tier A task: `T-c2cdfca7-6fdf-4927-aa08-823742849143`.
Guest input in this project implements Windows APIs for the emulated game;
it does not capture real user input.

## Admission and observed scope

`projection.json` records an 80,000,000-byte temporary Chrome profile cap,
6,000,000-byte evidence cap and the measured existing module size of
2,624,624 bytes: 88,624,624 bytes combined. This is a conservative allocation
budget, not an observed Chrome footprint. The runtime free-space guard would
be 1,560,000,000 bytes and the hard floor 1,500,000,000 bytes. No launch bypassed
admission. The minimum sampled free space was 1,567,694,848 bytes.

There were zero browser launches, gameplay servers, guests, weighted slot
allocations, guest inputs, command ACKs, PNGs or audio samples. No Chrome profile
or temporary game process required cleanup. Native receipt and actual loaded
browser module are null. No old endpoint was contacted. The HTTP-only range
regression did start and close its own local fixture server; it served index.html
and error controls, never game media. Chrome was invoked only with `--version`.

The earlier CLI first victory is context from its own run, not new browser proof.
No historical module, saved game, snapshot, cheat, memory mutation, prohibited
GetCaps change or forced game state was used. No new full build was run because
storage admission failed before execution; the existing module's size is not
claimed as a fresh build or an actually loaded browser module.

## Useful read-only checks

Using existing `/home/user/.nvm/versions/node/v24.18.1/bin/node`, the declared
Puppeteer 25.7.0 resolves from the maintained probe and exposes launch/connect.
`CHROME=/usr/bin/google-chrome` reports Chrome 151.0.7922.108. No npm install
or browser download was performed.

`test/test-web-input-probe-range.js` passes whole-file, explicit/suffix/open
206 ranges, 416, 404 and path-escape controls. The maintained probe passes
JavaScript syntax checking. Eleven run-local controls execute the extracted
maintained ordinary-input validator: normal visible clicks, Enter edges and Quit
are accepted; eval, Tab in the continuation queue, invalid coordinates, excessive
waits, escaping/repeated screenshots and malformed text are rejected. These are
source-level checks, not browser input delivery. A later route can select the
leader visibly; no semantic fix was proposed for the queue's deliberate allowlist.

All 128 installed originals matched retained sizes and SHA-256 hashes before
and after preparation. Original EXE SHA-256 is
`adba242a0a3563651baffa6ec7d9a6c0978b7ae844a1cccedb2a1f4e8eb7b1f8`.
Authorized DirectX source SHA-256 is
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
`source-baseline.json`, `source.patch` and `untracked-source.patch` bind the
read-only source checks to Git `13350515725b6bb4bc002c0aad4af90a7bea0c1d`
and shared WIP. Git plus these diffs is the source archive; no source tree or
media copy was retained. Foreign work was preserved.

## Perf preparation and remaining gates

All 130 pre-existing Disciples II perf artifacts retain their hashes, including
canonical recipe `9a48246557f3c5fbb5901de7a89545854b7f8b2c07bc1ade5717150b13913c22`
and the prior battle, first-victory and browser-gameplay preparations. Canonical
`loadRecipe` still passes. The new immutable app-named entry is
`scratch/perf-suite/disciples2_demo/browser-victory-20261202/disciples2_demo/recipe.json`.
Maintained `loadRecipe` refuses it by default as PREPARATION;
`allowPreparations:true` accepts it. It borrows no prior recording or timing.

Missing evidence includes browser movement/battle consequence and original audio;
representative snapshot/exact twin; full-memory/crossing/host-part A/C/R and exact
roundtrip; complete approximately ten-second WARP/END/sidecars; strict FULL replay
and every instance's mutable globals at both endpoints plus a failing negative
control; independently verified guest duration at least 8000 ms and presentation
delta at least one; actual loaded source/module/media/input binding; quiet V8 and
SpiderMonkey whole-engine CPU with versions and native closure. No new snapshot,
WARP, CPU, FPS, parity, promotion or deployment claim follows. All six release
gates remain UNKNOWN for this attempt.

The immediate prerequisite is at least 1.8 GB free `/home` space before a separately
authorized fresh bounded launch with a fresh full locked build and two weighted
slots. No stale process scope exists to resume. No benchmark box or worker was
created: box ID/state/expiry/create/delete/stop receipt are all null.
