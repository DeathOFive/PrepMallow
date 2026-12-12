// SPDX-License-Identifier: GPL-3.0-only
// JNI arguments: env, class, model buffer, activations, output, offset, blocks, rows.
// Q8_0 row blocks: f16 scale and 32 signed bytes. Activations use f32 scales.
.text
.global Java_com_saaimsohail_prepmallow_PieModel_rows
.type Java_com_saaimsohail_prepmallow_PieModel_rows,%function
Java_com_saaimsohail_prepmallow_PieModel_rows:
 stp x29,x30,[sp,#-80]!
 stp x19,x20,[sp,#16]
 stp x21,x22,[sp,#32]
 stp x23,x24,[sp,#48]
 stp x25,x26,[sp,#64]
 mov x19,x0
 mov x20,x3
 mov x21,x4
 mov w22,w5
 mov w23,w6
 mov w24,w7
 ldr x25,[x0]
 ldr x25,[x25,#1840]
 mov x1,x2
 blr x25
 cbz x0,3f
 add x26,x0,x22
 mov x0,x19
 mov x1,x20
 blr x25
 cbz x0,3f
 mov x20,x0
 mov x0,x19
 mov x1,x21
 blr x25
 cbz x0,3f
1:
 mov x1,x20
 mov w2,w23
 fmov s0,wzr
2:
 ldr h1,[x26],#2
 ldr s2,[x1],#4
 ldp q3,q4,[x26],#32
 ldp q5,q6,[x1],#32
 fcvt s1,h1
 smull v7.8h,v3.8b,v5.8b
 smull2 v16.8h,v3.16b,v5.16b
 smull v17.8h,v4.8b,v6.8b
 smull2 v18.8h,v4.16b,v6.16b
 fmul s1,s1,s2
 saddlp v7.4s,v7.8h
 sadalp v7.4s,v16.8h
 sadalp v7.4s,v17.8h
 sadalp v7.4s,v18.8h
 addv s7,v7.4s
 scvtf s7,s7
 fmadd s0,s7,s1,s0
 subs w2,w2,#1
 b.ne 2b
 str s0,[x0],#4
 subs w24,w24,#1
 b.ne 1b
 mov w0,#1
3:
 ldp x19,x20,[sp,#16]
 ldp x21,x22,[sp,#32]
 ldp x23,x24,[sp,#48]
 ldp x25,x26,[sp,#64]
 ldp x29,x30,[sp],#80
 ret
