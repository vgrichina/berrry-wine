# DX-Ball: native pause control unknown in one bounded browser run

One fresh default browser run reached normal play, but native pause/resume
continuity is **UNKNOWN**. The shipped README documents left-click release
from grab mode and shooting; it does not name a pause binding. The actual
title, bonus/instructions screen and normal playfield HUD were reviewed.
None displayed a documented pause/resume action. No serve, pause or resume
input was sent. This does not establish that the game lacks a pause feature;
its native control remains unknown. No keyboard alias was guessed.

The route used ordinary desktop ReadMe Close, the already visible and
uncovered DX-Ball icon, and the maintained `tools/browser-launch-ui.cjs`
helper once. No wheel movement was needed. Two trusted, balanced left-click
pairs advanced the native title and bonus screens to the normal first
playfield. Their holds were 64.76 and 65.73 ms. Final buttons were zero, all
physical keys were up and the input queue was empty. No moving-ball baseline,
paused indicator, neutral paused comparison or resumed-motion proof exists.
The healthy 4560 first-serve/first-brick result remains separate.

The tested source was immutable **LOCAL, UNPUBLISHED** committed main
`259d58851dbdc5709fec020bf9312ab4660430e3`, read directly from Git without
rewriting or adopting physical shared-tree WIP. Node 24.22.1 compiled the
canonical module into the new run directory; all 160 WAT/WATX input hashes,
compiler and build fingerprints matched that commit. The actually served
module was 2,840,681 bytes, SHA-256
`f6757e5b71df89049f98aa46180b03fc0ce989c6d39690f0df925fe807692a68`.
Postflight verified 387 successful HTTP responses, including three bundles,
against the pinned Git bytes/module. Optional catalog, icon, auth and type
library 404s were retained as diagnostics; no other game was launched.

All 48 original registered payload files matched retained 4560 SHA/path/size
pins and Git before and after, including `score.dat` and the EXE SHA-256
`191c113582e1f31016a158d40372fa21ea68d9348bf847bbfbc8e7c7bdfe195f`.
The candidate manifest and its DX-Ball entry were pinned, and the declared
archive URL/SHA-1 remained identical to 4560:
`https://archive.org/download/DX-Ball_game/dxball.zip`,
`37e3d984366cdd683c3ad509d4df298521ab303b`.
The physical archive was not rehashed; no recovery was needed or performed.
No installer, license/activation acceptance, configuration/save copyback or
new download occurred. Browser profile and VFS were private and temporary.

The run retained registration defaults: 512 MiB Memory, Worker endpoint 1,
deadline clock, audio, DirectDraw presentation and CPU/optimizer settings;
cross-origin isolation was active and `defaultViewport` was null. The final
AudioContext was running at 22050 Hz; audio quality was not assessed. No
emulator pause, focus-loss substitute, state flag, clock/speed/audio override,
extra serve, paddle steering or game reset was used.

The primary limit was fixed at 180 seconds plus 30 seconds cleanup before
launch. The original scope exited in 53.689 seconds, code 0, without an
incoming signal, forced termination or tracked leak. The nonblocking slot
and initial RAM/disk floors passed. Stop released guest memory without a pin;
Chrome and the outer observer reached both stream EOFs, the server closed,
the profile was removed, and all 42 recorded native identities were absent.
Individual renderer/audio retirement ACKs remain unknown. No guest trap,
page/Worker exception or collector error occurred; the explicit final page
close is recorded. No retry or second original ran.

No concrete emulator fault reproduced, so no production code, tracked test
or unnecessary full build was added. This notes-only commit is local; normal
publication is attempted once immediately after committing, with its exact
receipt in the run. No remote publication, CI, performance, Windows parity
or physical clean-module claim is made. No Boat box was created: box ID,
state, expiry and stop receipt are null.

Evidence: `scratch/runs/dxball-native-pause-resume-20261214T5568/`, with
selected native UI screenshots, `native-pause-state-proof.json`, exact local
source/compiler/module/served/media pins, `closure.json`, publication receipt
and `result.json` written last.
