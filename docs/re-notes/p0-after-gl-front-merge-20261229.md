# Current P0 after the GL front-buffer and launch-argument merge

The normal Node 24.18.1 locked FULL build passed on source
`9932bb220c0a2e5d2d22f9c538bc391b2e2b1b53`. Four affected focused invocations
passed. Evidence is retained in `scratch/runs/P0-after-gl-front-merge-20261229/`.
The report and priority note change no runtime source, gates or budgets.

Heroes III's completed original ran on `2380431d2` with the earlier
`cce0305e` / `45b0fb91` modules. Its required publication pull subsequently
imported GL front-buffer settlement and Freedoom launch-argument changes through
`9932bb220`. That original remains valid for its tested source; it does not
qualify the newly imported source or these new modules. The queued Cave caller
correctly refused the stale binding before any runtime allocation.

## Build and retained output

The actual command was `flock /tmp/wine-build.lock bash tools/build.sh`, with
pinned Node 24 first in PATH and no skip or budget override. The child closed
with exit 0; the log reached EOF and was fsynced. The normal build reported
55 processes, compiler peak 348.4 MB, source reads x48.501, 175.97 calibration
units and 24.5 seconds wall time. Every normal gate passed; no ratchet update
was applied. All 167 actual source input hashes and matching compiler facts
are retained.

| Output | Bytes | SHA-256 |
| --- | ---: | --- |
| Tail | 3001295 | `1e87472e79925b5a65d6f2383a0be557ad28f63de08358d9bcd1e110c178d340` |
| Compatibility | 3004376 | `68746a5550e1adb2e9c55442719ccb53e2d1fff74a6c152cceb150977d08223b` |
| Compiler facts | 3888951 | `943ec80e210873bdacb71eb0839236a8145c14ad74fe2d5636185c00949268d0` |

Physical and retained module/facts bytes match. `build-summary.json` and
`compiler-inputs.json` bind the actual tested source and output; the publication
receipt separately records the report commit and any subsequent source delta.

## Focused results and preserved baseline failure

- `test/test-freedoom.js`: PASS, including actual browser launch/join argument helpers.
- `test/test-gl-gps-front-1d.js`: PASS, software/GPS front-buffer pixel comparisons.
- `test/test-gdi-dc-origin-pixels.js`: PASS with each newly built tail and compatibility module.

These four affected invocations have actual child-close, EOF and fsync receipts
in `affected-focused.json` and their individual logs. The original-game VLAN
fixture was not run as part of this P0 check; no original game was launched.

An additional `test/test-gdi-dc-color-contract.js` invocation failed with
unavailable public DC brush/pen getters/setters and stock objects. Running the
same unchanged test against the retained pre-merge `cce0305e` module failed
at the same prerequisite, with byte-identical prerequisite observations. Both
exit-1 logs and `additional-baseline-failure.json` are retained. The initial
`focused.json` remains a failed, incomplete broad diagnostic attempt; it was
not overwritten or relabelled as passing. This baseline failure remains OPEN;
no API implementation, assertion removal or whole-suite pass is claimed.

## Next runtime boundary

Queued callers must authenticate this new P0 result, all current input/static
bindings and the new physical/retained modules before requesting a fresh ROOT
native/browser handoff. No historical game success is rebound to a new module,
and this build itself establishes no gameplay, sound, FPS or performance result.
