# Diablo II original demo: static menu-to-town and checkpoint map

2026-12-03; evidence: `scratch/runs/20261203-diablo2-original-town-route-static/`.
This is Windows 98 emulator compatibility engineering: the controls below are
input to the original emulated game. **No game, save, snapshot, module, capsule,
replay, browser or guest process was executed. Current restore compatibility
and current town/field/combat completion remain UNKNOWN.**

The requested `docs/re-notes/diablo2.md` does not exist. The maintained index
entry is [diablo2-demo.md](diablo2-demo.md); its route, name-entry, allocation
repair and field/combat notes were read. Only this note is changed.

## Shortest supported clean-character route

[The maintained gameplay test](../../test/test-diablo2-demo-gameplay.js) supplies
the following ordinary sequence at **640×480**, with 50,000 blocks/batch. This
is the smallest supported action sequence in the inspected route, not a proof
of minimum batches or elapsed time. The older installed-menu test uses an
800×600 frame and a different DLL launch; its coordinates cannot be substituted.

| Stage | Exact maintained action | Existing completion check, separate from ACK |
|---|---|---|
| Intro → menu | Step4; four Escape27 down/step1/up/step4 pairs | Single Player and Exit plate counts each >1000; 640×480; actual `d2direct3d.dll` import binding and successful DllMain |
| Menu → class | Left click `(320,164)` | >40000 changed pixels from menu and Exit plate <500; ≤40 polls ×5 batches |
| Barbarian → name box | Move `(315,210)`, step4, `dblclick:315:210` | OK plate >400 and >2000 changed pixels from class frame; ≤40×10 |
| Enter name | Left click `(320,422)`; `keypress:84,69,83,84`, step2 after each | `characterNameChanged`: >40 changed pixels in `(260,414,50,12)`, matching dimensions; ≤40×5 before OK |
| Name → Act I load | Left click `(553,442)` | OK plate <200, left margin <2000 lit pixels, portal >30000 lit pixels, >100 colors; ≤150×10 |
| Load → town | No extra input | Terrain >20000, life orb >2500, mana orb >2000, >100 colors; ≤400×40 |
| Town → control response | Move `(470,200)`, step2; capture, idle44, capture; left click `(470,200)` | 44-batch input interval changes >20000 pixels and >2× the equal idle interval; review hero/camera movement |

Here a maintained left click is move, step2, down, step2, up, then settle:
10 batches for Single Player, 6 for field focus, 20 for OK, 40 for movement.
Menu polling is ≤200×10 batches. These ceilings bound requested batch work;
they do not guarantee command return. The default test **ends at the portal**;
`DIABLO2_FULL_ROUTE=1` enables town and movement, with a 900-second CLI guard.

Original installed `d2readme.htm` is 54,064 bytes, SHA-256
`aa859f5fedea0c3509add334177eec9c2b4730133db65e71dcf598c1447319d3`.
Zero-based original HTML byte references: intro Space20541, Single Player20629,
New Character montage20767, name constraints21378, ground movement22023,
held monster attack22184, Ctrl23983, Shift24105, Tab24407. Space is the shipped
intro instruction; Escape above is the maintained observed route, not a new
variant tested here. The manual describes New Character/OK when a character
list exists; the clean maintained route goes directly to class selection.
There is no supported coordinate recipe here for a populated character list.
TEST satisfies the original 2–15-letter name rule; digits/spaces are excluded.

The [name-entry investigation](diablo2-name-entry-20261202.md) separates queued
WM_CHAR, dispatch, and visible text: characters submitted413/415/417/419 all
dispatch472; frame496 remains empty, text first observed501. Animation, caret
or whole-frame change does not establish a name. The maintained crop excludes
those distractions. Its historical full route observed town3994 and movement4084;
the separate batch-clock capture observed town3384 and snapshot3475. Neither
batch number is a readiness predicate for a fresh run.

The registry `diablo2_demo` requires the original EXE, 12 startup DLLs and 12
files (including dynamically selected D3D/GDI/Glide DLLs). Both HKCU/HKLM
VideoConfig seed `DeviceName=Direct3D HAL`, `Render=1`, `dwFlags=1`; there is
no `bigMemory` override. This inspection independently hashed all25 installed
files, 135,378,002 bytes: all match `diablo2-fixtures-20261019.json`. Original
EXE: 2,154,496 bytes, SHA-256
`d0aa0d30b55f8313e04026cca560ef0d178ee76b2ece6c3ccdc1fca4af46b3f1`.
No media was fetched or copied.

## Evidence boundaries

An ACK confirms the host command reply, not a presented scene or guest action
completion. A step ACK reports batches returned; enqueue/dequeue/DispatchMessage
records still do not prove a completed wndproc or later scene. A portal is not
town. Terrain/HUD is a town-image check; the equal-interval movement comparison
is the separate control check. Neither proves wilderness traversal or combat.

The last `20261202-diablo2-original-field-encounter/result.json` is 9,799 bytes,
SHA-256 `fd8c8e7bc4aaee486a081a16f15d97831ff0d16720731bec63e008f995df9ad7`.
It records menu290,32 requests/31 ACKs, last ACK334 after a balanced Single
Player click, then unacknowledged step40. External SIGTERM at20:37:05 closed
the scope; sender/cause UNKNOWN. Supervisors report no leaks; quit ACK and
child-close/both-EOF proof are absent. Class/name/town/field/combat were not
proved. The earlier wilderness scopes likewise closed before town. None
establishes a guest hang, input defect or permission to contact retired endpoints.

[Historical browser field evidence](diablo2-current-field-combat-save-20261111.md)
separately reports native Blood Moor entry and an upright enemy becoming a corpse,
XP0→33 and life66→37. The older field attempt remained inside camp. Shipped
ground click, target click/hold, Shift standing attack, Ctrl run and Tab automap
explain ordinary actions; town movement alone does not establish their field
consequence. Native multi-file character saves are distinct from WASNAP and
are excluded from the future proposal below; no save import is needed.

## Retained legitimate town boundary versus today's restore contract

The canonical allocation-shadow-fixed recipe remains SHA-256
`59cff340dabe88bc84e604ec5e05458398391dcb1f8bd85edd1467fc2cd8c990`.
Its documented qualification is town movement only: A/C50, all19 host parts,
memory/crossing/PNG equality, all22 non-META roundtrip chunks, then strict FULL
WARP3475..3525. The recorded10,000 guest milliseconds/12 presentations establish
that earlier window's work, not new timing or combat. No loader or qualification
tool was invoked here.

Under `scratch/perf-suite/diablo2_demo/allocation-shadow-fixed-20261202/`:

| Identity | Exact retained identity |
|---|---|
| S at3475 | `S.wasnap`,108,818,147 bytes; recipe-declared SHA `e2e136db649874beb64b0e096eed92aafc085980af5c0e9badfa5f4219070a09` |
| Base for CLI restore | `admitted.wasm`,3,133,406 bytes; SHA `9ff1e81a2f7c973649231fb434ee916dcdb46fc025e743e12e57b5c8b4838b8d` |
| Snapshot twin | `snapshot.wasm`,3,189,132 bytes; SHA `390fa221b88ef47d25adeded291eff01ab3758ddf1f28270f45db5187e157625` |
| Paired region map | admission SHA `3cb9fd246210376740060356236c14bdbf86de232061d7418222ad3278ac171e` |
| Source recovery | commit `d43ff691389844eaf748ce9d3b73959f7ff17aa7` plus recorded patches, compiler inputs/fingerprint, runtime pins and `RECOVERY.md` |

Only2346 framing/META bytes and912 raw run-loop bytes were read from S here.
META and run-loop payload hashes and the header-digest trailer agree. Large
payloads and the full S hash were **not** reverified; declared module/WARP hashes
are not new execution evidence. META says WSNPv1, gexport1, saved
2026-12-02T13:13:36.023Z on Node20.20.2, schema `f239f5bd148618c8`, main+two
cooperative instances. Exact saved execution fingerprint:

```
--app=diablo2_demo --batch-size=50000 --clock=batch --entropy-seed=42
--repaint-every=10000 --tick-ms-per-batch=200
```

Current `session.js` hashes the **base bytes before preparing the twin** and
requires equality with META.moduleSha; passing the twin as the base is incorrect.
Restore also requires the execution fingerprint, host part-set/version schema,
instance count and restored part digests. Diagnostics/run limits may differ;
known control transport flags are excluded. Identical schema alone does not
prove identical host behavior. Exact compiler/source/media and ordinary host
contract must be reconciled with retained admission before any future reuse;
current host equivalence is UNKNOWN. The last fresh scope's `f34cf840…` module
is a different base and cannot simply replace `9ff1e81a…`. The paired region map
must accompany the named module; do not borrow today's map or hardcoded bases.

Current [snapshot rules](../snapshot.md) save/settle hermetic loading, queues,
cooperative/Worker state, audio, GPU journals and process trees; these are not
blanket refusal reasons. The six allowed save refusals are `vlan-room`,
`real-ticks`, `control-lease`, `named-event-peer`, `network-wait` and
`wall-clock-observer`. Other quiescence refusals are bugs; invariant errors
throw. Settling can wait indefinitely, so a bounded batch slide alone is not
a wall deadline. Current readers support raw/DEFLATE; zstd needs native support.
This S has raw chunks. Browser snapshot entry is unavailable. Save at menu,
class, visible-name or portal loop tops is supported in principle, subject to
those rules, but no retained verified checkpoint at those stages was established
here. A portal checkpoint would still leave the Act I load.

## One smallest supported future proposal, conditional on identity admission

Use the legitimate S3475 for **one original town continuation3475..3525**,
avoiding intro, menu, name entry and Act I startup. Before launching, verify
the whole S/base/twin/map hashes, original25 media, source recovery and current
ordinary host compatibility. Missing identity or unresolved compatibility means
STOP before execution; do not substitute a historical/rejected capsule or
relax restore checks. This static task has not admitted that future run.

Use the exact fingerprint above, matching named base/map, frozen stdin control,
and the unchanged canonical `input.txt`: move450:300 at3479, down3481/up3483;
move250:180 at3501, down3503/up3505. **S already stores these six pending
actions.** Current `run-wiring.js` restores that queue when `--input` matches;
different/omitted `--input` replaces it from the restored batch. Supply the
exact matching input once; never append duplicate manual clicks or pretend
that interval is idle. No guest-state alteration or imported character save.

Capture and inspect restored town before the first step; require the maintained
terrain/orb/color checks and visible original hero/town/HUD. If absent or either
canonical target is not ordinary ground, STOP without input variants. Advance
at most50 batches in chunks≤10 to3525, capture/review displacement and HUD.
This is a short town continuation, not a new idle-controlled test or a field
route. The fresh result may remain UNKNOWN. It does not need another snapshot:
new S alone would exceed this task's10MB cap. For a separately authorized save,
use observed B with `B+50`, require actual saved/status completion and later
restore verification; queue ACK alone never counts as a checkpoint.

Prospective finite bounds: one slot admission≤60s; CLI≤120s from launch,
native supervisor deadline≤150s, cleanup grace≤10s; independent owner watchdog
deadline≤160s after launch (≤220s including admission). Clip every ACK allowance
to≤15s and the remaining work deadline; stop commands on timeout/termination.
Snapshot settle or a nonreturning Wasm batch cannot extend the native deadline.
Require quit ACK when available, child close and both EOFs, supervisor noLeaks,
owned-process absence and slot release; otherwise report incomplete closure.
No endpoint reuse, replay, variant or repeated startup. These are proposed
limits, not measured durations or a guarantee of success.

Nine authored static JS checks pass: route ordering, WM_CHAR TEST, default
portal endpoint, equal movement intervals, exact fingerprint/instances,
last-scope ACK limits, framing-only scope and the six saved inputs. They are
source/framing controls, not runtime tests. `source-pins.json` records exact
byte counts/SHA-256 of every inspected source/receipt; original-control offsets,
media pins, relevant dirty diff and this note's patch are retained in the run.
No build, guest execution, download, worker, box or public deployment occurred.
Box ID/state/expiry/create/delete/stop receipt are all null.
