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
;; Workers. A context is mutable while it rasterizes (cursor, triangle
;; scratch, the pixel VM's register banks), so every participant replays
;; its own CLONE of each context: the 288-byte header plus the 74176-byte
;; pixel VM context, with the two kinds of self-pointer inside the VM context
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
;; +36 participants, +40 stop flag, +44 ready helpers (bit per part, atomic).
;; ============================================================

;; Inclusive pixel rectangle every prepared triangle is clamped to. The
;; defaults leave $d3d_software_prepare exactly as it was.
(global $d3d_tile_x0 (mut i32) (i32.const 0))
(global $d3d_tile_y0 (mut i32) (i32.const 0))
(global $d3d_tile_x1 (mut i32) (i32.const 0x7fffffff))
(global $d3d_tile_y1 (mut i32) (i32.const 0x7fffffff))

(func (export "d3d_tiles_clone_bytes") (result i32)
  (i32.add (i32.const 288) (call $d3d_shader_vm_context_bytes)))

;; Copy a raster-ready context (status 1, nothing rasterized yet) to $dst,
;; which holds d3d_tiles_clone_bytes. 1 on success, 0 when $ctx is not ready.
(func (export "d3d_tiles_clone") (param $ctx i32) (param $dst i32) (result i32)
  (local $vm i32) (local $copy i32) (local $delta i32) (local $stage i32) (local $p i32) (local $v i32)
  (if (i32.eqz (call $d3d_shader_vm_range (local.get $ctx) (i32.const 288))) (then (return (i32.const 0))))
  (if (i32.or (i32.ne (i32.load (local.get $ctx)) (i32.const 0x44535031))
      (i32.or (i32.ne (i32.load offset=140 (local.get $ctx)) (i32.const 1))
        (i32.or (i32.load offset=128 (local.get $ctx)) (i32.load offset=192 (local.get $ctx)))))
    (then (return (i32.const 0))))
  (local.set $vm (i32.load offset=148 (local.get $ctx)))
  (if (i32.eqz (call $d3d_shader_vm_range (local.get $vm) (call $d3d_shader_vm_context_bytes))) (then (return (i32.const 0))))
  (local.set $copy (i32.add (local.get $dst) (i32.const 288)))
  (memory.copy (local.get $dst) (local.get $ctx) (i32.const 288))
  (memory.copy (local.get $copy) (local.get $vm) (call $d3d_shader_vm_context_bytes))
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

;; One tile: every context in order, each clamped to the tile and run to
;; completion from its first triangle. 0, or the first failing step status.
(func $d3d_tiles_run_tile (param $tile i32) (param $list i32) (param $count i32) (result i32)
  (local $i i32) (local $c i32) (local $status i32)
  (global.set $d3d_tile_x0 (i32.load (local.get $tile)))
  (global.set $d3d_tile_y0 (i32.load offset=4 (local.get $tile)))
  (global.set $d3d_tile_x1 (i32.load offset=8 (local.get $tile)))
  (global.set $d3d_tile_y1 (i32.load offset=12 (local.get $tile)))
  (block $done (loop $contexts
    (br_if $done (i32.ge_u (local.get $i) (local.get $count)))
    (local.set $c (i32.load (i32.add (local.get $list) (i32.shl (local.get $i) (i32.const 2)))))
    (i32.store offset=128 (local.get $c) (i32.const 0))
    (i32.store offset=192 (local.get $c) (i32.const 0))
    (i32.store offset=140 (local.get $c) (i32.const 1))
    (local.set $status (call $d3d_software_step (local.get $c) (i32.const 0x7fffffff)))
    (br_if $done (i32.ne (local.get $status) (i32.const 0)))
    (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $contexts)))
  (global.set $d3d_tile_x0 (i32.const 0))
  (global.set $d3d_tile_y0 (i32.const 0))
  (global.set $d3d_tile_x1 (i32.const 0x7fffffff))
  (global.set $d3d_tile_y1 (i32.const 0x7fffffff))
  (local.get $status))

;; A participant's whole share of a job: claim tiles until none are left.
;; Returns the number of tiles it ran.
(func $d3d_tiles_work (export "d3d_tiles_work") (param $job i32) (param $part i32) (result i32)
  (local $t i32) (local $n i32) (local $list i32) (local $count i32) (local $status i32)
  (local.set $count (i32.load offset=12 (local.get $job)))
  (local.set $list (i32.add (i32.load offset=16 (local.get $job))
    (i32.shl (i32.mul (local.get $part) (local.get $count)) (i32.const 2))))
  (block $done (loop $claim
    (local.set $t (i32.atomic.rmw.add (local.get $job) (i32.const 1)))
    (br_if $done (i32.ge_u (local.get $t) (i32.load offset=4 (local.get $job))))
    (local.set $status (call $d3d_tiles_run_tile
      (i32.add (i32.load offset=8 (local.get $job)) (i32.shl (local.get $t) (i32.const 4)))
      (local.get $list) (local.get $count)))
    (if (local.get $status) (then
      (drop (i32.atomic.rmw.cmpxchg offset=24 (local.get $job) (i32.const 0) (local.get $status)))))
    (drop (i32.atomic.rmw.add offset=28 (local.get $job) (i32.const 1)))
    (local.set $n (i32.add (local.get $n) (i32.const 1)))
    (br $claim)))
  (drop (i32.atomic.rmw.add offset=20 (local.get $job) (i32.const 1)))
  (drop (memory.atomic.notify offset=20 (local.get $job) (i32.const 1)))
  (local.get $n))

;; Helper loop: wait for a new generation, take part, repeat until stopped.
;; A helper instance runs nothing else (lib/d3d-raster-tiles-worker.js).
(func (export "d3d_tiles_helper") (param $job i32) (param $part i32) (result i32)
  (local $seen i32) (local $total i32)
  ;; Ready: the coordinator only counts helpers 1..k whose bits are all set.
  (drop (i32.atomic.rmw.or offset=44 (local.get $job) (i32.shl (i32.const 1) (local.get $part))))
  (loop $wait
    (if (i32.atomic.load offset=40 (local.get $job)) (then (return (local.get $total))))
    (if (i32.eq (i32.atomic.load offset=32 (local.get $job)) (local.get $seen)) (then
      (drop (memory.atomic.wait32 offset=32 (local.get $job) (local.get $seen) (i64.const -1)))
      (br $wait)))
    (local.set $seen (i32.atomic.load offset=32 (local.get $job)))
    (if (i32.atomic.load offset=40 (local.get $job)) (then (return (local.get $total))))
    (if (i32.lt_u (local.get $part) (i32.load offset=36 (local.get $job))) (then
      (local.set $total (i32.add (local.get $total) (call $d3d_tiles_work (local.get $job) (local.get $part))))))
    (br $wait))
  (local.get $total))

;; Not a guest thread: a lock identity no guest thread or render worker has.
(func (export "d3d_tiles_helper_init") (param $part i32)
  (global.set $lock_identity (i32.or (i32.const 0x50000000) (local.get $part))))
