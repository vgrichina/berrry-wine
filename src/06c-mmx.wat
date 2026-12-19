  ;; ============================================================
  ;; MMX
  ;; ============================================================
  ;; The eight MMX registers live in i64 globals, not v128 ones, because that
  ;; is what the code we actually run wants. Across the two binaries that drive
  ;; this (Liquid War's blitter and SMACKW32's Smacker decoder) 222 of 236 and
  ;; 147 of 167 MMX instructions are whole-register moves, boolean ops and
  ;; 64-bit shifts -- all of which are one exact i64 instruction and would
  ;; otherwise pay a splat/extract round trip on every operation.
  ;;
  ;; The genuinely packed ops go the other way: they widen to v128, use the
  ;; real wasm SIMD instruction, and take lane 0 back. Those mappings are
  ;; exact, not approximations -- pmaddwd IS i32x4.dot_i16x8_s, paddusb IS
  ;; i8x16.add_sat_u, punpcklbw IS an i8x16.shuffle. Splatting means the upper
  ;; half computes the same result as the lower half and is discarded; that is
  ;; cheaper than masking and cannot introduce lane-crossing errors.
  ;;
  ;; Ordinary MMX enters TOP=0/all tags valid on successful execution.
  ;; MMX_FILE holds the physical mantissa; an MMX register is a slot whose
  ;; "needs 80" bit ($fpu_ext, 06 $phys80_*) is set, its image the value.

  (func $mmx_enter
    (global.set $fpu_top (i32.const 0))
    (global.set $fpu_tag (i32.const 255)))

  ;; Called at instruction completion, after memory access and decoder LOCK
  ;; rejection. A redirected memory fault must not create an entry effect.
  (func $mmx_complete
    (if (i32.eqz (global.get $eip_redirected)) (then (call $mmx_enter))))

  ;; ---- Register file ----
  ;; MMn is the i64 at $mmx_base + n*8 in this thread's $MMX_FILE slice. The
  ;; &7 keeps a stray index inside the slice.
  ;;
  ;; Every MMX operand goes through these two, so they are kept small enough
  ;; for V8 to inline into the handlers (perf micro mmx: the generic
  ;; $phys80_materialize / $phys80_write calls they used to make cost +20%
  ;; native instructions per MMX instruction after d1c848083).
  ;;
  ;; ---- lazy x87 side of an MMX write ($mmx_pend) ----
  ;; MMn IS physical x87 slot n: an MMX write leaves the mantissa n in
  ;; $MMX_FILE, SE 0xFFFF, the f64 approximation $phys80_decode gives for
  ;; it, the slot's "needs 80" bit set ($fpu_ext). Only
  ;; the mantissa is stored here; bit n of $mmx_pend records that the rest
  ;; is owed, and $mmx_flush writes it -- exactly the bytes the eager write
  ;; left, computed from the latest mantissa. Nothing but MMX code can run
  ;; between the write and the flush: MMX reads ask $mmx_pend first, and
  ;; every path that can look at the x87 side of a register flushes before
  ;; it does: 06's x87 entries ($fpu_exec_mem / $fpu_exec_reg, 
  ;; $th_ftol_native), 07d's native x87 arms (pend -> $svc -> $uop_x87 ->
  ;; 06), API dispatch (09b $win32_dispatch, 09e $win16_dispatch: CRT math
  ;; handlers read ST(0)), the win16 bridge save, the Delphi gmf fold, and
  ;; $phys80_sync, which every return to the host runs -- so between run()
  ;; calls (tests, snapshots, guest hashes, the host) memory holds exactly
  ;; the eager bytes and $mmx_pend is 0. FSAVE/FRSTOR/FSTENV/FLDENV/FNINIT
  ;; are x87 instructions, so they see the flushed image.
  (global $mmx_pend (mut i32) (i32.const 0))

  (func $mmx_get (param $i i32) (result i64)
    (local.set $i (i32.and (local.get $i) (i32.const 7)))
    ;; MMX code reads what MMX wrote (pending), or an image ($fpu_ext set);
    ;; an x87-written register's derivation becomes its image ($phys80_own).
    (if (i32.eqz (i32.and (i32.or (global.get $mmx_pend) (global.get $fpu_ext))
          (i32.shl (i32.const 1) (local.get $i))))
      (then (call $phys80_own (local.get $i))))
    (i64.load (i32.add (global.get $mmx_base) (i32.shl (local.get $i) (i32.const 3)))))

  (func $mmx_set (param $i i32) (param $v i64)
    (local.set $i (i32.and (local.get $i) (i32.const 7)))
    (i64.store (i32.add (global.get $mmx_base) (i32.shl (local.get $i) (i32.const 3))) (local.get $v))
    (if (i32.eqz (global.get $mmx_pend)) (then (global.set $fpu_direct (i32.const 0))))   ;; 06's gate
    (global.set $mmx_pend (i32.or (global.get $mmx_pend) (i32.shl (i32.const 1) (local.get $i)))))

  ;; Pay what the pending MMX writes owe the x87 side: for each slot, the
  ;; eager MMX write's $phys80_write with SE fixed at 0xFFFF minus the
  ;; mantissa store. The f64 approximation is the value $phys80_decode gives
  ;; for that SE, spelled out: -0.0 for a zero mantissa, else -inf when the
  ;; low 63 bits are clear, else the negated default NaN (test-mmx-set-f64.js
  ;; checks it against FLD m80 of the same image).
  (func $mmx_flush
    (local $m i32) (local $i i32) (local $v i64)
    (local.set $m (global.get $mmx_pend))
    (if (i32.eqz (local.get $m)) (then (return)))
    (global.set $mmx_pend (i32.const 0))
    (global.set $fpu_direct (global.get $fpu_direct_on))   ;; 06's gate reopens
    (loop $each
      (local.set $i (i32.ctz (local.get $m)))
      (local.set $v (i64.load (i32.add (global.get $mmx_base) (i32.shl (local.get $i) (i32.const 3)))))
      (f64.store (i32.add (global.get $fpu_base) (i32.shl (local.get $i) (i32.const 3)))
        (f64.reinterpret_i64
          (select (i64.const 0x8000000000000000)
            (select (i64.const 0xFFF0000000000000) (i64.const 0xFFF8000000000000)
              (i64.eqz (i64.and (local.get $v) (i64.const 0x7FFFFFFFFFFFFFFF))))
            (i64.eqz (local.get $v)))))
      (call $phys80_publish (local.get $i) (local.get $v) (i32.const 65535))
      (local.set $m (i32.and (local.get $m) (i32.sub (local.get $m) (i32.const 1))))
      (br_if $each (local.get $m))))

  ;; ============================================================
  ;; SSE base used by SDL2
  ;; ============================================================
  ;; XMM state lives in this thread's slice of $XMM_FILE (01-header.wat):
  ;; XMMn is the v128 at $xmm_base + n*16. Guest memory goes through
  ;; $gl128/$gs128 (one translation and one v128 op for a same-page operand)
  ;; or $gl32/$gs32 for the narrower forms, so page-edge, sparse-allocation
  ;; and DIB-backed operands obey the same translation rules as scalar code.
  ;; Only eight registers exist in 32-bit mode; the &7 keeps a stray index
  ;; inside this thread's own 128-byte slice.
  (func $xmm_addr (param $i i32) (result i32)
    (i32.add (global.get $xmm_base)
      (i32.shl (i32.and (local.get $i) (i32.const 7)) (i32.const 4))))

  (func $xmm_get (param $i i32) (result v128)
    (v128.load (call $xmm_addr (local.get $i))))

  (func $xmm_set (param $i i32) (param $v v128)
    (v128.store (call $xmm_addr (local.get $i)) (local.get $v)))

  ;; Preserve the x86 NaN sign/payload, quieting SNaN under the supported
  ;; reset (masked) environment. Wasm may otherwise canonicalize an FP NaN.
  (func $sse_promote_bits (param $bits i32) (result i64)
    (if (i32.and
          (i32.eq (i32.and (local.get $bits) (i32.const 0x7f800000)) (i32.const 0x7f800000))
          (i32.ne (i32.and (local.get $bits) (i32.const 0x7fffff)) (i32.const 0)))
      (then (return (i64.or (i64.const 0x7ff8000000000000)
        (i64.or (i64.shl (i64.extend_i32_u (i32.and (local.get $bits) (i32.const 0x80000000))) (i64.const 32))
                (i64.shl (i64.extend_i32_u (i32.and (local.get $bits) (i32.const 0x7fffff))) (i64.const 29)))))))
    (i64.reinterpret_f64 (f64.promote_f32 (f32.reinterpret_i32 (local.get $bits)))))

  (func $sse_promote_pair (param $v v128) (result v128)
    (i64x2.replace_lane 1
      (i64x2.replace_lane 0 (v128.const i32x4 0 0 0 0)
        (call $sse_promote_bits (i32x4.extract_lane 0 (local.get $v))))
      (call $sse_promote_bits (i32x4.extract_lane 1 (local.get $v)))))

  ;; Intel SDM vol.1 table 4-7: the first NaN operand wins (destination
  ;; first for legacy scalar arithmetic); masked SNaNs are quieted. Invalid
  ;; non-NaN operations return the negative QNaN indefinite. Do not depend
  ;; on Wasm's permitted NaN canonicalization or host operand selection.
  (func $sse_is_nan64 (param $b i64) (result i32)
    (i64.gt_u (i64.and (local.get $b) (i64.const 0x7fffffffffffffff))
      (i64.const 0x7ff0000000000000)))

  (func $sse_demote_bits (param $b i64) (result i32)
    (if (call $sse_is_nan64 (local.get $b)) (then
      (return (i32.or (i32.const 0x7fc00000)
        (i32.or (i32.wrap_i64 (i64.shr_u (i64.and (local.get $b)
          (i64.const 0x8000000000000000)) (i64.const 32)))
          (i32.wrap_i64 (i64.shr_u (i64.and (local.get $b)
            (i64.const 0x000fffffffffffff)) (i64.const 29))))))))
    (i32.reinterpret_f32 (f32.demote_f64 (f64.reinterpret_i64 (local.get $b)))))

  ;; Only the reset masked nearest/ties-even environment is supported.
  ;; ADDSD/MULSD/SUBSD/DIVSD preserve the destination's upper qword;
  ;; CVTPD2PS zeros it, while CVTDQ2PD writes both doubles exactly.
  (func $sse_double_result (param $sub i32) (param $d v128) (param $s v128) (result v128)
    (local $a i64) (local $b i64) (local $r f64)
    (if (i32.eq (local.get $sub) (i32.const 44)) (then
      (return (i32x4.replace_lane 1
        (i32x4.replace_lane 0 (v128.const i32x4 0 0 0 0)
          (call $sse_demote_bits (i64x2.extract_lane 0 (local.get $s))))
        (call $sse_demote_bits (i64x2.extract_lane 1 (local.get $s)))))))
    (if (i32.eq (local.get $sub) (i32.const 45)) (then
      (return (f64x2.replace_lane 1
        (f64x2.replace_lane 0 (v128.const i32x4 0 0 0 0)
          (f64.convert_i32_s (i32x4.extract_lane 0 (local.get $s))))
        (f64.convert_i32_s (i32x4.extract_lane 1 (local.get $s)))))))
    (local.set $a (i64x2.extract_lane 0 (local.get $d)))
    (local.set $b (i64x2.extract_lane 0 (local.get $s)))
    (if (call $sse_is_nan64 (local.get $a)) (then
      (return (i64x2.replace_lane 0 (local.get $d)
        (i64.or (local.get $a) (i64.const 0x0008000000000000))))))
    (if (call $sse_is_nan64 (local.get $b)) (then
      (return (i64x2.replace_lane 0 (local.get $d)
        (i64.or (local.get $b) (i64.const 0x0008000000000000))))))
    (if (i32.eq (local.get $sub) (i32.const 40)) (then
      (local.set $r (f64.add (f64.reinterpret_i64 (local.get $a)) (f64.reinterpret_i64 (local.get $b))))))
    (if (i32.eq (local.get $sub) (i32.const 41)) (then
      (local.set $r (f64.mul (f64.reinterpret_i64 (local.get $a)) (f64.reinterpret_i64 (local.get $b))))))
    (if (i32.eq (local.get $sub) (i32.const 42)) (then
      (local.set $r (f64.sub (f64.reinterpret_i64 (local.get $a)) (f64.reinterpret_i64 (local.get $b))))))
    (if (i32.eq (local.get $sub) (i32.const 43)) (then
      (local.set $r (f64.div (f64.reinterpret_i64 (local.get $a)) (f64.reinterpret_i64 (local.get $b))))))
    (i64x2.replace_lane 0 (local.get $d)
      (if (result i64) (f64.ne (local.get $r) (local.get $r))
        (then (i64.const 0xfff8000000000000))
        (else (i64.reinterpret_f64 (local.get $r))))))

  (func $xmm_lane_get (param $v v128) (param $lane i32) (result i32)
    (if (i32.eq (local.get $lane) (i32.const 0))
      (then (return (i32x4.extract_lane 0 (local.get $v)))))
    (if (i32.eq (local.get $lane) (i32.const 1))
      (then (return (i32x4.extract_lane 1 (local.get $v)))))
    (if (i32.eq (local.get $lane) (i32.const 2))
      (then (return (i32x4.extract_lane 2 (local.get $v)))))
    (i32x4.extract_lane 3 (local.get $v)))

  ;; SHUFPS has a runtime immediate, while WebAssembly's native shuffle lane
  ;; indices are compile-time immediates. Build the four selected dwords with
  ;; static replace-lane instructions so all 256 guest masks remain exact.
  (func $sse_shufps (param $d v128) (param $s v128) (param $imm i32) (result v128)
    (i32x4.replace_lane 3
      (i32x4.replace_lane 2
        (i32x4.replace_lane 1
          (i32x4.replace_lane 0 (i32x4.splat (i32.const 0))
            (call $xmm_lane_get (local.get $d)
              (i32.and (local.get $imm) (i32.const 3))))
          (call $xmm_lane_get (local.get $d)
            (i32.and (i32.shr_u (local.get $imm) (i32.const 2)) (i32.const 3))))
        (call $xmm_lane_get (local.get $s)
          (i32.and (i32.shr_u (local.get $imm) (i32.const 4)) (i32.const 3))))
      (call $xmm_lane_get (local.get $s)
        (i32.and (i32.shr_u (local.get $imm) (i32.const 6)) (i32.const 3)))))

  ;; CVTT* converts with truncation toward zero and returns x86's integer
  ;; indefinite value for NaN or overflow. WebAssembly's saturating conversion
  ;; avoids a host trap; explicit bounds restore x86's high-overflow behavior.
  (func $sse_cvtt_f32_i32 (param $v f32) (result i32)
    (if (i32.or
          (f32.ne (local.get $v) (local.get $v))
          (i32.or
            (f32.ge (local.get $v) (f32.const 2147483648))
            (f32.lt (local.get $v) (f32.const -2147483648))))
      (then (return (i32.const 0x80000000))))
    (i32.trunc_sat_f32_s (local.get $v)))

  ;; Scalar unordered comparison sets independent ZF/PF/CF values. Do not
  ;; synthesize an integer subtraction: its parity/sign flags are different.
  ;; MXCSR exception reporting is not yet modeled by this SSE subset.
  ;; COMISS/UCOMISS write ZF/PF/CF from the compare and clear OF/SF/AF, so
  ;; every flag the lazy record models is known here and nothing needs to be
  ;; read back from it: write the exact-raw record (mode 9, the shape
  ;; $load_eflags produces) directly. DF and $eflags_extra are untouched.
  ;;   greater 000, less CF, equal ZF, unordered ZF|PF|CF
  (func $sse_compare_flags (param $a f32) (param $b f32)
    (local $un i32)
    (local.set $un (i32.or (f32.ne (local.get $a) (local.get $a))
                           (f32.ne (local.get $b) (local.get $b))))
    (global.set $flag_op (i32.const 9))
    (global.set $flag_sign_shift (i32.const 31))
    (global.set $flag_a (i32.or
      (i32.or (f32.lt (local.get $a) (local.get $b)) (local.get $un))
      (i32.shl (local.get $un) (i32.const 1))))
    (global.set $flag_b (i32.const 0))
    (global.set $flag_res (i32.eqz (i32.or (f32.eq (local.get $a) (local.get $b))
                                           (local.get $un)))))

  ;; CMPPS predicates 0..7: EQ, LT, LE, UNORD, NEQ, NLT, NLE, ORD. A true
  ;; lane is all ones. The negated predicates are true for unordered inputs,
  ;; matching x86 rather than WebAssembly's NaN-false ordered comparisons.
  (func $sse_cmp_lane (param $a f32) (param $b f32) (param $pred i32) (result i32)
    (local $u i32)
    (local.set $pred (i32.and (local.get $pred) (i32.const 7)))
    (local.set $u (i32.or (f32.ne (local.get $a) (local.get $a))
                          (f32.ne (local.get $b) (local.get $b))))
    (if (i32.eq (local.get $pred) (i32.const 0))
      (then (return (select (i32.const -1) (i32.const 0)
        (i32.and (i32.eqz (local.get $u)) (f32.eq (local.get $a) (local.get $b)))))))
    (if (i32.eq (local.get $pred) (i32.const 1))
      (then (return (select (i32.const -1) (i32.const 0)
        (i32.and (i32.eqz (local.get $u)) (f32.lt (local.get $a) (local.get $b)))))))
    (if (i32.eq (local.get $pred) (i32.const 2))
      (then (return (select (i32.const -1) (i32.const 0)
        (i32.and (i32.eqz (local.get $u)) (f32.le (local.get $a) (local.get $b)))))))
    (if (i32.eq (local.get $pred) (i32.const 3))
      (then (return (select (i32.const -1) (i32.const 0) (local.get $u)))))
    (if (i32.eq (local.get $pred) (i32.const 4))
      (then (return (select (i32.const -1) (i32.const 0)
        (i32.or (local.get $u) (f32.ne (local.get $a) (local.get $b)))))))
    (if (i32.eq (local.get $pred) (i32.const 5))
      (then (return (select (i32.const -1) (i32.const 0)
        (i32.or (local.get $u) (f32.ge (local.get $a) (local.get $b)))))))
    (if (i32.eq (local.get $pred) (i32.const 6))
      (then (return (select (i32.const -1) (i32.const 0)
        (i32.or (local.get $u) (f32.gt (local.get $a) (local.get $b)))))))
    (select (i32.const -1) (i32.const 0) (i32.eqz (local.get $u))))

  (func $sse_cmpps (param $a v128) (param $b v128) (param $pred i32) (result v128)
    (i32x4.replace_lane 3
      (i32x4.replace_lane 2
        (i32x4.replace_lane 1
          (i32x4.replace_lane 0 (i32x4.splat (i32.const 0))
            (call $sse_cmp_lane (f32x4.extract_lane 0 (local.get $a))
              (f32x4.extract_lane 0 (local.get $b)) (local.get $pred)))
          (call $sse_cmp_lane (f32x4.extract_lane 1 (local.get $a))
            (f32x4.extract_lane 1 (local.get $b)) (local.get $pred)))
        (call $sse_cmp_lane (f32x4.extract_lane 2 (local.get $a))
          (f32x4.extract_lane 2 (local.get $b)) (local.get $pred)))
      (call $sse_cmp_lane (f32x4.extract_lane 3 (local.get $a))
        (f32x4.extract_lane 3 (local.get $b)) (local.get $pred))))

  ;; ---- SSE2 XMM forms (GameMaker:Studio runner, Spelunky Classic HD) ----
  ;; Decoder table: mandatory prefix (1=66, 2=F3, 3=F2), secondary opcode and
  ;; ModRM reg field -> descriptor sub | flags, or -1 for a form we do not
  ;; implement (it then falls through to the old fail-fast gates).
  ;;   0x100 STORE    r/m operand is the destination (434 for memory)
  ;;   0x200 IMM8     an immediate follows the ModRM operand
  ;;   0x400 REGONLY  memory form is invalid      0x800 MEMONLY register invalid
  ;;   0x1000 GROUP   0F73 shift group: r/m is both source and destination
  ;; Bitwise and whole-register moves reuse the SSE1 subops (0 move, 1 xor,
  ;; 22 and, 23 andn, 24 or, 30 low-qword load/store). New subops 53..80:
  ;;   53 MOVQ (low qword, upper zeroed)  54/55 UNPCKLPD/UNPCKHPD
  ;;   56 UCOMISD/COMISD  57/58/59 ADDPD/MULPD/SUBPD  60 PSHUFD
  ;;   61/62 PSRLQ/PSLLQ imm  63 PCMPEQD  64 SHUFPD  65 PSRLQ xmm  66 PADDQ
  ;;   67 PMOVMSKB r32  68 PMAXSW  69 PSLLQ xmm  70 PSUBD  71 PSUBQ
  ;;   72 CVTSI2SD  73 CVTTSD2SI  74 CVTSD2SI  75 SQRTSD  76 CVTSD2SS  77 CMPSD
  ;;   78 PSRLDQ imm8 (register only, whole 128-bit byte shift)
  ;;   79 PCMPGTD (register only; m128 alignment/fault semantics not admitted)
  ;;   80 PUNPCKLDQ (register only; interleave the low two dwords)
  ;; Packed m128 operands are not alignment-checked (MOVAPS already is not).
  (func $sse2_form (param $pfx i32) (param $op i32) (param $reg i32) (result i32)
    (if (i32.eq (local.get $pfx) (i32.const 1)) (then
      (if (i32.eq (local.get $op) (i32.const 0x12)) (then (return (i32.const 0x81E))))
      (if (i32.eq (local.get $op) (i32.const 0x13)) (then (return (i32.const 0x91E))))
      (if (i32.eq (local.get $op) (i32.const 0x14)) (then (return (i32.const 54))))
      (if (i32.eq (local.get $op) (i32.const 0x15)) (then (return (i32.const 55))))
      (if (i32.eq (local.get $op) (i32.const 0x28)) (then (return (i32.const 0))))
      (if (i32.eq (local.get $op) (i32.const 0x29)) (then (return (i32.const 0x100))))
      (if (i32.eq (local.get $op) (i32.const 0x2E)) (then (return (i32.const 56))))
      (if (i32.eq (local.get $op) (i32.const 0x2F)) (then (return (i32.const 56))))
      (if (i32.eq (local.get $op) (i32.const 0x54)) (then (return (i32.const 22))))
      (if (i32.eq (local.get $op) (i32.const 0x55)) (then (return (i32.const 23))))
      (if (i32.eq (local.get $op) (i32.const 0x56)) (then (return (i32.const 24))))
      (if (i32.eq (local.get $op) (i32.const 0x57)) (then (return (i32.const 1))))
      (if (i32.eq (local.get $op) (i32.const 0x58)) (then (return (i32.const 57))))
      (if (i32.eq (local.get $op) (i32.const 0x59)) (then (return (i32.const 58))))
      (if (i32.eq (local.get $op) (i32.const 0x5C)) (then (return (i32.const 59))))
      (if (i32.eq (local.get $op) (i32.const 0x62)) (then (return (i32.const 0x450))))
      (if (i32.eq (local.get $op) (i32.const 0x66)) (then (return (i32.const 0x44F))))
      (if (i32.eq (local.get $op) (i32.const 0x6F)) (then (return (i32.const 0))))
      (if (i32.eq (local.get $op) (i32.const 0x70)) (then (return (i32.const 0x23C))))
      (if (i32.eq (local.get $op) (i32.const 0x73)) (then
        (if (i32.eq (local.get $reg) (i32.const 3)) (then (return (i32.const 0x164E))))
        (if (i32.eq (local.get $reg) (i32.const 2)) (then (return (i32.const 0x163D))))
        (if (i32.eq (local.get $reg) (i32.const 6)) (then (return (i32.const 0x163E))))
        (return (i32.const -1))))
      (if (i32.eq (local.get $op) (i32.const 0x76)) (then (return (i32.const 63))))
      (if (i32.eq (local.get $op) (i32.const 0x7F)) (then (return (i32.const 0x100))))
      (if (i32.eq (local.get $op) (i32.const 0xC6)) (then (return (i32.const 0x240))))
      (if (i32.eq (local.get $op) (i32.const 0xD3)) (then (return (i32.const 65))))
      (if (i32.eq (local.get $op) (i32.const 0xD4)) (then (return (i32.const 66))))
      (if (i32.eq (local.get $op) (i32.const 0xD6)) (then (return (i32.const 0x135))))
      (if (i32.eq (local.get $op) (i32.const 0xD7)) (then (return (i32.const 0x443))))
      (if (i32.eq (local.get $op) (i32.const 0xDB)) (then (return (i32.const 22))))
      (if (i32.eq (local.get $op) (i32.const 0xDF)) (then (return (i32.const 23))))
      (if (i32.eq (local.get $op) (i32.const 0xEB)) (then (return (i32.const 24))))
      (if (i32.eq (local.get $op) (i32.const 0xEE)) (then (return (i32.const 68))))
      (if (i32.eq (local.get $op) (i32.const 0xEF)) (then (return (i32.const 1))))
      (if (i32.eq (local.get $op) (i32.const 0xF3)) (then (return (i32.const 69))))
      (if (i32.eq (local.get $op) (i32.const 0xFA)) (then (return (i32.const 70))))
      (if (i32.eq (local.get $op) (i32.const 0xFB)) (then (return (i32.const 71))))
      (return (i32.const -1))))
    (if (i32.eq (local.get $pfx) (i32.const 2)) (then
      (if (i32.eq (local.get $op) (i32.const 0x7E)) (then (return (i32.const 53))))
      (return (i32.const -1))))
    (if (i32.eq (local.get $pfx) (i32.const 3)) (then
      (if (i32.eq (local.get $op) (i32.const 0x2A)) (then (return (i32.const 72))))
      (if (i32.eq (local.get $op) (i32.const 0x2C)) (then (return (i32.const 73))))
      (if (i32.eq (local.get $op) (i32.const 0x2D)) (then (return (i32.const 74))))
      (if (i32.eq (local.get $op) (i32.const 0x51)) (then (return (i32.const 75))))
      (if (i32.eq (local.get $op) (i32.const 0x5A)) (then (return (i32.const 76))))
      (if (i32.eq (local.get $op) (i32.const 0xC2)) (then (return (i32.const 0x24D))))))
    (i32.const -1))

  ;; Exact memory operand width per SSE2 subop: m32 for CVTSI2SD, m64 for
  ;; the scalar-double and MOVQ forms, m128 otherwise.
  (func $sse2_load (param $sub i32) (param $addr i32) (result v128)
    (if (i32.eq (local.get $sub) (i32.const 72))
      (then (return (i32x4.replace_lane 0 (v128.const i32x4 0 0 0 0)
        (call $gl32 (local.get $addr))))))
    (if (i32.or (i32.eq (local.get $sub) (i32.const 53))
          (i32.or (i32.eq (local.get $sub) (i32.const 56))
                  (i32.and (i32.ge_u (local.get $sub) (i32.const 73))
                           (i32.le_u (local.get $sub) (i32.const 77)))))
      (then (return (i64x2.replace_lane 0 (v128.const i32x4 0 0 0 0)
        (call $gl64 (local.get $addr))))))
    (call $gl128 (local.get $addr)))

  ;; Scalar double arithmetic with x86 NaN rules (see $sse_double_result):
  ;; first NaN operand wins, quieted; invalid gives the negative indefinite.
  ;; $k: 0 add, 1 mul, 2 sub.
  (func $sse_f64_arith (param $k i32) (param $a i64) (param $b i64) (result i64)
    (local $r f64)
    (if (call $sse_is_nan64 (local.get $a))
      (then (return (i64.or (local.get $a) (i64.const 0x0008000000000000)))))
    (if (call $sse_is_nan64 (local.get $b))
      (then (return (i64.or (local.get $b) (i64.const 0x0008000000000000)))))
    (local.set $r
      (if (result f64) (i32.eqz (local.get $k))
        (then (f64.add (f64.reinterpret_i64 (local.get $a)) (f64.reinterpret_i64 (local.get $b))))
        (else (if (result f64) (i32.eq (local.get $k) (i32.const 1))
          (then (f64.mul (f64.reinterpret_i64 (local.get $a)) (f64.reinterpret_i64 (local.get $b))))
          (else (f64.sub (f64.reinterpret_i64 (local.get $a)) (f64.reinterpret_i64 (local.get $b))))))))
    (if (result i64) (f64.ne (local.get $r) (local.get $r))
      (then (i64.const 0xfff8000000000000))
      (else (i64.reinterpret_f64 (local.get $r)))))

  ;; COMISD/UCOMISD: the double-precision twin of $sse_compare_flags.
  (func $sse_compare_flags_f64 (param $a f64) (param $b f64)
    (local $un i32)
    (local.set $un (i32.or (f64.ne (local.get $a) (local.get $a))
                           (f64.ne (local.get $b) (local.get $b))))
    (global.set $flag_op (i32.const 9))
    (global.set $flag_sign_shift (i32.const 31))
    (global.set $flag_a (i32.or
      (i32.or (f64.lt (local.get $a) (local.get $b)) (local.get $un))
      (i32.shl (local.get $un) (i32.const 1))))
    (global.set $flag_b (i32.const 0))
    (global.set $flag_res (i32.eqz (i32.or (f64.eq (local.get $a) (local.get $b))
                                           (local.get $un)))))

  ;; CMPSD predicates 0..7, as $sse_cmp_lane: true is all ones.
  (func $sse_cmp_f64 (param $a f64) (param $b f64) (param $pred i32) (result i64)
    (local $u i32) (local $t i32)
    (local.set $pred (i32.and (local.get $pred) (i32.const 7)))
    (local.set $u (i32.or (f64.ne (local.get $a) (local.get $a))
                          (f64.ne (local.get $b) (local.get $b))))
    (local.set $t (i32.eqz (local.get $u)))
    (if (i32.eq (local.get $pred) (i32.const 0))
      (then (local.set $t (i32.and (i32.eqz (local.get $u)) (f64.eq (local.get $a) (local.get $b))))))
    (if (i32.eq (local.get $pred) (i32.const 1))
      (then (local.set $t (i32.and (i32.eqz (local.get $u)) (f64.lt (local.get $a) (local.get $b))))))
    (if (i32.eq (local.get $pred) (i32.const 2))
      (then (local.set $t (i32.and (i32.eqz (local.get $u)) (f64.le (local.get $a) (local.get $b))))))
    (if (i32.eq (local.get $pred) (i32.const 3)) (then (local.set $t (local.get $u))))
    (if (i32.eq (local.get $pred) (i32.const 4))
      (then (local.set $t (i32.or (local.get $u) (f64.ne (local.get $a) (local.get $b))))))
    (if (i32.eq (local.get $pred) (i32.const 5))
      (then (local.set $t (i32.or (local.get $u) (f64.ge (local.get $a) (local.get $b))))))
    (if (i32.eq (local.get $pred) (i32.const 6))
      (then (local.set $t (i32.or (local.get $u) (f64.gt (local.get $a) (local.get $b))))))
    (select (i64.const -1) (i64.const 0) (local.get $t)))

  ;; Double to int32 with x86's integer indefinite for NaN/out of range.
  ;; $round: 0 truncate (CVTTSD2SI), 1 nearest-even (CVTSD2SI, reset MXCSR).
  (func $sse_f64_to_i32 (param $v f64) (param $round i32) (result i32)
    (if (local.get $round) (then (local.set $v (f64.nearest (local.get $v)))))
    (if (i32.or (f64.ne (local.get $v) (local.get $v))
          (i32.or (f64.ge (local.get $v) (f64.const 2147483648))
                  (f64.le (local.get $v) (f64.const -2147483649))))
      (then (return (i32.const 0x80000000))))
    (i32.trunc_sat_f64_s (local.get $v)))

  ;; 64-bit lane shift with x86's count semantics: counts above 63 clear.
  (func $sse_q_shift (param $v v128) (param $count i64) (param $left i32) (result v128)
    (if (i64.gt_u (local.get $count) (i64.const 63))
      (then (return (v128.const i32x4 0 0 0 0))))
    (if (result v128) (local.get $left)
      (then (i64x2.shl (local.get $v) (i32.wrap_i64 (local.get $count))))
      (else (i64x2.shr_u (local.get $v) (i32.wrap_i64 (local.get $count))))))

  ;; Execute SSE2 subops 53..80. $d is the destination's old value, $s the
  ;; source (register value or the exact-width memory read); for 72 the
  ;; caller has already placed the GPR/m32 integer in lane 0.
  (func $sse2_exec (param $sub i32) (param $dst i32) (param $d v128) (param $s v128) (param $imm i32)
    (local $v v128) (local $sq f64) (local $b i64)
    (if (i32.eq (local.get $sub) (i32.const 53)) (then
      (local.set $v (i64x2.replace_lane 0 (v128.const i32x4 0 0 0 0)
        (i64x2.extract_lane 0 (local.get $s))))))
    (if (i32.eq (local.get $sub) (i32.const 54)) (then
      (local.set $v (i8x16.shuffle 0 1 2 3 4 5 6 7 16 17 18 19 20 21 22 23
        (local.get $d) (local.get $s)))))
    (if (i32.eq (local.get $sub) (i32.const 55)) (then
      (local.set $v (i8x16.shuffle 8 9 10 11 12 13 14 15 24 25 26 27 28 29 30 31
        (local.get $d) (local.get $s)))))
    (if (i32.eq (local.get $sub) (i32.const 56)) (then
      (call $sse_compare_flags_f64 (f64x2.extract_lane 0 (local.get $d))
        (f64x2.extract_lane 0 (local.get $s)))
      (return)))
    (if (i32.and (i32.ge_u (local.get $sub) (i32.const 57))
                 (i32.le_u (local.get $sub) (i32.const 59))) (then
      (local.set $v (i64x2.replace_lane 1
        (i64x2.replace_lane 0 (v128.const i32x4 0 0 0 0)
          (call $sse_f64_arith (i32.sub (local.get $sub) (i32.const 57))
            (i64x2.extract_lane 0 (local.get $d)) (i64x2.extract_lane 0 (local.get $s))))
        (call $sse_f64_arith (i32.sub (local.get $sub) (i32.const 57))
          (i64x2.extract_lane 1 (local.get $d)) (i64x2.extract_lane 1 (local.get $s)))))))
    (if (i32.eq (local.get $sub) (i32.const 60)) (then
      (local.set $v (call $sse_shufps (local.get $s) (local.get $s) (local.get $imm)))))
    (if (i32.eq (local.get $sub) (i32.const 61)) (then
      (local.set $v (call $sse_q_shift (local.get $d)
        (i64.extend_i32_u (i32.and (local.get $imm) (i32.const 0xFF))) (i32.const 0)))))
    (if (i32.eq (local.get $sub) (i32.const 62)) (then
      (local.set $v (call $sse_q_shift (local.get $d)
        (i64.extend_i32_u (i32.and (local.get $imm) (i32.const 0xFF))) (i32.const 1)))))
    (if (i32.eq (local.get $sub) (i32.const 63)) (then
      (local.set $v (i32x4.eq (local.get $d) (local.get $s)))))
    (if (i32.eq (local.get $sub) (i32.const 64)) (then
      (local.set $v (i64x2.replace_lane 1
        (i64x2.replace_lane 0 (v128.const i32x4 0 0 0 0)
          (select (i64x2.extract_lane 1 (local.get $d)) (i64x2.extract_lane 0 (local.get $d))
            (i32.and (local.get $imm) (i32.const 1))))
        (select (i64x2.extract_lane 1 (local.get $s)) (i64x2.extract_lane 0 (local.get $s))
          (i32.and (local.get $imm) (i32.const 2)))))))
    (if (i32.eq (local.get $sub) (i32.const 65)) (then
      (local.set $v (call $sse_q_shift (local.get $d)
        (i64x2.extract_lane 0 (local.get $s)) (i32.const 0)))))
    (if (i32.eq (local.get $sub) (i32.const 66)) (then
      (local.set $v (i64x2.add (local.get $d) (local.get $s)))))
    (if (i32.eq (local.get $sub) (i32.const 67)) (then
      (call $set_reg (local.get $dst) (i8x16.bitmask (local.get $s)))
      (return)))
    (if (i32.eq (local.get $sub) (i32.const 68)) (then
      (local.set $v (i16x8.max_s (local.get $d) (local.get $s)))))
    (if (i32.eq (local.get $sub) (i32.const 69)) (then
      (local.set $v (call $sse_q_shift (local.get $d)
        (i64x2.extract_lane 0 (local.get $s)) (i32.const 1)))))
    (if (i32.eq (local.get $sub) (i32.const 70)) (then
      (local.set $v (i32x4.sub (local.get $d) (local.get $s)))))
    (if (i32.eq (local.get $sub) (i32.const 71)) (then
      (local.set $v (i64x2.sub (local.get $d) (local.get $s)))))
    (if (i32.eq (local.get $sub) (i32.const 72)) (then
      (local.set $v (f64x2.replace_lane 0 (local.get $d)
        (f64.convert_i32_s (i32x4.extract_lane 0 (local.get $s)))))))
    (if (i32.or (i32.eq (local.get $sub) (i32.const 73))
                (i32.eq (local.get $sub) (i32.const 74))) (then
      (call $set_reg (local.get $dst)
        (call $sse_f64_to_i32 (f64x2.extract_lane 0 (local.get $s))
          (i32.eq (local.get $sub) (i32.const 74))))
      (return)))
    (if (i32.eq (local.get $sub) (i32.const 75)) (then
      ;; NaN source: quieted source. Negative non-zero: indefinite. -0 stays.
      (local.set $b (i64x2.extract_lane 0 (local.get $s)))
      (local.set $sq (f64.sqrt (f64.reinterpret_i64 (local.get $b))))
      (local.set $v (i64x2.replace_lane 0 (local.get $d)
        (if (result i64) (call $sse_is_nan64 (local.get $b))
          (then (i64.or (local.get $b) (i64.const 0x0008000000000000)))
          (else (if (result i64) (f64.ne (local.get $sq) (local.get $sq))
            (then (i64.const 0xfff8000000000000))
            (else (i64.reinterpret_f64 (local.get $sq))))))))))
    (if (i32.eq (local.get $sub) (i32.const 76)) (then
      (local.set $v (i32x4.replace_lane 0 (local.get $d)
        (call $sse_demote_bits (i64x2.extract_lane 0 (local.get $s)))))))
    (if (i32.eq (local.get $sub) (i32.const 77)) (then
      (local.set $v (i64x2.replace_lane 0 (local.get $d)
        (call $sse_cmp_f64 (f64x2.extract_lane 0 (local.get $d))
          (f64x2.extract_lane 0 (local.get $s)) (local.get $imm))))))
    (if (i32.eq (local.get $sub) (i32.const 78)) (then
      ;; Intel PSRLDQ: unsigned byte count, not a lane shift or masked count.
      ;; Swizzle selects source byte i+count, zeroing indices beyond byte 15.
      ;; Test count first so byte-index addition cannot wrap for large imm8.
      (if (i32.lt_u (local.get $imm) (i32.const 16)) (then
        (local.set $v (i8x16.swizzle (local.get $d)
          (i8x16.add (v128.const i8x16 0 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15)
            (i8x16.splat (local.get $imm)))))))))
    (if (i32.eq (local.get $sub) (i32.const 79)) (then
      ;; Intel PCMPGTD: four signed dword comparisons, all-ones/zero per lane.
      ;; Both old operands are captured before this sole destination write;
      ;; source aliases are valid and no flags or MMX/x87 state are touched.
      (local.set $v (i32x4.gt_s (local.get $d) (local.get $s)))))
    (if (i32.eq (local.get $sub) (i32.const 80)) (then
      ;; Intel PUNPCKLDQ: dword lanes d0,s0,d1,s1; high halves are discarded.
      ;; Captured old operands also handle dst==src without overwriting d1.
      (local.set $v (i8x16.shuffle 0 1 2 3 16 17 18 19 4 5 6 7 20 21 22 23
        (local.get $d) (local.get $s)))))
    (call $xmm_set (local.get $dst) (local.get $v)))

  ;; One threaded handler per operand shape, one br_table over the subop.
  ;; Subops (op bits 8..15), shared by all three shapes:
  ;;   0 move (MOVAPS/MOVUPS)  1 XORPS  2 MOVSS  3 UNPCKLPS  4 MOVLHPS/MOVHPS
  ;;   5 CVTTPS2PI  6 CVTTSS2SI  7 SHUFPS (imm8 in op bits 16..23)
  ;;   8/9 ADDPS/MULPS  10/11 ADDSS/MULSS  12 UCOMISS/COMISS  13/14 DIVSS/SUBSS
  ;;   15/16 DIVPS/SUBPS  17 CVTSI2SS  18 CVTSS2SI  19..26 SQRTPS RSQRTPS RCPPS
  ;;   ANDPS ANDNPS ORPS MAXPS MINPS  27..29 SQRTSS RSQRTSS RCPSS  30 MOVLPS
  ;;   31 CMPPS (predicate in op bits 16..23)  32 MOVMSKPS
  ;;   33 MOVNTPS store (instruction offset within block in op bits16..31)
  ;;   46/47 MINSS/MAXSS (source bits on equality or unordered, m32 only)
  ;;   48 CMPSS (SSE1 predicate in op bits 16..23, m32 only)
  ;;   49 UNPCKHPS (m128 instruction offset in op bits 16..31)
  ;;   50 MOVHLPS (register source high64 into destination low64)
  ;;   51 CVTPS2PI (low two singles to MMX, reset nearest/ties-even only)
  ;;   52 CVTPI2PS (two signed MMX/m64 dwords to low singles, nearest-even)
  ;; Intel 243191-002 3-122 refines SDM 3-281's general MMX-transition text:
  ;; CVTPI2PS rr sets TOP=0/all tags valid; its memory form does not transition.
  ;; Only that representable TOP/occupancy state is modeled. Separate MMX/x87
  ;; value files still cannot model mantissa aliasing or x87 exponent patterns;
  ;; runtime MXCSR/status and pending/unmasked exceptions are not implemented.
  ;; Scalar forms preserve the destination's upper 96 bits. RSQRT*/RCP* are
  ;; exact here where silicon gives ~12 bits -- the safe direction, and callers
  ;; that care refine with Newton-Raphson (B&W2's normalizer at 0x00962cb6).
  ;; MINPS/MAXPS return the SOURCE when unordered or equal: wasm pmin/pmax with
  ;; the operands swapped, not f32x4.min/max, which propagate NaN.
  ;;
  ;; This used to be an if-chain over ~20 subops plus two helper calls, with
  ;; the registers in i64 globals behind eight-way branches -- on Black & White
  ;; 2 these three handlers are ~19% of all threaded ops.
  (func $th_sse_rr (param $op i32)
    (local $nx_fn i32) (local $nx_op i32) (local $sub i32) (local $dst i32) (local $src i32)
    (local $dp i32) (local $d v128) (local $s v128) (local $v v128)
    (local.set $sub (i32.and (i32.shr_u (local.get $op) (i32.const 8)) (i32.const 0xFF)))
    (local.set $dst (i32.and (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 0xF)))
    (local.set $src (i32.and (local.get $op) (i32.const 0xF)))
    (local.set $dp (call $xmm_addr (local.get $dst)))
    (local.set $d (v128.load (local.get $dp)))
    (local.set $s (call $xmm_get (local.get $src)))
    (if (i32.ge_u (local.get $sub) (i32.const 53)) (then
      ;; CVTSI2SD's register source is a GPR, not an XMM register.
      (if (i32.eq (local.get $sub) (i32.const 72))
        (then (local.set $s (i32x4.splat (call $get_reg (local.get $src))))))
      (call $sse2_exec (local.get $sub) (local.get $dst) (local.get $d) (local.get $s)
        (i32.shr_u (local.get $op) (i32.const 16)))
      (dispatch-next)))
    (if (i32.eq (local.get $sub) (i32.const 52)) (then
      ;; The ModRM source is MMX, independent of XMM/GPR with the same number.
      (local.set $s (i64x2.splat (call $mmx_get (local.get $src))))
      (call $xmm_set (local.get $dst) (i64x2.replace_lane 0 (local.get $d)
        (i64x2.extract_lane 0 (f32x4.convert_i32x4_s (local.get $s)))))
      (global.set $fpu_top (i32.const 0))
      (global.set $fpu_tag (i32.const 255))
      (dispatch-next)))
    (if (i32.eq (local.get $sub) (i32.const 51)) (then
      (call $mmx_commit (local.get $dst)
        (i64.or
          (i64.extend_i32_u (call $sse_cvtt_f32_i32
            (f32.nearest (f32x4.extract_lane 0 (local.get $s)))))
          (i64.shl (i64.extend_i32_u (call $sse_cvtt_f32_i32
            (f32.nearest (f32x4.extract_lane 1 (local.get $s))))) (i64.const 32))))
      ;; fpu_tag is one occupied bit per physical register, not Intel's
      ;; two-bit tag encoding: 255 packs to the architectural valid word 0.
      (global.set $fpu_top (i32.const 0))
      (global.set $fpu_tag (i32.const 255))
      (dispatch-next)))
    (if (i32.eq (local.get $sub) (i32.const 50)) (then
      ;; Both snapshots predate the write, including a self-alias. Copy raw bits.
      (call $xmm_set (local.get $dst) (i64x2.replace_lane 0 (local.get $d)
        (i64x2.extract_lane 1 (local.get $s))))
      (dispatch-next)))
    (if (i32.eq (local.get $sub) (i32.const 49)) (then
      ;; Snapshot both sources before writing, including self aliases. Raw bits.
      (call $xmm_set (local.get $dst)
        (i8x16.shuffle 8 9 10 11 24 25 26 27 12 13 14 15 28 29 30 31
          (local.get $d) (local.get $s)))
      (dispatch-next)))
    (if (i32.eq (local.get $sub) (i32.const 48)) (then
      (call $xmm_set (local.get $dst) (i32x4.replace_lane 0 (local.get $d)
        (call $sse_cmp_lane (f32x4.extract_lane 0 (local.get $d))
          (f32x4.extract_lane 0 (local.get $s))
          (i32.shr_u (local.get $op) (i32.const 16)))))
      (dispatch-next)))
    (if (i32.or (i32.eq (local.get $sub) (i32.const 46))
                (i32.eq (local.get $sub) (i32.const 47))) (then
      ;; Pseudo-min/max select their first operand on equality or NaN.
      ;; Keep the selected bits (including NaN payloads) and upper 96 bits.
      (local.set $v (if (result v128) (i32.eq (local.get $sub) (i32.const 46))
        (then (f32x4.pmin (local.get $s) (local.get $d)))
        (else (f32x4.pmax (local.get $s) (local.get $d)))))
      (call $xmm_set (local.get $dst) (i32x4.replace_lane 0 (local.get $d)
        (i32x4.extract_lane 0 (local.get $v))))
      (dispatch-next)))
    (if (i32.and (i32.ge_u (local.get $sub) (i32.const 40))
                 (i32.le_u (local.get $sub) (i32.const 45))) (then
      (call $xmm_set (local.get $dst)
        (call $sse_double_result (local.get $sub) (local.get $d) (local.get $s)))
      (dispatch-next)))
    ;; Legacy SSE2 reshape operations. The emulator supports the reset MXCSR
    ;; rounding mode (nearest, ties even); LDMXCSR remains unsupported, so no
    ;; guest can silently select an unimplemented rounding/environment mode.
    ;; MOVD's register source/destination is a GPR, never an MMX register.
    (if (i32.eq (local.get $sub) (i32.const 34)) (then
      (call $xmm_set (local.get $dst) (i32x4.replace_lane 0
        (v128.const i32x4 0 0 0 0) (call $get_reg (local.get $src))))
      (dispatch-next)))
    (if (i32.eq (local.get $sub) (i32.const 35)) (then
      (call $set_reg (local.get $dst) (i32x4.extract_lane 0 (local.get $s)))
      (dispatch-next)))
    (if (i32.eq (local.get $sub) (i32.const 36)) (then
      (call $xmm_set (local.get $dst) (f32x4.convert_i32x4_s (local.get $s)))
      (dispatch-next)))
    (if (i32.eq (local.get $sub) (i32.const 37)) (then
      (call $xmm_set (local.get $dst) (i64x2.replace_lane 0 (local.get $d)
        (i64x2.extract_lane 0 (local.get $s))))
      (dispatch-next)))
    (if (i32.eq (local.get $sub) (i32.const 38)) (then
      (call $xmm_set (local.get $dst) (call $sse_promote_pair (local.get $s)))
      (dispatch-next)))
    (if (i32.eq (local.get $sub) (i32.const 39)) (then
      (call $xmm_set (local.get $dst) (i64x2.replace_lane 0 (local.get $d)
        (call $sse_promote_bits (i32x4.extract_lane 0 (local.get $s)))))
      (dispatch-next)))
    (block $wr
      (block $movmsk
      (block $cmpps
      (block $rcpss
      (block $rsqrtss
      (block $sqrtss
      (block $minps
      (block $maxps
      (block $orps
      (block $andnps
      (block $andps
      (block $rcpps
      (block $rsqrtps
      (block $sqrtps
      (block $cvtss2si
      (block $cvtsi2ss
      (block $subps
      (block $divps
      (block $subss
      (block $divss
      (block $comiss
      (block $mulss
      (block $addss
      (block $mulps
      (block $addps
      (block $shufps
      (block $cvttss2si
      (block $cvttps2pi
      (block $movlh
      (block $unpck
      (block $movss
      (block $xor
      (block $mov
        (br_table $mov $xor $movss $unpck $movlh $cvttps2pi $cvttss2si $shufps $addps $mulps $addss $mulss $comiss $divss $subss $divps $subps $cvtsi2ss $cvtss2si $sqrtps $rsqrtps $rcpps $andps $andnps $orps $maxps $minps $sqrtss $rsqrtss $rcpss $mov $cmpps $movmsk $mov (local.get $sub)))
      ;; mov
      (local.set $v (local.get $s))
      (br $wr))
      ;; xor
      (local.set $v (v128.xor (local.get $d) (local.get $s)))
      (br $wr))
      ;; movss
      (local.set $v (i32x4.replace_lane 0 (local.get $d) (i32x4.extract_lane 0 (local.get $s))))
      (br $wr))
      ;; unpck
      (local.set $v (i32x4.replace_lane 3
        (i32x4.replace_lane 2
          (i32x4.replace_lane 1 (local.get $d)
            (i32x4.extract_lane 0 (local.get $s)))
          (i32x4.extract_lane 1 (local.get $d)))
        (i32x4.extract_lane 1 (local.get $s))))
      (br $wr))
      ;; movlh
      (local.set $v (i32x4.replace_lane 3
        (i32x4.replace_lane 2 (local.get $d)
          (i32x4.extract_lane 0 (local.get $s)))
        (i32x4.extract_lane 1 (local.get $s))))
      (br $wr))
      ;; cvttps2pi
      (call $mmx_commit (local.get $dst)
        (i64.or
          (i64.extend_i32_u (call $sse_cvtt_f32_i32 (f32x4.extract_lane 0 (local.get $s))))
          (i64.shl (i64.extend_i32_u (call $sse_cvtt_f32_i32 (f32x4.extract_lane 1 (local.get $s))))
                   (i64.const 32))))
      (dispatch-next))
      ;; cvttss2si
      (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $dst) (i32.const 2))) (call $sse_cvtt_f32_i32 (f32x4.extract_lane 0 (local.get $s))))
      (dispatch-next))
      ;; shufps
      (local.set $v (call $sse_shufps (local.get $d) (local.get $s) (i32.and (i32.shr_u (local.get $op) (i32.const 16)) (i32.const 0xFF))))
      (br $wr))
      ;; addps
      (local.set $v (f32x4.add (local.get $d) (local.get $s)))
      (br $wr))
      ;; mulps
      (local.set $v (f32x4.mul (local.get $d) (local.get $s)))
      (br $wr))
      ;; addss
      (local.set $v (i32x4.replace_lane 0 (local.get $d)
        (call $sse_ss_result (i32.const 10) (i32x4.extract_lane 0 (local.get $d)) (i32x4.extract_lane 0 (local.get $s)))))
      (br $wr))
      ;; mulss
      (local.set $v (i32x4.replace_lane 0 (local.get $d)
        (call $sse_ss_result (i32.const 11) (i32x4.extract_lane 0 (local.get $d)) (i32x4.extract_lane 0 (local.get $s)))))
      (br $wr))
      ;; comiss
      (call $sse_compare_flags (f32x4.extract_lane 0 (local.get $d)) (f32x4.extract_lane 0 (local.get $s)))
      (dispatch-next))
      ;; divss
      (local.set $v (i32x4.replace_lane 0 (local.get $d)
        (call $sse_ss_result (i32.const 13) (i32x4.extract_lane 0 (local.get $d)) (i32x4.extract_lane 0 (local.get $s)))))
      (br $wr))
      ;; subss
      (local.set $v (i32x4.replace_lane 0 (local.get $d)
        (call $sse_ss_result (i32.const 14) (i32x4.extract_lane 0 (local.get $d)) (i32x4.extract_lane 0 (local.get $s)))))
      (br $wr))
      ;; divps
      (local.set $v (f32x4.div (local.get $d) (local.get $s)))
      (br $wr))
      ;; subps
      (local.set $v (f32x4.sub (local.get $d) (local.get $s)))
      (br $wr))
      ;; cvtsi2ss
      (local.set $v (f32x4.replace_lane 0 (local.get $d) (f32.convert_i32_s (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $src) (i32.const 2)))))))
      (br $wr))
      ;; cvtss2si
      (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $dst) (i32.const 2))) (call $sse_cvtt_f32_i32 (f32.nearest (f32x4.extract_lane 0 (local.get $s)))))
      (dispatch-next))
      ;; sqrtps
      (local.set $v (f32x4.sqrt (local.get $s)))
      (br $wr))
      ;; rsqrtps
      (local.set $v (f32x4.div (f32x4.splat (f32.const 1)) (f32x4.sqrt (local.get $s))))
      (br $wr))
      ;; rcpps
      (local.set $v (f32x4.div (f32x4.splat (f32.const 1)) (local.get $s)))
      (br $wr))
      ;; andps
      (local.set $v (v128.and (local.get $d) (local.get $s)))
      (br $wr))
      ;; andnps
      (local.set $v (v128.andnot (local.get $s) (local.get $d)))
      (br $wr))
      ;; orps
      (local.set $v (v128.or (local.get $d) (local.get $s)))
      (br $wr))
      ;; maxps
      (local.set $v (f32x4.pmax (local.get $s) (local.get $d)))
      (br $wr))
      ;; minps
      (local.set $v (f32x4.pmin (local.get $s) (local.get $d)))
      (br $wr))
      ;; sqrtss
      (local.set $v (f32x4.replace_lane 0 (local.get $d) (f32.sqrt (f32x4.extract_lane 0 (local.get $s)))))
      (br $wr))
      ;; rsqrtss
      (local.set $v (f32x4.replace_lane 0 (local.get $d) (f32.div (f32.const 1) (f32.sqrt (f32x4.extract_lane 0 (local.get $s))))))
      (br $wr))
      ;; rcpss
      (local.set $v (f32x4.replace_lane 0 (local.get $d) (f32.div (f32.const 1) (f32x4.extract_lane 0 (local.get $s)))))
      (br $wr))
      ;; cmpps
      (local.set $v (call $sse_cmpps (local.get $d) (local.get $s) (i32.and (i32.shr_u (local.get $op) (i32.const 16)) (i32.const 0xFF))))
      (br $wr))
      ;; movmsk
      (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $dst) (i32.const 2))) (i32x4.bitmask (local.get $s)))
      (dispatch-next))
    (v128.store (local.get $dp) (local.get $v))
    (dispatch-next))

  ;; Memory source. Scalar and 64-bit forms read exactly the bytes x86 reads
  ;; (four or eight), because the rest of the 16 may sit on an unmapped page.
  ;; MOVSS from memory zeroes the destination's upper 96 bits; only the
  ;; register-to-register MOVSS preserves them.
  (func $th_sse_rm (param $op i32)
    (local $nx_fn i32) (local $nx_op i32) (local $sub i32) (local $dst i32) (local $addr i32)
    (local $dp i32) (local $d v128) (local $s v128) (local $v v128)
    (local.set $sub (i32.and (i32.shr_u (local.get $op) (i32.const 8)) (i32.const 0xFF)))
    (local.set $dst (i32.and (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 0xF)))
    (local.set $addr (call $read_addr))
    (local.set $dp (call $xmm_addr (local.get $dst)))
    (local.set $d (v128.load (local.get $dp)))
    ;; Read exactly the architectural operand width before writing XMM state.
    (if (i32.ge_u (local.get $sub) (i32.const 53)) (then
      (call $sse2_exec (local.get $sub) (local.get $dst) (local.get $d)
        (call $sse2_load (local.get $sub) (local.get $addr))
        (i32.shr_u (local.get $op) (i32.const 16)))
      (dispatch-next)))
    (if (i32.eq (local.get $sub) (i32.const 52)) (then
      ;; Unaligned m64: finish both translated dword reads before committing
      ;; the low64 result. Upper64 raw bits and x87 TOP/tags stay unchanged.
      (local.set $s (i32x4.replace_lane 1
        (i32x4.splat (call $gl32 (local.get $addr)))
        (call $gl32 (i32.add (local.get $addr) (i32.const 4)))))
      (call $xmm_set (local.get $dst) (i64x2.replace_lane 0 (local.get $d)
        (i64x2.extract_lane 0 (f32x4.convert_i32x4_s (local.get $s)))))
      (dispatch-next)))
    (if (i32.eq (local.get $sub) (i32.const 51)) (then
      ;; m64 permits unaligned operands. Both dword reads finish before any
      ;; destination or x87 transition is committed; no m128 over-read.
      (call $mmx_commit (local.get $dst)
        (i64.or
          (i64.extend_i32_u (call $sse_cvtt_f32_i32
            (f32.nearest (f32.reinterpret_i32 (call $gl32 (local.get $addr))))))
          (i64.shl (i64.extend_i32_u (call $sse_cvtt_f32_i32
            (f32.nearest (f32.reinterpret_i32
              (call $gl32 (i32.add (local.get $addr) (i32.const 4))))))) (i64.const 32))))
      (global.set $fpu_top (i32.const 0))
      (global.set $fpu_tag (i32.const 255))
      (dispatch-next)))
    (if (i32.eq (local.get $sub) (i32.const 48)) (then
      (call $xmm_set (local.get $dst) (i32x4.replace_lane 0 (local.get $d)
        (call $sse_cmp_lane (f32x4.extract_lane 0 (local.get $d))
          (f32.reinterpret_i32 (call $gl32 (local.get $addr)))
          (i32.shr_u (local.get $op) (i32.const 16)))))
      (dispatch-next)))
    (if (i32.or (i32.eq (local.get $sub) (i32.const 46))
                (i32.eq (local.get $sub) (i32.const 47))) (then
      (local.set $s (i32x4.splat (call $gl32 (local.get $addr))))
      (local.set $v (if (result v128) (i32.eq (local.get $sub) (i32.const 46))
        (then (f32x4.pmin (local.get $s) (local.get $d)))
        (else (f32x4.pmax (local.get $s) (local.get $d)))))
      (call $xmm_set (local.get $dst) (i32x4.replace_lane 0 (local.get $d)
        (i32x4.extract_lane 0 (local.get $v))))
      (dispatch-next)))
    (if (i32.eq (local.get $sub) (i32.const 34)) (then
      (call $xmm_set (local.get $dst) (i32x4.replace_lane 0
        (v128.const i32x4 0 0 0 0) (call $gl32 (local.get $addr))))
      (dispatch-next)))
    (if (i32.or (i32.eq (local.get $sub) (i32.const 49))
          (i32.or (i32.eq (local.get $sub) (i32.const 36))
                  (i32.eq (local.get $sub) (i32.const 44)))) (then
      ;; Legacy packed conversions and UNPCKHPS require m128 alignment.
      (if (i32.ne (i32.and (local.get $addr) (i32.const 15)) (i32.const 0)) (then
        (global.set $fault_address (local.get $addr))
        (global.set $eip (i32.add (global.get $eip) (i32.shr_u (local.get $op) (i32.const 16))))
        (call $raise_exception (i32.const 0xC0000005))
        (return)))
      (local.set $s (call $gl128 (local.get $addr)))
      (if (i32.eq (local.get $sub) (i32.const 49)) (then
        (call $xmm_set (local.get $dst)
          (i8x16.shuffle 8 9 10 11 24 25 26 27 12 13 14 15 28 29 30 31
            (local.get $d) (local.get $s)))
        (dispatch-next)))
      (call $xmm_set (local.get $dst)
        (if (result v128) (i32.eq (local.get $sub) (i32.const 36))
          (then (f32x4.convert_i32x4_s (local.get $s)))
          (else (call $sse_double_result (local.get $sub) (local.get $d) (local.get $s)))))
      (dispatch-next)))
    (if (i32.and (i32.ge_u (local.get $sub) (i32.const 40))
                 (i32.le_u (local.get $sub) (i32.const 45))) (then
      ;; Scalar arithmetic and CVTDQ2PD read exactly m64, unaligned allowed.
      (local.set $s (i64x2.replace_lane 0 (v128.const i32x4 0 0 0 0)
        (call $gl64 (local.get $addr))))
      (call $xmm_set (local.get $dst)
        (call $sse_double_result (local.get $sub) (local.get $d) (local.get $s)))
      (dispatch-next)))
    (if (i32.eq (local.get $sub) (i32.const 37)) (then
      (call $xmm_set (local.get $dst) (i64x2.replace_lane 0
        (v128.const i32x4 0 0 0 0) (call $gl64 (local.get $addr))))
      (dispatch-next)))
    (if (i32.eq (local.get $sub) (i32.const 38)) (then
      (local.set $s (i64x2.replace_lane 0 (v128.const i32x4 0 0 0 0)
        (call $gl64 (local.get $addr))))
      (call $xmm_set (local.get $dst) (call $sse_promote_pair (local.get $s)))
      (dispatch-next)))
    (if (i32.eq (local.get $sub) (i32.const 39)) (then
      (call $xmm_set (local.get $dst) (i64x2.replace_lane 0 (local.get $d)
        (call $sse_promote_bits (call $gl32 (local.get $addr)))))
      (dispatch-next)))
    (block $wr
      (block $cmpps
      (block $movlps
      (block $rcpss
      (block $rsqrtss
      (block $sqrtss
      (block $minps
      (block $maxps
      (block $orps
      (block $andnps
      (block $andps
      (block $rcpps
      (block $rsqrtps
      (block $sqrtps
      (block $cvtss2si
      (block $cvtsi2ss
      (block $subps
      (block $divps
      (block $subss
      (block $divss
      (block $comiss
      (block $mulss
      (block $addss
      (block $mulps
      (block $addps
      (block $shufps
      (block $cvttss2si
      (block $cvttps2pi
      (block $movlh
      (block $unpck
      (block $movss
      (block $xor
      (block $mov
        (br_table $mov $xor $movss $unpck $movlh $cvttps2pi $cvttss2si $shufps $addps $mulps $addss $mulss $comiss $divss $subss $divps $subps $cvtsi2ss $cvtss2si $sqrtps $rsqrtps $rcpps $andps $andnps $orps $maxps $minps $sqrtss $rsqrtss $rcpss $movlps $cmpps $mov $mov (local.get $sub)))
      ;; mov
      (local.set $v (call $gl128 (local.get $addr)))
      (br $wr))
      ;; xor
      (local.set $s (call $gl128 (local.get $addr)))
      (local.set $v (v128.xor (local.get $d) (local.get $s)))
      (br $wr))
      ;; movss
      (local.set $v (i32x4.replace_lane 0 (v128.const i32x4 0 0 0 0) (call $gl32 (local.get $addr))))
      (br $wr))
      ;; unpck
      (local.set $s (call $gl128 (local.get $addr)))
      (local.set $v (i32x4.replace_lane 3
        (i32x4.replace_lane 2
          (i32x4.replace_lane 1 (local.get $d)
            (i32x4.extract_lane 0 (local.get $s)))
          (i32x4.extract_lane 1 (local.get $d)))
        (i32x4.extract_lane 1 (local.get $s))))
      (br $wr))
      ;; movlh
      (local.set $v (i32x4.replace_lane 3
        (i32x4.replace_lane 2 (local.get $d) (call $gl32 (local.get $addr)))
        (call $gl32 (i32.add (local.get $addr) (i32.const 4)))))
      (br $wr))
      ;; cvttps2pi
      (call $mmx_commit (local.get $dst)
        (i64.or
          (i64.extend_i32_u (call $sse_cvtt_f32_i32 (f32.reinterpret_i32 (call $gl32 (local.get $addr)))))
          (i64.shl (i64.extend_i32_u (call $sse_cvtt_f32_i32
                     (f32.reinterpret_i32 (call $gl32 (i32.add (local.get $addr) (i32.const 4))))))
                   (i64.const 32))))
      (dispatch-next))
      ;; cvttss2si
      (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $dst) (i32.const 2))) (call $sse_cvtt_f32_i32 (f32.reinterpret_i32 (call $gl32 (local.get $addr)))))
      (dispatch-next))
      ;; shufps
      (local.set $s (call $gl128 (local.get $addr)))
      (local.set $v (call $sse_shufps (local.get $d) (local.get $s) (i32.and (i32.shr_u (local.get $op) (i32.const 16)) (i32.const 0xFF))))
      (br $wr))
      ;; addps
      (local.set $s (call $gl128 (local.get $addr)))
      (local.set $v (f32x4.add (local.get $d) (local.get $s)))
      (br $wr))
      ;; mulps
      (local.set $s (call $gl128 (local.get $addr)))
      (local.set $v (f32x4.mul (local.get $d) (local.get $s)))
      (br $wr))
      ;; addss
      (local.set $v (i32x4.replace_lane 0 (local.get $d)
        (call $sse_ss_result (i32.const 10) (i32x4.extract_lane 0 (local.get $d)) (call $gl32 (local.get $addr)))))
      (br $wr))
      ;; mulss
      (local.set $v (i32x4.replace_lane 0 (local.get $d)
        (call $sse_ss_result (i32.const 11) (i32x4.extract_lane 0 (local.get $d)) (call $gl32 (local.get $addr)))))
      (br $wr))
      ;; comiss
      (call $sse_compare_flags (f32x4.extract_lane 0 (local.get $d)) (f32.reinterpret_i32 (call $gl32 (local.get $addr))))
      (dispatch-next))
      ;; divss
      (local.set $v (i32x4.replace_lane 0 (local.get $d)
        (call $sse_ss_result (i32.const 13) (i32x4.extract_lane 0 (local.get $d)) (call $gl32 (local.get $addr)))))
      (br $wr))
      ;; subss
      (local.set $v (i32x4.replace_lane 0 (local.get $d)
        (call $sse_ss_result (i32.const 14) (i32x4.extract_lane 0 (local.get $d)) (call $gl32 (local.get $addr)))))
      (br $wr))
      ;; divps
      (local.set $s (call $gl128 (local.get $addr)))
      (local.set $v (f32x4.div (local.get $d) (local.get $s)))
      (br $wr))
      ;; subps
      (local.set $s (call $gl128 (local.get $addr)))
      (local.set $v (f32x4.sub (local.get $d) (local.get $s)))
      (br $wr))
      ;; cvtsi2ss
      (local.set $v (f32x4.replace_lane 0 (local.get $d) (f32.convert_i32_s (call $gl32 (local.get $addr)))))
      (br $wr))
      ;; cvtss2si
      (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $dst) (i32.const 2))) (call $sse_cvtt_f32_i32 (f32.nearest (f32.reinterpret_i32 (call $gl32 (local.get $addr))))))
      (dispatch-next))
      ;; sqrtps
      (local.set $s (call $gl128 (local.get $addr)))
      (local.set $v (f32x4.sqrt (local.get $s)))
      (br $wr))
      ;; rsqrtps
      (local.set $s (call $gl128 (local.get $addr)))
      (local.set $v (f32x4.div (f32x4.splat (f32.const 1)) (f32x4.sqrt (local.get $s))))
      (br $wr))
      ;; rcpps
      (local.set $s (call $gl128 (local.get $addr)))
      (local.set $v (f32x4.div (f32x4.splat (f32.const 1)) (local.get $s)))
      (br $wr))
      ;; andps
      (local.set $s (call $gl128 (local.get $addr)))
      (local.set $v (v128.and (local.get $d) (local.get $s)))
      (br $wr))
      ;; andnps
      (local.set $s (call $gl128 (local.get $addr)))
      (local.set $v (v128.andnot (local.get $s) (local.get $d)))
      (br $wr))
      ;; orps
      (local.set $s (call $gl128 (local.get $addr)))
      (local.set $v (v128.or (local.get $d) (local.get $s)))
      (br $wr))
      ;; maxps
      (local.set $s (call $gl128 (local.get $addr)))
      (local.set $v (f32x4.pmax (local.get $s) (local.get $d)))
      (br $wr))
      ;; minps
      (local.set $s (call $gl128 (local.get $addr)))
      (local.set $v (f32x4.pmin (local.get $s) (local.get $d)))
      (br $wr))
      ;; sqrtss
      (local.set $v (f32x4.replace_lane 0 (local.get $d) (f32.sqrt (f32.reinterpret_i32 (call $gl32 (local.get $addr))))))
      (br $wr))
      ;; rsqrtss
      (local.set $v (f32x4.replace_lane 0 (local.get $d) (f32.div (f32.const 1) (f32.sqrt (f32.reinterpret_i32 (call $gl32 (local.get $addr)))))))
      (br $wr))
      ;; rcpss
      (local.set $v (f32x4.replace_lane 0 (local.get $d) (f32.div (f32.const 1) (f32.reinterpret_i32 (call $gl32 (local.get $addr))))))
      (br $wr))
      ;; movlps
      (local.set $v (i32x4.replace_lane 1
        (i32x4.replace_lane 0 (local.get $d) (call $gl32 (local.get $addr)))
        (call $gl32 (i32.add (local.get $addr) (i32.const 4)))))
      (br $wr))
      ;; cmpps
      (local.set $s (call $gl128 (local.get $addr)))
      (local.set $v (call $sse_cmpps (local.get $d) (local.get $s) (i32.and (i32.shr_u (local.get $op) (i32.const 16)) (i32.const 0xFF))))
      (br $wr))
    (v128.store (local.get $dp) (local.get $v))
    (dispatch-next))

  ;; Memory destination: MOVSS (2), MOVHPS (4), MOVLPS (30), else a 128-bit
  ;; MOVAPS/MOVUPS store.
  (func $th_sse_mr (param $op i32)
    (local $nx_fn i32) (local $nx_op i32) (local $sub i32) (local $addr i32) (local $v v128)
    (local.set $sub (i32.and (i32.shr_u (local.get $op) (i32.const 8)) (i32.const 255)))
    (local.set $v (call $xmm_get (i32.shr_u (local.get $op) (i32.const 4))))
    (local.set $addr (call $read_addr))
    (if (i32.eq (local.get $sub) (i32.const 35)) (then
      (call $gs32 (local.get $addr) (i32x4.extract_lane 0 (local.get $v)))
      (dispatch-next)))
    (if (i32.eq (local.get $sub) (i32.const 37)) (then
      (call $gs64 (local.get $addr) (i64x2.extract_lane 0 (local.get $v)))
      (dispatch-next)))
    (if (i32.and (i32.eq (local.get $sub) (i32.const 33))
      (i32.ne (i32.and (local.get $addr) (i32.const 15)) (i32.const 0))) (then
      ;; MOVNTPS requires alignment even when ordinary unaligned guest stores
      ;; are allowed. Raise before touching any byte, at the actual instruction.
      (global.set $fault_address (local.get $addr))
      (global.set $eip (i32.add (global.get $eip) (i32.shr_u (local.get $op) (i32.const 16))))
      (call $raise_exception (i32.const 0xC0000005))
      (return)))
    (if (i32.eq (local.get $sub) (i32.const 2))
      (then (call $gs32 (local.get $addr) (i32x4.extract_lane 0 (local.get $v)))
            (dispatch-next)))
    (if (i32.eq (local.get $sub) (i32.const 30))
      (then (call $gs64 (local.get $addr) (i64x2.extract_lane 0 (local.get $v)))
            (dispatch-next)))
    (if (i32.eq (local.get $sub) (i32.const 4))
      (then (call $gs64 (local.get $addr) (i64x2.extract_lane 1 (local.get $v)))
            (dispatch-next)))
    (call $gs128 (local.get $addr) (local.get $v))
    (dispatch-next))

  ;; Scalar single arithmetic, with the same masked NaN contract as double
  ;; arithmetic above (Intel SDM vol.1 table 4-8, formerly 4-7). Inputs are
  ;; raw bits: Wasm arithmetic may choose either NaN, even across JIT tiers.
  ;; R is an i32 scratch local. Inline this in the call-free uop engine too.
  (defmacro (sse-ss-result $K $A $B $R)
    (block (result i32)
      (local.set $R
        (i32.reinterpret_f32
          (if (result f32) (i32.eq $K (i32.const 10))
            (then (f32.add (f32.reinterpret_i32 $A) (f32.reinterpret_i32 $B)))
            (else (if (result f32) (i32.eq $K (i32.const 11))
              (then (f32.mul (f32.reinterpret_i32 $A) (f32.reinterpret_i32 $B)))
              (else (if (result f32) (i32.eq $K (i32.const 13))
                (then (f32.div (f32.reinterpret_i32 $A) (f32.reinterpret_i32 $B)))
                (else (f32.sub (f32.reinterpret_i32 $A) (f32.reinterpret_i32 $B))))))))))
      (if (result i32) (i32.gt_u (i32.and $A (i32.const 0x7fffffff)) (i32.const 0x7f800000))
        (then (i32.or $A (i32.const 0x00400000)))
        (else (if (result i32) (i32.gt_u (i32.and $B (i32.const 0x7fffffff)) (i32.const 0x7f800000))
          (then (i32.or $B (i32.const 0x00400000)))
          (else (if (result i32) (i32.gt_u (i32.and (local.get $R) (i32.const 0x7fffffff)) (i32.const 0x7f800000))
            (then (i32.const 0xffc00000))
            (else (local.get $R)))))))))

  (func $sse_ss_result (param $k i32) (param $a i32) (param $b i32) (result i32)
    (local $r i32)
    (sse-ss-result (local.get $k) (local.get $a) (local.get $b) $r))

  ;; ---- Dedicated scalar handlers (478..490) ----
  ;; The decoder picks one of these instead of $th_sse_rr/rm/mr for the hot
  ;; scalar subops, so the dispatch that reached the handler already names the
  ;; operation and no second br_table runs. Operand word is the generic
  ;; form's low byte (dst<<4|src, or dst<<4 with an address word following).
  ;; A scalar op touches lane 0 only, so it reads and writes that one f32 in
  ;; the XMM file; the upper 96 bits stay where they are in memory.
  (func $th_addss_rr (param $op i32)
    (local $nx_fn i32) (local $nx_op i32) (local $dp i32)
    (local.set $dp (call $xmm_addr (i32.shr_u (local.get $op) (i32.const 4))))
    (i32.store (local.get $dp)
      (call $sse_ss_result (i32.const 10) (i32.load (local.get $dp)) (i32.load (call $xmm_addr (local.get $op)))))
    (dispatch-next))

  (func $th_addss_rm (param $op i32)
    (local $nx_fn i32) (local $nx_op i32) (local $dp i32) (local $b i32)
    (local.set $b (call $gl32 (call $read_addr)))
    (local.set $dp (call $xmm_addr (i32.shr_u (local.get $op) (i32.const 4))))
    (i32.store (local.get $dp) (call $sse_ss_result (i32.const 10) (i32.load (local.get $dp)) (local.get $b)))
    (dispatch-next))

  (func $th_subss_rr (param $op i32)
    (local $nx_fn i32) (local $nx_op i32) (local $dp i32)
    (local.set $dp (call $xmm_addr (i32.shr_u (local.get $op) (i32.const 4))))
    (i32.store (local.get $dp)
      (call $sse_ss_result (i32.const 14) (i32.load (local.get $dp)) (i32.load (call $xmm_addr (local.get $op)))))
    (dispatch-next))

  (func $th_subss_rm (param $op i32)
    (local $nx_fn i32) (local $nx_op i32) (local $dp i32) (local $b i32)
    (local.set $b (call $gl32 (call $read_addr)))
    (local.set $dp (call $xmm_addr (i32.shr_u (local.get $op) (i32.const 4))))
    (i32.store (local.get $dp) (call $sse_ss_result (i32.const 14) (i32.load (local.get $dp)) (local.get $b)))
    (dispatch-next))

  (func $th_mulss_rr (param $op i32)
    (local $nx_fn i32) (local $nx_op i32) (local $dp i32)
    (local.set $dp (call $xmm_addr (i32.shr_u (local.get $op) (i32.const 4))))
    (i32.store (local.get $dp)
      (call $sse_ss_result (i32.const 11) (i32.load (local.get $dp)) (i32.load (call $xmm_addr (local.get $op)))))
    (dispatch-next))

  (func $th_mulss_rm (param $op i32)
    (local $nx_fn i32) (local $nx_op i32) (local $dp i32) (local $b i32)
    (local.set $b (call $gl32 (call $read_addr)))
    (local.set $dp (call $xmm_addr (i32.shr_u (local.get $op) (i32.const 4))))
    (i32.store (local.get $dp) (call $sse_ss_result (i32.const 11) (i32.load (local.get $dp)) (local.get $b)))
    (dispatch-next))

  (func $th_divss_rr (param $op i32)
    (local $nx_fn i32) (local $nx_op i32) (local $dp i32)
    (local.set $dp (call $xmm_addr (i32.shr_u (local.get $op) (i32.const 4))))
    (i32.store (local.get $dp)
      (call $sse_ss_result (i32.const 13) (i32.load (local.get $dp)) (i32.load (call $xmm_addr (local.get $op)))))
    (dispatch-next))

  (func $th_divss_rm (param $op i32)
    (local $nx_fn i32) (local $nx_op i32) (local $dp i32) (local $b i32)
    (local.set $b (call $gl32 (call $read_addr)))
    (local.set $dp (call $xmm_addr (i32.shr_u (local.get $op) (i32.const 4))))
    (i32.store (local.get $dp) (call $sse_ss_result (i32.const 13) (i32.load (local.get $dp)) (local.get $b)))
    (dispatch-next))

  ;; MOVSS xmm,xmm keeps the destination's upper lanes.
  (func $th_movss_rr (param $op i32)
    (local $nx_fn i32) (local $nx_op i32)
    (i32.store (call $xmm_addr (i32.shr_u (local.get $op) (i32.const 4)))
      (i32.load (call $xmm_addr (local.get $op))))
    (dispatch-next))

  ;; MOVSS xmm,m32 zeroes bits 32..127.
  (func $th_movss_load (param $op i32)
    (local $nx_fn i32) (local $nx_op i32) (local $dp i32) (local $v i32)
    (local.set $v (call $gl32 (call $read_addr)))
    (local.set $dp (call $xmm_addr (i32.shr_u (local.get $op) (i32.const 4))))
    (i32.store (local.get $dp) (local.get $v))
    (i32.store offset=4 (local.get $dp) (i32.const 0))
    (i64.store offset=8 (local.get $dp) (i64.const 0))
    (dispatch-next))

  (func $th_movss_store (param $op i32)
    (local $nx_fn i32) (local $nx_op i32) (local $v i32)
    (local.set $v (i32.load (call $xmm_addr (i32.shr_u (local.get $op) (i32.const 4)))))
    (call $gs32 (call $read_addr) (local.get $v))
    (dispatch-next))

  ;; ---- --sse-fast: dedicated register forms of the SSE2 double runtime ----
  ;; GameMaker:Studio's runner does its arithmetic in doubles over single
  ;; storage, so Spelunky Classic HD's hot SSE is cvtss2sd / cvtps2pd /
  ;; cvtsd2ss / cvtpd2ps / addsd / subsd / mulsd / comisd / cvtsi2ss /
  ;; cvtsi2sd between registers -- all of which went through $th_sse_rr's
  ;; if-chain (subops >= 38 are tested before its br_table) with the whole
  ;; v128 pair live across helper calls. Each handler below is that arm of
  ;; $th_sse_rr, alone: the same helpers in the same order, so the result
  ;; is bit-identical (test/test-sse-fast-handlers.js runs both). Opt-in
  ;; ($sse_fast, set before the code is decoded): $te_sse picks these only
  ;; then. Operand word: the low byte, dst<<4 | src.
  (global $sse_fast (mut i32) (i32.const 0))
  (func (export "set_sse_fast") (param $on i32)
    (global.set $sse_fast (i32.ne (local.get $on) (i32.const 0))))
  (func (export "get_sse_fast") (result i32) (global.get $sse_fast))
  (func $th_cvtss2sd_rr (param $op i32)                      ;; 502 (sub 39)
    (local $nx_fn i32) (local $nx_op i32) (local $dp i32)
    (local.set $dp (call $xmm_addr (i32.shr_u (local.get $op) (i32.const 4))))
    (i64.store (local.get $dp)
      (call $sse_promote_bits (i32.load (call $xmm_addr (local.get $op)))))
    (dispatch-next))
  (func $th_cvtps2pd_rr (param $op i32)                      ;; 503 (sub 38)
    (local $nx_fn i32) (local $nx_op i32)
    (call $xmm_set (i32.shr_u (local.get $op) (i32.const 4))
      (call $sse_promote_pair (call $xmm_get (local.get $op))))
    (dispatch-next))
  (func $th_cvtsd2ss_rr (param $op i32)                      ;; 504 (sub 76)
    (local $nx_fn i32) (local $nx_op i32) (local $dp i32)
    (local.set $dp (call $xmm_addr (i32.shr_u (local.get $op) (i32.const 4))))
    (i32.store (local.get $dp)
      (call $sse_demote_bits (i64.load (call $xmm_addr (local.get $op)))))
    (dispatch-next))
  (func $th_cvtpd2ps_rr (param $op i32)                      ;; 505 (sub 44)
    (local $nx_fn i32) (local $nx_op i32) (local $sp i32)
    (local.set $sp (call $xmm_addr (local.get $op)))
    (call $xmm_set (i32.shr_u (local.get $op) (i32.const 4))
      (i32x4.replace_lane 1
        (i32x4.replace_lane 0 (v128.const i32x4 0 0 0 0)
          (call $sse_demote_bits (i64.load (local.get $sp))))
        (call $sse_demote_bits (i64.load offset=8 (local.get $sp)))))
    (dispatch-next))
  ;; $sse_double_result's scalar arms (40 add, 41 mul, 42 sub): the first NaN
  ;; operand wins, quieted; an invalid result is the negative indefinite.
  (func $sse_sd_arith (param $k i32) (param $dp i32) (param $sp i32)
    (local $a i64) (local $b i64) (local $r f64)
    (local.set $a (i64.load (local.get $dp)))
    (local.set $b (i64.load (local.get $sp)))
    (if (call $sse_is_nan64 (local.get $a)) (then
      (i64.store (local.get $dp) (i64.or (local.get $a) (i64.const 0x0008000000000000)))
      (return)))
    (if (call $sse_is_nan64 (local.get $b)) (then
      (i64.store (local.get $dp) (i64.or (local.get $b) (i64.const 0x0008000000000000)))
      (return)))
    (local.set $r
      (if (result f64) (i32.eqz (local.get $k))
        (then (f64.add (f64.reinterpret_i64 (local.get $a)) (f64.reinterpret_i64 (local.get $b))))
        (else (if (result f64) (i32.eq (local.get $k) (i32.const 1))
          (then (f64.mul (f64.reinterpret_i64 (local.get $a)) (f64.reinterpret_i64 (local.get $b))))
          (else (f64.sub (f64.reinterpret_i64 (local.get $a)) (f64.reinterpret_i64 (local.get $b))))))))
    (i64.store (local.get $dp)
      (if (result i64) (f64.ne (local.get $r) (local.get $r))
        (then (i64.const 0xfff8000000000000))
        (else (i64.reinterpret_f64 (local.get $r))))))
  (func $th_addsd_rr (param $op i32)                         ;; 506 (sub 40)
    (local $nx_fn i32) (local $nx_op i32)
    (call $sse_sd_arith (i32.const 0) (call $xmm_addr (i32.shr_u (local.get $op) (i32.const 4)))
      (call $xmm_addr (local.get $op)))
    (dispatch-next))
  (func $th_mulsd_rr (param $op i32)                         ;; 507 (sub 41)
    (local $nx_fn i32) (local $nx_op i32)
    (call $sse_sd_arith (i32.const 1) (call $xmm_addr (i32.shr_u (local.get $op) (i32.const 4)))
      (call $xmm_addr (local.get $op)))
    (dispatch-next))
  (func $th_subsd_rr (param $op i32)                         ;; 508 (sub 42)
    (local $nx_fn i32) (local $nx_op i32)
    (call $sse_sd_arith (i32.const 2) (call $xmm_addr (i32.shr_u (local.get $op) (i32.const 4)))
      (call $xmm_addr (local.get $op)))
    (dispatch-next))
  (func $th_comisd_rr (param $op i32)                        ;; 509 (sub 56)
    (local $nx_fn i32) (local $nx_op i32)
    (call $sse_compare_flags_f64
      (f64.load (call $xmm_addr (i32.shr_u (local.get $op) (i32.const 4))))
      (f64.load (call $xmm_addr (local.get $op))))
    (dispatch-next))
  (func $th_cvtsi2ss_rr (param $op i32)                      ;; 510 (sub 17)
    (local $nx_fn i32) (local $nx_op i32)
    (f32.store (call $xmm_addr (i32.shr_u (local.get $op) (i32.const 4)))
      (f32.convert_i32_s (i32.load (i32.add (global.get $reg_base)
        (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2))))))
    (dispatch-next))
  (func $th_cvtsi2sd_rr (param $op i32)                      ;; 511 (sub 72)
    (local $nx_fn i32) (local $nx_op i32)
    (f64.store (call $xmm_addr (i32.shr_u (local.get $op) (i32.const 4)))
      (f64.convert_i32_s (call $get_reg (i32.and (local.get $op) (i32.const 0xF)))))
    (dispatch-next))

  (func $th_comiss_rr (param $op i32)
    (local $nx_fn i32) (local $nx_op i32)
    (call $sse_compare_flags
      (f32.load (call $xmm_addr (i32.shr_u (local.get $op) (i32.const 4))))
      (f32.load (call $xmm_addr (local.get $op))))
    (dispatch-next))

  (func $th_comiss_rm (param $op i32)
    (local $nx_fn i32) (local $nx_op i32) (local $b f32)
    (local.set $b (f32.reinterpret_i32 (call $gl32 (call $read_addr))))
    (call $sse_compare_flags
      (f32.load (call $xmm_addr (i32.shr_u (local.get $op) (i32.const 4))))
      (local.get $b))
    (dispatch-next))

  ;; ---- [reg+disp] forms (491..497) ----
  ;; The integer _ro handlers' trick for the scalar ops: operand word is
  ;; disp<<8 | xmm<<4 | base, so the address is one register load and an add
  ;; inside the handler, instead of a $th_compute_ea_sib dispatch ahead of it
  ;; and a round trip through ea_temp. Displacements past signed 24 bits and
  ;; indexed or absolute operands keep the generic path.
  (func $sse_ro_addr (param $op i32) (result i32)
    (i32.add
      (i32.load (i32.add (global.get $reg_base)
        (i32.shl (i32.and (local.get $op) (i32.const 0xF)) (i32.const 2))))
      (i32.shr_s (local.get $op) (i32.const 8))))

  (func $th_movss_load_ro (param $op i32)
    (local $nx_fn i32) (local $nx_op i32) (local $dp i32) (local $v i32)
    (local.set $v (call $gl32 (call $sse_ro_addr (local.get $op))))
    (local.set $dp (call $xmm_addr (i32.shr_u (local.get $op) (i32.const 4))))
    (i32.store (local.get $dp) (local.get $v))
    (i32.store offset=4 (local.get $dp) (i32.const 0))
    (i64.store offset=8 (local.get $dp) (i64.const 0))
    (dispatch-next))

  (func $th_movss_store_ro (param $op i32)
    (local $nx_fn i32) (local $nx_op i32)
    (call $gs32 (call $sse_ro_addr (local.get $op))
      (i32.load (call $xmm_addr (i32.shr_u (local.get $op) (i32.const 4)))))
    (dispatch-next))

  (func $th_addss_ro (param $op i32)
    (local $nx_fn i32) (local $nx_op i32) (local $dp i32) (local $b i32)
    (local.set $b (call $gl32 (call $sse_ro_addr (local.get $op))))
    (local.set $dp (call $xmm_addr (i32.shr_u (local.get $op) (i32.const 4))))
    (i32.store (local.get $dp) (call $sse_ss_result (i32.const 10) (i32.load (local.get $dp)) (local.get $b)))
    (dispatch-next))

  (func $th_subss_ro (param $op i32)
    (local $nx_fn i32) (local $nx_op i32) (local $dp i32) (local $b i32)
    (local.set $b (call $gl32 (call $sse_ro_addr (local.get $op))))
    (local.set $dp (call $xmm_addr (i32.shr_u (local.get $op) (i32.const 4))))
    (i32.store (local.get $dp) (call $sse_ss_result (i32.const 14) (i32.load (local.get $dp)) (local.get $b)))
    (dispatch-next))

  (func $th_mulss_ro (param $op i32)
    (local $nx_fn i32) (local $nx_op i32) (local $dp i32) (local $b i32)
    (local.set $b (call $gl32 (call $sse_ro_addr (local.get $op))))
    (local.set $dp (call $xmm_addr (i32.shr_u (local.get $op) (i32.const 4))))
    (i32.store (local.get $dp) (call $sse_ss_result (i32.const 11) (i32.load (local.get $dp)) (local.get $b)))
    (dispatch-next))

  (func $th_divss_ro (param $op i32)
    (local $nx_fn i32) (local $nx_op i32) (local $dp i32) (local $b i32)
    (local.set $b (call $gl32 (call $sse_ro_addr (local.get $op))))
    (local.set $dp (call $xmm_addr (i32.shr_u (local.get $op) (i32.const 4))))
    (i32.store (local.get $dp) (call $sse_ss_result (i32.const 13) (i32.load (local.get $dp)) (local.get $b)))
    (dispatch-next))

  (func $th_comiss_ro (param $op i32)
    (local $nx_fn i32) (local $nx_op i32) (local $b f32)
    (local.set $b (f32.reinterpret_i32 (call $gl32 (call $sse_ro_addr (local.get $op)))))
    (call $sse_compare_flags
      (f32.load (call $xmm_addr (i32.shr_u (local.get $op) (i32.const 4))))
      (local.get $b))
    (dispatch-next))

  ;; Emit an SSE memory-operand op: the packed [reg+disp] handler when the
  ;; subop has one and the operand fits, else the address op + generic or
  ;; dedicated handler + address word. $decode_modrm and $apply_seg_override
  ;; have already run.
  (func $emit_sse_mem (param $h i32) (param $op i32)
    (local $sub i32) (local $ro i32) (local $a i32)
    (local.set $sub (i32.shr_u (local.get $op) (i32.const 8)))
    (if (i32.eq (local.get $h) (i32.const 433))
      (then
        (if (i32.eq (local.get $sub) (i32.const 2))  (then (local.set $ro (i32.const 491))))
        (if (i32.eq (local.get $sub) (i32.const 10)) (then (local.set $ro (i32.const 493))))
        (if (i32.eq (local.get $sub) (i32.const 14)) (then (local.set $ro (i32.const 494))))
        (if (i32.eq (local.get $sub) (i32.const 11)) (then (local.set $ro (i32.const 495))))
        (if (i32.eq (local.get $sub) (i32.const 13)) (then (local.set $ro (i32.const 496))))
        (if (i32.eq (local.get $sub) (i32.const 12)) (then (local.set $ro (i32.const 497))))))
    (if (i32.and (i32.eq (local.get $h) (i32.const 434))
                 (i32.eq (local.get $sub) (i32.const 2)))
      (then (local.set $ro (i32.const 492))))
    (if (i32.and
          (i32.and (i32.ne (local.get $ro) (i32.const 0))
                   (call $mr_simple_base))
          (i32.and (i32.eqz (global.get $d_addr16))
                   (i32.eq (i32.shr_s (i32.shl (global.get $mr_disp) (i32.const 8)) (i32.const 8))
                           (global.get $mr_disp))))
      (then
        (call $te (local.get $ro)
          (i32.or (i32.shl (global.get $mr_disp) (i32.const 8))
            (i32.or (i32.and (local.get $op) (i32.const 0xF0)) (global.get $mr_base))))
        (return)))
    (local.set $a (call $emit_sib_or_abs))
    (call $te_sse (local.get $h) (local.get $op))
    (call $te_raw (local.get $a)))

  ;; Emit an SSE op, swapping the generic handler for a dedicated one when
  ;; the subop has one. Only the low byte of the operand word survives,
  ;; which is all the dedicated handlers read.
  (func $te_sse (param $h i32) (param $op i32)
    (local $sub i32) (local $d i32)
    (local.set $sub (i32.shr_u (local.get $op) (i32.const 8)))
    (if (i32.eq (local.get $h) (i32.const 432))
      (then
        (if (i32.eq (local.get $sub) (i32.const 2))  (then (local.set $d (i32.const 486))))
        (if (i32.eq (local.get $sub) (i32.const 10)) (then (local.set $d (i32.const 478))))
        (if (i32.eq (local.get $sub) (i32.const 11)) (then (local.set $d (i32.const 482))))
        (if (i32.eq (local.get $sub) (i32.const 12)) (then (local.set $d (i32.const 489))))
        (if (i32.eq (local.get $sub) (i32.const 13)) (then (local.set $d (i32.const 484))))
        (if (i32.eq (local.get $sub) (i32.const 14)) (then (local.set $d (i32.const 480))))
        ;; --sse-fast (502-511)
        (if (global.get $sse_fast)
          (then
            (if (i32.eq (local.get $sub) (i32.const 39)) (then (local.set $d (i32.const 502))))
            (if (i32.eq (local.get $sub) (i32.const 38)) (then (local.set $d (i32.const 503))))
            (if (i32.eq (local.get $sub) (i32.const 76)) (then (local.set $d (i32.const 504))))
            (if (i32.eq (local.get $sub) (i32.const 44)) (then (local.set $d (i32.const 505))))
            (if (i32.eq (local.get $sub) (i32.const 40)) (then (local.set $d (i32.const 506))))
            (if (i32.eq (local.get $sub) (i32.const 41)) (then (local.set $d (i32.const 507))))
            (if (i32.eq (local.get $sub) (i32.const 42)) (then (local.set $d (i32.const 508))))
            (if (i32.eq (local.get $sub) (i32.const 56)) (then (local.set $d (i32.const 509))))
            (if (i32.eq (local.get $sub) (i32.const 17)) (then (local.set $d (i32.const 510))))
            (if (i32.eq (local.get $sub) (i32.const 72)) (then (local.set $d (i32.const 511))))))))
    (if (i32.eq (local.get $h) (i32.const 433))
      (then
        (if (i32.eq (local.get $sub) (i32.const 2))  (then (local.set $d (i32.const 487))))
        (if (i32.eq (local.get $sub) (i32.const 10)) (then (local.set $d (i32.const 479))))
        (if (i32.eq (local.get $sub) (i32.const 11)) (then (local.set $d (i32.const 483))))
        (if (i32.eq (local.get $sub) (i32.const 12)) (then (local.set $d (i32.const 490))))
        (if (i32.eq (local.get $sub) (i32.const 13)) (then (local.set $d (i32.const 485))))
        (if (i32.eq (local.get $sub) (i32.const 14)) (then (local.set $d (i32.const 481))))))
    (if (i32.and (i32.eq (local.get $h) (i32.const 434))
                 (i32.eq (local.get $sub) (i32.const 2)))
      (then (local.set $d (i32.const 488))))
    (if (local.get $d)
      (then (call $te (local.get $d) (i32.and (local.get $op) (i32.const 0xFF))))
      (else (call $te (local.get $h) (local.get $op)))))

  ;; ---- Guest 64-bit access ----
  ;; Two 32-bit accesses rather than one i64.load on g2w: $gl32/$gs32 carry the
  ;; page-boundary and DIB-backing logic, and an MMX blitter reads straight out
  ;; of surfaces that use it.
  (func $mmx_load64 (param $ga i32) (result i64)
    (local $lo i32) (local $redirected i32)
    (local.set $redirected (global.get $eip_redirected))
    (local.set $lo (call $gl32 (local.get $ga)))
    ;; The low half may have selected an exception handler and unwound its
    ;; frame. Abandon the remaining read before it can fault on that chain.
    ;; Match gl32: synchronous remap filters restore the caller's redirect
    ;; state, so they still complete both halves of a successful load.
    (if (i32.ne (global.get $eip_redirected) (local.get $redirected))
      (then (return (i64.const 0))))
    (i64.or
      (i64.extend_i32_u (local.get $lo))
      (i64.shl (i64.extend_i32_u (call $gl32 (i32.add (local.get $ga) (i32.const 4))))
               (i64.const 32))))

  (func $mmx_store64 (param $ga i32) (param $v i64)
    (call $gs64 (local.get $ga) (local.get $v)))

  ;; ---- Packed ops ----
  ;; $sub is the subop id assigned by $mmx_opcode_subop below. Whole-register
  ;; work stays in i64; anything lane-shaped widens to v128.
  ;;
  ;; The pack instructions all reduce two source halves to one, and wasm's
  ;; narrow_* puts the first operand's lanes in bytes 0..7 and the second's in
  ;; 8..15. Since both inputs are splatted, the four lanes we want from each
  ;; sit at bytes 0..3 and 8..11 -- hence the same shuffle for all three.
  (func $mmx_binop (param $a i64) (param $b i64) (param $sub i32) (result i64)
    (local $va v128) (local $vb v128)

    ;; --- whole-register, no lanes involved ---
    (if (i32.eq (local.get $sub) (i32.const 3))
      (then (return (i64.and (local.get $a) (local.get $b)))))
    (if (i32.eq (local.get $sub) (i32.const 4))     ;; pandn: ~dst & src
      (then (return (i64.and (i64.xor (local.get $a) (i64.const -1)) (local.get $b)))))
    (if (i32.eq (local.get $sub) (i32.const 5))
      (then (return (i64.or (local.get $a) (local.get $b)))))
    (if (i32.eq (local.get $sub) (i32.const 6))
      (then (return (i64.xor (local.get $a) (local.get $b)))))
    (if (i32.eq (local.get $sub) (i32.const 7))     ;; punpckldq
      (then (return (i64.or
              (i64.and (local.get $a) (i64.const 0xFFFFFFFF))
              (i64.shl (local.get $b) (i64.const 32))))))
    (if (i32.eq (local.get $sub) (i32.const 8))     ;; punpckhdq
      (then (return (i64.or
              (i64.shr_u (local.get $a) (i64.const 32))
              (i64.and (local.get $b) (i64.const -4294967296))))))  ;; 0xFFFFFFFF00000000

    (local.set $va (i64x2.splat (local.get $a)))
    (local.set $vb (i64x2.splat (local.get $b)))

    ;; --- interleave ---
    (if (i32.eq (local.get $sub) (i32.const 9))     ;; punpcklbw
      (then (return (i64x2.extract_lane 0 (i8x16.shuffle 0 16 1 17 2 18 3 19 0 0 0 0 0 0 0 0
              (local.get $va) (local.get $vb))))))
    (if (i32.eq (local.get $sub) (i32.const 10))    ;; punpckhbw
      (then (return (i64x2.extract_lane 0 (i8x16.shuffle 4 20 5 21 6 22 7 23 0 0 0 0 0 0 0 0
              (local.get $va) (local.get $vb))))))
    (if (i32.eq (local.get $sub) (i32.const 11))    ;; punpcklwd
      (then (return (i64x2.extract_lane 0 (i8x16.shuffle 0 1 16 17 2 3 18 19 0 0 0 0 0 0 0 0
              (local.get $va) (local.get $vb))))))
    (if (i32.eq (local.get $sub) (i32.const 12))    ;; punpckhwd
      (then (return (i64x2.extract_lane 0 (i8x16.shuffle 4 5 20 21 6 7 22 23 0 0 0 0 0 0 0 0
              (local.get $va) (local.get $vb))))))

    ;; --- pack with saturation ---
    (if (i32.eq (local.get $sub) (i32.const 13))    ;; packsswb
      (then (return (i64x2.extract_lane 0 (i8x16.shuffle 0 1 2 3 8 9 10 11 0 0 0 0 0 0 0 0
              (i8x16.narrow_i16x8_s (local.get $va) (local.get $vb))
              (i8x16.narrow_i16x8_s (local.get $va) (local.get $vb)))))))
    (if (i32.eq (local.get $sub) (i32.const 14))    ;; packssdw
      (then (return (i64x2.extract_lane 0 (i8x16.shuffle 0 1 2 3 8 9 10 11 0 0 0 0 0 0 0 0
              (i16x8.narrow_i32x4_s (local.get $va) (local.get $vb))
              (i16x8.narrow_i32x4_s (local.get $va) (local.get $vb)))))))
    (if (i32.eq (local.get $sub) (i32.const 15))    ;; packuswb
      (then (return (i64x2.extract_lane 0 (i8x16.shuffle 0 1 2 3 8 9 10 11 0 0 0 0 0 0 0 0
              (i8x16.narrow_i16x8_u (local.get $va) (local.get $vb))
              (i8x16.narrow_i16x8_u (local.get $va) (local.get $vb)))))))

    ;; --- multiply ---
    ;; pmaddwd is exactly i32x4.dot_i16x8_s: lanes 0 and 1 of the result are
    ;; a0*b0+a1*b1 and a2*b2+a3*b3, which is the whole 64-bit answer.
    (if (i32.eq (local.get $sub) (i32.const 16))
      (then (return (i64x2.extract_lane 0 (i32x4.dot_i16x8_s (local.get $va) (local.get $vb))))))
    ;; pmulhw/pmulhuw: widen to 32-bit products, then keep the high half of
    ;; each -- bytes 2,3 of every dword.
    (if (i32.eq (local.get $sub) (i32.const 17))
      (then (return (i64x2.extract_lane 0 (i8x16.shuffle 2 3 6 7 10 11 14 15 0 0 0 0 0 0 0 0
              (i32x4.extmul_low_i16x8_s (local.get $va) (local.get $vb))
              (i32x4.extmul_low_i16x8_s (local.get $va) (local.get $vb)))))))
    (if (i32.eq (local.get $sub) (i32.const 18))
      (then (return (i64x2.extract_lane 0 (i8x16.shuffle 2 3 6 7 10 11 14 15 0 0 0 0 0 0 0 0
              (i32x4.extmul_low_i16x8_u (local.get $va) (local.get $vb))
              (i32x4.extmul_low_i16x8_u (local.get $va) (local.get $vb)))))))
    (if (i32.eq (local.get $sub) (i32.const 19))    ;; pmullw
      (then (return (i64x2.extract_lane 0 (i16x8.mul (local.get $va) (local.get $vb))))))

    ;; --- elementwise, 32 + kind*4 + width ---
    (if (i32.eq (local.get $sub) (i32.const 32)) (then (return (i64x2.extract_lane 0 (i8x16.add (local.get $va) (local.get $vb))))))
    (if (i32.eq (local.get $sub) (i32.const 33)) (then (return (i64x2.extract_lane 0 (i16x8.add (local.get $va) (local.get $vb))))))
    (if (i32.eq (local.get $sub) (i32.const 34)) (then (return (i64x2.extract_lane 0 (i32x4.add (local.get $va) (local.get $vb))))))
    (if (i32.eq (local.get $sub) (i32.const 35)) (then (return (i64.add (local.get $a) (local.get $b)))))
    (if (i32.eq (local.get $sub) (i32.const 36)) (then (return (i64x2.extract_lane 0 (i8x16.sub (local.get $va) (local.get $vb))))))
    (if (i32.eq (local.get $sub) (i32.const 37)) (then (return (i64x2.extract_lane 0 (i16x8.sub (local.get $va) (local.get $vb))))))
    (if (i32.eq (local.get $sub) (i32.const 38)) (then (return (i64x2.extract_lane 0 (i32x4.sub (local.get $va) (local.get $vb))))))
    (if (i32.eq (local.get $sub) (i32.const 39)) (then (return (i64.sub (local.get $a) (local.get $b)))))
    (if (i32.eq (local.get $sub) (i32.const 40)) (then (return (i64x2.extract_lane 0 (i8x16.add_sat_s (local.get $va) (local.get $vb))))))
    (if (i32.eq (local.get $sub) (i32.const 41)) (then (return (i64x2.extract_lane 0 (i16x8.add_sat_s (local.get $va) (local.get $vb))))))
    (if (i32.eq (local.get $sub) (i32.const 44)) (then (return (i64x2.extract_lane 0 (i8x16.sub_sat_s (local.get $va) (local.get $vb))))))
    (if (i32.eq (local.get $sub) (i32.const 45)) (then (return (i64x2.extract_lane 0 (i16x8.sub_sat_s (local.get $va) (local.get $vb))))))
    (if (i32.eq (local.get $sub) (i32.const 48)) (then (return (i64x2.extract_lane 0 (i8x16.add_sat_u (local.get $va) (local.get $vb))))))
    (if (i32.eq (local.get $sub) (i32.const 49)) (then (return (i64x2.extract_lane 0 (i16x8.add_sat_u (local.get $va) (local.get $vb))))))
    (if (i32.eq (local.get $sub) (i32.const 52)) (then (return (i64x2.extract_lane 0 (i8x16.sub_sat_u (local.get $va) (local.get $vb))))))
    (if (i32.eq (local.get $sub) (i32.const 53)) (then (return (i64x2.extract_lane 0 (i16x8.sub_sat_u (local.get $va) (local.get $vb))))))
    (if (i32.eq (local.get $sub) (i32.const 56)) (then (return (i64x2.extract_lane 0 (i8x16.eq (local.get $va) (local.get $vb))))))
    (if (i32.eq (local.get $sub) (i32.const 57)) (then (return (i64x2.extract_lane 0 (i16x8.eq (local.get $va) (local.get $vb))))))
    (if (i32.eq (local.get $sub) (i32.const 58)) (then (return (i64x2.extract_lane 0 (i32x4.eq (local.get $va) (local.get $vb))))))
    (if (i32.eq (local.get $sub) (i32.const 60)) (then (return (i64x2.extract_lane 0 (i8x16.gt_s (local.get $va) (local.get $vb))))))
    (if (i32.eq (local.get $sub) (i32.const 61)) (then (return (i64x2.extract_lane 0 (i16x8.gt_s (local.get $va) (local.get $vb))))))
    (if (i32.eq (local.get $sub) (i32.const 62)) (then (return (i64x2.extract_lane 0 (i32x4.gt_s (local.get $va) (local.get $vb))))))
    (if (i32.eq (local.get $sub) (i32.const 64)) (then (return (i64x2.extract_lane 0 (i8x16.min_u (local.get $va) (local.get $vb))))))
    (if (i32.eq (local.get $sub) (i32.const 68)) (then (return (i64x2.extract_lane 0 (i8x16.max_u (local.get $va) (local.get $vb))))))
    (if (i32.eq (local.get $sub) (i32.const 73)) (then (return (i64x2.extract_lane 0 (i16x8.min_s (local.get $va) (local.get $vb))))))
    (if (i32.eq (local.get $sub) (i32.const 77)) (then (return (i64x2.extract_lane 0 (i16x8.max_s (local.get $va) (local.get $vb))))))
    (if (i32.eq (local.get $sub) (i32.const 80)) (then (return (i64x2.extract_lane 0 (i8x16.avgr_u (local.get $va) (local.get $vb))))))
    (if (i32.eq (local.get $sub) (i32.const 81)) (then (return (i64x2.extract_lane 0 (i16x8.avgr_u (local.get $va) (local.get $vb))))))

    ;; Shifts (128 + dir*4 + width). The count is the whole second operand, not
    ;; a lane value, and x86 flushes to zero (or to all sign bits for an
    ;; arithmetic shift) once it is wider than the lane. wasm instead takes the
    ;; count modulo the lane width, so an unguarded psrlw mm0, 32 would shift
    ;; by 0 and return the input untouched.
    (if (i32.ge_u (local.get $sub) (i32.const 128))
      (then (return (call $mmx_shift (local.get $a) (local.get $b) (local.get $sub)))))

    ;; Unreachable: the decoder only emits subops listed above.
    (call $host_log_i32 (i32.or (i32.const 0x0FD00000) (local.get $sub)))
    (unreachable))

  ;; Shift by a variable (or immediate) count, with x86 out-of-range behaviour.
  (func $mmx_shift (param $a i64) (param $cnt i64) (param $sub i32) (result i64)
    (local $n i32) (local $w i32) (local $dir i32) (local $max i32)
    (local $va v128)
    (local.set $dir (i32.div_u (i32.sub (local.get $sub) (i32.const 128)) (i32.const 4)))
    (local.set $w (i32.and (local.get $sub) (i32.const 3)))
    ;; Lane width in bits: w=1 -> 16, w=2 -> 32, w=3 -> 64.
    (local.set $max (i32.shl (i32.const 8) (local.get $w)))
    ;; A count of 2^32 or more is out of range for every width; clamping to the
    ;; width itself keeps the comparisons below in i32.
    (local.set $n (select (i32.const 255) (i32.wrap_i64 (local.get $cnt))
                    (i64.gt_u (local.get $cnt) (i64.const 255))))

    (if (i32.ge_u (local.get $n) (local.get $max))
      (then
        ;; Out of range: logical shifts produce zero, arithmetic replicates the
        ;; sign bit, which is the same as shifting by width-1.
        (if (i32.ne (local.get $dir) (i32.const 2))
          (then (return (i64.const 0))))
        (local.set $n (i32.sub (local.get $max) (i32.const 1)))))

    (if (i32.eq (local.get $w) (i32.const 3))
      (then
        ;; 64-bit shifts have no lane structure -- plain i64.
        (if (i32.eq (local.get $dir) (i32.const 0))
          (then (return (i64.shl (local.get $a) (i64.extend_i32_u (local.get $n))))))
        (if (i32.eq (local.get $dir) (i32.const 1))
          (then (return (i64.shr_u (local.get $a) (i64.extend_i32_u (local.get $n))))))
        (return (i64.shr_s (local.get $a) (i64.extend_i32_u (local.get $n))))))

    (local.set $va (i64x2.splat (local.get $a)))
    (if (i32.eq (local.get $w) (i32.const 1))
      (then
        (if (i32.eq (local.get $dir) (i32.const 0))
          (then (return (i64x2.extract_lane 0 (i16x8.shl (local.get $va) (local.get $n))))))
        (if (i32.eq (local.get $dir) (i32.const 1))
          (then (return (i64x2.extract_lane 0 (i16x8.shr_u (local.get $va) (local.get $n))))))
        (return (i64x2.extract_lane 0 (i16x8.shr_s (local.get $va) (local.get $n))))))
    (if (i32.eq (local.get $dir) (i32.const 0))
      (then (return (i64x2.extract_lane 0 (i32x4.shl (local.get $va) (local.get $n))))))
    (if (i32.eq (local.get $dir) (i32.const 1))
      (then (return (i64x2.extract_lane 0 (i32x4.shr_u (local.get $va) (local.get $n))))))
    (i64x2.extract_lane 0 (i32x4.shr_s (local.get $va) (local.get $n))))

  ;; ---- Threaded handlers ----
  ;; 407: mm, mm      op = sub<<8 | dst<<4 | src
  ;; 408: mm, m       op = sub<<8 | dst<<4        ; address word follows
  ;; 409: m, mm       op = sub<<8 | src<<4        ; address word follows
  ;; 410: mm, imm8    op = sub<<12 | dst<<8 | imm8

  ;; SSE1 PINSRW is a GPR/m16 insert, never an MMX source register.
  ;; Subops 160..163 encode imm8[1:0]; all other selector bits are ignored.
  ;; Intel SDM vol.2B PINSRW and vol.3A 12.2: BOTH forms write MMX, set
  ;; TOP=0 and mark all tags valid. Separate MMX/x87 value storage still
  ;; does not model mantissa aliasing or the destination's x87 exponent.
  (func $mmx_pinsrw (param $dst i32) (param $word i32) (param $lane i32)
    (local $shift i64) (local $mask i64)
    (local.set $shift (i64.extend_i32_u (i32.shl (local.get $lane) (i32.const 4))))
    (local.set $mask (i64.shl (i64.const 65535) (local.get $shift)))
    (call $mmx_commit (local.get $dst)
      (i64.or
        (i64.and (call $mmx_get (local.get $dst)) (i64.xor (local.get $mask) (i64.const -1)))
        (i64.shl (i64.extend_i32_u (i32.and (local.get $word) (i32.const 65535))) (local.get $shift)))))

  ;; SSE1 PEXTRW reads one physical MMX word into an entire r32, even in
  ;; code16. Intel SDM vol.2B PEXTRW and vol.3A MMX state table: reading
  ;; MMX sets TOP=0/all tags valid, leaving the source bits unchanged.
  ;; Separate MMX/x87 value storage does not model their mantissa aliasing.
  (func $mmx_pextrw (param $dst i32) (param $src i32) (param $lane i32)
    (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $dst) (i32.const 2)))
      (i32.and (i32.wrap_i64 (i64.shr_u (call $mmx_get (local.get $src))
        (i64.extend_i32_u (i32.shl (local.get $lane) (i32.const 4))))) (i32.const 65535))))

  ;; SSE1 PSHUFW uses all four immediate selectors. The source is a value
  ;; snapshot, so an aliased destination cannot affect a later selected word.
  ;; Subops 256..511 carry the entire imm8 without changing the handler table.
  (func $mmx_pshufw (param $dst i32) (param $source i64) (param $imm i32)
    (local $lane i32) (local $value i64)
    (loop $words
      (local.set $value (i64.or (local.get $value)
        (i64.shl
          (i64.and (i64.shr_u (local.get $source)
            (i64.extend_i32_u (i32.shl
              (i32.and (i32.shr_u (local.get $imm)
                (i32.shl (local.get $lane) (i32.const 1))) (i32.const 3))
              (i32.const 4)))) (i64.const 65535))
          (i64.extend_i32_u (i32.shl (local.get $lane) (i32.const 4))))))
      (local.set $lane (i32.add (local.get $lane) (i32.const 1)))
      (br_if $words (i32.lt_u (local.get $lane) (i32.const 4))))
    (call $mmx_commit (local.get $dst) (local.get $value)))

  ;; SSE1 MASKMOVQ (Intel SDM vol.2B 4-10/11, vol.3B table 23-8).
  ;; mode: bit3 selects DI, bits0..2 carry the segment prefix (0 = DS).
  ;; Snapshot both inputs before writes, including data/mask register aliases.
  ;; Disabled bytes cause neither a read nor translation/store. In particular,
  ;; a zero mask still enters MMX state but skips memory: Intel permits this
  ;; implementation-dependent fault policy. Segment limits/permissions and
  ;; precise partial faults are not represented by the current memory model.
  ;; Wasm has no WC/non-temporal store: this implements memory results only.
  (func $mmx_maskmovq (param $data i64) (param $mask i64) (param $mode i32)
    (local $addr i32) (local $seg i32) (local $base i32) (local $i i32)
    (local.set $addr (i32.load offset=28 (global.get $reg_base)))
    (if (i32.ne (i32.and (local.get $mode) (i32.const 8)) (i32.const 0))
      (then (local.set $addr (i32.and (local.get $addr) (i32.const 0xFFFF)))))
    (local.set $seg (i32.and (local.get $mode) (i32.const 7)))
    (if (global.get $code16) (then
      (local.set $base (global.get $seg_base_ds))
      (if (i32.eq (local.get $seg) (i32.const 1)) (then (local.set $base (global.get $seg_base_es))))
      (if (i32.eq (local.get $seg) (i32.const 2)) (then (local.set $base (global.get $seg_base_cs))))
      (if (i32.eq (local.get $seg) (i32.const 3)) (then (local.set $base (global.get $seg_base_ss))))))
    (if (i32.eq (local.get $seg) (i32.const 5)) (then (local.set $base (global.get $fs_base))))
    (if (i32.eq (local.get $seg) (i32.const 6)) (then (local.set $base (global.get $gs_base))))
    (local.set $addr (i32.add (local.get $addr) (local.get $base)))
    (loop $bytes
      (if (i64.ne (i64.and (i64.shr_u (local.get $mask)
              (i64.extend_i32_u (i32.shl (local.get $i) (i32.const 3))))
            (i64.const 0x80)) (i64.const 0))
        (then
          (call $gs8 (i32.add (local.get $addr) (local.get $i))
            (i32.wrap_i64 (i64.shr_u (local.get $data)
              (i64.extend_i32_u (i32.shl (local.get $i) (i32.const 3))))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $bytes (i32.lt_u (local.get $i) (i32.const 8)))))

  ;; SSE1 PSADBW: eight unsigned byte absolute differences, summed into the
  ;; low word; bits 63:16 are zero. Snapshot both inputs before writing dst.
  ;; Intel SDM vol.2B PSADBW and vol.3A 12.2: flags unchanged, TOP=0,
  ;; all x87 tags valid. Existing separate MMX/x87 value storage is retained.
  (func $mmx_psadbw (param $dst i32) (param $source i64)
    (local $original i64) (local $lane i32) (local $difference i32) (local $sum i32)
    (local.set $original (call $mmx_get (local.get $dst)))
    (loop $bytes
      (local.set $difference (i32.sub
        (i32.and (i32.wrap_i64 (i64.shr_u (local.get $original)
          (i64.extend_i32_u (i32.shl (local.get $lane) (i32.const 3))))) (i32.const 255))
        (i32.and (i32.wrap_i64 (i64.shr_u (local.get $source)
          (i64.extend_i32_u (i32.shl (local.get $lane) (i32.const 3))))) (i32.const 255))))
      (local.set $sum (i32.add (local.get $sum)
        (select (i32.sub (i32.const 0) (local.get $difference)) (local.get $difference)
          (i32.lt_s (local.get $difference) (i32.const 0)))))
      (local.set $lane (i32.add (local.get $lane) (i32.const 1)))
      (br_if $bytes (i32.lt_u (local.get $lane) (i32.const 8))))
    (call $mmx_commit (local.get $dst) (i64.extend_i32_u (local.get $sum))))

  (func $th_mmx_rr (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $sub i32) (local $dst i32) (local $src i32)
    (global.set $mmx_exec_count (i32.add (global.get $mmx_exec_count) (i32.const 1)))
    (local.set $sub (i32.shr_u (local.get $op) (i32.const 8)))
    (local.set $dst (i32.and (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 0xF)))
    (local.set $src (i32.and (local.get $op) (i32.const 0xF)))
    (if (i32.eq (local.get $sub) (i32.const 168))
      (then
        (call $mmx_psadbw (local.get $dst) (call $mmx_get (local.get $src)))
        (call $mmx_complete) (dispatch-next)))
    (if (i32.and (i32.ge_u (local.get $sub) (i32.const 512))
                 (i32.le_u (local.get $sub) (i32.const 526)))
      (then
        (call $mmx_maskmovq (call $mmx_get (local.get $dst))
          (call $mmx_get (local.get $src)) (i32.sub (local.get $sub) (i32.const 512)))
        (call $mmx_complete) (dispatch-next)))
    (if (i32.and (i32.ge_u (local.get $sub) (i32.const 256))
                 (i32.le_u (local.get $sub) (i32.const 511)))
      (then
        (call $mmx_pshufw (local.get $dst) (call $mmx_get (local.get $src))
          (i32.sub (local.get $sub) (i32.const 256)))
        (call $mmx_complete) (dispatch-next)))
    ;; PEXTRW subops 164..167 hold imm8[1:0]; dst is GPR, src is MMX.
    (if (i32.and (i32.ge_u (local.get $sub) (i32.const 164))
                 (i32.le_u (local.get $sub) (i32.const 167)))
      (then
        (call $mmx_pextrw (local.get $dst) (local.get $src)
          (i32.sub (local.get $sub) (i32.const 164)))
        (call $mmx_complete) (dispatch-next)))
    (if (i32.and (i32.ge_u (local.get $sub) (i32.const 160))
                 (i32.le_u (local.get $sub) (i32.const 163)))
      (then
        (call $mmx_pinsrw (local.get $dst)
          (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $src) (i32.const 2))))
          (i32.sub (local.get $sub) (i32.const 160)))
        (call $mmx_complete) (dispatch-next)))
    ;; movq mm, mm
    (if (i32.eqz (local.get $sub))
      (then (call $mmx_commit (local.get $dst) (call $mmx_get (local.get $src))) (call $mmx_complete) (dispatch-next)))
    ;; movd mm, r32 -- src names a general register, not an MMX one.
    (if (i32.eq (local.get $sub) (i32.const 1))
      (then (call $mmx_commit (local.get $dst)
              (i64.extend_i32_u (i32.load (i32.add (global.get $reg_base) (i32.shl (local.get $src) (i32.const 2))))))
            (call $mmx_complete) (dispatch-next)))
    ;; movd r32, mm -- dst names a general register.
    (if (i32.eq (local.get $sub) (i32.const 2))
      (then (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $dst) (i32.const 2))) (i32.wrap_i64 (call $mmx_get (local.get $src))))
            (call $mmx_complete) (dispatch-next)))
    ;; pmovmskb r32, mm -- the sign bits of the eight bytes.
    (if (i32.eq (local.get $sub) (i32.const 20))
      (then (i32.store (i32.add (global.get $reg_base) (i32.shl (local.get $dst) (i32.const 2))) (i32.and (i8x16.bitmask (i64x2.splat (call $mmx_get (local.get $src))))
                       (i32.const 0xFF)))
            (call $mmx_complete) (dispatch-next)))
    (call $mmx_commit (local.get $dst)
      (call $mmx_binop (call $mmx_get (local.get $dst)) (call $mmx_get (local.get $src))
            (local.get $sub)))
    (call $mmx_complete) (dispatch-next))

  (func $th_mmx_rm (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $sub i32) (local $dst i32) (local $addr i32)
    (global.set $mmx_exec_count (i32.add (global.get $mmx_exec_count) (i32.const 1)))
    (local.set $sub (i32.shr_u (local.get $op) (i32.const 8)))
    (local.set $dst (i32.and (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 0xF)))
    (local.set $addr (call $read_addr))
    (if (i32.eq (local.get $sub) (i32.const 168))
      (then
        ;; Complete the exact m64 read before modifying architectural state.
        (call $mmx_psadbw (local.get $dst) (call $mmx_load64 (local.get $addr)))
        (call $mmx_complete) (dispatch-next)))
    (if (i32.and (i32.ge_u (local.get $sub) (i32.const 256))
                 (i32.le_u (local.get $sub) (i32.const 511)))
      (then
        ;; Finish exactly the m64 read before changing MMX or x87 state.
        (call $mmx_pshufw (local.get $dst) (call $mmx_load64 (local.get $addr))
          (i32.sub (local.get $sub) (i32.const 256)))
        (call $mmx_complete) (dispatch-next)))
    (if (i32.and (i32.ge_u (local.get $sub) (i32.const 160))
                 (i32.le_u (local.get $sub) (i32.const 163)))
      (then
        ;; Complete exactly the architectural two-byte read before state changes.
        (call $mmx_pinsrw (local.get $dst) (call $gl16 (local.get $addr))
          (i32.sub (local.get $sub) (i32.const 160)))
        (call $mmx_complete) (dispatch-next)))
    (if (i32.eqz (local.get $sub))
      (then (call $mmx_commit (local.get $dst) (call $mmx_load64 (local.get $addr)))
            (call $mmx_complete) (dispatch-next)))
    (if (i32.eq (local.get $sub) (i32.const 1))     ;; movd mm, m32
      (then (call $mmx_commit (local.get $dst)
              (i64.extend_i32_u (call $gl32 (local.get $addr))))
            (call $mmx_complete) (dispatch-next)))
    (call $mmx_commit (local.get $dst)
      (call $mmx_binop (call $mmx_get (local.get $dst)) (call $mmx_load64 (local.get $addr))
            (local.get $sub)))
    (call $mmx_complete) (dispatch-next))

  (func $th_mmx_mr (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $sub i32) (local $src i32) (local $addr i32)
    (global.set $mmx_exec_count (i32.add (global.get $mmx_exec_count) (i32.const 1)))
    (local.set $sub (i32.shr_u (local.get $op) (i32.const 8)))
    (local.set $src (i32.and (i32.shr_u (local.get $op) (i32.const 4)) (i32.const 0xF)))
    (local.set $addr (call $read_addr))
    (if (i32.eq (local.get $sub) (i32.const 2))     ;; movd m32, mm
      (then (call $gs32 (local.get $addr) (i32.wrap_i64 (call $mmx_get (local.get $src))))
            (call $mmx_complete) (dispatch-next)))
    (call $mmx_store64 (local.get $addr) (call $mmx_get (local.get $src)))
    (call $mmx_complete) (dispatch-next))

  (func $th_mmx_ri (param $op i32)
     (local $nx_fn i32) (local $nx_op i32) (local $sub i32) (local $dst i32)
    (global.set $mmx_exec_count (i32.add (global.get $mmx_exec_count) (i32.const 1)))
    (local.set $sub (i32.shr_u (local.get $op) (i32.const 12)))
    (local.set $dst (i32.and (i32.shr_u (local.get $op) (i32.const 8)) (i32.const 0xF)))
    (call $mmx_commit (local.get $dst)
      (call $mmx_binop (call $mmx_get (local.get $dst))
            (i64.extend_i32_u (i32.and (local.get $op) (i32.const 0xFF)))
            (local.get $sub)))
    (call $mmx_complete) (dispatch-next))

  ;; ---- Decoder support ----
  ;; Map a second opcode byte to a subop, or -1 when it is not an MMX
  ;; instruction we implement. Called by $decode_block before it consumes the
  ;; ModRM byte, so it must decide purely from the opcode.
  ;;
  ;; Prefixed forms (66/F2/F3 before 0F) are the xmm variants and are NOT MMX;
  ;; the caller rejects them and lets the unknown-0F trap report them, which is
  ;; the honest outcome while CPUID advertises MMX but not SSE.
  (func $mmx_opcode_subop (param $op i32) (result i32)
    ;; 0x60-0x6B: interleave and pack
    (if (i32.eq (local.get $op) (i32.const 0x60)) (then (return (i32.const 9))))   ;; punpcklbw
    (if (i32.eq (local.get $op) (i32.const 0x61)) (then (return (i32.const 11))))  ;; punpcklwd
    (if (i32.eq (local.get $op) (i32.const 0x62)) (then (return (i32.const 7))))   ;; punpckldq
    (if (i32.eq (local.get $op) (i32.const 0x63)) (then (return (i32.const 13))))  ;; packsswb
    (if (i32.eq (local.get $op) (i32.const 0x64)) (then (return (i32.const 60))))  ;; pcmpgtb
    (if (i32.eq (local.get $op) (i32.const 0x65)) (then (return (i32.const 61))))  ;; pcmpgtw
    (if (i32.eq (local.get $op) (i32.const 0x66)) (then (return (i32.const 62))))  ;; pcmpgtd
    (if (i32.eq (local.get $op) (i32.const 0x67)) (then (return (i32.const 15))))  ;; packuswb
    (if (i32.eq (local.get $op) (i32.const 0x68)) (then (return (i32.const 10))))  ;; punpckhbw
    (if (i32.eq (local.get $op) (i32.const 0x69)) (then (return (i32.const 12))))  ;; punpckhwd
    (if (i32.eq (local.get $op) (i32.const 0x6A)) (then (return (i32.const 8))))   ;; punpckhdq
    (if (i32.eq (local.get $op) (i32.const 0x6B)) (then (return (i32.const 14))))  ;; packssdw
    (if (i32.eq (local.get $op) (i32.const 0x6E)) (then (return (i32.const 1))))   ;; movd mm, r/m32
    (if (i32.eq (local.get $op) (i32.const 0x6F)) (then (return (i32.const 0))))   ;; movq mm, mm/m64
    ;; 0x74-0x76: compare equal
    (if (i32.eq (local.get $op) (i32.const 0x74)) (then (return (i32.const 56))))
    (if (i32.eq (local.get $op) (i32.const 0x75)) (then (return (i32.const 57))))
    (if (i32.eq (local.get $op) (i32.const 0x76)) (then (return (i32.const 58))))
    (if (i32.eq (local.get $op) (i32.const 0x7E)) (then (return (i32.const 2))))   ;; movd r/m32, mm
    (if (i32.eq (local.get $op) (i32.const 0x7F)) (then (return (i32.const 0))))   ;; movq mm/m64, mm
    ;; 0xD1-0xD3: shift right logical by mm/m64
    (if (i32.eq (local.get $op) (i32.const 0xD1)) (then (return (i32.const 133))))
    (if (i32.eq (local.get $op) (i32.const 0xD2)) (then (return (i32.const 134))))
    (if (i32.eq (local.get $op) (i32.const 0xD3)) (then (return (i32.const 135))))
    (if (i32.eq (local.get $op) (i32.const 0xD4)) (then (return (i32.const 35))))  ;; paddq
    (if (i32.eq (local.get $op) (i32.const 0xD5)) (then (return (i32.const 19))))  ;; pmullw
    (if (i32.eq (local.get $op) (i32.const 0xD7)) (then (return (i32.const 20))))  ;; pmovmskb
    (if (i32.eq (local.get $op) (i32.const 0xD8)) (then (return (i32.const 52))))  ;; psubusb
    (if (i32.eq (local.get $op) (i32.const 0xD9)) (then (return (i32.const 53))))  ;; psubusw
    (if (i32.eq (local.get $op) (i32.const 0xDA)) (then (return (i32.const 64))))  ;; pminub
    (if (i32.eq (local.get $op) (i32.const 0xDB)) (then (return (i32.const 3))))   ;; pand
    (if (i32.eq (local.get $op) (i32.const 0xDC)) (then (return (i32.const 48))))  ;; paddusb
    (if (i32.eq (local.get $op) (i32.const 0xDD)) (then (return (i32.const 49))))  ;; paddusw
    (if (i32.eq (local.get $op) (i32.const 0xDE)) (then (return (i32.const 68))))  ;; pmaxub
    (if (i32.eq (local.get $op) (i32.const 0xDF)) (then (return (i32.const 4))))   ;; pandn
    (if (i32.eq (local.get $op) (i32.const 0xE0)) (then (return (i32.const 80))))  ;; pavgb
    (if (i32.eq (local.get $op) (i32.const 0xE1)) (then (return (i32.const 137)))) ;; psraw
    (if (i32.eq (local.get $op) (i32.const 0xE2)) (then (return (i32.const 138)))) ;; psrad
    (if (i32.eq (local.get $op) (i32.const 0xE3)) (then (return (i32.const 81))))  ;; pavgw
    (if (i32.eq (local.get $op) (i32.const 0xE4)) (then (return (i32.const 18))))  ;; pmulhuw
    (if (i32.eq (local.get $op) (i32.const 0xE5)) (then (return (i32.const 17))))  ;; pmulhw
    (if (i32.eq (local.get $op) (i32.const 0xE8)) (then (return (i32.const 44))))  ;; psubsb
    (if (i32.eq (local.get $op) (i32.const 0xE9)) (then (return (i32.const 45))))  ;; psubsw
    (if (i32.eq (local.get $op) (i32.const 0xEA)) (then (return (i32.const 73))))  ;; pminsw
    (if (i32.eq (local.get $op) (i32.const 0xEB)) (then (return (i32.const 5))))   ;; por
    (if (i32.eq (local.get $op) (i32.const 0xEC)) (then (return (i32.const 40))))  ;; paddsb
    (if (i32.eq (local.get $op) (i32.const 0xED)) (then (return (i32.const 41))))  ;; paddsw
    (if (i32.eq (local.get $op) (i32.const 0xEE)) (then (return (i32.const 77))))  ;; pmaxsw
    (if (i32.eq (local.get $op) (i32.const 0xEF)) (then (return (i32.const 6))))   ;; pxor
    ;; 0xF1-0xF3: shift left logical by mm/m64
    (if (i32.eq (local.get $op) (i32.const 0xF1)) (then (return (i32.const 129))))
    (if (i32.eq (local.get $op) (i32.const 0xF2)) (then (return (i32.const 130))))
    (if (i32.eq (local.get $op) (i32.const 0xF3)) (then (return (i32.const 131))))
    (if (i32.eq (local.get $op) (i32.const 0xF5)) (then (return (i32.const 16))))  ;; pmaddwd
    (if (i32.eq (local.get $op) (i32.const 0xF6)) (then (return (i32.const 168)))) ;; psadbw
    (if (i32.eq (local.get $op) (i32.const 0xF8)) (then (return (i32.const 36))))  ;; psubb
    (if (i32.eq (local.get $op) (i32.const 0xF9)) (then (return (i32.const 37))))  ;; psubw
    (if (i32.eq (local.get $op) (i32.const 0xFA)) (then (return (i32.const 38))))  ;; psubd
    (if (i32.eq (local.get $op) (i32.const 0xFB)) (then (return (i32.const 39))))  ;; psubq
    (if (i32.eq (local.get $op) (i32.const 0xFC)) (then (return (i32.const 32))))  ;; paddb
    (if (i32.eq (local.get $op) (i32.const 0xFD)) (then (return (i32.const 33))))  ;; paddw
    (if (i32.eq (local.get $op) (i32.const 0xFE)) (then (return (i32.const 34))))  ;; paddd
    (i32.const -1))

  ;; 0x0F 0x71/0x72/0x73 select the shift by the ModRM reg field and take an
  ;; imm8. Width comes from the opcode: 0x71 word, 0x72 dword, 0x73 qword.
  (func $mmx_group_subop (param $op i32) (param $reg i32) (result i32)
    (local $w i32)
    (local.set $w (i32.sub (local.get $op) (i32.const 0x70)))
    (if (i32.eq (local.get $reg) (i32.const 2))     ;; psrl
      (then (return (i32.add (i32.const 132) (local.get $w)))))
    (if (i32.eq (local.get $reg) (i32.const 6))     ;; psll
      (then (return (i32.add (i32.const 128) (local.get $w)))))
    (if (i32.eq (local.get $reg) (i32.const 4))     ;; psra -- no qword form
      (then
        (if (i32.eq (local.get $w) (i32.const 3)) (then (return (i32.const -1))))
        (return (i32.add (i32.const 136) (local.get $w)))))
    (i32.const -1))

  ;; Operand helpers may redirect rather than trap: publish only on success.
  (func $mmx_commit (param $i i32) (param $v i64)
    (if (i32.eqz (global.get $eip_redirected))
      (then (call $mmx_set (local.get $i) (local.get $v)))))
