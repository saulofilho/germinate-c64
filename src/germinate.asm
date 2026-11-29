; GERMINATE — 256-byte C64 intro
; Phase 1: clock, kick and zabumba bass on voice 1, filter that opens with the bars.
; Assemble: make  (64tass --cbm-prg)
;
; Timing: the Kernal's CIA timer fires the IRQ at 60 Hz. One sixteenth note
; lasts STEPFR frames (9 frames = 100 bpm). A bar is 16 sixteenths and the
; piece is 32 bars long, then it starts over.
;
; Voice 1 plays the zabumba groove 3+3+2 on every half bar (sixteenths 0, 3, 6):
;   - sixteenth 0: kick = triangle that starts high and falls onto the bass note
;   - sixteenths 3 and 6: bass = sawtooth on the bar's note (only in the
;     sections where the bass plays)
; The filter cutoff rises with the bar number, so the sound "opens" over time.

STEPFR  = 9                     ; frames per sixteenth
KICKHI  = $28                   ; kick start pitch (high byte, ~600 Hz)

sid     = $d400
v1flo   = sid + 0
v1fhi   = sid + 1
v1ctrl  = sid + 4
v1ad    = sid + 5
fcuthi  = sid + $16
fres    = sid + $17
fmodevol = sid + $18

        * = $0801
        .word basend, 2026      ; BASIC line: 2026 SYS2061
        .null $9e, format("%d", start)
basend  .word 0

start   sei
        lda #<irq
        sta $0314
        lda #>irq
        sta $0315
        lda #$0a
        sta v1ad                ; voice 1: attack 0, decay 10, sustain 0
        lda #$f1
        sta fres                ; filter resonance 15, voice 1 through the filter
        lda #$1f
        sta fmodevol            ; low-pass, volume 15
        cli
        jmp *                   ; visuals will go here (Phase 3)

; ---------------------------------------------------------------- IRQ, 60 Hz
irq
        ; kick sweep, every frame: kfh = bfh + (kfh - bfh) / 2
        lda kfh
        sec
        sbc bfh
        lsr
        clc
        adc bfh
        sta kfh
        sta v1fhi

        dec fcnt
        bne out
        lda #STEPFR
        sta fcnt

        ; ---- a new sixteenth
        inc step
        lda step
        and #15
        bne +
        inc bar                 ; new bar
        lda bar
        and #31
        sta bar
        asl
        asl
        adc #$08
        sta fcuthi              ; cutoff = 8 + 4 * bar
+
        lda bar
        and #3
        tax
        lda basslo,x
        sta v1flo
        lda basshi,x
        sta bfh

        lda step
        and #7
        beq kick
        cmp #3
        beq bass
        cmp #6
        bne out

bass    lda bar                 ; section = bar / 4
        lsr
        lsr
        cmp #2                  ; SEED and SPROUT: no bass
        bcc out
        cmp #6                  ; DROUGHT: no bass
        beq out
        lda bfh
        sta kfh                 ; no sweep: straight onto the note
        ldx #$20                ; sawtooth
        bne trig

kick    lda #KICKHI
        sta kfh
        ldx #$10                ; triangle

trig    stx v1ctrl              ; gate off ...
        inx
        stx v1ctrl              ; ... and on again: restart the envelope

out     jmp $ea7e               ; acknowledge CIA 1 and return (same in Open ROMs)

; ---------------------------------------------------------------- data
; bass notes per bar (bar & 3): D2, D2, C2, G2, PAL frequency values
basslo  .byte <1250, <1250, <1114, <1669
basshi  .byte >1250, >1250, >1114, >1669

fcnt    .byte 1
step    .byte $ff               ; the first increment lands on 0
bar     .byte $ff               ; ... and so does this one
kfh     .byte 0
bfh     .byte 0
