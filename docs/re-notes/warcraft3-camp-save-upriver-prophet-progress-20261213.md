# Warcraft III camp5024 restore and road progression, 13 December 2026 (5036)

**camp5024 restores correctly through ordinary Load Saved Game. Upriver progress
and a new save were not achieved.** The single original closed early after its
run-only receiver failed to parse an inbox command. No emulator defect or
production repair was established; no second original was launched.

Evidence: `scratch/runs/warcraft3-camp-save-upriver-prophet-progress-20261213T5036/`.
Read `result.json` last, `runtime-analysis.json`, `save-copy-verification.json`,
`save-vfs-import.json`, `commands.jsonl`, `error.json`, `stop.json`,
`served-validation.json` and `closure-validation.json`.

The retained5024 manifest identifies exactly three files. Host length/SHA-256
checks, unchanged copies and rereads passed. The fresh private VFS imported
only those files at the recorded guest paths and verified in-page digests:

| Guest file under `c:\save\profile1\` | Bytes | SHA-256 |
|---|---:|---|
| `campaigns.w3p` | 309 | `690c56f28d1e841a457402825a03790bf6671d4a1a5a8a62a65fb4848a0e5550` |
| `campaigns.w3v` | 102 | `fe6ce189a800fa713434ce0da2f893793046550a410683ba59cb976e14f81ddf` |
| `camp5024.w3z` | 1,949,008 | `1a978f9ae190d11758ba609e5022c284d29cc7df2ee0f746668bb4e991736611` |

Single Player → Load Saved Game lists `camp5024`, Chapter One: Chasing Visions.
Load Game and Space restore the cleared camp. `11-restored-scene.png` shows
Thrall and three grunts, Thrall Level2/550of550HP/330of330mana.
`12-restored-chain-tooltip.png` confirms Chain Lightning Level1/120mana;
`13-restored-four-group.png` confirms group1 recalls all four portraits.
This verifies the retained ordinary save, without falling back to4940.

Eight ordinary group right-clicks follow the current visible southbound road.
`21-river-approach.png` is the last captured scene: all four portraits survive,
Thrall remains full health/mana, and no river encounter is visible yet. Very
short F1 taps sometimes failed to recenter; balanced150ms presses with100ms
gap recentered successfully. This is an observation about this controller,
not an established emulator input defect. No spell was cast.

At11:42:55UTC the receiver throws `SyntaxError: Unexpected end of JSON input`
at its inbox `JSON.parse`, before recording command044 (a screenshot command).
That file is40bytes and valid JSON on later host inspection, with no command
log row or reply. The sender writes directly to the final `.json` path while
the receiver enumerates and reads it. An empty/partial-file publication race is
therefore the supported explanation, not a proven emulator/VFS/API cause.
The executed helpers are preserved unchanged. No blind stall probe, speculative
repair, retry, stale endpoint contact or second original follows this failure.

The murlocs, Potion of Mana, narrator, waterfall, banners beyond it and Prophet
objective remain untested in5036. No new ordinary Save was attempted or exported.
The5024 input remains intact and is now restore-verified.5004's historical stall
remains UNKNOWN; this successful load says nothing about its cause.

Launch Git `799adc4d0d5d1ffd4f31986465b4e9ada76affd4`, canonical module full hash
in `watx-facts.json` (prefix `b86026d7`), all160source inputs/compiler/build
fingerprints and393served JS/HTML responses match the published inputs.
All12media pins and registered manifest pass before/after; Node24 LoadPE caller
gate passes. Normal defaults/privateVFS/Worker512MiB/expandedcache/SwiftShader/
audio/clock/CPU/backend/defaultViewport:null remain. Diagnostics are off.
No code change/full build, snapshot/WARP/perf/Boat/configuration patch, hidden
map/unit arrays, private guest writes or save decoding/editing occurs.

Fixed primary11:35:35.991–11:55:35.991UTC plus40seconds cleanup is unchanged.
Actual closure11:42:55.834UTC is early because of the receiver error. Native
exit1/nullsignal/no termination cause/leaked=false; ordinary Stop acknowledges
runtime/render retirement, render finish, null memory/instance and closed audio,
with no pin or forced runtime retirement. All28sampled runtime PIDs are absent,
server closes and browser profile is removed. Process discovery is sampled;
live audio quality is unverified. Minimum sampled free home is7,672,258,560bytes.
Box ID/state/expiry/create/delete/stop receipt are all null. All frozen actions,
including4840, entire4896 and exact5008 temporary removal, remain untouched.
Documentation only; CI is unverified.
