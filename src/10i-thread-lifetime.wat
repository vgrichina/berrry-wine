;; Cooperative thread storage handoff, only at host slice boundaries. The host
;; must finish detach/exit cleanup and revoke every continuation before retiring
;; an instance. Live guest allocations remain valid in their original arenas.
  ;; Bootstrap from the surviving allocator instead of reserving a fresh 1-MB
  ;; private arena for 344 bytes of TLS metadata. Return vector/node as two
  ;; unsigned DWORDs; no registry mutation happens until the child attaches.
  (func (export "thread_allocate_tls_storage") (result i64)
    (local $vector i32) (local $node i32)
    (local.set $vector (call $heap_alloc (i32.shl (global.get $TLS_SLOT_COUNT) (i32.const 2))))
    (if (i32.eqz (local.get $vector)) (then (return (i64.const 0))))
    (local.set $node (call $heap_alloc (i32.const 8)))
    (if (i32.eqz (local.get $node))
      (then (call $heap_free (local.get $vector)) (return (i64.const 0))))
    (call $zero_memory (call $g2w (local.get $vector)) (i32.shl (global.get $TLS_SLOT_COUNT) (i32.const 2)))
    (i64.or (i64.extend_i32_u (local.get $vector))
      (i64.shl (i64.extend_i32_u (local.get $node)) (i64.const 32))))

  ;; Fresh cooperative instance only, before any guest code or TLS access.
  (func (export "thread_attach_tls_storage") (param $vector i32) (param $node i32)
    (call $tls_lock)
    (call $gs32 (local.get $node) (i32.load offset=8 (global.get $TLS_NEXT_INDEX_SHARED)))
    (call $gs32 (i32.add (local.get $node) (i32.const 4)) (local.get $vector))
    (i32.store offset=8 (global.get $TLS_NEXT_INDEX_SHARED) (local.get $node))
    (global.set $tls_registry_node (local.get $node))
    (global.set $tls_slots (local.get $vector))
    (call $tls_unlock))

  (func (export "thread_retire_storage") (param $tib i32)
    (local $node i32) (local $prev i32) (local $next i32)
    ;; Unlink before freeing: TlsFree walks this process-wide list under the
    ;; same lock. Values stored in TLS slots belong to the application.
    (call $tls_lock)
    (local.set $node (i32.load offset=8 (global.get $TLS_NEXT_INDEX_SHARED)))
    (block $done (loop $walk
      (br_if $done (i32.eqz (local.get $node)))
      (local.set $next (call $gl32 (local.get $node)))
      (if (i32.eq (local.get $node) (global.get $tls_registry_node))
        (then
          (if (local.get $prev)
            (then (call $gs32 (local.get $prev) (local.get $next)))
            (else (i32.store offset=8 (global.get $TLS_NEXT_INDEX_SHARED) (local.get $next))))
          (br $done)))
      (local.set $prev (local.get $node))
      (local.set $node (local.get $next)) (br $walk)))
    (call $tls_unlock)
    (call $heap_free (global.get $tls_slots))
    (call $heap_free (global.get $tls_registry_node))
    (global.set $tls_slots (i32.const 0))
    (global.set $tls_registry_node (i32.const 0))
    (if (i32.and (i32.ne (local.get $tib) (i32.const 0))
      (i32.eq (global.get $fs_base) (local.get $tib)))
      (then (call $heap_free (local.get $tib))
        (global.set $fs_base (i32.const 0))))
    (call $heap_arena_free_tail (global.get $heap_ptr) (global.get $heap_end) (global.get $heap_arena_record))
    (call $heap_arena_free_tail (global.get $heap_sparse_ptr) (global.get $heap_sparse_end) (global.get $heap_sparse_record))
    (global.set $heap_ptr (i32.const 0))
    (global.set $heap_end (i32.const 0))
    (global.set $heap_arena_record (i32.const 0))
    (global.set $heap_sparse_ptr (i32.const 0))
    (global.set $heap_sparse_end (i32.const 0))
    (global.set $heap_sparse_record (i32.const 0)))

  ;; Move, never copy, private free-list ownership. Large blocks stay on the
  ;; large list so tiny TLS requests cannot carve up a reusable large arena.
  (func (export "thread_take_heap_free") (param $large i32) (result i32)
    (local $head i32)
    (if (local.get $large)
      (then
        (local.set $head (global.get $heap_large_free))
        (global.set $heap_large_free (i32.const 0)))
      (else
        (call $heap_bins_flush)
        (call $heap_fl_forget)
        (local.set $head (global.get $free_list))
        (global.set $free_list (i32.const 0))))
    (local.get $head))

  ;; Validated walk to a free chain's terminal block, or -1. Same per-node
  ;; checks as $d3d_render_list_tail, but cycles are found with Brent's
  ;; algorithm instead of a 65536-node cap: a heap's free list is ordinary
  ;; allocator state with no length limit (Morrowind's main list holds ~152K
  ;; blocks when its DirectShow threads exit), and the cap made every such
  ;; handoff look like a corrupt list. Every node is validated to lie in a
  ;; registered arena, so the walk ends at 0 or detects the cycle within
  ;; ~3x the node count.
  (func $thread_heap_chain_tail (param $head i32) (result i32)
    (local $cur i32) (local $tail i32) (local $wa i32)
    (local $saved i32) (local $power i32) (local $lam i32)
    (local.set $cur (local.get $head))
    (local.set $saved (local.get $head))
    (local.set $power (i32.const 1))
    (block $done (loop $walk
      (br_if $done (i32.eqz (local.get $cur)))
      (if (i32.ne (i32.and (local.get $cur) (i32.const 7)) (i32.const 0)) (then (return (i32.const -1))))
      (if (i32.eqz (call $heap_arena_find (local.get $cur))) (then (return (i32.const -1))))
      (local.set $wa (call $g2w (local.get $cur)))
      (if (i32.or (i32.lt_u (local.get $wa) (i32.const 256))
        (i64.gt_u (i64.add (i64.extend_i32_u (local.get $wa)) (i64.const 8))
          (i64.shl (i64.extend_i32_u (memory.size)) (i64.const 16)))) (then (return (i32.const -1))))
      (if (call $heap_block_bad (local.get $cur) (i32.load (local.get $wa))) (then (return (i32.const -1))))
      (local.set $tail (local.get $cur))
      (local.set $cur (i32.load offset=4 (local.get $wa)))
      (local.set $lam (i32.add (local.get $lam) (i32.const 1)))
      ;; Back at the saved node: the chain is a cycle.
      (if (i32.eq (local.get $cur) (local.get $saved)) (then (return (i32.const -1))))
      (if (i32.eq (local.get $lam) (local.get $power))
        (then
          (local.set $saved (local.get $cur))
          (local.set $power (i32.shl (local.get $power) (i32.const 1)))
          (local.set $lam (i32.const 0))))
      (br $walk)))
    (local.get $tail))

  ;; 1 adopted, 0 nothing to adopt. Refusals leave both lists untouched:
  ;; -1 incoming chain invalid, -2 receiving list invalid, -3 the two chains
  ;; share a tail (intersection / double adoption).
  (func (export "thread_adopt_heap_free") (param $head i32) (param $large i32) (result i32)
    (local $tail i32) (local $old i32) (local $oldtail i32)
    (if (i32.eqz (local.get $head)) (then (return (i32.const 0))))
    (call $heap_bins_flush)
    (local.set $old (select (global.get $heap_large_free) (global.get $free_list) (local.get $large)))
    (local.set $tail (call $thread_heap_chain_tail (local.get $head)))
    (if (i32.eq (local.get $tail) (i32.const -1)) (then (return (i32.const -1))))
    (local.set $oldtail (call $thread_heap_chain_tail (local.get $old)))
    (if (i32.eq (local.get $oldtail) (i32.const -1)) (then (return (i32.const -2))))
    (if (i32.eq (local.get $tail) (local.get $oldtail)) (then (return (i32.const -3))))
    (i32.store offset=4 (call $g2w (local.get $tail)) (local.get $old))
    (if (local.get $large)
      (then (global.set $heap_large_free (local.get $head)))
      (else (call $heap_fl_forget) (global.set $free_list (local.get $head))))
    (i32.const 1))
