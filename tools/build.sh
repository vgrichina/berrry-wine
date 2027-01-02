#!/bin/bash
set -e

cd "$(dirname "$0")/.."

mkdir -p build

# Registry paths (lib/apps.js) are repo-relative under `binaries/`, which is a
# gitignored link to test/binaries so the page and the CLI resolve the same
# files. A fresh clone has no link; make it (GitHub issue #31). Never replace
# an existing file, directory or link.
if [ ! -e binaries ] && [ ! -L binaries ] && [ -d test/binaries ]; then
  ln -s test/binaries binaries
fi

# HOW THIS FILE RUNS. Each `step` below only DECLARES a gate; nothing runs
# until tools/build-run-steps.js at the bottom takes the whole list and runs it
# concurrently, bounded by CPU count. So the order here is the order failures
# are REPORTED in (every failed step's output, in this order), not the order
# things run in. Where one gate must pass before another may run, the second
# says `after=<id>`; the WATX compile is after only the gates whose failure
# would mean it is compiling the wrong inputs, so it starts within a second or
# two and the slow gates run beside it. `quiet` is the old `> /dev/null || {
# rerun; exit 1; }` shape: output only on failure. `kill`: terminated, not
# awaited, once another step has failed. WINE_BUILD_JOBS=1 runs the list
# serially in exactly this order.
#
#   step <id> [after=<id>,...] [quiet] [kill] [early] [last] -- <command...>
#
# After the run, tools/check-build-budget.js holds the build's own cost to
# tools/build-budget.json (node processes, compiler peak RSS, src/ bytes read,
# compile CPU in calibration units). A new check is a compiler lint rule or
# reads compiler facts; it does not re-read and re-parse src/ in a new process.
STEPS_LIST=build/build-steps.list
: > "$STEPS_LIST"
step() {
  local id=$1
  shift
  local opts=()
  while [ "$1" != "--" ]; do opts+=("$1"); shift; done
  shift
  printf '%s\0' "@step" "$id" "${opts[@]}" "--" "$@" >> "$STEPS_LIST"
}

step claude-size -- node tools/check-claude-size.js
# Scripts are JavaScript only: no new .py and no new python3 spawn. Legacy
# ones live in tools/no-python-allowlist.json, which only shrinks.
step no-python -- node tools/check-no-python.js
# Tracked tests must not read scratch/runs evidence (per-machine, pruned).
step scratch-deps -- node tools/check-test-scratch-deps.js

# The shipped wasm IS src/main.watx's (include ...) closure, so an include that
# names a missing file is already a located compile error. What the compiler
# CANNOT see is the other direction: a part that lands in src/ and is included
# by nobody is silently absent from the build while still appearing in
# build/combined.wat. That, plus filename order, is what this gate is for.
step manifest -- node tools/check-wat-manifest.js
# Every src/*.wat fragment must balance its own parentheses. check-parens.js only
# proves the CONCATENATION balances, so a stray closer in one file cancelled by a
# missing one in another passes it — that is exactly how the surplus close in
# 10d-gdi-region-path.wat survived. Since the (module ...) wrapper moved into
# tools/concat-wat.js there are no exceptions: any nonzero net is a bug.
step fragments -- node tools/check-wat-fragments.js
# Inventory known context producers before nonlocal jumps are implemented.
# This is a temporary prerequisite review lock, not runtime ownership proof.
step callback-census -- node tools/callback-ownership-census.js
# (test/test-wat-memory-map.js, the hand-asserted region/data-segment overlap
# map, left the build 2026-11-21 for the unit tier: the compiler allocates the
# region map and itself refuses an overlap, out-of-bounds or misaligned region,
# and wasm-data.js --overlaps below checks the compiled data segments.)
# src/00-regions.wat declares that same map to the compiler, which then enforces
# overlap-freedom, alignment and memory bounds itself. A declaration set that
# has drifted from the globals the code actually reads is a second opinion, not
# a safety net — hold the two together here. --strict because the declaration
# set is complete: a new sized region without a mirror declaration is an error.
step region-decls -- node tools/check-region-decls.js --strict
# Each declaration's (owner "file:$symbol") is documentation the compiler
# ignores, so validate it separately. A WAT owner must resolve to a stable
# top-level form that still references the exact region; test-only non-WAT
# owners must contain both exact symbols. Line-number owners are rejected.
step region-owners -- node tools/check-region-decls.js --check-owners
step aw-census -- node tools/aw-census.js --check
# Exact WAT clones are a ratchet just like independent A/W implementations:
# an existing duplicate may disappear, but a new handler/helper must share the
# old body rather than copying it under another name. Params and locals are
# alpha-renamed, so cosmetic identifier changes cannot evade the census.
step dup-census -- node tools/wat-dup-census.js --check
# Raw address literals inside declared regions are a RATCHET: the count per file
# may fall (bank it with --record), never rise, and a region marked converted
# must stay at zero. This is what keeps the symbolization wave from regressing.
step region-gate -- node tools/region-census.js --gate
# lib/region-map.generated.js is the JS mirror of the declarations — the one
# copy Node, workers and the browser all read. A stale mirror is a silent
# re-fork of the map into two truths, so hold it fresh here.
step region-map after=region-gate -- node tools/gen-region-map.js --check
# ...and nothing but that mirror may spell an ALLOCATED base. The ratchet above
# cannot ask this: it ignores allocated bases on purpose, because an address the
# allocator picked this morning cannot be "written down twice". But it is exactly
# the address a JS file must never hold, since it MOVES on the next size change
# with no error anywhere — see d59ce229, a copied base that was zeroing 32KB of
# $PE_STAGING per worker spawn. Hard gate, not a ratchet: the answer is zero.
# Run these four read-only gates in one process, in the order documented below.
# --gate stays BEFORE gen-region-map.js --check; neither belongs in this group.
# (Concurrent now, so "before" is spelled after=: region-map waits for
# region-gate to pass, and this group waits for region-map.)
step region-build-gates after=region-map -- node tools/region-census.js --build-gates
# ...and neither may a WAT fragment a JS test splices into our sources. That
# fragment is compiled by our own compiler, so region.addr resolves inside it,
# which makes a bare (i32.const N) in a MEMORY-OPERAND position a copy of the
# map by construction. Neither gate above can see one: the ratchet skips
# allocated bases, and --js-copies matches only CURRENT bases and ends, which a
# STALE copy never equals. test-wave-out-get-id stored a waveOut handle at
# 0xD160 — $WAVE_OUT_SHARED before the map moved, and by then 0x1010 into
# $SCROLL_TABLE — and answered MMSYSERR_INVALHANDLE to a valid handle for it.
# The same bytes written twice inside ONE region: one block, one lifetime, one
# set of readers, and a second copy that can only ever drift out of step with
# the first. Cross-region duplicates are deliberately NOT flagged — the low
# $STRING_CONSTANTS copies exist because an app can disturb that page, and
# 01-header.wat:1120-1129 says so. Ratchet; the recorded pair is in
# region-census.baseline.json dupPayloads.
# ...and the fourth form, which uses no literal address at all and is therefore
# invisible to all three gates above: (i32.add (global.get $REGION) (i32.const N))
# is (region.addr $REGION N) with the compile-time in-region check REMOVED. The
# offset that walks off the end of a table is the bug the region family exists
# to catch, and this spelling is the one that cannot catch it. Ratcheted per
# file, not a wall: 17 sites remain in four files other lanes hold.
# Every gate above proves nothing in the tree has MEMORIZED an allocated base.
# The instrument that proves it end to end is §8's shake — build the whole wasm
# with the map permuted and check the picture is identical — and that instrument
# only exists while the shaken layout can still be PLACED. Nothing checked that.
# Measured when this line was added: `rotate` leaves exactly 0x00000000 free
# below $VIRTUAL_BACKING_BASE, and the tightest mode (`gap`) has 0x001B1000, so
# the budget is real but finite. Five modes, one compile of 00-regions.wat each,
# no wasm built — cheap enough to run every time, which is the point: the
# alternative is discovering the shake is unusable on the day you need it.
step region-shake -- node tools/region-alloc.js --shake-all
# (test/test-wat-rpc-region.js — JS host-side guest-pointer translation uses the
# same DIB/RPC boundary as WAT — left the build 2026-11-21 for the unit tier;
# the JS mirror freshness it leans on is gen-region-map.js --check above.)
# Constants copied across the WAT/JS boundary form an ABI even though both
# languages compile independently. Check the guest base, fixed-table bases and
# strides, Win16 module ids, process-handle tag, and GPU opcode word counts.
# The same process runs the snapshot coverage census (docs/snapshot.md): every
# host state holder the CLI host loads is saved by a snapshot part or
# classified (wiring, derived, transient); a new Map/Set/ctx field fails until
# it is classified, and the pre-gate "unclassified" inventory may only shrink.
# It also runs the snapshot refusal-allowlist gate
# (test/test-snapshot-refusal-allowlist.js): a save may refuse only for a
# non-hermetic state named in lib/snapshot/refusals.js.
step wat-js-constants -- node tools/check-wat-js-constants.js
# A test that is not named in a run-all tier never executes. Keep suite
# membership complete as a cheap build gate, before spending time compiling.
step test-manifest -- bash tools/check-test-manifest.sh
# api_ids are array positions baked into the compiled hash table and generated
# dispatch/COM thunks. Hand-written fast paths use generated named IDs, while a
# mid-array insert still renumbers the broader ABI; these gates catch both
# forms of drift before they become a runtime mystery.
step api-table -- node tools/check-api-table.js
# The table is regenerated from specs (gen_api_table.js's extra list and the
# d3d9/d3d8/d3dim method specs), and rows are also appended by hand. A row
# whose metadata lives only in the table -- a handler alias the spec does not
# know -- is silently reverted by the next regeneration, and the build then
# fails far away as an unknown $handle_* function. Refuse that drift here.
step api-table-gen -- node tools/gen_api_table.js --check
step big5-gen -- node tools/gen_big5_table.js --check
step dispatch-gen -- node tools/gen_dispatch.js --check
# GPU stream v2 wire format: lib/gpu-stream.generated.js mirrors the $GPS_*
# globals and Gps* layouts of src/09a8gs-gpu-stream.wat, and op ids are
# append-only against tools/gpu-stream-ops.json (docs/gpu-stream-v2.md).
step gpu-stream-gen -- node tools/gen-gpu-stream.js --check
# GL GPS fallback reason names + diagnostics contract for hosts and the HUD:
# lib/gl-gps-declines.generated.{json,js} from the table in 09a8gt-gl-gps.wat.
step gl-declines-gen -- node tools/gen-gl-gps-declines.js --check
# Also refuses an implemented API that Wine's kernel32.spec owns but the
# manifest does not export (tools/kernel32-export-census.js).
step kernel32-gen -- node tools/gen-kernel32-image.js --check
step hash-table quiet -- node tools/check-hash-table.js
# lib/app-file-sizes.generated.js declares the size of every large inline app
# file, and a streamed (httpRange) read rejects a response whose length
# disagrees, so a file replaced on disk without regenerating fails to launch
# (Quake II/III and Moorhuhn, 2026-11-12). Only files present here are judged;
# absent corpus files keep their recorded size.
step app-file-sizes -- node tools/gen-app-file-sizes.js --check
# Hardcoded data-segment offsets in the ordinal-import tables vs. what those
# addresses actually hold.
step data-strings -- node tools/check-data-strings.js
step handler-count -- node tools/check-handler-count.js
# A handler that never pops its stdcall frame corrupts the guest stack, and the
# wild jump only shows up thousands of instructions later. The compiler accepts
# a surplus ')' that closes a function early and orphans its cleanup line, so
# this gate is the thing that catches it — keep it in the build, not on demand.
step handler-esp -- node tools/check-handler-esp.js
# WAT has no boolean type and i32.and is bitwise, so combining an address,
# count, class id or non-bit-0 mask with a predicate can make a true condition
# false based on unrelated low bits. Keep the reviewed Win32-layer sites and
# the general pointer-shaped pattern normalized to explicit 0/1 values.
step logical-and -- node tools/check-wat-logical-and.js
# A handler that returns success while leaving callbacks/output pointers
# untouched fails much later under an unrelated API name. Pin the legacy
# inventory so it can only change deliberately, and forbid dangerous D3D9
# resource/output methods from returning D3D_OK without implementation.
step silent-stubs -- node tools/check-silent-stubs.js
# A GL call whose answer the guest reads on the next instruction has to be a
# command-stream barrier. Buffered, it is not wrong so much as late: the guest
# reads the destination before the batch is submitted and sees what was there
# before. Warcraft III's whole scene drew untextured for exactly this reason.
step gl-barriers -- node tools/check-gl-barriers.js
# Adding a host import to 01-header.wat without regenerating the signature table
# does not break the build or the normal page — it breaks WORKER mode only, and
# it breaks it QUIETLY: the worker's broker builds its import object from this
# JSON, so the missing name arrives as undefined, instantiate() fails with
# "requires a callable", and host.js falls back to single-threaded. Launching an
# app then looks merely slower. Gate it here, where whoever added the import is
# already standing.
step host-import-sigs -- node tools/gen-host-import-sigs.js --check
# Browser scripts and Workers share modules but cache them independently. A
# version drift is valid JavaScript and usually boots, leaving two generations
# of an ABI in one process. Normalize page/Worker URLs, require cache keys on
# shipped script/importScripts edges, and hold host.js's source-artifact key to
# the version that fetched host.js itself. --self-test plants every failure
# class, so broadening the scanner cannot quietly turn it into a no-op.
step cache-versions -- node tools/check-browser-cache-versions.js --self-test
# The committed browser bundle of the toy VM must be reproducible from source.
# It inlines every tools/toyvm module verbatim, so a source edit that skips
# regeneration ships old code to the page while every test stays green on the
# committed bytes — that drift went unnoticed across whole commit windows twice.
step toyvm-bundle -- node tools/toyvm/bundle-browser.js --check
# (The toy VM JS-vs-WAT decoder differential, decode-diff.js --random=20000
# --seed=12345, left the build 2026-11-21 for the unit tier as
# test/test-toyvm-decode-diff-random.js: it reads no src/ and gates nothing in
# the shipped wasm.)
# Every handler's stdcall epilogue, checked against api_table.json's nargs —
# the values are derived from the table now, not typed. `--sync` rewrites any
# that drift.
step esp-epilogue -- node tools/esp-epilogue.js --check
# The WATX compiler under tools/watx-src/ is a vendored copy of ../android-emu,
# and a vendored copy is only trustworthy while somebody can say what it is a
# copy OF. Fail if any imported file's bytes no longer match the SHA-256 the
# import recorded, so a silent edit or an unlogged re-sync cannot ship.
step watx-provenance -- node tools/check-watx-provenance.js
# A struct that has been migrated to a (layout ...) must STAY migrated. Without
# this the tree quietly re-grows hand-spelled field offsets against a record
# whose offsets now live in one place, and the migration undoes itself over
# months. One line per migrated struct — see docs/watx-layout-migration-design.md.
# The gate keys on the BASE SYMBOL, not on the offset literals: grepping for
# `(i32.const 56)` would fire on every unrelated 56 in the file, and a gate that
# cries wolf gets deleted.
step layout-vsock quiet -- node tools/layout-migrate.js --file=src/09d-winsock.wat --layout=VSock \
  --base-local=rec,prec,lrec,crec --base-call='$vsock_rec' --gate
# DxObject (wave 4) — the 32-byte DX_OBJECTS entry, reached through
# $dx_from_this from five files. --skip-func names the functions where a local
# called `$entry` is NOT this record (12-byte D3DIM_STATEBLOCKS records, a
# packed debug key, a PE message-table cursor); base recognition there is by
# call only. Keep this list in step with the one in the wave-4 commit — dropping
# a name from it does not make the gate stricter, it makes the codemod convert
# sites that are not DX objects.
#
# --memarg (the completion wave) — wave 4 could only reach the add-form sites,
# so the 28 that spell the offset in the instruction stayed raw AND STAYED
# INVISIBLE TO THIS GATE. Measured: hand-respelling a converted site as
# `(i32.load offset=4 (local.get $entry))` passed the pre-memarg gate with
# exit 0. It fails now. That is the whole reason the flag is here.
#
# u16 (the 16-bit wave) — a5fc1b72 closed the compiler's field-type set and
# gave u16/s16/s8 real opcodes, so width/height/bpp/pitch at +12/+14/+16/+18
# are declared at their true width and their 64 sites are converted. Until then
# they were `u8 2` for spacing and every access stayed hand-spelled, and THOSE
# SITES WERE INVISIBLE TO THIS GATE for the same reason the memarg ones were:
# the tool's op table had no i32.load16_u, so it did not see them at all.
# Measured: at HEAD with the u8[2] declaration and all 64 raw sites present the
# gate exited 0; with the u16 declaration one planted `(i32.load16_u offset=16
# (local.get $entry))` fails it. layout-migrate.js's FIELD_SIZE table must stay
# in step with the compiler's WATX_LAYOUT_FIELD_TYPES — the two compute the same
# struct offsets independently, and a drift mis-attributes every later field.
#
# THE +12/+16 DWORD SITES IT STILL DECLINES ARE CORRECT AND MUST STAY RAW.
# Those two dwords are UNIONS, like misc0/misc1/misc2: width/height/bpp/pitch is
# the SURFACE arm, while a DirectInput device reads a whole-dword `capacity` at
# +12 and a D3D device a `version` at +16. 59 sites spell i32.load/i32.store
# there and the width mismatch is the only thing telling the two readings apart.
# Widening them to `load.field width` would read two fields as one and label a
# capacity as a width — byte-identically, so the oracle would not catch it.
#
# A GATE'S BLIND SPOT IS NOT ITS FILE LIST. This gate has always named
# 09a8-handlers-directx.wat, and nine raw sites in it went unseen for months
# anyway: $handle_IDirectAnimationDAView_DirectSlot reaches the record through
# locals called $view_entry and $surface_entry, and base recognition is an
# EXACT-STRING set — `surf_entry` is in --base-local, `surface_entry` is not,
# and one character was the whole difference. --base-call could not rescue it
# either, because the call result is stored into a local before it is used. So
# a gate reporting exit 0 over a file it is nominally covering says only that
# it recognized no base there, which is indistinguishable from finding nothing
# wrong. Both locals are assigned SOLELY from $dx_from_this, so provenance is
# derivable and --base-local-from-call is the right instrument — not a wider
# --base-local, which the WndRecord note below explains is how you get seven
# sites labelled as fields of a record they are not in.
DX_LAYOUT_ARGS=(--file=src/09a8-handlers-directx.wat,src/09aa-handlers-d3dim.wat,src/09ab-handlers-d3dim-core.wat,src/09ad-handlers-d3d9.wat,src/09a7-handlers-dispatch.wat
  --layout=DxObject --layout-from=src/09a8-handlers-directx.wat
  --base-local=entry,dst_entry,src_entry,back_entry,parent,surf_entry,pal_entry
  --base-local-from-call=view_entry,surface_entry
  --base-call='$dx_from_this'
  --skip-func='$d3dim_stateblock_create,$d3dim_stateblock_apply,$d3dim_stateblock_capture,$d3dim_stateblock_delete,$d3dim_lights_refresh,$message_table_lookup'
  --memarg)
step layout-dxobject quiet -- node tools/layout-migrate.js "${DX_LAYOUT_ARGS[@]}" --gate
# WndRecord (wave 2) — the 24-byte per-window record. Deliberately NO
# --base-local: 09c0-window-table.wat owns ~20 PARALLEL per-slot tables, and its
# $addr locals also hold MENU_DATA_TABLE, class-long and WND_OWN_DC_TABLE
# pointers. With --base-local the codemod converts 10 sites instead of 3 and
# labels seven of them as fields of a record they are not in — all at offset 0,
# so the bytes never move and the byte-identity oracle cannot catch it. In a
# file with parallel tables, recognize the base by CALL only.
#
# The completion wave keeps that rule and adds the two things wave 2 could not
# have: --memarg (30 of 09c0's own sites spell the offset in the instruction,
# and like DxObject above they were invisible to this gate — a planted
# `(i32.load offset=8 (local.get $ptr))` passed it with exit 0 before), and the
# other two files of the family, 09c3-controls.wat and 09c5-menu.wat.
#
# --base-local-from-call, still NOT --base-local — the parallel-table hazard in
# the comment above is exactly why. That flag accepts `rec`/`addr`/`ptr` only in
# the functions where EVERY assignment to the local is the $wnd_record_addr
# call, so provenance is checked rather than guessed; a plain name match on
# `$addr` is what would have relabelled the MENU_DATA_TABLE and class-long
# pointers as WndRecord.hwnd at offset 0, byte-identically and undetectably.
WND_LAYOUT_ARGS=(--file=src/09c0-window-table.wat,src/09c3-controls.wat,src/09c5-menu.wat
  --layout=WndRecord --layout-from=src/09c0-window-table.wat
  --base-call='$wnd_record_addr' --base-local-from-call=rec,addr,ptr --memarg)
step layout-wndrecord quiet -- node tools/layout-migrate.js "${WND_LAYOUT_ARGS[@]}" --gate

# GdiObject (wave 5) — the 48-byte GDI object record, which is a DISCRIMINATED
# UNION and is now DECLARED as one: a single (layout-union GdiObject) with a
# shared (prefix handle type), six variants and (tag type GdiType). That moved
# three of this gate's old checks out of it entirely, because the compiler can
# no longer emit their violation: a variant that disagrees about the prefix (it
# is written once), variants of differing size (padded to the widest, so
# (size-of ...) pins the table stride whichever one a site reaches for), and a
# union site reading above the prefix (an unknown-field compile error that names
# the owning variant and the cast that would reach it).
#
# What no compiler can decide is WHICH VARIANT a site holds, and that is what
# survives here. All 160 sites are CONVERTED (the .memarg lowering of 009f35de
# is what made that possible), so this gate does ATTRIBUTE **AND** REFUSE-RAW,
# like the other nine — but it is not a layout-migrate --gate line, because a
# union has no single layout to point one at. It is its own tool for that
# reason, and it does four things a --gate line cannot:
#
#   * REFUSE RAW: struct-offset-census.js must find NO hand-spelled offset
#     arithmetic left against `call $gdi_object_record`. Anything it does find
#     is reported with the variant that site should have been spelled as.
#   * every site must spell the variant its ATTRIBUTION names — the wrong-layout
#     check (§6.2), which only became possible once the sites named a layout at
#     all. A bitmap's +24 read as a font's strike compiles perfectly.
#   * a prefix site must spell GdiObject, and nothing else may: those sites have
#     not decided a type yet (they are usually the read that decides), and
#     naming one of the six there claims one they do not have.
#   * the attribution must not contradict the function's own discriminant guard,
#     harvested from the source in BOTH spellings and compared against the tag
#     values THE COMPILER LOWERED from the (enum GdiType ...) — the old gate
#     carried a hand-copied variant->type map here, which is one more table that
#     could drift away from the declaration it describes.
#
# It replaces tools/gdi-variant-gate.js, and reports the identical census on the
# identical tree: 160 sites, 24 prefix, 136 attributed, 23 cross-checked against
# a tag guard, 26 per-arm. Verified to exit 1 on each of six planted failures by
# test/test-union-gate.js, which plants into a COPY of src/ (`--src=DIR`) rather
# than the shared tree. A gate that cannot fail is not a gate.
# (Runs after the compile, below: it reads the lowered unions from
# build/watx-facts.json.)

# ControlState — the per-window control state behind WND_RECORDS.state_ptr, and
# the SECOND union in the tree. It is a harder union than GdiObject: it has no
# shared prefix (even +0 disagrees), no shared size (8..128 bytes) and no
# in-record discriminant at all — the tag is CONTROL_TABLE.class and, in
# practice, which wndproc ran the heap_alloc. So it is declared as 13 variant
# layouts plus ONE partial view (ControlTextState, over the exactly four classes
# that agree on text_buf_ptr@0 / text_len@4 — the GdiPenBrush precedent), and
# there is deliberately no `ControlStateAny`: there is nothing true to put in it.
#
# All 541 sites are converted, so like the GDI gate this both ATTRIBUTES and
# REFUSES RAW, and it is its own tool for the same reason: a union has no single
# layout to point a layout-migrate --gate line at. It does four things:
#
#   * REFUSE RAW, in BOTH spellings — `(i32.add (local.get $sw) (i32.const N))`
#     and `offset=N (local.get $sw)`, over $sw and $state_w.
#   * every converted site must be ATTRIBUTED to a variant by its enclosing
#     function, and must spell the variant that attribution names.
#   * NO DEAD ATTRIBUTION: an entry naming a function that no longer has a site
#     fails, because it reads as coverage it no longer has.
#   * each variant's declared size must match the allocation that pins it, so a
#     field added without moving the heap_alloc is caught.
#
# Verified to exit 1 on each of four plants: a raw memarg site, the same site in
# the add form, a ButtonState field respelled ListBoxState, and a converted site
# added to an unattributed function. A gate that cannot fail is not a gate.
step control-variant-gate quiet -- node tools/control-variant-gate.js

# TthPoint (the first MEMARG wave) — the 28-byte hinted-point record. --memarg
# is what makes this family convertible at all: 53 of its 72 sites spell the
# offset in the instruction, and those lower through `load.field.memarg`, a
# different encoding from the add form. It is opt-in per family on purpose —
# VSock, WndRecord and DxObject above all still carry unconverted memarg sites,
# and passing --memarg to their gates would fail them without anyone having
# asked for a conversion.
#
# --base-local-from-call, NOT --base-local: `$a` has 26 assignments in this file
# and 2 of them are points, `$b` has 16 and 2. A name match would label 24 and
# 14 unrelated sites as fields of TthPoint, byte-identically, so the oracle
# could never catch it. This flag accepts a local only in the functions where
# EVERY assignment to it is the base call.
TTH_LAYOUT_ARGS=(--file=src/10c1-truetype-hint.wat --layout=TthPoint
  --base-call='$tth_point' --base-local-from-call=p,point,pt,a,b,pa0,pa1,pb0,pb1 --memarg)
step layout-tthpoint quiet -- node tools/layout-migrate.js "${TTH_LAYOUT_ARGS[@]}" --gate

# GdiDcState — the 96-byte per-HDC state slot, reached through
# $gdi_dc_state_entry. --memarg: every one of its 38 convertible sites spells
# the offset in the instruction, so without it this family converts nothing.
#
# --base-local-from-call, NOT --base-local, and the reason is inside the
# accessor itself: $gdi_dc_state_entry's own `$p` walks the table AND is the
# scan cursor, and `$dc` in 10f/10b is also used for host DC descriptors and
# for $gdi_surface_descriptor's `$desc` block, which has an unrelated field at
# +36. Every one of those would have converted byte-identically under a name
# match. Provenance declines them and converts only the 38 the call proves.
#
# The remaining raw sites are all inside $gdi_dc_state_entry, which BUILDS the
# record ($empty/$p are computed from the table base, not returned by the call)
# — the same constructor-shaped decline TthPoint has. Do not "fix" those by
# adding --base-local; that would trade a checkable derivation for a name.
GDI_DC_LAYOUT_ARGS=(--file=src/10f-gdi-dc.wat,src/10b-gdi-font.wat,src/10c-truetype.wat
  --layout=GdiDcState --layout-from=src/10f-gdi-dc.wat
  --base-call='$gdi_dc_state_entry' --base-local-from-call=dc,entry --memarg)
step layout-gdidcstate quiet -- node tools/layout-migrate.js "${GDI_DC_LAYOUT_ARGS[@]}" --gate

# LoopOp — the 8-byte threaded-code op HEADER, as $te writes it, read at decode
# time through $loop_op_at. --memarg because 85 of the 167 convertible sites
# spell the offset in the instruction; --base-local-from-call because $p is a
# general-purpose scratch name in this file and only the functions where every
# assignment to it is the base call may be converted (12 of them qualify).
#
# This gate covers the header ONLY, and that is the finding of the wave rather
# than a shortcut: the words at +8 and beyond are a discriminated union keyed by
# the handler index at +0, with per-handler arity and no length field — +8 is a
# fall-through for Jcc but the branch target for LOOP, a SIB info word for the
# indexed forms and a bare disp32 for the _ro family. The declaration beside
# $loop_op_at carries the evidence. --gate is safe over that union because an
# undeclared offset is not a convertible site, so those 76 hand-spelled reads
# neither fail the build nor get silently attributed to a field they are not.
LOOPOP_LAYOUT_ARGS=(--file=src/07b-loop-match.wat --layout=LoopOp
  --base-call='$loop_op_at' --base-local-from-call=p,x --memarg)
step layout-loopop quiet -- node tools/layout-migrate.js "${LOOPOP_LAYOUT_ARGS[@]}" --gate

# PaintRect — the 16-byte slot of the PAINT_SCRATCH ring, handed out by
# $paint_scratch_take. A plain Win32 RECT: $paint_rect writes l/t/r/b in that
# order and every reader takes them back the same way.
#
# COMPLETE. edf55a7a covered the four files that were unclaimed when that wave
# ran and deferred five more that other lanes were holding; 09c3, 09c5, 09a8 and
# 13-exports were freed afterwards and are converted and listed here (27 more
# sites), and 09a5 turned out to carry no raw site at all. Every file of the
# family is now gated. A file missing from this list is silently ungated, so add
# one the day a new file reaches this record.
#
# THREE sites inside these listed files stay raw ON PURPOSE, and each carries a
# comment at the site saying so. The ring hands out 16 opaque bytes and what
# they MEAN is the caller's business, so not every slot is a RECT:
#   * 09b-dispatch.wat passes the slot straight to $w2g as an address and never
#     names a field at all;
#   * 09c3 $statusbar_wndproc builds an "X, Y" string in one, writing a comma at
#     a RUNTIME offset;
#   * 09c5 $menu_draw_submenu_arrow stores the single byte '>' in one.
# The last two are i32.store8 at +0, which is exactly why the codemod declines
# them — the access width disagrees with the i32 field — rather than naming a
# rect edge for a character. $coord_w and $glyph are deliberately absent from
# --base-local-from-call for the same reason.
PAINT_RECT_LAYOUT_ARGS=(--file=src/10-helpers.wat,src/09a-handlers.wat,src/09c4-defwndproc.wat,src/09b-dispatch.wat,src/09c3-controls.wat,src/09c3-controls3-color-dialog.wat,src/09c5-menu.wat,src/09a8-handlers-directx.wat,src/13-exports.wat
  --layout=PaintRect --layout-from=src/10-helpers.wat
  --base-call='$paint_scratch_take' --base-local-from-call=rect,p,box,brect --memarg)
step layout-paintrect quiet -- node tools/layout-migrate.js "${PAINT_RECT_LAYOUT_ARGS[@]}" --gate

# GdiDcPath — the 16-byte GDI_DC_PATH_TABLE slot, one per HDC with a path open
# or closed, reached through $gdi_dc_path_entry. All four fields are i32, so the
# u16/s16/s8 types added in a5fc1b72 do not apply to this record.
#
# --base-local-from-call is LOAD-BEARING HERE more than anywhere else in this
# block: 10d reaches THREE different record tables through a local named
# $entry — $gdi_dc_path_entry, $gdi_dc_clip_entry and $gdi_dc_system_clip_entry
# — and all three are small records whose low offsets would convert
# byte-identically under a name match, with the oracle unable to say a word.
# Provenance converts the 20 path functions and declines all 12 clip ones.
#
# The comment above $gdi_dc_path_discard documents a SECOND record: the
# count/capacity/figure-start/flags header of the guest point buffer this one
# points at. Different base ($g2w of buffer), NOT covered by this gate, and a
# good candidate for a later wave.
GDI_PATH_LAYOUT_ARGS=(--file=src/10d-gdi-region-path.wat --layout=GdiDcPath
  --base-call='$gdi_dc_path_entry' --base-local-from-call=entry --memarg)
step layout-gdidcpath quiet -- node tools/layout-migrate.js "${GDI_PATH_LAYOUT_ARGS[@]}" --gate

# Rect (wave 6, the FIRST CLASS-C family) — the Win32 RECT, in GUEST memory.
# Everything above this line describes a record the emulator itself owns. This
# one does not: the address comes out of $g2w, so the bytes are the
# application's, and the four offsets are Microsoft's. The declaration in
# src/09a-handlers.wat therefore carries the FROZEN marker and the gate below
# it is TWO gates, not one.
#
# GATE (a) — the layout's offsets may not move. gen-layout-offsets.js --check,
# a few lines down, compares every declared layout against the committed
# tools/layout-offsets.json and treats movement of a FROZEN one as a build
# failure rather than something to regenerate. A guest binary compiled in 1998
# already contains the instruction that reads RECT.bottom at +12; changing that
# is a wire-format change that traps nowhere and misreads every app at once.
#
# GATE (b) — no NEW raw site, in EITHER spelling. The --gate line below is the
# usual §6.1 back-stop and --memarg is what makes it see both: 111 of the 206
# converted sites spell the offset in the instruction, and a gate without the
# flag is blind to exactly those. Verified to exit 1 on a planted
# `(i32.load (i32.add (local.get $rect_w) (i32.const 4)))` AND on a planted
# `(i32.load offset=4 (local.get $rect_w))`.
#
# --only-func IS THE WHOLE POINT OF THIS BLOCK, and it is why class C does not
# scale the way class A did. For every family above, --base-call NAMES the
# record: a pointer out of $vsock_rec is a VSock and nothing else. Class C has
# ONE accessor for every guest structure in the tree, so `--base-call=$g2w`
# proves a local holds a guest pointer and says NOTHING about which struct it
# points at. In this file alone, read at +0/+4/+8/+12 off a $g2w'd local:
# $handle_GetSystemDirectoryA's `$dst` is an ANSI path buffer,
# $handle_CoCreateGuid's `$wa` is a GUID, $handle_GetLogicalDriveStringsW's
# `$buf` is UTF-16 text. All three are byte-identically convertible and all
# three would be lies, and the byte-identity oracle cannot say a word about a
# name (that is the design doc's §10 wave-4 finding, one class down).
#
# So the attribution is EXTERNAL EVIDENCE: every function named below takes an
# LPRECT at that argument position per the Win32 SDK signature. That list is
# the reviewable artifact of this wave. Adding a name to it is a claim about an
# API's prototype, and it must be checked against the SDK, not against whether
# the build still passes — it always will.
#
# Two sites inside $handle_ScrollWindowEx stay raw and the codemod is right to
# decline them: an `(i64.store ... (i64.const 0))` pair-zeroes left+top and
# right+bottom as two 8-byte writes. Calling an 8-byte store a 4-byte field
# would be the §3.1 widening mistake, so they need an i64 pair spelling that
# does not exist, not a conversion.
RECT_LAYOUT_ARGS=(--file=src/09a-handlers.wat,src/09a5d-handlers-windowpos.wat --layout=Rect
  --base-call='$g2w' --base-local-from-call=rc,wa,rect,rect_w,r,dst,src,s1,s2,a,b,p
  --only-func='$handle_InvalidateRect,$handle_ValidateRect,$handle_GetUpdateRect,$handle_RedrawWindow,$handle_FillRect,$handle_FrameRect,$handle_InvertRect,$handle_DrawEdge,$handle_DrawFocusRect,$handle_DrawFrameControl,$handle_DrawCaptionTempA,$draw_text_ex,$handle_OffsetRect,$handle_InflateRect,$handle_CopyRect,$handle_IntersectRect,$handle_UnionRect,$handle_SubtractRect,$handle_IsRectEmpty,$handle_EqualRect,$handle_PtInRect,$handle_AdjustWindowRectEx,$handle_MapDialogRect,$handle_ScrollWindowEx,$handle_ClipCursor,$handle_MonitorFromRect'
  --memarg)
step layout-rect quiet -- node tools/layout-migrate.js "${RECT_LAYOUT_ARGS[@]}" --gate

# Point (wave 6, the SECOND CLASS-C family) — the Win32 POINT, in GUEST memory.
# Same two gates as Rect above: (a) gen-layout-offsets.js --check refuses any
# movement of the FROZEN offsets, a few lines down; (b) this --gate line refuses
# a new raw site, and --memarg is what makes it see the `offset=4` spelling as
# well as the `(i32.add … (i32.const 4))` one. Verified to exit 1 on a planted
# `(i32.load (i32.add (local.get $pt) (i32.const 4)))` AND on a planted
# `(i32.load offset=4 (local.get $pt))` inside $handle_ClientToScreen.
#
# --only-func is the reviewable artifact, exactly as for Rect: every name below
# takes an LPPOINT at that argument position per the Win32 SDK signature, and
# adding one is a claim about a prototype that must be checked against the SDK
# and not against whether the build still passes — it always will. The trap is
# sharper at eight bytes than at sixteen: in 09a7-handlers-dispatch.wat,
# $handle_GetDCOrgEx (LPPOINT, listed) and $handle_QueryPerformanceCounter
# (LARGE_INTEGER, deliberately absent) write +0/+4 off a $g2w'd local named
# `$wa` four lines apart, and both would convert byte-identically.
#
# ONLY 18 SITES, and the reason is worth knowing before anyone scopes wave 7:
# nearly every guest POINT in this tree is touched through the $gs32/$gl32
# guest accessors, which take a GUEST address and are calls — not loads and
# stores on a $g2w'd local, which is the only thing the layout system can
# describe. GetCursorPos, Get/Set/OffsetViewportOrgEx, Get/Set/OffsetWindowOrgEx,
# GetCurrentPositionEx, GetBrushOrgEx, DPtoLP and LPtoDP all take an LPPOINT and
# are all out of reach for that reason, and GetCaretPos for the narrower one
# that its base is an inline `(call $g2w …)` per access with no local to name.
# See the declaration comment in src/09a-handlers.wat.
#
# --base-local (as opposed to --base-local-from-call) is used for two of the six
# functions and it is deliberate: $handle_MapWindowPoints walks its POINT array
# with `p = p + 8`, and $handle_PolylineTo indexes the last element as
# `last = p + (n-1)*8`, so neither local is assigned from $g2w on EVERY path and
# the provenance check cannot pass them. --only-func is what keeps that safe:
# inside those two functions the local is a POINT* on every path there is.
POINT_LAYOUT_ARGS=(--file=src/09a-handlers.wat,src/09a4-handlers-gdi.wat,src/09a5d-handlers-windowpos.wat,src/09a7-handlers-dispatch.wat
  --layout=Point --layout-from=src/09a-handlers.wat
  --base-call='$g2w' --base-local-from-call=pt,wa --base-local=p,last
  --only-func='$handle_ClientToScreen,$handle_ScreenToClient,$handle_SetBrushOrgEx,$handle_MapWindowPoints,$handle_GetDCOrgEx,$handle_PolylineTo'
  --memarg)
step layout-point quiet -- node tools/layout-migrate.js "${POINT_LAYOUT_ARGS[@]}" --gate

# The offsets a (layout ...) declares, checked against the committed record in
# tools/layout-offsets.json — docs/watx-layout-migration-design.md §6.2/§7.
#
# Two failures, and they are not the same failure. A layout that is merely
# STALE (a new one added, a field renamed, prose reworded) says "run
# gen-layout-offsets.js --write". A layout marked FROZEN whose fields MOVED is
# an ABI break and says so instead: those offsets belong to the guest, and
# --write REFUSES to record the change without --force-unfreeze, so the
# guarantee is not one regeneration away from being erased by whoever broke it.
#
# It is also the answer to the question the migration otherwise makes
# unanswerable. `tools/find_field.js` says the guest writes [esi+0x38]; the
# number used to be greppable and now is not. `node tools/gen-layout-offsets.js
# --at=VSock:0x38` prints the field, and with no arguments it prints the whole
# table.
# (Runs after the compile, below: it reads the lowered layouts from
# build/watx-facts.json.)

# From the src/main.watx include list, not a shell glob: combined.wat must be
# the same sequence the real compile resolves, or every function index in it
# names the wrong function. Nothing in the build reads it any more; it is still
# written because tools grep it and func-index names functions from it.
step concat-wat -- node tools/concat-wat.js
# (check-parens.js over build/combined.wat left the build 2026-11-21: the
# compiler is authoritative for syntax and labels and names the file and line,
# and check-wat-fragments.js above already holds per-file paren balance. Run it
# by hand for its targeted diagnostics: node tools/check-parens.js
# build/combined.wat.)

# build/wine-assembly.wasm is compiled by the vendored WATX compiler. The
# legacy lib/compile-wat.js rollback is RETIRED (2026-08-31, the M6
# symbolization wave): the tree contains region-symbolic spellings legacy
# compiles to runtime traps, so build-compile-wat.js hard-errors on
# WINE_WAT_COMPILER=legacy. See docs/watx-region-safety-design.md §11.
#
# build/combined.wat is still written from the same include list: it is the grep
# / check-parens / func-index surface and is never itself compiled.
#
# after= lists the gates whose failure means this compile would be building the
# wrong inputs: the include list and per-file balance, the compiler's own
# provenance, the region declaration set, and the generated sources it
# compiles (api table, dispatch table, hash table, KERNEL32 image, Big5 table).
# Every other gate runs BESIDE it; a failure there kills it.
COMPILE_AFTER=manifest,fragments,watx-provenance,region-decls,api-table,api-table-gen,dispatch-gen,hash-table,kernel32-gen,big5-gen
# Keep V8 from retaining dead compiler objects until its host-sized default
# heap limit. The two artifact passes fit in 384 MiB; collecting within that
# heap keeps Linux RSS within the unchanged cross-host build budget. This
# applies only to the compiler, and still fails on genuine live-heap growth.
# The young generation is capped too: V8's default new space grows with the
# allocation rate (Node 24: --scavenger-max-new-space-capacity-mb=32, doubled
# without pointer compression, which Node ships), and the compiler drives it to
# the top, so peak heapTotal was ~310 MiB against ~140 MiB at a small cap, the
# difference nursery garbage. With protectClosure's summary scan this cuts
# compiler peak RSS ~510 -> ~350 MB (M1) and ~505 -> ~305 MB (linux-x64).
# 8, not smaller: 4 MiB measured the same RSS but ~1100 scavenges instead of
# ~600 and +10-15% compile CPU on linux-x64; 8 adds ~0.45 s of scavenge
# pause on the M1 (~2%) and measured +2-4% CPU, inside the shared box's noise.
# (scratch/runs/20261210T1500Z-watx-memory)
# `instr`: the runner reads the instructions this compile retires (darwin
# /usr/bin/time -l, linux perf stat when available) from the same run; that,
# not CPU time, is what the budget judges where the baseline has a count.
# --max-optimized-bytecode-size: TurboFan spent ~150 MB optimizing the one huge
# generateWasmSteps. Skipping functions that size took the compile's peak RSS
# from 373-421 to 227-237 MB with no CPU cost (5 runs each, linux-x64,
# scratch/runs/20270101-test-speed/boat13).
step compile after=$COMPILE_AFTER early kill instr -- node --max-old-space-size=384 --max-semi-space-size=8 \
  --max-optimized-bytecode-size=12000 tools/build-compile-wat.js
# The budget gate's yardstick: a fixed CPU workload measured in the same minute
# as the compile, so compile CPU can be judged in units that a loaded box does
# not move. `last`: it waits for every gate and runs beside the compile's
# tail, when the two share the box with nothing else of ours. Started with
# the gates it measured the gates, not the box (they push it onto the
# efficiency cores), and the units swung 254-337 while compile CPU held 22 s.
step calibrate last -- node tools/build-calibrate.js

# Declaration-only gates, moved here from above because they read what the
# compile already resolved (build/watx-facts.json, docs/watx-facts.md) instead
# of re-parsing the tree. Each falls back to computing the answer itself when
# the facts do not match src/ and the compiler byte for byte, so the ORDER is
# about speed, never about correctness. See their comment blocks above.
step union-gate after=compile quiet -- node tools/union-gate.js
step layout-offsets after=compile -- node tools/gen-layout-offsets.js --check

# Two (data ...) segments that cover the same byte: the later one wins at
# instantiation and eats the earlier one's NUL terminator, which turns a
# string compare into a compare against the concatenation of both strings.
# check-data-strings.js reads the source, so it cannot see this -- only the
# compiled module can.
step wasm-data-overlaps after=compile -- node tools/wasm-data.js build/wine-assembly.wasm --overlaps

# Run everything declared above. The preload counts src/ bytes read and records
# per-process CPU/RSS; NODE_OPTIONS carries it to every node the steps start,
# and is set here only, for this one command.
BUILD_RECORDS="$PWD/build/build-records.jsonl"
: > "$BUILD_RECORDS"
WINE_BUILD_RECORDS="$BUILD_RECORDS" \
  NODE_OPTIONS="${NODE_OPTIONS:+$NODE_OPTIONS }--require=\"$PWD/tools/build-read-counter.js\"" \
  node tools/build-run-steps.js "$STEPS_LIST"

# The build's own cost, against tools/build-budget.json (see that tool's head).
# Over budget = fix the build, don't raise the baseline.
node tools/check-build-budget.js

ls -la build/wine-assembly.wasm
