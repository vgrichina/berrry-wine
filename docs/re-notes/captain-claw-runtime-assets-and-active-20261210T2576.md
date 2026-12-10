# Claw complete runtime packaging and fresh active measurement (2576)

The 2572 transport omitted all 26 required font assets and exited before the
guest started. That failed process and its archived box remain closed. This
new task fixes the package, boots normally, and measures active La Roca on
published main. No historical snapshot, count, module or failure was reused.

`tools/cli-runtime-assets.cjs` derives the non-JavaScript asset set from the
actual CLI font and system-data loaders. The package contains the five bitmap
fonts, substitutions JSON and all 20 subset font files, the available system
type library, original installer-produced Claw EXE/REZ/Miles DLL and three
system DLLs. Every tracked runtime byte comes from Git at the pinned published
commit; untracked foreign source is excluded. Local and remote file-only checks
of all 33 assets passed before guest execution. The tracked fixture rejects
an incomplete inventory, missing bitmap/substitute fonts and changed bytes;
a separate actual-package fixture removes each of its 25 font files in turn.

The helper was published as `49182025c`; immediate strict pull/push also
brought upstream WAT changes. A second locked build produced the actual tested
published `a94930e2b23ec401ab6174b403647133882c8b51` module:

- Canonical SHA-256 `16944aa678a5c66d4f551ebb4f42d86d32f7d95cf7ad1e8d01e44a4eb7915821`.
- Snapshot twin `0530c9800d9b49595bd0f2d65f7ef70f861a7964ccf2738f4254b23715578fda`.
- Region map `0004cd259307865f91c3ce0c84fb23783de3bb05a747e3c74f9dff2579275acc`.
- Node **24.22.1**, SHA-256 `e32e2d16081cf644f88392934288086e7662529d0d43277c34f7aad2207cfafb`;
  V8 **13.6.233.17-node.58**.

The new ordinary menu boot earned seed1511. The measured 1511..1751 route
uses ordinary alternating Right/Left, Space jumps and five Ctrl sword holds.
The inspected opening and end images show La Roca scrolling, score0→600,
health100 and ammunition10; no enemy defeat or deeper checkpoint is claimed.
The final ordinary input releases every held key. No state writes, forced
redraw, synthetic release or clock changes were used.

Five observer-free prepared process/all-thread USER samples ran on owned quiet
box `bx_cq66q79y`. Each has **239 completed compositor publications**, renderer
sequence469→708, over **2,183,175 abstract guest milliseconds**. A separate
DirectDraw publication adapter records239 exact publication/pixel events;
all23 normalized snapshot chunks at both endpoints match every CPU sample.
The activity threshold of at least100 authentic presented frames passes.

| Metric | Actual value |
|---|---:|
| FPS = publications / guest seconds | 0.10947358777926643 |
| guestFps (same explicit publication counter) | 0.10947358777926643 |
| Median USER for the fixed window | 3014.309 ms (repetition3) |
| USER range | 2694.367..3208.365 ms |
| Median USER per completed publication | 12.612171548117155 ms |
| USER/publication range | 11.27350209205021..13.424121338912133 ms |
| SYSTEM range, separately retained | 29.432..67.471 ms |

USER is a native `process.cpuUsage` delta across all process threads between
prepared loop tops. Boot, initial compilation, restore and endpoint full-state
observers are excluded; concurrent tier-up remains included. Capture CPU is
not used as a prepared sample. The declared default service clock is5000
retired blocks per abstract guest second, with no rate changes. This is not a
physical monitor FPS or logical-game-frame measurement. It is not a comparison
against2292/2572. Browser, audio, parity and broader release gates are caveats.

Evidence is in
`scratch/runs/claw-runtime-assets-fix-and-active-measurement-20261210T2576/`;
actual numerical records are in
`scratch/perf-suite/captain_claw_demo/unique2576/prepared-user.json`.
Full-state prefix capture, retention and lifecycle outcomes are recorded at
closeout below.

The quiet host reports **AMD EPYC, x86-64, four CPUs**; full `lscpu`, Node
versions, module hashes and raw sample closures are retained alongside the
suite. All239 whole-window publication events have distinct pixel SHA-256s.
The ordinary loader also emits its existing advisory that local shell32.dll
is absent and falls back to WAT APIs; this run reaches and plays the level
without an ordinal failure. No unseen DLL or reference behavior is assumed.

The first ORIGINAL interval1511..1519 sealed with **7 publications,
29,964 complete import/export crossing events and70,144 abstract guest ms**.
The continuation starts exactly at1519 and retains its held input and pending
queue. This is a partial capture corpus within the measured1511..1751 route;
no full-window native V8/SpiderMonkey repetition is claimed from a prefix.

The requested old `prepare.cjs` does not exist in2572; its actually retained
preparation file is `setup.cjs`. Both are distinguished in the new audit. The
26 entries in the old missing-asset audit match the new package byte for byte,
with current Git blob IDs and SHA-256s retained. The old pack, diagnostics,
failed PID7050 scope and archived `bx_2w3nqdj6` were never executed/contacted.

Independent RECORD also sealed1511..1519 with the same7 publications,
29,964 crossings and70,144 abstract guest ms. The two actual process scopes
exited0 with no signal or leaked children. Local Node24 file verification of
all109 copied files confirms exact ORIGINAL/RECORD endpoint joins and
observation equality, including full512MiB memory with zeros, two instances'
4464 saved mutable globals plus every actual4465 twin global and depth0,
19 HOST sections/23 chunks, all crossings, input coverage, canonical/layercopy
publication pixels, held keyboard state and run-loop queues. The three-part
gzip RECORD transport verifies completely. The full240-batch pair remains
incomplete; native d8 and SpiderMonkey counts are explicitly0/5 and0/5.
`continuation.json` preserves each phase's exact1519 predecessor/save and the
unchanged full input recipe. No1519..1527 continuation was executed.

One additional remote **file-only** checker exited before reading evidence
because it was launched from the wrong working directory. That command was
closed and never retried; neither guest failed. The complete independent local
copyback verifier passed. The first monolithic125,326,526-byte archive download
closed at the existing100MB transfer-size guard. A separately reviewed file-only
transport copied the already sealed archive in eight finite16MB parts, with
all part hashes, joined SHA-256 and individual payload hashes checked and
fsynced. The failed command's actual stderr and transfer diagnostic are kept.

The unique evidence was copied and verified **before** the owned box was
archived unforced at2026-12-10T10:18:53.797Z. Stop receipt
`stop_3b462af919c0aefb` is completed; expiry was13:00:21.197Z, deleteTime=null.
The detached independent watchdog was disarmed only after verified archive.
Exact executable file-only recovery reconstructs the371-file runtime tar and
all ten upload pieces, as well as the exact temporary evidence container.
Ten CPU endpoint duplicates are recoverable byte for byte from the retained
capture endpoints plus original metadata/trailers. Only proven owned
containers, pieces and stage copies were removed; unique seed, paired prefix,
full-window endpoints, inputs and selected screenshots remain. All132 pinned
historical2572/2292 files are unchanged; Heroes2556 and other games were not
modified. Locked builds and focused asset/continuation/inspector/full-state
tests passed. The initial local Node20 full-state fixture error remains
historical; its separate required Node24 fixture passed64 checks.
