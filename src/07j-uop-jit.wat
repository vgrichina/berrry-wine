  ;; ===================================================================
  ;; 07j: µop JIT study (docs/uop-tier-design.md §41). Measurement only;
  ;; nothing here runs unless a tool arms it.
  ;;
  ;; Per-µop execution census. While the op histogram is on, $uop_fast_hist's
  ;; dispatch head calls $uop_hist_note_pc, which also counts the µop's
  ;; program address in an open-addressed table: 65536 {pc, count} pairs
  ;; (512 KB) in $UOP_ARENA. That region is the main instance's 1 MB arena
  ;; and is unused whenever the instance runs on $UOP_ARENA_BIG (mask bit
  ;; 0x8000, on by default), so the census refuses to arm otherwise. A full
  ;; table drops the µop (counted in $uop_pcc_drops). tools/uop-prog-dump-
  ;; preload.cjs reads the table straight from memory (uop_pcc_base).
  ;; ===================================================================
  (global $uop_pcc_on (mut i32) (i32.const 0))
  (global $uop_pcc_drops (mut i32) (i32.const 0))
  (global $uop_pcc_used (mut i32) (i32.const 0))
  (func $uop_hist_note_pc (param $pc i32)
    (local $h i32) (local $s i32) (local $k i32) (local $n i32)
    (call $uop_hist_note (i32.load (local.get $pc)))
    (if (i32.eqz (global.get $uop_pcc_on)) (then (return)))
    (if (global.get $uop_spec_on) (then (call $uop_spec_note (local.get $pc))))
    (local.set $h (i32.shr_u (i32.mul (local.get $pc) (i32.const 0x9E3779B1)) (i32.const 16)))
    (block $d (loop $l
      (local.set $s (i32.add (global.get $UOP_ARENA) (i32.shl (local.get $h) (i32.const 3))))
      (local.set $k (i32.load (local.get $s)))
      (if (i32.eq (local.get $k) (local.get $pc))
        (then (i32.store offset=4 (local.get $s) (i32.add (i32.load offset=4 (local.get $s)) (i32.const 1)))
              (return)))
      (if (i32.eqz (local.get $k))
        (then
          (if (i32.ge_u (global.get $uop_pcc_used) (i32.const 58000)) (then (br $d)))
          (global.set $uop_pcc_used (i32.add (global.get $uop_pcc_used) (i32.const 1)))
          (i32.store (local.get $s) (local.get $pc))
          (i32.store offset=4 (local.get $s) (i32.const 1))
          (return)))
      (local.set $h (i32.and (i32.add (local.get $h) (i32.const 1)) (i32.const 0xFFFF)))
      (local.set $n (i32.add (local.get $n) (i32.const 1)))
      (br_if $l (i32.lt_u (local.get $n) (i32.const 64)))))
    (global.set $uop_pcc_drops (i32.add (global.get $uop_pcc_drops) (i32.const 1))))
  ;; 1: clear and arm (answers 0 when $UOP_ARENA is this instance's arena),
  ;; 0: disarm
  (func (export "uop_pcc_arm") (param $on i32) (result i32)
    (if (i32.eqz (local.get $on)) (then (global.set $uop_pcc_on (i32.const 0)) (return (i32.const 1))))
    (if (i32.eq (global.get $uop_arena) (global.get $UOP_ARENA)) (then (return (i32.const 0))))
    (memory.fill (global.get $UOP_ARENA) (i32.const 0) (i32.const 0x80000))
    (global.set $uop_pcc_used (i32.const 0))
    (global.set $uop_pcc_drops (i32.const 0))
    (global.set $uop_pcc_on (i32.const 1))
    (i32.const 1))
  (func (export "uop_pcc_base") (result i32) (global.get $UOP_ARENA))
  (func (export "uop_pcc_drops") (result i32) (global.get $uop_pcc_drops))
  ;; header words of the dump: 0 arena, 1 code bytes, 2 ranges base,
  ;; 3 ranges max, 4 gen, 5 temps base, 6 reg_base, 7 mmx_base, 8 FPU file
  (func (export "uop_jit_layout") (param $k i32) (result i32)
    (if (i32.eqz (local.get $k)) (then (return (global.get $uop_arena))))
    (if (i32.eq (local.get $k) (i32.const 1)) (then (return (global.get $uop_code_bytes))))
    (if (i32.eq (local.get $k) (i32.const 2)) (then (return (i32.add (global.get $uop_arena) (global.get $uop_ranges_off)))))
    (if (i32.eq (local.get $k) (i32.const 3)) (then (return (global.get $UOP_RANGES_MAX))))
    (if (i32.eq (local.get $k) (i32.const 4)) (then (return (global.get $uop_gen))))
    (if (i32.eq (local.get $k) (i32.const 5)) (then (return (i32.add (global.get $uop_arena) (global.get $uop_temps_off)))))
    (if (i32.eq (local.get $k) (i32.const 6)) (then (return (global.get $reg_base))))
    (if (i32.eq (local.get $k) (i32.const 7)) (then (return (global.get $mmx_base))))
    (if (i32.eq (local.get $k) (i32.const 8)) (then (return (global.get $uop_top))))
    (i32.const 0))
  (func (export "uop_jit_live") (param $pc i32) (result i32) (call $uop_live (local.get $pc)))

  ;; Guard-hold census for the speculations §41 ranks (armed with the pc
  ;; census, uop_spec_arm). Per executed µop, before it runs:
  ;;  0/1  a load through a base other than ESP/EBP: its value equals the
  ;;       last value that µop loaded (value speculation)
  ;;  2/3  any access through a base other than ESP/EBP: it lands in the
  ;;       stack frame [ESP-0x200, ESP+0x1000) (a promoted slot's alias)
  ;;  4/5  RETX/EXITR target, EXITI target: equals the last one at that µop
  ;;  6/7  an exit µop: ESP minus ESP at the program's entry equals the last
  ;;       such delta at that exit
  ;;  8/9  JTBL index: equals the last one at that µop
  ;;  10   x87<->MMX class flips between consecutive FPU-class µops; 11 FPU-class µops
  ;; Counters are 64-bit pairs n/hold at $UOP_ARENA+0x80000 (12 x 8 B); the
  ;; last-value table is 32768 {pc, last} pairs after them.
  (global $uop_spec_on (mut i32) (i32.const 0))
  (global $uop_spec_esp0 (mut i32) (i32.const 0))
  (global $uop_spec_cls (mut i32) (i32.const 0))
  (func $uop_spec_bump (param $k i32) (param $hold i32)
    (local $a i32)
    (local.set $a (i32.add (region.addr $UOP_ARENA 0x80000) (i32.shl (local.get $k) (i32.const 3))))
    (i64.store (local.get $a) (i64.add (i64.load (local.get $a)) (i64.extend_i32_u (local.get $hold)))))
  ;; Did key $pc (salted by $salt) last see $v? Records $v either way.
  (func $uop_spec_same (param $pc i32) (param $v i32) (result i32)
    (local $h i32) (local $s i32) (local $n i32) (local $k i32)
    (local.set $h (i32.shr_u (i32.mul (local.get $pc) (i32.const 0x9E3779B1)) (i32.const 17)))
    (block $d (loop $l
      (local.set $s (i32.add (region.addr $UOP_ARENA 0x80100) (i32.shl (local.get $h) (i32.const 3))))
      (local.set $k (i32.load (local.get $s)))
      (if (i32.eq (local.get $k) (local.get $pc))
        (then
          (local.set $n (i32.eq (i32.load offset=4 (local.get $s)) (local.get $v)))
          (i32.store offset=4 (local.get $s) (local.get $v))
          (return (local.get $n))))
      (if (i32.eqz (local.get $k))
        (then (i32.store (local.get $s) (local.get $pc)) (i32.store offset=4 (local.get $s) (local.get $v))
              (return (i32.const 0))))
      (local.set $h (i32.and (i32.add (local.get $h) (i32.const 1)) (i32.const 0x7FFF)))
      (local.set $n (i32.add (local.get $n) (i32.const 1)))
      (br_if $l (i32.lt_u (local.get $n) (i32.const 64)))))
    (i32.const 0))
  (func $uop_spec_note (param $pc i32)
    (local $op i32) (local $b i32) (local $ga i32) (local $w i32) (local $esp i32) (local $c i32) (local $v i32)
    (local.set $op (i32.load (local.get $pc)))
    (local.set $esp (i32.load offset=16 (global.get $reg_base)))
    ;; a program's first µop: its header is 64 bytes before and names $eip
    (if (i32.and (i32.eq (i32.load (i32.sub (local.get $pc) (i32.const 64))) (global.get $uop_gen))
                 (i32.eq (i32.load (i32.sub (local.get $pc) (i32.const 60))) (global.get $eip)))
      (then (global.set $uop_spec_esp0 (local.get $esp))))
    ;; memory forms: 13 14 17 18 19 29 (base disp w), 33-40 (base idx sc disp w)
    (local.set $b (i32.const 0))
    (if (i32.or (i32.or (i32.eq (local.get $op) (i32.const 13)) (i32.eq (local.get $op) (i32.const 14)))
                (i32.or (i32.lt_u (i32.sub (local.get $op) (i32.const 17)) (i32.const 3)) (i32.eq (local.get $op) (i32.const 29))))
      (then
        (local.set $b (i32.load offset=8 (local.get $pc)))
        (local.set $ga (i32.add (i32.load (local.get $b)) (i32.load offset=12 (local.get $pc))))
        (local.set $w (i32.load offset=16 (local.get $pc)))))
    (if (i32.lt_u (i32.sub (local.get $op) (i32.const 33)) (i32.const 8))
      (then
        (local.set $b (i32.load offset=8 (local.get $pc)))
        (local.set $ga (i32.add (i32.add (i32.load (local.get $b))
                                         (i32.shl (i32.load (i32.load offset=12 (local.get $pc))) (i32.load offset=16 (local.get $pc))))
                                (i32.load offset=20 (local.get $pc))))
        (local.set $w (i32.load offset=24 (local.get $pc)))))
    (if (i32.and (i32.ne (local.get $b) (i32.const 0))
                 (i32.and (i32.ne (local.get $b) (i32.add (global.get $reg_base) (i32.const 16)))
                          (i32.ne (local.get $b) (i32.add (global.get $reg_base) (i32.const 20)))))
      (then
        (call $uop_spec_bump (i32.const 2) (i32.const 1))
        (call $uop_spec_bump (i32.const 3)
          (i32.lt_u (i32.sub (local.get $ga) (i32.sub (local.get $esp) (i32.const 0x200))) (i32.const 0x1200)))
        ;; a load: is the value its window shows the one it loaded last time?
        (if (i32.and (i32.or (i32.or (i32.eq (local.get $op) (i32.const 13)) (i32.eq (local.get $op) (i32.const 14)))
                             (i32.or (i32.eq (local.get $op) (i32.const 29)) (i32.lt_u (i32.sub (local.get $op) (i32.const 33)) (i32.const 5))))
                     (i32.le_u (i32.sub (local.get $ga) (i32.load (local.get $w)))
                               (i32.sub (i32.load offset=4 (local.get $w)) (i32.const 4))))
          (then
            (local.set $v (i32.load (i32.add (local.get $ga) (i32.load offset=8 (local.get $w)))))
            (call $uop_spec_bump (i32.const 0) (i32.const 1))
            (call $uop_spec_bump (i32.const 1) (call $uop_spec_same (local.get $pc) (local.get $v)))))))
    ;; 112 RETX a / 113 EXITR a: the return address; 150 EXITI: [slot]
    (if (i32.or (i32.eq (local.get $op) (i32.const 112)) (i32.eq (local.get $op) (i32.const 113)))
      (then (call $uop_spec_bump (i32.const 4) (i32.const 1))
            (call $uop_spec_bump (i32.const 5) (call $uop_spec_same (local.get $pc) (i32.load (i32.load offset=4 (local.get $pc)))))))
    (if (i32.eq (local.get $op) (i32.const 150))
      (then (call $uop_spec_bump (i32.const 4) (i32.const 1))
            (call $uop_spec_bump (i32.const 5) (call $uop_spec_same (local.get $pc) (i32.load (i32.load offset=4 (local.get $pc)))))))
    ;; exits: 0 EXIT, 63 EXITB, 113 EXITR, 148 EXITC, 150 EXITI
    (if (i32.or (i32.or (i32.eqz (local.get $op)) (i32.eq (local.get $op) (i32.const 63)))
                (i32.or (i32.eq (local.get $op) (i32.const 113)) (i32.or (i32.eq (local.get $op) (i32.const 148)) (i32.eq (local.get $op) (i32.const 150)))))
      (then (call $uop_spec_bump (i32.const 6) (i32.const 1))
            (call $uop_spec_bump (i32.const 7)
              (call $uop_spec_same (i32.or (local.get $pc) (i32.const 1)) (i32.sub (local.get $esp) (global.get $uop_spec_esp0))))))
    (if (i32.eq (local.get $op) (i32.const 81))
      (then (call $uop_spec_bump (i32.const 8) (i32.const 1))
            (call $uop_spec_bump (i32.const 9) (call $uop_spec_same (local.get $pc) (i32.load (i32.load offset=4 (local.get $pc)))))))
    ;; FPU class: 1 x87 (88-107, 143), 2 MMX (73-77, 86, 114, 116)
    (local.set $c
      (if (result i32) (i32.or (i32.lt_u (i32.sub (local.get $op) (i32.const 88)) (i32.const 20)) (i32.eq (local.get $op) (i32.const 143)))
        (then (i32.const 1))
        (else (if (result i32) (i32.or (i32.or (i32.lt_u (i32.sub (local.get $op) (i32.const 73)) (i32.const 5)) (i32.eq (local.get $op) (i32.const 86)))
                                       (i32.or (i32.eq (local.get $op) (i32.const 114)) (i32.eq (local.get $op) (i32.const 116))))
          (then (i32.const 2)) (else (i32.const 0))))))
    (if (local.get $c)
      (then (call $uop_spec_bump (i32.const 11) (i32.const 1))
            (if (i32.and (i32.ne (global.get $uop_spec_cls) (i32.const 0)) (i32.ne (global.get $uop_spec_cls) (local.get $c)))
              (then (call $uop_spec_bump (i32.const 10) (i32.const 1))))
            (global.set $uop_spec_cls (local.get $c)))))
  (func (export "uop_spec_arm") (param $on i32) (result i32)
    (if (i32.eqz (local.get $on)) (then (global.set $uop_spec_on (i32.const 0)) (return (i32.const 1))))
    (if (i32.eq (global.get $uop_arena) (global.get $UOP_ARENA)) (then (return (i32.const 0))))
    (memory.fill (region.addr $UOP_ARENA 0x80000) (i32.const 0) (i32.const 0x80000))
    (global.set $uop_spec_cls (i32.const 0))
    (global.set $uop_spec_on (i32.const 1))
    (i32.const 1))

  ;; ===================================================================
  ;; AOT region-JIT ceiling (§41 idea A). tools/uop-aot-jit.js translates
  ;; the hottest µop programs of a dumped window into one wasm function each
  ;; and writes them, with $uop_jit_dispatch, into 07k-uop-jit-gen.wat; the
  ;; committed 07k is the empty stub. While $uop_jit_on is set (export
  ;; set_uop_jit, armed by tools/uop-jit-on-preload.cjs), $uop_run calls
  ;; $uop_jit_dispatch in place of $uop_fast: a pc that is a generated
  ;; entry (and whose program words still match) runs the function, any
  ;; other pc is $uop_fast. A generated function keeps $uop_fast's contract
  ;; ((pc, budget) -> pc, $uop_io_kind / $uop_io_budget) and hands every op
  ;; it does not translate, and every window miss, to $uop_fast at that op.
  ;; ===================================================================
  (global $uop_jit_on (mut i32) (i32.const 0))
  (func (export "set_uop_jit") (param $on i32) (result i32)
    (global.set $uop_jit_on (i32.ne (local.get $on) (i32.const 0)))
    (global.get $uop_jit_on))
  ;; The one $eip write a generated exit makes (EXIT / EXITB / EXITR).
  (func $uop_jit_eip (param $v i32)
    (global.set $eip (local.get $v)))
  ;; Entries into generated functions; bumped only by a --count generation.
  (global $uop_jit_hits (mut i32) (i32.const 0))
  (func (export "uop_jit_hits") (result i32) (global.get $uop_jit_hits))
