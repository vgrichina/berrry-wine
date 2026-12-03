# Original Civ II: selector-aware object and end-turn callback observation

Run: `20261203-civ2-win16-selector-object-end-turn-observation` (2026-12-03 UTC).
This finite observation inspects emulated guest input and memory solely to make
original Civ II work in the Windows 98 WebAssembly emulator. No shared source or
tests changed; no patches, guest writes, forced calls, alternate input experiment,
WM_CHAR injection, Wine reference, media acquisition, benchmark or deployment.

## Observed result

At the earned **End of Turn (Press ENTER)** prompt, one balanced ordinary Enter
transaction reached the verified original `64:70be` GetWindowLong return. The
selector-aware probe read the actual DX:AX return and all four callback fields:

| Observation | Actual value |
|---|---|
| P | `0277:904c` |
| DWORD P+2d | `0000:0000` |
| DWORD P+31 | `0000:0000` |
| DWORD P+35 | `005f:1b80` |
| DWORD P+39 | `005f:17ef` |
| keydown parent `(HWND,msg,wParam,lParam)` | `(011f,0100,000d,001c0001)` |
| keyup parent | `(011f,0101,000d,c01c0001)` |

A **positive original `11:1b80` callback entry** copied saved P=`0277:904c`,
that same keydown parent tuple, BX=`904c`, BP=`a6da`, packed return=`0207:7530`,
and word argument=`00d0`. Its own frame also yielded the same four fields. The
return address follows the loaded original `64:752c` P+35 indirect call. These
copied values and frame relationships support the observed parent identity;
record order/counts alone do not pair calls or establish object lifetime.

Original `11:17ef` is a positively installed, readable callable target. Its entry
has no positive sample in this bounded observation. That supplies no absence
proof, WM_CHAR conclusion, or claim about other callbacks. Callback ES was not
sampled. Immutable invocation identity and allocation lifetime remain UNKNOWN.

## Earned route and before/after state

The single fresh `civ2_win16` CLI process used the existing ordinary tutorial
route: English, heralds off, Load Game/TUTORIAL.SAV, Chieftain/Abe Lincoln,
settler Build New City, Washington, tutorial advice, production selection and
map. Personally reviewed city captures show 4000 B.C., population 10,000,
treasury 50, food 2/surplus 2, trade 3/corruption 0, support 0/production 3 and
Palace. Barracks was visibly accepted as production before leaving the city.

Before the measured transaction (batch 2280), the map shows Washington size 1,
10,000 people, 4000 B.C., 50 gold and the earned prompt. The controller sent
`keydown:13`, stepped 10 batches, sent `keyup:13`, then stepped 90 batches to
2380. It supplied no character argument and did not retry Enter. Before/final
map PNGs are byte-identical and display the same state/prompt. The city interior
was not reopened afterward. **Turn advancement, a release-store transition and
deeper command handling remain UNKNOWN**; this observation does not demonstrate
an advanced year or a completed turn.

The smallest concrete next prerequisite is a separately authorized synchronous
observation following the positively executed original `11:1b80`, argument
`00d0`, through its ordinary command/release transition. Repeating static maps,
blind Enter retries or alternate input is unnecessary and was not performed.

## Live mappings and synchronous parent validation

Original segment numbers below are decimal; offsets/selectors are hexadecimal.
The run resolved executing mappings from the live focus wndproc, selector table
and loaded bytes before arming, then checked them again afterward. It did not
use historical linear examples as premises. Focus host HWND=`1000b` maps to
guest HWND=`011f`, wndproc=`0207:70a4`. Eight original byte spans, including the
getter return, both callback prologues and four indirect call sites, matched the
original executable before/after through per-byte JS guest translation.

| Live selector | Mapped original segment/base/size | Checked use |
|---|---|---|
| `0207` | original 64, base `004f0000`, size `a1d4` | `70a4`, getter call/return, indirect calls |
| `005f` | original 11, base `001a0000`, size `2c34` | `1b80`, `17ef`, readable target spans |
| `0277` | original 78, base `005d0000`, size `95f0` | P offset `904c`, full span through P+3c |
| `04ef` | base `00ac0000`, size `a754` | actual return SS and parent frame |

Original `64:70b9` loaded bytes `9a e4 01 f7 04` resolve live thunk
`04f7:01e4` to USER ordinal 135. Actual trace confirms GetWindowLong index 4,
HWND `011f`, popped 8, AX=`904c`, DX=`0277`, return `004f70be`.
The synchronous detailed EIP lines independently show CS=`0207`, SS=`04ef`,
ESP R=`00aca668`, BP=`a6da` for both returns. ES there is `036f`, not the P
selector. Thus the analyzer's initially named `assumedParkedSS` is independently
qualified by actual executing SS; it is not merely a parked-state assumption.

Entry S=`00aca6dc` equals R+74. Callback C=`00aca662` equals R-6, with
C+7a=S. The copied saved P, parent, return and argument fit the live SS span
without 16-bit wrapping (largest read ends at SS offset `a6ea` < `a754`).
P's full 3d-byte span also fits; nonzero targets have readable 15-byte spans.
Synchronous target first-DWORD/byte-14 witnesses were copied at the getter.
Dereferencing the two zero targets is explicitly `unreadable`; the two actual
zero field reads themselves are `ok`. No allocation/lifetime inference follows
from these span checks or before/after mapping stability.

Four probes used 20/14/14/5 expressions for getter/1b80/17ef/wndproc entry.
The existing ordered recorder retained 5 records, cap 64, suppressed 0,
generation 1, plus ordinary histograms. Getter and callback probes copy their
own parent fields. Full raw probe specs, samples and candidate checks remain in
`reply-15.json`, `observation.json` and `synchronous-stack-validation.json`.

## Identity, admission and process closure

Original `CIV2.EXE`: 1,741,824 bytes, SHA-256
`c5fce7d293d7825e6f9c5a96ee9c5bb4c7f5428646af037f15cdbdc56268e54f`.
All 350 required/selected original media pins matched before/after. This is local
fixture identity, not external authenticity; MGE was never substituted.

Runtime source HEAD=`798fb94245521aafcbc0e04759ac4c9e2bc1f67c`, including
selector helper `fc0960688`, ordered records and newly published inventory
`e74974d8a`. Source pinning retained 6,106 paths, relevant binary diff and new-file
patches. The full build lock covered successful normal build, route, actual
child close and postflight: source/media drift were empty and strict module/facts
verification passed before/after. Retained module: 2,624,624 bytes, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`;
facts SHA-256 `0d6ad1928dfed9a9e0b3e32458d4a5a0bff3dbb85bca94614d92e1091fef1292`.
Recovery uses Git plus `source.diff.gz`, `new-source.patch.gz`, source pins and
normal build; the unique actual module/facts are retained, with no tree snapshot.

The first executed normal build failed the foreign snapshot coverage gate before
any guest launched. Its complete scope is retained in `build-attempt-1/`.
After that owner repaired the missing classifications, a fresh exact normal
`flock /tmp/wine-build.lock bash tools/build.sh` passed. A prior queued build
was cancelled before acquiring/starting; its cancellation is separately recorded.
This task made no repair to another owner's files and ran only one guest route.

Installed Node `/home/user/.nvm/versions/node/v24.18.1/bin/node`, libuv 1.52.1,
passed actual procfs monotonic clock-domain qualification; NODE_OPTIONS was null.
The published `cli-mounted` inventory mode recorded 27 actual standard inputs,
including present stdole2 and absent/unselected optional localOnly stdole32.
Strict canonical inventory would reject the latter absence; actual CLI explicitly
skips it. This establishes neither a Civ II dependency nor full dependency closure.
Required app inputs remained explicit and present; no placeholders were created.

`command.json` preserves exact CLI/environment. Bounds: 350 seconds/10,000
batches internally; independent process-group native route limits 370/384 and
375/389 seconds, plus finite outer build scope. Control ACK deadline was 60s
with an earlier absolute controller cutoff; explicit quit deadline 15s. Slot 2
was held (no bigMemory). All 155 sends received ACKs; quit ACK, stdin finish,
both EOFs and actual CLI PID 2906491 close 0 were recorded. Controller, slot,
route and outer native scopes closed 0, leaked=false; postflight finished before
build-lock release. All 70 tracked PIDs were subsequently absent. The terminal
wrapper session nevertheless reported status 143 after native outer/locked
receipts had recorded 0; its cause is UNKNOWN, not silently reported as all-shell
success. `cleanup-validation.json` retains that discrepancy. No stale endpoint
was contacted after closure. Minimum observed disk was 7,630,540,800 bytes.

Focused maintained checks: selector ValueProbe 52 PASS, ordered records 8 PASS;
production parser accepted all four specs. No tracked tests were added. Global
evidence-check failures belong to other runs and are retained separately; this
run's final schema, containment, sizes and hashes are checked during sealing.

## Retained evidence

All paths below are relative to
`scratch/runs/20261203-civ2-win16-selector-object-end-turn-observation/`:

- `result.json`, `artifact-manifest.json`, `publication.json`, `final-checks.json`.
- `after-end-turn-2380.png` is the final capture; `map-after-city-2280.png`,
  `city-before-2090.png`, `production-after-2220.png` are the selected comparisons.
  Intermediate checkpoints were personally reviewed then removed; hashes and
  retention decisions remain in `capture-review.json`.
- `observation.json`, `analysis-summary.json`, `synchronous-stack-validation.json`,
  `reply-14.json`, `reply-15.json`, `original-byte-checks.json`, `stdout.log`,
  `commands.ndjson`, `command.json` preserve observations and exact controls.
- `provenance.json`, `postflight.json`, `pins-before.json`, `media-before.json`,
  `standard-before.json`, `standard-after.json`, `clock-qualification.json`,
  `current.wasm`, `current-facts.json`, source patches and full build receipts
  preserve admitted identities and reproduction prerequisites.
- Native receipts, explicit quit/EOF/child-close records and
  `cleanup-validation.json` preserve closure. No sandbox was created: box ID,
  state, expiry, creation/deletion times and stop receipt are all null.

No final performance figures or playability/turn-completion claim is made.
