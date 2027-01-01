#!/usr/bin/env bash
# Run from the repo root with the WAV directory from Micah Fischer's Seasons Music Pack.
set -eu
src=${1:?Pass the WAV directory}
out=public/audio/stackacres/seasons
mkdir -p "$out"
# Constant gain per track preserves dynamics and keeps the mix near -31 LUFS.
encode() {
  local name=$1 gain=$2
  shift 2
  ffmpeg -nostdin -loglevel error -y "$@" -af "volume=${gain}dB" -map_metadata -1 \
    -c:a libmp3lame -b:a 160k "$out/$name.mp3"
}
encode rainy-day -12 -i "$src/01 Rainy Day (Loop).wav"
encode rainy-day-fx -12 -i "$src/01 Rainy Day + FX (Loop).wav"
encode cozy-store -14 -i "$src/02 Cozy Store (Loop).wav"
encode beach-day -13.5 -i "$src/03 Beach Day (Loop).wav"
encode sunny-day -13 -i "$src/04 Sunny Day (Loop).wav"
encode late-night -14 -i "$src/05 Late Night (Loop).wav"
encode waiting -13.5 -i "$src/06 Waiting (Loop).wav"
encode early-morning -14 -i "$src/08 Early Morning (Loop).wav"
# Equal-length halves (1,443,273 samples each). Loop the second half in Web Audio.
ffmpeg -nostdin -loglevel error -y -i "$src/07 Wintry Forest (Intro).wav" \
  -i "$src/07 Wintry Forest (Loop).wav" -filter_complex '[0:a][1:a]concat=n=2:v=0:a=1,volume=-14dB' \
  -map_metadata -1 -c:a libmp3lame -b:a 160k "$out/wintry-forest.mp3"

# Homecoming is clocked by the soundtrack. Fit Early Morning to the 1,418-frame
# film at 24 fps, then mix in the door, stop bell, porch chime and 16 footfalls.
inputs=(-i "$src/08 Early Morning (Loop).wav")
graph='[0:a]aresample=48000,atempo=0.961,volume=-13dB,apad,atrim=end_sample=2836000,afade=t=in:d=1,afade=t=out:st=56:d=3[score];'
mix='[score]'
count=1
cue() {
  local frame=$1 sample=$2 gain=$3
  inputs+=(-i "public/audio/stackacres/sfx/cozy/$sample.mp3")
  graph+="[${count}:a]aresample=48000,volume=${gain}dB,adelay=$((frame*2000))S:all=1[c$count];"
  mix+="[c$count]"
  count=$((count+1))
}
cue 112 item-collect-5 -6
cue 247 door-open-1 -12
cue 333 door-close-1 -14
cue 1259 item-collect-5 -8
# LANDINGS in lib/stackacres/arrival-timing.ts
cue 276 step-wood-1 -10
cue 291 step-wood-2 -10
cue 306 step-dirt-1 -9
cue 321 step-dirt-2 -9
for frame in 522 534 546 558 570 582 594 606; do
  cue "$frame" "step-dirt-$((1+(frame-522)/12%5))" -10
done
for frame in 540 552 564 576; do
  cue "$frame" "step-dirt-$((1+(frame-540)/12))" -13
done
ffmpeg -nostdin -loglevel error -y "${inputs[@]}" \
  -filter_complex "${graph}${mix}amix=inputs=$count:duration=first:normalize=0" \
  -map_metadata -1 -c:a libmp3lame -b:a 192k public/stackacres/films/arrival-seasons.mp3
