  ;; Wide-character KERNEL/USER adapters. Keep the public W entry points on
  ;; the mature ANSI implementations while preserving UTF-16 message payloads.

  ;; 283: GetModuleHandleW(lpModuleName) — the A lookup, over a narrowed name.
  ;; It used to run its own search ($find_dll_by_wname, now gone) that compared
  ;; the name exactly and knew nothing of the ole32 rule, so the same module
  ;; resolved under one spelling and came back NULL under the other.
  (func $handle_GetModuleHandleW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $len i32) (local $ansi i32)
    (if (local.get $arg0)
      (then
        (local.set $len (i32.add (call $guest_wcslen (local.get $arg0)) (i32.const 1)))
        (local.set $ansi (call $heap_alloc (local.get $len)))
        (if (i32.eqz (local.get $ansi))
          (then (i32.store offset=0 (global.get $reg_base) (i32.const 0))
                (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
                (return)))
        (drop (call $wide_to_ansi (local.get $arg0) (local.get $ansi) (local.get $len)))))
    (call $handle_GetModuleHandleA (local.get $ansi) (local.get $arg1) (local.get $arg2)
      (local.get $arg3) (local.get $arg4) (local.get $name_ptr))
    (if (local.get $ansi) (then (call $heap_free (local.get $ansi))))
  )

  ;; 284: GetModuleFileNameW — write L"C:\<exe_name>\0" as wide string
  (func $handle_GetModuleFileNameW_locked (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $idx i32) (local $path_g i32)
    (if (call $kernel32_is_module (local.get $arg0))
      (then
        (i32.store (global.get $reg_base) (call $kernel32_file_name (local.get $arg1) (local.get $arg2) (i32.const 1)))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
        (return)))
    (local.set $idx (call $static_sys_dll_from_handle (local.get $arg0)))
    (if (local.get $idx)
      (then
        (i32.store offset=0 (global.get $reg_base) (call $static_sys_dll_file_name
          (i32.sub (local.get $idx) (i32.const 1))
          (local.get $arg1) (local.get $arg2) (i32.const 1)))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))) (return)))
    (local.set $idx (i32.const 0))
    (block $not_loaded (loop $scan_loaded
      (br_if $not_loaded (i32.ge_u (local.get $idx) (i32.atomic.load (global.get $DLL_SHARED))))
      (if (i32.eq (local.get $arg0)
            (i32.load (i32.add (global.get $DLL_TABLE)
              (i32.mul (local.get $idx) (i32.const 32)))))
        (then
          (local.set $path_g (i32.load (i32.add (global.get $DLL_PATH_TABLE)
            (i32.shl (local.get $idx) (i32.const 2)))))
          (if (local.get $path_g)
            (then
              (i32.store offset=0 (global.get $reg_base) (call $loaded_module_file_name
                (local.get $path_g) (local.get $arg1) (local.get $arg2) (i32.const 1)))
              (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
              (return)))))
      (local.set $idx (i32.add (local.get $idx) (i32.const 1)))
      (br $scan_loaded)))
    ;; A retired/unknown nonzero handle must not alias the executable.
    (if (i32.and (i32.ne (local.get $arg0) (i32.const 0))
          (i32.ne (local.get $arg0) (global.get $image_base)))
      (then
        (global.set $last_error (i32.const 6))
        (i32.store (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
        (return)))
    (i32.store offset=0 (global.get $reg_base) (call $module_file_name (local.get $arg1) (local.get $arg2) (i32.const 1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))) (return)
  )

  ;; 285: GetCommandLineW
  (func $handle_GetCommandLineW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (i32.eqz (global.get $msvcrt_wcmdln_ptr))
      (then (call $store_fake_wcmdline)))
    (i32.store offset=0 (global.get $reg_base) (global.get $msvcrt_wcmdln_ptr))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 4))) (return)
  )

  ;; 286: CreateWindowExW — convert ASCII-compatible wide strings and reuse
  ;; the mature A path. This keeps Unicode callers on the same CBT hook,
  ;; WM_CREATE, menu, owner/parent, control-class, and show/paint machinery as
  ;; ANSI callers. Class table keys are byte-string hashes, so RegisterClassW
  ;; and CreateWindowExA-style lookup share the same slots after conversion.
  ;; While the A core runs, these preserve the caller-owned UTF-16 pointers for
  ;; CREATESTRUCTW. They are per-WASM-instance and cleared before returning.
  (global $createwnd_wide_name (mut i32) (i32.const 0))
  (global $createwnd_wide_class (mut i32) (i32.const 0))
  (func $handle_CreateWindowExW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $class_a i32) (local $title_a i32)
    (local.set $class_a (local.get $arg1))
    (if (i32.ge_u (local.get $arg1) (i32.const 0x10000))
      (then
        (local.set $class_a (call $heap_alloc (i32.const 256)))
        (if (local.get $class_a)
          (then
            (drop (call $wide_to_ansi (local.get $arg1) (local.get $class_a) (i32.const 256)))))))
    (local.set $title_a (local.get $arg2))
    (if (i32.ge_u (local.get $arg2) (i32.const 0x10000))
      (then
        (local.set $title_a (call $heap_alloc (i32.const 512)))
        (if (local.get $title_a)
          (then
            (drop (call $wide_to_ansi (local.get $arg2) (local.get $title_a) (i32.const 512)))))))
    (global.set $createwnd_wide_name (local.get $arg2))
    (global.set $createwnd_wide_class (local.get $arg1))
    (call $handle_CreateWindowExA
      (local.get $arg0)
      (local.get $class_a)
      (local.get $title_a)
      (local.get $arg3)
      (local.get $arg4)
      (local.get $name_ptr))
    (global.set $createwnd_wide_name (i32.const 0))
    (global.set $createwnd_wide_class (i32.const 0))
    ;; Free in reverse allocation order so the first-fit free list can reuse
    ;; both differently-sized blocks on the next call without fragmentation.
    (if (i32.and (i32.ne (local.get $title_a) (i32.const 0))
                 (i32.ne (local.get $title_a) (local.get $arg2)))
      (then (call $heap_free (local.get $title_a))))
    (if (i32.and (i32.ne (local.get $class_a) (i32.const 0))
                 (i32.ne (local.get $class_a) (local.get $arg1)))
      (then (call $heap_free (local.get $class_a))))
    (return)
  )

  ;; 287: RegisterClassW
  (func $handle_RegisterClassW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    ;; RegisterClassW — same layout as RegisterClassA, just Unicode strings
    (local $tmp i32) (local $class_name_wa i32) (local $slot i32) (local $dst i32)
    (local.set $tmp (call $gl32 (i32.add (local.get $arg0) (i32.const 4))))
    (local.set $class_name_wa (call $class_wide_name_key (call $gl32 (i32.add (local.get $arg0) (i32.const 36)))))
    (i32.store offset=0 (global.get $reg_base) (call $class_table_register_encoded
      (local.get $class_name_wa) (call $g2w (local.get $arg0)) (i32.const 1)))
    (if (i32.and (i32.eqz (global.get $wndproc_addr))
      (i32.and (i32.ge_u (local.get $tmp) (global.get $image_base))
               (i32.lt_u (local.get $tmp) (i32.add (global.get $image_base) (global.get $exe_size_of_image)))))
    (then
      (global.set $wndproc_addr (local.get $tmp))
      (global.set $wndclass_style (call $gl32 (local.get $arg0)))
      (global.set $wndclass_bg_brush (call $gl32 (i32.add (local.get $arg0) (i32.const 28)))))
    (else (if (i32.and
      (i32.and (i32.eqz (global.get $wndproc_addr2))
               (i32.ne (local.get $tmp) (global.get $wndproc_addr)))
      (i32.and (i32.ge_u (local.get $tmp) (global.get $image_base))
               (i32.lt_u (local.get $tmp) (i32.add (global.get $image_base) (global.get $exe_size_of_image)))))
    (then (global.set $wndproc_addr2 (local.get $tmp))))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; 288: RegisterClassExW
  (func $handle_RegisterClassExW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $tmp i32) (local $class_name_wa i32) (local $slot i32) (local $dst i32) (local $src i32)
    ;; WNDCLASSEXW: cbSize(+0) style(+4) lpfnWndProc(+8) ... lpszClassName(+40)
    (local.set $tmp (call $gl32 (i32.add (local.get $arg0) (i32.const 8))))
    (local.set $class_name_wa (call $class_wide_name_key (call $gl32 (i32.add (local.get $arg0) (i32.const 40)))))
    (local.set $src (call $guest_span_in (i32.add (local.get $arg0) (i32.const 4)) (i32.const 40)))
    (i32.store offset=0 (global.get $reg_base) (call $class_table_register_icons
      (local.get $class_name_wa) (local.get $src) (i32.const 1)
      (call $gl32 (i32.add (local.get $arg0) (i32.const 44)))))
    (call $guest_span_release (local.get $src) (i32.const 40))
    (if (i32.and (i32.eqz (global.get $wndproc_addr))
      (i32.and (i32.ge_u (local.get $tmp) (global.get $image_base))
               (i32.lt_u (local.get $tmp) (i32.add (global.get $image_base) (global.get $exe_size_of_image)))))
    (then
      (global.set $wndproc_addr (local.get $tmp))
      (global.set $wndclass_style (call $gl32 (i32.add (local.get $arg0) (i32.const 4))))
      (global.set $wndclass_bg_brush (call $gl32 (i32.add (local.get $arg0) (i32.const 32)))))
    (else
      (if (i32.and
            (i32.and (i32.eqz (global.get $wndproc_addr2))
                     (i32.ne (local.get $tmp) (global.get $wndproc_addr)))
            (i32.and (i32.ge_u (local.get $tmp) (global.get $image_base))
                     (i32.lt_u (local.get $tmp) (i32.add (global.get $image_base) (global.get $exe_size_of_image)))))
        (then (global.set $wndproc_addr2 (local.get $tmp))))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; 289: DefWindowProcW — same as DefWindowProcA
  (func $handle_DefWindowProcW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $buf i32)
    (if (i32.eq (local.get $arg1) (i32.const 0x0046))
      (then
        (call $windowpos_defproc_minmax (local.get $arg0) (local.get $arg3))
        (i32.store (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    (if (i32.eq (local.get $arg1) (i32.const 0x0047))
      (then
        (call $windowpos_defproc_geometry (local.get $arg0) (local.get $arg3))
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    ;; WM_NCCREATE (0x81): accepting non-client creation is the documented
    ;; default. Returning zero aborts CreateWindowEx before WM_CREATE.
    (if (i32.eq (local.get $arg1) (i32.const 0x0081))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 1))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    ;; WM_SETTEXT / WM_GETTEXT / WM_GETTEXTLENGTH: the caption store is ANSI,
    ;; so run DefWindowProcA's handling on converted text. These used to fall
    ;; to the "return 0" tail: a Unicode window's default WM_SETTEXT set
    ;; nothing and WM_GETTEXT answered "".
    (if (i32.and (i32.ge_u (local.get $arg1) (i32.const 0x000C))
                 (i32.le_u (local.get $arg1) (i32.const 0x000E)))
      (then
        ;; hwnd 0: DefWindowProcA's caption store is ANSI whatever the class.
        (local.set $buf (call $wmsg_narrow_in (i32.const 0) (local.get $arg1) (local.get $arg2) (local.get $arg3)))
        (call $handle_DefWindowProcA (local.get $arg0) (local.get $arg1) (local.get $arg2)
          (select (local.get $buf) (local.get $arg3) (local.get $buf))
          (local.get $arg4) (local.get $name_ptr))
        (call $wmsg_widen_out (local.get $arg1) (local.get $arg2) (local.get $arg3) (local.get $buf))
        (return)))
    ;; Encoding-neutral default: permit WM_QUERYOPEN unless the application
    ;; consumes it before reaching DefWindowProcW.
    (if (i32.eq (local.get $arg1) (i32.const 0x0013))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 1))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    ;; WM_CLOSE (0x10): default close destroys the target. Only closing the
    ;; main window should end the message loop; modeless dialogs are ordinary
    ;; owned windows and closing them must not terminate the app.
    (if (i32.eq (local.get $arg1) (i32.const 0x0010))
    (then
      ;; A DialogBoxParamA dialog closed through default WM_CLOSE must end
      ;; the modal pump; destroying the HWND alone leaves the guest waiting
      ;; forever in the CACA0004 loop.
      (if (i32.and
            (i32.ne (i32.load (global.get $SHARED_DLG_PUMP_HWND)) (i32.const 0))
            (i32.eq (local.get $arg0) (i32.load (global.get $SHARED_DLG_PUMP_HWND))))
        (then
          (global.set $dlg_ended (i32.const 1))
          (global.set $dlg_result (i32.const 2)) ;; IDCANCEL
          (i32.store (global.get $SHARED_DLG_ENDED) (i32.const 1))
          (i32.store (global.get $SHARED_DLG_RESULT) (i32.const 2))
          (if (call $wnd_table_get (local.get $arg0))
            (then
              (call $wnd_destroy_children (local.get $arg0))
              (call $wnd_table_remove (local.get $arg0))))
          (call $host_destroy_window (local.get $arg0))
          (global.set $yield_flag (i32.const 1))
          (i32.store offset=0 (global.get $reg_base) (i32.const 0))
          (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
          (return)))
      ;; Same main-window lifecycle as DestroyWindow; see DefWindowProcA.
      (call $destroy_main_window_lifecycle (local.get $arg0))
      (if (i32.eq (local.get $arg0) (global.get $focus_hwnd))
        (then (global.set $focus_hwnd (i32.const 0))))
      (call $wnd_destroy_recursive (local.get $arg0))
      (i32.store offset=0 (global.get $reg_base) (i32.const 0))
      (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)))
    ;; Background erasing has no text encoding; share HDC ownership, clipping
    ;; and return semantics with the ANSI default procedure.
    (if (i32.eq (local.get $arg1) (i32.const 0x0014))
      (then
        (call $handle_DefWindowProcA (local.get $arg0) (local.get $arg1)
          (local.get $arg2) (local.get $arg3) (local.get $arg4) (local.get $name_ptr))
        (return)))
    ;; WM_PAINT: default handling is an empty paint cycle that validates the
    ;; update region, identical to DefWindowProcA.
    (if (i32.eq (local.get $arg1) (i32.const 0x000F))
    (then
    (call $update_clear_hwnd (local.get $arg0))
    (call $paint_flag_clear_hwnd (local.get $arg0))
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)))
    ;; WM_NCPAINT is encoding-neutral. Keep A/W on the same WAT-native
    ;; non-client painter so activation, flashing and frame metrics cannot
    ;; diverge between otherwise identical windows.
    (if (i32.eq (local.get $arg1) (i32.const 0x0085))
    (then
    (call $defwndproc_do_ncpaint (local.get $arg0))
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)))
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)
  )

  ;; 290: LoadCursorW(hInstance, lpCursorName) — a cursor named by ordinal is
  ;; the only kind either spelling can load, and an ordinal has no encoding,
  ;; so this is exactly LoadCursorA.
  (func $handle_LoadCursorW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (call $handle_LoadCursorA (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $arg3) (local.get $arg4) (local.get $name_ptr))
  )

  ;; 291: LoadIconW(hInstance, lpIconName) → HICON. An icon named by ordinal —
  ;; MAKEINTRESOURCE, which is every icon we can actually decode — has no
  ;; encoding, so this is the A implementation verbatim: it used to hand back
  ;; the opaque no-pixels handle and the same icon drew in A and vanished in W.
  (func $handle_LoadIconW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (call $handle_LoadIconA (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $arg3) (local.get $arg4) (local.get $name_ptr))
  )

  ;; 293: MessageBoxW — narrow its UTF-16 strings into the one message-box
  ;; implementation shared with MessageBoxA/MessageBoxIndirectA.
  (func $handle_MessageBoxW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (call $handle_MessageBox_core (local.get $arg0) (local.get $arg1)
      (local.get $arg2) (local.get $arg3) (i32.const 20) (i32.const 1)))

  ;; 294: SetWindowTextW(hwnd, lpString) → BOOL
  (func $handle_SetWindowTextW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $text_gp i32) (local $text_wa i32) (local $len i32) (local $valid i32)
    (local $wp i32) (local $payload i32) (local $result i32)
    ;; Match ANSI admission before converting or allocating any text.
    (if (i32.and (i32.ne (local.get $arg0) (i32.const 0))
                 (i32.eqz (call $wnd_lookup_retired (local.get $arg0))))
      (then
        (local.set $valid (call $wnd_lookup_live (local.get $arg0)))
        (if (i32.eqz (local.get $valid))
          (then (local.set $valid (call $host_get_window_info
            (local.get $arg0) (i32.const 4)))))))
    (if (i32.eqz (local.get $valid))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
        (return)))
    ;; A Unicode guest procedure receives the original UTF-16 pointer. ANSI
    ;; procedures retain SetWindowTextW's existing narrowing. The temporary
    ;; belongs to this synchronous invocation and survives nested sends.
    (local.set $wp (call $wnd_table_get (local.get $arg0)))
    (if (i32.and
          (i32.and (i32.eqz (call $wnd_get_parent (local.get $arg0)))
                   (i32.eqz (call $ctrl_table_get_class (local.get $arg0))))
          (i32.and
            (i32.and (i32.ne (local.get $wp) (i32.const 0))
                     (i32.lt_u (local.get $wp) (global.get $WNDPROC_BUILTIN)))
            (i32.and (i32.eqz (global.get $code16))
              (i32.eq (call $wnd_get_thread (local.get $arg0))
                      (global.get $current_thread_id)))))
      (then
        (local.set $payload (local.get $arg1))
        (if (i32.eqz (call $wnd_unicode_get (local.get $arg0)))
          (then
            (local.set $text_gp (call $wmsg_narrow_in
              (i32.const 0) (i32.const 0x000C) (i32.const 0) (local.get $arg1)))
            ;; Never deliver UTF-16 to an ANSI proc if conversion allocation
            ;; failed. NULL needs no temporary and remains a NULL payload.
            (if (i32.and (i32.ge_u (local.get $arg1) (i32.const 0x10000))
                         (i32.eqz (local.get $text_gp)))
              (then
                (i32.store (global.get $reg_base) (i32.const 0))
                (i32.store offset=16 (global.get $reg_base)
                  (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
                (return)))
            (if (local.get $text_gp) (then (local.set $payload (local.get $text_gp))))))
        (local.set $result (call $wnd_send_message
          (local.get $arg0) (i32.const 0x000C) (i32.const 0) (local.get $payload)))
        (if (local.get $text_gp) (then (call $heap_free (local.get $text_gp))))
        (i32.store (global.get $reg_base) (local.get $result))
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
        (return)))
    (if (call $stock_settext_is_wide (local.get $arg0))
      (then
        (i32.store (global.get $reg_base) (call $control_wndproc_dispatch
          (local.get $arg0) (i32.const 0x000C) (i32.const 0) (local.get $arg1)))
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
        (return)))
    (if (i32.ge_u (local.get $arg1) (i32.const 0x10000))
      (then
        (local.set $text_gp (call $heap_alloc
          (i32.add (call $guest_wcslen (local.get $arg1)) (i32.const 1))))
        (if (local.get $text_gp)
          (then
            (local.set $len (call $wide_to_ansi
              (local.get $arg1)
              (local.get $text_gp)
              (i32.add (call $guest_wcslen (local.get $arg1)) (i32.const 1))))
            (local.set $text_wa (call $g2w (local.get $text_gp)))))))
    ;; Child controls treat SetWindowText as WM_SETTEXT on their own wndproc.
    ;; WAT-native controls store byte strings, so pass the converted buffer.
    (if (i32.and
          (i32.ne (call $ctrl_table_get_class (local.get $arg0)) (i32.const 0))
          (i32.or
            (i32.lt_u (call $ctrl_table_get_class (local.get $arg0)) (i32.const 10))
            (i32.gt_u (call $ctrl_table_get_class (local.get $arg0)) (i32.const 16))))
      (then
        (i32.store offset=0 (global.get $reg_base) (call $control_wndproc_dispatch
          (local.get $arg0) (i32.const 0x000C) (i32.const 0) (local.get $text_gp)))
        (call $host_set_window_text (local.get $arg0) (local.get $text_wa))
        (if (local.get $text_gp) (then (call $heap_free (local.get $text_gp))))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
        (return)))
    ;; Native child windows such as RichEdit20A are not WAT control-table
    ;; controls, but SetWindowText still maps to WM_SETTEXT for them.
    (if (i32.and
          (i32.ne (call $wnd_get_parent (local.get $arg0)) (i32.const 0))
          (i32.ne (call $wnd_table_get (local.get $arg0)) (i32.const 0)))
      (then
        (call $richedit_format_reset_hwnd (local.get $arg0))
        (call $title_table_set (local.get $arg0) (local.get $text_wa) (local.get $len))
        (i32.store offset=0 (global.get $reg_base) (call $wnd_send_message
          (local.get $arg0) (i32.const 0x000C) (i32.const 0) (local.get $text_gp)))
        (call $host_set_window_text (local.get $arg0) (local.get $text_wa))
        (if (local.get $text_gp) (then (call $heap_free (local.get $text_gp))))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
        (return)))
    (call $title_table_set (local.get $arg0) (local.get $text_wa) (local.get $len))
    (call $nc_flags_set (local.get $arg0) (i32.const 1))
    (call $defwndproc_do_ncpaint (local.get $arg0))
    (call $host_set_window_text (local.get $arg0) (local.get $text_wa))
    (if (local.get $text_gp) (then (call $heap_free (local.get $text_gp))))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))))

  ;; 295: GetWindowTextW(hwnd, lpString, nMaxCount) → int (chars copied)
  ;; The same read as GetWindowTextA, staged through an ANSI buffer of the
  ;; same character count and widened into the caller's. It used to answer
  ;; "" for every window, which is a wrong answer rather than a missing one.
  ;; Size temporary ANSI storage by the available text, not an arbitrarily
  ;; large caller capacity. These are the same three sources as the read.
  (func $window_text_buffer_size (param $hwnd i32) (param $max i32) (result i32)
    (local $len i32)
    (if (call $ctrl_table_get_class (local.get $hwnd))
      (then (local.set $len (call $control_wndproc_dispatch
        (local.get $hwnd) (i32.const 0x000E) (i32.const 0) (i32.const 0))))
      (else
        (if (call $title_table_get_ptr (local.get $hwnd))
          (then (local.set $len (call $title_table_get_len (local.get $hwnd))))
          (else (local.set $len (call $host_get_window_text_length (local.get $hwnd)))))))
    ;; $max is positive at both client call sites; clamp before adding NUL.
    (if (i32.ge_u (local.get $len) (local.get $max))
      (then (return (local.get $max))))
    (i32.add (local.get $len) (i32.const 1)))

  (func $handle_GetWindowTextW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $tmp i32) (local $len i32) (local $size i32) (local $wp i32) (local $valid i32)
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
    (if (i32.or (i32.eqz (local.get $arg1)) (i32.le_s (local.get $arg2) (i32.const 0)))
      (then (i32.store offset=0 (global.get $reg_base) (i32.const 0)) (return)))
    ;; A live current-thread guest procedure owns WM_GETTEXT, independently
    ;; of its caption. Reuse synchronous message/callback dispatch, including
    ;; subclasses and native DLL procedures; Win16 and foreign threads retain
    ;; their existing routes. No HWND state is consulted after the callback.
    (if (i32.and (i32.ne (local.get $arg0) (i32.const 0))
                 (i32.eqz (call $wnd_lookup_retired (local.get $arg0))))
      (then
        (local.set $valid (call $wnd_lookup_live (local.get $arg0)))
        (if (i32.eqz (local.get $valid))
          (then (local.set $valid (call $host_get_window_info
            (local.get $arg0) (i32.const 4)))))))
    (if (i32.eqz (local.get $valid))
      (then
        (call $gs16 (local.get $arg1) (i32.const 0))
        (i32.store (global.get $reg_base) (i32.const 0)) (return)))
    (local.set $wp (call $wnd_table_get (local.get $arg0)))
    (if (i32.and
          (i32.and (i32.ne (local.get $wp) (i32.const 0))
                   (i32.lt_u (local.get $wp) (global.get $WNDPROC_BUILTIN)))
          (i32.and (i32.eqz (global.get $code16))
            (i32.eq (call $wnd_get_thread (local.get $arg0))
                    (global.get $current_thread_id))))
      (then
        ;; ANSI procedures use existing message conversion storage sized by
        ;; the caller's capacity, never by the old caption. Locals own it across
        ;; nested queries, procedure replacement and target destruction.
        (if (i32.eqz (call $wnd_unicode_get (local.get $arg0)))
          (then
            (local.set $tmp (call $wmsg_narrow_in
              (i32.const 0) (i32.const 0x000D) (local.get $arg2) (local.get $arg1)))
            (if (i32.eqz (local.get $tmp))
              (then
                (call $gs16 (local.get $arg1) (i32.const 0))
                (i32.store (global.get $reg_base) (i32.const 0)) (return)))))
        (local.set $len (call $wnd_send_message
          (local.get $arg0) (i32.const 0x000D) (local.get $arg2)
          (select (local.get $tmp) (local.get $arg1) (local.get $tmp))))
        ;; Incomplete bounded sends retain a live callback. Let the host's
        ;; quiescent recovery handle it; never free its output or return it.
        (if (i32.eqz (global.get $wnd_send_completed)) (then (unreachable)))
        (call $wmsg_widen_out
          (i32.const 0x000D) (local.get $arg2) (local.get $arg1) (local.get $tmp))
        (i32.store (global.get $reg_base) (local.get $len))
        (return)))
    (call $gs16 (local.get $arg1) (i32.const 0))
    (local.set $size (call $window_text_buffer_size (local.get $arg0) (local.get $arg2)))
    (local.set $tmp (call $heap_alloc (local.get $size)))
    (if (i32.eqz (local.get $tmp))
      (then (i32.store offset=0 (global.get $reg_base) (i32.const 0)) (return)))
    (call $gs8 (local.get $tmp) (i32.const 0))
    (local.set $len (call $window_text_ansi
      (local.get $arg0) (local.get $tmp) (local.get $size)))
    (drop (call $ansi_to_wide (local.get $tmp) (local.get $arg1) (local.get $arg2)))
    (call $heap_free (local.get $tmp))
    (i32.store offset=0 (global.get $reg_base) (local.get $len)))

  ;; 296: SendMessageW — routing and stack layout are identical to A. Message
  ;; payloads remain opaque here; individual WAT controls interpret the
  ;; message-specific buffers. Reuse the synchronous subclass/default-proc
  ;; path so Unicode applications can drive common controls (Media Player 32
  ;; uses TB_ADDBUTTONSW through an app-installed toolbar subclass).
  ;; True for the messages whose lParam is a caller-supplied string. The W
  ;; forms carry UTF-16 there; WAT-native controls store bytes, so the text has
  ;; to be narrowed before it reaches one.
  (func $msg_lparam_is_text (param $msg i32) (result i32)
    (i32.or
      (i32.or
        (i32.eq (local.get $msg) (i32.const 0x000C))   ;; WM_SETTEXT
        (i32.eq (local.get $msg) (i32.const 0x00C2)))  ;; EM_REPLACESEL
      (i32.or
        (i32.or
          (i32.or (i32.eq (local.get $msg) (i32.const 0x0143))    ;; CB_ADDSTRING
                  (i32.eq (local.get $msg) (i32.const 0x014A)))   ;; CB_INSERTSTRING
          (i32.or (i32.eq (local.get $msg) (i32.const 0x014C))    ;; CB_FINDSTRING
                  (i32.eq (local.get $msg) (i32.const 0x014D))))  ;; CB_SELECTSTRING
        (i32.or
          (i32.or (i32.eq (local.get $msg) (i32.const 0x0158))    ;; CB_FINDSTRINGEXACT
                  (i32.eq (local.get $msg) (i32.const 0x0180)))   ;; LB_ADDSTRING
          (i32.or
            (i32.or (i32.eq (local.get $msg) (i32.const 0x0181))  ;; LB_INSERTSTRING
                    (i32.eq (local.get $msg) (i32.const 0x018C))) ;; LB_SELECTSTRING
            (i32.or (i32.eq (local.get $msg) (i32.const 0x018F))  ;; LB_FINDSTRING
                    (i32.eq (local.get $msg) (i32.const 0x01A2)))))))) ;; LB_FINDSTRINGEXACT

  ;; Narrow a W message's string lParam for a WAT-native target, or return 0
  ;; when nothing needs converting. Only WAT-native controls are converted: a
  ;; guest window that was sent a W message wants its UTF-16 pointer intact,
  ;; and for those SendMessage may redirect EIP and read the string long after
  ;; this returns, so a temporary buffer would be freed out from under it.
  (func $msg_narrow_text_lparam (param $hwnd i32) (param $msg i32) (param $lParam i32)
        (result i32)
    (local $n i32) (local $buf i32)
    (if (i32.eqz (call $msg_lparam_is_text (local.get $msg))) (then (return (i32.const 0))))
    (if (i32.lt_u (local.get $lParam) (i32.const 0x10000)) (then (return (i32.const 0))))
    (if (i32.eqz (call $ctrl_table_get_class (local.get $hwnd))) (then (return (i32.const 0))))
    ;; A control a Unicode guest proc has subclassed is not ours yet: the
    ;; message goes to that proc first, which wants UTF-16 and reads it after
    ;; this returns (the narrowed copy would already be freed). When it chains
    ;; to the native proc, CallWindowProcW narrows ($wmsg_narrow_in). Delphi's
    ;; VCL does exactly this for every TComboBox item (Inno Setup 5.3.11u).
    (if (i32.and (call $ctrl_is_subclassed (local.get $hwnd))
                 (i32.ne (call $wnd_unicode_get (local.get $hwnd)) (i32.const 0)))
      (then (return (i32.const 0))))
    ;; Reuse the stock procedure contract already used by CallWindowProcW.
    ;; Only SETTEXT changes here; other message conversion stays unchanged.
    (if (i32.eq (local.get $msg) (i32.const 0x000C))
      (then (return (call $wmsg_narrow_in
        (local.get $hwnd) (local.get $msg) (i32.const 0) (local.get $lParam)))))
    (local.set $n (i32.add (call $guest_wcslen (local.get $lParam)) (i32.const 1)))
    (local.set $buf (call $heap_alloc (local.get $n)))
    (if (i32.eqz (local.get $buf)) (then (return (i32.const 0))))
    (drop (call $wide_to_ansi (local.get $lParam) (local.get $buf) (local.get $n)))
    (local.get $buf))

  ;; A W message about to reach one of our ANSI-only procs (a native control,
  ;; DefWindowProcA): return a guest buffer to pass as lParam instead, or 0
  ;; when lParam carries nothing encoded. The caller passes the buffer, runs
  ;; the proc synchronously, then hands it to $wmsg_widen_out.
  ;;   text-in messages   -> narrowed copy of the UTF-16 string
  ;;   WM_NCCREATE/CREATE -> CREATESTRUCT copy with narrowed name and class
  ;;   WM_GETTEXT, CB_GETLBTEXT, LB_GETTEXT -> ANSI scratch, widened afterwards
  ;; Delphi's VCL creates every control under its own superclass (TButton,
  ;; TNewStaticText...) and chains each message to the stock proc with
  ;; CallWindowProcW, so its WM_CREATE carries CREATESTRUCTW: read as bytes,
  ;; the caption "Cancel" became "C" (Inno Setup 5.3.11u language dialog).
  (func $wmsg_narrow_in (param $hwnd i32) (param $msg i32) (param $wParam i32) (param $lParam i32) (result i32)
    (local $n i32) (local $buf i32) (local $i i32) (local $p i32) (local $class i32)
    (if (i32.lt_u (local.get $lParam) (i32.const 0x10000)) (then (return (i32.const 0))))
    ;; EDIT and RichEdit created by CreateWindowExW already read and write
    ;; UTF-16 for their text messages ($edit_wndproc); only creation differs.
    (local.set $class (call $ctrl_table_get_class (local.get $hwnd)))
    (if (i32.and
          (i32.ne (call $wnd_unicode_get (local.get $hwnd)) (i32.const 0))
          (i32.or (i32.eq (local.get $class) (i32.const 2))
            (i32.or (i32.eq (local.get $class) (i32.const 24))
                    (i32.eq (local.get $class) (i32.const 25)))))
      (then
        (if (i32.eqz (i32.or (i32.eq (local.get $msg) (i32.const 0x0001))
                             (i32.eq (local.get $msg) (i32.const 0x0081))))
          (then (return (i32.const 0))))))
    (if (call $msg_lparam_is_text (local.get $msg))
      (then
        (local.set $n (i32.add (call $guest_wcslen (local.get $lParam)) (i32.const 1)))
        ;; DBCS: a UTF-16 unit can take two bytes.
        (local.set $n (i32.shl (local.get $n) (i32.const 1)))
        (local.set $buf (call $heap_alloc (local.get $n)))
        (if (i32.eqz (local.get $buf)) (then (return (i32.const 0))))
        (drop (call $wide_to_ansi (local.get $lParam) (local.get $buf) (local.get $n)))
        (return (local.get $buf))))
    (if (i32.or (i32.eq (local.get $msg) (i32.const 0x0001))
                (i32.eq (local.get $msg) (i32.const 0x0081)))
      (then
        ;; 48-byte CREATESTRUCT, then 256 bytes each for name and class.
        (local.set $buf (call $heap_alloc (i32.const 560)))
        (if (i32.eqz (local.get $buf)) (then (return (i32.const 0))))
        (loop $copy
          (call $gs32 (i32.add (local.get $buf) (local.get $i))
            (call $gl32 (i32.add (local.get $lParam) (local.get $i))))
          (local.set $i (i32.add (local.get $i) (i32.const 4)))
          (br_if $copy (i32.lt_u (local.get $i) (i32.const 48))))
        (local.set $p (call $gl32 (i32.add (local.get $lParam) (i32.const 36))))
        (if (i32.ge_u (local.get $p) (i32.const 0x10000))
          (then
            (drop (call $wide_to_ansi (local.get $p)
              (i32.add (local.get $buf) (i32.const 48)) (i32.const 256)))
            (call $gs32 (i32.add (local.get $buf) (i32.const 36))
              (i32.add (local.get $buf) (i32.const 48)))))
        (local.set $p (call $gl32 (i32.add (local.get $lParam) (i32.const 40))))
        (if (i32.ge_u (local.get $p) (i32.const 0x10000))
          (then
            (drop (call $wide_to_ansi (local.get $p)
              (i32.add (local.get $buf) (i32.const 304)) (i32.const 256)))
            (call $gs32 (i32.add (local.get $buf) (i32.const 40))
              (i32.add (local.get $buf) (i32.const 304)))))
        (return (local.get $buf))))
    (if (i32.eq (local.get $msg) (i32.const 0x000D))   ;; WM_GETTEXT: wParam = chars
      (then
        (if (i32.le_s (local.get $wParam) (i32.const 0)) (then (return (i32.const 0))))
        (local.set $n (i32.shl (local.get $wParam) (i32.const 1)))
        (local.set $buf (call $heap_alloc (local.get $n)))
        (if (local.get $buf) (then (call $gs8 (local.get $buf) (i32.const 0))))
        (return (local.get $buf))))
    (if (i32.or (i32.eq (local.get $msg) (i32.const 0x0148))    ;; CB_GETLBTEXT
                (i32.eq (local.get $msg) (i32.const 0x0189)))   ;; LB_GETTEXT
      (then
        ;; No capacity is passed; callers size it from *_GETTEXTLEN.
        (local.set $buf (call $heap_alloc (i32.const 1024)))
        (if (local.get $buf) (then (call $gs8 (local.get $buf) (i32.const 0))))
        (return (local.get $buf))))
    (i32.const 0))

  ;; CreateWindowExW builds a CREATESTRUCTW for guest procs. A native control
  ;; created directly is sent its WM_CREATE synchronously from the shared A
  ;; core; give it an ANSI copy (free with $heap_free), or 0 for an A call.
  (func $createstruct_narrow_for_native (param $cs i32) (result i32)
    (if (i32.eqz (i32.or (global.get $createwnd_wide_name)
                         (global.get $createwnd_wide_class)))
      (then (return (i32.const 0))))
    (call $wmsg_narrow_in (i32.const 0) (i32.const 0x0001) (i32.const 0) (local.get $cs)))

  ;; Finish a $wmsg_narrow_in conversion: widen any text the proc produced
  ;; into the caller's UTF-16 buffer, and release the scratch.
  (func $wmsg_widen_out (param $msg i32) (param $wParam i32) (param $lParam i32) (param $buf i32)
    (if (i32.eqz (local.get $buf)) (then (return)))
    (if (i32.eq (local.get $msg) (i32.const 0x000D))
      (then (drop (call $ansi_to_wide (local.get $buf) (local.get $lParam) (local.get $wParam)))))
    (if (i32.or (i32.eq (local.get $msg) (i32.const 0x0148))
                (i32.eq (local.get $msg) (i32.const 0x0189)))
      (then
        ;; LB_ERR / CB_ERR leaves the caller's buffer alone.
        (if (i32.ge_s (i32.load (global.get $reg_base)) (i32.const 0))
          (then (drop (call $ansi_to_wide (local.get $buf) (local.get $lParam)
            (i32.add (call $guest_strlen (local.get $buf)) (i32.const 1))))))))
    (call $heap_free (local.get $buf)))

  ;; Does a CallWindowProcW to PROC run one of our ANSI procs synchronously?
  ;; Guest code and thunks keep the UTF-16 payload; DefDlgProc may continue
  ;; into a guest DLGPROC after we return, so it is not narrowed here.
  (func $cwp_w_target_is_native (param $proc i32) (result i32)
    (i32.and (call $is_wndproc_marker (local.get $proc))
             (i32.ne (local.get $proc) (global.get $WNDPROC_DIALOG))))

  ;; The stock EDIT family consumes text in the window's creation encoding,
  ;; unlike byte-oriented BUTTON/STATIC. Internal byte storage is not the
  ;; procedure's message contract. This predicate does not classify native DLLs.
  (func $stock_settext_is_wide (param $hwnd i32) (result i32)
    (local $class i32)
    (local.set $class (call $ctrl_table_get_class (local.get $hwnd)))
    (i32.and (i32.ne (call $wnd_unicode_get (local.get $hwnd)) (i32.const 0))
      (i32.or (i32.eq (local.get $class) (i32.const 2))
        (i32.or (i32.eq (local.get $class) (i32.const 24))
                (i32.eq (local.get $class) (i32.const 25))))))

  ;; Current-thread WM_SETTEXT into a guest procedure. WINDOW_UNICODE_TABLE
  ;; is the dispatcher's encoding metadata (also retained by same-encoding
  ;; subclasses). Keep the converted input in this invocation's WAT locals,
  ;; across the owned synchronous callback, never in global message scratch.
  ;; Callers admit the target before entering; NULL remains NULL. The existing
  ;; converter supplies the emulator's ANSI code-page mapping, not UTF-8.
  (func $wnd_send_settext_ansi (param $hwnd i32) (param $wParam i32) (param $text i32) (result i32)
    (local $buf i32) (local $n i32) (local $payload i32) (local $result i32)
    (local.set $payload (local.get $text))
    (if (i32.and (i32.ne (local.get $text) (i32.const 0))
                 (i32.and (i32.ne (call $wnd_unicode_get (local.get $hwnd)) (i32.const 0))
                   (i32.or
                     (i32.lt_u (call $wnd_table_get (local.get $hwnd)) (global.get $WNDPROC_BUILTIN))
                     (call $stock_settext_is_wide (local.get $hwnd)))))
      (then
        (local.set $n (i32.add (call $guest_strlen (local.get $text)) (i32.const 1)))
        (local.set $buf (call $heap_alloc (i32.shl (local.get $n) (i32.const 1))))
        (if (i32.eqz (local.get $buf)) (then (return (i32.const 0))))
        (drop (call $ansi_to_wide (local.get $text) (local.get $buf) (local.get $n)))
        (local.set $payload (local.get $buf))))
    (local.set $result (call $wnd_send_message
      (local.get $hwnd) (i32.const 0x000C) (local.get $wParam) (local.get $payload)))
    (if (local.get $buf)
      (then
        ;; A bounded incomplete send is not a callback return. Do not release
        ;; its input or hand a partial result to the public caller; the same
        ;; host-quiescent recovery as a trapped synchronous callback applies.
        (if (i32.eqz (global.get $wnd_send_completed)) (then (unreachable)))
        (call $heap_free (local.get $buf))))
    (local.get $result))

  ;; ANSI WM_GETTEXT to an admitted current-thread Unicode guest procedure.
  ;; Capacity, not caption length or callback LRESULT, bounds this invocation's
  ;; UTF-16 allocation and the existing ACP encoder's output/read loop. Each
  ;; encoded unit consumes at least one byte, so max-1 bytes also limits reads
  ;; to max-1 WCHARs. The callback never receives the caller's ANSI buffer.
  (func $wnd_send_gettext_ansi (param $hwnd i32) (param $capacity i32) (param $out i32) (result i32)
    (local $buf i32) (local $size i32) (local $result i32)
    (if (i32.or (i32.eqz (local.get $out))
                (i32.gt_u (local.get $capacity) (i32.const 0x3FFFFFFF)))
      (then (return (i32.const 0))))
    ;; Even a zero-capacity send still invokes the procedure once with its
    ;; original wParam; supply an owned WCHAR without touching caller output.
    (local.set $size (select (i32.shl (local.get $capacity) (i32.const 1))
      (i32.const 2) (local.get $capacity)))
    (local.set $buf (call $heap_alloc (local.get $size)))
    (if (i32.eqz (local.get $buf)) (then (return (i32.const 0))))
    (call $gs16 (local.get $buf) (i32.const 0))
    (drop (call $wnd_send_message (local.get $hwnd) (i32.const 0x000D)
      (local.get $capacity) (local.get $buf)))
    ;; A bounded incomplete send is not a callback return. Trap before copy,
    ;; free or public return; existing host-quiescent recovery owns that run.
    (if (i32.eqz (global.get $wnd_send_completed)) (then (unreachable)))
    (if (local.get $capacity)
      (then
        (local.set $result (call $wide_to_ansi
          (local.get $buf) (local.get $out) (local.get $capacity)))))
    (call $heap_free (local.get $buf))
    (local.get $result))

  ;; SendMessageW — the A path owns dispatch. Only the text-bearing messages
  ;; differ, and only when the target is one of our own controls: XP Sound
  ;; Recorder fills its format combo with CB_ADDSTRING of LoadStringW text, and
  ;; reading that UTF-16 as bytes left every row showing just its first letter.
  (global $sendmessage_wide (mut i32) (i32.const 0))
  (func $handle_SendMessageW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $narrow i32)
    ;; Stock text procedures have distinct output contracts: W EDIT-family
    ;; already writes WCHARs; BUTTON/STATIC and A-created EDIT write bytes.
    ;; Reuse CallWindowProcW's conversion at this public target boundary.
    (if (i32.and
          (i32.and (i32.eq (local.get $arg1) (i32.const 0x000D))
                   (i32.eqz (global.get $code16)))
          (i32.and (i32.ne (call $ctrl_table_get_class (local.get $arg0)) (i32.const 0))
            (i32.and (call $is_wndproc_marker (call $wnd_table_get (local.get $arg0)))
              (i32.eq (call $wnd_get_thread (local.get $arg0)) (global.get $current_thread_id)))))
      (then
        (local.set $narrow (call $wmsg_narrow_in
          (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)))
        (i32.store (global.get $reg_base) (call $wnd_send_message
          (local.get $arg0) (local.get $arg1) (local.get $arg2)
          (select (local.get $narrow) (local.get $arg3) (local.get $narrow))))
        (if (i32.eqz (global.get $wnd_send_completed)) (then (unreachable)))
        (call $wmsg_widen_out
          (local.get $arg1) (local.get $arg2) (local.get $arg3) (local.get $narrow))
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    (local.set $narrow
      (call $msg_narrow_text_lparam (local.get $arg0) (local.get $arg1) (local.get $arg3)))
    ;; WM_MDICREATE's MDICREATESTRUCT embeds class/title pointers whose
    ;; encoding follows SendMessageW. The shared A dispatcher reads this flag
    ;; only while it translates that message into CreateWindowExW.
    (global.set $sendmessage_wide (i32.const 1))
    (call $handle_SendMessageA
      (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (select (local.get $narrow) (local.get $arg3) (local.get $narrow))
      (local.get $arg4) (local.get $name_ptr))
    (global.set $sendmessage_wide (i32.const 0))
    (if (local.get $narrow) (then (call $heap_free (local.get $narrow))))
  )

  ;; 297: PostMessageW — same as PostMessageA
  ;; A posted message carries no text, so the wide spelling is the ANSI one.
  ;; It used to be a copy of an older PostMessageA and had drifted: no
  ;; cross-instance routing, and it wrote the queue inline instead of going
  ;; through $post_queue_push, so Unicode callers were invisible to the
  ;; message tracing and could not post to another instance's window.
  (func $handle_PostMessageW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (call $handle_PostMessageA (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $arg3) (local.get $arg4) (local.get $name_ptr)))

  ;; SendNotifyMessageW has no string payload of its own. Preserve the A
  ;; implementation's same-thread synchronous and cross-thread queued paths.
  (func $handle_SendNotifyMessageW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (call $handle_SendNotifyMessageA
      (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $arg3) (local.get $arg4) (local.get $name_ptr)))

  ;; One coherent registry read, with no guest callback or host import held.
  (func $handle_GetModuleFileNameW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)

    (call $dll_load_lock_begin)
    (call $handle_GetModuleFileNameW_locked (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3) (local.get $arg4) (local.get $name_ptr))
    (call $lock_release (global.get $DLL_LOAD_LOCK))
    )

  ;; EnumSystemLocalesW(lpLocaleEnumProc, dwFlags) → BOOL. Same installation
  ;; as EnumSystemLocalesA: one en-US locale, handed to the callback as the
  ;; UTF-16 string L"00000409". The callback runs as a real guest call and
  ;; returns through CACA0011 with the SYS1 typed frame, which frees the
  ;; string and returns TRUE to the caller (09b-dispatch.wat). A NULL
  ;; callback fails with ERROR_INVALID_PARAMETER, as on NT.
  (func $handle_EnumSystemLocalesW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $ret i32) (local $text i32) (local $wa i32) (local $i i32)
    (local.set $ret (call $gl32 (i32.load offset=16 (global.get $reg_base))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
    (if (i32.eqz (local.get $arg0))
      (then
        (global.set $last_error (i32.const 87))
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (global.set $eip (local.get $ret))
        (return)))
    (local.set $text (call $heap_alloc (i32.const 18)))
    (if (i32.eqz (local.get $text))
      (then
        (global.set $last_error (i32.const 8))
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (global.set $eip (local.get $ret))
        (return)))
    (local.set $wa (call $g2w (local.get $text)))
    ;; "00000409" as UTF-16, NUL-terminated.
    (block $done (loop $fill
      (br_if $done (i32.ge_u (local.get $i) (i32.const 5)))
      (i32.store16 (i32.add (local.get $wa) (i32.shl (local.get $i) (i32.const 1))) (i32.const 0x30))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $fill)))
    (i32.store16 offset=10 (local.get $wa) (i32.const 0x34))
    (i32.store16 offset=12 (local.get $wa) (i32.const 0x30))
    (i32.store16 offset=14 (local.get $wa) (i32.const 0x39))
    (i32.store16 offset=16 (local.get $wa) (i32.const 0))
    ;; Frame after the callback's RET 4: SYS1 marker, allocation, API return.
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $ret))
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $text))
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.const 0x31535953)) ;; "SYS1"
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $text))
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (global.get $font_enum_ret_thunk))
    (global.set $eip (local.get $arg0))
    (global.set $steps (i32.const 0)))
