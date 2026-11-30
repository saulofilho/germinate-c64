; GERMINATE — 256-byte C64 intro
; Phase 2: kick + zabumba bass (voice 1), LFSR melody (voice 2), 8-section
; script, filter that opens over the piece. Assemble: make  (64tass --cbm-prg)
;
; Timing: the Kernal's CIA timer fires the IRQ at 60 Hz. One sixteenth lasts
; STEPFR frames (9 frames = 100 bpm). A 9-bit counter `pos` (pos0 + bit 0 of
; pos1) counts the 512 sixteenths of the piece: 32 bars of 16, in 8 sections
; of 4 bars. Derived values:
;   sixteenth in the half bar = pos & 7
;   bar & 3                   = (pos >> 4) & 3
;   section                   = pos >> 6        (0..7)
;   filter cutoff             = pos >> 1        (rises over the whole piece,
;                                                closed again when it loops)
;
; Voice 1, zabumba groove 3+3+2 on each half bar (sixteenths 0, 3, 6):
;   0: kick = triangle from ~600 Hz that falls halfway to the bass note
;      every frame;  3 and 6: sawtooth bass (not in SEED, SPROUT, DROUGHT).
;   The low-pass cutoff starts closed, so the first kicks are muffled.
;   Bass notes per bar: D2 D2 C2 B1, a falling line.
;
; Voice 2, melody: an 8-bit Galois LFSR (taps $B8) is clocked every
; sixteenth; its low 3 bits pick a note of D mixolydian (0 = rest), its low
; nibble sets the pulse width, so the timbre changes from note to note. At the
; start of every 2 bars the LFSR is reseeded with the section's seed, so each
; section plays its 2-bar phrase twice. SEED's seed is 0: the LFSR stays 0
; and the melody is silent. From FLOWER on, an octave up. Seeds were picked
; with tools/seeds.py.
;
; Visuals: the screen stays as it is (every blank cell is character $20), but
; the VIC-II font is moved to RAM at $3800, so character $20 is drawn from
; the 8 bytes at $3900. Each sixteenth writes one row of that glyph, bottom
; to top over each half bar, from a tiny cellular automaton (g = (g<<1) ^ g,
; rule 102, a leaning Sierpinski triangle) fed by the LFSR. So all 1000 cells
; sprout together, in time with the zabumba. The border colour is the section.
;
; Size tricks so far:
;   - variables in zero page; the counters start at 0 ("work, then count")
;   - the IRQ routine sits at $xx31, like the Kernal's $ea31, so installing
;     it is a single write to the vector's high byte (atomic, no sei/cli)
;   - melody notes are frequency high bytes only (~15 Hz steps): near D5
;     that is within 14 cents, and `asl` gives an exact octave
;   - one value does three jobs: $08 is the IRQ's high byte and both voices'
;     attack/decay; $1f is the filter mode/volume and the VIC memory setup
;   - each section's seed also encodes the melody waveform (bits 4-6) and
;     whether the bass plays (bit 7)

STEPFR  = 9                     ; frames per sixteenth
KICKHI  = $28                   ; kick start pitch (high byte, ~600 Hz)

sid     = $d400
v1flo   = sid + 0
v1fhi   = sid + 1
v1ctrl  = sid + 4
v1ad    = sid + 5
v2fhi   = sid + 8
v2pwhi  = sid + 10
v2ctrl  = sid + 11
v2ad    = sid + 12
fcuthi  = sid + $16
fres    = sid + $17
fmodevol = sid + $18

; zero page ($f8-$fa: RS-232 pointers, unused; $fb-$fe: free for programs)
glyph   = $f8                   ; the automaton row
pos0    = $f9                   ; sixteenth counter, low byte
pos1    = $fa                   ; ... bit 0 is bit 8 of the counter
fcnt    = $c6                   ; frame countdown to the next sixteenth: the
                                ; Kernal's keyboard-buffer count, 0 right after
                                ; RUN; the IRQ skips the keyboard scan, so it
                                ; is ours from then on
lfsr    = $fc
kfh     = $fd                   ; voice 1 current pitch (high byte)
BASSHI  = 4                     ; high byte shared by every bass note (D2 C2 B1)

        * = $0801
        .word basend, 2026      ; BASIC line: 2026 SYS2061
        .null $9e, format("%d", start)
basend  .word 0

start   jsr $e544               ; clear the screen (Open ROMs has it too)
        lda #0                  ; the counter starts at 0; glyph, LFSR and
        sta pos0                ; pitch need no init: sixteenth 0 is a
        sta pos1                ; downbeat that reseeds and replants them
        lda #$f1
        sta fres                ; resonance 15, voice 1 through the filter
        lda #$1f
        sta fmodevol            ; low-pass, volume 15 ...
        sta $d018               ; ... and screen $0400, font $3800
        lda #>irq               ; = $08:
        sta v1ad                ; both voices: attack 0, decay 8 (300 ms)
        sta v2ad
        sta $0315               ; IRQ vector: $ea31 -> irq (low bytes match)
        bne *                   ; all the work happens in the IRQ

        .fill $0831 - *, 0      ; padding up to $0831

; ---------------------------------------------------------------- IRQ, 60 Hz
irq     .cerror (irq & $ff) != $31, "irq must start at $xx31"
        dec fcnt
        bpl +
        jsr tick                ; a new sixteenth
+
        ; ---- every frame: kick sweep, kfh = (kfh + BASSHI) / 2
        lda kfh
        adc #BASSHI             ; (carry is random: at most 1/2 off, inaudible)
        ror
        sta kfh
        sta v1fhi
        jmp $ea7e               ; acknowledge CIA 1 and return (Open ROMs too)

; ---------------------------------------------------------------- a sixteenth
tick    lda #STEPFR - 1
        sta fcnt

        ; ---- cutoff and section from the counter
        lda pos1
        lsr                     ; carry = bit 8
        lda pos0
        ror                     ; A = pos >> 1
        sta fcuthi              ; closed at the start: the heartbeat opens up
        lsr
        lsr
        lsr
        lsr
        lsr
        tax                     ; X = section (pos >> 6)
        stx $d020               ; border colour = section

        ; ---- reseed at the start of every 2 bars
        lda pos0
        and #31
        bne +
        lda seeds,x
        sta lfsr
+
        ; ---- melody, voice 2
        lda lfsr
        lsr
        bcc +
        eor #$b8
+       sta lfsr
        sta v2pwhi              ; pulse width from the LFSR's low nibble
        and #7
        beq visual              ; 0 = rest
        tay
        lda notes-1,y
        cpx #5                  ; FLOWER, DROUGHT, FRUIT: an octave up
        bcc +
        asl
+       sta v2fhi
        lda seeds,x
        and #$70                ; waveform bits of the seed
        sta v2ctrl              ; gate off ...
        ora #1
        sta v2ctrl              ; ... and on: pluck

        ; ---- visuals: one row of glyph $20 per sixteenth, bottom to top
; Y = 7 on the half-bar downbeat: the melody plants a seed, the LFSR's two
; middle bits (lfsr & $18), one or two dots or none. Every other sixteenth
; grows the next row up by rule 90, g = (g << 1) ^ (g >> 1): an upright,
; symmetric Sierpinski tree. Rows are stored one higher ($38ff,y), so the
; glyph's bottom row stays empty, and the outer columns are masked off: each
; of the 1000 cells holds a separate tree with a gap around it (picked from
; the visual study, docs/variants.json: variant F).
visual  lda pos0
        and #7
        eor #7
        tay
        lda glyph
        asl
        lsr glyph
        eor glyph               ; rule 90: (g<<1) ^ (g>>1)
        cpy #7
        bne +
        lda lfsr
        and #$18
+       sta glyph
        and #$7e
        sta $38ff,y

        ; ---- bass line, voice 1
; Y is still 7 - (sixteenth & 7): sixteenths 0, 3, 6 are Y = 7, 4, 1
bassline
        cpy #7
        beq kick
        cpy #4
        beq bass
        cpy #1
        bne count

bass    lda seeds,x             ; bit 7 of the section's seed: bass on
        bpl count
        lda pos0
        lsr
        lsr
        lsr
        lsr
        and #3
        tay                     ; Y = bar & 3
        lda basslo,y
        sta v1flo               ; (the kick's tail keeps the last bass note)
        lda #BASSHI
        sta kfh                 ; no sweep: straight onto the note
        ldy #$20                ; sawtooth
        bne trig

kick    lda #KICKHI
        sta kfh
        ldy #$10                ; triangle

trig    sty v1ctrl              ; gate off ...
        iny
        sty v1ctrl              ; ... and on: restart the envelope

count   inc pos0
        bne +
        inc pos1
+       rts

; ---------------------------------------------------------------- data
; bass notes per bar (bar & 3): D2, D2, C2, B1, a falling line. All four
; PAL frequency values share the high byte 4, so only the low bytes are stored.
basslo  .byte <1250, <1250, <1114, <1051
        .cerror (>1250 != BASSHI) || (>1114 != BASSHI) || (>1051 != BASSHI)

; melody: D5 E5 F#5 A5 B5 C6 D6 as frequency high bytes (x 15.03 Hz)
notes   .byte 39, 44, 49, 59, 66, 70, 78

; per section: LFSR seed of its 2-bar phrase. Its bits also steer the
; section: bits 4-6 are the melody waveform ($10 triangle, $40 pulse,
; $20 sawtooth) and bit 7 turns the bass on. Picked with tools/seeds.py.
;               SEED SPROUT ROOT STEM LEAF FLOWER DROUGHT FRUIT
seeds   .byte $00, $13,  $98, $c2, $c4, $a2,   $48,    $ae
