# Cave Story capture reader: existing fallback candidate

The existing Node bank-comparison fallback passes an authored functional
comparison against the current SIMD multi-memory reader. **No performance
or full-size game capture was measured.** This is a candidate for the exact
observer cost blocking Cave Story, Captain Claw and LF2, not a demonstrated
cost remedy or permission to admit their full captures.

Evidence: `scratch/runs/P2-cave-reader-bank-fallback-proof-20261223/`.
`proof.cjs` is the recovery script; `proof-result.json` retains its raw result,
and `execution.json` records the actual bounded tool join. No tracked code,
guest module, game state, clock, output cap or capture policy changed.

## Why inspect this path

The [complete LF2 census](lf2-cost-terminal-reservation-20261223.md) attributes
105.540 seconds to `reader/coverageScan` and 90.572 seconds to
`reader/crossHex`, out of 198.058 reader seconds. These are capture diagnostic
times on the shared host; nested phase totals must not be added, and they are
not final CPU or game-speed figures.

`tools/perf-full-state-blocks.cjs` already has an exact fallback when its tiny
SIMD multi-memory helper cannot be validated. It visits every 64 KiB bank.
An unchanged bank is fully compared; a changed bank is copied in full and
hashed, including bytes after the first difference. No dirty-page hint or
cached guest assertion selects which banks are examined. Whether the native
Buffer operations improve actual capture cost is **unknown**.

## Authored correctness result

Node 24.18.1 compared the actual current factories over 16 MiB of shared
memory, 256 banks. The SIMD helper was genuinely validated. The fallback was
selected only in an isolated VM's WebAssembly facade, never by altering the
production engine or a game invocation.

Eight cases cover initial zeros; the first and last byte of every bank;
unchanged crossings; unaligned Buffer writes and suffix changes; Uint32Array
aliases; complete restoration to zero; the final memory byte after that
restoration; and unannounced raw aliases without coverage priming.
Every bank's bytes and both whole-memory and versioned block-root digests
match an independent full reference. Prior bank buffers remain immutable,
and pointer identity changes exactly when bank contents change. Both flat
and block crossing modes retain the one-use coverage handshake. Memory
growth is refused. A mutation that skips the final bank is detected.

The proof ran with a 30-second process bound and the heavy lock after checking
more than 3.5 GB available RAM and 6 GB free disk. Actual tool session 15080
joined 0. No emulator/game, extra model or benchmark box started. This does
not establish 512 MiB behavior, resource suitability, a speedup, admission,
an ORIGINAL/RECORD pair or a perf entry.

## Required next step

A same-author implementation task may expose an explicit, authenticated Node
backend choice rather than falsifying validation in a production run. It must
preserve every byte, zero bank, alias write, immutable coverage bank, digest,
global, HOST/META field and failure/lifecycle rule. Meaningful regressions,
the normal physical locked FULL, own-path commit and immediate pull/push
precede an affected full-size diagnostic. Native replay/engine identities and
required V8/SpiderMonkey evidence remain intact. Only a complete actual cost
result may inform the unchanged capture bounds; no partial timing, shortened
production window, relaxed active100 gate or full-capture retry is implied.
