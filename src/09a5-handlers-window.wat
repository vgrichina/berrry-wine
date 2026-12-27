  ;; ============================================================
  ;; WINDOW CREATION & MESSAGE DISPATCH HANDLERS
  ;; ============================================================

  ;; Native USER causal ABI v1. Per-instance globals; no shared region or guest scratch.
  ;; A full buffer freezes with overflow, never silently overwrites history.
  (global $nuc_armed (mut i32) (i32.const 0))
  (global $nuc_nonce_lo (mut i32) (i32.const 0))
  (global $nuc_nonce_hi (mut i32) (i32.const 0))
  (global $nuc_count (mut i32) (i32.const 0))
  (global $nuc_sequence (mut i32) (i32.const 0))
  (global $nuc_overflow (mut i32) (i32.const 0))
  (global $nuc_api (mut i32) (i32.const 0))
  (global $nuc_filter (mut i32) (i32.const 0))
  (global $nuc_min (mut i32) (i32.const 0))
  (global $nuc_max (mut i32) (i32.const 0))
  (global $nuc_remove (mut i32) (i32.const 0))
  (global $nuc_clock_requested (mut i32) (i32.const 0))
  (global $nuc_0_0 (mut i32) (i32.const 0))
  (global $nuc_0_1 (mut i32) (i32.const 0))
  (global $nuc_0_2 (mut i32) (i32.const 0))
  (global $nuc_0_3 (mut i32) (i32.const 0))
  (global $nuc_0_4 (mut i32) (i32.const 0))
  (global $nuc_0_5 (mut i32) (i32.const 0))
  (global $nuc_0_6 (mut i32) (i32.const 0))
  (global $nuc_0_7 (mut i32) (i32.const 0))
  (global $nuc_0_8 (mut i32) (i32.const 0))
  (global $nuc_0_9 (mut i32) (i32.const 0))
  (global $nuc_0_10 (mut i32) (i32.const 0))
  (global $nuc_0_11 (mut i32) (i32.const 0))
  (global $nuc_0_12 (mut i32) (i32.const 0))
  (global $nuc_0_13 (mut i32) (i32.const 0))
  (global $nuc_0_14 (mut i32) (i32.const 0))
  (global $nuc_0_15 (mut i32) (i32.const 0))
  (global $nuc_0_16 (mut i32) (i32.const 0))
  (global $nuc_1_0 (mut i32) (i32.const 0))
  (global $nuc_1_1 (mut i32) (i32.const 0))
  (global $nuc_1_2 (mut i32) (i32.const 0))
  (global $nuc_1_3 (mut i32) (i32.const 0))
  (global $nuc_1_4 (mut i32) (i32.const 0))
  (global $nuc_1_5 (mut i32) (i32.const 0))
  (global $nuc_1_6 (mut i32) (i32.const 0))
  (global $nuc_1_7 (mut i32) (i32.const 0))
  (global $nuc_1_8 (mut i32) (i32.const 0))
  (global $nuc_1_9 (mut i32) (i32.const 0))
  (global $nuc_1_10 (mut i32) (i32.const 0))
  (global $nuc_1_11 (mut i32) (i32.const 0))
  (global $nuc_1_12 (mut i32) (i32.const 0))
  (global $nuc_1_13 (mut i32) (i32.const 0))
  (global $nuc_1_14 (mut i32) (i32.const 0))
  (global $nuc_1_15 (mut i32) (i32.const 0))
  (global $nuc_1_16 (mut i32) (i32.const 0))
  (global $nuc_2_0 (mut i32) (i32.const 0))
  (global $nuc_2_1 (mut i32) (i32.const 0))
  (global $nuc_2_2 (mut i32) (i32.const 0))
  (global $nuc_2_3 (mut i32) (i32.const 0))
  (global $nuc_2_4 (mut i32) (i32.const 0))
  (global $nuc_2_5 (mut i32) (i32.const 0))
  (global $nuc_2_6 (mut i32) (i32.const 0))
  (global $nuc_2_7 (mut i32) (i32.const 0))
  (global $nuc_2_8 (mut i32) (i32.const 0))
  (global $nuc_2_9 (mut i32) (i32.const 0))
  (global $nuc_2_10 (mut i32) (i32.const 0))
  (global $nuc_2_11 (mut i32) (i32.const 0))
  (global $nuc_2_12 (mut i32) (i32.const 0))
  (global $nuc_2_13 (mut i32) (i32.const 0))
  (global $nuc_2_14 (mut i32) (i32.const 0))
  (global $nuc_2_15 (mut i32) (i32.const 0))
  (global $nuc_2_16 (mut i32) (i32.const 0))
  (global $nuc_3_0 (mut i32) (i32.const 0))
  (global $nuc_3_1 (mut i32) (i32.const 0))
  (global $nuc_3_2 (mut i32) (i32.const 0))
  (global $nuc_3_3 (mut i32) (i32.const 0))
  (global $nuc_3_4 (mut i32) (i32.const 0))
  (global $nuc_3_5 (mut i32) (i32.const 0))
  (global $nuc_3_6 (mut i32) (i32.const 0))
  (global $nuc_3_7 (mut i32) (i32.const 0))
  (global $nuc_3_8 (mut i32) (i32.const 0))
  (global $nuc_3_9 (mut i32) (i32.const 0))
  (global $nuc_3_10 (mut i32) (i32.const 0))
  (global $nuc_3_11 (mut i32) (i32.const 0))
  (global $nuc_3_12 (mut i32) (i32.const 0))
  (global $nuc_3_13 (mut i32) (i32.const 0))
  (global $nuc_3_14 (mut i32) (i32.const 0))
  (global $nuc_3_15 (mut i32) (i32.const 0))
  (global $nuc_3_16 (mut i32) (i32.const 0))
  (global $nuc_4_0 (mut i32) (i32.const 0))
  (global $nuc_4_1 (mut i32) (i32.const 0))
  (global $nuc_4_2 (mut i32) (i32.const 0))
  (global $nuc_4_3 (mut i32) (i32.const 0))
  (global $nuc_4_4 (mut i32) (i32.const 0))
  (global $nuc_4_5 (mut i32) (i32.const 0))
  (global $nuc_4_6 (mut i32) (i32.const 0))
  (global $nuc_4_7 (mut i32) (i32.const 0))
  (global $nuc_4_8 (mut i32) (i32.const 0))
  (global $nuc_4_9 (mut i32) (i32.const 0))
  (global $nuc_4_10 (mut i32) (i32.const 0))
  (global $nuc_4_11 (mut i32) (i32.const 0))
  (global $nuc_4_12 (mut i32) (i32.const 0))
  (global $nuc_4_13 (mut i32) (i32.const 0))
  (global $nuc_4_14 (mut i32) (i32.const 0))
  (global $nuc_4_15 (mut i32) (i32.const 0))
  (global $nuc_4_16 (mut i32) (i32.const 0))
  (global $nuc_5_0 (mut i32) (i32.const 0))
  (global $nuc_5_1 (mut i32) (i32.const 0))
  (global $nuc_5_2 (mut i32) (i32.const 0))
  (global $nuc_5_3 (mut i32) (i32.const 0))
  (global $nuc_5_4 (mut i32) (i32.const 0))
  (global $nuc_5_5 (mut i32) (i32.const 0))
  (global $nuc_5_6 (mut i32) (i32.const 0))
  (global $nuc_5_7 (mut i32) (i32.const 0))
  (global $nuc_5_8 (mut i32) (i32.const 0))
  (global $nuc_5_9 (mut i32) (i32.const 0))
  (global $nuc_5_10 (mut i32) (i32.const 0))
  (global $nuc_5_11 (mut i32) (i32.const 0))
  (global $nuc_5_12 (mut i32) (i32.const 0))
  (global $nuc_5_13 (mut i32) (i32.const 0))
  (global $nuc_5_14 (mut i32) (i32.const 0))
  (global $nuc_5_15 (mut i32) (i32.const 0))
  (global $nuc_5_16 (mut i32) (i32.const 0))
  (global $nuc_6_0 (mut i32) (i32.const 0))
  (global $nuc_6_1 (mut i32) (i32.const 0))
  (global $nuc_6_2 (mut i32) (i32.const 0))
  (global $nuc_6_3 (mut i32) (i32.const 0))
  (global $nuc_6_4 (mut i32) (i32.const 0))
  (global $nuc_6_5 (mut i32) (i32.const 0))
  (global $nuc_6_6 (mut i32) (i32.const 0))
  (global $nuc_6_7 (mut i32) (i32.const 0))
  (global $nuc_6_8 (mut i32) (i32.const 0))
  (global $nuc_6_9 (mut i32) (i32.const 0))
  (global $nuc_6_10 (mut i32) (i32.const 0))
  (global $nuc_6_11 (mut i32) (i32.const 0))
  (global $nuc_6_12 (mut i32) (i32.const 0))
  (global $nuc_6_13 (mut i32) (i32.const 0))
  (global $nuc_6_14 (mut i32) (i32.const 0))
  (global $nuc_6_15 (mut i32) (i32.const 0))
  (global $nuc_6_16 (mut i32) (i32.const 0))
  (global $nuc_7_0 (mut i32) (i32.const 0))
  (global $nuc_7_1 (mut i32) (i32.const 0))
  (global $nuc_7_2 (mut i32) (i32.const 0))
  (global $nuc_7_3 (mut i32) (i32.const 0))
  (global $nuc_7_4 (mut i32) (i32.const 0))
  (global $nuc_7_5 (mut i32) (i32.const 0))
  (global $nuc_7_6 (mut i32) (i32.const 0))
  (global $nuc_7_7 (mut i32) (i32.const 0))
  (global $nuc_7_8 (mut i32) (i32.const 0))
  (global $nuc_7_9 (mut i32) (i32.const 0))
  (global $nuc_7_10 (mut i32) (i32.const 0))
  (global $nuc_7_11 (mut i32) (i32.const 0))
  (global $nuc_7_12 (mut i32) (i32.const 0))
  (global $nuc_7_13 (mut i32) (i32.const 0))
  (global $nuc_7_14 (mut i32) (i32.const 0))
  (global $nuc_7_15 (mut i32) (i32.const 0))
  (global $nuc_7_16 (mut i32) (i32.const 0))
  (global $nuc_8_0 (mut i32) (i32.const 0))
  (global $nuc_8_1 (mut i32) (i32.const 0))
  (global $nuc_8_2 (mut i32) (i32.const 0))
  (global $nuc_8_3 (mut i32) (i32.const 0))
  (global $nuc_8_4 (mut i32) (i32.const 0))
  (global $nuc_8_5 (mut i32) (i32.const 0))
  (global $nuc_8_6 (mut i32) (i32.const 0))
  (global $nuc_8_7 (mut i32) (i32.const 0))
  (global $nuc_8_8 (mut i32) (i32.const 0))
  (global $nuc_8_9 (mut i32) (i32.const 0))
  (global $nuc_8_10 (mut i32) (i32.const 0))
  (global $nuc_8_11 (mut i32) (i32.const 0))
  (global $nuc_8_12 (mut i32) (i32.const 0))
  (global $nuc_8_13 (mut i32) (i32.const 0))
  (global $nuc_8_14 (mut i32) (i32.const 0))
  (global $nuc_8_15 (mut i32) (i32.const 0))
  (global $nuc_8_16 (mut i32) (i32.const 0))
  (global $nuc_9_0 (mut i32) (i32.const 0))
  (global $nuc_9_1 (mut i32) (i32.const 0))
  (global $nuc_9_2 (mut i32) (i32.const 0))
  (global $nuc_9_3 (mut i32) (i32.const 0))
  (global $nuc_9_4 (mut i32) (i32.const 0))
  (global $nuc_9_5 (mut i32) (i32.const 0))
  (global $nuc_9_6 (mut i32) (i32.const 0))
  (global $nuc_9_7 (mut i32) (i32.const 0))
  (global $nuc_9_8 (mut i32) (i32.const 0))
  (global $nuc_9_9 (mut i32) (i32.const 0))
  (global $nuc_9_10 (mut i32) (i32.const 0))
  (global $nuc_9_11 (mut i32) (i32.const 0))
  (global $nuc_9_12 (mut i32) (i32.const 0))
  (global $nuc_9_13 (mut i32) (i32.const 0))
  (global $nuc_9_14 (mut i32) (i32.const 0))
  (global $nuc_9_15 (mut i32) (i32.const 0))
  (global $nuc_9_16 (mut i32) (i32.const 0))
  (global $nuc_10_0 (mut i32) (i32.const 0))
  (global $nuc_10_1 (mut i32) (i32.const 0))
  (global $nuc_10_2 (mut i32) (i32.const 0))
  (global $nuc_10_3 (mut i32) (i32.const 0))
  (global $nuc_10_4 (mut i32) (i32.const 0))
  (global $nuc_10_5 (mut i32) (i32.const 0))
  (global $nuc_10_6 (mut i32) (i32.const 0))
  (global $nuc_10_7 (mut i32) (i32.const 0))
  (global $nuc_10_8 (mut i32) (i32.const 0))
  (global $nuc_10_9 (mut i32) (i32.const 0))
  (global $nuc_10_10 (mut i32) (i32.const 0))
  (global $nuc_10_11 (mut i32) (i32.const 0))
  (global $nuc_10_12 (mut i32) (i32.const 0))
  (global $nuc_10_13 (mut i32) (i32.const 0))
  (global $nuc_10_14 (mut i32) (i32.const 0))
  (global $nuc_10_15 (mut i32) (i32.const 0))
  (global $nuc_10_16 (mut i32) (i32.const 0))
  (global $nuc_11_0 (mut i32) (i32.const 0))
  (global $nuc_11_1 (mut i32) (i32.const 0))
  (global $nuc_11_2 (mut i32) (i32.const 0))
  (global $nuc_11_3 (mut i32) (i32.const 0))
  (global $nuc_11_4 (mut i32) (i32.const 0))
  (global $nuc_11_5 (mut i32) (i32.const 0))
  (global $nuc_11_6 (mut i32) (i32.const 0))
  (global $nuc_11_7 (mut i32) (i32.const 0))
  (global $nuc_11_8 (mut i32) (i32.const 0))
  (global $nuc_11_9 (mut i32) (i32.const 0))
  (global $nuc_11_10 (mut i32) (i32.const 0))
  (global $nuc_11_11 (mut i32) (i32.const 0))
  (global $nuc_11_12 (mut i32) (i32.const 0))
  (global $nuc_11_13 (mut i32) (i32.const 0))
  (global $nuc_11_14 (mut i32) (i32.const 0))
  (global $nuc_11_15 (mut i32) (i32.const 0))
  (global $nuc_11_16 (mut i32) (i32.const 0))
  (global $nuc_12_0 (mut i32) (i32.const 0))
  (global $nuc_12_1 (mut i32) (i32.const 0))
  (global $nuc_12_2 (mut i32) (i32.const 0))
  (global $nuc_12_3 (mut i32) (i32.const 0))
  (global $nuc_12_4 (mut i32) (i32.const 0))
  (global $nuc_12_5 (mut i32) (i32.const 0))
  (global $nuc_12_6 (mut i32) (i32.const 0))
  (global $nuc_12_7 (mut i32) (i32.const 0))
  (global $nuc_12_8 (mut i32) (i32.const 0))
  (global $nuc_12_9 (mut i32) (i32.const 0))
  (global $nuc_12_10 (mut i32) (i32.const 0))
  (global $nuc_12_11 (mut i32) (i32.const 0))
  (global $nuc_12_12 (mut i32) (i32.const 0))
  (global $nuc_12_13 (mut i32) (i32.const 0))
  (global $nuc_12_14 (mut i32) (i32.const 0))
  (global $nuc_12_15 (mut i32) (i32.const 0))
  (global $nuc_12_16 (mut i32) (i32.const 0))
  (global $nuc_13_0 (mut i32) (i32.const 0))
  (global $nuc_13_1 (mut i32) (i32.const 0))
  (global $nuc_13_2 (mut i32) (i32.const 0))
  (global $nuc_13_3 (mut i32) (i32.const 0))
  (global $nuc_13_4 (mut i32) (i32.const 0))
  (global $nuc_13_5 (mut i32) (i32.const 0))
  (global $nuc_13_6 (mut i32) (i32.const 0))
  (global $nuc_13_7 (mut i32) (i32.const 0))
  (global $nuc_13_8 (mut i32) (i32.const 0))
  (global $nuc_13_9 (mut i32) (i32.const 0))
  (global $nuc_13_10 (mut i32) (i32.const 0))
  (global $nuc_13_11 (mut i32) (i32.const 0))
  (global $nuc_13_12 (mut i32) (i32.const 0))
  (global $nuc_13_13 (mut i32) (i32.const 0))
  (global $nuc_13_14 (mut i32) (i32.const 0))
  (global $nuc_13_15 (mut i32) (i32.const 0))
  (global $nuc_13_16 (mut i32) (i32.const 0))
  (global $nuc_14_0 (mut i32) (i32.const 0))
  (global $nuc_14_1 (mut i32) (i32.const 0))
  (global $nuc_14_2 (mut i32) (i32.const 0))
  (global $nuc_14_3 (mut i32) (i32.const 0))
  (global $nuc_14_4 (mut i32) (i32.const 0))
  (global $nuc_14_5 (mut i32) (i32.const 0))
  (global $nuc_14_6 (mut i32) (i32.const 0))
  (global $nuc_14_7 (mut i32) (i32.const 0))
  (global $nuc_14_8 (mut i32) (i32.const 0))
  (global $nuc_14_9 (mut i32) (i32.const 0))
  (global $nuc_14_10 (mut i32) (i32.const 0))
  (global $nuc_14_11 (mut i32) (i32.const 0))
  (global $nuc_14_12 (mut i32) (i32.const 0))
  (global $nuc_14_13 (mut i32) (i32.const 0))
  (global $nuc_14_14 (mut i32) (i32.const 0))
  (global $nuc_14_15 (mut i32) (i32.const 0))
  (global $nuc_14_16 (mut i32) (i32.const 0))
  (global $nuc_15_0 (mut i32) (i32.const 0))
  (global $nuc_15_1 (mut i32) (i32.const 0))
  (global $nuc_15_2 (mut i32) (i32.const 0))
  (global $nuc_15_3 (mut i32) (i32.const 0))
  (global $nuc_15_4 (mut i32) (i32.const 0))
  (global $nuc_15_5 (mut i32) (i32.const 0))
  (global $nuc_15_6 (mut i32) (i32.const 0))
  (global $nuc_15_7 (mut i32) (i32.const 0))
  (global $nuc_15_8 (mut i32) (i32.const 0))
  (global $nuc_15_9 (mut i32) (i32.const 0))
  (global $nuc_15_10 (mut i32) (i32.const 0))
  (global $nuc_15_11 (mut i32) (i32.const 0))
  (global $nuc_15_12 (mut i32) (i32.const 0))
  (global $nuc_15_13 (mut i32) (i32.const 0))
  (global $nuc_15_14 (mut i32) (i32.const 0))
  (global $nuc_15_15 (mut i32) (i32.const 0))
  (global $nuc_15_16 (mut i32) (i32.const 0))
  (global $nuc_16_0 (mut i32) (i32.const 0))
  (global $nuc_16_1 (mut i32) (i32.const 0))
  (global $nuc_16_2 (mut i32) (i32.const 0))
  (global $nuc_16_3 (mut i32) (i32.const 0))
  (global $nuc_16_4 (mut i32) (i32.const 0))
  (global $nuc_16_5 (mut i32) (i32.const 0))
  (global $nuc_16_6 (mut i32) (i32.const 0))
  (global $nuc_16_7 (mut i32) (i32.const 0))
  (global $nuc_16_8 (mut i32) (i32.const 0))
  (global $nuc_16_9 (mut i32) (i32.const 0))
  (global $nuc_16_10 (mut i32) (i32.const 0))
  (global $nuc_16_11 (mut i32) (i32.const 0))
  (global $nuc_16_12 (mut i32) (i32.const 0))
  (global $nuc_16_13 (mut i32) (i32.const 0))
  (global $nuc_16_14 (mut i32) (i32.const 0))
  (global $nuc_16_15 (mut i32) (i32.const 0))
  (global $nuc_16_16 (mut i32) (i32.const 0))
  (global $nuc_17_0 (mut i32) (i32.const 0))
  (global $nuc_17_1 (mut i32) (i32.const 0))
  (global $nuc_17_2 (mut i32) (i32.const 0))
  (global $nuc_17_3 (mut i32) (i32.const 0))
  (global $nuc_17_4 (mut i32) (i32.const 0))
  (global $nuc_17_5 (mut i32) (i32.const 0))
  (global $nuc_17_6 (mut i32) (i32.const 0))
  (global $nuc_17_7 (mut i32) (i32.const 0))
  (global $nuc_17_8 (mut i32) (i32.const 0))
  (global $nuc_17_9 (mut i32) (i32.const 0))
  (global $nuc_17_10 (mut i32) (i32.const 0))
  (global $nuc_17_11 (mut i32) (i32.const 0))
  (global $nuc_17_12 (mut i32) (i32.const 0))
  (global $nuc_17_13 (mut i32) (i32.const 0))
  (global $nuc_17_14 (mut i32) (i32.const 0))
  (global $nuc_17_15 (mut i32) (i32.const 0))
  (global $nuc_17_16 (mut i32) (i32.const 0))
  (global $nuc_18_0 (mut i32) (i32.const 0))
  (global $nuc_18_1 (mut i32) (i32.const 0))
  (global $nuc_18_2 (mut i32) (i32.const 0))
  (global $nuc_18_3 (mut i32) (i32.const 0))
  (global $nuc_18_4 (mut i32) (i32.const 0))
  (global $nuc_18_5 (mut i32) (i32.const 0))
  (global $nuc_18_6 (mut i32) (i32.const 0))
  (global $nuc_18_7 (mut i32) (i32.const 0))
  (global $nuc_18_8 (mut i32) (i32.const 0))
  (global $nuc_18_9 (mut i32) (i32.const 0))
  (global $nuc_18_10 (mut i32) (i32.const 0))
  (global $nuc_18_11 (mut i32) (i32.const 0))
  (global $nuc_18_12 (mut i32) (i32.const 0))
  (global $nuc_18_13 (mut i32) (i32.const 0))
  (global $nuc_18_14 (mut i32) (i32.const 0))
  (global $nuc_18_15 (mut i32) (i32.const 0))
  (global $nuc_18_16 (mut i32) (i32.const 0))
  (global $nuc_19_0 (mut i32) (i32.const 0))
  (global $nuc_19_1 (mut i32) (i32.const 0))
  (global $nuc_19_2 (mut i32) (i32.const 0))
  (global $nuc_19_3 (mut i32) (i32.const 0))
  (global $nuc_19_4 (mut i32) (i32.const 0))
  (global $nuc_19_5 (mut i32) (i32.const 0))
  (global $nuc_19_6 (mut i32) (i32.const 0))
  (global $nuc_19_7 (mut i32) (i32.const 0))
  (global $nuc_19_8 (mut i32) (i32.const 0))
  (global $nuc_19_9 (mut i32) (i32.const 0))
  (global $nuc_19_10 (mut i32) (i32.const 0))
  (global $nuc_19_11 (mut i32) (i32.const 0))
  (global $nuc_19_12 (mut i32) (i32.const 0))
  (global $nuc_19_13 (mut i32) (i32.const 0))
  (global $nuc_19_14 (mut i32) (i32.const 0))
  (global $nuc_19_15 (mut i32) (i32.const 0))
  (global $nuc_19_16 (mut i32) (i32.const 0))
  (global $nuc_20_0 (mut i32) (i32.const 0))
  (global $nuc_20_1 (mut i32) (i32.const 0))
  (global $nuc_20_2 (mut i32) (i32.const 0))
  (global $nuc_20_3 (mut i32) (i32.const 0))
  (global $nuc_20_4 (mut i32) (i32.const 0))
  (global $nuc_20_5 (mut i32) (i32.const 0))
  (global $nuc_20_6 (mut i32) (i32.const 0))
  (global $nuc_20_7 (mut i32) (i32.const 0))
  (global $nuc_20_8 (mut i32) (i32.const 0))
  (global $nuc_20_9 (mut i32) (i32.const 0))
  (global $nuc_20_10 (mut i32) (i32.const 0))
  (global $nuc_20_11 (mut i32) (i32.const 0))
  (global $nuc_20_12 (mut i32) (i32.const 0))
  (global $nuc_20_13 (mut i32) (i32.const 0))
  (global $nuc_20_14 (mut i32) (i32.const 0))
  (global $nuc_20_15 (mut i32) (i32.const 0))
  (global $nuc_20_16 (mut i32) (i32.const 0))
  (global $nuc_21_0 (mut i32) (i32.const 0))
  (global $nuc_21_1 (mut i32) (i32.const 0))
  (global $nuc_21_2 (mut i32) (i32.const 0))
  (global $nuc_21_3 (mut i32) (i32.const 0))
  (global $nuc_21_4 (mut i32) (i32.const 0))
  (global $nuc_21_5 (mut i32) (i32.const 0))
  (global $nuc_21_6 (mut i32) (i32.const 0))
  (global $nuc_21_7 (mut i32) (i32.const 0))
  (global $nuc_21_8 (mut i32) (i32.const 0))
  (global $nuc_21_9 (mut i32) (i32.const 0))
  (global $nuc_21_10 (mut i32) (i32.const 0))
  (global $nuc_21_11 (mut i32) (i32.const 0))
  (global $nuc_21_12 (mut i32) (i32.const 0))
  (global $nuc_21_13 (mut i32) (i32.const 0))
  (global $nuc_21_14 (mut i32) (i32.const 0))
  (global $nuc_21_15 (mut i32) (i32.const 0))
  (global $nuc_21_16 (mut i32) (i32.const 0))
  (global $nuc_22_0 (mut i32) (i32.const 0))
  (global $nuc_22_1 (mut i32) (i32.const 0))
  (global $nuc_22_2 (mut i32) (i32.const 0))
  (global $nuc_22_3 (mut i32) (i32.const 0))
  (global $nuc_22_4 (mut i32) (i32.const 0))
  (global $nuc_22_5 (mut i32) (i32.const 0))
  (global $nuc_22_6 (mut i32) (i32.const 0))
  (global $nuc_22_7 (mut i32) (i32.const 0))
  (global $nuc_22_8 (mut i32) (i32.const 0))
  (global $nuc_22_9 (mut i32) (i32.const 0))
  (global $nuc_22_10 (mut i32) (i32.const 0))
  (global $nuc_22_11 (mut i32) (i32.const 0))
  (global $nuc_22_12 (mut i32) (i32.const 0))
  (global $nuc_22_13 (mut i32) (i32.const 0))
  (global $nuc_22_14 (mut i32) (i32.const 0))
  (global $nuc_22_15 (mut i32) (i32.const 0))
  (global $nuc_22_16 (mut i32) (i32.const 0))
  (global $nuc_23_0 (mut i32) (i32.const 0))
  (global $nuc_23_1 (mut i32) (i32.const 0))
  (global $nuc_23_2 (mut i32) (i32.const 0))
  (global $nuc_23_3 (mut i32) (i32.const 0))
  (global $nuc_23_4 (mut i32) (i32.const 0))
  (global $nuc_23_5 (mut i32) (i32.const 0))
  (global $nuc_23_6 (mut i32) (i32.const 0))
  (global $nuc_23_7 (mut i32) (i32.const 0))
  (global $nuc_23_8 (mut i32) (i32.const 0))
  (global $nuc_23_9 (mut i32) (i32.const 0))
  (global $nuc_23_10 (mut i32) (i32.const 0))
  (global $nuc_23_11 (mut i32) (i32.const 0))
  (global $nuc_23_12 (mut i32) (i32.const 0))
  (global $nuc_23_13 (mut i32) (i32.const 0))
  (global $nuc_23_14 (mut i32) (i32.const 0))
  (global $nuc_23_15 (mut i32) (i32.const 0))
  (global $nuc_23_16 (mut i32) (i32.const 0))
  (global $nuc_24_0 (mut i32) (i32.const 0))
  (global $nuc_24_1 (mut i32) (i32.const 0))
  (global $nuc_24_2 (mut i32) (i32.const 0))
  (global $nuc_24_3 (mut i32) (i32.const 0))
  (global $nuc_24_4 (mut i32) (i32.const 0))
  (global $nuc_24_5 (mut i32) (i32.const 0))
  (global $nuc_24_6 (mut i32) (i32.const 0))
  (global $nuc_24_7 (mut i32) (i32.const 0))
  (global $nuc_24_8 (mut i32) (i32.const 0))
  (global $nuc_24_9 (mut i32) (i32.const 0))
  (global $nuc_24_10 (mut i32) (i32.const 0))
  (global $nuc_24_11 (mut i32) (i32.const 0))
  (global $nuc_24_12 (mut i32) (i32.const 0))
  (global $nuc_24_13 (mut i32) (i32.const 0))
  (global $nuc_24_14 (mut i32) (i32.const 0))
  (global $nuc_24_15 (mut i32) (i32.const 0))
  (global $nuc_24_16 (mut i32) (i32.const 0))
  (global $nuc_25_0 (mut i32) (i32.const 0))
  (global $nuc_25_1 (mut i32) (i32.const 0))
  (global $nuc_25_2 (mut i32) (i32.const 0))
  (global $nuc_25_3 (mut i32) (i32.const 0))
  (global $nuc_25_4 (mut i32) (i32.const 0))
  (global $nuc_25_5 (mut i32) (i32.const 0))
  (global $nuc_25_6 (mut i32) (i32.const 0))
  (global $nuc_25_7 (mut i32) (i32.const 0))
  (global $nuc_25_8 (mut i32) (i32.const 0))
  (global $nuc_25_9 (mut i32) (i32.const 0))
  (global $nuc_25_10 (mut i32) (i32.const 0))
  (global $nuc_25_11 (mut i32) (i32.const 0))
  (global $nuc_25_12 (mut i32) (i32.const 0))
  (global $nuc_25_13 (mut i32) (i32.const 0))
  (global $nuc_25_14 (mut i32) (i32.const 0))
  (global $nuc_25_15 (mut i32) (i32.const 0))
  (global $nuc_25_16 (mut i32) (i32.const 0))
  (global $nuc_26_0 (mut i32) (i32.const 0))
  (global $nuc_26_1 (mut i32) (i32.const 0))
  (global $nuc_26_2 (mut i32) (i32.const 0))
  (global $nuc_26_3 (mut i32) (i32.const 0))
  (global $nuc_26_4 (mut i32) (i32.const 0))
  (global $nuc_26_5 (mut i32) (i32.const 0))
  (global $nuc_26_6 (mut i32) (i32.const 0))
  (global $nuc_26_7 (mut i32) (i32.const 0))
  (global $nuc_26_8 (mut i32) (i32.const 0))
  (global $nuc_26_9 (mut i32) (i32.const 0))
  (global $nuc_26_10 (mut i32) (i32.const 0))
  (global $nuc_26_11 (mut i32) (i32.const 0))
  (global $nuc_26_12 (mut i32) (i32.const 0))
  (global $nuc_26_13 (mut i32) (i32.const 0))
  (global $nuc_26_14 (mut i32) (i32.const 0))
  (global $nuc_26_15 (mut i32) (i32.const 0))
  (global $nuc_26_16 (mut i32) (i32.const 0))
  (global $nuc_27_0 (mut i32) (i32.const 0))
  (global $nuc_27_1 (mut i32) (i32.const 0))
  (global $nuc_27_2 (mut i32) (i32.const 0))
  (global $nuc_27_3 (mut i32) (i32.const 0))
  (global $nuc_27_4 (mut i32) (i32.const 0))
  (global $nuc_27_5 (mut i32) (i32.const 0))
  (global $nuc_27_6 (mut i32) (i32.const 0))
  (global $nuc_27_7 (mut i32) (i32.const 0))
  (global $nuc_27_8 (mut i32) (i32.const 0))
  (global $nuc_27_9 (mut i32) (i32.const 0))
  (global $nuc_27_10 (mut i32) (i32.const 0))
  (global $nuc_27_11 (mut i32) (i32.const 0))
  (global $nuc_27_12 (mut i32) (i32.const 0))
  (global $nuc_27_13 (mut i32) (i32.const 0))
  (global $nuc_27_14 (mut i32) (i32.const 0))
  (global $nuc_27_15 (mut i32) (i32.const 0))
  (global $nuc_27_16 (mut i32) (i32.const 0))
  (global $nuc_28_0 (mut i32) (i32.const 0))
  (global $nuc_28_1 (mut i32) (i32.const 0))
  (global $nuc_28_2 (mut i32) (i32.const 0))
  (global $nuc_28_3 (mut i32) (i32.const 0))
  (global $nuc_28_4 (mut i32) (i32.const 0))
  (global $nuc_28_5 (mut i32) (i32.const 0))
  (global $nuc_28_6 (mut i32) (i32.const 0))
  (global $nuc_28_7 (mut i32) (i32.const 0))
  (global $nuc_28_8 (mut i32) (i32.const 0))
  (global $nuc_28_9 (mut i32) (i32.const 0))
  (global $nuc_28_10 (mut i32) (i32.const 0))
  (global $nuc_28_11 (mut i32) (i32.const 0))
  (global $nuc_28_12 (mut i32) (i32.const 0))
  (global $nuc_28_13 (mut i32) (i32.const 0))
  (global $nuc_28_14 (mut i32) (i32.const 0))
  (global $nuc_28_15 (mut i32) (i32.const 0))
  (global $nuc_28_16 (mut i32) (i32.const 0))
  (global $nuc_29_0 (mut i32) (i32.const 0))
  (global $nuc_29_1 (mut i32) (i32.const 0))
  (global $nuc_29_2 (mut i32) (i32.const 0))
  (global $nuc_29_3 (mut i32) (i32.const 0))
  (global $nuc_29_4 (mut i32) (i32.const 0))
  (global $nuc_29_5 (mut i32) (i32.const 0))
  (global $nuc_29_6 (mut i32) (i32.const 0))
  (global $nuc_29_7 (mut i32) (i32.const 0))
  (global $nuc_29_8 (mut i32) (i32.const 0))
  (global $nuc_29_9 (mut i32) (i32.const 0))
  (global $nuc_29_10 (mut i32) (i32.const 0))
  (global $nuc_29_11 (mut i32) (i32.const 0))
  (global $nuc_29_12 (mut i32) (i32.const 0))
  (global $nuc_29_13 (mut i32) (i32.const 0))
  (global $nuc_29_14 (mut i32) (i32.const 0))
  (global $nuc_29_15 (mut i32) (i32.const 0))
  (global $nuc_29_16 (mut i32) (i32.const 0))
  (global $nuc_30_0 (mut i32) (i32.const 0))
  (global $nuc_30_1 (mut i32) (i32.const 0))
  (global $nuc_30_2 (mut i32) (i32.const 0))
  (global $nuc_30_3 (mut i32) (i32.const 0))
  (global $nuc_30_4 (mut i32) (i32.const 0))
  (global $nuc_30_5 (mut i32) (i32.const 0))
  (global $nuc_30_6 (mut i32) (i32.const 0))
  (global $nuc_30_7 (mut i32) (i32.const 0))
  (global $nuc_30_8 (mut i32) (i32.const 0))
  (global $nuc_30_9 (mut i32) (i32.const 0))
  (global $nuc_30_10 (mut i32) (i32.const 0))
  (global $nuc_30_11 (mut i32) (i32.const 0))
  (global $nuc_30_12 (mut i32) (i32.const 0))
  (global $nuc_30_13 (mut i32) (i32.const 0))
  (global $nuc_30_14 (mut i32) (i32.const 0))
  (global $nuc_30_15 (mut i32) (i32.const 0))
  (global $nuc_30_16 (mut i32) (i32.const 0))
  (global $nuc_31_0 (mut i32) (i32.const 0))
  (global $nuc_31_1 (mut i32) (i32.const 0))
  (global $nuc_31_2 (mut i32) (i32.const 0))
  (global $nuc_31_3 (mut i32) (i32.const 0))
  (global $nuc_31_4 (mut i32) (i32.const 0))
  (global $nuc_31_5 (mut i32) (i32.const 0))
  (global $nuc_31_6 (mut i32) (i32.const 0))
  (global $nuc_31_7 (mut i32) (i32.const 0))
  (global $nuc_31_8 (mut i32) (i32.const 0))
  (global $nuc_31_9 (mut i32) (i32.const 0))
  (global $nuc_31_10 (mut i32) (i32.const 0))
  (global $nuc_31_11 (mut i32) (i32.const 0))
  (global $nuc_31_12 (mut i32) (i32.const 0))
  (global $nuc_31_13 (mut i32) (i32.const 0))
  (global $nuc_31_14 (mut i32) (i32.const 0))
  (global $nuc_31_15 (mut i32) (i32.const 0))
  (global $nuc_31_16 (mut i32) (i32.const 0))
  (global $nuc_32_0 (mut i32) (i32.const 0))
  (global $nuc_32_1 (mut i32) (i32.const 0))
  (global $nuc_32_2 (mut i32) (i32.const 0))
  (global $nuc_32_3 (mut i32) (i32.const 0))
  (global $nuc_32_4 (mut i32) (i32.const 0))
  (global $nuc_32_5 (mut i32) (i32.const 0))
  (global $nuc_32_6 (mut i32) (i32.const 0))
  (global $nuc_32_7 (mut i32) (i32.const 0))
  (global $nuc_32_8 (mut i32) (i32.const 0))
  (global $nuc_32_9 (mut i32) (i32.const 0))
  (global $nuc_32_10 (mut i32) (i32.const 0))
  (global $nuc_32_11 (mut i32) (i32.const 0))
  (global $nuc_32_12 (mut i32) (i32.const 0))
  (global $nuc_32_13 (mut i32) (i32.const 0))
  (global $nuc_32_14 (mut i32) (i32.const 0))
  (global $nuc_32_15 (mut i32) (i32.const 0))
  (global $nuc_32_16 (mut i32) (i32.const 0))
  (global $nuc_33_0 (mut i32) (i32.const 0))
  (global $nuc_33_1 (mut i32) (i32.const 0))
  (global $nuc_33_2 (mut i32) (i32.const 0))
  (global $nuc_33_3 (mut i32) (i32.const 0))
  (global $nuc_33_4 (mut i32) (i32.const 0))
  (global $nuc_33_5 (mut i32) (i32.const 0))
  (global $nuc_33_6 (mut i32) (i32.const 0))
  (global $nuc_33_7 (mut i32) (i32.const 0))
  (global $nuc_33_8 (mut i32) (i32.const 0))
  (global $nuc_33_9 (mut i32) (i32.const 0))
  (global $nuc_33_10 (mut i32) (i32.const 0))
  (global $nuc_33_11 (mut i32) (i32.const 0))
  (global $nuc_33_12 (mut i32) (i32.const 0))
  (global $nuc_33_13 (mut i32) (i32.const 0))
  (global $nuc_33_14 (mut i32) (i32.const 0))
  (global $nuc_33_15 (mut i32) (i32.const 0))
  (global $nuc_33_16 (mut i32) (i32.const 0))
  (global $nuc_34_0 (mut i32) (i32.const 0))
  (global $nuc_34_1 (mut i32) (i32.const 0))
  (global $nuc_34_2 (mut i32) (i32.const 0))
  (global $nuc_34_3 (mut i32) (i32.const 0))
  (global $nuc_34_4 (mut i32) (i32.const 0))
  (global $nuc_34_5 (mut i32) (i32.const 0))
  (global $nuc_34_6 (mut i32) (i32.const 0))
  (global $nuc_34_7 (mut i32) (i32.const 0))
  (global $nuc_34_8 (mut i32) (i32.const 0))
  (global $nuc_34_9 (mut i32) (i32.const 0))
  (global $nuc_34_10 (mut i32) (i32.const 0))
  (global $nuc_34_11 (mut i32) (i32.const 0))
  (global $nuc_34_12 (mut i32) (i32.const 0))
  (global $nuc_34_13 (mut i32) (i32.const 0))
  (global $nuc_34_14 (mut i32) (i32.const 0))
  (global $nuc_34_15 (mut i32) (i32.const 0))
  (global $nuc_34_16 (mut i32) (i32.const 0))
  (global $nuc_35_0 (mut i32) (i32.const 0))
  (global $nuc_35_1 (mut i32) (i32.const 0))
  (global $nuc_35_2 (mut i32) (i32.const 0))
  (global $nuc_35_3 (mut i32) (i32.const 0))
  (global $nuc_35_4 (mut i32) (i32.const 0))
  (global $nuc_35_5 (mut i32) (i32.const 0))
  (global $nuc_35_6 (mut i32) (i32.const 0))
  (global $nuc_35_7 (mut i32) (i32.const 0))
  (global $nuc_35_8 (mut i32) (i32.const 0))
  (global $nuc_35_9 (mut i32) (i32.const 0))
  (global $nuc_35_10 (mut i32) (i32.const 0))
  (global $nuc_35_11 (mut i32) (i32.const 0))
  (global $nuc_35_12 (mut i32) (i32.const 0))
  (global $nuc_35_13 (mut i32) (i32.const 0))
  (global $nuc_35_14 (mut i32) (i32.const 0))
  (global $nuc_35_15 (mut i32) (i32.const 0))
  (global $nuc_35_16 (mut i32) (i32.const 0))
  (global $nuc_36_0 (mut i32) (i32.const 0))
  (global $nuc_36_1 (mut i32) (i32.const 0))
  (global $nuc_36_2 (mut i32) (i32.const 0))
  (global $nuc_36_3 (mut i32) (i32.const 0))
  (global $nuc_36_4 (mut i32) (i32.const 0))
  (global $nuc_36_5 (mut i32) (i32.const 0))
  (global $nuc_36_6 (mut i32) (i32.const 0))
  (global $nuc_36_7 (mut i32) (i32.const 0))
  (global $nuc_36_8 (mut i32) (i32.const 0))
  (global $nuc_36_9 (mut i32) (i32.const 0))
  (global $nuc_36_10 (mut i32) (i32.const 0))
  (global $nuc_36_11 (mut i32) (i32.const 0))
  (global $nuc_36_12 (mut i32) (i32.const 0))
  (global $nuc_36_13 (mut i32) (i32.const 0))
  (global $nuc_36_14 (mut i32) (i32.const 0))
  (global $nuc_36_15 (mut i32) (i32.const 0))
  (global $nuc_36_16 (mut i32) (i32.const 0))
  (global $nuc_37_0 (mut i32) (i32.const 0))
  (global $nuc_37_1 (mut i32) (i32.const 0))
  (global $nuc_37_2 (mut i32) (i32.const 0))
  (global $nuc_37_3 (mut i32) (i32.const 0))
  (global $nuc_37_4 (mut i32) (i32.const 0))
  (global $nuc_37_5 (mut i32) (i32.const 0))
  (global $nuc_37_6 (mut i32) (i32.const 0))
  (global $nuc_37_7 (mut i32) (i32.const 0))
  (global $nuc_37_8 (mut i32) (i32.const 0))
  (global $nuc_37_9 (mut i32) (i32.const 0))
  (global $nuc_37_10 (mut i32) (i32.const 0))
  (global $nuc_37_11 (mut i32) (i32.const 0))
  (global $nuc_37_12 (mut i32) (i32.const 0))
  (global $nuc_37_13 (mut i32) (i32.const 0))
  (global $nuc_37_14 (mut i32) (i32.const 0))
  (global $nuc_37_15 (mut i32) (i32.const 0))
  (global $nuc_37_16 (mut i32) (i32.const 0))
  (global $nuc_38_0 (mut i32) (i32.const 0))
  (global $nuc_38_1 (mut i32) (i32.const 0))
  (global $nuc_38_2 (mut i32) (i32.const 0))
  (global $nuc_38_3 (mut i32) (i32.const 0))
  (global $nuc_38_4 (mut i32) (i32.const 0))
  (global $nuc_38_5 (mut i32) (i32.const 0))
  (global $nuc_38_6 (mut i32) (i32.const 0))
  (global $nuc_38_7 (mut i32) (i32.const 0))
  (global $nuc_38_8 (mut i32) (i32.const 0))
  (global $nuc_38_9 (mut i32) (i32.const 0))
  (global $nuc_38_10 (mut i32) (i32.const 0))
  (global $nuc_38_11 (mut i32) (i32.const 0))
  (global $nuc_38_12 (mut i32) (i32.const 0))
  (global $nuc_38_13 (mut i32) (i32.const 0))
  (global $nuc_38_14 (mut i32) (i32.const 0))
  (global $nuc_38_15 (mut i32) (i32.const 0))
  (global $nuc_38_16 (mut i32) (i32.const 0))
  (global $nuc_39_0 (mut i32) (i32.const 0))
  (global $nuc_39_1 (mut i32) (i32.const 0))
  (global $nuc_39_2 (mut i32) (i32.const 0))
  (global $nuc_39_3 (mut i32) (i32.const 0))
  (global $nuc_39_4 (mut i32) (i32.const 0))
  (global $nuc_39_5 (mut i32) (i32.const 0))
  (global $nuc_39_6 (mut i32) (i32.const 0))
  (global $nuc_39_7 (mut i32) (i32.const 0))
  (global $nuc_39_8 (mut i32) (i32.const 0))
  (global $nuc_39_9 (mut i32) (i32.const 0))
  (global $nuc_39_10 (mut i32) (i32.const 0))
  (global $nuc_39_11 (mut i32) (i32.const 0))
  (global $nuc_39_12 (mut i32) (i32.const 0))
  (global $nuc_39_13 (mut i32) (i32.const 0))
  (global $nuc_39_14 (mut i32) (i32.const 0))
  (global $nuc_39_15 (mut i32) (i32.const 0))
  (global $nuc_39_16 (mut i32) (i32.const 0))
  (global $nuc_40_0 (mut i32) (i32.const 0))
  (global $nuc_40_1 (mut i32) (i32.const 0))
  (global $nuc_40_2 (mut i32) (i32.const 0))
  (global $nuc_40_3 (mut i32) (i32.const 0))
  (global $nuc_40_4 (mut i32) (i32.const 0))
  (global $nuc_40_5 (mut i32) (i32.const 0))
  (global $nuc_40_6 (mut i32) (i32.const 0))
  (global $nuc_40_7 (mut i32) (i32.const 0))
  (global $nuc_40_8 (mut i32) (i32.const 0))
  (global $nuc_40_9 (mut i32) (i32.const 0))
  (global $nuc_40_10 (mut i32) (i32.const 0))
  (global $nuc_40_11 (mut i32) (i32.const 0))
  (global $nuc_40_12 (mut i32) (i32.const 0))
  (global $nuc_40_13 (mut i32) (i32.const 0))
  (global $nuc_40_14 (mut i32) (i32.const 0))
  (global $nuc_40_15 (mut i32) (i32.const 0))
  (global $nuc_40_16 (mut i32) (i32.const 0))
  (global $nuc_41_0 (mut i32) (i32.const 0))
  (global $nuc_41_1 (mut i32) (i32.const 0))
  (global $nuc_41_2 (mut i32) (i32.const 0))
  (global $nuc_41_3 (mut i32) (i32.const 0))
  (global $nuc_41_4 (mut i32) (i32.const 0))
  (global $nuc_41_5 (mut i32) (i32.const 0))
  (global $nuc_41_6 (mut i32) (i32.const 0))
  (global $nuc_41_7 (mut i32) (i32.const 0))
  (global $nuc_41_8 (mut i32) (i32.const 0))
  (global $nuc_41_9 (mut i32) (i32.const 0))
  (global $nuc_41_10 (mut i32) (i32.const 0))
  (global $nuc_41_11 (mut i32) (i32.const 0))
  (global $nuc_41_12 (mut i32) (i32.const 0))
  (global $nuc_41_13 (mut i32) (i32.const 0))
  (global $nuc_41_14 (mut i32) (i32.const 0))
  (global $nuc_41_15 (mut i32) (i32.const 0))
  (global $nuc_41_16 (mut i32) (i32.const 0))
  (global $nuc_42_0 (mut i32) (i32.const 0))
  (global $nuc_42_1 (mut i32) (i32.const 0))
  (global $nuc_42_2 (mut i32) (i32.const 0))
  (global $nuc_42_3 (mut i32) (i32.const 0))
  (global $nuc_42_4 (mut i32) (i32.const 0))
  (global $nuc_42_5 (mut i32) (i32.const 0))
  (global $nuc_42_6 (mut i32) (i32.const 0))
  (global $nuc_42_7 (mut i32) (i32.const 0))
  (global $nuc_42_8 (mut i32) (i32.const 0))
  (global $nuc_42_9 (mut i32) (i32.const 0))
  (global $nuc_42_10 (mut i32) (i32.const 0))
  (global $nuc_42_11 (mut i32) (i32.const 0))
  (global $nuc_42_12 (mut i32) (i32.const 0))
  (global $nuc_42_13 (mut i32) (i32.const 0))
  (global $nuc_42_14 (mut i32) (i32.const 0))
  (global $nuc_42_15 (mut i32) (i32.const 0))
  (global $nuc_42_16 (mut i32) (i32.const 0))
  (global $nuc_43_0 (mut i32) (i32.const 0))
  (global $nuc_43_1 (mut i32) (i32.const 0))
  (global $nuc_43_2 (mut i32) (i32.const 0))
  (global $nuc_43_3 (mut i32) (i32.const 0))
  (global $nuc_43_4 (mut i32) (i32.const 0))
  (global $nuc_43_5 (mut i32) (i32.const 0))
  (global $nuc_43_6 (mut i32) (i32.const 0))
  (global $nuc_43_7 (mut i32) (i32.const 0))
  (global $nuc_43_8 (mut i32) (i32.const 0))
  (global $nuc_43_9 (mut i32) (i32.const 0))
  (global $nuc_43_10 (mut i32) (i32.const 0))
  (global $nuc_43_11 (mut i32) (i32.const 0))
  (global $nuc_43_12 (mut i32) (i32.const 0))
  (global $nuc_43_13 (mut i32) (i32.const 0))
  (global $nuc_43_14 (mut i32) (i32.const 0))
  (global $nuc_43_15 (mut i32) (i32.const 0))
  (global $nuc_43_16 (mut i32) (i32.const 0))
  (global $nuc_44_0 (mut i32) (i32.const 0))
  (global $nuc_44_1 (mut i32) (i32.const 0))
  (global $nuc_44_2 (mut i32) (i32.const 0))
  (global $nuc_44_3 (mut i32) (i32.const 0))
  (global $nuc_44_4 (mut i32) (i32.const 0))
  (global $nuc_44_5 (mut i32) (i32.const 0))
  (global $nuc_44_6 (mut i32) (i32.const 0))
  (global $nuc_44_7 (mut i32) (i32.const 0))
  (global $nuc_44_8 (mut i32) (i32.const 0))
  (global $nuc_44_9 (mut i32) (i32.const 0))
  (global $nuc_44_10 (mut i32) (i32.const 0))
  (global $nuc_44_11 (mut i32) (i32.const 0))
  (global $nuc_44_12 (mut i32) (i32.const 0))
  (global $nuc_44_13 (mut i32) (i32.const 0))
  (global $nuc_44_14 (mut i32) (i32.const 0))
  (global $nuc_44_15 (mut i32) (i32.const 0))
  (global $nuc_44_16 (mut i32) (i32.const 0))
  (global $nuc_45_0 (mut i32) (i32.const 0))
  (global $nuc_45_1 (mut i32) (i32.const 0))
  (global $nuc_45_2 (mut i32) (i32.const 0))
  (global $nuc_45_3 (mut i32) (i32.const 0))
  (global $nuc_45_4 (mut i32) (i32.const 0))
  (global $nuc_45_5 (mut i32) (i32.const 0))
  (global $nuc_45_6 (mut i32) (i32.const 0))
  (global $nuc_45_7 (mut i32) (i32.const 0))
  (global $nuc_45_8 (mut i32) (i32.const 0))
  (global $nuc_45_9 (mut i32) (i32.const 0))
  (global $nuc_45_10 (mut i32) (i32.const 0))
  (global $nuc_45_11 (mut i32) (i32.const 0))
  (global $nuc_45_12 (mut i32) (i32.const 0))
  (global $nuc_45_13 (mut i32) (i32.const 0))
  (global $nuc_45_14 (mut i32) (i32.const 0))
  (global $nuc_45_15 (mut i32) (i32.const 0))
  (global $nuc_45_16 (mut i32) (i32.const 0))
  (global $nuc_46_0 (mut i32) (i32.const 0))
  (global $nuc_46_1 (mut i32) (i32.const 0))
  (global $nuc_46_2 (mut i32) (i32.const 0))
  (global $nuc_46_3 (mut i32) (i32.const 0))
  (global $nuc_46_4 (mut i32) (i32.const 0))
  (global $nuc_46_5 (mut i32) (i32.const 0))
  (global $nuc_46_6 (mut i32) (i32.const 0))
  (global $nuc_46_7 (mut i32) (i32.const 0))
  (global $nuc_46_8 (mut i32) (i32.const 0))
  (global $nuc_46_9 (mut i32) (i32.const 0))
  (global $nuc_46_10 (mut i32) (i32.const 0))
  (global $nuc_46_11 (mut i32) (i32.const 0))
  (global $nuc_46_12 (mut i32) (i32.const 0))
  (global $nuc_46_13 (mut i32) (i32.const 0))
  (global $nuc_46_14 (mut i32) (i32.const 0))
  (global $nuc_46_15 (mut i32) (i32.const 0))
  (global $nuc_46_16 (mut i32) (i32.const 0))
  (global $nuc_47_0 (mut i32) (i32.const 0))
  (global $nuc_47_1 (mut i32) (i32.const 0))
  (global $nuc_47_2 (mut i32) (i32.const 0))
  (global $nuc_47_3 (mut i32) (i32.const 0))
  (global $nuc_47_4 (mut i32) (i32.const 0))
  (global $nuc_47_5 (mut i32) (i32.const 0))
  (global $nuc_47_6 (mut i32) (i32.const 0))
  (global $nuc_47_7 (mut i32) (i32.const 0))
  (global $nuc_47_8 (mut i32) (i32.const 0))
  (global $nuc_47_9 (mut i32) (i32.const 0))
  (global $nuc_47_10 (mut i32) (i32.const 0))
  (global $nuc_47_11 (mut i32) (i32.const 0))
  (global $nuc_47_12 (mut i32) (i32.const 0))
  (global $nuc_47_13 (mut i32) (i32.const 0))
  (global $nuc_47_14 (mut i32) (i32.const 0))
  (global $nuc_47_15 (mut i32) (i32.const 0))
  (global $nuc_47_16 (mut i32) (i32.const 0))
  (global $nuc_48_0 (mut i32) (i32.const 0))
  (global $nuc_48_1 (mut i32) (i32.const 0))
  (global $nuc_48_2 (mut i32) (i32.const 0))
  (global $nuc_48_3 (mut i32) (i32.const 0))
  (global $nuc_48_4 (mut i32) (i32.const 0))
  (global $nuc_48_5 (mut i32) (i32.const 0))
  (global $nuc_48_6 (mut i32) (i32.const 0))
  (global $nuc_48_7 (mut i32) (i32.const 0))
  (global $nuc_48_8 (mut i32) (i32.const 0))
  (global $nuc_48_9 (mut i32) (i32.const 0))
  (global $nuc_48_10 (mut i32) (i32.const 0))
  (global $nuc_48_11 (mut i32) (i32.const 0))
  (global $nuc_48_12 (mut i32) (i32.const 0))
  (global $nuc_48_13 (mut i32) (i32.const 0))
  (global $nuc_48_14 (mut i32) (i32.const 0))
  (global $nuc_48_15 (mut i32) (i32.const 0))
  (global $nuc_48_16 (mut i32) (i32.const 0))
  (global $nuc_49_0 (mut i32) (i32.const 0))
  (global $nuc_49_1 (mut i32) (i32.const 0))
  (global $nuc_49_2 (mut i32) (i32.const 0))
  (global $nuc_49_3 (mut i32) (i32.const 0))
  (global $nuc_49_4 (mut i32) (i32.const 0))
  (global $nuc_49_5 (mut i32) (i32.const 0))
  (global $nuc_49_6 (mut i32) (i32.const 0))
  (global $nuc_49_7 (mut i32) (i32.const 0))
  (global $nuc_49_8 (mut i32) (i32.const 0))
  (global $nuc_49_9 (mut i32) (i32.const 0))
  (global $nuc_49_10 (mut i32) (i32.const 0))
  (global $nuc_49_11 (mut i32) (i32.const 0))
  (global $nuc_49_12 (mut i32) (i32.const 0))
  (global $nuc_49_13 (mut i32) (i32.const 0))
  (global $nuc_49_14 (mut i32) (i32.const 0))
  (global $nuc_49_15 (mut i32) (i32.const 0))
  (global $nuc_49_16 (mut i32) (i32.const 0))
  (global $nuc_50_0 (mut i32) (i32.const 0))
  (global $nuc_50_1 (mut i32) (i32.const 0))
  (global $nuc_50_2 (mut i32) (i32.const 0))
  (global $nuc_50_3 (mut i32) (i32.const 0))
  (global $nuc_50_4 (mut i32) (i32.const 0))
  (global $nuc_50_5 (mut i32) (i32.const 0))
  (global $nuc_50_6 (mut i32) (i32.const 0))
  (global $nuc_50_7 (mut i32) (i32.const 0))
  (global $nuc_50_8 (mut i32) (i32.const 0))
  (global $nuc_50_9 (mut i32) (i32.const 0))
  (global $nuc_50_10 (mut i32) (i32.const 0))
  (global $nuc_50_11 (mut i32) (i32.const 0))
  (global $nuc_50_12 (mut i32) (i32.const 0))
  (global $nuc_50_13 (mut i32) (i32.const 0))
  (global $nuc_50_14 (mut i32) (i32.const 0))
  (global $nuc_50_15 (mut i32) (i32.const 0))
  (global $nuc_50_16 (mut i32) (i32.const 0))
  (global $nuc_51_0 (mut i32) (i32.const 0))
  (global $nuc_51_1 (mut i32) (i32.const 0))
  (global $nuc_51_2 (mut i32) (i32.const 0))
  (global $nuc_51_3 (mut i32) (i32.const 0))
  (global $nuc_51_4 (mut i32) (i32.const 0))
  (global $nuc_51_5 (mut i32) (i32.const 0))
  (global $nuc_51_6 (mut i32) (i32.const 0))
  (global $nuc_51_7 (mut i32) (i32.const 0))
  (global $nuc_51_8 (mut i32) (i32.const 0))
  (global $nuc_51_9 (mut i32) (i32.const 0))
  (global $nuc_51_10 (mut i32) (i32.const 0))
  (global $nuc_51_11 (mut i32) (i32.const 0))
  (global $nuc_51_12 (mut i32) (i32.const 0))
  (global $nuc_51_13 (mut i32) (i32.const 0))
  (global $nuc_51_14 (mut i32) (i32.const 0))
  (global $nuc_51_15 (mut i32) (i32.const 0))
  (global $nuc_51_16 (mut i32) (i32.const 0))
  (global $nuc_52_0 (mut i32) (i32.const 0))
  (global $nuc_52_1 (mut i32) (i32.const 0))
  (global $nuc_52_2 (mut i32) (i32.const 0))
  (global $nuc_52_3 (mut i32) (i32.const 0))
  (global $nuc_52_4 (mut i32) (i32.const 0))
  (global $nuc_52_5 (mut i32) (i32.const 0))
  (global $nuc_52_6 (mut i32) (i32.const 0))
  (global $nuc_52_7 (mut i32) (i32.const 0))
  (global $nuc_52_8 (mut i32) (i32.const 0))
  (global $nuc_52_9 (mut i32) (i32.const 0))
  (global $nuc_52_10 (mut i32) (i32.const 0))
  (global $nuc_52_11 (mut i32) (i32.const 0))
  (global $nuc_52_12 (mut i32) (i32.const 0))
  (global $nuc_52_13 (mut i32) (i32.const 0))
  (global $nuc_52_14 (mut i32) (i32.const 0))
  (global $nuc_52_15 (mut i32) (i32.const 0))
  (global $nuc_52_16 (mut i32) (i32.const 0))
  (global $nuc_53_0 (mut i32) (i32.const 0))
  (global $nuc_53_1 (mut i32) (i32.const 0))
  (global $nuc_53_2 (mut i32) (i32.const 0))
  (global $nuc_53_3 (mut i32) (i32.const 0))
  (global $nuc_53_4 (mut i32) (i32.const 0))
  (global $nuc_53_5 (mut i32) (i32.const 0))
  (global $nuc_53_6 (mut i32) (i32.const 0))
  (global $nuc_53_7 (mut i32) (i32.const 0))
  (global $nuc_53_8 (mut i32) (i32.const 0))
  (global $nuc_53_9 (mut i32) (i32.const 0))
  (global $nuc_53_10 (mut i32) (i32.const 0))
  (global $nuc_53_11 (mut i32) (i32.const 0))
  (global $nuc_53_12 (mut i32) (i32.const 0))
  (global $nuc_53_13 (mut i32) (i32.const 0))
  (global $nuc_53_14 (mut i32) (i32.const 0))
  (global $nuc_53_15 (mut i32) (i32.const 0))
  (global $nuc_53_16 (mut i32) (i32.const 0))
  (global $nuc_54_0 (mut i32) (i32.const 0))
  (global $nuc_54_1 (mut i32) (i32.const 0))
  (global $nuc_54_2 (mut i32) (i32.const 0))
  (global $nuc_54_3 (mut i32) (i32.const 0))
  (global $nuc_54_4 (mut i32) (i32.const 0))
  (global $nuc_54_5 (mut i32) (i32.const 0))
  (global $nuc_54_6 (mut i32) (i32.const 0))
  (global $nuc_54_7 (mut i32) (i32.const 0))
  (global $nuc_54_8 (mut i32) (i32.const 0))
  (global $nuc_54_9 (mut i32) (i32.const 0))
  (global $nuc_54_10 (mut i32) (i32.const 0))
  (global $nuc_54_11 (mut i32) (i32.const 0))
  (global $nuc_54_12 (mut i32) (i32.const 0))
  (global $nuc_54_13 (mut i32) (i32.const 0))
  (global $nuc_54_14 (mut i32) (i32.const 0))
  (global $nuc_54_15 (mut i32) (i32.const 0))
  (global $nuc_54_16 (mut i32) (i32.const 0))
  (global $nuc_55_0 (mut i32) (i32.const 0))
  (global $nuc_55_1 (mut i32) (i32.const 0))
  (global $nuc_55_2 (mut i32) (i32.const 0))
  (global $nuc_55_3 (mut i32) (i32.const 0))
  (global $nuc_55_4 (mut i32) (i32.const 0))
  (global $nuc_55_5 (mut i32) (i32.const 0))
  (global $nuc_55_6 (mut i32) (i32.const 0))
  (global $nuc_55_7 (mut i32) (i32.const 0))
  (global $nuc_55_8 (mut i32) (i32.const 0))
  (global $nuc_55_9 (mut i32) (i32.const 0))
  (global $nuc_55_10 (mut i32) (i32.const 0))
  (global $nuc_55_11 (mut i32) (i32.const 0))
  (global $nuc_55_12 (mut i32) (i32.const 0))
  (global $nuc_55_13 (mut i32) (i32.const 0))
  (global $nuc_55_14 (mut i32) (i32.const 0))
  (global $nuc_55_15 (mut i32) (i32.const 0))
  (global $nuc_55_16 (mut i32) (i32.const 0))
  (global $nuc_56_0 (mut i32) (i32.const 0))
  (global $nuc_56_1 (mut i32) (i32.const 0))
  (global $nuc_56_2 (mut i32) (i32.const 0))
  (global $nuc_56_3 (mut i32) (i32.const 0))
  (global $nuc_56_4 (mut i32) (i32.const 0))
  (global $nuc_56_5 (mut i32) (i32.const 0))
  (global $nuc_56_6 (mut i32) (i32.const 0))
  (global $nuc_56_7 (mut i32) (i32.const 0))
  (global $nuc_56_8 (mut i32) (i32.const 0))
  (global $nuc_56_9 (mut i32) (i32.const 0))
  (global $nuc_56_10 (mut i32) (i32.const 0))
  (global $nuc_56_11 (mut i32) (i32.const 0))
  (global $nuc_56_12 (mut i32) (i32.const 0))
  (global $nuc_56_13 (mut i32) (i32.const 0))
  (global $nuc_56_14 (mut i32) (i32.const 0))
  (global $nuc_56_15 (mut i32) (i32.const 0))
  (global $nuc_56_16 (mut i32) (i32.const 0))
  (global $nuc_57_0 (mut i32) (i32.const 0))
  (global $nuc_57_1 (mut i32) (i32.const 0))
  (global $nuc_57_2 (mut i32) (i32.const 0))
  (global $nuc_57_3 (mut i32) (i32.const 0))
  (global $nuc_57_4 (mut i32) (i32.const 0))
  (global $nuc_57_5 (mut i32) (i32.const 0))
  (global $nuc_57_6 (mut i32) (i32.const 0))
  (global $nuc_57_7 (mut i32) (i32.const 0))
  (global $nuc_57_8 (mut i32) (i32.const 0))
  (global $nuc_57_9 (mut i32) (i32.const 0))
  (global $nuc_57_10 (mut i32) (i32.const 0))
  (global $nuc_57_11 (mut i32) (i32.const 0))
  (global $nuc_57_12 (mut i32) (i32.const 0))
  (global $nuc_57_13 (mut i32) (i32.const 0))
  (global $nuc_57_14 (mut i32) (i32.const 0))
  (global $nuc_57_15 (mut i32) (i32.const 0))
  (global $nuc_57_16 (mut i32) (i32.const 0))
  (global $nuc_58_0 (mut i32) (i32.const 0))
  (global $nuc_58_1 (mut i32) (i32.const 0))
  (global $nuc_58_2 (mut i32) (i32.const 0))
  (global $nuc_58_3 (mut i32) (i32.const 0))
  (global $nuc_58_4 (mut i32) (i32.const 0))
  (global $nuc_58_5 (mut i32) (i32.const 0))
  (global $nuc_58_6 (mut i32) (i32.const 0))
  (global $nuc_58_7 (mut i32) (i32.const 0))
  (global $nuc_58_8 (mut i32) (i32.const 0))
  (global $nuc_58_9 (mut i32) (i32.const 0))
  (global $nuc_58_10 (mut i32) (i32.const 0))
  (global $nuc_58_11 (mut i32) (i32.const 0))
  (global $nuc_58_12 (mut i32) (i32.const 0))
  (global $nuc_58_13 (mut i32) (i32.const 0))
  (global $nuc_58_14 (mut i32) (i32.const 0))
  (global $nuc_58_15 (mut i32) (i32.const 0))
  (global $nuc_58_16 (mut i32) (i32.const 0))
  (global $nuc_59_0 (mut i32) (i32.const 0))
  (global $nuc_59_1 (mut i32) (i32.const 0))
  (global $nuc_59_2 (mut i32) (i32.const 0))
  (global $nuc_59_3 (mut i32) (i32.const 0))
  (global $nuc_59_4 (mut i32) (i32.const 0))
  (global $nuc_59_5 (mut i32) (i32.const 0))
  (global $nuc_59_6 (mut i32) (i32.const 0))
  (global $nuc_59_7 (mut i32) (i32.const 0))
  (global $nuc_59_8 (mut i32) (i32.const 0))
  (global $nuc_59_9 (mut i32) (i32.const 0))
  (global $nuc_59_10 (mut i32) (i32.const 0))
  (global $nuc_59_11 (mut i32) (i32.const 0))
  (global $nuc_59_12 (mut i32) (i32.const 0))
  (global $nuc_59_13 (mut i32) (i32.const 0))
  (global $nuc_59_14 (mut i32) (i32.const 0))
  (global $nuc_59_15 (mut i32) (i32.const 0))
  (global $nuc_59_16 (mut i32) (i32.const 0))
  (global $nuc_60_0 (mut i32) (i32.const 0))
  (global $nuc_60_1 (mut i32) (i32.const 0))
  (global $nuc_60_2 (mut i32) (i32.const 0))
  (global $nuc_60_3 (mut i32) (i32.const 0))
  (global $nuc_60_4 (mut i32) (i32.const 0))
  (global $nuc_60_5 (mut i32) (i32.const 0))
  (global $nuc_60_6 (mut i32) (i32.const 0))
  (global $nuc_60_7 (mut i32) (i32.const 0))
  (global $nuc_60_8 (mut i32) (i32.const 0))
  (global $nuc_60_9 (mut i32) (i32.const 0))
  (global $nuc_60_10 (mut i32) (i32.const 0))
  (global $nuc_60_11 (mut i32) (i32.const 0))
  (global $nuc_60_12 (mut i32) (i32.const 0))
  (global $nuc_60_13 (mut i32) (i32.const 0))
  (global $nuc_60_14 (mut i32) (i32.const 0))
  (global $nuc_60_15 (mut i32) (i32.const 0))
  (global $nuc_60_16 (mut i32) (i32.const 0))
  (global $nuc_61_0 (mut i32) (i32.const 0))
  (global $nuc_61_1 (mut i32) (i32.const 0))
  (global $nuc_61_2 (mut i32) (i32.const 0))
  (global $nuc_61_3 (mut i32) (i32.const 0))
  (global $nuc_61_4 (mut i32) (i32.const 0))
  (global $nuc_61_5 (mut i32) (i32.const 0))
  (global $nuc_61_6 (mut i32) (i32.const 0))
  (global $nuc_61_7 (mut i32) (i32.const 0))
  (global $nuc_61_8 (mut i32) (i32.const 0))
  (global $nuc_61_9 (mut i32) (i32.const 0))
  (global $nuc_61_10 (mut i32) (i32.const 0))
  (global $nuc_61_11 (mut i32) (i32.const 0))
  (global $nuc_61_12 (mut i32) (i32.const 0))
  (global $nuc_61_13 (mut i32) (i32.const 0))
  (global $nuc_61_14 (mut i32) (i32.const 0))
  (global $nuc_61_15 (mut i32) (i32.const 0))
  (global $nuc_61_16 (mut i32) (i32.const 0))
  (global $nuc_62_0 (mut i32) (i32.const 0))
  (global $nuc_62_1 (mut i32) (i32.const 0))
  (global $nuc_62_2 (mut i32) (i32.const 0))
  (global $nuc_62_3 (mut i32) (i32.const 0))
  (global $nuc_62_4 (mut i32) (i32.const 0))
  (global $nuc_62_5 (mut i32) (i32.const 0))
  (global $nuc_62_6 (mut i32) (i32.const 0))
  (global $nuc_62_7 (mut i32) (i32.const 0))
  (global $nuc_62_8 (mut i32) (i32.const 0))
  (global $nuc_62_9 (mut i32) (i32.const 0))
  (global $nuc_62_10 (mut i32) (i32.const 0))
  (global $nuc_62_11 (mut i32) (i32.const 0))
  (global $nuc_62_12 (mut i32) (i32.const 0))
  (global $nuc_62_13 (mut i32) (i32.const 0))
  (global $nuc_62_14 (mut i32) (i32.const 0))
  (global $nuc_62_15 (mut i32) (i32.const 0))
  (global $nuc_62_16 (mut i32) (i32.const 0))
  (global $nuc_63_0 (mut i32) (i32.const 0))
  (global $nuc_63_1 (mut i32) (i32.const 0))
  (global $nuc_63_2 (mut i32) (i32.const 0))
  (global $nuc_63_3 (mut i32) (i32.const 0))
  (global $nuc_63_4 (mut i32) (i32.const 0))
  (global $nuc_63_5 (mut i32) (i32.const 0))
  (global $nuc_63_6 (mut i32) (i32.const 0))
  (global $nuc_63_7 (mut i32) (i32.const 0))
  (global $nuc_63_8 (mut i32) (i32.const 0))
  (global $nuc_63_9 (mut i32) (i32.const 0))
  (global $nuc_63_10 (mut i32) (i32.const 0))
  (global $nuc_63_11 (mut i32) (i32.const 0))
  (global $nuc_63_12 (mut i32) (i32.const 0))
  (global $nuc_63_13 (mut i32) (i32.const 0))
  (global $nuc_63_14 (mut i32) (i32.const 0))
  (global $nuc_63_15 (mut i32) (i32.const 0))
  (global $nuc_63_16 (mut i32) (i32.const 0))

  ;; Selected-message extension 1: bounded per-instance diagnostic globals.
  ;; No guest storage, return trampoline, callback substitution or queue mutation.
  (global $nsm_mode (mut i32) (i32.const 0))
  (global $nsm_hwnd (mut i32) (i32.const 0))
  (global $nsm_message (mut i32) (i32.const 0))
  (global $nsm_omitted (mut i32) (i32.const 0))
  (global $nsm_uncaptured (mut i32) (i32.const 0))
  (global $nsm_failure (mut i32) (i32.const 0))
  (global $nsm_depth (mut i32) (i32.const 0))
  (global $nsm_id (mut i32) (i32.const 0))
  (global $nsm_last_ptr (mut i32) (i32.const 0))
  (global $nsm_last_tid (mut i32) (i32.const 0))
  (global $nsm_last_id (mut i32) (i32.const 0))
  (global $nsm_row_0 (mut i32) (i32.const 0))
  (global $nsm_row_1 (mut i32) (i32.const 0))
  (global $nsm_row_2 (mut i32) (i32.const 0))
  (global $nsm_row_3 (mut i32) (i32.const 0))
  (global $nsm_row_4 (mut i32) (i32.const 0))
  (global $nsm_row_5 (mut i32) (i32.const 0))
  (global $nsm_row_6 (mut i32) (i32.const 0))
  (global $nsm_row_7 (mut i32) (i32.const 0))
  (global $nsm_row_8 (mut i32) (i32.const 0))
  (global $nsm_row_9 (mut i32) (i32.const 0))
  (global $nsm_row_10 (mut i32) (i32.const 0))
  (global $nsm_row_11 (mut i32) (i32.const 0))
  (global $nsm_row_12 (mut i32) (i32.const 0))
  (global $nsm_row_13 (mut i32) (i32.const 0))
  (global $nsm_row_14 (mut i32) (i32.const 0))
  (global $nsm_row_15 (mut i32) (i32.const 0))
  (global $nsm_row_16 (mut i32) (i32.const 0))
  (global $nsm_last_0 (mut i32) (i32.const 0))
  (global $nsm_last_1 (mut i32) (i32.const 0))
  (global $nsm_last_2 (mut i32) (i32.const 0))
  (global $nsm_last_3 (mut i32) (i32.const 0))
  (global $nsm_last_4 (mut i32) (i32.const 0))
  (global $nsm_last_5 (mut i32) (i32.const 0))
  (global $nsm_last_6 (mut i32) (i32.const 0))
  (global $nsm_frame_0_ret (mut i32) (i32.const 0))
  (global $nsm_frame_0_esp (mut i32) (i32.const 0))
  (global $nsm_frame_0_0 (mut i32) (i32.const 0))
  (global $nsm_frame_0_1 (mut i32) (i32.const 0))
  (global $nsm_frame_0_2 (mut i32) (i32.const 0))
  (global $nsm_frame_0_3 (mut i32) (i32.const 0))
  (global $nsm_frame_0_4 (mut i32) (i32.const 0))
  (global $nsm_frame_0_5 (mut i32) (i32.const 0))
  (global $nsm_frame_0_6 (mut i32) (i32.const 0))
  (global $nsm_frame_0_7 (mut i32) (i32.const 0))
  (global $nsm_frame_0_8 (mut i32) (i32.const 0))
  (global $nsm_frame_0_9 (mut i32) (i32.const 0))
  (global $nsm_frame_0_10 (mut i32) (i32.const 0))
  (global $nsm_frame_0_11 (mut i32) (i32.const 0))
  (global $nsm_frame_0_12 (mut i32) (i32.const 0))
  (global $nsm_frame_0_13 (mut i32) (i32.const 0))
  (global $nsm_frame_0_14 (mut i32) (i32.const 0))
  (global $nsm_frame_0_15 (mut i32) (i32.const 0))
  (global $nsm_frame_0_16 (mut i32) (i32.const 0))
  (global $nsm_frame_1_ret (mut i32) (i32.const 0))
  (global $nsm_frame_1_esp (mut i32) (i32.const 0))
  (global $nsm_frame_1_0 (mut i32) (i32.const 0))
  (global $nsm_frame_1_1 (mut i32) (i32.const 0))
  (global $nsm_frame_1_2 (mut i32) (i32.const 0))
  (global $nsm_frame_1_3 (mut i32) (i32.const 0))
  (global $nsm_frame_1_4 (mut i32) (i32.const 0))
  (global $nsm_frame_1_5 (mut i32) (i32.const 0))
  (global $nsm_frame_1_6 (mut i32) (i32.const 0))
  (global $nsm_frame_1_7 (mut i32) (i32.const 0))
  (global $nsm_frame_1_8 (mut i32) (i32.const 0))
  (global $nsm_frame_1_9 (mut i32) (i32.const 0))
  (global $nsm_frame_1_10 (mut i32) (i32.const 0))
  (global $nsm_frame_1_11 (mut i32) (i32.const 0))
  (global $nsm_frame_1_12 (mut i32) (i32.const 0))
  (global $nsm_frame_1_13 (mut i32) (i32.const 0))
  (global $nsm_frame_1_14 (mut i32) (i32.const 0))
  (global $nsm_frame_1_15 (mut i32) (i32.const 0))
  (global $nsm_frame_1_16 (mut i32) (i32.const 0))
  (global $nsm_frame_2_ret (mut i32) (i32.const 0))
  (global $nsm_frame_2_esp (mut i32) (i32.const 0))
  (global $nsm_frame_2_0 (mut i32) (i32.const 0))
  (global $nsm_frame_2_1 (mut i32) (i32.const 0))
  (global $nsm_frame_2_2 (mut i32) (i32.const 0))
  (global $nsm_frame_2_3 (mut i32) (i32.const 0))
  (global $nsm_frame_2_4 (mut i32) (i32.const 0))
  (global $nsm_frame_2_5 (mut i32) (i32.const 0))
  (global $nsm_frame_2_6 (mut i32) (i32.const 0))
  (global $nsm_frame_2_7 (mut i32) (i32.const 0))
  (global $nsm_frame_2_8 (mut i32) (i32.const 0))
  (global $nsm_frame_2_9 (mut i32) (i32.const 0))
  (global $nsm_frame_2_10 (mut i32) (i32.const 0))
  (global $nsm_frame_2_11 (mut i32) (i32.const 0))
  (global $nsm_frame_2_12 (mut i32) (i32.const 0))
  (global $nsm_frame_2_13 (mut i32) (i32.const 0))
  (global $nsm_frame_2_14 (mut i32) (i32.const 0))
  (global $nsm_frame_2_15 (mut i32) (i32.const 0))
  (global $nsm_frame_2_16 (mut i32) (i32.const 0))
  (global $nsm_frame_3_ret (mut i32) (i32.const 0))
  (global $nsm_frame_3_esp (mut i32) (i32.const 0))
  (global $nsm_frame_3_0 (mut i32) (i32.const 0))
  (global $nsm_frame_3_1 (mut i32) (i32.const 0))
  (global $nsm_frame_3_2 (mut i32) (i32.const 0))
  (global $nsm_frame_3_3 (mut i32) (i32.const 0))
  (global $nsm_frame_3_4 (mut i32) (i32.const 0))
  (global $nsm_frame_3_5 (mut i32) (i32.const 0))
  (global $nsm_frame_3_6 (mut i32) (i32.const 0))
  (global $nsm_frame_3_7 (mut i32) (i32.const 0))
  (global $nsm_frame_3_8 (mut i32) (i32.const 0))
  (global $nsm_frame_3_9 (mut i32) (i32.const 0))
  (global $nsm_frame_3_10 (mut i32) (i32.const 0))
  (global $nsm_frame_3_11 (mut i32) (i32.const 0))
  (global $nsm_frame_3_12 (mut i32) (i32.const 0))
  (global $nsm_frame_3_13 (mut i32) (i32.const 0))
  (global $nsm_frame_3_14 (mut i32) (i32.const 0))
  (global $nsm_frame_3_15 (mut i32) (i32.const 0))
  (global $nsm_frame_3_16 (mut i32) (i32.const 0))
  (global $nsm_frame_4_ret (mut i32) (i32.const 0))
  (global $nsm_frame_4_esp (mut i32) (i32.const 0))
  (global $nsm_frame_4_0 (mut i32) (i32.const 0))
  (global $nsm_frame_4_1 (mut i32) (i32.const 0))
  (global $nsm_frame_4_2 (mut i32) (i32.const 0))
  (global $nsm_frame_4_3 (mut i32) (i32.const 0))
  (global $nsm_frame_4_4 (mut i32) (i32.const 0))
  (global $nsm_frame_4_5 (mut i32) (i32.const 0))
  (global $nsm_frame_4_6 (mut i32) (i32.const 0))
  (global $nsm_frame_4_7 (mut i32) (i32.const 0))
  (global $nsm_frame_4_8 (mut i32) (i32.const 0))
  (global $nsm_frame_4_9 (mut i32) (i32.const 0))
  (global $nsm_frame_4_10 (mut i32) (i32.const 0))
  (global $nsm_frame_4_11 (mut i32) (i32.const 0))
  (global $nsm_frame_4_12 (mut i32) (i32.const 0))
  (global $nsm_frame_4_13 (mut i32) (i32.const 0))
  (global $nsm_frame_4_14 (mut i32) (i32.const 0))
  (global $nsm_frame_4_15 (mut i32) (i32.const 0))
  (global $nsm_frame_4_16 (mut i32) (i32.const 0))
  (global $nsm_frame_5_ret (mut i32) (i32.const 0))
  (global $nsm_frame_5_esp (mut i32) (i32.const 0))
  (global $nsm_frame_5_0 (mut i32) (i32.const 0))
  (global $nsm_frame_5_1 (mut i32) (i32.const 0))
  (global $nsm_frame_5_2 (mut i32) (i32.const 0))
  (global $nsm_frame_5_3 (mut i32) (i32.const 0))
  (global $nsm_frame_5_4 (mut i32) (i32.const 0))
  (global $nsm_frame_5_5 (mut i32) (i32.const 0))
  (global $nsm_frame_5_6 (mut i32) (i32.const 0))
  (global $nsm_frame_5_7 (mut i32) (i32.const 0))
  (global $nsm_frame_5_8 (mut i32) (i32.const 0))
  (global $nsm_frame_5_9 (mut i32) (i32.const 0))
  (global $nsm_frame_5_10 (mut i32) (i32.const 0))
  (global $nsm_frame_5_11 (mut i32) (i32.const 0))
  (global $nsm_frame_5_12 (mut i32) (i32.const 0))
  (global $nsm_frame_5_13 (mut i32) (i32.const 0))
  (global $nsm_frame_5_14 (mut i32) (i32.const 0))
  (global $nsm_frame_5_15 (mut i32) (i32.const 0))
  (global $nsm_frame_5_16 (mut i32) (i32.const 0))
  (global $nsm_frame_6_ret (mut i32) (i32.const 0))
  (global $nsm_frame_6_esp (mut i32) (i32.const 0))
  (global $nsm_frame_6_0 (mut i32) (i32.const 0))
  (global $nsm_frame_6_1 (mut i32) (i32.const 0))
  (global $nsm_frame_6_2 (mut i32) (i32.const 0))
  (global $nsm_frame_6_3 (mut i32) (i32.const 0))
  (global $nsm_frame_6_4 (mut i32) (i32.const 0))
  (global $nsm_frame_6_5 (mut i32) (i32.const 0))
  (global $nsm_frame_6_6 (mut i32) (i32.const 0))
  (global $nsm_frame_6_7 (mut i32) (i32.const 0))
  (global $nsm_frame_6_8 (mut i32) (i32.const 0))
  (global $nsm_frame_6_9 (mut i32) (i32.const 0))
  (global $nsm_frame_6_10 (mut i32) (i32.const 0))
  (global $nsm_frame_6_11 (mut i32) (i32.const 0))
  (global $nsm_frame_6_12 (mut i32) (i32.const 0))
  (global $nsm_frame_6_13 (mut i32) (i32.const 0))
  (global $nsm_frame_6_14 (mut i32) (i32.const 0))
  (global $nsm_frame_6_15 (mut i32) (i32.const 0))
  (global $nsm_frame_6_16 (mut i32) (i32.const 0))
  (global $nsm_frame_7_ret (mut i32) (i32.const 0))
  (global $nsm_frame_7_esp (mut i32) (i32.const 0))
  (global $nsm_frame_7_0 (mut i32) (i32.const 0))
  (global $nsm_frame_7_1 (mut i32) (i32.const 0))
  (global $nsm_frame_7_2 (mut i32) (i32.const 0))
  (global $nsm_frame_7_3 (mut i32) (i32.const 0))
  (global $nsm_frame_7_4 (mut i32) (i32.const 0))
  (global $nsm_frame_7_5 (mut i32) (i32.const 0))
  (global $nsm_frame_7_6 (mut i32) (i32.const 0))
  (global $nsm_frame_7_7 (mut i32) (i32.const 0))
  (global $nsm_frame_7_8 (mut i32) (i32.const 0))
  (global $nsm_frame_7_9 (mut i32) (i32.const 0))
  (global $nsm_frame_7_10 (mut i32) (i32.const 0))
  (global $nsm_frame_7_11 (mut i32) (i32.const 0))
  (global $nsm_frame_7_12 (mut i32) (i32.const 0))
  (global $nsm_frame_7_13 (mut i32) (i32.const 0))
  (global $nsm_frame_7_14 (mut i32) (i32.const 0))
  (global $nsm_frame_7_15 (mut i32) (i32.const 0))
  (global $nsm_frame_7_16 (mut i32) (i32.const 0))
  (global $nsm_frame_8_ret (mut i32) (i32.const 0))
  (global $nsm_frame_8_esp (mut i32) (i32.const 0))
  (global $nsm_frame_8_0 (mut i32) (i32.const 0))
  (global $nsm_frame_8_1 (mut i32) (i32.const 0))
  (global $nsm_frame_8_2 (mut i32) (i32.const 0))
  (global $nsm_frame_8_3 (mut i32) (i32.const 0))
  (global $nsm_frame_8_4 (mut i32) (i32.const 0))
  (global $nsm_frame_8_5 (mut i32) (i32.const 0))
  (global $nsm_frame_8_6 (mut i32) (i32.const 0))
  (global $nsm_frame_8_7 (mut i32) (i32.const 0))
  (global $nsm_frame_8_8 (mut i32) (i32.const 0))
  (global $nsm_frame_8_9 (mut i32) (i32.const 0))
  (global $nsm_frame_8_10 (mut i32) (i32.const 0))
  (global $nsm_frame_8_11 (mut i32) (i32.const 0))
  (global $nsm_frame_8_12 (mut i32) (i32.const 0))
  (global $nsm_frame_8_13 (mut i32) (i32.const 0))
  (global $nsm_frame_8_14 (mut i32) (i32.const 0))
  (global $nsm_frame_8_15 (mut i32) (i32.const 0))
  (global $nsm_frame_8_16 (mut i32) (i32.const 0))
  (global $nsm_frame_9_ret (mut i32) (i32.const 0))
  (global $nsm_frame_9_esp (mut i32) (i32.const 0))
  (global $nsm_frame_9_0 (mut i32) (i32.const 0))
  (global $nsm_frame_9_1 (mut i32) (i32.const 0))
  (global $nsm_frame_9_2 (mut i32) (i32.const 0))
  (global $nsm_frame_9_3 (mut i32) (i32.const 0))
  (global $nsm_frame_9_4 (mut i32) (i32.const 0))
  (global $nsm_frame_9_5 (mut i32) (i32.const 0))
  (global $nsm_frame_9_6 (mut i32) (i32.const 0))
  (global $nsm_frame_9_7 (mut i32) (i32.const 0))
  (global $nsm_frame_9_8 (mut i32) (i32.const 0))
  (global $nsm_frame_9_9 (mut i32) (i32.const 0))
  (global $nsm_frame_9_10 (mut i32) (i32.const 0))
  (global $nsm_frame_9_11 (mut i32) (i32.const 0))
  (global $nsm_frame_9_12 (mut i32) (i32.const 0))
  (global $nsm_frame_9_13 (mut i32) (i32.const 0))
  (global $nsm_frame_9_14 (mut i32) (i32.const 0))
  (global $nsm_frame_9_15 (mut i32) (i32.const 0))
  (global $nsm_frame_9_16 (mut i32) (i32.const 0))
  (global $nsm_frame_10_ret (mut i32) (i32.const 0))
  (global $nsm_frame_10_esp (mut i32) (i32.const 0))
  (global $nsm_frame_10_0 (mut i32) (i32.const 0))
  (global $nsm_frame_10_1 (mut i32) (i32.const 0))
  (global $nsm_frame_10_2 (mut i32) (i32.const 0))
  (global $nsm_frame_10_3 (mut i32) (i32.const 0))
  (global $nsm_frame_10_4 (mut i32) (i32.const 0))
  (global $nsm_frame_10_5 (mut i32) (i32.const 0))
  (global $nsm_frame_10_6 (mut i32) (i32.const 0))
  (global $nsm_frame_10_7 (mut i32) (i32.const 0))
  (global $nsm_frame_10_8 (mut i32) (i32.const 0))
  (global $nsm_frame_10_9 (mut i32) (i32.const 0))
  (global $nsm_frame_10_10 (mut i32) (i32.const 0))
  (global $nsm_frame_10_11 (mut i32) (i32.const 0))
  (global $nsm_frame_10_12 (mut i32) (i32.const 0))
  (global $nsm_frame_10_13 (mut i32) (i32.const 0))
  (global $nsm_frame_10_14 (mut i32) (i32.const 0))
  (global $nsm_frame_10_15 (mut i32) (i32.const 0))
  (global $nsm_frame_10_16 (mut i32) (i32.const 0))
  (global $nsm_frame_11_ret (mut i32) (i32.const 0))
  (global $nsm_frame_11_esp (mut i32) (i32.const 0))
  (global $nsm_frame_11_0 (mut i32) (i32.const 0))
  (global $nsm_frame_11_1 (mut i32) (i32.const 0))
  (global $nsm_frame_11_2 (mut i32) (i32.const 0))
  (global $nsm_frame_11_3 (mut i32) (i32.const 0))
  (global $nsm_frame_11_4 (mut i32) (i32.const 0))
  (global $nsm_frame_11_5 (mut i32) (i32.const 0))
  (global $nsm_frame_11_6 (mut i32) (i32.const 0))
  (global $nsm_frame_11_7 (mut i32) (i32.const 0))
  (global $nsm_frame_11_8 (mut i32) (i32.const 0))
  (global $nsm_frame_11_9 (mut i32) (i32.const 0))
  (global $nsm_frame_11_10 (mut i32) (i32.const 0))
  (global $nsm_frame_11_11 (mut i32) (i32.const 0))
  (global $nsm_frame_11_12 (mut i32) (i32.const 0))
  (global $nsm_frame_11_13 (mut i32) (i32.const 0))
  (global $nsm_frame_11_14 (mut i32) (i32.const 0))
  (global $nsm_frame_11_15 (mut i32) (i32.const 0))
  (global $nsm_frame_11_16 (mut i32) (i32.const 0))
  (global $nsm_frame_12_ret (mut i32) (i32.const 0))
  (global $nsm_frame_12_esp (mut i32) (i32.const 0))
  (global $nsm_frame_12_0 (mut i32) (i32.const 0))
  (global $nsm_frame_12_1 (mut i32) (i32.const 0))
  (global $nsm_frame_12_2 (mut i32) (i32.const 0))
  (global $nsm_frame_12_3 (mut i32) (i32.const 0))
  (global $nsm_frame_12_4 (mut i32) (i32.const 0))
  (global $nsm_frame_12_5 (mut i32) (i32.const 0))
  (global $nsm_frame_12_6 (mut i32) (i32.const 0))
  (global $nsm_frame_12_7 (mut i32) (i32.const 0))
  (global $nsm_frame_12_8 (mut i32) (i32.const 0))
  (global $nsm_frame_12_9 (mut i32) (i32.const 0))
  (global $nsm_frame_12_10 (mut i32) (i32.const 0))
  (global $nsm_frame_12_11 (mut i32) (i32.const 0))
  (global $nsm_frame_12_12 (mut i32) (i32.const 0))
  (global $nsm_frame_12_13 (mut i32) (i32.const 0))
  (global $nsm_frame_12_14 (mut i32) (i32.const 0))
  (global $nsm_frame_12_15 (mut i32) (i32.const 0))
  (global $nsm_frame_12_16 (mut i32) (i32.const 0))
  (global $nsm_frame_13_ret (mut i32) (i32.const 0))
  (global $nsm_frame_13_esp (mut i32) (i32.const 0))
  (global $nsm_frame_13_0 (mut i32) (i32.const 0))
  (global $nsm_frame_13_1 (mut i32) (i32.const 0))
  (global $nsm_frame_13_2 (mut i32) (i32.const 0))
  (global $nsm_frame_13_3 (mut i32) (i32.const 0))
  (global $nsm_frame_13_4 (mut i32) (i32.const 0))
  (global $nsm_frame_13_5 (mut i32) (i32.const 0))
  (global $nsm_frame_13_6 (mut i32) (i32.const 0))
  (global $nsm_frame_13_7 (mut i32) (i32.const 0))
  (global $nsm_frame_13_8 (mut i32) (i32.const 0))
  (global $nsm_frame_13_9 (mut i32) (i32.const 0))
  (global $nsm_frame_13_10 (mut i32) (i32.const 0))
  (global $nsm_frame_13_11 (mut i32) (i32.const 0))
  (global $nsm_frame_13_12 (mut i32) (i32.const 0))
  (global $nsm_frame_13_13 (mut i32) (i32.const 0))
  (global $nsm_frame_13_14 (mut i32) (i32.const 0))
  (global $nsm_frame_13_15 (mut i32) (i32.const 0))
  (global $nsm_frame_13_16 (mut i32) (i32.const 0))
  (global $nsm_frame_14_ret (mut i32) (i32.const 0))
  (global $nsm_frame_14_esp (mut i32) (i32.const 0))
  (global $nsm_frame_14_0 (mut i32) (i32.const 0))
  (global $nsm_frame_14_1 (mut i32) (i32.const 0))
  (global $nsm_frame_14_2 (mut i32) (i32.const 0))
  (global $nsm_frame_14_3 (mut i32) (i32.const 0))
  (global $nsm_frame_14_4 (mut i32) (i32.const 0))
  (global $nsm_frame_14_5 (mut i32) (i32.const 0))
  (global $nsm_frame_14_6 (mut i32) (i32.const 0))
  (global $nsm_frame_14_7 (mut i32) (i32.const 0))
  (global $nsm_frame_14_8 (mut i32) (i32.const 0))
  (global $nsm_frame_14_9 (mut i32) (i32.const 0))
  (global $nsm_frame_14_10 (mut i32) (i32.const 0))
  (global $nsm_frame_14_11 (mut i32) (i32.const 0))
  (global $nsm_frame_14_12 (mut i32) (i32.const 0))
  (global $nsm_frame_14_13 (mut i32) (i32.const 0))
  (global $nsm_frame_14_14 (mut i32) (i32.const 0))
  (global $nsm_frame_14_15 (mut i32) (i32.const 0))
  (global $nsm_frame_14_16 (mut i32) (i32.const 0))
  (global $nsm_frame_15_ret (mut i32) (i32.const 0))
  (global $nsm_frame_15_esp (mut i32) (i32.const 0))
  (global $nsm_frame_15_0 (mut i32) (i32.const 0))
  (global $nsm_frame_15_1 (mut i32) (i32.const 0))
  (global $nsm_frame_15_2 (mut i32) (i32.const 0))
  (global $nsm_frame_15_3 (mut i32) (i32.const 0))
  (global $nsm_frame_15_4 (mut i32) (i32.const 0))
  (global $nsm_frame_15_5 (mut i32) (i32.const 0))
  (global $nsm_frame_15_6 (mut i32) (i32.const 0))
  (global $nsm_frame_15_7 (mut i32) (i32.const 0))
  (global $nsm_frame_15_8 (mut i32) (i32.const 0))
  (global $nsm_frame_15_9 (mut i32) (i32.const 0))
  (global $nsm_frame_15_10 (mut i32) (i32.const 0))
  (global $nsm_frame_15_11 (mut i32) (i32.const 0))
  (global $nsm_frame_15_12 (mut i32) (i32.const 0))
  (global $nsm_frame_15_13 (mut i32) (i32.const 0))
  (global $nsm_frame_15_14 (mut i32) (i32.const 0))
  (global $nsm_frame_15_15 (mut i32) (i32.const 0))
  (global $nsm_frame_15_16 (mut i32) (i32.const 0))
  (func (export "native_user_selected_abi") (result i32) (i32.const 1))
  (func (export "native_user_selected_arm") (param $hwnd i32) (param $message i32)
    (global.set $nsm_hwnd (local.get $hwnd)) (global.set $nsm_message (local.get $message))
    (global.set $nsm_mode (i32.const 1)))
  (func (export "native_user_selected_status") (param $f i32) (result i32)
    (if (i32.eq (local.get $f) (i32.const 0)) (then (return (global.get $nsm_omitted))))
    (if (i32.eq (local.get $f) (i32.const 1)) (then (return (global.get $nsm_uncaptured))))
    (if (i32.eq (local.get $f) (i32.const 2)) (then (return (global.get $nsm_failure))))
    (global.get $nsm_depth))
  (func $nsm_fail (param $why i32)
    (global.set $nsm_failure (local.get $why))
    (global.set $nuc_overflow (i32.const 1)) (global.set $nuc_armed (i32.const 0)))
  (func $nsm_omit
    (if (i32.eq (global.get $nsm_omitted) (i32.const 2147483647))
      (then (call $nsm_fail (i32.const 2)))
      (else (global.set $nsm_omitted (i32.add (global.get $nsm_omitted) (i32.const 1))))))
  (func $nsm_missing
    (if (i32.eq (global.get $nsm_uncaptured) (i32.const 2147483647))
      (then (call $nsm_fail (i32.const 2)))
      (else (global.set $nsm_uncaptured (i32.add (global.get $nsm_uncaptured) (i32.const 1))))))
  (func $nsm_active (result i32)
    (i32.and (global.get $nsm_mode) (global.get $nuc_armed)))
  (func $nsm_match (param $h i32) (param $m i32) (result i32)
    (i32.and (i32.eq (local.get $h) (global.get $nsm_hwnd))
             (i32.eq (local.get $m) (global.get $nsm_message))))
  (func $nsm_row (param $event i32) (param $api i32) (param $remove i32)
    (global.set $nsm_row_0 (i32.const 0))
    (global.set $nsm_row_1 (i32.const 0))
    (global.set $nsm_row_2 (i32.const 0))
    (global.set $nsm_row_3 (i32.const 0))
    (global.set $nsm_row_4 (i32.const 0))
    (global.set $nsm_row_5 (i32.const 0))
    (global.set $nsm_row_6 (i32.const 0))
    (global.set $nsm_row_7 (i32.const 0))
    (global.set $nsm_row_8 (i32.const 0))
    (global.set $nsm_row_9 (i32.const 0))
    (global.set $nsm_row_10 (i32.const 0))
    (global.set $nsm_row_11 (i32.const 0))
    (global.set $nsm_row_12 (i32.const 0))
    (global.set $nsm_row_13 (i32.const 0))
    (global.set $nsm_row_14 (i32.const 0))
    (global.set $nsm_row_15 (i32.const 0))
    (global.set $nsm_row_16 (i32.const 0))
    (global.set $nsm_id (i32.add (global.get $nsm_id) (i32.const 1)))
    (if (i32.eqz (global.get $nsm_id)) (then (call $nsm_fail (i32.const 2))))
    (global.set $nsm_row_1 (local.get $event)) (global.set $nsm_row_2 (local.get $api))
    (global.set $nsm_row_3 (global.get $current_thread_id))
    (global.set $nsm_row_4 (global.get $nsm_id))
    (global.set $nsm_row_7 (local.get $remove))
    (global.set $nsm_row_16 (global.get $nsm_depth))
    (if (i32.eq (global.get $nsm_depth) (i32.const 1)) (then
      (global.set $nsm_row_5 (global.get $nsm_frame_0_4))))
    (if (i32.eq (global.get $nsm_depth) (i32.const 2)) (then
      (global.set $nsm_row_5 (global.get $nsm_frame_1_4))))
    (if (i32.eq (global.get $nsm_depth) (i32.const 3)) (then
      (global.set $nsm_row_5 (global.get $nsm_frame_2_4))))
    (if (i32.eq (global.get $nsm_depth) (i32.const 4)) (then
      (global.set $nsm_row_5 (global.get $nsm_frame_3_4))))
    (if (i32.eq (global.get $nsm_depth) (i32.const 5)) (then
      (global.set $nsm_row_5 (global.get $nsm_frame_4_4))))
    (if (i32.eq (global.get $nsm_depth) (i32.const 6)) (then
      (global.set $nsm_row_5 (global.get $nsm_frame_5_4))))
    (if (i32.eq (global.get $nsm_depth) (i32.const 7)) (then
      (global.set $nsm_row_5 (global.get $nsm_frame_6_4))))
    (if (i32.eq (global.get $nsm_depth) (i32.const 8)) (then
      (global.set $nsm_row_5 (global.get $nsm_frame_7_4))))
    (if (i32.eq (global.get $nsm_depth) (i32.const 9)) (then
      (global.set $nsm_row_5 (global.get $nsm_frame_8_4))))
    (if (i32.eq (global.get $nsm_depth) (i32.const 10)) (then
      (global.set $nsm_row_5 (global.get $nsm_frame_9_4))))
    (if (i32.eq (global.get $nsm_depth) (i32.const 11)) (then
      (global.set $nsm_row_5 (global.get $nsm_frame_10_4))))
    (if (i32.eq (global.get $nsm_depth) (i32.const 12)) (then
      (global.set $nsm_row_5 (global.get $nsm_frame_11_4))))
    (if (i32.eq (global.get $nsm_depth) (i32.const 13)) (then
      (global.set $nsm_row_5 (global.get $nsm_frame_12_4))))
    (if (i32.eq (global.get $nsm_depth) (i32.const 14)) (then
      (global.set $nsm_row_5 (global.get $nsm_frame_13_4))))
    (if (i32.eq (global.get $nsm_depth) (i32.const 15)) (then
      (global.set $nsm_row_5 (global.get $nsm_frame_14_4))))
    (if (i32.eq (global.get $nsm_depth) (i32.const 16)) (then
      (global.set $nsm_row_5 (global.get $nsm_frame_15_4))))
  )
  (func $nsm_emit
    (global.set $nsm_row_0 (i32.add (global.get $nuc_sequence) (i32.const 1)))
    (call $native_user_event (global.get $nsm_row_1) (global.get $nsm_row_15)))
  (func $nsm_copy_msg (param $msg i32)
    (global.set $nsm_row_8 (call $gl32 (i32.add (local.get $msg) (i32.const 0))))
    (global.set $nsm_row_9 (call $gl32 (i32.add (local.get $msg) (i32.const 4))))
    (global.set $nsm_row_10 (call $gl32 (i32.add (local.get $msg) (i32.const 8))))
    (global.set $nsm_row_11 (call $gl32 (i32.add (local.get $msg) (i32.const 12))))
    (global.set $nsm_row_12 (call $gl32 (i32.add (local.get $msg) (i32.const 16))))
    (global.set $nsm_row_13 (call $gl32 (i32.add (local.get $msg) (i32.const 20))))
    (global.set $nsm_row_14 (call $gl32 (i32.add (local.get $msg) (i32.const 24))))
  )
  ;; Admit only a completed 32-bit public retrieval, never a requested filter.
  (func $nsm_retrieved (param $msg i32) (param $sp i32) (param $bytes i32) (param $api i32) (param $remove i32)
    (if (i32.eqz (call $nsm_active)) (then (return)))
    (if (i32.or (global.get $code16) (global.get $yield_flag)) (then (call $nsm_missing) (return)))
    (if (i32.ne (i32.load offset=16 (global.get $reg_base)) (i32.add (local.get $sp) (local.get $bytes)))
      (then (call $nsm_missing) (return)))
    (if (i32.le_s (i32.load (global.get $reg_base)) (i32.const 0)) (then (return)))
    (if (i32.eqz (call $nsm_match (call $gl32 (local.get $msg)) (call $gl32 (i32.add (local.get $msg) (i32.const 4)))))
      (then (call $nsm_omit) (return)))
    (call $nsm_row (i32.const 9) (local.get $api) (local.get $remove))
    (call $nsm_copy_msg (local.get $msg))
    (global.set $nsm_row_15 (i32.load (global.get $reg_base)))
    ;; One recent exact returned MSG is retained. A replaced or modified MSG
    ;; never acquires an inferred retrieval owner; it is marked uncaptured.
    (global.set $nsm_last_ptr (local.get $msg))
    (global.set $nsm_last_tid (global.get $current_thread_id))
    (global.set $nsm_last_id (global.get $nsm_row_4))
    (global.set $nsm_last_0 (global.get $nsm_row_8))
    (global.set $nsm_last_1 (global.get $nsm_row_9))
    (global.set $nsm_last_2 (global.get $nsm_row_10))
    (global.set $nsm_last_3 (global.get $nsm_row_11))
    (global.set $nsm_last_4 (global.get $nsm_row_12))
    (global.set $nsm_last_5 (global.get $nsm_row_13))
    (global.set $nsm_last_6 (global.get $nsm_row_14))
    (call $nsm_emit))
  (func $nsm_enter (param $msg i32) (param $h i32) (param $m i32) (param $w i32) (param $l i32)
      (param $ret i32) (param $esp i32) (param $api i32)
    (local $owner i32)
    (if (i32.eqz (call $nsm_active)) (then (return)))
    (if (i32.and (i32.eqz (global.get $nsm_depth)) (i32.eqz (call $nsm_match (local.get $h) (local.get $m))))
      (then (call $nsm_omit) (return)))
    (if (i32.ge_u (global.get $nsm_depth) (i32.const 16)) (then (call $nsm_fail (i32.const 1)) (return)))
    (call $nsm_row (i32.const 10) (local.get $api) (i32.const 0))
    (if (local.get $msg) (then
      (call $nsm_copy_msg (local.get $msg))
      (local.set $owner (i32.and (i32.eq (local.get $msg) (global.get $nsm_last_ptr))
        (i32.eq (global.get $current_thread_id) (global.get $nsm_last_tid))))
      (local.set $owner (i32.and (local.get $owner) (i32.eq (global.get $nsm_row_8) (global.get $nsm_last_0))))
      (local.set $owner (i32.and (local.get $owner) (i32.eq (global.get $nsm_row_9) (global.get $nsm_last_1))))
      (local.set $owner (i32.and (local.get $owner) (i32.eq (global.get $nsm_row_10) (global.get $nsm_last_2))))
      (local.set $owner (i32.and (local.get $owner) (i32.eq (global.get $nsm_row_11) (global.get $nsm_last_3))))
      (local.set $owner (i32.and (local.get $owner) (i32.eq (global.get $nsm_row_12) (global.get $nsm_last_4))))
      (local.set $owner (i32.and (local.get $owner) (i32.eq (global.get $nsm_row_13) (global.get $nsm_last_5))))
      (local.set $owner (i32.and (local.get $owner) (i32.eq (global.get $nsm_row_14) (global.get $nsm_last_6))))
      (if (local.get $owner) (then (global.set $nsm_row_6 (global.get $nsm_last_id)))
        (else (call $nsm_missing))))
      (else
        (global.set $nsm_row_8 (local.get $h)) (global.set $nsm_row_9 (local.get $m))
        (global.set $nsm_row_10 (local.get $w)) (global.set $nsm_row_11 (local.get $l))))
    (if (i32.eq (global.get $nsm_depth) (i32.const 0)) (then
      (global.set $nsm_frame_0_0 (global.get $nsm_row_0))
      (global.set $nsm_frame_0_1 (global.get $nsm_row_1))
      (global.set $nsm_frame_0_2 (global.get $nsm_row_2))
      (global.set $nsm_frame_0_3 (global.get $nsm_row_3))
      (global.set $nsm_frame_0_4 (global.get $nsm_row_4))
      (global.set $nsm_frame_0_5 (global.get $nsm_row_5))
      (global.set $nsm_frame_0_6 (global.get $nsm_row_6))
      (global.set $nsm_frame_0_7 (global.get $nsm_row_7))
      (global.set $nsm_frame_0_8 (global.get $nsm_row_8))
      (global.set $nsm_frame_0_9 (global.get $nsm_row_9))
      (global.set $nsm_frame_0_10 (global.get $nsm_row_10))
      (global.set $nsm_frame_0_11 (global.get $nsm_row_11))
      (global.set $nsm_frame_0_12 (global.get $nsm_row_12))
      (global.set $nsm_frame_0_13 (global.get $nsm_row_13))
      (global.set $nsm_frame_0_14 (global.get $nsm_row_14))
      (global.set $nsm_frame_0_15 (global.get $nsm_row_15))
      (global.set $nsm_frame_0_16 (global.get $nsm_row_16))
      (global.set $nsm_frame_0_ret (local.get $ret))
      (global.set $nsm_frame_0_esp (local.get $esp))))
    (if (i32.eq (global.get $nsm_depth) (i32.const 1)) (then
      (global.set $nsm_frame_1_0 (global.get $nsm_row_0))
      (global.set $nsm_frame_1_1 (global.get $nsm_row_1))
      (global.set $nsm_frame_1_2 (global.get $nsm_row_2))
      (global.set $nsm_frame_1_3 (global.get $nsm_row_3))
      (global.set $nsm_frame_1_4 (global.get $nsm_row_4))
      (global.set $nsm_frame_1_5 (global.get $nsm_row_5))
      (global.set $nsm_frame_1_6 (global.get $nsm_row_6))
      (global.set $nsm_frame_1_7 (global.get $nsm_row_7))
      (global.set $nsm_frame_1_8 (global.get $nsm_row_8))
      (global.set $nsm_frame_1_9 (global.get $nsm_row_9))
      (global.set $nsm_frame_1_10 (global.get $nsm_row_10))
      (global.set $nsm_frame_1_11 (global.get $nsm_row_11))
      (global.set $nsm_frame_1_12 (global.get $nsm_row_12))
      (global.set $nsm_frame_1_13 (global.get $nsm_row_13))
      (global.set $nsm_frame_1_14 (global.get $nsm_row_14))
      (global.set $nsm_frame_1_15 (global.get $nsm_row_15))
      (global.set $nsm_frame_1_16 (global.get $nsm_row_16))
      (global.set $nsm_frame_1_ret (local.get $ret))
      (global.set $nsm_frame_1_esp (local.get $esp))))
    (if (i32.eq (global.get $nsm_depth) (i32.const 2)) (then
      (global.set $nsm_frame_2_0 (global.get $nsm_row_0))
      (global.set $nsm_frame_2_1 (global.get $nsm_row_1))
      (global.set $nsm_frame_2_2 (global.get $nsm_row_2))
      (global.set $nsm_frame_2_3 (global.get $nsm_row_3))
      (global.set $nsm_frame_2_4 (global.get $nsm_row_4))
      (global.set $nsm_frame_2_5 (global.get $nsm_row_5))
      (global.set $nsm_frame_2_6 (global.get $nsm_row_6))
      (global.set $nsm_frame_2_7 (global.get $nsm_row_7))
      (global.set $nsm_frame_2_8 (global.get $nsm_row_8))
      (global.set $nsm_frame_2_9 (global.get $nsm_row_9))
      (global.set $nsm_frame_2_10 (global.get $nsm_row_10))
      (global.set $nsm_frame_2_11 (global.get $nsm_row_11))
      (global.set $nsm_frame_2_12 (global.get $nsm_row_12))
      (global.set $nsm_frame_2_13 (global.get $nsm_row_13))
      (global.set $nsm_frame_2_14 (global.get $nsm_row_14))
      (global.set $nsm_frame_2_15 (global.get $nsm_row_15))
      (global.set $nsm_frame_2_16 (global.get $nsm_row_16))
      (global.set $nsm_frame_2_ret (local.get $ret))
      (global.set $nsm_frame_2_esp (local.get $esp))))
    (if (i32.eq (global.get $nsm_depth) (i32.const 3)) (then
      (global.set $nsm_frame_3_0 (global.get $nsm_row_0))
      (global.set $nsm_frame_3_1 (global.get $nsm_row_1))
      (global.set $nsm_frame_3_2 (global.get $nsm_row_2))
      (global.set $nsm_frame_3_3 (global.get $nsm_row_3))
      (global.set $nsm_frame_3_4 (global.get $nsm_row_4))
      (global.set $nsm_frame_3_5 (global.get $nsm_row_5))
      (global.set $nsm_frame_3_6 (global.get $nsm_row_6))
      (global.set $nsm_frame_3_7 (global.get $nsm_row_7))
      (global.set $nsm_frame_3_8 (global.get $nsm_row_8))
      (global.set $nsm_frame_3_9 (global.get $nsm_row_9))
      (global.set $nsm_frame_3_10 (global.get $nsm_row_10))
      (global.set $nsm_frame_3_11 (global.get $nsm_row_11))
      (global.set $nsm_frame_3_12 (global.get $nsm_row_12))
      (global.set $nsm_frame_3_13 (global.get $nsm_row_13))
      (global.set $nsm_frame_3_14 (global.get $nsm_row_14))
      (global.set $nsm_frame_3_15 (global.get $nsm_row_15))
      (global.set $nsm_frame_3_16 (global.get $nsm_row_16))
      (global.set $nsm_frame_3_ret (local.get $ret))
      (global.set $nsm_frame_3_esp (local.get $esp))))
    (if (i32.eq (global.get $nsm_depth) (i32.const 4)) (then
      (global.set $nsm_frame_4_0 (global.get $nsm_row_0))
      (global.set $nsm_frame_4_1 (global.get $nsm_row_1))
      (global.set $nsm_frame_4_2 (global.get $nsm_row_2))
      (global.set $nsm_frame_4_3 (global.get $nsm_row_3))
      (global.set $nsm_frame_4_4 (global.get $nsm_row_4))
      (global.set $nsm_frame_4_5 (global.get $nsm_row_5))
      (global.set $nsm_frame_4_6 (global.get $nsm_row_6))
      (global.set $nsm_frame_4_7 (global.get $nsm_row_7))
      (global.set $nsm_frame_4_8 (global.get $nsm_row_8))
      (global.set $nsm_frame_4_9 (global.get $nsm_row_9))
      (global.set $nsm_frame_4_10 (global.get $nsm_row_10))
      (global.set $nsm_frame_4_11 (global.get $nsm_row_11))
      (global.set $nsm_frame_4_12 (global.get $nsm_row_12))
      (global.set $nsm_frame_4_13 (global.get $nsm_row_13))
      (global.set $nsm_frame_4_14 (global.get $nsm_row_14))
      (global.set $nsm_frame_4_15 (global.get $nsm_row_15))
      (global.set $nsm_frame_4_16 (global.get $nsm_row_16))
      (global.set $nsm_frame_4_ret (local.get $ret))
      (global.set $nsm_frame_4_esp (local.get $esp))))
    (if (i32.eq (global.get $nsm_depth) (i32.const 5)) (then
      (global.set $nsm_frame_5_0 (global.get $nsm_row_0))
      (global.set $nsm_frame_5_1 (global.get $nsm_row_1))
      (global.set $nsm_frame_5_2 (global.get $nsm_row_2))
      (global.set $nsm_frame_5_3 (global.get $nsm_row_3))
      (global.set $nsm_frame_5_4 (global.get $nsm_row_4))
      (global.set $nsm_frame_5_5 (global.get $nsm_row_5))
      (global.set $nsm_frame_5_6 (global.get $nsm_row_6))
      (global.set $nsm_frame_5_7 (global.get $nsm_row_7))
      (global.set $nsm_frame_5_8 (global.get $nsm_row_8))
      (global.set $nsm_frame_5_9 (global.get $nsm_row_9))
      (global.set $nsm_frame_5_10 (global.get $nsm_row_10))
      (global.set $nsm_frame_5_11 (global.get $nsm_row_11))
      (global.set $nsm_frame_5_12 (global.get $nsm_row_12))
      (global.set $nsm_frame_5_13 (global.get $nsm_row_13))
      (global.set $nsm_frame_5_14 (global.get $nsm_row_14))
      (global.set $nsm_frame_5_15 (global.get $nsm_row_15))
      (global.set $nsm_frame_5_16 (global.get $nsm_row_16))
      (global.set $nsm_frame_5_ret (local.get $ret))
      (global.set $nsm_frame_5_esp (local.get $esp))))
    (if (i32.eq (global.get $nsm_depth) (i32.const 6)) (then
      (global.set $nsm_frame_6_0 (global.get $nsm_row_0))
      (global.set $nsm_frame_6_1 (global.get $nsm_row_1))
      (global.set $nsm_frame_6_2 (global.get $nsm_row_2))
      (global.set $nsm_frame_6_3 (global.get $nsm_row_3))
      (global.set $nsm_frame_6_4 (global.get $nsm_row_4))
      (global.set $nsm_frame_6_5 (global.get $nsm_row_5))
      (global.set $nsm_frame_6_6 (global.get $nsm_row_6))
      (global.set $nsm_frame_6_7 (global.get $nsm_row_7))
      (global.set $nsm_frame_6_8 (global.get $nsm_row_8))
      (global.set $nsm_frame_6_9 (global.get $nsm_row_9))
      (global.set $nsm_frame_6_10 (global.get $nsm_row_10))
      (global.set $nsm_frame_6_11 (global.get $nsm_row_11))
      (global.set $nsm_frame_6_12 (global.get $nsm_row_12))
      (global.set $nsm_frame_6_13 (global.get $nsm_row_13))
      (global.set $nsm_frame_6_14 (global.get $nsm_row_14))
      (global.set $nsm_frame_6_15 (global.get $nsm_row_15))
      (global.set $nsm_frame_6_16 (global.get $nsm_row_16))
      (global.set $nsm_frame_6_ret (local.get $ret))
      (global.set $nsm_frame_6_esp (local.get $esp))))
    (if (i32.eq (global.get $nsm_depth) (i32.const 7)) (then
      (global.set $nsm_frame_7_0 (global.get $nsm_row_0))
      (global.set $nsm_frame_7_1 (global.get $nsm_row_1))
      (global.set $nsm_frame_7_2 (global.get $nsm_row_2))
      (global.set $nsm_frame_7_3 (global.get $nsm_row_3))
      (global.set $nsm_frame_7_4 (global.get $nsm_row_4))
      (global.set $nsm_frame_7_5 (global.get $nsm_row_5))
      (global.set $nsm_frame_7_6 (global.get $nsm_row_6))
      (global.set $nsm_frame_7_7 (global.get $nsm_row_7))
      (global.set $nsm_frame_7_8 (global.get $nsm_row_8))
      (global.set $nsm_frame_7_9 (global.get $nsm_row_9))
      (global.set $nsm_frame_7_10 (global.get $nsm_row_10))
      (global.set $nsm_frame_7_11 (global.get $nsm_row_11))
      (global.set $nsm_frame_7_12 (global.get $nsm_row_12))
      (global.set $nsm_frame_7_13 (global.get $nsm_row_13))
      (global.set $nsm_frame_7_14 (global.get $nsm_row_14))
      (global.set $nsm_frame_7_15 (global.get $nsm_row_15))
      (global.set $nsm_frame_7_16 (global.get $nsm_row_16))
      (global.set $nsm_frame_7_ret (local.get $ret))
      (global.set $nsm_frame_7_esp (local.get $esp))))
    (if (i32.eq (global.get $nsm_depth) (i32.const 8)) (then
      (global.set $nsm_frame_8_0 (global.get $nsm_row_0))
      (global.set $nsm_frame_8_1 (global.get $nsm_row_1))
      (global.set $nsm_frame_8_2 (global.get $nsm_row_2))
      (global.set $nsm_frame_8_3 (global.get $nsm_row_3))
      (global.set $nsm_frame_8_4 (global.get $nsm_row_4))
      (global.set $nsm_frame_8_5 (global.get $nsm_row_5))
      (global.set $nsm_frame_8_6 (global.get $nsm_row_6))
      (global.set $nsm_frame_8_7 (global.get $nsm_row_7))
      (global.set $nsm_frame_8_8 (global.get $nsm_row_8))
      (global.set $nsm_frame_8_9 (global.get $nsm_row_9))
      (global.set $nsm_frame_8_10 (global.get $nsm_row_10))
      (global.set $nsm_frame_8_11 (global.get $nsm_row_11))
      (global.set $nsm_frame_8_12 (global.get $nsm_row_12))
      (global.set $nsm_frame_8_13 (global.get $nsm_row_13))
      (global.set $nsm_frame_8_14 (global.get $nsm_row_14))
      (global.set $nsm_frame_8_15 (global.get $nsm_row_15))
      (global.set $nsm_frame_8_16 (global.get $nsm_row_16))
      (global.set $nsm_frame_8_ret (local.get $ret))
      (global.set $nsm_frame_8_esp (local.get $esp))))
    (if (i32.eq (global.get $nsm_depth) (i32.const 9)) (then
      (global.set $nsm_frame_9_0 (global.get $nsm_row_0))
      (global.set $nsm_frame_9_1 (global.get $nsm_row_1))
      (global.set $nsm_frame_9_2 (global.get $nsm_row_2))
      (global.set $nsm_frame_9_3 (global.get $nsm_row_3))
      (global.set $nsm_frame_9_4 (global.get $nsm_row_4))
      (global.set $nsm_frame_9_5 (global.get $nsm_row_5))
      (global.set $nsm_frame_9_6 (global.get $nsm_row_6))
      (global.set $nsm_frame_9_7 (global.get $nsm_row_7))
      (global.set $nsm_frame_9_8 (global.get $nsm_row_8))
      (global.set $nsm_frame_9_9 (global.get $nsm_row_9))
      (global.set $nsm_frame_9_10 (global.get $nsm_row_10))
      (global.set $nsm_frame_9_11 (global.get $nsm_row_11))
      (global.set $nsm_frame_9_12 (global.get $nsm_row_12))
      (global.set $nsm_frame_9_13 (global.get $nsm_row_13))
      (global.set $nsm_frame_9_14 (global.get $nsm_row_14))
      (global.set $nsm_frame_9_15 (global.get $nsm_row_15))
      (global.set $nsm_frame_9_16 (global.get $nsm_row_16))
      (global.set $nsm_frame_9_ret (local.get $ret))
      (global.set $nsm_frame_9_esp (local.get $esp))))
    (if (i32.eq (global.get $nsm_depth) (i32.const 10)) (then
      (global.set $nsm_frame_10_0 (global.get $nsm_row_0))
      (global.set $nsm_frame_10_1 (global.get $nsm_row_1))
      (global.set $nsm_frame_10_2 (global.get $nsm_row_2))
      (global.set $nsm_frame_10_3 (global.get $nsm_row_3))
      (global.set $nsm_frame_10_4 (global.get $nsm_row_4))
      (global.set $nsm_frame_10_5 (global.get $nsm_row_5))
      (global.set $nsm_frame_10_6 (global.get $nsm_row_6))
      (global.set $nsm_frame_10_7 (global.get $nsm_row_7))
      (global.set $nsm_frame_10_8 (global.get $nsm_row_8))
      (global.set $nsm_frame_10_9 (global.get $nsm_row_9))
      (global.set $nsm_frame_10_10 (global.get $nsm_row_10))
      (global.set $nsm_frame_10_11 (global.get $nsm_row_11))
      (global.set $nsm_frame_10_12 (global.get $nsm_row_12))
      (global.set $nsm_frame_10_13 (global.get $nsm_row_13))
      (global.set $nsm_frame_10_14 (global.get $nsm_row_14))
      (global.set $nsm_frame_10_15 (global.get $nsm_row_15))
      (global.set $nsm_frame_10_16 (global.get $nsm_row_16))
      (global.set $nsm_frame_10_ret (local.get $ret))
      (global.set $nsm_frame_10_esp (local.get $esp))))
    (if (i32.eq (global.get $nsm_depth) (i32.const 11)) (then
      (global.set $nsm_frame_11_0 (global.get $nsm_row_0))
      (global.set $nsm_frame_11_1 (global.get $nsm_row_1))
      (global.set $nsm_frame_11_2 (global.get $nsm_row_2))
      (global.set $nsm_frame_11_3 (global.get $nsm_row_3))
      (global.set $nsm_frame_11_4 (global.get $nsm_row_4))
      (global.set $nsm_frame_11_5 (global.get $nsm_row_5))
      (global.set $nsm_frame_11_6 (global.get $nsm_row_6))
      (global.set $nsm_frame_11_7 (global.get $nsm_row_7))
      (global.set $nsm_frame_11_8 (global.get $nsm_row_8))
      (global.set $nsm_frame_11_9 (global.get $nsm_row_9))
      (global.set $nsm_frame_11_10 (global.get $nsm_row_10))
      (global.set $nsm_frame_11_11 (global.get $nsm_row_11))
      (global.set $nsm_frame_11_12 (global.get $nsm_row_12))
      (global.set $nsm_frame_11_13 (global.get $nsm_row_13))
      (global.set $nsm_frame_11_14 (global.get $nsm_row_14))
      (global.set $nsm_frame_11_15 (global.get $nsm_row_15))
      (global.set $nsm_frame_11_16 (global.get $nsm_row_16))
      (global.set $nsm_frame_11_ret (local.get $ret))
      (global.set $nsm_frame_11_esp (local.get $esp))))
    (if (i32.eq (global.get $nsm_depth) (i32.const 12)) (then
      (global.set $nsm_frame_12_0 (global.get $nsm_row_0))
      (global.set $nsm_frame_12_1 (global.get $nsm_row_1))
      (global.set $nsm_frame_12_2 (global.get $nsm_row_2))
      (global.set $nsm_frame_12_3 (global.get $nsm_row_3))
      (global.set $nsm_frame_12_4 (global.get $nsm_row_4))
      (global.set $nsm_frame_12_5 (global.get $nsm_row_5))
      (global.set $nsm_frame_12_6 (global.get $nsm_row_6))
      (global.set $nsm_frame_12_7 (global.get $nsm_row_7))
      (global.set $nsm_frame_12_8 (global.get $nsm_row_8))
      (global.set $nsm_frame_12_9 (global.get $nsm_row_9))
      (global.set $nsm_frame_12_10 (global.get $nsm_row_10))
      (global.set $nsm_frame_12_11 (global.get $nsm_row_11))
      (global.set $nsm_frame_12_12 (global.get $nsm_row_12))
      (global.set $nsm_frame_12_13 (global.get $nsm_row_13))
      (global.set $nsm_frame_12_14 (global.get $nsm_row_14))
      (global.set $nsm_frame_12_15 (global.get $nsm_row_15))
      (global.set $nsm_frame_12_16 (global.get $nsm_row_16))
      (global.set $nsm_frame_12_ret (local.get $ret))
      (global.set $nsm_frame_12_esp (local.get $esp))))
    (if (i32.eq (global.get $nsm_depth) (i32.const 13)) (then
      (global.set $nsm_frame_13_0 (global.get $nsm_row_0))
      (global.set $nsm_frame_13_1 (global.get $nsm_row_1))
      (global.set $nsm_frame_13_2 (global.get $nsm_row_2))
      (global.set $nsm_frame_13_3 (global.get $nsm_row_3))
      (global.set $nsm_frame_13_4 (global.get $nsm_row_4))
      (global.set $nsm_frame_13_5 (global.get $nsm_row_5))
      (global.set $nsm_frame_13_6 (global.get $nsm_row_6))
      (global.set $nsm_frame_13_7 (global.get $nsm_row_7))
      (global.set $nsm_frame_13_8 (global.get $nsm_row_8))
      (global.set $nsm_frame_13_9 (global.get $nsm_row_9))
      (global.set $nsm_frame_13_10 (global.get $nsm_row_10))
      (global.set $nsm_frame_13_11 (global.get $nsm_row_11))
      (global.set $nsm_frame_13_12 (global.get $nsm_row_12))
      (global.set $nsm_frame_13_13 (global.get $nsm_row_13))
      (global.set $nsm_frame_13_14 (global.get $nsm_row_14))
      (global.set $nsm_frame_13_15 (global.get $nsm_row_15))
      (global.set $nsm_frame_13_16 (global.get $nsm_row_16))
      (global.set $nsm_frame_13_ret (local.get $ret))
      (global.set $nsm_frame_13_esp (local.get $esp))))
    (if (i32.eq (global.get $nsm_depth) (i32.const 14)) (then
      (global.set $nsm_frame_14_0 (global.get $nsm_row_0))
      (global.set $nsm_frame_14_1 (global.get $nsm_row_1))
      (global.set $nsm_frame_14_2 (global.get $nsm_row_2))
      (global.set $nsm_frame_14_3 (global.get $nsm_row_3))
      (global.set $nsm_frame_14_4 (global.get $nsm_row_4))
      (global.set $nsm_frame_14_5 (global.get $nsm_row_5))
      (global.set $nsm_frame_14_6 (global.get $nsm_row_6))
      (global.set $nsm_frame_14_7 (global.get $nsm_row_7))
      (global.set $nsm_frame_14_8 (global.get $nsm_row_8))
      (global.set $nsm_frame_14_9 (global.get $nsm_row_9))
      (global.set $nsm_frame_14_10 (global.get $nsm_row_10))
      (global.set $nsm_frame_14_11 (global.get $nsm_row_11))
      (global.set $nsm_frame_14_12 (global.get $nsm_row_12))
      (global.set $nsm_frame_14_13 (global.get $nsm_row_13))
      (global.set $nsm_frame_14_14 (global.get $nsm_row_14))
      (global.set $nsm_frame_14_15 (global.get $nsm_row_15))
      (global.set $nsm_frame_14_16 (global.get $nsm_row_16))
      (global.set $nsm_frame_14_ret (local.get $ret))
      (global.set $nsm_frame_14_esp (local.get $esp))))
    (if (i32.eq (global.get $nsm_depth) (i32.const 15)) (then
      (global.set $nsm_frame_15_0 (global.get $nsm_row_0))
      (global.set $nsm_frame_15_1 (global.get $nsm_row_1))
      (global.set $nsm_frame_15_2 (global.get $nsm_row_2))
      (global.set $nsm_frame_15_3 (global.get $nsm_row_3))
      (global.set $nsm_frame_15_4 (global.get $nsm_row_4))
      (global.set $nsm_frame_15_5 (global.get $nsm_row_5))
      (global.set $nsm_frame_15_6 (global.get $nsm_row_6))
      (global.set $nsm_frame_15_7 (global.get $nsm_row_7))
      (global.set $nsm_frame_15_8 (global.get $nsm_row_8))
      (global.set $nsm_frame_15_9 (global.get $nsm_row_9))
      (global.set $nsm_frame_15_10 (global.get $nsm_row_10))
      (global.set $nsm_frame_15_11 (global.get $nsm_row_11))
      (global.set $nsm_frame_15_12 (global.get $nsm_row_12))
      (global.set $nsm_frame_15_13 (global.get $nsm_row_13))
      (global.set $nsm_frame_15_14 (global.get $nsm_row_14))
      (global.set $nsm_frame_15_15 (global.get $nsm_row_15))
      (global.set $nsm_frame_15_16 (global.get $nsm_row_16))
      (global.set $nsm_frame_15_ret (local.get $ret))
      (global.set $nsm_frame_15_esp (local.get $esp))))
    (global.set $nsm_depth (i32.add (global.get $nsm_depth) (i32.const 1)))
    (call $nsm_emit))
  ;; Called by the existing threaded, cached, folded and uop return seams.
  ;; Match both the immutable entry ESP and return PC; nested ordinary calls
  ;; below that frame cannot be mistaken for its WndProc completion.
  (func $nsm_ret (param $ret i32) (param $esp i32)
    (if (i32.eqz (call $nsm_active)) (then (return)))
    (if (i32.eq (global.get $nsm_depth) (i32.const 1)) (then
      (if (i32.ne (global.get $current_thread_id) (global.get $nsm_frame_0_3))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (if (i32.lt_u (local.get $esp) (global.get $nsm_frame_0_esp)) (then (return)))
      (if (i32.or (i32.ne (local.get $esp) (global.get $nsm_frame_0_esp))
                  (i32.ne (local.get $ret) (global.get $nsm_frame_0_ret)))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (global.set $nsm_row_0 (global.get $nsm_frame_0_0))
      (global.set $nsm_row_1 (global.get $nsm_frame_0_1))
      (global.set $nsm_row_2 (global.get $nsm_frame_0_2))
      (global.set $nsm_row_3 (global.get $nsm_frame_0_3))
      (global.set $nsm_row_4 (global.get $nsm_frame_0_4))
      (global.set $nsm_row_5 (global.get $nsm_frame_0_5))
      (global.set $nsm_row_6 (global.get $nsm_frame_0_6))
      (global.set $nsm_row_7 (global.get $nsm_frame_0_7))
      (global.set $nsm_row_8 (global.get $nsm_frame_0_8))
      (global.set $nsm_row_9 (global.get $nsm_frame_0_9))
      (global.set $nsm_row_10 (global.get $nsm_frame_0_10))
      (global.set $nsm_row_11 (global.get $nsm_frame_0_11))
      (global.set $nsm_row_12 (global.get $nsm_frame_0_12))
      (global.set $nsm_row_13 (global.get $nsm_frame_0_13))
      (global.set $nsm_row_14 (global.get $nsm_frame_0_14))
      (global.set $nsm_row_15 (global.get $nsm_frame_0_15))
      (global.set $nsm_row_16 (global.get $nsm_frame_0_16))
      (global.set $nsm_row_1 (i32.const 12))
      (global.set $nsm_row_15 (i32.load (global.get $reg_base)))
      (global.set $nsm_depth (i32.sub (global.get $nsm_depth) (i32.const 1)))
      (call $nsm_emit) (return)))
    (if (i32.eq (global.get $nsm_depth) (i32.const 2)) (then
      (if (i32.ne (global.get $current_thread_id) (global.get $nsm_frame_1_3))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (if (i32.lt_u (local.get $esp) (global.get $nsm_frame_1_esp)) (then (return)))
      (if (i32.or (i32.ne (local.get $esp) (global.get $nsm_frame_1_esp))
                  (i32.ne (local.get $ret) (global.get $nsm_frame_1_ret)))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (global.set $nsm_row_0 (global.get $nsm_frame_1_0))
      (global.set $nsm_row_1 (global.get $nsm_frame_1_1))
      (global.set $nsm_row_2 (global.get $nsm_frame_1_2))
      (global.set $nsm_row_3 (global.get $nsm_frame_1_3))
      (global.set $nsm_row_4 (global.get $nsm_frame_1_4))
      (global.set $nsm_row_5 (global.get $nsm_frame_1_5))
      (global.set $nsm_row_6 (global.get $nsm_frame_1_6))
      (global.set $nsm_row_7 (global.get $nsm_frame_1_7))
      (global.set $nsm_row_8 (global.get $nsm_frame_1_8))
      (global.set $nsm_row_9 (global.get $nsm_frame_1_9))
      (global.set $nsm_row_10 (global.get $nsm_frame_1_10))
      (global.set $nsm_row_11 (global.get $nsm_frame_1_11))
      (global.set $nsm_row_12 (global.get $nsm_frame_1_12))
      (global.set $nsm_row_13 (global.get $nsm_frame_1_13))
      (global.set $nsm_row_14 (global.get $nsm_frame_1_14))
      (global.set $nsm_row_15 (global.get $nsm_frame_1_15))
      (global.set $nsm_row_16 (global.get $nsm_frame_1_16))
      (global.set $nsm_row_1 (i32.const 12))
      (global.set $nsm_row_15 (i32.load (global.get $reg_base)))
      (global.set $nsm_depth (i32.sub (global.get $nsm_depth) (i32.const 1)))
      (call $nsm_emit) (return)))
    (if (i32.eq (global.get $nsm_depth) (i32.const 3)) (then
      (if (i32.ne (global.get $current_thread_id) (global.get $nsm_frame_2_3))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (if (i32.lt_u (local.get $esp) (global.get $nsm_frame_2_esp)) (then (return)))
      (if (i32.or (i32.ne (local.get $esp) (global.get $nsm_frame_2_esp))
                  (i32.ne (local.get $ret) (global.get $nsm_frame_2_ret)))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (global.set $nsm_row_0 (global.get $nsm_frame_2_0))
      (global.set $nsm_row_1 (global.get $nsm_frame_2_1))
      (global.set $nsm_row_2 (global.get $nsm_frame_2_2))
      (global.set $nsm_row_3 (global.get $nsm_frame_2_3))
      (global.set $nsm_row_4 (global.get $nsm_frame_2_4))
      (global.set $nsm_row_5 (global.get $nsm_frame_2_5))
      (global.set $nsm_row_6 (global.get $nsm_frame_2_6))
      (global.set $nsm_row_7 (global.get $nsm_frame_2_7))
      (global.set $nsm_row_8 (global.get $nsm_frame_2_8))
      (global.set $nsm_row_9 (global.get $nsm_frame_2_9))
      (global.set $nsm_row_10 (global.get $nsm_frame_2_10))
      (global.set $nsm_row_11 (global.get $nsm_frame_2_11))
      (global.set $nsm_row_12 (global.get $nsm_frame_2_12))
      (global.set $nsm_row_13 (global.get $nsm_frame_2_13))
      (global.set $nsm_row_14 (global.get $nsm_frame_2_14))
      (global.set $nsm_row_15 (global.get $nsm_frame_2_15))
      (global.set $nsm_row_16 (global.get $nsm_frame_2_16))
      (global.set $nsm_row_1 (i32.const 12))
      (global.set $nsm_row_15 (i32.load (global.get $reg_base)))
      (global.set $nsm_depth (i32.sub (global.get $nsm_depth) (i32.const 1)))
      (call $nsm_emit) (return)))
    (if (i32.eq (global.get $nsm_depth) (i32.const 4)) (then
      (if (i32.ne (global.get $current_thread_id) (global.get $nsm_frame_3_3))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (if (i32.lt_u (local.get $esp) (global.get $nsm_frame_3_esp)) (then (return)))
      (if (i32.or (i32.ne (local.get $esp) (global.get $nsm_frame_3_esp))
                  (i32.ne (local.get $ret) (global.get $nsm_frame_3_ret)))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (global.set $nsm_row_0 (global.get $nsm_frame_3_0))
      (global.set $nsm_row_1 (global.get $nsm_frame_3_1))
      (global.set $nsm_row_2 (global.get $nsm_frame_3_2))
      (global.set $nsm_row_3 (global.get $nsm_frame_3_3))
      (global.set $nsm_row_4 (global.get $nsm_frame_3_4))
      (global.set $nsm_row_5 (global.get $nsm_frame_3_5))
      (global.set $nsm_row_6 (global.get $nsm_frame_3_6))
      (global.set $nsm_row_7 (global.get $nsm_frame_3_7))
      (global.set $nsm_row_8 (global.get $nsm_frame_3_8))
      (global.set $nsm_row_9 (global.get $nsm_frame_3_9))
      (global.set $nsm_row_10 (global.get $nsm_frame_3_10))
      (global.set $nsm_row_11 (global.get $nsm_frame_3_11))
      (global.set $nsm_row_12 (global.get $nsm_frame_3_12))
      (global.set $nsm_row_13 (global.get $nsm_frame_3_13))
      (global.set $nsm_row_14 (global.get $nsm_frame_3_14))
      (global.set $nsm_row_15 (global.get $nsm_frame_3_15))
      (global.set $nsm_row_16 (global.get $nsm_frame_3_16))
      (global.set $nsm_row_1 (i32.const 12))
      (global.set $nsm_row_15 (i32.load (global.get $reg_base)))
      (global.set $nsm_depth (i32.sub (global.get $nsm_depth) (i32.const 1)))
      (call $nsm_emit) (return)))
    (if (i32.eq (global.get $nsm_depth) (i32.const 5)) (then
      (if (i32.ne (global.get $current_thread_id) (global.get $nsm_frame_4_3))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (if (i32.lt_u (local.get $esp) (global.get $nsm_frame_4_esp)) (then (return)))
      (if (i32.or (i32.ne (local.get $esp) (global.get $nsm_frame_4_esp))
                  (i32.ne (local.get $ret) (global.get $nsm_frame_4_ret)))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (global.set $nsm_row_0 (global.get $nsm_frame_4_0))
      (global.set $nsm_row_1 (global.get $nsm_frame_4_1))
      (global.set $nsm_row_2 (global.get $nsm_frame_4_2))
      (global.set $nsm_row_3 (global.get $nsm_frame_4_3))
      (global.set $nsm_row_4 (global.get $nsm_frame_4_4))
      (global.set $nsm_row_5 (global.get $nsm_frame_4_5))
      (global.set $nsm_row_6 (global.get $nsm_frame_4_6))
      (global.set $nsm_row_7 (global.get $nsm_frame_4_7))
      (global.set $nsm_row_8 (global.get $nsm_frame_4_8))
      (global.set $nsm_row_9 (global.get $nsm_frame_4_9))
      (global.set $nsm_row_10 (global.get $nsm_frame_4_10))
      (global.set $nsm_row_11 (global.get $nsm_frame_4_11))
      (global.set $nsm_row_12 (global.get $nsm_frame_4_12))
      (global.set $nsm_row_13 (global.get $nsm_frame_4_13))
      (global.set $nsm_row_14 (global.get $nsm_frame_4_14))
      (global.set $nsm_row_15 (global.get $nsm_frame_4_15))
      (global.set $nsm_row_16 (global.get $nsm_frame_4_16))
      (global.set $nsm_row_1 (i32.const 12))
      (global.set $nsm_row_15 (i32.load (global.get $reg_base)))
      (global.set $nsm_depth (i32.sub (global.get $nsm_depth) (i32.const 1)))
      (call $nsm_emit) (return)))
    (if (i32.eq (global.get $nsm_depth) (i32.const 6)) (then
      (if (i32.ne (global.get $current_thread_id) (global.get $nsm_frame_5_3))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (if (i32.lt_u (local.get $esp) (global.get $nsm_frame_5_esp)) (then (return)))
      (if (i32.or (i32.ne (local.get $esp) (global.get $nsm_frame_5_esp))
                  (i32.ne (local.get $ret) (global.get $nsm_frame_5_ret)))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (global.set $nsm_row_0 (global.get $nsm_frame_5_0))
      (global.set $nsm_row_1 (global.get $nsm_frame_5_1))
      (global.set $nsm_row_2 (global.get $nsm_frame_5_2))
      (global.set $nsm_row_3 (global.get $nsm_frame_5_3))
      (global.set $nsm_row_4 (global.get $nsm_frame_5_4))
      (global.set $nsm_row_5 (global.get $nsm_frame_5_5))
      (global.set $nsm_row_6 (global.get $nsm_frame_5_6))
      (global.set $nsm_row_7 (global.get $nsm_frame_5_7))
      (global.set $nsm_row_8 (global.get $nsm_frame_5_8))
      (global.set $nsm_row_9 (global.get $nsm_frame_5_9))
      (global.set $nsm_row_10 (global.get $nsm_frame_5_10))
      (global.set $nsm_row_11 (global.get $nsm_frame_5_11))
      (global.set $nsm_row_12 (global.get $nsm_frame_5_12))
      (global.set $nsm_row_13 (global.get $nsm_frame_5_13))
      (global.set $nsm_row_14 (global.get $nsm_frame_5_14))
      (global.set $nsm_row_15 (global.get $nsm_frame_5_15))
      (global.set $nsm_row_16 (global.get $nsm_frame_5_16))
      (global.set $nsm_row_1 (i32.const 12))
      (global.set $nsm_row_15 (i32.load (global.get $reg_base)))
      (global.set $nsm_depth (i32.sub (global.get $nsm_depth) (i32.const 1)))
      (call $nsm_emit) (return)))
    (if (i32.eq (global.get $nsm_depth) (i32.const 7)) (then
      (if (i32.ne (global.get $current_thread_id) (global.get $nsm_frame_6_3))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (if (i32.lt_u (local.get $esp) (global.get $nsm_frame_6_esp)) (then (return)))
      (if (i32.or (i32.ne (local.get $esp) (global.get $nsm_frame_6_esp))
                  (i32.ne (local.get $ret) (global.get $nsm_frame_6_ret)))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (global.set $nsm_row_0 (global.get $nsm_frame_6_0))
      (global.set $nsm_row_1 (global.get $nsm_frame_6_1))
      (global.set $nsm_row_2 (global.get $nsm_frame_6_2))
      (global.set $nsm_row_3 (global.get $nsm_frame_6_3))
      (global.set $nsm_row_4 (global.get $nsm_frame_6_4))
      (global.set $nsm_row_5 (global.get $nsm_frame_6_5))
      (global.set $nsm_row_6 (global.get $nsm_frame_6_6))
      (global.set $nsm_row_7 (global.get $nsm_frame_6_7))
      (global.set $nsm_row_8 (global.get $nsm_frame_6_8))
      (global.set $nsm_row_9 (global.get $nsm_frame_6_9))
      (global.set $nsm_row_10 (global.get $nsm_frame_6_10))
      (global.set $nsm_row_11 (global.get $nsm_frame_6_11))
      (global.set $nsm_row_12 (global.get $nsm_frame_6_12))
      (global.set $nsm_row_13 (global.get $nsm_frame_6_13))
      (global.set $nsm_row_14 (global.get $nsm_frame_6_14))
      (global.set $nsm_row_15 (global.get $nsm_frame_6_15))
      (global.set $nsm_row_16 (global.get $nsm_frame_6_16))
      (global.set $nsm_row_1 (i32.const 12))
      (global.set $nsm_row_15 (i32.load (global.get $reg_base)))
      (global.set $nsm_depth (i32.sub (global.get $nsm_depth) (i32.const 1)))
      (call $nsm_emit) (return)))
    (if (i32.eq (global.get $nsm_depth) (i32.const 8)) (then
      (if (i32.ne (global.get $current_thread_id) (global.get $nsm_frame_7_3))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (if (i32.lt_u (local.get $esp) (global.get $nsm_frame_7_esp)) (then (return)))
      (if (i32.or (i32.ne (local.get $esp) (global.get $nsm_frame_7_esp))
                  (i32.ne (local.get $ret) (global.get $nsm_frame_7_ret)))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (global.set $nsm_row_0 (global.get $nsm_frame_7_0))
      (global.set $nsm_row_1 (global.get $nsm_frame_7_1))
      (global.set $nsm_row_2 (global.get $nsm_frame_7_2))
      (global.set $nsm_row_3 (global.get $nsm_frame_7_3))
      (global.set $nsm_row_4 (global.get $nsm_frame_7_4))
      (global.set $nsm_row_5 (global.get $nsm_frame_7_5))
      (global.set $nsm_row_6 (global.get $nsm_frame_7_6))
      (global.set $nsm_row_7 (global.get $nsm_frame_7_7))
      (global.set $nsm_row_8 (global.get $nsm_frame_7_8))
      (global.set $nsm_row_9 (global.get $nsm_frame_7_9))
      (global.set $nsm_row_10 (global.get $nsm_frame_7_10))
      (global.set $nsm_row_11 (global.get $nsm_frame_7_11))
      (global.set $nsm_row_12 (global.get $nsm_frame_7_12))
      (global.set $nsm_row_13 (global.get $nsm_frame_7_13))
      (global.set $nsm_row_14 (global.get $nsm_frame_7_14))
      (global.set $nsm_row_15 (global.get $nsm_frame_7_15))
      (global.set $nsm_row_16 (global.get $nsm_frame_7_16))
      (global.set $nsm_row_1 (i32.const 12))
      (global.set $nsm_row_15 (i32.load (global.get $reg_base)))
      (global.set $nsm_depth (i32.sub (global.get $nsm_depth) (i32.const 1)))
      (call $nsm_emit) (return)))
    (if (i32.eq (global.get $nsm_depth) (i32.const 9)) (then
      (if (i32.ne (global.get $current_thread_id) (global.get $nsm_frame_8_3))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (if (i32.lt_u (local.get $esp) (global.get $nsm_frame_8_esp)) (then (return)))
      (if (i32.or (i32.ne (local.get $esp) (global.get $nsm_frame_8_esp))
                  (i32.ne (local.get $ret) (global.get $nsm_frame_8_ret)))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (global.set $nsm_row_0 (global.get $nsm_frame_8_0))
      (global.set $nsm_row_1 (global.get $nsm_frame_8_1))
      (global.set $nsm_row_2 (global.get $nsm_frame_8_2))
      (global.set $nsm_row_3 (global.get $nsm_frame_8_3))
      (global.set $nsm_row_4 (global.get $nsm_frame_8_4))
      (global.set $nsm_row_5 (global.get $nsm_frame_8_5))
      (global.set $nsm_row_6 (global.get $nsm_frame_8_6))
      (global.set $nsm_row_7 (global.get $nsm_frame_8_7))
      (global.set $nsm_row_8 (global.get $nsm_frame_8_8))
      (global.set $nsm_row_9 (global.get $nsm_frame_8_9))
      (global.set $nsm_row_10 (global.get $nsm_frame_8_10))
      (global.set $nsm_row_11 (global.get $nsm_frame_8_11))
      (global.set $nsm_row_12 (global.get $nsm_frame_8_12))
      (global.set $nsm_row_13 (global.get $nsm_frame_8_13))
      (global.set $nsm_row_14 (global.get $nsm_frame_8_14))
      (global.set $nsm_row_15 (global.get $nsm_frame_8_15))
      (global.set $nsm_row_16 (global.get $nsm_frame_8_16))
      (global.set $nsm_row_1 (i32.const 12))
      (global.set $nsm_row_15 (i32.load (global.get $reg_base)))
      (global.set $nsm_depth (i32.sub (global.get $nsm_depth) (i32.const 1)))
      (call $nsm_emit) (return)))
    (if (i32.eq (global.get $nsm_depth) (i32.const 10)) (then
      (if (i32.ne (global.get $current_thread_id) (global.get $nsm_frame_9_3))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (if (i32.lt_u (local.get $esp) (global.get $nsm_frame_9_esp)) (then (return)))
      (if (i32.or (i32.ne (local.get $esp) (global.get $nsm_frame_9_esp))
                  (i32.ne (local.get $ret) (global.get $nsm_frame_9_ret)))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (global.set $nsm_row_0 (global.get $nsm_frame_9_0))
      (global.set $nsm_row_1 (global.get $nsm_frame_9_1))
      (global.set $nsm_row_2 (global.get $nsm_frame_9_2))
      (global.set $nsm_row_3 (global.get $nsm_frame_9_3))
      (global.set $nsm_row_4 (global.get $nsm_frame_9_4))
      (global.set $nsm_row_5 (global.get $nsm_frame_9_5))
      (global.set $nsm_row_6 (global.get $nsm_frame_9_6))
      (global.set $nsm_row_7 (global.get $nsm_frame_9_7))
      (global.set $nsm_row_8 (global.get $nsm_frame_9_8))
      (global.set $nsm_row_9 (global.get $nsm_frame_9_9))
      (global.set $nsm_row_10 (global.get $nsm_frame_9_10))
      (global.set $nsm_row_11 (global.get $nsm_frame_9_11))
      (global.set $nsm_row_12 (global.get $nsm_frame_9_12))
      (global.set $nsm_row_13 (global.get $nsm_frame_9_13))
      (global.set $nsm_row_14 (global.get $nsm_frame_9_14))
      (global.set $nsm_row_15 (global.get $nsm_frame_9_15))
      (global.set $nsm_row_16 (global.get $nsm_frame_9_16))
      (global.set $nsm_row_1 (i32.const 12))
      (global.set $nsm_row_15 (i32.load (global.get $reg_base)))
      (global.set $nsm_depth (i32.sub (global.get $nsm_depth) (i32.const 1)))
      (call $nsm_emit) (return)))
    (if (i32.eq (global.get $nsm_depth) (i32.const 11)) (then
      (if (i32.ne (global.get $current_thread_id) (global.get $nsm_frame_10_3))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (if (i32.lt_u (local.get $esp) (global.get $nsm_frame_10_esp)) (then (return)))
      (if (i32.or (i32.ne (local.get $esp) (global.get $nsm_frame_10_esp))
                  (i32.ne (local.get $ret) (global.get $nsm_frame_10_ret)))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (global.set $nsm_row_0 (global.get $nsm_frame_10_0))
      (global.set $nsm_row_1 (global.get $nsm_frame_10_1))
      (global.set $nsm_row_2 (global.get $nsm_frame_10_2))
      (global.set $nsm_row_3 (global.get $nsm_frame_10_3))
      (global.set $nsm_row_4 (global.get $nsm_frame_10_4))
      (global.set $nsm_row_5 (global.get $nsm_frame_10_5))
      (global.set $nsm_row_6 (global.get $nsm_frame_10_6))
      (global.set $nsm_row_7 (global.get $nsm_frame_10_7))
      (global.set $nsm_row_8 (global.get $nsm_frame_10_8))
      (global.set $nsm_row_9 (global.get $nsm_frame_10_9))
      (global.set $nsm_row_10 (global.get $nsm_frame_10_10))
      (global.set $nsm_row_11 (global.get $nsm_frame_10_11))
      (global.set $nsm_row_12 (global.get $nsm_frame_10_12))
      (global.set $nsm_row_13 (global.get $nsm_frame_10_13))
      (global.set $nsm_row_14 (global.get $nsm_frame_10_14))
      (global.set $nsm_row_15 (global.get $nsm_frame_10_15))
      (global.set $nsm_row_16 (global.get $nsm_frame_10_16))
      (global.set $nsm_row_1 (i32.const 12))
      (global.set $nsm_row_15 (i32.load (global.get $reg_base)))
      (global.set $nsm_depth (i32.sub (global.get $nsm_depth) (i32.const 1)))
      (call $nsm_emit) (return)))
    (if (i32.eq (global.get $nsm_depth) (i32.const 12)) (then
      (if (i32.ne (global.get $current_thread_id) (global.get $nsm_frame_11_3))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (if (i32.lt_u (local.get $esp) (global.get $nsm_frame_11_esp)) (then (return)))
      (if (i32.or (i32.ne (local.get $esp) (global.get $nsm_frame_11_esp))
                  (i32.ne (local.get $ret) (global.get $nsm_frame_11_ret)))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (global.set $nsm_row_0 (global.get $nsm_frame_11_0))
      (global.set $nsm_row_1 (global.get $nsm_frame_11_1))
      (global.set $nsm_row_2 (global.get $nsm_frame_11_2))
      (global.set $nsm_row_3 (global.get $nsm_frame_11_3))
      (global.set $nsm_row_4 (global.get $nsm_frame_11_4))
      (global.set $nsm_row_5 (global.get $nsm_frame_11_5))
      (global.set $nsm_row_6 (global.get $nsm_frame_11_6))
      (global.set $nsm_row_7 (global.get $nsm_frame_11_7))
      (global.set $nsm_row_8 (global.get $nsm_frame_11_8))
      (global.set $nsm_row_9 (global.get $nsm_frame_11_9))
      (global.set $nsm_row_10 (global.get $nsm_frame_11_10))
      (global.set $nsm_row_11 (global.get $nsm_frame_11_11))
      (global.set $nsm_row_12 (global.get $nsm_frame_11_12))
      (global.set $nsm_row_13 (global.get $nsm_frame_11_13))
      (global.set $nsm_row_14 (global.get $nsm_frame_11_14))
      (global.set $nsm_row_15 (global.get $nsm_frame_11_15))
      (global.set $nsm_row_16 (global.get $nsm_frame_11_16))
      (global.set $nsm_row_1 (i32.const 12))
      (global.set $nsm_row_15 (i32.load (global.get $reg_base)))
      (global.set $nsm_depth (i32.sub (global.get $nsm_depth) (i32.const 1)))
      (call $nsm_emit) (return)))
    (if (i32.eq (global.get $nsm_depth) (i32.const 13)) (then
      (if (i32.ne (global.get $current_thread_id) (global.get $nsm_frame_12_3))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (if (i32.lt_u (local.get $esp) (global.get $nsm_frame_12_esp)) (then (return)))
      (if (i32.or (i32.ne (local.get $esp) (global.get $nsm_frame_12_esp))
                  (i32.ne (local.get $ret) (global.get $nsm_frame_12_ret)))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (global.set $nsm_row_0 (global.get $nsm_frame_12_0))
      (global.set $nsm_row_1 (global.get $nsm_frame_12_1))
      (global.set $nsm_row_2 (global.get $nsm_frame_12_2))
      (global.set $nsm_row_3 (global.get $nsm_frame_12_3))
      (global.set $nsm_row_4 (global.get $nsm_frame_12_4))
      (global.set $nsm_row_5 (global.get $nsm_frame_12_5))
      (global.set $nsm_row_6 (global.get $nsm_frame_12_6))
      (global.set $nsm_row_7 (global.get $nsm_frame_12_7))
      (global.set $nsm_row_8 (global.get $nsm_frame_12_8))
      (global.set $nsm_row_9 (global.get $nsm_frame_12_9))
      (global.set $nsm_row_10 (global.get $nsm_frame_12_10))
      (global.set $nsm_row_11 (global.get $nsm_frame_12_11))
      (global.set $nsm_row_12 (global.get $nsm_frame_12_12))
      (global.set $nsm_row_13 (global.get $nsm_frame_12_13))
      (global.set $nsm_row_14 (global.get $nsm_frame_12_14))
      (global.set $nsm_row_15 (global.get $nsm_frame_12_15))
      (global.set $nsm_row_16 (global.get $nsm_frame_12_16))
      (global.set $nsm_row_1 (i32.const 12))
      (global.set $nsm_row_15 (i32.load (global.get $reg_base)))
      (global.set $nsm_depth (i32.sub (global.get $nsm_depth) (i32.const 1)))
      (call $nsm_emit) (return)))
    (if (i32.eq (global.get $nsm_depth) (i32.const 14)) (then
      (if (i32.ne (global.get $current_thread_id) (global.get $nsm_frame_13_3))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (if (i32.lt_u (local.get $esp) (global.get $nsm_frame_13_esp)) (then (return)))
      (if (i32.or (i32.ne (local.get $esp) (global.get $nsm_frame_13_esp))
                  (i32.ne (local.get $ret) (global.get $nsm_frame_13_ret)))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (global.set $nsm_row_0 (global.get $nsm_frame_13_0))
      (global.set $nsm_row_1 (global.get $nsm_frame_13_1))
      (global.set $nsm_row_2 (global.get $nsm_frame_13_2))
      (global.set $nsm_row_3 (global.get $nsm_frame_13_3))
      (global.set $nsm_row_4 (global.get $nsm_frame_13_4))
      (global.set $nsm_row_5 (global.get $nsm_frame_13_5))
      (global.set $nsm_row_6 (global.get $nsm_frame_13_6))
      (global.set $nsm_row_7 (global.get $nsm_frame_13_7))
      (global.set $nsm_row_8 (global.get $nsm_frame_13_8))
      (global.set $nsm_row_9 (global.get $nsm_frame_13_9))
      (global.set $nsm_row_10 (global.get $nsm_frame_13_10))
      (global.set $nsm_row_11 (global.get $nsm_frame_13_11))
      (global.set $nsm_row_12 (global.get $nsm_frame_13_12))
      (global.set $nsm_row_13 (global.get $nsm_frame_13_13))
      (global.set $nsm_row_14 (global.get $nsm_frame_13_14))
      (global.set $nsm_row_15 (global.get $nsm_frame_13_15))
      (global.set $nsm_row_16 (global.get $nsm_frame_13_16))
      (global.set $nsm_row_1 (i32.const 12))
      (global.set $nsm_row_15 (i32.load (global.get $reg_base)))
      (global.set $nsm_depth (i32.sub (global.get $nsm_depth) (i32.const 1)))
      (call $nsm_emit) (return)))
    (if (i32.eq (global.get $nsm_depth) (i32.const 15)) (then
      (if (i32.ne (global.get $current_thread_id) (global.get $nsm_frame_14_3))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (if (i32.lt_u (local.get $esp) (global.get $nsm_frame_14_esp)) (then (return)))
      (if (i32.or (i32.ne (local.get $esp) (global.get $nsm_frame_14_esp))
                  (i32.ne (local.get $ret) (global.get $nsm_frame_14_ret)))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (global.set $nsm_row_0 (global.get $nsm_frame_14_0))
      (global.set $nsm_row_1 (global.get $nsm_frame_14_1))
      (global.set $nsm_row_2 (global.get $nsm_frame_14_2))
      (global.set $nsm_row_3 (global.get $nsm_frame_14_3))
      (global.set $nsm_row_4 (global.get $nsm_frame_14_4))
      (global.set $nsm_row_5 (global.get $nsm_frame_14_5))
      (global.set $nsm_row_6 (global.get $nsm_frame_14_6))
      (global.set $nsm_row_7 (global.get $nsm_frame_14_7))
      (global.set $nsm_row_8 (global.get $nsm_frame_14_8))
      (global.set $nsm_row_9 (global.get $nsm_frame_14_9))
      (global.set $nsm_row_10 (global.get $nsm_frame_14_10))
      (global.set $nsm_row_11 (global.get $nsm_frame_14_11))
      (global.set $nsm_row_12 (global.get $nsm_frame_14_12))
      (global.set $nsm_row_13 (global.get $nsm_frame_14_13))
      (global.set $nsm_row_14 (global.get $nsm_frame_14_14))
      (global.set $nsm_row_15 (global.get $nsm_frame_14_15))
      (global.set $nsm_row_16 (global.get $nsm_frame_14_16))
      (global.set $nsm_row_1 (i32.const 12))
      (global.set $nsm_row_15 (i32.load (global.get $reg_base)))
      (global.set $nsm_depth (i32.sub (global.get $nsm_depth) (i32.const 1)))
      (call $nsm_emit) (return)))
    (if (i32.eq (global.get $nsm_depth) (i32.const 16)) (then
      (if (i32.ne (global.get $current_thread_id) (global.get $nsm_frame_15_3))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (if (i32.lt_u (local.get $esp) (global.get $nsm_frame_15_esp)) (then (return)))
      (if (i32.or (i32.ne (local.get $esp) (global.get $nsm_frame_15_esp))
                  (i32.ne (local.get $ret) (global.get $nsm_frame_15_ret)))
        (then (call $nsm_fail (i32.const 3)) (return)))
      (global.set $nsm_row_0 (global.get $nsm_frame_15_0))
      (global.set $nsm_row_1 (global.get $nsm_frame_15_1))
      (global.set $nsm_row_2 (global.get $nsm_frame_15_2))
      (global.set $nsm_row_3 (global.get $nsm_frame_15_3))
      (global.set $nsm_row_4 (global.get $nsm_frame_15_4))
      (global.set $nsm_row_5 (global.get $nsm_frame_15_5))
      (global.set $nsm_row_6 (global.get $nsm_frame_15_6))
      (global.set $nsm_row_7 (global.get $nsm_frame_15_7))
      (global.set $nsm_row_8 (global.get $nsm_frame_15_8))
      (global.set $nsm_row_9 (global.get $nsm_frame_15_9))
      (global.set $nsm_row_10 (global.get $nsm_frame_15_10))
      (global.set $nsm_row_11 (global.get $nsm_frame_15_11))
      (global.set $nsm_row_12 (global.get $nsm_frame_15_12))
      (global.set $nsm_row_13 (global.get $nsm_frame_15_13))
      (global.set $nsm_row_14 (global.get $nsm_frame_15_14))
      (global.set $nsm_row_15 (global.get $nsm_frame_15_15))
      (global.set $nsm_row_16 (global.get $nsm_frame_15_16))
      (global.set $nsm_row_1 (i32.const 12))
      (global.set $nsm_row_15 (i32.load (global.get $reg_base)))
      (global.set $nsm_depth (i32.sub (global.get $nsm_depth) (i32.const 1)))
      (call $nsm_emit) (return)))
  )
  (func (export "native_user_causal_abi") (result i32) (i32.const 1))
  (func (export "native_user_clock_requested") (result i32) (global.get $nuc_clock_requested))
  (func (export "native_user_causal_arm") (param $lo i32) (param $hi i32)
    (global.set $nuc_armed (i32.const 0))
    (global.set $nsm_mode (i32.const 0)) (global.set $nsm_depth (i32.const 0))
    (global.set $nsm_omitted (i32.const 0)) (global.set $nsm_uncaptured (i32.const 0))
    (global.set $nsm_failure (i32.const 0)) (global.set $nsm_id (i32.const 0))
    (global.set $nsm_last_id (i32.const 0)) (global.set $nsm_last_ptr (i32.const 0))
    (global.set $nuc_nonce_lo (local.get $lo)) (global.set $nuc_nonce_hi (local.get $hi))
    (global.set $nuc_count (i32.const 0)) (global.set $nuc_sequence (i32.const 0))
    (global.set $nuc_overflow (i32.const 0))
    (global.set $nuc_armed (i32.const 1)))
  (func (export "native_user_causal_cancel") (global.set $nuc_armed (i32.const 0)))
  (func (export "native_user_causal_drain") (global.set $nuc_count (i32.const 0)))
  (func (export "native_user_causal_status") (param $field i32) (result i32)
    (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_armed))))
    (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_nonce_lo))))
    (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_nonce_hi))))
    (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_count))))
    (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_sequence))))
    (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_overflow))))
    (i32.const 0))
  (func (export "native_user_causal_get") (param $slot i32) (param $field i32) (result i32)
    (if (i32.eq (local.get $slot) (i32.const 0)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_0_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_0_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_0_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_0_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_0_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_0_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_0_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_0_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_0_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_0_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_0_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_0_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_0_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_0_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_0_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_0_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_0_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 1)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_1_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_1_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_1_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_1_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_1_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_1_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_1_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_1_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_1_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_1_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_1_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_1_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_1_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_1_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_1_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_1_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_1_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 2)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_2_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_2_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_2_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_2_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_2_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_2_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_2_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_2_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_2_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_2_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_2_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_2_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_2_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_2_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_2_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_2_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_2_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 3)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_3_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_3_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_3_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_3_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_3_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_3_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_3_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_3_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_3_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_3_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_3_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_3_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_3_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_3_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_3_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_3_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_3_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 4)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_4_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_4_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_4_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_4_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_4_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_4_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_4_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_4_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_4_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_4_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_4_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_4_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_4_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_4_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_4_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_4_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_4_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 5)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_5_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_5_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_5_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_5_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_5_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_5_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_5_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_5_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_5_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_5_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_5_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_5_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_5_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_5_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_5_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_5_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_5_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 6)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_6_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_6_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_6_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_6_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_6_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_6_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_6_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_6_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_6_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_6_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_6_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_6_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_6_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_6_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_6_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_6_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_6_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 7)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_7_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_7_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_7_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_7_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_7_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_7_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_7_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_7_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_7_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_7_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_7_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_7_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_7_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_7_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_7_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_7_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_7_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 8)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_8_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_8_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_8_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_8_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_8_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_8_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_8_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_8_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_8_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_8_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_8_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_8_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_8_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_8_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_8_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_8_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_8_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 9)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_9_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_9_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_9_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_9_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_9_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_9_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_9_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_9_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_9_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_9_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_9_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_9_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_9_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_9_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_9_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_9_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_9_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 10)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_10_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_10_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_10_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_10_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_10_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_10_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_10_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_10_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_10_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_10_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_10_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_10_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_10_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_10_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_10_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_10_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_10_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 11)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_11_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_11_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_11_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_11_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_11_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_11_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_11_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_11_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_11_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_11_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_11_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_11_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_11_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_11_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_11_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_11_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_11_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 12)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_12_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_12_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_12_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_12_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_12_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_12_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_12_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_12_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_12_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_12_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_12_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_12_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_12_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_12_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_12_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_12_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_12_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 13)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_13_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_13_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_13_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_13_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_13_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_13_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_13_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_13_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_13_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_13_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_13_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_13_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_13_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_13_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_13_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_13_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_13_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 14)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_14_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_14_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_14_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_14_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_14_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_14_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_14_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_14_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_14_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_14_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_14_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_14_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_14_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_14_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_14_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_14_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_14_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 15)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_15_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_15_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_15_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_15_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_15_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_15_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_15_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_15_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_15_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_15_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_15_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_15_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_15_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_15_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_15_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_15_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_15_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 16)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_16_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_16_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_16_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_16_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_16_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_16_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_16_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_16_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_16_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_16_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_16_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_16_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_16_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_16_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_16_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_16_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_16_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 17)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_17_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_17_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_17_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_17_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_17_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_17_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_17_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_17_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_17_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_17_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_17_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_17_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_17_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_17_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_17_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_17_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_17_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 18)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_18_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_18_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_18_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_18_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_18_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_18_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_18_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_18_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_18_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_18_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_18_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_18_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_18_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_18_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_18_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_18_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_18_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 19)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_19_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_19_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_19_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_19_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_19_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_19_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_19_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_19_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_19_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_19_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_19_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_19_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_19_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_19_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_19_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_19_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_19_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 20)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_20_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_20_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_20_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_20_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_20_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_20_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_20_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_20_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_20_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_20_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_20_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_20_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_20_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_20_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_20_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_20_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_20_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 21)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_21_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_21_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_21_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_21_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_21_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_21_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_21_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_21_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_21_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_21_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_21_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_21_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_21_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_21_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_21_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_21_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_21_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 22)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_22_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_22_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_22_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_22_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_22_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_22_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_22_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_22_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_22_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_22_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_22_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_22_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_22_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_22_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_22_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_22_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_22_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 23)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_23_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_23_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_23_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_23_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_23_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_23_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_23_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_23_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_23_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_23_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_23_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_23_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_23_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_23_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_23_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_23_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_23_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 24)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_24_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_24_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_24_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_24_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_24_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_24_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_24_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_24_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_24_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_24_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_24_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_24_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_24_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_24_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_24_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_24_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_24_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 25)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_25_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_25_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_25_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_25_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_25_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_25_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_25_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_25_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_25_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_25_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_25_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_25_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_25_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_25_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_25_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_25_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_25_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 26)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_26_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_26_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_26_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_26_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_26_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_26_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_26_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_26_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_26_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_26_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_26_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_26_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_26_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_26_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_26_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_26_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_26_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 27)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_27_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_27_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_27_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_27_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_27_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_27_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_27_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_27_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_27_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_27_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_27_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_27_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_27_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_27_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_27_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_27_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_27_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 28)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_28_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_28_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_28_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_28_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_28_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_28_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_28_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_28_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_28_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_28_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_28_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_28_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_28_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_28_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_28_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_28_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_28_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 29)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_29_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_29_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_29_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_29_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_29_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_29_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_29_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_29_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_29_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_29_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_29_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_29_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_29_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_29_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_29_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_29_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_29_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 30)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_30_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_30_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_30_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_30_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_30_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_30_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_30_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_30_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_30_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_30_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_30_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_30_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_30_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_30_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_30_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_30_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_30_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 31)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_31_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_31_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_31_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_31_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_31_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_31_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_31_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_31_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_31_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_31_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_31_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_31_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_31_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_31_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_31_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_31_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_31_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 32)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_32_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_32_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_32_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_32_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_32_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_32_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_32_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_32_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_32_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_32_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_32_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_32_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_32_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_32_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_32_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_32_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_32_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 33)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_33_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_33_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_33_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_33_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_33_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_33_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_33_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_33_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_33_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_33_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_33_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_33_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_33_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_33_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_33_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_33_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_33_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 34)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_34_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_34_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_34_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_34_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_34_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_34_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_34_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_34_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_34_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_34_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_34_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_34_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_34_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_34_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_34_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_34_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_34_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 35)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_35_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_35_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_35_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_35_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_35_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_35_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_35_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_35_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_35_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_35_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_35_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_35_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_35_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_35_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_35_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_35_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_35_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 36)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_36_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_36_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_36_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_36_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_36_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_36_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_36_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_36_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_36_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_36_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_36_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_36_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_36_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_36_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_36_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_36_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_36_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 37)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_37_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_37_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_37_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_37_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_37_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_37_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_37_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_37_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_37_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_37_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_37_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_37_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_37_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_37_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_37_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_37_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_37_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 38)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_38_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_38_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_38_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_38_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_38_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_38_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_38_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_38_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_38_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_38_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_38_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_38_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_38_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_38_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_38_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_38_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_38_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 39)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_39_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_39_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_39_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_39_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_39_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_39_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_39_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_39_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_39_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_39_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_39_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_39_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_39_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_39_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_39_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_39_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_39_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 40)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_40_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_40_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_40_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_40_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_40_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_40_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_40_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_40_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_40_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_40_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_40_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_40_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_40_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_40_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_40_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_40_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_40_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 41)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_41_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_41_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_41_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_41_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_41_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_41_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_41_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_41_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_41_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_41_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_41_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_41_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_41_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_41_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_41_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_41_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_41_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 42)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_42_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_42_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_42_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_42_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_42_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_42_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_42_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_42_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_42_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_42_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_42_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_42_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_42_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_42_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_42_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_42_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_42_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 43)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_43_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_43_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_43_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_43_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_43_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_43_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_43_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_43_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_43_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_43_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_43_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_43_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_43_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_43_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_43_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_43_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_43_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 44)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_44_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_44_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_44_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_44_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_44_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_44_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_44_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_44_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_44_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_44_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_44_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_44_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_44_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_44_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_44_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_44_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_44_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 45)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_45_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_45_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_45_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_45_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_45_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_45_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_45_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_45_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_45_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_45_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_45_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_45_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_45_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_45_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_45_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_45_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_45_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 46)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_46_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_46_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_46_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_46_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_46_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_46_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_46_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_46_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_46_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_46_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_46_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_46_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_46_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_46_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_46_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_46_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_46_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 47)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_47_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_47_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_47_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_47_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_47_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_47_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_47_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_47_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_47_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_47_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_47_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_47_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_47_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_47_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_47_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_47_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_47_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 48)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_48_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_48_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_48_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_48_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_48_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_48_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_48_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_48_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_48_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_48_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_48_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_48_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_48_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_48_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_48_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_48_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_48_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 49)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_49_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_49_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_49_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_49_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_49_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_49_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_49_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_49_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_49_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_49_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_49_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_49_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_49_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_49_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_49_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_49_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_49_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 50)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_50_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_50_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_50_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_50_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_50_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_50_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_50_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_50_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_50_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_50_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_50_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_50_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_50_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_50_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_50_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_50_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_50_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 51)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_51_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_51_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_51_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_51_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_51_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_51_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_51_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_51_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_51_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_51_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_51_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_51_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_51_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_51_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_51_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_51_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_51_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 52)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_52_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_52_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_52_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_52_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_52_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_52_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_52_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_52_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_52_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_52_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_52_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_52_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_52_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_52_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_52_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_52_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_52_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 53)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_53_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_53_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_53_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_53_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_53_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_53_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_53_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_53_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_53_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_53_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_53_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_53_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_53_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_53_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_53_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_53_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_53_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 54)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_54_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_54_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_54_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_54_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_54_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_54_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_54_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_54_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_54_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_54_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_54_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_54_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_54_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_54_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_54_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_54_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_54_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 55)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_55_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_55_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_55_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_55_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_55_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_55_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_55_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_55_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_55_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_55_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_55_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_55_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_55_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_55_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_55_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_55_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_55_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 56)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_56_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_56_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_56_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_56_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_56_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_56_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_56_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_56_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_56_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_56_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_56_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_56_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_56_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_56_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_56_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_56_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_56_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 57)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_57_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_57_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_57_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_57_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_57_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_57_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_57_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_57_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_57_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_57_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_57_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_57_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_57_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_57_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_57_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_57_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_57_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 58)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_58_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_58_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_58_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_58_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_58_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_58_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_58_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_58_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_58_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_58_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_58_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_58_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_58_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_58_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_58_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_58_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_58_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 59)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_59_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_59_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_59_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_59_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_59_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_59_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_59_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_59_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_59_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_59_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_59_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_59_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_59_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_59_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_59_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_59_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_59_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 60)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_60_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_60_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_60_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_60_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_60_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_60_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_60_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_60_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_60_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_60_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_60_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_60_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_60_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_60_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_60_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_60_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_60_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 61)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_61_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_61_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_61_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_61_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_61_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_61_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_61_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_61_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_61_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_61_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_61_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_61_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_61_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_61_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_61_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_61_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_61_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 62)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_62_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_62_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_62_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_62_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_62_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_62_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_62_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_62_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_62_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_62_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_62_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_62_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_62_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_62_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_62_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_62_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_62_16))))
    ))
    (if (i32.eq (local.get $slot) (i32.const 63)) (then
      (if (i32.eq (local.get $field) (i32.const 0)) (then (return (global.get $nuc_63_0))))
      (if (i32.eq (local.get $field) (i32.const 1)) (then (return (global.get $nuc_63_1))))
      (if (i32.eq (local.get $field) (i32.const 2)) (then (return (global.get $nuc_63_2))))
      (if (i32.eq (local.get $field) (i32.const 3)) (then (return (global.get $nuc_63_3))))
      (if (i32.eq (local.get $field) (i32.const 4)) (then (return (global.get $nuc_63_4))))
      (if (i32.eq (local.get $field) (i32.const 5)) (then (return (global.get $nuc_63_5))))
      (if (i32.eq (local.get $field) (i32.const 6)) (then (return (global.get $nuc_63_6))))
      (if (i32.eq (local.get $field) (i32.const 7)) (then (return (global.get $nuc_63_7))))
      (if (i32.eq (local.get $field) (i32.const 8)) (then (return (global.get $nuc_63_8))))
      (if (i32.eq (local.get $field) (i32.const 9)) (then (return (global.get $nuc_63_9))))
      (if (i32.eq (local.get $field) (i32.const 10)) (then (return (global.get $nuc_63_10))))
      (if (i32.eq (local.get $field) (i32.const 11)) (then (return (global.get $nuc_63_11))))
      (if (i32.eq (local.get $field) (i32.const 12)) (then (return (global.get $nuc_63_12))))
      (if (i32.eq (local.get $field) (i32.const 13)) (then (return (global.get $nuc_63_13))))
      (if (i32.eq (local.get $field) (i32.const 14)) (then (return (global.get $nuc_63_14))))
      (if (i32.eq (local.get $field) (i32.const 15)) (then (return (global.get $nuc_63_15))))
      (if (i32.eq (local.get $field) (i32.const 16)) (then (return (global.get $nuc_63_16))))
    ))
    (i32.const 0))
  (func $native_user_event (param $event i32) (param $detail i32)
    (local $time i32)
    (if (i32.eqz (global.get $nuc_armed)) (then (return)))
    ;; Selected mode omits polling before the native capacity/clock doorbell.
    (if (i32.and (global.get $nsm_mode) (i32.lt_u (local.get $event) (i32.const 9)))
      (then (call $nsm_omit) (return)))
    (if (i32.ge_u (global.get $nuc_count) (i32.const 64))
      (then (global.set $nuc_overflow (i32.const 1))
        (global.set $nuc_armed (i32.const 0)) (return)))
    (global.set $nuc_clock_requested (i32.const 1))
    (local.set $time (call $host_real_time_ms))
    (global.set $nuc_clock_requested (i32.const 0))
    ;; Expiry/cancel during the diagnostic import cannot publish a new record.
    (if (i32.eqz (global.get $nuc_armed)) (then (return)))
    (global.set $nuc_sequence (i32.add (global.get $nuc_sequence) (i32.const 1)))
    (if (i32.eq (global.get $nuc_count) (i32.const 0)) (then
      (global.set $nuc_0_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_0_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_0_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_0_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_0_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_0_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_0_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_0_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_0_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_0_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_0_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_0_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_0_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_0_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_0_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_0_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_0_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 1)) (then
      (global.set $nuc_1_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_1_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_1_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_1_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_1_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_1_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_1_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_1_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_1_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_1_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_1_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_1_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_1_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_1_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_1_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_1_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_1_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 2)) (then
      (global.set $nuc_2_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_2_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_2_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_2_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_2_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_2_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_2_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_2_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_2_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_2_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_2_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_2_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_2_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_2_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_2_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_2_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_2_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 3)) (then
      (global.set $nuc_3_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_3_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_3_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_3_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_3_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_3_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_3_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_3_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_3_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_3_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_3_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_3_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_3_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_3_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_3_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_3_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_3_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 4)) (then
      (global.set $nuc_4_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_4_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_4_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_4_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_4_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_4_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_4_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_4_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_4_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_4_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_4_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_4_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_4_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_4_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_4_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_4_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_4_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 5)) (then
      (global.set $nuc_5_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_5_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_5_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_5_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_5_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_5_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_5_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_5_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_5_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_5_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_5_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_5_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_5_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_5_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_5_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_5_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_5_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 6)) (then
      (global.set $nuc_6_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_6_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_6_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_6_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_6_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_6_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_6_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_6_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_6_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_6_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_6_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_6_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_6_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_6_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_6_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_6_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_6_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 7)) (then
      (global.set $nuc_7_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_7_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_7_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_7_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_7_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_7_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_7_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_7_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_7_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_7_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_7_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_7_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_7_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_7_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_7_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_7_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_7_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 8)) (then
      (global.set $nuc_8_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_8_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_8_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_8_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_8_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_8_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_8_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_8_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_8_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_8_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_8_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_8_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_8_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_8_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_8_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_8_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_8_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 9)) (then
      (global.set $nuc_9_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_9_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_9_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_9_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_9_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_9_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_9_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_9_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_9_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_9_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_9_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_9_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_9_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_9_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_9_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_9_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_9_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 10)) (then
      (global.set $nuc_10_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_10_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_10_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_10_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_10_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_10_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_10_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_10_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_10_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_10_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_10_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_10_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_10_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_10_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_10_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_10_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_10_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 11)) (then
      (global.set $nuc_11_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_11_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_11_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_11_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_11_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_11_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_11_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_11_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_11_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_11_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_11_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_11_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_11_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_11_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_11_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_11_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_11_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 12)) (then
      (global.set $nuc_12_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_12_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_12_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_12_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_12_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_12_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_12_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_12_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_12_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_12_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_12_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_12_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_12_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_12_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_12_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_12_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_12_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 13)) (then
      (global.set $nuc_13_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_13_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_13_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_13_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_13_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_13_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_13_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_13_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_13_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_13_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_13_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_13_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_13_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_13_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_13_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_13_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_13_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 14)) (then
      (global.set $nuc_14_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_14_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_14_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_14_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_14_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_14_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_14_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_14_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_14_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_14_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_14_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_14_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_14_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_14_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_14_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_14_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_14_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 15)) (then
      (global.set $nuc_15_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_15_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_15_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_15_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_15_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_15_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_15_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_15_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_15_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_15_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_15_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_15_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_15_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_15_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_15_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_15_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_15_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 16)) (then
      (global.set $nuc_16_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_16_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_16_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_16_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_16_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_16_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_16_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_16_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_16_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_16_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_16_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_16_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_16_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_16_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_16_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_16_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_16_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 17)) (then
      (global.set $nuc_17_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_17_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_17_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_17_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_17_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_17_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_17_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_17_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_17_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_17_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_17_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_17_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_17_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_17_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_17_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_17_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_17_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 18)) (then
      (global.set $nuc_18_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_18_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_18_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_18_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_18_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_18_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_18_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_18_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_18_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_18_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_18_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_18_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_18_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_18_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_18_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_18_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_18_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 19)) (then
      (global.set $nuc_19_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_19_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_19_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_19_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_19_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_19_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_19_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_19_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_19_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_19_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_19_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_19_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_19_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_19_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_19_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_19_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_19_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 20)) (then
      (global.set $nuc_20_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_20_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_20_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_20_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_20_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_20_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_20_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_20_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_20_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_20_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_20_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_20_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_20_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_20_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_20_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_20_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_20_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 21)) (then
      (global.set $nuc_21_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_21_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_21_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_21_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_21_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_21_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_21_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_21_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_21_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_21_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_21_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_21_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_21_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_21_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_21_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_21_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_21_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 22)) (then
      (global.set $nuc_22_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_22_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_22_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_22_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_22_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_22_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_22_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_22_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_22_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_22_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_22_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_22_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_22_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_22_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_22_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_22_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_22_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 23)) (then
      (global.set $nuc_23_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_23_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_23_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_23_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_23_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_23_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_23_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_23_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_23_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_23_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_23_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_23_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_23_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_23_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_23_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_23_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_23_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 24)) (then
      (global.set $nuc_24_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_24_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_24_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_24_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_24_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_24_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_24_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_24_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_24_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_24_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_24_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_24_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_24_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_24_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_24_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_24_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_24_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 25)) (then
      (global.set $nuc_25_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_25_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_25_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_25_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_25_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_25_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_25_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_25_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_25_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_25_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_25_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_25_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_25_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_25_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_25_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_25_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_25_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 26)) (then
      (global.set $nuc_26_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_26_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_26_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_26_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_26_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_26_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_26_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_26_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_26_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_26_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_26_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_26_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_26_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_26_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_26_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_26_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_26_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 27)) (then
      (global.set $nuc_27_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_27_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_27_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_27_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_27_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_27_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_27_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_27_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_27_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_27_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_27_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_27_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_27_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_27_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_27_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_27_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_27_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 28)) (then
      (global.set $nuc_28_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_28_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_28_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_28_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_28_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_28_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_28_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_28_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_28_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_28_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_28_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_28_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_28_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_28_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_28_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_28_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_28_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 29)) (then
      (global.set $nuc_29_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_29_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_29_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_29_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_29_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_29_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_29_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_29_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_29_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_29_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_29_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_29_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_29_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_29_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_29_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_29_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_29_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 30)) (then
      (global.set $nuc_30_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_30_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_30_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_30_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_30_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_30_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_30_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_30_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_30_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_30_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_30_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_30_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_30_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_30_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_30_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_30_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_30_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 31)) (then
      (global.set $nuc_31_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_31_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_31_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_31_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_31_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_31_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_31_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_31_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_31_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_31_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_31_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_31_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_31_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_31_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_31_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_31_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_31_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 32)) (then
      (global.set $nuc_32_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_32_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_32_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_32_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_32_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_32_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_32_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_32_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_32_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_32_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_32_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_32_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_32_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_32_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_32_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_32_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_32_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 33)) (then
      (global.set $nuc_33_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_33_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_33_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_33_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_33_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_33_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_33_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_33_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_33_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_33_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_33_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_33_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_33_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_33_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_33_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_33_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_33_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 34)) (then
      (global.set $nuc_34_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_34_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_34_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_34_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_34_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_34_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_34_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_34_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_34_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_34_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_34_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_34_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_34_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_34_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_34_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_34_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_34_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 35)) (then
      (global.set $nuc_35_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_35_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_35_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_35_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_35_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_35_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_35_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_35_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_35_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_35_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_35_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_35_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_35_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_35_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_35_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_35_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_35_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 36)) (then
      (global.set $nuc_36_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_36_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_36_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_36_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_36_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_36_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_36_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_36_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_36_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_36_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_36_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_36_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_36_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_36_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_36_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_36_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_36_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 37)) (then
      (global.set $nuc_37_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_37_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_37_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_37_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_37_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_37_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_37_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_37_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_37_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_37_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_37_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_37_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_37_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_37_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_37_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_37_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_37_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 38)) (then
      (global.set $nuc_38_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_38_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_38_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_38_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_38_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_38_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_38_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_38_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_38_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_38_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_38_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_38_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_38_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_38_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_38_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_38_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_38_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 39)) (then
      (global.set $nuc_39_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_39_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_39_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_39_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_39_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_39_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_39_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_39_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_39_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_39_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_39_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_39_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_39_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_39_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_39_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_39_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_39_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 40)) (then
      (global.set $nuc_40_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_40_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_40_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_40_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_40_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_40_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_40_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_40_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_40_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_40_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_40_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_40_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_40_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_40_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_40_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_40_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_40_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 41)) (then
      (global.set $nuc_41_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_41_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_41_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_41_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_41_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_41_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_41_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_41_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_41_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_41_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_41_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_41_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_41_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_41_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_41_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_41_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_41_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 42)) (then
      (global.set $nuc_42_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_42_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_42_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_42_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_42_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_42_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_42_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_42_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_42_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_42_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_42_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_42_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_42_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_42_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_42_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_42_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_42_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 43)) (then
      (global.set $nuc_43_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_43_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_43_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_43_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_43_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_43_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_43_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_43_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_43_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_43_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_43_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_43_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_43_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_43_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_43_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_43_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_43_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 44)) (then
      (global.set $nuc_44_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_44_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_44_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_44_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_44_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_44_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_44_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_44_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_44_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_44_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_44_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_44_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_44_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_44_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_44_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_44_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_44_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 45)) (then
      (global.set $nuc_45_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_45_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_45_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_45_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_45_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_45_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_45_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_45_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_45_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_45_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_45_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_45_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_45_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_45_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_45_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_45_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_45_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 46)) (then
      (global.set $nuc_46_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_46_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_46_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_46_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_46_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_46_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_46_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_46_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_46_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_46_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_46_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_46_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_46_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_46_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_46_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_46_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_46_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 47)) (then
      (global.set $nuc_47_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_47_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_47_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_47_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_47_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_47_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_47_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_47_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_47_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_47_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_47_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_47_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_47_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_47_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_47_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_47_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_47_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 48)) (then
      (global.set $nuc_48_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_48_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_48_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_48_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_48_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_48_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_48_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_48_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_48_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_48_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_48_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_48_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_48_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_48_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_48_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_48_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_48_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 49)) (then
      (global.set $nuc_49_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_49_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_49_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_49_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_49_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_49_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_49_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_49_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_49_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_49_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_49_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_49_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_49_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_49_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_49_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_49_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_49_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 50)) (then
      (global.set $nuc_50_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_50_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_50_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_50_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_50_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_50_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_50_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_50_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_50_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_50_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_50_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_50_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_50_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_50_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_50_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_50_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_50_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 51)) (then
      (global.set $nuc_51_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_51_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_51_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_51_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_51_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_51_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_51_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_51_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_51_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_51_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_51_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_51_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_51_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_51_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_51_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_51_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_51_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 52)) (then
      (global.set $nuc_52_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_52_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_52_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_52_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_52_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_52_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_52_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_52_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_52_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_52_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_52_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_52_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_52_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_52_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_52_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_52_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_52_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 53)) (then
      (global.set $nuc_53_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_53_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_53_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_53_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_53_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_53_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_53_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_53_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_53_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_53_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_53_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_53_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_53_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_53_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_53_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_53_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_53_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 54)) (then
      (global.set $nuc_54_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_54_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_54_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_54_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_54_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_54_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_54_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_54_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_54_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_54_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_54_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_54_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_54_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_54_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_54_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_54_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_54_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 55)) (then
      (global.set $nuc_55_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_55_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_55_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_55_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_55_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_55_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_55_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_55_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_55_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_55_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_55_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_55_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_55_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_55_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_55_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_55_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_55_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 56)) (then
      (global.set $nuc_56_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_56_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_56_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_56_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_56_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_56_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_56_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_56_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_56_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_56_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_56_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_56_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_56_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_56_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_56_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_56_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_56_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 57)) (then
      (global.set $nuc_57_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_57_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_57_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_57_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_57_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_57_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_57_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_57_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_57_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_57_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_57_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_57_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_57_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_57_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_57_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_57_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_57_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 58)) (then
      (global.set $nuc_58_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_58_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_58_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_58_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_58_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_58_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_58_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_58_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_58_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_58_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_58_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_58_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_58_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_58_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_58_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_58_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_58_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 59)) (then
      (global.set $nuc_59_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_59_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_59_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_59_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_59_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_59_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_59_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_59_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_59_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_59_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_59_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_59_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_59_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_59_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_59_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_59_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_59_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 60)) (then
      (global.set $nuc_60_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_60_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_60_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_60_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_60_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_60_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_60_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_60_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_60_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_60_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_60_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_60_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_60_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_60_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_60_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_60_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_60_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 61)) (then
      (global.set $nuc_61_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_61_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_61_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_61_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_61_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_61_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_61_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_61_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_61_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_61_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_61_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_61_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_61_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_61_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_61_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_61_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_61_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 62)) (then
      (global.set $nuc_62_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_62_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_62_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_62_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_62_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_62_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_62_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_62_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_62_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_62_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_62_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_62_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_62_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_62_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_62_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_62_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_62_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (if (i32.eq (global.get $nuc_count) (i32.const 63)) (then
      (global.set $nuc_63_0 (select (global.get $nsm_row_0) (global.get $nuc_sequence) (global.get $nsm_mode)))
      (global.set $nuc_63_1 (select (global.get $nsm_row_1) (local.get $event) (global.get $nsm_mode)))
      (global.set $nuc_63_2 (select (global.get $nsm_row_2) (global.get $nuc_api) (global.get $nsm_mode)))
      (global.set $nuc_63_3 (select (global.get $nsm_row_3) (global.get $current_thread_id) (global.get $nsm_mode)))
      (global.set $nuc_63_4 (select (global.get $nsm_row_4) (global.get $nuc_filter) (global.get $nsm_mode)))
      (global.set $nuc_63_5 (select (global.get $nsm_row_5) (global.get $nuc_min) (global.get $nsm_mode)))
      (global.set $nuc_63_6 (select (global.get $nsm_row_6) (global.get $nuc_max) (global.get $nsm_mode)))
      (global.set $nuc_63_7 (select (global.get $nsm_row_7) (global.get $nuc_remove) (global.get $nsm_mode)))
      (global.set $nuc_63_8 (select (global.get $nsm_row_8) (global.get $pending_input_packed) (global.get $nsm_mode)))
      (global.set $nuc_63_9 (select (global.get $nsm_row_9) (global.get $pending_input_token) (global.get $nsm_mode)))
      (global.set $nuc_63_10 (select (global.get $nsm_row_10) (global.get $input_return_token) (global.get $nsm_mode)))
      (global.set $nuc_63_11 (select (global.get $nsm_row_11) (global.get $yield_reason) (global.get $nsm_mode)))
      (global.set $nuc_63_12 (select (global.get $nsm_row_12) (global.get $yield_flag) (global.get $nsm_mode)))
      (global.set $nuc_63_13 (select (global.get $nsm_row_13) (i32.load (global.get $reg_base)) (global.get $nsm_mode)))
      (global.set $nuc_63_14 (select (global.get $nsm_row_14) (local.get $time) (global.get $nsm_mode)))
      (global.set $nuc_63_15 (select (global.get $nsm_row_15) (local.get $detail) (global.get $nsm_mode)))
      (global.set $nuc_63_16 (select (global.get $nsm_row_16) (global.get $post_queue_count) (global.get $nsm_mode)))
    ))
    (global.set $nuc_count (i32.add (global.get $nuc_count) (i32.const 1)))
    ;; The existing clock import doubles as an opt-in owning-Worker drain
    ;; doorbell. The completed native record is visible before USER continues,
    ;; including cache-only paths followed by an arbitrarily busy guest slice.
    (global.set $nuc_clock_requested (i32.const 2))
    (drop (call $host_real_time_ms))
    (global.set $nuc_clock_requested (i32.const 0)))
  (func $native_user_begin (param $api i32) (param $filter i32) (param $min i32) (param $max i32) (param $remove i32)
    (if (i32.eqz (global.get $nuc_armed)) (then (return)))
    (global.set $nuc_api (local.get $api)) (global.set $nuc_filter (local.get $filter))
    (global.set $nuc_min (local.get $min)) (global.set $nuc_max (local.get $max))
    (global.set $nuc_remove (local.get $remove))
    (call $native_user_event (i32.const 1) (i32.const 0)))

  ;; Bounded opt-in observations of public USER calls, per WASM consumer.
  ;; Diagnostic only: never consulted by routing, readiness or acknowledgements.
  ;; Entry/handler return are separate identities. A redirected callback is not
  ;; reported as an application callback return. No private guest-state reads.
  (global $user_observe_budget (mut i32) (i32.const 0))
  (global $user_observe_sequence (mut i32) (i32.const 0))
  (global $user_observe_kind (mut i32) (i32.const 0))
  (global $user_observe_tid (mut i32) (i32.const 0))
  (global $user_observe_ptr (mut i32) (i32.const 0))
  (global $user_observe_filter (mut i32) (i32.const 0))
  (global $user_observe_min (mut i32) (i32.const 0))
  (global $user_observe_max (mut i32) (i32.const 0))
  (global $user_observe_remove (mut i32) (i32.const 0))
  (global $user_observe_sp (mut i32) (i32.const 0))
  (global $user_observe_ret (mut i32) (i32.const 0))
  (global $user_observe_done_sequence (mut i32) (i32.const 0))
  (global $user_observe_done_kind (mut i32) (i32.const 0))
  (global $user_observe_disposition (mut i32) (i32.const 0))
  (global $user_observe_result (mut i32) (i32.const 0))
  (global $user_observe_reason (mut i32) (i32.const 0))
  (global $user_observe_hwnd (mut i32) (i32.const 0))
  (global $user_observe_msg (mut i32) (i32.const 0))
  (global $user_observe_done_sp (mut i32) (i32.const 0))
  (global $user_observe_dispatch_hwnd (mut i32) (i32.const 0))
  (global $user_observe_dispatch_msg (mut i32) (i32.const 0))
  (global $user_observe_dispatch_sequence (mut i32) (i32.const 0))
  (func (export "set_user_pump_observation") (param $budget i32)
    (global.set $user_observe_budget
      (select (i32.const 4096) (local.get $budget) (i32.gt_u (local.get $budget) (i32.const 4096)))))
  (func (export "get_user_pump_observation") (param $field i32) (result i32)
    (if (result i32) (i32.eq (local.get $field) (i32.const 0)) (then (global.get $user_observe_sequence)) (else (if (result i32) (i32.eq (local.get $field) (i32.const 1)) (then (global.get $user_observe_kind)) (else (if (result i32) (i32.eq (local.get $field) (i32.const 2)) (then (global.get $user_observe_tid)) (else (if (result i32) (i32.eq (local.get $field) (i32.const 3)) (then (global.get $user_observe_ptr)) (else (if (result i32) (i32.eq (local.get $field) (i32.const 4)) (then (global.get $user_observe_filter)) (else (if (result i32) (i32.eq (local.get $field) (i32.const 5)) (then (global.get $user_observe_min)) (else (if (result i32) (i32.eq (local.get $field) (i32.const 6)) (then (global.get $user_observe_max)) (else (if (result i32) (i32.eq (local.get $field) (i32.const 7)) (then (global.get $user_observe_remove)) (else (if (result i32) (i32.eq (local.get $field) (i32.const 8)) (then (global.get $user_observe_sp)) (else (if (result i32) (i32.eq (local.get $field) (i32.const 9)) (then (global.get $user_observe_ret)) (else (if (result i32) (i32.eq (local.get $field) (i32.const 10)) (then (global.get $user_observe_done_sequence)) (else (if (result i32) (i32.eq (local.get $field) (i32.const 11)) (then (global.get $user_observe_done_kind)) (else (if (result i32) (i32.eq (local.get $field) (i32.const 12)) (then (global.get $user_observe_disposition)) (else (if (result i32) (i32.eq (local.get $field) (i32.const 13)) (then (global.get $user_observe_result)) (else (if (result i32) (i32.eq (local.get $field) (i32.const 14)) (then (global.get $user_observe_reason)) (else (if (result i32) (i32.eq (local.get $field) (i32.const 15)) (then (global.get $user_observe_hwnd)) (else (if (result i32) (i32.eq (local.get $field) (i32.const 16)) (then (global.get $user_observe_msg)) (else (if (result i32) (i32.eq (local.get $field) (i32.const 17)) (then (global.get $user_observe_done_sp)) (else (if (result i32) (i32.eq (local.get $field) (i32.const 18)) (then (global.get $user_observe_dispatch_hwnd)) (else (if (result i32) (i32.eq (local.get $field) (i32.const 19)) (then (global.get $user_observe_dispatch_msg)) (else (if (result i32) (i32.eq (local.get $field) (i32.const 20)) (then (global.get $user_observe_dispatch_sequence)) (else (i32.const 0))))))))))))))))))))))))))))))))))))))))))))
  (func $user_observe_begin (param $kind i32) (param $ptr i32)
      (param $filter i32) (param $min i32) (param $max i32) (param $remove i32) (result i32)
    (global.set $user_observe_budget (i32.sub (global.get $user_observe_budget) (i32.const 1)))
    (global.set $user_observe_sequence (i32.add (global.get $user_observe_sequence) (i32.const 1)))
    (global.set $user_observe_kind (local.get $kind))
    (global.set $user_observe_tid (global.get $current_thread_id))
    (global.set $user_observe_ptr (local.get $ptr))
    (global.set $user_observe_filter (local.get $filter))
    (global.set $user_observe_min (local.get $min))
    (global.set $user_observe_max (local.get $max))
    (global.set $user_observe_remove (local.get $remove))
    (global.set $user_observe_sp (i32.load offset=16 (global.get $reg_base)))
    (global.set $user_observe_ret (call $gl32 (global.get $user_observe_sp)))
    (global.get $user_observe_sequence))
  (func $user_observe_end (param $sequence i32) (param $kind i32)
      (param $ptr i32) (param $sp i32) (param $bytes i32)
    (global.set $user_observe_done_sequence (local.get $sequence))
    (global.set $user_observe_done_kind (local.get $kind))
    (global.set $user_observe_result (i32.load (global.get $reg_base)))
    (global.set $user_observe_reason (global.get $yield_reason))
    (global.set $user_observe_done_sp (i32.load offset=16 (global.get $reg_base)))
    (global.set $user_observe_disposition
      (if (result i32) (global.get $yield_flag) (then (i32.const 2))
        (else (if (result i32) (i32.eq (global.get $user_observe_done_sp) (i32.add (local.get $sp) (local.get $bytes)))
          (then (i32.const 1)) (else (i32.const 3))))))
    (global.set $user_observe_hwnd (i32.const 0))
    (global.set $user_observe_msg (i32.const 0))
    (if (i32.and (i32.eq (global.get $user_observe_disposition) (i32.const 1))
          (i32.ne (global.get $user_observe_result) (i32.const 0)))
      (then
        (global.set $user_observe_hwnd (call $gl32 (local.get $ptr)))
        (global.set $user_observe_msg (call $gl32 (i32.add (local.get $ptr) (i32.const 4)))))))

  ;; A token denotes one exact host edge. Only a successful USER
  ;; return by the native owner may acknowledge it. Callback redirections,
  ;; empty polls, and async state observations cannot produce this proof.
  (func $input_confirm_return (param $token i32) (param $ptr i32) (param $sp i32) (param $bytes i32) (param $kind i32) (param $remove i32)
    (if (i32.eqz (local.get $token)) (then (return)))
    (if (global.get $yield_flag) (then (return)))
    (if (i32.ne (i32.load offset=16 (global.get $reg_base))
          (i32.add (local.get $sp) (local.get $bytes))) (then (return)))
    (if (i32.ne (i32.load (global.get $reg_base)) (i32.const 1)) (then (return)))
    (if (i32.eqz (call $host_input_consumed (local.get $token)
          (global.get $current_thread_id) (local.get $ptr) (local.get $kind) (local.get $remove)))
      (then (i32.store (global.get $reg_base) (i32.const 0)))))

  ;; AdjustWindowRectEx may add a few non-client pixels to a RECT whose fields
  ;; started as CW_USEDEFAULT. SDL2 does exactly that before CreateWindowExW,
  ;; producing values such as 0x7ffffffc and 0x80000008. USER still treats
  ;; that narrow family as the default-position/default-size request.
  (func $is_cw_usedefault_value (param $v i32) (result i32)
    (i32.and
      (i32.ge_u (local.get $v) (i32.const 0x7fff0000))
      (i32.le_u (local.get $v) (i32.const 0x80010000))))

  ;; SDL keeps a window centered while changing its size. If its initial
  ;; logical bounds still carried CW_USEDEFAULT, that arithmetic produces a
  ;; coordinate narrowly around 0xc0000000 (for example 0xbffffec0 at 640px).
  ;; Treat only that sentinel-sized range as a centering request; ordinary
  ;; negative off-screen positions remain valid.
  (func $is_adjusted_center_coord (param $v i32) (result i32)
    (i32.and
      (i32.ge_u (local.get $v) (i32.const 0xbfff0000))
      (i32.le_u (local.get $v) (i32.const 0xc0010000))))

  ;; Guest scratch for the CREATESTRUCT (+0x00) and CBT_CREATEWND (+0x40) that
  ;; CreateWindowEx and CreateDialog hand to guest callbacks. It used to be
  ;; image_base+0x100, "in the DOS header": an EXE whose PE header starts low
  ;; keeps its data directories there, and Rayman 2 (e_lfanew 0xB0) lost its
  ;; export directory to the class-name pointer, so its sound DLL's
  ;; GetProcAddress on the EXE failed. One block per instance, so a guest
  ;; thread creating a window never rewrites another thread's CREATESTRUCT.
  (global $wnd_scratch_block (mut i32) (i32.const 0))
  (func $wnd_scratch (result i32)
    (if (i32.eqz (global.get $wnd_scratch_block))
      (then (global.set $wnd_scratch_block (call $heap_alloc (i32.const 0x50)))))
    (global.get $wnd_scratch_block))

  ;; Only an unowned application window consumes the process first-show choice.
  ;; Controls, owned dialogs and bare popup helpers must not steal it.
  (func $startup_show_eligible (param $style i32) (param $owner i32) (result i32)
    (i32.and (i32.eqz (local.get $owner))
      (i32.or
        (i32.eqz (i32.and (local.get $style) (i32.const 0xC0000000)))
        (i32.eq (i32.and (local.get $style) (i32.const 0xC0C00000))
                (i32.const 0x80C00000)))))

  (func $startup_show_select (param $style i32) (param $owner i32) (param $cmd i32) (result i32)
    (local $first i32)
    (if (call $startup_show_eligible (local.get $style) (local.get $owner))
      (then (local.set $first
        (i32.atomic.rmw.xchg offset=8 (global.get $STARTUP_SHOW_STATE) (i32.const 0)))))
    (if (i32.eq (local.get $cmd) (i32.const 10))
      (then (return (call $startup_show_value))))
    (if (i32.and
          (i32.ne (local.get $first) (i32.const 0))
          (i32.or (i32.eq (local.get $cmd) (i32.const 1))
                  (i32.eq (local.get $cmd) (i32.const 5))))
      (then (return (call $startup_show_value))))
    (local.get $cmd))

  (func $startup_show_activates (param $cmd i32) (result i32)
    (i32.or
      (i32.or (i32.eq (local.get $cmd) (i32.const 1)) (i32.eq (local.get $cmd) (i32.const 2)))
      (i32.or (i32.eq (local.get $cmd) (i32.const 3))
        (i32.or (i32.eq (local.get $cmd) (i32.const 5)) (i32.eq (local.get $cmd) (i32.const 9))))))

  ;; Commit an implicit show only after successful creation. The caller passes
  ;; its own saved HWND, never createwnd_saved_hwnd (which callbacks can replace).
  ;; Nothing is reserved before callbacks and abort never restores the latch:
  ;; a nested successful ShowWindow therefore owns its consumption permanently.
  (func $startup_create_show (param $hwnd i32)
    (local $style i32) (local $cmd i32)
    (if (i32.eqz (i32.atomic.load (global.get $STARTUP_SHOW_STATE)))
      (then (return)))
    (local.set $style (call $wnd_get_style (local.get $hwnd)))
    (if (i32.and
          (i32.ne (i32.and (local.get $style) (i32.const 0x10000000)) (i32.const 0))
          (call $startup_show_eligible (local.get $style) (call $wnd_get_owner (local.get $hwnd))))
      (then
        (local.set $cmd (call $startup_show_select
          (local.get $style) (call $wnd_get_owner (local.get $hwnd)) (i32.const 1)))
        (if (i32.eqz (local.get $cmd))
          (then (drop (call $wnd_set_style (local.get $hwnd)
            (i32.and (local.get $style) (i32.const 0xEFFFFFFF))))))
        (call $wnd_apply_show_state (local.get $hwnd) (local.get $cmd))
        (drop (call $host_show_window (local.get $hwnd) (local.get $cmd)))
        (if (i32.eq (local.get $hwnd) (global.get $main_hwnd))
          (then
            (global.set $createwnd_implicit_show
              (i32.and (i32.eqz (global.get $show_window_activated))
                       (call $startup_show_activates (local.get $cmd)))))))))

  ;; 67: CreateWindowExA
  (func $handle_CreateWindowExA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $tmp i32) (local $v i32) (local $i i32) (local $menu_id i32) (local $parent_hwnd i32) (local $hwnd i32)
    (local $win_x i32) (local $win_y i32) (local $win_cx i32) (local $win_cy i32)
    (local $host_win_x i32) (local $host_win_y i32) (local $host_win_cx i32) (local $host_win_cy i32)
    (local $detected_class i32) (local $wat_statusbar i32) (local $wat_tab i32) (local $class_wa i32) (local $title_wa i32)
    (local $startup_cmd i32) (local $cs_native i32)
    (call $input_idle_queue_created)
    ;; Copy stack parameters that USER32 owns for the whole CreateWindowExA
    ;; operation. Later helper/import calls may use scratch paths; do not keep
    ;; treating the caller's stack frame as the source of truth.
    (local.set $class_wa (call $g2w (local.get $arg1)))
    (if (local.get $arg2) (then (local.set $title_wa (call $g2w (local.get $arg2)))))
    (local.set $hwnd (global.get $next_hwnd))
    (global.set $next_hwnd (i32.add (local.get $hwnd) (i32.const 1)))
    (i32.store offset=0 (global.get $reg_base) (local.get $hwnd))
    (local.set $parent_hwnd (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 36))))
    (local.set $startup_cmd (i32.const -1))
    (if (i32.and
          (i32.ne (i32.and (local.get $arg3) (i32.const 0x10000000)) (i32.const 0))
          (i32.and
            (i32.ne (i32.atomic.load offset=8 (global.get $STARTUP_SHOW_STATE)) (i32.const 0))
            (call $startup_show_eligible (local.get $arg3) (local.get $parent_hwnd))))
      (then
        ;; Defer selection until this invocation's creation callbacks succeed.
        ;; Keep WS_VISIBLE as the requested implicit show, not a chosen command.
        (local.set $startup_cmd (i32.const 1))))
    (local.set $win_x (local.get $arg4))
    (local.set $win_y (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))))
    (local.set $win_cx (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28))))
    (local.set $win_cy (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32))))
    (local.set $host_win_x (local.get $win_x))
    (local.set $host_win_y (local.get $win_y))
    (local.set $host_win_cx (local.get $win_cx))
    (local.set $host_win_cy (local.get $win_cy))
    ;; CW_USEDEFAULT (0x80000000) is common for top-level app windows. The
    ;; renderer needs concrete geometry immediately, before WM_SIZE is delivered.
    ;; x and y are a pair, exactly like cx and cy below: when x is
    ;; CW_USEDEFAULT on an overlapped window the system picks BOTH the position
    ;; coordinates and ignores the caller's y outright. Honouring y here left
    ;; sol.exe and notepad — which both pass x=CW_USEDEFAULT, y=0 — glued to
    ;; the top of the screen instead of the cascade slot.
    (if (call $is_cw_usedefault_value (local.get $win_x))
      (then
        (local.set $win_x (i32.const 20))
        (local.set $win_y (i32.const 20))))
    (if (call $is_cw_usedefault_value (local.get $win_y))
      (then (local.set $win_y (i32.const 20))))
    (if (call $is_cw_usedefault_value (local.get $win_cx))
      (then
        (local.set $win_cx (i32.const 400))
        (local.set $win_cy (i32.const 300))))
    (if (call $is_cw_usedefault_value (local.get $win_cy))
      (then (local.set $win_cy (i32.const 300))))
    ;; Keep the legacy concrete defaults above for startup WM_SIZE bookkeeping,
    ;; but resolve the renderer geometry according to the window kind. Only a
    ;; framed window receives the cascade/default extent. A chrome-less top-level
    ;; control resolves default sentinels to zero; calc.exe relies on this for
    ;; its WS_VISIBLE EDIT "CalcMsgPumpWnd" helper, which must not become a
    ;; visible 400x300 surface behind the real Calculator dialog.
    (if (call $is_cw_usedefault_value (local.get $host_win_x))
      (then
        (local.set $host_win_x
          (select (i32.const 20) (i32.const 0)
            (i32.and (local.get $arg3) (i32.const 0x00C40000))))
        ;; Same x/y pairing as above, resolved for this window kind.
        (local.set $host_win_y
          (select (i32.const 20) (i32.const 0)
            (i32.and (local.get $arg3) (i32.const 0x00C40000))))))
    (if (call $is_cw_usedefault_value (local.get $host_win_y))
      (then (local.set $host_win_y
        (select (i32.const 20) (i32.const 0)
          (i32.and (local.get $arg3) (i32.const 0x00C40000))))))
    (if (call $is_cw_usedefault_value (local.get $host_win_cx))
      (then
        (local.set $host_win_cx
          (select (i32.const 400) (i32.const 0)
            (i32.and (local.get $arg3) (i32.const 0x00C40000))))
        (local.set $host_win_cy
          (select (i32.const 300) (i32.const 0)
            (i32.and (local.get $arg3) (i32.const 0x00C40000))))))
    (if (call $is_cw_usedefault_value (local.get $host_win_cy))
      (then (local.set $host_win_cy
        (select (i32.const 300) (i32.const 0)
          (i32.and (local.get $arg3) (i32.const 0x00C40000))))))
    ;; Auto-detect WndProc: scan code for WNDCLASSA setup referencing this className
    ;; Pattern: C7 44 24 XX [className] — the mov before it has the WndProc
    (if (i32.and
          (i32.eqz (global.get $wndproc_addr))
          (i32.lt_s (call $class_find_slot (call $class_name_key (local.get $arg1))) (i32.const 0)))
    (then
    (local.set $i (global.get $GUEST_BASE))
    (local.set $v (i32.add (global.get $GUEST_BASE) (i32.const 0xA000)))
    (block $found (loop $scan
    (br_if $found (i32.ge_u (local.get $i) (local.get $v)))
    (if (i32.and
    (i32.eq (i32.load8_u (local.get $i)) (i32.const 0xC7))
    (i32.and
    (i32.eq (i32.load8_u (i32.add (local.get $i) (i32.const 1))) (i32.const 0x44))
    (i32.eq (i32.load8_u (i32.add (local.get $i) (i32.const 2))) (i32.const 0x24))))
    (then
    (if (i32.eq (i32.load (i32.add (local.get $i) (i32.const 4))) (local.get $arg1))
    (then
    (if (i32.and
    (i32.eq (i32.load8_u (i32.sub (local.get $i) (i32.const 8))) (i32.const 0xC7))
    (i32.eq (i32.load8_u (i32.sub (local.get $i) (i32.const 7))) (i32.const 0x44)))
    (then
    (local.set $tmp (i32.load (i32.sub (local.get $i) (i32.const 4))))
    (if (i32.and (i32.ge_u (local.get $tmp) (global.get $image_base))
    (i32.lt_u (local.get $tmp) (i32.add (global.get $image_base) (global.get $exe_size_of_image))))
    (then
    (global.set $wndproc_addr (local.get $tmp))
    (br $found)))))))))
    (local.set $i (i32.add (local.get $i) (i32.const 1)))
    (br $scan)))))
    ;; Set second wndproc for subsequent windows
    (if (i32.and
          (i32.and (i32.ne (global.get $wndproc_addr) (i32.const 0))
                   (i32.eqz (global.get $wndproc_addr2)))
          (i32.lt_s (call $class_find_slot (call $class_name_key (local.get $arg1))) (i32.const 0)))
    (then
    (if (global.get $main_hwnd)  ;; not the first window
    (then
    ;; Scan for second WndProc using same pattern
    (local.set $i (global.get $GUEST_BASE))
    (local.set $v (i32.add (global.get $GUEST_BASE) (i32.const 0xA000)))
    (block $found2 (loop $scan2
    (br_if $found2 (i32.ge_u (local.get $i) (local.get $v)))
    (if (i32.and
    (i32.eq (i32.load8_u (local.get $i)) (i32.const 0xC7))
    (i32.and
    (i32.eq (i32.load8_u (i32.add (local.get $i) (i32.const 1))) (i32.const 0x44))
    (i32.eq (i32.load8_u (i32.add (local.get $i) (i32.const 2))) (i32.const 0x24))))
    (then
    (if (i32.eq (i32.load (i32.add (local.get $i) (i32.const 4))) (local.get $arg1))
    (then
    (if (i32.and
    (i32.eq (i32.load8_u (i32.sub (local.get $i) (i32.const 8))) (i32.const 0xC7))
    (i32.eq (i32.load8_u (i32.sub (local.get $i) (i32.const 7))) (i32.const 0x44)))
    (then
    (local.set $tmp (i32.load (i32.sub (local.get $i) (i32.const 4))))
    (if (i32.and (i32.ge_u (local.get $tmp) (global.get $image_base))
    (i32.lt_u (local.get $tmp) (i32.add (global.get $image_base) (global.get $exe_size_of_image))))
    (then
    (global.set $wndproc_addr2 (local.get $tmp))
    (br $found2)))))))))
    (local.set $i (i32.add (local.get $i) (i32.const 1)))
    (br $scan2)))))))
    ;; Allocate HWND; first top-level window becomes main_hwnd
    (if (i32.and
          (i32.eqz (global.get $main_hwnd))
          (i32.eqz (i32.and (local.get $arg3) (i32.const 0x40000000))))
    (then (call $main_hwnd_adopt (local.get $hwnd))))
    ;; Resolve menu: explicit hMenu arg wins; if 0, fall back to the class's
    ;; lpszMenuName (WNDCLASSA+32) when it's a MAKEINTRESOURCE integer
    ;; (high 16 bits zero). Real Win32 does the same fallback. Without it,
    ;; the JS renderer used to guess "first menu resource" which was wrong
    ;; for apps that have menu resources only for popup TrackPopupMenu use.
    (local.set $tmp (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 40))))  ;; explicit hMenu
    (if (i32.and
          (i32.eqz (local.get $tmp))
          (i32.eqz (i32.and (local.get $arg3) (i32.const 0x40000000))))
      (then
        (local.set $i (call $class_find_slot (call $class_name_key (local.get $arg1))))
        ;; Fallback: some EXEs pass a hard-coded class atom (e.g. EmPipe's
        ;; push 0x1F5) that doesn't match any atom the emulator allocated.
        ;; class_find_slot then returns -1. Walk the class table and pick
        ;; the first slot with an EXE-range wndproc AND a non-zero
        ;; lpszMenuName — matches the same heuristic the wndproc fallback
        ;; below uses, so menu routing lines up with message dispatch.
        (if (i32.lt_s (local.get $i) (i32.const 0))
          (then
            (local.set $i (i32.const 0))
            (block $mfound (loop $mscan
              (br_if $mfound (i32.ge_u (local.get $i) (global.get $MAX_CLASSES)))
              (local.set $v (i32.load offset=12 (call $class_record_addr (local.get $i)))) ;; lpfnWndProc
              (if (i32.and
                    (i32.and (i32.ge_u (local.get $v) (global.get $image_base))
                             (i32.lt_u (local.get $v) (i32.add (global.get $image_base) (global.get $exe_size_of_image))))
                    (i32.ne (i32.load offset=32 (call $class_wndclass_addr (local.get $i))) (i32.const 0)))
                (then (br $mfound)))
              (local.set $i (i32.add (local.get $i) (i32.const 1)))
              (br $mscan)))
            (if (i32.ge_u (local.get $i) (global.get $MAX_CLASSES))
              (then (local.set $i (i32.const -1))))))
        (if (i32.ge_s (local.get $i) (i32.const 0))
          (then
            (local.set $v (i32.load offset=32 (call $class_wndclass_addr (local.get $i)))) ;; lpszMenuName
            ;; Either MAKEINTRESOURCE (low 16-bit int) or a guest string
            ;; pointer naming the resource. $find_resource handles both
            ;; via $rsrc_find_entry's string-vs-id branch, so freecell-style
            ;; named menus work the same as integer-IDed ones.
            (if (i32.ne (local.get $v) (i32.const 0))
              (then
                (local.set $tmp (local.get $v))
                ;; WNDCLASSA.hInstance(+16) — the module that owns the menu
                ;; resource named here, which need not be the EXE. Only a
                ;; foreign module is worth recording; leaving it 0 for the EXE
                ;; keeps the common case on the untouched lookup path.
                (local.set $v (i32.load offset=16 (call $class_wndclass_addr (local.get $i))))
                (if (i32.and (i32.ne (local.get $v) (i32.const 0))
                             (i32.ne (local.get $v) (global.get $image_base)))
                  (then (global.set $class_menu_hinst (local.get $v))))))))))
    ;; Seed the top-level WND_RECORD before the host creates the renderer
    ;; surface. The host may synchronously ask WAT for style/client/menu state
    ;; while creating the canvas; Win98 USER already has the window record at
    ;; that point, so WAT must too. The fuller lookup below still runs and
    ;; updates the same slot once class/control detection has completed.
    (if (i32.eqz (i32.and (local.get $arg3) (i32.const 0x40000000)))
      (then
        (local.set $v (call $class_table_lookup (call $class_name_key (local.get $arg1))))
        (if (local.get $v)
          (then (call $wnd_table_set (local.get $hwnd) (local.get $v)))
          (else
            (if (global.get $wndproc_addr)
              (then (call $wnd_table_set (local.get $hwnd) (global.get $wndproc_addr)))
              (else (call $wnd_table_set (local.get $hwnd) (global.get $WNDPROC_BUILTIN))))))
        (drop (call $wnd_set_style (local.get $hwnd) (local.get $arg3)))
        (call $wnd_set_class_bg_brush_from_name (local.get $hwnd) (local.get $arg1))
        (call $wnd_set_class_cursor_from_name (local.get $hwnd) (local.get $arg1))
        (if (i32.eqz (call $wnd_set_class_slot_with_extra (local.get $hwnd) (local.get $arg1)))
          (then
            (call $wnd_table_remove (local.get $hwnd))
            (i32.store offset=0 (global.get $reg_base) (i32.const 0))
            (i32.store offset=16 (global.get $reg_base)
              (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 52)))
            (return)))
        (call $wnd_set_own_dc_from_name (local.get $hwnd) (local.get $arg1))))
    ;; Call host: create_window(hwnd, style, x, y, cx, cy, title_ptr, menu_id)
    (drop (call $host_create_window
    (local.get $hwnd)                                    ;; hwnd
    ;; Supplied startup commands are applied after creation succeeds. The
    ;; newly allocated surface must not flash visible before that operation.
    (select (i32.and (local.get $arg3) (i32.const 0xEFFFFFFF)) (local.get $arg3)
      (i32.ne (local.get $startup_cmd) (i32.const -1)))             ;; style
    (local.get $host_win_x)                                    ;; x
    (local.get $host_win_y)                                    ;; y
    (local.get $host_win_cx)                                   ;; cx
    (local.get $host_win_cy)                                   ;; cy
    (local.get $title_wa)                                  ;; title_ptr (NULL→0)
    (local.get $tmp)                                            ;; resolved menu
    ))
    ;; Save resolved top-level menu ID; later code reuses $tmp/$v for wnd/control slots.
    ;; For WS_CHILD, CreateWindowExA.hMenu is a child/control ID, not a menu.
    (local.set $menu_id (select
      (i32.const 0)
      (local.get $tmp)
      (i32.ne (i32.and (local.get $arg3) (i32.const 0x40000000)) (i32.const 0))))
    ;; Pass className to host so it knows the window type (e.g. "Edit")
    (call $host_set_window_class (local.get $hwnd)
      (call $class_publication_name (local.get $arg1)))
    ;; Paint's MFC status bar needs the registered common-control wndproc for
    ;; its automatic CCS_BOTTOM layout, but WAT must own WM_PAINT. Remember the
    ;; exact class here; after wndproc selection we set a separate paint marker
    ;; without changing CONTROL_TABLE routing.
    (if (i32.and
          (i32.ge_u (local.get $arg1) (i32.const 0x10000))
          (i32.and
            (i32.eq (i32.or (i32.load (local.get $class_wa)) (i32.const 0x20202020))
                    (i32.const 0x7463736d)) ;; "msct"
            (i32.and
              (i32.eq (i32.or (i32.load offset=4 (local.get $class_wa)) (i32.const 0x20202020))
                      (i32.const 0x737f736c)) ;; "ls_s" after lowercase mask
              (i32.eq (i32.or (i32.load offset=8 (local.get $class_wa)) (i32.const 0x20202020))
                      (i32.const 0x75746174))))) ;; "tatu"
      (then (local.set $wat_statusbar (i32.const 1))))
    ;; SysTabControl32 keeps the authentic COMCTL32 wndproc for layout and
    ;; page switching. Mark it for a WAT-only Win98 chrome repaint after the
    ;; normal registered-class lookup has selected that proc.
    (if (i32.and
          (i32.ge_u (local.get $arg1) (i32.const 0x10000))
          (i32.and
            (i32.eq (i32.or (i32.load (local.get $class_wa)) (i32.const 0x20202020))
                    (i32.const 0x74737973)) ;; "syst"
            (i32.eq (i32.or (i32.load offset=4 (local.get $class_wa)) (i32.const 0x20202020))
                    (i32.const 0x6f636261)))) ;; "abco"
      (then (local.set $wat_tab (i32.const 1))))
    ;; Store style before any native control WM_CREATE. Edit/Button/etc. read
    ;; style bits during creation just like USER32-created controls on Win98.
    (drop (call $wnd_set_style (local.get $hwnd) (local.get $arg3)))
    ;; Register hwnd→wndproc in window table (look up from class table by className)
    (local.set $tmp (call $class_table_lookup (call $class_name_key (local.get $arg1))))
    ;; A registered DLL trackbar is authoritative. Without one, do not let the
    ;; rotating-class fallback attach an unrelated EXE wndproc to the common
    ;; control before the WAT-native classifier below can claim it.
    (if (i32.and
          (i32.ge_u (local.get $arg1) (i32.const 0x10000))
          (i32.and
            (i32.eq (i32.or (i32.load (local.get $class_wa)) (i32.const 0x20202020))
                    (i32.const 0x7463736d)) ;; "msct"
            (i32.eqz (call $address_in_loaded_dll (local.get $tmp)))))
      (then (local.set $tmp (i32.const 0))))
    ;; Prefer the WAT-native ListView for SysListView32 even if comctl32.dll has
    ;; registered its own class. The real Win98 listview code is large and can
    ;; spend unbounded time rebuilding item arrays during startup; our
    ;; native shell is enough for the optional details/list panes we support.
    (if (i32.and
          (i32.ge_u (local.get $arg1) (i32.const 0x10000))
          (i32.and
            (i32.eq (i32.or (i32.load (local.get $class_wa)) (i32.const 0x20202020))
                    (i32.const 0x6c737973)) ;; "sysl"
            (i32.eq (i32.or (i32.load offset=4 (local.get $class_wa)) (i32.const 0x20202020))
                    (i32.const 0x76747369)))) ;; "istv"
      (then (local.set $tmp (i32.const 0))))
    ;; Prefer the WAT-native TreeView for SysTreeView32 as well. Winamp's
    ;; preferences dialog uses this for the category list; if comctl32's
    ;; registered class wins, the child is not classified and never paints.
    (if (i32.and
          (i32.ge_u (local.get $arg1) (i32.const 0x10000))
          (i32.and
            (i32.eq (i32.or (i32.load (local.get $class_wa)) (i32.const 0x20202020))
                    (i32.const 0x74737973)) ;; "syst"
            (i32.and
              (i32.eq (i32.or (i32.load offset=4 (local.get $class_wa)) (i32.const 0x20202020))
                      (i32.const 0x76656572)) ;; "reev"
              (i32.eq (i32.or (i32.load offset=8 (local.get $class_wa)) (i32.const 0x20202020))
                      (i32.const 0x33776569))))) ;; "iew3"
      (then (local.set $tmp (i32.const 0))))
    ;; Same for tooltips_class32. Match the stable "tooltips" prefix because
    ;; some comctl32 callers use class aliases with the same prefix.
    (if (i32.and
          (i32.ge_u (local.get $arg1) (i32.const 0x10000))
          (i32.and
            (i32.eq (i32.or (i32.load (local.get $class_wa)) (i32.const 0x20202020))
                    (i32.const 0x6c6f6f74)) ;; "tool"
            (i32.eq (i32.or (i32.load offset=4 (local.get $class_wa)) (i32.const 0x20202020))
                          (i32.const 0x73706974)))) ;; "tips"
      (then (local.set $tmp (i32.const 0))))
    ;; Prefer the WAT-native ToolbarWindow32 default proc for MFC control bars.
    ;; MFC subclasses it through the active CBT hook and chains TB_* messages
    ;; to the previous wndproc; the guest comctl32 proc does not yet provide
    ;; usable MFC layout state and collapses WordPad's toolbar. An un-subclassed
    ;; native CreateToolbarEx must keep comctl32's registered wndproc, however:
    ;; it stores private state at GetWindowLong(hwnd, 0) and crashes if USER
    ;; substitutes the WAT state model underneath it (Media Player 32).
    (if (i32.and
          ;; A hook proc is a raw address: AND it as a 0/1 predicate or its low
          ;; bit decides the branch. MFC 4.21's CBT proc happens to sit at an
          ;; odd address and MFC 6.00's at an even one, which is the whole
          ;; reason WordPad's toolbars appeared under one build and not the
          ;; other (feedback_wat_bitwise_and).
          (i32.ne (global.get $cbt_hook_proc) (i32.const 0))
          (i32.and
          (i32.ge_u (local.get $arg1) (i32.const 0x10000))
          (i32.and
            (i32.eq (i32.or (i32.load (local.get $class_wa)) (i32.const 0x20202020))
                    (i32.const 0x6c6f6f74)) ;; "tool"
            (i32.and
              (i32.eq (i32.or (i32.load offset=4 (local.get $class_wa)) (i32.const 0x20202020))
                      (i32.const 0x77726162)) ;; "barw"
              (i32.eq (i32.or (i32.load offset=8 (local.get $class_wa)) (i32.const 0x20202020))
                      (i32.const 0x6f646e69)))))) ;; "indo"
      (then (local.set $tmp (i32.const 0))))
    ;; DISPDIB's "DisplayDibWindow" is registered by a module we answer for
    ;; ourselves, so no class record exists to look up and the name has to be
    ;; claimed here. See 09d5-dispdib.wat for what the window then does.
    (if (call $dispdib_is_class_name (local.get $arg1))
      (then (local.set $tmp (global.get $WNDPROC_DISPDIB))))
    ;; A class registered with a native control's GWL_WNDPROC is that control
    ;; under another name, as on Windows, where the value is USER's own code.
    (local.set $detected_class (call $wndproc_ctrl_kind (local.get $tmp)))
    (if (local.get $detected_class) (then (local.set $tmp (i32.const 0))))
    (if (local.get $tmp)
      (then (call $wnd_table_set (local.get $hwnd) (local.get $tmp)))
      (else
        ;; Which control this class denotes, decided in one place for every
        ;; caller ($class_name_to_ctrl_id, 09c0-window-table.wat). It folds
        ;; MAKEINTATOM(0x0080..0x0085) from a dialog template and the class
        ;; name from source code onto one answer, exactly as Windows does, so
        ;; the two spellings cannot drift apart -- and it is the same answer
        ;; GetClassInfo and the class-hash path give.
        ;; Registered status bars deliberately remain unclassified: MFC must
        ;; subclass and lay them out before the separate paint marker is used.
        (if (i32.eqz (local.get $detected_class))
          (then (local.set $detected_class (call $class_name_to_ctrl_id (local.get $arg1)))))
        (if (local.get $detected_class)
          (then
            ;; System control class → WAT-native control. WM_CREATE is
            ;; delivered below after the real CREATESTRUCT has been built.
            (call $wnd_table_set (local.get $hwnd) (global.get $WNDPROC_CTRL_NATIVE))
            (local.set $tmp (global.get $WNDPROC_CTRL_NATIVE))
            (local.set $v (call $wnd_table_find (local.get $hwnd)))
            (call $ctrl_table_set (local.get $v) (local.get $detected_class)
              (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 40))))  ;; hMenu = ctrl_id for children
            (call $ctrl_geom_set (local.get $v)
              (local.get $arg4)                                          ;; x
              (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))   ;; y
              (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28)))   ;; cx
              ;; Combobox (class 5, non-CBS_SIMPLE): caller-supplied cy is the
              ;; full dropped-down extent per Win32 convention. Clamp the
              ;; window/hit-test rect to the field height (21px) so stacked
              ;; combos in dialogs don't overlap each other and route clicks
              ;; to the wrong combo. CREATESTRUCT keeps the original cy so
              ;; combobox WM_CREATE can size its inner listbox child.
              (select
                (i32.const 21)
                (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32)))
                (i32.and
                  (i32.eq (local.get $detected_class) (i32.const 5))
                  (i32.ne (i32.and (local.get $arg3) (i32.const 0x3))
                          (i32.const 1)))))) ;; CBS_SIMPLE keeps full height
          (else
            (call $wnd_table_set (local.get $hwnd) (global.get $WNDPROC_BUILTIN))))))
    ;; Hybrid common-control ownership: retain the DLL/MFC wndproc chosen
    ;; above for layout and non-paint messages, while a dedicated per-slot bit
    ;; routes only WM_PAINT through WAT. CONTROL_TABLE must remain class zero:
    ;; its class field also controls SetWindowText and default-proc behavior.
    (if (local.get $wat_statusbar)
      (then
        (local.set $v (call $wnd_table_find (local.get $hwnd)))
        (if (i32.ge_s (local.get $v) (i32.const 0))
          (then (call $statusbar_native_mark_slot
            (local.get $v) (i32.const 1))))))
    (if (local.get $wat_tab)
      (then
        (local.set $v (call $wnd_table_find (local.get $hwnd)))
        (if (i32.ge_s (local.get $v) (i32.const 0))
          (then (call $tab_native_mark_slot
            (local.get $v) (i32.const 1))))))
    (call $wnd_set_class_bg_brush_from_name (local.get $hwnd) (local.get $arg1))
    (call $wnd_set_class_cursor_from_name (local.get $hwnd) (local.get $arg1))
    (if (i32.eqz (call $wnd_set_class_slot_with_extra (local.get $hwnd) (local.get $arg1)))
      (then
        (call $host_destroy_window (local.get $hwnd))
        (call $wnd_table_remove (local.get $hwnd))
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 52)))
        (return)))
    (call $wnd_set_own_dc_from_name (local.get $hwnd) (local.get $arg1))
    (call $wnd_set_hinstance (local.get $hwnd)
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 44))))
    ;; CreateWindowExW reuses this ANSI core, but the core is where the real
    ;; HWND is allocated and published. Mark that exact record before any
    ;; creation callback runs so IsWindowUnicode is already true during
    ;; WM_NCCREATE/WM_CREATE. The W wrapper must not predict $next_hwnd: a
    ;; rejected creation consumes a handle without leaving a live window.
    (if (i32.or (global.get $createwnd_wide_name)
                (global.get $createwnd_wide_class))
      (then (call $wnd_unicode_set (local.get $hwnd) (i32.const 1))))
    ;; hWndParent means geometry parent only for WS_CHILD. For top-level
    ;; popup/overlapped windows it is an owner; keep that separate so owned
    ;; modal dialogs do not inherit the owner's client coordinates.
    (if (i32.ne (i32.and (local.get $arg3) (i32.const 0x40000000)) (i32.const 0))
      (then
        (call $wnd_set_parent (local.get $hwnd)
          (local.get $parent_hwnd))
        (call $host_set_parent (local.get $hwnd)
          (local.get $parent_hwnd))
        ;; USER links a new WS_CHILD at the BOTTOM of its siblings and a new
        ;; top-level window at the top (Wine: insert_after = WS_CHILD ?
        ;; HWND_BOTTOM : HWND_TOP, "even if the CBT hook was called with
        ;; HWND_TOP"). That is why creation order is tab order: the first
        ;; child is the topmost. $wnd_z_init_slot gave this record a top
        ;; rank when it was allocated; move it under the existing siblings.
        ;; SimCity 2001 (VB6) creates its map PictureBox, then a same-sized
        ;; AutoRedraw mask PictureBox; with the later box on top, the map's
        ;; WS_CLIPSIBLINGS window DC clipped to an empty region and the city
        ;; never reached the screen (docs/re-notes/simcity-2001-vb.md).
        (call $wnd_z_set_after (local.get $hwnd) (i32.const 1))) ;; HWND_BOTTOM
      (else
        (call $wnd_set_owner (local.get $hwnd)
          (local.get $parent_hwnd))))
    ;; Child window: hMenu param is the control ID. Store it so GetDlgCtrlID /
    ;; GetDlgItem work for arbitrary child wndprocs (not just the system
    ;; Edit/Button/Static classes handled above). Guard with logical booleans
    ;; (i32.and on raw pointers/style masks is a bitwise op — coerce to 0/1
    ;; first per feedback_wat_bitwise_and).
    (if (i32.and
          (i32.ne (local.get $parent_hwnd) (i32.const 0))
          (i32.ne (i32.and (local.get $arg3) (i32.const 0x40000000))
                  (i32.const 0)))
      (then
        (local.set $v (call $wnd_table_find (local.get $hwnd)))
        (if (i32.ne (local.get $v) (i32.const -1))
          (then
            (i32.store offset=4 (call $ctrl_slot_addr (local.get $v))
              (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 40))))
            ;; Record child geometry for ALL child classes (not just the
            ;; system Edit/Button/Static path above). Needed for
            ;; CLIPCHILDREN-equivalent child-rect exclusion in the host
            ;; renderer, since we have no per-child surfaces.
            (call $ctrl_geom_set (local.get $v)
              (local.get $arg4)                                          ;; x
              (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))   ;; y
              (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28)))   ;; cx
              ;; Same combobox cy clamp as the system-class path above —
              ;; this branch reruns ctrl_geom_set for any WS_CHILD with a
              ;; parent, including the combobox we just registered.
              (select
                (i32.const 21)
                (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32)))
                (i32.and
                  (i32.eq (local.get $detected_class) (i32.const 5))
                  (i32.ne (i32.and (local.get $arg3) (i32.const 0x3))
                          (i32.const 1))))))))) ;; CBS_SIMPLE keeps full height
    ;; Store window style (dwStyle = arg3)
    (drop (call $wnd_set_style (local.get $hwnd) (local.get $arg3)))
    ;; And the extended style (dwExStyle = arg0). $dlg_load already records
    ;; this for template controls; without it here, a window created through
    ;; the API loses WS_EX_CLIENTEDGE and renders flush where Win98 sank it
    ;; into a 3D frame (fontview's view passes exStyle=0x200).
    (call $ctrl_set_ex_style (local.get $hwnd) (local.get $arg0))
    ;; WinHelp 4.x uses a private child container for its command buttons. Its
    ;; window is created without WS_VISIBLE, then sized through private extra
    ;; LONGs before visible Button children are added; on Win98 the resulting
    ;; bar is presented with the document. Preserve that legacy container
    ;; contract once its private layout height matches the visible Button
    ;; being added. The archived WinHelp computes 21px with the Win98 system
    ;; font; fixed pixel checks break when the font metrics differ.
    ;; Requiring a custom WS_CHILD parent, a state pointer, and the private
    ;; height slot keeps ordinary hidden dialog pages hidden.
    (if (i32.and
          (i32.eq (local.get $detected_class) (i32.const 1))
          (i32.and
            (i32.ne (i32.and (local.get $arg3) (i32.const 0x10000000)) (i32.const 0))
            (i32.and
              (i32.ne (local.get $parent_hwnd) (i32.const 0))
              (i32.and
                (i32.ne
                  (i32.and (call $wnd_get_style (local.get $parent_hwnd)) (i32.const 0x40000000))
                  (i32.const 0))
                (i32.and
                  (i32.eqz (i32.and (call $wnd_get_style (local.get $parent_hwnd)) (i32.const 0x10000000)))
                  (i32.and
                    (i32.ne (call $wnd_extra_get (local.get $parent_hwnd) (i32.const 0)) (i32.const 0))
                    (i32.eq
                      (call $wnd_extra_get (local.get $parent_hwnd) (i32.const 8))
                      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32))))))))))
      (then
        (drop (call $wnd_set_style (local.get $parent_hwnd)
          (i32.or (call $wnd_get_style (local.get $parent_hwnd)) (i32.const 0x10000000))))
        (drop (call $host_show_window (local.get $parent_hwnd) (i32.const 5)))))
    ;; Seed TITLE_TABLE from lpWindowName (arg2). Title may be NULL; handled by set.
    (if (local.get $arg2)
      (then (call $title_table_set (local.get $hwnd)
                (local.get $title_wa)
                (call $guest_strlen (local.get $arg2)))))
    ;; Seed client geometry immediately. The renderer may query it before
    ;; deferred visible-window NC work runs, and child controls depend on their
    ;; own local client rect for input/paint targeting.
    (call $defwndproc_do_nccalcsize (local.get $hwnd))
    ;; Queue initial NC work for visible windows. Hidden windows still need
    ;; client geometry, but Win98 does not dispatch deferred non-client messages
    ;; into their app wndprocs while their visible region is empty.
    (if (call $wnd_is_effectively_visible (local.get $hwnd))
      (then (call $nc_flags_set (local.get $hwnd) (i32.const 7))))
    ;; Eagerly load the menu blob now that the WND_RECORDS slot exists —
    ;; otherwise a CheckMenuItem fired from WM_CREATE (e.g. FreeCell
    ;; initialising the Messages toggle) would see an empty blob and the
    ;; renderer's lazy _ensureWatMenu would later reload fresh bytes,
    ;; wiping the check state. $menu_load is idempotent: if the blob is
    ;; already installed, it returns early.
    (if (local.get $menu_id)
      (then (call $menu_load (local.get $hwnd) (local.get $menu_id))))
    ;; Send WM_CREATE synchronously for top-level/owned windows. WS_CHILD
    ;; windows use the pending_child_create/size path instead, because the
    ;; synchronous path overwrites pending_wm_size with child dimensions.
    (if (i32.eqz (i32.and (local.get $arg3) (i32.const 0x40000000)))
    (then
    ;; Store main-window dimensions for startup WM_SIZE delivery. Secondary
    ;; top-level helper windows must not overwrite the single pending_wm_size
    ;; slot because the message pump delivers that slot to main_hwnd.
    (if (i32.eq (local.get $hwnd) (global.get $main_hwnd))
      (then
        ;; $menu_id holds the resolved top-level menu ID (from hMenu param or class lpszMenuName fallback)
        ;; The startup WM_SIZE carries the client size, so it has to be the
        ;; client size USER will report from then on. This used to subtract
        ;; hardcoded chrome (6 across, 45 or 25 down), a second copy of the
        ;; metrics $defwndproc_do_nccalcsize owns; when the sizing frame grew
        ;; to its Win98 width of 4 the two disagreed by a pixel and Notepad
        ;; sized its edit control over the window frame. Ask nccalcsize.
        (call $defwndproc_do_nccalcsize (local.get $hwnd))
        (global.set $pending_wm_size (i32.or
          (i32.and
            (i32.sub (call $client_rect_get_r (local.get $hwnd))
                     (call $client_rect_get_l (local.get $hwnd)))
            (i32.const 0xFFFF))
          (i32.shl
            (i32.sub (call $client_rect_get_b (local.get $hwnd))
                     (call $client_rect_get_t (local.get $hwnd)))
            (i32.const 16))))
        ;; If WS_VISIBLE (0x10000000) is set on the main window's style and the activation
        ;; chain hasn't already run (no prior ShowWindow), arm CACA0001 to run the
        ;; implicit-show activation chain after WM_CREATE returns. This matches real
        ;; Win32, where CreateWindowEx with WS_VISIBLE implicitly calls ShowWindow.
        (if (i32.and
              (i32.ne (i32.and (local.get $arg3) (i32.const 0x10000000)) (i32.const 0))
              (i32.and (i32.eqz (global.get $show_window_activated))
                (i32.or (i32.eq (local.get $startup_cmd) (i32.const -1))
                        (call $startup_show_activates (local.get $startup_cmd)))))
          (then (global.set $createwnd_implicit_show (i32.const 1))))))
    ;; Save state for continuation thunk
    (global.set $createwnd_saved_hwnd (local.get $hwnd))
    (global.set $createwnd_saved_ret (call $gl32 (i32.load offset=16 (global.get $reg_base))))
    ;; Build CREATESTRUCT at wnd_scratch+0x00 (see $wnd_scratch). BEFORE cleaning frame — need stack args at esp+24..esp+48.
    ;; CREATESTRUCT: lpCreateParams(+0), hInstance(+4), hMenu(+8), hwndParent(+12),
    ;;   cy(+16), cx(+20), y(+24), x(+28), style(+32), lpszName(+36), lpszClass(+40), dwExStyle(+44)
    (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x00)) (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 48)))) ;; lpCreateParams
    (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x04)) (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 44)))) ;; hInstance
    (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x08)) (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 40)))) ;; hMenu
    (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x0c)) (local.get $parent_hwnd))                               ;; hwndParent
    (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x10)) (local.get $win_cy))                                      ;; cy
    (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x14)) (local.get $win_cx))                                      ;; cx
    (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x18)) (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))) ;; y
    (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x1c)) (local.get $arg4))                                       ;; x
    (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x20)) (local.get $arg3))                                       ;; style
    (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x24))
      (select (global.get $createwnd_wide_name) (local.get $arg2)
        (i32.ne (global.get $createwnd_wide_name) (i32.const 0))))                                                           ;; lpszName
    (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x28))
      (select (global.get $createwnd_wide_class) (local.get $arg1)
        (i32.ne (global.get $createwnd_wide_class) (i32.const 0))))                                                          ;; lpszClass
    (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x2c)) (local.get $arg0))                                       ;; dwExStyle
    ;; Built-in system classes (e.g. calc.exe's hidden top-level EDIT pump
    ;; window) have WAT-native wndprocs, not guest x86 callbacks. Win98 USER
    ;; calls the system class proc directly during CreateWindowEx; do the same
    ;; and return to the API caller instead of jumping through a null/marker
    ;; callback address.
    (if (i32.ge_u (local.get $tmp) (i32.const 0xFFFF0000))
      (then
        ;; Our procs read CREATESTRUCT text as ANSI; CreateWindowExW's is UTF-16.
        (local.set $cs_native (call $createstruct_narrow_for_native
          (i32.add (call $wnd_scratch) (i32.const 0x00))))
        (drop (call $wat_wndproc_dispatch
          (local.get $hwnd)
          (i32.const 0x0001)
          (i32.const 0)
          (select (local.get $cs_native) (i32.add (call $wnd_scratch) (i32.const 0x00))
            (local.get $cs_native))))
        (if (local.get $cs_native) (then (call $heap_free (local.get $cs_native))))
        (call $startup_create_show (local.get $hwnd))
        (i32.store offset=0 (global.get $reg_base) (local.get $hwnd))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 52)))
        (return)))
    ;; Clean CreateWindowExA frame (ret + 12 args = 52 bytes stdcall)
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 52)))
    ;; If CBT hook is installed, call it first; it will chain to
    ;; WM_NCCREATE -> WM_CREATE via the continuation thunks.
    (if (global.get $cbt_hook_proc)
    (then
    ;; Preserve an outer hook dispatch across re-entrant window creation.
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (global.get $hook_active_node))
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.const 0x31544243)) ;; "CBT1"
    ;; Build CBT_CREATEWND at wnd_scratch+0x40 = { lpcs=&CREATESTRUCT, hwndInsertAfter=0 }
    (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x40)) (i32.add (call $wnd_scratch) (i32.const 0x00)))  ;; lpcs
    (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x44)) (i32.const 0))         ;; hwndInsertAfter = HWND_TOP
    ;; Push hook args (stdcall, 12 bytes): lParam, wParam, nCode
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.add (call $wnd_scratch) (i32.const 0x40)))     ;; lParam = &CBT_CREATEWND
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $hwnd))  ;; wParam = hwnd
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.const 3))            ;; nCode = HCBT_CREATEWND
    ;; Push CBT hook continuation thunk as return address
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (global.get $cbt_hook_ret_thunk))
    ;; Jump to the newest CBT hook and establish the active chain node.
    (global.set $eip (call $hook_dispatch_enter (i32.const 5)))
    )
    (else
    ;; No CBT hook — dispatch WM_NCCREATE first. Guest frameworks (including
    ;; VB6's ThunderRT6 proc) establish their HWND/object association here and
    ;; intentionally ignore later messages until this succeeds.
    ;; Save hwnd+ret on stack below WndProc args (for nested CreateWindowExA)
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (global.get $createwnd_saved_hwnd))
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (global.get $createwnd_saved_ret))
    ;; Push WndProc args: lParam, wParam, msg, hwnd
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.add (call $wnd_scratch) (i32.const 0x00)))             ;; lParam = &CREATESTRUCT
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.const 0))                    ;; wParam = 0
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.const 0x0081))               ;; WM_NCCREATE
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $hwnd))          ;; hwnd
    ;; CACA0029 sends WM_CREATE with the same CREATESTRUCT, then CACA0001
    ;; returns to the caller and handles any implicit activation chain.
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (global.get $createwnd_nccreate_ret_thunk))
    ;; Jump to WndProc (use class wndproc from lookup, not global wndproc_addr)
    (global.set $eip (local.get $tmp))
    ))
    (global.set $steps (i32.const 0))
    (return))
    (else
    ;; Child window: flag pending WM_CREATE + WM_SIZE (delivered before main WM_SIZE)
    (global.set $pending_child_create (local.get $hwnd))
    (global.set $pending_child_size_hwnd (local.get $hwnd))
    (global.set $pending_child_size (i32.or
      (i32.and (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28))) (i32.const 0xFFFF))
      (i32.shl (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32))) (i32.const 16))))
    (if (call $wnd_is_effectively_visible (local.get $hwnd))
      (then (call $paint_flag_set_inv (local.get $hwnd))))
    ;; Build CREATESTRUCT at wnd_scratch+0x00 for this child. Must run BEFORE
    ;; frame cleanup — needs [esp+24..esp+48]. MFC SDI passes a CCreateContext*
    ;; as lpParam (arg 12) so CView::OnCreate can call CDocument::AddView.
    ;; Without this, lParam would be delivered as 0 and the view never attaches
    ;; to the document.
    (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x00)) (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 48)))) ;; lpCreateParams
    (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x04)) (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 44)))) ;; hInstance
    (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x08)) (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 40)))) ;; hMenu
    (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x0c)) (local.get $parent_hwnd))                               ;; hwndParent
    (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x10)) (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32)))) ;; cy (nHeight)
    (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x14)) (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28)))) ;; cx (nWidth)
    (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x18)) (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))) ;; y
    (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x1c)) (local.get $arg4))                                       ;; x
    (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x20)) (local.get $arg3))                                       ;; style
    (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x24))
      (select (global.get $createwnd_wide_name) (local.get $arg2)
        (i32.ne (global.get $createwnd_wide_name) (i32.const 0))))                                                           ;; lpszName
    (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x28))
      (select (global.get $createwnd_wide_class) (local.get $arg1)
        (i32.ne (global.get $createwnd_wide_class) (i32.const 0))))                                                          ;; lpszClass
    (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x2c)) (local.get $arg0))                                       ;; dwExStyle
    ;; Built-in WAT-native child controls are not app-dispatched windows.
    ;; Initialize them synchronously with the real CREATESTRUCT and suppress
    ;; the queued child WM_CREATE; otherwise apps can populate the control
    ;; before the message loop and then lose that state when the duplicate
    ;; WM_CREATE is later dispatched (DX Palette's listbox does this).
    (if (i32.eq (call $wnd_table_get (local.get $hwnd)) (global.get $WNDPROC_CTRL_NATIVE))
      (then
        (global.set $pending_child_create (i32.const 0))
        ;; Our procs read CREATESTRUCT text as ANSI; CreateWindowExW's is UTF-16.
        (local.set $cs_native (call $createstruct_narrow_for_native
          (i32.add (call $wnd_scratch) (i32.const 0x00))))
        (drop (call $wat_wndproc_dispatch
          (local.get $hwnd) (i32.const 0x0001) (i32.const 0)
          (select (local.get $cs_native) (i32.add (call $wnd_scratch) (i32.const 0x00))
            (local.get $cs_native))))
        (if (local.get $cs_native) (then (call $heap_free (local.get $cs_native))))))
    ;; COMCTL32's CreateToolbarEx queries GetWindowLong(hwnd, 0)
    ;; immediately after CreateWindowExA returns. Let the registered toolbar
    ;; wndproc run WM_NCCREATE/WM_CREATE synchronously so it can install that
    ;; state before the caller asks for it.
    (if (i32.and
          (i32.eqz (global.get $cbt_hook_proc))
          (i32.and
            (i32.ge_u (local.get $arg1) (i32.const 0x10000))
            (i32.and
              (i32.eq (i32.or (i32.load (local.get $class_wa)) (i32.const 0x20202020))
                      (i32.const 0x6c6f6f74)) ;; "tool"
              (i32.and
                (i32.eq (i32.or (i32.load offset=4 (local.get $class_wa)) (i32.const 0x20202020))
                        (i32.const 0x77726162)) ;; "barw"
                (i32.eq (i32.or (i32.load offset=8 (local.get $class_wa)) (i32.const 0x20202020))
                        (i32.const 0x6f646e69)))))) ;; "indo"
      (then
        (local.set $tmp (call $wnd_table_get (local.get $hwnd)))
        (if (i32.and
              (i32.ne (local.get $tmp) (i32.const 0))
              (i32.lt_u (local.get $tmp) (i32.const 0xFFFF0000)))
          (then
            (global.set $pending_child_create (i32.const 0))
            (global.set $createwnd_saved_hwnd (local.get $hwnd))
            (global.set $createwnd_saved_ret (call $gl32 (i32.load offset=16 (global.get $reg_base))))
            (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 52)))
            (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
            (call $gs32 (i32.load offset=16 (global.get $reg_base)) (global.get $createwnd_saved_hwnd))
            (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
            (call $gs32 (i32.load offset=16 (global.get $reg_base)) (global.get $createwnd_saved_ret))
            (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
            (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.add (call $wnd_scratch) (i32.const 0x00)))
            (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
            (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.const 0))
            (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
            (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.const 0x0081))
            (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
            (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $hwnd))
            (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
            (call $gs32 (i32.load offset=16 (global.get $reg_base)) (global.get $createwnd_nccreate_ret_thunk))
            (i32.store offset=0 (global.get $reg_base) (local.get $hwnd))
            (global.set $eip (local.get $tmp))
            (global.set $steps (i32.const 0))
            (return)))))
    ;; If a CBT hook is installed, fire HCBT_CREATEWND for this child so MFC
    ;; (and anything else using per-hwnd subclassing) can swap in its real
    ;; wndproc via SetWindowLongA before we start delivering messages. USER
    ;; fires it for every window, system controls included: MFC attaches each
    ;; wrapper's m_hWnd in that hook. Firing it only for toolbar, combobox and
    ;; edit left SimCity 2000's map-view CScrollBars at m_hWnd = 0, so every
    ;; MoveWindow/SetScrollRange on them went to hwnd 0 and the view had no
    ;; scrollbars at all.
    (if (i32.ne (global.get $cbt_hook_proc) (i32.const 0))
    (then
    ;; Save state for CACA0026 continuation, clean CreateWindowExA frame (52 bytes).
    (global.set $child_cbt_saved_hwnd (local.get $hwnd))
    (global.set $child_cbt_saved_ret (call $gl32 (i32.load offset=16 (global.get $reg_base))))
    ;; Build CBT_CREATEWND at wnd_scratch+0x40 = { lpcs=&CREATESTRUCT, hwndInsertAfter=0 }
    ;; CREATESTRUCT was already populated above.
    (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x40)) (i32.add (call $wnd_scratch) (i32.const 0x00)))
    (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x44)) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 52)))
    ;; Preserve an outer hook dispatch across re-entrant child creation.
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (global.get $hook_active_node))
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.const 0x31544243)) ;; "CBT1"
    ;; Push stdcall hook args: lParam, wParam, nCode
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.add (call $wnd_scratch) (i32.const 0x40)))  ;; lParam = &CBT_CREATEWND
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $hwnd))                               ;; wParam = child hwnd
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.const 3))                                         ;; nCode = HCBT_CREATEWND
    ;; Push CACA0026 return thunk
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (global.get $child_cbt_ret_thunk))
    (i32.store offset=0 (global.get $reg_base) (local.get $hwnd))
    (global.set $eip (call $hook_dispatch_enter (i32.const 5)))
    (global.set $steps (i32.const 0))
    (return)))
    ;; No CBT hook and not a native control: dispatch custom child WM_NCCREATE
    ;; and WM_CREATE synchronously while the caller's CREATESTRUCT is still
    ;; live, then chain the paired WM_SIZE through CACA0027. This prevents bursts of custom
    ;; child windows from overwriting the single pending_child_create/size slot
    ;; before the app enters its message loop (VCL TPanel startup does this).
    (if (i32.eqz (global.get $cbt_hook_proc))
      (then
        (local.set $tmp (call $wnd_table_get (local.get $hwnd)))
        (if (i32.and
              (i32.and
                (i32.and (i32.ne (local.get $tmp) (i32.const 0))
                         (i32.ne (local.get $tmp) (global.get $WNDPROC_CTRL_NATIVE)))
                (i32.ne (local.get $tmp) (global.get $WNDPROC_BUILTIN)))
              (i32.lt_u (local.get $tmp) (i32.const 0xFFFF0000)))
          (then
            (local.set $v (global.get $pending_child_size))
            (if (i32.ne (global.get $pending_child_size_hwnd) (local.get $hwnd))
              (then (local.set $v (i32.const 0))))
            (global.set $pending_child_create (i32.const 0))
            ;; A Win16 caller cannot resume the 32-bit CACA0027 frame this
            ;; branch builds: $win16_call32_end_redirected deliberately
            ;; discards that frame and re-enters the child with a Pascal one.
            ;; Leave the paired size where the Win16 wrapper can move it onto
            ;; its own continuation record. Native Win32 callers still consume
            ;; it here as before.
            (if (i32.eqz (global.get $win16_in_call32))
              (then
                (global.set $pending_child_size (i32.const 0))
                (global.set $pending_child_size_hwnd (i32.const 0))))
            (global.set $createwnd_saved_hwnd (local.get $hwnd))
            (global.set $createwnd_saved_ret (call $gl32 (i32.load offset=16 (global.get $reg_base))))
            (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 52)))
            ;; CACA0027 stack frame: saved_ret, saved_hwnd, saved_size.
            (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
            (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $v))
            (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
            (call $gs32 (i32.load offset=16 (global.get $reg_base)) (global.get $createwnd_saved_hwnd))
            (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
            (call $gs32 (i32.load offset=16 (global.get $reg_base)) (global.get $createwnd_saved_ret))
            (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
            (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.add (call $wnd_scratch) (i32.const 0x00)))
            (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
            (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.const 0))
            (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
            (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.const 0x0081))
            (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
            (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $hwnd))
            (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
            (call $gs32 (i32.load offset=16 (global.get $reg_base)) (global.get $child_create_nccreate_ret_thunk))
            (i32.store offset=0 (global.get $reg_base) (local.get $hwnd))
            (global.set $eip (local.get $tmp))
            (global.set $steps (i32.const 0))
            (return)))))
    ))
    (i32.store offset=0 (global.get $reg_base) (local.get $hwnd))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 52))) (return)
  )

  ;; A retained application DLGPROC is a real top-level UI candidate even
  ;; though its WND_RECORD exposes USER's WNDPROC_DIALOG marker.  Resource
  ;; dialogs can become visible inside CreateDialogParamA without making a
  ;; later ShowWindow call, so promote them here while the previous main HWND
  ;; is still only an invisible framework helper.  CACA0001 delivers the
  ;; ordinary implicit-show activation sequence after WM_INITDIALOG returns.
  (func $created_dialog_promote_app_main (param $hwnd i32) (param $dlgproc i32)
    ;; A hidden modeless dialog is not an implicit ShowWindow operation.
    (if (i32.eqz (i32.and (call $wnd_get_style (local.get $hwnd)) (i32.const 0x10000000)))
      (then (return)))
    (if (i32.and
          (i32.and
            (i32.and
              (i32.ne (local.get $dlgproc) (i32.const 0))
              (i32.eqz (global.get $show_window_activated)))
            (i32.and
              (i32.eqz (call $wnd_get_parent (local.get $hwnd)))
              (i32.eqz (call $wnd_get_owner (local.get $hwnd)))))
          (i32.or
            (i32.eqz (global.get $main_hwnd))
            (i32.eqz (call $wnd_is_effectively_visible (global.get $main_hwnd)))))
      (then
        (call $main_hwnd_adopt (local.get $hwnd))
        (global.set $createwnd_implicit_show (i32.const 1)))))

  ;; 68: CreateDialogParamA
  ;; WM_INITDIALOG is sent before USER displays a modeless dialog, so the
  ;; dialog ancestor itself may still be hidden. Eligibility is therefore the
  ;; child's own WS_VISIBLE/WS_DISABLED/WS_TABSTOP style, not effective
  ;; visibility through all ancestors as ordinary keyboard traversal uses.
  (func $dialog_first_init_tabstop (param $dlg i32) (result i32)
    (local $slot i32) (local $child i32) (local $style i32)
    (block $done (loop $scan
      (local.set $slot (call $wnd_next_child_slot (local.get $dlg) (local.get $slot)))
      (br_if $done (i32.lt_s (local.get $slot) (i32.const 0)))
      (local.set $child (call $wnd_slot_hwnd (local.get $slot)))
      (local.set $style (call $wnd_get_style (local.get $child)))
      (if (i32.and
            (i32.eq
              (i32.and (local.get $style) (i32.const 0x18010000))
              (i32.const 0x10010000))
            (i32.ne (local.get $child) (local.get $dlg)))
        (then (return (local.get $child))))
      (local.set $slot (i32.add (local.get $slot) (i32.const 1)))
      (br $scan)))
    (i32.const 0))

  ;; Apply USER's post-WM_INITDIALOG default-focus rule. The candidate is the
  ;; control passed in wParam before the callback; a zero candidate stays zero
  ;; even if the callback creates a new tab stop. When the callback disables
  ;; or hides that control, rescan after it returns as documented and choose
  ;; the first control that is still eligible.
  (func $dialog_apply_init_focus
    (param $dlg i32) (param $candidate i32) (param $accepted i32)
    (local $target i32)
    (if (i32.or (i32.eqz (local.get $candidate)) (i32.eqz (local.get $accepted)))
      (then (return)))
    (local.set $target (call $dialog_first_init_tabstop (local.get $dlg)))
    (if (i32.eqz (local.get $target)) (then (return)))
    (call $set_focus (local.get $target))
    (if (i32.eq (call $ctrl_table_get_class (local.get $target)) (i32.const 2))
      (then
        (drop (call $wnd_send_message
          (local.get $target)
          (i32.const 0x00B1)  ;; EM_SETSEL
          (i32.const 0)
          (i32.const -1))))))

  (func $handle_CreateDialogParamA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $ret_addr i32) (local $hwnd i32) (local $dlg_wndproc i32)
    (local $ctrl_count i32) (local $i i32) (local $ctrl_hwnd i32) (local $dlg_rec i32)
    ;; Allocate HWND from next_hwnd
    (local.set $hwnd (global.get $next_hwnd))
    (global.set $next_hwnd (i32.add (global.get $next_hwnd) (i32.const 1)))
    ;; Save dialog hwnd for IsChild/SendMessage routing
    (global.set $dlg_hwnd (local.get $hwnd))
    ;; Clear quit_flag — dialog recreation (e.g. calc mode switch) cancels pending quit
    (global.set $quit_flag (i32.const 0))
    ;; Resolve the dialog's procedure: prefer the supplied DlgProc (arg3); if
    ;; NULL, fall back to a registered class wndproc (calc.exe's RT_DIALOG
    ;; template specifies class="SciCalc" and passes NULL DlgProc — without
    ;; this fallback, $wnd_send_message(dlg, WM_DRAWITEM) from owner-draw
    ;; buttons finds a 0 wndproc and drops the message).
    (local.set $dlg_wndproc (local.get $arg3))
    (if (i32.eqz (local.get $dlg_wndproc))
      (then
        (if (global.get $wndproc_addr2)
          (then (local.set $dlg_wndproc (global.get $wndproc_addr2)))
          (else (local.set $dlg_wndproc (global.get $wndproc_addr))))))
    ;; USER windows created with a DLGPROC use DefDlgProc as their actual
    ;; WNDPROC. Keep that distinction so frameworks can subclass the HWND and
    ;; later CallWindowProc the saved default-procedure marker. A NULL DlgProc
    ;; with a custom registered class remains a normal class window procedure.
    (if (local.get $arg3)
      (then
        (call $wnd_table_set (local.get $hwnd) (global.get $WNDPROC_DIALOG))
        (drop (call $dialog_proc_set (local.get $hwnd) (local.get $arg3))))
      (else
        (call $wnd_table_set (local.get $hwnd) (local.get $dlg_wndproc))))
    ;; Record parent hwnd so GetParent returns the hosting window before
    ;; child dialogs update their outer title.
    (call $wnd_set_parent (local.get $hwnd) (local.get $arg2))
    ;; Parse RT_DIALOG template entirely in WAT: allocates child HWNDs,
    ;; fills CONTROL_TABLE + CONTROL_GEOM, sends WM_CREATE to each
    ;; control, stashes header state in WND_DLG_RECORDS[slot]. Handles
    ;; both integer template IDs and guest string pointers (named
    ;; entries) via $find_resource. Route lookup through hInstance so
    ;; templates in a satellite DLL resolve.
    (call $push_rsrc_ctx (local.get $arg0))
    (drop (call $dlg_load (local.get $hwnd) (local.get $arg1)))
    (call $pop_rsrc_ctx)
    ;; With no DLGPROC, USER gives the window its template's class procedure,
    ;; and a template that names no class gets the dialog class, DefDlgProc.
    ;; Handing it the app's own registered wndproc instead (the fallback above,
    ;; which predates class parsing) made MFC's CBT subclass see AfxWndProc as
    ;; the old procedure and keep no super proc, so WM_ERASEBKGND went to
    ;; DefWindowProc and the NULL-brush dialog class erased nothing: SimCity
    ;; 2000's CDialogBar status bar drew each message over the last one.
    (if (i32.eqz (local.get $arg3))
      (then
        (if (global.get $dlg_tmpl_class_wndproc)
          (then (call $wnd_table_set (local.get $hwnd) (global.get $dlg_tmpl_class_wndproc)))
          (else
            (call $wnd_table_set (local.get $hwnd) (global.get $WNDPROC_DIALOG))
            (drop (call $dialog_proc_set (local.get $hwnd) (i32.const 0)))))))
    ;; Dialog owner vs parent follows normal CreateWindow rules. Keep the
    ;; early parent assignment above for legacy WM_INITDIALOG/GetParent timing,
    ;; then normalize once the template style is known.
    (if (i32.and (call $wnd_get_style (local.get $hwnd)) (i32.const 0x40000000))
      (then
        (call $wnd_set_parent (local.get $hwnd) (local.get $arg2)))
      (else
        (call $wnd_set_parent (local.get $hwnd) (i32.const 0))
        (call $wnd_set_owner (local.get $hwnd) (local.get $arg2))))
    (call $created_dialog_promote_app_main (local.get $hwnd) (local.get $arg3))
    ;; Some apps create a hidden top-level system-class helper before their
    ;; real UI (calc.exe creates a zero-size EDIT "CalcMsgPumpWnd"). Win98 is
    ;; fine with that because messages are hwnd-targeted. Our emulator has a
    ;; convenience main_hwnd used by tests/default input routing, so promote
    ;; the first real dialog when main_hwnd currently points at a WAT-native
    ;; helper window. A modeless WS_CHILD page created by a modal dialog's
    ;; WM_INITDIALOG is never an application main, even before the outer
    ;; dialog has shown or assigned a main HWND. Retain the real top-level
    ;; selection on its ordinary ShowWindow path.
    (if (i32.and
          (i32.eqz (i32.and (call $wnd_get_style (local.get $hwnd)) (i32.const 0x40000000)))
          (i32.or
            (i32.eqz (global.get $main_hwnd))
            (i32.eq (call $wnd_table_get (global.get $main_hwnd))
                    (global.get $WNDPROC_CTRL_NATIVE))))
      (then (call $main_hwnd_adopt (local.get $hwnd))))
    ;; Tell the renderer the dialog has been loaded; it builds its JS
    ;; window object by reading header + control state via the dlg_* /
    ;; ctrl_* exports. No template parsing on the JS side.
    (call $host_dialog_loaded (local.get $hwnd) (local.get $arg2))
    ;; Owner-relative template placement / DS_CENTER — see
    ;; $dlg_place_owner_relative and the matching call in $handle_DialogBoxParamA.
    (call $dlg_place_owner_relative (local.get $hwnd))
    ;; Indirect templates have the same visibility contract as resource
    ;; templates. In particular, MFC owns the later show from its modal loop;
    ;; exposing a hidden dialog here displays unfinished WM_INITDIALOG work.
    ;; Populate WAT CLIENT_RECT from the same non-client metrics used for
    ;; painting. Coordinate conversion APIs depend on this for child pages
    ;; hosted inside dialog client areas.
    (call $defwndproc_do_nccalcsize (local.get $hwnd))
    ;; CreateWindowEx seeds the first WM_SIZE payload, but resource dialogs
    ;; bypass that path. Seed it from the finalized client rectangle so the
    ;; first ShowWindow activation chain does not deliver a bogus 0x0 resize.
    ;; Font Viewer's MFC layout otherwise collapses its sample pane.
    (if (i32.and
          (i32.eq (local.get $hwnd) (global.get $main_hwnd))
          (i32.eqz (i32.and (call $wnd_get_style (local.get $hwnd)) (i32.const 0x40000000))))
      (then
        (global.set $pending_wm_size
          (call $host_get_window_client_size (local.get $hwnd)))))
    ;; Resource dialogs do not pass through CreateWindowEx's initial
    ;; non-client paint. Draw their frame synchronously before the modal loop
    ;; can present child controls, then retain normal NC invalidation for later
    ;; exposure. Paint Attributes otherwise opens as a bare client-colored
    ;; sheet because its modal pump does not drain NC_FLAGS before presenting.
    (call $defwndproc_do_ncpaint (local.get $hwnd))
    (call $nc_flags_set (local.get $hwnd) (i32.const 3))
    ;; Fill dialog client area with COLOR_BTNFACE (see DialogBoxParamA
    ;; for rationale — template DlgProcs rarely handle WM_PAINT).
    (call $dlg_fill_bkgnd (local.get $hwnd))
    ;; Mark each child control dirty for the normal paint pump only if the
    ;; dialog is visible at creation. Hidden modeless dialogs/pages are not
    ;; painted by Win98 until ShowWindow makes the parent visible.
    ;;
    ;; Walk children via parent linkage — combobox WM_CREATE may have added
    ;; auxiliary windows (inner listbox / WS_POPUP shell) that interleave
    ;; with dialog controls and break the dlg_hwnd+1+i contiguous assumption.
    (if (i32.and (call $wnd_get_style (local.get $hwnd)) (i32.const 0x10000000))
      (then
        (local.set $i (i32.const 0))
        (block $done (loop $push_loop
          (local.set $i (call $wnd_next_child_slot (local.get $hwnd) (local.get $i)))
          (br_if $done (i32.eq (local.get $i) (i32.const -1)))
          (local.set $ctrl_hwnd (call $wnd_slot_hwnd (local.get $i)))
          (if (i32.and (call $wnd_get_style (local.get $ctrl_hwnd)) (i32.const 0x10000000))
            (then (call $paint_flag_set_inv (local.get $ctrl_hwnd))))
          (local.set $i (i32.add (local.get $i) (i32.const 1)))
          (br $push_loop)))
        ;; …and the dialog's own client area. A DlgProc that ignores WM_PAINT
        ;; costs nothing (the background is already filled and the pump's take
        ;; clears the flag, so there is no repaint loop), but one that draws
        ;; its client itself never gets a single paint otherwise. See the
        ;; matching seed in $handle_DialogBoxParamA.
        (call $paint_flag_set_inv (local.get $hwnd))))
    ;; Do not synchronously paint children during CreateDialogParamA. Nested
    ;; wizard pages can be created before USER has finalized the parent/child
    ;; visible region, and painting them now leaves pixels that a later parent
    ;; erase can wipe. Seeded paint is drained by ShowWindow/GetMessage once
    ;; the visible clipped window tree is stable.
    ;; Fire WH_CBT/HCBT_CREATEWND for modeless dialogs. MFC's dialog
    ;; creation path installs a CBT hook and uses it to attach the freshly
    ;; created HWND to the CWnd/CDialog object before WM_INITDIALOG.
    (if (global.get $cbt_hook_proc)
      (then
        (global.set $dialog_cbt_saved_hwnd (local.get $hwnd))
        (global.set $dialog_cbt_saved_ret (call $gl32 (i32.load offset=16 (global.get $reg_base))))
        (global.set $dialog_cbt_saved_proc (local.get $arg3))
        (global.set $dialog_cbt_saved_lparam (local.get $arg4))
        (local.set $dlg_rec (call $dlg_record_for_hwnd (local.get $hwnd)))
        ;; Build a CREATESTRUCT at wnd_scratch+0x00 and CBT_CREATEWND at
        ;; wnd_scratch+0x40, matching the CreateWindowEx CBT path.
        (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x00)) (local.get $arg4)) ;; lpCreateParams
        (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x04)) (local.get $arg0)) ;; hInstance
        (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x08)) (i32.const 0))     ;; hMenu
        (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x0c)) (local.get $arg2)) ;; hwndParent
        (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x10))
          (select (i32.load16_s (i32.add (local.get $dlg_rec) (i32.const 18))) (i32.const 0) (local.get $dlg_rec)))
        (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x14))
          (select (i32.load16_s (i32.add (local.get $dlg_rec) (i32.const 16))) (i32.const 0) (local.get $dlg_rec)))
        (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x18))
          (select (i32.load16_s (i32.add (local.get $dlg_rec) (i32.const 14))) (i32.const 0) (local.get $dlg_rec)))
        (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x1c))
          (select (i32.load16_s (i32.add (local.get $dlg_rec) (i32.const 12))) (i32.const 0) (local.get $dlg_rec)))
        (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x20)) (call $wnd_get_style (local.get $hwnd)))
        (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x24))
          (select (i32.load (i32.add (local.get $dlg_rec) (i32.const 20))) (i32.const 0) (local.get $dlg_rec)))
        (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x28)) (i32.const 0))     ;; lpszClass
        (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x2c))
          (select (i32.load (i32.add (local.get $dlg_rec) (i32.const 8))) (i32.const 0) (local.get $dlg_rec)))
        (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x40)) (i32.add (call $wnd_scratch) (i32.const 0x00)))
        (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x44)) (i32.const 0))
        ;; Pop CreateDialogParamA frame (ret + 5 args = 24 bytes), then
        ;; call the hook. CACA0028 resumes into WM_INITDIALOG or returns.
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
        ;; Preserve an outer hook dispatch across re-entrant dialog creation.
        (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
        (call $gs32 (i32.load offset=16 (global.get $reg_base)) (global.get $hook_active_node))
        (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
        (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.const 0x31544243)) ;; "CBT1"
        (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
        (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.add (call $wnd_scratch) (i32.const 0x40)))
        (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
        (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $hwnd))
        (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
        (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.const 3))
        (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
        (call $gs32 (i32.load offset=16 (global.get $reg_base)) (global.get $dialog_cbt_ret_thunk))
        (i32.store offset=0 (global.get $reg_base) (local.get $hwnd))
        (global.set $eip (call $hook_dispatch_enter (i32.const 5)))
        (global.set $steps (i32.const 0))
        (return)))
    ;; If dlgProc is provided, dispatch WM_INITDIALOG
    (if (local.get $arg3)
      (then
        (local.set $ctrl_hwnd (call $dialog_first_init_tabstop (local.get $hwnd)))
        ;; Save return address for CACA0001 continuation
        (local.set $ret_addr (call $gl32 (i32.load offset=16 (global.get $reg_base))))
        ;; Pop CreateDialogParamA frame (ret + 5 args = 24 bytes)
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
        ;; Push saved_ret + hwnd for CACA0001 continuation (below DlgProc args)
        (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
        (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $hwnd))  ;; saved_hwnd (eax after CACA0001)
        (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
        (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $ret_addr))  ;; saved_ret
        ;; A private stack marker and candidate let the shared CACA0001 thunk
        ;; honor the DLGPROC's BOOL return without a nest-unsafe global.
        (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
        (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $ctrl_hwnd))
        (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
        (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.const 0x44494643)) ;; "DIFC"
        ;; Push DlgProc args: hwnd, WM_INITDIALOG, candidate, lParam
        (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
        (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $arg4))  ;; lParam
        (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
        (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $ctrl_hwnd))  ;; wParam
        (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
        (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.const 0x110))  ;; WM_INITDIALOG
        (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
        (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $hwnd))  ;; hwnd
        ;; Push CACA0001 (createwnd_ret_thunk) as return address
        (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
        (call $gs32 (i32.load offset=16 (global.get $reg_base)) (global.get $createwnd_ret_thunk))
        ;; Jump to dialog proc
        (global.set $eip (local.get $arg3))
        (global.set $steps (i32.const 0))
        (return)))
    ;; No dlgProc — just return hwnd
    (i32.store offset=0 (global.get $reg_base) (local.get $hwnd))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))) (return)
  )

  ;; Shared ANSI/Wide message-box presentation. Wide strings are narrowed into
  ;; temporary guest buffers only until create_msgbox_dialog has copied them
  ;; into the window/control tables. $stack_advance differs between the
  ;; ordinary four-argument API and MessageBoxIndirectA's structure argument.
  (func $handle_MessageBox_core (param $owner i32) (param $text i32)
                                (param $caption i32) (param $type i32)
                                (param $stack_advance i32) (param $wide i32)
    (local $dlg i32) (local $cap_wa i32) (local $text_wa i32)
    (local $cap_gp i32) (local $text_gp i32) (local $n i32)
    (local $input i32) (local $wa i32) (local $copy i32)
    (local $which i32) (local $i i32)
    (call $modal_capture_nonvolatile)
    (if (local.get $wide)
      (then
        (if (i32.ge_u (local.get $text) (i32.const 0x10000))
          (then
            (local.set $n (i32.add (call $guest_wcslen (local.get $text)) (i32.const 1)))
            (local.set $text_gp (call $heap_alloc (local.get $n)))
            (if (local.get $text_gp)
              (then
                (drop (call $wide_to_ansi
                  (local.get $text) (local.get $text_gp) (local.get $n)))
                (local.set $text_wa (call $g2w (local.get $text_gp)))))))
        (if (i32.ge_u (local.get $caption) (i32.const 0x10000))
          (then
            (local.set $n (i32.add (call $guest_wcslen (local.get $caption)) (i32.const 1)))
            (local.set $cap_gp (call $heap_alloc (local.get $n)))
            (if (local.get $cap_gp)
              (then
                (drop (call $wide_to_ansi
                  (local.get $caption) (local.get $cap_gp) (local.get $n)))
                (local.set $cap_wa (call $g2w (local.get $cap_gp))))))))
      (else
        (block $ansi_ready
          (block $ansi_failed
            (loop $stage
              (local.set $input (select (local.get $caption) (local.get $text) (local.get $which)))
              (local.set $copy (i32.const 0))
              (local.set $wa (call $g2w_affine_span (local.get $input) (i32.const 1)))
              ;; Preserve g2w's ordinary NULL/unmapped sentinel effects. Shared
              ;; authority has no linear alias, even for a single byte.
              (if (i32.and
                    (i32.eq (local.get $wa) (global.get $NULL_SENTINEL))
                    (i32.eqz (call $shared_heap_address (local.get $input))))
                (then (local.set $wa (call $g2w (local.get $input))))
                (else
                  ;; Size the whole NUL-terminated input, without guest_strlen's
                  ;; bounded-caller cap. Refuse address/count overflow before
                  ;; allocation or copying; never truncate a dialog string.
                  (local.set $n (i32.const 0))
                  (block $sized (loop $scan
                    (br_if $ansi_failed (i32.or
                      (i32.ge_u (local.get $n) (i32.const 0x7FFFFFF0))
                      (i32.gt_u (local.get $n) (i32.sub (i32.const -1) (local.get $input)))))
                    (br_if $sized (i32.eqz (call $gl8 (i32.add (local.get $input) (local.get $n)))))
                    (local.set $n (i32.add (local.get $n) (i32.const 1)))
                    (br $scan)))
                  (local.set $n (i32.add (local.get $n) (i32.const 1)))
                  (local.set $wa (call $g2w_affine_span (local.get $input) (local.get $n)))
                  (if (i32.eq (local.get $wa) (global.get $NULL_SENTINEL))
                    (then
                      (local.set $copy (call $heap_alloc (local.get $n)))
                      (br_if $ansi_failed (i32.eqz (local.get $copy)))
                      (local.set $wa (call $g2w (local.get $copy)))
                      (local.set $i (i32.const 0))
                      (loop $gather
                        (i32.store8 (i32.add (local.get $wa) (local.get $i))
                          (call $gl8 (i32.add (local.get $input) (local.get $i))))
                        (local.set $i (i32.add (local.get $i) (i32.const 1)))
                        (br_if $gather (i32.lt_u (local.get $i) (local.get $n))))))))
              (if (local.get $which)
                (then (local.set $cap_wa (local.get $wa)) (local.set $cap_gp (local.get $copy)))
                (else (local.set $text_wa (local.get $wa)) (local.set $text_gp (local.get $copy))))
              (local.set $which (i32.add (local.get $which) (i32.const 1)))
              (br_if $stage (i32.lt_u (local.get $which) (i32.const 2))))
            (br $ansi_ready))
          (if (local.get $text_gp) (then (call $heap_free (local.get $text_gp))))
          (i32.store (global.get $reg_base) (i32.const 0))
          (i32.store offset=16 (global.get $reg_base)
            (i32.add (i32.load offset=16 (global.get $reg_base)) (local.get $stack_advance)))
          (return))))
    ;; Log via existing host hook so traces still show the text.
    (drop (call $host_message_box (local.get $owner)
      (local.get $text_wa) (local.get $cap_wa) (local.get $type)))
    (local.set $dlg (global.get $next_hwnd))
    (global.set $next_hwnd (i32.add (global.get $next_hwnd) (i32.const 1)))
    (local.set $cap_wa
      (select (local.get $cap_wa) (i32.const 0) (local.get $caption)))
    (call $create_msgbox_dialog
      (local.get $dlg) (local.get $owner)
      (local.get $cap_wa) (local.get $text_wa)
      (local.get $type))
    (if (local.get $text_gp) (then (call $heap_free (local.get $text_gp))))
    (if (local.get $cap_gp) (then (call $heap_free (local.get $cap_gp))))
    (call $native_nested_messagebox_begin (local.get $dlg))
    (call $modal_begin (local.get $dlg) (local.get $stack_advance)))

  ;; 69: MessageBoxA(hWnd, lpText, lpCaption, uType) — build a real modal
  ;; via $create_msgbox_dialog + $modal_begin. Result code (IDOK/IDCANCEL/...)
  ;; is delivered into EAX through the CACA0006 modal pump when the user
  ;; (or a test driver) clicks a button.
  (func $handle_MessageBoxA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (call $handle_MessageBox_core (local.get $arg0) (local.get $arg1)
      (local.get $arg2) (local.get $arg3) (i32.const 20) (i32.const 0)))

  ;; MessageBoxExA(hWnd, lpText, lpCaption, uType, wLanguageId): MessageBoxA
  ;; plus the language of the button captions, which this renderer draws in
  ;; English either way. Starlancer's packed lancer.exe resolves it by name
  ;; and exits before its entry point when GetProcAddress returns NULL.
  (func $handle_MessageBoxExA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (call $handle_MessageBox_core (local.get $arg0) (local.get $arg1)
      (local.get $arg2) (local.get $arg3) (i32.const 24) (i32.const 0)))

  ;; MessageBoxIndirectA(lpMsgBoxParams). MSGBOXPARAMSA is ten DWORDs; icon,
  ;; help callback/context, and language affect decoration/notifications but
  ;; not the owner/text/caption/button behavior this renderer implements.
  (func $handle_MessageBoxIndirectA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (i32.eqz (local.get $arg0))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
        (return)))
    ;; Read only the consumed fields through guest authority before entering
    ;; the modal core; no linear alias or span survives the dialog yield.
    (call $handle_MessageBox_core
      (call $gl32 (i32.add (local.get $arg0) (i32.const 4)))
      (call $gl32 (i32.add (local.get $arg0) (i32.const 12)))
      (call $gl32 (i32.add (local.get $arg0) (i32.const 16)))
      (call $gl32 (i32.add (local.get $arg0) (i32.const 20)))
      (i32.const 8) (i32.const 0)))

  ;; 70: MessageBeep(uType) — play system sound via host
  (func $handle_MessageBeep (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (call $host_message_beep (local.get $arg0))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))  ;; stdcall, 1 arg
  )

  ;; First activation belongs to the application, not only its shown HWND.
  ;; Snapshot other existing top-level windows on this input thread before
  ;; callbacks. Hidden and disabled windows participate; children and message
  ;; windows do not. Identity generations reject destruction/recycling. The
  ;; invocation-owned stack frame survives ordinary lazy-IO and scheduler
  ;; yields; it never runs a callback in a bounded nested interpreter loop.
  (func $startup_app_activation_begin (param $primary i32)
    (local $saved i32) (local $frame i32) (local $i i32) (local $n i32)
    (local $h i32) (local $p i32)
    (local.set $saved (i32.load offset=16 (global.get $reg_base)))
    (local.set $frame (i32.sub (local.get $saved)
      (i32.add (i32.const 32) (i32.mul (global.get $MAX_WINDOWS) (i32.const 16)))))
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (global.get $MAX_WINDOWS)))
      (local.set $h (call $wnd_slot_hwnd (local.get $i)))
      (if (i32.and
            (i32.and (i32.ne (local.get $h) (i32.const 0))
              (i32.ne (local.get $h) (local.get $primary)))
            (i32.and
              (i32.and (i32.eq (call $wnd_get_thread (local.get $h))
                  (global.get $current_thread_id))
                (i32.eqz (call $wnd_lookup_retired (local.get $h))))
              (i32.and
                (i32.eqz (i32.and (call $wnd_get_style (local.get $h)) (i32.const 0x40000000)))
                (i32.ne (call $wnd_get_parent (local.get $h)) (i32.const -3)))))
        (then
          (local.set $p (i32.add (i32.add (local.get $frame) (i32.const 32))
            (i32.mul (local.get $n) (i32.const 16))))
          (call $gs32 (local.get $p) (local.get $h))
          (i64.store offset=8 (call $g2w (local.get $p)) (call $wnd_lookup_generation (local.get $h)))
          (local.set $n (i32.add (local.get $n) (i32.const 1)))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (call $gs32 (local.get $frame) (i32.const 0x41505041)) ;; APPA
    (call $gs32 (i32.add (local.get $frame) (i32.const 4)) (local.get $n))
    (call $gs32 (i32.add (local.get $frame) (i32.const 8)) (i32.const 0))
    (call $gs32 (i32.add (local.get $frame) (i32.const 12)) (local.get $saved))
    (call $gs32 (i32.add (local.get $frame) (i32.const 16)) (local.get $primary))
    (i32.store offset=16 (global.get $reg_base) (local.get $frame)))

  (func $startup_app_activation_next
    (local $frame i32) (local $i i32) (local $p i32) (local $h i32) (local $proc i32)
    (local.set $frame (i32.load offset=16 (global.get $reg_base)))
    (local.set $i (call $gl32 (i32.add (local.get $frame) (i32.const 8))))
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i)
        (call $gl32 (i32.add (local.get $frame) (i32.const 4)))))
      (local.set $p (i32.add (i32.add (local.get $frame) (i32.const 32))
        (i32.mul (local.get $i) (i32.const 16))))
      (local.set $h (call $gl32 (local.get $p)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (call $gs32 (i32.add (local.get $frame) (i32.const 8)) (local.get $i))
      (if (i32.and (call $wnd_lookup_live (local.get $h))
            (i64.eq (i64.load offset=8 (call $g2w (local.get $p)))
              (call $wnd_lookup_generation (local.get $h))))
        (then
          (local.set $proc (call $wnd_table_get (local.get $h)))
          (if (i32.eq (local.get $proc) (global.get $WNDPROC_DIALOG))
            (then (local.set $proc (call $dialog_proc_get (local.get $h)))))
          (if (i32.and (i32.ne (local.get $proc) (i32.const 0))
                (i32.lt_u (local.get $proc) (i32.const 0xFFFF0000)))
            (then
              (call $gs32 (i32.add (local.get $frame) (i32.const 16)) (local.get $h))
              (call $gs32 (i32.sub (local.get $frame) (i32.const 4)) (i32.const 0))
              (call $gs32 (i32.sub (local.get $frame) (i32.const 8)) (i32.const 1))
              (call $gs32 (i32.sub (local.get $frame) (i32.const 12)) (i32.const 0x001C))
              (call $gs32 (i32.sub (local.get $frame) (i32.const 16)) (local.get $h))
              (call $gs32 (i32.sub (local.get $frame) (i32.const 20)) (global.get $createwnd_ret_thunk))
              (i32.store offset=16 (global.get $reg_base) (i32.sub (local.get $frame) (i32.const 20)))
              (global.set $eip (local.get $proc))
              (global.set $steps (i32.const 0))
              (return)))))
      (br $scan)))
    (i32.store offset=16 (global.get $reg_base)
      (call $gl32 (i32.add (local.get $frame) (i32.const 12))))
    (global.set $eip (global.get $createwnd_activate_thunk))
    (global.set $steps (i32.const 0)))

  ;; 71: ShowWindow
  (func $handle_ShowWindow (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (call $show_window_core (local.get $arg0) (local.get $arg1)
          (local.get $arg2) (local.get $arg3) (local.get $arg4) (local.get $name_ptr) (i32.const 0) (i32.const 0))
      (then
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))))))

  ;; Result convention: 0 ShowWindow visibility, 1 placement success,
  ;; 2 private ShowWindowAsync DispatchMessage result. Keep it across callbacks.
  (func $show_window_result (param $kind i32) (param $visible i32) (result i32)
    (select (i32.eq (local.get $kind) (i32.const 1)) (local.get $visible) (local.get $kind)))

  ;; Placement shares the show operation, but its BOOL means success rather
  ;; than prior visibility. Carry that return convention into the owned
  ;; startup continuation frame; an EAX write before the callback is lost.
  ;; Returns 1 for ordinary caller cleanup, 0 if a continuation owns the frame.
  (func $show_window_core (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32) (param $placement i32) (param $notified i32) (result i32)
    (local $packed i32) (local $wndproc i32) (local $app_wndproc i32)
    (local $client_size i32)
    (local $was_visible i32)
    (local $was_zoomed i32)
    (local $rect i32)
    (local $frame i32)
    (local $send_size i32)
    (if (i32.or (i32.eqz (local.get $arg0))
          (i32.eqz (call $wnd_lookup_live (local.get $arg0))))
      (then
        ;; A WM_SHOWWINDOW continuation still owns its entry visibility even
        ;; if the callback destroyed the target. Complete that invocation
        ;; without publishing a stale host show or using the callback LRESULT.
        ;; Placement/async retain their failure/zero convention here.
        (global.set $last_error (i32.const 1400))
        (i32.store (global.get $reg_base)
          (select (i32.const 0)
            (i32.shr_u (local.get $notified) (i32.const 1))
            (local.get $placement)))
        (return (i32.const 1))))
    (if (local.get $notified)
      (then (local.set $was_visible (i32.shr_u (local.get $notified) (i32.const 1))))
      (else
        (local.set $arg1 (call $startup_show_select
          (call $wnd_get_style (local.get $arg0)) (call $wnd_get_owner (local.get $arg0)) (local.get $arg1)))
        (local.set $was_visible (i32.ne
          (i32.and (call $wnd_get_style (local.get $arg0)) (i32.const 0x10000000))
          (i32.const 0)))))
    ;; Visible, maximized and not iconic: SW_SHOWMAXIMIZED changes nothing
    ;; (Wine WINPOS_MinMaximize answers SWP_NOSIZE|SWP_NOMOVE), so no WM_SIZE.
    (local.set $was_zoomed (i32.and (local.get $was_visible)
      (i32.and (call $wnd_max_get (local.get $arg0))
               (i32.eqz (call $wnd_min_get (local.get $arg0))))))
    ;; WM_SHOWWINDOW(fShow=wParam, status=lParam=0 for ShowWindow API) before
    ;; the host toggles visibility, so wndprocs can observe the transition.
    ;; Only a visibility change sends it (Wine show_window: show != was_visible);
    ;; a wndproc that re-shows its visible window must not get another one.
    (if (i32.and (i32.eqz (local.get $notified))
          (i32.ne (i32.ne (local.get $arg1) (i32.const 0)) (local.get $was_visible)))
      (then
        ;; WM_SHOWWINDOW is sent, not posted. Its resources must be ready
        ;; before activation/UpdateWindow paint. A guest-stack continuation
        ;; keeps the invocation alive across lazy-file yields and nested shows.
        (local.set $wndproc (call $wnd_table_get (local.get $arg0)))
        (if (i32.eq (local.get $wndproc) (global.get $WNDPROC_DIALOG))
          (then (local.set $wndproc (call $dialog_proc_get (local.get $arg0)))))
        (if (i32.and (i32.and (i32.ne (local.get $wndproc) (i32.const 0))
                (i32.ne (local.get $wndproc) (global.get $WNDPROC_BUILTIN)))
              (i32.lt_u (local.get $wndproc) (i32.const 0xFFFF0000)))
          (then
            (local.set $frame (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 48)))
            (call $gs32 (local.get $frame) (global.get $createwnd_ret_thunk))
            (call $gs32 (i32.add (local.get $frame) (i32.const 4)) (local.get $arg0))
            (call $gs32 (i32.add (local.get $frame) (i32.const 8)) (i32.const 0x18))
            (call $gs32 (i32.add (local.get $frame) (i32.const 12)) (i32.ne (local.get $arg1) (i32.const 0)))
            (call $gs32 (i32.add (local.get $frame) (i32.const 16)) (i32.const 0))
            (call $gs32 (i32.add (local.get $frame) (i32.const 20)) (i32.const 0x53574E44)) ;; SWND
            (call $gs32 (i32.add (local.get $frame) (i32.const 24)) (local.get $arg0))
            (call $gs32 (i32.add (local.get $frame) (i32.const 28)) (local.get $arg1))
            (call $gs32 (i32.add (local.get $frame) (i32.const 32)) (local.get $placement))
            (call $gs32 (i32.add (local.get $frame) (i32.const 36)) (local.get $was_visible))
            (i64.store offset=40 (call $g2w (local.get $frame)) (call $wnd_lookup_generation (local.get $arg0)))
            (i32.store offset=16 (global.get $reg_base) (local.get $frame))
            (global.set $eip (local.get $wndproc))
            (global.set $steps (i32.const 0))
            (return (i32.const 0))))
        (drop (call $wnd_send_message (local.get $arg0) (i32.const 0x18)
          (i32.ne (local.get $arg1) (i32.const 0)) (i32.const 0)))))
    ;; Reasserting stable visibility needs no renderer round trip. Keep the
    ;; guest-side work below (including activation and the prior-state BOOL).
    ;; Restrict the visible case to an established active top-level: first
    ;; show still needs client dimensions, other windows may need raising, and
    ;; a minimized window must restore its renderer geometry.
    (if (i32.eqz
          (i32.or
            (i32.and (i32.eqz (local.get $arg1)) (i32.eqz (local.get $was_visible)))
            (i32.and
              (i32.and (i32.eq (local.get $arg1) (i32.const 5)) (local.get $was_visible))
              (i32.and
                (i32.and (i32.eqz (call $wnd_get_parent (local.get $arg0)))
                         (i32.eq (local.get $arg0) (global.get $active_hwnd)))
                (i32.and
                  (i32.and (i32.ne (global.get $show_window_activated) (i32.const 0))
                           (i32.eqz (call $show_window_replaces_utility_main (local.get $arg0))))
                  (i32.eqz (call $wnd_min_get (local.get $arg0))))))))
      (then (local.set $client_size (call $host_show_window (local.get $arg0) (local.get $arg1)))))
    ;; Record the minimized/maximized state the command asks for. The renderer
    ;; keeps its own copy for compositing; this is the one the guest reads back
    ;; through IsIconic/IsZoomed/GetWindowPlacement, and it used to not exist —
    ;; those three answered with a constant.
    (call $wnd_apply_show_state (local.get $arg0) (local.get $arg1))
    ;; Sync WS_VISIBLE into the stored GWL_STYLE. MFC (e.g. CDockBar::OnSizeParent)
    ;; skips toolbars whose GetStyle() lacks WS_VISIBLE — without this sync, any
    ;; control bar that relies on CreateWindow-without-WS_VISIBLE + ShowWindow
    ;; (mspaint's Tools/Colors palettes) is filtered out of dock layout.
    (if (local.get $arg1)
      (then
        (drop (call $wnd_set_style (local.get $arg0)
          (i32.or (call $wnd_get_style (local.get $arg0)) (i32.const 0x10000000))))
        ;; A hidden window has no visible region, so CreateWindowEx correctly
        ;; defers its initial erase work. Showing it must re-arm that work
        ;; before the first WM_PAINT. Custom Win9x controls commonly handle
        ;; WM_ERASEBKGND themselves (WinHelp's topic pane fills its authored
        ;; yellow background from window-extra state); queueing only WM_PAINT
        ;; leaves stale parent/default pixels behind.
        ;; This is not a child-only concern. A main window created without
        ;; WS_VISIBLE and shown from WinMain's nCmdShow is the ordinary shape of
        ;; a Win16 app, and one that registers a NULL hbrBackground paints its
        ;; own background in WM_ERASEBKGND — FreeCell's green baize is a
        ;; PATCOPY over GetClientRect, and without the message it never runs.
        (if (i32.or
              (i32.ne (i32.and (call $wnd_get_style (local.get $arg0))
                               (i32.const 0x40000000)) (i32.const 0))
              (i32.eqz (local.get $was_visible)))
          (then (call $nc_flags_set (local.get $arg0) (i32.const 2)))))
      (else
        ;; Ask while the window still counts as visible: the area it covered
        ;; on the shared surface belongs to the parent again.
        (call $wnd_uncover_parent (local.get $arg0))
        (drop (call $wnd_set_style (local.get $arg0)
              (i32.and (call $wnd_get_style (local.get $arg0)) (i32.const 0xEFFFFFFF))))
        ;; A hidden child must not later consume an already-queued paint.
        ;; Win98 validates the hidden window and repaints the parent surface;
        ;; keeping our stale update region lets hidden controls draw fragments
        ;; after SW_HIDE.
        (call $paint_clear_subtree (local.get $arg0))))
    ;; USER sends a newly shown window its current client size. Hidden child
    ;; containers commonly defer layout until this notification; Unreal
    ;; Setup creates its inner owner-draw list only after the hidden wrapper's
    ;; creation-time sizing has completed. A non-main top-level needs the same
    ;; queued notification: its CreateWindow path cannot use pending_wm_size
    ;; because that single slot belongs to main_hwnd. Unreal keeps a visible
    ;; log window as main while showing its separate viewport; without this
    ;; size message WinDrv never allocates the software framebuffer.
    ;; Only the FIRST show: USER clears its need-size flag once the message is
    ;; sent ($wnd_show_sized_get). Paint's text box hides and re-shows itself
    ;; from its own WM_SIZE handler, so a post on every show never ended.
    (if (i32.and
          (i32.and
            (i32.and (i32.ne (local.get $arg1) (i32.const 0))
                     (i32.eqz (local.get $was_visible)))
            (i32.or
              (i32.ne
                (i32.and (call $wnd_get_style (local.get $arg0))
                         (i32.const 0x40000000))
                (i32.const 0))
              (i32.ne (local.get $arg0) (global.get $main_hwnd))))
          (i32.and (i32.ne (local.get $client_size) (i32.const 0))
                   (i32.eqz (call $wnd_show_sized_get (local.get $arg0)))))
      (then
        (call $wnd_show_sized_set (local.get $arg0))
        ;; A top-level window is sized SYNCHRONOUSLY, after ShowWindow's
        ;; activation (Wine show_window: WIN_NEED_SIZE -> send WM_SIZE then
        ;; WM_MOVE). See $send_size below the activation work. Unreal SE's
        ;; GlideDrv viewport is why: OpenWindow -> grSstWinOpen marks the
        ;; viewport fullscreen and paints before the pump runs; a posted
        ;; WM_SIZE arrived after WinDrv stopped allocating its DIB on it,
        ;; and Lock asserted ScreenPointer (WinViewport.cpp:470).
        ;; Overlapped windows only: Wine sets WIN_NEED_SIZE for neither
        ;; WS_CHILD nor WS_POPUP, which creation already sized; those keep
        ;; the queued notification.
        (if (i32.eqz (i32.and (call $wnd_get_style (local.get $arg0))
                              (i32.const 0xC0000000)))
          (then (local.set $send_size (local.get $client_size)))
          (else
            (drop (call $post_queue_push
              (local.get $arg0) (i32.const 0x0005)
              (i32.const 0) (local.get $client_size)))))))
    ;; Some VCL apps create hidden utility/application HWNDs before showing the
    ;; real form. If the stored main window is still invisible, promote the
    ;; first shown app wndproc window so activation/focus reaches the form.
    ;; Owned popups, such as EmPipe's initially shown Next button, must not be
    ;; promoted or later resize/input routing will target a control instead of
    ;; the real frame.
    (if (i32.and
          (i32.and
            (i32.and
              (i32.and
                (i32.and (i32.ne (local.get $arg1) (i32.const 0))
                         (i32.ne (local.get $arg0) (global.get $main_hwnd)))
                (i32.or (i32.eqz (global.get $show_window_activated)) (call $show_window_replaces_utility_main (local.get $arg0))))
              ;; HWND 0 terminates a visible ancestor walk; it is not an
              ;; existing visible main window. Modal initialization may
              ;; create only children before the root's first ShowWindow.
              (i32.or (i32.eqz (global.get $main_hwnd))
                (i32.or (i32.eqz (call $wnd_is_effectively_visible (global.get $main_hwnd))) (call $show_window_replaces_utility_main (local.get $arg0)))))
            (i32.eqz (call $wnd_get_parent (local.get $arg0))))
          (i32.or (i32.eqz (call $wnd_get_owner (local.get $arg0))) (call $show_window_replaces_utility_main (local.get $arg0))))
      (then
        (local.set $wndproc (call $wnd_table_get (local.get $arg0)))
        ;; A dialog record exposes USER's WNDPROC_DIALOG marker in the window
        ;; table, but its retained DLGPROC is still the application's real
        ;; callback. Treat that callback like an ordinary guest wndproc when
        ;; deciding whether a shown top-level can replace an invisible helper
        ;; as main_hwnd. The activation block below already has the matching
        ;; dialog_default_proc path for delivering the synchronous startup
        ;; sequence safely.
        (local.set $app_wndproc
          (if (result i32)
              (i32.eq (local.get $wndproc) (global.get $WNDPROC_DIALOG))
            (then (call $dialog_proc_get (local.get $arg0)))
            (else (local.get $wndproc))))
        (if (i32.and
              (i32.and (i32.ne (local.get $app_wndproc) (i32.const 0))
                       (i32.ne (local.get $app_wndproc) (global.get $WNDPROC_BUILTIN)))
              (i32.lt_u (local.get $app_wndproc) (i32.const 0xFFFF0000)))
          (then
            (if (call $show_window_replaces_utility_main (local.get $arg0)) (then (global.set $show_window_activated (i32.const 0)))) (call $main_hwnd_adopt (local.get $arg0))
            (if (local.get $client_size)
              (then (global.set $pending_wm_size (local.get $client_size))))))))
    ;; Showing a window should trigger WM_PAINT. Region-driven dispatch only
    ;; sees windows with an update region, so non-main windows must use the
    ;; paint+invalidate helper rather than the legacy paint bit alone.
    (if (local.get $arg1)
      (then
        (if (i32.eq (local.get $arg0) (global.get $main_hwnd))
          (then (global.set $paint_pending (i32.const 1)))
          (else
            (call $paint_flag_set_inv (local.get $arg0))
            ;; Showing a parent exposes its visible children. Win98's paint
            ;; selection accounts for that visible-region relationship.
            (drop (call $paint_seed_child_paints (local.get $arg0)))))
        ;; A child dialog is commonly a property-sheet page. USER does not
        ;; synchronously expose its WM_PAINT work from ShowWindow: COMCTL can
        ;; still hide the old page before GetMessage selects either page's
        ;; update region. Painting the new page here instead put both pages on
        ;; our shared top-level canvas for one browser frame (WinRAR showed
        ;; controls from Compression, Paths, and Viewer at once). Leave child
        ;; dialog erasure and descendants queued so the following SW_HIDE can
        ;; validate the old subtree first, matching Win98 visible-region order.
        ;;
        ;; Other windows retain the eager native-control drain. Dialogs that
        ;; create/show ordinary controls and immediately start work may not
        ;; re-enter the normal message pump before their first capture/exit.
        ;; The first shown top-level may have been promoted from a hidden
        ;; utility hwnd. Its canonical surface is attached/resized by the
        ;; host_show_window call above, after dialog children initially drew.
        ;; Recompose children for main windows too so the new surface does not
        ;; retain only its cleared background.
        (if (i32.eqz
              (i32.and
                (i32.ne (i32.and (call $wnd_get_style (local.get $arg0))
                                 (i32.const 0x40000000)) (i32.const 0))
                (i32.eq (call $wnd_table_get (local.get $arg0))
                        (global.get $WNDPROC_DIALOG))))
          (then
            (drop (call $paint_drain_native_control_paints))
            (drop (call $paint_flush_shown_native_children (local.get $arg0)))))))
    ;; SW_MAXIMIZE (cmd=3): host already resized. Queue the actual
    ;; maximized move/size pair before paint and discard the stale
    ;; create-time pending size from CW_USEDEFAULT. An already-zoomed window
    ;; gets none: Dethkarz answers WM_SIZE(SIZE_MAXIMIZED) with
    ;; ShowWindow(SW_SHOWMAXIMIZED), and a resend there never ends, starving
    ;; input to its modal driver dialog.
    (if (i32.and (i32.and (i32.eq (local.get $arg1) (i32.const 3))
                          (i32.eqz (local.get $was_zoomed)))
                 (i32.eq (local.get $arg0) (global.get $main_hwnd)))
      (then
        ;; The maximized bit itself is already recorded by
        ;; $wnd_apply_show_state above; this block owns only the resize pair.
        (global.set $pending_wm_size (i32.const 0))
        (call $post_resize_messages (local.get $arg0) (i32.const 2))))
    ;; The same command on an MDI child: USER fills the MDI client area. The
    ;; host's showWindow ignores cmd===3 for a child, so without this the
    ;; child keeps its creation rect and its view never gets a WM_SIZE.
    ;; $mdi_child_maximize answers 0 for any child that is not an MDI child.
    (if (i32.and (i32.eq (local.get $arg1) (i32.const 3))
                 (i32.ne (local.get $arg0) (global.get $main_hwnd)))
      (then (drop (call $mdi_child_maximize (local.get $arg0)))))
    ;; First ShowWindow on main_hwnd (non-hide) drives the synchronous activation
    ;; chain: WM_ACTIVATEAPP → WM_ACTIVATE → WM_SETFOCUS. Non-maximized
    ;; startup reads current client geometry after activation callbacks.
    (if (i32.and (i32.and (call $startup_show_activates (local.get $arg1))
                          (i32.eq (local.get $arg0) (global.get $main_hwnd)))
                 (i32.eqz (global.get $show_window_activated)))
      (then
        (global.set $active_hwnd (global.get $main_hwnd)) (drop (call $host_activate_window (global.get $main_hwnd)))
        (local.set $wndproc (call $wnd_table_get (global.get $main_hwnd)))
        ;; Dialog HWNDs store USER's WNDPROC_DIALOG marker rather than an x86
        ;; callback address.  Entering that marker as guest code strands the
        ;; application inside ShowWindow before its message loop and timers can
        ;; start.  Route the activation messages through DefDlgProc's stored
        ;; DLGPROC synchronously, then complete ShowWindow in this handler.
        (if (i32.eq (local.get $wndproc) (global.get $WNDPROC_DIALOG))
          (then
            (global.set $show_window_activated (i32.const 1))
            (drop (call $dialog_default_proc
              (global.get $main_hwnd) (i32.const 0x001C) (i32.const 1) (i32.const 0)))
            (drop (call $dialog_default_proc
              (global.get $main_hwnd) (i32.const 0x0006) (i32.const 1)
              (global.get $main_hwnd)))
            (global.set $focus_hwnd (global.get $main_hwnd))
            (drop (call $dialog_default_proc
              (global.get $main_hwnd) (i32.const 0x0007) (i32.const 0) (i32.const 0)))
            (local.set $rect (call $paint_scratch_take))
            (call $host_get_window_rect (global.get $main_hwnd) (local.get $rect))
            (drop (call $dialog_default_proc
              (global.get $main_hwnd) (i32.const 0x0003) (i32.const 0)
              (i32.or
                (i32.and (load.field PaintRect left (local.get $rect))
                  (i32.const 0xFFFF))
                (i32.shl (load.field.memarg PaintRect top (local.get $rect))
                  (i32.const 16)))))
            (call $defwndproc_do_nccalcsize (global.get $main_hwnd))
            (local.set $packed (call $client_rect_wh_packed (global.get $main_hwnd)))
            (if (local.get $packed)
              (then
                (drop (call $dialog_default_proc
                  (global.get $main_hwnd) (i32.const 0x0005)
                  (select (i32.const 2) (i32.const 0)
                    (call $wnd_max_get (global.get $main_hwnd)))
                  (local.get $packed)))))
            (global.set $pending_wm_size (i32.const 0))
            (global.set $msg_phase (i32.const 5))
            (global.set $paint_pending (i32.const 1))
            (call $nc_flags_set (global.get $main_hwnd) (i32.const 4))
            (call $invalidate_hwnd (global.get $main_hwnd))
            (i32.store offset=0 (global.get $reg_base)
              (call $show_window_result (local.get $placement) (local.get $was_visible)))
            (return (i32.const 1))))
        (if (i32.and (i32.ne (local.get $wndproc) (i32.const 0))
                     (i32.lt_u (local.get $wndproc) (i32.const 0xFFFF0000)))
          (then
            (global.set $show_window_activated (i32.const 1))
            ;; A window shown under the cursor gets a WM_SETCURSOR: on Win98
            ;; the pointer is already inside it, and USER asks the window what
            ;; shape to use as soon as it owns the pixels beneath the pointer.
            ;; Apps treat that as "we are on screen now" and do real work in
            ;; it. The DX SDK wormhole sample seeds its palette-cycling array
            ;; with IDirectDrawPalette::GetEntries there and nowhere else, so
            ;; without this its rotation shuffles an all-zero table forever
            ;; and the tunnel is drawn once and never animates again.
            ;; Posted rather than sent: it lands after the activation chain
            ;; below finishes, which is the order Win98 produces.
            (drop (call $post_queue_push (global.get $main_hwnd)
              (i32.const 0x0020)                    ;; WM_SETCURSOR
              (global.get $main_hwnd)               ;; wParam = hwnd under cursor
              (i32.const 0x02000001)))              ;; HTCLIENT | WM_MOUSEMOVE<<16
            ;; Save ShowWindow's return address; pop ShowWindow frame (ret + 2 args = 12).
            (local.set $packed (call $gl32 (i32.load offset=16 (global.get $reg_base))))
            (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
            ;; Push the prior visibility (ShowWindow's BOOL retval) and saved_ret
            ;; for CACA0001 to pop at end of chain.
            (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
            (call $gs32 (i32.load offset=16 (global.get $reg_base))
              (call $show_window_result (local.get $placement) (local.get $was_visible)))
            (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
            (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $packed))
            (global.set $createwnd_saved_hwnd
              (call $show_window_result (local.get $placement) (local.get $was_visible)))
            (global.set $createwnd_saved_ret (local.get $packed))
            ;; The activation callbacks can create/promote another main HWND
            ;; or destroy this one. Keep this chain's target on its own frame.
            ;; Destruction completes ShowWindow with entry visibility, but
            ;; placement with failure. This result belongs to this invocation.
            (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
            (call $gs32 (i32.load offset=16 (global.get $reg_base))
              (select (i32.const 0) (local.get $was_visible) (local.get $placement)))
            (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
            (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $arg0))
            (call $startup_app_activation_begin (local.get $arg0))
            ;; Push WndProc args: hwnd, WM_ACTIVATEAPP(0x001C), TRUE, 0
            (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
            (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.const 0))                ;; lParam
            (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
            (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.const 1))                ;; wParam = TRUE
            (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
            (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.const 0x001C))           ;; WM_ACTIVATEAPP
            (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
            (call $gs32 (i32.load offset=16 (global.get $reg_base)) (global.get $main_hwnd))      ;; hwnd
            ;; Return through the owned application-notification snapshot,
            ;; then continue CACA0022 → WM_ACTIVATE → WM_SETFOCUS.
            (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
            (call $gs32 (i32.load offset=16 (global.get $reg_base)) (global.get $createwnd_ret_thunk))
            (global.set $eip (local.get $wndproc))
            (i32.store offset=0 (global.get $reg_base) (i32.const 1))
            (global.set $steps (i32.const 0))
            (return (i32.const 0))))))
    ;; Deliver pending MoveWindow WM_SIZE for non-main windows
    (if (i32.and (i32.ne (local.get $arg1) (i32.const 0))
                 (i32.eq (local.get $arg0) (global.get $movewindow_pending_hwnd)))
      (then
        (local.set $packed (global.get $movewindow_pending_size))
        (global.set $movewindow_pending_hwnd (i32.const 0))
        (global.set $movewindow_pending_size (i32.const 0))
        (if (local.get $packed)
          (then
            (local.set $wndproc (call $wnd_table_get (local.get $arg0)))
            (if (i32.and (i32.ge_u (local.get $wndproc) (global.get $image_base))
                         (i32.lt_u (local.get $wndproc) (i32.add (global.get $image_base) (i32.const 0x200000))))
              (then
                (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
                (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
                (call $gs32 (i32.load offset=16 (global.get $reg_base)) (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))
                (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 4)) (local.get $arg0))
                (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)) (i32.const 0x0005))
                (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)) (i32.const 0))
                (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)) (local.get $packed))
                (call $nc_flags_set (local.get $arg0) (i32.const 4)) ;; NCCALCSIZE pending
                (global.set $eip (local.get $wndproc))
                (i32.store offset=0 (global.get $reg_base) (i32.const 1))
                (global.set $steps (i32.const 0))
                (return (i32.const 0))))))))
    ;; USER activates a top-level window it shows, and the activated window
    ;; receives the focus. Only the main window got that treatment above, so a
    ;; secondary dialog was shown without ever being told it now owns the
    ;; keyboard -- Diablo's Enter Name dialog is one, and every keystroke went
    ;; to the game window behind it and was dropped.
    ;;
    ;; Guarded on an empty focus so this can never take the keyboard away from
    ;; a window that already holds it, and scoped to registered dialog classes
    ;; (cbWndExtra >= DLGWINDOWEXTRA), which is where the first-tab-stop rule
    ;; in $handle_DefDlgProcA applies.
    (if (i32.and
          (i32.and
            (i32.eqz (global.get $focus_hwnd))
            ;; Activating show commands only: SW_SHOWNORMAL/MAXIMIZED/SHOW/
            ;; RESTORE/SHOWDEFAULT. SW_SHOWNOACTIVATE and SW_SHOWNA must not.
            (i32.or
              (i32.or (i32.eq (local.get $arg1) (i32.const 1))
                      (i32.eq (local.get $arg1) (i32.const 3)))
              (i32.or (i32.eq (local.get $arg1) (i32.const 5))
                (i32.or (i32.eq (local.get $arg1) (i32.const 9))
                        (i32.eq (local.get $arg1) (i32.const 10))))))
          (i32.and
            (i32.eqz (call $wnd_get_parent (local.get $arg0)))
            (call $wnd_class_is_dialog (local.get $arg0))))
      (then
        ;; The dialog itself keeps the focus when it has no tab stop to give
        ;; it to, which is what DefDlgProc would have settled on anyway.
        (if (i32.eqz (call $dlg_focus_first_tabstop (local.get $arg0)))
          (then
            (global.set $focus_hwnd (local.get $arg0))
            (drop (call $post_queue_push (local.get $arg0) (i32.const 0x0007)
              (i32.const 0) (i32.const 0)))))))
    (call $show_window_activate_top_level (local.get $arg0) (local.get $arg1))
    ;; First show of a non-main top-level: WM_SIZE then WM_MOVE, sent. A
    ;; window promoted to main above is sized by the main path instead
    ;; (pending_wm_size / activation chain), so it keeps the queued form.
    (if (local.get $send_size)
      (then
        (if (i32.eq (local.get $arg0) (global.get $main_hwnd))
          (then
            (drop (call $post_queue_push
              (local.get $arg0) (i32.const 0x0005)
              (i32.const 0) (local.get $send_size))))
          (else
            (call $nc_flags_set (local.get $arg0) (i32.const 4))
            (drop (call $wnd_send_message (local.get $arg0) (i32.const 0x0005)
              (i32.const 0) (local.get $send_size)))
            (if (i32.ge_s (call $wnd_table_find (local.get $arg0)) (i32.const 0))
              (then
                (local.set $rect (call $paint_scratch_take))
                (call $host_get_window_rect (local.get $arg0) (local.get $rect))
                (drop (call $wnd_send_message (local.get $arg0) (i32.const 0x0003)
                  (i32.const 0)
                  (i32.or
                    (i32.and (load.field PaintRect left (local.get $rect)) (i32.const 0xFFFF))
                    (i32.shl (load.field.memarg PaintRect top (local.get $rect))
                      (i32.const 16)))))))))))
    (i32.store offset=0 (global.get $reg_base)
      (call $show_window_result (local.get $placement) (local.get $was_visible)))
    (return (i32.const 1)))

  ;; BOOL ShowWindowAsync(HWND, int). USER does not run the target window's
  ;; show path on the caller's stack: it posts work to the owning thread and
  ;; reports whether that work was successfully started.  Keep the command in
  ;; the ordinary cross-thread-aware post queue.  DispatchMessage consumes the
  ;; private event below and only then enters the same complete ShowWindow path
  ;; used by the synchronous API; no visibility, placement, activation, paint,
  ;; or host-window state changes before that dispatch.
  ;;
  ;; 0x7FEF is private to USER's queue (the adjacent 0x7FF0 is this runtime's
  ;; multimedia-timer pseudo-message).  The lParam cookie prevents a guest
  ;; message using the same numeric id from being interpreted as a show event.
  (func $handle_ShowWindowAsync (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (i32.eq (call $wnd_table_find (local.get $arg0)) (i32.const -1))
      (then
        (global.set $last_error (i32.const 1400)) ;; ERROR_INVALID_WINDOW_HANDLE
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
        (return)))
    (i32.store offset=0 (global.get $reg_base) (call $post_queue_push
      (local.get $arg0) (i32.const 0x7FEF)
      (local.get $arg1) (i32.const 0x53485741))) ;; "SHWA"
    (if (i32.eqz (i32.load offset=0 (global.get $reg_base)))
      (then (global.set $last_error (i32.const 1816)))) ;; ERROR_NOT_ENOUGH_QUOTA
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))) (return))

  ;; Shared preparation for both ABIs. Native controls complete here; return
  ;; a guest wndproc only when the caller must send synchronous paint.
  (func $update_window_prepare (param $arg0 i32) (result i32)
    ;; UpdateWindow consumes existing damage; it is not InvalidateRect.
    ;; In particular a clean window sends no WM_PAINT, and a partial update
    ;; must not be expanded to the entire client before BeginPaint sees it.
    (if (i32.eqz (i32.or (call $internalpaint_pending (local.get $arg0))
          (call $update_get_rect (local.get $arg0) (call $paint_scratch_take))))
      (then (return (i32.const 0))))
    (call $paint_flag_set (local.get $arg0))
    (call $defwndproc_do_ncpaint (local.get $arg0))
    ;; Built-in controls do not need a guest callback trampoline. Complete
    ;; this target's paint now, just as the native queue drain would, without
    ;; draining unrelated windows or deferring until the next message poll.
    (if (i32.and
          (i32.and
            (i32.ne (call $ctrl_table_get_class (local.get $arg0)) (i32.const 0))
            (i32.eqz (call $ctrl_is_subclassed (local.get $arg0))))
          (call $wnd_is_effectively_visible (local.get $arg0)))
      (then
        (call $internalpaint_consume (local.get $arg0))
        (drop (call $control_wndproc_dispatch
          (local.get $arg0) (i32.const 0x000F) (i32.const 0) (i32.const 0)))
        (return (i32.const 0))))
    (if (i32.eqz (call $wnd_is_effectively_visible (local.get $arg0)))
      (then (return (i32.const 0))))
    (call $internalpaint_consume (local.get $arg0))
    (call $wnd_table_get (local.get $arg0)))

  ;; Shared by UpdateWindow and MoveWindow(TRUE); no API stack cleanup here.
  (func $update_window_now (param $arg0 i32)
    (local $wp i32)
    ;; UpdateWindow does not return until WM_PAINT has been handled, and
    ;; BeginPaint runs the window's pending WM_ERASEBKGND on the way in.
    ;; Apps depend on that ordering: Taipei paints its splash screen through
    ;; a GetDC handle on the line after UpdateWindow, so an erase and paint
    ;; left queued for the pump land on top of the splash and wipe it.
    ;;
    ;; A visible guest-owned window uses the synchronous sender's saved
    ;; register/stack context even inside another send. Deferring solely on
    ;; nesting depth lets the outer wndproc resume before this paint finishes.
    ;; This includes native controls with guest subclasses. Win16 calls
    ;; win16_update_window_start for its distinct far-procedure ABI.
    (local.set $wp (call $update_window_prepare (local.get $arg0)))
    (if (i32.and
          (i32.eqz (global.get $code16))
          (i32.and
            (i32.and
              (i32.ne (local.get $wp) (i32.const 0))
              (i32.lt_u (local.get $wp) (i32.const 0xFFFE0000)))
            (call $wnd_is_effectively_visible (local.get $arg0))))
      (then
        ;; BeginPaint owns any erase callback, using its clipped paint DC.
        ;; A wndproc may change its class brush before calling BeginPaint or
        ;; decline to call it; UpdateWindow must not erase ahead of either.
        (call $paint_flag_clear_hwnd (local.get $arg0))
        (if (i32.eq (local.get $arg0) (global.get $main_hwnd))
          (then (global.set $paint_pending (i32.const 0))))
        (drop (call $paint_seed_child_paints (local.get $arg0)))
        (drop (call $wnd_send_message
          (local.get $arg0) (i32.const 0x000F) (i32.const 0) (i32.const 0))))))

  ;; 72: UpdateWindow
  (func $handle_UpdateWindow (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (call $update_window_now (local.get $arg0))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))) (return)
  )

  ;; Enter the installed thread WH_KEYBOARD callback while a queued hardware
  ;; key message is being retrieved. The callback is stdcall KeyboardProc
  ;; (nCode, wParam, lParam). CACA0011's KHK1 context restores the USER API's
  ;; caller and its BOOL result after the callback pops those three arguments.
  (func $keyboard_hook_begin
      (param $ret i32) (param $ncode i32) (param $vkey i32) (param $lparam i32) (param $msg_ptr i32)
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.ne (local.get $ncode) (i32.const 3)))
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $msg_ptr))
    ;; Context below the callback frame: magic, saved USER caller EIP, and
    ;; the outer active hook node for re-entrant input dispatch.
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (global.get $hook_active_node))
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $ret))
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.const 0x314B484B)) ;; "KHK1"
    ;; KeyboardProc arguments, right-to-left.
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $lparam))
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $vkey))
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $ncode))
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (global.get $font_enum_ret_thunk))
    (global.set $eip (call $hook_dispatch_enter (i32.const 2)))
    (global.set $steps (i32.const 0)))

  ;; A hardware key can reach this thread through the shared posted queue
  ;; instead of straight from the host: another guest thread's pump took it
  ;; and $input_route_to_owner forwarded it here, or a PeekMessage filter
  ;; parked it. USER runs WH_KEYBOARD in the thread that retrieves the key,
  ;; so it runs here as well, with the retrieved MSG's wParam/lParam. Without
  ;; this a Worker main thread lost every key a sibling thread's pump won the
  ;; race for; Moorhuhn saw Space go down and never come up. Returns 1 when
  ;; the hook owns the continuation (the caller must return at once).
  (func $keyboard_hook_from_queue
      (param $msg_ptr i32) (param $ncode i32) (param $arg_bytes i32) (result i32)
    (local $msg i32) (local $ret i32)
    (if (i32.eqz (global.get $user_queue_input_flags))
      (then (return (i32.const 0))))
    (local.set $msg (call $gl32 (i32.add (local.get $msg_ptr) (i32.const 4))))
    (if (i32.eqz
          (i32.or
            (i32.or (i32.eq (local.get $msg) (i32.const 0x0100))
                    (i32.eq (local.get $msg) (i32.const 0x0101)))
            (i32.or (i32.eq (local.get $msg) (i32.const 0x0104))
                    (i32.eq (local.get $msg) (i32.const 0x0105)))))
      (then (return (i32.const 0))))
    ;; Shared-queue removal already committed the thread's keyboard state
    ;; using that entry's lParam. Hook delivery must not apply it a second time.
    (if (i32.eqz (call $keyboard_hook_installed))
      (then (return (i32.const 0))))
    (local.set $ret (call $gl32 (i32.load offset=16 (global.get $reg_base))))
    (i32.store offset=16 (global.get $reg_base)
      (i32.add (i32.load offset=16 (global.get $reg_base)) (local.get $arg_bytes)))
    (call $keyboard_hook_begin
      (local.get $ret) (local.get $ncode)
      (call $gl32 (i32.add (local.get $msg_ptr) (i32.const 8)))
      (call $gl32 (i32.add (local.get $msg_ptr) (i32.const 12))) (local.get $msg_ptr))
    (i32.const 1))

  ;; 73: GetMessageA
  ;; The host input FIFO is shared, but a window's messages belong to its
  ;; creating thread. A loader's GetMessage must not steal keyboard input.
  ;;
  ;; A key with no explicit hwnd resolves through the POLLING thread's focus,
  ;; and a thread with no focus used to fall back to its own $main_hwnd, which
  ;; is per instance: a helper thread whose first window is a hidden one owns
  ;; that. Moorhuhn's WinSock thread (GetMessage loop at 0x418b12 over its
  ;; "WinSock Window") therefore kept every key it won the FIFO race for and
  ;; dispatched it to the socket window; the main thread's WH_KEYBOARD hook
  ;; (0x40cb70, the key array the title reads) never saw Space. The race is
  ;; only lost while the main thread sleeps, so it showed with the present
  ;; cap on and not without it. USER posts hardware keys to the foreground
  ;; thread, never to a thread that has no focus, so a focusless poller
  ;; routes keyboard input to the foreground window's owner instead.
  (func $input_route_to_owner (param $packed i32) (result i32)
    (local $hwnd i32) (local $owner i32) (local $msg i32) (local $fg i32)
    (if (i32.eqz (local.get $packed)) (then (return (i32.const 0))))
    (call $input_retarget_stale_capture (local.get $packed))
    (local.set $hwnd (global.get $pending_input_hwnd))
    (local.set $msg (i32.and (local.get $packed) (i32.const 0xFFFF)))
    (if (i32.and (i32.eqz (local.get $hwnd))
          (i32.and (i32.ge_u (local.get $msg) (i32.const 0x0100))
                   (i32.le_u (local.get $msg) (i32.const 0x0108))))
      (then
        (local.set $fg (call $host_foreground_window))
        (if (i32.and (i32.ne (local.get $fg) (i32.const 0))
              (i32.ge_s (call $wnd_table_find (local.get $fg)) (i32.const 0)))
          (then
            (if (i32.ne (call $wnd_get_thread (local.get $fg)) (global.get $current_thread_id))
              (then (local.set $hwnd (local.get $fg))))))))
    (if (i32.eqz (local.get $hwnd))
      (then (local.set $hwnd (global.get $main_hwnd))))
    (local.set $owner (call $wnd_get_thread (local.get $hwnd)))
    (if (i32.and (i32.ne (local.get $owner) (i32.const 0))
                 (i32.ne (local.get $owner) (global.get $current_thread_id)))
      (then
        ;; Retain the event if the owner's queue is full; retry next poll.
        (global.set $pending_input_packed
          (select (i32.const 0) (local.get $packed)
            (call $shared_post_queue_enqueue_metadata (local.get $hwnd)
              (i32.and (local.get $packed) (i32.const 0xFFFF))
              (global.get $pending_input_wparam)
              (global.get $pending_input_lparam)
              (i32.or (i32.const 1) (i32.shl (global.get $pending_input_token) (i32.const 2)))
              (i32.const 0) (global.get $pending_input_extra_info))))
        (return (i32.const 0))))
    (local.get $packed))

  ;; USER picks a mouse message's window when the thread reads it, not when
  ;; the hardware event happens: the capture window if one is set then,
  ;; otherwise the window under the point. The host routes when the event
  ;; arrives, so a press made while the program is still busy with the
  ;; previous click goes to that click's capture window although the program
  ;; releases capture on the queued WM_LBUTTONUP before it ever reads the
  ;; press. SimCity 2001 holds capture on its map for the whole of a slow
  ;; placement; a tool click right after one became a second click on the
  ;; map. A host-routed client mouse message whose point lies outside its
  ;; window is the only kind capture can have produced, so only that kind is
  ;; resolved again here: to the capture window if this instance holds one,
  ;; else by hit test inside the same top-level window.
  (global $capture_lost_hwnd (mut i32) (i32.const 0)) ;; last window to lose capture
  (func $input_capture_route (param $packed i32) (param $hwnd i32) (param $lparam i32) (result i64)
    (local $msg i32) (local $h i32) (local $lp i32) (local $sx i32) (local $sy i32)
    (local $cap i32) (local $root i32) (local $next i32) (local $guard i32)
    (local $target i32) (local $cx i32) (local $cy i32) (local $unchanged i64)
    (local.set $unchanged (i64.or (i64.extend_i32_u (local.get $hwnd))
      (i64.shl (i64.extend_i32_u (local.get $lparam)) (i64.const 32))))
    (local.set $msg (i32.and (local.get $packed) (i32.const 0xFFFF)))
    (if (i32.or (i32.lt_u (local.get $msg) (i32.const 0x0200))
                (i32.gt_u (local.get $msg) (i32.const 0x0209)))
      (then (return (local.get $unchanged))))
    (local.set $h (local.get $hwnd))
    (if (i32.or (i32.eqz (local.get $h))
                (i32.lt_s (call $wnd_table_find (local.get $h)) (i32.const 0)))
      (then (return (local.get $unchanged))))
    (local.set $cap (global.get $capture_hwnd))
    (if (i32.eq (local.get $cap) (local.get $h)) (then (return (local.get $unchanged))))
    ;; Only the window whose capture has since ended can have been chosen by
    ;; capture; anything else the host addressed by hit test.
    (if (i32.ne (local.get $h) (global.get $capture_lost_hwnd)) (then (return (local.get $unchanged))))
    (local.set $lp (local.get $lparam))
    (local.set $sx (i32.add (call $wnd_mouse_msg_origin_x (local.get $h))
      (i32.extend16_s (local.get $lp))))
    (local.set $sy (i32.add (call $wnd_mouse_msg_origin_y (local.get $h))
      (i32.extend16_s (i32.shr_u (local.get $lp) (i32.const 16)))))
    (if (i32.and
          (i32.and (i32.ge_s (local.get $sx) (call $wnd_window_screen_x (local.get $h)))
                   (i32.lt_s (local.get $sx) (i32.add (call $wnd_window_screen_x (local.get $h))
                                                      (call $wnd_screen_w (local.get $h)))))
          (i32.and (i32.ge_s (local.get $sy) (call $wnd_window_screen_y (local.get $h)))
                   (i32.lt_s (local.get $sy) (i32.add (call $wnd_window_screen_y (local.get $h))
                                                      (call $wnd_screen_h (local.get $h))))))
      (then (return (local.get $unchanged))))
    (if (i32.and (i32.ne (local.get $cap) (i32.const 0))
                 (i32.ge_s (call $wnd_table_find (local.get $cap)) (i32.const 0)))
      (then (local.set $target (local.get $cap)))
      (else
        (local.set $root (local.get $h))
        (block $top (loop $up
          (local.set $next (call $wnd_get_parent (local.get $root)))
          (br_if $top (i32.eqz (local.get $next)))
          (local.set $root (local.get $next))
          (local.set $guard (i32.add (local.get $guard) (i32.const 1)))
          (br_if $top (i32.ge_u (local.get $guard) (global.get $MAX_WINDOWS)))
          (br $up)))
        (local.set $cx (call $wnd_client_screen_x (local.get $root)))
        (local.set $cy (call $wnd_client_screen_y (local.get $root)))
        ;; Only the root's client area; elsewhere is not a client message.
        (if (i32.eqz (i32.and
              (i32.and (i32.ge_s (local.get $sx) (local.get $cx))
                       (i32.lt_s (local.get $sx) (i32.add (local.get $cx)
                         (call $wnd_client_w_for_clip (local.get $root)))))
              (i32.and (i32.ge_s (local.get $sy) (local.get $cy))
                       (i32.lt_s (local.get $sy) (i32.add (local.get $cy)
                         (call $wnd_client_h_for_clip (local.get $root)))))))
          (then (return (local.get $unchanged))))
        (local.set $target (call $wnd_child_from_point_deep
          (local.get $root) (local.get $sx) (local.get $sy)))
        (if (i32.eqz (local.get $target)) (then (local.set $target (local.get $root))))))
    (if (i32.eq (local.get $target) (local.get $h)) (then (return (local.get $unchanged))))
    (i64.or (i64.extend_i32_u (local.get $target))
      (i64.shl (i64.extend_i32_u (i32.or
        (i32.and (i32.sub (local.get $sx) (call $wnd_mouse_msg_origin_x (local.get $target)))
                 (i32.const 0xFFFF))
        (i32.shl (i32.sub (local.get $sy) (call $wnd_mouse_msg_origin_y (local.get $target)))
                 (i32.const 16)))) (i64.const 32))))

  ;; The host cache and retained shared hardware use the same route resolver.
  ;; Returning both fields keeps guest-pump state private across host geometry calls.
  (func $input_retarget_stale_capture (param $packed i32)
    (local $route i64)
    (local.set $route (call $input_capture_route (local.get $packed)
      (global.get $pending_input_hwnd) (global.get $pending_input_lparam)))
    (global.set $pending_input_hwnd (i32.wrap_i64 (local.get $route)))
    (global.set $pending_input_lparam
      (i32.wrap_i64 (i64.shr_u (local.get $route) (i64.const 32)))))

  (func $mouse_message_is_down (param $msg i32) (result i32)
    (i32.or
      (i32.or (i32.eq (local.get $msg) (i32.const 0x0201))
        (i32.or (i32.eq (local.get $msg) (i32.const 0x0204)) (i32.eq (local.get $msg) (i32.const 0x0207))))
      (i32.or (i32.eq (local.get $msg) (i32.const 0x00A1))
        (i32.or (i32.eq (local.get $msg) (i32.const 0x00A4)) (i32.eq (local.get $msg) (i32.const 0x00A7))))))

  (func $mouse_activate_query_lparam (param $msg i32) (param $wp i32) (result i32)
    (i32.or (i32.shl (local.get $msg) (i32.const 16))
      (i32.and (select (i32.const 1) (local.get $wp)
        (i32.ge_u (local.get $msg) (i32.const 0x0200))) (i32.const 0xFFFF))))

  (func $mouse_answer_activates (param $answer i32) (result i32)
    (i32.and (i32.ne (local.get $answer) (i32.const 3)) (i32.ne (local.get $answer) (i32.const 4))))

  (func $mouse_answer_eats (param $answer i32) (result i32)
    (i32.or (i32.eq (local.get $answer) (i32.const 2)) (i32.eq (local.get $answer) (i32.const 4))))

  ;; A removed input-origin button-down asks the target before activation.
  ;; Locals own the complete MSG across synchronous callbacks: the guest may
  ;; recursively pump into the very same LPMSG. Never derive origin from WM_*.
  ;; Result 1 means discard this event and continue scanning, not "no message".
  ;; Active-window state belongs to one guest instance; the foreground frame
  ;; belongs to the desktop. A background instance may still have a locally
  ;; active HWND, so only their agreement permits skipping the mouse query.
  (func $mouse_target_is_active (param $top i32) (result i32)
    (if (i32.ne (local.get $top) (global.get $active_hwnd))
      (then (return (i32.const 0))))
    (i32.eq (local.get $top) (call $host_foreground_window)))

  (func $message_mouse_activate32 (param $ptr i32) (result i32)
    (local $h i32) (local $msg i32) (local $wp i32) (local $lp i32)
    (local $time i32) (local $x i32) (local $y i32)
    (local $top i32) (local $answer i32)
    (local.set $msg (call $gl32 (i32.add (local.get $ptr) (i32.const 4))))
    (if (i32.eqz (call $mouse_message_is_down (local.get $msg)))
      (then (return (i32.const 0))))
    (local.set $h (call $gl32 (local.get $ptr)))
    (if (i32.lt_s (call $wnd_table_find (local.get $h)) (i32.const 0))
      (then (return (i32.const 1))))
    (local.set $top (call $wnd_top_level (local.get $h)))
    (if (call $mouse_target_is_active (local.get $top)) (then (return (i32.const 0))))
    ;; Far procedures require a suspended Pascal transaction, never the
    ;; synchronous Win32 sender's posted fallback.
    (if (call $win16_is_far_proc (call $wnd_table_get (local.get $h)))
      (then (return (i32.const 0))))
    (local.set $wp (call $gl32 (i32.add (local.get $ptr) (i32.const 8))))
    (local.set $lp (call $gl32 (i32.add (local.get $ptr) (i32.const 12))))
    (local.set $time (call $gl32 (i32.add (local.get $ptr) (i32.const 16))))
    (local.set $x (call $gl32 (i32.add (local.get $ptr) (i32.const 20))))
    (local.set $y (call $gl32 (i32.add (local.get $ptr) (i32.const 24))))
    (local.set $answer (call $wnd_send_message (local.get $h) (i32.const 0x0021)
      (local.get $top) (call $mouse_activate_query_lparam (local.get $msg) (local.get $wp))))
    ;; Native Win98 treats zero like MA_ACTIVATE. Only the two explicit
    ;; MA_NOACTIVATE results suppress activation; 2/4 eat this down, not its up.
    (if (i32.and
          (i32.ne (call $mouse_answer_activates (local.get $answer)) (i32.const 0))
          (i32.and (i32.ge_s (call $wnd_table_find (local.get $h)) (i32.const 0))
            (i32.ge_s (call $wnd_table_find (local.get $top)) (i32.const 0))))
      (then
        (drop (call $active_window_transition_reason (local.get $top) (i32.const 2)))
        (if (i32.eq (global.get $active_hwnd) (local.get $top))
          (then (drop (call $host_activate_window (local.get $top)))))))
    (call $gs32 (local.get $ptr) (local.get $h))
    (call $gs32 (i32.add (local.get $ptr) (i32.const 4)) (local.get $msg))
    (call $gs32 (i32.add (local.get $ptr) (i32.const 8)) (local.get $wp))
    (call $gs32 (i32.add (local.get $ptr) (i32.const 12)) (local.get $lp))
    (call $gs32 (i32.add (local.get $ptr) (i32.const 16)) (local.get $time))
    (call $gs32 (i32.add (local.get $ptr) (i32.const 20)) (local.get $x))
    (call $gs32 (i32.add (local.get $ptr) (i32.const 24)) (local.get $y))
    (i32.or (i32.lt_s (call $wnd_table_find (local.get $h)) (i32.const 0))
      (i32.ne (call $mouse_answer_eats (local.get $answer)) (i32.const 0))))

  ;; A SendMessage from another thread is delivered only inside the
  ;; receiver's message calls (GetMessage, PeekMessage, WaitMessage,
  ;; MsgWaitForMultipleObjects), never at an arbitrary instruction. The
  ;; cooperative scheduler used to run it wherever the receiver's slice had
  ;; stopped, and that is not merely early, it is reentrant: Blobby Volley's
  ;; main thread was two instructions from the end of Delphi's
  ;; TControlCanvas.FreeHandle -- ReleaseDC done, FDeviceContext not yet
  ;; cleared -- when the game thread's per-frame TThread.Synchronize paint ran
  ;; there, re-adopted the freed HDC, and every BitBlt after it drew nothing.
  ;;
  ;; So the scheduler only raises $incoming_send_pending, and each message
  ;; call tests it first: park on the call's own thunk with the frame intact
  ;; (the $cs_wait re-entry contract), let the host deliver, then the same
  ;; call runs again.
  (func $incoming_send_yield (result i32)
    (if (i32.eqz (global.get $incoming_send_pending)) (then (return (i32.const 0))))
    (global.set $handler_set_eip (i32.const 1))
    (global.set $eip (global.get $current_thunk_eip))
    (global.set $yield_reason (i32.const 17))
    (global.set $yield_flag (i32.const 1))
    (global.set $steps (i32.const 0))
    (i32.const 1))

  ;; 1 = synchronous empty FIFO and completed hover barrier, revoked by
  ;; the renderer. 2 = Worker duplicate unfiltered idle report, revoked
  ;; at the next RPC boundary or Present. The Worker must still read the
  ;; published queue depth on EVERY poll (THREAD_RPC slot 8).
  (global $input_poll_quiet (mut i32) (i32.const 0))
  (func (export "set_input_poll_quiet") (param $quiet i32)
    (global.set $input_poll_quiet (local.get $quiet)))

  ;; A GetMessage that retrieved a message (it did not park on its thunk to
  ;; wait, and it consumed its stack frame) replaces the thread's extra info
  ;; with that message's, with full-width input metadata retained until delivery.
  (func $handle_GetMessageA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $sp i32) (local $ret i32) (local $observation i32)
    (local $outer_extra i32) (local $extra i32)
    (call $input_idle_queue_created)
    ;; NULL and -1 are selectors, all other HWNDs must still exist. Fail
    ;; before pumping sent/input/timer work or entering delivery hooks. A
    ;; resumed wait comes through here too, with its original query intact.
    (if (i32.and
          (i32.and (i32.ne (local.get $arg1) (i32.const 0))
                   (i32.ne (local.get $arg1) (i32.const -1)))
          (i32.lt_s (call $wnd_table_find (local.get $arg1)) (i32.const 0)))
      (then
        (global.set $last_error (i32.const 1400)) ;; ERROR_INVALID_WINDOW_HANDLE
        (global.set $message_wait_msg_ptr (i32.const 0))
        (i32.store (global.get $reg_base) (i32.const -1))
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    (call $native_user_begin (i32.const 1) (local.get $arg1) (local.get $arg2) (local.get $arg3) (i32.const 1))
    (if (global.get $user_observe_budget)
      (then (local.set $observation (call $user_observe_begin (i32.const 1)
        (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3) (i32.const 1)))))
    ;; WinExec readiness is entry to GetMessage, even if its queue is empty.
    ;; Host process ownership crosses cooperative instances and real Workers.
    (drop (call $host_process_ctl (i32.const 11) (i32.const 0) (i32.const 0)))
    (global.set $input_return_token (i32.const 0))
    (local.set $sp (i32.load offset=16 (global.get $reg_base)))
    (local.set $ret (call $gl32 (local.get $sp)))
    (local.set $outer_extra (global.get $retrieved_extra_info))
    (global.set $retrieved_extra_info (i32.const 0))
    (call $handle_GetMessageA_pump (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $arg3) (local.get $arg4) (local.get $name_ptr))
    (local.set $extra (global.get $retrieved_extra_info))
    (global.set $retrieved_extra_info (local.get $outer_extra))
    (if (i32.and (i32.ge_s (i32.load (global.get $reg_base)) (i32.const 0))
          (i32.and (i32.eqz (global.get $yield_flag))
                   (i32.ne (i32.load offset=16 (global.get $reg_base)) (local.get $sp))))
      (then (global.set $msg_extra_info (local.get $extra))))
    (if (i32.and (i32.eqz (global.get $code16))
          (i32.and (i32.eq (i32.load offset=16 (global.get $reg_base)) (i32.add (local.get $sp) (i32.const 20))) (i32.ge_s (i32.load (global.get $reg_base)) (i32.const 0))))
      (then (call $getmessage_hook_begin (local.get $ret) (local.get $arg0) (i32.const 1) (i32.load (global.get $reg_base)))))
    (call $nsm_retrieved (local.get $arg0) (local.get $sp) (i32.const 20) (i32.const 1) (i32.const 1))
    (call $input_confirm_return (global.get $input_return_token) (local.get $arg0)
      (local.get $sp) (i32.const 20) (i32.const 1) (i32.const 1))
    (call $native_user_event (i32.const 2) (global.get $input_return_token))
    (if (local.get $observation)
      (then (call $user_observe_end (local.get $observation) (i32.const 1)
        (local.get $arg0) (local.get $sp) (i32.const 20)))))

  (func $handle_GetMessageA_pump (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $sp i32) (local $ret i32) (local $eat i32) (local $receipt i32)
    (local $paint_filter i32) (local $paint_min i32) (local $paint_max i32) (local $paint_remove i32)
    (if (call $incoming_send_yield) (then (return)))
    ;; A capped frame is paced at the pump that closes it (09a8 $present_pump).
    (if (call $present_pump) (then (return)))
    ;; MCI avivideo movies advance from the app's own message loop.
    (call $mciavi_tick_all)
    (local.set $sp (i32.load offset=16 (global.get $reg_base)))
    (local.set $ret (call $gl32 (local.get $sp)))
    (loop $fetch
      ;; An activation-eaten input must not lend metadata to the retry.
      (global.set $retrieved_extra_info (i32.const 0))
      (local.set $paint_filter (global.get $internalpaint_filter))
      (local.set $paint_min (global.get $internalpaint_min))
      (local.set $paint_max (global.get $internalpaint_max))
      (local.set $paint_remove (global.get $internalpaint_remove))
      (global.set $internalpaint_filter (local.get $arg1))
      (global.set $internalpaint_min (local.get $arg2))
      (global.set $internalpaint_max (local.get $arg3))
      (global.set $internalpaint_remove (i32.const 1))
      (call $handle_GetMessageA_fetch (local.get $arg0) (local.get $arg1) (local.get $arg2)
        (local.get $arg3) (local.get $arg4) (local.get $name_ptr))
      (global.set $internalpaint_filter (local.get $paint_filter))
      (global.set $internalpaint_min (local.get $paint_min))
      (global.set $internalpaint_max (local.get $paint_max))
      (global.set $internalpaint_remove (local.get $paint_remove))
      (if (global.get $code16) (then (return)))
      (if (i32.eqz (global.get $user_queue_input_flags)) (then (return)))
      (if (i32.ne (i32.load (global.get $reg_base)) (i32.const 1)) (then (return)))
      ;; A keyboard-hook redirect or blocking wait owns its own continuation.
      (if (i32.ne (i32.load offset=16 (global.get $reg_base)) (i32.add (local.get $sp) (i32.const 20)))
        (then (return)))
      (i32.store offset=16 (global.get $reg_base) (local.get $sp))
      (local.set $receipt (global.get $input_return_token))
      (local.set $eat (call $message_mouse_activate32 (local.get $arg0)))
      (global.set $input_return_token (local.get $receipt))
      (call $gs32 (local.get $sp) (local.get $ret))
      (if (local.get $eat) (then (br $fetch)))
      (global.set $user_queue_input_flags (i32.const 1))
      (i32.store (global.get $reg_base) (i32.const 1))
      (i32.store offset=16 (global.get $reg_base) (i32.add (local.get $sp) (i32.const 20)))))

  (func $handle_GetMessageA_fetch (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $tmp i32) (local $msg_ptr i32) (local $packed i32) (local $nc_rect i32)
    (local $ret i32) (local $msg i32)
    (local $hotkey i32)
    (local $qidx i32) (local $qaddr i32) (local $qmsg i32)
    ;; The pump may scan again after a synchronous mouse-activation callback
    ;; destroys its filter window. Recheck before any source is consumed.
    (if (i32.and
          (i32.and (i32.ne (local.get $arg1) (i32.const 0))
                   (i32.ne (local.get $arg1) (i32.const -1)))
          (i32.lt_s (call $wnd_table_find (local.get $arg1)) (i32.const 0)))
      (then
        (global.set $last_error (i32.const 1400)) ;; ERROR_INVALID_WINDOW_HANDLE
        (global.set $message_wait_msg_ptr (i32.const 0))
        (i32.store (global.get $reg_base) (i32.const -1))
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    (call $user_queue_observe)
    (call $user_queue_status_observe (local.get $arg2) (local.get $arg3))
    (global.set $user_queue_input_flags (i32.const 0))
    (global.set $input_return_token (i32.const 0))
    ;; Move the virtual wire before looking for a message. WSAAsyncSelect is a
    ;; promise that the app will be TOLD about socket activity, so a server
    ;; written to that model calls no socket function at all while it waits --
    ;; and every other call site that pumps the wire is a socket function.
    ;; Without this an inbound SYN sits in the queue forever: the listener is
    ;; up, the peer's connect is answered by nobody, and both ends look idle
    ;; and healthy. $vsock_pump returns immediately when winsock is unused.
    (call $vsock_pump)
    ;; TrackMouseEvent: USER posts WM_MOUSELEAVE/WM_MOUSEHOVER as the thread
    ;; reads its mouse input; the posted message is retrieved below.
    (drop (call $tme_poll (i32.const 1)))
    (local.set $msg_ptr (local.get $arg0))
    ;; A main-window teardown sets flag 1 speculatively. If its replacement is
    ;; already live by the next GetMessage, this was only window recreation and
    ;; the marker is stale. If no main slot exists, the marker is the synthetic
    ;; loop exit that lets a launcher unwind and create its game window outside
    ;; the old message pump. Half-Life Uplink exercises both paths in sequence.
    ;; Flag 2 remains the real queued quit produced by PostQuitMessage.
    (if (i32.eq (call $user_quit_flag) (i32.const 1))
      (then
        (if (i32.and
              (i32.ne (global.get $main_hwnd) (i32.const 0))
              (i32.ne (call $wnd_table_get (global.get $main_hwnd)) (i32.const 0)))
          (then (global.set $quit_flag (i32.const 0)))
          (else
            ;; No surviving/replacement main HWND: end this GetMessage loop.
            ;; Consume the lifecycle marker so a later recreated pump does not
            ;; inherit a synthetic quit.
            (global.set $quit_flag (i32.const 0))
            (call $gs32 (local.get $msg_ptr) (global.get $main_hwnd))
            (call $gs32 (i32.add (local.get $msg_ptr) (i32.const 4)) (i32.const 0x0012))
            (call $gs32 (i32.add (local.get $msg_ptr) (i32.const 8)) (i32.const 0))
            (call $gs32 (i32.add (local.get $msg_ptr) (i32.const 12)) (i32.const 0))
            (i32.store offset=0 (global.get $reg_base) (i32.const 0))
            (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
            (return)))))
    (if (i32.eq (call $user_quit_flag) (i32.const 2))
      (then
        (call $user_quit_message (local.get $msg_ptr) (i32.const 1))
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    ;; Main WM_CREATE is now sent synchronously during CreateWindowExA (not deferred)
    ;; Deliver child WM_CREATE between main WM_CREATE and main WM_SIZE
    (if (i32.and (i32.ne (global.get $pending_child_create) (i32.const 0))
          (call $shared_post_queue_matches (global.get $pending_child_create) (i32.const 0x0001)
            (local.get $arg1) (local.get $arg2) (local.get $arg3)))
    (then
    (local.set $tmp (global.get $pending_child_create))
    (global.set $pending_child_create (i32.const 0))
    (call $gs32 (local.get $msg_ptr) (local.get $tmp))
    (call $gs32 (i32.add (local.get $msg_ptr) (i32.const 4)) (i32.const 0x0001)) ;; WM_CREATE
    (call $gs32 (i32.add (local.get $msg_ptr) (i32.const 8)) (i32.const 0))
    ;; lParam = &CREATESTRUCT (built at wnd_scratch+0x00 during CreateWindowExA).
    ;; MFC's CView::OnCreate reads lpcs->lpCreateParams as a CCreateContext* to
    ;; call CDocument::AddView; delivering lParam=0 breaks SDI doc/view attach.
    (call $gs32 (i32.add (local.get $msg_ptr) (i32.const 12))
                (i32.add (call $wnd_scratch) (i32.const 0x00)))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)))
    ;; Deliver child WM_SIZE after child WM_CREATE
    (if (i32.and (i32.ne (global.get $pending_child_size) (i32.const 0))
          (call $shared_post_queue_matches (global.get $pending_child_size_hwnd) (i32.const 0x0005)
            (local.get $arg1) (local.get $arg2) (local.get $arg3)))
    (then
    (local.set $packed (global.get $pending_child_size))
    (global.set $pending_child_size (i32.const 0))
    (call $gs32 (local.get $msg_ptr) (global.get $pending_child_size_hwnd))
    (call $gs32 (i32.add (local.get $msg_ptr) (i32.const 4)) (i32.const 0x0005)) ;; WM_SIZE
    (call $gs32 (i32.add (local.get $msg_ptr) (i32.const 8)) (i32.const 0))
    (call $gs32 (i32.add (local.get $msg_ptr) (i32.const 12)) (local.get $packed))
    (call $defwndproc_do_nccalcsize (global.get $pending_child_size_hwnd))
    (if (call $wnd_is_effectively_visible (global.get $pending_child_size_hwnd))
      (then (call $nc_flags_set (global.get $pending_child_size_hwnd) (i32.const 4))))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)))
    ;; Hardware input (host_check_input) BEFORE post_queue — pinball self-posts
    ;; WM_USER physics ticks; if post_queue drains first, injected WM_KEYDOWN
    ;; never enters the stream. Real Win98 interleaves system-queue and posted.
    ;; Previously fetched hardware is still input, even when another thread
    ;; forwarded it or a filter parked it in the shared queue. Do not let a
    ;; newer host edge overtake an older edge admitted by this same filter.
    (if (i32.eqz (global.get $pending_input_packed)) (then
    (call $user_queue_observe_posts)
    (call $user_queue_status_observe_posts (local.get $arg2) (local.get $arg3))
    (if (call $shared_input_queue_peek (local.get $msg_ptr)
          (local.get $arg1) (local.get $arg2) (local.get $arg3) (i32.const 1))
      (then
        (if (call $keyboard_hook_from_queue (local.get $msg_ptr) (i32.const 0) (i32.const 20))
          (then (return)))
        (i32.store (global.get $reg_base) (i32.const 1))
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))))
    (if (i32.eq (global.get $input_poll_quiet) (i32.const 2))
      (then
        (if (i32.or (i32.atomic.load offset=32 (global.get $THREAD_RPC))
              (i32.or (local.get $arg1) (i32.or (local.get $arg2) (local.get $arg3))))
          (then (global.set $input_poll_quiet (i32.const 0))))))
    (if (i32.ne (global.get $pending_input_packed) (i32.const 0))
      (then
        (call $native_user_event (i32.const 5) (global.get $pending_input_packed))
        ;; Cached event from a previous query. It may have been retained either
        ;; by PM_NOREMOVE or because an earlier filter did not admit it.
        (local.set $packed (global.get $pending_input_packed)))
      (else
        ;; No cache — fetch from JS
        (call $native_user_event (i32.const 3) (i32.const 0))
        (if (global.get $input_poll_quiet)
          (then
            (local.set $packed (i32.const 0))
            (global.set $pending_input_token (i32.const 0)))
          (else
            (local.set $packed (call $host_check_input))
            (global.set $pending_input_token (call $host_check_input_token))))
        (call $native_user_event (i32.const 4) (local.get $packed))
        (if (i32.ne (local.get $packed) (i32.const 0))
          (then
            ;; Save hwnd and lparam immediately (only valid until next host_check_input)
            (global.set $pending_input_hwnd (call $host_check_input_hwnd (global.get $focus_hwnd)))
            (global.set $pending_input_lparam (call $host_check_input_lparam))
            (global.set $pending_input_wparam (i32.or
              (i32.shr_u (local.get $packed) (i32.const 16))
              (i32.and (call $host_check_input_wparam) (i32.const 0xFFFF0000))))
            (global.set $pending_input_extra_info (call $host_check_input_extra_info))
            ;; A retrieval filter scans without deleting messages it skips.
            ;; Cache first and consume only after this event is admitted.
            (global.set $pending_input_packed (local.get $packed))))))
    (if (local.get $packed) (then (call $user_queue_input_arrived (i32.const 1))))
    (if (global.get $pending_input_token)
      (then (if (i32.eqz (call $host_input_validate (global.get $pending_input_token)))
        (then (local.set $packed (i32.const 0))
          (global.set $pending_input_packed (i32.const 0))
          (global.set $pending_input_token (i32.const 0))))))
    (local.set $packed (call $input_route_to_owner (local.get $packed)))
    (if (i32.ne (local.get $packed) (i32.const 0))
      (then
        (local.set $msg (i32.and (local.get $packed) (i32.const 0xFFFF)))
        (global.set $user_queue_input_flags (i32.const 1))
        (local.set $hotkey (call $hotkey_match
          (local.get $msg) (i32.shr_u (local.get $packed) (i32.const 16))))
        (if (local.get $hotkey)
          (then (local.set $msg (i32.const 0x0312))))
        ;; Resolve the delivery HWND before filtering, using the same window
        ;; and message predicates as the retained shared-queue path.
        (local.set $tmp (global.get $pending_input_hwnd))
        (if (i32.eqz (local.get $tmp))
          (then (local.set $tmp (global.get $main_hwnd))))
        (local.set $tmp (call $console_input_target (local.get $tmp) (local.get $msg)))
        ;; WM_HOTKEY targets the registration, including NULL for a thread
        ;; hotkey, not the window that originally received the key press.
        (if (local.get $hotkey)
          (then (local.set $tmp (call $gl32 (i32.add (local.get $hotkey) (i32.const 4))))))
        (if (call $shared_post_queue_matches (local.get $tmp) (local.get $msg)
              (local.get $arg1) (local.get $arg2) (local.get $arg3))
          (then
            (call $native_user_event (i32.const 6) (local.get $msg))
            (global.set $input_return_token (global.get $pending_input_token))
            (global.set $pending_input_packed (i32.const 0))
            (call $input_sync_note (i32.and (local.get $packed) (i32.const 0xFFFF))
              (i32.shr_u (local.get $packed) (i32.const 16)) (global.get $pending_input_lparam))
            (call $native_user_event (i32.const 8) (local.get $packed))
            (if (local.get $hotkey)
              (then
                (call $hotkey_store_message (local.get $msg_ptr) (local.get $hotkey))
                (i32.store offset=0 (global.get $reg_base) (i32.const 1))
                (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
                (return)))
            (global.set $retrieved_extra_info (global.get $pending_input_extra_info))
            (call $gs32 (local.get $msg_ptr) (local.get $tmp))
            (call $gs32 (i32.add (local.get $msg_ptr) (i32.const 4)) (local.get $msg))
            (call $gs32 (i32.add (local.get $msg_ptr) (i32.const 8))
              (global.get $pending_input_wparam))
            (call $gs32 (i32.add (local.get $msg_ptr) (i32.const 12))
              (global.get $pending_input_lparam))
            (call $msg_store_input_tail
              (local.get $msg_ptr)
              (local.get $tmp)
              (local.get $msg)
              (global.get $pending_input_lparam))
            (if (i32.and
                  (i32.ne (call $keyboard_hook_installed) (i32.const 0))
                  (i32.or
                    (i32.or (i32.eq (local.get $msg) (i32.const 0x0100))
                            (i32.eq (local.get $msg) (i32.const 0x0101)))
                    (i32.or (i32.eq (local.get $msg) (i32.const 0x0104))
                            (i32.eq (local.get $msg) (i32.const 0x0105)))))
              (then
                (local.set $ret (call $gl32 (i32.load offset=16 (global.get $reg_base))))
                (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
                (call $keyboard_hook_begin
                  (local.get $ret)
                  (i32.const 0)
                  (i32.shr_u (local.get $packed) (i32.const 16))
                  (global.get $pending_input_lparam) (local.get $msg_ptr))
                (return)))
            (i32.store offset=0 (global.get $reg_base) (i32.const 1))
            (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
            (return)
          )
          (else
            (call $native_user_event (i32.const 7) (local.get $msg))
            ;; host_check_input is a FIFO, while PeekMessage filters scan past
            ;; nonmatching messages without deleting them. Move this skipped
            ;; event into the ordinary scanned queue so the next peek can ask
            ;; the host for a later event; a single cached slot otherwise lets
            ;; an excluded WM_CHAR permanently hide every following mouse
            ;; message (Alpha Centauri uses exactly those disjoint filters).
            ;; Retain the translated hotkey as such; putting the raw key in
            ;; the posted queue bypasses translation on the next read.
            (if (if (result i32) (local.get $hotkey)
              (then (call $user_queue_retain_input (local.get $tmp) (i32.const 0x0312)
                (call $gl32 (i32.add (local.get $hotkey) (i32.const 8)))
                (i32.or
                  (call $gl32 (i32.add (local.get $hotkey) (i32.const 12)))
                  (i32.shl (call $gl32 (i32.add (local.get $hotkey) (i32.const 16))) (i32.const 16))) (i32.const 1)))
              (else (call $user_queue_retain_input
                (local.get $tmp)
                (i32.and (local.get $packed) (i32.const 0xFFFF))
                (global.get $pending_input_wparam)
                (global.get $pending_input_lparam)
                (i32.or (i32.const 1) (i32.shl (global.get $pending_input_token) (i32.const 2))))))
              (then (global.set $pending_input_packed (i32.const 0))))
          )
        )
      )
    )
    ;; A rejected input event must not lend its origin to a local post or to
    ;; a synthetic message selected below. Shared reads supply their own flag.
    (global.set $user_queue_input_flags (i32.const 0))
    (global.set $input_return_token (i32.const 0))
    ;; Drain posted message queue BEFORE pending WM_SIZE — apps like Solitaire
    ;; PostMessage(WM_COMMAND, Deal) during WM_CREATE to create game objects,
    ;; and the subsequent WM_SIZE needs those objects to exist for layout.
    (if (i32.gt_u (global.get $post_queue_count) (i32.const 0))
      (then
        ;; Find the first queued message admitted by hWnd and the inclusive
        ;; message range. A mismatched head entry stays queued; WinHelp relies
        ;; on PeekMessage(..., 0, 0, WM_USER, PM_REMOVE) returning empty while
        ;; a private message above WM_USER remains pending.
        (local.set $qidx (i32.const 0))
        (block $post_scan_done
          (loop $post_scan
            (br_if $post_scan_done
              (i32.ge_u (local.get $qidx) (global.get $post_queue_count)))
            (local.set $qaddr
              (i32.add (call $post_queue_base)
                (i32.mul (local.get $qidx) (i32.const 16))))
            (local.set $qmsg (i32.load offset=4 (local.get $qaddr)))
            (br_if $post_scan_done
              (call $shared_post_queue_matches (i32.load (local.get $qaddr)) (local.get $qmsg)
                (local.get $arg1) (local.get $arg2) (local.get $arg3)))
            (local.set $qidx (i32.add (local.get $qidx) (i32.const 1)))
            (br $post_scan)))
        (if (i32.lt_u (local.get $qidx) (global.get $post_queue_count))
          (then
            (local.set $qaddr
              (i32.add (call $post_queue_base)
                (i32.mul (local.get $qidx) (i32.const 16))))
            (call $gs32 (local.get $msg_ptr) (i32.load (local.get $qaddr)))
            (call $gs32 (i32.add (local.get $msg_ptr) (i32.const 4))
              (i32.load offset=4 (local.get $qaddr)))
            (call $gs32 (i32.add (local.get $msg_ptr) (i32.const 8))
              (i32.load offset=8 (local.get $qaddr)))
            (call $gs32 (i32.add (local.get $msg_ptr) (i32.const 12))
              (i32.load offset=12 (local.get $qaddr)))
            ;; Posted messages still carry a complete MSG. In particular,
            ;; callers may compare MSG.time across separate filtered peeks.
            (call $msg_store_input_tail
              (local.get $msg_ptr)
              (i32.load (local.get $qaddr))
              (i32.load offset=4 (local.get $qaddr))
              (i32.load offset=12 (local.get $qaddr)))
            (drop (call $post_queue_remove_at (local.get $qidx)))
            (i32.store offset=0 (global.get $reg_base) (i32.ne (local.get $qmsg) (i32.const 0x0012)))
            (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
            (return)))
      )
    )
    (call $user_queue_observe_posts)
    (call $user_queue_status_observe_posts (local.get $arg2) (local.get $arg3))
    (if (call $shared_post_queue_peek (local.get $msg_ptr) (local.get $arg1)
          (local.get $arg2) (local.get $arg3) (i32.const 1))
    (then
    (if (call $keyboard_hook_from_queue (local.get $msg_ptr) (i32.const 0) (i32.const 20))
      (then (return)))
    (i32.store offset=0 (global.get $reg_base) (i32.ne
      (call $gl32 (i32.add (local.get $msg_ptr) (i32.const 4)))
      (i32.const 0x0012)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)))
    ;; Deliver pending WM_SIZE after posted messages are drained
    ;; The creation-time child/main WM_CREATE and WM_SIZE are synthesized
    ;; here, so they owe the caller's hwnd and message-range filters exactly
    ;; what a posted message does: PeekMessage(hwnd, MM_MCINOTIFY,
    ;; MM_MCINOTIFY) must never be handed a WM_SIZE.
    (if (i32.and (i32.ne (global.get $pending_wm_size) (i32.const 0))
          (call $shared_post_queue_matches (global.get $main_hwnd) (i32.const 0x0005)
            (local.get $arg1) (local.get $arg2) (local.get $arg3)))
    (then
    (local.set $packed (call $client_rect_wh_packed (global.get $main_hwnd)))
    (global.set $pending_wm_size (i32.const 0))
    (call $gs32 (local.get $msg_ptr) (global.get $main_hwnd))
    (call $gs32 (i32.add (local.get $msg_ptr) (i32.const 4)) (i32.const 0x0005)) ;; WM_SIZE
	    (call $gs32 (i32.add (local.get $msg_ptr) (i32.const 8))
          (select (i32.const 1)
            (select (i32.const 2) (i32.const 0) (call $wnd_max_get (global.get $main_hwnd)))
            (call $wnd_min_get (global.get $main_hwnd))))
	    (call $gs32 (i32.add (local.get $msg_ptr) (i32.const 12))
          (select (i32.const 0) (local.get $packed) (call $wnd_min_get (global.get $main_hwnd))))
	    (call $nc_flags_set (global.get $main_hwnd) (i32.const 4))
	    (call $invalidate_hwnd (global.get $main_hwnd))
	    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
	    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)))
    ;; Phases 0-4 (WM_ACTIVATEAPP, WM_ACTIVATE, WM_SETFOCUS) now delivered
    ;; synchronously during CreateWindowExA via CACA0007→CACA000A chain.
    ;; msg_phase is set to 5 after the chain completes.
    ;; ---- NC_FLAGS scans ----
    ;; An eaten mouse down retries with the original GetMessage range.
    ;; Keep unrelated frame work pending, just as PeekMessage does below.
    ;; WM_NCCALCSIZE (0x83) — bit 2
    (if (i32.and (call $nc_flags_bits_pending (i32.const 4))
      (i32.ne (call $shared_post_queue_matches (i32.const 0) (i32.const 0x0083)
        (i32.const 0) (local.get $arg2) (local.get $arg3)) (i32.const 0)))
    (then
    (local.set $tmp (call $nc_flags_scan (i32.const 4)))
    (if (local.get $tmp)
    (then
    (call $nc_flags_clear (local.get $tmp) (i32.const 4))
    ;; The app dereferences this rect when it processes the message, so the
    ;; slot has to stay its own until then — which is what the ring buys us.
    (local.set $nc_rect (call $paint_scratch_take))
    (call $host_get_window_rect (local.get $tmp) (local.get $nc_rect))
    (call $gs32 (local.get $msg_ptr) (local.get $tmp))
    (call $gs32 (i32.add (local.get $msg_ptr) (i32.const 4)) (i32.const 0x0083))
    (call $gs32 (i32.add (local.get $msg_ptr) (i32.const 8)) (i32.const 0))
    (call $gs32 (i32.add (local.get $msg_ptr) (i32.const 12))
      (i32.add (i32.sub (global.get $image_base) (global.get $GUEST_BASE)) (local.get $nc_rect)))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)))))
    ;; WM_NCPAINT (0x85) — bit 0
    (if (i32.and (call $nc_flags_bits_pending (i32.const 1))
      (i32.ne (call $shared_post_queue_matches (i32.const 0) (i32.const 0x0085)
        (i32.const 0) (local.get $arg2) (local.get $arg3)) (i32.const 0)))
    (then
    (local.set $tmp (call $nc_flags_scan (i32.const 1)))
    (if (local.get $tmp)
    (then
    (call $nc_flags_clear (local.get $tmp) (i32.const 1))
    (call $gs32 (local.get $msg_ptr) (local.get $tmp))
    (call $gs32 (i32.add (local.get $msg_ptr) (i32.const 4)) (i32.const 0x0085))
    (call $gs32 (i32.add (local.get $msg_ptr) (i32.const 8)) (i32.const 1))   ;; hrgn=1 (entire window)
    (call $gs32 (i32.add (local.get $msg_ptr) (i32.const 12)) (i32.const 0))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)))))
    ;; Pending background erase belongs to the paint lifecycle, not the
    ;; posted queue. Only explicit PostMessage(WM_ERASEBKGND) is retrieved
    ;; as MSG; polling must not consume an unhandled erase request.
    ;; Hardware input was consumed at top of fn; no second poll here.
    ;; Native child controls consume their own WM_PAINT internally after
    ;; any parent paint already delivered by prior pump iterations.
    (drop (call $paint_drain_native_control_paints))
    ;; Deliver WM_PAINT. WAT owns target selection and child propagation.
    ;; PAINT_FLAGS and $paint_pending mirror WAT's UPDATE_RECT table (every set
    ;; bit corresponds to a non-empty update rect). Pre-validate full-client at dispatch to
    ;; mimic the legacy paint_flag_take atomic clear-on-dispatch contract,
    ;; since WAT-internal control wndprocs paint via host_gdi_* without
    ;; BeginPaint/EndPaint and would otherwise never validate the rgn.
    (local.set $tmp (call $paint_select_next_dirty))
    (if (local.get $tmp)
    (then
    (call $paint_flag_clear_hwnd (local.get $tmp))
    (if (i32.eq (local.get $tmp) (global.get $main_hwnd))
      (then (global.set $paint_pending (i32.const 0))))
    ;; Seed child paints before dispatching parent WM_PAINT so subsequent
    ;; pump iterations dispatch each child's WM_PAINT in z-order.
    (drop (call $paint_seed_child_paints (local.get $tmp)))
    ;; Do not pre-validate the main app window. Some apps call GetUpdateRect
    ;; or rely on BeginPaint's update rgn before drawing their client scene.
    ;; WAT-owned controls still get pre-validated here; they often paint
    ;; directly through host helpers and never call BeginPaint/EndPaint.
    ;; A subclassed control is dispatched into its own WNDPROC, which calls
    ;; BeginPaint like any other window; pre-validating would hand it an empty
    ;; update rect.
    (if (i32.and
          (i32.and
            (i32.ne (local.get $tmp) (global.get $main_hwnd))
            (i32.ne (call $ctrl_table_get_class (local.get $tmp)) (i32.const 0)))
          (i32.eqz (call $ctrl_is_subclassed (local.get $tmp))))
      (then
        (drop (call $update_validate_rect (local.get $tmp)
                (i32.const 0) (i32.const 0)
                (i32.const 32767) (i32.const 32767)))))
    (call $gs32 (local.get $msg_ptr) (local.get $tmp))
    (call $gs32 (i32.add (local.get $msg_ptr) (i32.const 4)) (i32.const 0x000F)) ;; WM_PAINT
    (call $gs32 (i32.add (local.get $msg_ptr) (i32.const 8)) (i32.const 0))
    (call $gs32 (i32.add (local.get $msg_ptr) (i32.const 12)) (i32.const 0))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)))
    ;; No paint — deliver WM_TIMER if any timer is due (consume=1 for GetMessage)
    (if (call $timer_check_due_filtered (local.get $msg_ptr) (i32.const 1)
          (local.get $arg1) (local.get $arg2) (local.get $arg3))
    (then
    ;; Do not force a batch boundary here. A draining message pump commonly
    ;; calls PeekMessage immediately after dispatching this timer; advancing
    ;; the headless batch clock before that peek can make the same periodic
    ;; timer due again forever. The next empty PeekMessage yields naturally.
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)))
    ;; A producer may have posted after the earlier queue check in this handler.
    (call $user_queue_observe_posts)
    (call $user_queue_status_observe_posts (local.get $arg2) (local.get $arg3))
    (if (call $shared_post_queue_peek (local.get $msg_ptr) (local.get $arg1)
          (local.get $arg2) (local.get $arg3) (i32.const 1))
    (then
      (if (call $keyboard_hook_from_queue (local.get $msg_ptr) (i32.const 0) (i32.const 20))
        (then (return)))
      (i32.store offset=0 (global.get $reg_base) (i32.ne
        (call $gl32 (i32.add (local.get $msg_ptr) (i32.const 4)))
        (i32.const 0x0012)))
      (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)))
    ;; No message ready. Real GetMessage blocks here; keep the API call live
    ;; and let JS wake/re-enter this handler when input/post/paint/timer work
    ;; becomes available.
    (call $input_idle_queue_wait)
    (if (i32.eqz (global.get $input_poll_quiet))
      (then (call $host_input_pump_idle (global.get $current_thread_id)
        (local.get $arg1) (local.get $arg2) (local.get $arg3))))
    (global.set $message_wait_msg_ptr (local.get $msg_ptr))
    (global.set $yield_reason (i32.const 7))
    (global.set $yield_flag (i32.const 1))
    (global.set $steps (i32.const 0))
    (return)
  )

  ;; 74: PeekMessageA(lpMsg, hWnd, wMsgFilterMin, wMsgFilterMax, wRemoveMsg)
  ;; Returns 0 = no message available (non-blocking)
  ;; A PeekMessage that returned a message (removed or not, as in USER)
  ;; replaces the thread's extra info with that message's retained metadata.
  (func $handle_PeekMessageA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $sp i32) (local $ret i32) (local $observation i32)
    (local $outer_extra i32) (local $extra i32)
    (call $input_idle_queue_created)
    (call $native_user_begin (i32.const 2) (local.get $arg1) (local.get $arg2) (local.get $arg3) (i32.and (local.get $arg4) (i32.const 1)))
    (if (global.get $user_observe_budget)
      (then (local.set $observation (call $user_observe_begin (i32.const 2)
        (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3) (local.get $arg4)))))
    ;; A DISPDIB game draws to the VGA window with no call per frame; its
    ;; message poll is where the frame is shown (09d5-dispdib.wat).
    (if (i32.load offset=4 (global.get $DISPDIB_STATE))
      (then (call $dispdib_present)))
    (global.set $input_return_token (i32.const 0))
    (local.set $sp (i32.load offset=16 (global.get $reg_base)))
    (local.set $ret (call $gl32 (local.get $sp)))
    (local.set $outer_extra (global.get $retrieved_extra_info))
    (global.set $retrieved_extra_info (i32.const 0))
    (call $handle_PeekMessageA_pump (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $arg3) (local.get $arg4) (local.get $name_ptr))
    (local.set $extra (global.get $retrieved_extra_info))
    (global.set $retrieved_extra_info (local.get $outer_extra))
    (if (i32.and
          (i32.and (i32.eqz (global.get $yield_flag))
                   (i32.ne (i32.load offset=16 (global.get $reg_base)) (local.get $sp)))
          (i32.ne (i32.load (global.get $reg_base)) (i32.const 0)))
      (then (global.set $msg_extra_info (local.get $extra))))
    (if (i32.and (i32.eqz (global.get $code16))
          (i32.and (i32.eq (i32.load offset=16 (global.get $reg_base)) (i32.add (local.get $sp) (i32.const 24))) (i32.ne (i32.load (global.get $reg_base)) (i32.const 0))))
      (then (call $getmessage_hook_begin (local.get $ret) (local.get $arg0) (i32.and (local.get $arg4) (i32.const 1)) (i32.load (global.get $reg_base)))))
    (call $nsm_retrieved (local.get $arg0) (local.get $sp) (i32.const 24) (i32.const 2) (i32.and (local.get $arg4) (i32.const 1)))
    (call $input_confirm_return (global.get $input_return_token) (local.get $arg0)
      (local.get $sp) (i32.const 24) (i32.const 2) (i32.and (local.get $arg4) (i32.const 1)))
    (call $native_user_event (i32.const 2) (global.get $input_return_token))
    (if (local.get $observation)
      (then (call $user_observe_end (local.get $observation) (i32.const 2)
        (local.get $arg0) (local.get $sp) (i32.const 24)))))

  (func $handle_PeekMessageA_pump (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $sp i32) (local $ret i32) (local $eat i32) (local $receipt i32)
    (local $paint_filter i32) (local $paint_min i32) (local $paint_max i32) (local $paint_remove i32)
    (if (call $incoming_send_yield) (then (return)))
    ;; A capped frame is paced at the pump that closes it (09a8 $present_pump).
    (if (call $present_pump) (then (return)))
    ;; MCI avivideo movies advance from the app's own message loop.
    (call $mciavi_tick_all)
    (local.set $sp (i32.load offset=16 (global.get $reg_base)))
    (local.set $ret (call $gl32 (local.get $sp)))
    (loop $fetch
      ;; An activation-eaten input must not lend metadata to the retry.
      (global.set $retrieved_extra_info (i32.const 0))
      (local.set $paint_filter (global.get $internalpaint_filter))
      (local.set $paint_min (global.get $internalpaint_min))
      (local.set $paint_max (global.get $internalpaint_max))
      (local.set $paint_remove (global.get $internalpaint_remove))
      (global.set $internalpaint_filter (local.get $arg1))
      (global.set $internalpaint_min (local.get $arg2))
      (global.set $internalpaint_max (local.get $arg3))
      (global.set $internalpaint_remove (i32.and (local.get $arg4) (i32.const 1)))
      (call $handle_PeekMessageA_fetch (local.get $arg0) (local.get $arg1) (local.get $arg2)
        (local.get $arg3) (local.get $arg4) (local.get $name_ptr))
      (global.set $internalpaint_filter (local.get $paint_filter))
      (global.set $internalpaint_min (local.get $paint_min))
      (global.set $internalpaint_max (local.get $paint_max))
      (global.set $internalpaint_remove (local.get $paint_remove))
      (if (global.get $code16) (then (return)))
      (if (i32.eqz (i32.and (local.get $arg4) (i32.const 1))) (then (return)))
      (if (i32.eqz (global.get $user_queue_input_flags)) (then (return)))
      (if (i32.ne (i32.load (global.get $reg_base)) (i32.const 1)) (then (return)))
      (if (i32.ne (i32.load offset=16 (global.get $reg_base)) (i32.add (local.get $sp) (i32.const 24)))
        (then (return)))
      (i32.store offset=16 (global.get $reg_base) (local.get $sp))
      (local.set $receipt (global.get $input_return_token))
      (local.set $eat (call $message_mouse_activate32 (local.get $arg0)))
      (global.set $input_return_token (local.get $receipt))
      (call $gs32 (local.get $sp) (local.get $ret))
      (if (local.get $eat) (then (br $fetch)))
      (global.set $user_queue_input_flags (i32.const 1))
      (i32.store (global.get $reg_base) (i32.const 1))
      (i32.store offset=16 (global.get $reg_base) (i32.add (local.get $sp) (i32.const 24)))))

  (func $handle_PeekMessageA_fetch (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $packed i32) (local $msg i32) (local $tmp i32)
    (local $qidx i32) (local $qaddr i32) (local $qmsg i32) (local $nc_rect i32)
    (local $ret i32)
    (local $hotkey i32)
    (local $spin_activity_marked i32)
    (call $user_queue_observe)
    (call $user_queue_status_observe (local.get $arg2) (local.get $arg3))
    (global.set $user_queue_input_flags (i32.const 0))
    (local.set $spin_activity_marked (global.get $spin_peek_activity_marked))
    (global.set $spin_peek_activity_marked (i32.const 0))
    ;; Same reason as GetMessageA: an idle message pump is where a
    ;; WSAAsyncSelect server spends its time, so it has to move the wire.
    (call $vsock_pump)
    (drop (call $tme_poll (i32.const 1)))
    ;; WM_QUIT, before anything else — a game loop pumps with PeekMessage and
    ;; never calls GetMessage at all, so a $quit_flag only GetMessageA consumed
    ;; made PostQuitMessage invisible: RollerCoaster Tycoon's Quit Game > Don't
    ;; Save Game posted the quit and then went right on running.
    ;; WM_QUIT bypasses query filters and, unlike GetMessageA's
    ;; copy, consumes the flag on PM_REMOVE the way the real queue does.
    ;; Only an explicit PostQuitMessage (flag == 2) is delivered here: the
    ;; teardown-synthesized quits (flag == 1) fire during window recreation and
    ;; would kill a healthy app on its very next poll.
    (if (i32.eq (call $user_quit_flag) (i32.const 2))
    (then
    (call $user_quit_message (local.get $arg0) (i32.and (local.get $arg4) (i32.const 1)))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))) (return)))
    ;; Deliver pending child WM_CREATE
    (if (i32.and (i32.ne (global.get $pending_child_create) (i32.const 0))
          (call $shared_post_queue_matches (global.get $pending_child_create) (i32.const 0x0001)
            (local.get $arg1) (local.get $arg2) (local.get $arg3)))
    (then
    (local.set $tmp (global.get $pending_child_create))
    (if (i32.and (local.get $arg4) (i32.const 1)) ;; PM_REMOVE
      (then (global.set $pending_child_create (i32.const 0))))
    (call $gs32 (local.get $arg0) (local.get $tmp))
    (call $gs32 (i32.add (local.get $arg0) (i32.const 4)) (i32.const 0x0001)) ;; WM_CREATE
    (call $gs32 (i32.add (local.get $arg0) (i32.const 8)) (i32.const 0))
    (call $gs32 (i32.add (local.get $arg0) (i32.const 12)) (i32.const 0))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))) (return)))
    ;; Deliver pending child WM_SIZE
    (if (i32.and (i32.ne (global.get $pending_child_size) (i32.const 0))
          (call $shared_post_queue_matches (global.get $pending_child_size_hwnd) (i32.const 0x0005)
            (local.get $arg1) (local.get $arg2) (local.get $arg3)))
    (then
    (local.set $packed (global.get $pending_child_size))
    (if (i32.and (local.get $arg4) (i32.const 1))
      (then
        (global.set $pending_child_size (i32.const 0))
        (call $defwndproc_do_nccalcsize (global.get $pending_child_size_hwnd))
        (if (call $wnd_is_effectively_visible (global.get $pending_child_size_hwnd))
          (then (call $nc_flags_set (global.get $pending_child_size_hwnd) (i32.const 4))))))
    (call $gs32 (local.get $arg0) (global.get $pending_child_size_hwnd))
    (call $gs32 (i32.add (local.get $arg0) (i32.const 4)) (i32.const 0x0005)) ;; WM_SIZE
    (call $gs32 (i32.add (local.get $arg0) (i32.const 8)) (i32.const 0))
    (call $gs32 (i32.add (local.get $arg0) (i32.const 12)) (local.get $packed))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))) (return)))
    ;; Hardware input (host_check_input) is checked BEFORE post_queue because
    ;; apps like pinball self-post WM_USER physics ticks at a high rate; if
    ;; post_queue is drained first, injected WM_KEYDOWN never enters the
    ;; stream. Real Win98 interleaves system-queue (hardware) and per-thread
    ;; queue (PostMessage) — we approximate this by giving hardware first
    ;; refusal each PeekMessage call.
    (if (i32.eqz (global.get $pending_input_packed)) (then
    (call $user_queue_observe_posts)
    (call $user_queue_status_observe_posts (local.get $arg2) (local.get $arg3))
    (if (call $shared_input_queue_peek (local.get $arg0)
          (local.get $arg1) (local.get $arg2) (local.get $arg3)
          (i32.and (local.get $arg4) (i32.const 1)))
      (then
        (if (call $keyboard_hook_from_queue (local.get $arg0)
              (select (i32.const 0) (i32.const 3) (i32.and (local.get $arg4) (i32.const 1)))
              (i32.const 24))
          (then (return)))
        (i32.store (global.get $reg_base) (i32.const 1))
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
        (return)))))
    (if (i32.eq (global.get $input_poll_quiet) (i32.const 2))
      (then
        (if (i32.or (i32.atomic.load offset=32 (global.get $THREAD_RPC))
              (i32.or (local.get $arg1) (i32.or (local.get $arg2) (local.get $arg3))))
          (then (global.set $input_poll_quiet (i32.const 0))))))
    (if (i32.ne (global.get $pending_input_packed) (i32.const 0))
      (then
        (call $native_user_event (i32.const 5) (global.get $pending_input_packed))
        ;; Cached event from a previous peek. It may have been retained either
        ;; by PM_NOREMOVE or because an earlier filter did not admit it.
        (local.set $packed (global.get $pending_input_packed)))
      (else
        ;; No cache — fetch from JS
        (call $native_user_event (i32.const 3) (i32.const 0))
        (if (global.get $input_poll_quiet)
          (then
            (local.set $packed (i32.const 0))
            (global.set $pending_input_token (i32.const 0)))
          (else
            (local.set $packed (call $host_check_input))
            (global.set $pending_input_token (call $host_check_input_token))))
        (call $native_user_event (i32.const 4) (local.get $packed))
        (if (i32.ne (local.get $packed) (i32.const 0))
          (then
            ;; Save hwnd and lparam immediately (only valid until next host_check_input)
            (global.set $pending_input_hwnd (call $host_check_input_hwnd (global.get $focus_hwnd)))
            (global.set $pending_input_lparam (call $host_check_input_lparam))
            (global.set $pending_input_wparam (i32.or
              (i32.shr_u (local.get $packed) (i32.const 16))
              (i32.and (call $host_check_input_wparam) (i32.const 0xFFFF0000))))
            (global.set $pending_input_extra_info (call $host_check_input_extra_info))
            ;; A PeekMessage filter scans without deleting messages it skips.
            ;; Cache first and consume only after this event is admitted.
            (global.set $pending_input_packed (local.get $packed))))))
    (if (local.get $packed) (then (call $user_queue_input_arrived (i32.const 1))))
    (if (global.get $pending_input_token)
      (then (if (i32.eqz (call $host_input_validate (global.get $pending_input_token)))
        (then (local.set $packed (i32.const 0))
          (global.set $pending_input_packed (i32.const 0))
          (global.set $pending_input_token (i32.const 0))))))
    (local.set $packed (call $input_route_to_owner (local.get $packed)))
    (if (i32.ne (local.get $packed) (i32.const 0))
      (then
        (local.set $msg (i32.and (local.get $packed) (i32.const 0xFFFF)))
        (global.set $user_queue_input_flags (i32.const 1))
        (local.set $hotkey (call $hotkey_match
          (local.get $msg) (i32.shr_u (local.get $packed) (i32.const 16))))
        (if (local.get $hotkey)
          (then (local.set $msg (i32.const 0x0312))))
        ;; Resolve the delivery HWND before filtering, using the same window
        ;; and message predicates as the retained shared-queue path.
        (local.set $tmp (global.get $pending_input_hwnd))
        (if (i32.eqz (local.get $tmp))
          (then (local.set $tmp (global.get $main_hwnd))))
        (local.set $tmp (call $console_input_target (local.get $tmp) (local.get $msg)))
        ;; WM_HOTKEY targets the registration, including NULL for a thread
        ;; hotkey, not the window that originally received the key press.
        (if (local.get $hotkey)
          (then (local.set $tmp (call $gl32 (i32.add (local.get $hotkey) (i32.const 4))))))
        (if (call $shared_post_queue_matches (local.get $tmp) (local.get $msg)
              (local.get $arg1) (local.get $arg2) (local.get $arg3))
          (then
            (call $native_user_event (i32.const 6) (local.get $msg))
            (global.set $input_return_token (global.get $pending_input_token))
            (if (i32.and (local.get $arg4) (i32.const 1))
              (then (global.set $pending_input_packed (i32.const 0))
                (call $input_sync_note (i32.and (local.get $packed) (i32.const 0xFFFF))
                  (i32.shr_u (local.get $packed) (i32.const 16)) (global.get $pending_input_lparam))
                (call $native_user_event (i32.const 8) (local.get $packed)))
              (else
                ;; A nonremoving peek retains the edge in the same FIFO as
                ;; input forwarded by sibling pumps. Leaving it in a private
                ;; cache would let a later forwarded release overtake it.
                ;; On allocation failure keep the cache and retry it first.
                (if (if (result i32) (local.get $hotkey)
                  (then (call $user_queue_retain_input (local.get $tmp) (i32.const 0x0312)
                    (call $gl32 (i32.add (local.get $hotkey) (i32.const 8)))
                    (i32.or
                      (call $gl32 (i32.add (local.get $hotkey) (i32.const 12)))
                      (i32.shl (call $gl32 (i32.add (local.get $hotkey) (i32.const 16))) (i32.const 16))) (i32.const 1)))
                  (else (call $user_queue_retain_input (local.get $tmp)
                    (i32.and (local.get $packed) (i32.const 0xFFFF))
                    (global.get $pending_input_wparam)
                    (global.get $pending_input_lparam)
                    (i32.or (i32.const 1) (i32.shl (global.get $pending_input_token) (i32.const 2))))))
                  (then (global.set $pending_input_packed (i32.const 0))))))
            (if (local.get $hotkey)
              (then
                (call $hotkey_store_message (local.get $arg0) (local.get $hotkey))
                (i32.store offset=0 (global.get $reg_base) (i32.const 1))
                (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
                (return)))
            (global.set $retrieved_extra_info (global.get $pending_input_extra_info))
            (call $gs32 (local.get $arg0) (local.get $tmp))
            (call $gs32 (i32.add (local.get $arg0) (i32.const 4)) (local.get $msg))
            (call $gs32 (i32.add (local.get $arg0) (i32.const 8))
              (global.get $pending_input_wparam))
            (call $gs32 (i32.add (local.get $arg0) (i32.const 12))
              (global.get $pending_input_lparam))
            (call $msg_store_input_tail
              (local.get $arg0)
              (local.get $tmp)
              (local.get $msg)
              (global.get $pending_input_lparam))
            (if (i32.and
                  (i32.ne (call $keyboard_hook_installed) (i32.const 0))
                  (i32.or
                    (i32.or (i32.eq (local.get $msg) (i32.const 0x0100))
                            (i32.eq (local.get $msg) (i32.const 0x0101)))
                    (i32.or (i32.eq (local.get $msg) (i32.const 0x0104))
                            (i32.eq (local.get $msg) (i32.const 0x0105)))))
              (then
                (local.set $ret (call $gl32 (i32.load offset=16 (global.get $reg_base))))
                (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
                (call $keyboard_hook_begin
                  (local.get $ret)
                  (select (i32.const 0) (i32.const 3)
                    (i32.ne (i32.and (local.get $arg4) (i32.const 1)) (i32.const 0)))
                  (i32.shr_u (local.get $packed) (i32.const 16))
                  (global.get $pending_input_lparam) (local.get $arg0))
                (return)))
            (i32.store offset=0 (global.get $reg_base) (i32.const 1))
            (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
            (return)
          )
          (else
            (call $native_user_event (i32.const 7) (local.get $msg))
            ;; host_check_input is a FIFO, while PeekMessage filters scan past
            ;; nonmatching messages without deleting them. Move this skipped
            ;; event into the ordinary scanned queue so the next peek can ask
            ;; the host for a later event; a single cached slot otherwise lets
            ;; an excluded WM_CHAR permanently hide every following mouse
            ;; message (Alpha Centauri uses exactly those disjoint filters).
            ;; Retain the translated hotkey as such; putting the raw key in
            ;; the posted queue bypasses translation on the next read.
            (if (if (result i32) (local.get $hotkey)
              (then (call $user_queue_retain_input (local.get $tmp) (i32.const 0x0312)
                (call $gl32 (i32.add (local.get $hotkey) (i32.const 8)))
                (i32.or
                  (call $gl32 (i32.add (local.get $hotkey) (i32.const 12)))
                  (i32.shl (call $gl32 (i32.add (local.get $hotkey) (i32.const 16))) (i32.const 16))) (i32.const 1)))
              (else (call $user_queue_retain_input
                (local.get $tmp)
                (i32.and (local.get $packed) (i32.const 0xFFFF))
                (global.get $pending_input_wparam)
                (global.get $pending_input_lparam)
                (i32.or (i32.const 1) (i32.shl (global.get $pending_input_token) (i32.const 2))))))
              (then (global.set $pending_input_packed (i32.const 0))))
          )
        )
      )
    )
    ;; A rejected input event must not lend its origin to a local post or to
    ;; a synthetic message selected below. Shared reads supply their own flag.
    (global.set $user_queue_input_flags (i32.const 0))
    (global.set $input_return_token (i32.const 0))
    ;; Check posted message queue (after hardware input — see note above)
    (if (i32.gt_u (global.get $post_queue_count) (i32.const 0))
      (then
        ;; Find the first queued message admitted by hWnd and the inclusive
        ;; message range. A mismatched head entry stays queued; WinHelp relies
        ;; on PeekMessage(..., 0, 0, WM_USER, PM_REMOVE) returning empty while
        ;; a private message above WM_USER remains pending.
        (local.set $qidx (i32.const 0))
        (block $post_scan_done
          (loop $post_scan
            (br_if $post_scan_done
              (i32.ge_u (local.get $qidx) (global.get $post_queue_count)))
            (local.set $qaddr
              (i32.add (call $post_queue_base)
                (i32.mul (local.get $qidx) (i32.const 16))))
            (local.set $qmsg (i32.load offset=4 (local.get $qaddr)))
            (br_if $post_scan_done
              (call $shared_post_queue_matches (i32.load (local.get $qaddr)) (local.get $qmsg)
                (local.get $arg1) (local.get $arg2) (local.get $arg3)))
            (local.set $qidx (i32.add (local.get $qidx) (i32.const 1)))
            (br $post_scan)))
        (if (i32.lt_u (local.get $qidx) (global.get $post_queue_count))
          (then
            (local.set $qaddr
              (i32.add (call $post_queue_base)
                (i32.mul (local.get $qidx) (i32.const 16))))
            (call $gs32 (local.get $arg0) (i32.load (local.get $qaddr)))
            (call $gs32 (i32.add (local.get $arg0) (i32.const 4))
              (i32.load offset=4 (local.get $qaddr)))
            (call $gs32 (i32.add (local.get $arg0) (i32.const 8))
              (i32.load offset=8 (local.get $qaddr)))
            (call $gs32 (i32.add (local.get $arg0) (i32.const 12))
              (i32.load offset=12 (local.get $qaddr)))
            ;; Posted messages still carry a complete MSG. In particular,
            ;; callers may compare MSG.time across separate filtered peeks.
            (call $msg_store_input_tail
              (local.get $arg0)
              (i32.load (local.get $qaddr))
              (i32.load offset=4 (local.get $qaddr))
              (i32.load offset=12 (local.get $qaddr)))
            (if (i32.and (local.get $arg4) (i32.const 1))
              (then
                (drop (call $post_queue_remove_at (local.get $qidx)))))
            (i32.store offset=0 (global.get $reg_base) (i32.const 1))
            (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
            (return)))
      )
    )
    (call $user_queue_observe_posts)
    (call $user_queue_status_observe_posts (local.get $arg2) (local.get $arg3))
    (if (call $shared_post_queue_peek
          (local.get $arg0) (local.get $arg1)
          (local.get $arg2) (local.get $arg3)
          (i32.and (local.get $arg4) (i32.const 1)))
      (then
        (if (call $keyboard_hook_from_queue (local.get $arg0)
              (select (i32.const 0) (i32.const 3)
                (i32.ne (i32.and (local.get $arg4) (i32.const 1)) (i32.const 0)))
              (i32.const 24))
          (then (return)))
        (i32.store offset=0 (global.get $reg_base) (i32.const 1))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
        (return)))
    ;; Match GetMessage selection: hardware, posted queues, main size, NC, paint.
    ;; A PM_NOREMOVE caller may inspect the message before calling GetMessage;
    ;; pending frame work must not hide a key that GetMessage will remove.
    ;; Deliver pending WM_SIZE for main window
    ;; The creation-time child/main WM_CREATE and WM_SIZE are synthesized
    ;; here, so they owe the caller's hwnd and message-range filters exactly
    ;; what a posted message does: PeekMessage(hwnd, MM_MCINOTIFY,
    ;; MM_MCINOTIFY) must never be handed a WM_SIZE.
    (if (i32.and (i32.ne (global.get $pending_wm_size) (i32.const 0))
          (call $shared_post_queue_matches (global.get $main_hwnd) (i32.const 0x0005)
            (local.get $arg1) (local.get $arg2) (local.get $arg3)))
    (then
    (local.set $packed (call $client_rect_wh_packed (global.get $main_hwnd)))
    (if (i32.and (local.get $arg4) (i32.const 1))
      (then
        (global.set $pending_wm_size (i32.const 0))
        (call $nc_flags_set (global.get $main_hwnd) (i32.const 4))))
    (call $gs32 (local.get $arg0) (global.get $main_hwnd))
    (call $gs32 (i32.add (local.get $arg0) (i32.const 4)) (i32.const 0x0005)) ;; WM_SIZE
    (call $gs32 (i32.add (local.get $arg0) (i32.const 8))
      (select (i32.const 1)
        (select (i32.const 2) (i32.const 0) (call $wnd_max_get (global.get $main_hwnd)))
        (call $wnd_min_get (global.get $main_hwnd))))
    (call $gs32 (i32.add (local.get $arg0) (i32.const 12))
      (select (i32.const 0) (local.get $packed) (call $wnd_min_get (global.get $main_hwnd))))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))) (return)))
    ;; ---- NC_FLAGS scans (mirrors GetMessageA) ----
    ;; Activation can invalidate a frame while processing an eaten click.
    ;; A mouse-only retry must not return that unrelated synthetic NC work.
    (if (i32.and (call $nc_flags_bits_pending (i32.const 4))
      (i32.ne (call $shared_post_queue_matches (i32.const 0) (i32.const 0x0083)
        (i32.const 0) (local.get $arg2) (local.get $arg3)) (i32.const 0)))
    (then
    (local.set $tmp (call $nc_flags_scan (i32.const 4)))
    (if (local.get $tmp)
    (then
    (if (i32.and (local.get $arg4) (i32.const 1))
      (then (call $nc_flags_clear (local.get $tmp) (i32.const 4))))
    ;; Same as GetMessageA: the rect outlives this handler, so take a slot.
    (local.set $nc_rect (call $paint_scratch_take))
    (call $host_get_window_rect (local.get $tmp) (local.get $nc_rect))
    (call $gs32 (local.get $arg0) (local.get $tmp))
    (call $gs32 (i32.add (local.get $arg0) (i32.const 4)) (i32.const 0x0083))
    (call $gs32 (i32.add (local.get $arg0) (i32.const 8)) (i32.const 0))
    (call $gs32 (i32.add (local.get $arg0) (i32.const 12))
      (i32.add (i32.sub (global.get $image_base) (global.get $GUEST_BASE)) (local.get $nc_rect)))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))) (return)))))
    (if (i32.and (call $nc_flags_bits_pending (i32.const 1))
      (i32.ne (call $shared_post_queue_matches (i32.const 0) (i32.const 0x0085)
        (i32.const 0) (local.get $arg2) (local.get $arg3)) (i32.const 0)))
    (then
    (local.set $tmp (call $nc_flags_scan (i32.const 1)))
    (if (local.get $tmp)
    (then
    (if (i32.and (local.get $arg4) (i32.const 1))
      (then (call $nc_flags_clear (local.get $tmp) (i32.const 1))))
    (call $gs32 (local.get $arg0) (local.get $tmp))
    (call $gs32 (i32.add (local.get $arg0) (i32.const 4)) (i32.const 0x0085))
    (call $gs32 (i32.add (local.get $arg0) (i32.const 8)) (i32.const 1))
    (call $gs32 (i32.add (local.get $arg0) (i32.const 12)) (i32.const 0))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))) (return)))))
    ;; Pending background erase belongs to the paint lifecycle, not the
    ;; posted queue. Only explicit PostMessage(WM_ERASEBKGND) is retrieved
    ;; as MSG; polling must not consume an unhandled erase request.
    ;;
    ;; WM_PAINT if pending (lowest priority). Selection and child propagation
    ;; live in WAT; the host only schedules repaint work.
    ;; Native controls service paint internally before USER exposes queued
    ;; messages. Do this for PM_NOREMOVE too: otherwise PeekMessage can report
    ;; a native-control WM_PAINT that the following GetMessage retires
    ;; internally and then blocks, violating the observable peek/get contract.
    ;; A filtered peek must leave paint pending. SMAC polls only WM_USER+1
    ;; throughout terrain generation; returning WM_PAINT from that query makes
    ;; it repaint the transition frame thousands of times instead of building
    ;; the map.
    (if (i32.or
          (i32.and (i32.eqz (local.get $arg2)) (i32.eqz (local.get $arg3)))
          (i32.and (i32.le_u (local.get $arg2) (i32.const 0x000F))
                   (i32.ge_u (local.get $arg3) (i32.const 0x000F))))
    (then
    (drop (call $paint_drain_native_control_paints))
    (local.set $tmp (call $paint_select_next_dirty))
    (if (local.get $tmp)
    (then
    (if (i32.and (local.get $arg4) (i32.const 1))
      (then
        (call $paint_flag_clear_hwnd (local.get $tmp))
        (if (i32.eq (local.get $tmp) (global.get $main_hwnd))
          (then (global.set $paint_pending (i32.const 0))))
        (drop (call $paint_seed_child_paints (local.get $tmp)))
        ;; Pre-validate only what GetMessageA pre-validates: a WAT-owned control
        ;; the app has not subclassed, which paints through host_gdi_* without
        ;; ever calling BeginPaint and so would never retire its own update
        ;; rect. Validating every non-main window here handed the app an empty
        ;; update region inside its own WM_PAINT: Diablo's Storm layer asks
        ;; GetUpdateRgn for the rectangles to copy out of its back buffer, got
        ;; ERROR every time, and copied nothing -- a black screen behind a live
        ;; main menu.
        (if (i32.and
              (i32.and
                (i32.ne (local.get $tmp) (global.get $main_hwnd))
                (i32.ne (call $ctrl_table_get_class (local.get $tmp)) (i32.const 0)))
              (i32.eqz (call $ctrl_is_subclassed (local.get $tmp))))
          (then
            (drop (call $update_validate_rect (local.get $tmp)
                    (i32.const 0) (i32.const 0)
                    (i32.const 32767) (i32.const 32767)))))))
    (call $gs32 (local.get $arg0) (local.get $tmp))
    (call $gs32 (i32.add (local.get $arg0) (i32.const 4)) (i32.const 0x000F))
    (call $gs32 (i32.add (local.get $arg0) (i32.const 8)) (i32.const 0))
    (call $gs32 (i32.add (local.get $arg0) (i32.const 12)) (i32.const 0))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))) (return)))))
    ;; No paint — deliver WM_TIMER if any timer is due
    ;; PM_REMOVE retrieves directly; PM_NOREMOVE generates one retained queued MSG.
    ;; The range test gates the scan (nested if, not i32.and): WAT i32.and
    ;; evaluates both operands, so $timer_check_due used to run -- and with
    ;; PM_REMOVE reset a due timer's last_tick and retire a one-shot
    ;; multimedia timer -- on a peek whose filter excluded WM_TIMER, while the
    ;; caller was told there was no message. That swallowed the timer.
    (if (i32.or
          (i32.and (i32.eqz (local.get $arg2)) (i32.eqz (local.get $arg3)))
          (i32.or
            (i32.and (i32.le_u (local.get $arg2) (i32.const 0x0113))
                     (i32.ge_u (local.get $arg3) (i32.const 0x0113)))
            (i32.and (i32.le_u (local.get $arg2) (i32.const 0x7FF0))
                     (i32.ge_u (local.get $arg3) (i32.const 0x7FF0)))))
      (then
        (if (call $timer_check_due_filtered (local.get $arg0)
              (select (i32.const 1) (i32.const 2)
                (i32.and (local.get $arg4) (i32.const 1)))
              (local.get $arg1) (local.get $arg2) (local.get $arg3))
          (then
            (i32.store offset=0 (global.get $reg_base) (i32.const 1))
            (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))) (return)))))
    ;; Nothing to deliver. Undo the activity mark $win32_dispatch made for
    ;; PeekMessage: only this proven-empty path is neutral to the clock-spin
    ;; detector. Every successful Peek remains observable work and breaks it.
    ;; A filtered empty query acknowledges only eligible windows and mouse
    ;; ranges; the host must not treat it as exhaustion of the whole thread.
    (if (i32.eqz (global.get $input_poll_quiet))
      (then (call $host_input_pump_idle (global.get $current_thread_id)
        (local.get $arg1) (local.get $arg2) (local.get $arg3))))
    ;; The block mark is the clock detector's "this loop is pumping an empty
    ;; queue" evidence for its polling-loop widening ($spin_poll_work_max).
    (if (local.get $spin_activity_marked)
      (then
        (global.set $spin_nonpoll_seq
          (i32.sub (global.get $spin_nonpoll_seq) (i32.const 1)))
        (global.set $spin_work_seq
          (i32.sub (global.get $spin_work_seq) (i32.const 1)))
        (global.set $spin_empty_peek_blk (call $blocks_now))
        (global.set $spin_empty_peek_seen (i32.const 1))))
    ;; If this is the Kth empty peek in a row from the same
    ;; call site with NO other Win32 call in between, the guest is not pumping,
    ;; it is spinning — tetrinet, GTA2, Total Annihilation and the Heroes II
    ;; title screen all sit here. Park until input arrives or a timer comes due
    ;; instead of returning zero and being asked again immediately. The park is
    ;; taken before the frame is popped, so the same call re-runs on wake.
    ;; The dispatch-adjacency test is what keeps a real game loop out: it
    ;; renders between two empty peeks, and rendering is API calls.
    (if (call $peek_spin_step)
      (then (call $peek_spin_arm) (return)))
    (local.set $tmp (call $gl32 (i32.load offset=16 (global.get $reg_base))))
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))  ;; no message
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))  ;; stdcall, 5 args
    (global.set $eip (local.get $tmp))
    ;; PeekMessage is nonblocking. Ordinary pumps must be allowed to return to
    ;; their caller inside the current slice: SMAC polls while generating each
    ;; terrain fragment, and making every empty poll a host boundary turns a
    ;; seconds-long Quick Start into tens of thousands of batches. A true idle
    ;; loop still parks above after K adjacent calls from the same call site.
    (return)
  )

  ;; 75: DispatchMessageA
  (func $handle_DispatchMessageA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $tmp i32) (local $wndproc i32) (local $ctrl_class i32)
    (if (global.get $user_observe_budget)
      (then
        (global.set $user_observe_dispatch_sequence (call $user_observe_begin (i32.const 3)
          (local.get $arg0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0)))
        (global.set $user_observe_dispatch_hwnd (call $gl32 (local.get $arg0)))
        (global.set $user_observe_dispatch_msg (call $gl32 (i32.add (local.get $arg0) (i32.const 4))))))
    ;; ShowWindowAsync's queue record is a USER operation, not an application
    ;; message.  Run it on the owner thread at dispatch time and do not expose
    ;; the private id to the target WndProc.  Rebase DispatchMessage's two-word
    ;; frame into the three-word frame ShowWindow owns.  This also preserves
    ;; ShowWindow's first-activation continuation: if it enters a guest WndProc,
    ;; that chain returns directly to DispatchMessage's original caller.
    (if (i32.and
          (i32.eq (call $gl32 (i32.add (local.get $arg0) (i32.const 4)))
                  (i32.const 0x7FEF))
          (i32.eq (call $gl32 (i32.add (local.get $arg0) (i32.const 12)))
                  (i32.const 0x53485741)))
      (then
        (local.set $tmp (call $gl32 (i32.load offset=16 (global.get $reg_base))))
        (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
        (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $tmp))
        (if (call $show_window_core
          (call $gl32 (local.get $arg0))
          (call $gl32 (i32.add (local.get $arg0) (i32.const 8)))
          (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 2) (i32.const 0))
          (then (i32.store offset=16 (global.get $reg_base)
            (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))))
        ;; DispatchMessage returns an LRESULT, not ShowWindow's BOOL.
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (return)))
    ;; WM_NULL is still a window message: its recipient owns the result.
    ;; Only a NULL HWND makes an ordinary message a thread message (below,
    ;; after the callback-bearing timer exceptions). wp/lp remain opaque.
    ;; MM_TIMER (0x7FF0): multimedia timer callback — TimeProc(uTimerID, uMsg=0, dwUser, 0, 0)
    (if (i32.and
          (i32.eq (call $gl32 (i32.add (local.get $arg0) (i32.const 4))) (i32.const 0x7FF0))
          (i32.ne (call $gl32 (i32.add (local.get $arg0) (i32.const 12))) (i32.const 0)))
    (then
    (call $mm_callback_begin
      (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 32)) (i32.const 2))
    (local.set $tmp (call $gl32 (i32.load offset=16 (global.get $reg_base))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
    ;; A real multimedia timer calls from a system-owned thread. Our
    ;; cooperative backend borrows this WASM context, so preserve the
    ;; interrupted DispatchMessage return frame and mark the entire callback.
    ;; Miles suspends the duplicated application-thread handle while mixing;
    ;; the host must still schedule this borrowed context until it resumes that
    ;; handle and reaches CACA000A.
    (global.set $eip (local.get $tmp))
    (global.set $mm_timer_resume_yield (i32.const 0))
    (global.set $mm_timer_in_cb (i32.const 1))
    (call $save_caller_regs)
    ;; Push 5 args right-to-left: dw2, dw1, dwUser, uMsg, uTimerID
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.const 0))                 ;; dw2
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.const 0))                 ;; dw1
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    ;; dwUser rides in the MSG's unused hwnd field. Looking it up by timer id
    ;; would fail for a one-shot, whose slot is already retired by the time the
    ;; application pumps the message.
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (call $gl32 (local.get $arg0)))  ;; dwUser
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.const 0))                 ;; uMsg (always 0)
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (call $gl32 (i32.add (local.get $arg0) (i32.const 8)))) ;; uTimerID
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (global.get $mm_timer_ret_thunk)) ;; return address
    (global.set $eip (call $gl32 (i32.add (local.get $arg0) (i32.const 12)))) ;; callback addr
    (call $callback_feed_emit (i32.const 2))
    (global.set $steps (i32.const 0))
    (return)))
    ;; WM_TIMER with callback (lParam != 0): call callback(hwnd, WM_TIMER, timerID, tickcount)
    (if (i32.and (i32.eq (call $gl32 (i32.add (local.get $arg0) (i32.const 4))) (i32.const 0x0113))
    (i32.ne (call $gl32 (i32.add (local.get $arg0) (i32.const 12))) (i32.const 0)))
    (then
    (local.set $tmp (call $gl32 (i32.load offset=16 (global.get $reg_base))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
    ;; Push callback args: GetTickCount, timerID, WM_TIMER, hwnd
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (global.get $tick_count)) ;; dwTime
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (call $gl32 (i32.add (local.get $arg0) (i32.const 8)))) ;; timerID
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.const 0x0113)) ;; WM_TIMER
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (call $gl32 (local.get $arg0))) ;; hwnd
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $tmp))
    (global.set $eip (call $gl32 (i32.add (local.get $arg0) (i32.const 12)))) ;; callback addr
    (global.set $steps (i32.const 0))
    (return)))
    ;; Ordinary thread messages have no window proc. TIMERPROC and the
    ;; MM_TIMER callback above also support hwnd == NULL and dispatch first.
    (if (i32.eqz (call $gl32 (local.get $arg0)))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
        (return)))
    ;; Registered tabs likewise keep their guest wndproc for layout and normal
    ;; messages, but WAT mirrors input/state and owns their shared-surface paint.
    (if (call $tab_native_is (call $gl32 (local.get $arg0)))
      (then
        (call $tab_native_note_message
          (call $gl32 (local.get $arg0))
          (call $gl32 (i32.add (local.get $arg0) (i32.const 4)))
          (call $gl32 (i32.add (local.get $arg0) (i32.const 8)))
          (call $gl32 (i32.add (local.get $arg0) (i32.const 12))))
        (if (i32.eq (call $gl32 (i32.add (local.get $arg0) (i32.const 4))) (i32.const 0x000F))
          (then
            (call $update_clear_hwnd (call $gl32 (local.get $arg0)))
            (call $paint_flag_clear_hwnd (call $gl32 (local.get $arg0)))
            (i32.store offset=0 (global.get $reg_base) (call $tab_native_paint (call $gl32 (local.get $arg0))))
            (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
            (return)))))
    ;; Registered status bars keep their guest wndproc for layout and normal
    ;; messages, but paint through WAT so their shared parent surface cannot
    ;; expose stale view/scrollbar pixels.
    (if (i32.and
          (call $statusbar_native_is (call $gl32 (local.get $arg0)))
          (i32.eq (call $gl32 (i32.add (local.get $arg0) (i32.const 4))) (i32.const 0x0014)))
      (then
        ;; COMCTL32's queued erase is delivered after the eager exposure pass.
        ;; If its incomplete guest painter is allowed to own that message it
        ;; leaves a flat gray bar, then GetMessage sleeps with no paint left to
        ;; restore the retained caption. The WAT mirror fills the whole face,
        ;; so finish the erase with that authoritative paint atomically.
        (call $nc_flags_clear (call $gl32 (local.get $arg0)) (i32.const 2))
        (call $update_clear_hwnd (call $gl32 (local.get $arg0)))
        (call $paint_flag_clear_hwnd (call $gl32 (local.get $arg0)))
        (drop (call $statusbar_wndproc
          (call $gl32 (local.get $arg0)) (i32.const 0x000F)
          (i32.const 0) (i32.const 0)))
        (i32.store offset=0 (global.get $reg_base) (i32.const 1))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
        (return)))
    (if (i32.and
          (call $statusbar_native_is (call $gl32 (local.get $arg0)))
          (i32.eq (call $gl32 (i32.add (local.get $arg0) (i32.const 4))) (i32.const 0x000F)))
      (then
        (call $update_clear_hwnd (call $gl32 (local.get $arg0)))
        (call $paint_flag_clear_hwnd (call $gl32 (local.get $arg0)))
        (i32.store offset=0 (global.get $reg_base) (call $statusbar_wndproc
          (call $gl32 (local.get $arg0))
          (call $gl32 (i32.add (local.get $arg0) (i32.const 4)))
          (call $gl32 (i32.add (local.get $arg0) (i32.const 8)))
          (call $gl32 (i32.add (local.get $arg0) (i32.const 12)))))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
        (return)))
    ;; Paint for WAT-owned controls is rendered by our native control path.
    ;; Match SendMessageA here: GetMessageA synthesizes WM_PAINT MSGs, and
    ;; DispatchMessageA must not route those controls into an app fallback
    ;; proc that never validates the WAT update state.
    (local.set $ctrl_class (call $ctrl_table_get_class (call $gl32 (local.get $arg0))))
    (if (i32.and
          (i32.and (i32.ne (local.get $ctrl_class) (i32.const 0))
                   (i32.eq (call $gl32 (i32.add (local.get $arg0) (i32.const 4))) (i32.const 0x000F)))
          ;; unless the app owns the proc -- see $ctrl_is_subclassed
          (i32.eqz (call $ctrl_is_subclassed (call $gl32 (local.get $arg0)))))
      (then
        ;; The native procedure owns validation, including descendant damage
        ;; propagation before the target's update region is consumed.
        (i32.store offset=0 (global.get $reg_base) (call $control_wndproc_dispatch
          (call $gl32 (local.get $arg0))
          (call $gl32 (i32.add (local.get $arg0) (i32.const 4)))
          (call $gl32 (i32.add (local.get $arg0) (i32.const 8)))
          (call $gl32 (i32.add (local.get $arg0) (i32.const 12)))))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
        (return)))
    ;; Look up wndproc from window table
    (local.set $wndproc (call $wnd_table_get (call $gl32 (local.get $arg0))))
    ;; Dialog windows normally route through USER's DefDlgProc wrapper. Posted
    ;; application-defined messages and non-standard WM_COMMAND ids can run
    ;; arbitrary native modal work inside the DLGPROC, though, so they must
    ;; enter the proc on the main interpreter context just like an ordinary
    ;; x86 WndProc. The synchronous wrapper uses a bounded recursive run and
    ;; cannot preserve a still-live nested modal stack when that bound expires.
    ;; DefDlgProc has no default processing for messages >= WM_USER. Every
    ;; queued WM_COMMAND also enters the retained proc directly: IDOK and
    ;; IDCANCEL are frequently wizard navigation that opens another modal
    ;; page, and this is already the app's ordinary x86 dispatch stack rather
    ;; than a recursive WAT call. Synchronous SendMessage still routes through
    ;; DefDlgProc and preserves its unhandled modal fallback. Half-Life
    ;; Uplink's New Game (1016) and Easy (26), plus Jardinains' IDOK-based
    ;; Next/Install pages, all enter nested native work here.
    ;; WM_MOUSEMOVE and the left-button trio (0x200-0x203) take the same route:
    ;; DefWindowProc does nothing with a client-area move or left click, so no
    ;; default processing is lost, and a dialog that draws its own bitmap
    ;; buttons opens its modals from WM_LBUTTONDOWN (Morrowind's launcher
    ;; runs DialogBoxIndirectParam for Options there; the bounded wrapper
    ;; abandoned the modal after 64 rounds and OK could never return).
    (if (i32.eq (local.get $wndproc) (global.get $WNDPROC_DIALOG))
      (then
        (if (i32.or
              (i32.or
                (i32.ge_u
                  (call $gl32 (i32.add (local.get $arg0) (i32.const 4)))
                  (i32.const 0x0400))
                (i32.eq
                  (call $gl32 (i32.add (local.get $arg0) (i32.const 4)))
                  (i32.const 0x0111)))
              (i32.le_u
                (i32.sub (call $gl32 (i32.add (local.get $arg0) (i32.const 4)))
                         (i32.const 0x0200))
                (i32.const 3)))
          (then
            (local.set $wndproc
              (call $dialog_proc_get (call $gl32 (local.get $arg0)))))
          (else
            (i32.store offset=0 (global.get $reg_base) (call $dialog_default_proc
              (call $gl32 (local.get $arg0))
              (call $gl32 (i32.add (local.get $arg0) (i32.const 4)))
              (call $gl32 (i32.add (local.get $arg0) (i32.const 8)))
              (call $gl32 (i32.add (local.get $arg0) (i32.const 12)))))
            (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
            (return)))))
    ;; WAT-native WndProc dispatch (e.g. help window): wndproc >= 0xFFFF0000
    (if (i32.ge_u (local.get $wndproc) (i32.const 0xFFFF0000))
      (then
        (i32.store offset=0 (global.get $reg_base) (call $wat_wndproc_dispatch
          (call $gl32 (local.get $arg0))
          (call $gl32 (i32.add (local.get $arg0) (i32.const 4)))
          (call $gl32 (i32.add (local.get $arg0) (i32.const 8)))
          (call $gl32 (i32.add (local.get $arg0) (i32.const 12)))))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
        (return)))
    ;; Built-in control wndproc. A message that reaches DispatchMessage for a
    ;; WAT-native control is that control's own message and has to run its
    ;; proc, exactly as $handle_CallWindowProcA does when an app chains here:
    ;; anything posted to a control (WM_KILLFOCUS from SetFocus, for one) was
    ;; otherwise swallowed as DefWindowProc, so a combo's edit child never
    ;; learned it had lost the focus and the combo never relayed
    ;; CBN_KILLFOCUS. WM_PAINT is handled by the branch above.
    (if (i32.eq (local.get $wndproc) (global.get $WNDPROC_BUILTIN))
      (then
        (if (i32.ne (local.get $ctrl_class) (i32.const 0))
          (then
            (call $ctrl_dispatch_with_tail
              (call $gl32 (local.get $arg0))
              (call $gl32 (i32.add (local.get $arg0) (i32.const 4)))
              (call $gl32 (i32.add (local.get $arg0) (i32.const 8)))
              (call $gl32 (i32.add (local.get $arg0) (i32.const 12)))
              (i32.const 8))
            (return)))
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
        (return)))
    ;; x86 WndProc dispatch: use window table result, or fall back to globals
    ;; ONLY for the main hwnd. A 0 lookup for any other hwnd means the
    ;; window was destroyed (or was never registered) — falling back to
    ;; $wndproc_addr would route a child's message to the main wndproc,
    ;; e.g. Find dialog Cancel (id=2) leaking into Notepad's IDM_SAVEAS
    ;; handler after the dialog tore itself down on the first dispatch.
    (if (i32.eqz (local.get $wndproc))
      (then
        (if (i32.eq (call $gl32 (local.get $arg0)) (global.get $main_hwnd))
          (then (local.set $wndproc (global.get $wndproc_addr))))))
    ;; If no WndProc or null MSG ptr, return 0
    (if (i32.or (i32.eqz (local.get $wndproc)) (i32.eqz (local.get $arg0)))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
        (return)))
    ;; Save the caller's return address before we modify the stack
    (local.set $tmp (call $gl32 (i32.load offset=16 (global.get $reg_base))))
    ;; Pop DispatchMessageA's own frame (ret + MSG* = 8 bytes)
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
    ;; Now push WndProc args: lParam, wParam, msg, hwnd (right to left)
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (call $gl32 (i32.add (local.get $arg0) (i32.const 12)))) ;; lParam
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (call $gl32 (i32.add (local.get $arg0) (i32.const 8))))  ;; wParam
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (call $gl32 (i32.add (local.get $arg0) (i32.const 4))))  ;; msg
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (call $gl32 (local.get $arg0)))                          ;; hwnd
    ;; Push return address — when WndProc returns, go back to DispatchMessage's caller
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $tmp))
    (call $nsm_enter (local.get $arg0) (call $gl32 (local.get $arg0))
      (call $gl32 (i32.add (local.get $arg0) (i32.const 4)))
      (call $gl32 (i32.add (local.get $arg0) (i32.const 8)))
      (call $gl32 (i32.add (local.get $arg0) (i32.const 12)))
      (local.get $tmp) (i32.load offset=16 (global.get $reg_base)) (i32.const 3))
    ;; Jump to WndProc
    (global.set $eip (local.get $wndproc))
    (global.set $steps (i32.const 0))
  )

  ;; Accelerator repository record (16 bytes):
  ;;   +0 data guest pointer (zero means free)
  ;;   +4 entry count (canonical entries use the 8-byte resource layout)
  ;;   +8 flags (bit 0 = owned data, bit 1 = copied module resource)
  ;;  +12 LoadAccelerators reference count
  ;; The table is in shared linear memory, unlike mutable WAT globals, so a
  ;; HACCEL created on one guest thread remains valid on another.
  (func $accel_table_record_locked (param $handle i32) (result i32)
    (local $index i32) (local $record i32)
    (if (i32.or
          (i32.lt_u (local.get $handle) (global.get $ACCEL_TABLE_HANDLE_BASE))
          (i32.ge_u (local.get $handle)
            (i32.add (global.get $ACCEL_TABLE_HANDLE_BASE)
              (global.get $ACCEL_TABLE_COUNT))))
      (then (return (i32.const 0))))
    (local.set $index
      (i32.sub (local.get $handle) (global.get $ACCEL_TABLE_HANDLE_BASE)))
    (local.set $record (i32.add (global.get $ACCEL_TABLES)
      (i32.mul (local.get $index) (global.get $ACCEL_TABLE_STRIDE))))
    (if (i32.eqz (i32.load (local.get $record)))
      (then (return (i32.const 0))))
    (local.get $record))

  (func $accel_table_alloc_locked
    (param $data_guest i32) (param $count i32) (param $flags i32) (result i32)
    (local $index i32) (local $record i32)
    (block $full (loop $scan
      (br_if $full (i32.ge_u (local.get $index) (global.get $ACCEL_TABLE_COUNT)))
      (local.set $record (i32.add (global.get $ACCEL_TABLES)
        (i32.mul (local.get $index) (global.get $ACCEL_TABLE_STRIDE))))
      (if (i32.eqz (i32.load (local.get $record)))
        (then
          ;; Publish the data pointer last. Readers also take LOCK_WND, but this
          ;; ordering keeps a debugger or future lock-free census from seeing a
          ;; live handle with half of its metadata absent.
          (i32.store offset=4 (local.get $record) (local.get $count))
          (i32.store offset=8 (local.get $record) (local.get $flags))
          (i32.store offset=12 (local.get $record) (i32.const 1))
          (i32.store (local.get $record) (local.get $data_guest))
          (return (i32.add (global.get $ACCEL_TABLE_HANDLE_BASE)
            (local.get $index)))))
      (local.set $index (i32.add (local.get $index) (i32.const 1)))
      (br $scan)))
    (i32.const 0))

  ;; Adopt a heap-backed canonical table assembled by another compatibility
  ;; layer. Ownership transfers only when a repository slot is available.
  (func $accel_table_adopt_owned
    (param $data_guest i32) (param $count i32) (result i32)
    (local $handle i32)
    (if (i32.or
          (i32.eqz (local.get $data_guest))
          (i32.or (i32.le_s (local.get $count) (i32.const 0))
                  (i32.gt_s (local.get $count) (i32.const 32767))))
      (then (return (i32.const 0))))
    (call $lock_wnd_acquire)
    (local.set $handle (call $accel_table_alloc_locked
      (local.get $data_guest) (local.get $count) (i32.const 1)))
    (call $lock_wnd_release)
    (local.get $handle))

  ;; Register one PE RT_ACCELERATOR payload. Repeated loads of the same
  ;; resource return the same handle and increase the count Destroy observes.
  (func $accel_table_load (param $data_wa i32) (param $count i32) (result i32)
    (call $accel_table_load_owned (local.get $data_wa) (local.get $count) (i32.const 0)))
  (func $accel_table_load_owned (param $data_wa i32) (param $count i32) (param $module i32) (result i32)
    (local $data_guest i32) (local $index i32) (local $record i32)
    (local $handle i32) (local $copy i32) (local $generation i32) (local $module_index i32)
    (if (i32.or
          (i32.eqz (local.get $data_wa))
          (i32.or (i32.le_s (local.get $count) (i32.const 0))
                  (i32.gt_s (local.get $count) (i32.const 32767))))
      (then (return (i32.const 0))))
    (local.set $data_guest (local.get $data_wa)) ;; identity only, valid for sparse images too
    (call $dll_load_lock_begin)
    (local.set $module_index (call $dll_index_from_module (local.get $module)))
    (if (i32.ge_s (local.get $module_index) (i32.const 0))
      (then (local.set $generation (i32.load offset=4 (call $dll_lifecycle_row (local.get $module_index))))))
    (call $lock_release (global.get $DLL_LOAD_LOCK))
    ;; HACCEL outlives this API and DLL image. Prefix the private copy with
    ;; its source identity, including generation, for repeated-load reuse.
    (local.set $copy (call $heap_alloc (i32.add (i32.shl (local.get $count) (i32.const 3)) (i32.const 16))))
    (if (i32.eqz (local.get $copy)) (then (return (i32.const 0))))
    (call $gs32 (local.get $copy) (local.get $data_guest))
    (call $gs32 (i32.add (local.get $copy) (i32.const 4)) (local.get $generation))
    (call $gs32 (i32.add (local.get $copy) (i32.const 8)) (local.get $module_index))
    (call $memcpy (call $g2w (i32.add (local.get $copy) (i32.const 16)))
      (local.get $data_wa) (i32.shl (local.get $count) (i32.const 3)))
    (call $lock_wnd_acquire)
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $index) (global.get $ACCEL_TABLE_COUNT)))
      (local.set $record (i32.add (global.get $ACCEL_TABLES)
        (i32.mul (local.get $index) (global.get $ACCEL_TABLE_STRIDE))))
      (if (i32.and (i32.ne (i32.load (local.get $record)) (i32.const 0))
            (i32.ne (i32.and (i32.load offset=8 (local.get $record)) (i32.const 2)) (i32.const 0)))
      (then
      (if (i32.and
            (i32.eq (call $gl32 (i32.sub (i32.load (local.get $record)) (i32.const 16))) (local.get $data_guest))
            (i32.and
              (i32.eq (call $gl32 (i32.sub (i32.load (local.get $record)) (i32.const 12))) (local.get $generation))
              (i32.eq (call $gl32 (i32.sub (i32.load (local.get $record)) (i32.const 8))) (local.get $module_index))))
        (then
          (i32.store offset=12 (local.get $record)
            (i32.add (i32.load offset=12 (local.get $record)) (i32.const 1)))
          (local.set $handle (i32.add (global.get $ACCEL_TABLE_HANDLE_BASE)
            (local.get $index)))
          (br $done)))))
      (local.set $index (i32.add (local.get $index) (i32.const 1)))
      (br $scan)))
    (if (i32.eqz (local.get $handle))
      (then
        (local.set $handle (call $accel_table_alloc_locked
          (i32.add (local.get $copy) (i32.const 16)) (local.get $count) (i32.const 3)))
        (if (local.get $handle) (then (local.set $copy (i32.const 0))))))
    (call $lock_wnd_release)
    (if (local.get $copy) (then (call $heap_free (local.get $copy))))
    (local.get $handle))

  ;; CreateAcceleratorTable's six-byte ACCEL input is widened into the same
  ;; eight-byte layout used by PE resources, while retaining the guest pointer
  ;; so DestroyAcceleratorTable can return it to the heap.
  (func $accel_table_create (param $source_guest i32) (param $count i32) (result i32)
    (local $source_wa i32) (local $data_guest i32) (local $data_wa i32)
    (local $index i32) (local $source i32) (local $dest i32) (local $handle i32)
    (if (i32.or
          (i32.eqz (local.get $source_guest))
          (i32.or (i32.lt_s (local.get $count) (i32.const 1))
                  (i32.gt_s (local.get $count) (i32.const 32767))))
      (then (return (i32.const 0))))
    (local.set $data_guest
      (call $heap_alloc (i32.mul (local.get $count) (i32.const 8))))
    (if (i32.eqz (local.get $data_guest)) (then (return (i32.const 0))))
    (local.set $source_wa (call $g2w (local.get $source_guest)))
    (local.set $data_wa (call $g2w (local.get $data_guest)))
    (block $done (loop $copy
      (br_if $done (i32.ge_u (local.get $index) (local.get $count)))
      (local.set $source (i32.add (local.get $source_wa)
        (i32.mul (local.get $index) (i32.const 6))))
      (local.set $dest (i32.add (local.get $data_wa)
        (i32.shl (local.get $index) (i32.const 3))))
      (i32.store16 (local.get $dest) (i32.load8_u (local.get $source)))
      (i32.store16 offset=2 (local.get $dest)
        (i32.load16_u offset=2 (local.get $source)))
      (i32.store16 offset=4 (local.get $dest)
        (i32.load16_u offset=4 (local.get $source)))
      (i32.store16 offset=6 (local.get $dest) (i32.const 0))
      (local.set $index (i32.add (local.get $index) (i32.const 1)))
      (br $copy)))
    (call $lock_wnd_acquire)
    (local.set $handle (call $accel_table_alloc_locked
      (local.get $data_guest) (local.get $count) (i32.const 1)))
    (call $lock_wnd_release)
    (if (i32.eqz (local.get $handle))
      (then (call $heap_free (local.get $data_guest))))
    (local.get $handle))

  (func $accel_table_destroy (param $handle i32) (result i32)
    (local $record i32) (local $data_to_free i32) (local $refs i32)
    (local $result i32)
    (call $lock_wnd_acquire)
    (local.set $record (call $accel_table_record_locked (local.get $handle)))
    (if (local.get $record)
      (then
        (local.set $refs (i32.load offset=12 (local.get $record)))
        (if (i32.and
              (i32.ne (i32.and (i32.load offset=8 (local.get $record)) (i32.const 2)) (i32.const 0))
              (i32.gt_u (local.get $refs) (i32.const 1)))
          (then
            (i32.store offset=12 (local.get $record)
              (i32.sub (local.get $refs) (i32.const 1))))
          (else
            (if (i32.and (i32.load offset=8 (local.get $record)) (i32.const 1))
              (then (local.set $data_to_free (i32.load (local.get $record)))))
            (if (i32.and (i32.load offset=8 (local.get $record)) (i32.const 2))
              (then (local.set $data_to_free (i32.sub (local.get $data_to_free) (i32.const 16)))))
            (i32.store (local.get $record) (i32.const 0))
            (i32.store offset=4 (local.get $record) (i32.const 0))
            (i32.store offset=8 (local.get $record) (i32.const 0))
            (i32.store offset=12 (local.get $record) (i32.const 0))
            (local.set $result (i32.const 1))))))
    (call $lock_wnd_release)
    (if (local.get $data_to_free)
      (then (call $heap_free (local.get $data_to_free))))
    (local.get $result))

  ;; Copy/query the six-byte public ACCEL representation. The repository keeps
  ;; an eight-byte form only because resource tables use that stride.
  (func $accel_table_copy
    (param $handle i32) (param $dest_guest i32) (param $capacity i32) (result i32)
    (local $record i32) (local $data i32) (local $count i32) (local $copy_count i32)
    (local $dest i32) (local $index i32) (local $source i32) (local $out i32)
    (call $lock_wnd_acquire)
    (local.set $record (call $accel_table_record_locked (local.get $handle)))
    (if (local.get $record)
      (then
        (local.set $data (call $g2w (i32.load (local.get $record))))
        (local.set $count (i32.load offset=4 (local.get $record)))))
    (if (i32.eqz (local.get $data))
      (then
        (call $lock_wnd_release)
        (return (i32.const 0))))
    (if (i32.eqz (local.get $dest_guest))
      (then
        (call $lock_wnd_release)
        (return (local.get $count))))
    (if (i32.le_s (local.get $capacity) (i32.const 0))
      (then
        (call $lock_wnd_release)
        (return (i32.const 0))))
    (local.set $copy_count (select (local.get $capacity) (local.get $count)
      (i32.lt_u (local.get $capacity) (local.get $count))))
    (local.set $dest (call $g2w (local.get $dest_guest)))
    (block $done (loop $copy
      (br_if $done (i32.ge_u (local.get $index) (local.get $copy_count)))
      (local.set $source (i32.add (local.get $data)
        (i32.shl (local.get $index) (i32.const 3))))
      (local.set $out (i32.add (local.get $dest)
        (i32.mul (local.get $index) (i32.const 6))))
      (i32.store8 (local.get $out) (i32.load8_u (local.get $source)))
      (i32.store8 offset=1 (local.get $out) (i32.const 0))
      (i32.store16 offset=2 (local.get $out)
        (i32.load16_u offset=2 (local.get $source)))
      (i32.store16 offset=4 (local.get $out)
        (i32.load16_u offset=4 (local.get $source)))
      (local.set $index (i32.add (local.get $index) (i32.const 1)))
      (br $copy)))
    (call $lock_wnd_release)
    (local.get $copy_count))

  ;; Return bit 16 as a match marker and the command in the low word. Keeping
  ;; matching separate from delivery makes it impossible to hold LOCK_WND
  ;; across a host import or a re-entrant window procedure.
  (func $accel_table_match
    (param $handle i32) (param $vkey i32)
    (param $shift i32) (param $ctrl i32) (param $alt i32) (result i32)
    (local $record i32) (local $data i32) (local $count i32) (local $index i32)
    (local $entry i32) (local $flags i32) (local $key i32) (local $cmd i32)
    (local $mapped i32) (local $match_key i32) (local $need_shift i32)
    (local $result i32)
    (call $lock_wnd_acquire)
    (local.set $record (call $accel_table_record_locked (local.get $handle)))
    (if (local.get $record)
      (then
        (local.set $data (call $g2w (i32.load (local.get $record))))
        (local.set $count (i32.load offset=4 (local.get $record)))))
    (if (local.get $data)
      (then
        (block $done (loop $scan
          (br_if $done (i32.ge_u (local.get $index) (local.get $count)))
          (local.set $entry (i32.add (local.get $data)
            (i32.shl (local.get $index) (i32.const 3))))
          (local.set $flags (i32.load8_u (local.get $entry)))
          (local.set $key (i32.load16_u offset=2 (local.get $entry)))
          (local.set $cmd (i32.load16_u offset=4 (local.get $entry)))
          (local.set $match_key (local.get $key))
          (local.set $need_shift
            (i32.ne (i32.and (local.get $flags) (i32.const 0x04)) (i32.const 0)))
          (if (i32.eqz (i32.and (local.get $flags) (i32.const 0x01)))
            (then
              ;; A control character 1..26 names Ctrl+A..Ctrl+Z. Otherwise use
              ;; the same Win98 en-US character mapping as VkKeyScanA.
              (if (i32.and
                    (i32.and (i32.ge_u (local.get $key) (i32.const 1))
                             (i32.le_u (local.get $key) (i32.const 26)))
                    (i32.ne (i32.and (local.get $flags) (i32.const 0x08)) (i32.const 0)))
                (then (local.set $mapped (i32.add (local.get $key) (i32.const 0x40))))
                (else (local.set $mapped
                  (call $vk_key_scan (i32.and (local.get $key) (i32.const 0xFF))))))
              (local.set $match_key (i32.and (local.get $mapped) (i32.const 0xFF)))
              (local.set $need_shift (i32.or (local.get $need_shift)
                (i32.ne (i32.and (local.get $mapped) (i32.const 0x0100)) (i32.const 0))))))
          (if (i32.and
                (i32.and
                  (i32.ne (local.get $mapped) (i32.const 0xFFFF))
                  (i32.eq (local.get $match_key)
                    (i32.and (local.get $vkey) (i32.const 0xFFFF))))
                (i32.and
                  (i32.eq (local.get $need_shift) (i32.ne (local.get $shift) (i32.const 0)))
                  (i32.and
                    (i32.eq
                      (i32.ne (i32.and (local.get $flags) (i32.const 0x08)) (i32.const 0))
                      (i32.ne (local.get $ctrl) (i32.const 0)))
                    (i32.eq
                      (i32.ne (i32.and (local.get $flags) (i32.const 0x10)) (i32.const 0))
                      (i32.ne (local.get $alt) (i32.const 0))))))
            (then
              (local.set $result
                (i32.or (i32.const 0x00010000) (local.get $cmd)))
              (br $done)))
          (local.set $mapped (i32.const 0))
          (local.set $index (i32.add (local.get $index) (i32.const 1)))
          (br $scan)))))
    (call $lock_wnd_release)
    (local.get $result))

  ;; CreateAcceleratorTableA(lpaccl, cEntries) → unique HACCEL.
  (func $handle_CreateAcceleratorTableA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $accel_table_create (local.get $arg0) (local.get $arg1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))))

  (func $handle_DestroyAcceleratorTable (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $accel_table_destroy (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  ;; Match WM_KEYDOWN/WM_SYSKEYDOWN and synchronously deliver the command.
  ;; Accelerator-originated commands carry notification code 1 in HIWORD.
  (func $handle_TranslateAcceleratorA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $message i32) (local $match i32) (local $cmd i32)
    (local $command_message i32)
    (local $shift i32) (local $ctrl i32) (local $alt i32)
    (local $wndproc i32) (local $owner_tid i32) (local $ret_addr i32)
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (if (i32.eqz (local.get $arg2))
      (then (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))) (return)))
    ;; MSG may belong to HEAP_SHARED; read scalars through guest authority.
    (local.set $message (call $gl32 (i32.add (local.get $arg2) (i32.const 4))))
    (if (i32.and (i32.ne (local.get $message) (i32.const 0x0100))
                 (i32.ne (local.get $message) (i32.const 0x0104)))
      (then (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))) (return)))
    (local.set $shift
      (i32.and (call $host_get_key_down_state (i32.const 0x10)) (i32.const 0x8000)))
    (local.set $ctrl
      (i32.and (call $host_get_key_down_state (i32.const 0x11)) (i32.const 0x8000)))
    ;; Alt comes from the message itself on WM_SYSKEYDOWN: lParam bit 29 is
    ;; the context code, set iff Alt was down when the key went down. The
    ;; host key state is live, not as of this message, so when Alt+L's four
    ;; events are all queued before the guest pumps, Alt already reads up
    ;; and the accelerator is missed (StarCraft's Alt+L in Chrome).
    (local.set $alt
      (if (result i32) (i32.eq (local.get $message) (i32.const 0x0104))
        (then (i32.and (i32.shr_u (call $gl32 (i32.add (local.get $arg2) (i32.const 12))) (i32.const 29)) (i32.const 1)))
        (else (i32.and (call $host_get_key_down_state (i32.const 0x12)) (i32.const 0x8000)))))
    (local.set $match (call $accel_table_match
      (local.get $arg1) (call $gl32 (i32.add (local.get $arg2) (i32.const 8)))
      (local.get $shift) (local.get $ctrl) (local.get $alt)))
    (if (local.get $match)
      (then
        (local.set $cmd (i32.and (local.get $match) (i32.const 0xFFFF)))
        (local.set $command_message
          (select (i32.const 0x0112) (i32.const 0x0111)
            (i32.eq (i32.and (local.get $cmd) (i32.const 0xF000))
                    (i32.const 0xF000))))
        ;; The 32-bit path is truly synchronous. A Win16 FAR procedure needs
        ;; the Pascal-frame message pump bridge, so preserve its established
        ;; queued handoff rather than entering it with a 32-bit stdcall frame.
        (if (i32.or (global.get $code16) (global.get $win16_in_call32))
          (then
            (drop (call $post_queue_push
              (local.get $arg0)
              (local.get $command_message)
              ;; Win16 WM_COMMAND has the command in its one WORD wParam.
              (local.get $cmd)
              (i32.const 0))))
          (else
            ;; WM_COMMAND to an x86 wndproc this thread owns is entered as a
            ;; real guest call, the way SendMessageA does it, not through
            ;; $wnd_send_message's nested loop: a nested run cannot block,
            ;; so a handler that waits on another thread gets its wait
            ;; returned early. StarCraft's F1 loads rez\helpmenu.bin through
            ;; Storm's reader thread, saw ERROR_HANDLE_EOF and died in its
            ;; fatal-error path. The typed "TACC" frame under the wndproc's
            ;; arguments makes the CACA0011 continuation return TRUE, the
            ;; accelerator's result, rather than the wndproc's LRESULT.
            (local.set $wndproc (call $wnd_table_get (local.get $arg0)))
            (local.set $owner_tid (call $wnd_get_thread (local.get $arg0)))
            (if (i32.and
                  (i32.and
                    (i32.eq (local.get $command_message) (i32.const 0x0111))
                    (i32.and
                      (i32.ne (local.get $wndproc) (i32.const 0))
                      (i32.lt_u (local.get $wndproc) (i32.const 0xFFFE0000))))
                  (i32.and
                    (i32.and
                      (i32.ne (local.get $wndproc) (global.get $WNDPROC_DIALOG))
                      (i32.ne (local.get $wndproc) (global.get $WNDPROC_BUILTIN)))
                    (i32.or
                      (i32.eqz (local.get $owner_tid))
                      (i32.eq (local.get $owner_tid) (global.get $current_thread_id)))))
              (then
                (local.set $ret_addr (call $gl32 (i32.load offset=16 (global.get $reg_base))))
                (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
                (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 28)))
                (call $gs32 (i32.load offset=16 (global.get $reg_base)) (global.get $font_enum_ret_thunk))
                (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 4)) (local.get $arg0))
                (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)) (i32.const 0x0111))
                (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))
                  (i32.or (i32.const 0x00010000) (local.get $cmd)))
                (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)) (i32.const 0))
                (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)) (i32.const 0x43434154)) ;; "TACC"
                (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)) (local.get $ret_addr))
                (global.set $eip (local.get $wndproc))
                (global.set $steps (i32.const 0))
                (return)))
            (drop (call $wnd_send_message
              (local.get $arg0)
              (local.get $command_message)
              (select (local.get $cmd)
                      (i32.or (i32.const 0x00010000) (local.get $cmd))
                      (i32.eq (local.get $command_message) (i32.const 0x0112)))
              (i32.const 0)))))
        (i32.store offset=0 (global.get $reg_base) (i32.const 1))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))))

  ;; 77: TranslateMessage(lpMsg) — browser queues printable WM_CHAR events.
  ;; Backspace has no browser character event. Native EDIT handles KEYDOWN
  ;; already; custom text fields (MCM) need its translated character here.
  (func $handle_TranslateMessage (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $msg i32)
    (local $hwnd i32)
    (if (i32.and
          (i32.eq (call $gl32 (i32.add (local.get $arg0) (i32.const 4))) (i32.const 0x0100))
          (i32.eq (call $gl32 (i32.add (local.get $arg0) (i32.const 8))) (i32.const 8)))
      (then
        (local.set $hwnd (call $gl32 (local.get $arg0)))
        (if (i32.ne (call $ctrl_table_get_class (local.get $hwnd)) (i32.const 2))
          (then
            (drop (call $post_queue_push (local.get $hwnd) (i32.const 0x0102)
              (i32.const 8) (call $gl32 (i32.add (local.get $arg0) (i32.const 12)))))))))
    (local.set $msg (call $gl32 (i32.add (local.get $arg0) (i32.const 4)))) (i32.store offset=0 (global.get $reg_base) (i32.or (i32.or (i32.eq (local.get $msg) (i32.const 0x0100)) (i32.eq (local.get $msg) (i32.const 0x0101))) (i32.or (i32.eq (local.get $msg) (i32.const 0x0104)) (i32.eq (local.get $msg) (i32.const 0x0105)))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; Native Win98 reference: only caption + client LBUTTONDOWN declines
  ;; activation here. The high word is the originating mouse message, not
  ;; its later non-client translation. Keep this shared with the far adapter.
  (func $mouse_activate_default (param $lp i32) (result i32)
    (select (i32.const 3) (i32.const 1)
      (i32.eq (local.get $lp) (i32.const 0x02010002))))

  (func $mouse_activate_parent (param $hwnd i32) (result i32)
    (if (i32.and (call $wnd_get_style (local.get $hwnd)) (i32.const 0x40000000))
      (then (return (call $wnd_get_parent (local.get $hwnd)))))
    (i32.const 0))

  (func $mouse_activate_defproc (param $hwnd i32) (param $top i32) (param $lp i32) (result i32)
    (local $parent i32) (local $answer i32)
    (local.set $parent (call $mouse_activate_parent (local.get $hwnd)))
    (if (local.get $parent)
      (then
        (local.set $answer (call $wnd_send_message (local.get $parent)
          (i32.const 0x21) (local.get $top) (local.get $lp)))
        (if (local.get $answer) (then (return (local.get $answer))))))
    (call $mouse_activate_default (local.get $lp)))

  ;; DefWindowProc's WM_PAINT is a real BeginPaint/EndPaint pair, and BeginPaint
  ;; -- not the application's paint code -- is what sends WM_ERASEBKGND. So a
  ;; window procedure that chains WM_PAINT to the default still owes its window
  ;; one erase, and applications hang real work off that message: every Plus! 98
  ;; cartoon screen saver starts its animation from it rather than from a paint
  ;; handler. CATHY.SCR's procedure passes WM_PAINT straight through, and its
  ;; WM_ERASEBKGND arm at 0x402683 is the only SetTimer call site in the binary
  ;; (SetTimer(hwnd, 0, 0x4b, NULL) -- 75 ms). Validating the update region
  ;; without sending the erase left the saver parked in GetMessage forever on a
  ;; blank screen, with no timer to ever wake it.
  (func $defwndproc_paint_erase (param $hwnd i32)
    (local $hdc i32) (local $result i32) (local $rect i32) (local $partial i32)
    (if (i32.eqz (i32.and (call $nc_flags_test (local.get $hwnd)) (i32.const 2)))
      (then (return)))
    ;; Consume the request before entering the guest, exactly as BeginPaint
    ;; does, so a nested BeginPaint in the callback cannot redispatch this one.
    (call $nc_flags_clear (local.get $hwnd) (i32.const 2))
    ;; A 16-bit window procedure cannot be entered from inside this call, so
    ;; the send below becomes a queued message that runs after we return. A
    ;; transient DC would be released before it is delivered: the procedure
    ;; would erase with a dead DC, and narrowing that DC at delivery took a
    ;; fresh Win16 handle-map slot on every WM_PAINT until the 4096-entry map
    ;; trapped (Tetravex hands each WM_PAINT to DefWindowProc; batch ~20300).
    ;; Name the window's synthetic client DC instead, as the Win16 pending-
    ;; erase path does: it is rebuilt with the erase-visible region at
    ;; delivery and its narrow handle is dropped with the window.
    (if (call $win16_is_far_proc (call $wnd_table_get (local.get $hwnd)))
      (then
        (local.set $result (call $wnd_send_message (local.get $hwnd) (i32.const 0x14)
          (i32.add (local.get $hwnd) (i32.const 0x40000)) (i32.const 0)))
        (if (i32.and (i32.eqz (local.get $result))
              (i32.ge_s (call $wnd_table_find (local.get $hwnd)) (i32.const 0)))
          (then (call $nc_flags_set (local.get $hwnd) (i32.const 2))))
        (return)))
    (local.set $hdc (call $host_alloc_window_dc (local.get $hwnd) (i32.const 0)))
    (if (local.get $hdc)
      (then (call $host_paint_begin (local.get $hwnd))))
    ;; The erase BeginPaint performs is bounded by the update region, not by
    ;; the whole client, and the callback may be a guest procedure that chains
    ;; straight back to the class brush. An unclipped window DC would let that
    ;; fill reach pixels the damage never covered, so install the same clip
    ;; $begin_paint_core does before entering.
    (if (local.get $hdc)
      (then
        (local.set $rect (call $paint_scratch_take))
        (local.set $partial (call $update_get_rect (local.get $hwnd) (local.get $rect)))
        (call $dc_apply_client_clip (local.get $hdc) (local.get $hwnd))
        (if (local.get $partial)
          (then
            (drop (call $gdi_dc_system_clip_rect
              (local.get $hdc)
              (i32.load (local.get $rect))
              (i32.load offset=4 (local.get $rect))
              (i32.load offset=8 (local.get $rect))
              (i32.load offset=12 (local.get $rect))
              (i32.const 1))))))) ;; RGN_AND
    (local.set $result (call $wnd_send_message (local.get $hwnd) (i32.const 0x14)
      (local.get $hdc) (i32.const 0)))
    (if (local.get $hdc)
      (then
        (drop (call $host_release_dc (local.get $hdc)))
        (call $host_paint_end (local.get $hwnd))))
    ;; Returning zero declines the erase; the window stays marked for one.
    (if (i32.and (i32.eqz (local.get $result))
          (i32.ge_s (call $wnd_table_find (local.get $hwnd)) (i32.const 0)))
      (then (call $nc_flags_set (local.get $hwnd) (i32.const 2)))))

  ;; 78: DefWindowProcA
  (func $handle_DefWindowProcA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $text_wa i32) (local $text_len i32)
    ;; WM_CANCELMODE releases this window's capture. Do not release capture
    ;; transferred to another window by an application callback.
    (if (i32.eq (local.get $arg1) (i32.const 0x001F))
      (then
        (if (i32.eq (call $capture_current_thread) (local.get $arg0))
          (then (drop (call $capture_replace (i32.const 0)))))
        (i32.store (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    ;; WM_NOTIFYFORMAT NF_QUERY: the Windows95 SDK specifies NFR_ANSI for
    ;; an ANSI parent. Keep native controls, Unicode windows and NF_REQUERY
    ;; on their existing paths (DefDlgProcW also reaches this handler).
    (if (i32.and
          (i32.and (i32.eq (local.get $arg1) (i32.const 0x0055))
                   (i32.eq (local.get $arg3) (i32.const 3)))
          (i32.and
            (i32.and
              (i32.and (i32.ne (local.get $arg0) (i32.const 0))
                       (i32.ge_s (call $wnd_table_find (local.get $arg0)) (i32.const 0)))
                     (i32.eqz (call $wnd_unicode_get (local.get $arg0))))
            (i32.eqz (call $ctrl_table_get_class (local.get $arg0)))))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 1))
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    ;; WM_CHARTOITEM: Microsoft WIN32.HLP topic 3734 specifies -1.
    (if (i32.eq (local.get $arg1) (i32.const 0x002F))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const -1))
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    ;; WM_VKEYTOITEM: declining custom keyboard handling asks the list box
    ;; to perform its default action (Microsoft WIN32.HLP topic 3876).
    (if (i32.eq (local.get $arg1) (i32.const 0x002E))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const -1))
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    (if (i32.eq (local.get $arg1) (i32.const 0x0046))
      (then
        (call $windowpos_defproc_minmax (local.get $arg0) (local.get $arg3))
        (i32.store (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    ;; Win98 checks the actual iconic state, not HIWORD(wParam). A direct
    ;; default call can reactivate this window through SetFocus.
    (if (i32.eq (local.get $arg1) (i32.const 6))
      (then
        (if (i32.and (i32.ne (i32.and (local.get $arg2) (i32.const 0xFFFF)) (i32.const 0))
              (i32.eqz (call $wnd_min_get (local.get $arg0))))
          (then (drop (call $focus_set_core (local.get $arg0)))))
        (i32.store (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    (if (i32.eq (local.get $arg1) (i32.const 0x0021))
      (then
        (i32.store (global.get $reg_base) (call $mouse_activate_defproc
          (local.get $arg0) (local.get $arg2) (local.get $arg3)))
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    ;; WM_WINDOWPOSCHANGED: USER derives WM_MOVE/WM_SIZE only when the
    ;; application passes this message to DefWindowProc. A wndproc that
    ;; consumes it intentionally suppresses both legacy messages.
    (if (i32.eq (local.get $arg1) (i32.const 0x0047))
      (then
        (call $windowpos_defproc_geometry (local.get $arg0) (local.get $arg3))
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    ;; USER's built-in BUTTON class has an internal default procedure. Native
    ;; comctl32 property sheets temporarily subclass their navigation buttons,
    ;; then restore a tiny DefWindowProcA thunk; treat that thunk as the class
    ;; default so mouse-up still emits BN_CLICKED/WM_COMMAND.
    (if (i32.eq (call $ctrl_table_get_class (local.get $arg0)) (i32.const 1))
      (then
        (i32.store offset=0 (global.get $reg_base) (call $control_wndproc_dispatch
          (local.get $arg0) (local.get $arg1)
          (local.get $arg2) (local.get $arg3)))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    ;; A registered status bar with no guest comctl32 behind it: MFC subclasses
    ;; it, finds no previous wndproc, and CWnd::DefWindowProc then sends the
    ;; class's own messages here. Answer them as the class would. SimCity 2000
    ;; Network Edition's CalcFixedLayout read a garbage WM_GETFONT and a
    ;; garbage SB_GETBORDERS, laid its bar out 267px tall, and sized the city
    ;; view to the 163px above it for the rest of the session.
    (if (i32.and
          (call $statusbar_native_is (local.get $arg0))
          (i32.or
            (i32.or (i32.eq (local.get $arg1) (i32.const 0x0030))
                    (i32.eq (local.get $arg1) (i32.const 0x0031)))
            (i32.or (i32.eq (local.get $arg1) (i32.const 0x0404))
                    (i32.eq (local.get $arg1) (i32.const 0x0407)))))
      (then
        (i32.store offset=0 (global.get $reg_base) (call $statusbar_wndproc
          (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    ;; WM_NCCREATE (0x81): accepting non-client creation is the documented
    ;; default. Returning zero aborts CreateWindowEx before WM_CREATE. Storm's
    ;; shareware UI registers DefDlgProcA itself as a class procedure and
    ;; depends on this result for its 640x480 front-end window.
    (if (i32.eq (local.get $arg1) (i32.const 0x0081))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 1))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    ;; WM_QUERYENDSESSION: the default permits the session to end (Microsoft
    ;; WIN32.HLP topic 3845). The query itself does not end the session.
    (if (i32.eq (local.get $arg1) (i32.const 0x0011))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 1))
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    ;; WM_QUERYOPEN (0x13): default processing permits an iconic window to be
    ;; restored. OpenIcon uses the result as a real application veto.
    (if (i32.eq (local.get $arg1) (i32.const 0x0013))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 1))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    ;; WM_SETTEXT (0x0C): DefWindowProc owns ordinary window captions. VB6
    ;; sends this directly to the visible Thunder form after assigning the
    ;; application title to its hidden ThunderRT6Main owner; ignoring it leaves
    ;; a fully working form with a blank title bar.
    (if (i32.eq (local.get $arg1) (i32.const 0x000C))
      (then
        (if (local.get $arg3)
          (then
            (local.set $text_wa (call $g2w (local.get $arg3)))
            (local.set $text_len (call $guest_strlen (local.get $arg3)))))
        (call $title_table_set
          (local.get $arg0) (local.get $text_wa) (local.get $text_len))
        (call $nc_flags_set (local.get $arg0) (i32.const 1))
        (call $defwndproc_do_ncpaint (local.get $arg0))
        (call $host_set_window_text (local.get $arg0) (local.get $text_wa))
        (i32.store offset=0 (global.get $reg_base) (i32.const 1))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    ;; Ordinary ANSI captions: capacity includes NUL; the read result and
    ;; length exclude it (Microsoft WIN32.HLP topics 3783/3784). Reuse the
    ;; GetWindowTextA copy path; native controls keep their class procedures.
    (if (i32.and (i32.eqz (call $ctrl_table_get_class (local.get $arg0)))
          (i32.or (i32.eq (local.get $arg1) (i32.const 0x000D))
                  (i32.eq (local.get $arg1) (i32.const 0x000E))))
      (then
        (i32.store offset=0 (global.get $reg_base)
          (if (result i32) (i32.eq (local.get $arg1) (i32.const 0x000D))
            (then (call $window_text_ansi
              (local.get $arg0) (local.get $arg3) (local.get $arg2)))
            (else (call $title_table_get_len (local.get $arg0)))))
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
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
      ;; Default WM_CLOSE is DestroyWindow, and DestroyWindow posts no quit:
      ;; the app's own WM_DESTROY handler does that. $wnd_destroy_recursive
      ;; delivers WM_DESTROY/WM_NCDESTROY (MFC flushes profile state and
      ;; posts its quit from there), so the main-window bookkeeping is the
      ;; same promotion DestroyWindow does -- not an unconditional marker.
      (call $destroy_main_window_lifecycle (local.get $arg0))
      (if (i32.eq (local.get $arg0) (global.get $focus_hwnd))
        (then (global.set $focus_hwnd (i32.const 0))))
      (call $wnd_destroy_recursive (local.get $arg0))
      (i32.store offset=0 (global.get $reg_base) (i32.const 0))
      (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)))
    ;; WM_ERASEBKGND (0x14): fill client area with background brush
    (if (i32.eq (local.get $arg1) (i32.const 0x0014))
    (then
    ;; Remember that the application passed erasing to DefWindowProc. Later
    ;; BeginPaint cycles must keep applying this class brush before the app
    ;; redraws; otherwise pixels from an earlier scene survive outside the new
    ;; scene. Klotski exposed this after leaving its Welcome screen: the ANSI
    ;; path forgot the ownership bit that DefWindowProcW already records, so
    ;; the old copyright strip remained under the active game board.
    (call $nc_flags_set (local.get $arg0) (i32.const 8))
    (i32.store offset=0 (global.get $reg_base)
      (call $erase_background_dc (local.get $arg0) (local.get $arg2) (call $wnd_get_bg_brush (local.get $arg0))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)))
    ;; WM_PAINT (0x0F): the default procedure performs an empty BeginPaint /
    ;; EndPaint cycle. Its visible effect is validation: runtimes such as VB6
    ;; deliberately chain windows with no paint handler here, and leaving the
    ;; update region dirty makes PeekMessage return that same WM_PAINT forever.
    (if (i32.eq (local.get $arg1) (i32.const 0x000F))
    (then
    (call $defwndproc_paint_erase (local.get $arg0))
    (call $update_clear_hwnd (local.get $arg0))
    (call $paint_flag_clear_hwnd (local.get $arg0))
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)))
    ;; WM_NCPAINT (0x85): redraw chrome.  Handler reads title/style/flags
    ;; from WAT-side tables and paints into the back-canvas.
    (if (i32.eq (local.get $arg1) (i32.const 0x0085))
    (then
    (call $defwndproc_do_ncpaint (local.get $arg0))
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)))
    ;; WM_NCCALCSIZE (0x83): default is a no-op (client rect equals window
    ;; rect minus our standard borders; see $defwndproc_do_nccalcsize).
    (if (i32.eq (local.get $arg1) (i32.const 0x0083))
    (then
    (call $defwndproc_do_nccalcsize (local.get $arg0))
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)))
    ;; WM_NCHITTEST (0x84): classify screen (x,y) against chrome.
    ;; lParam = MAKELONG(x16, y16) — sign-extend each.
    (if (i32.eq (local.get $arg1) (i32.const 0x0084))
    (then
    (i32.store offset=0 (global.get $reg_base) (call $defwndproc_do_nchittest
      (local.get $arg0)
      (i32.shr_s (i32.shl (i32.and (local.get $arg3) (i32.const 0xFFFF)) (i32.const 16)) (i32.const 16))
      (i32.shr_s (i32.shl (i32.and (i32.shr_u (local.get $arg3) (i32.const 16)) (i32.const 0xFFFF)) (i32.const 16)) (i32.const 16))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)))
    ;; WM_NCLBUTTONDOWN (0xA1): wParam=hit_code. Translate sysbutton hits
    ;; into WM_SYSCOMMAND posts so guest wndprocs can intercept via
    ;; the standard path.
    (if (i32.eq (local.get $arg1) (i32.const 0x00A1))
    (then
      (if (i32.eq (local.get $arg2) (i32.const 20))  ;; HTCLOSE
        (then (drop (call $post_queue_push (local.get $arg0)
                (i32.const 0x0112) (i32.const 0xF060) (i32.const 0)))))
      (if (i32.eq (local.get $arg2) (i32.const 8))   ;; HTMINBUTTON
        (then (drop (call $post_queue_push (local.get $arg0)
                (i32.const 0x0112) (i32.const 0xF020) (i32.const 0)))))
      (if (i32.eq (local.get $arg2) (i32.const 9))   ;; HTMAXBUTTON
        (then (drop (call $post_queue_push (local.get $arg0)
                (i32.const 0x0112)
                ;; If already maximized, flip to SC_RESTORE (0xF120). Otherwise
                ;; SC_MAXIMIZE (0xF030). Lets a second click un-maximize.
                (select (i32.const 0xF120) (i32.const 0xF030)
                        (call $wnd_max_get (local.get $arg0)))
                (i32.const 0)))))
      (i32.store offset=0 (global.get $reg_base) (i32.const 0))
      (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)))
    ;; WM_SETCURSOR (0x0020): wParam=hwnd under cursor, LOWORD(lParam)=hit code.
    ;; Delegate to shared helper (applies IDC_* via $set_cursor_internal).
    (if (i32.eq (local.get $arg1) (i32.const 0x0020))
    (then
      (i32.store offset=0 (global.get $reg_base) (call $defwndproc_do_setcursor
        (local.get $arg0)
        (i32.and (local.get $arg3) (i32.const 0xFFFF))))
      (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)))
    ;; WM_SYSCOMMAND (0x0112): SC_CLOSE → post WM_CLOSE; MIN/MAX/RESTORE →
    ;; update host window state. JS still owns the rendering-side geometry
    ;; via host_sys_command (see lib/host-imports.js).
    (if (i32.eq (local.get $arg1) (i32.const 0x0112))
    (then
      (if (i32.eq (i32.and (local.get $arg2) (i32.const 0xFFF0)) (i32.const 0xF060))
        (then
          (drop (call $post_queue_push (local.get $arg0)
                  (i32.const 0x0010) (i32.const 0) (i32.const 0)))
          (i32.store offset=0 (global.get $reg_base) (i32.const 0))
          (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)))
      (if (i32.or
            (i32.eq (i32.and (local.get $arg2) (i32.const 0xFFF0)) (i32.const 0xF020))
            (i32.or
              (i32.eq (i32.and (local.get $arg2) (i32.const 0xFFF0)) (i32.const 0xF030))
              (i32.eq (i32.and (local.get $arg2) (i32.const 0xFFF0)) (i32.const 0xF120))))
        (then
          (if (call $window_system_show_needs_query (local.get $arg0) (local.get $arg2))
            (then
              (if (i32.eqz (call $wnd_query_open_allowed (local.get $arg0)))
                (then
                  (i32.store (global.get $reg_base) (i32.const 0))
                  (i32.store offset=16 (global.get $reg_base)
                    (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
                  (return)))))
          (call $window_system_show_commit (local.get $arg0) (local.get $arg2))
          (i32.store offset=0 (global.get $reg_base) (i32.const 0))
          (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)))
      (i32.store offset=0 (global.get $reg_base) (i32.const 0))
      (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)))
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)
  )

  ;; Query delivery differs for Win32 and Win16; state publication does not.
  (func $window_system_show_needs_query (param $hwnd i32) (param $sc i32) (result i32)
    (local.set $sc (i32.and (local.get $sc) (i32.const 0xFFF0)))
    (i32.and (call $wnd_min_get (local.get $hwnd))
      (i32.or (i32.eq (local.get $sc) (i32.const 0xF030))
              (i32.eq (local.get $sc) (i32.const 0xF120)))))

  (func $window_system_show_commit (param $hwnd i32) (param $sc i32)
    ;; The query callback may have retired the target.
    (if (i32.lt_s (call $wnd_table_find (local.get $hwnd)) (i32.const 0))
      (then (return)))
    (local.set $sc (i32.and (local.get $sc) (i32.const 0xFFF0)))
    (call $host_sys_command (local.get $hwnd) (local.get $sc))
    (if (i32.eq (local.get $sc) (i32.const 0xF020))
      (then (call $wnd_apply_show_state (local.get $hwnd) (i32.const 6))))
    (if (i32.eq (local.get $sc) (i32.const 0xF030))
      (then
        (call $wnd_apply_show_state (local.get $hwnd) (i32.const 3))
        (call $post_resize_messages (local.get $hwnd) (i32.const 2))))
    (if (i32.eq (local.get $sc) (i32.const 0xF120))
      (then
        (call $wnd_apply_show_state (local.get $hwnd) (i32.const 9))
        (call $post_resize_messages (local.get $hwnd)
          (select (i32.const 2) (i32.const 0) (call $wnd_max_get (local.get $hwnd)))))))

  ;; DefDlgProcA/W: first offer the message to the DLGPROC stored separately
  ;; from the window procedure. A TRUE DLGPROC return means USER must return
  ;; DWL_MSGRESULT; otherwise the message receives ordinary DefWindowProc
  ;; handling. The latter is also what makes DefDlgProc usable as a registered
  ;; class procedure, as Storm does for Diablo's front-end window.
  (func $handle_DefDlgProcA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $result i32) (local $slot i32) (local $proc i32) (local $frame i32)
    ;; A registered dialog class can wrap DefDlgProc in its own WNDPROC. Mark
    ;; the window on the first call so a following SetWindowLong(DWLP_DLGPROC)
    ;; is not mistaken for an ordinary class-extra offset-4 write. The spare
    ;; dialog-state dword is per HWND and cleared with the rest of the slot.
    (local.set $slot (call $wnd_table_find (local.get $arg0)))
    (if (i32.ge_s (local.get $slot) (i32.const 0))
      (then
        (i32.store offset=8 (call $dialog_state_addr (local.get $slot))
          (i32.const 1))))
    ;; Native dialog classes commonly wrap DefDlgProc in another x86 WNDPROC.
    ;; A WM_COMMAND or application-defined DLGPROC message may run a nested modal
    ;; loop, so invoking it through the bounded synchronous sender would lose
    ;; that live x86 stack when the recursive budget expires. DefDlgProc and a
    ;; DLGPROC have the same four-argument stdcall frame, and dialog default
    ;; processing for messages >= WM_USER is zero. Tail-dispatch the existing
    ;; frame to a stored proc, then apply the dialog epilog in a guest
    ;; continuation. The original API frame is retained beneath the callback,
    ;; so nested sends, modal loops and thread switches cannot replace it.
    ;;
    ;; WM_INITDIALOG also retains the guest call stack: Diablo's character
    ;; initialization invokes application callbacks before opening its class
    ;; selection dialog. Running that inside the bounded synchronous sender
    ;; left Worker mode at the uninitialized gray character screen.
    ;; Client mouse messages and WM_KEYDOWN/KEYUP/CHAR/DEADCHAR go the same way:
    ;; A click can open the next modal dialog; callers can also inspect the
    ;; result, so TRUE must still become DWL_MSGRESULT rather than raw BOOL.
    ;; Diablo's Storm dialogs do it from WM_LBUTTONDOWN (OK on Select
    ;; Difficulty runs SNetCreateGame and the next SDlgDialogBox loop), and
    ;; through the bounded sender that loop was cut after 64 rounds: "Unable to
    ;; create game". System keys stay below; DefWindowProc acts on those.
    (local.set $proc (call $dialog_proc_get (local.get $arg0)))
    (if (i32.and
          (i32.or
            (i32.or
              (i32.ge_u (local.get $arg1) (i32.const 0x0400))
              (i32.or
                (i32.eq (local.get $arg1) (i32.const 0x0111))
                (i32.eq (local.get $arg1) (i32.const 0x0110))))
            (i32.or
              (i32.and (i32.ge_u (local.get $arg1) (i32.const 0x0200))
                       (i32.le_u (local.get $arg1) (i32.const 0x020D)))
              (i32.and (i32.ge_u (local.get $arg1) (i32.const 0x0100))
                       (i32.le_u (local.get $arg1) (i32.const 0x0103)))))
          (i32.ne (local.get $proc) (i32.const 0)))
      (then
        (if (i32.eqz (global.get $dialog_proc_ret_thunk))
          (then (global.set $dialog_proc_ret_thunk
            (call $com_cont_thunk (i32.const 0xCACA003C)))))
        (local.set $frame (i32.sub
          (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (call $gs32 (local.get $frame) (global.get $dialog_proc_ret_thunk))
        (call $gs32 (i32.add (local.get $frame) (i32.const 4)) (local.get $arg0))
        (call $gs32 (i32.add (local.get $frame) (i32.const 8)) (local.get $arg1))
        (call $gs32 (i32.add (local.get $frame) (i32.const 12)) (local.get $arg2))
        (call $gs32 (i32.add (local.get $frame) (i32.const 16)) (local.get $arg3))
        (i32.store offset=16 (global.get $reg_base) (local.get $frame))
        (global.set $eip (local.get $proc))
        (global.set $steps (i32.const 0))
        (return)))
    (local.set $result (call $dialog_default_proc
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)))
    (if (global.get $dialog_last_proc_handled)
      (then
        (i32.store offset=0 (global.get $reg_base) (local.get $result))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    ;; WM_SETFOCUS: USER's DefDlgProc puts the caret on the dialog's first tab
    ;; stop. A DLGPROC that returns FALSE from WM_INITDIALOG is *asking* for
    ;; that -- Diablo's Enter Name dialog does exactly this and then never
    ;; touches the focus itself, so without this rule its edit control never
    ;; receives a keystroke and the game validates an empty name.
    ;; WM_GETFONT: the dialog's DS_SETFONT font, when it has one of its own.
    (if (i32.eq (local.get $arg1) (i32.const 0x0031))
      (then
        (if (call $dialog_font_get (local.get $arg0))
          (then
            (i32.store offset=0 (global.get $reg_base) (call $dialog_font_get (local.get $arg0)))
            (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
            (return)))))
    ;; dialog_default_proc already completed this focus transaction. Repeating
    ;; it would overwrite a target selected by a nested focus callback.
    (if (i32.eq (local.get $arg1) (i32.const 0x0007))
      (then
        (i32.store offset=0 (global.get $reg_base) (local.get $result))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    (call $handle_DefWindowProcA
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)
      (local.get $arg4) (local.get $name_ptr)))

  ;; Move the focus to a dialog's first visible, enabled tab stop. Returns 1
  ;; when the focus now sits on such a child, 0 when the dialog has none (the
  ;; caller then keeps whatever default it had). Complete the focus transaction
  ;; before returning to DefDlgProc. Posted notifications can outlive a later
  ;; activation and make an old native control reclaim focus when its queued
  ;; WM_SETFOCUS finally arrives. The shared synchronous sender preserves the
  ;; live guest frame; the focus serial protects callback-selected targets.
  (func $dlg_focus_first_tabstop (param $dlg i32) (result i32)
    (local $first i32)
    ;; DefDlgProc judges child eligibility from the dialog template/window
    ;; styles, even when the dialog ancestor is not on screen yet. WinHelp
    ;; focuses its hidden Contents page before showing the outer Topics dialog.
    (local.set $first (call $dialog_first_init_tabstop (local.get $dlg)))
    (if (i32.or
          (i32.eqz (local.get $first))
          (i32.eq (local.get $first) (local.get $dlg)))
      (then (return (i32.const 0))))
    (if (i32.eq (global.get $focus_hwnd) (local.get $first))
      (then (return (i32.const 1))))
    ;; Eligibility above intentionally allows a hidden dialog ancestor. Do not
    ;; replace it with SetFocus's visible-window validation/activation path.
    (drop (call $focus_notify_transfer (local.get $first)))
    (i32.const 1))

  (func $handle_DefDlgProcW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    ;; The implemented default messages are encoding-neutral; keep both entry
    ;; points on the same path so their dialog callback semantics cannot drift.
    (call $handle_DefDlgProcA
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)
      (local.get $arg4) (local.get $name_ptr)))

  ;; Explicit Win32 quit belongs to the thread queue, not this WASM instance
  ;; or a window lifetime. The status row's unused tail holds pending (+864)
  ;; and the full int exit code (+868); USER/MM observations end at +864.
  ;; Read without allocating: host readiness may query before a PE is loaded.
  ;; The process epoch check rejects heap pointers left by a previous load.
  (func $user_posted_quit_row (param $tid i32) (result i32)
    (if (i32.ge_u (i32.sub (local.get $tid) (i32.const 1)) (i32.const 16))
      (then (return (i32.const 0))))
    (if (i64.ne (i64.atomic.load (global.get $USER_QUEUE_STATUS))
          (i64.atomic.load (region.addr $CALLBACK_OWNERSHIP 8)))
      (then (return (i32.const 0))))
    (i32.atomic.load (i32.add (region.addr $USER_QUEUE_STATUS 16)
      (i32.shl (i32.sub (local.get $tid) (i32.const 1)) (i32.const 2)))))
  (func $user_quit_flag (result i32)
    (local $p i32)
    (local.set $p (call $user_posted_quit_row (global.get $current_thread_id)))
    (if (local.get $p)
      (then (if (i32.atomic.load offset=864 (local.get $p))
        (then (return (i32.const 2))))))
    ;; Preserve the existing teardown marker and legacy Win16 quit route.
    (global.get $quit_flag))
  (func $user_quit_message (param $msg i32) (param $remove i32)
    (local $p i32) (local $code i32)
    (local.set $p (call $user_posted_quit_row (global.get $current_thread_id)))
    (if (local.get $p)
      (then (if (i32.atomic.load offset=864 (local.get $p))
        (then (local.set $code (i32.load offset=868 (local.get $p)))))))
    ;; WM_QUIT is a thread message, including when a live HWND is queried.
    (call $gs32 (local.get $msg) (i32.const 0))
    (call $gs32 (i32.add (local.get $msg) (i32.const 4)) (i32.const 0x12))
    (call $gs32 (i32.add (local.get $msg) (i32.const 8)) (local.get $code))
    (call $gs32 (i32.add (local.get $msg) (i32.const 12)) (i32.const 0))
    (if (local.get $remove)
      (then
        (if (local.get $p) (then (i32.atomic.store offset=864 (local.get $p) (i32.const 0))))
        (global.set $quit_flag (i32.const 0)))))

  ;; 79: PostQuitMessage
  (func $handle_PostQuitMessage (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $p i32)
    (local.set $p (call $user_queue_status_row (global.get $current_thread_id)))
    (i32.store offset=868 (local.get $p) (local.get $arg0))
    (i32.atomic.store offset=864 (local.get $p) (i32.const 1))
    (call $user_queue_status_arrived (global.get $current_thread_id) (i32.const 0x12) (i32.const 0) (i32.const 0))
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))) (return)
  )

  ;; 80: PostMessageA
  (func $handle_PostMessageA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $tmp i32) (local $target_tid i32)
    ;; HWND_BROADCAST, and the -1 Win9x reads as the same 16-bit handle.
    (if (i32.or (i32.eq (local.get $arg0) (i32.const 0xFFFF))
                (i32.eq (local.get $arg0) (i32.const -1)))
      (then (call $regmsg_broadcast_out
        (local.get $arg1) (local.get $arg2) (local.get $arg3))))
    ;; Renderer-wide top-level windows can belong to another WASM instance.
    ;; The host places those messages in the shared owning-app input queue.
    ;;
    ;; The two tests are nested rather than i32.and-ed, and that is the whole
    ;; point: i32.and evaluates both operands, so the host call ran for windows
    ;; of our own too — it queues the message on the owning instance and then
    ;; this function queued it again. Every app posting to itself got the
    ;; message twice. Hearts posts itself one command at startup and put its
    ;; startup dialog up twice, the second on top of the first's modal loop.
    (if (i32.lt_s (call $wnd_table_find (local.get $arg0)) (i32.const 0))
      (then
        (if (call $host_post_window_message
              (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3))
          (then
            (i32.store offset=0 (global.get $reg_base) (i32.const 1))
            (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
            (return)))))
    ;; A failed desktop route must not become a message to this process's
    ;; own queue. NULL is PostThreadMessage-to-current; broadcast was handled
    ;; above and retains its existing local delivery path.
    (if (i32.and
          (i32.lt_s (call $wnd_table_find (local.get $arg0)) (i32.const 0))
          (i32.and (i32.ne (local.get $arg0) (i32.const 0))
            (i32.and (i32.ne (local.get $arg0) (i32.const 0xFFFF))
                     (i32.ne (local.get $arg0) (i32.const -1)))))
      (then
        (global.set $last_error (i32.const 1400)) ;; ERROR_INVALID_WINDOW_HANDLE
        (i32.store (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    (local.set $target_tid (call $wnd_get_thread (local.get $arg0)))
    (if (i32.and (i32.ne (local.get $target_tid) (i32.const 0))
                 (i32.ne (local.get $target_tid) (global.get $current_thread_id)))
      (then
        (i32.store offset=0 (global.get $reg_base) (call $shared_post_queue_enqueue
          (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)))
        (if (i32.eqz (i32.load offset=0 (global.get $reg_base)))
          (then (global.set $last_error (i32.const 1816)))) ;; ERROR_NOT_ENOUGH_QUOTA
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    ;; One funnel for the queue, so every posted message is visible to
    ;; --trace-win16 and there is one place that knows the layout.
    (i32.store offset=0 (global.get $reg_base) (call $post_queue_push
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)))
    (if (i32.eqz (i32.load offset=0 (global.get $reg_base)))
      (then (global.set $last_error (i32.const 1816)))) ;; ERROR_NOT_ENOUGH_QUOTA
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)
  )

  ;; SendNotifyMessageA is synchronous for windows owned by the caller's
  ;; thread and asynchronous across threads. HWND_BROADCAST targets every
  ;; top-level window. HWND ranges are partitioned by worker slot, so their
  ;; high word matches current_thread_id and gives us the owner distinction.
  (func $handle_SendNotifyMessageA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $i i32) (local $rec i32) (local $hwnd i32) (local $ok i32)
    (local.set $ok (i32.const 1))
    (if (i32.eq (local.get $arg0) (i32.const 0xFFFF)) ;; HWND_BROADCAST
      (then
        (call $regmsg_broadcast_out
          (local.get $arg1) (local.get $arg2) (local.get $arg3))
        (block $done (loop $scan
          (br_if $done (i32.ge_u (local.get $i) (global.get $MAX_WINDOWS)))
          (local.set $rec (call $wnd_record_addr (local.get $i)))
          (local.set $hwnd (i32.load (local.get $rec)))
          (if (i32.and (i32.ne (local.get $hwnd) (i32.const 0))
                       (i32.eqz (i32.load offset=8 (local.get $rec))))
            (then
              (if (i32.eq (i32.shr_u (local.get $hwnd) (i32.const 16))
                          (global.get $current_thread_id))
                (then (drop (call $wnd_send_message (local.get $hwnd)
                  (local.get $arg1) (local.get $arg2) (local.get $arg3))))
                (else (if (i32.eqz (call $shared_post_queue_enqueue
                    (local.get $hwnd) (local.get $arg1)
                    (local.get $arg2) (local.get $arg3)))
                  (then (local.set $ok (i32.const 0))))))))
          (local.set $i (i32.add (local.get $i) (i32.const 1)))
          (br $scan))))
      (else
        (if (i32.eq (i32.shr_u (local.get $arg0) (i32.const 16))
                    (global.get $current_thread_id))
          (then (drop (call $wnd_send_message (local.get $arg0)
            (local.get $arg1) (local.get $arg2) (local.get $arg3))))
          (else (local.set $ok (call $shared_post_queue_enqueue
            (local.get $arg0) (local.get $arg1)
            (local.get $arg2) (local.get $arg3)))))))
    (i32.store offset=0 (global.get $reg_base) (local.get $ok))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
  )

  ;; Partial SendMessageCallbackA: scalar WM_FONTCHANGE broadcast with no
  ;; completion proc, within this VM and on the calling thread only.
  ;; Other routes fail explicitly until sent-message/completion queues exist.
  (func $handle_SendMessageCallbackA (param $arg0 i32) (param $arg1 i32)
      (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $sp i32) (local $snapshot i32) (local $p i32)
    (local $i i32) (local $n i32) (local $h i32) (local $error i32)
    (local.set $sp (i32.load offset=16 (global.get $reg_base)))
    (block $finish
      ;; Six args: arg4 is lpResultCallBack; dwData is [sp+24]. There is
      ;; nothing to do with dwData when no completion proc is requested.
      (local.set $error (i32.const 50)) ;; explicit emulator ERROR_NOT_SUPPORTED
      (br_if $finish (i32.ne (local.get $arg0) (i32.const 0xFFFF)))
      (br_if $finish (i32.ne (local.get $arg1) (i32.const 0x001D)))
      (br_if $finish (i32.ne (local.get $arg2) (i32.const 0)))
      (br_if $finish (i32.ne (local.get $arg3) (i32.const 0)))
      (br_if $finish (i32.ne (local.get $arg4) (i32.const 0)))
      (br_if $finish (global.get $code16))
      (br_if $finish (global.get $host_shadow))
      (local.set $snapshot (call $heap_alloc
        (i32.mul (global.get $MAX_WINDOWS) (i32.const 16))))
      (if (i32.eqz (local.get $snapshot))
        (then (local.set $error (i32.const 8)) (br $finish)))
      ;; Snapshot stable identities before callbacks; include hidden/disabled
      ;; top-level windows and owned popups, exclude WS_CHILD/message-only.
      ;; Preflight all target threads before producing any send side effects.
      (block $collected (loop $collect
        (br_if $collected (i32.ge_u (local.get $i) (global.get $MAX_WINDOWS)))
        (local.set $h (call $wnd_slot_hwnd (local.get $i)))
        (if (i32.and (i32.and (i32.ne (local.get $h) (i32.const 0))
                (i32.eqz (call $wnd_lookup_retired (local.get $h))))
              (i32.and
                (i32.eqz (i32.and (call $wnd_get_style (local.get $h))
                  (i32.const 0x40000000)))
                (i32.ne (call $wnd_get_parent (local.get $h)) (i32.const -3))))
          (then
            (br_if $finish (i32.ne (call $wnd_get_thread (local.get $h))
              (global.get $current_thread_id)))
            (br_if $finish (call $win16_is_far_proc (call $wnd_table_get (local.get $h))))
            (local.set $p (call $g2w (i32.add (local.get $snapshot)
              (i32.mul (local.get $n) (i32.const 16)))))
            (i32.store (local.get $p) (local.get $h))
            (i64.store offset=8 (local.get $p) (call $wnd_lookup_generation (local.get $h)))
            (local.set $n (i32.add (local.get $n) (i32.const 1)))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $collect)))
      (local.set $i (i32.const 0))
      (block $sent (loop $send
        (br_if $sent (i32.ge_u (local.get $i) (local.get $n)))
        (local.set $p (call $g2w (i32.add (local.get $snapshot)
          (i32.mul (local.get $i) (i32.const 16)))))
        (local.set $h (i32.load (local.get $p)))
        ;; A preceding recipient may have destroyed/replaced another target.
        (if (i32.and
              (i32.and (i64.ne (i64.load offset=8 (local.get $p)) (i64.const 0))
                (i32.eqz (call $wnd_lookup_retired (local.get $h))))
              (i64.eq (i64.load offset=8 (local.get $p))
                (call $wnd_lookup_generation (local.get $h))))
          (then
            (br_if $finish (i32.ne (call $wnd_get_thread (local.get $h))
              (global.get $current_thread_id)))
            (drop (call $wnd_send_message (local.get $h) (local.get $arg1)
              (local.get $arg2) (local.get $arg3)))
            ;; LRESULT=0 is a valid wndproc result, not API failure.
            (if (i32.eqz (global.get $wnd_send_completed))
              (then (local.set $error (i32.const 1460)) (br $finish)))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $send)))
      (local.set $error (i32.const 0)))
    (if (local.get $snapshot) (then (call $heap_free (local.get $snapshot))))
    (if (local.get $error) (then (global.set $last_error (local.get $error))))
    (i32.store (global.get $reg_base) (i32.eqz (local.get $error)))
    ;; Leave return EIP to ordinary thunk dispatch, consume return+6 args.
    (i32.store offset=16 (global.get $reg_base) (i32.add (local.get $sp) (i32.const 28))))

  ;; CreateMDIWindowA(class, title, style, x, y, cx, cy, hwndClient, hInst,
  ;; lParam): USER's direct form of WM_MDICREATE (VB5CCE.EXE creates its code
  ;; and form windows this way). Build the MDICREATESTRUCT the child's
  ;; WM_CREATE receives as lpCreateParams, then rewrite the 44-byte frame into
  ;; the 52-byte CreateWindowEx frame exactly as the WM_MDICREATE path does, so
  ;; creation callbacks and the stdcall return stay CreateWindowEx's.
  (func $handle_CreateMDIWindowA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $esp i32) (local $mdi i32) (local $client i32) (local $style i32)
    (local $ret_addr i32) (local $mdi_eip i32) (local $mdi_id i32)
    (local.set $esp (i32.load offset=16 (global.get $reg_base)))
    (local.set $client (call $gl32 (i32.add (local.get $esp) (i32.const 32))))
    (if (i32.ne (call $ctrl_table_get_class (local.get $client)) (i32.const 33))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 44)))
        (return)))
    (local.set $mdi (call $heap_alloc (i32.const 36)))
    (call $gs32 (local.get $mdi) (local.get $arg0))
    (call $gs32 (i32.add (local.get $mdi) (i32.const 4)) (local.get $arg1))
    (call $gs32 (i32.add (local.get $mdi) (i32.const 8)) (call $gl32 (i32.add (local.get $esp) (i32.const 36))))
    (call $gs32 (i32.add (local.get $mdi) (i32.const 12)) (local.get $arg3))
    (call $gs32 (i32.add (local.get $mdi) (i32.const 16)) (local.get $arg4))
    (call $gs32 (i32.add (local.get $mdi) (i32.const 20)) (call $gl32 (i32.add (local.get $esp) (i32.const 24))))
    (call $gs32 (i32.add (local.get $mdi) (i32.const 24)) (call $gl32 (i32.add (local.get $esp) (i32.const 28))))
    (call $gs32 (i32.add (local.get $mdi) (i32.const 28)) (local.get $arg2))
    (call $gs32 (i32.add (local.get $mdi) (i32.const 32)) (call $gl32 (i32.add (local.get $esp) (i32.const 40))))
    (local.set $ret_addr (call $gl32 (local.get $esp)))
    (local.set $mdi_eip (global.get $eip))
    (local.set $mdi_id (call $mdi_client_take_child_id (local.get $client)))
    (local.set $style (i32.or (local.get $arg2) (i32.const 0x46CF0000)))
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
    (local.set $esp (i32.load offset=16 (global.get $reg_base)))
    (call $gs32 (local.get $esp) (local.get $ret_addr))
    (call $gs32 (i32.add (local.get $esp) (i32.const 4)) (i32.const 0x40)) ;; WS_EX_MDICHILD
    (call $gs32 (i32.add (local.get $esp) (i32.const 8)) (local.get $arg0))
    (call $gs32 (i32.add (local.get $esp) (i32.const 12)) (local.get $arg1))
    (call $gs32 (i32.add (local.get $esp) (i32.const 16)) (local.get $style))
    (call $gs32 (i32.add (local.get $esp) (i32.const 20)) (call $gl32 (i32.add (local.get $mdi) (i32.const 12))))
    (call $gs32 (i32.add (local.get $esp) (i32.const 24)) (call $gl32 (i32.add (local.get $mdi) (i32.const 16))))
    (call $gs32 (i32.add (local.get $esp) (i32.const 28)) (call $gl32 (i32.add (local.get $mdi) (i32.const 20))))
    (call $gs32 (i32.add (local.get $esp) (i32.const 32)) (call $gl32 (i32.add (local.get $mdi) (i32.const 24))))
    (call $gs32 (i32.add (local.get $esp) (i32.const 36)) (local.get $client))
    (call $gs32 (i32.add (local.get $esp) (i32.const 40)) (local.get $mdi_id))
    (call $gs32 (i32.add (local.get $esp) (i32.const 44)) (call $gl32 (i32.add (local.get $mdi) (i32.const 8))))
    (call $gs32 (i32.add (local.get $esp) (i32.const 48)) (local.get $mdi))
    (call $handle_CreateWindowExA
      (i32.const 0x40) (local.get $arg0) (local.get $arg1) (local.get $style)
      (local.get $arg3) (local.get $name_ptr))
    (if (i32.and
          (i32.ne (i32.load offset=0 (global.get $reg_base)) (i32.const 0))
          (i32.eq (global.get $eip) (local.get $mdi_eip)))
      (then (drop (call $mdi_client_register_child (i32.load offset=0 (global.get $reg_base))))))
  )

  ;; 81: SendMessageA(hwnd, msg, wParam, lParam) — 4 args stdcall
  ;; Synchronous: call WndProc(hwnd, msg, wParam, lParam) directly
  (func $handle_SendMessageA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $ret_addr i32) (local $wndproc i32) (local $ctrl_class i32) (local $sm_ret i32) (local $owner_tid i32)
    (local $post_kind i32) (local $mdi i32) (local $mdi_style i32) (local $mdi_id i32)
    (local $mdi_eip i32)
    ;; A foreign application's scalar message needs a real synchronous reply.
    ;; Negative target ids designate a process, not a thread in this memory.
    (if (i32.lt_s (call $wnd_table_find (local.get $arg0)) (i32.const 0))
      (then
        (local.set $owner_tid (call $host_get_window_info (local.get $arg0) (i32.const 3)))
        (if (i32.gt_s (local.get $owner_tid) (i32.const 0))
          (then
            ;; System messages may contain pointers requiring marshalling.
            ;; Unsupported routes fail explicitly, never run on a shadow VM.
            (if (i32.or (i32.lt_u (local.get $arg1) (i32.const 0x400))
                        (i32.eqz (call $host_get_window_info (local.get $arg0) (i32.const 5))))
              (then
                (global.set $last_error (i32.const 50))
                (i32.store (global.get $reg_base) (i32.const 0))
                (i32.store offset=16 (global.get $reg_base)
                  (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
                (return)))
            (global.set $send_target_tid (i32.sub (i32.const 0) (local.get $owner_tid)))
            (global.set $send_hwnd (local.get $arg0))
            (global.set $send_msg (local.get $arg1))
            (global.set $send_wparam (local.get $arg2))
            (global.set $send_lparam (local.get $arg3))
            (global.set $send_post_kind (i32.const 0))
            (global.set $handler_set_eip (i32.const 1))
            (global.set $eip (global.get $current_thunk_eip))
            (global.set $yield_reason (i32.const 10))
            (global.set $yield_flag (i32.const 1))
            (global.set $steps (i32.const 0))
            (return)))))
    ;; HWND_BROADCAST, and the -1 Win9x reads as the same 16-bit handle:
    ;; InstallShield's engine sends LOGO_MSG_LOGOCLOSE_30 to (HWND)-1. Other
    ;; apps get it posted, not sent -- they run in their own instances.
    (if (i32.or (i32.eq (local.get $arg0) (i32.const 0xFFFF))
                (i32.eq (local.get $arg0) (i32.const -1)))
      (then (call $regmsg_broadcast_out
        (local.get $arg1) (local.get $arg2) (local.get $arg3))))
    (call $richedit_note_charformat_message
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3))
    ;; These two compatibility paths need work after the real native WndProc
    ;; returns. Record that work before an owner-thread send can park us.
    (if (i32.and
          (i32.eq (local.get $arg1) (i32.const 0x0439)) ;; EM_FORMATRANGE
          (i32.eq (call $ctrl_table_get_class (local.get $arg0)) (i32.const 0)))
      (then (local.set $post_kind (i32.const 1))))
    (if (i32.and
          (i32.eq (local.get $arg1) (i32.const 0x043A)) ;; EM_GETCHARFORMAT
          (i32.ne (local.get $arg3) (i32.const 0)))
      (then (local.set $post_kind (i32.const 2))))
    ;; USER window procedures have thread affinity.  Leave this stdcall frame
    ;; untouched and let the scheduler execute the call on the owner instance;
    ;; complete_thread_send installs its LRESULT and returns to the caller.
    (local.set $owner_tid (call $wnd_get_thread (local.get $arg0)))
    (if (i32.and (i32.ne (local.get $owner_tid) (i32.const 0))
                 (i32.ne (local.get $owner_tid) (global.get $current_thread_id)))
      (then
        (global.set $send_target_tid (local.get $owner_tid))
        (global.set $send_hwnd (local.get $arg0))
        (global.set $send_msg (local.get $arg1))
        (global.set $send_wparam (local.get $arg2))
        (global.set $send_lparam (local.get $arg3))
        (global.set $send_post_kind (local.get $post_kind))
        (global.set $handler_set_eip (i32.const 1))
        (global.set $eip (global.get $current_thunk_eip))
        (global.set $yield_reason (i32.const 10))
        (global.set $yield_flag (i32.const 1))
        (global.set $steps (i32.const 0))
        (return)))
    ;; WM_MDICREATE is not an ordinary call into the MDICLIENT default proc:
    ;; USER creates a real child window and returns its HWND only after the
    ;; child's synchronous WM_NCCREATE/WM_CREATE sequence has completed. Turn
    ;; the live SendMessage frame into a CreateWindowEx frame so the existing
    ;; class lookup, MFC CBT hook, creation callbacks, failure return, and
    ;; stdcall continuation remain authoritative instead of duplicating them.
    ;;
    ;; MDICREATESTRUCTA: class, title, owner, x, y, cx, cy, style, lParam.
    ;; CREATESTRUCT.lpCreateParams must receive the MDICREATESTRUCT itself,
    ;; not its final application-defined lParam member.
    (if (i32.and
          (i32.eq (local.get $arg1) (i32.const 0x0220)) ;; WM_MDICREATE
          (i32.and
            (i32.eq (call $ctrl_table_get_class (local.get $arg0)) (i32.const 33))
            (i32.ne (local.get $arg3) (i32.const 0))))
      (then
        (local.set $mdi (local.get $arg3))
        (local.set $ret_addr (call $gl32 (i32.load offset=16 (global.get $reg_base))))
        (local.set $mdi_eip (global.get $eip))
        (local.set $mdi_id (call $mdi_client_take_child_id (local.get $arg0)))
        ;; Win98 USER supplies the standard MDI-child frame styles in addition
        ;; to those requested by the application.
        (local.set $mdi_style
          (i32.or (call $gl32 (i32.add (local.get $mdi) (i32.const 28)))
                  (i32.const 0x46CF0000)))
        ;; A SendMessage frame is 20 bytes and a CreateWindowEx frame is 52.
        ;; Grow downward by their 32-byte difference; CreateWindowEx then pops
        ;; directly back to the original SendMessage caller.
        (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 32)))
        (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $ret_addr))
        (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 4)) (i32.const 0x40)) ;; WS_EX_MDICHILD
        (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)) (call $gl32 (local.get $mdi)))
        (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)) (call $gl32 (i32.add (local.get $mdi) (i32.const 4))))
        (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)) (local.get $mdi_style))
        (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)) (call $gl32 (i32.add (local.get $mdi) (i32.const 12))))
        (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)) (call $gl32 (i32.add (local.get $mdi) (i32.const 16))))
        (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28)) (call $gl32 (i32.add (local.get $mdi) (i32.const 20))))
        (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32)) (call $gl32 (i32.add (local.get $mdi) (i32.const 24))))
        (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 36)) (local.get $arg0))
        (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 40)) (local.get $mdi_id))
        (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 44)) (call $gl32 (i32.add (local.get $mdi) (i32.const 8))))
        (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 48)) (local.get $mdi))
        (if (global.get $sendmessage_wide)
          (then
            (call $handle_CreateWindowExW
              (i32.const 0x40)
              (call $gl32 (local.get $mdi))
              (call $gl32 (i32.add (local.get $mdi) (i32.const 4)))
              (local.get $mdi_style)
              (call $gl32 (i32.add (local.get $mdi) (i32.const 12)))
              (local.get $name_ptr)))
          (else
            (call $handle_CreateWindowExA
              (i32.const 0x40)
              (call $gl32 (local.get $mdi))
              (call $gl32 (i32.add (local.get $mdi) (i32.const 4)))
              (local.get $mdi_style)
              (call $gl32 (i32.add (local.get $mdi) (i32.const 12)))
              (local.get $name_ptr))))
        ;; WAT-native child classes finish creation without a continuation;
        ;; publish their MDI identity here. Guest wndprocs finish through the
        ;; CACA0027 child-create continuation, which performs the same step
        ;; only after WM_CREATE has accepted the window.
        (if (i32.and
              (i32.ne (i32.load offset=0 (global.get $reg_base)) (i32.const 0))
              (i32.eq (global.get $eip) (local.get $mdi_eip)))
          (then (drop (call $mdi_client_register_child (i32.load offset=0 (global.get $reg_base))))))
        (return)))
    ;; EM_FORMATRANGE. The Win98 RichEdit DLL's printer message path cannot
    ;; reliably preserve its LRESULT through the emulated native wndproc (it
    ;; returns the FORMATRANGE pointer), but render=true must still enter that
    ;; wndproc so Print Preview/printing draw document content into the supplied
    ;; HDC. Preserve those drawing side effects, then replace only the return
    ;; value with deterministic pagination from the twip rectangle. A NULL
    ;; lParam is the documented cache-free call.
    (if (i32.and
          (i32.eq (local.get $arg1) (i32.const 0x0439))
          (i32.eq (call $ctrl_table_get_class (local.get $arg0)) (i32.const 0)))
      ;; Native RichEdit is an unclassified child; ToolbarWindow32 is class 21.
      (then
        (if (i32.and
              (i32.ne (local.get $arg2) (i32.const 0))
              (i32.ne (local.get $arg3) (i32.const 0)))
          (then
            (drop (call $wnd_send_message
              (local.get $arg0) (local.get $arg1)
              (local.get $arg2) (local.get $arg3)))))
        (i32.store offset=0 (global.get $reg_base) (call $richedit_formatrange_next (local.get $arg3)))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    ;; EM_GETCHARFORMAT needs post-call patching of the output buffer. Route
    ;; this narrow message through the recursive synchronous sender so the WAT
    ;; handler regains control before returning to the guest SendMessageA call.
    ;; Do not route app-side EM_GETPARAFORMAT here: WordPad's native RichEdit
    ;; save path is sensitive to the exact native message flow. The exported
    ;; test bridge patches EM_GETPARAFORMAT after its own synchronous call.
    (if (i32.and
          (i32.eq (local.get $arg1) (i32.const 0x043A)) ;; EM_GETCHARFORMAT
          (i32.ne (local.get $arg3) (i32.const 0)))
      (then
        (local.set $sm_ret (call $wnd_send_message
          (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)))
        (call $richedit_patch_get_charformat_message
          (local.get $arg0) (local.get $arg1) (local.get $arg3))
        (i32.store offset=0 (global.get $reg_base) (local.get $sm_ret))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    ;; Intercept TreeView messages (0x1100-0x1150) — handle directly, bypass comctl32
    (if (i32.and (i32.ge_u (local.get $arg1) (i32.const 0x1100))
                 (i32.le_u (local.get $arg1) (i32.const 0x1150)))
      (then
        (i32.store offset=0 (global.get $reg_base) (call $treeview_dispatch
          (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    ;; Paint for WAT-owned controls is rendered by our native control path.
    ;; App-installed subclasses must receive paint first and may chain back
    ;; to the default marker for the built-in appearance.
    (local.set $ctrl_class (call $ctrl_table_get_class (local.get $arg0)))
    (if (call $tab_native_is (local.get $arg0))
      (then
        (call $tab_native_note_message
          (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3))
        (if (i32.eq (local.get $arg1) (i32.const 0x000F))
          (then
            (i32.store offset=0 (global.get $reg_base) (call $tab_native_paint (local.get $arg0)))
            (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
            (return)))))
    (if (i32.and (call $statusbar_native_is (local.get $arg0))
                 (i32.eq (local.get $arg1) (i32.const 0x000F)))
      (then
        (i32.store offset=0 (global.get $reg_base) (call $statusbar_wndproc
          (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    (if (i32.and
          (i32.and (i32.ne (local.get $ctrl_class) (i32.const 0))
                   (i32.eq (local.get $arg1) (i32.const 0x000F)))
          (i32.eqz (call $ctrl_is_subclassed (local.get $arg0))))
      (then
        (i32.store offset=0 (global.get $reg_base) (call $control_wndproc_dispatch
          (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    ;; Stock wide EDIT-family GETTEXT writes WCHARs. The A entry needs the
    ;; same invocation-owned output conversion used for Unicode guest procs.
    (if (i32.and
          (i32.and (i32.eq (local.get $arg1) (i32.const 0x000D))
                   (i32.eqz (global.get $sendmessage_wide)))
          (i32.and (i32.eqz (global.get $code16))
            (i32.and (call $is_wndproc_marker (call $wnd_table_get (local.get $arg0)))
              (call $stock_settext_is_wide (local.get $arg0)))))
      (then
        (i32.store (global.get $reg_base) (call $wnd_send_gettext_ansi
          (local.get $arg0) (local.get $arg2) (local.get $arg3)))
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    ;; A stock wide EDIT consumes WCHAR input even though its retained
    ;; document is byte-oriented. W entry already supplies that encoding.
    (if (i32.and
          (i32.and (i32.eq (local.get $arg1) (i32.const 0x000C))
                   (i32.eqz (global.get $sendmessage_wide)))
          (i32.and (i32.eqz (global.get $code16))
            (i32.and (call $is_wndproc_marker (call $wnd_table_get (local.get $arg0)))
              (call $stock_settext_is_wide (local.get $arg0)))))
      (then
        (i32.store (global.get $reg_base) (call $wnd_send_settext_ansi
          (local.get $arg0) (local.get $arg2) (local.get $arg3)))
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    ;; Look up wndproc from window table first
    (local.set $wndproc (call $wnd_table_get (local.get $arg0)))
    (if (i32.eq (local.get $wndproc) (global.get $WNDPROC_DIALOG))
      (then
        ;; A custom dialog message can open a modeless page with its own
        ;; message loop (NSIS StartMenu). Keep that SendMessage invocation on
        ;; the guest stack across host yields, using DefDlgProc's result epilog.
        (if (i32.ge_u (local.get $arg1) (i32.const 0x0400))
          (then
            (call $handle_DefDlgProcA
              (local.get $arg0) (local.get $arg1) (local.get $arg2)
              (local.get $arg3) (local.get $arg4) (local.get $name_ptr))
            (return)))
        (i32.store offset=0 (global.get $reg_base) (call $dialog_default_proc
          (local.get $arg0) (local.get $arg1)
          (local.get $arg2) (local.get $arg3)))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    ;; WAT-native WndProc dispatch (e.g. help window)
    (if (i32.ge_u (local.get $wndproc) (i32.const 0xFFFF0000))
      (then
        (i32.store offset=0 (global.get $reg_base) (call $wat_wndproc_dispatch
          (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    ;; Built-in WAT-native controls receive their normal control wndproc.
    ;; Real Win32 routes SendMessage(hwndControl, WM_SETTEXT/PBM_*/...) to
    ;; the control's window procedure; returning 0 here drops dynamic labels
    ;; and progress updates from installers.
    (if (i32.eq (local.get $wndproc) (global.get $WNDPROC_BUILTIN))
      (then
        (if (local.get $ctrl_class)
          (then
            (i32.store offset=0 (global.get $reg_base) (call $control_wndproc_dispatch
              (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3))))
          (else
            (i32.store offset=0 (global.get $reg_base) (i32.const 0))))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    ;; Fall back to global wndproc if not in table (skip for child controls
    ;; 0x20000+). Only for a handle the HWND allocator actually issued, or the
    ;; broadcast handle: SendMessage to a handle that never named a window
    ;; returns 0 on Windows, and guessing a wndproc for it runs the app's own
    ;; message code on garbage. Winamp's plug-in enumerator calls
    ;; winampVisGetHeader with no arguments; AVS 2.8 reads an argument anyway
    ;; and sends WM_USER to whatever that stack slot held, and the reply it got
    ;; from the fallback was a pointer it then called through.
    (if (i32.and
          (i32.and (i32.eqz (local.get $wndproc))
                   (i32.lt_u (local.get $arg0) (i32.const 0x20000)))
          (i32.or (call $wnd_hwnd_was_issued (local.get $arg0))
                  (i32.eq (local.get $arg0) (i32.const 0xFFFF))))
      (then
        (if (i32.eq (local.get $arg0) (global.get $main_hwnd))
          (then (local.set $wndproc (global.get $wndproc_addr)))
          (else (if (global.get $wndproc_addr2)
            (then (local.set $wndproc (global.get $wndproc_addr2)))
            (else (local.set $wndproc (global.get $wndproc_addr))))))))
    ;; If no WndProc, handle known child control messages or return 0
    (if (i32.eqz (local.get $wndproc))
      (then
        ;; EM_STREAMIN (0x449) — RichEdit text streaming
        (if (i32.eq (local.get $arg1) (i32.const 0x449))
          (then
            (call $richedit_format_reset_hwnd (local.get $arg0))
            (call $host_richedit_stream
              (local.get $arg0)
              (call $g2w (call $gl32 (local.get $arg3))))
            (i32.store offset=0 (global.get $reg_base) (i32.const 0))
            (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
            (return)))
        ;; Route TreeView messages (0x1100-0x1150) to WAT-native TreeView
        (if (i32.and (i32.ge_u (local.get $arg1) (i32.const 0x1100))
                     (i32.le_u (local.get $arg1) (i32.const 0x1150)))
          (then
            (i32.store offset=0 (global.get $reg_base) (call $treeview_dispatch
              (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)))
            (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
            (return)))
        ;; Forward progress bar / common control messages to renderer
        (if (i32.and (i32.ge_u (local.get $arg1) (i32.const 0x0401))
                     (i32.le_u (local.get $arg1) (i32.const 0x0440)))
          (then
            (call $host_send_ctrl_msg (local.get $arg0) (local.get $arg1)
              (local.get $arg2) (local.get $arg3))))
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    ;; Translate only ANSI WM_GETTEXT output for current-thread Unicode
    ;; guest procedures. Native/builtin, W entry, Win16 and owner-thread
    ;; transport have already retained their existing routing above.
    (if (i32.and
          (i32.and (i32.eq (local.get $arg1) (i32.const 0x000D))
                   (i32.eqz (global.get $sendmessage_wide)))
          (i32.and
            (i32.and (i32.eqz (global.get $code16))
                     (i32.eq (local.get $owner_tid) (global.get $current_thread_id)))
            (i32.ne (call $wnd_unicode_get (local.get $arg0)) (i32.const 0))))
      (then
        (i32.store (global.get $reg_base) (call $wnd_send_gettext_ansi
          (local.get $arg0) (local.get $arg2) (local.get $arg3)))
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    ;; Only current-thread ANSI WM_SETTEXT to an actual Unicode guest proc
    ;; needs an input copy here. W entry, native/builtin targets, Win16 and
    ;; owner-thread sends keep their existing routes. The synchronous sender
    ;; retains the public frame while the invocation-owned text is live.
    (if (i32.and
          (i32.and (i32.eq (local.get $arg1) (i32.const 0x000C))
                   (i32.eqz (global.get $sendmessage_wide)))
          (i32.and
            (i32.and (i32.eqz (global.get $code16))
                     (i32.eq (local.get $owner_tid) (global.get $current_thread_id)))
            (i32.ne (call $wnd_unicode_get (local.get $arg0)) (i32.const 0))))
      (then
        (i32.store (global.get $reg_base) (call $wnd_send_settext_ansi
          (local.get $arg0) (local.get $arg2) (local.get $arg3)))
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    ;; Save caller's return address
    (local.set $ret_addr (call $gl32 (i32.load offset=16 (global.get $reg_base))))
    ;; Pop SendMessageA frame (ret + 4 args = 20 bytes)
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
    ;; Push WndProc args right-to-left: lParam, wParam, msg, hwnd
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $arg3))  ;; lParam
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $arg2))  ;; wParam
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $arg1))  ;; msg
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $arg0))  ;; hwnd
    ;; Push return address
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $ret_addr))
    (call $nsm_enter (i32.const 0) (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)
      (local.get $ret_addr) (i32.load offset=16 (global.get $reg_base)) (i32.const 4))
    ;; Jump to WndProc
    (global.set $eip (local.get $wndproc))
    (global.set $steps (i32.const 0))
  )

  ;; SendMessageTimeoutA(hwnd, msg, wParam, lParam, flags, timeout, lpdwResult)
  ;; The plug-in side of Winamp uses this rather than SendMessageA precisely
  ;; because it is calling across threads and does not want to hang on a main
  ;; window that is busy: AVS asks for the playing state (WM_USER/IPC 201) and
  ;; the current track title (WM_GETTEXT) from its own render thread.
  ;;
  ;; $wnd_send_message runs the target wndproc to completion in the caller's
  ;; instance and hands back the LRESULT, so the send never blocks and the
  ;; timeout has nothing to expire -- flags and timeout are therefore read but
  ;; unused, and that is the whole difference from real Windows here. What the
  ;; caller does need is the result written through lpdwResult with a nonzero
  ;; return; a window nobody owns is the documented failure, and returns 0
  ;; without touching the buffer.
  (func $handle_SendMessageTimeoutA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $result_ptr i32) (local $lres i32)
    (local.set $result_ptr (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28))))
    (if (i32.eqz (call $wnd_table_get (local.get $arg0)))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32)))
        (return)))
    (local.set $lres (call $wnd_send_message
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)))
    (if (local.get $result_ptr)
      (then (call $gs32 (local.get $result_ptr) (local.get $lres))))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32))))

  ;; The timeout send does not marshal text itself. Preserve the same window
  ;; delivery, timeout and lpdwResult contract for Unicode callers.
  (func $handle_SendMessageTimeoutW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (call $handle_SendMessageTimeoutA
      (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $arg3) (local.get $arg4) (local.get $name_ptr)))

  ;; Select a live child without fabricating a control or reviving a retired
  ;; renderer publication. Keep the existing Win16 adapter outside frame edits.
  (func $send_dlg_item_prepare (param $parent i32) (param $id i32) (result i32)
    (local $child i32) (local $valid i32) (local $esp i32)
    (if (i32.and (i32.ne (local.get $parent) (i32.const 0))
                 (i32.eqz (call $wnd_lookup_retired (local.get $parent))))
      (then
        (local.set $valid (call $wnd_lookup_live (local.get $parent)))
        (if (i32.eqz (local.get $valid))
          (then (local.set $valid (call $host_get_window_info
            (local.get $parent) (i32.const 4)))))))
    (if (i32.eqz (local.get $valid)) (then (return (i32.const 0))))
    (local.set $child (call $ctrl_find_by_id (local.get $parent) (local.get $id)))
    (if (i32.eqz (call $wnd_lookup_live (local.get $child)))
      (then (return (i32.const 0))))
    (if (i32.or (global.get $code16) (global.get $win16_in_call32))
      (then (return (local.get $child))))
    ;; ret,parent,id,msg,wp,lp -> ret,child,msg,wp,lp, with ESP advanced 4.
    ;; SendMessage owns the remaining 20 bytes, even when it installs a guest
    ;; callback frame that returns directly to the original caller.
    (local.set $esp (i32.load offset=16 (global.get $reg_base)))
    (call $gs32 (i32.add (local.get $esp) (i32.const 4)) (call $gl32 (local.get $esp)))
    (call $gs32 (i32.add (local.get $esp) (i32.const 8)) (local.get $child))
    (i32.store offset=16 (global.get $reg_base) (i32.add (local.get $esp) (i32.const 4)))
    (local.get $child))

  ;; SendDlgItemMessageA: reuse the established SendMessageA delivery,
  ;; opaque LRESULT/payload and text encoding contracts; no private converter.
  (func $handle_SendDlgItemMessageA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $child_hwnd i32)
    (local.set $child_hwnd (call $send_dlg_item_prepare (local.get $arg0) (local.get $arg1)))
    (if (local.get $child_hwnd)
      (then
        ;; USER.101 already renumbers stock control messages and retains its
        ;; own far Pascal bridge. Preserve that existing native control path.
        (if (i32.or (global.get $code16) (global.get $win16_in_call32))
          (then
            (i32.store (global.get $reg_base) (call $control_wndproc_dispatch
              (local.get $child_hwnd) (local.get $arg2) (local.get $arg3) (local.get $arg4)))
            (i32.store offset=16 (global.get $reg_base)
              (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
            (return)))
        (call $handle_SendMessageA (local.get $child_hwnd) (local.get $arg2)
          (local.get $arg3) (local.get $arg4) (i32.const 0) (local.get $name_ptr))
        (return)))
    (i32.store (global.get $reg_base) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base)
      (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))))

  ;; BOOL FlashWindow(HWND hWnd, BOOL bInvert)
  ;; If bInvert is TRUE, toggles the titlebar between active and inactive.
  ;; If bInvert is FALSE, restores its normal active or inactive appearance.
  ;; Returns whether the caption was drawn active before the call.
  (func $handle_FlashWindow (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $slot i32) (local $addr i32) (local $prev i32)
    ;; Lookup of NULL finds an empty table slot, never a live window.
    (local.set $slot (i32.const -1))
    (if (local.get $arg0)
      (then (local.set $slot (call $wnd_table_find (local.get $arg0)))))
    (if (i32.eq (local.get $slot) (i32.const -1))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
        (return)))
    (local.set $addr (i32.add (global.get $FLASH_TABLE) (local.get $slot)))
    (local.set $prev (call $caption_drawn_active (local.get $arg0)))
    (if (local.get $arg1)
      (then
        ;; bInvert=TRUE: toggle flash state
        (i32.store8 (local.get $addr)
          (i32.xor (i32.load8_u (local.get $addr)) (i32.const 1))))
      (else
        ;; bInvert=FALSE: restore to normal (not flashing)
        (i32.store8 (local.get $addr) (i32.const 0))))
    ;; Trigger repaint so the caption redraws with inverted active state
    (call $host_invalidate_frame (local.get $arg0))
    (if (i32.eq (local.get $arg0) (global.get $main_hwnd))
      (then (global.set $paint_pending (i32.const 1)))
      (else (call $paint_flag_set (local.get $arg0))))
    (i32.store offset=0 (global.get $reg_base) (local.get $prev))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))))

  ;; BOOL DrawAnimatedRects(HWND, int, const RECT*, const RECT*). Win98 RegEdit
  ;; passes the legacy selector 1 after mapping both pane rectangles into the
  ;; main window's client coordinates. Later headers document IDANI_CAPTION=3;
  ;; USER accepts the three legacy animation selectors and rejects everything
  ;; else. Copy each field through guest translation because a RECT may cross
  ;; adjacent guest pages whose host backing is deliberately non-contiguous.
  (func $handle_DrawAnimatedRects (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (i32.or
          (i32.eqz (call $window_handle_valid (local.get $arg0)))
          (i32.or
            (i32.or
              (i32.lt_s (local.get $arg1) (i32.const 1))
              (i32.gt_s (local.get $arg1) (i32.const 3)))
            (i32.or
              (call $ptr_range_access_bad
                (local.get $arg2) (i32.const 16) (i32.const 0))
              (call $ptr_range_access_bad
                (local.get $arg3) (i32.const 16) (i32.const 0)))))
      (then
        ;; DrawAnimatedRects has no documented GetLastError contract.
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    (i32.store offset=0 (global.get $reg_base) (call $host_draw_animated_rects
        (local.get $arg0)
        (local.get $arg1)
        (call $gl32 (local.get $arg2))
        (call $gl32 (i32.add (local.get $arg2) (i32.const 4)))
        (call $gl32 (i32.add (local.get $arg2) (i32.const 8)))
        (call $gl32 (i32.add (local.get $arg2) (i32.const 12)))
        (call $gl32 (local.get $arg3))
        (call $gl32 (i32.add (local.get $arg3) (i32.const 4)))
        (call $gl32 (i32.add (local.get $arg3) (i32.const 8)))
        (call $gl32 (i32.add (local.get $arg3) (i32.const 12)))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))))

  ;; ACCEL contains only byte/word scalar fields, so the Unicode entry point
  ;; has exactly the same public representation and ownership rules as ANSI.
  (func $handle_CreateAcceleratorTableW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (call $handle_CreateAcceleratorTableA
      (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $arg3) (local.get $arg4) (local.get $name_ptr)))

  ;; Activating ShowWindow commands change the active top-level even after an
  ;; application's hidden utility HWND consumed the one-time startup chain.
  ;; Old VCL/Inno creates its visible form as an owned top-level and constructs
  ;; the wizard only from that form's synchronous WM_ACTIVATE handler.
  (func $show_window_replaces_utility_main (param $hwnd i32) (result i32)
    (i32.and
      (i32.and
        (i32.ne (global.get $main_hwnd) (i32.const 0))
        (i32.eq (call $wnd_get_owner (local.get $hwnd)) (global.get $main_hwnd)))
      (i32.or
        (i32.le_s (call $wnd_screen_w (global.get $main_hwnd)) (i32.const 0))
        (i32.le_s (call $wnd_screen_h (global.get $main_hwnd)) (i32.const 0)))))

  ;; Successors stay on this input queue and in existing USER Z order. Do not
  ;; delegate a foreign window's activation or treat a retired row as input.
  (func $show_window_successor (param $hwnd i32) (result i32)
    (local $h i32) (local $count i32) (local $wrapped i32)
    (local.set $h (call $find_window_z_next (i32.const 0) (local.get $hwnd)))
    (loop $scan
      (if (i32.eqz (local.get $h))
        (then
          (if (local.get $wrapped) (then (return (i32.const 0))))
          (local.set $wrapped (i32.const 1))
          (local.set $h (call $find_window_z_first (i32.const 0)))))
      (if (i32.or (i32.eqz (local.get $h))
            (i32.ge_u (local.get $count) (global.get $MAX_WINDOWS)))
        (then (return (i32.const 0))))
      (if (i32.and
            (i32.and (i32.ne (local.get $h) (local.get $hwnd))
                     (call $wnd_lookup_live (local.get $h)))
            (i32.and
              (i32.eq (call $wnd_get_thread (local.get $h)) (global.get $current_thread_id))
              (i32.and
                (i32.eq (i32.and (call $wnd_get_style (local.get $h))
                                  (i32.const 0x58000000)) (i32.const 0x10000000))
                (i32.eqz (call $wnd_min_get (local.get $h))))))
        (then (return (local.get $h))))
      (local.set $h (call $find_window_z_next (i32.const 0) (local.get $h)))
      (local.set $count (i32.add (local.get $count) (i32.const 1)))
      (br $scan))
    (i32.const 0))

  (func $show_window_activate_queue (param $hwnd i32)
    (local $foreground i32) (local $generation i64)
    (local.set $generation (call $wnd_lookup_generation (local.get $hwnd)))
    (drop (call $active_window_transition (local.get $hwnd)))
    ;; Callback-selected activation/lifetime wins. Check foreground authority
    ;; after notifications too: a callback can hand it to another process.
    (if (i32.or (i32.ne (global.get $active_hwnd) (local.get $hwnd))
          (i32.or (i32.eqz (call $wnd_lookup_live (local.get $hwnd)))
            (i64.ne (local.get $generation) (call $wnd_lookup_generation (local.get $hwnd)))))
      (then (return)))
    (local.set $foreground (call $host_foreground_window))
    (if (i32.or (i32.eqz (local.get $foreground))
          (i32.eq (call $host_get_window_info (local.get $foreground) (i32.const 3))
                  (call $current_process_id)))
      (then (drop (call $host_activate_window (local.get $hwnd))))))

  (func $show_window_activate_top_level (param $hwnd i32) (param $cmd i32)
    (local $activating i32) (local $next i32)
    (local $generation i64)
    (if (i32.or (i32.eqz (call $wnd_lookup_live (local.get $hwnd)))
          (i32.or
            (i32.ne (call $wnd_get_thread (local.get $hwnd)) (global.get $current_thread_id))
            (i32.ne (i32.and (call $wnd_get_style (local.get $hwnd))
                              (i32.const 0x40000000)) (i32.const 0))))
      (then (return)))
    ;; Hiding/minimizing an inactive window must not steal a different active
    ;; window's queue. No candidate means deactivate, including focus release.
    (if (i32.and
          (i32.or (i32.eqz (local.get $cmd)) (i32.eq (local.get $cmd) (i32.const 6)))
          (i32.eq (global.get $active_hwnd) (local.get $hwnd)))
      (then
        ;; The outer WA_INACTIVE owns the successor selection. SDL calls
        ;; ShowWindow(SW_MINIMIZE) from this callback when leaving fullscreen;
        ;; sending WA_INACTIVE again recursively would never return.
        (local.set $generation (call $wnd_lookup_generation (local.get $hwnd)))
        (if (i32.and (i64.ne (local.get $generation) (i64.const 0))
              (i64.eq (local.get $generation) (global.get $active_deactivation_generation)))
          (then (return)))
        (local.set $next (call $show_window_successor (local.get $hwnd)))
        (if (local.get $next)
          (then (call $show_window_activate_queue (local.get $next)))
          (else (drop (call $active_window_transition (i32.const 0)))))
      (return)))
    (local.set $activating
      (i32.or
        (i32.or (i32.eq (local.get $cmd) (i32.const 1))
                (i32.eq (local.get $cmd) (i32.const 2)))
        (i32.or (i32.eq (local.get $cmd) (i32.const 3))
          (i32.or (i32.eq (local.get $cmd) (i32.const 5))
            (i32.or (i32.eq (local.get $cmd) (i32.const 9))
                    (i32.eq (local.get $cmd) (i32.const 10)))))))
    (if (i32.and (local.get $activating)
          (i32.or (i32.ne (local.get $cmd) (i32.const 2))
            (i32.eqz (call $ctrl_style_disabled (call $wnd_get_style (local.get $hwnd))))))
      (then
        (if (i32.ne (global.get $active_hwnd) (local.get $hwnd))
          (then
            (if (i32.eq (local.get $cmd) (i32.const 2))
              (then (call $show_window_activate_queue (local.get $hwnd)))
              (else (drop (call $activate_window_with_host (local.get $hwnd))))))
          (else
            (if (i32.eq (local.get $cmd) (i32.const 2))
              (then (call $show_window_activate_queue (local.get $hwnd)))
              (else (drop (call $host_activate_window (local.get $hwnd))))))))))

  ;; ---- TrackMouseEvent / comctl32 _TrackMouseEvent ----
  ;; USER keeps one tracking record per thread queue: the window, which of
  ;; TME_HOVER (1) and TME_LEAVE (2) are still pending, and whether the
  ;; client or the non-client area (TME_NONCLIENT 0x10) is tracked. The thread
  ;; learns the outcome as posted messages: WM_MOUSELEAVE (0x2A3) once the
  ;; mouse no longer reaches that area of the window -- moved off it, onto a
  ;; child or another window, the window hidden, capture taken elsewhere --
  ;; and WM_MOUSEHOVER (0x2A1) once it has rested in the hover rectangle for
  ;; the hover time. Each ends its half of the tracking. Delphi's VCL calls
  ;; this from every control's CM_MOUSEENTER (Game Maker 8's runner among
  ;; them); a fail-fast stub killed Spelunky Classic on the first mouse move.
  ;;
  ;; Record (stride 0x40, by guest thread id, shared memory):
  ;;   +0 flags (TME_HOVER|TME_LEAVE|TME_NONCLIENT; 0 = not tracking), plus
  ;;      the cached hit test: 0x1000 valid, bits 8-9 its $tme_cursor_inside
  ;;   +4 hwnd  +8 hover time (ms)  +12/+16 hover anchor (screen)
  ;;   +20 hover start (guest tick)
  ;;   +24 cursor, +28 tick, +32 capture HWND of the cached hit test
  ;;   +36 revision: protects a registration across synchronous host reentry
  (global $TME_HOVER_DEFAULT_MS i32 (i32.const 400))
  (global $TME_HOVER_RECT i32 (i32.const 4))
  (global $TME_LEAVE_POLL_MS i32 (i32.const 100))
  (global $TME_RECHECK_MS i32 (i32.const 50))

  (func $tme_addr (param $tid i32) (result i32)
    ;; Guest thread IDs are 1..16; slot zero is the unowned/desktop fallback.
    (if (i32.gt_u (local.get $tid) (global.get $REGFILE_THREADS))
      (then (unreachable)))
    (i32.add (global.get $TME_THREAD_STATE) (i32.shl (local.get $tid) (i32.const 6))))

  ;; SPI_GETMOUSEHOVERWIDTH (0x62) / HEIGHT (0x64) / TIME (0x66), or -1.
  (func $tme_spi_value (param $action i32) (result i32)
    (if (i32.or (i32.eq (local.get $action) (i32.const 0x62))
                (i32.eq (local.get $action) (i32.const 0x64)))
      (then (return (global.get $TME_HOVER_RECT))))
    (if (i32.eq (local.get $action) (i32.const 0x66))
      (then (return (global.get $TME_HOVER_DEFAULT_MS))))
    (i32.const -1))

  ;; Does the mouse at screen (x, y) still reach $hwnd's tracked area?
  ;; 0 = no; 1 = yes, the point is in that area; 2 = only because $hwnd holds
  ;; capture (every mouse message is its client message, wherever the point).
  (func $tme_cursor_inside (param $hwnd i32) (param $nc i32) (param $x i32) (param $y i32) (result i32)
    (local $cap i32) (local $cx i32) (local $cy i32) (local $in_client i32)
    (if (i32.eqz (call $wnd_lookup_live (local.get $hwnd))) (then (return (i32.const 0))))
    (if (i32.eqz (call $wnd_is_effectively_visible (local.get $hwnd))) (then (return (i32.const 0))))
    (local.set $cx (call $wnd_client_screen_x (local.get $hwnd)))
    (local.set $cy (call $wnd_client_screen_y (local.get $hwnd)))
    (local.set $in_client (i32.and
      (i32.and (i32.ge_s (local.get $x) (local.get $cx))
               (i32.lt_s (local.get $x) (i32.add (local.get $cx)
                 (call $wnd_client_w_for_clip (local.get $hwnd)))))
      (i32.and (i32.ge_s (local.get $y) (local.get $cy))
               (i32.lt_s (local.get $y) (i32.add (local.get $cy)
                 (call $wnd_client_h_for_clip (local.get $hwnd)))))))
    (local.set $cap (call $capture_live))
    (if (local.get $cap)
      (then
        (if (i32.or (i32.ne (local.get $cap) (local.get $hwnd))
                    (i32.ne (local.get $nc) (i32.const 0)))
          (then (return (i32.const 0))))
        (return (select (i32.const 1) (i32.const 2) (local.get $in_client)))))
    (if (i32.ne (call $wnd_window_from_point (local.get $x) (local.get $y)) (local.get $hwnd))
      (then (return (i32.const 0))))
    (if (local.get $nc)
      (then (return (i32.eqz (local.get $in_client)))))
    (local.get $in_client))

  (func $tme_post_leave (param $hwnd i32) (param $nc i32)
    (drop (call $post_queue_push (local.get $hwnd)
      (select (i32.const 0x02A2) (i32.const 0x02A3) (local.get $nc)) ;; WM_NCMOUSELEAVE / WM_MOUSELEAVE
      (i32.const 0) (i32.const 0))))

  ;; WM_MOUSEHOVER: MK_* key state, client point. WM_NCMOUSEHOVER: hit-test
  ;; code, screen point.
  (func $tme_post_hover (param $hwnd i32) (param $nc i32) (param $x i32) (param $y i32)
    (if (local.get $nc)
      (then
        (drop (call $post_queue_push (local.get $hwnd) (i32.const 0x02A0)
          (call $defwndproc_do_nchittest (local.get $hwnd) (local.get $x) (local.get $y))
          (i32.or (i32.and (local.get $x) (i32.const 0xFFFF))
                  (i32.shl (local.get $y) (i32.const 16)))))
        (return)))
    (drop (call $post_queue_push (local.get $hwnd) (i32.const 0x02A1)
      (i32.or (global.get $input_sync_mk)
        (i32.or
          (select (i32.const 0x04) (i32.const 0)   ;; MK_SHIFT
            (i32.ne (i32.and (call $host_get_key_down_state (i32.const 0x10)) (i32.const 0x8000)) (i32.const 0)))
          (select (i32.const 0x08) (i32.const 0)   ;; MK_CONTROL
            (i32.ne (i32.and (call $host_get_key_down_state (i32.const 0x11)) (i32.const 0x8000)) (i32.const 0)))))
      (i32.or
        (i32.and (i32.sub (local.get $x) (call $wnd_client_screen_x (local.get $hwnd))) (i32.const 0xFFFF))
        (i32.shl (i32.sub (local.get $y) (call $wnd_client_screen_y (local.get $hwnd))) (i32.const 16))))))

  (func $tme_changed (param $rec i32)
    (i32.store offset=36 (local.get $rec)
      (i32.add (i32.load offset=36 (local.get $rec)) (i32.const 1))))

  (func $tme_clear (param $rec i32)
    (call $tme_changed (local.get $rec))
    (i32.store (local.get $rec) (i32.const 0))
    (i32.store offset=4 (local.get $rec) (i32.const 0)))

  ;; Check this thread's tracking against the cursor now. $commit=1 posts
  ;; what is due and updates the record (GetMessage/PeekMessage); $commit=0
  ;; only answers whether a message would be posted (has_pending_message).
  (func $tme_poll (param $commit i32) (result i32)
    (local $rec i32) (local $flags i32) (local $hwnd i32) (local $nc i32)
    (local $pos i32) (local $x i32) (local $y i32) (local $in i32) (local $now i32)
    (local $cap i32)
    (local.set $rec (call $tme_addr (global.get $current_thread_id)))
    (local.set $flags (i32.load (local.get $rec)))
    (if (i32.eqz (i32.and (local.get $flags) (i32.const 3))) (then (return (i32.const 0))))
    (local.set $hwnd (i32.load offset=4 (local.get $rec)))
    (local.set $nc (i32.and (local.get $flags) (i32.const 0x10)))
    ;; A destroyed window ends tracking with nothing left to retrieve.
    (if (i32.eqz (call $wnd_lookup_live (local.get $hwnd)))
      (then
        (if (local.get $commit) (then (call $tme_clear (local.get $rec))))
        (return (i32.const 0))))
    (local.set $pos (call $cursor_screen_pos))
    (local.set $x (i32.extend16_s (local.get $pos)))
    (local.set $y (i32.shr_s (local.get $pos) (i32.const 16)))
    (local.set $now (call $host_get_ticks))
    (local.set $cap (call $capture_live))
    ;; A game loop can PeekMessage thousands of times a second while a VCL
    ;; control tracks the mouse, and the hit test asks the host for every
    ;; top-level rectangle (an RPC from a Worker). Reuse the last answer while
    ;; the cursor, capture and visibility are unchanged, for TME_RECHECK_MS.
    (if (i32.and
          (i32.and (i32.ne (i32.and (local.get $flags) (i32.const 0x1000)) (i32.const 0))
                   (i32.eq (local.get $pos) (i32.load offset=24 (local.get $rec))))
          (i32.and
            (i32.and (i32.eq (local.get $cap) (i32.load offset=32 (local.get $rec)))
                     (i32.lt_u (i32.sub (local.get $now) (i32.load offset=28 (local.get $rec)))
                               (global.get $TME_RECHECK_MS)))
            (call $wnd_is_effectively_visible (local.get $hwnd))))
      (then (local.set $in (i32.and (i32.shr_u (local.get $flags) (i32.const 8)) (i32.const 3))))
      (else
        (local.set $in (call $tme_cursor_inside (local.get $hwnd) (local.get $nc)
          (local.get $x) (local.get $y)))
        (if (local.get $commit)
          (then
            (local.set $flags (i32.or
              (i32.and (local.get $flags) (i32.const 0x13))
              (i32.or (i32.const 0x1000) (i32.shl (local.get $in) (i32.const 8)))))
            (i32.store (local.get $rec) (local.get $flags))
            (i32.store offset=24 (local.get $rec) (local.get $pos))
            (i32.store offset=28 (local.get $rec) (local.get $now))
            (i32.store offset=32 (local.get $rec) (local.get $cap))))))
    (if (i32.eqz (local.get $in))
      (then
        ;; Leaving ends hover tracking too: USER drops the whole record.
        (if (local.get $commit)
          (then
            (call $tme_clear (local.get $rec))
            (if (i32.and (local.get $flags) (i32.const 2))
              (then (call $tme_post_leave (local.get $hwnd) (local.get $nc))))))
        (return (i32.ne (i32.and (local.get $flags) (i32.const 2)) (i32.const 0)))))
    (if (i32.eqz (i32.and (local.get $flags) (i32.const 1))) (then (return (i32.const 0))))
    ;; Hover: the cursor must rest inside a TME_HOVER_RECT-sized rectangle
    ;; centred on where the wait began; leaving it starts the wait again there.
    (if (i32.or (i32.ne (local.get $in) (i32.const 1))
          (i32.or
            (call $tme_hover_axis_out (i32.sub (local.get $x) (i32.load offset=12 (local.get $rec))))
            (call $tme_hover_axis_out (i32.sub (local.get $y) (i32.load offset=16 (local.get $rec))))))
      (then
        (if (local.get $commit)
          (then
            (i32.store offset=12 (local.get $rec) (local.get $x))
            (i32.store offset=16 (local.get $rec) (local.get $y))
            (i32.store offset=20 (local.get $rec) (local.get $now))))
        (return (i32.const 0))))
    (if (i32.lt_u (i32.sub (local.get $now) (i32.load offset=20 (local.get $rec)))
                  (i32.load offset=8 (local.get $rec)))
      (then (return (i32.const 0))))
    (if (local.get $commit)
      (then
        (local.set $flags (i32.and (local.get $flags) (i32.const -2)))
        (if (i32.and (local.get $flags) (i32.const 2))
          (then (call $tme_changed (local.get $rec))
                (i32.store (local.get $rec) (local.get $flags)))
          (else (call $tme_clear (local.get $rec))))
        (call $tme_post_hover (local.get $hwnd) (local.get $nc) (local.get $x) (local.get $y))))
    (i32.const 1))

  ;; Is a cursor offset $d from the hover anchor past half the hover
  ;; rectangle? -W <= 2d <= W, as one unsigned range test.
  (func $tme_hover_axis_out (param $d i32) (result i32)
    (i32.gt_u (i32.add (i32.shl (local.get $d) (i32.const 1)) (global.get $TME_HOVER_RECT))
              (i32.shl (global.get $TME_HOVER_RECT) (i32.const 1))))

  ;; next_timer_due_ms fold: when this thread's tracking next needs a look.
  ;; A hover is due at its deadline. Leaving needs no input to this thread
  ;; (the mouse may move onto another program's window), so it is polled.
  (func $tme_due_ms (param $best i32) (result i32)
    (local $rec i32) (local $flags i32) (local $due i32) (local $elapsed i32)
    (local.set $rec (call $tme_addr (global.get $current_thread_id)))
    (local.set $flags (i32.load (local.get $rec)))
    (if (i32.eqz (i32.and (local.get $flags) (i32.const 3))) (then (return (local.get $best))))
    (local.set $due (global.get $TME_LEAVE_POLL_MS))
    (if (i32.and (local.get $flags) (i32.const 1))
      (then
        (local.set $elapsed (i32.sub (call $host_get_ticks) (i32.load offset=20 (local.get $rec))))
        (local.set $elapsed
          (select (i32.const 0)
            (i32.sub (i32.load offset=8 (local.get $rec)) (local.get $elapsed))
            (i32.ge_u (local.get $elapsed) (i32.load offset=8 (local.get $rec)))))
        (if (i32.or (i32.eqz (i32.and (local.get $flags) (i32.const 2)))
                    (i32.lt_u (local.get $elapsed) (local.get $due)))
          (then (local.set $due (local.get $elapsed))))))
    (if (i32.or (i32.lt_s (local.get $best) (i32.const 0))
                (i32.lt_u (local.get $due) (local.get $best)))
      (then (return (local.get $due))))
    (local.get $best))

  ;; A destroyed window's tracking ends on whichever thread held it.
  (func $tme_window_destroyed (param $hwnd i32)
    (local $tid i32) (local $rec i32)
    (if (i32.eqz (local.get $hwnd)) (then (return)))
    (block $done (loop $scan
      (br_if $done (i32.gt_u (local.get $tid) (global.get $REGFILE_THREADS)))
      (local.set $rec (call $tme_addr (local.get $tid)))
      (if (i32.eq (i32.load offset=4 (local.get $rec)) (local.get $hwnd))
        (then (call $tme_clear (local.get $rec))))
      (local.set $tid (i32.add (local.get $tid) (i32.const 1)))
      (br $scan))))

  ;; TrackMouseEvent(LPTRACKMOUSEEVENT) -> BOOL. Shared by user32 and the
  ;; comctl32 _TrackMouseEvent forwarder.
  (func $tme_track (param $ptr i32) (result i32)
    (local $flags i32) (local $hwnd i32) (local $nc i32) (local $req i32)
    (local $rec i32) (local $cur i32) (local $pos i32) (local $x i32) (local $y i32)
    (local $hover i32) (local $revision i32) (local $generation i64)
    (local $inside i32) (local $now i32)
    (local.set $rec (call $tme_addr (global.get $current_thread_id)))
    ;; cbSize must be sizeof(TRACKMOUSEEVENT).
    (if (i32.or (i32.eqz (local.get $ptr))
                (i32.ne (call $gl32 (local.get $ptr)) (i32.const 16)))
      (then
        (global.set $last_error (i32.const 87)) ;; ERROR_INVALID_PARAMETER
        (return (i32.const 0))))
    (local.set $flags (call $gl32 (i32.add (local.get $ptr) (i32.const 4))))
    ;; TME_QUERY: the current tracking, in the caller's struct.
    (if (i32.and (local.get $flags) (i32.const 0x40000000))
      (then
        (local.set $cur (i32.load (local.get $rec)))
        (if (i32.eqz (i32.and (local.get $cur) (i32.const 3)))
          (then (local.set $cur (i32.const 0))))
        (local.set $cur (i32.and (local.get $cur) (i32.const 0x13)))
        (call $gs32 (i32.add (local.get $ptr) (i32.const 4)) (local.get $cur))
        (call $gs32 (i32.add (local.get $ptr) (i32.const 8))
          (select (i32.load offset=4 (local.get $rec)) (i32.const 0) (local.get $cur)))
        (call $gs32 (i32.add (local.get $ptr) (i32.const 12))
          (select (i32.load offset=8 (local.get $rec)) (i32.const 0)
            (i32.and (local.get $cur) (i32.const 1))))
        (return (i32.const 1))))
    (if (i32.and (local.get $flags) (i32.const 0x3FFFFFEC))
      (then
        (global.set $last_error (i32.const 1004)) ;; ERROR_INVALID_FLAGS
        (return (i32.const 0))))
    (local.set $hwnd (call $gl32 (i32.add (local.get $ptr) (i32.const 8))))
    (if (i32.eqz (call $wnd_lookup_live (local.get $hwnd)))
      (then
        (global.set $last_error (i32.const 1400)) ;; ERROR_INVALID_WINDOW_HANDLE
        (return (i32.const 0))))
    (local.set $generation (call $wnd_lookup_generation (local.get $hwnd)))
    (local.set $revision (i32.load offset=36 (local.get $rec)))
    (local.set $hover (call $gl32 (i32.add (local.get $ptr) (i32.const 12))))
    (local.set $nc (i32.and (local.get $flags) (i32.const 0x10)))
    (local.set $req (i32.and (local.get $flags) (i32.const 3)))
    (local.set $cur (i32.load (local.get $rec)))
    ;; TME_CANCEL: drop the named halves of a matching tracking.
    (if (i32.lt_s (local.get $flags) (i32.const 0))
      (then
        (if (i32.and
              (i32.and (i32.ne (i32.and (local.get $cur) (i32.const 3)) (i32.const 0))
                       (i32.eq (i32.load offset=4 (local.get $rec)) (local.get $hwnd)))
              (i32.eq (i32.and (local.get $cur) (i32.const 0x10)) (local.get $nc)))
          (then
            (local.set $cur (i32.and (local.get $cur) (i32.xor (local.get $req) (i32.const -1))))
            (if (i32.and (local.get $cur) (i32.const 3))
              (then (call $tme_changed (local.get $rec))
                    (i32.store (local.get $rec) (local.get $cur)))
              (else (call $tme_clear (local.get $rec))))))
        (return (i32.const 1))))
    (local.set $pos (call $cursor_screen_pos))
    (local.set $x (i32.extend16_s (local.get $pos)))
    (local.set $y (i32.shr_s (local.get $pos) (i32.const 16)))
    ;; USER only tracks the window the mouse is in. For any other the leave
    ;; has already happened: post it now and leave the current tracking be.
    (local.set $inside (call $tme_cursor_inside (local.get $hwnd) (local.get $nc)
      (local.get $x) (local.get $y)))
    (local.set $now (call $host_get_ticks))
    ;; Geometry and clock imports may synchronously cancel/rearm tracking or
    ;; retire and numerically reuse the window. A completed nested operation
    ;; wins; this outer request cannot publish into that newer state.
    (if (i32.or
          (i32.ne (local.get $revision) (i32.load offset=36 (local.get $rec)))
          (i32.or (i32.eqz (call $wnd_lookup_live (local.get $hwnd)))
            (i64.ne (local.get $generation) (call $wnd_lookup_generation (local.get $hwnd)))))
      (then (return (i32.const 1))))
    (if (i32.eqz (local.get $inside))
      (then
        (if (i32.and (local.get $req) (i32.const 2))
          (then (call $tme_post_leave (local.get $hwnd) (local.get $nc))))
        (return (i32.const 1))))
    ;; The mouse is here, so it has left any other tracked window or area.
    (if (i32.and (i32.ne (i32.and (local.get $cur) (i32.const 3)) (i32.const 0))
          (i32.or (i32.ne (i32.load offset=4 (local.get $rec)) (local.get $hwnd))
                  (i32.ne (i32.and (local.get $cur) (i32.const 0x10)) (local.get $nc))))
      (then
        (if (i32.and (local.get $cur) (i32.const 2))
          (then (call $tme_post_leave (i32.load offset=4 (local.get $rec))
            (i32.and (local.get $cur) (i32.const 0x10)))))
        (local.set $cur (i32.const 0))))
    (local.set $cur (i32.or (i32.and (local.get $cur) (i32.const 3)) (local.get $req)))
    (if (i32.eqz (local.get $cur))
      (then (call $tme_clear (local.get $rec)) (return (i32.const 1))))
    (call $tme_changed (local.get $rec))
    (i32.store (local.get $rec) (i32.or (local.get $cur) (local.get $nc)))
    (i32.store offset=4 (local.get $rec) (local.get $hwnd))
    (if (i32.and (local.get $req) (i32.const 1))
      (then
        (i32.store offset=8 (local.get $rec)
          (select (global.get $TME_HOVER_DEFAULT_MS) (local.get $hover)
            (i32.eq (local.get $hover) (i32.const -1)))) ;; HOVER_DEFAULT
        (i32.store offset=12 (local.get $rec) (local.get $x))
        (i32.store offset=16 (local.get $rec) (local.get $y))
        (i32.store offset=20 (local.get $rec) (local.get $now))))
    (i32.const 1))

  ;; TrackMouseEvent (user32) -- 1 arg stdcall
  (func $handle_TrackMouseEvent (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $tme_track (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  ;; _TrackMouseEvent (comctl32) -- forwards to user32 TrackMouseEvent
  (func $handle__TrackMouseEvent (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (call $handle_TrackMouseEvent (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3) (local.get $arg4) (local.get $name_ptr)))
