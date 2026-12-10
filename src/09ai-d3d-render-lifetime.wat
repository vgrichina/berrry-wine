;; Graceful render-instance heap handoff. The producer must have destroyed all
;; devices/programs/contexts before retirement and must never allocate afterward.
;; The receiver may adopt only after confirmed producer termination. These are
;; host lifecycle exports, not guest APIs. Forced-death orphan recovery is separate.
  (func (export "d3d_render_retire_heap") (result i32)
    (local $head i32)
    (drop (call $d3d_private_flush))
    ;; Bins first, so each freed tail still lands at the head; flush again for
    ;; a tail small enough to have been binned itself.
    (call $heap_bins_flush)
    (call $heap_arena_free_tail (global.get $heap_ptr) (global.get $heap_end) (global.get $heap_arena_record))
    (call $heap_arena_free_tail (global.get $heap_sparse_ptr) (global.get $heap_sparse_end) (global.get $heap_sparse_record))
    (call $heap_bins_flush)
    (call $heap_fl_forget)
    (local.set $head (global.get $free_list))
    (global.set $free_list (i32.const 0))
    (global.set $heap_ptr (i32.const 0))
    (global.set $heap_end (i32.const 0))
    (global.set $heap_arena_record (i32.const 0))
    (global.set $heap_sparse_ptr (i32.const 0))
    (global.set $heap_sparse_end (i32.const 0))
    (global.set $heap_sparse_record (i32.const 0))
    (local.get $head))

  ;; Passive diagnostic of THIS instance's free_list, including after a failed
  ;; coalesce. Call between submissions with arena/mapping writers quiescent;
  ;; separate field calls rescan, they are not a concurrent atomic snapshot.
  ;; Bins are deliberately neither flushed nor inspected. No stores, globals,
  ;; allocator hints, translation fault handlers or lazy DIB access are changed.
  ;; Fields: 0 reason, 1 head, 2 current guest header, 3 WASM header address,
  ;; 4 raw size, 5 next guest header, 6 arena record, 7 arena base, 8 arena end,
  ;; 9 allocated high-water, 10 validated nodes, 11 published arena count.
  ;; Unread/unavailable fields are zero; successful scans return zero current
  ;; and metadata, with head/count retained. Unknown field returns -1.
  ;; Reasons: 0 valid/empty, 1 cycle (Brent; no length limit), 2 alignment,
  ;; 3 missing arena, 4 unmapped/out-of-memory header, 5 malformed size,
  ;; 6 guest extent overflow, 7 extent outside arena/high-water,
  ;; 8 invalid arena table count, 9 header outside arena/high-water,
  ;; 10 ascending adjacent links overlap. Reason 10 covers the coalescer's
  ;; second rejection after its address sort. It also proves overlap in an
  ;; unsorted chain, but success does NOT prove arbitrary unsorted extents are
  ;; disjoint. Equal/backward links retain the bounded cycle check.
  ;; Priority is per node: validate this header/extent, then its ascending link,
  ;; then visit the next node. Thus reason 10 may precede a later node's bad
  ;; alignment/header (unlike coalesce's complete validation pass before sort).
  (func (export "d3d_render_free_list_diagnostic") (param $field i32) (result i32)
    (local $head i32) (local $cur i32) (local $wa i32) (local $size i32)
    (local $next i32) (local $rec i32) (local $base i32) (local $end i32)
    (local $high i32) (local $count i32) (local $arenas i32) (local $i i32)
    (local $candidate i32) (local $candidate_base i32) (local $reason i32)
    (local $extent i64) (local $saved i32) (local $power i32) (local $lam i32)
    (local.set $power (i32.const 1))
    (local.set $head (global.get $free_list))
    (local.set $cur (local.get $head))
    (local.set $arenas (i32.atomic.load (global.get $HEAP_ARENAS)))
    (block $done (loop $walk
      (local.set $wa (i32.const 0)) (local.set $size (i32.const 0))
      (local.set $next (i32.const 0)) (local.set $rec (i32.const 0))
      (local.set $base (i32.const 0)) (local.set $end (i32.const 0))
      (local.set $high (i32.const 0))
      (br_if $done (i32.eqz (local.get $cur)))
      ;; Brent: a revisit of the saved node is a cycle. No length limit.
      (local.set $reason (i32.const 1))
      (br_if $done (i32.eq (local.get $cur) (local.get $saved)))
      (local.set $lam (i32.add (local.get $lam) (i32.const 1)))
      (if (i32.eq (local.get $lam) (local.get $power))
        (then
          (local.set $saved (local.get $cur))
          (local.set $power (i32.shl (local.get $power) (i32.const 1)))
          (local.set $lam (i32.const 0))))
      (local.set $reason (i32.const 2))
      (br_if $done (i32.ne (i32.and (local.get $cur) (i32.const 7)) (i32.const 0)))
      (local.set $reason (i32.const 8))
      (br_if $done (i32.gt_u (local.get $arenas)
        (i32.div_u (i32.sub (global.get $HEAP_ARENAS_SIZE) (i32.const 16)) (i32.const 16))))
      (local.set $i (i32.const 0))
      (block $found (loop $scan
        (br_if $found (i32.ge_u (local.get $i) (local.get $arenas)))
        (local.set $candidate (i32.add (global.get $HEAP_ARENAS)
          (i32.add (i32.const 16) (i32.mul (local.get $i) (i32.const 16)))))
        (local.set $candidate_base (i32.atomic.load (local.get $candidate)))
        (if (i32.and (i32.ne (local.get $candidate_base) (i32.const 0))
          (i32.and (i32.ge_u (local.get $cur) (local.get $candidate_base))
            (i32.lt_u (local.get $cur) (i32.atomic.load offset=8 (local.get $candidate)))))
          (then
            (local.set $rec (local.get $candidate))
            (local.set $base (local.get $candidate_base))
            (local.set $end (i32.load offset=4 (local.get $rec)))
            (local.set $high (i32.atomic.load offset=8 (local.get $rec)))
            (br $found)))
        (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $scan)))
      (local.set $reason (i32.const 3))
      (br_if $done (i32.eqz (local.get $rec)))
      (local.set $extent (i64.add (i64.extend_i32_u (local.get $cur)) (i64.const 8)))
      (local.set $reason (i32.const 9))
      (br_if $done (i32.or
        (i64.gt_u (local.get $extent) (i64.extend_i32_u (local.get $end)))
        (i64.gt_u (local.get $extent) (i64.extend_i32_u (local.get $high)))))
      ;; Aligned eight-byte headers cannot cross a page boundary. Mirror g2w's
      ;; direct, DIB and packed-page cases without its side-effecting slow path.
      (local.set $wa (i32.add (i32.sub (local.get $cur) (global.get $image_base)) (global.get $GUEST_BASE)))
      ;; An oversized image's page-backed tail (the direct window's hole,
      ;; 03-registers.wat) translates like a sparse page.
      (if (i32.or (i32.ge_u (local.get $wa) (region.end $DIRECT_WINDOW))
            (i32.and (i32.ge_u (local.get $wa) (global.get $g2w_direct_end))
              (i32.lt_u (local.get $wa) (global.get $g2w_hole_end)))) (then
        (if (i32.lt_u (i32.sub (local.get $cur) (global.get $DIB_GUEST_BASE)) (global.get $DIB_GUEST_CAPACITY))
          (then (local.set $wa (i32.add (global.get $DIB_BACKING_BASE)
            (i32.sub (local.get $cur) (global.get $DIB_GUEST_BASE)))))
          (else (local.set $wa (call $guest_page_translate (local.get $cur)))))))
      (local.set $reason (i32.const 4))
      (br_if $done (i32.or (i32.lt_u (local.get $wa) (i32.const 256))
        (i64.gt_u (i64.add (i64.extend_i32_u (local.get $wa)) (i64.const 8))
          (i64.shl (i64.extend_i32_u (memory.size)) (i64.const 16)))))
      (local.set $size (i32.load (local.get $wa)))
      (local.set $next (i32.load offset=4 (local.get $wa)))
      (local.set $reason (i32.const 5))
      (br_if $done (i32.or (i32.lt_u (local.get $size) (i32.const 16))
        (i32.ne (i32.and (local.get $size) (i32.const 7)) (i32.const 0))))
      (local.set $extent (i64.add (i64.extend_i32_u (local.get $cur)) (i64.extend_i32_u (local.get $size))))
      (local.set $reason (i32.const 6))
      (br_if $done (i64.gt_u (local.get $extent) (i64.const 4294967295)))
      (local.set $reason (i32.const 7))
      (br_if $done (i32.or
        (i64.gt_u (local.get $extent) (i64.extend_i32_u (local.get $end)))
        (i64.gt_u (local.get $extent) (i64.extend_i32_u (local.get $high)))))
      (local.set $reason (i32.const 10))
      (br_if $done (i32.and (i32.gt_u (local.get $next) (local.get $cur))
        (i64.lt_u (i64.extend_i32_u (local.get $next)) (local.get $extent))))
      (local.set $count (i32.add (local.get $count) (i32.const 1)))
      (local.set $cur (local.get $next))
      (local.set $reason (i32.const 0)) (br $walk)))
    (if (i32.eqz (local.get $field)) (then (return (local.get $reason))))
    (if (i32.eq (local.get $field) (i32.const 1)) (then (return (local.get $head))))
    (if (i32.eq (local.get $field) (i32.const 2)) (then (return (local.get $cur))))
    (if (i32.eq (local.get $field) (i32.const 3)) (then (return (local.get $wa))))
    (if (i32.eq (local.get $field) (i32.const 4)) (then (return (local.get $size))))
    (if (i32.eq (local.get $field) (i32.const 5)) (then (return (local.get $next))))
    (if (i32.eq (local.get $field) (i32.const 6)) (then (return (local.get $rec))))
    (if (i32.eq (local.get $field) (i32.const 7)) (then (return (local.get $base))))
    (if (i32.eq (local.get $field) (i32.const 8)) (then (return (local.get $end))))
    (if (i32.eq (local.get $field) (i32.const 9)) (then (return (local.get $high))))
    (if (i32.eq (local.get $field) (i32.const 10)) (then (return (local.get $count))))
    (if (i32.eq (local.get $field) (i32.const 11)) (then (return (local.get $arenas))))
    (i32.const -1))

  ;; Both chains are validated with $heap_chain_tail (src/10-helpers.wat)
  ;; before linking: per-node checks plus Brent cycle detection, no length
  ;; limit. Equal tails mean intersection/double adoption.

  ;; Coalesce-on-miss. The software D3D9 backend used to call the coalescer
  ;; below before EVERY draw. It runs on the instance whose free list it
  ;; allocates from -- headless, main's -- so each draw flushed the bins and
  ;; merge-sorted the guest's whole list (~1000 blocks in GTA III), and the
  ;; draw's own allocations then re-walked every small block the sort had
  ;; put in front (~180 steps each): together ~30% of wasm time.
  ;;
  ;; Merging is still needed: the backend's per-draw blocks come in many
  ;; sizes, and without it a repeated draw grows the heap ~12 MB per frame
  ;; until the sparse window is spent (test-d3d9-large-draw.js
  ;; --no-coalesce). So $heap_alloc merges where it pays: on a free-list
  ;; miss, before growing the heap, retrying once, and only when at least
  ;; the requested bytes were freed since the last merge. Every free block
  ;; was merged then, so only blocks freed since can form a new run; the
  ;; threshold keeps a growth phase with few frees (loading) from merging on
  ;; every bump. A run that never misses never pays.
  ;;
  ;; $heap_miss_coalesce is set by a software D3D device on the instance it
  ;; allocates from and never cleared (idempotent under snapshot replay);
  ;; other instances and apps without one keep the plain allocator.
  (global $heap_miss_coalesce (mut i32) (i32.const 0))
  (global $heap_freed_since_merge (mut i64) (i64.const 0))
  (global $heap_stat_miss_merges (mut i32) (i32.const 0))
  ;; Arms the policy; returns the merges done so far (a counter for tests).
  (func (export "d3d_render_heap_miss_coalesce") (result i32)
    (global.set $heap_miss_coalesce (i32.const 1))
    (global.get $heap_stat_miss_merges))
  ;; Unarmed instances keep every allocator global exactly as before.
  (func $heap_note_freed (param $size i32)
    (if (i32.eqz (global.get $heap_miss_coalesce)) (then (return)))
    (global.set $heap_freed_since_merge
      (i64.add (global.get $heap_freed_since_merge) (i64.extend_i32_u (local.get $size)))))
  ;; 1 when $heap_alloc should merge and retry before growing for $need.
  (func $heap_miss_should_merge (param $need i32) (result i32)
    (if (i32.eqz (global.get $heap_miss_coalesce)) (then (return (i32.const 0))))
    (i64.ge_u (global.get $heap_freed_since_merge) (i64.extend_i32_u (local.get $need))))
  ;; 1 when at least one pair merged, so a retry can find something new.
  (func $heap_miss_merge (result i32)
    (global.set $heap_stat_miss_merges (i32.add (global.get $heap_stat_miss_merges) (i32.const 1)))
    (i32.gt_s (call $d3d_render_coalesce) (i32.const 0)))

  ;; Per-draw private blocks. Every software draw allocates the same few
  ;; large emulator-private blocks -- the draw context (up to ~1.8 MB), its
  ;; vertex output, the setup record, two 74 KB shader-VM contexts, shader
  ;; IR, the JS-side vertex and index copies -- once per chunk, and frees
  ;; them when the draw retires. On the guest's free list each one was a
  ;; first-fit walk past every block the guest keeps there, or a miss that
  ;; grew the heap. An armed instance keeps them instead, in power-of-two
  ;; size classes of its own (class k holds blocks of 2^(k+9) up to 2^(k+10)
  ;; bytes; 0 and 15 are open-ended), each a LIFO linked through the
  ;; payload's first word and at most 8 deep. A request looks in its own
  ;; class (first fit), then takes the head of either of the next two, whose
  ;; blocks all fit: at most 10 nodes, no split, no growth. Blocks a bin
  ;; serves anyway (block size <= 264) are not kept, nor beyond 64 MB in all.
  ;; Kept blocks are live to the allocator, so nothing a guest allocation can
  ;; reach moves; they are released ($d3d_private_flush) before any merge,
  ;; before the allocator's out-of-memory compaction, on device destroy and
  ;; on retire.
  (global $d3d_keep0 (mut i32) (i32.const 0)) (global $d3d_keep1 (mut i32) (i32.const 0)) (global $d3d_keep2 (mut i32) (i32.const 0)) (global $d3d_keep3 (mut i32) (i32.const 0))
  (global $d3d_keep4 (mut i32) (i32.const 0)) (global $d3d_keep5 (mut i32) (i32.const 0)) (global $d3d_keep6 (mut i32) (i32.const 0)) (global $d3d_keep7 (mut i32) (i32.const 0))
  (global $d3d_keep8 (mut i32) (i32.const 0)) (global $d3d_keep9 (mut i32) (i32.const 0)) (global $d3d_keep10 (mut i32) (i32.const 0)) (global $d3d_keep11 (mut i32) (i32.const 0))
  (global $d3d_keep12 (mut i32) (i32.const 0)) (global $d3d_keep13 (mut i32) (i32.const 0)) (global $d3d_keep14 (mut i32) (i32.const 0)) (global $d3d_keep15 (mut i32) (i32.const 0))
  (global $d3d_keep_bytes (mut i32) (i32.const 0))
  (global $d3d_keep_hits (mut i32) (i32.const 0))    ;; heap_stat 8
  (global $d3d_keep_steps (mut i32) (i32.const 0))   ;; nodes looked at, heap_stat 9
  (func $d3d_keep_get (param $k i32) (result i32)
    (block $k15 (block $k14 (block $k13 (block $k12 (block $k11 (block $k10 (block $k9 (block $k8 (block $k7 (block $k6 (block $k5 (block $k4 (block $k3 (block $k2 (block $k1 (block $k0
      (br_table $k0 $k1 $k2 $k3 $k4 $k5 $k6 $k7 $k8 $k9 $k10 $k11 $k12 $k13 $k14 $k15 (local.get $k)))
      (return (global.get $d3d_keep0)))
      (return (global.get $d3d_keep1)))
      (return (global.get $d3d_keep2)))
      (return (global.get $d3d_keep3)))
      (return (global.get $d3d_keep4)))
      (return (global.get $d3d_keep5)))
      (return (global.get $d3d_keep6)))
      (return (global.get $d3d_keep7)))
      (return (global.get $d3d_keep8)))
      (return (global.get $d3d_keep9)))
      (return (global.get $d3d_keep10)))
      (return (global.get $d3d_keep11)))
      (return (global.get $d3d_keep12)))
      (return (global.get $d3d_keep13)))
      (return (global.get $d3d_keep14)))
    (global.get $d3d_keep15))
  (func $d3d_keep_set (param $k i32) (param $p i32)
    (block $k15 (block $k14 (block $k13 (block $k12 (block $k11 (block $k10 (block $k9 (block $k8 (block $k7 (block $k6 (block $k5 (block $k4 (block $k3 (block $k2 (block $k1 (block $k0
      (br_table $k0 $k1 $k2 $k3 $k4 $k5 $k6 $k7 $k8 $k9 $k10 $k11 $k12 $k13 $k14 $k15 (local.get $k)))
      (global.set $d3d_keep0 (local.get $p)) (return))
      (global.set $d3d_keep1 (local.get $p)) (return))
      (global.set $d3d_keep2 (local.get $p)) (return))
      (global.set $d3d_keep3 (local.get $p)) (return))
      (global.set $d3d_keep4 (local.get $p)) (return))
      (global.set $d3d_keep5 (local.get $p)) (return))
      (global.set $d3d_keep6 (local.get $p)) (return))
      (global.set $d3d_keep7 (local.get $p)) (return))
      (global.set $d3d_keep8 (local.get $p)) (return))
      (global.set $d3d_keep9 (local.get $p)) (return))
      (global.set $d3d_keep10 (local.get $p)) (return))
      (global.set $d3d_keep11 (local.get $p)) (return))
      (global.set $d3d_keep12 (local.get $p)) (return))
      (global.set $d3d_keep13 (local.get $p)) (return))
      (global.set $d3d_keep14 (local.get $p)) (return))
    (global.set $d3d_keep15 (local.get $p)))
  (func $d3d_keep_class (param $bytes i32) (result i32)
    (local $k i32)
    (local.set $k (i32.sub (i32.sub (i32.const 31) (i32.clz (local.get $bytes))) (i32.const 9)))
    (select (i32.const 0) (select (i32.const 15) (local.get $k) (i32.gt_s (local.get $k) (i32.const 15)))
      (i32.lt_s (local.get $k) (i32.const 0))))
  ;; Guest pointer, as $heap_alloc returns.
  (func $d3d_private_alloc (export "d3d_private_alloc") (param $size i32) (result i32)
    (local $need i32) (local $k i32) (local $p i32) (local $prev i32) (local $next i32) (local $last i32)
    (if (i32.and (i32.ne (global.get $d3d_keep_bytes) (i32.const 0))
          (i32.lt_u (local.get $size) (i32.const 0x7FFFFFF0)))
      (then
        (local.set $need (i32.and (i32.add (local.get $size) (i32.const 11)) (i32.const -8)))
        (local.set $k (call $d3d_keep_class (local.get $need)))
        (local.set $p (call $d3d_keep_get (local.get $k)))
        (block $found
          (block $class (loop $walk
            (br_if $class (i32.eqz (local.get $p)))
            (global.set $d3d_keep_steps (i32.add (global.get $d3d_keep_steps) (i32.const 1)))
            (br_if $found (i32.ge_u (call $heap_block_size_unchecked (local.get $p)) (local.get $need)))
            (local.set $prev (local.get $p))
            (local.set $p (i32.load (call $g2w (local.get $p))))
            (br $walk)))
          ;; Every block of a higher class fits; take a head, at most 8x over.
          (local.set $prev (i32.const 0))
          (local.set $last (select (i32.const 15) (i32.add (local.get $k) (i32.const 2))
            (i32.gt_u (local.get $k) (i32.const 13))))
          (block $none (loop $up
            (br_if $none (i32.ge_u (local.get $k) (local.get $last)))
            (local.set $k (i32.add (local.get $k) (i32.const 1)))
            (local.set $p (call $d3d_keep_get (local.get $k)))
            (global.set $d3d_keep_steps (i32.add (global.get $d3d_keep_steps) (i32.const 1)))
            (br_if $found (local.get $p))
            (br $up)))
          (return (call $heap_alloc (local.get $size))))
        (local.set $next (i32.load (call $g2w (local.get $p))))
        (if (local.get $prev)
          (then (i32.store (call $g2w (local.get $prev)) (local.get $next)))
          (else (call $d3d_keep_set (local.get $k) (local.get $next))))
        (global.set $d3d_keep_bytes (i32.sub (global.get $d3d_keep_bytes)
          (call $heap_block_size_unchecked (local.get $p))))
        (global.set $d3d_keep_hits (i32.add (global.get $d3d_keep_hits) (i32.const 1)))
        (return (local.get $p))))
    (call $heap_alloc (local.get $size)))
  ;; Takes a guest pointer from $d3d_private_alloc or $heap_alloc.
  (func $d3d_private_free (export "d3d_private_free") (param $p i32)
    (local $cap i32) (local $k i32) (local $q i32) (local $n i32)
    (if (i32.eqz (local.get $p)) (then (return)))
    (if (global.get $heap_miss_coalesce) (then
      (local.set $cap (call $heap_block_size_unchecked (local.get $p)))
      (if (i32.and (i32.gt_u (local.get $cap) (i32.const 264))
            (i32.le_u (local.get $cap) (i32.sub (i32.const 0x4000000) (global.get $d3d_keep_bytes))))
        (then
          (local.set $k (call $d3d_keep_class (local.get $cap)))
          (local.set $q (call $d3d_keep_get (local.get $k)))
          (block $full (loop $count
            (br_if $full (i32.eqz (local.get $q)))
            (local.set $n (i32.add (local.get $n) (i32.const 1)))
            (local.set $q (i32.load (call $g2w (local.get $q))))
            (br $count)))
          (if (i32.lt_u (local.get $n) (i32.const 8)) (then
            (i32.store (call $g2w (local.get $p)) (call $d3d_keep_get (local.get $k)))
            (call $d3d_keep_set (local.get $k) (local.get $p))
            (global.set $d3d_keep_bytes (i32.add (global.get $d3d_keep_bytes) (local.get $cap)))
            (return)))))))
    (call $heap_free (local.get $p)))
  ;; Releases every kept block to the allocator. Returns how many.
  (func $d3d_private_flush (export "d3d_private_flush") (result i32)
    (local $k i32) (local $p i32) (local $n i32)
    (loop $classes
      (block $empty (loop $walk
        (local.set $p (call $d3d_keep_get (local.get $k)))
        (br_if $empty (i32.eqz (local.get $p)))
        (call $d3d_keep_set (local.get $k) (i32.load (call $g2w (local.get $p))))
        (call $heap_free (local.get $p))
        (local.set $n (i32.add (local.get $n) (i32.const 1)))
        (br $walk)))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br_if $classes (i32.lt_u (local.get $k) (i32.const 16))))
    (global.set $d3d_keep_bytes (i32.const 0))
    (local.get $n))

  ;; The free list is instance-local; other instances own disjoint lists even
  ;; though arena records are shared. No allocations, live-block moves,
  ;; retired-tail adoption or guest CPU state changes. Bottom-up merge sort
  ;; bounds work to O(n log n) over a list $heap_chain_tail has already proven
  ;; acyclic. Returns pairs joined, or -1 for an invalid list (unchanged).
  ;; Callers: $heap_alloc's miss path above, and the software D3D backend
  ;; once a native allocation fails (its free-list diagnostic).
  (func (export "d3d_render_coalesce_heap") (result i32)
    (call $d3d_render_coalesce))
  (func $d3d_render_coalesce (result i32)
    (local $head i32) (local $width i32) (local $p i32) (local $q i32)
    (local $psize i32) (local $qsize i32) (local $item i32) (local $tail i32)
    (local $newhead i32) (local $merges i32) (local $cur i32) (local $next i32)
    (local $wa i32) (local $size i32) (local $joined i32) (local $by_size i32)
    (drop (call $d3d_private_flush))
    (call $heap_bins_flush)
    (call $heap_fl_forget) ;; coalescing grows blocks in place
    (global.set $heap_freed_since_merge (i64.const 0))
    (local.set $head (global.get $free_list))
    (if (i32.eq (call $heap_chain_tail (local.get $head)) (i32.const -1))
      (then (return (i32.const -1))))
    (if (i32.eqz (local.get $head)) (then (return (i32.const 0))))
    (loop $order (result i32)
    (local.set $width (i32.const 1))
    (loop $sort
      (local.set $p (local.get $head))
      (local.set $newhead (i32.const 0)) (local.set $tail (i32.const 0))
      (local.set $merges (i32.const 0))
      (block $pass_done (loop $runs
        (br_if $pass_done (i32.eqz (local.get $p)))
        (local.set $merges (i32.add (local.get $merges) (i32.const 1)))
        (local.set $q (local.get $p)) (local.set $psize (i32.const 0))
        (block $split_done (loop $split
          (br_if $split_done (i32.eqz (local.get $q)))
          (br_if $split_done (i32.eq (local.get $psize) (local.get $width)))
          (local.set $psize (i32.add (local.get $psize) (i32.const 1)))
          (local.set $q (i32.load offset=4 (call $g2w (local.get $q))))
          (br $split)))
        (local.set $qsize (local.get $width))
        (block $merge_done (loop $merge
          (br_if $merge_done (i32.and (i32.eqz (local.get $psize))
            (i32.or (i32.eqz (local.get $qsize)) (i32.eqz (local.get $q)))))
          (if (i32.and (i32.ne (local.get $psize) (i32.const 0))
            (i32.or (i32.eqz (local.get $qsize))
              (i32.or (i32.eqz (local.get $q))
                (if (result i32) (local.get $by_size)
                  (then (i32.le_u (i32.load (call $g2w (local.get $p))) (i32.load (call $g2w (local.get $q)))))
                  (else (i32.le_u (local.get $p) (local.get $q)))))))
            (then
              (local.set $item (local.get $p))
              (local.set $p (i32.load offset=4 (call $g2w (local.get $p))))
              (local.set $psize (i32.sub (local.get $psize) (i32.const 1))))
            (else
              (local.set $item (local.get $q))
              (local.set $q (i32.load offset=4 (call $g2w (local.get $q))))
              (local.set $qsize (i32.sub (local.get $qsize) (i32.const 1)))))
          (if (local.get $tail)
            (then (i32.store offset=4 (call $g2w (local.get $tail)) (local.get $item)))
            (else (local.set $newhead (local.get $item))))
          (local.set $tail (local.get $item)) (br $merge)))
        (local.set $p (local.get $q)) (br $runs)))
      (i32.store offset=4 (call $g2w (local.get $tail)) (i32.const 0))
      (local.set $head (local.get $newhead))
      (local.set $width (i32.shl (local.get $width) (i32.const 1)))
      (br_if $sort (i32.gt_u (local.get $merges) (i32.const 1))))
    (global.set $free_list (local.get $head))
    (if (local.get $by_size) (then (return (local.get $joined))))
    ;; Validate disjointness before changing any block size. On overlap the
    ;; links remain sorted but every original block/header is retained.
    (local.set $cur (local.get $head))
    (block $checked (loop $check
      (local.set $wa (call $g2w (local.get $cur)))
      (local.set $next (i32.load offset=4 (local.get $wa)))
      (br_if $checked (i32.eqz (local.get $next)))
      (if (i64.gt_u (i64.add (i64.extend_i32_u (local.get $cur))
        (i64.extend_i32_u (i32.load (local.get $wa)))) (i64.extend_i32_u (local.get $next)))
        (then (return (i32.const -1))))
      (local.set $cur (local.get $next)) (br $check)))
    (local.set $cur (local.get $head))
    (block $done (loop $coalesce
      (local.set $wa (call $g2w (local.get $cur)))
      (local.set $size (i32.load (local.get $wa)))
      (local.set $next (i32.load offset=4 (local.get $wa)))
      (br_if $done (i32.eqz (local.get $next)))
      (if (i32.and (i32.eq (i32.add (local.get $cur) (local.get $size)) (local.get $next))
        (i32.eq (call $heap_arena_find (local.get $cur)) (call $heap_arena_find (local.get $next))))
        (then
          (i32.store (local.get $wa) (i32.add (local.get $size) (i32.load (call $g2w (local.get $next)))))
          (i32.store offset=4 (local.get $wa) (i32.load offset=4 (call $g2w (local.get $next))))
          (local.set $joined (i32.add (local.get $joined) (i32.const 1))))
        (else (local.set $cur (local.get $next))))
      (br $coalesce)))
    ;; First-fit allocation must not consume a large texture-sized free block
    ;; for tiny shader packets before that texture is rebound. Sorting the
    ;; coalesced blocks by size preserves smaller fits at the next submission.
    (local.set $by_size (i32.const 1))
    (br $order)))

  (func (export "d3d_render_adopt_free_list") (param $head i32) (result i32)
    (local $tail i32) (local $oldtail i32) (local $cur i32) (local $count i32)
    (if (i32.eqz (local.get $head)) (then (return (i32.const 0))))
    (local.set $tail (call $heap_chain_tail (local.get $head)))
    (local.set $oldtail (call $heap_chain_tail (global.get $free_list)))
    (if (i32.or (i32.eq (local.get $tail) (i32.const -1))
      (i32.or (i32.eq (local.get $oldtail) (i32.const -1))
        (i32.eq (local.get $tail) (local.get $oldtail)))) (then (return (i32.const -1))))
    (local.set $cur (local.get $head))
    (loop $count
      (local.set $count (i32.add (local.get $count) (i32.const 1)))
      (local.set $cur (i32.load offset=4 (call $g2w (local.get $cur))))
      (br_if $count (local.get $cur)))
    (call $heap_fl_forget)
    (i32.store offset=4 (call $g2w (local.get $tail)) (global.get $free_list))
    (global.set $free_list (local.get $head))
    (local.get $count))
