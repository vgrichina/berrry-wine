  ;; ============================================================
  ;; GDI API HANDLERS
  ;; ============================================================

  ;; 856: GetCurrentObject(hdc, uObjectType) → HGDIOBJ
  ;; OBJ_PEN=1, OBJ_BRUSH=2, OBJ_PAL=5, OBJ_FONT=6, OBJ_BITMAP=7
  (func $handle_GetCurrentObject (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_native_get_current_object (local.get $arg0) (local.get $arg1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))))

  ;; 145: SelectObject(hdc, hObject) — canonical selection is WAT-owned.
  (func $handle_SelectObject (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $previous i32)
    (local.set $previous (call $gdi_dc_select_owned_object (local.get $arg0) (local.get $arg1)))
    (i32.store offset=0 (global.get $reg_base) (if (result i32) (i32.ne (local.get $previous) (i32.const -1))
        (then (local.get $previous)) (else (i32.const 0))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
  )

  ;; 146: DeleteObject(hObject) — destroy WAT state and derived presentation.
  (func $handle_DeleteObject (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (call $gdi_rgn_record (local.get $arg0))
      (then
        (i32.store offset=0 (global.get $reg_base) (call $gdi_rgn_delete (local.get $arg0)))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
        (return)))
    (i32.store offset=0 (global.get $reg_base) (call $gdi_object_delete_full (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; 147: DeleteDC(hdc) — release canonical WAT DC records.
  (func $handle_DeleteDC (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (i32.eq (local.get $arg0) (global.get $printer_hdc))
      (then
        (i32.store offset=0 (global.get $reg_base) (call $gdi_printer_dc_release (local.get $arg0)))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
        (return)))
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_delete (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; 148: CreatePen(style, width, color)
  (func $handle_CreatePen (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $handle i32)
    (local.set $handle (call $gdi_object_alloc (i32.const 1)
      (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (i32.eq (local.get $arg0) (i32.const 5))))
    (i32.store offset=0 (global.get $reg_base) (local.get $handle))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
  )

  ;; CreatePenIndirect(LOGPEN*) — LOGPEN = { style, POINT width, color }.
  (func $handle_CreatePenIndirect (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $wa i32)
    (local $style i32)
    (local $width i32)
    (local $color i32)
    (if (i32.eqz (local.get $arg0))
      (then (i32.store offset=0 (global.get $reg_base) (i32.const 0)))
      (else
        (local.set $wa (call $g2w (local.get $arg0)))
        (local.set $style (i32.load (local.get $wa)))
        (local.set $width (i32.load offset=4 (local.get $wa)))
        (local.set $color (i32.load offset=12 (local.get $wa)))
        (local.set $wa (call $gdi_object_alloc (i32.const 1)
          (local.get $style) (local.get $width) (local.get $color)
          (i32.eq (local.get $style) (i32.const 5))))
        (i32.store offset=0 (global.get $reg_base) (local.get $wa))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; 149: CreateSolidBrush(color)
  (func $handle_CreateSolidBrush (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $handle i32)
    (local.set $handle (call $gdi_object_alloc (i32.const 2)
      (i32.const 0) (i32.const 0) (local.get $arg0) (i32.const 0)))
    (i32.store offset=0 (global.get $reg_base) (local.get $handle))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; CreateBrushIndirect(LOGBRUSH*) — preserve solid, null, and hatch styles.
  ;; LOGBRUSH = { UINT lbStyle; COLORREF lbColor; ULONG lbHatch; }
  (func $handle_CreateBrushIndirect (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $handle i32) (local $wa i32) (local $style i32)
    (local $color i32) (local $hatch i32)
    (if (i32.eqz (local.get $arg0))
      (then (i32.store offset=0 (global.get $reg_base) (i32.const 0)))
      (else
        (local.set $wa (call $g2w (local.get $arg0)))
        (local.set $style (i32.load (local.get $wa)))
        (local.set $color (i32.load offset=4 (local.get $wa)))
        (local.set $hatch (i32.load offset=8 (local.get $wa)))
        (if (i32.or (i32.gt_u (local.get $style) (i32.const 6))
              (i32.and (i32.eq (local.get $style) (i32.const 2))
                (i32.gt_u (local.get $hatch) (i32.const 5))))
          (then (i32.store offset=0 (global.get $reg_base) (i32.const 0)))
          (else (if (i32.eq (local.get $style) (i32.const 3))
            (then (i32.store offset=0 (global.get $reg_base) (call $gdi_bitmap_create_pattern_brush
              (local.get $hatch) (i32.const 1))))
          (else (if (i32.eq (local.get $style) (i32.const 6))
            (then (i32.store offset=0 (global.get $reg_base) (call $gdi_bitmap_create_dib_pattern_brush
              (call $g2w (local.get $hatch)) (local.get $color))))
          (else (if (i32.or (i32.eq (local.get $style) (i32.const 4))
                (i32.eq (local.get $style) (i32.const 5)))
            (then (i32.store offset=0 (global.get $reg_base) (i32.const 0)))
          (else
            (local.set $handle (call $gdi_object_alloc (i32.const 2)
              (local.get $style) (local.get $hatch) (local.get $color) (i32.const 0)))
            (i32.store offset=0 (global.get $reg_base) (local.get $handle))))))))))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; 150: CreateCompatibleDC(hdc)
  (func $handle_CreateCompatibleDC (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_alloc))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; 151: CreateCompatibleBitmap(hdc, w, h) — allocate canonical pixels in
  ;; the WAT bitmap arena, then let JS create the derived Canvas presentation.
  (func $handle_CreateCompatibleBitmap (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $w i32) (local $h i32) (local $size64 i64) (local $bits_ga i32) (local $handle i32) (local $bits_wa i32)
    (local $bpp i32) (local $stride i32) (local $palette i32)
    (local.set $w (local.get $arg1))
    (local.set $h (local.get $arg2))
    ;; Preserve the emulator's established zero/negative dimension behavior.
    (if (i32.le_s (local.get $w) (i32.const 0)) (then (local.set $w (i32.const 1))))
    (if (i32.le_s (local.get $h) (i32.const 0)) (then (local.set $h (i32.const 1))))
    (local.set $bpp (call $gdi_window_bpp))
    (local.set $stride (i32.and (i32.add (i32.mul (local.get $w)
      (i32.shr_u (local.get $bpp) (i32.const 3))) (i32.const 3)) (i32.const -4)))
    (if (i32.eq (local.get $bpp) (i32.const 8))
      (then (local.set $palette (call $gdi_system_palette))))
    (local.set $size64 (i64.mul (i64.extend_i32_u (local.get $stride))
      (i64.extend_i32_u (local.get $h))))
    (if (i64.gt_u (local.get $size64) (i64.extend_i32_u (global.get $DIB_BACKING_BASE_SIZE)))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
        (return)))
    (local.set $bits_ga (call $dib_alloc (i32.wrap_i64 (local.get $size64))))
    (if (i32.eqz (local.get $bits_ga))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
        (return)))
    (local.set $bits_wa (call $g2w (local.get $bits_ga))) (local.set $handle (call $gdi_bitmap_alloc
      (local.get $w) (local.get $h) (local.get $bpp) (i32.const 6)
      (local.get $bits_wa) (local.get $stride)
      (local.get $palette) (select (i32.const 256) (i32.const 0) (i32.eq (local.get $bpp) (i32.const 8)))))
    (if (i32.eqz (local.get $handle))
      (then (call $dib_free_wasm (local.get $bits_wa))))
    (i32.store offset=0 (global.get $reg_base) (local.get $handle))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
  )

  ;; 152: GetViewportOrgEx(hdc, lpPoint)
  (func $handle_GetViewportOrgEx (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $dc i32) (local $ok i32)
    ;; Canonical lookup preserves supported live legacy window DC adoption
    ;; without requesting allocation for an unrecognized handle.
    (if (local.get $arg1)
      (then
        (local.set $dc (call $gdi_dc_state_entry (local.get $arg0) (i32.const 0)))
        (if (local.get $dc)
          (then
            (call $getcursorpos_store_long (local.get $arg1) (i32.load offset=56 (local.get $dc)))
            (call $getcursorpos_store_long (i32.add (local.get $arg1) (i32.const 4))
              (i32.load offset=60 (local.get $dc)))
            (local.set $ok (i32.const 1))))))
    (i32.store offset=0 (global.get $reg_base) (local.get $ok))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
  )

  ;; 153: Rectangle
  (func $handle_Rectangle (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $desc i32)
    (if (call $gdi_dc_path_is_open (local.get $arg0))
      (then
        (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_path_record_rectangle
          (local.get $arg0) (local.get $arg1) (local.get $arg2)
          (local.get $arg3) (local.get $arg4)))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
        (return)))
    (local.set $desc (global.get $GDI_LINE_DESC))
    (if (call $gdi_surface_descriptor (local.get $arg0) (local.get $desc))
      (then (i32.store offset=0 (global.get $reg_base) (call $gdi_rectangle_desc
        (local.get $arg0) (local.get $desc)
        (local.get $arg1) (local.get $arg2) (local.get $arg3) (local.get $arg4)
        (call $gdi_dc_get_field (local.get $arg0) (i32.const 4) (i32.const 0x30017))
        (call $gdi_dc_get_field (local.get $arg0) (i32.const 8) (i32.const 0x30010))
        (call $gdi_dc_get_rop2 (local.get $arg0)))))
      (else (i32.store offset=0 (global.get $reg_base) (i32.const 0))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))) (return)
  )

  ;; 154: MoveToEx(hdc, x, y, lpPoint) — current position is per-DC WAT state.
  (func $handle_MoveToEx (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $old_x i32) (local $old_y i32) (local $ok i32)
    (local.set $old_x (call $gdi_dc_get_field (local.get $arg0) (i32.const 12) (i32.const 0)))
    (local.set $old_y (call $gdi_dc_get_field (local.get $arg0) (i32.const 16) (i32.const 0)))
    (if (local.get $arg3) (then
      (call $getcursorpos_store_long (local.get $arg3) (local.get $old_x))
      (call $getcursorpos_store_long (i32.add (local.get $arg3) (i32.const 4)) (local.get $old_y))
    ))
    (if (call $gdi_dc_path_is_open (local.get $arg0))
      (then (local.set $ok (call $gdi_dc_path_record_move
        (local.get $arg0) (local.get $arg1) (local.get $arg2))))
      (else (local.set $ok (i32.ne
        (call $gdi_dc_state_entry (local.get $arg0) (i32.const 0)) (i32.const 0)))))
    (if (local.get $ok)
      (then
        (drop (call $gdi_dc_set_field (local.get $arg0) (i32.const 12) (local.get $arg1) (i32.const 0)))
        (drop (call $gdi_dc_set_field (local.get $arg0) (i32.const 16) (local.get $arg2) (i32.const 0)))))
    (i32.store offset=0 (global.get $reg_base) (local.get $ok))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
  )

  ;; 155: LineTo(hdc, x, y) — WAT rasterizes supported DIB targets exactly.
  (func $handle_LineTo (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $ok i32) (local $from_x i32) (local $from_y i32) (local $desc i32)
    (local.set $from_x (call $gdi_dc_get_field (local.get $arg0) (i32.const 12) (i32.const 0)))
    (local.set $from_y (call $gdi_dc_get_field (local.get $arg0) (i32.const 16) (i32.const 0)))
    (if (call $gdi_dc_path_is_open (local.get $arg0))
      (then (local.set $ok (call $gdi_dc_path_record_line
        (local.get $arg0) (local.get $arg1) (local.get $arg2))))
      (else
        ;; A standalone LineTo starts a fresh cosmetic style run.
        (global.set $gdi_line_style_phase (i32.const 0))
        (local.set $desc (global.get $GDI_LINE_DESC))
        (if (call $gdi_surface_descriptor (local.get $arg0) (local.get $desc))
          (then (local.set $ok (call $gdi_line_desc
            (local.get $arg0) (local.get $desc)
            (local.get $from_x) (local.get $from_y) (local.get $arg1) (local.get $arg2)
            (call $gdi_dc_get_field (local.get $arg0) (i32.const 4) (i32.const 0x30017))
            (call $gdi_dc_get_rop2 (local.get $arg0)))))
          (else (local.set $ok (i32.const 0))))))
    (if (local.get $ok) (then
      (drop (call $gdi_dc_set_field (local.get $arg0) (i32.const 12) (local.get $arg1) (i32.const 0)))
      (drop (call $gdi_dc_set_field (local.get $arg0) (i32.const 16) (local.get $arg2) (i32.const 0)))
    ))
    (i32.store offset=0 (global.get $reg_base) (local.get $ok))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
  )

  (func $handle_BeginPath (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_path_begin (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  (func $handle_EndPath (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_path_end (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  (func $handle_AbortPath (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_path_abort (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  (func $handle_CloseFigure (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_path_close_figure (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  (func $handle_GetPath (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $count i32) (local $points i32) (local $types i32)
    (local $temporary i32) (local $result i32) (local $i i32) (local $bytes i32)
    ;; Query/error/empty paths only need pointer presence. Translate actual
    ;; output below after validating the count; HEAP_SHARED has no linear
    ;; address and must reach the existing temporary-buffer/gs8 fallback.
    (local.set $points (i32.ne (local.get $arg1) (i32.const 0)))
    (local.set $types (i32.ne (local.get $arg2) (i32.const 0)))
    (block $done
      ;; Query the retained count without touching either output. Capacity is
      ;; an upper bound, so only the actual points may be scattered back.
      (if (i32.and (i32.ne (local.get $arg3) (i32.const 0))
            (i32.and (i32.ne (local.get $arg1) (i32.const 0))
              (i32.ne (local.get $arg2) (i32.const 0))))
        (then
          (local.set $count (call $gdi_dc_path_get
            (local.get $arg0) (i32.const 0) (i32.const 0) (i32.const 0)))
          (if (i32.and (i32.gt_s (local.get $count) (i32.const 0))
                (i32.ge_u (local.get $arg3) (local.get $count)))
            (then
              (local.set $bytes (i32.shl (local.get $count) (i32.const 3)))
              (local.set $points (call $g2w_affine_span (local.get $arg1) (local.get $bytes)))
              (local.set $types (call $g2w_affine_span (local.get $arg2) (local.get $count)))
              (if (i32.or (i32.eq (local.get $points) (global.get $NULL_SENTINEL))
                    (i32.eq (local.get $types) (global.get $NULL_SENTINEL)))
                (then
                  ;; Recorded paths can exceed the bounded span arena. Own a
                  ;; heap buffer for both arrays, leaving the canonical helper
                  ;; and its current inverse-transform calculation unchanged.
                  (local.set $temporary (call $heap_alloc
                    (i32.add (local.get $bytes) (local.get $count))))
                  (if (i32.eqz (local.get $temporary))
                    (then (local.set $result (i32.const -1)) (br $done)))
                  (local.set $points (call $g2w (local.get $temporary)))
                  (local.set $types (i32.add (local.get $points) (local.get $bytes)))))))))
      (local.set $result (call $gdi_dc_path_get
        (local.get $arg0) (local.get $points) (local.get $types) (local.get $arg3)))
      (if (i32.and (i32.ne (local.get $temporary) (i32.const 0))
            (i32.gt_s (local.get $result) (i32.const 0)))
        (then
          (block $points_done (loop $copy_points
            (br_if $points_done (i32.ge_u (local.get $i) (local.get $bytes)))
            (call $gs8 (i32.add (local.get $arg1) (local.get $i))
              (i32.load8_u (i32.add (local.get $points) (local.get $i))))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (br $copy_points)))
          (local.set $i (i32.const 0))
          (block $types_done (loop $copy_types
            (br_if $types_done (i32.ge_u (local.get $i) (local.get $result)))
            (call $gs8 (i32.add (local.get $arg2) (local.get $i))
              (i32.load8_u (i32.add (local.get $types) (local.get $i))))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (br $copy_types))))))
    (if (local.get $temporary) (then (call $heap_free (local.get $temporary))))
    (i32.store offset=0 (global.get $reg_base) (local.get $result))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))))

  (func $handle_PathToRegion (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_path_to_region (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  (func $handle_FlattenPath (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_path_flatten (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  (func $handle_WidenPath (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_path_widen (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  (func $handle_FillPath (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_path_fill (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  (func $handle_StrokePath (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_path_stroke (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  (func $handle_StrokeAndFillPath (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_path_stroke_and_fill (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  ;; 156: Ellipse
  (func $handle_Ellipse (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $desc i32)
    (if (call $gdi_dc_path_is_open (local.get $arg0))
      (then
        (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_path_record_ellipse
          (local.get $arg0) (local.get $arg1) (local.get $arg2)
          (local.get $arg3) (local.get $arg4)))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
        (return)))
    (local.set $desc (global.get $GDI_LINE_DESC))
    (if (call $gdi_surface_descriptor (local.get $arg0) (local.get $desc))
      (then (i32.store offset=0 (global.get $reg_base) (call $gdi_ellipse_desc
        (local.get $arg0) (local.get $desc)
        (local.get $arg1) (local.get $arg2) (local.get $arg3) (local.get $arg4)
        (call $gdi_dc_get_field (local.get $arg0) (i32.const 4) (i32.const 0x30017))
        (call $gdi_dc_get_field (local.get $arg0) (i32.const 8) (i32.const 0x30010))
        (call $gdi_dc_get_rop2 (local.get $arg0)))))
      (else (i32.store offset=0 (global.get $reg_base) (i32.const 0))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))) (return)
  )

  ;; 157: Arc
  (func $handle_Arc (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (call $gdi_dc_path_is_open (local.get $arg0))
      (then
        (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_path_record_arc
          (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3) (local.get $arg4)
          (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
          (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28)))
          (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32)))
          (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 36))) (i32.const 0)))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 40)))
        (return)))
    (i32.store offset=0 (global.get $reg_base) (call $gdi_native_arc
    (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3) (local.get $arg4)
    (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
    (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28)))
    (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32)))
    (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 36)))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 40))) (return)
  )

  ;; The remaining public arc-shape APIs share the canonical WAT path engine.
  (func $handle_AngleArc (param $arg0 i32) (param $arg1 i32) (param $arg2 i32)
        (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_draw_angle_arc
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)
      (f64.promote_f32 (f32.reinterpret_i32 (local.get $arg4)))
      (f64.promote_f32 (f32.reinterpret_i32
        (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28))))

  (func $handle_Chord (param $arg0 i32) (param $arg1 i32) (param $arg2 i32)
        (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_draw_arc_shape
      (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $arg3) (local.get $arg4)
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28)))
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32)))
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 36))) (i32.const 1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 40))))

  (func $handle_Pie (param $arg0 i32) (param $arg1 i32) (param $arg2 i32)
        (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_draw_arc_shape
      (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $arg3) (local.get $arg4)
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28)))
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32)))
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 36))) (i32.const 2)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 40))))

  ;; 158: BitBlt
  ;; BitBlt / StretchBlt destination descriptor. For a ROP that reads no
  ;; destination pixel, a deferred DirectDraw DC is held rather than read
  ;; back (09abg "Opaque GDI blits onto a deferred DC"); the handler then
  ;; brackets its raster call with $gdi_blt_opaque_begin / _end.
  (func $gdi_blt_dst_descriptor (param $hdc i32) (param $desc i32) (param $rop3 i32) (result i32)
    (local $ok i32)
    (global.set $d3g_gdi_held_t (i32.const 0))
    (global.set $gdi_dx_opaque (i32.or
      (i32.or (i32.eqz (local.get $rop3)) (i32.eq (local.get $rop3) (i32.const 0xFF)))
      (i32.or (i32.eq (local.get $rop3) (i32.const 0x33)) (i32.eq (local.get $rop3) (i32.const 0xCC)))))
    (local.set $ok (call $gdi_surface_descriptor (local.get $hdc) (local.get $desc)))
    (global.set $gdi_dx_opaque (i32.const 0))
    (if (i32.eqz (local.get $ok)) (then (call $d3dim_gps_gdi_land_held)))
    (local.get $ok))

  ;; Before the raster call: a held target stays held only when the blit
  ;; writes every pixel of its destination rect: positive extents, a source
  ;; rect inside the source (for SRCCOPY / NOTSRCCOPY), no clip region and
  ;; no LockWindowUpdate that could swallow the output.
  (func $gdi_blt_opaque_begin (param $hdc i32) (param $dw i32) (param $dh i32) (param $src i32)
      (param $sx i32) (param $sy i32) (param $sw i32) (param $sh i32) (param $rop3 i32)
    (local $ok i32) (local $locked i32)
    (if (i32.eqz (global.get $d3g_gdi_held_t)) (then (return)))
    (block $no
      (br_if $no (i32.or (i32.le_s (local.get $dw) (i32.const 0)) (i32.le_s (local.get $dh) (i32.const 0))))
      (if (i32.or (i32.eq (local.get $rop3) (i32.const 0x33)) (i32.eq (local.get $rop3) (i32.const 0xCC))) (then
        (br_if $no (i32.eqz (local.get $src)))
        (br_if $no (i32.or (i32.le_s (local.get $sw) (i32.const 0)) (i32.le_s (local.get $sh) (i32.const 0))))
        (br_if $no (i32.or (i32.lt_s (local.get $sx) (i32.const 0)) (i32.lt_s (local.get $sy) (i32.const 0))))
        (br_if $no (i64.gt_s (i64.add (i64.extend_i32_s (local.get $sx)) (i64.extend_i32_s (local.get $sw)))
                             (i64.extend_i32_s (i32.load offset=4 (local.get $src)))))
        (br_if $no (i64.gt_s (i64.add (i64.extend_i32_s (local.get $sy)) (i64.extend_i32_s (local.get $sh)))
                             (i64.extend_i32_s (i32.load offset=8 (local.get $src)))))))
      (br_if $no (i32.eqz (call $gdi_dc_clip_none (local.get $hdc))))
      (local.set $locked (i32.atomic.load (global.get $WINDOW_UPDATE_LOCK)))
      (br_if $no (i32.eqz (i32.or (i32.eqz (local.get $locked)) (i32.eq (local.get $locked) (i32.const -1)))))
      (local.set $ok (i32.const 1)))
    (if (i32.eqz (local.get $ok)) (then (call $d3dim_gps_gdi_land_held))))

  ;; After it: report the written rect, or land the target if the blit failed.
  (func $gdi_blt_opaque_end (param $ok i32) (param $dx i32) (param $dy i32) (param $dw i32) (param $dh i32)
    (if (i32.eqz (global.get $d3g_gdi_held_t)) (then (return)))
    (if (local.get $ok)
      (then (call $d3dim_gps_gdi_rect_written (local.get $dx) (local.get $dy)
        (i32.add (local.get $dx) (local.get $dw)) (i32.add (local.get $dy) (local.get $dh))))
      (else (call $d3dim_gps_gdi_land_held))))

  (func $handle_BitBlt (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $dst i32) (local $src i32) (local $src_hdc i32)
    (local $dw i32) (local $dh i32)
    (local $sw i32) (local $sh i32)
    (local $sx i32) (local $sy i32) (local $rop i32) (local $rop3 i32)
    (local $dx i32) (local $dy i32) (local $pattern i32) (local $ok i32)
    (local.set $dst (global.get $GDI_BLIT_DST_DESC))
    (local.set $src (global.get $GDI_BLIT_SRC_DESC))
    (local.set $src_hdc (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))))
    (local.set $sx (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28))))
    (local.set $sy (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32))))
    (local.set $rop (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 36))))
    (local.set $rop3 (i32.and (i32.shr_u (local.get $rop) (i32.const 16)) (i32.const 0xFF)))
    (if (call $gdi_blt_dst_descriptor (local.get $arg0) (local.get $dst) (local.get $rop3))
      (then
        (local.set $dx (call $gdi_line_map_x (local.get $dst) (local.get $arg1)))
        (local.set $dy (call $gdi_line_map_y (local.get $dst) (local.get $arg2)))
        ;; BitBlt extents are logical units, just like its destination origin.
        ;; Use device extents for both the raster copy and presentation bounds.
        (local.set $dw (i32.sub
          (call $gdi_line_map_x (local.get $dst) (i32.add (local.get $arg1) (local.get $arg3)))
          (local.get $dx)))
        (local.set $dh (i32.sub
          (call $gdi_line_map_y (local.get $dst) (i32.add (local.get $arg2) (local.get $arg4)))
          (local.get $dy)))
        (if (local.get $src_hdc)
          (then
            (if (i32.eqz (call $gdi_surface_descriptor (local.get $src_hdc) (local.get $src)))
              (then (local.set $src (i32.const 0))))
            (if (local.get $src)
              (then
                ;; cx/cy describe both rectangles in their own logical units.
                ;; Preserve the source extents before replacing its origins.
                (local.set $sw (i32.sub
                  (call $gdi_line_map_x (local.get $src) (i32.add (local.get $sx) (local.get $arg3)))
                  (call $gdi_line_map_x (local.get $src) (local.get $sx))))
                (local.set $sh (i32.sub
                  (call $gdi_line_map_y (local.get $src) (i32.add (local.get $sy) (local.get $arg4)))
                  (call $gdi_line_map_y (local.get $src) (local.get $sy))))
                (local.set $sx (call $gdi_line_map_x (local.get $src) (local.get $sx)))
                (local.set $sy (call $gdi_line_map_y (local.get $src) (local.get $sy))))))
          (else (local.set $src (i32.const 0))))
        (if (i32.and
              (i32.ne (i32.and
                (i32.xor (local.get $rop3) (i32.shr_u (local.get $rop3) (i32.const 2)))
                (i32.const 0x33)) (i32.const 0))
              (i32.eqz (local.get $src)))
          (then (local.set $ok (i32.const 0)))
          (else
            (call $gdi_blt_opaque_begin (local.get $arg0) (local.get $dw) (local.get $dh) (local.get $src)
              (local.get $sx) (local.get $sy) (local.get $sw) (local.get $sh) (local.get $rop3))
            (if (i32.and (i32.ne (local.get $src) (i32.const 0))
                  (i32.and (call $gdi_rop3_uses_source (local.get $rop3))
                    (i32.or (i32.ne (local.get $sw) (local.get $dw))
                      (i32.ne (local.get $sh) (local.get $dh)))))
              (then (local.set $ok (call $gdi_raster_stretch_blt
                (local.get $arg0) (local.get $src_hdc) (local.get $dst) (local.get $dx) (local.get $dy)
                (local.get $dw) (local.get $dh) (local.get $src)
                (local.get $sx) (local.get $sy) (local.get $sw) (local.get $sh)
                (local.get $pattern) (local.get $rop))))
              (else (local.set $ok (call $gdi_raster_bitblt
                (local.get $arg0) (local.get $src_hdc) (local.get $dst) (local.get $dx) (local.get $dy)
                (local.get $dw) (local.get $dh) (local.get $src)
                (local.get $sx) (local.get $sy) (local.get $pattern) (local.get $rop)))))))
        (call $gdi_blt_opaque_end (local.get $ok) (local.get $dx) (local.get $dy) (local.get $dw) (local.get $dh))
        (if (local.get $ok)
          (then
            (if (global.get $win16_in_call32)
              (then (drop (call $gdi_win16_autopresent_child_bitmap
                (local.get $arg0)))))
            (call $gdi_geometry_present (local.get $arg0) (local.get $dst)
              (local.get $dx) (local.get $dy)
              (i32.add (local.get $dx) (local.get $dw))
              (i32.add (local.get $dy) (local.get $dh))))))
      (else (local.set $ok (i32.const 0))))
    (i32.store offset=0 (global.get $reg_base) (local.get $ok))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 40))) (return)
  )

  ;; 159: PatBlt — hdc(arg0), x(arg1), y(arg2), w=[esp+16], h=[esp+20], rop=[esp+24]
  (func $handle_PatBlt (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $desc i32) (local $w i32) (local $h i32) (local $rop i32)
    (local $dx i32) (local $dy i32) (local $rop3 i32) (local $pattern i32) (local $ok i32)
    (local.set $w (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))))
    (local.set $h (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))))
    (local.set $rop (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))))
    (local.set $rop3 (i32.and (i32.shr_u (local.get $rop) (i32.const 16)) (i32.const 0xFF)))
    (local.set $desc (global.get $GDI_BLIT_DST_DESC))
    (if (call $gdi_surface_descriptor (local.get $arg0) (local.get $desc))
      (then
        (local.set $dx (call $gdi_line_map_x (local.get $desc) (local.get $arg1)))
        (local.set $dy (call $gdi_line_map_y (local.get $desc) (local.get $arg2)))
        ;; PatBlt dimensions are logical units, just like the origin.
        (local.set $w (i32.sub
          (call $gdi_line_map_x (local.get $desc) (i32.add (local.get $arg1) (local.get $w)))
          (local.get $dx)))
        (local.set $h (i32.sub
          (call $gdi_line_map_y (local.get $desc) (i32.add (local.get $arg2) (local.get $h)))
          (local.get $dy)))
        (if (i32.ne (i32.and
              (i32.xor (local.get $rop3) (i32.shr_u (local.get $rop3) (i32.const 2)))
              (i32.const 0x33)) (i32.const 0))
          (then (local.set $ok (i32.const 0)))
          (else
            (local.set $ok (call $gdi_raster_bitblt
              (local.get $arg0) (i32.const 0) (local.get $desc) (local.get $dx) (local.get $dy)
              (local.get $w) (local.get $h) (i32.const 0)
              (i32.const 0) (i32.const 0) (local.get $pattern) (local.get $rop)))))
        (if (local.get $ok)
          (then (call $gdi_geometry_present (local.get $arg0) (local.get $desc)
            (local.get $dx) (local.get $dy)
            (i32.add (local.get $dx) (local.get $w))
            (i32.add (local.get $dy) (local.get $h))))))
      (else (local.set $ok (i32.const 0))))
    (i32.store offset=0 (global.get $reg_base) (local.get $ok))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28))) (return)
  )

  ;; 160: CreateBitmap — nWidth(arg0), nHeight(arg1), nPlanes(arg2), nBitCount(arg3), lpBits(arg4)
  (func $handle_CreateBitmap (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $pixels i32) (local $len i32) (local $copy i32) (local $i i32) (local $handle i32)
    (block $done
      ;; Validate first, then use the canonical WORD-aligned input size.
      (br_if $done (i32.eqz (call $gdi_bitmap_plan_create_bitmap
        (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)
        (global.get $GDI_BITMAP_PLAN))))
      (local.set $len (i32.load offset=32 (global.get $GDI_BITMAP_PLAN)))
      ;; The owned bitmap rejects these sizes before reading any pixels.
      (br_if $done (i32.gt_u (local.get $len) (global.get $DIB_BACKING_BASE_SIZE)))
      (if (i32.and (i32.ne (local.get $arg4) (i32.const 0))
            (i32.ne (local.get $len) (i32.const 0)))
        (then
          (local.set $pixels (call $g2w_affine_span (local.get $arg4) (local.get $len)))
          (if (i32.eq (local.get $pixels) (global.get $NULL_SENTINEL))
            (then
              (if (i32.le_u (local.get $len)
                    (i32.sub (global.get $GUEST_SPAN_SCRATCH_SIZE) (global.get $guest_span_cursor)))
                (then (local.set $pixels (call $guest_span_in (local.get $arg4) (local.get $len))))
                (else
                  ;; Large shared inputs must not overflow the span arena.
                  (local.set $copy (call $heap_alloc (local.get $len)))
                  (br_if $done (i32.eqz (local.get $copy)))
                  (local.set $pixels (call $g2w_affine_span (local.get $copy) (local.get $len)))
                  (br_if $done (i32.eq (local.get $pixels) (global.get $NULL_SENTINEL)))
                  (loop $copy_pixels
                    (i32.store8 (i32.add (local.get $pixels) (local.get $i))
                      (call $gl8 (i32.add (local.get $arg4) (local.get $i))))
                    (local.set $i (i32.add (local.get $i) (i32.const 1)))
                    (br_if $copy_pixels (i32.lt_u (local.get $i) (local.get $len))))))))))
      (local.set $handle (call $gdi_bitmap_create_bitmap
        (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)
        (local.get $pixels))))
    (if (local.get $copy)
      (then (call $heap_free (local.get $copy)))
      (else (call $guest_span_release (local.get $pixels) (local.get $len))))
    (i32.store offset=0 (global.get $reg_base) (local.get $handle))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))) (return)
  )

  ;; 161: TextOutA — hdc(arg0), x(arg1), y(arg2), lpString(arg3), nCount(arg4)
  (func $handle_TextOutA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $text i32) (local $len i32) (local $copy_g i32) (local $i i32) (local $result i32)
    (block $done
      ;; Preserve canonical count validation; copy only a valid counted input.
      (if (i32.and (i32.ne (local.get $arg3) (i32.const 0))
            (i32.and (i32.gt_s (local.get $arg4) (i32.const 0))
              (i32.le_u (local.get $arg4) (i32.const 65536))))
        (then
          (local.set $len (local.get $arg4))
          (local.set $text (call $g2w_affine_span (local.get $arg3) (local.get $len)))
          (if (i32.eq (local.get $text) (global.get $NULL_SENTINEL))
            (then
              ;; A heap block also covers counts larger than the span arena.
              (local.set $copy_g (call $heap_alloc (local.get $len)))
              (br_if $done (i32.eqz (local.get $copy_g)))
              (local.set $text (call $g2w_affine_span (local.get $copy_g) (local.get $len)))
              (br_if $done (i32.eq (local.get $text) (global.get $NULL_SENTINEL)))
      (local.set $i (i32.const 0))
      (block $copy_text_done (loop $copy_text
        (br_if $copy_text_done (i32.ge_u (local.get $i) (local.get $len)))
        (i32.store8 (i32.add (local.get $text) (local.get $i))
          (call $gl8 (i32.add (local.get $arg3) (local.get $i))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $copy_text)))
            )))
        (else (local.set $text (call $g2w (local.get $arg3)))))
      (local.set $result (call $gdi_native_text_out
        (local.get $arg0) (local.get $arg1) (local.get $arg2)
        (local.get $text) (local.get $arg4) (i32.const 0))))
    (if (local.get $copy_g) (then (call $heap_free (local.get $copy_g))))
    (i32.store offset=0 (global.get $reg_base) (local.get $result))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
  )

  ;; 162: GetStockObject(index) → stock object handle (0x30010 + index).
  ;; Win98 exposes the classic selectors 0..8 and 10..17; 9 is reserved and
  ;; DC_BRUSH/DC_PEN (18/19) arrived later. Invalid selectors return NULL --
  ;; masking them used to alias values such as 32 to WHITE_BRUSH.
  (func $handle_GetStockObject (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (i32.or
          (i32.le_u (local.get $arg0) (i32.const 8))
          (i32.and (i32.ge_u (local.get $arg0) (i32.const 10))
                   (i32.le_u (local.get $arg0) (i32.const 17))))
      (then (i32.store offset=0 (global.get $reg_base) (i32.add (i32.const 0x30010) (local.get $arg0))))
      (else (i32.store offset=0 (global.get $reg_base) (i32.const 0))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; 163: GetObjectA
  (func $handle_GetObjectA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $record i32) (local $type i32) (local $dest i32) (local $len i32)
    (local.set $record (call $gdi_object_record (local.get $arg0)))
    (local.set $type (call $gdi_object_type (local.get $arg0)))
    ;; The caller's buffer may straddle two sparsely-backed guest pages, so the
    ;; writers below get a gathered copy that is put back afterwards. Nothing
    ;; here writes past the largest object struct, so the span is clamped.
    (if (local.get $arg2)
      (then
        (local.set $len (select (local.get $arg1) (i32.const 256)
          (i32.lt_u (local.get $arg1) (i32.const 256))))
        (local.set $dest (call $guest_span_in (local.get $arg2) (local.get $len)))))
    ;; A zero-length gather is NULL; it is not the caller's NULL sizing form.
    (if (i32.and (i32.ne (local.get $arg2) (i32.const 0))
          (i32.eqz (local.get $arg1)))
      (then
        (i32.store (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
        (return)))
    ;; A memory DC's initial monochrome bitmap is a stock handle without
    ;; an allocated record. It still has the ordinary BITMAP contract.
    (if (i32.and (i32.eq (local.get $type) (i32.const 3))
          (i32.eqz (local.get $record)))
      (then
        (i32.store (global.get $reg_base) (i32.const 24))
        (if (local.get $arg2)
          (then
            (if (i32.lt_u (local.get $arg1) (i32.const 24))
              (then (i32.store (global.get $reg_base) (i32.const 0)))
              (else
                (memory.fill (local.get $dest) (i32.const 0) (i32.const 24))
                (i32.store offset=4 (local.get $dest) (i32.const 1))
                (i32.store offset=8 (local.get $dest) (i32.const 1))
                (i32.store offset=12 (local.get $dest) (i32.const 2))
                (i32.store16 offset=16 (local.get $dest) (i32.const 1))
                (i32.store16 offset=18 (local.get $dest) (i32.const 1))))))
        (call $guest_span_writeback (local.get $arg2) (local.get $dest) (local.get $len))
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
        (return)))
    ;; A palette's object is one WORD, its entry count: MFC's
    ;; CPalette::GetEntryCount is GetObject(hpal, sizeof(WORD), &n).
    (if (i32.or (i32.eq (local.get $arg0) (i32.const 0x3001F))
                (i32.ne (call $gdi_palette_record (local.get $arg0)) (i32.const 0)))
      (then
        (if (i32.eqz (local.get $arg2))
          (then (i32.store offset=0 (global.get $reg_base) (i32.const 2)))
          (else (if (i32.ge_u (local.get $arg1) (i32.const 2))
            (then
              (i32.store16 (local.get $dest) (call $gdi_palette_count (local.get $arg0)))
              (i32.store offset=0 (global.get $reg_base) (i32.const 2)))
            (else (i32.store offset=0 (global.get $reg_base) (i32.const 0))))))
        (call $guest_span_writeback (local.get $arg2) (local.get $dest) (local.get $len))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
        (return)))
    (if (i32.eq (local.get $type) (i32.const 4))
      (then (i32.store offset=0 (global.get $reg_base) (call $gdi_font_write_logfont (local.get $arg0)
        (local.get $dest)
        (local.get $arg1) (i32.const 0))))
      (else (if (i32.or (i32.eq (local.get $type) (i32.const 1))
            (i32.eq (local.get $type) (i32.const 2)))
        (then (i32.store offset=0 (global.get $reg_base) (call $gdi_object_write_pen_brush
          (local.get $arg0) (local.get $dest) (local.get $arg1))))
        (else (i32.store offset=0 (global.get $reg_base) (call $gdi_bitmap_write_object
          (local.get $record) (local.get $dest) (local.get $arg1)))))))
    (call $guest_span_writeback (local.get $arg2) (local.get $dest) (local.get $len))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))) (return)
  )

  ;; 164: GetTextMetricsA — queries host for font-aware metrics
  (func $handle_GetTextMetricsA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $w i32) (local $packed i32) (local $h i32) (local $aveW i32)
    ;; Every field below is written through $w, so the buffer is gathered once
    ;; and put back whole — a TEXTMETRICA astride two sparse pages included.
    (local.set $w (call $guest_span_in (local.get $arg1) (i32.const 56)))
    (if (call $gdi_bitmap_text_metrics_write
          (local.get $arg0) (local.get $w) (i32.const 0))
      (then
        (call $guest_span_writeback (local.get $arg1) (local.get $w) (i32.const 56))
        (i32.store offset=0 (global.get $reg_base) (i32.const 1))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
        (return)))
    (local.set $packed (call $host_get_text_metrics (local.get $arg0))) ;; hdc
    (local.set $h (i32.and (local.get $packed) (i32.const 0xFFFF)))
    (local.set $aveW (i32.shr_u (local.get $packed) (i32.const 16)))
    (call $zero_memory (local.get $w) (i32.const 56))
    (i32.store offset=0 (local.get $w) (local.get $h))                               ;; tmHeight
    (i32.store offset=4 (local.get $w) (i32.sub (local.get $h) (i32.const 3)))       ;; tmAscent ~= h-3
    (i32.store offset=8 (local.get $w) (i32.const 3))                                ;; tmDescent = 3
    (i32.store offset=20 (local.get $w) (local.get $aveW))                           ;; tmAveCharWidth
    (i32.store offset=24 (local.get $w) (i32.mul (local.get $aveW) (i32.const 2)))   ;; tmMaxCharWidth ~= 2*ave
    (i32.store offset=28 (local.get $w) (i32.const 400))                             ;; tmWeight = FW_NORMAL
    (i32.store offset=36 (local.get $w) (i32.const 96))                              ;; tmDigitizedAspectX
    (i32.store offset=40 (local.get $w) (i32.const 96))                              ;; tmDigitizedAspectY
    ;; TEXTMETRICA byte fields start at +44 (after tmDigitizedAspectY at +40)
    (i32.store8 (i32.add (local.get $w) (i32.const 44)) (i32.const 32))              ;; tmFirstChar = 0x20
    (i32.store8 (i32.add (local.get $w) (i32.const 45)) (i32.const 255))             ;; tmLastChar = 0xFF
    (i32.store8 (i32.add (local.get $w) (i32.const 46)) (i32.const 31))              ;; tmDefaultChar
    (i32.store8 (i32.add (local.get $w) (i32.const 47)) (i32.const 32))              ;; tmBreakChar = ' '
    (i32.store8 (i32.add (local.get $w) (i32.const 51)) (i32.const 0x26))            ;; tmPitchAndFamily
    (i32.store8 (i32.add (local.get $w) (i32.const 52))
      (call $gdi_dc_text_charset (local.get $arg0)))                                 ;; tmCharSet
    (call $guest_span_writeback (local.get $arg1) (local.get $w) (i32.const 56))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))) (return)
  )

  ;; GetCharWidthA(hdc, first, last, widths) — fill INT widths for a range.
  (func $handle_GetCharWidthA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (call $handle_GetCharWidth32A
      (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $arg3) (local.get $arg4) (local.get $name_ptr))
  )

  ;; OUTLINETEXTMETRIC strings are stored after the fixed 32-bit structure.
  ;; Although wingdi.h declares the final four members as pointers, Win32 GDI
  ;; writes byte offsets from the beginning of the caller's buffer. Keep the
  ;; virtual LOGFONT name here rather than exposing the open font which backs
  ;; it (for example, the vendored Liberation Sans file mounted as ARIAL.TTF).
  (func $gdi_otm_copy_name (param $out i32) (param $text i32)
        (param $length i32) (param $wide i32)
    (local $i i32) (local $ch i32)
    (block $done (loop $copy
      (br_if $done (i32.ge_u (local.get $i) (local.get $length)))
      (local.set $ch (i32.load8_u (i32.add (local.get $text) (local.get $i))))
      (if (local.get $wide)
        (then (i32.store16
          (i32.add (local.get $out) (i32.mul (local.get $i) (i32.const 2)))
          (local.get $ch)))
        (else (i32.store8 (i32.add (local.get $out) (local.get $i))
          (local.get $ch))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $copy)))
    ;; The whole destination is zero-filled first, so the terminator which
    ;; follows this bounded copy is already present.
  )

  ;; Write the embedded TEXTMETRICA/W from the same TrueType helpers used by
  ;; GetTextMetrics and text layout. `out` is a WASM address.
  (func $gdi_otm_write_textmetric (param $out i32) (param $data i32)
        (param $size i32) (param $ppem i32) (param $hdc i32) (param $wide i32)
    (local $first i32) (local $last i32) (local $italic i32) (local $pitch i32)
    (i32.store (local.get $out)
      (call $tt_tm_height (local.get $data) (local.get $size) (local.get $ppem)))
    (i32.store offset=4 (local.get $out)
      (call $tt_tm_ascent (local.get $data) (local.get $size) (local.get $ppem)))
    (i32.store offset=8 (local.get $out)
      (call $tt_tm_descent (local.get $data) (local.get $size) (local.get $ppem)))
    (i32.store offset=12 (local.get $out)
      (call $tt_tm_internal_leading
        (local.get $data) (local.get $size) (local.get $ppem)))
    (i32.store offset=16 (local.get $out)
      (call $tt_tm_external_leading
        (local.get $data) (local.get $size) (local.get $ppem)))
    (i32.store offset=20 (local.get $out)
      (call $tt_tm_ave_char_width
        (local.get $data) (local.get $size) (local.get $ppem)))
    (i32.store offset=24 (local.get $out)
      (call $tt_tm_max_char_width
        (local.get $data) (local.get $size) (local.get $ppem)))
    (i32.store offset=28 (local.get $out)
      (call $tt_tm_weight (local.get $data) (local.get $size)))
    ;; tmOverhang is zero for a natively realized outline face. The display
    ;; target is the emulator's square-pixel 96-DPI MM_TEXT device.
    (i32.store offset=36 (local.get $out) (i32.const 96))
    (i32.store offset=40 (local.get $out) (i32.const 96))
    (local.set $first (call $tt_tm_first_char (local.get $data) (local.get $size)))
    (local.set $last (call $tt_tm_last_char (local.get $data) (local.get $size)))
    (local.set $italic (call $tt_is_italic (local.get $data) (local.get $size)))
    (local.set $pitch (call $tt_tm_pitch_and_family (local.get $data) (local.get $size)))
    (if (local.get $wide)
      (then
        (i32.store16 offset=44 (local.get $out) (local.get $first))
        (i32.store16 offset=46 (local.get $out) (local.get $last))
        (i32.store16 offset=48 (local.get $out) (i32.const 0x1F))
        (i32.store16 offset=50 (local.get $out) (i32.const 0x20))
        (i32.store8 offset=52 (local.get $out) (local.get $italic))
        (i32.store8 offset=55 (local.get $out) (local.get $pitch))
        (i32.store8 offset=56 (local.get $out)
          (call $gdi_dc_text_charset (local.get $hdc))))
      (else
        (i32.store8 offset=44 (local.get $out)
          (select (local.get $first) (i32.const 0xFF)
            (i32.le_u (local.get $first) (i32.const 0xFF))))
        (i32.store8 offset=45 (local.get $out)
          (select (local.get $last) (i32.const 0xFF)
            (i32.le_u (local.get $last) (i32.const 0xFF))))
        (i32.store8 offset=46 (local.get $out) (i32.const 0x1F))
        (i32.store8 offset=47 (local.get $out) (i32.const 0x20))
        (i32.store8 offset=48 (local.get $out) (local.get $italic))
        (i32.store8 offset=51 (local.get $out) (local.get $pitch))
        (i32.store8 offset=52 (local.get $out)
          (call $gdi_dc_text_charset (local.get $hdc)))))
  )

  ;; Shared GetOutlineTextMetrics implementation. Win32's fixed structures are
  ;; 212 bytes for A and 216 bytes for W under the documented 32-bit default
  ;; packing. The returned required size additionally includes four bounded
  ;; strings. Family/face preserve the selected virtual face; style/full name
  ;; are derived from the actual face's table-backed weight/italic selection.
  (func $gdi_outline_text_metrics (param $hdc i32) (param $cb i32)
        (param $buffer i32) (param $wide i32) (result i32)
    (local $packed i32) (local $face i32) (local $ppem i32)
    (local $data i32) (local $size i32) (local $dc i32) (local $font i32)
    (local $name i32) (local $name_len i32) (local $style i32)
    (local $style_len i32) (local $full_len i32) (local $unit i32)
    (local $base i32) (local $required i32) (local $out i32)
    (local $shift i32) (local $cursor i32) (local $family_off i32)
    (local $face_off i32) (local $style_off i32) (local $full_off i32)
    (local $os2 i32) (local $head i32) (local $post i32) (local $i i32)
    (local $typo_ascent i32) (local $typo_descent i32) (local $typo_gap i32)

    (local.set $packed (call $tt_gdi_index_face (local.get $hdc)))
    (if (i32.eqz (local.get $packed)) (then (return (i32.const 0))))
    (local.set $face
      (i32.sub (i32.and (local.get $packed) (i32.const 0xFFFF)) (i32.const 1)))
    (local.set $ppem (i32.shr_u (local.get $packed) (i32.const 16)))
    (local.set $data (call $tt_face_data (local.get $face)))
    (local.set $size (call $tt_face_size (local.get $face)))
    (if (i32.or (i32.eqz (local.get $data)) (i32.le_s (local.get $size) (i32.const 0)))
      (then (return (i32.const 0))))

    (local.set $dc (call $gdi_dc_state_entry (local.get $hdc) (i32.const 0)))
    (if (i32.eqz (local.get $dc)) (then (return (i32.const 0))))
    (local.set $font (load.field.memarg GdiDcState font (local.get $dc)))
    (local.set $name (call $gdi_font_face (local.get $font)))
    (if (i32.eqz (local.get $name)) (then (return (i32.const 0))))
    (local.set $name_len (call $strlen (local.get $name)))
    (if (i32.or (i32.eqz (local.get $name_len))
          (i32.gt_u (local.get $name_len) (i32.const 31)))
      (then (return (i32.const 0))))

    (if (i32.ge_s (call $tt_tm_weight (local.get $data) (local.get $size))
          (i32.const 700))
      (then
        (if (call $tt_is_italic (local.get $data) (local.get $size))
          (then
            (local.set $style (region.addr $STRING_CONSTANTS 0x1B4))
            (local.set $style_len (i32.const 11)))
          (else
            (local.set $style (region.addr $STRING_CONSTANTS 0x1A8))
            (local.set $style_len (i32.const 4)))))
      (else
        (if (call $tt_is_italic (local.get $data) (local.get $size))
          (then
            (local.set $style (region.addr $STRING_CONSTANTS 0x1AD))
            (local.set $style_len (i32.const 6)))
          (else
            (local.set $style (region.addr $STRING_CONSTANTS 0x1A0))
            (local.set $style_len (i32.const 7))))))
    (local.set $full_len (local.get $name_len))
    (if (i32.ne (local.get $style_len) (i32.const 7))
      (then (local.set $full_len
        (i32.add (i32.add (local.get $name_len) (i32.const 1))
          (local.get $style_len)))))

    (local.set $unit (select (i32.const 2) (i32.const 1) (local.get $wide)))
    (local.set $base (select (i32.const 216) (i32.const 212) (local.get $wide)))
    (local.set $required
      (i32.add (local.get $base)
        (i32.mul (local.get $unit)
          (i32.add
            (i32.add (i32.add (local.get $name_len) (i32.const 1))
              (i32.add (local.get $name_len) (i32.const 1)))
            (i32.add (i32.add (local.get $style_len) (i32.const 1))
              (i32.add (local.get $full_len) (i32.const 1)))))))
    ;; The documented sizing form ignores cbData and writes nothing.
    (if (i32.eqz (local.get $buffer)) (then (return (local.get $required))))
    ;; A short buffer is a failed call. Validate the entire span before the
    ;; first write so invalid and short calls leave caller canaries untouched.
    (if (i32.lt_u (local.get $cb) (local.get $required))
      (then (return (i32.const 0))))
    ;; Preflight every byte before acquiring a gathered span. An affine-span
    ;; miss can mean valid nonadjacent pages, so it alone cannot reject output.
    (if (i64.gt_u
          (i64.add (i64.extend_i32_u (local.get $buffer))
            (i64.extend_i32_u (local.get $required)))
          (i64.const 0x100000000))
      (then (return (i32.const 0))))
    (local.set $i (i32.const 0))
    (block $output_valid (loop $validate_output
      (br_if $output_valid (i32.ge_u (local.get $i) (local.get $required)))
      ;; Shared bytes have no linear mapping. The gathered span reads them
      ;; through the heap authority before any output is written back.
      (if (i32.eqz (i32.or
            (call $shared_heap_address (i32.add (local.get $buffer) (local.get $i)))
            (call $guest_addr_mapped (i32.add (local.get $buffer) (local.get $i)))))
        (then (return (i32.const 0))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $validate_output)))
    (local.set $out (call $guest_span_in (local.get $buffer) (local.get $required)))
    (memory.fill (local.get $out) (i32.const 0) (local.get $required))

    ;; otmSize describes the fixed OUTLINETEXTMETRIC structure itself; the
    ;; function return includes the additional trailing strings.
    (i32.store (local.get $out) (local.get $base))
    (call $gdi_otm_write_textmetric (i32.add (local.get $out) (i32.const 4))
      (local.get $data) (local.get $size) (local.get $ppem)
      (local.get $hdc) (local.get $wide))
    (local.set $shift (select (i32.const 4) (i32.const 0) (local.get $wide)))
    (local.set $os2 (call $tt_table_off (local.get $data) (local.get $size)
      (i32.const 0x4F532F32)))
    (local.set $head (call $tt_table_off (local.get $data) (local.get $size)
      (i32.const 0x68656164)))
    (local.set $post (call $tt_table_off (local.get $data) (local.get $size)
      (i32.const 0x706F7374)))

    ;; PANOSE is ten bytes at OS/2+32. Missing optional tables stay zero.
    (if (local.get $os2)
      (then
        (local.set $i (i32.const 0))
        (block $panose_done (loop $panose
          (br_if $panose_done (i32.ge_u (local.get $i) (i32.const 10)))
          (i32.store8
            (i32.add (local.get $out)
              (i32.add (i32.add (i32.const 61) (local.get $shift)) (local.get $i)))
            (call $tt_u8 (local.get $data) (local.get $size)
              (i32.add (local.get $os2) (i32.add (i32.const 32) (local.get $i)))))
          (local.set $i (i32.add (local.get $i) (i32.const 1)))
          (br $panose)))
        (i32.store (i32.add (local.get $out)
            (i32.add (i32.const 72) (local.get $shift)))
          (call $tt_os2_u16 (local.get $data) (local.get $size) (i32.const 62)))
        (i32.store (i32.add (local.get $out)
            (i32.add (i32.const 76) (local.get $shift)))
          (call $tt_os2_u16 (local.get $data) (local.get $size) (i32.const 8)))
        (local.set $typo_ascent
          (call $tt_os2_s16 (local.get $data) (local.get $size) (i32.const 68)))
        (local.set $typo_descent
          (call $tt_os2_s16 (local.get $data) (local.get $size) (i32.const 70)))
        (local.set $typo_gap
          (call $tt_os2_s16 (local.get $data) (local.get $size) (i32.const 72)))))
    (if (i32.eqz (local.get $os2))
      (then
        (local.set $typo_ascent (call $tt_ascender (local.get $data) (local.get $size)))
        (local.set $typo_descent (call $tt_descender (local.get $data) (local.get $size)))
        (local.set $typo_gap (call $tt_line_gap (local.get $data) (local.get $size)))))

    ;; The slope pair is the documented vertical default. italicAngle is read
    ;; from post's signed 16.16 value and converted to tenths of a degree.
    (i32.store (i32.add (local.get $out)
        (i32.add (i32.const 80) (local.get $shift))) (i32.const 1))
    (if (local.get $post)
      (then
        (i32.store (i32.add (local.get $out)
            (i32.add (i32.const 88) (local.get $shift)))
          (i32.shr_s (i32.mul
              (call $tt_u32 (local.get $data) (local.get $size)
                (i32.add (local.get $post) (i32.const 4)))
              (i32.const 10))
            (i32.const 16)))))
    (i32.store (i32.add (local.get $out)
        (i32.add (i32.const 92) (local.get $shift)))
      (call $tt_units_per_em (local.get $data) (local.get $size)))
    (i32.store (i32.add (local.get $out)
        (i32.add (i32.const 96) (local.get $shift))) (local.get $typo_ascent))
    (i32.store (i32.add (local.get $out)
        (i32.add (i32.const 100) (local.get $shift))) (local.get $typo_descent))
    (i32.store (i32.add (local.get $out)
        (i32.add (i32.const 104) (local.get $shift))) (local.get $typo_gap))
    ;; Microsoft documents otmsCapEmHeight and otmsXHeight as unsupported;
    ;; they deliberately remain zero instead of exposing newer OS/2 fields.

    (if (local.get $head)
      (then
        (i32.store (i32.add (local.get $out)
            (i32.add (i32.const 116) (local.get $shift)))
          (call $tt_s16 (local.get $data) (local.get $size)
            (i32.add (local.get $head) (i32.const 36))))
        (i32.store (i32.add (local.get $out)
            (i32.add (i32.const 120) (local.get $shift)))
          (call $tt_s16 (local.get $data) (local.get $size)
            (i32.add (local.get $head) (i32.const 38))))
        (i32.store (i32.add (local.get $out)
            (i32.add (i32.const 124) (local.get $shift)))
          (call $tt_s16 (local.get $data) (local.get $size)
            (i32.add (local.get $head) (i32.const 40))))
        (i32.store (i32.add (local.get $out)
            (i32.add (i32.const 128) (local.get $shift)))
          (call $tt_s16 (local.get $data) (local.get $size)
            (i32.add (local.get $head) (i32.const 42))))
        (i32.store (i32.add (local.get $out)
            (i32.add (i32.const 144) (local.get $shift)))
          (call $tt_u16 (local.get $data) (local.get $size)
            (i32.add (local.get $head) (i32.const 46))))))
    (i32.store (i32.add (local.get $out)
        (i32.add (i32.const 132) (local.get $shift)))
      (call $tt_ascender (local.get $data) (local.get $size)))
    (i32.store (i32.add (local.get $out)
        (i32.add (i32.const 136) (local.get $shift)))
      (call $tt_descender (local.get $data) (local.get $size)))
    (i32.store (i32.add (local.get $out)
        (i32.add (i32.const 140) (local.get $shift)))
      (call $tt_line_gap (local.get $data) (local.get $size)))

    (if (local.get $os2)
      (then
        (i32.store (i32.add (local.get $out)
            (i32.add (i32.const 148) (local.get $shift)))
          (call $tt_os2_s16 (local.get $data) (local.get $size) (i32.const 10)))
        (i32.store (i32.add (local.get $out)
            (i32.add (i32.const 152) (local.get $shift)))
          (call $tt_os2_s16 (local.get $data) (local.get $size) (i32.const 12)))
        (i32.store (i32.add (local.get $out)
            (i32.add (i32.const 156) (local.get $shift)))
          (call $tt_os2_s16 (local.get $data) (local.get $size) (i32.const 14)))
        (i32.store (i32.add (local.get $out)
            (i32.add (i32.const 160) (local.get $shift)))
          (call $tt_os2_s16 (local.get $data) (local.get $size) (i32.const 16)))
        (i32.store (i32.add (local.get $out)
            (i32.add (i32.const 164) (local.get $shift)))
          (call $tt_os2_s16 (local.get $data) (local.get $size) (i32.const 18)))
        (i32.store (i32.add (local.get $out)
            (i32.add (i32.const 168) (local.get $shift)))
          (call $tt_os2_s16 (local.get $data) (local.get $size) (i32.const 20)))
        (i32.store (i32.add (local.get $out)
            (i32.add (i32.const 172) (local.get $shift)))
          (call $tt_os2_s16 (local.get $data) (local.get $size) (i32.const 22)))
        (i32.store (i32.add (local.get $out)
            (i32.add (i32.const 176) (local.get $shift)))
          (call $tt_os2_s16 (local.get $data) (local.get $size) (i32.const 24)))
        (i32.store (i32.add (local.get $out)
            (i32.add (i32.const 180) (local.get $shift)))
          (call $tt_os2_s16 (local.get $data) (local.get $size) (i32.const 26)))
        (i32.store (i32.add (local.get $out)
            (i32.add (i32.const 184) (local.get $shift)))
          (call $tt_os2_s16 (local.get $data) (local.get $size) (i32.const 28)))))
    (if (local.get $post)
      (then
        (i32.store (i32.add (local.get $out)
            (i32.add (i32.const 188) (local.get $shift)))
          (call $tt_s16 (local.get $data) (local.get $size)
            (i32.add (local.get $post) (i32.const 10))))
        (i32.store (i32.add (local.get $out)
            (i32.add (i32.const 192) (local.get $shift)))
          (call $tt_s16 (local.get $data) (local.get $size)
            (i32.add (local.get $post) (i32.const 8))))))

    (local.set $cursor (local.get $base))
    (local.set $family_off (local.get $cursor))
    (call $gdi_otm_copy_name (i32.add (local.get $out) (local.get $cursor))
      (local.get $name) (local.get $name_len) (local.get $wide))
    (local.set $cursor (i32.add (local.get $cursor)
      (i32.mul (i32.add (local.get $name_len) (i32.const 1)) (local.get $unit))))
    (local.set $face_off (local.get $cursor))
    (call $gdi_otm_copy_name (i32.add (local.get $out) (local.get $cursor))
      (local.get $name) (local.get $name_len) (local.get $wide))
    (local.set $cursor (i32.add (local.get $cursor)
      (i32.mul (i32.add (local.get $name_len) (i32.const 1)) (local.get $unit))))
    (local.set $style_off (local.get $cursor))
    (call $gdi_otm_copy_name (i32.add (local.get $out) (local.get $cursor))
      (local.get $style) (local.get $style_len) (local.get $wide))
    (local.set $cursor (i32.add (local.get $cursor)
      (i32.mul (i32.add (local.get $style_len) (i32.const 1)) (local.get $unit))))
    (local.set $full_off (local.get $cursor))
    (call $gdi_otm_copy_name (i32.add (local.get $out) (local.get $cursor))
      (local.get $name) (local.get $name_len) (local.get $wide))
    (if (i32.ne (local.get $style_len) (i32.const 7))
      (then
        (if (local.get $wide)
          (then (i32.store16
            (i32.add (local.get $out)
              (i32.add (local.get $cursor) (i32.mul (local.get $name_len) (i32.const 2))))
            (i32.const 0x20)))
          (else (i32.store8
            (i32.add (local.get $out) (i32.add (local.get $cursor) (local.get $name_len)))
            (i32.const 0x20))))
        (call $gdi_otm_copy_name
          (i32.add (local.get $out)
            (i32.add (local.get $cursor)
              (i32.mul (i32.add (local.get $name_len) (i32.const 1)) (local.get $unit))))
          (local.get $style) (local.get $style_len) (local.get $wide))))

    (i32.store (i32.add (local.get $out)
        (i32.add (i32.const 196) (local.get $shift))) (local.get $family_off))
    (i32.store (i32.add (local.get $out)
        (i32.add (i32.const 200) (local.get $shift))) (local.get $face_off))
    (i32.store (i32.add (local.get $out)
        (i32.add (i32.const 204) (local.get $shift))) (local.get $style_off))
    (i32.store (i32.add (local.get $out)
        (i32.add (i32.const 208) (local.get $shift))) (local.get $full_off))
    (call $guest_span_writeback (local.get $buffer) (local.get $out) (local.get $required))
    (local.get $required))

  (func $handle_GetOutlineTextMetricsA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_outline_text_metrics
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (i32.const 0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))))

  (func $handle_GetOutlineTextMetricsW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_outline_text_metrics
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (i32.const 1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))))

  ;; 165: GetTextExtentPointA — font-aware text measurement via host
  (func $handle_GetTextExtentPointA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (call $handle_GetTextExtentPoint32A
      (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $arg3) (local.get $arg4) (local.get $name_ptr))
  )

  ;; 166: GetTextCharset(hdc) — charset of the selected realized font.
  (func $handle_GetTextCharset (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_text_charset (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))  ;; stdcall, 1 arg
  )

  ;; GetFontLanguageInfo reports the selected realized face, including kerning.
  (func $handle_GetFontLanguageInfo (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $tt_gdi_font_language_info (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  ;; GetTextCharsetInfo(hdc, lpSig, flags). Raster fonts have no Unicode range
  ;; signature; preserve the selected font's charset rather than forcing ANSI.
  (func $handle_GetTextCharsetInfo (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $i i32)
    (if (local.get $arg1)
      (then
        (loop $zero_signature
          (call $gs8 (i32.add (local.get $arg1) (local.get $i)) (i32.const 0))
          (local.set $i (i32.add (local.get $i) (i32.const 1)))
          (br_if $zero_signature (i32.lt_u (local.get $i) (i32.const 24))))))
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_text_charset (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
  )

  ;; TranslateCharsetInfo(src, CHARSETINFO*, flags) — ANSI/Western defaults.
  (func $handle_TranslateCharsetInfo (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $i i32)
    (if (local.get $arg1)
      (then
        ;; The caller's CHARSETINFO may live in the shared guest heap.
        (loop $zero_charset_info
          (call $gs8 (i32.add (local.get $arg1) (local.get $i)) (i32.const 0))
          (local.set $i (i32.add (local.get $i) (i32.const 1)))
          (br_if $zero_charset_info (i32.lt_u (local.get $i) (i32.const 32))))
        (call $getcursorpos_store_long (local.get $arg1) (i32.const 0))       ;; ciCharset = ANSI_CHARSET
        (call $getcursorpos_store_long (i32.add (local.get $arg1) (i32.const 4)) (i32.const 1252)))) ;; ciACP
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
  )

  ;; GetTextFaceA(hdc, cch, face) — report the selected font face.
  ;; We do not expose host font names here; use a stable Win32-compatible face.
  (func $handle_GetTextFaceA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_font_write_text_face
      (local.get $arg0) (local.get $arg1)
      (local.get $arg2)
      (i32.const 0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
  )

  ;; 167: CreateFontIndirectA — LOGFONT at arg0
  (func $handle_CreateFontIndirectA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $lf i32) (local $handle i32)
    ;; Keep fields and the inline face together across sparse guest pages.
    ;; Preserve the existing null-input sentinel behavior.
    (local.set $lf (if (result i32) (local.get $arg0)
      (then (call $guest_span_in (local.get $arg0) (i32.const 60)))
      (else (call $g2w (local.get $arg0)))))
    ;; LOGFONT: lfHeight(+0), lfWeight(+16), lfItalic(+20), lfFaceName(+28)
    (local.set $handle (call $gdi_font_create
      (i32.load (local.get $lf))                              ;; height
      (i32.load (i32.add (local.get $lf) (i32.const 16)))    ;; weight
      (i32.load8_u (i32.add (local.get $lf) (i32.const 20))) ;; italic
      (i32.add (local.get $lf) (i32.const 28))               ;; faceName WASM ptr
    ))
    (call $gdi_font_set_width (local.get $handle)
      (i32.load offset=4 (local.get $lf)))
    (call $gdi_font_set_pitch_and_family (local.get $handle)
      (i32.load8_u offset=27 (local.get $lf)))
    (call $gdi_font_set_charset (local.get $handle)
      (i32.load8_u offset=23 (local.get $lf)))
    (call $gdi_bitmap_font_bind (local.get $handle)
      (i32.add (local.get $lf) (i32.const 28)))
    (call $guest_span_release (local.get $lf) (i32.const 60))
    (i32.store offset=0 (global.get $reg_base) (local.get $handle))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))) (return)
  )

  ;; 168: CreateFontA — 14 params on stack
  (func $handle_CreateFontA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $handle i32) (local $weight i32) (local $italic i32) (local $face i32)
    (local $input i32) (local $source i32) (local $length i32) (local $unit i32)
    (local $copy i32) (local $i i32)
    ;; CreateFontA takes fourteen arguments, so argument n sits at esp+4n:
    ;; nHeight is arg0, fnWeight is the 5th at esp+20, fdwItalic the 6th at
    ;; esp+24, and lpszFace the 14th at esp+56. These offsets used to be one
    ;; slot short each, which read weight out of nOrientation and the face
    ;; name out of fdwPitchAndFamily — always zero, so every CreateFontA font
    ;; was nameless and fell back to a stock face at its own size. fontview's
    ;; 30-point headline is drawn with this call.
    (local.set $weight (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))))
    (local.set $italic (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))))

    ;; Gather only the bytes the raw-pointer consumers can inspect. ANSI
    ;; copying/binding reads at most 32 bytes; sfnt family records have a
    ;; uint16 byte length and can compare 65535 WCHARs plus the terminator.
    (local.set $input (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 56))))
    (local.set $source (call $g2w (local.get $input)))
    (if (local.get $input) (then
      (block $face_end (loop $face_length
        (local.set $unit (call $gl8 (i32.add (local.get $input) (local.get $length))))
        (local.set $length (i32.add (local.get $length) (i32.const 1)))
        (br_if $face_end (i32.eqz (local.get $unit)))
        (br_if $face_length (i32.lt_u (local.get $length) (i32.const 32)))))
      (local.set $source (call $g2w_affine_span (local.get $input) (local.get $length)))
      (if (i32.eq (local.get $source) (global.get $NULL_SENTINEL)) (then
        (if (i32.le_u (local.get $length)
              (i32.sub (global.get $GUEST_SPAN_SCRATCH_SIZE) (global.get $guest_span_cursor)))
          (then (local.set $source (call $guest_span_in (local.get $input) (local.get $length))))
          (else
            ;; An existing span lease or a long sfnt name must not overflow
            ;; the arena. This temporary never becomes the font's owned face.
            (local.set $copy (call $heap_alloc (local.get $length)))
            (if (i32.eqz (local.get $copy)) (then
              (i32.store (global.get $reg_base) (i32.const 0))
              (i32.store offset=16 (global.get $reg_base)
                (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 60)))
              (return)))
            (local.set $source (call $g2w (local.get $copy)))
            (loop $face_copy
              (i32.store8 (i32.add (local.get $source) (local.get $i))
                (call $gl8 (i32.add (local.get $input) (local.get $i))))
              (local.set $i (i32.add (local.get $i) (i32.const 1)))
              (br_if $face_copy (i32.lt_u (local.get $i) (local.get $length))))))))))
    (local.set $face (local.get $source))
    (local.set $handle (call $gdi_font_create
      (local.get $arg0)                                              ;; height
      (local.get $weight)                                            ;; weight
      (local.get $italic)                                            ;; italic
      (local.get $face)                                              ;; faceName
    ))
    (call $gdi_font_set_width (local.get $handle)
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))
    (call $gdi_font_set_pitch_and_family (local.get $handle)
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 52))))
    (call $gdi_font_set_charset (local.get $handle)
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 36))))
    (call $gdi_bitmap_font_bind (local.get $handle) (local.get $face))

    (if (local.get $copy)
      (then (call $heap_free (local.get $copy)))
      (else (call $guest_span_release (local.get $source) (local.get $length))))
    (i32.store offset=0 (global.get $reg_base) (local.get $handle))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 60))) (return)
  )

  ;; CreateDC("DISPLAY", ...) is the ordinary way to ask for a screen DC when
  ;; there is no window yet — Pawn uses one only to read LOGPIXELSY before
  ;; sizing its piece font. Handing that caller the printer page made
  ;; GetDeviceCaps answer 300 dpi, and every point size came out 3.1x too
  ;; large. Case-insensitive compare of "display" as two dwords; byte 7 must be
  ;; the terminator, so its OR mask is zero.
  (func $gdi_driver_is_display (param $name i32) (result i32)
    ;; Keep each DWORD address in guest space.
    (if (i32.eqz (local.get $name)) (then (return (i32.const 0))))
    ;; gl32 also gathers a DWORD crossing nonadjacent backing.
    (i32.and
      (i32.eq (i32.or (call $gl32 (local.get $name)) (i32.const 0x20202020))
              (i32.const 0x70736964))                      ;; "disp"
      (i32.eq (i32.or (call $gl32 (i32.add (local.get $name) (i32.const 4))) (i32.const 0x00202020))
              (i32.const 0x0079616C))))                    ;; "lay\0"

  ;; CreateDCA(lpszDriver, lpszDevice, lpszOutput, lpInitData) — 4 args stdcall.
  ;; Allocate a WAT-owned printable Letter page and tag it for printer caps.
  (func $handle_CreateDCA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (call $gdi_driver_is_display (local.get $arg0))
      (then
        (i32.store offset=0 (global.get $reg_base) (call $host_alloc_screen_dc))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    (global.set $printer_hdc (call $gdi_printer_dc_alloc))
    (i32.store offset=0 (global.get $reg_base) (global.get $printer_hdc))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
  )

  ;; Browser print submission is synchronous, so the callback is advisory and
  ;; never needed while blocked in a spooler. It still requires the live print DC.
  (func $handle_SetAbortProc (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (i32.and
          (i32.ne (global.get $printer_hdc) (i32.const 0))
          (i32.eq (local.get $arg0) (global.get $printer_hdc)))
      (then (i32.store offset=0 (global.get $reg_base) (i32.const 1)))
      (else (i32.store offset=0 (global.get $reg_base) (i32.const -1)))) ;; SP_ERROR
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
  )

  ;; ExtEscape(hdc, nEscape, cbInput, lpszInData, cbOutput, lpszOutData) — 6 args stdcall.
  ;; Return 0 (escape not implemented); KVDD and DirectX probes treat that as
  ;; "no special escape support" and fall back to generic GDI.
  (func $handle_ExtEscape (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28)))
  )

  ;; UpdateColors(hdc) — canonical surfaces store true-color results, so no
  ;; physical palette remap is required after realizing a logical palette.
  ;; The public BOOL still succeeds only for a live device context.
  (func $handle_UpdateColors (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (i32.ne
        (call $gdi_dc_state_entry (local.get $arg0) (i32.const 0))
        (i32.const 0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; 171: SetBkColor(hdc, color) → prev color
  (func $handle_SetBkColor (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_set_field (local.get $arg0) (i32.const 24)
      (i32.and (local.get $arg1) (i32.const 0xFFFFFF)) (i32.const 0xFFFFFF)))
    (drop (call $gdi_native_set_bk_color (local.get $arg0) (local.get $arg1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))  ;; stdcall, 2 args
  )

  ;; 172: SetBkMode(hdc, mode) → prev mode
  (func $handle_SetBkMode (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    ;; SetBkMode(hdc, mode) → previous mode. mode: 1=TRANSPARENT, 2=OPAQUE
    (if (i32.or (i32.eq (local.get $arg1) (i32.const 1))
          (i32.eq (local.get $arg1) (i32.const 2)))
      (then
        (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_set_field
          (local.get $arg0) (i32.const 28) (local.get $arg1) (i32.const 2)))
        (drop (call $gdi_native_set_bk_mode (local.get $arg0) (local.get $arg1))))
      (else (i32.store offset=0 (global.get $reg_base) (i32.const 0))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))  ;; stdcall, 2 args
  )

  ;; 173: SetTextColor(hdc, color) → prev color
  (func $handle_SetTextColor (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_set_field (local.get $arg0) (i32.const 20)
      (i32.and (local.get $arg1) (i32.const 0xFFFFFF)) (i32.const 0)))
    (drop (call $gdi_native_set_text_color (local.get $arg0) (local.get $arg1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))  ;; stdcall, 2 args
  )

  ;; 174: SetMenu
  (func $handle_SetMenu (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $menu_key i32) (local $menu_alias i32)
    (local $valid i32)
    ;; Admit a live target before resolving aliases or changing menu/layout
    ;; state. A retired local row outranks a lingering renderer publication;
    ;; absence alone does not exclude a registered renderer-only window.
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
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
        (return)))
    ;; NULL detaches. Any nonzero menu must have a live compatibility
    ;; identity before alias resolution, resource loading or host/layout work.
    (if (i32.and (i32.ne (local.get $arg1) (i32.const 0))
                 (i32.eqz (call $menu_handle_is_valid (local.get $arg1))))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
        (return)))
    ;; SetMenu changes the non-client layout. Install the menu in WAT before
    ;; later GetDC/GetClientRect/ShowWindow paths ask for client geometry;
    ;; several WEP games attach their menu after CreateWindowExA and paint
    ;; immediately.
    ;; LoadMenuA/W tag integer resource handles with 0x00BE0000; the legacy
    ;; menu_set fallback is 0x00080001. Named-resource keys returned by
    ;; GetMenu are guest pointers and must remain intact.
    (local.set $menu_key (local.get $arg1))
    ;; A LoadMenu handle the app already read or edited while unattached has a
    ;; detached dynamic alias holding those edits (Unreal's localized ID_*
    ;; labels); attach that tree instead of reloading the pristine resource.
    (local.set $menu_alias (call $menu_detached_existing (local.get $arg1)))
    (if (local.get $menu_alias) (then (local.set $menu_key (local.get $menu_alias))))
    ;; A bar assembled from CreateMenu/AppendMenu dynamic menus is serialized
    ;; here, in WAT; there is no resource for $menu_load to find.
    (if (call $menu_set_bar_from_dynamic (local.get $arg0) (local.get $menu_key))
      (then
        (call $host_set_menu (local.get $arg0) (local.get $menu_key))
        (if (call $wnd_is_effectively_visible (local.get $arg0))
          (then
            (call $defwndproc_do_ncpaint (local.get $arg0))
            (call $paint_flag_set_inv (local.get $arg0))))
        (i32.store offset=0 (global.get $reg_base) (i32.const 1))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
        (return)))
    (if (i32.or
          (i32.eq (local.get $menu_key) (i32.const 0x00080001))
          (i32.eq
            (i32.and (local.get $menu_key) (i32.const 0xFFFF0000))
            (i32.const 0x00BE0000)))
      (then
        (local.set $menu_key
          (i32.and (local.get $menu_key) (i32.const 0xFFFF)))))
    (call $menu_load (local.get $arg0) (local.get $menu_key))
    (call $defwndproc_do_nccalcsize (local.get $arg0))
    (call $host_set_menu
    (local.get $arg0)                                       ;; hWnd
    (local.get $menu_key))                                  ;; resource ID or named-resource pointer
    (if (call $wnd_is_effectively_visible (local.get $arg0))
      (then
        (call $defwndproc_do_ncpaint (local.get $arg0))
        (call $paint_flag_set_inv (local.get $arg0))))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))) (return)
  )

  ;; 175: SetMapMode(hdc, fnMapMode) → previous map mode.
  (func $handle_SetMapMode (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (i32.and (i32.ge_u (local.get $arg1) (i32.const 1))
          (i32.le_u (local.get $arg1) (i32.const 8)))
      (then
        (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_set_field
          (local.get $arg0) (i32.const 36) (local.get $arg1) (i32.const 1)))
        ;; MM_TEXT is device-pixel identity mapping. Switching from an
        ;; anisotropic preview transform must stop applying its old extents;
        ;; MFC does exactly this while drawing the physical page frame.
        (if (i32.eq (local.get $arg1) (i32.const 1))
          (then
            (drop (call $gdi_dc_set_field
              (local.get $arg0) (i32.const 48) (i32.const 1) (i32.const 1)))
            (drop (call $gdi_dc_set_field
              (local.get $arg0) (i32.const 52) (i32.const 1) (i32.const 1)))
            (drop (call $gdi_dc_set_field
              (local.get $arg0) (i32.const 64) (i32.const 1) (i32.const 1)))
            (drop (call $gdi_dc_set_field
              (local.get $arg0) (i32.const 68) (i32.const 1) (i32.const 1))))))
      (else (i32.store offset=0 (global.get $reg_base) (i32.const 0))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
  )

  ;; 176: SetWindowExtEx(hdc, x, y, lpSize) → BOOL
  (func $handle_SetWindowExtEx (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (local.get $arg3)
      (then
        (call $getcursorpos_store_long (local.get $arg3)
          (call $gdi_dc_get_field (local.get $arg0) (i32.const 48) (i32.const 1)))
        (call $getcursorpos_store_long (i32.add (local.get $arg3) (i32.const 4))
          (call $gdi_dc_get_field (local.get $arg0) (i32.const 52) (i32.const 1)))))
    ;; Both extents have to be non-zero, and each is tested on its own: a raw
    ;; `i32.and` of the two is a bit mask, so SetWindowExtEx(hdc, 1, 2) — or any
    ;; other pair with no bit in common — used to be rejected as if it were zero.
    ;; Fixed mapping modes ignore extent requests, including zero values.
    ;; Keep the optional previous-size output and stdcall result unchanged.
    (if (i32.le_u
          (call $gdi_dc_get_field (local.get $arg0) (i32.const 36) (i32.const 1))
          (i32.const 6))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 1))
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    (if (i32.and (i32.ne (local.get $arg1) (i32.const 0))
                 (i32.ne (local.get $arg2) (i32.const 0)))
      (then
        (drop (call $gdi_dc_set_field (local.get $arg0) (i32.const 48) (local.get $arg1) (i32.const 1)))
        (drop (call $gdi_dc_set_field (local.get $arg0) (i32.const 52) (local.get $arg2) (i32.const 1)))
        (i32.store offset=0 (global.get $reg_base) (i32.const 1)))
      (else (i32.store offset=0 (global.get $reg_base) (i32.const 0))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
  )

  ;; 177: LPtoDP(hdc, lpPoints, nCount) → BOOL.
  (func $handle_LPtoDP (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $i i32) (local $p i32)
    (local $wx i32) (local $wy i32) (local $wex i32) (local $wey i32)
    (local $vx i32) (local $vy i32) (local $vex i32) (local $vey i32)
    (if (i32.or (i32.eqz (local.get $arg1)) (i32.lt_s (local.get $arg2) (i32.const 0)))
      (then (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))) (return)))
    (local.set $wx (call $gdi_dc_get_field (local.get $arg0) (i32.const 40) (i32.const 0)))
    (local.set $wy (call $gdi_dc_get_field (local.get $arg0) (i32.const 44) (i32.const 0)))
    (local.set $wex (call $gdi_dc_get_field (local.get $arg0) (i32.const 48) (i32.const 1)))
    (local.set $wey (call $gdi_dc_get_field (local.get $arg0) (i32.const 52) (i32.const 1)))
    (local.set $vx (call $gdi_dc_get_field (local.get $arg0) (i32.const 56) (i32.const 0)))
    (local.set $vy (call $gdi_dc_get_field (local.get $arg0) (i32.const 60) (i32.const 0)))
    (local.set $vex (call $gdi_dc_get_field (local.get $arg0) (i32.const 64) (i32.const 1)))
    (local.set $vey (call $gdi_dc_get_field (local.get $arg0) (i32.const 68) (i32.const 1)))
    (if (i32.or (i32.eqz (local.get $wex)) (i32.eqz (local.get $wey)))
      (then (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))) (return)))
    (block $done (loop $points
      (br_if $done (i32.ge_u (local.get $i) (local.get $arg2)))
      (local.set $p (i32.add (local.get $arg1) (i32.shl (local.get $i) (i32.const 3))))
      (call $getcursorpos_store_long (local.get $p)
        (call $gdi_map_coordinate (call $setwindowplacement_load_dword (local.get $p))
          (local.get $wx) (local.get $wex) (local.get $vx) (local.get $vex)))
      (call $getcursorpos_store_long (i32.add (local.get $p) (i32.const 4))
        (call $gdi_map_coordinate (call $setwindowplacement_load_dword (i32.add (local.get $p) (i32.const 4)))
          (local.get $wy) (local.get $wey) (local.get $vy) (local.get $vey)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $points)))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
  )

  (func $handle_StartDocA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (i32.or
          (i32.ne (local.get $arg0) (global.get $printer_hdc))
          (i32.ne (global.get $printer_doc_state) (i32.const 0)))
      (then (i32.store offset=0 (global.get $reg_base) (i32.const -1)))
      (else
        (global.set $printer_doc_state (i32.const 1))
        (global.set $printer_page_count (i32.const 0))
        (i32.store offset=0 (global.get $reg_base) (i32.const 1))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
  )

  (func $handle_StartPage (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (i32.or
          (i32.ne (local.get $arg0) (global.get $printer_hdc))
          (i32.ne (global.get $printer_doc_state) (i32.const 1)))
      (then (i32.store offset=0 (global.get $reg_base) (i32.const -1)))
      (else
        (if (i32.eqz (call $gdi_printer_page_clear (local.get $arg0)))
          (then (i32.store offset=0 (global.get $reg_base) (i32.const -1)))
          (else
            (global.set $printer_doc_state (i32.const 2))
            (global.set $printer_page_count (i32.add (global.get $printer_page_count) (i32.const 1)))
            (i32.store offset=0 (global.get $reg_base) (i32.const 1))))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  (func $handle_EndPage (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (i32.or
          (i32.ne (local.get $arg0) (global.get $printer_hdc))
          (i32.ne (global.get $printer_doc_state) (i32.const 2)))
      (then (i32.store offset=0 (global.get $reg_base) (i32.const -1)))
      (else
        (global.set $printer_doc_state (i32.const 1))
        (i32.store offset=0 (global.get $reg_base) (i32.const 1))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; 181: EndPaint(hwnd, lpPaintStruct) — release the paint DC. BeginPaint has
  ;; already validated its damage; subsequent invalidations must survive.
  (func $handle_EndPaint (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $hdc i32)
    (if (i32.and (i32.ne (local.get $arg1) (i32.const 0)) (i32.ne (local.get $arg0) (i32.const 0)))
      (then
        ;; PAINTSTRUCT.hdc is the only input field consumed. Read through the
        ;; guest scalar client so shared-heap inputs need no linear pointer.
        (local.set $hdc (call $gl32 (local.get $arg1)))
        (drop (call $host_release_dc (local.get $hdc)))
        ;; Child controls share the top-level canonical surface. Their queued
        ;; paint must run after the parent finishes, otherwise the parent's
        ;; background/client pass overwrites already-rendered controls.
        (drop (call $paint_flush_visible_native_children (local.get $arg0)))
        (if (local.get $hdc)
          (then (call $host_paint_end (local.get $arg0))))))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
  )

  (func $handle_EndDoc (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (i32.and
          (i32.eq (local.get $arg0) (global.get $printer_hdc))
          (i32.eq (global.get $printer_doc_state) (i32.const 1)))
      (then
        (global.set $printer_doc_state (i32.const 0))
        (i32.store offset=0 (global.get $reg_base) (i32.const 1)))
      (else (i32.store offset=0 (global.get $reg_base) (i32.const -1))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  (func $handle_AbortDoc (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (i32.eq (local.get $arg0) (global.get $printer_hdc))
      (then
        (global.set $printer_doc_state (i32.const 0))
        (i32.store offset=0 (global.get $reg_base) (i32.const 1)))
      (else (i32.store offset=0 (global.get $reg_base) (i32.const -1))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; Authoritative process capture is shared by every CPUWorker and host shadow.
  ;; Cursor records use +0/+4/+8; reserve their previously unused +12 words
  ;; (slots 0..5) for serial, HWND, generation low/high, actor TID and PID.
  ;; No region moves, heap pointers or actor-local globals are used by readers.
  (func $capture_word_addr (param $field i32) (result i32)
    (i32.add (global.get $CURSOR_THREAD_STATE)
      (i32.add (i32.const 12) (i32.shl (local.get $field) (i32.const 4)))))
  (func $capture_publication_word (export "capture_publication_word")
      (param $field i32) (result i32)
    (if (i32.gt_u (local.get $field) (i32.const 5)) (then (return (i32.const 0))))
    (i32.atomic.load (call $capture_word_addr (local.get $field))))

  ;; Writers serialize with window lifetime mutation. Publish before callbacks;
  ;; readers never wait for an actor whose synchronous host import is pending.
  (func $capture_store (param $hwnd i32)
    (local $gen i64)
    (call $lock_wnd_acquire)
    (drop (i32.atomic.rmw.add (call $capture_word_addr (i32.const 0)) (i32.const 1)))
    (local.set $gen (call $wnd_lookup_generation (local.get $hwnd)))
    (i32.atomic.store (call $capture_word_addr (i32.const 1)) (local.get $hwnd))
    (i32.atomic.store (call $capture_word_addr (i32.const 2)) (i32.wrap_i64 (local.get $gen)))
    (i32.atomic.store (call $capture_word_addr (i32.const 3))
      (i32.wrap_i64 (i64.shr_u (local.get $gen) (i64.const 32))))
    (i32.atomic.store (call $capture_word_addr (i32.const 4))
      (select (global.get $current_thread_id) (i32.const 0) (i32.ne (local.get $hwnd) (i32.const 0))))
    (i32.atomic.store (call $capture_word_addr (i32.const 5))
      (select (call $current_process_id) (i32.const 0) (i32.ne (local.get $hwnd) (i32.const 0))))
    ;; Legacy diagnostic export only. Routing and USER APIs use shared state.
    (global.set $capture_hwnd (local.get $hwnd))
    (drop (i32.atomic.rmw.add (call $capture_word_addr (i32.const 0)) (i32.const 1)))
    (call $lock_wnd_release))

  (func $capture_live (export "get_authoritative_capture_hwnd") (result i32)
    (local $serial i32) (local $hwnd i32) (local $gen i64) (local $tid i32)
    (local.set $serial (call $capture_publication_word (i32.const 0)))
    (if (i32.and (local.get $serial) (i32.const 1)) (then (return (i32.const 0))))
    (local.set $hwnd (call $capture_publication_word (i32.const 1)))
    (if (i32.eqz (local.get $hwnd)) (then (return (i32.const 0))))
    (local.set $gen (i64.or
      (i64.extend_i32_u (call $capture_publication_word (i32.const 2)))
      (i64.shl (i64.extend_i32_u (call $capture_publication_word (i32.const 3))) (i64.const 32))))
    (local.set $tid (call $capture_publication_word (i32.const 4)))
    (if (i32.eqz (call $wnd_lookup_live (local.get $hwnd))) (then (return (i32.const 0))))
    (if (i64.ne (local.get $gen) (call $wnd_lookup_generation (local.get $hwnd))) (then (return (i32.const 0))))
    (if (i32.ne (local.get $tid) (call $wnd_get_thread (local.get $hwnd))) (then (return (i32.const 0))))
    (if (i32.ne (local.get $serial) (call $capture_publication_word (i32.const 0))) (then (return (i32.const 0))))
    (local.get $hwnd))

  ;; GetCapture and ReleaseCapture are thread-queue APIs: another guest thread
  ;; may own the one process-wide capture without making it visible here.
  (func $capture_current_thread (result i32)
    (local $hwnd i32)
    (local.set $hwnd (call $capture_live))
    (if (i32.and
          (i32.ne (local.get $hwnd) (i32.const 0))
          (i32.eq (call $wnd_get_thread (local.get $hwnd))
                  (global.get $current_thread_id)))
      (then (return (local.get $hwnd))))
    (i32.const 0))

  ;; Publish the new owner before notifying the old one, so its wndproc sees
  ;; the transfer if it calls GetCapture from WM_CAPTURECHANGED. USER sends the
  ;; notification synchronously even when ReleaseCapture itself caused it.
  (func $capture_replace (param $next i32) (result i32)
    (local $previous i32)
    (call $lock_wnd_acquire)
    (local.set $previous (call $capture_live))
    (if (i32.eq (local.get $previous) (local.get $next))
      (then (call $lock_wnd_release) (return (local.get $previous))))
    (call $capture_store (local.get $next))
    (call $lock_wnd_release)
    (if (i32.ne (local.get $previous) (i32.const 0))
      (then
        (global.set $capture_lost_hwnd (local.get $previous))
        (drop (call $wnd_send_message
          (local.get $previous) (i32.const 0x0215) ;; WM_CAPTURECHANGED
          (i32.const 0) (local.get $next)))))
    (local.get $previous))

  ;; 184: SetCapture(hwnd) — previous capture owner, or NULL.
  (func $handle_SetCapture (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    ;; Require a live local lifetime, not merely a retained window-table row.
    ;; Host retirement can precede guest row removal; such a HWND must not
    ;; replace a valid capture or send a false WM_CAPTURECHANGED notification.
    ;; The target must also belong to the caller's thread.
    (if (i32.or
          (i32.eqz (call $wnd_lookup_live (local.get $arg0)))
          (i32.ne (call $wnd_get_thread (local.get $arg0))
                  (global.get $current_thread_id)))
      (then (i32.store offset=0 (global.get $reg_base) (i32.const 0)))
      (else (i32.store offset=0 (global.get $reg_base) (call $capture_replace (local.get $arg0)))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; 185: ReleaseCapture() — only the owning thread can release capture.
  (func $handle_ReleaseCapture (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (i32.eqz (call $capture_current_thread))
      (then (i32.store offset=0 (global.get $reg_base) (i32.const 0)))
      (else
        (drop (call $capture_replace (i32.const 0)))
        (i32.store offset=0 (global.get $reg_base) (i32.const 1))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
  )

  ;; 186: ShowCursor — per-input-thread signed display count.
  (func $handle_ShowCursor (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    ;; ShowCursor(bShow) → display count. 1 arg stdcall
    ;; Track internal display count: show increments, hide decrements
    (drop (i32.atomic.rmw.add offset=8
      (call $cursor_thread_addr (global.get $current_thread_id))
      (select (i32.const 1) (i32.const -1) (i32.ne (local.get $arg0) (i32.const 0)))))
    (i32.store offset=0 (global.get $reg_base) (call $cursor_thread_count (global.get $current_thread_id)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  (func $handle_CreateBitmapIndirect (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $bitmap i32)
    ;; The complete BITMAP can cross physically separate guest mappings.
    (local.set $bitmap (call $guest_span_in (local.get $arg0) (i32.const 24)))
    (i32.store offset=0 (global.get $reg_base) (call $gdi_bitmap_create_indirect
      (local.get $bitmap)))
    (call $guest_span_release (local.get $bitmap) (i32.const 24))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  (func $handle_GetBitmapBits (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $len i32) (local $buffer i32) (local $copy_g i32) (local $i i32)
    ;; Reuse canonical BITMAP metadata to clamp the guest span to stored bytes.
    (if (i32.gt_s (local.get $arg1) (i32.const 0))
      (then
        (if (call $gdi_bitmap_write_object (call $gdi_object_record (local.get $arg0))
              (global.get $GDI_BITMAP_PLAN) (i32.const 24))
          (then
            (local.set $len (i32.mul (i32.load offset=12 (global.get $GDI_BITMAP_PLAN))
              (i32.load offset=8 (global.get $GDI_BITMAP_PLAN))))
            (if (i32.gt_u (local.get $len) (local.get $arg1))
              (then (local.set $len (local.get $arg1))))))))
    (if (i32.and (i32.ne (local.get $arg2) (i32.const 0))
          (i32.ne (local.get $len) (i32.const 0)))
      (then
        (local.set $buffer (call $g2w_affine_span (local.get $arg2) (local.get $len)))
        (if (i32.eq (local.get $buffer) (global.get $NULL_SENTINEL))
          (then
            ;; Invocation-owned storage cannot exhaust or disturb a live span lease.
            (local.set $buffer (i32.const 0))
            (local.set $copy_g (call $heap_alloc (local.get $len)))
            (if (local.get $copy_g)
              (then
                (local.set $buffer (call $g2w (local.get $copy_g)))
                (loop $gather
                  (i32.store8 (i32.add (local.get $buffer) (local.get $i))
                    (call $gl8 (i32.add (local.get $arg2) (local.get $i))))
                  (local.set $i (i32.add (local.get $i) (i32.const 1)))
                  (br_if $gather (i32.lt_u (local.get $i) (local.get $len))))))))))
    (i32.store offset=0 (global.get $reg_base) (call $gdi_bitmap_bits
      (local.get $arg0) (local.get $arg1) (local.get $buffer) (i32.const 0)))
    (if (local.get $copy_g)
      (then
        (local.set $i (i32.const 0))
        (loop $scatter
          (call $gs8 (i32.add (local.get $arg2) (local.get $i))
            (i32.load8_u (i32.add (local.get $buffer) (local.get $i))))
          (local.set $i (i32.add (local.get $i) (i32.const 1)))
          (br_if $scatter (i32.lt_u (local.get $i) (local.get $len))))
        (call $heap_free (local.get $copy_g)))
      (else
        (if (local.get $buffer)
          (then (call $page_watch_write (local.get $buffer) (local.get $len))))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))))

  (func $handle_SetBitmapBits (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $len i32) (local $buffer i32) (local $copy_g i32) (local $i i32)
    ;; Reuse canonical BITMAP metadata to clamp the guest span to stored bytes.
    (if (i32.gt_s (local.get $arg1) (i32.const 0))
      (then
        (if (call $gdi_bitmap_write_object (call $gdi_object_record (local.get $arg0))
              (global.get $GDI_BITMAP_PLAN) (i32.const 24))
          (then
            (local.set $len (i32.mul (i32.load offset=12 (global.get $GDI_BITMAP_PLAN))
              (i32.load offset=8 (global.get $GDI_BITMAP_PLAN))))
            (if (i32.gt_u (local.get $len) (local.get $arg1))
              (then (local.set $len (local.get $arg1))))))))
    (if (i32.and (i32.ne (local.get $arg2) (i32.const 0))
          (i32.ne (local.get $len) (i32.const 0)))
      (then
        (local.set $buffer (call $g2w_affine_span (local.get $arg2) (local.get $len)))
        (if (i32.eq (local.get $buffer) (global.get $NULL_SENTINEL))
          (then
            ;; The public byte limit is independent of the 16KB shared arena.
            (local.set $buffer (i32.const 0))
            (local.set $copy_g (call $heap_alloc (local.get $len)))
            (if (local.get $copy_g)
              (then
                (local.set $buffer (call $g2w (local.get $copy_g)))
                (loop $gather
                  (i32.store8 (i32.add (local.get $buffer) (local.get $i))
                    (call $gl8 (i32.add (local.get $arg2) (local.get $i))))
                  (local.set $i (i32.add (local.get $i) (i32.const 1)))
                  (br_if $gather (i32.lt_u (local.get $i) (local.get $len))))))))))
    (i32.store offset=0 (global.get $reg_base) (call $gdi_bitmap_bits
      (local.get $arg0) (local.get $arg1) (local.get $buffer) (i32.const 1)))
    (if (local.get $copy_g) (then (call $heap_free (local.get $copy_g))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))))

  (func $handle_GetBitmapDimensionEx (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $record i32) (local $size i32) (local $cx i32) (local $cy i32)
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (local.set $record (call $gdi_bitmap_dimension_record (local.get $arg0)))
    (block $done
      (br_if $done (i32.eqz (local.get $arg1)))
      (br_if $done (i32.and (i32.eqz (local.get $record))
        (i32.ne (local.get $arg0) (i32.const 0x30007))))
      (if (local.get $record)
        (then
          (local.set $size (load.field.memarg GdiBitmap logical_size (local.get $record)))
          (if (local.get $size) (then
            (local.set $cx (call $gl32 (local.get $size)))
            (local.set $cy (call $gl32 (i32.add (local.get $size) (i32.const 4))))))))
      (call $getcursorpos_store_long (local.get $arg1) (local.get $cx))
      (call $getcursorpos_store_long (i32.add (local.get $arg1) (i32.const 4)) (local.get $cy))
      (i32.store offset=0 (global.get $reg_base) (i32.const 1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))))

  (func $handle_GetBrushOrgEx (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (i32.or (i32.eqz (local.get $arg1))
          (i32.eqz (call $gdi_dc_state_entry (local.get $arg0) (i32.const 0))))
      (then (i32.store offset=0 (global.get $reg_base) (i32.const 0)))
      (else
        (call $getcursorpos_store_long (local.get $arg1)
          (call $gdi_dc_aux_get (local.get $arg0) (i32.const 8) (i32.const 0)))
        (call $getcursorpos_store_long (i32.add (local.get $arg1) (i32.const 4))
          (call $gdi_dc_aux_get (local.get $arg0) (i32.const 12) (i32.const 0)))
        (i32.store offset=0 (global.get $reg_base) (i32.const 1))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))))

  (func $handle_CreateRoundRectRgn (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_rgn_alloc_round_rect
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)
      (local.get $arg4) (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28))))

  (func $handle_CreatePolyPolygonRgn (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_rgn_alloc_poly_polygon
      (if (result i32) (local.get $arg0)
        (then (call $g2w (local.get $arg0))) (else (i32.const 0)))
      (if (result i32) (local.get $arg1)
        (then (call $g2w (local.get $arg1))) (else (i32.const 0)))
      (local.get $arg2) (local.get $arg3)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))))

  (func $handle_PtInRegion (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_rgn_point_in
      (local.get $arg0) (local.get $arg1) (local.get $arg2)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))))

  (func $handle_RectInRegion (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (i32.eqz (local.get $arg1))
      (then (i32.store offset=0 (global.get $reg_base) (i32.const 0)))
      (else
        (i32.store offset=0 (global.get $reg_base) (call $gdi_rgn_rect_in
          (local.get $arg0)
          (call $gl32 (local.get $arg1))
          (call $gl32 (i32.add (local.get $arg1) (i32.const 4)))
          (call $gl32 (i32.add (local.get $arg1) (i32.const 8)))
          (call $gl32 (i32.add (local.get $arg1) (i32.const 12)))))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))))

  (func $handle_GetRegionData (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $required i32) (local $data i32) (local $result i32)
    (local.set $required (call $gdi_rgn_get_data
      (local.get $arg0) (i32.const 0) (i32.const 0)))
    (local.set $result (local.get $required))
    ;; Query before gathering: never touch an output for an invalid region,
    ;; a size query, or a buffer too small for the serialized region.
    (if (i32.and (i32.ne (local.get $arg2) (i32.const 0))
                 (i32.ne (local.get $arg1) (i32.const 0)))
      (then
        (local.set $result (i32.const 0))
        (if (i32.and (i32.ne (local.get $required) (i32.const 0))
                     (i32.ge_u (local.get $arg1) (local.get $required)))
          (then
            (local.set $data (call $guest_span_in (local.get $arg2) (local.get $required)))
            (local.set $result (call $gdi_rgn_get_data
              (local.get $arg0) (local.get $arg1) (local.get $data)))
            (call $guest_span_writeback (local.get $arg2) (local.get $data) (local.get $required))))))
    (i32.store offset=0 (global.get $reg_base) (local.get $result))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))))

  (func $handle_MaskBlt (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $dst i32) (local $src i32) (local $mask i32) (local $src_hdc i32)
    (local $sx i32) (local $sy i32) (local $mask_bitmap i32)
    (local $mx i32) (local $my i32) (local $rop4 i32)
    (local $dx i32) (local $dy i32) (local $ok i32) (local $locked i32) (local $esp i32)
    (local.set $dst (global.get $GDI_BLIT_DST_DESC))
    (local.set $src (global.get $GDI_BLIT_SRC_DESC))
    (local.set $mask (global.get $GDI_BRUSH_DESC))
    (local.set $src_hdc (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))))
    (local.set $sx (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28))))
    (local.set $sy (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32))))
    (local.set $mask_bitmap (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 36))))
    (local.set $mx (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 40))))
    (local.set $my (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 44))))
    (local.set $rop4 (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 48))))
    ;; With no mask, Microsoft specifies exactly BitBlt with the foreground
    ;; ROP3 (bits 16..23). Borrow its matching first eight arguments and ROP
    ;; stack slot, then restore that slot and account for our extra arguments.
    (if (i32.eqz (local.get $mask_bitmap))
      (then
        (local.set $esp (i32.load offset=16 (global.get $reg_base)))
        (call $gs32 (i32.add (local.get $esp) (i32.const 36))
          (i32.and (local.get $rop4) (i32.const 0x00FF0000)))
        (call $handle_BitBlt (local.get $arg0) (local.get $arg1) (local.get $arg2)
          (local.get $arg3) (local.get $arg4) (local.get $name_ptr))
        (call $gs32 (i32.add (local.get $esp) (i32.const 36)) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (local.get $esp) (i32.const 52)))
        (return)))
    (if (i32.and
          (i32.and (call $gdi_surface_descriptor (local.get $arg0) (local.get $dst))
            (call $gdi_surface_descriptor (local.get $src_hdc) (local.get $src)))
          (i32.and (call $gdi_raster_desc_from_bitmap (local.get $mask_bitmap) (local.get $mask))
            (i32.eq (i32.load offset=16 (local.get $mask)) (i32.const 1))))
      (then
        (local.set $dx (call $gdi_line_map_x (local.get $dst) (local.get $arg1)))
        (local.set $dy (call $gdi_line_map_y (local.get $dst) (local.get $arg2)))
        (local.set $sx (call $gdi_line_map_x (local.get $src) (local.get $sx)))
        (local.set $sy (call $gdi_line_map_y (local.get $src) (local.get $sy)))
        (if (i32.and (i32.gt_s (local.get $arg3) (i32.const 0))
              (i32.gt_s (local.get $arg4) (i32.const 0)))
          (then (local.set $locked (call $window_update_damage_hdc_rect
            (local.get $arg0)
            (i32.sub (local.get $dx) (i32.load offset=72 (local.get $dst)))
            (i32.sub (local.get $dy) (i32.load offset=76 (local.get $dst)))
            (i32.sub (i32.add (local.get $dx) (local.get $arg3))
              (i32.load offset=72 (local.get $dst)))
            (i32.sub (i32.add (local.get $dy) (local.get $arg4))
              (i32.load offset=76 (local.get $dst)))))))
        (if (local.get $locked)
          (then (local.set $ok (i32.const 1)))
          (else
            (local.set $ok (call $gdi_raster_mask_blt
              (local.get $dst) (local.get $dx) (local.get $dy)
              (local.get $arg3) (local.get $arg4)
              (local.get $src) (local.get $sx) (local.get $sy)
              (i32.load (local.get $mask)) (i32.load offset=12 (local.get $mask))
              (local.get $mx) (local.get $my) (i32.const 0) (local.get $rop4)))))
        (if (i32.and (local.get $ok) (i32.eqz (local.get $locked)))
          (then (call $gdi_geometry_present (local.get $arg0) (local.get $dst)
            (local.get $dx) (local.get $dy)
            (i32.add (local.get $dx) (local.get $arg3))
            (i32.add (local.get $dy) (local.get $arg4)))))))
    (i32.store offset=0 (global.get $reg_base) (local.get $ok))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 52))))

  (func $handle_AnimatePalette (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $src i32) (local $record i32) (local $total i32) (local $entries i32)
    (local $i i32) (local $offset i32) (local $copy_g i32) (local $copy i32) (local $ok i32)
    (if (local.get $arg3) (then (local.set $src (call $g2w (local.get $arg3)))))
    (block $done
      ;; The helper rejects these ranges before consuming any entries. Only
      ;; a validated palette range (at most 256 DWORDs) may need a copy.
      (local.set $record (call $gdi_palette_record (local.get $arg0)))
      (if (i32.and (i32.ne (local.get $record) (i32.const 0))
            (i32.and (i32.ne (local.get $arg3) (i32.const 0))
              (i32.ne (local.get $arg2) (i32.const 0))))
        (then
          (local.set $total (i32.load offset=8 (local.get $record)))
          (if (i32.and (i32.le_u (local.get $arg1) (local.get $total))
                (i32.le_u (local.get $arg2) (i32.sub (local.get $total) (local.get $arg1))))
            (then
              (if (i32.eq (call $g2w_affine_span (local.get $arg3)
                    (i32.shl (local.get $arg2) (i32.const 2))) (global.get $NULL_SENTINEL))
                (then
                  (local.set $entries (i32.load offset=24 (local.get $record)))
                  (block $gathered (loop $gather
                    (br_if $gathered (i32.ge_u (local.get $i) (local.get $arg2)))
                    (local.set $offset (i32.shl (local.get $i) (i32.const 2)))
                    ;; Match the helper's read set: nonreserved old entries
                    ;; do not consume their corresponding input DWORD.
                    (if (i32.ne (i32.and (i32.load8_u offset=3
                          (i32.add (local.get $entries)
                            (i32.shl (i32.add (local.get $arg1) (local.get $i)) (i32.const 2))))
                          (i32.const 1)) (i32.const 0))
                      (then
                        (if (i32.eqz (local.get $copy_g))
                          (then
                            (local.set $copy_g (call $heap_alloc
                              (i32.shl (local.get $arg2) (i32.const 2))))
                            (br_if $done (i32.eqz (local.get $copy_g)))
                            (local.set $copy (call $g2w_affine_span (local.get $copy_g)
                              (i32.shl (local.get $arg2) (i32.const 2))))
                            (br_if $done (i32.eq (local.get $copy) (global.get $NULL_SENTINEL)))))
                        (i32.store (i32.add (local.get $copy) (local.get $offset))
                          (call $gl32 (i32.add (local.get $arg3) (local.get $offset))))))
                    (local.set $i (i32.add (local.get $i) (i32.const 1)))
                    (br $gather)))
                  (if (local.get $copy_g) (then (local.set $src (local.get $copy))))))))))
      (local.set $ok (call $gdi_palette_animate
        (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $src))))
    (if (local.get $copy_g) (then (call $heap_free (local.get $copy_g))))
    (i32.store offset=0 (global.get $reg_base) (local.get $ok))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))))

  (func $handle_GetGraphicsMode (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (select
      (call $gdi_dc_meta_get (local.get $arg0) (i32.const 8) (i32.const 1))
      (i32.const 0)
      (i32.ne (call $gdi_dc_state_entry (local.get $arg0) (i32.const 0)) (i32.const 0))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  (func $handle_SetGraphicsMode (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (i32.or (i32.lt_u (local.get $arg1) (i32.const 1))
          (i32.gt_u (local.get $arg1) (i32.const 2)))
      (then (i32.store offset=0 (global.get $reg_base) (i32.const 0)))
      (else (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_meta_set
        (local.get $arg0) (i32.const 8) (local.get $arg1) (i32.const 1)))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))))

  ;; ModifyWorldTransform(hdc, lpXform, iMode). Our DCs carry no world
  ;; transform: their page space is the identity. So MWT_IDENTITY, and a left
  ;; or right multiply by an identity XFORM, leave the real state exactly
  ;; right and succeed; any other matrix is a transform this GDI cannot honour
  ;; and fails loud. Tiberian Sun's DC-reset helper sets GM_ADVANCED and
  ;; resets to identity before drawing text.
  (func $handle_ModifyWorldTransform (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $ok i32)
    (if (i32.eqz (call $gdi_dc_state_entry (local.get $arg0) (i32.const 0)))
      (then (global.set $last_error (i32.const 6)))  ;; ERROR_INVALID_HANDLE
      (else
        (if (i32.eq (local.get $arg2) (i32.const 1))      ;; MWT_IDENTITY
          (then (local.set $ok (i32.const 1)))
          (else
            (if (i32.or (i32.eq (local.get $arg2) (i32.const 2))
                        (i32.eq (local.get $arg2) (i32.const 3)))
              (then
                (if (i32.eqz (local.get $arg1))
                  (then (global.set $last_error (i32.const 87)))  ;; ERROR_INVALID_PARAMETER
                  (else
                    (if (i32.eqz (i32.and
                          (i32.and (f32.eq (f32.reinterpret_i32 (call $gl32 (local.get $arg1))) (f32.const 1))
                                   (f32.eq (f32.reinterpret_i32 (call $gl32 (i32.add (local.get $arg1) (i32.const 4)))) (f32.const 0)))
                          (i32.and
                            (i32.and (f32.eq (f32.reinterpret_i32 (call $gl32 (i32.add (local.get $arg1) (i32.const 8)))) (f32.const 0))
                                     (f32.eq (f32.reinterpret_i32 (call $gl32 (i32.add (local.get $arg1) (i32.const 12)))) (f32.const 1)))
                            (i32.and (f32.eq (f32.reinterpret_i32 (call $gl32 (i32.add (local.get $arg1) (i32.const 16)))) (f32.const 0))
                                     (f32.eq (f32.reinterpret_i32 (call $gl32 (i32.add (local.get $arg1) (i32.const 20)))) (f32.const 0))))))
                      (then (call $crash_unimplemented (local.get $name_ptr))))
                    (local.set $ok (i32.const 1)))))
              (else (global.set $last_error (i32.const 87))))))))
    (i32.store offset=0 (global.get $reg_base) (local.get $ok))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))))

  (func $handle_GetSystemPaletteUse (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base)
      (call $gdi_system_palette_use_get (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  (func $handle_GdiSetBatchLimit (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (global.get $gdi_batch_limit))
    (global.set $gdi_batch_limit
      (select (local.get $arg0) (i32.const 310) (i32.ne (local.get $arg0) (i32.const 0))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  (func $handle_SetDeviceGammaRamp (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $span i32)
    (local.set $span (call $guest_span_in (local.get $arg1) (i32.const 1536)))
    (i32.store offset=0 (global.get $reg_base) (call $gdi_gamma_ramp_set (local.get $arg0)
      (local.get $span)))
    (call $guest_span_release (local.get $span) (i32.const 1536))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))))

  (func $handle_ChoosePixelFormat (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $pfd i32) (local $result i32)
    ;; The selector consumes only nSize/nVersion. Validate the DC before
    ;; reading that header, and keep the remaining descriptor bytes ignored.
    (if (i32.and (i32.ne (local.get $arg1) (i32.const 0))
          (i32.ne (call $gdi_dc_state_entry (local.get $arg0) (i32.const 0)) (i32.const 0)))
      (then (local.set $pfd (call $guest_span_in (local.get $arg1) (i32.const 4)))))
    (local.set $result (call $gdi_pixel_format_choose (local.get $arg0) (local.get $pfd)))
    (call $guest_span_release (local.get $pfd) (i32.const 4))
    (i32.store offset=0 (global.get $reg_base) (local.get $result))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))))

  (func $handle_DescribePixelFormat (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $span i32) (local $copy i32) (if (i32.or (i32.eqz (call $gdi_dc_state_entry (local.get $arg0) (i32.const 0))) (i32.ne (local.get $arg1) (i32.const 1)))
      (then (i32.store offset=0 (global.get $reg_base) (i32.const 0)))
      (else
        (local.set $copy (select (i32.const 40) (local.get $arg2) (i32.gt_u (local.get $arg2) (i32.const 40))))
        (if (i32.and (i32.ne (local.get $arg3) (i32.const 0)) (i32.ne (local.get $copy) (i32.const 0))) (then
          (local.set $span (call $guest_span_in (local.get $arg3) (local.get $copy)))
          (drop (call $gdi_pixel_format_write (local.get $span) (local.get $copy)))
          (call $guest_span_writeback (local.get $arg3) (local.get $span) (local.get $copy))))
        (i32.store offset=0 (global.get $reg_base) (i32.const 1))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))))

  (func $handle_SetPixelFormat (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    ;; ppfd is ignored metafile metadata in this core, including NULL.
    ;; Do not translate or read an unused caller descriptor.
    (i32.store offset=0 (global.get $reg_base) (call $gdi_pixel_format_set
      (local.get $arg0) (local.get $arg1) (i32.const 0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))))

  (func $handle_GetPixelFormat (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (select
      (call $gdi_dc_meta_get (local.get $arg0) (i32.const 16) (i32.const 0))
      (i32.const 0)
      (i32.ne (call $gdi_dc_state_entry (local.get $arg0) (i32.const 0)) (i32.const 0))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  (func $handle_SwapBuffers (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $desc i32) (local $ok i32)
    ;; OpenGL applications normally import SwapBuffers from GDI32.  Give the
    ;; active accelerated context the first chance to present through opcode
    ;; 55, shared with the legacy wglSwapBuffers spelling used by Quake II; a
    ;; zero result retains the legacy GDI surface path.
    (local.set $ok
      (call $gl_wat_encode_call
        (i32.const 55)
        (call $g2w (i32.load offset=16 (global.get $reg_base)))
        (i32.const 0)))
    (if (local.get $ok)
      (then
        (call $present_frame_end)
        (i32.store offset=0 (global.get $reg_base) (local.get $ok))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
        (return)))
    (local.set $desc (global.get $GDI_BLIT_DST_DESC))
    (if (i32.and
          (i32.eq (call $gdi_dc_meta_get (local.get $arg0) (i32.const 16)
            (i32.const 0)) (i32.const 1))
          (call $gdi_surface_descriptor (local.get $arg0) (local.get $desc)))
      (then
        (call $gdi_geometry_present (local.get $arg0) (local.get $desc)
          (i32.const 0) (i32.const 0)
          (i32.load offset=4 (local.get $desc))
          (i32.load offset=8 (local.get $desc)))
        (local.set $ok (i32.const 1))
        (call $present_frame_end)))
    (i32.store offset=0 (global.get $reg_base) (local.get $ok))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  ;; ExtentEx has three independently allocated outputs. Shared guest heaps
  ;; have no linear address; gather each output and scatter in LIFO order.
  ;; Keep the font/spacing helper's linear-pointer contract unchanged.
  (func $gdi_text_extent_ex_guest (param $hdc i32) (param $text_g i32)
        (param $count i32) (param $max_extent i32) (param $fit_g i32)
        (param $dx_g i32) (param $size_g i32) (param $wide i32) (result i32)
    (local $size i32) (local $fit i32) (local $dx i32)
    (local $dx_bytes i32) (local $result i32)
    (local $text i32) (local $text_bytes i32) (local $copy_g i32) (local $i i32)
    ;; Match the measurement helper's validation before multiplying count or
    ;; gathering outputs. Invalid counts must not consume the span arena.
    (if (i32.or (i32.eqz (local.get $size_g))
          (i32.gt_u (local.get $count) (i32.const 65536)))
      (then (return (i32.const 0))))
    ;; Counted input is read-only. Validate before sizing a copy (at most
    ;; 131072 bytes); zero count and NULL never consume input memory.
    ;; A private temporary leaves the output arena's full capacity and its
    ;; SIZE/fit/dx acquisition and reverse writeback order unchanged.
    (if (i32.and (i32.ne (local.get $text_g) (i32.const 0))
          (i32.ne (local.get $count) (i32.const 0)))
      (then
        (local.set $text_bytes (i32.shl (local.get $count) (local.get $wide)))
        (local.set $text (call $g2w_affine_span (local.get $text_g) (local.get $text_bytes)))
        (if (i32.eq (local.get $text) (global.get $NULL_SENTINEL))
          (then
            (local.set $copy_g (call $heap_alloc (local.get $text_bytes)))
            (if (i32.eqz (local.get $copy_g)) (then (return (i32.const 0))))
            (local.set $text (call $g2w_affine_span (local.get $copy_g) (local.get $text_bytes)))
            (if (i32.eq (local.get $text) (global.get $NULL_SENTINEL))
              (then (call $heap_free (local.get $copy_g)) (return (i32.const 0))))
            (loop $input_copy
              (i32.store8 (i32.add (local.get $text) (local.get $i))
                (call $gl8 (i32.add (local.get $text_g) (local.get $i))))
              (local.set $i (i32.add (local.get $i) (i32.const 1)))
              (br_if $input_copy (i32.lt_u (local.get $i) (local.get $text_bytes))))))))
    (local.set $dx_bytes (i32.shl (local.get $count) (i32.const 2)))
    (local.set $size (call $guest_span_in (local.get $size_g) (i32.const 8)))
    (local.set $fit (call $guest_span_in (local.get $fit_g) (i32.const 4)))
    (local.set $dx (call $guest_span_in (local.get $dx_g) (local.get $dx_bytes)))
    (local.set $result (call $gdi_text_extent_ex
      (local.get $hdc) (local.get $text) (local.get $count) (local.get $max_extent)
      (local.get $fit) (local.get $dx) (local.get $size) (local.get $wide)))
    (if (local.get $result)
      (then
        (if (local.get $dx) (then
          (call $guest_span_writeback (local.get $dx_g) (local.get $dx) (local.get $dx_bytes))))
        (if (local.get $fit) (then
          (call $guest_span_writeback (local.get $fit_g) (local.get $fit) (i32.const 4))))
        (call $guest_span_writeback (local.get $size_g) (local.get $size) (i32.const 8)))
      (else
        (call $guest_span_release (local.get $dx) (local.get $dx_bytes))
        (call $guest_span_release (local.get $fit) (i32.const 4))
        (call $guest_span_release (local.get $size) (i32.const 8))))
    (if (local.get $copy_g) (then (call $heap_free (local.get $copy_g))))
    (local.get $result))

  (func $handle_GetTextExtentExPointA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $dx_g i32) (local $size_g i32)
    (local.set $dx_g (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))))
    (local.set $size_g (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28))))
    (i32.store offset=0 (global.get $reg_base) (call $gdi_text_extent_ex_guest
      (local.get $arg0)
      (local.get $arg1)
      (local.get $arg2) (local.get $arg3)
      (local.get $arg4) (local.get $dx_g) (local.get $size_g)
      (i32.const 0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32))))

  (func $handle_GetTextExtentExPointW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $dx_g i32) (local $size_g i32)
    (local.set $dx_g (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))))
    (local.set $size_g (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28))))
    (i32.store offset=0 (global.get $reg_base) (call $gdi_text_extent_ex_guest
      (local.get $arg0)
      (local.get $arg1)
      (local.get $arg2) (local.get $arg3)
      (local.get $arg4) (local.get $dx_g) (local.get $size_g)
      (i32.const 1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32))))

  (func $handle_GetCharABCWidthsW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_char_abc_widths
      (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $arg3) (i32.const 1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))))

  (func $handle_GetGlyphIndicesA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_get_glyph_indices
      (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $arg3) (local.get $arg4) (i32.const 0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))))

  (func $handle_GetGlyphIndicesW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_get_glyph_indices
      (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $arg3) (local.get $arg4) (i32.const 1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))))

  (func $handle_GetGlyphOutlineW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $strike i32) (local $packed i32) (local $face i32)
    (local.set $strike (call $gdi_bitmap_font_selected (local.get $arg0)))
    (if (local.get $strike)
      (then
        (if (i32.eq (i32.load (local.get $strike)) (i32.const 2))
          (then
            (if (i32.eqz (i32.and (local.get $arg2) (i32.const 128)))
              (then
                (local.set $packed (call $tt_gdi_index_face (local.get $arg0)))
                (local.set $face (i32.sub (i32.and (local.get $packed) (i32.const 65535)) (i32.const 1)))
                (local.set $arg1 (call $tt_face_wide_glyph (local.get $face) (local.get $arg1)))
                (local.set $arg2 (i32.or (local.get $arg2) (i32.const 128))))))
          (else
            (local.set $arg1 (call $gdi_bitmap_unicode_code (local.get $arg1)))
            (if (i32.gt_u (local.get $arg1) (i32.const 255))
              (then (local.set $arg1 (i32.load offset=44 (local.get $strike)))))))))
    (call $handle_GetGlyphOutlineA (local.get $arg0) (local.get $arg1)
      (local.get $arg2) (local.get $arg3) (local.get $arg4) (local.get $name_ptr)))

  (func $handle_GetCharABCWidthsA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_char_abc_widths
      (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $arg3) (i32.const 0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))))

  (func $handle_GetGlyphOutlineA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $buffer_g i32) (local $mat2_g i32) (local $result i32)
    (local $metrics_wa i32) (local $buffer_wa i32) (local $mat2_wa i32)
    (local $size i32) (local $sizing i32) (local $needed i32)
    (local $copy_g i32) (local $copy_wa i32) (local $cursor i32) (local $chunk i32) (local $i i32)
    (local.set $buffer_g (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))))
    (local.set $mat2_g (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28))))
    ;; These fixed-size structs may cross nonadjacent sparse backing pages.
    ;; Gather initialized metrics too: a helper may fail or write only part.
    (if (local.get $arg3) (then (local.set $metrics_wa (call $guest_span_in (local.get $arg3) (i32.const 20)))))
    (if (local.get $buffer_g)
      (then
        ;; Shared storage has no process-local linear address. The sizing
        ;; pass only tests non-NULL; its payload uses the existing copy below.
        (local.set $buffer_wa (if (result i32) (call $shared_heap_address (local.get $buffer_g))
          (then (global.get $NULL_SENTINEL))
          (else (call $g2w (local.get $buffer_g)))))))
    (if (local.get $mat2_g) (then (local.set $mat2_wa (call $guest_span_in (local.get $mat2_g) (i32.const 16)))))
    ;; Size through the selected backend before considering any output copy.
    ;; cjBuffer is a capacity, not an allocation size. Keep query/short-buffer
    ;; policy in the helpers, including zero-sized glyphs and unsupported modes.
    (local.set $size (local.get $arg4))
    (if (i32.and (i32.ne (local.get $buffer_g) (i32.const 0))
          (i32.and (i32.ne (local.get $arg4) (i32.const 0))
            (i32.ne (i32.and (local.get $arg2) (i32.const 127)) (i32.const 0))))
      (then (local.set $size (i32.const 0)) (local.set $sizing (i32.const 1))))
    (block $output_done (loop $output_pass
    (local.set $result (call $tt_gdi_glyph_outline_a
      (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $metrics_wa)
      (local.get $size)
      (local.get $buffer_wa) (local.get $mat2_wa)))
    (if (i32.eq (local.get $result) (i32.const -2))
      (then (local.set $result (call $gdi_bitmap_glyph_outline_a
        (local.get $arg0) (local.get $arg1) (local.get $arg2)
        (local.get $metrics_wa)
        (local.get $size)
        (local.get $buffer_wa) (local.get $mat2_wa)))))
    (if (i32.eq (local.get $result) (i32.const -2))
      (then (local.set $result (call $gdi_glyph_metrics_a
        (local.get $arg0) (local.get $arg1) (local.get $arg2)
        (local.get $metrics_wa)))))

      (br_if $output_done (i32.eqz (local.get $sizing)))
      (br_if $output_done (i32.lt_s (local.get $result) (i32.const 0)))
      (if (i32.and (i32.gt_s (local.get $result) (i32.const 0))
            (i32.le_u (local.get $result) (local.get $arg4)))
        (then
          (local.set $needed (local.get $result))
          (block $output_ready
            ;; Preserve the legacy raw-pointer path for invalid/wrapping spans.
            ;; Only valid nonadjacent pages need different buffer transport.
            (br_if $output_ready (i64.gt_u
              (i64.add (i64.extend_i32_u (local.get $buffer_g))
                (i64.extend_i32_u (local.get $needed))) (i64.const 4294967296)))
            (local.set $copy_wa (call $g2w_affine_span (local.get $buffer_g) (local.get $needed)))
            (if (i32.ne (local.get $copy_wa) (global.get $NULL_SENTINEL))
              (then (local.set $buffer_wa (local.get $copy_wa)) (br $output_ready)))
            (local.set $cursor (i32.const 0))
            (loop $validate_output
              (if (i32.eqz (call $shared_heap_address
                    (i32.add (local.get $buffer_g) (local.get $cursor))))
                (then (br_if $output_ready (i32.eq
                  (call $g2w (i32.add (local.get $buffer_g) (local.get $cursor)))
                  (global.get $NULL_SENTINEL)))))
              (local.set $chunk (i32.sub (i32.const 4096)
                (i32.and (i32.add (local.get $buffer_g) (local.get $cursor)) (i32.const 4095))))
              (local.set $cursor (i32.add (local.get $cursor) (local.get $chunk)))
              (br_if $validate_output (i32.lt_u (local.get $cursor) (local.get $needed))))
            (local.set $copy_g (call $heap_alloc (local.get $needed)))
            (if (i32.eqz (local.get $copy_g))
              (then (local.set $result (i32.const -1)) (br $output_done)))
            (local.set $copy_wa (call $g2w_affine_span (local.get $copy_g) (local.get $needed)))
            (if (i32.eq (local.get $copy_wa) (global.get $NULL_SENTINEL))
              (then
                (call $heap_free (local.get $copy_g))
                (local.set $copy_g (i32.const 0))
                (local.set $result (i32.const -1)) (br $output_done)))
            ;; Retain initialized bytes: a helper failure may leave all or part
            ;; of the output untouched. Scatter that same span on every result.
            (local.set $i (i32.const 0))
            (loop $gather_output
              (i32.store8 (i32.add (local.get $copy_wa) (local.get $i))
                (call $gl8 (i32.add (local.get $buffer_g) (local.get $i))))
              (local.set $i (i32.add (local.get $i) (i32.const 1)))
              (br_if $gather_output (i32.lt_u (local.get $i) (local.get $needed))))
            (local.set $buffer_wa (local.get $copy_wa)))))
      (local.set $sizing (i32.const 0))
      (local.set $size (local.get $arg4))
      (br $output_pass)))
    (if (local.get $copy_g)
      (then
        (local.set $i (i32.const 0))
        (loop $scatter_output
          (call $gs8 (i32.add (local.get $buffer_g) (local.get $i))
            (i32.load8_u (i32.add (local.get $copy_wa) (local.get $i))))
          (local.set $i (i32.add (local.get $i) (i32.const 1)))
          (br_if $scatter_output (i32.lt_u (local.get $i) (local.get $needed))))
        (call $heap_free (local.get $copy_g))))
    ;; Release the read-only matrix before scattering metrics (LIFO arena).
    (call $guest_span_release (local.get $mat2_wa) (i32.const 16))
    (if (local.get $arg3)
      (then (call $guest_span_writeback (local.get $arg3) (local.get $metrics_wa) (i32.const 20))))
    (i32.store offset=0 (global.get $reg_base) (local.get $result))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32))))

  ;; GetFontData(hdc, dwTable, dwOffset, lpvBuffer, cbData) — read the sfnt
  ;; tables of the DC's selected font. dwTable carries the four-character tag
  ;; with its FIRST character in the low byte ('name' arrives as 0x656d616e),
  ;; the reverse of the big-endian order the table directory stores, so it is
  ;; byte-swapped before lookup. Zero starts at the selected sfnt directory;
  ;; the ttcf tag starts at the original collection file.
  ;;
  ;; Returning GDI_ERROR unconditionally, as this did while no font file was
  ;; reachable, costs more than a missing feature: fontview.exe asks for the
  ;; 'name' table to fill the block under its headline (Typeface name, File
  ;; size, Version, copyright) and silently drops all four lines when the call
  ;; fails. A bitmap font still gets GDI_ERROR, which is what Win98 does — the
  ;; tables genuinely do not exist.
  (func $handle_GetFontData (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $dc i32) (local $handle i32) (local $face i32) (local $object i32)
    (local $data i32) (local $size i32) (local $tag i32)
    (local $off i32) (local $len i32) (local $avail i32) (local $n i32) (local $record i32)
    (local $dst i32) (local $src i32) (local $left i32) (local $chunk i32) (local $out i32)
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
    (i32.store offset=0 (global.get $reg_base) (i32.const -1))
    (local.set $dc (call $gdi_dc_state_entry (local.get $arg0) (i32.const 0)))
    (if (i32.eqz (local.get $dc)) (then (return)))
    (local.set $handle (i32.load offset=88 (local.get $dc)))
    (if (i32.eqz (local.get $handle)) (then (return)))
    ;; A raster face has no sfnt tables and Win98 answered GDI_ERROR for one.
    ;; Check this before the substitution lookup: that lookup answers for every
    ;; face name, including one only an installed FNT carries, and would
    ;; otherwise hand the caller the default substitute's file for a font it
    ;; never selected.
    (local.set $object (call $gdi_object_record (local.get $handle)))
    (if (i32.and (i32.ne (local.get $object) (i32.const 0))
          (i32.ne (load.field.memarg GdiFont strike (local.get $object)) (i32.const 0)))
      (then (return)))
    ;; Stock raster fonts have no dynamic object record. Keep their provider
    ;; identity instead of exporting the default TrueType substitute. CP950
    ;; UI stocks explicitly select scalable faces and retain that path.
    (if (i32.and (i32.eqz (local.get $object))
          (i32.eq (call $gdi_object_type (local.get $handle)) (i32.const 4)))
      (then (if (i32.eqz (call $gdi_cp950_ui_stock_font (local.get $handle)))
        (then (return)))))
    (local.set $face (call $tt_face_for_logfont
      (call $gdi_font_face (local.get $handle))
      (call $gdi_font_weight (local.get $handle))
      (call $gdi_font_italic (local.get $handle))))
    (if (i32.lt_s (local.get $face) (i32.const 0)) (then (return)))
    (local.set $data (call $tt_face_data (local.get $face)))
    (local.set $size (call $tt_face_size (local.get $face)))
    (if (i32.or (i32.eqz (local.get $data)) (i32.le_s (local.get $size) (i32.const 0)))
      (then (return)))
    (if (i32.and (i32.ne (local.get $arg1) (i32.const 0))
          (i32.ne (local.get $arg1) (i32.const 0x66637474)))
      (then
        (local.set $tag (i32.or
          (i32.or (i32.shr_u (local.get $arg1) (i32.const 24))
                  (i32.and (i32.shr_u (local.get $arg1) (i32.const 8))
                           (i32.const 0x0000FF00)))
          (i32.or (i32.and (i32.shl (local.get $arg1) (i32.const 8))
                           (i32.const 0x00FF0000))
                  (i32.shl (local.get $arg1) (i32.const 24)))))
        (local.set $off (call $tt_table_off
          (local.get $data) (local.get $size) (local.get $tag)))
        (local.set $len (call $tt_table_len
          (local.get $data) (local.get $size) (local.get $tag)))
        (if (i32.or (i32.eqz (local.get $off)) (i32.eqz (local.get $len)))
          (then (return))))
      (else
        (local.set $record (call $tt_face_record (local.get $face)))
        (if (i32.and (i32.eq (local.get $arg1) (i32.const 0x66637474))
              (i32.eqz (i32.load offset=40 (local.get $record))))
          (then (return)))
        (local.set $data (call $g2w (i32.load offset=32 (local.get $record))))
        (local.set $off (select (i32.load offset=40 (local.get $record)) (i32.const 0)
          (i32.eqz (local.get $arg1))))
        (local.set $len (i32.sub (i32.load offset=36 (local.get $record)) (local.get $off)))))
    (if (i32.gt_u (local.get $arg2) (local.get $len)) (then (return)))
    (local.set $avail (i32.sub (local.get $len) (local.get $arg2)))
    ;; A null buffer asks how much there is to read.
    (if (i32.eqz (local.get $arg3))
      (then
        (i32.store offset=0 (global.get $reg_base) (local.get $avail))
        (return)))
    (local.set $n (select (local.get $arg4) (local.get $avail)
      (i32.lt_u (local.get $arg4) (local.get $avail))))
    (if (local.get $n)
      (then
        ;; sfnt table offsets address physical font storage. Only the output
        ;; is guest memory: adapt each destination page, including authority
        ;; memory from HEAP_SHARED, and release its span after writeback.
        (local.set $dst (local.get $arg3))
        (local.set $src (i32.add (local.get $data)
          (i32.add (local.get $off) (local.get $arg2))))
        (local.set $left (local.get $n))
        (loop $copy_pages
          (local.set $chunk (i32.sub (i32.const 4096)
            (i32.and (local.get $dst) (i32.const 4095))))
          (if (i32.gt_u (local.get $chunk) (local.get $left))
            (then (local.set $chunk (local.get $left))))
          (local.set $out (call $guest_span_in (local.get $dst) (local.get $chunk)))
          (memory.copy (local.get $out)
            (local.get $src) (local.get $chunk))
          (call $guest_span_writeback (local.get $dst) (local.get $out) (local.get $chunk))
          (local.set $dst (i32.add (local.get $dst) (local.get $chunk)))
          (local.set $src (i32.add (local.get $src) (local.get $chunk)))
          (local.set $left (i32.sub (local.get $left) (local.get $chunk)))
          (br_if $copy_pages (local.get $left)))))
    (i32.store offset=0 (global.get $reg_base) (local.get $n)))

  ;; CreateScalableFontResource writes a .FOT wrapper which AddFontResource
  ;; later resolves to the named TrueType file.  Our text stack can consume
  ;; the TTF directly, so retain that association in a tiny heap list.  The
  ;; VFS copy below also leaves a concrete resource behind on writable media;
  ;; the association is what keeps an imported read-only CD useful when it
  ;; contains an otherwise complete installed game (Alpha Centauri does).
  ;;
  ;; Node: next, resource path, source path, hidden flag.  Paths are owned
  ;; guest-heap copies because both callers commonly pass stack buffers.
  (func $handle_AddFontMemResourceEx (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (if (i32.and (i32.eqz (local.get $arg2)) (i32.ne (local.get $arg3) (i32.const 0)))
      (then
        (i32.store offset=0 (global.get $reg_base) (call $tt_mem_add (local.get $arg0) (local.get $arg1)))
        (if (i32.load offset=0 (global.get $reg_base)) (then (call $gs32 (local.get $arg3) (i32.const 1))))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))))

  (func $handle_RemoveFontMemResourceEx (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $tt_mem_remove (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  (global $scalable_font_resources (mut i32) (i32.const 0))

  (func $scalable_font_source_for (param $resource i32) (result i32)
    (local $node i32)
    (if (i32.eqz (local.get $resource)) (then (return (i32.const 0))))
    (local.set $node (global.get $scalable_font_resources))
    (block $done (loop $scan
      (br_if $done (i32.eqz (local.get $node)))
      (if (call $tt_subst_name_equal
            (call $g2w (local.get $resource))
            (call $g2w (call $gl32 (i32.add (local.get $node) (i32.const 4)))))
        (then (return (call $gl32 (i32.add (local.get $node) (i32.const 8))))))
      (local.set $node (call $gl32 (local.get $node)))
      (br $scan)))
    (i32.const 0))

  (func $handle_CreateScalableFontResourceA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $source i32) (local $source_owned i32) (local $resource_copy i32)
    (local $source_copy i32) (local $node i32)
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (block $done
      (br_if $done (i32.or (i32.eqz (local.get $arg1)) (i32.eqz (local.get $arg2))))
      ;; ERROR_FILE_EXISTS when the destination already exists, including a
      ;; resource created earlier in this process.
      (br_if $done (i32.ne
        (call $host_fs_get_file_attributes (call $g2w (local.get $arg1)) (i32.const 0))
        (i32.const -1)))
      (br_if $done (call $scalable_font_source_for (local.get $arg1)))

      (if (local.get $arg3)
        (then
          (local.set $source (call $ver_join_path_a (local.get $arg3) (local.get $arg2)))
          (local.set $source_owned (i32.const 1)))
        (else (local.set $source (local.get $arg2))))
      (br_if $done (i32.eqz (local.get $source)))
      ;; Only TrueType data is accepted.  Opening merely validates/caches the
      ;; face; it does not enumerate it until AddFontResource is called.
      (br_if $done (i32.lt_s (call $tt_face_open (local.get $source)) (i32.const 0)))

      (local.set $resource_copy (call $guest_strdup (local.get $arg1)))
      (local.set $source_copy (call $guest_strdup (local.get $source)))
      (br_if $done (i32.or (i32.eqz (local.get $resource_copy))
                           (i32.eqz (local.get $source_copy))))
      (local.set $node (call $heap_alloc (i32.const 16)))
      (br_if $done (i32.eqz (local.get $node)))
      (call $gs32 (local.get $node) (global.get $scalable_font_resources))
      (call $gs32 (i32.add (local.get $node) (i32.const 4)) (local.get $resource_copy))
      (call $gs32 (i32.add (local.get $node) (i32.const 8)) (local.get $source_copy))
      (call $gs32 (i32.add (local.get $node) (i32.const 12)) (local.get $arg0))
      (global.set $scalable_font_resources (local.get $node))

      ;; A copied TTF is sufficient as our concrete .FOT representation.
      ;; Ignore a read-only-drive failure: the validated association above is
      ;; still process-local, matching the visibility of a hidden resource.
      (drop (call $host_fs_copy_file
        (call $g2w (local.get $source)) (call $g2w (local.get $arg1))
        (i32.const 1) (i32.const 0)))
      (global.set $last_error (i32.const 0))
      (i32.store offset=0 (global.get $reg_base) (i32.const 1)))
    (if (local.get $source_owned)
      (then (if (local.get $source) (then (call $heap_free (local.get $source))))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))))

  ;; Install a font resource: Win16/Win9x bitmap strikes in the WAT text
  ;; rasterizer, or a TrueType file in the scalable face registry.
  ;;
  ;; A .TTF carries no FNT strikes, so the bitmap loader rejects it and the
  ;; call used to return 0 - and 0 is not a soft failure to a guest, it is
  ;; "no fonts were added". fontview.exe tests the result and destroys its own
  ;; window without painting, so the file it was launched on never appeared.
  ;; One path resolution for installation and retirement. A known scalable
  ;; resource names its source font; do not register the compatibility .FOT
  ;; copy as a second independent TrueType file before consulting that mapping.
  (func $font_resource_change (param $resource i32) (param $remove i32) (result i32)
    (local $source i32) (local $result i32)
    (if (i32.eqz (local.get $resource)) (then (return (i32.const 0))))
    (local.set $source (call $scalable_font_source_for (local.get $resource)))
    (if (i32.eqz (local.get $source))
      (then (local.set $source (local.get $resource))))
    (local.set $result
      (if (result i32) (local.get $remove)
        (then (call $gdi_bitmap_font_remove_resource (local.get $source)))
        (else (call $gdi_bitmap_font_add_resource (local.get $source)))))
    (if (i32.le_s (local.get $result) (i32.const 0))
      (then (local.set $result
        (if (result i32) (local.get $remove)
          (then (call $tt_reg_remove (local.get $source)))
          (else (call $tt_reg_add (local.get $source)))))))
    (local.get $result))

  (func $handle_AddFontResourceA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base)
      (call $font_resource_change (local.get $arg0) (i32.const 0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  (func $handle_RemoveFontResourceA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base)
      (call $font_resource_change (local.get $arg0) (i32.const 1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  (func $handle_EnumFontsA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $ret i32)
    (local.set $ret (call $gl32 (i32.load offset=16 (global.get $reg_base))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
    (call $gdi_font_enum_start (local.get $arg2) (local.get $arg3)
      (local.get $ret) (i32.load offset=16 (global.get $reg_base)) (local.get $arg1)
      (i32.const 0) (i32.const 0xFF)))

  ;; EnumFontsW(hdc, lpszFace, proc, lParam) → INT. The callback receives
  ;; LOGFONTW/TEXTMETRICW records, matching the existing wide family walk.
  (func $handle_EnumFontsW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $ret i32)
    (local.set $ret (call $gl32 (i32.load offset=16 (global.get $reg_base))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
    (call $gdi_font_enum_start (local.get $arg2) (local.get $arg3)
      (local.get $ret) (i32.load offset=16 (global.get $reg_base)) (local.get $arg1)
      (i32.const 1) (i32.const 0xFF)))

  (func $handle_SetMetaFileBitsEx (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $header i32) (local $valid i32) (local $size i32)
    (local $data i32) (local $temporary i32) (local $result i32)
    (local $offset i32) (local $guest i32) (local $chunk i32)
    (block $done
      (br_if $done (i32.or (i32.eqz (local.get $arg1))
        (i32.lt_u (local.get $arg0) (i32.const 18))))
      ;; Validate only the bounded header before choosing the retained extent.
      (local.set $header (call $guest_span_in (local.get $arg1) (i32.const 18)))
      (local.set $valid (call $gdi_metafile_valid_wmf (local.get $header) (local.get $arg0)))
      (local.set $size (i32.shl (i32.load offset=6 (local.get $header)) (i32.const 1)))
      (call $guest_span_release (local.get $header) (i32.const 18))
      (br_if $done (i32.eqz (local.get $valid)))
      ;; WMF's declared words exclude allocation padding; EMF keeps nSize.
      (br_if $done (i32.gt_u (local.get $size) (global.get $DIB_BACKING_BASE_SIZE)))
      (local.set $data (call $g2w_affine_span (local.get $arg1) (local.get $size)))
      (if (i32.eq (local.get $data) (global.get $NULL_SENTINEL)) (then
        ;; The DIB allocator supplies contiguous, length-bounded storage.
        ;; Never feed a long stream into the fixed guest-span arena.
        (local.set $temporary (call $dib_alloc (local.get $size)))
        (br_if $done (i32.eqz (local.get $temporary)))
        (local.set $data (call $g2w (local.get $temporary)))
        (block $copied (loop $gather
          (br_if $copied (i32.ge_u (local.get $offset) (local.get $size)))
          (local.set $guest (i32.add (local.get $arg1) (local.get $offset)))
          (local.set $chunk (i32.sub (i32.const 4096)
            (i32.and (local.get $guest) (i32.const 4095))))
          (if (i32.gt_u (local.get $chunk) (i32.sub (local.get $size) (local.get $offset)))
            (then (local.set $chunk (i32.sub (local.get $size) (local.get $offset)))))
          (memory.copy (i32.add (local.get $data) (local.get $offset))
            (call $g2w (local.get $guest)) (local.get $chunk))
          (local.set $offset (i32.add (local.get $offset) (local.get $chunk)))
          (br $gather)))))
      (local.set $result (call $gdi_metafile_create
        (i32.const 6) (local.get $data) (local.get $size)))
      (if (local.get $temporary) (then (call $dib_free_wasm (local.get $data)))))
    (i32.store offset=0 (global.get $reg_base) (local.get $result))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))))

  (func $handle_GetMetaFileBitsEx (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $copy i32) (local $source i32) (local $dest i32)
    (local $offset i32) (local $chunk i32) (local $physical i32)
    ;; The shared helper retains its physical-destination ABI. Query the size
    ;; first, then scatter only the unsigned bounded prefix to guest pages.
    (local.set $copy (call $gdi_metafile_bits
      (local.get $arg0) (i32.const 6) (local.get $arg1) (i32.const 0)))
    (if (local.get $arg2) (then
      (if (i32.gt_u (local.get $copy) (local.get $arg1))
        (then (local.set $copy (local.get $arg1))))
      (if (local.get $copy) (then
        (local.set $source (i32.load offset=24
          (call $gdi_metafile_record (local.get $arg0) (i32.const 6))))
        (block $done (loop $scatter
          (br_if $done (i32.ge_u (local.get $offset) (local.get $copy)))
          (local.set $dest (i32.add (local.get $arg2) (local.get $offset)))
          (local.set $chunk (i32.sub (i32.const 4096)
            (i32.and (local.get $dest) (i32.const 4095))))
          (if (i32.gt_u (local.get $chunk) (i32.sub (local.get $copy) (local.get $offset)))
            (then (local.set $chunk (i32.sub (local.get $copy) (local.get $offset)))))
          (local.set $physical (call $g2w (local.get $dest)))
          (memory.copy (local.get $physical)
            (i32.add (local.get $source) (local.get $offset)) (local.get $chunk))
          (call $page_watch_write (local.get $physical) (local.get $chunk))
          (local.set $offset (i32.add (local.get $offset) (local.get $chunk)))
          (br $scatter)))))))
    (i32.store offset=0 (global.get $reg_base) (local.get $copy))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))))

  (func $handle_SetEnhMetaFileBits (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $header i32) (local $valid i32) (local $size i32)
    (local $data i32) (local $temporary i32) (local $result i32)
    (local $offset i32) (local $guest i32) (local $chunk i32)
    (block $done
      (br_if $done (i32.or (i32.eqz (local.get $arg1))
        (i32.lt_u (local.get $arg0) (i32.const 88))))
      ;; Validate only the bounded header before choosing the retained extent.
      (local.set $header (call $guest_span_in (local.get $arg1) (i32.const 88)))
      (local.set $valid (call $gdi_metafile_valid_emf (local.get $header) (local.get $arg0)))
      (local.set $size (local.get $arg0))
      (call $guest_span_release (local.get $header) (i32.const 88))
      (br_if $done (i32.eqz (local.get $valid)))
      ;; WMF's declared words exclude allocation padding; EMF keeps nSize.
      (br_if $done (i32.gt_u (local.get $size) (global.get $DIB_BACKING_BASE_SIZE)))
      (local.set $data (call $g2w_affine_span (local.get $arg1) (local.get $size)))
      (if (i32.eq (local.get $data) (global.get $NULL_SENTINEL)) (then
        ;; The DIB allocator supplies contiguous, length-bounded storage.
        ;; Never feed a long stream into the fixed guest-span arena.
        (local.set $temporary (call $dib_alloc (local.get $size)))
        (br_if $done (i32.eqz (local.get $temporary)))
        (local.set $data (call $g2w (local.get $temporary)))
        (block $copied (loop $gather
          (br_if $copied (i32.ge_u (local.get $offset) (local.get $size)))
          (local.set $guest (i32.add (local.get $arg1) (local.get $offset)))
          (local.set $chunk (i32.sub (i32.const 4096)
            (i32.and (local.get $guest) (i32.const 4095))))
          (if (i32.gt_u (local.get $chunk) (i32.sub (local.get $size) (local.get $offset)))
            (then (local.set $chunk (i32.sub (local.get $size) (local.get $offset)))))
          (memory.copy (i32.add (local.get $data) (local.get $offset))
            (call $g2w (local.get $guest)) (local.get $chunk))
          (local.set $offset (i32.add (local.get $offset) (local.get $chunk)))
          (br $gather)))))
      (local.set $result (call $gdi_metafile_create
        (i32.const 7) (local.get $data) (local.get $size)))
      (if (local.get $temporary) (then (call $dib_free_wasm (local.get $data)))))
    (i32.store offset=0 (global.get $reg_base) (local.get $result))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))))

  (func $handle_GetEnhMetaFileBits (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $copy i32) (local $source i32) (local $dest i32)
    (local $offset i32) (local $chunk i32) (local $physical i32)
    ;; The shared helper retains its physical-destination ABI. Query the size
    ;; first, then scatter only the unsigned bounded prefix to guest pages.
    (local.set $copy (call $gdi_metafile_bits
      (local.get $arg0) (i32.const 7) (local.get $arg1) (i32.const 0)))
    (if (local.get $arg2) (then
      (if (i32.gt_u (local.get $copy) (local.get $arg1))
        (then (local.set $copy (local.get $arg1))))
      (if (local.get $copy) (then
        (local.set $source (i32.load offset=24
          (call $gdi_metafile_record (local.get $arg0) (i32.const 7))))
        (block $done (loop $scatter
          (br_if $done (i32.ge_u (local.get $offset) (local.get $copy)))
          (local.set $dest (i32.add (local.get $arg2) (local.get $offset)))
          (local.set $chunk (i32.sub (i32.const 4096)
            (i32.and (local.get $dest) (i32.const 4095))))
          (if (i32.gt_u (local.get $chunk) (i32.sub (local.get $copy) (local.get $offset)))
            (then (local.set $chunk (i32.sub (local.get $copy) (local.get $offset)))))
          (local.set $physical (call $g2w (local.get $dest)))
          (memory.copy (local.get $physical)
            (i32.add (local.get $source) (local.get $offset)) (local.get $chunk))
          (call $page_watch_write (local.get $physical) (local.get $chunk))
          (local.set $offset (i32.add (local.get $offset) (local.get $chunk)))
          (br $scatter)))))))
    (i32.store offset=0 (global.get $reg_base) (local.get $copy))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))))

  (func $handle_CopyEnhMetaFileA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_metafile_copy (local.get $arg0) (i32.const 7)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))))

  (func $handle_DeleteEnhMetaFile (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (if (result i32)
        (i32.ne (call $gdi_metafile_record (local.get $arg0) (i32.const 7)) (i32.const 0))
        (then (call $gdi_object_delete_full (local.get $arg0)))
        (else (i32.const 0))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  (func $handle_GetEnhMetaFileHeader (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_enh_metafile_header
      (local.get $arg0) (local.get $arg1) (local.get $arg2)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))))

  (func $handle_GetEnhMetaFilePaletteEntries (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (if (i32.eqz (call $gdi_metafile_record (local.get $arg0) (i32.const 7)))
      (then (i32.store offset=0 (global.get $reg_base) (i32.const -1))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))))

  (func $handle_PlayEnhMetaFile (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $rect i32)
    ;; The player takes a physical RECT; guest pages may have separate backing.
    (local.set $rect (call $guest_span_in (local.get $arg2) (i32.const 16)))
    (i32.store offset=0 (global.get $reg_base) (call $gdi_metafile_play_emf
      (local.get $arg0) (local.get $arg1) (local.get $rect)))
    (call $guest_span_release (local.get $rect) (i32.const 16))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))))

  (func $handle_GetWinMetaFileBits (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $temporary i32) (local $n i32) (local $src i32) (local $dst i32) (local $left i32) (local $chunk i32)
    (if (i32.eqz (call $gdi_metafile_record (local.get $arg0) (i32.const 7))) (then (i32.store offset=0 (global.get $reg_base) (i32.const 0))) (else
      (local.set $temporary (call $gdi_metafile_convert_emf_to_wmf (local.get $arg0)))
      (if (i32.eqz (local.get $temporary)) (then (i32.store offset=0 (global.get $reg_base) (i32.const 0))) (else
        ;; Query the physical helper, then scatter only the bounded prefix; keep the temporary alive through the final partial page.
        (local.set $n (call $gdi_metafile_bits (local.get $temporary) (i32.const 6) (local.get $arg1) (i32.const 0)))
        (if (local.get $arg2) (then (local.set $n (select (local.get $arg1) (local.get $n) (i32.lt_u (local.get $arg1) (local.get $n))))
          (local.set $src (i32.load offset=24 (call $gdi_metafile_record (local.get $temporary) (i32.const 6)))) (local.set $dst (local.get $arg2)) (local.set $left (local.get $n))
          (block $done (loop $copy_pages (br_if $done (i32.eqz (local.get $left)))
            (local.set $chunk (i32.sub (i32.const 4096) (i32.and (local.get $dst) (i32.const 4095))))
            (if (i32.gt_u (local.get $chunk) (local.get $left)) (then (local.set $chunk (local.get $left)))) (memory.copy (call $g2w (local.get $dst)) (local.get $src) (local.get $chunk))
            (local.set $src (i32.add (local.get $src) (local.get $chunk))) (local.set $dst (i32.add (local.get $dst) (local.get $chunk))) (local.set $left (i32.sub (local.get $left) (local.get $chunk))) (br $copy_pages)))))
        (i32.store offset=0 (global.get $reg_base) (local.get $n)) (drop (call $gdi_object_delete_full (local.get $temporary)))))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))))

  (func $handle_SetWinMetaFileBits (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $data i32)
    (if (local.get $arg1) (then (local.set $data (call $g2w (local.get $arg1)))))
    (i32.store offset=0 (global.get $reg_base) (if (result i32) (call $gdi_metafile_valid_wmf (local.get $data) (local.get $arg0))
        (then (call $gdi_metafile_convert_wmf_to_emf
          (local.get $data) (local.get $arg0)))
        (else (i32.const 0))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))))

  (func $handle_GetICMProfileA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $dst i32) (local $profile_g i32) (local $required i32)
    (if (i32.or
          (i32.eqz (call $gdi_dc_state_entry (local.get $arg0) (i32.const 0)))
          (i32.eqz (local.get $arg1)))
      (then (i32.store offset=0 (global.get $reg_base) (i32.const 0)))
      (else
        (local.set $profile_g (call $gdi_dc_meta_get
          (local.get $arg0) (i32.const 32) (i32.const 0)))
        (local.set $required (i32.const 29))
        (if (local.get $profile_g)
          (then (local.set $required
            (i32.add (call $guest_strlen (local.get $profile_g)) (i32.const 1)))))
        (if (i32.or (i32.eqz (local.get $arg2))
              (i32.lt_u (call $gl32 (local.get $arg1)) (local.get $required)))
          (then
            (call $gs32 (local.get $arg1) (local.get $required))
            (i32.store offset=0 (global.get $reg_base) (i32.const 0)))
          (else
            (if (local.get $profile_g)
              (then (call $guest_strcpy (local.get $arg2) (local.get $profile_g)))
              (else
                ;; Keep the destination in guest space; each word may cross a mapping.
                (local.set $dst (local.get $arg2))
                (call $gs32 (local.get $dst) (i32.const 0x42475273))
                (call $gs32 (i32.add (local.get $dst) (i32.const 4)) (i32.const 0x6C6F4320))
                (call $gs32 (i32.add (local.get $dst) (i32.const 8)) (i32.const 0x5320726F))
                (call $gs32 (i32.add (local.get $dst) (i32.const 12)) (i32.const 0x65636170))
                (call $gs32 (i32.add (local.get $dst) (i32.const 16)) (i32.const 0x6F725020))
                (call $gs32 (i32.add (local.get $dst) (i32.const 20)) (i32.const 0x656C6966))
                (call $gs32 (i32.add (local.get $dst) (i32.const 24)) (i32.const 0x6D63692E))
                (call $gs8 (i32.add (local.get $dst) (i32.const 28)) (i32.const 0))))
            (call $gs32 (local.get $arg1) (local.get $required))
            (i32.store offset=0 (global.get $reg_base) (i32.const 1))))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))))

  (func $handle_SetICMMode (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (i32.eqz (call $gdi_dc_state_entry (local.get $arg0) (i32.const 0)))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
        (return)))
    (if (i32.eq (local.get $arg1) (i32.const 3))
      (then (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_meta_get
        (local.get $arg0) (i32.const 28) (i32.const 1))))
      (else
        (if (i32.or (i32.eq (local.get $arg1) (i32.const 1))
              (i32.eq (local.get $arg1) (i32.const 2)))
          (then (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_meta_set
            (local.get $arg0) (i32.const 28) (local.get $arg1) (i32.const 1))))
          (else (i32.store offset=0 (global.get $reg_base) (i32.const 0))))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))))

  (func $handle_SetICMProfileA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $meta i32) (local $length i32) (local $copy_g i32) (local $old_g i32)
    (if (i32.or (i32.eqz (local.get $arg1))
          (i32.eqz (call $gdi_dc_state_entry (local.get $arg0) (i32.const 0))))
      (then (i32.store offset=0 (global.get $reg_base) (i32.const 0)))
      (else
        (local.set $length (call $guest_strlen (local.get $arg1)))
        (if (i32.or (i32.eqz (local.get $length)) (i32.ge_u (local.get $length) (i32.const 65536)))
          (then (i32.store offset=0 (global.get $reg_base) (i32.const 0)))
          (else
            (local.set $copy_g (call $guest_strdup (local.get $arg1)))
            (if (i32.eqz (local.get $copy_g))
              (then (i32.store offset=0 (global.get $reg_base) (i32.const 0)))
              (else
                (local.set $meta (call $gdi_dc_meta_entry (local.get $arg0) (i32.const 1)))
                (if (i32.eqz (local.get $meta))
                  (then (call $heap_free (local.get $copy_g)) (i32.store offset=0 (global.get $reg_base) (i32.const 0)))
                  (else
                    (local.set $old_g (i32.load offset=32 (local.get $meta)))
                    (i32.store offset=32 (local.get $meta) (local.get $copy_g))
                    (if (local.get $old_g) (then (call $heap_free (local.get $old_g))))
                    (i32.store offset=0 (global.get $reg_base) (i32.const 1))))))))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))))

  (func $handle_ColorMatchToTarget (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (i32.or
          (i32.eqz (call $gdi_dc_state_entry (local.get $arg0) (i32.const 0)))
          (i32.or (i32.lt_u (local.get $arg2) (i32.const 1)) (i32.gt_u (local.get $arg2) (i32.const 3))))
      (then (i32.store offset=0 (global.get $reg_base) (i32.const 0)))
      (else
        (if (i32.and (i32.eq (local.get $arg2) (i32.const 1))
              (i32.eqz (call $gdi_dc_state_entry (local.get $arg1) (i32.const 0))))
          (then (i32.store offset=0 (global.get $reg_base) (i32.const 0)))
          (else
            (drop (call $gdi_dc_meta_set (local.get $arg0) (i32.const 36)
              (select (local.get $arg1) (i32.const 0) (i32.eq (local.get $arg2) (i32.const 1))) (i32.const 0)))
            (drop (call $gdi_dc_meta_set (local.get $arg0) (i32.const 40)
              (local.get $arg2) (i32.const 0)))
            (i32.store offset=0 (global.get $reg_base) (i32.const 1))))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))))

  (func $handle_ResetDCA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (select (local.get $arg0) (i32.const 0)
      (i32.ne (call $gdi_dc_state_entry (local.get $arg0) (i32.const 0)) (i32.const 0))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))))

  ;; ============================================================
  ;; GDI HANDLERS MOVED FROM 09a-handlers.wat
  ;; 116 more $handle_* GDI entry points — DC state, blits, shapes, text, fonts,
  ;; regions, paths, palettes, DIBs and metafiles. The catch-all file held more GDI
  ;; surface than this one did.
  ;; ============================================================

  ;; 86: GetDeviceCaps
  (func $handle_GetDeviceCaps (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $screen i32)
    ;; Letter printer: 8.5x11 inches at 300 DPI, printable 8x10.5 inches.
    (if (i32.and
          (i32.ne (global.get $printer_hdc) (i32.const 0))
          (i32.eq (local.get $arg0) (global.get $printer_hdc)))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (if (i32.eq (local.get $arg1) (i32.const 2)) (then (i32.store offset=0 (global.get $reg_base) (i32.const 2))))    ;; DT_RASPRINTER
        (if (i32.eq (local.get $arg1) (i32.const 4)) (then (i32.store offset=0 (global.get $reg_base) (i32.const 216))))  ;; HORZSIZE mm
        (if (i32.eq (local.get $arg1) (i32.const 6)) (then (i32.store offset=0 (global.get $reg_base) (i32.const 279))))  ;; VERTSIZE mm
        (if (i32.eq (local.get $arg1) (i32.const 8)) (then (i32.store offset=0 (global.get $reg_base) (i32.const 2400)))) ;; HORZRES
        (if (i32.eq (local.get $arg1) (i32.const 10)) (then (i32.store offset=0 (global.get $reg_base) (i32.const 3150)))) ;; VERTRES
        (if (i32.eq (local.get $arg1) (i32.const 12)) (then (i32.store offset=0 (global.get $reg_base) (i32.const 32))))   ;; BITSPIXEL
        (if (i32.eq (local.get $arg1) (i32.const 14)) (then (i32.store offset=0 (global.get $reg_base) (i32.const 1))))    ;; PLANES
        (if (i32.eq (local.get $arg1) (i32.const 88)) (then (i32.store offset=0 (global.get $reg_base) (i32.const 300))))  ;; LOGPIXELSX
        (if (i32.eq (local.get $arg1) (i32.const 90)) (then (i32.store offset=0 (global.get $reg_base) (i32.const 300))))  ;; LOGPIXELSY
        (if (i32.eq (local.get $arg1) (i32.const 110)) (then (i32.store offset=0 (global.get $reg_base) (i32.const 2550)))) ;; PHYSICALWIDTH
        (if (i32.eq (local.get $arg1) (i32.const 111)) (then (i32.store offset=0 (global.get $reg_base) (i32.const 3300)))) ;; PHYSICALHEIGHT
        (if (i32.eq (local.get $arg1) (i32.const 112)) (then (i32.store offset=0 (global.get $reg_base) (i32.const 75))))   ;; PHYSICALOFFSETX
        (if (i32.eq (local.get $arg1) (i32.const 113)) (then (i32.store offset=0 (global.get $reg_base) (i32.const 75))))   ;; PHYSICALOFFSETY
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
        (return)))
    ;; Return reasonable defaults for common caps
    ;; TECHNOLOGY=2, HORZSIZE=4, VERTSIZE=6, HORZRES=8, VERTRES=10,
    ;; RASTERCAPS=38, ASPECT*=40/42/44, LOGPIXELSX=88, LOGPIXELSY=90.
    ;; Unknown caps default to 0. Leaving EAX untouched here leaks unrelated
    ;; previous API return values into layout code (RichEdit queries several
    ;; display caps while positioning typed text).
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (if (i32.eq (local.get $arg1) (i32.const 2))
    (then (i32.store offset=0 (global.get $reg_base) (i32.const 1))))   ;; TECHNOLOGY: DT_RASDISPLAY
    (if (i32.eq (local.get $arg1) (i32.const 4))
    (then
      (local.set $screen (call $host_get_screen_size))
      (i32.store offset=0 (global.get $reg_base) (i32.div_u
          (i32.mul (i32.and (local.get $screen) (i32.const 0xFFFF)) (i32.const 254))
          (i32.const 960)))))                ;; HORZSIZE in millimeters
    (if (i32.eq (local.get $arg1) (i32.const 6))
    (then
      (local.set $screen (call $host_get_screen_size))
      (i32.store offset=0 (global.get $reg_base) (i32.div_u
          (i32.mul (i32.shr_u (local.get $screen) (i32.const 16)) (i32.const 254))
          (i32.const 960)))))                ;; VERTSIZE in millimeters
    (if (i32.or (i32.eq (local.get $arg1) (i32.const 8)) (i32.eq (local.get $arg1) (i32.const 10)))
    (then
    (local.set $screen (call $host_get_screen_size))
    (if (i32.eq (local.get $arg1) (i32.const 8))
    (then (i32.store offset=0 (global.get $reg_base) (i32.and (local.get $screen) (i32.const 0xFFFF)))))  ;; HORZRES
    (if (i32.eq (local.get $arg1) (i32.const 10))
    (then (i32.store offset=0 (global.get $reg_base) (i32.shr_u (local.get $screen) (i32.const 16)))))))
    (if (i32.eq (local.get $arg1) (i32.const 88))
    (then (i32.store offset=0 (global.get $reg_base) (i32.const 96))))   ;; LOGPIXELSX
    (if (i32.eq (local.get $arg1) (i32.const 90))
    (then (i32.store offset=0 (global.get $reg_base) (i32.const 96))))   ;; LOGPIXELSY
    (if (i32.eq (local.get $arg1) (i32.const 12))
    (then (i32.store offset=0 (global.get $reg_base) (call $gdi_display_bpp))))  ;; BITSPIXEL
    (if (i32.eq (local.get $arg1) (i32.const 14))
    (then (i32.store offset=0 (global.get $reg_base) (i32.const 1))))   ;; PLANES
    (if (i32.eq (local.get $arg1) (i32.const 24))
    (then (i32.store offset=0 (global.get $reg_base) (select (i32.const 20) (i32.const -1) (i32.eq (call $gdi_display_bpp) (i32.const 8))))))  ;; NUMCOLORS — -1 = >256 colors
    (if (i32.eq (local.get $arg1) (i32.const 36))
    (then (i32.store offset=0 (global.get $reg_base) (i32.const 1))))   ;; CLIPCAPS: CP_RECTANGLE
    (if (i32.eq (local.get $arg1) (i32.const 38))
    (then (i32.store offset=0 (global.get $reg_base) (i32.or (i32.const 15033) (select (i32.const 256) (i32.const 0) (i32.eq (call $gdi_display_bpp) (i32.const 8))))))) ;; RASTERCAPS: common raster ops
    (if (i32.eq (local.get $arg1) (i32.const 40))
    (then (i32.store offset=0 (global.get $reg_base) (i32.const 36))))  ;; ASPECTX
    (if (i32.eq (local.get $arg1) (i32.const 42))
    (then (i32.store offset=0 (global.get $reg_base) (i32.const 36))))  ;; ASPECTY
    (if (i32.eq (local.get $arg1) (i32.const 44))
    (then (i32.store offset=0 (global.get $reg_base) (i32.const 51))))  ;; ASPECTXY
    (if (i32.eq (local.get $arg1) (i32.const 104))
    (then (i32.store offset=0 (global.get $reg_base) (select (i32.const 256) (i32.const 0) (i32.eq (call $gdi_display_bpp) (i32.const 8))))))   ;; SIZEPALETTE
    (if (i32.eq (local.get $arg1) (i32.const 108))
    (then (i32.store offset=0 (global.get $reg_base) (i32.const 24))))  ;; COLORRES — 24-bit color
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))) (return)
  )

  ;; 131: TabbedTextOutA — WAT-owned tab parsing and glyph-mask composition.
  (func $handle_TabbedTextOutA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_tabbed_text
      (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $arg3) (local.get $arg4)
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28)))
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32)))
      (i32.const 0) (i32.const 1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 36)))
  )

  ;; 249: SetViewportExtEx(hdc, x, y, lpSize) → BOOL
  (func $handle_SetViewportExtEx (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (local.get $arg3)
      (then
        (call $getcursorpos_store_long (local.get $arg3)
          (call $gdi_dc_get_field (local.get $arg0) (i32.const 64) (i32.const 1)))
        (call $getcursorpos_store_long (i32.add (local.get $arg3) (i32.const 4))
          (call $gdi_dc_get_field (local.get $arg0) (i32.const 68) (i32.const 1)))))
    ;; Each extent is tested on its own — see $handle_SetWindowExtEx. A raw
    ;; `i32.and` here is a bit mask, and rejected (1, 2) as if it were zero.
    ;; Fixed mapping modes ignore extent requests, including zero values.
    ;; Keep the optional previous-size output and stdcall result unchanged.
    (if (i32.le_u
          (call $gdi_dc_get_field (local.get $arg0) (i32.const 36) (i32.const 1))
          (i32.const 6))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 1))
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    (if (i32.and (i32.ne (local.get $arg1) (i32.const 0))
                 (i32.ne (local.get $arg2) (i32.const 0)))
      (then
        (drop (call $gdi_dc_set_field (local.get $arg0) (i32.const 64) (local.get $arg1) (i32.const 1)))
        (drop (call $gdi_dc_set_field (local.get $arg0) (i32.const 68) (local.get $arg2) (i32.const 1)))
        (i32.store offset=0 (global.get $reg_base) (i32.const 1)))
      (else (i32.store offset=0 (global.get $reg_base) (i32.const 0))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
  )

  ;; 254: GetTextExtentPoint32A — font-aware via host
  (func $handle_GetTextExtentPoint32A (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $text i32) (local $size i32) (local $length i32)
    (local $copy i32) (local $i i32) (local $result i32)
    ;; Preserve the original NULL translations, including the sentinel's
    ;; DWORD clear and the core's successful NULL-SIZE writes.
    (if (i32.eqz (local.get $arg1))
      (then (local.set $text (call $g2w (local.get $arg1)))))
    (if (i32.eqz (local.get $arg3))
      (then (local.set $size (call $g2w (local.get $arg3)))))
    (block $done
      ;; Validate before multiplying or consuming a counted guest input.
      (br_if $done (i32.gt_u (local.get $arg2) (i32.const 65536)))
      (if (i32.and (i32.ne (local.get $arg1) (i32.const 0))
            (i32.gt_u (local.get $arg2) (i32.const 0)))
        (then
          (local.set $length (local.get $arg2))
          (local.set $text (call $g2w_affine_span (local.get $arg1) (local.get $length)))
          (if (i32.eq (local.get $text) (global.get $NULL_SENTINEL))
            (then
              ;; Bounded private storage keeps long counted input separate
              ;; from the SIZE span and leaves the measurement core unchanged.
              (local.set $copy (call $heap_alloc (local.get $length)))
              (br_if $done (i32.eqz (local.get $copy)))
              (local.set $text (call $g2w (local.get $copy)))
              (loop $copy_text
                (i32.store8 (i32.add (local.get $text) (local.get $i))
                  (call $gl8 (i32.add (local.get $arg1) (local.get $i))))
                (local.set $i (i32.add (local.get $i) (i32.const 1)))
                (br_if $copy_text (i32.lt_u (local.get $i) (local.get $length))))))))
      (if (local.get $arg3)
        (then (local.set $size (call $guest_span_in (local.get $arg3) (i32.const 8)))))
      (local.set $result (call $gdi_text_extent_ex
        (local.get $arg0) (local.get $text) (local.get $arg2)
        (i32.const 0) (i32.const 0) (i32.const 0)
        (local.get $size) (i32.const 0))))
    (if (local.get $copy) (then (call $heap_free (local.get $copy))))
    (if (local.get $arg3) (then
      (if (local.get $result)
        (then (call $guest_span_writeback (local.get $arg3) (local.get $size) (i32.const 8)))
        (else (call $guest_span_release (local.get $size) (i32.const 8))))))
    (i32.store offset=0 (global.get $reg_base) (local.get $result))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
  )

  ;; 312: SaveDC(hdc) → saved state index.
  (func $handle_SaveDC (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_save (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; 313: RestoreDC(hdc, nSavedDC) → BOOL.
  (func $handle_RestoreDC (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_restore (local.get $arg0) (local.get $arg1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
  )

  ;; 314: GetTextMetricsW — zero-fill, return 1
  (func $handle_GetTextMetricsW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $packed i32) (local $h i32) (local $aveW i32) (local $wa i32)
    ;; gathered whole: TEXTMETRICW may straddle two sparsely-backed guest pages
    (local.set $wa (call $guest_span_in (local.get $arg1) (i32.const 60)))
    (if (call $gdi_bitmap_text_metrics_write
          (local.get $arg0) (local.get $wa) (i32.const 1))
      (then
        (call $guest_span_writeback (local.get $arg1) (local.get $wa) (i32.const 60))
        (i32.store offset=0 (global.get $reg_base) (i32.const 1))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
        (return)))
    (local.set $packed (call $host_get_text_metrics (local.get $arg0)))
    (local.set $h (i32.and (local.get $packed) (i32.const 0xFFFF)))
    (local.set $aveW (i32.shr_u (local.get $packed) (i32.const 16)))
    (call $zero_memory (local.get $wa) (i32.const 60))
    (i32.store offset=0 (local.get $wa) (local.get $h))                              ;; tmHeight
    (i32.store offset=4 (local.get $wa) (i32.sub (local.get $h) (i32.const 3)))      ;; tmAscent
    (i32.store offset=8 (local.get $wa) (i32.const 3))                               ;; tmDescent
    (i32.store offset=20 (local.get $wa) (local.get $aveW))                          ;; tmAveCharWidth
    (i32.store offset=24 (local.get $wa) (i32.mul (local.get $aveW) (i32.const 2)))  ;; tmMaxCharWidth
    (i32.store offset=28 (local.get $wa) (i32.const 400))                            ;; tmWeight
    (i32.store offset=36 (local.get $wa) (i32.const 96))                             ;; tmDigitizedAspectX
    (i32.store offset=40 (local.get $wa) (i32.const 96))                             ;; tmDigitizedAspectY
    (i32.store16 offset=44 (local.get $wa) (i32.const 32))                           ;; tmFirstChar
    (i32.store16 offset=46 (local.get $wa) (i32.const 255))                          ;; tmLastChar
    (i32.store16 offset=48 (local.get $wa) (i32.const 31))                           ;; tmDefaultChar
    (i32.store16 offset=50 (local.get $wa) (i32.const 32))                           ;; tmBreakChar
    (i32.store8 offset=55 (local.get $wa) (i32.const 0x26)) ;; tmPitchAndFamily
    (i32.store8 offset=56 (local.get $wa)
      (call $gdi_dc_text_charset (local.get $arg0))) ;; tmCharSet
    (call $guest_span_writeback (local.get $arg1) (local.get $wa) (i32.const 60))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))) (return)
  )

  ;; 315: CreateFontIndirectW — LOGFONTW at arg0
  (func $handle_CreateFontIndirectW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $lf i32) (local $face i32) (local $handle i32) (local $face_wa i32)
    (local $chars i32) (local $bytes i32)
    (local.set $lf (if (result i32) (local.get $arg0)
      (then (call $guest_span_in (local.get $arg0) (i32.const 92)))
      (else (call $g2w (local.get $arg0)))))
    (local.set $face (call $heap_alloc (i32.const 64)))
    (if (i32.eqz (local.get $face))
      (then
        (call $guest_span_release (local.get $lf) (i32.const 92))
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
        (return)))
    ;; LOGFONTW: lfHeight(+0), lfWeight(+16), lfItalic(+20), lfFaceName(+28 wchar[32])
    (if (i32.eqz (call $tt_wide_family (i32.add (local.get $lf) (i32.const 28)) (call $g2w (local.get $face))))
      (then
        (if (local.get $arg0)
          (then
            ;; The gathered span is linear, not a guest address. Use the
            ;; same ANSI encoder with the inline WCHAR count and reserve
            ;; one byte of the existing 64-byte conversion for its NUL.
            (block $face_end (loop $face_length
              (br_if $face_end (i32.ge_u (local.get $chars) (i32.const 32)))
              (br_if $face_end (i32.eqz (i32.load16_u
                (i32.add (local.get $lf)
                  (i32.add (i32.const 28) (i32.shl (local.get $chars) (i32.const 1)))))))
              (local.set $chars (i32.add (local.get $chars) (i32.const 1)))
              (br $face_length)))
            (local.set $bytes (call $wide_wa_to_ansi_wa
              (i32.add (local.get $lf) (i32.const 28)) (local.get $chars)
              (call $g2w (local.get $face)) (i32.const 63)))
            (i32.store8 (i32.add (call $g2w (local.get $face)) (local.get $bytes)) (i32.const 0)))
          (else (drop (call $wide_to_ansi (i32.add (local.get $arg0) (i32.const 28)) (local.get $face) (i32.const 64)))))))
    (local.set $face_wa (call $g2w (local.get $face))) (local.set $handle (call $gdi_font_create
      (i32.load (local.get $lf))                              ;; height
      (i32.load (i32.add (local.get $lf) (i32.const 16)))    ;; weight
      (i32.load8_u (i32.add (local.get $lf) (i32.const 20))) ;; italic
      (local.get $face_wa)                                  ;; faceName WASM ptr
    ))
    (call $gdi_font_set_width (local.get $handle)
      (i32.load offset=4 (local.get $lf)))
    (call $gdi_font_set_pitch_and_family (local.get $handle)
      (i32.load8_u offset=27 (local.get $lf)))
    (call $gdi_font_set_charset (local.get $handle)
      (i32.load8_u offset=23 (local.get $lf)))
    (call $gdi_bitmap_font_bind (local.get $handle) (local.get $face_wa))
    (if (local.get $face) (then (call $heap_free (local.get $face))))
    (call $guest_span_release (local.get $lf) (i32.const 92))
    (i32.store offset=0 (global.get $reg_base) (local.get $handle))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))) (return)
  )

  ;; 316: SetStretchBltMode(hdc, mode) → previous mode — 2 args stdcall
  (func $handle_SetStretchBltMode (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (i32.and (i32.ge_u (local.get $arg1) (i32.const 1))
          (i32.le_u (local.get $arg1) (i32.const 4)))
      (then (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_set_field
        (local.get $arg0) (i32.const 80) (local.get $arg1) (i32.const 1))))
      (else (i32.store offset=0 (global.get $reg_base) (i32.const 0))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
  )

  ;; 317: GetPixel(hdc, x, y) → COLORREF
  (func $handle_GetPixel (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $desc i32)
    (local.set $desc (global.get $GDI_BLIT_DST_DESC))
    (if (i32.and
          (call $gdi_surface_descriptor (local.get $arg0) (local.get $desc))
          (call $gdi_dc_clip_point_visible
            (local.get $arg0) (local.get $arg1) (local.get $arg2)))
      (then (i32.store offset=0 (global.get $reg_base) (call $gdi_raster_get_pixel
        (local.get $desc)
        (call $gdi_line_map_x (local.get $desc) (local.get $arg1))
        (call $gdi_line_map_y (local.get $desc) (local.get $arg2)))))
      (else (i32.store offset=0 (global.get $reg_base) (i32.const -1))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))  ;; stdcall, 3 args
  )

  ;; 318: SetPixel(hdc, x, y, color) → prev color
  (func $handle_SetPixel (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_hdc_set_pixel
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))  ;; stdcall, 4 args
  )

  ;; 319: SetROP2(hdc, rop2) → previous ROP2 mode
  (func $handle_SetROP2 (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_set_rop2 (local.get $arg0) (local.get $arg1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))  ;; stdcall, 2 args
  )

  ;; 972: GdiFlush() → BOOL — 0 args stdcall, no-op
  (func $handle_GdiFlush (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
  )

  ;; 357: CreatePatternBrush(hBitmap) — 1 arg stdcall
  (func $handle_CreatePatternBrush (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_bitmap_create_pattern_brush
      (local.get $arg0) (i32.const 1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; 358: GetPaletteEntries(hPalette, iStart, nEntries, lppe) — 4 args stdcall
  ;; Bytes a PALETTEENTRY[count] occupies, clamped to a whole 8bpp table so a
  ;; nonsense count from the guest cannot ask the gather arena for the world.
  (func $gdi_palette_span_bytes (param $count i32) (result i32)
    (i32.shl (select (local.get $count) (i32.const 256)
      (i32.lt_u (local.get $count) (i32.const 256))) (i32.const 2)))

  (func $handle_GetPaletteEntries (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $dest i32) (local $len i32)
    (if (local.get $arg3)
      (then
        (local.set $len (call $gdi_palette_span_bytes (local.get $arg2)))
        (local.set $dest (call $guest_span_in (local.get $arg3) (local.get $len)))))
    (i32.store offset=0 (global.get $reg_base) (call $gdi_palette_get_entries
      (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $dest)))
    (call $guest_span_writeback (local.get $arg3) (local.get $dest) (local.get $len))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))  ;; 4 args stdcall
  )

  ;; 359: SelectPalette(hdc, hPalette, bForceBackground) — 3 args stdcall
  ;; Store the logical palette in canonical per-DC WAT state.
  (func $handle_SelectPalette (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $prev i32)
    (local.set $prev (call $gdi_dc_select_palette (local.get $arg0) (local.get $arg1)))
    (i32.store offset=0 (global.get $reg_base) (select (local.get $prev) (i32.const 0)
      (i32.ne (local.get $prev) (i32.const -1))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))  ;; 3 args stdcall
  )

  ;; 360: RealizePalette(hdc) — 1 arg stdcall
  ;; In true-color mode this is mostly a no-op; return number of entries mapped
  (func $handle_RealizePalette (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_realize_palette (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))  ;; 1 arg stdcall
  )

  ;; 361: CreateRectRgnIndirect(lprc) — allocate a WAT-owned rectangle region.
  (func $handle_CreateRectRgnIndirect (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $r i32)
    (local.set $r (call $g2w (local.get $arg0)))
    (i32.store offset=0 (global.get $reg_base) (call $gdi_rgn_alloc_rect
      (i32.load (local.get $r))
      (i32.load (i32.add (local.get $r) (i32.const 4)))
      (i32.load (i32.add (local.get $r) (i32.const 8)))
      (i32.load (i32.add (local.get $r) (i32.const 12)))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  (func $handle_CreateEllipticRgnIndirect (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $r i32)
    (if (i32.eqz (local.get $arg0))
      (then (i32.store offset=0 (global.get $reg_base) (i32.const 0)))
      (else
        (local.set $r (call $g2w (local.get $arg0)))
        (i32.store offset=0 (global.get $reg_base) (call $gdi_rgn_alloc_ellipse
          (i32.load (local.get $r)) (i32.load offset=4 (local.get $r))
          (i32.load offset=8 (local.get $r)) (i32.load offset=12 (local.get $r))))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  (func $handle_EqualRgn (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_rgn_equal (local.get $arg0) (local.get $arg1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))))

  (func $handle_ExtCreateRegion (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_rgn_ext_create
      (if (result i32) (local.get $arg0) (then (call $g2w (local.get $arg0))) (else (i32.const 0)))
      (local.get $arg1)
      (if (result i32) (local.get $arg2) (then (call $g2w (local.get $arg2))) (else (i32.const 0)))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))))

  ;; 362: GetObjectW — same object layout as GetObjectA for bitmaps
  (func $handle_GetObjectW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $dest i32) (local $len i32)
    (if (i32.eq (call $gdi_object_type (local.get $arg0)) (i32.const 4))
      (then
        ;; gathered so a LOGFONTW split across two sparse pages still comes back whole
        (if (local.get $arg2)
          (then
            (local.set $len (select (local.get $arg1) (i32.const 256)
              (i32.lt_u (local.get $arg1) (i32.const 256))))
            (local.set $dest (call $guest_span_in (local.get $arg2) (local.get $len)))))
        (if (i32.and (i32.ne (local.get $arg2) (i32.const 0))
              (i32.eqz (local.get $arg1)))
          (then
            (i32.store (global.get $reg_base) (i32.const 0))
            (i32.store offset=16 (global.get $reg_base)
              (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
            (return)))
        (i32.store offset=0 (global.get $reg_base) (call $gdi_font_write_logfont (local.get $arg0)
          (local.get $dest)
          (local.get $arg1) (i32.const 1)))
        (call $guest_span_writeback (local.get $arg2) (local.get $dest) (local.get $len))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))))
      (else (call $handle_GetObjectA
        (local.get $arg0) (local.get $arg1) (local.get $arg2)
        (local.get $arg3) (local.get $arg4) (local.get $name_ptr))))
  )

  ;; SetTextAlign(hdc, fMode) — store alignment on the DC and return the previous value.
  (func $handle_SetTextAlign (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_native_set_text_align (local.get $arg0) (local.get $arg1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
  )

  ;; 364: ExtTextOutW(hdc, x, y, options, lprect, lpString, c, lpDx) — 8 args stdcall
  ;; Selected FNT strikes consume lpDx in WAT; the generic host path ignores it.
  (func $handle_ExtTextOutW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $lpString i32) (local $count i32) (local $lpDx i32)
    (local $text i32) (local $dx i32) (local $rect i32)
    (local $text_len i32) (local $dx_len i32) (local $rect_len i32)
    (local $total i32) (local $copy_g i32) (local $copy i32) (local $i i32) (local $result i32)
    (local.set $lpString (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))))
    (local.set $count (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28))))
    (local.set $lpDx (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32))))
    ;; Shared authority has no linear address. Keep ordinary initial
    ;; translations in order; the bounded gather below reads shared bytes.
    (if (local.get $lpString) (then (local.set $text
      (if (result i32) (call $shared_heap_address (local.get $lpString))
        (then (i32.const 0)) (else (call $g2w (local.get $lpString)))))))
    (if (local.get $lpDx) (then (local.set $dx
      (if (result i32) (call $shared_heap_address (local.get $lpDx))
        (then (i32.const 0)) (else (call $g2w (local.get $lpDx)))))))
    ;; The public rectangle is consumed only for clipping or opaque fill.
    (if (i32.and (i32.ne (local.get $arg4) (i32.const 0))
          (i32.ne (i32.and (local.get $arg3) (i32.const 6)) (i32.const 0)))
      (then (local.set $rect_len (i32.const 16))
        (local.set $rect (if (result i32) (call $shared_heap_address (local.get $arg4))
          (then (i32.const 0)) (else (call $g2w (local.get $arg4)))))))
    (block $done
      (if (i32.and (i32.le_u (local.get $count) (i32.const 65536))
            (i32.or (i32.eqz (local.get $count)) (i32.ne (local.get $lpString) (i32.const 0))))
        (then
          (local.set $text_len (i32.shl (local.get $count) (i32.const 1)))
          (if (local.get $lpDx)
            (then (local.set $dx_len (i32.shl (local.get $count)
              (i32.add (i32.const 2) (i32.ne (i32.and (local.get $arg3) (i32.const 0x2000)) (i32.const 0)))))))
          (if (local.get $text_len) (then (local.set $text (call $g2w_affine_span (local.get $lpString) (local.get $text_len)))))
          (if (local.get $dx_len) (then (local.set $dx (call $g2w_affine_span (local.get $lpDx) (local.get $dx_len)))))
          (if (local.get $rect_len) (then (local.set $rect (call $g2w_affine_span (local.get $arg4) (local.get $rect_len)))))
          (if (i32.or (i32.eq (local.get $text) (global.get $NULL_SENTINEL))
                (i32.or (i32.eq (local.get $dx) (global.get $NULL_SENTINEL))
                  (i32.eq (local.get $rect) (global.get $NULL_SENTINEL))))
            (then
              ;; One contiguous temporary retains all counted bytes, including
              ;; long runs, WORD glyph indices and ETO_PDY spacing pairs.
              (local.set $total (i32.add (local.get $text_len) (i32.add (local.get $dx_len) (local.get $rect_len))))
              (local.set $copy_g (call $heap_alloc (local.get $total)))
              (br_if $done (i32.eqz (local.get $copy_g)))
              (local.set $copy (call $g2w_affine_span (local.get $copy_g) (local.get $total)))
              (br_if $done (i32.eq (local.get $copy) (global.get $NULL_SENTINEL)))
              (local.set $text (local.get $copy))
      (local.set $i (i32.const 0))
      (block $copy_text_done (loop $copy_text
        (br_if $copy_text_done (i32.ge_u (local.get $i) (local.get $text_len)))
        (i32.store8 (i32.add (local.get $text) (local.get $i))
          (call $gl8 (i32.add (local.get $lpString) (local.get $i))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $copy_text)))
              (local.set $dx (if (result i32) (local.get $dx_len)
                (then (i32.add (local.get $copy) (local.get $text_len))) (else (i32.const 0))))
      (local.set $i (i32.const 0))
      (block $copy_dx_done (loop $copy_dx
        (br_if $copy_dx_done (i32.ge_u (local.get $i) (local.get $dx_len)))
        (i32.store8 (i32.add (local.get $dx) (local.get $i))
          (call $gl8 (i32.add (local.get $lpDx) (local.get $i))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $copy_dx)))
              (local.set $rect (if (result i32) (local.get $rect_len)
                (then (i32.add (local.get $copy) (i32.add (local.get $text_len) (local.get $dx_len)))) (else (i32.const 0))))
      (local.set $i (i32.const 0))
      (block $copy_rect_done (loop $copy_rect
        (br_if $copy_rect_done (i32.ge_u (local.get $i) (local.get $rect_len)))
        (i32.store8 (i32.add (local.get $rect) (local.get $i))
          (call $gl8 (i32.add (local.get $arg4) (local.get $i))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $copy_rect)))
            ))))
      (local.set $result (call $gdi_native_ext_text_out
        (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)
        (local.get $rect) (local.get $text) (local.get $count) (local.get $dx) (i32.const 1))))
    (if (local.get $copy_g) (then (call $heap_free (local.get $copy_g))))
    (i32.store offset=0 (global.get $reg_base) (local.get $result))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 36)))
  )

  ;; 365: PlayMetaFile(hdc, hmf) — parse and replay WAT-owned WMF records.
  (func $handle_PlayMetaFile (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_metafile_play_wmf
      (local.get $arg0) (local.get $arg1)
      (i32.const 0) (i32.const 0) (i32.const 0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
  )

  ;; 366: CreatePalette(lpLogPalette) — 1 arg stdcall
  ;; LOGPALETTE: palVersion(u16, +0), palNumEntries(u16, +2), palPalEntry[](+4, each 4 bytes RGBX)
  (func $handle_CreatePalette (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $src_wa i32) (local $num_entries i32) (local $len i32)
    (if (i32.eqz (local.get $arg0))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
        (return)))
    ;; The two-word header is read per field; only palPalEntry[] is handed to
    ;; the allocator as one span, so a LOGPALETTE split across sparse pages is
    ;; gathered rather than read off the end of the first page's backing.
    (local.set $num_entries (call $gl16 (i32.add (local.get $arg0) (i32.const 2))))
    (local.set $len (call $gdi_palette_span_bytes (local.get $num_entries)))
    (local.set $src_wa (call $guest_span_in (i32.add (local.get $arg0) (i32.const 4)) (local.get $len)))
    (i32.store offset=0 (global.get $reg_base) (call $gdi_palette_alloc
      (local.get $src_wa) (local.get $num_entries)
      (call $gl16 (local.get $arg0))))
    (call $guest_span_release (local.get $src_wa) (local.get $len))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))  ;; 1 arg stdcall
  )

  ;; 367: GetNearestColor. The browser surface is true-color, so every RGB
  ;; COLORREF is representable; an invalid HDC still fails with CLR_INVALID.
  (func $handle_GetNearestColor (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (call $gdi_dc_state_entry (local.get $arg0) (i32.const 0))
      (then (i32.store offset=0 (global.get $reg_base) (local.get $arg1)))
      (else (i32.store offset=0 (global.get $reg_base) (i32.const -1))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
  )

  ;; 368: StretchDIBits(hdc, xDst, yDst, wDst, hDst, xSrc, ySrc, wSrc, hSrc, lpBits, lpBmi, usage, rop)
  ;; 13 args stdcall
  (func $handle_StretchDIBits (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_native_stretch_dib_bits
      (local.get $arg0)                                              ;; hdc
      (local.get $arg1)                                              ;; xDst
      (local.get $arg2)                                              ;; yDst
      (local.get $arg3)                                              ;; wDst
      (local.get $arg4)                                              ;; hDst
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))       ;; xSrc
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28)))       ;; ySrc
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32)))       ;; wSrc
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 36)))       ;; hSrc
      (call $g2w (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 40))))  ;; lpBits → WASM addr
      (call $gdi_bitmap_info_wa
        (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 44))))  ;; lpBmi → WASM addr
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 48)))       ;; iUsage
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 52)))       ;; dwRop
    ))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 56))))

  ;; 369: OffsetRgn(hrgn, nXOffset, nYOffset) → region complexity
  (func $handle_OffsetRgn (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_rgn_offset
      (local.get $arg0) (local.get $arg1) (local.get $arg2)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
  )

  ;; 370: UnrealizeObject — palette mappings and brush origins are resolved
  ;; immediately here, but only live brushes and palettes are valid targets.
  (func $handle_UnrealizeObject (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $type i32)
    (local.set $type (call $gdi_object_type (local.get $arg0)))
    (i32.store offset=0 (global.get $reg_base) (i32.or
        (i32.eq (local.get $type) (i32.const 2))
        (i32.eq (local.get $type) (i32.const 5))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; UTF-16 twin of $gdi_driver_is_display.
  (func $gdi_driver_is_display_w (param $name i32) (result i32)
    ;; Keep each DWORD address in guest space.
    (if (i32.eqz (local.get $name)) (then (return (i32.const 0))))
    ;; gl32 also gathers a DWORD crossing nonadjacent backing.
    (i32.and
      (i32.and
        (i32.eq (i32.or (call $gl32 (local.get $name)) (i32.const 0x00200020))
                (i32.const 0x00690064))                    ;; "di"
        (i32.eq (i32.or (call $gl32 (i32.add (local.get $name) (i32.const 4))) (i32.const 0x00200020))
                (i32.const 0x00700073)))                   ;; "sp"
      (i32.and
        (i32.eq (i32.or (call $gl32 (i32.add (local.get $name) (i32.const 8))) (i32.const 0x00200020))
                (i32.const 0x0061006C))                    ;; "la"
        (i32.eq (i32.or (call $gl32 (i32.add (local.get $name) (i32.const 12))) (i32.const 0x00000020))
                (i32.const 0x00000079)))))                 ;; "y\0"

  ;; 372: CreateDCW — wide printer/display DC owns a canonical page surface.
  (func $handle_CreateDCW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (call $gdi_driver_is_display_w (local.get $arg0))
      (then
        (i32.store offset=0 (global.get $reg_base) (call $host_alloc_screen_dc))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    (global.set $printer_hdc (call $gdi_printer_dc_alloc))
    (i32.store offset=0 (global.get $reg_base) (global.get $printer_hdc))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
  )

  ;; 373: PtVisible(hdc, x, y) — query the WAT-owned explicit clip.
  (func $handle_PtVisible (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_clip_point_visible
      (local.get $arg0) (local.get $arg1) (local.get $arg2)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))  ;; stdcall, 3 args
  )

  ;; 374: RectVisible(hdc, lprc) — query the WAT-owned explicit clip.
  (func $handle_RectVisible (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $rect i32)
    ;; Gather non-NULL input before any linear translation (shared heap too).
    (local.set $rect (if (result i32) (local.get $arg1)
      (then (call $guest_span_in (local.get $arg1) (i32.const 16)))
      (else (call $g2w (local.get $arg1)))))
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_clip_rect_visible
      (local.get $arg0) (local.get $rect)))
    (call $guest_span_release (local.get $rect) (i32.const 16))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
  )

  ;; 375: TextOutW(hdc, x, y, lpString, c) — 5 args stdcall, host reads UTF-16 LE.
  (func $handle_TextOutW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $text i32) (local $len i32) (local $copy_g i32) (local $i i32) (local $result i32)
    (block $done
      ;; Preserve canonical count validation; copy only a valid counted input.
      (if (i32.and (i32.ne (local.get $arg3) (i32.const 0))
            (i32.and (i32.gt_s (local.get $arg4) (i32.const 0))
              (i32.le_u (local.get $arg4) (i32.const 65536))))
        (then
          (local.set $len (i32.shl (local.get $arg4) (i32.const 1)))
          (local.set $text (call $g2w_affine_span (local.get $arg3) (local.get $len)))
          (if (i32.eq (local.get $text) (global.get $NULL_SENTINEL))
            (then
              ;; A heap block also covers counts larger than the span arena.
              (local.set $copy_g (call $heap_alloc (local.get $len)))
              (br_if $done (i32.eqz (local.get $copy_g)))
              (local.set $text (call $g2w_affine_span (local.get $copy_g) (local.get $len)))
              (br_if $done (i32.eq (local.get $text) (global.get $NULL_SENTINEL)))
      (local.set $i (i32.const 0))
      (block $copy_text_done (loop $copy_text
        (br_if $copy_text_done (i32.ge_u (local.get $i) (local.get $len)))
        (i32.store8 (i32.add (local.get $text) (local.get $i))
          (call $gl8 (i32.add (local.get $arg3) (local.get $i))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $copy_text)))
            )))
        ;; Shared input must reach the counted gather before any g2w call.
        (else (local.set $text (call $g2w (local.get $arg3)))))
      (local.set $result (call $gdi_native_text_out
        (local.get $arg0) (local.get $arg1) (local.get $arg2)
        (local.get $text) (local.get $arg4) (i32.const 1))))
    (if (local.get $copy_g) (then (call $heap_free (local.get $copy_g))))
    (i32.store offset=0 (global.get $reg_base) (local.get $result))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
  )

  ;; 376: Escape(hdc, nEscape, cbInput, lpInData, lpOutData).
  ;; Win9x MFC print preview still uses the legacy physical-page escapes even
  ;; when the printer DC otherwise exposes modern GetDeviceCaps metrics.
  (func $handle_Escape (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $query i32) (local $out i32)
    (local.set $out (local.get $arg4))
    ;; Admit shared scalars bytewise; preserve query and X-before-Y order.
    ;; QUERYESCSUPPORT: lpInData contains the escape number being queried.
    (if (i32.eq (local.get $arg1) (i32.const 8))
      (then
        (if (local.get $arg3)
          (then (local.set $query (call $setwindowplacement_load_dword (local.get $arg3)))))
        (i32.store offset=0 (global.get $reg_base) (i32.or
            (i32.or (i32.eq (local.get $query) (i32.const 12))
                    (i32.eq (local.get $query) (i32.const 13)))
            (i32.eq (local.get $query) (i32.const 14))))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
        (return)))
    ;; GETPHYSPAGESIZE: Letter at 300 DPI.
    (if (i32.eq (local.get $arg1) (i32.const 12))
      (then
        (if (local.get $out)
          (then
            (call $getcursorpos_store_long (local.get $out) (i32.const 2550))
            (call $getcursorpos_store_long (i32.add (local.get $out) (i32.const 4)) (i32.const 3300))))
        (i32.store offset=0 (global.get $reg_base) (i32.const 1))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
        (return)))
    ;; GETPRINTINGOFFSET: 0.25-inch non-printable origin at 300 DPI.
    (if (i32.eq (local.get $arg1) (i32.const 13))
      (then
        (if (local.get $out)
          (then
            (call $getcursorpos_store_long (local.get $out) (i32.const 75))
            (call $getcursorpos_store_long (i32.add (local.get $out) (i32.const 4)) (i32.const 75))))
        (i32.store offset=0 (global.get $reg_base) (i32.const 1))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
        (return)))
    ;; GETSCALINGFACTOR: no device-side scaling.
    (if (i32.eq (local.get $arg1) (i32.const 14))
      (then
        (if (local.get $out)
          (then
            (call $getcursorpos_store_long (local.get $out) (i32.const 0))
            (call $getcursorpos_store_long (i32.add (local.get $out) (i32.const 4)) (i32.const 0))))
        (i32.store offset=0 (global.get $reg_base) (i32.const 1))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
        (return)))
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
  )

  ;; EnumFontFamiliesExA(hdc, lpLogfont, proc, lParam, flags) → INT.
  (func $handle_EnumFontFamiliesExA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $ret i32) (local $charset i32)
    (local.set $ret (call $gl32 (i32.load offset=16 (global.get $reg_base))))
    (local.set $charset (i32.const 0xFF))
    (if (local.get $arg1)
      (then
        (local.set $charset (call $gl8 (i32.add (local.get $arg1) (i32.const 23))))
        (if (i32.eq (local.get $charset) (i32.const 1))
          (then (local.set $charset (i32.const 0xFF))))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
    (call $gdi_font_enum_start (local.get $arg2) (local.get $arg3)
      (local.get $ret) (i32.load offset=16 (global.get $reg_base))
      (select (i32.add (local.get $arg1) (i32.const 28)) (i32.const 0)
        (i32.ne (local.get $arg1) (i32.const 0)))
      (i32.const 0) (local.get $charset))
  )

  ;; EnumFontFamiliesA(hdc, lpszFamily, proc, lParam) → INT.
  (func $handle_EnumFontFamiliesA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    ;; Win32 gives this compatibility entry point the same arguments and
    ;; callback walk as EnumFontsA; EnumFontFamiliesExA is the richer API.
    (call $handle_EnumFontsA
      (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $arg3) (local.get $arg4) (local.get $name_ptr)))

  ;; 377: EnumFontFamiliesExW(hdc, lpLogfont, proc, lParam, flags) → INT.
  (func $handle_EnumFontFamiliesExW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $ret i32) (local $charset i32)
    (local.set $ret (call $gl32 (i32.load offset=16 (global.get $reg_base))))
    (local.set $charset (i32.const 0xFF))
    (if (local.get $arg1)
      (then
        (local.set $charset (call $gl8 (i32.add (local.get $arg1) (i32.const 23))))
        (if (i32.eq (local.get $charset) (i32.const 1))
          (then (local.set $charset (i32.const 0xFF))))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
    (call $gdi_font_enum_start (local.get $arg2) (local.get $arg3)
      (local.get $ret) (i32.load offset=16 (global.get $reg_base))
      (select (i32.add (local.get $arg1) (i32.const 28)) (i32.const 0)
        (i32.ne (local.get $arg1) (i32.const 0)))
      (i32.const 1) (local.get $charset))
  )

  ;; 378: EnumFontFamiliesW(hdc, lpszFamily, proc, lParam) → INT.
  (func $handle_EnumFontFamiliesW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    ;; Same compatibility contract as EnumFontsW; the ExW form below is the
    ;; distinct entry point that adds LOGFONT filters and a flags argument.
    (call $handle_EnumFontsW
      (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $arg3) (local.get $arg4) (local.get $name_ptr)))

  ;; 438: FillRgn(hdc, hrgn, hbrush) → BOOL
  (func $handle_FillRgn (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_native_fill_rgn
      (local.get $arg0) (call $gdi_rgn_host_handle (local.get $arg1)) (local.get $arg2)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
  )

  ;; PaintRgn(hdc, hrgn) → BOOL — paint with DC's current brush
  (func $handle_PaintRgn (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_native_fill_rgn
      (local.get $arg0) (call $gdi_rgn_host_handle (local.get $arg1)) (i32.const 0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
  )

  ;; FrameRgn(hdc, hrgn, hbrush, nWidth, nHeight) -> BOOL
  (func $handle_FrameRgn (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_native_frame_rgn
      (local.get $arg0) (call $gdi_rgn_host_handle (local.get $arg1))
      (local.get $arg2) (local.get $arg3) (local.get $arg4)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
  )

  ;; 439: GetDIBColorTable(hdc, startIndex, numEntries, pColors) → count
  (func $handle_GetDIBColorTable (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $dest i32) (local $len i32)
    ;; Preserve bytes beyond the retrieved entries when the output is gathered.
    (if (local.get $arg3)
      (then
        (local.set $len (call $gdi_palette_span_bytes (local.get $arg2)))
        (local.set $dest (call $guest_span_in (local.get $arg3) (local.get $len)))))
    (i32.store offset=0 (global.get $reg_base) (call $gdi_get_dib_color_table
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $dest)))
    (call $guest_span_writeback (local.get $arg3) (local.get $dest) (local.get $len))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))))

  ;; 440: SetDIBColorTable(hdc, startIndex, numEntries, pColors) → count
  (func $handle_SetDIBColorTable (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $src i32) (local $len i32)
    (if (local.get $arg3)
      (then
        (local.set $len (call $gdi_palette_span_bytes (local.get $arg2)))
        (local.set $src (call $guest_span_in (local.get $arg3) (local.get $len)))))
    (i32.store offset=0 (global.get $reg_base) (call $gdi_set_dib_color_table
      (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $src)))
    (call $guest_span_release (local.get $src) (local.get $len))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))))

  ;; 441: ResizePalette(hPalette, nEntries) — 2 args stdcall
  (func $handle_ResizePalette (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_palette_resize (local.get $arg0) (local.get $arg1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))  ;; 2 args stdcall
  )

  ;; 442: GetNearestPaletteIndex(hPalette, crColor) — 2 args stdcall
  ;; Find the closest PALETTEENTRY in canonical WAT storage.
  (func $handle_GetNearestPaletteIndex (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_palette_nearest_index
      (local.get $arg0) (i32.and (local.get $arg1) (i32.const 0x00FFFFFF))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))  ;; 2 args stdcall
  )

  ;; 443: SetPaletteEntries(hPalette, iStart, nEntries, lppe) — 4 args stdcall
  (func $handle_SetPaletteEntries (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $src i32) (local $len i32)
    (if (local.get $arg3)
      (then
        (local.set $len (call $gdi_palette_span_bytes (local.get $arg2)))
        (local.set $src (call $guest_span_in (local.get $arg3) (local.get $len)))))
    (i32.store offset=0 (global.get $reg_base) (call $gdi_palette_set_entries
      (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $src)))
    (call $guest_span_release (local.get $src) (local.get $len))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))  ;; 4 args stdcall
  )

  ;; 444: SetDIBits — STUB: unimplemented
  (func $handle_SetDIBits (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    ;; SetDIBits(hdc, hBitmap, uStartScan, cScanLines, lpBits, lpBMI, fuColorUse) → numScans
    ;; 7 args stdcall. arg0=hdc, arg1=hBitmap, arg2=uStartScan, arg3=cScanLines, arg4=lpBits
    ;; [esp+24]=lpBMI, [esp+28]=fuColorUse
    (local $wa_esp i32) (local $lpBMI i32) (local $fuColorUse i32)
    (local.set $wa_esp (call $g2w (i32.load offset=16 (global.get $reg_base))))
    (local.set $lpBMI (i32.load (i32.add (local.get $wa_esp) (i32.const 24))))
    (local.set $fuColorUse (i32.load (i32.add (local.get $wa_esp) (i32.const 28))))
    (i32.store offset=0 (global.get $reg_base) (call $gdi_native_set_dib_bits
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)
      (call $g2w (local.get $arg4))
      (call $gdi_bitmap_info_wa (local.get $lpBMI))
      (local.get $fuColorUse)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32)))  ;; stdcall, 7 args
  )

  ;; 719: SetDIBitsToDevice(hdc, xDest, yDest, w, h, xSrc, ySrc, StartScan, cLines, lpBits, lpBMI, ColorUse)
  ;; 12 args stdcall. arg0-arg4 = hdc, xDest, yDest, w, h; rest on stack
  (func $handle_SetDIBitsToDevice (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $wa_esp i32) (local $xSrc i32) (local $ySrc i32) (local $startScan i32) (local $cLines i32)
    (local $lpBits i32) (local $lpBMI i32) (local $colorUse i32)
    (local.set $wa_esp (call $g2w (i32.load offset=16 (global.get $reg_base))))
    (local.set $xSrc (i32.load (i32.add (local.get $wa_esp) (i32.const 24))))
    (local.set $ySrc (i32.load (i32.add (local.get $wa_esp) (i32.const 28))))
    (local.set $startScan (i32.load (i32.add (local.get $wa_esp) (i32.const 32))))
    (local.set $cLines (i32.load (i32.add (local.get $wa_esp) (i32.const 36))))
    (local.set $lpBits (i32.load (i32.add (local.get $wa_esp) (i32.const 40))))
    (local.set $lpBMI (i32.load (i32.add (local.get $wa_esp) (i32.const 44))))
    (local.set $colorUse (i32.load (i32.add (local.get $wa_esp) (i32.const 48))))
    (i32.store offset=0 (global.get $reg_base) (call $gdi_native_set_dib_to_device
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3) (local.get $arg4)
      (local.get $xSrc) (local.get $ySrc) (local.get $startScan) (local.get $cLines)
      (call $g2w (local.get $lpBits)) (call $gdi_bitmap_info_wa (local.get $lpBMI))
      (local.get $colorUse)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 52)))  ;; stdcall, 12 args
  )

  ;; 445: GetTextExtentPointW — font-aware wide text measurement
  (func $handle_GetTextExtentPointW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (call $handle_GetTextExtentPoint32W
      (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $arg3) (local.get $arg4) (local.get $name_ptr))
  )

  ;; 446: CreateICW(lpszDriver, lpszDevice, lpszOutput, lpdvmInit) → HDC
  (func $handle_CreateICW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    ;; The browser exposes one encoding-independent display information model.
    (call $handle_CreateICA
      (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $arg3) (local.get $arg4) (local.get $name_ptr))
  )

  ;; 718: CreateICA(lpszDriver, lpszDevice, lpszOutput, lpdvmInit) → HDC
  (func $handle_CreateICA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    ;; Same as CreateICW — returns an information context handle
    (i32.store offset=0 (global.get $reg_base) (call $gdi_native_create_compat_dc (i32.const 0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))  ;; stdcall, 4 args
  )

  ;; WinG32 uses the canonical GDI DC/bitmap/palette/raster implementation.
  (func $handle_WinGCreateDC (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_alloc))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 4))))

  ;; WinGCreateBitmap(hdc, bmi, bits): CreateDIBSection with RGB color entries.
  (func $handle_WinGCreateBitmap (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $sp i32)
    (local.set $sp (i32.load offset=16 (global.get $reg_base)))
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (block $invalid
      (br_if $invalid (call $ptr_range_access_bad (local.get $arg2) (i32.const 4) (i32.const 1)))
      (call $gs32 (local.get $arg2) (i32.const 0))
      (br_if $invalid (call $ptr_range_access_bad (local.get $arg1) (i32.const 40) (i32.const 0)))
      (br_if $invalid (call $ptr_range_access_bad (local.get $arg1)
        (call $gdi_bitmap_info_size (local.get $arg1)) (i32.const 0)))
      (call $handle_CreateDIBSection (local.get $arg0) (local.get $arg1)
        (i32.const 0) (local.get $arg2) (i32.const 0) (local.get $name_ptr)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (local.get $sp) (i32.const 16))))

  (func $handle_WinGSetDIBColorTable (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (call $handle_SetDIBColorTable (local.get $arg0) (local.get $arg1)
      (local.get $arg2) (local.get $arg3) (local.get $arg4) (local.get $name_ptr)))

  ;; WinGBitBlt has eight args: the last three are on the guest stack;
  ;; unlike BitBlt there is no ROP parameter (the operation is SRCCOPY).
  (func $handle_WinGBitBlt (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $sp i32)
    (local.set $sp (i32.load offset=16 (global.get $reg_base)))
    (i32.store offset=0 (global.get $reg_base) (call $gdi_native_bitblt
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3) (local.get $arg4)
      (call $gl32 (i32.add (local.get $sp) (i32.const 24)))
      (call $gl32 (i32.add (local.get $sp) (i32.const 28)))
      (call $gl32 (i32.add (local.get $sp) (i32.const 32))) (i32.const 0x00CC0020)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 36))))

  ;; WinGRecommendDIBFormat(BITMAPINFO*): describe the indexed BI_RGB format
  ;; supported by our DIB engine. The caller supplies dimensions and palette
  ;; after this recommendation. Only the 40-byte header is an output here.
  (func $handle_WinGRecommendDIBFormat (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $offset i32) (local $valid i32)
    (local.set $valid (i32.eqz (call $ptr_range_access_bad
      (local.get $arg0) (i32.const 40) (i32.const 1))))
    (if (local.get $valid)
      (then
        ;; Use guest writes: the header may straddle non-adjacent sparse pages.
        (local.set $offset (i32.const 16))
        (loop $zero_header
          (call $gs32 (i32.add (local.get $arg0) (local.get $offset)) (i32.const 0))
          (local.set $offset (i32.add (local.get $offset) (i32.const 4)))
          (br_if $zero_header (i32.lt_u (local.get $offset) (i32.const 40))))
        (call $gs32 (local.get $arg0) (i32.const 40))
        (call $gs32 (i32.add (local.get $arg0) (i32.const 4)) (i32.const 320))
        (call $gs32 (i32.add (local.get $arg0) (i32.const 8)) (i32.const 1))
        ;; biPlanes=1, biBitCount=8 (adjacent WORDs).
        (call $gs32 (i32.add (local.get $arg0) (i32.const 12)) (i32.const 0x00080001))))
    (i32.store offset=0 (global.get $reg_base) (local.get $valid))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  ;; 447: CreateDIBSection(hdc, pbmi, usage, ppvBits, hSection, offset)
  ;; Own the pixels and RGBQUAD color table in one canonical WAT allocation.
  (func $handle_CreateDIBSection (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $handle i32) (local $record i32)
    (local.set $handle (call $gdi_bitmap_create_dib_section
      (local.get $arg0)
      (call $gdi_bitmap_info_wa (local.get $arg1))
      (local.get $arg2)))
    (if (local.get $arg3)
      (then
        (local.set $record (call $gdi_object_record (local.get $handle)))
        (call $gs32 (local.get $arg3)
          (if (result i32) (local.get $record)
            (then (call $w2g (load.field.memarg GdiBitmap bits (local.get $record))))
            (else (i32.const 0))))))
    (i32.store offset=0 (global.get $reg_base) (local.get $handle))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28))))

  ;; 448: GetDIBits(hdc, hbmp, uStartScan, cScanLines, lpvBits, lpbmi, uUsage) — 7 args stdcall
  (func $handle_GetDIBits (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $esp i32) (local $lpbmi i32) (local $uUsage i32) (local $bmi_wa i32)
    ;; Stack DWORDs may cross guest pages with nonadjacent backing.
    (local.set $esp (i32.load offset=16 (global.get $reg_base)))
    (local.set $lpbmi (call $gl32 (i32.add (local.get $esp) (i32.const 24))))
    (local.set $uUsage (call $gl32 (i32.add (local.get $esp) (i32.const 28))))
    ;; This one is an output buffer as well: GetDIBits describes the bitmap in
    ;; the caller's header. A straddling BITMAPINFO is read through a gathered
    ;; copy, so what the call wrote there has to be put back afterwards.
    (local.set $bmi_wa (call $gdi_bitmap_info_wa_out (local.get $lpbmi)))
    (i32.store offset=0 (global.get $reg_base) (call $gdi_native_get_di_bits
      (local.get $arg0)              ;; hdc
      (local.get $arg1)              ;; hbmp
      (local.get $arg2)              ;; uStartScan
      (local.get $arg3)              ;; cScanLines
      (local.get $arg4)              ;; lpvBits (guest address)
      (local.get $bmi_wa)            ;; lpbmi (WASM ptr)
      (local.get $uUsage)))
    (call $gdi_bitmap_info_writeback (local.get $lpbmi) (local.get $bmi_wa))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32)))  ;; 7 args + ret
  )

  ;; 449: CreateDIBitmap(hdc, lpbmih, fdwInit, lpbInit, lpbmi, fuUsage) — 6 args
  (func $handle_CreateDIBitmap (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $info i32) (local $pixels i32) (local $init i32) (local $usage i32)
    (local $len i32) (local $copy_g i32) (local $i i32) (local $result i32)
    ;; CBM_INIT=4. lpbmi carries the RGBQUAD table; lpbmih is sufficient for
    ;; true-color callers that omit the duplicate BITMAPINFO pointer.
    (local.set $info (call $gdi_bitmap_info_wa
      (select (local.get $arg4) (local.get $arg1)
        (i32.ne (local.get $arg4) (i32.const 0)))))
    (local.set $init (i32.ne (i32.and (local.get $arg2) (i32.const 4)) (i32.const 0)))
    (local.set $usage (call $gl32
      (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))))
    (local.set $pixels (if (result i32) (local.get $arg3)
      (then (call $g2w (local.get $arg3))) (else (i32.const 0))))
    (block $done
      ;; The canonical plan supplies the exact input size, including padded
      ;; rows (or the encoded byte count for RLE). Only CBM_INIT reads pixels.
      (if (i32.and (local.get $init)
            (i32.and (i32.ne (local.get $arg3) (i32.const 0))
              (i32.le_u (local.get $usage) (i32.const 1))))
        (then
          (br_if $done (i32.eqz (call $gdi_bitmap_plan_info
            (local.get $info) (global.get $GDI_BITMAP_PLAN))))
          (local.set $len (i32.load offset=32 (global.get $GDI_BITMAP_PLAN)))
          (if (i32.ne (i32.load offset=44 (global.get $GDI_BITMAP_PLAN)) (i32.const 0))
            (then (local.set $len (i32.load offset=44 (global.get $GDI_BITMAP_PLAN)))))
          (local.set $pixels (call $g2w_affine_span (local.get $arg3) (local.get $len)))
          (if (i32.eq (local.get $pixels) (global.get $NULL_SENTINEL))
            (then
              ;; A heap temporary also covers legitimate inputs above the
              ;; 16KB guest-span arena; never copy across physical page gaps.
              (local.set $copy_g (call $heap_alloc (local.get $len)))
              (br_if $done (i32.eqz (local.get $copy_g)))
              (local.set $pixels (call $g2w_affine_span (local.get $copy_g) (local.get $len)))
              (br_if $done (i32.eq (local.get $pixels) (global.get $NULL_SENTINEL)))
              (block $copy_done (loop $copy
                (br_if $copy_done (i32.ge_u (local.get $i) (local.get $len)))
                (i32.store8 (i32.add (local.get $pixels) (local.get $i))
                  (call $gl8 (i32.add (local.get $arg3) (local.get $i))))
                (local.set $i (i32.add (local.get $i) (i32.const 1)))
                (br $copy)))))))
      (local.set $result (call $gdi_bitmap_create_dibitmap
        (local.get $arg0) (local.get $info) (local.get $pixels)
        (local.get $init) (local.get $usage))))
    (if (local.get $copy_g) (then (call $heap_free (local.get $copy_g))))
    (i32.store offset=0 (global.get $reg_base) (local.get $result))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28))) ;; 6 args + ret
  )

  ;; Public MSIMG32 ABI: eleven DWORD arguments, plus the return address.
  ;; Keep the nine-argument native-control adapter separate.
  (func $handle_TransparentBlt (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base)
      (call $gdi_hdc_transparent_stretch_blt
        (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3) (local.get $arg4)
        (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
        (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28)))
        (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32)))
        (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 36)))
        (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 40)))
        (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 44)))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 48))))

  ;; 450: StretchBlt(hdcDest, xDest, yDest, wDest, hDest, hdcSrc, xSrc, ySrc, wSrc, hSrc, dwRop)
  (func $handle_StretchBlt (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $dst i32) (local $src i32) (local $src_hdc i32)
    (local $dw i32) (local $dh i32)
    (local $sx i32) (local $sy i32) (local $sw i32) (local $sh i32)
    (local $rop i32) (local $rop3 i32)
    (local $dx i32) (local $dy i32) (local $pattern i32) (local $ok i32)
    (local.set $dst (global.get $GDI_BLIT_DST_DESC))
    (local.set $src (global.get $GDI_BLIT_SRC_DESC))
    (local.set $src_hdc (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))))
    (local.set $sx (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28))))
    (local.set $sy (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32))))
    (local.set $sw (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 36))))
    (local.set $sh (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 40))))
    (local.set $rop (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 44))))
    (local.set $rop3 (i32.and (i32.shr_u (local.get $rop) (i32.const 16)) (i32.const 0xFF)))
    (if (call $gdi_blt_dst_descriptor (local.get $arg0) (local.get $dst) (local.get $rop3))
      (then
        (local.set $dx (call $gdi_line_map_x (local.get $dst) (local.get $arg1)))
        (local.set $dy (call $gdi_line_map_y (local.get $dst) (local.get $arg2)))
        ;; Both origins and extents are logical units. Map the endpoints before
        ;; raster clipping/sampling; transforming only the origin leaves a
        ;; scaled viewport with the wrong footprint and source sampling ratio.
        (local.set $dw (i32.sub
          (call $gdi_line_map_x (local.get $dst) (i32.add (local.get $arg1) (local.get $arg3)))
          (local.get $dx)))
        (local.set $dh (i32.sub
          (call $gdi_line_map_y (local.get $dst) (i32.add (local.get $arg2) (local.get $arg4)))
          (local.get $dy)))
        (if (local.get $src_hdc)
          (then
            (if (i32.eqz (call $gdi_surface_descriptor (local.get $src_hdc) (local.get $src)))
              (then (local.set $src (i32.const 0))))
            (if (local.get $src)
              (then
                (local.set $sw (i32.sub
                  (call $gdi_line_map_x (local.get $src) (i32.add (local.get $sx) (local.get $sw)))
                  (call $gdi_line_map_x (local.get $src) (local.get $sx))))
                (local.set $sh (i32.sub
                  (call $gdi_line_map_y (local.get $src) (i32.add (local.get $sy) (local.get $sh)))
                  (call $gdi_line_map_y (local.get $src) (local.get $sy))))
                (local.set $sx (call $gdi_line_map_x (local.get $src) (local.get $sx)))
                (local.set $sy (call $gdi_line_map_y (local.get $src) (local.get $sy))))))
          (else (local.set $src (i32.const 0))))
        (if (i32.and
              (i32.ne (i32.and
                (i32.xor (local.get $rop3) (i32.shr_u (local.get $rop3) (i32.const 2)))
                (i32.const 0x33)) (i32.const 0))
              (i32.eqz (local.get $src)))
          (then (local.set $ok (i32.const 0)))
          (else
            (call $gdi_blt_opaque_begin (local.get $arg0) (local.get $dw) (local.get $dh) (local.get $src)
              (local.get $sx) (local.get $sy) (local.get $sw) (local.get $sh) (local.get $rop3))
            (local.set $ok (call $gdi_raster_stretch_blt
              (local.get $arg0) (local.get $src_hdc) (local.get $dst) (local.get $dx) (local.get $dy)
              (local.get $dw) (local.get $dh) (local.get $src)
              (local.get $sx) (local.get $sy) (local.get $sw) (local.get $sh)
              (local.get $pattern) (local.get $rop)))))
        (call $gdi_blt_opaque_end (local.get $ok) (local.get $dx) (local.get $dy) (local.get $dw) (local.get $dh))
        (if (local.get $ok)
          (then (call $gdi_geometry_present (local.get $arg0) (local.get $dst)
            (local.get $dx) (local.get $dy)
            (i32.add (local.get $dx) (local.get $dw))
            (i32.add (local.get $dy) (local.get $dh))))))
      (else (local.set $ok (i32.const 0))))
    (i32.store offset=0 (global.get $reg_base) (local.get $ok))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 48)))  ;; stdcall, 11 args
  )

  ;; 451: Polygon(hdc, lpPoints, nCount) — 3 args stdcall
  (func $handle_Polygon (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $desc i32) (local $points_wa i32) (local $path i32)
    (local $len i32) (local $copy_g i32) (local $offset i32) (local $ok i32)
    (local.set $path (call $gdi_dc_path_is_open (local.get $arg0)))
    (block $done
      ;; Match each consumer's count limits before sizing or reading input.
      (br_if $done (i32.eqz (local.get $arg1)))
      (br_if $done (i32.lt_u (local.get $arg2)
        (select (i32.const 2) (i32.const 3) (local.get $path))))
      (br_if $done (i32.gt_u (local.get $arg2)
        (select (i32.const 4096) (global.get $GDI_REGION_MAX_RECTS) (local.get $path))))
      (local.set $len (i32.shl (local.get $arg2) (i32.const 3)))
      (br_if $done (i32.gt_u (local.get $arg1)
        (i32.sub (i32.const -1) (i32.sub (local.get $len) (i32.const 1)))))
      (local.set $points_wa (call $g2w_affine_span (local.get $arg1) (local.get $len)))
      (if (i32.eq (local.get $points_wa) (global.get $NULL_SENTINEL))
        (then
          ;; Path input can exceed the fixed span arena. Keep the temporary
          ;; invocation-owned, and translate each LONG even across page cuts.
          (local.set $copy_g (call $heap_alloc (local.get $len)))
          (br_if $done (i32.eqz (local.get $copy_g)))
          (local.set $points_wa (call $g2w_affine_span (local.get $copy_g) (local.get $len)))
          (br_if $done (i32.eq (local.get $points_wa) (global.get $NULL_SENTINEL)))
          (loop $copy
            (i32.store (i32.add (local.get $points_wa) (local.get $offset))
              (call $gl32 (i32.add (local.get $arg1) (local.get $offset))))
            (local.set $offset (i32.add (local.get $offset) (i32.const 4)))
            (br_if $copy (i32.lt_u (local.get $offset) (local.get $len))))))
      (if (local.get $path)
        (then (local.set $ok (call $gdi_dc_path_record_polygon
          (local.get $arg0) (local.get $points_wa) (local.get $arg2))))
        (else
          (local.set $desc (global.get $GDI_LINE_DESC))
          (if (call $gdi_surface_descriptor (local.get $arg0) (local.get $desc))
            (then (local.set $ok (call $gdi_polygon_desc
              (local.get $arg0) (local.get $desc) (local.get $points_wa) (local.get $arg2)
              (call $gdi_dc_get_field (local.get $arg0) (i32.const 4) (i32.const 0x30017))
              (call $gdi_dc_get_field (local.get $arg0) (i32.const 8) (i32.const 0x30010))
              (call $gdi_dc_get_rop2 (local.get $arg0))
              (call $gdi_dc_get_field (local.get $arg0) (i32.const 76) (i32.const 1)))))))))
    (if (local.get $copy_g) (then (call $heap_free (local.get $copy_g))))
    (i32.store offset=0 (global.get $reg_base) (local.get $ok))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))  ;; stdcall, 3 args + ret
  )

  ;; 452: RoundRect(hdc, left, top, right, bottom, width, height) — 7 args stdcall
  (func $handle_RoundRect (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (call $gdi_dc_path_is_open (local.get $arg0))
      (then
        (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_path_record_round_rect
          (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3) (local.get $arg4)
          (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
          (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28)))))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32)))
        (return)))
    (i32.store offset=0 (global.get $reg_base) (call $gdi_native_round_rect
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3) (local.get $arg4)
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28)))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32)))
  )

  ;; 454: CreatePolygonRgn(lpPoints, cPoints, fnPolyFillMode) → HRGN
  (func $handle_CreatePolygonRgn (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_rgn_alloc_polygon
      (call $g2w (local.get $arg0)) (local.get $arg1) (local.get $arg2)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
  )

  ;; 455: PolyBezier(hdc, lppt, cPoints)
  (func $handle_PolyBezier (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $points_wa i32) (local $path i32) (local $ok i32)
    (local $len i32) (local $copy_g i32) (local $offset i32)
    (local.set $path (call $gdi_dc_path_is_open (local.get $arg0)))
    (block $done
      ;; Match each consumer's admission; only the path consumer caps count.
      (br_if $done (i32.lt_u (local.get $arg2) (i32.const 4)))
      (br_if $done (i32.ne (i32.rem_u (i32.sub (local.get $arg2) (i32.const 1))
        (i32.const 3)) (i32.const 0)))
      (if (local.get $path)
        (then (br_if $done (i32.gt_u (local.get $arg2) (i32.const 4096)))))
      (if (i32.eqz (local.get $arg1))
        ;; Preserve the existing NULL sentinel delegation to both consumers.
        (then (local.set $points_wa (call $g2w (local.get $arg1))))
        (else
          ;; Check POINT byte arithmetic and the last guest byte before allocation.
          (br_if $done (i32.gt_u (local.get $arg2) (i32.shr_u (i32.const -1) (i32.const 3))))
          (local.set $len (i32.shl (local.get $arg2) (i32.const 3)))
          (br_if $done (i32.gt_u (local.get $arg1)
            (i32.sub (i32.const -1) (i32.sub (local.get $len) (i32.const 1)))))
          (local.set $points_wa (call $g2w_affine_span (local.get $arg1) (local.get $len)))
          (if (i32.eq (local.get $points_wa) (global.get $NULL_SENTINEL))
            (then
              (local.set $copy_g (call $heap_alloc (local.get $len)))
              (br_if $done (i32.eqz (local.get $copy_g)))
              (local.set $points_wa (call $g2w_affine_span (local.get $copy_g) (local.get $len)))
              (br_if $done (i32.eq (local.get $points_wa) (global.get $NULL_SENTINEL)))
              (loop $copy
                (i32.store (i32.add (local.get $points_wa) (local.get $offset))
                  (call $gl32 (i32.add (local.get $arg1) (local.get $offset))))
                (local.set $offset (i32.add (local.get $offset) (i32.const 4)))
                (br_if $copy (i32.lt_u (local.get $offset) (local.get $len))))))))
      (if (local.get $path)
        (then (local.set $ok (call $gdi_dc_path_record_bezier
          (local.get $arg0) (local.get $points_wa) (local.get $arg2) (i32.const 0))))
        (else (local.set $ok (call $gdi_native_poly_bezier
          (local.get $arg0) (local.get $points_wa) (local.get $arg2) (i32.const 0))))))
    (if (local.get $copy_g) (then (call $heap_free (local.get $copy_g))))
    (i32.store offset=0 (global.get $reg_base) (local.get $ok))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
  )

  ;; 456: Polyline(hdc, lppt, cPoints) — MoveTo first, LineTo rest
  (func $handle_Polyline (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $p i32) (local $n i32) (local $ok i32)
    (local $len i32) (local $copy_g i32) (local $offset i32)
    (local.set $n (local.get $arg2))
    (if (i32.lt_s (local.get $n) (i32.const 1))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))) (return)))
    (block $done
      ;; Both consumers already reject these counts/DCs without reading POINTs.
      ;; Match their admission before sizing a read-only contiguous input copy.
      (br_if $done (i32.lt_u (local.get $n) (i32.const 2)))
      (br_if $done (i32.gt_u (local.get $n) (i32.const 4096)))
      (br_if $done (i32.eqz (call $gdi_dc_state_entry (local.get $arg0) (i32.const 0))))
      (if (i32.eqz (local.get $arg1))
        ;; Preserve the existing NULL sentinel delegation to the consumers.
        (then (local.set $p (call $g2w (local.get $arg1))))
        (else
          ;; The admitted count makes count * sizeof(POINT) representable.
          (local.set $len (i32.shl (local.get $n) (i32.const 3)))
          (br_if $done (i32.gt_u (local.get $arg1)
            (i32.sub (i32.const -1) (i32.sub (local.get $len) (i32.const 1)))))
          (local.set $p (call $g2w_affine_span (local.get $arg1) (local.get $len)))
          (if (i32.eq (local.get $p) (global.get $NULL_SENTINEL))
            (then
              (local.set $copy_g (call $heap_alloc (local.get $len)))
              (br_if $done (i32.eqz (local.get $copy_g)))
              (local.set $p (call $g2w_affine_span (local.get $copy_g) (local.get $len)))
              (br_if $done (i32.eq (local.get $p) (global.get $NULL_SENTINEL)))
              (loop $copy
                (i32.store (i32.add (local.get $p) (local.get $offset))
                  (call $gl32 (i32.add (local.get $arg1) (local.get $offset))))
                (local.set $offset (i32.add (local.get $offset) (i32.const 4)))
                (br_if $copy (i32.lt_u (local.get $offset) (local.get $len))))))))
      (if (call $gdi_dc_path_is_open (local.get $arg0))
        (then (local.set $ok (call $gdi_dc_path_record_polyline
          (local.get $arg0) (local.get $p) (local.get $n) (i32.const 0))))
        (else (local.set $ok (call $gdi_polyline_try
          (local.get $arg0) (local.get $p) (local.get $n) (i32.const 0))))))
    (if (local.get $copy_g) (then (call $heap_free (local.get $copy_g))))
    (i32.store offset=0 (global.get $reg_base) (local.get $ok))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
  )

  ;; 457: CreateHalftonePalette(hdc) — 1 arg stdcall
  ;; Return a palette handle for a standard 256-color halftone palette
  (func $handle_CreateHalftonePalette (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $handle i32) (local $record i32) (local $dst i32)
    (local $i i32) (local $r i32) (local $g i32) (local $b i32)
    (local.set $handle (call $gdi_palette_alloc
      (i32.const 0) (i32.const 256) (i32.const 0x300)))
    (if (i32.eqz (local.get $handle))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
        (return)))
    (local.set $record (call $gdi_palette_record (local.get $handle)))
    ;; Fill with 6x6x6 color cube + grays
    (local.set $dst (i32.load offset=24 (local.get $record)))
    (local.set $i (i32.const 0))
    (block $done (loop $fill
      (br_if $done (i32.ge_u (local.get $i) (i32.const 216)))
      (local.set $r (i32.mul (i32.rem_u (local.get $i) (i32.const 6)) (i32.const 51)))
      (local.set $g (i32.mul (i32.rem_u (i32.div_u (local.get $i) (i32.const 6)) (i32.const 6)) (i32.const 51)))
      (local.set $b (i32.mul (i32.div_u (local.get $i) (i32.const 36)) (i32.const 51)))
      (i32.store (i32.add (local.get $dst) (i32.mul (local.get $i) (i32.const 4)))
        (i32.or (i32.or (local.get $r) (i32.shl (local.get $g) (i32.const 8)))
          (i32.shl (local.get $b) (i32.const 16))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $fill)))
    ;; Fill remaining 40 with grays
    (block $done2 (loop $gray
      (br_if $done2 (i32.ge_u (local.get $i) (i32.const 256)))
      (local.set $r (i32.mul (i32.sub (local.get $i) (i32.const 216)) (i32.const 6)))
      (i32.store (i32.add (local.get $dst) (i32.mul (local.get $i) (i32.const 4)))
        (i32.or (i32.or (local.get $r) (i32.shl (local.get $r) (i32.const 8)))
          (i32.shl (local.get $r) (i32.const 16))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $gray)))
    (i32.store offset=0 (global.get $reg_base) (local.get $handle))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))  ;; 1 arg stdcall
  )

  ;; Classic metafile recording uses a bounded canonical WAT surface. Closing
  ;; serializes it into an interoperable META_STRETCHDIB WMF stream.
  (func $handle_CreateMetaFileA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_metafile_recording_dc_create))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  (func $handle_CreateMetaFileW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (call $handle_CreateMetaFileA
      (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $arg3) (local.get $arg4) (local.get $name_ptr)))

  ;; Enhanced metafile recording shares the canonical recording DC; Close
  ;; chooses the EMF serializer. File-backed recording is rejected explicitly
  ;; until the virtual filesystem can commit the resulting byte stream.
  (func $handle_CreateEnhMetaFileA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (i32.or (i32.ne (local.get $arg1) (i32.const 0))
          (i32.and (i32.ne (local.get $arg0) (i32.const 0))
            (i32.eqz (call $gdi_dc_state_entry (local.get $arg0) (i32.const 0)))))
      (then (i32.store offset=0 (global.get $reg_base) (i32.const 0)))
      (else (i32.store offset=0 (global.get $reg_base) (call $gdi_metafile_recording_dc_create))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))))

  ;; 554: DPtoLP(hdc, lpPoints, nCount) → BOOL.
  (func $handle_DPtoLP (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $i i32) (local $p i32)
    (local $wx i32) (local $wy i32) (local $wex i32) (local $wey i32)
    (local $vx i32) (local $vy i32) (local $vex i32) (local $vey i32)
    (if (i32.or (i32.eqz (local.get $arg1)) (i32.lt_s (local.get $arg2) (i32.const 0)))
      (then (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))) (return)))
    (local.set $wx (call $gdi_dc_get_field (local.get $arg0) (i32.const 40) (i32.const 0)))
    (local.set $wy (call $gdi_dc_get_field (local.get $arg0) (i32.const 44) (i32.const 0)))
    (local.set $wex (call $gdi_dc_get_field (local.get $arg0) (i32.const 48) (i32.const 1)))
    (local.set $wey (call $gdi_dc_get_field (local.get $arg0) (i32.const 52) (i32.const 1)))
    (local.set $vx (call $gdi_dc_get_field (local.get $arg0) (i32.const 56) (i32.const 0)))
    (local.set $vy (call $gdi_dc_get_field (local.get $arg0) (i32.const 60) (i32.const 0)))
    (local.set $vex (call $gdi_dc_get_field (local.get $arg0) (i32.const 64) (i32.const 1)))
    (local.set $vey (call $gdi_dc_get_field (local.get $arg0) (i32.const 68) (i32.const 1)))
    (if (i32.or (i32.eqz (local.get $vex)) (i32.eqz (local.get $vey)))
      (then (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))) (return)))
    (block $done (loop $points
      (br_if $done (i32.ge_u (local.get $i) (local.get $arg2)))
      (local.set $p (i32.add (local.get $arg1) (i32.shl (local.get $i) (i32.const 3))))
      (call $getcursorpos_store_long (local.get $p)
        (call $gdi_map_coordinate (call $setwindowplacement_load_dword (local.get $p))
          (local.get $vx) (local.get $vex) (local.get $wx) (local.get $wex)))
      (call $getcursorpos_store_long (i32.add (local.get $p) (i32.const 4))
        (call $gdi_map_coordinate (call $setwindowplacement_load_dword (i32.add (local.get $p) (i32.const 4)))
          (local.get $vy) (local.get $vey) (local.get $wy) (local.get $wey)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $points)))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
  )

  ;; 555: CombineRgn — WAT owns rectangle semantics; complex compatibility is mirrored.
  (func $handle_CombineRgn (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    ;; CombineRgn(hrgnDest, hrgnSrc1, hrgnSrc2, fnCombineMode) — 4 args stdcall
    (i32.store offset=0 (global.get $reg_base) (call $gdi_rgn_combine
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
  )

  ;; 556: SetRectRgn — update WAT-owned geometry and the presentation mirror.
  (func $handle_SetRectRgn (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    ;; SetRectRgn(hrgn, left, top, right, bottom) — 5 args stdcall.
    (i32.store offset=0 (global.get $reg_base) (call $gdi_rgn_set_rect
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3) (local.get $arg4)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
  )

  ;; 557: GetMapMode(hdc) → current mapping mode, or 0 for an invalid HDC.
  ;; SetMapMode already owns this value in GdiDcState; returning MM_TEXT here
  ;; hid anisotropic/isotropic modes from applications that query the DC.
  (func $handle_GetMapMode (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_get_field (local.get $arg0) (i32.const 36) (i32.const 0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; 558: CreateDIBPatternBrushPt — copy packed DIB bytes into an owned WAT pattern.
  (func $handle_CreateDIBPatternBrushPt (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_bitmap_create_dib_pattern_brush
      (if (result i32) (local.get $arg0)
        (then (call $g2w (local.get $arg0))) (else (i32.const 0)))
      (local.get $arg1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
  )

  ;; 559: CreateHatchBrush(fnStyle, color) — preserve hatch style in WAT.
  (func $handle_CreateHatchBrush (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (i32.gt_u (local.get $arg0) (i32.const 5))
      (then (i32.store offset=0 (global.get $reg_base) (i32.const 0)))
      (else (i32.store offset=0 (global.get $reg_base) (call $gdi_object_alloc (i32.const 2)
        (i32.const 2) (local.get $arg0) (local.get $arg1) (i32.const 0)))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
  )

  ;; 562: GetObjectType(h) → OBJ_* type. Host GDI owns the full object table,
  ;; but common handles have stable ranges/sentinels. Report enough type data
  ;; for code that distinguishes DC/metafile/font/brush/bitmap paths.
  (func $handle_GetObjectType (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $wat_type i32)
    (if (i32.eqz (local.get $arg0))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
        (return)))
    (if (call $gdi_rgn_record (local.get $arg0))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 8)) ;; OBJ_REGION
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
        (return)))
    (local.set $wat_type (call $gdi_object_type (local.get $arg0)))
    (if (i32.eq (local.get $wat_type) (i32.const 6))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 9)) ;; OBJ_METAFILE
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
        (return)))
    (if (i32.eq (local.get $wat_type) (i32.const 7))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 13)) ;; OBJ_ENHMETAFILE
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
        (return)))
    (if (local.get $wat_type)
      (then
        (i32.store offset=0 (global.get $reg_base) (if (result i32) (i32.eq (local.get $wat_type) (i32.const 3))
            (then (i32.const 7))
            (else (if (result i32) (i32.eq (local.get $wat_type) (i32.const 4))
              (then (i32.const 6)) (else (local.get $wat_type))))))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
        (return)))
    ;; Explicit/surface DC handles.
    (if (i32.and
          (i32.ge_u (local.get $arg0) (i32.const 0x00200000))
          (i32.lt_u (local.get $arg0) (i32.const 0x00400000)))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 3)) ;; OBJ_DC
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
        (return)))
    ;; Legacy window DC encodings: hwnd + 0x40000 / hwnd + 0xC0000.
    (if (i32.and
          (i32.ge_u (local.get $arg0) (i32.const 0x00040000))
          (i32.lt_u (local.get $arg0) (i32.const 0x00100000)))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 3)) ;; OBJ_DC
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
        (return)))
    ;; Stock/default object sentinels.
    (if (i32.or
          (i32.eq (local.get $arg0) (i32.const 0x00030001))
          (i32.eq (local.get $arg0) (i32.const 0x00030007)))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 7)) ;; OBJ_BITMAP
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
        (return)))
    (if (i32.or
          (i32.eq (local.get $arg0) (i32.const 0x00030002))
          (i32.and
            (i32.ge_u (local.get $arg0) (i32.const 0x00030010))
            (i32.le_u (local.get $arg0) (i32.const 0x00030015))))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 2)) ;; OBJ_BRUSH
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
        (return)))
    (if (i32.and
          (i32.ge_u (local.get $arg0) (i32.const 0x00030016))
          (i32.le_u (local.get $arg0) (i32.const 0x00030018)))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 1)) ;; OBJ_PEN
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
        (return)))
    (if (i32.and
          (i32.ge_u (local.get $arg0) (i32.const 0x0003001a))
          (i32.le_u (local.get $arg0) (i32.const 0x00030022)))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 6)) ;; OBJ_FONT
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
        (return)))
    ;; Every dynamic GDI object is represented in the canonical WAT table.
    ;; A handle which reached this point is invalid or has already been freed.
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; 564: ExtSelectClipRgn(hdc, hrgn, fnMode) — 3 args stdcall
  (func $handle_ExtSelectClipRgn (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_clip_ext_select
      (local.get $arg0) (local.get $arg1) (local.get $arg2)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))))

  ;; 565: SelectClipPath(hdc, mode) — 2 args stdcall. The public BOOL hides
  ;; canonical region complexity.
  (func $handle_SelectClipPath (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_path_select_clip
      (local.get $arg0) (local.get $arg1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
  )

  ;; 566: CreateRectRgn — allocate a WAT-owned rectangle region.
  (func $handle_CreateRectRgn (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    ;; CreateRectRgn(left, top, right, bottom) — 4 args stdcall
    (i32.store offset=0 (global.get $reg_base) (call $gdi_rgn_alloc_rect
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
  )

  ;; 567: GetClipRgn(hdc, hrgn) — 2 args stdcall. Returns 1 if clip region set, 0 if none, -1 on error.
  (func $handle_GetClipRgn (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_clip_get (local.get $arg0) (local.get $arg1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))))

  ;; 568: PolyBezierTo(hdc, lppt, cPoints)
  (func $handle_PolyBezierTo (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $points_wa i32)
    (local.set $points_wa (call $g2w (local.get $arg1)))
    (if (call $gdi_dc_path_is_open (local.get $arg0))
      (then (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_path_record_bezier
        (local.get $arg0) (local.get $points_wa) (local.get $arg2) (i32.const 1))))
      (else (i32.store offset=0 (global.get $reg_base) (call $gdi_native_poly_bezier
        (local.get $arg0) (local.get $points_wa) (local.get $arg2) (i32.const 1)))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
  )

  ;; 570: PolylineTo(hdc, lppt, cPoints)
  (func $handle_PolylineTo (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $p i32) (local $ok i32) (local $last i32) (local $x i32) (local $y i32)
    (local.set $p (call $g2w (local.get $arg1)))
    (if (call $gdi_dc_path_is_open (local.get $arg0))
      (then (local.set $ok (call $gdi_dc_path_record_polyline
        (local.get $arg0) (local.get $p) (local.get $arg2) (i32.const 1))))
      (else (local.set $ok (call $gdi_polyline_try
        (local.get $arg0) (local.get $p) (local.get $arg2) (i32.const 1)))))
    (if (i32.and (local.get $ok) (i32.gt_s (local.get $arg2) (i32.const 0)))
      (then
        (local.set $last (i32.add (local.get $p)
          (i32.shl (i32.sub (local.get $arg2) (i32.const 1)) (i32.const 3))))
        (local.set $x (load.field Point x (local.get $last)))
        (local.set $y (load.field.memarg Point y (local.get $last)))
        (drop (call $gdi_dc_set_field (local.get $arg0) (i32.const 12) (local.get $x) (i32.const 0)))
        (drop (call $gdi_dc_set_field (local.get $arg0) (i32.const 16) (local.get $y) (i32.const 0)))))
    (i32.store offset=0 (global.get $reg_base) (local.get $ok))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
  )

  ;; 572: SetArcDirection(hdc, direction) -> previous direction.
  (func $handle_SetArcDirection (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (i32.or (i32.eq (local.get $arg1) (i32.const 1))
          (i32.eq (local.get $arg1) (i32.const 2)))
      (then (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_aux_set
        (local.get $arg0) (i32.const 4) (local.get $arg1) (i32.const 1))))
      (else (i32.store offset=0 (global.get $reg_base) (i32.const 0))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
  )

  ;; GetArcDirection(hdc) -> the existing per-DC arc direction, default AD_COUNTERCLOCKWISE.
  (func $handle_GetArcDirection (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_aux_get
      (local.get $arg0) (i32.const 4) (i32.const 1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; 573: ArcTo — connect current position to the projected arc start and update it.
  (func $handle_ArcTo (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (call $gdi_dc_path_is_open (local.get $arg0))
      (then
        (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_path_record_arc
          (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3) (local.get $arg4)
          (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
          (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28)))
          (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32)))
          (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 36))) (i32.const 1)))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 40)))
        (return)))
    (i32.store offset=0 (global.get $reg_base) (call $gdi_arc
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3) (local.get $arg4)
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28)))
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32)))
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 36))) (i32.const 1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 40)))
  )

  ;; 575: SetTextCharacterExtra — per-DC spacing consumed by WAT text layout.
  (func $handle_SetTextCharacterExtra (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_aux_set
      (local.get $arg0) (i32.const 20) (local.get $arg1) (i32.const 0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
  )

  ;; 576: SetTextJustification — distribute extra pixels across break characters.
  (func $handle_SetTextJustification (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (drop (call $gdi_dc_aux_set
      (local.get $arg0) (i32.const 24) (local.get $arg1) (i32.const 0)))
    (drop (call $gdi_dc_aux_set
      (local.get $arg0) (i32.const 28) (local.get $arg2) (i32.const 0)))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
  )

  ;; 577: OffsetClipRgn(hdc, dx, dy) — offset the WAT-owned explicit clip.
  (func $handle_OffsetClipRgn (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_clip_offset
      (local.get $arg0) (local.get $arg1) (local.get $arg2)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
  )

  ;; 578: ExcludeClipRect(hdc, l, t, r, b) — 5 args stdcall.
  (func $handle_ExcludeClipRect (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_clip_exclude_rect
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3) (local.get $arg4)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
  )

  ;; 579: SelectClipRgn(hdc, hrgn) — 2 args stdcall
  (func $handle_SelectClipRgn (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_clip_select (local.get $arg0) (local.get $arg1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))))

  ;; 580: OffsetWindowOrgEx(hdc, dx, dy, lpPoint) → BOOL
  (func $handle_OffsetWindowOrgEx (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $px i32) (local $py i32)
    (local.set $px (call $gdi_dc_get_field (local.get $arg0) (i32.const 40) (i32.const 0)))
    (local.set $py (call $gdi_dc_get_field (local.get $arg0) (i32.const 44) (i32.const 0)))
    (if (local.get $arg3) (then
      (call $getcursorpos_store_long (local.get $arg3) (local.get $px))
      (call $getcursorpos_store_long (i32.add (local.get $arg3) (i32.const 4)) (local.get $py))
    ))
    (drop (call $gdi_dc_set_field (local.get $arg0) (i32.const 40)
      (i32.add (local.get $px) (local.get $arg1)) (i32.const 0)))
    (drop (call $gdi_dc_set_field (local.get $arg0) (i32.const 44)
      (i32.add (local.get $py) (local.get $arg2)) (i32.const 0)))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)
  )

  ;; 581: SetPolyFillMode(hdc, mode) → previous mode.
  (func $handle_SetPolyFillMode (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (i32.or (i32.eq (local.get $arg1) (i32.const 1))
          (i32.eq (local.get $arg1) (i32.const 2)))
      (then (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_set_field
        (local.get $arg0) (i32.const 76) (local.get $arg1) (i32.const 1))))
      (else (i32.store offset=0 (global.get $reg_base) (i32.const 0))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
  )

  ;; Finish recording, serialize the canonical surface and release the DC.
  (func $handle_CloseMetaFile (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_metafile_snapshot_wmf (local.get $arg0)))
    (if (call $gdi_metafile_recording_bitmap (local.get $arg0))
      (then (drop (call $gdi_dc_delete (local.get $arg0)))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  (func $handle_CloseEnhMetaFile (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_metafile_snapshot_emf (local.get $arg0)))
    (if (call $gdi_metafile_recording_bitmap (local.get $arg0))
      (then (drop (call $gdi_dc_delete (local.get $arg0)))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  (func $handle_DeleteMetaFile (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (if (result i32)
        (i32.ne (call $gdi_metafile_record (local.get $arg0) (i32.const 6)) (i32.const 0))
        (then (call $gdi_object_delete_full (local.get $arg0)))
        (else (i32.const 0))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  ;; 585: IntersectClipRect(hdc, l, t, r, b) — 5 args stdcall.
  (func $handle_IntersectClipRect (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_clip_intersect_rect
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3) (local.get $arg4)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
  )

  ;; 586: GetWindowOrgEx(hdc, lpPoint) → BOOL
  (func $handle_GetWindowOrgEx (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $dc i32) (local $ok i32)
    ;; Canonical lookup preserves supported live legacy window DC adoption
    ;; without requesting allocation for an unrecognized handle.
    (if (local.get $arg1)
      (then
        (local.set $dc (call $gdi_dc_state_entry (local.get $arg0) (i32.const 0)))
        (if (local.get $dc)
          (then
            (call $getcursorpos_store_long (local.get $arg1) (i32.load offset=40 (local.get $dc)))
            (call $getcursorpos_store_long (i32.add (local.get $arg1) (i32.const 4))
              (i32.load offset=44 (local.get $dc)))
            (local.set $ok (i32.const 1))))))
    (i32.store offset=0 (global.get $reg_base) (local.get $ok))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
  )

  ;; 587: SetWindowOrgEx(hdc, X, Y, lpPoint) → BOOL. Stores new logical origin; subsequent GDI
  ;; calls translate by (viewport_org - window_org). lpPoint receives the previous origin.
  (func $handle_SetWindowOrgEx (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (local.get $arg3) (then
      (call $getcursorpos_store_long (local.get $arg3)
        (call $gdi_dc_get_field (local.get $arg0) (i32.const 40) (i32.const 0)))
      (call $getcursorpos_store_long (i32.add (local.get $arg3) (i32.const 4))
        (call $gdi_dc_get_field (local.get $arg0) (i32.const 44) (i32.const 0)))
    ))
    (drop (call $gdi_dc_set_field (local.get $arg0) (i32.const 40) (local.get $arg1) (i32.const 0)))
    (drop (call $gdi_dc_set_field (local.get $arg0) (i32.const 44) (local.get $arg2) (i32.const 0)))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)
  )

  ;; 588: GetCurrentPositionEx(hdc, lpPoint) -> BOOL
  (func $handle_GetCurrentPositionEx (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $dc i32) (local $ok i32)
    (if (local.get $arg1)
      (then
        ;; Canonical lookup retains supported lazy window DC adoption.
        (local.set $dc (call $gdi_dc_state_entry (local.get $arg0) (i32.const 0)))
        (if (local.get $dc)
          (then
            ;; Admit each complete LONG independently; X finishes before Y.
            (call $getcursorpos_store_long (local.get $arg1) (i32.load offset=12 (local.get $dc)))
            (call $getcursorpos_store_long (i32.add (local.get $arg1) (i32.const 4))
              (i32.load offset=16 (local.get $dc)))
            (local.set $ok (i32.const 1))))))
    (i32.store offset=0 (global.get $reg_base) (local.get $ok))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
  )

  ;; 589: ScaleWindowExtEx(hdc, xNum, xDenom, yNum, yDenom, lpSize) → BOOL
  (func $handle_ScaleWindowExtEx (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $old_x i32) (local $old_y i32) (local $lp_size i32)
    (local $new_x i32) (local $new_y i32)
    (local.set $old_x (call $gdi_dc_get_field (local.get $arg0) (i32.const 48) (i32.const 1)))
    (local.set $old_y (call $gdi_dc_get_field (local.get $arg0) (i32.const 52) (i32.const 1)))
    (local.set $lp_size (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))))
    (if (local.get $lp_size)
      (then
        (call $getcursorpos_store_long (local.get $lp_size) (local.get $old_x))
        (call $getcursorpos_store_long (i32.add (local.get $lp_size) (i32.const 4)) (local.get $old_y))))
    ;; Each denominator is tested on its own: a raw `i32.and` of the two is a
    ;; bit mask, and would take (2, 4) for zero.
    (if (i32.and (i32.ne (local.get $arg2) (i32.const 0))
                 (i32.ne (local.get $arg4) (i32.const 0)))
      (then
        ;; The system fixes extents in modes 1..6. Preserve the previous SIZE
        ;; and existing denominator validation before ignoring the request.
        (if (i32.le_u
              (call $gdi_dc_get_field (local.get $arg0) (i32.const 36) (i32.const 1))
              (i32.const 6))
          (then
            (i32.store offset=0 (global.get $reg_base) (i32.const 1))
            (i32.store offset=16 (global.get $reg_base)
              (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28)))
            (return)))
        (local.set $new_x
          (i32.wrap_i64 (i64.div_s (i64.mul (i64.extend_i32_s (local.get $old_x))
            (i64.extend_i32_s (local.get $arg1))) (i64.extend_i32_s (local.get $arg2)))))
        (local.set $new_y
          (i32.wrap_i64 (i64.div_s (i64.mul (i64.extend_i32_s (local.get $old_y))
            (i64.extend_i32_s (local.get $arg3))) (i64.extend_i32_s (local.get $arg4)))))
        ;; A zero extent is not a legal DC state — SetWindowExtEx refuses one —
        ;; and this integer division is the only way to arrive at one by
        ;; accident: WordPad scales a 1x1 window extent by 96/300 when it builds
        ;; the CF_METAFILEPICT for Copy, which truncates to 0 and made every
        ;; later logical-to-device mapping divide by zero. Leave the extents
        ;; alone and fail, the way an out-of-range SetWindowExtEx does.
        (if (i32.and (i32.ne (local.get $new_x) (i32.const 0))
                     (i32.ne (local.get $new_y) (i32.const 0)))
          (then
            (drop (call $gdi_dc_set_field (local.get $arg0) (i32.const 48) (local.get $new_x) (i32.const 1)))
            (drop (call $gdi_dc_set_field (local.get $arg0) (i32.const 52) (local.get $new_y) (i32.const 1)))
            (i32.store offset=0 (global.get $reg_base) (i32.const 1)))
          (else (i32.store offset=0 (global.get $reg_base) (i32.const 0)))))
      (else
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28)))
  )

  ;; 590: ScaleViewportExtEx(hdc, xNum, xDenom, yNum, yDenom, lpSize) → BOOL
  (func $handle_ScaleViewportExtEx (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $old_x i32) (local $old_y i32) (local $lp_size i32)
    (local $new_x i32) (local $new_y i32)
    (local.set $old_x (call $gdi_dc_get_field (local.get $arg0) (i32.const 64) (i32.const 1)))
    (local.set $old_y (call $gdi_dc_get_field (local.get $arg0) (i32.const 68) (i32.const 1)))
    (local.set $lp_size (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))))
    (if (local.get $lp_size)
      (then
        (call $getcursorpos_store_long (local.get $lp_size) (local.get $old_x))
        (call $getcursorpos_store_long (i32.add (local.get $lp_size) (i32.const 4)) (local.get $old_y))))
    ;; Same two rules as $handle_ScaleWindowExtEx: test each denominator on its
    ;; own, and refuse a scale that would truncate an extent to zero.
    (if (i32.and (i32.ne (local.get $arg2) (i32.const 0))
                 (i32.ne (local.get $arg4) (i32.const 0)))
      (then
        ;; The system fixes extents in modes 1..6. Preserve the previous SIZE
        ;; and existing denominator validation before ignoring the request.
        (if (i32.le_u
              (call $gdi_dc_get_field (local.get $arg0) (i32.const 36) (i32.const 1))
              (i32.const 6))
          (then
            (i32.store offset=0 (global.get $reg_base) (i32.const 1))
            (i32.store offset=16 (global.get $reg_base)
              (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28)))
            (return)))
        (local.set $new_x
          (i32.wrap_i64 (i64.div_s (i64.mul (i64.extend_i32_s (local.get $old_x))
            (i64.extend_i32_s (local.get $arg1))) (i64.extend_i32_s (local.get $arg2)))))
        (local.set $new_y
          (i32.wrap_i64 (i64.div_s (i64.mul (i64.extend_i32_s (local.get $old_y))
            (i64.extend_i32_s (local.get $arg3))) (i64.extend_i32_s (local.get $arg4)))))
        (if (i32.and (i32.ne (local.get $new_x) (i32.const 0))
                     (i32.ne (local.get $new_y) (i32.const 0)))
          (then
            (drop (call $gdi_dc_set_field (local.get $arg0) (i32.const 64) (local.get $new_x) (i32.const 1)))
            (drop (call $gdi_dc_set_field (local.get $arg0) (i32.const 68) (local.get $new_y) (i32.const 1)))
            (i32.store offset=0 (global.get $reg_base) (i32.const 1)))
          (else (i32.store offset=0 (global.get $reg_base) (i32.const 0)))))
      (else
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28)))
  )

  ;; 591: OffsetViewportOrgEx(hdc, dx, dy, lpPoint) → BOOL
  (func $handle_OffsetViewportOrgEx (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $px i32) (local $py i32)
    (local.set $px (call $gdi_dc_get_field (local.get $arg0) (i32.const 56) (i32.const 0)))
    (local.set $py (call $gdi_dc_get_field (local.get $arg0) (i32.const 60) (i32.const 0)))
    (if (local.get $arg3) (then
      (call $getcursorpos_store_long (local.get $arg3) (local.get $px))
      (call $getcursorpos_store_long (i32.add (local.get $arg3) (i32.const 4)) (local.get $py))
    ))
    (drop (call $gdi_dc_set_field (local.get $arg0) (i32.const 56)
      (i32.add (local.get $px) (local.get $arg1)) (i32.const 0)))
    (drop (call $gdi_dc_set_field (local.get $arg0) (i32.const 60)
      (i32.add (local.get $py) (local.get $arg2)) (i32.const 0)))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)
  )

  ;; 592: SetViewportOrgEx(hdc, x, y, lpPoint) → BOOL
  (func $handle_SetViewportOrgEx (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (local.get $arg3) (then
      (call $getcursorpos_store_long (local.get $arg3)
        (call $gdi_dc_get_field (local.get $arg0) (i32.const 56) (i32.const 0)))
      (call $getcursorpos_store_long (i32.add (local.get $arg3) (i32.const 4))
        (call $gdi_dc_get_field (local.get $arg0) (i32.const 60) (i32.const 0)))
    ))
    (drop (call $gdi_dc_set_field (local.get $arg0) (i32.const 56) (local.get $arg1) (i32.const 0)))
    (drop (call $gdi_dc_set_field (local.get $arg0) (i32.const 60) (local.get $arg2) (i32.const 0)))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)
  )

  ;; 593: GetViewportExtEx(hdc, lpSize) → BOOL
  (func $handle_GetViewportExtEx (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $dc i32) (local $ok i32)
    ;; Look up existing state without requesting a new DC record. The
    ;; canonical lookup retains supported live legacy window DC adoption.
    (if (local.get $arg1)
      (then
        (local.set $dc (call $gdi_dc_state_entry (local.get $arg0) (i32.const 0)))
        (if (local.get $dc)
          (then
            (call $getcursorpos_store_long (local.get $arg1) (i32.load offset=64 (local.get $dc)))
            (call $getcursorpos_store_long (i32.add (local.get $arg1) (i32.const 4))
              (i32.load offset=68 (local.get $dc)))
            (local.set $ok (i32.const 1))))))
    (i32.store offset=0 (global.get $reg_base) (local.get $ok))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
  )

  ;; 594: GetROP2(hdc) → current WAT-owned binary raster mode.
  (func $handle_GetROP2 (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_get_rop2 (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; 595: GetWindowExtEx(hdc, lpSize) → BOOL
  (func $handle_GetWindowExtEx (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $dc i32) (local $ok i32)
    ;; Look up existing state without requesting a new DC record. The
    ;; canonical lookup retains supported live legacy window DC adoption.
    (if (local.get $arg1)
      (then
        (local.set $dc (call $gdi_dc_state_entry (local.get $arg0) (i32.const 0)))
        (if (local.get $dc)
          (then
            (call $getcursorpos_store_long (local.get $arg1) (i32.load offset=48 (local.get $dc)))
            (call $getcursorpos_store_long (i32.add (local.get $arg1) (i32.const 4))
              (i32.load offset=52 (local.get $dc)))
            (local.set $ok (i32.const 1))))))
    (i32.store offset=0 (global.get $reg_base) (local.get $ok))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
  )

  ;; GetTextAlign(hdc) — return current alignment flags.
  (func $handle_GetTextAlign (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_native_get_text_align (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; 597: GetPolyFillMode(hdc) → current polygon fill mode.
  (func $handle_GetPolyFillMode (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_get_field (local.get $arg0) (i32.const 76) (i32.const 0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; 598: GetBkMode(hdc) — current OPAQUE/TRANSPARENT setting
  (func $handle_GetBkMode (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_native_get_bk_mode (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; 599: GetTextColor — STUB: unimplemented
  ;; GetTextColor(hdc) → COLORREF — 1 arg stdcall
  (func $handle_GetTextColor (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_native_get_text_color (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; 600: GetStretchBltMode(hdc) — BLACKONWHITE default
  (func $handle_GetStretchBltMode (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_get_field (local.get $arg0) (i32.const 80) (i32.const 0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; 601: GetBkColor — STUB: unimplemented
  ;; GetBkColor(hdc) → COLORREF — 1 arg stdcall
  (func $handle_GetBkColor (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_native_get_bk_color (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; 602: CreateFontW — convert the face name, then share the font-provider policy.
  (func $handle_CreateFontW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $face i32) (local $weight i32) (local $italic i32) (local $handle i32) (local $face_wa i32)
    (local $input i32) (local $source i32) (local $length i32) (local $unit i32)
    (local $copy i32) (local $i i32) (local $matched i32)
    ;; Fourteen arguments, so argument n is at esp+4n: fnWeight is the 5th,
    ;; fdwItalic the 6th, lpszFace the 14th. See $handle_CreateFontA.
    (local.set $weight (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))))
    (local.set $italic (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))))
    (local.set $face (call $heap_alloc (i32.const 64)))
    (if (i32.eqz (local.get $face))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 60)))
        (return)))

    ;; Gather only the bytes the raw-pointer consumers can inspect. ANSI
    ;; copying/binding reads at most 32 bytes; sfnt family records have a
    ;; uint16 byte length and can compare 65535 WCHARs plus the terminator.
    (local.set $input (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 56))))
    (local.set $source (call $g2w (local.get $input)))
    (if (local.get $input) (then
      (block $face_end (loop $face_length
        (local.set $unit (call $gl16 (i32.add (local.get $input) (local.get $length))))
        (local.set $length (i32.add (local.get $length) (i32.const 2)))
        (br_if $face_end (i32.eqz (local.get $unit)))
        (br_if $face_length (i32.lt_u (local.get $length) (i32.const 131072)))))
      (local.set $source (call $g2w_affine_span (local.get $input) (local.get $length)))
      (if (i32.eq (local.get $source) (global.get $NULL_SENTINEL)) (then
        (if (i32.le_u (local.get $length)
              (i32.sub (global.get $GUEST_SPAN_SCRATCH_SIZE) (global.get $guest_span_cursor)))
          (then (local.set $source (call $guest_span_in (local.get $input) (local.get $length))))
          (else
            ;; An existing span lease or a long sfnt name must not overflow
            ;; the arena. This temporary never becomes the font's owned face.
            (local.set $copy (call $heap_alloc (local.get $length)))
            (if (i32.eqz (local.get $copy)) (then
              (call $heap_free (local.get $face))
              (i32.store (global.get $reg_base) (i32.const 0))
              (i32.store offset=16 (global.get $reg_base)
                (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 60)))
              (return)))
            (local.set $source (call $g2w (local.get $copy)))
            (loop $face_copy
              (i32.store8 (i32.add (local.get $source) (local.get $i))
                (call $gl8 (i32.add (local.get $input) (local.get $i))))
              (local.set $i (i32.add (local.get $i) (i32.const 1)))
              (br_if $face_copy (i32.lt_u (local.get $i) (local.get $length))))))))))
    (local.set $matched (call $tt_wide_family
      (local.get $source) (call $g2w (local.get $face))))
    (if (local.get $copy)
      (then (call $heap_free (local.get $copy)))
      (else (call $guest_span_release (local.get $source) (local.get $length))))
    (if (i32.eqz (local.get $matched))
      (then (drop (call $wide_to_ansi
        (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 56)))
        (local.get $face) (i32.const 64)))))
    (local.set $face_wa (call $g2w (local.get $face))) (local.set $handle (call $gdi_font_create
      (local.get $arg0) (local.get $weight) (local.get $italic)
      (local.get $face_wa)))
    (call $gdi_font_set_width (local.get $handle)
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))
    (call $gdi_font_set_pitch_and_family (local.get $handle)
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 52))))
    (call $gdi_font_set_charset (local.get $handle)
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 36))))
    (call $gdi_bitmap_font_bind (local.get $handle) (local.get $face_wa))
    (if (local.get $face) (then (call $heap_free (local.get $face))))
    (i32.store offset=0 (global.get $reg_base) (local.get $handle))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 60)))
  )

  ;; 604: GetTextExtentPoint32W — font-aware wide text measurement
  (func $handle_GetTextExtentPoint32W (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $text i32) (local $size i32) (local $length i32)
    (local $copy i32) (local $i i32) (local $result i32)
    ;; Preserve the original NULL translations, including the sentinel's
    ;; DWORD clear and the core's successful NULL-SIZE writes.
    (if (i32.eqz (local.get $arg1))
      (then (local.set $text (call $g2w (local.get $arg1)))))
    (if (i32.eqz (local.get $arg3))
      (then (local.set $size (call $g2w (local.get $arg3)))))
    (block $done
      ;; Validate before multiplying or consuming a counted guest input.
      (br_if $done (i32.gt_u (local.get $arg2) (i32.const 65536)))
      (if (i32.and (i32.ne (local.get $arg1) (i32.const 0))
            (i32.gt_u (local.get $arg2) (i32.const 0)))
        (then
          (local.set $length (i32.shl (local.get $arg2) (i32.const 1)))
          (local.set $text (call $g2w_affine_span (local.get $arg1) (local.get $length)))
          (if (i32.eq (local.get $text) (global.get $NULL_SENTINEL))
            (then
              ;; Bounded private storage keeps long counted input separate
              ;; from the SIZE span and leaves the measurement core unchanged.
              (local.set $copy (call $heap_alloc (local.get $length)))
              (br_if $done (i32.eqz (local.get $copy)))
              (local.set $text (call $g2w (local.get $copy)))
              (loop $copy_text
                (i32.store8 (i32.add (local.get $text) (local.get $i))
                  (call $gl8 (i32.add (local.get $arg1) (local.get $i))))
                (local.set $i (i32.add (local.get $i) (i32.const 1)))
                (br_if $copy_text (i32.lt_u (local.get $i) (local.get $length))))))))
      (if (local.get $arg3)
        (then (local.set $size (call $guest_span_in (local.get $arg3) (i32.const 8)))))
      (local.set $result (call $gdi_text_extent_ex
        (local.get $arg0) (local.get $text) (local.get $arg2)
        (i32.const 0) (i32.const 0) (i32.const 0)
        (local.get $size) (i32.const 1))))
    (if (local.get $copy) (then (call $heap_free (local.get $copy))))
    (if (local.get $arg3) (then
      (if (local.get $result)
        (then (call $guest_span_writeback (local.get $arg3) (local.get $size) (i32.const 8)))
        (else (call $guest_span_release (local.get $size) (i32.const 8))))))
    (i32.store offset=0 (global.get $reg_base) (local.get $result))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
  )

  ;; 605: GetClipBox(hdc, lpRect) → regionType — 2 args stdcall
  (func $handle_GetClipBox (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $rect_wa i32) (local $result i32)
    ;; The core takes a contiguous RECT; guest output can be authority-backed.
    ;; Keep the existing NULL sentinel path and publish only successful output.
    (local.set $rect_wa (if (result i32) (local.get $arg1)
      (then (call $guest_span_in (local.get $arg1) (i32.const 16)))
      (else (call $g2w (local.get $arg1)))))
    (local.set $result (call $gdi_dc_clip_get_box
      (local.get $arg0) (local.get $rect_wa)))
    (if (local.get $arg1) (then
      (if (local.get $result)
        (then (call $guest_span_writeback (local.get $arg1) (local.get $rect_wa) (i32.const 16)))
        (else (call $guest_span_release (local.get $rect_wa) (i32.const 16))))))
    (i32.store offset=0 (global.get $reg_base) (local.get $result))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
  )

  (func $handle_GetLayout (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))) ;; stdcall 1 param + ret
  )

  ;; SetLayout(hdc, dwLayout) -> DWORD — return previous layout (0)
  (func $handle_SetLayout (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))) ;; stdcall 2 params + ret
  )

  ;; 949: ExtTextOutA(hdc, x, y, options, lprect, lpString, c, lpDx) — 8 args stdcall
  ;; Selected FNT strikes consume lpDx in WAT; the generic host path ignores it.
  (func $handle_ExtTextOutA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $lpString i32) (local $count i32) (local $lpDx i32)
    (local $text i32) (local $dx i32) (local $rect i32)
    (local $text_len i32) (local $dx_len i32) (local $rect_len i32)
    (local $total i32) (local $copy_g i32) (local $copy i32) (local $i i32) (local $result i32)
    (local.set $lpString (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))))
    (local.set $count (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28))))
    (local.set $lpDx (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32))))
    ;; Shared authority has no linear address. Keep ordinary initial
    ;; translations in order; the bounded gather below reads shared bytes.
    (if (local.get $lpString) (then (local.set $text
      (if (result i32) (call $shared_heap_address (local.get $lpString))
        (then (i32.const 0)) (else (call $g2w (local.get $lpString)))))))
    (if (local.get $lpDx) (then (local.set $dx
      (if (result i32) (call $shared_heap_address (local.get $lpDx))
        (then (i32.const 0)) (else (call $g2w (local.get $lpDx)))))))
    ;; The public rectangle is consumed only for clipping or opaque fill.
    (if (i32.and (i32.ne (local.get $arg4) (i32.const 0))
          (i32.ne (i32.and (local.get $arg3) (i32.const 6)) (i32.const 0)))
      (then (local.set $rect_len (i32.const 16))
        (local.set $rect (if (result i32) (call $shared_heap_address (local.get $arg4))
          (then (i32.const 0)) (else (call $g2w (local.get $arg4)))))))
    (block $done
      (if (i32.and (i32.le_u (local.get $count) (i32.const 65536))
            (i32.or (i32.eqz (local.get $count)) (i32.ne (local.get $lpString) (i32.const 0))))
        (then
          (local.set $text_len (i32.shl (local.get $count) (i32.ne (i32.and (local.get $arg3) (i32.const 16)) (i32.const 0))))
          (if (local.get $lpDx)
            (then (local.set $dx_len (i32.shl (local.get $count)
              (i32.add (i32.const 2) (i32.ne (i32.and (local.get $arg3) (i32.const 0x2000)) (i32.const 0)))))))
          (if (local.get $text_len) (then (local.set $text (call $g2w_affine_span (local.get $lpString) (local.get $text_len)))))
          (if (local.get $dx_len) (then (local.set $dx (call $g2w_affine_span (local.get $lpDx) (local.get $dx_len)))))
          (if (local.get $rect_len) (then (local.set $rect (call $g2w_affine_span (local.get $arg4) (local.get $rect_len)))))
          (if (i32.or (i32.eq (local.get $text) (global.get $NULL_SENTINEL))
                (i32.or (i32.eq (local.get $dx) (global.get $NULL_SENTINEL))
                  (i32.eq (local.get $rect) (global.get $NULL_SENTINEL))))
            (then
              ;; One contiguous temporary retains all counted bytes, including
              ;; long runs, WORD glyph indices and ETO_PDY spacing pairs.
              (local.set $total (i32.add (local.get $text_len) (i32.add (local.get $dx_len) (local.get $rect_len))))
              (local.set $copy_g (call $heap_alloc (local.get $total)))
              (br_if $done (i32.eqz (local.get $copy_g)))
              (local.set $copy (call $g2w_affine_span (local.get $copy_g) (local.get $total)))
              (br_if $done (i32.eq (local.get $copy) (global.get $NULL_SENTINEL)))
              (local.set $text (local.get $copy))
      (local.set $i (i32.const 0))
      (block $copy_text_done (loop $copy_text
        (br_if $copy_text_done (i32.ge_u (local.get $i) (local.get $text_len)))
        (i32.store8 (i32.add (local.get $text) (local.get $i))
          (call $gl8 (i32.add (local.get $lpString) (local.get $i))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $copy_text)))
              (local.set $dx (if (result i32) (local.get $dx_len)
                (then (i32.add (local.get $copy) (local.get $text_len))) (else (i32.const 0))))
      (local.set $i (i32.const 0))
      (block $copy_dx_done (loop $copy_dx
        (br_if $copy_dx_done (i32.ge_u (local.get $i) (local.get $dx_len)))
        (i32.store8 (i32.add (local.get $dx) (local.get $i))
          (call $gl8 (i32.add (local.get $lpDx) (local.get $i))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $copy_dx)))
              (local.set $rect (if (result i32) (local.get $rect_len)
                (then (i32.add (local.get $copy) (i32.add (local.get $text_len) (local.get $dx_len)))) (else (i32.const 0))))
      (local.set $i (i32.const 0))
      (block $copy_rect_done (loop $copy_rect
        (br_if $copy_rect_done (i32.ge_u (local.get $i) (local.get $rect_len)))
        (i32.store8 (i32.add (local.get $rect) (local.get $i))
          (call $gl8 (i32.add (local.get $arg4) (local.get $i))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $copy_rect)))
            ))))
      (local.set $result (call $gdi_native_ext_text_out
        (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)
        (local.get $rect) (local.get $text) (local.get $count) (local.get $dx) (i32.const 0))))
    (if (local.get $copy_g) (then (call $heap_free (local.get $copy_g))))
    (i32.store offset=0 (global.get $reg_base) (local.get $result))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 36)))
  )

  ;; 947: SetPixelV(hdc, x, y, color) — 4 args stdcall, like SetPixel but returns BOOL
  (func $handle_SetPixelV (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base)
      (i32.ne (call $gdi_native_set_pixel (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3))
        (i32.const -1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
  )

  ;; CreateEllipticRgn(left, top, right, bottom) → HRGN
  (func $handle_CreateEllipticRgn (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_rgn_alloc_ellipse
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
  )

  ;; ANSI GCP is an adapter over the canonical UTF-16 placement engine. The
  ;; pointer-bearing result structure remains guest-addressed; only input and
  ;; lpOutString need temporary wide buffers.
  (func $handle_GetCharacterPlacementA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $scratch_g i32) (local $scratch i32) (local $wide_g i32) (local $wide i32)
    (local $results i32) (local $wide_out_g i32) (local $wide_out i32)
    (local $ansi_out_g i32) (local $i i32) (local $included i32) (local $placed i32)
    (if (i32.or (i32.lt_s (local.get $arg2) (i32.const 0))
          (i32.or (i32.gt_u (local.get $arg2) (i32.const 65536))
            (i32.or (i32.eqz (local.get $arg4))
              (i32.and (i32.gt_u (local.get $arg2) (i32.const 0)) (i32.eqz (local.get $arg1))))))
      (then (i32.store offset=0 (global.get $reg_base) (i32.const 0)))
      (else
        (local.set $scratch_g (call $heap_alloc
          (i32.add (i32.const 40) (i32.shl (local.get $arg2) (i32.const 2)))))
        (if (i32.eqz (local.get $scratch_g))
          (then (i32.store offset=0 (global.get $reg_base) (i32.const 0)))
          (else
            (local.set $scratch (call $g2w (local.get $scratch_g)))
            (local.set $wide_g (i32.add (local.get $scratch_g) (i32.const 36)))
            (local.set $wide (i32.add (local.get $scratch) (i32.const 36)))
            (local.set $wide_out_g (i32.add (local.get $wide_g) (i32.shl (local.get $arg2) (i32.const 1))))
            (local.set $wide_out (i32.add (local.get $wide) (i32.shl (local.get $arg2) (i32.const 1))))
            (local.set $results (call $guest_span_in (local.get $arg4) (i32.const 36)))
            (memory.copy (local.get $scratch) (local.get $results) (i32.const 36))
            (call $guest_span_release (local.get $results) (i32.const 36))
            (local.set $ansi_out_g (i32.load offset=4 (local.get $scratch)))
            (if (local.get $ansi_out_g)
              (then (i32.store offset=4 (local.get $scratch) (local.get $wide_out_g))))
            (block $converted (loop $convert
              (br_if $converted (i32.ge_u (local.get $i) (local.get $arg2)))
              (i32.store16 (i32.add (local.get $wide) (i32.shl (local.get $i) (i32.const 1)))
                (call $gl8 (i32.add (local.get $arg1) (local.get $i))))
              (local.set $i (i32.add (local.get $i) (i32.const 1)))
              (br $convert)))
            (local.set $placed (call $gdi_character_placement_w
              (local.get $arg0) (local.get $wide) (local.get $arg2) (local.get $arg3)
              (local.get $scratch) (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))))
            (local.set $included (i32.load offset=28 (local.get $scratch)))
            (call $computer_name_store (i32.add (local.get $arg4) (i32.const 28)) (local.get $included) (i32.const 4))
            (call $computer_name_store (i32.add (local.get $arg4) (i32.const 32)) (i32.load offset=32 (local.get $scratch)) (i32.const 4))
            (if (local.get $ansi_out_g)
              (then
                (local.set $i (i32.const 0))
                (block $copied (loop $copy
                  (br_if $copied (i32.ge_u (local.get $i) (local.get $included)))
                  (call $gs8 (i32.add (local.get $ansi_out_g) (local.get $i))
                    (i32.and (i32.load16_u (i32.add (local.get $wide_out)
                      (i32.shl (local.get $i) (i32.const 1)))) (i32.const 0xFF)))
                  (local.set $i (i32.add (local.get $i) (i32.const 1)))
                  (br $copy)))))
            (call $heap_free (local.get $scratch_g))
            (i32.store offset=0 (global.get $reg_base) (local.get $placed))))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28))))

  ;; GetRgnBox(hrgn, lprc) → complexity. Writes bbox into lprc and returns
  ;; SIMPLEREGION/COMPLEXREGION/NULLREGION (1/2/3) like the real GDI.
  (func $handle_GetRgnBox (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $rect_wa i32) (local $result i32)
    (local.set $rect_wa (if (result i32) (local.get $arg1)
      (then (call $guest_span_in (local.get $arg1) (i32.const 16))) (else (i32.const 0))))
    (local.set $result (call $gdi_rgn_get_box
      (local.get $arg0) (local.get $rect_wa)))
    ;; Invalid regions leave the caller's bytes alone. NULL stays a core NULL.
    (if (local.get $arg1) (then
      (if (local.get $result)
        (then (call $guest_span_writeback (local.get $arg1) (local.get $rect_wa) (i32.const 16)))
        (else (call $guest_span_release (local.get $rect_wa) (i32.const 16))))))
    (i32.store offset=0 (global.get $reg_base) (local.get $result))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
  )

  ;; Additional GDI entry points used by the expanded application corpus.
  (func $handle_CreateDIBPatternBrush (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    ;; Global-memory handles are direct guest pointers in this Win32 model.
    (call $handle_CreateDIBPatternBrushPt
      (local.get $arg0) (local.get $arg1) (i32.const 0) (i32.const 0)
      (i32.const 0) (local.get $name_ptr)))

  (func $handle_CreateDiscardableBitmap (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (call $handle_CreateCompatibleBitmap
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (i32.const 0)
      (i32.const 0) (local.get $name_ptr)))

  (func $handle_GetCharWidth32A (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_font_char_widths
      (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $arg3) ;; Guest output: helper stores translate each INT.
      ;; Canonical stores support INTs split across backing pages.
      (i32.const 0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))))

  (func $handle_InvertRgn (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_hdc_invert_rgn (local.get $arg0) (local.get $arg1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))))

  (func $handle_PolyPolyline (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $points_wa i32) (local $counts_wa i32)
    (if (local.get $arg1) (then (local.set $points_wa (call $g2w (local.get $arg1)))))
    (if (local.get $arg2) (then (local.set $counts_wa (call $g2w (local.get $arg2)))))
    (if (call $gdi_dc_path_is_open (local.get $arg0))
      (then (i32.store offset=0 (global.get $reg_base) (call $gdi_dc_path_record_poly_polyline
        (local.get $arg0) (local.get $points_wa) (local.get $counts_wa)
        (local.get $arg3))))
      (else (i32.store offset=0 (global.get $reg_base) (call $gdi_poly_polyline_try
        (local.get $arg0) (local.get $points_wa) (local.get $counts_wa)
        (local.get $arg3)))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))))

  ;; Minimal GDI+ flat API used by optional installer skin DLLs.  GDI+ objects
  ;; are opaque to callers; keep just a kind and deterministic dimensions so
  ;; image bookkeeping succeeds while drawing remains a successful no-op.
  ;; This deliberately does not claim to decode PNG/JPEG data.
  (func $gdip_new_object (param $kind i32) (param $width i32) (param $height i32) (result i32)
    (local $obj i32)
    (local.set $obj (call $heap_alloc (i32.const 16)))
    (if (local.get $obj)
      (then
        (call $gs32 (local.get $obj) (i32.const 0x50494447)) ;; "GDIP"
        (call $gs32 (i32.add (local.get $obj) (i32.const 4)) (local.get $width))
        (call $gs32 (i32.add (local.get $obj) (i32.const 8)) (local.get $height))
        (call $gs32 (i32.add (local.get $obj) (i32.const 12)) (local.get $kind))))
    (local.get $obj))

  (func $gdip_create_out (param $out i32) (param $kind i32)
                         (param $width i32) (param $height i32) (result i32)
    (local $obj i32)
    (if (i32.eqz (local.get $out)) (then (return (i32.const 2)))) ;; InvalidParameter
    (local.set $obj (call $gdip_new_object
      (local.get $kind) (local.get $width) (local.get $height)))
    (if (i32.eqz (local.get $obj)) (then (return (i32.const 3)))) ;; OutOfMemory
    (call $gs32 (local.get $out) (local.get $obj))
    (i32.const 0))

  ;; Read only the headers needed for GdipGetImageWidth/Height.  PNG stores
  ;; dimensions in the fixed IHDR; JPEG stores them in a Start Of Frame
  ;; segment, which is normally within the first few KiB.  Return width in the
  ;; low word and height in the high word, or zero when the file is unknown.
  (func $gdip_image_size (param $filename i32) (result i32)
    (local $handle i32) (local $buf i32) (local $data i32) (local $n i32)
    (local $i i32) (local $marker i32) (local $width i32) (local $height i32)
    (local $packed i32)
    (if (i32.eqz (local.get $filename)) (then (return (i32.const 0))))
    (local.set $handle (call $host_fs_create_file (call $g2w (local.get $filename))
      (i32.const 0x80000000) (i32.const 3) (i32.const 0x80) (i32.const 1)))
    (if (i32.eq (local.get $handle) (i32.const -1)) (then (return (i32.const 0))))
    (local.set $buf (call $heap_alloc (i32.const 4104)))
    (if (i32.eqz (local.get $buf))
      (then (drop (call $host_fs_close_handle (local.get $handle)))
            (return (i32.const 0))))
    (call $gs32 (i32.add (local.get $buf) (i32.const 4096)) (i32.const 0))
    (drop (call $host_fs_read_file (local.get $handle) (local.get $buf)
      (i32.const 4096) (i32.add (local.get $buf) (i32.const 4096))))
    (drop (call $host_fs_close_handle (local.get $handle)))
    (local.set $n (call $gl32 (i32.add (local.get $buf) (i32.const 4096))))
    (local.set $data (call $g2w (local.get $buf)))
    ;; PNG signature and IHDR dimensions (network byte order).
    (if (i32.and (i32.ge_u (local.get $n) (i32.const 24))
          (i32.and (i32.eq (i32.load (local.get $data)) (i32.const 0x474E5089))
                   (i32.eq (i32.load offset=12 (local.get $data)) (i32.const 0x52444849))))
      (then
        (local.set $width (i32.or
          (i32.shl (i32.load8_u offset=16 (local.get $data)) (i32.const 24))
          (i32.or (i32.shl (i32.load8_u offset=17 (local.get $data)) (i32.const 16))
            (i32.or (i32.shl (i32.load8_u offset=18 (local.get $data)) (i32.const 8))
                    (i32.load8_u offset=19 (local.get $data))))))
        (local.set $height (i32.or
          (i32.shl (i32.load8_u offset=20 (local.get $data)) (i32.const 24))
          (i32.or (i32.shl (i32.load8_u offset=21 (local.get $data)) (i32.const 16))
            (i32.or (i32.shl (i32.load8_u offset=22 (local.get $data)) (i32.const 8))
                    (i32.load8_u offset=23 (local.get $data))))))
        (local.set $packed (i32.or (i32.and (local.get $width) (i32.const 0xFFFF))
          (i32.shl (i32.and (local.get $height) (i32.const 0xFFFF)) (i32.const 16))))))
    ;; JPEG SOF0/1/2/3, SOF5/6/7, SOF9/10/11, or SOF13/14/15.
    (if (i32.and (i32.eqz (local.get $packed)) (i32.ge_u (local.get $n) (i32.const 11)))
      (then
        (local.set $i (i32.const 2))
        (block $jpeg_done (loop $jpeg
          (br_if $jpeg_done (i32.gt_u (local.get $i) (i32.sub (local.get $n) (i32.const 9))))
          (if (i32.eq (i32.load8_u (i32.add (local.get $data) (local.get $i))) (i32.const 0xFF))
            (then
              (local.set $marker (i32.load8_u
                (i32.add (local.get $data) (i32.add (local.get $i) (i32.const 1)))))
              (if (i32.or
                    (i32.or (i32.and (i32.ge_u (local.get $marker) (i32.const 0xC0))
                                      (i32.le_u (local.get $marker) (i32.const 0xC3)))
                            (i32.and (i32.ge_u (local.get $marker) (i32.const 0xC5))
                                      (i32.le_u (local.get $marker) (i32.const 0xC7))))
                    (i32.or (i32.and (i32.ge_u (local.get $marker) (i32.const 0xC9))
                                      (i32.le_u (local.get $marker) (i32.const 0xCB)))
                            (i32.and (i32.ge_u (local.get $marker) (i32.const 0xCD))
                                      (i32.le_u (local.get $marker) (i32.const 0xCF)))))
                (then
                  (local.set $height (i32.or
                    (i32.shl (i32.load8_u (i32.add (local.get $data)
                      (i32.add (local.get $i) (i32.const 5)))) (i32.const 8))
                    (i32.load8_u (i32.add (local.get $data)
                      (i32.add (local.get $i) (i32.const 6))))))
                  (local.set $width (i32.or
                    (i32.shl (i32.load8_u (i32.add (local.get $data)
                      (i32.add (local.get $i) (i32.const 7)))) (i32.const 8))
                    (i32.load8_u (i32.add (local.get $data)
                      (i32.add (local.get $i) (i32.const 8))))))
                  (local.set $packed (i32.or (local.get $width)
                    (i32.shl (local.get $height) (i32.const 16))))
                  (br $jpeg_done)))))
          (local.set $i (i32.add (local.get $i) (i32.const 1)))
          (br $jpeg)))))
    (call $heap_free (local.get $buf))
    (local.get $packed))

  (func $handle_GdiplusStartup (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (local.get $arg0)
      (then (call $gs32 (local.get $arg0) (i32.const 1)) (i32.store offset=0 (global.get $reg_base) (i32.const 0)))
      (else (i32.store offset=0 (global.get $reg_base) (i32.const 2))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))))

  (func $handle_GdiplusShutdown (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  (func $handle_GdipLoadImageFromFile (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $size i32) (local $width i32) (local $height i32)
    (local.set $size (call $gdip_image_size (local.get $arg0)))
    (local.set $width (i32.and (local.get $size) (i32.const 0xFFFF)))
    (local.set $height (i32.shr_u (local.get $size) (i32.const 16)))
    (if (i32.eqz (local.get $width)) (then (local.set $width (i32.const 1))))
    (if (i32.eqz (local.get $height)) (then (local.set $height (i32.const 1))))
    (i32.store offset=0 (global.get $reg_base) (call $gdip_create_out (local.get $arg1) (i32.const 1)
      (local.get $width) (local.get $height)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))))

  (func $handle_GdipGetImageWidth (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (i32.and (i32.ne (local.get $arg0) (i32.const 0))
                 (i32.ne (local.get $arg1) (i32.const 0)))
      (then (call $gs32 (local.get $arg1) (call $gl32 (i32.add (local.get $arg0) (i32.const 4))))
            (i32.store offset=0 (global.get $reg_base) (i32.const 0)))
      (else (i32.store offset=0 (global.get $reg_base) (i32.const 2))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))))

  (func $handle_GdipGetImageHeight (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (i32.and (i32.ne (local.get $arg0) (i32.const 0))
                 (i32.ne (local.get $arg1) (i32.const 0)))
      (then (call $gs32 (local.get $arg1) (call $gl32 (i32.add (local.get $arg0) (i32.const 8))))
            (i32.store offset=0 (global.get $reg_base) (i32.const 0)))
      (else (i32.store offset=0 (global.get $reg_base) (i32.const 2))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))))

  (func $handle_GdipDisposeImage (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (local.get $arg0) (then (call $heap_free (local.get $arg0))))
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  (func $handle_GdipCreateFromHDC (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdip_create_out (local.get $arg1) (i32.const 2)
      (i32.const 0) (i32.const 0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))))

  (func $handle_GdipCreateFromHWND (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (call $handle_GdipCreateFromHDC
      (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $arg3) (local.get $arg4) (local.get $name_ptr)))

  (func $handle_GdipGetImageGraphicsContext (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdip_create_out (local.get $arg1) (i32.const 2)
      (i32.const 0) (i32.const 0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))))

  (func $handle_GdipDeleteGraphics (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (local.get $arg0) (then (call $heap_free (local.get $arg0))))
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  (func $handle_GdipCreateBitmapFromGraphics (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdip_create_out (local.get $arg3) (i32.const 1)
      (local.get $arg0) (local.get $arg1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))))

  (func $handle_GdipCreateBitmapFromHBITMAP (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdip_create_out (local.get $arg2) (i32.const 1)
      (i32.const 1) (i32.const 1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))))

  (func $handle_GdipCreateImageAttributes (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdip_create_out (local.get $arg0) (i32.const 3)
      (i32.const 0) (i32.const 0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  (func $handle_GdipDisposeImageAttributes (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (local.get $arg0) (then (call $heap_free (local.get $arg0))))
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  ;; Drawing/state calls return Gdiplus::Ok and consume their documented
  ;; stdcall frames. Their inputs are intentionally opaque in this bridge.
  (func $handle_GdipDrawImageRect (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28))))
  (func $handle_GdipSetSmoothingMode (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))))
  (func $handle_GdipSetInterpolationMode (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))))
  (func $handle_GdipGraphicsClear (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))))
  (func $handle_GdipDrawImageRectRectI (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 60))))
  (func $handle_GdipSetImageAttributesColorMatrix (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28))))

  ;; Video for Windows' DrawDib API is a thin DIB presentation layer.  Its DC
  ;; is nevertheless an owned object: callers can open several independent
  ;; contexts, and DrawDibClose releases exactly the one it receives.  Keep a
  ;; small opaque heap record rather than the old process-global constant.
  (func $drawdib_dc_valid (param $hdd i32) (result i32)
    (local $block i32) (local $block_wa i32) (local $size i32)
    (local $end i32) (local $limit i32) (local $direct i32)
    (if (i32.or (i32.eqz (local.get $hdd))
                (i32.eqz (global.get $heap_base)))
      (then (return (i32.const 0))))
    (if (i32.lt_u (local.get $hdd)
          (i32.add (global.get $heap_base) (i32.const 4)))
      (then (return (i32.const 0))))
    ;; Accept any live block in the process-wide low heap, including one
    ;; opened by another interpreter instance.  Sparse allocations use their
    ;; own bounded high arena.
    (local.set $limit (call $heap_low_watermark))
    (if (i32.lt_u (local.get $limit) (global.get $heap_ptr))
      (then (local.set $limit (global.get $heap_ptr))))
    (local.set $direct (i32.lt_u (local.get $hdd) (local.get $limit)))
    (if (i32.eqz (local.get $direct))
      (then
        (if (i32.or
              (i32.eqz (global.get $heap_sparse_ptr))
              (i32.or
                (i32.lt_u (local.get $hdd)
                  (i32.add (global.get $virtual_alloc_top) (i32.const 4)))
                (i32.ge_u (local.get $hdd) (global.get $heap_sparse_ptr))))
          (then (return (i32.const 0))))
        (local.set $limit (global.get $heap_sparse_ptr))))
    (local.set $block (i32.sub (local.get $hdd) (i32.const 4)))
    (local.set $block_wa (call $g2w (local.get $block)))
    (local.set $size (i32.load (local.get $block_wa)))
    (if (i32.or
          (i32.lt_u (local.get $size) (i32.const 24))
          (i32.ne (i32.and (local.get $size) (i32.const 7)) (i32.const 0)))
      (then (return (i32.const 0))))
    (local.set $end (i32.add (local.get $block) (local.get $size)))
    (if (i32.or (i32.lt_u (local.get $end) (local.get $block))
                (i32.gt_u (local.get $end) (local.get $limit)))
      (then (return (i32.const 0))))
    (i32.eq
      (i32.load offset=4 (local.get $block_wa))
      (i32.const 0x42494444))) ;; "DDIB"

  (func $handle_DrawDibOpen (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $hdd i32) (local $hdd_wa i32)
    (local.set $hdd (call $heap_alloc (i32.const 20)))
    (if (local.get $hdd)
      (then
        (local.set $hdd_wa (call $g2w (local.get $hdd)))
        (call $zero_memory (local.get $hdd_wa) (i32.const 20))
        (i32.store (local.get $hdd_wa) (i32.const 0x42494444)))) ;; "DDIB"
    (i32.store offset=0 (global.get $reg_base) (local.get $hdd))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 4))))

  (func $handle_DrawDibClose (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (call $drawdib_dc_valid (local.get $arg0))
      (then
        ;; Invalidate before returning the allocation to the free list so a
        ;; nested or repeated close cannot observe a still-live context.
        (i32.store (call $g2w (local.get $arg0)) (i32.const 0))
        (call $heap_free (local.get $arg0))
        (i32.store offset=0 (global.get $reg_base) (i32.const 1)))
      (else (i32.store offset=0 (global.get $reg_base) (i32.const 0))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  ;; The 20-byte DDIB record: +0 magic, +4 nonzero after a successful
  ;; DrawDibBegin, +8 the palette DrawDibSetPalette attached (0 = none).
  ;; DrawDibBegin(hdd, hdc, dxDst, dyDst, lpbi, dxSrc, dySrc, wFlags) -> BOOL.
  ;; Every draw here goes straight through StretchDIBits, so Begin only
  ;; validates the format it will be handed and records that it succeeded.
  (func $handle_DrawDibBegin (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $ok i32) (local $lpbi_wa i32)
    (if (i32.and (call $drawdib_dc_valid (local.get $arg0))
                 (i32.ne (local.get $arg4) (i32.const 0)))
      (then
        (local.set $lpbi_wa (call $g2w (local.get $arg4)))
        (local.set $ok
          (i32.and
            (i32.ge_u (i32.load (local.get $lpbi_wa)) (i32.const 40))
            (i32.and (i32.gt_s (i32.load offset=4 (local.get $lpbi_wa)) (i32.const 0))
                     (i32.gt_s (i32.load offset=8 (local.get $lpbi_wa)) (i32.const 0)))))
        (i32.store offset=4 (call $g2w (local.get $arg0)) (local.get $ok))))
    (i32.store offset=0 (global.get $reg_base) (local.get $ok))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 36))))

  ;; DrawDibEnd(hdd) -> BOOL
  (func $handle_DrawDibEnd (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $ok i32)
    (local.set $ok (call $drawdib_dc_valid (local.get $arg0)))
    (if (local.get $ok)
      (then (i32.store offset=4 (call $g2w (local.get $arg0)) (i32.const 0))))
    (i32.store offset=0 (global.get $reg_base) (local.get $ok))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  ;; DrawDibSetPalette(hdd, hpal) -> BOOL.  hpal = 0 detaches the palette.
  (func $handle_DrawDibSetPalette (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $ok i32)
    (local.set $ok (call $drawdib_dc_valid (local.get $arg0)))
    (if (local.get $ok)
      (then (i32.store offset=8 (call $g2w (local.get $arg0)) (local.get $arg1))))
    (i32.store offset=0 (global.get $reg_base) (local.get $ok))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))))

  ;; DrawDibRealize(hdd, hdc, fBackground) -> UINT: colours mapped into hdc's
  ;; palette.  With no attached palette there is nothing to realize.
  (func $handle_DrawDibRealize (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $hpal i32) (local $count i32)
    (if (i32.and (call $drawdib_dc_valid (local.get $arg0))
                 (i32.ne (local.get $arg1) (i32.const 0)))
      (then
        (local.set $hpal (i32.load offset=8 (call $g2w (local.get $arg0))))
        (if (local.get $hpal)
          (then
            (drop (call $gdi_dc_select_palette (local.get $arg1) (local.get $hpal)))
            (if (i32.eq (call $gdi_dc_selected_palette (local.get $arg1)) (local.get $hpal))
              (then (local.set $count (call $gdi_palette_count (local.get $hpal)))))))))
    (i32.store offset=0 (global.get $reg_base) (local.get $count))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))))

  ;; DrawDibDraw(hdd, hdc, xDst, yDst, dxDst, dyDst, lpbi, lpBits,
  ;;             xSrc, ySrc, dxSrc, dySrc, wFlags) -> BOOL
  (func $handle_DrawDibDraw (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $drawn i32) (local $dy_dst i32)
    (local $lpbi_g i32) (local $lpbi_wa i32) (local $bits_g i32) (local $bits_wa i32)
    (local $x_src i32) (local $y_src i32) (local $dx_src i32) (local $dy_src i32)
    (local $flags i32) (local $width i32) (local $height i32)
    ;; Cache the stack-resident arguments and translate each guest pointer
    ;; exactly once at this API boundary.
    (local.set $dy_dst (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))))
    (local.set $lpbi_g (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28))))
    (local.set $bits_g (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32))))
    (local.set $x_src (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 36))))
    (local.set $y_src (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 40))))
    (local.set $dx_src (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 44))))
    (local.set $dy_src (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 48))))
    (local.set $flags (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 52))))
    (if (i32.or
          (i32.eqz (call $drawdib_dc_valid (local.get $arg0)))
          (i32.eqz (local.get $arg1)))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 56)))
        (return)))
    ;; DDF_UPDATE redraws an image buffered by DrawDibBegin.  This bridge does
    ;; not expose DrawDibBegin/off-screen buffers, so there is no prior frame
    ;; to recall and the documented result is failure.
    (if (i32.and (local.get $flags) (i32.const 0x0002))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 56)))
        (return)))
    (if (i32.or (i32.eqz (local.get $lpbi_g)) (i32.eqz (local.get $bits_g)))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 56)))
        (return)))
    (local.set $lpbi_wa (call $g2w (local.get $lpbi_g)))
    (local.set $bits_wa (call $g2w (local.get $bits_g)))
    (local.set $width (i32.load offset=4 (local.get $lpbi_wa)))
    (local.set $height (i32.load offset=8 (local.get $lpbi_wa)))
    ;; DrawDib accepts BITMAPINFOHEADER (not BITMAPCOREHEADER), and unlike GDI
    ;; StretchDIBits it explicitly refuses top-down/inverted DIBs.
    (if (i32.or
          (i32.lt_u (i32.load (local.get $lpbi_wa)) (i32.const 40))
          (i32.or (i32.le_s (local.get $width) (i32.const 0))
                  (i32.le_s (local.get $height) (i32.const 0))))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 56)))
        (return)))
    (if (i32.eq (local.get $arg4) (i32.const -1))
      (then (local.set $arg4 (local.get $width))))
    (if (i32.eq (local.get $dy_dst) (i32.const -1))
      (then (local.set $dy_dst (local.get $height))))
    ;; DrawDib's (0,0) is the bitmap's upper-left corner; StretchDIBits counts
    ;; ySrc up from the lower-left.  A full-image draw is the same either way,
    ;; a strip is not: Moorhuhn 3's puzzles repaint a 648x424 DIB in 8-row
    ;; strips (ySrc = 0, 8, 16 ...), and read literally each strip took the
    ;; rows mirrored about the middle of the picture.
    (local.set $y_src (i32.sub (i32.sub (local.get $height) (local.get $y_src))
                               (local.get $dy_src)))
    (local.set $drawn (call $gdi_native_stretch_dib_bits
      (local.get $arg1)                                             ;; hdc
      (local.get $arg2)                                             ;; xDst
      (local.get $arg3)                                             ;; yDst
      (local.get $arg4)                                             ;; dxDst
      (local.get $dy_dst)                                           ;; dyDst
      (local.get $x_src)                                            ;; xSrc
      (local.get $y_src)                                            ;; ySrc
      (local.get $dx_src)                                           ;; dxSrc
      (local.get $dy_src)                                           ;; dySrc
      (local.get $bits_wa)                                          ;; lpBits
      (local.get $lpbi_wa)                                          ;; lpbi
      (i32.const 0)                                                 ;; DIB_RGB_COLORS
      (i32.const 0x00CC0020)))                                      ;; SRCCOPY
    (i32.store offset=0 (global.get $reg_base) (i32.ne (local.get $drawn) (i32.const 0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 56))))

  (func $gdi_bitmap_dimension_record (param $handle i32) (result i32)
    (local $record i32)
    (local.set $record (call $gdi_object_record (local.get $handle)))
    (if (i32.eqz (local.get $record)) (then (return (i32.const 0))))
    (if (i32.ne (load.field.memarg GdiObject type (local.get $record)) (i32.const 3))
      (then (return (i32.const 0))))
    ;; Public DIB sections have no preferred-dimension contract.
    (if (i32.and (load.field.memarg GdiBitmap flags (local.get $record)) (i32.const 1))
      (then (return (i32.const 0))))
    (local.get $record))

  (func $gdi_bitmap_dimensions_release (param $record i32)
    (local $size i32)
    (if (i32.ne (load.field.memarg GdiObject type (local.get $record)) (i32.const 3))
      (then (return)))
    (local.set $size (load.field.memarg GdiBitmap logical_size (local.get $record)))
    (if (local.get $size) (then (call $heap_free (local.get $size))))
    (store.field.memarg GdiBitmap logical_size (local.get $record) (i32.const 0)))

  (func $handle_SetBitmapDimensionEx (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $record i32) (local $size i32) (local $cx i32) (local $cy i32)
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (local.set $record (call $gdi_bitmap_dimension_record (local.get $arg0)))
    (block $done
      (br_if $done (i32.eqz (local.get $record)))
      (local.set $size (load.field.memarg GdiBitmap logical_size (local.get $record)))
      (if (local.get $size)
        (then
          (local.set $cx (call $gl32 (local.get $size)))
          (local.set $cy (call $gl32 (i32.add (local.get $size) (i32.const 4)))))
        (else
          (local.set $size (call $heap_alloc (i32.const 8)))
          (br_if $done (i32.eqz (local.get $size)))
          (store.field.memarg GdiBitmap logical_size (local.get $record) (local.get $size))))
      ;; Admit each complete caller LONG before writing it, including split SIZE.
      (if (local.get $arg3) (then
        (call $getcursorpos_store_long (local.get $arg3) (local.get $cx))
        (call $getcursorpos_store_long (i32.add (local.get $arg3) (i32.const 4)) (local.get $cy))))
      (call $gs32 (local.get $size) (local.get $arg1))
      (call $gs32 (i32.add (local.get $size) (i32.const 4)) (local.get $arg2))
      (i32.store offset=0 (global.get $reg_base) (i32.const 1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))))

  (func $handle_PolyPolygon (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $copy_g i32) (local $copy i32) (local $counts i32) (local $points i32)
    (local $i i32) (local $n i32) (local $total i32) (local $offset i32)
    (local $entry i32) (local $temporary i32) (local $ok i32)
    (local $saved_region i32) (local $saved_state i32) (local $saved_buffer i32)
    (block $done
      (br_if $done (i32.eqz (call $gdi_dc_state_entry (local.get $arg0) (i32.const 0))))
      (br_if $done (i32.eqz (local.get $arg1)))
      (br_if $done (i32.eqz (local.get $arg2)))
      (br_if $done (i32.eqz (local.get $arg3)))
      ;; Match the existing path recorder's bounded point capacity.
      (br_if $done (i32.gt_u (local.get $arg3) (i32.const 2048)))
      (br_if $done (i32.gt_u (local.get $arg2)
        (i32.sub (i32.const -1) (i32.sub (i32.shl (local.get $arg3) (i32.const 2)) (i32.const 1)))))
      (local.set $copy_g (call $heap_alloc
        (i32.add (i32.const 32768) (i32.shl (local.get $arg3) (i32.const 2)))))
      (br_if $done (i32.eqz (local.get $copy_g)))
      (local.set $copy (call $g2w (local.get $copy_g)))
      (local.set $counts (i32.add (local.get $copy) (i32.const 32768)))
      (loop $counts_loop
        (local.set $n (call $gl32 (i32.add (local.get $arg2) (i32.shl (local.get $i) (i32.const 2)))))
        (br_if $done (i32.lt_u (local.get $n) (i32.const 2)))
        (br_if $done (i32.gt_u (local.get $n) (i32.sub (i32.const 4096) (local.get $total))))
        (i32.store (i32.add (local.get $counts) (i32.shl (local.get $i) (i32.const 2))) (local.get $n))
        (local.set $total (i32.add (local.get $total) (local.get $n)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br_if $counts_loop (i32.lt_u (local.get $i) (local.get $arg3))))
      (br_if $done (i32.gt_u (local.get $arg1)
        (i32.sub (i32.const -1) (i32.sub (i32.shl (local.get $total) (i32.const 3)) (i32.const 1)))))
      ;; Read each guest LONG through the canonical translator, including page cuts.
      (local.set $i (i32.const 0))
      (loop $copy_loop
        (i32.store (i32.add (local.get $copy) (local.get $i))
          (call $gl32 (i32.add (local.get $arg1) (local.get $i))))
        (local.set $i (i32.add (local.get $i) (i32.const 4)))
        (br_if $copy_loop (i32.lt_u (local.get $i) (i32.shl (local.get $total) (i32.const 3)))))
      (local.set $entry (call $gdi_dc_path_entry (local.get $arg0) (i32.const 1)))
      (br_if $done (i32.eqz (local.get $entry)))
      (if (i32.eqz (call $gdi_dc_path_is_open (local.get $arg0)))
        (then
          ;; Borrow the DC slot for an invocation-owned path. Preserve a closed
          ;; caller path and restore it even if allocation or rendering fails.
          (local.set $saved_region (load.field.memarg GdiDcPath region (local.get $entry)))
          (local.set $saved_state (load.field.memarg GdiDcPath state (local.get $entry)))
          (local.set $saved_buffer (load.field.memarg GdiDcPath buffer (local.get $entry)))
          (store.field.memarg GdiDcPath region (local.get $entry) (i32.const 0))
          (store.field.memarg GdiDcPath state (local.get $entry) (i32.const 0))
          (store.field.memarg GdiDcPath buffer (local.get $entry) (i32.const 0))
          (local.set $temporary (i32.const 1))
          (br_if $done (i32.eqz (call $gdi_dc_path_begin (local.get $arg0))))))
      ;; Reserve the whole call before appending any caller-path figure.
      (br_if $done (i32.eqz (call $gdi_dc_path_reserve (local.get $entry) (local.get $total))))
      (local.set $i (i32.const 0))
      (loop $figures
        (local.set $n (i32.load (i32.add (local.get $counts) (i32.shl (local.get $i) (i32.const 2)))))
        (local.set $points (i32.add (local.get $copy) (i32.shl (local.get $offset) (i32.const 3))))
        (br_if $done (i32.eqz (call $gdi_dc_path_record_polygon (local.get $arg0) (local.get $points) (local.get $n))))
        (local.set $offset (i32.add (local.get $offset) (local.get $n)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br_if $figures (i32.lt_u (local.get $i) (local.get $arg3))))
      (local.set $ok (i32.const 1))
      (if (local.get $temporary)
        (then
          (drop (call $gdi_dc_path_end (local.get $arg0)))
          (local.set $ok (call $gdi_dc_path_stroke_and_fill (local.get $arg0))))))
    (if (local.get $temporary)
      (then
        (call $gdi_dc_path_discard (local.get $entry))
        (store.field.memarg GdiDcPath region (local.get $entry) (local.get $saved_region))
        (store.field.memarg GdiDcPath state (local.get $entry) (local.get $saved_state))
        (store.field.memarg GdiDcPath buffer (local.get $entry) (local.get $saved_buffer))))
    (if (local.get $copy_g) (then (call $heap_free (local.get $copy_g))))
    (i32.store offset=0 (global.get $reg_base) (local.get $ok))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))))
