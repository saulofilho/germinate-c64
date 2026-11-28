; HELLO BORDER — Phase 0 test (not the intro).
; Flashes the border and plays a "thump" on every beat, using the Kernal's 60 Hz IRQ.
; Assemble: 64tass --cbm-prg -o build/hello.prg src/hello.asm

        * = $0801
        .word basend, 2026          ; BASIC line: 2026 SYS2061
        .null $9e, format("%d", start)
basend  .word 0

start   sei
        lda #<irq
        sta $0314
        lda #>irq
        sta $0315
        lda #$0f
        sta $d418                   ; max volume
        lda #$09
        sta $d405                   ; voice 1: attack 0, decay 9
        cli
        jmp *                       ; everything else happens in the IRQ

irq     dec cnt
        bne done
        lda #32                     ; 32 frames = ~112 bpm at 60 Hz
        sta cnt
        inc $d020                   ; next border colour
        lda #$10
        sta $d404                   ; triangle, gate off
        lda $d020
        and #$0f
        ora #$04
        sta $d401                   ; pitch follows the colour
        lda #$11
        sta $d404                   ; gate on: "thump"
done    jmp $ea31                   ; continue into the Kernal's normal IRQ

cnt     .byte 1
