  ;; ============================================================
  ;; GAME MAKER COLLISION SCANS (5 versions' loops, one parser) AND
  ;; DELPHI _LStrArrayClr: ids 38-39 of the "D" fold
  ;; ============================================================
  ;; 10-helpers-delphi-fold folds two of the Game Maker 8 runner's collision
  ;; scans by whole-body signature (15, 16). The runner has fifteen, and the
  ;; Game Maker 7 build lays all of them out differently. They are one source
  ;; loop, so here one structural parser ($g7_scan_at) takes every form, and
  ;; one native loop ($g7_scan) runs it. Found by the same parser in 18 GM7,
  ;; 4 GM8 and 5 GM8.1 programs of the corpus (fifteen loops each), at any
  ;; address (docs/re-notes/game-maker-benchmark-attempts.md).
  ;;
  ;;   L: [cmp byte [ebp+8],0; jz A; v = R; cmp v,[ebp-4]; jz N]     (notme)
  ;;   A: v = R; cmp byte [v+K],0; jnz N                       (deactivated)
  ;;      [v = R; cmp edi,[v+4]; jnz N]                       (instance id)
  ;;      push the shape (4 or 8 dwords); v = R; dl = precise; call TEST
  ;;      test al,al; jz N; (hit: v = R; mov [ebp-x],v; jmp out)
  ;;   N: inc ebx; dec esi; jnz L                                    (L+len)
  ;;
  ;; R is the instance-list read (EBX = j; CALL jl jge RET = 4 branches, ECX
  ;; = EAX = v, EDX = j) or the id-11 instance-table read (EDI = i, EBX = j;
  ;; 9, EDX = i, ECX = j), the same one on the same global throughout. K is
  ;; the bbox's offset + 0x50: 0x108 (GM8, 8.1) or 0x110 (GM7). TEST is one of
  ;; twelve bodies, by length and hash with its CALLs' operands left out.
  ;; Each starts with the same four compares of the instance's bbox against
  ;; the shape and returns 0 from the first that rejects:
  ;;   style 0  a point (A, B): 1 branch per compare; ECX = the last edge+1
  ;;   style 1  the box of (A, B)-(C, D), min/max inline: 2 per compare, +1
  ;;            when the second operand is taken; ECX untouched
  ;;   style 2  the same through Math.Min / Math.Max (GM7): 4, +1 likewise;
  ;;            ECX = the last min/max's high dword, left in ST(-1) with the
  ;;            edge in ST(-2)
  ;;
  ;; Natively: every trip that skips or that TEST rejects on those compares.
  ;; A trip past them, a read out of range or nil, a NaN in the shape, a
  ;; valid x87 slot where TEST pushes, a read $gmf_xl will not vouch for, the
  ;; budget or $GMF_CHUNK stop it at L before that trip; with no trip done it
  ;; falls back. Everything 10-helpers-delphi-fold says about exactness,
  ;; threads and code writes holds here.
  ;;
  ;; Op word of 39: bit 8 notme, 9 instance id, 10 table read, 11 precise is
  ;; the constant 1, 13 precise through movzx, 14-15 style, 16 GM7 layout,
  ;; 17-24 the loop's length. Of 38: bit 8 entered at its loop head.
  ;; --gm-fold bit 10 the scans, bit 11 _LStrArrayClr.

  ;; the parser's cursor, and what its first read / jump to N fixed
  (global $g7_p (mut i32) (i32.const 0))
  (global $g7_g (mut i32) (i32.const 0))
  (global $g7_rd (mut i32) (i32.const 0))
  (global $g7_kind (mut i32) (i32.const 0))
  (global $g7_to (mut i32) (i32.const 0))
  ;; scans: run to the end / fallen back / stopped at the head, trips;
  ;; _LStrArrayClr: finished / fallen back / stopped at an element, elements
  (global $g7_sn (mut i32) (i32.const 0)) (global $g7_sf (mut i32) (i32.const 0))
  (global $g7_sp (mut i32) (i32.const 0)) (global $g7_st (mut i32) (i32.const 0))
  (global $g7_an (mut i32) (i32.const 0)) (global $g7_af (mut i32) (i32.const 0))
  (global $g7_ap (mut i32) (i32.const 0)) (global $g7_ae (mut i32) (i32.const 0))
  (func $g7_stat (param $k i32) (result i32)
    (if (i32.eqz (local.get $k)) (then (return (global.get $g7_sn))))
    (if (i32.eq (local.get $k) (i32.const 1)) (then (return (global.get $g7_sf))))
    (if (i32.eq (local.get $k) (i32.const 2)) (then (return (global.get $g7_sp))))
    (if (i32.eq (local.get $k) (i32.const 3)) (then (return (global.get $g7_st))))
    (if (i32.eq (local.get $k) (i32.const 4)) (then (return (global.get $g7_an))))
    (if (i32.eq (local.get $k) (i32.const 5)) (then (return (global.get $g7_af))))
    (if (i32.eq (local.get $k) (i32.const 6)) (then (return (global.get $g7_ap))))
    (if (i32.eq (local.get $k) (i32.const 7)) (then (return (global.get $g7_ae))))
    (i32.const 0))

  ;; FNV-1a of [ga, ga+n), the operand of every E8 that reaches less than
  ;; 2 MB left out.
  (func $g7_hash (param $ga i32) (param $n i32) (result i32)
    (local $h i32) (local $i i32) (local $b i32)
    (local.set $h (i32.const 0x811c9dc5))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $i) (local.get $n)))
      (local.set $b (call $gl8 (i32.add (local.get $ga) (local.get $i))))
      (local.set $h (i32.mul (i32.xor (local.get $h) (local.get $b)) (i32.const 0x01000193)))
      (if (i32.and (i32.eq (local.get $b) (i32.const 0xE8))
                   (i32.lt_u (i32.add (local.get $i) (i32.const 4)) (local.get $n)))
        (then
          (if (i32.lt_u (i32.add (call $gl32 (i32.add (i32.add (local.get $ga) (local.get $i)) (i32.const 1)))
                                 (i32.const 0x1FFFFF))
                        (i32.const 0x3FFFFF))
            (then (local.set $i (i32.add (local.get $i) (i32.const 4)))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $l)))
    (local.get $h))
  (func $g7_body (param $ga i32) (param $n i32) (param $h i32) (result i32)
    (i32.eq (call $g7_hash (local.get $ga) (local.get $n)) (local.get $h)))

  ;; The n (1-4) bytes at the cursor are v: step over them.
  (func $g7_is (param $v i32) (param $n i32) (result i32)
    (if (i32.ne (i32.and (call $gl32 (global.get $g7_p))
                         (i32.shr_u (i32.const -1) (i32.sub (i32.const 32) (i32.shl (local.get $n) (i32.const 3)))))
                (local.get $v))
      (then (return (i32.const 0))))
    (global.set $g7_p (i32.add (global.get $g7_p) (local.get $n)))
    (i32.const 1))
  ;; A Jcc (condition cc, short or near) to N: step over it.
  (func $g7_jcc (param $cc i32) (result i32)
    (local $p i32) (local $t i32)
    (local.set $p (global.get $g7_p))
    (if (i32.eq (call $gl8 (local.get $p)) (i32.or (i32.const 0x70) (local.get $cc)))
      (then
        (local.set $t (i32.add (i32.add (local.get $p) (i32.const 2))
                               (i32.extend8_s (call $gl8 (i32.add (local.get $p) (i32.const 1))))))
        (global.set $g7_p (i32.add (local.get $p) (i32.const 2))))
      (else
        (if (i32.ne (call $gl16 (local.get $p)) (i32.or (i32.const 0x800F) (i32.shl (local.get $cc) (i32.const 8))))
          (then (return (i32.const 0))))
        (local.set $t (call $d_rel (local.get $p) (i32.const 2)))
        (global.set $g7_p (i32.add (local.get $p) (i32.const 6)))))
    (if (i32.eqz (global.get $g7_to)) (then (global.set $g7_to (local.get $t))))
    (i32.eq (global.get $g7_to) (local.get $t)))
  ;; v = R: mov eax,[g]; mov eax,[eax]; then mov edx,ebx (list, 1) or mov
  ;; ecx,ebx / mov edx,edi (table, 2); call. All of a loop's are the same.
  (func $g7_read (result i32)
    (local $g i32) (local $k i32) (local $t i32)
    (if (i32.eqz (call $g7_is (i32.const 0xA1) (i32.const 1))) (then (return (i32.const 0))))
    (local.set $g (call $gl32 (global.get $g7_p)))
    (global.set $g7_p (i32.add (global.get $g7_p) (i32.const 4)))
    (if (i32.eqz (call $g7_is (i32.const 0x008B) (i32.const 2))) (then (return (i32.const 0))))
    (local.set $k (i32.const 1))
    (if (i32.eqz (call $g7_is (i32.const 0xD38B) (i32.const 2)))
      (then
        (local.set $k (i32.const 2))
        (if (i32.eqz (call $g7_is (i32.const 0xD78BCB8B) (i32.const 4))) (then (return (i32.const 0))))))
    (if (i32.eqz (call $g7_is (i32.const 0xE8) (i32.const 1))) (then (return (i32.const 0))))
    (local.set $t (call $d_rel (global.get $g7_p) (i32.const 0)))
    (global.set $g7_p (i32.add (global.get $g7_p) (i32.const 4)))
    (if (i32.eqz (global.get $g7_kind))
      (then (global.set $g7_g (local.get $g))
            (global.set $g7_rd (local.get $t))
            (global.set $g7_kind (local.get $k))))
    (i32.and (i32.eq (global.get $g7_g) (local.get $g))
             (i32.and (i32.eq (global.get $g7_rd) (local.get $t)) (i32.eq (global.get $g7_kind) (local.get $k)))))

  ;; TEST's style + 1 (the header), or 0: n4 = a point's four dwords, gm7 its
  ;; layout. Style 2 also needs Math.Min / Math.Max at its four CALLs.
  (func $g7_test (param $t i32) (param $n4 i32) (param $gm7 i32) (result i32)
    (local $mn i32) (local $mx i32)
    (if (local.get $n4)
      (then
        (if (local.get $gm7)
          (then (return (call $g7_body (local.get $t) (i32.const 0x100) (i32.const 0x6f9e1624)))))
        (local.set $mn (call $g7_hash (local.get $t) (i32.const 0xFE)))
        (return (i32.or (i32.eq (local.get $mn) (i32.const 0xeea92a4b)) (i32.eq (local.get $mn) (i32.const 0xc34d647f))))))
    (if (i32.eqz (local.get $gm7))
      (then
        (if (call $g7_body (local.get $t) (i32.const 0x213) (i32.const 0xa1114921)) (then (return (i32.const 2))))
        (if (call $g7_body (local.get $t) (i32.const 0x3F0) (i32.const 0x81db8f55)) (then (return (i32.const 2))))
        (if (call $g7_body (local.get $t) (i32.const 0x2B3) (i32.const 0x2c975ca7)) (then (return (i32.const 2))))
        (if (call $g7_body (local.get $t) (i32.const 0x217) (i32.const 0xe1cb17eb)) (then (return (i32.const 2))))
        (if (call $g7_body (local.get $t) (i32.const 0x3FA) (i32.const 0x5cc0c2c5)) (then (return (i32.const 2))))
        (return (i32.shl (call $g7_body (local.get $t) (i32.const 0x2B3) (i32.const 0x3f5b63ed)) (i32.const 1)))))
    (if (i32.eqz (call $g7_body (local.get $t) (i32.const 0x283) (i32.const 0xc4f9957d)))
      (then (if (i32.eqz (call $g7_body (local.get $t) (i32.const 0x1AB) (i32.const 0xfd6e8029)))
        (then (if (i32.eqz (call $g7_body (local.get $t) (i32.const 0x344) (i32.const 0xf9766fd6)))
          (then (return (i32.const 0))))))))
    (local.set $mn (call $d_rel (local.get $t) (i32.const 0x1D)))
    (local.set $mx (call $d_rel (local.get $t) (i32.const 0x46)))
    (if (i32.or (i32.ne (call $d_rel (local.get $t) (i32.const 0x68)) (local.get $mn))
                (i32.ne (call $d_rel (local.get $t) (i32.const 0x91)) (local.get $mx)))
      (then (return (i32.const 0))))
    (if (i32.eqz (call $g7_body (local.get $mn) (i32.const 0x34) (i32.const 0xa875c7e7))) (then (return (i32.const 0))))
    (if (i32.eqz (call $g7_body (local.get $mx) (i32.const 0x34) (i32.const 0x5ac4c848))) (then (return (i32.const 0))))
    (i32.const 3))
  (func $g7_test_len (param $t i32) (param $op i32) (result i32)
    ;; the longest body of its style: registered, not hashed
    (select (i32.const 0x100) (i32.const 0x3FA) (i32.eqz (i32.and (local.get $op) (i32.const 0xC000)))))

  ;; The op word of the scan whose head is $eip, or 0. Leaves TEST in $g7_to
  ;; for $g7_op's registration.
  (func $g7_scan_at (param $eip i32) (result i32)
    (local $op i32) (local $a i32) (local $k i32) (local $n i32) (local $d i32) (local $x i32) (local $test i32)
    (global.set $g7_p (local.get $eip))
    (global.set $g7_kind (i32.const 0))
    (global.set $g7_to (i32.const 0))
    (local.set $op (i32.const 39))
    (if (call $g7_is (i32.const 0x00087D80) (i32.const 4))
      (then
        (local.set $op (i32.const 0x127))
        (if (i32.eqz (call $g7_is (i32.const 0x74) (i32.const 1))) (then (return (i32.const 0))))
        (local.set $a (i32.add (i32.add (global.get $g7_p) (i32.const 1)) (call $gl8 (global.get $g7_p))))
        (global.set $g7_p (i32.add (global.get $g7_p) (i32.const 1)))
        (if (i32.eqz (call $g7_read)) (then (return (i32.const 0))))
        (if (i32.eqz (call $g7_is (i32.const 0xFC453B) (i32.const 3))) (then (return (i32.const 0))))
        (if (i32.eqz (call $g7_jcc (i32.const 4))) (then (return (i32.const 0))))
        (if (i32.ne (global.get $g7_p) (local.get $a)) (then (return (i32.const 0))))))
    (if (i32.eqz (call $g7_read)) (then (return (i32.const 0))))
    (if (i32.eqz (call $g7_is (i32.const 0xB880) (i32.const 2))) (then (return (i32.const 0))))
    (local.set $k (call $gl32 (global.get $g7_p)))
    (if (i32.eq (local.get $k) (i32.const 0x110))
      (then (local.set $op (i32.or (local.get $op) (i32.const 0x10000))))
      (else (if (i32.ne (local.get $k) (i32.const 0x108)) (then (return (i32.const 0))))))
    (global.set $g7_p (i32.add (global.get $g7_p) (i32.const 4)))
    (if (i32.eqz (call $g7_is (i32.const 0) (i32.const 1))) (then (return (i32.const 0))))
    (if (i32.eqz (call $g7_jcc (i32.const 5))) (then (return (i32.const 0))))
    (if (i32.eq (call $gl8 (global.get $g7_p)) (i32.const 0xA1))
      (then
        (local.set $op (i32.or (local.get $op) (i32.const 0x200)))
        (if (i32.eqz (call $g7_read)) (then (return (i32.const 0))))
        (if (i32.eqz (call $g7_is (i32.const 0x04783B) (i32.const 3))) (then (return (i32.const 0))))
        (if (i32.eqz (call $g7_jcc (i32.const 5))) (then (return (i32.const 0))))))
    ;; push dword [ebp+d], d falling by 4 to the shape's first
    (local.set $d (call $gl8 (i32.add (global.get $g7_p) (i32.const 2))))
    (block $pd (loop $pl
      (br_if $pd (i32.eqz (call $g7_is (i32.const 0x75FF) (i32.const 2))))
      (if (i32.ne (call $gl8 (global.get $g7_p)) (i32.sub (local.get $d) (i32.shl (local.get $n) (i32.const 2))))
        (then (return (i32.const 0))))
      (global.set $g7_p (i32.add (global.get $g7_p) (i32.const 1)))
      (local.set $n (i32.add (local.get $n) (i32.const 1)))
      (br_if $pl (i32.lt_u (local.get $n) (i32.const 8)))))
    (if (i32.and (i32.ne (local.get $n) (i32.const 4)) (i32.ne (local.get $n) (i32.const 8))) (then (return (i32.const 0))))
    (if (i32.ne (i32.sub (local.get $d) (i32.shl (i32.sub (local.get $n) (i32.const 1)) (i32.const 2)))
                (select (i32.const 0x0C) (i32.const 8) (i32.and (local.get $op) (i32.const 0x100))))
      (then (return (i32.const 0))))
    (if (i32.eqz (call $g7_read)) (then (return (i32.const 0))))
    (if (call $g7_is (i32.const 0x01B2) (i32.const 2))                  ;; mov dl,1
      (then (local.set $op (i32.or (local.get $op) (i32.const 0x800))))
      (else (if (call $g7_is (i32.const 0xFB55B60F) (i32.const 4))      ;; movzx edx,byte [ebp-5]
        (then (local.set $op (i32.or (local.get $op) (i32.const 0x2000))))
        (else (if (i32.eqz (call $g7_is (i32.const 0xFB558A) (i32.const 3))) (then (return (i32.const 0))))))))
    (if (i32.eqz (call $g7_is (i32.const 0xE8) (i32.const 1))) (then (return (i32.const 0))))
    (local.set $test (call $d_rel (global.get $g7_p) (i32.const 0)))
    (global.set $g7_p (i32.add (global.get $g7_p) (i32.const 4)))
    (if (i32.eqz (call $g7_is (i32.const 0xC084) (i32.const 2))) (then (return (i32.const 0))))
    (if (i32.eqz (call $g7_jcc (i32.const 4))) (then (return (i32.const 0))))
    (if (i32.eqz (call $g7_read)) (then (return (i32.const 0))))
    (if (i32.eqz (call $g7_is (i32.const 0x4589) (i32.const 2))) (then (return (i32.const 0))))
    (global.set $g7_p (i32.add (global.get $g7_p) (i32.const 1)))
    (local.set $x (call $gl8 (global.get $g7_p)))
    (if (i32.and (i32.ne (local.get $x) (i32.const 0xEB)) (i32.ne (local.get $x) (i32.const 0xE9))) (then (return (i32.const 0))))
    (global.set $g7_p (i32.add (global.get $g7_p) (select (i32.const 2) (i32.const 5) (i32.eq (local.get $x) (i32.const 0xEB)))))
    ;; N, and the back edge to L
    (if (i32.ne (global.get $g7_p) (global.get $g7_to)) (then (return (i32.const 0))))
    (if (i32.eqz (call $g7_is (i32.const 0x4E43) (i32.const 2))) (then (return (i32.const 0))))
    (global.set $g7_to (local.get $eip))
    (if (i32.eqz (call $g7_jcc (i32.const 5))) (then (return (i32.const 0))))
    ;; the callees
    (if (i32.eq (global.get $g7_kind) (i32.const 2))
      (then (local.set $op (i32.or (local.get $op) (i32.const 0x400)))
            (if (i32.eqz (call $d_check (global.get $g7_rd) (i32.const 11))) (then (return (i32.const 0)))))
      (else (if (i32.eqz (call $g7_body (global.get $g7_rd) (i32.const 0x14) (i32.const 0x99e0a502)))
              (then (return (i32.const 0))))))
    (local.set $x (call $g7_test (local.get $test) (i32.eq (local.get $n) (i32.const 4)) (i32.eq (local.get $k) (i32.const 0x110))))
    (if (i32.eqz (local.get $x)) (then (return (i32.const 0))))
    (global.set $g7_to (local.get $test))
    (i32.or (i32.or (local.get $op) (i32.shl (i32.sub (local.get $x) (i32.const 1)) (i32.const 14)))
            (i32.shl (i32.sub (global.get $g7_p) (local.get $eip)) (i32.const 17))))

  ;; _LStrArrayClr(eax = @s[0], edx = n), or its loop head (+6); strings freed
  ;; at s-8, or s-12 in the 2009+ unit.
  (func $g7_aclr_at (param $ga i32) (result i32)
    (local $h i32)
    (local.set $h (call $g7_hash (local.get $ga) (i32.const 0x2F)))
    (i32.or (i32.eq (local.get $h) (i32.const 0xf0a4ea6c)) (i32.eq (local.get $h) (i32.const 0xfad54608))))
  ;; The op word (id 38 or 39) for a body at $eip, whose first dword is $w.
  (func $g7_at (param $eip i32) (param $w i32) (result i32)
    (if (i32.and (global.get $gm_fold) (i32.const 0x800))
      (then
        (if (i32.eq (local.get $w) (i32.const 0xC3895653))      ;; push ebx; push esi; mov ebx,eax
          (then (return (select (i32.const 38) (i32.const 0) (call $g7_aclr_at (local.get $eip))))))
        (if (i32.eq (local.get $w) (i32.const 0xD285138B))      ;; mov edx,[ebx]; test edx,edx
          (then (return (select (i32.const 0x126) (i32.const 0) (call $g7_aclr_at (i32.sub (local.get $eip) (i32.const 6)))))))))
    (if (i32.and (i32.ne (i32.and (global.get $gm_fold) (i32.const 0x400)) (i32.const 0))
                 (i32.or (i32.eq (local.get $w) (i32.const 0x00087D80))
                         (i32.eq (i32.and (local.get $w) (i32.const 0xFF)) (i32.const 0xA1))))
      (then (return (call $g7_scan_at (local.get $eip)))))
    (i32.const 0))
  ;; $dfold_op's: the same, every body it rests on registered; 0 = no room.
  (func $g7_op (param $eip i32) (result i32)
    (local $op i32) (local $t i32) (local $rd i32)
    (local.set $op (call $g7_at (local.get $eip) (call $gl32 (local.get $eip))))
    (if (i32.eqz (local.get $op)) (then (return (i32.const 0))))
    (if (i32.eq (i32.and (local.get $op) (i32.const 0xFF)) (i32.const 38))
      (then
        (local.set $t (i32.sub (local.get $eip) (select (i32.const 6) (i32.const 0) (i32.and (local.get $op) (i32.const 0x100)))))
        (return (select (local.get $op) (i32.const 0)
          (call $dfold_reg (local.get $t) (i32.add (local.get $t) (i32.const 0x2F)))))))
    (local.set $t (global.get $g7_to))
    (local.set $rd (global.get $g7_rd))
    (if (i32.eqz (call $dfold_reg (local.get $eip) (i32.add (local.get $eip) (i32.shr_u (local.get $op) (i32.const 17)))))
      (then (return (i32.const 0))))
    (if (i32.and (local.get $op) (i32.const 0x400))
      (then (if (i32.eqz (call $dfold_reg_tree (local.get $rd) (i32.const 11))) (then (return (i32.const 0)))))
      (else (if (i32.eqz (call $dfold_reg (local.get $rd) (i32.add (local.get $rd) (i32.const 0x14)))) (then (return (i32.const 0))))))
    (if (i32.eqz (call $dfold_reg (local.get $t) (i32.add (local.get $t) (call $g7_test_len (local.get $t) (local.get $op)))))
      (then (return (i32.const 0))))
    (if (i32.and (local.get $op) (i32.const 0x8000))
      (then
        (local.set $rd (call $d_rel (local.get $t) (i32.const 0x1D)))
        (if (i32.eqz (call $dfold_reg (local.get $rd) (i32.add (local.get $rd) (i32.const 0x34)))) (then (return (i32.const 0))))
        (local.set $rd (call $d_rel (local.get $t) (i32.const 0x46)))
        (if (i32.eqz (call $dfold_reg (local.get $rd) (i32.add (local.get $rd) (i32.const 0x34)))) (then (return (i32.const 0))))))
    (local.get $op))
  ;; the first instruction's length (the fallback performs it)
  (func $g7_k (param $op i32) (param $entry i32) (result i32)
    (if (i32.ge_u (i32.and (local.get $op) (i32.const 0xFF)) (i32.const 40)) (then (return (call $gms_k (local.get $op)))))
    (if (i32.eq (i32.and (local.get $op) (i32.const 0xFF)) (i32.const 38))
      (then (return (select (i32.const 2) (i32.const 1) (i32.and (local.get $op) (i32.const 0x100))))))
    (select (i32.const 4) (i32.const 5) (i32.and (local.get $op) (i32.const 0x100))))

  ;; $gmf_run's for 38: 0 fall back, 1 done (the RET op follows), else the
  ;; EIP to resume at. Per element: nil jz jnz = 2, a literal jz jl jnz = 3,
  ;; a counted string jz jl jnz jnz = 4. A release that would free, or one
  ;; the native form does not take, leaves that element to the guest's loop;
  ;; the head is an entry too, so the rest comes back here.
  (func $g7_aclr (param $op i32) (param $entry i32) (result i32)
    (local $p i32) (local $n i32) (local $head i32) (local $s i32) (local $rc i32) (local $v i32) (local $k i32)
    (local $acc i32) (local $ecx i32) (local $edx i32)
    (local $gx i32) (local $pg i32) (local $wd i32)
    (local.set $head (i32.ne (i32.and (local.get $op) (i32.const 0x100)) (i32.const 0)))
    (local.set $ecx (i32.load offset=4 (global.get $reg_base)))
    (local.set $edx (i32.load offset=8 (global.get $reg_base)))
    (if (local.get $head)
      (then (local.set $p (i32.load offset=12 (global.get $reg_base)))
            (local.set $n (i32.load offset=24 (global.get $reg_base))))
      (else (local.set $p (i32.load (global.get $reg_base)))
            (local.set $n (local.get $edx))))
    (if (i32.le_s (local.get $n) (i32.const 0)) (then (return (i32.const 0))))
    (local.set $pg (i32.const 1))
    (global.set $gmf_bad (i32.const 0))
    (block $stop (loop $el
      (br_if $stop (i32.ge_u (local.get $k) (global.get $GMF_CHUNK)))
      (local.set $s (gmf-ld (local.get $p) $pg $wd))
      (br_if $stop (global.get $gmf_bad))
      (local.set $v (i32.const 2))
      (if (local.get $s)
        (then
          (local.set $rc (call $d_rc (local.get $s)))
          (br_if $stop (i32.eqz (call $d_rel_ok (local.get $s) (local.get $rc))))
          (local.set $v (select (i32.const 3) (i32.const 4)
            (i32.lt_s (i32.sub (local.get $rc) (i32.const 1)) (i32.const 0))))))
      ;; the last jnz is the resume's transfer, except before the RET op
      (br_if $stop (i32.eqz (call $d_can (i32.sub (i32.add (local.get $acc) (local.get $v))
        (i32.or (local.get $head) (i32.ne (local.get $n) (i32.const 1)))))))
      (if (local.get $s)
        (then
          (br_if $stop (i32.eqz (call $d_claim (local.get $s) (local.get $rc))))
          (call $gs32 (local.get $p) (i32.const 0))
          (local.set $ecx (i32.sub (local.get $rc) (i32.const 1)))))
      (local.set $edx (local.get $s))
      (local.set $acc (i32.add (local.get $acc) (local.get $v)))
      (local.set $p (i32.add (local.get $p) (i32.const 4)))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (local.set $n (i32.sub (local.get $n) (i32.const 1)))
      (br_if $el (local.get $n))))
    (if (i32.eqz (local.get $k)) (then (return (i32.const 0))))
    (global.set $g7_ae (i32.add (global.get $g7_ae) (local.get $k)))
    (i32.store offset=4 (global.get $reg_base) (local.get $ecx))
    (i32.store offset=8 (global.get $reg_base) (local.get $edx))
    ;; add ebx,4; dec esi
    (call $set_flags_add (i32.sub (local.get $p) (i32.const 4)) (i32.const 4) (local.get $p))
    (call $set_flags_dec (i32.add (local.get $n) (i32.const 1)) (local.get $n))
    (global.set $flag_sign_shift (i32.const 31))
    (if (i32.eqz (local.get $n))
      (then (global.set $g7_an (i32.add (global.get $g7_an) (i32.const 1)))
            (call $dfold_tick (i32.const 38) (i32.const 0)))
      (else (global.set $g7_ap (i32.add (global.get $g7_ap) (i32.const 1)))
            (call $dfold_partial_tick)))
    (if (i32.eqz (local.get $head))
      (then
        (if (i32.eqz (local.get $n))
          (then (call $d_charge (local.get $acc)) (return (i32.const 1))))
        (call $d_push (i32.load offset=12 (global.get $reg_base)))
        (call $d_push (i32.load offset=24 (global.get $reg_base)))
        (local.set $entry (i32.add (local.get $entry) (i32.const 6)))))
    (call $d_charge (i32.sub (local.get $acc) (i32.const 1)))
    (i32.store offset=12 (global.get $reg_base) (local.get $p))
    (i32.store offset=24 (global.get $reg_base) (local.get $n))
    (select (local.get $entry) (i32.add (local.get $entry) (i32.const 0x26)) (local.get $n)))

  ;; $gmf_run's for 39: 0 fall back, else the EIP to resume at.
  (func $g7_scan (param $op i32) (param $entry i32) (result i32)
    (local $ebp i32) (local $j i32) (local $rem i32) (local $i i32) (local $nm i32) (local $idf i32) (local $tab i32)
    (local $style i32) (local $box i32) (local $shape i32) (local $r i32)
    (local $nb i32) (local $self i32) (local $prec i32) (local $ga i32)
    (local $cnt i32) (local $row i32) (local $v i32) (local $w i32) (local $acc i32)
    (local $k i32) (local $t i32) (local $tc i32) (local $cx i32) (local $x0 i32) (local $iv i32)
    (local $p i32) (local $test i32) (local $ended i32) (local $base i32)
    (local $eax i32) (local $ecx i32) (local $edx i32) (local $cf i32) (local $fpu i32) (local $fcc i32)
    (local $j1 i32) (local $j2 i32) (local $j3 i32) (local $j4 i32)
    (local $a f64) (local $b f64) (local $c f64) (local $d f64) (local $x f64) (local $fx f64) (local $lastx f64) (local $lastm f64)
    (local $m1 f64) (local $m2 f64) (local $m3 f64) (local $m4 f64)
    (local $gx i32) (local $mpg i32) (local $mwd i32) (local $rpg i32) (local $rwd i32) (local $ipg i32) (local $iwd i32)
    (local.set $nm (i32.and (i32.shr_u (local.get $op) (i32.const 8)) (i32.const 1)))
    (local.set $idf (i32.and (i32.shr_u (local.get $op) (i32.const 9)) (i32.const 1)))
    (local.set $tab (i32.and (i32.shr_u (local.get $op) (i32.const 10)) (i32.const 1)))
    (local.set $style (i32.and (i32.shr_u (local.get $op) (i32.const 14)) (i32.const 3)))
    (local.set $box (select (i32.const 0xC0) (i32.const 0xB8) (i32.and (local.get $op) (i32.const 0x10000))))
    (local.set $mpg (i32.const 1)) (local.set $rpg (i32.const 1)) (local.set $ipg (i32.const 1))
    (global.set $gmf_bad (i32.const 0))
    (local.set $j (i32.load offset=12 (global.get $reg_base)))
    (local.set $ebp (i32.load offset=20 (global.get $reg_base)))
    (local.set $rem (i32.load offset=24 (global.get $reg_base)))
    (local.set $i (i32.load offset=28 (global.get $reg_base)))
    ;; TEST pushes into ST(-1), style 2 into ST(-2) too: a valid slot there is
    ;; a stack overflow
    (local.set $p (i32.and (i32.sub (global.get $fpu_top) (i32.const 1)) (i32.const 7)))
    (if (i32.and (i32.shr_u (global.get $fpu_tag) (local.get $p)) (i32.const 1)) (then (return (i32.const 0))))
    (if (i32.eq (local.get $style) (i32.const 2))
      (then (if (i32.and (i32.shr_u (global.get $fpu_tag) (i32.and (i32.sub (local.get $p) (i32.const 1)) (i32.const 7))) (i32.const 1))
              (then (return (i32.const 0))))))
    ;; the shape: A,B (point), A,B,C,D (box)
    (local.set $shape (i32.add (local.get $ebp) (select (i32.const 0x0C) (i32.const 8) (local.get $nm))))
    (local.set $a (f64.load (gmf-wa (local.get $shape) (i32.const 8) $mpg $mwd)))
    (local.set $b (f64.load (gmf-wa (i32.add (local.get $shape) (i32.const 8)) (i32.const 8) $mpg $mwd)))
    (if (i32.or (f64.ne (local.get $a) (local.get $a)) (f64.ne (local.get $b) (local.get $b))) (then (return (i32.const 0))))
    (if (local.get $style)
      (then
        (local.set $c (f64.load (gmf-wa (i32.add (local.get $shape) (i32.const 0x10)) (i32.const 8) $mpg $mwd)))
        (local.set $d (f64.load (gmf-wa (i32.add (local.get $shape) (i32.const 0x18)) (i32.const 8) $mpg $mwd)))
        (if (i32.or (f64.ne (local.get $c) (local.get $c)) (f64.ne (local.get $d) (local.get $d))) (then (return (i32.const 0))))
        ;; min and max of B,D, then of A,C; each +1 branch when D (C) is taken
        (local.set $j1 (f64.lt (local.get $d) (local.get $b)))
        (local.set $m1 (select (local.get $d) (local.get $b) (local.get $j1)))
        (local.set $j2 (f64.gt (local.get $d) (local.get $b)))
        (local.set $m2 (select (local.get $d) (local.get $b) (local.get $j2)))
        (local.set $j3 (f64.lt (local.get $c) (local.get $a)))
        (local.set $m3 (select (local.get $c) (local.get $a) (local.get $j3)))
        (local.set $j4 (f64.gt (local.get $c) (local.get $a)))
        (local.set $m4 (select (local.get $c) (local.get $a) (local.get $j4)))
        ;; a compare's own branches: jnb/jbe and the reject, + CALL and RET
        (local.set $tc (i32.shl (local.get $style) (i32.const 1)))
        (local.set $j1 (i32.add (local.get $tc) (local.get $j1)))
        (local.set $j2 (i32.add (i32.add (local.get $tc) (local.get $j2)) (local.get $j1)))
        (local.set $j3 (i32.add (i32.add (local.get $tc) (local.get $j3)) (local.get $j2)))
        (local.set $j4 (i32.add (i32.add (local.get $tc) (local.get $j4)) (local.get $j3))))
      (else
        (local.set $m1 (local.get $b)) (local.set $m2 (local.get $b))
        (local.set $m3 (local.get $a)) (local.set $m4 (local.get $a))
        (local.set $j1 (i32.const 1)) (local.set $j2 (i32.const 2))
        (local.set $j3 (i32.const 3)) (local.set $j4 (i32.const 4))))
    ;; R's branches, and a trip's before the read at A
    (local.set $r (select (i32.const 9) (i32.const 4) (local.get $tab)))
    (local.set $base (local.get $nm))
    (if (local.get $nm)
      (then
        (local.set $nb (i32.load8_u (gmf-wa (i32.add (local.get $ebp) (i32.const 8)) (i32.const 1) $mpg $mwd)))
        (if (local.get $nb) (then (local.set $base (i32.add (local.get $r) (i32.const 2)))))
        (local.set $self (gmf-ld (i32.sub (local.get $ebp) (i32.const 4)) $mpg $mwd))))
    (local.set $prec (i32.const 1))
    (if (i32.eqz (i32.and (local.get $op) (i32.const 0x800)))
      (then (local.set $prec (i32.load8_u (gmf-wa (i32.sub (local.get $ebp) (i32.const 5)) (i32.const 1) $mpg $mwd)))))
    ;; the read's row and count: obj = [[g]] ([L+1], or [L+7] after the notme
    ;; compare); [obj+0x6C] / [obj+0x68], or the id-11 table's row i
    (local.set $ga (gmf-ld (gmf-ld (gmf-ld (i32.add (local.get $entry)
      (select (i32.const 7) (i32.const 1) (local.get $nm))) $mpg $mwd) $mpg $mwd) $mpg $mwd))
    (if (local.get $tab)
      (then
        (local.set $cnt (gmf-ld (i32.add (local.get $ga) (i32.const 0x84)) $mpg $mwd))
        (if (i32.or (i32.lt_s (local.get $i) (i32.const 0)) (i32.eqz (local.get $cnt))) (then (return (i32.const 0))))
        (if (i32.ge_s (local.get $i) (gmf-ld (i32.sub (local.get $cnt) (i32.const 4)) $mpg $mwd)) (then (return (i32.const 0))))
        (local.set $cnt (gmf-ld (i32.add (local.get $cnt) (i32.shl (local.get $i) (i32.const 2))) $mpg $mwd))
        (local.set $row (gmf-ld (i32.add (gmf-ld (i32.add (local.get $ga) (i32.const 0x80)) $mpg $mwd)
                                         (i32.shl (local.get $i) (i32.const 2))) $mpg $mwd)))
      (else
        (local.set $cnt (gmf-ld (i32.add (local.get $ga) (i32.const 0x68)) $mpg $mwd))
        (local.set $row (gmf-ld (i32.add (local.get $ga) (i32.const 0x6C)) $mpg $mwd))))
    (if (global.get $gmf_bad) (then (return (i32.const 0))))
    (block $stop (loop $trip
      (br_if $stop (i32.ge_u (local.get $k) (global.get $GMF_CHUNK)))
      (br_if $stop (i32.or (i32.lt_s (local.get $j) (i32.const 0)) (i32.ge_s (local.get $j) (local.get $cnt))))
      (local.set $v (gmf-ld (i32.add (local.get $row) (i32.shl (local.get $j) (i32.const 2))) $rpg $rwd))
      (br_if $stop (i32.eqz (local.get $v)))
      (local.set $test (i32.const 0))
      (block $kind
        (if (i32.and (i32.ne (local.get $nb) (i32.const 0)) (i32.eq (local.get $v) (local.get $self)))
          (then (local.set $w (i32.add (local.get $base) (i32.const 1))) (br $kind)))
        (local.set $w (i32.add (i32.add (local.get $base) (local.get $r)) (i32.const 2)))
        (br_if $kind (i32.load8_u (gmf-wa (i32.add (local.get $v) (i32.add (local.get $box) (i32.const 0x50))) (i32.const 1) $ipg $iwd)))
        (if (local.get $idf)
          (then
            (local.set $w (i32.add (local.get $w) (i32.add (local.get $r) (i32.const 1))))
            (local.set $iv (gmf-ld (i32.add (local.get $v) (i32.const 4)) $ipg $iwd))
            (br_if $kind (i32.ne (local.get $i) (local.get $iv)))))
        ;; TEST: the instance's right+1, left, bottom+1, top (ST0) against the
        ;; shape's; the first that rejects ends it
        (local.set $test (i32.const 1))
        (local.set $x0 (i32.add (local.get $v) (local.get $box)))
        (block $rej
          (local.set $cx (i32.add (gmf-ld (i32.add (local.get $x0) (i32.const 8)) $ipg $iwd) (i32.const 1)))
          (local.set $x (f64.convert_i32_s (local.get $cx)))
          (local.set $fx (local.get $m1)) (local.set $t (local.get $j1))
          (br_if $rej (f64.le (local.get $x) (local.get $m1)))
          (local.set $x (f64.convert_i32_s (gmf-ld (local.get $x0) $ipg $iwd)))
          (local.set $fx (local.get $m2)) (local.set $t (local.get $j2))
          (br_if $rej (f64.gt (local.get $x) (local.get $m2)))
          (local.set $cx (i32.add (gmf-ld (i32.add (local.get $x0) (i32.const 12)) $ipg $iwd) (i32.const 1)))
          (local.set $x (f64.convert_i32_s (local.get $cx)))
          (local.set $fx (local.get $m3)) (local.set $t (local.get $j3))
          (br_if $rej (f64.le (local.get $x) (local.get $m3)))
          (local.set $x (f64.convert_i32_s (gmf-ld (i32.add (local.get $x0) (i32.const 4)) $ipg $iwd)))
          (local.set $fx (local.get $m4)) (local.set $t (local.get $j4))
          (br_if $rej (f64.gt (local.get $x) (local.get $m4)))
          (br $stop))
        ;; R, CALL, TEST, its RET, jz
        (local.set $w (i32.add (i32.add (local.get $w) (local.get $r)) (i32.add (local.get $t) (i32.const 3)))))
      ;; the trip runs only if its reads were good and the threaded loop would
      ;; get through it (the back edge is the resume's transfer)
      (br_if $stop (global.get $gmf_bad))
      (br_if $stop (i32.eqz (call $d_can (i32.sub (i32.add (local.get $acc) (local.get $w)) (i32.const 1)))))
      (local.set $acc (i32.add (local.get $acc) (local.get $w)))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (local.set $eax (local.get $v))
      (local.set $ecx (select (local.get $j) (local.get $v) (local.get $tab)))
      (local.set $edx (select (local.get $i) (local.get $j) (local.get $tab)))
      (if (local.get $test)
        (then
          (local.set $eax (i32.const 0))
          (local.set $edx (select (local.get $prec)
            (i32.or (i32.and (local.get $edx) (i32.const 0xFFFFFF00)) (local.get $prec))
            (i32.and (local.get $op) (i32.const 0x2000))))
          (if (i32.eqz (local.get $style)) (then (local.set $ecx (local.get $cx))))
          (if (i32.eq (local.get $style) (i32.const 2))
            (then (local.set $ecx (i32.wrap_i64 (i64.shr_u (i64.reinterpret_f64 (local.get $fx)) (i64.const 32))))))
          (local.set $fpu (i32.const 1))
          (local.set $lastm (local.get $fx))
          (local.set $lastx (local.get $x))))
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
    ;; the last trip's CF: clear, unless it ended on the id compare (EAX and
    ;; ECX still its instance); then inc ebx, dec esi
    (if (i32.and (i32.and (local.get $idf) (i32.ne (local.get $eax) (i32.const 0)))
                 (i32.eq (local.get $eax) (local.get $ecx)))
      (then
        (if (i32.eqz (i32.or (i32.and (i32.ne (local.get $nb) (i32.const 0)) (i32.eq (local.get $eax) (local.get $self)))
                             (i32.load8_u (call $g2w (i32.add (local.get $eax) (i32.add (local.get $box) (i32.const 0x50)))))))
          (then (local.set $cf (i32.lt_u (local.get $i) (call $gl32 (i32.add (local.get $eax) (i32.const 4)))))))))
    (if (local.get $cf)
      (then (call $set_flags_sub (i32.const 0) (i32.const 1) (i32.const -1)))
      (else (call $set_flags_logic (i32.const 0))))
    (call $set_flags_inc (i32.sub (local.get $j) (i32.const 1)) (local.get $j))
    (call $set_flags_dec (i32.add (local.get $rem) (i32.const 1)) (local.get $rem))
    (global.set $flag_sign_shift (i32.const 31))
    (if (local.get $fpu)
      (then
        (if (global.get $mmx_pend) (then (call $mmx_flush)))   ;; 06c lazy MMX image
        (if (i32.eq (local.get $style) (i32.const 2))
          (then (call $fpu_set_phys (local.get $p) (local.get $lastm))
                (local.set $p (i32.and (i32.sub (local.get $p) (i32.const 1)) (i32.const 7)))))
        (call $fpu_set_phys (local.get $p) (local.get $lastx))
        ;; C3/C2/C0 of the last compare (ordered: no NaN reaches here), TOP
        (local.set $fcc (select (i32.const 0x0100) (select (i32.const 0) (i32.const 0x4000) (f64.gt (local.get $lastx) (local.get $lastm)))
                                (f64.lt (local.get $lastx) (local.get $lastm))))
        (global.set $fpu_sw (i32.or (i32.and (i32.or (i32.and (global.get $fpu_sw) (i32.const 0xB8FF)) (local.get $fcc))
                                             (i32.const 0xC7FF))
                                    (i32.shl (global.get $fpu_top) (i32.const 11))))))
    (call $d_charge (i32.sub (local.get $acc) (i32.const 1)))
    (global.set $g7_st (i32.add (global.get $g7_st) (local.get $k)))
    (if (local.get $ended)
      (then
        (global.set $g7_sn (i32.add (global.get $g7_sn) (i32.const 1)))
        (call $dfold_tick (i32.const 39) (i32.const 0))
        (return (i32.add (local.get $entry) (i32.shr_u (local.get $op) (i32.const 17))))))
    (global.set $g7_sp (i32.add (global.get $g7_sp) (i32.const 1)))
    (call $dfold_partial_tick)
    (local.get $entry))
