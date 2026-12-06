# UT348: supported forward movement and delayed guest delivery

Run `scratch/runs/ut348-forward-input-poll-movement-20261206T031150/`
**demonstrated ordinary supported forward movement** from the exact S1432
checkpoint. One balanced Up hold lasted eleven acknowledged batches, with
rooted state and input observations after every batch. Release was submitted
immediately at the first observed displacement. The pawn settled safely with
zero velocity, unchanged height, Physics1 (Walking), and HUD health100.
This is Windows98 emulator input compatibility engineering; selected guest
reads explain game input and movement inside the emulator.

## Existing binding and actual delivery

The restored VFS's four User.ini/DefUser.ini aliases all contain:

```ini
[Engine.Input]
Aliases[2]=(Command="Axis aBaseY  Speed=+300.0",Alias=MoveForward)
Up=MoveForward
W=
```

The numeric input was VK38, using the existing renderer keyboard route.
No binding, configuration, guest memory or guest method was changed. The
[previous single-batch trial](ut348-supported-short-step-20261206.md) proved
host dequeue but neither guest delivery nor movement. This run distinguishes
those boundaries using existing input tracing, bounded native USER pump
observations on all four instances, and the native USER causal trace ring.
Only diagnostic arming/cancellation exports were called.

- Down dequeued during batch1435. Thread3's GetMessage diagnostic recorded
  the packed key candidate and a yield7 exit, rather than a successful message
  return. Main thread1's last pump sequence stayed2 through batch1445.
- At batch1445, the main instance entered DispatchMessageA for hwnd`0x10003`,
  WM_KEYDOWN`0x100`, wParam`0x26`, lParam`0x01480001`. At the next acknowledged
  boundary,1446, its pump sequence was5 and its retained dispatch observation
  independently named that viewport and message. The main native causal trace
  also contains a successful PeekMessage return. Completed wndproc return was
  not separately instrumented.
- Keyup was submitted at boundary1446, without another held advance. It was
  dequeued and entered DispatchMessageA for the same viewport during batch1446,
  with WM_KEYUP`0x101` and lParam`0xc1480001`. Physical/async key state was UP
  in the following observations.

There was exactly one down and one up, no repeated-key trial. Trace tuple
correlation remains explicitly unavailable; host dequeue was never promoted
into a guest-consumption receipt. The observed guest dispatch and rooted
movement establish the useful end-to-end result. **No input-delivery defect
is established.** The ten-batch interval between down dequeue and dispatch
explains why a short batch trial can miss gameplay progress. Its underlying
scheduling/rendering cause was not measured; batches are not fixed time units.

## Rooted movement and neutral settle

The [existing local viewport proof](ut348-rooted-local-viewport-20261206.md)
was reused: constructor-proven client root, reciprocal client/engine and
viewport/player links, and exact rooted pawn class. Only previously proved
member offsets were read. No root census, guessed offsets, forced guest calls
or guest writes occurred.

| Boundary | Location | Velocity | Physics |
| --- | --- | --- | --- |
|1432 initial;1435 neutral;1436–1445 held | `(747.0867919921875,-481.45196533203125,1963.800048828125)` | `(0,0,0)` | Walking1 |
|1446 first displacement; immediate release | `(620.4998779296875,-579.3074340820312,1963.800048828125)` | `(-316.46728515625,-244.638671875,0)` | Walking1 |
|1448 neutral braking | `(610.2161865234375,-587.2571411132812,1963.800048828125)` | `(-25.709228515625,-19.874267578125,0)` | Walking1 |
|1449,1450,1451 settled | same as1448 | `(0,0,0)` | Walking1 |

First displacement was about160 units; final displacement was
`(-136.87060546875,-105.80517578125,0)`, length172.99797069180732.
CollisionHeight39, Base`0x1d952d00` and ViewRotation`(0,-25904,0)` stayed
unchanged. Selected before/held/settled production captures show continuous
foreground floor and HUD100; the final view visibly approaches the wall.
No falling or health loss was observed. Native health and Floor member offsets
remain unresolved; health is a HUD observation. This proves this short supported
step, not general map traversal or safe movement around unseen edges.

## Restore, fixture, checkpoint and cleanup

There was ONE original and ONE exact restore. The entire historical
`checkpointPlan.restoreArgs` was unchanged, including `--save-vfs`. Both
historical output files were claimed, SHA-pinned and preserved; attempt outputs
are separate, and the historical files were restored and SHA-checked afterward.
Snapshot SHA is
`90339e10fd435f2a4f73f16a7deee267d281a2599982c69273d1841a8d87f4ad`;
module SHA is
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
Every page of512MiB, all4411 saved globals in each of four instances, and
production digest equality of all19 host parts passed. No equality bypass.

The fresh harmless fixture qualified the exact rooted query against an isolated
host ArrayBuffer, the actual VFS/diagnostic queries, numeric38 held across
separate acknowledged slices, balanced mouse/look submissions, snapshot read,
normal save-DONE before ordinary quit, and diagnostic cancellation. The
synthetic512MiB/4x4411-global restore fixture also passed its negative checks.
Absolute Node24.18.1, executable SHA and zstd round trips were asserted.
All153 compiler inputs matched retained facts;399 source pins remained unchanged.
Actual load logs matched those pins:158 fixture and183 original records, both
including MIDI. Source identity, relevant binary diffs and owned-file patches
retain recovery without module/media or source-tree copies.

Only after movement and safe settle, normal S1451 was queued and observed DONE
before quit. `forward-safe.wasnap` SHA is
`f59f83cb000bac1766393ca1d92c37179ba32827e0c028c4b36835ae248c1e1a`.
Offline streaming verified all23 chunk hashes and the trailer,512MiB shape,
4x4411 saved globals,19 host parts, and selected saved Walking/Location/zero
Velocity bytes. It was not restored. `checkpoint-verification.json` contains
the exact recovery arguments; historical output ownership is required again
before using that retained recipe.

There were19 original advances total:3 neutral,11 held,4 neutral settle and1
save completion. One movement choice plus save/quit stayed within six choices.
Every immutable job had at most5 TOTAL advances and a matching reply; no
UNKNOWN, resend, stale endpoint or second original occurred. Both scopes
acquired two weighted slots before readiness and reply timing. Both quit
normally with exit0 and both EOFs. All six runtime PIDs and the owned board
watcher were absent after cleanup, and slots released. Minimum sampled free
home disk exceeded3GB. Earlier unknown senders/endpoints remain untouched.

Documentation only: no maintained fix or full build was necessary. No workers,
WARP, benchmark, box, full dump, module/media copy or deployment occurred.
Box ID/state/expiry/stop receipt are null. `audit.json`, `trajectory.json`,
`delivery-trace.json` and the normal checkpoint retain the evidence;
`result.json` is written last.

Qualification limitation found during final audit: the strict
`tools/watx-facts.js --verify-build` check passed **after** execution, but
`tools/build-compile-wat.js` was absent from the initial399-pin manifest.
The other six build-provenance inputs were pinned before transport and remained
unchanged. Thus the requested complete compiler/build-closure preflight was
not fully satisfied. `build-provenance-verification.json` explicitly records
the late check and missing pretransport pin; it is not retroactive preflight
proof. This does not change the observed input/movement outcome. No second
original was launched to repair the procedural gap.
