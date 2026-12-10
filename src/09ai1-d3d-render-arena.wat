;; ============================================================
;; The software D3D renderer's own memory: the render arena.
;;
;; Before this, every block the software executor needed -- the draw context
;; (up to ~1.8 MB), its vertex output and setup record, two 74 KB shader-VM
;; contexts, VM programs, shader IR, the fixed-function IR and its cache, the
;; vertex/index/constant copies and descriptors the JS Device writes, and the
;; resident texture levels -- came from the guest's own heap, a first-fit walk
;; past every block the game keeps there, and went back to it at the end of
;; the draw. a4e0a877a made that cheap (a private size-class cache in front of
;; $heap_alloc and a merge on miss); this takes rendering off the guest heap
;; altogether. A game's HeapAlloc no longer sees a single render allocation.
;;
;; LIFETIMES. A block's lifetime decides where it goes, not its size:
;;   - transient: everything that lives no longer than the draw that made it.
;;     A LIFO stack growing DOWN from the top of the slot. Allocation is a
;;     subtract and a compare. A free marks the block dead and pops every dead
;;     block off the top, so frees in any order are safe and a draw that frees
;;     what it made leaves the stack exactly where it started. Draws on one
;;     instance never overlap (Device.draw runs prepare, every step and
;;     release before it returns), so the same addresses serve every draw: the
;;     context, its output and the VM register files are in effect allocated
;;     once and reused at the high-water mark, with no search and no merge.
;;   - persistent: what outlives a draw and is freed by name -- resident
;;     texture levels and the fixed-function packet cache. First fit over an
;;     address-ordered free list growing UP from the bottom of the slot,
;;     coalesced on free; the top block's free lowers the bump. These change
;;     only when a texture is uploaded or released, never per draw. The pool
;;     may bump through the lower half of the slot only; past that it takes
;;     page-backed overflow chunks from the sparse pool ($dra_grow), since a
;;     game's texture set is the game's size, not the renderer's.
;; A request that still does not fit fails with 0 and counts an out-of-arena
;; event (stat 7). The JS Device turns that into a thrown 'render arena
;; exhausted' error and, for a draw whose batches cannot
;; all be held, streams them one at a time instead (holdsBatches).
;;
;; SCOPE. Shared native code (shader IR, canonicalizer, VM compiler, fixed
;; lowering) is also called by the guest-side D3D9/GL frontends, whose
;; objects live as long as a guest shader does. So the shared allocator,
;; $d3d_render_alloc, takes the transient stack only inside a draw scope
;; (d3d_render_arena_scope_begin/_end, opened by the Device around each
;; draw) and the guest heap otherwise, exactly as before. $d3d_render_free
;; routes by address, so a block always goes back where it came from.
;;
;; WHERE. Not a fixed region: a 32MB slot mapped from the sparse backing pool
;; ($VIRTUAL_BACKING_BASE) the first time an instance renders -- headless
;; main's, in the browser the render Worker's -- plus overflow chunks, each a
;; page-backed view exactly like the Device's render targets (guest_map_alloc),
;; registered as a mapped view so the guest's VirtualFree refuses it. A fixed
;; region was tried first and measured worse: any slot size that holds GTA
;; III's resident set (30MB+ at its menu) taken out of the 288MB pool for every
;; app, rendering or not, refused Black & White 2's HeapReAlloc growth series
;; (test-heap-arena-release) at 256MB. An app that never renders through the
;; software executor pays nothing. Each instance has its own slot (the globals
;; below are per instance; the pool's lock serializes the mapping), released
;; with every chunk by d3d_render_retire_heap. Everything is in linear memory
;; or this instance's globals, so a snapshot carries it whole.
;;
;; Block header, 16 bytes before the 16-aligned payload: +0 total size
;; (header included, a multiple of 16), +4 tag, +8 next free (persistent free
;; blocks only), +12 requested size.
;; ============================================================

  ;; The slot: 32MB. Its top half alone has to hold a whole large draw's
  ;; batches at once, so a late batch failure writes no pixels (the Device's
  ;; holdsBatches; it streams batches one at a time otherwise): 35 batches of
  ;; a 2950-triangle draw reserve 22MB, a GTA III draw ~0.5MB. Its first 1KB is
  ;; the chunk table; the persistent pool may bump through half of the rest.
  (global $DRA_SLOT_BYTES i32 (i32.const 0x02000000))
  ;; Overflow chunks: at most this many (the table's other 63 entries), each
  ;; at least 4MB.
  (global $DRA_MAX_CHUNKS i32 (i32.const 63))
  (global $DRA_CHUNK_MIN i32 (i32.const 0x00400000))

  ;; This instance's slot: [base, end), 0/0 until claimed.
  (global $dra_base (mut i32) (i32.const 0))
  (global $dra_end (mut i32) (i32.const 0))
  (global $dra_table (mut i32) (i32.const 0))      ;; chunk table (slot chunk + 0)
  (global $dra_ptop (mut i32) (i32.const 0))       ;; persistent bump (grows up)
  (global $dra_tlow (mut i32) (i32.const 0))       ;; transient top (grows down)
  (global $dra_pfree (mut i32) (i32.const 0))      ;; persistent free list, by address
  (global $dra_scope (mut i32) (i32.const 0))      ;; open draw scopes
  (global $dra_mark (mut i32) (i32.const 0))       ;; $dra_tlow when the outer scope opened
  (global $dra_tpeak (mut i32) (i32.const 0))
  (global $dra_ppeak (mut i32) (i32.const 0))
  (global $dra_plive (mut i32) (i32.const 0))
  (global $dra_oom (mut i32) (i32.const 0))
  (global $dra_leaks (mut i32) (i32.const 0))
  (global $dra_tallocs (mut i32) (i32.const 0))
  (global $dra_pallocs (mut i32) (i32.const 0))
  (global $dra_nchunks (mut i32) (i32.const 0))    ;; overflow chunks held
  (global $dra_cbytes (mut i32) (i32.const 0))     ;; their bytes

  ;; A page-backed view of $bytes (a multiple of 4KB) from the sparse backing
  ;; pool -- what guest_map_alloc gives the Device's targets -- registered as a
  ;; mapped view so the guest's VirtualFree refuses it. Records it as chunk
  ;; table entry $index {wasm base, guest base, bytes, 0}; the table lives in
  ;; the slot chunk's first 1KB, so entry 0 is written once the slot exists.
  ;; Wasm address, or 0 when the pool has no contiguous span.
  (func $dra_map (param $bytes i32) (param $index i32) (result i32)
    (local $guest i32) (local $w i32) (local $e i32)
    (if (i32.ge_u (i32.load (global.get $MAPPED_VIEW_TABLE)) (global.get $MAX_MAPPED_VIEWS))
      (then (return (i32.const 0))))
    (local.set $guest (call $virtual_alloc_committed (local.get $bytes)))
    (if (i32.eqz (local.get $guest)) (then (return (i32.const 0))))
    (local.set $w (call $g2w (local.get $guest)))
    ;; One contiguous wasm span, or it is no use as a pool.
    (if (i32.ne (call $g2w (i32.add (local.get $guest) (i32.sub (local.get $bytes) (i32.const 1))))
          (i32.add (local.get $w) (i32.sub (local.get $bytes) (i32.const 1))))
      (then
        (call $lock_acquire (global.get $LOCK_VIRTUAL_MAP))
        (drop (call $virtual_map_release_locked (local.get $guest)))
        (call $lock_release (global.get $LOCK_VIRTUAL_MAP))
        (return (i32.const 0))))
    (call $mapped_view_register (local.get $guest) (local.get $bytes))
    (if (i32.eqz (local.get $index)) (then (global.set $dra_table (local.get $w))))
    (local.set $e (i32.add (global.get $dra_table) (i32.shl (local.get $index) (i32.const 4))))
    (i32.store (local.get $e) (local.get $w))
    (i32.store offset=4 (local.get $e) (local.get $guest))
    (i32.store offset=8 (local.get $e) (local.get $bytes))
    (i32.store offset=12 (local.get $e) (i32.const 0))
    (local.get $w))

  ;; Gives table entry $index's chunk back to the sparse pool.
  (func $dra_unmap (param $index i32)
    (local $guest i32)
    (local.set $guest (i32.load offset=4 (i32.add (global.get $dra_table) (i32.shl (local.get $index) (i32.const 4)))))
    (call $lock_acquire (global.get $LOCK_VIRTUAL_MAP))
    (if (call $virtual_map_release_locked (local.get $guest))
      (then (call $mapped_view_unregister (local.get $guest))))
    (call $lock_release (global.get $LOCK_VIRTUAL_MAP)))

  ;; 1 when $p lies in one of this instance's overflow chunks (entries 1..n).
  (func $dra_in_chunk (param $p i32) (result i32)
    (local $e i32) (local $n i32)
    (if (i32.eqz (global.get $dra_nchunks)) (then (return (i32.const 0))))
    (local.set $e (i32.add (global.get $dra_table) (i32.const 16)))
    (local.set $n (global.get $dra_nchunks))
    (block $no (loop $scan
      (br_if $no (i32.eqz (local.get $n)))
      (if (i32.lt_u (i32.sub (local.get $p) (i32.load (local.get $e))) (i32.load offset=8 (local.get $e)))
        (then (return (i32.const 1))))
      (local.set $e (i32.add (local.get $e) (i32.const 16)))
      (local.set $n (i32.sub (local.get $n) (i32.const 1)))
      (br $scan)))
    (i32.const 0))

  ;; Persistent overflow: when the pool's half of the slot is used up, take
  ;; another chunk and put it on the free list whole. A 16-byte allocated
  ;; sentinel ends every chunk, so a free block never merges across into a
  ;; neighbouring one. Chunks stay until the slot is released: the pool grows
  ;; to the instance's high-water mark and the guest heap is never touched.
  ;; 1 when a block of $need now fits.
  (func $dra_grow (param $need i32) (result i32)
    (local $bytes i32) (local $w i32)
    (if (i32.ge_u (global.get $dra_nchunks) (global.get $DRA_MAX_CHUNKS)) (then (return (i32.const 0))))
    (if (i32.gt_u (local.get $need) (i32.const 0x7FF00000)) (then (return (i32.const 0))))
    (local.set $bytes (i32.and (i32.add (local.get $need) (i32.const 0x100F)) (i32.const 0xFFFFF000)))
    (if (i32.lt_u (local.get $bytes) (global.get $DRA_CHUNK_MIN)) (then (local.set $bytes (global.get $DRA_CHUNK_MIN))))
    (local.set $w (call $dra_map (local.get $bytes) (i32.add (global.get $dra_nchunks) (i32.const 1))))
    (if (i32.eqz (local.get $w)) (then (return (i32.const 0))))
    (global.set $dra_nchunks (i32.add (global.get $dra_nchunks) (i32.const 1)))
    (global.set $dra_cbytes (i32.add (global.get $dra_cbytes) (local.get $bytes)))
    ;; The sentinel, then the rest as one free block: freeing a fake live
    ;; block of that size links it in address order through the usual path.
    (i32.store (i32.add (local.get $w) (i32.sub (local.get $bytes) (i32.const 16))) (i32.const 16))
    (i32.store offset=4 (i32.add (local.get $w) (i32.sub (local.get $bytes) (i32.const 16))) (i32.const 0x53504152)) ;; 'RAPS'
    (i32.store (local.get $w) (i32.sub (local.get $bytes) (i32.const 16)))
    (i32.store offset=4 (local.get $w) (i32.const 0x4C504152))
    (global.set $dra_plive (i32.add (global.get $dra_plive) (i32.sub (local.get $bytes) (i32.const 16))))
    (call $dra_free (i32.add (local.get $w) (i32.const 16)))
    (i32.const 1))

  (func $dra_slot_bytes (result i32)
    (i32.sub (global.get $DRA_SLOT_BYTES) (i32.const 0x400)))

  ;; 1 once this instance owns a slot: the first render allocation maps it.
  (func $dra_claim (result i32)
    (local $w i32)
    (if (global.get $dra_end) (then (return (i32.const 1))))
    (local.set $w (call $dra_map (global.get $DRA_SLOT_BYTES) (i32.const 0)))
    (if (local.get $w)
      (then
        (global.set $dra_base (i32.add (local.get $w) (i32.const 0x400)))
        (global.set $dra_end (i32.add (local.get $w) (global.get $DRA_SLOT_BYTES)))
        (global.set $dra_ptop (global.get $dra_base))
        (global.set $dra_tlow (global.get $dra_end))
        (global.set $dra_pfree (i32.const 0))
        (global.set $dra_nchunks (i32.const 0))
        (return (i32.const 1))))
    (global.set $dra_oom (i32.add (global.get $dra_oom) (i32.const 1)))
    (i32.const 0))

  ;; Total block bytes for a payload, or 0 when it cannot be represented.
  (func $dra_alloc_transient (param $size i32) (result i32)
    (local $need i32) (local $h i32)
    ;; Inline: the mapped check and the rounding are the whole per-draw path.
    (if (i32.eqz (global.get $dra_end))
      (then (if (i32.eqz (call $dra_claim)) (then (return (i32.const 0))))))
    (local.set $need (if (result i32) (i32.gt_u (local.get $size) (i32.const 0x7FFFFF00))
      (then (i32.const 0))
      (else (i32.and (i32.add (local.get $size) (i32.const 31)) (i32.const -16)))))
    (if (i32.or (i32.eqz (local.get $need))
          (i32.gt_u (local.get $need) (i32.sub (global.get $dra_tlow) (global.get $dra_ptop))))
      (then (global.set $dra_oom (i32.add (global.get $dra_oom) (i32.const 1))) (return (i32.const 0))))
    (local.set $h (i32.sub (global.get $dra_tlow) (local.get $need)))
    (global.set $dra_tlow (local.get $h))
    (i32.store (local.get $h) (local.get $need))
    (i32.store offset=4 (local.get $h) (i32.const 0x4C544152))   ;; 'RATL' transient live
    (i32.store offset=12 (local.get $h) (local.get $size))
    (global.set $dra_tallocs (i32.add (global.get $dra_tallocs) (i32.const 1)))
    (if (i32.gt_u (i32.sub (global.get $dra_end) (local.get $h)) (global.get $dra_tpeak))
      (then (global.set $dra_tpeak (i32.sub (global.get $dra_end) (local.get $h)))))
    (i32.add (local.get $h) (i32.const 16)))

  (func $dra_alloc_persistent (param $size i32) (result i32)
    (local $need i32) (local $p i32) (local $prev i32) (local $have i32) (local $rest i32)
    (local $bumped i32)
    ;; Inline: the mapped check and the rounding are the whole per-draw path.
    (if (i32.eqz (global.get $dra_end))
      (then (if (i32.eqz (call $dra_claim)) (then (return (i32.const 0))))))
    (local.set $need (if (result i32) (i32.gt_u (local.get $size) (i32.const 0x7FFFFF00))
      (then (i32.const 0))
      (else (i32.and (i32.add (local.get $size) (i32.const 31)) (i32.const -16)))))
    (if (i32.eqz (local.get $need))
      (then (global.set $dra_oom (i32.add (global.get $dra_oom) (i32.const 1))) (return (i32.const 0))))
    (local.set $p (global.get $dra_pfree))
    (block $found
      (block $miss (loop $walk
        (br_if $miss (i32.eqz (local.get $p)))
        (local.set $have (i32.load (local.get $p)))
        (br_if $found (i32.ge_u (local.get $have) (local.get $need)))
        (local.set $prev (local.get $p))
        (local.set $p (i32.load offset=8 (local.get $p)))
        (br $walk)))
      ;; No free block fits: bump, if that stays within the pool's half of
      ;; the slot (the other half is the transient stack's alone) and the
      ;; stack leaves room; otherwise take an overflow chunk and walk again.
      (if (i32.or
            (i32.gt_u (local.get $need) (i32.sub (global.get $dra_tlow) (global.get $dra_ptop)))
            (i32.gt_u (i32.add (i32.sub (global.get $dra_ptop) (global.get $dra_base)) (local.get $need))
              (i32.shr_u (call $dra_slot_bytes) (i32.const 1))))
        (then
          (if (call $dra_grow (local.get $need))
            (then (return (call $dra_alloc_persistent (local.get $size)))))
          (global.set $dra_oom (i32.add (global.get $dra_oom) (i32.const 1))) (return (i32.const 0))))
      (local.set $p (global.get $dra_ptop))
      (global.set $dra_ptop (i32.add (local.get $p) (local.get $need)))
      (i32.store (local.get $p) (local.get $need))
      (local.set $bumped (i32.const 1))
      (br $found))
    (if (i32.eqz (local.get $bumped)) (then ;; taken from the list
      (local.set $rest (i32.sub (local.get $have) (local.get $need)))
      (if (i32.ge_u (local.get $rest) (i32.const 64))
        (then ;; split: the tail stays free, in the same list position
          (i32.store (i32.add (local.get $p) (local.get $need)) (local.get $rest))
          (i32.store offset=4 (i32.add (local.get $p) (local.get $need)) (i32.const 0x46504152))
          (i32.store offset=8 (i32.add (local.get $p) (local.get $need)) (i32.load offset=8 (local.get $p)))
          (i32.store (local.get $p) (local.get $need))
          (local.set $rest (i32.add (local.get $p) (local.get $need))))
        (else (local.set $rest (i32.load offset=8 (local.get $p)))))
      (if (local.get $prev)
        (then (i32.store offset=8 (local.get $prev) (local.get $rest)))
        (else (global.set $dra_pfree (local.get $rest))))))
    (i32.store offset=4 (local.get $p) (i32.const 0x4C504152))   ;; 'RAPL' persistent live
    (i32.store offset=8 (local.get $p) (i32.const 0))
    (i32.store offset=12 (local.get $p) (local.get $size))
    (global.set $dra_plive (i32.add (global.get $dra_plive) (i32.load (local.get $p))))
    (global.set $dra_pallocs (i32.add (global.get $dra_pallocs) (i32.const 1)))
    (if (i32.gt_u (i32.sub (global.get $dra_ptop) (global.get $dra_base)) (global.get $dra_ppeak))
      (then (global.set $dra_ppeak (i32.sub (global.get $dra_ptop) (global.get $dra_base)))))
    (i32.add (local.get $p) (i32.const 16)))

  ;; A pointer into this instance's slot or one of its overflow chunks.
  (func $d3d_render_owns (param $p i32) (result i32)
    (if (i32.lt_u (i32.sub (local.get $p) (global.get $dra_base)) (i32.sub (global.get $dra_end) (global.get $dra_base)))
      (then (return (i32.const 1))))
    (call $dra_in_chunk (local.get $p)))

  ;; Frees a payload this instance's slot handed out. Anything else -- another
  ;; slot's block, a block already freed, a pointer into the middle of one --
  ;; traps: the arena never guesses.
  (func $dra_free (param $p i32)
    (local $h i32) (local $tag i32) (local $size i32) (local $q i32) (local $prev i32) (local $next i32)
    (local $chunk i32)
    (local.set $h (i32.sub (local.get $p) (i32.const 16)))
    (if (i32.ne (i32.and (local.get $p) (i32.const 15)) (i32.const 0)) (then (unreachable)))
    (if (i32.or (i32.lt_u (local.get $h) (global.get $dra_base)) (i32.ge_u (local.get $h) (global.get $dra_end)))
      (then
        (if (i32.eqz (call $dra_in_chunk (local.get $h))) (then (unreachable)))
        (local.set $chunk (i32.const 1))))
    (local.set $tag (i32.load offset=4 (local.get $h)))
    (local.set $size (i32.load (local.get $h)))
    (if (i32.eq (local.get $tag) (i32.const 0x4C544152)) (then
      (if (local.get $chunk) (then (unreachable)))
      (if (i32.lt_u (local.get $h) (global.get $dra_tlow)) (then (unreachable)))
      (i32.store offset=4 (local.get $h) (i32.const 0x44544152))   ;; 'RATD' transient dead
      ;; Pop every dead block off the top of the stack.
      (local.set $q (global.get $dra_tlow))
      (block $done (loop $pop
        (br_if $done (i32.ge_u (local.get $q) (global.get $dra_end)))
        (br_if $done (i32.ne (i32.load offset=4 (local.get $q)) (i32.const 0x44544152)))
        (i32.store offset=4 (local.get $q) (i32.const 0))
        (local.set $q (i32.add (local.get $q) (i32.load (local.get $q))))
        (br $pop)))
      (global.set $dra_tlow (local.get $q))
      (return)))
    (if (i32.ne (local.get $tag) (i32.const 0x4C504152)) (then (unreachable)))
    (if (i32.and (i32.eqz (local.get $chunk)) (i32.ge_u (local.get $h) (global.get $dra_ptop))) (then (unreachable)))
    (global.set $dra_plive (i32.sub (global.get $dra_plive) (local.get $size)))
    (i32.store offset=4 (local.get $h) (i32.const 0x46504152))     ;; 'RAPF' persistent free
    ;; Insert by address; merge with the following and the preceding block.
    (local.set $next (global.get $dra_pfree))
    (block $placed (loop $find
      (br_if $placed (i32.eqz (local.get $next)))
      (br_if $placed (i32.gt_u (local.get $next) (local.get $h)))
      (local.set $prev (local.get $next))
      (local.set $next (i32.load offset=8 (local.get $next)))
      (br $find)))
    (if (i32.eq (i32.add (local.get $h) (local.get $size)) (local.get $next)) (then
      (local.set $size (i32.add (local.get $size) (i32.load (local.get $next))))
      (i32.store offset=4 (local.get $next) (i32.const 0))
      (local.set $next (i32.load offset=8 (local.get $next)))))
    (if (i32.and (i32.ne (local.get $prev) (i32.const 0))
          (i32.eq (i32.add (local.get $prev) (i32.load (local.get $prev))) (local.get $h)))
      (then ;; absorbed by the preceding free block, already linked
        (i32.store offset=4 (local.get $h) (i32.const 0))
        (local.set $h (local.get $prev))
        (local.set $size (i32.add (local.get $size) (i32.load (local.get $prev)))))
      (else
        (if (local.get $prev)
          (then (i32.store offset=8 (local.get $prev) (local.get $h)))
          (else (global.set $dra_pfree (local.get $h))))))
    (i32.store (local.get $h) (local.get $size))
    (i32.store offset=8 (local.get $h) (local.get $next))
    ;; The block that ends at the bump goes back to it instead of the list.
    (if (i32.eq (i32.add (local.get $h) (local.get $size)) (global.get $dra_ptop))
      (then
        (call $dra_unlink (local.get $h))
        (i32.store offset=4 (local.get $h) (i32.const 0))
        (global.set $dra_ptop (local.get $h)))))

  ;; Removes $h from the persistent free list if it is there (it is the block
  ;; just merged into the bump, so at most one walk).
  (func $dra_unlink (param $h i32)
    (local $p i32) (local $prev i32)
    (local.set $p (global.get $dra_pfree))
    (block $done (loop $walk
      (br_if $done (i32.eqz (local.get $p)))
      (if (i32.eq (local.get $p) (local.get $h)) (then
        (if (local.get $prev)
          (then (i32.store offset=8 (local.get $prev) (i32.load offset=8 (local.get $h))))
          (else (global.set $dra_pfree (i32.load offset=8 (local.get $h)))))
        (return)))
      (local.set $prev (local.get $p))
      (local.set $p (i32.load offset=8 (local.get $p)))
      (br $walk))))

  ;; The shared allocator for render-side native code. Wasm address or 0.
  ;; Inside a draw scope: the transient stack. Outside (the guest-side
  ;; frontends): the guest heap, as before this file existed.
  (func $d3d_render_alloc (param $size i32) (result i32)
    (local $g i32)
    (if (global.get $dra_scope) (then (return (call $dra_alloc_transient (local.get $size)))))
    (local.set $g (call $heap_alloc (local.get $size)))
    (if (i32.eqz (local.get $g)) (then (return (i32.const 0))))
    (call $g2w (local.get $g)))
  ;; A render-side block that outlives the draw (the fixed-function cache).
  ;; Arena only.
  (func $d3d_render_alloc_persistent (param $size i32) (result i32)
    (call $dra_alloc_persistent (local.get $size)))
  ;; Takes any wasm address $d3d_render_alloc* returned (0 is ignored).
  (func $d3d_render_free (param $p i32)
    (if (i32.eqz (local.get $p)) (then (return)))
    (if (call $d3d_render_owns (local.get $p))
      (then (call $dra_free (local.get $p)))
      (else (call $heap_free (call $w2g (local.get $p))))))

  ;; ---- host exports (lib/d3d9-software-backend.js) ----

  ;; Opens a draw scope: transient allocations until the matching end. 0 when
  ;; no slot can be claimed (the Device then fails the draw).
  (func (export "d3d_render_arena_scope_begin") (result i32)
    (if (i32.eqz (call $dra_claim)) (then (return (i32.const 0))))
    (if (i32.eqz (global.get $dra_scope)) (then (global.set $dra_mark (global.get $dra_tlow))))
    (global.set $dra_scope (i32.add (global.get $dra_scope) (i32.const 1)))
    (i32.const 1))
  ;; Closes one. Returns the transient bytes the scope left live (0 when every
  ;; draw freed what it made); a nonzero end counts a leak (stat 8) and keeps
  ;; the blocks -- they are still someone's.
  (func (export "d3d_render_arena_scope_end") (result i32)
    (local $left i32)
    (if (i32.eqz (global.get $dra_scope)) (then (return (i32.const 0))))
    (global.set $dra_scope (i32.sub (global.get $dra_scope) (i32.const 1)))
    (if (global.get $dra_scope) (then (return (i32.const 0))))
    (local.set $left (i32.sub (global.get $dra_mark) (global.get $dra_tlow)))
    (if (local.get $left) (then (global.set $dra_leaks (i32.add (global.get $dra_leaks) (i32.const 1)))))
    (local.get $left))
  ;; JS-side blocks: $persistent 0 = this draw, 1 = until freed by name.
  (func (export "d3d_render_arena_alloc") (param $size i32) (param $persistent i32) (result i32)
    (if (result i32) (local.get $persistent)
      (then (call $dra_alloc_persistent (local.get $size)))
      (else (call $dra_alloc_transient (local.get $size)))))
  (func (export "d3d_render_arena_free") (param $p i32)
    (call $d3d_render_free (local.get $p)))
  ;; 0 slot mapped (1/0), 1 transient bytes in use, 2 transient
  ;; peak, 3 persistent bytes below the bump, 4 persistent peak, 5 persistent
  ;; live bytes, 6 bytes free between the two, 7 out-of-arena events, 8 leaky
  ;; scope ends, 9 transient allocations, 10 persistent allocations, 11 slot
  ;; bytes, 12 open scopes, 13 overflow chunks, 14 their bytes,
  ;; 15/16 the slot's wasm bounds. Unknown: -1.
  (func (export "d3d_render_arena_stat") (param $i i32) (result i32)
    (if (i32.eqz (local.get $i)) (then (return (i32.ne (global.get $dra_end) (i32.const 0)))))
    (if (i32.eq (local.get $i) (i32.const 1)) (then (return (i32.sub (global.get $dra_end) (global.get $dra_tlow)))))
    (if (i32.eq (local.get $i) (i32.const 2)) (then (return (global.get $dra_tpeak))))
    (if (i32.eq (local.get $i) (i32.const 3)) (then (return (i32.sub (global.get $dra_ptop) (global.get $dra_base)))))
    (if (i32.eq (local.get $i) (i32.const 4)) (then (return (global.get $dra_ppeak))))
    (if (i32.eq (local.get $i) (i32.const 5)) (then (return (global.get $dra_plive))))
    (if (i32.eq (local.get $i) (i32.const 6)) (then (return
      (if (result i32) (global.get $dra_end)
        (then (i32.sub (global.get $dra_tlow) (global.get $dra_ptop)))
        (else (call $dra_slot_bytes))))))
    (if (i32.eq (local.get $i) (i32.const 7)) (then (return (global.get $dra_oom))))
    (if (i32.eq (local.get $i) (i32.const 8)) (then (return (global.get $dra_leaks))))
    (if (i32.eq (local.get $i) (i32.const 9)) (then (return (global.get $dra_tallocs))))
    (if (i32.eq (local.get $i) (i32.const 10)) (then (return (global.get $dra_pallocs))))
    (if (i32.eq (local.get $i) (i32.const 11)) (then (return (call $dra_slot_bytes))))
    (if (i32.eq (local.get $i) (i32.const 12)) (then (return (global.get $dra_scope))))
    (if (i32.eq (local.get $i) (i32.const 13)) (then (return (global.get $dra_nchunks))))
    (if (i32.eq (local.get $i) (i32.const 14)) (then (return (global.get $dra_cbytes))))
    (if (i32.eq (local.get $i) (i32.const 15)) (then (return (global.get $dra_base))))
    (if (i32.eq (local.get $i) (i32.const 16)) (then (return (global.get $dra_end))))
    (i32.const -1))
  ;; Gives the slot back (render-instance retirement, d3d_render_retire_heap).
  ;; Returns the bytes still live in it, which a clean shutdown makes 0; the
  ;; slot is released either way, since nothing on a retired instance can
  ;; touch it again.
  (func $d3d_render_arena_release (export "d3d_render_arena_release") (result i32)
    (local $live i32)
    (if (i32.eqz (global.get $dra_end)) (then (return (i32.const 0))))
    (local.set $live (i32.add (global.get $dra_plive) (i32.sub (global.get $dra_end) (global.get $dra_tlow))))
    ;; Overflow chunks first: the table they are listed in is the slot's.
    (block $done (loop $each
      (br_if $done (i32.eqz (global.get $dra_nchunks)))
      (call $dra_unmap (global.get $dra_nchunks))
      (global.set $dra_nchunks (i32.sub (global.get $dra_nchunks) (i32.const 1)))
      (br $each)))
    (global.set $dra_cbytes (i32.const 0))
    (call $dra_unmap (i32.const 0))
    (global.set $dra_base (i32.const 0)) (global.set $dra_end (i32.const 0))
    (global.set $dra_table (i32.const 0)) (global.set $dra_ptop (i32.const 0))
    (global.set $dra_tlow (i32.const 0)) (global.set $dra_pfree (i32.const 0))
    (global.set $dra_scope (i32.const 0)) (global.set $dra_plive (i32.const 0))
    (local.get $live))
