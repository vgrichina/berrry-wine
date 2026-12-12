  ;; ==========================================================================
  ;; Game Maker 8 runner: the GML expression evaluator (GM fold id 30)
  ;; ==========================================================================
  ;; An HLE of one runner build's own expression-tree walk, not of GML: the
  ;; runner's evaluate routine (0x52786c in the GM 8.0 runner Spelunky Classic
  ;; ships, docs/re-notes/spelunky-classic.md "GML expression evaluator") is
  ;; entered through the Delphi fold's handler 395, and when the whole tree
  ;; under the node it was called on is made of node kinds modeled here, the
  ;; tree is evaluated natively and the call returns as the guest's would.
  ;; Anything else -- a function call node, a builtin variable getter, a
  ;; string, an error path, a NaN -- falls back to the guest body (whose own
  ;; nested evaluate calls come back here, so a subtree can still go native).
  ;;
  ;; Gate: the exact build. Every byte of the modeled code (the evaluator, its
  ;; node routines, the binary/unary operator routines and their constants,
  ;; the variable read and lookups, the variable-list lookup, the RTL
  ;; LStrArrayClr and DynArray length) is FNV-hashed at decode time against
  ;; this build's, and _CopyRecord / _InitializeRecord / _FinalizeRecord must
  ;; be the Delphi fold's checked bodies; the ranges are registered with the
  ;; fold's SMC groups, so a write to any of them drops the HLE block.
  ;;
  ;; Plan, then commit. The plan walks the tree reading guest memory only and
  ;; computes the result record image, the x87 condition bits the last
  ;; compare leaves, the root's final ECX/EDX/flags, and the branch-clock
  ;; count the guest bodies would retire (every Jcc/JMP/CALL/RET, the callee
  ;; folds' own counts included), or declines. Nothing is written before the
  ;; plan says yes. The commit writes the 24-byte result record and the
  ;; registers; the RET op that follows handler 395 pops the return address.
  ;;
  ;; What the native form does NOT reproduce, by design: the dead stack below
  ;; the caller's ESP (the bodies' frames, temps, SEH records and return
  ;; addresses) and the x87 physical register images the bodies' FLD/FSTP
  ;; pairs leave behind in empty slots. Neither is guest-visible state: the
  ;; first is below ESP, the second only through FSAVE of an empty register.
  ;;
  ;; --gml-diff (set_gml_diff): the differential test. Each outermost call the
  ;; plan accepts records its expected effects and then runs the guest body
  ;; instead; when the guest returns (the run loop's debug section, EIP = the
  ;; return address, ESP just above it) the record, EAX..EDI, EBP, EFLAGS, the
  ;; x87 TOP/tag/status and the retired branch count are compared.

  ;; This build's addresses (the gate proves the bytes are this build's).
  (global $GE_EVAL i32 (i32.const 0x52786c))
  (global $GE_CR i32 (i32.const 0x40674c))
  (global $GE_IR i32 (i32.const 0x406418))
  (global $GE_FR i32 (i32.const 0x4064e8))
  ;; Record typeinfo pointer, the global-flag DynArray, the global var list
  (global $GE_TI_PTR i32 (i32.const 0x5436f0))
  (global $GE_GFLAGS i32 (i32.const 0x6d2a6c))
  (global $GE_GLIST i32 (i32.const 0x58f124))
  ;; the 80-bit compare epsilons (-1e-13, +1e-13) in the operator routine
  (global $GE_ENEG i32 (i32.const 0x526e30))
  (global $GE_EPOS i32 (i32.const 0x526e3c))

  ;; set at registration
  (global $ge_form (mut i32) (i32.const 8))     ;; System.Move form (8 FILD, 9 REP)
  (global $ge_ir (mut i32) (i32.const 7))       ;; _InitializeRecord's branches
  (global $ge_ti (mut i32) (i32.const 0))       ;; the record typeinfo checked
  (global $ge_eneg (mut f64) (f64.const 0))
  (global $ge_epos (mut f64) (f64.const 0))

  ;; plan state
  (global $ge_ctx (mut i32) (i32.const 0))
  (global $ge_res (mut i32) (i32.const 0))
  (global $ge_E (mut i32) (i32.const 0))
  (global $ge_lo (mut i32) (i32.const 0))
  (global $ge_bad (mut i32) (i32.const 0))
  (global $ge_cc (mut i32) (i32.const -1))
  (global $ge_nodes (mut i32) (i32.const 0))
  ;; the value image a node leaves in its destination record
  (global $gv_tag (mut i32) (i32.const 0))
  (global $gv_pad (mut i32) (i32.const 0))
  (global $gv_f (mut i64) (i64.const 0))
  (global $gv_tail (mut i32) (i32.const 0))
  ;; the root: its kind, a unary root's EDX, a constant root's source
  (global $ge_rk (mut i32) (i32.const 0))
  (global $ge_redx (mut i32) (i32.const 0))
  (global $ge_rsrc (mut i32) (i32.const 0))

  ;; --gml-diff
  (global $ge_diff (mut i32) (i32.const 0))
  (global $ge_pend (mut i32) (i32.const 0))
  (global $gp_esp (mut i32) (i32.const 0)) (global $gp_ret (mut i32) (i32.const 0))
  (global $gp_res (mut i32) (i32.const 0)) (global $gp_node (mut i32) (i32.const 0))
  (global $gp_tag (mut i32) (i32.const 0)) (global $gp_pad (mut i32) (i32.const 0))
  (global $gp_f (mut i64) (i64.const 0)) (global $gp_tail (mut i32) (i32.const 0))
  (global $gp_eax (mut i32) (i32.const 0)) (global $gp_ecx (mut i32) (i32.const 0))
  (global $gp_edx (mut i32) (i32.const 0)) (global $gp_ebx (mut i32) (i32.const 0))
  (global $gp_esi (mut i32) (i32.const 0)) (global $gp_edi (mut i32) (i32.const 0))
  (global $gp_ebp (mut i32) (i32.const 0))
  (global $gp_cost (mut i32) (i32.const 0)) (global $gp_blk (mut i32) (i32.const 0))
  (global $gp_sw (mut i32) (i32.const 0)) (global $gp_top (mut i32) (i32.const 0))
  (global $gp_tag87 (mut i32) (i32.const 0)) (global $gp_rk (mut i32) (i32.const 0))
  (global $ge_dmin (mut i32) (i32.const 0x7FFFFFFF)) (global $ge_dmax (mut i32) (i32.const 0x80000000))
  (global $ge_logged (mut i32) (i32.const 0))

  ;; Counters ($GML_EVAL_STATS, dword k at +k*4; the export gml_eval_stat):
  ;;   0 entries  1 native  2 declined  3 nodes evaluated natively
  ;;   4 diff compared  5 diff mismatched  6 diff lost (unwound)  7 diff
  ;;   skipped (nested under a pending one)  8 declined on budget
  ;;   16+r decline reason r: 0 call node, 1 kind 7 (array/qualified var),
  ;;   2 other kind, 3 builtin getter, 4 string, 5 instance-iterating owner,
  ;;   6 var not found / nil list / nil instance, 7 operator not modeled,
  ;;   8 NaN / division by zero, 9 read overlaps the result or the stack,
  ;;   10 depth, 12 x87 slot in use, 13 Move form declined, 14 result record
  ;;   holds a string
  ;;   32+b diff mismatches by field b (0 record, 1 EAX, 2 ECX, 3 EDX, 4
  ;;   EBX/ESI/EDI/EBP, 5 EFLAGS, 6 x87 TOP/tag, 7 x87 status, 8 branches)
  ;;   0x100 + id: builtin getter declines by variable id (id < 256)
  (global $GML_EVAL_STATS i32 (region.addr $GML_EVAL_STATS 0))
  (global $GML_EVAL_STATS_SIZE i32 (region.size $GML_EVAL_STATS))
  (func $ge_stat (param $k i32)
    (local $a i32)
    (local.set $a (i32.add (global.get $GML_EVAL_STATS) (i32.shl (local.get $k) (i32.const 2))))
    (i32.atomic.rmw.add (local.get $a) (i32.const 1))
    (drop))
  (func (export "gml_eval_stat") (param $k i32) (result i32)
    (if (i32.eq (local.get $k) (i32.const -1)) (then (return (global.get $ge_dmin))))
    (if (i32.eq (local.get $k) (i32.const -2)) (then (return (global.get $ge_dmax))))
    (if (i32.ge_u (local.get $k) (i32.shr_u (global.get $GML_EVAL_STATS_SIZE) (i32.const 2))) (then (return (i32.const 0))))
    (i32.atomic.load (i32.add (global.get $GML_EVAL_STATS) (i32.shl (local.get $k) (i32.const 2)))))
  (func (export "set_gml_diff") (param $on i32)
    (global.set $ge_diff (i32.ne (local.get $on) (i32.const 0)))
    (global.set $ge_pend (i32.const 0))
    (call $dbg_recompute))
  (func (export "get_gml_diff") (result i32) (global.get $ge_diff))

  ;; ---- the gate ------------------------------------------------------------
  (func $ge_fnv (param $lo i32) (param $hi i32) (result i32)
    (local $h i32)
    (local.set $h (i32.const 0x811c9dc5))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $lo) (local.get $hi)))
      (local.set $h (i32.mul (i32.xor (local.get $h) (call $gl8 (local.get $lo))) (i32.const 0x01000193)))
      (local.set $lo (i32.add (local.get $lo) (i32.const 1)))
      (br $l)))
    (local.get $h))
  ;; Is the evaluator at $eip this build's, with every callee it models?
  (func $ge_check (param $eip i32) (result i32)
    (local $ti i32)
    (if (i32.ne (local.get $eip) (global.get $GE_EVAL)) (then (return (i32.const 0))))
    (if (i32.ne (call $gl32 (local.get $eip)) (i32.const 0x8b575653)) (then (return (i32.const 0))))
    ;; the evaluator, its node routines, the operator routines with their
    ;; constants, the variable read and its lookups
    (if (i32.ne (call $ge_fnv (i32.const 0x525af8) (i32.const 0x5278fa)) (i32.const 0x329db849)) (then (return (i32.const 0))))
    ;; the variable-list lookup
    (if (i32.ne (call $ge_fnv (i32.const 0x4a8a30) (i32.const 0x4a8b0f)) (i32.const 0x8c70cd7f)) (then (return (i32.const 0))))
    ;; RTL _LStrArrayClr and DynArray length
    (if (i32.ne (call $ge_fnv (i32.const 0x405958) (i32.const 0x405987)) (i32.const 0x1417b900)) (then (return (i32.const 0))))
    (if (i32.ne (call $ge_fnv (i32.const 0x406d64) (i32.const 0x406d6c)) (i32.const 0x567cdfc7)) (then (return (i32.const 0))))
    ;; the builtin getters modeled in $ge_getter: argument0/1, room; x, y;
    ;; visible; sprite_index, image_index
    (if (i32.ne (call $ge_fnv (i32.const 0x51f04c) (i32.const 0x51f085)) (i32.const 0xa6fc2fe2)) (then (return (i32.const 0))))
    (if (i32.ne (call $ge_fnv (i32.const 0x51f248) (i32.const 0x51f25a)) (i32.const 0x98553db5)) (then (return (i32.const 0))))
    (if (i32.ne (call $ge_fnv (i32.const 0x5238e8) (i32.const 0x52390f)) (i32.const 0x61cce4ab)) (then (return (i32.const 0))))
    (if (i32.ne (call $ge_fnv (i32.const 0x523a88) (i32.const 0x523aa5)) (i32.const 0x1bf418be)) (then (return (i32.const 0))))
    (if (i32.ne (call $ge_fnv (i32.const 0x523b40) (i32.const 0x523b63)) (i32.const 0x851d814c)) (then (return (i32.const 0))))
    ;; _CopyRecord, _InitializeRecord, _FinalizeRecord: the fold's checked bodies
    (if (i32.eqz (call $d_check (global.get $GE_CR) (i32.const 5))) (then (return (i32.const 0))))
    (if (i32.eqz (call $d_check (global.get $GE_IR) (i32.const 6))) (then (return (i32.const 0))))
    (if (i32.eqz (call $d_check (global.get $GE_FR) (i32.const 3))) (then (return (i32.const 0))))
    ;; the value record: 24 bytes, one AnsiString at +0x10
    (local.set $ti (call $gl32 (global.get $GE_TI_PTR)))
    (if (i32.ne (call $d_one_str_field (local.get $ti)) (i32.const 0x11)) (then (return (i32.const 0))))
    (i32.eq (call $gl32 (i32.add (local.get $ti) (i32.add (call $gl8 (i32.add (local.get $ti) (i32.const 1))) (i32.const 2))))
            (i32.const 0x18)))
  ;; From $dfold_reg_tree: register the ranges and fix the build's constants.
  ;; 0 declines the fold (no room, or a callee form the native copy lacks).
  (func $ge_reg (result i32)
    (local $op i32) (local $ti i32) (local $ir i32)
    (if (i32.eqz (call $dfold_reg (i32.const 0x525af8) (i32.const 0x5278fa))) (then (return (i32.const 0))))
    (if (i32.eqz (call $dfold_reg (i32.const 0x4a8a30) (i32.const 0x4a8b0f))) (then (return (i32.const 0))))
    (if (i32.eqz (call $dfold_reg (i32.const 0x405958) (i32.const 0x405987))) (then (return (i32.const 0))))
    (if (i32.eqz (call $dfold_reg (i32.const 0x406d64) (i32.const 0x406d6c))) (then (return (i32.const 0))))
    (if (i32.eqz (call $dfold_reg (i32.const 0x51f04c) (i32.const 0x51f25a))) (then (return (i32.const 0))))
    (if (i32.eqz (call $dfold_reg (i32.const 0x5238e8) (i32.const 0x523b63))) (then (return (i32.const 0))))
    (if (i32.eqz (call $dfold_reg_tree (global.get $GE_IR) (i32.const 6))) (then (return (i32.const 0))))
    (if (i32.eqz (call $dfold_reg_tree (global.get $GE_FR) (i32.const 3))) (then (return (i32.const 0))))
    ;; _CopyRecord with a checked Move for both its spans (bits 8/9, 11)
    (local.set $op (call $dfold_op (global.get $GE_CR)))
    (if (i32.ne (i32.and (local.get $op) (i32.const 0xFF)) (i32.const 5)) (then (return (i32.const 0))))
    (if (i32.eqz (i32.and (local.get $op) (i32.const 0x800))) (then (return (i32.const 0))))
    (global.set $ge_form (select (i32.const 8) (i32.const 9) (i32.ne (i32.and (local.get $op) (i32.const 0x100)) (i32.const 0))))
    (local.set $ti (call $gl32 (global.get $GE_TI_PTR)))
    ;; _InitializeRecord of the temp record: its plan's count (any address)
    (local.set $ir (call $di_plan (i32.const 1) (i32.const 0x10000) (local.get $ti) (i32.const 0)))
    (if (i32.lt_s (local.get $ir) (i32.const 0)) (then (return (i32.const 0))))
    (global.set $ge_ir (local.get $ir))
    (global.set $ge_ti (local.get $ti))
    (global.set $ge_eneg (call $fpu_load_m80 (global.get $GE_ENEG)))
    (global.set $ge_epos (call $fpu_load_m80 (global.get $GE_EPOS)))
    (i32.const 1))

  ;; ---- the plan --------------------------------------------------------------
  (func $ge_fail (param $r i32) (result i32)
    (if (i32.eqz (global.get $ge_bad)) (then (global.set $ge_bad (i32.add (local.get $r) (i32.const 1)))))
    (i32.const -1))
  ;; A read of [a, a+n) the guest bodies make: it must not meet the result
  ;; record (written mid-walk by the guest) or the stack the bodies use.
  (func $ge_rd (param $a i32) (param $n i32)
    (local $e i32)
    (local.set $e (i32.add (local.get $a) (local.get $n)))
    (if (i32.or (i32.and (i32.lt_u (local.get $a) (i32.add (global.get $ge_res) (i32.const 24)))
                         (i32.gt_u (local.get $e) (global.get $ge_res)))
                (i32.or (i32.and (i32.lt_u (local.get $a) (global.get $ge_E))
                                 (i32.gt_u (local.get $e) (global.get $ge_lo)))
                        (i32.lt_u (local.get $e) (local.get $a))))
      (then (drop (call $ge_fail (i32.const 9))))))
  ;; x87 compare of a with b as FCOM leaves C3/C2/C0 (no NaN reaches here)
  (func $ge_cmp (param $a f64) (param $b f64)
    (global.set $ge_cc
      (select (i32.const 0x0100)
        (select (i32.const 0) (i32.const 0x4000) (f64.gt (local.get $a) (local.get $b)))
        (f64.lt (local.get $a) (local.get $b)))))

  ;; _CopyRecord(dst, src): its branches from the CALL to its RET, both in;
  ;; the image is src's 24 bytes. Strings must be nil (no refcount traffic).
  (func $ge_copy (param $src i32) (param $dst i32) (result i32)
    (local $m16 i32) (local $m4 i32)
    (call $ge_rd (local.get $src) (i32.const 24))
    (if (call $gl32 (i32.add (local.get $src) (i32.const 0x10))) (then (return (call $ge_fail (i32.const 4)))))
    (if (i32.and (i32.ne (local.get $src) (local.get $dst))
                 (i32.lt_u (i32.add (i32.sub (local.get $dst) (local.get $src)) (i32.const 24)) (i32.const 48)))
      (then (return (call $ge_fail (i32.const 9)))))
    (local.set $m16 (call $d_move_br (global.get $ge_form) (local.get $src) (local.get $dst) (i32.const 16)))
    (local.set $m4 (call $d_move_br (global.get $ge_form) (i32.add (local.get $src) (i32.const 20))
                                    (i32.add (local.get $dst) (i32.const 20)) (i32.const 4)))
    (if (i32.or (i32.lt_s (local.get $m16) (i32.const 0)) (i32.lt_s (local.get $m4) (i32.const 0)))
      (then (return (call $ge_fail (i32.const 13)))))
    (global.set $gv_tag (call $gl32 (local.get $src)))
    (global.set $gv_pad (call $gl32 (i32.add (local.get $src) (i32.const 4))))
    (global.set $gv_f (call $gl64 (i32.add (local.get $src) (i32.const 8))))
    (global.set $gv_tail (call $gl32 (i32.add (local.get $src) (i32.const 0x14))))
    ;; CALL, jle, the leading Move's CALL/body/RET, jz, _LStrAsg nil/nil and
    ;; its CALL/RET, JMP, jnz, the tail Move's CALL/body/RET, jle, RET
    (i32.add (i32.const 15) (i32.add (local.get $m16) (local.get $m4))))

  ;; The variable-list lookup (eax = list, edx = id, ecx = 0): from its
  ;; CALL's target to its RET 4, both in.
  (func $ge_vl (param $list i32) (param $id i32) (param $dst i32) (result i32)
    (local $n i32) (local $rows i32) (local $i i32) (local $c i32)
    (if (i32.eqz (local.get $list)) (then (return (call $ge_fail (i32.const 6)))))
    (call $ge_rd (local.get $list) (i32.const 12))
    (local.set $n (call $gl32 (i32.add (local.get $list) (i32.const 8))))
    (local.set $rows (call $gl32 (i32.add (local.get $list) (i32.const 4))))
    (if (i32.or (i32.le_s (local.get $n) (i32.const 0)) (i32.gt_s (local.get $n) (i32.const 0x100000)))
      (then (return (call $ge_fail (i32.const 6)))))
    (local.set $i (i32.sub (local.get $n) (i32.const 1)))
    (block $found (loop $l
      (br_if $found (i32.eq (call $gl32 (i32.add (local.get $rows) (i32.mul (local.get $i) (i32.const 40)))) (local.get $id)))
      (local.set $i (i32.sub (local.get $i) (i32.const 1)))
      (if (i32.lt_s (local.get $i) (i32.const 0)) (then (return (call $ge_fail (i32.const 6)))))
      (br $l)))
    (call $ge_rd (i32.add (local.get $rows) (i32.mul (local.get $i) (i32.const 40)))
                 (i32.mul (i32.sub (local.get $n) (local.get $i)) (i32.const 40)))
    (local.set $c (call $ge_copy (i32.add (i32.add (local.get $rows) (i32.mul (local.get $i) (i32.const 40))) (i32.const 8))
                                 (local.get $dst)))
    (if (i32.lt_s (local.get $c) (i32.const 0)) (then (return (i32.const -1))))
    ;; jl, two per row scanned (the match's jnz and JMP included), jl, jnz,
    ;; the copy, JMP, RET 4
    (i32.add (i32.add (i32.const 5) (i32.shl (i32.sub (local.get $n) (local.get $i)) (i32.const 1))) (local.get $c)))
  ;; The instance get (eax = instance, edx = id >= 10000): CALL, its jge,
  ;; CALL lookup, lookup, RET 4, then the caller's JMP.
  (func $ge_inst (param $inst i32) (param $id i32) (param $dst i32) (result i32)
    (local $v i32)
    (if (i32.eqz (local.get $inst)) (then (return (call $ge_fail (i32.const 6)))))
    ;; a builtin variable: jge, CALL [getter], the getter, JMP, RET 4, the
    ;; caller's JMP
    (if (i32.lt_s (local.get $id) (i32.const 10000))
      (then
        (local.set $v (call $ge_getter (local.get $inst) (local.get $id) (local.get $dst)))
        (if (i32.lt_s (local.get $v) (i32.const 0)) (then (return (i32.const -1))))
        (return (i32.add (local.get $v) (i32.const 6)))))
    (call $ge_rd (i32.add (local.get $inst) (i32.const 0x104)) (i32.const 4))
    (local.set $v (call $ge_vl (call $gl32 (i32.add (local.get $inst) (i32.const 0x104))) (local.get $id) (local.get $dst)))
    (if (i32.lt_s (local.get $v) (i32.const 0)) (then (return (i32.const -1))))
    (i32.add (local.get $v) (i32.const 5)))
  ;; A builtin variable's getter (eax = instance, ecx = dst): its branches,
  ;; its RET in. The simple ones write the tag (0) and the f64 only.
  (func $ge_getter (param $inst i32) (param $id i32) (param $dst i32) (result i32)
    (local $g i32) (local $p i32) (local $c i32)
    (local.set $g (call $gl32 (i32.add (i32.const 0x6c8e1c) (i32.mul (local.get $id) (i32.const 80)))))
    (block $simple
      ;; x, y: the f64 at +0x50 / +0x58; image_index at +0x10
      (if (i32.or (i32.or (i32.eq (local.get $g) (i32.const 0x5238e8)) (i32.eq (local.get $g) (i32.const 0x5238fc)))
                  (i32.eq (local.get $g) (i32.const 0x523b50)))
        (then
          (local.set $p (i32.add (local.get $inst)
            (select (i32.const 0x10) (select (i32.const 0x50) (i32.const 0x58) (i32.eq (local.get $g) (i32.const 0x5238e8)))
                    (i32.eq (local.get $g) (i32.const 0x523b50)))))
          (call $ge_rd (local.get $p) (i32.const 8))
          (global.set $gv_f (call $gl64 (local.get $p)))
          (br $simple)))
      ;; sprite_index: FILD the i32 at +8
      (if (i32.eq (local.get $g) (i32.const 0x523b40))
        (then
          (call $ge_rd (i32.add (local.get $inst) (i32.const 8)) (i32.const 4))
          (global.set $gv_f (i64.reinterpret_f64 (f64.convert_i32_s (call $gl32 (i32.add (local.get $inst) (i32.const 8))))))
          (br $simple)))
      ;; visible: the sign-extended byte at +0xc8
      (if (i32.eq (local.get $g) (i32.const 0x523a88))
        (then
          (call $ge_rd (i32.add (local.get $inst) (i32.const 0xc8)) (i32.const 1))
          (global.set $gv_f (i64.reinterpret_f64 (f64.convert_i32_s
            (i32.extend8_s (call $gl8 (i32.add (local.get $inst) (i32.const 0xc8)))))))
          (br $simple)))
      ;; room: FILD [[0x58f408]]
      (if (i32.eq (local.get $g) (i32.const 0x51f248))
        (then
          (call $ge_rd (i32.const 0x58f408) (i32.const 4))
          (local.set $p (call $gl32 (i32.const 0x58f408)))
          (call $ge_rd (local.get $p) (i32.const 4))
          (global.set $gv_f (i64.reinterpret_f64 (f64.convert_i32_s (call $gl32 (local.get $p)))))
          (br $simple)))
      ;; argument0 / argument1: _CopyRecord from [0x58f6e4] (+0x18); push,
      ;; CALL, RET
      (if (i32.or (i32.eq (local.get $g) (i32.const 0x51f04c)) (i32.eq (local.get $g) (i32.const 0x51f068)))
        (then
          (call $ge_rd (i32.const 0x58f6e4) (i32.const 4))
          (local.set $c (call $ge_copy
            (i32.add (call $gl32 (i32.const 0x58f6e4)) (select (i32.const 0) (i32.const 0x18) (i32.eq (local.get $g) (i32.const 0x51f04c))))
            (local.get $dst)))
          (if (i32.lt_s (local.get $c) (i32.const 0)) (then (return (i32.const -1))))
          (return (i32.add (local.get $c) (i32.const 1)))))
      (if (i32.lt_u (local.get $id) (i32.const 256)) (then (call $ge_stat (i32.add (i32.const 0x100) (local.get $id)))))
      (return (call $ge_fail (i32.const 3))))
    ;; tag 0 and the f64; the rest of dst stays. Only the result record's
    ;; rest is ever observed (a temp is always a right operand), and the
    ;; plan declined a result record holding a string.
    (global.set $gv_tag (i32.const 0))
    (if (i32.eq (local.get $dst) (global.get $ge_res))
      (then (global.set $gv_pad (call $gl32 (i32.add (local.get $dst) (i32.const 4))))
            (global.set $gv_tail (call $gl32 (i32.add (local.get $dst) (i32.const 0x14)))))
      (else (global.set $gv_pad (i32.const 0)) (global.set $gv_tail (i32.const 0))))
    (i32.const 1))
  ;; The global get: CALL, CALL lookup, lookup, RET, the caller's JMP.
  (func $ge_glob (param $id i32) (param $dst i32) (result i32)
    (local $v i32)
    (call $ge_rd (global.get $GE_GLIST) (i32.const 4))
    (local.set $v (call $ge_vl (call $gl32 (global.get $GE_GLIST)) (local.get $id) (local.get $dst)))
    (if (i32.lt_s (local.get $v) (i32.const 0)) (then (return (i32.const -1))))
    (i32.add (local.get $v) (i32.const 4)))
  ;; The variable read (kind 8, index 0): from its CALL's target to its RET.
  (func $ge_var (param $node i32) (param $dst i32) (result i32)
    (local $owner i32) (local $id i32) (local $k i32) (local $p i32) (local $arr i32)
    (local $n i32) (local $i i32) (local $gf i32) (local $flag i32)
    (local.set $owner (call $gl32 (i32.add (local.get $node) (i32.const 8))))
    (local.set $id (call $gl32 (i32.add (local.get $node) (i32.const 4))))
    (local.set $k (i32.add (local.get $owner) (i32.const 7)))
    (if (i32.or (i32.gt_u (local.get $k) (i32.const 6))
                (i32.or (i32.eq (local.get $k) (i32.const 3)) (i32.eq (local.get $k) (i32.const 4))))
      (then (return (call $ge_fail (i32.const 5)))))
    (call $ge_rd (global.get $ge_ctx) (i32.const 12))
    (block $done
      ;; -7 local: test edi; jz, CALL lookup, lookup, jnz, JMP
      (if (i32.eqz (local.get $k))
        (then
          (local.set $p (call $ge_vl (call $gl32 (i32.add (global.get $ge_ctx) (i32.const 8))) (local.get $id) (local.get $dst)))
          (if (i32.lt_s (local.get $p) (i32.const 0)) (then (return (i32.const -1))))
          (local.set $p (i32.add (local.get $p) (i32.const 4)))
          (br $done)))
      ;; -6 unqualified: the global-flag test (jl, RET; or jl, CALL length,
      ;; its jz and RET, jge, RET), CALL, jz, then global or self
      (if (i32.eq (local.get $k) (i32.const 1))
        (then
          (local.set $gf (i32.const 2))
          (if (i32.ge_s (i32.sub (local.get $id) (i32.const 100000)) (i32.const 0))
            (then
              (local.set $gf (i32.const 6))
              (call $ge_rd (global.get $GE_GFLAGS) (i32.const 4))
              (local.set $arr (call $gl32 (global.get $GE_GFLAGS)))
              (if (local.get $arr)
                (then (call $ge_rd (i32.sub (local.get $arr) (i32.const 4)) (i32.const 4))
                      (local.set $n (call $gl32 (i32.sub (local.get $arr) (i32.const 4))))))
              (local.set $i (i32.sub (local.get $id) (i32.const 100000)))
              (if (i32.lt_s (local.get $i) (local.get $n))
                (then (call $ge_rd (i32.add (local.get $arr) (local.get $i)) (i32.const 1))
                      (local.set $flag (call $gl8 (i32.add (local.get $arr) (local.get $i))))))))
          (local.set $p (if (result i32) (local.get $flag)
            (then (call $ge_glob (local.get $id) (local.get $dst)))
            (else (call $ge_inst (call $gl32 (global.get $ge_ctx)) (local.get $id) (local.get $dst)))))
          (if (i32.lt_s (local.get $p) (i32.const 0)) (then (return (i32.const -1))))
          (local.set $p (i32.add (local.get $p) (i32.add (local.get $gf) (i32.const 2))))
          (br $done)))
      ;; -5 global
      (if (i32.eq (local.get $k) (i32.const 2))
        (then (local.set $p (call $ge_glob (local.get $id) (local.get $dst))) (br $done)))
      ;; -2 other, -1 self
      (local.set $p (call $ge_inst
        (call $gl32 (i32.add (global.get $ge_ctx) (select (i32.const 4) (i32.const 0) (i32.eq (local.get $k) (i32.const 5)))))
        (local.get $id) (local.get $dst))))
    (if (i32.lt_s (local.get $p) (i32.const 0)) (then (return (i32.const -1))))
    ;; jnz, JMP, ja, the table JMP, the path, jnz, CALL _LStrArrayClr and its
    ;; 4 nil slots (jz, jnz each) and RET, RET to the epilogue, RET
    (i32.add (local.get $p) (i32.const 17)))

  ;; The unary operator on the image (tag 0): the operator routine's branches
  ;; from its CALL's target to its RET 4.
  (func $ge_unop (param $op i32) (result i32)
    (local $v f64)
    (if (global.get $gv_tag) (then (return (call $ge_fail (i32.const 4)))))
    (local.set $v (f64.reinterpret_i64 (global.get $gv_f)))
    (if (call $fpu_is_nan (local.get $v)) (then (return (call $ge_fail (i32.const 8)))))
    ;; 203 ! : jz, jz, fcomp 0.5f, jb, JMP, RET 4
    (if (i32.eq (local.get $op) (i32.const 203))
      (then
        (call $ge_cmp (local.get $v) (f64.const 0.5))
        (global.set $gv_f (select (i64.const 0x3ff0000000000000) (i64.const 0) (f64.lt (local.get $v) (f64.const 0.5))))
        (return (i32.const 5))))
    ;; 210 + : jz, jz, jz, RET 4
    (if (i32.eq (local.get $op) (i32.const 210)) (then (return (i32.const 4))))
    ;; 211 - : jz, jz, jz, jz, fchs, JMP, RET 4
    (if (i32.eq (local.get $op) (i32.const 211))
      (then (global.set $gv_f (i64.xor (global.get $gv_f) (i64.const 0x8000000000000000)))
            (return (i32.const 6))))
    (call $ge_fail (i32.const 7)))

  ;; The binary operator (left image in the params, right in $gv_*): the
  ;; result image (the left record with its value replaced) and the
  ;; operator routine's branches from its CALL's target to its RET 8.
  (func $ge_binop (param $op i32) (param $ltag i32) (param $lf i64) (result i32)
    (local $l f64) (local $r f64) (local $v f64) (local $d f64) (local $b i32) (local $t i32)
    (if (i32.or (local.get $ltag) (global.get $gv_tag)) (then (return (call $ge_fail (i32.const 4)))))
    (local.set $l (f64.reinterpret_i64 (local.get $lf)))
    (local.set $r (f64.reinterpret_i64 (global.get $gv_f)))
    (if (i32.or (call $fpu_is_nan (local.get $l)) (call $fpu_is_nan (local.get $r)))
      (then (return (call $ge_fail (i32.const 8)))))
    (block $arith
      (block $logic
        ;; the dispatch chain: + 4, - 4, * 5, / 6; then the path's jnz/jz
        ;; pair, its JMP, and RET 8
        (if (i32.eq (local.get $op) (i32.const 210))
          (then (local.set $v (call $fpu_arith (local.get $l) (local.get $r) (i32.const 0)))
                (local.set $b (i32.const 8)) (br $arith)))
        (if (i32.eq (local.get $op) (i32.const 211))
          (then (local.set $v (call $fpu_arith (local.get $l) (local.get $r) (i32.const 4)))
                (local.set $b (i32.const 8)) (br $arith)))
        (if (i32.eq (local.get $op) (i32.const 212))
          (then (local.set $v (call $fpu_arith (local.get $l) (local.get $r) (i32.const 1)))
                (local.set $b (i32.const 9)) (br $arith)))
        ;; / : fcomp r with 0.0f and its jnz first
        (if (i32.eq (local.get $op) (i32.const 213))
          (then (if (f64.eq (local.get $r) (f64.const 0)) (then (return (call $ge_fail (i32.const 8)))))
                (call $ge_cmp (local.get $r) (f64.const 0))
                (local.set $v (call $fpu_arith (local.get $l) (local.get $r) (i32.const 6)))
                (local.set $b (i32.const 11)) (br $arith)))
        ;; && (dispatch 6): jnz, jz, fcomp l 0.5f, jb; [fcomp r, jnb]; JMP(s)
        (if (i32.eq (local.get $op) (i32.const 201))
          (then
            (call $ge_cmp (local.get $l) (f64.const 0.5))
            (if (f64.lt (local.get $l) (f64.const 0.5))
              (then (local.set $t (i32.const 0)) (local.set $b (i32.const 12)) (br $logic)))
            (call $ge_cmp (local.get $r) (f64.const 0.5))
            (local.set $t (f64.ge (local.get $r) (f64.const 0.5)))
            (local.set $b (select (i32.const 12) (i32.const 13) (local.get $t)))
            (br $logic)))
        ;; || (dispatch 7)
        (if (i32.eq (local.get $op) (i32.const 202))
          (then
            (call $ge_cmp (local.get $l) (f64.const 0.5))
            (if (f64.ge (local.get $l) (f64.const 0.5))
              (then (local.set $t (i32.const 1)) (local.set $b (i32.const 12)) (br $logic)))
            (call $ge_cmp (local.get $r) (f64.const 0.5))
            (local.set $t (f64.ge (local.get $r) (f64.const 0.5)))
            (local.set $b (select (i32.const 13) (i32.const 14) (local.get $t)))
            (br $logic)))
        ;; the comparisons: dispatch 5 (101) or 8 (204-209), the tag test and
        ;; real test, the inner dispatch, the body, RET 8
        (if (i32.or (i32.eq (local.get $op) (i32.const 101))
                    (i32.lt_u (i32.sub (local.get $op) (i32.const 204)) (i32.const 6)))
          (then
            (local.set $d (call $fpu_arith (local.get $l) (local.get $r) (i32.const 4)))
            (if (call $fpu_is_nan (local.get $d)) (then (return (call $ge_fail (i32.const 8)))))
            (local.set $b (select (i32.const 8) (i32.const 11) (i32.eq (local.get $op) (i32.const 101))))
            ;; 204 < : seta (eneg > diff)
            (if (i32.eq (local.get $op) (i32.const 204))
              (then (call $ge_cmp (global.get $ge_eneg) (local.get $d))
                    (local.set $t (f64.gt (global.get $ge_eneg) (local.get $d)))
                    (local.set $b (i32.add (local.get $b) (i32.const 5)))))
            ;; 205 <= : setnb (epos >= diff)
            (if (i32.eq (local.get $op) (i32.const 205))
              (then (call $ge_cmp (global.get $ge_epos) (local.get $d))
                    (local.set $t (f64.ge (global.get $ge_epos) (local.get $d)))
                    (local.set $b (i32.add (local.get $b) (i32.const 6)))))
            ;; 206 == / 101: eneg < diff < epos (jnb, ja)
            (if (i32.or (i32.eq (local.get $op) (i32.const 206)) (i32.eq (local.get $op) (i32.const 101)))
              (then
                (local.set $b (i32.add (local.get $b) (select (i32.const 3) (i32.const 2) (i32.eq (local.get $op) (i32.const 101)))))
                (call $ge_cmp (global.get $ge_eneg) (local.get $d))
                (if (i32.eqz (f64.lt (global.get $ge_eneg) (local.get $d)))
                  (then (local.set $t (i32.const 0)) (local.set $b (i32.add (local.get $b) (i32.const 3))))
                  (else
                    (call $ge_cmp (global.get $ge_epos) (local.get $d))
                    (local.set $t (f64.gt (global.get $ge_epos) (local.get $d)))
                    (local.set $b (i32.add (local.get $b) (select (i32.const 3) (i32.const 4) (local.get $t))))))))
            ;; 207 != : eneg > diff or epos < diff (ja, jb)
            (if (i32.eq (local.get $op) (i32.const 207))
              (then
                (local.set $b (i32.add (local.get $b) (i32.const 2)))
                (call $ge_cmp (global.get $ge_eneg) (local.get $d))
                (if (f64.gt (global.get $ge_eneg) (local.get $d))
                  (then (local.set $t (i32.const 1)) (local.set $b (i32.add (local.get $b) (i32.const 2))))
                  (else
                    (call $ge_cmp (global.get $ge_epos) (local.get $d))
                    (local.set $t (f64.lt (global.get $ge_epos) (local.get $d)))
                    (local.set $b (i32.add (local.get $b) (select (i32.const 3) (i32.const 4) (local.get $t))))))))
            ;; 208 >= : setbe (eneg <= diff)
            (if (i32.eq (local.get $op) (i32.const 208))
              (then (call $ge_cmp (global.get $ge_eneg) (local.get $d))
                    (local.set $t (f64.le (global.get $ge_eneg) (local.get $d)))
                    (local.set $b (i32.add (local.get $b) (i32.const 4)))))
            ;; 209 > : setb (epos < diff)
            (if (i32.eq (local.get $op) (i32.const 209))
              (then (call $ge_cmp (global.get $ge_epos) (local.get $d))
                    (local.set $t (f64.lt (global.get $ge_epos) (local.get $d)))
                    (local.set $b (i32.add (local.get $b) (i32.const 5)))))
            (br $logic)))
        (return (call $ge_fail (i32.const 7))))
      ;; a 0/1 result: FILD, FSTP m64; the comparisons also store tag 0
      (global.set $gv_tag (i32.const 0))
      (global.set $gv_f (select (i64.const 0x3ff0000000000000) (i64.const 0) (local.get $t)))
      (return (local.get $b)))
    (if (call $fpu_is_nan (local.get $v)) (then (return (call $ge_fail (i32.const 8)))))
    (global.set $gv_tag (i32.const 0))
    (global.set $gv_f (i64.reinterpret_f64 (local.get $v)))
    (local.get $b))

  ;; One evaluate call (eax = ctx, edx = node, ecx = dst) entered with ESP =
  ;; $E: its branches from the entry to its RET, both in; -1 declines.
  (func $ge_node (param $node i32) (param $dst i32) (param $E i32) (param $depth i32) (result i32)
    (local $kind i32) (local $t i32) (local $u i32) (local $h i32) (local $c i32)
    (local $ltag i32) (local $lpad i32) (local $lf i64) (local $ltail i32)
    (if (i32.gt_u (local.get $depth) (i32.const 64)) (then (return (call $ge_fail (i32.const 10)))))
    (call $ge_rd (local.get $node) (i32.const 0x34))
    (global.set $ge_nodes (i32.add (global.get $ge_nodes) (i32.const 1)))
    (local.set $kind (call $gl32 (local.get $node)))
    ;; 5 constant: jge, jz; CALL _CopyRecord ... RET; JMP; RET
    (if (i32.eq (local.get $kind) (i32.const 5))
      (then
        (local.set $c (call $ge_copy (i32.add (local.get $node) (i32.const 0x10)) (local.get $dst)))
        (if (i32.lt_s (local.get $c) (i32.const 0)) (then (return (i32.const -1))))
        (if (i32.eqz (local.get $depth))
          (then (global.set $ge_rk (i32.const 5))
                (global.set $ge_rsrc (i32.add (local.get $node) (i32.const 0x10)))))
        (return (i32.add (local.get $c) (i32.const 4)))))
    ;; 8 variable: jge, jb; CALL; the read; JMP; RET
    (if (i32.eq (local.get $kind) (i32.const 8))
      (then
        (local.set $c (call $ge_var (local.get $node) (local.get $dst)))
        (if (i32.lt_s (local.get $c) (i32.const 0)) (then (return (i32.const -1))))
        (if (i32.eqz (local.get $depth)) (then (global.set $ge_rk (i32.const 8))))
        (return (i32.add (local.get $c) (i32.const 5)))))
    (if (i32.eq (local.get $kind) (i32.const 6)) (then (return (call $ge_fail (i32.const 0)))))
    (if (i32.eq (local.get $kind) (i32.const 7)) (then (return (call $ge_fail (i32.const 1)))))
    (if (i32.eq (local.get $kind) (i32.const 1010))
      (then
        ;; unary: its child into dst, then the operator on it
        (local.set $h (call $gl32 (i32.add (local.get $node) (i32.const 0x2c))))
        (call $ge_rd (local.get $h) (i32.const 4))
        (local.set $u (call $gl32 (local.get $h)))
        (local.set $t (call $ge_node (local.get $u) (local.get $dst) (i32.sub (local.get $E) (i32.const 36))
                                     (i32.add (local.get $depth) (i32.const 1))))
        (if (i32.lt_s (local.get $t) (i32.const 0)) (then (return (i32.const -1))))
        (local.set $c (call $ge_unop (call $gl32 (i32.add (local.get $node) (i32.const 4)))))
        (if (i32.lt_s (local.get $c) (i32.const 0)) (then (return (i32.const -1))))
        (if (i32.eqz (local.get $depth))
          (then (global.set $ge_rk (i32.const 1010))
                (global.set $ge_redx (call $gl32 (i32.add (local.get $u) (i32.const 0x30))))))
        ;; jge jb jz, CALL; CALL eval, the child, jnz, CALL op, op, jnz, RET;
        ;; JMP, RET
        (return (i32.add (i32.add (local.get $t) (local.get $c)) (i32.const 11)))))
    (if (i32.eq (local.get $kind) (i32.const 1011))
      (then
        ;; binary: left into dst, right into the frame's temp record, then the
        ;; operator into dst. Both operands always run (no short circuit).
        (local.set $h (call $gl32 (i32.add (local.get $node) (i32.const 0x2c))))
        (call $ge_rd (local.get $h) (i32.const 4))
        (local.set $u (call $gl32 (local.get $h)))
        (call $ge_rd (local.get $u) (i32.const 0x6c))
        (local.set $t (call $ge_node (local.get $u) (local.get $dst) (i32.sub (local.get $E) (i32.const 0x4c))
                                     (i32.add (local.get $depth) (i32.const 1))))
        (if (i32.lt_s (local.get $t) (i32.const 0)) (then (return (i32.const -1))))
        (local.set $ltag (global.get $gv_tag)) (local.set $lpad (global.get $gv_pad))
        (local.set $lf (global.get $gv_f)) (local.set $ltail (global.get $gv_tail))
        (local.set $c (call $ge_node (i32.add (local.get $u) (i32.const 0x38)) (i32.sub (local.get $E) (i32.const 0x2c))
                                     (i32.sub (local.get $E) (i32.const 0x4c)) (i32.add (local.get $depth) (i32.const 1))))
        (if (i32.lt_s (local.get $c) (i32.const 0)) (then (return (i32.const -1))))
        (local.set $t (i32.add (local.get $t) (local.get $c)))
        (local.set $c (call $ge_binop (call $gl32 (i32.add (local.get $node) (i32.const 4))) (local.get $ltag) (local.get $lf)))
        (if (i32.lt_s (local.get $c) (i32.const 0)) (then (return (i32.const -1))))
        ;; the result keeps the left record's other bytes
        (global.set $gv_pad (local.get $lpad))
        (global.set $gv_tail (local.get $ltail))
        (if (i32.eqz (local.get $depth)) (then (global.set $ge_rk (i32.const 1011))))
        ;; jge jb jz jz, CALL; CALL _InitializeRecord .. RET, CALL eval, left,
        ;; jnz, CALL eval, right, jnz, CALL op, op, jnz, CALL
        ;; _FinalizeRecord (nil: 10) .. RET, RET, RET; JMP, RET
        (return (i32.add (i32.add (local.get $t) (local.get $c))
                         (i32.add (global.get $ge_ir) (i32.const 29))))))
    (call $ge_fail (i32.const 2)))

  ;; The whole call: its branches (the final RET in), or -1.
  (func $ge_plan (param $ctx i32) (param $node i32) (param $res i32) (param $E i32) (result i32)
    (local $t i32)
    (global.set $ge_bad (i32.const 0))
    (global.set $ge_cc (i32.const -1))
    (global.set $ge_nodes (i32.const 0))
    (global.set $ge_ctx (local.get $ctx))
    (global.set $ge_res (local.get $res))
    (global.set $ge_E (local.get $E))
    (global.set $ge_lo (i32.sub (local.get $E) (i32.const 0x1800)))
    ;; the record typeinfo the bodies load must be the one checked
    (if (i32.ne (call $gl32 (global.get $GE_TI_PTR)) (global.get $ge_ti)) (then (return (call $ge_fail (i32.const 13)))))
    ;; an FLD into a valid register would raise a stack fault
    (if (call $fpu_is_valid (i32.const 7)) (then (return (call $ge_fail (i32.const 12)))))
    ;; the result record: no string (its release is not modeled), not in
    ;; the stack the bodies write
    (if (call $gl32 (i32.add (local.get $res) (i32.const 0x10))) (then (return (call $ge_fail (i32.const 14)))))
    (if (i32.and (i32.lt_u (local.get $res) (local.get $E))
                 (i32.gt_u (i32.add (local.get $res) (i32.const 24)) (global.get $ge_lo)))
      (then (return (call $ge_fail (i32.const 9)))))
    (local.set $t (call $ge_node (local.get $node) (local.get $res) (local.get $E) (i32.const 0)))
    (if (global.get $ge_bad) (then (return (i32.const -1))))
    (local.get $t))

  ;; The registers and flags the root's own tail leaves (EAX is 0: the
  ;; evaluator returns its status). Writes nothing in guest memory.
  (func $ge_regs
    (local $p i32) (local $s i32) (local $d i32)
    (i32.store (global.get $reg_base) (i32.const 0))
    (if (i32.eq (global.get $ge_rk) (i32.const 5))
      (then
        ;; _CopyRecord's tail Move(src+20, dst+20, 4): EDX = dst+20, then
        ;; Move's exit (d_move_run's registers, without its copy)
        (local.set $s (i32.add (global.get $ge_rsrc) (i32.const 20)))
        (local.set $d (i32.add (global.get $ge_res) (i32.const 20)))
        (i32.store offset=8 (global.get $reg_base) (local.get $d))
        (i32.store offset=4 (global.get $reg_base) (i32.const 4))
        (if (i32.eq (global.get $ge_form) (i32.const 9))
          (then
            (if (i32.eq (local.get $d) (local.get $s))
              (then (call $set_flags_sub (local.get $d) (local.get $s) (i32.const 0)) (return)))
            (i32.store offset=4 (global.get $reg_base) (i32.const 0))
            (if (i32.lt_u (local.get $d) (local.get $s))
              (then (call $set_flags_logic (i32.const 0)))
              (else (call $set_flags_add (i32.sub (local.get $d) (i32.const 4)) (i32.const 3) (i32.sub (local.get $d) (i32.const 1)))))
            (return)))
        (if (i32.eq (local.get $d) (local.get $s))
          (then (call $set_flags_sub (local.get $s) (local.get $d) (i32.const 0)) (return)))
        (i32.store offset=4 (global.get $reg_base) (call $gl32 (local.get $s)))
        (call $set_flags_sub (i32.const 4) (i32.const 8) (i32.const -4))
        (return)))
    (if (i32.eq (global.get $ge_rk) (i32.const 8))
      (then
        ;; pop ecx = the read's EBP; _LStrArrayClr: EDX = the last nil slot,
        ;; add ebx,4 then dec esi
        (local.set $p (i32.sub (global.get $ge_E) (i32.const 20)))
        (i32.store offset=4 (global.get $reg_base) (local.get $p))
        (i32.store offset=8 (global.get $reg_base) (i32.const 0))
        (local.set $p (i32.sub (local.get $p) (i32.const 0x24)))
        (call $set_flags_add (i32.add (local.get $p) (i32.const 12)) (i32.const 4) (i32.add (local.get $p) (i32.const 16)))
        (call $set_flags_dec (i32.const 1) (i32.const 0))
        (return)))
    (if (i32.eq (global.get $ge_rk) (i32.const 1010))
      (then
        ;; ECX = op minus the dispatch's subtrahends, EDX = the child's
        ;; position; test al,al with AL = 1
        (i32.store offset=4 (global.get $reg_base) (i32.const 0))
        (i32.store offset=8 (global.get $reg_base) (global.get $ge_redx))
        (call $set_flags_logic (i32.const 1))
        (global.set $flag_sign_shift (i32.const 7))
        (return)))
    ;; binary: _FinalizeRecord of the nil temp
    (i32.store offset=4 (global.get $reg_base) (i32.const 1))
    (i32.store offset=8 (global.get $reg_base) (i32.const 0))
    (call $set_flags_logic (i32.const 0))
    (call $set_flags_dec (i32.const 1) (i32.const 0)))

  ;; From $gmf_run: 0 falls back to the guest body, 1 done (the RET op follows).
  (func $ge_run (param $entry i32) (result i32)
    (local $E i32) (local $t i32) (local $res i32) (local $fa i32) (local $fb i32) (local $fc i32)
    (local $o1 i32) (local $o2 i32) (local $o3 i32) (local $o4 i32) (local $o5 i32) (local $o6 i32)
    (call $ge_stat (i32.const 0))
    (if (i32.and (global.get $ge_diff) (global.get $ge_pend))
      (then (call $ge_stat (i32.const 7)) (return (i32.const 0))))
    (local.set $E (i32.load offset=16 (global.get $reg_base)))
    (local.set $res (i32.load offset=4 (global.get $reg_base)))
    (local.set $t (call $ge_plan (i32.load (global.get $reg_base)) (i32.load offset=8 (global.get $reg_base))
                                 (local.get $res) (local.get $E)))
    (if (i32.lt_s (local.get $t) (i32.const 0))
      (then (call $ge_stat (i32.const 2))
            (call $ge_stat (i32.add (i32.const 15) (global.get $ge_bad)))
            (return (i32.const 0))))
    (if (global.get $ge_diff)
      (then
        ;; record what the guest must leave, then let it run
        (global.set $ge_pend (i32.const 1))
        (global.set $gp_esp (local.get $E))
        (global.set $gp_ret (call $gl32 (local.get $E)))
        (global.set $gp_res (local.get $res))
        (global.set $gp_node (i32.load offset=8 (global.get $reg_base)))
        (global.set $gp_rk (global.get $ge_rk))
        (global.set $gp_tag (global.get $gv_tag)) (global.set $gp_pad (global.get $gv_pad))
        (global.set $gp_f (global.get $gv_f)) (global.set $gp_tail (global.get $gv_tail))
        (global.set $gp_ebx (i32.load offset=12 (global.get $reg_base)))
        (global.set $gp_esi (i32.load offset=24 (global.get $reg_base)))
        (global.set $gp_edi (i32.load offset=28 (global.get $reg_base)))
        (global.set $gp_ebp (i32.load offset=20 (global.get $reg_base)))
        (global.set $gp_cost (local.get $t))
        (global.set $gp_blk (call $blocks_now))
        (global.set $gp_top (global.get $fpu_top))
        (global.set $gp_tag87 (global.get $fpu_tag))
        (global.set $gp_sw (if (result i32) (i32.ge_s (global.get $ge_cc) (i32.const 0))
          (then (i32.or (i32.and (global.get $fpu_sw) (i32.const 0xB8FF)) (global.get $ge_cc)))
          (else (global.get $fpu_sw))))
        ;; the registers and flags: computed on the live state, read back,
        ;; and the live state put back as it was
        (local.set $fa (i32.load (global.get $reg_base)))
        (local.set $fb (i32.load offset=4 (global.get $reg_base)))
        (local.set $fc (i32.load offset=8 (global.get $reg_base)))
        (local.set $o1 (global.get $flag_op)) (local.set $o2 (global.get $flag_a)) (local.set $o3 (global.get $flag_b))
        (local.set $o4 (global.get $flag_res)) (local.set $o5 (global.get $saved_cf)) (local.set $o6 (global.get $flag_sign_shift))
        (call $ge_regs)
        (global.set $ge_xfl (call $build_eflags))
        (global.set $gp_eax (i32.load (global.get $reg_base)))
        (global.set $gp_ecx (i32.load offset=4 (global.get $reg_base)))
        (global.set $gp_edx (i32.load offset=8 (global.get $reg_base)))
        (global.set $flag_op (local.get $o1)) (global.set $flag_a (local.get $o2)) (global.set $flag_b (local.get $o3))
        (global.set $flag_res (local.get $o4)) (global.set $saved_cf (local.get $o5)) (global.set $flag_sign_shift (local.get $o6))
        (i32.store (global.get $reg_base) (local.get $fa))
        (i32.store offset=4 (global.get $reg_base) (local.get $fb))
        (i32.store offset=8 (global.get $reg_base) (local.get $fc))
        (return (i32.const 0))))
    (if (i32.eqz (call $d_can (i32.sub (local.get $t) (i32.const 1))))
      (then (call $ge_stat (i32.const 8)) (return (i32.const 0))))
    ;; commit: the record, the registers, the x87 condition bits, the clock
    (call $gs32 (local.get $res) (global.get $gv_tag))
    (call $gs32 (i32.add (local.get $res) (i32.const 4)) (global.get $gv_pad))
    (call $gs64 (i32.add (local.get $res) (i32.const 8)) (global.get $gv_f))
    (call $gs32 (i32.add (local.get $res) (i32.const 0x14)) (global.get $gv_tail))
    (call $ge_regs)
    (if (i32.ge_s (global.get $ge_cc) (i32.const 0))
      (then (global.set $fpu_sw (i32.or (i32.and (global.get $fpu_sw) (i32.const 0xB8FF)) (global.get $ge_cc)))))
    (call $d_charge (i32.sub (local.get $t) (i32.const 1)))
    (call $ge_stat (i32.const 1))
    (i32.atomic.rmw.add (region.addr $GML_EVAL_STATS 12) (global.get $ge_nodes))
    (drop)
    (i32.const 1))
  ;; --gml-diff: the expected EFLAGS
  (global $ge_xfl (mut i32) (i32.const 0))

  ;; --gml-diff: from the run loop's debug section at each block entry.
  (func $ge_diff_check
    (local $esp i32) (local $m i32) (local $d i32) (local $b i32)
    (local.set $esp (i32.load offset=16 (global.get $reg_base)))
    ;; unwound past the call (an exception): forget it
    (if (i32.gt_u (local.get $esp) (i32.add (global.get $gp_esp) (i32.const 4)))
      (then (global.set $ge_pend (i32.const 0)) (call $ge_stat (i32.const 6)) (return)))
    (if (i32.or (i32.ne (global.get $eip) (global.get $gp_ret))
                (i32.ne (local.get $esp) (i32.add (global.get $gp_esp) (i32.const 4))))
      (then (return)))
    (global.set $ge_pend (i32.const 0))
    (call $ge_stat (i32.const 4))
    (if (i32.or (i32.or (i32.ne (call $gl32 (global.get $gp_res)) (global.get $gp_tag))
                        (i32.ne (call $gl32 (i32.add (global.get $gp_res) (i32.const 4))) (global.get $gp_pad)))
                (i32.or (i64.ne (call $gl64 (i32.add (global.get $gp_res) (i32.const 8))) (global.get $gp_f))
                        (i32.or (i32.ne (call $gl32 (i32.add (global.get $gp_res) (i32.const 0x10))) (i32.const 0))
                                (i32.ne (call $gl32 (i32.add (global.get $gp_res) (i32.const 0x14))) (global.get $gp_tail)))))
      (then (local.set $m (i32.or (local.get $m) (i32.const 1)))))
    (if (i32.ne (i32.load (global.get $reg_base)) (global.get $gp_eax)) (then (local.set $m (i32.or (local.get $m) (i32.const 2)))))
    (if (i32.ne (i32.load offset=4 (global.get $reg_base)) (global.get $gp_ecx)) (then (local.set $m (i32.or (local.get $m) (i32.const 4)))))
    (if (i32.ne (i32.load offset=8 (global.get $reg_base)) (global.get $gp_edx)) (then (local.set $m (i32.or (local.get $m) (i32.const 8)))))
    (if (i32.or (i32.or (i32.ne (i32.load offset=12 (global.get $reg_base)) (global.get $gp_ebx))
                        (i32.ne (i32.load offset=24 (global.get $reg_base)) (global.get $gp_esi)))
                (i32.or (i32.ne (i32.load offset=28 (global.get $reg_base)) (global.get $gp_edi))
                        (i32.ne (i32.load offset=20 (global.get $reg_base)) (global.get $gp_ebp))))
      (then (local.set $m (i32.or (local.get $m) (i32.const 16)))))
    (if (i32.ne (call $build_eflags) (global.get $ge_xfl)) (then (local.set $m (i32.or (local.get $m) (i32.const 32)))))
    (if (i32.or (i32.ne (global.get $fpu_top) (global.get $gp_top)) (i32.ne (global.get $fpu_tag) (global.get $gp_tag87)))
      (then (local.set $m (i32.or (local.get $m) (i32.const 64)))))
    (if (i32.ne (global.get $fpu_sw) (global.get $gp_sw)) (then (local.set $m (i32.or (local.get $m) (i32.const 128)))))
    ;; the clock: blocks retired since the entry, less the plan's count, is a
    ;; constant of where the two reads sit; its range must be one value
    (local.set $d (i32.sub (i32.sub (call $blocks_now) (global.get $gp_blk)) (global.get $gp_cost)))
    (if (i32.lt_s (local.get $d) (global.get $ge_dmin)) (then (global.set $ge_dmin (local.get $d))))
    (if (i32.gt_s (local.get $d) (global.get $ge_dmax)) (then (global.set $ge_dmax (local.get $d))))
    (if (i32.eqz (local.get $m)) (then (return)))
    (call $ge_stat (i32.const 5))
    (local.set $b (i32.const 0))
    (block $d0 (loop $l
      (br_if $d0 (i32.ge_u (local.get $b) (i32.const 8)))
      (if (i32.and (i32.shr_u (local.get $m) (local.get $b)) (i32.const 1))
        (then (call $ge_stat (i32.add (i32.const 32) (local.get $b)))))
      (local.set $b (i32.add (local.get $b) (i32.const 1)))
      (br $l)))
    ;; the first few in the log: mask|kind, node, then expected/actual of
    ;; the value bits, ECX, EDX, EFLAGS, x87 status
    (if (i32.lt_u (global.get $ge_logged) (i32.const 12))
      (then
        (global.set $ge_logged (i32.add (global.get $ge_logged) (i32.const 1)))
        (call $host_log_i32 (i32.or (i32.const 0x6E000000) (i32.or (i32.shl (local.get $m) (i32.const 16)) (global.get $gp_rk))))
        (call $host_log_i32 (global.get $gp_node))
        (call $host_log_i32 (i32.wrap_i64 (i64.shr_u (global.get $gp_f) (i64.const 32))))
        (call $host_log_i32 (call $gl32 (i32.add (global.get $gp_res) (i32.const 12))))
        (call $host_log_i32 (global.get $gp_ecx))
        (call $host_log_i32 (i32.load offset=4 (global.get $reg_base)))
        (call $host_log_i32 (global.get $gp_edx))
        (call $host_log_i32 (i32.load offset=8 (global.get $reg_base)))
        (call $host_log_i32 (global.get $ge_xfl))
        (call $host_log_i32 (call $build_eflags))
        (call $host_log_i32 (global.get $gp_sw))
        (call $host_log_i32 (global.get $fpu_sw)))))
