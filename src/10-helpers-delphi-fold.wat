  ;; ============================================================
  ;; DELPHI SYSTEM RTTI / LSTR HELPERS AS NATIVE WAT (the "D" fold)
  ;; ============================================================
  ;; On by default; --no-delphi-fold (CLI) / ?no-delphi-fold (browser) turns
  ;; it off (13-exports set_delphi_fold). Landed from branch fold-bench, arm D
  ;; (docs/re-notes/spelunky-classic.md). Self-contained on purpose: it is the
  ;; first resident of docs/design/known-routine-framework.md and moves onto
  ;; that framework later.
  ;;
  ;; The System unit's _LStrClr, _LStrAsg, _FinalizeRecord, _FinalizeArray,
  ;; _CopyRecord, _InitializeRecord, _InitializeArray and System.Move (the
  ;; FILD/FISTP form Delphi 2005+ links and the REP MOVSD form of Delphi 6-7,
  ;; i.e. Game Maker 5/7) are recognised at a block entry by their exact bytes
  ;; -- an FNV-1a over the body with every E8/E9 rel32 (and the FILD Move's
  ;; absolute jump table) left out, plus each callee the native form stands in
  ;; for checked by its own signature, and the Move _CopyRecord calls -- never
  ;; by address: Spelunky Classic (GM8) and Metrojd (GM7) link the same bodies
  ;; at different layouts. The decoder emits handler 395 (operand = id | Move
  ;; form << 8, one word = entry EIP) followed by RET ($dfold_emit).
  ;;
  ;; The block's page-index cover is only the body's FIRST instruction ($d_k
  ;; bytes): a fallback resumes at entry+k, a partial path at the CALL inside
  ;; the body, and a block entered inside another block's cover retires it
  ;; (04-cache $page_publish), so a whole-body cover re-decoded (and re-hashed)
  ;; the HLE block on every resume. Self-modifying code is covered separately:
  ;; every byte range a native form depends on -- the body, its callees, the
  ;; Move it assumes -- is registered here ($dfold_reg), and a guest write to
  ;; any of them drops the pages of that range group ($dfold_code_write, called
  ;; from 04-cache $invalidate_code_range), so the next entry re-decodes and
  ;; re-checks the signature. A full group table declines the fold.
  ;;
  ;; Exactness. Native only when the whole call can finish without the memory
  ;; manager: a string whose release would reach zero (or an AnsiString literal
  ;; that _LStrAsg would copy), a refcount word or string slot that is
  ;; unaligned or in the shared heap, a field kind other than AnsiString, or
  ;; more than one managed field, all go back to the guest body at the
  ;; instruction after the first one (which the handler performs), with
  ;; nothing else written. A release reaching zero runs natively up to the
  ;; body's CALL FreeMem / _LStrClr / _FinalizeArray and resumes there (the
  ;; "partial" paths). Reproduced: memory, all eight GPRs, EIP and the flags.
  ;;
  ;; Threads. Every refcount change and the _LStrAsg slot exchange are atomic
  ;; RMWs, as the body's LOCK INC/DEC and XCHG are ($th_lock_rmw does the same,
  ;; then $invalidate_code_write). A decrement is a CAS against the value the
  ;; decision was made on, done before anything irreversible: if another
  ;; thread moved the count in between, the call falls back with nothing
  ;; written (a slot CAS that fails undoes the two counts it already moved,
  ;; neither of which can have reached zero), so the guest body decides again.
  ;;
  ;; Not reproduced, as with $th_ftol_native: the stores the bodies make below
  ;; ESP (dead), the x87 scratch registers a FILD/FISTP-based Move leaves (the
  ;; stack and tag word come back balanced), and a fault inside a helper (the
  ;; native form reads the same addresses; a bad pointer is a guest bug). A
  ;; --break inside a matched body does not fire; --no-delphi-fold for that.
  ;; _CopyRecord's leading Move (bytes before the string field) runs the same
  ;; native Move once that Move's whole body is checked and registered; its
  ;; trailing Move is resumed at its CALL (and is then the Move fold's).

  (global $delphi_fold (mut i32) (i32.const 1))
  ;; Delphi 2009+ (Game Maker 8.1's runner) links its own bodies of the same
  ;; seven, ids 31-37 (10-helpers-delphi2009-fold). They run the native forms
  ;; here with op bit 12 set ($d_v2): the same work with a few more branches,
  ;; a 12-byte string header and other resume offsets.
  ;;
  ;; Counters (delphi_fold_stat): calls finished natively, handed back to the
  ;; guest body, run natively up to a free, a CAS lost to another thread, and
  ;; range groups dropped for a code write; per helper id native/fallback.
  (global $dfold_native (mut i32) (i32.const 0))
  (global $dfold_fallback (mut i32) (i32.const 0))
  (global $dfold_partial (mut i32) (i32.const 0))
  (global $dfold_cas_lost (mut i32) (i32.const 0))
  (global $dfold_smc_drops (mut i32) (i32.const 0))
  (global $dfold_n29 (mut i32) (i32.const 0))
  (global $dfold_f29 (mut i32) (i32.const 0))
  (global $dfold_n1 (mut i32) (i32.const 0)) (global $dfold_n2 (mut i32) (i32.const 0))
  (global $dfold_n3 (mut i32) (i32.const 0)) (global $dfold_n4 (mut i32) (i32.const 0))
  (global $dfold_n5 (mut i32) (i32.const 0))
  (global $dfold_n6 (mut i32) (i32.const 0)) (global $dfold_n7 (mut i32) (i32.const 0))
  (global $dfold_n8 (mut i32) (i32.const 0)) (global $dfold_n9 (mut i32) (i32.const 0))
  (global $dfold_f6 (mut i32) (i32.const 0)) (global $dfold_f7 (mut i32) (i32.const 0))
  (global $dfold_f8 (mut i32) (i32.const 0)) (global $dfold_f9 (mut i32) (i32.const 0))
  (global $dfold_f1 (mut i32) (i32.const 0)) (global $dfold_f2 (mut i32) (i32.const 0))
  (global $dfold_f3 (mut i32) (i32.const 0)) (global $dfold_f4 (mut i32) (i32.const 0))
  (global $dfold_f5 (mut i32) (i32.const 0))
  ;; $dfold_emit's result: one past the HLE block's page-index cover.
  (global $dfold_cover_end (mut i32) (i32.const 0))
  ;; The GM fold (Game Maker 5/7/8 runner routines, ids 10-13, and
  ;; _FinalizeArray over records): a mask under $delphi_fold, decode-time
  ;; like it. Bit 0 the variable-list scan, bit 1 the instance-table reads,
  ;; bit 2 _FinalizeArray's record loop, bit 3 the line collision scan, bit
  ;; 4 the point collision scan, bit 5 the collision-event pass, bit 6 the
  ;; object-filter instance loop; bits 10 / 11 every other collision scan and
  ;; _LStrArrayClr (10-helpers-gm-scan-fold); bits 12 / 13 the Studio
  ;; runner's event pass and collision scan (10-helpers-gms-scan-fold).
  ;; --gm-fold=MASK (13-exports set_gm_fold); --no-delphi-fold turns these
  ;; off too.
  (global $gm_fold (mut i32) (i32.const 0x3C7F))
  ;; native / fallback per GM id (10-13), record arrays finished natively /
  ;; run natively up to an element the guest takes, and the scan's trips
  (global $gmf_n10 (mut i32) (i32.const 0)) (global $gmf_n11 (mut i32) (i32.const 0))
  (global $gmf_n12 (mut i32) (i32.const 0)) (global $gmf_n13 (mut i32) (i32.const 0))
  (global $gmf_f10 (mut i32) (i32.const 0)) (global $gmf_f11 (mut i32) (i32.const 0))
  (global $gmf_f12 (mut i32) (i32.const 0)) (global $gmf_f13 (mut i32) (i32.const 0))
  (global $gmf_rec (mut i32) (i32.const 0)) (global $gmf_rec_part (mut i32) (i32.const 0))
  (global $gmf_trips (mut i32) (i32.const 0))
  ;; the collision scans (15 line, 16 point): native to the loop's end /
  ;; fallen back / stopped at the head after some trips, and their trips
  (global $gmf_n15 (mut i32) (i32.const 0)) (global $gmf_n16 (mut i32) (i32.const 0))
  (global $gmf_f15 (mut i32) (i32.const 0)) (global $gmf_f16 (mut i32) (i32.const 0))
  (global $gmf_p15 (mut i32) (i32.const 0)) (global $gmf_p16 (mut i32) (i32.const 0))
  (global $gmf_ctrips (mut i32) (i32.const 0))
  ;; the collision-event pass (19/20/21, by the head it was entered at): run
  ;; to the function's exit / fallen back / stopped at a head; its units
  ;; (head to head), middle-loop trips and instance pairs tested
  (global $gmf_n19 (mut i32) (i32.const 0)) (global $gmf_n20 (mut i32) (i32.const 0)) (global $gmf_n21 (mut i32) (i32.const 0))
  (global $gmf_f19 (mut i32) (i32.const 0)) (global $gmf_f20 (mut i32) (i32.const 0)) (global $gmf_f21 (mut i32) (i32.const 0))
  (global $gmf_p19 (mut i32) (i32.const 0)) (global $gmf_p20 (mut i32) (i32.const 0)) (global $gmf_p21 (mut i32) (i32.const 0))
  (global $gmf_eunits (mut i32) (i32.const 0)) (global $gmf_emid (mut i32) (i32.const 0)) (global $gmf_epairs (mut i32) (i32.const 0))
  ;; the object-filter instance loop (24): run to the loop's end / fallen
  ;; back / stopped at the head after some trips, and its trips
  (global $gmf_n24 (mut i32) (i32.const 0)) (global $gmf_f24 (mut i32) (i32.const 0)) (global $gmf_p24 (mut i32) (i32.const 0))
  (global $gmf_otrips (mut i32) (i32.const 0))
  ;; the deepest parent chain the object-filter loop walks natively
  (global $GMF_PARENT_MAX i32 (i32.const 32))
  ;; the scan's trips per entry off the branch clock (a corrupt count must
  ;; not hold the run loop forever: the rest resumes at the loop head)
  (global $GMF_CHUNK i32 (i32.const 0x10000))
  ;; the largest record array _FinalizeArray takes natively
  (global $GMF_REC_MAX i32 (i32.const 0x10000))

  ;; ---- signatures ----------------------------------------------------------
  (func $d_in4 (param $o i32) (param $s i32) (result i32)
    (i32.lt_u (i32.sub (local.get $o) (local.get $s)) (i32.const 4)))
  ;; length of the body's first instruction (the fallback's resume offset)
  (func $d_k (param $id i32) (result i32)
    (if (i32.or (i32.eq (local.get $id) (i32.const 4)) (i32.eq (local.get $id) (i32.const 10)))
      (then (return (i32.const 3))))
    ;; the collision scans' cmp byte [ebp+8],0
    (if (i32.or (i32.eq (local.get $id) (i32.const 15)) (i32.eq (local.get $id) (i32.const 16)))
      (then (return (i32.const 4))))
    ;; the collision-event pass's heads: mov eax,[abs] (outer, middle), mov
    ;; eax,[esp+8] (inner)
    (if (i32.or (i32.eq (local.get $id) (i32.const 19)) (i32.eq (local.get $id) (i32.const 20)))
      (then (return (i32.const 5))))
    (if (i32.eq (local.get $id) (i32.const 21)) (then (return (i32.const 4))))
    (if (i32.eq (local.get $id) (i32.const 24)) (then (return (i32.const 5))))
    (if (i32.or (i32.or (i32.eq (local.get $id) (i32.const 5)) (i32.eq (local.get $id) (i32.const 9)))
                (i32.ge_u (local.get $id) (i32.const 11)))
      (then (return (i32.const 1))))
    (i32.const 2))
  (func $d_in4s (param $o i32) (param $a i32) (param $b i32) (param $c i32) (param $d i32) (result i32)
    (i32.or (i32.or (call $d_in4 (local.get $o) (local.get $a)) (call $d_in4 (local.get $o) (local.get $b)))
            (i32.or (call $d_in4 (local.get $o) (local.get $c)) (call $d_in4 (local.get $o) (local.get $d)))))
  ;; Is body offset $o inside a rel32 operand left out of id's hash?
  (func $d_masked (param $id i32) (param $o i32) (result i32)
    (if (i32.gt_u (local.get $id) (i32.const 30)) (then (return (call $d2_masked (local.get $id) (local.get $o)))))
    (if (i32.eq (local.get $id) (i32.const 1)) (then (return (call $d_in4 (local.get $o) (i32.const 0x1D)))))
    (if (i32.eq (local.get $id) (i32.const 2))
      (then (return (i32.or (call $d_in4 (local.get $o) (i32.const 0x10))
                            (i32.or (call $d_in4 (local.get $o) (i32.const 0x1C)) (call $d_in4 (local.get $o) (i32.const 0x3E)))))))
    (if (i32.eq (local.get $id) (i32.const 3)) (then (return (call $d_in4 (local.get $o) (i32.const 0x21)))))
    (if (i32.eq (local.get $id) (i32.const 4))
      (then (return
        (i32.or (i32.or (i32.or (call $d_in4 (local.get $o) (i32.const 0x3F)) (call $d_in4 (local.get $o) (i32.const 0x4B)))
                        (i32.or (call $d_in4 (local.get $o) (i32.const 0x50)) (call $d_in4 (local.get $o) (i32.const 0x57))))
          (i32.or (i32.or (i32.or (call $d_in4 (local.get $o) (i32.const 0x5C)) (call $d_in4 (local.get $o) (i32.const 0x68)))
                          (i32.or (call $d_in4 (local.get $o) (i32.const 0x71)) (call $d_in4 (local.get $o) (i32.const 0x7D))))
                  (i32.or (i32.or (call $d_in4 (local.get $o) (i32.const 0x9A)) (call $d_in4 (local.get $o) (i32.const 0xB0)))
                          (i32.or (i32.or (call $d_in4 (local.get $o) (i32.const 0xC0)) (call $d_in4 (local.get $o) (i32.const 0xD1)))
                                  (call $d_in4 (local.get $o) (i32.const 0xE1)))))))))
    (if (i32.eq (local.get $id) (i32.const 5))
      (then (return
        (i32.or (i32.or (i32.or (call $d_in4 (local.get $o) (i32.const 0x28)) (call $d_in4 (local.get $o) (i32.const 0x67)))
                        (i32.or (call $d_in4 (local.get $o) (i32.const 0x71)) (call $d_in4 (local.get $o) (i32.const 0x82))))
          (i32.or (i32.or (i32.or (call $d_in4 (local.get $o) (i32.const 0x93)) (call $d_in4 (local.get $o) (i32.const 0xB7)))
                          (i32.or (call $d_in4 (local.get $o) (i32.const 0xD0)) (call $d_in4 (local.get $o) (i32.const 0xDD))))
                  (i32.or (call $d_in4 (local.get $o) (i32.const 0xF0)) (call $d_in4 (local.get $o) (i32.const 0x111))))))))
    (if (i32.eq (local.get $id) (i32.const 6)) (then (return (call $d_in4 (local.get $o) (i32.const 0x21)))))
    (if (i32.eq (local.get $id) (i32.const 7))
      (then (return (i32.or (call $d_in4 (local.get $o) (i32.const 0x3C))
                            (i32.or (call $d_in4 (local.get $o) (i32.const 0x71)) (call $d_in4 (local.get $o) (i32.const 0x87)))))))
    ;; the FILD Move's two absolute fields: the jump table's address and the
    ;; table itself (both checked against the entry by $d_move_table_ok)
    (if (i32.eq (local.get $id) (i32.const 8))
      (then (return (i32.or (call $d_in4 (local.get $o) (i32.const 0x11))
                            (i32.lt_u (i32.sub (local.get $o) (i32.const 0x38)) (i32.const 0x24))))))
    ;; the Game Maker instance-table reads: the CALL to DynArray length
    (if (i32.ge_u (local.get $id) (i32.const 11))
      (then (if (i32.le_u (local.get $id) (i32.const 13))
              (then (return (call $d_in4 (local.get $o) (call $gmf_call_off (local.get $id))))))))
    ;; the collision scans: their five CALLs and the hit's JMP out, and the
    ;; four mov eax,[abs] of the instance-table global (checked equal by
    ;; $d_check); the box tests: the CALLs of their precise paths
    (if (i32.eq (local.get $id) (i32.const 15))
      (then (return (i32.or (i32.or (call $d_in4s (local.get $o) (i32.const 0x12) (i32.const 0x27) (i32.const 0x58) (i32.const 0x61))
                                    (call $d_in4s (local.get $o) (i32.const 0x75) (i32.const 0x7D) (i32.const 0x7FFF) (i32.const 0x7FFF)))
                            (call $d_in4s (local.get $o) (i32.const 0x07) (i32.const 0x1C) (i32.const 0x4D) (i32.const 0x6A))))))
    (if (i32.eq (local.get $id) (i32.const 16))
      (then (return (i32.or (i32.or (call $d_in4s (local.get $o) (i32.const 0x12) (i32.const 0x27) (i32.const 0x4C) (i32.const 0x55))
                                    (call $d_in4s (local.get $o) (i32.const 0x69) (i32.const 0x71) (i32.const 0x7FFF) (i32.const 0x7FFF)))
                            (call $d_in4s (local.get $o) (i32.const 0x07) (i32.const 0x1C) (i32.const 0x41) (i32.const 0x5E))))))
    (if (i32.eq (local.get $id) (i32.const 17))
      (then (return (i32.or (i32.or (call $d_in4s (local.get $o) (i32.const 0x227) (i32.const 0x230) (i32.const 0x244) (i32.const 0x24D))
                                    (call $d_in4s (local.get $o) (i32.const 0x268) (i32.const 0x271) (i32.const 0x27A) (i32.const 0x283)))
                            (call $d_in4s (local.get $o) (i32.const 0x293) (i32.const 0x2A2) (i32.const 0x7FFF) (i32.const 0x7FFF))))))
    (if (i32.eq (local.get $id) (i32.const 18))
      (then (return (i32.or (call $d_in4s (local.get $o) (i32.const 0x85) (i32.const 0x8E) (i32.const 0xA2) (i32.const 0xAB))
                            (call $d_in4s (local.get $o) (i32.const 0xC6) (i32.const 0xCF) (i32.const 0xDF) (i32.const 0xEE))))))
    ;; the instance-pair box test: the CALLs of its precise path
    (if (i32.eq (local.get $id) (i32.const 22))
      (then (return (i32.or (i32.or (call $d_in4s (local.get $o) (i32.const 0x93) (i32.const 0x9C) (i32.const 0xBF) (i32.const 0xC8))
                                    (call $d_in4s (local.get $o) (i32.const 0xE4) (i32.const 0xED) (i32.const 0x110) (i32.const 0x120)))
                            (call $d_in4s (local.get $o) (i32.const 0x129) (i32.const 0x14B) (i32.const 0x15A) (i32.const 0x7FFF))))))
    ;; the collision-event pass (whole function): its twenty CALLs and its
    ;; seven mov eax,[abs] (the pair list and instance-table globals, checked
    ;; equal by $d_cev_ok)
    (if (i32.eq (local.get $id) (i32.const 23))
      (then (return (i32.or
        (i32.or (i32.or (call $d_in4s (local.get $o) (i32.const 0x55) (i32.const 0x7D) (i32.const 0x9C) (i32.const 0xCF))
                        (call $d_in4s (local.get $o) (i32.const 0xDC) (i32.const 0x109) (i32.const 0x11C) (i32.const 0x12F)))
                (i32.or (call $d_in4s (local.get $o) (i32.const 0x142) (i32.const 0x157) (i32.const 0x16C) (i32.const 0x189))
                        (call $d_in4s (local.get $o) (i32.const 0x190) (i32.const 0x1B7) (i32.const 0x1DE) (i32.const 0x1E9))))
        (i32.or (i32.or (call $d_in4s (local.get $o) (i32.const 0x200) (i32.const 0x213) (i32.const 0x226) (i32.const 0x239))
                        (call $d_in4s (local.get $o) (i32.const 0x08) (i32.const 0x25) (i32.const 0x37) (i32.const 0x4A)))
                (call $d_in4s (local.get $o) (i32.const 0x6F) (i32.const 0x91) (i32.const 0xC2) (i32.const 0x7FFF)))))))
    ;; the object-filter loop: its three mov eax,[abs] (checked equal) and
    ;; four CALLs; the parent test: its three CALLs; the object table's
    ;; exists / get: their two absolutes each (checked equal)
    (if (i32.eq (local.get $id) (i32.const 24))
      (then (return (i32.or (call $d_in4s (local.get $o) (i32.const 0x01) (i32.const 0x17) (i32.const 0x36) (i32.const 0x7FFF))
                            (call $d_in4s (local.get $o) (i32.const 0x0A) (i32.const 0x20) (i32.const 0x2D) (i32.const 0x3F))))))
    (if (i32.eq (local.get $id) (i32.const 25))
      (then (return (call $d_in4s (local.get $o) (i32.const 0x1C) (i32.const 0x28) (i32.const 0x2F) (i32.const 0x7FFF)))))
    (if (i32.eq (local.get $id) (i32.const 26))
      (then (return (i32.or (call $d_in4 (local.get $o) (i32.const 0x06)) (call $d_in4 (local.get $o) (i32.const 0x0E))))))
    (if (i32.eq (local.get $id) (i32.const 27))
      (then (return (i32.or (call $d_in4 (local.get $o) (i32.const 0x08)) (call $d_in4 (local.get $o) (i32.const 0x10))))))
    (i32.const 0))
  ;; 29 is the exact Delphi System._LStrCmp body, independent of GM names.
  ;; Bodies: 1 _LStrClr, 2 _LStrAsg, 3 _FinalizeRecord, 4 _FinalizeArray,
  ;; 5 _CopyRecord, 6 _InitializeRecord, 7 _InitializeArray, 8 System.Move
  ;; (FILD/FISTP form, with its jump table), 9 System.Move (REP MOVSD form).
  ;; Game Maker runner (the "GM fold", 5/7/8 alike, $gm_fold): 10 the
  ;; variable-list backward scan loop, 11/12 the bounds-checked 2-D instance
  ;; table reads (disp32 / disp8 fields), 13 the 1-D one, 14 the DynArray
  ;; length they call (matched as a callee only, never folded itself). 15/16
  ;; the collision scans' per-instance loops (Game Maker 8 only: line and
  ;; point), 17/18 the bounding-box tests they call (callees only). 19/20/21
  ;; the Game Maker 8 collision-event pass's outer / middle / inner loop
  ;; heads (one native form, entered at any of them), 22 the instance-pair
  ;; box test it calls and 23 the pass's whole function (both callees only:
  ;; 19-21 are matched by 23's hash from the function's start).
  ;; 24 the Game Maker 8 object-filter instance loop (every instance whose
  ;; object is a given one or its descendant, e.g. Spelunky 0x55cd98), 25 the
  ;; object parent test it calls, 26/27 the object table's exists / get the
  ;; test calls, 28 the instance-list read (25-28 callees only).
  ;; 3 and 6 share their first dword (the same prologue), so do 5, 11, 12,
  ;; 22, 23 and 25.
  (func $d_len (param $id i32) (result i32)
    (if (i32.gt_u (local.get $id) (i32.const 30)) (then (return (call $d2_len (local.get $id)))))
    (if (i32.eq (local.get $id) (i32.const 29)) (then (return (i32.const 0xA2))))
    (if (i32.eq (local.get $id) (i32.const 1)) (then (return (i32.const 0x23))))
    (if (i32.eq (local.get $id) (i32.const 2)) (then (return (i32.const 0x43))))
    (if (i32.eq (local.get $id) (i32.const 3)) (then (return (i32.const 0x31))))
    (if (i32.eq (local.get $id) (i32.const 4)) (then (return (i32.const 0xEA))))
    (if (i32.eq (local.get $id) (i32.const 5)) (then (return (i32.const 0x11A))))
    (if (i32.eq (local.get $id) (i32.const 6)) (then (return (i32.const 0x2F))))
    (if (i32.eq (local.get $id) (i32.const 7)) (then (return (i32.const 0x93))))
    (if (i32.eq (local.get $id) (i32.const 8)) (then (return (i32.const 0xFD))))
    (if (i32.eq (local.get $id) (i32.const 10)) (then (return (i32.const 0x15))))
    (if (i32.eq (local.get $id) (i32.const 11)) (then (return (i32.const 0x41))))
    (if (i32.eq (local.get $id) (i32.const 12)) (then (return (i32.const 0x38))))
    (if (i32.eq (local.get $id) (i32.const 13)) (then (return (i32.const 0x25))))
    (if (i32.eq (local.get $id) (i32.const 14)) (then (return (i32.const 0x08))))
    (if (i32.eq (local.get $id) (i32.const 15)) (then (return (i32.const 0x89))))
    (if (i32.eq (local.get $id) (i32.const 16)) (then (return (i32.const 0x79))))
    (if (i32.eq (local.get $id) (i32.const 17)) (then (return (i32.const 0x2B3))))
    (if (i32.eq (local.get $id) (i32.const 18)) (then (return (i32.const 0xFE))))
    (if (i32.eq (local.get $id) (i32.const 22)) (then (return (i32.const 0x16B))))
    (if (i32.eq (local.get $id) (i32.const 24)) (then (return (i32.const 0x4E))))
    (if (i32.eq (local.get $id) (i32.const 25)) (then (return (i32.const 0x3C))))
    (if (i32.eq (local.get $id) (i32.const 26)) (then (return (i32.const 0x1E))))
    (if (i32.eq (local.get $id) (i32.const 27)) (then (return (i32.const 0x1A))))
    (if (i32.eq (local.get $id) (i32.const 28)) (then (return (i32.const 0x14))))
    (if (i32.ge_u (local.get $id) (i32.const 19)) (then (return (i32.const 0x268))))
    (i32.const 0x40))
  (func $d_first (param $id i32) (result i32)
    (if (i32.gt_u (local.get $id) (i32.const 30)) (then (return (call $d2_first (local.get $id)))))
    (if (i32.eq (local.get $id) (i32.const 29)) (then (return (i32.const 0x89575653))))
    (if (i32.eq (local.get $id) (i32.const 1)) (then (return (i32.const 0xd285108b))))
    (if (i32.eq (local.get $id) (i32.const 2)) (then (return (i32.const 0x2474d285))))
    (if (i32.eq (local.get $id) (i32.const 3)) (then (return (i32.const 0x8a53c931))))
    (if (i32.eq (local.get $id) (i32.const 4)) (then (return (i32.const 0x0f00f983))))
    (if (i32.eq (local.get $id) (i32.const 5)) (then (return (i32.const 0x55575653))))
    (if (i32.eq (local.get $id) (i32.const 6)) (then (return (i32.const 0x8a53c931))))
    (if (i32.eq (local.get $id) (i32.const 7)) (then (return (i32.const 0x840fc985))))
    (if (i32.eq (local.get $id) (i32.const 8)) (then (return (i32.const 0x3174d039))))
    (if (i32.eq (local.get $id) (i32.const 10)) (then (return (i32.const 0x8bb61c8d))))
    (if (i32.or (i32.eq (local.get $id) (i32.const 11)) (i32.eq (local.get $id) (i32.const 12)))
      (then (return (i32.const 0x55575653))))
    (if (i32.eq (local.get $id) (i32.const 13)) (then (return (i32.const 0x8b575653))))
    (if (i32.eq (local.get $id) (i32.const 14)) (then (return (i32.const 0x0374c085))))
    (if (i32.or (i32.eq (local.get $id) (i32.const 15)) (i32.eq (local.get $id) (i32.const 16)))
      (then (return (i32.const 0x00087d80))))
    (if (i32.eq (local.get $id) (i32.const 17)) (then (return (i32.const 0x83ec8b55))))
    (if (i32.eq (local.get $id) (i32.const 18)) (then (return (i32.const 0x51ec8b55))))
    ;; 19/20: only the opcode byte A1 (dfold_at masks the dword; $d_cev_ok
    ;; checks the bytes after the absolute)
    (if (i32.or (i32.eq (local.get $id) (i32.const 19)) (i32.eq (local.get $id) (i32.const 20)))
      (then (return (i32.const 0xA1))))
    (if (i32.eq (local.get $id) (i32.const 21)) (then (return (i32.const 0x0824448b))))
    ;; 24: the opcode byte A1 too ($d_sig masks the dword the same way)
    (if (i32.eq (local.get $id) (i32.const 24)) (then (return (i32.const 0xA1))))
    (if (i32.eq (local.get $id) (i32.const 26)) (then (return (i32.const 0x147cc085))))
    (if (i32.eq (local.get $id) (i32.const 27)) (then (return (i32.const 0xc085d233))))
    (if (i32.eq (local.get $id) (i32.const 28)) (then (return (i32.const 0xd285c933))))
    (if (i32.ge_u (local.get $id) (i32.const 22)) (then (return (i32.const 0x55575653))))
    (i32.const 0xc6895756))
  (func $d_fnv (param $id i32) (result i32)
    (if (i32.gt_u (local.get $id) (i32.const 30)) (then (return (call $d2_fnv (local.get $id)))))
    (if (i32.eq (local.get $id) (i32.const 29)) (then (return (i32.const 0xdc61e116))))
    (if (i32.eq (local.get $id) (i32.const 1)) (then (return (i32.const 0xcacb444e))))
    (if (i32.eq (local.get $id) (i32.const 2)) (then (return (i32.const 0xa1749f54))))
    (if (i32.eq (local.get $id) (i32.const 3)) (then (return (i32.const 0xfa8250b0))))
    (if (i32.eq (local.get $id) (i32.const 4)) (then (return (i32.const 0xe8843657))))
    (if (i32.eq (local.get $id) (i32.const 5)) (then (return (i32.const 0xbfece31d))))
    (if (i32.eq (local.get $id) (i32.const 6)) (then (return (i32.const 0x9323153d))))
    (if (i32.eq (local.get $id) (i32.const 7)) (then (return (i32.const 0x5b56943e))))
    (if (i32.eq (local.get $id) (i32.const 8)) (then (return (i32.const 0xfdefbda4))))
    (if (i32.eq (local.get $id) (i32.const 10)) (then (return (i32.const 0x988ad2c0))))
    (if (i32.eq (local.get $id) (i32.const 11)) (then (return (i32.const 0xeab1a823))))
    (if (i32.eq (local.get $id) (i32.const 12)) (then (return (i32.const 0xa935754b))))
    (if (i32.eq (local.get $id) (i32.const 13)) (then (return (i32.const 0x67490794))))
    (if (i32.eq (local.get $id) (i32.const 14)) (then (return (i32.const 0x567cdfc7))))
    (if (i32.eq (local.get $id) (i32.const 15)) (then (return (i32.const 0x9b2b3507))))
    (if (i32.eq (local.get $id) (i32.const 16)) (then (return (i32.const 0xb8c87edf))))
    (if (i32.eq (local.get $id) (i32.const 17)) (then (return (i32.const 0x2c975ca7))))
    (if (i32.eq (local.get $id) (i32.const 18)) (then (return (i32.const 0xeea92a4b))))
    (if (i32.eq (local.get $id) (i32.const 22)) (then (return (i32.const 0x16e41878))))
    (if (i32.eq (local.get $id) (i32.const 23)) (then (return (i32.const 0x71836914))))
    (if (i32.eq (local.get $id) (i32.const 24)) (then (return (i32.const 0x36fdaaaa))))
    (if (i32.eq (local.get $id) (i32.const 25)) (then (return (i32.const 0x75859de3))))
    (if (i32.eq (local.get $id) (i32.const 26)) (then (return (i32.const 0x12d9a2a4))))
    (if (i32.eq (local.get $id) (i32.const 27)) (then (return (i32.const 0xb79e682f))))
    (if (i32.eq (local.get $id) (i32.const 28)) (then (return (i32.const 0x5cfd5e02))))
    (i32.const 0xfa2e0fd2))
  ;; Does body $id start at guest address $ga?
  (func $d_sig (param $ga i32) (param $id i32) (result i32)
    (local $h i32) (local $i i32) (local $n i32)
    (if (i32.ne (i32.and (call $gl32 (local.get $ga)) (select (i32.const 0xFF) (i32.const -1) (i32.eq (local.get $id) (i32.const 24))))
                (call $d_first (local.get $id)))
      (then (return (i32.const 0))))
    (local.set $n (call $d_len (local.get $id)))
    (local.set $h (i32.const 0x811c9dc5))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $i) (local.get $n)))
      (if (i32.eqz (call $d_masked (local.get $id) (local.get $i)))
        (then (local.set $h (i32.mul (i32.xor (local.get $h) (call $gl8 (i32.add (local.get $ga) (local.get $i))))
                                     (i32.const 0x01000193)))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $l)))
    (i32.eq (local.get $h) (call $d_fnv (local.get $id))))
  ;; The target of the rel32 at body offset $o.
  (func $d_rel (param $ga i32) (param $o i32) (result i32)
    (i32.add (i32.add (local.get $ga) (i32.add (local.get $o) (i32.const 4)))
             (call $gl32 (i32.add (local.get $ga) (local.get $o)))))
  ;; Which helper (1-9) starts at $eip, or 0. Asked once per block decode, and
  ;; by the uop compiler (07e) for each instruction it forms a region over: a
  ;; program exits to a helper entry rather than lowering its bytes. Every id
  ;; whose first dword matches is tried (3 and 6 share theirs).
  (func $dfold_at (param $eip i32) (result i32)
    (local $w i32) (local $id i32)
    (if (i32.or (global.get $code16) (i32.eqz (global.get $delphi_fold)))
      (then (return (i32.const 0))))
    (local.set $w (call $gl32 (local.get $eip)))
    ;; LStrCmp is an RTL helper, independent of the Game Maker mask.
    (if (i32.eq (local.get $w) (i32.const 0x89575653))
      (then (if (call $d_sig (local.get $eip) (i32.const 29)) (then (return (i32.const 29))))))
    ;; 30, the GM 8 runner's GML expression evaluator (10-helpers-gml-eval):
    ;; one build, at its own address ($gm_fold bit 7)
    (if (i32.and (i32.eq (local.get $eip) (global.get $GE_EVAL))
                 (i32.ne (i32.and (global.get $gm_fold) (i32.const 0x80)) (i32.const 0)))
      (then (if (call $ge_check (local.get $eip)) (then (return (i32.const 30))))))
    (local.set $id (i32.const 1))
    (loop $l
      ;; 19/20 start with mov eax,[abs32]: their opcode byte alone
      (if (i32.eq (select (i32.and (local.get $w) (i32.const 0xFF)) (local.get $w)
                          (i32.or (i32.lt_u (i32.sub (local.get $id) (i32.const 19)) (i32.const 2))
                                  (i32.eq (local.get $id) (i32.const 24))))
                  (call $d_first (local.get $id)))
        (then (if (call $gmf_wanted (local.get $id))
                (then (if (call $d_check (local.get $eip) (local.get $id)) (then (return (local.get $id))))))))
      (local.set $id (i32.add (local.get $id) (i32.const 1)))
      ;; 14, 17 and 18 are callees only
      (if (i32.eq (local.get $id) (i32.const 14)) (then (local.set $id (i32.const 15))))
      (if (i32.eq (local.get $id) (i32.const 17)) (then (local.set $id (i32.const 19))))
      (if (i32.eq (local.get $id) (i32.const 22)) (then (local.set $id (i32.const 24))))
      (br_if $l (i32.le_u (local.get $id) (i32.const 24))))
    (local.set $id (call $d2_at (local.get $eip) (local.get $w)))
    (if (local.get $id) (then (return (local.get $id))))
    ;; 40/41 the Studio runner's instance scans (10-helpers-gms-scan-fold)
    (local.set $id (i32.and (call $gms_at (local.get $eip) (local.get $w)) (i32.const 0xFF)))
    (if (local.get $id) (then (return (local.get $id))))
    ;; 38/39 _LStrArrayClr and the structurally parsed collision scans
    (i32.and (call $g7_at (local.get $eip) (local.get $w)) (i32.const 0xFF)))
  ;; Is helper id switched on? 1-9 by $delphi_fold alone; the GM ids by
  ;; their $gm_fold bit too (bit 0 the var scan, bit 1 the instance reads).
  (func $gmf_wanted (param $id i32) (result i32)
    (if (i32.lt_u (local.get $id) (i32.const 10)) (then (return (i32.const 1))))
    (if (i32.eq (local.get $id) (i32.const 10))
      (then (return (i32.and (global.get $gm_fold) (i32.const 1)))))
    ;; bit 3 the line scan, bit 4 the point scan
    (if (i32.eq (local.get $id) (i32.const 15))
      (then (return (i32.ne (i32.and (global.get $gm_fold) (i32.const 8)) (i32.const 0)))))
    (if (i32.eq (local.get $id) (i32.const 16))
      (then (return (i32.ne (i32.and (global.get $gm_fold) (i32.const 16)) (i32.const 0)))))
    ;; bit 6 the object-filter loop
    (if (i32.eq (local.get $id) (i32.const 24))
      (then (return (i32.ne (i32.and (global.get $gm_fold) (i32.const 0x40)) (i32.const 0)))))
    ;; bit 5 the collision-event pass
    (if (i32.ge_u (local.get $id) (i32.const 19))
      (then (return (i32.ne (i32.and (global.get $gm_fold) (i32.const 0x20)) (i32.const 0)))))
    (i32.ne (i32.and (global.get $gm_fold) (i32.const 2)) (i32.const 0)))
  ;; the instance reads' CALL DynArray-length rel32 offset
  (func $gmf_call_off (param $id i32) (result i32)
    (select (i32.const 0x17) (select (i32.const 0x14) (i32.const 0x11) (i32.eq (local.get $id) (i32.const 12)))
            (i32.eq (local.get $id) (i32.const 11))))
  ;; Body $id at $eip, and the callees whose semantics its native form includes.
  (func $d_check (param $eip i32) (param $id i32) (result i32)
    (local $fa i32)
    (if (i32.lt_u (i32.sub (local.get $id) (i32.const 19)) (i32.const 3))
      (then (return (call $d_cev_ok (local.get $eip) (local.get $id)))))
    (if (i32.eqz (call $d_sig (local.get $eip) (local.get $id))) (then (return (i32.const 0))))
    (if (i32.eq (local.get $id) (i32.const 24)) (then (return (call $d_ofl_ok (local.get $eip)))))
    (if (i32.eq (local.get $id) (i32.const 3))
      (then (local.set $fa (call $d_rel (local.get $eip) (i32.const 0x21)))
            (if (i32.eqz (call $d_sig (local.get $fa) (i32.const 4))) (then (return (i32.const 0))))
            (return (call $d_sig (call $d_rel (local.get $fa) (i32.const 0x4B)) (i32.const 1)))))
    (if (i32.eq (local.get $id) (i32.const 4))
      (then (return (call $d_sig (call $d_rel (local.get $eip) (i32.const 0x4B)) (i32.const 1)))))
    (if (i32.eq (local.get $id) (i32.const 5))
      (then (return (call $d_sig (call $d_rel (local.get $eip) (i32.const 0x71)) (i32.const 2)))))
    ;; _InitializeRecord calls _InitializeArray, which calls itself (+0x71)
    ;; and _InitializeRecord (+0x87): the pair is one native form
    (if (i32.eq (local.get $id) (i32.const 6))
      (then (return (call $d_ia_pair (call $d_rel (local.get $eip) (i32.const 0x21)) (local.get $eip)))))
    (if (i32.eq (local.get $id) (i32.const 7))
      (then
        (local.set $fa (call $d_rel (local.get $eip) (i32.const 0x87)))
        (if (i32.eqz (call $d_sig (local.get $fa) (i32.const 6))) (then (return (i32.const 0))))
        (return (call $d_ia_pair (local.get $eip) (local.get $fa)))))
    (if (i32.eq (local.get $id) (i32.const 8)) (then (return (call $d_move_table_ok (local.get $eip)))))
    (if (i32.ge_u (local.get $id) (i32.const 15)) (then (return (call $d_coll_ok (local.get $eip) (local.get $id)))))
    (if (i32.ge_u (local.get $id) (i32.const 11))
      (then (return (call $d_sig (call $d_rel (local.get $eip) (call $gmf_call_off (local.get $id))) (i32.const 14)))))
    (i32.const 1))
  ;; A collision scan's callees and fields: its four instance reads (the
  ;; hit's too) one id-11 body (with its DynArray length), its test the box
  ;; test 17 (line) or 18 (point), its four mov eax,[abs] one global.
  (func $d_coll_ok (param $eip i32) (param $id i32) (result i32)
    (local $rd i32) (local $o i32) (local $g i32)
    (local.set $o (select (i32.const 0x24) (i32.const 0x18) (i32.eq (local.get $id) (i32.const 15))))
    (local.set $rd (call $d_rel (local.get $eip) (i32.const 0x12)))
    (if (i32.ne (call $d_rel (local.get $eip) (i32.const 0x27)) (local.get $rd)) (then (return (i32.const 0))))
    (if (i32.ne (call $d_rel (local.get $eip) (i32.add (local.get $o) (i32.const 0x34))) (local.get $rd)) (then (return (i32.const 0))))
    (if (i32.ne (call $d_rel (local.get $eip) (i32.add (local.get $o) (i32.const 0x51))) (local.get $rd)) (then (return (i32.const 0))))
    (if (i32.eqz (call $d_check (local.get $rd) (i32.const 11))) (then (return (i32.const 0))))
    (if (i32.eqz (call $d_sig (call $d_rel (local.get $eip) (i32.add (local.get $o) (i32.const 0x3D)))
                              (i32.add (local.get $id) (i32.const 2))))
      (then (return (i32.const 0))))
    (local.set $g (call $gl32 (i32.add (local.get $eip) (i32.const 0x07))))
    (i32.and (i32.and (i32.eq (call $gl32 (i32.add (local.get $eip) (i32.const 0x1C))) (local.get $g))
                      (i32.eq (call $gl32 (i32.add (local.get $eip) (i32.add (local.get $o) (i32.const 0x29)))) (local.get $g)))
             (i32.eq (call $gl32 (i32.add (local.get $eip) (i32.add (local.get $o) (i32.const 0x46)))) (local.get $g))))
  ;; The object-filter loop's callees and fields: its three instance-list
  ;; reads (+0x0A +0x20 +0x3F) one id-28 body, its parent test (+0x2D) the
  ;; id-25 body calling itself (+0x2F), the table's exists (+0x1C, id 26) and
  ;; get (+0x28, id 27) on the same two absolutes, its three mov eax,[abs]
  ;; one global.
  (func $d_ofl_ok (param $eip i32) (result i32)
    (local $r i32) (local $c i32) (local $e i32) (local $g i32)
    (local.set $r (call $d_rel (local.get $eip) (i32.const 0x0A)))
    (if (i32.ne (call $d_rel (local.get $eip) (i32.const 0x20)) (local.get $r)) (then (return (i32.const 0))))
    (if (i32.ne (call $d_rel (local.get $eip) (i32.const 0x3F)) (local.get $r)) (then (return (i32.const 0))))
    (if (i32.eqz (call $d_sig (local.get $r) (i32.const 28))) (then (return (i32.const 0))))
    (local.set $c (call $d_rel (local.get $eip) (i32.const 0x2D)))
    (if (i32.eqz (call $d_sig (local.get $c) (i32.const 25))) (then (return (i32.const 0))))
    (if (i32.ne (call $d_rel (local.get $c) (i32.const 0x2F)) (local.get $c)) (then (return (i32.const 0))))
    (local.set $e (call $d_rel (local.get $c) (i32.const 0x1C)))
    (local.set $g (call $d_rel (local.get $c) (i32.const 0x28)))
    (if (i32.eqz (call $d_sig (local.get $e) (i32.const 26))) (then (return (i32.const 0))))
    (if (i32.eqz (call $d_sig (local.get $g) (i32.const 27))) (then (return (i32.const 0))))
    (if (i32.ne (call $gl32 (i32.add (local.get $e) (i32.const 0x06))) (call $gl32 (i32.add (local.get $g) (i32.const 0x08))))
      (then (return (i32.const 0))))
    (if (i32.ne (call $gl32 (i32.add (local.get $e) (i32.const 0x0E))) (call $gl32 (i32.add (local.get $g) (i32.const 0x10))))
      (then (return (i32.const 0))))
    (local.set $r (call $gl32 (i32.add (local.get $eip) (i32.const 0x01))))
    (i32.and (i32.eq (call $gl32 (i32.add (local.get $eip) (i32.const 0x17))) (local.get $r))
             (i32.eq (call $gl32 (i32.add (local.get $eip) (i32.const 0x36))) (local.get $r))))
  ;; The collision-event pass's loop heads, from the function's start: outer
  ;; +0x24, middle +0x6E, inner +0xAE (exit +0x260).
  (func $d_cev_off (param $id i32) (result i32)
    (select (i32.const 0x24) (select (i32.const 0x6E) (i32.const 0xAE) (i32.eq (local.get $id) (i32.const 20)))
            (i32.eq (local.get $id) (i32.const 19))))
  ;; Head $id at $eip: the bytes after its first absolute (19/20; dfold_at
  ;; matched the opcode), the whole function (23), its two 1-D reads (+0x55,
  ;; +0x9C) one id-13 body, its two 2-D reads (+0x7D, +0xCF) one id-12 body
  ;; (each with its DynArray length), its box test (+0xDC) the instance-pair
  ;; test 22, and its seven mov eax,[abs] two globals (pairs: +0x25 +0x37;
  ;; the instance table: +0x4A +0x6F +0x91 +0xC2).
  (func $d_cev_ok (param $eip i32) (param $id i32) (result i32)
    (local $b i32) (local $r i32) (local $g i32)
    (local.set $b (i32.sub (local.get $eip) (call $d_cev_off (local.get $id))))
    (if (i32.eq (local.get $id) (i32.const 19))
      (then (if (i32.ne (call $gl32 (i32.add (local.get $eip) (i32.const 5))) (i32.const 0x548b008b)) (then (return (i32.const 0))))))
    (if (i32.eq (local.get $id) (i32.const 20))
      (then (if (i32.ne (call $gl32 (i32.add (local.get $eip) (i32.const 5))) (i32.const 0x0c8b008b)) (then (return (i32.const 0))))))
    (if (i32.eqz (call $d_sig (local.get $b) (i32.const 23))) (then (return (i32.const 0))))
    (local.set $r (call $d_rel (local.get $b) (i32.const 0x55)))
    (if (i32.ne (call $d_rel (local.get $b) (i32.const 0x9C)) (local.get $r)) (then (return (i32.const 0))))
    (if (i32.eqz (call $d_check (local.get $r) (i32.const 13))) (then (return (i32.const 0))))
    (local.set $r (call $d_rel (local.get $b) (i32.const 0x7D)))
    (if (i32.ne (call $d_rel (local.get $b) (i32.const 0xCF)) (local.get $r)) (then (return (i32.const 0))))
    (if (i32.eqz (call $d_check (local.get $r) (i32.const 12))) (then (return (i32.const 0))))
    (if (i32.eqz (call $d_sig (call $d_rel (local.get $b) (i32.const 0xDC)) (i32.const 22))) (then (return (i32.const 0))))
    (if (i32.ne (call $gl32 (i32.add (local.get $b) (i32.const 0x25))) (call $gl32 (i32.add (local.get $b) (i32.const 0x37))))
      (then (return (i32.const 0))))
    (local.set $g (call $gl32 (i32.add (local.get $b) (i32.const 0x4A))))
    (i32.and (i32.and (i32.eq (call $gl32 (i32.add (local.get $b) (i32.const 0x6F))) (local.get $g))
                      (i32.eq (call $gl32 (i32.add (local.get $b) (i32.const 0x91))) (local.get $g)))
             (i32.eq (call $gl32 (i32.add (local.get $b) (i32.const 0xC2))) (local.get $g))))
  ;; _InitializeArray at $ia (signature) calling itself and _InitializeRecord
  ;; at $ir, which calls it back.
  (func $d_ia_pair (param $ia i32) (param $ir i32) (result i32)
    (if (i32.eqz (call $d_sig (local.get $ia) (i32.const 7))) (then (return (i32.const 0))))
    (i32.and (i32.eq (call $d_rel (local.get $ia) (i32.const 0x71)) (local.get $ia))
      (i32.and (i32.eq (call $d_rel (local.get $ia) (i32.const 0x87)) (local.get $ir))
               (i32.eq (call $d_rel (local.get $ir) (i32.const 0x21)) (local.get $ia)))))
  ;; The FILD/FISTP Move's absolute fields, left out of its hash: the jump
  ;; table's address (+0x11) is entry+0x58, and its nine entries (n = 0..8,
  ;; from entry+0x38) point at their handlers inside the body.
  (func $d_move_table_ok (param $a i32) (result i32)
    (if (i32.ne (call $gl32 (i32.add (local.get $a) (i32.const 0x11))) (i32.add (local.get $a) (i32.const 0x58)))
      (then (return (i32.const 0))))
    (i32.and
      (i32.and
        (i32.and (call $d_tab (local.get $a) (i32.const 0) (i32.const 0x35))
                 (call $d_tab (local.get $a) (i32.const 1) (i32.const 0xB6)))
        (i32.and (call $d_tab (local.get $a) (i32.const 2) (i32.const 0xBC))
                 (call $d_tab (local.get $a) (i32.const 3) (i32.const 0xC3))))
      (i32.and
        (i32.and (call $d_tab (local.get $a) (i32.const 4) (i32.const 0xD0))
                 (call $d_tab (local.get $a) (i32.const 5) (i32.const 0xD5)))
        (i32.and (i32.and (call $d_tab (local.get $a) (i32.const 6) (i32.const 0xE0))
                          (call $d_tab (local.get $a) (i32.const 7) (i32.const 0xED)))
                 (call $d_tab (local.get $a) (i32.const 8) (i32.const 0xF8))))))
  (func $d_tab (param $a i32) (param $i i32) (param $o i32) (result i32)
    (i32.eq (call $gl32 (i32.add (local.get $a) (i32.add (i32.const 0x38) (i32.shl (local.get $i) (i32.const 2)))))
            (i32.add (local.get $a) (local.get $o))))

  ;; ---- self-modifying code: the byte ranges a native form rests on ---------
  ;; Up to six groups per instance (the decoded-code cache is per instance,
  ;; 13-exports $init_thread): a range within $DFOLD_GAP of a group widens it,
  ;; so one System unit's helpers and their callees are one group. A write
  ;; into a group drops every page it spans -- the HLE blocks starting there
  ;; and the threaded code around them -- and forgets the group; the next
  ;; decode re-checks every signature and registers again. A group spans only
  ;; System unit and runner code, which no known program rewrites, so the
  ;; drop is the rare case and needs no finer index -- and a write into ANY
  ;; group drops them ALL: a native form's callees need not share its group
  ;; (a collision scan at 0x4E3000 rests on box tests and an instance read
  ;; at 0x4AC000.., that read on the System unit's DynArray length).
  (global $DFOLD_GAP i32 (i32.const 0x4000))
  (global $dfold_ng (mut i32) (i32.const 0))
  ;; Bumped each time a code write forgets the groups: a uop program's DFOLD
  ;; op (07d $uop_dfold) carries the epoch it was compiled under and declines
  ;; under any other, so a rewritten helper body never runs natively there.
  (global $dfold_epoch (mut i32) (i32.const 0))
  (global $dfold_lo0 (mut i32) (i32.const 0)) (global $dfold_hi0 (mut i32) (i32.const 0))
  (global $dfold_lo1 (mut i32) (i32.const 0)) (global $dfold_hi1 (mut i32) (i32.const 0))
  (global $dfold_lo2 (mut i32) (i32.const 0)) (global $dfold_hi2 (mut i32) (i32.const 0))
  (global $dfold_lo3 (mut i32) (i32.const 0)) (global $dfold_hi3 (mut i32) (i32.const 0))
  (global $dfold_lo4 (mut i32) (i32.const 0)) (global $dfold_hi4 (mut i32) (i32.const 0))
  (global $dfold_lo5 (mut i32) (i32.const 0)) (global $dfold_hi5 (mut i32) (i32.const 0))
  ;; the union of all groups: the one test a code write pays
  (global $dfold_umin (mut i32) (i32.const 0)) (global $dfold_umax (mut i32) (i32.const 0))
  (func $dfold_glo (param $k i32) (result i32)
    (select (global.get $dfold_lo0) (select (global.get $dfold_lo1) (select (global.get $dfold_lo2)
      (select (global.get $dfold_lo3) (select (global.get $dfold_lo4) (global.get $dfold_lo5) (i32.eq (local.get $k) (i32.const 4)))
        (i32.eq (local.get $k) (i32.const 3)))
      (i32.eq (local.get $k) (i32.const 2))) (i32.eq (local.get $k) (i32.const 1))) (i32.eqz (local.get $k))))
  (func $dfold_ghi (param $k i32) (result i32)
    (select (global.get $dfold_hi0) (select (global.get $dfold_hi1) (select (global.get $dfold_hi2)
      (select (global.get $dfold_hi3) (select (global.get $dfold_hi4) (global.get $dfold_hi5) (i32.eq (local.get $k) (i32.const 4)))
        (i32.eq (local.get $k) (i32.const 3)))
      (i32.eq (local.get $k) (i32.const 2))) (i32.eq (local.get $k) (i32.const 1))) (i32.eqz (local.get $k))))
  (func $dfold_gset (param $k i32) (param $lo i32) (param $hi i32)
    (if (i32.eqz (local.get $k)) (then (global.set $dfold_lo0 (local.get $lo)) (global.set $dfold_hi0 (local.get $hi))))
    (if (i32.eq (local.get $k) (i32.const 1)) (then (global.set $dfold_lo1 (local.get $lo)) (global.set $dfold_hi1 (local.get $hi))))
    (if (i32.eq (local.get $k) (i32.const 2)) (then (global.set $dfold_lo2 (local.get $lo)) (global.set $dfold_hi2 (local.get $hi))))
    (if (i32.eq (local.get $k) (i32.const 3)) (then (global.set $dfold_lo3 (local.get $lo)) (global.set $dfold_hi3 (local.get $hi))))
    (if (i32.eq (local.get $k) (i32.const 4)) (then (global.set $dfold_lo4 (local.get $lo)) (global.set $dfold_hi4 (local.get $hi))))
    (if (i32.eq (local.get $k) (i32.const 5)) (then (global.set $dfold_lo5 (local.get $lo)) (global.set $dfold_hi5 (local.get $hi)))))
  (func $dfold_union
    (local $k i32) (local $lo i32) (local $hi i32)
    (local.set $lo (i32.const -1))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $k) (global.get $dfold_ng)))
      (if (i32.lt_u (call $dfold_glo (local.get $k)) (local.get $lo)) (then (local.set $lo (call $dfold_glo (local.get $k)))))
      (if (i32.gt_u (call $dfold_ghi (local.get $k)) (local.get $hi)) (then (local.set $hi (call $dfold_ghi (local.get $k)))))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br $l)))
    (global.set $dfold_umin (local.get $lo))
    (global.set $dfold_umax (local.get $hi)))
  ;; Register [lo, hi); 0 = no room (the caller declines the fold). The pages
  ;; are marked as code so a store to them reaches $invalidate_code_range.
  (func $dfold_reg (param $lo i32) (param $hi i32) (result i32)
    (local $k i32) (local $p i32) (local $glo i32) (local $ghi i32)
    (local.set $p (i32.and (local.get $lo) (i32.const 0xFFFFF000)))
    (block $md (loop $ml
      (br_if $md (i32.ge_u (local.get $p) (local.get $hi)))
      (call $code_page_mark (local.get $p))
      (local.set $p (i32.add (local.get $p) (i32.const 0x1000)))
      (br_if $md (i32.eqz (local.get $p)))
      (br $ml)))
    (block $new (loop $l
      (br_if $new (i32.ge_u (local.get $k) (global.get $dfold_ng)))
      (local.set $glo (call $dfold_glo (local.get $k)))
      (local.set $ghi (call $dfold_ghi (local.get $k)))
      (if (i32.and (i32.lt_u (local.get $lo) (i32.add (local.get $ghi) (global.get $DFOLD_GAP)))
                   (i32.gt_u (i32.add (local.get $hi) (global.get $DFOLD_GAP)) (local.get $glo)))
        (then
          (call $dfold_gset (local.get $k)
            (select (local.get $lo) (local.get $glo) (i32.lt_u (local.get $lo) (local.get $glo)))
            (select (local.get $hi) (local.get $ghi) (i32.gt_u (local.get $hi) (local.get $ghi))))
          (call $dfold_union)
          (return (i32.const 1))))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br $l)))
    (if (i32.ge_u (global.get $dfold_ng) (i32.const 6)) (then (return (i32.const 0))))
    (call $dfold_gset (global.get $dfold_ng) (local.get $lo) (local.get $hi))
    (global.set $dfold_ng (i32.add (global.get $dfold_ng) (i32.const 1)))
    (call $dfold_union)
    (i32.const 1))
  ;; A body and every callee its native form includes.
  (func $dfold_reg_tree (param $ga i32) (param $id i32) (result i32)
    (local $b i32)
    (if (i32.eq (local.get $id) (i32.const 29)) (then (return (call $dfold_reg_one (local.get $ga) (local.get $id)))))
    (if (i32.eq (local.get $id) (i32.const 30)) (then (return (call $ge_reg))))
    ;; a collision-event head: the whole function, its two reads (with
    ;; their DynArray length) and its box test
    (if (i32.lt_u (i32.sub (local.get $id) (i32.const 19)) (i32.const 3))
      (then
        (local.set $b (i32.sub (local.get $ga) (call $d_cev_off (local.get $id))))
        (if (i32.eqz (call $dfold_reg_one (local.get $b) (i32.const 23))) (then (return (i32.const 0))))
        (if (i32.eqz (call $dfold_reg_tree (call $d_rel (local.get $b) (i32.const 0x55)) (i32.const 13))) (then (return (i32.const 0))))
        (if (i32.eqz (call $dfold_reg_tree (call $d_rel (local.get $b) (i32.const 0x7D)) (i32.const 12))) (then (return (i32.const 0))))
        (return (call $dfold_reg_one (call $d_rel (local.get $b) (i32.const 0xDC)) (i32.const 22)))))
    (if (i32.eqz (call $dfold_reg (local.get $ga) (i32.add (local.get $ga) (call $d_len (local.get $id)))))
      (then (return (i32.const 0))))
    ;; the object-filter loop: its list read, parent test, exists and get
    (if (i32.eq (local.get $id) (i32.const 24))
      (then
        (local.set $b (call $d_rel (local.get $ga) (i32.const 0x2D)))
        (if (i32.eqz (call $dfold_reg_one (call $d_rel (local.get $ga) (i32.const 0x0A)) (i32.const 28))) (then (return (i32.const 0))))
        (if (i32.eqz (call $dfold_reg_one (local.get $b) (i32.const 25))) (then (return (i32.const 0))))
        (if (i32.eqz (call $dfold_reg_one (call $d_rel (local.get $b) (i32.const 0x1C)) (i32.const 26))) (then (return (i32.const 0))))
        (return (call $dfold_reg_one (call $d_rel (local.get $b) (i32.const 0x28)) (i32.const 27)))))
    (if (i32.eq (local.get $id) (i32.const 3))
      (then (return (call $dfold_reg_tree (call $d_rel (local.get $ga) (i32.const 0x21)) (i32.const 4)))))
    (if (i32.eq (local.get $id) (i32.const 4))
      (then (return (call $dfold_reg_tree (call $d_rel (local.get $ga) (i32.const 0x4B)) (i32.const 1)))))
    (if (i32.eq (local.get $id) (i32.const 5))
      (then (return (call $dfold_reg_tree (call $d_rel (local.get $ga) (i32.const 0x71)) (i32.const 2)))))
    ;; the Init pair: each registers the other (not recursively)
    (if (i32.eq (local.get $id) (i32.const 6))
      (then (return (call $dfold_reg_one (call $d_rel (local.get $ga) (i32.const 0x21)) (i32.const 7)))))
    (if (i32.eq (local.get $id) (i32.const 7))
      (then (return (call $dfold_reg_one (call $d_rel (local.get $ga) (i32.const 0x87)) (i32.const 6)))))
    ;; a collision scan: its instance read (and that one's callee) and its
    ;; box test
    (if (i32.ge_u (local.get $id) (i32.const 15))
      (then
        (if (i32.eqz (call $dfold_reg_tree (call $d_rel (local.get $ga) (i32.const 0x12)) (i32.const 11)))
          (then (return (i32.const 0))))
        (return (call $dfold_reg_one
          (call $d_rel (local.get $ga) (select (i32.const 0x61) (i32.const 0x55) (i32.eq (local.get $id) (i32.const 15))))
          (i32.add (local.get $id) (i32.const 2))))))
    (if (i32.ge_u (local.get $id) (i32.const 11))
      (then (return (call $dfold_reg_one (call $d_rel (local.get $ga) (call $gmf_call_off (local.get $id))) (i32.const 14)))))
    (i32.const 1))
  (func $dfold_reg_one (param $ga i32) (param $id i32) (result i32)
    (call $dfold_reg (local.get $ga) (i32.add (local.get $ga) (call $d_len (local.get $id)))))
  ;; From 04-cache $invalidate_code_range: a guest write of [ga, ga+len) that
  ;; reached code. Counts a hit in $cache_inval_hits like a retirement, so the
  ;; caller's store-continuation check sees it.
  (func $dfold_code_write (param $ga i32) (param $len i32)
    (local $end i32) (local $k i32) (local $p i32) (local $hi i32)
    (if (i32.eqz (global.get $dfold_ng)) (then (return)))
    (local.set $end (i32.add (local.get $ga) (local.get $len)))
    (if (i32.or (i32.ge_u (local.get $ga) (global.get $dfold_umax))
                (i32.le_u (local.get $end) (global.get $dfold_umin)))
      (then (return)))
    ;; does the write hit a group?
    (block $hit
      (block $d (loop $l
        (br_if $d (i32.ge_u (local.get $k) (global.get $dfold_ng)))
        (br_if $hit (i32.and (i32.lt_u (local.get $ga) (call $dfold_ghi (local.get $k)))
                             (i32.gt_u (local.get $end) (call $dfold_glo (local.get $k)))))
        (local.set $k (i32.add (local.get $k) (i32.const 1)))
        (br $l)))
      (return))
    ;; drop every group's pages, and forget them all
    (local.set $k (i32.const 0))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $k) (global.get $dfold_ng)))
      (local.set $p (i32.and (call $dfold_glo (local.get $k)) (i32.const 0xFFFFF000)))
      (local.set $hi (call $dfold_ghi (local.get $k)))
      (block $pd (loop $pl
        (br_if $pd (i32.ge_u (local.get $p) (local.get $hi)))
        (call $page_dir_drop (local.get $p))
        (local.set $p (i32.add (local.get $p) (i32.const 0x1000)))
        (br_if $pd (i32.eqz (local.get $p)))
        (br $pl)))
      (global.set $dfold_smc_drops (i32.add (global.get $dfold_smc_drops) (i32.const 1)))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br $l)))
    (global.set $cache_inval_hits (i32.add (global.get $cache_inval_hits) (i32.const 1)))
    (global.set $dfold_epoch (i32.add (global.get $dfold_epoch) (i32.const 1)))
    (global.set $dfold_ng (i32.const 0))
    (call $dfold_union))

  ;; From 07-decoder $decode_block: emit the HLE block for a helper entry, or
  ;; 0 to decode normally. On 1, $dfold_cover_end is the cover's end.
  (func $dfold_emit (param $eip i32) (result i32)
    (local $id i32) (local $op i32)
    (local.set $op (call $dfold_op (local.get $eip)))
    (if (i32.eqz (local.get $op)) (then (return (i32.const 0))))
    (local.set $id (i32.and (local.get $op) (i32.const 0xFF)))
    (call $te (i32.const 395) (local.get $op))
    (call $te_raw (local.get $eip))
    ;; the var scan is a loop inside its function, not a helper: no RET, its
    ;; handler always leaves through $branch_end
    ;; (_LStrArrayClr entered at its start, op 38, ends in its RET too)
    (if (i32.or (i32.or (i32.or (i32.eq (local.get $id) (i32.const 29)) (i32.eq (local.get $id) (i32.const 30)))
                        (i32.eq (local.get $op) (i32.const 38)))
                 (i32.and (i32.ne (local.get $id) (i32.const 10)) (i32.lt_u (local.get $id) (i32.const 15))))
      (then (call $te (i32.const 41) (i32.const 0))))
    (global.set $dfold_cover_end (i32.add (local.get $eip)
      (if (result i32) (i32.ge_u (local.get $id) (i32.const 38))
        (then (call $g7_k (local.get $op) (local.get $eip)))
        (else (call $d_k (local.get $id))))))
    (i32.const 1))
  ;; The op word 395 carries for a helper entry at $eip (id | form bits), its
  ;; whole range tree registered; 0 when there is none (or no room). Also
  ;; 07e's, for a program's DFOLD service op (07d $uop_dfold).
  (func $dfold_op (param $eip i32) (result i32)
    (local $id i32) (local $op i32) (local $mv i32)
    (local.set $id (call $dfold_at (local.get $eip)))
    (if (i32.eqz (local.get $id)) (then (return (i32.const 0))))
    (if (i32.gt_u (local.get $id) (i32.const 39)) (then (return (call $gms_op (local.get $eip)))))
    (if (i32.gt_u (local.get $id) (i32.const 37)) (then (return (call $g7_op (local.get $eip)))))
    (if (i32.gt_u (local.get $id) (i32.const 30)) (then (return (call $d2_op (local.get $eip) (local.get $id)))))
    (if (i32.eqz (call $dfold_reg_tree (local.get $eip) (local.get $id))) (then (return (i32.const 0))))
    (local.set $op (local.get $id))
    ;; _CopyRecord's leading Move: which form it is (bit 8 FILD, bit 9 REP),
    ;; whole body checked and registered, or neither (bytes before the
    ;; field then fall back)
    (if (i32.eq (local.get $id) (i32.const 5))
      (then
        (local.set $mv (call $d_rel (local.get $eip) (i32.const 0x28)))
        (if (call $d_check (local.get $mv) (i32.const 8))
          (then (if (call $dfold_reg_one (local.get $mv) (i32.const 8))
                  (then (local.set $op (i32.or (local.get $op) (i32.const 0x100)))))))
        (if (call $d_check (local.get $mv) (i32.const 9))
          (then (if (call $dfold_reg_one (local.get $mv) (i32.const 9))
                  (then (local.set $op (i32.or (local.get $op) (i32.const 0x200)))))))
        ;; bit 11: the trailing `call Move` (+0x110) calls that same checked
        ;; Move, so a tail after the field runs natively too
        (if (i32.and (i32.ne (i32.and (local.get $op) (i32.const 0x300)) (i32.const 0))
                     (i32.eq (call $d_rel (local.get $eip) (i32.const 0x111)) (local.get $mv)))
          (then (local.set $op (i32.or (local.get $op) (i32.const 0x800)))))))
    ;; _FinalizeArray over records (bit 10, $gm_fold bit 2): its record loop
    ;; calls _FinalizeRecord (+0xB0), which must be the System unit's and
    ;; call this _FinalizeArray back (+0x21) -- the per-element native form
    ;; is that pair's
    (if (i32.and (i32.eq (local.get $id) (i32.const 4))
                 (i32.ne (i32.and (global.get $gm_fold) (i32.const 4)) (i32.const 0)))
      (then
        (local.set $mv (call $d_rel (local.get $eip) (i32.const 0xB0)))
        (if (call $d_sig (local.get $mv) (i32.const 3))
          (then (if (i32.eq (call $d_rel (local.get $mv) (i32.const 0x21)) (local.get $eip))
                  (then (if (call $dfold_reg_one (local.get $mv) (i32.const 3))
                          (then (local.set $op (i32.or (local.get $op) (i32.const 0x400)))))))))))
    (local.get $op))

  ;; ---- atomic refcount / slot primitives -----------------------------------
  ;; A word a native atomic RMW may use: aligned, not in the shared heap.
  (func $d_rc_ok (param $a i32) (result i32)
    (i32.and (i32.eqz (i32.and (local.get $a) (i32.const 3)))
             (i32.eqz (call $shared_heap_address (local.get $a)))))
  ;; s's refcount, 0 for nil
  (func $d_rc (param $s i32) (result i32)
    (if (result i32) (local.get $s)
      (then (call $gl32 (i32.sub (local.get $s) (i32.const 8))))
      (else (i32.const 0))))
  (func $d_cas (param $ga i32) (param $expect i32) (param $new i32) (result i32)
    (if (i32.ne (i32.atomic.rmw.cmpxchg (call $g2w (local.get $ga)) (local.get $expect) (local.get $new))
                (local.get $expect))
      (then (global.set $dfold_cas_lost (i32.add (global.get $dfold_cas_lost) (i32.const 1)))
            (return (i32.const 0))))
    (call $invalidate_code_write (local.get $ga) (i32.const 4))
    (i32.const 1))
  (func $d_add (param $ga i32) (param $delta i32) (result i32)
    (local $old i32)
    (local.set $old (i32.atomic.rmw.add (call $g2w (local.get $ga)) (local.get $delta)))
    (call $invalidate_code_write (local.get $ga) (i32.const 4))
    (local.get $old))
  ;; Can a release of s (refcount rc as the call will see it) finish without
  ;; freeing? 0 = hand the call back.
  (func $d_rel_ok (param $s i32) (param $rc i32) (result i32)
    (if (i32.eqz (local.get $s)) (then (return (i32.const 1))))
    (if (i32.lt_s (i32.sub (local.get $rc) (i32.const 1)) (i32.const 0)) (then (return (i32.const 1))))
    (if (i32.eq (local.get $rc) (i32.const 1)) (then (return (i32.const 0))))
    (call $d_rc_ok (i32.sub (local.get $s) (i32.const 8))))
  ;; Is s a string this call would free (refcount exactly 1, a word a native
  ;; atomic RMW may use)? The partial paths run up to the free.
  (func $d_last (param $s i32) (result i32)
    (if (i32.eqz (local.get $s)) (then (return (i32.const 0))))
    (if (i32.ne (call $gl32 (i32.sub (local.get $s) (i32.const 8))) (i32.const 1)) (then (return (i32.const 0))))
    (call $d_rc_ok (i32.sub (local.get $s) (i32.const 8))))
  ;; Take the release of s (refcount rc, d_rel_ok said yes) before anything
  ;; irreversible: nil and literals need nothing, else a CAS rc -> rc-1.
  (func $d_claim (param $s i32) (param $rc i32) (result i32)
    (if (i32.eqz (local.get $s)) (then (return (i32.const 1))))
    (if (i32.lt_s (i32.sub (local.get $rc) (i32.const 1)) (i32.const 0)) (then (return (i32.const 1))))
    (call $d_cas (i32.sub (local.get $s) (i32.const 8)) (local.get $rc) (i32.sub (local.get $rc) (i32.const 1))))
  (func $d_unclaim (param $s i32) (param $rc i32)
    (if (i32.and (i32.ne (local.get $s) (i32.const 0))
                 (i32.ge_s (i32.sub (local.get $rc) (i32.const 1)) (i32.const 0)))
      (then (drop (call $d_add (i32.sub (local.get $s) (i32.const 8)) (i32.const 1))))))
  ;; The register/flag tail of a claimed release (s != 0): `mov ecx,[edx-8];
  ;; dec ecx; jl` then, for a counted string, `lock dec [edx-8]` -- both leave
  ;; the flags of rc-1.
  ;; DEC keeps CF, which is the body's earlier TEST EDX,EDX's: 0, whatever
  ;; the caller's CF was (the lazy DEC reads CF when it is recorded).
  (func $d_released (param $rc i32)
    (i32.store offset=4 (global.get $reg_base) (i32.sub (local.get $rc) (i32.const 1)))
    (call $set_flags_logic (i32.const 0))
    (call $set_flags_dec (local.get $rc) (i32.sub (local.get $rc) (i32.const 1)))
    (global.set $flag_sign_shift (i32.const 31)))
  ;; _LStrClr on [p] = s (refcount rc), its release already claimed.
  (func $d_clr_claimed (param $p i32) (param $s i32) (param $rc i32)
    (i32.store offset=8 (global.get $reg_base) (local.get $s))
    (if (i32.eqz (local.get $s))
      (then (call $set_flags_logic (i32.const 0)) (global.set $flag_sign_shift (i32.const 31)) (return)))
    (call $gs32 (local.get $p) (i32.const 0))
    (call $d_released (local.get $rc)))
  ;; _LStrAsg([p] = d, s): rd is d's refcount the decision was made on, s is
  ;; not a literal, p and every counted refcount word passed $d_rc_ok and the
  ;; release passed $d_rel_ok. 1 = done (ECX/EDX/flags as the body leaves
  ;; them); 0 = nothing changed, fall back.
  (func $d_asg_commit (param $p i32) (param $d i32) (param $s i32) (param $rd i32) (result i32)
    (local $old_s i32)
    (if (i32.eq (local.get $d) (local.get $s))
      (then
        ;; the slot keeps its string; the INC and DEC cancel
        (if (i32.eqz (call $d_cas (local.get $p) (local.get $d) (local.get $d))) (then (return (i32.const 0))))
        (i32.store offset=8 (global.get $reg_base) (local.get $d))
        (if (i32.eqz (local.get $s))
          (then (call $set_flags_logic (i32.const 0)) (global.set $flag_sign_shift (i32.const 31))
                (return (i32.const 1))))
        (call $d_released (i32.add (local.get $rd) (i32.const 1)))
        (return (i32.const 1))))
    (if (i32.eqz (call $d_claim (local.get $d) (local.get $rd))) (then (return (i32.const 0))))
    (if (local.get $s)
      (then (local.set $old_s (call $d_add (i32.sub (local.get $s) (i32.const 8)) (i32.const 1)))))
    (if (i32.eqz (call $d_cas (local.get $p) (local.get $d) (local.get $s)))
      (then
        (call $d_unclaim (local.get $d) (local.get $rd))
        (if (local.get $s) (then (drop (call $d_add (i32.sub (local.get $s) (i32.const 8)) (i32.const -1)))))
        (return (i32.const 0))))
    (if (local.get $s)
      (then (i32.store offset=4 (global.get $reg_base) (i32.add (local.get $old_s) (i32.const 1)))))
    (i32.store offset=8 (global.get $reg_base) (local.get $d))
    (if (i32.eqz (local.get $d))
      (then (call $set_flags_logic (i32.const 0)) (global.set $flag_sign_shift (i32.const 31))
            (return (i32.const 1))))
    (call $d_released (local.get $rd))
    (i32.const 1))
  ;; System.Move: memmove, byte-exact.
  (func $d_move (param $dst i32) (param $src i32) (param $n i32)
    (local $i i32)
    (if (i32.or (i32.le_s (local.get $n) (i32.const 0)) (i32.eq (local.get $dst) (local.get $src))) (then (return)))
    (if (i32.or (i32.lt_u (local.get $dst) (local.get $src))
                (i32.ge_u (local.get $dst) (i32.add (local.get $src) (local.get $n))))
      (then
        (block $d (loop $l
          (br_if $d (i32.gt_u (i32.add (local.get $i) (i32.const 4)) (local.get $n)))
          (call $gs32 (i32.add (local.get $dst) (local.get $i)) (call $gl32 (i32.add (local.get $src) (local.get $i))))
          (local.set $i (i32.add (local.get $i) (i32.const 4)))
          (br $l)))
        (block $d2 (loop $l2
          (br_if $d2 (i32.ge_u (local.get $i) (local.get $n)))
          (call $gs8 (i32.add (local.get $dst) (local.get $i)) (call $gl8 (i32.add (local.get $src) (local.get $i))))
          (local.set $i (i32.add (local.get $i) (i32.const 1)))
          (br $l2)))
        (return)))
    (local.set $i (local.get $n))
    (block $d3 (loop $l3
      (br_if $d3 (i32.eqz (local.get $i)))
      (local.set $i (i32.sub (local.get $i) (i32.const 1)))
      (call $gs8 (i32.add (local.get $dst) (local.get $i)) (call $gl8 (i32.add (local.get $src) (local.get $i))))
      (br $l3))))

  (func $dfold_tick (param $id i32) (param $fb i32)
    (if (local.get $fb)
      (then
        (global.set $dfold_fallback (i32.add (global.get $dfold_fallback) (i32.const 1)))
        (if (i32.eq (local.get $id) (i32.const 1)) (then (global.set $dfold_f1 (i32.add (global.get $dfold_f1) (i32.const 1)))))
        (if (i32.eq (local.get $id) (i32.const 2)) (then (global.set $dfold_f2 (i32.add (global.get $dfold_f2) (i32.const 1)))))
        (if (i32.eq (local.get $id) (i32.const 3)) (then (global.set $dfold_f3 (i32.add (global.get $dfold_f3) (i32.const 1)))))
        (if (i32.eq (local.get $id) (i32.const 4)) (then (global.set $dfold_f4 (i32.add (global.get $dfold_f4) (i32.const 1)))))
        (if (i32.eq (local.get $id) (i32.const 5)) (then (global.set $dfold_f5 (i32.add (global.get $dfold_f5) (i32.const 1)))))
        (if (i32.eq (local.get $id) (i32.const 6)) (then (global.set $dfold_f6 (i32.add (global.get $dfold_f6) (i32.const 1)))))
        (if (i32.eq (local.get $id) (i32.const 7)) (then (global.set $dfold_f7 (i32.add (global.get $dfold_f7) (i32.const 1)))))
        (if (i32.eq (local.get $id) (i32.const 8)) (then (global.set $dfold_f8 (i32.add (global.get $dfold_f8) (i32.const 1)))))
        (if (i32.eq (local.get $id) (i32.const 9)) (then (global.set $dfold_f9 (i32.add (global.get $dfold_f9) (i32.const 1)))))
        (if (i32.eq (local.get $id) (i32.const 10)) (then (global.set $gmf_f10 (i32.add (global.get $gmf_f10) (i32.const 1)))))
        (if (i32.eq (local.get $id) (i32.const 11)) (then (global.set $gmf_f11 (i32.add (global.get $gmf_f11) (i32.const 1)))))
        (if (i32.eq (local.get $id) (i32.const 12)) (then (global.set $gmf_f12 (i32.add (global.get $gmf_f12) (i32.const 1)))))
        (if (i32.eq (local.get $id) (i32.const 13)) (then (global.set $gmf_f13 (i32.add (global.get $gmf_f13) (i32.const 1)))))
        (if (i32.eq (local.get $id) (i32.const 15)) (then (global.set $gmf_f15 (i32.add (global.get $gmf_f15) (i32.const 1)))))
        (if (i32.eq (local.get $id) (i32.const 16)) (then (global.set $gmf_f16 (i32.add (global.get $gmf_f16) (i32.const 1)))))
        (if (i32.eq (local.get $id) (i32.const 19)) (then (global.set $gmf_f19 (i32.add (global.get $gmf_f19) (i32.const 1)))))
        (if (i32.eq (local.get $id) (i32.const 20)) (then (global.set $gmf_f20 (i32.add (global.get $gmf_f20) (i32.const 1)))))
        (if (i32.eq (local.get $id) (i32.const 21)) (then (global.set $gmf_f21 (i32.add (global.get $gmf_f21) (i32.const 1)))))
        (if (i32.eq (local.get $id) (i32.const 38)) (then (global.set $g7_af (i32.add (global.get $g7_af) (i32.const 1)))))
        (if (i32.eq (local.get $id) (i32.const 39)) (then (global.set $g7_sf (i32.add (global.get $g7_sf) (i32.const 1)))))
        (if (i32.eq (local.get $id) (i32.const 24)) (then (global.set $gmf_f24 (i32.add (global.get $gmf_f24) (i32.const 1)))))
        (if (i32.eq (local.get $id) (i32.const 29)) (then (global.set $dfold_f29 (i32.add (global.get $dfold_f29) (i32.const 1)))))
        (return)))
    (if (i32.eq (local.get $id) (i32.const 29)) (then (global.set $dfold_n29 (i32.add (global.get $dfold_n29) (i32.const 1)))))
    (global.set $dfold_native (i32.add (global.get $dfold_native) (i32.const 1)))
    (if (i32.eq (local.get $id) (i32.const 1)) (then (global.set $dfold_n1 (i32.add (global.get $dfold_n1) (i32.const 1)))))
    (if (i32.eq (local.get $id) (i32.const 2)) (then (global.set $dfold_n2 (i32.add (global.get $dfold_n2) (i32.const 1)))))
    (if (i32.eq (local.get $id) (i32.const 3)) (then (global.set $dfold_n3 (i32.add (global.get $dfold_n3) (i32.const 1)))))
    (if (i32.eq (local.get $id) (i32.const 4)) (then (global.set $dfold_n4 (i32.add (global.get $dfold_n4) (i32.const 1)))))
    (if (i32.eq (local.get $id) (i32.const 5)) (then (global.set $dfold_n5 (i32.add (global.get $dfold_n5) (i32.const 1)))))
    (if (i32.eq (local.get $id) (i32.const 6)) (then (global.set $dfold_n6 (i32.add (global.get $dfold_n6) (i32.const 1)))))
    (if (i32.eq (local.get $id) (i32.const 7)) (then (global.set $dfold_n7 (i32.add (global.get $dfold_n7) (i32.const 1)))))
    (if (i32.eq (local.get $id) (i32.const 8)) (then (global.set $dfold_n8 (i32.add (global.get $dfold_n8) (i32.const 1)))))
    (if (i32.eq (local.get $id) (i32.const 9)) (then (global.set $dfold_n9 (i32.add (global.get $dfold_n9) (i32.const 1)))))
    (if (i32.eq (local.get $id) (i32.const 10)) (then (global.set $gmf_n10 (i32.add (global.get $gmf_n10) (i32.const 1)))))
    (if (i32.eq (local.get $id) (i32.const 11)) (then (global.set $gmf_n11 (i32.add (global.get $gmf_n11) (i32.const 1)))))
    (if (i32.eq (local.get $id) (i32.const 12)) (then (global.set $gmf_n12 (i32.add (global.get $gmf_n12) (i32.const 1)))))
    (if (i32.eq (local.get $id) (i32.const 13)) (then (global.set $gmf_n13 (i32.add (global.get $gmf_n13) (i32.const 1)))))
    (if (i32.eq (local.get $id) (i32.const 15)) (then (global.set $gmf_n15 (i32.add (global.get $gmf_n15) (i32.const 1)))))
    (if (i32.eq (local.get $id) (i32.const 16)) (then (global.set $gmf_n16 (i32.add (global.get $gmf_n16) (i32.const 1)))))
    (if (i32.eq (local.get $id) (i32.const 19)) (then (global.set $gmf_n19 (i32.add (global.get $gmf_n19) (i32.const 1)))))
    (if (i32.eq (local.get $id) (i32.const 20)) (then (global.set $gmf_n20 (i32.add (global.get $gmf_n20) (i32.const 1)))))
    (if (i32.eq (local.get $id) (i32.const 21)) (then (global.set $gmf_n21 (i32.add (global.get $gmf_n21) (i32.const 1)))))
    (if (i32.eq (local.get $id) (i32.const 24)) (then (global.set $gmf_n24 (i32.add (global.get $gmf_n24) (i32.const 1))))))
  (func $dfold_partial_tick
    (global.set $dfold_partial (i32.add (global.get $dfold_partial) (i32.const 1))))

  ;; One managed field of a record typeinfo: 0 unless the record has exactly
  ;; one field and it is an AnsiString; else its offset + 1.
  (func $d_one_str_field (param $ti i32) (result i32)
    (local $fp i32)
    (local.set $fp (i32.add (local.get $ti) (i32.add (call $gl8 (i32.add (local.get $ti) (i32.const 1))) (i32.const 0xA))))
    (if (i32.ne (call $gl32 (i32.sub (local.get $fp) (i32.const 4))) (i32.const 1)) (then (return (i32.const 0))))
    (if (i32.ne (call $gl8 (call $gl32 (call $gl32 (local.get $fp)))) (i32.const 0xA)) (then (return (i32.const 0))))
    (i32.add (call $gl32 (i32.add (local.get $fp) (i32.const 4))) (i32.const 1)))
  (func $d_push (param $v i32)
    (local $esp i32)
    (local.set $esp (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (local.get $esp) (local.get $v))
    (i32.store offset=16 (global.get $reg_base) (local.get $esp)))

  ;; ---- the branch clock ----------------------------------------------------
  ;; Under --branch-clock a batch is a count of executed x86 branches (every
  ;; Jcc, JMP, CALL, RET), so a helper run natively must charge what its body
  ;; would have, or the guest clock -- every timer, every input batch -- moves.
  ;; Counts below are block ends BEFORE the body's final RET (the RET op the
  ;; HLE block ends in charges itself), read off the System unit's code (see
  ;; docs/re-notes/spelunky-classic.md) and checked per case against the
  ;; threaded body by test/test-delphi-fold.js. LOCK RMWs are not block ends.
  ;;   _LStrClr: nil 1 (jz), literal 2 (jz jl), counted 3 (jz jl jnz)
  (func $d_clr_pre (param $s i32) (param $rc i32) (result i32)
    (if (i32.eqz (local.get $s)) (then (return (i32.const 1))))
    (select (i32.const 2) (i32.const 3) (i32.lt_s (i32.sub (local.get $rc) (i32.const 1)) (i32.const 0))))
  ;;   _LStrAsg: the add half (nil: jz; else jz jg) plus a release of the old
  ;;   string at its refcount after the add (an _LStrClr count)
  (func $d_asg_pre (param $d i32) (param $s i32) (param $rd i32) (result i32)
    (local $rc i32)
    (if (i32.eqz (local.get $d)) (then (return (i32.add (select (i32.const 2) (i32.const 1) (i32.ne (local.get $s) (i32.const 0))) (i32.const 1)))))
    (local.set $rc (i32.add (local.get $rd)
      (i32.and (i32.eq (local.get $d) (local.get $s)) (i32.ne (local.get $s) (i32.const 0)))))
    (i32.add (select (i32.const 2) (i32.const 1) (i32.ne (local.get $s) (i32.const 0)))
      (select (i32.const 2) (i32.const 3) (i32.lt_s (i32.sub (local.get $rc) (i32.const 1)) (i32.const 0)))))
  ;;   System.Move(src, dst, n), form 8 (FILD/FISTP, jump table) or 9 (REP
  ;;   MOVSD), or -1 for a call the native form does not take. Shared by the
  ;;   Move fold and _CopyRecord's leading Move, so the two cannot disagree.
  ;;   Form 8: src = dst 1 (jz); n < 0 3 (jz ja jle); 0..8 4 (jz ja jg, the
  ;;   table JMP); 9..16 4 (jz ja jg jle); 17..32 5 (+jle); n > 32: jz ja jle
  ;;   ja (src > dst) or +jbe, then one jl/jg per 8-byte step of the forward
  ;;   or backward loop. Declined: src < dst < n, where the body's unsigned
  ;;   dst-n wraps and it copies forward over its own source.
  ;;   Form 9: dst = src 2 (ja jz); dst < src 3 (+js); dst > src 2 (ja js);
  ;;   REP MOVS is no block end. Declined: n < 0 (the body returns with
  ;;   nothing copied, but ECX shifted) and DF set.
  (global $DMOVE_MAX i32 (i32.const 0x100000))
  (func $d_move_br (param $form i32) (param $src i32) (param $dst i32) (param $n i32) (result i32)
    (local $c i32)
    (if (i32.eq (local.get $form) (i32.const 9))
      (then
        (if (i32.or (global.get $df) (i32.lt_s (local.get $n) (i32.const 0))) (then (return (i32.const -1))))
        (if (i32.gt_s (local.get $n) (global.get $DMOVE_MAX)) (then (return (i32.const -1))))
        (if (i32.eq (local.get $dst) (local.get $src)) (then (return (i32.const 2))))
        (return (select (i32.const 3) (i32.const 2) (i32.lt_u (local.get $dst) (local.get $src))))))
    (if (i32.eq (local.get $src) (local.get $dst)) (then (return (i32.const 1))))
    (if (i32.lt_s (local.get $n) (i32.const 0)) (then (return (i32.const 3))))
    (if (i32.le_s (local.get $n) (i32.const 16)) (then (return (i32.const 4))))
    (if (i32.le_s (local.get $n) (i32.const 32)) (then (return (i32.const 5))))
    (if (i32.gt_s (local.get $n) (global.get $DMOVE_MAX)) (then (return (i32.const -1))))
    (if (i32.gt_u (local.get $src) (local.get $dst))
      (then (return (i32.add (i32.const 4) (call $d_mv_kf (local.get $dst) (local.get $n))))))
    (if (i32.lt_u (local.get $dst) (local.get $n)) (then (return (i32.const -1))))
    (if (i32.le_u (local.get $src) (i32.sub (local.get $dst) (local.get $n)))
      (then (return (i32.add (i32.const 5) (call $d_mv_kf (local.get $dst) (local.get $n))))))
    (i32.add (i32.const 5) (call $d_mv_kb (local.get $dst) (local.get $n))))
  ;; form 8, n > 32: the forward loop's start offset (from the last 8 bytes,
  ;; counting up to 0) and step count; the backward loop's (counting down)
  (func $d_mv_cf (param $dst i32) (param $n i32) (result i32)
    (i32.sub (i32.add (i32.and (local.get $dst) (i32.const -8)) (i32.const 8))
             (i32.add (local.get $dst) (i32.sub (local.get $n) (i32.const 8)))))
  (func $d_mv_kf (param $dst i32) (param $n i32) (result i32)
    (i32.shr_s (i32.sub (i32.const 7) (call $d_mv_cf (local.get $dst) (local.get $n))) (i32.const 3)))
  (func $d_mv_cb (param $dst i32) (param $n i32) (result i32)
    (i32.sub (i32.and (i32.add (local.get $dst) (i32.sub (local.get $n) (i32.const 8))) (i32.const -8))
             (local.get $dst)))
  (func $d_mv_kb (param $dst i32) (param $n i32) (result i32)
    (i32.shr_s (i32.add (call $d_mv_cb (local.get $dst) (local.get $n)) (i32.const 7)) (i32.const 3)))
  ;; The Move fold's exit: the copy (every accepted case is memmove-exact:
  ;; each form reads a span before writing it, in the safe direction) and the
  ;; registers and flags the form's body leaves. ESI/EDI/EBX are preserved.
  (func $d_move_run (param $form i32) (param $src i32) (param $dst i32) (param $n i32)
    (local $ecx i32) (local $eax i32) (local $c i32) (local $k i32)
    (local.set $eax (local.get $src))
    (if (i32.eq (local.get $form) (i32.const 9))
      (then
        ;; mov eax,ecx first; cmp edi,esi
        (i32.store (global.get $reg_base) (local.get $n))
        (if (i32.eq (local.get $dst) (local.get $src))
          (then (call $set_flags_sub (local.get $dst) (local.get $src) (i32.const 0))
                (global.set $flag_sign_shift (i32.const 31)) (return)))
        (call $d_move (local.get $dst) (local.get $src) (local.get $n))
        (i32.store offset=4 (global.get $reg_base) (i32.const 0))
        (if (i32.lt_u (local.get $dst) (local.get $src))
          ;; and ecx,3
          (then (call $set_flags_logic (i32.and (local.get $n) (i32.const 3))))
          ;; add edi,3 after the backward dwords
          (else (local.set $c (i32.add (local.get $dst) (i32.sub (i32.and (local.get $n) (i32.const 3)) (i32.const 4))))
                (call $set_flags_add (local.get $c) (i32.const 3) (i32.add (local.get $c) (i32.const 3)))))
        (global.set $flag_sign_shift (i32.const 31))
        (return)))
    (if (i32.eq (local.get $src) (local.get $dst))
      (then (call $set_flags_sub (local.get $src) (local.get $dst) (i32.const 0))
            (global.set $flag_sign_shift (i32.const 31)) (return)))
    (if (i32.lt_s (local.get $n) (i32.const 0))
      (then (call $set_flags_sub (local.get $n) (i32.const 0x20) (i32.sub (local.get $n) (i32.const 0x20)))
            (global.set $flag_sign_shift (i32.const 31)) (return)))
    (local.set $ecx (i32.sub (local.get $n) (i32.const 8)))
    (if (i32.le_s (local.get $n) (i32.const 8))
      (then
        ;; the table handlers, which read the source before writing
        (if (i32.eq (local.get $n) (i32.const 1)) (then (local.set $ecx (call $gl8 (local.get $src)))))
        (if (i32.eq (local.get $n) (i32.const 2)) (then (local.set $ecx (call $gl16 (local.get $src)))))
        (if (i32.eq (local.get $n) (i32.const 3))
          (then (local.set $ecx (i32.or (i32.const 0xFFFF0000) (call $gl16 (local.get $src))))
                (local.set $eax (i32.or (i32.and (local.get $src) (i32.const -256))
                                        (call $gl8 (i32.add (local.get $src) (i32.const 2)))))))
        (if (i32.and (i32.ge_s (local.get $n) (i32.const 4)) (i32.le_s (local.get $n) (i32.const 7)))
          (then (local.set $ecx (call $gl32 (local.get $src)))))
        (if (i32.eq (local.get $n) (i32.const 5))
          (then (local.set $eax (i32.or (i32.and (local.get $src) (i32.const -256))
                                        (call $gl8 (i32.add (local.get $src) (i32.const 4)))))))
        (if (i32.eq (local.get $n) (i32.const 6))
          (then (local.set $eax (i32.or (i32.and (local.get $src) (i32.const -65536))
                                        (call $gl16 (i32.add (local.get $src) (i32.const 4)))))))
        (if (i32.eq (local.get $n) (i32.const 7))
          (then (local.set $eax (call $gl32 (i32.add (local.get $src) (i32.const 3))))))
        (call $set_flags_sub (local.get $n) (i32.const 8) (i32.sub (local.get $n) (i32.const 8)))
        (call $d_move (local.get $dst) (local.get $src) (local.get $n))
        (i32.store (global.get $reg_base) (local.get $eax))
        (i32.store offset=4 (global.get $reg_base) (local.get $ecx))
        (global.set $flag_sign_shift (i32.const 31))
        (return)))
    (call $d_move (local.get $dst) (local.get $src) (local.get $n))
    (if (i32.le_s (local.get $n) (i32.const 32))
      (then
        (local.set $c (select (i32.const 8) (i32.const 16) (i32.le_s (local.get $n) (i32.const 16))))
        (call $set_flags_sub (local.get $ecx) (local.get $c) (i32.sub (local.get $ecx) (local.get $c)))
        (i32.store offset=4 (global.get $reg_base) (local.get $ecx))
        (global.set $flag_sign_shift (i32.const 31))
        (return)))
    (if (i32.or (i32.gt_u (local.get $src) (local.get $dst))
                (i32.le_u (local.get $src) (i32.sub (local.get $dst) (local.get $n))))
      (then
        ;; forward: add ecx,8 ... jl; EAX = src+n-8
        (local.set $k (call $d_mv_kf (local.get $dst) (local.get $n)))
        (local.set $c (i32.add (call $d_mv_cf (local.get $dst) (local.get $n))
                               (i32.shl (i32.sub (local.get $k) (i32.const 1)) (i32.const 3))))
        (call $set_flags_add (local.get $c) (i32.const 8) (i32.add (local.get $c) (i32.const 8)))
        (i32.store (global.get $reg_base) (i32.add (local.get $src) (local.get $ecx)))
        (i32.store offset=4 (global.get $reg_base) (i32.add (local.get $c) (i32.const 8))))
      (else
        ;; backward: sub ecx,8 ... jg; ECX = n-8 popped
        (local.set $k (call $d_mv_kb (local.get $dst) (local.get $n)))
        (local.set $c (i32.sub (call $d_mv_cb (local.get $dst) (local.get $n))
                               (i32.shl (i32.sub (local.get $k) (i32.const 1)) (i32.const 3))))
        (call $set_flags_sub (local.get $c) (i32.const 8) (i32.sub (local.get $c) (i32.const 8)))
        (i32.store offset=4 (global.get $reg_base) (local.get $ecx))))
    (global.set $flag_sign_shift (i32.const 31)))

  ;; ---- _InitializeRecord / _InitializeArray ---------------------------------
  ;; IA(eax = p, edx = typeinfo, ecx = n) zeroes the managed slots of n
  ;; elements; IR(eax = p, edx = record typeinfo) calls IA(p+off, type, 1) per
  ;; managed field. A plan pass walks the typeinfo first -- every kind known,
  ;; counts in range, nesting bounded, no typeinfo byte inside the zeroed
  ;; extent -- and returns the branches the threaded bodies would run (the
  ;; outermost RET excluded), or -1; nothing is written until it says yes.
  ;; IA: n = 0 1 (jz). Else jz, the kind's compare chain (A 1, B 2, C 3, D 4,
  ;; E 5, F 6, 0x11 7 Jcc), then per element: flat kinds 1 (jg); C 1; D
  ;; CALL+IA+RET+jg; E CALL+IR+RET+jg; then JMP. IR: per field CALL+IA+RET+jg.
  ;; The call's extent [di_lo, di_hi) is the outermost record or array (its
  ;; size from the typeinfo): every zeroed span must lie inside it, and no
  ;; typeinfo byte the walk reads may (the exec pass re-reads them after
  ;; zeroing). Compiler-made RTTI satisfies both; anything else declines.
  (global $DINIT_MAX i32 (i32.const 0x40000))
  (global $di_lo (mut i32) (i32.const 0)) (global $di_hi (mut i32) (i32.const 0))
  (global $di_bad (mut i32) (i32.const 0))
  (global $di_work (mut i32) (i32.const 0))
  ;; 1 while the bodies being stood in for are Delphi 2009+'s, else 0
  (global $di_v2 (mut i32) (i32.const 0))
  (func $di_rd (param $a i32) (param $n i32)
    (if (i32.and (i32.lt_u (local.get $a) (global.get $di_hi))
                 (i32.gt_u (i32.add (local.get $a) (local.get $n)) (global.get $di_lo)))
      (then (global.set $di_bad (i32.const 1)))))
  ;; a zeroed span; 0 if it leaves the extent
  (func $di_wr (param $a i32) (param $n i32) (result i32)
    (i32.and (i32.ge_u (local.get $a) (global.get $di_lo))
             (i32.le_u (i32.sub (local.get $a) (global.get $di_lo))
                       (i32.sub (i32.sub (global.get $di_hi) (global.get $di_lo)) (local.get $n)))))
  ;; the compare-chain length for an IA kind, 0 for one it does not take
  (func $di_disp (param $k i32) (result i32)
    (if (i32.eq (local.get $k) (i32.const 0x0A)) (then (return (i32.const 1))))
    (if (i32.eq (local.get $k) (i32.const 0x0B)) (then (return (i32.const 2))))
    (if (i32.eq (local.get $k) (i32.const 0x0C)) (then (return (i32.const 3))))
    (if (i32.eq (local.get $k) (i32.const 0x0D)) (then (return (i32.const 4))))
    (if (i32.eq (local.get $k) (i32.const 0x0E)) (then (return (i32.const 5))))
    (if (i32.eq (local.get $k) (i32.const 0x0F)) (then (return (i32.const 6))))
    (if (i32.eq (local.get $k) (i32.const 0x11)) (then (return (i32.const 7))))
    ;; Delphi 2009+: UnicodeString, last in the chain
    (if (i32.and (i32.eq (local.get $k) (i32.const 0x12)) (global.get $di_v2)) (then (return (i32.const 8))))
    (i32.const 0))
  (func $di_ia_plan (param $p i32) (param $ti i32) (param $n i32) (param $depth i32) (result i32)
    (local $kind i32) (local $disp i32) (local $tl i32) (local $es i32) (local $cnt i32) (local $et i32)
    (local $i i32) (local $b i32) (local $tot i32)
    (if (i32.eqz (local.get $n)) (then (return (i32.const 1))))
    (if (i32.or (i32.lt_s (local.get $n) (i32.const 0)) (i32.gt_u (local.get $depth) (i32.const 8)))
      (then (return (i32.const -1))))
    (global.set $di_work (i32.add (global.get $di_work) (local.get $n)))
    (if (i32.gt_u (global.get $di_work) (global.get $DINIT_MAX)) (then (return (i32.const -1))))
    (call $di_rd (local.get $ti) (i32.const 2))
    (local.set $kind (call $gl8 (local.get $ti)))
    (local.set $disp (call $di_disp (local.get $kind)))
    (if (i32.eqz (local.get $disp)) (then (return (i32.const -1))))
    (local.set $tl (i32.add (local.get $ti) (call $gl8 (i32.add (local.get $ti) (i32.const 1)))))
    ;; flat kinds: one dword per element; C: four
    (if (i32.or (i32.or (i32.eq (local.get $kind) (i32.const 0x0A)) (i32.eq (local.get $kind) (i32.const 0x0B)))
                (i32.or (i32.eq (local.get $kind) (i32.const 0x0F))
                        (i32.or (i32.eq (local.get $kind) (i32.const 0x11)) (i32.eq (local.get $kind) (i32.const 0x12)))))
      (then
        (if (i32.eqz (call $di_wr (local.get $p) (i32.shl (local.get $n) (i32.const 2)))) (then (return (i32.const -1))))
        (return (i32.add (i32.add (local.get $disp) (i32.const 2)) (local.get $n)))))
    (if (i32.eq (local.get $kind) (i32.const 0x0C))
      (then
        (if (i32.eqz (call $di_wr (local.get $p) (i32.shl (local.get $n) (i32.const 4)))) (then (return (i32.const -1))))
        (return (i32.add (i32.add (local.get $disp) (i32.const 2)) (local.get $n)))))
    ;; jz, the chain, and D's JMP to the shared exit (E falls into it)
    (local.set $tot (i32.add (local.get $disp) (select (i32.const 2) (i32.const 1) (i32.eq (local.get $kind) (i32.const 0x0D)))))
    (if (i32.eq (local.get $kind) (i32.const 0x0D))
      (then
        ;; a static array: element size, count, element typeinfo
        (call $di_rd (i32.add (local.get $tl) (i32.const 2)) (i32.const 12))
        (local.set $es (call $gl32 (i32.add (local.get $tl) (i32.const 2))))
        (local.set $cnt (call $gl32 (i32.add (local.get $tl) (i32.const 6))))
        (local.set $et (call $gl32 (i32.add (local.get $tl) (i32.const 0xA))))
        (call $di_rd (local.get $et) (i32.const 4))
        (local.set $et (call $gl32 (local.get $et)))
        (block $d (loop $l
          (br_if $d (i32.ge_u (local.get $i) (local.get $n)))
          (local.set $b (call $di_ia_plan (i32.add (local.get $p) (i32.mul (local.get $i) (local.get $es)))
                                          (local.get $et) (local.get $cnt) (i32.add (local.get $depth) (i32.const 1))))
          (if (i32.lt_s (local.get $b) (i32.const 0)) (then (return (i32.const -1))))
          (local.set $tot (i32.add (local.get $tot) (i32.add (local.get $b) (i32.const 3))))
          (local.set $i (i32.add (local.get $i) (i32.const 1)))
          (br $l)))
        (return (local.get $tot))))
    ;; 0x0E, a record: its size, then IR per element
    (call $di_rd (i32.add (local.get $tl) (i32.const 2)) (i32.const 4))
    (local.set $es (call $gl32 (i32.add (local.get $tl) (i32.const 2))))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $i) (local.get $n)))
      (local.set $b (call $di_ir_plan (i32.add (local.get $p) (i32.mul (local.get $i) (local.get $es)))
                                      (local.get $ti) (i32.add (local.get $depth) (i32.const 1))))
      (if (i32.lt_s (local.get $b) (i32.const 0)) (then (return (i32.const -1))))
      (local.set $tot (i32.add (local.get $tot) (i32.add (local.get $b) (i32.const 3))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $l)))
    (local.get $tot))
  (func $di_ir_plan (param $p i32) (param $ti i32) (param $depth i32) (result i32)
    (local $fc i32) (local $f i32) (local $j i32) (local $b i32) (local $tot i32) (local $tp i32)
    (if (i32.gt_u (local.get $depth) (i32.const 8)) (then (return (i32.const -1))))
    (call $di_rd (local.get $ti) (i32.const 2))
    (local.set $f (i32.add (local.get $ti) (call $gl8 (i32.add (local.get $ti) (i32.const 1)))))
    (call $di_rd (i32.add (local.get $f) (i32.const 6)) (i32.const 4))
    (local.set $fc (call $gl32 (i32.add (local.get $f) (i32.const 6))))
    ;; the field loop is a do-while: a record with no managed field (which
    ;; the compiler never asks to initialize) would run it once on garbage
    (if (i32.le_s (local.get $fc) (i32.const 0)) (then (return (i32.const -1))))
    (global.set $di_work (i32.add (global.get $di_work) (local.get $fc)))
    (if (i32.gt_u (global.get $di_work) (global.get $DINIT_MAX)) (then (return (i32.const -1))))
    (local.set $f (i32.add (local.get $f) (i32.const 0xA)))
    ;; Delphi 2009+ tests the field count first (jz)
    (local.set $tot (global.get $di_v2))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $j) (local.get $fc)))
      (call $di_rd (local.get $f) (i32.const 8))
      (local.set $tp (call $gl32 (local.get $f)))
      (call $di_rd (local.get $tp) (i32.const 4))
      (local.set $b (call $di_ia_plan (i32.add (local.get $p) (call $gl32 (i32.add (local.get $f) (i32.const 4))))
                                      (call $gl32 (local.get $tp)) (i32.const 1) (i32.add (local.get $depth) (i32.const 1))))
      (if (i32.lt_s (local.get $b) (i32.const 0)) (then (return (i32.const -1))))
      (local.set $tot (i32.add (local.get $tot) (i32.add (local.get $b) (i32.const 3))))
      (local.set $f (i32.add (local.get $f) (i32.const 8)))
      (local.set $j (i32.add (local.get $j) (i32.const 1)))
      (br $l)))
    (local.get $tot))
  ;; the top of a plan: IA ($ir = 0) or IR ($ir = 1). -1 also when a
  ;; typeinfo byte lies in the zeroed extent (the exec pass re-reads them).
  (func $di_plan (param $ir i32) (param $p i32) (param $ti i32) (param $n i32) (result i32)
    (local $b i32) (local $kind i32) (local $el i64) (local $size i64)
    (global.set $di_work (i32.const 0))
    (global.set $di_bad (i32.const 0))
    ;; IA(n = 0) reads nothing
    (if (i32.and (i32.eqz (local.get $ir)) (i32.eqz (local.get $n))) (then (return (i32.const 1))))
    ;; the extent: a record's size, or n elements of the array's kind
    (local.set $kind (call $gl8 (local.get $ti)))
    (local.set $el (i64.extend_i32_u (call $gl32 (i32.add (i32.add (local.get $ti) (call $gl8 (i32.add (local.get $ti) (i32.const 1))))
                                                          (i32.const 2)))))
    (if (local.get $ir)
      (then (local.set $size (local.get $el)))
      (else
        (if (i32.lt_s (local.get $n) (i32.const 0)) (then (return (i32.const -1))))
        (if (i32.eq (local.get $kind) (i32.const 0x0C)) (then (local.set $el (i64.const 16))))
        (if (i32.eqz (i32.or (i32.eq (local.get $kind) (i32.const 0x0D)) (i32.eq (local.get $kind) (i32.const 0x0E))))
          (then (if (i32.ne (local.get $kind) (i32.const 0x0C)) (then (local.set $el (i64.const 4))))))
        (local.set $size (i64.mul (local.get $el) (i64.extend_i32_u (local.get $n))))))
    (if (i64.gt_u (i64.add (i64.extend_i32_u (local.get $p)) (local.get $size)) (i64.const 0xFFFFFFFF))
      (then (return (i32.const -1))))
    (global.set $di_lo (local.get $p))
    (global.set $di_hi (i32.add (local.get $p) (i32.wrap_i64 (local.get $size))))
    (local.set $b (if (result i32) (local.get $ir)
      (then (call $di_ir_plan (local.get $p) (local.get $ti) (i32.const 0)))
      (else (call $di_ia_plan (local.get $p) (local.get $ti) (local.get $n) (i32.const 0)))))
    (if (i32.or (i32.lt_s (local.get $b) (i32.const 0)) (global.get $di_bad)) (then (return (i32.const -1))))
    (local.get $b))
  ;; _InitializeArray of records with one AnsiString. All elements have
  ;; the same layout. Check the original plan once, with the destination
  ;; extent covering *every* element so later stores cannot alter RTTI.
  (func $di_string_array (param $p i32) (param $ti i32) (param $n i32) (result i32)
    (local $size i32) (local $off i32) (local $len i32) (local $cost i32)
    (block $no
      (br_if $no (i32.gt_u (i32.sub (local.get $n) (i32.const 2)) (i32.const 62)))
      (br_if $no (i32.ne (call $gl8 (local.get $ti)) (i32.const 14)))
      (local.set $size (call $gl32 (i32.add (local.get $ti)
        (i32.add (call $gl8 (i32.add (local.get $ti) (i32.const 1))) (i32.const 2)))))
      (br_if $no (i32.gt_u (i32.sub (local.get $size) (i32.const 4)) (i32.const 252)))
      (local.set $off (i32.sub (call $d_one_str_field (local.get $ti)) (i32.const 1)))
      (br_if $no (i32.gt_u (local.get $off) (i32.sub (local.get $size) (i32.const 4))))
      (local.set $len (i32.mul (local.get $size) (local.get $n)))
      (br_if $no (i32.lt_u (i32.add (local.get $p) (local.get $len)) (local.get $p)))
      (br_if $no (global.get $dbg_any))
      (br_if $no (global.get $watch_addr))
      (br_if $no (global.get $selective_watch_on))
      (br_if $no (i32.eq (call $palette_span_resolve (local.get $p) (local.get $len) (i32.const 1))
                         (global.get $NULL_SENTINEL)))
      (global.set $di_lo (local.get $p))
      (global.set $di_hi (i32.add (local.get $p) (local.get $len)))
      (global.set $di_work (i32.const 0))
      (global.set $di_bad (i32.const 0))
      (br_if $no (i32.ne (call $di_ia_plan (local.get $p) (local.get $ti) (i32.const 1) (i32.const 0))
                         (i32.add (i32.const 16) (global.get $di_v2))))
      (br_if $no (global.get $di_bad))
      ;; Six outer branches, ten per element (2009+: eleven). RET charges itself.
      (local.set $cost (i32.add (i32.const 6) (i32.mul (local.get $n) (i32.add (i32.const 10) (global.get $di_v2)))))
      (br_if $no (i32.eqz (call $d_can (local.get $cost))))
      (call $d_charge (local.get $cost))
      (loop $again
        (call $gs32 (i32.add (local.get $p) (local.get $off)) (i32.const 0))
        (local.set $p (i32.add (local.get $p) (local.get $size)))
        (local.set $n (i32.sub (local.get $n) (i32.const 1)))
        (br_if $again (i32.gt_u (local.get $n) (i32.const 1))))
      ;; The last iteration supplies all visible register and flag effects.
      (call $di_ia_run (local.get $p) (local.get $ti) (i32.const 1))
      (return (i32.const 1)))
    (i32.const 0))

  ;; Resolve a read and exclude aliases with the bulk destination, including
  ;; the pointer chain to the field type. A failed proof leaves the ordinary
  ;; single-record fold in charge.
  (func $dc_read (param $p i32) (param $len i32) (param $dst i32) (result i32)
    (local $a i32)
    (local.set $a (call $palette_span_resolve (local.get $p) (local.get $len) (i32.const 0)))
    (if (i32.eq (local.get $a) (global.get $NULL_SENTINEL)) (then (return (i32.const 0))))
    (if (call $palette_spans_overlap (local.get $dst) (i32.const 384) (local.get $a) (local.get $len))
      (then (return (i32.const 0))))
    (local.get $a))

  ;; GM script argument save/restore. Entered at the signature-checked
  ;; Delphi _CopyRecord with a validated 24-byte record, one string at +16
  ;; and the checked FILD Move for both the prefix and the tail. Inspect
  ;; the live caller on every admission. Neither its VA, the helper's VA
  ;; nor the address of the typeinfo pointer is part of the signature.
  (func $dc_script (param $entry i32) (param $dst i32) (param $src i32) (param $ti i32) (result i32)
    (local $a i32) (local $b i32) (local $sp i32) (local $ret i32) (local $pc i32)
    (local $slot i32) (local $f i32) (local $i i32)
    (block $no
      (br_if $no (i32.ne (i32.load offset=12 (global.get $reg_base)) (local.get $dst)))
      (br_if $no (i32.ne (i32.load offset=24 (global.get $reg_base)) (local.get $src)))
      (br_if $no (i32.and (i32.or (local.get $dst) (local.get $src)) (i32.const 3)))
      (br_if $no (i32.eqz (call $d_can (i32.const 384))))
      (br_if $no (global.get $dbg_any))
      (br_if $no (global.get $watch_addr))
      (br_if $no (global.get $selective_watch_on))
      (br_if $no (global.get $native_store_on))
      (br_if $no (i32.atomic.load offset=4 (global.get $WRITER_SESSION)))
      (br_if $no (global.get $pending_armed))
      (br_if $no (global.get $nsm_depth))
      (br_if $no (global.get $dao_status))
      (local.set $a (call $palette_span_resolve (local.get $dst) (i32.const 384) (i32.const 1)))
      (br_if $no (i32.eq (local.get $a) (global.get $NULL_SENTINEL)))
      (local.set $sp (i32.load offset=16 (global.get $reg_base)))
      (br_if $no (i32.eqz (local.tee $sp (call $dc_read (i32.sub (local.get $sp) (i32.const 128))
        (i32.const 132) (local.get $a)))))
      (local.set $ret (i32.load offset=128 (local.get $sp)))
      (br_if $no (i32.eqz (local.tee $pc (call $dc_read (i32.sub (local.get $ret) (i32.const 15))
        (i32.const 24) (local.get $a)))))
      ;; mov eax,ebx / mov edx,esi / mov ecx,[slot] / call _CopyRecord
      (br_if $no (i32.ne (i32.load (local.get $pc)) (i32.const 0xd68bc38b)))
      (br_if $no (i32.ne (i32.load16_u offset=4 (local.get $pc)) (i32.const 0x0d8b)))
      (br_if $no (i32.ne (i32.load8_u offset=10 (local.get $pc)) (i32.const 0xe8)))
      (br_if $no (i32.ne (i32.add (local.get $ret) (i32.load offset=11 (local.get $pc))) (local.get $entry)))
      ;; add ebx,24 / add esi,24 / dec edi / jnz back to the first mov
      (br_if $no (i64.ne (i64.load offset=15 (local.get $pc)) (i64.const 0x754f18c68318c383)))
      (br_if $no (i32.ne (i32.load8_u offset=23 (local.get $pc)) (i32.const 0xe8)))
      (br_if $no (i32.eqz (local.tee $slot (call $dc_read (i32.load offset=6 (local.get $pc))
        (i32.const 4) (local.get $a)))))
      (br_if $no (i32.ne (i32.load (local.get $slot)) (local.get $ti)))
      (br_if $no (i32.ne (call $gl8 (local.get $ti)) (i32.const 14)))
      (local.set $f (call $gl8 (i32.add (local.get $ti) (i32.const 1))))
      (br_if $no (i32.eqz (call $dc_read (local.get $ti) (i32.add (local.get $f) (i32.const 18)) (local.get $a))))
      (local.set $f (call $gl32 (i32.add (local.get $ti) (i32.add (local.get $f) (i32.const 10)))))
      (br_if $no (i32.eqz (call $dc_read (local.get $f) (i32.const 4) (local.get $a))))
      (br_if $no (i32.eqz (call $dc_read (call $gl32 (local.get $f)) (i32.const 1) (local.get $a))))
      (br_if $no (i32.eqz (local.tee $b (call $dc_read (local.get $src) (i32.const 384) (local.get $a)))))
      (br_if $no (call $palette_spans_overlap (local.get $sp) (i32.const 132) (local.get $b) (i32.const 384)))
      (loop $next
        (br_if $no (i32.or (i32.load offset=16 (i32.add (local.get $a) (local.get $i)))
                           (i32.load offset=16 (i32.add (local.get $b) (local.get $i)))))
        (local.set $i (i32.add (local.get $i) (i32.const 24)))
        (br_if $next (i32.lt_u (local.get $i) (i32.const 384))))
      ;; All string assignments are nil to nil. Consume fifteen iterations
      ;; (21 body branches + RET + JNZ + CALL each). Run the last normally.
      (memory.copy (local.get $a) (local.get $b) (i32.const 360))
      (call $d_charge (i32.const 360))
      (i32.store offset=12 (global.get $reg_base) (i32.add (local.get $dst) (i32.const 360)))
      (i32.store offset=24 (global.get $reg_base) (i32.add (local.get $src) (i32.const 360)))
      (i32.store offset=28 (global.get $reg_base) (i32.const 1))
      (return (i32.const 1)))
    (i32.const 0))

  ;; zero n dwords at p
  (func $di_zero (param $p i32) (param $n i32)
    (block $d (loop $l
      (br_if $d (i32.eqz (local.get $n)))
      (call $gs32 (local.get $p) (i32.const 0))
      (local.set $p (i32.add (local.get $p) (i32.const 4)))
      (local.set $n (i32.sub (local.get $n) (i32.const 1)))
      (br $l))))
  ;; The exec pass, after a plan said yes: the stores, and EAX/ECX/EDX and
  ;; the flags in the order the bodies write them (the last callee's, then
  ;; the caller's own tail).
  (func $di_ia_run (param $p i32) (param $ti i32) (param $n i32)
    (local $kind i32) (local $tl i32) (local $es i32) (local $cnt i32) (local $et i32) (local $i i32) (local $sz i32)
    (if (i32.eqz (local.get $n))
      (then
        ;; test ecx,ecx; jz ret: the registers as the caller set them
        (i32.store (global.get $reg_base) (local.get $p))
        (i32.store offset=4 (global.get $reg_base) (i32.const 0))
        (i32.store offset=8 (global.get $reg_base) (local.get $ti))
        (call $set_flags_logic (i32.const 0))
        (return)))
    (local.set $kind (call $gl8 (local.get $ti)))
    (local.set $tl (i32.add (local.get $ti) (call $gl8 (i32.add (local.get $ti) (i32.const 1)))))
    (if (i32.or (i32.eq (local.get $kind) (i32.const 0x0D)) (i32.eq (local.get $kind) (i32.const 0x0E)))
      (then
        (local.set $es (call $gl32 (i32.add (local.get $tl) (i32.const 2))))
        (if (i32.eq (local.get $kind) (i32.const 0x0D))
          (then (local.set $cnt (call $gl32 (i32.add (local.get $tl) (i32.const 6))))
                (local.set $et (call $gl32 (call $gl32 (i32.add (local.get $tl) (i32.const 0xA)))))))
        (block $d (loop $l
          (br_if $d (i32.ge_u (local.get $i) (local.get $n)))
          (if (i32.eq (local.get $kind) (i32.const 0x0D))
            (then (call $di_ia_run (local.get $p) (local.get $et) (local.get $cnt)))
            (else (call $di_ir_run (local.get $p) (local.get $ti))))
          (local.set $p (i32.add (local.get $p) (local.get $es)))
          (local.set $i (i32.add (local.get $i) (i32.const 1)))
          (br $l)))
        ;; dec edi, 1 -> 0 (CF is the callee's)
        (call $set_flags_dec (i32.const 1) (i32.const 0))
        (return)))
    ;; mov al,[esi] / mov dl,[esi+1] / xor ecx,ecx, then the zeroing loop's
    ;; add ebx,4|16 and dec edi
    (i32.store (global.get $reg_base) (i32.or (i32.and (local.get $p) (i32.const -256)) (local.get $kind)))
    (i32.store offset=4 (global.get $reg_base) (i32.const 0))
    (i32.store offset=8 (global.get $reg_base) (i32.sub (local.get $tl) (local.get $ti)))
    (local.set $sz (select (i32.const 16) (i32.const 4) (i32.eq (local.get $kind) (i32.const 0x0C))))
    (call $di_zero (local.get $p) (i32.mul (local.get $n) (i32.shr_u (local.get $sz) (i32.const 2))))
    (local.set $p (i32.add (local.get $p) (i32.mul (i32.sub (local.get $n) (i32.const 1)) (local.get $sz))))
    (call $set_flags_add (local.get $p) (local.get $sz) (i32.add (local.get $p) (local.get $sz)))
    (call $set_flags_dec (i32.const 1) (i32.const 0)))
  (func $di_ir_run (param $p i32) (param $ti i32)
    (local $fc i32) (local $f i32) (local $j i32) (local $tp i32)
    (local.set $f (i32.add (local.get $ti) (call $gl8 (i32.add (local.get $ti) (i32.const 1)))))
    (local.set $fc (call $gl32 (i32.add (local.get $f) (i32.const 6))))
    (local.set $f (i32.add (local.get $f) (i32.const 0xA)))
    (block $d (loop $l
      (call $di_ia_run (i32.add (local.get $p) (call $gl32 (i32.add (local.get $f) (i32.const 4))))
                       (call $gl32 (call $gl32 (local.get $f))) (i32.const 1))
      (local.set $j (i32.add (local.get $j) (i32.const 1)))
      (br_if $d (i32.ge_u (local.get $j) (local.get $fc)))
      (local.set $f (i32.add (local.get $f) (i32.const 8)))
      (br $l)))
    ;; add esi,8; dec edi 1 -> 0
    (call $set_flags_add (local.get $f) (i32.const 8) (i32.add (local.get $f) (i32.const 8)))
    (call $set_flags_dec (i32.const 1) (i32.const 0)))
  ;; A path needs $need blocks of budget (the threaded body would stop short
  ;; otherwise); asked before anything is written. Then it charges what it
  ;; ran (the exit's own transfer, if it has one, charges the rest).
  (func $d_can (param $need i32) (result i32)
    (i32.or (i32.eqz (global.get $branch_clock))
            (i32.ge_s (global.get $block_budget) (local.get $need))))
  (func $d_charge (param $c i32)
    (if (global.get $branch_clock)
      (then (global.set $block_budget (i32.sub (global.get $block_budget) (local.get $c))))))

  ;; RTL _LStrCmp (id 29): exact 162-byte body, including all short branches.
  ;; Keep its dword reads (including the tail's read past Length), EAX length
  ;; difference, ECX scratch and final arithmetic flags. Embedded NUL is data.
  ;; gl32 retains ordinary shared/sparse/split-page read semantics; no affine
  ;; assumption, refcount access, source write or retained translation cache.
  ;; Plan in locals before committing anything: a small branch-clock budget
  ;; falls back after PUSH EBX, just like every other Delphi helper. Cap the
  ;; scan so a corrupt length cannot monopolize an uninterruptible handler.
  (func $d_lstrcmp (param $a i32) (param $b i32) (param $c i32) (result i32)
    (local $d i32) (local $x i32) (local $y i32) (local $n i32)
    (local $i i32) (local $q i32) (local $cost i32)
    (local $fa i32) (local $fb i32) (local $bits i32) (local $add i32)
    (local.set $cost (i32.const 1))
    (local.set $bits (i32.const 31))
    (local.set $d (local.get $b))
    (local.set $fa (local.get $a)) (local.set $fb (local.get $b))
    (block $done
      (br_if $done (i32.eq (local.get $a) (local.get $b)))
      (local.set $cost (i32.const 3))
      (if (i32.eqz (local.get $a))
        (then (local.set $d (call $gl32 (i32.sub (local.get $b) (i32.const 4))))
              (local.set $fb (local.get $d))
              (local.set $a (i32.sub (local.get $a) (local.get $d))) (br $done)))
      (local.set $cost (i32.const 4))
      (if (i32.eqz (local.get $b))
        (then (local.set $a (call $gl32 (i32.sub (local.get $a) (i32.const 4))))
              (local.set $fa (local.get $a)) (local.set $fb (i32.const 0)) (br $done)))
      (local.set $x (call $gl32 (i32.sub (local.get $a) (i32.const 4))))
      (local.set $d (call $gl32 (i32.sub (local.get $b) (i32.const 4))))
      (local.set $n (select (local.get $x) (local.get $d) (i32.le_u (local.get $x) (local.get $d))))
      (if (i32.gt_u (local.get $n) (i32.const 0x10000)) (then (return (i32.const 0))))
      (local.set $x (i32.sub (local.get $x) (local.get $d)))
      (local.set $d (local.get $n))
      (local.set $q (i32.shr_u (local.get $n) (i32.const 2)))
      (local.set $cost (i32.const 5))
      (block $tail
        (loop $words
          (br_if $tail (i32.eqz (local.get $q)))
          (local.set $c (call $gl32 (i32.add (local.get $a) (local.get $i))))
          (local.set $y (call $gl32 (i32.add (local.get $b) (local.get $i))))
          (local.set $cost (i32.add (local.get $cost) (i32.const 1)))
          (if (i32.ne (local.get $c) (local.get $y))
            (then
              ;; Mismatching dword: low byte, high byte, then shifted word.
              (local.set $a (local.get $x))
              (local.set $bits (i32.const 7))
              (local.set $fa (i32.and (local.get $c) (i32.const 255)))
              (local.set $fb (i32.and (local.get $y) (i32.const 255)))
              (local.set $cost (i32.add (local.get $cost) (i32.const 1)))
              (br_if $done (i32.ne (local.get $fa) (local.get $fb)))
              (local.set $fa (i32.and (i32.shr_u (local.get $c) (i32.const 8)) (i32.const 255)))
              (local.set $fb (i32.and (i32.shr_u (local.get $y) (i32.const 8)) (i32.const 255)))
              (local.set $cost (i32.add (local.get $cost) (i32.const 1)))
              (br_if $done (i32.ne (local.get $fa) (local.get $fb)))
              (local.set $c (i32.shr_u (local.get $c) (i32.const 16)))
              (local.set $y (i32.shr_u (local.get $y) (i32.const 16)))
              (local.set $fa (i32.and (local.get $c) (i32.const 255)))
              (local.set $fb (i32.and (local.get $y) (i32.const 255)))
              (local.set $cost (i32.add (local.get $cost) (i32.const 1)))
              (br_if $done (i32.ne (local.get $fa) (local.get $fb)))
              (local.set $fa (i32.shr_u (local.get $c) (i32.const 8)))
              (local.set $fb (i32.shr_u (local.get $y) (i32.const 8)))
              (br $done)))
          (local.set $cost (i32.add (local.get $cost) (i32.const 1)))
          (local.set $q (i32.sub (local.get $q) (i32.const 1)))
          (local.set $i (i32.add (local.get $i) (i32.const 4)))
          (if (i32.eqz (local.get $q))
            (then (if (i32.eqz (i32.and (local.get $i) (i32.const 4)))
                    (then (local.set $cost (i32.add (local.get $cost) (i32.const 1)))))
                  (br $tail)))
          (br $words)))
      (local.set $a (local.get $x))
      (local.set $d (i32.and (local.get $n) (i32.const 3)))
      (local.set $cost (i32.add (local.get $cost) (i32.const 1)))
      (block $equal
        (br_if $equal (i32.eqz (local.get $d)))
        (local.set $c (call $gl32 (i32.add (local.get $fa) (local.get $i))))
        (local.set $y (call $gl32 (i32.add (local.get $b) (local.get $i))))
        (local.set $bits (i32.const 7))
        (local.set $fa (i32.and (local.get $c) (i32.const 255)))
        (local.set $fb (i32.and (local.get $y) (i32.const 255)))
        (local.set $cost (i32.add (local.get $cost) (i32.const 1)))
        (br_if $done (i32.ne (local.get $fa) (local.get $fb)))
        (local.set $d (i32.sub (local.get $d) (i32.const 1)))
        (local.set $cost (i32.add (local.get $cost) (i32.const 1)))
        (br_if $equal (i32.eqz (local.get $d)))
        (local.set $fa (i32.and (i32.shr_u (local.get $c) (i32.const 8)) (i32.const 255)))
        (local.set $fb (i32.and (i32.shr_u (local.get $y) (i32.const 8)) (i32.const 255)))
        (local.set $cost (i32.add (local.get $cost) (i32.const 1)))
        (br_if $done (i32.ne (local.get $fa) (local.get $fb)))
        (local.set $d (i32.sub (local.get $d) (i32.const 1)))
        (local.set $cost (i32.add (local.get $cost) (i32.const 1)))
        (br_if $equal (i32.eqz (local.get $d)))
        (local.set $bits (i32.const 31))
        (local.set $c (i32.and (local.get $c) (i32.const 0xFF0000)))
        (local.set $fa (local.get $c))
        (local.set $fb (i32.and (local.get $y) (i32.const 0xFF0000)))
        (local.set $cost (i32.add (local.get $cost) (i32.const 1)))
        (br_if $done (i32.ne (local.get $fa) (local.get $fb))))
      (local.set $fa (local.get $a)) (local.set $fb (local.get $a))
      (local.set $a (i32.add (local.get $a) (local.get $a)))
      (local.set $add (i32.const 1)) (local.set $bits (i32.const 31))
      (local.set $cost (i32.add (local.get $cost) (i32.const 1))))
    (if (i32.eqz (call $d_can (local.get $cost))) (then (return (i32.const 0))))
    (call $d_charge (local.get $cost))
    (i32.store (global.get $reg_base) (local.get $a))
    (i32.store offset=4 (global.get $reg_base) (local.get $c))
    (i32.store offset=8 (global.get $reg_base) (local.get $d))
    (if (local.get $add)
      (then (call $set_flags_add (local.get $fa) (local.get $fb) (local.get $a)))
      (else (call $set_flags_sub (local.get $fa) (local.get $fb) (i32.sub (local.get $fa) (local.get $fb)))))
    (global.set $flag_sign_shift (local.get $bits))
    (i32.const 1))

  ;; ---- call-free guest reads (the GM fold's loops) -------------------------
  ;; The wasm address of the N-byte guest access at GA through a one-page
  ;; translation cache: PG is the guest page it holds (1 = none), WD = wasm -
  ;; guest on it. Only a page change (or an access running off the page's
  ;; end) asks $gmf_xl, out of line; every other access is an add and a load.
  ;; An access $gmf_xl cannot vouch for without side effects -- a page that is
  ;; not mapped (the guest's own access would fault), the shared heap, a DIB
  ;; surface (its lazy GPU state), a span across a sparse page edge -- sets
  ;; $gmf_bad and reads the null sentinel instead: the fold discards the trip
  ;; that made it and stops before it, so the threaded code makes the access.
  ;; The caller declares (local $gx i32); GA is evaluated once, first.
  (global $gmf_bad (mut i32) (i32.const 0))
  (global $gmf_xpg (mut i32) (i32.const 1))
  (defmacro (gmf-wa $GA $N $PG $WD)
    (block (result i32)
      (local.set $gx $GA)
      (if (i32.or (i32.ne (i32.and (local.get $gx) (i32.const 0xFFFFF000)) (local.get $PG))
                  (i32.gt_u (i32.and (local.get $gx) (i32.const 0xFFF)) (i32.sub (i32.const 0x1000) $N)))
        (then (local.set $WD (call $gmf_xl (local.get $gx) $N))
              (local.set $PG (global.get $gmf_xpg))))
      (i32.add (local.get $gx) (local.get $WD))))
  (defmacro (gmf-ld $GA $PG $WD) (i32.load (gmf-wa $GA (i32.const 4) $PG $WD)))
  ;; GA's wasm - guest delta, for an N-byte access; $gmf_xpg = its page when
  ;; every access inside that page may use the delta, else 1.
  (func $gmf_xl (param $ga i32) (param $n i32) (result i32)
    (local $wa i32)
    (global.set $gmf_xpg (i32.const 1))
    (block $bad
      (br_if $bad (call $shared_heap_address (local.get $ga)))
      ;; the direct window is one affine span (as $gl32's fast path)
      (local.set $wa (i32.add (i32.sub (local.get $ga) (global.get $image_base)) (global.get $GUEST_BASE)))
      ;; (minus an oversized image's page-backed tail, which the sparse case
      ;; below answers)
      (if (call $g2w_direct_span (local.get $wa) (local.get $n))
        (then
          (if (call $g2w_direct_span
                (i32.sub (local.get $wa) (i32.and (local.get $ga) (i32.const 0xFFF)))
                (i32.const 0x1000))
            (then (global.set $gmf_xpg (i32.and (local.get $ga) (i32.const 0xFFFFF000)))))
          (return (i32.sub (global.get $GUEST_BASE) (global.get $image_base)))))
      (br_if $bad (i32.lt_u (i32.sub (local.get $ga) (global.get $DIB_GUEST_BASE)) (global.get $DIB_GUEST_CAPACITY)))
      ;; a sparse page: present, and the access inside it
      (local.set $wa (call $guest_page_translate (local.get $ga)))
      (br_if $bad (i32.eq (local.get $wa) (global.get $NULL_SENTINEL)))
      (br_if $bad (i32.gt_u (i32.and (local.get $ga) (i32.const 0xFFF)) (i32.sub (i32.const 0x1000) (local.get $n))))
      (global.set $gmf_xpg (i32.and (local.get $ga) (i32.const 0xFFFFF000)))
      (return (i32.sub (local.get $wa) (local.get $ga))))
    (global.set $gmf_bad (i32.const 1))
    (i32.sub (global.get $NULL_SENTINEL) (local.get $ga)))

  ;; The GM fold's native paths, for $th_delphi_rtti (op, entry as there):
  ;; 0 = fall back, 1 = done (the handler dispatches the RET op), 2 = not
  ;; this call's (id 4 that is no record array: the Delphi path), else the
  ;; guest EIP to resume at (the handler writes it). No EIP write here.
  (func $gmf_run (param $op i32) (param $entry i32) (result i32)
    (local $id i32) (local $eax i32) (local $ecx i32) (local $edx i32) (local $f i32) (local $s i32) (local $d i32)
    (local $size i32) (local $off i32) (local $rs i32)
    (local $i i32) (local $n i32) (local $k i32) (local $v i32) (local $ga i32) (local $pg i32) (local $wd i32)
    (local $acc i32) (local $p i32) (local $c i32) (local $gx i32)
    (local.set $id (i32.and (local.get $op) (i32.const 0xFF)))
    ;; 30 the GML evaluator: 0 back to its body, 1 done
    (if (i32.eq (local.get $id) (i32.const 30)) (then (return (call $ge_run (local.get $entry)))))
    (if (i32.eq (local.get $id) (i32.const 38)) (then (return (call $g7_aclr (local.get $op) (local.get $entry)))))
    (if (i32.eq (local.get $id) (i32.const 39)) (then (return (call $g7_scan (local.get $op) (local.get $entry)))))
    (if (i32.eq (local.get $id) (i32.const 40)) (then (return (call $gms_ev (local.get $op) (local.get $entry)))))
    (if (i32.eq (local.get $id) (i32.const 41)) (then (return (call $gms_box (local.get $op) (local.get $entry)))))
    (local.set $eax (i32.load (global.get $reg_base)))
    (local.set $ecx (i32.load offset=4 (global.get $reg_base)))
    (local.set $edx (i32.load offset=8 (global.get $reg_base)))
    (block $fallback
      (if (i32.eq (local.get $id) (i32.const 4))
        (then
          (if (i32.eqz (local.get $ecx)) (then (return (i32.const 2))))
              ;; n records (kind 0x0E) with one AnsiString field each: the
              ;; record loop at +0xA7 calls _FinalizeRecord per element, whose
              ;; native form is id 3's. The decoder checked that pair (bit 10).
              (if (i32.and (i32.ne (i32.and (local.get $op) (i32.const 0x400)) (i32.const 0))
                           (i32.eq (call $gl8 (local.get $edx)) (i32.const 0x0E)))
                (then
                  (br_if $fallback (i32.gt_u (i32.sub (local.get $ecx) (i32.const 1))
                                             (i32.sub (global.get $GMF_REC_MAX) (i32.const 1))))
                  (local.set $f (call $d_one_str_field (local.get $edx)))
                  (br_if $fallback (i32.eqz (local.get $f)))
                  (local.set $off (i32.sub (local.get $f) (i32.const 1)))
                  (local.set $n (local.get $ecx))
                  (local.set $c (call $gl8 (i32.add (local.get $edx) (i32.const 1))))   ;; name length
                  (local.set $size (call $gl32 (i32.add (i32.add (local.get $edx) (local.get $c)) (i32.const 2))))
                  ;; jz, then the kind chain's five Jccs to the record loop
                  (local.set $acc (i32.add (i32.const 6) (call $d_v2 (local.get $op))))
                  (local.set $p (local.get $eax))
                  (block $stop (loop $el
                    (br_if $stop (i32.ge_u (local.get $k) (local.get $n)))
                    (local.set $ga (i32.add (local.get $p) (local.get $off)))
                    (local.set $s (call $gl32 (local.get $ga)))
                    ;; a release that would free, or one the native form does
                    ;; not take: the guest's loop runs this element on
                    (br_if $stop (call $d_last (local.get $s)))
                    (local.set $rs (call $d_rc (local.get $s)))
                    (br_if $stop (i32.eqz (call $d_rel_ok (local.get $s) (local.get $rs))))
                    ;; CALL _FinalizeRecord, its body (CALL _FinalizeArray, that
                    ;; one's jz jz jg CALL _LStrClr, _LStrClr, RET, JMP, RET; the
                    ;; field loop's jg), its RET, the record loop's jg = 12 +
                    ;; _LStrClr's own; after the last, the JMP to the exit
                    (local.set $v (i32.add (i32.add (i32.const 12) (call $d_v2 (local.get $op))) (call $d_clr_pre (local.get $s) (local.get $rs))))
                    (br_if $stop (i32.eqz (call $d_can (i32.add (i32.add (local.get $acc) (local.get $v))
                      (i32.eq (local.get $k) (i32.sub (local.get $n) (i32.const 1)))))))
                    (br_if $stop (i32.eqz (call $d_claim (local.get $s) (local.get $rs))))
                    (i32.store offset=4 (global.get $reg_base) (i32.const 1))
                    (call $d_clr_claimed (local.get $ga) (local.get $s) (local.get $rs))
                    (local.set $acc (i32.add (local.get $acc) (local.get $v)))
                    (local.set $p (i32.add (local.get $p) (local.get $size)))
                    (local.set $k (i32.add (local.get $k) (i32.const 1)))
                    (br $el)))
                  (br_if $fallback (i32.eqz (local.get $k)))
                  ;; flags: _FinalizeRecord's ADD ESI,8 (CF), then the DECs
                  (local.set $c (i32.add (i32.add (local.get $edx) (local.get $c)) (i32.const 0xA)))
                  (call $set_flags_add (local.get $c) (i32.const 8) (i32.add (local.get $c) (i32.const 8)))
                  (call $set_flags_dec (i32.add (i32.sub (local.get $n) (local.get $k)) (i32.const 1))
                                       (i32.sub (local.get $n) (local.get $k)))
                  (if (i32.eq (local.get $k) (local.get $n))
                    (then
                      ;; pops restore EAX = p and EBX/ESI/EDI/EBP; ECX/EDX are
                      ;; the last _LStrClr's
                      (call $d_charge (i32.add (local.get $acc) (i32.const 1)))
                      (i32.store (global.get $reg_base) (local.get $eax))
                      (global.set $gmf_rec (i32.add (global.get $gmf_rec) (i32.const 1)))
                      (call $dfold_tick (local.get $id) (i32.const 0))
                      (return (i32.const 1))))
                  ;; element k goes to the guest: the record loop's state at its
                  ;; top (+0xA7) after k elements -- the frame (EAX EBX ESI EDI,
                  ;; then EBP), EBX = the next element, ESI = typeinfo, EDI =
                  ;; n-k, EBP = name length, EAX = the last element (what
                  ;; _FinalizeRecord returns); the jg into it is the resume's
                  (call $d_charge (i32.sub (local.get $acc) (i32.const 1)))
                  (call $d_push (local.get $eax))
                  (call $d_push (i32.load offset=12 (global.get $reg_base)))
                  (call $d_push (i32.load offset=24 (global.get $reg_base)))
                  (call $d_push (i32.load offset=28 (global.get $reg_base)))
                  (call $d_push (i32.load offset=20 (global.get $reg_base)))
                  (i32.store offset=12 (global.get $reg_base) (local.get $p))
                  (i32.store offset=24 (global.get $reg_base) (local.get $edx))
                  (i32.store offset=28 (global.get $reg_base) (i32.sub (local.get $n) (local.get $k)))
                  (i32.store offset=20 (global.get $reg_base) (call $gl8 (i32.add (local.get $edx) (i32.const 1))))
                  (i32.store (global.get $reg_base) (i32.sub (local.get $p) (local.get $size)))
                  (global.set $gmf_rec_part (i32.add (global.get $gmf_rec_part) (i32.const 1)))
                  (call $dfold_partial_tick)
                  (local.set $entry (i32.add (local.get $entry) (select (i32.const 0xCC) (i32.const 0xA7) (call $d_v2 (local.get $op)))))
                  (return (local.get $entry))))
          (return (i32.const 2))))
      ;; 10 the Game Maker variable-list scan, at its loop head:
      ;;   L: lea ebx,[esi+esi*4]; mov edi,[eax+4]; cmp edx,[edi+ebx*8]
      ;;      jnz N; mov ecx,esi; jmp X
      ;;   N: dec esi; cmp esi,-1; jnz L
      ;;   X: (entry+0x15)
      ;; rows of 40 bytes at [eax+4], id at +0, scanned from index ESI down
      ;; for EDX. Every trip is two branches (jnz jnz, or jnz jmp on a hit);
      ;; the last is the exit's own transfer. Pure reads, so it can stop at
      ;; the head after any whole trip -- where the threaded loop stops when
      ;; the budget runs out on its back edge.
      (if (i32.eq (local.get $id) (i32.const 10))
        (then
          (local.set $i (i32.load offset=24 (global.get $reg_base)))
          (br_if $fallback (i32.lt_s (local.get $i) (i32.const 0)))
          ;; the trips the budget pays for: n whole trips need 2n-1 of it
          (local.set $n (global.get $GMF_CHUNK))
          (if (global.get $branch_clock)
            (then
              (local.set $c (select (i32.shr_s (i32.add (global.get $block_budget) (i32.const 1)) (i32.const 1))
                                    (i32.const 0) (i32.gt_s (global.get $block_budget) (i32.const 0))))
              (if (i32.lt_u (local.get $c) (local.get $n)) (then (local.set $n (local.get $c))))))
          (br_if $fallback (i32.eqz (local.get $n)))
          ;; one translation per guest page: $wd = wasm - guest on page $pg
          (local.set $pg (i32.const 1))
          (global.set $gmf_bad (i32.const 0))
          (local.set $d (gmf-ld (i32.add (local.get $eax) (i32.const 4)) $pg $wd))
          (br_if $fallback (global.get $gmf_bad))
          (block $hit (block $miss (block $head
            (loop $trip
              (br_if $head (i32.ge_u (local.get $k) (local.get $n)))
              (local.set $ga (i32.add (local.get $d) (i32.mul (local.get $i) (i32.const 40))))
              (local.set $v (gmf-ld (local.get $ga) $pg $wd))
              ;; a read $gmf_xl would not vouch for: the guest makes it, from
              ;; the head (after k whole trips)
              (if (global.get $gmf_bad)
                (then (br_if $fallback (i32.eqz (local.get $k))) (br $head)))
              (local.set $k (i32.add (local.get $k) (i32.const 1)))
              (br_if $hit (i32.eq (local.get $v) (local.get $edx)))
              (local.set $i (i32.sub (local.get $i) (i32.const 1)))
              (br_if $miss (i32.eq (local.get $i) (i32.const -1)))
              (br $trip)))
            ;; out of budget (or the chunk) on a back edge: at the head
            (i32.store offset=12 (global.get $reg_base) (i32.mul (i32.add (local.get $i) (i32.const 1)) (i32.const 5)))
            (i32.store offset=24 (global.get $reg_base) (local.get $i))
            (i32.store offset=28 (global.get $reg_base) (local.get $d))
            (call $set_flags_sub (local.get $i) (i32.const -1) (i32.add (local.get $i) (i32.const 1)))
            (global.set $flag_sign_shift (i32.const 31))
            (call $d_charge (i32.sub (i32.shl (local.get $k) (i32.const 1)) (i32.const 1)))
            (global.set $gmf_trips (i32.add (global.get $gmf_trips) (local.get $k)))
            (call $dfold_partial_tick)
            (return (local.get $entry)))
          ;; not found: ESI = -1, EBX = 0 (the last trip's row 0), ECX kept
          (i32.store offset=12 (global.get $reg_base) (i32.const 0))
          (i32.store offset=24 (global.get $reg_base) (i32.const -1))
          (i32.store offset=28 (global.get $reg_base) (local.get $d))
          (call $set_flags_sub (i32.const -1) (i32.const -1) (i32.const 0))
          (global.set $flag_sign_shift (i32.const 31))
          (call $d_charge (i32.sub (i32.shl (local.get $k) (i32.const 1)) (i32.const 1)))
          (global.set $gmf_trips (i32.add (global.get $gmf_trips) (local.get $k)))
          (call $dfold_tick (local.get $id) (i32.const 0))
          (local.set $entry (i32.add (local.get $entry) (i32.const 0x15)))
          (return (local.get $entry)))
          ;; found at row i: ECX = ESI = i, EBX = 5i, flags of the equal CMP
          (i32.store offset=4 (global.get $reg_base) (local.get $i))
          (i32.store offset=12 (global.get $reg_base) (i32.mul (local.get $i) (i32.const 5)))
          (i32.store offset=24 (global.get $reg_base) (local.get $i))
          (i32.store offset=28 (global.get $reg_base) (local.get $d))
          (call $set_flags_sub (local.get $edx) (local.get $v) (i32.const 0))
          (global.set $flag_sign_shift (i32.const 31))
          (call $d_charge (i32.sub (i32.shl (local.get $k) (i32.const 1)) (i32.const 1)))
          (global.set $gmf_trips (i32.add (global.get $gmf_trips) (local.get $k)))
          (call $dfold_tick (local.get $id) (i32.const 0))
          (local.set $entry (i32.add (local.get $entry) (i32.const 0x15)))
          (return (local.get $entry))))
      ;; 11/12 the 2-D instance-table read (eax = obj, edx = i, ecx = j):
      ;; 0 <= i < length([obj+C]) and 0 <= j < [obj+C][i] ? [[obj+D]+4i]+4j]
      ;; : 0, C/D = 0x84/0x80 (11) or 0x7C/0x78 (12). 13 the 1-D one (eax =
      ;; obj, edx = i): 0 <= i < length([obj+0x7C]) ? [[obj+0x7C]+4i] : 0.
      ;; EBX ESI EDI (EBP) come back popped, ECX/EDX untouched; the flags
      ;; are the last test or cmp's. Branches before the RET: i < 0 1 (jl);
      ;; then jl, CALL, length's jz and RET, jge = 5; then jl 6; then jge 7.
      (if (i32.eq (local.get $id) (i32.const 24))
        (then (return (call $gmf_ofl (local.get $entry)))))
      (if (i32.ge_u (local.get $id) (i32.const 19))
        (then (return (call $gmf_cev (local.get $id) (local.get $entry)))))
      (if (i32.ge_u (local.get $id) (i32.const 15))
        (then (return (call $gmf_coll (local.get $id) (local.get $entry)))))
      (if (i32.ge_u (local.get $id) (i32.const 11))
        (then
          (local.set $v (i32.const 0))
          (if (i32.lt_s (local.get $edx) (i32.const 0))
            (then (local.set $c (i32.const 1)) (call $set_flags_logic (local.get $edx)))
            (else
              (local.set $ga (call $gl32 (i32.add (local.get $eax)
                (select (i32.const 0x84) (i32.const 0x7C) (i32.eq (local.get $id) (i32.const 11))))))
              (local.set $n (if (result i32) (local.get $ga)
                (then (call $gl32 (i32.sub (local.get $ga) (i32.const 4)))) (else (i32.const 0))))
              (local.set $c (i32.const 5))
              (call $set_flags_sub (local.get $edx) (local.get $n) (i32.sub (local.get $edx) (local.get $n)))
              (if (i32.lt_s (local.get $edx) (local.get $n))
                (then
                  (if (i32.eq (local.get $id) (i32.const 13))
                    (then (local.set $v (call $gl32 (i32.add (local.get $ga) (i32.shl (local.get $edx) (i32.const 2))))))
                    (else
                      (local.set $c (i32.const 6))
                      (if (i32.lt_s (local.get $ecx) (i32.const 0))
                        (then (call $set_flags_logic (local.get $ecx)))
                        (else
                          (local.set $c (i32.const 7))
                          (local.set $n (call $gl32 (i32.add (local.get $ga) (i32.shl (local.get $edx) (i32.const 2)))))
                          (call $set_flags_sub (local.get $ecx) (local.get $n) (i32.sub (local.get $ecx) (local.get $n)))
                          (if (i32.lt_s (local.get $ecx) (local.get $n))
                            (then
                              (local.set $ga (call $gl32 (i32.add (local.get $eax)
                                (select (i32.const 0x80) (i32.const 0x78) (i32.eq (local.get $id) (i32.const 11))))))
                              (local.set $ga (call $gl32 (i32.add (local.get $ga) (i32.shl (local.get $edx) (i32.const 2)))))
                              (local.set $v (call $gl32 (i32.add (local.get $ga) (i32.shl (local.get $ecx) (i32.const 2)))))))))))))))
          (br_if $fallback (i32.eqz (call $d_can (local.get $c))))
          (call $d_charge (local.get $c))
          (global.set $flag_sign_shift (i32.const 31))
          (i32.store (global.get $reg_base) (local.get $v))
          (call $dfold_tick (local.get $id) (i32.const 0))
          (return (i32.const 1))))
      (unreachable))
    (i32.const 0))

  ;; 15/16 the Game Maker 8 collision scans' per-instance loop, at its head
  ;; L (EDI = object index i, EBX = instance j, ESI = instances left, the
  ;; caller's frame at EBP: [ebp+8] notme, [ebp-4] self, [ebp-5] precise,
  ;; the shape's doubles from [ebp+0xC]):
  ;;   L: cmp byte [ebp+8],0; jz A
  ;;      v = read(i, j); cmp v,self; jz N             (notme: skip self)
  ;;   A: v = read(i, j); cmp byte [v+0x108],0; jnz N  (deactivated)
  ;;      push the shape; v = read(i, j); edx = precise; call TEST
  ;;      test al,al; jz N; (hit: read, store, jmp out)
  ;;   N: inc ebx; dec esi; jnz L
  ;;      jmp out                                      (L+len)
  ;; read = the id-11 instance read through [[abs]]; TEST = 17 (line: the
  ;; box of the segment A,B - C,D against the instance's bbox) or 18 (point
  ;; A,B). Natively: every trip that skips, or whose TEST rejects on one of
  ;; its four bbox compares. A trip whose TEST gets past them (a box hit,
  ;; the precise and line-clip paths), a read out of bounds or nil, a NaN in
  ;; the shape, an x87 push into a valid slot, the budget or $GMF_CHUNK stop
  ;; it at L, before that trip; with no trip done it falls back.
  ;; Branches per trip (each read is CALL + 7 + RET = 9, the bounds-checked
  ;; path): skip self 12; deactivated 12 (+10 under notme); TEST rejected
  ;; 24 + t (+10 under notme), t = TEST's Jcc/JMPs before its reject (line:
  ;; per compare 2, +1 for the min/max JMP; point: 1 per compare).
  ;; Reproduced: EAX (0 after a TEST, else the instance), ECX (j; point TEST
  ;; pops its local, the last c0+1 / c4+1), EDX (precise after a TEST, else
  ;; i), EBX, ESI, the inc/dec flags, and the x87: the scratch slot holds the
  ;; last value pushed, its raw shadow dropped, C0-C3 the last compare's,
  ;; TOP written by FNSTSW. Not reproduced: the pushes and TEST's frame
  ;; below ESP (dead), as elsewhere here.
  (func $gmf_coll (param $id i32) (param $entry i32) (result i32)
    (local $ebp i32) (local $j i32) (local $rem i32) (local $i i32)
    (local $nb i32) (local $self i32) (local $prec i32) (local $obj i32) (local $ga i32)
    (local $rowc i32) (local $row i32) (local $v i32) (local $w i32) (local $acc i32)
    (local $k i32) (local $max i32) (local $t i32) (local $cc i32) (local $cx i32)
    (local $p i32) (local $line i32) (local $test i32) (local $ended i32) (local $base i32)
    (local $eax i32) (local $ecx i32) (local $edx i32) (local $fpu i32) (local $fcc i32)
    (local $j1 i32) (local $j2 i32) (local $j3 i32) (local $j4 i32)
    (local $a f64) (local $b f64) (local $c f64) (local $d f64) (local $x f64) (local $fx f64) (local $lastx f64)
    (local $m1 f64) (local $m2 f64) (local $m3 f64) (local $m4 f64)
    (local $gx i32) (local $mpg i32) (local $mwd i32) (local $rpg i32) (local $rwd i32) (local $ipg i32) (local $iwd i32)
    (local.set $line (i32.eq (local.get $id) (i32.const 15)))
    (local.set $mpg (i32.const 1)) (local.set $rpg (i32.const 1)) (local.set $ipg (i32.const 1))
    (global.set $gmf_bad (i32.const 0))
    (local.set $j (i32.load offset=12 (global.get $reg_base)))
    (local.set $ebp (i32.load offset=20 (global.get $reg_base)))
    (local.set $rem (i32.load offset=24 (global.get $reg_base)))
    (local.set $i (i32.load offset=28 (global.get $reg_base)))
    ;; TEST pushes into ST(-1): a valid slot there is a stack overflow
    (local.set $p (i32.and (i32.sub (global.get $fpu_top) (i32.const 1)) (i32.const 7)))
    (if (i32.and (i32.shr_u (global.get $fpu_tag) (local.get $p)) (i32.const 1)) (then (return (i32.const 0))))
    ;; the shape: A,B (point), A,B,C,D (line), from [ebp+0xC]
    (local.set $a (f64.load (gmf-wa (i32.add (local.get $ebp) (i32.const 0x0C)) (i32.const 8) $mpg $mwd)))
    (local.set $b (f64.load (gmf-wa (i32.add (local.get $ebp) (i32.const 0x14)) (i32.const 8) $mpg $mwd)))
    (if (i32.or (f64.ne (local.get $a) (local.get $a)) (f64.ne (local.get $b) (local.get $b))) (then (return (i32.const 0))))
    (if (local.get $line)
      (then
        (local.set $c (f64.load (gmf-wa (i32.add (local.get $ebp) (i32.const 0x1C)) (i32.const 8) $mpg $mwd)))
        (local.set $d (f64.load (gmf-wa (i32.add (local.get $ebp) (i32.const 0x24)) (i32.const 8) $mpg $mwd)))
        (if (i32.or (f64.ne (local.get $c) (local.get $c)) (f64.ne (local.get $d) (local.get $d))) (then (return (i32.const 0))))
        ;; the line TEST's min/max of B,D and of A,C: fld D; fcomp B; jnb
        ;; (D < B: fld D, fstp, jmp) -- then jbe the other way round
        (local.set $j1 (f64.lt (local.get $d) (local.get $b)))
        (local.set $m1 (select (local.get $d) (local.get $b) (local.get $j1)))
        (local.set $j2 (f64.gt (local.get $d) (local.get $b)))
        (local.set $m2 (select (local.get $d) (local.get $b) (local.get $j2)))
        (local.set $j3 (f64.lt (local.get $c) (local.get $a)))
        (local.set $m3 (select (local.get $c) (local.get $a) (local.get $j3)))
        (local.set $j4 (f64.gt (local.get $c) (local.get $a)))
        (local.set $m4 (select (local.get $c) (local.get $a) (local.get $j4)))))
    (local.set $nb (i32.load8_u (gmf-wa (i32.add (local.get $ebp) (i32.const 8)) (i32.const 1) $mpg $mwd)))
    (local.set $base (select (i32.const 10) (i32.const 0) (local.get $nb)))
    (local.set $self (gmf-ld (i32.sub (local.get $ebp) (i32.const 4)) $mpg $mwd))
    (local.set $prec (i32.load8_u (gmf-wa (i32.sub (local.get $ebp) (i32.const 5)) (i32.const 1) $mpg $mwd)))
    ;; the read's row: obj = [[abs]], 0 <= i < length([obj+0x84]); the row's
    ;; count [[obj+0x84]+4i] and its instances [[obj+0x80]+4i]
    (local.set $obj (gmf-ld (gmf-ld (gmf-ld (i32.add (local.get $entry) (i32.const 7)) $mpg $mwd) $mpg $mwd) $mpg $mwd))
    (local.set $ga (gmf-ld (i32.add (local.get $obj) (i32.const 0x84)) $mpg $mwd))
    (if (i32.or (i32.lt_s (local.get $i) (i32.const 0)) (i32.eqz (local.get $ga))) (then (return (i32.const 0))))
    (if (i32.ge_s (local.get $i) (gmf-ld (i32.sub (local.get $ga) (i32.const 4)) $mpg $mwd)) (then (return (i32.const 0))))
    (local.set $rowc (gmf-ld (i32.add (local.get $ga) (i32.shl (local.get $i) (i32.const 2))) $mpg $mwd))
    (local.set $row (gmf-ld (i32.add (gmf-ld (i32.add (local.get $obj) (i32.const 0x80)) $mpg $mwd)
                                     (i32.shl (local.get $i) (i32.const 2))) $mpg $mwd))
    ;; a read $gmf_xl would not vouch for: the guest makes it
    (if (global.get $gmf_bad) (then (return (i32.const 0))))
    (local.set $max (global.get $GMF_CHUNK))
    (block $stop (loop $trip
      (br_if $stop (i32.ge_u (local.get $k) (local.get $max)))
      (br_if $stop (i32.or (i32.lt_s (local.get $j) (i32.const 0)) (i32.ge_s (local.get $j) (local.get $rowc))))
      (local.set $v (gmf-ld (i32.add (local.get $row) (i32.shl (local.get $j) (i32.const 2))) $rpg $rwd))
      (br_if $stop (i32.eqz (local.get $v)))
      (local.set $test (i32.const 0))
      (block $kind
        (if (i32.and (i32.ne (local.get $nb) (i32.const 0)) (i32.eq (local.get $v) (local.get $self)))
          (then (local.set $w (i32.const 12)) (br $kind)))
        (if (i32.load8_u (gmf-wa (i32.add (local.get $v) (i32.const 0x108)) (i32.const 1) $ipg $iwd))
          (then (local.set $w (i32.add (local.get $base) (i32.const 12))) (br $kind)))
        ;; TEST: its four compares (ST0 = the instance's edge, against the
        ;; shape's); the first that rejects ends it
        (local.set $test (i32.const 1))
        (block $rej
          (if (local.get $line)
            (then
              (local.set $x (f64.convert_i32_s (i32.add (gmf-ld (i32.add (local.get $v) (i32.const 0xC0)) $ipg $iwd) (i32.const 1))))
              (local.set $t (i32.add (i32.const 2) (local.get $j1)))
              (local.set $fx (local.get $m1))
              (br_if $rej (f64.le (local.get $x) (local.get $fx)))
              (local.set $x (f64.convert_i32_s (gmf-ld (i32.add (local.get $v) (i32.const 0xB8)) $ipg $iwd)))
              (local.set $t (i32.add (local.get $t) (i32.add (i32.const 2) (local.get $j2))))
              (local.set $fx (local.get $m2))
              (br_if $rej (f64.gt (local.get $x) (local.get $fx)))
              (local.set $x (f64.convert_i32_s (i32.add (gmf-ld (i32.add (local.get $v) (i32.const 0xC4)) $ipg $iwd) (i32.const 1))))
              (local.set $t (i32.add (local.get $t) (i32.add (i32.const 2) (local.get $j3))))
              (local.set $fx (local.get $m3))
              (br_if $rej (f64.le (local.get $x) (local.get $fx)))
              (local.set $x (f64.convert_i32_s (gmf-ld (i32.add (local.get $v) (i32.const 0xBC)) $ipg $iwd)))
              (local.set $t (i32.add (local.get $t) (i32.add (i32.const 2) (local.get $j4))))
              (local.set $fx (local.get $m4))
              (br_if $rej (f64.gt (local.get $x) (local.get $fx)))
              (br $stop)))
          ;; point: c0+1 and b8 against B, c4+1 and bc against A; its local
          ;; (popped into ECX) holds the last c+1
          (local.set $cx (i32.add (gmf-ld (i32.add (local.get $v) (i32.const 0xC0)) $ipg $iwd) (i32.const 1)))
          (local.set $x (f64.convert_i32_s (local.get $cx)))
          (local.set $t (i32.const 1))
          (local.set $fx (local.get $b))
          (br_if $rej (f64.le (local.get $x) (local.get $fx)))
          (local.set $x (f64.convert_i32_s (gmf-ld (i32.add (local.get $v) (i32.const 0xB8)) $ipg $iwd)))
          (local.set $t (i32.const 2))
          (br_if $rej (f64.gt (local.get $x) (local.get $fx)))
          (local.set $cx (i32.add (gmf-ld (i32.add (local.get $v) (i32.const 0xC4)) $ipg $iwd) (i32.const 1)))
          (local.set $x (f64.convert_i32_s (local.get $cx)))
          (local.set $t (i32.const 3))
          (local.set $fx (local.get $a))
          (br_if $rej (f64.le (local.get $x) (local.get $fx)))
          (local.set $x (f64.convert_i32_s (gmf-ld (i32.add (local.get $v) (i32.const 0xBC)) $ipg $iwd)))
          (local.set $t (i32.const 4))
          (br_if $rej (f64.gt (local.get $x) (local.get $fx)))
          (br $stop))
        (local.set $w (i32.add (i32.add (local.get $base) (i32.const 24)) (local.get $t))))
      ;; trip k+1 runs only if its reads were good and the threaded loop
      ;; would get through it: its branches up to the back edge (which the
      ;; resume's transfer charges)
      (br_if $stop (global.get $gmf_bad))
      (if (global.get $branch_clock)
        (then (br_if $stop (i32.lt_s (global.get $block_budget)
                                     (i32.sub (i32.add (local.get $acc) (local.get $w)) (i32.const 1))))))
      (local.set $acc (i32.add (local.get $acc) (local.get $w)))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (if (local.get $test)
        (then
          (local.set $eax (i32.const 0))
          (local.set $ecx (select (local.get $j) (local.get $cx) (local.get $line)))
          (local.set $edx (local.get $prec))
          (local.set $fpu (i32.const 1))
          ;; FCOMP's C3/C2/C0 (ordered: no NaN reaches here)
          (local.set $fcc (select (i32.const 0x0100) (select (i32.const 0) (i32.const 0x4000) (f64.gt (local.get $x) (local.get $fx)))
                                  (f64.lt (local.get $x) (local.get $fx))))
          (local.set $lastx (local.get $x)))
        (else
          (local.set $eax (local.get $v))
          (local.set $ecx (local.get $j))
          (local.set $edx (local.get $i))))
      (local.set $j (i32.add (local.get $j) (i32.const 1)))
      (local.set $rem (i32.sub (local.get $rem) (i32.const 1)))
      (if (i32.eqz (local.get $rem)) (then (local.set $ended (i32.const 1)) (br $stop)))
      (br $trip)))
    (if (i32.eqz (local.get $k)) (then (return (i32.const 0))))
    (i32.store (global.get $reg_base) (local.get $eax))
    (i32.store offset=4 (global.get $reg_base) (local.get $ecx))
    (i32.store offset=8 (global.get $reg_base) (local.get $edx))
    (i32.store offset=12 (global.get $reg_base) (local.get $j))
    (i32.store offset=24 (global.get $reg_base) (local.get $rem))
    ;; test al,al / cmp (CF clear either way), inc ebx, dec esi
    (call $set_flags_logic (i32.const 0))
    (call $set_flags_inc (i32.sub (local.get $j) (i32.const 1)) (local.get $j))
    (call $set_flags_dec (i32.add (local.get $rem) (i32.const 1)) (local.get $rem))
    (if (local.get $fpu)
      (then
        (if (global.get $mmx_pend) (then (call $mmx_flush)))   ;; 06c lazy MMX image
        (call $fpu_set_phys (local.get $p) (local.get $lastx))
        (global.set $fpu_sw (i32.or (i32.and (i32.or (i32.and (global.get $fpu_sw) (i32.const 0xB8FF)) (local.get $fcc))
                                             (i32.const 0xC7FF))
                                    (i32.shl (global.get $fpu_top) (i32.const 11))))))
    (call $d_charge (i32.sub (local.get $acc) (i32.const 1)))
    (global.set $gmf_ctrips (i32.add (global.get $gmf_ctrips) (local.get $k)))
    (if (local.get $ended)
      (then
        (call $dfold_tick (local.get $id) (i32.const 0))
        (return (i32.add (local.get $entry) (call $d_len (local.get $id))))))
    (if (local.get $line)
      (then (global.set $gmf_p15 (i32.add (global.get $gmf_p15) (i32.const 1))))
      (else (global.set $gmf_p16 (i32.add (global.get $gmf_p16) (i32.const 1)))))
    (call $dfold_partial_tick)
    (local.get $entry))

  ;; 24 the Game Maker 8 object-filter instance loop, at its head L (ESI =
  ;; instance index i, EDI = instances left, EBX = object t; Spelunky
  ;; 0x55cd98, inside a builtin that clears every matching instance's byte
  ;; +0x109):
  ;;   L: v = R(i); cmp t,[v+0xCC]; jz M          (v's object is t)
  ;;      v = R(i); eax = [v+0xD0]; edx = t; call P; test al,al; jz N
  ;;   M: v = R(i); mov byte [v+0x109],0
  ;;   N: inc esi; dec edi; jnz L
  ;;      jmp out                                  (L+len)
  ;; R = the instance-list read 28 on [[abs]] (in range: CALL jl jge RET =
  ;; 4, ECX = EAX = v, EDX = i, CF of its cmp i,count = 1); P = the parent
  ;; test 25: s = [o+0x14]; s < 0 -> 0; s = t -> 1; exists(s) (26) ->
  ;; P(get(s)) (27), else 0. Branches per P: s < 0 2, s = t 4, s past the
  ;; table 8, a nil table entry 9, a step to the parent 14 + its own. Per
  ;; trip: M directly 10, through P 16 + P, rejected by P 12 + P.
  ;; Natively: every trip. A read out of range or nil, a parent chain past
  ;; $GMF_PARENT_MAX, a read $gmf_xl will not vouch for, the budget or
  ;; $GMF_CHUNK stop it at L before that trip (with no trip done it falls
  ;; back); a code write by the byte store stops it after that trip.
  ;; Reproduced: EAX, ECX, EDX (P leaves t, or the table base after a nil
  ;; entry), ESI, EDI, the byte stores, the flags (dec edi, CF of the trip's
  ;; last cmp/test). Not reproduced: the CALLs' and P's pushes below ESP
  ;; (dead), as elsewhere here.
  (func $gmf_ofl (param $entry i32) (result i32)
    (local $i i32) (local $rem i32) (local $t i32) (local $glob i32)
    (local $lst i32) (local $v i32) (local $o i32) (local $s i32) (local $e i32)
    (local $ocnt i32) (local $otab i32) (local $c i32) (local $w i32) (local $res i32)
    (local $depth i32) (local $pedx i32) (local $acc i32) (local $k i32) (local $max i32)
    (local $eax i32) (local $ecx i32) (local $edx i32) (local $cf i32) (local $ended i32) (local $inval i32)
    (local $gx i32) (local $lpg i32) (local $lwd i32) (local $ipg i32) (local $iwd i32) (local $opg i32) (local $owd i32)
    (local.set $lpg (i32.const 1)) (local.set $ipg (i32.const 1)) (local.set $opg (i32.const 1))
    (global.set $gmf_bad (i32.const 0))
    (local.set $t (i32.load offset=12 (global.get $reg_base)))
    (local.set $i (i32.load offset=24 (global.get $reg_base)))
    (local.set $rem (i32.load offset=28 (global.get $reg_base)))
    ;; the absolutes: the instance list's global (L+1) and the object
    ;; table's count and base (exists +6 / +0xE, checked equal to get's)
    (local.set $glob (call $gl32 (i32.add (local.get $entry) (i32.const 0x01))))
    (local.set $c (call $d_rel (call $d_rel (local.get $entry) (i32.const 0x2D)) (i32.const 0x1C)))
    (local.set $ocnt (call $gl32 (i32.add (local.get $c) (i32.const 0x06))))
    (local.set $otab (call $gl32 (i32.add (local.get $c) (i32.const 0x0E))))
    (local.set $inval (global.get $cache_inval_hits))
    (local.set $max (global.get $GMF_CHUNK))
    (block $stop (loop $trip
      (br_if $stop (i32.ge_u (local.get $k) (local.get $max)))
      ;; R(i): the list [[abs]], 0 <= i < [list+0x70], v = [[list+0x74]+4i]
      (local.set $lst (gmf-ld (gmf-ld (local.get $glob) $lpg $lwd) $lpg $lwd))
      (br_if $stop (i32.lt_s (local.get $i) (i32.const 0)))
      (br_if $stop (i32.ge_s (local.get $i) (gmf-ld (i32.add (local.get $lst) (i32.const 0x70)) $lpg $lwd)))
      (local.set $v (gmf-ld (i32.add (gmf-ld (i32.add (local.get $lst) (i32.const 0x74)) $lpg $lwd)
                                     (i32.shl (local.get $i) (i32.const 2))) $lpg $lwd))
      (br_if $stop (global.get $gmf_bad))
      (br_if $stop (i32.eqz (local.get $v)))
      (local.set $res (i32.eq (gmf-ld (i32.add (local.get $v) (i32.const 0xCC)) $ipg $iwd) (local.get $t)))
      (local.set $w (i32.const 10))
      (if (i32.eqz (local.get $res))
        (then
          ;; P(o), o = [v+0xD0]: the chain of parents, natively
          (local.set $o (gmf-ld (i32.add (local.get $v) (i32.const 0xD0)) $ipg $iwd))
          (local.set $c (i32.const 0))
          (local.set $depth (i32.const 0))
          (local.set $pedx (local.get $t))
          (block $pd (loop $pl
            (br_if $stop (i32.eqz (local.get $o)))
            (local.set $s (gmf-ld (i32.add (local.get $o) (i32.const 0x14)) $opg $owd))
            (if (i32.lt_s (local.get $s) (i32.const 0))
              (then (local.set $c (i32.add (local.get $c) (i32.const 2))) (br $pd)))
            (if (i32.eq (local.get $s) (local.get $t))
              (then (local.set $c (i32.add (local.get $c) (i32.const 4))) (local.set $res (i32.const 1)) (br $pd)))
            (if (i32.ge_s (local.get $s) (gmf-ld (local.get $ocnt) $opg $owd))
              (then (local.set $c (i32.add (local.get $c) (i32.const 8))) (br $pd)))
            (local.set $e (gmf-ld (i32.add (gmf-ld (local.get $otab) $opg $owd) (i32.shl (local.get $s) (i32.const 2))) $opg $owd))
            (if (i32.eqz (local.get $e))
              (then (local.set $c (i32.add (local.get $c) (i32.const 9)))
                    (local.set $pedx (gmf-ld (local.get $otab) $opg $owd))
                    (br $pd)))
            (local.set $c (i32.add (local.get $c) (i32.const 14)))
            (local.set $depth (i32.add (local.get $depth) (i32.const 1)))
            (br_if $stop (i32.gt_u (local.get $depth) (global.get $GMF_PARENT_MAX)))
            (local.set $o (local.get $e))
            (br $pl)))
          (local.set $w (i32.add (local.get $c) (select (i32.const 16) (i32.const 12) (local.get $res))))))
      ;; trip k+1 runs only if its reads were good and the threaded loop
      ;; would get through it: its branches up to the back edge (which the
      ;; resume's transfer charges)
      (br_if $stop (global.get $gmf_bad))
      (if (global.get $branch_clock)
        (then (br_if $stop (i32.lt_s (global.get $block_budget)
                                     (i32.sub (i32.add (local.get $acc) (local.get $w)) (i32.const 1))))))
      (local.set $acc (i32.add (local.get $acc) (local.get $w)))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (local.set $ecx (local.get $v))
      (if (local.get $res)
        (then
          (local.set $eax (local.get $v))
          (local.set $edx (local.get $i))
          (local.set $cf (i32.const 1))
          (call $gs8 (i32.add (local.get $v) (i32.const 0x109)) (i32.const 0)))
        (else
          (local.set $eax (i32.const 0))
          (local.set $edx (local.get $pedx))
          (local.set $cf (i32.const 0))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (local.set $rem (i32.sub (local.get $rem) (i32.const 1)))
      (if (i32.eqz (local.get $rem)) (then (local.set $ended (i32.const 1)) (br $stop)))
      ;; a store that reached code: the threaded loop takes it from here
      (br_if $stop (i32.ne (global.get $cache_inval_hits) (local.get $inval)))
      (br $trip)))
    (if (i32.eqz (local.get $k)) (then (return (i32.const 0))))
    (i32.store (global.get $reg_base) (local.get $eax))
    (i32.store offset=4 (global.get $reg_base) (local.get $ecx))
    (i32.store offset=8 (global.get $reg_base) (local.get $edx))
    (i32.store offset=24 (global.get $reg_base) (local.get $i))
    (i32.store offset=28 (global.get $reg_base) (local.get $rem))
    ;; CF: the read's cmp i,count (1) or test al,al (0); inc esi and dec edi
    ;; keep it, dec edi sets the rest
    (if (local.get $cf)
      (then (call $set_flags_sub (i32.const 0) (i32.const 1) (i32.const -1)))
      (else (call $set_flags_logic (i32.const 0))))
    (call $set_flags_dec (i32.add (local.get $rem) (i32.const 1)) (local.get $rem))
    (call $d_charge (i32.sub (local.get $acc) (i32.const 1)))
    (global.set $gmf_otrips (i32.add (global.get $gmf_otrips) (local.get $k)))
    (if (local.get $ended)
      (then
        (call $dfold_tick (i32.const 24) (i32.const 0))
        (return (i32.add (local.get $entry) (call $d_len (i32.const 24))))))
    (global.set $gmf_p24 (i32.add (global.get $gmf_p24) (i32.const 1)))
    (call $dfold_partial_tick)
    (local.get $entry))

  ;; 19/20/21 the Game Maker 8 collision-event pass (Spelunky 0x539bb4): for
  ;; every pair (a, b) of the pair list [[P]] (8 bytes each), every instance
  ;; A of a that is not deactivated, every instance B of b (from A's own index
  ;; on when a = b), the instance-pair box test; a pass fires the events.
  ;; Frame: [esp] i (A's index), [esp+4] p, [esp+8] a, [esp+0xC] b,
  ;; [esp+0x10] pairs left, [esp+0x14] A's left; registers ESI = A, EDI = B's
  ;; index, EBP = B's left. With R1 = the 1-D read 13 and R2 = the 2-D read
  ;; 12, both on the instance table [[T]]:
  ;;   O (+0x24): a = pair[p].a; b = pair[p].b; eax = R1(a); dec; test; jl OT
  ;;      [esp+0x14] = eax+1; [esp] = 0                        (falls into M)
  ;;   M (+0x6E): esi = R2(a, i); cmp byte [esi+0x108],0; jnz MT
  ;;      ebp = R1(b); dec; test; jl MT; inc ebp; xor edi,edi    (falls into I)
  ;;   I (+0xAE): mov eax,a; cmp eax,b; jnz X; cmp edi,i; jl IT
  ;;   X: ebx = R2(b, edi); cl = 1; call TEST(esi, ebx); test al,al; jz IT
  ;;      (a pass: the events)
  ;;   IT: inc edi; dec ebp; jnz I
  ;;   MT: inc [esp]; dec [esp+0x14]; jnz M
  ;;   OT: inc [esp+4]; dec [esp+0x10]; jnz O
  ;;   (+0x260: the epilogue)
  ;; TEST (22) rejects, before its precise path, when A's right+1 <= B's
  ;; left, B's right+1 <= A's left, the same for bottom / top (signed, bbox
  ;; at +0xB8 l, +0xBC t, +0xC0 r, +0xC4 b), A = B, or either deactivated.
  ;; Natively: everything but a test that gets past those seven (the guest
  ;; then runs the trip), a nil or out-of-row instance (its access faults),
  ;; a read $gmf_xl will not vouch for, the budget and $GMF_CHUNK.
  ;;
  ;; The work is cut into units, head to head, each ending on a branch (a
  ;; head reached by falling through is no block start, so no unit ends
  ;; there: O runs on into M, M into I's first trip). A unit is all or
  ;; nothing: the fold stops at the head before one it cannot finish or the
  ;; budget does not cover, with no unit done it falls back. Branches: R1 3
  ;; (index < 0) or 7, R2 9 (in-bounds; the only one taken), TEST 2 + the
  ;; Jccs up to its reject (1-7); O 1 + R1; M R2 + 1, + R1 + 1; I 1 (a != b)
  ;; or 2, 3 for a skipped pair, + R2 + TEST + 1 + 1; each tail 1.
  ;; Reproduced: EAX-EBP (TEST pops ECX with its result byte zeroed into
  ;; EDX), the frame's six dwords, the last inc/dec's flags over the CF of
  ;; the compare or test before them. No x87 on these paths. Not
  ;; reproduced: the calls' pushes below ESP (dead), as elsewhere here.
  ;; 0 <= x < lenc ? count [ct+4x] (and its row [rt+4x] when there are any)
  (defmacro (cev-obj $X $CNT $ROW)
    (block
      (local.set $CNT (i32.const 0))
      (local.set $ROW (i32.const 0))
      (if (i32.and (i32.ge_s $X (i32.const 0)) (i32.lt_s $X (local.get $lenc)))
        (then
          (local.set $CNT (gmf-ld (i32.add (local.get $ct) (i32.shl $X (i32.const 2))) $mpg $mwd))
          (if (i32.gt_s (local.get $CNT) (i32.const 0))
            (then (local.set $ROW (gmf-ld (i32.add (local.get $rt) (i32.shl $X (i32.const 2))) $mpg $mwd))))))))
  (defmacro (cev-commit)
    (block
      (local.set $c_eax (local.get $eax)) (local.set $c_ebx (local.get $ebx)) (local.set $c_ecx (local.get $ecx))
      (local.set $c_edx (local.get $edx)) (local.set $c_esi (local.get $esi)) (local.set $c_edi (local.get $edi))
      (local.set $c_ebp (local.get $ebp)) (local.set $c_i (local.get $i)) (local.set $c_p (local.get $p))
      (local.set $c_a (local.get $a)) (local.set $c_b (local.get $b)) (local.set $c_prem (local.get $prem))
      (local.set $c_arem (local.get $arem)) (local.set $c_cf (local.get $cf)) (local.set $c_fi (local.get $fi))
      (local.set $c_fd (local.get $fd)) (local.set $c_lvl (local.get $lvl))))
  (func $gmf_cev (param $id i32) (param $entry i32) (result i32)
    (local $gx i32)
    (local $mpg i32) (local $mwd i32) (local $rpg i32) (local $rwd i32) (local $qpg i32) (local $qwd i32)
    (local $apg i32) (local $awd i32) (local $bpg i32) (local $bwd i32)
    (local $base i32) (local $esp i32) (local $obj i32) (local $ct i32) (local $rt i32) (local $lenc i32) (local $pl i32)
    (local $eax i32) (local $ebx i32) (local $ecx i32) (local $edx i32) (local $esi i32) (local $edi i32) (local $ebp i32)
    (local $i i32) (local $p i32) (local $a i32) (local $b i32) (local $prem i32) (local $arem i32)
    (local $cf i32) (local $fi i32) (local $fd i32)
    (local $c_eax i32) (local $c_ebx i32) (local $c_ecx i32) (local $c_edx i32) (local $c_esi i32) (local $c_edi i32)
    (local $c_ebp i32) (local $c_i i32) (local $c_p i32) (local $c_a i32) (local $c_b i32) (local $c_prem i32)
    (local $c_arem i32) (local $c_cf i32) (local $c_fi i32) (local $c_fd i32) (local $c_lvl i32)
    (local $i0 i32) (local $p0 i32) (local $a0 i32) (local $b0 i32) (local $prem0 i32) (local $arem0 i32)
    (local $lvl i32) (local $m i32) (local $w i32) (local $acc i32) (local $units i32)
    (local $wm i32) (local $wp i32) (local $tm i32) (local $tp i32)
    (local $cnta i32) (local $rowa i32) (local $cntb i32) (local $rowb i32) (local $v i32) (local $k i32)
    (local.set $base (i32.sub (local.get $entry) (call $d_cev_off (local.get $id))))
    (local.set $lvl (select (i32.const 1) (select (i32.const 2) (i32.const 3) (i32.eq (local.get $id) (i32.const 20)))
                            (i32.eq (local.get $id) (i32.const 19))))
    (local.set $eax (i32.load (global.get $reg_base)))
    (local.set $ecx (i32.load offset=4 (global.get $reg_base)))
    (local.set $edx (i32.load offset=8 (global.get $reg_base)))
    (local.set $ebx (i32.load offset=12 (global.get $reg_base)))
    (local.set $esp (i32.load offset=16 (global.get $reg_base)))
    (local.set $ebp (i32.load offset=20 (global.get $reg_base)))
    (local.set $esi (i32.load offset=24 (global.get $reg_base)))
    (local.set $edi (i32.load offset=28 (global.get $reg_base)))
    (local.set $mpg (i32.const 1)) (local.set $rpg (i32.const 1)) (local.set $qpg (i32.const 1))
    (local.set $apg (i32.const 1)) (local.set $bpg (i32.const 1))
    (global.set $gmf_bad (i32.const 0))
    (local.set $i (gmf-ld (local.get $esp) $mpg $mwd))
    (local.set $p (gmf-ld (i32.add (local.get $esp) (i32.const 4)) $mpg $mwd))
    (local.set $a (gmf-ld (i32.add (local.get $esp) (i32.const 8)) $mpg $mwd))
    (local.set $b (gmf-ld (i32.add (local.get $esp) (i32.const 0x0C)) $mpg $mwd))
    (local.set $prem (gmf-ld (i32.add (local.get $esp) (i32.const 0x10)) $mpg $mwd))
    (local.set $arem (gmf-ld (i32.add (local.get $esp) (i32.const 0x14)) $mpg $mwd))
    (local.set $i0 (local.get $i)) (local.set $p0 (local.get $p)) (local.set $a0 (local.get $a))
    (local.set $b0 (local.get $b)) (local.set $prem0 (local.get $prem)) (local.set $arem0 (local.get $arem))
    ;; the pair list [[P]] and the instance table's object [[T]] (both
    ;; globals out of the code, which is registered), its counts ct =
    ;; [obj+0x7C] (a dynarray: length at -4, nil = 0) and rows rt = [obj+0x78]
    (local.set $pl (gmf-ld (gmf-ld (gmf-ld (i32.add (local.get $base) (i32.const 0x25)) $mpg $mwd) $mpg $mwd) $mpg $mwd))
    (local.set $obj (gmf-ld (gmf-ld (gmf-ld (i32.add (local.get $base) (i32.const 0x4A)) $mpg $mwd) $mpg $mwd) $mpg $mwd))
    (local.set $ct (gmf-ld (i32.add (local.get $obj) (i32.const 0x7C)) $mpg $mwd))
    (if (local.get $ct) (then (local.set $lenc (gmf-ld (i32.sub (local.get $ct) (i32.const 4)) $mpg $mwd))))
    (local.set $rt (gmf-ld (i32.add (local.get $obj) (i32.const 0x78)) $mpg $mwd))
    (if (i32.ge_u (local.get $lvl) (i32.const 2))
      (then (cev-obj (local.get $a) $cnta $rowa) (cev-obj (local.get $b) $cntb $rowb)))
    (if (global.get $gmf_bad) (then (return (i32.const 0))))
    (cev-commit)
    (block $stop
      (loop $unit
        (br_if $stop (i32.ge_u (local.get $units) (global.get $GMF_CHUNK)))
        (local.set $w (i32.const 0)) (local.set $wm (i32.const 0)) (local.set $wp (i32.const 0))
        (local.set $m (local.get $lvl))
        (block $end
          (loop $step
            (if (i32.eq (local.get $m) (i32.const 1))
              (then
                ;; O: pair p, a's instance count
                (local.set $v (i32.add (local.get $pl) (i32.shl (local.get $p) (i32.const 3))))
                (local.set $a (gmf-ld (local.get $v) $mpg $mwd))
                (local.set $b (gmf-ld (i32.add (local.get $v) (i32.const 4)) $mpg $mwd))
                (cev-obj (local.get $a) $cnta $rowa)
                (cev-obj (local.get $b) $cntb $rowb)
                (local.set $w (i32.add (local.get $w)
                  (i32.add (select (i32.const 3) (i32.const 7) (i32.lt_s (local.get $a) (i32.const 0))) (i32.const 1))))
                (local.set $edx (local.get $a))
                (if (i32.lt_s (i32.sub (local.get $cnta) (i32.const 1)) (i32.const 0))
                  (then (local.set $eax (i32.sub (local.get $cnta) (i32.const 1)))
                        (local.set $cf (i32.const 0)) (local.set $m (i32.const 5)))
                  (else (local.set $eax (local.get $cnta)) (local.set $arem (local.get $cnta))
                        (local.set $i (i32.const 0)) (local.set $m (i32.const 2))))
                (br $step)))
            (if (i32.eq (local.get $m) (i32.const 2))
              (then
                ;; M: A = instance i of a (in its row, not nil)
                (br_if $stop (i32.or (i32.lt_s (local.get $i) (i32.const 0)) (i32.ge_s (local.get $i) (local.get $cnta))))
                (local.set $v (gmf-ld (i32.add (local.get $rowa) (i32.shl (local.get $i) (i32.const 2))) $rpg $rwd))
                (br_if $stop (i32.eqz (local.get $v)))
                (local.set $esi (local.get $v)) (local.set $eax (local.get $v))
                (local.set $ecx (local.get $i)) (local.set $edx (local.get $a))
                (local.set $wm (i32.add (local.get $wm) (i32.const 1)))
                (local.set $w (i32.add (local.get $w) (i32.const 10)))
                (if (i32.load8_u (gmf-wa (i32.add (local.get $v) (i32.const 0x108)) (i32.const 1) $apg $awd))
                  (then (local.set $cf (i32.const 0)) (local.set $m (i32.const 4)) (br $step)))
                ;; b's instance count
                (local.set $w (i32.add (local.get $w)
                  (i32.add (select (i32.const 3) (i32.const 7) (i32.lt_s (local.get $b) (i32.const 0))) (i32.const 1))))
                (local.set $edx (local.get $b)) (local.set $eax (local.get $cntb))
                (local.set $ebp (i32.sub (local.get $cntb) (i32.const 1)))
                (if (i32.lt_s (local.get $ebp) (i32.const 0))
                  (then (local.set $cf (i32.const 0)) (local.set $m (i32.const 4)) (br $step)))
                (local.set $ebp (local.get $cntb)) (local.set $edi (i32.const 0))
                (local.set $m (i32.const 3))
                (br $step)))
            (if (i32.eq (local.get $m) (i32.const 3))
              (then
                ;; I: the pair (A, instance edi of b)
                (local.set $eax (local.get $a))
                (block $next
                  (if (i32.eq (local.get $a) (local.get $b))
                    (then
                      (local.set $w (i32.add (local.get $w) (i32.const 1)))
                      (if (i32.lt_s (local.get $edi) (local.get $i))
                        (then (local.set $w (i32.add (local.get $w) (i32.const 1)))
                              (local.set $cf (i32.lt_u (local.get $edi) (local.get $i)))
                              (br $next)))))
                  (local.set $w (i32.add (local.get $w) (i32.const 1)))
                  (br_if $stop (i32.or (i32.lt_s (local.get $edi) (i32.const 0)) (i32.ge_s (local.get $edi) (local.get $cntb))))
                  (local.set $v (gmf-ld (i32.add (local.get $rowb) (i32.shl (local.get $edi) (i32.const 2))) $qpg $qwd))
                  (br_if $stop (i32.eqz (local.get $v)))
                  (local.set $ebx (local.get $v))
                  (local.set $ecx (i32.or (i32.and (local.get $edi) (i32.const 0xFFFFFF00)) (i32.const 1)))
                  ;; TEST(A = esi, B = v): the first of its seven rejects
                  (block $rej
                    (local.set $k (i32.const 1))
                    (br_if $rej (i32.le_s (i32.add (gmf-ld (i32.add (local.get $esi) (i32.const 0xC0)) $apg $awd) (i32.const 1))
                                          (gmf-ld (i32.add (local.get $v) (i32.const 0xB8)) $bpg $bwd)))
                    (local.set $k (i32.const 2))
                    (br_if $rej (i32.le_s (i32.add (gmf-ld (i32.add (local.get $v) (i32.const 0xC0)) $bpg $bwd) (i32.const 1))
                                          (gmf-ld (i32.add (local.get $esi) (i32.const 0xB8)) $apg $awd)))
                    (local.set $k (i32.const 3))
                    (br_if $rej (i32.le_s (i32.add (gmf-ld (i32.add (local.get $esi) (i32.const 0xC4)) $apg $awd) (i32.const 1))
                                          (gmf-ld (i32.add (local.get $v) (i32.const 0xBC)) $bpg $bwd)))
                    (local.set $k (i32.const 4))
                    (br_if $rej (i32.le_s (i32.add (gmf-ld (i32.add (local.get $v) (i32.const 0xC4)) $bpg $bwd) (i32.const 1))
                                          (gmf-ld (i32.add (local.get $esi) (i32.const 0xBC)) $apg $awd)))
                    (local.set $k (i32.const 5))
                    (br_if $rej (i32.eq (local.get $v) (local.get $esi)))
                    (local.set $k (i32.const 6))
                    (br_if $rej (i32.load8_u (gmf-wa (i32.add (local.get $esi) (i32.const 0x108)) (i32.const 1) $apg $awd)))
                    (local.set $k (i32.const 7))
                    (br_if $rej (i32.load8_u (gmf-wa (i32.add (local.get $v) (i32.const 0x108)) (i32.const 1) $bpg $bwd)))
                    ;; past them: the precise test, the guest's
                    (br $stop))
                  (local.set $eax (i32.const 0))
                  (local.set $edx (i32.and (local.get $edi) (i32.const 0xFFFFFF00)))
                  (local.set $w (i32.add (local.get $w) (i32.add (i32.const 12) (local.get $k))))
                  (local.set $wp (i32.add (local.get $wp) (i32.const 1)))
                  (local.set $cf (i32.const 0)))
                ;; IT
                (local.set $fi (local.get $edi)) (local.set $edi (i32.add (local.get $edi) (i32.const 1)))
                (local.set $fd (local.get $ebp)) (local.set $ebp (i32.sub (local.get $ebp) (i32.const 1)))
                (local.set $w (i32.add (local.get $w) (i32.const 1)))
                (if (local.get $ebp) (then (local.set $lvl (i32.const 3)) (br $end)))
                (local.set $m (i32.const 4))
                (br $step)))
            (if (i32.eq (local.get $m) (i32.const 4))
              (then
                ;; MT
                (local.set $fi (local.get $i)) (local.set $i (i32.add (local.get $i) (i32.const 1)))
                (local.set $fd (local.get $arem)) (local.set $arem (i32.sub (local.get $arem) (i32.const 1)))
                (local.set $w (i32.add (local.get $w) (i32.const 1)))
                (if (local.get $arem) (then (local.set $lvl (i32.const 2)) (br $end)))
                (local.set $m (i32.const 5))
                (br $step)))
            ;; OT
            (local.set $fi (local.get $p)) (local.set $p (i32.add (local.get $p) (i32.const 1)))
            (local.set $fd (local.get $prem)) (local.set $prem (i32.sub (local.get $prem) (i32.const 1)))
            (local.set $w (i32.add (local.get $w) (i32.const 1)))
            (local.set $lvl (select (i32.const 1) (i32.const 0) (i32.ne (local.get $prem) (i32.const 0))))))
        ;; a whole unit: kept only if every read was good and the budget
        ;; covers its branches up to the head (whose transfer the resume
        ;; charges)
        (br_if $stop (global.get $gmf_bad))
        (if (global.get $branch_clock)
          (then (br_if $stop (i32.lt_s (global.get $block_budget)
                                       (i32.sub (i32.add (local.get $acc) (local.get $w)) (i32.const 1))))))
        (local.set $acc (i32.add (local.get $acc) (local.get $w)))
        (local.set $units (i32.add (local.get $units) (i32.const 1)))
        (local.set $tm (i32.add (local.get $tm) (local.get $wm)))
        (local.set $tp (i32.add (local.get $tp) (local.get $wp)))
        (cev-commit)
        (br_if $stop (i32.eqz (local.get $lvl)))
        (br $unit)))
    (if (i32.eqz (local.get $units)) (then (return (i32.const 0))))
    (i32.store (global.get $reg_base) (local.get $c_eax))
    (i32.store offset=4 (global.get $reg_base) (local.get $c_ecx))
    (i32.store offset=8 (global.get $reg_base) (local.get $c_edx))
    (i32.store offset=12 (global.get $reg_base) (local.get $c_ebx))
    (i32.store offset=20 (global.get $reg_base) (local.get $c_ebp))
    (i32.store offset=24 (global.get $reg_base) (local.get $c_esi))
    (i32.store offset=28 (global.get $reg_base) (local.get $c_edi))
    (if (i32.ne (local.get $c_i) (local.get $i0)) (then (call $gs32 (local.get $esp) (local.get $c_i))))
    (if (i32.ne (local.get $c_p) (local.get $p0)) (then (call $gs32 (i32.add (local.get $esp) (i32.const 4)) (local.get $c_p))))
    (if (i32.ne (local.get $c_a) (local.get $a0)) (then (call $gs32 (i32.add (local.get $esp) (i32.const 8)) (local.get $c_a))))
    (if (i32.ne (local.get $c_b) (local.get $b0)) (then (call $gs32 (i32.add (local.get $esp) (i32.const 0x0C)) (local.get $c_b))))
    (if (i32.ne (local.get $c_prem) (local.get $prem0))
      (then (call $gs32 (i32.add (local.get $esp) (i32.const 0x10)) (local.get $c_prem))))
    (if (i32.ne (local.get $c_arem) (local.get $arem0))
      (then (call $gs32 (i32.add (local.get $esp) (i32.const 0x14)) (local.get $c_arem))))
    ;; the CF of the compare / test before the last inc/dec pair, then them
    (if (local.get $c_cf)
      (then (call $set_flags_sub (i32.const 0) (i32.const 1) (i32.const -1)))
      (else (call $set_flags_logic (i32.const 0))))
    (call $set_flags_inc (local.get $c_fi) (i32.add (local.get $c_fi) (i32.const 1)))
    (call $set_flags_dec (local.get $c_fd) (i32.sub (local.get $c_fd) (i32.const 1)))
    (global.set $flag_sign_shift (i32.const 31))
    (call $d_charge (i32.sub (local.get $acc) (i32.const 1)))
    (global.set $gmf_eunits (i32.add (global.get $gmf_eunits) (local.get $units)))
    (global.set $gmf_emid (i32.add (global.get $gmf_emid) (local.get $tm)))
    (global.set $gmf_epairs (i32.add (global.get $gmf_epairs) (local.get $tp)))
    (if (i32.eqz (local.get $c_lvl))
      (then
        (call $dfold_tick (local.get $id) (i32.const 0))
        (return (i32.add (local.get $base) (i32.const 0x260)))))
    (if (i32.eq (local.get $id) (i32.const 19)) (then (global.set $gmf_p19 (i32.add (global.get $gmf_p19) (i32.const 1)))))
    (if (i32.eq (local.get $id) (i32.const 20)) (then (global.set $gmf_p20 (i32.add (global.get $gmf_p20) (i32.const 1)))))
    (if (i32.eq (local.get $id) (i32.const 21)) (then (global.set $gmf_p21 (i32.add (global.get $gmf_p21) (i32.const 1)))))
    (call $dfold_partial_tick)
    (i32.add (local.get $base)
      (select (i32.const 0x24) (select (i32.const 0x6E) (i32.const 0xAE) (i32.eq (local.get $c_lvl) (i32.const 2)))
              (i32.eq (local.get $c_lvl) (i32.const 1)))))

  ;; One helper call at $entry (op = id | form bits): 0 when it ran natively
  ;; and the body's RET is all that is left; else the EIP to resume the guest
  ;; at (a partial path or the fallback, its blocks and tick already charged).
  ;; A macro over the caller's locals ($op $entry and the ones declared
  ;; below), expanded twice so neither caller pays a call or a $SVC test:
  ;; $th_delphi_rtti (threaded, $SVC = 0) and $dfold_run (07d $uop_dfold, a
  ;; uop program's service op, $SVC = 1). With $SVC, every path that is not
  ;; native -- partial, fallback, GM -- answers 1 instead, before it writes,
  ;; ticks or charges anything, and the program leaves at $entry so that the
  ;; threaded op below takes that path itself.
  (defmacro (dfold-body $SVC)
    (block $dfold_out (result i32)
      (local.set $id (i32.and (local.get $op) (i32.const 0xFF)))
      (local.set $eax (i32.load (global.get $reg_base)))
      (local.set $ecx (i32.load offset=4 (global.get $reg_base)))
      (local.set $edx (i32.load offset=8 (global.get $reg_base)))
      ;; every exit that is not a RET resumes at $entry (the GM paths set it)
      (block $resume
      (block $fallback
        ;; Signature-checked counted byte comparison; no source/refcount stores.
        (if (i32.eq (local.get $id) (i32.const 29))
          (then (br_if $fallback (i32.eqz (call $d_lstrcmp (local.get $eax) (local.get $edx) (local.get $ecx))))
                (call $dfold_tick (local.get $id) (i32.const 0))
                (br $dfold_out (i32.const 0))))
        ;; the GM fold ($gmf_run, its own function so this handler stays the
        ;; Delphi paths' size): 0 fall back, 1 done (the RET op follows), 2 not
        ;; this call's (the Delphi path below), else the EIP to resume at
        (if (i32.or (i32.ge_u (local.get $id) (i32.const 10))
                    (i32.ne (i32.and (local.get $op) (i32.const 0x400)) (i32.const 0)))
          (then
            (if $SVC (then (br $dfold_out (i32.const 1))))
            (local.set $c (call $gmf_run (local.get $op) (local.get $entry)))
            (br_if $fallback (i32.eqz (local.get $c)))
            (if (i32.eq (local.get $c) (i32.const 1)) (then (br $dfold_out (i32.const 0))))
            (if (i32.ne (local.get $c) (i32.const 2))
              (then (local.set $entry (local.get $c)) (br $resume)))))
        ;; 1 _LStrClr(eax = @s)
        (if (i32.eq (local.get $id) (i32.const 1))
          (then
            (local.set $s (call $gl32 (local.get $eax)))
            (if (call $d_last (local.get $s))
              (then
                ;; a service op ($uop_dfold) declines here, nothing written
                (if $SVC (then (br $dfold_out (i32.const 1))))
                ;; jz jl jnz, then the CALL; the body up to its CALL FreeMem
                ;; (+0x1C): [p] = 0, ECX = 0, LOCK DEC 1 -> 0, PUSH EAX,
                ;; EAX = s-8, EDX = s
                (br_if $fallback (i32.eqz (call $d_can (i32.const 3))))
                (br_if $fallback (i32.eqz (call $d_cas (i32.sub (local.get $s) (i32.const 8)) (i32.const 1) (i32.const 0))))
                (call $d_charge (i32.const 2))
                (call $gs32 (local.get $eax) (i32.const 0))
                (i32.store offset=4 (global.get $reg_base) (i32.const 0))
                (call $set_flags_dec (i32.const 1) (i32.const 0))
                (global.set $flag_sign_shift (i32.const 31))
                (call $d_push (local.get $eax))
                (i32.store (global.get $reg_base) (i32.sub (local.get $s) (i32.add (i32.const 8) (i32.shl (call $d_v2 (local.get $op)) (i32.const 2)))))
                (i32.store offset=8 (global.get $reg_base) (local.get $s))
                (call $dfold_partial_tick)
                (br $dfold_out (i32.add (local.get $entry) (i32.const 0x1C)))))
            (local.set $rs (call $d_rc (local.get $s)))
            (br_if $fallback (i32.eqz (call $d_rel_ok (local.get $s) (local.get $rs))))
            (local.set $f (call $d_clr_pre (local.get $s) (local.get $rs)))
            (br_if $fallback (i32.eqz (call $d_can (local.get $f))))
            (br_if $fallback (i32.eqz (call $d_claim (local.get $s) (local.get $rs))))
            (call $d_charge (local.get $f))
            (call $d_clr_claimed (local.get $eax) (local.get $s) (local.get $rs))
            (call $dfold_tick (local.get $id) (i32.const 0))
            (br $dfold_out (i32.const 0))))
        ;; 2 _LStrAsg(eax = @dest, edx = s)
        (if (i32.eq (local.get $id) (i32.const 2))
          (then
            (br_if $fallback (i32.eqz (call $d_rc_ok (local.get $eax))))
            (local.set $d (call $gl32 (local.get $eax)))
            (local.set $rs (call $d_rc (local.get $edx)))
            (if (local.get $edx)
              (then (br_if $fallback (i32.lt_s (local.get $rs) (i32.const 0)))
                    (br_if $fallback (i32.eqz (call $d_rc_ok (i32.sub (local.get $edx) (i32.const 8)))))
                    (br_if $fallback (call $d2_wide (local.get $op) (local.get $edx)))))
            ;; the old string's last reference: add s, swap, then the body's
            ;; release up to its CALL FreeMem (+0x3D): ECX = 0, LOCK DEC 1 -> 0,
            ;; EAX = old-8, EDX = old
            (if (i32.and (call $d_last (local.get $d)) (i32.ne (local.get $d) (local.get $edx)))
              (then
                ;; a service op ($uop_dfold) declines here, nothing written
                (if $SVC (then (br $dfold_out (i32.const 1))))
                ;; the add half, then jz jl jnz, then the CALL
                (local.set $f (i32.add (select (i32.add (i32.const 2) (call $d_v2 (local.get $op))) (i32.const 1) (i32.ne (local.get $edx) (i32.const 0))) (i32.const 3)))
                (br_if $fallback (i32.eqz (call $d_can (local.get $f))))
                (br_if $fallback (i32.eqz (call $d_cas (i32.sub (local.get $d) (i32.const 8)) (i32.const 1) (i32.const 0))))
                (if (local.get $edx)
                  (then (drop (call $d_add (i32.sub (local.get $edx) (i32.const 8)) (i32.const 1)))))
                (if (i32.eqz (call $d_cas (local.get $eax) (local.get $d) (local.get $edx)))
                  (then
                    (drop (call $d_add (i32.sub (local.get $d) (i32.const 8)) (i32.const 1)))
                    (if (local.get $edx)
                      (then (drop (call $d_add (i32.sub (local.get $edx) (i32.const 8)) (i32.const -1)))))
                    (br $fallback)))
                (call $d_charge (i32.sub (local.get $f) (i32.const 1)))
                (i32.store offset=4 (global.get $reg_base) (i32.const 0))
                (call $set_flags_dec (i32.const 1) (i32.const 0))
                (global.set $flag_sign_shift (i32.const 31))
                (i32.store (global.get $reg_base) (i32.sub (local.get $d) (i32.add (i32.const 8) (i32.shl (call $d_v2 (local.get $op)) (i32.const 2)))))
                (i32.store offset=8 (global.get $reg_base) (local.get $d))
                (call $dfold_partial_tick)
                (br $dfold_out (i32.add (local.get $entry) (select (i32.const 0x53) (i32.const 0x3D) (call $d_v2 (local.get $op)))))))
            (local.set $rd (call $d_rc (local.get $d)))
            (br_if $fallback (i32.eqz (call $d_rel_ok (local.get $d)
              (i32.add (local.get $rd)
                (i32.and (i32.eq (local.get $d) (local.get $edx)) (i32.ne (local.get $edx) (i32.const 0)))))))
            (local.set $f (i32.add (call $d_asg_pre (local.get $d) (local.get $edx) (local.get $rd)) (i32.and (call $d_v2 (local.get $op)) (i32.ne (local.get $edx) (i32.const 0)))))
            (br_if $fallback (i32.eqz (call $d_can (local.get $f))))
            (br_if $fallback (i32.eqz (call $d_asg_commit (local.get $eax) (local.get $d) (local.get $edx) (local.get $rd))))
            (call $d_charge (local.get $f))
            (call $dfold_tick (local.get $id) (i32.const 0))
            (br $dfold_out (i32.const 0))))
        ;; 4 _FinalizeArray(eax = p, edx = typeinfo, ecx = count)
        (if (i32.eq (local.get $id) (i32.const 4))
          (then
            (if (i32.eqz (local.get $ecx))
              (then (br_if $fallback (i32.eqz (call $d_can (i32.const 1))))   ;; jz
                    (call $d_charge (i32.const 1))
                    (call $set_flags_sub (i32.const 0) (i32.const 0) (i32.const 0))
                    (global.set $flag_sign_shift (i32.const 31))
                    (call $dfold_tick (local.get $id) (i32.const 0))
                    (br $dfold_out (i32.const 0))))
            (br_if $fallback (i32.ne (local.get $ecx) (i32.const 1)))
            (br_if $fallback (i32.ne (call $gl8 (local.get $edx)) (i32.const 0xA)))
            (local.set $s (call $gl32 (local.get $eax)))
            ;; the string's last reference: the body up to its CALL _LStrClr
            ;; (+0x4A), which then releases it: PUSH EAX/EBX/ESI/EDI; EBX = EAX
            ;; = p, ESI = typeinfo, EDI = 1, EDX = name length; flags of CMP ECX,1
            (if (call $d_last (local.get $s))
              (then
                ;; a service op ($uop_dfold) declines here, nothing written
                (if $SVC (then (br $dfold_out (i32.const 1))))
                ;; jz jz jg, then the CALL
                (br_if $fallback (i32.eqz (call $d_can (i32.const 3))))
                (call $d_charge (i32.const 2))
                (call $d_push (local.get $eax))
                (call $d_push (i32.load offset=12 (global.get $reg_base)))
                (call $d_push (i32.load offset=24 (global.get $reg_base)))
                (call $d_push (i32.load offset=28 (global.get $reg_base)))
                (i32.store offset=12 (global.get $reg_base) (local.get $eax))
                (i32.store offset=24 (global.get $reg_base) (local.get $edx))
                (i32.store offset=28 (global.get $reg_base) (i32.const 1))
                (i32.store offset=8 (global.get $reg_base) (call $gl8 (i32.add (local.get $edx) (i32.const 1))))
                (call $set_flags_sub (i32.const 1) (i32.const 1) (i32.const 0))
                (global.set $flag_sign_shift (i32.const 31))
                (call $dfold_partial_tick)
                (br $dfold_out (i32.add (local.get $entry) (select (i32.const 0x52) (i32.const 0x4A) (call $d_v2 (local.get $op)))))))
            (local.set $rs (call $d_rc (local.get $s)))
            (br_if $fallback (i32.eqz (call $d_rel_ok (local.get $s) (local.get $rs))))
            ;; jz jz jg CALL, _LStrClr and its RET, JMP
            (local.set $f (i32.add (call $d_clr_pre (local.get $s) (local.get $rs)) (i32.const 6)))
            (br_if $fallback (i32.eqz (call $d_can (local.get $f))))
            (br_if $fallback (i32.eqz (call $d_claim (local.get $s) (local.get $rs))))
            (call $d_charge (local.get $f))
            (call $d_clr_claimed (local.get $eax) (local.get $s) (local.get $rs))
            (call $dfold_tick (local.get $id) (i32.const 0))
            (br $dfold_out (i32.const 0))))
        ;; 3 _FinalizeRecord(eax = p, edx = typeinfo): EAX = p on return
        (if (i32.eq (local.get $id) (i32.const 3))
          (then
            (local.set $f (call $d_one_str_field (local.get $edx)))
            (br_if $fallback (i32.eqz (local.get $f)))
            (local.set $off (i32.sub (local.get $f) (i32.const 1)))
            (local.set $f (i32.add (local.get $eax) (local.get $off)))
            (local.set $s (call $gl32 (local.get $f)))
            ;; the field's last reference: the body up to its CALL _FinalizeArray
            ;; (+0x20): PUSH EBX/ESI/EDI; EBX = p, ESI = the field entry, EDI = 1,
            ;; EDX = the field's typeinfo, EAX = p+off, ECX = 1; flags of ADD EAX,EBX
            (if (call $d_last (local.get $s))
              (then
                ;; a service op ($uop_dfold) declines here, nothing written
                (if $SVC (then (br $dfold_out (i32.const 1))))
                ;; no branch before the CALL: the resume's own transfer is refunded
                ;; (2009+: the field count's jz)
                (br_if $fallback (i32.eqz (call $d_can (call $d_v2 (local.get $op)))))
                (call $d_charge (i32.sub (call $d_v2 (local.get $op)) (i32.const 1)))
                (call $d_push (i32.load offset=12 (global.get $reg_base)))
                (call $d_push (i32.load offset=24 (global.get $reg_base)))
                (call $d_push (i32.load offset=28 (global.get $reg_base)))
                (i32.store offset=12 (global.get $reg_base) (local.get $eax))
                (local.set $s (i32.add (i32.add (local.get $edx) (call $gl8 (i32.add (local.get $edx) (i32.const 1)))) (i32.const 0xA)))
                (i32.store offset=24 (global.get $reg_base) (local.get $s))
                (i32.store offset=28 (global.get $reg_base) (i32.const 1))
                (i32.store offset=8 (global.get $reg_base) (call $gl32 (call $gl32 (local.get $s))))
                (i32.store (global.get $reg_base) (local.get $f))
                (i32.store offset=4 (global.get $reg_base) (i32.const 1))
                (call $set_flags_add (local.get $off) (local.get $eax) (local.get $f))
                (global.set $flag_sign_shift (i32.const 31))
                (call $dfold_partial_tick)
                (br $dfold_out (i32.add (local.get $entry) (select (i32.const 0x24) (i32.const 0x20) (call $d_v2 (local.get $op)))))))
            (local.set $rs (call $d_rc (local.get $s)))
            (br_if $fallback (i32.eqz (call $d_rel_ok (local.get $s) (local.get $rs))))
            ;; CALL, _FinalizeArray (6 + _LStrClr) and its RET, the loop's jg
            (local.set $d (i32.add (call $d_clr_pre (local.get $s) (local.get $rs)) (i32.add (i32.const 9) (call $d_v2 (local.get $op)))))
            (br_if $fallback (i32.eqz (call $d_can (local.get $d))))
            (br_if $fallback (i32.eqz (call $d_claim (local.get $s) (local.get $rs))))
            (call $d_charge (local.get $d))
            (i32.store offset=4 (global.get $reg_base) (i32.const 1))
            (call $d_clr_claimed (local.get $f) (local.get $s) (local.get $rs))
            ;; the loop's DEC EDI, 1 -> 0, is the last flag write
            (call $set_flags_dec (i32.const 1) (i32.const 0))
            (global.set $flag_sign_shift (i32.const 31))
            (call $dfold_tick (local.get $id) (i32.const 0))
            (br $dfold_out (i32.const 0))))
        ;; 5 _CopyRecord(eax = dst, edx = src, ecx = typeinfo)
        (if (i32.eq (local.get $id) (i32.const 5))
          (then
            (local.set $f (call $d_one_str_field (local.get $ecx)))
            (br_if $fallback (i32.eqz (local.get $f)))
            (local.set $off (i32.sub (local.get $f) (i32.const 1)))
            (br_if $fallback (i32.eqz (call $d_rc_ok (i32.add (local.get $eax) (local.get $off)))))
            (local.set $size (call $gl32 (i32.add (local.get $ecx)
              (i32.add (call $gl8 (i32.add (local.get $ecx) (i32.const 1))) (i32.const 2)))))
            (block $one
              (br_if $one $SVC)
              (br_if $one (call $d_v2 (local.get $op)))
              (br_if $one (i32.eqz (i32.and (global.get $gm_fold) (i32.const 0x100))))
              (br_if $one (i32.ne (i32.load offset=28 (global.get $reg_base)) (i32.const 16)))
              (br_if $one (i32.ne (i32.and (local.get $op) (i32.const 0xbff)) (i32.const 0x905)))
              (br_if $one (i32.ne (local.get $size) (i32.const 24)))
              (br_if $one (i32.ne (local.get $off) (i32.const 16)))
              (br_if $one (i32.eqz (call $dc_script (local.get $entry) (local.get $eax) (local.get $edx) (local.get $ecx))))
              (local.set $eax (i32.load offset=12 (global.get $reg_base)))
              (local.set $edx (i32.load offset=24 (global.get $reg_base)))
              (i32.store (global.get $reg_base) (local.get $eax))
              (i32.store offset=8 (global.get $reg_base) (local.get $edx)))
            (local.set $s (call $gl32 (i32.add (local.get $edx) (local.get $off))))
            (local.set $d (call $gl32 (i32.add (local.get $eax) (local.get $off))))
            (local.set $rs (call $d_rc (local.get $s)))
            (local.set $rd (call $d_rc (local.get $d)))
            (if (local.get $s)
              (then (br_if $fallback (i32.lt_s (local.get $rs) (i32.const 0)))
                    (br_if $fallback (i32.eqz (call $d_rc_ok (i32.sub (local.get $s) (i32.const 8)))))
                    (br_if $fallback (call $d2_wide (local.get $op) (local.get $s)))))
            (br_if $fallback (i32.eqz (call $d_rel_ok (local.get $d)
              (i32.add (local.get $rd)
                (i32.and (i32.eq (local.get $d) (local.get $s)) (i32.ne (local.get $s) (i32.const 0)))))))
            ;; the string slot must not overlap the bytes Move copies around it
            (br_if $fallback (i32.and (i32.ne (local.get $eax) (local.get $edx))
              (i32.lt_u (i32.add (i32.sub (local.get $eax) (local.get $edx)) (local.get $size))
                        (i32.shl (local.get $size) (i32.const 1)))))
            ;; the clock: jle, [CALL Move, Move, its RET], jz, CALL _LStrAsg,
            ;; _LStrAsg and its RET, JMP, the field loop's jnz, the tail's jle.
            ;; A tail resumes at its CALL Move (the resume's transfer charges one).
            (local.set $esp (i32.add (i32.add (call $d_asg_pre (local.get $d) (local.get $s) (local.get $rd)) (i32.const 7))
              (i32.add (call $d_v2 (local.get $op)) (i32.and (call $d_v2 (local.get $op)) (i32.ne (local.get $s) (i32.const 0))))))
            (if (i32.gt_s (local.get $off) (i32.const 0))
              (then
                ;; the decoder checked Move's code and registered it (bit 8
                ;; FILD form, bit 9 REP form); Move(src = edx, dst = eax, off)
                (br_if $fallback (i32.eqz (i32.and (local.get $op) (i32.const 0x300))))
                (local.set $f (call $d_move_br
                  (select (i32.const 8) (i32.const 9) (i32.and (local.get $op) (i32.const 0x100)))
                  (local.get $edx) (local.get $eax) (local.get $off)))
                (br_if $fallback (i32.lt_s (local.get $f) (i32.const 0)))
                (local.set $esp (i32.add (local.get $esp) (i32.add (local.get $f) (i32.const 2))))))
            ;; a tail after the field (bit 11: the same checked Move): its CALL,
            ;; Move and Move's RET, plus the one the charge below takes off for
            ;; a resume's transfer (the tail's jle); the body's own RET follows
            ;; this op. $c is that count, or -1 to resume the guest at the CALL.
            (local.set $c (i32.const -1))
            (if (i32.and (i32.gt_s (local.get $size) (i32.add (local.get $off) (i32.const 4)))
                         (i32.ne (i32.and (local.get $op) (i32.const 0x800)) (i32.const 0)))
              (then
                (local.set $c (call $d_move_br
                  (select (i32.const 8) (i32.const 9) (i32.and (local.get $op) (i32.const 0x100)))
                  (i32.add (local.get $edx) (i32.add (local.get $off) (i32.const 4)))
                  (i32.add (local.get $eax) (i32.add (local.get $off) (i32.const 4)))
                  (i32.sub (local.get $size) (i32.add (local.get $off) (i32.const 4)))))
                (if (i32.ge_s (local.get $c) (i32.const 0))
                  (then (local.set $c (i32.add (local.get $c) (i32.const 3)))))))
            ;; (2009+: no resume at the tail's CALL, the guest runs the whole body)
            (br_if $fallback (i32.and (call $d_v2 (local.get $op))
              (i32.and (i32.gt_s (local.get $size) (i32.add (local.get $off) (i32.const 4)))
                       (i32.lt_s (local.get $c) (i32.const 0)))))
            ;; (a service op declines the tail its own Move would copy: +0x110)
            (if (i32.and $SVC
                         (i32.and (i32.gt_s (local.get $size) (i32.add (local.get $off) (i32.const 4)))
                                  (i32.lt_s (local.get $c) (i32.const 0))))
              (then (br $dfold_out (i32.const 1))))
            (br_if $fallback (i32.eqz (call $d_can
              (select (i32.add (local.get $esp) (i32.sub (local.get $c) (i32.const 1))) (local.get $esp)
                      (i32.ge_s (local.get $c) (i32.const 0))))))
            ;; the slot first (it can still fail and fall back); the Move of the
            ;; bytes before it touches neither the slot nor a refcount
            (br_if $fallback (i32.eqz (call $d_asg_commit (i32.add (local.get $eax) (local.get $off))
                                        (local.get $d) (local.get $s) (local.get $rd))))
            (call $d_charge (i32.sub (local.get $esp)
              (i32.gt_s (local.get $size) (i32.add (local.get $off) (i32.const 4)))))
            (call $d_move (local.get $eax) (local.get $edx) (local.get $off))
            (local.set $off (i32.add (local.get $off) (i32.const 4)))
            ;; pop ecx (= size); sub ecx,eax (eax = off+4); jle
            (i32.store offset=4 (global.get $reg_base) (i32.sub (local.get $size) (local.get $off)))
            (call $dfold_tick (local.get $id) (i32.const 0))
            (if (i32.le_s (i32.sub (local.get $size) (local.get $off)) (i32.const 0))
              (then
                ;; no tail: pop ebp/edi/esi/ebx (unchanged), ret. EDX is what
                ;; _LStrAsg left.
                (i32.store (global.get $reg_base) (local.get $off))
                (call $set_flags_sub (local.get $size) (local.get $off) (i32.sub (local.get $size) (local.get $off)))
                (global.set $flag_sign_shift (i32.const 31))
                (br $dfold_out (i32.const 0))))
            ;; A tail the native Move takes: the registers at the `call Move`
            ;; (EAX = src+off, EDX = dst+off, ECX = n), then Move's exit state;
            ;; pop ebp/edi/esi/ebx leave those four as they were. The CALL's
            ;; return address and the size word below ESP are dead residue.
            (if (i32.ge_s (local.get $c) (i32.const 0))
              (then
                (call $d_charge (local.get $c))
                (local.set $size (i32.sub (local.get $size) (local.get $off)))
                (i32.store (global.get $reg_base) (i32.add (local.get $edx) (local.get $off)))
                (i32.store offset=8 (global.get $reg_base) (i32.add (local.get $eax) (local.get $off)))
                (call $d_move_run
                  (select (i32.const 8) (i32.const 9) (i32.and (local.get $op) (i32.const 0x100)))
                  (i32.add (local.get $edx) (local.get $off)) (i32.add (local.get $eax) (local.get $off))
                  (local.get $size))
                (br $dfold_out (i32.const 0))))
            ;; A tail: the app's own System.Move copies it, so its register and
            ;; flag exit state is that body's. Rebuild the frame (push ebx, esi,
            ;; edi, ebp; the size word pushed below it is popped residue) and
            ;; the registers at the `call Move` (entry+0x110), and resume there:
            ;; Move returns into the body's own pops and RET.
            (local.set $esp (i32.load offset=16 (global.get $reg_base)))
            (call $gs32 (i32.sub (local.get $esp) (i32.const 4)) (i32.load offset=12 (global.get $reg_base)))
            (call $gs32 (i32.sub (local.get $esp) (i32.const 8)) (i32.load offset=24 (global.get $reg_base)))
            (call $gs32 (i32.sub (local.get $esp) (i32.const 12)) (i32.load offset=28 (global.get $reg_base)))
            (call $gs32 (i32.sub (local.get $esp) (i32.const 16)) (i32.load offset=20 (global.get $reg_base)))
            (call $gs32 (i32.sub (local.get $esp) (i32.const 20)) (local.get $size))
            (i32.store offset=16 (global.get $reg_base) (i32.sub (local.get $esp) (i32.const 16)))
            (i32.store offset=12 (global.get $reg_base) (local.get $eax))       ;; ebx = dst
            (i32.store offset=24 (global.get $reg_base) (local.get $edx))       ;; esi = src
            ;; edi = the field table walked past its one entry
            (i32.store offset=28 (global.get $reg_base)
              (i32.add (i32.add (local.get $ecx) (call $gl8 (i32.add (local.get $ecx) (i32.const 1)))) (i32.const 0x12)))
            (i32.store offset=20 (global.get $reg_base) (i32.const 0))          ;; ebp = 0 fields left
            (i32.store offset=8 (global.get $reg_base) (i32.add (local.get $eax) (local.get $off)))
            (i32.store (global.get $reg_base) (i32.add (local.get $edx) (local.get $off)))
            (call $set_flags_add (local.get $off) (local.get $edx) (i32.add (local.get $edx) (local.get $off)))
            (global.set $flag_sign_shift (i32.const 31))
            (br $dfold_out (i32.add (local.get $entry) (i32.const 0x110)))))
        ;; 6 _InitializeRecord(eax = p, edx = typeinfo), 7 _InitializeArray(eax
        ;; = p, edx = typeinfo, ecx = n): plain stores, as the bodies' MOVs
        (if (i32.or (i32.eq (local.get $id) (i32.const 6)) (i32.eq (local.get $id) (i32.const 7)))
          (then
            (global.set $di_v2 (call $d_v2 (local.get $op)))
            (if (i32.and (i32.eq (local.get $id) (i32.const 7))
                         (i32.or (global.get $di_v2)
                                 (i32.ne (i32.and (global.get $gm_fold) (i32.const 0x200)) (i32.const 0))))
              (then (if (call $di_string_array (local.get $eax) (local.get $edx) (local.get $ecx))
                (then (call $dfold_tick (local.get $id) (i32.const 0))
                      (br $dfold_out (i32.const 0))))))
            (local.set $f (call $di_plan (i32.eq (local.get $id) (i32.const 6)) (local.get $eax) (local.get $edx) (local.get $ecx)))
            (br_if $fallback (i32.lt_s (local.get $f) (i32.const 0)))
            (br_if $fallback (i32.eqz (call $d_can (local.get $f))))
            (call $d_charge (local.get $f))
            (if (i32.eq (local.get $id) (i32.const 6))
              (then (call $di_ir_run (local.get $eax) (local.get $edx)))
              (else (call $di_ia_run (local.get $eax) (local.get $edx) (local.get $ecx))))
            (call $dfold_tick (local.get $id) (i32.const 0))
            (br $dfold_out (i32.const 0))))
        ;; 8, 9 System.Move(eax = src, edx = dst, ecx = n)
        (if (i32.or (i32.eq (local.get $id) (i32.const 8)) (i32.eq (local.get $id) (i32.const 9)))
          (then
            (local.set $f (call $d_move_br (local.get $id) (local.get $eax) (local.get $edx) (local.get $ecx)))
            (br_if $fallback (i32.lt_s (local.get $f) (i32.const 0)))
            (br_if $fallback (i32.eqz (call $d_can (local.get $f))))
            (call $d_charge (local.get $f))
            (call $d_move_run (local.get $id) (local.get $eax) (local.get $edx) (local.get $ecx))
            (call $dfold_tick (local.get $id) (i32.const 0))
            (br $dfold_out (i32.const 0))))
        (unreachable))
      ;; Back to the guest body: perform its first instruction, resume after it.
      ;; (A service op declines first: the threaded op then does all of this.)
      (if $SVC (then (br $dfold_out (i32.const 1))))
      ;; That instruction is no branch: the resume's transfer is refunded.
      (call $dfold_tick (local.get $id) (i32.const 1))
      (global.set $block_budget (i32.add (global.get $block_budget) (global.get $branch_clock)))
      (if (i32.eq (local.get $id) (i32.const 1))      ;; mov edx,[eax]
        (then (i32.store offset=8 (global.get $reg_base) (call $gl32 (local.get $eax)))
              (local.set $entry (i32.add (local.get $entry) (i32.const 2)))))
      (if (i32.eq (local.get $id) (i32.const 2))      ;; test edx,edx
        (then (call $set_flags_logic (local.get $edx)) (global.set $flag_sign_shift (i32.const 31))
              (local.set $entry (i32.add (local.get $entry) (i32.const 2)))))
      (if (i32.or (i32.eq (local.get $id) (i32.const 3)) (i32.eq (local.get $id) (i32.const 6)))      ;; xor ecx,ecx
        (then (i32.store offset=4 (global.get $reg_base) (i32.const 0))
              (call $set_flags_logic (i32.const 0)) (global.set $flag_sign_shift (i32.const 31))
              (local.set $entry (i32.add (local.get $entry) (i32.const 2)))))
      (if (i32.eq (local.get $id) (i32.const 4))      ;; cmp ecx,0
        (then (call $set_flags_sub (local.get $ecx) (i32.const 0) (local.get $ecx))
              (global.set $flag_sign_shift (i32.const 31))
              (local.set $entry (i32.add (local.get $entry) (i32.const 3)))))
      (if (i32.eq (local.get $id) (i32.const 29))      ;; push ebx
        (then (call $d_push (i32.load offset=12 (global.get $reg_base)))
              (local.set $entry (i32.add (local.get $entry) (i32.const 1)))))
      (if (i32.eq (local.get $id) (i32.const 5))      ;; push ebx
        (then (local.set $esp (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
              (call $gs32 (local.get $esp) (i32.load offset=12 (global.get $reg_base)))
              (i32.store offset=16 (global.get $reg_base) (local.get $esp))
              (local.set $entry (i32.add (local.get $entry) (i32.const 1)))))
      (if (i32.eq (local.get $id) (i32.const 7))      ;; test ecx,ecx
        (then (call $set_flags_logic (local.get $ecx))
              (local.set $entry (i32.add (local.get $entry) (i32.const 2)))))
      (if (i32.eq (local.get $id) (i32.const 8))      ;; cmp eax,edx
        (then (call $set_flags_sub (local.get $eax) (local.get $edx) (i32.sub (local.get $eax) (local.get $edx)))
              (local.set $entry (i32.add (local.get $entry) (i32.const 2)))))
      (if (i32.eq (local.get $id) (i32.const 10))     ;; lea ebx,[esi+esi*4]
        (then (i32.store offset=12 (global.get $reg_base) (i32.mul (i32.load offset=24 (global.get $reg_base)) (i32.const 5)))
              (local.set $entry (i32.add (local.get $entry) (i32.const 3)))))
      (if (i32.or (i32.and (i32.ge_u (local.get $id) (i32.const 11)) (i32.le_u (local.get $id) (i32.const 13)))
                  (i32.or (i32.eq (local.get $id) (i32.const 30)) (i32.eq (local.get $op) (i32.const 38))))   ;; push ebx
        (then (call $d_push (i32.load offset=12 (global.get $reg_base)))
              (local.set $entry (i32.add (local.get $entry) (i32.const 1)))))
      (if (i32.eq (local.get $op) (i32.const 0x126))  ;; mov edx,[ebx]
        (then (i32.store offset=8 (global.get $reg_base) (call $gl32 (i32.load offset=12 (global.get $reg_base))))
              (local.set $entry (i32.add (local.get $entry) (i32.const 2)))))
      (if (i32.eq (local.get $id) (i32.const 21))     ;; mov eax,[esp+8]
        (then (i32.store (global.get $reg_base) (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))
              (local.set $entry (i32.add (local.get $entry) (i32.const 4)))))
      (if (i32.or (i32.lt_u (i32.sub (local.get $id) (i32.const 19)) (i32.const 2))
                  (i32.or (i32.eq (local.get $id) (i32.const 24))
                          (i32.eq (i32.and (local.get $op) (i32.const 0x1FF)) (i32.const 39))))   ;; mov eax,[abs32]
        (then (i32.store (global.get $reg_base) (call $gl32 (call $gl32 (i32.add (local.get $entry) (i32.const 1)))))
              (local.set $entry (i32.add (local.get $entry) (i32.const 5)))))
      (if (i32.or (i32.lt_u (i32.sub (local.get $id) (i32.const 15)) (i32.const 2))
                  (i32.eq (i32.and (local.get $op) (i32.const 0x1FF)) (i32.const 0x127)))   ;; cmp byte [ebp+8],0
        (then (local.set $c (call $gl8 (i32.add (i32.load offset=20 (global.get $reg_base)) (i32.const 8))))
              (call $set_flags_sub (local.get $c) (i32.const 0) (local.get $c))
              (global.set $flag_sign_shift (i32.const 7))
              (local.set $entry (i32.add (local.get $entry) (i32.const 4)))))
      (if (i32.ge_u (local.get $id) (i32.const 40))   ;; the Studio scans'
        (then (local.set $entry (call $gms_first (local.get $op) (local.get $entry)))))
      (if (i32.eq (local.get $id) (i32.const 9))      ;; push esi
        (then (local.set $esp (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
              (call $gs32 (local.get $esp) (i32.load offset=24 (global.get $reg_base)))
              (i32.store offset=16 (global.get $reg_base) (local.get $esp))
              (local.set $entry (i32.add (local.get $entry) (i32.const 1)))))
      )
      (local.get $entry)))
  (func $dfold_run (param $op i32) (param $entry i32) (result i32)
    (local $id i32) (local $eax i32) (local $ecx i32) (local $edx i32) (local $f i32) (local $s i32) (local $d i32)
    (local $size i32) (local $off i32) (local $esp i32) (local $rs i32) (local $rd i32)
    (local $c i32)
    (dfold-body (i32.const 1)))

  ;; 395: one of the helpers (operand = id | form bits, one word = entry
  ;; EIP), followed by RET. dfold-body does the work: 0 the RET op follows,
  ;; else the EIP to resume the guest body at.
  (func $th_delphi_rtti (param $op i32)
    (local $nx_fn i32) (local $nx_op i32) (local $entry i32) (local $r i32)
    (local $id i32) (local $eax i32) (local $ecx i32) (local $edx i32) (local $f i32) (local $s i32) (local $d i32)
    (local $size i32) (local $off i32) (local $esp i32) (local $rs i32) (local $rd i32)
    (local $c i32)
    ;; the body's entry address, in the op's one extra word
    (local.set $entry (read-thread-word))
    (local.set $r (dfold-body (i32.const 0)))
    (if (i32.eqz (local.get $r)) (then (dispatch-next)))
    ;; a partial path resumes at its CALL (_LStrClr +0x1C, _LStrAsg +0x3D,
    ;; _FinalizeArray +0x4A, _FinalizeRecord +0x20, _CopyRecord's Move
    ;; +0x110); the fallback and the GM paths anywhere else in the body
    (if (i32.eq (local.get $r) (i32.add (local.get $entry) (i32.const 0x1C)))
      (then (global.set $eip (i32.add (local.get $entry) (i32.const 0x1C)))
            (return_call $branch_end)))
    (if (i32.eq (local.get $r) (i32.add (local.get $entry) (i32.const 0x3D)))
      (then (global.set $eip (i32.add (local.get $entry) (i32.const 0x3D)))
            (return_call $branch_end)))
    (if (i32.eq (local.get $r) (i32.add (local.get $entry) (i32.const 0x4A)))
      (then (global.set $eip (i32.add (local.get $entry) (i32.const 0x4A)))
            (return_call $branch_end)))
    (if (i32.eq (local.get $r) (i32.add (local.get $entry) (i32.const 0x20)))
      (then (global.set $eip (i32.add (local.get $entry) (i32.const 0x20)))
            (return_call $branch_end)))
    (if (i32.eq (local.get $r) (i32.add (local.get $entry) (i32.const 0x110)))
      (then (global.set $eip (i32.add (local.get $entry) (i32.const 0x110)))
            (return_call $branch_end)))
    (local.set $entry (local.get $r))
    (global.set $eip (local.get $entry))
    (return_call $branch_end))

  ;; --no-delphi-fold / ?no-delphi-fold. Decode-time per instance: set it
  ;; before the first decode (lib/worker-imports.js carries it to threads).
  (func (export "set_delphi_fold") (param $on i32)
    (global.set $delphi_fold (i32.ne (local.get $on) (i32.const 0))))
  (func (export "get_delphi_fold") (result i32) (global.get $delphi_fold))
  ;; --gm-fold=MASK: bit 0 var scan, 1 instance reads, 2 record arrays, 3
  ;; line collision scan, 4 point collision scan, 5 collision-event pass, 6
  ;; object-filter instance loop, 7 the GML expression evaluator
  ;; (10-helpers-gml-eval.wat).
  ;; Bits 10 (every other collision scan) and 11 (_LStrArrayClr):
  ;; 10-helpers-gm-scan-fold.wat. Bits 12 (event pass) and 13 (collision
  ;; scan) of Game Maker: Studio 1.x: 10-helpers-gms-scan-fold.wat.
  ;; Bits 8 (script copies) and 9 (single-string record initialization)
  ;; are checked at execution. The other bits apply at decode time.
  (func (export "set_gm_fold") (param $mask i32)
    (global.set $gm_fold (i32.and (local.get $mask) (i32.const 0x3FFF))))
  (func (export "get_gm_fold") (result i32) (global.get $gm_fold))
  ;; 0 native, 1 fallback, 2 partial, 3 CAS lost, 4 SMC group drops,
  ;; 11-19 native per helper id, 21-29 fallback per id
  ;; (1 _LStrClr 2 _LStrAsg 3 _FinalizeRecord 4 _FinalizeArray 5 _CopyRecord
  ;;  6 _InitializeRecord 7 _InitializeArray 8 Move FILD form 9 Move REP form)
  (func (export "delphi_fold_stat") (param $k i32) (result i32)
    (if (i32.eqz (local.get $k)) (then (return (global.get $dfold_native))))
    (if (i32.eq (local.get $k) (i32.const 1)) (then (return (global.get $dfold_fallback))))
    (if (i32.eq (local.get $k) (i32.const 2)) (then (return (global.get $dfold_partial))))
    (if (i32.eq (local.get $k) (i32.const 3)) (then (return (global.get $dfold_cas_lost))))
    (if (i32.eq (local.get $k) (i32.const 4)) (then (return (global.get $dfold_smc_drops))))
    (if (i32.eq (local.get $k) (i32.const 11)) (then (return (global.get $dfold_n1))))
    (if (i32.eq (local.get $k) (i32.const 12)) (then (return (global.get $dfold_n2))))
    (if (i32.eq (local.get $k) (i32.const 13)) (then (return (global.get $dfold_n3))))
    (if (i32.eq (local.get $k) (i32.const 14)) (then (return (global.get $dfold_n4))))
    (if (i32.eq (local.get $k) (i32.const 15)) (then (return (global.get $dfold_n5))))
    (if (i32.eq (local.get $k) (i32.const 21)) (then (return (global.get $dfold_f1))))
    (if (i32.eq (local.get $k) (i32.const 22)) (then (return (global.get $dfold_f2))))
    (if (i32.eq (local.get $k) (i32.const 23)) (then (return (global.get $dfold_f3))))
    (if (i32.eq (local.get $k) (i32.const 24)) (then (return (global.get $dfold_f4))))
    (if (i32.eq (local.get $k) (i32.const 25)) (then (return (global.get $dfold_f5))))
    (if (i32.eq (local.get $k) (i32.const 16)) (then (return (global.get $dfold_n6))))
    (if (i32.eq (local.get $k) (i32.const 17)) (then (return (global.get $dfold_n7))))
    (if (i32.eq (local.get $k) (i32.const 18)) (then (return (global.get $dfold_n8))))
    (if (i32.eq (local.get $k) (i32.const 19)) (then (return (global.get $dfold_n9))))
    (if (i32.eq (local.get $k) (i32.const 26)) (then (return (global.get $dfold_f6))))
    (if (i32.eq (local.get $k) (i32.const 27)) (then (return (global.get $dfold_f7))))
    (if (i32.eq (local.get $k) (i32.const 28)) (then (return (global.get $dfold_f8))))
    (if (i32.eq (local.get $k) (i32.const 29)) (then (return (global.get $dfold_f9))))
    ;; GM fold: 30-33 native per id 10-13, 40-43 fallback, 34 record arrays
    ;; native, 35 record arrays resumed in the guest loop, 36 scan trips
    (if (i32.eq (local.get $k) (i32.const 30)) (then (return (global.get $gmf_n10))))
    (if (i32.eq (local.get $k) (i32.const 31)) (then (return (global.get $gmf_n11))))
    (if (i32.eq (local.get $k) (i32.const 32)) (then (return (global.get $gmf_n12))))
    (if (i32.eq (local.get $k) (i32.const 33)) (then (return (global.get $gmf_n13))))
    (if (i32.eq (local.get $k) (i32.const 34)) (then (return (global.get $gmf_rec))))
    (if (i32.eq (local.get $k) (i32.const 35)) (then (return (global.get $gmf_rec_part))))
    (if (i32.eq (local.get $k) (i32.const 36)) (then (return (global.get $gmf_trips))))
    (if (i32.eq (local.get $k) (i32.const 40)) (then (return (global.get $gmf_f10))))
    (if (i32.eq (local.get $k) (i32.const 41)) (then (return (global.get $gmf_f11))))
    (if (i32.eq (local.get $k) (i32.const 42)) (then (return (global.get $gmf_f12))))
    (if (i32.eq (local.get $k) (i32.const 43)) (then (return (global.get $gmf_f13))))
    ;; 45/46 collision scans run to the loop's end, 55/56 fallen back, 65/66
    ;; stopped at the head after some trips, 47 their trips
    (if (i32.eq (local.get $k) (i32.const 45)) (then (return (global.get $gmf_n15))))
    (if (i32.eq (local.get $k) (i32.const 46)) (then (return (global.get $gmf_n16))))
    (if (i32.eq (local.get $k) (i32.const 55)) (then (return (global.get $gmf_f15))))
    (if (i32.eq (local.get $k) (i32.const 56)) (then (return (global.get $gmf_f16))))
    (if (i32.eq (local.get $k) (i32.const 65)) (then (return (global.get $gmf_p15))))
    (if (i32.eq (local.get $k) (i32.const 66)) (then (return (global.get $gmf_p16))))
    (if (i32.eq (local.get $k) (i32.const 47)) (then (return (global.get $gmf_ctrips))))
    ;; 49/50/51 the collision-event pass entered at its outer / middle /
    ;; inner head and run to the exit, 59-61 fallen back, 69-71 stopped at a
    ;; head; 52 its units, 53 middle-loop trips, 54 instance pairs tested
    (if (i32.eq (local.get $k) (i32.const 49)) (then (return (global.get $gmf_n19))))
    (if (i32.eq (local.get $k) (i32.const 50)) (then (return (global.get $gmf_n20))))
    (if (i32.eq (local.get $k) (i32.const 51)) (then (return (global.get $gmf_n21))))
    (if (i32.eq (local.get $k) (i32.const 59)) (then (return (global.get $gmf_f19))))
    (if (i32.eq (local.get $k) (i32.const 60)) (then (return (global.get $gmf_f20))))
    (if (i32.eq (local.get $k) (i32.const 61)) (then (return (global.get $gmf_f21))))
    (if (i32.eq (local.get $k) (i32.const 69)) (then (return (global.get $gmf_p19))))
    (if (i32.eq (local.get $k) (i32.const 70)) (then (return (global.get $gmf_p20))))
    (if (i32.eq (local.get $k) (i32.const 71)) (then (return (global.get $gmf_p21))))
    (if (i32.eq (local.get $k) (i32.const 52)) (then (return (global.get $gmf_eunits))))
    (if (i32.eq (local.get $k) (i32.const 53)) (then (return (global.get $gmf_emid))))
    (if (i32.eq (local.get $k) (i32.const 54)) (then (return (global.get $gmf_epairs))))
    ;; 72 the object-filter loop run to its end, 73 fallen back, 74 stopped
    ;; at the head after some trips, 75 its trips
    (if (i32.eq (local.get $k) (i32.const 72)) (then (return (global.get $gmf_n24))))
    (if (i32.eq (local.get $k) (i32.const 73)) (then (return (global.get $gmf_f24))))
    (if (i32.eq (local.get $k) (i32.const 74)) (then (return (global.get $gmf_p24))))
    ;; 76/77: LStrCmp native/fallback.
    (if (i32.eq (local.get $k) (i32.const 76)) (then (return (global.get $dfold_n29))))
    (if (i32.eq (local.get $k) (i32.const 77)) (then (return (global.get $dfold_f29))))
    (if (i32.eq (local.get $k) (i32.const 75)) (then (return (global.get $gmf_otrips))))
    ;; 80-83 the other collision scans: run to the end, fallen back, stopped
    ;; at the head, trips; 84-87 _LStrArrayClr: finished, fallen back,
    ;; stopped at an element, elements
    (if (i32.lt_u (i32.sub (local.get $k) (i32.const 80)) (i32.const 8))
      (then (return (call $g7_stat (i32.sub (local.get $k) (i32.const 80))))))
    ;; 88-91 the Studio event pass: run to the end, fallen back, stopped at
    ;; the head, trips; 92-95 its collision scan, the same
    (if (i32.lt_u (i32.sub (local.get $k) (i32.const 88)) (i32.const 8))
      (then (return (call $gms_stat (i32.sub (local.get $k) (i32.const 88))))))
    (i32.const 0))
