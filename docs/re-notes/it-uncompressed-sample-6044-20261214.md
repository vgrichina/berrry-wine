# Signed 8-bit mono uncompressed IT samples (6044, 2026-12-14)

`lib/it-sample-decoder.js` now admits present signed 8-bit mono samples with
compression flag clear and conversion byte exactly 1. This is emulator audio
compatibility, exercised with authored synthetic modules only. There was no
original game, Pocket Tanks, listening, browser or Windows run. No full-player,
original Impulse Tracker or historical proprietary BASS parity is claimed.

## Format and extent contract

Jeffrey Lim's [ITTECH.TXT](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT)
defines IMPS flags at +18: present bit0, 16-bit bit1, stereo bit2, compression
bit3. Conversion +46 bit0 selects signed data; length +48 counts sample frames;
+72 is the absolute file offset. With bits1..3 clear and conversion 1, each
frame is one signed byte: exactly `length` bytes starting at that pointer.
There is no compressed length word, delta accumulation or padding to consume.
The existing native `Int8Array` mixer contract already accepts this format.

Parsing was checked before implementation against these pinned sources:

| Reference | Revision | SHA-256 | License |
| --- | --- | --- | --- |
| ITTECH.TXT.md | retrieved 2026-12-14 | `ce0155513debc71454353e0a4ec82a23dccf2e3e4446ddabad6edce3f026b289` | Jeffrey Lim format documentation |
| [it2play loaders/it.c](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/loaders/it.c) | `4ff2781db8e782a47625f676ab5df62e39367278` | `ddbdb90d4a44e9d51c1bbc547589ebd5f1818402f5d504a6bfda0e88de592aa7` | BSD-3-Clause |
| [libxmp it_load.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/loaders/it_load.c) | `5c63c2f7809dc6f17342df738a3dde5ca65221c9` | `fc46f030a2d1457db5afe0507a45462936e6931a4bb5ffafaa6bf921effff14a` | MIT |
| [libxmp sample.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/loaders/sample.c) | same | `0ce9f29c30d7c8c06c2a147a6b7c54896139de22acad9628e0ab9feaf7dd68a1` | MIT |

it2play's sample-header reads and data loop (lines263..374) seek separately for
each sample, read `Length` bytes for raw data, and apply unsigned conversion
only if conversion bit0 is clear. libxmp's IT loader likewise seeks per sample,
sets unsigned conversion only for unsigned input and calls its ordinary sample
loader when compression is clear. No reference algorithm was ported.
Reference source and license bytes with SHA/lengths are in `references.json`
in the run. `reference-proof.cjs` checks those pins and the source statements,
then independently reads literal format offsets and signed bytes via
`Buffer.readInt8`: 21 modules/13083 frames including every possible byte and
page-boundary pointers. This is primary-format literal proof, not execution of
a compiled reference loader. Unlike libxmp's forgiving truncation/loop repair,
our existing strict rejection policy remains in place.

A raw extent is checked against the entire private input and every protected
structure before any PCM allocation. Arithmetic uses subtraction-based range
checks on safe integers; u32 lengths/pointers cannot wrap an extent. Table,
per-sample/aggregate frame, input and remaining-work ceilings are checked before
PCM allocation. Aggregate output stays one byte per frame, at most16MiB; each
sample stays at most4Mi frames, with all existing hard caps unchanged. A raw
copy costs one work unit/frame, charged before its allocation. The fixed
pointer/header ceilings bound structural comparisons; copying is linear.

Independent data pointers may alias, including interior raw starts: the primary
loader's separate seek/read has no next-data-pointer delimiter for raw data.
Each decoded output owns a separate private buffer. A raw extent may contain
another stream's start (including an equal-start compressed stream), provided
it crosses no protected structure. The compressed path retains its existing
next-structure/data-pointer bounds; an interior pointer can therefore still
truncate a compressed stream. This deliberately does not relax compressed
parsing. Structures may not overlap; raw data may end exactly at a structure's
start but may not intersect it.

Existing present/absent, enabled loop/sustain range, disabled coordinates and
bidirectional metadata validation is unchanged. Absent flags and valid empty
samples allocate no nonempty PCM and dereference no sample-data pointer.
Unsigned, delta, IT215, 16-bit, stereo and other conversion bytes still fail
fast. Compatible version0x215 with conversion1 remains admitted, as before.

## Output and integration

The sample/result schema is unchanged. Raw samples are identified by existing
`compressed:false`; `pcm` is a private native `Int8Array`, `frames=length`,
`bytesRead=length`, `endOffset=dataOffset+length`, and `blocks=[]` because no
compression blocks exist. Empty/absent output metadata remains as before.
All compressed decoding code, work accounting and metadata remain unchanged.
The old decoder test's raw-format refusal was replaced only with raw16/stereo
refusals; its literal compressed vectors and nine mutants remain intact.

No renderer, mixer, voice-state/effects or BASS production code was edited.
Those files and peer6040's tests are imported as consumers, with exact versions
pinned in each native scope and immutable final-gate source checks. Active6040
owns SAx;6044 does not qualify or change its semantics. The first broad gate
encountered the peer's in-progress6040 test failure and stopped; its log is
retained and final validation uses the corrected stable peer versions.

## Verification and evidence

Run: `scratch/runs/it-uncompressed-sample-20261214T6044/` (ignored).
Tracked tests never read it. The new CC0 fixture writes actual raw bytes,
headers, pointers and loop markers, independently of the literal table writer;
compressed controls encode the same known nonperiodic PCM into valid IT214.
The suite compares all decoded bytes and exact stereo PCM, events, cursors,
NNA/envelopes, pitch-pan separation, random volume/pan, random sample vibrato,
pan/O/V/W state, normal/sustain/bidirectional release, physical ends and current
lifecycles. It covers mixed raw/compressed tables, uneven/zero chunks, reset,
stop/restart, repeat and player frontier reconstruction (seek).

Literal tests cover0/1/odd/page lengths, sliced input and guard bytes, all256
values, both signed extrema and zero, empty/absent headers, malformed offsets,
truncation/end overflow, structures/messages, aliases, format refusals, shared
input/private-copy rules, exact work limits, maximum frames/total output and
preallocation rejection. Ten decoder mutants must be RED: admission, sign,
offset, length, fake block prefix, buffer byteOffset, alias, work, extent and
incorrect next-pointer delimiting.

`causal.json` records actual file reversion of precisely the owned decoder
change: the same retained `saved-raw.it` becomes `UNSUPPORTED` and the semantic
suite becomes RED; the candidate source SHA and PCM SHA are restored exactly.
The same retained compressed module has identical complete decoded schema,
PCM, block metadata, work and status under old and new decoders.

The checked-PE public BASS gate exercises real x86 imports, memory/file ranges,
submitted PCM equal to the compressed encoding, private input retention,
restart, audio snapshot continuation, stop/free, ramp OFF/ON. Existing compressed
public BASS and focused stream/worklet/mixer/ramp/caller checks are also required.
Final validation, commit/publication outcome and source/module hashes are
recorded in `result.json`, written last after the SHA/length manifest. No CI,
performance, Windows or browser result is inferred. No remote box was created;
box ID/state/expiry/create/delete/stop receipt/watchdog are all null.

Final closed gate: all24 existing IT suites plus6044, four focused stream/
worklet/mixer/caller checks (29 test commands), and ramp DSP/renderer checks
passed. Node24.18.1 PATH with the required flocked build passed. Public BASS
used retained module SHA `03c8064e52a49fa96a939825ea9cbfafcf31c344cc96c06c1bf0639314babf8a`
(2842262 bytes). The accepted closed gate uses peer6040's declared stable
versions: effects `5f5b1a2152220acdaa683c1a55ee0240bdfbb2c7b284303cabde1025e0430113`,
6040 test `719fb7159b37d3aea9883a413422b994450337cf05234e8ec2d54211abfeb659`,
and migrated6032 test `e334750da2a9d7c3fd76435210c89134d2396eb739a79ab90d820f68c37eb8e0`.
Before/after pins matched for every input in the accepted focused/public gates.
The earlier provisional gate ran all tests successfully but correctly failed
its source-immutability assertion while the peer finished its test; it is not
used for acceptance. The initial malformed test fixtures and policy-checker
bookkeeping assertion are retained in `first-failures.json` and scope logs.
All23 retained Win98 oracle files and physical zzz1a/zzz2 policy pins match.
