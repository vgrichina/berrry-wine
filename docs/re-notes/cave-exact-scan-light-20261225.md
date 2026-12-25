# Cave Story: grouped exact fallback comparisons

The maintained `node-whole-shadow` reader now groups its mismatch fallback
comparisons into sixteen 64 KiB banks. This removes a concrete JS/native call
overhead for clean groups without adding a backend, shadow allocation, thread,
guest change or default selection change. It is an operation-count improvement,
not a measured Cave Story speedup or admission for capture.

Evidence: `scratch/runs/P1-P2-cave-exact-scan-light-20261225/`.
This is Windows 98 emulator state-capture engineering, with authored memory
fixtures only; no real-user input or security research.

## Source finding and implementation

Published `tools/perf-full-state-blocks.cjs`, SHA-256
`5abc9123949536788bbbbffa60a61e039738240d41baa98c4b23512cc0b11a97`,
performed a whole-memory equality comparison and, on any mismatch, one native
`Buffer.equals` call per bank. Thus even a one-byte write required 8,193 native
comparisons at 512 MiB. The recorder's published `dirty-chunks.js` already
demonstrates exact sixteen-bank grouping. This change uses that comparison
pattern directly inside the existing serial reader; it adds no source-loader
dependency or worker protocol.

The whole-equal fast path remains one comparison. On mismatch, each complete
group is compared against the existing private whole shadow. An equal group
has proved equality of every byte and retains all immutable bank identities.
An unequal group takes the existing individual bank comparison/copy/hash path.
The final partial group includes its entire suffix. Changed banks are copied
fully, hashed fully and refreshed into the shadow from those same copied bytes.
All groups are examined at each mismatching boundary; there are no dirty hints,
ranges, zero exclusions, writer assumptions or reused group results.

For N banks and G=ceil(N/16) groups, a mismatching scan uses one whole comparison,
G group comparisons and individual comparisons for banks in unequal groups.
If exactly one full group differs at 512 MiB, the source-level count is
1+512+16=529 instead of 8,193. That arithmetic is not a full-size test or timing.
Dense changes add G comparisons over the previous fallback. Memory bandwidth,
copies, hashing and other observer work remain costs; sparse call reduction
does not prove an overall gain. `node-bank`, SIMD, parallel scanning and `auto`
selection retain their existing mechanisms.

## Small functional and operation-count evidence

The new discovered unit test `test/test-perf-reader-grouped-scan.js` compares
the actual reader with an independently assembled block root and flat SHA-256
over 67 authored banks (4,390,912 bytes), including a partial final group.
Its 36 cases cover shared/unshared memory and root/flat crossing modes:
all zeros, dense writes, unchanged dense data, sparse group boundaries,
final-byte changes, unaligned Buffer and Uint32Array raw aliases and zero
reversions. Every byte, prior immutable bank hash and exact changed-bank
identity is checked. Private binding/identity, forged JSON rejection,
duplicate creation, grow(0), growth rejection and retirement also pass.

The coverage handshake rejects coverage-after before consumption. Its immediate
crossing consumes one parked scan, and the next crossing rescans an unannounced
raw-alias write. Negative source mutations that omit a group's final byte or
reuse a consumed parked scan diverge from the independent full-byte oracle.

Wrappers count calls to the real native Buffer methods without replacing their
answers. A separate small check evaluates the actual published predecessor
from Git alongside the candidate and obtains identical roots:

| Authored 67-bank change | Published whole-shadow calls | Candidate calls |
| --- | ---: | ---: |
| Whole memory equal | 1 | 1 |
| One full group | 68 | 22 |
| Partial final group | 68 | 9 |
| Dense / dense zero reversion | 68 | 73 |

The maintained bank and whole-shadow equivalence suites also pass: 256 authored
banks, actual SIMD and independent byte oracle, both crossing encodings,
two-instance callback reentry, temporary alias/reversion, all scalar global
types and traps. Final focused runs pin pre-existing foreign JavaScript paths
to published Git bytes; owned code and tests remain physical. Earlier direct
development test logs are retained separately. The held observer, compiler,
replay and host WIP is preserved and is excluded from final proof.

The native reader source generated for 16 MiB and 512 MiB is byte-identical to
the published predecessor. These checks generate source strings only: no
native replay, recording, full512 fixture, game or browser is started.

## Build, scope and remaining blocker

The normal physical locked FULL passes with Node 24.18.1, NODE_OPTIONS unset,
the heavy/runtime exclusion lock and `/tmp/wine-build.lock`. Its actual native
join is exit0/signalnull/leakedfalse. Independent outer samples observe minimum
available RAM 3,648,020,480 bytes and disk 6,067,343,360 bytes, with no trigger;
the native disk monitor separately observes minimum 6,071,726,080 bytes.
These are sampled minima, not continuous bounds. ROOT guardian3167903 remains
untouched through 08:35:02.209Z. The physical build includes foreign WIP;
it is separate from the published-byte focused dependency view.

Full digests, immutable banks, one-use scans and private reader authority keep
their existing protocols. The observer's callbacks, reentry, globals, HOST,
raw META and future-input logic is unchanged. No capture window, limit or
authority requirement is relaxed. No source tree, game media or module is
copied into this run; Git commits plus owned patches provide source recovery.

The preceding complete node-bank prefix remains 59,229 calls / 174.074552032
seconds reader work, with its published 2,853.063194-second full-window estimate
above the unchanged 2,400-second bound. The previous whole-shadow complete
estimate also remains above that bound. The parallel cost's disk-stopped scope
stays permanently closed. This task performs no cost scope, new capture,
independent recording, final CPU measurement, A/B benchmark or perf-suite entry.

The actionable next step is a separately authorized evaluation of this exact
serial grouped fallback against the existing bank reader, retaining complete
census and unchanged bounds. It must determine whether reduced native-call
overhead outweighs the group comparisons and existing shadow/bandwidth cost;
these authored counts cannot answer that. No existing failed scope is resumed.
No box is created: box ID/state/expiry/stop receipt are all null.
