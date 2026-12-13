# Daytona watched-write investigation, 2026-12-13 (4876)

The requested current-original reproduction and first driving response remain
unverified: this checkout has **zero files** under
`test/binaries/win98-games-a-d/DaytonaUSA Deluxe-SWonly/`; only empty directories
remain. Missing media is not an emulator regression. No original was launched,
no input was sent, and no engine fix was made.

The December 10 corpus sweep records an unaligned-access trap in
`page_watch_write_one <- gs32 <- th_unary_m32`. It ran elsewhere on
`9ccede020`; its game log and module are absent here. That historical report
does not prove a fault on today's source, nor do the authored successes below
prove that somebody fixed it.

## Exact original closure needed

The authoritative registry entry is `daytona_usa_deluxe_demo` in `lib/apps.js`.
It requires the original `GAME/DAYTONA USA Deluxe Demo WWW.exe`,
`ddse.dll`, `dpctrl.dll`, `DXERROR.dll`, `Resource.dll`, `WINCPUID.DLL`, and
`GAME/.wine-assembly-browser.json` with every file it lists. The manifest
generator flattens `DOC/English` alongside `GAME`, including required
`thanks.txt`; preserve the complete `Resource/` tree. All these files and the
manifest are absent, so even the exact resource-name/hash closure cannot be
enumerated locally. A laptop-sync request naming these paths was posted on
the messageboard at 08:00:43 UTC. No retail package or substitute was used;
the site catalog's retail archive link does not establish this demo's bytes.

## Authored compatibility check

Evidence: `scratch/runs/daytona-unaligned-watch-driving-20261213T4876/`.
The run-only `authored-watch.cjs` creates an import-free PE with
`tools/snapshot-harness-fixtures.js`, validates `checkLoadPeEntry(e.load_pe(n))`,
and executes authored x86 through the production decoder and interpreter.
It does not replace guest stores with direct calls to the watcher.

All **3,584 cases passed** under Node **v24.18.1**:

- Actual initialized TIDs 1–16, with separate instances sharing one memory.
- DWORD INC, NEG and NOT at offsets 1, 2, 3, 4093–4097; byte INC at
  offsets 1, 3, 4095 and 4096.
- Direct backing and deliberately noncontiguous adjacent sparse guest pages.
- Neither, either, or both pages watched, checking exact written bytes and
  surrounding guards, bounded RET/stack cleanup, changed generations only
  for touched watched pages, aligned metadata cells and 64-bit counters,
  balanced references, and no generation traffic after release.
- The watcher poison flag remained zero throughout. No watcher, atomic,
  memory authority, CPU, clock, optimizer or renderer changes were made.

The first authored scope exited 1 before the matrix: its harness expected
`test_virtual_map_commit` to return 1, whereas it returns the allocated guest
address. The executed initial helper/log are retained. Correcting that
assertion produced the passing run; this was not an emulator RED/GREEN.
There is no source reversion result because there was no engine change.

## Build identity and limits

Tested module SHA-256:
`76018fbe64569f4286b8b2fb3a1b1be5b21761a5f7eb58ceabd3f8eea5bae40a`.
The copied compiler facts match that artifact and all **160** current source
input hashes. Recovery is recorded Git commit plus `source.diff`, compiler
facts, and retained module/unique authored input; no source tree was copied.
This shared build includes PlacementAuthority4872's unrelated uncommitted
getter work, recorded without editing it. The watcher and scalar-memory source
hashes independently match published main. It is not a clean-main original
qualification.

`tools/check-load-pe-callers.js` passed. This is a documentation-only change;
no fresh full-build or CI success is claimed. Native supervisor receipts retain
the authored scope exits, sampled tracked PID closure and disk guard. There
was no browser/host launch, so ordinary host Stop/memory/render/audio ACKs are
not applicable; these authored Node scopes end by process exit. No Boat box
was created (ID, state, expiry and stop receipt are null).

The next original run needs the exact manifest closure first. Then reproduce
at current defaults before changing the engine. After a cause fix, use the
ordinary screen-confirmed Enter route only through Car Settings/race grid;
never Enter while loading/racing. At a neutral actual race, one X pulse of
at most 1000 ms, release/all-up, and speed HUD plus fixed track landmark
displacement remain required. None of that gameplay evidence exists in this
run.
