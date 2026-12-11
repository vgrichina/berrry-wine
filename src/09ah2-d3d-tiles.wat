;; ============================================================
;; Tiled replay of queued software raster draws (EXPERIMENT, default off).
;; Design and measurements: docs/software-raster-tiled-design.md.
;;
;; The JS Device (lib/d3d-raster-tiles.js) queues a run of prepared draw
;; contexts on one colour/depth target instead of rasterizing each at once.
;; A flush replays them TILE BY TILE: for every screen tile, every queued
;; context in submission order, with $d3d_software_prepare clamping each
;; triangle's bounding box to the tile. Tiles are even-aligned and every
;; quad of a triangle keeps the grid it has untiled (bbox min & -2), so a
;; pixel sees exactly the fragments it saw before, in the same order, with
;; the same 2x2 helper lanes: the result is bit-identical by construction.
;; Sample counts are summed per context; early depth reject is per step call
;; and only skips quads that cannot change anything, so it stays exact.
;;
;; Binning. Before the tiles run, the coordinator prepares every queued
;; triangle once, untiled ($d3d_tiles_bin_count / _fill), and files it under
;; each tile its bounding box touches, as runs of consecutive triangles of one
;; context. A tile then steps only its own runs (cursor +128 = run start, the
;; index count +48 = run end for the call). A triangle prepare rejects
;; untiled (culled, degenerate, off-viewport) is filed nowhere; the tile's own
;; prepare still clamps every filed one, so binning only removes work that
;; the unbinned replay rejected anyway. Without bins (job +48 = 0) a tile
;; re-prepares every triangle of every context, as the first experiment did.
;;
;; Workers. A context is mutable while it rasterizes (cursor, triangle
;; scratch, the pixel VM's register banks), so every participant replays
;; its own CLONE of each context: the 288-byte header plus the pixel VM
;; context minus the temp registers its program cannot reach (the VM's +28),
;; with the two kinds of self-pointer inside the VM context
;; (sampler+36 -> its mip record, mip record+8 -> its level table) moved to
;; the copy. Vertices, indices, programs, textures and the targets stay
;; shared and are only read, except target pixels, which belong to exactly
;; one tile and so to exactly one participant at a time.
;;
;; Job (64 bytes, shared): +0 next tile (atomic), +4 tile count, +8 tiles
;; (x0,y0,x1,y1 i32 each, x0/y0 even, x1/y1 inclusive), +12 contexts per
;; participant, +16 clone table (participant p's contexts at +p*count*4),
;; +20 participants finished (atomic), +24 first error status (atomic),
;; +28 tiles finished (atomic), +32 generation (atomic, helpers wait on it),
;; +36 participants, +40 stop flag, +44 ready helpers (bit per part, atomic),
;; +48 bin table (0 = unbinned; tile t's runs: first +t*8, count +t*8+4),
;; +52 runs (12 bytes: context index, first index, end index), +56 tile size,
;; +60 helpers that have left (atomic; the coordinator waits on it at stop).
;;
;; Scheduling (docs/software-raster-tiled-design.md "Assignment and
;; partitioning"). A job's tiles are work ITEMS: rectangles, each optionally
;; with a row mask. Which participant runs which item never changes a pixel:
;; every pixel belongs to exactly one item and sees its fragments in
;; submission order there.
;; +64 policy: 0 = one shared cursor (+0) over the claim order; 1 = a
;;     contiguous range of the claim order per participant (+76).
;; +68 steal: policy 1 only -- a participant whose range is empty takes the
;;     LAST slot of another participant's range (the owner takes the first).
;; +72 claim order (0 = identity): u32 per claim slot -> item index.
;; +76 ranges: participant p at +p*8 = {next, end} claim slots, one i64 so
;;     the owner (front) and a thief (back) race by compare-exchange.
;; +80 row shift (0 = off): item k walks only quad rows y with
;;     ((y >> shift) mod (+84)) = k mod (+84) -- scanline interleave.
;; +88 bin tile height (0 = the width, +56).
;; +92 cost table (0 = none): u32 per item, filled by the bin count pass with
;;     the clamped bounding-box area of every triangle filed there.
;; +96 context bounds (0 = none): f32 x0,y0,x1,y1 per context
;;     (d3d_tiles_bounds); an unbinned item skips a context they miss.
;; The job block is 128 bytes.
;; ============================================================

;; The clamp rectangle ($d3d_tile_x0/y0/x1/y1) lives in 09ah-d3d-software.wat,
;; beside its only reader, so fragment-built test modules without this file compile.

(func (export "d3d_tiles_clone_bytes") (result i32)
  (i32.add (i32.const 288) (call $d3d_shader_vm_context_bytes)))

;; Copy a raster-ready context (status 1, nothing rasterized yet) to $dst,
;; which holds d3d_tiles_clone_bytes. 1 on success, 0 when $ctx is not ready.
;; Temp registers past the program's reachable span (VM +28) are never read,
;; so they are not copied: the clone's tail of the temp bank is left as is.
(func (export "d3d_tiles_clone") (param $ctx i32) (param $dst i32) (result i32)
  (local $vm i32) (local $copy i32) (local $delta i32) (local $stage i32) (local $p i32) (local $v i32) (local $temps i32)
  (if (i32.eqz (call $d3d_shader_vm_range (local.get $ctx) (i32.const 288))) (then (return (i32.const 0))))
  (if (i32.or (i32.ne (i32.load (local.get $ctx)) (i32.const 0x44535031))
      (i32.or (i32.ne (i32.load offset=140 (local.get $ctx)) (i32.const 1))
        (i32.or (i32.load offset=128 (local.get $ctx)) (i32.load offset=192 (local.get $ctx)))))
    (then (return (i32.const 0))))
  (local.set $vm (i32.load offset=148 (local.get $ctx)))
  (if (i32.eqz (call $d3d_shader_vm_range (local.get $vm) (call $d3d_shader_vm_context_bytes))) (then (return (i32.const 0))))
  (local.set $copy (i32.add (local.get $dst) (i32.const 288)))
  (local.set $temps (i32.load offset=28 (local.get $vm)))
  (if (i32.gt_u (local.get $temps) (i32.const 8192)) (then (local.set $temps (i32.const 8192))))
  (memory.copy (local.get $dst) (local.get $ctx) (i32.const 288))
  ;; Header (32) and the reachable temps, then everything from bank 1 on.
  (memory.copy (local.get $copy) (local.get $vm) (i32.add (i32.const 32) (local.get $temps)))
  (memory.copy (i32.add (local.get $copy) (i32.const 8224)) (i32.add (local.get $vm) (i32.const 8224))
    (i32.sub (call $d3d_shader_vm_context_bytes) (i32.const 8224)))
  (i32.store offset=148 (local.get $dst) (local.get $copy))
  (i64.store offset=240 (local.get $dst) (i64.const 0))
  (local.set $delta (i32.sub (local.get $copy) (local.get $vm)))
  (loop $stages
    (local.set $p (i32.add (call $d3d_shader_vm_sampler (local.get $copy) (local.get $stage)) (i32.const 36)))
    (local.set $v (i32.load (local.get $p)))
    (if (i32.lt_u (i32.sub (local.get $v) (local.get $vm)) (call $d3d_shader_vm_context_bytes)) (then
      (i32.store (local.get $p) (i32.add (local.get $v) (local.get $delta)))))
    (local.set $p (i32.add (call $d3d_shader_vm_mip (local.get $copy) (local.get $stage)) (i32.const 8)))
    (local.set $v (i32.load (local.get $p)))
    (if (i32.lt_u (i32.sub (local.get $v) (local.get $vm)) (call $d3d_shader_vm_context_bytes)) (then
      (i32.store (local.get $p) (i32.add (local.get $v) (local.get $delta)))))
    (local.set $stage (i32.add (local.get $stage) (i32.const 1)))
    (br_if $stages (i32.lt_u (local.get $stage) (i32.const 6))))
  (i32.const 1))

;; After every tile ran: publish a clone's sample count into its original and
;; mark the original complete, as one untiled run would have left it.
(func (export "d3d_tiles_merge") (param $ctx i32) (param $clone i32)
  (i64.store offset=240 (local.get $ctx)
    (i64.add (i64.load offset=240 (local.get $ctx)) (i64.load offset=240 (local.get $clone))))
  (i32.store offset=140 (local.get $ctx) (i32.const 0)))

;; After a successful job: an original whose triangles no tile ran (all
;; binned nowhere -- culled or off-viewport) still ends complete, as an
;; untiled run that rejected every triangle leaves it.
(func (export "d3d_tiles_done") (param $ctx i32)
  (if (i32.eq (i32.load offset=140 (local.get $ctx)) (i32.const 1)) (then
    (i32.store offset=140 (local.get $ctx) (i32.const 0)))))

;; ── Binning ────────────────────────────────────────────────────────────
;; Tile index of pixel ($x,$y): tiles are row-major from (0,0), $size square,
;; $cols across (the JS builds them that way).
(func $d3d_tiles_cols (param $job i32) (result i32)
  (local $n i32) (local $w i32)
  ;; Columns = tiles in the first row: count tiles until y0 changes.
  (local.set $n (i32.load offset=4 (local.get $job)))
  (block $done (loop $row
    (br_if $done (i32.ge_u (local.get $w) (local.get $n)))
    (br_if $done (i32.ne (i32.load offset=4 (i32.add (i32.load offset=8 (local.get $job)) (i32.shl (local.get $w) (i32.const 4))))
      (i32.const 0)))
    (local.set $w (i32.add (local.get $w) (i32.const 1))) (br $row)))
  (local.get $w))

;; Pass $fill 0: prepare every queued triangle once (untiled), record its tile
;; rectangle (4 x u16, 0xffff = filed nowhere) at $rects, and count the runs
;; each tile gets into the bin table (job +48, zeroed here). Returns the total
;; number of runs. Pass $fill 1: lay the runs out (job +52) from those counts.
;; Contexts are walked in submission order and triangles in index order, so a
;; tile's runs come out in exactly the order an unbinned replay meets them.
(func $d3d_tiles_bin (param $job i32) (param $rects i32) (param $fill i32) (result i32)
  (local $bins i32) (local $runs i32) (local $size i32) (local $cols i32) (local $rows i32) (local $tiles i32)
  (local $count i32) (local $list i32) (local $i i32) (local $c i32) (local $t i32) (local $end i32)
  (local $r i32) (local $tx i32) (local $ty i32) (local $tx0 i32) (local $tx1 i32) (local $ty1 i32)
  (local $b i32) (local $run i32) (local $total i32) (local $key i32) (local $at i32)
  (local $sizey i32) (local $cost i32) (local $rect i32) (local $w i32) (local $h i32)
  (local.set $bins (i32.load offset=48 (local.get $job)))
  (local.set $runs (i32.load offset=52 (local.get $job)))
  (local.set $size (i32.load offset=56 (local.get $job)))
  (local.set $sizey (select (i32.load offset=88 (local.get $job)) (local.get $size) (i32.load offset=88 (local.get $job))))
  (local.set $cost (select (i32.load offset=92 (local.get $job)) (i32.const 0) (i32.eqz (local.get $fill))))
  (if (local.get $cost) (then (memory.fill (local.get $cost) (i32.const 0) (i32.shl (i32.load offset=4 (local.get $job)) (i32.const 2)))))
  (local.set $tiles (i32.load offset=4 (local.get $job)))
  (local.set $cols (call $d3d_tiles_cols (local.get $job)))
  (if (i32.eqz (local.get $cols)) (then (return (i32.const 0))))
  (local.set $rows (i32.div_u (local.get $tiles) (local.get $cols)))
  (local.set $count (i32.load offset=12 (local.get $job)))
  (local.set $list (i32.load offset=16 (local.get $job)))
  ;; Bin table during the passes: +0 first run (fill) / last key (count),
  ;; +4 runs so far. The count pass starts from zero; the fill pass from the
  ;; prefix sums of the counts.
  (if (i32.eqz (local.get $fill))
    (then (memory.fill (local.get $bins) (i32.const 0) (i32.shl (local.get $tiles) (i32.const 3))))
    (else
      (local.set $b (i32.const 0))
      (block $sums (loop $sum
        (br_if $sums (i32.ge_u (local.get $b) (local.get $tiles)))
        (local.set $at (i32.add (local.get $bins) (i32.shl (local.get $b) (i32.const 3))))
        (local.set $run (i32.load offset=4 (local.get $at)))
        (i32.store (local.get $at) (local.get $total))
        (i32.store offset=4 (local.get $at) (i32.const 0))
        (local.set $total (i32.add (local.get $total) (local.get $run)))
        (local.set $b (i32.add (local.get $b) (i32.const 1))) (br $sum)))
      (local.set $total (i32.const 0))))
  (local.set $r (local.get $rects))
  (block $contexts_done (loop $contexts
    (br_if $contexts_done (i32.ge_u (local.get $i) (local.get $count)))
    (local.set $c (i32.load (i32.add (local.get $list) (i32.shl (local.get $i) (i32.const 2)))))
    (local.set $end (i32.load offset=48 (local.get $c)))
    (local.set $t (i32.const 0))
    (block $tris_done (loop $tris
      (br_if $tris_done (i32.ge_u (local.get $t) (local.get $end)))
      (if (i32.eqz (local.get $fill)) (then
        (i32.store offset=128 (local.get $c) (local.get $t))
        (if (call $d3d_software_prepare (local.get $c))
          (then
            (i32.store16 (local.get $r) (i32.div_u (i32.load offset=176 (local.get $c)) (local.get $size)))
            (i32.store16 offset=2 (local.get $r) (i32.div_u (i32.load offset=184 (local.get $c)) (local.get $sizey)))
            (i32.store16 offset=4 (local.get $r) (i32.div_u (i32.load offset=180 (local.get $c)) (local.get $size)))
            (i32.store16 offset=6 (local.get $r) (i32.div_u (i32.load offset=188 (local.get $c)) (local.get $sizey))))
          (else (i32.store16 (local.get $r) (i32.const 0xffff))))
        ;; As $d3d_software_step leaves a rejected or finished triangle.
        (i32.store offset=252 (local.get $c) (i32.and (i32.load offset=252 (local.get $c)) (i32.const 127)))
        (i32.store offset=192 (local.get $c) (i32.const 0))))
      (if (i32.ne (i32.load16_u (local.get $r)) (i32.const 0xffff)) (then
        (local.set $tx0 (i32.load16_u (local.get $r)))
        (local.set $tx1 (i32.load16_u offset=4 (local.get $r)))
        (local.set $ty1 (i32.load16_u offset=6 (local.get $r)))
        (if (i32.ge_u (local.get $tx1) (local.get $cols)) (then (local.set $tx1 (i32.sub (local.get $cols) (i32.const 1)))))
        (if (i32.ge_u (local.get $ty1) (local.get $rows)) (then (local.set $ty1 (i32.sub (local.get $rows) (i32.const 1)))))
        ;; key: this triangle; a tile whose last filed triangle is the
        ;; previous one of this context extends that run.
        (local.set $key (i32.add (i32.shl (i32.add (local.get $i) (i32.const 1)) (i32.const 20)) (local.get $t)))
        (local.set $ty (i32.load16_u offset=2 (local.get $r)))
        (block $rows_done (loop $tile_rows
          (br_if $rows_done (i32.gt_u (local.get $ty) (local.get $ty1)))
          (local.set $tx (local.get $tx0))
          (block $cols_done (loop $tile_cols
            (br_if $cols_done (i32.gt_u (local.get $tx) (local.get $tx1)))
            (local.set $at (i32.add (local.get $bins)
              (i32.shl (i32.add (i32.mul (local.get $ty) (local.get $cols)) (local.get $tx)) (i32.const 3))))
            (if (i32.eqz (local.get $fill))
              (then
                (if (i32.ne (i32.load (local.get $at)) (i32.sub (local.get $key) (i32.const 3))) (then
                  (i32.store offset=4 (local.get $at) (i32.add (i32.load offset=4 (local.get $at)) (i32.const 1)))
                  (local.set $total (i32.add (local.get $total) (i32.const 1)))))
                (i32.store (local.get $at) (local.get $key))
                ;; Cost: the triangle's clamped bounding box inside this tile.
                (if (local.get $cost) (then
                  (local.set $rect (i32.add (i32.load offset=8 (local.get $job))
                    (i32.shl (i32.add (i32.mul (local.get $ty) (local.get $cols)) (local.get $tx)) (i32.const 4))))
                  ;; Area of [max(lo), min(hi)] on each axis (f32: exact for screen coordinates).
                  (local.set $w (i32.trunc_sat_f32_s (f32.sub
                    (f32.min (f32.convert_i32_s (i32.load offset=180 (local.get $c))) (f32.convert_i32_s (i32.load offset=8 (local.get $rect))))
                    (f32.max (f32.convert_i32_s (i32.load offset=176 (local.get $c))) (f32.convert_i32_s (i32.load (local.get $rect)))))))
                  (local.set $h (i32.trunc_sat_f32_s (f32.sub
                    (f32.min (f32.convert_i32_s (i32.load offset=188 (local.get $c))) (f32.convert_i32_s (i32.load offset=12 (local.get $rect))))
                    (f32.max (f32.convert_i32_s (i32.load offset=184 (local.get $c))) (f32.convert_i32_s (i32.load offset=4 (local.get $rect)))))))
                  (if (i32.and (i32.ge_s (local.get $w) (i32.const 0)) (i32.ge_s (local.get $h) (i32.const 0))) (then
                    (local.set $at (i32.add (local.get $cost)
                      (i32.shl (i32.add (i32.mul (local.get $ty) (local.get $cols)) (local.get $tx)) (i32.const 2))))
                    (i32.store (local.get $at) (i32.add (i32.load (local.get $at))
                      (i32.mul (i32.add (local.get $w) (i32.const 1)) (i32.add (local.get $h) (i32.const 1))))))))))
              (else
                (local.set $run (i32.add (local.get $runs)
                  (i32.mul (i32.add (i32.load (local.get $at)) (i32.load offset=4 (local.get $at))) (i32.const 12))))
                ;; $key's run continues the tile's last run: extend it. ($run
                ;; is one past that last run; -12 is the run itself.)
                (local.set $b (i32.sub (local.get $run) (i32.const 12)))
                (if (i32.and (i32.ne (i32.load offset=4 (local.get $at)) (i32.const 0))
                    (i32.and (i32.eq (i32.load (local.get $b)) (local.get $i))
                      (i32.eq (i32.load offset=8 (local.get $b)) (local.get $t))))
                  (then (i32.store offset=8 (local.get $b) (i32.add (local.get $t) (i32.const 3))))
                  (else
                    (i32.store (local.get $run) (local.get $i))
                    (i32.store offset=4 (local.get $run) (local.get $t))
                    (i32.store offset=8 (local.get $run) (i32.add (local.get $t) (i32.const 3)))
                    (i32.store offset=4 (local.get $at) (i32.add (i32.load offset=4 (local.get $at)) (i32.const 1)))))))
            (local.set $tx (i32.add (local.get $tx) (i32.const 1))) (br $tile_cols)))
          (local.set $ty (i32.add (local.get $ty) (i32.const 1))) (br $tile_rows)))))
      (local.set $r (i32.add (local.get $r) (i32.const 8)))
      (local.set $t (i32.add (local.get $t) (i32.const 3))) (br $tris)))
    (if (i32.eqz (local.get $fill)) (then (i32.store offset=128 (local.get $c) (i32.const 0))))
    (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $contexts)))
  (local.get $total))

;; The JS sizes $rects at 8 bytes per queued triangle and the bin table at 8
;; per tile (job +48), calls _count, allocates 12 bytes per run (job +52) and
;; calls _fill.
(func (export "d3d_tiles_bin_count") (param $job i32) (param $rects i32) (result i32)
  (call $d3d_tiles_bin (local.get $job) (local.get $rects) (i32.const 0)))
(func (export "d3d_tiles_bin_fill") (param $job i32) (param $rects i32)
  (drop (call $d3d_tiles_bin (local.get $job) (local.get $rects) (i32.const 1))))

;; Run context $c from index $first to $end within the current tile.
(func $d3d_tiles_run_range (param $c i32) (param $first i32) (param $end i32) (result i32)
  (local $saved i32) (local $status i32)
  (local.set $saved (i32.load offset=48 (local.get $c)))
  (i32.store offset=48 (local.get $c) (local.get $end))
  (i32.store offset=128 (local.get $c) (local.get $first))
  (i32.store offset=192 (local.get $c) (i32.const 0))
  (i32.store offset=140 (local.get $c) (i32.const 1))
  (local.set $status (call $d3d_software_step (local.get $c) (i32.const 0x7fffffff)))
  (i32.store offset=48 (local.get $c) (local.get $saved))
  (local.get $status))

;; One item: every context in order, each clamped to the item's rectangle (and
;; row mask) -- binned, only the item's own runs; unbinned, every triangle of
;; every context whose bounds (job +96) touch it. 0, or the first failing step
;; status.
(func $d3d_tiles_run_tile (param $job i32) (param $index i32) (param $list i32) (result i32)
  (local $tile i32) (local $i i32) (local $c i32) (local $status i32) (local $count i32)
  (local $bins i32) (local $run i32) (local $end i32) (local $bounds i32) (local $b i32)
  (local.set $tile (i32.add (i32.load offset=8 (local.get $job)) (i32.shl (local.get $index) (i32.const 4))))
  (global.set $d3d_tile_x0 (i32.load (local.get $tile)))
  (global.set $d3d_tile_y0 (i32.load offset=4 (local.get $tile)))
  (global.set $d3d_tile_x1 (i32.load offset=8 (local.get $tile)))
  (global.set $d3d_tile_y1 (i32.load offset=12 (local.get $tile)))
  (if (i32.load offset=80 (local.get $job)) (then
    (global.set $d3d_row_shift (i32.load offset=80 (local.get $job)))
    (global.set $d3d_row_mod (i32.load offset=84 (local.get $job)))
    (global.set $d3d_row_sel (i32.rem_u (local.get $index) (i32.load offset=84 (local.get $job))))))
  (local.set $bins (i32.load offset=48 (local.get $job)))
  (if (local.get $bins)
    (then
      (local.set $bins (i32.add (local.get $bins) (i32.shl (local.get $index) (i32.const 3))))
      (local.set $run (i32.add (i32.load offset=52 (local.get $job)) (i32.mul (i32.load (local.get $bins)) (i32.const 12))))
      (local.set $end (i32.add (local.get $run) (i32.mul (i32.load offset=4 (local.get $bins)) (i32.const 12))))
      (block $done (loop $runs
        (br_if $done (i32.ge_u (local.get $run) (local.get $end)))
        (local.set $status (call $d3d_tiles_run_range
          (i32.load (i32.add (local.get $list) (i32.shl (i32.load (local.get $run)) (i32.const 2))))
          (i32.load offset=4 (local.get $run)) (i32.load offset=8 (local.get $run))))
        (br_if $done (i32.ne (local.get $status) (i32.const 0)))
        (local.set $run (i32.add (local.get $run) (i32.const 12))) (br $runs))))
    (else
      (local.set $count (i32.load offset=12 (local.get $job)))
      (local.set $bounds (i32.load offset=96 (local.get $job)))
      (block $done (loop $contexts
        (br_if $done (i32.ge_u (local.get $i) (local.get $count)))
        (local.set $c (i32.load (i32.add (local.get $list) (i32.shl (local.get $i) (i32.const 2)))))
        (local.set $b (i32.add (local.get $bounds) (i32.shl (local.get $i) (i32.const 4))))
        ;; A context whose vertices all lie outside the item is skipped
        ;; whole (NaN bounds compare false and run as before).
        (if (i32.or (i32.eqz (local.get $bounds)) (i32.eqz (i32.or
              (i32.or (f32.gt (f32.load (local.get $b)) (f32.convert_i32_s (global.get $d3d_tile_x1)))
                (f32.lt (f32.load offset=8 (local.get $b)) (f32.convert_i32_s (global.get $d3d_tile_x0))))
              (i32.or (f32.gt (f32.load offset=4 (local.get $b)) (f32.convert_i32_s (global.get $d3d_tile_y1)))
                (f32.lt (f32.load offset=12 (local.get $b)) (f32.convert_i32_s (global.get $d3d_tile_y0)))))))
          (then
            (local.set $status (call $d3d_tiles_run_range (local.get $c) (i32.const 0) (i32.load offset=48 (local.get $c))))
            (br_if $done (i32.ne (local.get $status) (i32.const 0)))))
        (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $contexts)))))
  (global.set $d3d_tile_x0 (i32.const 0))
  (global.set $d3d_tile_y0 (i32.const 0))
  (global.set $d3d_tile_x1 (i32.const 0x7fffffff))
  (global.set $d3d_tile_y1 (i32.const 0x7fffffff))
  (global.set $d3d_row_shift (i32.const 0))
  (local.get $status))

;; Bounds of every queued context (job +96 must point at 16 bytes per
;; context): min/max x and y over every vertex its indices name, as f32.
;; The coordinator runs this once per unbinned flush.
(func (export "d3d_tiles_bounds") (param $job i32)
  (local $count i32) (local $list i32) (local $out i32) (local $i i32) (local $c i32)
  (local $idx i32) (local $stop i32) (local $base i32) (local $v i32)
  (local $x0 f32) (local $y0 f32) (local $x1 f32) (local $y1 f32)
  (local.set $count (i32.load offset=12 (local.get $job)))
  (local.set $list (i32.load offset=16 (local.get $job)))
  (local.set $out (i32.load offset=96 (local.get $job)))
  (block $done (loop $contexts
    (br_if $done (i32.ge_u (local.get $i) (local.get $count)))
    (local.set $c (i32.load (i32.add (local.get $list) (i32.shl (local.get $i) (i32.const 2)))))
    (local.set $base (i32.load offset=152 (local.get $c)))
    (local.set $idx (i32.load offset=156 (local.get $c)))
    (local.set $stop (i32.add (local.get $idx) (i32.shl (i32.load offset=48 (local.get $c)) (i32.const 1))))
    (local.set $x0 (f32.const inf)) (local.set $y0 (f32.const inf))
    (local.set $x1 (f32.const -inf)) (local.set $y1 (f32.const -inf))
    (block $vdone (loop $verts
      (br_if $vdone (i32.ge_u (local.get $idx) (local.get $stop)))
      (local.set $v (i32.add (local.get $base) (i32.mul (i32.and (i32.load16_u (local.get $idx)) (i32.const 8191)) (i32.const 160))))
      (local.set $x0 (f32.min (local.get $x0) (f32.load (local.get $v))))
      (local.set $x1 (f32.max (local.get $x1) (f32.load (local.get $v))))
      (local.set $y0 (f32.min (local.get $y0) (f32.load offset=4 (local.get $v))))
      (local.set $y1 (f32.max (local.get $y1) (f32.load offset=4 (local.get $v))))
      (local.set $idx (i32.add (local.get $idx) (i32.const 2))) (br $verts)))
    (f32.store (local.get $out) (local.get $x0)) (f32.store offset=4 (local.get $out) (local.get $y0))
    (f32.store offset=8 (local.get $out) (local.get $x1)) (f32.store offset=12 (local.get $out) (local.get $y1))
    (local.set $out (i32.add (local.get $out) (i32.const 16)))
    (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $contexts))))

(func $d3d_tiles_slot (param $job i32) (param $t i32) (result i32)
  (if (result i32) (i32.load offset=72 (local.get $job))
    (then (i32.load (i32.add (i32.load offset=72 (local.get $job)) (i32.shl (local.get $t) (i32.const 2)))))
    (else (local.get $t))))

;; Next item for participant $part under the job's policy, or -1.
(func $d3d_tiles_claim (export "d3d_tiles_claim") (param $job i32) (param $part i32) (result i32)
  (local $t i32) (local $r i32) (local $v i64) (local $next i32) (local $end i32) (local $k i32) (local $n i32)
  (if (i32.eqz (i32.load offset=64 (local.get $job))) (then
    (local.set $t (i32.atomic.rmw.add (local.get $job) (i32.const 1)))
    (if (i32.ge_u (local.get $t) (i32.load offset=4 (local.get $job))) (then (return (i32.const -1))))
    (return (call $d3d_tiles_slot (local.get $job) (local.get $t)))))
  ;; Own range, from the front.
  (local.set $r (i32.add (i32.load offset=76 (local.get $job)) (i32.shl (local.get $part) (i32.const 3))))
  (block $own_empty (loop $own
    (local.set $v (i64.atomic.load (local.get $r)))
    (local.set $next (i32.wrap_i64 (local.get $v)))
    (local.set $end (i32.wrap_i64 (i64.shr_u (local.get $v) (i64.const 32))))
    (br_if $own_empty (i32.ge_s (local.get $next) (local.get $end)))
    (br_if $own (i64.ne (i64.atomic.rmw.cmpxchg (local.get $r) (local.get $v) (i64.add (local.get $v) (i64.const 1))) (local.get $v)))
    (return (call $d3d_tiles_slot (local.get $job) (local.get $next)))))
  (if (i32.eqz (i32.load offset=68 (local.get $job))) (then (return (i32.const -1))))
  ;; Steal: the last slot of the next non-empty range.
  (local.set $n (i32.load offset=36 (local.get $job)))
  (local.set $k (i32.const 1))
  (block $none (loop $victims
    (br_if $none (i32.ge_u (local.get $k) (local.get $n)))
    (local.set $r (i32.add (i32.load offset=76 (local.get $job))
      (i32.shl (i32.rem_u (i32.add (local.get $part) (local.get $k)) (local.get $n)) (i32.const 3))))
    (block $empty (loop $try
      (local.set $v (i64.atomic.load (local.get $r)))
      (local.set $next (i32.wrap_i64 (local.get $v)))
      (local.set $end (i32.wrap_i64 (i64.shr_u (local.get $v) (i64.const 32))))
      (br_if $empty (i32.ge_s (local.get $next) (local.get $end)))
      (br_if $try (i64.ne (i64.atomic.rmw.cmpxchg (local.get $r) (local.get $v)
        (i64.sub (local.get $v) (i64.const 0x100000000))) (local.get $v)))
      (return (call $d3d_tiles_slot (local.get $job) (i32.sub (local.get $end) (i32.const 1))))))
    (local.set $k (i32.add (local.get $k) (i32.const 1))) (br $victims)))
  (i32.const -1))

;; Run item $t as participant $part (its clone list) and account for it.
(func $d3d_tiles_run_one (export "d3d_tiles_run_one") (param $job i32) (param $part i32) (param $t i32) (result i32)
  (local $status i32)
  (local.set $status (call $d3d_tiles_run_tile (local.get $job) (local.get $t)
    (i32.add (i32.load offset=16 (local.get $job))
      (i32.shl (i32.mul (local.get $part) (i32.load offset=12 (local.get $job))) (i32.const 2)))))
  (if (local.get $status) (then
    (drop (i32.atomic.rmw.cmpxchg offset=24 (local.get $job) (i32.const 0) (local.get $status)))))
  (drop (i32.atomic.rmw.add offset=28 (local.get $job) (i32.const 1)))
  (local.get $status))

;; A participant is done with the job.
(func $d3d_tiles_checkout (export "d3d_tiles_checkout") (param $job i32)
  (drop (i32.atomic.rmw.add offset=20 (local.get $job) (i32.const 1)))
  (drop (memory.atomic.notify offset=20 (local.get $job) (i32.const 1))))

;; A participant's whole share of a job: claim items until none are left.
;; Returns the number it ran.
(func $d3d_tiles_work (export "d3d_tiles_work") (param $job i32) (param $part i32) (result i32)
  (local $t i32) (local $n i32)
  (block $done (loop $claim
    (local.set $t (call $d3d_tiles_claim (local.get $job) (local.get $part)))
    (br_if $done (i32.lt_s (local.get $t) (i32.const 0)))
    (drop (call $d3d_tiles_run_one (local.get $job) (local.get $part) (local.get $t)))
    (local.set $n (i32.add (local.get $n) (i32.const 1)))
    (br $claim)))
  (call $d3d_tiles_checkout (local.get $job))
  (local.get $n))

;; Helper loop: wait for a new generation, take part, repeat until stopped.
;; A helper instance runs nothing else (lib/d3d-raster-tiles-worker.js). On
;; the way out it counts itself at +60, so the coordinator knows no helper
;; will touch the job (or the clone slabs) again before it frees them.
(func (export "d3d_tiles_helper") (param $job i32) (param $part i32) (result i32)
  (local $seen i32) (local $total i32)
  (block $stop
    (br_if $stop (i32.atomic.load offset=40 (local.get $job)))
    ;; Ready: the coordinator only counts helpers 1..k whose bits are all set.
    (drop (i32.atomic.rmw.or offset=44 (local.get $job) (i32.shl (i32.const 1) (local.get $part))))
    (loop $wait
      (br_if $stop (i32.atomic.load offset=40 (local.get $job)))
      (if (i32.eq (i32.atomic.load offset=32 (local.get $job)) (local.get $seen)) (then
        (drop (memory.atomic.wait32 offset=32 (local.get $job) (local.get $seen) (i64.const -1)))
        (br $wait)))
      (local.set $seen (i32.atomic.load offset=32 (local.get $job)))
      (br_if $stop (i32.atomic.load offset=40 (local.get $job)))
      (if (i32.lt_u (local.get $part) (i32.load offset=36 (local.get $job))) (then
        (local.set $total (i32.add (local.get $total) (call $d3d_tiles_work (local.get $job) (local.get $part))))))
      (br $wait)))
  (drop (i32.atomic.rmw.add offset=60 (local.get $job) (i32.const 1)))
  (drop (memory.atomic.notify offset=60 (local.get $job) (i32.const 1)))
  (local.get $total))

;; Not a guest thread: a lock identity no guest thread or render worker has.
(func (export "d3d_tiles_helper_init") (param $part i32)
  (global.set $lock_identity (i32.or (i32.const 0x50000000) (local.get $part))))

;; ── Render-arena draw scopes of parked draws ───────────────────────────
;; A parked draw's blocks stay on the arena's transient stack until its flush,
;; but its draw scope must not stay open: inside a scope the shared allocator
;; ($d3d_render_alloc) takes the transient stack, and on a headless
;; single-instance run the guest-side frontends allocate between draws.
;; _park closes the parked draw's scope without the leak accounting of
;; d3d_render_arena_scope_end and returns the outer scope's mark (-1 when the
;; scope was nested in another); _resume reopens one around the flush with
;; that mark, so the flush's d3d_render_arena_scope_end checks exactly the
;; parked draws' blocks came back.
(func (export "d3d_tiles_scope_park") (result i32)
  (if (i32.eqz (global.get $dra_scope)) (then (return (i32.const -1))))
  (global.set $dra_scope (i32.sub (global.get $dra_scope) (i32.const 1)))
  (if (result i32) (global.get $dra_scope) (then (i32.const -1)) (else (global.get $dra_mark))))
(func (export "d3d_tiles_scope_resume") (param $mark i32) (result i32)
  (if (i32.eqz (call $dra_claim)) (then (return (i32.const 0))))
  (if (i32.eqz (global.get $dra_scope)) (then
    (global.set $dra_mark (select (global.get $dra_tlow) (local.get $mark) (i32.eq (local.get $mark) (i32.const -1))))))
  (global.set $dra_scope (i32.add (global.get $dra_scope) (i32.const 1)))
  (i32.const 1))
