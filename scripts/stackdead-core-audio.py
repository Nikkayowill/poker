"""The recorded and synthesized basics of StackDead's sound: reloads, hits, kills, ricochets, heartbeats,
the alarm, menu clicks, the death sting, the dry click and the weapon swap, plus the footsteps and pickups
from stackdead_foley.py.

Run: python3 scripts/stackdead-core-audio.py --src <folder with the downloads> [--out public/stackdead/audio]

The folder given to --src holds the unpacked CC0 downloads (see public/stackdead/audio/CREDITS.md
for where each came from):
  kenney/...    Kenney's impact and interface sounds (via Godot mirrors)
  oga/...       small OpenGameArt packs (heartbeats, alarm, reloads)

The guns, knife and gore are built by stackdead-sound-revamp.py, and the zombies, music and farm sounds by
stackdead-audio.py. Sound effects come out as 16-bit mono WAV (no encoder delay, so a shot lands on the
frame it is fired). Adds its names to manifest.json without dropping anyone else's.
"""
import argparse, json, os, subprocess, sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import stackdead_foley

SR = 44100
rng = np.random.default_rng(7)


def decode(path, sr=SR):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", "1", "-ar", str(sr), "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)


def lowpass(x, hz, order=2):
    return sosfilt(butter(order, hz, "lowpass", fs=SR, output="sos"), x)


def highpass(x, hz, order=2):
    return sosfilt(butter(order, hz, "highpass", fs=SR, output="sos"), x)


def bandpass(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], "bandpass", fs=SR, output="sos"), x)


def peak_to(x, db):
    p = np.abs(x).max()
    return x * (10 ** (db / 20) / p) if p > 0 else x


def fade(x, ins=0.0005, outs=0.02):
    x = x.copy()
    i, o = int(ins * SR), int(outs * SR)
    if i:
        x[:i] *= np.linspace(0, 1, i)
    if o:
        x[-o:] *= np.linspace(1, 0, o)
    return x


def trim_silence(x, thresh=0.01):
    idx = np.where(np.abs(x) > thresh * np.abs(x).max())[0]
    return x[idx[0] : idx[-1] + 1] if len(idx) else x


def write(out, name, x):
    x = np.clip(x, -1, 1)
    wavfile.write(os.path.join(out, f"{name}.wav"), SR, (x * 32767).astype(np.int16))


def noise(n):
    return rng.standard_normal(n)


def synth_dead():
    n = int(2.0 * SR)
    t = np.arange(n) / SR
    drop = np.sin(2 * np.pi * np.cumsum(220 * np.exp(-t / 0.5) + 40) / SR) * np.exp(-t / 0.7)
    thump = np.sin(2 * np.pi * 50 * t) * np.exp(-t / 0.25)
    rumble = lowpass(noise(n), 300) * np.exp(-t / 0.6) * 0.6
    return peak_to(fade(drop * 0.6 + thump + rumble, 0.0005, 0.2), -3)


def synth_empty():
    n = int(0.09 * SR)
    t = np.arange(n) / SR
    return peak_to(fade(bandpass(noise(n), 1500, 6000) * np.exp(-t / 0.008) + 0.5 * np.sin(2 * np.pi * 1800 * t) * np.exp(-t / 0.01), 0.0002, 0.01), -8)


def synth_swap():
    n = int(0.2 * SR)
    x = np.zeros(n)
    for at, f in ((0.0, 1400), (0.075, 900)):
        s = int(at * SR)
        m = int(0.06 * SR)
        t = np.arange(m) / SR
        x[s : s + m] += bandpass(noise(m), f, f * 3) * np.exp(-t / 0.012) + 0.4 * np.sin(2 * np.pi * f * 0.7 * t) * np.exp(-t / 0.01)
    return peak_to(fade(x, 0.0002, 0.02), -7)


# ------------------------------------------------------------------ build

def build_sfx(src, out):
    kenney = os.path.join(src, "kenney")
    imp = os.path.join(kenney, "kenney-impact-sounds-for-godot", "addons", "kenney impact sounds")
    ui = os.path.join(kenney, "kenney-interface-sounds", "addons", "kenney_interface_sounds")
    oga = os.path.join(src, "oga")
    made = []

    def save(name, x):
        write(out, name, x)
        made.append(name)

    # Reloads and handling.
    reload_pistol = decode(os.path.join(oga, "reload.wav"))
    save("reload-pistol", peak_to(fade(trim_silence(reload_pistol), 0.001, 0.05), -4))
    save("reload-smg", peak_to(fade(trim_silence(decode(os.path.join(oga, "assaultreload.wav"))), 0.001, 0.05), -4))
    save("reload-shotgun", peak_to(fade(trim_silence(decode(os.path.join(oga, "sg", "ShotgunSounds", "Shell in Chamber.mp3"))), 0.001, 0.05), -4))
    save("shotgun-rack", peak_to(fade(trim_silence(decode(os.path.join(oga, "sg", "ShotgunSounds", "Rack.mp3"))), 0.001, 0.05), -5))
    save("empty-click", synth_empty())
    save("swap", synth_swap())

    # Bodies, hits and ricochets from Kenney's impact set.
    def impact(name, n):
        return trim_silence(decode(os.path.join(imp, f"{name}_{n:03d}.ogg")))

    for i in range(2):
        save(f"hit-enemy-{i + 1}", peak_to(fade(impact("impact_punch_medium", i), 0.0005, 0.04), -4))
        save(f"hit-player-{i + 1}", peak_to(fade(impact("impact_punch_heavy", i), 0.0005, 0.05), -2))
        save(f"kill-{i + 1}", peak_to(fade(impact("impact_soft_heavy", i), 0.0005, 0.06), -3))
    for i in range(3):
        save(f"ricochet-{i + 1}", peak_to(fade(highpass(impact("impact_metal_light", i), 400), 0.0005, 0.05), -6))
    # Footsteps and loot sounds are made in code (scripts/stackdead_foley.py); the Kenney footsteps were bright clicks.
    made += stackdead_foley.build(out)

    save("dead", synth_dead())
    save("alarm", peak_to(fade(trim_silence(decode(os.path.join(oga, "alarm.ogg"))), 0.001, 0.05), -6))

    # Heartbeats, seamless loops.
    save("heart-slow", peak_to(decode(os.path.join(oga, "heart_slow.wav")), -3))
    save("heart-fast", peak_to(decode(os.path.join(oga, "heart_fast.wav")), -3))

    # Menu feedback.
    save("ui-click", peak_to(trim_silence(decode(os.path.join(ui, "click_002.wav"))), -6))
    save("ui-confirm", peak_to(trim_silence(decode(os.path.join(ui, "confirmation_002.wav"))), -5))
    save("ui-back", peak_to(trim_silence(decode(os.path.join(ui, "back_002.wav"))), -6))
    return made


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True)
    ap.add_argument("--out", default="public/stackdead/audio")
    args = ap.parse_args()
    os.makedirs(args.out, exist_ok=True)
    names = build_sfx(args.src, args.out)
    path = os.path.join(args.out, "manifest.json")
    manifest = json.load(open(path)) if os.path.exists(path) else {"sfx": [], "music": []}
    manifest["sfx"] = sorted(set(manifest["sfx"]) | set(names))
    with open(path, "w") as f:
        json.dump(manifest, f, indent=2)
    print(f"{len(names)} sounds")


main()
