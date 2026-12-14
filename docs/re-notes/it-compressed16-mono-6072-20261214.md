# Signed16 mono IT214 compression (6072, 2026-12-14)

The bounded sample decoder admits signed16 mono IT2.14 single-delta compressed
sample data (IMPS flags11, conversion exactly1). Decoded PCM is a private
Int16Array with Length elements, two bytes per frame. The existing16-bit mixer,
renderer and public BASS transport consume it without downconversion. Stereo,
IT215/double delta, unsigned and all other conversions remain UNSUPPORTED.
Compatible version0x215 with conversion1 retains the existing single-delta
interpretation. This is emulator audio compatibility using synthetic modules;
no original game, Pocket Tanks, listening, browser, Wine or Windows runs, and
no historical proprietary BASS/full-player parity claim.

## Primary references inspected before implementation

| Source | Revision | SHA256 | License |
| --- | --- | --- | --- |
| [ITTECH.TXT](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT) | retrieved2026-12-14 | ce0155513debc71454353e0a4ec82a23dccf2e3e4446ddabad6edce3f026b289 | Jeffrey Lim format documentation |
| [libxmp itsex.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/loaders/itsex.c) |5c63c2f7809dc6f17342df738a3dde5ca65221c9 |c47190372247b4ac725cb91580a98f7c67e2c647bddf799eb2df95c81392d182 |Public domain, Olivier Lapicque; buffered stream rewrite Alice Rowan2023–2024 |
| [it2play loaders/it.c](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/loaders/it.c) |4ff2781db8e782a47625f676ab5df62e39367278 |ddbdb90d4a44e9d51c1bbc547589ebd5f1818402f5d504a6bfda0e88de592aa7 |BSD3; complete license retained, SHAb40a9de721a773d5ec4673da310e44d6d3ca3ca7941ebe6ab6f185d3c5f9ba3b |

ITTECH defines flags, conversion, frame lengths, loops and absolute byte
pointers. libxmp itsex_decompress16 and it2play Decompress16BitData independently
confirm width17 initially; width1..6 midpoint marker plus four selector bits;
width7..16 the16 reserved values beginning at2^(width-1)-8; width17 bit16
control selecting the low byte plus1. Selectors in the first two modes skip
the current width. Data sign-extends at min(width,16), then one accumulator
wraps to signed16. Width and accumulator reset after each0x4000 frames.
The little-endian length word owns the whole payload, including final padding,
even when only a partial last block is requested.

Reference-only native compilation removes only itsex.c's three project
includes and adds bounded file IO/type/ABI shims. Its compression algorithm
is unchanged; clang arguments/version, translation/executable/source hashes,
input hashes and full-output hashes are recorded in references.json.297
independent vectors match every byte: all65536 words, every distinct from/to
width, signed reserved-interval boundaries, high17-bit control masking,
padding, partial lengths and multi-block reset. An IT215 reference control
produces different PCM. No reference player or reference code is a production
dependency. Production decoding is independently written JavaScript.

## Bounds and integration

The existing compressed8 implementation is untouched. A separate16-bit path
avoids changing its schema, bit accounting or block metadata. The standalone
helper selects16 bits only with options.bits=16; its default stays8.16-bit
results use the same fields: pcm, frames, endOffset, bytesRead, blocks and work.
No host-endian reinterpretation occurs: input bits and block words are read
explicitly, and the typed PCM array stores numeric signed values.

All formats, aggregate frame and byte ceilings and work lower bounds are
checked before PCM allocation. Every compressed16 block's complete declared
extent is checked before any sample output allocation, including later
samples, pointer delimiters and protected structures. Header preflight is
bounded by the hard sample/frame ceilings. Empty blocks reject; truncated
headers/payloads reject; bit reads cannot borrow from another block. Repeated
nonproducing markers consume the same bit-work budget as sample-producing
tokens. A16-bit output charges2*frames copy units before allocation, then16
units per length word and one unit per consumed bit. Padding is range-checked
but not decoded. Caps are4Mi frames/8Mi bytes per sample and16Mi frames/32Mi
bytes aggregate; callers can only lower them. Aliased sample pointers decode
independently into private arrays, while interior starts delimit preceding
compressed data as before. Shared inputs refuse until privately copied.

One actual integration gap was found: the mixer still explicitly refused
compressed16 despite receiving coherent signed16 PCM. Only that refusal line
was removed; PCM type/length, private-copy, flags/compression/conversion,
frame/byte ceilings and32768 normalization remain. Renderer, BASS, state,
effects and sequencer production files were not edited by6072. Peer6068
arpeggio is separately owned and final gates pin its closed inputs.

## Validation and limits

Run: scratch/runs/it-compressed16-mono-20261214T6072/ (ignored). Tracked tests
read no retained runs. The authored token packer only writes supplied literal
bit counts/values; it does not share decoder width parsing. Tests exercise
all65536 output words, width changes, invalid widths, truncated selectors and
refills, empty/long control chains, whole-payload padding, block resets,
maximum partial/full frames, odd sliced inputs, aliases/pointer boundaries,
private copies, shared-input refusal and exact sample/aggregate caps. Four
independent4Mi-frame outputs plus mixer copies prove32Mi decoded bytes;
a fifth sample and lowered byte/frame budgets refuse.

Twelve corruptions must be RED: admission, sign, width threshold,17-bit
control,16-bit wrap, accumulator reset, double delta, cross-block refill,
work, decoded-byte cap, block-frame count and selector size. Actual reversion
of precisely the owned decoder diff makes the SAME saved compressed16 module
UNSUPPORTED and its semantic suite RED. Finally restoration proves exact
source SHA and PCM SHA. The same saved raw8/compressed8 inputs retain complete
schema/PCM/work/block metadata under baseline and candidate.288 additional
baseline comparisons cover bytewise stereo Float32 PCM, complete events,
cursors/state/RNG, mixed raw/compressed8, ramp, NNA and reset.

The same known non8-representable signed waveform is authored as raw16 and
compressed16. Decoder/render tests compare exact stereo PCM and full state
through normal/sustain/bidirectional loops, release/end, differing C5 speeds,
O/SA frame offsets, pan/surround, PPS, RV, random vibrato, V/W, S00 and NNA.
One versus uneven chunks, zero requests, stop/reset/restart/repeat and player
frontier reconstruction are deterministic; reset epochs are compared between
synchronized raw/compressed players. A separate4096-frame check requires live
foreground/background NNA voices before matching997 continuation frames and
state with a reconstructed player, ramp OFF/ON.

Real checked PE public BASS exercises compressed16 memory/file loading,
privately retained input, submitted PCM, live-NNA audio snapshot continuation,
restart, stop/free, literal low bits/endpoints and finite C00 queue drain,
with ramp OFF/ON. Existing raw16/raw8/compressed8 and public BASS stream/ramp/
TID/shared/nonaffine/instance-isolation regressions remain required. Five old
negative fixtures now use still-unsupported stereo formats instead of the
newly admitted compressed16 format; the raw16 admission mutation anchor moves
to the new equivalent predicate. No other old test behavior changes.

First failures are preserved: the real mixer guard, a reset-epoch fixture
mistake, a mutation scope ending SIGKILL with unknown cause (both EOFs and all
tracked processes retired), and a run-local peer-pin array/object adapter
mistake. A fresh bounded exhaustive comparison avoids generating large array
diagnostics and passes all12RED. No cause is inferred for the SIGKILL.
Final checked results, source/module provenance, local commit/publication
outcome, native closure receipts and SHA-length manifest are recorded in
result.json written last. No CI/performance/browser/Windows result is inferred.
No remote box was created: box ID/state/expiry/create/delete/stop receipt and
watchdog are all null. All parked/frozen/rejected scopes,23 Win98 oracles,
physical zzz1a/zzz2 and foreign WIP are preserved.

Final gates passed all29 IT suites (the prior27 plus6068 and6072), four
stream/worklet/mixer/LoadPE caller checks, and ramp DSP/renderer checks, with
all relevant source/test pins unchanged before and after. Both Node24 PATH
flocked builds passed; retained module SHA03c8064e52a49fa96a939825ea9cbfafcf31c344cc96c06c1bf0639314babf8a,
2842262 bytes, equals the final build. Compiler facts retain shared-tree WIP
provenance without claiming a clean module. Final public checks additionally
passed raw16, peer6068 Jxx and peer6052 S00 together with the compressed16 and
existing complete public BASS regressions. The final gate's full source/test
hashes remained immutable throughout both focused and public execution.

Closed peer effects0a0f93371e9e4a1ff1fe47028d01ab622611b6802b44e961298c80e3bbbacf4b,
state7c6d456a06bc8511668904dc8f4a2d1d86e7f7604c2ded8358b5ef465efe7dc6,
sequencere9f649cd0d17c0a2946e457fdc63d217f6885ad1aeb209c04b610a2ad8cbcf2b
and6068 test71e2769fdab651f75eccfc97f1f242fdb8909b425c143a39250d932949ae58ca
are pinned in peer-closed-final.json. None was edited by6072.
