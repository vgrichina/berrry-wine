# Deus Ex visible-picker caller repair, 2026-12-23

The run-local caller repair is tested before the affected original. The closed
[previous attempt](deusex-training-onward-busy-20261223.md) remains immutable.
Its second request was `dom #app-select`, rejected as `invisible target` before
mouse input. This was a caller mismatch, not an emulator input or resource defect.

Pinned source `d8cb5276574d3619405acf0c8b300cf709f7c31f` proves the cause:
`index.html` supplies native SELECT, initially hidden trigger and popup;
`.app-picker.enhanced #app-select` moves SELECT to left:-10000px, width/height1,
opacity0 and pointer-events:none. `lib/debug-app-picker.js` adds enhanced and
unhides `#app-picker-button`; its click opens a searchable popup. Trusted input
in `.app-picker-search` builds result buttons with `data-app`. The result's
ordinary click handler chooses the option, emits change, updates the label and
closes the popup. Caller-side direct SELECT assignment/change or private Launch
would skip those semantics and is not used.

The [corrected recovery recipe](../perf/recipes/deus_ex_demo/visible-picker-repair-20261223/README.md)
publishes the actual caller, precise diff, source/origin hashes and focused
controls. Visibility/refusal checks remain intact. Optional expected text, app
row and selected-game/label assertions reject a changed selection before input.
No production emulator code changed; no generic helper or automated suite entry
was added. No full build or unchanged matrix rerun is claimed.

Eleven offline authored DOM/transport controls execute the actual serialized
`handle -> visibleClick -> mouse` path and current picker handlers: hidden SELECT,
missing/obscured targets, wrong text/app and stale removed/selected targets refuse
with zero input; visible trigger/search/result, actual choose/change, reopened
selected row and selected-demo Launch geometry pass. Current source option text
is extracted from index markup. Geometry is modeled, not a real layout engine;
these controls are not browser/gameplay proof. The actual browser route still
requires personally reviewed current screenshots before dependent input.

Evidence: `scratch/runs/P1-deusex-visible-picker-repair-20261223/`.
Fresh ROOT worker1036584/start189513255 and guardian983123/start189241893 are
verified against the new dispatch; guardian expiry2026-12-24T01:52:59.821Z covers
the one3600+20 allowance. Preparation authenticates111 registered paths in place
and three original pins, with historical111/112 inventory equality and complete
independent installer derivation explicitly unknown. Current registered D3D32,
Workers512MiB/slice100000/presentCap0, clocks/audio/quality/controls stay unchanged.
Canonical compiler188-read equivalence retains module2d63a97a by reference; this
is not yet an executed game-module claim. Foreign physical WIP is excluded.

This publication precedes the one authorized fresh original; original Training,
audio/input, active25s interval, owning profiles and normal Quit/finish are pending.
CPU8128/8776 and old snapshots stay closed. No release, speedup, simulation-FPS,
whole-browser CPU/GPU or final shared-host benchmark claim follows. No bench box:
ID/state/expiry/stop receipt are all null. All guest input/read-only inspection
is Windows98 emulator compatibility; no real-user input capture, media copy,
patch/cheat/teleport, Wine/retail reference or deployment is involved.
