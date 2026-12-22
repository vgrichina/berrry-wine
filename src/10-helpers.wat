  ;; ============================================================
  ;; HELPER FUNCTIONS
  ;; ============================================================

  ;; ---- PAINT_SCRATCH ring ----
  ;;
  ;; Every rect-taking primitive in here wants a WASM linear address, so a
  ;; painter needs somewhere to put four i32s. That used to be one shared RECT,
  ;; and painting nests: a wndproc that fills the rect, then sends a message
  ;; that paints something else, got its rect back rewritten. Hand out one of
  ;; PAINT_SCRATCH_SLOTS rects instead.
  ;;
  ;; $paint_scratch_take is a bump allocator that wraps. Wrapping is the whole
  ;; safety story for the common shape — fill a rect, pass it to one call, never
  ;; look at it again — since a slot is only reused after 15 more takes. Callers
  ;; that hold a rect *across* a dispatch into other windows bracket the
  ;; dispatch with $paint_scratch_mark / $paint_scratch_reset: the inner frame's
  ;; slots are recycled on the way out, the outer frame's (allocated before the
  ;; mark) are not.
  ;; A slot is a Win32 RECT and nothing else — $paint_rect below writes exactly
  ;; these four in this order, and every reader takes them back the same way
  ;; (e.g. $handle_InvalidateRgn feeds l/t/r/b straight into
  ;; $update_invalidate_rect). The `16` in the address arithmetic above is this
  ;; layout's size-of; the region comment in 01-header.wat calls PAINT_SCRATCH
  ;; "a ring of 16 RECTs" for the same reason.
  ;;
  ;; Emulator-private, NOT a guest ABI: the address handed out is a WASM linear
  ;; address. Never pass a slot to a full MSG writer: MSG is 28 bytes, and an
  ;; overrun of the final 16-byte slot reaches WND_CLASS_SLOT_TABLE. Internal
  ;; queue reads use instance-private result globals when only USER needs the
  ;; first four words; timer helpers only write the first four words of a slot.
  (layout PaintRect
    (field left   i32)   ;; +0
    (field top    i32)   ;; +4
    (field right  i32)   ;; +8
    (field bottom i32))  ;; +12  ends at +16, the ring's per-slot stride

  (func $paint_scratch_take (result i32)
    (local $slot i32)
    (local.set $slot (global.get $paint_scratch_cursor))
    (global.set $paint_scratch_cursor
      (i32.rem_u (i32.add (local.get $slot) (i32.const 1))
                 (global.get $PAINT_SCRATCH_SLOTS)))
    (i32.add (global.get $PAINT_SCRATCH) (i32.mul (local.get $slot) (i32.const 16))))

  ;; Fill a fresh scratch rect and return its address, so a call site can build
  ;; the rect inline in the argument it is passing.
  (func $paint_rect (param $l i32) (param $t i32) (param $r i32) (param $b i32) (result i32)
    (local $p i32)
    (local.set $p (call $paint_scratch_take))
    (store.field PaintRect left (local.get $p) (local.get $l))
    (store.field.memarg PaintRect top (local.get $p) (local.get $t))
    (store.field.memarg PaintRect right (local.get $p) (local.get $r))
    (store.field.memarg PaintRect bottom (local.get $p) (local.get $b))
    (local.get $p))

  (func $paint_scratch_mark (result i32) (global.get $paint_scratch_cursor))

  (func $paint_scratch_reset (param $mark i32)
    (global.set $paint_scratch_cursor (local.get $mark)))

  ;; FNV-1a hash over null-terminated string at WASM address
  (func $hash_api_name (param $ptr i32) (result i32)
    (local $h i32) (local $ch i32)
    (local.set $h (i32.const 0x811c9dc5))
    (block $done (loop $next
      (local.set $ch (i32.load8_u (local.get $ptr)))
      (br_if $done (i32.eqz (local.get $ch)))
      (local.set $h (i32.xor (local.get $h) (local.get $ch)))
      (local.set $h (i32.mul (local.get $h) (i32.const 0x01000193)))
      (local.set $ptr (i32.add (local.get $ptr) (i32.const 1)))
      (br $next)))
    (local.get $h))

  ;; Lookup API ID from static hash table. Returns 0xFFFF if not found.
  (func $lookup_api_id (param $name_ptr i32) (result i32)
    (local $h i32) (local $i i32) (local $entry_addr i32)
    (local.set $h (call $hash_api_name (local.get $name_ptr)))
    (local.set $i (i32.const 0))
    (block $notfound (loop $scan
      (br_if $notfound (i32.ge_u (local.get $i) (global.get $API_HASH_COUNT)))
      (local.set $entry_addr (i32.add (global.get $API_HASH_TABLE) (i32.mul (local.get $i) (i32.const 8))))
      (if (i32.eq (i32.load (local.get $entry_addr)) (local.get $h))
        (then (return (i32.load (i32.add (local.get $entry_addr) (i32.const 4))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (i32.const 0xFFFF))

  ;; For the host's LoadLibrary dependency check: is the NUL-terminated name
  ;; at guest $name_g an API the emulator answers for?
  (func (export "api_name_known") (param $name_g i32) (result i32)
    (i32.ne (call $lookup_api_id (call $g2w (local.get $name_g))) (i32.const 0xFFFF)))

  ;; GetLastError's value, for host-completed calls (a LoadLibrary that the
  ;; host refuses sets ERROR_MOD_NOT_FOUND).
  (func (export "set_last_error") (param $code i32)
    (global.set $last_error (local.get $code)))

  ;; These Glide 3 exports collide with Glide 2 names/ABIs. The DLL name,
  ;; not a previous query call, selects their thunk. Other names use the
  ;; ordinary API table. Keep static imports and GetProcAddress consistent.
  (func $glide3_named_api (param $name_wa i32) (result i32)
    (if (i32.or (call $str_eq (local.get $name_wa) "grGlideInit")
        (call $str_eq (local.get $name_wa) "_grGlideInit@0"))
      (then (return (call $lookup_api_id "glide3_grGlideInit"))))
    (if (i32.or (call $str_eq (local.get $name_wa) "grSstWinClose")
        (call $str_eq (local.get $name_wa) "_grSstWinClose@4"))
      (then (return (call $lookup_api_id "glide3_grSstWinClose"))))
    (if (i32.or (call $str_eq (local.get $name_wa) "grTexDownloadTable")
        (call $str_eq (local.get $name_wa) "_grTexDownloadTable@8"))
      (then (return (call $lookup_api_id "glide3_grTexDownloadTable"))))
    (if (i32.or (call $str_eq (local.get $name_wa) "grLfbWriteRegion")
        (call $str_eq (local.get $name_wa) "_grLfbWriteRegion@36"))
      (then (return (call $lookup_api_id "glide3_grLfbWriteRegion"))))
    (i32.const -1))

  ;; Some Win9x-era binaries carry stale import-name strings but correct
  ;; export hints. Funtris imports USER32 hint 446 (MessageBoxA) with the
  ;; name string "GetMessageA"; resolving only by name sends its startup
  ;; message box through the message pump.
  (func $import_hint_override_api_id (param $dll_name_ga i32) (param $hint_name_wa i32) (result i32)
    (local $name_wa i32) (local $glide_id i32)
    (local.set $name_wa (i32.add (local.get $hint_name_wa) (i32.const 2)))
    (if (call $dll_name_match (local.get $dll_name_ga) "glide3x.dll") (then
      (local.set $glide_id (call $glide3_named_api (local.get $name_wa)))
      (if (i32.ne (local.get $glide_id) (i32.const -1))
        (then (return (local.get $glide_id))))))
    (if (i32.and
          (i32.and
            (i32.eq (i32.load16_u (local.get $hint_name_wa)) (i32.const 446))
            (call $str_eq (local.get $name_wa) "GetMessageA"))
          (call $dll_name_match (local.get $dll_name_ga) "USER32.dll"))
      (then (return (call $lookup_api_id "MessageBoxA"))))
    (local.set $name_wa (call $shell_legacy_import_alias (local.get $dll_name_ga) (local.get $name_wa))) (local.get $name_wa))

  ;; Apply segment override to an address. FS=5 adds fs_base. GS=6 traps
  ;; (no Win32 use of GS in this emulator). Other segments treated flat.
  (func $seg_adj (param $addr i32) (param $seg i32) (result i32)
    (if (i32.eq (local.get $seg) (i32.const 6))
      (then
        (call $host_log_i32 (i32.const 0xCA5E9006))
        (unreachable)))
    (if (result i32) (i32.eq (local.get $seg) (i32.const 5))
      (then (i32.add (local.get $addr) (global.get $fs_base)))
      (else (local.get $addr))))

  (func $strlen (param $ptr i32) (result i32)
    (local $i i32)
    (block $d (loop $l
      (br_if $d (i32.eqz (i32.load8_u (i32.add (local.get $ptr) (local.get $i)))))
      (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $l)))
    (local.get $i))
  ;; strlen for WASM-addressed byte strings (alias for $strlen)
  (func $strlen_a (param $ptr i32) (result i32)
    (call $strlen (local.get $ptr)))
  ;; wcslen for WASM-addressed UTF-16 strings, returns char count
  (func $strlen_w (param $ptr i32) (result i32)
    (local $i i32)
    (block $d (loop $l
      (br_if $d (i32.eqz (i32.load16_u (i32.add (local.get $ptr) (i32.mul (local.get $i) (i32.const 2))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $l)))
    (local.get $i))
  (func $memcpy (param $dst i32) (param $src i32) (param $len i32)
    (if (local.get $len) (then (memory.copy (local.get $dst) (local.get $src) (local.get $len))
      (call $page_watch_write (local.get $dst) (local.get $len)))))
  (func $zero_memory (param $ptr i32) (param $len i32)
    (if (local.get $len) (then (memory.fill (local.get $ptr) (i32.const 0) (local.get $len))
      (call $page_watch_write (local.get $ptr) (local.get $len)))))

  ;; Page-aligned DIB allocation. The arena is intentionally separate from
  ;; HeapAlloc/VirtualAlloc so every guest store needs only one range check to
  ;; decide whether it can dirty a display bitmap.
  (func $dib_alloc (param $size i32) (result i32)
    (local $result i32)
    (call $lock_acquire (global.get $GDI_ALLOC_LOCK))
    (local.set $result (call $dib_reserve_locked (local.get $size)))
    (call $lock_release (global.get $GDI_ALLOC_LOCK))
    ;; Reserved pages are private now; clearing large images must not block
    ;; other threads from reserving their own objects or storage.
    (if (local.get $result) (then
      (call $zero_memory
        (i32.add (global.get $DIB_BACKING_BASE)
          (i32.sub (local.get $result) (global.get $DIB_GUEST_BASE)))
        (i32.and (i32.add (local.get $size) (i32.const 4095)) (i32.const -4096)))))
    (local.get $result))

  (func $dib_reserve_locked (param $size i32) (result i32)
    (local $pages i32) (local $page i32) (local $run i32) (local $start i32)
    (if (i32.eqz (local.get $size)) (then (return (i32.const 0))))
    (local.set $pages
      (i32.shr_u (i32.add (local.get $size) (i32.const 0xFFF)) (i32.const 12)))
    (if (i32.or
          (i32.eqz (local.get $pages))
          (i32.gt_u (local.get $pages) (global.get $DIB_PAGE_COUNT)))
      (then (return (i32.const 0))))
    (local.set $page (i32.const 0))
    (block $found (loop $scan
      (if (i32.ge_u (local.get $page) (global.get $DIB_PAGE_COUNT))
        (then (return (i32.const 0))))
      (if (i32.eqz (i32.load8_u
            (i32.add (global.get $DIB_PAGE_USED) (local.get $page))))
        (then
          (if (i32.eqz (local.get $run)) (then (local.set $start (local.get $page))))
          (local.set $run (i32.add (local.get $run) (i32.const 1)))
          (br_if $found (i32.eq (local.get $run) (local.get $pages))))
        (else (local.set $run (i32.const 0))))
      (local.set $page (i32.add (local.get $page) (i32.const 1)))
      (br $scan)))
    (i32.store16
      (i32.add (global.get $DIB_PAGE_RUNS) (i32.shl (local.get $start) (i32.const 1)))
      (local.get $pages))
    (memory.fill
      (i32.add (global.get $DIB_PAGE_USED) (local.get $start))
      (i32.const 1) (local.get $pages))
    (i32.add (global.get $DIB_GUEST_BASE) (i32.shl (local.get $start) (i32.const 12))))

  (func $dib_free_wasm (param $wa i32)
    (call $lock_acquire (global.get $GDI_ALLOC_LOCK))
    (call $dib_free_locked (local.get $wa))
    (call $lock_release (global.get $GDI_ALLOC_LOCK)))

  (func $dib_free_locked (param $wa i32)
    (local $page i32) (local $pages i32)
    (if (i32.ge_u
          (i32.sub (local.get $wa) (global.get $DIB_BACKING_BASE))
          (global.get $DIB_BACKING_BASE_SIZE))
      (then (return)))
    (local.set $page
      (i32.shr_u (i32.sub (local.get $wa) (global.get $DIB_BACKING_BASE)) (i32.const 12)))
    (local.set $pages
      (i32.load16_u
        (i32.add (global.get $DIB_PAGE_RUNS) (i32.shl (local.get $page) (i32.const 1)))))
    (if (i32.eqz (local.get $pages)) (then (return)))
    (call $page_watch_write (local.get $wa) (i32.shl (local.get $pages) (i32.const 12)))
    (i32.store16
      (i32.add (global.get $DIB_PAGE_RUNS) (i32.shl (local.get $page) (i32.const 1)))
      (i32.const 0))
    (memory.fill
      (i32.add (global.get $DIB_PAGE_USED) (local.get $page))
      (i32.const 0) (local.get $pages)))

  ;; Fast path for the MSVC CRT small-block heap descriptor scan:
  ;;
  ;;   mov eax,[scan]
  ;;   cmp eax,ebx
  ;;   jl  next
  ;;   cmp [scan+4],ebx
  ;;   jbe next
  ;;   ... allocate from page ...
  ;; next:
  ;;   add scan,8
  ;;   add page,0x1000
  ;;   cmp scan,ebp
  ;;   jb  loop
  ;;
  ;; Several statically linked MSVC apps use this loop in their CRT allocator.
  ;; Running it one x86 block per descriptor dominates large data-load phases.
  ;; This recognizes the exact byte pattern with either ESI or EDI as the scan
  ;; register, skips failing descriptors in WAT, and resumes at the normal x86
  ;; allocation path or loop exit.
  ;; Which variant of the loop begins at $wa: 0 = none, 1 = ESI scans / EDI
  ;; pages, 2 = the register-swapped twin.
  ;;
  ;; This used to run inline in the run loop, ahead of every single block
  ;; dispatch, for every app — 17 loads and 16 compares with no early-out, tens
  ;; of millions of times a second, to recognize one CRT loop that most
  ;; binaries do not even contain. The bytes are static code, so the question
  ;; only has to be asked when a block is decoded: $decode_block calls
  ;; $sbh_note_candidate below, and the run loop compares EIP against the one
  ;; or two addresses that answered yes.
  (func $sbh_match_mode (param $wa i32) (result i32)
    (local $match i32)
    ;; ESI scan / EDI page variant.
    (local.set $match (i32.const 1))
    (if (i32.ne (i32.load16_u (local.get $wa)) (i32.const 0x068B)) (then (local.set $match (i32.const 0))))
    (if (i32.ne (i32.load16_u offset=2 (local.get $wa)) (i32.const 0xC33B)) (then (local.set $match (i32.const 0))))
    (if (i32.ne (i32.load16_u offset=4 (local.get $wa)) (i32.const 0x1B7C)) (then (local.set $match (i32.const 0))))
    (if (i32.ne (i32.load16_u offset=6 (local.get $wa)) (i32.const 0x5E39)) (then (local.set $match (i32.const 0))))
    (if (i32.ne (i32.load8_u offset=8 (local.get $wa)) (i32.const 0x04)) (then (local.set $match (i32.const 0))))
    (if (i32.ne (i32.load16_u offset=9 (local.get $wa)) (i32.const 0x1676)) (then (local.set $match (i32.const 0))))
    (if (i32.ne (i32.load16_u offset=0x21 (local.get $wa)) (i32.const 0xC683)) (then (local.set $match (i32.const 0))))
    (if (i32.ne (i32.load16_u offset=0x2C (local.get $wa)) (i32.const 0xD272)) (then (local.set $match (i32.const 0))))
    (if (local.get $match) (then (return (i32.const 1))))

    ;; EDI scan / ESI page variant.
    (local.set $match (i32.const 1))
    (if (i32.ne (i32.load16_u (local.get $wa)) (i32.const 0x078B)) (then (local.set $match (i32.const 0))))
    (if (i32.ne (i32.load16_u offset=2 (local.get $wa)) (i32.const 0xC33B)) (then (local.set $match (i32.const 0))))
    (if (i32.ne (i32.load16_u offset=4 (local.get $wa)) (i32.const 0x1B7C)) (then (local.set $match (i32.const 0))))
    (if (i32.ne (i32.load16_u offset=6 (local.get $wa)) (i32.const 0x5F39)) (then (local.set $match (i32.const 0))))
    (if (i32.ne (i32.load8_u offset=8 (local.get $wa)) (i32.const 0x04)) (then (local.set $match (i32.const 0))))
    (if (i32.ne (i32.load16_u offset=9 (local.get $wa)) (i32.const 0x1676)) (then (local.set $match (i32.const 0))))
    (if (i32.ne (i32.load16_u offset=0x21 (local.get $wa)) (i32.const 0xC783)) (then (local.set $match (i32.const 0))))
    (if (i32.ne (i32.load16_u offset=0x2C (local.get $wa)) (i32.const 0xD272)) (then (local.set $match (i32.const 0))))
    (if (local.get $match) (then (return (i32.const 2))))
    (i32.const 0))

  ;; Called once per decoded block. Two slots is not a limit anyone will hit —
  ;; the pattern is one CRT allocator loop, and its two register variants
  ;; cannot both be the same address — but a third match is simply not
  ;; accelerated rather than mis-accelerated.
  (func $sbh_note_candidate (param $eip i32)
    (if (i32.or (i32.eq (global.get $sbh_eip_a) (local.get $eip))
                (i32.eq (global.get $sbh_eip_b) (local.get $eip)))
      (then (return)))
    (if (i32.eqz (call $sbh_match_mode (call $g2w (local.get $eip)))) (then (return)))
    ;; Block chaining resolves an SBH entry like any other target before this
    ;; address becomes one, and its fast path does not repeat $branch_end's two
    ;; $sbh_eip compares -- it relies on no live chain naming one. Bumping the
    ;; epoch here is what makes that true: every chain patched before the
    ;; pattern was recognised dies, and $branch_end's own early return keeps a
    ;; new one from ever being written. See docs/block-chaining-design.md.
    (if (i32.eqz (global.get $sbh_eip_a))
      (then (global.set $sbh_eip_a (local.get $eip)) (call $chain_bump) (return)))
    (if (i32.eqz (global.get $sbh_eip_b))
      (then (global.set $sbh_eip_b (local.get $eip)) (call $chain_bump))))

  ;; Does a statically linked MSVC _ftol start at this EIP? The 39 bytes are
  ;;   push ebp / mov ebp,esp / add esp,-0Ch / fnstcw [ebp-2] /
  ;;   mov ax,[ebp-2] / or ah,0Ch / mov [ebp-4],ax / fldcw [ebp-4] /
  ;;   fistp qword [ebp-0Ch] / fldcw [ebp-2] / mov eax,[ebp-0Ch] /
  ;;   mov edx,[ebp-8] / leave / ret
  ;; (with the two FWAITs). An imported _ftol already reaches the native
  ;; handler through $native_override_export_api_id; a copy linked into the
  ;; exe or a DLL never did, and ran as an interpreted block per conversion:
  ;; 14% of Croc 2's block entries, 182k entries of quake2's ref_soft in the
  ;; 2026-09 census (docs/hot-loop-vocabulary-2026-09.md). Asked once per block
  ;; decode. Only a body wholly inside one 4KB page is matched, so one
  ;; translation covers it and no byte the block would not decode is read.
  (func $ftol_body_at (param $eip i32) (result i32)
    (local $wa i32)
    (if (i32.gt_u (i32.and (local.get $eip) (i32.const 0xFFF)) (i32.const 0xFD9))
      (then (return (i32.const 0))))
    (local.set $wa (call $g2w (local.get $eip)))
    (if (i32.ne (i32.load (local.get $wa)) (i32.const 0x83ec8b55)) (then (return (i32.const 0))))
    (i32.and
      (i32.and
        (i32.and
          (i32.and (i32.eq (i32.load offset=4 (local.get $wa)) (i32.const 0xd99bf4c4))
                   (i32.eq (i32.load offset=8 (local.get $wa)) (i32.const 0x669bfe7d)))
          (i32.and (i32.eq (i32.load offset=12 (local.get $wa)) (i32.const 0x80fe458b))
                   (i32.eq (i32.load offset=16 (local.get $wa)) (i32.const 0x89660ccc))))
        (i32.and
          (i32.and (i32.eq (i32.load offset=20 (local.get $wa)) (i32.const 0x6dd9fc45))
                   (i32.eq (i32.load offset=24 (local.get $wa)) (i32.const 0xf47ddffc)))
          (i32.and (i32.eq (i32.load offset=28 (local.get $wa)) (i32.const 0x8bfe6dd9))
                   (i32.eq (i32.load offset=32 (local.get $wa)) (i32.const 0x558bf445)))))
      (i32.and (i32.eq (i32.load16_u offset=36 (local.get $wa)) (i32.const 0xc9f8))
               (i32.eq (i32.load8_u offset=38 (local.get $wa)) (i32.const 0xc3)))))

  ;; The scan is billed exactly as the unfolded loop is. Its three blocks are
  ;; A (the head: mov/cmp/jl), B (+0x06: cmp/jbe) and C (+0x21: add/add/
  ;; cmp/jb), and every block entry after the first costs one unit of
  ;; $block_budget, which is what the threaded terminator making that transfer
  ;; would have charged. $run has already billed A. A transfer the budget cannot
  ;; pay for stops the scan at that block's entry, in the state the threaded
  ;; code leaves there: EAX holds the last descriptor loaded and the lazy flags
  ;; are the last compare. So the next batch resumes at an ordinary block entry,
  ;; and --no-uop and the micro-op program stop at the same place for the same
  ;; budget. The two exits (allocate at +0x0B, loop done at +0x2E) leave the
  ;; same way, and $run bills the entry there.
  ;;
  ;; Before 2026-12-01 the scan billed nothing. Under --branch-clock, a batch
  ;; that reached it walked however many descriptors the heap held for free and
  ;; stopped somewhere other than where the micro-op program stopped at the same
  ;; budget (AoE, batch 820 of the exactness route;
  ;; test/test-sbh-scan-branch-clock.js). The loop-done exit also left EAX
  ;; stale, where x86 leaves the last descriptor in it.
  (func $fast_msvc_sbh_scan (result i32)
    (local $head i32) (local $mode i32) (local $scan i32) (local $page i32)
    (local $scan_wa i32) (local $first i32) (local $ebx i32) (local $ebp i32)
    (local $ca i32) (local $cb i32) (local $at i32)
    (local.set $head (global.get $eip))
    (local.set $mode (call $sbh_match_mode (call $g2w (local.get $head))))
    (if (i32.eqz (local.get $mode)) (then (return (i32.const 0))))
    (if (i32.eq (local.get $mode) (i32.const 1))
      (then
        (local.set $scan (i32.load offset=24 (global.get $reg_base)))
        (local.set $page (i32.load offset=28 (global.get $reg_base))))
      (else
        (local.set $scan (i32.load offset=28 (global.get $reg_base)))
        (local.set $page (i32.load offset=24 (global.get $reg_base)))))
    (local.set $ebx (i32.load offset=12 (global.get $reg_base)))
    (local.set $ebp (i32.load offset=20 (global.get $reg_base)))
    (block $out (loop $a
      ;; A: mov eax,[scan] / cmp eax,ebx / jl C
      (local.set $scan_wa (call $g2w (local.get $scan)))
      (local.set $first (i32.load (local.get $scan_wa)))
      (local.set $ca (local.get $first))
      (local.set $cb (local.get $ebx))
      (if (i32.ge_s (local.get $first) (local.get $ebx))
        (then
          ;; jl not taken: enter B
          (if (i32.le_s (global.get $block_budget) (i32.const 0))
            (then (local.set $at (i32.const 0x06)) (br $out)))
          (global.set $block_budget (i32.sub (global.get $block_budget) (i32.const 1)))
          ;; B: cmp [scan+4],ebx / jbe C; falling through allocates
          (local.set $ca (i32.load offset=4 (local.get $scan_wa)))
          (if (i32.gt_u (local.get $ca) (local.get $ebx))
            (then (local.set $at (i32.const 0x0B)) (br $out)))))
      ;; jl or jbe taken: enter C
      (if (i32.le_s (global.get $block_budget) (i32.const 0))
        (then (local.set $at (i32.const 0x21)) (br $out)))
      (global.set $block_budget (i32.sub (global.get $block_budget) (i32.const 1)))
      ;; C: add scan,8 / add page,0x1000 / cmp scan,ebp / jb A
      (local.set $scan (i32.add (local.get $scan) (i32.const 8)))
      (local.set $page (i32.add (local.get $page) (i32.const 0x1000)))
      (local.set $ca (local.get $scan))
      (local.set $cb (local.get $ebp))
      (if (i32.ge_u (local.get $scan) (local.get $ebp))
        (then (local.set $at (i32.const 0x2E)) (br $out)))
      ;; jb taken: enter A
      (if (i32.le_s (global.get $block_budget) (i32.const 0))
        (then (local.set $at (i32.const 0)) (br $out)))
      (global.set $block_budget (i32.sub (global.get $block_budget) (i32.const 1)))
      (br $a)))
    (i32.store offset=0 (global.get $reg_base) (local.get $first))
    (if (i32.eq (local.get $mode) (i32.const 1))
      (then
        (i32.store offset=24 (global.get $reg_base) (local.get $scan))
        (i32.store offset=28 (global.get $reg_base) (local.get $page)))
      (else
        (i32.store offset=28 (global.get $reg_base) (local.get $scan))
        (i32.store offset=24 (global.get $reg_base) (local.get $page))))
    (drop (call $do_alu32 (i32.const 7) (local.get $ca) (local.get $cb)))
    (global.set $eip (i32.add (local.get $head) (local.get $at)))
    (i32.const 1))

  ;; ---- Cross-instance mutex -------------------------------------------------
  ;; Spin, never park. `memory.atomic.wait32` is illegal on a browser main
  ;; thread, and the main thread does take these — so a lock that parks would
  ;; either trap there or need two implementations. Spinning is affordable only
  ;; because every critical section here is pure table arithmetic a few hundred
  ;; instructions long, and it is the reason for rule 1 in the header comment:
  ;; a section that called a host import could be parked in Atomics.wait waiting
  ;; for the very thread that is spinning for its lock.
  ;;
  ;; Recursive by owner id, so a critical section that reaches another function
  ;; taking the same lock deadlocks nothing. That is defence rather than a
  ;; feature: nothing here nests deliberately.
  ;; Extra identity bits for an instance that is not a guest thread at all.
  ;; The render worker (d3dim_worker_init) never runs init_thread, so its
  ;; $current_thread_id keeps the default 1 -- which is also the main guest
  ;; thread's id (tid 0 + 1). With equal owner ids every lock "recursed" across
  ;; the two: the worker entered LOCK_VIRTUAL_MAP while the guest held it, the
  ;; two edited the map table at once, and a live heap arena's record vanished
  ;; under the worker's draw context (Black & White 2's software D3D9 queue
  ;; then latched "native raster execution failed (-1)" when $w2g of that
  ;; context returned 0 and its compaction was refused).
  (global $lock_identity (mut i32) (i32.const 0))
  (func $lock_owner_id (result i32)
    ;; A shadow bridge can run concurrently with the guest using its metadata
    ;; slot. Distinguish their lock identities so they cannot falsely recurse.
    (i32.or (i32.or (global.get $current_thread_id) (global.get $lock_identity))
      (select (i32.const 0x80000000) (i32.const 0) (global.get $host_shadow))))
  (func $lock_acquire (param $lock i32)
    (local $me i32) (local $spins i32)
    (local.set $me (call $lock_owner_id))
    (if (i32.eq (i32.atomic.load (local.get $lock)) (local.get $me))
      (then
        (i32.store (i32.add (local.get $lock) (i32.const 4))
          (i32.add (i32.load (i32.add (local.get $lock) (i32.const 4))) (i32.const 1)))
        (return)))
    (block $held (loop $spin
      (br_if $held
        (i32.eqz
          (i32.atomic.rmw.cmpxchg (local.get $lock) (i32.const 0) (local.get $me))))
      (local.set $spins (i32.add (local.get $spins) (i32.const 1)))
      ;; A holder that never releases is a bug we would otherwise experience as
      ;; a silent hang with no stack. Name it once, then keep spinning: the
      ;; alternative — breaking the lock — corrupts the table it protects.
      (if (i32.eq (local.get $spins) (i32.const 10000000))
        (then
          (call $host_log_i32 (i32.const 0xDEAD10CC))
          (call $host_log_i32 (local.get $lock))
          (call $host_log_i32 (i32.atomic.load (local.get $lock)))))
      (br $spin)))
    (i32.store (i32.add (local.get $lock) (i32.const 4)) (i32.const 1)))

  ;; The window/class/timer tables all take one lock, through this pair rather
  ;; than at each site: they are claimed from three files, and a lock whose
  ;; every use is spelled out by hand is a lock somebody eventually forgets to
  ;; release. It also makes the negative control one edit — turn these into
  ;; no-ops and test/test-wat-window-tables.js reports lost windows again.
  (func $lock_wnd_acquire (call $lock_acquire (global.get $LOCK_WND)))
  (func $lock_wnd_release (call $lock_release (global.get $LOCK_WND)))

  (func $lock_release (param $lock i32)
    (local $depth i32)
    (local.set $depth
      (i32.sub (i32.load (i32.add (local.get $lock) (i32.const 4))) (i32.const 1)))
    (i32.store (i32.add (local.get $lock) (i32.const 4)) (local.get $depth))
    (if (i32.le_s (local.get $depth) (i32.const 0))
      (then
        (i32.store (i32.add (local.get $lock) (i32.const 4)) (i32.const 0))
        ;; The atomic store is the release: every plain write in the critical
        ;; section is ordered before it, so the next holder sees a whole table.
        (i32.atomic.store (local.get $lock) (i32.const 0)))))

  ;; The high guest-address allocator is process-wide. Mutable WAT globals are
  ;; per instance, so a worker can otherwise reserve from a stale top and
  ;; overlap a range already owned by the main instance. Keep the authoritative
  ;; downward cursor in shared memory at VIRTUAL_MAP_STATE+8.
  ;; Lower the shared top to $guest if it is below it. A compare-and-swap loop
  ;; rather than a lock: the whole operation is one word, so there is nothing for
  ;; a lock to protect that the CAS does not, and no way to forget to release it.
  (func $virtual_shared_top_observe (param $guest i32)
    (local $cell i32) (local $top i32)
    (local.set $cell (i32.add (global.get $VIRTUAL_MAP_STATE) (i32.const 8)))
    (block $done (loop $retry
      (local.set $top (i32.atomic.load (local.get $cell)))
      (br_if $done
        (i32.and (i32.ne (local.get $top) (i32.const 0))
                 (i32.le_u (local.get $top) (local.get $guest))))
      (br_if $done
        (i32.eq (local.get $top)
          (i32.atomic.rmw.cmpxchg (local.get $cell) (local.get $top) (local.get $guest))))
      (br $retry))))

  ;; Raise the shared downward cursor back to the lowest guest address still
  ;; mapped, so a released reservation's ADDRESS SPACE is reusable and not only
  ;; its backing.
  ;;
  ;; Without this the cursor is a one-way bump: Warcraft III's campaign load
  ;; churns reserve/release at ~5MB of address space per second and walks the
  ;; cursor from VIRTUAL_ALLOC_TOP_INIT down through 862MB in six minutes, so it
  ;; hits VIRTUAL_ALLOC_MIN and starts failing allocations while only 68MB of
  ;; the 316MB backing pool is in use. Backing exhaustion and address-space
  ;; exhaustion look identical to the guest — both are a NULL VirtualAlloc.
  ;;
  ;; A MEM_RESERVE that was never committed has no map record, so it is
  ;; invisible to the minimum $virtual_reserve_reclaim_locked takes and raising
  ;; the cursor past it would hand its range out twice. They live in their own
  ;; table rather than in VIRTUAL_MAP_TABLE, because a record there means
  ;; "committed, backed and published" to five other scans.
  ;;
  ;; Warcraft III is why this is a table and not a single remembered floor: it
  ;; reserves a range, commits PARTS of it, and holds hundreds of such
  ;; reservations at once, so a scheme that waits for one commit to cover one
  ;; reservation clears nothing and the cursor still walks to the floor.
  ;;
  ;; VIRTUAL_MAP_STATE+16 is the live entry count. +20 is the sticky floor for
  ;; reservations this table had no room for: past that point the reclaim stops
  ;; there forever, which costs address space rather than correctness.
  ;; ---- Released-extent free list -------------------------------------------
  ;; The backing pool is a bump allocator plus the extents releases leave
  ;; behind. Those extents used to be re-derived from VIRTUAL_MAP_TABLE on every
  ;; commit — candidate boundaries crossed with every record, O(records^2) — and
  ;; that is affordable at a few hundred records and ruinous at several
  ;; thousand. They are tracked directly instead: one entry per free extent,
  ;; coalesced on insert, best-fit on take. The policy is unchanged (smallest
  ;; fitting extent first, wilderness kept contiguous); only the cost is.
  ;;
  ;; An extent that will not fit in the table is dropped rather than recorded
  ;; wrong: that loses the reuse of those bytes until the high-water mark
  ;; rewinds past them, and never hands live backing out twice.
  (func $virtual_hole_count (result i32)
    (i32.load offset=12 (global.get $VIRTUAL_MAP_STATE)))

  (func $virtual_hole_set_count (param $n i32)
    (i32.store offset=12 (global.get $VIRTUAL_MAP_STATE) (local.get $n)))

  (func $virtual_hole_drop (param $i i32)
    (local $count i32) (local $ent i32) (local $last i32)
    (local.set $count (call $virtual_hole_count))
    (local.set $ent (i32.add (global.get $VIRTUAL_HOLE_TABLE)
      (i32.shl (local.get $i) (i32.const 3))))
    (local.set $last (i32.add (global.get $VIRTUAL_HOLE_TABLE)
      (i32.shl (i32.sub (local.get $count) (i32.const 1)) (i32.const 3))))
    (i32.store (local.get $ent) (i32.load (local.get $last)))
    (i32.store offset=4 (local.get $ent) (i32.load offset=4 (local.get $last)))
    (i32.store (local.get $last) (i32.const 0))
    (i32.store offset=4 (local.get $last) (i32.const 0))
    (call $virtual_hole_set_count (i32.sub (local.get $count) (i32.const 1))))

  ;; Insert a free extent, absorbing any entry that touches it. Absorbing
  ;; restarts the scan: merging two neighbours can make the merged extent touch
  ;; a third, and leaving that unmerged is how a pool fragments into extents
  ;; that are individually too small for a request the free space could serve.
  (func $virtual_hole_add (param $base i32) (param $size i32)
    (local $count i32) (local $i i32) (local $ent i32)
    (local $hbase i32) (local $hsize i32) (local $end i32)
    (if (i32.eqz (local.get $size)) (then (return)))
    (block $merged (loop $again
      (local.set $count (call $virtual_hole_count))
      (local.set $end (i32.add (local.get $base) (local.get $size)))
      (local.set $i (i32.const 0))
      (block $scanned (loop $scan
        (br_if $scanned (i32.ge_u (local.get $i) (local.get $count)))
        (local.set $ent (i32.add (global.get $VIRTUAL_HOLE_TABLE)
          (i32.shl (local.get $i) (i32.const 3))))
        (local.set $hbase (i32.load (local.get $ent)))
        (local.set $hsize (i32.load offset=4 (local.get $ent)))
        (if (i32.and
              (i32.le_u (local.get $hbase) (local.get $end))
              (i32.le_u (local.get $base)
                (i32.add (local.get $hbase) (local.get $hsize))))
          (then
            (if (i32.lt_u (local.get $hbase) (local.get $base))
              (then
                (local.set $size (i32.add (local.get $size)
                  (i32.sub (local.get $base) (local.get $hbase))))
                (local.set $base (local.get $hbase))))
            (if (i32.gt_u (i32.add (local.get $hbase) (local.get $hsize))
                  (i32.add (local.get $base) (local.get $size)))
              (then (local.set $size (i32.sub
                (i32.add (local.get $hbase) (local.get $hsize))
                (local.get $base)))))
            (call $virtual_hole_drop (local.get $i))
            (br $again)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $scan)))
      (br $merged)))
    (local.set $count (call $virtual_hole_count))
    (if (i32.ge_u (local.get $count) (global.get $MAX_VIRTUAL_HOLES)) (then (return)))
    (local.set $ent (i32.add (global.get $VIRTUAL_HOLE_TABLE)
      (i32.shl (local.get $count) (i32.const 3))))
    (i32.store (local.get $ent) (local.get $base))
    (i32.store offset=4 (local.get $ent) (local.get $size))
    (call $virtual_hole_set_count (i32.add (local.get $count) (i32.const 1))))

  ;; Smallest extent that fits, or 0. The remainder goes back on the list.
  (func $virtual_hole_take (param $size i32) (result i32)
    (local $count i32) (local $i i32) (local $ent i32) (local $hsize i32)
    (local $best i32) (local $best_size i32) (local $base i32)
    (local.set $count (call $virtual_hole_count))
    (local.set $best (i32.const -1))
    (local.set $best_size (i32.const -1))
    (local.set $i (i32.const 0))
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (local.get $count)))
      (local.set $hsize (i32.load offset=4
        (i32.add (global.get $VIRTUAL_HOLE_TABLE)
          (i32.shl (local.get $i) (i32.const 3)))))
      (if (i32.and (i32.ge_u (local.get $hsize) (local.get $size))
            (i32.lt_u (local.get $hsize) (local.get $best_size)))
        (then
          (local.set $best (local.get $i))
          (local.set $best_size (local.get $hsize))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (if (i32.eq (local.get $best) (i32.const -1)) (then (return (i32.const 0))))
    (local.set $ent (i32.add (global.get $VIRTUAL_HOLE_TABLE)
      (i32.shl (local.get $best) (i32.const 3))))
    (local.set $base (i32.load (local.get $ent)))
    (call $virtual_hole_drop (local.get $best))
    (if (i32.gt_u (local.get $best_size) (local.get $size))
      (then (call $virtual_hole_add (i32.add (local.get $base) (local.get $size))
        (i32.sub (local.get $best_size) (local.get $size)))))
    (local.get $base))

  ;; Everything at or above a rewound high-water mark is wilderness again, so
  ;; drop it from the list rather than keep an extent nobody may hand out twice.
  (func $virtual_hole_trim (param $high_water i32)
    (local $i i32) (local $ent i32) (local $hbase i32) (local $hsize i32)
    (block $done (loop $again
      (local.set $i (i32.const 0))
      (block $scanned (loop $scan
        (br_if $scanned (i32.ge_u (local.get $i) (call $virtual_hole_count)))
        (local.set $ent (i32.add (global.get $VIRTUAL_HOLE_TABLE)
          (i32.shl (local.get $i) (i32.const 3))))
        (local.set $hbase (i32.load (local.get $ent)))
        (local.set $hsize (i32.load offset=4 (local.get $ent)))
        ;; Strictly above: an extent ending exactly at the mark is still a
        ;; listed hole. Re-adding a truncated copy of one that merely straddles
        ;; the mark leaves it ending exactly there, which is what stops this
        ;; restart loop from finding the same entry again forever.
        (if (i32.gt_u (i32.add (local.get $hbase) (local.get $hsize))
              (local.get $high_water))
          (then
            (call $virtual_hole_drop (local.get $i))
            (if (i32.lt_u (local.get $hbase) (local.get $high_water))
              (then (call $virtual_hole_add (local.get $hbase)
                (i32.sub (local.get $high_water) (local.get $hbase)))))
            (br $again)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $scan)))
      (br $done))))

  ;; Does a live MEM_RESERVE own $ga? A miss inside one is a reserved page
  ;; that is not committed (committed pages translate), which Windows faults.
  (func $virtual_reserved_contains (param $ga i32) (result i32)
    (local $count i32) (local $i i32) (local $ent i32) (local $base i32) (local $hit i32)
    (call $lock_acquire (global.get $LOCK_VIRTUAL_MAP))
    (local.set $count (i32.load offset=16 (global.get $VIRTUAL_MAP_STATE)))
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (local.get $count)))
      (local.set $ent (i32.add (global.get $VIRTUAL_RESERVE_TABLE)
        (i32.shl (local.get $i) (i32.const 3))))
      (local.set $base (i32.and (i32.load (local.get $ent)) (i32.const 0xFFFFF000)))
      (if (i32.and (i32.ge_u (local.get $ga) (local.get $base))
            (i32.lt_u (i32.sub (local.get $ga) (local.get $base))
              (i32.load offset=4 (local.get $ent))))
        (then (local.set $hit (i32.const 1)) (br $done)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (call $lock_release (global.get $LOCK_VIRTUAL_MAP))
    (local.get $hit))

  ;; The base is 64KB-aligned, leaving its low protection bits free. Preserve
  ;; the initial VirtualAlloc flProtect there so VirtualQuery can report the
  ;; allocation contract even before any page in the reservation is committed.
  (func $virtual_reserve_record
      (param $guest i32) (param $size i32) (param $protect i32)
    (call $lock_acquire (global.get $LOCK_VIRTUAL_MAP))
    (call $virtual_reserve_record_locked
      (local.get $guest) (local.get $size) (local.get $protect))
    (call $lock_release (global.get $LOCK_VIRTUAL_MAP)))

  ;; VirtualAlloc(lpAddress != NULL, MEM_RESERVE): Windows reserves exactly
  ;; there or fails with ERROR_INVALID_ADDRESS when any page of the range
  ;; already belongs to another allocation. Check and publish under one lock.
  ;; Windows also rounds the base down to the 64KB granule and refuses a
  ;; granule another allocation started in; that half is not enforced here,
  ;; because fixed page-adjacent sparse reservations are how the fault and
  ;; MMX fixtures (test-fault-null-raise, test-mmx-pinsrw) lay out backing. Returns 1 when the
  ;; range is now this caller's reservation, 0 when something owns part of it.
  ;; Delphi's memory manager grows a full 1MB region by reserving the address
  ;; right after it and merging on success; that address can hold the 4KB
  ;; MakeObjectInstance block (window-procedure thunks). Accepting the reserve
  ;; handed the thunk page to the allocator, sprite data was copied over it,
  ;; and the next message to a form jumped into pixels (Game Maker 7 runners).
  (func $virtual_reserve_at
      (param $guest i32) (param $size i32) (param $protect i32) (result i32)
    (local $lo i32)
    (if (i32.or (i32.or (global.get $hx_control) (global.get $hx_retired)) (i64.ne (global.get $hx_ticket) (i64.const 0)))
      (then (return (call $virtual_reserve_at_participating (local.get $guest) (local.get $size) (local.get $protect)))))
    (local.set $lo (i32.and (local.get $guest) (i32.const 0xFFFFF000)))
    (call $lock_acquire (global.get $LOCK_VIRTUAL_MAP))
    (if (call $virtual_range_blocker_locked (local.get $lo)
          (i32.sub (i32.add (local.get $guest) (local.get $size)) (local.get $lo)))
      (then
        (call $lock_release (global.get $LOCK_VIRTUAL_MAP))
        (return (i32.const 0))))
    (call $virtual_reserve_record_locked
      (local.get $guest) (local.get $size) (local.get $protect))
    (call $lock_release (global.get $LOCK_VIRTUAL_MAP))
    (i32.const 1))

  (func $virtual_reserve_record_locked
      (param $guest i32) (param $size i32) (param $protect i32)
    (local $count i32) (local $floor i32) (local $i i32) (local $ent i32)
    (local.set $count (i32.load offset=16 (global.get $VIRTUAL_MAP_STATE)))
    ;; Placement publishes ownership before unlocking. Older callers still
    ;; supply the final protection afterward; update that entry, never append
    ;; a second owner for the same reservation.
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (local.get $count)))
      (local.set $ent (i32.add (global.get $VIRTUAL_RESERVE_TABLE)
        (i32.shl (local.get $i) (i32.const 3))))
      (if (i32.eq (i32.and (i32.load (local.get $ent)) (i32.const -4096))
            (local.get $guest))
        (then
          (i32.store (local.get $ent) (i32.or (local.get $guest)
            (i32.and (local.get $protect) (global.get $GUEST_PTE_PROTECT_MASK))))
          (return)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (if (i32.ge_u (local.get $count) (global.get $MAX_VIRTUAL_RESERVES))
      (then
        (local.set $floor (i32.load offset=20 (global.get $VIRTUAL_MAP_STATE)))
        (if (i32.or (i32.eqz (local.get $floor))
              (i32.lt_u (local.get $guest) (local.get $floor)))
          (then (i32.store offset=20 (global.get $VIRTUAL_MAP_STATE) (local.get $guest)))))
      (else
        (i32.store
          (i32.add (global.get $VIRTUAL_RESERVE_TABLE)
            (i32.shl (local.get $count) (i32.const 3)))
          (i32.or (local.get $guest)
            (i32.and (local.get $protect) (global.get $GUEST_PTE_PROTECT_MASK))))
        (i32.store offset=4
          (i32.add (global.get $VIRTUAL_RESERVE_TABLE)
            (i32.shl (local.get $count) (i32.const 3)))
          (local.get $size))
        (i32.store offset=16 (global.get $VIRTUAL_MAP_STATE)
          (i32.add (local.get $count) (i32.const 1))))))

  ;; MEM_RELEASE names the reservation base. Drop the entry by swapping the last
  ;; one down, the same compaction the map table uses.
  (func $virtual_reserve_forget_locked (param $guest i32)
    (local $count i32) (local $i i32) (local $ent i32) (local $last i32)
    (local.set $count (i32.load offset=16 (global.get $VIRTUAL_MAP_STATE)))
    (local.set $i (i32.const 0))
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (local.get $count)))
      (local.set $ent (i32.add (global.get $VIRTUAL_RESERVE_TABLE)
        (i32.shl (local.get $i) (i32.const 3))))
      (if (i32.eq
            (i32.and (i32.load (local.get $ent)) (i32.const 0xFFFFF000))
            (local.get $guest))
        (then
          (local.set $last (i32.add (global.get $VIRTUAL_RESERVE_TABLE)
            (i32.shl (i32.sub (local.get $count) (i32.const 1)) (i32.const 3))))
          (i32.store (local.get $ent) (i32.load (local.get $last)))
          (i32.store offset=4 (local.get $ent) (i32.load offset=4 (local.get $last)))
          (i32.store (local.get $last) (i32.const 0))
          (i32.store offset=4 (local.get $last) (i32.const 0))
          (i32.store offset=16 (global.get $VIRTUAL_MAP_STATE)
            (i32.sub (local.get $count) (i32.const 1)))
          (br $done)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan))))

  ;; Reservation identity also bounds coalescing: adjoining independent
  ;; allocations must remain independently releasable.
  (func $virtual_reservation_base_locked (param $guest i32) (result i32)
    (local $i i32) (local $ent i32) (local $base i32)
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i)
        (i32.load offset=16 (global.get $VIRTUAL_MAP_STATE))))
      (local.set $ent (i32.add (global.get $VIRTUAL_RESERVE_TABLE)
        (i32.shl (local.get $i) (i32.const 3))))
      (local.set $base (i32.and (i32.load (local.get $ent)) (i32.const -4096)))
      (if (i32.and (i32.ge_u (local.get $guest) (local.get $base))
            (i32.lt_u (local.get $guest)
              (i32.add (local.get $base) (i32.load offset=4 (local.get $ent)))))
        (then (return (local.get $base))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (i32.const 0))

  (func $virtual_reserve_reclaim_locked
    (local $count i32) (local $i i32) (local $rec i32) (local $base i32)
    (local $min i32) (local $cell i32) (local $top i32)
    (local.set $min (i32.load offset=20 (global.get $VIRTUAL_MAP_STATE)))
    (if (i32.eqz (local.get $min))
      (then (local.set $min (global.get $VIRTUAL_ALLOC_TOP_INIT))))
    ;; Uncommitted reservations first: they are the ranges the map table cannot
    ;; see, and the whole reason this cannot simply be min(record base).
    (local.set $count (i32.load offset=16 (global.get $VIRTUAL_MAP_STATE)))
    (local.set $i (i32.const 0))
    (block $res_done (loop $res
      (br_if $res_done (i32.ge_u (local.get $i) (local.get $count)))
      (local.set $base (i32.and (i32.load
        (i32.add (global.get $VIRTUAL_RESERVE_TABLE)
          (i32.shl (local.get $i) (i32.const 3)))) (i32.const 0xFFFFF000)))
      (if (i32.and (i32.ge_u (local.get $base) (call $virtual_alloc_min))
            (i32.lt_u (local.get $base) (local.get $min)))
        (then (local.set $min (local.get $base))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $res)))
    (local.set $count (i32.load (global.get $VIRTUAL_MAP_STATE)))
    (local.set $i (i32.const 0))
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (local.get $count)))
      (local.set $rec (i32.add (global.get $VIRTUAL_MAP_TABLE)
        (i32.shl (local.get $i) (i32.const 4))))
      (local.set $base (i32.load (local.get $rec)))
      (if (i32.and (i32.ge_u (local.get $base) (call $virtual_alloc_min))
            (i32.lt_u (local.get $base) (local.get $min)))
        (then (local.set $min (local.get $base))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (local.set $cell (region.addr $VIRTUAL_MAP_STATE 8))
    (block $settled (loop $retry
      (local.set $top (i32.atomic.load (local.get $cell)))
      ;; Only ever raise, and only to a boundary no live map sits below.
      (br_if $settled (i32.ge_u (local.get $top) (local.get $min)))
      (br_if $settled
        (i32.eq (local.get $top)
          (i32.atomic.rmw.cmpxchg (local.get $cell) (local.get $top) (local.get $min))))
      (br $retry)))
    (global.set $virtual_alloc_top (local.get $min)))

  ;; The base of a live range overlapping [cand, cand+size), or 0 when nothing
  ;; owns any of it. Both tables have a say: a committed map record, and an
  ;; uncommitted MEM_RESERVE that no record describes. Caller holds the lock.
  (func $virtual_range_edge_locked
      (param $cand i32) (param $size i32) (param $up i32) (result i32)
    (local $end i32) (local $count i32) (local $i i32) (local $rec i32)
    (local $base i32) (local $wlo i32) (local $whi i32)
    (local.set $end (i32.add (local.get $cand) (local.get $size)))
    ;; The excluded band is an owner like any other, and it is checked first
    ;; because it is the only one that is never in a table: the DIB guest arena
    ;; translates through its own affine range in $g2w and the static
    ;; system-DLL handles are not memory at all. Reported as a blocker, the
    ;; slide below steps over it exactly the way it steps over a live record.
    (if (i32.and
          (i32.lt_u (global.get $VIRTUAL_ALLOC_BAND_BASE) (local.get $end))
          (i32.gt_u (global.get $VIRTUAL_ALLOC_BAND_END) (local.get $cand)))
      (then (return (select (global.get $VIRTUAL_ALLOC_BAND_END)
        (global.get $VIRTUAL_ALLOC_BAND_BASE) (local.get $up)))))
    ;; So is the direct window: $g2w answers any guest address in it from the
    ;; image's affine delta and never reads a sparse record, so a reservation
    ;; placed there aliases the image itself. The floor ($virtual_alloc_min)
    ;; is capped at 0x10000000, which for an image based that high (Jardinains,
    ;; 0x10000000) is the image's own base: the upward default search returned
    ;; it, the CRT heap was laid over .text, and the game called through NULL
    ;; at batch 0. For the usual 0x400000 image the window ends below the
    ;; floor and this never fires.
    (local.set $wlo (select
      (i32.sub (global.get $image_base) (global.get $GUEST_BASE)) (i32.const 0)
      (i32.ge_u (global.get $image_base) (global.get $GUEST_BASE))))
    (local.set $whi (i32.add (local.get $wlo) (region.end $DIRECT_WINDOW)))
    (if (i32.and
          (i32.lt_u (local.get $wlo) (local.get $end))
          (i32.gt_u (local.get $whi) (local.get $cand)))
      (then (return (select (local.get $whi) (local.get $wlo) (local.get $up)))))
    (local.set $count (i32.load (global.get $VIRTUAL_MAP_STATE)))
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (local.get $count)))
      (local.set $rec (i32.add (global.get $VIRTUAL_MAP_TABLE)
        (i32.shl (local.get $i) (i32.const 4))))
      (local.set $base (i32.load (local.get $rec)))
      (if (i32.and
            (i32.lt_u (local.get $base) (local.get $end))
            (i32.gt_u (i32.add (local.get $base) (i32.load offset=4 (local.get $rec)))
              (local.get $cand)))
        (then (return (select
          (i32.add (local.get $base) (i32.load offset=4 (local.get $rec)))
          (local.get $base) (local.get $up)))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (local.set $count (i32.load offset=16 (global.get $VIRTUAL_MAP_STATE)))
    (local.set $i (i32.const 0))
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (local.get $count)))
      (local.set $rec (i32.add (global.get $VIRTUAL_RESERVE_TABLE)
        (i32.shl (local.get $i) (i32.const 3))))
      (local.set $base
        (i32.and (i32.load (local.get $rec)) (i32.const 0xFFFFF000)))
      (if (i32.and
            (i32.lt_u (local.get $base) (local.get $end))
            (i32.gt_u (i32.add (local.get $base) (i32.load offset=4 (local.get $rec)))
              (local.get $cand)))
        (then (return (select
          (i32.add (local.get $base) (i32.load offset=4 (local.get $rec)))
          (local.get $base) (local.get $up)))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (i32.const 0))

  (func $virtual_range_blocker_locked (param $cand i32) (param $size i32) (result i32)
    (call $virtual_range_edge_locked (local.get $cand) (local.get $size) (i32.const 0)))

  ;; Place AND publish a reservation under one process-wide lock. The reserve
  ;; table covers pending commits, CRT reserves, mapped views and heap arenas;
  ;; checking only committed maps leaves a race between placement and commit.
  ;; Default VirtualAlloc searches upward; MEM_TOP_DOWN searches downward.
  ;; Both searches retain the entire arena and step across the excluded band.
  ;; down=1 keeps the internal cursor policy; down=2 starts at the ceiling on
  ;; every call, as guest MEM_TOP_DOWN requires when a higher gap was released.
  (func $virtual_reserve_place (param $size i32) (param $down i32) (param $protect i32) (result i32)
    (local $answer i32) (local $participation i32)
    (if (i32.eqz (call $publication_map_lock_acquire)) (then (return (i32.const 0))))
    (local.set $participation (call $hx_publication_enter))
    (if (local.get $participation) (then
      (if (call $virtual_map_publication_valid) (then
        (local.set $answer (call $virtual_reserve_place_admitted (local.get $size) (local.get $down) (local.get $protect)))))
      (call $hx_publication_leave (local.get $participation))))
    (call $lock_release (global.get $LOCK_VIRTUAL_MAP))
    (local.get $answer))
  (func $virtual_reserve_place_admitted
      (param $size i32) (param $down i32) (param $protect i32) (result i32)
    (local $cand i32) (local $edge i32) (local $top i32) (local $min i32)
    (local $retry i32)
    (local.set $min (call $virtual_alloc_min))
    (if (i32.or (i32.eqz (local.get $size))
          (i32.gt_u (local.get $size)
            (i32.sub (global.get $VIRTUAL_ALLOC_TOP_INIT) (local.get $min))))
      (then (return (i32.const 0))))

    ;; Never return an address whose pending ownership cannot be recorded.
    (if (i32.or (i32.load offset=20 (global.get $VIRTUAL_MAP_STATE))
          (i32.ge_u (i32.load offset=16 (global.get $VIRTUAL_MAP_STATE))
            (global.get $MAX_VIRTUAL_RESERVES)))
      (then

        (return (i32.const 0))))
    (local.set $cand (local.get $min))
    (if (local.get $down)
      (then
        (local.set $top (i32.atomic.load offset=8 (global.get $VIRTUAL_MAP_STATE)))
        (if (i32.eqz (local.get $top))
          (then (local.set $top (global.get $virtual_alloc_top))))
        (if (i32.eqz (local.get $top))
          (then (local.set $top (global.get $VIRTUAL_ALLOC_TOP_INIT))))
        (if (i32.eq (local.get $down) (i32.const 2))
          (then (local.set $top (global.get $VIRTUAL_ALLOC_TOP_INIT))))
        (if (i32.gt_u (local.get $top) (global.get $VIRTUAL_ALLOC_TOP_INIT))
          (then (local.set $top (global.get $VIRTUAL_ALLOC_TOP_INIT))))
        (local.set $cand (i32.const 0))
        (if (i32.ge_u (local.get $top) (local.get $size))
          (then (local.set $cand (i32.and
            (i32.sub (local.get $top) (local.get $size)) (i32.const -65536)))))))
    (block $failed (loop $search
      (if (i32.or (i32.lt_u (local.get $cand) (local.get $min))
            (i32.gt_u (local.get $cand)
              (i32.sub (global.get $VIRTUAL_ALLOC_TOP_INIT) (local.get $size))))
        (then
          ;; A low live allocation can pin the cursor. Search all gaps above
          ;; it once before failing, so fragmented large capacity stays usable.
          (if (i32.and (local.get $down) (i32.eqz (local.get $retry)))
            (then
              (local.set $retry (i32.const 1))
              (local.set $cand (i32.and
                (i32.sub (global.get $VIRTUAL_ALLOC_TOP_INIT) (local.get $size))
                (i32.const -65536)))
              (br $search)))
          (br $failed)))
      (local.set $edge (call $virtual_range_edge_locked
        (local.get $cand) (local.get $size) (i32.eqz (local.get $down))))
      (if (i32.eqz (local.get $edge))
        (then
          (call $virtual_reserve_record_locked
            (local.get $cand) (local.get $size) (local.get $protect))
          (if (local.get $down)
            (then
              (call $virtual_shared_top_observe (local.get $cand))
              (global.set $virtual_alloc_top (local.get $cand))))

          (return (local.get $cand))))
      (if (local.get $down)
        (then
          (local.set $cand (i32.const 0))
          (if (i32.ge_u (local.get $edge) (local.get $size))
            (then (local.set $cand (i32.and
              (i32.sub (local.get $edge) (local.get $size)) (i32.const -65536))))))
        (else
          (local.set $cand (i32.and
            (i32.add (local.get $edge) (i32.const 65535)) (i32.const -65536)))))
      (br $search)))

    (i32.const 0))

  (func $virtual_reserve_down (param $size i32) (result i32)
    (call $virtual_reserve_place (local.get $size) (i32.const 1) (i32.const 0x40)))

  (func $virtual_reserve_gap (param $size i32) (result i32)
    (call $virtual_reserve_place (local.get $size) (i32.const 2) (i32.const 0x40)))


  ;; Back a high guest VirtualAlloc commit with real WASM memory. Entries are
  ;; coalesced when the guest commits adjacent 64KB chunks in order, which keeps
  ;; g2w's sparse-map scan short for CRT small-block heap arenas.
  ;; Writers serialise; readers do not, and must not — $g2w consults this table
  ;; on every guest access that misses the direct window, millions of times a
  ;; second, so a reader-side lock would be the most expensive instruction in
  ;; the emulator. What makes the lock-free read safe is the publish order:
  ;;
  ;;   append:  fill the record → zero its backing → ATOMIC store count+1
  ;;   extend:  zero the new tail → ATOMIC store the larger size
  ;;
  ;; In both cases the count or size a reader can observe only ever names memory
  ;; that is already there. A reader that misses a just-published entry simply
  ;; behaves as it did a microsecond earlier.
  ;; Bridge stack leases: 16 records of {frame token:i64, guest base, backing}
  ;; at hidden-page [0x8F00,0x9000). The preceding 24 module-call records
  ;; occupy [0x8C00,0x8F00); HRSRC descriptors begin at 0x9000. Leases cover
  ;; one aligned 64KiB window. Every access holds LOCK_VIRTUAL_MAP. The table
  ;; exists only while the Win32-owned NE arena is published.
  (func $virtual_map_lease_record (param $i i32) (result i32)
    (i32.add (call $win16_handle_table)
      (i32.add (i32.const 0x8F00) (i32.shl (local.get $i) (i32.const 4)))))

  (func $virtual_map_lease_busy (param $base i32) (param $size i32) (result i32)
    (local $i i32) (local $rec i32) (local $leased i32) (local $arena i32)
    (local.set $arena (i32.atomic.load (region.addr $WIN16_PROCESS_ARENA 0)))
    (if (i32.or (i32.eqz (local.get $arena)) (i32.eqz (local.get $size)))
      (then (return (i32.const 0))))
    (if (i32.lt_u (i32.add (local.get $base) (local.get $size)) (local.get $base))
      (then (return (i32.const 1))))
    (block $done (loop $scan
      (br_if $done (i32.eq (local.get $i) (i32.const 16)))
      (local.set $rec (call $virtual_map_lease_record (local.get $i)))
      (if (i64.ne (i64.load (local.get $rec)) (i64.const 0))
        (then
          (local.set $leased (i32.load offset=8 (local.get $rec)))
          (if (i32.or
            (i32.and (i32.lt_u (local.get $base) (i32.add (local.get $leased) (i32.const 0x10000)))
              (i32.lt_u (local.get $leased) (i32.add (local.get $base) (local.get $size))))
            ;; The lease ledger itself must survive until the last release.
            (i32.and (i32.lt_u (local.get $base)
                (i32.add (local.get $arena) (i32.shl (i32.add (global.get $WIN16_SEG_MAX) (i32.const 1)) (i32.const 16))))
              (i32.lt_u (local.get $arena) (i32.add (local.get $base) (local.get $size)))))
            (then (return (i32.const 1))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $scan)))
    (i32.const 0))

  ;; Conservative record preflight also covers a leaked record replaced by a
  ;; partial commit. Inspect every island before any release/publication.
  (func $virtual_map_lease_mutation_busy (param $base i32) (param $size i32) (result i32)
    (local $i i32) (local $rec i32) (local $start i32) (local $length i32)
    ;; No record walk on the ordinary (no active bridge lease) path.
    (if (i32.eqz (call $virtual_map_lease_busy (i32.const 0) (i32.const -1)))
      (then (return (i32.const 0))))
    (if (call $virtual_map_lease_busy (local.get $base) (local.get $size))
      (then (return (i32.const 1))))
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (i32.load (global.get $VIRTUAL_MAP_STATE))))
      (local.set $rec (i32.add (global.get $VIRTUAL_MAP_TABLE) (i32.shl (local.get $i) (i32.const 4))))
      (local.set $start (i32.load (local.get $rec)))
      (local.set $length (i32.load offset=4 (local.get $rec)))
      (if (i32.and (i32.lt_u (local.get $base) (i32.add (local.get $start) (local.get $length)))
        (i32.lt_u (local.get $start) (i32.add (local.get $base) (local.get $size))))
        (then (if (call $virtual_map_lease_busy (local.get $start) (local.get $length))
          (then (return (i32.const 1))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $scan)))
    (i32.const 0))

  ;; A sparse lease must belong to an actual virtual-map record, not the DIB
  ;; translator or an emulator-private address accidentally accepted by g2w.
  (func $virtual_map_lease_page_owned (param $guest i32) (param $backing i32) (result i32)
    (local $i i32) (local $rec i32) (local $base i32)
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (i32.load (global.get $VIRTUAL_MAP_STATE))))
      (local.set $rec (i32.add (global.get $VIRTUAL_MAP_TABLE) (i32.shl (local.get $i) (i32.const 4))))
      (local.set $base (i32.load (local.get $rec)))
      (if (i32.and (i32.ge_u (local.get $guest) (local.get $base))
        (i32.le_u (i32.add (local.get $guest) (i32.const 4096)) (i32.add (local.get $base) (i32.load offset=4 (local.get $rec)))))
        (then (if (i32.eq (local.get $backing)
          (i32.add (i32.load offset=8 (local.get $rec)) (i32.sub (local.get $guest) (local.get $base))))
          (then (return (i32.const 1))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $scan)))
    (i32.const 0))

  (func $virtual_map_commit (param $guest i32) (param $size i32) (result i32)
    (call $virtual_map_commit_protect
      (local.get $guest) (local.get $size) (i32.const 0x40)))

  (func $virtual_map_commit_protect
      (param $guest i32) (param $size i32) (param $protect i32) (result i32)
    (local $r i32)
    (if (i32.eqz (call $publication_map_lock_acquire)) (then (return (i32.const 0))))
    (local.set $r (call $virtual_map_commit_locked
      (local.get $guest) (local.get $size) (local.get $protect) (i32.const 1)))
    (call $lock_release (global.get $LOCK_VIRTUAL_MAP))
    (local.get $r))

  ;; One past the last byte of the extension backing window, or 0 when this
  ;; host did not create a memory large enough to have one. The import declares
  ;; a minimum of 8192 pages and a maximum of 16384, so both sizes are legal
  ;; and only memory.size can say which one is underneath us. A host that made
  ;; something in between is answered honestly: the window ends where its
  ;; memory does.
  ;; Where the extension window starts: one past the end of the declared map,
  ;; which is $THREAD_RPC's end. It is not itself a region, because a region
  ;; must fit inside the import's initial memory and this window does not
  ;; exist at all on a host that created only the 8192-page minimum.
  (func $virtual_backing_ext_base (result i32) (region.end $THREAD_RPC))

  (func $virtual_backing_ext_end (result i32)
    (local $bytes i32)
    (local.set $bytes (i32.shl (memory.size) (i32.const 16)))
    (if (i32.le_u (local.get $bytes) (call $virtual_backing_ext_base))
      (then (return (i32.const 0))))
    (local.get $bytes))

  (func $virtual_backing_ext_cursor (result i32)
    (local $cursor i32)
    (local.set $cursor (i32.load offset=24 (global.get $VIRTUAL_MAP_STATE)))
    (select (local.get $cursor) (call $virtual_backing_ext_base) (local.get $cursor)))

  ;; The end of whichever backing window an address sits in. A released extent
  ;; in the extension window is a perfectly good candidate, and measuring it
  ;; against the primary pool's end threw it away -- after $virtual_hole_take
  ;; had already dropped it from the list, so it was lost rather than deferred.
  (func $virtual_backing_limit (param $backing i32) (result i32)
    (if (i32.ge_u (local.get $backing) (call $virtual_backing_ext_base))
      (then (return (call $virtual_backing_ext_end))))
    (region.end $VIRTUAL_BACKING_BASE))

  ;; The largest single commit any one backing window could ever hold. Not the
  ;; sum: a commit lands on one window's contiguous bytes or it is split, so a
  ;; request bigger than both windows is the only one that can never be served.
  ;; The primary pool's size is the wrong bound on a host that created the 1GB
  ;; memory -- Black & White 2's land loader asks for 430 MB in one piece, which
  ;; fits the 512 MB extension window with room to spare and was refused before
  ;; anything looked at it, as an unhandled bad_alloc at the land picker.
  (func $virtual_backing_max_extent (result i32)
    (local $ext i32)
    (local.set $ext (call $virtual_backing_ext_end))
    (if (i32.eqz (local.get $ext))
      (then (return (global.get $VIRTUAL_BACKING_BASE_SIZE))))
    (local.set $ext (i32.sub (local.get $ext) (call $virtual_backing_ext_base)))
    (select (local.get $ext) (global.get $VIRTUAL_BACKING_BASE_SIZE)
      (i32.gt_u (local.get $ext) (global.get $VIRTUAL_BACKING_BASE_SIZE))))

  ;; Take $size bytes off the extension window, or 0 when there is none or it
  ;; has no room. Wilderness first, which keeps the untouched tail contiguous
  ;; for the next large request; only when the bump is spent does it look for a
  ;; gap between live records.
  ;;
  ;; It used to be a pure bump with no reuse at all, on the reasoning that a
  ;; guest which gets this far is growing rather than churning. Black & White 2
  ;; is the counterexample: its land loader churns hundreds of megabytes here,
  ;; and at the 191 MB step the extension held a single free extent of 243 MB
  ;; that nothing could reach, while the primary pool's largest was 4 MB.
  (func $virtual_backing_ext_take (param $size i32) (result i32)
    (local $cursor i32) (local $end i32) (local $cand i32) (local $count i32)
    (local $i i32) (local $rec i32) (local $k i32) (local $k_end i32)
    (local.set $end (call $virtual_backing_ext_end))
    (if (i32.eqz (local.get $end)) (then (return (i32.const 0))))
    (local.set $cursor (call $virtual_backing_ext_cursor))
    (local.set $count (i32.load (global.get $VIRTUAL_MAP_STATE)))
    ;; The bump is only wilderness while nothing live sits above it, and this
    ;; cursor is not the only way an extension extent gets handed out: a released
    ;; one goes on the hole list, and $virtual_hole_take gives it to the next
    ;; commit that fits without ever advancing the cursor. So a hole reused at or
    ;; above the cursor leaves the bump pointing at bytes that are now live, and
    ;; the next request too large for the primary pool writes a second guest
    ;; range onto them.
    ;;
    ;; Measured on Black & White 2's land load: at pick+95s the record table held
    ;; 0x3797A000 of live mappings over only 0x2C2FA000 of distinct backing, with
    ;; ten records overlapping and the first collision at 0x2202E000 -- the exact
    ;; address the cursor had been left at. Two guest ranges on one extent is the
    ;; failure this loader has produced before, and it is silent: a write through
    ;; either address appears through the other.
    ;;
    ;; So ask the record table, which is the only authority, and on a collision
    ;; fall through to the scan below rather than trusting the claim.
    (if (i32.le_u (local.get $size) (i32.sub (local.get $end) (local.get $cursor)))
      (then
        (if (i32.eqz (call $virtual_backing_conflicts
              (local.get $cursor) (local.get $size) (local.get $count)))
          (then
            (i32.store offset=24 (global.get $VIRTUAL_MAP_STATE)
              (i32.add (local.get $cursor) (local.get $size)))
            (return (local.get $cursor))))))
    ;; Spent, or the cursor was standing on something live. Slide a candidate up
    ;; from the base past every live record; each collision moves it to that
    ;; record's end, so the walk is monotone.
    (local.set $cand (call $virtual_backing_ext_base))
    (block $found (loop $gap
      (local.set $k_end (call $uop_private_skip (local.get $cand) (local.get $size)))
      (if (i32.ne (local.get $k_end) (local.get $cand))
        (then (local.set $cand (local.get $k_end)) (local.set $i (i32.const 0))))
      (if (i32.gt_u (local.get $size) (i32.sub (local.get $end) (local.get $cand)))
        (then (return (i32.const 0))))
      (br_if $found (i32.ge_u (local.get $i) (local.get $count)))
      (local.set $rec (i32.add (global.get $VIRTUAL_MAP_TABLE)
        (i32.shl (local.get $i) (i32.const 4))))
      (local.set $k (i32.load offset=8 (local.get $rec)))
      (local.set $k_end (i32.add (local.get $k) (i32.load offset=4 (local.get $rec))))
      (if (i32.and (i32.lt_u (local.get $cand) (local.get $k_end))
            (i32.gt_u (i32.add (local.get $cand) (local.get $size)) (local.get $k)))
        (then (local.set $cand (local.get $k_end)) (local.set $i (i32.const 0)))
        (else (local.set $i (i32.add (local.get $i) (i32.const 1)))))
      (br $gap)))
    ;; A placement at or above the stale cursor makes the bump honest again:
    ;; everything below the new cursor is either live or a hole the hole list
    ;; already names, which is exactly what the wilderness claim means. Without
    ;; this the cursor stays parked on a live record for the rest of the run and
    ;; every later extension request pays the full scan.
    (if (i32.ge_u (local.get $cand) (local.get $cursor))
      (then (i32.store offset=24 (global.get $VIRTUAL_MAP_STATE)
        (i32.add (local.get $cand) (local.get $size)))))
    (local.get $cand))

  ;; Does [backing, backing+size) intersect the backing of any live record?
  ;; The record table is the only authority on what is in use -- the hole list
  ;; and the bump cursor are both derived claims, and a stale one of either is
  ;; how one extent gets handed out twice.
  (func $virtual_backing_conflicts
      (param $backing i32) (param $size i32) (param $count i32) (result i32)
    (local $i i32) (local $rec i32) (local $k i32)
    (if (i32.ne (call $uop_private_skip (local.get $backing) (local.get $size)) (local.get $backing))
      (then (return (i32.const 1))))
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (local.get $count)))
      (local.set $rec (i32.add (global.get $VIRTUAL_MAP_TABLE)
        (i32.shl (local.get $i) (i32.const 4))))
      (local.set $k (i32.load offset=8 (local.get $rec)))
      (if (i32.and
            (i32.lt_u (local.get $backing)
              (i32.add (local.get $k) (i32.load offset=4 (local.get $rec))))
            (i32.gt_u (i32.add (local.get $backing) (local.get $size)) (local.get $k)))
        (then (return (i32.const 1))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (i32.const 0))

  ;; Opt-in bounded observation only. The callback runs at the rejecting site,
  ;; before rollback/release can erase the reservation. No allocator decisions.
  (global $virtual_rejection_trace_budget (mut i32) (i32.const 0))
  (func (export "set_virtual_rejection_trace") (param $budget i32)
    (global.set $virtual_rejection_trace_budget
      (select (local.get $budget) (i32.const 16)
        (i32.lt_u (local.get $budget) (i32.const 16)))))
  (func $virtual_commit_refused (param $guest i32) (param $size i32) (param $reason i32) (result i32)
    (global.set $virtual_commit_refusal_reason (local.get $reason))
    (i32.const 0))
  (global $virtual_commit_refusal_reason (mut i32) (i32.const 0))
  (func $virtual_commit_report_refusal (param $guest i32) (param $size i32)
    (if (i32.and (i32.eqz (global.get $hx_depth)) (i32.ne (global.get $virtual_rejection_trace_budget) (i32.const 0)))
      (then
        (global.set $virtual_rejection_trace_budget (i32.sub (global.get $virtual_rejection_trace_budget) (i32.const 1)))
        (call $host_heap_oom_trace (local.get $size) (i32.const 6)
          (local.get $guest) (global.get $virtual_commit_refusal_reason)))))

  (func $virtual_map_commit_locked (param $guest i32) (param $size i32) (param $protect i32) (param $coalesce i32) (result i32)
    (local $participation i32) (local $answer i32)
    (if (i32.eqz (call $virtual_map_publication_valid)) (then (return (i32.const 0))))
    (if (i32.or (i32.eqz (local.get $size))
      (i32.ne (i32.and (i32.or (local.get $guest) (local.get $size)) (i32.const 4095)) (i32.const 0)))
      (then (return (i32.const 0))))
    (if (i32.le_u (i32.add (local.get $guest) (local.get $size)) (local.get $guest)) (then (return (i32.const 0))))
    (if (i32.eqz (call $guest_page_protection_valid (local.get $protect))) (then (return (i32.const 0))))
    (local.set $participation (call $hx_publication_enter))
    (if (i32.eqz (local.get $participation)) (then (return (i32.const 0))))
    (if (i32.eqz (call $virtual_map_publication_valid)) (then
      (call $hx_publication_leave (local.get $participation)) (return (i32.const 0))))
    (local.set $answer (call $virtual_map_commit_locked_admitted (local.get $guest) (local.get $size) (local.get $protect) (local.get $coalesce)))
    (call $hx_publication_leave (local.get $participation))

    (if (i32.eqz (local.get $answer))
      (then (call $virtual_commit_report_refusal (local.get $guest) (local.get $size))))
    (local.get $answer))

  (func $virtual_map_commit_locked_admitted
      (param $guest i32) (param $size i32) (param $protect i32)
      (param $coalesce i32) (result i32)
    (local $count i32) (local $backing_ptr i32) (local $guest_end i32)
    (local $i i32) (local $rec i32) (local $base i32) (local $map_size i32)
    (local $backing i32) (local $map_end i32) (local $backing_end i32)
    (local $extended i32) (local $high_water i32)
    (local $candidate i32) (local $gap_end i32) (local $best i32)
    (local $best_size i32) (local $j i32) (local $covered i32) (local $ext i32)
    (if (global.get $hx_control) (then
      (return (call $virtual_map_commit_planned (local.get $guest) (local.get $size) (local.get $protect)))))
    (if (call $virtual_map_lease_mutation_busy_admitted (local.get $guest) (local.get $size))
      (then (return (call $virtual_commit_refused (local.get $guest) (local.get $size) (i32.const 2)))))
    (if (i32.gt_u (local.get $size) (call $virtual_backing_max_extent))
      (then (return (call $virtual_commit_refused (local.get $guest) (local.get $size) (i32.const 3)))))
    (local.set $guest_end (i32.add (local.get $guest) (local.get $size)))
    (if (i32.lt_u (local.get $guest_end) (local.get $guest)) (then (return (call $virtual_commit_refused (local.get $guest) (local.get $size) (i32.const 4)))))
    (local.set $count (i32.load (global.get $VIRTUAL_MAP_STATE)))
    (local.set $backing_ptr (i32.load (i32.add (global.get $VIRTUAL_MAP_STATE) (i32.const 4))))
    (if (i32.eqz (local.get $backing_ptr))
      (then (local.set $backing_ptr (global.get $VIRTUAL_BACKING_BASE))))
    (local.set $high_water (local.get $backing_ptr))

    ;; Records the leak diagnostic kept past their MEM_RELEASE are address space
    ;; the guest owns again, so the moment a commit wants any of that range back
    ;; the leak has to end -- release for real, then commit as normal. Doing it
    ;; here rather than in the overlap branches below is what makes the
    ;; diagnostic safe: those branches split a request against an existing
    ;; record and would otherwise give one guest range two backings, which
    ;; corrupts whatever is built in it (measured: Storm's own MDLGENOBJECT
    ;; check fires mid-load). The loop restarts because a release compacts the
    ;; table. Off unless $virtual_leak_small_releases or the caller gate is set.
    (block $unleaked (loop $unleak
      (local.set $count (i32.load (global.get $VIRTUAL_MAP_STATE)))
      (local.set $i (i32.const 0))
      (block $none (loop $scan_marked
        (br_if $none (i32.ge_u (local.get $i) (local.get $count)))
        (local.set $rec (i32.add (global.get $VIRTUAL_MAP_TABLE)
          (i32.shl (local.get $i) (i32.const 4))))
        (if (i32.and (i32.load offset=12 (local.get $rec)) (i32.const 0x40000000))
          (then
            (local.set $base (i32.load (local.get $rec)))
            (if (i32.and
                  (i32.lt_u (local.get $base) (local.get $guest_end))
                  (i32.gt_u (i32.add (local.get $base) (i32.load offset=4 (local.get $rec)))
                    (local.get $guest)))
              (then
                (i32.store offset=12 (local.get $rec)
                  (i32.and (i32.load offset=12 (local.get $rec)) (i32.const 0xBFFFFFFF)))
                (if (i32.eqz (call $virtual_map_release_one_admitted (local.get $base))) (then (return (i32.const 0))))
                (br $unleak)))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $scan_marked)))
      (br $unleaked)))
    ;; The releases above may have moved both of these.
    (local.set $count (i32.load (global.get $VIRTUAL_MAP_STATE)))
    (local.set $backing_ptr (i32.load (region.addr $VIRTUAL_MAP_STATE 4)))
    (if (i32.eqz (local.get $backing_ptr))
      (then (local.set $backing_ptr (global.get $VIRTUAL_BACKING_BASE))))
    (local.set $high_water (local.get $backing_ptr))

    ;; A new prefix may run into an already committed island. Split at the
    ;; earliest island before any coalescing: publishing one fresh backing for
    ;; the whole range would replace that island's live page translations.
    ;; Prefix allocation cannot coalesce, so a later failure can roll back only
    ;; records appended by this request and preserve all older mappings.
    (local.set $candidate (local.get $guest_end))
    (local.set $i (i32.const 0))
    (block $prefix_done (loop $prefix_scan
      (br_if $prefix_done (i32.ge_u (local.get $i) (local.get $count)))
      (local.set $rec (i32.add (global.get $VIRTUAL_MAP_TABLE)
        (i32.shl (local.get $i) (i32.const 4))))
      (local.set $base (i32.load (local.get $rec)))
      (if (i32.and (i32.gt_u (local.get $base) (local.get $guest))
            (i32.lt_u (local.get $base) (local.get $candidate)))
        (then (local.set $candidate (local.get $base))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $prefix_scan)))
    (if (i32.lt_u (local.get $candidate) (local.get $guest_end))
      (then
        (if (i32.eqz (call $virtual_map_commit_locked_admitted
              (local.get $guest) (i32.sub (local.get $candidate) (local.get $guest))
              (local.get $protect) (i32.const 0)))
          (then (return (i32.const 0))))
        (if (i32.eqz (call $virtual_map_commit_locked_admitted
              (local.get $candidate) (i32.sub (local.get $guest_end) (local.get $candidate))
              (local.get $protect) (i32.const 0)))
          (then
            (call $virtual_map_rollback_since_locked_admitted
              (local.get $count) (local.get $guest) (local.get $size))
            (return (i32.const 0))))
        (return (local.get $guest))))

    (local.set $i (i32.const 0))
    (block $scan_done (loop $scan
      (br_if $scan_done (i32.ge_u (local.get $i) (local.get $count)))
      (local.set $rec (i32.add (global.get $VIRTUAL_MAP_TABLE) (i32.shl (local.get $i) (i32.const 4))))
      (local.set $base (i32.load (local.get $rec)))
      (local.set $map_size (i32.load (i32.add (local.get $rec) (i32.const 4))))
      (local.set $backing (i32.load (i32.add (local.get $rec) (i32.const 8))))
      (local.set $map_end (i32.add (local.get $base) (local.get $map_size)))
      (local.set $backing_end (i32.add (local.get $backing) (local.get $map_size)))
      (if (i32.and
            (i32.ge_u (local.get $guest) (local.get $base))
            (i32.le_u (local.get $guest_end) (local.get $map_end)))
        (then
          ;; A record the leak diagnostic kept past its MEM_RELEASE is still
          ;; free address space as far as the guest is concerned, so a commit
          ;; landing on it has to look like a fresh one: zero the range and
          ;; drop the marker. Never set outside that diagnostic.
          (if (i32.and (i32.load offset=12 (local.get $rec)) (i32.const 0x40000000))
            (then
              (call $virtual_map_zero_admitted
                (i32.add (local.get $backing) (i32.sub (local.get $guest) (local.get $base)))
                (local.get $size))
              (i32.store offset=12 (local.get $rec)
                (i32.and (i32.load offset=12 (local.get $rec))
                  (i32.const 0xBFFFFFFF)))))
          ;; Pages decommitted inside this record translate again.
          (if (i32.eqz (call $virtual_map_republish_locked_admitted (local.get $rec)
            (local.get $guest) (local.get $guest_end) (local.get $protect))) (then (return (i32.const 0))))
          (return (local.get $guest))))
      ;; Commit APIs may repeat the reservation base with a larger size
      ;; (MSVBVM60), or start inside an existing committed run and extend past
      ;; its end (the MSVC small-block heap in Total Annihilation). Appending
      ;; either request as a full map gives the overlap two distinct backings;
      ;; g2w can then read an empty shadow instead of bytes the guest wrote.
      ;; Commit only the new tail. The recursive call coalesces it when this
      ;; map owns the backing bump, or records one non-overlapping extension
      ;; when commits interleave.
      (if (i32.and
            (i32.and
              (i32.ge_u (local.get $guest) (local.get $base))
              (i32.lt_u (local.get $guest) (local.get $map_end)))
            (i32.gt_u (local.get $guest_end) (local.get $map_end)))
        (then
          (if (i32.eqz (call $virtual_map_republish_locked_admitted (local.get $rec)
            (local.get $guest) (local.get $map_end) (local.get $protect))) (then (return (i32.const 0))))
          (local.set $extended (call $virtual_map_commit_locked_admitted
            (local.get $map_end) (i32.sub (local.get $guest_end) (local.get $map_end))
            (local.get $protect) (local.get $coalesce)))
          (return (select (local.get $guest) (i32.const 0)
            (i32.ne (local.get $extended) (i32.const 0))))))
      ;; Growing onto the bump is only safe while the bump really is
      ;; wilderness. If a live record already covers those bytes, fall
      ;; through to the append path, which places this commit somewhere
      ;; nothing else owns rather than aliasing two guest ranges.
      ;;
      ;; The conflict scan is a full walk of the record table, and it is
      ;; nested under the cheap tests rather than AND-ed with them because
      ;; `i32.and` evaluates every operand: as one expression it ran the
      ;; whole-table scan once per record of this loop, records squared per
      ;; commit. StarCraft's allocator commits 4 KB some 13,700 times in a
      ;; mission with ~2,700 records live, and that put 40% of its gameplay
      ;; CPU in $virtual_backing_conflicts (two-point profile on the quiet
      ;; box, 2026-09-18) -- more than $next and every handler together.
      (if (i32.and (local.get $coalesce) (i32.and
            (i32.and (i32.eq (local.get $guest) (local.get $map_end))
              (i32.eq (local.get $backing_ptr) (local.get $backing_end)))
            (i32.le_u (i32.add (local.get $backing_ptr) (local.get $size))
              (region.end $VIRTUAL_BACKING_BASE))))
        (then (if (i32.and
              (i32.eq (call $virtual_reservation_base_locked (local.get $base))
                (call $virtual_reservation_base_locked (local.get $guest)))
              (i32.eqz (call $virtual_backing_conflicts
                (local.get $backing_ptr) (local.get $size) (local.get $count))))
          (then
          (call $virtual_map_zero_admitted (local.get $backing_ptr) (local.get $size))
          ;; Publish translations before the larger record size. A reader can
          ;; therefore never see a committed byte whose PTE names no backing.
          ;; Publication failure rejects the commit before metadata is visible.
          (if (i32.eqz (call $guest_page_publish_range_admitted
                (local.get $guest) (local.get $size) (local.get $backing_ptr)
                (local.get $protect)))
            (then (return (call $virtual_commit_refused (local.get $guest) (local.get $size) (i32.const 6)))))
          ;; Published last, atomically: a reader that sees the larger size is
          ;; guaranteed the backing behind it exists and is zeroed.
          (i32.atomic.store (i32.add (local.get $rec) (i32.const 4))
            (i32.add (local.get $map_size) (local.get $size)))
          (i32.store (i32.add (global.get $VIRTUAL_MAP_STATE) (i32.const 4))
            (i32.add (local.get $backing_ptr) (local.get $size)))
          (return (local.get $guest))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))

    (if (i32.ge_u (local.get $count) (global.get $MAX_VIRTUAL_MAPS))
      (then (return (call $virtual_commit_refused (local.get $guest) (local.get $size) (i32.const 5)))))
    ;; Prefer the smallest released extent below the high-water mark. Keeping
    ;; the untouched wilderness contiguous prevents short-lived allocations
    ;; from needlessly destroying a later large fit. No live backing moves --
    ;; the extent is handed out exactly as it was released.
    (local.set $best (call $virtual_hole_take (local.get $size)))
    (if (local.get $best) (then (local.set $backing_ptr (local.get $best))))
    ;; A hole is only a hole while nothing live sits in it, and a bump cursor is
    ;; only wilderness while nothing live sits above it. Both of those are
    ;; bookkeeping claims about tables this function does not own alone, and
    ;; when one of them is wrong the result is silent and catastrophic: two
    ;; guest ranges published onto one extent, so a write through either address
    ;; appears through the other. Black & White 2's land load is what that looks
    ;; like from the outside -- guest 0x2e040000 and 0x2de00000 shared backing
    ;; 0x18299000, so the loader's 128x128 spatial grid and the guest pool's
    ;; free list of 32-byte blocks were the same bytes, and the grid query at
    ;; 0x9e5272 read a free-list link as a vector length and scanned forever.
    ;; The placement scan below already refuses to overlap a live record, so
    ;; treat a conflicting candidate exactly like an exhausted pool and let it
    ;; find somewhere real. Aliasing is never the cheaper answer.
    (if (i32.or
          (i32.gt_u
            (i32.add (local.get $backing_ptr) (local.get $size))
            (call $virtual_backing_limit (local.get $backing_ptr)))
          (call $virtual_backing_conflicts
            (local.get $backing_ptr) (local.get $size) (local.get $count)))
      (then
        ;; Released non-top extents are holes in the live map, not reusable
        ;; bump space. Only on exhaustion, find a gap without moving any live
        ;; backing or changing g2w's affine records. A collision advances the
        ;; candidate and restarts the unsorted scan.
        (local.set $backing_ptr (global.get $VIRTUAL_BACKING_BASE))
        (local.set $i (i32.const 0))
        (block $gap_found (loop $gap
          (local.set $best (call $uop_private_skip (local.get $backing_ptr) (local.get $size)))
          (if (i32.ne (local.get $best) (local.get $backing_ptr))
            (then (local.set $backing_ptr (local.get $best)) (local.set $i (i32.const 0))))
          (if (i32.or (i32.gt_u (local.get $backing_ptr) (region.end $VIRTUAL_BACKING_BASE))
                (i32.gt_u (local.get $size)
                  (i32.sub (region.end $VIRTUAL_BACKING_BASE) (local.get $backing_ptr))))
            (then
              ;; The primary pool has no room for this request in one piece.
              ;; Before halving it across two extents, spend the extension
              ;; window if the host gave us one: a whole commit on contiguous
              ;; backing is strictly better than a split, and on the hosts that
              ;; have no extension this call returns 0 and nothing changes.
              (local.set $ext (call $virtual_backing_ext_take (local.get $size)))
              (if (local.get $ext)
                (then (local.set $backing_ptr (local.get $ext)) (br $gap_found)))
              (return (call $virtual_map_commit_split_admitted
                (local.get $guest) (local.get $size) (local.get $protect)))))
          (br_if $gap_found (i32.ge_u (local.get $i) (local.get $count)))
          (local.set $rec (i32.add (global.get $VIRTUAL_MAP_TABLE) (i32.shl (local.get $i) (i32.const 4))))
          (local.set $backing (i32.load offset=8 (local.get $rec)))
          (local.set $backing_end (i32.add (local.get $backing) (i32.load offset=4 (local.get $rec))))
          (if (i32.and (i32.lt_u (local.get $backing_ptr) (local.get $backing_end))
                (i32.gt_u (i32.add (local.get $backing_ptr) (local.get $size)) (local.get $backing)))
            (then (local.set $backing_ptr (local.get $backing_end)) (local.set $i (i32.const 0)))
            (else (local.set $i (i32.add (local.get $i) (i32.const 1)))))
          (br $gap)))))
    (local.set $rec (i32.add (global.get $VIRTUAL_MAP_TABLE) (i32.shl (local.get $count) (i32.const 4))))
    (i32.store (local.get $rec) (local.get $guest))
    (i32.store (i32.add (local.get $rec) (i32.const 4)) (local.get $size))
    (i32.store (i32.add (local.get $rec) (i32.const 8)) (local.get $backing_ptr))
    ;; AllocationProtect for the reservation. Per-page current protection lives
    ;; in the PTE and may later diverge through VirtualProtect.
    (i32.store (i32.add (local.get $rec) (i32.const 12)) (local.get $protect))
    (call $virtual_map_zero_admitted (local.get $backing_ptr) (local.get $size))
    (if (i32.eqz (call $guest_page_publish_range_admitted
          (local.get $guest) (local.get $size) (local.get $backing_ptr)
          (local.get $protect)))
      (then (return (call $virtual_commit_refused (local.get $guest) (local.get $size) (i32.const 7)))))
    ;; The record is complete and its backing zeroed before the count that makes
    ;; it visible. Reversing these two lines is the whole bug this ordering
    ;; avoids: $g2w would map a guest address onto a record still being filled.
    (i32.atomic.store (global.get $VIRTUAL_MAP_STATE) (i32.add (local.get $count) (i32.const 1)))
    ;; The primary bump must keep naming a primary address: an extension
    ;; placement has already advanced its own cursor, and writing an ext
    ;; address here would tell every later commit -- and $virtual_backing_available
    ;; -- that the 316MB pool was infinitely past its end.
    (if (i32.eqz (local.get $ext))
      (then (i32.store (i32.add (global.get $VIRTUAL_MAP_STATE) (i32.const 4))
        (select (local.get $high_water) (i32.add (local.get $backing_ptr) (local.get $size))
          (i32.gt_u (local.get $high_water) (i32.add (local.get $backing_ptr) (local.get $size)))))))
    (call $virtual_shared_top_observe (local.get $guest))
    (global.set $virtual_alloc_top (local.get $guest))
    (local.get $guest))

  ;; Bytes the sparse pool can still commit. Every guest memory question --
  ;; GlobalMemoryStatusEx's physical total, D3D9's available texture memory --
  ;; is a question about this pool, because it is the only place a commit can
  ;; come from. Answering with the whole linear memory promises bytes no
  ;; VirtualAlloc will ever return.
  ;;
  ;; It reads the bump cursor, so released holes below the high-water mark go
  ;; uncounted even though $virtual_map_commit_locked's best-fit pass can still
  ;; place a request in one. That errs low, which is the safe direction for a
  ;; number an app budgets its load against.
  (func $virtual_backing_available (result i32)
    (local $cursor i32) (local $free i32) (local $end i32)
    (call $lock_acquire (global.get $LOCK_VIRTUAL_MAP))
    (local.set $cursor (i32.load offset=4 (global.get $VIRTUAL_MAP_STATE)))
    (local.set $end (call $virtual_backing_ext_end))
    (if (local.get $end)
      (then (local.set $free (i32.sub (local.get $end) (call $virtual_backing_ext_cursor)))))
    (call $lock_release (global.get $LOCK_VIRTUAL_MAP))
    (if (i32.eqz (local.get $cursor))
      (then (local.set $cursor (global.get $VIRTUAL_BACKING_BASE))))
    (if (i32.lt_u (local.get $cursor) (region.end $VIRTUAL_BACKING_BASE))
      (then (local.set $free (i32.add (local.get $free)
        (i32.sub (region.end $VIRTUAL_BACKING_BASE) (local.get $cursor))))))
    (local.get $free))

  ;; Total bytes a guest commit can ever come from on this host: the primary
  ;; pool always, plus the extension window when the host built a memory with
  ;; one. This is the honest ullTotalPhys -- the rest of the linear memory is
  ;; emulator-private and no VirtualAlloc can reach it.
  (func $virtual_backing_capacity (result i32)
    (local $end i32)
    (local.set $end (call $virtual_backing_ext_end))
    (if (i32.eqz (local.get $end)) (then (return (global.get $VIRTUAL_BACKING_BASE_SIZE))))
    (i32.add (global.get $VIRTUAL_BACKING_BASE_SIZE)
      (i32.sub (local.get $end) (call $virtual_backing_ext_base))))

  ;; One guest commit does not need one backing extent. A guest range is
  ;; translated per page through the page table, and every host-side bulk copy
  ;; already asks $g2wSpan how far the current run reaches, precisely because
  ;; adjacent guest maps have unrelated backings. So when the pool has the
  ;; bytes but not in one piece, halve the request and place each half on its
  ;; own extent rather than failing the allocation.
  ;;
  ;; This is the difference between Black & White 2 loading a level and not:
  ;; its post-Continue commit asks for 10878976 bytes against a largest gap of
  ;; 10678272 with 96387072 free in total, and the guest copies into the NULL
  ;; it gets back without checking it.
  ;;
  ;; Records after the first carry bit 31 in their AllocationProtect word, so
  ;; MEM_RELEASE — which names only the base — can walk the chain and free the
  ;; whole allocation. Bits 0..10 hold the PAGE_* value; the flag never reaches
  ;; a PTE, because publication happens per chunk with the caller's unmodified
  ;; protect and the marking pass runs afterwards.
  ;;
  ;; Halving bottoms out at one 64KB granule, so recursion is bounded by
  ;; log2(size/64KB). A half that cannot be placed rolls its siblings back:
  ;; a VirtualAlloc that returns NULL must leave no backing committed.
  (func $virtual_map_commit_split (param $guest i32) (param $size i32) (param $protect i32) (result i32)
    (local $participation i32) (local $answer i32)
    (if (i32.eqz (call $virtual_map_publication_valid)) (then (return (i32.const 0))))
    (local.set $participation (call $hx_publication_enter))
    (if (i32.eqz (local.get $participation)) (then (return (i32.const 0))))
    (if (i32.eqz (call $virtual_map_publication_valid)) (then
      (call $hx_publication_leave (local.get $participation)) (return (i32.const 0))))
    (local.set $answer (call $virtual_map_commit_split_admitted (local.get $guest) (local.get $size) (local.get $protect)))
    (call $hx_publication_leave (local.get $participation))

    (local.get $answer))

  (func $virtual_map_commit_split_admitted
      (param $guest i32) (param $size i32) (param $protect i32) (result i32)
    (local $half i32) (local $count_before i32)
    (if (global.get $hx_control) (then
      (return (call $virtual_map_commit_planned (local.get $guest) (local.get $size) (local.get $protect)))))
    (if (i32.le_u (local.get $size) (i32.const 0x10000))
      (then (return (call $virtual_commit_refused (local.get $guest) (local.get $size) (i32.const 1)))))
    (local.set $half
      (i32.and (i32.shr_u (local.get $size) (i32.const 1)) (i32.const 0xFFFF0000)))
    (if (i32.eqz (local.get $half))
      (then (return (i32.const 0))))
    (local.set $count_before (i32.load (global.get $VIRTUAL_MAP_STATE)))
    (if (i32.eqz (call $virtual_map_commit_locked_admitted
          (local.get $guest) (local.get $half) (local.get $protect) (i32.const 0)))
      (then (return (i32.const 0))))
    (if (i32.eqz (call $virtual_map_commit_locked_admitted
          (i32.add (local.get $guest) (local.get $half))
          (i32.sub (local.get $size) (local.get $half)) (local.get $protect)
          (i32.const 0)))
      (then
        (call $virtual_map_rollback_since_locked_admitted
          (local.get $count_before) (local.get $guest) (local.get $half))
        (return (i32.const 0))))
    (call $virtual_map_mark_continuations (local.get $guest) (local.get $size))
    ;; Each half ran the commit tail, so the per-instance downward reservation
    ;; cursor now names the second half's base. Put it back on the allocation's
    ;; own base, or the next VirtualAlloc(NULL) carves out of a range this
    ;; allocation already owns. (The shared cell only ever lowers, so it is
    ;; already correct; observing again states that rather than assuming it.)
    (call $virtual_shared_top_observe (local.get $guest))
    (global.set $virtual_alloc_top (local.get $guest))
    (local.get $guest))

  ;; Flag every record of a split allocation except the one the guest holds.
  (func $virtual_map_mark_continuations (param $guest i32) (param $size i32)
    (local $end i32) (local $count i32) (local $i i32) (local $rec i32)
    (local $base i32)
    (local.set $end (i32.add (local.get $guest) (local.get $size)))
    (local.set $count (i32.load (global.get $VIRTUAL_MAP_STATE)))
    (local.set $i (i32.const 0))
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (local.get $count)))
      (local.set $rec (i32.add (global.get $VIRTUAL_MAP_TABLE)
        (i32.shl (local.get $i) (i32.const 4))))
      (local.set $base (i32.load (local.get $rec)))
      (if (i32.and
            (i32.gt_u (local.get $base) (local.get $guest))
            (i32.le_u (i32.add (local.get $base) (i32.load offset=4 (local.get $rec)))
              (local.get $end)))
        (then
          (i32.store offset=12 (local.get $rec)
            (i32.or (i32.load offset=12 (local.get $rec)) (i32.const 0x80000000)))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan))))

  ;; Roll back only records appended by this split attempt. A range may already
  ;; contain committed pages: VirtualAlloc(MEM_COMMIT) is idempotent over those
  ;; pages, so deleting every record in the first half orphaned old allocations
  ;; while leaving their reservation records alive. That is the exact state
  ;; Storm later observed in StarCraft's small-block pool.
  ;;
  ;; Split children run with coalescing disabled, so every byte they add is in
  ;; an appended record and the pre-call count is a complete transaction mark.
  ;; Removing an overlapping speculative record clears its PTEs; republish the
  ;; surviving maps afterwards so older committed pages retain their original
  ;; translations.
  (func $virtual_map_rollback_since_locked (param $count_before i32) (param $guest i32) (param $size i32) (result i32)
    (local $participation i32) (local $answer i32)
    (if (i32.eqz (call $virtual_map_publication_valid)) (then (return (i32.const 0))))
    (local.set $participation (call $hx_publication_enter))
    (if (i32.eqz (local.get $participation)) (then (return (i32.const 0))))
    (if (i32.eqz (call $virtual_map_publication_valid)) (then
      (call $hx_publication_leave (local.get $participation)) (return (i32.const 0))))
    (local.set $answer (call $virtual_map_rollback_since_locked_admitted (local.get $count_before) (local.get $guest) (local.get $size)))
    (call $hx_publication_leave (local.get $participation))

    (local.get $answer))

  (func $virtual_map_rollback_since_locked_admitted
      (param $count_before i32) (param $guest i32) (param $size i32) (result i32)
    (local $end i32) (local $count i32) (local $i i32) (local $rec i32)
    (local $base i32) (local $map_size i32)
    (local.set $end (i32.add (local.get $guest) (local.get $size)))
    (if (global.get $hx_control) (then
      (if (i32.or (i32.and (i32.or (local.get $guest) (local.get $size)) (i32.const 4095))
        (i32.lt_u (local.get $end) (local.get $guest))) (then (return (i32.const 0))))
      (local.set $count (i32.load (global.get $VIRTUAL_MAP_STATE)))
      (if (i32.gt_u (local.get $count_before) (local.get $count)) (then (return (i32.const 0))))
      (local.set $i (local.get $count_before))
      (block $checked (loop $check
        (br_if $checked (i32.ge_u (local.get $i) (local.get $count)))
        (local.set $rec (i32.add (global.get $VIRTUAL_MAP_TABLE) (i32.shl (local.get $i) (i32.const 4))))
        (if (call $virtual_map_lease_busy_admitted (i32.load (local.get $rec)) (i32.load offset=4 (local.get $rec))) (then (return (i32.const 0))))
        (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $check)))))
    (block $removed (loop $remove
      (local.set $count (i32.load (global.get $VIRTUAL_MAP_STATE)))
      (br_if $removed (i32.le_u (local.get $count) (local.get $count_before)))
      (local.set $rec (i32.add (global.get $VIRTUAL_MAP_TABLE)
        (i32.shl (i32.sub (local.get $count) (i32.const 1)) (i32.const 4))))
      (if (i32.eqz (call $virtual_map_release_one_admitted (i32.load (local.get $rec)))) (then (return (i32.const 0))))
      (br $remove)))
    (local.set $count (i32.load (global.get $VIRTUAL_MAP_STATE)))
    (local.set $i (i32.const 0))
    (block $done (loop $restore
      (br_if $done (i32.ge_u (local.get $i) (local.get $count)))
      (local.set $rec (i32.add (global.get $VIRTUAL_MAP_TABLE)
        (i32.shl (local.get $i) (i32.const 4))))
      (local.set $base (i32.load (local.get $rec)))
      (local.set $map_size (i32.load offset=4 (local.get $rec)))
      (if (i32.and
            (i32.lt_u (local.get $base) (local.get $end))
            (i32.gt_u (i32.add (local.get $base) (local.get $map_size))
              (local.get $guest)))
        (then
          (if (i32.eqz (call $guest_page_publish_range_admitted
            (local.get $base) (local.get $map_size)
            (i32.load offset=8 (local.get $rec))
            (i32.and (i32.load offset=12 (local.get $rec)) (i32.const 0x7FF)))) (then (return (i32.const 0))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $restore)))
    (i32.const 1))

  ;; MEM_DECOMMIT, honestly. Windows hands back zero-filled pages the next time
  ;; a decommitted range is committed, and the MSVC small-block heap leans on
  ;; that: it decommits 32KB groups whose free-list links are still written
  ;; through them, then re-commits and reads the result as fresh memory. Our
  ;; commit path returns an already-mapped range untouched -- which is right for
  ;; re-committing pages that were never decommitted -- so unless the decommit
  ;; clears the backing the guest gets its own stale free list back. Measured on
  ;; Black & White 2: after the land click, the 128x128 spatial grid at
  ;; guest 0x2e0d27e0 (16384 cells x 12 bytes) held 9639 zero cells and ~6700
  ;; carrying an old 32-byte-granular free-list chain, so one cell read
  ;; {count=0x2deb040a, data=NULL} and the set-union loop at 0x9e5272 scanned
  ;; guest address `i*4` for 770 million iterations. Zeroing here rather than at
  ;; the next commit is the same observable behaviour -- reading a decommitted
  ;; page is an access violation on Windows, so nothing may see the difference
  ;; -- and it costs nothing on the commit path.
  (func $virtual_map_decommit_zero (param $guest i32) (param $size i32) (result i32)
    (local $answer i32)
    (if (i32.eqz (call $publication_map_lock_acquire)) (then (return (i32.const 0))))
    (local.set $answer (call $virtual_map_decommit_zero_locked (local.get $guest) (local.get $size)))
    (call $lock_release (global.get $LOCK_VIRTUAL_MAP))
    (local.get $answer))
  (func $virtual_map_decommit_zero_locked (param $guest i32) (param $size i32) (result i32)
    (local $participation i32) (local $answer i32)
    (if (i32.eqz (call $virtual_map_publication_valid)) (then (return (i32.const 0))))
    (local.set $participation (call $hx_publication_enter))
    (if (i32.eqz (local.get $participation)) (then (return (i32.const 0))))
    (if (i32.eqz (call $virtual_map_publication_valid)) (then
      (call $hx_publication_leave (local.get $participation)) (return (i32.const 0))))
    (local.set $answer (call $virtual_map_decommit_zero_locked_admitted (local.get $guest) (local.get $size)))
    (call $hx_publication_leave (local.get $participation))

    (local.get $answer))

  (func $virtual_map_decommit_zero_locked_admitted (param $guest i32) (param $size i32) (result i32)
    (local $end i32) (local $count i32) (local $i i32) (local $rec i32)
    (local $base i32) (local $rec_end i32) (local $lo i32) (local $hi i32)

    ;; Round the full request before the first zero/PTE mutation. Zero length
    ;; retains the existing exact-record meaning, rather than all later maps.
    (local.set $hi (local.get $size))
    (if (i32.eqz (local.get $hi))
      (then
        (local.set $rec (call $virtual_map_find_record (local.get $guest)))
        (if (local.get $rec) (then (local.set $hi (i32.load offset=4 (local.get $rec)))))))
    (local.set $lo (i32.and (local.get $guest) (i32.const -4096)))
    (local.set $end (i32.add (local.get $guest) (local.get $hi)))
    (if (i32.or (i32.lt_u (local.get $end) (local.get $guest))
      (i32.gt_u (local.get $end) (i32.const 0xFFFFF000)))
      (then  (return (i32.const 0))))
    (local.set $end (i32.and (i32.add (local.get $end) (i32.const 4095)) (i32.const -4096)))
    (if (call $virtual_map_lease_mutation_busy_admitted (local.get $lo) (i32.sub (local.get $end) (local.get $lo)))
      (then  (return (i32.const 0))))
    (local.set $count (i32.load (global.get $VIRTUAL_MAP_STATE)))
    (local.set $i (i32.const 0))
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (local.get $count)))
      (local.set $rec (i32.add (global.get $VIRTUAL_MAP_TABLE)
        (i32.shl (local.get $i) (i32.const 4))))
      (local.set $base (i32.load (local.get $rec)))
      (local.set $rec_end
        (i32.add (local.get $base) (i32.load offset=4 (local.get $rec))))
      ;; A zero size means "to the end of the allocation at this base", the only
      ;; form Windows accepts for a decommit that does not name a length -- so
      ;; it reaches only the record that starts there. Every other record gets
      ;; an empty range: taking each one to its own end decommitted (and now
      ;; unmapped) every live neighbour above the base.
      (local.set $end
        (if (result i32) (i32.eqz (local.get $size))
          (then (select (local.get $rec_end) (local.get $guest)
            (i32.eq (local.get $base) (local.get $guest))))
          (else (i32.add (local.get $guest) (local.get $size)))))
      (local.set $lo (select (local.get $guest) (local.get $base)
        (i32.gt_u (local.get $guest) (local.get $base))))
      (local.set $hi (select (local.get $end) (local.get $rec_end)
        (i32.lt_u (local.get $end) (local.get $rec_end))))
      ;; Windows decommits whole pages: every page holding a byte of the range.
      (local.set $lo (select (local.get $base)
        (i32.and (local.get $lo) (i32.const 0xFFFFF000))
        (i32.lt_u (i32.and (local.get $lo) (i32.const 0xFFFFF000)) (local.get $base))))
      (local.set $hi (select (local.get $rec_end)
        (i32.and (i32.add (local.get $hi) (i32.const 0xFFF)) (i32.const 0xFFFFF000))
        (i32.gt_u (i32.and (i32.add (local.get $hi) (i32.const 0xFFF)) (i32.const 0xFFFFF000))
          (local.get $rec_end))))
      (if (i32.lt_u (local.get $lo) (local.get $hi))
        (then
          (call $virtual_map_zero_admitted
            (i32.add (i32.load offset=8 (local.get $rec))
              (i32.sub (local.get $lo) (local.get $base)))
            (i32.sub (local.get $hi) (local.get $lo)))
          ;; And the pages stop translating, so the next touch misses as the
          ;; access violation Windows raises there. Serious Sam's CTStream
          ;; slides a two-page window over a reservation, decommitting pages
          ;; behind it, and reloads one from disk in its exception filter when
          ;; a seek comes back to it; a page that stayed mapped read as zeros
          ;; ("Chunk ID validation failed. Expected ID "BRAR" but found "").
          ;; The record and its backing stay: a later commit re-publishes them
          ;; ($virtual_map_republish_locked).
          (if (i32.eqz (call $guest_page_clear_range_admitted (local.get $lo)
            (i32.sub (local.get $hi) (local.get $lo)))) (then (return (i32.const 0))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))

    (i32.const 1))

  ;; Commit [lo, hi) of an existing record again: publish the pages a decommit
  ;; unpublished, at the record's own backing. Pages still present are left
  ;; exactly as they are -- committing committed memory changes nothing, and a
  ;; commit loop over live pages must not pay for rewriting them. Caller holds
  ;; LOCK_VIRTUAL_MAP.
  (func $virtual_map_republish_locked (param $rec i32) (param $lo i32) (param $hi i32) (param $protect i32) (result i32)
    (local $participation i32) (local $answer i32)
    (if (i32.eqz (call $virtual_map_publication_valid)) (then (return (i32.const 0))))
    (local.set $participation (call $hx_publication_enter))
    (if (i32.eqz (local.get $participation)) (then (return (i32.const 0))))
    (if (i32.eqz (call $virtual_map_publication_valid)) (then
      (call $hx_publication_leave (local.get $participation)) (return (i32.const 0))))
    (local.set $answer (call $virtual_map_republish_locked_admitted (local.get $rec) (local.get $lo) (local.get $hi) (local.get $protect)))
    (call $hx_publication_leave (local.get $participation))

    (local.get $answer))

  (func $virtual_map_republish_locked_admitted
      (param $rec i32) (param $lo i32) (param $hi i32) (param $protect i32) (result i32)
    (local $base i32) (local $end i32) (local $cur i32) (local $cell i32)
    (if (global.get $hx_control) (then
      (if (i32.or (i32.lt_u (local.get $rec) (global.get $VIRTUAL_MAP_TABLE))
        (i32.ge_u (local.get $rec) (i32.add (global.get $VIRTUAL_MAP_TABLE) (i32.shl (i32.load (global.get $VIRTUAL_MAP_STATE)) (i32.const 4))))) (then (return (i32.const 0))))
      (if (i32.or (i32.and (i32.sub (local.get $rec) (global.get $VIRTUAL_MAP_TABLE)) (i32.const 15))
        (i32.eqz (call $guest_page_protection_valid (local.get $protect)))) (then (return (i32.const 0))))
      (if (i32.lt_u (local.get $hi) (local.get $lo)) (then (return (i32.const 0))))))
    (local.set $base (i32.load (local.get $rec)))
    (local.set $end (i32.add (local.get $base) (i32.load offset=4 (local.get $rec))))
    (local.set $cur (i32.and (local.get $lo) (i32.const 0xFFFFF000)))
    (if (i32.lt_u (local.get $cur) (local.get $base)) (then (local.set $cur (local.get $base))))
    (if (i32.gt_u (local.get $hi) (local.get $end)) (then (local.set $hi (local.get $end))))
    (block $done (loop $pages
      (br_if $done (i32.ge_u (local.get $cur) (local.get $hi)))
      (local.set $cell
        (i32.add (global.get $GUEST_PAGE_TABLE)
          (i32.and (i32.shr_u (local.get $cur) (i32.const 10)) (i32.const 0x003FFFFC))))
      (if (i32.eqz (i32.and (i32.atomic.load (local.get $cell)) (global.get $GUEST_PTE_PRESENT)))
        (then (if (i32.eqz (call $guest_page_publish_range_admitted (local.get $cur) (i32.const 0x1000)
          (i32.add (i32.load offset=8 (local.get $rec)) (i32.sub (local.get $cur) (local.get $base)))
          (local.get $protect))) (then (return (i32.const 0))))))
      (local.set $cur (i32.add (local.get $cur) (i32.const 0x1000)))
      (br $pages)))
    (i32.const 1))

  ;; Look up the record whose base is exactly this guest address.
  (func $virtual_map_find_record (param $guest i32) (result i32)
    (local $count i32) (local $i i32) (local $rec i32)
    (local.set $count (i32.load (global.get $VIRTUAL_MAP_STATE)))
    (local.set $i (i32.const 0))
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (local.get $count)))
      (local.set $rec (i32.add (global.get $VIRTUAL_MAP_TABLE)
        (i32.shl (local.get $i) (i32.const 4))))
      (if (i32.eq (i32.load (local.get $rec)) (local.get $guest))
        (then (return (local.get $rec))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (i32.const 0))

  ;; Publish the process heap. Called by the PE loader on the instance that loads
  ;; the image; every other instance picks the same values up from HEAP_SHARED in
  ;; $init_thread, because a mutable global would give it a private copy.
  (func $heap_init (param $base i32)
    (global.set $heap_base (local.get $base))
    (global.set $heap_ptr (i32.const 0))
    (global.set $heap_end (i32.const 0))
    (global.set $heap_arena_record (i32.const 0))
    (i32.store (global.get $HEAP_SHARED) (local.get $base))
    (i32.store (i32.add (global.get $HEAP_SHARED) (i32.const 4)) (local.get $base)))

  ;; Top of everything the low heap has handed out, process-wide. 0 means the
  ;; heap has not been touched yet. The DLL loader needs this to place an image
  ;; clear of every arena; $heap_ptr would only tell it about one instance.
  (func $heap_low_watermark (result i32)
    (i32.atomic.load (global.get $HEAP_SHARED)))

  ;; Declare that the low heap must not hand out anything below $addr — a DLL
  ;; image now occupies that range. Only moves the cursor forward, so a DLL
  ;; loaded below the watermark (fixed preferred base) costs nothing.
  (func $heap_reserve_below (param $addr i32)
    (local $cursor i32) (local $moved i32)
    ;; Raise the cursor by CAS. A plain compare-then-store loses a concurrent
    ;; reservation: two instances loading the same cursor both write their own
    ;; value, and the loser's arena is handed out again by the winner.
    (block $done (loop $retry
      (local.set $cursor (i32.atomic.load (global.get $HEAP_SHARED)))
      (br_if $done (i32.le_u (local.get $addr) (local.get $cursor)))
      (if (i32.eq (local.get $cursor)
            (i32.atomic.rmw.cmpxchg (global.get $HEAP_SHARED)
              (local.get $cursor) (local.get $addr)))
        (then (local.set $moved (i32.const 1)) (br $done)))
      (br $retry)))
    (if (local.get $moved)
      (then
        (i32.store (i32.add (global.get $HEAP_SHARED) (i32.const 4)) (local.get $addr))
        (global.set $heap_base (local.get $addr))
        ;; This instance's arena ended at the old cursor, so it cannot reach into
        ;; the image — but drop it anyway rather than reason about that here.
        (global.set $heap_ptr (i32.const 0))
        (global.set $heap_end (i32.const 0)))))

  ;; Register a reserved arena before publishing any allocations from it. Each
  ;; record has one writer (the reserving instance); frees only read it. The
  ;; allocated end, unlike the process reservation cursor, excludes unused tail
  ;; bytes and DLL gaps. Records remain valid when that instance changes chunks.
  ;;
  ;; A slot $heap_arena_release_free emptied is available again, and it says so
  ;; by leaving $HEAP_ARENA_RECYCLED in its live-bytes word -- a slot that was
  ;; never used is all zeroes and stays untouched, so "the table is full" still
  ;; means what it meant. Claiming is a CAS that takes the tag away, because the
  ;; base is what makes the record visible to $heap_arena_find and has to be
  ;; written last: two registrants racing for one dead slot would otherwise both
  ;; fill it in and the loser's extent would be published under the winner's base.
  ;; A full table is not the end: freed large blocks keep their arenas, and
  ;; their slots, until something releases them. Black & White 2 frees enough
  ;; mid-sized blocks (508 KB-1 MB, each its own arena since the large threshold
  ;; dropped to 508 KB) that every slot was held by memory nothing used, the
  ;; heap's spills all failed (OOM reason 4), and so did the software D3D9
  ;; backend's allocations. Release the free arenas once and look again; a
  ;; released slot comes back recycled, so the reuse scan below finds it.
  (func $heap_arena_register (param $base i32) (param $end i32) (result i32)
    (local $rec i32)
    (local.set $rec (call $heap_arena_register_once (local.get $base) (local.get $end)))
    ;; Nested, not i32.and: WAT evaluates both operands, and an i32.and here
    ;; released free arenas on EVERY registration -- out from under other
    ;; instances' free lists, which the software D3D9 backend's coalesce then
    ;; reported as "invalid native free list" from the first seconds of a run.
    (if (i32.eqz (local.get $rec))
      (then
        (if (call $heap_arena_release_free)
          (then (local.set $rec
            (call $heap_arena_register_once (local.get $base) (local.get $end)))))))
    (local.get $rec))
  (func $heap_arena_register_once (param $base i32) (param $end i32) (result i32)
    (local $count i32) (local $rec i32) (local $i i32)
    (local.set $count (i32.atomic.load (global.get $HEAP_ARENAS)))
    (if (i32.gt_u (local.get $count) (i32.const 1024))
      (then (local.set $count (i32.const 1024))))
    (block $reused (loop $slot
      (br_if $reused (i32.ge_u (local.get $i) (local.get $count)))
      (local.set $rec (i32.add (global.get $HEAP_ARENAS)
        (i32.add (i32.const 16) (i32.mul (local.get $i) (i32.const 16)))))
      (if (i32.and (i32.eqz (i32.atomic.load (local.get $rec)))
            (i32.eq (i32.atomic.rmw.cmpxchg offset=12 (local.get $rec)
              (global.get $HEAP_ARENA_RECYCLED) (i32.const 0))
              (global.get $HEAP_ARENA_RECYCLED)))
        (then
          (i32.store offset=4 (local.get $rec) (local.get $end))
          (i32.atomic.store offset=8 (local.get $rec) (local.get $base))
          (i32.atomic.store (local.get $rec) (local.get $base))
          (return (local.get $rec))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $slot)))
    (block $claimed (loop $retry
      (local.set $count (i32.atomic.load (global.get $HEAP_ARENAS)))
      (if (i32.ge_u (local.get $count) (i32.const 1024))
        (then (return (i32.const 0))))
      (br_if $claimed (i32.eq (local.get $count)
        (i32.atomic.rmw.cmpxchg (global.get $HEAP_ARENAS) (local.get $count)
          (i32.add (local.get $count) (i32.const 1)))))
      (br $retry)))
    (local.set $rec (i32.add (global.get $HEAP_ARENAS)
      (i32.add (i32.const 16) (i32.mul (local.get $count) (i32.const 16)))))
    (i32.store offset=4 (local.get $rec) (local.get $end))
    (i32.atomic.store offset=12 (local.get $rec) (i32.const 0))
    (i32.atomic.store offset=8 (local.get $rec) (local.get $base))
    ;; Publishing base last makes a partially registered record invisible.
    (i32.atomic.store (local.get $rec) (local.get $base))
    (local.get $rec))

  ;; Per-instance lookup hint for $heap_arena_find: the record that answered
  ;; last. Needs no propagation to a new instance -- 0 just means "scan".
  (global $heap_arena_hint (mut i32) (i32.const 0))

  ;; Per-instance allocator counters, read at exit by run.js ("heap stats:").
  ;; A first-fit list's cost is its walk, so count the walk, not the calls.
  (global $heap_stat_allocs (mut i32) (i32.const 0))
  (global $heap_stat_frees (mut i32) (i32.const 0))
  (global $heap_stat_steps (mut i64) (i64.const 0))
  (global $heap_stat_misses (mut i32) (i32.const 0))
  (global $heap_stat_miss_steps (mut i64) (i64.const 0))
  (global $heap_stat_miss_skips (mut i32) (i32.const 0))
  (global $heap_stat_cycle_cuts (mut i32) (i32.const 0)) ;; walks cut at a cycle
  (func (export "heap_stat") (param $i i32) (result i64)
    (if (i32.eq (local.get $i) (i32.const 6)) (then (return (i64.extend_i32_u (global.get $heap_stat_cycle_cuts)))))
    (if (i32.eq (local.get $i) (i32.const 0)) (then (return (i64.extend_i32_u (global.get $heap_stat_allocs)))))
    (if (i32.eq (local.get $i) (i32.const 1)) (then (return (i64.extend_i32_u (global.get $heap_stat_frees)))))
    (if (i32.eq (local.get $i) (i32.const 2)) (then (return (global.get $heap_stat_steps))))
    (if (i32.eq (local.get $i) (i32.const 3)) (then (return (i64.extend_i32_u (global.get $heap_stat_misses)))))
    (if (i32.eq (local.get $i) (i32.const 5)) (then (return (i64.extend_i32_u (global.get $heap_stat_miss_skips)))))
    ;; 7: coalesce-on-miss merges (src/09ai-d3d-render-lifetime.wat)
    (if (i32.eq (local.get $i) (i32.const 7)) (then (return (i64.extend_i32_u (global.get $heap_stat_miss_merges)))))
    (global.get $heap_stat_miss_steps))

  ;; Validated walk to a free chain's terminal block, or -1 (0 for an empty
  ;; chain). Every node must be 8-aligned, lie in a registered arena, map to
  ;; real linear memory and carry a sane header ($heap_block_bad). Cycles are
  ;; found with Brent's algorithm, not a node cap: a free list is ordinary
  ;; allocator state with no length limit (Morrowind's main list holds
  ;; 150-170K blocks), and the old 65536-node cap made every longer list look
  ;; corrupt. The walk ends at 0 or detects the cycle within ~3x the node
  ;; count. Shared by every free-list handoff and validation: cooperative
  ;; thread adoption, render-heap adoption and render-heap coalescing.
  (func $heap_chain_tail (param $head i32) (result i32)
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

  ;; Miss summary of $free_list. A first-fit miss walks the whole list only to
  ;; learn that nothing on it is big enough: Heroes III's save load walked ~5K
  ;; blocks per miss, 6M steps for 1.2K misses, 7% of its CPU. Most of those
  ;; were one request size (32776) against a list whose largest block was 8
  ;; bytes short, so the summary has to know the largest size exactly, not
  ;; just its size class.
  ;;
  ;; It keeps the four largest distinct block sizes on the list with a count
  ;; each ($heap_fl_top0..3, descending, count<<32|size, 0 = empty slot), and
  ;; $heap_fl_floor, a bound on every block the slots do not count. So no
  ;; block on the list is larger than max(top0, floor), and a request above
  ;; that is a certain miss that goes straight to the bump path. Anything
  ;; else walks as before. Only misses are ever skipped, so first fit, every
  ;; returned address and every list write are the walk's: a walk that ended
  ;; leaves no binnable block, bad header or cycle behind, so a later miss
  ;; walk over the same list would have been a pure read. A walk cut at a
  ;; cycle may have counted blocks twice, so it forgets the summary instead.
  ;;
  ;; A miss walk sees every block, so it sets the summary exactly: the two
  ;; largest sizes with their counts, the third largest as the floor. From
  ;; then on $heap_alloc and $heap_free_impl keep it current: a free adds its
  ;; size (a fifth size pushes the smallest slot into the floor), an
  ;; allocation removes the block it takes and adds back a split remainder
  ;; kept in place. Removing a size no slot holds changes nothing, since the
  ;; floor already covers it; and a slot that runs out early (a same-size
  ;; block that was floor-covered was taken) leaves that block under the
  ;; floor, which never decreases between walks. Any other writer of
  ;; $free_list (bins flush, compaction, purge, render-heap handoff, thread
  ;; take/adopt, the bound direct allocator) calls $heap_fl_forget, and the
  ;; head check catches a prepend that does not. Forgetting is always safe --
  ;; the next miss walks and rebuilds -- so this is derivable state: a new
  ;; instance or zeroed globals start unknown, and snapshots carry them.
  ;;
  ;; What it cannot see is a guest writing into memory it already freed: a
  ;; header rewritten in place, a link overwritten by a use-after-free, or a
  ;; block freed twice deeper than $heap_free_impl's 64-node duplicate scan.
  ;; The walk would meet that at the next miss and cut or serve it; with the
  ;; summary it is met at the next walk instead.
  (global $heap_fl_known (mut i32) (i32.const 0))   ;; 0/1: the summary holds
  (global $heap_fl_head (mut i32) (i32.const 0))    ;; $free_list it describes
  (global $heap_fl_count (mut i32) (i32.const 0))   ;; blocks on the list
  (global $heap_fl_floor (mut i32) (i32.const 0))   ;; >= any block not in a slot
  (global $heap_fl_top0 (mut i64) (i64.const 0))
  (global $heap_fl_top1 (mut i64) (i64.const 0))
  (global $heap_fl_top2 (mut i64) (i64.const 0))
  (global $heap_fl_top3 (mut i64) (i64.const 0))
  ;; Test/A-B switch: 0 = never skip (the walk-every-miss allocator) while the
  ;; summary is still kept. test-heap-miss-index.js runs one image each way
  ;; and requires identical addresses.
  (global $heap_fl_skip_enabled (mut i32) (i32.const 1))
  (func (export "heap_fl_skip_set") (param $on i32)
    (global.set $heap_fl_skip_enabled (i32.ne (local.get $on) (i32.const 0))))

  (func $heap_fl_forget
    (global.set $heap_fl_known (i32.const 0)))

  ;; Floor absorbs a block no slot will count.
  (func $heap_fl_lower (param $size i32)
    (if (i32.gt_u (local.get $size) (global.get $heap_fl_floor))
      (then (global.set $heap_fl_floor (local.get $size)))))

  ;; One more block of $size (> 0) on the list.
  (func $heap_fl_add (param $size i32)
    (local $e i64)
    (local.set $e (i64.or (i64.const 0x100000000) (i64.extend_i32_u (local.get $size))))
    ;; An empty slot reads size 0, which no block has.
    (if (i32.eq (local.get $size) (i32.wrap_i64 (global.get $heap_fl_top0))) (then
      (global.set $heap_fl_top0 (i64.add (global.get $heap_fl_top0) (i64.const 0x100000000))) (return)))
    (if (i32.eq (local.get $size) (i32.wrap_i64 (global.get $heap_fl_top1))) (then
      (global.set $heap_fl_top1 (i64.add (global.get $heap_fl_top1) (i64.const 0x100000000))) (return)))
    (if (i32.eq (local.get $size) (i32.wrap_i64 (global.get $heap_fl_top2))) (then
      (global.set $heap_fl_top2 (i64.add (global.get $heap_fl_top2) (i64.const 0x100000000))) (return)))
    (if (i32.eq (local.get $size) (i32.wrap_i64 (global.get $heap_fl_top3))) (then
      (global.set $heap_fl_top3 (i64.add (global.get $heap_fl_top3) (i64.const 0x100000000))) (return)))
    ;; A new size: insert in order, the smallest slot falls to the floor.
    (if (i32.le_u (local.get $size) (i32.wrap_i64 (global.get $heap_fl_top3))) (then
      (call $heap_fl_lower (local.get $size)) (return)))
    (call $heap_fl_lower (i32.wrap_i64 (global.get $heap_fl_top3)))
    (if (i32.le_u (local.get $size) (i32.wrap_i64 (global.get $heap_fl_top2))) (then
      (global.set $heap_fl_top3 (local.get $e)) (return)))
    (global.set $heap_fl_top3 (global.get $heap_fl_top2))
    (if (i32.le_u (local.get $size) (i32.wrap_i64 (global.get $heap_fl_top1))) (then
      (global.set $heap_fl_top2 (local.get $e)) (return)))
    (global.set $heap_fl_top2 (global.get $heap_fl_top1))
    (if (i32.le_u (local.get $size) (i32.wrap_i64 (global.get $heap_fl_top0))) (then
      (global.set $heap_fl_top1 (local.get $e)) (return)))
    (global.set $heap_fl_top1 (global.get $heap_fl_top0))
    (global.set $heap_fl_top0 (local.get $e)))

  ;; One block of $size fewer. A size no slot holds was floor-covered.
  (func $heap_fl_sub (param $size i32)
    (if (i32.eq (local.get $size) (i32.wrap_i64 (global.get $heap_fl_top0))) (then
      (global.set $heap_fl_top0 (i64.sub (global.get $heap_fl_top0) (i64.const 0x100000000)))
      (if (i64.lt_u (global.get $heap_fl_top0) (i64.const 0x100000000)) (then
        (global.set $heap_fl_top0 (global.get $heap_fl_top1))
        (global.set $heap_fl_top1 (global.get $heap_fl_top2))
        (global.set $heap_fl_top2 (global.get $heap_fl_top3))
        (global.set $heap_fl_top3 (i64.const 0))))
      (return)))
    (if (i32.eq (local.get $size) (i32.wrap_i64 (global.get $heap_fl_top1))) (then
      (global.set $heap_fl_top1 (i64.sub (global.get $heap_fl_top1) (i64.const 0x100000000)))
      (if (i64.lt_u (global.get $heap_fl_top1) (i64.const 0x100000000)) (then
        (global.set $heap_fl_top1 (global.get $heap_fl_top2))
        (global.set $heap_fl_top2 (global.get $heap_fl_top3))
        (global.set $heap_fl_top3 (i64.const 0))))
      (return)))
    (if (i32.eq (local.get $size) (i32.wrap_i64 (global.get $heap_fl_top2))) (then
      (global.set $heap_fl_top2 (i64.sub (global.get $heap_fl_top2) (i64.const 0x100000000)))
      (if (i64.lt_u (global.get $heap_fl_top2) (i64.const 0x100000000)) (then
        (global.set $heap_fl_top2 (global.get $heap_fl_top3))
        (global.set $heap_fl_top3 (i64.const 0))))
      (return)))
    (if (i32.eq (local.get $size) (i32.wrap_i64 (global.get $heap_fl_top3))) (then
      (global.set $heap_fl_top3 (i64.sub (global.get $heap_fl_top3) (i64.const 0x100000000)))
      (if (i64.lt_u (global.get $heap_fl_top3) (i64.const 0x100000000)) (then
        (global.set $heap_fl_top3 (i64.const 0)))))))

  ;; 0/1: with a valid summary, nothing on $free_list can hold $need.
  (func $heap_fl_certain_miss (param $need i32) (result i32)
    (i32.and (i32.gt_u (local.get $need) (i32.wrap_i64 (global.get $heap_fl_top0)))
      (i32.gt_u (local.get $need) (global.get $heap_fl_floor))))

  ;; Free-list census: count of free blocks whose size has floor(log2) ==
  ;; $bucket, or the whole list length for $bucket 32. Bounded like the walk.
  (func (export "heap_free_census") (param $bucket i32) (result i32)
    (local $cur i32) (local $n i32) (local $steps i32) (local $bsz i32)
    (if (call $hp_was_bound) (then
      (return (call $hp_inspect (i32.const 3) (local.get $bucket)))))
    (call $heap_bins_flush)
    (local.set $cur (global.get $free_list))
    (block $done (loop $walk
      (br_if $done (i32.eqz (local.get $cur)))
      (br_if $done (i32.gt_u (local.get $steps) (i32.const 1000000)))
      (br_if $done (i32.eqz (call $heap_arena_find (local.get $cur))))
      (local.set $bsz (i32.load (call $g2w (local.get $cur))))
      (if (i32.or (i32.eq (local.get $bucket) (i32.const 32))
                  (i32.eq (i32.sub (i32.const 31) (i32.clz (local.get $bsz))) (local.get $bucket)))
        (then (local.set $n (i32.add (local.get $n) (i32.const 1)))))
      (local.set $steps (i32.add (local.get $steps) (i32.const 1)))
      (local.set $cur (i32.load offset=4 (call $g2w (local.get $cur))))
      (br $walk)))
    (local.get $n))

  ;; Find the authoritative allocated extent containing this header. Never map
  ;; or read an untrusted guest pointer until this succeeds.
  ;;
  ;; $heap_alloc validates every free-list link through here and the list is
  ;; walked from the head on every allocation, so this used to be a full
  ;; table scan per link: 25% of Morrowind's gameplay CPU, with $heap_alloc's
  ;; own walk another 22%. Consecutive lookups nearly always land in the same
  ;; arena, so the record that answered last is checked first. It is only a
  ;; hint: it is validated exactly as the scan validates a record, a record
  ;; unpublished since (base 0) or re-registered elsewhere simply fails the
  ;; range test, and the scan below remains the authority.
  (func $heap_arena_find (param $block i32) (result i32)
    (local $count i32) (local $i i32) (local $rec i32) (local $base i32)
    (if (i32.and (local.get $block) (i32.const 7))
      (then (return (i32.const 0))))
    (local.set $rec (global.get $heap_arena_hint))
    (if (local.get $rec) (then
      (local.set $base (i32.atomic.load (local.get $rec)))
      (if (i32.and (i32.ne (local.get $base) (i32.const 0))
            (i32.and (i32.ge_u (local.get $block) (local.get $base))
              (i32.lt_u (local.get $block) (i32.atomic.load offset=8 (local.get $rec)))))
        (then (return (local.get $rec))))))
    (local.set $count (i32.atomic.load (global.get $HEAP_ARENAS)))
    (if (i32.gt_u (local.get $count) (i32.const 1024))
      (then (return (i32.const 0))))
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (local.get $count)))
      (local.set $rec (i32.add (global.get $HEAP_ARENAS)
        (i32.add (i32.const 16) (i32.mul (local.get $i) (i32.const 16)))))
      (local.set $base (i32.atomic.load (local.get $rec)))
      (if (local.get $base) (then
        (if (i32.and (i32.ge_u (local.get $block) (local.get $base))
              (i32.lt_u (local.get $block) (i32.atomic.load offset=8 (local.get $rec))))
          (then
            (global.set $heap_arena_hint (local.get $rec))
            (return (local.get $rec))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (i32.const 0))

  ;; Live allocated bytes in one arena, at +12. Every block $heap_alloc hands
  ;; out adds its header size here and every $heap_free takes it back, so a
  ;; retired arena reading zero is one whose memory nothing owns any more.
  ;; Atomic because blocks cross instances: "ownership transfers to the freeing
  ;; instance" is the rule $heap_free already states, and a thread that frees
  ;; another thread's block must not lose the decrement.
  (func $heap_arena_charge (param $rec i32) (param $delta i32)
    (if (local.get $rec)
      (then (drop (i32.atomic.rmw.add offset=12 (local.get $rec) (local.get $delta))))))

  ;; Drop every free-list entry inside [base,end). The list is the only thing
  ;; still naming this memory; a link left behind would hand out an address that
  ;; no longer resolves. Only this instance's list is reachable from here —
  ;; another instance's stale link is caught by the $heap_arena_find validation
  ;; $heap_alloc already does on every link, which cuts its list rather than
  ;; following one into released space.
  (func $heap_free_list_purge (param $base i32) (param $end i32)
    (local $cur i32) (local $prev_w i32) (local $next i32) (local $steps i32)
    (call $heap_bins_flush)
    (call $heap_fl_forget)
    (local.set $cur (global.get $free_list))
    (block $done (loop $walk
      (br_if $done (i32.eqz (local.get $cur)))
      (local.set $steps (i32.add (local.get $steps) (i32.const 1)))
      (br_if $done (i32.gt_u (local.get $steps) (i32.const 65536)))
      ;; An unmappable link ends the walk the same way $heap_alloc's does.
      (if (i32.eqz (call $heap_arena_find (local.get $cur)))
        (then
          (if (local.get $prev_w)
            (then (i32.store offset=4 (local.get $prev_w) (i32.const 0)))
            (else (global.set $free_list (i32.const 0))))
          (br $done)))
      (local.set $next (i32.load offset=4 (call $g2w (local.get $cur))))
      (if (i32.and (i32.ge_u (local.get $cur) (local.get $base))
                   (i32.lt_u (local.get $cur) (local.get $end)))
        (then
          (if (local.get $prev_w)
            (then (i32.store offset=4 (local.get $prev_w) (local.get $next)))
            (else (global.set $free_list (local.get $next)))))
        (else (local.set $prev_w (call $g2w (local.get $cur)))))
      (local.set $cur (local.get $next))
      (br $walk)))
    ;; The large list names whole arenas; drop the one being released too.
    (local.set $prev_w (i32.const 0)) (local.set $steps (i32.const 0))
    (local.set $cur (global.get $heap_large_free))
    (block $large_done (loop $large_walk
      (br_if $large_done (i32.eqz (local.get $cur)))
      (local.set $steps (i32.add (local.get $steps) (i32.const 1)))
      (br_if $large_done (i32.gt_u (local.get $steps) (i32.const 1024)))
      (if (i32.eqz (call $heap_arena_find (local.get $cur)))
        (then
          (if (local.get $prev_w)
            (then (i32.store offset=4 (local.get $prev_w) (i32.const 0)))
            (else (global.set $heap_large_free (i32.const 0))))
          (br $large_done)))
      (local.set $next (i32.load offset=4 (call $g2w (local.get $cur))))
      (if (i32.and (i32.ge_u (local.get $cur) (local.get $base))
                   (i32.lt_u (local.get $cur) (local.get $end)))
        (then
          (if (local.get $prev_w)
            (then (i32.store offset=4 (local.get $prev_w) (local.get $next)))
            (else (global.set $heap_large_free (local.get $next)))))
        (else (local.set $prev_w (call $g2w (local.get $cur)))))
      (local.set $cur (local.get $next))
      (br $large_walk))))

  ;; Give back every retired sparse arena nothing is living in.
  ;;
  ;; A free block may not be merged with the one in the arena next door, so an
  ;; abandoned arena is dead weight: it holds guest address space the downward
  ;; reserve cursor can never walk back over and backing the commit path can
  ;; never re-use. Black & White 2's land loader grows one container by roughly
  ;; 1.5x a step -- 1, 1.4, 2.2, 3.3, 4.8, 7.1, 10.7, 16, 24, 36, 54, 81, 121 MB,
  ;; each step a HeapReAlloc that frees the step before it -- and every step got
  ;; its own sparse arena. Measured at the 191 MB step: 390 map records, the
  ;; reserve cursor 923 MB down from 0x50000000 and 315 of the backing pool's
  ;; 316 MB spent, for a container 121 MB long. The allocation failed, the game
  ;; threw std::bad_alloc and died. Handing the arenas back makes that series
  ;; cost its largest two members instead of their sum.
  ;;
  ;; "Retired" is +8 == +4: $heap_arena_free_tail sets the allocated end to the
  ;; reserved end when an instance moves off an arena, so an arena some instance
  ;; is still bump-allocating from has room left and is never a candidate. Low
  ;; arenas are excluded outright -- their address space is the direct window,
  ;; which is not the reserve cursor's to hand back.
  (func $heap_arena_release_free (result i32)
    (local $count i32) (local $i i32) (local $rec i32) (local $base i32)
    (local $end i32) (local $freed i32)
    (local.set $count (i32.atomic.load (global.get $HEAP_ARENAS)))
    (if (i32.gt_u (local.get $count) (i32.const 1024))
      (then (return (i32.const 0))))
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (local.get $count)))
      (local.set $rec (i32.add (global.get $HEAP_ARENAS)
        (i32.add (i32.const 16) (i32.mul (local.get $i) (i32.const 16)))))
      (local.set $base (i32.atomic.load (local.get $rec)))
      (local.set $end (i32.load offset=4 (local.get $rec)))
      ;; Only a free LARGE arena -- one block spanning the whole range, the
      ;; $heap_large_alloc shape -- is released. Every instance on the memory
      ;; keeps its own free lists and only ours can be purged here, so another
      ;; instance may still link into the arena; once the range is reserved
      ;; again such a link resolves against the new record. For a one-block
      ;; arena that stays decidable (the link must be the record's base with
      ;; no live bytes, which $heap_large_alloc checks); for a carved arena it
      ;; is not, so those keep their range. The software D3D9 render worker is
      ;; such an instance (test-heap-arena-cross-instance-release.js: without
      ;; this, a guest-thread release let it hand out the guest's live block).
      (if (i32.and
            (i32.and
              (i32.ge_u (local.get $base) (call $virtual_alloc_min))
              (i32.eq (i32.atomic.load offset=8 (local.get $rec)) (local.get $end)))
            (i32.and
              (i32.eqz (i32.atomic.load offset=12 (local.get $rec)))
              (i32.ne (local.get $rec) (global.get $heap_sparse_record))))
        (then
          ;; Nested, not i32.and: both operands of an and are evaluated, and
          ;; the claim must only ever be attempted on a one-block arena.
          (if (i32.eq (i32.load (call $g2w (local.get $base)))
                (i32.sub (local.get $end) (local.get $base)))
            (then
              ;; Claim before touching anything: an allocator taking the block
              ;; claims the same word from zero, so exactly one of us wins.
              (if (i32.eqz (i32.atomic.rmw.cmpxchg offset=12 (local.get $rec)
                    (i32.const 0) (global.get $HEAP_ARENA_RECYCLED)))
                (then
                  (call $heap_free_list_purge (local.get $base) (local.get $end))
                  ;; Unpublish before the backing goes: a record with a zero
                  ;; base is invisible to $heap_arena_find, so nothing can
                  ;; validate a pointer into memory on its way back to the
                  ;; pool. The base goes last, because a zero base with the
                  ;; recycled tag is what lets $heap_arena_register_once take
                  ;; the slot again.
                  (i32.atomic.store offset=8 (local.get $rec) (i32.const 0))
                  (i32.store offset=4 (local.get $rec) (i32.const 0))
                  (i32.atomic.store (local.get $rec) (i32.const 0))
                  (drop (call $virtual_map_release (local.get $base)))
                  (local.set $freed (i32.add (local.get $freed)
                    (i32.sub (local.get $end) (local.get $base))))))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (local.get $freed))

  ;; Reserve and commit SIZE bytes of sparse guest memory for an owner that is
  ;; not the heap (a host mapping, a thread stack); 0 when there is none. Out
  ;; of address space or backing, it first hands back the heap arenas nothing
  ;; lives in any more and asks once more, as the heap's own spills do.
  ;;
  ;; Without that, freed heap memory was out of reach of everything else. A
  ;; freed large block keeps its arena and backing on $heap_large_free until
  ;; pressure releases it, and only heap requests applied the pressure. Once
  ;; the large threshold dropped to 508 KB, Black & White 2 held enough freed
  ;; mid-sized blocks after loading its land that the software D3D9 backend's
  ;; guest_map_alloc failed ("native allocation failed") and the world froze.
  (func $virtual_alloc_committed (param $size i32) (result i32)
    (local $guest i32) (local $retried i32)
    (if (i32.or (global.get $hx_control) (i32.or (global.get $hx_retired) (i64.ne (global.get $hx_ticket) (i64.const 0))))
      (then (return (call $virtual_alloc_committed_participating (local.get $size)))))
    (loop $again
      (local.set $guest (call $virtual_reserve_down (local.get $size)))
      (if (local.get $guest)
        (then
          (if (call $virtual_map_commit (local.get $guest) (local.get $size))
            (then (return (local.get $guest))))
          (drop (call $virtual_map_release (local.get $guest)))))
      (if (i32.eqz (local.get $retried))
        (then
          (local.set $retried (i32.const 1))
          (br_if $again (i32.ne (call $heap_arena_release_free) (i32.const 0))))))
    (i32.const 0))

  ;; Retire the unused tail of an instance-owned arena after a replacement
  ;; arena has been successfully registered. It was reserved exclusively for
  ;; this instance, but never published as allocated, so first give it a valid
  ;; block header and extend the authoritative allocated extent. Normal free
  ;; validation then transfers it to this instance's private free list.
  ;; A sub-minimum tail cannot hold a free block and remains padding.
  (func $heap_arena_free_tail (param $ptr i32) (param $end i32) (param $record i32)
    (local $size i32)
    (if (i32.or (i32.eqz (local.get $ptr)) (i32.eqz (local.get $record)))
      (then (return)))
    (if (i32.gt_u (local.get $ptr) (local.get $end)) (then (return)))
    (local.set $size (i32.sub (local.get $end) (local.get $ptr)))
    (if (i32.or (i32.lt_u (local.get $size) (i32.const 16))
      (i32.ne (i32.and (local.get $size) (i32.const 7)) (i32.const 0))) (then (return)))
    ;; Reject stale or already-published tuples, including repeated retirement.
    (if (i32.or (i32.eqz (i32.atomic.load (local.get $record)))
      (i32.lt_u (local.get $ptr) (i32.atomic.load (local.get $record)))) (then (return)))
    (if (i32.ne (i32.atomic.load offset=8 (local.get $record)) (local.get $ptr)) (then (return)))
    (if (i32.ne (i32.load offset=4 (local.get $record)) (local.get $end)) (then (return)))
    (i32.store (call $g2w (local.get $ptr)) (local.get $size))
    (i32.atomic.store offset=8 (local.get $record) (local.get $end))
    ;; The tail was never handed out, so charge it before freeing it: the live
    ;; count is allocations minus frees, and an unmatched decrement would take
    ;; the arena below zero and keep it out of $heap_arena_release_free forever.
    (call $heap_arena_charge (local.get $record) (local.get $size))
    (call $heap_free (i32.add (local.get $ptr) (i32.const 4))))

  ;; Reserve this instance's next private chunk of the low guest heap window.
  ;; The cursor is shared; the arena handed back is exclusively ours, so the
  ;; per-allocation fast path in $heap_alloc needs no synchronization at all.
  ;;
  ;; The reservation is a compare-and-swap loop, so two instances allocating at
  ;; the same instant get different chunks rather than the same one. No lock: one
  ;; word, one CAS, and nothing to release on the early-return paths below.
  (func $heap_low_reserve (param $need i32) (result i32)
    (local $state i32) (local $cursor i32) (local $chunk i32) (local $seed i32)
    (local $record i32)
    (local.set $state (global.get $HEAP_SHARED))
    (block $reserved (loop $retry
      (local.set $cursor (i32.atomic.load (local.get $state)))
      ;; Seed the process cursor on first use. $heap_init does this at PE load;
      ;; harnesses that drive the exports without an image never get there, so
      ;; fall back to the default heap base rather than failing every allocation.
      ;; Seeding by CAS means the loser adopts the winner's base instead of
      ;; overwriting it — two instances can disagree about what "no image" means.
      (if (i32.eqz (local.get $cursor))
        (then
          (local.set $seed
            (select (global.get $heap_base) (global.get $HEAP_DEFAULT_BASE)
              (i32.ne (global.get $heap_base) (i32.const 0))))
          (if (i32.eqz
                (i32.atomic.rmw.cmpxchg (local.get $state) (i32.const 0) (local.get $seed)))
            (then (i32.store (i32.add (local.get $state) (i32.const 4)) (local.get $seed))))
          (if (i32.eqz (global.get $heap_base))
            (then (global.set $heap_base
              (i32.load (i32.add (local.get $state) (i32.const 4))))))
          (br $retry)))
      ;; One chunk must satisfy this allocation outright, so an oversized request
      ;; takes an oversized chunk rather than failing against a 1MB granule.
      (local.set $chunk (global.get $HEAP_ARENA_CHUNK))
      (if (i32.gt_u (local.get $need) (local.get $chunk))
        (then (local.set $chunk
          (i32.and (i32.add (local.get $need) (i32.const 0xFFF)) (i32.const 0xFFFFF000)))))
      ;; Overflow, and the end of the low heap's own region — either way the
      ;; caller spills to the sparse high arena instead. This used to stop at
      ;; $PAGE_INDEX_ARENA, i.e. at whatever the map happened to put next, which
      ;; is how an AoE2 campaign heap once grew into the page indexes and turned
      ;; valid block entries into zero. The extent is declared now
      ;; (src/00-regions.wat), so the bound is the region's end and the two
      ;; cannot drift apart no matter where the allocator puts either one.
      ;; Compare in guest space against the known low-region boundary. Resolving
      ;; an arbitrary request endpoint with g2w can return the unmapped sentinel,
      ;; which is numerically below this region and would admit oversized chunks.
      (if (i32.lt_u (i32.add (local.get $cursor) (local.get $chunk)) (local.get $cursor))
        (then (return (i32.const 0))))
      ;; The window is not contiguous. Between the end of GUEST_BASE and the
      ;; start of GUEST_HEAP_BASE the allocator places emulator-private regions
      ;; (MM_TIMER_TABLE, CS_RING, CLIENT_RECT, ...), and $g2w's direct window
      ;; maps those guest addresses straight onto them. An arena reaching into
      ;; that band hands the guest emulator state as heap: Moorhuhn 2 blitted
      ;; sprites over MM_TIMER_TABLE and DispatchMessage then called a pixel.
      ;; Move the shared cursor past the band and recompute.
      (if (i32.and
            (i32.lt_u (local.get $cursor)
              (call $w2g (global.get $GUEST_HEAP_BASE)))
            (i32.gt_u (i32.add (local.get $cursor) (local.get $chunk))
              (call $w2g (region.end $GUEST_BASE))))
        (then
          (drop (i32.atomic.rmw.cmpxchg (local.get $state) (local.get $cursor)
            (call $w2g (global.get $GUEST_HEAP_BASE))))
          (br $retry)))
      (if (i32.gt_u
            (i32.add (local.get $cursor) (local.get $chunk))
            (call $w2g (region.end $GUEST_HEAP_BASE)))
        (then (return (i32.const 0))))
      ;; Claim it, or lose the race and recompute against the winner's cursor.
      (br_if $reserved
        (i32.eq (local.get $cursor)
          (i32.atomic.rmw.cmpxchg (local.get $state) (local.get $cursor)
            (i32.add (local.get $cursor) (local.get $chunk)))))
      (br $retry)))
    (local.set $record (call $heap_arena_register
      (local.get $cursor) (i32.add (local.get $cursor) (local.get $chunk))))
    (if (i32.eqz (local.get $record))
      (then (return (i32.const 0))))
    (call $heap_arena_free_tail (global.get $heap_ptr) (global.get $heap_end)
      (global.get $heap_arena_record))
    (global.set $heap_arena_record (local.get $record))
    (global.set $heap_ptr (local.get $cursor))
    (global.set $heap_end (i32.add (local.get $cursor) (local.get $chunk)))
    (local.get $cursor))

  ;; Remove an exact sparse mapping on VirtualFree(..., MEM_RELEASE). Compact
  ;; the live prefix so g2w's linear scan and MAX_VIRTUAL_MAPS bound keep their
  ;; existing representation. A top release rewinds the bump cursor. Other
  ;; releases recover their map slot immediately and leave a physical gap;
  ;; virtual_map_commit_locked prefers the smallest fitting released gap.
  (func $virtual_map_release (param $guest i32) (result i32)
    (local $result i32)
    (if (i32.eqz (call $publication_map_lock_acquire)) (then (return (i32.const 0))))
    (local.set $result (call $virtual_map_release_locked (local.get $guest)))
    (call $lock_release (global.get $LOCK_VIRTUAL_MAP))
    (local.get $result))

  ;; MEM_RELEASE names a base and no size, so the chunks a split commit placed
  ;; on separate extents have to be found from the base: each one begins where
  ;; the previous ended and carries the continuation flag. Releasing only the
  ;; first would leak the rest of the allocation on every level reload.
  (func $virtual_map_release_locked (param $guest i32) (result i32)
    (local $participation i32) (local $answer i32)
    (if (i32.eqz (call $virtual_map_publication_valid)) (then (return (i32.const 0))))
    (local.set $participation (call $hx_publication_enter))
    (if (i32.eqz (local.get $participation)) (then (return (i32.const 0))))
    (if (i32.eqz (call $virtual_map_publication_valid)) (then
      (call $hx_publication_leave (local.get $participation)) (return (i32.const 0))))
    (local.set $answer (call $virtual_map_release_locked_admitted (local.get $guest)))
    (call $hx_publication_leave (local.get $participation))

    (local.get $answer))

  (func $virtual_map_release_locked_admitted (param $guest i32) (result i32)
    (local $rec i32) (local $size i32) (local $i i32) (local $end i32) (local $base i32)
    ;; Preflight the complete reservation or continuation chain before even
    ;; diagnostic marking or reserve ownership changes. release_one is also
    ;; guarded for its other callers, but cannot make a multi-island release
    ;; atomic after an earlier island was already removed.
    (if (call $virtual_map_lease_busy_admitted (i32.const 0) (i32.const -1)) (then
    (block $span_found (loop $span_reserves
      (br_if $span_found (i32.ge_u (local.get $i) (i32.load offset=16 (global.get $VIRTUAL_MAP_STATE))))
      (local.set $rec (i32.add (global.get $VIRTUAL_RESERVE_TABLE) (i32.shl (local.get $i) (i32.const 3))))
      (if (i32.eq (i32.and (i32.load (local.get $rec)) (i32.const -4096)) (local.get $guest))
        (then (local.set $end (i32.add (local.get $guest) (i32.load offset=4 (local.get $rec)))) (br $span_found)))
      (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $span_reserves)))
    (if (i32.eqz (local.get $end))
      (then
        (local.set $end (local.get $guest))
        (local.set $rec (call $virtual_map_find_record (local.get $end)))
        (block $span_done (loop $span_chain
          (br_if $span_done (i32.eqz (local.get $rec)))
          (local.set $end (i32.add (local.get $end) (i32.load offset=4 (local.get $rec))))
          (local.set $rec (call $virtual_map_find_record (local.get $end)))
          (br_if $span_done (i32.eqz (local.get $rec)))
          (br_if $span_done (i32.eqz (i32.and (i32.load offset=12 (local.get $rec)) (i32.const 0x80000000))))
          (br $span_chain)))))
    (if (call $virtual_map_lease_mutation_busy_admitted (local.get $guest) (i32.sub (local.get $end) (local.get $guest)))
      (then (return (i32.const 0))))
    (local.set $i (i32.const 0)) (local.set $end (i32.const 0))))
    ;; DIAGNOSTIC ONLY, off by default. When a guest reads through a pointer
    ;; into a region it has already released, the read returns 0 here and its
    ;; own luck on real Windows -- where the freed page may still hold the old
    ;; bytes, or the page may not be freed at all because a different heap
    ;; layout left something live in it -- is not reproduced. Turning this on
    ;; makes small releases leak instead, which answers "is that use-after-free
    ;; the only thing in the way" without guessing. It is never a fix: it hands
    ;; the guest memory it has given back.
    (if (i32.or (global.get $virtual_leak_small_releases)
                (global.get $virtual_leak_this_call))
      (then
        (local.set $rec (call $virtual_map_find_record (local.get $guest)))
        (if (local.get $rec)
          (then (if (i32.or (global.get $virtual_leak_this_call)
                      (i32.le_u (i32.load offset=4 (local.get $rec))
                        (global.get $virtual_leak_small_releases)))
            (then
              ;; Mark it logically released. Storm frees a page and commits the
              ;; same base again three instructions later, and Windows hands
              ;; back ZERO-FILLED pages there; a leaked record would otherwise
              ;; be re-committed with its old contents intact, which corrupts
              ;; the next object built in it. The commit path zeroes and clears
              ;; this bit, so the leak only affects reads through pointers the
              ;; guest should no longer be holding.
              (i32.store offset=12 (local.get $rec)
                (i32.or (i32.load offset=12 (local.get $rec))
                  (i32.const 0x40000000)))
              (global.set $virtual_leak_hits
                (i32.add (global.get $virtual_leak_hits) (i32.const 1)))
              (return (i32.const 1))))))))
    ;; A reservation can have disjoint committed islands, including no record
    ;; at its base. Retire all its mappings before forgetting ownership.
    (block $found (loop $reserves
      (br_if $found (i32.ge_u (local.get $i)
        (i32.load offset=16 (global.get $VIRTUAL_MAP_STATE))))
      (local.set $rec (i32.add (global.get $VIRTUAL_RESERVE_TABLE)
        (i32.shl (local.get $i) (i32.const 3))))
      (if (i32.eq (i32.and (i32.load (local.get $rec)) (i32.const -4096))
            (local.get $guest))
        (then
          (local.set $end (i32.add (local.get $guest) (i32.load offset=4 (local.get $rec))))
          (br $found)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $reserves)))
    (if (local.get $end)
      (then
        (local.set $i (i32.const 0))
        (block $done (loop $islands
          (br_if $done (i32.ge_u (local.get $i)
            (i32.load (global.get $VIRTUAL_MAP_STATE))))
          (local.set $rec (i32.add (global.get $VIRTUAL_MAP_TABLE)
            (i32.shl (local.get $i) (i32.const 4))))
          (local.set $base (i32.load (local.get $rec)))
          (if (i32.and (i32.ge_u (local.get $base) (local.get $guest))
                (i32.lt_u (local.get $base) (local.get $end)))
            (then (if (i32.eqz (call $virtual_map_release_one_admitted (local.get $base))) (then (return (i32.const 0)))))
            (else (local.set $i (i32.add (local.get $i) (i32.const 1)))))
          (br $islands)))
        (call $virtual_reserve_forget_locked (local.get $guest))
        (call $virtual_reserve_reclaim_locked)
        (return (i32.const 1))))
    ;; A reservation the guest never committed has no record at all, so its
    ;; release has to be handled before the record lookup gives up -- otherwise
    ;; its entry sits in the reserve table forever and pins the reclaim floor.
    (local.set $rec (call $virtual_map_find_record (local.get $guest)))
    (if (i32.eqz (local.get $rec))
      (then
        (return (i32.const 0))))
    (local.set $size (i32.load offset=4 (local.get $rec)))
    (if (i32.eqz (call $virtual_map_release_one_admitted (local.get $guest)))
      (then (return (i32.const 0))))
    (block $done (loop $chain
      (local.set $guest (i32.add (local.get $guest) (local.get $size)))
      (local.set $rec (call $virtual_map_find_record (local.get $guest)))
      (br_if $done (i32.eqz (local.get $rec)))
      (br_if $done (i32.eqz
        (i32.and (i32.load offset=12 (local.get $rec)) (i32.const 0x80000000))))
      (local.set $size (i32.load offset=4 (local.get $rec)))
      (if (i32.eqz (call $virtual_map_release_one_admitted (local.get $guest))) (then (return (i32.const 0))))
      (br $chain)))
    (i32.const 1))

  (func $virtual_map_release_one (param $guest i32) (result i32)
    (local $participation i32) (local $answer i32)
    (if (i32.eqz (call $virtual_map_publication_valid)) (then (return (i32.const 0))))
    (local.set $participation (call $hx_publication_enter))
    (if (i32.eqz (local.get $participation)) (then (return (i32.const 0))))
    (if (i32.eqz (call $virtual_map_publication_valid)) (then
      (call $hx_publication_leave (local.get $participation)) (return (i32.const 0))))
    (local.set $answer (call $virtual_map_release_one_admitted (local.get $guest)))
    (call $hx_publication_leave (local.get $participation))

    (local.get $answer))

  (func $virtual_map_release_one_admitted (param $guest i32) (result i32)
    (local $count i32) (local $i i32) (local $rec i32) (local $last i32)
    (local $last_rec i32) (local $size i32) (local $backing i32)
    (local $backing_ptr i32)
    (local.set $count (i32.load (global.get $VIRTUAL_MAP_STATE)))
    (local.set $i (i32.const 0))
    (block $not_found (loop $scan
      (br_if $not_found (i32.ge_u (local.get $i) (local.get $count)))
      (local.set $rec
        (i32.add (global.get $VIRTUAL_MAP_TABLE)
          (i32.shl (local.get $i) (i32.const 4))))
      (if (i32.eq (i32.load (local.get $rec)) (local.get $guest))
        (then
          (local.set $size (i32.load (i32.add (local.get $rec) (i32.const 4))))
          (local.set $backing (i32.load (i32.add (local.get $rec) (i32.const 8))))
          (if (call $virtual_map_lease_busy_admitted (local.get $guest) (local.get $size))
            (then (return (i32.const 0))))
          ;; Retire translations before the record disappears or its
          ;; backing becomes reusable. Page-table readers then see either the
          ;; old valid PTE or an unmapped page, never a recycled alias.
          (if (i32.eqz (call $guest_page_clear_range_admitted (local.get $guest) (local.get $size))) (then (return (i32.const 0))))
          (local.set $backing_ptr
            (i32.load (i32.add (global.get $VIRTUAL_MAP_STATE) (i32.const 4))))
          (if (i32.eq
                (i32.add (local.get $backing) (local.get $size))
                (local.get $backing_ptr))
            (then
              ;; The top extent: the bump cursor takes it back, and any free
              ;; extent that now sits at or above the rewound mark is
              ;; wilderness again rather than a listed hole.
              (i32.store (i32.add (global.get $VIRTUAL_MAP_STATE) (i32.const 4))
                (local.get $backing))
              (call $virtual_hole_trim (local.get $backing)))
            ;; Not the top extent, so this release punches a hole the bump
            ;; cursor cannot recover. It goes on the free list, where the next
            ;; commit's best-fit finds it in one pass over the holes instead of
            ;; re-deriving every gap from the record table.
            (else
              (call $virtual_hole_add (local.get $backing) (local.get $size))))
          (local.set $last (i32.sub (local.get $count) (i32.const 1)))
          (local.set $last_rec
            (i32.add (global.get $VIRTUAL_MAP_TABLE)
              (i32.shl (local.get $last) (i32.const 4))))
          (if (i32.ne (local.get $i) (local.get $last))
            (then
              (i32.store (local.get $rec) (i32.load (local.get $last_rec)))
              (i32.store offset=4 (local.get $rec) (i32.load offset=4 (local.get $last_rec)))
              (i32.store offset=8 (local.get $rec) (i32.load offset=8 (local.get $last_rec)))
              (i32.store offset=12 (local.get $rec) (i32.load offset=12 (local.get $last_rec)))))
          (i32.store (local.get $last_rec) (i32.const 0))
          (i32.store offset=4 (local.get $last_rec) (i32.const 0))
          (i32.store offset=8 (local.get $last_rec) (i32.const 0))
          (i32.store offset=12 (local.get $last_rec) (i32.const 0))
          (i32.store (global.get $VIRTUAL_MAP_STATE) (local.get $last))
          ;; An empty table owns no backing at all, so the whole pool is
          ;; wilderness again: rewind the bump cursor and forget every listed
          ;; extent, whatever the two had drifted to. Without this a teardown
          ;; leaves the pool looking as fragmented as its busiest moment.
          (if (i32.eqz (local.get $last))
            (then
              (i32.store offset=4 (global.get $VIRTUAL_MAP_STATE)
                (global.get $VIRTUAL_BACKING_BASE))
              (call $virtual_hole_set_count (i32.const 0))))
          (call $virtual_reserve_reclaim_locked)
          (return (i32.const 1))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (i32.const 0))

  ;; Apply VirtualProtect only when the page-rounded range lies wholly inside
  ;; one committed sparse map. Hold the map lock across both PTE passes so a
  ;; concurrent release cannot turn an all-or-nothing update into a partial one.
  ;; Return -1 on failure, otherwise the first page's previous PAGE_* value.
  (func $virtual_map_protect
      (param $guest i32) (param $size i32) (param $protect i32) (result i32)
    (local $page_base i32) (local $raw_end i32) (local $page_end i32)
    (local $count i32) (local $i i32) (local $rec i32)
    (local $map_base i32) (local $map_size i32) (local $old i32)
    (local.set $old (i32.const -1))
    (local.set $page_base
      (i32.and (local.get $guest) (i32.const 0xFFFFF000)))
    (local.set $raw_end (i32.add (local.get $guest) (local.get $size)))
    (if (i32.or
          (i32.le_u (local.get $raw_end) (local.get $guest))
          (i32.gt_u (local.get $raw_end) (i32.const 0xFFFFF000)))
      (then (return (local.get $old))))
    (local.set $page_end
      (i32.and (i32.add (local.get $raw_end) (i32.const 0xFFF))
        (i32.const 0xFFFFF000)))
    (if (i32.eqz (call $publication_map_lock_acquire)) (then (return (i32.const -1))))
    (local.set $count (i32.atomic.load (global.get $VIRTUAL_MAP_STATE)))
    (local.set $i (i32.const 0))
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (local.get $count)))
      (local.set $rec
        (i32.add (global.get $VIRTUAL_MAP_TABLE)
          (i32.shl (local.get $i) (i32.const 4))))
      (local.set $map_base (i32.load (local.get $rec)))
      (local.set $map_size (i32.load (i32.add (local.get $rec) (i32.const 4))))
      (if (i32.and
            (i32.ge_u (local.get $page_base) (local.get $map_base))
            (i32.le_u (local.get $page_end)
              (i32.add (local.get $map_base) (local.get $map_size))))
        (then
          (local.set $old (call $guest_page_protect_range
            (local.get $guest) (local.get $size) (local.get $protect)))
          (br $done)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (call $lock_release (global.get $LOCK_VIRTUAL_MAP))
    (local.get $old))

  ;; A block of $HEAP_LARGE bytes or more gets a sparse arena of its own, the
  ;; way the Windows heap hands a large request straight to VirtualAlloc. When
  ;; it is freed, $heap_free_impl puts it on $heap_large_free, which only this
  ;; function reads; $heap_arena_release_free hands it back under pressure.
  ;;
  ;; Without this a large scratch block was one ordinary free-list entry once
  ;; freed: the next small allocations carved their bytes off its front, it was
  ;; then a few KB too short for the next large request, and that request
  ;; reserved and committed a fresh range. Alien Shooter allocates and frees one
  ;; 48 MB decode buffer per sprite pack with a few small allocations in
  ;; between, and spent the whole 316 MB backing pool on six of them while
  ;; holding under 3 MB live; every later pack load failed.
  ;;
  ;; The threshold is the Windows heap's VirtualMemoryThreshold (0xFE00
  ;; paragraphs, 508 KB), not a round 1 MB: Battlezone's demo repaints its
  ;; 640x480 ad screen from a 921,608-byte buffer every idle pass while leaking
  ;; a 1072-byte BITMAPINFO, and below 1 MB each leak was carved from the last
  ;; freed buffer, so every pass took a fresh 900 KB until the menu background
  ;; could not be allocated.
  ;;
  ;; The arena is registered fully allocated and retired (+8 == +4), so no
  ;; instance bump-allocates from it and nothing else is ever placed in it.
  ;; Returns the block header's guest address, or 0 to fall back to the normal
  ;; path.
  (global $HEAP_LARGE i32 (i32.const 0x0007F000))
  ;; Freed large blocks, linked through +4 like $free_list. Per instance, and
  ;; read only here, so a small request can never carve one up.
  (global $heap_large_free (mut i32) (i32.const 0))
  (func $heap_large_alloc (param $need i32) (result i32)
    (local $chunk i32) (local $base i32) (local $record i32)
    (local $cur i32) (local $prev_w i32) (local $size i32) (local $steps i32)
    (local $best i32) (local $best_size i32) (local $best_prev_w i32)
    (local.set $chunk
      (i32.and (i32.add (local.get $need) (i32.const 0xFFF)) (i32.const 0xFFFFF000)))
    (if (i32.lt_u (local.get $chunk) (local.get $need)) (then (return (i32.const 0))))
    ;; Best fit among freed large blocks, wasting at most half the request: a
    ;; 48 MB scratch buffer freed and asked for again gets the same arena back,
    ;; with the same address space and backing.
    (local.set $cur (global.get $heap_large_free))
    (block $scanned (loop $scan
      (br_if $scanned (i32.eqz (local.get $cur)))
      (br_if $scanned (i32.gt_u (local.get $steps) (i32.const 1024)))
      (local.set $steps (i32.add (local.get $steps) (i32.const 1)))
      ;; An unmappable link (its arena was released) ends the list there. So
      ;; does one that maps but is not a free large block any more: another
      ;; instance may have released this arena (only its OWN lists are purged)
      ;; and the range been reserved again, and the stale link then resolves
      ;; against the new record. A free large block is exactly its arena's
      ;; base with no live bytes; anything else is someone else's memory.
      (local.set $record (call $heap_arena_find (local.get $cur)))
      (if (i32.or (i32.eqz (local.get $record))
            (i32.or
              (i32.ne (i32.atomic.load (local.get $record)) (local.get $cur))
              (i32.ne (i32.atomic.load offset=12 (local.get $record)) (i32.const 0))))
        (then
          (if (local.get $prev_w)
            (then (i32.store offset=4 (local.get $prev_w) (i32.const 0)))
            (else (global.set $heap_large_free (i32.const 0))))
          (br $scanned)))
      (local.set $size (i32.load (call $g2w (local.get $cur))))
      (if (i32.and
            (i32.ge_u (local.get $size) (local.get $chunk))
            (i32.and
              (i32.le_u (local.get $size)
                (i32.add (local.get $chunk) (i32.shr_u (local.get $chunk) (i32.const 1))))
              (i32.or (i32.eqz (local.get $best))
                (i32.lt_u (local.get $size) (local.get $best_size)))))
        (then
          (local.set $best (local.get $cur))
          (local.set $best_size (local.get $size))
          (local.set $best_prev_w (local.get $prev_w))))
      (local.set $prev_w (call $g2w (local.get $cur)))
      (local.set $cur (i32.load offset=4 (local.get $prev_w)))
      (br $scan)))
    (if (local.get $best)
      (then
        (if (local.get $best_prev_w)
          (then (i32.store offset=4 (local.get $best_prev_w)
            (i32.load offset=4 (call $g2w (local.get $best)))))
          (else (global.set $heap_large_free
            (i32.load offset=4 (call $g2w (local.get $best))))))
        ;; Take it by claiming the arena's live word from zero. A releaser
        ;; claims the same word (0 -> $HEAP_ARENA_RECYCLED) before it unmaps
        ;; anything, so exactly one of us wins; a lost race just means the
        ;; block is gone, and a fresh arena serves the request.
        ;; Nested, not i32.and: the claim must not run against record 0.
        (local.set $record (call $heap_arena_find (local.get $best)))
        (if (local.get $record)
          (then
            (if (i32.eqz (i32.atomic.rmw.cmpxchg offset=12 (local.get $record)
                  (i32.const 0) (local.get $best_size)))
              (then
                ;; Fresh pages, as a Windows VirtualAlloc-backed block would be.
                (call $guest_memset (i32.add (local.get $best) (i32.const 4)) (i32.const 0)
                  (i32.sub (local.get $best_size) (i32.const 4)))
                (return (local.get $best))))))))
    (local.set $base (call $virtual_reserve_down (local.get $chunk)))
    (if (i32.eqz (local.get $base))
      (then
        (if (call $heap_arena_release_free)
          (then (local.set $base (call $virtual_reserve_down (local.get $chunk)))))))
    (if (i32.eqz (local.get $base)) (then (return (i32.const 0))))
    (if (i32.eqz (call $virtual_map_commit (local.get $base) (local.get $chunk)))
      (then
        (drop (call $heap_arena_release_free))
        (if (i32.eqz (call $virtual_map_commit (local.get $base) (local.get $chunk)))
          (then (return (i32.const 0))))))
    (local.set $record (call $heap_arena_register
      (local.get $base) (i32.add (local.get $base) (local.get $chunk))))
    (if (i32.eqz (local.get $record))
      (then (drop (call $virtual_map_release (local.get $base))) (return (i32.const 0))))
    ;; One block spans the whole arena; its header records the arena's size.
    (i32.store (call $g2w (local.get $base)) (local.get $chunk))
    (call $heap_arena_charge (local.get $record) (local.get $chunk))
    (i32.atomic.store offset=8 (local.get $record) (i32.add (local.get $base) (local.get $chunk)))
    (local.get $base))

  ;; Rewind only our current empty sparse bump arena, and only when every
  ;; carved header belongs to our private lists. Zero live bytes alone is NOT
  ;; ownership: a peer may have freed one of our blocks onto its own list.
  ;; Releasing/re-registering a carved range would leave such a peer's links
  ;; resolving against new allocations. Keep the map/record and reject missing
  ;; ownership instead. This runs only on a bump miss, not on every free.
  (func $heap_sparse_rewind (param $need i32)
    (local $rec i32) (local $base i32) (local $high i32) (local $end i32)
    (local $cur i32) (local $header i32) (local $size i32)
    (local $entries i32) (local $headers i32) (local $steps i32)
    (local $frontier i32) (local $reverse_complete i32)
    (local.set $rec (global.get $heap_sparse_record))
    (if (i32.eqz (local.get $rec)) (then (return)))
    (local.set $base (i32.atomic.load (local.get $rec)))
    (local.set $high (global.get $heap_sparse_ptr))
    (local.set $end (global.get $heap_sparse_end))
    (if (i32.or (i32.lt_u (local.get $base) (call $virtual_alloc_min))
      (i32.or (i32.le_u (local.get $high) (local.get $base))
        (i32.gt_u (local.get $high) (local.get $end)))) (then (return)))
    (if (i32.or
      (i32.ne (i32.atomic.load offset=8 (local.get $rec)) (local.get $high))
      (i32.ne (i32.load offset=4 (local.get $rec)) (local.get $end))) (then (return)))
    (if (i32.or (i32.ne (i32.atomic.load offset=12 (local.get $rec)) (i32.const 0))
      (i32.gt_u (local.get $need) (i32.sub (local.get $end) (local.get $base)))) (then (return)))
    ;; Whole-block arenas use the existing atomic large-block claim/release
    ;; path. A carved first header cannot satisfy that release predicate while
    ;; this instance proves its private ownership below.
    (if (i32.eq (i32.load (call $g2w (local.get $base)))
      (i32.sub (local.get $end) (local.get $base))) (then (return)))
    (call $heap_bins_flush)
    (local.set $frontier (local.get $high))
    (local.set $reverse_complete (i32.const 1))
    ;; Preflight the entire chain, including its termination, before purge.
    ;; Count this arena's entries so no extra interior link survives the proof.
    (local.set $cur (global.get $free_list))
    (block $listed (loop $list
      (br_if $listed (i32.eqz (local.get $cur)))
      (local.set $steps (i32.add (local.get $steps) (i32.const 1)))
      (if (i32.gt_u (local.get $steps) (i32.const 65536)) (then (return)))
      (if (i32.eqz (call $heap_arena_find (local.get $cur))) (then (return)))
      (local.set $size (i32.load (call $g2w (local.get $cur))))
      (if (call $heap_block_bad (local.get $cur) (local.get $size)) (then (return)))
      (if (i32.and (i32.ge_u (local.get $cur) (local.get $base))
        (i32.lt_u (local.get $cur) (local.get $high)))
        (then
          (local.set $entries (i32.add (local.get $entries) (i32.const 1)))
          ;; Ascending bump allocations freed in allocation order produce a
          ;; descending chain. Its contiguous partition proves every boundary
          ;; in one pass, without a list search per header. Any gap, overlap,
          ;; extra interior link or different order keeps the general proof.
          (if (i32.ne (i32.add (local.get $cur) (local.get $size))
                (local.get $frontier))
            (then (local.set $reverse_complete (i32.const 0))))
          (local.set $frontier (local.get $cur))))
      (local.set $cur (i32.load offset=4 (call $g2w (local.get $cur))))
      (br $list)))
    ;; Walk actual allocation boundaries, not just the sum of free sizes.
    ;; Every header must be found on this instance's validated chain. Bound
    ;; the combined search; a costly/incomplete proof simply keeps the arena.
    (block $ownership_proved
    (br_if $ownership_proved (i32.and (local.get $reverse_complete)
      (i32.eq (local.get $frontier) (local.get $base))))
    (local.set $header (local.get $base))
    (block $covered (loop $blocks
      (br_if $covered (i32.eq (local.get $header) (local.get $high)))
      (if (i32.gt_u (local.get $header) (local.get $high)) (then (return)))
      (local.set $size (i32.load (call $g2w (local.get $header))))
      (if (call $heap_block_bad (local.get $header) (local.get $size)) (then (return)))
      (local.set $cur (global.get $free_list))
      (block $found (loop $find
        (if (i32.eqz (local.get $cur)) (then (return)))
        (local.set $steps (i32.add (local.get $steps) (i32.const 1)))
        (if (i32.gt_u (local.get $steps) (i32.const 1000000)) (then (return)))
        (br_if $found (i32.eq (local.get $cur) (local.get $header)))
        (if (i32.eqz (call $heap_arena_find (local.get $cur))) (then (return)))
        (local.set $cur (i32.load offset=4 (call $g2w (local.get $cur))))
        (br $find)))
      (local.set $headers (i32.add (local.get $headers) (i32.const 1)))
      (local.set $header (i32.add (local.get $header) (local.get $size)))
      (br $blocks)))
    (if (i32.ne (local.get $headers) (local.get $entries)) (then (return))))
    ;; No peer owns a link and no allocation is live. Remove our links before
    ;; erasing headers; keep fresh-bump zero semantics across non-affine maps.
    (call $heap_free_list_purge (local.get $base) (local.get $end))
    (call $guest_memset (local.get $base) (i32.const 0)
      (i32.sub (local.get $high) (local.get $base)))
    (i32.atomic.store offset=8 (local.get $rec) (local.get $base))
    (global.set $heap_sparse_ptr (local.get $base)))

  ;; HeapAlloc starts in the low direct guest window for compatibility, then
  ;; spills to sparse high guest chunks when that window reaches emulator-private
  ;; memory. This keeps Windows heap pointers valid without moving code caches.
  (func $heap_sparse_alloc (param $need i32) (result i32)
    (local $chunk i32) (local $new_top i32) (local $ptr i32) (local $record i32)
    (if (i32.gt_u (i32.add (global.get $heap_sparse_ptr) (local.get $need))
          (global.get $heap_sparse_end))
      (then (call $heap_sparse_rewind (local.get $need))))
    (if (i32.or
          (i32.eqz (global.get $heap_sparse_ptr))
          (i32.gt_u
            (i32.add (global.get $heap_sparse_ptr) (local.get $need))
            (global.get $heap_sparse_end)))
      (then
        (local.set $chunk
          (i32.and
            (i32.add (local.get $need) (i32.const 0xFFF))
            (i32.const 0xFFFFF000)))
        (if (i32.lt_u (local.get $chunk) (i32.const 0x00100000))
          (then (local.set $chunk (i32.const 0x00100000))))
        (local.set $chunk
          (i32.and
            (i32.add (local.get $chunk) (i32.const 0xFFFF))
            (i32.const 0xFFFF0000)))
        ;; Out of address space, or out of backing: before either becomes the
        ;; guest's problem, hand back the arenas nothing lives in any more and
        ;; ask once more. This is the only caller, because the scan walks every
        ;; arena and this instance's whole free list — affordable when the
        ;; alternative is returning NULL, not on every spill.
        (local.set $new_top (call $virtual_reserve_down (local.get $chunk)))
        (if (i32.eqz (local.get $new_top))
          (then
            (if (call $heap_arena_release_free)
              (then (local.set $new_top (call $virtual_reserve_down (local.get $chunk)))))))
        (if (i32.eqz (local.get $new_top))
          (then
            (call $host_heap_oom_trace (local.get $chunk) (i32.const 2) (i32.const 0) (i32.const 0))
            (return (i32.const 0))))
        (if (i32.eqz (call $virtual_map_commit (local.get $new_top) (local.get $chunk)))
          (then
            (if (i32.eqz (call $heap_arena_release_free))
              (then
                (drop (call $virtual_map_release (local.get $new_top)))
                (call $host_heap_oom_trace (local.get $chunk) (i32.const 3) (i32.const 0) (i32.const 0))
                (return (i32.const 0))))
            (if (i32.eqz (call $virtual_map_commit (local.get $new_top) (local.get $chunk)))
              (then
                (drop (call $virtual_map_release (local.get $new_top)))
                (call $host_heap_oom_trace (local.get $chunk) (i32.const 3) (i32.const 0) (i32.const 0))
                (return (i32.const 0))))))
        (local.set $record (call $heap_arena_register
          (local.get $new_top) (i32.add (local.get $new_top) (local.get $chunk))))
        (if (i32.eqz (local.get $record))
          (then
            (drop (call $virtual_map_release (local.get $new_top)))
            (call $host_heap_oom_trace (local.get $chunk) (i32.const 4) (i32.const 0) (i32.const 0))
            (return (i32.const 0))))
        (call $heap_arena_free_tail (global.get $heap_sparse_ptr) (global.get $heap_sparse_end)
          (global.get $heap_sparse_record))
        (global.set $heap_sparse_record (local.get $record))
        (global.set $heap_sparse_ptr (local.get $new_top))
        (global.set $heap_sparse_end (i32.add (local.get $new_top) (local.get $chunk)))))
    (local.set $ptr (global.get $heap_sparse_ptr))
    (global.set $heap_sparse_ptr (i32.add (global.get $heap_sparse_ptr) (local.get $need)))
    (i32.store (call $g2w (local.get $ptr)) (local.get $need))
    (call $heap_arena_charge (global.get $heap_sparse_record) (local.get $need))
    (i32.atomic.store offset=8 (global.get $heap_sparse_record) (global.get $heap_sparse_ptr))
    (local.get $ptr))

  ;; Is this free-list entry's own header self-consistent? Same extent rules
  ;; $heap_free applies before linking a block, re-checked at allocation time
  ;; because a guest that overruns a live block rewrites the header of the free
  ;; block behind it after the link happened. Returns 1 for "do not serve this".
  (func $heap_block_bad (param $cur i32) (param $bsz i32) (result i32)
    (local $end i32) (local $rec i32)
    ;; Header must be an aligned allocation extent, never smaller than a block.
    (if (i32.or
          (i32.lt_u (local.get $bsz) (i32.const 16))
          (i32.ne (i32.and (local.get $bsz) (i32.const 7)) (i32.const 0)))
      (then (return (i32.const 1))))
    (local.set $end (i32.add (local.get $cur) (local.get $bsz)))
    (if (i32.lt_u (local.get $end) (local.get $cur)) (then (return (i32.const 1))))
    (local.set $rec (call $heap_arena_find (local.get $cur)))
    (if (i32.eqz (local.get $rec)) (then (return (i32.const 1))))
    (i32.or
      (i32.gt_u (local.get $end) (i32.atomic.load offset=8 (local.get $rec)))
      (i32.gt_u (local.get $end) (i32.load offset=4 (local.get $rec)))))

  ;; Trusted heap-pointer size accessors. Global allocations reserve bit zero
  ;; of the aligned header for provenance, so no allocator consumer may treat
  ;; the raw dword as an extent. Callers that accept untrusted handles must use
  ;; an arena/boundary validator before reaching these unchecked helpers.
  (func $heap_block_size_unchecked (param $guest_ptr i32) (result i32)
    (i32.and
      (call $gl32 (i32.sub (local.get $guest_ptr) (i32.const 4)))
      (i32.const -8)))

  (func $heap_payload_size_unchecked (param $guest_ptr i32) (result i32)
    (i32.sub (call $heap_block_size_unchecked (local.get $guest_ptr)) (i32.const 4)))

  ;; Aligned block size (header included) of an allocator payload pointer, or
  ;; zero when no arena covers it or its header is not a plausible extent in
  ;; that arena. For HeapSize/_msize-style queries: the pointer is the
  ;; guest's, so it is validated before anything reads through it, and the
  ;; answer does not depend on which chunk this instance is bumping from now.
  (func $heap_block_size_checked (param $guest_ptr i32) (result i32)
    (local $block i32) (local $raw i32) (local $size i32)
    (if (i32.ne (i32.and (local.get $guest_ptr) (i32.const 7)) (i32.const 4))
      (then (return (i32.const 0))))
    (local.set $block (i32.sub (local.get $guest_ptr) (i32.const 4)))
    (if (i32.eqz (call $heap_arena_find (local.get $block)))
      (then (return (i32.const 0))))
    (local.set $raw (i32.atomic.load (call $g2w (local.get $block))))
    ;; Bit zero is the GLOBAL_LIVE mark; bits 1..2 make the header malformed.
    (if (i32.and (local.get $raw) (i32.const 6)) (then (return (i32.const 0))))
    (local.set $size (i32.and (local.get $raw) (i32.const -8)))
    (if (call $heap_block_bad (local.get $block) (local.get $size))
      (then (return (i32.const 0))))
    (local.get $size))

  ;; GlobalAlloc uses the otherwise spare low bit of its aligned size header
  ;; as process-wide provenance. The bit is not enough by itself: an aligned
  ;; pointer into an application's payload can have any four bytes planted in
  ;; front of it. Start at the authoritative arena base and follow every block
  ;; extent, so only an exact allocation boundary can be accepted. $claim
  ;; atomically clears the bit at that boundary; this is GlobalFree's
  ;; cross-instance single-winner invalidation step.
  ;;
  ;; Returns the aligned block size (including its four-byte header), or zero
  ;; for NULL, forged, malformed, non-Global, freed, or concurrently freed
  ;; pointers. No untrusted guest address reaches g2w before heap_arena_find has
  ;; proved that the containing arena is still resident.
  (func $heap_global_block_size (param $guest_ptr i32) (param $claim i32) (result i32)
    (local $block i32) (local $rec i32) (local $cur i32)
    (local $allocated_end i32) (local $reserved_end i32)
    (local $wa i32) (local $raw i32) (local $size i32) (local $next i32)
    (if (call $hp_was_bound) (then
      (return (call $hg_transition
        (select (i32.const 3) (i32.const 2) (local.get $claim)) (local.get $guest_ptr)))))
    (if (i32.or
          (i32.lt_u (local.get $guest_ptr) (i32.const 4))
          (i32.ne (i32.and (local.get $guest_ptr) (i32.const 7)) (i32.const 4)))
      (then (return (i32.const 0))))
    (local.set $block (i32.sub (local.get $guest_ptr) (i32.const 4)))
    (local.set $rec (call $heap_arena_find (local.get $block)))
    (if (i32.eqz (local.get $rec)) (then (return (i32.const 0))))
    (local.set $cur (i32.atomic.load (local.get $rec)))
    (local.set $reserved_end (i32.load offset=4 (local.get $rec)))
    (local.set $allocated_end (i32.atomic.load offset=8 (local.get $rec)))
    (block $invalid
      (loop $walk
        (br_if $invalid (i32.ge_u (local.get $cur) (local.get $allocated_end)))
        (br_if $invalid (i32.gt_u (local.get $cur) (local.get $block)))
        (local.set $wa (call $g2w (local.get $cur)))
        (local.set $raw (i32.atomic.load (local.get $wa)))
        ;; Bit zero is GLOBAL_LIVE. Bits 1..2 remain reserved and therefore
        ;; make a header malformed rather than being silently masked away.
        (br_if $invalid (i32.and (local.get $raw) (i32.const 6)))
        (local.set $size (i32.and (local.get $raw) (i32.const -8)))
        (br_if $invalid (i32.lt_u (local.get $size) (i32.const 16)))
        (local.set $next (i32.add (local.get $cur) (local.get $size)))
        (br_if $invalid (i32.le_u (local.get $next) (local.get $cur)))
        (br_if $invalid (i32.gt_u (local.get $next) (local.get $allocated_end)))
        (br_if $invalid (i32.gt_u (local.get $next) (local.get $reserved_end)))
        (if (i32.eq (local.get $cur) (local.get $block))
          (then
            (if (i32.eqz (i32.and (local.get $raw) (i32.const 1)))
              (then (return (i32.const 0))))
            (if (local.get $claim)
              (then
                (if (i32.ne
                      (i32.atomic.rmw.cmpxchg (local.get $wa)
                        (local.get $raw) (local.get $size))
                      (local.get $raw))
                  (then (return (i32.const 0))))))
            (return (local.get $size))))
        (br_if $invalid (i32.gt_u (local.get $next) (local.get $block)))
        (local.set $cur (local.get $next))
        (br $walk)))
    (i32.const 0))

  ;; Diagnostic twin of $heap_global_block_size's walk: why is this pointer
  ;; not a live Global handle? 0 = it is one; 1 = misaligned; 2 = no arena
  ;; covers it; 3 = reached its boundary but the GLOBAL_LIVE bit is clear;
  ;; anything else is the guest address of the first header the walk refused
  ;; (bad reserved bits, size under 16, or an extent past the arena), or of
  ;; the block it stepped over the pointer from. $field 1 asks for the
  ;; arena's base and 2 its allocated end instead. run.js: B:heap-walk:0xPTR.
  (func (export "heap_walk_break") (param $guest_ptr i32) (param $field i32) (result i32)
    (local $block i32) (local $rec i32) (local $cur i32) (local $end i32)
    (local $raw i32) (local $size i32) (local $next i32)
    (if (i32.or
          (i32.lt_u (local.get $guest_ptr) (i32.const 4))
          (i32.ne (i32.and (local.get $guest_ptr) (i32.const 7)) (i32.const 4)))
      (then (return (i32.const 1))))
    (local.set $block (i32.sub (local.get $guest_ptr) (i32.const 4)))
    (local.set $rec (call $heap_arena_find (local.get $block)))
    (if (i32.eqz (local.get $rec)) (then (return (i32.const 2))))
    (local.set $cur (i32.atomic.load (local.get $rec)))
    (local.set $end (i32.atomic.load offset=8 (local.get $rec)))
    (if (i32.eq (local.get $field) (i32.const 1)) (then (return (local.get $cur))))
    (if (i32.eq (local.get $field) (i32.const 2)) (then (return (local.get $end))))
    (loop $walk
      (if (i32.ge_u (local.get $cur) (local.get $end)) (then (return (local.get $cur))))
      (local.set $raw (i32.atomic.load (call $g2w (local.get $cur))))
      (local.set $size (i32.and (local.get $raw) (i32.const -8)))
      (if (i32.or (i32.ne (i32.and (local.get $raw) (i32.const 6)) (i32.const 0))
            (i32.lt_u (local.get $size) (i32.const 16)))
        (then (return (local.get $cur))))
      (local.set $next (i32.add (local.get $cur) (local.get $size)))
      (if (i32.or (i32.le_u (local.get $next) (local.get $cur))
            (i32.gt_u (local.get $next) (local.get $end)))
        (then (return (local.get $cur))))
      (if (i32.eq (local.get $cur) (local.get $block))
        (then (return (select (i32.const 0) (i32.const 3)
          (i32.and (local.get $raw) (i32.const 1))))))
      (if (i32.gt_u (local.get $next) (local.get $block)) (then (return (local.get $cur))))
      (local.set $cur (local.get $next))
      (br $walk))
    (i32.const 0))

  ;; Mark a freshly allocated block before its pointer is published by a
  ;; Global* handler. The pointer came from heap_alloc/heap_realloc, but retain
  ;; the arena check so a future caller cannot turn this helper into an unsafe
  ;; g2w shortcut.
  (func $heap_global_mark (param $guest_ptr i32)
    (local $block i32)
    (if (call $hp_was_bound) (then
      (drop (call $hg_transition (i32.const 1) (local.get $guest_ptr))) (return)))
    (if (i32.eqz (local.get $guest_ptr)) (then (return)))
    (local.set $block (i32.sub (local.get $guest_ptr) (i32.const 4)))
    (if (call $heap_arena_find (local.get $block))
      (then
        (drop (i32.atomic.rmw.or (call $g2w (local.get $block)) (i32.const 1))))))

  ;; Resident Global transactions: 0 allocation+mark, 1 owned-live mark,
  ;; 2 query, 3 atomic claim, 4 atomic claim+free. Production binding and
  ;; compactor admission remain OFF. Callers must own a live allocation and
  ;; execute this instance serially; private lists remain private. Writer
  ;; participation excludes readers, NOT peer writers or guest structural
  ;; stores. A tag/charge proves no owner. Claim keeps its cross-instance
  ;; single-winner CAS; claim alone is not a composite caller transaction.
  (func $hg_transition (param $kind i32) (param $value i32) (result i32)
    (local $token i32) (local $answer i32)
    (if (i32.eq (local.get $kind) (i32.const 2)) (then
      (if (i32.eqz (call $hx_reader_enter)) (then (return (i32.const 0))))
      (local.set $answer (call $hg_apply (local.get $kind) (local.get $value)))
      (if (i32.eqz (call $hx_reader_leave)) (then (return (i32.const 0))))
      ;; Returned size/pointer is not a durable reader lease.
      (return (local.get $answer))))
    (local.set $token (call $hx_publication_enter))
    (if (i32.eqz (local.get $token)) (then (return (i32.const 0))))
    (local.set $answer (call $hg_apply (local.get $kind) (local.get $value)))
    (call $hx_publication_leave (local.get $token))
    (local.get $answer))

  ;; Complete pure resident proof (262144 aggregate visits) before ANY tag,
  ;; header, link, cursor, charge or statistic mutation. Allocation uses the
  ;; existing second bounded plan, so at most524288 visits plus1024 proved
  ;; registry rows. No partial proof restart or guessed current-arena owner.
  (func $hg_apply (param $kind i32) (param $value i32) (result i32)
    (local $ptr i32) (local $block i32) (local $wa i32) (local $raw i32)
    (local $size i32) (local $rec i32) (local $i i32)
    (if (i32.gt_u (local.get $kind) (i32.const 4)) (then (return (i32.const 0))))
    (if (i32.and (i32.ne (local.get $kind) (i32.const 0)) (i32.eqz (local.get $value)))
      (then (return (i32.const 0))))
    (if (i32.eqz (call $heap_validation_plan (i32.const 0)
          (select (i32.const 0) (local.get $value) (i32.eqz (local.get $kind)))
          (i32.const 0) (global.get $PROCESS_HEAP_HANDLE)))
      (then (return (i32.const 0))))
    (if (i32.eqz (local.get $kind)) (then
      (local.set $ptr (call $hp_direct_apply (i32.const 0) (local.get $value)))
      (if (i32.eqz (local.get $ptr)) (then (return (i32.const 0))))
      ;; Allocation committed: affine direct address was proved by its plan.
      ;; No fallible operation follows allocation or successful tag claim.
      (local.set $wa (i32.add (i32.sub (local.get $ptr) (global.get $image_base)) (global.get $GUEST_BASE)))
      (memory.fill (local.get $wa) (i32.const 0) (local.get $value))
      (drop (i32.atomic.rmw.or (i32.sub (local.get $wa) (i32.const 4)) (i32.const 1)))
      (return (local.get $ptr))))
    (local.set $block (i32.sub (local.get $value) (i32.const 4)))
    (local.set $wa (call $hp_direct_span (local.get $block) (i32.const 8)))
    (local.set $raw (i32.atomic.load (local.get $wa)))
    (local.set $size (i32.and (local.get $raw) (i32.const -8)))
    (if (i32.ge_u (local.get $size) (global.get $HEAP_LARGE)) (then (return (i32.const 0))))
    (if (i32.eqz (call $hp_direct_span (local.get $block) (local.get $size)))
      (then (return (i32.const 0))))
    (if (i32.eq (local.get $kind) (i32.const 1)) (then
      (drop (i32.atomic.rmw.or (local.get $wa) (i32.const 1))) (return (local.get $size))))
    (if (i32.eqz (i32.and (local.get $raw) (i32.const 1))) (then (return (i32.const 0))))
    (if (i32.eq (local.get $kind) (i32.const 2)) (then (return (local.get $size))))
    ;; Unique exact membership, full span and all charges were proved above.
    ;; Locate the authoritative charge BEFORE the irreversible claim.
    (block $located (loop $rows
      (local.set $rec (i32.add (global.get $HEAP_ARENAS)
        (i32.add (i32.const 16) (i32.shl (local.get $i) (i32.const 4)))))
      (br_if $located (i32.and (i32.ne (i32.atomic.load (local.get $rec)) (i32.const 0))
        (i32.and (i32.ge_u (local.get $block) (i32.atomic.load (local.get $rec)))
          (i32.lt_u (local.get $block) (i32.atomic.load offset=8 (local.get $rec))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $rows (i32.lt_u (local.get $i) (i32.atomic.load (global.get $HEAP_ARENAS))))))
    (if (i32.ne (i32.atomic.rmw.cmpxchg (local.get $wa) (local.get $raw) (local.get $size))
          (local.get $raw)) (then (return (i32.const 0))))
    (if (i32.eq (local.get $kind) (i32.const 3)) (then (return (local.get $size))))
    ;; Successful claim: nonfailing free publication in the SAME writer depth.
    (if (i32.le_u (local.get $size) (global.get $HEAP_BIN_MAX))
      (then (call $hp_bin_push (local.get $block) (local.get $wa) (local.get $size)))
      (else
        (i32.store offset=4 (local.get $wa) (global.get $free_list))
        (global.set $free_list (local.get $block))))
    (drop (i32.atomic.rmw.sub offset=12 (local.get $rec) (local.get $size)))
    (global.set $heap_stat_frees (i32.add (global.get $heap_stat_frees) (i32.const 1)))
    (i32.const 1))

  ;; Small-block bins in front of the free list. One first-fit list is a walk
  ;; past every fragment too small to use: Morrowind's world holds 24k free
  ;; blocks, 14k of them the 16-byte minimum left over from splits, and its
  ;; allocations walked 476 of them each (357M steps for 751k allocations).
  ;; Blocks up to $HEAP_BIN_MAX bytes therefore go to one exact-size LIFO per
  ;; 8-byte class, 16..256, and a small request pops one in O(1).
  ;;
  ;; Everything else in the emulator treats $free_list as the one list of this
  ;; instance's free blocks (arena purge, validation, HeapCompact, render-heap
  ;; retire/coalesce, the worker publish). Each of those calls
  ;; $heap_bins_flush first, which splices every bin back onto $free_list in
  ;; O(bins) through the tail pointers, so none of them can miss a block.
  ;;
  ;; Each bin is one per-instance i64 global, head in the low word and tail in
  ;; the high one. Globals, not a table in guest memory: a table has to come
  ;; out of some arena, and carving it moves a bump cursor, reserves an arena
  ;; for an instance that had none, or splits a run of blocks that would have
  ;; coalesced. A new instance starts with every bin empty, so nothing needs
  ;; propagating. Bin i holds blocks of exactly (i + 2) * 8 bytes.
  (global $HEAP_BIN_MAX i32 (i32.const 256))
  (global $HEAP_BIN_COUNT i32 (i32.const 31))
  (global $heap_bin0 (mut i64) (i64.const 0)) (global $heap_bin1 (mut i64) (i64.const 0)) (global $heap_bin2 (mut i64) (i64.const 0))
  (global $heap_bin3 (mut i64) (i64.const 0)) (global $heap_bin4 (mut i64) (i64.const 0)) (global $heap_bin5 (mut i64) (i64.const 0))
  (global $heap_bin6 (mut i64) (i64.const 0)) (global $heap_bin7 (mut i64) (i64.const 0)) (global $heap_bin8 (mut i64) (i64.const 0))
  (global $heap_bin9 (mut i64) (i64.const 0)) (global $heap_bin10 (mut i64) (i64.const 0)) (global $heap_bin11 (mut i64) (i64.const 0))
  (global $heap_bin12 (mut i64) (i64.const 0)) (global $heap_bin13 (mut i64) (i64.const 0)) (global $heap_bin14 (mut i64) (i64.const 0))
  (global $heap_bin15 (mut i64) (i64.const 0)) (global $heap_bin16 (mut i64) (i64.const 0)) (global $heap_bin17 (mut i64) (i64.const 0))
  (global $heap_bin18 (mut i64) (i64.const 0)) (global $heap_bin19 (mut i64) (i64.const 0)) (global $heap_bin20 (mut i64) (i64.const 0))
  (global $heap_bin21 (mut i64) (i64.const 0)) (global $heap_bin22 (mut i64) (i64.const 0)) (global $heap_bin23 (mut i64) (i64.const 0))
  (global $heap_bin24 (mut i64) (i64.const 0)) (global $heap_bin25 (mut i64) (i64.const 0)) (global $heap_bin26 (mut i64) (i64.const 0))
  (global $heap_bin27 (mut i64) (i64.const 0)) (global $heap_bin28 (mut i64) (i64.const 0)) (global $heap_bin29 (mut i64) (i64.const 0))
  (global $heap_bin30 (mut i64) (i64.const 0))

  (func $heap_bin_get (param $i i32) (result i64)
    (block $g30 (block $g29 (block $g28 (block $g27 (block $g26 (block $g25 (block $g24 (block $g23 (block $g22 (block $g21 (block $g20 (block $g19 (block $g18 (block $g17 (block $g16 (block $g15 (block $g14 (block $g13 (block $g12 (block $g11 (block $g10 (block $g9 (block $g8 (block $g7 (block $g6 (block $g5 (block $g4 (block $g3 (block $g2 (block $g1 (block $g0
      (br_table $g0 $g1 $g2 $g3 $g4 $g5 $g6 $g7 $g8 $g9 $g10 $g11 $g12 $g13 $g14 $g15 $g16 $g17 $g18 $g19 $g20 $g21 $g22 $g23 $g24 $g25 $g26 $g27 $g28 $g29 $g30 (local.get $i)))
      (return (global.get $heap_bin0)))
      (return (global.get $heap_bin1)))
      (return (global.get $heap_bin2)))
      (return (global.get $heap_bin3)))
      (return (global.get $heap_bin4)))
      (return (global.get $heap_bin5)))
      (return (global.get $heap_bin6)))
      (return (global.get $heap_bin7)))
      (return (global.get $heap_bin8)))
      (return (global.get $heap_bin9)))
      (return (global.get $heap_bin10)))
      (return (global.get $heap_bin11)))
      (return (global.get $heap_bin12)))
      (return (global.get $heap_bin13)))
      (return (global.get $heap_bin14)))
      (return (global.get $heap_bin15)))
      (return (global.get $heap_bin16)))
      (return (global.get $heap_bin17)))
      (return (global.get $heap_bin18)))
      (return (global.get $heap_bin19)))
      (return (global.get $heap_bin20)))
      (return (global.get $heap_bin21)))
      (return (global.get $heap_bin22)))
      (return (global.get $heap_bin23)))
      (return (global.get $heap_bin24)))
      (return (global.get $heap_bin25)))
      (return (global.get $heap_bin26)))
      (return (global.get $heap_bin27)))
      (return (global.get $heap_bin28)))
      (return (global.get $heap_bin29)))
    (global.get $heap_bin30))

  (func $heap_bin_set (param $i i32) (param $v i64)
    (block $done (block $s30 (block $s29 (block $s28 (block $s27 (block $s26 (block $s25 (block $s24 (block $s23 (block $s22 (block $s21 (block $s20 (block $s19 (block $s18 (block $s17 (block $s16 (block $s15 (block $s14 (block $s13 (block $s12 (block $s11 (block $s10 (block $s9 (block $s8 (block $s7 (block $s6 (block $s5 (block $s4 (block $s3 (block $s2 (block $s1 (block $s0
      (br_table $s0 $s1 $s2 $s3 $s4 $s5 $s6 $s7 $s8 $s9 $s10 $s11 $s12 $s13 $s14 $s15 $s16 $s17 $s18 $s19 $s20 $s21 $s22 $s23 $s24 $s25 $s26 $s27 $s28 $s29 $s30 (local.get $i)))
      (global.set $heap_bin0 (local.get $v)) (br $done))
      (global.set $heap_bin1 (local.get $v)) (br $done))
      (global.set $heap_bin2 (local.get $v)) (br $done))
      (global.set $heap_bin3 (local.get $v)) (br $done))
      (global.set $heap_bin4 (local.get $v)) (br $done))
      (global.set $heap_bin5 (local.get $v)) (br $done))
      (global.set $heap_bin6 (local.get $v)) (br $done))
      (global.set $heap_bin7 (local.get $v)) (br $done))
      (global.set $heap_bin8 (local.get $v)) (br $done))
      (global.set $heap_bin9 (local.get $v)) (br $done))
      (global.set $heap_bin10 (local.get $v)) (br $done))
      (global.set $heap_bin11 (local.get $v)) (br $done))
      (global.set $heap_bin12 (local.get $v)) (br $done))
      (global.set $heap_bin13 (local.get $v)) (br $done))
      (global.set $heap_bin14 (local.get $v)) (br $done))
      (global.set $heap_bin15 (local.get $v)) (br $done))
      (global.set $heap_bin16 (local.get $v)) (br $done))
      (global.set $heap_bin17 (local.get $v)) (br $done))
      (global.set $heap_bin18 (local.get $v)) (br $done))
      (global.set $heap_bin19 (local.get $v)) (br $done))
      (global.set $heap_bin20 (local.get $v)) (br $done))
      (global.set $heap_bin21 (local.get $v)) (br $done))
      (global.set $heap_bin22 (local.get $v)) (br $done))
      (global.set $heap_bin23 (local.get $v)) (br $done))
      (global.set $heap_bin24 (local.get $v)) (br $done))
      (global.set $heap_bin25 (local.get $v)) (br $done))
      (global.set $heap_bin26 (local.get $v)) (br $done))
      (global.set $heap_bin27 (local.get $v)) (br $done))
      (global.set $heap_bin28 (local.get $v)) (br $done))
      (global.set $heap_bin29 (local.get $v)) (br $done))
      (global.set $heap_bin30 (local.get $v)) (br $done)))

  ;; Bin index for an aligned block size in [16, $HEAP_BIN_MAX].
  (func $heap_bin_index (param $size i32) (result i32)
    (i32.sub (i32.shr_u (local.get $size) (i32.const 3)) (i32.const 2)))

  ;; Push a validated free block whose header already reads $size.
  (func $heap_bin_push (param $block i32) (param $size i32)
    (local $i i32) (local $v i64) (local $tail i64)
    (local.set $i (call $heap_bin_index (local.get $size)))
    (local.set $v (call $heap_bin_get (local.get $i)))
    (i32.store offset=4 (call $g2w (local.get $block)) (i32.wrap_i64 (local.get $v)))
    (local.set $tail (i64.and (local.get $v) (i64.const 0xFFFFFFFF00000000)))
    (if (i64.eqz (local.get $v))
      (then (local.set $tail (i64.shl (i64.extend_i32_u (local.get $block)) (i64.const 32)))))
    (call $heap_bin_set (local.get $i)
      (i64.or (local.get $tail) (i64.extend_i32_u (local.get $block)))))

  ;; The internal void boundary preserves legacy callers. Its participating
  ;; writer status must be consumed by an integrated transaction; the other
  ;; legacy purge/rewind/render/thread/validation callers are NOT admitted by
  ;; this wrapper and remain outside production control binding.
  (func $heap_bins_flush
    (local $i i32) (local $v i64) (local $tail i32)
    (if (call $hp_was_bound) (then
      (drop (call $hp_direct_transition (i32.const 2) (i32.const 0))) (return)))
    (loop $bin
      (local.set $v (call $heap_bin_get (local.get $i)))
      (if (i64.ne (local.get $v) (i64.const 0))
        (then
          (local.set $tail (i32.wrap_i64 (i64.shr_u (local.get $v) (i64.const 32))))
          ;; The tail's link lives in guest memory. A tail that no longer
          ;; resolves costs the bin, never a store through a bad address.
          (if (call $heap_arena_find (local.get $tail))
            (then
              ;; Binnable blocks on the list: the next miss must walk.
              (call $heap_fl_forget)
              (i32.store offset=4 (call $g2w (local.get $tail)) (global.get $free_list))
              (global.set $free_list (i32.wrap_i64 (local.get $v)))))
          (call $heap_bin_set (local.get $i) (i64.const 0))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $bin (i32.lt_u (local.get $i) (global.get $HEAP_BIN_COUNT)))))


  ;; Checked production writer export. Never-bound legacy behavior is kept;
  ;; all other identities must enter the bounded direct-resident transaction.
  (func (export "heap_bins_flush") (result i32)
    (if (call $hp_was_bound) (then
      (return (call $hp_direct_transition (i32.const 2) (i32.const 0)))))
    (call $heap_bins_flush)
    (i32.const 1))

  (func $hp_was_bound (result i32)
    (i32.or (i32.ne (global.get $hx_control) (i32.const 0))
      (i32.or (global.get $hx_retired) (i64.ne (global.get $hx_ticket) (i64.const 0)))))

  ;; Reader lifetime is exactly this synchronous call, or the caller's already
  ;; held exclusive reader interval if one exists. Returned raw list pointers
  ;; carry NO lease: after this call an idle caller cannot traverse or transfer
  ;; them safely. With bins present a single ordinary root cannot represent the
  ;; complete free set; get_free_list therefore refuses unchanged (zero). The
  ;; checked writer flush is a separate operation, never a reader upgrade.
  ;; Census uses -1 for refusal, zero for an actually empty validated census.
  (func $hp_inspect (param $kind i32) (param $value i32) (result i32)
    (local $answer i32)
    (if (i32.eqz (call $hx_reader_enter)) (then
      (return (select (i32.const -1) (i32.const 0) (i32.eq (local.get $kind) (i32.const 3))))))
    (local.set $answer (call $hp_direct_apply (local.get $kind) (local.get $value)))
    ;; Poison/abandon during inspection invalidates its answer. Never clear
    ;; another holder or repair a poisoned domain to manufacture a view.
    (if (i32.eqz (call $hx_reader_leave)) (then
      (return (select (i32.const -1) (i32.const 0) (i32.eq (local.get $kind) (i32.const 3))))))
    (if (i32.eq (local.get $kind) (i32.const 3)) (then
      (return (i32.sub (local.get $answer) (i32.const 1)))))
    (local.get $answer))

  ;; Participating direct-arena allocator slice. No production binding is
  ;; installed here; complete stable-view/compactor admission remains OFF.
  ;; Bound instances may serve existing resident direct arenas and their own
  ;; ordinary free list and size-segregated bins. Sparse/refill/large adoption
  ;; and pressure callers remain outside this bounded slice. A successful
  ;; allocation above the bin ceiling flushes its already-validated bins.
  ;; Helpers below neither translate via g2w nor import, wait, allocate, acquire
  ;; locks, change hints or assert a quiescent observer view. Writer admission
  ;; excludes participating readers, NOT other writers or guest structural
  ;; stores. Existing allocation ownership and single-executor rules still apply.

  ;; Pure writable direct-window translation for the WHOLE requested span.
  ;; Excludes emulator-private regions and the caller-owned control block.
  (func $hp_direct_span (param $ga i32) (param $len i32) (result i32)
    (local $wa i32) (local $end i32)
    (if (i32.or (i32.lt_u (local.get $ga) (i32.const 0x10000))
          (i32.eqz (local.get $len))) (then (return (i32.const 0))))
    (local.set $end (i32.add (local.get $ga) (local.get $len)))
    (if (i32.or (i32.le_u (local.get $end) (local.get $ga))
          (i32.gt_u (local.get $end) (i32.const 0x80000000)))
      (then (return (i32.const 0))))
    (local.set $wa (i32.add (i32.sub (local.get $ga) (global.get $image_base)) (global.get $GUEST_BASE)))
    ;; Past $g2w_direct_end the low heap window is an oversized image's tail.
    (if (i32.eqz (i32.or
          (i32.and (i32.ge_u (local.get $wa) (global.get $GUEST_BASE))
            (i32.and (i32.lt_u (local.get $wa) (region.end $GUEST_BASE))
              (i32.le_u (local.get $len) (i32.sub (region.end $GUEST_BASE) (local.get $wa)))))
          (i32.and (i32.lt_u (local.get $wa) (global.get $g2w_direct_end))
          (i32.and (i32.ge_u (local.get $wa) (global.get $GUEST_HEAP_BASE))
            (i32.and (i32.lt_u (local.get $wa) (region.end $GUEST_HEAP_BASE))
              (i32.le_u (local.get $len) (i32.sub (region.end $GUEST_HEAP_BASE) (local.get $wa))))))))
      (then (return (i32.const 0))))
    (if (i64.gt_u (i64.add (i64.extend_i32_u (local.get $wa)) (i64.extend_i32_u (local.get $len)))
          (i64.shl (i64.extend_i32_u (memory.size)) (i64.const 16)))
      (then (return (i32.const 0))))
    (if (global.get $hx_control) (then
      (if (i32.and (i32.lt_u (local.get $wa) (i32.add (global.get $hx_control) (i32.const 16)))
            (i32.gt_u (i32.add (local.get $wa) (local.get $len)) (global.get $hx_control)))
        (then (return (i32.const 0))))))
    (local.get $wa))

  ;; Exact arena identity and exact block membership, or the allocated-end
  ;; boundary when bump=1. High result word is aggregate visits used; low is
  ;; the authoritative record. Zero refuses. No observer read upgrade.
  (func $hp_member (param $block i32) (param $work i32) (param $bump i32) (result i64)
    (local $count i32) (local $i i32) (local $r i32) (local $rec i32)
    (local $base i32) (local $end i32) (local $allocated i32)
    (local $cur i32) (local $wa i32) (local $raw i32) (local $size i32)
    (if (i32.and (local.get $block) (i32.const 7)) (then (return (i64.const 0))))
    (local.set $count (i32.atomic.load (global.get $HEAP_ARENAS)))
    (if (i32.gt_u (local.get $count) (i32.const 1024)) (then (return (i64.const 0))))
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (local.get $count)))
      (if (i32.ge_u (local.get $work) (i32.const 262144)) (then (return (i64.const 0))))
      (local.set $work (i32.add (local.get $work) (i32.const 1)))
      (local.set $r (i32.add (global.get $HEAP_ARENAS)
        (i32.add (i32.const 16) (i32.shl (local.get $i) (i32.const 4)))))
      (local.set $base (i32.atomic.load (local.get $r)))
      (if (local.get $base) (then
        (local.set $end (i32.load offset=4 (local.get $r)))
        (local.set $allocated (i32.atomic.load offset=8 (local.get $r)))
        (if (i32.or (i32.and (i32.or (local.get $base) (i32.or (local.get $end) (local.get $allocated))) (i32.const 7))
              (i32.or (i32.le_u (local.get $end) (local.get $base))
                (i32.or (i32.lt_u (local.get $allocated) (local.get $base)) (i32.gt_u (local.get $allocated) (local.get $end)))))
          (then (return (i64.const 0))))
        (if (i32.and (i32.ge_u (local.get $block) (local.get $base)) (i32.lt_u (local.get $block) (local.get $end)))
          (then
            (if (local.get $rec) (then (return (i64.const 0))))
            (local.set $rec (local.get $r))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $scan)))
    (if (i32.eqz (local.get $rec)) (then (return (i64.const 0))))
    (local.set $base (i32.atomic.load (local.get $rec)))
    (local.set $end (i32.load offset=4 (local.get $rec)))
    (local.set $allocated (i32.atomic.load offset=8 (local.get $rec)))
    (if (i32.or (i32.eqz (call $hp_direct_span (local.get $base) (i32.sub (local.get $end) (local.get $base))))
          (i32.gt_u (i32.atomic.load offset=12 (local.get $rec)) (i32.sub (local.get $allocated) (local.get $base))))
      (then (return (i64.const 0))))
    ;; Reject overlapping records even when the target lies outside the overlap.
    (local.set $i (i32.const 0))
    (block $checked (loop $overlap
      (br_if $checked (i32.ge_u (local.get $i) (local.get $count)))
      (if (i32.ge_u (local.get $work) (i32.const 262144)) (then (return (i64.const 0))))
      (local.set $work (i32.add (local.get $work) (i32.const 1)))
      (local.set $r (i32.add (global.get $HEAP_ARENAS) (i32.add (i32.const 16) (i32.shl (local.get $i) (i32.const 4)))))
      (if (i32.and (i32.ne (local.get $r) (local.get $rec)) (i32.ne (i32.atomic.load (local.get $r)) (i32.const 0)))
        (then
          (if (i32.and (i32.lt_u (i32.atomic.load (local.get $r)) (local.get $end))
                (i32.gt_u (i32.load offset=4 (local.get $r)) (local.get $base)))
            (then (return (i64.const 0))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $overlap)))
    (local.set $cur (local.get $base))
    (block $found (loop $walk
      (if (i32.ge_u (local.get $work) (i32.const 262144)) (then (return (i64.const 0))))
      (local.set $work (i32.add (local.get $work) (i32.const 1)))
      (if (local.get $bump) (then
        (br_if $found (i32.and (i32.eq (local.get $cur) (local.get $block)) (i32.eq (local.get $cur) (local.get $allocated))))))
      (if (i32.or (i32.ge_u (local.get $cur) (local.get $allocated))
            (i32.lt_u (i32.sub (local.get $allocated) (local.get $cur)) (i32.const 16)))
        (then (return (i64.const 0))))
      (local.set $wa (call $hp_direct_span (local.get $cur) (i32.const 8)))
      (if (i32.eqz (local.get $wa)) (then (return (i64.const 0))))
      (local.set $raw (i32.atomic.load (local.get $wa)))
      (if (i32.and (local.get $raw) (i32.const 6)) (then (return (i64.const 0))))
      (local.set $size (i32.and (local.get $raw) (i32.const -8)))
      (if (i32.or (i32.lt_u (local.get $size) (i32.const 16))
            (i32.gt_u (local.get $size) (i32.sub (local.get $allocated) (local.get $cur))))
        (then (return (i64.const 0))))
      (if (i32.eqz (local.get $bump)) (then (br_if $found (i32.eq (local.get $cur) (local.get $block)))))
      (local.set $cur (i32.add (local.get $cur) (local.get $size)))
      (if (i32.gt_u (local.get $cur) (local.get $block)) (then (return (i64.const 0))))
      (br $walk)))
    (i64.or (i64.shl (i64.extend_i32_u (local.get $work)) (i64.const 32)) (i64.extend_i32_u (local.get $rec))))

  ;; Pure-address bin insertion, used ONLY after complete list/bin preflight.
  ;; The header and link span and every existing bin root/tail are proved.
  (func $hp_bin_push (param $block i32) (param $wa i32) (param $size i32)
    (local $i i32) (local $v i64)
    (local.set $i (call $heap_bin_index (local.get $size)))
    (local.set $v (call $heap_bin_get (local.get $i)))
    (i32.store offset=4 (local.get $wa) (i32.wrap_i64 (local.get $v)))
    (call $heap_bin_set (local.get $i)
      (i64.or (i64.extend_i32_u (local.get $block))
        (if (result i64) (i64.eqz (local.get $v))
          (then (i64.shl (i64.extend_i32_u (local.get $block)) (i64.const 32)))
          (else (i64.and (local.get $v) (i64.const 0xFFFFFFFF00000000)))))))

  ;; One plan and nonfailing apply: kind=0 alloc(size), 1 free(ptr), 2 flush,
  ;; 3 census(bucket) encoded as count+1, 4 ordinary root with bins absent.
  ;; All list nodes must be exact, untagged direct-arena blocks. The complete
  ;; chain is checked BEFORE any header, link, cursor, counter or charge write.
  ;; Cycles/duplicates exhaust the shared visit budget and refuse unchanged.
  (func $hp_direct_apply (param $kind i32) (param $value i32) (result i32)
    (call $hp_direct_claim_apply (local.get $kind) (local.get $value) (i32.const 0) (i32.const 0)))

  ;; Optional Global claim is the LAST fallible precommit operation. Only the
  ;; complete-proof hgr caller supplies a proved direct header and tagged size.
  ;; Zero preserves every existing direct plan/apply path, including readers.
  (func $hp_direct_claim_apply (param $kind i32) (param $value i32)
      (param $claim_wa i32) (param $claim_raw i32) (result i32)
    (local $i i32) (local $need i32) (local $target i32) (local $tw i32) (local $tr i32)
    (local $ts i32) (local $prev i32) (local $chosen_prev i32) (local $next i32)
    (local $cur i32) (local $wa i32) (local $raw i32) (local $rec i32) (local $work i32)
    (local $member i64) (local $bump i32) (local $rem i32) (local $ptr i32)
    (local $bv i64) (local $tail i32) (local $last i32) (local $bin_choice i32)
    (local $alias i32) (local $alias_wa i32) (local $n i32) (local $has_bins i32)
    ;; Large lists are outside this slice: never silently adopt them.
    (if (global.get $heap_large_free) (then (return (i32.const 0))))
    (if (i32.eq (local.get $kind) (i32.const 1))
      (then
        (if (i32.or (i32.lt_u (local.get $value) (i32.const 4))
              (i32.ne (i32.and (local.get $value) (i32.const 7)) (i32.const 4))) (then (return (i32.const 0))))
        (local.set $target (i32.sub (local.get $value) (i32.const 4)))
        (local.set $member (call $hp_member (local.get $target) (local.get $work) (i32.const 0)))
        (if (i64.eqz (local.get $member)) (then (return (i32.const 0))))
        (local.set $work (i32.wrap_i64 (i64.shr_u (local.get $member) (i64.const 32))))
        (local.set $tr (i32.wrap_i64 (local.get $member)))
        (local.set $tw (call $hp_direct_span (local.get $target) (i32.const 8)))
        (local.set $ts (i32.atomic.load (local.get $tw)))
        ;; GLOBAL_LIVE and generic free are distinct protocols; no claim here.
        (if (i32.and (local.get $ts) (i32.const 7)) (then (return (i32.const 0))))
        (if (i32.lt_u (i32.atomic.load offset=12 (local.get $tr)) (local.get $ts)) (then (return (i32.const 0)))))
      (else (if (i32.eqz (local.get $kind)) (then
        (if (i32.gt_u (local.get $value) (i32.const 0x7FFFFFF0)) (then (return (i32.const 0))))
        (local.set $need (i32.and (i32.add (local.get $value) (i32.const 11)) (i32.const -8)))
        (if (i32.lt_u (local.get $need) (i32.const 16)) (then (local.set $need (i32.const 16))))
        (if (i32.ge_u (local.get $need) (global.get $HEAP_LARGE)) (then (return (i32.const 0))))))))
    ;; Exact class, authoritative membership, complete NULL-terminated chain
    ;; and exact tail. Distinct classes cannot alias because sizes must match.
    ;; All scans, including the ordinary/bin cross check, share ONE work count.
    (loop $bins
      (local.set $bv (call $heap_bin_get (local.get $i)))
      (local.set $cur (i32.wrap_i64 (local.get $bv)))
      (local.set $tail (i32.wrap_i64 (i64.shr_u (local.get $bv) (i64.const 32))))
      (if (i32.ne (i32.eqz (local.get $cur)) (i32.eqz (local.get $tail))) (then (return (i32.const 0))))
      (if (local.get $cur) (then (local.set $has_bins (i32.const 1))))
      (local.set $last (i32.const 0))
      (block $bin_checked (loop $bin_nodes
        (br_if $bin_checked (i32.eqz (local.get $cur)))
        (local.set $member (call $hp_member (local.get $cur) (local.get $work) (i32.const 0)))
        (if (i64.eqz (local.get $member)) (then (return (i32.const 0))))
        (local.set $work (i32.wrap_i64 (i64.shr_u (local.get $member) (i64.const 32))))
        (local.set $wa (call $hp_direct_span (local.get $cur) (i32.const 8)))
        (local.set $raw (i32.atomic.load (local.get $wa)))
        (if (i32.ne (local.get $raw) (i32.shl (i32.add (local.get $i) (i32.const 2)) (i32.const 3)))
          (then (return (i32.const 0))))
        (if (i32.eq (local.get $kind) (i32.const 1))
          (then (if (i32.eq (local.get $cur) (local.get $target)) (then (return (i32.const 0)))))
          (else (if (i32.and (i32.eqz (local.get $kind)) (i32.and (i32.eqz (local.get $target)) (i32.ge_u (local.get $raw) (local.get $need))))
            (then
              (local.set $target (local.get $cur)) (local.set $tw (local.get $wa))
              (local.set $tr (i32.wrap_i64 (local.get $member))) (local.set $ts (local.get $raw))
              (local.set $bin_choice (i32.add (local.get $i) (i32.const 1)))))))
        (if (i32.or (i32.eq (local.get $value) (i32.const 32))
              (i32.eq (i32.sub (i32.const 31) (i32.clz (local.get $raw))) (local.get $value)))
          (then (local.set $n (i32.add (local.get $n) (i32.const 1)))))
        (local.set $last (local.get $cur))
        (local.set $cur (i32.load offset=4 (local.get $wa))) (br $bin_nodes)))
      (if (i32.ne (local.get $last) (local.get $tail)) (then (return (i32.const 0))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $bins (i32.lt_u (local.get $i) (global.get $HEAP_BIN_COUNT))))
    (local.set $cur (global.get $free_list))
    (block $checked (loop $list
      (br_if $checked (i32.eqz (local.get $cur)))
      (local.set $member (call $hp_member (local.get $cur) (local.get $work) (i32.const 0)))
      (if (i64.eqz (local.get $member)) (then (return (i32.const 0))))
      (local.set $work (i32.wrap_i64 (i64.shr_u (local.get $member) (i64.const 32))))
      (local.set $rec (i32.wrap_i64 (local.get $member)))
      (local.set $wa (call $hp_direct_span (local.get $cur) (i32.const 8)))
      (local.set $raw (i32.atomic.load (local.get $wa)))
      (if (i32.and (local.get $raw) (i32.const 7)) (then (return (i32.const 0))))
      ;; Bins have already been validated. A same-class ordinary node must
      ;; not occur in its bin as well, even when it is not the selected fit.
      (if (i32.le_u (local.get $raw) (global.get $HEAP_BIN_MAX)) (then
        (local.set $alias (i32.wrap_i64 (call $heap_bin_get (call $heap_bin_index (local.get $raw)))))
        (block $no_alias (loop $aliases
          (br_if $no_alias (i32.eqz (local.get $alias)))
          (if (i32.ge_u (local.get $work) (i32.const 262144)) (then (return (i32.const 0))))
          (local.set $work (i32.add (local.get $work) (i32.const 1)))
          (if (i32.eq (local.get $alias) (local.get $cur)) (then (return (i32.const 0))))
          (local.set $alias_wa (call $hp_direct_span (local.get $alias) (i32.const 8)))
          (local.set $alias (i32.load offset=4 (local.get $alias_wa))) (br $aliases)))))
      (if (i32.eq (local.get $kind) (i32.const 1))
        (then (if (i32.eq (local.get $cur) (local.get $target)) (then (return (i32.const 0)))))
        (else (if (i32.and (i32.eqz (local.get $kind)) (i32.and (i32.eqz (local.get $target)) (i32.ge_u (local.get $raw) (local.get $need))))
          (then
            (local.set $target (local.get $cur)) (local.set $tw (local.get $wa))
            (local.set $tr (local.get $rec)) (local.set $ts (local.get $raw))
            (local.set $chosen_prev (local.get $prev))))))
      (if (i32.or (i32.eq (local.get $value) (i32.const 32))
              (i32.eq (i32.sub (i32.const 31) (i32.clz (local.get $raw))) (local.get $value)))
          (then (local.set $n (i32.add (local.get $n) (i32.const 1)))))
      (local.set $prev (local.get $wa))
      (local.set $cur (i32.load offset=4 (local.get $wa))) (br $list)))
    ;; Complete bins AND ordinary list are authoritative before any answer
    ;; or write. Class checks exclude inter-bin aliases; ordinary/bin aliases
    ;; are checked above. A duplicate on one singly-linked chain is a cycle.
    (if (i32.eq (local.get $kind) (i32.const 3)) (then
      (return (i32.add (local.get $n) (i32.const 1)))))
    (if (i32.eq (local.get $kind) (i32.const 4)) (then
      (return (select (i32.const 0) (global.get $free_list) (local.get $has_bins)))))
    (if (i32.eq (local.get $kind) (i32.const 2)) (then
      (call $hp_bins_flush_apply) (return (i32.const 1))))
    (if (i32.eqz (local.get $kind)) (then
      (if (i32.eqz (local.get $target))
        (then
          (local.set $target (global.get $heap_ptr))
          (local.set $member (call $hp_member (local.get $target) (local.get $work) (i32.const 1)))
          (if (i64.eqz (local.get $member)) (then (return (i32.const 0))))
          (local.set $tr (i32.wrap_i64 (local.get $member)))
          (if (i32.or (i32.ne (local.get $tr) (global.get $heap_arena_record))
                (i32.ne (i32.load offset=4 (local.get $tr)) (global.get $heap_end))) (then (return (i32.const 0))))
          (if (i32.gt_u (local.get $need) (i32.sub (global.get $heap_end) (local.get $target))) (then (return (i32.const 0))))
          (local.set $ts (local.get $need)) (local.set $bump (i32.const 1)))
        (else
          (local.set $rem (i32.sub (local.get $ts) (local.get $need)))
          (if (i32.lt_u (local.get $rem) (i32.const 16)) (then (local.set $need (local.get $ts))))))
      ;; Cover zeroing and both split headers before the first destructive write.
      (local.set $tw (call $hp_direct_span (local.get $target) (local.get $ts)))
      (if (i32.eqz (local.get $tw)) (then (return (i32.const 0))))
      (if (i32.gt_u (local.get $need)
            (i32.sub (i32.sub (i32.atomic.load offset=8 (local.get $tr)) (i32.atomic.load (local.get $tr)))
              (i32.atomic.load offset=12 (local.get $tr))))
        (then (if (i32.eqz (local.get $bump)) (then (return (i32.const 0))))))))
    (if (local.get $claim_wa) (then
      (if (i32.ne (i32.atomic.rmw.cmpxchg (local.get $claim_wa)
            (local.get $claim_raw) (i32.and (local.get $claim_raw) (i32.const -8)))
          (local.get $claim_raw)) (then (return (i32.const 0))))))
    ;; Apply has no fallible calls, callbacks, paging or waits. Writer peers
    ;; may charge distinct owned blocks concurrently; use atomic arithmetic.
    ;; The legacy miss summary does not describe bound lists.
    (call $heap_fl_forget)
    (if (i32.eq (local.get $kind) (i32.const 1))
      (then
        (if (i32.le_u (local.get $ts) (global.get $HEAP_BIN_MAX))
          (then (call $hp_bin_push (local.get $target) (local.get $tw) (local.get $ts)))
          (else
            (i32.store offset=4 (local.get $tw) (global.get $free_list))
            (global.set $free_list (local.get $target))))
        (drop (i32.atomic.rmw.sub offset=12 (local.get $tr) (local.get $ts)))
        (global.set $heap_stat_frees (i32.add (global.get $heap_stat_frees) (i32.const 1)))
        (return (i32.const 1))))
    (local.set $ptr (local.get $target))
    (if (local.get $bump)
      (then
        (i32.store (local.get $tw) (local.get $need))
        (global.set $heap_ptr (i32.add (local.get $target) (local.get $need)))
        (i32.atomic.store offset=8 (local.get $tr) (global.get $heap_ptr)))
      (else
        (if (local.get $bin_choice) (then
          (local.set $i (i32.sub (local.get $bin_choice) (i32.const 1)))
          (local.set $bv (call $heap_bin_get (local.get $i)))
          (local.set $next (i32.load offset=4 (local.get $tw)))
          (call $heap_bin_set (local.get $i)
            (if (result i64) (local.get $next)
              (then (i64.or (i64.and (local.get $bv) (i64.const 0xFFFFFFFF00000000)) (i64.extend_i32_u (local.get $next))))
              (else (i64.const 0))))))
        (if (i32.ge_u (local.get $rem) (i32.const 16))
          (then
            (i32.store (local.get $tw) (local.get $rem))
            (if (local.get $bin_choice) (then
              (call $hp_bin_push (local.get $target) (local.get $tw) (local.get $rem))))
            (local.set $ptr (i32.add (local.get $target) (local.get $rem)))
            (local.set $tw (i32.add (local.get $tw) (local.get $rem)))
            (i32.store (local.get $tw) (local.get $need)))
          (else
            (local.set $next (i32.load offset=4 (local.get $tw)))
            (if (i32.eqz (local.get $bin_choice)) (then
              (if (local.get $chosen_prev)
                (then (i32.store offset=4 (local.get $chosen_prev) (local.get $next)))
                (else (global.set $free_list (local.get $next))))))))
        (memory.fill (i32.add (local.get $tw) (i32.const 4)) (i32.const 0) (i32.sub (local.get $need) (i32.const 4)))))
    ;; A block above the bin ceiling cannot come from a bin. All bin nodes
    ;; and exact terminal tails were proved alongside the ordinary allocation
    ;; plan, including cross-chain exclusion. Splice AFTER ordinary removal/
    ;; splitting, so its saved predecessor/root plan cannot be invalidated.
    ;; No translation here: every tail's direct header/link span is proved.
    (if (i32.gt_u (local.get $need) (global.get $HEAP_BIN_MAX))
      (then (call $hp_bins_flush_apply)))
    (drop (i32.atomic.rmw.add offset=12 (local.get $tr) (local.get $need)))
    (global.set $heap_stat_allocs (i32.add (global.get $heap_stat_allocs) (i32.const 1)))
    (global.set $heap_stat_steps (i64.add (global.get $heap_stat_steps) (i64.extend_i32_u (local.get $work))))
    (i32.add (local.get $ptr) (i32.const 4)))

  ;; Nonfailing apply ONLY after the complete hp_direct_apply preflight.
  ;; Ascending classes prepend in exactly the never-bound legacy order.
  (func $hp_bins_flush_apply
    (local $i i32) (local $bv i64) (local $tail i32) (local $wa i32)
    (loop $flush
      (local.set $bv (call $heap_bin_get (local.get $i)))
      (if (i64.ne (local.get $bv) (i64.const 0)) (then
        (local.set $tail (i32.wrap_i64 (i64.shr_u (local.get $bv) (i64.const 32))))
        (local.set $wa (i32.add (i32.sub (local.get $tail) (global.get $image_base)) (global.get $GUEST_BASE)))
        (call $heap_fl_forget)
        (i32.store offset=4 (local.get $wa) (global.get $free_list))
        (global.set $free_list (i32.wrap_i64 (local.get $bv)))
        (call $heap_bin_set (local.get $i) (i64.const 0))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $flush (i32.lt_u (local.get $i) (global.get $HEAP_BIN_COUNT)))))

  (func $hp_direct_transition (param $kind i32) (param $value i32) (result i32)
    (local $token i32) (local $answer i32)
    (local.set $token (call $hx_publication_enter))
    (if (i32.eqz (local.get $token)) (then (return (i32.const 0))))
    (local.set $answer (call $hp_direct_apply (local.get $kind) (local.get $value)))
    (call $hx_publication_leave (local.get $token))
    (local.get $answer))

  ;; Free-list allocator. Each allocated block has a 4-byte size header at ptr-4.
  ;; Free blocks: [size:4][next_guest_ptr:4][...]. Min block = 16 bytes.
  ;; Small requests try the bins above first; the rest walk $free_list first-fit
  ;; and fall back to bump allocation when no free block fits.
  (func $heap_alloc (param $size i32) (result i32)
    (local $need i32) (local $ptr i32)
    (local $retried i32) (local $largest i32) (local $scan_steps i32)
    (local $prev_w i32) (local $cur i32) (local $cur_w i32)
    (local $bsz i32) (local $rem i32) (local $steps i32) (local $from_free i32)
    (local $cur_rec i32) (local $bi i32) (local $bv i64) (local $next i32)
    (local $idx_ok i32) (local $walked i32) (local $seen_n i32)
    (local $m1 i32) (local $c1 i32) (local $m2 i32) (local $c2 i32) (local $m3 i32)
    (local $moved i32) (local $saved i32) (local $power i32) (local $lam i32) (local $cycle i32)
    (local $merged i32)
    (if (i32.or (global.get $hx_control) (i32.or (global.get $hx_retired) (i64.ne (global.get $hx_ticket) (i64.const 0))))
      (then (return (call $hp_direct_transition (i32.const 0) (local.get $size)))))
    ;; Refuse huge/overflowing allocations before adding the block header.
    (if (i32.gt_u (local.get $size) (i32.const 0x7FFFFFF0))
      (then
        (call $host_heap_oom_trace (local.get $size) (i32.const 5) (i32.const 0) (i32.const 0))
        (return (i32.const 0))))
    ;; need = align8(size + 4 header), minimum 16
    (local.set $need (i32.and (i32.add (i32.add (local.get $size) (i32.const 4)) (i32.const 7)) (i32.const 0xFFFFFFF8)))
    (if (i32.lt_u (local.get $need) (local.get $size))
      (then
        (call $host_heap_oom_trace (local.get $size) (i32.const 5) (i32.const 0) (i32.const 0))
        (return (i32.const 0))))
    (if (i32.lt_u (local.get $need) (i32.const 16)) (then (local.set $need (i32.const 16))))
    ;; Walk free list (guest pointers)
    (local.set $prev_w (i32.const 0)) ;; 0 = scanning from head
    (local.set $cur (global.get $free_list))
    (block $found (loop $pressure_retry (block $scan
      ;; Large blocks live in an arena of their own ($heap_large_alloc).
      (if (i32.ge_u (local.get $need) (global.get $HEAP_LARGE))
        (then
          (local.set $ptr (call $heap_large_alloc (local.get $need)))
          (br_if $found (i32.ne (local.get $ptr) (i32.const 0)))))
      ;; Exact bin first, then the next larger non-empty one. A bin whose head
      ;; fails validation is dropped whole, as the list walk below cuts itself.
      (if (i32.le_u (local.get $need) (global.get $HEAP_BIN_MAX))
        (then
          (local.set $bi (call $heap_bin_index (local.get $need)))
          (block $bins_done (loop $bin
            (br_if $bins_done (i32.ge_u (local.get $bi) (global.get $HEAP_BIN_COUNT)))
            (local.set $bv (call $heap_bin_get (local.get $bi)))
            (local.set $cur (i32.wrap_i64 (local.get $bv)))
            (if (local.get $cur)
              (then
                (local.set $bsz (i32.shl (i32.add (local.get $bi) (i32.const 2)) (i32.const 3)))
                (if (call $heap_block_bad (local.get $cur) (local.get $bsz))
                  (then (call $heap_bin_set (local.get $bi) (i64.const 0)))
                  (else
                    (local.set $cur_rec (call $heap_arena_find (local.get $cur)))
                    (local.set $cur_w (call $g2w (local.get $cur)))
                    (if (i32.ne (i32.load (local.get $cur_w)) (local.get $bsz))
                      (then (call $heap_bin_set (local.get $bi) (i64.const 0)))
                      (else
                        ;; Pop: the next block becomes head; an emptied bin
                        ;; loses its tail with it.
                        (local.set $next (i32.load offset=4 (local.get $cur_w)))
                        (call $heap_bin_set (local.get $bi)
                          (if (result i64) (local.get $next)
                            (then (i64.or
                              (i64.and (local.get $bv) (i64.const 0xFFFFFFFF00000000))
                              (i64.extend_i32_u (local.get $next))))
                            (else (i64.const 0))))
                        (local.set $rem (i32.sub (local.get $bsz) (local.get $need)))
                        (if (i32.ge_u (local.get $rem) (i32.const 16))
                          (then
                            (i32.store (local.get $cur_w) (local.get $rem))
                            (call $heap_bin_push (local.get $cur) (local.get $rem))
                            (local.set $ptr (i32.add (local.get $cur) (local.get $rem)))
                            (i32.store (call $g2w (local.get $ptr)) (local.get $need)))
                          (else (local.set $ptr (local.get $cur))))
                        (call $heap_arena_charge (local.get $cur_rec)
                          (i32.load (call $g2w (local.get $ptr))))
                        (local.set $from_free (i32.const 1))
                        (br $found)))))))
            (local.set $bi (i32.add (local.get $bi) (i32.const 1)))
            (br $bin)))))
      ;; Certain miss: the summary describes this list and nothing on it can
      ;; hold $need (see $heap_fl_known). Every operand is 0/1.
      (local.set $idx_ok (i32.and (global.get $heap_fl_known)
        (i32.eq (global.get $free_list) (global.get $heap_fl_head))))
      (local.set $walked (i32.const 0))
      (br_if $scan (i32.and (i32.and (local.get $idx_ok) (global.get $heap_fl_skip_enabled))
        (call $heap_fl_certain_miss (local.get $need))))
      ;; Walk, noting the three largest sizes it keeps (m1 > m2 > m3, with
      ;; counts for the first two) for the summary a miss leaves behind.
      (local.set $walked (i32.const 1))
      (local.set $seen_n (i32.const 0))
      (local.set $moved (i32.const 0))
      (local.set $saved (i32.const 0)) (local.set $power (i32.const 1))
      (local.set $lam (i32.const 0)) (local.set $cycle (i32.const 0))
      (local.set $m1 (i32.const 0)) (local.set $c1 (i32.const 0))
      (local.set $m2 (i32.const 0)) (local.set $c2 (i32.const 0))
      (local.set $m3 (i32.const 0))
      (local.set $cur (global.get $free_list))
      (loop $fl
      (br_if $scan (i32.eqz (local.get $cur)))
      ;; A free list is only ever reached by following guest-owned next links,
      ;; so a cycle in it is an unbounded loop inside one WASM call: no block
      ;; budget bounds it, no host import escapes it, and the whole emulator
      ;; wedges with nothing in any log. WordPad's shutdown reaches exactly
      ;; that -- a block freed twice leaves A->B->A -- so the walk detects a
      ;; revisited block with Brent's algorithm (as $heap_chain_tail does) and
      ;; cuts the list there on the way out so the next allocation cannot walk
      ;; into it again. Everything past the cut is leaked, which is strictly
      ;; better than a hang; bump allocation still serves this request, and
      ;; the cut is reported (heap stat 6, host heap_oom_trace reason 7).
      ;; There is no length limit: a list of any length without a revisit is
      ;; walked whole (Morrowind's main list is 150-170K blocks; a 65536-step
      ;; cap here used to cut it and leak every block past the cut). The walk
      ;; unlinks binnable blocks as it passes them, but it is deterministic
      ;; over finite state, so a walk that never ends is eventually periodic
      ;; and Brent still finds the revisit.
      (local.set $steps (i32.add (local.get $steps) (i32.const 1)))
      (if (i32.eq (local.get $cur) (local.get $saved))
        (then
          (if (local.get $prev_w)
            (then (i32.store offset=4 (local.get $prev_w) (i32.const 0)))
            (else (global.set $free_list (i32.const 0))))
          (local.set $cycle (i32.const 1))
          (global.set $heap_stat_cycle_cuts (i32.add (global.get $heap_stat_cycle_cuts) (i32.const 1)))
          (call $host_heap_oom_trace (local.get $need) (i32.const 7) (local.get $cur) (local.get $steps))
          (br $scan)))
      (local.set $lam (i32.add (local.get $lam) (i32.const 1)))
      (if (i32.eq (local.get $lam) (local.get $power))
        (then
          (local.set $saved (local.get $cur))
          (local.set $power (i32.shl (local.get $power) (i32.const 1)))
          (local.set $lam (i32.const 0))))
      ;; Validate the link before reading its header through g2w. The record it
      ;; resolves to is also the one a block taken from here is charged against,
      ;; so the accounting costs no extra scan.
      (local.set $cur_rec (call $heap_arena_find (local.get $cur)))
      (if (i32.eqz (local.get $cur_rec))
        (then
          (if (local.get $prev_w)
            (then (i32.store offset=4 (local.get $prev_w) (i32.const 0)))
            (else (global.set $free_list (i32.const 0))))
          (br $scan)))
      (local.set $cur_w (call $g2w (local.get $cur)))
      (local.set $bsz (i32.load (local.get $cur_w)))
      ;; A free block has to fit inside the arena it claims to live in. Serving
      ;; one that does not is far worse than losing the list: Pawn reaches a
      ;; header reading 0x03d09020, and a 64 MB "fit" is split, handed back as
      ;; a low pointer, and then zeroed by HEAP_ZERO_MEMORY straight through
      ;; the thread cache and everything else the emulator keeps in linear
      ;; memory -- which is why it dies decoding a block of zeros rather than
      ;; anywhere near the heap. The chain's next pointer sits in the same
      ;; block we just decided to distrust, so stop the walk here and bump
      ;; allocate instead of following it.
      (if (call $heap_block_bad (local.get $cur) (local.get $bsz))
        (then
          (if (local.get $prev_w)
            (then (i32.store (i32.add (local.get $prev_w) (i32.const 4)) (i32.const 0)))
            (else (global.set $free_list (i32.const 0))))
          (br $scan)))
      (if (i32.ge_u (local.get $bsz) (local.get $need))
        (then
          ;; Found a fit. Split if remainder >= 16, else use whole block.
          (local.set $rem (i32.sub (local.get $bsz) (local.get $need)))
          (if (i32.ge_u (local.get $rem) (i32.const 16))
            (then
              ;; Shrink free block from the end: free block keeps first (rem) bytes
              (i32.store (local.get $cur_w) (local.get $rem))
              ;; Allocated block starts at cur + rem
              (local.set $ptr (i32.add (local.get $cur) (local.get $rem)))
              (i32.store (call $g2w (local.get $ptr)) (local.get $need))
              ;; A remainder small enough for a bin moves there, so the head of
              ;; this list does not silt up with fragments nothing here can use.
              (if (i32.le_u (local.get $rem) (global.get $HEAP_BIN_MAX))
                (then
                  (if (local.get $prev_w)
                    (then (i32.store offset=4 (local.get $prev_w)
                      (i32.load offset=4 (local.get $cur_w))))
                    (else (global.set $free_list
                      (i32.load offset=4 (local.get $cur_w)))))
                  (call $heap_bin_push (local.get $cur) (local.get $rem)))))
            (else
              ;; Use whole block — unlink from free list
              (local.set $ptr (local.get $cur))
              (if (local.get $prev_w)
                (then (i32.store (i32.add (local.get $prev_w) (i32.const 4))
                  (i32.load (i32.add (local.get $cur_w) (i32.const 4)))))
                (else (global.set $free_list
                  (i32.load (i32.add (local.get $cur_w) (i32.const 4))))))))
          ;; Keep the summary: the block taken here left the list, a split
          ;; kept in place came back at the remainder's size, and binnable
          ;; blocks passed on the way left too (no slot ever counts those).
          (if (local.get $idx_ok)
            (then
              (call $heap_fl_sub (local.get $bsz))
              (if (i32.gt_u (local.get $rem) (global.get $HEAP_BIN_MAX))
                (then (call $heap_fl_add (local.get $rem))))
              (global.set $heap_fl_count (i32.sub (global.get $heap_fl_count)
                ;; rem <= the bin ceiling covers both a whole-block unlink
                ;; (rem < 16) and a remainder that went to its bin.
                (i32.add (local.get $moved)
                  (i32.le_u (local.get $rem) (global.get $HEAP_BIN_MAX)))))
              (global.set $heap_fl_head (global.get $free_list)))
            (else (call $heap_fl_forget)))
          (call $heap_arena_charge (local.get $cur_rec)
            (i32.load (call $g2w (local.get $ptr))))
          (local.set $from_free (i32.const 1))
          (br $found)))
      ;; A binnable block that does not fit leaves the list for its bin as it
      ;; is passed, so a flush (purge, validation, the render handoff) cannot
      ;; leave the list silted with fragments for good. $prev_w stays put.
      (if (i32.le_u (local.get $bsz) (global.get $HEAP_BIN_MAX))
        (then
          (local.set $next (i32.load offset=4 (local.get $cur_w)))
          (if (local.get $prev_w)
            (then (i32.store offset=4 (local.get $prev_w) (local.get $next)))
            (else (global.set $free_list (local.get $next))))
          (call $heap_bin_push (local.get $cur) (local.get $bsz))
          (local.set $moved (i32.add (local.get $moved) (i32.const 1)))
          (local.set $cur (local.get $next))
          (br $fl)))
      (local.set $seen_n (i32.add (local.get $seen_n) (i32.const 1)))
      (if (i32.gt_u (local.get $bsz) (local.get $m1))
        (then
          (local.set $m3 (local.get $m2))
          (local.set $m2 (local.get $m1)) (local.set $c2 (local.get $c1))
          (local.set $m1 (local.get $bsz)) (local.set $c1 (i32.const 1)))
        (else (if (i32.eq (local.get $bsz) (local.get $m1))
          (then (local.set $c1 (i32.add (local.get $c1) (i32.const 1))))
          (else (if (i32.gt_u (local.get $bsz) (local.get $m2))
            (then
              (local.set $m3 (local.get $m2))
              (local.set $m2 (local.get $bsz)) (local.set $c2 (i32.const 1)))
            (else (if (i32.eq (local.get $bsz) (local.get $m2))
              (then (local.set $c2 (i32.add (local.get $c2) (i32.const 1))))
              (else (if (i32.gt_u (local.get $bsz) (local.get $m3))
                (then (local.set $m3 (local.get $bsz))))))))))))
      (local.set $prev_w (local.get $cur_w))
      (local.set $cur (i32.load (i32.add (local.get $cur_w) (i32.const 4))))
      (br $fl)))
      ;; Every exit from the walk -- the end of the list or a cut at a bad
      ;; block -- leaves exactly the blocks it counted on the list. Record
      ;; them before the bump path below, whose arena retirement frees through
      ;; $heap_free_impl and so keeps the summary current. A cut at a cycle
      ;; may have counted blocks on the loop twice, so it leaves the summary
      ;; unknown. An empty slot is 0, which m1/m2 are when the list has fewer
      ;; sizes.
      (if (local.get $walked)
        (then
          (global.set $heap_fl_known (i32.eqz (local.get $cycle)))
          (global.set $heap_fl_head (global.get $free_list))
          (global.set $heap_fl_count (local.get $seen_n))
          (global.set $heap_fl_top0 (i64.or (i64.shl (i64.extend_i32_u (local.get $c1)) (i64.const 32))
            (i64.extend_i32_u (local.get $m1))))
          (global.set $heap_fl_top1 (i64.or (i64.shl (i64.extend_i32_u (local.get $c2)) (i64.const 32))
            (i64.extend_i32_u (local.get $m2))))
          (global.set $heap_fl_top2 (i64.const 0))
          (global.set $heap_fl_top3 (i64.const 0))
          (global.set $heap_fl_floor (local.get $m3)))
        (else (global.set $heap_stat_miss_skips
          (i32.add (global.get $heap_stat_miss_skips) (i32.const 1)))))
      (global.set $heap_stat_misses (i32.add (global.get $heap_stat_misses) (i32.const 1)))
      (global.set $heap_stat_miss_steps (i64.add (global.get $heap_stat_miss_steps) (i64.extend_i32_u (local.get $steps))))
      ;; Coalesce-on-miss (src/09ai-d3d-render-lifetime.wat): merge adjacent
      ;; free blocks once and walk again before growing the heap.
      (if (i32.eqz (local.get $merged))
        (then
          (if (call $heap_miss_should_merge (local.get $need))
            (then
              (local.set $merged (i32.const 1))
              (if (call $heap_miss_merge)
                (then
                  (local.set $prev_w (i32.const 0))
                  (local.set $scan_steps (i32.add (local.get $scan_steps) (local.get $steps)))
                  (local.set $steps (i32.const 0))
                  (br $pressure_retry)))))))
      ;; No free block found — bump allocate inside this instance's arena.
      ;; When the arena is exhausted (or was never reserved) take another chunk
      ;; from the shared cursor. If the low window itself is spent, spill to the
      ;; sparse high arena: low guest memory must not run into the emulator's own
      ;; decoded-code cache. Pawn-style chess engines ask for 64 MB transposition
      ;; tables that land here; returning 0 lets the app handle OOM.
      (if (i32.or
            (i32.eqz (global.get $heap_ptr))
            (i32.or
              ;; overflow of ptr + need
              (i32.lt_u
                (i32.add (global.get $heap_ptr) (local.get $need))
                (global.get $heap_ptr))
              (i32.gt_u
                (i32.add (global.get $heap_ptr) (local.get $need))
                (global.get $heap_end))))
        (then
          (if (i32.eqz (call $heap_low_reserve (local.get $need)))
            (then
              (local.set $ptr (call $heap_sparse_alloc (local.get $need)))
              (if (local.get $ptr)
                (then (br $found))
                (else
                  ;; Existing bump/reservation/reclaim paths failed. Coalesce
                  ;; only our safely validated free extents, once, then retry
                  ;; the ordinary serving path without recursive allocation.
                  (if (i32.eqz (local.get $retried))
                    (then
                      (local.set $retried (i32.const 1))
                      (local.set $largest (call $heap_compact_free_list_bounded
                        (i32.const 262144)))
                      (if (i32.and
                            (i32.ge_s (local.get $largest) (i32.const 0))
                            (i32.ge_u (local.get $largest)
                              (i32.sub (local.get $need) (i32.const 4))))
                        (then
                          (local.set $prev_w (i32.const 0))
                          (local.set $scan_steps (i32.add (local.get $scan_steps) (local.get $steps)))
                          (local.set $steps (i32.const 0))
                          (br $pressure_retry)))))
                  (call $host_heap_oom_trace (local.get $need) (i32.const 1) (i32.const 0) (i32.const 0))
                  (return (i32.const 0))))))))
      (local.set $ptr (global.get $heap_ptr))
      (i32.store (call $g2w (local.get $ptr)) (local.get $need))
      (global.set $heap_ptr (i32.add (global.get $heap_ptr) (local.get $need)))
      (call $heap_arena_charge (global.get $heap_arena_record) (local.get $need))
      (i32.atomic.store offset=8 (global.get $heap_arena_record) (global.get $heap_ptr))))
    (global.set $heap_stat_allocs (i32.add (global.get $heap_stat_allocs) (i32.const 1)))
    (global.set $heap_stat_steps (i64.add (global.get $heap_stat_steps)
      (i64.extend_i32_u (i32.add (local.get $steps) (local.get $scan_steps)))))
    ;; A recycled block still holds whatever the last owner left in it -- and,
    ;; at offset 4, this allocator's own free-list next pointer. Bump space is
    ;; zero because every arena chunk is committed zeroed, so before this the
    ;; same HeapAlloc handed back zeros early in a process and stale bytes once
    ;; the free list filled up. Programs are written against the second half of
    ;; that never happening: a Windows process that asks for a large block gets
    ;; fresh committed pages, so a structure that is only written where it is
    ;; used reads zero everywhere else. Black & White 2's land loader is one --
    ;; its 128x128 spatial grid (16384 cells x 12 bytes) is populated lazily and
    ;; never cleared, and served from recycled memory 2208 of its cells came
    ;; back holding a free-list link where a NULL vector should be, after which
    ;; the query at 0x9e5272 scanned guest address i*4 forever. Repairing those
    ;; cells in a live wedged process moved EIP straight out of that loop, which
    ;; is what makes this the fix rather than a guess.
    ;; Sparse arena pages need not have adjacent backing. Clear guest bytes,
    ;; otherwise a recycled block can wipe a different live allocation.
    (if (local.get $from_free)
      (then (call $guest_memset
        (i32.add (local.get $ptr) (i32.const 4)) (i32.const 0)
        (i32.sub (local.get $need) (i32.const 4)))))
    ;; Return guest pointer past the size header
    (i32.add (local.get $ptr) (i32.const 4)))

  ;; Shrink a live allocation in place without allocating or moving its prefix.
  ;; Internal callers use this after constructing a bounded worst-case buffer.
  ;; Returns the original guest pointer, or zero for an invalid block/growth.
  ;; The original arena still covers both headers; only the unused suffix moves
  ;; to this instance's free list. Sub-minimum suffixes remain padding.
  ;;
  ;; A block that is its whole $heap_large_alloc arena is left whole. Splitting
  ;; it carves the arena, and a carved arena is one neither $heap_free (large
  ;; list) nor $heap_arena_release_free recognises any more: the freed block
  ;; went to the small free list, the next request of the same size reserved
  ;; a fresh range, and the table filled with dead arenas. The software D3D9
  ;; backend compacts every ~852 KB draw context this way, and in
  ;; Black & White 2's render worker that was ~30% of its CPU -- a linear
  ;; address-space search ($virtual_range_edge_locked) plus a full release
  ;; scan on every registration (docs/re-notes/black-white-2.md). The tail
  ;; is no loss: only this instance's small allocations could have used it.
  ;; Resident shrink/realloc owns one writer depth for the COMPLETE operation.
  ;; The existing pure validation planner proves all authoritative arena extents,
  ;; charges, bins and ordinary lists, including late malformed nodes and aliases.
  ;; Its aggregate262144 budget is unchanged. Allocation then uses the existing
  ;; independently bounded resident planner; refusal there still precedes every
  ;; mutation. No allocation/free sequence with a fallible post-allocation free.
  ;; The sum of both bounded proofs is at most524288 visits, plus at most1024
  ;; already-validated registry rows to locate the old charge. No partial proof
  ;; is restarted. Apply only uses proved direct spans and private list roots.
  ;; Callers MUST own the allocation being resized and execute this instance
  ;; serially. The writer count excludes readers, not peer writers; neither a
  ;; header nor arena charge establishes live allocation ownership. A complete
  ;; locally accounted view deliberately refuses unobservable peer-private frees.
  ;; Global tags, large targets, sparse/refill/control lifecycles are unsupported.
  (func $hsr_transition (param $ptr i32) (param $size i32) (param $flags i32)
      (param $shrink i32) (result i32)
    (local $token i32) (local $answer i32)
    (local.set $token (call $hx_publication_enter))
    (if (i32.eqz (local.get $token)) (then (return (i32.const 0))))
    (local.set $answer (call $hsr_apply (local.get $ptr) (local.get $size)
      (local.get $flags) (local.get $shrink)))
    (call $hx_publication_leave (local.get $token))
    (local.get $answer))

  (func $hsr_apply (param $ptr i32) (param $size i32) (param $flags i32)
      (param $shrink i32) (result i32)
    (local $block i32) (local $wa i32) (local $raw i32) (local $need i32)
    (local $remaining i32) (local $tail i32) (local $rec i32) (local $i i32)
    (local $new i32) (local $nw i32)
    (if (i32.or (i32.gt_u (local.get $size) (i32.const 0x7FFFFFF0))
          (i32.ne (i32.and (local.get $flags) (i32.const -65)) (i32.const 0)))
      (then (return (i32.const 0))))
    (if (i32.and (i32.ne (local.get $shrink) (i32.const 0)) (i32.eqz (local.get $ptr)))
      (then (return (i32.const 0))))
    ;; Pure plan, NOT reader admission or a reader-to-writer upgrade. Writer
    ;; ownership remains held across proof, allocation, copy and old-tail/free.
    (if (i32.eqz (call $heap_validation_plan (i32.const 0) (local.get $ptr)
          (i32.const 0) (global.get $PROCESS_HEAP_HANDLE)))
      (then (return (i32.const 0))))
    (if (local.get $ptr) (then
      (local.set $block (i32.sub (local.get $ptr) (i32.const 4)))
      (local.set $wa (call $hp_direct_span (local.get $block) (i32.const 8)))
      (local.set $raw (i32.atomic.load (local.get $wa)))
      (if (i32.or (i32.ne (i32.and (local.get $raw) (i32.const 7)) (i32.const 0))
            (i32.ge_u (local.get $raw) (global.get $HEAP_LARGE)))
        (then (return (i32.const 0))))
      (local.set $wa (call $hp_direct_span (local.get $block) (local.get $raw)))
      (if (i32.eqz (local.get $wa)) (then (return (i32.const 0))))
      ;; All rows and unique membership were proved above. Locate that exact
      ;; charge without rerunning membership or guessing the current bump arena.
      (block $located (loop $rows
        (local.set $rec (i32.add (global.get $HEAP_ARENAS)
          (i32.add (i32.const 16) (i32.shl (local.get $i) (i32.const 4)))))
        (br_if $located (i32.and (i32.ne (i32.atomic.load (local.get $rec)) (i32.const 0))
          (i32.and (i32.ge_u (local.get $block) (i32.atomic.load (local.get $rec)))
            (i32.lt_u (local.get $block) (i32.atomic.load offset=8 (local.get $rec))))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br_if $rows (i32.lt_u (local.get $i) (i32.atomic.load (global.get $HEAP_ARENAS))))))))
    (if (local.get $shrink) (then
      (local.set $need (i32.and (i32.add (local.get $size) (i32.const 11)) (i32.const -8)))
      (if (i32.lt_u (local.get $need) (i32.const 16)) (then (local.set $need (i32.const 16))))
      (if (i32.gt_u (local.get $need) (local.get $raw)) (then (return (i32.const 0))))
      (local.set $remaining (i32.sub (local.get $raw) (local.get $need)))
      (if (i32.ge_u (local.get $remaining) (i32.const 16)) (then
        ;; No more refusals, imports, paging, callbacks or admission in apply.
        (local.set $tail (i32.add (local.get $block) (local.get $need)))
        (i32.store (local.get $wa) (local.get $need))
        (i32.store (i32.add (local.get $wa) (local.get $need)) (local.get $remaining))
        (if (i32.le_u (local.get $remaining) (global.get $HEAP_BIN_MAX))
          (then (call $hp_bin_push (local.get $tail)
            (i32.add (local.get $wa) (local.get $need)) (local.get $remaining)))
          (else
            (i32.store offset=4 (i32.add (local.get $wa) (local.get $need)) (global.get $free_list))
            (global.set $free_list (local.get $tail))))
        (drop (i32.atomic.rmw.sub offset=12 (local.get $rec) (local.get $remaining)))
        (global.set $heap_stat_frees (i32.add (global.get $heap_stat_frees) (i32.const 1)))))
      (return (local.get $ptr))))
    ;; Legacy realloc keeps the entire existing block on equal/smaller size.
    (if (i32.and (i32.ne (local.get $ptr) (i32.const 0))
          (i32.le_u (local.get $size) (i32.sub (local.get $raw) (i32.const 4))))
      (then (return (local.get $ptr))))
    (local.set $new (call $hp_direct_apply (i32.const 0) (local.get $size)))
    (if (i32.eqz (local.get $new)) (then (return (i32.const 0))))
    ;; Resident allocation succeeded. The complete proof established old live
    ;; exclusion, disjoint destination, every root/tail and both full spans.
    ;; Translate affinely, with no fallible operation after allocation commits.
    (local.set $nw (i32.add (i32.sub (local.get $new) (global.get $image_base)) (global.get $GUEST_BASE)))
    (if (i32.and (local.get $flags) (i32.const 64)) (then
      (memory.fill (local.get $nw) (i32.const 0) (local.get $size))))
    (if (local.get $ptr) (then
      (memory.copy (local.get $nw) (i32.add (local.get $wa) (i32.const 4))
        (i32.sub (local.get $raw) (i32.const 4)))
      (if (i32.le_u (local.get $raw) (global.get $HEAP_BIN_MAX))
        (then (call $hp_bin_push (local.get $block) (local.get $wa) (local.get $raw)))
        (else
          (i32.store offset=4 (local.get $wa) (global.get $free_list))
          (global.set $free_list (local.get $block))))
      (drop (i32.atomic.rmw.sub offset=12 (local.get $rec) (local.get $raw)))
      (global.set $heap_stat_frees (i32.add (global.get $heap_stat_frees) (i32.const 1)))))
    (local.get $new))

  (func $heap_shrink (param $guest_ptr i32) (param $size i32) (result i32)
    (local $block i32) (local $wa i32) (local $old i32) (local $need i32)
    (local $tail i32) (local $remaining i32) (local $rec i32)
    (if (call $hp_was_bound) (then
      (return (call $hsr_transition (local.get $guest_ptr) (local.get $size) (i32.const 0) (i32.const 1)))))
    (if (i32.or (i32.eqz (local.get $guest_ptr))
      (i32.gt_u (local.get $size) (i32.const 0x7FFFFFF0))) (then (return (i32.const 0))))
    (local.set $block (i32.sub (local.get $guest_ptr) (i32.const 4)))
    (local.set $rec (call $heap_arena_find (local.get $block)))
    (if (i32.eqz (local.get $rec)) (then (return (i32.const 0))))
    (local.set $wa (call $g2w (local.get $block)))
    (local.set $old (i32.load (local.get $wa)))
    (if (call $heap_block_bad (local.get $block) (local.get $old)) (then (return (i32.const 0))))
    (local.set $need (i32.and (i32.add (local.get $size) (i32.const 11)) (i32.const -8)))
    (if (i32.lt_u (local.get $need) (i32.const 16)) (then (local.set $need (i32.const 16))))
    (if (i32.gt_u (local.get $need) (local.get $old)) (then (return (i32.const 0))))
    ;; The same whole-arena test $heap_free_impl uses to pick the large list.
    (if (i32.and
          (i32.ge_u (local.get $old) (global.get $HEAP_LARGE))
          (i32.and
            (i32.eq (i32.atomic.load (local.get $rec)) (local.get $block))
            (i32.eq (i32.load offset=4 (local.get $rec))
              (i32.add (local.get $block) (local.get $old)))))
      (then (return (local.get $guest_ptr))))
    (local.set $remaining (i32.sub (local.get $old) (local.get $need)))
    (if (i32.ge_u (local.get $remaining) (i32.const 16)) (then
      (local.set $tail (i32.add (local.get $block) (local.get $need)))
      (i32.store (local.get $wa) (local.get $need))
      (i32.store (call $g2w (local.get $tail)) (local.get $remaining))
      (call $heap_free (i32.add (local.get $tail) (i32.const 4)))))
    (local.get $guest_ptr))

  ;; Return a block to this instance's free list. require_global uses the exact
  ;; arena walk above and atomically claims GLOBAL_LIVE before mutating the
  ;; list, so two workers cannot both successfully GlobalFree the same handle.
  (func $heap_free_impl (param $guest_ptr i32) (param $require_global i32) (result i32)
    (local $block i32) (local $w i32) (local $raw i32) (local $size i32)
    (local $cur i32) (local $steps i32) (local $rec i32)
    (if (i32.or (global.get $hx_control) (i32.or (global.get $hx_retired) (i64.ne (global.get $hx_ticket) (i64.const 0))))
      (then
        (if (local.get $require_global) (then
          (return (call $hg_transition (i32.const 4) (local.get $guest_ptr)))))
        (return (call $hp_direct_transition (i32.const 1) (local.get $guest_ptr)))))
    (if (i32.eqz (local.get $guest_ptr)) (then (return (i32.const 0))))
    (local.set $block (i32.sub (local.get $guest_ptr) (i32.const 4)))
    (if (local.get $require_global)
      (then
        (local.set $size
          (call $heap_global_block_size (local.get $guest_ptr) (i32.const 1)))
        (if (i32.eqz (local.get $size)) (then (return (i32.const 0))))))
    (local.set $rec (call $heap_arena_find (local.get $block)))
    (if (i32.eqz (local.get $rec)) (then (return (i32.const 0))))
    (local.set $w (call $g2w (local.get $block)))
    (if (i32.eqz (local.get $require_global))
      (then
        (local.set $raw (i32.atomic.load (local.get $w)))
        ;; Generic frees retain the allocator's original strict aligned-size
        ;; contract. A tagged block must be claimed through heap_global_free;
        ;; otherwise an arbitrary corrupted odd size would become a plausible
        ;; Global marker and bypass the malformed-header protection.
        (if (i32.and (local.get $raw) (i32.const 7))
          (then (return (i32.const 0))))
        (local.set $size (local.get $raw))))
    (if (call $heap_block_bad (local.get $block) (local.get $size))
      (then (return (i32.const 0))))
    (call $page_watch_write_guest (local.get $block) (local.get $size))
    ;; A block that is its whole sparse arena came from $heap_large_alloc. It
    ;; goes on the large list, which only $heap_large_alloc reads, so no small
    ;; allocation ever carves it. Its arena's live count drops to zero, which
    ;; is what lets $heap_arena_release_free hand it back under pressure.
    (if (i32.and
          (i32.ge_u (local.get $size) (global.get $HEAP_LARGE))
          (i32.and
            (i32.eq (i32.atomic.load (local.get $rec)) (local.get $block))
            (i32.eq (i32.load offset=4 (local.get $rec))
              (i32.add (local.get $block) (local.get $size)))))
      (then
        (local.set $cur (global.get $heap_large_free))
        (block $large_checked (loop $large_scan
          (br_if $large_checked (i32.eqz (local.get $cur)))
          (br_if $large_checked (i32.gt_u (local.get $steps) (i32.const 64)))
          (if (i32.eq (local.get $cur) (local.get $block))
            (then (return (i32.const 0))))
          (if (i32.eqz (call $heap_arena_find (local.get $cur))) (then (br $large_checked)))
          (local.set $cur (i32.load offset=4 (call $g2w (local.get $cur))))
          (local.set $steps (i32.add (local.get $steps) (i32.const 1)))
          (br $large_scan)))
        (i32.store offset=4 (local.get $w) (global.get $heap_large_free))
        (global.set $heap_large_free (local.get $block))
        (global.set $heap_stat_frees (i32.add (global.get $heap_stat_frees) (i32.const 1)))
        (call $heap_arena_charge (local.get $rec) (i32.sub (i32.const 0) (local.get $size)))
        (return (i32.const 1))))
    ;; Linking a block that is already on the list is what makes the list
    ;; cyclic: free(B) with head A, then free(A) again, and A->B->A. Real
    ;; programs do it -- WordPad's shutdown does -- so refuse the second link
    ;; instead of building the cycle. The scan is bounded because the duplicate
    ;; is always near the head in practice (the two frees are close together);
    ;; a deeper one still cannot hang, because $heap_alloc's walk is bounded
    ;; and cuts the list when it trips.
    ;; A binned size is checked against, and goes to, its own bin instead.
    (if (i32.le_u (local.get $size) (global.get $HEAP_BIN_MAX))
      (then
        (local.set $cur (i32.wrap_i64
          (call $heap_bin_get (call $heap_bin_index (local.get $size)))))
        (block $bin_checked (loop $bin_scan
          (br_if $bin_checked (i32.eqz (local.get $cur)))
          (br_if $bin_checked (i32.gt_u (local.get $steps) (i32.const 64)))
          (if (i32.eq (local.get $cur) (local.get $block))
            (then (return (i32.const 0))))
          (if (i32.eqz (call $heap_arena_find (local.get $cur))) (then (br $bin_checked)))
          (local.set $cur (i32.load offset=4 (call $g2w (local.get $cur))))
          (local.set $steps (i32.add (local.get $steps) (i32.const 1)))
          (br $bin_scan)))
        (call $heap_bin_push (local.get $block) (local.get $size))
        (call $heap_note_freed (local.get $size))
        (global.set $heap_stat_frees (i32.add (global.get $heap_stat_frees) (i32.const 1)))
        (call $heap_arena_charge (local.get $rec) (i32.sub (i32.const 0) (local.get $size)))
        (return (i32.const 1))))
    (local.set $cur (global.get $free_list))
    (block $checked (loop $scan
      (br_if $checked (i32.eqz (local.get $cur)))
      (br_if $checked (i32.gt_u (local.get $steps) (i32.const 64)))
      (if (i32.eq (local.get $cur) (local.get $block))
        (then (return (i32.const 0))))
      (if (i32.eqz (call $heap_arena_find (local.get $cur))) (then (br $checked)))
      (local.set $cur (i32.load offset=4 (call $g2w (local.get $cur))))
      (local.set $steps (i32.add (local.get $steps) (i32.const 1)))
      (br $scan)))
    ;; Ownership transfers to the freeing instance. The producer's bump cursor
    ;; already passed this block; its private free list never contained it.
    ;; One more block on the list the miss summary describes ($heap_fl_known).
    ;; The walk has no length limit, so neither does the summary.
    (if (i32.and (global.get $heap_fl_known)
          (i32.eq (global.get $free_list) (global.get $heap_fl_head)))
      (then
        (global.set $heap_fl_head (local.get $block))
        (global.set $heap_fl_count (i32.add (global.get $heap_fl_count) (i32.const 1)))
        (call $heap_fl_add (local.get $size)))
      (else (call $heap_fl_forget)))
    ;; Prepend to free list: store next = old head
    (i32.store (i32.add (local.get $w) (i32.const 4)) (global.get $free_list))
    (global.set $free_list (local.get $block))
    (call $heap_note_freed (local.get $size))
    (global.set $heap_stat_frees (i32.add (global.get $heap_stat_frees) (i32.const 1)))
    (call $heap_arena_charge (local.get $rec) (i32.sub (i32.const 0) (local.get $size)))
    (i32.const 1))

  ;; Existing internal callers keep the same void, lock-free API.
  (func $heap_free (param $guest_ptr i32)
    (drop (call $heap_free_impl (local.get $guest_ptr) (i32.const 0))))

  (func $heap_global_free (param $guest_ptr i32) (result i32)
    (call $heap_free_impl (local.get $guest_ptr) (i32.const 1)))

;; DC record offsets: hdc, pen, brush, pos x/y, text/bk colors, bk mode,
  ;; text align, map mode, window origin/extents, viewport origin/extents,
  ;; ROP2, polygon fill mode, stretch mode, bitmap, font, reserved.
  (global $gdi_dc_state_hint (mut i32) (i32.const 0))
(func (export "test_gdi_object_adopt") (param i32) (param i32) (param i32)
        (param i32) (param i32) (param i32) (result i32)
    (call $gdi_object_adopt (local.get 0) (local.get 1) (local.get 2)
      (local.get 3) (local.get 4) (local.get 5)))
  (func (export "test_gdi_object_type") (param i32) (result i32)
    (call $gdi_object_type (local.get 0)))
  (func (export "test_gdi_object_delete") (param i32) (result i32)
    (call $gdi_object_delete (local.get 0)))
  (func (export "test_gdi_dc_get_field") (param i32) (param i32) (param i32) (result i32)
    (call $gdi_dc_get_field (local.get 0) (local.get 1) (local.get 2)))
  (func (export "test_gdi_dc_set_field") (param i32) (param i32) (param i32) (param i32) (result i32)
    (call $gdi_dc_set_field (local.get 0) (local.get 1) (local.get 2) (local.get 3)))
  (func (export "test_gdi_dc_aux_get") (param i32) (param i32) (param i32) (result i32)
    (call $gdi_dc_aux_get (local.get 0) (local.get 1) (local.get 2)))
  (func (export "test_gdi_dc_aux_set") (param i32) (param i32) (param i32) (param i32) (result i32)
    (call $gdi_dc_aux_set (local.get 0) (local.get 1) (local.get 2) (local.get 3)))
  (func (export "test_gdi_dc_select_owned_object") (param i32) (param i32) (result i32)
    (call $gdi_dc_select_owned_object (local.get 0) (local.get 1)))
  (func (export "test_gdi_dc_save") (param i32) (result i32)
    (call $gdi_dc_save (local.get 0)))
  (func (export "test_gdi_dc_restore") (param i32) (param i32) (result i32)
    (call $gdi_dc_restore (local.get 0) (local.get 1)))
  (func (export "test_gdi_surface_descriptor") (param i32) (param i32) (result i32)
    (call $gdi_surface_descriptor (local.get 0) (local.get 1)))
  (func (export "test_gdi_dx_dc_bind") (param i32) (result i32)
    (call $gdi_dx_dc_bind (local.get 0)))
  (func (export "test_gdi_dx_dc_release") (param i32)
    (call $gdi_dx_dc_release (local.get 0)))

;; heap_realloc: reallocate a heap block (guest ptrs)
  ;; Returns new guest pointer (or 0 on failure). Copies old data, frees old block.
  ;; flags: bit 6 = LMEM_ZEROINIT/GMEM_ZEROINIT
  (func $heap_realloc (param $old_ptr i32) (param $new_size i32) (param $flags i32) (result i32)
    (local $new_ptr i32) (local $old_header i32)
    (local $old_block_size i32) (local $old_data_size i32) (local $copy_size i32)
    (if (call $hp_was_bound) (then
      (return (call $hsr_transition (local.get $old_ptr) (local.get $new_size) (local.get $flags) (i32.const 0)))))
    ;; If old_ptr is NULL, just allocate
    (if (i32.eqz (local.get $old_ptr))
      (then
        (local.set $new_ptr (call $heap_alloc (local.get $new_size)))
        (if (i32.and (local.get $flags) (i32.const 0x40))
          (then (if (local.get $new_ptr)
            (then (call $guest_memset (local.get $new_ptr) (i32.const 0) (local.get $new_size))))))
        (return (local.get $new_ptr))))
    ;; Read old block size from header at [ptr-4] (includes 4-byte header)
    (local.set $old_header
      (call $gl32 (i32.sub (local.get $old_ptr) (i32.const 4))))
    (local.set $old_block_size (i32.and (local.get $old_header) (i32.const -8)))
    (local.set $old_data_size (i32.sub (local.get $old_block_size) (i32.const 4)))
    ;; If already big enough, return same pointer
    (if (i32.le_u (local.get $new_size) (local.get $old_data_size))
      (then (return (local.get $old_ptr))))
    ;; Allocate new block
    (local.set $new_ptr (call $heap_alloc (local.get $new_size)))
    (if (i32.eqz (local.get $new_ptr)) (then (return (i32.const 0))))
    ;; Copy old data
    (local.set $copy_size (local.get $old_data_size))
    (if (i32.gt_u (local.get $copy_size) (local.get $new_size))
      (then (local.set $copy_size (local.get $new_size))))
    (call $guest_memmove (local.get $new_ptr) (local.get $old_ptr) (local.get $copy_size))
    ;; Zero new portion if ZEROINIT flag set
    (if (i32.and (local.get $flags) (i32.const 0x40))
      (then (call $guest_memset
        (i32.add (local.get $new_ptr) (local.get $copy_size)) (i32.const 0)
        (i32.sub (local.get $new_size) (local.get $copy_size)))))
    ;; Free old block
    (if (i32.and (local.get $old_header) (i32.const 1))
      (then (drop (call $heap_global_free (local.get $old_ptr))))
      (else (call $heap_free (local.get $old_ptr))))
    (local.get $new_ptr))

  ;; GlobalReAlloc requires explicit private allocation ownership and serial
  ;; instance execution, as do the direct resize transactions. A tag/header/
  ;; charge is NOT an owner identity; writer participation excludes readers,
  ;; NOT peer writers. GlobalLock's raw pointer has no durable lease.
  ;; Refuse nested callers rather than inheriting an unproved composite scope.
  (func $hgr_transition (param $ptr i32) (param $size i32) (param $flags i32) (result i32)
    (local $token i32) (local $answer i32)
    (if (global.get $hx_depth) (then (return (i32.const 0))))
    (local.set $token (call $hx_publication_enter))
    (if (i32.eqz (local.get $token)) (then (return (i32.const 0))))
    (local.set $answer (call $hgr_apply (local.get $ptr) (local.get $size) (local.get $flags)))
    (call $hx_publication_leave (local.get $token))
    (local.get $answer))

  (func $hgr_apply (param $ptr i32) (param $size i32) (param $flags i32) (result i32)
    (local $block i32) (local $wa i32) (local $raw i32) (local $old i32)
    (local $rec i32) (local $i i32) (local $new i32) (local $nw i32)
    ;; Fixed direct handles only. Preserve legacy fitting/zero-size behavior;
    ;; GMEM_MODIFY, MOVEABLE and every other unimplemented flag refuse intact.
    (if (i32.or (i32.eqz (local.get $ptr))
          (i32.or (i32.gt_u (local.get $size) (i32.const 0x7FFFFFF0))
            (i32.ne (i32.and (local.get $flags) (i32.const -65)) (i32.const 0))))
      (then (return (i32.const 0))))
    ;; Unchanged aggregate262144 proof includes EVERY arena/header successor,
    ;; bin/tail/NULL, ordinary list, aliases and exact live charge, before claim.
    (if (i32.eqz (call $heap_validation_plan (i32.const 0) (local.get $ptr)
          (i32.const 0) (global.get $PROCESS_HEAP_HANDLE)))
      (then (return (i32.const 0))))
    (local.set $block (i32.sub (local.get $ptr) (i32.const 4)))
    (local.set $wa (call $hp_direct_span (local.get $block) (i32.const 8)))
    (local.set $raw (i32.atomic.load (local.get $wa)))
    (local.set $old (i32.and (local.get $raw) (i32.const -8)))
    (if (i32.or (i32.eqz (i32.and (local.get $raw) (i32.const 1)))
          (i32.ge_u (local.get $old) (global.get $HEAP_LARGE)))
      (then (return (i32.const 0))))
    (if (i32.eqz (call $hp_direct_span (local.get $block) (local.get $old)))
      (then (return (i32.const 0))))
    ;; Locate the exact charge in at most1024 already-proved registry rows.
    ;; The current bump arena is not necessarily the old allocation's arena.
    (block $located (loop $rows
      (local.set $rec (i32.add (global.get $HEAP_ARENAS)
        (i32.add (i32.const 16) (i32.shl (local.get $i) (i32.const 4)))))
      (br_if $located (i32.and (i32.ne (i32.atomic.load (local.get $rec)) (i32.const 0))
        (i32.and (i32.ge_u (local.get $block) (i32.atomic.load (local.get $rec)))
          (i32.lt_u (local.get $block) (i32.atomic.load offset=8 (local.get $rec))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $rows (i32.lt_u (local.get $i) (i32.atomic.load (global.get $HEAP_ARENAS))))))
    (if (i32.le_u (local.get $size) (i32.sub (local.get $old) (i32.const 4))) (then
      (if (i32.ne (i32.atomic.rmw.cmpxchg (local.get $wa) (local.get $raw) (local.get $old))
            (local.get $raw)) (then (return (i32.const 0))))
      ;; Successful claim: no fallible operation follows; retained extent and
      ;; payload are unchanged, including GMEM_ZEROINIT on a fitting request.
      (drop (i32.atomic.rmw.or (local.get $wa) (i32.const 1)))
      (return (local.get $ptr))))
    ;; Independent allocation ceiling remains262144. Its complete plan runs
    ;; before the claim; failed plan or CAS cannot change tag or allocator.
    (local.set $new (call $hp_direct_claim_apply (i32.const 0) (local.get $size)
      (local.get $wa) (local.get $raw)))
    (if (i32.eqz (local.get $new)) (then (return (i32.const 0))))
    ;; Claim AND allocation committed. All operations below are nonfallible.
    (local.set $nw (i32.add (i32.sub (local.get $new) (global.get $image_base)) (global.get $GUEST_BASE)))
    (if (i32.and (local.get $flags) (i32.const 64)) (then
      (memory.fill (local.get $nw) (i32.const 0) (local.get $size))))
    (memory.copy (local.get $nw) (i32.add (local.get $wa) (i32.const 4))
      (i32.sub (local.get $old) (i32.const 4)))
    (if (i32.le_u (local.get $old) (global.get $HEAP_BIN_MAX))
      (then (call $hp_bin_push (local.get $block) (local.get $wa) (local.get $old)))
      (else
        (i32.store offset=4 (local.get $wa) (global.get $free_list))
        (global.set $free_list (local.get $block))))
    (drop (i32.atomic.rmw.sub offset=12 (local.get $rec) (local.get $old)))
    (global.set $heap_stat_frees (i32.add (global.get $heap_stat_frees) (i32.const 1)))
    (drop (i32.atomic.rmw.or (i32.sub (local.get $nw) (i32.const 4)) (i32.const 1)))
    (local.get $new))

  ;; Resident fixed Local APIs: 0 alloc, 1 free, 2 checked size/handle,
  ;; 3 realloc. Local allocations stay UNTAGGED: never manufacture Global
  ;; provenance. Explicit private allocation ownership and serial instance
  ;; execution are caller preconditions. This excludes readers, NOT peer
  ;; writers or direct structural guest/lifecycle stores. Production binding
  ;; and compactor admission remain OFF; a raw LocalLock pointer is no lease.
  (func $hl_transition (param $kind i32) (param $ptr i32) (param $size i32)
      (param $flags i32) (result i32)
    (local $token i32) (local $answer i32)
    (if (i32.eq (local.get $kind) (i32.const 2)) (then
      (if (i32.eqz (call $hx_reader_enter)) (then (return (i32.const 0))))
      (local.set $answer (call $hl_apply (local.get $kind) (local.get $ptr) (local.get $size) (local.get $flags)))
      (if (i32.eqz (call $hx_reader_leave)) (then (return (i32.const 0))))
      (return (local.get $answer))))
    ;; Do not inherit an unproved composite writer scope or upgrade a reader.
    (if (global.get $hx_depth) (then (return (i32.const 0))))
    (local.set $token (call $hx_publication_enter))
    (if (i32.eqz (local.get $token)) (then (return (i32.const 0))))
    (local.set $answer (call $hl_apply (local.get $kind) (local.get $ptr) (local.get $size) (local.get $flags)))
    (call $hx_publication_leave (local.get $token))
    (local.get $answer))

  (func $hl_apply (param $kind i32) (param $ptr i32) (param $size i32)
      (param $flags i32) (result i32)
    (local $block i32) (local $wa i32) (local $raw i32) (local $old i32)
    (local $new i32) (local $nw i32) (local $rec i32) (local $i i32)
    ;; Only fixed allocation flags0/64, or fixed realloc flags0/2/64/66.
    ;; MOVEABLE on realloc permits relocation of a fixed object; this does
    ;; not implement movable allocation handles or MODIFY/discard semantics.
    (if (i32.or (i32.gt_u (local.get $kind) (i32.const 3))
          (i32.or (i32.gt_u (local.get $size) (i32.const 0x7FFFFFF0))
            (i32.ne (i32.and (local.get $flags)
              (select (i32.const -67) (i32.const -65) (i32.eq (local.get $kind) (i32.const 3)))) (i32.const 0))))
      (then (return (i32.const 0))))
    (if (i32.and (i32.ne (local.get $kind) (i32.const 0)) (i32.eqz (local.get $ptr)))
      (then (return (i32.const 0))))
    ;; Complete arena/header/successor/list/bin/tail/charge proof uses ONE
    ;; aggregate262144 budget; the allocation/free planner retains its own
    ;; unchanged262144 ceiling. No partial proof, paging or pressure fallback.
    (if (i32.eqz (call $heap_validation_plan (i32.const 0) (local.get $ptr)
          (i32.const 0) (global.get $PROCESS_HEAP_HANDLE)))
      (then (return (i32.const 0))))
    (if (i32.eqz (local.get $kind)) (then
      (local.set $new (call $hp_direct_apply (i32.const 0) (local.get $size)))
      (if (i32.eqz (local.get $new)) (then (return (i32.const 0))))
      ;; Allocation committed: no fallible operation follows, including zero.
      (if (i32.and (local.get $flags) (i32.const 64)) (then
        (memory.fill (i32.add (i32.sub (local.get $new) (global.get $image_base)) (global.get $GUEST_BASE))
          (i32.const 0) (local.get $size))))
      (return (local.get $new))))
    (local.set $block (i32.sub (local.get $ptr) (i32.const 4)))
    (local.set $wa (call $hp_direct_span (local.get $block) (i32.const 8)))
    (local.set $raw (i32.atomic.load (local.get $wa)))
    (local.set $old (i32.and (local.get $raw) (i32.const -8)))
    (if (i32.ge_u (local.get $old) (global.get $HEAP_LARGE)) (then (return (i32.const 0))))
    (if (i32.eqz (call $hp_direct_span (local.get $block) (local.get $old)))
      (then (return (i32.const 0))))
    ;; Checked readers retain this heap's existing acceptance of Global tags.
    (if (i32.eq (local.get $kind) (i32.const 2)) (then (return (local.get $old))))
    ;; Local writers cannot steal a live Global identity.
    (if (i32.and (local.get $raw) (i32.const 7)) (then (return (i32.const 0))))
    (if (i32.eq (local.get $kind) (i32.const 1)) (then
      (return (call $hp_direct_apply (i32.const 1) (local.get $ptr)))))
    ;; Fixed zero/fitting realloc retains the whole extent and payload.
    (if (i32.le_u (local.get $size) (i32.sub (local.get $old) (i32.const 4)))
      (then (return (local.get $ptr))))
    ;; Without MOVEABLE a fixed object may only grow in place. That planner
    ;; is outside this slice: refuse unchanged rather than silently moving it.
    (if (i32.eqz (i32.and (local.get $flags) (i32.const 2))) (then (return (i32.const 0))))
    ;; Locate the authoritative old charge in <=1024 already-proved rows.
    (block $located (loop $rows
      (local.set $rec (i32.add (global.get $HEAP_ARENAS)
        (i32.add (i32.const 16) (i32.shl (local.get $i) (i32.const 4)))))
      (br_if $located (i32.and (i32.ne (i32.atomic.load (local.get $rec)) (i32.const 0))
        (i32.and (i32.ge_u (local.get $block) (i32.atomic.load (local.get $rec)))
          (i32.lt_u (local.get $block) (i32.atomic.load offset=8 (local.get $rec))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $rows (i32.lt_u (local.get $i) (i32.atomic.load (global.get $HEAP_ARENAS))))))
    (local.set $new (call $hp_direct_apply (i32.const 0) (local.get $size)))
    (if (i32.eqz (local.get $new)) (then (return (i32.const 0))))
    ;; Reallocation committed. No fallible operation after allocation: copy,
    ;; optional zero extension, old free publication and exact charge update
    ;; all remain in this SAME writer interval. There is no Global tag claim.
    (local.set $nw (i32.add (i32.sub (local.get $new) (global.get $image_base)) (global.get $GUEST_BASE)))
    (if (i32.and (local.get $flags) (i32.const 64)) (then
      (memory.fill (local.get $nw) (i32.const 0) (local.get $size))))
    (memory.copy (local.get $nw) (i32.add (local.get $wa) (i32.const 4))
      (i32.sub (local.get $old) (i32.const 4)))
    (if (i32.le_u (local.get $old) (global.get $HEAP_BIN_MAX))
      (then (call $hp_bin_push (local.get $block) (local.get $wa) (local.get $old)))
      (else
        (i32.store offset=4 (local.get $wa) (global.get $free_list))
        (global.set $free_list (local.get $block))))
    (drop (i32.atomic.rmw.sub offset=12 (local.get $rec) (local.get $old)))
    (global.set $heap_stat_frees (i32.add (global.get $heap_stat_frees) (i32.const 1)))
    (local.get $new))

  ;; Resident public Heap APIs. Serial private ownership remains a caller
  ;; precondition: hx excludes readers, NOT peer writers/lifecycle stores.
  ;; One nonblocking metadata lock and one balanced hx interval cover proof,
  ;; allocator changes, Toolhelp publication, copy and zero. Never-bound and
  ;; system heaps retain their existing handlers. No binding is activated.
  (func $hh_transition (param $kind i32) (param $heap i32) (param $flags i32)
      (param $ptr i32) (param $size i32) (result i32)
    (local $token i32) (local $answer i32)
    ;; The caller-owned protocol block cannot alias fixed Toolhelp metadata.
    (if (i32.and (i32.lt_u (global.get $hx_control) (region.end $TOOLHELP_HEAPS))
          (i32.gt_u (i32.add (global.get $hx_control) (i32.const 16)) (global.get $TOOLHELP_HEAPS)))
      (then (return (select (i32.const -1) (i32.const 0) (i32.eq (local.get $kind) (i32.const 2))))))
    (if (i32.eq (local.get $kind) (i32.const 2))
      (then (local.set $token (call $hx_reader_enter)))
      (else
        (if (global.get $hx_depth) (then (return (i32.const 0))))
        (local.set $token (call $hx_publication_enter))))
    (if (i32.eqz (local.get $token))
      (then (return (select (i32.const -1) (i32.const 0) (i32.eq (local.get $kind) (i32.const 2))))))
    (local.set $answer (select (i32.const -1) (i32.const 0) (i32.eq (local.get $kind) (i32.const 2))))
    ;; Do not spin or inherit a metadata lock from another executor.
    (if (i32.eqz (i32.atomic.rmw.cmpxchg (global.get $TOOLHELP_HEAPS) (i32.const 0) (i32.const 1))) (then
      (local.set $answer (call $hh_apply (local.get $kind) (local.get $heap)
        (local.get $flags) (local.get $ptr) (local.get $size)))
      (i32.atomic.store (global.get $TOOLHELP_HEAPS) (i32.const 0))))
    (if (i32.eq (local.get $kind) (i32.const 2))
      (then (if (i32.eqz (call $hx_reader_leave)) (then (local.set $answer (i32.const -1)))))
      (else (call $hx_publication_leave (local.get $token))))
    (local.get $answer))

  ;; Exact LIVE UNTAGGED resident allocation, minimum payload, returning
  ;; authoritative arena + cumulative work. All visits feed the final complete
  ;; validation budget; no header plausibility or Global/Local tag is ownership.
  (func $hh_live (param $ptr i32) (param $minimum i32) (param $work i32) (result i64)
    (local $m i64) (local $rec i32) (local $wa i32) (local $raw i32)
    (local $i i32) (local $cur i32) (local $cw i32)
    (if (i32.or (i32.lt_u (local.get $ptr) (i32.const 4))
          (i32.ne (i32.and (local.get $ptr) (i32.const 7)) (i32.const 4))) (then (return (i64.const 0))))
    (local.set $m (call $hp_member (i32.sub (local.get $ptr) (i32.const 4)) (local.get $work) (i32.const 0)))
    (if (i64.eqz (local.get $m)) (then (return (i64.const 0))))
    (local.set $rec (i32.wrap_i64 (local.get $m)))
    (local.set $work (i32.wrap_i64 (i64.shr_u (local.get $m) (i64.const 32))))
    (local.set $wa (call $hp_direct_span (i32.sub (local.get $ptr) (i32.const 4)) (i32.const 8)))
    (local.set $raw (i32.atomic.load (local.get $wa)))
    (if (i32.or (i32.ne (i32.and (local.get $raw) (i32.const 7)) (i32.const 0))
          (i32.or (i32.ge_u (local.get $raw) (global.get $HEAP_LARGE))
            (i32.lt_u (local.get $raw) (i32.add (local.get $minimum) (i32.const 4)))))
      (then (return (i64.const 0))))
    (if (i32.eqz (call $hp_direct_span (i32.sub (local.get $ptr) (i32.const 4)) (local.get $raw)))
      (then (return (i64.const 0))))
    (loop $chains
      (local.set $cur (if (result i32) (i32.lt_u (local.get $i) (global.get $HEAP_BIN_COUNT))
        (then (i32.wrap_i64 (call $heap_bin_get (local.get $i)))) (else (global.get $free_list))))
      (block $done (loop $nodes
        (br_if $done (i32.eqz (local.get $cur)))
        (if (i32.ge_u (local.get $work) (i32.const 262144)) (then (return (i64.const 0))))
        (local.set $work (i32.add (local.get $work) (i32.const 1)))
        (if (i32.eq (local.get $cur) (i32.sub (local.get $ptr) (i32.const 4))) (then (return (i64.const 0))))
        (local.set $cw (call $hp_direct_span (local.get $cur) (i32.const 8)))
        (if (i32.eqz (local.get $cw)) (then (return (i64.const 0))))
        (local.set $cur (i32.load offset=4 (local.get $cw))) (br $nodes)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $chains (i32.le_u (local.get $i) (global.get $HEAP_BIN_COUNT))))
    (i64.or (i64.shl (i64.extend_i32_u (local.get $work)) (i64.const 32)) (i64.extend_i32_u (local.get $rec))))

  ;; Only after complete proof: no failure, lookup, translation or allocation.
  (func $hh_release (param $ptr i32) (param $wa i32) (param $size i32) (param $rec i32)
    (if (i32.le_u (local.get $size) (global.get $HEAP_BIN_MAX))
      (then (call $hp_bin_push (i32.sub (local.get $ptr) (i32.const 4))
        (i32.sub (local.get $wa) (i32.const 4)) (local.get $size)))
      (else
        (i32.store (local.get $wa) (global.get $free_list))
        (global.set $free_list (i32.sub (local.get $ptr) (i32.const 4)))))
    (drop (i32.atomic.rmw.sub offset=12 (local.get $rec) (local.get $size)))
    (global.set $heap_stat_frees (i32.add (global.get $heap_stat_frees) (i32.const 1))))

  (func $hh_apply (param $kind i32) (param $heap i32) (param $flags i32)
      (param $ptr i32) (param $size i32) (result i32)
    (local $failure i32) (local $work i32) (local $m i64) (local $i i32)
    (local $cur i32) (local $cw i32) (local $buckets i32) (local $bw i32)
    (local $link i32) (local $node i32) (local $nw i32) (local $np i32)
    (local $record i32) (local $rw i32) (local $record_link i32) (local $rr i32)
    (local $old i32) (local $ow i32) (local $or i32) (local $requested i32)
    (local $j i32) (local $alias i32) (local $aw i32)
    (local $found i32) (local $handle_found i32) (local $need i32) (local $extra i32)
    (local $new i32) (local $w i32) (local $total i32) (local $copy i32)
    (local.set $failure (select (i32.const -1) (i32.const 0) (i32.eq (local.get $kind) (i32.const 2))))
    ;; Supported Heap flags are independent of Local flags. NO_SERIALIZE and
    ;; exception generation remain outside this serial resident slice.
    (if (i32.ne (i32.and (local.get $flags)
          (if (result i32) (i32.eqz (local.get $kind)) (then (i32.const -9))
            (else (if (result i32) (i32.eq (local.get $kind) (i32.const 3))
              (then (i32.const -25)) (else (i32.const -1)))))) (i32.const 0))
      (then (return (local.get $failure))))
    (if (i32.eqz (local.get $kind)) (then
      ;; HeapAlloc's third argument is bytes, not a pointer.
      (local.set $size (local.get $ptr)) (local.set $ptr (i32.const 0))))
    (if (i32.or (i32.gt_u (local.get $size) (i32.const 0x7FFFFFF0))
          (i32.and (i32.ne (local.get $kind) (i32.const 0)) (i32.eqz (local.get $ptr))))
      (then (return (local.get $failure))))
    ;; Exact registered private handles, not a plausible magic word alone.
    (local.set $handle_found (i32.eq (local.get $heap) (global.get $PROCESS_HEAP_HANDLE)))
    (local.set $cur (i32.load offset=4 (global.get $TOOLHELP_HEAPS)))
    (block $handles_done (loop $handles
      (br_if $handles_done (i32.eqz (local.get $cur)))
      (local.set $m (call $hh_live (local.get $cur) (i32.const 8) (local.get $work)))
      (if (i64.eqz (local.get $m)) (then (return (local.get $failure))))
      (local.set $work (i32.wrap_i64 (i64.shr_u (local.get $m) (i64.const 32))))
      (local.set $cw (i32.add (i32.sub (local.get $cur) (global.get $image_base)) (global.get $GUEST_BASE)))
      (if (i32.ne (i32.load (local.get $cw)) (global.get $PRIVATE_HEAP_MAGIC)) (then (return (local.get $failure))))
      (if (i32.eq (local.get $cur) (local.get $ptr)) (then (return (local.get $failure))))
      (if (i32.eq (local.get $cur) (local.get $heap)) (then (local.set $handle_found (i32.const 1))))
      (local.set $cur (i32.load offset=4 (local.get $cw))) (br $handles)))
    (if (i32.eqz (local.get $handle_found)) (then (return (local.get $failure))))
    (if (local.get $ptr) (then
      (local.set $m (call $hh_live (local.get $ptr) (i32.const 0) (local.get $work)))
      (if (i64.eqz (local.get $m)) (then (return (local.get $failure))))
      (local.set $or (i32.wrap_i64 (local.get $m)))
      (local.set $work (i32.wrap_i64 (i64.shr_u (local.get $m) (i64.const 32))))
      (local.set $ow (i32.add (i32.sub (local.get $ptr) (global.get $image_base)) (global.get $GUEST_BASE)))
      (local.set $old (i32.load (i32.sub (local.get $ow) (i32.const 4))))))
    (local.set $buckets (i32.load offset=12 (global.get $TOOLHELP_HEAPS)))
    (if (local.get $buckets) (then
      (if (i32.eq (local.get $buckets) (local.get $ptr)) (then (return (local.get $failure))))
      (local.set $m (call $hh_live (local.get $buckets) (i32.const 4096) (local.get $work)))
      (if (i64.eqz (local.get $m)) (then (return (local.get $failure))))
      (local.set $work (i32.wrap_i64 (i64.shr_u (local.get $m) (i64.const 32))))
      (local.set $bw (i32.add (i32.sub (local.get $buckets) (global.get $image_base)) (global.get $GUEST_BASE)))
      ;; Entire directory, including late buckets, exact nodes and termination.
      (loop $buckets_scan
        (local.set $link (i32.add (local.get $bw) (i32.shl (local.get $i) (i32.const 2))))
        (block $bucket_done (loop $records
          (local.set $node (i32.load (local.get $link)))
          (br_if $bucket_done (i32.eqz (local.get $node)))
          (if (i32.or (i32.eq (local.get $node) (local.get $ptr))
                (i32.or (i32.eq (local.get $node) (local.get $buckets)) (i32.eq (local.get $node) (local.get $heap))))
            (then (return (local.get $failure))))
          (local.set $m (call $hh_live (local.get $node) (i32.const 16) (local.get $work)))
          (if (i64.eqz (local.get $m)) (then (return (local.get $failure))))
          (if (i32.eq (i32.load offset=8 (i32.add (i32.sub (local.get $node) (global.get $image_base)) (global.get $GUEST_BASE))) (local.get $ptr))
            (then (local.set $rr (i32.wrap_i64 (local.get $m)))))
          (local.set $work (i32.wrap_i64 (i64.shr_u (local.get $m) (i64.const 32))))
          (local.set $nw (i32.add (i32.sub (local.get $node) (global.get $image_base)) (global.get $GUEST_BASE)))
          (local.set $np (i32.load offset=8 (local.get $nw)))
          (if (i32.ne (i32.and (i32.shr_u (local.get $np) (i32.const 3)) (i32.const 1023)) (local.get $i))
            (then (return (local.get $failure))))
          (if (i32.gt_u (i32.load offset=12 (local.get $nw)) (i32.const 0x7FFFFFF0))
            (then (return (local.get $failure))))
          (local.set $m (call $hh_live (local.get $np) (i32.load offset=12 (local.get $nw)) (local.get $work)))
          (if (i64.eqz (local.get $m)) (then (return (local.get $failure))))
          (local.set $work (i32.wrap_i64 (i64.shr_u (local.get $m) (i64.const 32))))
          (if (i32.or (i32.eq (local.get $np) (local.get $node))
                (i32.eq (local.get $np) (local.get $buckets))) (then (return (local.get $failure))))
          ;; Neither metadata nor public objects may adopt a heap descriptor.
          (local.set $handle_found (i32.eq (i32.load offset=4 (local.get $nw)) (global.get $PROCESS_HEAP_HANDLE)))
          (local.set $cur (i32.load offset=4 (global.get $TOOLHELP_HEAPS)))
          (block $descriptors_done (loop $descriptors
            (br_if $descriptors_done (i32.eqz (local.get $cur)))
            (if (i32.ge_u (local.get $work) (i32.const 262144)) (then (return (local.get $failure))))
            (local.set $work (i32.add (local.get $work) (i32.const 1)))
            (if (i32.or (i32.eq (local.get $cur) (local.get $node))
                  (i32.eq (local.get $cur) (local.get $np))) (then (return (local.get $failure))))
            (if (i32.eq (local.get $cur) (i32.load offset=4 (local.get $nw)))
              (then (local.set $handle_found (i32.const 1))))
            (local.set $cur (i32.load offset=4 (i32.add (i32.sub (local.get $cur) (global.get $image_base)) (global.get $GUEST_BASE))))
            (br $descriptors)))
          (if (i32.eqz (local.get $handle_found)) (then (return (local.get $failure))))
          (if (i32.eq (local.get $np) (local.get $ptr)) (then
            (if (local.get $found) (then (return (local.get $failure))))
            (if (i32.ne (i32.load offset=4 (local.get $nw)) (local.get $heap)) (then (return (local.get $failure))))
            (local.set $found (i32.const 1)) (local.set $record (local.get $node))
            (local.set $rw (local.get $nw)) (local.set $record_link (local.get $link))
            (local.set $requested (i32.load offset=12 (local.get $nw)))
            (if (i32.gt_u (local.get $requested) (i32.sub (local.get $old) (i32.const 4)))
              (then (return (local.get $failure))))))
          (local.set $link (local.get $nw)) (br $records)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br_if $buckets_scan (i32.lt_u (local.get $i) (i32.const 1024))))))
    (if (i32.and (i32.ne (local.get $kind) (i32.const 0)) (i32.eqz (local.get $found)))
      (then (return (local.get $failure))))
    ;; Complete directory alias proof: every public allocation is distinct
    ;; from every metadata node and every other public allocation. The whole
    ;; nested walk carries the SAME aggregate visit budget, never a new proof.
    (if (local.get $buckets) (then
      (local.set $i (i32.const 0))
      (loop $outer_buckets
        (local.set $cur (i32.load (i32.add (local.get $bw) (i32.shl (local.get $i) (i32.const 2)))))
        (block $outer_done (loop $outer_nodes
          (br_if $outer_done (i32.eqz (local.get $cur)))
          (local.set $cw (i32.add (i32.sub (local.get $cur) (global.get $image_base)) (global.get $GUEST_BASE)))
          (local.set $j (i32.const 0))
          (loop $inner_buckets
            (local.set $alias (i32.load (i32.add (local.get $bw) (i32.shl (local.get $j) (i32.const 2)))))
            (block $inner_done (loop $inner_nodes
              (br_if $inner_done (i32.eqz (local.get $alias)))
              (if (i32.ge_u (local.get $work) (i32.const 262144)) (then (return (local.get $failure))))
              (local.set $work (i32.add (local.get $work) (i32.const 1)))
              (local.set $aw (i32.add (i32.sub (local.get $alias) (global.get $image_base)) (global.get $GUEST_BASE)))
              (if (i32.or (i32.eq (i32.load offset=8 (local.get $cw)) (local.get $alias))
                    (i32.and (i32.ne (local.get $cur) (local.get $alias))
                      (i32.eq (i32.load offset=8 (local.get $cw)) (i32.load offset=8 (local.get $aw)))))
                (then (return (local.get $failure))))
              (local.set $alias (i32.load (local.get $aw))) (br $inner_nodes)))
            (local.set $j (i32.add (local.get $j) (i32.const 1)))
            (br_if $inner_buckets (i32.lt_u (local.get $j) (i32.const 1024))))
          (local.set $cur (i32.load (local.get $cw))) (br $outer_nodes)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br_if $outer_buckets (i32.lt_u (local.get $i) (i32.const 1024))))))
    ;; Full allocator proof sees all successors/arenas/bins/lists/tails/charges.
    ;; Metadata visits are NOT reset. The original aggregate262144 remains.
    (if (i32.eqz (call $heap_validation_plan_after (i32.const 0) (local.get $ptr)
          (i32.const 0) (local.get $heap) (local.get $work))) (then (return (local.get $failure))))
    (if (i32.eq (local.get $kind) (i32.const 2)) (then (return (local.get $requested))))
    (if (i32.eq (local.get $kind) (i32.const 1)) (then
      ;; Free commitment: exact target + its separately allocated record.
      (i32.store (local.get $record_link) (i32.load (local.get $rw)))
      (call $hh_release (local.get $ptr) (local.get $ow) (local.get $old) (local.get $or))
      (call $hh_release (local.get $record) (local.get $rw)
        (i32.load (i32.sub (local.get $rw) (i32.const 4))) (local.get $rr))
      (return (i32.const 1))))
    (if (i32.eq (local.get $kind) (i32.const 3)) (then
      (if (i32.le_u (local.get $size) (i32.sub (local.get $old) (i32.const 4))) (then
        ;; Fitting in-place commitment: keep extent, update requested bytes.
        (if (i32.and (i32.ne (i32.and (local.get $flags) (i32.const 8)) (i32.const 0))
              (i32.gt_u (local.get $size) (local.get $requested))) (then
          (memory.fill (i32.add (local.get $ow) (local.get $requested)) (i32.const 0)
            (i32.sub (local.get $size) (local.get $requested)))))
        (i32.store offset=12 (local.get $rw) (local.get $size))
        (return (local.get $ptr))))
      (if (i32.and (local.get $flags) (i32.const 16)) (then (return (local.get $failure))))
      (local.set $new (call $hp_direct_apply (i32.const 0) (local.get $size)))
      (if (i32.eqz (local.get $new)) (then (return (local.get $failure))))
      ;; Move commitment: no fallible work after allocation.
      (local.set $w (i32.add (i32.sub (local.get $new) (global.get $image_base)) (global.get $GUEST_BASE)))
      (if (i32.and (local.get $flags) (i32.const 8)) (then
        (memory.fill (local.get $w) (i32.const 0) (local.get $size))))
      (memory.copy (local.get $w) (local.get $ow) (local.get $requested))
      (call $hh_release (local.get $ptr) (local.get $ow) (local.get $old) (local.get $or))
      (i32.store (local.get $record_link) (i32.load (local.get $rw)))
      (local.set $link (i32.add (local.get $bw)
        (i32.shl (i32.and (i32.shr_u (local.get $new) (i32.const 3)) (i32.const 1023)) (i32.const 2))))
      (i32.store (local.get $rw) (i32.load (local.get $link)))
      (i32.store offset=8 (local.get $rw) (local.get $new))
      (i32.store offset=12 (local.get $rw) (local.get $size))
      (i32.store (local.get $link) (local.get $record))
      (return (local.get $new))))
    ;; Allocate metadata AND payload with ONE planned allocation. Carve exact
    ;; allocator extents only after success, so no bookkeeping-OOM rollback.
    ;; This conservatively requires one contiguous fit; refill/large refuse.
    (local.set $need (i32.and (i32.add (local.get $size) (i32.const 11)) (i32.const -8)))
    (if (i32.lt_u (local.get $need) (i32.const 16)) (then (local.set $need (i32.const 16))))
    (local.set $extra (select (i32.const 24) (i32.const 4128) (local.get $buckets)))
    (local.set $new (call $hp_direct_apply (i32.const 0)
      (i32.sub (i32.add (local.get $need) (local.get $extra)) (i32.const 4))))
    (if (i32.eqz (local.get $new)) (then (return (local.get $failure))))
    ;; Allocation commitment: no fallible operation follows.
    (local.set $w (i32.add (i32.sub (local.get $new) (global.get $image_base)) (global.get $GUEST_BASE)))
    (local.set $total (i32.load (i32.sub (local.get $w) (i32.const 4))))
    (if (i32.eqz (local.get $buckets)) (then
      (local.set $buckets (local.get $new)) (local.set $bw (local.get $w))
      (i32.store (i32.sub (local.get $w) (i32.const 4)) (i32.const 4104))
      (memory.fill (local.get $bw) (i32.const 0) (i32.const 4100))
      (i32.store offset=12 (global.get $TOOLHELP_HEAPS) (local.get $buckets))
      (local.set $new (i32.add (local.get $new) (i32.const 4104)))
      (local.set $w (i32.add (local.get $w) (i32.const 4104)))))
    (local.set $record (local.get $new)) (local.set $rw (local.get $w))
    (i32.store (i32.sub (local.get $rw) (i32.const 4)) (i32.const 24))
    (local.set $new (i32.add (local.get $new) (i32.const 24)))
    (local.set $w (i32.add (local.get $w) (i32.const 24)))
    (i32.store (i32.sub (local.get $w) (i32.const 4)) (i32.sub (local.get $total) (local.get $extra)))
    (if (i32.and (local.get $flags) (i32.const 8)) (then
      (memory.fill (local.get $w) (i32.const 0) (local.get $size))))
    (local.set $link (i32.add (local.get $bw)
      (i32.shl (i32.and (i32.shr_u (local.get $new) (i32.const 3)) (i32.const 1023)) (i32.const 2))))
    (i32.store (local.get $rw) (i32.load (local.get $link)))
    (i32.store offset=4 (local.get $rw) (local.get $heap))
    (i32.store offset=8 (local.get $rw) (local.get $new))
    (i32.store offset=12 (local.get $rw) (local.get $size))
    (i32.store (local.get $link) (local.get $record))
    (local.get $new))

  ;; Active resource-lookup base/RVA. During a Load*/FindResource* handler call
  ;; targeting a DLL, $push_rsrc_ctx sets these to the DLL's load_addr + rsrc_rva.
  ;; Otherwise, they fall back to the main EXE's $image_base / $rsrc_rva.
  (func $r_base (result i32)
    (if (result i32) (global.get $rsrc_ctx_base)
      (then (global.get $rsrc_ctx_base))
      (else (global.get $image_base))))
  (func $r_rva (result i32)
    (if (result i32) (global.get $rsrc_ctx_base)
      (then (global.get $rsrc_ctx_rva))
      (else (global.get $rsrc_rva))))

  ;; Locate a loaded DLL by its HMODULE (load_addr). Returns dll_idx or -1.
  (func $find_dll_by_base_locked (param $ha i32) (result i32)
    (local $i i32)
    (if (i32.eqz (local.get $ha)) (then (return (i32.const -1))))
    (block $notfound (loop $l
      (br_if $notfound (i32.ge_u (local.get $i) (i32.atomic.load (global.get $DLL_SHARED))))
      (if (i32.eq
            (i32.load (i32.add (global.get $DLL_TABLE) (i32.mul (local.get $i) (i32.const 32))))
            (local.get $ha))
        (then (return (local.get $i))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $l)))
    (i32.const -1))

  ;; True when an address belongs to the image range of a loaded guest DLL.
  ;; Registered common-control wndprocs use this to distinguish a real DLL
  ;; class implementation from USER's EXE-range fallback guesses.
  (func $address_in_loaded_dll_locked (param $addr i32) (result i32)
    (local $i i32) (local $rec i32) (local $base i32) (local $size i32)
    (block $no (loop $scan
      (br_if $no (i32.ge_u (local.get $i) (i32.atomic.load (global.get $DLL_SHARED))))
      (local.set $rec (i32.add (global.get $DLL_TABLE)
        (i32.mul (local.get $i) (i32.const 32))))
      (local.set $base (i32.load (local.get $rec)))
      (local.set $size (i32.load offset=4 (local.get $rec)))
      (if (i32.and
            (i32.ge_u (local.get $addr) (local.get $base))
            (i32.lt_u (local.get $addr) (i32.add (local.get $base) (local.get $size))))
        (then (return (i32.const 1))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (i32.const 0))

  ;; Switch the resource-lookup context to the given hInstance (HMODULE).
  ;; 0 or the main EXE's image_base → main EXE (ctx cleared, fallback applies).
  ;; A DLL's load_addr → that DLL's rsrc dir. Invalid/resource-less DLLs have no resource directory.
  ;; Not reentrant; Load*/FindResource* handlers must pair with $pop_rsrc_ctx.
  (global $rsrc_ctx_dll_pin (mut i32) (i32.const 0))
  ;; A context pop ends name lookup, but callers such as menu/accelerator
  ;; loaders still consume the returned image pointer. Retain one pin per row
  ;; until the owning Win32 invocation has finished all consumers. Nested
  ;; invocations save their parent's mask and own a separate set of pins.
  (global $rsrc_api_scope (mut i32) (i32.const 0))
  (global $rsrc_api_pins (mut i64) (i64.const 0))
  (func $push_rsrc_ctx (param $hInstance i32)
    (local $idx i32) (local $rva i32)
    (call $pop_rsrc_ctx)
    (if (i32.eqz (local.get $hInstance)) (then (return)))
    (if (i32.eq (local.get $hInstance) (global.get $image_base)) (then (return)))
    ;; A non-EXE handle never falls through to executable resources, even
    ;; after retirement or when the image has no resource directory.
    (global.set $rsrc_ctx_base (local.get $hInstance))
    (global.set $rsrc_ctx_dll_pin (call $dll_pin_module (local.get $hInstance)))
    (if (i32.eqz (global.get $rsrc_ctx_dll_pin))
      (then
        ;; A statically dispatched system module is a header-only image that
        ;; is never retired; its own optional header names any resource
        ;; section it carries (COMCTL32's property-sheet templates).
        (if (call $static_sys_dll_from_handle (local.get $hInstance))
          (then (global.set $rsrc_ctx_rva (call $gl32
            (i32.add (local.get $hInstance) (i32.const 264))))))
        (return)))
    (local.set $idx (i32.sub (global.get $rsrc_ctx_dll_pin) (i32.const 1)))
    (local.set $rva (i32.load (i32.add (global.get $DLL_RSRC_TABLE)
      (i32.mul (local.get $idx) (i32.const 8)))))
    (if (i32.eqz (local.get $rva)) (then (return)))
    (global.set $rsrc_ctx_base (local.get $hInstance))
    (global.set $rsrc_ctx_rva  (local.get $rva)))

  (func $pop_rsrc_ctx
    (local $bit i64)
    (if (i32.and (i32.ne (global.get $rsrc_ctx_dll_pin) (i32.const 0))
          (i32.ne (global.get $rsrc_api_scope) (i32.const 0)))
      (then
        (local.set $bit (i64.shl (i64.const 1)
          (i64.extend_i32_u (i32.sub (global.get $rsrc_ctx_dll_pin) (i32.const 1)))))
        (if (i64.eqz (i64.and (global.get $rsrc_api_pins) (local.get $bit)))
          (then (global.set $rsrc_api_pins (i64.or (global.get $rsrc_api_pins) (local.get $bit))))
          (else (call $dll_unpin_module_index (global.get $rsrc_ctx_dll_pin)))))
      (else (call $dll_unpin_module_index (global.get $rsrc_ctx_dll_pin))))
    (global.set $rsrc_ctx_dll_pin (i32.const 0))
    (global.set $rsrc_ctx_base (i32.const 0))
    (global.set $rsrc_ctx_rva  (i32.const 0)))

  (func $rsrc_release_api_pins
    (local $index i32)
    (block $done (loop $rows
      (br_if $done (i64.eqz (global.get $rsrc_api_pins)))
      (if (i64.ne (i64.and (global.get $rsrc_api_pins) (i64.const 1)) (i64.const 0))
        (then (call $dll_unpin_module_index (i32.add (local.get $index) (i32.const 1)))))
      (global.set $rsrc_api_pins (i64.shr_u (global.get $rsrc_api_pins) (i64.const 1)))
      (local.set $index (i32.add (local.get $index) (i32.const 1)))
      (br $rows))))

  ;; Find resource entry in PE resource directory
  ;; Returns offset of data entry (relative to image_base) or 0
  ;; Named-resource API variants carry either ANSI or UTF-16 guest strings.
  ;; $find_resource uses ANSI; $find_resource_w temporarily selects UTF-16.
  (global $rsrc_name_char_stride (mut i32) (i32.const 1))

  ;; Compare a guest string with the Unicode resource name at rsrc offset
  ;; $name_off. The guest character width is selected by the public lookup
  ;; wrapper, while PE resource-directory names are always UTF-16.
  ;; Resource name format: u16 length, then u16[] chars. Returns 1 if match (case-insensitive).
  ;; Resource lookup keeps ordinary initial translations observable. Shared
  ;; authority has no linear pointer; its first used byte is read at the same
  ;; scalar/character decision below, without eagerly admitting either string.
  (func $rsrc_initial_wa (param $ga i32) (result i32)
    (if (call $shared_heap_address (local.get $ga))
      (then (return (i32.const 0))))
    (call $g2w (local.get $ga)))

  ;; Preserve directory-header initial translation and ordinary scalar reads.
  ;; Only a page-edge WORD needs gathering; shared grants may meet at any byte.
  (func $rsrc_directory_read16 (param $ga i32) (result i32)
    (local $wa i32)
    (if (call $shared_heap_address (local.get $ga))
      (then (return (call $system_filetime_read16 (local.get $ga)))))
    (local.set $wa (call $g2w (local.get $ga)))
    (if (i32.eq (i32.and (local.get $ga) (i32.const 4095)) (i32.const 4095))
      (then (return (call $gl16 (local.get $ga)))))
    (i32.load16_u (local.get $wa)))

  (func $rsrc_name_match (param $str_ptr i32) (param $name_off i32) (result i32)
    (local $str_wa i32) (local $name_wa i32) (local $len i32) (local $j i32)
    (local $name_ga i32)
    (local $ch_a i32) (local $ch_r i32)
    (local.set $str_wa (call $rsrc_initial_wa (local.get $str_ptr)))
    (local.set $name_wa (call $rsrc_initial_wa (local.tee $name_ga (i32.add (call $r_base)
      (i32.add (call $r_rva) (local.get $name_off))))))
    ;; Keep the initial translations above observable, but read each guest
    ;; element through its own mapping; adjacent pages need not share backing.
    (local.set $len (call $system_filetime_read16 (local.get $name_ga)))
    (local.set $j (i32.const 0))
    (block $done (loop $cmp
      (br_if $done (i32.ge_u (local.get $j) (local.get $len)))
      (local.set $ch_a (call $gl8 (i32.add (local.get $str_ptr)
        (i32.mul (local.get $j) (global.get $rsrc_name_char_stride)))))
      (if (i32.eq (global.get $rsrc_name_char_stride) (i32.const 1))
        (then (local.set $ch_a (call $dpw_decode1252 (local.get $ch_a)))))
      (if (i32.eqz (local.get $ch_a)) (then (return (i32.const 0)))) ;; guest string shorter
      (local.set $ch_r (call $system_filetime_read16 (i32.add (local.get $name_ga)
        (i32.add (i32.const 2) (i32.mul (local.get $j) (i32.const 2))))))
      ;; Uppercase both for case-insensitive compare
      (if (i32.and (i32.ge_u (local.get $ch_a) (i32.const 0x61)) (i32.le_u (local.get $ch_a) (i32.const 0x7a)))
        (then (local.set $ch_a (i32.sub (local.get $ch_a) (i32.const 0x20)))))
      (if (i32.and (i32.ge_u (local.get $ch_r) (i32.const 0x61)) (i32.le_u (local.get $ch_r) (i32.const 0x7a)))
        (then (local.set $ch_r (i32.sub (local.get $ch_r) (i32.const 0x20)))))
      (if (i32.ne (local.get $ch_a) (local.get $ch_r)) (then (return (i32.const 0))))
      (local.set $j (i32.add (local.get $j) (i32.const 1)))
      (br $cmp)))
    ;; Matched all $len resource chars — ensure the guest string ends here too.
    (i32.eqz (call $gl8 (i32.add (local.get $str_ptr)
      (i32.mul (local.get $len) (global.get $rsrc_name_char_stride))))))

  ;; Raw eid (name-level directory entry dword, with 0x80000000 set for
  ;; named entries) of the most-recent successful name-level $rsrc_find_entry
  ;; match. Used by $rsrc_match_eid to give dialog/menu lookups a stable
  ;; integer key regardless of whether the app used MAKEINTRESOURCE or a
  ;; string template name. Not thread-safe; callers must read immediately
  ;; after the lookup that produced it.
  (global $rsrc_matched_eid (mut i32) (i32.const 0))

  (func $rsrc_find_entry (param $dir_off i32) (param $id i32) (result i32)
    (local $named i32) (local $ids i32) (local $total i32)
    (local $e i32) (local $i i32) (local $eid i32) (local $doff i32)
    (local $str_wa i32) (local $j i32) (local $ch i32)
    (local $decimal_id i32) (local $decimal_valid i32)
    ;; Win32 also accepts string-form integer identifiers such as "#130".
    ;; Resource compiler helpers emit these surprisingly often, so resolve a
    ;; complete bounded decimal string exactly like MAKEINTRESOURCE(130)
    ;; before deciding whether to scan named entries.
    (if (i32.ge_u (local.get $id) (i32.const 0x10000))
      (then
        (local.set $str_wa (call $rsrc_initial_wa (local.get $id)))
        (if (i32.eq (if (result i32) (call $shared_heap_address (local.get $id))
          (then (call $gl8 (local.get $id)))
          (else (i32.load8_u (local.get $str_wa)))) (i32.const 0x23)) ;; '#'
          (then
            (local.set $j (i32.const 1))
            (local.set $decimal_valid (i32.const 1))
            (block $decimal_done
              (loop $decimal
                (local.set $ch (call $gl8 (i32.add (local.get $id)
                  (i32.mul (local.get $j) (global.get $rsrc_name_char_stride)))))
                (br_if $decimal_done (i32.eqz (local.get $ch)))
                (if (i32.or
                      (i32.lt_u (local.get $ch) (i32.const 0x30))
                      (i32.gt_u (local.get $ch) (i32.const 0x39)))
                  (then
                    (local.set $decimal_valid (i32.const 0))
                    (br $decimal_done)))
                (local.set $decimal_id (i32.add
                  (i32.mul (local.get $decimal_id) (i32.const 10))
                  (i32.sub (local.get $ch) (i32.const 0x30))))
                (if (i32.gt_u (local.get $decimal_id) (i32.const 0xffff))
                  (then
                    (local.set $decimal_valid (i32.const 0))
                    (br $decimal_done)))
                (local.set $j (i32.add (local.get $j) (i32.const 1)))
                (br $decimal)))
            (if (i32.and
                  (local.get $decimal_valid)
                  (i32.gt_u (local.get $j) (i32.const 1)))
              (then (local.set $id (local.get $decimal_id))))))))
    ;; dir_off = offset from image_base to resource directory
    ;; Read number of named + id entries
    (local.set $named (call $rsrc_directory_read16 (i32.add (call $r_base)
      (i32.add (local.get $dir_off) (i32.const 12)))))
    (local.set $ids (call $rsrc_directory_read16 (i32.add (call $r_base)
      (i32.add (local.get $dir_off) (i32.const 14)))))
    (local.set $total (i32.add (local.get $named) (local.get $ids)))
    (local.set $e (i32.add (local.get $dir_off) (i32.const 16)))
    (local.set $i (i32.const 0))
    (block $done (loop $loop
      (br_if $done (i32.ge_u (local.get $i) (local.get $total)))
      (local.set $eid (call $computer_name_load32 (i32.add (call $r_base) (local.get $e))))
      (local.set $doff (call $computer_name_load32 (i32.add (call $r_base) (i32.add (local.get $e) (i32.const 4)))))
      ;; If id is a string pointer (>= 0x10000) and entry is named (high bit set), compare strings
      (if (i32.and (i32.ge_u (local.get $id) (i32.const 0x10000))
                   (i32.ne (i32.and (local.get $eid) (i32.const 0x80000000)) (i32.const 0)))
        (then
          (if (call $rsrc_name_match (local.get $id)
                (i32.and (local.get $eid) (i32.const 0x7FFFFFFF)))
            (then
              (global.set $rsrc_matched_eid (local.get $eid))
              (return (local.get $doff))))))
      ;; Integer ID match
      (if (i32.and (i32.lt_u (local.get $id) (i32.const 0x10000))
                   (i32.eq (local.get $eid) (local.get $id)))
        (then
          (global.set $rsrc_matched_eid (local.get $eid))
          (return (local.get $doff))))
      (local.set $e (i32.add (local.get $e) (i32.const 8)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $loop)))
    (i32.const 0))

  ;; Resolve a resource template name (either MAKEINTRESOURCE integer or
  ;; a guest pointer to an ASCII string) to a stable integer key that
  ;; matches how the JS-side resource parser indexes RT_DIALOG / RT_MENU
  ;; entries: small integer for ID-based, raw directory eid (with high
  ;; bit set) for named entries. Returns 0 if the resource doesn't exist.
  ;; This is the WAT-side shim that lets CreateDialogParamA /
  ;; DialogBoxParamA accept string template names (e.g. freecell's
  ;; "STATISTICS" dialog) without the JS renderer needing to do string
  ;; lookup of its own.
  (func $rsrc_match_eid (param $type_id i32) (param $name_id i32) (result i32)
    (if (i32.eqz (call $find_resource (local.get $type_id) (local.get $name_id)))
      (then (return (i32.const 0))))
    (global.get $rsrc_matched_eid))

  ;; Choose which language of a resource to load, given the level-3 directory.
  ;; Returns the data-entry offset (relative to the resource directory), or 0.
  ;;
  ;; This used to take whichever entry came first, and a multilingual binary
  ;; does not put the one you want first: Win98's sndrec32.exe carries Arabic
  ;; alongside English, Arabic sorts lower, and its Properties sheet came up
  ;; with "EH'AB" and "%D:'! 'D#E1" on the buttons -- Arabic text read as
  ;; CP1252. The entries are sorted by language id, so preference has to be
  ;; expressed as a search rather than as an ordering.
  ;;
  ;; We present an en-US environment, so the order is: exact en-US, then
  ;; language-neutral, then any English sublanguage, then whatever is first.
  ;; That last fallback matters -- a single-language binary in any language is
  ;; still the resource the app expects.
  (func $rsrc_pick_language (param $lang_off i32) (result i32)
    (local $n i32) (local $i i32) (local $e i32) (local $id i32)
    (local $first i32) (local $neutral i32) (local $english i32)
    (local.set $n (i32.add
      (call $rsrc_directory_read16 (i32.add (call $r_base) (i32.add (local.get $lang_off) (i32.const 12))))
      (call $rsrc_directory_read16 (i32.add (call $r_base) (i32.add (local.get $lang_off) (i32.const 14))))))
    (if (i32.eqz (local.get $n)) (then (return (i32.const 0))))
    (local.set $e (i32.add (local.get $lang_off) (i32.const 16)))
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (local.get $n)))
      (local.set $id (call $computer_name_load32 (i32.add (call $r_base) (local.get $e))))
      ;; A level-3 entry id is a plain LANGID; nothing here is a named entry.
      (if (i32.eqz (local.get $first))
        (then (local.set $first (call $computer_name_load32
          (i32.add (call $r_base) (i32.add (local.get $e) (i32.const 4)))))))
      (if (i32.eq (local.get $id) (i32.const 0x0409))          ;; en-US, exact
        (then (return (call $computer_name_load32
          (i32.add (call $r_base) (i32.add (local.get $e) (i32.const 4)))))))
      (if (i32.eqz (local.get $id))                            ;; LANG_NEUTRAL
        (then (if (i32.eqz (local.get $neutral))
          (then (local.set $neutral (call $computer_name_load32
            (i32.add (call $r_base) (i32.add (local.get $e) (i32.const 4)))))))))
      (if (i32.eq (i32.and (local.get $id) (i32.const 0x3FF)) (i32.const 0x09)) ;; any English
        (then (if (i32.eqz (local.get $english))
          (then (local.set $english (call $computer_name_load32
            (i32.add (call $r_base) (i32.add (local.get $e) (i32.const 4)))))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (local.set $e (i32.add (local.get $e) (i32.const 8)))
      (br $scan)))
    (if (local.get $neutral) (then (return (local.get $neutral))))
    (if (local.get $english) (then (return (local.get $english))))
    (local.get $first))

  ;; FindResourceA: walk type→name→lang, return data entry offset
  (func $find_resource (param $type_id i32) (param $name_id i32) (result i32)
    (local $d i32) (local $lang_off i32) (local $n i32)
    ;; Bail cleanly when the active module has no resource directory (e.g. a DLL
    ;; with no .rsrc section, or an hInstance that didn't match any DLL).
    (if (i32.eqz (call $r_rva)) (then (return (i32.const 0))))
    ;; Level 1: find type
    (local.set $d (call $rsrc_find_entry (call $r_rva) (local.get $type_id)))
    (if (i32.eqz (local.get $d)) (then (return (i32.const 0))))
    ;; Level 2: find name (d has high bit set if subdirectory)
    (local.set $d (call $rsrc_find_entry
      (i32.add (call $r_rva) (i32.and (local.get $d) (i32.const 0x7FFFFFFF)))
      (local.get $name_id)))
    (if (i32.eqz (local.get $d)) (then (return (i32.const 0))))
    ;; Level 3: pick a language.
    (local.set $lang_off (i32.add (call $r_rva) (i32.and (local.get $d) (i32.const 0x7FFFFFFF))))
    (local.set $d (call $rsrc_pick_language (local.get $lang_off)))
    (if (i32.eqz (local.get $d)) (then (return (i32.const 0))))
    ;; d is now the offset of the data entry (RVA, size, codepage, reserved) relative to rsrc start
    ;; Return as offset from image_base (rsrc_rva + d)
    (i32.add (call $r_rva) (local.get $d)))

  ;; Wide-name companion used by APIs such as LoadMenuW. Keep the ordinary
  ;; finder ANSI so existing A-entry points and named class resources retain
  ;; their exact behavior.
  (func $find_resource_w (param $type_id i32) (param $name_id i32) (result i32)
    (local $entry i32)
    (global.set $rsrc_name_char_stride (i32.const 2))
    (local.set $entry (call $find_resource (local.get $type_id) (local.get $name_id)))
    (global.set $rsrc_name_char_stride (i32.const 1))
    (local.get $entry))

  ;; Find a WAVE resource by name ID. Walks L1 looking for named type "WAVE",
  ;; then L2 by integer name_id, then takes first lang entry.
  ;; Returns offset from image_base to data entry, or 0.
  (func $find_resource_named_type (param $name_id i32) (result i32)
    (local $base_wa i32) (local $total i32) (local $e i32) (local $i i32)
    (local $eid i32) (local $doff i32) (local $str_wa i32) (local $str_len i32)
    (local $type_subdir i32) (local $d i32) (local $lang_off i32) (local $n i32)
    ;; L1: scan entries for named type "WAVE"
    (if (i32.eqz (call $r_rva)) (then (return (i32.const 0))))
    (local.set $base_wa (call $g2w (i32.add (call $r_base) (call $r_rva))))
    (local.set $total (i32.add
      (i32.load16_u (i32.add (local.get $base_wa) (i32.const 12)))
      (i32.load16_u (i32.add (local.get $base_wa) (i32.const 14)))))
    (local.set $e (i32.add (call $r_rva) (i32.const 16)))
    (block $found_type
    (block $not_found
    (loop $l1
      (br_if $not_found (i32.ge_u (local.get $i) (local.get $total)))
      (local.set $eid (call $gl32 (i32.add (call $r_base) (local.get $e))))
      (local.set $doff (call $gl32 (i32.add (call $r_base) (i32.add (local.get $e) (i32.const 4)))))
      ;; Check if named entry (high bit set)
      (if (i32.and (local.get $eid) (i32.const 0x80000000))
        (then
          ;; String offset from rsrc start
          (local.set $str_wa (call $g2w (i32.add (call $r_base)
            (i32.add (call $r_rva) (i32.and (local.get $eid) (i32.const 0x7FFFFFFF))))))
          (local.set $str_len (i32.load16_u (local.get $str_wa)))
          ;; Check if "WAVE" (4 chars: W=0x57, A=0x41, V=0x56, E=0x45)
          (if (i32.and
                (i32.eq (local.get $str_len) (i32.const 4))
                (i32.and
                  (i32.eq (i32.load16_u (i32.add (local.get $str_wa) (i32.const 2))) (i32.const 0x57))
                  (i32.and
                    (i32.eq (i32.load16_u (i32.add (local.get $str_wa) (i32.const 4))) (i32.const 0x41))
                    (i32.and
                      (i32.eq (i32.load16_u (i32.add (local.get $str_wa) (i32.const 6))) (i32.const 0x56))
                      (i32.eq (i32.load16_u (i32.add (local.get $str_wa) (i32.const 8))) (i32.const 0x45))))))
            (then
              (local.set $type_subdir (local.get $doff))
              (br $found_type)))))
      (local.set $e (i32.add (local.get $e) (i32.const 8)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $l1))
    ) ;; $not_found
    (return (i32.const 0))
    ) ;; $found_type
    ;; L2: find name by integer ID in the type subdirectory
    (local.set $d (call $rsrc_find_entry
      (i32.add (call $r_rva) (i32.and (local.get $type_subdir) (i32.const 0x7FFFFFFF)))
      (local.get $name_id)))
    (if (i32.eqz (local.get $d)) (then (return (i32.const 0))))
    ;; L3: take first language entry
    (local.set $lang_off (i32.add (call $r_rva) (i32.and (local.get $d) (i32.const 0x7FFFFFFF))))
    (local.set $n (i32.add
      (i32.load16_u (call $g2w (i32.add (call $r_base) (i32.add (local.get $lang_off) (i32.const 12)))))
      (i32.load16_u (call $g2w (i32.add (call $r_base) (i32.add (local.get $lang_off) (i32.const 14)))))))
    (if (i32.eqz (local.get $n)) (then (return (i32.const 0))))
    (local.set $d (call $gl32 (i32.add (call $r_base) (i32.add (local.get $lang_off) (i32.const 20)))))
    (i32.add (call $r_rva) (local.get $d)))

  ;; Optional extra args appended after the exe name. JS sets these via
  ;; (export "set_extra_cmdline") before the first GetCommandLineA call.
  ;; Keep this mutable staging area out of the low static-string block. The old
  ;; 0x300 buffer overwrote names and labels through 0x3C7 when a long installer
  ;; command line was supplied, including the optional uxtheme.dll name.
  (global $EXTRA_CMDLINE_BUFFER i32 (region.addr $EXTRA_CMDLINE_BUFFER 0))
  (global $EXTRA_CMDLINE_BUFFER_SIZE i32 (region.size $EXTRA_CMDLINE_BUFFER))
  (global $extra_cmdline_len (mut i32) (i32.const 0))
  (func (export "set_extra_cmdline") (param $waddr i32) (param $len i32)
    (if (i32.gt_u (local.get $len) (i32.const 200))
      (then (local.set $len (i32.const 200))))
    (global.set $extra_cmdline_len (local.get $len))
    (memory.copy (global.get $EXTRA_CMDLINE_BUFFER) (local.get $waddr) (local.get $len)))

  ;; Build the ANSI CRT view of the command line beside GetCommandLineA's
  ;; immutable string. Layout within the allocation is:
  ;;   +0    raw command line              +500  __argv pointer cell
  ;;   +504  _acmdln pointer cell          +508  argc
  ;;   +512  token storage
  ;;   +1024 argv pointers                 +1532 empty envp
  ;; Extra arguments are split on spaces/tabs except inside double quotes.
  (func $exe_path_needs_quotes (result i32)
    (local $i i32) (local $ch i32)
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (global.get $exe_name_len)))
      (local.set $ch
        (i32.load8_u (i32.add (global.get $exe_name_wa) (local.get $i))))
      (if (i32.or
            (i32.eq (local.get $ch) (i32.const 0x20))
            (i32.eq (local.get $ch) (i32.const 0x09)))
        (then (return (i32.const 1))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (i32.const 0))

  (func $store_fake_argv_a (param $cmd i32) (param $path_len i32) (param $path_off i32)
    (local $dst i32) (local $argv i32) (local $argc i32)
    (local $i i32) (local $ch i32) (local $quoted i32)
    (local.set $dst (i32.add (local.get $cmd) (i32.const 512)))
    (local.set $argv (i32.add (local.get $cmd) (i32.const 1024)))
    ;; argv[0] is the same full path prefix exposed by GetCommandLineA.
    (call $gs32 (local.get $argv) (local.get $dst))
    (block $path_done (loop $path_copy
      (br_if $path_done (i32.ge_u (local.get $i) (local.get $path_len)))
      (call $gs8 (local.get $dst) (call $gl8
        (i32.add (local.get $cmd) (i32.add (local.get $path_off) (local.get $i)))))
      (local.set $dst (i32.add (local.get $dst) (i32.const 1)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $path_copy)))
    (call $gs8 (local.get $dst) (i32.const 0))
    (local.set $dst (i32.add (local.get $dst) (i32.const 1)))
    (local.set $argc (i32.const 1))
    (local.set $i (i32.const 0))
    (block $args_done (loop $next_arg
      ;; Skip unquoted separators between arguments.
      (block $have_arg (loop $skip_space
        (br_if $args_done (i32.ge_u (local.get $i) (global.get $extra_cmdline_len)))
        (local.set $ch (i32.load8_u
          (i32.add (global.get $EXTRA_CMDLINE_BUFFER) (local.get $i))))
        (br_if $have_arg
          (i32.and (i32.ne (local.get $ch) (i32.const 0x20))
                   (i32.ne (local.get $ch) (i32.const 0x09))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $skip_space)))
      ;; At most 126 arguments plus the terminating NULL fit in the table.
      (br_if $args_done (i32.ge_u (local.get $argc) (i32.const 126)))
      (call $gs32
        (i32.add (local.get $argv) (i32.shl (local.get $argc) (i32.const 2)))
        (local.get $dst))
      (local.set $argc (i32.add (local.get $argc) (i32.const 1)))
      (local.set $quoted (i32.const 0))
      (block $arg_done (loop $copy_arg
        (br_if $arg_done (i32.ge_u (local.get $i) (global.get $extra_cmdline_len)))
        (local.set $ch (i32.load8_u
          (i32.add (global.get $EXTRA_CMDLINE_BUFFER) (local.get $i))))
        (if (i32.eq (local.get $ch) (i32.const 0x22))
          (then
            (local.set $quoted (i32.eqz (local.get $quoted)))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (br $copy_arg)))
        (br_if $arg_done
          (i32.and (i32.eqz (local.get $quoted))
            (i32.or (i32.eq (local.get $ch) (i32.const 0x20))
                    (i32.eq (local.get $ch) (i32.const 0x09)))))
        (call $gs8 (local.get $dst) (local.get $ch))
        (local.set $dst (i32.add (local.get $dst) (i32.const 1)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $copy_arg)))
      (call $gs8 (local.get $dst) (i32.const 0))
      (local.set $dst (i32.add (local.get $dst) (i32.const 1)))
      (br $next_arg)))
    (call $gs32
      (i32.add (local.get $argv) (i32.shl (local.get $argc) (i32.const 2)))
      (i32.const 0))
    (call $gs32 (i32.add (local.get $cmd) (i32.const 500)) (local.get $argv))
    (call $gs32 (i32.add (local.get $cmd) (i32.const 504)) (local.get $cmd))
    (call $gs32 (i32.add (local.get $cmd) (i32.const 508)) (local.get $argc))
    (call $gs32 (i32.add (local.get $cmd) (i32.const 1532)) (i32.const 0)))

  (func $resolve_msvcrt_data_import_a (param $name_wa i32) (result i32)
    (if (i32.eqz (global.get $fake_cmdline_addr))
      (then (call $store_fake_cmdline)))
    ;; msvcrt exports _acmdln as a char * data symbol, __argc as an int data
    ;; symbol, and __argv as a char ** data symbol. PE IAT entries need the
    ;; address of each exported cell, not a callable API thunk. Keep _acmdln on
    ;; the same cell returned by __p__acmdln and dynamic GetProcAddress.
    (if (i32.and
          (i32.eq (i32.load (local.get $name_wa)) (i32.const 0x6d63615f)) ;; "_acm"
          (i32.eq (i32.load (i32.add (local.get $name_wa) (i32.const 4)))
            (i32.const 0x006e6c64))) ;; "dln\0"
      (then (return (i32.add (global.get $fake_cmdline_addr) (i32.const 504)))))
    (if (i32.and
          (i32.and
            (i32.eq (i32.load (local.get $name_wa)) (i32.const 0x72615f5f)) ;; "__ar"
            (i32.eq (i32.load16_u (i32.add (local.get $name_wa) (i32.const 4))) (i32.const 0x6367))) ;; "gc"
          (i32.eqz (i32.load8_u (i32.add (local.get $name_wa) (i32.const 6)))))
      (then (return (i32.add (global.get $fake_cmdline_addr) (i32.const 508)))))
    (if (i32.and
          (i32.and
            (i32.eq (i32.load (local.get $name_wa)) (i32.const 0x72615f5f)) ;; "__ar"
            (i32.eq (i32.load16_u (i32.add (local.get $name_wa) (i32.const 4))) (i32.const 0x7667))) ;; "gv"
          (i32.eqz (i32.load8_u (i32.add (local.get $name_wa) (i32.const 6)))))
      (then (return (i32.add (global.get $fake_cmdline_addr) (i32.const 500)))))
    (i32.const 0))

  (func $store_fake_cmdline
    (local $ptr i32) (local $dst i32) (local $len i32) (local $path_len i32)
    (local $extra i32) (local $quoted i32)
    (local.set $ptr (call $heap_alloc (i32.const 1536)))
    (global.set $fake_cmdline_addr (local.get $ptr))
    (global.set $msvcrt_acmdln_ptr (local.get $ptr))
    ;; Write the full path matching GetModuleFileNameA. Windows quotes argv[0]
    ;; in the raw command line when it contains whitespace; installers parse
    ;; this string themselves and otherwise mistake the remainder for args.
    (local.set $dst (call $g2w (local.get $ptr)))
    (local.set $quoted (call $exe_path_needs_quotes))
    (if (local.get $quoted)
      (then
        (i32.store8 (local.get $dst) (i32.const 0x22))
        (local.set $dst (i32.add (local.get $dst) (i32.const 1)))))
    (i32.store8 (local.get $dst) (global.get $exe_drive))
    (i32.store8 (i32.add (local.get $dst) (i32.const 1)) (i32.const 0x3A))  ;; ':'
    (i32.store8 (i32.add (local.get $dst) (i32.const 2)) (i32.const 0x5C))  ;; '\'
    (local.set $len (global.get $exe_name_len))
    (memory.copy (i32.add (local.get $dst) (i32.const 3))
      (global.get $exe_name_wa) (local.get $len))
    (local.set $path_len (i32.add (local.get $len) (i32.const 3)))
    (local.set $len (local.get $path_len))
    (if (local.get $quoted)
      (then
        (i32.store8 (i32.add (local.get $dst) (local.get $len)) (i32.const 0x22))
        (local.set $len (i32.add (local.get $len) (i32.const 2)))))
    ;; $dst was advanced past the opening quote for the path copy. Raw-line
    ;; offsets below are relative to the allocation itself.
    (local.set $dst (call $g2w (local.get $ptr)))
    ;; If extra args were set via $set_extra_cmdline, append " <args>".
    (local.set $extra (global.get $extra_cmdline_len))
    (if (i32.gt_u (local.get $extra) (i32.const 0))
      (then
        (i32.store8 (i32.add (local.get $dst) (local.get $len)) (i32.const 0x20)) ;; ' '
        (local.set $len (i32.add (local.get $len) (i32.const 1)))
        (memory.copy (i32.add (local.get $dst) (local.get $len))
          (global.get $EXTRA_CMDLINE_BUFFER) (local.get $extra))
        (local.set $len (i32.add (local.get $len) (local.get $extra)))))
    (i32.store8 (i32.add (local.get $dst) (local.get $len)) (i32.const 0))
    (call $store_fake_argv_a (local.get $ptr) (local.get $path_len) (local.get $quoted)))

  (func $store_fake_argv_w (param $cmd i32) (param $path_len i32) (param $path_off i32)
    (local $dst i32) (local $argv i32) (local $argc i32)
    (local $i i32) (local $ch i32) (local $quoted i32)
    (local.set $dst (i32.add (local.get $cmd) (i32.const 1024)))
    (local.set $argv (i32.add (local.get $cmd) (i32.const 1536)))
    (call $gs32 (local.get $argv) (local.get $dst))
    (block $path_done (loop $path_copy
      (br_if $path_done (i32.ge_u (local.get $i) (local.get $path_len)))
      (call $gs16
        (local.get $dst)
        (call $gl16 (i32.add (local.get $cmd)
          (i32.shl (i32.add (local.get $path_off) (local.get $i)) (i32.const 1)))))
      (local.set $dst (i32.add (local.get $dst) (i32.const 2)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $path_copy)))
    (call $gs16 (local.get $dst) (i32.const 0))
    (local.set $dst (i32.add (local.get $dst) (i32.const 2)))
    (local.set $argc (i32.const 1))
    (local.set $i (i32.const 0))
    (block $args_done (loop $next_arg
      (block $have_arg (loop $skip_space
        (br_if $args_done (i32.ge_u (local.get $i) (global.get $extra_cmdline_len)))
        (local.set $ch (i32.load8_u
          (i32.add (global.get $EXTRA_CMDLINE_BUFFER) (local.get $i))))
        (br_if $have_arg
          (i32.and (i32.ne (local.get $ch) (i32.const 0x20))
                   (i32.ne (local.get $ch) (i32.const 0x09))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $skip_space)))
      (br_if $args_done (i32.ge_u (local.get $argc) (i32.const 126)))
      (call $gs32
        (i32.add (local.get $argv) (i32.shl (local.get $argc) (i32.const 2)))
        (local.get $dst))
      (local.set $argc (i32.add (local.get $argc) (i32.const 1)))
      (local.set $quoted (i32.const 0))
      (block $arg_done (loop $copy_arg
        (br_if $arg_done (i32.ge_u (local.get $i) (global.get $extra_cmdline_len)))
        (local.set $ch (i32.load8_u
          (i32.add (global.get $EXTRA_CMDLINE_BUFFER) (local.get $i))))
        (if (i32.eq (local.get $ch) (i32.const 0x22))
          (then
            (local.set $quoted (i32.eqz (local.get $quoted)))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (br $copy_arg)))
        (br_if $arg_done
          (i32.and (i32.eqz (local.get $quoted))
            (i32.or (i32.eq (local.get $ch) (i32.const 0x20))
                    (i32.eq (local.get $ch) (i32.const 0x09)))))
        (call $gs16 (local.get $dst) (local.get $ch))
        (local.set $dst (i32.add (local.get $dst) (i32.const 2)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $copy_arg)))
      (call $gs16 (local.get $dst) (i32.const 0))
      (local.set $dst (i32.add (local.get $dst) (i32.const 2)))
      (br $next_arg)))
    (call $gs32
      (i32.add (local.get $argv) (i32.shl (local.get $argc) (i32.const 2)))
      (i32.const 0))
    (call $gs32 (i32.add (local.get $cmd) (i32.const 772)) (local.get $argc))
    (call $gs32 (i32.add (local.get $cmd) (i32.const 776)) (local.get $argv))
    (call $gs32 (i32.add (local.get $cmd) (i32.const 784))
      (i32.add (local.get $cmd) (i32.const 2040)))
    (call $gs32 (i32.add (local.get $cmd) (i32.const 2040)) (i32.const 0)))

  (func $store_fake_wcmdline
    (local $ptr i32) (local $i i32) (local $len i32) (local $path_len i32)
    (local $extra i32) (local $quoted i32) (local $base i32)
    (local.set $ptr (call $heap_alloc (i32.const 2048)))
    (global.set $msvcrt_wcmdln_ptr (local.get $ptr))
    ;; Mirror the ANSI command line, including argv[0] quotes, as UTF-16.
    (local.set $quoted (call $exe_path_needs_quotes))
    (if (local.get $quoted)
      (then (call $gs16 (local.get $ptr) (i32.const 0x22))))
    (local.set $base (i32.add (local.get $ptr) (i32.shl (local.get $quoted) (i32.const 1))))
    (call $gs16 (local.get $base) (global.get $exe_drive))
    (call $gs16 (i32.add (local.get $base) (i32.const 2)) (i32.const 0x3A))  ;; ':'
    (call $gs16 (i32.add (local.get $base) (i32.const 4)) (i32.const 0x5C))  ;; '\'
    (local.set $len (global.get $exe_name_len))
    (block $done (loop $copy
      (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
      (call $gs16
        (i32.add (local.get $base) (i32.shl (i32.add (local.get $i) (i32.const 3)) (i32.const 1)))
        (i32.load8_u (i32.add (global.get $exe_name_wa) (local.get $i))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $copy)))
    (local.set $path_len (i32.add (local.get $len) (i32.const 3)))
    (local.set $len (local.get $path_len))
    (if (local.get $quoted)
      (then
        (call $gs16 (i32.add (local.get $base) (i32.shl (local.get $len) (i32.const 1)))
          (i32.const 0x22))
        (local.set $len (i32.add (local.get $len) (i32.const 2)))))
    (local.set $extra (global.get $extra_cmdline_len))
    (if (i32.gt_u (local.get $extra) (i32.const 0))
      (then
        (call $gs16 (i32.add (local.get $ptr) (i32.shl (local.get $len) (i32.const 1))) (i32.const 0x20))
        (local.set $len (i32.add (local.get $len) (i32.const 1)))
        (local.set $i (i32.const 0))
        (block $done2 (loop $copy2
          (br_if $done2 (i32.ge_u (local.get $i) (local.get $extra)))
          (call $gs16
            (i32.add (local.get $ptr) (i32.shl (i32.add (local.get $len) (local.get $i)) (i32.const 1)))
            (i32.load8_u (i32.add (global.get $EXTRA_CMDLINE_BUFFER) (local.get $i))))
          (local.set $i (i32.add (local.get $i) (i32.const 1)))
          (br $copy2)))
        (local.set $len (i32.add (local.get $len) (local.get $extra)))))
    (call $gs16 (i32.add (local.get $ptr) (i32.shl (local.get $len) (i32.const 1))) (i32.const 0))
    ;; Scratch records used by __p__wcmdln and __wgetmainargs.
    (call $gs32 (i32.add (local.get $ptr) (i32.const 768)) (local.get $ptr))
    (call $store_fake_argv_w (local.get $ptr) (local.get $path_len) (local.get $quoted)))
  (func $guest_strlen (param $gp i32) (result i32)
    (local $len i32)
    (block $d (loop $l
      (br_if $d (i32.eqz (call $gl8 (i32.add (local.get $gp) (local.get $len)))))
      (local.set $len (i32.add (local.get $len) (i32.const 1)))
      (br_if $d (i32.ge_u (local.get $len) (i32.const 65536))) (br $l)))
    (local.get $len))
  (func $guest_strcpy (param $dst i32) (param $src i32)
    (local $i i32) (local $ch i32)
    (block $d (loop $l
      (local.set $ch (call $gl8 (i32.add (local.get $src) (local.get $i))))
      (call $gs8 (i32.add (local.get $dst) (local.get $i)) (local.get $ch))
      (br_if $d (i32.eqz (local.get $ch)))
      (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $l))))
  (func $guest_strncpy (param $dst i32) (param $src i32) (param $max i32)
    (local $i i32) (local $ch i32)
    (if (i32.le_s (local.get $max) (i32.const 0)) (then (return)))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $i) (i32.sub (local.get $max) (i32.const 1))))
      (local.set $ch (call $gl8 (i32.add (local.get $src) (local.get $i))))
      (call $gs8 (i32.add (local.get $dst) (local.get $i)) (local.get $ch))
      (br_if $d (i32.eqz (local.get $ch)))
      (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $l)))
    ;; Null-terminate
    (call $gs8 (i32.add (local.get $dst) (local.get $i)) (i32.const 0)))

  ;; Wide string helpers (UTF-16LE, 2 bytes per char)
  (func $guest_wcslen (param $gp i32) (result i32)
    (local $len i32)
    (block $d (loop $l
      (br_if $d (i32.eqz (call $gl16 (i32.add (local.get $gp) (i32.shl (local.get $len) (i32.const 1))))))
      (local.set $len (i32.add (local.get $len) (i32.const 1)))
      (br_if $d (i32.ge_u (local.get $len) (i32.const 32768))) (br $l)))
    (local.get $len))

  (func $guest_wcscpy (param $dst i32) (param $src i32)
    (local $i i32) (local $ch i32)
    (block $d (loop $l
      (local.set $ch (call $gl16 (i32.add (local.get $src) (i32.shl (local.get $i) (i32.const 1)))))
      (call $gs16 (i32.add (local.get $dst) (i32.shl (local.get $i) (i32.const 1))) (local.get $ch))
      (br_if $d (i32.eqz (local.get $ch)))
      (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $l))))

  (func $guest_wcsncpy (param $dst i32) (param $src i32) (param $max i32)
    (local $i i32) (local $ch i32)
    ;; lstrcpynW copies up to max-1 chars, NUL-terminates
    (if (i32.le_s (local.get $max) (i32.const 0)) (then (return)))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $i) (i32.sub (local.get $max) (i32.const 1))))
      (local.set $ch (call $gl16 (i32.add (local.get $src) (i32.shl (local.get $i) (i32.const 1)))))
      (call $gs16 (i32.add (local.get $dst) (i32.shl (local.get $i) (i32.const 1))) (local.get $ch))
      (br_if $d (i32.eqz (local.get $ch)))
      (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $l)))
    (call $gs16 (i32.add (local.get $dst) (i32.shl (local.get $i) (i32.const 1))) (i32.const 0)))

  ;; ---- Code page character conversion (DBCS stage 1: CP950 tables) ----
  ;; Single-character results are packed: bits 0..15 the character (decode)
  ;; or the emitted bytes, first byte in bits 0..7 (encode); bits 16..23 the
  ;; byte count consumed (decode) or produced (encode); bit 24 set when the
  ;; decode input was an invalid/unmapped sequence, or when encode fell back
  ;; to the default byte. $ansi_char_decode / $ansi_char_encode take an
  ;; already-resolved code page (see $resolve_code_page below).
  ;;
  ;; Only CP950 has conversion tables so far. The dispatch is by code page,
  ;; so 932/936/949 join by adding a table and one branch; until then they —
  ;; and every SBCS page — keep the exact historical identity behavior
  ;; (decode: byte -> same code point, encode: low-byte truncation), which is
  ;; also what keeps the CP1252 path byte-for-byte unchanged, including the
  ;; 0x80..0x9F identity convention the font layer uses.
  (func $cp_has_conversion_tables (param $cp i32) (result i32)
    (i32.or (i32.eq (local.get $cp) (i32.const 950))
      (i32.eq (local.get $cp) (i32.const 932))))

  ;; Big5 trail index: 0..62 for trails 0x40..0x7E, 63..156 for 0xA1..0xFE,
  ;; -1 outside both ranges.
  (func $big5_trail_index (param $ch i32) (result i32)
    (if (i32.and (i32.ge_u (local.get $ch) (i32.const 0x40)) (i32.le_u (local.get $ch) (i32.const 0x7E)))
      (then (return (i32.sub (local.get $ch) (i32.const 0x40)))))
    (if (i32.and (i32.ge_u (local.get $ch) (i32.const 0xA1)) (i32.le_u (local.get $ch) (i32.const 0xFE)))
      (then (return (i32.add (i32.sub (local.get $ch) (i32.const 0xA1)) (i32.const 63)))))
    (i32.const -1))

  ;; Decode one character from its first two bytes in resolved page $cp,
  ;; from Microsoft's CP950 table (bestfit950.txt, 01c-big5-tables).
  ;; $avail bounds the logical read: a pair is formed only when two bytes
  ;; remain (string walkers with a NUL-terminated source pass a huge
  ;; $avail and stop at the terminator before decoding it).
  ;;   - a non-lead byte decodes through the table's single-byte part
  ;;     (ASCII, 0x80 -> U+0080, 0xFF -> U+F8F8);
  ;;   - whether a byte leads a pair is $is_dbcs_lead_byte_for_cp's answer,
  ;;     the same one IsDBCSLeadByte, CharNextA, _mbsinc and GetCPInfo give
  ;;     (0x81..0xFE, the table's DBCSRANGE);
  ;;   - a lead with a trail in 0x40..0x7E / 0xA1..0xFE decodes through the
  ;;     table's pair part; every EUDC pair is a Private Use Area character;
  ;;   - what the table does not map decodes to its default char U+003F,
  ;;     flagged invalid (bit 24) for MB_ERR_INVALID_CHARS: an unmapped
  ;;     pair consumes both bytes; a lead byte with no byte after it, or
  ;;     whose next byte is outside both trail ranges, consumes the lead
  ;;     alone, so a NUL / ASCII / control byte is never swallowed as a
  ;;     trail. (Those two consumption choices are not defined by
  ;;     Microsoft's data; they are the conservative reading.)
  ;; The two entry points below are this core plus a byte source: guest
  ;; addresses through $gl8 for the conversion family, raw linear memory
  ;; for the GDI text funnels (stage 2), whose callers hand over pointers
  ;; their own callers already resolved.
  (func $cp_char_decode (param $cp i32) (param $b0 i32) (param $b1 i32) (param $avail i32) (result i32)
    (local $tidx i32) (local $w i32)
    (if (i32.eq (local.get $cp) (i32.const 932))
      (then (return (call $cp932_char_decode (local.get $b0) (local.get $b1) (local.get $avail)))))
    (if (i32.eqz (call $cp_has_conversion_tables (local.get $cp)))
      (then (return (i32.or (local.get $b0) (i32.const 0x10000)))))
    ;; CP950 single byte: the generator guarantees every non-lead byte has
    ;; a single-byte entry.
    (if (i32.eqz (call $is_dbcs_lead_byte_for_cp (local.get $cp) (local.get $b0)))
      (then (return (i32.or
        (i32.load16_u (i32.add (global.get $BIG5_DECODE_TABLE)
          (i32.shl (local.get $b0) (i32.const 1))))
        (i32.const 0x10000)))))
    (if (i32.lt_u (local.get $avail) (i32.const 2)) ;; lone lead at buffer end
      (then (return (i32.or (global.get $BIG5_DEFAULT_WCHAR) (i32.const 0x1010000)))))
    (local.set $tidx (call $big5_trail_index (local.get $b1)))
    (if (i32.lt_s (local.get $tidx) (i32.const 0)) ;; not a trail: lead alone
      (then (return (i32.or (global.get $BIG5_DEFAULT_WCHAR) (i32.const 0x1010000)))))
    (local.set $w (i32.load16_u (i32.add (global.get $BIG5_DECODE_TABLE)
      (i32.shl
        (i32.add (global.get $BIG5_SB_ENTRIES)
          (i32.add
            (i32.mul (i32.sub (local.get $b0) (global.get $BIG5_LEAD_FIRST)) (i32.const 157))
            (local.get $tidx)))
        (i32.const 1)))))
    (if (i32.eqz (local.get $w)) ;; unmapped pair: both bytes consumed
      (then (return (i32.or (global.get $BIG5_DEFAULT_WCHAR) (i32.const 0x1020000)))))
    (i32.or (local.get $w) (i32.const 0x20000)))

  ;; Whether decoding the byte after $b0 is even a question in page $cp:
  ;; a table-backed page, a lead byte, a pair available. The entry points
  ;; fetch the trail byte only then, so a read at the very edge of an
  ;; allocation behaves exactly as the pre-core code did.
  (func $cp_may_pair (param $cp i32) (param $b0 i32) (param $avail i32) (result i32)
    (i32.and (call $cp_has_conversion_tables (local.get $cp))
      (i32.and (call $is_dbcs_lead_byte_for_cp (local.get $cp) (local.get $b0))
        (i32.ge_u (local.get $avail) (i32.const 2)))))

  ;; Decode the character at guest address $gp in resolved page $cp.
  (func $ansi_char_decode (param $cp i32) (param $gp i32) (param $avail i32) (result i32)
    (local $b0 i32)
    (local.set $b0 (call $gl8 (local.get $gp)))
    (call $cp_char_decode (local.get $cp) (local.get $b0)
      (if (result i32) (call $cp_may_pair (local.get $cp) (local.get $b0) (local.get $avail))
        (then (call $gl8 (i32.add (local.get $gp) (i32.const 1))))
        (else (i32.const 0)))
      (local.get $avail)))

  ;; Decode the character at linear-memory address $wa in resolved page
  ;; $cp — the GDI funnels' byte source. Every mapping decision is
  ;; $cp_char_decode's; this is a second pair of eyes, not a second brain.
  (func $ansi_char_decode_wa (param $cp i32) (param $wa i32) (param $avail i32) (result i32)
    (local $b0 i32)
    (local.set $b0 (i32.load8_u (local.get $wa)))
    (call $cp_char_decode (local.get $cp) (local.get $b0)
      (if (result i32) (call $cp_may_pair (local.get $cp) (local.get $b0) (local.get $avail))
        (then (i32.load8_u (i32.add (local.get $wa) (i32.const 1))))
        (else (i32.const 0)))
      (local.get $avail)))

  ;; Encode one WCHAR in resolved page $cp; $def/$def_len are the default
  ;; character for unmapped characters, packed in emit order (first byte in
  ;; bits 0..7, second in bits 8..15) — in a DBCS page the API's default
  ;; character is itself two bytes and must be emitted whole, never
  ;; truncated to its first byte. Packing mirrors $ansi_char_decode.
  ;; CP950 encodes through Microsoft's WCTABLE, best-fit entries included
  ;; (U+00A5 -> A2 44): that is WideCharToMultiByte's default on every
  ;; Windows, and Win98 has no way to turn it off. Characters WCTABLE does
  ;; not list (HKSCS-only ones among them) take the default char.
  (func $ansi_char_encode (param $cp i32) (param $wc i32) (param $def i32) (param $def_len i32) (result i32)
    (local $lo i32) (local $hi i32) (local $mid i32) (local $entry i32)
    (if (i32.eq (local.get $cp) (i32.const 932))
      (then (return (call $cp932_char_encode (local.get $wc) (local.get $def) (local.get $def_len)))))
    (if (i32.eqz (call $cp_has_conversion_tables (local.get $cp)))
      (then (return (i32.or (i32.and (local.get $wc) (i32.const 0xFF)) (i32.const 0x10000)))))
    ;; CP950: ASCII encodes as itself.
    (if (i32.lt_u (local.get $wc) (i32.const 0x80))
      (then (return (i32.or (local.get $wc) (i32.const 0x10000)))))
    ;; Binary search the code-point-sorted encode table.
    (local.set $lo (i32.const 0))
    (local.set $hi (global.get $BIG5_ENCODE_COUNT))
    (block $done (loop $search
      (br_if $done (i32.ge_u (local.get $lo) (local.get $hi)))
      (local.set $mid (i32.shr_u (i32.add (local.get $lo) (local.get $hi)) (i32.const 1)))
      (local.set $entry (i32.load (i32.add (global.get $BIG5_ENCODE_TABLE) (i32.shl (local.get $mid) (i32.const 2)))))
      (if (i32.lt_u (local.get $wc) (i32.shr_u (local.get $entry) (i32.const 16)))
        (then (local.set $hi (local.get $mid)))
        (else
          (if (i32.gt_u (local.get $wc) (i32.shr_u (local.get $entry) (i32.const 16)))
            (then (local.set $lo (i32.add (local.get $mid) (i32.const 1))))
            (else
              ;; A single-byte entry (0x80 for U+0080, 0xFF for U+F8F8,
              ;; best-fit single bytes) is emitted as one byte.
              (if (i32.lt_u (i32.and (local.get $entry) (i32.const 0xFFFF)) (i32.const 0x100))
                (then (return (i32.or (i32.and (local.get $entry) (i32.const 0xFF))
                  (i32.const 0x10000)))))
              ;; The table stores (lead << 8) | trail; the packed result
              ;; wants emit order — lead in bits 0..7, trail in bits 8..15.
              (return (i32.or
                (i32.or
                  (i32.and (i32.shr_u (local.get $entry) (i32.const 8)) (i32.const 0xFF))
                  (i32.shl (i32.and (local.get $entry) (i32.const 0xFF)) (i32.const 8)))
                (i32.const 0x20000)))))))
      (br $search)))
    ;; Unmapped: the default character, whole, flagged.
    (i32.or
      (i32.or
        (i32.and (local.get $def)
          (select (i32.const 0xFFFF) (i32.const 0xFF)
            (i32.eq (local.get $def_len) (i32.const 2))))
        (i32.shl (local.get $def_len) (i32.const 16)))
      (i32.const 0x1000000)))

  ;; Convert ANSI string at guest src to wide string at guest dst in page
  ;; $cp (unresolved; CP_ACP tracks the process page), at most $max wide
  ;; slots including the terminator. Returns characters written, terminator
  ;; excluded — the historical $ansi_to_wide contract.
  (func $ansi_to_wide_cp (param $cp i32) (param $src i32) (param $dst i32) (param $max i32) (result i32)
    (local $i i32) (local $n i32) (local $dec i32)
    (local.set $cp (call $resolve_code_page (local.get $cp)))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $n) (i32.sub (local.get $max) (i32.const 1))))
      (br_if $d (i32.eqz (call $gl8 (i32.add (local.get $src) (local.get $i)))))
      (local.set $dec (call $ansi_char_decode (local.get $cp) (i32.add (local.get $src) (local.get $i)) (i32.const 0x7FFFFFFF)))
      (call $gs16 (i32.add (local.get $dst) (i32.shl (local.get $n) (i32.const 1))) (i32.and (local.get $dec) (i32.const 0xFFFF)))
      (local.set $i (i32.add (local.get $i) (i32.shr_u (i32.and (local.get $dec) (i32.const 0xFF0000)) (i32.const 16))))
      (local.set $n (i32.add (local.get $n) (i32.const 1)))
      (br $l)))
    (call $gs16 (i32.add (local.get $dst) (i32.shl (local.get $n) (i32.const 1))) (i32.const 0))
    (local.get $n))

  ;; Convert ANSI string at guest src to wide string at guest dst, max wchars. Returns length.
  (func $ansi_to_wide (param $src i32) (param $dst i32) (param $max i32) (result i32)
    (call $ansi_to_wide_cp (i32.const 0) (local.get $src) (local.get $dst) (local.get $max)))

  ;; Counted, linear-memory counterpart of $ansi_to_wide_cp for the GDI
  ;; text funnels (stage 2): decode $byte_count bytes at $src — negative
  ;; reads to the NUL terminator, DrawText style — in unresolved page $cp
  ;; into $dst, at most $max WCHARs, and return the character count. No
  ;; terminator is stored: the funnels hand counted strings to a pipeline
  ;; that takes counted strings.
  (func $ansi_counted_to_wide_wa (param $cp i32) (param $src i32) (param $byte_count i32)
        (param $dst i32) (param $max i32) (result i32)
    (local $i i32) (local $n i32) (local $dec i32) (local $avail i32)
    (local.set $cp (call $resolve_code_page (local.get $cp)))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $n) (local.get $max)))
      (if (i32.lt_s (local.get $byte_count) (i32.const 0))
        (then
          (br_if $d (i32.eqz (i32.load8_u (i32.add (local.get $src) (local.get $i)))))
          (local.set $avail (i32.const 0x7FFFFFFF)))
        (else
          (br_if $d (i32.ge_u (local.get $i) (local.get $byte_count)))
          (local.set $avail (i32.sub (local.get $byte_count) (local.get $i)))))
      (local.set $dec (call $ansi_char_decode_wa (local.get $cp)
        (i32.add (local.get $src) (local.get $i)) (local.get $avail)))
      (i32.store16 (i32.add (local.get $dst) (i32.shl (local.get $n) (i32.const 1)))
        (i32.and (local.get $dec) (i32.const 0xFFFF)))
      (local.set $i (i32.add (local.get $i)
        (i32.shr_u (i32.and (local.get $dec) (i32.const 0xFF0000)) (i32.const 16))))
      (local.set $n (i32.add (local.get $n) (i32.const 1)))
      (br $l)))
    (local.get $n))

  ;; The process-page half of the gate the GDI text funnels apply before
  ;; decoding an ANSI string ($text_decode_cp_for_dc in 10f-gdi-dc.wat
  ;; consults the selected font's charset first): the resolved process
  ;; ANSI page when it has conversion tables, else 0 — 0 leaves the
  ;; string on the historical byte-per-character path, byte-for-byte what
  ;; unconverted pages have always done.
  (func $text_decode_code_page (result i32)
    (local $cp i32)
    (local.set $cp (call $resolve_code_page (i32.const 0)))
    (select (local.get $cp) (i32.const 0)
      (call $cp_has_conversion_tables (local.get $cp))))

  ;; Convert wide string at guest src to ANSI at guest dst in page $cp, at
  ;; most $max bytes including the terminator; a two-byte character is never
  ;; split to fit. Returns bytes written, terminator excluded — the
  ;; historical $wide_to_ansi contract, with byte (not character) accounting
  ;; so DBCS output is bounded by the same limit.
  (func $wide_to_ansi_cp (param $cp i32) (param $src i32) (param $dst i32) (param $max i32) (result i32)
    (local $i i32) (local $n i32) (local $enc i32) (local $elen i32) (local $ch i32)
    (local.set $cp (call $resolve_code_page (local.get $cp)))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $n) (i32.sub (local.get $max) (i32.const 1))))
      (local.set $ch (call $gl16 (i32.add (local.get $src) (i32.shl (local.get $i) (i32.const 1)))))
      (br_if $d (i32.eqz (local.get $ch)))
      (local.set $enc (call $ansi_char_encode (local.get $cp) (local.get $ch) (i32.const 0x3F) (i32.const 1)))
      (local.set $elen (i32.shr_u (i32.and (local.get $enc) (i32.const 0xFF0000)) (i32.const 16)))
      ;; Do not split a pair at the buffer edge; the terminator needs a slot.
      (br_if $d (i32.gt_u (i32.add (local.get $n) (local.get $elen)) (i32.sub (local.get $max) (i32.const 1))))
      (call $gs8 (i32.add (local.get $dst) (local.get $n)) (i32.and (local.get $enc) (i32.const 0xFF)))
      (if (i32.eq (local.get $elen) (i32.const 2))
        (then (call $gs8 (i32.add (local.get $dst) (i32.add (local.get $n) (i32.const 1))) (i32.and (i32.shr_u (local.get $enc) (i32.const 8)) (i32.const 0xFF)))))
      (local.set $n (i32.add (local.get $n) (local.get $elen)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $l)))
    (call $gs8 (i32.add (local.get $dst) (local.get $n)) (i32.const 0))
    (local.get $n))

  ;; Encode $chars UTF-16 units at linear $src into the process ANSI page at
  ;; linear $dst, at most $cap bytes, no terminator; a two-byte character is
  ;; never split to fit. Returns bytes written. This is how a Win32 module's
  ;; UTF-16 resources (RT_STRING, RT_DIALOG, RT_MENU labels) reach an ANSI
  ;; caller: Windows converts them with the ANSI code page, so a Big5 build's
  ;; string table arrives as Big5 bytes. Without conversion tables the
  ;; encoder's identity path keeps the historical low-byte copy exactly.
  (func $wide_wa_to_ansi_wa (param $src i32) (param $chars i32) (param $dst i32)
        (param $cap i32) (result i32)
    (local $cp i32) (local $j i32) (local $n i32) (local $enc i32) (local $elen i32)
    (local.set $cp (call $resolve_code_page (i32.const 0)))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $j) (local.get $chars)))
      (local.set $enc (call $ansi_char_encode (local.get $cp)
        (i32.load16_u (i32.add (local.get $src) (i32.shl (local.get $j) (i32.const 1))))
        (i32.const 0x3F) (i32.const 1)))
      (local.set $elen (i32.shr_u (i32.and (local.get $enc) (i32.const 0xFF0000)) (i32.const 16)))
      (br_if $d (i32.gt_u (i32.add (local.get $n) (local.get $elen)) (local.get $cap)))
      (i32.store8 (i32.add (local.get $dst) (local.get $n)) (local.get $enc))
      (if (i32.eq (local.get $elen) (i32.const 2))
        (then (i32.store8 (i32.add (local.get $dst) (i32.add (local.get $n) (i32.const 1)))
          (i32.shr_u (local.get $enc) (i32.const 8)))))
      (local.set $n (i32.add (local.get $n) (local.get $elen)))
      (local.set $j (i32.add (local.get $j) (i32.const 1)))
      (br $l)))
    (local.get $n))

  ;; Convert wide string at guest src to ANSI at guest dst, max bytes. Returns length.
  (func $wide_to_ansi (param $src i32) (param $dst i32) (param $max i32) (result i32)
    (call $wide_to_ansi_cp (i32.const 0) (local.get $src) (local.get $dst) (local.get $max)))

  ;; The pre-conversion MultiByteToWideChar, preserved exactly: the page
  ;; argument was ignored, every byte expanded to its own WCHAR, a short
  ;; buffer silently truncated the copy, and no error was ever set. This
  ;; remains the behavior of the API in every launch but a CP950 one, and
  ;; in a CP950 launch for every page but 950 — the conversion semantics
  ;; below are opt-in per launch (ansiCodePage: 950), so an app that did
  ;; not ask for a DBCS page observes no change at all, whatever page it
  ;; names (CP65001 and CP850 included).
  (func $multi_byte_to_wide_char_legacy (param $src i32) (param $src_len i32) (param $dst i32) (param $dst_len i32) (result i32)
    (local $i i32) (local $src_wa i32) (local $dst_wa i32)
    (local.set $src_wa (call $g2w (local.get $src)))
    (if (local.get $dst) (then (local.set $dst_wa (call $g2w (local.get $dst)))))
    (if (i32.eq (local.get $src_len) (i32.const -1)) ;; srcLen=-1 means NUL-terminated
      (then (local.set $src_len (i32.add (call $strlen (local.get $src_wa)) (i32.const 1)))))
    (if (i32.eqz (local.get $dst)) ;; query required size
      (then (return (local.get $src_len))))
    (block $done (loop $lp
      (br_if $done (i32.ge_u (local.get $i) (local.get $src_len)))
      (br_if $done (i32.ge_u (local.get $i) (local.get $dst_len)))
      (i32.store16 (i32.add (local.get $dst_wa) (i32.shl (local.get $i) (i32.const 1)))
        (i32.load8_u (i32.add (local.get $src_wa) (local.get $i))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $lp)))
    (local.get $i))

  ;; The pre-conversion WideCharToMultiByte, preserved exactly, as above:
  ;; low-byte truncation, silent short-buffer truncation, lpDefaultChar /
  ;; lpUsedDefaultChar never consulted.
  (func $wide_char_to_multi_byte_legacy (param $src i32) (param $src_len i32) (param $dst i32) (param $dst_len i32) (result i32)
    (local $i i32) (local $src_wa i32) (local $dst_wa i32)
    (local.set $src_wa (call $g2w (local.get $src)))
    (if (local.get $dst) (then (local.set $dst_wa (call $g2w (local.get $dst)))))
    (if (i32.eq (local.get $src_len) (i32.const -1))
      (then
        (local.set $src_len (i32.const 0))
        (block $d2 (loop $l2
          (br_if $d2 (i32.eqz (i32.load16_u (i32.add (local.get $src_wa) (i32.shl (local.get $src_len) (i32.const 1))))))
          (local.set $src_len (i32.add (local.get $src_len) (i32.const 1)))
          (br $l2)))
        (local.set $src_len (i32.add (local.get $src_len) (i32.const 1)))))
    (if (i32.eqz (local.get $dst))
      (then (return (local.get $src_len))))
    (block $done (loop $lp
      (br_if $done (i32.ge_u (local.get $i) (local.get $src_len)))
      (br_if $done (i32.ge_u (local.get $i) (local.get $dst_len)))
      (i32.store8 (i32.add (local.get $dst_wa) (local.get $i))
        (i32.load8_u (i32.add (local.get $src_wa) (i32.shl (local.get $i) (i32.const 1)))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $lp)))
    (local.get $i))

  ;; Whether MultiByteToWideChar / WideCharToMultiByte convert for real for
  ;; resolved page $cp: only in a CP950 launch (the per-launch opt-in), and
  ;; only for a page with tables. Every other page — CP_UTF8 (65001), 850,
  ;; an explicit 1252, an unknown page — keeps the legacy path above in a
  ;; CP950 launch exactly as it does in a Western one, never error 87.
  (func $cp_converts_in_launch (param $cp i32) (result i32)
    (i32.or (i32.eq (local.get $cp) (i32.const 932))
      (i32.and (call $cp_has_conversion_tables (global.get $ansi_code_page))
        (call $cp_has_conversion_tables (local.get $cp)))))

  ;; One WCHAR for WideCharToMultiByte: $ansi_char_encode (best fit on, the
  ;; Windows default), plus WC_NO_BEST_FIT_CHARS (0x400). Win98 does not
  ;; know that flag (it is Win2000+); honoring it is harmless: a mapping
  ;; whose bytes do not decode back to the same WCHAR is a best fit, and
  ;; with the flag it becomes the default char instead.
  (func $wc2mb_char (param $cp i32) (param $wc i32) (param $def i32) (param $def_len i32) (param $flags i32) (result i32)
    (local $enc i32)
    (local.set $enc (call $ansi_char_encode (local.get $cp) (local.get $wc) (local.get $def) (local.get $def_len)))
    (if (i32.and (i32.ne (i32.and (local.get $flags) (i32.const 0x400)) (i32.const 0))
          (i32.eqz (i32.and (local.get $enc) (i32.const 0x1000000))))
      (then
        (if (i32.ne (i32.and (call $cp_char_decode (local.get $cp)
                (i32.and (local.get $enc) (i32.const 0xFF))
                (i32.and (i32.shr_u (local.get $enc) (i32.const 8)) (i32.const 0xFF))
                (i32.shr_u (i32.and (local.get $enc) (i32.const 0xFF0000)) (i32.const 16)))
              (i32.const 0xFFFF))
              (local.get $wc))
          (then (local.set $enc (i32.or
            (i32.or
              (i32.and (local.get $def)
                (select (i32.const 0xFFFF) (i32.const 0xFF)
                  (i32.eq (local.get $def_len) (i32.const 2))))
              (i32.shl (local.get $def_len) (i32.const 16)))
            (i32.const 0x1000000)))))))
    (local.get $enc))

  ;; MultiByteToWideChar semantics (Wine/Win32), shared by the API handler
  ;; and the tests — only where $cp_converts_in_launch; everything else
  ;; takes the legacy path above and never reaches here. $src_len is cbMultiByte
  ;; (-1 = NUL-terminated, terminator counted in the result); $dst_len is
  ;; cchWideChar. Returns the wide characters produced — or the count
  ;; required when $dst is NULL or $dst_len is 0 — and 0 on failure with
  ;; $last_error set (ERROR_INVALID_PARAMETER 87,
  ;; ERROR_INSUFFICIENT_BUFFER 122, ERROR_NO_UNICODE_TRANSLATION 1113 for
  ;; MB_ERR_INVALID_CHARS).
  (func $multi_byte_to_wide_char (param $cp i32) (param $flags i32) (param $src i32) (param $src_len i32) (param $dst i32) (param $dst_len i32) (result i32)
    (local $i i32) (local $n i32) (local $dec i32) (local $invalid i32)
    (local.set $cp (call $resolve_code_page (local.get $cp)))
    (if (i32.eqz (call $cp_converts_in_launch (local.get $cp)))
      (then (return (call $multi_byte_to_wide_char_legacy
        (local.get $src) (local.get $src_len) (local.get $dst) (local.get $dst_len)))))
    (if (i32.eqz (local.get $src))
      (then
        (if (i32.ne (local.get $src_len) (i32.const 0)) (then (global.set $last_error (i32.const 87))))
        (return (i32.const 0))))
    (if (i32.eq (local.get $src_len) (i32.const -1))
      (then
        (local.set $src_len (i32.const 0))
        (block $sd (loop $sl
          (local.set $src_len (i32.add (local.get $src_len) (i32.const 1)))
          (br_if $sd (i32.eqz (call $gl8 (i32.add (local.get $src) (i32.sub (local.get $src_len) (i32.const 1))))))
          (br $sl)))))
    (if (i32.le_s (local.get $src_len) (i32.const 0))
      (then
        (if (i32.lt_s (local.get $src_len) (i32.const 0)) (then (global.set $last_error (i32.const 87))))
        (return (i32.const 0))))
    ;; Pass 1: count output characters; note invalid sequences.
    (block $pd (loop $pl
      (br_if $pd (i32.ge_u (local.get $i) (local.get $src_len)))
      (local.set $dec (call $ansi_char_decode (local.get $cp) (i32.add (local.get $src) (local.get $i)) (i32.sub (local.get $src_len) (local.get $i))))
      (if (i32.and (local.get $dec) (i32.const 0x1000000)) (then (local.set $invalid (i32.const 1))))
      (local.set $i (i32.add (local.get $i) (i32.shr_u (i32.and (local.get $dec) (i32.const 0xFF0000)) (i32.const 16))))
      (local.set $n (i32.add (local.get $n) (i32.const 1)))
      (br $pl)))
    (if (i32.and (local.get $flags) (i32.const 8)) ;; MB_ERR_INVALID_CHARS
      (then (if (local.get $invalid)
        (then (global.set $last_error (i32.const 1113)) (return (i32.const 0))))))
    (if (i32.or (i32.eqz (local.get $dst)) (i32.eqz (local.get $dst_len)))
      (then (return (local.get $n)))) ;; size query: nothing is written
    (if (i32.lt_s (local.get $dst_len) (i32.const 0))
      (then (global.set $last_error (i32.const 87)) (return (i32.const 0))))
    (if (i32.lt_u (local.get $dst_len) (local.get $n))
      (then (global.set $last_error (i32.const 122)) (return (i32.const 0))))
    ;; Pass 2: convert for real.
    (local.set $i (i32.const 0))
    (local.set $n (i32.const 0))
    (block $wd (loop $wl
      (br_if $wd (i32.ge_u (local.get $i) (local.get $src_len)))
      (local.set $dec (call $ansi_char_decode (local.get $cp) (i32.add (local.get $src) (local.get $i)) (i32.sub (local.get $src_len) (local.get $i))))
      (call $gs16 (i32.add (local.get $dst) (i32.shl (local.get $n) (i32.const 1))) (i32.and (local.get $dec) (i32.const 0xFFFF)))
      (local.set $i (i32.add (local.get $i) (i32.shr_u (i32.and (local.get $dec) (i32.const 0xFF0000)) (i32.const 16))))
      (local.set $n (i32.add (local.get $n) (i32.const 1)))
      (br $wl)))
    (local.get $n))

  ;; WideCharToMultiByte semantics, mirroring $multi_byte_to_wide_char —
  ;; only where $cp_converts_in_launch, as there. $def_ptr / $used_ptr are the API's
  ;; lpDefaultChar / lpUsedDefaultChar guest pointers (0 = API NULL).
  ;; Unmapped characters emit the default character and set *$used_ptr, as
  ;; in Wine; in a DBCS page the default character is read as the pair it
  ;; points to when it points at one, and emitted whole.
  (func $wide_char_to_multi_byte (param $cp i32) (param $flags i32) (param $src i32) (param $src_len i32) (param $dst i32) (param $dst_len i32) (param $def_ptr i32) (param $used_ptr i32) (result i32)
    (local $i i32) (local $n i32) (local $enc i32) (local $elen i32) (local $def i32) (local $used i32) (local $ch i32)
    (local $def_len i32) (local $defb i32)
    ;; Direct native entry shares the same unsupported-API rule as dispatch.
    ;; This must precede even codepage resolution/last-error or used-default.
    (if (global.get $rep_store_step) (then (unreachable)))
    (local.set $cp (call $resolve_code_page (local.get $cp)))
    (if (i32.eqz (call $cp_converts_in_launch (local.get $cp)))
      (then (return (call $wide_char_to_multi_byte_legacy
        (local.get $src) (local.get $src_len) (local.get $dst) (local.get $dst_len)))))
    (if (i32.eqz (local.get $src))
      (then
        (if (i32.ne (local.get $src_len) (i32.const 0)) (then (global.set $last_error (i32.const 87))))
        (return (i32.const 0))))
    (local.set $def (i32.const 0x3F)) ;; "?" — CP950's GetCPInfo default char
    (local.set $def_len (i32.const 1))
    (if (local.get $def_ptr)
      (then
        (local.set $def (call $gl8 (local.get $def_ptr)))
        ;; A DBCS default character occupies both bytes at $def_ptr; take
        ;; the pair when the two bytes form one, so an unmapped character
        ;; is replaced by the whole character, not its lead byte alone.
        (local.set $defb (call $gl8 (i32.add (local.get $def_ptr) (i32.const 1))))
        (if (i32.and (call $cp_may_pair (local.get $cp) (local.get $def) (i32.const 2))
              (i32.ge_s (call $big5_trail_index (local.get $defb)) (i32.const 0)))
          (then
            (local.set $def (i32.or (local.get $def)
              (i32.shl (local.get $defb) (i32.const 8))))
            (local.set $def_len (i32.const 2))))))
    (if (i32.eq (local.get $src_len) (i32.const -1))
      (then
        (local.set $src_len (i32.const 0))
        (block $sd (loop $sl
          (local.set $src_len (i32.add (local.get $src_len) (i32.const 1)))
          (br_if $sd (i32.eqz (call $gl16 (i32.add (local.get $src) (i32.shl (i32.sub (local.get $src_len) (i32.const 1)) (i32.const 1))))))
          (br $sl)))))
    (if (i32.le_s (local.get $src_len) (i32.const 0))
      (then
        (if (i32.lt_s (local.get $src_len) (i32.const 0)) (then (global.set $last_error (i32.const 87))))
        (return (i32.const 0))))
    ;; Pass 1: count output bytes; note default-byte use.
    (block $pd (loop $pl
      (br_if $pd (i32.ge_u (local.get $i) (local.get $src_len)))
      (local.set $ch (call $gl16 (i32.add (local.get $src) (i32.shl (local.get $i) (i32.const 1)))))
      (local.set $enc (call $wc2mb_char (local.get $cp) (local.get $ch) (local.get $def) (local.get $def_len) (local.get $flags)))
      (if (i32.and (local.get $enc) (i32.const 0x1000000)) (then (local.set $used (i32.const 1))))
      (local.set $n (i32.add (local.get $n) (i32.shr_u (i32.and (local.get $enc) (i32.const 0xFF0000)) (i32.const 16))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $pl)))
    (if (local.get $used_ptr) (then (call $gs32 (local.get $used_ptr) (local.get $used))))
    (if (i32.or (i32.eqz (local.get $dst)) (i32.eqz (local.get $dst_len)))
      (then (return (local.get $n)))) ;; size query
    (if (i32.lt_s (local.get $dst_len) (i32.const 0))
      (then (global.set $last_error (i32.const 87)) (return (i32.const 0))))
    (if (i32.lt_u (local.get $dst_len) (local.get $n))
      (then (global.set $last_error (i32.const 122)) (return (i32.const 0))))
    ;; Pass 2: convert for real.
    (local.set $i (i32.const 0))
    (local.set $n (i32.const 0))
    (block $wd (loop $wl
      (br_if $wd (i32.ge_u (local.get $i) (local.get $src_len)))
      (local.set $ch (call $gl16 (i32.add (local.get $src) (i32.shl (local.get $i) (i32.const 1)))))
      (local.set $enc (call $wc2mb_char (local.get $cp) (local.get $ch) (local.get $def) (local.get $def_len) (local.get $flags)))
      (local.set $elen (i32.shr_u (i32.and (local.get $enc) (i32.const 0xFF0000)) (i32.const 16)))
      (call $gs8 (i32.add (local.get $dst) (local.get $n)) (i32.and (local.get $enc) (i32.const 0xFF)))
      (if (i32.eq (local.get $elen) (i32.const 2))
        (then (call $gs8 (i32.add (local.get $dst) (i32.add (local.get $n) (i32.const 1))) (i32.and (i32.shr_u (local.get $enc) (i32.const 8)) (i32.const 0xFF)))))
      (local.set $n (i32.add (local.get $n) (local.get $elen)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $wl)))
    (local.get $n))

  (func $crash_unimplemented (param $name_ptr i32)
    (call $host_crash_unimplemented (local.get $name_ptr) (i32.load offset=16 (global.get $reg_base)) (global.get $eip) (i32.load offset=20 (global.get $reg_base)))
    (unreachable))

  ;; Find DLL by name (WASM ptr to ASCII name), return guest load_addr or 0
  (func $find_dll_by_name_locked (param $name_wa i32) (result i32)
    (local $i i32) (local $tbl_ptr i32) (local $la i32) (local $exp_rva i32)
    (local $exp_name_rva i32) (local $exp_name_wa i32)
    (local.set $i (i32.const 0))
    (block $notfound (loop $search
      (br_if $notfound (i32.ge_u (local.get $i) (i32.atomic.load (global.get $DLL_SHARED))))
      (local.set $tbl_ptr (i32.add (global.get $DLL_TABLE) (i32.mul (local.get $i) (i32.const 32))))
      (local.set $la (i32.load (local.get $tbl_ptr)))
      (local.set $exp_rva (i32.load (i32.add (local.get $tbl_ptr) (i32.const 8))))
      (if (i32.ne (local.get $exp_rva) (i32.const 0))
        (then
          (local.set $exp_name_rva (i32.load (i32.add (call $g2w (i32.add (local.get $la) (local.get $exp_rva))) (i32.const 12))))
          (local.set $exp_name_wa (call $g2w (i32.add (local.get $la) (local.get $exp_name_rva))))
          (if (call $dll_name_match (local.get $name_wa) (local.get $exp_name_wa))
            (then (return (local.get $la))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $search)))
    (i32.const 0))

  ;; ASCII tolower: if A-Z, add 0x20
  (func $tolower (param $c i32) (result i32)
    (if (result i32) (i32.and (i32.ge_u (local.get $c) (i32.const 0x41)) (i32.le_u (local.get $c) (i32.const 0x5A)))
      (then (i32.add (local.get $c) (i32.const 0x20)))
      (else (local.get $c))))

  ;; Code page helpers. Default ANSI is CP1252, but tests/hosts can switch to
  ;; common DBCS pages so MBCS navigation skips trail bytes correctly.
  (func $resolve_code_page (param $cp i32) (result i32)
    ;; CP_ACP=0 and CP_THREAD_ACP=3 track the process ANSI page here.
    (if (i32.or (i32.eqz (local.get $cp)) (i32.eq (local.get $cp) (i32.const 3)))
      (then (return (global.get $ansi_code_page))))
    ;; CP_OEMCP=1 follows the console output page in this emulator.
    (if (i32.eq (local.get $cp) (i32.const 1))
      (then (return (global.get $console_output_cp))))
    (local.get $cp))

  (func $is_supported_code_page (param $cp i32) (result i32)
    (local.set $cp (call $resolve_code_page (local.get $cp)))
    (if (i32.eq (local.get $cp) (i32.const 1252)) (then (return (i32.const 1))))
    (if (i32.eq (local.get $cp) (i32.const 437)) (then (return (i32.const 1))))
    (if (i32.eq (local.get $cp) (i32.const 932)) (then (return (i32.const 1))))
    (if (i32.eq (local.get $cp) (i32.const 936)) (then (return (i32.const 1))))
    (if (i32.eq (local.get $cp) (i32.const 949)) (then (return (i32.const 1))))
    (if (i32.eq (local.get $cp) (i32.const 950)) (then (return (i32.const 1))))
    (if (i32.eq (local.get $cp) (i32.const 1361)) (then (return (i32.const 1))))
    (i32.const 0))

  (func $is_dbcs_code_page (param $cp i32) (result i32)
    (local.set $cp (call $resolve_code_page (local.get $cp)))
    (if (i32.eq (local.get $cp) (i32.const 932)) (then (return (i32.const 1))))
    (if (i32.eq (local.get $cp) (i32.const 936)) (then (return (i32.const 1))))
    (if (i32.eq (local.get $cp) (i32.const 949)) (then (return (i32.const 1))))
    (if (i32.eq (local.get $cp) (i32.const 950)) (then (return (i32.const 1))))
    (if (i32.eq (local.get $cp) (i32.const 1361)) (then (return (i32.const 1))))
    (i32.const 0))

  (func $is_dbcs_lead_byte_for_cp (param $cp i32) (param $ch i32) (result i32)
    (local.set $cp (call $resolve_code_page (local.get $cp)))
    (local.set $ch (i32.and (local.get $ch) (i32.const 0xFF)))
    ;; CP932 (Shift-JIS): 0x81-0x9F, 0xE0-0xFC.
    (if (i32.eq (local.get $cp) (i32.const 932))
      (then
        (return
          (i32.or
            (i32.and (i32.ge_u (local.get $ch) (i32.const 0x81))
                     (i32.le_u (local.get $ch) (i32.const 0x9F)))
            (i32.and (i32.ge_u (local.get $ch) (i32.const 0xE0))
                     (i32.le_u (local.get $ch) (i32.const 0xFC)))))))
    ;; CP950: the conversion table's own DBCSRANGE (bestfit950.txt,
    ;; 0x81-0xFE), so IsDBCSLeadByte(Ex), CharNextA/CharPrevA(Ex), the
    ;; _mbs* walkers, GetCPInfo and the decoder are one truth.
    (if (i32.eq (local.get $cp) (i32.const 950))
      (then
        (return
          (i32.and (i32.ge_u (local.get $ch) (global.get $BIG5_LEAD_FIRST))
                   (i32.le_u (local.get $ch) (global.get $BIG5_LEAD_LAST))))))
    ;; CP936/949: 0x81-0xFE.
    (if (i32.or (i32.eq (local.get $cp) (i32.const 936))
                (i32.eq (local.get $cp) (i32.const 949)))
      (then
        (return
          (i32.and (i32.ge_u (local.get $ch) (i32.const 0x81))
                   (i32.le_u (local.get $ch) (i32.const 0xFE))))))
    ;; CP1361 (Johab): documented lead ranges used by Windows.
    (if (i32.eq (local.get $cp) (i32.const 1361))
      (then
        (return
          (i32.or
            (i32.or
              (i32.and (i32.ge_u (local.get $ch) (i32.const 0x84))
                       (i32.le_u (local.get $ch) (i32.const 0xD3)))
              (i32.and (i32.ge_u (local.get $ch) (i32.const 0xD8))
                       (i32.le_u (local.get $ch) (i32.const 0xDE))))
            (i32.and (i32.ge_u (local.get $ch) (i32.const 0xE0))
                     (i32.le_u (local.get $ch) (i32.const 0xF9)))))))
    (i32.const 0))

  (func $is_dbcs_lead_byte (param $ch i32) (result i32)
    (call $is_dbcs_lead_byte_for_cp (global.get $ansi_code_page) (local.get $ch)))

  (func $mbsinc_ptr (param $gp i32) (result i32)
    (local $wa i32) (local $ch i32)
    (if (i32.eqz (local.get $gp)) (then (return (i32.const 0))))
    (local.set $wa (call $g2w (local.get $gp)))
    (local.set $ch (i32.load8_u (local.get $wa)))
    (i32.add (local.get $gp)
      (select
        (i32.const 2)
        (i32.const 1)
        (i32.and
          (call $is_dbcs_lead_byte (local.get $ch))
          (i32.ne (i32.load8_u (i32.add (local.get $wa) (i32.const 1))) (i32.const 0))))))

  ;; Wide case-insensitive compare
  (func $guest_wcsicmp (param $s1 i32) (param $s2 i32) (result i32)
    (local $i i32) (local $a i32) (local $b i32)
    (block $d (loop $l
      (local.set $a (call $tolower (call $gl16 (i32.add (local.get $s1) (i32.shl (local.get $i) (i32.const 1))))))
      (local.set $b (call $tolower (call $gl16 (i32.add (local.get $s2) (i32.shl (local.get $i) (i32.const 1))))))
      (if (i32.ne (local.get $a) (local.get $b))
        (then (return (i32.sub (local.get $a) (local.get $b)))))
      (br_if $d (i32.eqz (local.get $a)))
      (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $l)))
    (i32.const 0))

  ;; Wide case-sensitive compare. Keep guest addresses intact and use gl16 for
  ;; each code unit so a string may cross from the direct window into any
  ;; translated guest page without assuming affine WASM backing.
  (func $guest_wcscmp (param $s1 i32) (param $s2 i32) (result i32)
    (local $i i32) (local $a i32) (local $b i32)
    (block $d (loop $l
      (local.set $a (call $gl16
        (i32.add (local.get $s1) (i32.shl (local.get $i) (i32.const 1)))))
      (local.set $b (call $gl16
        (i32.add (local.get $s2) (i32.shl (local.get $i) (i32.const 1)))))
      (if (i32.ne (local.get $a) (local.get $b))
        (then (return (i32.sub (local.get $a) (local.get $b)))))
      (br_if $d (i32.eqz (local.get $a)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $l)))
    (i32.const 0))

  ;; Compare a UTF-16LE string at WASM addr $wide_wa with a NUL-terminated
  ;; ASCII string at WASM addr $ascii_wa, case-insensitive.
  (func $wide_ascii_eq (param $wide_wa i32) (param $ascii_wa i32) (result i32)
    (local $i i32) (local $a i32) (local $b i32)
    (block $no (loop $scan
      (local.set $a (call $tolower
        (i32.load16_u (i32.add (local.get $wide_wa)
          (i32.shl (local.get $i) (i32.const 1))))))
      (local.set $b (call $tolower
        (i32.load8_u (i32.add (local.get $ascii_wa) (local.get $i)))))
      (br_if $no (i32.ne (local.get $a) (local.get $b)))
      (if (i32.eqz (local.get $a)) (then (return (i32.const 1))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (i32.const 0))

  ;; Prefix variant for common controls whose template class names can carry
  ;; suffixes/aliases while still selecting the same native class family.
  (func $wide_ascii_prefix_eq (param $wide_wa i32) (param $ascii_wa i32) (result i32)
    (local $i i32) (local $a i32) (local $b i32)
    (block $no (loop $scan
      (local.set $b (call $tolower
        (i32.load8_u (i32.add (local.get $ascii_wa) (local.get $i)))))
      (if (i32.eqz (local.get $b)) (then (return (i32.const 1))))
      (local.set $a (call $tolower
        (i32.load16_u (i32.add (local.get $wide_wa)
          (i32.shl (local.get $i) (i32.const 1))))))
      (br_if $no (i32.ne (local.get $a) (local.get $b)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (i32.const 0))

  ;; DLL name compare: compare guest ANSI string at $name_ptr with WASM string
  ;; at $cmp_ptr (case-insensitive). Treat the conventional ".dll" suffix as
  ;; optional: UE1 asks LoadLibraryA for absolute extensionless paths such as
  ;; "C:\\Core", while the mapped PE export directory names itself Core.dll.
  (func $dll_name_match (param $name_ptr i32) (param $cmp_ptr i32) (result i32)
    (local $a i32) (local $b i32) (local $i i32) (local $scan i32) (local $start i32)
    ;; LoadLibrary often receives a path ("C:\Plugins\foo.dll"), while PE
    ;; export-directory names are bare filenames. Match on the basename.
    (block $base_done (loop $base
      (local.set $a (call $gl8 (i32.add (local.get $name_ptr) (local.get $scan))))
      (br_if $base_done (i32.eqz (local.get $a)))
      (if (i32.or
            (i32.or (i32.eq (local.get $a) (i32.const 92))  ;; '\'
                    (i32.eq (local.get $a) (i32.const 47))) ;; '/'
            (i32.eq (local.get $a) (i32.const 58)))         ;; ':'
        (then (local.set $start (i32.add (local.get $scan) (i32.const 1)))))
      (local.set $scan (i32.add (local.get $scan) (i32.const 1)))
      (br $base)))
    (block $no (loop $l
      (local.set $a (call $tolower (call $gl8
        (i32.add (local.get $name_ptr) (i32.add (local.get $start) (local.get $i))))))
      (local.set $b (call $tolower (i32.load8_u (i32.add (local.get $cmp_ptr) (local.get $i)))))
      (if (i32.and (i32.eqz (local.get $a)) (i32.eq (local.get $b) (i32.const 0x2e)))
        (then
          (if (i32.and
                (i32.and
                  (i32.eq (call $tolower (i32.load8_u (i32.add (local.get $cmp_ptr) (i32.add (local.get $i) (i32.const 1))))) (i32.const 0x64))
                  (i32.eq (call $tolower (i32.load8_u (i32.add (local.get $cmp_ptr) (i32.add (local.get $i) (i32.const 2))))) (i32.const 0x6c)))
                (i32.and
                  (i32.eq (call $tolower (i32.load8_u (i32.add (local.get $cmp_ptr) (i32.add (local.get $i) (i32.const 3))))) (i32.const 0x6c))
                  (i32.eqz (i32.load8_u (i32.add (local.get $cmp_ptr) (i32.add (local.get $i) (i32.const 4)))))))
            (then (return (i32.const 1))))))
      (br_if $no (i32.ne (local.get $a) (local.get $b)))
      (if (i32.eqz (local.get $a)) (then (return (i32.const 1)))) ;; both null = match
      (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $l)))
    (i32.const 0))

  (func $guest_strcmp (param $s1 i32) (param $s2 i32) (result i32)
    (local $i i32) (local $a i32) (local $b i32)
    (block $d (loop $l
      (local.set $a (call $gl8 (i32.add (local.get $s1) (local.get $i))))
      (local.set $b (call $gl8 (i32.add (local.get $s2) (local.get $i))))
      (if (i32.ne (local.get $a) (local.get $b))
        (then (return (i32.sub (local.get $a) (local.get $b)))))
      (br_if $d (i32.eqz (local.get $a)))
      (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $l)))
    (i32.const 0))

  (func $guest_stricmp (param $s1 i32) (param $s2 i32) (result i32)
    (local $i i32) (local $a i32) (local $b i32)
    (block $d (loop $l
      (local.set $a (call $tolower (call $gl8 (i32.add (local.get $s1) (local.get $i)))))
      (local.set $b (call $tolower (call $gl8 (i32.add (local.get $s2) (local.get $i)))))
      (if (i32.ne (local.get $a) (local.get $b))
        (then (return (i32.sub (local.get $a) (local.get $b)))))
      (br_if $d (i32.eqz (local.get $a))) ;; both null → equal
      (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $l)))
    (i32.const 0))

  ;; Case-insensitive equality between a guest ANSI string and one that is
  ;; already in WASM memory. Window titles come back from TITLE_TABLE as WASM
  ;; pointers while the string a caller hands FindWindowEx is a guest pointer,
  ;; so neither $guest_stricmp nor a plain memcmp can compare the two.
  (func $guest_ansi_eq_wasm_ci (param $guest i32) (param $wa i32) (result i32)
    (local $i i32) (local $a i32) (local $b i32)
    (block $no (loop $l
      (local.set $a (call $tolower (call $gl8 (i32.add (local.get $guest) (local.get $i)))))
      (local.set $b (call $tolower (i32.load8_u (i32.add (local.get $wa) (local.get $i)))))
      (br_if $no (i32.ne (local.get $a) (local.get $b)))
      (if (i32.eqz (local.get $a)) (then (return (i32.const 1))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $l)))
    (i32.const 0))

  ;; FlatSB entry points are optional comctl32 helpers. The loaded Win9x
  ;; comctl32 implementation expects native subclass state we do not model, so
  ;; callers should take their existing USER32 scrollbar fallback path.
  (func $guest_name_contains_flatsb (param $name_ptr i32) (result i32)
    (local $i i32) (local $c i32)
    (block $done (loop $scan
      (local.set $c (call $gl8 (i32.add (local.get $name_ptr) (local.get $i))))
      (br_if $done (i32.eqz (local.get $c)))
      (if (i32.and
            (i32.and
              (i32.and
                (i32.eq (call $tolower (local.get $c)) (i32.const 0x66)) ;; f
                (i32.eq (call $tolower
                  (call $gl8 (i32.add (local.get $name_ptr) (i32.add (local.get $i) (i32.const 1)))))
                  (i32.const 0x6c))) ;; l
              (i32.and
                (i32.eq (call $tolower
                  (call $gl8 (i32.add (local.get $name_ptr) (i32.add (local.get $i) (i32.const 2)))))
                  (i32.const 0x61)) ;; a
                (i32.eq (call $tolower
                  (call $gl8 (i32.add (local.get $name_ptr) (i32.add (local.get $i) (i32.const 3)))))
                  (i32.const 0x74)))) ;; t
            (i32.and
              (i32.eq (call $tolower
                (call $gl8 (i32.add (local.get $name_ptr) (i32.add (local.get $i) (i32.const 4)))))
                (i32.const 0x73)) ;; s
              (i32.eq (call $tolower
                (call $gl8 (i32.add (local.get $name_ptr) (i32.add (local.get $i) (i32.const 5)))))
                (i32.const 0x62)))) ;; b
        (then (return (i32.const 1))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (i32.const 0))

  (func $update_rect_addr_for_slot (param $slot i32) (result i32)
    (i32.add (global.get $UPDATE_RECT)
      (i32.mul (local.get $slot) (i32.add (i32.const 16) (global.get $GDI_REGION_RECT_STRIDE)))))

  (func $update_flag_addr_for_slot (param $slot i32) (result i32)
    (i32.add (global.get $UPDATE_FLAGS) (local.get $slot)))

  (func $update_rect_is_empty_slot (param $slot i32) (result i32)
    (local $p i32)
    (local.set $p (call $update_rect_addr_for_slot (local.get $slot)))
    (i32.or
      (i32.le_s (i32.load offset=8 (local.get $p)) (i32.load (local.get $p)))
      (i32.le_s (i32.load offset=12 (local.get $p)) (i32.load offset=4 (local.get $p)))))

  (func $update_clear_hwnd (param $hwnd i32)
    (local $slot i32) (local $p i32)
    (local.set $slot (call $wnd_table_find (local.get $hwnd)))
    (if (i32.eq (local.get $slot) (i32.const -1)) (then (return)))
    (local.set $p (call $update_rect_addr_for_slot (local.get $slot)))
    (i64.store (local.get $p) (i64.const 0))
    (i64.store offset=8 (local.get $p) (i64.const 0))
    (i32.store8 (call $update_flag_addr_for_slot (local.get $slot)) (i32.const 0)))

  ;; Reuse GDI's canonical Boolean sweep without allocating public handles.
  ;; Publish only a complete result: overflow leaves bands, bbox and count
  ;; unchanged. The public APIs report failure; void internal callers fail
  ;; explicitly rather than silently losing damage or widening it to a bbox.
  (func $update_apply_rect (param $hwnd i32) (param $l i32) (param $t i32)
        (param $r i32) (param $b i32) (param $mode i32) (result i32)
    (local $rect i32)
    (if (i32.or (i32.le_s (local.get $r) (local.get $l))
                (i32.le_s (local.get $b) (local.get $t)))
      (then (return (i32.const 1))))
    (local.set $rect (call $paint_scratch_take))
    (store.field PaintRect left (local.get $rect) (local.get $l))
    (store.field.memarg PaintRect top (local.get $rect) (local.get $t))
    (store.field.memarg PaintRect right (local.get $rect) (local.get $r))
    (store.field.memarg PaintRect bottom (local.get $rect) (local.get $b))
    (call $update_apply_bands (local.get $hwnd) (local.get $rect) (i32.const 1) (local.get $mode)))

  ;; One publication point for rectangle and HRGN callers. The sweep writes
  ;; scratch only; failed unions/subtractions leave the complete store intact.
  (func $update_apply_bands (param $hwnd i32) (param $bands i32)
        (param $bands_count i32) (param $mode i32) (result i32)
    (local $slot i32) (local $p i32) (local $count i32) (local $i i32) (local $q i32) (local $tid i32)
    (local.set $slot (call $wnd_table_find (local.get $hwnd)))
    (if (i32.eq (local.get $slot) (i32.const -1)) (then (return (i32.const 1))))
    (local.set $p (call $update_rect_addr_for_slot (local.get $slot)))
    (local.set $count (call $gdi_rgn_boolean_sweep
      (i32.add (local.get $p) (i32.const 16))
      (i32.load8_u (call $update_flag_addr_for_slot (local.get $slot)))
      (local.get $bands) (local.get $bands_count) (local.get $mode)))
    (if (i32.lt_s (local.get $count) (i32.const 0)) (then (return (i32.const 0))))
    (memory.copy (i32.add (local.get $p) (i32.const 16)) (global.get $GDI_REGION_WORK)
      (i32.shl (local.get $count) (i32.const 4)))
    (i64.store (local.get $p) (i64.const 0))
    (i64.store offset=8 (local.get $p) (i64.const 0))
    (if (local.get $count)
      (then
        (memory.copy (local.get $p) (global.get $GDI_REGION_WORK) (i32.const 16))
        (local.set $i (i32.const 1))
        (block $done (loop $bbox
          (br_if $done (i32.ge_u (local.get $i) (local.get $count)))
          (local.set $q (i32.add (global.get $GDI_REGION_WORK) (i32.shl (local.get $i) (i32.const 4))))
          (if (i32.lt_s (i32.load (local.get $q)) (i32.load (local.get $p)))
            (then (i32.store (local.get $p) (i32.load (local.get $q)))))
          (if (i32.lt_s (i32.load offset=4 (local.get $q)) (i32.load offset=4 (local.get $p)))
            (then (i32.store offset=4 (local.get $p) (i32.load offset=4 (local.get $q)))))
          (if (i32.gt_s (i32.load offset=8 (local.get $q)) (i32.load offset=8 (local.get $p)))
            (then (i32.store offset=8 (local.get $p) (i32.load offset=8 (local.get $q)))))
          (if (i32.gt_s (i32.load offset=12 (local.get $q)) (i32.load offset=12 (local.get $p)))
            (then (i32.store offset=12 (local.get $p) (i32.load offset=12 (local.get $q)))))
          (local.set $i (i32.add (local.get $i) (i32.const 1)))
          (br $bbox)))))
    (i32.store8 (call $update_flag_addr_for_slot (local.get $slot)) (local.get $count))
    (if (i32.and (i32.eq (local.get $mode) (i32.const 2))
                 (i32.ne (local.get $count) (i32.const 0)))
      (then
        (local.set $tid (call $wnd_get_thread (local.get $hwnd)))
        (if (local.get $tid)
          (then (drop (call $user_queue_arrived (local.get $tid) (i32.const 16)))))))
    (i32.const 1))

  ;; Copy and clip input bands into the third existing work buffer. The
  ;; Boolean sweep uses only buffers zero/one, and no callback can run here.
  ;; No public HRGN is allocated, retained, mutated or consumed. NULL is the
  ;; full client rectangle; an empty region contributes no rectangles.
  (func $update_add_region (param $hwnd i32) (param $hrgn i32) (result i32)
    (local $record i32) (local $src i32) (local $dst i32) (local $count i32)
    (local $i i32) (local $n i32) (local $cs i32) (local $w i32) (local $h i32)
    (local $l i32) (local $t i32) (local $r i32) (local $b i32) (local $p i32)
    (if (local.get $hrgn)
      (then
        (local.set $record (call $gdi_rgn_record (local.get $hrgn)))
        ;; Preserve the historical no-op for invalid handles. The documented
        ;; contract requires a region created by a region function.
        (if (i32.eqz (local.get $record)) (then (return (i32.const 1))))
        (local.set $src (call $gdi_rgn_bands (local.get $record)))
        (local.set $count (i32.load offset=28 (local.get $record)))))
    (local.set $cs (call $wnd_get_client_size_packed (local.get $hwnd)))
    (local.set $w (i32.and (local.get $cs) (i32.const 0xFFFF)))
    (local.set $h (i32.shr_u (local.get $cs) (i32.const 16)))
    (local.set $dst (i32.add (global.get $GDI_REGION_WORK)
      (i32.mul (global.get $GDI_REGION_RECT_STRIDE) (i32.const 2))))
    (if (i32.eqz (local.get $hrgn))
      (then
        (i64.store (local.get $dst) (i64.const 0))
        (i32.store offset=8 (local.get $dst) (local.get $w))
        (i32.store offset=12 (local.get $dst) (local.get $h))
        (local.set $n (i32.and (i32.gt_u (local.get $w) (i32.const 0))
          (i32.gt_u (local.get $h) (i32.const 0)))))
      (else
        (block $done (loop $clip
          (br_if $done (i32.ge_u (local.get $i) (local.get $count)))
          (local.set $p (i32.add (local.get $src) (i32.shl (local.get $i) (i32.const 4))))
          (local.set $l (i32.load (local.get $p)))
          (local.set $t (i32.load offset=4 (local.get $p)))
          (local.set $r (i32.load offset=8 (local.get $p)))
          (local.set $b (i32.load offset=12 (local.get $p)))
          (if (i32.lt_s (local.get $l) (i32.const 0)) (then (local.set $l (i32.const 0))))
          (if (i32.lt_s (local.get $t) (i32.const 0)) (then (local.set $t (i32.const 0))))
          (if (i32.gt_s (local.get $r) (local.get $w)) (then (local.set $r (local.get $w))))
          (if (i32.gt_s (local.get $b) (local.get $h)) (then (local.set $b (local.get $h))))
          (if (i32.and (i32.lt_s (local.get $l) (local.get $r)) (i32.lt_s (local.get $t) (local.get $b)))
            (then
              (local.set $p (i32.add (local.get $dst) (i32.shl (local.get $n) (i32.const 4))))
              (i32.store (local.get $p) (local.get $l))
              (i32.store offset=4 (local.get $p) (local.get $t))
              (i32.store offset=8 (local.get $p) (local.get $r))
              (i32.store offset=12 (local.get $p) (local.get $b))
              (local.set $n (i32.add (local.get $n) (i32.const 1)))))
          (local.set $i (i32.add (local.get $i) (i32.const 1)))
          (br $clip)))))
    (call $update_apply_bands (local.get $hwnd) (local.get $dst) (local.get $n) (i32.const 2)))

  (func $update_invalidate_rect (param $hwnd i32) (param $l i32) (param $t i32) (param $r i32) (param $b i32)
    (if (i32.eqz (call $update_apply_rect (local.get $hwnd) (local.get $l) (local.get $t)
          (local.get $r) (local.get $b) (i32.const 2)))
      (then (unreachable))))

  ;; Copy exact pending damage into an existing HRGN. No callbacks or handles
  ;; are retained; the caller's output remains a snapshot after later changes.
  (func $update_copy_rgn (param $hwnd i32) (param $hrgn i32) (result i32)
    (local $slot i32) (local $record i32)
    (local.set $slot (call $wnd_table_find (local.get $hwnd)))
    (local.set $record (call $gdi_rgn_record (local.get $hrgn)))
    (if (i32.or (i32.lt_s (local.get $slot) (i32.const 0)) (i32.eqz (local.get $record)))
      (then (return (i32.const 0))))
    (call $gdi_rgn_set_buffer (local.get $record)
      (i32.add (call $update_rect_addr_for_slot (local.get $slot)) (i32.const 16))
      (i32.load8_u (call $update_flag_addr_for_slot (local.get $slot)))))

  ;; Intersect the already prepared USER clip with this window's exact bands.
  ;; set_buffer copies the sweep result, so clearing pending damage cannot
  ;; affect an in-flight DC, including across nested erase/paint callbacks.
  (func $update_clip_dc (param $hwnd i32) (param $hdc i32) (result i32)
    (local $slot i32) (local $record i32) (local $count i32)
    (local.set $slot (call $wnd_table_find (local.get $hwnd)))
    (local.set $record (call $gdi_rgn_record (call $gdi_dc_system_clip_handle (local.get $hdc))))
    (if (i32.or (i32.lt_s (local.get $slot) (i32.const 0)) (i32.eqz (local.get $record)))
      (then (return (i32.const 0))))
    (local.set $count (call $gdi_rgn_boolean_sweep
      (call $gdi_rgn_bands (local.get $record)) (i32.load offset=28 (local.get $record))
      (i32.add (call $update_rect_addr_for_slot (local.get $slot)) (i32.const 16))
      (i32.load8_u (call $update_flag_addr_for_slot (local.get $slot))) (i32.const 1)))
    (if (i32.lt_s (local.get $count) (i32.const 0)) (then (return (i32.const 0))))
    (call $gdi_rgn_set_buffer (local.get $record) (global.get $GDI_REGION_WORK) (local.get $count)))

  ;; Client size for the paint paths: the recorded client rect when there is
  ;; one, and only then the host. Same reasoning as $client_rect_wh_packed —
  ;; get_window_client_size answers by calling back into this module — but these
  ;; callers need a usable size rather than "0 = not recorded", so the fallback
  ;; lives here instead of at each site.
  (func $wnd_client_size_or_host (param $hwnd i32) (result i32)
    (local $wh i32)
    (local.set $wh (call $client_rect_wh_packed (local.get $hwnd)))
    (if (local.get $wh) (then (return (local.get $wh))))
    (call $host_get_window_client_size (local.get $hwnd)))

  ;; Win32 GetClientRect's canonical size calculation. WAT-native controls
  ;; own their geometry outright; generic WS_CHILD windows first refresh the
  ;; recorded non-client split; only top-level windows ask the browser host.
  ;; Keep this in one helper so APIs such as comctl32's
  ;; GetEffectiveClientRect start from exactly the rectangle GetClientRect
  ;; would have returned instead of inventing a desktop-sized fallback.
  (func $wnd_get_client_size_packed (param $hwnd i32) (result i32)
    (local $style i32) (local $cw i32) (local $ch i32)
    (if (call $ctrl_table_get_class (local.get $hwnd))
      (then (return (call $ctrl_get_wh_packed (local.get $hwnd)))))
    (local.set $style (call $wnd_get_style (local.get $hwnd)))
    (if (i32.and
          (i32.ne (call $wnd_get_parent (local.get $hwnd)) (i32.const 0))
          (i32.ne (i32.and (local.get $style) (i32.const 0x40000000)) (i32.const 0)))
      (then
        (call $defwndproc_do_nccalcsize (local.get $hwnd))
        (local.set $cw
          (i32.sub
            (call $client_rect_get_r (local.get $hwnd))
            (call $client_rect_get_l (local.get $hwnd))))
        (local.set $ch
          (i32.sub
            (call $client_rect_get_b (local.get $hwnd))
            (call $client_rect_get_t (local.get $hwnd))))
        (if (i32.or
              (i32.le_s (local.get $cw) (i32.const 0))
              (i32.le_s (local.get $ch) (i32.const 0)))
          (then (return (call $ctrl_get_wh_packed (local.get $hwnd)))))
        (return
          (i32.or
            (i32.and (local.get $cw) (i32.const 0xFFFF))
            (i32.shl (local.get $ch) (i32.const 16))))))
    (call $host_get_window_client_size (local.get $hwnd)))

  (func $update_invalidate_full (param $hwnd i32)
    (local $cs i32) (local $wh i32) (local $w i32) (local $h i32)
    (if (i32.eqz (local.get $hwnd)) (then (return)))
    (local.set $cs (call $wnd_client_size_or_host (local.get $hwnd)))
    (local.set $w (i32.and (local.get $cs) (i32.const 0xFFFF)))
    (local.set $h (i32.shr_u (local.get $cs) (i32.const 16)))
    (if (i32.or (i32.eqz (local.get $w)) (i32.eqz (local.get $h)))
      (then
        (local.set $wh (call $ctrl_get_wh_packed (local.get $hwnd)))
        (local.set $w (i32.and (local.get $wh) (i32.const 0xFFFF)))
        (local.set $h (i32.shr_u (local.get $wh) (i32.const 16)))))
    (if (i32.or (i32.eqz (local.get $w)) (i32.eqz (local.get $h)))
      (then
        (local.set $w (i32.const 32767))
        (local.set $h (i32.const 32767))))
    (call $update_invalidate_rect (local.get $hwnd) (i32.const 0) (i32.const 0) (local.get $w) (local.get $h)))

  (func $update_get_rect (param $hwnd i32) (param $dst i32) (result i32)
    (local $slot i32) (local $p i32)
    (local.set $slot (call $wnd_table_find (local.get $hwnd)))
    (if (i32.eq (local.get $slot) (i32.const -1)) (then (return (i32.const 0))))
    (if (i32.eqz (i32.load8_u (call $update_flag_addr_for_slot (local.get $slot))))
      (then (return (i32.const 0))))
    (local.set $p (call $update_rect_addr_for_slot (local.get $slot)))
    (if (call $update_rect_is_empty_slot (local.get $slot))
      (then
        (call $update_clear_hwnd (local.get $hwnd))
        (return (i32.const 0))))
    (if (local.get $dst)
      (then
        (i32.store (local.get $dst) (i32.load (local.get $p)))
        (i32.store offset=4 (local.get $dst) (i32.load offset=4 (local.get $p)))
        (i32.store offset=8 (local.get $dst) (i32.load offset=8 (local.get $p)))
        (i32.store offset=12 (local.get $dst) (i32.load offset=12 (local.get $p)))))
    (i32.const 1))

  ;; Existing internal callers interpret only 0/1. They must not mistake a
  ;; capacity failure for an empty region and discard its paint notification.
  (func $update_validate_rect (param $hwnd i32) (param $l i32) (param $t i32) (param $r i32) (param $b i32) (result i32)
    (local $empty i32)
    (local.set $empty (call $update_try_validate_rect (local.get $hwnd) (local.get $l) (local.get $t)
      (local.get $r) (local.get $b)))
    (if (i32.lt_s (local.get $empty) (i32.const 0)) (then (unreachable)))
    (local.get $empty))

  ;; Exact subtraction; 1 means empty, 0 still pending, -1 capacity failure.
  (func $update_try_validate_rect (param $hwnd i32) (param $l i32) (param $t i32) (param $r i32) (param $b i32) (result i32)
    (local $slot i32)
    (local.set $slot (call $wnd_table_find (local.get $hwnd)))
    (if (i32.eq (local.get $slot) (i32.const -1)) (then (return (i32.const 1))))
    (if (i32.eqz (call $update_apply_rect (local.get $hwnd) (local.get $l) (local.get $t)
          (local.get $r) (local.get $b) (i32.const 4)))
      (then (return (i32.const -1))))
    (i32.eqz (i32.load8_u (call $update_flag_addr_for_slot (local.get $slot)))))

  ;; Exact HRGN subtraction, with the same 1 empty / 0 pending / -1 failure
  ;; convention as update_try_validate_rect. Borrow the source bands only for
  ;; the synchronous sweep; neither the store nor any DC retains its handle.
  (func $update_subtract_region (param $hwnd i32) (param $hrgn i32) (result i32)
    (local $slot i32) (local $record i32) (local $cs i32)
    (local.set $slot (call $wnd_table_find (local.get $hwnd)))
    (if (i32.eq (local.get $slot) (i32.const -1)) (then (return (i32.const 1))))
    (if (i32.eqz (local.get $hrgn))
      (then
        (local.set $cs (call $host_get_window_client_size (local.get $hwnd)))
        (return (call $update_try_validate_rect (local.get $hwnd) (i32.const 0) (i32.const 0)
          (i32.and (local.get $cs) (i32.const 0xFFFF)) (i32.shr_u (local.get $cs) (i32.const 16))))))
    (local.set $record (call $gdi_rgn_record (local.get $hrgn)))
    ;; The public contract requires a created region. Preserve the historical
    ;; invalid-handle no-op rather than inventing a new compatibility result.
    (if (local.get $record)
      (then
        (if (i32.eqz (call $update_apply_bands (local.get $hwnd)
              (call $gdi_rgn_bands (local.get $record)) (i32.load offset=28 (local.get $record)) (i32.const 4)))
          (then (return (i32.const -1))))))
    (i32.eqz (i32.load8_u (call $update_flag_addr_for_slot (local.get $slot)))))

  ;; $invalidate_hwnd(hwnd): mark $hwnd dirty so a WM_PAINT gets delivered on
  ;; the next GetMessageA cycle. For the main top-level, GetMessageA reads
  ;; $paint_pending directly; for child controls we set the slot's PAINT_FLAGS
  ;; byte so GetMessageA's child-paint phase picks it up. Call $host_invalidate
  ;; too so the
  ;; JS-side renderer schedules a repaint composite. This mirrors what
  ;; $handle_InvalidateRect does, but as a helper for WAT-internal paint
  ;; triggers (WM_CHAR, button clicks, etc.) that don't go through the
  ;; Win32 InvalidateRect API.
  (func $invalidate_hwnd (param $hwnd i32)
    (if (i32.eqz (local.get $hwnd)) (then (return)))
    (if (i32.eq (local.get $hwnd) (global.get $main_hwnd))
      (then (global.set $paint_pending (i32.const 1)))
      (else (call $paint_flag_set (local.get $hwnd))))
    (call $update_invalidate_full (local.get $hwnd))
    (call $host_invalidate (local.get $hwnd)))

  ;; $wnd_uncover_parent(hwnd): the window is about to stop being visible —
  ;; hidden or destroyed — so hand the area it occupied back to its parent.
  ;; On Win98 a child owns a visible region carved out of its parent's, and
  ;; taking the child away turns that region into invalid area on the parent,
  ;; which erases and repaints it. We keep one back-canvas per top-level, so
  ;; a departing child's pixels are simply left on the parent's surface with
  ;; nothing that would ever overwrite them. Ask the parent for an erase and
  ;; a paint instead; the erase re-invalidates the surviving subtree.
  ;; NSIS's wizard swaps pages by destroying the old page dialog, and without
  ;; this the license text and the options checkboxes stayed on screen
  ;; underneath the Installing Files page.
  (func $wnd_uncover_parent (param $hwnd i32)
    (local $parent i32) (local $xy i32) (local $wh i32)
    (local $x i32) (local $y i32) (local $w i32) (local $h i32)
    (local $owned i32)
    (if (i32.eqz (local.get $hwnd)) (then (return)))
    (if (i32.eqz (call $wnd_is_effectively_visible (local.get $hwnd))) (then (return)))
    (local.set $parent (call $wnd_get_parent (local.get $hwnd)))
    (if (i32.eqz (local.get $parent))
      (then
        ;; Owned popups expose their owner too. In exclusive DirectDraw these
        ;; windows paint into the same primary, so retained pixels alone do
        ;; not restore the owner's background when a modal page disappears.
        (local.set $parent (call $wnd_get_owner (local.get $hwnd)))
        (local.set $owned (i32.const 1))))
    (if (i32.eqz (local.get $parent)) (then (return)))
    (if (i32.eq (call $wnd_table_find (local.get $parent)) (i32.const -1)) (then (return)))
    (call $nc_flags_set (local.get $parent) (i32.const 2))
    ;; Only the rectangle formerly owned by the child is newly exposed. A
    ;; full-parent invalidation erases unrelated siblings and is especially
    ;; destructive for animated page swaps: Half-Life alternates two 640x100
    ;; logo children and would blank/rebuild the entire menu every frame.
    (local.set $xy (call $ctrl_get_xy_packed (local.get $hwnd)))
    (local.set $wh (call $ctrl_get_wh_packed (local.get $hwnd)))
    (local.set $x (i32.extend16_s (local.get $xy)))
    (local.set $y (i32.shr_s (local.get $xy) (i32.const 16)))
    (local.set $w (i32.and (local.get $wh) (i32.const 0xFFFF)))
    (local.set $h (i32.shr_u (local.get $wh) (i32.const 16)))
    (if (local.get $owned)
      (then
        (local.set $x (i32.sub (call $wnd_window_screen_x (local.get $hwnd))
          (call $wnd_client_screen_x (local.get $parent))))
        (local.set $y (i32.sub (call $wnd_window_screen_y (local.get $hwnd))
          (call $wnd_client_screen_y (local.get $parent))))))
    (if (i32.and (i32.gt_s (local.get $w) (i32.const 0))
                 (i32.gt_s (local.get $h) (i32.const 0)))
      (then
        (call $update_invalidate_rect (local.get $parent)
          (local.get $x) (local.get $y)
          (i32.add (local.get $x) (local.get $w))
          (i32.add (local.get $y) (local.get $h)))
        (if (i32.eq (local.get $parent) (global.get $main_hwnd))
          (then (global.set $paint_pending (i32.const 1)))
          (else (call $paint_flag_set (local.get $parent))))
        (call $host_invalidate (local.get $parent)))
      (else (call $invalidate_hwnd (local.get $parent)))))

  ;; Paint flags table — 1 byte per WND slot at $PAINT_FLAGS. This mirrors
  ;; how real Win32 tracks paint state: a per-window pending bit, not a
  ;; central queue. No fixed capacity to overflow; CreateDialogParamA can
  ;; mark hundreds of children dirty without losing any.

  ;; $paint_flag_store(slot, v): THE writer of a PAINT_FLAGS byte. Keeps the
  ;; shared dirty-slot count at PAINT_WORK_COUNTS+0 exact, so the message pump
  ;; can skip its 256-slot selection walks when nothing anywhere is dirty.
  ;; The exchange is atomic because guest threads are separate instances over
  ;; one memory; the old value it returns is the transition that is counted.
  (func $paint_flag_store (param $slot i32) (param $v i32)
    (local $old i32) (local $tid i32)
    (local.set $old (i32.atomic.rmw8.xchg_u
      (i32.add (global.get $PAINT_FLAGS) (local.get $slot))
      (local.get $v)))
    (if (local.get $v)
      (then
        (local.set $tid (call $wnd_get_thread (i32.load (call $wnd_record_addr (local.get $slot)))) )
        (if (local.get $tid)
          (then (drop (call $user_queue_arrived (local.get $tid) (i32.const 16)))))))
    (if (i32.and (i32.eqz (local.get $old)) (i32.ne (local.get $v) (i32.const 0)))
      (then (drop (i32.atomic.rmw.add (global.get $PAINT_WORK_COUNTS) (i32.const 1)))))
    (if (i32.and (i32.ne (local.get $old) (i32.const 0)) (i32.eqz (local.get $v)))
      (then (drop (i32.atomic.rmw.sub (global.get $PAINT_WORK_COUNTS) (i32.const 1))))))

  ;; Number of window slots whose PAINT_FLAGS byte is set, on any thread.
  ;; Zero means every paint-selection scan below would find nothing.
  (func $paint_dirty_count (result i32)
    (i32.atomic.load (global.get $PAINT_WORK_COUNTS)))

  ;; $paint_flag_set(hwnd): mark slot dirty.
  (func $paint_flag_set (param $hwnd i32)
    (local $idx i32)
    (local.set $idx (call $wnd_table_find (local.get $hwnd)))
    (if (i32.eq (local.get $idx) (i32.const -1)) (then (return)))
    (call $paint_flag_store (local.get $idx) (i32.const 1)))

  ;; $paint_flag_set_inv(hwnd): mark slot dirty AND seed update rgn so the
  ;; WAT-owned region-driven WM_PAINT pump sees this hwnd. Use
  ;; this for WAT-internal paint triggers that don't go through Win32
  ;; InvalidateRect; using $paint_flag_set alone leaves the rgn empty and the
  ;; region pump silently drops the paint.
  ;; The erase does NOT come with it. USER can mark a system-driven
  ;; invalidation for erase because there every window owns its own surface;
  ;; here children share the top-level back-canvas, so a queued erase that is
  ;; handed out after the children have already painted floods the class brush
  ;; straight over their pixels and nothing repaints them. WordPad's two
  ;; toolbars and its status bar came out as bare COLOR_BTNFACE bands that way
  ;; (test-wordpad-toolbar 21/23: no bitmap icons, no sunken edge on the
  ;; checked button), and the native-control drain also defers any child whose
  ;; ancestor has the bit set, which cost test-nested-child-paint its
  ;; grandchild and test-parent-child-paint-order its child paint entirely.
  ;; Erase stays with the invalidations that are paired with a paint:
  ;; CreateWindowExA's initial seed and an app's own InvalidateRect(..., TRUE).
  (func $paint_flag_set_inv (param $hwnd i32)
    (if (i32.eqz (local.get $hwnd)) (then (return)))
    (call $paint_flag_set (local.get $hwnd))
    (call $update_invalidate_full (local.get $hwnd))
    (call $host_invalidate (local.get $hwnd)))

  ;; Is this window still owed a WM_PAINT? DefWindowProc's WM_ERASEBKGND uses
  ;; it to tell an erase our pump ran early from one that is the window's last
  ;; chance to get a background.
  (func $paint_flag_test_hwnd (param $hwnd i32) (result i32)
    (local $idx i32)
    ;; Main-window invalidations use the historical global until the unified
    ;; selector mirrors it into PAINT_FLAGS. The erase scan runs before that
    ;; selector, so ignoring the global makes it hand WM_ERASEBKGND out ahead
    ;; of the paint it belongs to. Hearts then clears the entire table through
    ;; the compatibility erase HDC before its partial WM_PAINT can redraw it.
    (if (i32.and
          (i32.eq (local.get $hwnd) (global.get $main_hwnd))
          (i32.ne (global.get $paint_pending) (i32.const 0)))
      (then (return (i32.const 1))))
    (local.set $idx (call $wnd_table_find (local.get $hwnd)))
    (if (i32.eq (local.get $idx) (i32.const -1)) (then (return (i32.const 0))))
    (i32.load8_u (i32.add (global.get $PAINT_FLAGS) (local.get $idx))))

  ;; $paint_flag_clear_hwnd(hwnd): clear the slot bit for hwnd if any.
  (func $paint_flag_clear_hwnd (param $hwnd i32)
    (local $idx i32)
    (local.set $idx (call $wnd_table_find (local.get $hwnd)))
    (if (i32.eq (local.get $idx) (i32.const -1)) (then (return)))
    (call $paint_flag_store (local.get $idx) (i32.const 0)))

  ;; A Win32 child is effectively visible only when it and every ancestor
  ;; carry WS_VISIBLE. Hidden dialog pages keep child WS_VISIBLE bits, but
  ;; USER's visible-region walk still suppresses their paint and hit testing.
  (func $wnd_is_effectively_visible (param $hwnd i32) (result i32)
    (local $cur i32) (local $style i32) (local $depth i32)
    (local.set $cur (local.get $hwnd))
    (block $done (loop $walk
      (if (i32.eqz (local.get $cur)) (then (return (i32.const 1))))
      ;; A corrupt or transiently inconsistent parent graph must not pin the
      ;; main thread inside message retrieval. A valid tree cannot be deeper
      ;; than the window table.
      (if (i32.ge_u (local.get $depth) (global.get $MAX_WINDOWS))
        (then (return (i32.const 0))))
      (local.set $depth (i32.add (local.get $depth) (i32.const 1)))
      (local.set $style (call $wnd_get_style (local.get $cur)))
      (if (i32.eqz (i32.and (local.get $style) (i32.const 0x10000000)))
        (then (return (i32.const 0))))
      (local.set $cur (call $wnd_get_parent (local.get $cur)))
      (br $walk)))
    (i32.const 1))

  ;; True while any ancestor still has a queued WM_ERASEBKGND. Real USER/GDI
  ;; will not let a child's pixels become durable under a later parent erase;
  ;; defer WAT-native control paints until the ancestor erase has drained.
  (func $wnd_has_pending_ancestor_erase (param $hwnd i32) (result i32)
    (local $cur i32) (local $depth i32)
    (local.set $cur (call $wnd_get_parent (local.get $hwnd)))
    (block $done (loop $walk
      (if (i32.eqz (local.get $cur)) (then (return (i32.const 0))))
      (if (i32.ge_u (local.get $depth) (global.get $MAX_WINDOWS))
        (then (return (i32.const 0))))
      (local.set $depth (i32.add (local.get $depth) (i32.const 1)))
      (if (i32.and (call $nc_flags_test (local.get $cur)) (i32.const 2))
        (then (return (i32.const 1))))
      (local.set $cur (call $wnd_get_parent (local.get $cur)))
      (br $walk)))
    (i32.const 0))

  ;; A native child must not paint ahead of an application-owned ancestor
  ;; whose later WM_PAINT can overwrite the child's pixels on the shared
  ;; top-level backing canvas. Keep the child queued until USER selects and
  ;; consumes every dirty ancestor; the parent-selection path then propagates
  ;; its update region back down to the child before the next native drain.
  (func $wnd_has_pending_ancestor_paint (param $hwnd i32) (result i32)
    (local $cur i32) (local $slot i32) (local $depth i32)
    (local.set $cur (call $wnd_get_parent (local.get $hwnd)))
    (block $done (loop $walk
      (if (i32.eqz (local.get $cur)) (then (return (i32.const 0))))
      (if (i32.ge_u (local.get $depth) (global.get $MAX_WINDOWS))
        (then (return (i32.const 0))))
      (local.set $depth (i32.add (local.get $depth) (i32.const 1)))
      (if (i32.and
            (i32.eq (local.get $cur) (global.get $main_hwnd))
            (i32.ne (global.get $paint_pending) (i32.const 0)))
        (then (return (i32.const 1))))
      (local.set $slot (call $wnd_table_find (local.get $cur)))
      (if (i32.and
            (i32.ne (local.get $slot) (i32.const -1))
            (i32.ne
              (i32.load8_u (i32.add (global.get $PAINT_FLAGS) (local.get $slot)))
              (i32.const 0)))
        (then (return (i32.const 1))))
      (local.set $cur (call $wnd_get_parent (local.get $cur)))
      (br $walk)))
    (i32.const 0))

  ;; Clear pending WAT-owned paint/update state for a subtree. ShowWindow(SW_HIDE)
  ;; makes the whole child tree non-paintable even when descendants retain their
  ;; own WS_VISIBLE style.
  (func $paint_clear_subtree (param $hwnd i32)
    (local $slot i32) (local $ch i32)
    (if (i32.eqz (local.get $hwnd)) (then (return)))
    (call $paint_flag_clear_hwnd (local.get $hwnd))
    (call $update_clear_hwnd (local.get $hwnd))
    (local.set $slot (i32.const 0))
    (block $done (loop $scan
      (local.set $slot (call $wnd_next_child_slot (local.get $hwnd) (local.get $slot)))
      (br_if $done (i32.lt_s (local.get $slot) (i32.const 0)))
      (local.set $ch (call $wnd_slot_hwnd (local.get $slot)))
      (call $paint_clear_subtree (local.get $ch))
      (local.set $slot (i32.add (local.get $slot) (i32.const 1)))
      (br $scan))))

  ;; A slot's paint bit is retrievable only by the thread that owns the window:
  ;; Win32 delivers WM_PAINT (like every queued message) to the creating
  ;; thread's queue. msi.dll's engine thread pumps PeekMessage(hwnd=0) while
  ;; the main thread owns the setup dialog; handing it that dialog's paints
  ;; ran msihnd's control painter on both threads at once and the main thread
  ;; called through a torn-down control object. Slots with no recorded owner
  ;; stay visible to everyone.
  (func $paint_flag_mine (param $i i32) (result i32)
    (local $owner i32)
    (if (i32.eqz (i32.load8_u (i32.add (global.get $PAINT_FLAGS) (local.get $i))))
      (then (return (i32.const 0))))
    (local.set $owner (i32.load (call $wnd_thread_addr (local.get $i))))
    (i32.or (i32.eqz (local.get $owner))
            (i32.eq (local.get $owner) (global.get $current_thread_id))))

  ;; $paint_flag_first() → first dirty hierarchy, lowest dirty sibling first.
  ;; Returns 0 if none; does not clear the flag.
  (func $paint_flag_first (result i32)
    (local $i i32) (local $hwnd i32) (local $best i32) (local $parent i32)
    (if (i32.eqz (call $paint_dirty_count)) (then (return (i32.const 0))))
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (global.get $MAX_WINDOWS)))
      (if (call $paint_flag_mine (local.get $i))
        (then
          (local.set $hwnd (i32.load (call $wnd_record_addr (local.get $i))))
          (if (i32.eqz (local.get $best))
            (then
              (local.set $best (local.get $hwnd))
              (local.set $parent (call $wnd_get_parent (local.get $hwnd))))
            (else
              ;; Preserve the first dirty hierarchy's priority, but paint its
              ;; siblings back-to-front on the shared surface (modal pump).
              (if (i32.and
                    (i32.eq (call $wnd_get_parent (local.get $hwnd)) (local.get $parent))
                    (i32.lt_s (call $wnd_z_get (local.get $hwnd))
                      (call $wnd_z_get (local.get $best))))
                (then (local.set $best (local.get $hwnd))))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (local.get $best))

  ;; $paint_flag_take() → next dirty hwnd (0 if none), clears its flag.
  (func $paint_flag_take (result i32)
    (local $hwnd i32)
    (local.set $hwnd (call $paint_flag_first))
    (if (local.get $hwnd) (then (call $paint_flag_clear_hwnd (local.get $hwnd))))
    (local.get $hwnd))

  ;; $paint_flag_any() → 1 if any slot dirty, else 0.
  (func $paint_flag_any (result i32)
    (local $i i32)
    (if (i32.eqz (call $paint_dirty_count)) (then (return (i32.const 0))))
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (global.get $MAX_WINDOWS)))
      (if (call $paint_flag_mine (local.get $i))
        (then (return (i32.const 1))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (i32.const 0))

  ;; Internal WM_PAINT is independent of update damage. NC_FLAGS bits 4/5
  ;; (values 16/32) are private pending/returned-empty state, separate from
  ;; the existing low four NC bits. The existing slot reset owns their
  ;; destruction/reuse lifetime. Neither bit implies damage or erase.
  (func $internalpaint_pending_slot (param $slot i32) (result i32)
    (i32.ne (i32.and (i32.load
      (i32.add (global.get $NC_FLAGS) (i32.shl (local.get $slot) (i32.const 2))))
      (i32.const 16)) (i32.const 0)))

  (func $internalpaint_pending (param $hwnd i32) (result i32)
    (i32.ne (i32.and (call $nc_flags_test (local.get $hwnd)) (i32.const 16)) (i32.const 0)))

  (func $internalpaint_request (param $hwnd i32) (param $flags i32)
    (if (i32.and (local.get $flags) (i32.const 2))
      (then (call $nc_flags_set (local.get $hwnd) (i32.const 16))))
    (if (i32.and (local.get $flags) (i32.const 16))
      (then (call $nc_flags_clear (local.get $hwnd) (i32.const 16)))))

  ;; Consume before entering any guest callback. A new request made inside
  ;; that callback belongs to the next cycle and is never cleared on return.
  (func $internalpaint_consume (param $hwnd i32)
    (if (call $internalpaint_pending (local.get $hwnd))
      (then
        (if (i32.eqz (call $update_get_rect (local.get $hwnd) (i32.const 0)))
          (then (call $nc_flags_set (local.get $hwnd) (i32.const 32))))
        (call $nc_flags_clear (local.get $hwnd) (i32.const 16)))))

  (func $internalpaint_empty (param $hwnd i32) (result i32)
    (i32.and
      (i32.ne (i32.and (call $nc_flags_test (local.get $hwnd)) (i32.const 48)) (i32.const 0))
      (i32.eqz (call $update_get_rect (local.get $hwnd) (i32.const 0)))))

  ;; A pump scopes these fields to one fetch and saves/restores the outer
  ;; values in WAT locals, including on redirects/yields. Nested pumps cannot
  ;; replace their caller's filters. No guest continuation retains them.
  (global $internalpaint_filter (mut i32) (i32.const 0))
  (global $internalpaint_min (mut i32) (i32.const 0))
  (global $internalpaint_max (mut i32) (i32.const 0))
  (global $internalpaint_remove (mut i32) (i32.const 1))

  ;; Consume only at a removing selection, before any guest callback. The
  ;; existing pumps still own PAINT_FLAGS, damage, child seeding and MSG.
  (func $paint_select_next_dirty (result i32)
    (local $hwnd i32)
    (local.set $hwnd (call $paint_select_next_dirty_filtered
      (global.get $internalpaint_filter) (global.get $internalpaint_min) (global.get $internalpaint_max)))
    (if (global.get $internalpaint_remove)
      (then (call $internalpaint_consume (local.get $hwnd))))
    (local.get $hwnd))

  ;; $paint_select_next_dirty(): WAT-owned WM_PAINT selection.
  ;; A window is paintable when WAT marked its paint bit and its WAT-owned
  ;; update rect is non-empty.
  (func $paint_select_next_dirty_filtered (param $filter i32) (param $min i32) (param $max i32) (result i32)
    (local $i i32) (local $hwnd i32) (local $style i32) (local $cs i32) (local $ctrl_wh i32)
    (local $status_fallback i32) (local $internal i32)
    ;; Main-window invalidation historically used $paint_pending while child
    ;; windows used PAINT_FLAGS. The region-driven selector is the single
    ;; paint source now, so mirror main pending into the same flag table.
    (if (i32.and
          (i32.ne (global.get $paint_pending) (i32.const 0))
          (i32.ne (global.get $main_hwnd) (i32.const 0)))
      (then (call $paint_flag_set (global.get $main_hwnd))))
    ;; Nothing dirty and no internal paint owed on any thread: the walk below
    ;; cannot select or clear anything. This is the common answer for a game
    ;; polling PeekMessage, and the walk costs ~256 slots x 4 calls per poll
    ;; (5x the whole GetTickCount+PeekMessageA cost when it ran every time).
    (if (i32.and (i32.eqz (call $paint_dirty_count))
                 (i32.eqz (call $internalpaint_pending_count)))
      (then (return (i32.const 0))))
    ;; Internal requests need no PAINT_FLAGS/update entry. Scan their shared
    ;; slot state too, respecting the same owner and public message filters.
    ;; The message filter is a window-tree walk when hwnd-filtered, so it is
    ;; asked only of a slot that is already a candidate.
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (global.get $MAX_WINDOWS)))
      (local.set $hwnd (i32.load (call $wnd_record_addr (local.get $i))))
      (local.set $internal (call $internalpaint_pending_slot (local.get $i)))
      (if (if (result i32)
            (i32.or (call $paint_flag_mine (local.get $i))
              (i32.and (local.get $internal)
                (i32.or (i32.eqz (i32.load (call $wnd_thread_addr (local.get $i))))
                  (i32.eq (i32.load (call $wnd_thread_addr (local.get $i))) (global.get $current_thread_id)))))
            (then (call $shared_post_queue_matches (local.get $hwnd) (i32.const 15)
              (local.get $filter) (local.get $min) (local.get $max)))
            (else (i32.const 0)))
        (then
          (local.set $hwnd (i32.load (call $wnd_record_addr (local.get $i))))
          (local.set $style (call $wnd_get_style (local.get $hwnd)))
          (local.set $ctrl_wh (call $ctrl_get_wh_packed (local.get $hwnd)))
          ;; Hidden windows do not receive WM_PAINT. Effective visibility must
          ;; include ancestors: NSIS hides wizard pages while their children
          ;; keep WS_VISIBLE, and Win98 still suppresses those children.
          (if (i32.eqz (call $wnd_is_effectively_visible (local.get $hwnd)))
            (then
              (call $paint_flag_clear_hwnd (local.get $hwnd))
              (call $update_clear_hwnd (local.get $hwnd))
              (if (i32.eq (local.get $hwnd) (global.get $main_hwnd))
                (then (global.set $paint_pending (i32.const 0)))))
            (else
              (local.set $cs (call $wnd_client_size_or_host (local.get $hwnd)))
              (if (i32.and
                    (i32.or
                      (i32.eqz (i32.and (local.get $cs) (i32.const 0xFFFF)))
                      (i32.eqz (i32.shr_u (local.get $cs) (i32.const 16))))
                    (i32.or
                      (i32.eqz (i32.and (local.get $ctrl_wh) (i32.const 0xFFFF)))
                      (i32.eqz (i32.shr_u (local.get $ctrl_wh) (i32.const 16)))))
                (then
                  (call $paint_flag_clear_hwnd (local.get $hwnd))
                  (if (i32.eq (local.get $hwnd) (global.get $main_hwnd))
                    (then (global.set $paint_pending (i32.const 0)))))
                (else
                  (if (i32.or (local.get $internal)
                        (call $update_get_rect (local.get $hwnd) (call $paint_scratch_take)))
                    (then
                      ;; Native status bars paint after their guest-owned
                      ;; siblings so late non-client work cannot cover them.
                      (if (call $statusbar_native_is (local.get $hwnd))
                        (then (local.set $status_fallback (local.get $hwnd)))
                        (else (return (local.get $hwnd)))))
                    (else
                      ;; A stale paint bit without an update rect must not
                      ;; keep the message pump spinning.
                      (call $paint_flag_clear_hwnd (local.get $hwnd))
                      (if (i32.eq (local.get $hwnd) (global.get $main_hwnd))
                        (then (global.set $paint_pending (i32.const 0))))))))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (local.get $status_fallback))

  ;; InvalidateRect(parent, rc, TRUE) on a window without WS_CLIPCHILDREN also
  ;; invalidates, with erase, every visible child the rectangle covers, and
  ;; recurses into each such child that lacks WS_CLIPCHILDREN itself. The
  ;; update region reaches children later through $paint_seed_child_paints;
  ;; this carries the erase request that seeding cannot see, because the
  ;; parent's own erase bit is consumed by its BeginPaint first. SimCity 2000
  ;; invalidates its frame (no WS_CLIPCHILDREN) and draws the title artwork
  ;; from the subclassed MDI client's WM_ERASEBKGND.
  (func $invalidate_erase_children (param $parent i32)
      (param $l i32) (param $t i32) (param $r i32) (param $b i32)
    (local $slot i32) (local $ch i32) (local $wh i32) (local $cx i32) (local $cy i32)
    (if (i32.ne (i32.and (call $wnd_get_style (local.get $parent)) (i32.const 0x02000000))
                (i32.const 0))
      (then (return)))
    (local.set $slot (i32.const 0))
    (block $done (loop $scan
      (local.set $slot (call $wnd_next_child_slot (local.get $parent) (local.get $slot)))
      (br_if $done (i32.lt_s (local.get $slot) (i32.const 0)))
      (local.set $ch (call $wnd_slot_hwnd (local.get $slot)))
      (if (call $wnd_is_effectively_visible (local.get $ch))
        (then
          (local.set $wh (call $ctrl_get_wh_packed (local.get $ch)))
          (local.set $cx (call $ctrl_get_x_s (local.get $ch)))
          (local.set $cy (call $ctrl_get_y_s (local.get $ch)))
          (if (i32.and
                (i32.and
                  (i32.lt_s (local.get $l)
                    (i32.add (local.get $cx) (i32.and (local.get $wh) (i32.const 0xFFFF))))
                  (i32.gt_s (local.get $r) (local.get $cx)))
                (i32.and
                  (i32.lt_s (local.get $t)
                    (i32.add (local.get $cy) (i32.shr_u (local.get $wh) (i32.const 16))))
                  (i32.gt_s (local.get $b) (local.get $cy))))
            (then
              (call $nc_flags_set (local.get $ch) (i32.const 2))
              (call $invalidate_erase_children (local.get $ch)
                (i32.sub (local.get $l) (local.get $cx)) (i32.sub (local.get $t) (local.get $cy))
                (i32.sub (local.get $r) (local.get $cx)) (i32.sub (local.get $b) (local.get $cy)))))))
      (local.set $slot (i32.add (local.get $slot) (i32.const 1)))
      (br $scan))))

  ;; $paint_seed_child_paints(parent): WAT-owned propagation of a parent's
  ;; update region into descendant children. This replaces host JS child-paint
  ;; policy; JS only stores region geometry and receives primitive draw calls.
  (func $paint_seed_child_paints (param $parent i32) (result i32)
    (local $slot i32) (local $ch i32) (local $style i32)
    (local $pl i32) (local $pt i32) (local $pr i32) (local $pb i32)
    (local $xy i32) (local $wh i32) (local $cx i32) (local $cy i32) (local $cw i32) (local $chh i32)
    (local $il i32) (local $it i32) (local $ir i32) (local $ib i32) (local $n i32)
    (local $rect i32)
    (local.set $rect (call $paint_scratch_take))
    (if (i32.eqz (call $update_get_rect (local.get $parent) (local.get $rect)))
      (then (return (i32.const 0))))
    (local.set $pl (load.field PaintRect left (local.get $rect)))
    (local.set $pt (load.field.memarg PaintRect top (local.get $rect)))
    (local.set $pr (load.field.memarg PaintRect right (local.get $rect)))
    (local.set $pb (load.field.memarg PaintRect bottom (local.get $rect)))
    (local.set $slot (i32.const 0))
    (block $done (loop $scan
      (local.set $slot (call $wnd_next_child_slot (local.get $parent) (local.get $slot)))
      (br_if $done (i32.lt_s (local.get $slot) (i32.const 0)))
      (local.set $ch (call $wnd_slot_hwnd (local.get $slot)))
      (local.set $style (call $wnd_get_style (local.get $ch)))
      (if (call $wnd_is_effectively_visible (local.get $ch))
        (then
          (local.set $wh (call $ctrl_get_wh_packed (local.get $ch)))
          (local.set $cx (call $ctrl_get_x_s (local.get $ch)))
          (local.set $cy (call $ctrl_get_y_s (local.get $ch)))
          (local.set $cw (i32.and (local.get $wh) (i32.const 0xFFFF)))
          (local.set $chh (i32.shr_u (local.get $wh) (i32.const 16)))
          (if (i32.and (i32.gt_s (local.get $cw) (i32.const 0))
                       (i32.gt_s (local.get $chh) (i32.const 0)))
            (then
              (local.set $il (select (i32.sub (local.get $pl) (local.get $cx)) (i32.const 0)
                                      (i32.gt_s (i32.sub (local.get $pl) (local.get $cx)) (i32.const 0))))
              (local.set $it (select (i32.sub (local.get $pt) (local.get $cy)) (i32.const 0)
                                      (i32.gt_s (i32.sub (local.get $pt) (local.get $cy)) (i32.const 0))))
              (local.set $ir (select (i32.sub (local.get $pr) (local.get $cx)) (local.get $cw)
                                      (i32.lt_s (i32.sub (local.get $pr) (local.get $cx)) (local.get $cw))))
              (local.set $ib (select (i32.sub (local.get $pb) (local.get $cy)) (local.get $chh)
                                      (i32.lt_s (i32.sub (local.get $pb) (local.get $cy)) (local.get $chh))))
              (if (i32.and (i32.gt_s (local.get $ir) (local.get $il))
                           (i32.gt_s (local.get $ib) (local.get $it)))
                (then
                  (call $update_invalidate_rect (local.get $ch)
                    (local.get $il) (local.get $it) (local.get $ir) (local.get $ib))
                  (call $paint_flag_set (local.get $ch))
                  (call $host_invalidate (local.get $ch))
                  (local.set $n (i32.add (local.get $n) (i32.const 1)))
                  ;; A parent paint can cover any depth of WS_CHILD windows.
                  ;; Seed the child's newly-created update region into its own
                  ;; children before dispatch starts selecting dirty windows.
                  (local.set $n (i32.add (local.get $n)
                    (call $paint_seed_child_paints (local.get $ch))))))))))
      (local.set $slot (i32.add (local.get $slot) (i32.const 1)))
      (br $scan)))
    (local.get $n))

  ;; Dispatch WAT-native control WM_PAINT internally. Win32 built-in
  ;; controls have their own wndprocs; app message pumps may retrieve a
  ;; child WM_PAINT, but DispatchMessage routes it to the control proc, not
  ;; to the parent's fallback WndProc. Keeping this inside WAT prevents JS
  ;; from owning control paint policy and ensures native controls validate
  ;; even though they paint through host GDI primitives without BeginPaint.
  ;; A pending native background must paint before a higher sibling. Guest
  ;; subclasses keep their existing message-delivery path; this only orders
  ;; the controls consumed synchronously by the native drain below.
  (func $paint_has_lower_native_sibling (param $hwnd i32) (result i32)
    (local $slot i32) (local $sib i32) (local $parent i32)
    (local.set $parent (call $wnd_get_parent (local.get $hwnd)))
    (block $done (loop $scan
      (local.set $slot (call $wnd_next_child_slot (local.get $parent) (local.get $slot)))
      (br_if $done (i32.lt_s (local.get $slot) (i32.const 0)))
      (if (call $paint_flag_mine (local.get $slot))
        (then
          (local.set $sib (call $wnd_slot_hwnd (local.get $slot)))
          (if (i32.and
                (i32.and
                  (i32.lt_s (call $wnd_z_get (local.get $sib)) (call $wnd_z_get (local.get $hwnd)))
                  (call $wnd_is_effectively_visible (local.get $sib)))
                (i32.and
                  (i32.ne (call $ctrl_table_get_class (local.get $sib)) (i32.const 0))
                  (i32.eqz (call $ctrl_is_subclassed (local.get $sib)))))
            (then (return (i32.const 1))))))
      (local.set $slot (i32.add (local.get $slot) (i32.const 1)))
      (br $scan)))
    (i32.const 0))

  (func $paint_drain_native_control_paints (result i32)
    (local $i i32) (local $hwnd i32) (local $n i32) (local $guard i32) (local $progress i32)
    (local $native_status i32)
    (if (i32.eqz (call $paint_dirty_count)) (then (return (i32.const 0))))
    (block $done (loop $again
      (br_if $done (i32.ge_u (local.get $guard) (global.get $MAX_WINDOWS)))
      (local.set $progress (i32.const 0))
      (local.set $i (i32.const 0))
      (block $found (loop $scan
        (br_if $done (i32.ge_u (local.get $i) (global.get $MAX_WINDOWS)))
        (if (i32.load8_u (i32.add (global.get $PAINT_FLAGS) (local.get $i)))
          (then
            (local.set $hwnd (i32.load (call $wnd_record_addr (local.get $i))))
            (local.set $native_status (call $statusbar_native_is (local.get $hwnd)))
            (if (i32.and
                  (i32.eqz (call $ctrl_table_get_class (local.get $hwnd)))
                  (i32.eqz (local.get $native_status)))
              (then
                ;; Dirty, but this drain only paints WAT-native controls, so a
                ;; window whose CONTROL_TABLE class never got set is passed over
                ;; in silence however often it is invalidated.
                (call $ctrl_paint_trace_emit
                  (local.get $hwnd) (i32.const 0) (i32.const 4))))
            ;; A native status bar deliberately keeps class=0 so its guest
            ;; COMCTL32 wndproc remains authoritative for layout. Its shared-
            ;; surface WM_PAINT is nevertheless WAT-owned, exactly like the
            ;; native-status interception in $wnd_send_message. Other
            ;; subclassed controls stay queued for their own WNDPROC.
            (if (i32.or
                  (local.get $native_status)
                  (i32.and
                    (i32.ne (call $ctrl_table_get_class (local.get $hwnd)) (i32.const 0))
                    (i32.eqz (call $ctrl_is_subclassed (local.get $hwnd)))))
              (then
                (if (i32.or
                      (call $wnd_has_pending_ancestor_erase (local.get $hwnd))
                      (i32.or
                        (call $wnd_has_pending_ancestor_paint (local.get $hwnd))
                        (call $paint_has_lower_native_sibling (local.get $hwnd))))
                  (then
                    (call $ctrl_paint_trace_emit (local.get $hwnd)
                      (call $ctrl_table_get_class (local.get $hwnd)) (i32.const 1))
                    (local.set $i (i32.add (local.get $i) (i32.const 1)))
                    (br $scan)))
                (if (i32.eqz (call $wnd_is_effectively_visible (local.get $hwnd)))
                  (then
                    (call $ctrl_paint_trace_emit (local.get $hwnd)
                      (call $ctrl_table_get_class (local.get $hwnd)) (i32.const 2))
                    (call $paint_flag_clear_hwnd (local.get $hwnd))
                    (call $update_clear_hwnd (local.get $hwnd))
                    (br $found)))
                (if (call $update_get_rect (local.get $hwnd) (call $paint_scratch_take))
                  (then
                    (call $internalpaint_consume (local.get $hwnd))
                    (if (local.get $native_status)
                      (then
                        ;; Status bars bypass the ordinary control dispatcher.
                        (drop (call $paint_seed_child_paints (local.get $hwnd)))
                        (call $paint_flag_clear_hwnd (local.get $hwnd))
                        (call $update_clear_hwnd (local.get $hwnd))
                        (drop (call $statusbar_wndproc
                          (local.get $hwnd) (i32.const 0x000F)
                          (i32.const 0) (i32.const 0))))
                      (else
                        (drop (call $control_wndproc_dispatch
                          (local.get $hwnd) (i32.const 0x000F)
                          (i32.const 0) (i32.const 0)))))
                    (local.set $n (i32.add (local.get $n) (i32.const 1)))
                    (local.set $progress (i32.const 1))
                    (local.set $guard (i32.add (local.get $guard) (i32.const 1)))
                    (br $found))
                  (else
                    (call $ctrl_paint_trace_emit (local.get $hwnd)
                      (call $ctrl_table_get_class (local.get $hwnd)) (i32.const 3))
                    (call $paint_flag_clear_hwnd (local.get $hwnd))))))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $scan)))
      (br_if $done (i32.eqz (local.get $progress)))
      (br $again)))
    (local.get $n))

  ;; Shared-surface exposure paints siblings back-to-front. Slot/creation
  ;; order is not z-order: dialog templates append each item at HWND_BOTTOM,
  ;; and a later bitmap background must not cover earlier controls.
  (func $paint_next_child_slot (param $parent i32) (param $after i32) (result i32)
    (local $slot i32) (local $rank i32) (local $after_rank i32)
    (local $best i32) (local $best_rank i32)
    (local.set $best (i32.const -1))
    (if (i32.ge_s (local.get $after) (i32.const 0))
      (then (local.set $after_rank
        (i32.load (call $wnd_z_addr_for_slot (local.get $after))))))
    (block $done (loop $scan
      (local.set $slot (call $wnd_next_child_slot (local.get $parent) (local.get $slot)))
      (br_if $done (i32.lt_s (local.get $slot) (i32.const 0)))
      (local.set $rank (i32.load (call $wnd_z_addr_for_slot (local.get $slot))))
      (if (i32.and
            (i32.or (i32.lt_s (local.get $after) (i32.const 0))
              (i32.or (i32.gt_s (local.get $rank) (local.get $after_rank))
                (i32.and (i32.eq (local.get $rank) (local.get $after_rank))
                  (i32.gt_s (local.get $slot) (local.get $after)))))
            (i32.or (i32.lt_s (local.get $best) (i32.const 0))
              (i32.lt_s (local.get $rank) (local.get $best_rank))))
        (then
          (local.set $best (local.get $slot))
          (local.set $best_rank (local.get $rank))))
      (local.set $slot (i32.add (local.get $slot) (i32.const 1)))
      (br $scan)))
    (local.get $best))

  ;; Paint visible WAT-native controls below a shown parent immediately.
  ;; This models the Win98 visible-region pass that exposes child controls
  ;; when a dialog/page is shown. It is intentionally WAT-only: JS still only
  ;; supplies canvases and primitive GDI operations.
  (func $paint_flush_visible_native_children (param $parent i32) (result i32)
    (local $slot i32) (local $ch i32) (local $style i32) (local $n i32)
    (local.set $slot (i32.const -1))
    (block $done (loop $scan
      (local.set $slot (call $paint_next_child_slot (local.get $parent) (local.get $slot)))
      (br_if $done (i32.eq (local.get $slot) (i32.const -1)))
      (local.set $ch (call $wnd_slot_hwnd (local.get $slot)))
      (local.set $style (call $wnd_get_style (local.get $ch)))
      (if (call $wnd_is_effectively_visible (local.get $ch))
        (then
          ;; A subclassed control draws itself. Queue its WM_PAINT for the
          ;; pump instead of running the built-in painter over its art.
          (if (call $ctrl_is_subclassed (local.get $ch))
            (then
              (call $update_invalidate_full (local.get $ch))
              (call $paint_flag_set_inv (local.get $ch))))
          (if (i32.and
                (i32.ne (call $ctrl_table_get_class (local.get $ch)) (i32.const 0))
                (i32.eqz (call $ctrl_is_subclassed (local.get $ch))))
            (then
              (if (call $wnd_has_pending_ancestor_erase (local.get $ch))
                (then
                  (call $paint_flag_set_inv (local.get $ch))
                  (br $scan)))
              (call $update_invalidate_full (local.get $ch))
              (drop (call $control_wndproc_dispatch
                (local.get $ch) (i32.const 0x000F)
                (i32.const 0) (i32.const 0)))
              ;; The immediate exposure draw makes a just-shown hierarchy
              ;; visible even before its message loop resumes. Keep one USER
              ;; repaint queued as well: later pending non-client/ancestor
              ;; work may still touch the shared top-level surface, and the
              ;; queued native paint must be the final compositor pass.
              (call $paint_flag_set_inv (local.get $ch))
              (local.set $n (i32.add (local.get $n) (i32.const 1))))
            (else
              (local.set $n (i32.add
                (local.get $n)
                (call $paint_flush_visible_native_children (local.get $ch))))))))
      (br $scan)))
    (local.get $n))

  ;; ShowWindow has just made $parent visible, so its descendants should be
  ;; paintable based on their own WS_VISIBLE bits even if ancestor style/state
  ;; is still settling in a nested dialog transition.
  ;;
  ;; That premise is the caller's to keep. $win32_dispatch also runs this when
  ;; CreateDialog's WM_INITDIALOG returns, and a dialog page is routinely built
  ;; hidden, positioned with SetWindowPos, and only then shown -- a property
  ;; sheet does exactly that. Its children keep WS_VISIBLE throughout, so
  ;; without this guard they paint at the pre-move origin onto the top-level
  ;; back-canvas, and since a child owns no surface nothing ever erases them:
  ;; Sound Recorder's File > Properties drew every control twice, offset by the
  ;; SetWindowPos delta. A parent that is not itself shown has no exposed
  ;; region to flush.
  (func $paint_flush_shown_native_children (param $parent i32) (result i32)
    (local $slot i32) (local $ch i32) (local $style i32) (local $n i32)
    (if (i32.eqz (i32.and (call $wnd_get_style (local.get $parent))
                          (i32.const 0x10000000)))  ;; WS_VISIBLE
      (then (return (i32.const 0))))
    (local.set $slot (i32.const -1))
    (block $done (loop $scan
      (local.set $slot (call $paint_next_child_slot (local.get $parent) (local.get $slot)))
      (br_if $done (i32.eq (local.get $slot) (i32.const -1)))
      (local.set $ch (call $wnd_slot_hwnd (local.get $slot)))
      (local.set $style (call $wnd_get_style (local.get $ch)))
      (if (i32.and (local.get $style) (i32.const 0x10000000)) ;; WS_VISIBLE
        (then
          ;; A subclassed control draws itself. Queue its WM_PAINT for the
          ;; pump instead of running the built-in painter over its art.
          (if (call $ctrl_is_subclassed (local.get $ch))
            (then
              (call $update_invalidate_full (local.get $ch))
              (call $paint_flag_set_inv (local.get $ch))))
          (if (i32.and
                (i32.ne (call $ctrl_table_get_class (local.get $ch)) (i32.const 0))
                (i32.eqz (call $ctrl_is_subclassed (local.get $ch))))
            (then
              ;; host_show_window already attached/resized the canonical
              ;; surface. Draw now even if the newly shown parent still has a
              ;; queued client paint; EndPaint repeats the child-after-parent
              ;; pass if that later paint overwrites shared pixels.
              (call $update_invalidate_full (local.get $ch))
              (drop (call $control_wndproc_dispatch
                (local.get $ch) (i32.const 0x000F)
                (i32.const 0) (i32.const 0)))
              (call $update_clear_hwnd (local.get $ch))
              (call $paint_flag_clear_hwnd (local.get $ch))
              (local.set $n (i32.add (local.get $n) (i32.const 1))))
            (else
              (local.set $n (i32.add
                (local.get $n)
                (call $paint_flush_shown_native_children (local.get $ch))))))))
      (br $scan)))
    (local.get $n))

  ;; Called from $wnd_table_remove and slot-recycle paths.
  (func $paint_flag_reset_slot (param $slot i32)
    (call $paint_flag_store (local.get $slot) (i32.const 0))
    (i64.store (call $update_rect_addr_for_slot (local.get $slot)) (i64.const 0))
    (i64.store offset=8 (call $update_rect_addr_for_slot (local.get $slot)) (i64.const 0))
    (i32.store8 (call $update_flag_addr_for_slot (local.get $slot)) (i32.const 0)))

  ;; RichEdit charformat compatibility cache. Each table entry is a guest heap
  ;; pointer to { yHeight, selectionLo, selectionHi, reserved }. The native
  ;; RichEdit path renders explicit CFM_SIZE but can return the 32767 sentinel;
  ;; keeping the formatted range prevents that fallback from falsely claiming
  ;; a larger mixed-size selection is uniformly the latest size.
  (func $richedit_formatrange_next (param $fr_guest i32) (result i32)
    (local $fr i32) (local $cp_min i32) (local $cp_max i32)
    (local $cols i32) (local $lines i32) (local $next_cp i32)
    (if (i32.eqz (local.get $fr_guest)) (then (return (i32.const 0))))
    (local.set $fr (call $g2w (local.get $fr_guest)))
    (local.set $cp_min (i32.load offset=40 (local.get $fr)))
    (local.set $cp_max (i32.load offset=44 (local.get $fr)))
    ;; Bounded 10pt printer model: average 120 twips/character and 240
    ;; twips/line. Clamp malformed/reversed rectangles to one cell.
    (if (i32.gt_s (i32.load offset=16 (local.get $fr)) (i32.load offset=8 (local.get $fr)))
      (then (local.set $cols (i32.div_u
        (i32.sub (i32.load offset=16 (local.get $fr)) (i32.load offset=8 (local.get $fr)))
        (i32.const 120)))))
    (if (i32.gt_s (i32.load offset=20 (local.get $fr)) (i32.load offset=12 (local.get $fr)))
      (then (local.set $lines (i32.div_u
        (i32.sub (i32.load offset=20 (local.get $fr)) (i32.load offset=12 (local.get $fr)))
        (i32.const 240)))))
    (if (i32.eqz (local.get $cols)) (then (local.set $cols (i32.const 1))))
    (if (i32.eqz (local.get $lines)) (then (local.set $lines (i32.const 1))))
    (local.set $next_cp (i32.add (local.get $cp_min) (i32.mul (local.get $cols) (local.get $lines))))
    (if (i32.and (i32.ne (local.get $cp_max) (i32.const -1))
                 (i32.gt_u (local.get $next_cp) (local.get $cp_max)))
      (then (local.set $next_cp (local.get $cp_max))))
    (local.get $next_cp))

  (func $richedit_format_addr_for_slot (param $slot i32) (result i32)
    (i32.add (global.get $RICHEDIT_FORMAT_TABLE)
             (i32.shl (local.get $slot) (i32.const 2))))

  (func $richedit_para_addr_for_slot (param $slot i32) (result i32)
    (i32.add (global.get $RICHEDIT_PARA_TABLE)
             (i32.shl (local.get $slot) (i32.const 2))))

  (func $richedit_para_reset_slot (param $slot i32)
    (local $addr i32) (local $ptr i32)
    (if (i32.ge_u (local.get $slot) (global.get $MAX_WINDOWS)) (then (return)))
    (local.set $addr (call $richedit_para_addr_for_slot (local.get $slot)))
    (local.set $ptr (i32.load (local.get $addr)))
    (if (local.get $ptr)
      (then (call $heap_free (local.get $ptr))))
    (i32.store (local.get $addr) (i32.const 0)))

  (func $richedit_format_reset_slot (param $slot i32)
    (local $addr i32) (local $ptr i32)
    (if (i32.ge_u (local.get $slot) (global.get $MAX_WINDOWS)) (then (return)))
    (local.set $addr (call $richedit_format_addr_for_slot (local.get $slot)))
    (local.set $ptr (i32.load (local.get $addr)))
    (if (local.get $ptr) (then (call $heap_free (local.get $ptr))))
    (i32.store (local.get $addr) (i32.const 0))
    (call $richedit_para_reset_slot (local.get $slot)))

  (func $richedit_format_reset_hwnd (param $hwnd i32)
    (local $slot i32)
    (local.set $slot (call $wnd_table_find (local.get $hwnd)))
    (if (i32.eq (local.get $slot) (i32.const -1)) (then (return)))
    (call $richedit_format_reset_slot (local.get $slot)))

  (func $richedit_note_text_reset_message (param $hwnd i32) (param $msg i32)
    (if (i32.or
          (i32.eq (local.get $msg) (i32.const 0x000C)) ;; WM_SETTEXT
          (i32.eq (local.get $msg) (i32.const 0x0449))) ;; EM_STREAMIN
      (then
        (call $richedit_format_reset_hwnd (local.get $hwnd)))))

  (func $richedit_note_charformat_message
        (param $hwnd i32) (param $msg i32) (param $wParam i32) (param $lParam i32)
    (local $slot i32) (local $cf_w i32) (local $mask i32) (local $yHeight i32)
    (local $cache_g i32) (local $cache_w i32) (local $scratch_g i32)
    (local $lo i32) (local $hi i32) (local $tmp i32)
    (if (i32.ne (local.get $msg) (i32.const 0x0444)) (then (return))) ;; EM_SETCHARFORMAT
    (if (i32.eqz (local.get $lParam)) (then (return)))
    (local.set $cf_w (call $g2w (local.get $lParam)))
    (local.set $mask (i32.load offset=4 (local.get $cf_w)))
    (if (i32.eqz (i32.and (local.get $mask) (i32.const 0x80000000)))
      (then (return))) ;; CFM_SIZE
    (local.set $yHeight (i32.load offset=12 (local.get $cf_w)))
    (if (i32.or
          (i32.le_s (local.get $yHeight) (i32.const 0))
          (i32.ge_u (local.get $yHeight) (i32.const 32767)))
      (then (return)))
    (local.set $slot (call $wnd_table_find (local.get $hwnd)))
    (if (i32.eq (local.get $slot) (i32.const -1)) (then (return)))
    (local.set $cache_g
      (i32.load (call $richedit_format_addr_for_slot (local.get $slot))))
    (if (i32.eqz (local.get $cache_g))
      (then
        (local.set $cache_g (call $heap_alloc (i32.const 16)))
        (if (i32.eqz (local.get $cache_g)) (then (return)))
        (i32.store (call $richedit_format_addr_for_slot (local.get $slot))
          (local.get $cache_g))))
    (local.set $cache_w (call $g2w (local.get $cache_g)))
    (if (i32.and (local.get $wParam) (i32.const 1)) ;; SCF_SELECTION
      (then
        (local.set $scratch_g (call $heap_alloc (i32.const 8)))
        (if (i32.eqz (local.get $scratch_g)) (then (return)))
        (call $gs32 (local.get $scratch_g) (i32.const 0))
        (call $gs32 (i32.add (local.get $scratch_g) (i32.const 4)) (i32.const 0))
        (drop (call $wnd_send_message
          (local.get $hwnd) (i32.const 0x00B0)
          (local.get $scratch_g)
          (i32.add (local.get $scratch_g) (i32.const 4)))) ;; EM_GETSEL
        (local.set $lo (call $gl32 (local.get $scratch_g)))
        (local.set $hi (call $gl32 (i32.add (local.get $scratch_g) (i32.const 4))))
        (call $heap_free (local.get $scratch_g))
        (if (i32.gt_u (local.get $lo) (local.get $hi))
          (then
            (local.set $tmp (local.get $lo))
            (local.set $lo (local.get $hi))
            (local.set $hi (local.get $tmp)))))
      (else
        (local.set $lo (i32.const 0))
        (local.set $hi (call $wnd_send_message
          (local.get $hwnd) (i32.const 0x000E) (i32.const 0) (i32.const 0))))) ;; WM_GETTEXTLENGTH
    (i32.store (local.get $cache_w) (local.get $yHeight))
    (i32.store offset=4 (local.get $cache_w) (local.get $lo))
    (i32.store offset=8 (local.get $cache_w) (local.get $hi))
    (i32.store offset=12 (local.get $cache_w) (i32.const 0))
    (call $host_note_richedit_charformat_size
      (local.get $yHeight) (local.get $lo) (local.get $hi)))

  ;; RichEdit paragraph compatibility cache. Native RichEdit already handles
  ;; simple alignment for WordPad; this preserves the other explicitly set
  ;; PARAFORMAT fields across immediate EM_GETPARAFORMAT probes without trying
  ;; to model mixed paragraph runs.
  (func $richedit_note_paraformat_message
        (param $hwnd i32) (param $msg i32) (param $lParam i32)
    (local $slot i32) (local $pf_w i32) (local $mask i32)
    (local $cache_g i32) (local $cache_w i32)
    (if (i32.ne (local.get $msg) (i32.const 0x0447)) (then (return))) ;; EM_SETPARAFORMAT
    (if (i32.eqz (local.get $lParam)) (then (return)))
    (local.set $pf_w (call $g2w (local.get $lParam)))
    ;; PARAFORMAT: PFM_STARTINDENT | PFM_RIGHTINDENT | PFM_OFFSET |
    ;; PFM_ALIGNMENT | PFM_TABSTOPS | PFM_NUMBERING.
    (local.set $mask (i32.and (i32.load offset=4 (local.get $pf_w)) (i32.const 0x0000003F)))
    (if (i32.eqz (local.get $mask)) (then (return)))
    (local.set $slot (call $wnd_table_find (local.get $hwnd)))
    (if (i32.eq (local.get $slot) (i32.const -1)) (then (return)))
    (local.set $cache_g
      (i32.load (call $richedit_para_addr_for_slot (local.get $slot))))
    (if (i32.eqz (local.get $cache_g))
      (then
        (local.set $cache_g (call $heap_alloc (i32.const 188)))
        (local.set $cache_w (call $g2w (local.get $cache_g)))
        (call $zero_memory (local.get $cache_w) (i32.const 188))
        (i32.store (local.get $cache_w) (i32.const 188))
        (i32.store (call $richedit_para_addr_for_slot (local.get $slot))
          (local.get $cache_g)))
      (else
        (local.set $cache_w (call $g2w (local.get $cache_g)))))
    (i32.store offset=4 (local.get $cache_w)
      (i32.or (i32.load offset=4 (local.get $cache_w)) (local.get $mask)))
    (if (i32.and (local.get $mask) (i32.const 0x00000020)) ;; PFM_NUMBERING
      (then
        (i32.store16 offset=8 (local.get $cache_w)
          (i32.load16_u offset=8 (local.get $pf_w)))))
    (if (i32.and (local.get $mask) (i32.const 0x00000001)) ;; PFM_STARTINDENT
      (then
        (i32.store offset=12 (local.get $cache_w)
          (i32.load offset=12 (local.get $pf_w)))))
    (if (i32.and (local.get $mask) (i32.const 0x00000002)) ;; PFM_RIGHTINDENT
      (then
        (i32.store offset=16 (local.get $cache_w)
          (i32.load offset=16 (local.get $pf_w)))))
    (if (i32.and (local.get $mask) (i32.const 0x00000004)) ;; PFM_OFFSET
      (then
        (i32.store offset=20 (local.get $cache_w)
          (i32.load offset=20 (local.get $pf_w)))))
    (if (i32.and (local.get $mask) (i32.const 0x00000008)) ;; PFM_ALIGNMENT
      (then
        (i32.store16 offset=24 (local.get $cache_w)
          (i32.load16_u offset=24 (local.get $pf_w)))))
    (if (i32.and (local.get $mask) (i32.const 0x00000010)) ;; PFM_TABSTOPS
      (then
        (i32.store16 offset=26 (local.get $cache_w)
          (i32.load16_u offset=26 (local.get $pf_w)))
        (call $memcpy
          (i32.add (local.get $cache_w) (i32.const 28))
          (i32.add (local.get $pf_w) (i32.const 28))
          (i32.const 128)))))

  (func $richedit_patch_get_charformat_message
        (param $hwnd i32) (param $msg i32) (param $lParam i32)
    (local $slot i32) (local $yHeight i32) (local $cf_w i32) (local $native_yHeight i32)
    (local $cache_g i32) (local $cache_w i32) (local $scratch_g i32)
    (local $lo i32) (local $hi i32) (local $tmp i32)
    (if (i32.ne (local.get $msg) (i32.const 0x043A)) (then (return))) ;; EM_GETCHARFORMAT
    (if (i32.eqz (local.get $lParam)) (then (return)))
    (local.set $slot (call $wnd_table_find (local.get $hwnd)))
    (if (i32.eq (local.get $slot) (i32.const -1)) (then (return)))
    (local.set $cache_g
      (i32.load (call $richedit_format_addr_for_slot (local.get $slot))))
    ;; Native RichEdit 2.0 reports its mixed/unknown-size sentinel (32767
    ;; twips) for a brand-new empty document. WordPad treats the value as a
    ;; real point size and puts "1638.5" in its formatting toolbar. There is
    ;; no mixed run in an empty document, so report WordPad's 10pt default.
    ;; Keep the native sentinel for non-empty mixed selections.
    (if (i32.eqz (local.get $cache_g))
      (then
        (local.set $cf_w (call $g2w (local.get $lParam)))
        (local.set $native_yHeight (i32.load offset=12 (local.get $cf_w)))
        (if (i32.and
              (i32.ge_u (local.get $native_yHeight) (i32.const 32767))
              (i32.eqz (call $wnd_send_message
                (local.get $hwnd) (i32.const 0x000E)
                (i32.const 0) (i32.const 0)))) ;; WM_GETTEXTLENGTH
          (then
            (i32.store offset=4 (local.get $cf_w)
              (i32.or (i32.load offset=4 (local.get $cf_w))
                      (i32.const 0x80000000))) ;; CFM_SIZE
            (i32.store offset=12 (local.get $cf_w) (i32.const 200)))) ;; 10pt
        (return)))
    (local.set $cache_w (call $g2w (local.get $cache_g)))
    (local.set $yHeight (i32.load (local.get $cache_w)))
    (local.set $scratch_g (call $heap_alloc (i32.const 8)))
    (if (i32.eqz (local.get $scratch_g)) (then (return)))
    (call $gs32 (local.get $scratch_g) (i32.const 0))
    (call $gs32 (i32.add (local.get $scratch_g) (i32.const 4)) (i32.const 0))
    (drop (call $wnd_send_message
      (local.get $hwnd) (i32.const 0x00B0)
      (local.get $scratch_g)
      (i32.add (local.get $scratch_g) (i32.const 4)))) ;; EM_GETSEL
    (local.set $lo (call $gl32 (local.get $scratch_g)))
    (local.set $hi (call $gl32 (i32.add (local.get $scratch_g) (i32.const 4))))
    (call $heap_free (local.get $scratch_g))
    (if (i32.gt_u (local.get $lo) (local.get $hi))
      (then
        (local.set $tmp (local.get $lo))
        (local.set $lo (local.get $hi))
        (local.set $hi (local.get $tmp))))
    (if (i32.or
          (i32.ne (local.get $lo) (i32.load offset=4 (local.get $cache_w)))
          (i32.ne (local.get $hi) (i32.load offset=8 (local.get $cache_w))))
      (then (return)))
    (local.set $cf_w (call $g2w (local.get $lParam)))
    (local.set $native_yHeight (i32.load offset=12 (local.get $cf_w)))
    (if (i32.and
          (i32.gt_s (local.get $native_yHeight) (i32.const 0))
          (i32.lt_u (local.get $native_yHeight) (i32.const 32767)))
      (then (return)))
    (i32.store offset=4 (local.get $cf_w)
      (i32.or (i32.load offset=4 (local.get $cf_w)) (i32.const 0x80000000))) ;; CFM_SIZE
    (i32.store offset=12 (local.get $cf_w) (local.get $yHeight)))

  (func $richedit_patch_get_paraformat_message
        (param $hwnd i32) (param $msg i32) (param $lParam i32)
    (local $slot i32) (local $pf_w i32) (local $cache_g i32) (local $cache_w i32)
    (local $mask i32)
    (if (i32.ne (local.get $msg) (i32.const 0x043D)) (then (return))) ;; EM_GETPARAFORMAT
    (if (i32.eqz (local.get $lParam)) (then (return)))
    (local.set $slot (call $wnd_table_find (local.get $hwnd)))
    (if (i32.eq (local.get $slot) (i32.const -1)) (then (return)))
    (local.set $cache_g
      (i32.load (call $richedit_para_addr_for_slot (local.get $slot))))
    (if (i32.eqz (local.get $cache_g)) (then (return)))
    (local.set $cache_w (call $g2w (local.get $cache_g)))
    (local.set $mask (i32.load offset=4 (local.get $cache_w)))
    (if (i32.eqz (local.get $mask)) (then (return)))
    (local.set $pf_w (call $g2w (local.get $lParam)))
    (if (i32.and (local.get $mask) (i32.const 0x00000020)) ;; PFM_NUMBERING
      (then
        (i32.store16 offset=8 (local.get $pf_w)
          (i32.load16_u offset=8 (local.get $cache_w)))))
    (if (i32.and (local.get $mask) (i32.const 0x00000001)) ;; PFM_STARTINDENT
      (then
        (i32.store offset=12 (local.get $pf_w)
          (i32.load offset=12 (local.get $cache_w)))))
    (if (i32.and (local.get $mask) (i32.const 0x00000002)) ;; PFM_RIGHTINDENT
      (then
        (i32.store offset=16 (local.get $pf_w)
          (i32.load offset=16 (local.get $cache_w)))))
    (if (i32.and (local.get $mask) (i32.const 0x00000004)) ;; PFM_OFFSET
      (then
        (i32.store offset=20 (local.get $pf_w)
          (i32.load offset=20 (local.get $cache_w)))))
    (if (i32.and (local.get $mask) (i32.const 0x00000008)) ;; PFM_ALIGNMENT
      (then
        (i32.store16 offset=24 (local.get $pf_w)
          (i32.load16_u offset=24 (local.get $cache_w)))))
    (if (i32.and (local.get $mask) (i32.const 0x00000010)) ;; PFM_TABSTOPS
      (then
        (i32.store16 offset=26 (local.get $pf_w)
          (i32.load16_u offset=26 (local.get $cache_w)))
        (call $memcpy
          (i32.add (local.get $pf_w) (i32.const 28))
          (i32.add (local.get $cache_w) (i32.const 28))
          (i32.const 128))))
    (i32.store offset=4 (local.get $pf_w)
      (i32.or (i32.load offset=4 (local.get $pf_w)) (local.get $mask))))

  ;; ---- NC_FLAGS / TITLE_TABLE / CLIENT_RECT (parallel to WND_RECORDS) ----
  ;; All three are indexed by the WND_RECORDS slot (0..MAX_WINDOWS-1).
  ;; Values are kept in sync with the wnd slot lifecycle.

  ;; One counted bit transition of an NC_FLAGS word: +1 when $bit went 0->1,
  ;; -1 when it went 1->0, into PAINT_WORK_COUNTS+$cell.
  (func $nc_flags_note_bit (param $old i32) (param $new i32) (param $bit i32) (param $cell i32)
    (local $was i32) (local $now i32)
    (local.set $was (i32.ne (i32.and (local.get $old) (local.get $bit)) (i32.const 0)))
    (local.set $now (i32.ne (i32.and (local.get $new) (local.get $bit)) (i32.const 0)))
    (if (i32.eq (local.get $was) (local.get $now)) (then (return)))
    (if (local.get $now)
      (then (drop (i32.atomic.rmw.add
        (i32.add (global.get $PAINT_WORK_COUNTS) (local.get $cell)) (i32.const 1))))
      (else (drop (i32.atomic.rmw.sub
        (i32.add (global.get $PAINT_WORK_COUNTS) (local.get $cell)) (i32.const 1))))))

  ;; $nc_flags_xchg(addr, new) -> old: THE writer of an NC_FLAGS word. Stores
  ;; $new exactly as the plain store it replaces did, and counts every bit
  ;; 0..3 transition into the shared per-bit counts ($nc_flags_bits_pending).
  ;; These counts are the only "is any NC work pending" answer: a guest
  ;; Worker and the page each run their own wasm instance over this memory,
  ;; so nothing kept in a global can see bits the other instance set.
  ;; Bit 4 (16, internal WM_PAINT pending) is counted too, at +20, so the
  ;; paint selector can skip its walk when no window anywhere owes one.
  (func $nc_flags_xchg (param $addr i32) (param $new i32) (result i32)
    (local $old i32)
    (local.set $old (i32.atomic.rmw.xchg (local.get $addr) (local.get $new)))
    (if (i32.ne (i32.and (i32.xor (local.get $old) (local.get $new)) (i32.const 0x1F)) (i32.const 0))
      (then
        (call $nc_flags_note_bit (local.get $old) (local.get $new) (i32.const 1) (i32.const 4))
        (call $nc_flags_note_bit (local.get $old) (local.get $new) (i32.const 2) (i32.const 8))
        (call $nc_flags_note_bit (local.get $old) (local.get $new) (i32.const 4) (i32.const 12))
        (call $nc_flags_note_bit (local.get $old) (local.get $new) (i32.const 8) (i32.const 16))
        (call $nc_flags_note_bit (local.get $old) (local.get $new) (i32.const 16) (i32.const 20))))
    (local.get $old))

  ;; Number of window slots, on any thread, with an internal WM_PAINT pending.
  (func $internalpaint_pending_count (result i32)
    (i32.atomic.load offset=20 (global.get $PAINT_WORK_COUNTS)))

  ;; Does any window, on any thread, hold an NC_FLAGS bit in $mask? Exact for
  ;; bits 0..3; a mask reaching past them answers 1 so the caller scans.
  (func $nc_flags_bits_pending (param $mask i32) (result i32)
    (if (i32.and (local.get $mask) (i32.const -16)) (then (return (i32.const 1))))
    (if (i32.and (i32.ne (i32.and (local.get $mask) (i32.const 1)) (i32.const 0))
                 (i32.ne (i32.atomic.load offset=4 (global.get $PAINT_WORK_COUNTS)) (i32.const 0)))
      (then (return (i32.const 1))))
    (if (i32.and (i32.ne (i32.and (local.get $mask) (i32.const 2)) (i32.const 0))
                 (i32.ne (i32.atomic.load offset=8 (global.get $PAINT_WORK_COUNTS)) (i32.const 0)))
      (then (return (i32.const 1))))
    (if (i32.and (i32.ne (i32.and (local.get $mask) (i32.const 4)) (i32.const 0))
                 (i32.ne (i32.atomic.load offset=12 (global.get $PAINT_WORK_COUNTS)) (i32.const 0)))
      (then (return (i32.const 1))))
    (if (i32.and (i32.ne (i32.and (local.get $mask) (i32.const 8)) (i32.const 0))
                 (i32.ne (i32.atomic.load offset=16 (global.get $PAINT_WORK_COUNTS)) (i32.const 0)))
      (then (return (i32.const 1))))
    (i32.const 0))

  ;; Debug consistency check for PAINT_WORK_COUNTS: recompute every count by
  ;; walking PAINT_FLAGS and NC_FLAGS and compare. Returns 0 when all agree,
  ;; else a mask: bit 0 = paint dirty count, bits 1..4 = NC bit 0..3 counts,
  ;; bit 5 = NC bit 4 (internal WM_PAINT pending) count.
  ;; Exported as paint_work_audit; run.js checks it at exit and, under
  ;; --paint-audit, after every batch.
  (func $paint_work_audit (result i32)
    (local $i i32) (local $flags i32) (local $bad i32)
    (local $p i32) (local $b0 i32) (local $b1 i32) (local $b2 i32) (local $b3 i32) (local $b4 i32)
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (global.get $MAX_WINDOWS)))
      (if (i32.load8_u (i32.add (global.get $PAINT_FLAGS) (local.get $i)))
        (then (local.set $p (i32.add (local.get $p) (i32.const 1)))))
      (local.set $flags (i32.load (i32.add (global.get $NC_FLAGS) (i32.shl (local.get $i) (i32.const 2)))))
      (local.set $b0 (i32.add (local.get $b0) (i32.and (local.get $flags) (i32.const 1))))
      (local.set $b1 (i32.add (local.get $b1) (i32.and (i32.shr_u (local.get $flags) (i32.const 1)) (i32.const 1))))
      (local.set $b2 (i32.add (local.get $b2) (i32.and (i32.shr_u (local.get $flags) (i32.const 2)) (i32.const 1))))
      (local.set $b3 (i32.add (local.get $b3) (i32.and (i32.shr_u (local.get $flags) (i32.const 3)) (i32.const 1))))
      (local.set $b4 (i32.add (local.get $b4) (i32.and (i32.shr_u (local.get $flags) (i32.const 4)) (i32.const 1))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (if (i32.ne (local.get $p) (i32.atomic.load (global.get $PAINT_WORK_COUNTS)))
      (then (local.set $bad (i32.or (local.get $bad) (i32.const 1)))))
    (if (i32.ne (local.get $b0) (i32.atomic.load offset=4 (global.get $PAINT_WORK_COUNTS)))
      (then (local.set $bad (i32.or (local.get $bad) (i32.const 2)))))
    (if (i32.ne (local.get $b1) (i32.atomic.load offset=8 (global.get $PAINT_WORK_COUNTS)))
      (then (local.set $bad (i32.or (local.get $bad) (i32.const 4)))))
    (if (i32.ne (local.get $b2) (i32.atomic.load offset=12 (global.get $PAINT_WORK_COUNTS)))
      (then (local.set $bad (i32.or (local.get $bad) (i32.const 8)))))
    (if (i32.ne (local.get $b3) (i32.atomic.load offset=16 (global.get $PAINT_WORK_COUNTS)))
      (then (local.set $bad (i32.or (local.get $bad) (i32.const 16)))))
    (if (i32.ne (local.get $b4) (call $internalpaint_pending_count))
      (then (local.set $bad (i32.or (local.get $bad) (i32.const 32)))))
    (local.get $bad))

  ;; $nc_flags_set(hwnd, bits): OR $bits into the slot's flag word.
  (func $nc_flags_set (param $hwnd i32) (param $bits i32)
    (local $idx i32) (local $addr i32) (local $old i32) (local $tid i32)
    (local.set $idx (call $wnd_table_find (local.get $hwnd)))
    (if (i32.eq (local.get $idx) (i32.const -1)) (then (return)))
    (local.set $addr (i32.add (global.get $NC_FLAGS) (i32.mul (local.get $idx) (i32.const 4))))
    (local.set $old (i32.load (local.get $addr)))
    (local.set $old (call $nc_flags_xchg (local.get $addr) (i32.or (local.get $old) (local.get $bits))))
    (if (i32.and (local.get $bits) (i32.const 5))
      (then
        (local.set $tid (call $wnd_get_thread (local.get $hwnd)))
        (if (local.get $tid)
          (then (drop (call $user_queue_arrived (local.get $tid) (i32.const 16))))))))

  ;; $nc_flags_clear(hwnd, bits): clear the specified bits.
  (func $nc_flags_clear (param $hwnd i32) (param $bits i32)
    (local $idx i32) (local $addr i32)
    (local.set $idx (call $wnd_table_find (local.get $hwnd)))
    (if (i32.eq (local.get $idx) (i32.const -1)) (then (return)))
    (local.set $addr (i32.add (global.get $NC_FLAGS) (i32.mul (local.get $idx) (i32.const 4))))
    (drop (call $nc_flags_xchg (local.get $addr)
      (i32.and (i32.load (local.get $addr)) (i32.xor (local.get $bits) (i32.const -1))))))

  ;; $nc_flags_test(hwnd) → i32 flag word (0 if slot missing).
  (func $nc_flags_test (param $hwnd i32) (result i32)
    (local $idx i32)
    (local.set $idx (call $wnd_table_find (local.get $hwnd)))
    (if (i32.eq (local.get $idx) (i32.const -1)) (then (return (i32.const 0))))
    (i32.load (i32.add (global.get $NC_FLAGS) (i32.mul (local.get $idx) (i32.const 4)))))

  ;; $nc_flags_scan(mask) → hwnd of first slot with any $mask bit set, else 0.
  (func $nc_flags_scan (param $mask i32) (result i32)
    (local $i i32) (local $ptr i32) (local $flags i32) (local $hwnd i32) (local $new i32) (local $owner i32)
    ;; The shared per-bit counts are exact across every wasm instance over
    ;; this memory: when none of $mask is held anywhere, the walk below would
    ;; find nothing and change nothing. (A per-instance count used to gate
    ;; this too; in browser Threads mode the page's instance sets the bits for
    ;; a window it creates or shows, so the guest Worker's count stayed 0 and
    ;; LF2's WM_NCCALCSIZE/WM_NCPAINT were never delivered: blank caption.)
    (if (i32.eqz (call $nc_flags_bits_pending (local.get $mask)))
      (then (return (i32.const 0))))
    (local.set $i (i32.const 0))
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (global.get $MAX_WINDOWS)))
      (local.set $ptr (i32.add (global.get $NC_FLAGS) (i32.mul (local.get $i) (i32.const 4))))
      (local.set $flags (i32.load (local.get $ptr)))
      ;; NC_FLAGS is shared across UI threads, just like PAINT_FLAGS.
      ;; GetMessage/PeekMessage may only deliver work for their own windows;
      ;; leave foreign flags intact, including hidden-window cleanup work.
      (local.set $owner (i32.load (call $wnd_thread_addr (local.get $i))))
      (if (i32.and
            (i32.ne (i32.and (local.get $flags) (local.get $mask)) (i32.const 0))
            (i32.or (i32.eqz (local.get $owner))
                    (i32.eq (local.get $owner) (global.get $current_thread_id))))
        (then
          (local.set $hwnd (i32.load (call $wnd_record_addr (local.get $i))))
          ;; Defensive cleanup: a corrupt/stale NC flag must not synthesize
          ;; WM_NCPAINT for an impossible HWND and jump through DispatchMessage.
          (if (i32.and
                (i32.and (i32.ge_u (local.get $hwnd) (i32.const 0x10000))
                         (i32.lt_u (local.get $hwnd) (global.get $next_hwnd)))
                (i32.ne (i32.load offset=4 (call $wnd_record_addr (local.get $i))) (i32.const 0)))
            (then
              (if (call $wnd_is_effectively_visible (local.get $hwnd))
                (then (return (local.get $hwnd))))
              (if (i32.and (local.get $mask) (i32.const 4))
                (then (call $defwndproc_do_nccalcsize (local.get $hwnd))))
              ;; Hidden windows cannot receive an erase yet, but hiding is
              ;; not validation. Retain the erase request until exposure or
              ;; destruction; otherwise the first BeginPaint sees no request.
              ;; Continue scanning so this deferred window cannot starve a
              ;; later visible one. Other NC work retains its existing policy.
              (local.set $new (i32.or
                (i32.and (local.get $flags) (i32.const 2))
                (i32.and (local.get $flags) (i32.xor (local.get $mask) (i32.const -1)))))
              (drop (call $nc_flags_xchg (local.get $ptr) (local.get $new))))
            (else
              (drop (call $nc_flags_xchg (local.get $ptr) (i32.const 0)))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (i32.const 0))

  ;; Clear all NC_FLAGS for a window — called from $wnd_table_remove path.
  (func $nc_flags_reset_slot (param $slot i32)
    (local $addr i32)
    (local.set $addr (i32.add (global.get $NC_FLAGS) (i32.mul (local.get $slot) (i32.const 4))))
    (if (i32.load (local.get $addr))
      (then (drop (call $nc_flags_xchg (local.get $addr) (i32.const 0))))))

  ;; $title_table_set(hwnd, wa_ptr, len): copy title bytes into a heap buffer
  ;; and store ptr/len in the slot. Frees any prior heap buffer. wa_ptr=0
  ;; clears the slot. Copy before releasing old storage: input may alias it,
  ;; and an allocation failure must leave the existing title intact.
  (func $title_table_set (param $hwnd i32) (param $wa_ptr i32) (param $len i32)
    (local $idx i32) (local $rec i32) (local $old_ptr i32)
    (local $buf i32) (local $buf_wa i32)
    (local.set $idx (call $wnd_table_find (local.get $hwnd)))
    (if (i32.eq (local.get $idx) (i32.const -1)) (then (return)))
    (local.set $rec (i32.add (global.get $TITLE_TABLE) (i32.mul (local.get $idx) (i32.const 8))))
    (local.set $old_ptr (i32.load (local.get $rec)))
    (if (i32.or (i32.eqz (local.get $wa_ptr)) (i32.eqz (local.get $len)))
      (then
        (if (local.get $old_ptr) (then (call $heap_free (local.get $old_ptr))))
        (i32.store         (local.get $rec) (i32.const 0))
        (i32.store offset=4 (local.get $rec) (i32.const 0))
        (return)))
    ;; Cap length to 255 to fit in a reasonable buffer.
    (if (i32.gt_u (local.get $len) (i32.const 255))
      (then (local.set $len (i32.const 255))))
    (local.set $buf (call $heap_alloc (i32.add (local.get $len) (i32.const 1))))
    (if (i32.eqz (local.get $buf)) (then (return))) (local.set $buf_wa (call $g2w (local.get $buf)))
    ;; $buf is a guest pointer; convert to WASM for memory.copy.
    (memory.copy (local.get $buf_wa) (local.get $wa_ptr) (local.get $len))
    (i32.store8 (i32.add (local.get $buf_wa) (local.get $len)) (i32.const 0))
    (if (local.get $old_ptr) (then (call $heap_free (local.get $old_ptr))))
    (i32.store         (local.get $rec) (local.get $buf))
    (i32.store offset=4 (local.get $rec) (local.get $len)))

  ;; $title_table_get_ptr(hwnd) → WASM heap ptr to title bytes (0 if none).
  ;; The stored slot holds a guest pointer (from $heap_alloc); convert to WASM
  ;; here so callers can read bytes directly from linear memory.
  (func $title_table_get_ptr (param $hwnd i32) (result i32)
    (local $idx i32) (local $gp i32)
    (local.set $idx (call $wnd_table_find (local.get $hwnd)))
    (if (i32.eq (local.get $idx) (i32.const -1)) (then (return (i32.const 0))))
    (local.set $gp (i32.load (i32.add (global.get $TITLE_TABLE) (i32.mul (local.get $idx) (i32.const 8)))))
    (if (i32.eqz (local.get $gp)) (then (return (i32.const 0))))
    (call $g2w (local.get $gp)))

  (func $title_table_get_len (param $hwnd i32) (result i32)
    (local $idx i32)
    (local.set $idx (call $wnd_table_find (local.get $hwnd)))
    (if (i32.eq (local.get $idx) (i32.const -1)) (then (return (i32.const 0))))
    (i32.load (i32.add (i32.add (global.get $TITLE_TABLE) (i32.mul (local.get $idx) (i32.const 8))) (i32.const 4))))

  ;; Called from $wnd_table_remove slot teardown to drop the heap buffer.
  (func $title_table_reset_slot (param $slot i32)
    (local $rec i32) (local $ptr i32)
    (local.set $rec (i32.add (global.get $TITLE_TABLE) (i32.mul (local.get $slot) (i32.const 8))))
    (local.set $ptr (i32.load (local.get $rec)))
    (if (local.get $ptr) (then (call $heap_free (local.get $ptr))))
    (i32.store         (local.get $rec) (i32.const 0))
    (i32.store offset=4 (local.get $rec) (i32.const 0)))

  ;; $client_rect_set(hwnd, l, t, r, b): store window-local client rect.
  (func $client_rect_set (param $hwnd i32) (param $l i32) (param $t i32) (param $r i32) (param $b i32)
    (local $idx i32) (local $rec i32)
    (local.set $idx (call $wnd_table_find (local.get $hwnd)))
    (if (i32.eq (local.get $idx) (i32.const -1)) (then (return)))
    (local.set $rec (i32.add (global.get $CLIENT_RECT) (i32.mul (local.get $idx) (i32.const 16))))
    (i32.store          (local.get $rec) (local.get $l))
    (i32.store offset=4  (local.get $rec) (local.get $t))
    (i32.store offset=8  (local.get $rec) (local.get $r))
    (i32.store offset=12 (local.get $rec) (local.get $b)))

  (func $client_rect_get_l (param $hwnd i32) (result i32)
    (local $idx i32)
    (local.set $idx (call $wnd_table_find (local.get $hwnd)))
    (if (i32.eq (local.get $idx) (i32.const -1)) (then (return (i32.const 0))))
    (i32.load (i32.add (global.get $CLIENT_RECT) (i32.mul (local.get $idx) (i32.const 16)))))
  (func $client_rect_get_t (param $hwnd i32) (result i32)
    (local $idx i32)
    (local.set $idx (call $wnd_table_find (local.get $hwnd)))
    (if (i32.eq (local.get $idx) (i32.const -1)) (then (return (i32.const 0))))
    (i32.load (i32.add (i32.add (global.get $CLIENT_RECT) (i32.mul (local.get $idx) (i32.const 16))) (i32.const 4))))
  (func $client_rect_get_r (param $hwnd i32) (result i32)
    (local $idx i32)
    (local.set $idx (call $wnd_table_find (local.get $hwnd)))
    (if (i32.eq (local.get $idx) (i32.const -1)) (then (return (i32.const 0))))
    (i32.load (i32.add (i32.add (global.get $CLIENT_RECT) (i32.mul (local.get $idx) (i32.const 16))) (i32.const 8))))
  (func $client_rect_get_b (param $hwnd i32) (result i32)
    (local $idx i32)
    (local.set $idx (call $wnd_table_find (local.get $hwnd)))
    (if (i32.eq (local.get $idx) (i32.const -1)) (then (return (i32.const 0))))
    (i32.load (i32.add (i32.add (global.get $CLIENT_RECT) (i32.mul (local.get $idx) (i32.const 16))) (i32.const 12))))

  ;; Regioned top-level windows (SetWindowRgn) are app-drawn skins. Track a
  ;; persistent bit so later MoveWindow/SetWindowPos NCCALCSIZE does not
  ;; overwrite their whole-surface client rect with standard caption offsets.
  (func $wnd_region_reset_slot (param $slot i32)
    (local $addr i32) (local $mask i32) (local $hrgn i32)
    (if (i32.or
          (i32.lt_s (local.get $slot) (i32.const 0))
          (i32.ge_s (local.get $slot) (global.get $MAX_WINDOWS)))
      (then (return)))
    (local.set $addr
      (i32.add (global.get $WINDOW_REGION_BITS)
               (i32.shr_u (local.get $slot) (i32.const 3))))
    (local.set $mask
      (i32.shl (i32.const 1)
               (i32.and (local.get $slot) (i32.const 7))))
    (i32.store8 (local.get $addr)
      (i32.and
        (i32.load8_u (local.get $addr))
        (i32.xor (local.get $mask) (i32.const -1))))
    ;; USER owns a successfully installed region. Releasing the window slot
    ;; therefore releases the canonical HRGN and its lazy JS presentation.
    (local.set $hrgn (call $gdi_rgn_window_owned_handle (local.get $slot)))
    (if (local.get $hrgn)
      (then (drop (call $gdi_rgn_delete (local.get $hrgn))))))

  (func $wnd_region_set (param $hwnd i32) (param $val i32)
    (local $idx i32) (local $addr i32) (local $mask i32) (local $old i32)
    (local.set $idx (call $wnd_table_find (local.get $hwnd)))
    (if (i32.eq (local.get $idx) (i32.const -1)) (then (return)))
    (if (i32.and
          (i32.ne (local.get $val) (i32.const 0))
          (i32.eqz (call $gdi_rgn_record (local.get $val))))
      (then (return)))
    (local.set $old (call $gdi_rgn_window_owned_handle (local.get $idx)))
    (if (i32.and
          (i32.ne (local.get $val) (i32.const 0))
          (i32.eq (local.get $old) (local.get $val)))
      (then (return)))
    (if (local.get $old)
      (then (drop (call $gdi_rgn_delete (local.get $old)))))
    (if (local.get $val)
      (then
        (drop (call $gdi_rgn_window_owner_set (local.get $val) (local.get $idx)))))
    (local.set $addr
      (i32.add (global.get $WINDOW_REGION_BITS)
               (i32.shr_u (local.get $idx) (i32.const 3))))
    (local.set $mask
      (i32.shl (i32.const 1)
               (i32.and (local.get $idx) (i32.const 7))))
    (if (local.get $val)
      (then
        (i32.store8 (local.get $addr)
          (i32.or (i32.load8_u (local.get $addr)) (local.get $mask))))
      (else
        (i32.store8 (local.get $addr)
          (i32.and
            (i32.load8_u (local.get $addr))
            (i32.xor (local.get $mask) (i32.const -1)))))))

  (func $wnd_region_get (param $hwnd i32) (result i32)
    (local $idx i32) (local $addr i32)
    (local.set $idx (call $wnd_table_find (local.get $hwnd)))
    (if (i32.eq (local.get $idx) (i32.const -1)) (then (return (i32.const 0))))
    (local.set $addr
      (i32.add (global.get $WINDOW_REGION_BITS)
               (i32.shr_u (local.get $idx) (i32.const 3))))
    (i32.and
      (i32.shr_u
        (i32.load8_u (local.get $addr))
        (i32.and (local.get $idx) (i32.const 7)))
      (i32.const 1)))

  (func $wnd_region_handle_get (param $hwnd i32) (result i32)
    (local $idx i32)
    (local.set $idx (call $wnd_table_find (local.get $hwnd)))
    (if (i32.eq (local.get $idx) (i32.const -1))
      (then (return (i32.const 0))))
    (call $gdi_rgn_window_owned_handle (local.get $idx)))

  ;; WAT-owned absolute HWND geometry. JS owns only top-level canvas placement;
  ;; child HWND origins/parent walks stay here so GDI target offsets, clipping,
  ;; and input hit-testing all use the same Win32 window tree.
  (func $ctrl_get_x_s (param $hwnd i32) (result i32)
    (local $xy i32)
    (local.set $xy (call $ctrl_get_xy_packed (local.get $hwnd)))
    (i32.shr_s (i32.shl (local.get $xy) (i32.const 16)) (i32.const 16)))

  (func $ctrl_get_y_s (param $hwnd i32) (result i32)
    (i32.shr_s (call $ctrl_get_xy_packed (local.get $hwnd)) (i32.const 16)))

  (func $wnd_top_level (param $hwnd i32) (result i32)
    (local $cur i32) (local $parent i32) (local $guard i32)
    (local.set $cur (local.get $hwnd))
    (block $done (loop $walk
      (br_if $done (i32.eqz (local.get $cur)))
      (br_if $done (i32.ge_u (local.get $guard) (i32.const 32)))
      ;; Owned popup/dialog windows may have an owner in the parent slot for
      ;; GetParent-style APIs, but only WS_CHILD windows inherit geometry from
      ;; that relationship.
      (br_if $done (i32.eqz (i32.and (call $wnd_get_style (local.get $cur)) (i32.const 0x40000000))))
      (local.set $parent (call $wnd_get_parent (local.get $cur)))
      (br_if $done (i32.eqz (local.get $parent)))
      (local.set $cur (local.get $parent))
      (local.set $guard (i32.add (local.get $guard) (i32.const 1)))
      (br $walk)))
    (local.get $cur))

  (func $wnd_window_screen_x (param $hwnd i32) (result i32)
    (local $parent i32) (local $style i32)
    (if (i32.eqz (local.get $hwnd)) (then (return (i32.const 0))))
    (local.set $style (call $wnd_get_style (local.get $hwnd)))
    (local.set $parent (call $wnd_get_parent (local.get $hwnd)))
    (if (i32.or
          (i32.eqz (local.get $parent))
          (i32.eqz (i32.and (local.get $style) (i32.const 0x40000000))))
      (then
        (call $host_get_window_rect (local.get $hwnd) (global.get $WINDOW_RECT_SCRATCH))
        (return (i32.load (global.get $WINDOW_RECT_SCRATCH)))))
    (i32.add
      (call $wnd_client_screen_x (local.get $parent))
      (call $ctrl_get_x_s (local.get $hwnd))))

  (func $wnd_window_screen_y (param $hwnd i32) (result i32)
    (local $parent i32) (local $style i32)
    (if (i32.eqz (local.get $hwnd)) (then (return (i32.const 0))))
    (local.set $style (call $wnd_get_style (local.get $hwnd)))
    (local.set $parent (call $wnd_get_parent (local.get $hwnd)))
    (if (i32.or
          (i32.eqz (local.get $parent))
          (i32.eqz (i32.and (local.get $style) (i32.const 0x40000000))))
      (then
        (call $host_get_window_rect (local.get $hwnd) (global.get $WINDOW_RECT_SCRATCH))
        (return (i32.load offset=4 (global.get $WINDOW_RECT_SCRATCH)))))
    (i32.add
      (call $wnd_client_screen_y (local.get $parent))
      (call $ctrl_get_y_s (local.get $hwnd))))

  ;; Screen origin of an HWND's client area. Win32 coordinate conversion uses
  ;; this, not the window origin; top-level client origins include NC chrome,
  ;; while child controls/dialogs usually have a zero client offset.
  (func $wnd_client_screen_x (param $hwnd i32) (result i32)
    (i32.add
      (call $wnd_window_screen_x (local.get $hwnd))
      (call $client_rect_get_l (local.get $hwnd))))

  (func $wnd_client_screen_y (param $hwnd i32) (result i32)
    (i32.add
      (call $wnd_window_screen_y (local.get $hwnd))
      (call $client_rect_get_t (local.get $hwnd))))

  (func $wnd_screen_w (param $hwnd i32) (result i32)
    (local $parent i32) (local $wh i32) (local $style i32)
    (if (i32.eqz (local.get $hwnd)) (then (return (i32.const 0))))
    (local.set $style (call $wnd_get_style (local.get $hwnd)))
    (local.set $parent (call $wnd_get_parent (local.get $hwnd)))
    (if (i32.and
          (i32.ne (local.get $parent) (i32.const 0))
          (i32.ne (i32.and (local.get $style) (i32.const 0x40000000)) (i32.const 0)))
      (then
        (local.set $wh (call $ctrl_get_wh_packed (local.get $hwnd)))
        (return (i32.and (local.get $wh) (i32.const 0xFFFF)))))
    (call $host_get_window_rect (local.get $hwnd) (global.get $WINDOW_RECT_SCRATCH))
    (i32.sub
      (i32.load offset=8 (global.get $WINDOW_RECT_SCRATCH))
      (i32.load (global.get $WINDOW_RECT_SCRATCH))))

  (func $wnd_screen_h (param $hwnd i32) (result i32)
    (local $parent i32) (local $wh i32) (local $style i32)
    (if (i32.eqz (local.get $hwnd)) (then (return (i32.const 0))))
    (local.set $style (call $wnd_get_style (local.get $hwnd)))
    (local.set $parent (call $wnd_get_parent (local.get $hwnd)))
    (if (i32.and
          (i32.ne (local.get $parent) (i32.const 0))
          (i32.ne (i32.and (local.get $style) (i32.const 0x40000000)) (i32.const 0)))
      (then
        (local.set $wh (call $ctrl_get_wh_packed (local.get $hwnd)))
        (return (i32.shr_u (local.get $wh) (i32.const 16)))))
    (call $host_get_window_rect (local.get $hwnd) (global.get $WINDOW_RECT_SCRATCH))
    (i32.sub
      (i32.load offset=12 (global.get $WINDOW_RECT_SCRATCH))
      (i32.load offset=4 (global.get $WINDOW_RECT_SCRATCH))))

  ;; Client mouse lParams use the target HWND's client origin, including
  ;; captioned popups and captured input. Borderless menus/controls and shaped
  ;; whole-surface clients naturally have coincident client/window origins.
  (func $wnd_mouse_msg_origin_x (param $hwnd i32) (result i32)
    (if (i32.eqz (local.get $hwnd)) (then (return (i32.const 0))))
    (call $wnd_client_screen_x (local.get $hwnd)))

  (func $wnd_mouse_msg_origin_y (param $hwnd i32) (result i32)
    (if (i32.eqz (local.get $hwnd)) (then (return (i32.const 0))))
    (call $wnd_client_screen_y (local.get $hwnd)))

  ;; Fill MSG.time/MSG.pt for delivered input. Real Win32 records screen-space
  ;; cursor coordinates in MSG.pt and GetMessagePos(); client-relative lParam is
  ;; not enough for control/button tracking loops.
  (func $msg_store_input_tail (param $msg_ptr i32) (param $hwnd i32) (param $msg i32) (param $lparam i32)
    (local $x i32) (local $y i32)
    (local.set $x (global.get $last_msg_pos_x))
    (local.set $y (global.get $last_msg_pos_y))
    (if
      (i32.or
        (i32.and
          (i32.ge_u (local.get $msg) (i32.const 0x0200))
          (i32.le_u (local.get $msg) (i32.const 0x020D)))
        (i32.or
          (i32.eq (local.get $msg) (i32.const 0x0084))
          (i32.or
            (i32.eq (local.get $msg) (i32.const 0x020E))
            (i32.and
              (i32.ge_u (local.get $msg) (i32.const 0x00A0))
              (i32.le_u (local.get $msg) (i32.const 0x00AD))))))
      (then
        (local.set $x
          (i32.add
            (call $wnd_mouse_msg_origin_x (local.get $hwnd))
            (i32.extend16_s (local.get $lparam))))
        (local.set $y
          (i32.add
            (call $wnd_mouse_msg_origin_y (local.get $hwnd))
            (i32.extend16_s (i32.shr_u (local.get $lparam) (i32.const 16)))))
        ;; Non-client input, hit-testing and both wheel messages already carry
        ;; screen coordinates. Do not add the client origin a second time.
        (if (i32.or
              (i32.lt_u (local.get $msg) (i32.const 0x0200))
              (i32.or
                (i32.eq (local.get $msg) (i32.const 0x020A))
                (i32.eq (local.get $msg) (i32.const 0x020E))))
          (then
            (local.set $x (i32.extend16_s (local.get $lparam)))
            (local.set $y (i32.extend16_s (i32.shr_u (local.get $lparam) (i32.const 16))))))
        (global.set $last_msg_pos_x (local.get $x))
        (global.set $last_msg_pos_y (local.get $y))))
    (global.set $last_msg_time (call $host_get_ticks))
    (call $gs32 (i32.add (local.get $msg_ptr) (i32.const 16)) (global.get $last_msg_time))
    (call $gs32 (i32.add (local.get $msg_ptr) (i32.const 20)) (local.get $x))
    (call $gs32 (i32.add (local.get $msg_ptr) (i32.const 24)) (local.get $y)))

  ;; USER's ChildWindowFromPoint family searches only immediate children and
  ;; resolves overlaps in child Z order. $px/$py are parent-client coordinates;
  ;; flags are CWP_SKIPINVISIBLE(1), CWP_SKIPDISABLED(2), and
  ;; CWP_SKIPTRANSPARENT(4). With no matching child, a point inside the client
  ;; area returns the parent itself; an invalid parent or outside point returns
  ;; NULL. This API geometry is deliberately separate from the deep input
  ;; router below, whose class-specific click-through rules are not USER state.
  (func $wnd_child_from_point_immediate
      (param $parent i32) (param $px i32) (param $py i32) (param $flags i32)
      (result i32)
    (local $slot i32) (local $ch i32) (local $style i32)
    (local $sx i32) (local $sy i32) (local $x i32) (local $y i32)
    (local $w i32) (local $h i32) (local $rank i32)
    (local $best i32) (local $best_rank i32)
    (if (i32.lt_s (call $wnd_table_find (local.get $parent)) (i32.const 0))
      (then (return (i32.const 0))))
    (if (i32.or
          (i32.or (i32.lt_s (local.get $px) (i32.const 0))
                  (i32.lt_s (local.get $py) (i32.const 0)))
          (i32.or
            (i32.ge_s (local.get $px) (call $wnd_client_w_for_clip (local.get $parent)))
            (i32.ge_s (local.get $py) (call $wnd_client_h_for_clip (local.get $parent)))))
      (then (return (i32.const 0))))
    (local.set $sx
      (i32.add (call $wnd_client_screen_x (local.get $parent)) (local.get $px)))
    (local.set $sy
      (i32.add (call $wnd_client_screen_y (local.get $parent)) (local.get $py)))
    (local.set $slot (i32.const 0))
    (block $done (loop $scan
      (local.set $slot (call $wnd_next_child_slot (local.get $parent) (local.get $slot)))
      (br_if $done (i32.lt_s (local.get $slot) (i32.const 0)))
      (local.set $ch (call $wnd_slot_hwnd (local.get $slot)))
      (local.set $style (call $wnd_get_style (local.get $ch)))
      (if (i32.or
            (i32.or
              (i32.and
                (i32.ne (i32.and (local.get $flags) (i32.const 1)) (i32.const 0))
                (i32.eqz (i32.and (local.get $style) (i32.const 0x10000000))))
              (i32.and
                (i32.ne (i32.and (local.get $flags) (i32.const 2)) (i32.const 0))
                (i32.ne (i32.and (local.get $style)
                          (i32.shl (i32.const 1) (i32.const 27))) (i32.const 0))))
            (i32.and
              (i32.ne (i32.and (local.get $flags) (i32.const 4)) (i32.const 0))
              (i32.ne
                (i32.and (call $ctrl_get_ex_style (local.get $ch)) (i32.const 0x20))
                (i32.const 0))))
        (then
          (local.set $slot (i32.add (local.get $slot) (i32.const 1)))
          (br $scan)))
      (local.set $x (call $wnd_window_screen_x (local.get $ch)))
      (local.set $y (call $wnd_window_screen_y (local.get $ch)))
      (local.set $w (call $wnd_screen_w (local.get $ch)))
      (local.set $h (call $wnd_screen_h (local.get $ch)))
      (if (i32.and
            (i32.and (i32.ge_s (local.get $sx) (local.get $x))
                     (i32.lt_s (local.get $sx) (i32.add (local.get $x) (local.get $w))))
            (i32.and (i32.ge_s (local.get $sy) (local.get $y))
                     (i32.lt_s (local.get $sy) (i32.add (local.get $y) (local.get $h)))))
        (then
          (local.set $rank (call $wnd_z_get (local.get $ch)))
          (if (i32.or
                (i32.eqz (local.get $best))
                (i32.gt_s (local.get $rank) (local.get $best_rank)))
            (then
              (local.set $best (local.get $ch))
              (local.set $best_rank (local.get $rank))))))
      (local.set $slot (i32.add (local.get $slot) (i32.const 1)))
      (br $scan)))
    (select (local.get $best) (local.get $parent) (local.get $best)))

  ;; Deep child WindowFromPoint helper. JS supplies only the browser point and
  ;; current top-level candidate; USER-style child visibility/geometry/class
  ;; filtering stays in WAT with the rest of the HWND tree.
  (func $wnd_child_from_point_deep (param $parent i32) (param $sx i32) (param $sy i32) (result i32)
    (local $slot i32) (local $ch i32) (local $cls i32) (local $style i32)
    (local $x i32) (local $y i32) (local $w i32) (local $h i32) (local $deep i32)
    (local $best i32) (local $best_rank i32) (local $rank i32)
    (local.set $slot (i32.const 0))
    (block $done (loop $scan
      (local.set $slot (call $wnd_next_child_slot (local.get $parent) (local.get $slot)))
      (br_if $done (i32.lt_s (local.get $slot) (i32.const 0)))
      (local.set $ch (call $wnd_slot_hwnd (local.get $slot)))
      (local.set $style (call $wnd_get_style (local.get $ch)))
      (if (i32.eqz (call $wnd_is_effectively_visible (local.get $ch)))
        (then
          (local.set $slot (i32.add (local.get $slot) (i32.const 1)))
          (br $scan)))
      ;; Static decorations, colour grids and group-box frames are transparent.
      ;; Dialog combos must remain eligible: guest-worker input queues the
      ;; selected HWND instead of invoking the synchronous dialog router.
      ;; Skipping the combo there routed Turok's selector click to its frame.
      ;; Transparent means the decoration's own pixels, not its children: a
      ;; group box answers HTTRANSPARENT, but USER finds the deepest child
      ;; under the point before it hit-tests, so a control parented to a
      ;; group box still takes its click. VB6's Frame is a BS_GROUPBOX
      ;; superclass that parents its controls -- every SimCity 2001 tool
      ;; button sits in one, and skipping the frame routed those clicks to
      ;; the form. Such a decoration competes only when a child is hit.
      (local.set $cls (call $ctrl_table_get_class (local.get $ch)))
      (local.set $x (call $wnd_window_screen_x (local.get $ch)))
      (local.set $y (call $wnd_window_screen_y (local.get $ch)))
      (local.set $w (call $wnd_screen_w (local.get $ch)))
      (local.set $h (call $wnd_screen_h (local.get $ch)))
      ;; A closed combobox claims its field, not the whole dropped-height
      ;; window it was created with; see $combobox_hit_h.
      (if (i32.eq (local.get $cls) (i32.const 5))
        (then (local.set $h (call $combobox_hit_h (local.get $ch) (local.get $h)))))
      (if (i32.and
            (i32.and (i32.ge_s (local.get $sx) (local.get $x))
                     (i32.lt_s (local.get $sx) (i32.add (local.get $x) (local.get $w))))
            (i32.and (i32.ge_s (local.get $sy) (local.get $y))
                     (i32.lt_s (local.get $sy) (i32.add (local.get $y) (local.get $h)))))
        (then
          (if (i32.and
                (i32.or
                  (i32.or (i32.eq (local.get $cls) (i32.const 3))
                          (i32.eq (local.get $cls) (i32.const 6)))
                  (i32.and (i32.eq (local.get $cls) (i32.const 1))
                    (i32.eq (i32.and (local.get $style) (i32.const 15)) (i32.const 7))))
                (i32.eqz (call $wnd_child_from_point_deep
                  (local.get $ch) (local.get $sx) (local.get $sy))))
            (then
              (local.set $slot (i32.add (local.get $slot) (i32.const 1)))
              (br $scan)))))
      (if (i32.and
            (i32.and (i32.ge_s (local.get $sx) (local.get $x))
                     (i32.lt_s (local.get $sx) (i32.add (local.get $x) (local.get $w))))
            (i32.and (i32.ge_s (local.get $sy) (local.get $y))
                     (i32.lt_s (local.get $sy) (i32.add (local.get $y) (local.get $h)))))
        ;; Overlapping siblings: the topmost one takes the point, as in
        ;; USER. Slot order is creation order, not z-order -- Civilization
        ;; II's city window covers the map screen's panels, which were
        ;; created first, and a first-hit scan sent its button clicks to them.
        (then
          (local.set $rank (call $wnd_z_get (local.get $ch)))
          (if (i32.or (i32.eqz (local.get $best))
                      (i32.gt_s (local.get $rank) (local.get $best_rank)))
            (then
              (local.set $best (local.get $ch))
              (local.set $best_rank (local.get $rank))))))
      (local.set $slot (i32.add (local.get $slot) (i32.const 1)))
      (br $scan)))
    (if (i32.eqz (local.get $best)) (then (return (i32.const 0))))
    ;; A combobox owns its own edit field, button and list. The click
    ;; belongs to the combobox itself -- it is what drops the list down --
    ;; so stop here rather than descending into a part of it.
    (if (i32.eq (call $ctrl_table_get_class (local.get $best)) (i32.const 5))
      (then (return (local.get $best))))
    (local.set $deep (call $wnd_child_from_point_deep
      (local.get $best) (local.get $sx) (local.get $sy)))
    (select (local.get $deep) (local.get $best) (local.get $deep)))

  ;; Screen-coordinate wrapper around dialog_route_mouse. JS should not know
  ;; whether the dialog/page origin is its window origin or client origin.
  (func $dialog_route_mouse_screen
    (param $parent i32) (param $msg i32) (param $wParam i32) (param $sx i32) (param $sy i32) (result i32)
    (local $ox i32) (local $oy i32)
    (local.set $ox (call $wnd_client_screen_x (local.get $parent)))
    (local.set $oy (call $wnd_client_screen_y (local.get $parent)))
    (call $dialog_route_mouse
      (local.get $parent)
      (local.get $msg)
      (local.get $wParam)
      (i32.or
        (i32.and (i32.sub (local.get $sx) (local.get $ox)) (i32.const 0xFFFF))
        (i32.shl
          (i32.and (i32.sub (local.get $sy) (local.get $oy)) (i32.const 0xFFFF))
          (i32.const 16)))))

  (func $dialog_ancestor (param $hwnd i32) (result i32)
    (local $cur i32) (local $guard i32) (local $rec i32)
    (local.set $cur (local.get $hwnd))
    (block $done (loop $walk
      (br_if $done (i32.eqz (local.get $cur)))
      (br_if $done (i32.ge_u (local.get $guard) (i32.const 32)))
      (local.set $rec (call $dlg_record_for_hwnd (local.get $cur)))
      (if (i32.and (i32.ne (local.get $rec) (i32.const 0)) (i32.ne (i32.load offset=28 (local.get $rec)) (i32.const 0)))
        (then (return (local.get $cur))))
      (local.set $cur (call $wnd_get_parent (local.get $cur)))
      (local.set $guard (i32.add (local.get $guard) (i32.const 1)))
      (br $walk)))
    (i32.const 0))

  (func $dialog_first_default_button (param $dlg i32) (result i32)
    (local $slot i32) (local $ch i32) (local $st i32) (local $state ptr<ButtonState>)
    (local.set $slot (i32.const 0))
    (block $done (loop $scan
      (local.set $slot (call $wnd_next_child_slot (local.get $dlg) (local.get $slot)))
      (br_if $done (i32.lt_s (local.get $slot) (i32.const 0)))
      (local.set $ch (call $wnd_slot_hwnd (local.get $slot)))
        (if (i32.and
              (i32.ne (call $wnd_is_effectively_visible (local.get $ch)) (i32.const 0))
              (i32.eq (call $ctrl_table_get_class (local.get $ch)) (i32.const 1)))
        (then
          (local.set $st (call $wnd_get_state_ptr (local.get $ch)))
          (if (local.get $st)
            (then
              (local.set $state (cast ptr<ButtonState> (call $g2w (local.get $st))))
              (if (i32.and (load.field ButtonState flags (local.get $state)) (i32.const 0x04))
                (then (return (local.get $ch))))))
          (if (i32.eq (i32.and (call $wnd_get_style (local.get $ch)) (i32.const 0x0F)) (i32.const 1))
            (then (return (local.get $ch))))))
      (local.set $slot (i32.add (local.get $slot) (i32.const 1)))
      (br $scan)))
    (i32.const 0))

  (func $dialog_next_tabstop (param $dlg i32) (param $focus i32) (param $dir i32) (result i32)
    (local $slot i32) (local $ch i32) (local $style i32)
    (local $first i32) (local $last i32) (local $prev i32) (local $seen i32)
    (local.set $slot (i32.const 0))
    (block $done (loop $scan
      (local.set $slot (call $wnd_next_child_slot (local.get $dlg) (local.get $slot)))
      (br_if $done (i32.lt_s (local.get $slot) (i32.const 0)))
      (local.set $ch (call $wnd_slot_hwnd (local.get $slot)))
      (local.set $style (call $wnd_get_style (local.get $ch)))
      ;; A visible enabled non-tab child is still a search starting point.
      (if (i32.and
            (i32.eq (local.get $ch) (local.get $focus))
            (i32.eqz (i32.and (local.get $style) (i32.const 0x00010000))))
        (then
          (if (i32.and
                (i32.ne (call $wnd_is_effectively_visible (local.get $ch)) (i32.const 0))
                (i32.eqz (i32.and (local.get $style)
                           (i32.shl (i32.const 1) (i32.const 27)))))
            (then
              (if (i32.and
                    (i32.lt_s (local.get $dir) (i32.const 0))
                    (i32.ne (local.get $prev) (i32.const 0)))
                (then (return (local.get $prev))))
              (local.set $seen (i32.const 1))))))
      (if (i32.and
            (i32.and
              (i32.ne (call $wnd_is_effectively_visible (local.get $ch)) (i32.const 0))
              (i32.eqz (i32.and (local.get $style)
                         (i32.shl (i32.const 1) (i32.const 27))))) ;; !WS_DISABLED
            (i32.ne (i32.and (local.get $style) (i32.const 0x00010000)) (i32.const 0))) ;; WS_TABSTOP
        (then
          (if (i32.eqz (local.get $first)) (then (local.set $first (local.get $ch))))
          (if (i32.gt_s (local.get $dir) (i32.const 0))
            (then
              (if (local.get $seen) (then (return (local.get $ch))))
              (if (i32.eq (local.get $ch) (local.get $focus)) (then (local.set $seen (i32.const 1)))))
            (else
              (if (i32.eq (local.get $ch) (local.get $focus))
                (then
                  (if (local.get $prev)
                    (then (return (local.get $prev))))
                  (local.set $seen (i32.const 1))))
              (local.set $prev (local.get $ch))))
          (local.set $last (local.get $ch))))
      (local.set $slot (i32.add (local.get $slot) (i32.const 1)))
      (br $scan)))
    (if (i32.gt_s (local.get $dir) (i32.const 0))
      (then (return (select (local.get $first) (local.get $last) (local.get $first)))))
    (select (local.get $last) (local.get $first) (local.get $last)))

  ;; Child #idx of a dialog in creation order, or 0 past the end. Arrow-key
  ;; traversal needs to look both ways from the focused control and to know
  ;; where the enclosing WS_GROUP run starts and ends, and a one-directional
  ;; slot walk cannot answer that; indexing can, and dialogs hold few enough
  ;; children that rescanning per step costs nothing.
  (func $dlg_child_at (param $dlg i32) (param $idx i32) (result i32)
    (local $slot i32) (local $i i32)
    (block $done (loop $scan
      (local.set $slot (call $wnd_next_child_slot (local.get $dlg) (local.get $slot)))
      (br_if $done (i32.lt_s (local.get $slot) (i32.const 0)))
      (if (i32.eq (local.get $i) (local.get $idx))
        (then (return (call $wnd_slot_hwnd (local.get $slot)))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (local.set $slot (i32.add (local.get $slot) (i32.const 1)))
      (br $scan)))
    (i32.const 0))

  (func $dlg_child_count (param $dlg i32) (result i32)
    (local $slot i32) (local $i i32)
    (block $done (loop $scan
      (local.set $slot (call $wnd_next_child_slot (local.get $dlg) (local.get $slot)))
      (br_if $done (i32.lt_s (local.get $slot) (i32.const 0)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (local.set $slot (i32.add (local.get $slot) (i32.const 1)))
      (br $scan)))
    (local.get $i))

  ;; GetNextDlgGroupItem: the arrow-key walk. Unlike the Tab walk this ignores
  ;; WS_TABSTOP entirely and stays inside one WS_GROUP run -- the run that
  ;; begins at the nearest control at or before the focused one carrying
  ;; WS_GROUP, and ends before the next one that does. A dialog whose template
  ;; sets WS_GROUP nowhere is therefore one group, which is exactly Diablo's
  ;; menus: its five ownerdrawn buttons are the only enabled children, so
  ;; skipping disabled and invisible controls leaves the arrow keys cycling
  ;; through the menu items and nothing else.
  (func $dialog_next_group_item (param $dlg i32) (param $focus i32) (param $dir i32) (result i32)
    (local $n i32) (local $i i32) (local $fi i32)
    (local $start i32) (local $end i32) (local $ch i32) (local $style i32)
    (local $steps i32)
    (local.set $n (call $dlg_child_count (local.get $dlg)))
    (if (i32.eqz (local.get $n)) (then (return (i32.const 0))))
    ;; Index of the focused child; an unrelated focus starts the walk at 0.
    (local.set $fi (i32.const -1))
    (block $found (loop $scan
      (br_if $found (i32.ge_s (local.get $i) (local.get $n)))
      (if (i32.eq (call $dlg_child_at (local.get $dlg) (local.get $i)) (local.get $focus))
        (then (local.set $fi (local.get $i)) (br $found)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (if (i32.lt_s (local.get $fi) (i32.const 0)) (then (local.set $fi (i32.const 0))))
    ;; Group bounds around $fi.
    (local.set $start (i32.const 0))
    (local.set $i (local.get $fi))
    (block $done_back (loop $back
      (br_if $done_back (i32.lt_s (local.get $i) (i32.const 0)))
      (if (i32.and
            (call $wnd_get_style (call $dlg_child_at (local.get $dlg) (local.get $i)))
            (i32.const 0x00020000))  ;; WS_GROUP
        (then (local.set $start (local.get $i)) (br $done_back)))
      (local.set $i (i32.sub (local.get $i) (i32.const 1)))
      (br $back)))
    (local.set $end (i32.sub (local.get $n) (i32.const 1)))
    (local.set $i (i32.add (local.get $fi) (i32.const 1)))
    (block $done_fwd (loop $fwd
      (br_if $done_fwd (i32.gt_s (local.get $i) (local.get $end)))
      (if (i32.and
            (call $wnd_get_style (call $dlg_child_at (local.get $dlg) (local.get $i)))
            (i32.const 0x00020000))
        (then (local.set $end (i32.sub (local.get $i) (i32.const 1))) (br $done_fwd)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $fwd)))
    ;; Step within [start, end], wrapping, until a control that can take the
    ;; focus turns up. Bounded by the group size so a group of only disabled
    ;; controls returns the focus unchanged instead of spinning.
    (local.set $i (local.get $fi))
    (block $give_up (loop $step
      (br_if $give_up (i32.gt_s (local.get $steps)
                                (i32.sub (local.get $end) (local.get $start))))
      (local.set $steps (i32.add (local.get $steps) (i32.const 1)))
      (local.set $i (i32.add (local.get $i)
        (select (i32.const 1) (i32.const -1) (i32.gt_s (local.get $dir) (i32.const 0)))))
      (if (i32.gt_s (local.get $i) (local.get $end)) (then (local.set $i (local.get $start))))
      (if (i32.lt_s (local.get $i) (local.get $start)) (then (local.set $i (local.get $end))))
      (local.set $ch (call $dlg_child_at (local.get $dlg) (local.get $i)))
      (br_if $give_up (i32.eqz (local.get $ch)))
      (local.set $style (call $wnd_get_style (local.get $ch)))
      (if (i32.and
            (i32.ne (call $wnd_is_effectively_visible (local.get $ch)) (i32.const 0))
            (i32.eqz (i32.and (local.get $style)
                       (i32.shl (i32.const 1) (i32.const 27)))))  ;; !WS_DISABLED
        (then (return (local.get $ch))))
      (br $step)))
    (local.get $focus))

  ;; The WM_COMMAND a dialog keystroke produces (IDCANCEL on Esc, the default
  ;; or focused button on Enter/Space). For the dialog that owns the running
  ;; modal pump it is posted: the pump (CACA0004) then enters the DLGPROC on
  ;; its own continuation stack, where it may run for as long as it likes, as
  ;; IsDialogMessage does inside the real modal loop. A synchronous send from
  ;; here is a nested $run that $wnd_send_message gives up on after 64
  ;; rounds; the Alien vs Predator demo's RAR self-extractor unpacks its whole
  ;; archive inside the OK handler and was cut off a third of the way in.
  ;; Other dialogs (modeless, or not yet pumping) keep the synchronous send.
  (func $dialog_key_command (param $dlg i32) (param $id i32) (param $ctl i32)
    (if (i32.and (i32.eq (local.get $dlg) (global.get $dlg_pump_hwnd))
                 (i32.eqz (global.get $code16)))
      (then
        (if (call $post_queue_push (local.get $dlg) (i32.const 0x0111)
              (local.get $id) (local.get $ctl))
          (then (return)))))
    (drop (call $wnd_send_message (local.get $dlg) (i32.const 0x0111)
      (local.get $id) (local.get $ctl))))

  (func $dialog_handle_key (param $dlg i32) (param $vk i32) (param $shift i32) (result i32)
    (local $focus i32) (local $target i32) (local $id i32) (local $style i32)
    (if (i32.eqz (local.get $dlg)) (then (return (i32.const 0))))
    (local.set $focus (global.get $focus_hwnd))
    ;; Esc: IDCANCEL
    (if (i32.eq (local.get $vk) (i32.const 27))
      (then
        (call $dialog_key_command (local.get $dlg) (i32.const 2) (i32.const 0))
        (return (i32.const 1))))
    ;; Tab / Shift+Tab: next/previous visible tabstop.
    (if (i32.eq (local.get $vk) (i32.const 9))
      (then
        (local.set $target (call $dialog_next_tabstop
          (local.get $dlg) (local.get $focus)
          (select (i32.const -1) (i32.const 1) (local.get $shift))))
        (if (local.get $target)
          (then
            (call $set_focus (local.get $target))
            (return (i32.const 1))))))
    ;; Enter: current/default push button.
    (if (i32.eq (local.get $vk) (i32.const 13))
      (then
        (local.set $target (call $dialog_first_default_button (local.get $dlg)))
        (if (i32.eqz (local.get $target))
          (then (local.set $target (call $ctrl_find_by_id (local.get $dlg) (i32.const 1)))))
        (if (local.get $target)
          (then
            (local.set $id (call $ctrl_table_get_id (local.get $target)))
            (call $dialog_key_command (local.get $dlg) (local.get $id) (local.get $target))
            (return (i32.const 1))))))
    ;; Space: click focused button.
    (if (i32.eq (local.get $vk) (i32.const 32))
      (then
        (if (i32.and
              (i32.ne (local.get $focus) (i32.const 0))
              (i32.eq (call $ctrl_table_get_class (local.get $focus)) (i32.const 1)))
          (then
            (local.set $id (call $ctrl_table_get_id (local.get $focus)))
            (call $dialog_key_command (local.get $dlg) (local.get $id) (local.get $focus))
            (return (i32.const 1))))))
    (i32.const 0))

  (func $wnd_first_visible_control_class (param $cls i32) (result i32)
    (local $i i32) (local $hwnd i32)
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (global.get $MAX_WINDOWS)))
      (local.set $hwnd (i32.load (call $wnd_record_addr (local.get $i))))
      (if (i32.and
            (i32.and
              (i32.ne (local.get $hwnd) (i32.const 0))
              (i32.eq (call $ctrl_table_get_class (local.get $hwnd)) (local.get $cls)))
            (i32.ne (call $wnd_is_effectively_visible (local.get $hwnd)) (i32.const 0)))
        (then (return (local.get $hwnd))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (i32.const 0))

  (func $edit_command_target (result i32)
    (local $target i32)
    (if (i32.and
          (i32.ne (global.get $focus_hwnd) (i32.const 0))
          (i32.eq (call $ctrl_table_get_class (global.get $focus_hwnd)) (i32.const 2)))
      (then (return (global.get $focus_hwnd))))
    (local.set $target (call $wnd_first_visible_control_class (i32.const 2)))
    (if (local.get $target) (then (call $set_focus (local.get $target))))
    (local.get $target))

  ;; WordPad's color toolbar builds a temporary owner-draw popup with command
  ;; ids 0x800e..0x801e. TrackPopupMenu is currently asynchronous in this
  ;; emulator, so WordPad destroys that temporary MFC menu state immediately
  ;; after opening it. Keep the user-visible behavior by applying the selected
  ;; color directly to the WordPad RichEdit child.
  (func $wordpad_colorref_for_index (param $idx i32) (result i32)
    (local $k i32) (local $c i32)
    (if (i32.lt_u (local.get $idx) (i32.const 8))
      (then
        (local.set $c (i32.const 0))
        (if (i32.and (local.get $idx) (i32.const 1))
          (then (local.set $c (i32.or (local.get $c) (i32.const 0x00000080)))))
        (if (i32.and (local.get $idx) (i32.const 2))
          (then (local.set $c (i32.or (local.get $c) (i32.const 0x00008000)))))
        (if (i32.and (local.get $idx) (i32.const 4))
          (then (local.set $c (i32.or (local.get $c) (i32.const 0x00800000)))))
        (return (local.get $c))))
    (if (i32.eq (local.get $idx) (i32.const 8))
      (then (return (i32.const 0x00C0C0C0))))
    (local.set $k (i32.sub (local.get $idx) (i32.const 8)))
    (local.set $c (i32.const 0))
    (if (i32.and (local.get $k) (i32.const 1))
      (then (local.set $c (i32.or (local.get $c) (i32.const 0x000000FF)))))
    (if (i32.and (local.get $k) (i32.const 2))
      (then (local.set $c (i32.or (local.get $c) (i32.const 0x0000FF00)))))
    (if (i32.and (local.get $k) (i32.const 4))
      (then (local.set $c (i32.or (local.get $c) (i32.const 0x00FF0000)))))
    (local.get $c))

  (func $wordpad_richedit_target (result i32)
    (local $top i32) (local $target i32)
    (if (i32.and
          (i32.ne (global.get $focus_hwnd) (i32.const 0))
          (i32.eq (call $ctrl_table_get_id (global.get $focus_hwnd)) (i32.const 0xE900)))
      (then (return (global.get $focus_hwnd))))
    (local.set $top (call $menu_open_hwnd_get))
    (if (i32.eqz (local.get $top))
      (then
        (if (global.get $focus_hwnd)
          (then (local.set $top (call $wnd_top_level (global.get $focus_hwnd)))))))
    (if (local.get $top)
      (then
        (local.set $target (call $ctrl_find_by_id (local.get $top) (i32.const 0xE900)))
        (if (local.get $target) (then (return (local.get $target))))))
    (i32.const 0))

  (func $native_text_logical_to_string_index
        (param $buf_g i32) (param $text_len i32) (param $logical_pos i32)
        (result i32)
    (local $i i32) (local $logical i32)
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (local.get $text_len)))
      (br_if $done (i32.ge_u (local.get $logical) (local.get $logical_pos)))
      ;; Native RichEdit selection offsets count CRLF as one logical character;
      ;; WM_GETTEXT returns CRLF as two bytes. Match the renderer native-text
      ;; bridge so menu Copy/Cut handles multiline text sensibly.
      (if (i32.and
            (i32.eq
              (call $gl8 (i32.add (local.get $buf_g) (local.get $i)))
              (i32.const 13))
            (i32.and
              (i32.lt_u (i32.add (local.get $i) (i32.const 1)) (local.get $text_len))
              (i32.eq
                (call $gl8 (i32.add
                  (local.get $buf_g)
                  (i32.add (local.get $i) (i32.const 1))))
                (i32.const 10))))
        (then (local.set $i (i32.add (local.get $i) (i32.const 2))))
        (else (local.set $i (i32.add (local.get $i) (i32.const 1)))))
      (local.set $logical (i32.add (local.get $logical) (i32.const 1)))
      (br $scan)))
    (local.get $i))

  (func $clipboard_hex_nibble_ascii (param $n i32) (result i32)
    (if (result i32) (i32.lt_u (local.get $n) (i32.const 10))
      (then (i32.add (local.get $n) (i32.const 48)))
      (else (i32.add (local.get $n) (i32.const 87)))))

  (func $clipboard_rtf_name_char (param $i i32) (result i32)
    (local $ch i32)
    (if (i32.eq (local.get $i) (i32.const 0)) (then (local.set $ch (i32.const 82))))  ;; R
    (if (i32.eq (local.get $i) (i32.const 1)) (then (local.set $ch (i32.const 105)))) ;; i
    (if (i32.eq (local.get $i) (i32.const 2)) (then (local.set $ch (i32.const 99))))  ;; c
    (if (i32.eq (local.get $i) (i32.const 3)) (then (local.set $ch (i32.const 104)))) ;; h
    (if (i32.eq (local.get $i) (i32.const 4)) (then (local.set $ch (i32.const 32))))  ;; space
    (if (i32.eq (local.get $i) (i32.const 5)) (then (local.set $ch (i32.const 84))))  ;; T
    (if (i32.eq (local.get $i) (i32.const 6)) (then (local.set $ch (i32.const 101)))) ;; e
    (if (i32.eq (local.get $i) (i32.const 7)) (then (local.set $ch (i32.const 120)))) ;; x
    (if (i32.eq (local.get $i) (i32.const 8)) (then (local.set $ch (i32.const 116)))) ;; t
    (if (i32.eq (local.get $i) (i32.const 9)) (then (local.set $ch (i32.const 32))))  ;; space
    (if (i32.eq (local.get $i) (i32.const 10)) (then (local.set $ch (i32.const 70)))) ;; F
    (if (i32.eq (local.get $i) (i32.const 11)) (then (local.set $ch (i32.const 111)))) ;; o
    (if (i32.eq (local.get $i) (i32.const 12)) (then (local.set $ch (i32.const 114)))) ;; r
    (if (i32.eq (local.get $i) (i32.const 13)) (then (local.set $ch (i32.const 109)))) ;; m
    (if (i32.eq (local.get $i) (i32.const 14)) (then (local.set $ch (i32.const 97))))  ;; a
    (if (i32.eq (local.get $i) (i32.const 15)) (then (local.set $ch (i32.const 116)))) ;; t
    (local.get $ch))

  (func $guest_str_is_rich_text_format_a (param $gp i32) (result i32)
    (local $i i32)
    (if (i32.eqz (local.get $gp)) (then (return (i32.const 0))))
    (block $done (loop $scan
      (if (i32.ge_u (local.get $i) (i32.const 16))
        (then
          (return
            (if (result i32)
              (i32.eqz (call $gl8 (i32.add (local.get $gp) (local.get $i))))
              (then (i32.const 1))
              (else (i32.const 0))))))
      (if (i32.ne
            (call $tolower (call $gl8 (i32.add (local.get $gp) (local.get $i))))
            (call $tolower (call $clipboard_rtf_name_char (local.get $i))))
        (then (return (i32.const 0))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (i32.const 0))

  (func $guest_str_is_rich_text_format_w (param $gp i32) (result i32)
    (local $i i32)
    (if (i32.eqz (local.get $gp)) (then (return (i32.const 0))))
    (block $done (loop $scan
      (if (i32.ge_u (local.get $i) (i32.const 16))
        (then
          (return
            (if (result i32)
              (i32.eqz (call $gl16 (i32.add (local.get $gp) (i32.shl (local.get $i) (i32.const 1)))))
              (then (i32.const 1))
              (else (i32.const 0))))))
      (if (i32.ne
            (call $gl16 (i32.add (local.get $gp) (i32.shl (local.get $i) (i32.const 1))))
            (call $clipboard_rtf_name_char (local.get $i)))
        (then (return (i32.const 0))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (i32.const 0))

  ;; The one writer of the process-wide format counter: returns the value
  ;; before adding $n. Registered ids are 0xC000 + the counter after the add.
  ;; Guest threads share it (S12 policy rmw: one atomic add).
  (func $clipboard_fmt_counter_fetch_add (param $n i32) (result i32)
    (i32.atomic.rmw.add (global.get $CLIPBOARD_STATE) (local.get $n)))

  (func $clipfmt_next_id (result i32)
    (i32.add (i32.const 0xC001) (call $clipboard_fmt_counter_fetch_add (i32.const 1))))

  (func $clipboard_get_rtf_format_id (result i32)
    (if (i32.eqz (i32.atomic.load offset=4 (global.get $CLIPBOARD_STATE)))
      (then
        ;; Two threads may race here; the first id published wins (the
        ;; loser's id is simply never handed out).
        (drop (i32.atomic.rmw.cmpxchg offset=4 (global.get $CLIPBOARD_STATE)
          (i32.const 0) (call $clipfmt_next_id)))))
    (i32.atomic.load offset=4 (global.get $CLIPBOARD_STATE)))

  ;; Intern one ANSI format name. Names are compared case-insensitively, as
  ;; RegisterClipboardFormat documents, and the id is stable for the life of the
  ;; process — registering is idempotent, there is no unregister.
  (func $clipfmt_intern (param $name_g i32) (result i32)
    (local $i i32) (local $e i32) (local $copy i32) (local $id i32)
    (if (i32.eqz (local.get $name_g)) (then (return (i32.const 0))))
    (if (i32.eqz (call $gl8 (local.get $name_g))) (then (return (i32.const 0))))
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (global.get $CLIPFORMAT_SLOTS)))
      (local.set $e (i32.add (global.get $CLIPFORMAT_TABLE)
        (i32.mul (local.get $i) (i32.const 8))))
      (if (i32.eqz (i32.load (local.get $e))) (then (br $done)))
      (if (i32.eqz (call $guest_stricmp (i32.load (local.get $e)) (local.get $name_g)))
        (then (return (i32.load offset=4 (local.get $e)))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    ;; Out of slots: still hand back a usable, unique id rather than failing the
    ;; call. It cannot be shared with a later registration of the same name, but
    ;; a zero return means "invalid format" and would be worse.
    (if (i32.ge_u (local.get $i) (global.get $CLIPFORMAT_SLOTS))
      (then (return (call $clipfmt_next_id))))
    (local.set $copy (call $guest_strdup (local.get $name_g)))
    (if (i32.eqz (local.get $copy)) (then (return (i32.const 0))))
    (local.set $id (call $clipfmt_next_id))
    (i32.store (local.get $e) (local.get $copy))
    (i32.store offset=4 (local.get $e) (local.get $id))
    (local.get $id))

  ;; The name of a registered format, or 0. GetClipboardFormatName reads this.
  (func $clipfmt_name_of (param $id i32) (result i32)
    (local $i i32) (local $e i32)
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (global.get $CLIPFORMAT_SLOTS)))
      (local.set $e (i32.add (global.get $CLIPFORMAT_TABLE)
        (i32.mul (local.get $i) (i32.const 8))))
      (if (i32.eqz (i32.load (local.get $e))) (then (br $done)))
      (if (i32.eq (i32.load offset=4 (local.get $e)) (local.get $id))
        (then (return (i32.load (local.get $e)))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (i32.const 0))

  (func $clipboard_register_format (param $name_g i32) (param $wide i32) (result i32)
    (local $ansi_g i32) (local $id i32)
    (if (i32.eqz (local.get $name_g)) (then (return (i32.const 0))))
    (if (local.get $wide)
      (then
        (local.set $ansi_g (call $clipfmt_wide_to_ansi (local.get $name_g)))
        (if (i32.eqz (local.get $ansi_g)) (then (return (i32.const 0)))))
      (else (local.set $ansi_g (local.get $name_g))))
    (local.set $id (call $clipfmt_intern (local.get $ansi_g)))
    ;; The RTF payload has its own storage and its own id global; keep that
    ;; global pointing at the interned value so both agree.
    (if (i32.and (i32.ne (local.get $id) (i32.const 0))
                 (call $guest_str_is_rich_text_format_a (local.get $ansi_g)))
      (then (i32.atomic.store offset=4 (global.get $CLIPBOARD_STATE) (local.get $id))))
    (if (local.get $wide) (then (call $heap_free (local.get $ansi_g))))
    (local.get $id))

  (func $clipboard_register_format_a (param $name_g i32) (result i32)
    (call $clipboard_register_format (local.get $name_g) (i32.const 0)))

  (func $clipboard_register_format_w (param $name_g i32) (result i32)
    (call $clipboard_register_format (local.get $name_g) (i32.const 1)))

  ;; NUL-terminated UTF-16 to a freshly allocated ANSI copy. Format names are
  ;; ASCII in every app we have met; a character above 0xFF becomes '?'.
  (func $clipfmt_wide_to_ansi (param $src i32) (result i32)
    (local $len i32) (local $dst i32) (local $i i32) (local $ch i32)
    (block $count (loop $scan
      (br_if $count (i32.eqz (call $gl16
        (i32.add (local.get $src) (i32.shl (local.get $len) (i32.const 1))))))
      (local.set $len (i32.add (local.get $len) (i32.const 1)))
      (br $scan)))
    (local.set $dst (call $heap_alloc (i32.add (local.get $len) (i32.const 1))))
    (if (i32.eqz (local.get $dst)) (then (return (i32.const 0))))
    (block $done (loop $copy
      (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
      (local.set $ch (call $gl16
        (i32.add (local.get $src) (i32.shl (local.get $i) (i32.const 1)))))
      (if (i32.gt_u (local.get $ch) (i32.const 0xFF))
        (then (local.set $ch (i32.const 63))))
      (call $gs8 (i32.add (local.get $dst) (local.get $i)) (local.get $ch))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $copy)))
    (call $gs8 (i32.add (local.get $dst) (local.get $len)) (i32.const 0))
    (local.get $dst))

  (func $clipboard_clear_rtf_data
    (global.set $clipboard_rtf_present (i32.const 0)) (global.set $clipboard_rtf_len (i32.const 0))
    (if (global.get $clipboard_rtf_ptr)
      (then (call $gs8 (global.get $clipboard_rtf_ptr) (i32.const 0)))))

  (func $clipboard_clear_binary_data
    ;; RichEdit static objects can retain a CF_DIB HGLOBAL after the clipboard
    ;; changes. Keep binary snapshots alive for the WASM instance lifetime;
    ;; otherwise a later Copy/EmptyClipboard turns an existing inline image's
    ;; presentation into a dangling heap pointer. Instance teardown reclaims
    ;; the small bounded snapshots together with the rest of linear memory.
    (global.set $clipboard_binary_format (i32.const 0))
    (global.set $clipboard_binary_ptr (i32.const 0))
    (global.set $clipboard_binary_len (i32.const 0)))

  (func $clipboard_clear_all_data
    (global.set $clipboard_text_present (i32.const 0)) (global.set $clipboard_len (i32.const 0))
    (if (global.get $clipboard_ptr)
      (then (call $gs8 (global.get $clipboard_ptr) (i32.const 0))))
    (call $clipboard_clear_rtf_data)
    (call $clipboard_clear_binary_data)
    (call $ole_clipboard_release_owner)
    (call $richedit_clipboard_clear_format))

  (func $clipboard_store_binary_data (param $fmt i32) (param $src_g i32) (result i32)
    (local $size i32) (local $dst i32)
    (if (i32.or (i32.eqz (local.get $fmt)) (i32.eqz (local.get $src_g)))
      (then (return (i32.const 0))))
    (local.set $size (call $heap_payload_size_unchecked (local.get $src_g)))
    (local.set $dst (call $heap_alloc (local.get $size)))
    (if (i32.eqz (local.get $dst)) (then (return (i32.const 0))))
    (memory.copy (call $g2w (local.get $dst)) (call $g2w (local.get $src_g)) (local.get $size))
    ;; GetClipboardData exposes this snapshot as an HGLOBAL. GlobalLock/Size
    ;; validate provenance even though our global handles are direct pointers.
    (call $heap_global_mark (local.get $dst))
    (global.set $clipboard_binary_format (local.get $fmt))
    (global.set $clipboard_binary_ptr (local.get $dst))
    (global.set $clipboard_binary_len (local.get $size))
    (local.get $dst))

  (func $clipboard_store_rtf_data (param $src_g i32) (result i32)
    (local $copy i32) (local $len i32)
    (if (i32.eqz (local.get $src_g)) (then (return (i32.const 0))))
    ;; The owning helper sizes the complete string and copies through guest
    ;; translation, including non-affine sparse pages. Duplicate before freeing:
    ;; src may be the current clipboard buffer (or a suffix of it).
    (local.set $copy (call $guest_strdup (local.get $src_g)))
    (if (i32.eqz (local.get $copy)) (then (return (i32.const 0))))
    ;; The new heap allocation is contiguous; scan our owned copy, not caller
    ;; memory through a single translation or guest_strlen's 64-KiB cap.
    (local.set $len (call $strlen (call $g2w (local.get $copy))))
    (if (global.get $clipboard_rtf_ptr)
      (then (call $heap_free (global.get $clipboard_rtf_ptr))))
    (global.set $clipboard_rtf_ptr (local.get $copy))
    (global.set $clipboard_rtf_cap (i32.add (local.get $len) (i32.const 1)))
    (drop (call $clipboard_get_rtf_format_id))
    (global.set $clipboard_rtf_present (i32.const 1)) (global.set $clipboard_rtf_len (local.get $len))
    (local.get $copy))

  (func $clipboard_rtf_append_byte
        (param $dst_w i32) (param $pos i32) (param $ch i32) (result i32)
    (i32.store8 (i32.add (local.get $dst_w) (local.get $pos)) (local.get $ch))
    (i32.add (local.get $pos) (i32.const 1)))

  (func $clipboard_build_basic_rtf_from_text_clipboard
    (local $need i32) (local $cap i32) (local $dst_w i32)
    (local $pos i32) (local $i i32) (local $ch i32) (local $next i32)
    (if (i32.or (i32.eqz (global.get $clipboard_ptr)) (i32.eqz (global.get $clipboard_text_present)))
      (then (call $clipboard_clear_rtf_data) (return)))
    (local.set $need
      (i32.add (i32.mul (global.get $clipboard_len) (i32.const 5)) (i32.const 64)))
    (if (i32.gt_u (local.get $need) (global.get $clipboard_rtf_cap))
      (then
        (if (global.get $clipboard_rtf_ptr)
          (then
            (call $heap_free (global.get $clipboard_rtf_ptr))
            (global.set $clipboard_rtf_present (i32.const 0))
            (global.set $clipboard_rtf_ptr (i32.const 0))))
        (local.set $cap
          (i32.and (i32.add (local.get $need) (i32.const 63)) (i32.const -64)))
        (global.set $clipboard_rtf_ptr (call $heap_alloc (local.get $cap)))
        (global.set $clipboard_rtf_cap (local.get $cap))))
    (if (i32.eqz (global.get $clipboard_rtf_ptr))
      (then (global.set $clipboard_rtf_present (i32.const 0)) (global.set $clipboard_rtf_len (i32.const 0)) (return)))
    (drop (call $clipboard_get_rtf_format_id))
    (local.set $dst_w (call $g2w (global.get $clipboard_rtf_ptr)))
    ;; "{\\rtf1\\ansi "
    (local.set $pos (call $clipboard_rtf_append_byte (local.get $dst_w) (local.get $pos) (i32.const 123)))
    (local.set $pos (call $clipboard_rtf_append_byte (local.get $dst_w) (local.get $pos) (i32.const 92)))
    (local.set $pos (call $clipboard_rtf_append_byte (local.get $dst_w) (local.get $pos) (i32.const 114)))
    (local.set $pos (call $clipboard_rtf_append_byte (local.get $dst_w) (local.get $pos) (i32.const 116)))
    (local.set $pos (call $clipboard_rtf_append_byte (local.get $dst_w) (local.get $pos) (i32.const 102)))
    (local.set $pos (call $clipboard_rtf_append_byte (local.get $dst_w) (local.get $pos) (i32.const 49)))
    (local.set $pos (call $clipboard_rtf_append_byte (local.get $dst_w) (local.get $pos) (i32.const 92)))
    (local.set $pos (call $clipboard_rtf_append_byte (local.get $dst_w) (local.get $pos) (i32.const 97)))
    (local.set $pos (call $clipboard_rtf_append_byte (local.get $dst_w) (local.get $pos) (i32.const 110)))
    (local.set $pos (call $clipboard_rtf_append_byte (local.get $dst_w) (local.get $pos) (i32.const 115)))
    (local.set $pos (call $clipboard_rtf_append_byte (local.get $dst_w) (local.get $pos) (i32.const 105)))
    (local.set $pos (call $clipboard_rtf_append_byte (local.get $dst_w) (local.get $pos) (i32.const 32)))
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (global.get $clipboard_len)))
      (local.set $ch (call $gl8 (i32.add (global.get $clipboard_ptr) (local.get $i))))
      (if (i32.eq (local.get $ch) (i32.const 13))
        (then
          (local.set $next (i32.const 0))
          (if (i32.lt_u (i32.add (local.get $i) (i32.const 1)) (global.get $clipboard_len))
            (then
              (local.set $next
                (call $gl8 (i32.add
                  (global.get $clipboard_ptr)
                  (i32.add (local.get $i) (i32.const 1)))))))
          (local.set $pos (call $clipboard_rtf_append_byte (local.get $dst_w) (local.get $pos) (i32.const 92)))
          (local.set $pos (call $clipboard_rtf_append_byte (local.get $dst_w) (local.get $pos) (i32.const 112)))
          (local.set $pos (call $clipboard_rtf_append_byte (local.get $dst_w) (local.get $pos) (i32.const 97)))
          (local.set $pos (call $clipboard_rtf_append_byte (local.get $dst_w) (local.get $pos) (i32.const 114)))
          (local.set $pos (call $clipboard_rtf_append_byte (local.get $dst_w) (local.get $pos) (i32.const 32)))
          (local.set $i
            (i32.add (local.get $i)
              (select (i32.const 2) (i32.const 1) (i32.eq (local.get $next) (i32.const 10)))))
          (br $scan)))
      (if (i32.eq (local.get $ch) (i32.const 10))
        (then
          (local.set $pos (call $clipboard_rtf_append_byte (local.get $dst_w) (local.get $pos) (i32.const 92)))
          (local.set $pos (call $clipboard_rtf_append_byte (local.get $dst_w) (local.get $pos) (i32.const 112)))
          (local.set $pos (call $clipboard_rtf_append_byte (local.get $dst_w) (local.get $pos) (i32.const 97)))
          (local.set $pos (call $clipboard_rtf_append_byte (local.get $dst_w) (local.get $pos) (i32.const 114)))
          (local.set $pos (call $clipboard_rtf_append_byte (local.get $dst_w) (local.get $pos) (i32.const 32)))
          (local.set $i (i32.add (local.get $i) (i32.const 1)))
          (br $scan)))
      (if (i32.or
            (i32.eq (local.get $ch) (i32.const 92))
            (i32.or
              (i32.eq (local.get $ch) (i32.const 123))
              (i32.eq (local.get $ch) (i32.const 125))))
        (then
          (local.set $pos (call $clipboard_rtf_append_byte (local.get $dst_w) (local.get $pos) (i32.const 92)))
          (local.set $pos (call $clipboard_rtf_append_byte (local.get $dst_w) (local.get $pos) (local.get $ch))))
        (else
          (if (i32.ge_u (local.get $ch) (i32.const 128))
            (then
              (local.set $pos (call $clipboard_rtf_append_byte (local.get $dst_w) (local.get $pos) (i32.const 92)))
              (local.set $pos (call $clipboard_rtf_append_byte (local.get $dst_w) (local.get $pos) (i32.const 39)))
              (local.set $pos
                (call $clipboard_rtf_append_byte
                  (local.get $dst_w) (local.get $pos)
                  (call $clipboard_hex_nibble_ascii (i32.shr_u (local.get $ch) (i32.const 4)))))
              (local.set $pos
                (call $clipboard_rtf_append_byte
                  (local.get $dst_w) (local.get $pos)
                  (call $clipboard_hex_nibble_ascii (i32.and (local.get $ch) (i32.const 15))))))
            (else
              (local.set $pos (call $clipboard_rtf_append_byte (local.get $dst_w) (local.get $pos) (local.get $ch)))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (local.set $pos (call $clipboard_rtf_append_byte (local.get $dst_w) (local.get $pos) (i32.const 125)))
    (i32.store8 (i32.add (local.get $dst_w) (local.get $pos)) (i32.const 0))
    (global.set $clipboard_rtf_present (i32.const 1)) (global.set $clipboard_rtf_len (local.get $pos)))

  (func $clipboard_count_formats (result i32)
    (local $n i32)
    (if (i32.ne (global.get $clipboard_text_present) (i32.const 0))
      (then (local.set $n (i32.add (local.get $n) (i32.const 1)))))
    (if (i32.ne (global.get $clipboard_rtf_present) (i32.const 0))
      (then (local.set $n (i32.add (local.get $n) (i32.const 1)))))
    (if (i32.and
          (i32.ne (global.get $clipboard_binary_format) (i32.const 0))
          (i32.ne (global.get $clipboard_binary_ptr) (i32.const 0)))
      (then (local.set $n (i32.add (local.get $n) (i32.const 1)))))
    ;; A data object left by OleSetClipboard is clipboard content too. Real GDI
    ;; publishes that object's formats on the clipboard with delayed rendering,
    ;; so they count; we do not enumerate its FORMATETCs, and one is enough for
    ;; what this number is asked for — every caller so far uses it as "is the
    ;; clipboard empty". WordPad gates both Paste and Paste Special on it, and
    ;; RichEdit's Copy publishes nothing else, so returning zero here disabled
    ;; pasting into the app that had just copied.
    (if (i32.ne (global.get $clipboard_ole_data_object) (i32.const 0))
      (then (local.set $n (i32.add (local.get $n) (i32.const 1)))))
    (local.get $n))

  (func $clipboard_is_format_available (param $fmt i32) (result i32)
    (if (i32.and
          (i32.or (i32.eq (local.get $fmt) (i32.const 1))  ;; CF_TEXT
                  (i32.eq (local.get $fmt) (i32.const 7))) ;; CF_OEMTEXT
          (i32.ne (global.get $clipboard_text_present) (i32.const 0)))
      (then (return (i32.const 1))))
    (if (i32.and
          (i32.eq (local.get $fmt) (global.get $clipboard_binary_format))
          (i32.ne (global.get $clipboard_binary_ptr) (i32.const 0)))
      (then (return (i32.const 1))))
    (if (i32.and
          (i32.ne (i32.atomic.load offset=4 (global.get $CLIPBOARD_STATE)) (i32.const 0))
          (i32.and
            (i32.eq (local.get $fmt) (i32.atomic.load offset=4 (global.get $CLIPBOARD_STATE)))
            (i32.ne (global.get $clipboard_rtf_present) (i32.const 0))))
      (then (return (i32.const 1))))
    (i32.const 0))

  (func $clipboard_get_data_handle (param $fmt i32) (result i32)
    ;; Text producers include SetClipboardData, native Edit/RichEdit copy and
    ;; RTF synthesis. Publish their owned heap buffers as Global allocations
    ;; here, so every returned HGLOBAL supports GlobalLock/GlobalSize without
    ;; duplicating provenance maintenance in each producer or growth path.
    (if (i32.and
          (i32.or (i32.eq (local.get $fmt) (i32.const 1))  ;; CF_TEXT
                  (i32.eq (local.get $fmt) (i32.const 7))) ;; CF_OEMTEXT
          (i32.ne (global.get $clipboard_text_present) (i32.const 0)))
      (then
        (call $heap_global_mark (global.get $clipboard_ptr))
        (return (global.get $clipboard_ptr))))
    (if (i32.and
          (i32.ne (i32.atomic.load offset=4 (global.get $CLIPBOARD_STATE)) (i32.const 0))
          (i32.and
            (i32.eq (local.get $fmt) (i32.atomic.load offset=4 (global.get $CLIPBOARD_STATE)))
            (i32.ne (global.get $clipboard_rtf_present) (i32.const 0))))
      (then
        (call $heap_global_mark (global.get $clipboard_rtf_ptr))
        (return (global.get $clipboard_rtf_ptr))))
    (if (i32.and
          (i32.eq (local.get $fmt) (global.get $clipboard_binary_format))
          (i32.ne (global.get $clipboard_binary_ptr) (i32.const 0)))
      (then (return (global.get $clipboard_binary_ptr))))
    (i32.const 0))

  (func $richedit_clipboard_clear_format
    (global.set $clipboard_richedit_cf_valid (i32.const 0))
    (global.set $clipboard_richedit_pf_valid (i32.const 0)))

  (func $richedit_clipboard_capture_format (param $hwnd i32)
    (local $cf_g i32) (local $cf_w i32)
    (local $pf_g i32) (local $pf_w i32)
    (call $richedit_clipboard_clear_format)
    ;; CHARFORMATA/CHARFORMAT2A prefix snapshot. Keep only app-useful basic
    ;; fields; do not replay offset/protected/link sentinels from EM_GETCHARFORMAT.
    (if (i32.eqz (global.get $clipboard_richedit_cf_ptr))
      (then
        (global.set $clipboard_richedit_cf_ptr
          (call $heap_alloc (i32.const 128)))))
    (local.set $cf_g (global.get $clipboard_richedit_cf_ptr))
    (if (local.get $cf_g)
      (then
        (local.set $cf_w (call $g2w (local.get $cf_g)))
        (call $zero_memory (local.get $cf_w) (i32.const 128))
        (i32.store (local.get $cf_w) (i32.const 60)) ;; CHARFORMATA cbSize
        (drop (call $wnd_send_message
          (local.get $hwnd) (i32.const 0x043A) (i32.const 1) (local.get $cf_g))) ;; EM_GETCHARFORMAT, SCF_SELECTION
        (call $richedit_patch_get_charformat_message
          (local.get $hwnd) (i32.const 0x043A) (local.get $cf_g))
        (i32.store offset=4 (local.get $cf_w)
          (i32.and (i32.load offset=4 (local.get $cf_w)) (i32.const 0xE0000007))) ;; CFM_SIZE|COLOR|FACE|B/I/U/S
        (if (i32.load offset=4 (local.get $cf_w))
          (then (global.set $clipboard_richedit_cf_valid (i32.const 1))))))
    ;; PARAFORMAT2A snapshot. Replay only the fields this bridge explicitly
    ;; supports so copied default/version-specific mask bits do not leak.
    (if (i32.eqz (global.get $clipboard_richedit_pf_ptr))
      (then
        (global.set $clipboard_richedit_pf_ptr
          (call $heap_alloc (i32.const 256)))))
    (local.set $pf_g (global.get $clipboard_richedit_pf_ptr))
    (if (local.get $pf_g)
      (then
        (local.set $pf_w (call $g2w (local.get $pf_g)))
        (call $zero_memory (local.get $pf_w) (i32.const 256))
        (i32.store (local.get $pf_w) (i32.const 188)) ;; PARAFORMAT2A cbSize
        (drop (call $wnd_send_message
          (local.get $hwnd) (i32.const 0x043D) (i32.const 0) (local.get $pf_g))) ;; EM_GETPARAFORMAT
        (call $richedit_patch_get_paraformat_message
          (local.get $hwnd) (i32.const 0x043D) (local.get $pf_g))
        (i32.store offset=4 (local.get $pf_w)
          (i32.and (i32.load offset=4 (local.get $pf_w)) (i32.const 0x0000003F))) ;; PFM_* basic fields
        (if (i32.load offset=4 (local.get $pf_w))
          (then (global.set $clipboard_richedit_pf_valid (i32.const 1))))))
  )

  (func $richedit_clipboard_apply_format_to_selection (param $hwnd i32)
    (if (global.get $clipboard_richedit_cf_valid)
      (then
        (call $richedit_note_charformat_message
          (local.get $hwnd) (i32.const 0x0444) (i32.const 1)
          (global.get $clipboard_richedit_cf_ptr)) ;; EM_SETCHARFORMAT
        (drop (call $wnd_send_message
          (local.get $hwnd) (i32.const 0x0444) (i32.const 1)
          (global.get $clipboard_richedit_cf_ptr))))) ;; SCF_SELECTION
    (if (global.get $clipboard_richedit_pf_valid)
      (then
        (call $richedit_note_paraformat_message
          (local.get $hwnd) (i32.const 0x0447)
          (global.get $clipboard_richedit_pf_ptr)) ;; EM_SETPARAFORMAT
        (drop (call $wnd_send_message
          (local.get $hwnd) (i32.const 0x0447) (i32.const 0)
          (global.get $clipboard_richedit_pf_ptr))))))

  ;; RichEdit's ANSI text surface flattens an inline object to one space. Its
  ;; UTF-16 selection surface retains the standard U+FFFC object replacement
  ;; character, allowing a real selected space to stay ordinary text.
  (func $wordpad_richedit_selection_is_object (param $hwnd i32) (result i32)
    (local $gt_g i32) (local $text_g i32) (local $n i32) (local $is_object i32)
    (local.set $gt_g (call $heap_alloc (i32.const 20)))
    (local.set $text_g (call $heap_alloc (i32.const 8)))
    (if (i32.or (i32.eqz (local.get $gt_g)) (i32.eqz (local.get $text_g)))
      (then
        (if (local.get $gt_g) (then (call $heap_free (local.get $gt_g))))
        (if (local.get $text_g) (then (call $heap_free (local.get $text_g))))
        (return (i32.const 0))))
    (call $zero_memory (call $g2w (local.get $gt_g)) (i32.const 20))
    (call $zero_memory (call $g2w (local.get $text_g)) (i32.const 8))
    (call $gs32 (local.get $gt_g) (i32.const 8)) ;; GETTEXTEX.cb, bytes
    (call $gs32 (i32.add (local.get $gt_g) (i32.const 4)) (i32.const 2)) ;; GT_SELECTION
    (call $gs32 (i32.add (local.get $gt_g) (i32.const 8)) (i32.const 1200)) ;; UTF-16LE
    (local.set $n
      (call $wnd_send_message
        (local.get $hwnd) (i32.const 0x045E) (local.get $gt_g) (local.get $text_g))) ;; EM_GETTEXTEX
    (local.set $is_object
      (i32.and
        (i32.eq (local.get $n) (i32.const 1))
        (i32.eq (call $gl16 (local.get $text_g)) (i32.const 0xFFFC))))
    (call $heap_free (local.get $gt_g))
    (call $heap_free (local.get $text_g))
    (local.get $is_object))

  (func $native_text_copy_selection_to_clipboard (param $hwnd i32) (result i32)
    (local $text_len i32) (local $cap i32) (local $text_g i32)
    (local $scratch_g i32) (local $lo i32) (local $hi i32) (local $tmp i32)
    (local $a i32) (local $b i32) (local $len i32) (local $need i32)
    (local $new_cap i32)
    (local $saved_dib i32) (local $selected_object i32)
    ;; Let native RichEdit exercise its normal copy path first, then keep the
    ;; durable emulator-owned text/RTF snapshots below. RichEdit's IDataObject
    ;; is DLL-private and tied to the source control, so it must not remain the
    ;; active clipboard owner after a later Clear/Cut destroys that source.
    ;; A static picture originally entered through CF_DIB. Snapshot that
    ;; value before WM_COPY replaces clipboard ownership; if the selection is
    ;; the one-character object placeholder, restore the eager DIB afterward.
    ;; This makes Cut value-based instead of leaving a clipboard IDataObject
    ;; tied to an object that is about to be deleted from the source control.
    (if (i32.and
          (i32.eq (global.get $clipboard_binary_format) (i32.const 8))
          (i32.ne (global.get $clipboard_binary_ptr) (i32.const 0)))
      (then
        (local.set $saved_dib
          (call $ole_copy_hglobal (global.get $clipboard_binary_ptr)))))
    (call $clipboard_clear_all_data)
    (local.set $text_len
      (call $wnd_send_message (local.get $hwnd) (i32.const 0x000E) (i32.const 0) (i32.const 0))) ;; WM_GETTEXTLENGTH
    (if (i32.lt_s (local.get $text_len) (i32.const 0))
      (then (local.set $text_len (i32.const 0))))
    (if (i32.gt_u (local.get $text_len) (i32.const 65534))
      (then (local.set $text_len (i32.const 65534))))
    (local.set $cap (i32.add (local.get $text_len) (i32.const 2)))
    (local.set $text_g (call $heap_alloc (local.get $cap)))
    (local.set $scratch_g (call $heap_alloc (i32.const 8)))
    (if (i32.or (i32.eqz (local.get $text_g)) (i32.eqz (local.get $scratch_g)))
      (then
        (if (local.get $text_g) (then (call $heap_free (local.get $text_g))))
        (if (local.get $scratch_g) (then (call $heap_free (local.get $scratch_g))))
        (return (i32.const 0))))
    (call $gs32 (local.get $scratch_g) (i32.const 0))
    (call $gs32 (i32.add (local.get $scratch_g) (i32.const 4)) (i32.const 0))
    (local.set $text_len
      (call $wnd_send_message (local.get $hwnd) (i32.const 0x000D) (local.get $cap) (local.get $text_g))) ;; WM_GETTEXT
    (if (i32.lt_s (local.get $text_len) (i32.const 0))
      (then (local.set $text_len (i32.const 0))))
    (if (i32.gt_u (local.get $text_len) (i32.sub (local.get $cap) (i32.const 1)))
      (then (local.set $text_len (i32.sub (local.get $cap) (i32.const 1)))))
    (drop (call $wnd_send_message
      (local.get $hwnd) (i32.const 0x00B0)
      (local.get $scratch_g)
      (i32.add (local.get $scratch_g) (i32.const 4)))) ;; EM_GETSEL
    (local.set $lo (call $gl32 (local.get $scratch_g)))
    (local.set $hi (call $gl32 (i32.add (local.get $scratch_g) (i32.const 4))))
    (if (i32.gt_u (local.get $lo) (local.get $hi))
      (then
        (local.set $tmp (local.get $lo))
        (local.set $lo (local.get $hi))
        (local.set $hi (local.get $tmp))))
    (local.set $a
      (call $native_text_logical_to_string_index
        (local.get $text_g) (local.get $text_len) (local.get $lo)))
    (local.set $b
      (call $native_text_logical_to_string_index
        (local.get $text_g) (local.get $text_len) (local.get $hi)))
    (if (i32.lt_u (local.get $b) (local.get $a))
      (then (local.set $b (local.get $a))))
    (local.set $len (i32.sub (local.get $b) (local.get $a)))
    (if (i32.eq (local.get $len) (i32.const 1))
      (then
        (local.set $selected_object
          (call $wordpad_richedit_selection_is_object (local.get $hwnd)))))
    ;; Plain/rich text is captured directly below. Do not invoke RichEdit's
    ;; OLE-backed WM_COPY path for it: the native IDataObject is transient and
    ;; the emulator-owned CF_TEXT/RTF snapshots are the durable clipboard.
    ;; Keep native WM_COPY only for a non-DIB inline object, whose data formats
    ;; cannot be represented by the text snapshot.
    (if (i32.and
          (i32.eqz (local.get $saved_dib))
          (local.get $selected_object))
      (then
        (drop (call $wnd_send_message
          (local.get $hwnd) (i32.const 0x0301) (i32.const 0) (i32.const 0))) ;; WM_COPY
        ;; OleSetClipboard above may have published a borrowed RichEdit
        ;; IDataObject. The value snapshots below are the durable clipboard.
        (call $ole_clipboard_release_owner)))
    (if (local.get $len)
      (then
        (local.set $need (i32.add (local.get $len) (i32.const 1)))
        (if (i32.gt_u (local.get $need) (global.get $clipboard_cap))
          (then
            (if (global.get $clipboard_ptr)
              (then
                (call $heap_free (global.get $clipboard_ptr))
                (global.set $clipboard_text_present (i32.const 0))
                (global.set $clipboard_len (i32.const 0))
                (global.set $clipboard_ptr (i32.const 0))))
            (local.set $new_cap
              (i32.and (i32.add (local.get $need) (i32.const 63)) (i32.const -64)))
            (global.set $clipboard_ptr (call $heap_alloc (local.get $new_cap)))
            (global.set $clipboard_cap (local.get $new_cap))))
        (if (global.get $clipboard_ptr)
          (then
            (call $memcpy
              (call $g2w (global.get $clipboard_ptr))
              (i32.add (call $g2w (local.get $text_g)) (local.get $a))
              (local.get $len))
            (call $gs8 (i32.add (global.get $clipboard_ptr) (local.get $len)) (i32.const 0))
            (global.set $clipboard_text_present (i32.const 1)) (global.set $clipboard_len (local.get $len))
            (call $richedit_clipboard_capture_format (local.get $hwnd))
            (call $clipboard_build_basic_rtf_from_text_clipboard)))))
    (if (i32.and
          (i32.ne (local.get $saved_dib) (i32.const 0))
          (local.get $selected_object))
      (then
        ;; Do not advertise the ANSI/RTF one-space projection beside CF_DIB.
        ;; RichEdit prefers RTF and would paste that placeholder as text.
        (global.set $clipboard_text_present (i32.const 0)) (global.set $clipboard_len (i32.const 0))
        (if (global.get $clipboard_ptr)
          (then (call $gs8 (global.get $clipboard_ptr) (i32.const 0))))
        (call $clipboard_clear_rtf_data)
        (call $richedit_clipboard_clear_format)
        (call $ole_clipboard_release_owner)
        (global.set $clipboard_binary_format (i32.const 8))
        (global.set $clipboard_binary_ptr (local.get $saved_dib))
        (global.set $clipboard_binary_len
          (call $heap_payload_size_unchecked (local.get $saved_dib)))
        (local.set $saved_dib (i32.const 0))))
    (if (local.get $saved_dib) (then (call $heap_free (local.get $saved_dib))))
    (call $heap_free (local.get $text_g))
    (call $heap_free (local.get $scratch_g))
    (i32.const 1))

  (func $wordpad_richedit_replace_empty (param $hwnd i32) (result i32)
    (drop (call $wnd_send_message
      (local.get $hwnd) (i32.const 0x0303) (i32.const 0) (i32.const 0))) ;; WM_CLEAR
    (call $paint_flag_set_inv (local.get $hwnd))
    (i32.const 1))

  (func $wordpad_richedit_paste_clipboard (param $hwnd i32) (result i32)
    (local $paste_g i32) (local $need i32) (local $scratch_g i32)
    (local $insert_lo i32) (local $insert_hi i32) (local $tmp i32)
    (local $post_start i32) (local $post_end i32)
    ;; Native RichEdit consumes its own IDataObject with full run/object
    ;; fidelity. A USER CF_DIB seeded by the host also needs the native paste
    ;; path so RichEdit can construct the embedded static object.
    (if (i32.or
          (i32.ne (global.get $clipboard_ole_data_object) (i32.const 0))
          (i32.and
            (i32.eq (global.get $clipboard_binary_format) (i32.const 8))
            (i32.ne (global.get $clipboard_binary_ptr) (i32.const 0))))
      (then
        (drop (call $wnd_send_message
          (local.get $hwnd) (i32.const 0x0302) (i32.const 0) (i32.const 0))) ;; WM_PASTE
        (call $paint_flag_set_inv (local.get $hwnd))
        (return (i32.const 1))))
    (if (i32.or (i32.eqz (global.get $clipboard_ptr)) (i32.eqz (global.get $clipboard_len)))
      (then (return (i32.const 1))))
    (local.set $need (i32.add (global.get $clipboard_len) (i32.const 1)))
    (local.set $paste_g (call $heap_alloc (local.get $need)))
    (if (i32.eqz (local.get $paste_g)) (then (return (i32.const 0))))
    (local.set $scratch_g (call $heap_alloc (i32.const 8)))
    (if (i32.eqz (local.get $scratch_g))
      (then
        (call $heap_free (local.get $paste_g))
        (return (i32.const 0))))
    (call $gs32 (local.get $scratch_g) (i32.const 0))
    (call $gs32 (i32.add (local.get $scratch_g) (i32.const 4)) (i32.const 0))
    (drop (call $wnd_send_message
      (local.get $hwnd) (i32.const 0x00B0)
      (local.get $scratch_g)
      (i32.add (local.get $scratch_g) (i32.const 4)))) ;; EM_GETSEL before paste
    (local.set $insert_lo (call $gl32 (local.get $scratch_g)))
    (local.set $tmp (call $gl32 (i32.add (local.get $scratch_g) (i32.const 4))))
    (if (i32.lt_u (local.get $tmp) (local.get $insert_lo))
      (then (local.set $insert_lo (local.get $tmp))))
    (call $memcpy
      (call $g2w (local.get $paste_g))
      (call $g2w (global.get $clipboard_ptr))
      (global.get $clipboard_len))
    (call $gs8 (i32.add (local.get $paste_g) (global.get $clipboard_len)) (i32.const 0))
    (drop (call $wnd_send_message
      (local.get $hwnd) (i32.const 0x00C2) (i32.const 1) (local.get $paste_g))) ;; EM_REPLACESEL
    ;; Do not derive the inserted selection end from bytes. RichEdit owns the
    ;; logical position semantics for CRLF and ANSI high-byte text; query it
    ;; after EM_REPLACESEL and format exactly that inserted range.
    (call $gs32 (local.get $scratch_g) (i32.const 0))
    (call $gs32 (i32.add (local.get $scratch_g) (i32.const 4)) (i32.const 0))
    (drop (call $wnd_send_message
      (local.get $hwnd) (i32.const 0x00B0)
      (local.get $scratch_g)
      (i32.add (local.get $scratch_g) (i32.const 4)))) ;; EM_GETSEL after paste
    (local.set $post_start (call $gl32 (local.get $scratch_g)))
    (local.set $post_end (call $gl32 (i32.add (local.get $scratch_g) (i32.const 4))))
    (local.set $insert_hi (local.get $post_start))
    (if (i32.gt_u (local.get $post_end) (local.get $insert_hi))
      (then (local.set $insert_hi (local.get $post_end))))
    (if (i32.and
          (i32.gt_u (local.get $insert_hi) (local.get $insert_lo))
          (i32.or
            (global.get $clipboard_richedit_cf_valid)
            (global.get $clipboard_richedit_pf_valid)))
      (then
        (drop (call $wnd_send_message
          (local.get $hwnd) (i32.const 0x00B1)
          (local.get $insert_lo) (local.get $insert_hi))) ;; EM_SETSEL inserted range
        (call $richedit_clipboard_apply_format_to_selection (local.get $hwnd))
        (drop (call $wnd_send_message
          (local.get $hwnd) (i32.const 0x00B1)
          (local.get $post_start) (local.get $post_end))))) ;; restore caret/selection
    (call $heap_free (local.get $paste_g))
    (call $heap_free (local.get $scratch_g))
    (call $paint_flag_set_inv (local.get $hwnd))
    (i32.const 1))

  (func $wordpad_richedit_plain_edit_command (param $hwnd i32) (param $op i32) (result i32)
    (if (i32.eq (local.get $op) (i32.const 1)) ;; Select All
      (then
        (drop (call $wnd_send_message
          (local.get $hwnd) (i32.const 0x00B1) (i32.const 0) (i32.const -1))) ;; EM_SETSEL
        (call $paint_flag_set_inv (local.get $hwnd))
        (return (i32.const 1))))
    (if (i32.eq (local.get $op) (i32.const 3)) ;; Copy
      (then
        (drop (call $native_text_copy_selection_to_clipboard (local.get $hwnd)))
        (return (i32.const 1))))
    (if (i32.eq (local.get $op) (i32.const 4)) ;; Paste
      (then
        (drop (call $wordpad_richedit_paste_clipboard (local.get $hwnd)))
        (return (i32.const 1))))
    (if (i32.eq (local.get $op) (i32.const 2)) ;; Cut
      (then
        (drop (call $native_text_copy_selection_to_clipboard (local.get $hwnd)))
        (drop (call $wordpad_richedit_replace_empty (local.get $hwnd)))
        (return (i32.const 1))))
    (if (i32.eq (local.get $op) (i32.const 5)) ;; Clear
      (then
        (drop (call $wordpad_richedit_replace_empty (local.get $hwnd)))
        (return (i32.const 1))))
    (i32.const 0))

  (func $menu_try_wordpad_color_command (param $id i32) (result i32)
    (local $idx i32) (local $target i32) (local $cf_g i32) (local $cf_w i32)
    (local $color i32)
    (if (i32.or
          (i32.lt_u (local.get $id) (i32.const 0x800E))
          (i32.gt_u (local.get $id) (i32.const 0x801E)))
      (then (return (i32.const 0))))
    (local.set $target (call $wordpad_richedit_target))
    (if (i32.eqz (local.get $target)) (then (return (i32.const 0))))
    (local.set $idx (i32.sub (local.get $id) (i32.const 0x800E)))
    (local.set $cf_g (call $heap_alloc (i32.const 64)))
    (if (i32.eqz (local.get $cf_g)) (then (return (i32.const 0))))
    (local.set $cf_w (call $g2w (local.get $cf_g)))
    (call $zero_memory (local.get $cf_w) (i32.const 64))
    (i32.store         (local.get $cf_w) (i32.const 60))          ;; cbSize
    (i32.store offset=4 (local.get $cf_w) (i32.const 0x40000000)) ;; CFM_COLOR
    (if (i32.eq (local.get $idx) (i32.const 16))
      (then
        (i32.store offset=8  (local.get $cf_w) (i32.const 0x40000000)) ;; CFE_AUTOCOLOR
        (i32.store offset=20 (local.get $cf_w) (i32.const 0)))
      (else
        (local.set $color (call $wordpad_colorref_for_index (local.get $idx)))
        (i32.store offset=8  (local.get $cf_w) (i32.const 0))
        (i32.store offset=20 (local.get $cf_w) (local.get $color))))
    (drop (call $wnd_send_message
      (local.get $target) (i32.const 0x0444) (i32.const 1) (local.get $cf_g)))
    (call $heap_free (local.get $cf_g))
    (call $paint_flag_set_inv (local.get $target))
    (i32.const 1))

  (func $menu_try_edit_command (param $id i32) (result i32)
    (local $target i32) (local $msg i32) (local $lParam i32) (local $op i32)
    (if (call $menu_try_wordpad_color_command (local.get $id))
      (then (return (i32.const 1))))
    (if (i32.or
          (i32.eq (local.get $id) (i32.const 7))
          (i32.eq (local.get $id) (i32.const 0xE12A))) ;; MFC ID_EDIT_SELECT_ALL
      (then
        (local.set $op (i32.const 1))
        (local.set $msg (i32.const 0x00B1)) ;; EM_SETSEL
        (local.set $lParam (i32.const -1)))
      (else
        (if (i32.or
              (i32.eq (local.get $id) (i32.const 768))
              (i32.eq (local.get $id) (i32.const 0xE123))) ;; MFC ID_EDIT_CUT
          (then
            (local.set $op (i32.const 2))
            (local.set $msg (i32.const 0x0300))) ;; WM_CUT
          (else
            (if (i32.or
                  (i32.eq (local.get $id) (i32.const 769))
                  (i32.eq (local.get $id) (i32.const 0xE122))) ;; MFC ID_EDIT_COPY
              (then
                (local.set $op (i32.const 3))
                (local.set $msg (i32.const 0x0301))) ;; WM_COPY
              (else
                (if (i32.or
                      (i32.eq (local.get $id) (i32.const 770))
                      (i32.eq (local.get $id) (i32.const 0xE125))) ;; MFC ID_EDIT_PASTE
                  (then
                    (local.set $op (i32.const 4))
                    (local.set $msg (i32.const 0x0302))) ;; WM_PASTE
                  (else
                    (if (i32.or
                          (i32.eq (local.get $id) (i32.const 771))
                          (i32.eq (local.get $id) (i32.const 0xE120))) ;; MFC ID_EDIT_CLEAR
                      (then
                        (local.set $op (i32.const 5))
                        (local.set $msg (i32.const 0x0303))) ;; WM_CLEAR
                      (else (return (i32.const 0))))))))))))
    ;; WordPad's native RichEdit enters an OLE clipboard/storage path for
    ;; WM_COPY/WM_CUT. Until rich clipboard fidelity exists, keep menu commands
    ;; app-useful by bridging plain-text behavior with RichEdit text messages,
    ;; matching the renderer Ctrl+C/X/V bridge.
    (local.set $target (call $wordpad_richedit_target))
    (if (local.get $target)
      (then
        (drop (call $wordpad_richedit_plain_edit_command (local.get $target) (local.get $op)))
        (return (i32.const 1))))
    (local.set $target (call $edit_command_target))
    (if (i32.eqz (local.get $target)) (then (return (i32.const 0))))
    (drop (call $wnd_send_message (local.get $target) (local.get $msg) (i32.const 0) (local.get $lParam)))
    (call $paint_flag_set_inv (local.get $target))
    (i32.const 1))

  (func $client_rect_reset_slot (param $slot i32)
    (local $rec i32)
    (local.set $rec (i32.add (global.get $CLIENT_RECT) (i32.mul (local.get $slot) (i32.const 16))))
    (i32.store          (local.get $rec) (i32.const 0))
    (i32.store offset=4  (local.get $rec) (i32.const 0))
    (i32.store offset=8  (local.get $rec) (i32.const 0))
    (i32.store offset=12 (local.get $rec) (i32.const 0)))

  ;; ---- WAT-owned window DC clipping -------------------------------------
  ;; These helpers build the Win32 visible clip for window DCs. JS owns only
  ;; the target canvas and applies the resulting DC clip region.

  ;; Packed client width|height straight out of the WM_NCCALCSIZE-written client
  ;; rect. Zero means "no client rect recorded for this window yet", which is
  ;; the only case in which asking the host is worth a round trip.
  ;;
  ;; This exists because the host round trip was a loop back into ourselves.
  ;; host_imports' get_window_client_size answers by calling the WAT export
  ;; get_client_rect_wh first and only falls back to the renderer's own
  ;; geometry, so a top-level window DC's clip was resolved WAT -> JS -> WAT for
  ;; a value WAT already had. It is asked once per scanline, via
  ;; $gdi_clip_row_resolve -> $gdi_dc_target_size, and on CORBIS.SCR that one
  ;; import was 1196201 of 1200000 host calls -- around 60 crossings per
  ;; emulated x86 instruction.
  (func $client_rect_wh_packed (param $hwnd i32) (result i32)
    (i32.or
      (i32.and
        (i32.sub (call $client_rect_get_r (local.get $hwnd))
          (call $client_rect_get_l (local.get $hwnd)))
        (i32.const 0xFFFF))
      (i32.shl
        (i32.sub (call $client_rect_get_b (local.get $hwnd))
          (call $client_rect_get_t (local.get $hwnd)))
        (i32.const 16))))

  (func $wnd_client_w_for_clip (param $hwnd i32) (result i32)
    (local $style i32) (local $sz i32)
    (local $cl i32) (local $cr i32)
    (if (i32.eqz (local.get $hwnd)) (then (return (i32.const 0))))
    (local.set $style (call $wnd_get_style (local.get $hwnd)))
    (if (i32.and (local.get $style) (i32.const 0x40000000)) ;; WS_CHILD
      (then
        (local.set $cl (call $client_rect_get_l (local.get $hwnd)))
        (local.set $cr (call $client_rect_get_r (local.get $hwnd)))
        (if (i32.gt_s (local.get $cr) (local.get $cl))
          (then (return (i32.sub (local.get $cr) (local.get $cl)))))
        (local.set $sz (call $ctrl_get_wh_packed (local.get $hwnd)))
        (return (i32.and (local.get $sz) (i32.const 0xFFFF)))))
    (local.set $sz (call $client_rect_wh_packed (local.get $hwnd)))
    (if (local.get $sz)
      (then (return (i32.and (local.get $sz) (i32.const 0xFFFF)))))
    (local.set $sz (call $host_get_window_client_size (local.get $hwnd)))
    (i32.and (local.get $sz) (i32.const 0xFFFF)))

  (func $wnd_client_h_for_clip (param $hwnd i32) (result i32)
    (local $style i32) (local $sz i32)
    (local $ct i32) (local $cb i32)
    (if (i32.eqz (local.get $hwnd)) (then (return (i32.const 0))))
    (local.set $style (call $wnd_get_style (local.get $hwnd)))
    (if (i32.and (local.get $style) (i32.const 0x40000000)) ;; WS_CHILD
      (then
        (local.set $ct (call $client_rect_get_t (local.get $hwnd)))
        (local.set $cb (call $client_rect_get_b (local.get $hwnd)))
        (if (i32.gt_s (local.get $cb) (local.get $ct))
          (then (return (i32.sub (local.get $cb) (local.get $ct)))))
        (local.set $sz (call $ctrl_get_wh_packed (local.get $hwnd)))
        (return (i32.shr_u (local.get $sz) (i32.const 16)))))
    (local.set $sz (call $client_rect_wh_packed (local.get $hwnd)))
    (if (local.get $sz)
      (then (return (i32.shr_u (local.get $sz) (i32.const 16)))))
    (local.set $sz (call $host_get_window_client_size (local.get $hwnd)))
    (i32.shr_u (local.get $sz) (i32.const 16)))

  (func $dc_clip_to_parent_client (param $hdc i32) (param $hwnd i32)
    (local $current i32) (local $parent i32) (local $x i32) (local $y i32)
    (local $pw i32) (local $ph i32)
    (local.set $current (local.get $hwnd))
    (block $done (loop $ancestors
      (br_if $done (i32.eqz (i32.and
        (call $wnd_get_style (local.get $current)) (i32.const 0x40000000)))) ;; WS_CHILD
      (local.set $parent (call $wnd_get_parent (local.get $current)))
      (br_if $done (i32.eqz (local.get $parent)))
      (local.set $x (i32.add (local.get $x) (call $ctrl_get_x_s (local.get $current))))
      (local.set $y (i32.add (local.get $y) (call $ctrl_get_y_s (local.get $current))))
      (local.set $pw (call $wnd_client_w_for_clip (local.get $parent)))
      (local.set $ph (call $wnd_client_h_for_clip (local.get $parent)))
      (if (i32.and (i32.gt_s (local.get $pw) (i32.const 0))
                   (i32.gt_s (local.get $ph) (i32.const 0)))
        (then
          (drop (call $gdi_dc_system_clip_rect
            (local.get $hdc)
            (i32.sub (i32.const 0) (local.get $x))
            (i32.sub (i32.const 0) (local.get $y))
            (i32.sub (local.get $pw) (local.get $x))
            (i32.sub (local.get $ph) (local.get $y)) (i32.const 1)))))
      (local.set $current (local.get $parent))
      (br $ancestors))))

  (func $dc_exclude_children_for_clip (param $hdc i32) (param $hwnd i32) (param $origin_x i32) (param $origin_y i32)
    (local $style i32)
    (local.set $style (call $wnd_get_style (local.get $hwnd)))
    (if (i32.eqz (i32.and (local.get $style) (i32.const 0x02000000))) ;; WS_CLIPCHILDREN
      (then (return)))
    ;; Once policy permits exclusion, use the same visible-child scan as
    ;; background erase. Keep the style gate here, outside that shared scan.
    (call $dc_exclude_visible_children_for_erase
      (local.get $hdc) (local.get $hwnd) (local.get $origin_x) (local.get $origin_y)))

  ;; WM_ERASEBKGND on a parent must not clear visible child windows. On real
  ;; USER/GDI this is enforced by the visible region. Our child dialogs and
  ;; WAT-native controls draw into the top-level backing canvas, so the erase
  ;; DC needs an explicit child exclusion even when the parent template did not
  ;; carry WS_CLIPCHILDREN.
  (func $dc_exclude_visible_children_for_erase (param $hdc i32) (param $hwnd i32) (param $origin_x i32) (param $origin_y i32)
    (local $slot i32) (local $ch i32) (local $cstyle i32)
    (local $wh i32) (local $cx i32) (local $cy i32) (local $cw i32) (local $chh i32)
    (local.set $slot (i32.const 0))
    (block $done (loop $scan
      (local.set $slot (call $wnd_next_child_slot (local.get $hwnd) (local.get $slot)))
      (br_if $done (i32.lt_s (local.get $slot) (i32.const 0)))
      (local.set $ch (call $wnd_slot_hwnd (local.get $slot)))
      (local.set $cstyle (call $wnd_get_style (local.get $ch)))
      (if (i32.and (local.get $cstyle) (i32.const 0x10000000)) ;; WS_VISIBLE
        (then
          (local.set $wh (call $ctrl_get_wh_packed (local.get $ch)))
          (local.set $cx (call $ctrl_get_x_s (local.get $ch)))
          (local.set $cy (call $ctrl_get_y_s (local.get $ch)))
          (local.set $cw (i32.and (local.get $wh) (i32.const 0xFFFF)))
          (local.set $chh (i32.shr_u (local.get $wh) (i32.const 16)))
          (if (i32.and (i32.gt_s (local.get $cw) (i32.const 0))
                       (i32.gt_s (local.get $chh) (i32.const 0)))
            (then
              (drop (call $gdi_dc_system_clip_rect
                (local.get $hdc)
                (i32.add (local.get $origin_x) (local.get $cx))
                (i32.add (local.get $origin_y) (local.get $cy))
                (i32.add (i32.add (local.get $origin_x) (local.get $cx)) (local.get $cw))
                (i32.add (i32.add (local.get $origin_y) (local.get $cy)) (local.get $chh))
                (i32.const 4)))))))
      (local.set $slot (i32.add (local.get $slot) (i32.const 1)))
      (br 0))))

  (func $dc_exclude_siblings_for_clip (param $hdc i32) (param $hwnd i32)
    (local $style i32) (local $parent i32) (local $myxy i32) (local $myx i32) (local $myy i32)
    (local $slot i32) (local $my_slot i32) (local $my_z i32) (local $sib i32)
    (local $xy i32) (local $wh i32) (local $sx i32) (local $sy i32) (local $sw i32) (local $sh i32)
    (local $clip_sibling i32) (local $win16_frame i32)
    (local.set $style (call $wnd_get_style (local.get $hwnd)))
    (local.set $parent (call $wnd_get_parent (local.get $hwnd)))
    (if (i32.eqz (local.get $parent)) (then (return)))
    ;; USER's dialog manager preserves the visible region of an earlier
    ;; (higher) template item even when the resource did not spell out
    ;; WS_CLIPSIBLINGS. Outside a dialog, retain the explicit-style contract.
    ;; Without this, repainting CD Player's later CS_OWNDC LED covers the left
    ;; half of its earlier overlapping owner-draw Play button every second.
    (if (i32.eqz (i32.and (local.get $style) (i32.const 0x04000000))) ;; WS_CLIPSIBLINGS
      (then
        ;; Native controls obey the explicit style, in both Win16 and Win32.
        ;; Pinball intentionally overlays an EDIT on its static score label;
        ;; implicit sibling clipping leaves only three rows of the edit and
        ;; hides all typed glyphs. Custom painters retain the dialog exception
        ;; needed by CD Player's LED and WEPUTIL's decorative frame.
        (if (i32.ne (call $ctrl_table_get_class (local.get $hwnd)) (i32.const 0))
          (then (return)))
        (if (i32.and
              (i32.ne (call $wnd_table_get (local.get $parent)) (global.get $WNDPROC_DIALOG))
              (i32.eqz (call $wnd_class_is_dialog (local.get $parent))))
          (then (return)))))
    (local.set $my_slot (call $wnd_table_find (local.get $hwnd)))
    (if (i32.lt_s (local.get $my_slot) (i32.const 0)) (then (return)))
    (local.set $my_z (call $wnd_z_get (local.get $hwnd)))
    (local.set $myx (call $ctrl_get_x_s (local.get $hwnd)))
    (local.set $myy (call $ctrl_get_y_s (local.get $hwnd)))
    (local.set $win16_frame (i32.and (global.get $is_win16)
      (i32.eqz (i32.and (local.get $style) (i32.const 0x04000000)))))
    (local.set $slot (i32.const 0))
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $slot) (global.get $MAX_WINDOWS)))
      (local.set $sib (call $wnd_slot_hwnd (local.get $slot)))
      (local.set $clip_sibling (call $wnd_z_is_above_sibling (local.get $hwnd) (local.get $sib)))
      (if (local.get $win16_frame)
        (then
          ;; A Win16 decorative custom painter must leave native labels
          ;; visible regardless of template ordering. An exactly coincident
          ;; custom frame is the label's own border, however, and must draw.
          (local.set $clip_sibling
            (i32.and
              (i32.and (i32.ne (call $ctrl_table_get_class (local.get $sib)) (i32.const 0))
                (i32.eq (call $wnd_get_parent (local.get $sib)) (local.get $parent)))
              (i32.and
                (i32.ne (i32.and (call $wnd_get_style (local.get $sib)) (i32.const 0x10000000)) (i32.const 0))
                (i32.eqz (i32.and
                  (i32.eq (call $ctrl_get_xy_packed (local.get $sib)) (call $ctrl_get_xy_packed (local.get $hwnd)))
                  (i32.eq (call $ctrl_get_wh_packed (local.get $sib)) (call $ctrl_get_wh_packed (local.get $hwnd))))))))))
      (if (local.get $clip_sibling)
        (then
          (local.set $wh (call $ctrl_get_wh_packed (local.get $sib)))
          (local.set $sx (call $ctrl_get_x_s (local.get $sib)))
          (local.set $sy (call $ctrl_get_y_s (local.get $sib)))
          (local.set $sw (i32.and (local.get $wh) (i32.const 0xFFFF)))
          (local.set $sh (i32.shr_u (local.get $wh) (i32.const 16)))
          (if (i32.and (i32.gt_s (local.get $sw) (i32.const 0))
                       (i32.gt_s (local.get $sh) (i32.const 0)))
            (then
              (drop (call $gdi_dc_system_clip_rect
                (local.get $hdc)
                (i32.sub (local.get $sx) (local.get $myx))
                (i32.sub (local.get $sy) (local.get $myy))
                (i32.add (i32.sub (local.get $sx) (local.get $myx)) (local.get $sw))
                (i32.add (i32.sub (local.get $sy) (local.get $myy)) (local.get $sh))
                (i32.const 4)))))))
      (local.set $slot (i32.add (local.get $slot) (i32.const 1)))
      (br 0))))

  ;; USER builds a child's visible region inside its parent's, so a WS_CHILD
  ;; ancestor that carries WS_CLIPSIBLINGS loses its higher-z visible siblings
  ;; for every descendant too (Wine's get_visible_region walks the same chain).
  ;; $dc_exclude_siblings_for_clip only handles the window's own level; without
  ;; this, Civilization II's city window (a CLIPSIBLINGS MDI-style child raised
  ;; above the City Status advisor) was painted over by the advisor's Close
  ;; bar and scrollbar, whose own siblings are only each other.
  ;; $dc_ox/$dc_oy is the DC origin relative to $hwnd's window origin.
  (func $dc_exclude_ancestor_siblings_for_clip
        (param $hdc i32) (param $hwnd i32) (param $dc_ox i32) (param $dc_oy i32)
    (local $cur i32) (local $parent i32) (local $x i32) (local $y i32)
    (local $slot i32) (local $sib i32) (local $wh i32) (local $sx i32) (local $sy i32)
    (local $sw i32) (local $sh i32) (local $depth i32)
    (local.set $cur (local.get $hwnd))
    (block $done (loop $ancestors
      (br_if $done (i32.eqz (i32.and
        (call $wnd_get_style (local.get $cur)) (i32.const 0x40000000)))) ;; WS_CHILD
      (local.set $parent (call $wnd_get_parent (local.get $cur)))
      (br_if $done (i32.eqz (local.get $parent)))
      (br_if $done (i32.ge_u (local.get $depth) (global.get $MAX_WINDOWS)))
      ;; $x/$y: $hwnd's window origin in $parent's client coordinates.
      (local.set $x (i32.add (local.get $x) (call $ctrl_get_x_s (local.get $cur))))
      (local.set $y (i32.add (local.get $y) (call $ctrl_get_y_s (local.get $cur))))
      (if (i32.and
            (i32.ne (local.get $cur) (local.get $hwnd))
            (i32.ne (i32.and (call $wnd_get_style (local.get $cur))
              (i32.const 0x04000000)) (i32.const 0))) ;; WS_CLIPSIBLINGS
        (then
          (local.set $slot (i32.const 0))
          (block $scan_done (loop $scan
            (br_if $scan_done (i32.ge_u (local.get $slot) (global.get $MAX_WINDOWS)))
            (local.set $sib (call $wnd_slot_hwnd (local.get $slot)))
            (if (call $wnd_z_is_above_sibling (local.get $cur) (local.get $sib))
              (then
                (local.set $wh (call $ctrl_get_wh_packed (local.get $sib)))
                (local.set $sw (i32.and (local.get $wh) (i32.const 0xFFFF)))
                (local.set $sh (i32.shr_u (local.get $wh) (i32.const 16)))
                (local.set $sx (i32.sub (i32.sub (call $ctrl_get_x_s (local.get $sib))
                  (local.get $x)) (local.get $dc_ox)))
                (local.set $sy (i32.sub (i32.sub (call $ctrl_get_y_s (local.get $sib))
                  (local.get $y)) (local.get $dc_oy)))
                (if (i32.and (i32.gt_s (local.get $sw) (i32.const 0))
                             (i32.gt_s (local.get $sh) (i32.const 0)))
                  (then
                    (drop (call $gdi_dc_system_clip_rect (local.get $hdc)
                      (local.get $sx) (local.get $sy)
                      (i32.add (local.get $sx) (local.get $sw))
                      (i32.add (local.get $sy) (local.get $sh))
                      (i32.const 4))))))) ;; RGN_DIFF
            (local.set $slot (i32.add (local.get $slot) (i32.const 1)))
            (br $scan)))))
      (local.set $x (i32.add (local.get $x) (call $client_rect_get_l (local.get $parent))))
      (local.set $y (i32.add (local.get $y) (call $client_rect_get_t (local.get $parent))))
      (local.set $depth (i32.add (local.get $depth) (i32.const 1)))
      (local.set $cur (local.get $parent))
      (br $ancestors))))

  ;; One slot of the SetSysColors override table: [0] whether a guest has ever
  ;; written this index, [4] the COLORREF it wrote. An index outside the table
  ;; returns 0, and every caller treats that as "no override" -- Windows takes
  ;; the same view of a COLOR_ constant it does not know.
  (func $win98_sys_color_slot (param $idx i32) (result i32)
    (if (i32.ge_u (local.get $idx)
                  (i32.div_u (global.get $USER_SYS_COLORS_SIZE) (i32.const 8)))
      (then (return (i32.const 0))))
    (i32.add (global.get $USER_SYS_COLORS) (i32.mul (local.get $idx) (i32.const 8))))

  ;; SetSysColors(nChanges, lpIndices, lpValues) writes here. Windows keeps the
  ;; change for the whole session and broadcasts WM_SYSCOLORCHANGE; what makes
  ;; a program ask for it is usually its own full-screen look, so the value has
  ;; to come back out of GetSysColor rather than be dropped on the floor.
  (func $win98_set_sys_color (param $idx i32) (param $color i32)
    (local $slot i32)
    (local.set $slot (call $win98_sys_color_slot (local.get $idx)))
    (if (i32.eqz (local.get $slot)) (then (return)))
    (call $lock_acquire (global.get $GDI_ALLOC_LOCK))
    (i32.store offset=4 (local.get $slot) (local.get $color))
    (i32.store offset=0 (local.get $slot) (i32.const 1))
    (call $gdi_system_brush_recolor (local.get $idx) (local.get $color))
    (call $lock_release (global.get $GDI_ALLOC_LOCK)))

  (func $win98_sys_color (param $idx i32) (result i32)
    (local $slot i32)
    (local.set $slot (call $win98_sys_color_slot (local.get $idx)))
    (if (local.get $slot)
      (then
        (if (i32.load offset=0 (local.get $slot))
          (then (return (i32.load offset=4 (local.get $slot)))))))
    ;; COLORREF values for the stock Windows 98 classic palette.
    (if (i32.eq (local.get $idx) (i32.const 0)) (then (return (i32.const 0x00C0C0C0)))) ;; SCROLLBAR
    (if (i32.eq (local.get $idx) (i32.const 1)) (then (return (i32.const 0x00808000)))) ;; BACKGROUND
    (if (i32.eq (local.get $idx) (i32.const 2)) (then (return (i32.const 0x00800000)))) ;; ACTIVECAPTION
    (if (i32.eq (local.get $idx) (i32.const 3)) (then (return (i32.const 0x00C0C0C0)))) ;; INACTIVECAPTION
    (if (i32.eq (local.get $idx) (i32.const 4)) (then (return (i32.const 0x00C0C0C0)))) ;; MENU
    (if (i32.eq (local.get $idx) (i32.const 5)) (then (return (i32.const 0x00FFFFFF)))) ;; WINDOW
    (if (i32.eq (local.get $idx) (i32.const 6)) (then (return (i32.const 0x00000000)))) ;; WINDOWFRAME
    (if (i32.eq (local.get $idx) (i32.const 7)) (then (return (i32.const 0x00000000)))) ;; MENUTEXT
    (if (i32.eq (local.get $idx) (i32.const 8)) (then (return (i32.const 0x00000000)))) ;; WINDOWTEXT
    (if (i32.eq (local.get $idx) (i32.const 9)) (then (return (i32.const 0x00FFFFFF)))) ;; CAPTIONTEXT
    (if (i32.eq (local.get $idx) (i32.const 10)) (then (return (i32.const 0x00C0C0C0)))) ;; ACTIVEBORDER
    (if (i32.eq (local.get $idx) (i32.const 11)) (then (return (i32.const 0x00C0C0C0)))) ;; INACTIVEBORDER
    (if (i32.eq (local.get $idx) (i32.const 12)) (then (return (i32.const 0x00808080)))) ;; APPWORKSPACE
    (if (i32.eq (local.get $idx) (i32.const 13)) (then (return (i32.const 0x00800000)))) ;; HIGHLIGHT
    (if (i32.eq (local.get $idx) (i32.const 14)) (then (return (i32.const 0x00FFFFFF)))) ;; HIGHLIGHTTEXT
    (if (i32.eq (local.get $idx) (i32.const 15)) (then (return (i32.const 0x00C0C0C0)))) ;; BTNFACE
    (if (i32.eq (local.get $idx) (i32.const 16)) (then (return (i32.const 0x00808080)))) ;; BTNSHADOW
    (if (i32.eq (local.get $idx) (i32.const 17)) (then (return (i32.const 0x00808080)))) ;; GRAYTEXT
    (if (i32.eq (local.get $idx) (i32.const 18)) (then (return (i32.const 0x00000000)))) ;; BTNTEXT
    (if (i32.eq (local.get $idx) (i32.const 19)) (then (return (i32.const 0x00000000)))) ;; INACTIVECAPTIONTEXT
    (if (i32.eq (local.get $idx) (i32.const 20)) (then (return (i32.const 0x00FFFFFF)))) ;; BTNHIGHLIGHT
    ;; 21..24 are the Win95-era additions. Values come from the Plus! 98 theme
    ;; files (all 19 ship ButtonDkShadow=0 0 0, InfoText=0 0 0,
    ;; InfoWindow=255 255 225), which is also what $gdi_draw_edge_desc already
    ;; paints for a raised outer edge. 22 (3DLIGHT) keeps the C0C0C0 fallback
    ;; the edge painter uses for its inner light layer.
    (if (i32.eq (local.get $idx) (i32.const 21)) (then (return (i32.const 0x00000000)))) ;; 3DDKSHADOW
    (if (i32.eq (local.get $idx) (i32.const 23)) (then (return (i32.const 0x00000000)))) ;; INFOTEXT
    (if (i32.eq (local.get $idx) (i32.const 24)) (then (return (i32.const 0x00E1FFFF)))) ;; INFOBK
    (if (i32.eq (local.get $idx) (i32.const 26)) (then (return (i32.const 0x00800000)))) ;; HOTLIGHT
    (if (i32.eq (local.get $idx) (i32.const 27)) (then (return (i32.const 0x00D08410)))) ;; GRADIENTACTIVECAPTION
    (if (i32.eq (local.get $idx) (i32.const 28)) (then (return (i32.const 0x00808080)))) ;; GRADIENTINACTIVECAPTION
    (if (i32.eq (local.get $idx) (i32.const 29)) (then (return (i32.const 0x00800000)))) ;; MENUHILIGHT
    (i32.const 0x00C0C0C0))

  ;; LockWindowUpdate is USER state, shared by every guest thread/instance.
  ;; It covers the selected HWND and WS_CHILD descendants, but not owned
  ;; top-level popups whose GetParent-style owner happens to use the same
  ;; table field. The -1 value serializes the small unlock/clip-refresh window.
  (func $window_update_lock_covers (param $hwnd i32) (result i32)
    (local $locked i32) (local $cur i32) (local $depth i32)
    (local.set $locked (i32.atomic.load (global.get $WINDOW_UPDATE_LOCK)))
    (if (i32.or (i32.eqz (local.get $locked))
          (i32.eq (local.get $locked) (i32.const -1)))
      (then (return (i32.const 0))))
    (local.set $cur (local.get $hwnd))
    (block $done (loop $walk
      (if (i32.eq (local.get $cur) (local.get $locked))
        (then (return (i32.const 1))))
      (if (i32.or
            (i32.eqz (local.get $cur))
            (i32.ge_u (local.get $depth) (global.get $MAX_WINDOWS)))
        (then (return (i32.const 0))))
      ;; Owners are not child windows. Stop before following that relation.
      (if (i32.eqz
            (i32.and (call $wnd_get_style (local.get $cur))
              (i32.const 0x40000000))) ;; WS_CHILD
        (then (return (i32.const 0))))
      (local.set $cur (call $wnd_get_parent (local.get $cur)))
      (local.set $depth (i32.add (local.get $depth) (i32.const 1)))
      (br $walk)))
    (i32.const 0))

  ;; Serialize the tiny shared damage record. Drawing can come from several
  ;; guest Workers, while unlock has to consume one coherent rectangle.
  (func $window_update_damage_guard_acquire
    (block $acquired (loop $retry
      (br_if $acquired
        (i32.eqz (i32.atomic.rmw.cmpxchg offset=4
          (global.get $WINDOW_UPDATE_LOCK) (i32.const 0) (i32.const 1))))
      (br $retry))))

  (func $window_update_damage_guard_release
    (i32.atomic.store offset=4 (global.get $WINDOW_UPDATE_LOCK) (i32.const 0)))

  ;; Record one attempted device-space output rectangle. Coordinates arrive in
  ;; the target DC's own device space; translate them to the locked window's
  ;; client coordinates before unioning. +8 is the nonempty flag and +12..+24
  ;; are left/top/right/bottom. Returning 1 means the retained NULLREGION came
  ;; from LockWindowUpdate, so a caller that bypasses normal clipping must not
  ;; write pixels. DCX_LOCKWINDOWUPDATE retains an ordinary system clip and
  ;; therefore returns 0 without contributing deferred damage.
  (func $window_update_damage_hdc_rect
        (param $hdc i32) (param $left_in i32) (param $top_in i32)
        (param $right_in i32) (param $bottom_in i32) (result i32)
    (local $locked i32) (local $dc i32) (local $binding i32)
    (local $hwnd i32) (local $cur i32) (local $clip i32)
    (local $left i32) (local $top i32) (local $right i32) (local $bottom i32)
    (local $swap i32) (local $ox i32) (local $oy i32) (local $depth i32)
    ;; This is the only cost on the overwhelmingly common unlocked path.
    (local.set $locked (i32.atomic.load (global.get $WINDOW_UPDATE_LOCK)))
    (if (i32.or (i32.eqz (local.get $locked))
          (i32.eq (local.get $locked) (i32.const -1)))
      (then (return (i32.const 0))))
    (local.set $dc (call $gdi_dc_state_entry (local.get $hdc) (i32.const 0)))
    (if (i32.eqz (local.get $dc)) (then (return (i32.const 0))))
    (local.set $binding (load.field.memarg GdiDcState window_binding (local.get $dc)))
    (local.set $hwnd (i32.and (local.get $binding) (i32.const 0x7FFFFFFF)))
    (if (i32.eqz (call $window_update_lock_covers (local.get $hwnd)))
      (then (return (i32.const 0))))
    (local.set $clip (call $gdi_dc_system_clip_handle (local.get $hdc)))
    (if (i32.or
          (i32.eqz (local.get $clip))
          (i32.ne (call $gdi_rgn_get_box (local.get $clip) (i32.const 0))
            (i32.const 1))) ;; NULLREGION
      (then (return (i32.const 0))))

    (local.set $left (local.get $left_in))
    (local.set $top (local.get $top_in))
    (local.set $right (local.get $right_in))
    (local.set $bottom (local.get $bottom_in))
    (if (i32.gt_s (local.get $left) (local.get $right))
      (then
        (local.set $swap (local.get $left))
        (local.set $left (local.get $right))
        (local.set $right (local.get $swap))))
    (if (i32.gt_s (local.get $top) (local.get $bottom))
      (then
        (local.set $swap (local.get $top))
        (local.set $top (local.get $bottom))
        (local.set $bottom (local.get $swap))))
    (if (i32.or
          (i32.le_s (local.get $right) (local.get $left))
          (i32.le_s (local.get $bottom) (local.get $top)))
      (then (return (i32.const 0))))

    ;; A client DC starts at its HWND's client origin; a window DC starts at
    ;; the window origin. Walk only WS_CHILD ancestry already proven by
    ;; $window_update_lock_covers, so top-level host geometry cancels out and
    ;; no Worker RPC is needed while accumulating damage.
    (if (i32.ge_s (local.get $binding) (i32.const 0))
      (then
        (local.set $ox (call $client_rect_get_l (local.get $hwnd)))
        (local.set $oy (call $client_rect_get_t (local.get $hwnd)))))
    (local.set $cur (local.get $hwnd))
    (block $at_locked (loop $walk
      (br_if $at_locked (i32.eq (local.get $cur) (local.get $locked)))
      (if (i32.ge_u (local.get $depth) (global.get $MAX_WINDOWS))
        (then (return (i32.const 0))))
      (local.set $ox (i32.add (local.get $ox) (call $ctrl_get_x_s (local.get $cur))))
      (local.set $oy (i32.add (local.get $oy) (call $ctrl_get_y_s (local.get $cur))))
      (local.set $cur (call $wnd_get_parent (local.get $cur)))
      (if (i32.eqz (local.get $cur)) (then (return (i32.const 0))))
      (local.set $ox (i32.add (local.get $ox) (call $client_rect_get_l (local.get $cur))))
      (local.set $oy (i32.add (local.get $oy) (call $client_rect_get_t (local.get $cur))))
      (local.set $depth (i32.add (local.get $depth) (i32.const 1)))
      (br $walk)))
    (local.set $ox (i32.sub (local.get $ox) (call $client_rect_get_l (local.get $locked))))
    (local.set $oy (i32.sub (local.get $oy) (call $client_rect_get_t (local.get $locked))))
    (local.set $left (i32.add (local.get $left) (local.get $ox)))
    (local.set $right (i32.add (local.get $right) (local.get $ox)))
    (local.set $top (i32.add (local.get $top) (local.get $oy)))
    (local.set $bottom (i32.add (local.get $bottom) (local.get $oy)))

    (call $window_update_damage_guard_acquire)
    ;; Unlock first publishes -1, then waits for this guard. Recheck after
    ;; acquiring it so a draw that raced that transition cannot appear in the
    ;; next lock transaction.
    (if (i32.ne
          (i32.atomic.load (global.get $WINDOW_UPDATE_LOCK))
          (local.get $locked))
      (then
        (call $window_update_damage_guard_release)
        (return (i32.const 0))))
    (if (i32.eqz (i32.atomic.load offset=8 (global.get $WINDOW_UPDATE_LOCK)))
      (then
        (i32.atomic.store offset=12 (global.get $WINDOW_UPDATE_LOCK) (local.get $left))
        (i32.atomic.store offset=16 (global.get $WINDOW_UPDATE_LOCK) (local.get $top))
        (i32.atomic.store offset=20 (global.get $WINDOW_UPDATE_LOCK) (local.get $right))
        (i32.atomic.store offset=24 (global.get $WINDOW_UPDATE_LOCK) (local.get $bottom))
        (i32.atomic.store offset=8 (global.get $WINDOW_UPDATE_LOCK) (i32.const 1)))
      (else
        (if (i32.lt_s (local.get $left)
              (i32.atomic.load offset=12 (global.get $WINDOW_UPDATE_LOCK)))
          (then (i32.atomic.store offset=12
            (global.get $WINDOW_UPDATE_LOCK) (local.get $left))))
        (if (i32.lt_s (local.get $top)
              (i32.atomic.load offset=16 (global.get $WINDOW_UPDATE_LOCK)))
          (then (i32.atomic.store offset=16
            (global.get $WINDOW_UPDATE_LOCK) (local.get $top))))
        (if (i32.gt_s (local.get $right)
              (i32.atomic.load offset=20 (global.get $WINDOW_UPDATE_LOCK)))
          (then (i32.atomic.store offset=20
            (global.get $WINDOW_UPDATE_LOCK) (local.get $right))))
        (if (i32.gt_s (local.get $bottom)
              (i32.atomic.load offset=24 (global.get $WINDOW_UPDATE_LOCK)))
          (then (i32.atomic.store offset=24
            (global.get $WINDOW_UPDATE_LOCK) (local.get $bottom))))))
    (call $window_update_damage_guard_release)
    (i32.const 1))

  ;; The ordinary USER visible-region calculation, without a window-update
  ;; lock. GetDCEx uses this entry for DCX_LOCKWINDOWUPDATE.
  (func $dc_apply_client_clip_unlocked (param $hdc i32) (param $hwnd i32)
    (local $w i32) (local $h i32)
    (if (i32.eqz (call $gdi_dc_system_clip_reset (local.get $hdc))) (then (return)))
    (if (i32.eqz (call $wnd_is_effectively_visible (local.get $hwnd)))
      (then
        (drop (call $gdi_dc_system_clip_rect (local.get $hdc)
          (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 1)))
        (return)))
    (local.set $w (call $wnd_client_w_for_clip (local.get $hwnd)))
    (local.set $h (call $wnd_client_h_for_clip (local.get $hwnd)))
    (if (i32.and (i32.gt_s (local.get $w) (i32.const 0))
                 (i32.gt_s (local.get $h) (i32.const 0)))
      (then
        (drop (call $gdi_dc_system_clip_rect
          (local.get $hdc) (i32.const 0) (i32.const 0) (local.get $w) (local.get $h)
          (i32.const 1)))))
    (call $dc_clip_to_parent_client (local.get $hdc) (local.get $hwnd))
    ;; Win16/VBRUN can present AutoRedraw content from a parent legacy client
    ;; DC into areas occupied by child picture controls. Keep that exception
    ;; narrow: non-VB Win16 games still rely on WS_CLIPCHILDREN to stop parent
    ;; drawing from covering their child controls and custom panes.
    (if (i32.or
          (i32.eqz (global.get $code16))
          (i32.or
            (i32.eqz (call $win16_vbrun100_loaded))
            (i32.or
              (i32.lt_u (local.get $hdc) (i32.const 0x00050000))
              (i32.ge_u (local.get $hdc) (i32.const 0x000D0000)))))
      (then
        (call $dc_exclude_children_for_clip
          (local.get $hdc) (local.get $hwnd) (i32.const 0) (i32.const 0))))
    (call $dc_exclude_siblings_for_clip (local.get $hdc) (local.get $hwnd))
    (call $dc_exclude_ancestor_siblings_for_clip (local.get $hdc) (local.get $hwnd)
      (call $client_rect_get_l (local.get $hwnd))
      (call $client_rect_get_t (local.get $hwnd))))

  (func $dc_apply_client_clip (param $hdc i32) (param $hwnd i32)
    (call $dc_apply_client_clip_unlocked (local.get $hdc) (local.get $hwnd))
    (if (call $window_update_lock_covers (local.get $hwnd))
      (then
        (drop (call $gdi_dc_system_clip_rect (local.get $hdc)
          (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0)
          (i32.const 1))))))

  (func $dc_apply_client_erase_clip (param $hdc i32) (param $hwnd i32)
    (local $w i32) (local $h i32)
    (if (i32.eqz (call $gdi_dc_system_clip_reset (local.get $hdc))) (then (return)))
    (if (i32.eqz (call $wnd_is_effectively_visible (local.get $hwnd)))
      (then
        (drop (call $gdi_dc_system_clip_rect (local.get $hdc)
          (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 1)))
        (return)))
    (local.set $w (call $wnd_client_w_for_clip (local.get $hwnd)))
    (local.set $h (call $wnd_client_h_for_clip (local.get $hwnd)))
    (if (i32.and (i32.gt_s (local.get $w) (i32.const 0))
                 (i32.gt_s (local.get $h) (i32.const 0)))
      (then
        (drop (call $gdi_dc_system_clip_rect
          (local.get $hdc) (i32.const 0) (i32.const 0) (local.get $w) (local.get $h)
          (i32.const 1)))))
    (call $dc_clip_to_parent_client (local.get $hdc) (local.get $hwnd))
    (if (i32.and (call $wnd_get_style (local.get $hwnd)) (i32.const 0x02000000)) ;; WS_CLIPCHILDREN
      (then (call $dc_exclude_visible_children_for_erase
        (local.get $hdc) (local.get $hwnd) (i32.const 0) (i32.const 0))))
    (call $dc_exclude_siblings_for_clip (local.get $hdc) (local.get $hwnd))
    (call $dc_exclude_ancestor_siblings_for_clip (local.get $hdc) (local.get $hwnd)
      (call $client_rect_get_l (local.get $hwnd))
      (call $client_rect_get_t (local.get $hwnd))))

  (func $dc_apply_window_clip_unlocked (param $hdc i32) (param $hwnd i32)
    (local $style i32) (local $wh i32)
    (if (i32.eqz (call $gdi_dc_system_clip_reset (local.get $hdc))) (then (return)))
    (if (i32.eqz (call $wnd_is_effectively_visible (local.get $hwnd)))
      (then
        (drop (call $gdi_dc_system_clip_rect (local.get $hdc)
          (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 1)))
        (return)))
    (local.set $style (call $wnd_get_style (local.get $hwnd)))
    (if (i32.and (local.get $style) (i32.const 0x40000000)) ;; WS_CHILD
      (then
        (local.set $wh (call $ctrl_get_wh_packed (local.get $hwnd)))
        (if (i32.and
              (i32.gt_s (i32.and (local.get $wh) (i32.const 0xFFFF)) (i32.const 0))
              (i32.gt_s (i32.shr_u (local.get $wh) (i32.const 16)) (i32.const 0)))
          (then
            (drop (call $gdi_dc_system_clip_rect
              (local.get $hdc) (i32.const 0) (i32.const 0)
              (i32.and (local.get $wh) (i32.const 0xFFFF))
              (i32.shr_u (local.get $wh) (i32.const 16)) (i32.const 1)))))))
    (call $dc_clip_to_parent_client (local.get $hdc) (local.get $hwnd))
    (call $dc_exclude_children_for_clip
      (local.get $hdc) (local.get $hwnd)
      (call $client_rect_get_l (local.get $hwnd))
      (call $client_rect_get_t (local.get $hwnd)))
    (call $dc_exclude_siblings_for_clip (local.get $hdc) (local.get $hwnd))
    (call $dc_exclude_ancestor_siblings_for_clip (local.get $hdc) (local.get $hwnd)
      (i32.const 0) (i32.const 0)))

  (func $dc_apply_window_clip (param $hdc i32) (param $hwnd i32)
    (call $dc_apply_window_clip_unlocked (local.get $hdc) (local.get $hwnd))
    (if (call $window_update_lock_covers (local.get $hwnd))
      (then
        (drop (call $gdi_dc_system_clip_rect (local.get $hdc)
          (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0)
          (i32.const 1))))))

  ;; A window DC may outlive the visibility state under which GetDC created
  ;; its USER clip. Rebuild all retained window clips when WS_VISIBLE changes;
  ;; parent/child/sibling visibility can affect DCs other than the changed
  ;; window itself. Visibility changes are rare, so the bounded table scan is
  ;; preferable to checking hierarchy state in every rasterized pixel.
  (func $gdi_refresh_window_dc_system_clips
    (local $i i32) (local $dc i32) (local $hdc i32)
    (local $binding i32) (local $hwnd i32)
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (global.get $GDI_DC_STATE_COUNT)))
      (local.set $dc (i32.add (global.get $GDI_DC_STATE_TABLE)
        (i32.mul (local.get $i) (global.get $GDI_DC_STATE_STRIDE))))
      (local.set $hdc (i32.load (local.get $dc)))
      (local.set $binding (i32.load offset=92 (local.get $dc)))
      (local.set $hwnd (i32.and (local.get $binding) (i32.const 0x7FFFFFFF)))
      (if (i32.and (i32.ne (local.get $hdc) (i32.const 0))
            (i32.ne (local.get $hwnd) (i32.const 0)))
        (then
          (if (i32.lt_s (local.get $binding) (i32.const 0))
            (then (call $dc_apply_window_clip (local.get $hdc) (local.get $hwnd)))
            (else (call $dc_apply_client_clip (local.get $hdc) (local.get $hwnd))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan))))

  (func $dc_apply_nc_clip (param $hdc i32) (param $hwnd i32) (param $w i32) (param $h i32)
    (local $cr_l i32) (local $cr_t i32) (local $cr_r i32) (local $cr_b i32)
    (if (i32.eqz (call $gdi_dc_system_clip_reset (local.get $hdc))) (then (return)))
    (if (i32.eqz (call $wnd_is_effectively_visible (local.get $hwnd)))
      (then
        (drop (call $gdi_dc_system_clip_rect (local.get $hdc)
          (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 1)))
        (return)))
    (if (i32.and (i32.gt_s (local.get $w) (i32.const 0))
                 (i32.gt_s (local.get $h) (i32.const 0)))
      (then
        (drop (call $gdi_dc_system_clip_rect
          (local.get $hdc) (i32.const 0) (i32.const 0) (local.get $w) (local.get $h)
          (i32.const 1)))))
    ;; A child's frame stops at its parent's client area like its client does.
    ;; A maximized MDI child sits with its caption above the MDI client, and
    ;; without this it painted that caption over the frame's menu bar
    ;; (SimCity 2000).
    (call $dc_clip_to_parent_client (local.get $hdc) (local.get $hwnd))
    (local.set $cr_l (call $client_rect_get_l (local.get $hwnd)))
    (local.set $cr_t (call $client_rect_get_t (local.get $hwnd)))
    (local.set $cr_r (call $client_rect_get_r (local.get $hwnd)))
    (local.set $cr_b (call $client_rect_get_b (local.get $hwnd)))
    (if (i32.and (i32.gt_s (i32.sub (local.get $cr_r) (local.get $cr_l)) (i32.const 0))
                 (i32.gt_s (i32.sub (local.get $cr_b) (local.get $cr_t)) (i32.const 0)))
      (then
        (drop (call $gdi_dc_system_clip_rect
          (local.get $hdc)
          (local.get $cr_l) (local.get $cr_t)
          (local.get $cr_r) (local.get $cr_b) (i32.const 4))))))

  ;; Every WASM instance owns its count and its corresponding thread partition.
  (func $post_queue_base (result i32)
    (if (i32.ge_u (i32.sub (global.get $current_thread_id) (i32.const 1)) (i32.const 16))
      (then (unreachable)))
    (i32.add (global.get $LOCAL_POST_QUEUES)
      (i32.mul (i32.sub (global.get $current_thread_id) (i32.const 1)) (i32.const 1024))))

  (func $post_queue_remove_at (param $index i32) (result i32)
    (local $slot i32)
    (if (i32.ge_u (local.get $index) (global.get $post_queue_count))
      (then (return (i32.const 0))))
    (local.set $slot (i32.add (call $post_queue_base)
      (i32.mul (local.get $index) (i32.const 16))))
    (global.set $post_queue_count
      (i32.sub (global.get $post_queue_count) (i32.const 1)))
    (if (i32.lt_u (local.get $index) (global.get $post_queue_count))
      (then
        (call $memcpy
          (local.get $slot)
          (i32.add (local.get $slot) (i32.const 16))
          (i32.mul
            (i32.sub (global.get $post_queue_count) (local.get $index))
            (i32.const 16)))))
    (i32.const 1))

  (func $post_queue_total_count (result i32)
    (global.get $post_queue_count))

  (func $post_queue_peek_field (param $index i32) (param $field i32) (result i32)
    (if (i32.ge_u (local.get $index) (global.get $post_queue_count))
      (then (return (i32.const 0))))
    (if (i32.ge_u (local.get $field) (i32.const 4))
      (then (return (i32.const 0))))
    (i32.load (i32.add
      (i32.add (call $post_queue_base)
        (i32.mul (local.get $index) (i32.const 16)))
      (i32.shl (local.get $field) (i32.const 2)))))

  (func $post_queue_reset
    (global.set $post_queue_count (i32.const 0)))

  ;; $post_queue_push(hwnd, msg, wParam, lParam): append to the target thread's
  ;; one process-shared USER queue. Same-thread and cross-Worker producers must
  ;; meet at this exact serialization point or Peek/GetMessage can reorder them
  ;; and an unbounded private prefix can starve an older cross-thread post.
  (func $post_queue_push
        (param $hwnd i32) (param $msg i32) (param $wParam i32) (param $lParam i32)
        (result i32)
    (call $post_queue_push_flags (local.get $hwnd) (local.get $msg)
      (local.get $wParam) (local.get $lParam) (i32.const 0)))
  (func $post_queue_push_input
        (param $hwnd i32) (param $msg i32) (param $wParam i32) (param $lParam i32) (result i32)
    (call $post_queue_push_flags (local.get $hwnd) (local.get $msg)
      (local.get $wParam) (local.get $lParam) (i32.const 1)))
  (func $post_queue_push_flags
        (param $hwnd i32) (param $msg i32) (param $wParam i32) (param $lParam i32)
        (param $flags i32) (result i32)
    (call $post_queue_push_flags_observed (local.get $hwnd) (local.get $msg)
      (local.get $wParam) (local.get $lParam) (local.get $flags) (i32.const 0)))
  (func $user_queue_retain_input
        (param $hwnd i32) (param $msg i32) (param $wParam i32) (param $lParam i32)
        (param $flags i32) (result i32)
    (call $shared_post_queue_enqueue_metadata (local.get $hwnd) (local.get $msg)
      (local.get $wParam) (local.get $lParam) (local.get $flags) (i32.const 1)
      (global.get $pending_input_extra_info)))
  (func $post_queue_push_flags_observed
        (param $hwnd i32) (param $msg i32) (param $wParam i32) (param $lParam i32)
        (param $flags i32) (param $observed i32) (result i32)
    (local $owner i32) (local $ok i32)
    (if (local.get $hwnd)
      (then (local.set $owner (call $wnd_get_thread (local.get $hwnd)))))
    ;; An idle host shadow has no guest thread queue of its own. It may only
    ;; route a message whose live HWND names the actual owning queue.
    (if (i32.and (global.get $host_shadow) (i32.eqz (local.get $owner)))
      (then (return (i32.const 0))))
    (local.set $ok (call $shared_post_queue_enqueue_observed
      (local.get $hwnd) (local.get $msg) (local.get $wParam) (local.get $lParam) (local.get $flags) (local.get $observed)))
    ;; --trace-win16 shows every posted message going in, which is the other
    ;; half of the dlg-pump/task-loop lines showing them come out. A message
    ;; delivered twice is either pushed twice or popped twice, and only both
    ;; halves together say which.
    (if (i32.and (local.get $ok) (global.get $win16_trace))
      (then
        (call $host_log_i32 (i32.const 0xCA16A9EC))
        (call $host_log_i32 (local.get $hwnd))
        (call $host_log_i32 (local.get $msg))
        (call $host_log_i32 (local.get $wParam))
        (call $host_log_i32 (local.get $lParam))
        (call $host_log_i32 (call $shared_post_queue_total_count))))
    (local.get $ok))

  ;; $post_queue_purge_hwnd(hwnd): drop every queued message aimed at a window
  ;; that is going away. USER discards a destroyed window's queued messages;
  ;; delivering one afterwards hands the app an HWND it has already torn its
  ;; own bookkeeping down for (MFC looks the dead HWND up in its permanent
  ;; handle map and calls a virtual on a freed CWnd).
  (func $post_queue_purge_hwnd (param $hwnd i32)
    (local $i i32) (local $slot i32)
    (if (i32.eqz (local.get $hwnd)) (then (return)))
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (global.get $post_queue_count)))
      (local.set $slot (i32.add (call $post_queue_base)
        (i32.mul (local.get $i) (i32.const 16))))
      (if (i32.eq (i32.load (local.get $slot)) (local.get $hwnd))
        (then
          (drop (call $post_queue_remove_at (local.get $i))))
        (else (local.set $i (i32.add (local.get $i) (i32.const 1)))))
      (br $scan)))
    (call $shared_post_queue_purge_hwnd (local.get $hwnd)))

  ;; Skip a DLGTEMPLATE variable-length field (OrdOrString):
  ;;   0x0000 → null (skip 2 bytes)
  ;;   0xFFFF → ordinal (skip 4 bytes: 0xFFFF + u16 value)
  ;;   else   → UTF-16LE null-terminated string (skip to null + 2)
  ;; $wa = WASM address of field start. Returns WASM address past field.
  (func $dlg_skip_ord_or_sz (param $wa i32) (result i32)
    (local $ch i32)
    (local.set $ch (i32.load16_u (local.get $wa)))
    (if (i32.eqz (local.get $ch))
      (then (return (i32.add (local.get $wa) (i32.const 2)))))
    (if (i32.eq (local.get $ch) (i32.const 0xFFFF))
      (then (return (i32.add (local.get $wa) (i32.const 4)))))
    ;; UTF-16 string — scan for null terminator
    (block $done (loop $scan
      (local.set $ch (i32.load16_u (local.get $wa)))
      (local.set $wa (i32.add (local.get $wa) (i32.const 2)))
      (br_if $done (i32.eqz (local.get $ch)))
      (br $scan)))
    (local.get $wa))

  ;; Resource data accessor for JS: finds the given (type, name) via
  ;; $find_resource (which understands int IDs and guest ASCII string
  ;; pointers) and returns the WASM linear address of the data payload.
  ;; Sets $rsrc_last_size so callers can read the size in a paired
  ;; export call. Returns 0 on miss.
  (global $rsrc_last_size (mut i32) (i32.const 0))
  (func $rsrc_find_data_wa (param $type_id i32) (param $name_id i32) (result i32)
    (local $data_entry i32) (local $rva i32)
    (global.set $rsrc_last_size (i32.const 0))
    (local.set $data_entry (call $find_resource (local.get $type_id) (local.get $name_id)))
    (if (i32.eqz (local.get $data_entry)) (then (return (i32.const 0))))
    (local.set $rva (call $gl32 (i32.add (call $r_base) (local.get $data_entry))))
    (global.set $rsrc_last_size
      (call $gl32 (i32.add (call $r_base)
        (i32.add (local.get $data_entry) (i32.const 4)))))
    (call $g2w (i32.add (call $r_base) (local.get $rva))))

  ;; LoadStringA / LoadStringW backing — walks RT_STRING directly in WAT.
  ;; Win32 packs string resources into 16-entry bundles; string id N lives
  ;; in bundle (N >> 4) + 1 at index N & 0xF. Each entry is (u16 length
  ;; in UTF-16 chars) followed by `length` UTF-16LE code units. Empty
  ;; slots have length 0 and no chars.
  ;;
  ;; $buf_wa is the destination WASM linear address (caller already ran
  ;; the guest pointer through $g2w), $buf_len is the max chars including
  ;; the NUL terminator. Returns number of chars written (excluding NUL)
  ;; or 0 if the string can't be found / empty / buf_len is 0.
  (func $string_load_a (param $id i32) (param $buf_wa i32) (param $buf_len i32) (result i32)
    (local $bundle_id i32) (local $idx i32) (local $data_entry i32)
    (local $rva i32) (local $wa i32) (local $i i32) (local $entry_len i32)
    (local $copy i32)
    (if (i32.le_s (local.get $buf_len) (i32.const 0)) (then (return (i32.const 0))))
    (local.set $bundle_id (i32.add (i32.shr_u (local.get $id) (i32.const 4)) (i32.const 1)))
    (local.set $idx (i32.and (local.get $id) (i32.const 0xF)))
    (local.set $data_entry (call $find_resource (i32.const 6) (local.get $bundle_id)))
    (if (i32.eqz (local.get $data_entry)) (then (return (i32.const 0))))
    (local.set $rva (call $gl32 (i32.add (call $r_base) (local.get $data_entry))))
    (local.set $wa (call $g2w (i32.add (call $r_base) (local.get $rva))))
    ;; Skip entries 0..idx-1
    (block $at_entry (loop $skip
      (br_if $at_entry (i32.ge_u (local.get $i) (local.get $idx)))
      (local.set $entry_len (i32.load16_u (local.get $wa)))
      (local.set $wa (i32.add (local.get $wa)
        (i32.add (i32.const 2) (i32.shl (local.get $entry_len) (i32.const 1)))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $skip)))
    (local.set $entry_len (i32.load16_u (local.get $wa)))
    (local.set $wa (i32.add (local.get $wa) (i32.const 2)))
    (if (i32.eqz (local.get $entry_len)) (then (return (i32.const 0))))
    ;; Encode into the process ANSI page, leaving room for the NUL: buf_len
    ;; counts TCHARs, which for an A caller are bytes, so a DBCS string is
    ;; bounded in bytes and never split mid-character. The return value is
    ;; the byte count, as LoadStringA reports it.
    (local.set $copy (call $wide_wa_to_ansi_wa (local.get $wa) (local.get $entry_len)
      (local.get $buf_wa) (i32.sub (local.get $buf_len) (i32.const 1))))
    (i32.store8 (i32.add (local.get $buf_wa) (local.get $copy)) (i32.const 0))
    (local.get $copy))

  (func $string_load_w (param $id i32) (param $buf_wa i32) (param $buf_len i32) (result i32)
    (local $bundle_id i32) (local $idx i32) (local $data_entry i32)
    (local $rva i32) (local $wa i32) (local $i i32) (local $entry_len i32)
    (local $copy i32) (local $j i32)
    (if (i32.le_s (local.get $buf_len) (i32.const 0)) (then (return (i32.const 0))))
    (local.set $bundle_id (i32.add (i32.shr_u (local.get $id) (i32.const 4)) (i32.const 1)))
    (local.set $idx (i32.and (local.get $id) (i32.const 0xF)))
    (local.set $data_entry (call $find_resource (i32.const 6) (local.get $bundle_id)))
    (if (i32.eqz (local.get $data_entry)) (then (return (i32.const 0))))
    (local.set $rva (call $gl32 (i32.add (call $r_base) (local.get $data_entry))))
    (local.set $wa (call $g2w (i32.add (call $r_base) (local.get $rva))))
    (block $at_entry (loop $skip
      (br_if $at_entry (i32.ge_u (local.get $i) (local.get $idx)))
      (local.set $entry_len (i32.load16_u (local.get $wa)))
      (local.set $wa (i32.add (local.get $wa)
        (i32.add (i32.const 2) (i32.shl (local.get $entry_len) (i32.const 1)))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $skip)))
    (local.set $entry_len (i32.load16_u (local.get $wa)))
    (local.set $wa (i32.add (local.get $wa) (i32.const 2)))
    (if (i32.eqz (local.get $entry_len)) (then (return (i32.const 0))))
    (local.set $copy (local.get $entry_len))
    (if (i32.ge_u (local.get $copy) (local.get $buf_len))
      (then (local.set $copy (i32.sub (local.get $buf_len) (i32.const 1)))))
    (local.set $j (i32.const 0))
    (block $done (loop $copy_loop
      (br_if $done (i32.ge_u (local.get $j) (local.get $copy)))
      (i32.store16
        (i32.add (local.get $buf_wa) (i32.shl (local.get $j) (i32.const 1)))
        (i32.load16_u (i32.add (local.get $wa) (i32.shl (local.get $j) (i32.const 1)))))
      (local.set $j (i32.add (local.get $j) (i32.const 1)))
      (br $copy_loop)))
    (i32.store16 (i32.add (local.get $buf_wa) (i32.shl (local.get $copy) (i32.const 1))) (i32.const 0))
    (local.get $copy))

  ;; Skip a UTF-16LE null-terminated string. Returns WASM address past null.
  (func $dlg_skip_sz (param $wa i32) (result i32)
    (block $done (loop $scan
      (if (i32.eqz (i32.load16_u (local.get $wa)))
        (then (return (i32.add (local.get $wa) (i32.const 2)))))
      (local.set $wa (i32.add (local.get $wa) (i32.const 2)))
      (br $scan)))
    (local.get $wa))

  ;; Convert UTF-16LE OrdOrString at WASM addr $wa to ASCII in guest buffer.
  ;; Returns guest ptr to NUL-terminated ASCII string (heap-allocated), or 0 if null/ordinal.
  ;; Also advances $wa past the field (caller must use returned $wa_out).
  ;; out[0] = guest text ptr (or 0), out[1] = new $wa position
  ;; We use two return values via a scratch global pair.
  (global $dlg_text_ptr (mut i32) (i32.const 0))
  (global $dlg_text_wa  (mut i32) (i32.const 0))
  (func $dlg_read_text (param $wa i32)
    (local $ch i32) (local $len i32) (local $start i32) (local $buf i32) (local $buf_wa i32) (local $j i32)
    (local.set $ch (i32.load16_u (local.get $wa)))
    ;; null → skip 2 bytes, return 0
    (if (i32.eqz (local.get $ch))
      (then
        (global.set $dlg_text_ptr (i32.const 0))
        (global.set $dlg_text_wa (i32.add (local.get $wa) (i32.const 2)))
        (return)))
    ;; ordinal (0xFFFF) → skip 4 bytes, return 0
    (if (i32.eq (local.get $ch) (i32.const 0xFFFF))
      (then
        (global.set $dlg_text_ptr (i32.const 0))
        (global.set $dlg_text_wa (i32.add (local.get $wa) (i32.const 4)))
        (return)))
    ;; UTF-16 string — measure length first
    (local.set $start (local.get $wa))
    (local.set $len (i32.const 0))
    (block $m_done (loop $m_loop
      (br_if $m_done (i32.eqz (i32.load16_u (local.get $wa))))
      (local.set $wa (i32.add (local.get $wa) (i32.const 2)))
      (local.set $len (i32.add (local.get $len) (i32.const 1)))
      (br $m_loop)))
    (local.set $wa (i32.add (local.get $wa) (i32.const 2))) ;; skip null
    (global.set $dlg_text_wa (local.get $wa))
    ;; Allocate a guest buffer and encode into the process ANSI page. A page
    ;; with conversion tables may need two bytes per unit; every other page
    ;; keeps the historical one-byte-per-unit buffer and low-byte copy.
    (local.set $j (select (i32.shl (local.get $len) (i32.const 1)) (local.get $len)
      (i32.ne (call $text_decode_code_page) (i32.const 0))))
    (local.set $buf (call $heap_alloc (i32.add (local.get $j) (i32.const 1)))) (local.set $buf_wa (call $g2w (local.get $buf)))
    (local.set $j (call $wide_wa_to_ansi_wa (local.get $start) (local.get $len)
      (local.get $buf_wa) (local.get $j)))
    (i32.store8 (i32.add (local.get $buf_wa) (local.get $j)) (i32.const 0))
    (global.set $dlg_text_ptr (local.get $buf)))

  ;; ---- WND_DLG_RECORDS accessors ----
  ;; Indexed by window slot (same index as WND_RECORDS / CONTROL_TABLE /
  ;; MENU_DATA_TABLE). Each entry is 32 bytes; layout documented in
  ;; 01-header.wat alongside $WND_DLG_RECORDS.

  (func $dlg_record_addr (param $slot i32) (result i32)
    (i32.add (global.get $WND_DLG_RECORDS) (i32.mul (local.get $slot) (i32.const 32))))

  (func $dlg_record_for_hwnd (param $hwnd i32) (result i32)
    (local $slot i32)
    (local.set $slot (call $wnd_table_find (local.get $hwnd)))
    (if (i32.lt_s (local.get $slot) (i32.const 0)) (then (return (i32.const 0))))
    (call $dlg_record_addr (local.get $slot)))

  ;; Convert UTF-16LE OrdOrString at WASM addr $wa into a result value:
  ;;   null      → 0, advances 2 bytes
  ;;   ordinal   → the ordinal value (int), advances 4 bytes
  ;;   string    → guest heap ptr to NUL-terminated ASCII copy, advances past null
  ;; Uses $dlg_text_ptr/$dlg_text_wa globals for the two return values.
  ;; For the "menu" and "class" header fields we need the integer ordinal
  ;; preserved; for the title/control-text path ordinals aren't meaningful
  ;; and are already discarded by $dlg_read_text.
  (func $dlg_read_menu_or_class (param $wa i32)
    (local $ch i32)
    (local.set $ch (i32.load16_u (local.get $wa)))
    (if (i32.eqz (local.get $ch))
      (then
        (global.set $dlg_text_ptr (i32.const 0))
        (global.set $dlg_text_wa (i32.add (local.get $wa) (i32.const 2)))
        (return)))
    (if (i32.eq (local.get $ch) (i32.const 0xFFFF))
      (then
        ;; ordinal — stash the u16 value as-is
        (global.set $dlg_text_ptr (i32.load16_u (i32.add (local.get $wa) (i32.const 2))))
        (global.set $dlg_text_wa (i32.add (local.get $wa) (i32.const 4)))
        (return)))
    ;; Fall through to string handling — reuse $dlg_read_text
    (call $dlg_read_text (local.get $wa)))

  ;; Seed initial focus to the first WS_VISIBLE+WS_TABSTOP+!WS_DISABLED child
  ;; of $dlg_hwnd. Walks WND_RECORDS via $wnd_next_child_slot so the caller
  ;; doesn't need to know whether children were allocated contiguously.
  ;; Used by both resource-driven $dlg_load and WAT-built dialogs like
  ;; $create_findreplace_dialog so Tab/Shift+Tab works without a prior click.
  (func $dlg_seed_focus (param $dlg_hwnd i32)
    (local $slot i32) (local $ch i32) (local $style i32)
    (block $done (loop $walk
      (local.set $slot (call $wnd_next_child_slot (local.get $dlg_hwnd) (local.get $slot)))
      (br_if $done (i32.eq (local.get $slot) (i32.const -1)))
      (local.set $ch (call $wnd_slot_hwnd (local.get $slot)))
      (local.set $style (call $wnd_get_style (local.get $ch)))
      (if (i32.and
            (i32.and (i32.ne (i32.and (local.get $style) (i32.const 0x10000000)) (i32.const 0))   ;; WS_VISIBLE
                     (i32.eqz (i32.and (local.get $style)
                                (i32.shl (i32.const 1) (i32.const 27)))))                       ;; !WS_DISABLED
            (i32.ne (i32.and (local.get $style) (i32.const 0x00010000)) (i32.const 0)))         ;; WS_TABSTOP
        (then
          (call $set_focus (local.get $ch))
          (return)))
      (local.set $slot (i32.add (local.get $slot) (i32.const 1)))
      (br $walk))))

  ;; $dlg_load_impl(dlg_hwnd, dlg_id, wide) → ctrl_count
  ;;
  ;; Single entry point for building a dialog from an RT_DIALOG template.
  ;; Walks the PE resource using the caller's ANSI/UTF-16 named-resource
  ;; encoding (integer IDs are identical), stores the header fields in
  ;; WND_DLG_RECORDS[slot],
  ;; allocates one HWND per control with $next_hwnd, fills CONTROL_TABLE,
  ;; sets CONTROL_GEOM, and sends WM_CREATE with a synthesised
  ;; CREATESTRUCT so native control wndprocs initialise their state.
  ;;
  ;; Returns the number of controls parsed (0 if template not found).
  ;; The caller is expected to have already registered $dlg_hwnd in
  ;; WND_RECORDS via $wnd_table_set — $dlg_load uses the slot index as
  ;; the key into WND_DLG_RECORDS.
  ;; The font a DS_SETFONT template names, created the way USER does:
  ;; lfHeight = -MulDiv(points, 96, 72), the template's weight and italic.
  ;; $face is the template's UTF-16 typeface. Returns 0 for the stock dialog
  ;; font -- an MS Sans Serif alias at 8pt, normal weight, upright -- which
  ;; Win32 controls already draw with and whose 6x13 base the loader uses.
  ;; Win16 has a different default: an explicit template face always owns a
  ;; real font, including 8pt MS Sans Serif; no-font dialogs keep 8x16.
  (func $dlg_template_font (param $face i32) (param $points i32)
        (param $weight i32) (param $italic i32) (result i32)
    (local $buf i32) (local $buf_wa i32) (local $i i32) (local $ch i32)
    (local $font i32)
    (if (i32.le_s (local.get $points) (i32.const 0)) (then (return (i32.const 0))))
    (if (i32.eqz (local.get $weight)) (then (local.set $weight (i32.const 400))))
    (local.set $buf (call $heap_alloc (i32.const 32)))
    (if (i32.eqz (local.get $buf)) (then (return (i32.const 0))))
    (local.set $buf_wa (call $g2w (local.get $buf)))
    (memory.fill (local.get $buf_wa) (i32.const 0) (i32.const 32))
    (block $done (loop $copy
      (br_if $done (i32.ge_u (local.get $i) (i32.const 31)))
      (local.set $ch (i32.load16_u
        (i32.add (local.get $face) (i32.shl (local.get $i) (i32.const 1)))))
      (br_if $done (i32.eqz (local.get $ch)))
      (i32.store8 (i32.add (local.get $buf_wa) (local.get $i))
        (select (local.get $ch) (i32.const 0x3F) (i32.lt_u (local.get $ch) (i32.const 0x80))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $copy)))
    (if (i32.and (i32.eqz (global.get $is_win16)) (i32.eqz (i32.or
          (i32.or (i32.ne (local.get $points) (i32.const 8))
                  (i32.gt_u (local.get $weight) (i32.const 400)))
          (i32.or (i32.ne (local.get $italic) (i32.const 0))
                  (i32.eqz (call $gdi_bitmap_font_face_matches (local.get $buf_wa)
                    (region.addr $GDI_BITMAP_FONT_STATIC 0x0AC)))))))
      (then
        (call $heap_free (local.get $buf))
        (return (i32.const 0))))
    (local.set $font (call $gdi_font_create
      (i32.sub (i32.const 0)
        (i32.div_u (i32.add (i32.mul (local.get $points) (i32.const 96)) (i32.const 36))
          (i32.const 72)))
      (local.get $weight) (local.get $italic) (local.get $buf_wa)))
    (if (local.get $font)
      (then (call $gdi_bitmap_font_bind (local.get $font) (local.get $buf_wa))))
    (call $heap_free (local.get $buf))
    (local.get $font))

  ;; Dialog base units of $font, as USER computes them: the height is
  ;; tmHeight, the width the average of the 52 letters rounded half up,
  ;; ((extent("A..Za..z") / 26) + 1) / 2. Returns x | y<<16, or 0 when the
  ;; font cannot be measured.
  (func $dlg_font_base_units (param $font i32) (result i32)
    (local $hdc i32) (local $old i32) (local $buf i32) (local $buf_wa i32)
    (local $i i32) (local $height i32) (local $extent i32)
    (local.set $hdc (call $gdi_screen_dc_alloc))
    (if (i32.eqz (local.get $hdc)) (then (return (i32.const 0))))
    (local.set $buf (call $heap_alloc (i32.const 52)))
    (if (i32.eqz (local.get $buf))
      (then
        (drop (call $gdi_dc_delete (local.get $hdc)))
        (return (i32.const 0))))
    (local.set $buf_wa (call $g2w (local.get $buf)))
    (block $done (loop $fill
      (br_if $done (i32.ge_u (local.get $i) (i32.const 26)))
      (i32.store8 (i32.add (local.get $buf_wa) (local.get $i))
        (i32.add (i32.const 0x41) (local.get $i)))
      (i32.store8 (i32.add (local.get $buf_wa) (i32.add (local.get $i) (i32.const 26)))
        (i32.add (i32.const 0x61) (local.get $i)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $fill)))
    (local.set $old (call $gdi_native_select_object (local.get $hdc) (local.get $font)))
    (local.set $height (i32.and (call $host_get_text_metrics (local.get $hdc)) (i32.const 0xFFFF)))
    (local.set $extent (call $host_measure_text (local.get $hdc) (local.get $buf_wa)
      (i32.const 52) (i32.const 0)))
    (if (local.get $old)
      (then (drop (call $gdi_native_select_object (local.get $hdc) (local.get $old)))))
    (drop (call $gdi_dc_delete (local.get $hdc)))
    (call $heap_free (local.get $buf))
    (if (i32.or (i32.eqz (local.get $height)) (i32.eqz (local.get $extent)))
      (then (return (i32.const 0))))
    (i32.or
      (i32.shr_u (i32.add (i32.div_u (local.get $extent) (i32.const 26)) (i32.const 1))
        (i32.const 1))
      (i32.shl (local.get $height) (i32.const 16))))

  ;; Indirect templates can be owned by the system heap (real COMCTL32 builds
  ;; property pages there). The parser below consumes linear input. Marshal
  ;; exactly the declared template into invocation-owned private storage before
  ;; it can call a control procedure; never return a mirror of shared memory.
  ;; A zero result rejects an unterminated/out-of-range template or allocation
  ;; failure. All lengths come from the standard/extended template grammar.
  (func $dlg_shared_field_end (param $p i32) (param $ordinal i32) (result i32)
    (local $ch i32)
    (loop $scan
      (if (i32.eqz (call $shared_heap_address (i32.add (local.get $p) (i32.const 1))))
        (then (return (i32.const 0))))
      (local.set $ch (call $gl16 (local.get $p)))
      (local.set $p (i32.add (local.get $p) (i32.const 2)))
      (if (i32.eqz (local.get $ch)) (then (return (local.get $p))))
      (if (i32.and (local.get $ordinal) (i32.eq (local.get $ch) (i32.const 0xFFFF)))
        (then
          (if (i32.eqz (call $shared_heap_address (i32.add (local.get $p) (i32.const 1))))
            (then (return (i32.const 0))))
          (return (i32.add (local.get $p) (i32.const 2)))))
      ;; Only the first WORD can be an ordinal marker.
      (local.set $ordinal (i32.const 0))
      (br $scan))
    (i32.const 0))

  (func $dlg_shared_template_copy (param $start i32) (result i32)
    (local $p i32) (local $ex i32) (local $style i32) (local $count i32)
    (local $i i32) (local $len i32) (local $copy i32) (local $wa i32)
    (if (i32.eqz (call $shared_heap_address (i32.add (local.get $start) (i32.const 25))))
      (then (return (i32.const 0))))
    (local.set $ex (i32.and
      (i32.eq (call $gl16 (local.get $start)) (i32.const 1))
      (i32.eq (call $gl16 (i32.add (local.get $start) (i32.const 2))) (i32.const 0xFFFF))))
    (local.set $style (call $gl32 (i32.add (local.get $start)
      (select (i32.const 12) (i32.const 0) (local.get $ex)))))
    (local.set $count (call $gl16 (i32.add (local.get $start)
      (select (i32.const 16) (i32.const 8) (local.get $ex)))))
    (local.set $p (i32.add (local.get $start) (select (i32.const 26) (i32.const 18) (local.get $ex))))
    ;; Menu and class are OrdOrString; caption and typeface are strings.
    (local.set $p (call $dlg_shared_field_end (local.get $p) (i32.const 1)))
    (if (i32.eqz (local.get $p)) (then (return (i32.const 0))))
    (local.set $p (call $dlg_shared_field_end (local.get $p) (i32.const 1)))
    (if (i32.eqz (local.get $p)) (then (return (i32.const 0))))
    (local.set $p (call $dlg_shared_field_end (local.get $p) (i32.const 0)))
    (if (i32.eqz (local.get $p)) (then (return (i32.const 0))))
    (if (i32.and (local.get $style) (i32.const 0x40)) (then
      (local.set $p (i32.add (local.get $p) (select (i32.const 6) (i32.const 2) (local.get $ex))))
      (local.set $p (call $dlg_shared_field_end (local.get $p) (i32.const 0)))
      (if (i32.eqz (local.get $p)) (then (return (i32.const 0))))))
    (block $done (loop $items
      (br_if $done (i32.ge_u (local.get $i) (local.get $count)))
      (local.set $p (i32.and (i32.add (local.get $p) (i32.const 3)) (i32.const -4)))
      (local.set $p (i32.add (local.get $p) (select (i32.const 24) (i32.const 18) (local.get $ex))))
      (local.set $p (call $dlg_shared_field_end (local.get $p) (i32.const 1)))
      (if (i32.eqz (local.get $p)) (then (return (i32.const 0))))
      (local.set $p (call $dlg_shared_field_end (local.get $p) (i32.const 1)))
      (if (i32.eqz (local.get $p)) (then (return (i32.const 0))))
      (if (i32.eqz (call $shared_heap_address (i32.add (local.get $p) (i32.const 1))))
        (then (return (i32.const 0))))
      (local.set $p (i32.add (local.get $p) (i32.add (i32.const 2) (call $gl16 (local.get $p)))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $items)))
    (if (i32.eqz (call $shared_heap_address (i32.sub (local.get $p) (i32.const 1))))
      (then (return (i32.const 0))))
    (local.set $len (i32.sub (local.get $p) (local.get $start)))
    (local.set $copy (call $heap_alloc (local.get $len)))
    (if (i32.eqz (local.get $copy)) (then (return (i32.const 0))))
    (local.set $wa (call $g2w (local.get $copy)))
    (local.set $i (i32.const 0))
    (loop $bytes
      (i32.store8 (i32.add (local.get $wa) (local.get $i))
        (call $gl8 (i32.add (local.get $start) (local.get $i))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $bytes (i32.lt_u (local.get $i) (local.get $len))))
    (local.get $copy))

  (func $dlg_load_impl
      (param $dlg_hwnd i32) (param $dlg_id i32) (param $wide i32) (result i32)
    (local $data_entry i32) (local $rva i32) (local $wa i32) (local $p i32)
    (local $style i32) (local $ex_style i32) (local $ctrl_count i32)
    (local $dlg_x i32) (local $dlg_y i32) (local $dlg_cx i32) (local $dlg_cy i32)
    (local $title_ptr i32) (local $title_wa i32) (local $menu_key i32) (local $dialog_class_ptr i32)
    (local $tmpl_slot i32)
    (local $dlg_slot i32) (local $dlg_rec i32) (local $dlg_key i32)
    (local $i i32) (local $ctrl_hwnd i32) (local $ctrl_slot i32) (local $ctrl_rec i32)
    (local $cx i32) (local $cy i32) (local $cw i32) (local $ch i32)
    (local $is_ex i32) (local $ctrl_style i32) (local $ctrl_ex i32) (local $ctrl_id i32)
    (local $class_val i32) (local $class_enum i32) (local $class_ptr i32) (local $class_wa i32)
    (local $custom_wndproc i32) (local $native_tab i32)
    (local $text_ptr i32) (local $text_wa i32) (local $text_ord i32) (local $cs i32) (local $cs_wa i32)
    (local $base_x i32) (local $base_y i32)
    (local $font_pts i32) (local $font_weight i32) (local $font_italic i32)
    (local $dlg_font i32) (local $font_units i32)
    (local $nc_w i32) (local $nc_h i32) (local $template_copy i32) (local $template_guest i32)
    ;; Win16 USER uses the classic 8x16 SYSTEM_FONT dialog base. Win32
    ;; dialogs in this runtime use the measured 8pt MS Sans Serif 6x13 base.
    (local.set $base_x
      (select (i32.const 8) (i32.const 6) (global.get $is_win16)))
    (local.set $base_y
      (select (i32.const 16) (i32.const 13) (global.get $is_win16)))
    ;; Find the dialog slot — caller must have inserted it already
    (local.set $dlg_slot (call $wnd_table_find (local.get $dlg_hwnd)))
    (if (i32.lt_s (local.get $dlg_slot) (i32.const 0)) (then (return (i32.const 0))))
    (local.set $dlg_rec (call $dlg_record_addr (local.get $dlg_slot)))
    (if (global.get $dlg_indirect_template_ptr)
      (then
        (local.set $dlg_key (i32.const 0))
        (local.set $template_guest (global.get $dlg_indirect_template_ptr))
        (global.set $dlg_indirect_template_ptr (i32.const 0))
        (if (call $shared_heap_address (local.get $template_guest)) (then
          (local.set $template_copy (call $dlg_shared_template_copy (local.get $template_guest)))
          (if (i32.eqz (local.get $template_copy)) (then (return (i32.const 0))))
          (local.set $template_guest (local.get $template_copy))))
        (local.set $wa (call $g2w (local.get $template_guest))))
      (else
        ;; Walk PE directory; also captures $rsrc_matched_eid for named entries.
        (if (local.get $wide)
          (then
            (local.set $data_entry
              (call $find_resource_w (i32.const 5) (local.get $dlg_id))))
          (else
            (local.set $data_entry
              (call $find_resource (i32.const 5) (local.get $dlg_id)))))
        (if (i32.eqz (local.get $data_entry)) (then (return (i32.const 0))))
        (local.set $dlg_key (global.get $rsrc_matched_eid))
        ;; Read RVA from data entry → WASM linear address of template
        (local.set $rva (call $gl32 (i32.add (call $r_base) (local.get $data_entry))))
        (local.set $wa (call $g2w (i32.add (call $r_base) (local.get $rva))))))
    (local.set $p (local.get $wa))
    ;; Detect DIALOGEX: sig=1 at +0, ver=0xFFFF at +2
    (local.set $is_ex (i32.and
      (i32.eq (i32.load16_u (local.get $p)) (i32.const 1))
      (i32.eq (i32.load16_u (i32.add (local.get $p) (i32.const 2))) (i32.const 0xFFFF))))
    ;; Header: style, exStyle
    (if (local.get $is_ex)
      (then
        ;; DIALOGEX: dlgVer(2) + signature(2) + helpID(4) + exStyle(4) + style(4)
        (local.set $ex_style (i32.load (i32.add (local.get $p) (i32.const 8))))
        (local.set $style    (i32.load (i32.add (local.get $p) (i32.const 12))))
        (local.set $p (i32.add (local.get $p) (i32.const 16))))
      (else
        ;; DLGTEMPLATE: style(4) + exStyle(4)
        (local.set $style    (i32.load (local.get $p)))
        (local.set $ex_style (i32.load (i32.add (local.get $p) (i32.const 4))))
        (local.set $p (i32.add (local.get $p) (i32.const 8)))))
    ;; cdit(2) + x(2) + y(2) + cx(2) + cy(2)
    (local.set $ctrl_count (i32.load16_u (local.get $p)))
    (local.set $dlg_x  (i32.load16_s (i32.add (local.get $p) (i32.const 2))))
    (local.set $dlg_y  (i32.load16_s (i32.add (local.get $p) (i32.const 4))))
    (local.set $dlg_cx (i32.load16_s (i32.add (local.get $p) (i32.const 6))))
    (local.set $dlg_cy (i32.load16_s (i32.add (local.get $p) (i32.const 8))))
    (local.set $p (i32.add (local.get $p) (i32.const 10)))
    ;; Menu (OrdOrString) — may be int id or guest ASCII copy
    (call $dlg_read_menu_or_class (local.get $p))
    (local.set $menu_key (global.get $dlg_text_ptr))
    (local.set $p (global.get $dlg_text_wa))
    ;; Class (OrdOrString). A named custom dialog class inherits the same
    ;; registered-class state as a window created through CreateWindowExA.
    ;; GoldSrc's HalfLifeLauncher class supplies application-owned dialog
    ;; state. Skipping it made resize helpers treat the owner-drawn menu as a
    ;; default dialog and overwrite its painted background with COLOR_BTNFACE.
    (call $dlg_read_menu_or_class (local.get $p))
    (local.set $dialog_class_ptr (global.get $dlg_text_ptr))
    (local.set $p (global.get $dlg_text_wa))
    ;; Ordinal class atoms fit below the guest heap. Only named classes can
    ;; participate in the registered-class lookup helpers.
    (global.set $dlg_tmpl_class_wndproc (i32.const 0))
    (if (i32.ge_u (local.get $dialog_class_ptr) (i32.const 0x10000))
      (then
        ;; The named class's WNDPROC is the dialog's own procedure when the
        ;; creator passes no DLGPROC (calc's "SciCalc").
        (local.set $tmpl_slot (call $class_find_slot
          (call $class_name_key (local.get $dialog_class_ptr))))
        (if (i32.and (i32.ge_s (local.get $tmpl_slot) (i32.const 0))
                     (i32.lt_u (local.get $tmpl_slot) (global.get $MAX_CLASSES)))
          (then (global.set $dlg_tmpl_class_wndproc
            (i32.load offset=4 (call $class_wndclass_addr (local.get $tmpl_slot))))))
        (call $wnd_set_class_bg_brush_from_name
          (local.get $dlg_hwnd) (local.get $dialog_class_ptr))
        (call $wnd_set_class_cursor_from_name
          (local.get $dlg_hwnd) (local.get $dialog_class_ptr))
        (call $wnd_set_class_slot_from_name
          (local.get $dlg_hwnd) (local.get $dialog_class_ptr))
        (call $wnd_set_own_dc_from_name
          (local.get $dlg_hwnd) (local.get $dialog_class_ptr))
        (call $heap_free (local.get $dialog_class_ptr))))
    ;; Title (UTF-16 sz)
    (call $dlg_read_text (local.get $p))
    (local.set $title_ptr (global.get $dlg_text_ptr))
    (local.set $p (global.get $dlg_text_wa))
    ;; DS_SETFONT (0x40): the template names the font its dialog units are
    ;; measured in. Anything but the stock 8pt MS Sans Serif gets created,
    ;; measured into this dialog's base units, and installed on every control.
    (if (i32.and (local.get $style) (i32.const 0x40))
      (then
        (local.set $font_pts (i32.load16_u (local.get $p)))
        (local.set $p (i32.add (local.get $p) (i32.const 2)))  ;; pointsize
        (if (local.get $is_ex)
          (then
            (local.set $font_weight (i32.load16_u (local.get $p)))
            (local.set $font_italic (i32.load8_u offset=2 (local.get $p)))
            (local.set $p (i32.add (local.get $p) (i32.const 4)))))  ;; weight+italic+charset
        (block
            (local.set $dlg_font (call $dlg_template_font (local.get $p)
              (local.get $font_pts) (local.get $font_weight) (local.get $font_italic)))
            (if (local.get $dlg_font)
              (then
                (local.set $font_units (call $dlg_font_base_units (local.get $dlg_font)))
                (if (local.get $font_units)
                  (then
                    (local.set $base_x (i32.and (local.get $font_units) (i32.const 0xFFFF)))
                    (local.set $base_y (i32.shr_u (local.get $font_units) (i32.const 16)))))
                (call $dialog_font_set (local.get $dlg_slot)
                  (local.get $dlg_font) (local.get $font_units)))))
        (local.set $p (call $dlg_skip_sz (local.get $p)))))  ;; typeface
    ;; Propagate dialog style onto the hwnd so $wnd_get_style sees it —
    ;; needed by $defwndproc_do_ncpaint to recognise WS_CAPTION and draw
    ;; the title bar + sysbuttons. Without this, modal dialogs open but
    ;; ncpaint returns early and the back-canvas has no chrome.
    (drop (call $wnd_set_style (local.get $dlg_hwnd) (local.get $style)))
    ;; Also publish the title so $defwndproc_do_ncpaint can draw it in the
    ;; caption bar. $title_ptr is a guest heap pointer from $dlg_read_text.
    (if (local.get $title_ptr)
      (then
        (local.set $title_wa (call $g2w (local.get $title_ptr)))
        (call $title_table_set (local.get $dlg_hwnd)
          (local.get $title_wa) (call $strlen (local.get $title_wa)))))
    ;; Stash header in WND_DLG_RECORDS[slot]
    (i32.store         (local.get $dlg_rec) (local.get $dlg_key))
    (i32.store offset=4  (local.get $dlg_rec) (local.get $style))
    (i32.store offset=8  (local.get $dlg_rec) (local.get $ex_style))
    (i32.store16 offset=12 (local.get $dlg_rec) (local.get $dlg_x))
    (i32.store16 offset=14 (local.get $dlg_rec) (local.get $dlg_y))
    (i32.store16 offset=16 (local.get $dlg_rec) (local.get $dlg_cx))
    (i32.store16 offset=18 (local.get $dlg_rec) (local.get $dlg_cy))
    (i32.store offset=20 (local.get $dlg_rec) (local.get $title_ptr))
    (i32.store offset=24 (local.get $dlg_rec) (local.get $menu_key))
    (i32.store offset=28 (local.get $dlg_rec) (local.get $ctrl_count))
    ;; A DLGTEMPLATE may name a menu, and a top-level dialog then owns a real
    ;; menu bar. The geometry below already reserves the 18px row for it; the
    ;; menu itself was never loaded, so the row rendered as a bare grey strip
    ;; and none of its commands existed (Moraff's Jiggler puts its entire
    ;; game menu on such a dialog). Load it here on the same terms SetMenu
    ;; uses. A child dialog page has no chrome of its own and keeps none.
    (if (i32.and
          (i32.ne (local.get $menu_key) (i32.const 0))
          (i32.eqz (i32.and (local.get $style) (i32.const 0x40000000))))
      (then
        (call $menu_load (local.get $dlg_hwnd) (local.get $menu_key))
        (call $host_set_menu (local.get $dlg_hwnd) (local.get $menu_key))))
    ;; Dialog HWNDs are real windows too. DLGTEMPLATE cx/cy describe the
    ;; client area for top-level dialogs, while CONTROL_GEOM describes the
    ;; whole window. Add the same approximate non-client extents used by the
    ;; renderer (frame/caption and optional menu), otherwise NCCALCSIZE removes
    ;; chrome from an already-client-sized rect. Apps that center the dialog
    ;; from GetWindowRect then preserve that undersized rect, clipping the
    ;; bottom row of controls (pinball's Player Controls buttons).
    ;;
    ;; A child dialog with no frame style (the usual property-sheet or wizard
    ;; page) has no chrome, so its template size is its window size. A child
    ;; that asks for chrome gets it, exactly as CreateDialog's
    ;; AdjustWindowRectEx does on Windows and as $defwndproc_do_nccalcsize
    ;; then takes it back out: WS_CAPTION reserves the same frame and caption
    ;; as a top-level dialog (a child never has a menu bar), and a lone
    ;; WS_BORDER/WS_DLGFRAME is the 1px simple child border. Leaving the
    ;; captioned child at its template size cut ~26px off its client area:
    ;; InstallShield 3's WS_CHILD|WS_CAPTION "Setup" progress dialog lost the
    ;; lower two thirds of its Cancel button.
    (local.set $nc_w (i32.const 0))
    (local.set $nc_h (i32.const 0))
    (if (i32.eqz (i32.and (local.get $style) (i32.const 0x40000000)))
      (then
        (local.set $nc_w (select (i32.const 5) (i32.const 8) (global.get $is_win16)))
        (local.set $nc_h
          (i32.add
            (select (i32.const 24) (i32.const 30) (global.get $is_win16))
            (select (i32.const 18) (i32.const 0)
              (i32.ne (local.get $menu_key) (i32.const 0))))))
      (else
        (if (i32.eq (i32.and (local.get $style) (i32.const 0x00C00000)) (i32.const 0x00C00000))
          (then
            (local.set $nc_w (select (i32.const 5) (i32.const 8) (global.get $is_win16)))
            (local.set $nc_h (select (i32.const 24) (i32.const 30) (global.get $is_win16))))
          (else
            (if (i32.ne (i32.and (local.get $style) (i32.const 0x00C00000)) (i32.const 0))
              (then
                (local.set $nc_w (i32.const 2))
                (local.set $nc_h (i32.const 2))))))))
    (call $ctrl_geom_set (local.get $dlg_slot)
      (i32.div_u (i32.mul (local.get $dlg_x) (local.get $base_x)) (i32.const 4))
      (i32.div_u (i32.add (i32.mul (local.get $dlg_y) (local.get $base_y)) (i32.const 4)) (i32.const 8))
      (i32.add
        (i32.div_u (i32.mul (local.get $dlg_cx) (local.get $base_x)) (i32.const 4))
        (local.get $nc_w))
      (i32.add
        (i32.div_u (i32.add (i32.mul (local.get $dlg_cy) (local.get $base_y)) (i32.const 4)) (i32.const 8))
        (local.get $nc_h)))
    ;; Allocate one CREATESTRUCT on the heap, reused for every control
    (local.set $cs (call $heap_alloc (i32.const 48)))
    (local.set $cs_wa (call $g2w (local.get $cs)))
    ;; Iterate DLGITEMTEMPLATE entries
    (local.set $i (i32.const 0))
    (block $done (loop $ctrl_loop
      (br_if $done (i32.ge_u (local.get $i) (local.get $ctrl_count)))
      ;; DWORD-align
      (local.set $p (i32.and (i32.add (local.get $p) (i32.const 3)) (i32.const -4)))
      (if (local.get $is_ex)
        (then
          ;; helpId(4) + exStyle(4) + style(4) + x,y,cx,cy + id(4)
          (local.set $ctrl_ex    (i32.load (i32.add (local.get $p) (i32.const 4))))
          (local.set $ctrl_style (i32.load (i32.add (local.get $p) (i32.const 8))))
          (local.set $cx (i32.load16_s (i32.add (local.get $p) (i32.const 12))))
          (local.set $cy (i32.load16_s (i32.add (local.get $p) (i32.const 14))))
          (local.set $cw (i32.load16_s (i32.add (local.get $p) (i32.const 16))))
          (local.set $ch (i32.load16_s (i32.add (local.get $p) (i32.const 18))))
          (local.set $ctrl_id (i32.load (i32.add (local.get $p) (i32.const 20))))
          (local.set $p (i32.add (local.get $p) (i32.const 24))))
        (else
          ;; style(4) + exStyle(4) + x,y,cx,cy + id(2)
          (local.set $ctrl_style (i32.load (local.get $p)))
          (local.set $ctrl_ex    (i32.load (i32.add (local.get $p) (i32.const 4))))
          (local.set $cx (i32.load16_s (i32.add (local.get $p) (i32.const 8))))
          (local.set $cy (i32.load16_s (i32.add (local.get $p) (i32.const 10))))
          (local.set $cw (i32.load16_s (i32.add (local.get $p) (i32.const 12))))
          (local.set $ch (i32.load16_s (i32.add (local.get $p) (i32.const 14))))
          (local.set $ctrl_id (i32.load16_u (i32.add (local.get $p) (i32.const 16))))
          (local.set $p (i32.add (local.get $p) (i32.const 18)))))
      ;; className: int (0xFFFF + u16 ordinal) → Win32 builtin class enum,
      ;; or a UTF-16 string. Treat RichEdit* as edit-like enough for
      ;; installer license pages; EM_STREAMIN is handled by $edit_wndproc.
      ;; 0x80=Button,0x81=Edit,0x82=Static,0x83=ListBox,0x84=ScrollBar,0x85=ComboBox
      (local.set $class_enum (i32.const 0))
      (local.set $class_ptr (i32.const 0))
      (local.set $custom_wndproc (i32.const 0))
      (local.set $native_tab (i32.const 0))
      (if (i32.eq (i32.load16_u (local.get $p)) (i32.const 0xFFFF))
        (then
          (local.set $class_val (i32.load16_u (i32.add (local.get $p) (i32.const 2))))
          (local.set $class_ptr (local.get $class_val))
          (if (i32.eq (local.get $class_val) (i32.const 0x80)) (then (local.set $class_enum (i32.const 1))))
          (if (i32.eq (local.get $class_val) (i32.const 0x81)) (then (local.set $class_enum (i32.const 2))))
          (if (i32.eq (local.get $class_val) (i32.const 0x82)) (then (local.set $class_enum (i32.const 3))))
          (if (i32.eq (local.get $class_val) (i32.const 0x83)) (then (local.set $class_enum (i32.const 4))))
          (if (i32.eq (local.get $class_val) (i32.const 0x85)) (then (local.set $class_enum (i32.const 5))))
          (if (i32.eq (local.get $class_val) (i32.const 0x84)) (then (local.set $class_enum (i32.const 7))))
          (local.set $p (call $dlg_skip_ord_or_sz (local.get $p))))
        (else
          ;; UTF-16 string classes. Templates may name both builtin classes
          ;; ("ListBox") and common controls ("msctls_progress32").
          (if (call $wide_ascii_eq (local.get $p) (region.addr $CLASS_NAME_STRINGS 0x000))
            (then (local.set $class_enum (i32.const 1))))
          (if (call $wide_ascii_eq (local.get $p) (region.addr $CLASS_NAME_STRINGS 0x008))
            (then (local.set $class_enum (i32.const 2))))
          (if (call $wide_ascii_eq (local.get $p) (region.addr $CLASS_NAME_STRINGS 0x00D))
            (then (local.set $class_enum (i32.const 3))))
          (if (call $wide_ascii_eq (local.get $p) (region.addr $CLASS_NAME_STRINGS 0x014))
            (then (local.set $class_enum (i32.const 4))))
          (if (call $wide_ascii_eq (local.get $p) (region.addr $CLASS_NAME_STRINGS 0x01C))
            (then (local.set $class_enum (i32.const 7))))
          (if (call $wide_ascii_eq (local.get $p) (region.addr $CLASS_NAME_STRINGS 0x026))
            (then (local.set $class_enum (i32.const 5))))
          (if (call $wide_ascii_prefix_eq (local.get $p) (region.addr $CLASS_NAME_STRINGS 0x02F))
            (then (local.set $class_enum (i32.const 17))))
          (if (call $wide_ascii_prefix_eq (local.get $p) (region.addr $CLASS_NAME_STRINGS 0x06A)) ;; SysTreeView32
            (then (local.set $class_enum (i32.const 8))))
          (if (call $wide_ascii_prefix_eq (local.get $p) (region.addr $CLASS_NAME_STRINGS 0x041))
            (then (local.set $class_enum (i32.const 18))))
          (if (call $wide_ascii_eq (local.get $p) (region.addr $CLASS_NAME_STRINGS 0x050))
            (then (local.set $class_enum (i32.const 19))))
          (if (call $wide_ascii_prefix_eq (local.get $p) (region.addr $CLASS_NAME_STRINGS 0x058))
            (then (local.set $class_enum (i32.const 19))))
          (if (call $wide_ascii_eq (local.get $p) (region.addr $CLASS_NAME_STRINGS 0x078))
            (then (local.set $class_enum (i32.const 28))))
          ;; "RichEdit", "RichEdit20A", etc. Compare the first four chars
          ;; case-insensitively: r i c h.
          (if (i32.and
                (i32.eq (i32.or (i32.load16_u (local.get $p)) (i32.const 0x20)) (i32.const 0x72))
                (i32.and
                  (i32.eq (i32.or (i32.load16_u (i32.add (local.get $p) (i32.const 2))) (i32.const 0x20)) (i32.const 0x69))
                  (i32.and
                    (i32.eq (i32.or (i32.load16_u (i32.add (local.get $p) (i32.const 4))) (i32.const 0x20)) (i32.const 0x63))
                    (i32.eq (i32.or (i32.load16_u (i32.add (local.get $p) (i32.const 6))) (i32.const 0x20)) (i32.const 0x68)))))
            (then (local.set $class_enum (i32.const 2))))
          ;; Preserve named application control classes. Resource dialogs can
          ;; use custom registered classes (Sound Recorder's shadowframe,
          ;; noflicker, and wave display controls); routing those through the
          ;; native-control sentinel suppresses their real WM_CREATE/WM_PAINT.
          (call $dlg_read_text (local.get $p))
          (local.set $class_ptr (global.get $dlg_text_ptr))
          (local.set $class_wa (call $g2w (local.get $class_ptr)))
          (local.set $p (global.get $dlg_text_wa))
          ;; Dialog-template common controls bypass CreateWindowExA. Preserve
          ;; the registered COMCTL32 SysTabControl32 proc, but mark the HWND so
          ;; WAT can mirror TCM_* state and paint full-height Win98 tab chrome.
          (if (i32.and
                (i32.ge_u (local.get $class_ptr) (i32.const 0x10000))
                (i32.and
                  (i32.eq
                    (i32.or (i32.load (local.get $class_wa)) (i32.const 0x20202020))
                    (i32.const 0x74737973)) ;; "syst"
                  (i32.eq
                    (i32.or (i32.load offset=4 (local.get $class_wa)) (i32.const 0x20202020))
                    (i32.const 0x6f636261)))) ;; "abco"
            (then (local.set $native_tab (i32.const 1))))
          (if (i32.and
                (i32.eqz (local.get $class_enum))
                (i32.ne (local.get $class_ptr) (i32.const 0)))
            (then
              (local.set $custom_wndproc
                (call $class_table_lookup
                  (call $class_name_key (local.get $class_ptr))))
              ;; A class built on a native control's GWL_WNDPROC is that control.
              (local.set $class_enum (call $wndproc_ctrl_kind (local.get $custom_wndproc)))
              (if (local.get $class_enum) (then (local.set $custom_wndproc (i32.const 0))))))))
      ;; Text (UTF-16 → ASCII in heap). Preserve resource ordinals for image
      ;; statics: SS_ICON templates encode MAKEINTRESOURCE in lpszName.
      (local.set $text_ord (i32.const 0))
      (if (i32.eq (i32.load16_u (local.get $p)) (i32.const 0xFFFF))
        (then
          (local.set $text_ord
            (i32.load16_u (i32.add (local.get $p) (i32.const 2))))))
      (call $dlg_read_text (local.get $p))
      (local.set $text_ptr (global.get $dlg_text_ptr))
      (local.set $p (global.get $dlg_text_wa))
      ;; Extra data: u16 len followed by len bytes
      (local.set $p (i32.add (local.get $p)
        (i32.add (i32.const 2) (i32.load16_u (local.get $p)))))
      ;; Allocate control HWND
      (local.set $ctrl_hwnd (global.get $next_hwnd))
      (global.set $next_hwnd (i32.add (global.get $next_hwnd) (i32.const 1)))
      (call $wnd_table_set (local.get $ctrl_hwnd)
        (select (local.get $custom_wndproc) (global.get $WNDPROC_CTRL_NATIVE)
          (local.get $custom_wndproc)))
      (drop (call $wnd_set_style (local.get $ctrl_hwnd) (local.get $ctrl_style)))
      (call $wnd_set_parent (local.get $ctrl_hwnd) (local.get $dlg_hwnd))
      ;; The dialog manager keeps resource order as front-to-back tab/z
      ;; order: the first item is above later overlapping items. A normal
      ;; CreateWindow call inserts each new child at HWND_TOP, so explicitly
      ;; append template children at HWND_BOTTOM instead. CD Player depends on
      ;; this for its wide owner-draw Play button, which overlaps the LED
      ;; control declared eight items later in the resource.
      (call $wnd_z_set_after (local.get $ctrl_hwnd) (i32.const 1)) ;; HWND_BOTTOM
      ;; A named control in a dialog template is still a real window of its
      ;; registered class. CreateWindowExA resolves these per-window class
      ;; properties before WM_CREATE; the template path must do the same.
      ;; CD Player's SJE_LEDClass is CS_OWNDC and selects its font/text colour
      ;; once from WM_CREATE. Losing that private DC makes every later time
      ;; display draw with the default black text on its black background.
      ;; SJE_TextClass likewise relies on its class brush to erase an older,
      ;; longer title before repainting a shorter one.
      (if (i32.and
            (i32.ne (local.get $custom_wndproc) (i32.const 0))
            (i32.ge_u (local.get $class_ptr) (i32.const 0x10000)))
        (then
          (call $wnd_set_class_bg_brush_from_name
            (local.get $ctrl_hwnd) (local.get $class_ptr))
          (call $wnd_set_class_cursor_from_name
            (local.get $ctrl_hwnd) (local.get $class_ptr))
          (call $wnd_set_class_slot_from_name
            (local.get $ctrl_hwnd) (local.get $class_ptr))
          (call $wnd_set_own_dc_from_name
            (local.get $ctrl_hwnd) (local.get $class_ptr))))
      (local.set $ctrl_slot (call $wnd_table_find (local.get $ctrl_hwnd)))
      (if (i32.ge_s (local.get $ctrl_slot) (i32.const 0))
        (then
          (call $ctrl_table_set (local.get $ctrl_slot)
            (local.get $class_enum) (local.get $ctrl_id))
          (if (local.get $native_tab)
            (then (call $tab_native_mark_slot
              (local.get $ctrl_slot) (i32.const 1))))
          (call $ctrl_set_ex_style (local.get $ctrl_hwnd) (local.get $ctrl_ex))
          ;; Per-control text is owned by each wndproc's state struct
          ;; (ButtonState.text_buf_ptr etc.) — populated from
          ;; CREATESTRUCT.lpszName in WM_CREATE below. Renderer reads
          ;; live text via existing button_get_text / edit / static
          ;; accessors, so we don't need to stash a parallel copy in
          ;; CONTROL_TABLE.
          ;; DLU → pixel geometry. Win16 uses the classic 8x16 SYSTEM_FONT
          ;; base; Win32 uses the measured 8pt MS Sans Serif 6x13 base
          ;; (test/fixtures/font-metrics.json). The +4 rounds the vertical
          ;; MulDiv; truncating turns the canonical 14-DLU Win32 button into
          ;; 22px instead of 23. For comboboxes (class 5),
          ;; the template's ch is the full dropped-down extent per Win32
          ;; convention — clamp the window/hit-test rect to the field
          ;; height (21px) unless CBS_SIMPLE so stacked combos don't
          ;; overlap each other and route clicks to the wrong combo
          ;; (pinball Player Controls: 6 combos at y=85/108/133 with
          ;; ch=70 each were all ~120px tall pre-clamp).
          (call $ctrl_geom_set (local.get $ctrl_slot)
            (i32.div_u (i32.mul (local.get $cx) (local.get $base_x)) (i32.const 4))
            (i32.div_u (i32.add (i32.mul (local.get $cy) (local.get $base_y)) (i32.const 4)) (i32.const 8))
            (i32.div_u (i32.mul (local.get $cw) (local.get $base_x)) (i32.const 4))
            (select
              (i32.const 21)
              (i32.div_u (i32.add (i32.mul (local.get $ch) (local.get $base_y)) (i32.const 4)) (i32.const 8))
              (i32.and
                (i32.eq (local.get $class_enum) (i32.const 5))
                (i32.ne (i32.and (local.get $ctrl_style) (i32.const 0x3))
                        (i32.const 1)))))))
      ;; Build CREATESTRUCT and send WM_CREATE. Per Win32 the x/y/cx/cy fields
      ;; are PIXELS, not dialog units — combobox WM_CREATE in particular reads
      ;; cs+16 (cy) to size its dropped listbox, and pinball's Player Controls
      ;; supplied raw DLU ch=22 (≈38 px) so the listbox dropped area was only
      ;; ~17 px tall, clipping to ~2 visible items.
      (i32.store         (local.get $cs_wa) (i32.const 0))
      (i32.store offset=4  (local.get $cs_wa) (i32.const 0))
      (i32.store offset=8  (local.get $cs_wa) (local.get $ctrl_id))
      (i32.store offset=12 (local.get $cs_wa) (local.get $dlg_hwnd))
      (i32.store offset=16 (local.get $cs_wa) (i32.div_u (i32.add (i32.mul (local.get $ch) (local.get $base_y)) (i32.const 4)) (i32.const 8)))
      (i32.store offset=20 (local.get $cs_wa) (i32.div_u (i32.mul (local.get $cw) (local.get $base_x)) (i32.const 4)))
      (i32.store offset=24 (local.get $cs_wa) (i32.div_u (i32.add (i32.mul (local.get $cy) (local.get $base_y)) (i32.const 4)) (i32.const 8)))
      (i32.store offset=28 (local.get $cs_wa) (i32.div_u (i32.mul (local.get $cx) (local.get $base_x)) (i32.const 4)))
      (i32.store offset=32 (local.get $cs_wa) (local.get $ctrl_style))
      (i32.store offset=36 (local.get $cs_wa)
        (select
          (local.get $text_ord)
          (local.get $text_ptr)
          (i32.and
            (i32.eq (local.get $class_enum) (i32.const 3))
            (i32.ne (local.get $text_ord) (i32.const 0)))))
      (i32.store offset=40 (local.get $cs_wa) (local.get $class_ptr))
      (i32.store offset=44 (local.get $cs_wa) (i32.const 0))
      ;; USER owns the initial window text independently of any class-specific
      ;; state. Registered custom controls commonly query it during WM_PAINT;
      ;; native controls continue to keep their own state copy as well.
      (if (local.get $text_ptr)
        (then
          (local.set $text_wa (call $g2w (local.get $text_ptr)))
          (call $title_table_set (local.get $ctrl_hwnd)
            (local.get $text_wa) (call $strlen (local.get $text_wa)))))
      (drop (call $wnd_send_message (local.get $ctrl_hwnd) (i32.const 0x0001) (i32.const 0) (local.get $cs)))
      ;; DS_SETFONT makes the dialog manager install its dialog font on every
      ;; control.  Resource dialogs here already use the measured Win98 8pt
      ;; MS Sans Serif base above, so the stock template face is the
      ;; canonical DEFAULT_GUI_FONT, which the shared-surface painters already
      ;; draw with.  Every control needs a real HFONT back from WM_GETFONT:
      ;; the native COMCTL32 tab otherwise sizes and hit tests items with the
      ;; taller SYSTEM_FONT (clicks selected the next page), and InstallShield's
      ;; setup.exe copies GetObject(WM_GETFONT) into a LOGFONT, so a NULL
      ;; font left stack garbage in lfWidth. A template font of its own goes
      ;; to every control, tabs included.
      (if (local.get $dlg_font)
        (then
          (drop (call $wnd_send_message
            (local.get $ctrl_hwnd) (i32.const 0x0030)
            (local.get $dlg_font) (i32.const 0))))
        (else
          (if (i32.and
                (i32.ne (i32.and (local.get $style) (i32.const 0x40)) (i32.const 0))
                (i32.or (i32.eqz (global.get $is_win16))
                  (i32.ne (local.get $native_tab) (i32.const 0))))
            (then
              (drop (call $wnd_send_message
                (local.get $ctrl_hwnd) (i32.const 0x0030)
                (i32.const 0x30021) (i32.const 0)))))))
      ;; Control wndproc has copied text into its own state struct;
      ;; free the template-side copy to avoid leaking per dialog open.
      (if (local.get $text_ptr) (then (call $heap_free (local.get $text_ptr))))
      (if (i32.ge_u (local.get $class_ptr) (i32.const 0x10000))
        (then (call $heap_free (local.get $class_ptr))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $ctrl_loop)))
    (call $heap_free (local.get $cs))
    (if (local.get $template_copy) (then (call $heap_free (local.get $template_copy))))
    (call $dlg_seed_focus (local.get $dlg_hwnd))
    (return (local.get $ctrl_count)))

  ;; Keep every existing ANSI dialog caller on its historical entry point.
  ;; Unicode property pages use the same parser after selecting UTF-16 named
  ;; resource lookup; RT_DIALOG payloads themselves are always Unicode.
  (func $dlg_load (param $dlg_hwnd i32) (param $dlg_id i32) (result i32)
    (call $dlg_load_impl
      (local.get $dlg_hwnd) (local.get $dlg_id) (i32.const 0)))

  (func $dlg_load_w (param $dlg_hwnd i32) (param $dlg_id i32) (result i32)
    (call $dlg_load_impl
      (local.get $dlg_hwnd) (local.get $dlg_id) (i32.const 1)))

  ;; $dlg_place_owner_relative(dlg_hwnd)
  ;;
  ;; A DLGTEMPLATE's x/y are dialog units measured from the upper-left corner
  ;; of the OWNER window's *client* area, not from the screen — unless the
  ;; template sets DS_ABSALIGN, which is the one case where they are screen
  ;; coordinates. Nothing applied that offset, so an owned dialog whose
  ;; template names a non-zero origin opened that far from the desktop corner
  ;; instead of that far into its owner. XP winmine's "enter your name" dialog
  ;; (RT_DIALOG 600, x=0 y=28) therefore appeared at screen (0, 45), in the
  ;; top-left of the desktop, with the minesweeper board it belongs to
  ;; somewhere off to the right.
  ;;
  ;; Call this once the caller has established the owner link and the host has
  ;; mirrored the window ($host_dialog_loaded). It works entirely in pixels off
  ;; the two window rects, so the dialog-unit conversion stays in one place —
  ;; the $ctrl_geom_set above, whose result is what the window rect already
  ;; reports here as a template-relative origin.
  (func $dlg_place_owner_relative (param $dlg_hwnd i32)
    (local $slot i32) (local $tmpl_style i32) (local $owner i32)
    (local $rect i32)
    (local $dx i32) (local $dy i32) (local $dw i32) (local $dh i32)
    (local $ox i32) (local $oy i32) (local $ow i32) (local $oh i32)
    (local $nx i32) (local $ny i32) (local $screen i32)
    (if (i32.eqz (local.get $dlg_hwnd)) (then (return)))
    ;; Child dialog pages are laid out inside their container's client area by
    ;; whoever hosts them; their template origin is already parent-relative.
    (if (i32.and (call $wnd_get_style (local.get $dlg_hwnd)) (i32.const 0x40000000))
      (then (return)))
    (local.set $owner (call $wnd_get_owner (local.get $dlg_hwnd)))
    (if (i32.eqz (local.get $owner)) (then (return)))
    (local.set $slot (call $wnd_table_find (local.get $dlg_hwnd)))
    (if (i32.lt_s (local.get $slot) (i32.const 0)) (then (return)))
    ;; The DS_* half of the template style word, as stored by $dlg_load.
    (local.set $tmpl_style (i32.load offset=4 (call $dlg_record_addr (local.get $slot))))
    (if (i32.and (local.get $tmpl_style) (i32.const 0x0001)) ;; DS_ABSALIGN
      (then (return)))
    (local.set $rect (call $paint_scratch_take))
    (call $host_get_window_rect (local.get $dlg_hwnd) (local.get $rect))
    (local.set $dx (load.field.memarg PaintRect left (local.get $rect)))
    (local.set $dy (load.field.memarg PaintRect top (local.get $rect)))
    (local.set $dw (i32.sub (load.field.memarg PaintRect right (local.get $rect))
                            (local.get $dx)))
    (local.set $dh (i32.sub (load.field.memarg PaintRect bottom (local.get $rect))
                            (local.get $dy)))
    (local.set $rect (call $paint_scratch_take))
    (call $host_get_window_rect (local.get $owner) (local.get $rect))
    (local.set $ox (load.field.memarg PaintRect left (local.get $rect)))
    (local.set $oy (load.field.memarg PaintRect top (local.get $rect)))
    (local.set $ow (i32.sub (load.field.memarg PaintRect right (local.get $rect))
                            (local.get $ox)))
    (local.set $oh (i32.sub (load.field.memarg PaintRect bottom (local.get $rect))
                            (local.get $oy)))
    (if (i32.or (i32.le_s (local.get $ow) (i32.const 0))
                (i32.le_s (local.get $oh) (i32.const 0)))
      (then (return)))
    (if (i32.or (i32.le_s (local.get $dw) (i32.const 0))
                (i32.le_s (local.get $dh) (i32.const 0)))
      (then (return)))
    ;; DS_CENTER, plus the modal-template-at-origin case USER's dialog manager
    ;; centres for a frame whose template never names a position. This used to
    ;; live in lib/renderer.js's createDialog; it is window placement, so it
    ;; belongs on this side of the seam.
    (if (i32.or
          (i32.ne (i32.and (local.get $tmpl_style) (i32.const 0x0800)) (i32.const 0)) ;; DS_CENTER
          (i32.and
            (i32.ne (i32.and (local.get $tmpl_style) (i32.const 0x0080)) (i32.const 0)) ;; DS_MODALFRAME
            (i32.and (i32.eqz (local.get $dx)) (i32.eqz (local.get $dy)))))
      (then
        (local.set $nx (i32.add (local.get $ox)
          (i32.div_s (i32.sub (local.get $ow) (local.get $dw)) (i32.const 2))))
        (local.set $ny (i32.add (local.get $oy)
          (i32.div_s (i32.sub (local.get $oh) (local.get $dh)) (i32.const 2)))))
      (else
        (local.set $nx (i32.add (local.get $dx)
          (i32.add (local.get $ox) (call $client_rect_get_l (local.get $owner)))))
        (local.set $ny (i32.add (local.get $dy)
          (i32.add (local.get $oy) (call $client_rect_get_t (local.get $owner)))))))
    ;; Keep the whole frame on the desktop when the owner sits near an edge.
    (local.set $screen (call $host_get_screen_size))
    (if (i32.gt_s (i32.and (local.get $screen) (i32.const 0xFFFF)) (i32.const 0))
      (then
        (if (i32.gt_s (i32.add (local.get $nx) (local.get $dw))
                      (i32.and (local.get $screen) (i32.const 0xFFFF)))
          (then (local.set $nx (i32.sub (i32.and (local.get $screen) (i32.const 0xFFFF))
                                        (local.get $dw)))))))
    (if (i32.gt_s (i32.shr_u (local.get $screen) (i32.const 16)) (i32.const 0))
      (then
        (if (i32.gt_s (i32.add (local.get $ny) (local.get $dh))
                      (i32.shr_u (local.get $screen) (i32.const 16)))
          (then (local.set $ny (i32.sub (i32.shr_u (local.get $screen) (i32.const 16))
                                        (local.get $dh)))))))
    (if (i32.lt_s (local.get $nx) (i32.const 0)) (then (local.set $nx (i32.const 0))))
    (if (i32.lt_s (local.get $ny) (i32.const 0)) (then (local.set $ny (i32.const 0))))
    (if (i32.and (i32.eq (local.get $nx) (local.get $dx))
                 (i32.eq (local.get $ny) (local.get $dy)))
      (then (return)))
    (call $ctrl_geom_set (local.get $slot)
      (local.get $nx) (local.get $ny) (local.get $dw) (local.get $dh))
    ;; SWP_NOSIZE — this is a move, and the size is the template's.
    (call $host_move_window (local.get $dlg_hwnd)
      (local.get $nx) (local.get $ny) (local.get $dw) (local.get $dh)
      (i32.const 1)))

  ;; ============================================================
  ;; Process environment block
  ;; ============================================================
  ;; One ANSI block in guest memory, "NAME=VALUE\0"... terminated by a second
  ;; NUL, exactly the layout GetEnvironmentStrings hands back. Every
  ;; environment entry point reads or edits this one block, so the A and W
  ;; spellings cannot disagree about what the environment contains: the wide
  ;; ones widen on the way out and narrow on the way in.

  (func $env_ensure
    (local $i i32) (local $j i32) (local $ch i32) (local $prev i32)
    (if (global.get $env_block) (then (return)))
    (global.set $env_block (call $heap_alloc (global.get $env_cap)))
    (if (i32.eqz (global.get $env_block)) (then (return)))
    (local.set $prev (i32.const 1))
    (block $done (loop $copy
      (local.set $ch (i32.load8_u (i32.add (region.addr $ENV_DEFAULTS 0x000) (local.get $i))))
      (call $gs8 (i32.add (global.get $env_block) (local.get $i)) (local.get $ch))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $done (i32.and (i32.eqz (local.get $ch)) (i32.eqz (local.get $prev))))
      (local.set $prev (local.get $ch))
      (br $copy)))
    ;; The base copy ended just past its second NUL. Replace that final NUL
    ;; with the queued entries and their own block terminator.
    (if (global.get $launch_env_len)
      (then
        (local.set $i (i32.sub (local.get $i) (i32.const 1)))
        (block $launch_done (loop $launch_copy
          (br_if $launch_done (i32.gt_u (local.get $j) (global.get $launch_env_len)))
          (call $gs8 (i32.add (global.get $env_block) (i32.add (local.get $i) (local.get $j)))
            (i32.load8_u (i32.add (region.addr $LAUNCH_ENV_OVERRIDES 0x000) (local.get $j))))
          (local.set $j (i32.add (local.get $j) (i32.const 1)))
          (br $launch_copy))))))

  ;; Total bytes in the block, including both terminating NULs.
  (func $env_size (result i32)
    (local $i i32) (local $ch i32) (local $prev i32)
    (call $env_ensure)
    (local.set $prev (i32.const 1))
    (block $done (loop $scan
      (local.set $ch (call $gl8 (i32.add (global.get $env_block) (local.get $i))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $done (i32.and (i32.eqz (local.get $ch)) (i32.eqz (local.get $prev))))
      (local.set $prev (local.get $ch))
      (br $scan)))
    (local.get $i))

  ;; Guest address of the entry whose name matches, or 0. Names are compared
  ;; case-insensitively, as Win32 does.
  (func $env_find (param $name_g i32) (param $wide i32) (result i32)
    (local $p i32) (local $i i32) (local $a i32) (local $b i32) (local $step i32)
    (call $env_ensure)
    ;; No empty-name variable: a hidden drive entry's leading '=' belongs to
    ;; its name (e.g. "=C:"), not an empty name's separator. Keep %% literal.
    (if (i32.eqz (call $gl_char (local.get $name_g) (local.get $wide)))
      (then (return (i32.const 0))))
    (local.set $step (select (i32.const 2) (i32.const 1) (local.get $wide)))
    (local.set $p (global.get $env_block))
    (block $miss (loop $entry
      (br_if $miss (i32.eqz (call $gl8 (local.get $p))))
      (local.set $i (i32.const 0))
      (block $next (block $hit (loop $cmp
        (local.set $a (call $tolower (call $gl8 (i32.add (local.get $p) (local.get $i)))))
        (local.set $b (call $tolower (call $gl_char
          (i32.add (local.get $name_g) (i32.mul (local.get $i) (local.get $step)))
          (local.get $wide))))
        ;; End of the caller's name: a match needs '=' on our side.
        (if (i32.eqz (local.get $b))
          (then (br_if $hit (i32.eq (local.get $a) (i32.const 0x3D))) (br $next)))
        (br_if $next (i32.ne (local.get $a) (local.get $b)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $cmp)))
        (return (local.get $p)))
      (local.set $p (i32.add (local.get $p)
        (i32.add (call $guest_strlen (local.get $p)) (i32.const 1))))
      (br $entry)))
    (i32.const 0))

  ;; Getter-private WCHAR transport: a name or output may cross adjacent live
  ;; shared allocations (including rounded extents). Keep ordinary scalar
  ;; translation, first-NUL scanning and the shared environment lookup intact.
  (func $env_get_load_char (param $at i32) (param $wide i32) (result i32)
    (if (i32.and (i32.ne (local.get $wide) (i32.const 0))
                  (call $shared_heap_address (local.get $at)))
      (then (return (i32.or (call $gl8 (local.get $at))
        (i32.shl (call $gl8 (i32.add (local.get $at) (i32.const 1))) (i32.const 8))))))
    (call $gl_char (local.get $at) (local.get $wide)))

  (func $env_get_store_char (param $at i32) (param $ch i32) (param $wide i32)
    (if (local.get $wide)
      (then (call $computer_name_store (local.get $at) (local.get $ch) (i32.const 2)))
      (else (call $gs8 (local.get $at) (local.get $ch)))))

  ;; Same lookup as env_find; only this getter's name reader differs. Setters,
  ;; expanders and CRT consumers retain their original reader and allocation.
  (func $env_get_find (param $name_g i32) (param $wide i32) (result i32)
    (local $p i32) (local $i i32) (local $a i32) (local $b i32) (local $step i32)
    (call $env_ensure)
    ;; No empty-name variable: a hidden drive entry's leading '=' belongs to
    ;; its name (e.g. "=C:"), not an empty name's separator. Keep %% literal.
    (if (i32.eqz (call $env_get_load_char (local.get $name_g) (local.get $wide)))
      (then (return (i32.const 0))))
    (local.set $step (select (i32.const 2) (i32.const 1) (local.get $wide)))
    (local.set $p (global.get $env_block))
    (block $miss (loop $entry
      (br_if $miss (i32.eqz (call $gl8 (local.get $p))))
      (local.set $i (i32.const 0))
      (block $next (block $hit (loop $cmp
        (local.set $a (call $tolower (call $gl8 (i32.add (local.get $p) (local.get $i)))))
        (local.set $b (call $tolower (call $env_get_load_char
          (i32.add (local.get $name_g) (i32.mul (local.get $i) (local.get $step)))
          (local.get $wide))))
        ;; End of the caller's name: a match needs '=' on our side.
        (if (i32.eqz (local.get $b))
          (then (br_if $hit (i32.eq (local.get $a) (i32.const 0x3D))) (br $next)))
        (br_if $next (i32.ne (local.get $a) (local.get $b)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $cmp)))
        (return (local.get $p)))
      (local.set $p (i32.add (local.get $p)
        (i32.add (call $guest_strlen (local.get $p)) (i32.const 1))))
      (br $entry)))
    (i32.const 0))

  ;; GetEnvironmentVariable: characters written on success, or the buffer size
  ;; the caller needs (including the NUL) when the buffer is too small, or 0
  ;; when the variable does not exist.
  (func $env_get (param $name_g i32) (param $buf_g i32) (param $size i32) (param $wide i32) (result i32)
    (local $p i32) (local $len i32) (local $i i32) (local $step i32)
    (local.set $p (call $env_get_find (local.get $name_g) (local.get $wide)))
    (if (i32.eqz (local.get $p)) (then (return (i32.const 0))))
    ;; Skip past "NAME=".
    (local.set $p (i32.add (local.get $p)
      (i32.add (call $env_name_len (local.get $p)) (i32.const 1))))
    (local.set $len (call $guest_strlen (local.get $p)))
    (if (i32.or (i32.eqz (local.get $buf_g)) (i32.le_u (local.get $size) (local.get $len)))
      (then (return (i32.add (local.get $len) (i32.const 1)))))
    (local.set $step (select (i32.const 2) (i32.const 1) (local.get $wide)))
    (block $done (loop $copy
      (br_if $done (i32.gt_u (local.get $i) (local.get $len)))
      (call $env_get_store_char
        (i32.add (local.get $buf_g) (i32.mul (local.get $i) (local.get $step)))
        (call $gl8 (i32.add (local.get $p) (local.get $i))) (local.get $wide))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $copy)))
    (local.get $len))

  ;; Length of the NAME part of an entry, i.e. the offset of its separator
  ;; '='. Win9x keeps each drive's current directory in a hidden entry such as
  ;; "=C:=C:\\"; its leading '=' is part of the name, so the separator is the
  ;; second '='. FAR reads these variables when populating its file panels.
  (func $env_name_len (param $p i32) (result i32)
    (local $i i32) (local $ch i32)
    (if (i32.eq (call $gl8 (local.get $p)) (i32.const 0x3D))
      (then (local.set $i (i32.const 1))))
    (block $done (loop $scan
      (local.set $ch (call $gl8 (i32.add (local.get $p) (local.get $i))))
      (br_if $done (i32.or (i32.eqz (local.get $ch)) (i32.eq (local.get $ch) (i32.const 0x3D))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (local.get $i))

  ;; Inspect a '%' at src[i].  When it has a closing '%', store that closing
  ;; byte index in scratch[0] and return the matching environment entry (or 0
  ;; when the variable is unknown).  An unmatched '%' leaves scratch[0] at -1.
  ;; scratch+4 holds the temporary NUL-terminated variable name.
  (func $env_expand_var (param $src i32) (param $i i32) (param $scratch i32) (result i32)
    (local $j i32) (local $k i32) (local $ch i32)
    (call $gs32 (local.get $scratch) (i32.const -1))
    (local.set $j (i32.add (local.get $i) (i32.const 1)))
    (block $scanned (loop $scan
      (local.set $ch (call $gl8 (i32.add (local.get $src) (local.get $j))))
      (br_if $scanned (i32.or (i32.eqz (local.get $ch))
        (i32.eq (local.get $ch) (i32.const 0x25))))
      (local.set $j (i32.add (local.get $j) (i32.const 1)))
      (br $scan)))
    (if (i32.eqz (local.get $ch)) (then (return (i32.const 0))))
    (call $gs32 (local.get $scratch) (local.get $j))
    (local.set $k (i32.add (local.get $i) (i32.const 1)))
    (block $copied (loop $copy
      (br_if $copied (i32.ge_u (local.get $k) (local.get $j)))
      (call $gs8
        (i32.add (i32.add (local.get $scratch) (i32.const 4))
          (i32.sub (local.get $k) (i32.add (local.get $i) (i32.const 1))))
        (call $gl8 (i32.add (local.get $src) (local.get $k))))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br $copy)))
    (call $gs8
      (i32.add (i32.add (local.get $scratch) (i32.const 4))
        (i32.sub (local.get $j) (i32.add (local.get $i) (i32.const 1))))
      (i32.const 0))
    (call $env_find (i32.add (local.get $scratch) (i32.const 4)) (i32.const 0)))

  ;; ExpandEnvironmentStringsA core.  Unknown or unterminated %NAME% tokens
  ;; remain literal.  Build into a temporary buffer after a sizing pass so
  ;; source and destination may alias without corrupting the scan.
  (func $env_expand_a (param $src i32) (param $dst i32) (param $size i32) (result i32)
    (local $src_len i32) (local $scratch i32) (local $tmp i32)
    (local $i i32) (local $j i32) (local $k i32) (local $ch i32)
    (local $entry i32) (local $value i32) (local $value_len i32)
    (local $out_len i32) (local $required i32)
    (if (i32.eqz (local.get $src)) (then (return (i32.const 0))))
    (call $env_ensure)
    (if (i32.eqz (global.get $env_block)) (then (return (i32.const 0))))
    (local.set $src_len (call $guest_strlen (local.get $src)))
    (local.set $scratch (call $heap_alloc (i32.add (local.get $src_len) (i32.const 5))))
    (if (i32.eqz (local.get $scratch)) (then (return (i32.const 0))))

    ;; First pass: exact required character count, excluding the final NUL.
    (block $counted (loop $count
      (local.set $ch (call $gl8 (i32.add (local.get $src) (local.get $i))))
      (br_if $counted (i32.eqz (local.get $ch)))
      (block $advanced
        (if (i32.eq (local.get $ch) (i32.const 0x25))
          (then
            (local.set $entry (call $env_expand_var
              (local.get $src) (local.get $i) (local.get $scratch)))
            (local.set $j (call $gl32 (local.get $scratch)))
            (if (i32.ne (local.get $j) (i32.const -1))
              (then
                (if (local.get $entry)
                  (then
                    (local.set $value (i32.add (local.get $entry)
                      (i32.add (call $env_name_len (local.get $entry)) (i32.const 1))))
                    (local.set $out_len (i32.add (local.get $out_len)
                      (call $guest_strlen (local.get $value)))))
                  (else
                    (local.set $out_len (i32.add (local.get $out_len)
                      (i32.add (i32.sub (local.get $j) (local.get $i)) (i32.const 1))))))
                (local.set $i (i32.add (local.get $j) (i32.const 1)))
                (br $advanced)))))
        (local.set $out_len (i32.add (local.get $out_len) (i32.const 1)))
        (local.set $i (i32.add (local.get $i) (i32.const 1))))
      (br $count)))
    (local.set $required (i32.add (local.get $out_len) (i32.const 1)))
    (local.set $tmp (call $heap_alloc (local.get $required)))
    (if (i32.eqz (local.get $tmp)) (then
      (call $heap_free (local.get $scratch))
      (return (i32.const 0))))

    ;; Second pass: materialize the complete expanded string in guest memory.
    (local.set $i (i32.const 0))
    (local.set $out_len (i32.const 0))
    (block $expanded (loop $expand
      (local.set $ch (call $gl8 (i32.add (local.get $src) (local.get $i))))
      (br_if $expanded (i32.eqz (local.get $ch)))
      (block $advanced
        (if (i32.eq (local.get $ch) (i32.const 0x25))
          (then
            (local.set $entry (call $env_expand_var
              (local.get $src) (local.get $i) (local.get $scratch)))
            (local.set $j (call $gl32 (local.get $scratch)))
            (if (i32.ne (local.get $j) (i32.const -1))
              (then
                (if (local.get $entry)
                  (then
                    (local.set $value (i32.add (local.get $entry)
                      (i32.add (call $env_name_len (local.get $entry)) (i32.const 1))))
                    (local.set $value_len (call $guest_strlen (local.get $value)))
                    (local.set $k (i32.const 0))
                    (block $value_done (loop $copy_value
                      (br_if $value_done (i32.ge_u (local.get $k) (local.get $value_len)))
                      (call $gs8 (i32.add (local.get $tmp) (local.get $out_len))
                        (call $gl8 (i32.add (local.get $value) (local.get $k))))
                      (local.set $out_len (i32.add (local.get $out_len) (i32.const 1)))
                      (local.set $k (i32.add (local.get $k) (i32.const 1)))
                      (br $copy_value))))
                  (else
                    (local.set $k (local.get $i))
                    (block $literal_done (loop $copy_literal
                      (br_if $literal_done (i32.gt_u (local.get $k) (local.get $j)))
                      (call $gs8 (i32.add (local.get $tmp) (local.get $out_len))
                        (call $gl8 (i32.add (local.get $src) (local.get $k))))
                      (local.set $out_len (i32.add (local.get $out_len) (i32.const 1)))
                      (local.set $k (i32.add (local.get $k) (i32.const 1)))
                      (br $copy_literal)))))
                (local.set $i (i32.add (local.get $j) (i32.const 1)))
                (br $advanced)))))
        (call $gs8 (i32.add (local.get $tmp) (local.get $out_len)) (local.get $ch))
        (local.set $out_len (i32.add (local.get $out_len) (i32.const 1)))
        (local.set $i (i32.add (local.get $i) (i32.const 1))))
      (br $expand)))
    (call $gs8 (i32.add (local.get $tmp) (local.get $out_len)) (i32.const 0))

    ;; Windows returns the required size including NUL when cchDest is short.
    (if (i32.and (i32.ne (local.get $dst) (i32.const 0))
                 (i32.ge_u (local.get $size) (local.get $required)))
      (then
        (local.set $k (i32.const 0))
        (block $dest_done (loop $copy_dest
          (br_if $dest_done (i32.ge_u (local.get $k) (local.get $required)))
          (call $gs8 (i32.add (local.get $dst) (local.get $k))
            (call $gl8 (i32.add (local.get $tmp) (local.get $k))))
          (local.set $k (i32.add (local.get $k) (i32.const 1)))
          (br $copy_dest)))))
    (call $heap_free (local.get $tmp))
    (call $heap_free (local.get $scratch))
    (local.get $required))

  ;; ExpandEnvironmentStringsW core: the ANSI expansion of the source taken
  ;; through the process code page both ways, so %NAME% lookup is the same
  ;; $env_expand_a path. Returns required WCHARs including the NUL; the
  ;; destination is written only when $size (WCHARs) holds all of it.
  ;; Expand-private WCHAR transport, sharing the getter's validated byte
  ;; gather and WORD publication. Ordinary scalar translation is unchanged.
  (func $env_expand_load_wchar (param $at i32) (result i32)
    (call $env_get_load_char (local.get $at) (i32.const 1)))

  ;; Preserve guest_wcslen's existing bound and wide_to_ansi_cp's process-page
  ;; encoding/capacity policy; only their guest WCHAR reader differs here.
  (func $env_expand_wcslen (param $gp i32) (result i32)
    (local $len i32)
    (block $d (loop $l
      (br_if $d (i32.eqz (call $env_expand_load_wchar (i32.add (local.get $gp) (i32.shl (local.get $len) (i32.const 1))))))
      (local.set $len (i32.add (local.get $len) (i32.const 1)))
      (br_if $d (i32.ge_u (local.get $len) (i32.const 32768))) (br $l)))
    (local.get $len))

  (func $env_expand_wide_to_ansi (param $src i32) (param $dst i32) (param $max i32) (result i32)
    (local $cp i32) (local $i i32) (local $n i32) (local $enc i32) (local $elen i32) (local $ch i32)
    (local.set $cp (call $resolve_code_page (i32.const 0)))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $n) (i32.sub (local.get $max) (i32.const 1))))
      (local.set $ch (call $env_expand_load_wchar (i32.add (local.get $src) (i32.shl (local.get $i) (i32.const 1)))))
      (br_if $d (i32.eqz (local.get $ch)))
      (local.set $enc (call $ansi_char_encode (local.get $cp) (local.get $ch) (i32.const 0x3F) (i32.const 1)))
      (local.set $elen (i32.shr_u (i32.and (local.get $enc) (i32.const 0xFF0000)) (i32.const 16)))
      ;; Do not split a pair at the buffer edge; the terminator needs a slot.
      (br_if $d (i32.gt_u (i32.add (local.get $n) (local.get $elen)) (i32.sub (local.get $max) (i32.const 1))))
      (call $gs8 (i32.add (local.get $dst) (local.get $n)) (i32.and (local.get $enc) (i32.const 0xFF)))
      (if (i32.eq (local.get $elen) (i32.const 2))
        (then (call $gs8 (i32.add (local.get $dst) (i32.add (local.get $n) (i32.const 1))) (i32.and (i32.shr_u (local.get $enc) (i32.const 8)) (i32.const 0xFF)))))
      (local.set $n (i32.add (local.get $n) (local.get $elen)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $l)))
    (call $gs8 (i32.add (local.get $dst) (local.get $n)) (i32.const 0))
    (local.get $n))

  (func $env_expand_w (param $src i32) (param $dst i32) (param $size i32) (result i32)
    (local $wlen i32) (local $asrc i32) (local $areq i32) (local $abuf i32)
    (local $wtmp i32) (local $required i32) (local $i i32)
    (if (i32.eqz (local.get $src)) (then (return (i32.const 0))))
    (local.set $wlen (call $env_expand_wcslen (local.get $src)))
    (local.set $asrc (call $heap_alloc (i32.add (i32.shl (local.get $wlen) (i32.const 1)) (i32.const 1))))
    (if (i32.eqz (local.get $asrc)) (then (return (i32.const 0))))
    (drop (call $env_expand_wide_to_ansi (local.get $src) (local.get $asrc)
      (i32.add (i32.shl (local.get $wlen) (i32.const 1)) (i32.const 1))))
    (local.set $areq (call $env_expand_a (local.get $asrc) (i32.const 0) (i32.const 0)))
    (local.set $abuf (call $heap_alloc (i32.add (local.get $areq) (i32.const 1))))
    (local.set $wtmp (call $heap_alloc (i32.shl (i32.add (local.get $areq) (i32.const 1)) (i32.const 1))))
    (if (i32.or (i32.eqz (local.get $areq))
          (i32.or (i32.eqz (local.get $abuf)) (i32.eqz (local.get $wtmp)))) (then
      (call $heap_free (local.get $asrc))
      (if (local.get $abuf) (then (call $heap_free (local.get $abuf))))
      (if (local.get $wtmp) (then (call $heap_free (local.get $wtmp))))
      (return (i32.const 0))))
    (drop (call $env_expand_a (local.get $asrc) (local.get $abuf) (local.get $areq)))
    (local.set $required (i32.add (call $ansi_to_wide (local.get $abuf) (local.get $wtmp)
      (i32.add (local.get $areq) (i32.const 1))) (i32.const 1)))
    (if (i32.and (i32.ne (local.get $dst) (i32.const 0))
                 (i32.ge_u (local.get $size) (local.get $required)))
      (then
        ;; The complete converted output already lives in wtmp. Scatter its
        ;; WCHARs, validating each complete shared WORD before publishing it.
        (block $done (loop $copy
          (br_if $done (i32.ge_u (local.get $i) (local.get $required)))
          (call $env_get_store_char
            (i32.add (local.get $dst) (i32.shl (local.get $i) (i32.const 1)))
            (call $gl16 (i32.add (local.get $wtmp) (i32.shl (local.get $i) (i32.const 1))))
            (i32.const 1))
          (local.set $i (i32.add (local.get $i) (i32.const 1)))
          (br $copy)))))
    (call $heap_free (local.get $wtmp))
    (call $heap_free (local.get $abuf))
    (call $heap_free (local.get $asrc))
    (local.get $required))

  ;; ExpandEnvironmentStrings entry shared by both spellings.
  (func $env_expand (param $src i32) (param $dst i32) (param $size i32) (param $wide i32) (result i32)
    (if (result i32) (local.get $wide)
      (then (call $env_expand_w (local.get $src) (local.get $dst) (local.get $size)))
      (else (call $env_expand_a (local.get $src) (local.get $dst) (local.get $size)))))

  ;; Setter-private length: retain lstr_len's bounds and NULL policy while
  ;; using the unchanged wide gather for WCHARs crossing live shared extents.
  (func $env_set_len (param $s i32) (param $wide i32) (result i32)
    (if (i32.eqz (local.get $s)) (then (return (i32.const 0))))
    (if (local.get $wide)
      (then (return (call $env_expand_wcslen (local.get $s)))))
    (call $lstr_len (local.get $s) (local.get $wide)))

  ;; SetEnvironmentVariable: replaces or removes one entry. A NULL value
  ;; deletes. Returns TRUE unless the block has no room left.
  (func $env_set (param $name_g i32) (param $val_g i32) (param $wide i32) (result i32)
    (local $p i32) (local $entry i32) (local $tail i32) (local $size i32)
    (local $i i32) (local $step i32) (local $ch i32) (local $name_len i32) (local $val_len i32)
    (if (i32.eqz (local.get $name_g)) (then (return (i32.const 0))))
    (local.set $step (select (i32.const 2) (i32.const 1) (local.get $wide)))
    (local.set $size (call $env_size))
    ;; The unchanged private lookup/gather preserves case, narrowing and
    ;; ordinary memory access; shared WCHARs may span adjacent allocations.
    ;; Drop any existing entry by shifting the rest of the block over it.
    (local.set $entry (call $env_get_find (local.get $name_g) (local.get $wide)))
    (if (local.get $entry)
      (then
        (local.set $tail (i32.add (call $guest_strlen (local.get $entry)) (i32.const 1)))
        (local.set $i (i32.sub (local.get $entry) (global.get $env_block)))
        (block $moved (loop $shift
          (br_if $moved (i32.ge_u (i32.add (local.get $i) (local.get $tail)) (local.get $size)))
          (call $gs8 (i32.add (global.get $env_block) (local.get $i))
            (call $gl8 (i32.add (global.get $env_block)
              (i32.add (local.get $i) (local.get $tail)))))
          (local.set $i (i32.add (local.get $i) (i32.const 1)))
          (br $shift)))
        (local.set $size (i32.sub (local.get $size) (local.get $tail)))))
    (if (i32.eqz (local.get $val_g)) (then (return (i32.const 1))))
    ;; Append "NAME=VALUE\0" over the block's final NUL.
    (local.set $name_len (call $env_set_len (local.get $name_g) (local.get $wide)))
    (local.set $val_len (call $env_set_len (local.get $val_g) (local.get $wide)))
    (if (i32.gt_u (i32.add (local.get $size)
                     (i32.add (local.get $name_len)
                       (i32.add (local.get $val_len) (i32.const 2))))
                  (global.get $env_cap))
      (then (return (i32.const 0))))
    (local.set $p (i32.add (global.get $env_block) (i32.sub (local.get $size) (i32.const 1))))
    (local.set $i (i32.const 0))
    (block $names_done (loop $name
      (br_if $names_done (i32.ge_u (local.get $i) (local.get $name_len)))
      (call $gs8 (i32.add (local.get $p) (local.get $i))
        (call $env_get_load_char (i32.add (local.get $name_g) (i32.mul (local.get $i) (local.get $step)))
          (local.get $wide)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $name)))
    (local.set $p (i32.add (local.get $p) (local.get $name_len)))
    (call $gs8 (local.get $p) (i32.const 0x3D))
    (local.set $p (i32.add (local.get $p) (i32.const 1)))
    (local.set $i (i32.const 0))
    (block $vals_done (loop $val
      (br_if $vals_done (i32.ge_u (local.get $i) (local.get $val_len)))
      (call $gs8 (i32.add (local.get $p) (local.get $i))
        (call $env_get_load_char (i32.add (local.get $val_g) (i32.mul (local.get $i) (local.get $step)))
          (local.get $wide)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $val)))
    (local.set $p (i32.add (local.get $p) (local.get $val_len)))
    (call $gs8 (local.get $p) (i32.const 0))                      ;; end of this entry
    (call $gs8 (i32.add (local.get $p) (i32.const 1)) (i32.const 0))  ;; end of block
    (i32.const 1))

  ;; GetEnvironmentStrings: a fresh copy of the block in the caller's
  ;; encoding, owned by the caller until FreeEnvironmentStrings.
  (func $env_strings (param $wide i32) (result i32)
    (local $size i32) (local $out i32) (local $i i32) (local $step i32)
    (local.set $size (call $env_size))
    (local.set $step (select (i32.const 2) (i32.const 1) (local.get $wide)))
    (local.set $out (call $heap_alloc (i32.mul (local.get $size) (local.get $step))))
    (block $done (loop $copy
      (br_if $done (i32.ge_u (local.get $i) (local.get $size)))
      (call $store_char (i32.add (local.get $out) (i32.mul (local.get $i) (local.get $step)))
        (call $gl8 (i32.add (global.get $env_block) (local.get $i))) (local.get $wide))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $copy)))
    (local.get $out))

  ;; Win95/98 SHELL32 exported these folder APIs without the A suffix as well
  ;; as through the SDK's encoding aliases. Old Delphi import units bind the
  ;; unsuffixed names directly; keep one implementation and canonical API id.
  (func $shell_legacy_import_alias
      (param $dll_name_ga i32) (param $name_wa i32) (result i32)
    (if (call $dll_name_match (local.get $dll_name_ga) "SHELL32.dll")
      (then
        (if (call $str_eq (local.get $name_wa) "SHGetPathFromIDList")
          (then (return (call $lookup_api_id "SHGetPathFromIDListA"))))
        (if (call $str_eq (local.get $name_wa) "SHBrowseForFolder")
          (then (return (call $lookup_api_id "SHBrowseForFolderA"))))))
    (i32.const -1))

  ;; Own an ANSI guest string beyond the caller's buffer lifetime. Both the
  ;; source and result are guest addresses; HeapAlloc failure and NULL input
  ;; preserve the ordinary Win32 NULL result.
  (func $guest_strdup (param $src i32) (result i32)
    (local $copy i32) (local $len i32)
    (if (i32.eqz (local.get $src)) (then (return (i32.const 0))))
    (local.set $len (call $guest_strlen (local.get $src)))
    ;; guest_strlen has a 64-KiB scan cap for its bounded callers. An owning
    ;; duplicate must size the entire string before copying any of it.
    (if (i32.eq (local.get $len) (i32.const 65536))
      (then
        (block $done (loop $scan
          ;; Keep len+1 representable as a positive bounded-copy count.
          (if (i32.ge_u (local.get $len) (i32.const 0x7FFFFFFE))
            (then (return (i32.const 0))))
          (br_if $done (i32.eqz (call $gl8
            (i32.add (local.get $src) (local.get $len)))))
          (local.set $len (i32.add (local.get $len) (i32.const 1)))
          (br $scan)))))
    (local.set $copy (call $heap_alloc (i32.add (local.get $len) (i32.const 1))))
    (if (local.get $copy)
      (then (call $guest_strncpy (local.get $copy) (local.get $src)
        (i32.add (local.get $len) (i32.const 1)))))
    (local.get $copy))


  ;; ---- straddling guest structs ---------------------------------------
  ;; A handler that hands a guest pointer to code doing plain i32.load/store
  ;; assumes the whole struct is linear in WASM memory. Two adjacent sparse
  ;; guest pages need not be: they can come from different allocations and be
  ;; backed nowhere near each other, which is how SimCity 2000's power-plant
  ;; picker lost half of a BITMAPINFO (bd56cd1f). $guest_span_in returns a
  ;; pointer safe to read as one block -- the direct translation when the span
  ;; really is linear, otherwise a gathered copy in a LIFO arena. A span the
  ;; span is always gathered, since a call may fill in only part of an output
  ;; struct and the bytes it leaves alone have to survive the round trip. An
  ;; output span is put back with $guest_span_writeback, which also releases
  ;; the arena; a read-only one is released with $guest_span_release.
  ;;
  ;; Rules: release in reverse order of acquisition, and always release, or the
  ;; arena leaks for the rest of the run.
  (func $guest_span_in (param $ga i32) (param $len i32) (result i32)
    (local $wa i32) (local $base i32) (local $i i32)
    (if (i32.or (i32.eqz (local.get $ga)) (i32.eqz (local.get $len)))
      (then (return (i32.const 0))))
    (local.set $wa (call $g2w_affine_span (local.get $ga) (local.get $len)))
    (if (i32.ne (local.get $wa) (global.get $NULL_SENTINEL))
      (then (return (local.get $wa))))
    ;; No room: callers require a contiguous span and cannot accept a raw
    ;; translation here. Fail before handing them a pointer into other pages.
    ;; Widen the sum so a huge length cannot wrap past the capacity check.
    (if (i64.gt_u
          (i64.add (i64.extend_i32_u (global.get $guest_span_cursor))
                   (i64.extend_i32_u (local.get $len)))
          (i64.extend_i32_u (global.get $GUEST_SPAN_SCRATCH_SIZE)))
      (then
        (global.set $guest_span_overflow (i32.add (global.get $guest_span_overflow) (i32.const 1)))
        ;; SPAN, occupied bytes, requested bytes; retained by host diagnostics.
        (call $host_log_i32 (i32.const 0x5350414E))
        (call $host_log_i32 (global.get $guest_span_cursor))
        (call $host_log_i32 (local.get $len))
        (unreachable)))
    (local.set $base (i32.add (global.get $GUEST_SPAN_SCRATCH) (global.get $guest_span_cursor)))
    (global.set $guest_span_cursor (i32.add (global.get $guest_span_cursor) (local.get $len)))
    (block $done (loop $copy
      (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
      (i32.store8 (i32.add (local.get $base) (local.get $i))
        (call $gl8 (i32.add (local.get $ga) (local.get $i))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $copy)))
    (local.get $base))

  ;; True when $wa is a copy this arena lent out rather than guest memory.
  (func $guest_span_is_copy (param $wa i32) (result i32)
    (i32.and
      (i32.ge_u (local.get $wa) (global.get $GUEST_SPAN_SCRATCH))
      (i32.lt_u (local.get $wa)
        (i32.add (global.get $GUEST_SPAN_SCRATCH) (global.get $GUEST_SPAN_SCRATCH_SIZE)))))

  (func $guest_span_release (param $wa i32) (param $len i32)
    (if (call $guest_span_is_copy (local.get $wa))
      (then (global.set $guest_span_cursor
        (i32.sub (global.get $guest_span_cursor) (local.get $len))))))

  (func $guest_span_writeback (param $ga i32) (param $wa i32) (param $len i32)
    (local $i i32)
    (if (i32.eqz (call $guest_span_is_copy (local.get $wa))) (then
      (call $page_watch_write (local.get $wa) (local.get $len)) (return)))
    (block $done (loop $copy
      (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
      (call $gs8 (i32.add (local.get $ga) (local.get $i))
        (i32.load8_u (i32.add (local.get $wa) (local.get $i))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $copy)))
    (call $guest_span_release (local.get $wa) (local.get $len)))

  (func (export "guest_span_overflow_count") (result i32) (global.get $guest_span_overflow))
  (func (export "guest_span_cursor_bytes") (result i32) (global.get $guest_span_cursor))

  ;; One coherent registry read, with no guest callback or host import held.
  (func $find_dll_by_base (param $ha i32) (result i32)
    (local $value i32)
    (call $dll_load_lock_begin)
    (local.set $value (call $find_dll_by_base_locked (local.get $ha)))
    (call $lock_release (global.get $DLL_LOAD_LOCK))
    (local.get $value))

  ;; One coherent registry read, with no guest callback or host import held.
  (func $address_in_loaded_dll (param $addr i32) (result i32)
    (local $value i32)
    (call $dll_load_lock_begin)
    (local.set $value (call $address_in_loaded_dll_locked (local.get $addr)))
    (call $lock_release (global.get $DLL_LOAD_LOCK))
    (local.get $value))

  ;; One coherent registry read, with no guest callback or host import held.
  (func $find_dll_by_name (param $name_wa i32) (result i32)
    (local $value i32)
    (call $dll_load_lock_begin)
    (local.set $value (call $find_dll_by_name_locked (local.get $name_wa)))
    (call $lock_release (global.get $DLL_LOAD_LOCK))
    (local.get $value))

  (func $virtual_map_publication_valid (result i32)
    (local $i i32) (local $count i32) (local $rec i32)
    (local $base i32) (local $size i32) (local $back i32) (local $j i32) (local $other i32)
    ;; Legacy launches have no stable-view admission and keep their existing
    ;; mapping cost. Bound transitions validate the complete record set.
    (if (i32.eqz (global.get $hx_control)) (then (return (i32.const 1))))
    (if (i32.gt_u (i32.load (global.get $MAPPED_VIEW_TABLE)) (global.get $MAX_MAPPED_VIEWS)) (then (return (i32.const 0))))
    (local.set $count (i32.load (global.get $VIRTUAL_MAP_STATE)))
    (if (i32.gt_u (local.get $count) (global.get $MAX_VIRTUAL_MAPS)) (then (return (i32.const 0))))
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (local.get $count)))
      (local.set $rec (i32.add (global.get $VIRTUAL_MAP_TABLE) (i32.shl (local.get $i) (i32.const 4))))
      (local.set $base (i32.load (local.get $rec)))
      (local.set $size (i32.load offset=4 (local.get $rec)))
      (local.set $back (i32.load offset=8 (local.get $rec)))
      (if (i32.or (i32.eqz (local.get $size))
        (i32.ne (i32.and (i32.or (i32.or (local.get $base) (local.get $size)) (local.get $back)) (i32.const 4095)) (i32.const 0)))
        (then (return (i32.const 0))))
      (if (i32.le_u (i32.add (local.get $base) (local.get $size)) (local.get $base)) (then (return (i32.const 0))))
      (if (i64.gt_u (i64.add (i64.extend_i32_u (local.get $back)) (i64.extend_i32_u (local.get $size)))
        (i64.shl (i64.extend_i32_u (memory.size)) (i64.const 16))) (then (return (i32.const 0))))
      (if (i32.eqz (call $virtual_backing_span_valid (local.get $back) (local.get $size))) (then (return (i32.const 0))))
      (if (i32.eqz (call $guest_page_protection_valid (i32.and (i32.load offset=12 (local.get $rec)) (i32.const 0x7FF)))) (then (return (i32.const 0))))
      (local.set $j (i32.const 0))
      (block $unique (loop $pairs
        (br_if $unique (i32.ge_u (local.get $j) (local.get $i)))
        (local.set $other (i32.add (global.get $VIRTUAL_MAP_TABLE) (i32.shl (local.get $j) (i32.const 4))))
        (if (i32.and (i32.lt_u (local.get $base) (i32.add (i32.load (local.get $other)) (i32.load offset=4 (local.get $other))))
          (i32.gt_u (i32.add (local.get $base) (local.get $size)) (i32.load (local.get $other)))) (then (return (i32.const 0))))
        (if (i32.and (i32.lt_u (local.get $back) (i32.add (i32.load offset=8 (local.get $other)) (i32.load offset=4 (local.get $other))))
          (i32.gt_u (i32.add (local.get $back) (local.get $size)) (i32.load offset=8 (local.get $other)))) (then (return (i32.const 0))))
        (local.set $j (i32.add (local.get $j) (i32.const 1))) (br $pairs)))
      (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $scan)))
    (local.set $count (i32.load offset=16 (global.get $VIRTUAL_MAP_STATE)))
    (if (i32.gt_u (local.get $count) (global.get $MAX_VIRTUAL_RESERVES)) (then (return (i32.const 0))))
    (local.set $i (i32.const 0))
    (block $done (loop $reserves
      (br_if $done (i32.ge_u (local.get $i) (local.get $count)))
      (local.set $rec (i32.add (global.get $VIRTUAL_RESERVE_TABLE) (i32.shl (local.get $i) (i32.const 3))))
      (local.set $base (i32.and (i32.load (local.get $rec)) (i32.const -4096)))
      (local.set $size (i32.load offset=4 (local.get $rec)))
      (if (i32.or (i32.eqz (local.get $size)) (i32.and (local.get $size) (i32.const 4095))) (then (return (i32.const 0))))
      (if (i32.le_u (i32.add (local.get $base) (local.get $size)) (local.get $base)) (then (return (i32.const 0))))
      (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $reserves)))
    (local.set $count (call $virtual_hole_count))
    (if (i32.gt_u (local.get $count) (global.get $MAX_VIRTUAL_HOLES)) (then (return (i32.const 0))))
    (local.set $i (i32.const 0))
    (block $done (loop $holes
      (br_if $done (i32.ge_u (local.get $i) (local.get $count)))
      (local.set $rec (i32.add (global.get $VIRTUAL_HOLE_TABLE) (i32.shl (local.get $i) (i32.const 3))))
      (local.set $base (i32.load (local.get $rec))) (local.set $size (i32.load offset=4 (local.get $rec)))
      (if (i32.eqz (call $virtual_backing_span_valid (local.get $base) (local.get $size))) (then (return (i32.const 0))))
      (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $holes)))
    ;; The view registry supplies section extents. Reject malformed later
    ;; entries before any operation can release an earlier valid island.
    (local.set $count (i32.load (global.get $MAPPED_VIEW_TABLE)))
    (local.set $i (i32.const 1))
    (block $done (loop $views
      (br_if $done (i32.gt_u (local.get $i) (local.get $count)))
      (local.set $rec (call $mapped_view_slot (local.get $i)))
      (local.set $base (i32.load (local.get $rec))) (local.set $size (i32.load offset=4 (local.get $rec)))
      (if (i32.or (i32.eqz (local.get $size)) (i32.and (i32.or (local.get $base) (local.get $size)) (i32.const 4095))) (then (return (i32.const 0))))
      (if (i32.le_u (i32.add (local.get $base) (local.get $size)) (local.get $base)) (then (return (i32.const 0))))
      (local.set $j (i32.const 1))
      (block $unique (loop $pairs
        (br_if $unique (i32.ge_u (local.get $j) (local.get $i)))
        (local.set $other (call $mapped_view_slot (local.get $j)))
        (if (i32.and (i32.lt_u (local.get $base) (i32.add (i32.load (local.get $other)) (i32.load offset=4 (local.get $other))))
          (i32.gt_u (i32.add (local.get $base) (local.get $size)) (i32.load (local.get $other)))) (then (return (i32.const 0))))
        (local.set $j (i32.add (local.get $j) (i32.const 1))) (br $pairs)))
      (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $views)))
    (i32.const 1))

  (func $virtual_map_lease_busy_admitted (param $base i32) (param $size i32) (result i32)
    (local $i i32) (local $rec i32) (local $leased i32) (local $arena i32)
    (if (i32.eqz (global.get $hx_control)) (then (return (call $virtual_map_lease_busy (local.get $base) (local.get $size)))))
    (local.set $arena (i32.atomic.load (region.addr $WIN16_PROCESS_ARENA 0)))
    (if (i32.or (i32.eqz (local.get $arena)) (i32.eqz (local.get $size)))
      (then (return (i32.const 0))))
    (if (i32.lt_u (i32.add (local.get $base) (local.get $size)) (local.get $base))
      (then (return (i32.const 1))))
    (block $done (loop $scan
      (br_if $done (i32.eq (local.get $i) (i32.const 16)))
      (local.set $rec (call $guest_page_translate
        (i32.add (i32.add (local.get $arena) (i32.shl (global.get $WIN16_SEG_MAX) (i32.const 16)))
          (i32.add (i32.const 0x8F00) (i32.shl (local.get $i) (i32.const 4))))))
      (if (i32.eq (local.get $rec) (global.get $NULL_SENTINEL)) (then (return (i32.const 1))))
      (if (i64.gt_u (i64.add (i64.extend_i32_u (local.get $rec)) (i64.const 16))
        (i64.shl (i64.extend_i32_u (memory.size)) (i64.const 16))) (then (return (i32.const 1))))
      (if (i64.ne (i64.load (local.get $rec)) (i64.const 0))
        (then
          (local.set $leased (i32.load offset=8 (local.get $rec)))
          (if (i32.or
            (i32.and (i32.lt_u (local.get $base) (i32.add (local.get $leased) (i32.const 0x10000)))
              (i32.lt_u (local.get $leased) (i32.add (local.get $base) (local.get $size))))
            ;; The lease ledger itself must survive until the last release.
            (i32.and (i32.lt_u (local.get $base)
                (i32.add (local.get $arena) (i32.shl (i32.add (global.get $WIN16_SEG_MAX) (i32.const 1)) (i32.const 16))))
              (i32.lt_u (local.get $arena) (i32.add (local.get $base) (local.get $size)))))
            (then (return (i32.const 1))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $scan)))
    (i32.const 0))

  (func $virtual_map_lease_mutation_busy_admitted (param $base i32) (param $size i32) (result i32)
    (local $i i32) (local $rec i32) (local $start i32) (local $length i32)
    (if (i32.eqz (global.get $hx_control)) (then (return (call $virtual_map_lease_mutation_busy (local.get $base) (local.get $size)))))
    ;; No record walk on the ordinary (no active bridge lease) path.
    (if (i32.eqz (call $virtual_map_lease_busy_admitted (i32.const 0) (i32.const -1)))
      (then (return (i32.const 0))))
    (if (call $virtual_map_lease_busy_admitted (local.get $base) (local.get $size))
      (then (return (i32.const 1))))
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (i32.load (global.get $VIRTUAL_MAP_STATE))))
      (local.set $rec (i32.add (global.get $VIRTUAL_MAP_TABLE) (i32.shl (local.get $i) (i32.const 4))))
      (local.set $start (i32.load (local.get $rec)))
      (local.set $length (i32.load offset=4 (local.get $rec)))
      (if (i32.and (i32.lt_u (local.get $base) (i32.add (local.get $start) (local.get $length)))
        (i32.lt_u (local.get $start) (i32.add (local.get $base) (local.get $size))))
        (then (if (call $virtual_map_lease_busy_admitted (local.get $start) (local.get $length))
          (then (return (i32.const 1))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $scan)))
    (i32.const 0))

  (func $virtual_map_zero_admitted (param $ptr i32) (param $len i32)
    (local $page i32) (local $end i32) (local $cell i32)
    (if (i32.eqz (global.get $hx_control))
      (then (call $zero_memory (local.get $ptr) (local.get $len)) (return)))
    (if (i32.eqz (local.get $len)) (then (return)))
    (memory.fill (local.get $ptr) (i32.const 0) (local.get $len))
    (local.set $page (i32.and (local.get $ptr) (i32.const -4096)))
    (local.set $end (i32.add (local.get $ptr) (i32.sub (local.get $len) (i32.const 1))))
    (loop $pages
      (local.set $cell (call $page_watch_cell (local.get $page)))
      (if (local.get $cell) (then
        (if (i32.atomic.load (local.get $cell)) (then (call $page_watch_bump (local.get $cell))))))
      (local.set $page (i32.add (local.get $page) (i32.const 4096)))
      (br_if $pages (i32.le_u (local.get $page) (local.get $end)))))

  ;; Bound publication uses a complete, read-only plan. LOCK_VIRTUAL_MAP is
  ;; already held and admission remains held through the apply pass. No import,
  ;; translation slow path, lock acquisition or further admission occurs here.
  ;; The plan needs one contiguous backing extent for all missing islands; a
  ;; fragmented pool can therefore refuse conservatively without changing it.
  (func $virtual_map_covering (param $ga i32) (result i32)
    (local $i i32) (local $rec i32) (local $base i32)
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (i32.load (global.get $VIRTUAL_MAP_STATE))))
      (local.set $rec (i32.add (global.get $VIRTUAL_MAP_TABLE) (i32.shl (local.get $i) (i32.const 4))))
      (local.set $base (i32.load (local.get $rec)))
      (if (i32.and (i32.ge_u (local.get $ga) (local.get $base))
        (i32.lt_u (i32.sub (local.get $ga) (local.get $base)) (i32.load offset=4 (local.get $rec))))
        (then (return (local.get $rec))))
      (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $scan)))
    (i32.const 0))

  (func $virtual_map_next_base (param $ga i32) (param $end i32) (result i32)
    (local $i i32) (local $rec i32) (local $base i32)
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (i32.load (global.get $VIRTUAL_MAP_STATE))))
      (local.set $rec (i32.add (global.get $VIRTUAL_MAP_TABLE) (i32.shl (local.get $i) (i32.const 4))))
      (local.set $base (i32.load (local.get $rec)))
      (if (i32.and (i32.gt_u (local.get $base) (local.get $ga)) (i32.lt_u (local.get $base) (local.get $end)))
        (then (local.set $end (local.get $base))))
      (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $scan)))
    (local.get $end))

  ;; Pure first-fit over the authoritative record complement in one window.
  ;; Each collision advances strictly to a validated record end.
  (func $virtual_backing_plan_window (param $lo i32) (param $hi i32) (param $size i32) (result i32)
    (local $cand i32) (local $i i32) (local $rec i32) (local $base i32) (local $end i32)
    (local.set $cand (local.get $lo))
    (loop $again
      (local.set $cand (call $uop_private_skip (local.get $cand) (local.get $size)))
      (if (i32.or (i32.gt_u (local.get $cand) (local.get $hi))
        (i32.gt_u (local.get $size) (i32.sub (local.get $hi) (local.get $cand))))
        (then (return (i32.const 0))))
      (if (i32.and (i32.lt_u (local.get $cand) (i32.add (global.get $hx_control) (i32.const 16)))
        (i32.gt_u (i32.add (local.get $cand) (local.get $size)) (global.get $hx_control)))
        (then (local.set $cand (i32.and (i32.add (global.get $hx_control) (i32.const 4111)) (i32.const -4096))) (br $again)))
      (local.set $i (i32.const 0))
      (block $scanned (loop $scan
        (br_if $scanned (i32.ge_u (local.get $i) (i32.load (global.get $VIRTUAL_MAP_STATE))))
        (local.set $rec (i32.add (global.get $VIRTUAL_MAP_TABLE) (i32.shl (local.get $i) (i32.const 4))))
        (local.set $base (i32.load offset=8 (local.get $rec)))
        (local.set $end (i32.add (local.get $base) (i32.load offset=4 (local.get $rec))))
        (if (i32.and (i32.lt_u (local.get $cand) (local.get $end))
          (i32.gt_u (i32.add (local.get $cand) (local.get $size)) (local.get $base)))
          (then (local.set $cand (local.get $end)) (br $again)))
        (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $scan)))
      (return (local.get $cand)))
    (i32.const 0))

  (func $virtual_backing_plan (param $size i32) (result i32)
    (local $answer i32) (local $end i32)
    (local.set $answer (call $virtual_backing_plan_window (global.get $VIRTUAL_BACKING_BASE)
      (region.end $VIRTUAL_BACKING_BASE) (local.get $size)))
    (if (local.get $answer) (then (return (local.get $answer))))
    (local.set $end (call $virtual_backing_ext_end))
    (if (local.get $end) (then (return (call $virtual_backing_plan_window
      (call $virtual_backing_ext_base) (local.get $end) (local.get $size)))))
    (i32.const 0))

  ;; Derived free-list entries touching a new allocation must not be handed
  ;; out again. Dropping their unused remainder is safe; the planner derives
  ;; the next free extent from live records, not from this cache.
  (func $virtual_backing_claim_planned (param $base i32) (param $size i32)
    (local $i i32) (local $ent i32) (local $lo i32) (local $end i32)
    (local.set $end (i32.add (local.get $base) (local.get $size)))
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (call $virtual_hole_count)))
      (local.set $ent (i32.add (global.get $VIRTUAL_HOLE_TABLE) (i32.shl (local.get $i) (i32.const 3))))
      (local.set $lo (i32.load (local.get $ent)))
      (if (i32.and (i32.lt_u (local.get $lo) (local.get $end))
        (i32.gt_u (i32.add (local.get $lo) (i32.load offset=4 (local.get $ent))) (local.get $base)))
        (then (call $virtual_hole_drop (local.get $i)))
        (else (local.set $i (i32.add (local.get $i) (i32.const 1)))))
      (br $scan)))
    (if (i32.lt_u (local.get $base) (region.end $VIRTUAL_BACKING_BASE))
      (then (if (i32.gt_u (local.get $end) (i32.load offset=4 (global.get $VIRTUAL_MAP_STATE)))
        (then (i32.store offset=4 (global.get $VIRTUAL_MAP_STATE) (local.get $end)))))
      (else (if (i32.gt_u (local.get $end) (i32.load offset=24 (global.get $VIRTUAL_MAP_STATE)))
        (then (i32.store offset=24 (global.get $VIRTUAL_MAP_STATE) (local.get $end)))))))

  (func $virtual_map_commit_planned (param $guest i32) (param $size i32) (param $protect i32) (result i32)
    (local $end i32) (local $cursor i32) (local $next i32) (local $rec i32)
    (local $missing i32) (local $records i32) (local $back i32) (local $len i32) (local $count i32)
    (if (i32.eqz (call $virtual_map_publication_valid)) (then (return (i32.const 0))))
    (if (i32.or (i32.eqz (local.get $size))
      (i32.and (i32.or (local.get $guest) (local.get $size)) (i32.const 4095))) (then (return (i32.const 0))))
    (local.set $end (i32.add (local.get $guest) (local.get $size)))
    (if (i32.or (i32.le_u (local.get $end) (local.get $guest))
      (i32.eqz (call $guest_page_protection_valid (local.get $protect)))) (then (return (i32.const 0))))
    (if (call $virtual_map_lease_mutation_busy_admitted (local.get $guest) (local.get $size)) (then (return (i32.const 0))))
    (local.set $cursor (local.get $guest))
    (block $planned (loop $plan
      (br_if $planned (i32.ge_u (local.get $cursor) (local.get $end)))
      (local.set $rec (call $virtual_map_covering (local.get $cursor)))
      (if (local.get $rec)
        (then
          (if (i32.and (i32.load offset=12 (local.get $rec)) (i32.const 0x40000000)) (then (return (i32.const 0))))
          (local.set $next (i32.add (i32.load (local.get $rec)) (i32.load offset=4 (local.get $rec)))))
        (else
          (local.set $next (call $virtual_map_next_base (local.get $cursor) (local.get $end)))
          (local.set $missing (i32.add (local.get $missing) (i32.sub (local.get $next) (local.get $cursor))))
          (local.set $records (i32.add (local.get $records) (i32.const 1)))))
      (local.set $cursor (local.get $next)) (br $plan)))
    (local.set $count (i32.load (global.get $VIRTUAL_MAP_STATE)))
    (if (i32.gt_u (local.get $records) (i32.sub (global.get $MAX_VIRTUAL_MAPS) (local.get $count))) (then (return (i32.const 0))))
    (if (local.get $missing) (then
      (local.set $back (call $virtual_backing_plan (local.get $missing)))
      (if (i32.eqz (local.get $back)) (then (return (i32.const 0))))))
    ;; Apply: all ordinary refusals above precede the first mutation. The
    ;; remaining raw publications have already had every operand validated.
    (if (local.get $missing) (then (call $virtual_backing_claim_planned (local.get $back) (local.get $missing))))
    (local.set $cursor (local.get $guest))
    (block $applied (loop $apply
      (br_if $applied (i32.ge_u (local.get $cursor) (local.get $end)))
      (local.set $rec (call $virtual_map_covering (local.get $cursor)))
      (if (local.get $rec)
        (then
          (local.set $next (i32.add (i32.load (local.get $rec)) (i32.load offset=4 (local.get $rec))))
          (if (i32.gt_u (local.get $next) (local.get $end)) (then (local.set $next (local.get $end))))
          (if (i32.eqz (call $virtual_map_republish_locked_admitted (local.get $rec) (local.get $cursor) (local.get $next) (local.get $protect)))
            (then (call $hx_abandon) (unreachable))))
        (else
          (local.set $next (call $virtual_map_next_base (local.get $cursor) (local.get $end)))
          (local.set $len (i32.sub (local.get $next) (local.get $cursor)))
          (call $virtual_map_zero_admitted (local.get $back) (local.get $len))
          (if (i32.eqz (call $guest_page_publish_range_admitted (local.get $cursor) (local.get $len) (local.get $back) (local.get $protect)))
            (then (call $hx_abandon) (unreachable)))
          (local.set $rec (i32.add (global.get $VIRTUAL_MAP_TABLE) (i32.shl (local.get $count) (i32.const 4))))
          (i32.store (local.get $rec) (local.get $cursor))
          (i32.store offset=4 (local.get $rec) (local.get $len))
          (i32.store offset=8 (local.get $rec) (local.get $back))
          (i32.store offset=12 (local.get $rec) (local.get $protect))
          (local.set $count (i32.add (local.get $count) (i32.const 1)))
          (i32.atomic.store (global.get $VIRTUAL_MAP_STATE) (local.get $count))
          (local.set $back (i32.add (local.get $back) (local.get $len)))))
      (local.set $cursor (local.get $next)) (br $apply)))
    (call $virtual_shared_top_observe (local.get $guest))
    (local.get $guest))

  (func $virtual_backing_span_valid (param $base i32) (param $size i32) (result i32)
    (local $end i64)
    (if (i32.or (i32.eqz (local.get $size)) (i32.and (i32.or (local.get $base) (local.get $size)) (i32.const 4095))) (then (return (i32.const 0))))
    (local.set $end (i64.add (i64.extend_i32_u (local.get $base)) (i64.extend_i32_u (local.get $size))))
    (i32.or
      (i32.and (i32.ge_u (local.get $base) (global.get $VIRTUAL_BACKING_BASE))
        (i64.le_u (local.get $end) (i64.extend_i32_u (region.end $VIRTUAL_BACKING_BASE))))
      (i32.and (i32.ge_u (local.get $base) (call $virtual_backing_ext_base))
        (i64.le_u (local.get $end) (i64.shl (i64.extend_i32_u (memory.size)) (i64.const 16))))))

  (func $virtual_reserve_find_locked
      (param $size i32) (param $down i32) (param $protect i32) (result i32)
    (local $cand i32) (local $edge i32) (local $top i32) (local $min i32)
    (local $retry i32)
    (local.set $min (call $virtual_alloc_min))
    (if (i32.or (i32.eqz (local.get $size))
          (i32.gt_u (local.get $size)
            (i32.sub (global.get $VIRTUAL_ALLOC_TOP_INIT) (local.get $min))))
      (then (return (i32.const 0))))

    ;; Never return an address whose pending ownership cannot be recorded.
    (if (i32.or (i32.load offset=20 (global.get $VIRTUAL_MAP_STATE))
          (i32.ge_u (i32.load offset=16 (global.get $VIRTUAL_MAP_STATE))
            (global.get $MAX_VIRTUAL_RESERVES)))
      (then

        (return (i32.const 0))))
    (local.set $cand (local.get $min))
    (if (local.get $down)
      (then
        (local.set $top (i32.atomic.load offset=8 (global.get $VIRTUAL_MAP_STATE)))
        (if (i32.eqz (local.get $top))
          (then (local.set $top (global.get $virtual_alloc_top))))
        (if (i32.eqz (local.get $top))
          (then (local.set $top (global.get $VIRTUAL_ALLOC_TOP_INIT))))
        (if (i32.eq (local.get $down) (i32.const 2))
          (then (local.set $top (global.get $VIRTUAL_ALLOC_TOP_INIT))))
        (if (i32.gt_u (local.get $top) (global.get $VIRTUAL_ALLOC_TOP_INIT))
          (then (local.set $top (global.get $VIRTUAL_ALLOC_TOP_INIT))))
        (local.set $cand (i32.const 0))
        (if (i32.ge_u (local.get $top) (local.get $size))
          (then (local.set $cand (i32.and
            (i32.sub (local.get $top) (local.get $size)) (i32.const -65536)))))))
    (block $failed (loop $search
      (if (i32.or (i32.lt_u (local.get $cand) (local.get $min))
            (i32.gt_u (local.get $cand)
              (i32.sub (global.get $VIRTUAL_ALLOC_TOP_INIT) (local.get $size))))
        (then
          ;; A low live allocation can pin the cursor. Search all gaps above
          ;; it once before failing, so fragmented large capacity stays usable.
          (if (i32.and (local.get $down) (i32.eqz (local.get $retry)))
            (then
              (local.set $retry (i32.const 1))
              (local.set $cand (i32.and
                (i32.sub (global.get $VIRTUAL_ALLOC_TOP_INIT) (local.get $size))
                (i32.const -65536)))
              (br $search)))
          (br $failed)))
      (local.set $edge (call $virtual_range_edge_locked
        (local.get $cand) (local.get $size) (i32.eqz (local.get $down))))
      (if (i32.eqz (local.get $edge))
        (then
          ;; Pure placement plan: ownership is published only by the caller.

          (return (local.get $cand))))
      (if (local.get $down)
        (then
          (local.set $cand (i32.const 0))
          (if (i32.ge_u (local.get $edge) (local.get $size))
            (then (local.set $cand (i32.and
              (i32.sub (local.get $edge) (local.get $size)) (i32.const -65536))))))
        (else
          (local.set $cand (i32.and
            (i32.add (local.get $edge) (i32.const 65535)) (i32.const -65536)))))
      (br $search)))

    (i32.const 0))

  (func $virtual_alloc_committed_participating (param $size i32) (result i32)
    (local $answer i32) (local $participation i32)
    (if (i32.eqz (call $publication_map_lock_acquire)) (then (return (i32.const 0))))
    (local.set $participation (call $hx_publication_enter))
    (if (local.get $participation) (then
      (if (call $virtual_map_publication_valid) (then
        (local.set $answer (call $virtual_alloc_committed_admitted (local.get $size)))))
      (call $hx_publication_leave (local.get $participation))))
    (call $lock_release (global.get $LOCK_VIRTUAL_MAP))
    (local.get $answer))
  (func $virtual_alloc_committed_admitted (param $size i32) (result i32)
    (local $guest i32)
    (if (i32.or (i32.eqz (local.get $size)) (i32.and (local.get $size) (i32.const 4095))) (then (return (i32.const 0))))
    (local.set $guest (call $virtual_reserve_find_locked (local.get $size) (i32.const 1) (i32.const 0x40)))
    (if (i32.eqz (local.get $guest)) (then (return (i32.const 0))))
    (if (i32.eqz (call $virtual_map_commit_planned (local.get $guest) (local.get $size) (i32.const 0x40))) (then (return (i32.const 0))))
    (call $virtual_reserve_record_locked (local.get $guest) (local.get $size) (i32.const 0x40))
    (global.set $virtual_alloc_top (local.get $guest))
    (local.get $guest))

  (func $virtual_alloc_sparse_participating
      (param $guest i32) (param $size i32) (param $type i32) (param $protect i32) (result i32)
    (local $answer i32) (local $participation i32)
    (if (i32.eqz (call $publication_map_lock_acquire)) (then (return (i32.const 0))))
    (local.set $participation (call $hx_publication_enter))
    (if (local.get $participation) (then
      (if (call $virtual_map_publication_valid) (then
        (local.set $answer (call $virtual_alloc_sparse_admitted (local.get $guest) (local.get $size) (local.get $type) (local.get $protect)))))
      (call $hx_publication_leave (local.get $participation))))
    (call $lock_release (global.get $LOCK_VIRTUAL_MAP))
    (local.get $answer))
  (func $virtual_alloc_sparse_admitted
      (param $guest i32) (param $size i32) (param $type i32) (param $protect i32) (result i32)
    (local $reserve i32) (local $commit i32)
    (if (i32.or (i32.eqz (local.get $size)) (i32.and (i32.or (local.get $guest) (local.get $size)) (i32.const 4095))) (then (return (i32.const 0))))
    (if (i32.eqz (call $guest_page_protection_valid (local.get $protect))) (then (return (i32.const 0))))
    (local.set $commit (i32.and (local.get $type) (i32.const 0x1000)))
    (local.set $reserve (i32.and (local.get $type) (i32.const 0x2000)))
    (if (local.get $guest)
      (then
        ;; Preserve the existing fixed-high-address helper contract: it backs
        ;; the requested pages, with an additional ownership claim on RESERVE.
        (local.set $commit (i32.const 1))
        (if (i32.le_u (i32.add (local.get $guest) (local.get $size)) (local.get $guest)) (then (return (i32.const 0))))
        (if (local.get $reserve) (then
          (if (i32.or (i32.load offset=20 (global.get $VIRTUAL_MAP_STATE))
            (i32.ge_u (i32.load offset=16 (global.get $VIRTUAL_MAP_STATE)) (global.get $MAX_VIRTUAL_RESERVES))) (then (return (i32.const 0))))
          (if (call $virtual_range_blocker_locked (local.get $guest) (local.get $size)) (then (return (i32.const 0)))))))
      (else
        (local.set $reserve (i32.const 1))
        (local.set $guest (call $virtual_reserve_find_locked (local.get $size)
          (select (i32.const 2) (i32.const 0) (i32.and (local.get $type) (i32.const 0x100000))) (local.get $protect)))
        (if (i32.eqz (local.get $guest)) (then (return (i32.const 0))))))
    (if (local.get $commit) (then
      (if (i32.eqz (call $virtual_map_commit_planned (local.get $guest) (local.get $size) (local.get $protect))) (then (return (i32.const 0))))))
    (if (local.get $reserve) (then
      (call $virtual_reserve_record_locked (local.get $guest) (local.get $size) (local.get $protect))))
    (local.get $guest))

  ;; The caller completed translation outside admission, and holds the DLL
  ;; loader lock. Revalidate the resident direct affine mapping under map lock
  ;; before publishing its protection override. No paging occurs while held.
  (func $guest_page_publish_direct_locked (param $guest i32) (param $size i32) (param $back i32) (param $protect i32) (result i32)
    (local $answer i32) (local $participation i32) (local $wa i32)
    (if (i32.eqz (call $publication_map_lock_acquire)) (then (return (i32.const 0))))
    (local.set $participation (call $hx_publication_enter))
    (if (local.get $participation) (then
      (local.set $wa (i32.add (i32.sub (local.get $guest) (global.get $image_base)) (global.get $GUEST_BASE)))
      (if (i32.and (i32.eq (local.get $wa) (local.get $back))
        (call $g2w_direct_span (local.get $wa) (local.get $size)))
        (then (local.set $answer (call $guest_page_publish_range_admitted (local.get $guest) (local.get $size) (local.get $back) (local.get $protect)))))
      (call $hx_publication_leave (local.get $participation))))
    (call $lock_release (global.get $LOCK_VIRTUAL_MAP))
    (local.get $answer))

  ;; Waiting acquisition is allowed only before the outermost admission.
  ;; A nested writer gets one bounded CAS (or same-owner recursion), never a
  ;; spin, import, lock upgrade, or unprotected fallthrough on contention.
  (func $publication_map_lock_acquire (result i32)
    (local $me i32) (local $depth i32)
    (if (i32.eqz (global.get $hx_depth))
      (then (call $lock_acquire (global.get $LOCK_VIRTUAL_MAP)) (return (i32.const 1))))
    (if (i32.or (global.get $hx_retired) (i32.ne (global.get $hx_mode) (i32.const 1)))
      (then (return (i32.const 0))))
    (local.set $me (call $lock_owner_id))
    (if (i32.eq (i32.atomic.load (global.get $LOCK_VIRTUAL_MAP)) (local.get $me))
      (then
        (local.set $depth (i32.load offset=4 (global.get $LOCK_VIRTUAL_MAP)))
        (if (i32.ge_u (local.get $depth) (i32.const 0x7ffffffe)) (then (return (i32.const 0))))
        (i32.store offset=4 (global.get $LOCK_VIRTUAL_MAP) (i32.add (local.get $depth) (i32.const 1)))
        (return (i32.const 1))))
    (if (i32.atomic.rmw.cmpxchg (global.get $LOCK_VIRTUAL_MAP) (i32.const 0) (local.get $me))
      (then (return (i32.const 0))))
    (i32.store offset=4 (global.get $LOCK_VIRTUAL_MAP) (i32.const 1))
    (i32.const 1))

  (func $virtual_reserve_at_participating (param $guest i32) (param $size i32) (param $protect i32) (result i32)
    (local $answer i32) (local $participation i32)
    (if (i32.or (i32.eqz (local.get $size)) (i32.and (i32.or (local.get $guest) (local.get $size)) (i32.const 4095))) (then (return (i32.const 0))))
    (if (i32.or (i32.le_u (i32.add (local.get $guest) (local.get $size)) (local.get $guest))
      (i32.eqz (call $guest_page_protection_valid (local.get $protect)))) (then (return (i32.const 0))))
    (if (i32.eqz (call $publication_map_lock_acquire)) (then (return (i32.const 0))))
    (local.set $participation (call $hx_publication_enter))
    (if (local.get $participation) (then
      (if (call $virtual_map_publication_valid) (then
        (if (i32.lt_u (i32.load offset=16 (global.get $VIRTUAL_MAP_STATE)) (global.get $MAX_VIRTUAL_RESERVES)) (then
          (if (i32.eqz (call $virtual_range_blocker_locked (local.get $guest) (local.get $size))) (then
            (call $virtual_reserve_record_locked (local.get $guest) (local.get $size) (local.get $protect))
            (local.set $answer (i32.const 1))))))))
      (call $hx_publication_leave (local.get $participation))))
    (call $lock_release (global.get $LOCK_VIRTUAL_MAP))
    (local.get $answer))
