# Caesar III valid Well preparation, 2026-12-02

**No gameplay launched; no functioning Well or water/housing consequence was
demonstrated.** Initial free disk was 1,562,767,360 bytes. The 1,560,000,000-byte
guard plus the selected-evidence reserve of 4 MiB requires 1,564,194,304 bytes
even before reserving a fresh module or build workspace. This is already
1,426,944 bytes short. Admission failed immediately: no disk polling, slot wait,
fresh build, module copy, or game process followed. No emulator defect is inferred.

Evidence is `scratch/runs/20261202-caesar3-valid-well-placement/`. This task used
the explicitly permitted bounded fallback: an executable source-only preflight
against the maintained CLI parser, command handler and right-click handler.
Only this note changes tracked files; no maintained code change was necessary.

The original installed `readme.txt`, construction instructions around lines
61–66, distinguishes an actual structure preview at an allowed location from a
red diamond at a forbidden one. Its information-panel instructions around
lines 102–106 explain that right-clicking a building reports operation or housing
needs. The water section says fountains cover a wider area than wells. The
original `c3_model.txt` line 143 also lists Well with a cost of 5.

I personally viewed these existing captures in place, without duplicating them:

- `20261202-caesar3-first-assignment/08-water-menu.png` and
  `fresh/06-water-menu.png`: the water category is the waves button at
  approximately (630,350), and its submenu explicitly says **Well — 5 Dn**
  across x333–586, y433–451. A click near (440,442) selects that entry.
- `20261202-caesar3-small-well-route/05-cleared-preview.png`: the selected
  preview around (460,440) is red, with treasury 1976 and population 10.
  It does not identify a valid cleared location or a built Well. The predecessor's
  clearing charge and unchanged treasury after attempted placement remain
  historical evidence, not a result of this task.

**Exact Well footprint size and a cleared valid placement location remain
unresolved.** Neither grass appearance nor the red preview qualifies either.
No placement route is executable until ordinary current tool feedback shows
the actual structure on a valid site. The initial storage refusal made further
gameplay investigation unavailable in this task.

The run-local `preflight.cjs` executes the actual production parser and command
handler extracted from `test/run.js` in a small JavaScript VM context. It checks
mousemove, separate left press/release, Space key edges, ping, step, mocked PNG,
quit and postterminal refusal. It also executes the actual `rclick:X:Y` renderer
branch with a synthetic renderer and proves the ordered button-2 press and
release. This is the supported balanced right click for a prospective cancel
or information request; Caesar's actual response is not tested here. The
maintained control-session synthetic test separately passed framing, IDs,
serialization, exit, signal and spawn-failure checks. No stale endpoints were used.

All 114 installed-media files match the prior original-media manifest by size
and SHA-256. This is static verification, not a claim that media were loaded.
Source pins, the exact Git anchor and relevant working-tree binary diff are
retained for preflight recovery. The prospective run still requires a fresh
locked full build, `WA_SKIP_EXE_COMPAT_PATCHES=1`, default **The new governor**,
spawn-time close promises, terminal checks before every request, native disk
monitoring at 1.56 GB, and the 1.50 GB hard floor. No such run is reported here.

Canonical performance files and prior evidence are preserved. The new nested
`valid-well-placement-20261202/caesar3_demo/recipe.json` is immutable
**PREPARATION**: ordinary loading refuses it, explicit `allowPreparations`
passes, and it inherits no recording, timing or qualification. No WARP, browser,
profile, snapshot, imported save, cheat, guest patch, download, CPU timing,
Boat box, worker or public deployment was used. Box ID/state/expiry/create/
delete/stop receipt are all null. Metadata is written last in `result.json`.
