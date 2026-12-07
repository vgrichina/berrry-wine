# Cave Story First Cave text diagnosis, 2026-12-07

**Text correctness remains BLOCKED; no emulator fix published.** Two fresh
Git-only original boots reproduce the First Cave title corruption, ordinary
door entry and responding Left movement with health 3. The cause is now
narrowed to missing Japanese locale/decoding/font support, rather than a
DrawText layout or guest byte-count error. CPU/FPS remain null; no promotion.

Evidence: `scratch/runs/cave-story-first-cave-text-correctness-20261207T1292/`.
This is Windows 98 emulator compatibility engineering on the original Japanese
game, using ordinary guest arrows/Z/Down and read-only inspection. No guest
media patch, English substitution, Wine reference, workers, snapshot, WARP,
heavy capture, timed benchmark, box or deployment was used. This worker stops
after this one game.

## Exact source and original text

Runtime main: `e123cf051dbce3beba95cb9c1311c252264de18d`; module SHA-256
`46144a11e52cb8ff66f4e37b8ef321ab62c723a285ef89cc06507b257cf25c22`.
`compile.json` records all pinned compiler inputs and tracked runtime bytes.
The run-local preloader serves Git blobs in memory, including worker module
loads; no checkout copy was made. `foreign-runtime.patch` records excluded
foreign WIP and **must not be applied** to reproduce this runtime.

All 436 inherited media pins match the prior verdict. The 435 manifest
members were also hashed independently before and after these boots.
`Doukutsu.exe` remains 1,478,656 bytes, SHA-256
`e02cc98f5914ec80abe2b6190cf158b889db08ae3fa3eb8074283495e8ad770b`.
No fetch, repack or media copy occurred. The existing recovery is
`node tools/fetch-candidate-corpus.js --id=cave-story`; original archive
`https://archive.org/download/CaveStory/dou_1006.zip`, recorded SHA-1
`6e0da3450bebba2e82169c926632622ac2e503b3`. Package/distribution gates stay open.

At EXE file offset 606645, original bytes `8d c5 8f 89 82 cc 93 b4 8c 41`
decode with the Shift-JIS/Windows-31J decoder to **最初の洞窟**, five characters
U+6700/U+521D/U+306E/U+6D1E/U+7A9F. `japanese-source-strings.json` also identifies
スタート地点 in the original stage table. No Windows pixel reference is claimed.

## Causal observations

`scope1/text-api-excerpt.log` and the complete gzip transcript retain actual
entry-time memory and API arguments. The title is drawn twice with
`TextOutA`, at `(112,2)` and `(112,0)`, count **10 bytes**, with the exact bytes
above; return address `0x0040cf32`. The count is appropriate for the ANSI API.
No `DrawTextA` call appears in this filtered runtime trace.

Actual `CreateFontA` requested height 20, width 10, weight 400, no italic,
DEFAULT_CHARSET (1), and an empty face name. `scope2/actual-font-state.json`
reads the actual font object and strike registry after door entry: ACP 1252;
font `0x410002` binds to the 20-pixel **MS Sans Serif** bitmap strike, charset
0, character range 32–255, default character 63. The transient TextOut DC had
already been released; its live font selection is established by the actual
font object's bound-strike pointer, not a surviving DC claim.

Pinned source explains both independent failures:

- `lib/apps.js` gives `cave_story` no Japanese ANSI page. CLI defaults to
  CP1252. `$cp_has_conversion_tables` in `src/10-helpers.wat` supports CP950
  only; `$text_decode_cp_for_dc` in `src/10f-gdi-dc.wat` therefore leaves these
  bytes on the historical byte-per-character path even if ACP is set to 932.
- The selected Western bitmap strike has no Japanese glyphs. Merely decoding
  to UTF-16 would choose its default glyph for all five title characters.
  The mounted font inventory has no Japanese locale substitute group.

The authored run-local `text-diagnostic.cjs` reaches three explicit failing
semantic checks: CP932 yields ten byte-valued codepoints instead of five;
the GDI decoder gate remains zero under ACP932; all five Unicode characters
map to the unavailable-glyph sentinel 65536. The fixture's empty-name
CreateFontW constructor uses the original numeric LOGFONT fields; the original
CreateFontA call itself is established by the runtime trace. ANSI extent is
64 under both pages; wide extent is 35 using default glyphs, which is **not**
a correct Japanese reference. `text-diagnostic.json` retains these facts.

No bounded correction was established that supplies both valid CP932
interpretation and Japanese glyphs while preserving other charset launches
and foreign ownership. A registration-only, decoder-only, byte-count or
DrawText tweak would not resolve the observed correctness gate. Remaining
work is a generic CP932 conversion/GDI path, locale-aware DEFAULT_CHARSET font
selection and a legally supplied Japanese font with demonstrated coverage,
followed by original-game verification. Exact Windows font/metric/pixel
equivalence needs a real Japanese Windows VM reference if required, never Wine.
Protected rejected actions **and parts**, foreign input/font/source WIP and
the separate published input-source marker failure remain untouched.

## Bounded original verification and focused checks

Both fresh scopes used Node 20.20.2, cooperative instances, 512 MiB/weight 1,
800×600 viewport, 100,000-block batches, explicit 20 ms batch clock, seed 42,
frozen stdin and the prior scope-2 route. Each actual step request grants at
most five batches and is acknowledged before the next request. Read-only
primary pixels are decoded at native 640×480 from this module's region map.

Each scope's five personally reviewed PNGs show Start Point at 2700, left bank
at 2762, door platform at 2865, First Cave after Down at 2971, then leftward
movement at 2984. Health stays 3. All five corresponding PNG pairs are
byte-identical across boots; the title remains garbled. Ten selected PNGs
total, no third original. Input dequeue/dispatch logs show balanced keys,
including Down release at 2870 and final Left release at 2983.

The controller regression and all 12 DBCS navigation checks pass. The existing
Big5 GDI test passes through pinned production WAT, covering ANSI/wide extents,
byte-indexed fit/dx, TextOut/ExtTextOut/DrawText, charset selection, invalid
counts and glyph-index exemption. The CP932 diagnostic exits 1 on its three
intended semantic failures; it is retained in the run, not installed as a
failing tracked test. No production code changed, so no full locked-build
pass or code publication is claimed.

Initial focused GDI attempts failed before semantic assertions: the fixture
artifact reader uses open/readSync and escaped the Git readFileSync boundary,
compiling foreign directory-error imports absent from pinned host imports.
Those receipts remain failed. `fixture-preload.cjs` instead uses the canonical
pinned compiler with the test's appended exports and render-helper's supported
prebuiltModule option; no production host callback is overridden. A later
diagnostic preflight used a nonexistent CreateFontA test export; that failure
also remains recorded before the corrected empty-name CreateFontW fixture.

## Custody, recovery and release gates

Both original games received normal QUIT ACK, exited 0 without signal or
tracked leaks, joined native children, drained both pipes to EOF, finished gzip
and fsynced logs. Before each route request, durable child exit/EOF latches,
native receipt and process state were checked. Detached keepers had PPID 1 and
their own process group/session. Admissions reread the latest Heroes owner
and admission/release evidence, fail closed on uncertainty, use finite
900-second queues, actual weighted global flocks, no preemption and a 1.53 GB
disk floor. Actual home free space remained above 1.5 GB.

The first separate watchdog called a nonexistent native-proc export and
produced no close receipt; its exit status was not retained. This is a custody
gap, not a passing independent watchdog claim. Native finite supervision and
the game's normal closure still have receipts. The replacement uses
processIdentity, fsynced startup readiness before admission, identity-bound
expiry and a checked exit/close receipt. Natural-exit and finite-expiry fake
targets pass; the second original's watchdog exited 0 without signaling.
Earlier UNKNOWN signal scopes retain their original status and endpoints.

The per-app preparation is
`scratch/perf-suite/cave_story/first-cave-text-correctness-20261207T1292/cave_story/recipe.json`.
`gates.cjs preparation` accepts it; measurement and release refuse it.
Text correctness, authentic current-module snapshot/WARP, strict full-memory,
all-mutable-global/all-instance/19-host-part endpoints, V8+SpiderMonkey replay,
quiet CPU receipts, browser/touch, audible playback and package/distribution
remain open. Historical capsules supply no current pass. CPU/FPS and box
ID/state/expiry/create/delete/stop receipt are all null.

Run-local recovery records the exact Git commit, excluded binary diff, owned
new-file patches, module/region/media hashes, literal argv, ACKs and native
receipts. Git is the source archive. `result.json` is written last after
publication and cleanup, then ownership is released and this worker stops.
