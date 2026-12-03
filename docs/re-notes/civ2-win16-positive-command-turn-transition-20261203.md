# Original Civ II: positive key-command return without turn release

Run: `20261203-civ2-win16-positive-command-turn-transition` (2026-12-03 UTC).
One bounded original Win16 route followed the previously observed `11:1b80`
callback, argument `00d0`, through both synchronous helpers and its actual
return. **The positive blocker is the command tail: `11:1f51` sees `SI=ffff`,
takes its signed-negative branch to `11:1f81`, and returns to `64:7530` with
release byte `78:90dc` still 1.** Final pixels remain 4000 B.C./50 gold.
No concrete emulator defect or turn completion is established; no code changed.

This is compatibility engineering for the original guest game. Passive code,
memory and input observations concern that guest only. No alternative key,
WM_CHAR injection, guest memory/save edit, forced call, synthetic progress,
download, snapshot, replay, benchmark, box, deployment or worker was used.

## Positive continuation

Original segment numbers below are decimal; offsets/selectors are hexadecimal.
The run resolved the live focus wndproc, segment-index bias, selector bases,
limits and stack selector before arming. Sixteen original instruction first-byte
anchors matched loaded memory through the current instance's JS translator.
These are anchors, not full loaded-span byte verification or an allocation lease.

Twelve synchronous records, cap 64, suppressed 0, generation 1, show:

| Original location | Positive observation |
| --- | --- |
| `11:1b80` | Return `0207:7530`, argument `00d0`, saved P=`0277:904c`, parent `(011f,0100,000d,001c0001)`, BX=`904c`, parent BP=`a6da`. |
| `11:1bd1` | Callback BP=`a660`, DI=`00d0`, SI=`ffff`; gate `95:0074=0`. |
| `11:0896` → `11:1be5` | First helper entry and positive continuation after its return. |
| `11:0cd2` → `11:1be9` | Second helper entry and positive continuation after its return. |
| `11:1c39` → `11:1e70` → `11:1f18` | Actual command-selection continuation; argument and callback-frame return remain unchanged. |
| `11:1f51` → `11:1f81` | SI remains `ffff`; detailed block trace shows the signed-negative branch landing at the epilogue. |
| `64:7530` | Actual return, parent BP restored to `a6da`, saved P and full keydown parent copied again, release byte still 1. |

The six state reads at every positive sample, in order, are
`word95:0074=0`, `word85:0b54=1`, `word92:0004=0`,
`byte78:8b6c=1`, `byte78:90dc=1`, `byte78:90dd=1`.
Thus the callback entered its zero-gate arm, both helpers completed, and its
ordinary command selection returned without an observed release-state change.
The block trace positively shows the 25-entry scan exhausting its counter,
then the direction-range rejection (`BX=002f`, compared with `0026`) and the
negative SI exit. This is stronger than inferring a failure from unchanged pixels.

## Frame identity and limits

Callback entry ESP=`00aca662`; the detailed executing trace independently
confirms CS=`005f`, SS=`04ef`. Live SS base=`00ac0000`, size=`a754`.
After the prologue, BP=`a660`, ESP=`00aca654`; selector-aware `[SS:BP+2]`
and `w[SS:BP+6]` copy return `0207:7530` and argument `00d0` at each
continuation. At the two helper entries the prologue has not run, so these
are explicitly the **parent callback frame**, not a constructed helper frame.
Their subsequent return landings recover that same frame and stack position.
The final window-procedure continuation has ESP=`00aca666` (entry +4),
BP=`a6da`, P=`0277:904c`, and the same parent tuple. Stack reads fit the live
SS limit without wrapping; these relationships support this observed call chain.
Record order or a reused address alone does not provide immutable invocation
identity or object lifetime; both remain UNKNOWN.

The helper internals were not traced. Transient state changes between samples,
other message pumps, byte-command handling, later turn processing and complete
callback absence remain UNKNOWN. The probes for `11:143e`, `11:147a`,
`11:17ef` and `33:3efe` have no positive sample; zero interior counts are not
instruction-absence proof. No alternate input is prescribed by this run.
The remaining prerequisite is a demonstrated ordinary handoff to a turn-release
command; this observed `00d0` callback instead positively reaches its no-selection
return. Windows reference behavior would require an owner-provided real VM run.

## Route, build and closure

The maintained tutorial recipe was reused with current-screen inspection:
English, heralds off, TUTORIAL.SAV, Chieftain/Abe Lincoln, Build New City,
Washington, advice, Barracks selection, city exit, earned end-turn prompt.
At batch 2280 one ordinary `keydown:13`, step 10, `keyup:13`, step 90 reaches
2380; no character argument and no retry. Personally inspected final capture
`final-2380.png` is byte-identical to `before-enter-2280.png`: Washington size 1,
10,000 people, 4000 B.C., 50 gold, End of Turn (Press ENTER).

Original CIV2.EXE SHA-256:
`c5fce7d293d7825e6f9c5a96ee9c5bb4c7f5428646af037f15cdbdc56268e54f`,
1,741,824 bytes. All 350 original media pins match before/after; MGE was not used.
Qualified Node `v24.18.1`, libuv `1.52.1`, caller clock-domain check passed.
The maintained `cli-mounted` inventory selected 27 actual standard inputs;
absent optional localOnly stdole32 remained unselected. No dependency-closure claim.

Exact ordinary `flock /tmp/wine-build.lock bash tools/build.sh` passed, then
the build-lock process closed **before gameplay**. The CLI used canonical
`build/wine-assembly.wasm`, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`,
verified by current strict build facts and matching controller/postflight hashes.
The actual unique module/facts are retained. Git HEAD, relevant binary diff,
new-file patches and source pins preserve recovery without a source-tree copy.
Complete source immutability is not claimed: concurrent edits changed
`tools/heap-arena-reader.cjs` and its test; no other pinned source changed.
Neither is imported by this CLI/runtime route. Media and standard inventories
remain unchanged. Build warnings contain no performance finding here.

Maintained selector checks: 52 PASS; ordered recorder checks: 8 PASS.
Run-local assertions check all 12 copied records, frames, state, branch witnesses,
image equality and closure. No tracked tests were added.

One free weighted emulator slot (1), 350-second/10,000-batch CLI bounds,
60-second ACK limits within a 315-second action cutoff, explicit 15-second
quit allowance, maintained route scopes and independent finite native outer
supervision bounded this sole route. All 145 sends received ACKs. Actual quit
ACK, stdin finish, both EOFs and CLI PID 2943821 close 0 are recorded. Native
route/outer scopes closed 0, leaked=false; all 72 tracked PIDs are absent and
the board watcher closed. No stale endpoint was contacted. Disk forecast and
continuous native guard passed; sampled minimum free space was 7,597,899,776 bytes.
No box was created: ID, state, expiry, creation/deletion and stop receipt are null.

Evidence is confined to the named ignored run directory: `observation.json`,
`callback-block-trace.txt`, raw `reply-15.json`/`stdout.log`/`commands.ndjson`,
selected captures, identity/build/source evidence and `cleanup-validation.json`.
Publication and artifact readback receipts precede `result.json`, written last.
