# BASS_MUSIC_NONINTER admission (6204, 2026-12-14)

This emulator audio/API change admits explicit NONINTER through the existing
nearest HMUSIC path. The default remains nearest under the established emulator
policy. LOOP (4), normal RAMP (0x200), finite work/repeat limits, input ownership,
PCM scaling and error behavior retain their existing implementation. The optional
JavaScript renderer/mixer `interpolation: 'linear'` API remains separate.

## ABI and primary evidence, pinned before admission

The official [MusicLoad documentation](https://www.un4seen.com/doc/bass/BASS_MusicLoad.html)
defines NONINTER as non-interpolated sample mixing. This task does not adopt
the proprietary player's documented default quality or promise its PCM parity.
Official SDK headers were downloaded and hashed before editing either mask:

| Official distribution | Header SHA-256 | NONINTER | MusicLoad ABI |
| --- | --- | --- | --- |
| [1.8a](https://www.un4seen.com/files/bass18.zip) | `3edcebfc8231f9ed5babc9e317cf45ecced5ef8d543396baa27cd272d97e9278` | 0x4000 | BOOL, pointer, DWORD offset, length, flags |
| [2.3](https://www.un4seen.com/files/bass23.zip) | `c3eb49fd64728795c81b696507f2ff387d9b11fd1e691ff0f9672a15393010b2` | 0x10000 | BOOL, pointer, DWORD offset, length, flags, frequency |
| [2.4](https://www.un4seen.com/files/bass24.zip) | `deb66f150ceada5370a13c9b96879105b9237f1bc5bf5f2f01b77eaecb524b78` | 0x10000 | file type, pointer, QWORD offset, length, flags, frequency |

The existing registered MusicLoad import has seven x86 argument words: two
for its QWORD offset, followed by length, flags and frequency. The checked-PE
fixture and WAT handler agree on those stack positions and 32-byte stdcall
cleanup including the return address. That is the 2.4 shape, not the five-word
1.8 shape. The official [history](https://www.un4seen.com/doc/bass/bass.html)
records the 2.0 flag rearrangement and 2.4 adoption of 64-bit file positioning.
The 1.8 header instead assigns 0x10000 to FLOAT and 1 to normal RAMP. Those
values must not be transplanted into this registered import. Neither the current
API table nor its retained test fixture registers BASS_GetVersion; no version
return value was observed or invented, and none is added here. The exact
existing ABI, rather than a guessed DLL version, selects this flag namespace.

The run retains original header/history bytes, URLs, archive SHA/length and
extracted-file SHA/length in references.json. No reference DLL is executed.

## Narrow implementation

The JavaScript create mask becomes 0x10204; WAT's complement becomes -66053.
WAT still validates before allocating guest temporary buffers, forwards the
original admitted flags, and uses the existing host load/error path. The host
creates its private renderer before publishing a handle. No forwarding or
rollback change is needed. The existing private record already retains loop
and ramp; nearest is the renderer default on create and every reconstruction.
NONINTER therefore needs no new record field, snapshot schema or restart flag.

All other bits remain unsupported, including 1.8's distinct 0x4000 NONINTER
value in this ABI. SINC, sensitive ramps, calculation/seek/reset/decode/FX and
unknown adjacent/reserved/high bits still fail with BASS error20. JavaScript
also rejects nonintegers, negative and out-of-DWORD values. Only the obsolete
0x10000-negative ramp fixture is replaced, using still-unsupported SINC.

## Validation and limits

`node test/test-bass-music-noninter-6204.cjs` uses authored synthetic modules.
Its literal eight-row flag table checks NONINTER x LOOP x RAMP independently
of production masks. Complete private records, all renderer state/events/RNG,
all PCM bytes, input copying, live-frontier reconstruction, reset and dispose
are compared with nearest controls. Q and SD use independent literal PCM
oracles across 22 formats with ramp off/on; NNA, SE/S6, loop ceilings, C00,
tails and zero drain are covered. Browser UMD loads all nine IT libraries.
Nine meaningful JavaScript mutations cover the wrong bit, broad admission,
loop/ramp loss, crossed loop/ramp bits, default-linear leakage, retained caller
input and a half-allocated handle. Two additional compiled WAT mutations reject
the documented bit or discard flags before forwarding; both fail the public suite.

The exported public suite uses the existing checked-PE loader, actual WAT
imports and TIDs1..16. It checks all eight combinations, memory/file inputs
destroyed before play, every submitted literal PCM byte, restart, atomic
unknown-flag failures, error reset, stale handles, C00 drain, a snapshot with
pending SD and live NNA, and stop/free. This is native-Wasm API coverage;
there is no production Worker consumer for the optional JS linear option.

Historical comparisons independently load all nine dependencies from local
6f68783e61dc92caace45a8374e514c5be4055d7 in memory. No state field is excluded.
Actual whole-owned-hunk reversion uses the same saved authored module and checked PE: old
admission must return error20 without a handle/output; exact source restoration
must load and reproduce every literal nearest byte. Final gates and receipts
are recorded in `scratch/runs/bass-music-noninter-20261214T6204/result.json`,
written last, alongside the SHA-length manifest and first failures.

All 47 current IT commands plus the new NONINTER command passed. The final
public regression sweep, caller checks and standard flocked build
passed at the CLOSED source pins. The retained standard module is 2,843,743
bytes, SHA-256 `0aec72ddb42358d24396336abb225b69e9bec55e244cfe8064c62b80dcb4fd82`;
all 160 compiler input hashes matched. Its nine noncustom sections match the
whole-hunk-restored module; the standard build additionally stamps a layout
custom section. Initial fixture-authoring failures and the initial mistaken
whole-module byte-equality expectation are retained, not counted as passes.

No original game, listening, Wine, real Windows, CI, performance, deployment,
full-player or proprietary BASS equivalence is claimed. Shared compiler inputs
are recorded without claiming a clean module. Prior UNKNOWNs, parked work,
rejected continuations and their exact cleanup paths are untouched. No box is
created: box id/state/expiry/create/delete/stop receipt/watchdog are all null.
