#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

mkdir -p "$ROOT/assets/snake/head/frames" "$ROOT/assets/audio"

cat > "$ROOT/assets/snake/body.draw.json" <<'EOF'
{"width":32,"height":32,"background":"transparent","actions":"body.actions.json","preview":"body.png","layers":"body.layers.json"}
EOF
cat > "$ROOT/assets/snake/corner.draw.json" <<'EOF'
{"width":32,"height":32,"background":"transparent","actions":"corner.actions.json","preview":"corner.png","layers":"corner.layers.json"}
EOF
cat > "$ROOT/assets/snake/tail.draw.json" <<'EOF'
{"width":32,"height":32,"background":"transparent","actions":"tail.actions.json","preview":"tail.png","layers":"tail.layers.json"}
EOF
cat > "$ROOT/assets/snake/head/draw-sheet.config.json" <<'EOF'
{"width":32,"height":32,"background":"transparent","frames":[0,1,2,3],"actions":"actions.json","preview":"frames/{frame}.png","layers":"layers.json"}
EOF

cat > "$ROOT/assets/audio/eat.sfx.json" <<'EOF'
{"sample_rate":44100,"channels":"stereo","max_duration_ms":1200,"seed":7,"actions":"eat.ops.json","preview":"eat.preview.png","wav":"eat.wav"}
EOF
cat > "$ROOT/assets/audio/combo.sfx.json" <<'EOF'
{"sample_rate":44100,"channels":"stereo","max_duration_ms":1500,"seed":11,"actions":"combo.ops.json","preview":"combo.preview.png","wav":"combo.wav"}
EOF
cat > "$ROOT/assets/audio/death.sfx.json" <<'EOF'
{"sample_rate":44100,"channels":"stereo","max_duration_ms":2200,"seed":19,"actions":"death.ops.json","preview":"death.preview.png","wav":"death.wav"}
EOF
cat > "$ROOT/assets/audio/music.music.json" <<'EOF'
{"sample_rate":44100,"channels":"stereo","max_duration_ms":24000,"seed":31,"actions":"music.ops.json","preview":"music.preview.png","wav":"music.wav","mid":"music.mid","instrument_bank":""}
EOF

cd "$ROOT/assets/snake"

draw --config body.draw.json init
draw --config body.draw.json fill-rect --x 0 --y 10 --width 32 --height 12 --color '#2fd07a33'
draw --config body.draw.json fill-rect --x 3 --y 8 --width 26 --height 16 --color '#2fd07a'
draw --config body.draw.json fill-rect --x 5 --y 10 --width 22 --height 12 --color '#54f199'
draw --config body.draw.json fill-rect --x 0 --y 13 --width 32 --height 6 --color '#2fd07a'
draw --config body.draw.json line --x0 6 --y0 11 --x1 10 --y1 16 --color '#1c8f54'
draw --config body.draw.json line --x0 12 --y0 11 --x1 16 --y1 16 --color '#1c8f54'
draw --config body.draw.json line --x0 18 --y0 11 --x1 22 --y1 16 --color '#1c8f54'
draw --config body.draw.json line --x0 24 --y0 11 --x1 27 --y1 15 --color '#1c8f54'
draw --config body.draw.json fill-rect --x 5 --y 8 --width 1 --height 16 --color '#74ffb0aa'
draw --config body.draw.json fill-rect --x 26 --y 8 --width 1 --height 16 --color '#1d8d55aa'

draw --config corner.draw.json init
draw --config corner.draw.json fill-rect --x 3 --y 8 --width 11 --height 16 --color '#2fd07a'
draw --config corner.draw.json fill-rect --x 8 --y 18 --width 16 --height 11 --color '#2fd07a'
draw --config corner.draw.json fill-rect --x 5 --y 10 --width 7 --height 12 --color '#54f199'
draw --config corner.draw.json fill-rect --x 10 --y 20 --width 12 --height 7 --color '#54f199'
draw --config corner.draw.json fill-circle --cx 12 --cy 20 --r 8 --color '#2fd07a'
draw --config corner.draw.json fill-circle --cx 12 --cy 20 --r 5 --color '#54f199'
draw --config corner.draw.json line --x0 6 --y0 11 --x1 10 --y1 15 --color '#1c8f54'
draw --config corner.draw.json line --x0 13 --y0 20 --x1 18 --y1 24 --color '#1c8f54'
draw --config corner.draw.json fill-rect --x 3 --y 8 --width 1 --height 16 --color '#74ffb0aa'
draw --config corner.draw.json fill-rect --x 8 --y 28 --width 16 --height 1 --color '#1d8d55aa'

draw --config tail.draw.json init
draw --config tail.draw.json fill-rect --x 3 --y 10 --width 20 --height 12 --color '#2fd07a'
draw --config tail.draw.json fill-rect --x 5 --y 12 --width 15 --height 8 --color '#54f199'
draw --config tail.draw.json line --x0 22 --y0 10 --x1 28 --y1 15 --color '#2fd07a'
draw --config tail.draw.json line --x0 22 --y0 21 --x1 28 --y1 16 --color '#2fd07a'
draw --config tail.draw.json line --x0 20 --y0 12 --x1 26 --y1 15 --color '#54f199'
draw --config tail.draw.json line --x0 20 --y0 19 --x1 26 --y1 16 --color '#54f199'
draw --config tail.draw.json fill-rect --x 3 --y 10 --width 1 --height 12 --color '#74ffb0aa'

cd "$ROOT/assets/snake/head"

draw-sheet --config draw-sheet.config.json init

for frame in 0 1 2 3; do
  draw-sheet --config draw-sheet.config.json --frame "$frame" fill-rect --x 2 --y 9 --width 24 --height 14 --color '#5ef38c'
  draw-sheet --config draw-sheet.config.json --frame "$frame" fill-rect --x 5 --y 11 --width 17 --height 10 --color '#88ffb3'
  draw-sheet --config draw-sheet.config.json --frame "$frame" fill-rect --x 24 --y 11 --width 4 --height 10 --color '#5ef38c'
  draw-sheet --config draw-sheet.config.json --frame "$frame" fill-circle --cx 6 --cy 16 --r 7 --color '#5ef38c'
  draw-sheet --config draw-sheet.config.json --frame "$frame" fill-circle --cx 9 --cy 16 --r 5 --color '#88ffb3'
  draw-sheet --config draw-sheet.config.json --frame "$frame" fill-circle --cx 9 --cy 14 --r 2 --color '#0b0e14'
  draw-sheet --config draw-sheet.config.json --frame "$frame" set-pixel --x 9 --y 14 --color '#e6edf3'
done

draw-sheet --config draw-sheet.config.json --frame 0 fill-rect --x 17 --y 17 --width 9 --height 2 --color '#0b0e14'
draw-sheet --config draw-sheet.config.json --frame 0 fill-rect --x 17 --y 19 --width 6 --height 1 --color '#1b2c25'
draw-sheet --config draw-sheet.config.json --frame 1 fill-rect --x 17 --y 18 --width 9 --height 2 --color '#0b0e14'
draw-sheet --config draw-sheet.config.json --frame 1 line --x0 17 --y0 17 --x1 24 --y1 15 --color '#0b0e14'
draw-sheet --config draw-sheet.config.json --frame 1 line --x0 17 --y0 20 --x1 24 --y1 22 --color '#0b0e14'
draw-sheet --config draw-sheet.config.json --frame 2 fill-rect --x 16 --y 18 --width 11 --height 2 --color '#0b0e14'
draw-sheet --config draw-sheet.config.json --frame 2 line --x0 17 --y0 16 --x1 26 --y1 12 --color '#0b0e14'
draw-sheet --config draw-sheet.config.json --frame 2 line --x0 17 --y0 21 --x1 26 --y1 25 --color '#0b0e14'
draw-sheet --config draw-sheet.config.json --frame 3 fill-rect --x 17 --y 17 --width 9 --height 2 --color '#0b0e14'
draw-sheet --config draw-sheet.config.json --frame 3 fill-rect --x 17 --y 19 --width 7 --height 1 --color '#1b2c25'

cd "$ROOT/assets/audio"

sfx-synth --config eat.sfx.json init
sfx-synth --config eat.sfx.json add-voice --name ping --wave square --freq 920 --gain -7 --dur 110
sfx-synth --config eat.sfx.json set-envelope --voice ping --env punch
sfx-synth --config eat.sfx.json set-pitch --voice ping --slide-to 1320 --over 90
sfx-synth --config eat.sfx.json add-voice --name sparkle --wave triangle --freq 1520 --gain -14 --start 18 --dur 90
sfx-synth --config eat.sfx.json set-envelope --voice sparkle --env pluck
sfx-synth --config eat.sfx.json add-delay --bus master --time 85 --feedback 0.18
sfx-synth --config eat.sfx.json render

sfx-synth --config combo.sfx.json init
sfx-synth --config combo.sfx.json add-voice --name rise --wave saw --freq 620 --gain -9 --dur 220
sfx-synth --config combo.sfx.json set-envelope --voice rise --env punch
sfx-synth --config combo.sfx.json set-pitch --voice rise --slide-to 1180 --over 180
sfx-synth --config combo.sfx.json add-voice --name bell --wave triangle --freq 1240 --gain -16 --start 35 --dur 200
sfx-synth --config combo.sfx.json set-envelope --voice bell --attack 0 --decay 90 --sustain 0.35 --release 180
sfx-synth --config combo.sfx.json add-reverb --bus master --size 0.24 --mix 0.16
sfx-synth --config combo.sfx.json render

sfx-synth --config death.sfx.json init
sfx-synth --config death.sfx.json add-voice --name fall --wave saw --freq 310 --gain -8 --dur 520
sfx-synth --config death.sfx.json set-envelope --voice fall --attack 0 --decay 120 --sustain 0.45 --release 380
sfx-synth --config death.sfx.json set-pitch --voice fall --slide-to 68 --over 520
sfx-synth --config death.sfx.json add-voice --name hiss --wave noise --gain -20 --start 40 --dur 320
sfx-synth --config death.sfx.json set-envelope --voice hiss --env pluck
sfx-synth --config death.sfx.json add-filter --bus master --type lowpass --cutoff 1200 --sweep-to 240 --over 520 --resonance 0.8
sfx-synth --config death.sfx.json add-delay --bus master --time 130 --feedback 0.28
sfx-synth --config death.sfx.json render

music --config music.music.json init
music --config music.music.json set-tempo --bpm 108
music --config music.music.json set-time-signature --num 4 --den 4
music --config music.music.json define-track --name pulse --instrument square
music --config music.music.json define-track --name bass --instrument triangle
music --config music.music.json define-track --name air --instrument sine
music --config music.music.json set-track-fx --track pulse --gain -16 --pan 0.08 --reverb 0.08 --env gate
music --config music.music.json set-track-fx --track bass --gain -11 --pan -0.04 --reverb 0.02 --env punch
music --config music.music.json set-track-fx --track air --gain -20 --pan -0.18 --reverb 0.22 --env swell

for t in 0 1 2 3 4 5 6 7; do
  base=$((t * 2))
  music --config music.music.json add-note --track bass --pitch C3 --t "$base" --dur 1.5 --velocity 94
  music --config music.music.json add-note --track bass --pitch G2 --t "$(awk "BEGIN{print $base+1.5}")" --dur 0.5 --velocity 80
done

music --config music.music.json add-note --track pulse --pitch C5 --t 0 --dur 0.5 --velocity 84
music --config music.music.json add-note --track pulse --pitch G4 --t 0.5 --dur 0.5 --velocity 68
music --config music.music.json add-note --track pulse --pitch D5 --t 1.5 --dur 0.5 --velocity 80
music --config music.music.json add-note --track pulse --pitch A4 --t 2 --dur 0.5 --velocity 68
music --config music.music.json add-note --track pulse --pitch E5 --t 3 --dur 0.5 --velocity 80
music --config music.music.json add-note --track pulse --pitch D5 --t 3.5 --dur 0.5 --velocity 74
music --config music.music.json add-note --track pulse --pitch C5 --t 4 --dur 0.5 --velocity 84
music --config music.music.json add-note --track pulse --pitch G4 --t 4.5 --dur 0.5 --velocity 68
music --config music.music.json add-note --track pulse --pitch D5 --t 5.5 --dur 0.5 --velocity 80
music --config music.music.json add-note --track pulse --pitch A4 --t 6 --dur 0.5 --velocity 68
music --config music.music.json add-note --track pulse --pitch E5 --t 7 --dur 0.5 --velocity 80
music --config music.music.json add-note --track pulse --pitch G5 --t 7.5 --dur 0.5 --velocity 86
music --config music.music.json add-note --track pulse --pitch C5 --t 8 --dur 0.5 --velocity 84
music --config music.music.json add-note --track pulse --pitch G4 --t 8.5 --dur 0.5 --velocity 68
music --config music.music.json add-note --track pulse --pitch D5 --t 9.5 --dur 0.5 --velocity 80
music --config music.music.json add-note --track pulse --pitch A4 --t 10 --dur 0.5 --velocity 68
music --config music.music.json add-note --track pulse --pitch E5 --t 11 --dur 0.5 --velocity 80
music --config music.music.json add-note --track pulse --pitch D5 --t 11.5 --dur 0.5 --velocity 74
music --config music.music.json add-note --track pulse --pitch C5 --t 12 --dur 0.5 --velocity 84
music --config music.music.json add-note --track pulse --pitch G4 --t 12.5 --dur 0.5 --velocity 68
music --config music.music.json add-note --track pulse --pitch D5 --t 13.5 --dur 0.5 --velocity 80
music --config music.music.json add-note --track pulse --pitch A4 --t 14 --dur 0.5 --velocity 68
music --config music.music.json add-note --track pulse --pitch E5 --t 15 --dur 0.5 --velocity 80
music --config music.music.json add-note --track pulse --pitch G5 --t 15.5 --dur 0.5 --velocity 86

music --config music.music.json add-note --track air --pitch C4 --t 0 --dur 4 --velocity 48
music --config music.music.json add-note --track air --pitch E4 --t 4 --dur 4 --velocity 52
music --config music.music.json add-note --track air --pitch D4 --t 8 --dur 4 --velocity 50
music --config music.music.json add-note --track air --pitch G4 --t 12 --dur 4 --velocity 54
music --config music.music.json render
