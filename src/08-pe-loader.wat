  ;; ============================================================
  ;; PE LOADER
  ;; ============================================================
  ;; Process-owned immutable EXE TLS recipe: index, raw/zero lengths, callback
  ;; count, then callback VAs and a private copy of the initial template.
  ;; Children inherit this address, never the primary's writable TLS block.
  (global $exe_tls_recipe (mut i32) (i32.const 0))
  (global $exe_tls_owned_block (mut i32) (i32.const 0))
  (func (export "get_exe_tls_recipe") (result i32) (global.get $exe_tls_recipe))
  (func (export "get_exe_tls_owned_block") (result i32) (global.get $exe_tls_owned_block))
  (func $load_pe (export "load_pe") (param $size i32) (result i32)
    (local $pe_off i32) (local $num_sections i32) (local $opt_hdr_size i32)
    (local $section_off i32) (local $i i32) (local $vaddr i32) (local $vsize i32)
    (local $raw_off i32) (local $raw_size i32) (local $import_rva i32) (local $import_size i32)
    (local $tls_rva i32) (local $tls_size i32) (local $startup i32)
    (local $src i32) (local $dst i32) (local $characteristics i32)
    (local $mapped_size i32) (local $copy_size i32) (local $initialized_size i32)

    (call $committed_return_unsupported (i32.const 8))
    (if (global.get $native_store_on) (then (call $native_store_invalidate)))
    (if (i32.and (global.get $selective_watch_on) (global.get $selective_watch_running))
      (then (i32.atomic.store offset=20 (global.get $SELECTIVE_WATCH) (i32.const 4))))
    (if (global.get $pending_seen) (then (call $pending_gap)))
    ;; Failure codes (lib/process-boot.js names each one): -1 no MZ, -2 no
    ;; PE/NE header, -3/-4 from the NE path, -5 imports, -6..-9 from
    ;; $pe_image_preflight (headers, file layout, SizeOfImage, guest window),
    ;; -10 an oversized image's tail could not be page-backed
    ;; ($pe_image_tail_map), 0 no static TLS slots. Everything up to -9 returns
    ;; before any process state or guest byte is touched; -10 before any guest
    ;; byte of the image is written.
    (if (i32.or (i32.lt_u (local.get $size) (i32.const 0x40))
                (i32.gt_u (local.get $size) (global.get $PE_STAGING_SIZE)))
      (then (return (i32.const -6))))
    (if (i32.ne (i32.load16_u (global.get $PE_STAGING)) (i32.const 0x5A4D)) (then (return (i32.const -1))))
    (if (i32.gt_u (i32.load (region.addr $PE_STAGING 0x3C)) (i32.sub (local.get $size) (i32.const 4)))
      (then (return (i32.const -2))))
    (local.set $pe_off (i32.add (global.get $PE_STAGING)
      (i32.load (region.addr $PE_STAGING 0x3C))))
    ;; A 16-bit image has an 'NE' header where a PE has 'PE\0\0'. It shares
    ;; nothing else with this loader, so hand it over whole.
    (if (i32.eq (i32.load16_u (local.get $pe_off)) (i32.const 0x454E))
      (then (return (call $load_ne (local.get $size)))))
    (if (i32.ne (i32.load (local.get $pe_off)) (i32.const 0x00004550)) (then (return (i32.const -2))))
    ;; Headers and the whole section table, before anything is copied (#43).
    (local.set $i (call $pe_image_preflight (local.get $size) (i32.const 1)))
    (if (local.get $i) (then (return (local.get $i))))
    ;; Replacing an EXE while startup DLLs still own process-heap recipes is
    ;; not a module-unload operation. Refuse before changing heap/epoch/image;
    ;; otherwise an old DLL's slot/template could enter the replacement heap.
    (if (call $has_startup_dll_tls) (then (return (i32.const -11))))
    (if (i32.eqz (call $win16_process_arena_release)) (then (return (i32.const -4))))
    (call $win16_guest_request_cancel)
    (call $invocation_process_begin)
    ;; New PE lifetime. Subsystem is in the preflight-validated optional header;
    ;; thread instantiation must never reset this process-shared first-idle latch.
    (i32.atomic.store (global.get $INPUT_IDLE_STATE)
      (select (i32.const 4) (i32.const 0)
        (i32.eq (i32.load16_u offset=92 (local.get $pe_off)) (i32.const 3))))
    ;; A new process must not inherit the retired NE host request park.
    (if (i32.eq (global.get $yield_reason) (i32.const 18))
      (then
        (global.set $yield_reason (i32.const 0))
        (global.set $yield_flag (i32.const 0))))

    (local.set $num_sections (i32.load16_u (i32.add (local.get $pe_off) (i32.const 6))))
    (local.set $opt_hdr_size (i32.load16_u (i32.add (local.get $pe_off) (i32.const 20))))
    (global.set $image_base (i32.load (i32.add (local.get $pe_off) (i32.const 52))))
    (global.set $entry_point (i32.add (global.get $image_base) (i32.load (i32.add (local.get $pe_off) (i32.const 40)))))
    ;; A new process reuses thunk slots; old hook descriptors cannot survive.
    (call $zero_memory (global.get $THUNK_PATCH_STATE) (global.get $THUNK_PATCH_STATE_SIZE))
    ;; A new process replaces the heap behind the native system image.
    ;; Its published identity and explicit references cannot survive reuse.
    (call $zero_memory (global.get $KERNEL32_MODULE) (global.get $KERNEL32_MODULE_SIZE))
    (call $zero_memory (global.get $STATIC_SYS_DLL_IMAGES) (global.get $STATIC_SYS_DLL_IMAGES_SIZE))
    ;; Compute guest-space thunk zone bounds
    (global.set $thunk_guest_base (i32.add (i32.sub (global.get $THUNK_BASE) (global.get $GUEST_BASE)) (global.get $image_base)))
    (global.set $thunk_guest_end  (i32.add (i32.sub (global.get $THUNK_END)  (global.get $GUEST_BASE)) (global.get $image_base)))
    (local.set $import_rva (call $pe_staged_directory (local.get $pe_off) (i32.const 1) (i32.const 0)))
    (local.set $import_size (call $pe_staged_directory (local.get $pe_off) (i32.const 1) (i32.const 4)))
    ;; TLS directory = data directory entry 9 (offset 192 from PE header).
    (local.set $tls_rva (call $pe_staged_directory (local.get $pe_off) (i32.const 9) (i32.const 0)))
    (local.set $tls_size (call $pe_staged_directory (local.get $pe_off) (i32.const 9) (i32.const 4)))
    ;; Resource directory RVA = data directory entry 2 (offset 136 in optional header)
    (global.set $rsrc_rva (call $pe_staged_directory (local.get $pe_off) (i32.const 2) (i32.const 0)))
    ;; Export directory = data directory entry 0 (offset 120). Usually zero; a
    ;; game whose engine lives in the EXE and whose DLLs import back out of it
    ;; needs this to resolve those imports.
    (global.set $exe_export_rva (call $pe_staged_directory (local.get $pe_off) (i32.const 0) (i32.const 0)))

    ;; Store SizeOfImage for DLL loader
    (global.set $exe_size_of_image (i32.load (i32.add (local.get $pe_off) (i32.const 80))))
    (call $win16_ls32_image_begin)
    ;; SizeOfStackReserve (optional header +72) sizes every thread stack the
    ;; guest does not size itself; lib/thread-manager.js reads it.
    (global.set $exe_stack_reserve (i32.load (i32.add (local.get $pe_off) (i32.const 96))))
    ;; Set heap to be above the image. Publishes to HEAP_SHARED so guest threads,
    ;; which are separate instances and get their own copy of every global, start
    ;; from the same process heap instead of a private replica of this cursor.
    (call $heap_init
      (i32.add (global.get $image_base) (global.get $exe_size_of_image)))
    ;; TLS registry/vector addresses belong to the replaced process heap. Do
    ;; not reuse them after remapping an EXE (possibly with a different size).
    ;; This is loader TLS state only, not allocator/arena ownership transfer.
    (global.set $tls_slots (i32.const 0))
    (global.set $exe_tls_recipe (i32.const 0))
    (global.set $exe_tls_owned_block (i32.const 0))
    (global.set $dll_tls_owned_blocks (i32.const 0))
    (global.set $tls_registry_node (i32.const 0))
    (call $zero_memory (global.get $TLS_NEXT_INDEX_SHARED) (global.get $TLS_NEXT_INDEX_SHARED_SIZE))
    (global.set $heap_sparse_ptr (i32.const 0))
    (global.set $heap_sparse_end (i32.const 0))
    ;; VirtualAlloc(NULL, MEM_RESERVE) uses sparse high guest addresses. Commits
    ;; get backing memory through $virtual_map_commit instead of consuming the
    ;; low HeapAlloc arena.
    (global.set $virtual_alloc_top (global.get $VIRTUAL_ALLOC_TOP_INIT))
    (call $zero_memory (global.get $VIRTUAL_MAP_STATE)
      (i32.add (global.get $VIRTUAL_MAP_STATE_SIZE) (global.get $VIRTUAL_MAP_TABLE_SIZE)))
    (call $zero_memory (global.get $GUEST_PAGE_TABLE)
      (global.get $GUEST_PAGE_TABLE_SIZE))
    (i32.store (region.addr $VIRTUAL_MAP_STATE 4)
      (global.get $VIRTUAL_BACKING_BASE))
    ;; An image larger than the GUEST_BASE region gets its tail page-backed
    ;; before any byte of it is written. The sparse pool was just emptied, so
    ;; the only way this fails is a pool smaller than the tail, which the
    ;; preflight's stack bound already rules out; fail the load rather than
    ;; write the tail over the emulator tables that follow GUEST_BASE.
    (if (i32.eqz (call $pe_image_tail_map)) (then (return (i32.const -10))))

    ;; Copy DOS+PE headers into guest memory (CRT startup reads MZ signature from image base)
    (call $memcpy (global.get $GUEST_BASE) (global.get $PE_STAGING)
      (i32.load (i32.add (local.get $pe_off) (i32.const 84))))  ;; SizeOfHeaders

    (local.set $section_off (i32.add (local.get $pe_off) (i32.add (i32.const 24) (local.get $opt_hdr_size))))
    (local.set $i (i32.const 0))
    (block $sd (loop $sl
      (br_if $sd (i32.ge_u (local.get $i) (local.get $num_sections)))
      (local.set $vsize (i32.load (i32.add (local.get $section_off) (i32.const 8))))
      (local.set $vaddr (i32.load (i32.add (local.get $section_off) (i32.const 12))))
      (local.set $raw_size (i32.load (i32.add (local.get $section_off) (i32.const 16))))
      (local.set $raw_off (i32.load (i32.add (local.get $section_off) (i32.const 20))))
      (local.set $characteristics (i32.load (i32.add (local.get $section_off) (i32.const 36))))
      ;; Watcom PE images use VirtualSize=0 and put the committed extent in
      ;; SizeOfRawData. A zero PointerToRawData is BSS, regardless of flags.
      ;; Packers also emit combined CODE/IDATA/UDATA characteristics on a single
      ;; section with real raw bytes; the UDATA bit does not discard those bytes.
      (local.set $mapped_size
        (if (result i32) (i32.gt_u (local.get $vsize) (local.get $raw_size))
          (then (local.get $vsize))
          (else (local.get $raw_size))))
      (local.set $copy_size
        (if (result i32) (i32.eqz (local.get $raw_off))
          (then (i32.const 0))
          (else (local.get $raw_size))))
      ;; $pe_image_preflight bounded $vaddr and the declared extent by
      ;; SizeOfImage; raw bytes past VirtualSize may still run beyond it, so
      ;; clamp that tail rather than write past the image.
      (if (i32.gt_u (local.get $mapped_size)
            (i32.sub (global.get $exe_size_of_image) (local.get $vaddr)))
        (then (local.set $mapped_size
          (i32.sub (global.get $exe_size_of_image) (local.get $vaddr)))))
      (if (i32.gt_u (local.get $copy_size) (local.get $mapped_size))
        (then (local.set $copy_size (local.get $mapped_size))))
      (local.set $initialized_size (local.get $copy_size))
      ;; The host prehydrates initialized section bytes whose file offsets lie
      ;; beyond the fixed staging buffer. Copy only bytes that are actually in
      ;; staging, but preserve the full initialized extent so imports and PE
      ;; resources can consume that prehydrated tail during this load.
      (if (i32.gt_u (i32.add (local.get $raw_off) (local.get $copy_size)) (local.get $size))
        (then
          (local.set $copy_size
            (if (result i32) (i32.lt_u (local.get $raw_off) (local.get $size))
              (then (i32.sub (local.get $size) (local.get $raw_off)))
              (else (i32.const 0))))
          ;; A file shorter than staging was staged whole, so nothing was
          ;; prehydrated: the raw tail past the end of the file is zero, as
          ;; on Windows, not whatever an earlier image left there.
          (if (i32.lt_u (local.get $size) (global.get $PE_STAGING_SIZE))
            (then (local.set $initialized_size (local.get $copy_size))))))
      ;; Through $pe_image_copy/$pe_image_zero, never GUEST_BASE + vaddr: past
      ;; GUEST_BASE's end the image is page-backed ($pe_image_tail_map).
      (local.set $src (i32.add (global.get $PE_STAGING) (local.get $raw_off)))
      (if (local.get $copy_size)
        (then (call $pe_image_copy (local.get $vaddr) (local.get $src) (local.get $copy_size))))
      ;; Zero BSS/unbacked tail through the complete mapped section extent.
      (if (i32.gt_u (local.get $mapped_size) (local.get $initialized_size))
        (then (call $pe_image_zero
          (i32.add (local.get $vaddr) (local.get $initialized_size))
          (i32.sub (local.get $mapped_size) (local.get $initialized_size)))))
      (if (i32.and (local.get $characteristics) (i32.const 0x20))
        (then
          (global.set $code_start (i32.add (global.get $image_base) (local.get $vaddr)))
          (global.set $code_end (i32.add (global.get $code_start) (local.get $mapped_size)))))
      (local.set $section_off (i32.add (local.get $section_off) (i32.const 40)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $sl)))

    ;; -5: the import directory leaves the image or cannot fit the thunk zone
    ;; (issue #22). lib/process-boot.js turns it into a thrown load failure.
    (if (i32.ne (local.get $import_rva) (i32.const 0))
      (then
        (if (i32.eqz (call $process_imports (local.get $import_rva) (local.get $import_size)))
          (then (return (i32.const -5))))))

    (global.set $eip (global.get $entry_point))
    ;; ESP is a guest address; reserve a zero return word below StackBase so a
    ;; returning self-extractor entry point stops instead of executing garbage.
    (i32.store offset=16 (global.get $reg_base) (i32.add
      (i32.sub (i32.add (global.get $GUEST_STACK) (global.get $GUEST_STACK_SIZE))
               (global.get $GUEST_BASE))
      (i32.sub (global.get $image_base) (i32.const 4))))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.const 0))
    (i32.store offset=0 (global.get $reg_base) (i32.const 0)) (i32.store offset=4 (global.get $reg_base) (i32.const 0))
    (i32.store offset=8 (global.get $reg_base) (i32.const 0)) (i32.store offset=12 (global.get $reg_base) (i32.const 0))
    (i32.store offset=20 (global.get $reg_base) (i32.const 0)) (i32.store offset=24 (global.get $reg_base) (i32.const 0))
    (i32.store offset=28 (global.get $reg_base) (i32.const 0)) (global.set $df (i32.const 0))
    ;; Allocate fake TIB (Thread Information Block) for FS segment
    (global.set $fs_base (call $heap_alloc (i32.const 256)))
    (if (i32.eqz (global.get $fs_base)) (then (return (i32.const -11))))
    (call $zero_memory (call $g2w (global.get $fs_base)) (i32.const 256))
    ;; TIB+0: SEH chain head (set to -1 = end of chain)
    (call $gs32 (global.get $fs_base) (i32.const 0xFFFFFFFF))
    ;; TIB+0x18: Self-pointer (linear address of TIB)
    (call $gs32 (i32.add (global.get $fs_base) (i32.const 0x18)) (global.get $fs_base))
    ;; TIB+0x04: Stack top
    (call $gs32 (i32.add (global.get $fs_base) (i32.const 0x04))
      (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    ;; TIB+0x08: Stack bottom
    (call $gs32 (i32.add (global.get $fs_base) (i32.const 0x08))
      (i32.sub (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 4)) (global.get $GUEST_STACK_SIZE)))
    ;; TIB+0x2c: ThreadLocalStoragePointer — point at our TLS slot array so that
    ;; apps doing direct FS:[0x2c][index*4] reads (bypassing TlsGetValue) see the
    ;; same values our TlsSetValue writes. Eagerly allocate the slot array.
    (if (i32.eqz (call $tls_ensure_slots))
      (then (global.set $last_error (i32.const 8)) (return (i32.const 0))))
    (call $gs32 (i32.add (global.get $fs_base) (i32.const 0x2c)) (global.get $tls_slots))
    ;; TIB+0x30: on Win9x this is the process database, a pointer into the
    ;; shared arena above 0x80000000; NT keeps its PEB (below 2 GB) here. Code
    ;; tells the two apart by the sign bit alone (Moorhuhn 3's packer takes
    ;; its Win9x path on `test eax,eax / js`), so the high bit is the ABI.
    (call $gs32 (i32.add (global.get $fs_base) (i32.const 0x30)) (global.get $WIN9X_PROCESS_DB))
    ;; Prepare guest calls, never execute them during mapping. The normal main
    ;; scheduler (including CREATE_SUSPENDED admission) owns this continuation.
    ;; -11 refuses malformed/unsupported callback initialization explicitly.
    (local.set $startup (call $pe_exe_tls_prepare (local.get $tls_rva) (local.get $tls_size)))
    (if (i32.eq (local.get $startup) (i32.const -11)) (then (return (i32.const -11))))
    (global.get $entry_point))

  ;; Main EXE only. Bounds precede every directory/list read. The host hydrates
  ;; large-image sparse tails AFTER load_pe returns, so this bounded startup
  ;; path explicitly refuses TLS spans there rather than mistake zero backing
  ;; for an empty callback array. No PE VA becomes a direct host pointer.
  (func $pe_exe_tls_span (param $ga i32) (param $len i32) (result i32)
    (local $rva i32)
    (if (i32.lt_u (local.get $ga) (global.get $image_base)) (then (return (i32.const 0))))
    (local.set $rva (i32.sub (local.get $ga) (global.get $image_base)))
    (if (i32.gt_u (local.get $rva) (global.get $exe_size_of_image)) (then (return (i32.const 0))))
    (if (i32.gt_u (local.get $len) (i32.sub (global.get $exe_size_of_image) (local.get $rva)))
      (then (return (i32.const 0))))
    (if (i32.gt_u (local.get $rva) (global.get $GUEST_BASE_SIZE)) (then (return (i32.const 0))))
    (if (i32.gt_u (local.get $len) (i32.sub (global.get $GUEST_BASE_SIZE) (local.get $rva)))
      (then (return (i32.const 0))))
    (i32.ne (call $g2w_affine_span (local.get $ga) (local.get $len)) (global.get $NULL_SENTINEL)))

  ;; PE32 main EXE validation and initial process attach. The immutable recipe
  ;; also feeds subsequent current-process guest thread initialization.
  ;; An executable bootstrap uses ordinary guest CALL/RET, so yields and
  ;; snapshots retain the real EIP/ESP without a host-side callback queue.
  (func $pe_exe_tls_prepare (param $rva i32) (param $size i32) (result i32)
    (local $directory i32) (local $array i32) (local $slot i32) (local $target i32)
    (local $count i32) (local $i i32) (local $bootstrap i32) (local $pc i32)
    (if (i32.eqz (local.get $rva))
      (then (return (select (global.get $entry_point) (i32.const -11) (i32.eqz (local.get $size))))))
    (if (i32.or (i32.lt_u (local.get $size) (i32.const 24))
          (i32.gt_u (local.get $rva) (global.get $exe_size_of_image)))
      (then (return (i32.const -11))))
    (if (i32.gt_u (local.get $size) (i32.sub (global.get $exe_size_of_image) (local.get $rva)))
      (then (return (i32.const -11))))
    (local.set $directory (i32.add (global.get $image_base) (local.get $rva)))
    (if (i32.eqz (call $pe_exe_tls_span (local.get $directory) (i32.const 24)))
      (then (return (i32.const -11))))
    (local.set $array (call $gl32 (i32.add (local.get $directory) (i32.const 12))))
    (if (i32.eqz (call $pe_exe_tls_data_check (local.get $directory)))
      (then (return (i32.const -11))))
    (local.set $slot (local.get $array))
    (block $end (loop $scan
      (br_if $end (i32.eqz (local.get $array)))
      (if (i32.eqz (call $pe_exe_tls_span (local.get $slot) (i32.const 4)))
        (then (return (i32.const -11))))
      (local.set $target (call $gl32 (local.get $slot)))
      (br_if $end (i32.eqz (local.get $target)))
      ;; A finite loader resource bound; refusal, never a truncated success.
      (if (i32.or (i32.ge_u (local.get $count) (i32.const 1024))
            (i32.eqz (call $pe_exe_tls_span (local.get $target) (i32.const 1))))
        (then (return (i32.const -11))))
      (local.set $count (i32.add (local.get $count) (i32.const 1)))
      (local.set $slot (i32.add (local.get $slot) (i32.const 4)))
      (br $scan)))
    ;; AddressOfIndex is an output cell, not part of the callback array.
    (local.set $target (call $gl32 (i32.add (local.get $directory) (i32.const 8))))
    (if (i32.ne (local.get $array) (i32.const 0))
      (then
        (if (i32.and (i32.lt_u (local.get $target) (i32.add (local.get $slot) (i32.const 4)))
              (i32.lt_u (local.get $array) (i32.add (local.get $target) (i32.const 4))))
          (then (return (i32.const -11))))))
    (if (i32.eqz (call $pe_exe_tls_recipe_prepare (local.get $directory) (local.get $count)))
      (then (return (i32.const -11))))
    (if (i32.eqz (local.get $count))
      (then
        (if (i32.eqz (call $pe_exe_tls_data_attach (local.get $directory)))
          (then (return (i32.const -11))))
        (return (global.get $entry_point))))
    (local.set $bootstrap (call $heap_alloc (i32.add (i32.mul (local.get $count) (i32.const 14)) (i32.const 5))))
    (if (i32.eqz (local.get $bootstrap)) (then (return (i32.const -11))))
    (local.set $pc (local.get $bootstrap))
    (block $done (loop $emit
      (br_if $done (i32.ge_u (local.get $i) (local.get $count)))
      ;; push 0 (Reserved); push 1 (DLL_PROCESS_ATTACH); push hModule; call.
      ;; NTAPI/stdcall RET 12 consumes exactly these three guest arguments.
      (call $gs32 (local.get $pc) (i32.const 0x016a006a))
      (call $gs8 (i32.add (local.get $pc) (i32.const 4)) (i32.const 0x68))
      (call $gs32 (i32.add (local.get $pc) (i32.const 5)) (global.get $image_base))
      (call $gs8 (i32.add (local.get $pc) (i32.const 9)) (i32.const 0xe8))
      (local.set $target (call $gl32 (i32.add (local.get $array) (i32.shl (local.get $i) (i32.const 2)))))
      (call $gs32 (i32.add (local.get $pc) (i32.const 10))
        (i32.sub (local.get $target) (i32.add (local.get $pc) (i32.const 14))))
      (local.set $pc (i32.add (local.get $pc) (i32.const 14)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $emit)))
    (call $gs8 (local.get $pc) (i32.const 0xe9))
    (call $gs32 (i32.add (local.get $pc) (i32.const 1))
      (i32.sub (global.get $entry_point) (i32.add (local.get $pc) (i32.const 5))))
    ;; Nothing is executable until all TLS allocations/copies have succeeded.
    (if (i32.eqz (call $pe_exe_tls_data_attach (local.get $directory)))
      (then (call $heap_free (local.get $bootstrap)) (return (i32.const -11))))
    (global.set $eip (local.get $bootstrap))
    (local.get $bootstrap))

  ;; Bound every read/write and both arithmetic operations before any TLS data
  ;; copy, index publication or slot reservation. Nonzero Characteristics,
  ;; including explicit alignment requests, remain checked unsupported.
  (func $pe_exe_tls_data_check (param $dir i32) (result i32)
    (local $start i32) (local $end i32) (local $index i32) (local $raw i32) (local $zero i32)
    (local.set $start (call $gl32 (local.get $dir)))
    (local.set $end (call $gl32 (i32.add (local.get $dir) (i32.const 4))))
    (local.set $index (call $gl32 (i32.add (local.get $dir) (i32.const 8))))
    (local.set $zero (call $gl32 (i32.add (local.get $dir) (i32.const 16))))
    (if (call $gl32 (i32.add (local.get $dir) (i32.const 20))) (then (return (i32.const 0))))
    (if (i32.lt_u (local.get $end) (local.get $start)) (then (return (i32.const 0))))
    (local.set $raw (i32.sub (local.get $end) (local.get $start)))
    (if (local.get $start)
      (then (if (i32.eqz (call $pe_exe_tls_span (local.get $start) (local.get $raw)))
        (then (return (i32.const 0)))))
      (else (if (local.get $end) (then (return (i32.const 0))))))
    ;; heap_alloc's finite request limit, expressed without an overflowing sum.
    (if (i32.gt_u (local.get $raw) (i32.const 0x7ffffff0)) (then (return (i32.const 0))))
    (if (i32.gt_u (local.get $zero) (i32.sub (i32.const 0x7ffffff0) (local.get $raw)))
      (then (return (i32.const 0))))
    (if (i32.or (local.get $raw) (i32.or (local.get $zero) (local.get $index)))
      (then (if (i32.eqz (call $pe_exe_tls_span (local.get $index) (i32.const 4)))
        (then (return (i32.const 0))))
        ;; The output index cannot overwrite its directory or source template.
        (if (i32.and (i32.lt_u (local.get $index) (i32.add (local.get $dir) (i32.const 24)))
              (i32.lt_u (local.get $dir) (i32.add (local.get $index) (i32.const 4))))
          (then (return (i32.const 0))))
        (if (i32.and (i32.lt_u (local.get $index) (local.get $end))
              (i32.lt_u (local.get $start) (i32.add (local.get $index) (i32.const 4))))
          (then (return (i32.const 0))))))
    (i32.const 1))

  ;; The validated initial EXE uses the existing slot allocator/vector ABI.
  ;; Allocate and initialize privately first; failed allocation/reservation
  ;; never writes AddressOfIndex or installs a partial block in the vector.
  ;; The legacy shared static_tls_attach_owned DLL path is unchanged.
  (func $pe_exe_tls_data_attach (param $dir i32) (result i32)
    (local $start i32) (local $raw i32) (local $zero i32) (local $index_addr i32)
    (local $data i32) (local $wa i32) (local $slot i32)
    (local.set $start (call $gl32 (local.get $dir)))
    (local.set $raw (i32.sub (call $gl32 (i32.add (local.get $dir) (i32.const 4))) (local.get $start)))
    (local.set $zero (call $gl32 (i32.add (local.get $dir) (i32.const 16))))
    (local.set $index_addr (call $gl32 (i32.add (local.get $dir) (i32.const 8))))
    (if (i32.eqz (i32.or (local.get $raw) (i32.or (local.get $zero) (local.get $index_addr))))
      (then (return (i32.const 1))))
    (local.set $data (call $heap_alloc
      (select (i32.add (local.get $raw) (local.get $zero)) (i32.const 1)
        (i32.ne (i32.or (local.get $raw) (local.get $zero)) (i32.const 0)))))
    (if (i32.eqz (local.get $data)) (then (return (i32.const 0))))
    (local.set $wa (call $g2w_affine_span (local.get $data)
      (select (i32.add (local.get $raw) (local.get $zero)) (i32.const 1)
        (i32.ne (i32.or (local.get $raw) (local.get $zero)) (i32.const 0)))))
    (if (i32.eq (local.get $wa) (global.get $NULL_SENTINEL))
      (then (call $heap_free (local.get $data)) (return (i32.const 0))))
    (if (local.get $raw)
      (then (call $memcpy (local.get $wa) (call $g2w (local.get $start)) (local.get $raw))))
    (call $zero_memory (i32.add (local.get $wa) (local.get $raw)) (local.get $zero))
    (local.set $slot (call $tls_reserve))
    (if (i32.eq (local.get $slot) (i32.const -1))
      (then (call $heap_free (local.get $data)) (return (i32.const 0))))
    (call $gs32 (i32.add (global.get $tls_slots) (i32.shl (local.get $slot) (i32.const 2))) (local.get $data))
    (call $gs32 (local.get $index_addr) (local.get $slot))
    (call $gs32 (global.get $exe_tls_recipe) (local.get $slot))
    (i32.const 1))

  (func $pe_exe_tls_recipe_prepare (param $dir i32) (param $count i32) (result i32)
    (local $raw i32) (local $recipe i32) (local $array i32)
    (local.set $raw (i32.sub (call $gl32 (i32.add (local.get $dir) (i32.const 4))) (call $gl32 (local.get $dir))))
    ;; Validated image bounds cap raw/count; metadata addition cannot wrap.
    (local.set $recipe (call $heap_alloc (i32.add (i32.const 16)
      (i32.add (local.get $raw) (i32.shl (local.get $count) (i32.const 2))))))
    (if (i32.eqz (local.get $recipe)) (then (return (i32.const 0))))
    (call $gs32 (local.get $recipe) (i32.const -1))
    (call $gs32 (i32.add (local.get $recipe) (i32.const 4)) (local.get $raw))
    (call $gs32 (i32.add (local.get $recipe) (i32.const 8)) (call $gl32 (i32.add (local.get $dir) (i32.const 16))))
    (call $gs32 (i32.add (local.get $recipe) (i32.const 12)) (local.get $count))
    (local.set $array (call $gl32 (i32.add (local.get $dir) (i32.const 12))))
    (if (local.get $count) (then
      (call $memcpy (call $g2w (i32.add (local.get $recipe) (i32.const 16)))
        (call $g2w (local.get $array)) (i32.shl (local.get $count) (i32.const 2)))))
    (if (local.get $raw) (then
      (call $memcpy (call $g2w (i32.add (local.get $recipe)
        (i32.add (i32.const 16) (i32.shl (local.get $count) (i32.const 2)))))
        (call $g2w (call $gl32 (local.get $dir))) (local.get $raw))))
    (global.set $exe_tls_recipe (local.get $recipe))
    (i32.const 1))

  ;; Called once on a fresh instance, after its private vector and FS are set,
  ;; before callback admission. Ordinary heap APIs retain allocation ownership.
  (func $thread_clone_exe_tls (param $recipe i32) (result i32)
    (local $raw i32) (local $zero i32) (local $size i32) (local $block i32) (local $slot i32) (local $wa i32)
    (if (global.get $exe_tls_owned_block) (then (return (i32.const 0))))
    (global.set $exe_tls_recipe (local.get $recipe))
    (if (i32.eqz (local.get $recipe)) (then (return (i32.const 1))))
    (local.set $slot (call $gl32 (local.get $recipe)))
    (if (i32.eq (local.get $slot) (i32.const -1)) (then (return (i32.const 1))))
    (local.set $raw (call $gl32 (i32.add (local.get $recipe) (i32.const 4))))
    (local.set $zero (call $gl32 (i32.add (local.get $recipe) (i32.const 8))))
    (local.set $size (i32.add (local.get $raw) (local.get $zero)))
    (local.set $block (call $heap_alloc (select (local.get $size) (i32.const 1) (i32.ne (local.get $size) (i32.const 0)))))
    (if (i32.eqz (local.get $block)) (then (return (i32.const 0))))
    (local.set $wa (call $g2w_affine_span (local.get $block)
      (select (local.get $size) (i32.const 1) (i32.ne (local.get $size) (i32.const 0)))))
    (if (i32.eq (local.get $wa) (global.get $NULL_SENTINEL))
      (then (call $heap_free (local.get $block)) (return (i32.const 0))))
    (if (local.get $raw) (then
      (call $memcpy (local.get $wa)
        (call $g2w (i32.add (local.get $recipe) (i32.add (i32.const 16)
          (i32.shl (call $gl32 (i32.add (local.get $recipe) (i32.const 12))) (i32.const 2))))) (local.get $raw))))
    (call $zero_memory (i32.add (local.get $wa) (local.get $raw)) (local.get $zero))
    (call $gs32 (i32.add (global.get $tls_slots) (i32.shl (local.get $slot) (i32.const 2))) (local.get $block))
    (global.set $exe_tls_owned_block (local.get $block))
    (i32.const 1))

  ;; Keep the existing init/normal-completion ABI shared by both backends.
  (func (export "thread_clone_exe_tls") (param $recipe i32) (result i32)
    (if (i32.eqz (call $thread_clone_exe_tls (local.get $recipe)))
      (then (return (i32.const 0))))
    (if (i32.eqz (call $thread_clone_startup_dll_tls))
      (then (call $thread_release_exe_tls) (return (i32.const 0))))
    (i32.const 1))
  (func $thread_release_exe_tls (export "thread_release_exe_tls")
    (call $thread_release_dll_tls)
    (if (global.get $exe_tls_owned_block) (then
      (call $gs32 (i32.add (global.get $tls_slots)
        (i32.shl (call $gl32 (global.get $exe_tls_recipe)) (i32.const 2))) (i32.const 0))
      (call $heap_free (global.get $exe_tls_owned_block))
      (global.set $exe_tls_owned_block (i32.const 0)))))

  ;; ---- EXE images larger than the GUEST_BASE region (docs/memory-map.md) ----
  ;; The EXE is placed at GUEST_BASE + rva, and GUEST_BASE is a fixed-size
  ;; region with emulator tables (heap arena, page directory, regfile, uop
  ;; arenas, FPU/XMM files...) right after it. An image whose SizeOfImage runs
  ;; past the region would put its tail on top of them. Instead the part at
  ;; rva >= GUEST_BASE_SIZE is committed as one sparse map record (backing
  ;; from VIRTUAL_BACKING_BASE, PTEs published), and $g2w_direct_end drops to
  ;; GUEST_BASE's end so every direct fast path stops before it. Guest
  ;; addresses are unchanged: the image still sits at image_base.
  ;;
  ;; The preflight's -9 bound (image below GUEST_STACK's guest address) still
  ;; holds, because the stack, the thunk zone and the fixed pools are
  ;; addressed through the same guest window and must not share guest
  ;; addresses with the image.
  ;; 1 on success (or nothing to do), 0 if the tail could not be backed.
  (func $pe_image_tail_map (result i32)
    (local $start i32) (local $size i32)
    (global.set $g2w_direct_end (region.end $DIRECT_WINDOW))
    (global.set $g2w_hole_end (region.end $DIRECT_WINDOW))
    (if (i32.le_u (global.get $exe_size_of_image) (global.get $GUEST_BASE_SIZE))
      (then (return (i32.const 1))))
    (local.set $start (i32.add (global.get $image_base) (global.get $GUEST_BASE_SIZE)))
    (local.set $size (i32.and
      (i32.add (i32.sub (global.get $exe_size_of_image) (global.get $GUEST_BASE_SIZE))
        (i32.const 0xFFF))
      (i32.const 0xFFFFF000)))
    (if (i32.eqz (call $virtual_map_commit_protect
          (local.get $start) (local.get $size) (i32.const 0x40)))
      (then (return (i32.const 0))))
    ;; A commit lowers the high allocator's cursors to its guest address; this
    ;; one is not a VirtualAlloc and sits below $virtual_alloc_min, so put
    ;; them back where a fresh process starts.
    (global.set $virtual_alloc_top (global.get $VIRTUAL_ALLOC_TOP_INIT))
    (i32.atomic.store (region.addr $VIRTUAL_MAP_STATE 8) (i32.const 0))
    ;; $pe_image_copy/$pe_image_zero and $g2w_direct_end_sync rely on one
    ;; contiguous backing for the whole tail.
    (if (i32.eq (call $guest_page_affine_span (local.get $start) (local.get $size))
          (global.get $NULL_SENTINEL))
      (then (return (i32.const 0))))
    (call $g2w_hole_set (local.get $size))
    (i32.const 1))

  ;; The guest address of the first page-backed byte of the EXE, or 0 when
  ;; this process's image fits GUEST_BASE.
  (func $pe_image_tail_ga (result i32)
    (select (i32.add (global.get $image_base) (global.get $GUEST_BASE_SIZE))
      (i32.const 0)
      (i32.ne (global.get $g2w_direct_end) (region.end $DIRECT_WINDOW))))

  ;; Linear address of EXE byte $rva for a span of $len that does not cross
  ;; GUEST_BASE_SIZE (callers split there; the tail backing is contiguous).
  (func $pe_image_rva_wa (param $rva i32) (result i32)
    (if (result i32) (i32.lt_u (local.get $rva) (global.get $GUEST_BASE_SIZE))
      (then (i32.add (global.get $GUEST_BASE) (local.get $rva)))
      (else (call $guest_page_translate
        (i32.add (global.get $image_base) (local.get $rva))))))

  ;; Bytes of the EXE image before GUEST_BASE_SIZE among [$rva, $rva + $len).
  (func $pe_image_head_len (param $rva i32) (param $len i32) (result i32)
    (if (i32.ge_u (local.get $rva) (global.get $GUEST_BASE_SIZE))
      (then (return (i32.const 0))))
    (select (local.get $len) (i32.sub (global.get $GUEST_BASE_SIZE) (local.get $rva))
      (i32.le_u (local.get $len) (i32.sub (global.get $GUEST_BASE_SIZE) (local.get $rva)))))

  (func $pe_image_copy (param $rva i32) (param $src i32) (param $len i32)
    (local $head i32)
    (local.set $head (call $pe_image_head_len (local.get $rva) (local.get $len)))
    (if (local.get $head)
      (then (call $memcpy (call $pe_image_rva_wa (local.get $rva)) (local.get $src) (local.get $head))))
    (if (i32.gt_u (local.get $len) (local.get $head))
      (then (call $memcpy
        (call $pe_image_rva_wa (i32.add (local.get $rva) (local.get $head)))
        (i32.add (local.get $src) (local.get $head))
        (i32.sub (local.get $len) (local.get $head))))))

  (func $pe_image_zero (param $rva i32) (param $len i32)
    (local $head i32)
    (local.set $head (call $pe_image_head_len (local.get $rva) (local.get $len)))
    (if (local.get $head)
      (then (call $zero_memory (call $pe_image_rva_wa (local.get $rva)) (local.get $head))))
    (if (i32.gt_u (local.get $len) (local.get $head))
      (then (call $zero_memory
        (call $pe_image_rva_wa (i32.add (local.get $rva) (local.get $head)))
        (i32.sub (local.get $len) (local.get $head))))))

  ;; One module's static TLS (IMAGE_TLS_DIRECTORY at the guest VA $tls_dir,
  ;; already relocated): reserve a slot, write it to AddressOfIndex, and point
  ;; this thread's FS:[0x2c][slot] at a copy of the template plus zero fill.
  ;; Shared by the EXE and every DLL: a DLL with a .tls section that never got
  ;; its index read slot 0 -- MSVCRT's own TlsAlloc data -- as its block
  ;; (Serious Sam's Engine.dll stream list).
  (func $static_tls_attach (param $tls_dir i32)
    (drop (call $static_tls_attach_owned (local.get $tls_dir))))
  (func $static_tls_attach_owned (param $tls_dir i32) (result i32)
    (local $tls_start i32) (local $tls_end i32) (local $tls_index_addr i32) (local $tls_index i32)
    (local $tls_data i32) (local $tls_data_wa i32) (local $tls_raw_size i32) (local $tls_zero_size i32)
    (local.set $tls_start (call $gl32 (local.get $tls_dir)))
    (local.set $tls_end (call $gl32 (i32.add (local.get $tls_dir) (i32.const 4))))
    (local.set $tls_index_addr (call $gl32 (i32.add (local.get $tls_dir) (i32.const 8))))
    (local.set $tls_raw_size (i32.sub (local.get $tls_end) (local.get $tls_start)))
    (local.set $tls_zero_size (call $gl32 (i32.add (local.get $tls_dir) (i32.const 16))))
    (if (i32.eqz (i32.or (local.get $tls_index_addr)
      (i32.or (local.get $tls_raw_size) (local.get $tls_zero_size)))) (then (return (i32.const 0))))
    (local.set $tls_index (call $tls_reserve))
    (if (i32.eq (local.get $tls_index) (i32.const -1)) (then (return (i32.const 0))))
    (local.set $tls_data
      (call $heap_alloc (select (i32.add (local.get $tls_raw_size) (local.get $tls_zero_size))
        (i32.const 1) (i32.ne (i32.or (local.get $tls_raw_size) (local.get $tls_zero_size)) (i32.const 0)))))
    (if (i32.eqz (local.get $tls_data)) (then
      (drop (call $tls_release_index (local.get $tls_index)))
      (return (i32.const 0))))
    (local.set $tls_data_wa (call $g2w (local.get $tls_data)))
    (call $memcpy (local.get $tls_data_wa) (call $g2w (local.get $tls_start)) (local.get $tls_raw_size))
    (call $zero_memory (i32.add (local.get $tls_data_wa) (local.get $tls_raw_size)) (local.get $tls_zero_size))
    (call $gs32
      (i32.add (global.get $tls_slots) (i32.shl (local.get $tls_index) (i32.const 2)))
      (local.get $tls_data))
    (if (local.get $tls_index_addr)
      (then (call $gs32 (local.get $tls_index_addr) (local.get $tls_index))))
    (i32.add (local.get $tls_index) (i32.const 1)))

  ;; ============================================================
  ;; IMPORT TABLE
  ;; ============================================================
  ;; Headroom for the fixed continuation thunks $process_imports allocates
  ;; after its walk: 32 today, doubled so adding one cannot silently overrun.
  (global $PROCESS_IMPORTS_FIXED_THUNKS i32 (i32.const 64))
  ;; Returns 0, before writing anything, when $pe_import_preflight rejects the
  ;; directory or its entries plus the fixed continuation thunks below would
  ;; not fit the $THUNK_BASE region; 1 once the imports are bound.
  (func $process_imports (param $import_rva i32) (param $import_size i32) (result i32)
    (local $desc_ptr i32) (local $ilt_rva i32) (local $iat_rva i32)
    (local $ilt_ptr i32) (local $iat_ptr i32) (local $entry i32) (local $thunk_addr i32)
    (local $api_id i32) (local $data_addr i32) (local $image_size i32) (local $count i32)
    (local $kernel32_base i32) (local $kernel32_desc i32) (local $native_entry i32)
    (local $dsound_base i32) (local $dsound_desc i32)
    ;; The walk below addresses the image as GUEST_BASE + rva, so it may not
    ;; reach past the GUEST_BASE region whatever SizeOfImage claims: an import
    ;; directory in an oversized image's page-backed tail is refused (-5).
    (local.set $image_size
      (select (global.get $exe_size_of_image) (global.get $GUEST_BASE_SIZE)
        (i32.lt_u (global.get $exe_size_of_image) (global.get $GUEST_BASE_SIZE))))
    (local.set $count (call $pe_import_preflight (global.get $image_base)
      (local.get $import_rva) (local.get $import_size) (local.get $image_size) (i32.const 1)))
    (if (i32.lt_s (local.get $count) (i32.const 0)) (then (return (i32.const 0))))
    ;; Preflight has validated every descriptor and name. Account for the native
    ;; image before changing any IAT slot; its exports reserve ordinary thunks.
    (local.set $desc_ptr (i32.add (global.get $GUEST_BASE) (local.get $import_rva)))
    (block $native_done (loop $native_scan
      (br_if $native_done (i32.eqz (i32.load offset=16 (local.get $desc_ptr))))
      (if (call $dll_name_match
            (i32.add (global.get $image_base) (i32.load offset=12 (local.get $desc_ptr)))
            (region.addr $RESERVED_PAGE_STRINGS 0x30))
        (then
          (if (i32.eqz (local.get $kernel32_base))
            (then (local.set $count (i32.add (local.get $count) (call $kernel32_export_thunks)))))
          (local.set $kernel32_base (i32.const 1))))
      (if (i32.eq (call $guest_name_is_static_system_dll
            (i32.add (global.get $image_base) (i32.load offset=12 (local.get $desc_ptr))))
          (i32.add (global.get $STATIC_SYS_DLL_FIRST_DX) (i32.const 3)))
        (then
          (if (i32.eqz (local.get $dsound_base))
            (then (local.set $count (i32.add (local.get $count) (i32.const 3)))))
          (local.set $dsound_base (i32.const 1))))
      (local.set $desc_ptr (i32.add (local.get $desc_ptr) (i32.const 20)))
      (br $native_scan)))
    ;; $PROCESS_IMPORTS_FIXED_THUNKS covers the continuation markers allocated
    ;; after the walk (32 today).
    (if (i32.eqz (call $thunk_room
          (i32.add (local.get $count) (global.get $PROCESS_IMPORTS_FIXED_THUNKS))))
      (then (return (i32.const 0))))
    (if (local.get $kernel32_base)
      (then
        (local.set $kernel32_base (call $kernel32_ensure_locked))
        (if (i32.eqz (local.get $kernel32_base)) (then (return (i32.const 0))))))
    (if (local.get $dsound_base)
      (then
        (local.set $dsound_base (call $static_sys_dll_ensure_locked
          (i32.add (global.get $STATIC_SYS_DLL_FIRST_DX) (i32.const 2))))
        (if (i32.eqz (local.get $dsound_base)) (then (return (i32.const 0))))))
    (local.set $desc_ptr (i32.add (global.get $GUEST_BASE) (local.get $import_rva)))
    (block $id (loop $dl
      (local.set $ilt_rva (i32.load (local.get $desc_ptr)))
      (local.set $iat_rva (i32.load (i32.add (local.get $desc_ptr) (i32.const 16))))
      ;; OriginalFirstThunk is optional. Bound/stripped images commonly leave
      ;; it zero and retain the lookup entries in FirstThunk until the loader
      ;; overwrites them. FirstThunk is required for a live descriptor, so it
      ;; is also the reliable end-of-table discriminator.
      (br_if $id (i32.eqz (local.get $iat_rva)))
      (if (i32.eqz (local.get $ilt_rva))
        (then (local.set $ilt_rva (local.get $iat_rva))))
      (local.set $kernel32_desc (call $dll_name_match
        (i32.add (global.get $image_base) (i32.load offset=12 (local.get $desc_ptr)))
        (region.addr $RESERVED_PAGE_STRINGS 0x30)))
      (local.set $dsound_desc (i32.eq (call $guest_name_is_static_system_dll
        (i32.add (global.get $image_base) (i32.load offset=12 (local.get $desc_ptr))))
        (i32.add (global.get $STATIC_SYS_DLL_FIRST_DX) (i32.const 3))))
      (local.set $ilt_ptr (i32.add (global.get $GUEST_BASE) (local.get $ilt_rva)))
      (local.set $iat_ptr (i32.add (global.get $GUEST_BASE) (local.get $iat_rva)))
      (block $fd (loop $fl
        (local.set $entry (i32.load (local.get $ilt_ptr)))
        (br_if $fd (i32.eqz (local.get $entry)))
        ;; WASM addr of thunk data = THUNK_BASE + idx*8
        ;; Guest addr = WASM_addr - GUEST_BASE + image_base
        (local.set $thunk_addr (i32.add
          (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
                   (global.get $GUEST_BASE))
          (global.get $image_base)))
        (i32.store (local.get $iat_ptr) (local.get $thunk_addr))
        (if (i32.eqz (i32.and (local.get $entry) (i32.const 0x80000000)))
          (then
            (local.set $data_addr
              (call $resolve_crtdll_iob_import
                (i32.add (global.get $GUEST_BASE)
                  (i32.load offset=12 (local.get $desc_ptr)))
                (i32.add (global.get $GUEST_BASE)
                  (i32.add (local.get $entry) (i32.const 2)))))
            (if (i32.eqz (local.get $data_addr))
              (then (local.set $data_addr
                (call $resolve_msvcrt_data_import_a
                  (i32.add (global.get $GUEST_BASE)
                    (i32.add (local.get $entry) (i32.const 2)))))))
            (if (local.get $data_addr)
              (then
                (i32.store (local.get $iat_ptr) (local.get $data_addr)))
              (else
                (local.set $api_id (call $import_hint_override_api_id
                  (i32.add (global.get $image_base)
                    (i32.load (i32.add (local.get $desc_ptr) (i32.const 12))))
                  (i32.add (global.get $GUEST_BASE) (local.get $entry))))
                (if (i32.ne (local.get $api_id) (i32.const -1))
                  (then
                    ;; Treat hint-corrected imports like resolved ordinals for
                    ;; logging, so traces show the canonical API name from api_id.
                    (i32.store
                      (i32.add (global.get $THUNK_BASE)
                        (i32.mul (global.get $num_thunks) (i32.const 8)))
                      (i32.or (i32.const 0x80000000)
                        (i32.load16_u (i32.add (global.get $GUEST_BASE) (local.get $entry)))))
                    (i32.store
                      (i32.add
                        (i32.add (global.get $THUNK_BASE)
                          (i32.mul (global.get $num_thunks) (i32.const 8)))
                        (i32.const 4))
                      (local.get $api_id)))
                  (else
                    (i32.store
                      (i32.add (global.get $THUNK_BASE)
                        (i32.mul (global.get $num_thunks) (i32.const 8)))
                      (local.get $entry))
                    ;; Lookup and store API ID in thunk+4
                    (i32.store
                      (i32.add
                        (i32.add (global.get $THUNK_BASE)
                          (i32.mul (global.get $num_thunks) (i32.const 8)))
                        (i32.const 4))
                      (call $lookup_api_id
                        (i32.add (global.get $GUEST_BASE)
                          (i32.add (local.get $entry) (i32.const 2))))))))))
          (else
            ;; Ordinal import: bit 31 set, low 16 bits = ordinal number
            ;; Store ordinal as name RVA marker, resolve API ID via host
            (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8))) (local.get $entry))
            (i32.store (i32.add (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8))) (i32.const 4))
              (call $resolve_import_ordinal
                ;; DLL name: desc+12 = name RVA, as a guest address...
                (i32.add (global.get $image_base) (i32.load (i32.add (local.get $desc_ptr) (i32.const 12))))
                ;; ...and as a linear-memory address
                (i32.add (global.get $GUEST_BASE) (i32.load (i32.add (local.get $desc_ptr) (i32.const 12))))
                ;; ordinal = entry & 0xFFFF
                (i32.and (local.get $entry) (i32.const 0xFFFF))))
            (if (i32.eq (i32.load offset=4
                  (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8))))
                  (i32.const -1))
              (then
                (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
                  (i32.const 0x4F524400))
                (i32.store offset=4 (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
                  (call $unresolved_ordinal_record
                    (i32.add (global.get $GUEST_BASE) (i32.load offset=12 (local.get $desc_ptr)))
                    (i32.and (local.get $entry) (i32.const 0xFFFF))))))))
        ;; Bind the static import to the same executable PE entry returned by
        ;; GetProcAddress/EAT walkers. Use the already resolved API ID so ordinal
        ;; imports and authored hint corrections retain their existing meaning.
        ;; Unknown exports retain their ordinary fail-fast dispatch record.
        (if (local.get $kernel32_desc)
          (then
            (local.set $native_entry (call $kernel32_import_entry (local.get $kernel32_base)
              (i32.load offset=4 (i32.add (global.get $THUNK_BASE)
                (i32.shl (global.get $num_thunks) (i32.const 3))))))
            (if (local.get $native_entry)
              (then (i32.store (local.get $iat_ptr) (local.get $native_entry))))))
        (if (local.get $dsound_desc)
          (then
            (local.set $native_entry (call $dsound_import_entry (local.get $dsound_base)
              (i32.load offset=4 (i32.add (global.get $THUNK_BASE)
                (i32.shl (global.get $num_thunks) (i32.const 3))))))
            (if (local.get $native_entry)
              (then (i32.store (local.get $iat_ptr) (local.get $native_entry))))))
        (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))
        (call $update_thunk_end)
        (local.set $ilt_ptr (i32.add (local.get $ilt_ptr) (i32.const 4)))
        (local.set $iat_ptr (i32.add (local.get $iat_ptr) (i32.const 4)))
        (br $fl)))
      (local.set $desc_ptr (i32.add (local.get $desc_ptr) (i32.const 20)))
      (br $dl)))

    ;; Allocate catch-return thunk: guest addr for catch funclet return
    ;; Write a special marker (0xCACA0000) as the name RVA so win32_dispatch can identify it
    (global.set $catch_ret_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA0000))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))

    ;; Allocate Delphi SEH handler continuation thunk (marker 0xCACA000E)
    (global.set $delphi_seh_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA000E))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))

    ;; Allocate CreateWindowEx continuation thunk (marker 0xCACA0001)
    (global.set $createwnd_ret_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA0001))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))

    ;; Allocate Synchronous SendMessage continuation thunk (marker 0xCACA0005)
    (global.set $sync_msg_ret_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA0005))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))
    ;; Allocate DialogBoxParamA message loop thunk (marker 0xCACA0004)
    (global.set $dlg_loop_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA0004))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))

    ;; Allocate _initterm continuation thunk (marker 0xCACA0003)
    (global.set $initterm_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA0003))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))

    ;; Allocate normal CRT exit() callback continuation thunk (marker
    ;; 0xCACA002C). Each atexit callback returns here so the registry can be
    ;; drained in LIFO order before the host process exit is reported.
    (global.set $atexit_ret_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA002C))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))

    ;; Allocate bsearch continuation thunk (marker 0xCACA000C)
    (global.set $bsearch_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA000C))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))

    ;; Allocate qsort comparator continuation thunk (marker 0xCACA002D).
    (global.set $qsort_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA002D))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))

    ;; Allocate CBT hook continuation thunk (marker 0xCACA0002)
    (global.set $cbt_hook_ret_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA0002))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))

    ;; Allocate first-ShowWindow activation chain thunks.
    ;; Chain: ShowWindow -> ACTIVATE -> SETFOCUS -> MOVE -> SIZE -> done.
    (global.set $createwnd_activate_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA0022))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))

    (global.set $createwnd_setfocus_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA0023))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))

    (global.set $createwnd_move_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA0024))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))

    (global.set $createwnd_size_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA0031))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))

    ;; Final startup WM_SIZE completion retains its invocation frame.
    (global.set $createwnd_size_ret_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA003D))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))

    ;; Child-CreateWindow CBT hook continuation (marker 0xCACA0026)
    ;; After CBT hook returns (potentially after SetWindowLongA subclass),
    ;; dispatch WM_CREATE synchronously so lpCreateParams (which for MFC SDI
    ;; is a CCreateContext* on the caller's stack) is still live when
    ;; CView::OnCreate calls CDocument::AddView. CACA0027 is the post-WM_CREATE
    ;; continuation that hands the hwnd back to the CreateWindowEx caller.
    (global.set $child_cbt_ret_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA0026))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))

    ;; Child-WM_CREATE post-dispatch continuation (marker 0xCACA0027)
    (global.set $child_create_ret_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA0027))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))

    ;; Dialog CBT hook continuation (marker 0xCACA0028). MFC uses WH_CBT
    ;; to attach the HWND to its CWnd object before WM_INITDIALOG.
    (global.set $dialog_cbt_ret_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA0028))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))

    ;; WM_NCCREATE-to-WM_CREATE continuation (marker 0xCACA0029). Used by
    ;; controls whose wndproc initializes state from WM_NCCREATE before
    ;; CreateWindowExA's caller can query it.
    (global.set $createwnd_nccreate_ret_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA0029))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))

    ;; Child WM_NCCREATE-to-WM_CREATE continuation (marker 0xCACA002E).
    ;; Unlike CACA0029, this retains the child-specific saved WM_SIZE word so
    ;; CACA0027 can finish the complete create sequence.
    (global.set $child_create_nccreate_ret_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA002E))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))

    ;; Reinitialize the DLGPROC epilog for this PE's thunk arena. Worker
    ;; instances restore the same address through sync_thunk_state.
    (global.set $dialog_proc_ret_thunk
      (call $com_cont_thunk (i32.const 0xCACA003C)))

    ;; SetFocus WM_SETFOCUS return continuation (marker 0xCACA002A).
    (global.set $setfocus_ret_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA002A))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))

    ;; Allocate modal dialog pump thunk (marker 0xCACA0006). Used by
    ;; $modal_begin to park EIP while a WAT-driven modal common dialog
    ;; (Open/Save/Color/Font/...) is being interacted with.
    (global.set $modal_loop_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA0006))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))

    ;; Allocate DirectDrawEnumerateA callback return thunk (marker 0xCACA0007)
    (global.set $ddenum_ret_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA0007))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))

    ;; Allocate EnumDisplayModes continuation thunk (marker 0xCACA0008)
    (global.set $enum_modes_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA0008))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))

    ;; Allocate D3D EnumDevices multi-device continuation thunk (marker 0xCACA000B)
    (global.set $d3d_enum_dev_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA000B))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))

    ;; Allocate D3D EnumZBufferFormats callback continuation thunk (marker 0xCACA000D)
    (global.set $d3d_enum_zbuf_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA000D))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))

    ;; Allocate D3D EnumTextureFormats callback continuation thunk (marker 0xCACA000F)
    (global.set $d3d_enum_tex_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA000F))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))

    ;; Allocate EnumFontFamilies callback return thunk (marker 0xCACA0011)
    (global.set $font_enum_ret_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA0011))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))

    ;; Allocate EnumChildWindows callback continuation thunk (marker 0xCACA002B)
    (global.set $enum_child_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA002B))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))

    ;; Allocate EnumResourceNamesA callback continuation thunk (marker
    ;; 0xCACA0030). Unlike the one-shot font thunk, this resumes a PE resource
    ;; directory walk after each guest callback.
    (global.set $enum_rsrc_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA0030))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))

    ;; Allocate LineDDA point callback return thunk (marker CACA0012).
    (global.set $line_dda_ret_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA0012))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))

    ;; Allocate mm_timer callback return thunk (marker 0xCACA000A)
    (global.set $mm_timer_ret_thunk (i32.add
      (i32.sub (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
               (global.get $GUEST_BASE))
      (global.get $image_base)))
    (i32.store (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8)))
      (i32.const 0xCACA000A))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))

    (call $update_thunk_end)
    (i32.const 1))

;; BEGIN KERNEL32 IMAGE
  ;; Process-owned, permanently mapped native KERNEL32 identity. Publication
  ;; occurs under DLL_LOAD_LOCK only after the entire image is readable.
  (func $kernel32_module (result i32)
    (i32.atomic.load (region.addr $KERNEL32_MODULE 0)))
  (func $kernel32_is_module (param $module i32) (result i32)
    (i32.and (i32.ne (local.get $module) (i32.const 0))
      (i32.eq (local.get $module) (call $kernel32_module))))

  (func $kernel32_file_name (param $buf i32) (param $size i32) (param $wide i32) (result i32)
    (local $n i32)
    (if (i32.or (i32.eqz (local.get $buf)) (i32.eqz (local.get $size)))
      (then (return (i32.const 0))))
    (local.set $n (call $module_filename_emit_path_part (local.get $buf) (i32.const 0)
      (i32.sub (local.get $size) (i32.const 1)) (global.get $STATIC_SYS_DIR) (local.get $wide)))
    (local.set $n (call $module_filename_emit_path_part (local.get $buf) (local.get $n)
      (i32.sub (local.get $size) (i32.const 1)) (region.addr $RESERVED_PAGE_STRINGS 0x30) (local.get $wide)))
    (call $module_filename_store_char (i32.add (local.get $buf)
      (i32.shl (local.get $n) (select (i32.const 1) (i32.const 0) (local.get $wide))))
      (i32.const 0) (local.get $wide))
    (local.get $n))

  ;; Each EAT entry addresses an in-image x86 JMP to an ordinary native thunk.
  ;; Direct PE walkers and GetProcAddress thus receive precisely the same entry.
  ;; Layout (tools/gen-kernel32-image.js checks the manifest fits): JMP stubs
  ;; at 65536 + 8*index, EAT at 8192, AddressOfNames at 81920,
  ;; AddressOfNameOrdinals at 90112, names from 32768; 2048 exports.
  (func $kernel32_emit_export (param $base i32) (param $index i32)
      (param $ordinal i32) (param $api_id i32) (param $name_index i32)
      (param $name_bytes i32) (param $cursor i32) (result i32)
    (local $start i32) (local $code i32) (local $thunk i32)
    (local.set $start (local.get $cursor))
    (local.set $cursor (i32.add (local.get $cursor) (local.get $name_bytes)))
    (global.set $num_thunks (call $thunk_reserve))
    (local.set $thunk (i32.add (global.get $THUNK_BASE)
      (i32.shl (global.get $num_thunks) (i32.const 3))))
    ;; win32_dispatch adds image_base and the two-byte import hint, THEN
    ;; translates with g2w. This must remain a GUEST RVA even in sparse heap.
    (i32.store (local.get $thunk) (i32.sub
      (i32.add (local.get $base) (local.get $start)) (global.get $image_base)))
    (i32.store offset=4 (local.get $thunk) (local.get $api_id))
    (local.set $code (i32.add (i32.const 65536) (i32.shl (local.get $index) (i32.const 3))))
    (call $gs8 (i32.add (local.get $base) (local.get $code)) (i32.const 233))
    (call $gs32 (i32.add (local.get $base) (i32.add (local.get $code) (i32.const 1)))
      (i32.sub (i32.add (i32.sub (local.get $thunk) (global.get $GUEST_BASE)) (global.get $image_base))
        (i32.add (local.get $base) (i32.add (local.get $code) (i32.const 5)))))
    (call $gs32 (i32.add (local.get $base)
      (i32.add (i32.const 8192) (i32.shl (i32.sub (local.get $ordinal) (i32.const 1)) (i32.const 2))))
      (local.get $code))
    (if (i32.ge_s (local.get $name_index) (i32.const 0))
      (then
        (call $gs32 (i32.add (local.get $base)
          (i32.add (i32.const 81920) (i32.shl (local.get $name_index) (i32.const 2))))
          (i32.add (local.get $start) (i32.const 2)))
        (call $gs16 (i32.add (local.get $base)
          (i32.add (i32.const 90112) (i32.shl (local.get $name_index) (i32.const 1))))
          (i32.sub (local.get $ordinal) (i32.const 1)))))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))
    (call $update_thunk_end)
    (local.get $cursor))

  ;; The native image contains one JMP stub per manifest export, each targeting
  ;; an ordinary dispatch record. Match the resolved import API ID to that
  ;; existing entry, including ordinal/hint-corrected imports; never invent an
  ;; export for a process-wide API that this DLL does not own.
  (func $kernel32_import_entry (param $base i32) (param $api_id i32) (result i32)
    (local $index i32) (local $code i32) (local $target i32)
    (loop $entries
      (local.set $code (i32.add (local.get $base)
        (i32.add (i32.const 65536) (i32.shl (local.get $index) (i32.const 3)))))
      (local.set $target (i32.add (i32.add (local.get $code) (i32.const 5))
        (call $gl32 (i32.add (local.get $code) (i32.const 1)))))
      (if (i32.eq (call $gl32 (i32.add (local.get $target) (i32.const 4))) (local.get $api_id))
        (then (return (local.get $code))))
      (local.set $index (i32.add (local.get $index) (i32.const 1)))
      (br_if $entries (i32.lt_u (local.get $index) (call $kernel32_export_thunks))))
    (i32.const 0))

  ;; Native modules have an HMODULE that identifies readable PE headers.
  ;; The common header starts without guest imports, entry point or sections;
  ;; modules with PE exports/resources install their own metadata afterward.
  (func $native_module_headers (param $base i32) (param $size i32)
    (local $i i32)
    ;; Clear through the guest translator: a heap allocation can be sparse.
    (loop $clear
      (call $gs32 (i32.add (local.get $base) (local.get $i)) (i32.const 0))
      (local.set $i (i32.add (local.get $i) (i32.const 4)))
      (br_if $clear (i32.lt_u (local.get $i) (local.get $size))))
    (call $gs16 (local.get $base) (i32.const 23117)) ;; MZ
    (call $gs32 (i32.add (local.get $base) (i32.const 60)) (i32.const 128))
    (call $gs32 (i32.add (local.get $base) (i32.const 128)) (i32.const 17744)) ;; PE
    (call $gs16 (i32.add (local.get $base) (i32.const 132)) (i32.const 332)) ;; i386
    (call $gs16 (i32.add (local.get $base) (i32.const 148)) (i32.const 224))
    (call $gs16 (i32.add (local.get $base) (i32.const 150)) (i32.const 8450))
    (call $gs16 (i32.add (local.get $base) (i32.const 152)) (i32.const 267)) ;; PE32
    (call $gs32 (i32.add (local.get $base) (i32.const 180)) (local.get $base))
    (call $gs32 (i32.add (local.get $base) (i32.const 184)) (i32.const 4096))
    (call $gs32 (i32.add (local.get $base) (i32.const 188)) (i32.const 512))
    (call $gs32 (i32.add (local.get $base) (i32.const 208)) (local.get $size))
    (call $gs32 (i32.add (local.get $base) (i32.const 212)) (i32.const 4096))
    (call $gs32 (i32.add (local.get $base) (i32.const 244)) (i32.const 16)))

  ;; Win98 COMCTL32 carries the property-sheet frame templates IDD_PROPSHEET
  ;; (1006) and IDD_WIZARD (1020), and applications read them through the
  ;; module handle: MFC's AfxGetPropSheetFont does
  ;; FindResource(GetModuleHandle("COMCTL32.DLL"), 1006 or 1020, RT_DIALOG)
  ;; and copies that template's font onto every CPropertyPage before handing
  ;; it to PropertySheet. With no resource it keeps an uninitialized WORD as
  ;; the point size and an empty face, so each page was created in a font
  ;; hundreds of points tall: the page measured its dialog units in it and
  ;; every control landed tens of thousands of pixels away (GTA2 Demo
  ;; Manager's sheet came up as an empty frame). The builtin module image
  ;; therefore carries the same two templates -- Win98's geometry, styles,
  ;; control ids and 8pt MS Sans Serif -- as an ordinary .rsrc directory at
  ;; RVA 0x400 (see $comctl32_install_resources). Offsets in the directory are
  ;; relative to the section; the data entries hold module RVAs.
  (data (region.addr $COMCTL32_DIALOG_RSRC 0)
    ;; root directory: 1 id entry
    "\00\00\00\00\00\00\00\00\00\00\00\00\00\00\01\00"
    ;; RT_DIALOG (5) -> type directory at +0x18
    "\05\00\00\00\18\00\00\80"
    ;; type directory: 2 id entries
    "\00\00\00\00\00\00\00\00\00\00\00\00\00\00\02\00"
    ;; 1006 IDD_PROPSHEET -> name directory at +0x38
    "\ee\03\00\00\38\00\00\80"
    ;; 1020 IDD_WIZARD -> name directory at +0x50
    "\fc\03\00\00\50\00\00\80"
    ;; 1006 language directory: 1 id entry
    "\00\00\00\00\00\00\00\00\00\00\00\00\00\00\01\00"
    ;; en-US (0x409) -> data entry at +0x70
    "\09\04\00\00\70\00\00\00"
    ;; 1020 language directory: 1 id entry
    "\00\00\00\00\00\00\00\00\00\00\00\00\00\00\01\00"
    ;; en-US (0x409) -> data entry at +0x80
    "\09\04\00\00\80\00\00\00"
    ;; pad to +0x70
    "\00\00\00\00\00\00\00\00"
    ;; data entry 1006: RVA 0x490, 258 bytes
    "\90\04\00\00\02\01\00\00\00\00\00\00\00\00\00\00"
    ;; data entry 1020: RVA 0x594, 362 bytes
    "\94\05\00\00\6a\01\00\00\00\00\00\00\00\00\00\00"
    ;; --- IDD_PROPSHEET (1006) ---
    ;; DLGTEMPLATE style=0x90c820c4 5 items 20,20 220x140, no menu/class/caption, 8pt "MS Sans Serif"
    "\c4\20\c8\90\00\00\00\00\05\00\14\00\14\00\dc\00\8c\00\00\00\00\00\00\00"
    "\08\00\4d\00\53\00\20\00\53\00\61\00\6e\00\73\00\20\00\53\00\65\00\72\00"
    "\69\00\66\00\00\00"
    ;; DWORD align
    "\00\00"
    ;; Button id=0x1 "OK" 4,122 50x14 style=0x50030001
    "\01\00\03\50\00\00\00\00\04\00\7a\00\32\00\0e\00\01\00\ff\ff\80\00\4f\00"
    "\4b\00\00\00\00\00"
    ;; DWORD align
    "\00\00"
    ;; Button id=0x2 "Cancel" 58,122 50x14 style=0x50010000
    "\00\00\01\50\00\00\00\00\3a\00\7a\00\32\00\0e\00\02\00\ff\ff\80\00\43\00"
    "\61\00\6e\00\63\00\65\00\6c\00\00\00\00\00"
    ;; DWORD align
    "\00\00"
    ;; Button id=0x3021 "&Apply" 112,122 50x14 style=0x58010000
    "\00\00\01\58\00\00\00\00\70\00\7a\00\32\00\0e\00\21\30\ff\ff\80\00\26\00"
    "\41\00\70\00\70\00\6c\00\79\00\00\00\00\00"
    ;; DWORD align
    "\00\00"
    ;; Button id=0x9 "Help" 166,122 50x14 style=0x50030000
    "\00\00\03\50\00\00\00\00\a6\00\7a\00\32\00\0e\00\09\00\ff\ff\80\00\48\00"
    "\65\00\6c\00\70\00\00\00\00\00"
    ;; DWORD align
    "\00\00"
    ;; SysTabControl32 id=0x3020 "" 4,4 212x114 style=0x50030200
    "\00\02\03\50\00\00\00\00\04\00\04\00\d4\00\72\00\20\30\53\00\79\00\73\00"
    "\54\00\61\00\62\00\43\00\6f\00\6e\00\74\00\72\00\6f\00\6c\00\33\00\32\00"
    "\00\00\00\00\00\00"
    ;; DWORD align
    "\00\00"
    ;; --- IDD_WIZARD (1020) ---
    ;; DLGTEMPLATE style=0x90c800c4 8 items 20,20 290x46, no menu/class/caption, 8pt "MS Sans Serif"
    "\c4\00\c8\90\00\00\00\00\08\00\14\00\14\00\22\01\2e\00\00\00\00\00\00\00"
    "\08\00\4d\00\53\00\20\00\53\00\61\00\6e\00\73\00\20\00\53\00\65\00\72\00"
    "\69\00\66\00\00\00"
    ;; DWORD align
    "\00\00"
    ;; SysTabControl32 id=0x3020 "" 7,7 276x3 style=0x58020000
    "\00\00\02\58\00\00\00\00\07\00\07\00\14\01\03\00\20\30\53\00\79\00\73\00"
    "\54\00\61\00\62\00\43\00\6f\00\6e\00\74\00\72\00\6f\00\6c\00\33\00\32\00"
    "\00\00\00\00\00\00"
    ;; DWORD align
    "\00\00"
    ;; Static id=0x3026 "" 7,17 276x1 style=0x50001000
    "\00\10\00\50\00\00\00\00\07\00\11\00\14\01\01\00\26\30\ff\ff\82\00\00\00"
    "\00\00"
    ;; DWORD align
    "\00\00"
    ;; Button id=0x3023 "< &Back" 12,26 50x14 style=0x50010000
    "\00\00\01\50\00\00\00\00\0c\00\1a\00\32\00\0e\00\23\30\ff\ff\80\00\3c\00"
    "\20\00\26\00\42\00\61\00\63\00\6b\00\00\00\00\00"
    ;; Button id=0x3024 "&Next >" 62,26 50x14 style=0x50010001
    "\01\00\01\50\00\00\00\00\3e\00\1a\00\32\00\0e\00\24\30\ff\ff\80\00\26\00"
    "\4e\00\65\00\78\00\74\00\20\00\3e\00\00\00\00\00"
    ;; Button id=0x3025 "Finish" 119,26 50x14 style=0x50010000
    "\00\00\01\50\00\00\00\00\77\00\1a\00\32\00\0e\00\25\30\ff\ff\80\00\46\00"
    "\69\00\6e\00\69\00\73\00\68\00\00\00\00\00"
    ;; DWORD align
    "\00\00"
    ;; Button id=0x2 "Cancel" 176,26 50x14 style=0x50010000
    "\00\00\01\50\00\00\00\00\b0\00\1a\00\32\00\0e\00\02\00\ff\ff\80\00\43\00"
    "\61\00\6e\00\63\00\65\00\6c\00\00\00\00\00"
    ;; DWORD align
    "\00\00"
    ;; Button id=0x9 "Help" 233,26 50x14 style=0x50030000
    "\00\00\03\50\00\00\00\00\e9\00\1a\00\32\00\0e\00\09\00\ff\ff\80\00\48\00"
    "\65\00\6c\00\70\00\00\00\00\00"
    ;; DWORD align
    "\00\00"
    ;; Static id=0x3027 "" 0,35 290x1 style=0x50001000
    "\00\10\00\50\00\00\00\00\00\00\23\00\22\01\01\00\27\30\ff\ff\82\00\00\00"
    "\00\00"
  )

  (func $dsound_import_entry (param $base i32) (param $api_id i32) (result i32)
    (local $index i32) (local $code i32) (local $target i32)
    (loop $entries
      (local.set $code (i32.add (local.get $base)
        (i32.add (i32.const 6144) (i32.shl (local.get $index) (i32.const 3)))))
      (local.set $target (i32.add (i32.add (local.get $code) (i32.const 5))
        (call $gl32 (i32.add (local.get $code) (i32.const 1)))))
      (if (i32.eq (call $gl32 (i32.add (local.get $target) (i32.const 4))) (local.get $api_id))
        (then (return (local.get $code))))
      (local.set $index (i32.add (local.get $index) (i32.const 1)))
      (br_if $entries (i32.lt_u (local.get $index) (i32.const 3))))
    (i32.const 0))

  ;; DSOUND's implemented native surface is also an ordinary readable PE.
  ;; A guest may resolve its ordinal imports by walking this EAT without ever
  ;; calling GetProcAddress. Keep holes zero, names sorted, and dispatch through
  ;; ordinary thunk records using the existing system ordinal map.
  ;; One .text section at RVA 4096 contains the export directory/tables/names;
  ;; executable JMP entries at RVA 6144 are outside the export-directory span.
  (func $dsound_install_exports (param $base i32)
    (call $gs16 (i32.add (local.get $base) (i32.const 134)) (i32.const 1))
    (call $gs32 (i32.add (local.get $base) (i32.const 248)) (i32.const 4096))
    (call $gs32 (i32.add (local.get $base) (i32.const 252)) (i32.const 512))
    (call $gs32 (i32.add (local.get $base) (i32.const 376)) (i32.const 0x7865742e))
    (call $gs8 (i32.add (local.get $base) (i32.const 380)) (i32.const 116))
    (call $gs32 (i32.add (local.get $base) (i32.const 384)) (i32.const 4096))
    (call $gs32 (i32.add (local.get $base) (i32.const 388)) (i32.const 4096))
    (call $gs32 (i32.add (local.get $base) (i32.const 412)) (i32.const 0x60000020))
    (call $gs32 (i32.add (local.get $base) (i32.const 4108)) (i32.const 4448))
    (call $gs32 (i32.add (local.get $base) (i32.const 4112)) (i32.const 1))
    (call $gs32 (i32.add (local.get $base) (i32.const 4116)) (i32.const 11))
    (call $gs32 (i32.add (local.get $base) (i32.const 4120)) (i32.const 3))
    (call $gs32 (i32.add (local.get $base) (i32.const 4124)) (i32.const 4352))
    (call $gs32 (i32.add (local.get $base) (i32.const 4128)) (i32.const 4416))
    (call $gs32 (i32.add (local.get $base) (i32.const 4132)) (i32.const 4432))
    (call $gs32 (i32.add (local.get $base) (i32.const 4448)) (i32.const 1431262020))
    (call $gs32 (i32.add (local.get $base) (i32.const 4452)) (i32.const 1143882830))
    (call $gs32 (i32.add (local.get $base) (i32.const 4456)) (i32.const 19532))
    (call $gs32 (i32.add (local.get $base) (i32.const 4460)) (i32.const 0))
    (call $gs32 (i32.add (local.get $base) (i32.const 4464)) (i32.const 0))
    (call $gs32 (i32.add (local.get $base) (i32.const 4468)) (i32.const 0))
    (call $gs32 (i32.add (local.get $base) (i32.const 4472)) (i32.const 0))
    (call $gs32 (i32.add (local.get $base) (i32.const 4476)) (i32.const 0))
    (call $gs32 (i32.add (local.get $base) (i32.const 4480)) (i32.const 1766064128))
    (call $gs32 (i32.add (local.get $base) (i32.const 4484)) (i32.const 1952671090))
    (call $gs32 (i32.add (local.get $base) (i32.const 4488)) (i32.const 1853189971))
    (call $gs32 (i32.add (local.get $base) (i32.const 4492)) (i32.const 1701987172))
    (call $gs32 (i32.add (local.get $base) (i32.const 4496)) (i32.const 6648929))
    (call $gs32 (i32.add (local.get $base) (i32.const 4500)) (i32.const 0))
    (call $gs32 (i32.add (local.get $base) (i32.const 4504)) (i32.const 0))
    (call $gs32 (i32.add (local.get $base) (i32.const 4508)) (i32.const 0))
    (call $gs32 (i32.add (local.get $base) (i32.const 4512)) (i32.const 1766064128))
    (call $gs32 (i32.add (local.get $base) (i32.const 4516)) (i32.const 1952671090))
    (call $gs32 (i32.add (local.get $base) (i32.const 4520)) (i32.const 1853189971))
    (call $gs32 (i32.add (local.get $base) (i32.const 4524)) (i32.const 1701987172))
    (call $gs32 (i32.add (local.get $base) (i32.const 4528)) (i32.const 946173025))
    (call $gs32 (i32.add (local.get $base) (i32.const 4532)) (i32.const 0))
    (call $gs32 (i32.add (local.get $base) (i32.const 4536)) (i32.const 0))
    (call $gs32 (i32.add (local.get $base) (i32.const 4540)) (i32.const 0))
    (call $gs32 (i32.add (local.get $base) (i32.const 4544)) (i32.const 1766064128))
    (call $gs32 (i32.add (local.get $base) (i32.const 4548)) (i32.const 1952671090))
    (call $gs32 (i32.add (local.get $base) (i32.const 4552)) (i32.const 1853189971))
    (call $gs32 (i32.add (local.get $base) (i32.const 4556)) (i32.const 1970160996))
    (call $gs32 (i32.add (local.get $base) (i32.const 4560)) (i32.const 1634887021))
    (call $gs32 (i32.add (local.get $base) (i32.const 4564)) (i32.const 4285812))
    (call $gs32 (i32.add (local.get $base) (i32.const 4568)) (i32.const 0))
    (call $gs32 (i32.add (local.get $base) (i32.const 4572)) (i32.const 0))
    (call $dsound_emit_export (local.get $base) (i32.const 0) (i32.const 1) (i32.const 4480))
    (call $dsound_emit_export (local.get $base) (i32.const 1) (i32.const 11) (i32.const 4512))
    (call $dsound_emit_export (local.get $base) (i32.const 2) (i32.const 2) (i32.const 4544)))

  (func $dsound_emit_export (param $base i32) (param $index i32)
      (param $ordinal i32) (param $name_rva i32)
    (local $thunk i32) (local $code i32)
    (global.set $num_thunks (call $thunk_reserve))
    (local.set $thunk (i32.add (global.get $THUNK_BASE)
      (i32.shl (global.get $num_thunks) (i32.const 3))))
    (i32.store (local.get $thunk) (i32.sub
      (i32.add (local.get $base) (local.get $name_rva)) (global.get $image_base)))
    (i32.store offset=4 (local.get $thunk)
      (call $system_ordinal_api_id (i32.add (local.get $base) (i32.const 4448)) (local.get $ordinal)))
    (local.set $code (i32.add (local.get $base)
      (i32.add (i32.const 6144) (i32.shl (local.get $index) (i32.const 3)))))
    (call $gs8 (local.get $code) (i32.const 233))
    (call $gs32 (i32.add (local.get $code) (i32.const 1))
      (i32.sub (call $w2g (local.get $thunk)) (i32.add (local.get $code) (i32.const 5))))
    (call $gs32 (i32.add (local.get $base)
      (i32.add (i32.const 4352) (i32.shl (i32.sub (local.get $ordinal) (i32.const 1)) (i32.const 2))))
      (i32.sub (local.get $code) (local.get $base)))
    (call $gs32 (i32.add (local.get $base)
      (i32.add (i32.const 4416) (i32.shl (local.get $index) (i32.const 2))))
      (i32.add (local.get $name_rva) (i32.const 2)))
    (call $gs16 (i32.add (local.get $base)
      (i32.add (i32.const 4432) (i32.shl (local.get $index) (i32.const 1))))
      (i32.sub (local.get $ordinal) (i32.const 1)))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))
    (call $update_thunk_end))

  ;; Called under DLL_LOAD_LOCK. Publish after the image is entirely written;
  ;; workers share the same identities and a failed allocation publishes none.
  (func $static_sys_dll_ensure_locked (param $index i32) (result i32)
    (local $cell i32) (local $base i32) (local $size i32) (local $dsound i32)
    (if (i32.ge_u (local.get $index) (i32.const 64)) (then (return (i32.const 0))))
    (if (i32.eqz (i32.load8_u (call $static_sys_dll_name_at (local.get $index))))
      (then (return (i32.const 0))))
    (local.set $cell (i32.add (global.get $STATIC_SYS_DLL_IMAGES)
      (i32.shl (local.get $index) (i32.const 2))))
    (local.set $base (i32.atomic.load (local.get $cell)))
    (if (local.get $base) (then (return (local.get $base))))
    (local.set $dsound (i32.eq (local.get $index)
      (i32.add (global.get $STATIC_SYS_DLL_FIRST_DX) (i32.const 2))))
    (if (local.get $dsound)
      (then
        (if (i32.eqz (call $thunk_room (i32.const 3)))
          (then (global.set $last_error (i32.const 8)) (return (i32.const 0))))))
    (local.set $size (select (i32.const 8192) (i32.const 4096) (local.get $dsound)))
    (local.set $base (call $heap_alloc (local.get $size)))
    (if (i32.eqz (local.get $base))
      (then (global.set $last_error (i32.const 8)) (return (i32.const 0))))
    (call $native_module_headers (local.get $base) (local.get $size))
    (if (local.get $dsound) (then (call $dsound_install_exports (local.get $base))))
    (if (call $str_eq (call $static_sys_dll_name_at (local.get $index)) "comctl32")
      (then (call $comctl32_install_resources (local.get $base))))
    (i32.atomic.store (local.get $cell) (local.get $base))
    (local.get $base))

  ;; Copy the RT_DIALOG section to RVA 0x400 of the header-only COMCTL32
  ;; image and publish it as IMAGE_DIRECTORY_ENTRY_RESOURCE, so the module
  ;; handle answers FindResource/LoadResource like any mapped PE.
  (func $comctl32_install_resources (param $base i32)
    (local $i i32)
    (loop $copy
      (call $gs8 (i32.add (local.get $base) (i32.add (i32.const 0x400) (local.get $i)))
        (i32.load8_u (i32.add (global.get $COMCTL32_DIALOG_RSRC) (local.get $i))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $copy (i32.lt_u (local.get $i) (global.get $COMCTL32_DIALOG_RSRC_SIZE))))
    (call $gs32 (i32.add (local.get $base) (i32.const 264)) (i32.const 0x400))
    (call $gs32 (i32.add (local.get $base) (i32.const 268))
      (global.get $COMCTL32_DIALOG_RSRC_SIZE)))

  (func $kernel32_ensure_locked (result i32)
    (local $base i32)
    (local.set $base (call $kernel32_module))
    (if (local.get $base) (then (return (local.get $base))))
    (local.set $base (call $heap_alloc (i32.const 98304)))
    (if (i32.eqz (local.get $base))
      (then (global.set $last_error (i32.const 8)) (return (i32.const 0))))
    (call $native_module_headers (local.get $base) (i32.const 98304))
    (call $gs16 (i32.add (local.get $base) (i32.const 134)) (i32.const 1))
    (call $gs32 (i32.add (local.get $base) (i32.const 248)) (i32.const 16384))
    (call $gs32 (i32.add (local.get $base) (i32.const 252)) (i32.const 4096))
    (call $gs32 (i32.add (local.get $base) (i32.const 376)) (i32.const 0x7865742e)) ;; .tex
    (call $gs8 (i32.add (local.get $base) (i32.const 380)) (i32.const 116))
    (call $gs32 (i32.add (local.get $base) (i32.const 384)) (i32.const 94208)) ;; .text VirtualSize
    (call $gs32 (i32.add (local.get $base) (i32.const 388)) (i32.const 4096))
    (call $gs32 (i32.add (local.get $base) (i32.const 412)) (i32.const 0x60000020))
    ;; IMAGE_EXPORT_DIRECTORY. Ordinals 35/36/37 remain genuine holes.
    (call $gs32 (i32.add (local.get $base) (i32.const 16396)) (i32.const 16448))
    (call $gs32 (i32.add (local.get $base) (i32.const 16400)) (i32.const 1))
    (call $gs32 (i32.add (local.get $base) (i32.const 16404)) (i32.const 1024))
    (call $gs32 (i32.add (local.get $base) (i32.const 16412)) (i32.const 8192))
    (call $gs32 (i32.add (local.get $base) (i32.const 16416)) (i32.const 81920))  ;; AddressOfNames
    (call $gs32 (i32.add (local.get $base) (i32.const 16420)) (i32.const 90112))  ;; AddressOfNameOrdinals
    (call $gs32 (i32.add (local.get $base) (i32.const 16448)) (i32.const 0x4e52454b))
    (call $gs32 (i32.add (local.get $base) (i32.const 16452)) (i32.const 0x32334c45))
    (call $gs32 (i32.add (local.get $base) (i32.const 16456)) (i32.const 0x4c4c442e))
    (call $kernel32_populate_exports (local.get $base))
    (i32.atomic.store (region.addr $KERNEL32_MODULE 0) (local.get $base))
    (local.get $base))

;; BEGIN GENERATED KERNEL32 EXPORTS
;; Generated by tools/gen-kernel32-image.js; explicit KERNEL32 exports.
(func $kernel32_export_thunks (result i32) (i32.const 545))
(func $kernel32_populate_exports (param $base i32)
  (local $cursor i32)
  (local.set $cursor (i32.const 32768))
  (local.set $cursor (call $kernel32_export_chunk_0 (local.get $base) (local.get $cursor)))
  (local.set $cursor (call $kernel32_export_chunk_64 (local.get $base) (local.get $cursor)))
  (local.set $cursor (call $kernel32_export_chunk_128 (local.get $base) (local.get $cursor)))
  (local.set $cursor (call $kernel32_export_chunk_192 (local.get $base) (local.get $cursor)))
  (local.set $cursor (call $kernel32_export_chunk_256 (local.get $base) (local.get $cursor)))
  (local.set $cursor (call $kernel32_export_chunk_320 (local.get $base) (local.get $cursor)))
  (local.set $cursor (call $kernel32_export_chunk_384 (local.get $base) (local.get $cursor)))
  (local.set $cursor (call $kernel32_export_chunk_448 (local.get $base) (local.get $cursor)))
  (local.set $cursor (call $kernel32_export_chunk_512 (local.get $base) (local.get $cursor)))
  (call $gs32 (i32.add (local.get $base) (i32.const 16408)) (i32.const 541))
)

(func $kernel32_export_chunk_0 (param $base i32) (param $cursor i32) (result i32)
  ;; AddAtomA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1681981440))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1869889892))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 16749))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 0) (i32.const 136) (i32.const 2077) (i32.const 0) (i32.const 12) (local.get $cursor)))
  ;; AddAtomW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1681981440))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1869889892))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 22381))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 1) (i32.const 137) (i32.const 2385) (i32.const 1) (i32.const 12) (local.get $cursor)))
  ;; AddVectoredExceptionHandler
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1681981440))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1667585636))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701998452))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1668826468))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1769238629))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1632136815))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1701602414))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 114))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 2) (i32.const 138) (i32.const 3000) (i32.const 2) (i32.const 32) (local.get $cursor)))
  ;; AllocConsole
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1816199168))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1130590060))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1869835887))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 25964))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 3) (i32.const 139) (i32.const 2949) (i32.const 3) (i32.const 16) (local.get $cursor)))
  ;; AreFileApisANSI
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1916862464))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818838629))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1768964453))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1397637491))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 73))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 4) (i32.const 140) (i32.const 3068) (i32.const 4) (i32.const 20) (local.get $cursor)))
  ;; BackupRead
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1631715328))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1886743395))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1684104530))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 5) (i32.const 141) (i32.const 3603) (i32.const 5) (i32.const 16) (local.get $cursor)))
  ;; BackupSeek
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1631715328))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1886743395))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1801807187))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 6) (i32.const 142) (i32.const 3605) (i32.const 6) (i32.const 16) (local.get $cursor)))
  ;; BackupWrite
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1631715328))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1886743395))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1953067607))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 7) (i32.const 143) (i32.const 3604) (i32.const 7) (i32.const 16) (local.get $cursor)))
  ;; Beep
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1698824192))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 28773))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 8) (i32.const 586) (i32.const 9) (i32.const 8) (i32.const 8) (local.get $cursor)))
  ;; CancelIo
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1631780864))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818583918))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 28489))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 9) (i32.const 654) (i32.const 5012) (i32.const 9) (i32.const 12) (local.get $cursor)))
  ;; CancelWaitableTimer
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1631780864))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818583918))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1953063255))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1701601889))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1701669204))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 114))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 10) (i32.const 643) (i32.const 4841) (i32.const 10) (i32.const 24) (local.get $cursor)))
  ;; CloseHandle
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1816330240))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1214608239))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1818521185))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 11) (i32.const 144) (i32.const 32) (i32.const 11) (i32.const 16) (local.get $cursor)))
  ;; CompareFileTime
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1866661888))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1918988397))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1818838629))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1835619429))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 12) (i32.const 145) (i32.const 3035) (i32.const 12) (i32.const 20) (local.get $cursor)))
  ;; CompareStringA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1866661888))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1918988397))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1920226149))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1097297513))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 13) (i32.const 146) (i32.const 43) (i32.const 13) (i32.const 20) (local.get $cursor)))
  ;; CompareStringOrdinal
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1866661888))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1918988397))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1920226149))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1332178537))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1852400754))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 27745))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 14) (i32.const 647) (i32.const 4995) (i32.const 14) (i32.const 24) (local.get $cursor)))
  ;; CompareStringW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1866661888))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1918988397))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1920226149))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1466396265))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 15) (i32.const 147) (i32.const 44) (i32.const 15) (i32.const 20) (local.get $cursor)))
  ;; ConvertDefaultLocale
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1866661888))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1919252078))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1717912692))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1953264993))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1633906508))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 25964))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 16) (i32.const 148) (i32.const 3355) (i32.const 16) (i32.const 24) (local.get $cursor)))
  ;; ConvertToGlobalHandle
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1866661888))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1919252078))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1198478452))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1633841004))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1851869292))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 6646884))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 17) (i32.const 149) (i32.const 2607) (i32.const 17) (i32.const 24) (local.get $cursor)))
  ;; CopyFileA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1866661888))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1766226288))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 4285804))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 18) (i32.const 150) (i32.const 46) (i32.const 18) (i32.const 12) (local.get $cursor)))
  ;; CopyFileW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1866661888))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1766226288))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 5727596))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 19) (i32.const 151) (i32.const 47) (i32.const 19) (i32.const 12) (local.get $cursor)))
  ;; CreateConsoleScreenBuffer
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1916993536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702125925))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1936617283))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1399155823))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1701147235))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1718960750))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 7497062))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 20) (i32.const 152) (i32.const 54) (i32.const 20) (i32.const 28) (local.get $cursor)))
  ;; CreateDirectoryA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1916993536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702125925))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701996868))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1919906915))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 16761))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 21) (i32.const 153) (i32.const 63) (i32.const 21) (i32.const 20) (local.get $cursor)))
  ;; CreateDirectoryW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1916993536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702125925))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701996868))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1919906915))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 22393))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 22) (i32.const 154) (i32.const 64) (i32.const 22) (i32.const 20) (local.get $cursor)))
  ;; CreateEventA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1916993536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702125925))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1852143173))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 16756))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 23) (i32.const 155) (i32.const 65) (i32.const 23) (i32.const 16) (local.get $cursor)))
  ;; CreateEventW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1916993536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702125925))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1852143173))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 22388))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 24) (i32.const 156) (i32.const 66) (i32.const 24) (i32.const 16) (local.get $cursor)))
  ;; CreateFileA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1916993536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702125925))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701603654))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 65))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 25) (i32.const 157) (i32.const 67) (i32.const 25) (i32.const 16) (local.get $cursor)))
  ;; CreateFileMappingA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1916993536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702125925))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701603654))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1886413133))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1097297513))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 26) (i32.const 158) (i32.const 68) (i32.const 26) (i32.const 24) (local.get $cursor)))
  ;; CreateFileMappingW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1916993536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702125925))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701603654))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1886413133))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1466396265))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 27) (i32.const 644) (i32.const 4989) (i32.const 27) (i32.const 24) (local.get $cursor)))
  ;; CreateFileW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1916993536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702125925))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701603654))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 87))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 28) (i32.const 159) (i32.const 69) (i32.const 28) (i32.const 16) (local.get $cursor)))
  ;; CreateIoCompletionPort
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1916993536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702125925))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1866690377))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1701605485))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1852795252))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1953656656))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 29) (i32.const 160) (i32.const 3422) (i32.const 29) (i32.const 28) (local.get $cursor)))
  ;; CreateMutexA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1916993536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702125925))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1702131021))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 16760))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 30) (i32.const 161) (i32.const 1241) (i32.const 30) (i32.const 16) (local.get $cursor)))
  ;; CreateMutexW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1916993536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702125925))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1702131021))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 22392))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 31) (i32.const 162) (i32.const 80) (i32.const 31) (i32.const 16) (local.get $cursor)))
  ;; CreatePipe
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1916993536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702125925))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701865808))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 32) (i32.const 163) (i32.const 84) (i32.const 32) (i32.const 16) (local.get $cursor)))
  ;; CreateProcessA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1916993536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702125925))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1668248144))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1098085221))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 33) (i32.const 164) (i32.const 86) (i32.const 33) (i32.const 20) (local.get $cursor)))
  ;; CreateProcessW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1916993536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702125925))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1668248144))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1467183973))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 34) (i32.const 165) (i32.const 87) (i32.const 34) (i32.const 20) (local.get $cursor)))
  ;; CreateSemaphoreA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1916993536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702125925))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1634559315))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1919903856))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 16741))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 35) (i32.const 166) (i32.const 1513) (i32.const 35) (i32.const 20) (local.get $cursor)))
  ;; CreateSemaphoreW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1916993536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702125925))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1634559315))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1919903856))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 22373))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 36) (i32.const 167) (i32.const 90) (i32.const 36) (i32.const 20) (local.get $cursor)))
  ;; CreateThread
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1916993536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702125925))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701996628))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 25697))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 37) (i32.const 168) (i32.const 92) (i32.const 37) (i32.const 16) (local.get $cursor)))
  ;; CreateToolhelp32Snapshot
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1916993536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702125925))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1819242324))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1886152040))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1850946099))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1752395873))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 29807))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 38) (i32.const 588) (i32.const 4480) (i32.const 38) (i32.const 28) (local.get $cursor)))
  ;; CreateWaitableTimerW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1916993536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702125925))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1953063255))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1701601889))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1701669204))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 22386))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 39) (i32.const 641) (i32.const 4839) (i32.const 39) (i32.const 24) (local.get $cursor)))
  ;; DebugBreak
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1698955264))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1114076514))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1801545074))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 40) (i32.const 169) (i32.const 4167) (i32.const 40) (i32.const 16) (local.get $cursor)))
  ;; DecodePointer
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1698955264))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1701080931))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1852403536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 7497076))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 41) (i32.const 637) (i32.const 4712) (i32.const 41) (i32.const 16) (local.get $cursor)))
  ;; DefineDosDeviceA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1698955264))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1701734758))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1148415812))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1667855973))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 16741))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 42) (i32.const 170) (i32.const 3619) (i32.const 42) (i32.const 20) (local.get $cursor)))
  ;; DeleteAtom
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1698955264))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702126956))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1836020801))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 43) (i32.const 171) (i32.const 2080) (i32.const 43) (i32.const 16) (local.get $cursor)))
  ;; DeleteCriticalSection
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1698955264))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702126956))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1953067587))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1818321769))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1952671059))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 7237481))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 44) (i32.const 172) (i32.const 101) (i32.const 44) (i32.const 24) (local.get $cursor)))
  ;; DeleteFileA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1698955264))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702126956))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701603654))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 65))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 45) (i32.const 173) (i32.const 103) (i32.const 45) (i32.const 16) (local.get $cursor)))
  ;; DeleteFileW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1698955264))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702126956))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701603654))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 87))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 46) (i32.const 174) (i32.const 104) (i32.const 46) (i32.const 16) (local.get $cursor)))
  ;; DeviceIoControl
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1698955264))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1701013878))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1866690377))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1869771886))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 108))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 47) (i32.const 594) (i32.const 3634) (i32.const 47) (i32.const 20) (local.get $cursor)))
  ;; DisableThreadLibraryCalls
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1766064128))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818386803))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1919439973))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1281646949))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1634886249))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1631811954))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 7564396))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 48) (i32.const 175) (i32.const 114) (i32.const 48) (i32.const 28) (local.get $cursor)))
  ;; DosDateTimeToFileTime
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1866727424))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1952531571))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1835619429))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1181701221))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1415933033))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 6647145))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 49) (i32.const 176) (i32.const 2336) (i32.const 49) (i32.const 24) (local.get $cursor)))
  ;; DuplicateHandle
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1967390720))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1667853424))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1214608481))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1818521185))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 50) (i32.const 177) (i32.const 125) (i32.const 50) (i32.const 20) (local.get $cursor)))
  ;; EncodePointer
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1850015744))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1701080931))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1852403536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 7497076))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 51) (i32.const 636) (i32.const 4711) (i32.const 51) (i32.const 16) (local.get $cursor)))
  ;; EnterCriticalSection
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1850015744))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1131570548))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1769236850))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1399611747))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1769235301))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 28271))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 52) (i32.const 178) (i32.const 135) (i32.const 52) (i32.const 24) (local.get $cursor)))
  ;; EnumCalendarInfoA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1850015744))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1631808885))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1684956524))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1850307169))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 4288358))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 53) (i32.const 668) (i32.const 5101) (i32.const 53) (i32.const 20) (local.get $cursor)))
  ;; EnumDateFormatsA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1850015744))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1631874421))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1866884468))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1952542066))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 16755))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 54) (i32.const 179) (i32.const 2085) (i32.const 54) (i32.const 20) (local.get $cursor)))
  ;; EnumResourceLanguagesA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1850015744))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1699900789))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1920298867))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1632396643))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1635084142))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1098081639))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 55) (i32.const 180) (i32.const 4477) (i32.const 55) (i32.const 28) (local.get $cursor)))
  ;; EnumResourceLanguagesW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1850015744))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1699900789))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1920298867))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1632396643))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1635084142))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1467180391))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 56) (i32.const 181) (i32.const 2087) (i32.const 56) (i32.const 28) (local.get $cursor)))
  ;; EnumResourceNamesA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1850015744))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1699900789))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1920298867))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1632527715))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1098081645))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 57) (i32.const 182) (i32.const 3029) (i32.const 57) (i32.const 24) (local.get $cursor)))
  ;; EnumResourceTypesA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1850015744))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1699900789))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1920298867))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 2035574115))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1098081648))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 58) (i32.const 183) (i32.const 4476) (i32.const 58) (i32.const 24) (local.get $cursor)))
  ;; EnumSystemCodePagesA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1850015744))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 2035510645))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1835365491))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1701080899))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1701273936))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 16755))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 59) (i32.const 184) (i32.const 2328) (i32.const 59) (i32.const 24) (local.get $cursor)))
  ;; EnumSystemLocalesA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1850015744))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 2035510645))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1835365491))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1633906508))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1098081644))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 60) (i32.const 185) (i32.const 140) (i32.const 60) (i32.const 24) (local.get $cursor)))
  ;; EnumSystemLocalesW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1850015744))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 2035510645))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1835365491))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1633906508))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1467180396))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 61) (i32.const 650) (i32.const 4999) (i32.const 61) (i32.const 24) (local.get $cursor)))
  ;; EnumTimeFormatsA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1850015744))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1767140725))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1866884461))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1952542066))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 16755))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 62) (i32.const 186) (i32.const 2086) (i32.const 62) (i32.const 20) (local.get $cursor)))
  ;; ExitProcess
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 2017787904))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1917875305))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1936024431))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 115))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 63) (i32.const 187) (i32.const 144) (i32.const 63) (i32.const 16) (local.get $cursor)))
  (local.get $cursor)
)

(func $kernel32_export_chunk_64 (param $base i32) (param $cursor i32) (result i32)
  ;; ExitThread
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 2017787904))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1750365289))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1684104562))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 64) (i32.const 188) (i32.const 145) (i32.const 64) (i32.const 16) (local.get $cursor)))
  ;; ExpandEnvironmentStringsA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 2017787904))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1684955504))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1769369157))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1835954034))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1400139365))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1852404340))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 4289383))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 65) (i32.const 189) (i32.const 2601) (i32.const 65) (i32.const 28) (local.get $cursor)))
  ;; ExpandEnvironmentStringsW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 2017787904))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1684955504))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1769369157))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1835954034))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1400139365))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1852404340))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 5731175))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 66) (i32.const 639) (i32.const 4834) (i32.const 66) (i32.const 28) (local.get $cursor)))
  ;; FT_Exit0
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1413873664))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1769489759))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 12404))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 67) (i32.const 600) (i32.const 4607) (i32.const 67) (i32.const 12) (local.get $cursor)))
  ;; FT_Exit12
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1413873664))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1769489759))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 3289460))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 68) (i32.const 603) (i32.const 4610) (i32.const 68) (i32.const 12) (local.get $cursor)))
  ;; FT_Exit16
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1413873664))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1769489759))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 3551604))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 69) (i32.const 604) (i32.const 4611) (i32.const 69) (i32.const 12) (local.get $cursor)))
  ;; FT_Exit20
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1413873664))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1769489759))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 3158644))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 70) (i32.const 605) (i32.const 4612) (i32.const 70) (i32.const 12) (local.get $cursor)))
  ;; FT_Exit24
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1413873664))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1769489759))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 3420788))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 71) (i32.const 606) (i32.const 4613) (i32.const 71) (i32.const 12) (local.get $cursor)))
  ;; FT_Exit28
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1413873664))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1769489759))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 3682932))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 72) (i32.const 607) (i32.const 4614) (i32.const 72) (i32.const 12) (local.get $cursor)))
  ;; FT_Exit32
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1413873664))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1769489759))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 3289972))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 73) (i32.const 608) (i32.const 4615) (i32.const 73) (i32.const 12) (local.get $cursor)))
  ;; FT_Exit36
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1413873664))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1769489759))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 3552116))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 74) (i32.const 609) (i32.const 4616) (i32.const 74) (i32.const 12) (local.get $cursor)))
  ;; FT_Exit4
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1413873664))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1769489759))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 13428))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 75) (i32.const 601) (i32.const 4608) (i32.const 75) (i32.const 12) (local.get $cursor)))
  ;; FT_Exit40
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1413873664))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1769489759))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 3159156))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 76) (i32.const 610) (i32.const 4617) (i32.const 76) (i32.const 12) (local.get $cursor)))
  ;; FT_Exit44
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1413873664))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1769489759))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 3421300))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 77) (i32.const 611) (i32.const 4618) (i32.const 77) (i32.const 12) (local.get $cursor)))
  ;; FT_Exit48
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1413873664))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1769489759))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 3683444))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 78) (i32.const 612) (i32.const 4619) (i32.const 78) (i32.const 12) (local.get $cursor)))
  ;; FT_Exit52
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1413873664))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1769489759))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 3290484))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 79) (i32.const 613) (i32.const 4620) (i32.const 79) (i32.const 12) (local.get $cursor)))
  ;; FT_Exit56
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1413873664))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1769489759))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 3552628))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 80) (i32.const 614) (i32.const 4621) (i32.const 80) (i32.const 12) (local.get $cursor)))
  ;; FT_Exit8
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1413873664))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1769489759))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 14452))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 81) (i32.const 602) (i32.const 4609) (i32.const 81) (i32.const 12) (local.get $cursor)))
  ;; FT_Prolog
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1413873664))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1869762655))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 6778732))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 82) (i32.const 598) (i32.const 4605) (i32.const 82) (i32.const 12) (local.get $cursor)))
  ;; FT_Thunk
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1413873664))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1969771615))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 27502))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 83) (i32.const 599) (i32.const 4606) (i32.const 83) (i32.const 12) (local.get $cursor)))
  ;; FatalAppExitA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1631977472))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1097621876))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 2017816688))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 4289641))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 84) (i32.const 190) (i32.const 4168) (i32.const 84) (i32.const 16) (local.get $cursor)))
  ;; FileTimeToDosDateTime
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1766195200))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1767138668))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1867801965))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1148415812))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1415935073))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 6647145))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 85) (i32.const 191) (i32.const 2397) (i32.const 85) (i32.const 24) (local.get $cursor)))
  ;; FileTimeToLocalFileTime
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1766195200))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1767138668))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1867801965))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1633906508))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1818838636))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1835619429))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 86) (i32.const 192) (i32.const 152) (i32.const 86) (i32.const 28) (local.get $cursor)))
  ;; FileTimeToSystemTime
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1766195200))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1767138668))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1867801965))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1953724755))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1767140709))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 25965))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 87) (i32.const 193) (i32.const 153) (i32.const 87) (i32.const 24) (local.get $cursor)))
  ;; FillConsoleOutputAttribute
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1766195200))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1866689644))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1819243374))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1953845093))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1098151280))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1769108596))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1702131042))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 88) (i32.const 194) (i32.const 154) (i32.const 88) (i32.const 32) (local.get $cursor)))
  ;; FillConsoleOutputCharacterW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1766195200))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1866689644))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1819243374))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1953845093))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1131705712))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1634885992))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1919251555))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 87))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 89) (i32.const 195) (i32.const 155) (i32.const 89) (i32.const 32) (local.get $cursor)))
  ;; FindAtomA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1766195200))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1950442606))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 4287855))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 90) (i32.const 196) (i32.const 2039) (i32.const 90) (i32.const 12) (local.get $cursor)))
  ;; FindAtomW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1766195200))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1950442606))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 5729647))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 91) (i32.const 197) (i32.const 2040) (i32.const 91) (i32.const 12) (local.get $cursor)))
  ;; FindClose
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1766195200))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1816355950))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 6648687))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 92) (i32.const 198) (i32.const 158) (i32.const 92) (i32.const 12) (local.get $cursor)))
  ;; FindCloseChangeNotification
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1766195200))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1816355950))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1130722159))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1735287144))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1953451621))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1667851881))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1869182049))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 110))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 93) (i32.const 199) (i32.const 3071) (i32.const 93) (i32.const 32) (local.get $cursor)))
  ;; FindFirstChangeNotificationA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1766195200))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1766220910))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1131705202))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1735287144))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1953451621))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1667851881))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1869182049))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 16750))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 94) (i32.const 200) (i32.const 3072) (i32.const 94) (i32.const 32) (local.get $cursor)))
  ;; FindFirstChangeNotificationW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1766195200))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1766220910))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1131705202))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1735287144))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1953451621))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1667851881))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1869182049))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 22382))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 95) (i32.const 201) (i32.const 3073) (i32.const 95) (i32.const 32) (local.get $cursor)))
  ;; FindFirstFileA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1766195200))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1766220910))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1182036850))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1097165929))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 96) (i32.const 202) (i32.const 159) (i32.const 96) (i32.const 20) (local.get $cursor)))
  ;; FindFirstFileExA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1766195200))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1766220910))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1182036850))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1164274793))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 16760))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 97) (i32.const 634) (i32.const 4503) (i32.const 97) (i32.const 20) (local.get $cursor)))
  ;; FindFirstFileExW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1766195200))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1766220910))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1182036850))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1164274793))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 22392))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 98) (i32.const 662) (i32.const 5038) (i32.const 98) (i32.const 20) (local.get $cursor)))
  ;; FindFirstFileW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1766195200))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1766220910))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1182036850))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1466264681))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 99) (i32.const 203) (i32.const 160) (i32.const 99) (i32.const 20) (local.get $cursor)))
  ;; FindNextChangeNotification
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1766195200))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1699636334))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1749251192))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1701277281))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1769238350))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1633904998))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1852795252))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 100) (i32.const 204) (i32.const 3074) (i32.const 100) (i32.const 32) (local.get $cursor)))
  ;; FindNextFileA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1766195200))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1699636334))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1766225016))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 4285804))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 101) (i32.const 205) (i32.const 161) (i32.const 101) (i32.const 16) (local.get $cursor)))
  ;; FindNextFileW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1766195200))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1699636334))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1766225016))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 5727596))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 102) (i32.const 206) (i32.const 162) (i32.const 102) (i32.const 16) (local.get $cursor)))
  ;; FindResourceA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1766195200))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1699898478))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1920298867))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 4285795))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 103) (i32.const 207) (i32.const 163) (i32.const 103) (i32.const 16) (local.get $cursor)))
  ;; FindResourceExA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1766195200))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1699898478))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1920298867))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 2017813859))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 65))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 104) (i32.const 208) (i32.const 164) (i32.const 104) (i32.const 20) (local.get $cursor)))
  ;; FindResourceExW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1766195200))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1699898478))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1920298867))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 2017813859))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 87))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 105) (i32.const 209) (i32.const 165) (i32.const 105) (i32.const 20) (local.get $cursor)))
  ;; FindResourceW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1766195200))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1699898478))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1920298867))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 5727587))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 106) (i32.const 210) (i32.const 166) (i32.const 106) (i32.const 16) (local.get $cursor)))
  ;; FlushConsoleInputBuffer
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1816526848))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1130918773))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1869835887))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1850303852))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1114928496))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1701209717))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 114))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 107) (i32.const 211) (i32.const 3070) (i32.const 107) (i32.const 28) (local.get $cursor)))
  ;; FlushFileBuffers
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1816526848))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1181250421))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1113943145))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1701209717))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 29554))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 108) (i32.const 212) (i32.const 170) (i32.const 108) (i32.const 20) (local.get $cursor)))
  ;; FlushInstructionCache
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1816526848))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1231582069))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1920234350))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1769235317))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1631809135))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 6645859))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 109) (i32.const 213) (i32.const 2505) (i32.const 109) (i32.const 24) (local.get $cursor)))
  ;; FlushViewOfFile
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1816526848))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1449685877))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1333224809))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1818838630))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 110) (i32.const 214) (i32.const 2872) (i32.const 110) (i32.const 20) (local.get $cursor)))
  ;; FormatMessageA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1866858496))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1952542066))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1936942413))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1097164641))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 111) (i32.const 215) (i32.const 171) (i32.const 111) (i32.const 20) (local.get $cursor)))
  ;; FormatMessageW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1866858496))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1952542066))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1936942413))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1466263393))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 112) (i32.const 216) (i32.const 172) (i32.const 112) (i32.const 20) (local.get $cursor)))
  ;; FreeConsole
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1917190144))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1866687845))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1819243374))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 113) (i32.const 217) (i32.const 2946) (i32.const 113) (i32.const 16) (local.get $cursor)))
  ;; FreeEnvironmentStringsA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1917190144))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1850041701))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1869769078))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1852140910))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1920226164))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1936158313))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 65))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 114) (i32.const 218) (i32.const 174) (i32.const 114) (i32.const 28) (local.get $cursor)))
  ;; FreeEnvironmentStringsW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1917190144))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1850041701))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1869769078))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1852140910))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1920226164))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1936158313))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 87))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 115) (i32.const 219) (i32.const 175) (i32.const 115) (i32.const 28) (local.get $cursor)))
  ;; FreeLibrary
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1917190144))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1766614373))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1918988898))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 121))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 116) (i32.const 220) (i32.const 176) (i32.const 116) (i32.const 16) (local.get $cursor)))
  ;; FreeLibraryAndExitThread
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1917190144))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1766614373))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1918988898))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1684947321))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1953069125))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1701996628))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 25697))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 117) (i32.const 635) (i32.const 4565) (i32.const 117) (i32.const 28) (local.get $cursor)))
  ;; FreeResource
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1917190144))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1699898725))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1920298867))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 25955))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 118) (i32.const 221) (i32.const 177) (i32.const 118) (i32.const 16) (local.get $cursor)))
  ;; GetACP
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1346584948))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 119) (i32.const 222) (i32.const 178) (i32.const 119) (i32.const 12) (local.get $cursor)))
  ;; GetAtomNameA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1869889908))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1835093613))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 16741))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 120) (i32.const 223) (i32.const 2386) (i32.const 120) (i32.const 16) (local.get $cursor)))
  ;; GetAtomNameW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1869889908))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1835093613))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 22373))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 121) (i32.const 224) (i32.const 2387) (i32.const 121) (i32.const 16) (local.get $cursor)))
  ;; GetCPInfo
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1229996916))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 7300718))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 122) (i32.const 238) (i32.const 183) (i32.const 122) (i32.const 12) (local.get $cursor)))
  ;; GetCPInfoExW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1229996916))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1164928622))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 22392))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 123) (i32.const 630) (i32.const 4998) (i32.const 123) (i32.const 16) (local.get $cursor)))
  ;; GetCommandLineA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1836008308))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1684955501))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1701734732))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 65))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 124) (i32.const 225) (i32.const 194) (i32.const 124) (i32.const 20) (local.get $cursor)))
  ;; GetCommandLineW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1836008308))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1684955501))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1701734732))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 87))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 125) (i32.const 226) (i32.const 195) (i32.const 125) (i32.const 20) (local.get $cursor)))
  ;; GetCompressedFileSizeA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1836008308))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1936028272))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1180984691))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1399155817))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1097169513))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 126) (i32.const 227) (i32.const 3612) (i32.const 126) (i32.const 28) (local.get $cursor)))
  ;; GetCompressedFileSizeW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1836008308))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1936028272))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1180984691))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1399155817))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1466268265))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 127) (i32.const 228) (i32.const 3613) (i32.const 127) (i32.const 28) (local.get $cursor)))
  (local.get $cursor)
)

(func $kernel32_export_chunk_128 (param $base i32) (param $cursor i32) (result i32)
  ;; GetComputerNameA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1836008308))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1702131056))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1835093618))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 16741))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 128) (i32.const 229) (i32.const 1231) (i32.const 128) (i32.const 20) (local.get $cursor)))
  ;; GetComputerNameW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1836008308))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1702131056))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1835093618))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 22373))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 129) (i32.const 230) (i32.const 2998) (i32.const 129) (i32.const 20) (local.get $cursor)))
  ;; GetConsoleCP
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1852785524))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701605235))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 20547))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 130) (i32.const 231) (i32.const 196) (i32.const 130) (i32.const 16) (local.get $cursor)))
  ;; GetConsoleCursorInfo
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1852785524))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701605235))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1936880963))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1850307183))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 28518))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 131) (i32.const 232) (i32.const 197) (i32.const 131) (i32.const 24) (local.get $cursor)))
  ;; GetConsoleMode
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1852785524))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701605235))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1701080909))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 132) (i32.const 233) (i32.const 198) (i32.const 132) (i32.const 20) (local.get $cursor)))
  ;; GetConsoleOutputCP
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1852785524))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701605235))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1886680399))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1346598005))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 133) (i32.const 234) (i32.const 199) (i32.const 133) (i32.const 24) (local.get $cursor)))
  ;; GetConsoleScreenBufferInfo
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1852785524))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701605235))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1701995347))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1967287909))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1919247974))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1868983881))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 134) (i32.const 235) (i32.const 200) (i32.const 134) (i32.const 32) (local.get $cursor)))
  ;; GetConsoleTitleA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1852785524))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701605235))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1819568468))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 16741))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 135) (i32.const 236) (i32.const 3064) (i32.const 135) (i32.const 20) (local.get $cursor)))
  ;; GetConsoleTitleW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1852785524))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701605235))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1819568468))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 22373))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 136) (i32.const 237) (i32.const 3065) (i32.const 136) (i32.const 20) (local.get $cursor)))
  ;; GetConsoleWindow
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1852785524))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701605235))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1684957527))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 30575))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 137) (i32.const 640) (i32.const 4835) (i32.const 137) (i32.const 20) (local.get $cursor)))
  ;; GetCurrentDirectoryA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1920287604))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1953391986))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1701996868))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1919906915))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 16761))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 138) (i32.const 239) (i32.const 201) (i32.const 138) (i32.const 24) (local.get $cursor)))
  ;; GetCurrentDirectoryW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1920287604))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1953391986))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1701996868))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1919906915))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 22393))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 139) (i32.const 240) (i32.const 202) (i32.const 139) (i32.const 24) (local.get $cursor)))
  ;; GetCurrentProcess
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1920287604))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1953391986))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1668248144))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 7566181))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 140) (i32.const 241) (i32.const 204) (i32.const 140) (i32.const 20) (local.get $cursor)))
  ;; GetCurrentProcessId
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1920287604))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1953391986))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1668248144))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1232302949))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 100))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 141) (i32.const 242) (i32.const 205) (i32.const 141) (i32.const 24) (local.get $cursor)))
  ;; GetCurrentThread
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1920287604))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1953391986))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1701996628))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 25697))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 142) (i32.const 243) (i32.const 206) (i32.const 142) (i32.const 20) (local.get $cursor)))
  ;; GetCurrentThreadId
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1920287604))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1953391986))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1701996628))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1682531425))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 143) (i32.const 244) (i32.const 207) (i32.const 143) (i32.const 24) (local.get $cursor)))
  ;; GetDateFormatA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1952531572))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1919895141))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1098146157))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 144) (i32.const 245) (i32.const 214) (i32.const 144) (i32.const 20) (local.get $cursor)))
  ;; GetDiskFreeSpaceA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1936278644))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701987947))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1634751333))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 4285795))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 145) (i32.const 246) (i32.const 218) (i32.const 145) (i32.const 20) (local.get $cursor)))
  ;; GetDiskFreeSpaceExA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1936278644))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701987947))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1634751333))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 2017813859))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 65))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 146) (i32.const 247) (i32.const 3691) (i32.const 146) (i32.const 24) (local.get $cursor)))
  ;; GetDiskFreeSpaceExW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1936278644))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701987947))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1634751333))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 2017813859))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 87))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 147) (i32.const 248) (i32.const 4172) (i32.const 147) (i32.const 24) (local.get $cursor)))
  ;; GetDiskFreeSpaceW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1936278644))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701987947))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1634751333))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 5727587))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 148) (i32.const 249) (i32.const 219) (i32.const 148) (i32.const 20) (local.get $cursor)))
  ;; GetDriveTypeA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1769096308))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 2035574134))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 4285808))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 149) (i32.const 250) (i32.const 225) (i32.const 149) (i32.const 16) (local.get $cursor)))
  ;; GetDriveTypeW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1769096308))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 2035574134))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 5727600))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 150) (i32.const 251) (i32.const 226) (i32.const 150) (i32.const 16) (local.get $cursor)))
  ;; GetEnvironmentStrings
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1986938228))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1852797545))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1953391981))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1769108563))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 7563118))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 151) (i32.const 252) (i32.const 227) (i32.const 151) (i32.const 24) (local.get $cursor)))
  ;; GetEnvironmentStringsA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1986938228))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1852797545))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1953391981))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1769108563))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1098082158))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 152) (i32.const 253) (i32.const 228) (i32.const 152) (i32.const 28) (local.get $cursor)))
  ;; GetEnvironmentStringsW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1986938228))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1852797545))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1953391981))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1769108563))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1467180910))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 153) (i32.const 254) (i32.const 229) (i32.const 153) (i32.const 28) (local.get $cursor)))
  ;; GetEnvironmentVariableA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1986938228))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1852797545))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1953391981))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1769103702))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1701601889))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 65))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 154) (i32.const 255) (i32.const 230) (i32.const 154) (i32.const 28) (local.get $cursor)))
  ;; GetEnvironmentVariableW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1986938228))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1852797545))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1953391981))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1769103702))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1701601889))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 87))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 155) (i32.const 256) (i32.const 2943) (i32.const 155) (i32.const 28) (local.get $cursor)))
  ;; GetExitCodeProcess
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1769489780))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1685013364))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1869762661))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1936942435))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 156) (i32.const 257) (i32.const 231) (i32.const 156) (i32.const 24) (local.get $cursor)))
  ;; GetExitCodeThread
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1769489780))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1685013364))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1919439973))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 6578533))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 157) (i32.const 258) (i32.const 232) (i32.const 157) (i32.const 20) (local.get $cursor)))
  ;; GetFileAttributesA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818838644))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1953775973))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1969383794))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1098081652))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 158) (i32.const 259) (i32.const 233) (i32.const 158) (i32.const 24) (local.get $cursor)))
  ;; GetFileAttributesExA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818838644))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1953775973))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1969383794))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1165190516))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 16760))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 159) (i32.const 651) (i32.const 5008) (i32.const 159) (i32.const 24) (local.get $cursor)))
  ;; GetFileAttributesExW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818838644))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1953775973))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1969383794))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1165190516))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 22392))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 160) (i32.const 652) (i32.const 5009) (i32.const 160) (i32.const 24) (local.get $cursor)))
  ;; GetFileAttributesW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818838644))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1953775973))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1969383794))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1467180404))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 161) (i32.const 260) (i32.const 234) (i32.const 161) (i32.const 24) (local.get $cursor)))
  ;; GetFileInformationByHandle
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818838644))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1718503781))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1634562671))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1852795252))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1632139586))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1701602414))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 162) (i32.const 261) (i32.const 235) (i32.const 162) (i32.const 32) (local.get $cursor)))
  ;; GetFileSize
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818838644))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 2053722981))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 163) (i32.const 262) (i32.const 236) (i32.const 163) (i32.const 16) (local.get $cursor)))
  ;; GetFileSizeEx
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818838644))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 2053722981))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 7882085))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 164) (i32.const 648) (i32.const 4996) (i32.const 164) (i32.const 16) (local.get $cursor)))
  ;; GetFileTime
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818838644))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1835619429))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 165) (i32.const 263) (i32.const 237) (i32.const 165) (i32.const 16) (local.get $cursor)))
  ;; GetFileType
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818838644))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1886999653))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 166) (i32.const 264) (i32.const 239) (i32.const 166) (i32.const 16) (local.get $cursor)))
  ;; GetFullPathNameA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1819625076))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1952534636))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1835093608))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 16741))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 167) (i32.const 265) (i32.const 242) (i32.const 167) (i32.const 20) (local.get $cursor)))
  ;; GetFullPathNameW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1819625076))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1952534636))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1835093608))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 22373))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 168) (i32.const 266) (i32.const 243) (i32.const 168) (i32.const 20) (local.get $cursor)))
  ;; GetHandleInformation
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1851869300))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1231383652))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1919903342))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1769234797))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 28271))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 169) (i32.const 660) (i32.const 5034) (i32.const 169) (i32.const 24) (local.get $cursor)))
  ;; GetLargestConsoleWindowSize
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1918979188))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1953719655))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1936617283))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1466264687))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1868852841))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 2053722999))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 170) (i32.const 267) (i32.const 246) (i32.const 170) (i32.const 32) (local.get $cursor)))
  ;; GetLastError
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1935756404))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1920091508))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 29295))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 171) (i32.const 268) (i32.const 248) (i32.const 171) (i32.const 16) (local.get $cursor)))
  ;; GetLocalTime
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1668238452))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1767140449))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 25965))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 172) (i32.const 271) (i32.const 250) (i32.const 172) (i32.const 16) (local.get $cursor)))
  ;; GetLocaleInfoA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1668238452))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1231383649))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1097819758))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 173) (i32.const 269) (i32.const 251) (i32.const 173) (i32.const 20) (local.get $cursor)))
  ;; GetLocaleInfoW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1668238452))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1231383649))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1466918510))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 174) (i32.const 270) (i32.const 252) (i32.const 174) (i32.const 20) (local.get $cursor)))
  ;; GetLogicalDriveStringsA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1735347316))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1818321769))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1986622020))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1920226149))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1936158313))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 65))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 175) (i32.const 273) (i32.const 1224) (i32.const 175) (i32.const 28) (local.get $cursor)))
  ;; GetLogicalDriveStringsW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1735347316))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1818321769))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1986622020))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1920226149))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1936158313))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 87))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 176) (i32.const 274) (i32.const 2962) (i32.const 176) (i32.const 28) (local.get $cursor)))
  ;; GetLogicalDrives
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1735347316))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1818321769))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1986622020))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 29541))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 177) (i32.const 272) (i32.const 253) (i32.const 177) (i32.const 20) (local.get $cursor)))
  ;; GetLongPathNameA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1852787828))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1952534631))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1835093608))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 16741))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 178) (i32.const 275) (i32.const 4205) (i32.const 178) (i32.const 20) (local.get $cursor)))
  ;; GetLongPathNameW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1852787828))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1952534631))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1835093608))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 22373))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 179) (i32.const 276) (i32.const 4206) (i32.const 179) (i32.const 20) (local.get $cursor)))
  ;; GetModuleFileNameA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1685015924))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1181052021))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1315269737))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1097166177))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 180) (i32.const 277) (i32.const 266) (i32.const 180) (i32.const 24) (local.get $cursor)))
  ;; GetModuleFileNameW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1685015924))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1181052021))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1315269737))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1466264929))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 181) (i32.const 278) (i32.const 267) (i32.const 181) (i32.const 24) (local.get $cursor)))
  ;; GetModuleHandleA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1685015924))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1214606453))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1818521185))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 16741))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 182) (i32.const 279) (i32.const 268) (i32.const 182) (i32.const 20) (local.get $cursor)))
  ;; GetModuleHandleW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1685015924))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1214606453))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1818521185))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 22373))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 183) (i32.const 280) (i32.const 269) (i32.const 183) (i32.const 20) (local.get $cursor)))
  ;; GetNativeSystemInfo
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1952534132))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1399158377))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1702130553))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1718503789))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 111))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 184) (i32.const 596) (i32.const 4603) (i32.const 184) (i32.const 24) (local.get $cursor)))
  ;; GetNumberFormatA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1836404340))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1181902178))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1634562671))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 16756))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 185) (i32.const 281) (i32.const 2670) (i32.const 185) (i32.const 20) (local.get $cursor)))
  ;; GetNumberOfConsoleInputEvents
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1836404340))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1332897122))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1852785510))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1701605235))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1970302537))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1702249844))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 7566446))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 186) (i32.const 282) (i32.const 274) (i32.const 186) (i32.const 32) (local.get $cursor)))
  ;; GetOEMCP
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1296387956))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 20547))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 187) (i32.const 283) (i32.const 275) (i32.const 187) (i32.const 12) (local.get $cursor)))
  ;; GetOverlappedResult
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702252404))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1885432946))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1382311280))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1819636581))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 116))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 188) (i32.const 653) (i32.const 5011) (i32.const 188) (i32.const 24) (local.get $cursor)))
  ;; GetPriorityClass
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1769099380))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1953067631))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1634485113))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 29555))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 189) (i32.const 284) (i32.const 1267) (i32.const 189) (i32.const 20) (local.get $cursor)))
  ;; GetPrivateProfileIntA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1769099380))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1702125942))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1718579792))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1231383657))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 4289646))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 190) (i32.const 285) (i32.const 284) (i32.const 190) (i32.const 24) (local.get $cursor)))
  ;; GetPrivateProfileIntW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1769099380))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1702125942))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1718579792))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1231383657))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 5731438))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 191) (i32.const 286) (i32.const 285) (i32.const 191) (i32.const 24) (local.get $cursor)))
  (local.get $cursor)
)

(func $kernel32_export_chunk_192 (param $base i32) (param $cursor i32) (result i32)
  ;; GetPrivateProfileSectionA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1769099380))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1702125942))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1718579792))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1399155817))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1769235301))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 4288111))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 192) (i32.const 287) (i32.const 3306) (i32.const 192) (i32.const 28) (local.get $cursor)))
  ;; GetPrivateProfileSectionW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1769099380))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1702125942))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1718579792))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1399155817))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1769235301))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 5729903))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 193) (i32.const 655) (i32.const 5027) (i32.const 193) (i32.const 28) (local.get $cursor)))
  ;; GetPrivateProfileStringA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1769099380))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1702125942))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1718579792))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1399155817))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1852404340))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 16743))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 194) (i32.const 288) (i32.const 286) (i32.const 194) (i32.const 28) (local.get $cursor)))
  ;; GetPrivateProfileStringW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1769099380))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1702125942))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1718579792))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1399155817))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1852404340))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 22375))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 195) (i32.const 289) (i32.const 287) (i32.const 195) (i32.const 28) (local.get $cursor)))
  ;; GetPrivateProfileStructA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1769099380))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1702125942))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1718579792))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1399155817))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1668641396))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 16756))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 196) (i32.const 290) (i32.const 940) (i32.const 196) (i32.const 28) (local.get $cursor)))
  ;; GetPrivateProfileStructW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1769099380))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1702125942))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1718579792))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1399155817))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1668641396))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 22388))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 197) (i32.const 656) (i32.const 5028) (i32.const 197) (i32.const 28) (local.get $cursor)))
  ;; GetProcAddress
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1869762676))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1684291939))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1936942450))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 198) (i32.const 291) (i32.const 288) (i32.const 198) (i32.const 20) (local.get $cursor)))
  ;; GetProcessAffinityMask
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1869762676))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1936942435))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1768318529))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 2037672302))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1802723661))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 199) (i32.const 292) (i32.const 955) (i32.const 199) (i32.const 28) (local.get $cursor)))
  ;; GetProcessHeap
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1869762676))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1936942435))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1885431112))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 200) (i32.const 293) (i32.const 289) (i32.const 200) (i32.const 20) (local.get $cursor)))
  ;; GetProcessHeaps
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1869762676))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1936942435))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1885431112))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 115))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 201) (i32.const 294) (i32.const 4101) (i32.const 201) (i32.const 20) (local.get $cursor)))
  ;; GetProcessShutdownParameters
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1869762676))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1936942435))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1953851475))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1853321060))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1634885968))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1702126957))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 29554))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 202) (i32.const 295) (i32.const 2409) (i32.const 202) (i32.const 32) (local.get $cursor)))
  ;; GetProcessVersion
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1869762676))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1936942435))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1936876886))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 7237481))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 203) (i32.const 296) (i32.const 290) (i32.const 203) (i32.const 20) (local.get $cursor)))
  ;; GetProcessWorkingSetSize
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1869762676))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1936942435))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1802661719))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1399287401))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1767076965))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 25978))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 204) (i32.const 297) (i32.const 3034) (i32.const 204) (i32.const 28) (local.get $cursor)))
  ;; GetProfileIntA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1869762676))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701603686))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1098149449))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 205) (i32.const 298) (i32.const 291) (i32.const 205) (i32.const 20) (local.get $cursor)))
  ;; GetProfileIntW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1869762676))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701603686))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1467248201))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 206) (i32.const 299) (i32.const 292) (i32.const 206) (i32.const 20) (local.get $cursor)))
  ;; GetProfileSectionA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1869762676))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701603686))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1952671059))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1097756521))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 207) (i32.const 300) (i32.const 2043) (i32.const 207) (i32.const 24) (local.get $cursor)))
  ;; GetProfileStringA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1869762676))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701603686))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1769108563))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 4286318))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 208) (i32.const 301) (i32.const 293) (i32.const 208) (i32.const 20) (local.get $cursor)))
  ;; GetProfileStringW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1869762676))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701603686))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1769108563))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 5728110))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 209) (i32.const 302) (i32.const 2088) (i32.const 209) (i32.const 20) (local.get $cursor)))
  ;; GetQueuedCompletionStatus
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702187380))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1130653045))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1819307375))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1869182053))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1635013486))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 7566708))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 210) (i32.const 303) (i32.const 3424) (i32.const 210) (i32.const 28) (local.get $cursor)))
  ;; GetShortPathNameA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1869108084))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1632662642))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1632528500))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 4285805))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 211) (i32.const 304) (i32.const 302) (i32.const 211) (i32.const 20) (local.get $cursor)))
  ;; GetShortPathNameW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1869108084))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1632662642))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1632528500))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 5727597))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 212) (i32.const 305) (i32.const 303) (i32.const 212) (i32.const 20) (local.get $cursor)))
  ;; GetStartupInfoA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1635013492))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1886745714))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1868983881))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 65))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 213) (i32.const 306) (i32.const 304) (i32.const 213) (i32.const 20) (local.get $cursor)))
  ;; GetStartupInfoW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1635013492))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1886745714))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1868983881))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 87))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 214) (i32.const 307) (i32.const 305) (i32.const 214) (i32.const 20) (local.get $cursor)))
  ;; GetStdHandle
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1685345140))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1684955464))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 25964))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 215) (i32.const 308) (i32.const 306) (i32.const 215) (i32.const 16) (local.get $cursor)))
  ;; GetStringTypeA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1920226164))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1416064617))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1097166969))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 216) (i32.const 309) (i32.const 309) (i32.const 216) (i32.const 20) (local.get $cursor)))
  ;; GetStringTypeExA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1920226164))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1416064617))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1164275833))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 16760))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 217) (i32.const 631) (i32.const 2041) (i32.const 217) (i32.const 20) (local.get $cursor)))
  ;; GetStringTypeExW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1920226164))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1416064617))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1164275833))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 22392))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 218) (i32.const 310) (i32.const 310) (i32.const 218) (i32.const 20) (local.get $cursor)))
  ;; GetStringTypeW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1920226164))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1416064617))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1466265721))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 219) (i32.const 311) (i32.const 311) (i32.const 219) (i32.const 20) (local.get $cursor)))
  ;; GetSystemDefaultLCID
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1937331060))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1148020084))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1969317477))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1129084012))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 17481))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 220) (i32.const 313) (i32.const 1520) (i32.const 220) (i32.const 24) (local.get $cursor)))
  ;; GetSystemDefaultLangID
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1937331060))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1148020084))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1969317477))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1632400492))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1145661294))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 221) (i32.const 312) (i32.const 2027) (i32.const 221) (i32.const 28) (local.get $cursor)))
  ;; GetSystemDefaultUILanguage
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1937331060))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1148020084))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1969317477))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1230337132))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1735287116))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1701273973))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 222) (i32.const 314) (i32.const 3311) (i32.const 222) (i32.const 32) (local.get $cursor)))
  ;; GetSystemDirectoryA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1937331060))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1148020084))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1667592809))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 2037542772))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 65))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 223) (i32.const 315) (i32.const 315) (i32.const 223) (i32.const 24) (local.get $cursor)))
  ;; GetSystemDirectoryW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1937331060))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1148020084))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1667592809))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 2037542772))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 87))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 224) (i32.const 316) (i32.const 2941) (i32.const 224) (i32.const 24) (local.get $cursor)))
  ;; GetSystemInfo
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1937331060))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1231906164))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 7300718))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 225) (i32.const 317) (i32.const 1229) (i32.const 225) (i32.const 16) (local.get $cursor)))
  ;; GetSystemPowerStatus
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1937331060))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1349346676))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1919252335))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1952543827))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 29557))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 226) (i32.const 632) (i32.const 3321) (i32.const 226) (i32.const 24) (local.get $cursor)))
  ;; GetSystemTime
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1937331060))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1416455540))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 6647145))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 227) (i32.const 318) (i32.const 319) (i32.const 227) (i32.const 16) (local.get $cursor)))
  ;; GetSystemTimeAdjustment
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1937331060))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1416455540))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1097166185))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1937074788))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1852140916))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 116))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 228) (i32.const 667) (i32.const 5100) (i32.const 228) (i32.const 28) (local.get $cursor)))
  ;; GetSystemTimeAsFileTime
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1937331060))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1416455540))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1097166185))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1818838643))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1835619429))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 229) (i32.const 319) (i32.const 320) (i32.const 229) (i32.const 28) (local.get $cursor)))
  ;; GetSystemWindowsDirectoryA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1937331060))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1466787188))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1868852841))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1766093687))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1952671090))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1098478191))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 230) (i32.const 320) (i32.const 3310) (i32.const 230) (i32.const 32) (local.get $cursor)))
  ;; GetTempFileNameA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1835357300))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1818838640))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1835093605))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 16741))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 231) (i32.const 321) (i32.const 323) (i32.const 231) (i32.const 20) (local.get $cursor)))
  ;; GetTempFileNameW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1835357300))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1818838640))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1835093605))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 22373))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 232) (i32.const 322) (i32.const 324) (i32.const 232) (i32.const 20) (local.get $cursor)))
  ;; GetTempPathA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1835357300))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1952534640))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 16744))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 233) (i32.const 323) (i32.const 325) (i32.const 233) (i32.const 16) (local.get $cursor)))
  ;; GetTempPathW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1835357300))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1952534640))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 22376))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 234) (i32.const 324) (i32.const 326) (i32.const 234) (i32.const 16) (local.get $cursor)))
  ;; GetThreadLocale
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1919439988))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1281646949))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1818321775))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 235) (i32.const 325) (i32.const 337) (i32.const 235) (i32.const 20) (local.get $cursor)))
  ;; GetThreadPriority
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1919439988))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1348755813))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1919904114))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 7959657))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 236) (i32.const 326) (i32.const 1268) (i32.const 236) (i32.const 20) (local.get $cursor)))
  ;; GetTickCount
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1667847284))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1970226027))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 29806))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 237) (i32.const 327) (i32.const 338) (i32.const 237) (i32.const 16) (local.get $cursor)))
  ;; GetTimeFormatA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1835619444))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1919895141))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1098146157))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 238) (i32.const 328) (i32.const 339) (i32.const 238) (i32.const 20) (local.get $cursor)))
  ;; GetTimeZoneInformation
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1835619444))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1852791397))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1718503781))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1634562671))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1852795252))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 239) (i32.const 329) (i32.const 340) (i32.const 239) (i32.const 28) (local.get $cursor)))
  ;; GetUserDefaultLCID
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702057332))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1717912690))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1953264993))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1145652044))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 240) (i32.const 331) (i32.const 343) (i32.const 240) (i32.const 24) (local.get $cursor)))
  ;; GetUserDefaultLangID
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702057332))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1717912690))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1953264993))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1735287116))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 17481))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 241) (i32.const 330) (i32.const 344) (i32.const 241) (i32.const 24) (local.get $cursor)))
  ;; GetUserDefaultUILanguage
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702057332))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1717912690))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1953264993))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1632389461))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1635084142))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 25959))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 242) (i32.const 332) (i32.const 3030) (i32.const 242) (i32.const 28) (local.get $cursor)))
  ;; GetVersion
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1919243892))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1852795251))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 243) (i32.const 333) (i32.const 345) (i32.const 243) (i32.const 16) (local.get $cursor)))
  ;; GetVersionExA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1919243892))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1852795251))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 4290629))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 244) (i32.const 334) (i32.const 346) (i32.const 244) (i32.const 16) (local.get $cursor)))
  ;; GetVersionExW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1919243892))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1852795251))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 5732421))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 245) (i32.const 335) (i32.const 347) (i32.const 245) (i32.const 16) (local.get $cursor)))
  ;; GetVolumeInformationA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1819235956))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1231383925))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1919903342))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1769234797))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 4288111))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 246) (i32.const 336) (i32.const 350) (i32.const 246) (i32.const 24) (local.get $cursor)))
  ;; GetVolumeInformationW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1819235956))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1231383925))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1919903342))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1769234797))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 5729903))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 247) (i32.const 337) (i32.const 351) (i32.const 247) (i32.const 24) (local.get $cursor)))
  ;; GetWindowsDirectoryA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1852397428))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1937207140))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1701996868))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1919906915))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 16761))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 248) (i32.const 338) (i32.const 364) (i32.const 248) (i32.const 24) (local.get $cursor)))
  ;; GetWindowsDirectoryW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1852397428))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1937207140))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1701996868))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1919906915))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 22393))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 249) (i32.const 339) (i32.const 2961) (i32.const 249) (i32.const 24) (local.get $cursor)))
  ;; GlobalAddAtomA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1816592384))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818321519))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1097098305))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1097690996))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 250) (i32.const 340) (i32.const 365) (i32.const 250) (i32.const 20) (local.get $cursor)))
  ;; GlobalAddAtomW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1816592384))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818321519))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1097098305))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1466789748))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 251) (i32.const 341) (i32.const 366) (i32.const 251) (i32.const 20) (local.get $cursor)))
  ;; GlobalAlloc
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1816592384))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818321519))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1869376577))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 99))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 252) (i32.const 342) (i32.const 367) (i32.const 252) (i32.const 16) (local.get $cursor)))
  ;; GlobalCompact
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1816592384))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818321519))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1886220099))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 7627617))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 253) (i32.const 343) (i32.const 368) (i32.const 253) (i32.const 16) (local.get $cursor)))
  ;; GlobalDeleteAtom
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1816592384))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818321519))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701602628))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1950442868))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 28015))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 254) (i32.const 344) (i32.const 369) (i32.const 254) (i32.const 20) (local.get $cursor)))
  ;; GlobalFindAtomA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1816592384))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818321519))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1684957510))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1836020801))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 65))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 255) (i32.const 345) (i32.const 2383) (i32.const 255) (i32.const 20) (local.get $cursor)))
  (local.get $cursor)
)

(func $kernel32_export_chunk_256 (param $base i32) (param $cursor i32) (result i32)
  ;; GlobalFindAtomW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1816592384))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818321519))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1684957510))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1836020801))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 87))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 256) (i32.const 346) (i32.const 370) (i32.const 256) (i32.const 20) (local.get $cursor)))
  ;; GlobalFlags
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1816592384))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818321519))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1734437958))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 115))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 257) (i32.const 347) (i32.const 371) (i32.const 257) (i32.const 16) (local.get $cursor)))
  ;; GlobalFree
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1816592384))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818321519))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701147206))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 258) (i32.const 348) (i32.const 372) (i32.const 258) (i32.const 16) (local.get $cursor)))
  ;; GlobalGetAtomNameA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1816592384))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818321519))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1098147143))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1315794804))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1097166177))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 259) (i32.const 349) (i32.const 2384) (i32.const 259) (i32.const 24) (local.get $cursor)))
  ;; GlobalGetAtomNameW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1816592384))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818321519))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1098147143))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1315794804))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1466264929))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 260) (i32.const 350) (i32.const 373) (i32.const 260) (i32.const 24) (local.get $cursor)))
  ;; GlobalHandle
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1816592384))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818321519))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1684955464))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 25964))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 261) (i32.const 351) (i32.const 374) (i32.const 261) (i32.const 16) (local.get $cursor)))
  ;; GlobalLock
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1816592384))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818321519))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1801678668))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 262) (i32.const 352) (i32.const 375) (i32.const 262) (i32.const 16) (local.get $cursor)))
  ;; GlobalMemoryStatus
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1816592384))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818321519))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1869440333))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1951627634))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1937077345))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 263) (i32.const 353) (i32.const 862) (i32.const 263) (i32.const 24) (local.get $cursor)))
  ;; GlobalMemoryStatusEx
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1816592384))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818321519))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1869440333))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1951627634))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1937077345))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 30789))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 264) (i32.const 633) (i32.const 3322) (i32.const 264) (i32.const 24) (local.get $cursor)))
  ;; GlobalReAlloc
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1816592384))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818321519))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1816225106))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 6516588))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 265) (i32.const 354) (i32.const 376) (i32.const 265) (i32.const 16) (local.get $cursor)))
  ;; GlobalSize
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1816592384))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818321519))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1702521171))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 266) (i32.const 355) (i32.const 377) (i32.const 266) (i32.const 16) (local.get $cursor)))
  ;; GlobalUnlock
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1816592384))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818321519))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1869377109))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 27491))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 267) (i32.const 356) (i32.const 378) (i32.const 267) (i32.const 16) (local.get $cursor)))
  ;; Heap32First
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699217408))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 842231905))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1936877894))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 116))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 268) (i32.const 357) (i32.const 4483) (i32.const 268) (i32.const 16) (local.get $cursor)))
  ;; Heap32ListFirst
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699217408))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 842231905))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1953720652))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1936877894))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 116))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 269) (i32.const 358) (i32.const 4481) (i32.const 269) (i32.const 20) (local.get $cursor)))
  ;; Heap32ListNext
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699217408))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 842231905))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1953720652))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1954047310))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 270) (i32.const 359) (i32.const 4482) (i32.const 270) (i32.const 20) (local.get $cursor)))
  ;; Heap32Next
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699217408))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 842231905))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1954047310))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 271) (i32.const 360) (i32.const 4484) (i32.const 271) (i32.const 16) (local.get $cursor)))
  ;; HeapAlloc
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699217408))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1816227937))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 6516588))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 272) (i32.const 361) (i32.const 380) (i32.const 272) (i32.const 12) (local.get $cursor)))
  ;; HeapCompact
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699217408))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1866690657))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1667330157))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 116))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 273) (i32.const 362) (i32.const 381) (i32.const 273) (i32.const 16) (local.get $cursor)))
  ;; HeapCreate
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699217408))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1917022305))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1702125925))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 274) (i32.const 363) (i32.const 382) (i32.const 274) (i32.const 16) (local.get $cursor)))
  ;; HeapDestroy
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699217408))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1698984033))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1869771891))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 121))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 275) (i32.const 364) (i32.const 383) (i32.const 275) (i32.const 16) (local.get $cursor)))
  ;; HeapFree
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699217408))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1917218913))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 25957))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 276) (i32.const 365) (i32.const 384) (i32.const 276) (i32.const 12) (local.get $cursor)))
  ;; HeapReAlloc
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699217408))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1699901537))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1869376577))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 99))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 277) (i32.const 366) (i32.const 385) (i32.const 277) (i32.const 16) (local.get $cursor)))
  ;; HeapSetInformation
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699217408))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1699967073))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1718503796))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1634562671))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1852795252))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 278) (i32.const 367) (i32.const 3148) (i32.const 278) (i32.const 24) (local.get $cursor)))
  ;; HeapSize
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699217408))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1767075937))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 25978))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 279) (i32.const 368) (i32.const 386) (i32.const 279) (i32.const 12) (local.get $cursor)))
  ;; HeapValidate
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699217408))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1633054817))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1633970540))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 25972))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 280) (i32.const 369) (i32.const 387) (i32.const 280) (i32.const 16) (local.get $cursor)))
  ;; HeapWalk
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699217408))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1633120353))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 27500))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 281) (i32.const 370) (i32.const 388) (i32.const 281) (i32.const 12) (local.get $cursor)))
  ;; InitializeCriticalSection
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1850277888))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1634301033))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1702521196))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1953067587))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1818321769))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1952671059))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 7237481))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 282) (i32.const 371) (i32.const 392) (i32.const 282) (i32.const 28) (local.get $cursor)))
  ;; InitializeCriticalSectionAndSpinCount
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1850277888))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1634301033))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1702521196))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1953067587))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1818321769))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1952671059))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1097756521))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 1884513390))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 32))) (i32.const 1866690153))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 36))) (i32.const 7630453))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 283) (i32.const 372) (i32.const 2969) (i32.const 283) (i32.const 40) (local.get $cursor)))
  ;; InitializeSListHead
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1850277888))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1634301033))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1702521196))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1936280659))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1634027636))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 100))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 284) (i32.const 665) (i32.const 5050) (i32.const 284) (i32.const 24) (local.get $cursor)))
  ;; InterlockedCompareExchange
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1850277888))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1819436404))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701536623))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1836008292))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1701994864))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1751349317))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1701277281))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 285) (i32.const 373) (i32.const 973) (i32.const 285) (i32.const 32) (local.get $cursor)))
  ;; InterlockedDecrement
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1850277888))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1819436404))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701536623))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1667581028))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1701668210))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 29806))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 286) (i32.const 374) (i32.const 394) (i32.const 286) (i32.const 24) (local.get $cursor)))
  ;; InterlockedExchange
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1850277888))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1819436404))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701536623))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1668826468))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1735287144))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 287) (i32.const 375) (i32.const 395) (i32.const 287) (i32.const 24) (local.get $cursor)))
  ;; InterlockedExchangeAdd
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1850277888))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1819436404))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701536623))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1668826468))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1735287144))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1684291941))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 288) (i32.const 376) (i32.const 4486) (i32.const 288) (i32.const 28) (local.get $cursor)))
  ;; InterlockedIncrement
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1850277888))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1819436404))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701536623))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1668172132))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1701668210))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 29806))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 289) (i32.const 377) (i32.const 396) (i32.const 289) (i32.const 24) (local.get $cursor)))
  ;; IsBadCodePtr
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1934163968))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1130651970))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1348822127))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 29300))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 290) (i32.const 378) (i32.const 402) (i32.const 290) (i32.const 16) (local.get $cursor)))
  ;; IsBadReadPtr
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1934163968))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1382310210))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1348755813))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 29300))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 291) (i32.const 379) (i32.const 403) (i32.const 291) (i32.const 16) (local.get $cursor)))
  ;; IsBadStringPtrA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1934163968))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1399087426))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1852404340))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1920225383))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 65))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 292) (i32.const 380) (i32.const 404) (i32.const 292) (i32.const 20) (local.get $cursor)))
  ;; IsBadStringPtrW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1934163968))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1399087426))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1852404340))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1920225383))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 87))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 293) (i32.const 381) (i32.const 405) (i32.const 293) (i32.const 20) (local.get $cursor)))
  ;; IsBadWritePtr
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1934163968))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1466196290))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1702127986))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 7500880))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 294) (i32.const 382) (i32.const 406) (i32.const 294) (i32.const 16) (local.get $cursor)))
  ;; IsDBCSLeadByte
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1934163968))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1396916804))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1684104524))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1702132034))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 295) (i32.const 383) (i32.const 409) (i32.const 295) (i32.const 20) (local.get $cursor)))
  ;; IsDBCSLeadByteEx
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1934163968))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1396916804))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1684104524))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1702132034))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 30789))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 296) (i32.const 587) (i32.const 4578) (i32.const 296) (i32.const 20) (local.get $cursor)))
  ;; IsDebuggerPresent
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1934163968))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1969382724))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1919248231))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1936028240))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 7630437))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 297) (i32.const 384) (i32.const 410) (i32.const 297) (i32.const 20) (local.get $cursor)))
  ;; IsProcessorFeaturePresent
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1934163968))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1668248144))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1869837157))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1634027122))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1701999988))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1936028240))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 7630437))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 298) (i32.const 385) (i32.const 416) (i32.const 298) (i32.const 28) (local.get $cursor)))
  ;; IsValidCodePage
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1934163968))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1768710486))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1685013348))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1734430821))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 299) (i32.const 386) (i32.const 418) (i32.const 299) (i32.const 20) (local.get $cursor)))
  ;; IsValidLocale
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1934163968))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1768710486))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1668238436))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 6646881))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 300) (i32.const 387) (i32.const 419) (i32.const 300) (i32.const 16) (local.get $cursor)))
  ;; IsWow64Process
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1934163968))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 913796951))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1869762612))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1936942435))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 301) (i32.const 597) (i32.const 4604) (i32.const 301) (i32.const 20) (local.get $cursor)))
  ;; LCMapStringA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1129054208))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1399873869))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1852404340))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 16743))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 302) (i32.const 388) (i32.const 425) (i32.const 302) (i32.const 16) (local.get $cursor)))
  ;; LCMapStringW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1129054208))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1399873869))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1852404340))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 22375))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 303) (i32.const 389) (i32.const 426) (i32.const 303) (i32.const 16) (local.get $cursor)))
  ;; LZClose
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1514930176))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1936682051))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 304) (i32.const 419) (i32.const 2275) (i32.const 304) (i32.const 12) (local.get $cursor)))
  ;; LZCopy
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1514930176))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 2037411651))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 305) (i32.const 420) (i32.const 3075) (i32.const 305) (i32.const 12) (local.get $cursor)))
  ;; LZInit
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1514930176))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1953066569))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 306) (i32.const 421) (i32.const 4099) (i32.const 306) (i32.const 12) (local.get $cursor)))
  ;; LZOpenFileA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1514930176))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1852141647))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701603654))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 65))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 307) (i32.const 422) (i32.const 2272) (i32.const 307) (i32.const 16) (local.get $cursor)))
  ;; LZRead
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1514930176))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1684104530))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 308) (i32.const 423) (i32.const 2273) (i32.const 308) (i32.const 12) (local.get $cursor)))
  ;; LZSeek
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1514930176))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1801807187))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 309) (i32.const 424) (i32.const 2274) (i32.const 309) (i32.const 12) (local.get $cursor)))
  ;; LeaveCriticalSection
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699479552))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1130722913))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1769236850))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1399611747))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1769235301))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 28271))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 310) (i32.const 390) (i32.const 428) (i32.const 310) (i32.const 24) (local.get $cursor)))
  ;; LoadLibraryA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1867251712))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1766614113))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1918988898))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 16761))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 311) (i32.const 391) (i32.const 440) (i32.const 311) (i32.const 16) (local.get $cursor)))
  ;; LoadLibraryExA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1867251712))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1766614113))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1918988898))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1098401145))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 312) (i32.const 392) (i32.const 2330) (i32.const 312) (i32.const 20) (local.get $cursor)))
  ;; LoadLibraryExW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1867251712))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1766614113))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1918988898))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1467499897))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 313) (i32.const 393) (i32.const 2942) (i32.const 313) (i32.const 20) (local.get $cursor)))
  ;; LoadLibraryW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1867251712))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1766614113))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1918988898))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 22393))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 314) (i32.const 394) (i32.const 441) (i32.const 314) (i32.const 16) (local.get $cursor)))
  ;; LoadModule
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1867251712))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1867342945))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701606756))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 315) (i32.const 395) (i32.const 3685) (i32.const 315) (i32.const 16) (local.get $cursor)))
  ;; LoadResource
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1867251712))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1699898465))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1920298867))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 25955))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 316) (i32.const 396) (i32.const 444) (i32.const 316) (i32.const 16) (local.get $cursor)))
  ;; LocalAlloc
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1867251712))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1097621859))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1668246636))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 317) (i32.const 397) (i32.const 447) (i32.const 317) (i32.const 16) (local.get $cursor)))
  ;; LocalFileTimeToFileTime
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1867251712))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1181507939))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1415933033))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1415933289))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1818838639))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1835619429))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 318) (i32.const 398) (i32.const 448) (i32.const 318) (i32.const 28) (local.get $cursor)))
  ;; LocalFree
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1867251712))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1181507939))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 6645106))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 319) (i32.const 399) (i32.const 449) (i32.const 319) (i32.const 12) (local.get $cursor)))
  (local.get $cursor)
)

(func $kernel32_export_chunk_320 (param $base i32) (param $cursor i32) (result i32)
  ;; LocalHandle
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1867251712))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1215062371))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1818521185))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 320) (i32.const 400) (i32.const 3744) (i32.const 320) (i32.const 16) (local.get $cursor)))
  ;; LocalLock
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1867251712))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1282171235))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 7037807))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 321) (i32.const 401) (i32.const 450) (i32.const 321) (i32.const 12) (local.get $cursor)))
  ;; LocalReAlloc
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1867251712))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1382834531))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1819033957))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 25455))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 322) (i32.const 402) (i32.const 451) (i32.const 322) (i32.const 16) (local.get $cursor)))
  ;; LocalSize
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1867251712))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1399611747))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 6650473))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 323) (i32.const 403) (i32.const 2329) (i32.const 323) (i32.const 12) (local.get $cursor)))
  ;; LocalUnlock
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1867251712))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1433166179))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1668246638))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 107))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 324) (i32.const 404) (i32.const 452) (i32.const 324) (i32.const 16) (local.get $cursor)))
  ;; LockFile
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1867251712))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1766222691))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 25964))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 325) (i32.const 591) (i32.const 453) (i32.const 325) (i32.const 12) (local.get $cursor)))
  ;; LockResource
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1867251712))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1699900259))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1920298867))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 25955))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 326) (i32.const 405) (i32.const 454) (i32.const 326) (i32.const 16) (local.get $cursor)))
  ;; MakeCriticalSectionGlobal
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1632436224))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1917019499))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1667855465))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1699966049))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1869182051))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1869367150))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 7102818))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 327) (i32.const 638) (i32.const 4715) (i32.const 327) (i32.const 28) (local.get $cursor)))
  ;; MapLS
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1632436224))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 5459056))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 328) (i32.const 615) (i32.const 4644) (i32.const 328) (i32.const 8) (local.get $cursor)))
  ;; MapSL
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1632436224))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 5002096))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 329) (i32.const 617) (i32.const 4646) (i32.const 329) (i32.const 8) (local.get $cursor)))
  ;; MapViewOfFile
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1632436224))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1701402224))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1181110135))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 6646889))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 330) (i32.const 425) (i32.const 457) (i32.const 330) (i32.const 16) (local.get $cursor)))
  ;; MapViewOfFileEx
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1632436224))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1701402224))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1181110135))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1164274793))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 120))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 331) (i32.const 426) (i32.const 2608) (i32.const 331) (i32.const 20) (local.get $cursor)))
  ;; MoveFileA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1867317248))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1766221174))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 4285804))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 332) (i32.const 427) (i32.const 464) (i32.const 332) (i32.const 12) (local.get $cursor)))
  ;; MoveFileExA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1867317248))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1766221174))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 2017813868))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 65))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 333) (i32.const 428) (i32.const 465) (i32.const 333) (i32.const 16) (local.get $cursor)))
  ;; MoveFileExW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1867317248))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1766221174))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 2017813868))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 87))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 334) (i32.const 429) (i32.const 466) (i32.const 334) (i32.const 16) (local.get $cursor)))
  ;; MoveFileW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1867317248))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1766221174))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 5727596))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 335) (i32.const 430) (i32.const 467) (i32.const 335) (i32.const 12) (local.get $cursor)))
  ;; MulDiv
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1967980544))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1986610284))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 336) (i32.const 431) (i32.const 471) (i32.const 336) (i32.const 12) (local.get $cursor)))
  ;; MultiByteToWideChar
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1967980544))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1114207340))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1415935097))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1684625263))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1634222949))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 114))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 337) (i32.const 432) (i32.const 472) (i32.const 337) (i32.const 24) (local.get $cursor)))
  ;; OpenEventA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1884225536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1984261733))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1098149477))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 338) (i32.const 433) (i32.const 2480) (i32.const 338) (i32.const 16) (local.get $cursor)))
  ;; OpenEventW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1884225536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1984261733))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1467248229))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 339) (i32.const 658) (i32.const 5032) (i32.const 339) (i32.const 16) (local.get $cursor)))
  ;; OpenFile
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1884225536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1766223461))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 25964))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 340) (i32.const 434) (i32.const 481) (i32.const 340) (i32.const 12) (local.get $cursor)))
  ;; OpenFileMappingA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1884225536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1766223461))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1632462188))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1852403824))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 16743))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 341) (i32.const 435) (i32.const 2398) (i32.const 341) (i32.const 20) (local.get $cursor)))
  ;; OpenFileMappingW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1884225536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1766223461))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1632462188))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1852403824))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 22375))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 342) (i32.const 436) (i32.const 2399) (i32.const 342) (i32.const 20) (local.get $cursor)))
  ;; OpenMutexA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1884225536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1968008805))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1098409332))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 343) (i32.const 437) (i32.const 1240) (i32.const 343) (i32.const 16) (local.get $cursor)))
  ;; OpenMutexW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1884225536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1968008805))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1467508084))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 344) (i32.const 438) (i32.const 2968) (i32.const 344) (i32.const 16) (local.get $cursor)))
  ;; OpenProcess
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1884225536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1917873765))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1936024431))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 115))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 345) (i32.const 439) (i32.const 2606) (i32.const 345) (i32.const 16) (local.get $cursor)))
  ;; OpenProcessToken
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1884225536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1917873765))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1936024431))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1802458227))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 28261))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 346) (i32.const 440) (i32.const 2959) (i32.const 346) (i32.const 20) (local.get $cursor)))
  ;; OpenSemaphoreA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1884225536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1699966565))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1752195437))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1097167471))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 347) (i32.const 441) (i32.const 2337) (i32.const 347) (i32.const 20) (local.get $cursor)))
  ;; OpenSemaphoreW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1884225536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1699966565))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1752195437))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1466266223))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 348) (i32.const 659) (i32.const 5033) (i32.const 348) (i32.const 20) (local.get $cursor)))
  ;; OpenThreadToken
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1884225536))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1750363749))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1684104562))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1701539668))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 110))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 349) (i32.const 442) (i32.const 2958) (i32.const 349) (i32.const 20) (local.get $cursor)))
  ;; OutputDebugStringA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1968111616))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1953853556))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1969382724))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1920226151))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1097297513))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 350) (i32.const 443) (i32.const 483) (i32.const 350) (i32.const 24) (local.get $cursor)))
  ;; OutputDebugStringW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1968111616))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1953853556))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1969382724))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1920226151))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1466396265))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 351) (i32.const 444) (i32.const 484) (i32.const 351) (i32.const 24) (local.get $cursor)))
  ;; PeekConsoleInputA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699741696))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1866689381))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1819243374))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1886275941))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 4289653))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 352) (i32.const 445) (i32.const 489) (i32.const 352) (i32.const 20) (local.get $cursor)))
  ;; PeekConsoleInputW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699741696))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1866689381))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1819243374))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1886275941))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 5731445))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 353) (i32.const 446) (i32.const 3587) (i32.const 353) (i32.const 20) (local.get $cursor)))
  ;; PeekNamedPipe
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699741696))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1632529253))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1348756845))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 6647913))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 354) (i32.const 447) (i32.const 492) (i32.const 354) (i32.const 16) (local.get $cursor)))
  ;; PostQueuedCompletionStatus
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1867513856))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1968272499))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1684370789))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1886220099))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1769235820))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1951624815))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1937077345))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 355) (i32.const 448) (i32.const 3423) (i32.const 355) (i32.const 32) (local.get $cursor)))
  ;; PulseEvent
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1968177152))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1164276588))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1953391990))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 356) (i32.const 449) (i32.const 3168) (i32.const 356) (i32.const 16) (local.get $cursor)))
  ;; QT_Thunk
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1414594560))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1969771615))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 27502))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 357) (i32.const 585) (i32.const 4573) (i32.const 357) (i32.const 12) (local.get $cursor)))
  ;; QueryDosDeviceA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1968242688))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1148809829))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1698984815))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1701013878))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 65))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 358) (i32.const 450) (i32.const 3618) (i32.const 358) (i32.const 20) (local.get $cursor)))
  ;; QueryPerformanceCounter
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1968242688))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1350136421))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1868984933))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1851878770))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1866687843))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1702129269))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 114))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 359) (i32.const 451) (i32.const 507) (i32.const 359) (i32.const 28) (local.get $cursor)))
  ;; QueryPerformanceFrequency
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1968242688))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1350136421))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1868984933))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1851878770))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1917216099))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1702195557))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 7955310))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 360) (i32.const 452) (i32.const 508) (i32.const 360) (i32.const 28) (local.get $cursor)))
  ;; QueueUserAPC
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1968242688))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1432712549))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1098016115))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 17232))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 361) (i32.const 595) (i32.const 4164) (i32.const 361) (i32.const 16) (local.get $cursor)))
  ;; RaiseException
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1632763904))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1164276585))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1885692792))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1852795252))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 362) (i32.const 453) (i32.const 509) (i32.const 362) (i32.const 20) (local.get $cursor)))
  ;; ReadConsoleA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1866687585))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1819243374))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 16741))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 363) (i32.const 454) (i32.const 510) (i32.const 363) (i32.const 16) (local.get $cursor)))
  ;; ReadConsoleInputA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1866687585))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1819243374))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1886275941))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 4289653))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 364) (i32.const 455) (i32.const 511) (i32.const 364) (i32.const 20) (local.get $cursor)))
  ;; ReadConsoleInputW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1866687585))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1819243374))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1886275941))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 5731445))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 365) (i32.const 456) (i32.const 512) (i32.const 365) (i32.const 20) (local.get $cursor)))
  ;; ReadConsoleOutputA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1866687585))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1819243374))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1953845093))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1098151280))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 366) (i32.const 457) (i32.const 3069) (i32.const 366) (i32.const 24) (local.get $cursor)))
  ;; ReadConsoleOutputAttribute
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1866687585))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1819243374))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1953845093))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1098151280))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1769108596))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1702131042))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 367) (i32.const 458) (i32.const 513) (i32.const 367) (i32.const 32) (local.get $cursor)))
  ;; ReadConsoleOutputCharacterA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1866687585))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1819243374))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1953845093))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1131705712))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1634885992))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1919251555))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 65))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 368) (i32.const 459) (i32.const 3457) (i32.const 368) (i32.const 32) (local.get $cursor)))
  ;; ReadConsoleOutputCharacterW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1866687585))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1819243374))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1953845093))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1131705712))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1634885992))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1919251555))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 87))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 369) (i32.const 460) (i32.const 3458) (i32.const 369) (i32.const 32) (local.get $cursor)))
  ;; ReadConsoleOutputW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1866687585))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1819243374))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1953845093))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1467250032))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 370) (i32.const 461) (i32.const 514) (i32.const 370) (i32.const 24) (local.get $cursor)))
  ;; ReadConsoleW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1866687585))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1819243374))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 22373))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 371) (i32.const 462) (i32.const 515) (i32.const 371) (i32.const 16) (local.get $cursor)))
  ;; ReadFile
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1766220897))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 25964))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 372) (i32.const 463) (i32.const 516) (i32.const 372) (i32.const 12) (local.get $cursor)))
  ;; ReadFileEx
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1766220897))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 2017813868))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 373) (i32.const 464) (i32.const 3354) (i32.const 373) (i32.const 16) (local.get $cursor)))
  ;; ReadProcessMemory
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1917871201))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1936024431))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1835355507))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 7959151))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 374) (i32.const 465) (i32.const 3689) (i32.const 374) (i32.const 20) (local.get $cursor)))
  ;; RegCloseKey
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1869366119))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1699439987))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 121))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 375) (i32.const 466) (i32.const 521) (i32.const 375) (i32.const 16) (local.get $cursor)))
  ;; RegCreateKeyExA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1701987175))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1264940129))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 2017818981))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 65))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 376) (i32.const 467) (i32.const 523) (i32.const 376) (i32.const 20) (local.get $cursor)))
  ;; RegCreateKeyExW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1701987175))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1264940129))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 2017818981))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 87))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 377) (i32.const 468) (i32.const 524) (i32.const 377) (i32.const 20) (local.get $cursor)))
  ;; RegDeleteValueA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818575975))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1449489509))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1702194273))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 65))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 378) (i32.const 469) (i32.const 1503) (i32.const 378) (i32.const 20) (local.get $cursor)))
  ;; RegDeleteValueW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818575975))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1449489509))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1702194273))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 87))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 379) (i32.const 470) (i32.const 1504) (i32.const 379) (i32.const 20) (local.get $cursor)))
  ;; RegEnumKeyExA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1970160999))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 2036681581))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 4290629))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 380) (i32.const 471) (i32.const 3090) (i32.const 380) (i32.const 16) (local.get $cursor)))
  ;; RegEnumValueA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1970160999))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1818318445))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 4285813))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 381) (i32.const 472) (i32.const 2072) (i32.const 381) (i32.const 16) (local.get $cursor)))
  ;; RegEnumValueW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1970160999))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1818318445))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 5727605))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 382) (i32.const 473) (i32.const 2073) (i32.const 382) (i32.const 16) (local.get $cursor)))
  ;; RegFlushKey
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1970030183))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1699440755))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 121))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 383) (i32.const 474) (i32.const 2873) (i32.const 383) (i32.const 16) (local.get $cursor)))
  (local.get $cursor)
)

(func $kernel32_export_chunk_384 (param $base i32) (param $cursor i32) (result i32)
  ;; RegGetValueA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1952794471))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1970037078))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 16741))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 384) (i32.const 666) (i32.const 5054) (i32.const 384) (i32.const 16) (local.get $cursor)))
  ;; RegOpenKeyExA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1701859175))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 2036681582))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 4290629))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 385) (i32.const 475) (i32.const 528) (i32.const 385) (i32.const 16) (local.get $cursor)))
  ;; RegOpenKeyExW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1701859175))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 2036681582))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 5732421))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 386) (i32.const 476) (i32.const 529) (i32.const 386) (i32.const 16) (local.get $cursor)))
  ;; RegQueryInfoKeyA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702187367))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1850308978))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1699442534))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 16761))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 387) (i32.const 477) (i32.const 2074) (i32.const 387) (i32.const 20) (local.get $cursor)))
  ;; RegQueryInfoKeyW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702187367))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1850308978))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1699442534))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 22393))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 388) (i32.const 478) (i32.const 2075) (i32.const 388) (i32.const 20) (local.get $cursor)))
  ;; RegQueryValueExA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702187367))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1633057138))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1164277100))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 16760))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 389) (i32.const 479) (i32.const 532) (i32.const 389) (i32.const 20) (local.get $cursor)))
  ;; RegQueryValueExW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702187367))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1633057138))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1164277100))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 22392))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 390) (i32.const 480) (i32.const 533) (i32.const 390) (i32.const 20) (local.get $cursor)))
  ;; RegSetValueExA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1952797543))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1970037078))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1098401125))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 391) (i32.const 481) (i32.const 535) (i32.const 391) (i32.const 20) (local.get $cursor)))
  ;; RegSetValueExW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1952797543))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1970037078))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1467499877))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 392) (i32.const 482) (i32.const 536) (i32.const 392) (i32.const 20) (local.get $cursor)))
  ;; ReinitializeCriticalSection
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1953066601))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1768710505))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1917019514))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1667855465))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1699966049))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1869182051))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 110))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 393) (i32.const 483) (i32.const 547) (i32.const 393) (i32.const 32) (local.get $cursor)))
  ;; ReleaseMutex
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1935762796))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1953844581))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 30821))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 394) (i32.const 484) (i32.const 550) (i32.const 394) (i32.const 16) (local.get $cursor)))
  ;; ReleaseSemaphore
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1935762796))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1835357029))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1869115489))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 25970))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 395) (i32.const 485) (i32.const 551) (i32.const 395) (i32.const 20) (local.get $cursor)))
  ;; RemoveDirectoryA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702260589))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701996868))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1919906915))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 16761))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 396) (i32.const 486) (i32.const 552) (i32.const 396) (i32.const 20) (local.get $cursor)))
  ;; RemoveDirectoryW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702260589))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701996868))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1919906915))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 22393))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 397) (i32.const 487) (i32.const 553) (i32.const 397) (i32.const 20) (local.get $cursor)))
  ;; RemoveVectoredExceptionHandler
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702260589))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1952671062))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1684370031))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1701017669))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1869182064))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1851869294))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 1919249508))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 32))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 398) (i32.const 488) (i32.const 3001) (i32.const 398) (i32.const 36) (local.get $cursor)))
  ;; ResetEvent
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1165256051))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1953391990))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 399) (i32.const 489) (i32.const 556) (i32.const 399) (i32.const 16) (local.get $cursor)))
  ;; ResumeThread
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699872768))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1701672307))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701996628))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 25697))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 400) (i32.const 490) (i32.const 559) (i32.const 400) (i32.const 16) (local.get $cursor)))
  ;; RtlMoveMemory
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1951531008))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1987005804))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1835355493))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 7959151))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 401) (i32.const 491) (i32.const 562) (i32.const 401) (i32.const 16) (local.get $cursor)))
  ;; RtlUnwind
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1951531008))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 2003719532))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 6581865))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 402) (i32.const 492) (i32.const 563) (i32.const 402) (i32.const 12) (local.get $cursor)))
  ;; RtlZeroMemory
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1951531008))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1919244908))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1835355503))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 7959151))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 403) (i32.const 493) (i32.const 564) (i32.const 403) (i32.const 16) (local.get $cursor)))
  ;; SMapLS
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1297285120))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1397518433))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 404) (i32.const 618) (i32.const 4647) (i32.const 404) (i32.const 12) (local.get $cursor)))
  ;; SMapLS_IP_EBP_12
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1297285120))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1397518433))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1599097183))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1599095365))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 12849))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 405) (i32.const 622) (i32.const 4651) (i32.const 405) (i32.const 20) (local.get $cursor)))
  ;; SMapLS_IP_EBP_16
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1297285120))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1397518433))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1599097183))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1599095365))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 13873))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 406) (i32.const 624) (i32.const 4653) (i32.const 406) (i32.const 20) (local.get $cursor)))
  ;; SMapLS_IP_EBP_20
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1297285120))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1397518433))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1599097183))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1599095365))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 12338))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 407) (i32.const 626) (i32.const 4655) (i32.const 407) (i32.const 20) (local.get $cursor)))
  ;; SMapLS_IP_EBP_24
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1297285120))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1397518433))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1599097183))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1599095365))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 13362))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 408) (i32.const 628) (i32.const 4657) (i32.const 408) (i32.const 20) (local.get $cursor)))
  ;; SMapLS_IP_EBP_8
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1297285120))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1397518433))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1599097183))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1599095365))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 56))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 409) (i32.const 620) (i32.const 4649) (i32.const 409) (i32.const 20) (local.get $cursor)))
  ;; SUnMapLS
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1431502848))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1885425006))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 21324))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 410) (i32.const 619) (i32.const 4648) (i32.const 410) (i32.const 12) (local.get $cursor)))
  ;; SUnMapLS_IP_EBP_12
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1431502848))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1885425006))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1230984012))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1111842640))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 842096464))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 411) (i32.const 623) (i32.const 4652) (i32.const 411) (i32.const 24) (local.get $cursor)))
  ;; SUnMapLS_IP_EBP_16
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1431502848))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1885425006))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1230984012))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1111842640))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 909205328))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 412) (i32.const 625) (i32.const 4654) (i32.const 412) (i32.const 24) (local.get $cursor)))
  ;; SUnMapLS_IP_EBP_20
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1431502848))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1885425006))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1230984012))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1111842640))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 808607568))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 413) (i32.const 627) (i32.const 4656) (i32.const 413) (i32.const 24) (local.get $cursor)))
  ;; SUnMapLS_IP_EBP_24
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1431502848))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1885425006))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1230984012))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1111842640))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 875716432))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 414) (i32.const 629) (i32.const 4658) (i32.const 414) (i32.const 24) (local.get $cursor)))
  ;; SUnMapLS_IP_EBP_8
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1431502848))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1885425006))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1230984012))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1111842640))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 3694416))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 415) (i32.const 621) (i32.const 4650) (i32.const 415) (i32.const 20) (local.get $cursor)))
  ;; ScrollConsoleScreenBufferW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1666383872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1819045746))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1936617283))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1399155823))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1701147235))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1718960750))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1467114854))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 416) (i32.const 494) (i32.const 574) (i32.const 416) (i32.const 32) (local.get $cursor)))
  ;; SearchPathA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1751347809))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1752457552))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 65))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 417) (i32.const 495) (i32.const 915) (i32.const 417) (i32.const 16) (local.get $cursor)))
  ;; SearchPathW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1751347809))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1752457552))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 87))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 418) (i32.const 496) (i32.const 577) (i32.const 418) (i32.const 16) (local.get $cursor)))
  ;; SetConsoleActiveScreenBuffer
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1852785524))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701605235))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1769235265))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1666409846))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1852138866))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1717990722))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 29285))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 419) (i32.const 497) (i32.const 595) (i32.const 419) (i32.const 32) (local.get $cursor)))
  ;; SetConsoleCP
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1852785524))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701605235))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 20547))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 420) (i32.const 498) (i32.const 3584) (i32.const 420) (i32.const 16) (local.get $cursor)))
  ;; SetConsoleCtrlHandler
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1852785524))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701605235))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1819440195))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1684955464))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 7497068))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 421) (i32.const 499) (i32.const 596) (i32.const 421) (i32.const 24) (local.get $cursor)))
  ;; SetConsoleCursorInfo
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1852785524))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701605235))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1936880963))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1850307183))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 28518))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 422) (i32.const 500) (i32.const 597) (i32.const 422) (i32.const 24) (local.get $cursor)))
  ;; SetConsoleCursorPosition
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1852785524))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701605235))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1936880963))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1867543151))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1769236851))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 28271))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 423) (i32.const 501) (i32.const 598) (i32.const 423) (i32.const 28) (local.get $cursor)))
  ;; SetConsoleMode
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1852785524))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701605235))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1701080909))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 424) (i32.const 502) (i32.const 599) (i32.const 424) (i32.const 20) (local.get $cursor)))
  ;; SetConsoleOutputCP
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1852785524))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701605235))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1886680399))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1346598005))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 425) (i32.const 503) (i32.const 3585) (i32.const 425) (i32.const 24) (local.get $cursor)))
  ;; SetConsoleScreenBufferSize
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1852785524))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701605235))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1701995347))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1967287909))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1919247974))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1702521171))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 426) (i32.const 504) (i32.const 600) (i32.const 426) (i32.const 32) (local.get $cursor)))
  ;; SetConsoleTextAttribute
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1852785524))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701605235))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1954047316))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1920234561))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1953849961))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 427) (i32.const 505) (i32.const 3586) (i32.const 427) (i32.const 28) (local.get $cursor)))
  ;; SetConsoleTitleA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1852785524))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701605235))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1819568468))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 16741))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 428) (i32.const 506) (i32.const 2950) (i32.const 428) (i32.const 20) (local.get $cursor)))
  ;; SetConsoleTitleW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1852785524))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701605235))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1819568468))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 22373))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 429) (i32.const 507) (i32.const 601) (i32.const 429) (i32.const 20) (local.get $cursor)))
  ;; SetConsoleWindowInfo
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1852785524))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701605235))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1684957527))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1850308463))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 28518))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 430) (i32.const 508) (i32.const 602) (i32.const 430) (i32.const 24) (local.get $cursor)))
  ;; SetCurrentDirectoryA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1920287604))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1953391986))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1701996868))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1919906915))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 16761))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 431) (i32.const 509) (i32.const 603) (i32.const 431) (i32.const 24) (local.get $cursor)))
  ;; SetCurrentDirectoryW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1920287604))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1953391986))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1701996868))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1919906915))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 22393))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 432) (i32.const 510) (i32.const 604) (i32.const 432) (i32.const 24) (local.get $cursor)))
  ;; SetEndOfFile
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1684948340))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1766221391))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 25964))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 433) (i32.const 511) (i32.const 613) (i32.const 433) (i32.const 16) (local.get $cursor)))
  ;; SetEnvironmentVariableA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1986938228))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1852797545))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1953391981))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1769103702))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1701601889))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 65))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 434) (i32.const 512) (i32.const 614) (i32.const 434) (i32.const 28) (local.get $cursor)))
  ;; SetEnvironmentVariableW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1986938228))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1852797545))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1953391981))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1769103702))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1701601889))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 87))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 435) (i32.const 513) (i32.const 615) (i32.const 435) (i32.const 28) (local.get $cursor)))
  ;; SetErrorMode
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1920091508))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1867346543))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 25956))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 436) (i32.const 514) (i32.const 616) (i32.const 436) (i32.const 16) (local.get $cursor)))
  ;; SetEvent
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702249844))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 29806))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 437) (i32.const 515) (i32.const 617) (i32.const 437) (i32.const 12) (local.get $cursor)))
  ;; SetFileApisToANSI
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818838644))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1768964453))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1097815155))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 4805454))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 438) (i32.const 516) (i32.const 3067) (i32.const 438) (i32.const 20) (local.get $cursor)))
  ;; SetFileApisToOEM
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818838644))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1768964453))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1332696179))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 19781))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 439) (i32.const 517) (i32.const 3066) (i32.const 439) (i32.const 20) (local.get $cursor)))
  ;; SetFileAttributesA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818838644))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1953775973))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1969383794))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1098081652))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 440) (i32.const 518) (i32.const 618) (i32.const 440) (i32.const 24) (local.get $cursor)))
  ;; SetFileAttributesW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818838644))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1953775973))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1969383794))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1467180404))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 441) (i32.const 519) (i32.const 619) (i32.const 441) (i32.const 24) (local.get $cursor)))
  ;; SetFilePointer
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818838644))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1768902757))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1919251566))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 442) (i32.const 520) (i32.const 620) (i32.const 442) (i32.const 20) (local.get $cursor)))
  ;; SetFilePointerEx
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818838644))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1768902757))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1919251566))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 30789))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 443) (i32.const 649) (i32.const 4997) (i32.const 443) (i32.const 20) (local.get $cursor)))
  ;; SetFileTime
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1818838644))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1835619429))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 444) (i32.const 521) (i32.const 621) (i32.const 444) (i32.const 16) (local.get $cursor)))
  ;; SetHandleCount
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1851869300))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1130720356))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1953396079))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 445) (i32.const 522) (i32.const 624) (i32.const 445) (i32.const 20) (local.get $cursor)))
  ;; SetHandleInformation
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1851869300))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1231383652))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1919903342))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1769234797))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 28271))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 446) (i32.const 661) (i32.const 5035) (i32.const 446) (i32.const 24) (local.get $cursor)))
  ;; SetLastError
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1935756404))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1920091508))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 29295))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 447) (i32.const 523) (i32.const 625) (i32.const 447) (i32.const 16) (local.get $cursor)))
  (local.get $cursor)
)

(func $kernel32_export_chunk_448 (param $base i32) (param $cursor i32) (result i32)
  ;; SetLocalTime
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1668238452))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1767140449))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 25965))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 448) (i32.const 593) (i32.const 627) (i32.const 448) (i32.const 16) (local.get $cursor)))
  ;; SetLocaleInfoA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1668238452))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1231383649))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1097819758))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 449) (i32.const 524) (i32.const 1225) (i32.const 449) (i32.const 20) (local.get $cursor)))
  ;; SetPriorityClass
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1769099380))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1953067631))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1634485113))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 29555))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 450) (i32.const 525) (i32.const 937) (i32.const 450) (i32.const 20) (local.get $cursor)))
  ;; SetProcessShutdownParameters
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1869762676))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1936942435))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1953851475))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1853321060))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1634885968))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1702126957))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 29554))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 451) (i32.const 526) (i32.const 2408) (i32.const 451) (i32.const 32) (local.get $cursor)))
  ;; SetProcessWorkingSetSize
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1869762676))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1936942435))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1802661719))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1399287401))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1767076965))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 25978))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 452) (i32.const 527) (i32.const 2349) (i32.const 452) (i32.const 28) (local.get $cursor)))
  ;; SetStdHandle
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1685345140))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1684955464))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 25964))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 453) (i32.const 528) (i32.const 646) (i32.const 453) (i32.const 16) (local.get $cursor)))
  ;; SetThreadAffinityMask
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1919439988))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1097097573))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1852401254))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1299805289))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 7041889))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 454) (i32.const 529) (i32.const 956) (i32.const 454) (i32.const 24) (local.get $cursor)))
  ;; SetThreadLocale
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1919439988))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1281646949))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1818321775))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 455) (i32.const 530) (i32.const 1272) (i32.const 455) (i32.const 20) (local.get $cursor)))
  ;; SetThreadPriority
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1919439988))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1348755813))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1919904114))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 7959657))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 456) (i32.const 531) (i32.const 653) (i32.const 456) (i32.const 20) (local.get $cursor)))
  ;; SetThreadToken
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1919439988))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1415864677))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1852140399))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 457) (i32.const 532) (i32.const 3690) (i32.const 457) (i32.const 20) (local.get $cursor)))
  ;; SetUnhandledExceptionFilter
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1752061300))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1818521185))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 2017813605))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1953523043))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1181642601))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1702128745))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 114))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 458) (i32.const 533) (i32.const 655) (i32.const 458) (i32.const 32) (local.get $cursor)))
  ;; SetVolumeLabelA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1819235956))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1281715573))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1818583649))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 65))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 459) (i32.const 534) (i32.const 3635) (i32.const 459) (i32.const 20) (local.get $cursor)))
  ;; SetWaitableTimer
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699938304))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1767987060))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1818386804))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1835619429))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 29285))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 460) (i32.const 642) (i32.const 4840) (i32.const 460) (i32.const 20) (local.get $cursor)))
  ;; SizeofResource
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1767047168))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1718576506))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1869833554))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1701016181))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 461) (i32.const 535) (i32.const 677) (i32.const 461) (i32.const 20) (local.get $cursor)))
  ;; Sleep
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1817378816))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 7365989))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 462) (i32.const 536) (i32.const 678) (i32.const 462) (i32.const 8) (local.get $cursor)))
  ;; SleepEx
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1817378816))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1164993893))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 120))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 463) (i32.const 537) (i32.const 3166) (i32.const 463) (i32.const 12) (local.get $cursor)))
  ;; SuspendThread
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1968373760))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1852141683))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1919439972))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 6578533))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 464) (i32.const 538) (i32.const 688) (i32.const 464) (i32.const 16) (local.get $cursor)))
  ;; SystemTimeToFileTime
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 2035482624))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1835365491))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701669204))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1766223700))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1767138668))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 25965))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 465) (i32.const 539) (i32.const 691) (i32.const 465) (i32.const 24) (local.get $cursor)))
  ;; TerminateProcess
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1700003840))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1852403058))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1348826209))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1701015410))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 29555))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 466) (i32.const 540) (i32.const 694) (i32.const 466) (i32.const 20) (local.get $cursor)))
  ;; TerminateThread
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1700003840))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1852403058))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1415935073))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1634038376))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 100))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 467) (i32.const 541) (i32.const 3094) (i32.const 467) (i32.const 20) (local.get $cursor)))
  ;; Thread32First
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1750335488))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1684104562))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1766208051))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 7631730))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 468) (i32.const 589) (i32.const 4579) (i32.const 468) (i32.const 16) (local.get $cursor)))
  ;; Thread32Next
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1750335488))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1684104562))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1699623475))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 29816))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 469) (i32.const 590) (i32.const 4580) (i32.const 469) (i32.const 16) (local.get $cursor)))
  ;; ThunkConnect32
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1750335488))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1131114101))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701736047))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 842232931))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 470) (i32.const 542) (i32.const 697) (i32.const 470) (i32.const 20) (local.get $cursor)))
  ;; TlsAlloc
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1817444352))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1819033971))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 25455))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 471) (i32.const 548) (i32.const 698) (i32.const 471) (i32.const 12) (local.get $cursor)))
  ;; TlsFree
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1817444352))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1701987955))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 472) (i32.const 549) (i32.const 699) (i32.const 472) (i32.const 12) (local.get $cursor)))
  ;; TlsGetValue
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1817444352))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1952794483))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1970037078))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 473) (i32.const 550) (i32.const 700) (i32.const 473) (i32.const 16) (local.get $cursor)))
  ;; TlsSetValue
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1817444352))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1952797555))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1970037078))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 474) (i32.const 551) (i32.const 701) (i32.const 474) (i32.const 16) (local.get $cursor)))
  ;; TryEnterCriticalSection
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1918107648))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1953383801))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1917022821))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1667855465))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1699966049))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1869182051))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 110))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 475) (i32.const 552) (i32.const 3002) (i32.const 475) (i32.const 28) (local.get $cursor)))
  ;; UnMapLS
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1851064320))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1282433357))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 83))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 476) (i32.const 616) (i32.const 4645) (i32.const 476) (i32.const 12) (local.get $cursor)))
  ;; UnhandledExceptionFilter
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1851064320))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1684955496))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1164207468))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1885692792))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1852795252))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1953261894))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 29285))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 477) (i32.const 553) (i32.const 708) (i32.const 477) (i32.const 28) (local.get $cursor)))
  ;; UnlockFile
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1851064320))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1801678700))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701603654))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 478) (i32.const 592) (i32.const 711) (i32.const 478) (i32.const 16) (local.get $cursor)))
  ;; UnmapViewOfFile
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1851064320))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1450205549))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1333224809))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1818838630))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 479) (i32.const 554) (i32.const 712) (i32.const 479) (i32.const 20) (local.get $cursor)))
  ;; VerLanguageNameA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1700134912))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1851870322))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1734440295))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1835093605))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 16741))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 480) (i32.const 555) (i32.const 4478) (i32.const 480) (i32.const 20) (local.get $cursor)))
  ;; VerLanguageNameW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1700134912))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1851870322))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1734440295))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1835093605))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 22373))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 481) (i32.const 556) (i32.const 4479) (i32.const 481) (i32.const 20) (local.get $cursor)))
  ;; VerSetConditionMask
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1700134912))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1952797554))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1684959043))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1869182057))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1935756654))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 107))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 482) (i32.const 645) (i32.const 4991) (i32.const 482) (i32.const 24) (local.get $cursor)))
  ;; VerifyVersionInfoW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1700134912))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 2036754802))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1936876886))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1231974249))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1466918510))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 483) (i32.const 646) (i32.const 4993) (i32.const 483) (i32.const 24) (local.get $cursor)))
  ;; VirtualAlloc
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1767243776))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1635087474))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1819033964))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 25455))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 484) (i32.const 557) (i32.const 719) (i32.const 484) (i32.const 16) (local.get $cursor)))
  ;; VirtualFree
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1767243776))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1635087474))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701987948))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 485) (i32.const 558) (i32.const 720) (i32.const 485) (i32.const 16) (local.get $cursor)))
  ;; VirtualLock
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1767243776))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1635087474))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1668238444))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 107))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 486) (i32.const 559) (i32.const 3215) (i32.const 486) (i32.const 16) (local.get $cursor)))
  ;; VirtualProtect
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1767243776))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1635087474))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1869762668))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1952671092))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 487) (i32.const 560) (i32.const 721) (i32.const 487) (i32.const 20) (local.get $cursor)))
  ;; VirtualQuery
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1767243776))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1635087474))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1702187372))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 31090))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 488) (i32.const 561) (i32.const 1507) (i32.const 488) (i32.const 16) (local.get $cursor)))
  ;; VirtualQueryEx
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1767243776))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1635087474))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1702187372))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 2017818994))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 489) (i32.const 562) (i32.const 3032) (i32.const 489) (i32.const 20) (local.get $cursor)))
  ;; VirtualUnlock
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1767243776))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1635087474))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1819170156))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 7037807))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 490) (i32.const 563) (i32.const 3216) (i32.const 490) (i32.const 16) (local.get $cursor)))
  ;; WaitForMultipleObjects
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1633091584))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1866888297))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1819626866))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1819306356))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1784827749))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1937007461))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 491) (i32.const 564) (i32.const 722) (i32.const 491) (i32.const 28) (local.get $cursor)))
  ;; WaitForMultipleObjectsEx
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1633091584))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1866888297))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1819626866))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1819306356))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1784827749))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1937007461))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 30789))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 492) (i32.const 565) (i32.const 3740) (i32.const 492) (i32.const 28) (local.get $cursor)))
  ;; WaitForSingleObject
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1633091584))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1866888297))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1852396402))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1332046951))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1667590754))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 116))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 493) (i32.const 566) (i32.const 723) (i32.const 493) (i32.const 24) (local.get $cursor)))
  ;; WaitForSingleObjectEx
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1633091584))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1866888297))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1852396402))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1332046951))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1667590754))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 7882100))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 494) (i32.const 567) (i32.const 3113) (i32.const 494) (i32.const 24) (local.get $cursor)))
  ;; WideCharToMultiByte
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1767309312))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1749247332))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1867805281))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1953264973))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1954103913))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 495) (i32.const 568) (i32.const 725) (i32.const 495) (i32.const 24) (local.get $cursor)))
  ;; WinExec
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1767309312))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1702380910))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 99))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 496) (i32.const 569) (i32.const 1518) (i32.const 496) (i32.const 12) (local.get $cursor)))
  ;; WriteConsoleA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1918304256))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1130722409))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1869835887))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 4285804))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 497) (i32.const 570) (i32.const 731) (i32.const 497) (i32.const 16) (local.get $cursor)))
  ;; WriteConsoleInputA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1918304256))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1130722409))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1869835887))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1850303852))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1098151280))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 498) (i32.const 571) (i32.const 3588) (i32.const 498) (i32.const 24) (local.get $cursor)))
  ;; WriteConsoleInputW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1918304256))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1130722409))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1869835887))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1850303852))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1467250032))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 499) (i32.const 572) (i32.const 732) (i32.const 499) (i32.const 24) (local.get $cursor)))
  ;; WriteConsoleOutputA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1918304256))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1130722409))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1869835887))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1968137580))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1953853556))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 65))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 500) (i32.const 573) (i32.const 2951) (i32.const 500) (i32.const 24) (local.get $cursor)))
  ;; WriteConsoleOutputAttribute
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1918304256))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1130722409))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1869835887))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1968137580))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1953853556))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1920234561))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1953849961))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 501) (i32.const 574) (i32.const 733) (i32.const 501) (i32.const 32) (local.get $cursor)))
  ;; WriteConsoleOutputCharacterA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1918304256))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1130722409))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1869835887))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1968137580))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1953853556))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1918986307))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1702126433))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 16754))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 502) (i32.const 575) (i32.const 734) (i32.const 502) (i32.const 32) (local.get $cursor)))
  ;; WriteConsoleOutputW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1918304256))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1130722409))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1869835887))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1968137580))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1953853556))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 87))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 503) (i32.const 576) (i32.const 735) (i32.const 503) (i32.const 24) (local.get $cursor)))
  ;; WriteConsoleW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1918304256))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1130722409))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1869835887))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 5727596))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 504) (i32.const 577) (i32.const 736) (i32.const 504) (i32.const 16) (local.get $cursor)))
  ;; WriteFile
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1918304256))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1181054057))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 6646889))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 505) (i32.const 578) (i32.const 737) (i32.const 505) (i32.const 12) (local.get $cursor)))
  ;; WritePrivateProfileSectionA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1918304256))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1348826217))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1635150194))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1917871476))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1818846831))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1667584869))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1852795252))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 65))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 506) (i32.const 579) (i32.const 3392) (i32.const 506) (i32.const 32) (local.get $cursor)))
  ;; WritePrivateProfileSectionW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1918304256))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1348826217))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1635150194))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1917871476))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1818846831))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1667584869))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1852795252))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 87))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 507) (i32.const 580) (i32.const 3393) (i32.const 507) (i32.const 32) (local.get $cursor)))
  ;; WritePrivateProfileStringA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1918304256))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1348826217))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1635150194))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1917871476))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1818846831))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1920226149))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1097297513))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 508) (i32.const 581) (i32.const 739) (i32.const 508) (i32.const 32) (local.get $cursor)))
  ;; WritePrivateProfileStringW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1918304256))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1348826217))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1635150194))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1917871476))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1818846831))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1920226149))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1466396265))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 509) (i32.const 582) (i32.const 740) (i32.const 509) (i32.const 32) (local.get $cursor)))
  ;; WritePrivateProfileStructA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1918304256))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1348826217))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1635150194))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1917871476))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1818846831))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1920226149))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1098146677))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 510) (i32.const 663) (i32.const 5041) (i32.const 510) (i32.const 32) (local.get $cursor)))
  ;; WritePrivateProfileStructW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1918304256))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1348826217))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1635150194))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1917871476))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1818846831))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 1920226149))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 24))) (i32.const 1467245429))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 28))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 511) (i32.const 664) (i32.const 5042) (i32.const 511) (i32.const 32) (local.get $cursor)))
  (local.get $cursor)
)

(func $kernel32_export_chunk_512 (param $base i32) (param $cursor i32) (result i32)
  ;; WriteProcessMemory
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1918304256))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1348826217))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1701015410))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1699574643))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 2037542765))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 512) (i32.const 583) (i32.const 4485) (i32.const 512) (i32.const 24) (local.get $cursor)))
  ;; WriteProfileStringA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1918304256))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1348826217))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1768320882))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1951622508))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1735289202))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 65))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 513) (i32.const 584) (i32.const 741) (i32.const 513) (i32.const 24) (local.get $cursor)))
  ;; WriteProfileStringW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1918304256))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1348826217))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1768320882))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1951622508))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 1735289202))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 87))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 514) (i32.const 657) (i32.const 5029) (i32.const 514) (i32.const 24) (local.get $cursor)))
  ;; _hread
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1751056384))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1684104562))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 515) (i32.const 128) (i32.const 938) (i32.const 515) (i32.const 12) (local.get $cursor)))
  ;; _hwrite
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1751056384))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1953067639))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 516) (i32.const 129) (i32.const 4093) (i32.const 516) (i32.const 12) (local.get $cursor)))
  ;; _lclose
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1818165248))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1936682083))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 517) (i32.const 130) (i32.const 764) (i32.const 517) (i32.const 12) (local.get $cursor)))
  ;; _lcreat
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1818165248))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1634038371))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 116))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 518) (i32.const 131) (i32.const 765) (i32.const 518) (i32.const 12) (local.get $cursor)))
  ;; _llseek
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1818165248))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1701147500))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 107))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 519) (i32.const 132) (i32.const 766) (i32.const 519) (i32.const 12) (local.get $cursor)))
  ;; _lopen
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1818165248))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1852141679))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 520) (i32.const 133) (i32.const 767) (i32.const 520) (i32.const 12) (local.get $cursor)))
  ;; _lread
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1818165248))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1684104562))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 521) (i32.const 134) (i32.const 768) (i32.const 521) (i32.const 12) (local.get $cursor)))
  ;; _lwrite
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1818165248))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1953067639))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 522) (i32.const 135) (i32.const 769) (i32.const 522) (i32.const 12) (local.get $cursor)))
  ;; lstrcatA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1936457728))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1633907316))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 16756))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 523) (i32.const 406) (i32.const 788) (i32.const 523) (i32.const 12) (local.get $cursor)))
  ;; lstrcatW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1936457728))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1633907316))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 22388))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 524) (i32.const 407) (i32.const 789) (i32.const 524) (i32.const 12) (local.get $cursor)))
  ;; lstrcmpA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1936457728))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1835233908))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 16752))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 525) (i32.const 408) (i32.const 790) (i32.const 525) (i32.const 12) (local.get $cursor)))
  ;; lstrcmpW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1936457728))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1835233908))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 22384))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 526) (i32.const 411) (i32.const 791) (i32.const 526) (i32.const 12) (local.get $cursor)))
  ;; lstrcmpiA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1936457728))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1835233908))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 4286832))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 527) (i32.const 409) (i32.const 792) (i32.const 527) (i32.const 12) (local.get $cursor)))
  ;; lstrcmpiW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1936457728))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1835233908))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 5728624))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 528) (i32.const 410) (i32.const 793) (i32.const 528) (i32.const 12) (local.get $cursor)))
  ;; lstrcpyA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1936457728))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1885565556))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 16761))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 529) (i32.const 412) (i32.const 794) (i32.const 529) (i32.const 12) (local.get $cursor)))
  ;; lstrcpyW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1936457728))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1885565556))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 22393))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 530) (i32.const 415) (i32.const 795) (i32.const 530) (i32.const 12) (local.get $cursor)))
  ;; lstrcpynA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1936457728))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1885565556))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 4288121))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 531) (i32.const 413) (i32.const 796) (i32.const 531) (i32.const 12) (local.get $cursor)))
  ;; lstrcpynW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1936457728))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1885565556))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 5729913))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 532) (i32.const 414) (i32.const 797) (i32.const 532) (i32.const 12) (local.get $cursor)))
  ;; lstrlen
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1936457728))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1701606004))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 110))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 533) (i32.const 416) (i32.const 3312) (i32.const 533) (i32.const 12) (local.get $cursor)))
  ;; lstrlenA
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1936457728))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1701606004))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 16750))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 534) (i32.const 417) (i32.const 798) (i32.const 534) (i32.const 12) (local.get $cursor)))
  ;; lstrlenW
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1936457728))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1701606004))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 22382))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 535) (i32.const 418) (i32.const 799) (i32.const 535) (i32.const 12) (local.get $cursor)))
  ;; timeBeginPeriod
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1769209856))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1698850157))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1349413223))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1869181541))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 100))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 536) (i32.const 543) (i32.const 971) (i32.const 536) (i32.const 20) (local.get $cursor)))
  ;; timeEndPeriod
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1769209856))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1850041709))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1919242340))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 6582121))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 537) (i32.const 544) (i32.const 972) (i32.const 537) (i32.const 16) (local.get $cursor)))
  ;; timeGetDevCaps
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1769209856))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1699177837))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1986348148))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1936744771))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 538) (i32.const 545) (i32.const 1223) (i32.const 538) (i32.const 20) (local.get $cursor)))
  ;; timeGetSystemTime
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1769209856))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1699177837))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1937331060))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1416455540))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 6647145))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 539) (i32.const 546) (i32.const 4185) (i32.const 539) (i32.const 20) (local.get $cursor)))
  ;; timeGetTime
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1769209856))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1699177837))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1835619444))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 101))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 540) (i32.const 547) (i32.const 826) (i32.const 540) (i32.const 16) (local.get $cursor)))
  ;; LoadLibrary16
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1867251712))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1766614113))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1918988898))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 3551609))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 541) (i32.const 35) (i32.const 4570) (i32.const -1) (i32.const 16) (local.get $cursor)))
  ;; FreeLibrary16
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1917190144))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1766614373))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1918988898))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 3551609))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 542) (i32.const 36) (i32.const 4571) (i32.const -1) (i32.const 16) (local.get $cursor)))
  ;; GetProcAddress16
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1699151872))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1869762676))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1684291939))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1936942450))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 13873))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 543) (i32.const 37) (i32.const 4572) (i32.const -1) (i32.const 20) (local.get $cursor)))
  ;; KERNEL32_Ordinal99
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 0))) (i32.const 1162543104))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 4))) (i32.const 1279610450))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 8))) (i32.const 1331638835))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 12))) (i32.const 1852400754))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 16))) (i32.const 960064609))
  (call $gs32 (i32.add (local.get $base) (i32.add (local.get $cursor) (i32.const 20))) (i32.const 0))
  (local.set $cursor (call $kernel32_emit_export (local.get $base) (i32.const 544) (i32.const 99) (i32.const 2600) (i32.const -1) (i32.const 24) (local.get $cursor)))
  (local.get $cursor)
)
;; END GENERATED KERNEL32 EXPORTS
;; END KERNEL32 IMAGE
