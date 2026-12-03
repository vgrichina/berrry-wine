# Original Civ II: why word command 00d0 selects nothing

**The observed rejection agrees with the original command constants.** The
25-entry scan compares the unchanged word `00d0` against CS word keys, none
of which equals it. Its fallback subtracts `00a1`, producing `002f`, above
the unsigned maximum `0026`. No direction is selected; initialized `SI=ffff`
therefore takes the signed-negative epilogue. This explains the established
[positive continuation](civ2-win16-positive-command-turn-transition-20261203.md)
without identifying an emulator defect or proving a turn release.

This is CPU-light static emulator compatibility analysis of guest command
handling, not security work or capture of real input. Evidence:
`scratch/runs/20261203-civ2-win16-command-selection-table-static/`.
No emulator/game/browser, build, replay, benchmark, download, guest write,
forced call, alternate input, Windows/Wine reference or worker was used.
Original segment numbers are decimal; offsets and command values are hex.

## Exact scan and constants

Original `CIV2.EXE` is 1,741,824 bytes, SHA-256
`c5fce7d293d7825e6f9c5a96ee9c5bb4c7f5428646af037f15cdbdc56268e54f`,
read from `test/binaries/candidates/civilization-2-win16/cd/CIV2/CIV2.EXE`.
This verifies local original identity, not external authenticity; MGE is excluded.
Original segment 11 file base is `23c00`.

```text
11:1b8f  8b 7e 06 be ff ff       DI=[SS:BP+6]; SI=ffff
11:1c39  89 7e fa                [SS:BP-6]=DI
11:1c3c  b9 19 00 bb 1d 20       CX=25; BX=201d
11:1c42  2e 8b 07 3b 46 fa       AX=CS:[BX]; compare AX,[SS:BP-6]
11:1c48  74 08                   equal -> 1c52
11:1c4a  83 c3 02 e2 f3          BX+=2; LOOP 1c42
11:1c4f  e9 1e 02                exhausted -> 1e70
11:1c52  2e ff 67 32             matched -> near CS:[BX+32]
```

This is **two parallel arrays**, not 25 interleaved records: 25 little-endian
16-bit keys at `11:201d..204e` (file `25c1d..25c4e`), then 25 near target
words at `11:204f..2080`. Logical row i is `(key[i], target[i])`, four bytes
total across the arrays. The displacement `32` is hex = 50 bytes.

| Key(s), in original array order | Corresponding original segment 11 target(s) |
| --- | --- |
| `00b0 00b1 00b2 00b3 00b4 00b5` | `1d83 1d96 1da9 1dbc 1dcf 1de2` |
| `00b6 00b7 00b8 00ba 00bb 00d2` | `1df4 1e3a 1e06 1e4c 1e5e 1c56` |
| `0245 0247 024b 024c 024f 0250` | `1c7b 1ceb 1c6b 1cac 1c73 1c99` |
| `0251 0252 0253 0254 0258 025a 0354` | `1c8e 1c83 1ca1 1d4d 1cb4 1cc2 1d4d` |

All 25 AX values in the existing small callback trace match these original
keys in order, while low DI remains `00d0`. Thus this run supplies an original
byte explanation for the prior dynamic exhaustion, not a new execution claim.
`00d2` is present; its neighboring numeric value does not make `00d0` an alias.
There is no argument truncation, subtraction or modifier stripping in this scan.

At `11:1e75`, `test byte 78:8b69,80` gates a second 17-key CS table at
`1fd9` with targets at `1ffb`; the prior trace takes its zero branch straight
to `1f18`. That table also excludes `00d0`. The earlier 8-key conditional
table at `2081`/`2091` excludes it too. Full data rows, without semantic
names guessed for their callees, are in `decoded-tables.json`.

```text
11:1f18  8b df 81 eb a1 00       BX=DI-00a1 (16-bit)
11:1f1e  83 fb 26 77 2e          unsigned BX>0026 -> 1f51
11:1f25  2e ff a7 8b 1f          otherwise use 39-word CS direction table
11:1f51  0b f6 7c 2c             signed SI<0 -> 1f81
```

For `00d0`, `BX=002f`; the table at `1f8b` is never indexed. The subsequent
nonnegative-SI dispatch to `11:13cf` or `39:0e20` is therefore bypassed.
No helper-return or selector/object proof was repeated.

## Representations, release mapping and missing runtime boundary

The directly preceding original conversion is `64:6eb7`: mask wParam to
8 bits, double it, load word `154:0054+index`, then conditionally OR `0200`
for Control and `0100` for Shift through USER ordinal 106. The relocation at
`64:6ecc` identifies segment **154**, not the window-object data segment.
Original `154:006e` (file `19a86e`) contains `d0 00`: Return's keydown token
is `00d0` before modifiers. `64:7518/7526` stores and pushes that word for
the already established callback. Its actual argument `00d0` is positive
runtime evidence; individual table/modifier reads were not sampled.

The executable CS arrays are fixed file data, with no relocation sites in
the decoded `1f8b..20a0` span. The initialized data-segment key map is also
present in the EXE (segment 154 has no relocations), **not a zero-filled or
missing runtime-populated table**. Neither statement proves all loaded bytes
were immutable: no complete live-table dump was taken, and data segments can
change. Other runtime state/tables, including byte classification used by
`11:18d7` at `157:590b+character`, were not sampled here.

The byte release mapping remains distinct: original `64:7547` zero-extends
wParam's low byte and `64:7562` calls P+39 with it. For ordinary character
`000d`, that supplies byte `0d`, not word token `00d0`. The installed byte
callback `11:17ef` can pass its byte (zero-extended at `1ac0..1ac7`) into
`11:143e`; with `92:0004=0`, byte `0d` and `78:8b6c&1`, the latter clears
`78:90dc` at `147a`. The existing gate `95:0074` and intervening byte-handler
control flow still apply. This is a conditional original-byte mapping, not
proof of a delivered character, completed byte callback, or completed turn.
No word-table entry discovered here maps `00d0` to that release store.

**Smallest next ordinary runtime discriminator:** on a separately authorized
ordinary end-turn transaction, record whether the original window procedure
receives `(HWND,0102,000d,lParam)` and actually reaches its P+39 call with
argument `000d`, then `11:17ef` entry. If positive, follow that same invocation
to `11:1ac7`/`11:143e`, sampling the gates and byte argument, and the `147a`
store. Resolve selectors in that instance. This adds the missing character
handoff boundary; another word-callback/helper trace is unnecessary. No new
input variant, synthetic message, retry or patch is prescribed. A zero probe
count alone cannot establish absence; no message-to-command source audit or
Windows behavior inference is justified by rejection of `00d0` alone.

## Validation and limits

`node scratch/runs/20261203-civ2-win16-command-selection-table-static/inspect.cjs`
passes 17 exact instruction-byte assertions, original size/hash, Return map
word, relocation target, all three table exclusions and all 25 retained scan
comparisons. Bounded annotated excerpts, decoded arrays, read pins and Git
identity/diff are retained. The owned note is the only tracked change; no
tracked tests import scratch and no code commit/build is needed. The initial
exploratory disassembler call interpreted its limit as an instruction count;
its overlong output was discarded and retained excerpts explicitly stop at
exclusive byte bounds. No broad decoder change or binary mutation occurred.

Turn completion, cause of the missing byte handoff, complete live table state,
callback lifetime and Windows reference behavior remain UNKNOWN. Evidence
metadata is sealed last as `result.json`. No box exists: ID, state, expiry,
creation/deletion times and stop receipt are null. No runtime processes or
emulator slots were acquired.
