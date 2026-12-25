  ;; ============================================================
  ;; ALU HELPER — performs operation by index
  ;; ============================================================
  ;; ADC/SBB require the original source for AF and OF, not source+carry.
  ;; Materialize all six defined status flags in exact raw mode (9), retaining
  ;; the width-masked result for ZF. CF includes the incoming carry/borrow even
  ;; when source+carry wraps at 32 bits. $a and $b are width-masked operands.
  (func $do_adc_sbb (param $sub i32) (param $a i32) (param $b i32)
                    (param $mask i32) (param $shift i32) (result i32)
    (local $c i32) (local $r i32) (local $cf i32) (local $of i32)
    (local.set $c (call $get_cf))
    (if (local.get $sub)
      (then
        (local.set $r (i32.and (i32.sub (i32.sub (local.get $a) (local.get $b)) (local.get $c)) (local.get $mask)))
        (local.set $cf (i32.or (i32.lt_u (local.get $a) (local.get $b))
          (i32.and (local.get $c) (i32.eq (local.get $a) (local.get $b)))))
        (local.set $of (i32.and (i32.xor (local.get $a) (local.get $b)) (i32.xor (local.get $a) (local.get $r)))))
      (else
        (local.set $r (i32.and (i32.add (i32.add (local.get $a) (local.get $b)) (local.get $c)) (local.get $mask)))
        (local.set $cf (i32.or (i32.lt_u (local.get $r) (local.get $a))
          (i32.and (local.get $c) (i32.eq (local.get $r) (local.get $a)))))
        (local.set $of (i32.and (i32.xor (i32.xor (local.get $a) (local.get $b)) (i32.const -1))
          (i32.xor (local.get $a) (local.get $r))))))
    (global.set $flag_op (i32.const 9))
    (global.set $flag_sign_shift (local.get $shift))
    (global.set $flag_res (local.get $r))
    ;; Packed CF/PF/AF/SF in flag_a bits 0..3, OF in flag_b.
    (global.set $flag_a (i32.or (local.get $cf)
      (i32.or (i32.shl (i32.eqz (i32.and (i32.popcnt (i32.and (local.get $r) (i32.const 255))) (i32.const 1))) (i32.const 1))
        (i32.or (i32.and (i32.shr_u (i32.xor (i32.xor (local.get $a) (local.get $b)) (local.get $r)) (i32.const 2)) (i32.const 4))
          (i32.shl (i32.and (i32.shr_u (local.get $r) (local.get $shift)) (i32.const 1)) (i32.const 3))))))
    (global.set $flag_b (i32.and (i32.shr_u (local.get $of) (local.get $shift)) (i32.const 1)))
    (local.get $r))

  ;; op: 0=ADD,1=OR,2=ADC,3=SBB,4=AND,5=SUB,6=XOR,7=CMP
  ;; br_table rather than eight compares in a row. Every memory-form ALU
  ;; instruction routes through here (the register forms are specialized per
  ;; opcode), and the ops the chain tested last — SUB, XOR, CMP — are among the
  ;; most common instructions there are, so the average walk was long.
  (func $do_alu32 (param $op i32) (param $a i32) (param $b i32) (result i32)
    (local $r i32)
    (block $cmp (block $xor (block $sub (block $and
      (block $sbb (block $adc (block $or (block $add
        (br_table $add $or $adc $sbb $and $sub $xor $cmp (local.get $op)))
        ;; 0 = ADD
        (local.set $r (i32.add (local.get $a) (local.get $b)))
        (call $set_flags_add (local.get $a) (local.get $b) (local.get $r))
        (return (local.get $r)))
        ;; 1 = OR
        (local.set $r (i32.or (local.get $a) (local.get $b)))
        (call $set_flags_logic (local.get $r))
        (return (local.get $r)))
        ;; 2 = ADC
        (return (call $do_adc_sbb (i32.const 0) (local.get $a) (local.get $b) (i32.const -1) (i32.const 31))))
        ;; 3 = SBB
        (return (call $do_adc_sbb (i32.const 1) (local.get $a) (local.get $b) (i32.const -1) (i32.const 31))))
        ;; 4 = AND
        (local.set $r (i32.and (local.get $a) (local.get $b)))
        (call $set_flags_logic (local.get $r))
        (return (local.get $r)))
        ;; 5 = SUB
        (local.set $r (i32.sub (local.get $a) (local.get $b)))
        (call $set_flags_sub (local.get $a) (local.get $b) (local.get $r))
        (return (local.get $r)))
        ;; 6 = XOR
        (local.set $r (i32.xor (local.get $a) (local.get $b)))
        (call $set_flags_logic (local.get $r))
        (return (local.get $r)))
    ;; 7 = CMP — SUB without storing the result. Also the br_table default,
    ;; matching the old fall-through.
    (local.set $r (i32.sub (local.get $a) (local.get $b)))
    (call $set_flags_sub (local.get $a) (local.get $b) (local.get $r))
    (local.get $a) ;; CMP does not modify dst
  )

  ;; Sized (8- and 16-bit) ALU. $do_alu32 does full 32-bit arithmetic, so a
  ;; byte or word operation routed straight through it leaves flag_res holding
  ;; bits above the operand width, and both $get_zf (flag_res == 0) and
  ;; $get_cf's ADD arm (flag_res < flag_a) read it: `add al,[edi]` with
  ;; 0xF0 + 0x34 left 0x124 there, so CF came out 0 on a byte carry that
  ;; really did carry. The register forms ($th_alu_r8_r8, $th_alu_r8_i8) mask
  ;; per-op, which is why register and memory forms of the same instruction
  ;; disagreed.
  ;;
  ;; ADC/SBB share exact status materialization across every operand width.
  (func $do_alu_sized (param $op i32) (param $a i32) (param $b i32)
                      (param $mask i32) (param $shift i32) (result i32)
    (local $r i32)
    (if (i32.or (i32.eq (local.get $op) (i32.const 2)) (i32.eq (local.get $op) (i32.const 3)))
      (then (return (call $do_adc_sbb (i32.eq (local.get $op) (i32.const 3))
        (local.get $a) (local.get $b) (local.get $mask) (local.get $shift)))))
    (local.set $r (call $do_alu32 (local.get $op) (local.get $a) (local.get $b)))
    (global.set $flag_res (i32.and (global.get $flag_res) (local.get $mask)))
    (global.set $flag_sign_shift (local.get $shift))
    (i32.and (local.get $r) (local.get $mask)))

  ;; ============================================================
  ;; SHIFT / ROTATE — one implementation, parameterized on width
  ;; ============================================================
  ;; type: 0=ROL,1=ROR,2=RCL,3=RCR,4=SHL,5=SHR,6=SAL(=SHL),7=SAR
  ;;
  ;; This existed three times, once per operand width, ~80 lines each. The
  ;; three differed in more than constants — sign-extension for SAR, the
  ;; rotate-modulo for ROL/ROR, and the carry width for RCL/RCR (9/17/33 bits)
  ;; — which is exactly why keeping them in step by hand was a bad bet.
  ;;
  ;; The width-dependent pieces are:
  ;;   $mask   (1<<bits)-1, and the identity for 32
  ;;   $sign   1<<(bits-1)
  ;;   rotate counts taken modulo $bits, and RCL/RCR modulo $bits+1 (the carry
  ;;           flag is the extra bit). Both are no-ops at 32 because the count
  ;;           has already been masked to 0..31, which is why the 32-bit
  ;;           version could omit them and still be correct.
  ;; OF for ROR/RCR: bit (bits-1) XOR bit (bits-2) of the result.
  (func $rot_of_top2 (param $bits i32) (param $r i32) (result i32)
    (i32.and
      (i32.xor (i32.shr_u (local.get $r) (i32.sub (local.get $bits) (i32.const 1)))
               (i32.shr_u (local.get $r) (i32.sub (local.get $bits) (i32.const 2))))
      (i32.const 1)))

  ;; Basic shifts define CF independently of OF. Narrow threaded handlers
  ;; install their operand width, as with $set_flags_shift. OF is consumed
  ;; only for count one; larger counts leave it architecturally undefined.
  (func $set_flags_basic_shift (param $r i32) (param $cf i32) (param $of i32)
    (call $set_flags_shift (local.get $r) (local.get $cf))
    (global.set $flag_op (i32.const 8))
    (global.set $flag_a (local.get $cf))
    (global.set $flag_b (local.get $of)))

  (func $do_shift (param $bits i32) (param $type i32) (param $val i32) (param $count i32) (result i32)
    (local $r i32) (local $cf i32) (local $mask i32) (local $sign i32)
    (local.set $mask
      (if (result i32) (i32.eq (local.get $bits) (i32.const 32))
        (then (i32.const -1))
        (else (i32.sub (i32.shl (i32.const 1) (local.get $bits)) (i32.const 1)))))
    (local.set $sign (i32.shl (i32.const 1) (i32.sub (local.get $bits) (i32.const 1))))
    (local.set $val (i32.and (local.get $val) (local.get $mask)))
    (local.set $count (i32.and (local.get $count) (i32.const 31)))
    (if (i32.eqz (local.get $count)) (then (return (local.get $val))))

    ;; SHL and SAL are the same instruction.
    (if (i32.or (i32.eq (local.get $type) (i32.const 4))
                (i32.eq (local.get $type) (i32.const 6)))
      (then
        (local.set $r (i32.and (i32.shl (local.get $val) (local.get $count)) (local.get $mask)))
        ;; CF is the last bit shifted out: bit (bits - count) of the original.
        (local.set $cf (i32.and (i32.shr_u (local.get $val)
                     (i32.sub (local.get $bits) (local.get $count))) (i32.const 1)))
        (call $set_flags_basic_shift (local.get $r) (local.get $cf)
          (i32.xor (i32.ne (i32.and (local.get $r) (local.get $sign)) (i32.const 0)) (local.get $cf)))
        (return (local.get $r))))

    (if (i32.eq (local.get $type) (i32.const 5)) ;; SHR
      (then
        (local.set $r (i32.shr_u (local.get $val) (local.get $count)))
        (call $set_flags_basic_shift (local.get $r)
          (i32.and (i32.shr_u (local.get $val)
                     (i32.sub (local.get $count) (i32.const 1))) (i32.const 1))
          (i32.ne (i32.and (local.get $val) (local.get $sign)) (i32.const 0)))
        (return (local.get $r))))

    (if (i32.eq (local.get $type) (i32.const 7)) ;; SAR
      (then
        ;; Sign-extend into the bits above the operand before the arithmetic
        ;; shift. At 32 there are none, and ~mask is 0, so this is a no-op.
        (if (i32.and (local.get $val) (local.get $sign))
          (then (local.set $val (i32.or (local.get $val) (i32.xor (local.get $mask) (i32.const -1))))))
        (local.set $r (i32.and (i32.shr_s (local.get $val) (local.get $count)) (local.get $mask)))
        (call $set_flags_basic_shift (local.get $r)
          (i32.and (i32.shr_u (local.get $val)
                     (i32.sub (local.get $count) (i32.const 1))) (i32.const 1))
          (i32.const 0))
        (return (local.get $r))))

    (if (i32.eq (local.get $type) (i32.const 0)) ;; ROL — CF = bit 0 of result
      (then
        (local.set $count (i32.rem_u (local.get $count) (local.get $bits)))
        (local.set $r (i32.and
          (i32.or (i32.shl (local.get $val) (local.get $count))
                  (i32.shr_u (local.get $val) (i32.sub (local.get $bits) (local.get $count))))
          (local.get $mask)))
        ;; OF = MSB(result) ^ CF. ZF/SF/PF are the previous instruction's.
        (call $set_flags_rotate (i32.and (local.get $r) (i32.const 1))
          (i32.xor (i32.and (i32.shr_u (local.get $r) (i32.sub (local.get $bits) (i32.const 1))) (i32.const 1))
                   (i32.and (local.get $r) (i32.const 1))))
        (return (local.get $r))))

    (if (i32.eq (local.get $type) (i32.const 1)) ;; ROR — CF = top bit of result
      (then
        (local.set $count (i32.rem_u (local.get $count) (local.get $bits)))
        (local.set $r (i32.and
          (i32.or (i32.shr_u (local.get $val) (local.get $count))
                  (i32.shl (local.get $val) (i32.sub (local.get $bits) (local.get $count))))
          (local.get $mask)))
        ;; OF = the two top bits of the result XORed.
        (call $set_flags_rotate
          (i32.shr_u (local.get $r) (i32.sub (local.get $bits) (i32.const 1)))
          (call $rot_of_top2 (local.get $bits) (local.get $r)))
        (return (local.get $r))))

    ;; RCL / RCR rotate through the carry flag, so the cycle is bits+1 long.
    (if (i32.eq (local.get $type) (i32.const 2)) ;; RCL
      (then
        (local.set $count (i32.rem_u (local.get $count) (i32.add (local.get $bits) (i32.const 1))))
        (if (i32.eqz (local.get $count)) (then (return (local.get $val))))
        (local.set $cf (call $get_cf))
        (block $done (loop $lp
          (br_if $done (i32.eqz (local.get $count)))
          (local.set $r (i32.or
            (i32.and (i32.shl (local.get $val) (i32.const 1)) (local.get $mask))
            (local.get $cf)))
          (local.set $cf (i32.shr_u (local.get $val) (i32.sub (local.get $bits) (i32.const 1))))
          (local.set $val (local.get $r))
          (local.set $count (i32.sub (local.get $count) (i32.const 1)))
          (br $lp)))
        ;; OF = MSB(result) ^ CF (the new carry).
        (call $set_flags_rotate (local.get $cf)
          (i32.xor (i32.and (i32.shr_u (local.get $val) (i32.sub (local.get $bits) (i32.const 1))) (i32.const 1))
                   (local.get $cf)))
        (return (local.get $val))))

    (if (i32.eq (local.get $type) (i32.const 3)) ;; RCR
      (then
        (local.set $count (i32.rem_u (local.get $count) (i32.add (local.get $bits) (i32.const 1))))
        (if (i32.eqz (local.get $count)) (then (return (local.get $val))))
        (local.set $cf (call $get_cf))
        (block $done (loop $lp
          (br_if $done (i32.eqz (local.get $count)))
          (local.set $r (i32.or (i32.shr_u (local.get $val) (i32.const 1))
            (i32.shl (local.get $cf) (i32.sub (local.get $bits) (i32.const 1)))))
          (local.set $cf (i32.and (local.get $val) (i32.const 1)))
          (local.set $val (local.get $r))
          (local.set $count (i32.sub (local.get $count) (i32.const 1)))
          (br $lp)))
        ;; OF = the two top bits of the result XORed (MSB(src) ^ old CF).
        (call $set_flags_rotate (local.get $cf) (call $rot_of_top2 (local.get $bits) (local.get $val)))
        (return (local.get $val))))

    ;; Unknown type: leave the value alone, as all three copies did.
    (local.get $val))

  (func $do_shift32 (param $type i32) (param $val i32) (param $count i32) (result i32)
    (call $do_shift (i32.const 32) (local.get $type) (local.get $val) (local.get $count)))
  (func $do_shift16 (param $type i32) (param $val i32) (param $count i32) (result i32)
    (call $do_shift (i32.const 16) (local.get $type) (local.get $val) (local.get $count)))
  (func $do_shift8 (param $type i32) (param $val i32) (param $count i32) (result i32)
    (call $do_shift (i32.const 8) (local.get $type) (local.get $val) (local.get $count)))

;; ============================================================
  ;; THREAD HANDLERS
  ;; ============================================================

  ;; 0: nop
  ;; Shadow call-stack helpers (gated by $cs_enabled). Stores ret_addrs
  ;; in a 64-slot ring at $CS_RING; depth saturates so deep recursion
  ;; just overwrites oldest entries.
  (func $cs_push (param $ret i32)
    (if (i32.eqz (global.get $cs_enabled)) (then (return)))
    (i32.store
      (i32.add (global.get $CS_RING)
               (i32.shl (i32.and (global.get $cs_depth) (global.get $CS_MASK)) (i32.const 2)))
      (local.get $ret))
    (global.set $cs_depth (i32.add (global.get $cs_depth) (i32.const 1))))
  (func $cs_pop
    (if (i32.eqz (global.get $cs_enabled)) (then (return)))
    (if (i32.gt_s (global.get $cs_depth) (i32.const 0))
      (then (global.set $cs_depth (i32.sub (global.get $cs_depth) (i32.const 1))))))

  ;; Pending context version 1: MDK2 tracked targets, 64 frames, one epoch.
  ;; Reasons: 1 late/rearm, 2 foreign owner/thread, 3 overflow, 4 bad return,
  ;; 5 unsupported callback/unwind/coverage, 6 instance lease exhaustion.
  ;; Capture before changing the reason. The synchronous marker is emitted
  ;; after latching, so even an import exception cannot leave coverage valid.
  ;; Its owning import retains the native caller/offset and UTC; getters below
  ;; cannot arm, clear, repair, or otherwise affect the coverage state.
  (func $pending_failure (param $reason i32) (param $site i32)
      (param $a i32) (param $b i32) (param $c i32) (param $d i32) (param $f i32) (param $g i32)
    (local $p i32) (local $first i32)
    (if (i32.and (i32.ne (global.get $pending_armed) (i32.const 0))
          (i32.eqz (global.get $pending_first_reason))) (then
      (local.set $first (i32.const 1))
      (if (i32.and (i32.ne (global.get $pending_slot) (i32.const 0))
            (i32.ne (global.get $pending_depth) (i32.const 0))) (then
        (local.set $p (i32.add (global.get $pending_slot)
          (i32.shl (i32.sub (global.get $pending_depth) (i32.const 1)) (i32.const 5))))))
      (global.set $pending_first_reason (local.get $reason))
      (global.set $pending_first_site (local.get $site))
      (global.set $pending_first_eip (global.get $eip))
      (global.set $pending_first_esp (i32.load offset=16 (global.get $reg_base)))
      (global.set $pending_first_thread (global.get $current_thread_id))
      (global.set $pending_first_owner_thread (global.get $pending_thread))
      (global.set $pending_first_depth (global.get $pending_depth))
      (global.set $pending_first_epoch (global.get $pending_epoch))
      (global.set $pending_first_profile (global.get $pending_profile))
      (global.set $pending_first_image (global.get $image_base))
      (global.set $pending_first_active (global.get $pending_active))
      (global.set $pending_first_entries (global.get $pending_callback_entries))
      (global.set $pending_first_returns (global.get $pending_callback_returns))
      (global.set $pending_first_compiled_pc (global.get $pending_compiled_pc))
      (global.set $pending_first_compiled_eip (global.get $pending_compiled_eip))
      (global.set $pending_first_yield (global.get $yield_reason))
      (global.set $pending_first_a (local.get $a))
      (global.set $pending_first_b (local.get $b))
      (global.set $pending_first_c (local.get $c))
      (global.set $pending_first_prior_reason (global.get $pending_reason))
      (global.set $pending_first_frame0 (if (result i32) (local.get $p) (then (i32.load offset=0 (local.get $p))) (else (i32.const 0))))
      (global.set $pending_first_frame1 (if (result i32) (local.get $p) (then (i32.load offset=4 (local.get $p))) (else (i32.const 0))))
      (global.set $pending_first_frame2 (if (result i32) (local.get $p) (then (i32.load offset=8 (local.get $p))) (else (i32.const 0))))
      (global.set $pending_first_frame3 (if (result i32) (local.get $p) (then (i32.load offset=12 (local.get $p))) (else (i32.const 0))))
      (global.set $pending_first_frame4 (if (result i32) (local.get $p) (then (i32.load offset=16 (local.get $p))) (else (i32.const 0))))
      (global.set $pending_first_frame5 (if (result i32) (local.get $p) (then (i32.load offset=20 (local.get $p))) (else (i32.const 0))))
      (global.set $pending_first_frame6 (if (result i32) (local.get $p) (then (i32.load offset=24 (local.get $p))) (else (i32.const 0))))
      (global.set $pending_first_frame7 (if (result i32) (local.get $p) (then (i32.load offset=28 (local.get $p))) (else (i32.const 0))))
      (global.set $pending_first_process_epoch_lo (i32.wrap_i64 (global.get $invocation_epoch)))
      (global.set $pending_first_process_epoch_hi (i32.wrap_i64 (i64.shr_u (global.get $invocation_epoch) (i64.const 32))))
      (global.set $pending_first_root_lo (i32.wrap_i64 (global.get $invocation_root)))
      (global.set $pending_first_root_hi (i32.wrap_i64 (i64.shr_u (global.get $invocation_root) (i64.const 32))))
      (global.set $pending_first_dispatch_ret (local.get $d))
      (global.set $pending_first_dispatch_thunk_index (local.get $f))
      (global.set $pending_first_dispatch_metadata (local.get $g))
      (global.set $pending_first_current_thunk_eip (global.get $current_thunk_eip))
    ))
    (global.set $pending_reason (local.get $reason))
    (if (local.get $first) (then (call $host_log_i32 (i32.const 0x504e4631)))))
  (func $pending_gap_at (param $site i32) (param $a i32) (param $b i32) (param $c i32)
      (param $d i32) (param $f i32) (param $g i32)
    (if (i32.gt_s (global.get $dao_status) (i32.const 0))
      (then (call $dao_fail (i32.const 8))))
    (global.set $pending_seen (i32.const 1))
    (if (global.get $pending_armed) (then
      (if (i32.eqz (global.get $pending_reason)) (then
        (call $pending_failure (i32.const 5) (local.get $site)
          (local.get $a) (local.get $b) (local.get $c) (local.get $d) (local.get $f) (local.get $g)))))))
  (func $pending_gap
    (call $pending_gap_at (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0)))
  (func $pending_valid (result i32)
    (if (i32.and (i32.ne (global.get $pending_armed) (i32.const 0))
          (i32.ne (global.get $pending_thread) (global.get $current_thread_id)))
      (then (if (i32.eqz (global.get $pending_reason))
        (then (call $pending_failure (i32.const 2) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))))))
    ;; The JS arm precedes PE/thread initialization. Bind its native lifetime
    ;; at the first execution/compilation, then reject another process/root
    ;; replacing shared ownership even if this instance's thread ID is unchanged.
    (if (i32.and (global.get $pending_seen)
          (i32.and (global.get $pending_armed) (i32.eqz (global.get $pending_reason))))
      (then
        (if (i32.and
              (i32.ne (global.get $pending_image_base) (i32.const 0))
              (i32.ne (global.get $pending_image_base) (global.get $image_base)))
          (then (call $pending_failure (i32.const 2) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))))
        (if (i64.eqz (global.get $pending_process_epoch)) (then
          (global.set $pending_process_epoch (global.get $invocation_epoch))
          (global.set $pending_root (global.get $invocation_root))))
        (if (i64.eqz (global.get $pending_process_epoch))
          (then (call $pending_failure (i32.const 2) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))))
        (if (i64.ne (global.get $pending_process_epoch) (global.get $invocation_epoch))
          (then (call $pending_failure (i32.const 2) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))))
        (if (i64.ne (global.get $pending_root) (global.get $invocation_root))
          (then (call $pending_failure (i32.const 2) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))))
        (if (i64.ne (global.get $pending_process_epoch)
              (i64.atomic.load (region.addr $CALLBACK_OWNERSHIP 8)))
          (then (call $pending_failure (i32.const 2) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))))
        (if (i64.ne (global.get $pending_root) (i64.atomic.load (global.get $invocation_slot)))
          (then (call $pending_failure (i32.const 2) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))))))
    (i32.and (i32.ne (global.get $pending_armed) (i32.const 0))
      (i32.eqz (global.get $pending_reason))))
  (func $pending_target (param $target i32) (result i32)
    ;; Do not union target sets: MDK2's original fixed-target proof keeps its
    ;; meaning. Stronghold callers must request and verify profile 2.
    (if (i32.eq (global.get $pending_profile) (i32.const 2)) (then
      (return (i32.or
        (i32.eq (local.get $target) (i32.const 0x4e95f0))
        (i32.or (i32.eq (local.get $target) (i32.const 0x4e9180))
        (i32.or (i32.eq (local.get $target) (i32.const 0x4e9400))
        (i32.or (i32.eq (local.get $target) (i32.const 0x4292c0))
        (i32.or (i32.eq (local.get $target) (i32.const 0x4ea0a0))
                (i32.eq (local.get $target) (i32.const 0x467b90))))))))))
    (i32.or (i32.eq (local.get $target) (i32.const 0x44fc40)) (i32.or (i32.eq (local.get $target) (i32.const 0x42c990)) (i32.or (i32.eq (local.get $target) (i32.const 0x42cc80)) (i32.or (i32.eq (local.get $target) (i32.const 0x42bbe0)) (i32.or (i32.eq (local.get $target) (i32.const 0x442370)) (i32.or (i32.eq (local.get $target) (i32.const 0x40daf0)) (i32.or (i32.eq (local.get $target) (i32.const 0x42b0c0)) (i32.or (i32.eq (local.get $target) (i32.const 0x46cb20)) (i32.or (i32.eq (local.get $target) (i32.const 0x42ae70)) (i32.or (i32.eq (local.get $target) (i32.const 0x443070)) (i32.or (i32.eq (local.get $target) (i32.const 0x444f80)) (i32.or (i32.eq (local.get $target) (i32.const 0x44f4a0)) (i32.or (i32.eq (local.get $target) (i32.const 0x4522d0)) (i32.const 0)))))))))))))))
  (func $pending_entry (param $pc i32) (param $esp i32)
    (local $p i32)
    (if (i32.eqz (call $pending_valid)) (then (return)))
    (if (global.get $pending_depth) (then
      (local.set $p (i32.add (global.get $pending_slot)
        (i32.shl (i32.sub (global.get $pending_depth) (i32.const 1)) (i32.const 5))))
      ;; A native callback RET stays represented through its continuation.
      (if (i32.eq (i32.load offset=12 (local.get $p)) (i32.const 4)) (then
        (if (i32.or (i32.ne (local.get $pc) (i32.load offset=4 (local.get $p)))
              (i32.gt_u (local.get $esp) (i32.load offset=20 (local.get $p))))
          (then (call $pending_gap_at (i32.const 1) (local.get $pc) (local.get $esp) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0)) (return)))
        (if (i32.eq (local.get $pc) (i32.load offset=16 (local.get $p))) (then
          (if (i32.ne (local.get $esp) (i32.load offset=20 (local.get $p)))
            (then (call $pending_gap_at (i32.const 2) (local.get $pc) (local.get $esp) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0)) (return)))
          (global.set $pending_depth (i32.sub (global.get $pending_depth) (i32.const 1))))
          (else (return)))
        (return)))
      ;; A returned loader remains native-owned until its token is resumed.
      ;; Its sentinel is a checked RET, never an arbitrary EIP/ESP sample.
      (if (i32.eq (i32.and (i32.load offset=12 (local.get $p)) (i32.const 255)) (i32.const 3))
        (then
          (if (i32.or (i32.ne (local.get $pc) (i32.const 0))
                (i32.ne (local.get $esp) (i32.load offset=20 (local.get $p))))
            (then (call $pending_gap_at (i32.const 3) (local.get $pc) (local.get $esp) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))))
          (return)))
      (if (i32.gt_u (local.get $esp) (i32.load offset=8 (local.get $p)))
        (then (call $pending_gap_at (i32.const 4) (local.get $pc) (local.get $esp) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0)) (return)))))
    (if (call $pending_target (local.get $pc)) (then
      (if (i32.eqz (global.get $pending_depth)) (then (call $pending_gap_at (i32.const 5) (local.get $pc) (local.get $esp) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0)) (return)))
      (if (i32.or (i32.ne (i32.load (local.get $p)) (local.get $pc))
                  (i32.ne (i32.load offset=8 (local.get $p)) (local.get $esp)))
        (then (call $pending_gap_at (i32.const 6) (local.get $pc) (local.get $esp) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0)))))))

  ;; Passive Drakan completion observer v1. No imports, guest stores, debug
  ;; guards, cache flushes or execution-tier switches. Calls/returns are the
  ;; existing pending_* transfer seams, including fused and compiled paths.
  ;; One bounded observation per instance; failure and completion are terminal.
  (global $dao_status (mut i32) (i32.const 0))
  (global $dao_reason (mut i32) (i32.const 0))
  (global $dao_base (mut i32) (i32.const 0))
  (global $dao_object (mut i32) (i32.const 0))
  (global $dao_actor (mut i32) (i32.const 0))
  (global $dao_stamp (mut i32) (i32.const 0))
  (global $dao_thread (mut i32) (i32.const 0))
  (global $dao_budget (mut i32) (i32.const 0))
  (global $dao_seen (mut i32) (i32.const 0))
  (global $dao_drain (mut i32) (i32.const 0))
  (global $dao_sim (mut i32) (i32.const 0))
  (global $dao_event (mut i32) (i32.const 0))
  (global $dao_step (mut i32) (i32.const 0))
  (global $dao_state (mut i32) (i32.const 0))
  (global $dao_eventret (mut i32) (i32.const 0))
  (global $dao_epoch (mut i64) (i64.const 0))
  (global $dao_root (mut i64) (i64.const 0))
  (func $dao_fail (param $reason i32)
    (if (i32.eqz (global.get $dao_reason))
      (then (global.set $dao_reason (local.get $reason))))
    (global.set $dao_status (i32.const -1)))
  ;; Pure direct-window reads only. Reject rather than enter g2w's fault,
  ;; lazy-readback, or service paths. Drakan's measured objects use this window.
  (func $dao_read (param $guest i32) (result i32)
    (local $wa i32)
    (local.set $wa (i32.add (i32.sub (local.get $guest) (global.get $image_base)) (global.get $GUEST_BASE)))
    (if (i32.or (i32.lt_u (local.get $wa) (global.get $GUEST_BASE))
                (i32.eqz (call $g2w_direct_span (local.get $wa) (i32.const 4))))
      (then (call $dao_fail (i32.const 3)) (return (i32.const 0))))
    (i32.load (local.get $wa)))
  (func $dao_identity (result i32)
    (if (i32.or (i64.eqz (global.get $dao_epoch))
        (i32.or (i64.eqz (global.get $dao_root))
        (i32.or
          (i64.ne (global.get $dao_epoch) (i64.atomic.load (region.addr $CALLBACK_OWNERSHIP 8)))
          (i64.ne (global.get $dao_root) (i64.atomic.load (global.get $invocation_slot))))))
      (then (call $dao_fail (i32.const 2))))
    (if (i32.or (i32.ne (global.get $image_base) (i32.const 0x400000))
        (i32.or (global.get $code16)
        (i32.or (i32.ne (global.get $current_thread_id) (global.get $dao_thread))
        (i32.or (i64.ne (global.get $invocation_epoch) (global.get $dao_epoch))
                (i64.ne (global.get $invocation_root) (global.get $dao_root))))))
      (then (call $dao_fail (i32.const 2))))
    (if (i32.or
          (i32.ne (call $dao_read (i32.const 0x47b700)) (global.get $dao_object))
          (i32.or
            (i32.ne (call $dao_read (i32.add (global.get $dao_object) (i32.const 0xa0))) (global.get $dao_actor))
            (i32.or
              (i32.ne (call $dao_read (i32.add (global.get $dao_actor) (i32.const 0x58))) (global.get $dao_object))
              (i32.ne (call $dao_read (global.get $dao_actor))
                      (i32.add (global.get $dao_base) (i32.const 0x150b20))))))
      (then (call $dao_fail (i32.const 2))))
    (i32.eqz (global.get $dao_reason)))
  (func $dao_down (result i32)
    (if (i32.or
          (i32.ne (call $dao_read (i32.add (global.get $dao_base) (i32.const 0x15e584))) (global.get $dao_stamp))
          (i32.or
            (i32.ne (call $dao_read (i32.add (global.get $dao_actor) (i32.const 0x70))) (i32.const 1))
            (i32.eqz (i32.and (call $dao_read (i32.add (global.get $dao_actor) (i32.const 0x78))) (i32.const 1)))))
      (then (call $dao_fail (i32.const 4))))
    (i32.eqz (global.get $dao_reason)))
  (func $dao_tick (result i32)
    (if (i32.or (i32.le_s (global.get $dao_status) (i32.const 0))
                (i32.eq (global.get $dao_status) (i32.const 12)))
      (then (return (i32.const 0))))
    (if (i32.eqz (global.get $dao_budget))
      (then (call $dao_fail (i32.const 5)) (return (i32.const 0))))
    (global.set $dao_budget (i32.sub (global.get $dao_budget) (i32.const 1)))
    (global.set $dao_seen (i32.add (global.get $dao_seen) (i32.const 1)))
    (call $dao_identity))
  (func (export "drakan_actor_observer_version") (result i32) (i32.const 1))
  (func (export "drakan_actor_observer_arm")
    (param $base i32) (param $object i32) (param $actor i32)
    (param $stamp i32) (param $budget i32) (result i32)
    (if (i32.ne (global.get $dao_status) (i32.const 0))
      (then (call $dao_fail (i32.const 1)) (return (i32.const 0))))
    (global.set $dao_status (i32.const 1))
    (call $uop_observer_armed)
    (global.set $dao_base (local.get $base))
    (global.set $dao_object (local.get $object))
    (global.set $dao_actor (local.get $actor))
    (global.set $dao_stamp (local.get $stamp))
    (global.set $dao_budget (local.get $budget))
    (global.set $dao_thread (global.get $current_thread_id))
    (global.set $dao_epoch (global.get $invocation_epoch))
    (global.set $dao_root (global.get $invocation_root))
    (if (i32.or (i32.eqz (local.get $stamp))
                (i32.or (i32.eqz (local.get $budget)) (i32.gt_u (local.get $budget) (i32.const 100000))))
      (then (call $dao_fail (i32.const 1)) (return (i32.const 0))))
    (call $dao_identity))
  (func (export "drakan_actor_observer_cancel")
    (call $dao_fail (i32.const 7)))
  (func (export "drakan_actor_observer_get") (param $field i32) (result i32)
    (if (i32.gt_s (global.get $dao_status) (i32.const 0))
      (then (drop (call $dao_identity))))
    (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $dao_status))))
    (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $dao_reason))))
    (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $dao_seen))))
    (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $dao_drain))))
    (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $dao_sim))))
    (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $dao_event))))
    (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $dao_step))))
    (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $dao_state))))
    (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $dao_stamp))))
    (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $dao_eventret))))
    (i32.const -1))
  (func $dao_advance (param $stage i32)
    (if (i32.eqz (global.get $dao_reason)) (then (global.set $dao_status (local.get $stage)))))
  (func $dao_call (param $target i32) (param $ret i32) (param $esp i32)
    (if (i32.eqz (call $dao_tick)) (then (return)))
    (if (i32.and (i32.eq (global.get $dao_status) (i32.const 1))
           (i32.and (i32.eq (local.get $target) (i32.const 0x405770)) (i32.eq (local.get $ret) (i32.const 0x407a9a))))
      (then

        (global.set $dao_drain (local.get $esp))
        (call $dao_advance (i32.const 2))
        (return)))
    (if (i32.and (i32.eq (global.get $dao_status) (i32.const 3))
           (i32.and (i32.eq (local.get $target) (i32.const 0x40a090)) (i32.eq (local.get $ret) (i32.const 0x407abf))))
      (then
        (if (i32.ne (i32.load offset=4 (global.get $reg_base)) (i32.const 0x47b490)) (then (call $dao_fail (i32.const 2))))
        (global.set $dao_sim (local.get $esp))
        (call $dao_advance (i32.const 4))
        (return)))
    (if (i32.and (i32.eq (global.get $dao_status) (i32.const 4))
           (i32.and (i32.eq (local.get $target) (i32.add (global.get $dao_base) (i32.const 0x4b320))) (i32.or (i32.eq (local.get $ret) (i32.const 0x40a12d)) (i32.eq (local.get $ret) (i32.const 0x40a178)))))
      (then
        ;; Other actors share this handler. They neither qualify nor poison
        ;; this owner's pending simulation.
        (if (i32.ne (call $dao_read (i32.add (local.get $esp) (i32.const 4))) (global.get $dao_object))
          (then (return)))
        (if (i32.ne (call $dao_read (i32.add (local.get $esp) (i32.const 8))) (i32.const 4))
          (then (call $dao_fail (i32.const 2))))
        (global.set $dao_eventret (local.get $ret))
        (global.set $dao_event (local.get $esp))
        (call $dao_advance (i32.const 5))
        (return)))
    (if (i32.and (i32.eq (global.get $dao_status) (i32.const 5))
           (i32.and (i32.eq (local.get $target) (i32.add (global.get $dao_base) (i32.const 0x4c310))) (i32.eq (local.get $ret) (i32.add (global.get $dao_base) (i32.const 0x4b370)))))
      (then
        (if (i32.ne (i32.load offset=4 (global.get $reg_base)) (global.get $dao_actor)) (then (call $dao_fail (i32.const 2))))
        (global.set $dao_step (local.get $esp))
        (call $dao_advance (i32.const 6))
        (return)))
    (if (i32.and (i32.eq (global.get $dao_status) (i32.const 6))
           (i32.and (i32.eq (local.get $target) (i32.add (global.get $dao_base) (i32.const 0x4da10))) (i32.eq (local.get $ret) (i32.add (global.get $dao_base) (i32.const 0x4c4ae)))))
      (then
        (if (i32.ne (i32.load offset=4 (global.get $reg_base)) (global.get $dao_actor)) (then (call $dao_fail (i32.const 2)))) (drop (call $dao_down))
        (global.set $dao_state (local.get $esp))
        (call $dao_advance (i32.const 7))
        (return)))
    ;; Another drain cannot replace the causally selected one.
    (if (i32.eq (local.get $target) (i32.const 0x405770))
      (then (call $dao_fail (i32.const 6)))))
  (func $dao_ret (param $ret i32) (param $esp i32)
    (if (i32.eqz (call $dao_tick)) (then (return)))
    (if (i32.eq (global.get $dao_status) (i32.const 2))
      (then
        (if (i32.or (i32.ge_u (local.get $esp) (global.get $dao_drain))
                    (i32.eq (local.get $ret) (i32.const 0x407a9a)))
          (then
            (if (i32.or (i32.ne (local.get $esp) (global.get $dao_drain))
                        (i32.ne (local.get $ret) (i32.const 0x407a9a)))
              (then (call $dao_fail (i32.const 6)) (return)))
            (drop (call $dao_down)) (call $dao_advance (i32.const 3))
            (return)))
        (return)))
    (if (i32.eq (global.get $dao_status) (i32.const 7))
      (then
        (if (i32.or (i32.ge_u (local.get $esp) (global.get $dao_state))
                    (i32.eq (local.get $ret) (i32.add (global.get $dao_base) (i32.const 0x4c4ae))))
          (then
            (if (i32.or (i32.ne (local.get $esp) (global.get $dao_state))
                        (i32.ne (local.get $ret) (i32.add (global.get $dao_base) (i32.const 0x4c4ae))))
              (then (call $dao_fail (i32.const 6)) (return)))
            (drop (call $dao_down)) (call $dao_advance (i32.const 8))
            (return)))
        (return)))
    (if (i32.eq (global.get $dao_status) (i32.const 8))
      (then
        (if (i32.or (i32.ge_u (local.get $esp) (global.get $dao_step))
                    (i32.eq (local.get $ret) (i32.add (global.get $dao_base) (i32.const 0x4b370))))
          (then
            (if (i32.or (i32.ne (local.get $esp) (global.get $dao_step))
                        (i32.ne (local.get $ret) (i32.add (global.get $dao_base) (i32.const 0x4b370))))
              (then (call $dao_fail (i32.const 6)) (return)))
             (call $dao_advance (i32.const 9))
            (return)))
        (return)))
    (if (i32.eq (global.get $dao_status) (i32.const 9))
      (then
        (if (i32.or (i32.ge_u (local.get $esp) (global.get $dao_event))
                    (i32.eq (local.get $ret) (global.get $dao_eventret)))
          (then
            (if (i32.or (i32.ne (local.get $esp) (global.get $dao_event))
                        (i32.ne (local.get $ret) (global.get $dao_eventret)))
              (then (call $dao_fail (i32.const 6)) (return)))
             (call $dao_advance (i32.const 10))
            (return)))
        (return)))
    (if (i32.eq (global.get $dao_status) (i32.const 10))
      (then
        (if (i32.or (i32.ge_u (local.get $esp) (global.get $dao_sim))
                    (i32.eq (local.get $ret) (i32.const 0x407abf)))
          (then
            (if (i32.or (i32.ne (local.get $esp) (global.get $dao_sim))
                        (i32.ne (local.get $ret) (i32.const 0x407abf)))
              (then (call $dao_fail (i32.const 6)) (return)))
             (call $dao_advance (i32.const 12))
            (return)))
        (return)))
    (if (i32.eq (global.get $dao_status) (i32.const 4))
      (then
        (if (i32.or (i32.ge_u (local.get $esp) (global.get $dao_sim))
                    (i32.eq (local.get $ret) (i32.const 0x407abf)))
          (then
            (if (i32.or (i32.ne (local.get $esp) (global.get $dao_sim))
                        (i32.ne (local.get $ret) (i32.const 0x407abf)))
              (then (call $dao_fail (i32.const 6)) (return)))
            (call $dao_fail (i32.const 6))
            (return)))
        (return)))
    (if (i32.eq (global.get $dao_status) (i32.const 5))
      (then
        (if (i32.or (i32.ge_u (local.get $esp) (global.get $dao_event))
                    (i32.eq (local.get $ret) (global.get $dao_eventret)))
          (then
            (if (i32.or (i32.ne (local.get $esp) (global.get $dao_event))
                        (i32.ne (local.get $ret) (global.get $dao_eventret)))
              (then (call $dao_fail (i32.const 6)) (return)))
            (call $dao_fail (i32.const 6))
            (return)))
        (return)))
    (if (i32.eq (global.get $dao_status) (i32.const 6))
      (then
        (if (i32.or (i32.ge_u (local.get $esp) (global.get $dao_step))
                    (i32.eq (local.get $ret) (i32.add (global.get $dao_base) (i32.const 0x4b370))))
          (then
            (if (i32.or (i32.ne (local.get $esp) (global.get $dao_step))
                        (i32.ne (local.get $ret) (i32.add (global.get $dao_base) (i32.const 0x4b370))))
              (then (call $dao_fail (i32.const 6)) (return)))
            (call $dao_fail (i32.const 6))
            (return)))
        (return)))
  )

  ;; Every CALL and RET handler calls these. While neither observer is armed
  ;; (always, outside the MDK2/Stronghold proof runs) they must cost one
  ;; global test: with the observer bodies reachable from here, V8 inlined
  ;; them into $th_call_* / $th_ret and every call/ret paid the frame
  ;; (perf micro call_ret 128 -> 155 native insns per x86 insn at 0265956f9).
  (func $pending_push (param $target i32) (param $ret i32) (param $esp i32)
    (if (i32.or (global.get $dao_status) (global.get $pending_armed))
      (then (call $pending_push_armed (local.get $target) (local.get $ret) (local.get $esp)))))
  (func $pending_push_armed (param $target i32) (param $ret i32) (param $esp i32)
    (if (global.get $dao_status)
      (then (call $dao_call (local.get $target) (local.get $ret) (local.get $esp))))
    (if (i32.eqz (call $pending_valid)) (then (return)))
    (if (i32.eqz (call $pending_target (local.get $target))) (then (return)))
    (drop (call $pending_frame_push (local.get $target) (local.get $ret) (local.get $esp) (i32.const 0))))
  (func $pending_frame_push (param $target i32) (param $ret i32) (param $esp i32)
      (param $kind i32) (result i32)
    (local $p i32)
    (if (i32.ge_u (global.get $pending_depth) (i32.const 64))
      (then (call $pending_failure (i32.const 3) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0)) (return (i32.const 0))))
    (local.set $p (i32.add (global.get $pending_slot)
      (i32.shl (global.get $pending_depth) (i32.const 5))))
    (i32.store (local.get $p) (local.get $target))
    (i32.store offset=4 (local.get $p) (local.get $ret))
    (i32.store offset=8 (local.get $p) (local.get $esp))
    (i32.store offset=12 (local.get $p) (local.get $kind))
    (i64.store offset=16 (local.get $p) (i64.const 0))
    (i64.store offset=24 (local.get $p) (i64.const 0))
    (global.set $pending_depth (i32.add (global.get $pending_depth) (i32.const 1)))
    (local.get $p))
  ;; An internal IO retry retains the dispatcher's original API frame. It is
  ;; neither a guest CALL nor a RET. Authenticate the io_block event against
  ;; this invocation before preserving (without pushing/popping) its history.
  (func $pending_dispatch_io_retry (param $entry_eip i32) (param $return_eip i32)
      (param $parent_esp i32) (param $entry_esp i32) (param $thunk i32)
    (if (i32.eqz (global.get $pending_armed)) (then (return)))
    ;; Legacy profiles retain their redirect rejection.
    (if (i32.ne (global.get $pending_profile) (i32.const 2)) (then
      (call $pending_dispatch_callback (local.get $entry_eip) (local.get $return_eip) (local.get $parent_esp))
      (return)))
    (if (i32.eqz (call $pending_valid)) (then (return)))
    (if (i32.or
          (i32.or (i32.ne (global.get $eip) (local.get $thunk))
                  (i32.ne (global.get $current_thunk_eip) (local.get $thunk)))
          (i32.or
            (i32.or (i32.ne (i32.load offset=16 (global.get $reg_base)) (local.get $entry_esp))
                    (i32.ne (call $gl32 (local.get $entry_esp)) (local.get $return_eip)))
            (i32.or
              (i32.or (i32.ne (global.get $yield_reason) (i32.const 12))
                      (i32.eqz (global.get $yield_flag)))
              (i32.or (i32.ne (global.get $steps) (i32.const 0))
                      (i32.eqz (global.get $handler_set_eip))))))
      (then (call $pending_gap_at (i32.const 109)
        (local.get $entry_eip) (local.get $return_eip) (local.get $parent_esp)
        (local.get $entry_esp) (local.get $thunk) (i32.const 0)))))

  ;; Native dispatch owns the callback stack it has just built. Extend the
  ;; shadow CALL/RET history with that exact child, rather than declaring an
  ;; unexplained EIP change covered. Legacy profile 1 still rejects redirects.
  (func $pending_dispatch_callback (param $entry_eip i32) (param $return_eip i32) (param $parent_esp i32)
    (local $esp i32) (local $ret i32) (local $th i32) (local $metadata i32) (local $p i32)
    (if (i32.eqz (global.get $pending_armed)) (then (return)))
    (if (i32.ne (global.get $pending_profile) (i32.const 2)) (then
      (if (i32.and (i32.ne (global.get $eip) (local.get $entry_eip))
          (i32.ne (global.get $eip) (local.get $return_eip))) (then (call $pending_gap_at (i32.const 101) (local.get $entry_eip) (local.get $return_eip) (local.get $parent_esp) (local.get $ret) (local.get $th) (local.get $metadata))))
      (return)))
    (if (i32.eqz (call $pending_valid)) (then (return)))
    (local.set $esp (i32.load offset=16 (global.get $reg_base)))
    (if (global.get $pending_depth) (then
      (local.set $p (i32.add (global.get $pending_slot)
        (i32.shl (i32.sub (global.get $pending_depth) (i32.const 1)) (i32.const 5))))))
    (if (if (result i32) (local.get $p)
          (then (i32.eq (i32.load offset=12 (local.get $p)) (i32.const 4))) (else (i32.const 0)))
      (then
        ;; This continuation was reached by the recorded child's exact RET.
        (if (i32.ne (local.get $entry_eip) (i32.load offset=4 (local.get $p)))
          (then (call $pending_gap_at (i32.const 102) (local.get $entry_eip) (local.get $return_eip) (local.get $parent_esp) (local.get $ret) (local.get $th) (local.get $metadata)) (return)))
        (local.set $return_eip (i32.load offset=16 (local.get $p)))
        (local.set $parent_esp (i32.load offset=20 (local.get $p)))
        (global.set $pending_depth (i32.sub (global.get $pending_depth) (i32.const 1)))
        (if (i32.eq (global.get $eip) (local.get $return_eip)) (then
          (if (i32.ne (local.get $esp) (local.get $parent_esp)) (then (call $pending_gap_at (i32.const 103) (local.get $entry_eip) (local.get $return_eip) (local.get $parent_esp) (local.get $ret) (local.get $th) (local.get $metadata))))
          (return))))
      (else
        (if (i32.or (i32.eq (global.get $eip) (local.get $entry_eip))
              (i32.eq (global.get $eip) (local.get $return_eip))) (then (return)))
        (if (i32.lt_s (local.get $parent_esp) (i32.const 0)) (then (call $pending_gap_at (i32.const 104) (local.get $entry_eip) (local.get $return_eip) (local.get $parent_esp) (local.get $ret) (local.get $th) (local.get $metadata)) (return)))))
    (local.set $ret (call $gl32 (local.get $esp)))
    (if (i32.ne (local.get $ret) (local.get $return_eip)) (then
      (if (i32.or (i32.lt_u (local.get $ret) (global.get $thunk_guest_base))
            (i32.ge_u (local.get $ret) (global.get $thunk_guest_end)))
        (then (call $pending_gap_at (i32.const 105) (local.get $entry_eip) (local.get $return_eip) (local.get $parent_esp) (local.get $ret) (local.get $th) (local.get $metadata)) (return)))
      (local.set $th (i32.shr_u (i32.sub (local.get $ret) (global.get $thunk_guest_base)) (i32.const 3)))
      (if (i32.or (i32.ne (i32.and (local.get $ret) (i32.const 7)) (i32.const 0))
            (call $thunk_patch_changed (local.get $th))) (then (call $pending_gap_at (i32.const 106) (local.get $entry_eip) (local.get $return_eip) (local.get $parent_esp) (local.get $ret) (local.get $th) (local.get $metadata)) (return)))
      (local.set $metadata (i32.load (call $thunk_metadata_addr (local.get $th))))
      (if (i32.ne (i32.and (local.get $metadata) (i32.const 0xFFFF0000)) (i32.const 0xCACA0000))
        (then (call $pending_gap_at (i32.const 107) (local.get $entry_eip) (local.get $return_eip) (local.get $parent_esp) (local.get $ret) (local.get $th) (local.get $metadata)) (return)))))
    (if (i32.or (i32.eqz (global.get $eip)) (i32.ge_u (local.get $esp) (local.get $parent_esp)))
      (then (call $pending_gap_at (i32.const 108) (local.get $entry_eip) (local.get $return_eip) (local.get $parent_esp) (local.get $ret) (local.get $th) (local.get $metadata)) (return)))
    (local.set $p (call $pending_frame_push (global.get $eip) (local.get $ret) (local.get $esp) (i32.const 1)))
    (if (local.get $p) (then
      (i32.store offset=16 (local.get $p) (local.get $return_eip))
      (i32.store offset=20 (local.get $p) (local.get $parent_esp))
      (global.set $pending_callback_entries (i32.add (global.get $pending_callback_entries) (i32.const 1))))))
  (func $pending_pop (param $ret i32) (param $esp i32)
    (if (global.get $nsm_depth) (then (call $nsm_ret (local.get $ret) (local.get $esp))))
    (if (i32.or (global.get $nsm_depth) (i32.or (global.get $dao_status) (global.get $pending_armed)))
      (then (call $pending_pop_armed (local.get $ret) (local.get $esp)))))
  (func $pending_pop_armed (param $ret i32) (param $esp i32)
    (local $p i32) (local $entry i32)
    (if (global.get $dao_status)
      (then (call $dao_ret (local.get $ret) (local.get $esp))))
    (if (i32.eqz (call $pending_valid)) (then (return)))
    (if (i32.eqz (global.get $pending_depth)) (then (return)))
    (local.set $p (i32.add (global.get $pending_slot)
      (i32.shl (i32.sub (global.get $pending_depth) (i32.const 1)) (i32.const 5))))
    (local.set $entry (i32.load offset=8 (local.get $p)))
    ;; Nested untracked calls return below the tracked entry. A return to the
    ;; recorded PC from a different ESP is never accepted as that return.
    (if (i32.or (i32.ge_u (local.get $esp) (local.get $entry))
                (i32.eq (local.get $ret) (i32.load offset=4 (local.get $p))))
      (then
        (if (i32.or (i32.ne (local.get $esp) (local.get $entry))
                    (i32.ne (local.get $ret) (i32.load offset=4 (local.get $p))))
          (then (call $pending_failure (i32.const 4) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0)) (return)))
        (if (i32.ne (i32.load offset=12 (local.get $p)) (i32.const 0))
          (then (global.set $pending_callback_returns (i32.add (global.get $pending_callback_returns) (i32.const 1)))))
        (if (i32.eq (i32.load offset=12 (local.get $p)) (i32.const 1))
          (then (i32.store offset=12 (local.get $p) (i32.const 4)))
          (else (if (i32.eq (i32.and (i32.load offset=12 (local.get $p)) (i32.const 255)) (i32.const 2))
          (then (i32.store offset=12 (local.get $p)
            (i32.or (i32.and (i32.load offset=12 (local.get $p)) (i32.const 0xFFFFFF00)) (i32.const 3))))
          (else (global.set $pending_depth (i32.sub (global.get $pending_depth) (i32.const 1))))))))))

  ;; Nonzero operands are internal LF2 cutpoints, never guest NOP operands.
  (func $th_nop (param $op i32) (local $nx_fn i32) (local $nx_op i32)
    (if (local.get $op) (then (call $lf2_normal_cut (local.get $op)) (call $dc_cut (local.get $op))))
    (dispatch-next))
  ;; 1: skip next word
  (func $th_next_word (param $op i32) (local $nx_fn i32) (local $nx_op i32) (drop (read-thread-word)) (dispatch-next))

  ;; --- Register-Immediate (operand=reg, imm32 in next word) ---
  (func $th_mov_r_i32 (param $op i32) (local $nx_fn i32) (local $nx_op i32) (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (read-thread-word)) (dispatch-next))
  (func $th_add_r_i32 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $old i32) (local $imm i32) (local $r i32)
    (local.set $old (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))))) (local.set $imm (read-thread-word))
    (local.set $r (i32.add (local.get $old) (local.get $imm)))
    (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (local.get $r))
    (call $set_flags_add (local.get $old) (local.get $imm) (local.get $r)) (dispatch-next))
  (func $th_or_r_i32 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $r i32) (local.set $r (i32.or (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))) (read-thread-word)))
    (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (local.get $r)) (call $set_flags_logic (local.get $r)) (dispatch-next))
  (func $th_adc_r_i32 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $a i32) (local $b i32)
    (local.set $a (call $get_reg (local.get $op)))
    (local.set $b (read-thread-word))
    (call $set_reg (local.get $op) (call $do_adc_sbb (i32.const 0) (local.get $a) (local.get $b) (i32.const -1) (i32.const 31)))
    (dispatch-next))
  (func $th_sbb_r_i32 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $a i32) (local $b i32)
    (local.set $a (call $get_reg (local.get $op)))
    (local.set $b (read-thread-word))
    (call $set_reg (local.get $op) (call $do_adc_sbb (i32.const 1) (local.get $a) (local.get $b) (i32.const -1) (i32.const 31)))
    (dispatch-next))
  (func $th_and_r_i32 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $r i32) (local.set $r (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))) (read-thread-word)))
    (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (local.get $r)) (call $set_flags_logic (local.get $r)) (dispatch-next))
  (func $th_sub_r_i32 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $old i32) (local $imm i32) (local $r i32)
    (local.set $old (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))))) (local.set $imm (read-thread-word))
    (local.set $r (i32.sub (local.get $old) (local.get $imm)))
    (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (local.get $r))
    (call $set_flags_sub (local.get $old) (local.get $imm) (local.get $r)) (dispatch-next))
  (func $th_xor_r_i32 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $r i32) (local.set $r (i32.xor (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))) (read-thread-word)))
    (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (local.get $r)) (call $set_flags_logic (local.get $r)) (dispatch-next))
  (func $th_cmp_r_i32 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $a i32) (local $b i32)
    (local.set $a (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))))) (local.set $b (read-thread-word))
    (call $set_flags_sub (local.get $a) (local.get $b) (i32.sub (local.get $a) (local.get $b))) (dispatch-next))

  ;; --- Register-Register (operand = dst<<4 | src) ---
  (func $th_mov_r_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (i32.store (i32.add (global.get $reg_base) (i32.shl (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 2))) (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2))))) (dispatch-next))
  (func $th_add_r_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $d i32) (local $a i32) (local $b i32) (local $r i32)
    (local.set $d (i32.shr_u (local.get $op) (i32.const 4)))
    (local.set $a (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $d) (i32.const 2))))) (local.set $b (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))))
    (local.set $r (i32.add (local.get $a) (local.get $b)))
    (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $d) (i32.const 2))) (local.get $r)) (call $set_flags_add (local.get $a) (local.get $b) (local.get $r)) (dispatch-next))
  (func $th_or_r_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $d i32) (local $r i32) (local.set $d (i32.shr_u (local.get $op) (i32.const 4)))
    (local.set $r (i32.or (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $d) (i32.const 2)))) (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2))))))
    (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $d) (i32.const 2))) (local.get $r)) (call $set_flags_logic (local.get $r)) (dispatch-next))
  (func $th_adc_r_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $d i32) (local $a i32) (local $b i32)
    (local.set $d (i32.shr_u (local.get $op) (i32.const 4)))
    (local.set $a (call $get_reg (local.get $d)))
    (local.set $b (call $get_reg (i32.and (local.get $op) (i32.const 15))))
    (call $set_reg (local.get $d) (call $do_adc_sbb (i32.const 0) (local.get $a) (local.get $b) (i32.const -1) (i32.const 31)))
    (dispatch-next))
  (func $th_sbb_r_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $d i32) (local $a i32) (local $b i32)
    (local.set $d (i32.shr_u (local.get $op) (i32.const 4)))
    (local.set $a (call $get_reg (local.get $d)))
    (local.set $b (call $get_reg (i32.and (local.get $op) (i32.const 15))))
    (call $set_reg (local.get $d) (call $do_adc_sbb (i32.const 1) (local.get $a) (local.get $b) (i32.const -1) (i32.const 31)))
    (dispatch-next))
  (func $th_and_r_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $d i32) (local $r i32) (local.set $d (i32.shr_u (local.get $op) (i32.const 4)))
    (local.set $r (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $d) (i32.const 2)))) (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2))))))
    (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $d) (i32.const 2))) (local.get $r)) (call $set_flags_logic (local.get $r)) (dispatch-next))
  (func $th_sub_r_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $d i32) (local $a i32) (local $b i32) (local $r i32)
    (local.set $d (i32.shr_u (local.get $op) (i32.const 4)))
    (local.set $a (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $d) (i32.const 2))))) (local.set $b (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))))
    (local.set $r (i32.sub (local.get $a) (local.get $b)))
    (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $d) (i32.const 2))) (local.get $r)) (call $set_flags_sub (local.get $a) (local.get $b) (local.get $r)) (dispatch-next))
  (func $th_xor_r_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $d i32) (local $r i32) (local.set $d (i32.shr_u (local.get $op) (i32.const 4)))
    (local.set $r (i32.xor (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $d) (i32.const 2)))) (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2))))))
    (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $d) (i32.const 2))) (local.get $r)) (call $set_flags_logic (local.get $r)) (dispatch-next))
  (func $th_cmp_r_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $a i32) (local $b i32)
    (if (global.get $handler_hist_enabled)
      (then
        (call $branch_hist_set (i32.const 1)
          (i32.or
            (i32.shl (i32.and (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 7)) (i32.const 3))
            (i32.and (local.get $op) (i32.const 7))))))
    (local.set $a (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 2)))))
    (local.set $b (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))))
    (call $set_flags_sub (local.get $a) (local.get $b) (i32.sub (local.get $a) (local.get $b)))
    (dispatch-next))

  ;; Helper: read address from thread word, but if sentinel (0xEADEAD), use ea_temp
  (func $read_addr (result i32)
    (local $a i32) (local.set $a (read-thread-word))
    (if (result i32) (i32.eq (local.get $a) (global.get $SIB_SENTINEL))
      (then (global.get $ea_temp))
      (else (local.get $a))))

  ;; --- Load/Store absolute (operand=reg, guest_addr in next word or ea_temp) ---
  (func $th_load32 (param $op i32) (local $nx_fn i32) (local $nx_op i32) (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (call $gl32 (call $read_addr))) (dispatch-next))
  (func $th_store32 (param $op i32) (local $nx_fn i32) (local $nx_op i32) (call $gs32 (call $read_addr) (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))))) (dispatch-next))
  (func $th_load16 (param $op i32) (local $nx_fn i32) (local $nx_op i32) (call $set_reg16 (local.get $op) (call $gl16 (call $read_addr))) (dispatch-next))
  (func $th_store16 (param $op i32) (local $nx_fn i32) (local $nx_op i32) (call $gs16 (call $read_addr) (call $get_reg16 (local.get $op))) (dispatch-next))
  (func $th_load8 (param $op i32) (local $nx_fn i32) (local $nx_op i32) (call $set_reg8 (local.get $op) (call $gl8 (call $read_addr))) (dispatch-next))
  (func $th_store8 (param $op i32) (local $nx_fn i32) (local $nx_op i32) (call $gs8 (call $read_addr) (call $get_reg8 (local.get $op))) (dispatch-next))

  ;; --- Load/Store reg+offset (operand=dst<<4|base, disp in next word) ---
  (func $th_load32_ro (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (i32.store (i32.add (global.get $reg_base) (i32.shl (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 2))) (call $gl32 (i32.add (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))) (read-thread-word))))
    (dispatch-next))
  (func $th_store32_ro (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $disp i32) (local.set $disp (read-thread-word))
    (call $gs32 (i32.add (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))) (local.get $disp))
      (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 2)))))
    (dispatch-next))
  ;; --- Packed form of the two above: operand = disp<<8 | data<<4 | base, no
  ;; second thread word. The decoder picks this whenever the displacement
  ;; fits in signed 24 bits (every stack local, every struct field), which is
  ;; the one $read_thread_word call the profile said was 10% of gameplay.
  ;; $ip is already past the op, so nothing here touches it.
  (func $th_load32_rop (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (i32.store (i32.add (global.get $reg_base) (i32.shl (i32.and (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 0xF)) (i32.const 2)))
      (call $gl32 (i32.add (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2))))
                           (i32.shr_s (local.get $op) (i32.const 8)))))
    (dispatch-next))
  (func $th_store32_rop (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (call $gs32 (i32.add (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2))))
                         (i32.shr_s (local.get $op) (i32.const 8)))
      (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 0xF)) (i32.const 2)))))
    (dispatch-next))
  (func $th_load8_ro (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (call $set_reg8 (i32.shr_u (local.get $op) (i32.const 4))
      (call $gl8 (i32.add (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))) (read-thread-word))))
    (dispatch-next))
  (func $th_store8_ro (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $disp i32) (local.set $disp (read-thread-word))
    (call $gs8 (i32.add (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))) (local.get $disp))
      (call $get_reg8 (i32.shr_u (local.get $op) (i32.const 4))))
    (dispatch-next))
  (func $th_load16_ro (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (call $set_reg16 (i32.shr_u (local.get $op) (i32.const 4))
      (call $gl16 (i32.add (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))) (read-thread-word))))
    (dispatch-next))
  (func $th_store16_ro (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $disp i32) (local.set $disp (read-thread-word))
    (call $gs16 (i32.add (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))) (local.get $disp))
      (call $get_reg16 (i32.shr_u (local.get $op) (i32.const 4))))
    (dispatch-next))
  (func $th_load32_ro_base_eax (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (call $gl32 (i32.add (i32.load offset=0 (global.get $reg_base)) (read-thread-word))))
    (dispatch-next))
  (func $th_load32_ro_base_ecx (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (call $gl32 (i32.add (i32.load offset=4 (global.get $reg_base)) (read-thread-word))))
    (dispatch-next))
  (func $th_load32_ro_base_edx (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (call $gl32 (i32.add (i32.load offset=8 (global.get $reg_base)) (read-thread-word))))
    (dispatch-next))
  (func $th_load32_ro_base_ebx (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (call $gl32 (i32.add (i32.load offset=12 (global.get $reg_base)) (read-thread-word))))
    (dispatch-next))
  (func $th_load32_ro_base_esp (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (read-thread-word))))
    (dispatch-next))
  (func $th_load32_ro_base_ebp (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (call $gl32 (i32.add (i32.load offset=20 (global.get $reg_base)) (read-thread-word))))
    (dispatch-next))
  (func $th_load32_ro_base_esi (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (call $gl32 (i32.add (i32.load offset=24 (global.get $reg_base)) (read-thread-word))))
    (dispatch-next))
  (func $th_load32_ro_base_edi (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (call $gl32 (i32.add (i32.load offset=28 (global.get $reg_base)) (read-thread-word))))
    (dispatch-next))
  (func $th_store32_ro_base_eax (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $disp i32) (local.set $disp (read-thread-word))
    (call $gs32 (i32.add (i32.load offset=0 (global.get $reg_base)) (local.get $disp)) (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))))
    (dispatch-next))
  (func $th_store32_ro_base_ecx (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $disp i32) (local.set $disp (read-thread-word))
    (call $gs32 (i32.add (i32.load offset=4 (global.get $reg_base)) (local.get $disp)) (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))))
    (dispatch-next))
  (func $th_store32_ro_base_edx (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $disp i32) (local.set $disp (read-thread-word))
    (call $gs32 (i32.add (i32.load offset=8 (global.get $reg_base)) (local.get $disp)) (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))))
    (dispatch-next))
  (func $th_store32_ro_base_ebx (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $disp i32) (local.set $disp (read-thread-word))
    (call $gs32 (i32.add (i32.load offset=12 (global.get $reg_base)) (local.get $disp)) (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))))
    (dispatch-next))
  (func $th_store32_ro_base_esp (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $disp i32) (local.set $disp (read-thread-word))
    (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (local.get $disp)) (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))))
    (dispatch-next))
  (func $th_store32_ro_base_ebp (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $disp i32) (local.set $disp (read-thread-word))
    (call $gs32 (i32.add (i32.load offset=20 (global.get $reg_base)) (local.get $disp)) (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))))
    (dispatch-next))
  (func $th_store32_ro_base_esi (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $disp i32) (local.set $disp (read-thread-word))
    (call $gs32 (i32.add (i32.load offset=24 (global.get $reg_base)) (local.get $disp)) (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))))
    (dispatch-next))
  (func $th_store32_ro_base_edi (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $disp i32) (local.set $disp (read-thread-word))
    (call $gs32 (i32.add (i32.load offset=28 (global.get $reg_base)) (local.get $disp)) (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))))
    (dispatch-next))

  ;; --- Stack ---
  ;; Protected execution cannot enter g2w's sentinel, trap or reentrant SEH
  ;; path after changing architectural state. Validate every byte first,
  ;; including unaligned page boundaries and 32-bit address wrap. A rejected
  ;; instruction retains EIP/ESP and can be retried after the mapping is fixed.
  ;; The unarmed fault personality remains the ordinary memory helper's job.
  (func $scalar_store_preflight (param $addr i32) (param $width i32)
    (local $i i32)
    (loop $bytes
        (if (i32.eqz (call $guest_addr_mapped (i32.add (local.get $addr) (local.get $i))))
          (then (unreachable)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br_if $bytes (i32.lt_u (local.get $i) (local.get $width)))))

  (func $th_push_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $v i32)
    (if (global.get $rep_store_step) (then
      (call $scalar_store_preflight
        (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)) (i32.const 4))))
    (local.set $v (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))))
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $v))
    (dispatch-next))
  (func $th_pop_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32);; Read top-of-stack, advance esp, then assign — so `pop esp` ends up
    ;; with the popped value (not popped_value + 4).
    (local $v i32)
    (local.set $v (call $gl32 (i32.load offset=16 (global.get $reg_base))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (local.get $v))
    (dispatch-next))
  ;; Flat Win32 still uses PUSH/POP segment registers around optimized bitmap
  ;; routines. Preserve the architectural stack width and conventional ring-3
  ;; selector value; actual addressing remains flat (except the modeled FS TIB).
  ;; bit 16 selects the 16-bit operand-size form, low 16 bits are the selector.
  (func $th_push_seg (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (if (i32.and (local.get $op) (i32.const 0x10000))
      (then
        (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 2)))
        (call $gs16 (i32.load offset=16 (global.get $reg_base)) (i32.and (local.get $op) (i32.const 0xFFFF))))
      (else
        (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
        (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.and (local.get $op) (i32.const 0xFFFF)))))
    (dispatch-next))
  ;; An opcode the decoder does not know. This used to be emitted as a
  ;; block_end pointing at the instruction itself, which set EIP back to it and
  ;; re-decoded it forever — so a missing instruction was indistinguishable
  ;; from a hung guest, and cost a day to find in Liquid War. Trap instead, and
  ;; say what and where, exactly as an unimplemented API does.
  ;; BOUND r32, m32&32 — signed range check against a pair of dwords.
  ;; Borland's compilers emit this for range-checked array and ordinal
  ;; accesses, so it shows up in Delphi binaries wherever a value is about to
  ;; be narrowed. Within bounds it does nothing at all; outside, it is #BR,
  ;; which Win32 surfaces as STATUS_ARRAY_BOUNDS_EXCEEDED.
  (func $th_bound (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $idx i32)
    (local.set $addr (call $read_addr))
    (local.set $idx (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))))
    (if (i32.or
          (i32.lt_s (local.get $idx) (call $gl32 (local.get $addr)))
          (i32.gt_s (local.get $idx) (call $gl32 (i32.add (local.get $addr) (i32.const 4)))))
      (then (call $raise_exception (i32.const 0xC000008C)) (return)))
    (dispatch-next))

  ;; Reserved CPU encodings fault at the instruction, without operand effects.
  ;; Unsupported emulator instructions continue to use $th_bad_opcode below.
  (func $th_illegal_instruction (param $op i32)
    (global.set $eip (local.get $op))
    (call $raise_exception (i32.const 0xC000001D)))

  (func $th_bad_opcode (param $op i32)
    (global.set $eip (local.get $op))
    (call $host_log_i32 (i32.const 0xBADC0DE0))
    (call $host_log_i32 (local.get $op))
    ;; The instruction bytes, little-endian: 0x0FA0 shows up as ..a00f.
    (call $host_log_i32 (i32.load (call $g2w (local.get $op))))
    (unreachable))

  (func $th_pop_seg (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base))
      (select (i32.const 2) (i32.const 4) (i32.ne (local.get $op) (i32.const 0)))))
    (dispatch-next))
  ;; The eight $th_push_<reg> and eight $th_pop_<reg> specializations lived here.
  ;; They existed because a wasm GLOBAL cannot be indexed, so the only way to
  ;; avoid $get_reg's br_table was one handler per register. With the register
  ;; file in memory the generic $th_push_r / $th_pop_r (slots 32/33) index
  ;; $reg_base by the operand directly, at the cost of one shl+add and no extra
  ;; load -- and these sixteen took an $op parameter they never read. The
  ;; decoder now emits the generic pair; their table slots (323-338) are kept
  ;; pointing at it so every later handler index stays put, because
  ;; 07b-loop-match.wat recovers base registers as (fn - 339) and (fn - 347).
  (func $th_push_i32 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $v i32)
    (local.set $v (read-thread-word))
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $v)) (dispatch-next))
  (func $th_pushad (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $tmp i32) (local.set $tmp (i32.load offset=16 (global.get $reg_base)))
    (if (global.get $code16) (then
      (call $aggregate_seg16 (local.get $op) (i32.const 0))
      (dispatch-next)))
    ;; Flat PE32 operand16; keep the original ESP image for the fifth slot.
    (if (local.get $op) (then
      (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 2)))
      (call $gs16 (i32.load offset=16 (global.get $reg_base)) (i32.load offset=0 (global.get $reg_base)))
      (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 2)))
      (call $gs16 (i32.load offset=16 (global.get $reg_base)) (i32.load offset=4 (global.get $reg_base)))
      (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 2)))
      (call $gs16 (i32.load offset=16 (global.get $reg_base)) (i32.load offset=8 (global.get $reg_base)))
      (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 2)))
      (call $gs16 (i32.load offset=16 (global.get $reg_base)) (i32.load offset=12 (global.get $reg_base)))
      (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 2)))
      (call $gs16 (i32.load offset=16 (global.get $reg_base)) (local.get $tmp))
      (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 2)))
      (call $gs16 (i32.load offset=16 (global.get $reg_base)) (i32.load offset=20 (global.get $reg_base)))
      (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 2)))
      (call $gs16 (i32.load offset=16 (global.get $reg_base)) (i32.load offset=24 (global.get $reg_base)))
      (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 2)))
      (call $gs16 (i32.load offset=16 (global.get $reg_base)) (i32.load offset=28 (global.get $reg_base)))
      (dispatch-next)))
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 32)))
    (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28)) (i32.load offset=0 (global.get $reg_base)))
    (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)) (i32.load offset=4 (global.get $reg_base)))
    (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)) (i32.load offset=8 (global.get $reg_base)))
    (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)) (i32.load offset=12 (global.get $reg_base)))
    (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)) (local.get $tmp))
    (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)) (i32.load offset=20 (global.get $reg_base)))
    (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 4)) (i32.load offset=24 (global.get $reg_base)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.load offset=28 (global.get $reg_base)))
    (dispatch-next))
  (func $th_popad (param $op i32)
     (local $nx_fn i32) (local $nx_op i32)
    (if (global.get $code16) (then
      (call $aggregate_seg16 (local.get $op) (i32.const 1))
      (dispatch-next)))
    ;; POPA leaves each high half unchanged and discards the fourth stack slot.
    (if (local.get $op) (then
      (call $set_reg16 (i32.const 7) (call $gl16 (i32.load offset=16 (global.get $reg_base))))
      (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 2)))
      (call $set_reg16 (i32.const 6) (call $gl16 (i32.load offset=16 (global.get $reg_base))))
      (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 2)))
      (call $set_reg16 (i32.const 5) (call $gl16 (i32.load offset=16 (global.get $reg_base))))
      (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 2)))
      (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 2)))
      (call $set_reg16 (i32.const 3) (call $gl16 (i32.load offset=16 (global.get $reg_base))))
      (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 2)))
      (call $set_reg16 (i32.const 2) (call $gl16 (i32.load offset=16 (global.get $reg_base))))
      (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 2)))
      (call $set_reg16 (i32.const 1) (call $gl16 (i32.load offset=16 (global.get $reg_base))))
      (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 2)))
      (call $set_reg16 (i32.const 0) (call $gl16 (i32.load offset=16 (global.get $reg_base))))
      (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 2)))
      (dispatch-next)))
     (i32.store offset=28 (global.get $reg_base) (call $gl32 (i32.load offset=16 (global.get $reg_base))))
    (i32.store offset=24 (global.get $reg_base) (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 4))))
    (i32.store offset=20 (global.get $reg_base) (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))
    ;; skip ESP at +12
    (i32.store offset=12 (global.get $reg_base) (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))))
    (i32.store offset=8 (global.get $reg_base) (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))))
    (i32.store offset=4 (global.get $reg_base) (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))))
    (i32.store offset=0 (global.get $reg_base) (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32)))
    (dispatch-next))
  (func $th_pushfd (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    ;; The pushed EFLAGS image always clears RF and VM.
    (call $gs32 (i32.load offset=16 (global.get $reg_base))
      (i32.and (call $build_eflags) (i32.const 0xFFFCFFFF))) (dispatch-next))
  (func $th_popfd (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (call $load_user_eflags (call $gl32 (i32.load offset=16 (global.get $reg_base))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 4))) (dispatch-next))

  ;; --- Control flow ---
  (func $th_call_rel (param $op i32)
    (local $target i32)
    (local $nt_cursor i32) (local $nt_pre i32)
    (local.set $nt_cursor (i32.sub (global.get $ip) (i32.const 8)))
    (local.set $nt_pre (i32.load offset=16 (global.get $reg_base)))
    (local.set $target (read-thread-word))
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $op))
    (call $pending_push (local.get $target) (local.get $op) (i32.load offset=16 (global.get $reg_base)))
    (call $cs_push (local.get $op))
    (if (global.get $dc_on) (then (call $dc_call (local.get $target) (local.get $op))))
    (if (global.get $lf2_normal_on)
      (then (call $lf2_normal_call (local.get $target) (local.get $op))))
    (if (global.get $nt_on) (then (call $null_terminal_record (i32.const 6) (local.get $target) (local.get $nt_pre) (i32.load offset=16 (global.get $reg_base)) (local.get $nt_cursor))))
    (global.set $eip (local.get $target))
    (return_call $branch_end))
  ;; CALL operands must not trigger a lazy DIB readback or enter a missing
  ;; mapping's fault/SEH path. Check all bytes, including wrap/page crossings,
  ;; before loading the target or changing the return stack.
  (func $memory_call_preflight (param $addr i32)
    (local $i i32)
    (call $scalar_store_preflight (local.get $addr) (i32.const 4))
    (loop $bytes
      (if (i32.lt_u
            (i32.sub (i32.add (local.get $addr) (local.get $i)) (global.get $DIB_GUEST_BASE))
            (global.get $DIB_GUEST_CAPACITY)) (then (unreachable)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $bytes (i32.lt_u (local.get $i) (i32.const 4)))))
  (func $th_call_ind (param $op i32)
    (local $mem_addr i32) (local $target i32) (local $stack i32)
    (local $nt_cursor i32) (local $nt_pre i32)
    (local.set $nt_cursor (i32.sub (global.get $ip) (i32.const 8)))
    (local.set $nt_pre (i32.load offset=16 (global.get $reg_base)))
    (local.set $mem_addr (call $read_addr))
    (if (global.get $rep_store_step) (then
      (local.set $stack (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
      (call $memory_call_preflight (local.get $mem_addr))
      (call $memory_call_preflight (local.get $stack))))
    (local.set $target (call $gl32 (local.get $mem_addr)))
    (if (global.get $rep_store_step) (then
      ;; NULL exits, direct native-wndproc markers, unmapped code and DIB
      ;; readback entries are not audited instruction targets. Reject them
      ;; before the CALL store rather than entering a service on the next run.
      (if (i32.or (i32.eqz (local.get $target))
                  (i32.ge_u (local.get $target) (i32.const 0xFFFE0000)))
        (then (unreachable)))
      (call $memory_call_preflight (local.get $target))
      ;; An x86 CALL and its API service are distinct observation boundaries.
      ;; Never inline dispatch after this instruction's sole guest store.
      ;; The next protected run refuses thunk entry before any run effects;
      ;; disarming resumes the ordinary dispatcher with this exact frame.
      (call $gs32 (local.get $stack) (local.get $op))
      (i32.store offset=16 (global.get $reg_base) (local.get $stack))
      (if (i32.eqz (thunk-contains (local.get $target)))
        (then (call $pending_push (local.get $target) (local.get $op) (i32.load offset=16 (global.get $reg_base)))
    (call $cs_push (local.get $op))))
      (global.set $eip (local.get $target))
      (global.set $block_budget (i32.const 0))
      (return)))
    ;; Check thunk zone (guest-space bounds)
    (if (thunk-contains (local.get $target))
      (then
        (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
        (local.set $stack (i32.load offset=16 (global.get $reg_base)))
        (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $op))
        (if (global.get $dc_on) (then (call $dc_call (local.get $target) (local.get $op))))
        (call $win32_dispatch (i32.div_u (i32.sub (local.get $target) (global.get $thunk_guest_base)) (i32.const 8)))
        ;; If dispatch redirected (steps=0), EIP is already set (e.g. DispatchMessageA→WndProc)
        (if (global.get $steps) (then
          (global.set $eip (local.get $op))
          (call $committed_return_record (i32.const 4) (local.get $target) (local.get $op)
            (local.get $stack))))
        (return)))
    ;; Regular indirect call
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $op))
    (if (global.get $dc_on) (then (call $dc_call (local.get $target) (local.get $op))))
    (call $pending_push (local.get $target) (local.get $op) (i32.load offset=16 (global.get $reg_base)))
    (call $cs_push (local.get $op))
    (if (global.get $nt_on) (then (call $null_terminal_record (i32.const 6) (local.get $target) (local.get $nt_pre) (i32.load offset=16 (global.get $reg_base)) (local.get $nt_cursor))))
    (global.set $eip (local.get $target))
    (return_call $branch_end))
  ;; A 16-bit task must never reach these: a near return there pops IP and
  ;; rebuilds the address from the CS base, which is what handlers 365 and 366
  ;; do. Getting here means a block was decoded as 32-bit code and then run by
  ;; a 16-bit task, and the four bytes it pops as a linear address are two
  ;; words of somebody's stack — which reads as a wild jump thousands of
  ;; instructions from the actual mistake.
  ;; A secondary ThreadProc owns one host-seeded stdcall return frame.
  ;; Record the actual consuming RET, never infer it from EIP/ESP afterwards.
  ;; Main instances remain unarmed. The record is read before DLL detach.
  (global $thread_return_slot (mut i32) (i32.const 0))
  (global $thread_returned (mut i32) (i32.const 0))
  (func (export "arm_thread_return") (param $slot i32)
    (global.set $thread_return_slot (local.get $slot))
    (global.set $thread_returned (i32.const 0)))
  (func (export "get_thread_returned") (result i32)
    (global.get $thread_returned))
  (func $thread_return_record (param $target i32) (param $pre i32) (param $post i32)
    (if (global.get $thread_return_slot) (then
      (global.set $thread_returned
        (i32.and (i32.eqz (local.get $target))
          (i32.and (i32.eq (local.get $pre) (global.get $thread_return_slot))
            (i32.eq (local.get $post)
              (i32.add (global.get $thread_return_slot) (i32.const 8)))))))))

  ;; Selected committed guest-return transfers, version 1. This is NOT an
  ;; executed target instruction or a full visual step. Eight records, stop-on-full.
  ;; Globals keep records private even when instances share linear memory.
  ;; Source is the existing block entry (or thunk address), NOT an exact RET PC.
  ;; Invalid bits: 1 uop path unsupported, 2 stack fields unavailable,
  ;; 4 overflow, 8 identity/epoch invalid, 16 sequence exhausted, 32 code16.
  (global $cr_on (mut i32) (i32.const 0))
  (global $cr_epoch (mut i32) (i32.const 0))
  (global $cr_instance (mut i32) (i32.const 0))
  (global $cr_target0 (mut i32) (i32.const 0))
  (global $cr_target1 (mut i32) (i32.const 0))
  (global $cr_count (mut i32) (i32.const 0))
  (global $cr_sequence (mut i32) (i32.const 0))
  (global $cr_lost (mut i32) (i32.const 0))
  (global $cr_invalid (mut i32) (i32.const 0))
  (global $cr_0_0 (mut i64) (i64.const 0))
  (global $cr_0_1 (mut i64) (i64.const 0))
  (global $cr_0_2 (mut i64) (i64.const 0))
  (global $cr_0_3 (mut i64) (i64.const 0))
  (global $cr_0_4 (mut i64) (i64.const 0))
  (global $cr_0_5 (mut i64) (i64.const 0))
  (global $cr_0_6 (mut i64) (i64.const 0))
  (global $cr_0_7 (mut i64) (i64.const 0))
  (global $cr_0_8 (mut i64) (i64.const 0))
  (global $cr_0_9 (mut i64) (i64.const 0))
  (global $cr_1_0 (mut i64) (i64.const 0))
  (global $cr_1_1 (mut i64) (i64.const 0))
  (global $cr_1_2 (mut i64) (i64.const 0))
  (global $cr_1_3 (mut i64) (i64.const 0))
  (global $cr_1_4 (mut i64) (i64.const 0))
  (global $cr_1_5 (mut i64) (i64.const 0))
  (global $cr_1_6 (mut i64) (i64.const 0))
  (global $cr_1_7 (mut i64) (i64.const 0))
  (global $cr_1_8 (mut i64) (i64.const 0))
  (global $cr_1_9 (mut i64) (i64.const 0))
  (global $cr_2_0 (mut i64) (i64.const 0))
  (global $cr_2_1 (mut i64) (i64.const 0))
  (global $cr_2_2 (mut i64) (i64.const 0))
  (global $cr_2_3 (mut i64) (i64.const 0))
  (global $cr_2_4 (mut i64) (i64.const 0))
  (global $cr_2_5 (mut i64) (i64.const 0))
  (global $cr_2_6 (mut i64) (i64.const 0))
  (global $cr_2_7 (mut i64) (i64.const 0))
  (global $cr_2_8 (mut i64) (i64.const 0))
  (global $cr_2_9 (mut i64) (i64.const 0))
  (global $cr_3_0 (mut i64) (i64.const 0))
  (global $cr_3_1 (mut i64) (i64.const 0))
  (global $cr_3_2 (mut i64) (i64.const 0))
  (global $cr_3_3 (mut i64) (i64.const 0))
  (global $cr_3_4 (mut i64) (i64.const 0))
  (global $cr_3_5 (mut i64) (i64.const 0))
  (global $cr_3_6 (mut i64) (i64.const 0))
  (global $cr_3_7 (mut i64) (i64.const 0))
  (global $cr_3_8 (mut i64) (i64.const 0))
  (global $cr_3_9 (mut i64) (i64.const 0))
  (global $cr_4_0 (mut i64) (i64.const 0))
  (global $cr_4_1 (mut i64) (i64.const 0))
  (global $cr_4_2 (mut i64) (i64.const 0))
  (global $cr_4_3 (mut i64) (i64.const 0))
  (global $cr_4_4 (mut i64) (i64.const 0))
  (global $cr_4_5 (mut i64) (i64.const 0))
  (global $cr_4_6 (mut i64) (i64.const 0))
  (global $cr_4_7 (mut i64) (i64.const 0))
  (global $cr_4_8 (mut i64) (i64.const 0))
  (global $cr_4_9 (mut i64) (i64.const 0))
  (global $cr_5_0 (mut i64) (i64.const 0))
  (global $cr_5_1 (mut i64) (i64.const 0))
  (global $cr_5_2 (mut i64) (i64.const 0))
  (global $cr_5_3 (mut i64) (i64.const 0))
  (global $cr_5_4 (mut i64) (i64.const 0))
  (global $cr_5_5 (mut i64) (i64.const 0))
  (global $cr_5_6 (mut i64) (i64.const 0))
  (global $cr_5_7 (mut i64) (i64.const 0))
  (global $cr_5_8 (mut i64) (i64.const 0))
  (global $cr_5_9 (mut i64) (i64.const 0))
  (global $cr_6_0 (mut i64) (i64.const 0))
  (global $cr_6_1 (mut i64) (i64.const 0))
  (global $cr_6_2 (mut i64) (i64.const 0))
  (global $cr_6_3 (mut i64) (i64.const 0))
  (global $cr_6_4 (mut i64) (i64.const 0))
  (global $cr_6_5 (mut i64) (i64.const 0))
  (global $cr_6_6 (mut i64) (i64.const 0))
  (global $cr_6_7 (mut i64) (i64.const 0))
  (global $cr_6_8 (mut i64) (i64.const 0))
  (global $cr_6_9 (mut i64) (i64.const 0))
  (global $cr_7_0 (mut i64) (i64.const 0))
  (global $cr_7_1 (mut i64) (i64.const 0))
  (global $cr_7_2 (mut i64) (i64.const 0))
  (global $cr_7_3 (mut i64) (i64.const 0))
  (global $cr_7_4 (mut i64) (i64.const 0))
  (global $cr_7_5 (mut i64) (i64.const 0))
  (global $cr_7_6 (mut i64) (i64.const 0))
  (global $cr_7_7 (mut i64) (i64.const 0))
  (global $cr_7_8 (mut i64) (i64.const 0))
  (global $cr_7_9 (mut i64) (i64.const 0))
  ;; The host supplies a nonzero incarnation token, unique across replacement
  ;; instances. Each configuration begins a new local epoch. No implicit drain.
  (func (export "configure_committed_returns") (param $instance i32)
    (param $target0 i32) (param $target1 i32) (param $on i32)
    (global.set $cr_on (i32.const 0))
    (global.set $cr_invalid (i32.const 0))
    (if (i32.eq (global.get $cr_epoch) (i32.const -1))
      (then (global.set $cr_invalid (i32.const 8)))
      (else (global.set $cr_epoch (i32.add (global.get $cr_epoch) (i32.const 1)))))
    (if (i32.eqz (local.get $instance))
      (then (global.set $cr_invalid (i32.or (global.get $cr_invalid) (i32.const 8)))))
    (global.set $cr_instance (local.get $instance))
    (global.set $cr_target0 (local.get $target0))
    (global.set $cr_target1 (local.get $target1))
    (global.set $cr_count (i32.const 0))
    (global.set $cr_sequence (i32.const 0))
    (global.set $cr_lost (i32.const 0))
    (global.set $cr_on (i32.ne (local.get $on) (i32.const 0))))
  ;; Status must accompany EVERY read: earlier records cannot contain later loss.
  ;; 0 count, 1 sequence, 2 lost, 3 invalid, 4 epoch, 5 incarnation, 6 enabled.
  (func (export "committed_return_status") (param $field i32) (result i32)
    (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $cr_count))))
    (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $cr_sequence))))
    (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $cr_lost))))
    (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $cr_invalid))))
    (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $cr_epoch))))
    (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $cr_instance))))
    (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $cr_on))))
    (i32.const -1))
  ;; Fields: sequence, epoch, incarnation, guest thread; kind, source block,
  ;; target, pre-ESP; post-ESP, EAX, ECX, EDX; EBX, EBP, ESI (hero), EDI
  ;; (ordinal); [post-ESP+0x14] (N), [+0x18] (D), lost-so-far, invalid-so-far.
  ;; Kinds: 1 RET, 2 RET imm, 3 folded POP/RET, 4 inline import, 5 thunk desk.
  (func (export "committed_return_field") (param $index i32) (param $field i32) (result i32)
    (local $v i64)
    (if (i32.or (i32.ge_u (local.get $index) (global.get $cr_count))
                (i32.ge_u (local.get $field) (i32.const 20)))
      (then (return (i32.const 0))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 0)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 0))) (then (local.set $v (global.get $cr_0_0))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 0)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 1))) (then (local.set $v (global.get $cr_0_1))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 0)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 2))) (then (local.set $v (global.get $cr_0_2))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 0)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 3))) (then (local.set $v (global.get $cr_0_3))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 0)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 4))) (then (local.set $v (global.get $cr_0_4))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 0)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 5))) (then (local.set $v (global.get $cr_0_5))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 0)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 6))) (then (local.set $v (global.get $cr_0_6))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 0)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 7))) (then (local.set $v (global.get $cr_0_7))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 0)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 8))) (then (local.set $v (global.get $cr_0_8))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 0)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 9))) (then (local.set $v (global.get $cr_0_9))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 1)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 0))) (then (local.set $v (global.get $cr_1_0))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 1)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 1))) (then (local.set $v (global.get $cr_1_1))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 1)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 2))) (then (local.set $v (global.get $cr_1_2))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 1)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 3))) (then (local.set $v (global.get $cr_1_3))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 1)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 4))) (then (local.set $v (global.get $cr_1_4))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 1)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 5))) (then (local.set $v (global.get $cr_1_5))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 1)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 6))) (then (local.set $v (global.get $cr_1_6))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 1)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 7))) (then (local.set $v (global.get $cr_1_7))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 1)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 8))) (then (local.set $v (global.get $cr_1_8))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 1)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 9))) (then (local.set $v (global.get $cr_1_9))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 2)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 0))) (then (local.set $v (global.get $cr_2_0))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 2)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 1))) (then (local.set $v (global.get $cr_2_1))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 2)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 2))) (then (local.set $v (global.get $cr_2_2))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 2)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 3))) (then (local.set $v (global.get $cr_2_3))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 2)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 4))) (then (local.set $v (global.get $cr_2_4))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 2)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 5))) (then (local.set $v (global.get $cr_2_5))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 2)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 6))) (then (local.set $v (global.get $cr_2_6))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 2)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 7))) (then (local.set $v (global.get $cr_2_7))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 2)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 8))) (then (local.set $v (global.get $cr_2_8))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 2)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 9))) (then (local.set $v (global.get $cr_2_9))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 3)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 0))) (then (local.set $v (global.get $cr_3_0))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 3)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 1))) (then (local.set $v (global.get $cr_3_1))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 3)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 2))) (then (local.set $v (global.get $cr_3_2))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 3)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 3))) (then (local.set $v (global.get $cr_3_3))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 3)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 4))) (then (local.set $v (global.get $cr_3_4))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 3)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 5))) (then (local.set $v (global.get $cr_3_5))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 3)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 6))) (then (local.set $v (global.get $cr_3_6))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 3)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 7))) (then (local.set $v (global.get $cr_3_7))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 3)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 8))) (then (local.set $v (global.get $cr_3_8))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 3)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 9))) (then (local.set $v (global.get $cr_3_9))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 4)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 0))) (then (local.set $v (global.get $cr_4_0))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 4)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 1))) (then (local.set $v (global.get $cr_4_1))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 4)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 2))) (then (local.set $v (global.get $cr_4_2))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 4)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 3))) (then (local.set $v (global.get $cr_4_3))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 4)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 4))) (then (local.set $v (global.get $cr_4_4))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 4)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 5))) (then (local.set $v (global.get $cr_4_5))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 4)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 6))) (then (local.set $v (global.get $cr_4_6))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 4)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 7))) (then (local.set $v (global.get $cr_4_7))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 4)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 8))) (then (local.set $v (global.get $cr_4_8))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 4)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 9))) (then (local.set $v (global.get $cr_4_9))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 5)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 0))) (then (local.set $v (global.get $cr_5_0))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 5)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 1))) (then (local.set $v (global.get $cr_5_1))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 5)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 2))) (then (local.set $v (global.get $cr_5_2))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 5)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 3))) (then (local.set $v (global.get $cr_5_3))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 5)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 4))) (then (local.set $v (global.get $cr_5_4))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 5)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 5))) (then (local.set $v (global.get $cr_5_5))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 5)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 6))) (then (local.set $v (global.get $cr_5_6))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 5)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 7))) (then (local.set $v (global.get $cr_5_7))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 5)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 8))) (then (local.set $v (global.get $cr_5_8))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 5)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 9))) (then (local.set $v (global.get $cr_5_9))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 6)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 0))) (then (local.set $v (global.get $cr_6_0))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 6)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 1))) (then (local.set $v (global.get $cr_6_1))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 6)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 2))) (then (local.set $v (global.get $cr_6_2))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 6)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 3))) (then (local.set $v (global.get $cr_6_3))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 6)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 4))) (then (local.set $v (global.get $cr_6_4))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 6)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 5))) (then (local.set $v (global.get $cr_6_5))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 6)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 6))) (then (local.set $v (global.get $cr_6_6))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 6)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 7))) (then (local.set $v (global.get $cr_6_7))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 6)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 8))) (then (local.set $v (global.get $cr_6_8))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 6)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 9))) (then (local.set $v (global.get $cr_6_9))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 7)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 0))) (then (local.set $v (global.get $cr_7_0))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 7)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 1))) (then (local.set $v (global.get $cr_7_1))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 7)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 2))) (then (local.set $v (global.get $cr_7_2))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 7)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 3))) (then (local.set $v (global.get $cr_7_3))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 7)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 4))) (then (local.set $v (global.get $cr_7_4))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 7)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 5))) (then (local.set $v (global.get $cr_7_5))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 7)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 6))) (then (local.set $v (global.get $cr_7_6))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 7)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 7))) (then (local.set $v (global.get $cr_7_7))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 7)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 8))) (then (local.set $v (global.get $cr_7_8))))
    (if (i32.and (i32.eq (local.get $index) (i32.const 7)) (i32.eq (i32.shr_u (local.get $field) (i32.const 1)) (i32.const 9))) (then (local.set $v (global.get $cr_7_9))))
    (i32.wrap_i64 (i64.shr_u (local.get $v) (i64.extend_i32_u (i32.shl (i32.and (local.get $field) (i32.const 1)) (i32.const 5))))))
  (func $committed_return_unsupported (param $reason i32)
    (if (global.get $dc_on) (then (call $dc_abort (local.get $reason))))
    (if (global.get $lf2_normal_on) (then
      (global.set $lf2_normal_invalid (i32.or (global.get $lf2_normal_invalid) (local.get $reason)))))
    (if (global.get $cr_on) (then
      (global.set $cr_invalid (i32.or (global.get $cr_invalid) (local.get $reason))))))
  (func $committed_return_record (param $kind i32) (param $source i32)
    (param $target i32) (param $pre i32)
    (local $post i32) (local $p i32) (local $n i32) (local $d i32)
    (if (global.get $dc_on) (then (call $dc_return (local.get $kind) (local.get $source) (local.get $target) (local.get $pre))))
    (if (global.get $lf2_normal_on) (then
      (call $lf2_normal_return (local.get $kind) (local.get $source) (local.get $target) (local.get $pre))))
    (if (i32.eqz (global.get $cr_on)) (then (return)))
    (if (i32.eqz (local.get $target)) (then (return)))
    (if (i32.eqz (i32.or (i32.eq (local.get $target) (global.get $cr_target0))
                        (i32.eq (local.get $target) (global.get $cr_target1))))
      (then (return)))
    (if (i32.eq (global.get $cr_sequence) (i32.const -1))
      (then (global.set $cr_invalid (i32.or (global.get $cr_invalid) (i32.const 16))) (return)))
    (global.set $cr_sequence (i32.add (global.get $cr_sequence) (i32.const 1)))
    (if (i32.ge_u (global.get $cr_count) (i32.const 8)) (then
      (global.set $cr_invalid (i32.or (global.get $cr_invalid) (i32.const 4)))
      (if (i32.ne (global.get $cr_lost) (i32.const -1))
        (then (global.set $cr_lost (i32.add (global.get $cr_lost) (i32.const 1)))))
      (return)))
    (local.set $post (i32.load offset=16 (global.get $reg_base)))
    ;; Only direct, resident stack memory is inspected. No g2w, fault path,
    ;; guest callbacks, service-clock read, yield, debug guard or budget change.
    (local.set $p (i32.add (i32.sub (local.get $post) (global.get $image_base)) (global.get $GUEST_BASE)))
    (if (i32.and (i32.ge_u (local.get $post) (global.get $image_base))
          (i32.and (i32.le_u (local.get $post) (i32.const -28))
                   (call $g2w_direct_span (local.get $p) (i32.const 28))))
      (then (local.set $n (i32.load offset=20 (local.get $p)))
            (local.set $d (i32.load offset=24 (local.get $p))))
      (else (global.set $cr_invalid (i32.or (global.get $cr_invalid) (i32.const 2)))))
    (if (i32.eq (global.get $cr_count) (i32.const 0)) (then
      (global.set $cr_0_0 (i64.or (i64.extend_i32_u (global.get $cr_sequence)) (i64.shl (i64.extend_i32_u (global.get $cr_epoch)) (i64.const 32))))
      (global.set $cr_0_1 (i64.or (i64.extend_i32_u (global.get $cr_instance)) (i64.shl (i64.extend_i32_u (global.get $current_thread_id)) (i64.const 32))))
      (global.set $cr_0_2 (i64.or (i64.extend_i32_u (local.get $kind)) (i64.shl (i64.extend_i32_u (local.get $source)) (i64.const 32))))
      (global.set $cr_0_3 (i64.or (i64.extend_i32_u (local.get $target)) (i64.shl (i64.extend_i32_u (local.get $pre)) (i64.const 32))))
      (global.set $cr_0_4 (i64.or (i64.extend_i32_u (local.get $post)) (i64.shl (i64.extend_i32_u (i32.load offset=0 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_0_5 (i64.or (i64.extend_i32_u (i32.load offset=4 (global.get $reg_base))) (i64.shl (i64.extend_i32_u (i32.load offset=8 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_0_6 (i64.or (i64.extend_i32_u (i32.load offset=12 (global.get $reg_base))) (i64.shl (i64.extend_i32_u (i32.load offset=20 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_0_7 (i64.or (i64.extend_i32_u (i32.load offset=24 (global.get $reg_base))) (i64.shl (i64.extend_i32_u (i32.load offset=28 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_0_8 (i64.or (i64.extend_i32_u (local.get $n)) (i64.shl (i64.extend_i32_u (local.get $d)) (i64.const 32))))
      (global.set $cr_0_9 (i64.or (i64.extend_i32_u (global.get $cr_lost)) (i64.shl (i64.extend_i32_u (global.get $cr_invalid)) (i64.const 32))))
    ))
    (if (i32.eq (global.get $cr_count) (i32.const 1)) (then
      (global.set $cr_1_0 (i64.or (i64.extend_i32_u (global.get $cr_sequence)) (i64.shl (i64.extend_i32_u (global.get $cr_epoch)) (i64.const 32))))
      (global.set $cr_1_1 (i64.or (i64.extend_i32_u (global.get $cr_instance)) (i64.shl (i64.extend_i32_u (global.get $current_thread_id)) (i64.const 32))))
      (global.set $cr_1_2 (i64.or (i64.extend_i32_u (local.get $kind)) (i64.shl (i64.extend_i32_u (local.get $source)) (i64.const 32))))
      (global.set $cr_1_3 (i64.or (i64.extend_i32_u (local.get $target)) (i64.shl (i64.extend_i32_u (local.get $pre)) (i64.const 32))))
      (global.set $cr_1_4 (i64.or (i64.extend_i32_u (local.get $post)) (i64.shl (i64.extend_i32_u (i32.load offset=0 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_1_5 (i64.or (i64.extend_i32_u (i32.load offset=4 (global.get $reg_base))) (i64.shl (i64.extend_i32_u (i32.load offset=8 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_1_6 (i64.or (i64.extend_i32_u (i32.load offset=12 (global.get $reg_base))) (i64.shl (i64.extend_i32_u (i32.load offset=20 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_1_7 (i64.or (i64.extend_i32_u (i32.load offset=24 (global.get $reg_base))) (i64.shl (i64.extend_i32_u (i32.load offset=28 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_1_8 (i64.or (i64.extend_i32_u (local.get $n)) (i64.shl (i64.extend_i32_u (local.get $d)) (i64.const 32))))
      (global.set $cr_1_9 (i64.or (i64.extend_i32_u (global.get $cr_lost)) (i64.shl (i64.extend_i32_u (global.get $cr_invalid)) (i64.const 32))))
    ))
    (if (i32.eq (global.get $cr_count) (i32.const 2)) (then
      (global.set $cr_2_0 (i64.or (i64.extend_i32_u (global.get $cr_sequence)) (i64.shl (i64.extend_i32_u (global.get $cr_epoch)) (i64.const 32))))
      (global.set $cr_2_1 (i64.or (i64.extend_i32_u (global.get $cr_instance)) (i64.shl (i64.extend_i32_u (global.get $current_thread_id)) (i64.const 32))))
      (global.set $cr_2_2 (i64.or (i64.extend_i32_u (local.get $kind)) (i64.shl (i64.extend_i32_u (local.get $source)) (i64.const 32))))
      (global.set $cr_2_3 (i64.or (i64.extend_i32_u (local.get $target)) (i64.shl (i64.extend_i32_u (local.get $pre)) (i64.const 32))))
      (global.set $cr_2_4 (i64.or (i64.extend_i32_u (local.get $post)) (i64.shl (i64.extend_i32_u (i32.load offset=0 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_2_5 (i64.or (i64.extend_i32_u (i32.load offset=4 (global.get $reg_base))) (i64.shl (i64.extend_i32_u (i32.load offset=8 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_2_6 (i64.or (i64.extend_i32_u (i32.load offset=12 (global.get $reg_base))) (i64.shl (i64.extend_i32_u (i32.load offset=20 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_2_7 (i64.or (i64.extend_i32_u (i32.load offset=24 (global.get $reg_base))) (i64.shl (i64.extend_i32_u (i32.load offset=28 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_2_8 (i64.or (i64.extend_i32_u (local.get $n)) (i64.shl (i64.extend_i32_u (local.get $d)) (i64.const 32))))
      (global.set $cr_2_9 (i64.or (i64.extend_i32_u (global.get $cr_lost)) (i64.shl (i64.extend_i32_u (global.get $cr_invalid)) (i64.const 32))))
    ))
    (if (i32.eq (global.get $cr_count) (i32.const 3)) (then
      (global.set $cr_3_0 (i64.or (i64.extend_i32_u (global.get $cr_sequence)) (i64.shl (i64.extend_i32_u (global.get $cr_epoch)) (i64.const 32))))
      (global.set $cr_3_1 (i64.or (i64.extend_i32_u (global.get $cr_instance)) (i64.shl (i64.extend_i32_u (global.get $current_thread_id)) (i64.const 32))))
      (global.set $cr_3_2 (i64.or (i64.extend_i32_u (local.get $kind)) (i64.shl (i64.extend_i32_u (local.get $source)) (i64.const 32))))
      (global.set $cr_3_3 (i64.or (i64.extend_i32_u (local.get $target)) (i64.shl (i64.extend_i32_u (local.get $pre)) (i64.const 32))))
      (global.set $cr_3_4 (i64.or (i64.extend_i32_u (local.get $post)) (i64.shl (i64.extend_i32_u (i32.load offset=0 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_3_5 (i64.or (i64.extend_i32_u (i32.load offset=4 (global.get $reg_base))) (i64.shl (i64.extend_i32_u (i32.load offset=8 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_3_6 (i64.or (i64.extend_i32_u (i32.load offset=12 (global.get $reg_base))) (i64.shl (i64.extend_i32_u (i32.load offset=20 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_3_7 (i64.or (i64.extend_i32_u (i32.load offset=24 (global.get $reg_base))) (i64.shl (i64.extend_i32_u (i32.load offset=28 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_3_8 (i64.or (i64.extend_i32_u (local.get $n)) (i64.shl (i64.extend_i32_u (local.get $d)) (i64.const 32))))
      (global.set $cr_3_9 (i64.or (i64.extend_i32_u (global.get $cr_lost)) (i64.shl (i64.extend_i32_u (global.get $cr_invalid)) (i64.const 32))))
    ))
    (if (i32.eq (global.get $cr_count) (i32.const 4)) (then
      (global.set $cr_4_0 (i64.or (i64.extend_i32_u (global.get $cr_sequence)) (i64.shl (i64.extend_i32_u (global.get $cr_epoch)) (i64.const 32))))
      (global.set $cr_4_1 (i64.or (i64.extend_i32_u (global.get $cr_instance)) (i64.shl (i64.extend_i32_u (global.get $current_thread_id)) (i64.const 32))))
      (global.set $cr_4_2 (i64.or (i64.extend_i32_u (local.get $kind)) (i64.shl (i64.extend_i32_u (local.get $source)) (i64.const 32))))
      (global.set $cr_4_3 (i64.or (i64.extend_i32_u (local.get $target)) (i64.shl (i64.extend_i32_u (local.get $pre)) (i64.const 32))))
      (global.set $cr_4_4 (i64.or (i64.extend_i32_u (local.get $post)) (i64.shl (i64.extend_i32_u (i32.load offset=0 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_4_5 (i64.or (i64.extend_i32_u (i32.load offset=4 (global.get $reg_base))) (i64.shl (i64.extend_i32_u (i32.load offset=8 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_4_6 (i64.or (i64.extend_i32_u (i32.load offset=12 (global.get $reg_base))) (i64.shl (i64.extend_i32_u (i32.load offset=20 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_4_7 (i64.or (i64.extend_i32_u (i32.load offset=24 (global.get $reg_base))) (i64.shl (i64.extend_i32_u (i32.load offset=28 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_4_8 (i64.or (i64.extend_i32_u (local.get $n)) (i64.shl (i64.extend_i32_u (local.get $d)) (i64.const 32))))
      (global.set $cr_4_9 (i64.or (i64.extend_i32_u (global.get $cr_lost)) (i64.shl (i64.extend_i32_u (global.get $cr_invalid)) (i64.const 32))))
    ))
    (if (i32.eq (global.get $cr_count) (i32.const 5)) (then
      (global.set $cr_5_0 (i64.or (i64.extend_i32_u (global.get $cr_sequence)) (i64.shl (i64.extend_i32_u (global.get $cr_epoch)) (i64.const 32))))
      (global.set $cr_5_1 (i64.or (i64.extend_i32_u (global.get $cr_instance)) (i64.shl (i64.extend_i32_u (global.get $current_thread_id)) (i64.const 32))))
      (global.set $cr_5_2 (i64.or (i64.extend_i32_u (local.get $kind)) (i64.shl (i64.extend_i32_u (local.get $source)) (i64.const 32))))
      (global.set $cr_5_3 (i64.or (i64.extend_i32_u (local.get $target)) (i64.shl (i64.extend_i32_u (local.get $pre)) (i64.const 32))))
      (global.set $cr_5_4 (i64.or (i64.extend_i32_u (local.get $post)) (i64.shl (i64.extend_i32_u (i32.load offset=0 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_5_5 (i64.or (i64.extend_i32_u (i32.load offset=4 (global.get $reg_base))) (i64.shl (i64.extend_i32_u (i32.load offset=8 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_5_6 (i64.or (i64.extend_i32_u (i32.load offset=12 (global.get $reg_base))) (i64.shl (i64.extend_i32_u (i32.load offset=20 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_5_7 (i64.or (i64.extend_i32_u (i32.load offset=24 (global.get $reg_base))) (i64.shl (i64.extend_i32_u (i32.load offset=28 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_5_8 (i64.or (i64.extend_i32_u (local.get $n)) (i64.shl (i64.extend_i32_u (local.get $d)) (i64.const 32))))
      (global.set $cr_5_9 (i64.or (i64.extend_i32_u (global.get $cr_lost)) (i64.shl (i64.extend_i32_u (global.get $cr_invalid)) (i64.const 32))))
    ))
    (if (i32.eq (global.get $cr_count) (i32.const 6)) (then
      (global.set $cr_6_0 (i64.or (i64.extend_i32_u (global.get $cr_sequence)) (i64.shl (i64.extend_i32_u (global.get $cr_epoch)) (i64.const 32))))
      (global.set $cr_6_1 (i64.or (i64.extend_i32_u (global.get $cr_instance)) (i64.shl (i64.extend_i32_u (global.get $current_thread_id)) (i64.const 32))))
      (global.set $cr_6_2 (i64.or (i64.extend_i32_u (local.get $kind)) (i64.shl (i64.extend_i32_u (local.get $source)) (i64.const 32))))
      (global.set $cr_6_3 (i64.or (i64.extend_i32_u (local.get $target)) (i64.shl (i64.extend_i32_u (local.get $pre)) (i64.const 32))))
      (global.set $cr_6_4 (i64.or (i64.extend_i32_u (local.get $post)) (i64.shl (i64.extend_i32_u (i32.load offset=0 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_6_5 (i64.or (i64.extend_i32_u (i32.load offset=4 (global.get $reg_base))) (i64.shl (i64.extend_i32_u (i32.load offset=8 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_6_6 (i64.or (i64.extend_i32_u (i32.load offset=12 (global.get $reg_base))) (i64.shl (i64.extend_i32_u (i32.load offset=20 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_6_7 (i64.or (i64.extend_i32_u (i32.load offset=24 (global.get $reg_base))) (i64.shl (i64.extend_i32_u (i32.load offset=28 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_6_8 (i64.or (i64.extend_i32_u (local.get $n)) (i64.shl (i64.extend_i32_u (local.get $d)) (i64.const 32))))
      (global.set $cr_6_9 (i64.or (i64.extend_i32_u (global.get $cr_lost)) (i64.shl (i64.extend_i32_u (global.get $cr_invalid)) (i64.const 32))))
    ))
    (if (i32.eq (global.get $cr_count) (i32.const 7)) (then
      (global.set $cr_7_0 (i64.or (i64.extend_i32_u (global.get $cr_sequence)) (i64.shl (i64.extend_i32_u (global.get $cr_epoch)) (i64.const 32))))
      (global.set $cr_7_1 (i64.or (i64.extend_i32_u (global.get $cr_instance)) (i64.shl (i64.extend_i32_u (global.get $current_thread_id)) (i64.const 32))))
      (global.set $cr_7_2 (i64.or (i64.extend_i32_u (local.get $kind)) (i64.shl (i64.extend_i32_u (local.get $source)) (i64.const 32))))
      (global.set $cr_7_3 (i64.or (i64.extend_i32_u (local.get $target)) (i64.shl (i64.extend_i32_u (local.get $pre)) (i64.const 32))))
      (global.set $cr_7_4 (i64.or (i64.extend_i32_u (local.get $post)) (i64.shl (i64.extend_i32_u (i32.load offset=0 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_7_5 (i64.or (i64.extend_i32_u (i32.load offset=4 (global.get $reg_base))) (i64.shl (i64.extend_i32_u (i32.load offset=8 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_7_6 (i64.or (i64.extend_i32_u (i32.load offset=12 (global.get $reg_base))) (i64.shl (i64.extend_i32_u (i32.load offset=20 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_7_7 (i64.or (i64.extend_i32_u (i32.load offset=24 (global.get $reg_base))) (i64.shl (i64.extend_i32_u (i32.load offset=28 (global.get $reg_base))) (i64.const 32))))
      (global.set $cr_7_8 (i64.or (i64.extend_i32_u (local.get $n)) (i64.shl (i64.extend_i32_u (local.get $d)) (i64.const 32))))
      (global.set $cr_7_9 (i64.or (i64.extend_i32_u (global.get $cr_lost)) (i64.shl (i64.extend_i32_u (global.get $cr_invalid)) (i64.const 32))))
    ))
    (global.set $cr_count (i32.add (global.get $cr_count) (i32.const 1))))

  (func $th_ret_guard16
    (if (global.get $code16)
      (then
        (call $host_log_i32 (i32.const 0xCA165E30))  ;; 32-bit RET in a 16-bit task
        (call $host_log_i32 (global.get $eip))
        (call $host_log_i32 (global.get $dbg_prev2_eip))
        (unreachable))))

  (func $th_ret (param $op i32)
    (local $cr_source i32)
    (local $ret i32) (local $esp i32)
    (local $nt_cursor i32)
    (local.set $nt_cursor (i32.sub (global.get $ip) (i32.const 8)))
    (local.set $cr_source (global.get $eip))
    (call $th_ret_guard16)
    (local.set $esp (i32.load offset=16 (global.get $reg_base)))
    (local.set $ret (call $gl32 (local.get $esp)))
    ;; The observers below are off outside their own tests and tools; test
    ;; each one's enable here so a plain RET does not pay four calls
    ;; (perf micro call_ret).
    (if (global.get $thread_return_slot)
      (then (call $thread_return_record (local.get $ret) (local.get $esp)
        (i32.add (local.get $esp) (i32.const 4)))))
    (if (global.get $null_transfer_on)
      (then (call $null_transfer_record (i32.const 2) (local.get $ret)
        (i32.add (local.get $esp) (i32.const 4)) (local.get $esp) (local.get $ret)
        (i32.const 0) (i32.const 0))))
    (if (global.get $nt_on) (then (call $null_terminal_record (i32.const 2) (local.get $ret) (local.get $esp) (i32.add (local.get $esp) (i32.const 4)) (local.get $nt_cursor))))
    (global.set $eip (local.get $ret))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (if (i32.or (global.get $dc_on) (i32.or (global.get $cr_on) (global.get $lf2_normal_on)))
      (then (call $committed_return_record (i32.const 1) (local.get $cr_source) (local.get $ret) (local.get $esp))))
    (if (i32.or (global.get $nsm_depth) (i32.or (global.get $dao_status) (global.get $pending_armed)))
      (then (call $pending_pop (local.get $ret) (local.get $esp))))
    (if (global.get $cs_enabled) (then (call $cs_pop)))
    (if (global.get $callback_feed_enabled) (then (call $callback_feed_ret (local.get $ret))))
    (return_call $branch_end))
  (func $th_ret_imm (param $op i32)
    (local $cr_source i32)
    (local $ret i32) (local $esp i32)
    (local $nt_cursor i32)
    (local.set $nt_cursor (i32.sub (global.get $ip) (i32.const 8)))
    (local.set $cr_source (global.get $eip))
    (call $th_ret_guard16)
    (local.set $esp (i32.load offset=16 (global.get $reg_base)))
    (local.set $ret (call $gl32 (local.get $esp)))
    (call $thread_return_record (local.get $ret) (local.get $esp)
      (i32.add (local.get $esp) (i32.add (i32.const 4) (local.get $op))))
    (call $null_transfer_record (i32.const 3) (local.get $ret)
      (i32.add (local.get $esp) (i32.add (i32.const 4) (local.get $op)))
      (local.get $esp) (local.get $ret) (i32.const 0) (i32.const 0))
    (if (global.get $nt_on) (then (call $null_terminal_record (i32.const 3) (local.get $ret) (local.get $esp) (i32.add (local.get $esp) (i32.add (i32.const 4) (local.get $op))) (local.get $nt_cursor))))
    (global.set $eip (local.get $ret))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.add (i32.const 4) (local.get $op))))
    (call $committed_return_record (i32.const 2) (local.get $cr_source) (local.get $ret) (local.get $esp))
    (if (i32.or (global.get $nsm_depth) (i32.or (global.get $dao_status) (global.get $pending_armed)))
      (then (call $pending_pop (local.get $ret) (local.get $esp))))
    (call $cs_pop)
    (if (global.get $callback_feed_enabled) (then (call $callback_feed_ret (local.get $ret))))
    (return_call $branch_end))

  ;; --- Stack runs (07-decoder.wat $try_emit_stack_run) ---
  ;; Back-to-back PUSH r32 / PUSH imm (with a prologue's `mov ebp,esp` allowed
  ;; among them) or back-to-back POP r32, as ONE threaded op, optionally with
  ;; the CALL rel32 / RET that ends them. Exact: the same bytes land at the same
  ;; addresses with the same final ESP/EBP and registers. What it saves is the
  ;; dispatch per instruction and, when every slot is in one page of the direct
  ;; window, the per-slot $g2w + code-page test: one translation, one
  ;; $invalidate_code_write over the whole range, then plain stores.
  ;;
  ;; Operand: bits 0-3 the item count n (1..6), item k's code at bits 4+4k,
  ;; bits 28-31 the number of those items that move ESP. Codes: 0-7 PUSH/POP
  ;; that register, 8 PUSH imm32 (the value is the next thread word, in item
  ;; order), 9 `mov ebp,esp` (push runs only). POP ESP never joins a run.
  ;;
  ;; Anything outside that fast case -- a range crossing a page, a stack in a
  ;; sparse VirtualAlloc mapping -- runs the ordinary per-slot sequence, ESP
  ;; written before each store exactly as $th_push_r does, so a fault raised by
  ;; slot k (--fault-null=raise) sees the architectural state after k-1 pushes
  ;; and the run stops there as the dispatcher would have.
  (global $sr_fast (mut i32) (i32.const 0))
  (global $sr_delta (mut i32) (i32.const 0))
  (func $stack_run_setup (param $lo i32) (param $bytes i32)
    (local $wa i32)
    (local.set $wa (i32.add (i32.sub (local.get $lo) (global.get $image_base)) (global.get $GUEST_BASE)))
    (global.set $sr_delta (i32.sub (local.get $wa) (local.get $lo)))
    (global.set $sr_fast
      (i32.and
        ;; The second test only bites with an oversized image's page-backed
        ;; tail: the stack sits above that hole and stays fast.
        (i32.and (i32.lt_u (local.get $wa) (i32.sub (region.end $DIRECT_WINDOW) (i32.const 64)))
          (i32.or (i32.lt_u (local.get $wa) (i32.sub (global.get $g2w_direct_end) (i32.const 64)))
                  (i32.ge_u (local.get $wa) (global.get $g2w_hole_end))))
        (i32.le_u (i32.add (i32.and (local.get $lo) (i32.const 0xFFF)) (local.get $bytes))
                  (i32.const 4096)))))
  ;; A slow-path slot raised a fault: the block is abandoned (see $g2w_miss).
  (func $stack_run_faulted (result i32)
    (i32.and (i32.ne (global.get $eip_redirected) (i32.const 0))
             (i32.le_s (global.get $steps) (i32.const 0))))
  ;; Runs the push items; $extra more slots below them belong to the caller
  ;; (the CALL's return address) and are covered by the same range test.
  ;; Returns 1 when a fault abandoned the block.
  (func $stack_run_push (param $op i32) (param $extra i32) (result i32)
    (local $n i32) (local $k i32) (local $code i32) (local $cur i32)
    (local $lo i32) (local $bytes i32) (local $v i32)
    (local.set $n (i32.and (local.get $op) (i32.const 15)))
    (local.set $cur (i32.load offset=16 (global.get $reg_base)))
    (local.set $bytes
      (i32.shl (i32.add (i32.shr_u (local.get $op) (i32.const 28)) (local.get $extra)) (i32.const 2)))
    (local.set $lo (i32.sub (local.get $cur) (local.get $bytes)))
    (call $stack_run_setup (local.get $lo) (local.get $bytes))
    (if (global.get $sr_fast)
      (then (call $invalidate_code_write (local.get $lo) (local.get $bytes))))
    (block $done (loop $items
      (br_if $done (i32.ge_u (local.get $k) (local.get $n)))
      (local.set $code
        (i32.and (i32.shr_u (local.get $op) (i32.add (i32.const 4) (i32.shl (local.get $k) (i32.const 2))))
                 (i32.const 15)))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (if (i32.eq (local.get $code) (i32.const 9))
        (then
          (i32.store offset=20 (global.get $reg_base) (local.get $cur))
          (br $items)))
      (local.set $v
        (if (result i32) (i32.eq (local.get $code) (i32.const 8))
          (then (read-thread-word))
          (else (if (result i32) (i32.eq (local.get $code) (i32.const 4))
            ;; PUSH ESP pushes ESP as it was before this push.
            (then (local.get $cur))
            (else (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $code) (i32.const 2)))))))))
      (local.set $cur (i32.sub (local.get $cur) (i32.const 4)))
      (if (global.get $sr_fast)
        (then (i32.store (i32.add (local.get $cur) (global.get $sr_delta)) (local.get $v)))
        (else
          (i32.store offset=16 (global.get $reg_base) (local.get $cur))
          (call $gs32 (local.get $cur) (local.get $v))
          (if (call $stack_run_faulted) (then (return (i32.const 1))))))
      (br $items)))
    (i32.store offset=16 (global.get $reg_base) (local.get $cur))
    (i32.const 0))
  ;; Runs the pop items; $extra more slots above them (a RET's return
  ;; address) are covered by the range test. Returns 1 on a fault.
  (func $stack_run_pop (param $op i32) (param $extra i32) (result i32)
    (local $n i32) (local $k i32) (local $code i32) (local $cur i32)
    (local $bytes i32) (local $v i32)
    (local.set $n (i32.and (local.get $op) (i32.const 15)))
    (local.set $cur (i32.load offset=16 (global.get $reg_base)))
    (local.set $bytes (i32.shl (i32.add (local.get $n) (local.get $extra)) (i32.const 2)))
    (call $stack_run_setup (local.get $cur) (local.get $bytes))
    (block $done (loop $items
      (br_if $done (i32.ge_u (local.get $k) (local.get $n)))
      (local.set $code
        (i32.and (i32.shr_u (local.get $op) (i32.add (i32.const 4) (i32.shl (local.get $k) (i32.const 2))))
                 (i32.const 7)))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (if (global.get $sr_fast)
        (then
          (local.set $v (i32.load (i32.add (local.get $cur) (global.get $sr_delta))))
          (local.set $cur (i32.add (local.get $cur) (i32.const 4))))
        (else
          (local.set $v (call $gl32 (local.get $cur)))
          (local.set $cur (i32.add (local.get $cur) (i32.const 4)))
          (i32.store offset=16 (global.get $reg_base) (local.get $cur))))
      (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $code) (i32.const 2))) (local.get $v))
      (if (i32.eqz (global.get $sr_fast))
        (then (if (call $stack_run_faulted) (then (return (i32.const 1))))))
      (br $items)))
    (i32.store offset=16 (global.get $reg_base) (local.get $cur))
    (i32.const 0))
  ;; Keep data-stack runs fused. If any push can touch code, execute only
  ;; the first original PUSH and let the instruction-boundary continuation
  ;; decode the remaining bytes again. Skip the unused immediate words so a
  ;; fallback returns through its normal resume trampoline.
  (func $stack_run_smc_first (param $op i32) (param $extra i32) (param $pc i32) (result i32)
    (local $cur i32) (local $len i32) (local $n i32) (local $k i32)
    (local $code i32) (local $v i32) (local $first i32)
    ;; Without checkpoints nothing would consume the resume PC: run the whole run.
    (if (i32.eqz (global.get $smc_same_block)) (then (return (i32.const 0))))
    (local.set $cur (i32.load offset=16 (global.get $reg_base)))
    (local.set $len
      (i32.shl (i32.add (i32.shr_u (local.get $op) (i32.const 28)) (local.get $extra)) (i32.const 2)))
    (if (i32.eqz (call $store_span_touches_code (i32.sub (local.get $cur) (local.get $len)) (local.get $len)))
      (then (return (i32.const 0))))
    (local.set $first (i32.and (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 15)))
    (local.set $v
      (if (result i32) (i32.eq (local.get $first) (i32.const 4))
        (then (local.get $cur))
        (else (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $first) (i32.const 7)) (i32.const 2)))))))
    (local.set $n (i32.and (local.get $op) (i32.const 15)))
    (loop $immediates
      (local.set $code (i32.and
        (i32.shr_u (local.get $op) (i32.add (i32.const 4) (i32.shl (local.get $k) (i32.const 2))))
        (i32.const 15)))
      (if (i32.eq (local.get $code) (i32.const 8))
        (then
          (if (i32.eqz (local.get $k))
            (then (local.set $v (read-thread-word)))
            (else (drop (read-thread-word))))))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br_if $immediates (i32.lt_u (local.get $k) (local.get $n))))
    (local.set $cur (i32.sub (local.get $cur) (i32.const 4)))
    (i32.store offset=16 (global.get $reg_base) (local.get $cur))
    (call $gs32 (local.get $cur) (local.get $v))
    (if (call $stack_run_faulted) (then (return (i32.const 2))))
    (global.set $store_fused_resume_pc (local.get $pc))
    (i32.const 1))

  ;; PUSH run payload starts with its first original successor PC, followed
  ;; by the immediate words consumed by the existing run body.
  (func $th_push_run (param $op i32)
    (local $nx_fn i32) (local $nx_op i32) (local $first_pc i32) (local $smc i32)
    (local.set $first_pc (read-thread-word))
    (local.set $smc (call $stack_run_smc_first (local.get $op) (i32.const 0) (local.get $first_pc)))
    (if (i32.eq (local.get $smc) (i32.const 2)) (then (return)))
    (if (local.get $smc) (then (dispatch-next)))
    (if (call $stack_run_push (local.get $op) (i32.const 0)) (then (return)))
    (dispatch-next))
  (func $th_pop_run (param $op i32)
    (local $nx_fn i32) (local $nx_op i32)
    (if (call $stack_run_pop (local.get $op) (i32.const 0)) (then (return)))
    (dispatch-next))
  ;; ... PUSH items, then CALL rel32: next words are the return address and
  ;; the target, after the items' immediates.
  (func $th_push_run_call (param $op i32)
    (local $first_pc i32) (local $smc i32) (local $ret i32) (local $target i32) (local $cur i32)
    (local $nt_cursor i32) (local $nt_pre i32)
    (local.set $nt_cursor (i32.sub (global.get $ip) (i32.const 8)))
    (local.set $nt_pre (i32.load offset=16 (global.get $reg_base)))
    (local.set $first_pc (read-thread-word))
    (local.set $smc (call $stack_run_smc_first (local.get $op) (i32.const 1) (local.get $first_pc)))
    (if (i32.eq (local.get $smc) (i32.const 2)) (then (return)))
    (if (local.get $smc)
      (then
        (global.set $store_fused_resume_pc (i32.const 0))
        (return_call $th_block_retired (local.get $first_pc))))
    (if (call $stack_run_push (local.get $op) (i32.const 1)) (then (return)))
    (local.set $ret (read-thread-word))
    (local.set $target (read-thread-word))
    (local.set $cur (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (i32.store offset=16 (global.get $reg_base) (local.get $cur))
    (if (global.get $sr_fast)
      (then (i32.store (i32.add (local.get $cur) (global.get $sr_delta)) (local.get $ret)))
      (else (call $gs32 (local.get $cur) (local.get $ret))))
    (call $pending_push (local.get $target) (local.get $ret) (local.get $cur))
    (call $cs_push (local.get $ret))
    (if (global.get $nt_on) (then (call $null_terminal_record (i32.const 6) (local.get $target) (i32.add (local.get $cur) (i32.const 4)) (i32.load offset=16 (global.get $reg_base)) (local.get $nt_cursor))))
    (global.set $eip (local.get $target))
    (return_call $branch_end))
  ;; ... POP items, then RET / RET imm16 (the next word, 0 for C3).
  (func $th_pop_run_ret (param $op i32)
    (local $cr_source i32)
    (local $imm i32) (local $cur i32) (local $ret i32)
    (local $nt_cursor i32)
    (local.set $nt_cursor (i32.sub (global.get $ip) (i32.const 8)))
    (local.set $imm (read-thread-word))
    (if (call $stack_run_pop (local.get $op) (i32.const 1)) (then (return)))
    (local.set $cr_source (global.get $eip))
    (call $th_ret_guard16)
    (local.set $cur (i32.load offset=16 (global.get $reg_base)))
    (local.set $ret
      (if (result i32) (global.get $sr_fast)
        (then (i32.load (i32.add (local.get $cur) (global.get $sr_delta))))
        (else (call $gl32 (local.get $cur)))))
    (call $thread_return_record (local.get $ret) (local.get $cur)
      (i32.add (local.get $cur) (i32.add (i32.const 4) (local.get $imm))))
    (call $null_transfer_record (i32.const 4) (local.get $ret)
      (i32.add (local.get $cur) (i32.add (i32.const 4) (local.get $imm)))
      (local.get $cur) (local.get $ret) (i32.const 0) (i32.const 0))
    (if (global.get $nt_on) (then (call $null_terminal_record (i32.const 4) (local.get $ret) (local.get $cur) (i32.add (local.get $cur) (i32.add (i32.const 4) (local.get $imm))) (local.get $nt_cursor))))
    (global.set $eip (local.get $ret))
    (i32.store offset=16 (global.get $reg_base)
      (i32.add (local.get $cur) (i32.add (i32.const 4) (local.get $imm))))
    (call $committed_return_record (i32.const 3) (local.get $cr_source) (local.get $ret) (local.get $cur))
    (if (i32.or (global.get $nsm_depth) (i32.or (global.get $dao_status) (global.get $pending_armed)))
      (then (call $pending_pop (local.get $ret) (local.get $cur))))
    (call $cs_pop)
    (if (global.get $callback_feed_enabled) (then (call $callback_feed_ret (local.get $ret))))
    (return_call $branch_end))
  ;; H43's operand word is emitted as 0 at all three decoder sites and read by
  ;; nothing, so it is the whole 32 bits of chain slot: epoch in the high half,
  ;; signed delta in the low one. After $read_thread_word, $ip stands 12 bytes
  ;; past the op header, so the operand word is at $ip-8.
  ;; docs/block-chaining-design.md.
  (func $th_jmp (param $op i32)
    (local $nt_cursor i32) (local $nt_pre i32)
    (local.set $nt_cursor (i32.sub (global.get $ip) (i32.const 8)))
    (local.set $nt_pre (i32.load offset=16 (global.get $reg_base)))
    (global.set $eip (read-thread-word))
    (if (global.get $nt_on) (then (call $null_terminal_record (i32.const 5) (global.get $eip) (local.get $nt_pre) (local.get $nt_pre) (local.get $nt_cursor))))
    (if (global.get $block_chain_on)
      (then
        (return_call $chain_end
          (i32.sub (global.get $ip) (i32.const 8))
          (local.get $op) (i32.const 0) (i32.const 0))))
    (return_call $branch_end))
  (func $th_jcc (param $op i32)
    (local $fall i32) (local $target i32) (local $taken i32)
    (if (global.get $handler_hist_enabled) (then (call $branch_hist_record_jcc (local.get $op))))
    (local.set $fall (read-thread-word)) (local.set $target (read-thread-word))
    (local.set $taken (call $eval_cc (local.get $op)))
    (if (local.get $taken)
      (then (global.set $eip (local.get $target)))
      (else (global.set $eip (local.get $fall))))
    ;; No $jcc_end here: this handler's operand *is* the condition code, so it
    ;; has no spare bit for the adjacency flag, and $decode_run only ever marks
    ;; the specialised 307..322 forms below.
    (return_call $branch_end))

  ;; The not-taken tail of a conditional branch, once $decode_run has proved the
  ;; fall-through block was compiled immediately behind this one. Operand bit 0
  ;; is that proof, set at decode time; bit 1 is set by the caller when the
  ;; branch was not taken. Both together mean the next op in the stream already
  ;; is the instruction $eip now names, so there is nothing to look up: no page
  ;; index, no directory, no unwind to $run. This is the case section 2.1 of
  ;; docs/page-compile-design.md draws as costing nothing.
  ;;
  ;; $eip is stored anyway, and deliberately. Falling into the next block leaves
  ;; it exactly as stale as being halfway through one block does -- terminators
  ;; are the only writers either way -- but the store is one global write against
  ;; a crash log that would otherwise name the wrong instruction.
  ;;
  ;; The escapes are the same ones $branch_end takes: a debug facility that
  ;; wants to see every block boundary, 16-bit code (which never compiles a page
  ;; and so can never have earned the flag in the first place), and a handler
  ;; that has asked the host for control. The last one matters as much here as
  ;; it does on the desk: falling through a yield request would keep running
  ;; guest code after a blocking API parked itself.
  ;;
  ;; A block is spent from $block_budget, exactly as $branch_end spends one.
  ;; That budget is what bounds how much guest work one host batch does, and a
  ;; chained block is guest work like any other. Letting a run of up to 64
  ;; blocks ride on a single budget unit would make a batch mean something
  ;; different here than it does at the fork point -- which costs the host its
  ;; ability to bound a batch, and makes any batch-count-for-batch-count
  ;; comparison against the fork point measure unequal amounts of work.
  ;; When the budget runs out the return unwinds to $run with $eip already
  ;; naming the fall-through block, so the next batch simply looks it up.
  ;; $opaddr is the address of this terminator's own operand word in whatever
  ;; stream it is running from -- $ip-12, because both raw words have been read
  ;; by the time a specialised Jcc gets here. Block chaining writes its resolved
  ;; target into bits 31..2 of that word and leaves bits 1..0 alone, which is
  ;; why the two tests below are unchanged. docs/block-chaining-design.md.
  ;;
  ;; Every specialised Jcc ends in (jcc-finish), which expands the common case
  ;; of the code below AND of $branch_end_at's fast path inline, so each of the
  ;; sixteen handlers owns its own successor dispatch site instead of all of
  ;; them funnelling through the one `return_call_indirect` in $branch_end_at.
  ;; That is the (dispatch-next) replication argument again, applied to the
  ;; site that sees the most distinct successors: after a `jz` the next block
  ;; is far more predictable than after "some branch, somewhere". Anything
  ;; unusual -- a guard up, no budget, a resolve miss, chaining or the desk
  ;; diagnostics armed -- falls back to $jcc_end, which is unchanged and still
  ;; the only place those cases are handled. Measured 2026-09-21 on the quiet
  ;; x86_64 box: StarCraft gameplay CPU -2.66% (null band 1.45%), and +9.7% on
  ;; bench-loops' sc_ladder (SimCity 2000's city-tick bounds ladder).
  (defmacro (jcc-finish)
    (if (i32.eq (i32.and (local.get $op) (i32.const 3)) (i32.const 3))
      (then
        (if (i32.eqz (i32.or (global.get $dbg_any)
             (i32.or (global.get $code16)
             (i32.or (global.get $yield_flag) (global.get $yield_reason)))))
          (then
            (if (i32.gt_s (global.get $block_budget) (i32.const 0))
              (then
                (global.set $block_budget
                  (i32.sub (global.get $block_budget) (i32.const 1)))
                (global.set $steps (i32.sub (global.get $steps) (i32.const 1)))
                (global.set $page_ft (i32.add (global.get $page_ft) (i32.const 1)))
                (dispatch-next))))))
      (else
        (if (i32.eqz (i32.or (global.get $be_gate_on) (global.get $block_chain_on)))
          (then
            (if (i32.eq (i32.and (local.get $op) (i32.const 3)) (i32.const 2))
              (then (global.set $page_ft_missed
                      (i32.add (global.get $page_ft_missed) (i32.const 1)))
                    (local.set $op (i32.and (local.get $op) (i32.const -4)))))
            (if (i32.eqz (i32.or (i32.or (global.get $dbg_chain_guard)
                               (i32.eq (global.get $eip) (global.get $bp_addr)))
                (i32.or (global.get $code16)
                (i32.or (global.get $yield_flag) (global.get $yield_reason)))))
              (then
                (if (i32.gt_s (global.get $block_budget) (i32.const 0))
                  (then
                    (if (i32.eqz (i32.or (i32.eq (global.get $eip) (global.get $sbh_eip_a))
                                         (i32.eq (global.get $eip) (global.get $sbh_eip_b))))
                      (then
                        (local.set $nx_t (call $page_resolve (global.get $eip)))
                        ;; Under $uop_fast only a no-bump target (bit 0) may
                        ;; skip $branch_end_at, which owns the hot bump.
                        (if (i32.and (i32.ne (local.get $nx_t) (i32.const 0))
                              (i32.or (i32.and (local.get $nx_t) (i32.const 1))
                                      (i32.eqz (global.get $uop_fast))))
                          (then
                            (global.set $bx_hot_skips (i32.add (global.get $bx_hot_skips)
                              (i32.and (local.get $nx_t) (i32.const 1))))
                            (local.set $nx_t (i32.and (local.get $nx_t) (i32.const -2)))
                            (global.set $block_budget (i32.sub (global.get $block_budget) (i32.const 1)))
                            (global.set $steps (i32.sub (global.get $steps) (i32.const 1)))
                            (global.set $page_fast (i32.add (global.get $page_fast) (i32.const 1)))
                            (global.set $dbg_prev2_eip (global.get $dbg_prev_eip))
                            (global.set $dbg_prev_eip (global.get $eip))
                            (global.set $ip (local.get $nx_t))
                            (dispatch-next)))))))))))))
    (return_call $jcc_end (local.get $op) (i32.sub (global.get $ip) (i32.const 12))))
  (func $jcc_end (param $op i32) (param $opaddr i32)
    (local $nx_fn i32) (local $nx_op i32)
    ;; Headroom counter for the address-ordered page emit that is NOT built
    ;; (docs/page-compile-design.md sections 2.1/3). Bit 1 says this Jcc fell
    ;; through; bit 0 says the fall-through block is the very next thing in the
    ;; chunk. Exactly 2 means "fell through, but its successor lives somewhere
    ;; else in the chunk" -- the branches a defragmentation pass would convert
    ;; into free ones. Counting them says how big that prize is before anyone
    ;; writes the compactor.
    (if (i32.eq (i32.and (local.get $op) (i32.const 3)) (i32.const 2))
      (then (global.set $page_ft_missed
              (i32.add (global.get $page_ft_missed) (i32.const 1)))))
    (if (i32.eq (i32.and (local.get $op) (i32.const 3)) (i32.const 3))
      (then
        (if (i32.eqz (i32.or (global.get $dbg_any)
             (i32.or (global.get $code16)
             (i32.or (global.get $yield_flag) (global.get $yield_reason)))))
          (then
            (if (i32.gt_s (global.get $block_budget) (i32.const 0))
              (then
                (global.set $block_budget
                  (i32.sub (global.get $block_budget) (i32.const 1)))
                (global.set $steps (i32.sub (global.get $steps) (i32.const 1)))
                (global.set $page_ft (i32.add (global.get $page_ft) (i32.const 1)))
                (dispatch-next)))
            (return)))))
    ;; Bit 1 is set by the caller when the branch was NOT taken, so it is also
    ;; the edge tag the chain slot carries: reaching here with it set means the
    ;; fall-through block was not adjacent and this edge is going to the desk
    ;; exactly like a taken one. Both are chainable, and the slot follows
    ;; whichever last missed. docs/block-chaining-design.md.
    (if (global.get $block_chain_on)
      (then
        (return_call $chain_end (local.get $opaddr)
          (i32.shr_u (local.get $op) (i32.const 2)) (i32.const 2)
          (i32.shr_u (i32.and (local.get $op) (i32.const 2)) (i32.const 1)))))
    (return_call $branch_end))
  (func $th_jcc_o (param $op i32)
    (local $fall i32) (local $target i32) (local $nx_fn i32) (local $nx_op i32) (local $nx_t i32)
    (if (global.get $handler_hist_enabled) (then (call $branch_hist_record_jcc (i32.const 0))))
    (local.set $fall (read-thread-word)) (local.set $target (read-thread-word))
    (if (call $get_of)
      (then (global.set $eip (local.get $target)))
      (else (global.set $eip (local.get $fall))
            (local.set $op (i32.or (local.get $op) (i32.const 2)))))
    (jcc-finish))
  (func $th_jcc_no (param $op i32)
    (local $fall i32) (local $target i32) (local $nx_fn i32) (local $nx_op i32) (local $nx_t i32)
    (if (global.get $handler_hist_enabled) (then (call $branch_hist_record_jcc (i32.const 1))))
    (local.set $fall (read-thread-word)) (local.set $target (read-thread-word))
    (if (i32.eqz (call $get_of))
      (then (global.set $eip (local.get $target)))
      (else (global.set $eip (local.get $fall))
            (local.set $op (i32.or (local.get $op) (i32.const 2)))))
    (jcc-finish))
  (func $th_jcc_b (param $op i32)
    (local $fall i32) (local $target i32) (local $nx_fn i32) (local $nx_op i32) (local $nx_t i32)
    (if (global.get $handler_hist_enabled) (then (call $branch_hist_record_jcc (i32.const 2))))
    (local.set $fall (read-thread-word)) (local.set $target (read-thread-word))
    (if (call $get_cf)
      (then (global.set $eip (local.get $target)))
      (else (global.set $eip (local.get $fall))
            (local.set $op (i32.or (local.get $op) (i32.const 2)))))
    (jcc-finish))
  (func $th_jcc_ae (param $op i32)
    (local $fall i32) (local $target i32) (local $nx_fn i32) (local $nx_op i32) (local $nx_t i32)
    (if (global.get $handler_hist_enabled) (then (call $branch_hist_record_jcc (i32.const 3))))
    (local.set $fall (read-thread-word)) (local.set $target (read-thread-word))
    (if (i32.eqz (call $get_cf))
      (then (global.set $eip (local.get $target)))
      (else (global.set $eip (local.get $fall))
            (local.set $op (i32.or (local.get $op) (i32.const 2)))))
    (jcc-finish))
  (func $th_jcc_z (param $op i32)
    (local $fall i32) (local $target i32) (local $nx_fn i32) (local $nx_op i32) (local $nx_t i32)
    (if (global.get $handler_hist_enabled) (then (call $branch_hist_record_jcc (i32.const 4))))
    (local.set $fall (read-thread-word)) (local.set $target (read-thread-word))
    (if (call $get_zf)
      (then (global.set $eip (local.get $target)))
      (else (global.set $eip (local.get $fall))
            (local.set $op (i32.or (local.get $op) (i32.const 2)))))
    (jcc-finish))
  (func $th_jcc_nz (param $op i32)
    (local $fall i32) (local $target i32) (local $nx_fn i32) (local $nx_op i32) (local $nx_t i32)
    (if (global.get $handler_hist_enabled) (then (call $branch_hist_record_jcc (i32.const 5))))
    (local.set $fall (read-thread-word)) (local.set $target (read-thread-word))
    (if (i32.eqz (call $get_zf))
      (then (global.set $eip (local.get $target)))
      (else (global.set $eip (local.get $fall))
            (local.set $op (i32.or (local.get $op) (i32.const 2)))))
    (jcc-finish))
  (func $th_jcc_be (param $op i32)
    (local $fall i32) (local $target i32) (local $nx_fn i32) (local $nx_op i32) (local $nx_t i32)
    (if (global.get $handler_hist_enabled) (then (call $branch_hist_record_jcc (i32.const 6))))
    (local.set $fall (read-thread-word)) (local.set $target (read-thread-word))
    (if (i32.or (call $get_cf) (call $get_zf))
      (then (global.set $eip (local.get $target)))
      (else (global.set $eip (local.get $fall))
            (local.set $op (i32.or (local.get $op) (i32.const 2)))))
    (jcc-finish))
  (func $th_jcc_a (param $op i32)
    (local $fall i32) (local $target i32) (local $nx_fn i32) (local $nx_op i32) (local $nx_t i32)
    (if (global.get $handler_hist_enabled) (then (call $branch_hist_record_jcc (i32.const 7))))
    (local.set $fall (read-thread-word)) (local.set $target (read-thread-word))
    (if (i32.and (i32.eqz (call $get_cf)) (i32.eqz (call $get_zf)))
      (then (global.set $eip (local.get $target)))
      (else (global.set $eip (local.get $fall))
            (local.set $op (i32.or (local.get $op) (i32.const 2)))))
    (jcc-finish))
  (func $th_jcc_s (param $op i32)
    (local $fall i32) (local $target i32) (local $nx_fn i32) (local $nx_op i32) (local $nx_t i32)
    (if (global.get $handler_hist_enabled) (then (call $branch_hist_record_jcc (i32.const 8))))
    (local.set $fall (read-thread-word)) (local.set $target (read-thread-word))
    (if (call $get_sf)
      (then (global.set $eip (local.get $target)))
      (else (global.set $eip (local.get $fall))
            (local.set $op (i32.or (local.get $op) (i32.const 2)))))
    (jcc-finish))
  (func $th_jcc_ns (param $op i32)
    (local $fall i32) (local $target i32) (local $nx_fn i32) (local $nx_op i32) (local $nx_t i32)
    (if (global.get $handler_hist_enabled) (then (call $branch_hist_record_jcc (i32.const 9))))
    (local.set $fall (read-thread-word)) (local.set $target (read-thread-word))
    (if (i32.eqz (call $get_sf))
      (then (global.set $eip (local.get $target)))
      (else (global.set $eip (local.get $fall))
            (local.set $op (i32.or (local.get $op) (i32.const 2)))))
    (jcc-finish))
  (func $th_jcc_p (param $op i32)
    (local $fall i32) (local $target i32) (local $nx_fn i32) (local $nx_op i32) (local $nx_t i32)
    (if (global.get $handler_hist_enabled) (then (call $branch_hist_record_jcc (i32.const 10))))
    (local.set $fall (read-thread-word)) (local.set $target (read-thread-word))
    (if (call $get_pf)
      (then (global.set $eip (local.get $target)))
      (else (global.set $eip (local.get $fall))
            (local.set $op (i32.or (local.get $op) (i32.const 2)))))
    (jcc-finish))
  (func $th_jcc_np (param $op i32)
    (local $fall i32) (local $target i32) (local $nx_fn i32) (local $nx_op i32) (local $nx_t i32)
    (if (global.get $handler_hist_enabled) (then (call $branch_hist_record_jcc (i32.const 11))))
    (local.set $fall (read-thread-word)) (local.set $target (read-thread-word))
    (if (i32.eqz (call $get_pf))
      (then (global.set $eip (local.get $target)))
      (else (global.set $eip (local.get $fall))
            (local.set $op (i32.or (local.get $op) (i32.const 2)))))
    (jcc-finish))
  (func $th_jcc_l (param $op i32)
    (local $fall i32) (local $target i32) (local $nx_fn i32) (local $nx_op i32) (local $nx_t i32)
    (if (global.get $handler_hist_enabled) (then (call $branch_hist_record_jcc (i32.const 12))))
    (local.set $fall (read-thread-word)) (local.set $target (read-thread-word))
    (if (i32.ne (call $get_sf) (call $get_of))
      (then (global.set $eip (local.get $target)))
      (else (global.set $eip (local.get $fall))
            (local.set $op (i32.or (local.get $op) (i32.const 2)))))
    (jcc-finish))
  (func $th_jcc_ge (param $op i32)
    (local $fall i32) (local $target i32) (local $nx_fn i32) (local $nx_op i32) (local $nx_t i32)
    (if (global.get $handler_hist_enabled) (then (call $branch_hist_record_jcc (i32.const 13))))
    (local.set $fall (read-thread-word)) (local.set $target (read-thread-word))
    (if (i32.eq (call $get_sf) (call $get_of))
      (then (global.set $eip (local.get $target)))
      (else (global.set $eip (local.get $fall))
            (local.set $op (i32.or (local.get $op) (i32.const 2)))))
    (jcc-finish))
  (func $th_jcc_le (param $op i32)
    (local $fall i32) (local $target i32) (local $nx_fn i32) (local $nx_op i32) (local $nx_t i32)
    (if (global.get $handler_hist_enabled) (then (call $branch_hist_record_jcc (i32.const 14))))
    (local.set $fall (read-thread-word)) (local.set $target (read-thread-word))
    (if (i32.or (call $get_zf) (i32.ne (call $get_sf) (call $get_of)))
      (then (global.set $eip (local.get $target)))
      (else (global.set $eip (local.get $fall))
            (local.set $op (i32.or (local.get $op) (i32.const 2)))))
    (jcc-finish))
  (func $th_jcc_g (param $op i32)
    (local $fall i32) (local $target i32) (local $nx_fn i32) (local $nx_op i32) (local $nx_t i32)
    (if (global.get $handler_hist_enabled) (then (call $branch_hist_record_jcc (i32.const 15))))
    (local.set $fall (read-thread-word)) (local.set $target (read-thread-word))
    (if (i32.and (i32.eqz (call $get_zf)) (i32.eq (call $get_sf) (call $get_of)))
      (then (global.set $eip (local.get $target)))
      (else (global.set $eip (local.get $fall))
            (local.set $op (i32.or (local.get $op) (i32.const 2)))))
    (jcc-finish))
  ;; --branch-clock: a block of the guest clock is one executed x86 branch.
  ;; A $th_block_end is a CUT, not a branch -- a page seam, the 256-insn cap,
  ;; or a split at an address that happens to be a known entry already -- so
  ;; where cuts fall depends on decode history, and so does a clock that
  ;; charges them: anything that re-decodes (a tier installing an entry op,
  ;; a retirement) shifts every later timer. Off by default (the historical
  ;; clock); an A/B that re-decodes turns it on in both arms.
  (global $branch_clock (mut i32) (i32.const 0))
  (func (export "set_branch_clock") (param $on i32)
    (global.set $branch_clock (i32.ne (local.get $on) (i32.const 0))))
  (func (export "get_branch_clock") (result i32) (global.get $branch_clock))
  ;; A loop fold under the branch clock. Unfolded, a self-loop's k-th trip is
  ;; one block entry, and a taken back-edge with no budget left stops the batch
  ;; at the loop head. A fold is ONE entry and returns to the run loop, so it
  ;; must charge the other trips itself and stop where the unfolded loop would.
  ;; $bc_fold_cap bounds a chunk to the trips the budget still pays for, given
  ;; $done already run in this call (the first was paid by the entry);
  ;; $bc_fold_charge then charges `iters - 1`. Both are inert off the clock.
  (func $bc_fold_cap (param $chunk i32) (param $done i32) (result i32)
    (local $room i32)
    (if (i32.eqz (global.get $branch_clock)) (then (return (local.get $chunk))))
    (local.set $room
      (i32.sub (i32.add (select (global.get $block_budget) (i32.const 0)
                          (i32.gt_s (global.get $block_budget) (i32.const 0)))
                        (i32.const 1))
               (local.get $done)))
    (select (local.get $room) (local.get $chunk)
      (i32.lt_u (local.get $room) (local.get $chunk))))
  (func $bc_fold_charge (param $iters i32)
    (if (i32.and (global.get $branch_clock) (i32.gt_s (local.get $iters) (i32.const 1)))
      (then (global.set $block_budget
              (i32.sub (global.get $block_budget)
                       (i32.sub (local.get $iters) (i32.const 1)))))))
  (func $th_block_end (param $op i32)
    (global.set $eip (local.get $op))
    (global.set $block_budget (i32.add (global.get $block_budget) (global.get $branch_clock)))
    (return_call $branch_end))
  ;; What $page_retire_at writes over a retired block's header. Only a
  ;; transfer that has ALREADY paid for its block lands here -- the not-taken
  ;; side of an adjacent Jcc (jcc-finish charges, then falls into the chunk)
  ;; or a stale chain delta -- so the block $branch_end spends is given back
  ;; first. Without it every such fall-through cost two blocks for as long as
  ;; the Jcc stayed pointed at the retired copy, and the guest clock (batches
  ;; of blocks) depended on retirement history.
  (func $th_block_retired (param $op i32)
    (global.set $eip (local.get $op))
    (global.set $block_budget (i32.add (global.get $block_budget) (i32.const 1)))
    (return_call $branch_end))
  (func $th_loop (param $op i32)
    ;; operand: low bits 0-1 = cc (0=LOOP, 1=LOOPE, 2=LOOPNE)
    ;;         bit 4 (0x10) = addr-size override (0x67 prefix): use CX (16-bit) instead of ECX
    (local $target i32) (local $fall i32) (local $take i32) (local $cc i32) (local $cx i32)
    (local.set $target (read-thread-word)) (local.set $fall (read-thread-word))
    (local.set $cc (i32.and (local.get $op) (i32.const 0x3)))
    (if (i32.and (local.get $op) (i32.const 0x10))
      (then
        ;; addr16: decrement CX (low 16 of ECX), preserve high 16, test CX != 0
        (local.set $cx (i32.and (i32.sub (i32.and (i32.load offset=4 (global.get $reg_base)) (i32.const 0xFFFF)) (i32.const 1)) (i32.const 0xFFFF)))
        (i32.store16 offset=4 (global.get $reg_base) (local.get $cx))
        (local.set $take (i32.ne (local.get $cx) (i32.const 0))))
      (else
        (i32.store offset=4 (global.get $reg_base) (i32.sub (i32.load offset=4 (global.get $reg_base)) (i32.const 1)))
        (local.set $take (i32.ne (i32.load offset=4 (global.get $reg_base)) (i32.const 0)))))
    (if (i32.eq (local.get $cc) (i32.const 1)) ;; LOOPE
      (then (local.set $take (i32.and (local.get $take) (call $get_zf)))))
    (if (i32.eq (local.get $cc) (i32.const 2)) ;; LOOPNE
      (then (local.set $take (i32.and (local.get $take) (i32.eqz (call $get_zf))))))
    (if (local.get $take)
      (then (global.set $eip (local.get $target)))
      (else (global.set $eip (local.get $fall))))
    ;; Not $jcc_end: LOOP's operand carries its own cc in bits 0-1, so it has no
    ;; spare bit for the adjacency flag. $decode_run only marks 307..322.
    (return_call $branch_end))

  ;; 216: JECXZ / JCXZ — jump if ECX==0 (or CX==0 with 0x67 prefix; op bit 0)
  (func $th_jecxz (param $op i32)
    (local $target i32) (local $fall i32) (local $zero i32)
    (local.set $target (read-thread-word)) (local.set $fall (read-thread-word))
    (if (i32.and (local.get $op) (i32.const 1))
      (then (local.set $zero (i32.eqz (i32.and (i32.load offset=4 (global.get $reg_base)) (i32.const 0xFFFF)))))
      (else (local.set $zero (i32.eqz (i32.load offset=4 (global.get $reg_base))))))
    (if (local.get $zero)
      (then (global.set $eip (local.get $target)))
      (else (global.set $eip (local.get $fall))))
    ;; Not $jcc_end: bit 0 of JECXZ's operand is the address-size override.
    (return_call $branch_end))

  ;; --- ALU memory ---
  ;; 47: [addr] OP= reg  (operand=alu_op<<4|reg, addr in next word)
  (func $th_alu_m32_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $alu i32) (local $reg i32) (local $val i32)
    (local.set $addr (call $read_addr))
    (local.set $alu (i32.shr_u (local.get $op) (i32.const 4)))
    (local.set $reg (i32.and (local.get $op) (i32.const 0xF)))
    (local.set $val (call $do_alu32 (local.get $alu) (call $gl32 (local.get $addr)) (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $reg) (i32.const 2))))))
    (if (i32.ne (local.get $alu) (i32.const 7)) (then (call $gs32 (local.get $addr) (local.get $val))))
    (dispatch-next))
  ;; 48: reg OP= [addr]
  (func $th_alu_r_m32 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $alu i32) (local $reg i32) (local $val i32)
    (local.set $addr (call $read_addr))
    (local.set $alu (i32.shr_u (local.get $op) (i32.const 4)))
    (local.set $reg (i32.and (local.get $op) (i32.const 0xF)))
    (local.set $val (call $do_alu32 (local.get $alu) (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $reg) (i32.const 2)))) (call $gl32 (local.get $addr))))
    (if (i32.ne (local.get $alu) (i32.const 7)) (then (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $reg) (i32.const 2))) (local.get $val))))
    (dispatch-next))
  ;; 49: [addr] OP= reg (byte)
  (func $th_alu_m8_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $alu i32) (local $reg i32) (local $a i32) (local $b i32) (local $r i32)
    (local.set $addr (call $read_addr))
    (local.set $alu (i32.shr_u (local.get $op) (i32.const 4)))
    (local.set $reg (i32.and (local.get $op) (i32.const 0xF)))
    (local.set $a (call $gl8 (local.get $addr))) (local.set $b (call $get_reg8 (local.get $reg)))
    (local.set $r (call $do_alu_sized (local.get $alu) (local.get $a) (local.get $b) (i32.const 0xFF) (i32.const 7)))
    (if (i32.ne (local.get $alu) (i32.const 7)) (then (call $gs8 (local.get $addr) (local.get $r))))
    (dispatch-next))
  ;; 50: reg OP= [addr] (byte)
  (func $th_alu_r_m8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $alu i32) (local $reg i32) (local $a i32) (local $b i32) (local $r i32)
    (local.set $addr (call $read_addr))
    (local.set $alu (i32.shr_u (local.get $op) (i32.const 4)))
    (local.set $reg (i32.and (local.get $op) (i32.const 0xF)))
    (local.set $a (call $get_reg8 (local.get $reg))) (local.set $b (call $gl8 (local.get $addr)))
    (local.set $r (call $do_alu_sized (local.get $alu) (local.get $a) (local.get $b) (i32.const 0xFF) (i32.const 7)))
    (if (i32.ne (local.get $alu) (i32.const 7)) (then (call $set_reg8 (local.get $reg) (local.get $r))))
    (dispatch-next))
  ;; 51: [addr] OP= imm32  (operand=alu_op, addr+imm in next words)
  (func $th_alu_m32_i32 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $imm i32) (local $val i32)
    (local.set $addr (call $read_addr)) (local.set $imm (read-thread-word))
    (local.set $val (call $do_alu32 (local.get $op) (call $gl32 (local.get $addr)) (local.get $imm)))
    (if (i32.ne (local.get $op) (i32.const 7)) (then (call $gs32 (local.get $addr) (local.get $val))))
    (dispatch-next))
  ;; 52: [addr] OP= imm8  (operand=alu_op, addr+imm in next words)
  (func $th_alu_m8_i8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $imm i32) (local $val i32)
    (local.set $addr (call $read_addr)) (local.set $imm (i32.and (read-thread-word) (i32.const 0xFF)))
    (local.set $val (call $do_alu_sized (local.get $op) (call $gl8 (local.get $addr)) (local.get $imm) (i32.const 0xFF) (i32.const 7)))
    (if (i32.ne (local.get $op) (i32.const 7)) (then (call $gs8 (local.get $addr) (local.get $val))))
    (dispatch-next))

  ;; --- Shifts ---
  ;; 53: shift reg (operand = reg | shift_type<<8 | count<<16, count=0xFF means CL)
  (func $th_shift_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $reg i32) (local $type i32) (local $count i32)
    (local.set $reg (i32.and (local.get $op) (i32.const 0xFF)))
    (local.set $type (i32.and (i32.shr_u (local.get $op) (i32.const 8)) (i32.const 0xFF)))
    (local.set $count (i32.and (i32.shr_u (local.get $op) (i32.const 16)) (i32.const 0xFF)))
    (if (i32.eq (local.get $count) (i32.const 0xFF))
      (then (local.set $count (i32.and (i32.load offset=4 (global.get $reg_base)) (i32.const 31)))))
    (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $reg) (i32.const 2))) (call $do_shift32 (local.get $type) (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $reg) (i32.const 2)))) (local.get $count)))
    (dispatch-next))
  ;; 54: shift [addr] (operand = shift_type<<8 | count<<16, addr in next word)
  (func $th_shift_m32 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $type i32) (local $count i32)
    (local.set $addr (call $read_addr))
    (local.set $type (i32.and (i32.shr_u (local.get $op) (i32.const 8)) (i32.const 0xFF)))
    (local.set $count (i32.and (i32.shr_u (local.get $op) (i32.const 16)) (i32.const 0xFF)))
    (if (i32.eq (local.get $count) (i32.const 0xFF))
      (then (local.set $count (i32.and (i32.load offset=4 (global.get $reg_base)) (i32.const 31)))))
    (call $gs32 (local.get $addr) (call $do_shift32 (local.get $type) (call $gl32 (local.get $addr)) (local.get $count)))
    (dispatch-next))

  ;; Set CF=OF for MUL/IMUL (1 if upper half non-zero)
  (func $set_flags_mul (param $upper_nonzero i32)
    (global.set $flag_op (i32.const 6))
    (global.set $flag_b (local.get $upper_nonzero))  ;; CF=OF=flag_b for op=6
    (global.set $flag_res (i32.load offset=0 (global.get $reg_base))))         ;; ZF/SF from low result

  ;; 191: shift reg8 (operand = reg8_id | shift_type<<8 | count<<16, 0xFF=CL)
  (func $th_shift_r8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $reg i32) (local $type i32) (local $count i32)
    (local.set $reg (i32.and (local.get $op) (i32.const 0xFF)))
    (local.set $type (i32.and (i32.shr_u (local.get $op) (i32.const 8)) (i32.const 0xFF)))
    (local.set $count (i32.and (i32.shr_u (local.get $op) (i32.const 16)) (i32.const 0xFF)))
    (if (i32.eq (local.get $count) (i32.const 0xFF))
      (then (local.set $count (i32.and (i32.load offset=4 (global.get $reg_base)) (i32.const 31)))))
    (call $set_reg8 (local.get $reg) (call $do_shift8 (local.get $type) (call $get_reg8 (local.get $reg)) (local.get $count)))
    ;; A zero masked count preserves the entire lazy flag record.
    (if (i32.and (i32.ge_u (local.get $type) (i32.const 4))
                 (i32.ne (i32.and (local.get $count) (i32.const 31)) (i32.const 0)))
      (then (global.set $flag_sign_shift (i32.const 7))))
    (dispatch-next))
  ;; 192: shift [addr] byte (operand = shift_type<<8 | count<<16, addr in next word)
  (func $th_shift_m8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $type i32) (local $count i32)
    (local.set $addr (call $read_addr))
    (local.set $type (i32.and (i32.shr_u (local.get $op) (i32.const 8)) (i32.const 0xFF)))
    (local.set $count (i32.and (i32.shr_u (local.get $op) (i32.const 16)) (i32.const 0xFF)))
    (if (i32.eq (local.get $count) (i32.const 0xFF))
      (then (local.set $count (i32.and (i32.load offset=4 (global.get $reg_base)) (i32.const 31)))))
    (call $gs8 (local.get $addr) (call $do_shift8 (local.get $type) (call $gl8 (local.get $addr)) (local.get $count)))
    (if (i32.and (i32.ge_u (local.get $type) (i32.const 4))
                 (i32.ne (i32.and (local.get $count) (i32.const 31)) (i32.const 0)))
      (then (global.set $flag_sign_shift (i32.const 7))))
    (dispatch-next))
  ;; 193: shift reg16 (operand = reg | shift_type<<8 | count<<16)
  (func $th_shift_r16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $reg i32) (local $type i32) (local $count i32) (local $r i32)
    (local.set $reg (i32.and (local.get $op) (i32.const 0xFF)))
    (local.set $type (i32.and (i32.shr_u (local.get $op) (i32.const 8)) (i32.const 0xFF)))
    (local.set $count (i32.and (i32.shr_u (local.get $op) (i32.const 16)) (i32.const 0xFF)))
    (if (i32.eq (local.get $count) (i32.const 0xFF))
      (then (local.set $count (i32.and (i32.load offset=4 (global.get $reg_base)) (i32.const 31)))))
    (local.set $r (call $do_shift16 (local.get $type) (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $reg) (i32.const 2)))) (local.get $count)))
    (i32.store16 (i32.add (global.get $reg_base) (i32.shl (local.get $reg) (i32.const 2))) (local.get $r))
    (if (i32.and (i32.ge_u (local.get $type) (i32.const 4))
                 (i32.ne (i32.and (local.get $count) (i32.const 31)) (i32.const 0)))
      (then (global.set $flag_sign_shift (i32.const 15))))
    (dispatch-next))
  ;; 194: shift [addr] word (operand = shift_type<<8 | count<<16, addr in next word)
  (func $th_shift_m16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $type i32) (local $count i32)
    (local.set $addr (call $read_addr))
    (local.set $type (i32.and (i32.shr_u (local.get $op) (i32.const 8)) (i32.const 0xFF)))
    (local.set $count (i32.and (i32.shr_u (local.get $op) (i32.const 16)) (i32.const 0xFF)))
    (if (i32.eq (local.get $count) (i32.const 0xFF))
      (then (local.set $count (i32.and (i32.load offset=4 (global.get $reg_base)) (i32.const 31)))))
    (call $gs16 (local.get $addr) (call $do_shift16 (local.get $type) (call $gl16 (local.get $addr)) (local.get $count)))
    (if (i32.and (i32.ge_u (local.get $type) (i32.const 4))
                 (i32.ne (i32.and (local.get $count) (i32.const 31)) (i32.const 0)))
      (then (global.set $flag_sign_shift (i32.const 15))))
    (dispatch-next))
  ;; 195: CMPXCHG8B [addr] — compare EDX:EAX with 8 bytes at [addr]
  (func $th_cmpxchg8b (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $lo i32) (local $hi i32)
    (local.set $addr (call $read_addr))
    (local.set $lo (call $gl32 (local.get $addr)))
    (local.set $hi (call $gl32 (i32.add (local.get $addr) (i32.const 4))))
    (if (i32.and (i32.eq (i32.load offset=0 (global.get $reg_base)) (local.get $lo)) (i32.eq (i32.load offset=8 (global.get $reg_base)) (local.get $hi)))
      (then
        ;; Equal: ZF=1, store ECX:EBX at [addr]
        (call $set_flags_logic (i32.const 0)) ;; ZF=1
        (call $gs32 (local.get $addr) (i32.load offset=12 (global.get $reg_base)))
        (call $gs32 (i32.add (local.get $addr) (i32.const 4)) (i32.load offset=4 (global.get $reg_base))))
      (else
        ;; Not equal: ZF=0, load [addr] into EDX:EAX
        (call $set_flags_logic (i32.const 1)) ;; ZF=0
        (i32.store offset=0 (global.get $reg_base) (local.get $lo))
        (i32.store offset=8 (global.get $reg_base) (local.get $hi))))
    (dispatch-next))

  ;; --- Multiply / Divide ---
  (func $th_mul32 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $val i64)
    (local.set $val (i64.mul (i64.extend_i32_u (i32.load offset=0 (global.get $reg_base))) (i64.extend_i32_u (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))))))
    (i32.store offset=0 (global.get $reg_base) (i32.wrap_i64 (local.get $val)))
    (i32.store offset=8 (global.get $reg_base) (i32.wrap_i64 (i64.shr_u (local.get $val) (i64.const 32))))
    (call $set_flags_mul (i32.ne (i32.load offset=8 (global.get $reg_base)) (i32.const 0)))
    (dispatch-next))
  (func $th_imul32 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $val i64)
    (local.set $val (i64.mul (i64.extend_i32_s (i32.load offset=0 (global.get $reg_base))) (i64.extend_i32_s (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))))))
    (i32.store offset=0 (global.get $reg_base) (i32.wrap_i64 (local.get $val)))
    (i32.store offset=8 (global.get $reg_base) (i32.wrap_i64 (i64.shr_s (local.get $val) (i64.const 32))))
    ;; CF=OF=1 if result doesn't fit in 32-bit signed (edx != sign-extend of eax)
    (call $set_flags_mul (i32.ne (i32.load offset=8 (global.get $reg_base)) (i32.shr_s (i32.load offset=0 (global.get $reg_base)) (i32.const 31))))
    (dispatch-next))
  (func $th_div32 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $divisor i64) (local $dividend i64) (local $quotient i64)
    (local.set $divisor (i64.extend_i32_u (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))))))
    (local.set $dividend (i64.or (i64.extend_i32_u (i32.load offset=0 (global.get $reg_base)))
      (i64.shl (i64.extend_i32_u (i32.load offset=8 (global.get $reg_base))) (i64.const 32))))
    (if (i64.eqz (local.get $divisor)) (then (call $raise_exception (i32.const 0xC0000094)) (return)))
    (local.set $quotient (i64.div_u (local.get $dividend) (local.get $divisor)))
    ;; #DE if quotient doesn't fit in unsigned 32-bit
    (if (i64.gt_u (local.get $quotient) (i64.const 0xFFFFFFFF))
      (then (call $raise_exception (i32.const 0xC0000094)) (return)))
    (i32.store offset=0 (global.get $reg_base) (i32.wrap_i64 (local.get $quotient)))
    (i32.store offset=8 (global.get $reg_base) (i32.wrap_i64 (i64.rem_u (local.get $dividend) (local.get $divisor))))
    (dispatch-next))
  (func $th_idiv32 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $divisor i64) (local $dividend i64) (local $quotient i64)
    (local.set $divisor (i64.extend_i32_s (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))))))
    (local.set $dividend (i64.or (i64.extend_i32_u (i32.load offset=0 (global.get $reg_base)))
      (i64.shl (i64.extend_i32_u (i32.load offset=8 (global.get $reg_base))) (i64.const 32))))
    ;; #DE, and INT64_MIN / -1 (whose quotient overflows anyway), which
    ;; would otherwise trap i64.div_s and kill the whole instance
    (if (i32.or (i64.eqz (local.get $divisor))
                (i32.and (i64.eq (local.get $divisor) (i64.const -1))
                         (i64.eq (local.get $dividend) (i64.shl (i64.const 1) (i64.const 63)))))
      (then (call $raise_exception (i32.const 0xC0000094)) (return)))
    (local.set $quotient (i64.div_s (local.get $dividend) (local.get $divisor)))
    ;; #DE if quotient doesn't fit in signed 32-bit range
    (if (i32.or (i64.gt_s (local.get $quotient) (i64.const 0x7FFFFFFF))
               (i64.lt_s (local.get $quotient) (i64.const -2147483648)))
      (then (call $raise_exception (i32.const 0xC0000094)) (return)))
    (i32.store offset=0 (global.get $reg_base) (i32.wrap_i64 (local.get $quotient)))
    (i32.store offset=8 (global.get $reg_base) (i32.wrap_i64 (i64.rem_s (local.get $dividend) (local.get $divisor))))
    (dispatch-next))
  (func $th_mul16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $val i32) (local $result i32)
    (local.set $val (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))) (i32.const 0xFFFF)))
    (local.set $result (i32.mul (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFFFF)) (local.get $val)))
    (i32.store16 (global.get $reg_base) (local.get $result))
    (i32.store16 offset=8 (global.get $reg_base) (i32.shr_u (local.get $result) (i32.const 16)))
    (call $set_flags_mul (i32.ne (i32.and (i32.shr_u (local.get $result) (i32.const 16)) (i32.const 0xFFFF)) (i32.const 0)))
    (dispatch-next))
  (func $th_imul16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $val i32) (local $result i64) (local $low i32)
    (local.set $val (call $sign_ext16 (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))) (i32.const 0xFFFF))))
    (local.set $result (i64.mul
      (i64.extend_i32_s (call $sign_ext16 (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFFFF))))
      (i64.extend_i32_s (local.get $val))))
    (local.set $low (i32.wrap_i64 (local.get $result)))
    (i32.store16 (global.get $reg_base) (local.get $low))
    (i32.store16 offset=8 (global.get $reg_base) (i32.shr_u (local.get $low) (i32.const 16)))
    (call $set_flags_mul (i64.ne (local.get $result) (i64.extend_i32_s (call $sign_ext16 (i32.and (local.get $low) (i32.const 0xFFFF))))))
    (dispatch-next))
  (func $th_div16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $divisor i64) (local $dividend i64) (local $quotient i64)
    (local.set $divisor (i64.extend_i32_u (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))) (i32.const 0xFFFF))))
    (local.set $dividend (i64.extend_i32_u (i32.or
      (i32.shl (i32.and (i32.load offset=8 (global.get $reg_base)) (i32.const 0xFFFF)) (i32.const 16))
      (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFFFF)))))
    (if (i64.eqz (local.get $divisor)) (then (call $raise_exception (i32.const 0xC0000094)) (return)))
    (local.set $quotient (i64.div_u (local.get $dividend) (local.get $divisor)))
    (if (i64.gt_u (local.get $quotient) (i64.const 0xFFFF))
      (then (call $raise_exception (i32.const 0xC0000094)) (return)))
    (i32.store16 (global.get $reg_base) (i32.wrap_i64 (local.get $quotient)))
    (i32.store16 offset=8 (global.get $reg_base) (i32.wrap_i64 (i64.rem_u (local.get $dividend) (local.get $divisor))))
    (dispatch-next))
  (func $th_idiv16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $divisor i64) (local $dividend i64) (local $quotient i64) (local $rem i64)
    (local.set $divisor (i64.extend_i32_s (call $sign_ext16 (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))) (i32.const 0xFFFF)))))
    (local.set $dividend (i64.extend_i32_s (i32.or
      (i32.shl (i32.and (i32.load offset=8 (global.get $reg_base)) (i32.const 0xFFFF)) (i32.const 16))
      (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFFFF)))))
    ;; #DE, and INT64_MIN / -1 (whose quotient overflows anyway), which
    ;; would otherwise trap i64.div_s and kill the whole instance
    (if (i32.or (i64.eqz (local.get $divisor))
                (i32.and (i64.eq (local.get $divisor) (i64.const -1))
                         (i64.eq (local.get $dividend) (i64.shl (i64.const 1) (i64.const 63)))))
      (then (call $raise_exception (i32.const 0xC0000094)) (return)))
    (local.set $quotient (i64.div_s (local.get $dividend) (local.get $divisor)))
    (if (i32.or (i64.gt_s (local.get $quotient) (i64.const 32767))
               (i64.lt_s (local.get $quotient) (i64.const -32768)))
      (then (call $raise_exception (i32.const 0xC0000094)) (return)))
    (local.set $rem (i64.rem_s (local.get $dividend) (local.get $divisor)))
    (i32.store16 (global.get $reg_base) (i32.wrap_i64 (local.get $quotient)))
    (i32.store16 offset=8 (global.get $reg_base) (i32.wrap_i64 (local.get $rem)))
    (dispatch-next))
  ;; imul dst, src, imm
  (func $th_imul_r_r_i (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $imm i32) (local $full i64) (local $low i32)
    (local.set $imm (read-thread-word))
    (local.set $full (i64.mul
      (i64.extend_i32_s (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))))
      (i64.extend_i32_s (local.get $imm))))
    (local.set $low (i32.wrap_i64 (local.get $full)))
    (i32.store (i32.add (global.get $reg_base) (i32.shl (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 2))) (local.get $low))
    ;; CF=OF=1 iff signed result doesn't fit in 32 bits
    (global.set $flag_op (i32.const 6))
    (global.set $flag_sign_shift (i32.const 31))
    (global.set $flag_b (i64.ne (local.get $full)
      (i64.extend_i32_s (local.get $low))))
    (global.set $flag_res (local.get $low))
    (dispatch-next))
  ;; 288-290: 16-bit two-operand IMUL. Dest receives low word; CF=OF if
  ;; signed product does not fit in 16 bits.
  (func $finish_imul_r16 (param $dst i32) (param $lhs i32) (param $rhs i32)
    (local $full i64) (local $low i32)
    (local.set $full (i64.mul
      (i64.extend_i32_s (call $sign_ext16 (i32.and (local.get $lhs) (i32.const 0xFFFF))))
      (i64.extend_i32_s (call $sign_ext16 (i32.and (local.get $rhs) (i32.const 0xFFFF))))))
    (local.set $low (i32.and (i32.wrap_i64 (local.get $full)) (i32.const 0xFFFF)))
    (call $set_reg16 (local.get $dst) (local.get $low))
    (global.set $flag_op (i32.const 6))
    (global.set $flag_sign_shift (i32.const 15))
    (global.set $flag_b
      (i64.ne (local.get $full)
        (i64.extend_i32_s (call $sign_ext16 (local.get $low)))))
    (global.set $flag_res (local.get $low)))
  (func $th_imul_r16_r16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $dst i32)
    (local.set $dst (i32.shr_u (local.get $op) (i32.const 4)))
    (call $finish_imul_r16
      (local.get $dst)
      (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $dst) (i32.const 2))))
      (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))))
    (dispatch-next))
  (func $th_imul_r16_m (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (call $finish_imul_r16
      (local.get $op)
      (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))))
      (call $gl16 (call $read_addr)))
    (dispatch-next))
  (func $th_imul_r16_m_ro (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $disp i32) (local $dst i32)
    (local.set $disp (read-thread-word))
    (local.set $dst (i32.shr_u (local.get $op) (i32.const 4)))
    (call $finish_imul_r16
      (local.get $dst)
      (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $dst) (i32.const 2))))
      (call $gl16 (i32.add (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))) (local.get $disp))))
    (dispatch-next))
  ;; mul/imul/div/idiv [addr]
  (func $th_mul_m32 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $val i64) (local $addr i32) (local.set $addr (call $read_addr))
    (local.set $val (i64.mul (i64.extend_i32_u (i32.load offset=0 (global.get $reg_base))) (i64.extend_i32_u (call $gl32 (local.get $addr)))))
    (i32.store offset=0 (global.get $reg_base) (i32.wrap_i64 (local.get $val)))
    (i32.store offset=8 (global.get $reg_base) (i32.wrap_i64 (i64.shr_u (local.get $val) (i64.const 32))))
    (call $set_flags_mul (i32.ne (i32.load offset=8 (global.get $reg_base)) (i32.const 0))) (dispatch-next))
  (func $th_imul_m32 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $val i64) (local $addr i32) (local.set $addr (call $read_addr))
    (local.set $val (i64.mul (i64.extend_i32_s (i32.load offset=0 (global.get $reg_base))) (i64.extend_i32_s (call $gl32 (local.get $addr)))))
    (i32.store offset=0 (global.get $reg_base) (i32.wrap_i64 (local.get $val)))
    (i32.store offset=8 (global.get $reg_base) (i32.wrap_i64 (i64.shr_s (local.get $val) (i64.const 32))))
    (call $set_flags_mul (i32.ne (i32.load offset=8 (global.get $reg_base)) (i32.shr_s (i32.load offset=0 (global.get $reg_base)) (i32.const 31)))) (dispatch-next))
  (func $th_div_m32 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $divisor i64) (local $dividend i64) (local $quotient i64) (local $addr i32) (local.set $addr (call $read_addr))
    (local.set $divisor (i64.extend_i32_u (call $gl32 (local.get $addr))))
    (local.set $dividend (i64.or (i64.extend_i32_u (i32.load offset=0 (global.get $reg_base)))
      (i64.shl (i64.extend_i32_u (i32.load offset=8 (global.get $reg_base))) (i64.const 32))))
    (if (i64.eqz (local.get $divisor)) (then (call $raise_exception (i32.const 0xC0000094)) (return)))
    (local.set $quotient (i64.div_u (local.get $dividend) (local.get $divisor)))
    (if (i64.gt_u (local.get $quotient) (i64.const 0xFFFFFFFF))
      (then (call $raise_exception (i32.const 0xC0000094)) (return)))
    (i32.store offset=0 (global.get $reg_base) (i32.wrap_i64 (local.get $quotient)))
    (i32.store offset=8 (global.get $reg_base) (i32.wrap_i64 (i64.rem_u (local.get $dividend) (local.get $divisor)))) (dispatch-next))
  (func $th_idiv_m32 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $divisor i64) (local $dividend i64) (local $quotient i64) (local $addr i32) (local.set $addr (call $read_addr))
    (local.set $divisor (i64.extend_i32_s (call $gl32 (local.get $addr))))
    (local.set $dividend (i64.or (i64.extend_i32_u (i32.load offset=0 (global.get $reg_base)))
      (i64.shl (i64.extend_i32_u (i32.load offset=8 (global.get $reg_base))) (i64.const 32))))
    ;; #DE, and INT64_MIN / -1 (whose quotient overflows anyway), which
    ;; would otherwise trap i64.div_s and kill the whole instance
    (if (i32.or (i64.eqz (local.get $divisor))
                (i32.and (i64.eq (local.get $divisor) (i64.const -1))
                         (i64.eq (local.get $dividend) (i64.shl (i64.const 1) (i64.const 63)))))
      (then (call $raise_exception (i32.const 0xC0000094)) (return)))
    (local.set $quotient (i64.div_s (local.get $dividend) (local.get $divisor)))
    ;; #DE if quotient doesn't fit in signed 32-bit range
    (if (i32.or (i64.gt_s (local.get $quotient) (i64.const 0x7FFFFFFF))
               (i64.lt_s (local.get $quotient) (i64.const -2147483648)))
      (then (call $raise_exception (i32.const 0xC0000094)) (return)))
    (i32.store offset=0 (global.get $reg_base) (i32.wrap_i64 (local.get $quotient)))
    (i32.store offset=8 (global.get $reg_base) (i32.wrap_i64 (i64.rem_s (local.get $dividend) (local.get $divisor)))) (dispatch-next))
  (func $th_muldiv_m16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $mtype i32) (local $val i32) (local $result i64) (local $low i32)
    (local $divisor i64) (local $dividend i64) (local $quotient i64) (local $rem i64)
    (local.set $addr (call $read_addr))
    (local.set $mtype (local.get $op))
    (local.set $val (i32.and (call $gl16 (local.get $addr)) (i32.const 0xFFFF)))
    (if (i32.eq (local.get $mtype) (i32.const 0))
      (then
        (local.set $low (i32.mul (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFFFF)) (local.get $val)))
        (i32.store16 (global.get $reg_base) (local.get $low))
        (i32.store16 offset=8 (global.get $reg_base) (i32.shr_u (local.get $low) (i32.const 16)))
        (call $set_flags_mul (i32.ne (i32.and (i32.shr_u (local.get $low) (i32.const 16)) (i32.const 0xFFFF)) (i32.const 0)))
        (dispatch-next)))
    (if (i32.eq (local.get $mtype) (i32.const 1))
      (then
        (local.set $result (i64.mul
          (i64.extend_i32_s (call $sign_ext16 (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFFFF))))
          (i64.extend_i32_s (call $sign_ext16 (local.get $val)))))
        (local.set $low (i32.wrap_i64 (local.get $result)))
        (i32.store16 (global.get $reg_base) (local.get $low))
        (i32.store16 offset=8 (global.get $reg_base) (i32.shr_u (local.get $low) (i32.const 16)))
        (call $set_flags_mul (i64.ne (local.get $result) (i64.extend_i32_s (call $sign_ext16 (i32.and (local.get $low) (i32.const 0xFFFF))))))
        (dispatch-next)))
    (if (i32.eq (local.get $mtype) (i32.const 2))
      (then
        (local.set $divisor (i64.extend_i32_u (local.get $val)))
        (local.set $dividend (i64.extend_i32_u (i32.or
          (i32.shl (i32.and (i32.load offset=8 (global.get $reg_base)) (i32.const 0xFFFF)) (i32.const 16))
          (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFFFF)))))
        (if (i64.eqz (local.get $divisor)) (then (call $raise_exception (i32.const 0xC0000094)) (return)))
        (local.set $quotient (i64.div_u (local.get $dividend) (local.get $divisor)))
        (if (i64.gt_u (local.get $quotient) (i64.const 0xFFFF))
          (then (call $raise_exception (i32.const 0xC0000094)) (return)))
        (i32.store16 (global.get $reg_base) (i32.wrap_i64 (local.get $quotient)))
        (i32.store16 offset=8 (global.get $reg_base) (i32.wrap_i64 (i64.rem_u (local.get $dividend) (local.get $divisor))))
        (dispatch-next)))
    (local.set $divisor (i64.extend_i32_s (call $sign_ext16 (local.get $val))))
    (local.set $dividend (i64.extend_i32_s (i32.or
      (i32.shl (i32.and (i32.load offset=8 (global.get $reg_base)) (i32.const 0xFFFF)) (i32.const 16))
      (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFFFF)))))
    ;; #DE, and INT64_MIN / -1 (whose quotient overflows anyway), which
    ;; would otherwise trap i64.div_s and kill the whole instance
    (if (i32.or (i64.eqz (local.get $divisor))
                (i32.and (i64.eq (local.get $divisor) (i64.const -1))
                         (i64.eq (local.get $dividend) (i64.shl (i64.const 1) (i64.const 63)))))
      (then (call $raise_exception (i32.const 0xC0000094)) (return)))
    (local.set $quotient (i64.div_s (local.get $dividend) (local.get $divisor)))
    (if (i32.or (i64.gt_s (local.get $quotient) (i64.const 32767))
               (i64.lt_s (local.get $quotient) (i64.const -32768)))
      (then (call $raise_exception (i32.const 0xC0000094)) (return)))
    (local.set $rem (i64.rem_s (local.get $dividend) (local.get $divisor)))
    (i32.store16 (global.get $reg_base) (i32.wrap_i64 (local.get $quotient)))
    (i32.store16 offset=8 (global.get $reg_base) (i32.wrap_i64 (local.get $rem)))
    (dispatch-next))
  (func $th_muldiv_m16_ro (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $mtype i32) (local $val i32) (local $result i64) (local $low i32)
    (local $divisor i64) (local $dividend i64) (local $quotient i64) (local $rem i64)
    (local.set $addr (call $ea_from_op (local.get $op)))
    (local.set $mtype (i32.and (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 0xF)))
    (local.set $val (i32.and (call $gl16 (local.get $addr)) (i32.const 0xFFFF)))
    (if (i32.eq (local.get $mtype) (i32.const 0))
      (then
        (local.set $low (i32.mul (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFFFF)) (local.get $val)))
        (i32.store16 (global.get $reg_base) (local.get $low))
        (i32.store16 offset=8 (global.get $reg_base) (i32.shr_u (local.get $low) (i32.const 16)))
        (call $set_flags_mul (i32.ne (i32.and (i32.shr_u (local.get $low) (i32.const 16)) (i32.const 0xFFFF)) (i32.const 0)))
        (dispatch-next)))
    (if (i32.eq (local.get $mtype) (i32.const 1))
      (then
        (local.set $result (i64.mul
          (i64.extend_i32_s (call $sign_ext16 (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFFFF))))
          (i64.extend_i32_s (call $sign_ext16 (local.get $val)))))
        (local.set $low (i32.wrap_i64 (local.get $result)))
        (i32.store16 (global.get $reg_base) (local.get $low))
        (i32.store16 offset=8 (global.get $reg_base) (i32.shr_u (local.get $low) (i32.const 16)))
        (call $set_flags_mul (i64.ne (local.get $result) (i64.extend_i32_s (call $sign_ext16 (i32.and (local.get $low) (i32.const 0xFFFF))))))
        (dispatch-next)))
    (if (i32.eq (local.get $mtype) (i32.const 2))
      (then
        (local.set $divisor (i64.extend_i32_u (local.get $val)))
        (local.set $dividend (i64.extend_i32_u (i32.or
          (i32.shl (i32.and (i32.load offset=8 (global.get $reg_base)) (i32.const 0xFFFF)) (i32.const 16))
          (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFFFF)))))
        (if (i64.eqz (local.get $divisor)) (then (call $raise_exception (i32.const 0xC0000094)) (return)))
        (local.set $quotient (i64.div_u (local.get $dividend) (local.get $divisor)))
        (if (i64.gt_u (local.get $quotient) (i64.const 0xFFFF))
          (then (call $raise_exception (i32.const 0xC0000094)) (return)))
        (i32.store16 (global.get $reg_base) (i32.wrap_i64 (local.get $quotient)))
        (i32.store16 offset=8 (global.get $reg_base) (i32.wrap_i64 (i64.rem_u (local.get $dividend) (local.get $divisor))))
        (dispatch-next)))
    (local.set $divisor (i64.extend_i32_s (call $sign_ext16 (local.get $val))))
    (local.set $dividend (i64.extend_i32_s (i32.or
      (i32.shl (i32.and (i32.load offset=8 (global.get $reg_base)) (i32.const 0xFFFF)) (i32.const 16))
      (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFFFF)))))
    ;; #DE, and INT64_MIN / -1 (whose quotient overflows anyway), which
    ;; would otherwise trap i64.div_s and kill the whole instance
    (if (i32.or (i64.eqz (local.get $divisor))
                (i32.and (i64.eq (local.get $divisor) (i64.const -1))
                         (i64.eq (local.get $dividend) (i64.shl (i64.const 1) (i64.const 63)))))
      (then (call $raise_exception (i32.const 0xC0000094)) (return)))
    (local.set $quotient (i64.div_s (local.get $dividend) (local.get $divisor)))
    (if (i32.or (i64.gt_s (local.get $quotient) (i64.const 32767))
               (i64.lt_s (local.get $quotient) (i64.const -32768)))
      (then (call $raise_exception (i32.const 0xC0000094)) (return)))
    (local.set $rem (i64.rem_s (local.get $dividend) (local.get $divisor)))
    (i32.store16 (global.get $reg_base) (i32.wrap_i64 (local.get $quotient)))
    (i32.store16 offset=8 (global.get $reg_base) (i32.wrap_i64 (local.get $rem)))
    (dispatch-next))

  ;; --- Unary register ---
  (func $th_inc_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $old i32) (local $r i32)
    (local.set $old (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))))
    (local.set $r (i32.add (local.get $old) (i32.const 1)))
    (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (local.get $r))
    (call $set_flags_inc (local.get $old) (local.get $r)) (dispatch-next))
  (func $th_dec_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $old i32) (local $r i32)
    (local.set $old (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))))
    (local.set $r (i32.sub (local.get $old) (i32.const 1)))
    (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (local.get $r))
    (call $set_flags_dec (local.get $old) (local.get $r)) (dispatch-next))
  (func $th_not_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (i32.xor (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))) (i32.const -1))) (dispatch-next))
  (func $th_neg_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $old i32) (local $r i32)
    (local.set $old (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))))
    (local.set $r (i32.sub (i32.const 0) (local.get $old)))
    (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (local.get $r))
    (call $set_flags_sub (i32.const 0) (local.get $old) (local.get $r)) (dispatch-next))

  ;; 214: NEG r8 — 8-bit negate register
  (func $th_neg_r8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $old i32) (local $r i32)
    (local.set $old (call $get_reg8 (local.get $op)))
    (local.set $r (i32.and (i32.sub (i32.const 0) (local.get $old)) (i32.const 0xFF)))
    (call $set_reg8 (local.get $op) (local.get $r))
    (global.set $flag_op (i32.const 2)) (global.set $flag_sign_shift (i32.const 7))
    (global.set $flag_a (i32.const 0)) (global.set $flag_b (local.get $old)) (global.set $flag_res (local.get $r))
    (dispatch-next))
  ;; 215: NOT r8 — 8-bit bitwise NOT register (no flag changes)
  (func $th_not_r8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (call $set_reg8 (local.get $op) (i32.xor (call $get_reg8 (local.get $op)) (i32.const 0xFF)))
    (dispatch-next))

  ;; 410/411: NEG/NOT r16 — the 0x66-prefixed register forms. These must touch
  ;; only the low half: RollerCoaster Tycoon builds a quadrant index in DI with
  ;; `neg di` in the middle of the arithmetic, and a 32-bit negate of a small
  ;; positive value leaves 0xFFFF in the upper half, which then indexes its
  ;; quadrant table about a gigabyte away from the table.
  (func $th_neg_r16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $old i32) (local $r i32)
    (local.set $old (call $get_reg16 (local.get $op)))
    (local.set $r (i32.and (i32.sub (i32.const 0) (local.get $old)) (i32.const 0xFFFF)))
    (call $set_reg16 (local.get $op) (local.get $r))
    (global.set $flag_op (i32.const 2)) (global.set $flag_sign_shift (i32.const 15))
    (global.set $flag_a (i32.const 0)) (global.set $flag_b (local.get $old)) (global.set $flag_res (local.get $r))
    (dispatch-next))
  (func $th_not_r16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (call $set_reg16 (local.get $op) (i32.xor (call $get_reg16 (local.get $op)) (i32.const 0xFFFF)))
    (dispatch-next))

  ;; 412/413: MOVZX/MOVSX r16, r8 — the 0x66-prefixed register forms of
  ;; 0F B6 / 0F BE. Operand encoding matches handlers 208/209: dst<<4|src.
  (func $th_movzx_r16_r8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (call $set_reg16 (i32.shr_u (local.get $op) (i32.const 4))
                     (call $get_reg8 (i32.and (local.get $op) (i32.const 0xF))))
    (dispatch-next))
  ;; 414-417: the memory forms of the same two instructions under 0x66.
  ;; 414/415 take the address in the next word; 416/417 are the [base+disp]
  ;; forms and pack op as dst<<4|base, like handlers 143/144 do for r32.
  (func $th_movzx_r16_m8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (call $set_reg16 (local.get $op) (call $gl8 (call $read_addr))) (dispatch-next))
  (func $th_movsx_r16_m8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (call $set_reg16 (local.get $op)
      (i32.and (call $sign_ext8 (call $gl8 (call $read_addr))) (i32.const 0xFFFF)))
    (dispatch-next))
  (func $th_movzx_r16_m8_ro (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (call $set_reg16 (i32.shr_u (local.get $op) (i32.const 4))
      (call $gl8 (call $ea_from_op (local.get $op))))
    (dispatch-next))
  (func $th_movsx_r16_m8_ro (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (call $set_reg16 (i32.shr_u (local.get $op) (i32.const 4))
      (i32.and (call $sign_ext8 (call $gl8 (call $ea_from_op (local.get $op)))) (i32.const 0xFFFF)))
    (dispatch-next))

  (func $th_movsx_r16_r8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (call $set_reg16 (i32.shr_u (local.get $op) (i32.const 4))
      (i32.and (i32.shr_s (i32.shl (call $get_reg8 (i32.and (local.get $op) (i32.const 0xF)))
                                   (i32.const 24)) (i32.const 24)) (i32.const 0xFFFF)))
    (dispatch-next))

  ;; --- Unary memory ---
  ;; 68: operand = unary_type (0=inc,1=dec,2=not,3=neg), addr in next word
  (func $th_unary_m32 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $old i32) (local $r i32)
    (local.set $addr (call $read_addr))
    (local.set $old (call $gl32 (local.get $addr)))
    (if (i32.eq (local.get $op) (i32.const 0))
      (then (local.set $r (i32.add (local.get $old) (i32.const 1)))
            (call $set_flags_inc (local.get $old) (local.get $r))))
    (if (i32.eq (local.get $op) (i32.const 1))
      (then (local.set $r (i32.sub (local.get $old) (i32.const 1)))
            (call $set_flags_dec (local.get $old) (local.get $r))))
    (if (i32.eq (local.get $op) (i32.const 2))
      (then (local.set $r (i32.xor (local.get $old) (i32.const -1)))))
    (if (i32.eq (local.get $op) (i32.const 3))
      (then (local.set $r (i32.sub (i32.const 0) (local.get $old)))
            (call $set_flags_sub (i32.const 0) (local.get $old) (local.get $r))))
    (call $gs32 (local.get $addr) (local.get $r)) (dispatch-next))
  (func $th_unary_m8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $old i32) (local $r i32)
    (local.set $addr (call $read_addr))
    (local.set $old (call $gl8 (local.get $addr)))
    (if (i32.eq (local.get $op) (i32.const 0))
      (then (local.set $r (i32.and (i32.add (local.get $old) (i32.const 1)) (i32.const 0xFF)))
            (call $set_flags_inc (local.get $old) (local.get $r))
            (global.set $flag_sign_shift (i32.const 7))))
    (if (i32.eq (local.get $op) (i32.const 1))
      (then (local.set $r (i32.and (i32.sub (local.get $old) (i32.const 1)) (i32.const 0xFF)))
            (call $set_flags_dec (local.get $old) (local.get $r))
            (global.set $flag_sign_shift (i32.const 7))))
    (if (i32.eq (local.get $op) (i32.const 2))
      (then (local.set $r (i32.xor (local.get $old) (i32.const 0xFF)))))
    (if (i32.eq (local.get $op) (i32.const 3))
      (then (local.set $r (i32.and (i32.sub (i32.const 0) (local.get $old)) (i32.const 0xFF)))
            (global.set $flag_op (i32.const 2)) (global.set $flag_sign_shift (i32.const 7))
            (global.set $flag_a (i32.const 0)) (global.set $flag_b (local.get $old)) (global.set $flag_res (local.get $r))))
    (call $gs8 (local.get $addr) (local.get $r)) (dispatch-next))

  ;; --- LOCK-prefixed read-modify-write (handler 499) ---
  ;; Emitted only when guest threads really run concurrently ($LOCK_MODE, set
  ;; by the host for Worker threads); the cooperative scheduler interleaves
  ;; instances at slice boundaries only, so it keeps the ordinary handlers and
  ;; is byte-for-byte unchanged. On x86 a LOCK RMW is indivisible against
  ;; every other processor -- other LOCK ops AND plain stores. Here it is a
  ;; compare-and-swap loop on the aligned guest qword containing the operand:
  ;; load it, compute through the same ALU/flag helpers the plain handlers use,
  ;; and publish with i64.atomic.rmw.cmpxchg, retrying if anything (a locked op
  ;; or a plain store on another Worker) changed the qword meanwhile. A guest
  ;; qword never crosses a page and $g2w keeps the low 12 bits, so its WASM
  ;; address is 8-aligned and the atomics cannot trap. An operand that crosses
  ;; an 8-byte boundary (legal on x86, a split lock) falls back to a process
  ;; mutex around the plain accessors; such operands only ever meet each other.
  ;;
  ;; operand: kind | op<<4 | reg<<8 | wcode<<12 (width = 1<<wcode bytes)
  ;;   kind 0 ALU [m],reg   1 ALU [m],imm (imm word after the address)
  ;;        2 unary (op 0 inc, 1 dec, 2 not, 3 neg)   3 XADD [m],reg
  ;;        4 CMPXCHG [m],reg (accumulator AL/AX/EAX)   5 XCHG [m],reg
  ;; next word: the address as $read_addr reads it (absolute or $SIB_SENTINEL).
  (func $lock_get_reg (param $reg i32) (param $wcode i32) (result i32)
    (if (result i32) (i32.eqz (local.get $wcode))
      (then (call $get_reg8 (local.get $reg)))
      (else (if (result i32) (i32.eq (local.get $wcode) (i32.const 1))
        (then (call $get_reg16 (local.get $reg)))
        (else (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $reg) (i32.const 2)))))))))
  (func $lock_set_reg (param $reg i32) (param $wcode i32) (param $v i32)
    (if (i32.eqz (local.get $wcode))
      (then (call $set_reg8 (local.get $reg) (local.get $v)) (return)))
    (if (i32.eq (local.get $wcode) (i32.const 1))
      (then (call $set_reg16 (local.get $reg) (local.get $v)) (return)))
    (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $reg) (i32.const 2))) (local.get $v)))
  ;; The new value for one attempt, with flags set as the plain handler would.
  ;; Bit 32 of the result says "write"; only CMPXCHG ever declines to.
  (func $lock_compute (param $kind i32) (param $op i32) (param $old i32) (param $src i32)
                      (param $wcode i32) (result i64)
    (local $mask i32) (local $shift i32) (local $r i32) (local $acc i32)
    (local.set $mask (if (result i32) (i32.eq (local.get $wcode) (i32.const 2))
      (then (i32.const -1))
      (else (i32.sub (i32.shl (i32.const 1) (i32.shl (i32.const 8) (local.get $wcode))) (i32.const 1)))))
    (local.set $shift (i32.sub (i32.shl (i32.const 8) (local.get $wcode)) (i32.const 1)))
    (if (i32.le_u (local.get $kind) (i32.const 1))
      (then (return (i64.or (i64.const 0x100000000) (i64.extend_i32_u
        (call $lock_alu (local.get $op) (local.get $old) (local.get $src) (local.get $mask) (local.get $shift)))))))
    (if (i32.eq (local.get $kind) (i32.const 3))
      (then (return (i64.or (i64.const 0x100000000) (i64.extend_i32_u
        (call $lock_alu (i32.const 0) (local.get $old) (local.get $src) (local.get $mask) (local.get $shift)))))))
    (if (i32.eq (local.get $kind) (i32.const 5))
      (then (return (i64.or (i64.const 0x100000000) (i64.extend_i32_u (local.get $src))))))
    (if (i32.eq (local.get $kind) (i32.const 4))
      (then
        ;; CMP accumulator, [m]: flags from acc - old, as CMPXCHG sets them.
        (local.set $acc (i32.and (call $lock_get_reg (i32.const 0) (local.get $wcode)) (local.get $mask)))
        (drop (call $lock_alu (i32.const 7) (local.get $acc) (local.get $old) (local.get $mask) (local.get $shift)))
        (if (i32.eq (local.get $acc) (local.get $old))
          (then (return (i64.or (i64.const 0x100000000) (i64.extend_i32_u (local.get $src))))))
        (return (i64.extend_i32_u (local.get $old)))))
    ;; kind 2: unary
    (if (i32.eq (local.get $op) (i32.const 0))
      (then (local.set $r (i32.and (i32.add (local.get $old) (i32.const 1)) (local.get $mask)))
            (call $set_flags_inc (local.get $old) (local.get $r))))
    (if (i32.eq (local.get $op) (i32.const 1))
      (then (local.set $r (i32.and (i32.sub (local.get $old) (i32.const 1)) (local.get $mask)))
            (call $set_flags_dec (local.get $old) (local.get $r))))
    (if (i32.eq (local.get $op) (i32.const 2))
      (then (local.set $r (i32.and (i32.xor (local.get $old) (i32.const -1)) (local.get $mask)))))
    (if (i32.eq (local.get $op) (i32.const 3))
      (then (local.set $r (i32.and (i32.sub (i32.const 0) (local.get $old)) (local.get $mask)))
            (call $set_flags_sub (i32.const 0) (local.get $old) (local.get $r))))
    ;; NOT leaves the flags alone; the others set them at 32 bits.
    (if (i32.and (i32.ne (local.get $op) (i32.const 2)) (i32.ne (local.get $wcode) (i32.const 2)))
      (then (global.set $flag_sign_shift (local.get $shift))))
    (i64.or (i64.const 0x100000000) (i64.extend_i32_u (local.get $r))))
  (func $lock_alu (param $op i32) (param $a i32) (param $b i32) (param $mask i32) (param $shift i32)
                  (result i32)
    (if (result i32) (i32.eq (local.get $mask) (i32.const -1))
      (then (call $do_alu32 (local.get $op) (local.get $a) (local.get $b)))
      (else (call $do_alu_sized (local.get $op) (i32.and (local.get $a) (local.get $mask))
              (i32.and (local.get $b) (local.get $mask)) (local.get $mask) (local.get $shift)))))
  (func $th_lock_rmw (param $op i32)
    (local $nx_fn i32) (local $nx_op i32)
    (local $addr i32) (local $kind i32) (local $sub i32) (local $reg i32) (local $wcode i32)
    (local $width i32) (local $mask i32) (local $src i32) (local $old i32) (local $res i64)
    (local $wq i32) (local $sh i64) (local $qmask i64) (local $q i64) (local $nq i64)
    (local $f_op i32) (local $f_a i32) (local $f_b i32) (local $f_res i32) (local $f_ss i32) (local $f_cf i32)
    (local.set $addr (call $read_addr))
    (local.set $kind (i32.and (local.get $op) (i32.const 0xF)))
    (local.set $sub (i32.and (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 0xF)))
    (local.set $reg (i32.and (i32.shr_u (local.get $op) (i32.const 8)) (i32.const 0xF)))
    (local.set $wcode (i32.and (i32.shr_u (local.get $op) (i32.const 12)) (i32.const 3)))
    (local.set $width (i32.shl (i32.const 1) (local.get $wcode)))
    (local.set $mask (if (result i32) (i32.eq (local.get $wcode) (i32.const 2))
      (then (i32.const -1))
      (else (i32.sub (i32.shl (i32.const 1) (i32.shl (i32.const 8) (local.get $wcode))) (i32.const 1)))))
    (if (i32.eq (local.get $kind) (i32.const 1))
      (then (local.set $src (i32.and (read-thread-word) (local.get $mask))))
      (else (if (i32.ne (local.get $kind) (i32.const 2))
        (then (local.set $src (i32.and (call $lock_get_reg (local.get $reg) (local.get $wcode))
                                       (local.get $mask)))))))
    ;; Every attempt starts from the flags as they were before the
    ;; instruction: ADC/SBB read CF, INC/DEC carry it over.
    (local.set $f_op (global.get $flag_op)) (local.set $f_a (global.get $flag_a))
    (local.set $f_b (global.get $flag_b)) (local.set $f_res (global.get $flag_res))
    (local.set $f_ss (global.get $flag_sign_shift)) (local.set $f_cf (global.get $saved_cf))
    (if (call $shared_heap_address (local.get $addr))
      (then
        ;; The authority serializes CAS across distinct process memories.
        ;; A failed CAS must recompute both result and flags from fresh bytes.
        (loop $shared_cas
          (local.set $old (call $host_shared_heap (i32.const 10) (local.get $addr) (local.get $width) (i32.const 0) (i32.const 0)))
          (global.set $flag_op (local.get $f_op)) (global.set $flag_a (local.get $f_a))
          (global.set $flag_b (local.get $f_b)) (global.set $flag_res (local.get $f_res))
          (global.set $flag_sign_shift (local.get $f_ss)) (global.set $saved_cf (local.get $f_cf))
          (local.set $res (call $lock_compute (local.get $kind) (local.get $sub) (local.get $old)
            (local.get $src) (local.get $wcode)))
          (if (i32.wrap_i64 (i64.shr_u (local.get $res) (i64.const 32))) (then
            (br_if $shared_cas (i32.ne (local.get $old)
              (call $host_shared_heap (i32.const 13) (local.get $addr) (local.get $old)
                (i32.wrap_i64 (local.get $res)) (local.get $width))))))))
      (else
    (if (i32.le_u (i32.add (i32.and (local.get $addr) (i32.const 7)) (local.get $width)) (i32.const 8))
      (then
        (local.set $wq (call $g2w (i32.and (local.get $addr) (i32.const -8))))
        (local.set $sh (i64.extend_i32_u (i32.shl (i32.and (local.get $addr) (i32.const 7)) (i32.const 3))))
        (local.set $qmask (i64.shl (i64.extend_i32_u (local.get $mask)) (local.get $sh)))
        (loop $cas
          (local.set $q (i64.atomic.load (local.get $wq)))
          (local.set $old (i32.and (i32.wrap_i64 (i64.shr_u (local.get $q) (local.get $sh))) (local.get $mask)))
          (global.set $flag_op (local.get $f_op)) (global.set $flag_a (local.get $f_a))
          (global.set $flag_b (local.get $f_b)) (global.set $flag_res (local.get $f_res))
          (global.set $flag_sign_shift (local.get $f_ss)) (global.set $saved_cf (local.get $f_cf))
          (local.set $res (call $lock_compute (local.get $kind) (local.get $sub) (local.get $old)
                            (local.get $src) (local.get $wcode)))
          (if (i32.wrap_i64 (i64.shr_u (local.get $res) (i64.const 32)))
            (then
              (local.set $nq (i64.or (i64.and (local.get $q) (i64.xor (local.get $qmask) (i64.const -1)))
                (i64.and (i64.shl (i64.and (local.get $res) (i64.const 0xFFFFFFFF)) (local.get $sh))
                         (local.get $qmask))))
              (br_if $cas (i64.ne (i64.atomic.rmw.cmpxchg (local.get $wq) (local.get $q) (local.get $nq))
                                  (local.get $q)))
              (call $invalidate_code_write (local.get $addr) (local.get $width))))))
      (else
        ;; Split lock: a process-wide mutex around the plain accessors.
        (loop $spin
          (br_if $spin (i32.atomic.rmw.cmpxchg (global.get $LOCK_MUTEX) (i32.const 0) (i32.const 1))))
        (local.set $old (i32.and
          (if (result i32) (i32.eqz (local.get $wcode)) (then (call $gl8 (local.get $addr)))
            (else (if (result i32) (i32.eq (local.get $wcode) (i32.const 1)) (then (call $gl16 (local.get $addr)))
              (else (call $gl32 (local.get $addr))))))
          (local.get $mask)))
        (local.set $res (call $lock_compute (local.get $kind) (local.get $sub) (local.get $old)
                          (local.get $src) (local.get $wcode)))
        (if (i32.wrap_i64 (i64.shr_u (local.get $res) (i64.const 32)))
          (then
            (if (i32.eqz (local.get $wcode)) (then (call $gs8 (local.get $addr) (i32.wrap_i64 (local.get $res))))
              (else (if (i32.eq (local.get $wcode) (i32.const 1))
                (then (call $gs16 (local.get $addr) (i32.wrap_i64 (local.get $res))))
                (else (call $gs32 (local.get $addr) (i32.wrap_i64 (local.get $res)))))))))
        (i32.atomic.store (global.get $LOCK_MUTEX) (i32.const 0))))
      ))
    ;; Register results: XADD and XCHG hand back the old value; a CMPXCHG that
    ;; found a different value loads it into the accumulator.
    (if (i32.or (i32.eq (local.get $kind) (i32.const 3)) (i32.eq (local.get $kind) (i32.const 5)))
      (then (call $lock_set_reg (local.get $reg) (local.get $wcode) (local.get $old))))
    (if (i32.and (i32.eq (local.get $kind) (i32.const 4))
                 (i32.eqz (i32.wrap_i64 (i64.shr_u (local.get $res) (i64.const 32)))))
      (then (call $lock_set_reg (i32.const 0) (local.get $wcode) (local.get $old))))
    (dispatch-next))

  ;; 281: 16-bit unary memory: operand = unary_type (0=inc,1=dec,2=not,3=neg), addr in next word
  ;; Counterpart of th_unary_m32 for the 0x66 prefix variant of FF /0, FF /1, F7 /2, F7 /3.
  ;; Without this, "dec word [esp]" mis-decodes as "dec dword [esp]" and trashes loop counters
  ;; whose pushed-edx upper 16 bits aren't zero (RCT rotation1 stuck for ~30M iters).
  (func $th_unary_m16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $old i32) (local $r i32)
    (local.set $addr (call $read_addr))
    (local.set $old (i32.and (call $gl16 (local.get $addr)) (i32.const 0xFFFF)))
    (if (i32.eq (local.get $op) (i32.const 0))
      (then (local.set $r (i32.and (i32.add (local.get $old) (i32.const 1)) (i32.const 0xFFFF)))
            (call $set_flags_inc (local.get $old) (local.get $r))
            (global.set $flag_sign_shift (i32.const 15))))
    (if (i32.eq (local.get $op) (i32.const 1))
      (then (local.set $r (i32.and (i32.sub (local.get $old) (i32.const 1)) (i32.const 0xFFFF)))
            (call $set_flags_dec (local.get $old) (local.get $r))
            (global.set $flag_sign_shift (i32.const 15))))
    (if (i32.eq (local.get $op) (i32.const 2))
      (then (local.set $r (i32.and (i32.xor (local.get $old) (i32.const 0xFFFF)) (i32.const 0xFFFF)))))
    (if (i32.eq (local.get $op) (i32.const 3))
      (then (local.set $r (i32.and (i32.sub (i32.const 0) (local.get $old)) (i32.const 0xFFFF)))
            (call $set_flags_sub (i32.const 0) (local.get $old) (local.get $r))
            (global.set $flag_sign_shift (i32.const 15))))
    (call $gs16 (local.get $addr) (local.get $r)) (dispatch-next))

  ;; --- LEA ---
  (func $th_lea (param $op i32) (local $nx_fn i32) (local $nx_op i32) (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (read-thread-word)) (dispatch-next))

  ;; --- XCHG ---
  (func $th_xchg_r_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $r1 i32) (local $r2 i32) (local $a i32) (local $b i32)
    (local.set $r1 (i32.and (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 0xF)))
    (local.set $r2 (i32.and (local.get $op) (i32.const 0xF)))
    (if (i32.and (local.get $op) (i32.const 0x100))
      (then
        (local.set $a (call $get_reg8 (local.get $r1)))
        (local.set $b (call $get_reg8 (local.get $r2)))
        (call $set_reg8 (local.get $r1) (local.get $b))
        (call $set_reg8 (local.get $r2) (local.get $a)))
      (else
        (local.set $a (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $r1) (i32.const 2)))))
        (local.set $b (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $r2) (i32.const 2)))))
        (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $r1) (i32.const 2))) (local.get $b))
        (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $r2) (i32.const 2))) (local.get $a))))
    (dispatch-next))
  (func $th_xchg_r8_r8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $a i32) (local $b i32)
    (local.set $a (call $get_reg8 (i32.shr_u (local.get $op) (i32.const 4))))
    (local.set $b (call $get_reg8 (i32.and (local.get $op) (i32.const 0xF))))
    (call $set_reg8 (i32.shr_u (local.get $op) (i32.const 4)) (local.get $b))
    (call $set_reg8 (i32.and (local.get $op) (i32.const 0xF)) (local.get $a))
    (dispatch-next))
  ;; 196: xchg [addr], reg (op=reg, addr in next word)
  (func $th_xchg_m_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $tmp i32)
    (local.set $addr (call $read_addr))
    (local.set $tmp (call $gl32 (local.get $addr)))
    (call $gs32 (local.get $addr) (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))))
    (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (local.get $tmp))
    (dispatch-next))
  ;; 197: xchg [base+disp], reg (op=reg<<4|base, disp in word)
  (func $th_xchg_m_r_ro (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $tmp i32)
    (local.set $addr (i32.add (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))) (read-thread-word)))
    (local.set $tmp (call $gl32 (local.get $addr)))
    (call $gs32 (local.get $addr) (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 2)))))
    (i32.store (i32.add (global.get $reg_base) (i32.shl (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 2))) (local.get $tmp))
    (dispatch-next))

  ;; 234: INC r8
  (func $th_inc_r8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $old i32) (local $r i32)
    (local.set $old (call $get_reg8 (local.get $op)))
    (local.set $r (i32.and (i32.add (local.get $old) (i32.const 1)) (i32.const 0xFF)))
    (call $set_reg8 (local.get $op) (local.get $r))
    (call $set_flags_inc (local.get $old) (local.get $r))
    (global.set $flag_sign_shift (i32.const 7)) (dispatch-next))
  ;; 235: DEC r8
  (func $th_dec_r8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $old i32) (local $r i32)
    (local.set $old (call $get_reg8 (local.get $op)))
    (local.set $r (i32.and (i32.sub (local.get $old) (i32.const 1)) (i32.const 0xFF)))
    (call $set_reg8 (local.get $op) (local.get $r))
    (call $set_flags_dec (local.get $old) (local.get $r))
    (global.set $flag_sign_shift (i32.const 7)) (dispatch-next))
  ;; 236: MOV r16, imm16 — preserves upper 16 bits
  (func $th_mov_r16_i16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $imm i32)
    (local.set $imm (i32.and (read-thread-word) (i32.const 0xFFFF)))
    (i32.store16 (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (local.get $imm))
    (dispatch-next))
  ;; 237: XCHG [addr], r8
  (func $th_xchg_m8_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $tmp i32)
    (local.set $addr (call $read_addr))
    (local.set $tmp (call $gl8 (local.get $addr)))
    (call $gs8 (local.get $addr) (call $get_reg8 (local.get $op)))
    (call $set_reg8 (local.get $op) (local.get $tmp))
    (dispatch-next))
  ;; 238: XCHG [base+disp], r8
  (func $th_xchg_m8_r_ro (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $tmp i32)
    (local.set $addr (i32.add (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))) (read-thread-word)))
    (local.set $tmp (call $gl8 (local.get $addr)))
    (call $gs8 (local.get $addr) (call $get_reg8 (i32.shr_u (local.get $op) (i32.const 4))))
    (call $set_reg8 (i32.shr_u (local.get $op) (i32.const 4)) (local.get $tmp))
    (dispatch-next))

  ;; 270: XCHG [addr], r16 (op=reg, addr in next word)
  (func $th_xchg_m16_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $tmp i32)
    (local.set $addr (call $read_addr))
    (local.set $tmp (call $gl16 (local.get $addr)))
    (call $gs16 (local.get $addr) (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))) (i32.const 0xFFFF)))
    (i32.store16 (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (local.get $tmp))
    (dispatch-next))
  ;; 271: XCHG [base+disp], r16 (op=reg<<4|base, disp in word)
  (func $th_xchg_m16_r_ro (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $tmp i32) (local $reg i32)
    (local.set $reg (i32.shr_u (local.get $op) (i32.const 4)))
    (local.set $addr (i32.add (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))) (read-thread-word)))
    (local.set $tmp (call $gl16 (local.get $addr)))
    (call $gs16 (local.get $addr) (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $reg) (i32.const 2)))) (i32.const 0xFFFF)))
    (i32.store16 (i32.add (global.get $reg_base) (i32.shl (local.get $reg) (i32.const 2))) (local.get $tmp))
    (dispatch-next))

  ;; 272: XCHG r16, r16 (op=r1<<4|r2, preserves upper 16 bits)
  (func $th_xchg_r16_r16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $r1 i32) (local $r2 i32) (local $a i32) (local $b i32)
    (local.set $r1 (i32.shr_u (local.get $op) (i32.const 4)))
    (local.set $r2 (i32.and (local.get $op) (i32.const 0xF)))
    (local.set $a (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $r1) (i32.const 2)))) (i32.const 0xFFFF)))
    (local.set $b (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $r2) (i32.const 2)))) (i32.const 0xFFFF)))
    (i32.store16 (i32.add (global.get $reg_base) (i32.shl (local.get $r1) (i32.const 2))) (local.get $b))
    (i32.store16 (i32.add (global.get $reg_base) (i32.shl (local.get $r2) (i32.const 2))) (local.get $a))
    (dispatch-next))

  ;; 273: TEST [addr], r16 (op=reg, addr in next word)
  (func $th_test_m16_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (call $set_flags_logic (i32.and
      (i32.and (call $gl16 (call $read_addr)) (i32.const 0xFFFF))
      (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))) (i32.const 0xFFFF))))
    (global.set $flag_sign_shift (i32.const 15)) (dispatch-next))
  ;; 274: TEST [base+disp], r16 (op=reg<<4|base, disp in word)
  (func $th_test_m16_r_ro (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32)
    (local.set $addr (call $ea_from_op (local.get $op)))
    (call $set_flags_logic (i32.and
      (i32.and (call $gl16 (local.get $addr)) (i32.const 0xFFFF))
      (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 0xF)) (i32.const 2)))) (i32.const 0xFFFF))))
    (global.set $flag_sign_shift (i32.const 15)) (dispatch-next))
  ;; 275: TEST [addr], imm16 (addr+imm in next words)
  (func $th_test_m16_i (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local.set $addr (call $read_addr))
    (call $set_flags_logic (i32.and
      (i32.and (call $gl16 (local.get $addr)) (i32.const 0xFFFF))
      (i32.and (read-thread-word) (i32.const 0xFFFF))))
    (global.set $flag_sign_shift (i32.const 15)) (dispatch-next))
  ;; 276: TEST [base+disp], imm16 (op=base, disp+imm in words)
  (func $th_test_m16_i_ro (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32)
    (local.set $addr (call $ea_from_op (local.get $op)))
    (call $set_flags_logic (i32.and
      (i32.and (call $gl16 (local.get $addr)) (i32.const 0xFFFF))
      (i32.and (read-thread-word) (i32.const 0xFFFF))))
    (global.set $flag_sign_shift (i32.const 15)) (dispatch-next))

  ;; 277: CMPXCHG r/m16, r16 (same encoding as th_cmpxchg: reg=0x80|dst<<4|src, mem=src_reg+addr)
  (func $th_cmpxchg16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $dst_val i32) (local $src_reg i32) (local $addr i32) (local $ax16 i32)
    (local.set $ax16 (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFFFF)))
    (if (i32.ge_u (local.get $op) (i32.const 0x80))
      (then
        (local.set $op (i32.and (local.get $op) (i32.const 0x7F)))
        (local.set $dst_val (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 2)))) (i32.const 0xFFFF)))
        (local.set $src_reg (i32.and (local.get $op) (i32.const 0xF)))
        (if (i32.eq (local.get $ax16) (local.get $dst_val))
          (then
            (call $set_flags_sub (local.get $ax16) (local.get $dst_val) (i32.const 0))
            (global.set $flag_sign_shift (i32.const 15))
            (call $set_reg16 (i32.shr_u (local.get $op) (i32.const 4))
              (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $src_reg) (i32.const 2)))) (i32.const 0xFFFF))))
          (else
            (call $set_flags_sub (local.get $ax16) (local.get $dst_val)
              (i32.and (i32.sub (local.get $ax16) (local.get $dst_val)) (i32.const 0xFFFF)))
            (global.set $flag_sign_shift (i32.const 15))
            (i32.store16 (global.get $reg_base) (local.get $dst_val)))))
      (else
        (local.set $src_reg (local.get $op))
        (local.set $addr (call $read_addr))
        (local.set $dst_val (i32.and (call $gl16 (local.get $addr)) (i32.const 0xFFFF)))
        (if (i32.eq (local.get $ax16) (local.get $dst_val))
          (then
            (call $set_flags_sub (local.get $ax16) (local.get $dst_val) (i32.const 0))
            (global.set $flag_sign_shift (i32.const 15))
            (call $gs16 (local.get $addr) (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $src_reg) (i32.const 2)))) (i32.const 0xFFFF))))
          (else
            (call $set_flags_sub (local.get $ax16) (local.get $dst_val)
              (i32.and (i32.sub (local.get $ax16) (local.get $dst_val)) (i32.const 0xFFFF)))
            (global.set $flag_sign_shift (i32.const 15))
            (i32.store16 (global.get $reg_base) (local.get $dst_val))))))
    (dispatch-next))

  ;; Byte XADD shares handler 278 using bit 8 as a width marker.
  ;; Read both operands before writing either, including AL/AH aliases.
  (func $xadd8 (param $op i32)
    (local $dst i32) (local $src i32) (local $old i32) (local $sum i32) (local $addr i32)
    (local.set $src (i32.and (local.get $op) (i32.const 7)))
    (local.set $dst (i32.and (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 7)))
    (if (i32.ge_u (local.get $op) (i32.const 0x80))
      (then (local.set $old (call $get_reg8 (local.get $dst))))
      (else
        (local.set $addr (call $read_addr))
        (local.set $old (call $gl8 (local.get $addr)))))
    (local.set $sum (i32.and (i32.add (local.get $old) (call $get_reg8 (local.get $src))) (i32.const 0xFF)))
    (call $set_flags_add (local.get $old) (call $get_reg8 (local.get $src)) (local.get $sum))
    (global.set $flag_sign_shift (i32.const 7))
    (call $set_reg8 (local.get $src) (local.get $old))
    (if (i32.ge_u (local.get $op) (i32.const 0x80))
      (then (call $set_reg8 (local.get $dst) (local.get $sum)))
      (else (call $gs8 (local.get $addr) (local.get $sum)))))

  ;; 278: XADD r/m16, r16 (reg=0x80|dst<<4|src, mem=src_reg+addr); bit 8 selects byte.
  (func $th_xadd16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $dst_val i32) (local $src_reg i32) (local $sum i32) (local $addr i32)
    (if (i32.and (local.get $op) (i32.const 0x100))
      (then
        (call $xadd8 (i32.and (local.get $op) (i32.const 0xFF)))
        (dispatch-next)))
    (if (i32.ge_u (local.get $op) (i32.const 0x80))
      (then
        (local.set $op (i32.and (local.get $op) (i32.const 0x7F)))
        (local.set $src_reg (i32.and (local.get $op) (i32.const 0xF)))
        (local.set $dst_val (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 2)))) (i32.const 0xFFFF)))
        (local.set $sum (i32.and (i32.add (local.get $dst_val) (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $src_reg) (i32.const 2)))) (i32.const 0xFFFF))) (i32.const 0xFFFF)))
        (call $set_flags_add (local.get $dst_val) (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $src_reg) (i32.const 2)))) (i32.const 0xFFFF)) (local.get $sum))
        (global.set $flag_sign_shift (i32.const 15))
        (call $set_reg16 (local.get $src_reg) (local.get $dst_val))
        (call $set_reg16 (i32.shr_u (local.get $op) (i32.const 4)) (local.get $sum)))
      (else
        (local.set $src_reg (local.get $op))
        (local.set $addr (call $read_addr))
        (local.set $dst_val (i32.and (call $gl16 (local.get $addr)) (i32.const 0xFFFF)))
        (local.set $sum (i32.and (i32.add (local.get $dst_val) (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $src_reg) (i32.const 2)))) (i32.const 0xFFFF))) (i32.const 0xFFFF)))
        (call $set_flags_add (local.get $dst_val) (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $src_reg) (i32.const 2)))) (i32.const 0xFFFF)) (local.get $sum))
        (global.set $flag_sign_shift (i32.const 15))
        (call $set_reg16 (local.get $src_reg) (local.get $dst_val))
        (call $gs16 (local.get $addr) (local.get $sum))))
    (dispatch-next))

  ;; 279: TEST r16, imm16 (op=reg, imm in next word)
  (func $th_test_r16_i16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (call $set_flags_logic (i32.and
      (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))) (i32.const 0xFFFF))
      (i32.and (read-thread-word) (i32.const 0xFFFF))))
    (global.set $flag_sign_shift (i32.const 15)) (dispatch-next))

  ;; 239: MUL AL, r8 → AX = AL * r8 (unsigned)
  (func $th_mul8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $result i32)
    (local.set $result (i32.mul (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFF)) (call $get_reg8 (local.get $op))))
    (i32.store16 (global.get $reg_base) (local.get $result))
    (call $set_flags_mul (i32.ne (i32.and (local.get $result) (i32.const 0xFF00)) (i32.const 0)))
    (dispatch-next))
  ;; 240: IMUL AL, r8 → AX = AL * r8 (signed)
  (func $th_imul8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $result i32) (local $al_s i32) (local $src_s i32)
    (local.set $al_s (call $sign_ext8 (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFF))))
    (local.set $src_s (call $sign_ext8 (call $get_reg8 (local.get $op))))
    (local.set $result (i32.mul (local.get $al_s) (local.get $src_s)))
    (i32.store16 (global.get $reg_base) (local.get $result))
    (call $set_flags_mul (i32.ne (call $sign_ext8 (i32.and (local.get $result) (i32.const 0xFF))) (local.get $result)))
    (dispatch-next))
  ;; 241: DIV AX by r8 → AL=quotient, AH=remainder (unsigned)
  (func $th_div8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $dividend i32) (local $divisor i32) (local $quot i32)
    (local.set $dividend (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFFFF)))
    (local.set $divisor (call $get_reg8 (local.get $op)))
    (if (i32.eqz (local.get $divisor)) (then (call $raise_exception (i32.const 0xC0000094)) (return)))
    (local.set $quot (i32.div_u (local.get $dividend) (local.get $divisor)))
    (if (i32.gt_u (local.get $quot) (i32.const 0xFF)) (then (call $raise_exception (i32.const 0xC0000094)) (return)))
    ;; AL=quotient, AH=remainder
    (i32.store16 (global.get $reg_base) (i32.or (i32.and (local.get $quot) (i32.const 0xFF))
              (i32.shl (i32.rem_u (local.get $dividend) (local.get $divisor)) (i32.const 8))))
    (dispatch-next))
  ;; 242: IDIV AX by r8 → AL=quotient, AH=remainder (signed)
  (func $th_idiv8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $dividend i32) (local $divisor i32) (local $quot i32) (local $rem i32)
    ;; Sign-extend AX to 32-bit for division
    (local.set $dividend (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFFFF)))
    (if (i32.ge_u (local.get $dividend) (i32.const 0x8000))
      (then (local.set $dividend (i32.or (local.get $dividend) (i32.const 0xFFFF0000)))))
    (local.set $divisor (call $sign_ext8 (call $get_reg8 (local.get $op))))
    (if (i32.eqz (local.get $divisor)) (then (call $raise_exception (i32.const 0xC0000094)) (return)))
    (local.set $quot (i32.div_s (local.get $dividend) (local.get $divisor)))
    (local.set $rem (i32.rem_s (local.get $dividend) (local.get $divisor)))
    ;; #DE if quotient doesn't fit in signed byte
    (if (i32.or (i32.gt_s (local.get $quot) (i32.const 127)) (i32.lt_s (local.get $quot) (i32.const -128)))
      (then (call $raise_exception (i32.const 0xC0000094)) (return)))
    (i32.store16 (global.get $reg_base) (i32.or (i32.and (local.get $quot) (i32.const 0xFF))
              (i32.shl (i32.and (local.get $rem) (i32.const 0xFF)) (i32.const 8))))
    (dispatch-next))
  ;; 243: 8-bit MUL/DIV [addr] (op=type 0-3, addr next word)
  (func $th_muldiv_m8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $val i32) (local $addr i32) (local $result i32) (local $dividend i32) (local $divisor i32) (local $quot i32) (local $rem i32)
    ;; Segmented and indexed decodes place SIB_SENTINEL in this word after a
    ;; compute-EA handler has populated ea_temp. Read it through the shared
    ;; adapter, as every other memory-width group does; treating the sentinel
    ;; as an address made Win16 `mul byte [bp+disp]` multiply by unrelated data.
    (local.set $addr (call $read_addr))
    (local.set $val (call $gl8 (local.get $addr)))
    (if (i32.eq (local.get $op) (i32.const 0)) (then ;; MUL
      (local.set $result (i32.mul (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFF)) (local.get $val)))
      (i32.store16 (global.get $reg_base) (local.get $result))
      (call $set_flags_mul (i32.ne (i32.and (local.get $result) (i32.const 0xFF00)) (i32.const 0)))
      (dispatch-next)))
    (if (i32.eq (local.get $op) (i32.const 1)) (then ;; IMUL
      (local.set $result (i32.mul (call $sign_ext8 (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFF))) (call $sign_ext8 (local.get $val))))
      (i32.store16 (global.get $reg_base) (local.get $result))
      (call $set_flags_mul (i32.ne (call $sign_ext8 (i32.and (local.get $result) (i32.const 0xFF))) (local.get $result)))
      (dispatch-next)))
    (if (i32.eq (local.get $op) (i32.const 2)) (then ;; DIV
      (local.set $dividend (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFFFF)))
      (if (i32.eqz (local.get $val)) (then (call $raise_exception (i32.const 0xC0000094)) (return)))
      (local.set $quot (i32.div_u (local.get $dividend) (local.get $val)))
      (if (i32.gt_u (local.get $quot) (i32.const 0xFF)) (then (call $raise_exception (i32.const 0xC0000094)) (return)))
      (i32.store16 (global.get $reg_base) (i32.or (i32.and (local.get $quot) (i32.const 0xFF))
                (i32.shl (i32.rem_u (local.get $dividend) (local.get $val)) (i32.const 8))))
      (dispatch-next)))
    ;; IDIV
    (local.set $dividend (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFFFF)))
    (if (i32.ge_u (local.get $dividend) (i32.const 0x8000))
      (then (local.set $dividend (i32.or (local.get $dividend) (i32.const 0xFFFF0000)))))
    (local.set $divisor (call $sign_ext8 (local.get $val)))
    (if (i32.eqz (local.get $divisor)) (then (call $raise_exception (i32.const 0xC0000094)) (return)))
    (local.set $quot (i32.div_s (local.get $dividend) (local.get $divisor)))
    (local.set $rem (i32.rem_s (local.get $dividend) (local.get $divisor)))
    (if (i32.or (i32.gt_s (local.get $quot) (i32.const 127)) (i32.lt_s (local.get $quot) (i32.const -128)))
      (then (call $raise_exception (i32.const 0xC0000094)) (return)))
    (i32.store16 (global.get $reg_base) (i32.or (i32.and (local.get $quot) (i32.const 0xFF))
              (i32.shl (i32.and (local.get $rem) (i32.const 0xFF)) (i32.const 8))))
    (dispatch-next))
  ;; 244: 8-bit MUL/DIV [base+disp] (op=type<<4|base, disp next word)
  (func $th_muldiv_m8_ro (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $val i32) (local $addr i32) (local $mtype i32) (local $result i32) (local $dividend i32) (local $divisor i32) (local $quot i32) (local $rem i32)
    (local.set $addr (call $ea_from_op (local.get $op)))
    (local.set $mtype (i32.shr_u (local.get $op) (i32.const 4)))
    (local.set $val (call $gl8 (local.get $addr)))
    (if (i32.eq (local.get $mtype) (i32.const 0)) (then ;; MUL
      (local.set $result (i32.mul (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFF)) (local.get $val)))
      (i32.store16 (global.get $reg_base) (local.get $result))
      (call $set_flags_mul (i32.ne (i32.and (local.get $result) (i32.const 0xFF00)) (i32.const 0)))
      (dispatch-next)))
    (if (i32.eq (local.get $mtype) (i32.const 1)) (then ;; IMUL
      (local.set $result (i32.mul (call $sign_ext8 (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFF))) (call $sign_ext8 (local.get $val))))
      (i32.store16 (global.get $reg_base) (local.get $result))
      (call $set_flags_mul (i32.ne (call $sign_ext8 (i32.and (local.get $result) (i32.const 0xFF))) (local.get $result)))
      (dispatch-next)))
    (if (i32.eq (local.get $mtype) (i32.const 2)) (then ;; DIV
      (local.set $dividend (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFFFF)))
      (if (i32.eqz (local.get $val)) (then (call $raise_exception (i32.const 0xC0000094)) (return)))
      (local.set $quot (i32.div_u (local.get $dividend) (local.get $val)))
      (if (i32.gt_u (local.get $quot) (i32.const 0xFF)) (then (call $raise_exception (i32.const 0xC0000094)) (return)))
      (i32.store16 (global.get $reg_base) (i32.or (i32.and (local.get $quot) (i32.const 0xFF))
                (i32.shl (i32.rem_u (local.get $dividend) (local.get $val)) (i32.const 8))))
      (dispatch-next)))
    ;; IDIV
    (local.set $dividend (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFFFF)))
    (if (i32.ge_u (local.get $dividend) (i32.const 0x8000))
      (then (local.set $dividend (i32.or (local.get $dividend) (i32.const 0xFFFF0000)))))
    (local.set $divisor (call $sign_ext8 (local.get $val)))
    (if (i32.eqz (local.get $divisor)) (then (call $raise_exception (i32.const 0xC0000094)) (return)))
    (local.set $quot (i32.div_s (local.get $dividend) (local.get $divisor)))
    (local.set $rem (i32.rem_s (local.get $dividend) (local.get $divisor)))
    (if (i32.or (i32.gt_s (local.get $quot) (i32.const 127)) (i32.lt_s (local.get $quot) (i32.const -128)))
      (then (call $raise_exception (i32.const 0xC0000094)) (return)))
    (i32.store16 (global.get $reg_base) (i32.or (i32.and (local.get $quot) (i32.const 0xFF))
              (i32.shl (i32.and (local.get $rem) (i32.const 0xFF)) (i32.const 8))))
    (dispatch-next))

  ;; 245: shift [base+disp] 8-bit (op=base, w1=disp, w2=shift_info)
  (func $th_shift_m8_ro (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $info i32) (local $stype i32) (local $count i32)
    (local.set $addr (call $ea_from_op (local.get $op)))
    (local.set $info (read-thread-word))
    (local.set $stype (i32.and (i32.shr_u (local.get $info) (i32.const 8)) (i32.const 7)))
    (local.set $count (i32.and (local.get $info) (i32.const 0xFF)))
    (if (i32.eq (local.get $count) (i32.const 0xFF)) (then (local.set $count (i32.and (i32.load offset=4 (global.get $reg_base)) (i32.const 31)))))
    (call $gs8 (local.get $addr) (call $do_shift8 (local.get $stype) (call $gl8 (local.get $addr)) (local.get $count)))
    (if (i32.and (i32.ge_u (local.get $stype) (i32.const 4))
                 (i32.ne (i32.and (local.get $count) (i32.const 31)) (i32.const 0)))
      (then (global.set $flag_sign_shift (i32.const 7))))
    (dispatch-next))
  ;; 246: shift [base+disp] 16-bit (op=base, w1=disp, w2=shift_info)
  (func $th_shift_m16_ro (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $info i32) (local $stype i32) (local $count i32)
    (local.set $addr (call $ea_from_op (local.get $op)))
    (local.set $info (read-thread-word))
    (local.set $stype (i32.and (i32.shr_u (local.get $info) (i32.const 8)) (i32.const 7)))
    (local.set $count (i32.and (local.get $info) (i32.const 0xFF)))
    (if (i32.eq (local.get $count) (i32.const 0xFF)) (then (local.set $count (i32.and (i32.load offset=4 (global.get $reg_base)) (i32.const 31)))))
    (call $gs16 (local.get $addr) (call $do_shift16 (local.get $stype) (call $gl16 (local.get $addr)) (local.get $count)))
    (if (i32.and (i32.ge_u (local.get $stype) (i32.const 4))
                 (i32.ne (i32.and (local.get $count) (i32.const 31)) (i32.const 0)))
      (then (global.set $flag_sign_shift (i32.const 15))))
    (dispatch-next))

  ;; 247: CMPSW single
  (func $th_cmpsw (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $a i32) (local $b i32)
    (local.set $a (call $gl16 (i32.add (i32.load offset=24 (global.get $reg_base)) (select (global.get $fs_base) (i32.const 0) (i32.and (local.get $op) (i32.const 2)))))) (local.set $b (call $gl16 (i32.load offset=28 (global.get $reg_base))))
    (call $set_flags_sub (local.get $a) (local.get $b) (i32.sub (local.get $a) (local.get $b)))
    (global.set $flag_sign_shift (i32.const 15))
    (if (global.get $df)
      (then (i32.store offset=24 (global.get $reg_base) (i32.sub (i32.load offset=24 (global.get $reg_base)) (i32.const 2)))
            (i32.store offset=28 (global.get $reg_base) (i32.sub (i32.load offset=28 (global.get $reg_base)) (i32.const 2))))
      (else (i32.store offset=24 (global.get $reg_base) (i32.add (i32.load offset=24 (global.get $reg_base)) (i32.const 2)))
            (i32.store offset=28 (global.get $reg_base) (i32.add (i32.load offset=28 (global.get $reg_base)) (i32.const 2)))))
    (dispatch-next))
  ;; 248: REP CMPSW (op=0 REPE, 1 REPNE)
  (func $th_rep_cmpsw (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $a i32) (local $b i32)
    (block $d (loop $l
      (br_if $d (i32.eqz (i32.load offset=4 (global.get $reg_base))))
      (local.set $a (call $gl16 (i32.add (i32.load offset=24 (global.get $reg_base)) (select (global.get $fs_base) (i32.const 0) (i32.and (local.get $op) (i32.const 2)))))) (local.set $b (call $gl16 (i32.load offset=28 (global.get $reg_base))))
      (call $set_flags_sub (local.get $a) (local.get $b) (i32.sub (local.get $a) (local.get $b)))
      (global.set $flag_sign_shift (i32.const 15))
      (if (global.get $df)
        (then (i32.store offset=24 (global.get $reg_base) (i32.sub (i32.load offset=24 (global.get $reg_base)) (i32.const 2)))
              (i32.store offset=28 (global.get $reg_base) (i32.sub (i32.load offset=28 (global.get $reg_base)) (i32.const 2))))
        (else (i32.store offset=24 (global.get $reg_base) (i32.add (i32.load offset=24 (global.get $reg_base)) (i32.const 2)))
              (i32.store offset=28 (global.get $reg_base) (i32.add (i32.load offset=28 (global.get $reg_base)) (i32.const 2)))))
      (i32.store offset=4 (global.get $reg_base) (i32.sub (i32.load offset=4 (global.get $reg_base)) (i32.const 1)))
      (if (i32.eqz (i32.and (local.get $op) (i32.const 1)))
        (then (br_if $d (i32.ne (local.get $a) (local.get $b))))
        (else (br_if $d (i32.eq (local.get $a) (local.get $b)))))
      (br $l))) (dispatch-next))
  ;; 249: SCASW single
  (func $th_scasw (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $a i32) (local $b i32)
    (local.set $a (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFFFF)))
    (local.set $b (call $gl16 (i32.load offset=28 (global.get $reg_base))))
    (call $set_flags_sub (local.get $a) (local.get $b) (i32.sub (local.get $a) (local.get $b)))
    (global.set $flag_sign_shift (i32.const 15))
    (if (global.get $df)
      (then (i32.store offset=28 (global.get $reg_base) (i32.sub (i32.load offset=28 (global.get $reg_base)) (i32.const 2))))
      (else (i32.store offset=28 (global.get $reg_base) (i32.add (i32.load offset=28 (global.get $reg_base)) (i32.const 2)))))
    (dispatch-next))
  ;; 250: REP SCASW (op=0 REPE, 1 REPNE)
  (func $th_rep_scasw (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $a i32) (local $b i32)
    (local.set $a (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFFFF)))
    (block $d (loop $l
      (br_if $d (i32.eqz (i32.load offset=4 (global.get $reg_base))))
      (local.set $b (call $gl16 (i32.load offset=28 (global.get $reg_base))))
      (call $set_flags_sub (local.get $a) (local.get $b) (i32.sub (local.get $a) (local.get $b)))
      (global.set $flag_sign_shift (i32.const 15))
      (if (global.get $df)
        (then (i32.store offset=28 (global.get $reg_base) (i32.sub (i32.load offset=28 (global.get $reg_base)) (i32.const 2))))
        (else (i32.store offset=28 (global.get $reg_base) (i32.add (i32.load offset=28 (global.get $reg_base)) (i32.const 2)))))
      (i32.store offset=4 (global.get $reg_base) (i32.sub (i32.load offset=4 (global.get $reg_base)) (i32.const 1)))
      (if (i32.eqz (local.get $op))
        (then (br_if $d (i32.ne (local.get $a) (local.get $b))))
        (else (br_if $d (i32.eq (local.get $a) (local.get $b)))))
      (br $l))) (dispatch-next))

  ;; 251: IMUL r16, r16, imm16 (op=dst<<4|src, imm next word)
  (func $th_imul_r16_r16_i (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $imm i32) (local $src_s i32) (local $imm_s i32) (local $full i32) (local $low i32)
    (local.set $imm (read-thread-word))
    (local.set $src_s (call $sign_ext16 (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))) (i32.const 0xFFFF))))
    (local.set $imm_s (call $sign_ext16 (i32.and (local.get $imm) (i32.const 0xFFFF))))
    (local.set $full (i32.mul (local.get $src_s) (local.get $imm_s)))
    (local.set $low (i32.and (local.get $full) (i32.const 0xFFFF)))
    (call $set_reg16 (i32.shr_u (local.get $op) (i32.const 4)) (local.get $low))
    ;; CF=OF=1 iff signed 16x16 product doesn't fit in signed 16
    (global.set $flag_op (i32.const 6))
    (global.set $flag_sign_shift (i32.const 15))
    (global.set $flag_b (i32.ne (local.get $full) (call $sign_ext16 (local.get $low))))
    (global.set $flag_res (local.get $low))
    (dispatch-next))

  ;; 252: CMPXCHG r/m8, r8 (same flag encoding as th_cmpxchg but 8-bit)
  (func $th_cmpxchg8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $dst_val i32) (local $src_reg i32) (local $addr i32) (local $al i32)
    (local.set $al (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFF)))
    (if (i32.ge_u (local.get $op) (i32.const 0x80))
      (then
        ;; Register mode: op = 0x80 | dst<<4 | src
        (local.set $op (i32.and (local.get $op) (i32.const 0x7F)))
        (local.set $dst_val (call $get_reg8 (i32.shr_u (local.get $op) (i32.const 4))))
        (local.set $src_reg (i32.and (local.get $op) (i32.const 0xF)))
        (if (i32.eq (local.get $al) (local.get $dst_val))
          (then
            (call $set_flags_sub (local.get $al) (local.get $dst_val) (i32.const 0))
            (global.set $flag_sign_shift (i32.const 7))
            (call $set_reg8 (i32.shr_u (local.get $op) (i32.const 4)) (call $get_reg8 (local.get $src_reg))))
          (else
            (call $set_flags_sub (local.get $al) (local.get $dst_val) (i32.sub (local.get $al) (local.get $dst_val)))
            (global.set $flag_sign_shift (i32.const 7))
            (i32.store8 (global.get $reg_base) (local.get $dst_val)))))
      (else
        ;; Memory mode: op = src_reg, next word = addr
        (local.set $src_reg (local.get $op))
        (local.set $addr (call $read_addr))
        (local.set $dst_val (call $gl8 (local.get $addr)))
        (if (i32.eq (local.get $al) (local.get $dst_val))
          (then
            (call $set_flags_sub (local.get $al) (local.get $dst_val) (i32.const 0))
            (global.set $flag_sign_shift (i32.const 7))
            (call $gs8 (local.get $addr) (call $get_reg8 (local.get $src_reg))))
          (else
            (call $set_flags_sub (local.get $al) (local.get $dst_val) (i32.sub (local.get $al) (local.get $dst_val)))
            (global.set $flag_sign_shift (i32.const 7))
            (i32.store8 (global.get $reg_base) (local.get $dst_val))))))
    (dispatch-next))

  ;; 253: PUSHF (16-bit)
  (func $th_pushf16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 2)))
    (call $gs16 (i32.load offset=16 (global.get $reg_base)) (i32.and (call $build_eflags) (i32.const 0xFFFF))) (dispatch-next))
  ;; 254: POPF (16-bit)
  (func $th_popf16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32);; POPF writes only the low 16 bits of EFLAGS, so the high half of
    ;; $eflags_extra (RF, VM, AC, VIF, VIP, ID) has to be carried through --
    ;; handing $load_eflags a bare 16-bit word would clear the ID bit that a
    ;; CPUID probe is in the middle of toggling.
    (call $load_user_eflags (i32.or
      (i32.and (global.get $eflags_extra) (i32.const 0xFFFF0000))
      (i32.and (call $gl16 (i32.load offset=16 (global.get $reg_base))) (i32.const 0xFFFF))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 2))) (dispatch-next))

  ;; 255: XCHG AX, r16 (preserves upper 16 of both regs)
  (func $th_xchg_ax_r16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $tmp i32)
    (local.set $tmp (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFFFF)))
    (i32.store16 (global.get $reg_base) (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))))
    (i32.store16 (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (local.get $tmp))
    (dispatch-next))

  ;; 256: CMOVcc r16, r16 (op=cc<<8|dst<<4|src)
  (func $th_cmovcc_rr16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (if (call $eval_cc (i32.shr_u (local.get $op) (i32.const 8)))
      (then
        (call $set_reg16 (i32.and (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 0xF))
                         (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))) (i32.const 0xFFFF)))))
    (dispatch-next))
  ;; 257: CMOVcc r16, [mem] (op=cc<<4|dst, addr next word)
  (func $th_cmovcc_rm16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $v i32)
    (local.set $v (call $gl16 (call $read_addr)))
    (if (call $eval_cc (i32.shr_u (local.get $op) (i32.const 4)))
      (then (call $set_reg16 (i32.and (local.get $op) (i32.const 0xF)) (local.get $v))))
    (dispatch-next))

  ;; SHLD/SHRD define SZP at the operand width and OF for count one as
  ;; the change in the destination sign bit. Raw mode keeps CF and OF
  ;; independently while deriving SZP from the actual result. Call only for
  ;; nonzero defined counts; zero must preserve the entire lazy flag record.
  ;; For counts above one the chosen OF value is architecturally undefined.
  (func $set_flags_double_shift (param $r i32) (param $dst i32)
                                (param $cf i32) (param $shift i32)
    (global.set $flag_op (i32.const 8))
    (global.set $flag_sign_shift (local.get $shift))
    (global.set $flag_res (local.get $r))
    (global.set $flag_a (local.get $cf))
    (global.set $flag_b
      (i32.and (i32.shr_u (i32.xor (local.get $dst) (local.get $r))
                           (local.get $shift)) (i32.const 1))))

  ;; 258: SHLD r16, r16, count (op=dst<<4|src, count next word)
  (func $th_shld16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $count i32) (local $encoded_count i32) (local $dst i32) (local $src i32) (local $d i32) (local $s i32) (local $r i32)
    (local.set $encoded_count (read-thread-word))
    (local.set $count (i32.and
      (select (i32.load offset=4 (global.get $reg_base)) (local.get $encoded_count)
        (i32.eq (local.get $encoded_count) (i32.const 0x100)))
      (i32.const 31)))
    (local.set $d (i32.shr_u (local.get $op) (i32.const 4)))
    (local.set $s (i32.and (local.get $op) (i32.const 0xF)))
    (local.set $dst (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $d) (i32.const 2)))) (i32.const 0xFFFF)))
    (local.set $src (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $s) (i32.const 2)))) (i32.const 0xFFFF)))
    (if (i32.and (i32.gt_u (local.get $count) (i32.const 0)) (i32.le_u (local.get $count) (i32.const 16))) (then
      (local.set $r (i32.and (i32.or (i32.shl (local.get $dst) (local.get $count))
                                     (i32.shr_u (local.get $src) (i32.sub (i32.const 16) (local.get $count)))) (i32.const 0xFFFF)))
      (call $set_reg16 (local.get $d) (local.get $r))
      (call $set_flags_double_shift (local.get $r) (local.get $dst)
        (i32.and (i32.shr_u (local.get $dst) (i32.sub (i32.const 16) (local.get $count))) (i32.const 1)) (i32.const 15))))
    (dispatch-next))
  ;; 259: SHRD r16, r16, count
  (func $th_shrd16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $count i32) (local $encoded_count i32) (local $dst i32) (local $src i32) (local $d i32) (local $s i32) (local $r i32)
    (local.set $encoded_count (read-thread-word))
    (local.set $count (i32.and
      (select (i32.load offset=4 (global.get $reg_base)) (local.get $encoded_count)
        (i32.eq (local.get $encoded_count) (i32.const 0x100)))
      (i32.const 31)))
    (local.set $d (i32.shr_u (local.get $op) (i32.const 4)))
    (local.set $s (i32.and (local.get $op) (i32.const 0xF)))
    (local.set $dst (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $d) (i32.const 2)))) (i32.const 0xFFFF)))
    (local.set $src (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $s) (i32.const 2)))) (i32.const 0xFFFF)))
    (if (i32.and (i32.gt_u (local.get $count) (i32.const 0)) (i32.le_u (local.get $count) (i32.const 16))) (then
      (local.set $r (i32.and (i32.or (i32.shr_u (local.get $dst) (local.get $count))
                                     (i32.shl (local.get $src) (i32.sub (i32.const 16) (local.get $count)))) (i32.const 0xFFFF)))
      (call $set_reg16 (local.get $d) (local.get $r))
      (call $set_flags_double_shift (local.get $r) (local.get $dst)
        (i32.and (i32.shr_u (local.get $dst) (i32.sub (local.get $count) (i32.const 1))) (i32.const 1)) (i32.const 15))))
    (dispatch-next))
  ;; 260: SHLD [mem], r16, count (op=src, addr+count in words)
  (func $th_shld16_m (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $count i32) (local $encoded_count i32) (local $dst i32) (local $src i32) (local $r i32)
    (local.set $addr (call $read_addr))
    (local.set $encoded_count (read-thread-word))
    (local.set $count (i32.and
      (select (i32.load offset=4 (global.get $reg_base)) (local.get $encoded_count)
        (i32.eq (local.get $encoded_count) (i32.const 0x100)))
      (i32.const 31)))
    (local.set $dst (call $gl16 (local.get $addr)))
    (local.set $src (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))) (i32.const 0xFFFF)))
    (if (i32.and (i32.gt_u (local.get $count) (i32.const 0)) (i32.le_u (local.get $count) (i32.const 16))) (then
      (local.set $r (i32.and (i32.or (i32.shl (local.get $dst) (local.get $count))
                                     (i32.shr_u (local.get $src) (i32.sub (i32.const 16) (local.get $count)))) (i32.const 0xFFFF)))
      (call $gs16 (local.get $addr) (local.get $r))
      (call $set_flags_double_shift (local.get $r) (local.get $dst)
        (i32.and (i32.shr_u (local.get $dst) (i32.sub (i32.const 16) (local.get $count))) (i32.const 1)) (i32.const 15))))
    (dispatch-next))
  ;; 261: SHRD [mem], r16, count
  (func $th_shrd16_m (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $count i32) (local $encoded_count i32) (local $dst i32) (local $src i32) (local $r i32)
    (local.set $addr (call $read_addr))
    (local.set $encoded_count (read-thread-word))
    (local.set $count (i32.and
      (select (i32.load offset=4 (global.get $reg_base)) (local.get $encoded_count)
        (i32.eq (local.get $encoded_count) (i32.const 0x100)))
      (i32.const 31)))
    (local.set $dst (call $gl16 (local.get $addr)))
    (local.set $src (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))) (i32.const 0xFFFF)))
    (if (i32.and (i32.gt_u (local.get $count) (i32.const 0)) (i32.le_u (local.get $count) (i32.const 16))) (then
      (local.set $r (i32.and (i32.or (i32.shr_u (local.get $dst) (local.get $count))
                                     (i32.shl (local.get $src) (i32.sub (i32.const 16) (local.get $count)))) (i32.const 0xFFFF)))
      (call $gs16 (local.get $addr) (local.get $r))
      (call $set_flags_double_shift (local.get $r) (local.get $dst)
        (i32.and (i32.shr_u (local.get $dst) (i32.sub (local.get $count) (i32.const 1))) (i32.const 1)) (i32.const 15))))
    (dispatch-next))

  ;; 262: BSF r16, r16 (op=dst<<4|src)
  (func $th_bsf16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $src i32) (local $i i32)
    (local.set $src (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))) (i32.const 0xFFFF)))
    (if (i32.eqz (local.get $src))
      (then (call $set_flags_logic (i32.const 0)))
      (else
        (local.set $i (i32.const 0))
        (block $d (loop $l
          (br_if $d (i32.and (i32.shr_u (local.get $src) (local.get $i)) (i32.const 1)))
          (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $l)))
        (call $set_reg16 (i32.shr_u (local.get $op) (i32.const 4)) (local.get $i))
        (call $set_flags_logic (i32.const 1))))
    (dispatch-next))
  ;; 263: BSR r16, r16
  (func $th_bsr16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $src i32) (local $i i32)
    (local.set $src (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))) (i32.const 0xFFFF)))
    (if (i32.eqz (local.get $src))
      (then (call $set_flags_logic (i32.const 0)))
      (else
        (local.set $i (i32.const 15))
        (block $d (loop $l
          (br_if $d (i32.and (i32.shr_u (local.get $src) (local.get $i)) (i32.const 1)))
          (local.set $i (i32.sub (local.get $i) (i32.const 1))) (br $l)))
        (call $set_reg16 (i32.shr_u (local.get $op) (i32.const 4)) (local.get $i))
        (call $set_flags_logic (i32.const 1))))
    (dispatch-next))
  ;; 264: BSF r16, [mem] (op=dst, addr next word)
  (func $th_bsf16_m (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $src i32) (local $i i32)
    (local.set $src (call $gl16 (call $read_addr)))
    (if (i32.eqz (local.get $src))
      (then (call $set_flags_logic (i32.const 0)))
      (else
        (local.set $i (i32.const 0))
        (block $d (loop $l
          (br_if $d (i32.and (i32.shr_u (local.get $src) (local.get $i)) (i32.const 1)))
          (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $l)))
        (call $set_reg16 (local.get $op) (local.get $i))
        (call $set_flags_logic (i32.const 1))))
    (dispatch-next))
  ;; 265: BSR r16, [mem]
  (func $th_bsr16_m (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $src i32) (local $i i32)
    (local.set $src (call $gl16 (call $read_addr)))
    (if (i32.eqz (local.get $src))
      (then (call $set_flags_logic (i32.const 0)))
      (else
        (local.set $i (i32.const 15))
        (block $d (loop $l
          (br_if $d (i32.and (i32.shr_u (local.get $src) (local.get $i)) (i32.const 1)))
          (local.set $i (i32.sub (local.get $i) (i32.const 1))) (br $l)))
        (call $set_reg16 (local.get $op) (local.get $i))
        (call $set_flags_logic (i32.const 1))))
    (dispatch-next))

  ;; 266: CALL rel16 — push 16-bit return addr, jump to 16-bit target
  (func $th_call_rel16 (param $op i32)
    (local $target i32) (call $pending_gap)
    (local.set $target (read-thread-word))
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 2)))
    (call $gs16 (i32.load offset=16 (global.get $reg_base)) (i32.and (local.get $op) (i32.const 0xFFFF)))
    (global.set $eip (local.get $target)))

  ;; 267: PUSH [addr] 16-bit
  (func $th_push_m16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $v i32) (local.set $v (call $gl16 (call $read_addr)))
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 2)))
    (call $gs16 (i32.load offset=16 (global.get $reg_base)) (local.get $v)) (dispatch-next))
  ;; 268: POP [addr] 16-bit
  (func $th_pop_m16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local.set $addr (call $read_addr))
    (call $gs16 (local.get $addr) (call $gl16 (i32.load offset=16 (global.get $reg_base))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 2))) (dispatch-next))
  ;; 269: PUSH [base+disp] 16-bit (op=base, disp next word)
  (func $th_push_m16_ro (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $v i32) (local.set $v (call $gl16 (call $ea_from_op (local.get $op))))
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 2)))
    (call $gs16 (i32.load offset=16 (global.get $reg_base)) (local.get $v)) (dispatch-next))

  ;; --- TEST ---
  (func $th_test_r_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (if (global.get $handler_hist_enabled)
      (then
        (call $branch_hist_set (i32.const 2)
          (i32.or
            (i32.shl (i32.and (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 7)) (i32.const 3))
            (i32.and (local.get $op) (i32.const 7))))))
    (call $set_flags_logic (i32.and
      (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 2))))
      (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2))))))
    (dispatch-next))
  (func $th_test_r_i32 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (call $set_flags_logic (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))) (read-thread-word))) (dispatch-next))
  (func $th_test_m32_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (call $set_flags_logic (i32.and (call $gl32 (call $read_addr)) (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))))) (dispatch-next))
  (func $th_test_m32_i32 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local.set $addr (call $read_addr))
    (call $set_flags_logic (i32.and (call $gl32 (local.get $addr)) (read-thread-word))) (dispatch-next))

  ;; --- TEST byte ---
  (func $th_test_r8_r8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (call $set_flags_logic (i32.and
      (call $get_reg8 (i32.shr_u (local.get $op) (i32.const 4)))
      (call $get_reg8 (i32.and (local.get $op) (i32.const 0xF)))))
    (global.set $flag_sign_shift (i32.const 7)) (dispatch-next))
  ;; 217: TEST r8, imm8 — operand=byte_reg index, imm in next word
  (func $th_test_r8_i (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (call $set_flags_logic (i32.and (call $get_reg8 (local.get $op)) (read-thread-word)))
    (global.set $flag_sign_shift (i32.const 7)) (dispatch-next))
  (func $th_test_m8_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (call $set_flags_logic (i32.and (call $gl8 (call $read_addr)) (call $get_reg8 (local.get $op))))
    (global.set $flag_sign_shift (i32.const 7)) (dispatch-next))
  (func $th_test_m8_r_ro (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32)
    (local.set $addr (i32.add (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))) (read-thread-word)))
    (call $set_flags_logic (i32.and (call $gl8 (local.get $addr)) (call $get_reg8 (i32.shr_u (local.get $op) (i32.const 4)))))
    (global.set $flag_sign_shift (i32.const 7)) (dispatch-next))

  ;; --- Byte register-register ALU (op = alu_op<<8 | dst<<4 | src) ---
  (func $th_alu_r8_r8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $alu i32) (local $d i32) (local $s i32) (local $a i32) (local $b i32) (local $r i32)
    (local.set $alu (i32.shr_u (local.get $op) (i32.const 8)))
    (local.set $d (i32.and (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 0xF)))
    (local.set $s (i32.and (local.get $op) (i32.const 0xF)))
    (local.set $a (call $get_reg8 (local.get $d)))
    (local.set $b (call $get_reg8 (local.get $s)))
    (block $done (block $cmp (block $xor (block $sub (block $and (block $sbb (block $adc (block $or (block $add
      (br_table $add $or $adc $sbb $and $sub $xor $cmp (local.get $alu)))
    ;; 0: ADD (after $add block end)
    (local.set $r (i32.and (i32.add (local.get $a) (local.get $b)) (i32.const 0xFF)))
    (call $set_reg8 (local.get $d) (local.get $r))
    (call $set_flags_add (local.get $a) (local.get $b) (local.get $r)) (br $done)
    ) ;; 1: OR (after $or block end)
    (local.set $r (i32.or (local.get $a) (local.get $b)))
    (call $set_reg8 (local.get $d) (local.get $r))
    (call $set_flags_logic (local.get $r)) (br $done)
    ) ;; end $adc — ADC case
    (call $set_reg8 (local.get $d) (call $do_adc_sbb (i32.const 0)
      (local.get $a) (local.get $b) (i32.const 255) (i32.const 7)))
    (br $done)) ;; end $sbb — SBB case
    (call $set_reg8 (local.get $d) (call $do_adc_sbb (i32.const 1)
      (local.get $a) (local.get $b) (i32.const 255) (i32.const 7)))
    (br $done)) ;; end $and — AND case
    (local.set $r (i32.and (local.get $a) (local.get $b)))
    (call $set_reg8 (local.get $d) (local.get $r))
    (call $set_flags_logic (local.get $r)) (br $done)
    ) ;; end $sub — SUB case
    (local.set $r (i32.and (i32.sub (local.get $a) (local.get $b)) (i32.const 0xFF)))
    (call $set_reg8 (local.get $d) (local.get $r))
    (call $set_flags_sub (local.get $a) (local.get $b) (local.get $r)) (br $done)
    ) ;; end $xor — XOR case
    (local.set $r (i32.xor (local.get $a) (local.get $b)))
    (call $set_reg8 (local.get $d) (local.get $r))
    (call $set_flags_logic (local.get $r)) (br $done)
    ) ;; end $cmp — CMP case
    (local.set $r (i32.and (i32.sub (local.get $a) (local.get $b)) (i32.const 0xFF)))
    (call $set_flags_sub (local.get $a) (local.get $b) (local.get $r))
    ) ;; end $done
    (global.set $flag_sign_shift (i32.const 7))
    (dispatch-next))

  ;; --- Byte register-immediate ALU (op = alu_op<<8 | reg, imm in next word) ---
  (func $th_alu_r8_i8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $alu i32) (local $reg i32) (local $a i32) (local $b i32) (local $r i32)
    (local.set $alu (i32.shr_u (local.get $op) (i32.const 8)))
    (local.set $reg (i32.and (local.get $op) (i32.const 0xF)))
    (local.set $a (call $get_reg8 (local.get $reg)))
    (local.set $b (i32.and (read-thread-word) (i32.const 0xFF)))
    (block $done (block $cmp (block $xor (block $sub (block $and (block $sbb (block $adc (block $or (block $add
      (br_table $add $or $adc $sbb $and $sub $xor $cmp (local.get $alu)))
    ;; 0: ADD
    (local.set $r (i32.and (i32.add (local.get $a) (local.get $b)) (i32.const 0xFF)))
    (call $set_reg8 (local.get $reg) (local.get $r))
    (call $set_flags_add (local.get $a) (local.get $b) (local.get $r)) (br $done)
    )
    (local.set $r (i32.or (local.get $a) (local.get $b)))
    (call $set_reg8 (local.get $reg) (local.get $r))
    (call $set_flags_logic (local.get $r)) (br $done)
    )
    (call $set_reg8 (local.get $reg) (call $do_adc_sbb (i32.const 0)
      (local.get $a) (local.get $b) (i32.const 255) (i32.const 7)))
    (br $done))
    (call $set_reg8 (local.get $reg) (call $do_adc_sbb (i32.const 1)
      (local.get $a) (local.get $b) (i32.const 255) (i32.const 7)))
    (br $done))
    (local.set $r (i32.and (local.get $a) (local.get $b)))
    (call $set_reg8 (local.get $reg) (local.get $r))
    (call $set_flags_logic (local.get $r)) (br $done)
    )
    (local.set $r (i32.and (i32.sub (local.get $a) (local.get $b)) (i32.const 0xFF)))
    (call $set_reg8 (local.get $reg) (local.get $r))
    (call $set_flags_sub (local.get $a) (local.get $b) (local.get $r)) (br $done)
    )
    (local.set $r (i32.xor (local.get $a) (local.get $b)))
    (call $set_reg8 (local.get $reg) (local.get $r))
    (call $set_flags_logic (local.get $r)) (br $done)
    )
    (local.set $r (i32.and (i32.sub (local.get $a) (local.get $b)) (i32.const 0xFF)))
    (call $set_flags_sub (local.get $a) (local.get $b) (local.get $r))
    )
    (global.set $flag_sign_shift (i32.const 7))
    (dispatch-next))

  ;; --- Byte MOV reg8, reg8 ---
  ;; Low byte is dst<<4 | src. Bit 8 means the decoder fused a second
  ;; adjacent register-only byte MOV, encoded as (dst<<4 | src) << 9.
  ;; Neither instruction changes flags, so executing the exact pair here is
  ;; indistinguishable while saving one threaded-handler dispatch.
  (func $th_mov_r8_r8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (call $set_reg8
      (i32.and (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 0xF))
      (call $get_reg8 (i32.and (local.get $op) (i32.const 0xF))))
    (if (i32.and (local.get $op) (i32.const 0x100))
      (then
        (call $set_reg8
          (i32.and (i32.shr_u (local.get $op) (i32.const 13)) (i32.const 0xF))
          (call $get_reg8
            (i32.and (i32.shr_u (local.get $op) (i32.const 9)) (i32.const 0xF))))))
    (dispatch-next))

  ;; --- Byte MOV reg8, imm8 (op = reg, imm in next word) ---
  (func $th_mov_r8_i8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (call $set_reg8 (local.get $op) (i32.and (read-thread-word) (i32.const 0xFF))) (dispatch-next))

  ;; --- MOV memory-immediate ---
  (func $th_mov_m32_i32 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local.set $addr (call $read_addr))
    (call $gs32 (local.get $addr) (read-thread-word)) (dispatch-next))
  (func $th_mov_m8_i8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (call $gs8 (call $read_addr) (local.get $op)) (dispatch-next))

  ;; --- MOVZX / MOVSX ---
  (func $th_movzx8 (param $op i32) (local $nx_fn i32) (local $nx_op i32) (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (call $gl8 (call $read_addr))) (dispatch-next))
  (func $th_movsx8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $v i32) (local.set $v (call $gl8 (call $read_addr)))
    (if (i32.ge_u (local.get $v) (i32.const 0x80))
      (then (local.set $v (i32.or (local.get $v) (i32.const 0xFFFFFF00)))))
    (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (local.get $v)) (dispatch-next))
  (func $th_movzx16 (param $op i32) (local $nx_fn i32) (local $nx_op i32) (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (call $gl16 (call $read_addr))) (dispatch-next))
  (func $th_movsx16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $v i32) (local.set $v (call $gl16 (call $read_addr)))
    (if (i32.ge_u (local.get $v) (i32.const 0x8000))
      (then (local.set $v (i32.or (local.get $v) (i32.const 0xFFFF0000)))))
    (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (local.get $v)) (dispatch-next))

  ;; --- CMPXCHG/XADD/CPUID ---
  (func $th_cmpxchg (param $op i32)
     (local $nx_fn i32) (local $nx_op i32);; Register mode: op = 0x80 | dst<<4 | src
    ;; Memory mode: op = src_reg, next word = addr
    (local $dst_val i32) (local $src_reg i32) (local $addr i32) (local $is_mem i32)
    (if (i32.ge_u (local.get $op) (i32.const 0x80))
      (then
        ;; Register mode: op = 0x80 | dst<<4 | src
        (local.set $op (i32.and (local.get $op) (i32.const 0x7F)))
        (local.set $dst_val (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 2)))))
        (local.set $src_reg (i32.and (local.get $op) (i32.const 0xF)))
        (if (i32.eq (i32.load offset=0 (global.get $reg_base)) (local.get $dst_val))
          (then
            (call $set_flags_sub (i32.load offset=0 (global.get $reg_base)) (local.get $dst_val) (i32.const 0))
            (i32.store (i32.add (global.get $reg_base) (i32.shl (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 2))) (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $src_reg) (i32.const 2))))))
          (else
            (call $set_flags_sub (i32.load offset=0 (global.get $reg_base)) (local.get $dst_val) (i32.sub (i32.load offset=0 (global.get $reg_base)) (local.get $dst_val)))
            (i32.store offset=0 (global.get $reg_base) (local.get $dst_val)))))
      (else
        ;; Memory mode: op=src_reg, next word=addr
        (local.set $src_reg (local.get $op))
        (local.set $addr (call $read_addr))
        (local.set $dst_val (call $gl32 (local.get $addr)))
        (if (i32.eq (i32.load offset=0 (global.get $reg_base)) (local.get $dst_val))
          (then
            (call $set_flags_sub (i32.load offset=0 (global.get $reg_base)) (local.get $dst_val) (i32.const 0))
            (call $gs32 (local.get $addr) (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $src_reg) (i32.const 2))))))
          (else
            (call $set_flags_sub (i32.load offset=0 (global.get $reg_base)) (local.get $dst_val) (i32.sub (i32.load offset=0 (global.get $reg_base)) (local.get $dst_val)))
            (i32.store offset=0 (global.get $reg_base) (local.get $dst_val))))))
    (dispatch-next))

  (func $th_xadd (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $dst_val i32) (local $src_reg i32) (local $sum i32) (local $addr i32)
    (if (i32.ge_u (local.get $op) (i32.const 0x80))
      (then
        (local.set $op (i32.and (local.get $op) (i32.const 0x7F)))
        (local.set $src_reg (i32.and (local.get $op) (i32.const 0xF)))
        (local.set $dst_val (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 2)))))
        (local.set $sum (i32.add (local.get $dst_val) (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $src_reg) (i32.const 2))))))
        (call $set_flags_add (local.get $dst_val) (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $src_reg) (i32.const 2)))) (local.get $sum))
        (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $src_reg) (i32.const 2))) (local.get $dst_val))
        (i32.store (i32.add (global.get $reg_base) (i32.shl (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 2))) (local.get $sum)))
      (else
        (local.set $src_reg (local.get $op))
        (local.set $addr (call $read_addr))
        (local.set $dst_val (call $gl32 (local.get $addr)))
        (local.set $sum (i32.add (local.get $dst_val) (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $src_reg) (i32.const 2))))))
        (call $set_flags_add (local.get $dst_val) (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $src_reg) (i32.const 2)))) (local.get $sum))
        (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $src_reg) (i32.const 2))) (local.get $dst_val))
        (call $gs32 (local.get $addr) (local.get $sum))))
    (dispatch-next))

  (func $th_cpuid (param $op i32)
     (local $nx_fn i32) (local $nx_op i32);; Minimal CPUID: return "GenuineIntel" for leaf 0, basic features for leaf 1
    (if (i32.eqz (i32.load offset=0 (global.get $reg_base)))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 1))      ;; max leaf = 1
        (i32.store offset=12 (global.get $reg_base) (i32.const 0x756E6547)) ;; "Genu"
        (i32.store offset=8 (global.get $reg_base) (i32.const 0x49656E69)) ;; "ineI"
        (i32.store offset=4 (global.get $reg_base) (i32.const 0x6C65746E))) ;; "ntel"
      (else
        (if (i32.eq (i32.load offset=0 (global.get $reg_base)) (i32.const 1))
          (then
            ;; CPU features are separately switchable so measured apps can opt
            ;; into SSE without changing the default personality. Advertising
            ;; SIMD on the 486DX signature we
            ;; used to report would be self-contradictory -- detection code
            ;; commonly gates on family >= 5 before it even looks at the feature
            ;; bits -- so the MMX personality names the part whose feature set
            ;; matches what we execute. That is a Pentium II, not the P55C we
            ;; first claimed: we implement CMOV, which is a family 6 addition,
            ;; and a family 5 signature carrying the CMOV bit describes a CPU
            ;; that never shipped.
            ;; The feature word names what the interpreter actually executes.
            ;; TSC (bit 4) is only honest because $th_rdtsc returns a real
            ;; monotonic counter; while RDTSC was a mov-zero stub this bit had
            ;; to stay clear, since an app that calibrates with it would divide
            ;; by a zero delta. CX8 (8) is CMPXCHG8B and CMOV (15) is CMOVcc,
            ;; both decoded in 07-decoder.wat. No extended leaves are exposed,
            ;; which continues to deny 3DNow.
            (if (i32.or (global.get $cpu_mmx_enable) (global.get $cpu_sse_enable))
              (then
                (i32.store offset=0 (global.get $reg_base) (select (i32.const 0x00000673) ;; family 6, model 7 (Pentium III / SSE)
                          (i32.const 0x00000633) ;; family 6, model 3 (Pentium II)
                          (i32.ne (global.get $cpu_sse_enable) (i32.const 0))))
                (i32.store offset=8 (global.get $reg_base) (i32.or (i32.const 0x00008111) ;; FPU|TSC|CX8|CMOV
                    (i32.or
                      (i32.shl (i32.ne (global.get $cpu_mmx_enable) (i32.const 0)) (i32.const 23))
                      (i32.shl (i32.ne (global.get $cpu_sse_enable) (i32.const 0)) (i32.const 25))))))
              (else
                (i32.store offset=0 (global.get $reg_base) (i32.const 0x00000480)) ;; family 4, model 8 (486DX)
                (i32.store offset=8 (global.get $reg_base) (i32.const 0x00000001)))) ;; FPU present bit (so CRT init passes)
            (i32.store offset=12 (global.get $reg_base) (i32.const 0))
            (i32.store offset=4 (global.get $reg_base) (i32.const 0)))
          (else
            (i32.store offset=0 (global.get $reg_base) (i32.const 0))
            (i32.store offset=12 (global.get $reg_base) (i32.const 0))
            (i32.store offset=4 (global.get $reg_base) (i32.const 0))
            (i32.store offset=8 (global.get $reg_base) (i32.const 0))))))
    (dispatch-next))

  ;; RDTSC (0F 31) -> EDX:EAX = time-stamp counter.
  ;;
  ;; Cycles are derived from the guest millisecond clock, so the counter tracks
  ;; $host_get_ticks and honours --time-scale the same way GetTickCount and
  ;; QueryPerformanceCounter do. $TSC_HZ_PER_MS is 200000, i.e. a 200 MHz part,
  ;; which is in range for the Pentium II we report from CPUID.
  ;;
  ;; The clock has millisecond resolution and RDTSC is typically read twice
  ;; around a short region, so the raw value repeats constantly. A repeat is
  ;; worse than a wrong value: the usual idiom divides by (end - start), and a
  ;; zero delta is a divide-by-zero or an infinite calibration spin. So the
  ;; result is forced strictly increasing -- when the clock has not moved, hand
  ;; out the previous value plus a plausible short-sequence cost.
  (func $th_rdtsc (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $t i64)
    (local.set $t (i64.mul (i64.extend_i32_u (call $host_get_ticks))
                           (i64.const 200000)))
    (if (i64.le_u (local.get $t) (global.get $tsc_last))
      (then (local.set $t (i64.add (global.get $tsc_last) (i64.const 64)))))
    (global.set $tsc_last (local.get $t))
    (i32.store offset=0 (global.get $reg_base) (i32.wrap_i64 (local.get $t)))
    (i32.store offset=8 (global.get $reg_base) (i32.wrap_i64 (i64.shr_u (local.get $t) (i64.const 32))))
    (dispatch-next))

  ;; --- Bit ops ---
  (func $th_bt_r_i8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $bit i32) (local.set $bit (read-thread-word))
    ;; Set CF to the bit value
    (global.set $flag_op (i32.const 2)) ;; sub so CF works
    (if (i32.and (i32.shr_u (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))) (local.get $bit)) (i32.const 1))
      (then (global.set $flag_a (i32.const 0)) (global.set $flag_b (i32.const 1)))
      (else (global.set $flag_a (i32.const 1)) (global.set $flag_b (i32.const 0))))
    (dispatch-next))
  (func $th_bts_r_i8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $bit i32) (local $val i32)
    (local.set $bit (read-thread-word))
    (local.set $val (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))))
    (call $set_cf_bit (local.get $val) (local.get $bit))
    (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (i32.or (local.get $val) (i32.shl (i32.const 1) (local.get $bit))))
    (dispatch-next))
  (func $th_btr_r_i8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $bit i32) (local $val i32)
    (local.set $bit (read-thread-word))
    (local.set $val (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))))
    (call $set_cf_bit (local.get $val) (local.get $bit))
    (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (i32.and (local.get $val)
      (i32.xor (i32.shl (i32.const 1) (local.get $bit)) (i32.const -1))))
    (dispatch-next))
  (func $th_btc_r_i8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $bit i32) (local $val i32)
    (local.set $bit (read-thread-word))
    (local.set $val (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))))
    (call $set_cf_bit (local.get $val) (local.get $bit))
    (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (i32.xor (local.get $val) (i32.shl (i32.const 1) (local.get $bit))))
    (dispatch-next))
  ;; --- BT/BTS/BTR/BTC r,r (198-201) ---
  ;; op = dst<<4|src, bit = get_reg(src) & 31
  (func $th_bt_r_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $dst i32) (local $bit i32)
    (local.set $dst (i32.shr_u (local.get $op) (i32.const 4)))
    (local.set $bit (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))) (i32.const 31)))
    (call $set_cf_bit (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $dst) (i32.const 2)))) (local.get $bit))
    (dispatch-next))
  (func $th_bts_r_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $dst i32) (local $bit i32)
    (local.set $dst (i32.shr_u (local.get $op) (i32.const 4)))
    (local.set $bit (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))) (i32.const 31)))
    (call $set_cf_bit (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $dst) (i32.const 2)))) (local.get $bit))
    (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $dst) (i32.const 2))) (i32.or (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $dst) (i32.const 2)))) (i32.shl (i32.const 1) (local.get $bit))))
    (dispatch-next))
  (func $th_btr_r_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $dst i32) (local $bit i32)
    (local.set $dst (i32.shr_u (local.get $op) (i32.const 4)))
    (local.set $bit (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))) (i32.const 31)))
    (call $set_cf_bit (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $dst) (i32.const 2)))) (local.get $bit))
    (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $dst) (i32.const 2))) (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $dst) (i32.const 2))))
      (i32.xor (i32.shl (i32.const 1) (local.get $bit)) (i32.const -1))))
    (dispatch-next))
  (func $th_btc_r_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $dst i32) (local $bit i32)
    (local.set $dst (i32.shr_u (local.get $op) (i32.const 4)))
    (local.set $bit (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))) (i32.const 31)))
    (call $set_cf_bit (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $dst) (i32.const 2)))) (local.get $bit))
    (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $dst) (i32.const 2))) (i32.xor (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $dst) (i32.const 2)))) (i32.shl (i32.const 1) (local.get $bit))))
    (dispatch-next))
  ;; --- Memory BT/BTS/BTR/BTC with imm8 ---
  ;; All read addr from next word, bit from word after
  (func $set_cf_bit (param $val i32) (param $bit i32)
    (global.set $flag_op (i32.const 2))
    (if (i32.and (i32.shr_u (local.get $val) (local.get $bit)) (i32.const 1))
      (then (global.set $flag_a (i32.const 0)) (global.set $flag_b (i32.const 1)))
      (else (global.set $flag_a (i32.const 1)) (global.set $flag_b (i32.const 0))))
  )
  (func $set_cf_bit16 (param $val i32) (param $bit i32)
    (call $set_cf_bit
      (i32.and (local.get $val) (i32.const 0xFFFF))
      (i32.and (local.get $bit) (i32.const 15))))
  (func $th_bt_m_i8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $bit i32) (local $val i32)
    (local.set $addr (call $read_addr))
    (local.set $bit (read-thread-word))
    (local.set $val (call $gl32 (local.get $addr)))
    (call $set_cf_bit (local.get $val) (local.get $bit))
    (dispatch-next))
  (func $th_bts_m_i8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $bit i32) (local $val i32)
    (local.set $addr (call $read_addr))
    (local.set $bit (read-thread-word))
    (local.set $val (call $gl32 (local.get $addr)))
    (call $set_cf_bit (local.get $val) (local.get $bit))
    (call $gs32 (local.get $addr) (i32.or (local.get $val) (i32.shl (i32.const 1) (local.get $bit))))
    (dispatch-next))
  (func $th_btr_m_i8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $bit i32) (local $val i32)
    (local.set $addr (call $read_addr))
    (local.set $bit (read-thread-word))
    (local.set $val (call $gl32 (local.get $addr)))
    (call $set_cf_bit (local.get $val) (local.get $bit))
    (call $gs32 (local.get $addr) (i32.and (local.get $val) (i32.xor (i32.shl (i32.const 1) (local.get $bit)) (i32.const -1))))
    (dispatch-next))
  (func $th_btc_m_i8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $bit i32) (local $val i32)
    (local.set $addr (call $read_addr))
    (local.set $bit (read-thread-word))
    (local.set $val (call $gl32 (local.get $addr)))
    (call $set_cf_bit (local.get $val) (local.get $bit))
    (call $gs32 (local.get $addr) (i32.xor (local.get $val) (i32.shl (i32.const 1) (local.get $bit))))
    (dispatch-next))

  ;; 291-306: 16-bit BT/BTS/BTR/BTC forms selected by 66h.
  (func $th_bt_r16_i8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $bit i32)
    (local.set $bit (i32.and (read-thread-word) (i32.const 15)))
    (call $set_cf_bit16 (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))) (local.get $bit))
    (dispatch-next))
  (func $th_bts_r16_i8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $bit i32) (local $val i32)
    (local.set $bit (i32.and (read-thread-word) (i32.const 15)))
    (local.set $val (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))) (i32.const 0xFFFF)))
    (call $set_cf_bit16 (local.get $val) (local.get $bit))
    (call $set_reg16 (local.get $op) (i32.or (local.get $val) (i32.shl (i32.const 1) (local.get $bit))))
    (dispatch-next))
  (func $th_btr_r16_i8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $bit i32) (local $val i32)
    (local.set $bit (i32.and (read-thread-word) (i32.const 15)))
    (local.set $val (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))) (i32.const 0xFFFF)))
    (call $set_cf_bit16 (local.get $val) (local.get $bit))
    (call $set_reg16 (local.get $op) (i32.and (local.get $val)
      (i32.xor (i32.shl (i32.const 1) (local.get $bit)) (i32.const -1))))
    (dispatch-next))
  (func $th_btc_r16_i8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $bit i32) (local $val i32)
    (local.set $bit (i32.and (read-thread-word) (i32.const 15)))
    (local.set $val (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))) (i32.const 0xFFFF)))
    (call $set_cf_bit16 (local.get $val) (local.get $bit))
    (call $set_reg16 (local.get $op) (i32.xor (local.get $val) (i32.shl (i32.const 1) (local.get $bit))))
    (dispatch-next))
  (func $th_bt_r16_r16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $dst i32) (local $bit i32)
    (local.set $dst (i32.shr_u (local.get $op) (i32.const 4)))
    (local.set $bit (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))) (i32.const 15)))
    (call $set_cf_bit16 (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $dst) (i32.const 2)))) (local.get $bit))
    (dispatch-next))
  (func $th_bts_r16_r16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $dst i32) (local $bit i32) (local $val i32)
    (local.set $dst (i32.shr_u (local.get $op) (i32.const 4)))
    (local.set $bit (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))) (i32.const 15)))
    (local.set $val (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $dst) (i32.const 2)))) (i32.const 0xFFFF)))
    (call $set_cf_bit16 (local.get $val) (local.get $bit))
    (call $set_reg16 (local.get $dst) (i32.or (local.get $val) (i32.shl (i32.const 1) (local.get $bit))))
    (dispatch-next))
  (func $th_btr_r16_r16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $dst i32) (local $bit i32) (local $val i32)
    (local.set $dst (i32.shr_u (local.get $op) (i32.const 4)))
    (local.set $bit (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))) (i32.const 15)))
    (local.set $val (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $dst) (i32.const 2)))) (i32.const 0xFFFF)))
    (call $set_cf_bit16 (local.get $val) (local.get $bit))
    (call $set_reg16 (local.get $dst) (i32.and (local.get $val)
      (i32.xor (i32.shl (i32.const 1) (local.get $bit)) (i32.const -1))))
    (dispatch-next))
  (func $th_btc_r16_r16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $dst i32) (local $bit i32) (local $val i32)
    (local.set $dst (i32.shr_u (local.get $op) (i32.const 4)))
    (local.set $bit (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))) (i32.const 15)))
    (local.set $val (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $dst) (i32.const 2)))) (i32.const 0xFFFF)))
    (call $set_cf_bit16 (local.get $val) (local.get $bit))
    (call $set_reg16 (local.get $dst) (i32.xor (local.get $val) (i32.shl (i32.const 1) (local.get $bit))))
    (dispatch-next))
  (func $th_bt_m16_i8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $bit i32)
    (local.set $addr (call $read_addr))
    (local.set $bit (i32.and (read-thread-word) (i32.const 15)))
    (call $set_cf_bit16 (call $gl16 (local.get $addr)) (local.get $bit))
    (dispatch-next))
  (func $th_bts_m16_i8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $bit i32) (local $val i32)
    (local.set $addr (call $read_addr))
    (local.set $bit (i32.and (read-thread-word) (i32.const 15)))
    (local.set $val (call $gl16 (local.get $addr)))
    (call $set_cf_bit16 (local.get $val) (local.get $bit))
    (call $gs16 (local.get $addr) (i32.or (local.get $val) (i32.shl (i32.const 1) (local.get $bit))))
    (dispatch-next))
  (func $th_btr_m16_i8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $bit i32) (local $val i32)
    (local.set $addr (call $read_addr))
    (local.set $bit (i32.and (read-thread-word) (i32.const 15)))
    (local.set $val (call $gl16 (local.get $addr)))
    (call $set_cf_bit16 (local.get $val) (local.get $bit))
    (call $gs16 (local.get $addr) (i32.and (local.get $val)
      (i32.xor (i32.shl (i32.const 1) (local.get $bit)) (i32.const -1))))
    (dispatch-next))
  (func $th_btc_m16_i8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $bit i32) (local $val i32)
    (local.set $addr (call $read_addr))
    (local.set $bit (i32.and (read-thread-word) (i32.const 15)))
    (local.set $val (call $gl16 (local.get $addr)))
    (call $set_cf_bit16 (local.get $val) (local.get $bit))
    (call $gs16 (local.get $addr) (i32.xor (local.get $val) (i32.shl (i32.const 1) (local.get $bit))))
    (dispatch-next))
  (func $th_bt_m16_r16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $off i32) (local $wa i32) (local $val i32)
    (local.set $addr (call $read_addr))
    (local.set $off (call $sign_ext16 (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))) (i32.const 0xFFFF))))
    (local.set $wa (i32.add (local.get $addr) (i32.shl (i32.shr_s (local.get $off) (i32.const 4)) (i32.const 1))))
    (local.set $val (call $gl16 (local.get $wa)))
    (call $set_cf_bit16 (local.get $val) (local.get $off))
    (dispatch-next))
  (func $th_bts_m16_r16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $off i32) (local $wa i32) (local $val i32) (local $bit i32)
    (local.set $addr (call $read_addr))
    (local.set $off (call $sign_ext16 (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))) (i32.const 0xFFFF))))
    (local.set $wa (i32.add (local.get $addr) (i32.shl (i32.shr_s (local.get $off) (i32.const 4)) (i32.const 1))))
    (local.set $val (call $gl16 (local.get $wa)))
    (local.set $bit (i32.and (local.get $off) (i32.const 15)))
    (call $set_cf_bit16 (local.get $val) (local.get $bit))
    (call $gs16 (local.get $wa) (i32.or (local.get $val) (i32.shl (i32.const 1) (local.get $bit))))
    (dispatch-next))
  (func $th_btr_m16_r16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $off i32) (local $wa i32) (local $val i32) (local $bit i32)
    (local.set $addr (call $read_addr))
    (local.set $off (call $sign_ext16 (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))) (i32.const 0xFFFF))))
    (local.set $wa (i32.add (local.get $addr) (i32.shl (i32.shr_s (local.get $off) (i32.const 4)) (i32.const 1))))
    (local.set $val (call $gl16 (local.get $wa)))
    (local.set $bit (i32.and (local.get $off) (i32.const 15)))
    (call $set_cf_bit16 (local.get $val) (local.get $bit))
    (call $gs16 (local.get $wa) (i32.and (local.get $val)
      (i32.xor (i32.shl (i32.const 1) (local.get $bit)) (i32.const -1))))
    (dispatch-next))
  (func $th_btc_m16_r16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $off i32) (local $wa i32) (local $val i32) (local $bit i32)
    (local.set $addr (call $read_addr))
    (local.set $off (call $sign_ext16 (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))) (i32.const 0xFFFF))))
    (local.set $wa (i32.add (local.get $addr) (i32.shl (i32.shr_s (local.get $off) (i32.const 4)) (i32.const 1))))
    (local.set $val (call $gl16 (local.get $wa)))
    (local.set $bit (i32.and (local.get $off) (i32.const 15)))
    (call $set_cf_bit16 (local.get $val) (local.get $bit))
    (call $gs16 (local.get $wa) (i32.xor (local.get $val) (i32.shl (i32.const 1) (local.get $bit))))
    (dispatch-next))

  (func $th_bsf (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $src i32) (local $i i32)
    (local.set $src (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))))
    (if (i32.eqz (local.get $src))
      (then (call $set_flags_logic (i32.const 0))) ;; ZF=1
      (else
        (local.set $i (i32.const 0))
        (block $d (loop $l
          (br_if $d (i32.and (i32.shr_u (local.get $src) (local.get $i)) (i32.const 1)))
          (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $l)))
        (i32.store (i32.add (global.get $reg_base) (i32.shl (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 2))) (local.get $i))
        (call $set_flags_logic (i32.const 1)))) ;; ZF=0
    (dispatch-next))
  (func $th_bsr (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $src i32) (local $i i32)
    (local.set $src (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))))
    (if (i32.eqz (local.get $src))
      (then (call $set_flags_logic (i32.const 0)))
      (else
        (local.set $i (i32.const 31))
        (block $d (loop $l
          (br_if $d (i32.and (i32.shr_u (local.get $src) (local.get $i)) (i32.const 1)))
          (local.set $i (i32.sub (local.get $i) (i32.const 1))) (br $l)))
        (i32.store (i32.add (global.get $reg_base) (i32.shl (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 2))) (local.get $i))
        (call $set_flags_logic (i32.const 1))))
    (dispatch-next))

  ;; --- SETcc ---
  ;; 102: operand=cc, reg in next word
  (func $th_setcc (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $reg i32) (local.set $reg (read-thread-word))
    (call $set_reg8 (local.get $reg) (call $eval_cc (local.get $op)))
    (dispatch-next))
  (func $th_setcc_mem (param $op i32)
     (local $nx_fn i32) (local $nx_op i32);; SETcc [addr] — addr in next word, or SIB sentinel for indexed addressing
    (call $gs8 (call $read_addr) (call $eval_cc (local.get $op)))
    (dispatch-next))
  (func $th_setcc_mem_ro (param $op i32)
     (local $nx_fn i32) (local $nx_op i32);; SETcc [base+disp] — op = (cc<<4) | base, disp in next word
    (local $disp i32)
    (local.set $disp (read-thread-word))
    (call $gs8
      (i32.add (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))) (local.get $disp))
      (call $eval_cc (i32.shr_u (local.get $op) (i32.const 4))))
    (dispatch-next))

  ;; 221: CMOVcc r32, r32. op = cc<<8 | dst<<4 | src.
  ;; If condition true, dst := src. No flag effect either way.
  (func $th_cmovcc_rr (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (if (call $eval_cc (i32.shr_u (local.get $op) (i32.const 8)))
      (then
        (i32.store (i32.add (global.get $reg_base) (i32.shl (i32.and (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 0xF)) (i32.const 2))) (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))))))
    (dispatch-next))

  ;; 222: CMOVcc r32, [mem]. op = cc<<4 | dst, addr in next word.
  ;; Always reads mem (matches Intel hardware), only writes dst if cc.
  (func $th_cmovcc_rm (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $v i32)
    (local.set $v (call $gl32 (call $read_addr)))
    (if (call $eval_cc (i32.shr_u (local.get $op) (i32.const 4)))
      (then (i32.store (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2))) (local.get $v))))
    (dispatch-next))

  ;; 223: SHLD [mem], src, count. op=src, addr in next word, count in word after.
  (func $th_shld_m (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $count i32) (local $encoded_count i32) (local $dst i32) (local $src i32) (local $r i32)
    (local.set $addr (call $read_addr))
    (local.set $encoded_count (read-thread-word))
    (local.set $count (i32.and
      (select (i32.load offset=4 (global.get $reg_base)) (local.get $encoded_count)
        (i32.eq (local.get $encoded_count) (i32.const 0x100)))
      (i32.const 31)))
    (local.set $dst (call $gl32 (local.get $addr)))
    (local.set $src (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))))
    (if (local.get $count) (then
      (local.set $r (i32.or (i32.shl (local.get $dst) (local.get $count))
                            (i32.shr_u (local.get $src) (i32.sub (i32.const 32) (local.get $count)))))
      (call $gs32 (local.get $addr) (local.get $r))
      (call $set_flags_double_shift (local.get $r) (local.get $dst)
        (i32.and (i32.shr_u (local.get $dst) (i32.sub (i32.const 32) (local.get $count))) (i32.const 1)) (i32.const 31))))
    (dispatch-next))

  ;; 224: SHRD [mem], src, count. Same encoding as SHLD_m.
  (func $th_shrd_m (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $count i32) (local $encoded_count i32) (local $dst i32) (local $src i32) (local $r i32)
    (local.set $addr (call $read_addr))
    (local.set $encoded_count (read-thread-word))
    (local.set $count (i32.and
      (select (i32.load offset=4 (global.get $reg_base)) (local.get $encoded_count)
        (i32.eq (local.get $encoded_count) (i32.const 0x100)))
      (i32.const 31)))
    (local.set $dst (call $gl32 (local.get $addr)))
    (local.set $src (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))))
    (if (local.get $count) (then
      (local.set $r (i32.or (i32.shr_u (local.get $dst) (local.get $count))
                            (i32.shl (local.get $src) (i32.sub (i32.const 32) (local.get $count)))))
      (call $gs32 (local.get $addr) (local.get $r))
      (call $set_flags_double_shift (local.get $r) (local.get $dst)
        (i32.and (i32.shr_u (local.get $dst) (i32.sub (local.get $count) (i32.const 1))) (i32.const 1)) (i32.const 31))))
    (dispatch-next))

  ;; 225: BSF dst, [mem]. op=dst, addr in next word.
  (func $th_bsf_rm (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $src i32) (local $i i32)
    (local.set $src (call $gl32 (call $read_addr)))
    (if (i32.eqz (local.get $src))
      (then (call $set_flags_logic (i32.const 0)))
      (else
        (local.set $i (i32.const 0))
        (block $d (loop $l
          (br_if $d (i32.and (i32.shr_u (local.get $src) (local.get $i)) (i32.const 1)))
          (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $l)))
        (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (local.get $i))
        (call $set_flags_logic (i32.const 1))))
    (dispatch-next))

  ;; BT/BTS/BTR/BTC [mem], r32 — memory-operand forms.
  ;; op = src_reg, addr in next word. Bit offset from src_reg is SIGNED and
  ;; addresses a bit relative to the byte at [mem]; x86 normalizes to the
  ;; enclosing dword. word_addr = addr + ((offset >> 5) << 2), bit = offset & 31.
  (func $th_bt_m_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $off i32) (local $wa i32) (local $val i32)
    (local.set $addr (call $read_addr))
    (local.set $off (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))))
    (local.set $wa (i32.add (local.get $addr) (i32.shl (i32.shr_s (local.get $off) (i32.const 5)) (i32.const 2))))
    (local.set $val (call $gl32 (local.get $wa)))
    (call $set_cf_bit (local.get $val) (i32.and (local.get $off) (i32.const 31)))
    (dispatch-next))
  (func $th_bts_m_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $off i32) (local $wa i32) (local $val i32) (local $bit i32)
    (local.set $addr (call $read_addr))
    (local.set $off (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))))
    (local.set $wa (i32.add (local.get $addr) (i32.shl (i32.shr_s (local.get $off) (i32.const 5)) (i32.const 2))))
    (local.set $val (call $gl32 (local.get $wa)))
    (local.set $bit (i32.and (local.get $off) (i32.const 31)))
    (call $set_cf_bit (local.get $val) (local.get $bit))
    (call $gs32 (local.get $wa) (i32.or (local.get $val) (i32.shl (i32.const 1) (local.get $bit))))
    (dispatch-next))
  (func $th_btr_m_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $off i32) (local $wa i32) (local $val i32) (local $bit i32)
    (local.set $addr (call $read_addr))
    (local.set $off (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))))
    (local.set $wa (i32.add (local.get $addr) (i32.shl (i32.shr_s (local.get $off) (i32.const 5)) (i32.const 2))))
    (local.set $val (call $gl32 (local.get $wa)))
    (local.set $bit (i32.and (local.get $off) (i32.const 31)))
    (call $set_cf_bit (local.get $val) (local.get $bit))
    (call $gs32 (local.get $wa) (i32.and (local.get $val)
      (i32.xor (i32.shl (i32.const 1) (local.get $bit)) (i32.const -1))))
    (dispatch-next))
  (func $th_btc_m_r (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $addr i32) (local $off i32) (local $wa i32) (local $val i32) (local $bit i32)
    (local.set $addr (call $read_addr))
    (local.set $off (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))))
    (local.set $wa (i32.add (local.get $addr) (i32.shl (i32.shr_s (local.get $off) (i32.const 5)) (i32.const 2))))
    (local.set $val (call $gl32 (local.get $wa)))
    (local.set $bit (i32.and (local.get $off) (i32.const 31)))
    (call $set_cf_bit (local.get $val) (local.get $bit))
    (call $gs32 (local.get $wa) (i32.xor (local.get $val) (i32.shl (i32.const 1) (local.get $bit))))
    (dispatch-next))

  ;; 226: BSR dst, [mem]. op=dst, addr in next word.
  (func $th_bsr_rm (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $src i32) (local $i i32)
    (local.set $src (call $gl32 (call $read_addr)))
    (if (i32.eqz (local.get $src))
      (then (call $set_flags_logic (i32.const 0)))
      (else
        (local.set $i (i32.const 31))
        (block $d (loop $l
          (br_if $d (i32.and (i32.shr_u (local.get $src) (local.get $i)) (i32.const 1)))
          (local.set $i (i32.sub (local.get $i) (i32.const 1))) (br $l)))
        (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (local.get $i))
        (call $set_flags_logic (i32.const 1))))
    (dispatch-next))

  ;; --- SHLD/SHRD ---
  (func $th_shld (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $count i32) (local $encoded_count i32) (local $dst i32) (local $src i32) (local $d i32) (local $s i32) (local $r i32)
    (local.set $encoded_count (read-thread-word))
    (local.set $count (i32.and
      (select (i32.load offset=4 (global.get $reg_base)) (local.get $encoded_count)
        (i32.eq (local.get $encoded_count) (i32.const 0x100)))
      (i32.const 31)))
    (local.set $d (i32.shr_u (local.get $op) (i32.const 4)))
    (local.set $s (i32.and (local.get $op) (i32.const 0xF)))
    (local.set $dst (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $d) (i32.const 2)))))
    (local.set $src (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $s) (i32.const 2)))))
    (if (local.get $count) (then
      (local.set $r (i32.or (i32.shl (local.get $dst) (local.get $count))
                            (i32.shr_u (local.get $src) (i32.sub (i32.const 32) (local.get $count)))))
      (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $d) (i32.const 2))) (local.get $r))
      (call $set_flags_double_shift (local.get $r) (local.get $dst)
        (i32.and (i32.shr_u (local.get $dst) (i32.sub (i32.const 32) (local.get $count))) (i32.const 1)) (i32.const 31))))
    (dispatch-next))
  (func $th_shrd (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $count i32) (local $encoded_count i32) (local $dst i32) (local $src i32) (local $d i32) (local $s i32) (local $r i32)
    (local.set $encoded_count (read-thread-word))
    (local.set $count (i32.and
      (select (i32.load offset=4 (global.get $reg_base)) (local.get $encoded_count)
        (i32.eq (local.get $encoded_count) (i32.const 0x100)))
      (i32.const 31)))
    (local.set $d (i32.shr_u (local.get $op) (i32.const 4)))
    (local.set $s (i32.and (local.get $op) (i32.const 0xF)))
    (local.set $dst (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $d) (i32.const 2)))))
    (local.set $src (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $s) (i32.const 2)))))
    (if (local.get $count) (then
      (local.set $r (i32.or (i32.shr_u (local.get $dst) (local.get $count))
                            (i32.shl (local.get $src) (i32.sub (i32.const 32) (local.get $count)))))
      (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $d) (i32.const 2))) (local.get $r))
      (call $set_flags_double_shift (local.get $r) (local.get $dst)
        (i32.and (i32.shr_u (local.get $dst) (i32.sub (local.get $count) (i32.const 1))) (i32.const 1)) (i32.const 31))))
    (dispatch-next))

  ;; --- Misc ---
  (func $th_cdq (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (i32.store offset=8 (global.get $reg_base) (i32.shr_s (i32.load offset=0 (global.get $reg_base)) (i32.const 31))) (dispatch-next))
  (func $th_cbw (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $al i32) (local.set $al (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFF)))
    (if (i32.ge_u (local.get $al) (i32.const 0x80))
      (then (call $set_reg16 (i32.const 0) (i32.or (local.get $al) (i32.const 0xFF00))))
      (else (call $set_reg16 (i32.const 0) (local.get $al))))
    (dispatch-next))
  (func $th_cwde (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $ax i32) (local.set $ax (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFFFF)))
    (if (i32.ge_u (local.get $ax) (i32.const 0x8000))
      (then (i32.store offset=0 (global.get $reg_base) (i32.or (local.get $ax) (i32.const 0xFFFF0000))))
      (else (i32.store offset=0 (global.get $reg_base) (local.get $ax))))
    (dispatch-next))
  ;; CWD: sign-extend AX into DX:AX (16-bit CDQ)
  (func $th_cwd (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $ax i32) (local.set $ax (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFFFF)))
    (if (i32.ge_u (local.get $ax) (i32.const 0x8000))
      (then (call $set_reg16 (i32.const 2) (i32.const 0xFFFF))) ;; DX = 0xFFFF
      (else (call $set_reg16 (i32.const 2) (i32.const 0))))     ;; DX = 0
    (dispatch-next))
  ;; PUSH 16-bit register. Read the register first, so `push sp` stores SP as
  ;; it was before the decrement -- the 80286-and-later definition, and what
  ;; $th_push_r already does for the 32-bit form.
  (func $th_push_r16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $v i32)
    (local.set $v (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))) (i32.const 0xFFFF)))
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 2)))
    (call $gs16 (i32.load offset=16 (global.get $reg_base)) (local.get $v))
    (dispatch-next))
  ;; POP 16-bit register. Read top-of-stack, advance esp, *then* assign -- so
  ;; `pop sp` ends up holding the popped value and not popped_value + 2. This
  ;; is the same ordering $th_pop_r uses for the 32-bit form.
  (func $th_pop_r16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $v i32)
    (local.set $v (call $gl16 (i32.load offset=16 (global.get $reg_base))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 2)))
    (call $set_reg16 (local.get $op) (local.get $v))
    (dispatch-next))
  ;; MOVSW: move word [ESI] → [EDI]
  (func $th_movsw (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (call $gs16 (i32.load offset=28 (global.get $reg_base)) (call $gl16 (i32.load offset=24 (global.get $reg_base))))
    (if (global.get $df)
      (then (i32.store offset=24 (global.get $reg_base) (i32.sub (i32.load offset=24 (global.get $reg_base)) (i32.const 2)))
            (i32.store offset=28 (global.get $reg_base) (i32.sub (i32.load offset=28 (global.get $reg_base)) (i32.const 2))))
      (else (i32.store offset=24 (global.get $reg_base) (i32.add (i32.load offset=24 (global.get $reg_base)) (i32.const 2)))
            (i32.store offset=28 (global.get $reg_base) (i32.add (i32.load offset=28 (global.get $reg_base)) (i32.const 2)))))
    (dispatch-next))
  ;; STOSW: store AX at [EDI]
  (func $th_stosw (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (call $gs16 (i32.load offset=28 (global.get $reg_base)) (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFFFF)))
    (if (global.get $df)
      (then (i32.store offset=28 (global.get $reg_base) (i32.sub (i32.load offset=28 (global.get $reg_base)) (i32.const 2))))
      (else (i32.store offset=28 (global.get $reg_base) (i32.add (i32.load offset=28 (global.get $reg_base)) (i32.const 2)))))
    (dispatch-next))
  ;; LODSW: load word from [ESI] into AX
  (func $th_lodsw (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (call $set_reg16 (i32.const 0) (call $gl16 (i32.load offset=24 (global.get $reg_base))))
    (if (global.get $df)
      (then (i32.store offset=24 (global.get $reg_base) (i32.sub (i32.load offset=24 (global.get $reg_base)) (i32.const 2))))
      (else (i32.store offset=24 (global.get $reg_base) (i32.add (i32.load offset=24 (global.get $reg_base)) (i32.const 2)))))
    (dispatch-next))
  ;; REP MOVSW
  (func $th_rep_movsw (param $op i32)
     (local $nx_fn i32) (local $nx_op i32)
    (if (i32.and (i32.eqz (global.get $rep_store_step)) (call $rep_precise (i32.const 2) (i32.const 1)))
      (then (if (call $rep_fault_checked (i32.const 2) (i32.const 1) (local.get $op)) (then (return))) (dispatch-next)))
    (if (global.get $rep_store_step) (then
      (if (call $rep_store_step_do (i32.const 2) (i32.const 1)) (then (return)))
      (dispatch-next)))
    (block $d (loop $l
      (br_if $d (i32.eqz (i32.load offset=4 (global.get $reg_base))))
      (call $gs16 (i32.load offset=28 (global.get $reg_base)) (call $gl16 (i32.load offset=24 (global.get $reg_base))))
      (if (global.get $df)
        (then (i32.store offset=24 (global.get $reg_base) (i32.sub (i32.load offset=24 (global.get $reg_base)) (i32.const 2)))
              (i32.store offset=28 (global.get $reg_base) (i32.sub (i32.load offset=28 (global.get $reg_base)) (i32.const 2))))
        (else (i32.store offset=24 (global.get $reg_base) (i32.add (i32.load offset=24 (global.get $reg_base)) (i32.const 2)))
              (i32.store offset=28 (global.get $reg_base) (i32.add (i32.load offset=28 (global.get $reg_base)) (i32.const 2)))))
      (i32.store offset=4 (global.get $reg_base) (i32.sub (i32.load offset=4 (global.get $reg_base)) (i32.const 1)))
      (br $l))) (dispatch-next))
  ;; REP STOSW
  (func $th_rep_stosw (param $op i32)
     (local $nx_fn i32) (local $nx_op i32)
    (if (i32.and (i32.eqz (global.get $rep_store_step)) (call $rep_precise (i32.const 2) (i32.const 0)))
      (then (if (call $rep_fault_checked (i32.const 2) (i32.const 0) (local.get $op)) (then (return))) (dispatch-next)))
    (if (global.get $rep_store_step) (then
      (if (call $rep_store_step_do (i32.const 2) (i32.const 0)) (then (return)))
      (dispatch-next)))
    (block $d (loop $l
      (br_if $d (i32.eqz (i32.load offset=4 (global.get $reg_base))))
      (call $gs16 (i32.load offset=28 (global.get $reg_base)) (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFFFF)))
      (if (global.get $df)
        (then (i32.store offset=28 (global.get $reg_base) (i32.sub (i32.load offset=28 (global.get $reg_base)) (i32.const 2))))
        (else (i32.store offset=28 (global.get $reg_base) (i32.add (i32.load offset=28 (global.get $reg_base)) (i32.const 2)))))
      (i32.store offset=4 (global.get $reg_base) (i32.sub (i32.load offset=4 (global.get $reg_base)) (i32.const 1)))
      (br $l))) (dispatch-next))
  ;; 202: inc r16 — preserves upper 16 bits, sets flags with sign_shift=15
  (func $th_inc_r16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $old i32) (local $r i32)
    (local.set $old (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))) (i32.const 0xFFFF)))
    (local.set $r (i32.and (i32.add (local.get $old) (i32.const 1)) (i32.const 0xFFFF)))
    (i32.store16 (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (local.get $r))
    (call $set_flags_inc (local.get $old) (local.get $r))
    (global.set $flag_sign_shift (i32.const 15)) (dispatch-next))
  ;; 203: dec r16 — preserves upper 16 bits, sets flags with sign_shift=15
  (func $th_dec_r16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $old i32) (local $r i32)
    (local.set $old (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2)))) (i32.const 0xFFFF)))
    (local.set $r (i32.and (i32.sub (local.get $old) (i32.const 1)) (i32.const 0xFFFF)))
    (i32.store16 (i32.add (global.get $reg_base) (i32.shl (local.get $op) (i32.const 2))) (local.get $r))
    (call $set_flags_dec (local.get $old) (local.get $r))
    (global.set $flag_sign_shift (i32.const 15)) (dispatch-next))
  ;; 204: test r16, r16 — AND two 16-bit regs, set flags only
  (func $th_test_r16_r16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $v i32)
    (local.set $v (i32.and
      (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 2)))) (i32.const 0xFFFF))
      (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))) (i32.const 0xFFFF))))
    (call $set_flags_logic (local.get $v))
    (global.set $flag_sign_shift (i32.const 15)) (dispatch-next))
  ;; 205: test ax, imm16 — AND AX with immediate word, set flags only
  (func $th_test_ax_i16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $v i32)
    (local.set $v (i32.and (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFFFF)) (read-thread-word)))
    (call $set_flags_logic (local.get $v))
    (global.set $flag_sign_shift (i32.const 15)) (dispatch-next))

  ;; 206: r16 OP= r16 (op=alu_op<<8|dst<<4|src)
  (func $th_alu_r16_r16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $alu i32) (local $dst i32) (local $val i32)
    (local.set $alu (i32.and (i32.shr_u (local.get $op) (i32.const 8)) (i32.const 7)))
    (local.set $dst (i32.and (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 0xF)))
    (local.set $val (call $do_alu_sized (local.get $alu)
      (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $dst) (i32.const 2)))) (i32.const 0xFFFF))
      (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))) (i32.const 0xFFFF))
      (i32.const 0xFFFF) (i32.const 15)))
    (if (i32.ne (local.get $alu) (i32.const 7))
      (then (call $set_reg16 (local.get $dst) (local.get $val))))
    (dispatch-next))
  ;; 207: r16 OP= imm16 (op=alu_op<<4|reg, imm in next word)
  (func $th_alu_r16_i16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $alu i32) (local $reg i32) (local $val i32)
    (local.set $alu (i32.and (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 7)))
    (local.set $reg (i32.and (local.get $op) (i32.const 0xF)))
    ;; Both operands masked to sixteen bits. The immediate matters as much as
    ;; the register: `cmp si, -0x1d` arrives here sign-extended to 32 bits, and
    ;; comparing 0x0000FFFF against 0xFFFFFFE3 unsigned says "below" when the
    ;; 16-bit answer is "above". Visual Basic tells a standard property from a
    ;; pointer with exactly that comparison, so every standard property on
    ;; every form came out as a pointer into nothing.
    (local.set $val (call $do_alu_sized (local.get $alu)
      (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $reg) (i32.const 2)))) (i32.const 0xFFFF))
      (i32.and (read-thread-word) (i32.const 0xFFFF))
      (i32.const 0xFFFF) (i32.const 15)))
    (if (i32.ne (local.get $alu) (i32.const 7))
      (then (call $set_reg16 (local.get $reg) (local.get $val))))
    (dispatch-next))

  ;; 210: mov r16, r16 (op=dst<<4|src)
  (func $th_mov_r16_r16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (call $set_reg16 (i32.shr_u (local.get $op) (i32.const 4))
      (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))) (i32.const 0xFFFF)))
    (dispatch-next))
  ;; 208: movzx r32, reg8 (op=dst<<4|src_byte_reg)
  (func $th_movzx_r_r8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (i32.store (i32.add (global.get $reg_base) (i32.shl (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 2))) (call $get_reg8 (i32.and (local.get $op) (i32.const 0xF))))
    (dispatch-next))
  ;; 209: movsx r32, reg8 (op=dst<<4|src_byte_reg)
  (func $th_movsx_r_r8 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $v i32)
    (local.set $v (call $get_reg8 (i32.and (local.get $op) (i32.const 0xF))))
    ;; Sign extend from 8 to 32 bits
    (if (i32.and (local.get $v) (i32.const 0x80))
      (then (local.set $v (i32.or (local.get $v) (i32.const 0xFFFFFF00)))))
    (i32.store (i32.add (global.get $reg_base) (i32.shl (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 2))) (local.get $v))
    (dispatch-next))

  ;; 357-358: register forms of MOVZX/MOVSX r32,r16. These need dedicated
  ;; handlers because lowering them to MOV+AND or MOV+shifts changes EFLAGS,
  ;; while x86 MOVZX/MOVSX preserve every flag.
  (func $th_movzx_r_r16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (i32.store (i32.add (global.get $reg_base) (i32.shl (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 2))) (i32.and (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2)))) (i32.const 0xFFFF)))
    (dispatch-next))
  (func $th_movsx_r_r16 (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (i32.store (i32.add (global.get $reg_base) (i32.shl (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 2))) (call $sign_ext16 (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2))))))
    (dispatch-next))

  ;; Handler 212: SAHF — load SF/ZF/AF/PF/CF; preserve all other flags.
  (func $th_sahf (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $ah i32)
    (local.set $ah (i32.and (i32.shr_u (i32.load offset=0 (global.get $reg_base)) (i32.const 8)) (i32.const 0xFF)))
    (call $load_eflags (i32.or
      (i32.and (call $build_eflags) (i32.const 0xFFFFFF2A))
      (i32.and (local.get $ah) (i32.const 0xD5))))
    (dispatch-next))

  ;; Handler 280: XLAT — AL = byte [EBX + zero-extended AL]. No flags touched.
  ;; PE32 address32 operand: 1 selects FS; 0 retains the flat source.
  (func $th_xlat (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $b i32)
    (local.set $b (i32.load8_u (call $g2w
      (i32.add (select (global.get $fs_base) (i32.const 0) (local.get $op))
        (i32.add (i32.load offset=12 (global.get $reg_base)) (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFF)))))))
    (i32.store8 (global.get $reg_base) (local.get $b))
    (dispatch-next))

  ;; Handler 213: LAHF — load AH from flags (SF, ZF, 0, AF, 0, PF, 1, CF)
  (func $th_lahf (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $ah i32)
    (local.set $ah (i32.const 0x02))  ;; bit 1 always set
    (local.set $ah (i32.or (local.get $ah) (call $get_cf)))  ;; CF = bit 0
    (local.set $ah (i32.or (local.get $ah) (i32.shl (call $get_pf) (i32.const 2))))  ;; PF = bit 2
    (local.set $ah (i32.or (local.get $ah) (i32.shl (call $get_af) (i32.const 4))))  ;; AF = bit 4
    (local.set $ah (i32.or (local.get $ah) (i32.shl (call $get_zf) (i32.const 6))))  ;; ZF = bit 6
    (local.set $ah (i32.or (local.get $ah) (i32.shl (call $get_sf) (i32.const 7))))  ;; SF = bit 7
    (i32.store8 offset=1 (global.get $reg_base) (local.get $ah))
    (dispatch-next))

  ;; 356: stack-packet prototype.
  ;;   op=1 executes AoE block 0x0049d9d1.
  ;;   op=2 executes the AoE span-builder prefix at 0x0049dd20.
  ;; This is deliberately behind $stack_packet_enabled and decode allowlisting.
  (func $th_stack_packet (param $op i32)
    (local $m0 i32) (local $m1 i32) (local $m2 i32) (local $m4 i32)
    (local $m6 i32) (local $m9 i32) (local $m10 i32)
    (local $t3 i32) (local $t5 i32) (local $t7 i32) (local $t8 i32)
    (local $old_esp i32) (local $this i32) (local $row i32)
    (local $x0 i32) (local $x1 i32)
    (local $min_row i32) (local $max_row i32)
    (local $min_x i32) (local $max_x i32)
    (local $row_base i32) (local $row_head i32)
    (local $esp_wa i32) (local $this_wa i32)
    (local $node i32) (local $node_wa i32) (local $arr_wa i32)
    (local $count_ptr i32) (local $count_old i32) (local $ret_eip i32)

    (if (i32.eq (local.get $op) (i32.const 1))
      (then
        (if (global.get $stack_packet_count_enabled)
          (then
            (global.set $stack_packet_entries
              (i32.add (global.get $stack_packet_entries) (i32.const 1)))
            (global.set $stack_packet_0049d9d1_entries
              (i32.add (global.get $stack_packet_0049d9d1_entries) (i32.const 1)))))

        ;; 0x0049d9d1:
        ;;   mov ecx,[esi+18]; mov edx,[esi+14]; mov eax,[esi]
        ;;   mov edi,ecx; shl edi,4; mov eax,[eax+edx*4]; add eax,edi
        ;;   mov edi,[esi+20]; dec edi; inc ecx
        ;;   mov [esi+20],edi; mov [ebp-4],edi
        ;;   mov edi,[esi+4]; mov [esi+18],ecx
        ;;   cmp ecx,[edi+edx*4]; jnz 0x0049da1a
        (local.set $m0 (call $gl32 (i32.add (i32.load offset=24 (global.get $reg_base)) (i32.const 0x18))))
        (local.set $m1 (call $gl32 (i32.add (i32.load offset=24 (global.get $reg_base)) (i32.const 0x14))))
        (local.set $m2 (call $gl32 (i32.load offset=24 (global.get $reg_base))))
        (local.set $t3 (i32.shl (local.get $m0) (i32.const 4)))
        (local.set $m4
          (call $gl32
            (i32.add (local.get $m2) (i32.shl (local.get $m1) (i32.const 2)))))
        (local.set $t5 (i32.add (local.get $m4) (local.get $t3)))
        (local.set $m6 (call $gl32 (i32.add (i32.load offset=24 (global.get $reg_base)) (i32.const 0x20))))
        (local.set $t7 (i32.sub (local.get $m6) (i32.const 1)))
        (local.set $t8 (i32.add (local.get $m0) (i32.const 1)))
        (call $gs32 (i32.add (i32.load offset=24 (global.get $reg_base)) (i32.const 0x20)) (local.get $t7))
        (call $gs32 (i32.add (i32.load offset=20 (global.get $reg_base)) (i32.const -4)) (local.get $t7))
        (local.set $m9 (call $gl32 (i32.add (i32.load offset=24 (global.get $reg_base)) (i32.const 4))))
        (call $gs32 (i32.add (i32.load offset=24 (global.get $reg_base)) (i32.const 0x18)) (local.get $t8))
        (local.set $m10
          (call $gl32
            (i32.add (local.get $m9) (i32.shl (local.get $m1) (i32.const 2)))))

        ;; Flush virtual register state once at the block exit.
        (i32.store offset=0 (global.get $reg_base) (local.get $t5))
        (i32.store offset=4 (global.get $reg_base) (local.get $t8))
        (i32.store offset=8 (global.get $reg_base) (local.get $m1))
        (i32.store offset=28 (global.get $reg_base) (local.get $m9))

        ;; Preserve lazy flags for the final CMP because one exit may read them.
        (call $set_flags_sub
          (local.get $t8)
          (local.get $m10)
          (i32.sub (local.get $t8) (local.get $m10)))
        (if (i32.ne (local.get $t8) (local.get $m10))
          (then (global.set $eip (i32.const 0x0049DA1A)))
          (else (global.set $eip (i32.const 0x0049D9F9))))
        (return)))

    (if (i32.ne (local.get $op) (i32.const 2))
      (then
        (call $host_log_i32 (i32.const 0xCA5A0BAD))
        (global.set $eip (global.get $stack_packet_addr))
        (return)))

    (if (global.get $stack_packet_count_enabled)
      (then
        (global.set $stack_packet_entries
          (i32.add (global.get $stack_packet_entries) (i32.const 1)))
        (global.set $stack_packet_0049dd20_entries
          (i32.add (global.get $stack_packet_0049dd20_entries) (i32.const 1)))))

    ;; 0x0049dd20 prefix:
    ;;   push ebx; push ebp; push esi; mov esi,ecx; push edi
    ;;   sort and clip x0/x1 against [this+58]/[this+5c]
    ;;   load row list head from [ [this+3c] + row*4 ]
    ;; Side exits land at existing block boundaries so the generic threaded
    ;; code still handles the allocator/list mutation paths.
    (local.set $old_esp (i32.load offset=16 (global.get $reg_base)))
    (local.set $esp_wa (call $g2w (i32.sub (local.get $old_esp) (i32.const 16))))
    (i32.store offset=12 (local.get $esp_wa) (i32.load offset=12 (global.get $reg_base)))
    (i32.store offset=8 (local.get $esp_wa) (i32.load offset=20 (global.get $reg_base)))
    (i32.store offset=4 (local.get $esp_wa) (i32.load offset=24 (global.get $reg_base)))
    (i32.store (local.get $esp_wa) (i32.load offset=28 (global.get $reg_base)))
    (i32.store offset=16 (global.get $reg_base) (i32.sub (local.get $old_esp) (i32.const 16)))
    (local.set $this (i32.load offset=4 (global.get $reg_base)))
    (local.set $this_wa (call $g2w (local.get $this)))
    (i32.store offset=24 (global.get $reg_base) (local.get $this))
    (local.set $row (i32.load offset=28 (local.get $esp_wa)))
    (i32.store offset=28 (global.get $reg_base) (local.get $row))

    (local.set $min_row (i32.load offset=0x60 (local.get $this_wa)))
    (if (i32.lt_s (local.get $row) (local.get $min_row))
      (then
        (call $set_flags_sub
          (local.get $row)
          (local.get $min_row)
          (i32.sub (local.get $row) (local.get $min_row)))
        (if (global.get $stack_packet_count_enabled)
          (then
            (global.set $stack_packet_0049dd20_to_e0ad_entries
              (i32.add (global.get $stack_packet_0049dd20_to_e0ad_entries) (i32.const 1)))))
        (global.set $eip (i32.const 0x0049E0AD))
        (return)))

    (local.set $max_row (i32.load offset=0x64 (local.get $this_wa)))
    (if (i32.gt_s (local.get $row) (local.get $max_row))
      (then
        (call $set_flags_sub
          (local.get $row)
          (local.get $max_row)
          (i32.sub (local.get $row) (local.get $max_row)))
        (if (global.get $stack_packet_count_enabled)
          (then
            (global.set $stack_packet_0049dd20_to_e0ad_entries
              (i32.add (global.get $stack_packet_0049dd20_to_e0ad_entries) (i32.const 1)))))
        (global.set $eip (i32.const 0x0049E0AD))
        (return)))

    (local.set $x1 (i32.load offset=24 (local.get $esp_wa)))
    (local.set $x0 (i32.load offset=20 (local.get $esp_wa)))
    (if (i32.gt_s (local.get $x0) (local.get $x1))
      (then
        (i32.store offset=24 (local.get $esp_wa) (local.get $x0))
        (i32.store offset=20 (local.get $esp_wa) (local.get $x1))
        (local.set $t3 (local.get $x0))
        (local.set $x0 (local.get $x1))
        (local.set $x1 (local.get $t3))))

    (local.set $min_x (i32.load offset=0x58 (local.get $this_wa)))
    (if (i32.lt_s (local.get $x1) (local.get $min_x))
      (then
        (i32.store offset=0 (global.get $reg_base) (local.get $x0))
        (i32.store offset=20 (global.get $reg_base) (local.get $x1))
        (i32.store offset=4 (global.get $reg_base) (local.get $min_x))
        (call $set_flags_sub
          (local.get $x1)
          (local.get $min_x)
          (i32.sub (local.get $x1) (local.get $min_x)))
        (if (global.get $stack_packet_count_enabled)
          (then
            (global.set $stack_packet_0049dd20_to_e0ad_entries
              (i32.add (global.get $stack_packet_0049dd20_to_e0ad_entries) (i32.const 1)))))
        (global.set $eip (i32.const 0x0049E0AD))
        (return)))

    (local.set $max_x (i32.load offset=0x5c (local.get $this_wa)))
    (if (i32.gt_s (local.get $x0) (local.get $max_x))
      (then
        (i32.store offset=0 (global.get $reg_base) (local.get $x0))
        (i32.store offset=20 (global.get $reg_base) (local.get $x1))
        (i32.store offset=4 (global.get $reg_base) (local.get $min_x))
        (i32.store offset=8 (global.get $reg_base) (local.get $max_x))
        (call $set_flags_sub
          (local.get $x0)
          (local.get $max_x)
          (i32.sub (local.get $x0) (local.get $max_x)))
        (if (global.get $stack_packet_count_enabled)
          (then
            (global.set $stack_packet_0049dd20_to_e0ad_entries
              (i32.add (global.get $stack_packet_0049dd20_to_e0ad_entries) (i32.const 1)))))
        (global.set $eip (i32.const 0x0049E0AD))
        (return)))

    (if (i32.lt_s (local.get $x0) (local.get $min_x))
      (then
        (i32.store offset=20 (local.get $esp_wa) (local.get $min_x))
        (local.set $x0 (local.get $min_x))))

    (if (i32.gt_s (local.get $x1) (local.get $max_x))
      (then
        (i32.store offset=24 (local.get $esp_wa) (local.get $max_x))
        (local.set $x1 (local.get $max_x))))

    (local.set $row_base (i32.load offset=0x3c (local.get $this_wa)))
    (local.set $row (i32.shl (local.get $row) (i32.const 2)))
    (local.set $arr_wa (call $g2w (i32.add (local.get $row_base) (local.get $row))))
    (local.set $row_head (i32.load (local.get $arr_wa)))
    (i32.store offset=0 (global.get $reg_base) (local.get $row_base))
    (i32.store offset=4 (global.get $reg_base) (local.get $min_x))
    (i32.store offset=8 (global.get $reg_base) (local.get $max_x))
    (i32.store offset=28 (global.get $reg_base) (local.get $row))
    (i32.store offset=20 (global.get $reg_base) (local.get $x1))
    (i32.store offset=12 (global.get $reg_base) (local.get $row_head))
    (call $set_flags_logic (local.get $row_head))
    (if (local.get $row_head)
      (then
        (if (global.get $stack_packet_count_enabled)
          (then
            (global.set $stack_packet_0049dd20_to_ddc7_entries
              (i32.add (global.get $stack_packet_0049dd20_to_ddc7_entries) (i32.const 1)))))
        (global.set $eip (i32.const 0x0049DDC7)))
      (else
        ;; Inline the empty-row insertion path when the node allocator does
        ;; not need to grow its backing chunk table.
        (local.set $m6 (i32.load offset=0x20 (local.get $this_wa)))
        (if (i32.eqz (local.get $m6))
          (then
            (if (global.get $stack_packet_count_enabled)
              (then
                (global.set $stack_packet_0049dd20_to_dd8b_entries
                  (i32.add (global.get $stack_packet_0049dd20_to_dd8b_entries) (i32.const 1)))))
            (global.set $eip (i32.const 0x0049DD8B))
            (return)))

        (local.set $node (i32.load offset=0x10 (local.get $this_wa)))
        (if (local.get $node)
          (then
            ;; 0x49d9a0 free-list allocator fast path.
            (local.set $node_wa (call $g2w (local.get $node)))
            (i32.store offset=0x10 (local.get $this_wa)
              (i32.load (local.get $node_wa)))
            (i32.store offset=0x20 (local.get $this_wa)
              (i32.sub (local.get $m6) (i32.const 1))))
          (else
            ;; 0x49d9d1 chunk allocator path, excluding the rare int3 case.
            (local.set $m0 (i32.load offset=0x18 (local.get $this_wa)))
            (local.set $m1 (i32.load offset=0x14 (local.get $this_wa)))
            (local.set $m2 (i32.load (local.get $this_wa)))
            (local.set $m4
              (i32.load (call $g2w
                (i32.add (local.get $m2) (i32.shl (local.get $m1) (i32.const 2))))))
            (local.set $node
              (i32.add (local.get $m4) (i32.shl (local.get $m0) (i32.const 4))))
            (local.set $node_wa (call $g2w (local.get $node)))
            (local.set $m6 (i32.sub (local.get $m6) (i32.const 1)))
            (local.set $t8 (i32.add (local.get $m0) (i32.const 1)))
            (local.set $m9 (i32.load offset=0x04 (local.get $this_wa)))
            (local.set $m10
              (i32.load (call $g2w
                (i32.add (local.get $m9) (i32.shl (local.get $m1) (i32.const 2))))))
            (if (i32.and
                  (i32.eq (local.get $t8) (local.get $m10))
                  (i32.and
                    (i32.eq
                      (i32.add (local.get $m1) (i32.const 1))
                      (i32.load offset=0x08 (local.get $this_wa)))
                    (i32.gt_s (local.get $m6) (i32.const 0))))
              (then
                (if (global.get $stack_packet_count_enabled)
                  (then
                    (global.set $stack_packet_0049dd20_to_dd8b_entries
                      (i32.add (global.get $stack_packet_0049dd20_to_dd8b_entries) (i32.const 1)))))
                (global.set $eip (i32.const 0x0049DD8B))
                (return)))
            (i32.store offset=0x20 (local.get $this_wa) (local.get $m6))
            (i32.store offset=0x18 (local.get $this_wa) (local.get $t8))
            (if (i32.eq (local.get $t8) (local.get $m10))
              (then
                (local.set $t7 (i32.add (local.get $m1) (i32.const 1)))
                (i32.store offset=0x14 (local.get $this_wa) (local.get $t7))
                (i32.store offset=0x18 (local.get $this_wa) (i32.const 0))
                (if (i32.eq (local.get $t7) (i32.load offset=0x08 (local.get $this_wa)))
                  (then
                    (i32.store offset=0x14 (local.get $this_wa) (i32.const -1))))))))

        ;; 0x49dd92..0x49ddbe: initialize first node for the empty row.
        (i32.store offset=0x04 (local.get $node_wa) (i32.const 0))
        (i32.store (local.get $node_wa) (i32.const 0))
        (i32.store offset=0x08 (local.get $node_wa)
          (i32.load offset=20 (local.get $esp_wa)))
        (i32.store offset=0x0c (local.get $node_wa) (local.get $x1))

        (i32.store (local.get $arr_wa) (local.get $node))

        (local.set $t7 (i32.load offset=0x40 (local.get $this_wa)))
        (i32.store (call $g2w (i32.add (local.get $t7) (local.get $row))) (local.get $node))

        (local.set $t5 (i32.load offset=0x44 (local.get $this_wa)))
        (i32.store (call $g2w (i32.add (local.get $t5) (local.get $row)))
          (i32.load offset=20 (local.get $esp_wa)))

        (local.set $t8 (i32.load offset=0x48 (local.get $this_wa)))
        (i32.store (call $g2w (i32.add (local.get $t8) (local.get $row))) (local.get $x1))

        (local.set $m10 (i32.load offset=0x4c (local.get $this_wa)))
        (local.set $count_ptr (i32.add (local.get $m10) (local.get $row)))
        (local.set $arr_wa (call $g2w (local.get $count_ptr)))
        (local.set $count_old (i32.load (local.get $arr_wa)))
        (i32.store (local.get $arr_wa) (i32.add (local.get $count_old) (i32.const 1)))
        (call $set_flags_add
          (local.get $row)
          (local.get $m10)
          (local.get $count_ptr))
        (call $set_flags_inc
          (local.get $count_old)
          (i32.add (local.get $count_old) (i32.const 1)))

        (if (global.get $stack_packet_count_enabled)
          (then
            (global.set $stack_packet_0049dd20_empty_inline_entries
              (i32.add (global.get $stack_packet_0049dd20_empty_inline_entries) (i32.const 1)))))

        (local.set $ret_eip (i32.load offset=16 (local.get $esp_wa)))
        (i32.store offset=0 (global.get $reg_base) (local.get $t5))
        (i32.store offset=4 (global.get $reg_base) (local.get $t8))
        (i32.store offset=8 (global.get $reg_base) (local.get $m10))
        (i32.store offset=28 (global.get $reg_base) (i32.load (local.get $esp_wa)))
        (i32.store offset=24 (global.get $reg_base) (i32.load offset=4 (local.get $esp_wa)))
        (i32.store offset=20 (global.get $reg_base) (i32.load offset=8 (local.get $esp_wa)))
        (i32.store offset=12 (global.get $reg_base) (i32.load offset=12 (local.get $esp_wa)))
        (i32.store offset=16 (global.get $reg_base) (i32.add (local.get $old_esp) (i32.const 16)))
        (global.set $eip (local.get $ret_eip))
        (return))))
