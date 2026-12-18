# Privateer 2 — The Darkening

Fetch the [DOS demo](https://www.dosgamesarchive.com/file/privateer-2-the-darkening/p2demo)
with `node tools/fetch-dos-game-corpus.js --id=privateer2-demo`.
Verify with `node tools/toyvm-dos-corpus.js --only=privateer2-demo --check`.

Run `20261217-disc-corpus` scanned the 47-file P2DEMO directory.
P2DEMO.EXE needs DOS/4GW, which blocks ToyVM. README.TXT section 4
calls for running INSTALL from the source drive with a separate destination.
Installation, sound and gameplay remain untested.
