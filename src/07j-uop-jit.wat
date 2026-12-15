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

  ;; ===================================================================
  ;; Runtime µop JIT (§53, benchmark prototype, opt-in, off by default).
  ;; $uop_jit_on = 2 (uop_jitrt_arm, armed only by tools/uop-jit-rt-preload.cjs
  ;; in the main instance): 07k's $uop_jit_dispatch sends every $uop_run
  ;; dispatch here. A pc table in $UOP_ARENA (the census's 1 MB, unused while
  ;; the instance runs on $UOP_ARENA_BIG; refused otherwise) counts the
  ;; enters of program heads; a head reaching the threshold is queued, and
  ;; between run() calls the preload translates the program (tools/uop-jit-
  ;; rt.js) into a wasm module of its own, instantiates it on this memory,
  ;; puts its function in its trampoline's table and fills the pc table: the
  ;; slot, and what the program must still look like (header gen and head,
  ;; its first window slot address, one mid-code word) for the slot to be
  ;; used. A dead or replaced program is $uop_fast again and counts afresh.
  ;; The call goes through one host import, $host_uop_jit_call (the
  ;; trampoline's wasm export: no JS on the path), and exchanges the flag
  ;; record, the exit state and the counters through a mailbox in memory, so
  ;; no global of this module is exported (an exported mutable global is
  ;; an indirect cell in SpiderMonkey).
  ;;   pc table  +0       16384 x 32 B {pc, count, slot, hdr, head, addr, word, wslot}
  ;;   queue     +0x80000 {n, pc...} (up to 255)
  ;;   mailbox   +0x81000 (layout: tools/uop-jit-rt.js)
  ;; ===================================================================
  (import "host" "uop_jit_call" (func $host_uop_jit_call (param i32 i32 i32) (result i32)))
  (global $uop_jitrt_thresh (mut i32) (i32.const 1000))
  (global $uop_jitrt_calls (mut i32) (i32.const 0))
  (global $uop_jitrt_stale (mut i32) (i32.const 0))
  (global $uop_jitrt_full (mut i32) (i32.const 0))
  (global $uop_jitrt_deopt (mut i32) (i32.const 0))
  (func (export "uop_jitrt_arm") (param $thresh i32) (result i32)
    (if (i32.eqz (local.get $thresh))
      (then (global.set $uop_jit_on (i32.const 0)) (return (i32.const 1))))
    (if (i32.eq (global.get $uop_arena) (global.get $UOP_ARENA)) (then (return (i32.const 0))))
    (memory.fill (global.get $UOP_ARENA) (i32.const 0) (i32.const 0x82000))
    (global.set $uop_jitrt_thresh (local.get $thresh))
    (global.set $uop_jit_on (i32.const 2))
    (global.get $UOP_ARENA))
  ;; 0 calls into generated code, 1 stale slots dropped, 2 table full, 3 hand-overs to $uop_fast, 4 gen
  (func (export "uop_jitrt_stat") (param $k i32) (result i32)
    (if (i32.eqz (local.get $k)) (then (return (global.get $uop_jitrt_calls))))
    (if (i32.eq (local.get $k) (i32.const 1)) (then (return (global.get $uop_jitrt_stale))))
    (if (i32.eq (local.get $k) (i32.const 2)) (then (return (global.get $uop_jitrt_full))))
    (if (i32.eq (local.get $k) (i32.const 3)) (then (return (global.get $uop_jitrt_deopt))))
    (if (i32.eq (local.get $k) (i32.const 4)) (then (return (global.get $uop_gen))))
    (i32.const 0))
  (func $uop_jitrt_dispatch (param $pc i32) (param $budget i32) (result i32)
    (local $h i32) (local $e i32) (local $k i32) (local $n i32) (local $s i32) (local $hdr i32) (local $q i32)
    (local.set $h (i32.shr_u (i32.mul (local.get $pc) (i32.const 0x9E3779B1)) (i32.const 18)))
    (block $miss
      (block $found
        (loop $probe
          (local.set $e (i32.add (global.get $UOP_ARENA) (i32.shl (local.get $h) (i32.const 5))))
          (local.set $k (i32.load (local.get $e)))
          (br_if $found (i32.eq (local.get $k) (local.get $pc)))
          (br_if $miss (i32.eqz (local.get $k)))
          (local.set $h (i32.and (i32.add (local.get $h) (i32.const 1)) (i32.const 0x3FFF)))
          (local.set $n (i32.add (local.get $n) (i32.const 1)))
          (br_if $probe (i32.lt_u (local.get $n) (i32.const 32))))
        (global.set $uop_jitrt_full (i32.add (global.get $uop_jitrt_full) (i32.const 1)))
        (return_call $uop_fast (local.get $pc) (local.get $budget)))
      (local.set $s (i32.load offset=8 (local.get $e)))
      (if (i32.gt_s (local.get $s) (i32.const 0))
        (then
          (local.set $hdr (i32.load offset=12 (local.get $e)))
          (if (i32.and
                (i32.and (i32.eq (i32.load (local.get $hdr)) (global.get $uop_gen))
                         (i32.eq (i32.load offset=4 (local.get $hdr)) (i32.load offset=16 (local.get $e))))
                (i32.and (i32.eq (i32.load offset=12 (local.get $hdr)) (i32.load offset=28 (local.get $e)))
                         (i32.eq (i32.load (i32.load offset=20 (local.get $e))) (i32.load offset=24 (local.get $e)))))
            (then (return_call $uop_jitrt_enter (local.get $pc) (local.get $budget) (local.get $s))))
          ;; the program died or another took its place: count again
          (global.set $uop_jitrt_stale (i32.add (global.get $uop_jitrt_stale) (i32.const 1)))
          (i32.store offset=8 (local.get $e) (i32.const 0))
          (i32.store offset=4 (local.get $e) (i32.const 0))
          (local.set $s (i32.const 0))))
      ;; 0 counting; below 0 refused (the preload could not translate it)
      (if (i32.eqz (local.get $s))
        (then
          (local.set $n (i32.add (i32.load offset=4 (local.get $e)) (i32.const 1)))
          (i32.store offset=4 (local.get $e) (local.get $n))
          (if (i32.eq (local.get $n) (global.get $uop_jitrt_thresh))
            (then
              ;; only a live program's head is a candidate
              (if (i32.and (i32.eq (i32.load (i32.sub (local.get $pc) (i32.const 64))) (global.get $uop_gen))
                           (i32.eq (i32.load (i32.sub (local.get $pc) (i32.const 60))) (global.get $eip)))
                (then
                  (local.set $q (region.addr $UOP_ARENA 0x80000))
                  (local.set $k (i32.load (local.get $q)))
                  (if (i32.lt_u (local.get $k) (i32.const 255))
                    (then
                      (i32.store (local.get $q) (i32.add (local.get $k) (i32.const 1)))
                      (i32.store offset=4 (i32.add (local.get $q) (i32.shl (local.get $k) (i32.const 2))) (local.get $pc)))))
                (else (i32.store offset=8 (local.get $e) (i32.const -1))))))))
      (return_call $uop_fast (local.get $pc) (local.get $budget)))
    ;; a pc never seen: a live program's head starts counting
    (if (i32.and (i32.eq (i32.load (i32.sub (local.get $pc) (i32.const 64))) (global.get $uop_gen))
                 (i32.eq (i32.load (i32.sub (local.get $pc) (i32.const 60))) (global.get $eip)))
      (then (i32.store (local.get $e) (local.get $pc))
            (i32.store offset=4 (local.get $e) (i32.const 1))))
    (return_call $uop_fast (local.get $pc) (local.get $budget)))
  ;; One call into generated code: the flag record and the state it reads
  ;; out to the mailbox, the call, then what it left back into the globals.
  (func $uop_jitrt_enter (param $pc i32) (param $budget i32) (param $s i32) (result i32)
    (local $mb i32) (local $r i32) (local $how i32) (local $d i32)
    (local.set $mb (region.addr $UOP_ARENA 0x81000))
    (global.set $uop_jitrt_calls (i32.add (global.get $uop_jitrt_calls) (i32.const 1)))
    (i32.store offset=48 (local.get $mb) (global.get $flag_op))
    (i32.store offset=52 (local.get $mb) (global.get $flag_a))
    (i32.store offset=56 (local.get $mb) (global.get $flag_b))
    (i32.store offset=60 (local.get $mb) (global.get $flag_res))
    (i32.store offset=64 (local.get $mb) (global.get $flag_sign_shift))
    (i32.store offset=68 (local.get $mb) (global.get $saved_cf))
    (i32.store offset=72 (local.get $mb) (global.get $df))
    (i32.store offset=76 (local.get $mb)
      (i32.or (i32.or (i32.ne (global.get $thread_return_slot) (i32.const 0)) (i32.ne (global.get $null_transfer_on) (i32.const 0)))
              (i32.or (i32.ne (global.get $cs_enabled) (i32.const 0)) (i32.ne (global.get $callback_feed_enabled) (i32.const 0)))))
    (i32.store offset=84 (local.get $mb) (i32.ne (i32.or (global.get $dao_status) (global.get $pending_armed)) (i32.const 0)))
    (i32.store offset=80 (local.get $mb)
      (i32.and (i32.ne (i32.and (global.get $uop_opt) (i32.const 4)) (i32.const 0))
               (i32.eqz (i32.or (global.get $dao_status) (global.get $pending_armed)))))
    (i32.store offset=20 (local.get $mb) (i32.const 0))
    (local.set $r (call $host_uop_jit_call (local.get $s) (local.get $pc) (local.get $budget)))
    (global.set $flag_op (i32.load offset=48 (local.get $mb)))
    (global.set $flag_a (i32.load offset=52 (local.get $mb)))
    (global.set $flag_b (i32.load offset=56 (local.get $mb)))
    (global.set $flag_res (i32.load offset=60 (local.get $mb)))
    (global.set $flag_sign_shift (i32.load offset=64 (local.get $mb)))
    (global.set $saved_cf (i32.load offset=68 (local.get $mb)))
    (local.set $budget (i32.load offset=4 (local.get $mb)))
    (local.set $d (i32.load offset=20 (local.get $mb)))
    (if (local.get $d)
      (then
        (if (i32.and (local.get $d) (i32.const 1))
          (then
            (global.set $uop_icg_pass0 (i32.add (global.get $uop_icg_pass0) (i32.load offset=24 (local.get $mb))))
            (global.set $uop_icg_pass1 (i32.add (global.get $uop_icg_pass1) (i32.load offset=28 (local.get $mb))))
            (global.set $uop_opt_seams (i32.add (global.get $uop_opt_seams) (i32.load offset=32 (local.get $mb))))
            (global.set $uop_div_exits (i32.add (global.get $uop_div_exits) (i32.load offset=36 (local.get $mb))))
            ;; the services $uop_run would have counted (BCC run in place)
            (global.set $uop_opt_svc (i32.add (global.get $uop_opt_svc) (i32.load offset=44 (local.get $mb))))
            (i64.store offset=24 (local.get $mb) (i64.const 0))
            (i64.store offset=32 (local.get $mb) (i64.const 0))
            (i32.store offset=44 (local.get $mb) (i32.const 0))))
        (if (i32.and (local.get $d) (i32.const 2))
          (then (global.set $uop_xwork (i32.load offset=40 (local.get $mb)))))))
    (local.set $how (i32.load (local.get $mb)))
    (if (i32.eq (local.get $how) (i32.const 3))
      (then
        (global.set $uop_jitrt_deopt (i32.add (global.get $uop_jitrt_deopt) (i32.const 1)))
        (return_call $uop_fast (local.get $r) (local.get $budget))))
    ;; 0: left the program -- $eip, the io kind (0, or 3 for EXITR's chain), budget
    (call $uop_jit_eip (i32.load offset=12 (local.get $mb)))
    (global.set $uop_io_kind (i32.load offset=8 (local.get $mb)))
    (global.set $uop_io_budget (local.get $budget))
    (if (i32.load offset=16 (local.get $mb)) (then (global.set $uop_bexit (i32.const 1))))
    (local.get $r))
