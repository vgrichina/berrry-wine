# Exact uop benchmark provenance preparation, 2026-12-03

T-296bd790 remains incomplete. **No exact requested module or compatible
four-workload capsule set was established.** This CPU-light preparation found
an additional compiler mismatch in the retained candidate, beyond the known
35 differing WAT inputs. The minimal laptop delivery request is on the board.
The qualified six-arm batch has the **next quiet slot ahead of unrelated work**
once these dependencies exist; no box or premature allocation was created.

This is compatibility and performance engineering on our Windows 98 WebAssembly
emulator. Inspection used retained artifacts and Git objects only. No compiler,
module, guest, browser, replay, game, timing or native-code capture was executed;
no media, API key or remote box was read. The shared checkout remained `main`.
Evidence: `scratch/runs/20261203-uop-exact-module-provenance-preparation/`.

## Exact source and compiler identities

Local `648a6b87c^{commit}` and `origin/uop-loop-opts^{commit}` both resolve to
`648a6b87c4cd5f5616fcfd3ce4743ef10f769cd8`. Its tree is
`53f6e6313bbc25710c96f835147e538795b0031d`, parent
`eb226a52c11e40ed7f86a5acc303432fcd06912c`, and merge base with main
`390ca2e876d7bf44ff27dcf64c1414a9fd79ed85`. No fetch, branch switch, source
extraction, source installation, historical build or repository copy occurred.

All 152 retained candidate compiler-input hashes were independently compared
with the requested commit's Git blobs: **117 equal, 35 different**, exactly
matching the prior owner's inventory. The complete top-level WAT/WATX file set
at the commit also has those 152 paths. Both optimizer files match. This does
not establish whole-module identity.

The candidate facts declare compiler fingerprint
`559b8fe961a0f3060e460b51099f9cc8f3eeb4d5ebae1f1dd01c5448dc3e313a`.
The exact branch's four compiler blobs instead compute to
**`1222cc916258b28ab9c352dd27e6f0e98ffb788d5de299a30ec2d03d8a27bf56`**
using the branch's own filename/NUL/bytes/NUL algorithm. The former fingerprint
also computes from historical main `8625004b6e25c90a14ebfec393df5204c3fb693d`.
This is a compiler mismatch as well as a guest-source mismatch.

| Exact branch compiler path under `tools/watx-src/` | SHA-256 |
|---|---|
| `compiler-parser.js` | `ef37c325225a95aaf8ddb5186a9c6cea1aa00fb4040e9077767e432011800236` |
| `compiler-stages.js` | `b2d79b473ac8d3083c33d9d6e635f04aeae2c33c35a2907767f503f38ecb0a03` |
| `compiler-codegen.js` | `0d0517396be097a95fd1987553a8c378e665a1cbeca0ce92d939eb582b7dc9ba` |
| `compiler.js` | `6fcbff858dc4a79f8bd382d1d3341dc9cd0c59d94d8146779f786dd750cd311d` |

The exact branch's 23-entry vendored manifest matches all required Git blobs;
its normalized manifest digest is
`8d70e799517252e56bc0717eaa22294da814ae307ec2792a78513c1b06a7e46d`.
Both manifest and changelog seal links verify. `audit.json` retains every
input/blob identity and the build driver, closure/protected-writer, WATX wrapper,
layout stamp, compatibility trampoline, facts writer and snapshot/gexport
preparation helper identities. These are expected **source** identities, not
an invented hash of an unavailable exact compiled artifact.

The four retained candidate modules were rehashed and match the earlier
inventory. In particular, named base
`094f7bf1f607998428a49f2453acf69cd5f208fc3bc1221f906a0fc8efcaf4bd`
and snapshot twin
`9fcc374417c6957a3ec3d7cb8596a8bb2bf72ff9d73d9486cfdf88c8d748b274`
remain rejected for this task. Candidate facts
`b303b287e437afdc8495b223e0db44b30583331e65ddcaea3859f510456601c7`
are canonical/unshaken but have neither `build` nor `artifact` binding. The
requested branch's historical facts writer predates both fields; absence is
not evidence of tampering, but cannot supply today's strict build admission.
Do not retrofit current-main helpers and call their output the exact branch.
Require the original build/configuration and transformation receipts alongside
historical facts. A current `--verify-build` against main would test main's
sources and helpers, not this historical commit.

## Compatible inputs and Heroes III status

This task followed the authoritative prior inventory and four canonical recipes;
it did not repeat the broad capsule census or inspect game media. Recipe and
small metadata bytes were pinned; declared SNAP/WARP sizes and physical
containment were checked without decoding or replaying them. Their full SHA
values below remain **recipe declarations**, not newly verified large-file
hashes. The referenced H3/BG2 module bytes were rehashed.

| Workload | Retained input | Why it cannot fill the requested exact-branch arm |
|---|---|---|
| H3 walk, primary | Canonical recipe `heroes3_demo/recipe.json`, batches 4700–4800, 10,000 guest ms, 9 presentations; `clean-20261202/acr/S.wasnap` and `clean-20261202/window.warp` | Module `3ff7836cf01143549aa6620d36899355de7ead20a030101a5326eebd5864b36e` belongs to another build; no exact-branch compatibility proof |
| H2 null | `heroes2_demo/recipe.json` | Still `game-preparation`; no snapshot/WARP identities in this recipe |
| StarCraft null | `starcraft_shareware/recipe.json` | Still `game-preparation`; no snapshot/WARP identities in this recipe; historical media absence was not re-audited |
| BG2 null | Canonical recipe `baldurs_gate2_demo/recipe.json`, batches 17701–17751, 10,000 guest ms, 30 presentations; `clean-current-20261202/S.wasnap` and `window.warp` | Module `390fa221b88ef47d25adeded291eff01ab3758ddf1f28270f45db5187e157625` belongs to another build; no exact-branch compatibility proof |

All paths in that table are under `scratch/perf-suite/`. `audit.json` retains
each recipe SHA, declared artifact SHA, observed size and containment. The
newer H3 `walk-20261202/preparation.json` explicitly excludes maintained
admission despite its reported movement and strict FULL result. It cannot be
relabelled as qualified. The mixed candidate's earlier ordinary walk produced
no WARP. Neither supplies an acceptable exact-branch recording.

The latest H3 movement attempt's sealed result says its first authored fixture
failed `invalid CPU microseconds` before the compact producer assertions or
guest startup. `movement-20261203/preparation.json` is EXCLUDED with no recipe.
The separate [narrow preflight repair](../re-notes/heroes3-movement-producer-preflight-fix-20261203.md)
published `326e9086ed7634db426195cc879f459bacbe8995` and released at
00:53:35 UTC. Its sealed result reports all original producer controls plus
CPU positive/negative controls passing against unchanged tooling, including
the previously unreached rich full-state/getter/clock/presentation gates.
These are authored controls, not runtime qualification. Its run folder supplies
`fresh-capture-recipe.md` and `fresh-capture-recipe.json` for the next eligible
H3 gameplay slot; no fresh movement snapshot/WARP or admitted recipe exists.
Even a successful current-main capture would still need exact-module
compatibility admission for this benchmark.

## Minimal laptop delivery and proposed commands

Deliver individual immutable files from the **existing exact-commit laptop
environment**, without a repository/source-tree copy. First supply
`scratch/runs/20261202-uop-loop-opts/result.json`: it is absent locally and has
no tracked entry at the requested commit, so Git cannot recover it. Its SHA
and size are **unknown**. That recipe is needed to name the original recording
module and inputs without guessing their paths.

Alongside it, deliver:

1. The exact tested base, named module if used for native identity, and actual
   recording gexport/snapshot twin referenced by that result; include individual
   sizes/SHA-256 and the base-to-twin transformation/tool receipt. Expected
   compiled-module hashes are **unknown**, not either retained candidate hash.
2. Its actual `build/watx-facts.json` (or recipe-named custom facts), full build
   log, invocation/environment including compiler/names/shake settings, exact
   Git identity and dirty diff/status, and per-helper build provenance. All
   152 input hashes and the compiler fingerprint must match the requested
   source identity. Any dirty source/helper delta must be disclosed, never
   silently classified as an exact clean branch build. Facts SHA is **unknown**.
3. The recipe-named original full-state SNAP and **all** WARP segments for
   H3walk/H2/SC/BG2, with their original module fingerprints, execution/clock
   settings, boundary observations, presentation/API/frame hashes, strict
   restore/replay receipts and maintained qualification receipts. Exact paths
   beyond the missing recipe, sizes and hashes are **unknown** until delivered.
   No game binaries or broad capture bundle is requested.

Proposed read-only checks, run separately on that existing laptop environment
only (not executed here):

```sh
git rev-parse HEAD
node tools/watx-facts.js
sha256sum build/watx-facts.json build/wine-assembly*.wasm scratch/runs/20261202-uop-loop-opts/result.json
```

The first must print the exact requested commit; the historical facts check
must be interpreted with the full source/helper receipts above. Hash the
recipe's actual custom module paths too. These commands do not execute WASM.
They do not build, replace, certify or recover absent outputs. Existing
`wasm-replay.js prep --snapshot` is the documented transformation for a
snapshot twin, but regenerating it is not delivery of the original WARP's
fingerprinted module. Ordinary `.gexp.wasm` and snapshot twins are distinct.
If the exact artifacts do not exist on the laptop, report that concrete
absence; this assignment authorizes no alternative historical build location.

## Required six-arm batch, still unexecuted

| Arm | Mask |
|---|---|
| Control | `0x26ffdb7` |
| A | `0x66ffdb7` |
| B | `0xa6ffdb7` |
| C | `0x126ffdb7` |
| D | `0x226ffdb7` |
| All | `0x3e6ffdb7` |

**Every arm, including control, applies `set_uop_opt:0` then its mask**, with
the same flush contract on every instance. Planned replay arguments are
`--hash=guest --set=set_uop_opt:0,set_uop_opt:MASK`; the snapshot equivalent is
`--snapshot-set=set_uop_opt:0,set_uop_opt:MASK`. No loose mode, cross-build
bypass or private-cache equality claim supplies missing guest proof.

Use at least three alternating repetitions of all arms on both V8 and
SpiderMonkey for H3walk primary and H2/SC/BG2 nulls: at least 144 samples.
The existing owner's plan was checked offline for 144 entries, three per
engine/workload/arm, alternating arms and ordered zero/mask pairs. Rotate
starting arms across repetitions. The offline results consumer exists;
neither it nor the old strict bench runner establishes settings-aware producer
qualification. Actual settings-aware execution/CPU receipt integration must
be admitted before allocation, rather than assuming it from a synthetic table.

Primary metric is whole-engine **user CPU**, retaining system CPU separately,
including compile/restore/tier-up/verification and all engine threads. Require
successful wait4 child termination and original presentation denominators.
For each cohort report median user ms/frame and
`100 * (medianArmUser / medianControlUser - 1)`. Retain raw control samples;
the null band is their min/max deviation around the control median. No CPU
values or per-bit land/opt-in/drop verdicts were earned here.

Require identical guest work, ordered frame MD5s, API counts, guest clock
endpoints, original presentations and fixed batch window for every arm on
both engines, plus full-state SNAP restoration, strict crossings, END/EOF and
final GHASH. All mutable globals/all memories/all instances and actual start/end
observation gates remain mandatory upstream. Optimization-private state needs
an explicit narrow contract; it is not permission to weaken guest equivalence.

Capture and inspect native `$uop_fast` and inline ops 114–119 with
`tools/wasm-native.js` on **both** engines for the exact module, with module
and engine executable SHA, version, tier, architecture and commands. Compare
control/variants, dispatch, spills and memory helpers; retain both ARM64 and
x86-64 captures when those architectures are measured. The six old retained
native identity/bytes/ASM artifacts were rehashed successfully, but their
module is the rejected mixed-main twin. They do not fill exact-branch native
requirements or prove these arms are hot.

## Validation and limits

`audit.json` and `static-validation.json` record static assertions only. Local
inputs were hashed before/read/after; Git blobs were resolved by immutable
object ID and hashed on reread, retaining hashes rather than source extracts.
Initial exploratory instructions/task reads preceded pin instrumentation;
later pins do not reconstruct those reads. An initial assertion incorrectly
expected candidate/branch compiler equality; its failure was preserved and
corrected into the explicit mismatch above. An exploratory lookup of nonexistent
`tools/wasm-replay/wasm-util.js` exited 128; it is not a dependency/delivery claim.

Only this ready note is committed. Relevant Git diffs and the owned new-file
patch are retained in the ignored run, with artifact size/SHA/containment
readbacks and `result.json` written last. No code change means no code build
or runtime test is claimed. Evidence stays below 10 MB and sampled free `/home`
space above 6 GB. No workers, deployment, guest writes, downloads or review
rejections occurred. The owned board watcher is joined at closure. Box ID,
state, expiry, creation/deletion/stop time and stop receipt are all **null**.
