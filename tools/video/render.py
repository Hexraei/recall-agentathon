"""Render the launch video: frames from stage.html, music and effects synthesised here.
Usage: python render.py <shots_dir> <voice_dir> <out.mp4> [--stills t1,t2,...]"""
import json, subprocess, sys, pathlib
import numpy as np, soundfile as sf, imageio_ffmpeg
from playwright.sync_api import sync_playwright

here = pathlib.Path(__file__).parent
shots, vo, out = (pathlib.Path(a).resolve() for a in sys.argv[1:4])
FPS, SR = 30, 48000
lengths = json.loads((vo / "lengths.json").read_text())

# scene: (voice delay, minimum length)
PLAN = {"hook": (.7, 4.0), "two": (.2, 6.2), "reveal": (.5, 4.6), "first": (.3, 10), "again": (.1, 3.0),
        "recur": (.9, 7.8), "teacher": (.3, 4.4), "live": (.3, 9.6), "checks": (.3, 6.8),
        "real": (.3, 8.4), "sim": (.3, 10.4), "cta": (.3, 8.0)}
scenes, t = [], 0.0
for sid, (delay, least) in PLAN.items():
    dur = max(least, delay + lengths[sid] + .5)
    scenes.append({"id": sid, "start": round(t, 3), "dur": round(dur, 3), "vo": delay}); t += dur
total = t
print("length", round(total, 1), "s")

cfg = {"scenes": scenes, "meta": json.loads((shots / "meta.json").read_text()), "shots": shots.as_uri()}
page_file = shots / "stage.html"
page_file.write_text((here / "stage.html").read_text(encoding="utf-8").replace(
    "<body>", f"<script>window.CFG={json.dumps(cfg)}</script><body>"), encoding="utf-8")

# ---------------------------------------------------------------- audio
n = int(total * SR) + SR
rng = np.random.default_rng(7)
start = {s["id"]: s["start"] for s in scenes}

def add(buf, at, sig, gain=1.0):
    i = int(at * SR); j = min(len(buf), i + len(sig))
    if j > i:
        buf[i:j] += sig[:j - i] * gain

def tone(freq, dur, attack=.01, release=.3, harmonics=(1, .3, .1)):
    x = np.arange(int(dur * SR)) / SR
    y = sum(a * np.sin(2 * np.pi * freq * (k + 1) * x) for k, a in enumerate(harmonics))
    env = np.minimum(1, x / attack) * np.minimum(1, (dur - x) / release)
    return y * np.clip(env, 0, 1)

def pluck(freq):
    x = np.arange(int(.5 * SR)) / SR
    return (np.sin(2 * np.pi * freq * x) + .25 * np.sin(4 * np.pi * freq * x)) * np.exp(-x * 9) * np.minimum(1, x / .004)

hz = lambda midi: 440 * 2 ** ((midi - 69) / 12)
music = np.zeros(n)
BEAT = 60 / 96
BAR = BEAT * 4
minor = [[50, 57, 60, 65], [46, 53, 57, 62]]                         # the problem
major = [[48, 55, 64, 71], [45, 52, 60, 67], [41, 53, 57, 64], [43, 55, 59, 62]]   # the product
reveal = start["reveal"]
k = 0
at = 0.0
while at < total:
    bright = at >= reveal - .05
    chord = major[k % 4] if bright else minor[k % 2]
    length = min(BAR, (reveal - at) if not bright else BAR)
    for m in chord:
        add(music, at, tone(hz(m), length + .6, .5, .7), .05)
        add(music, at, tone(hz(m) * 1.003, length + .6, .5, .7, (1,)), .03)
    if bright:
        add(music, at, tone(hz(chord[0] - 12), BAR, .02, .5, (1, .2)), .13)
        for i in range(8):
            add(music, at + i * BEAT / 2, pluck(hz(chord[[1, 2, 3, 2][i % 4]] + 12)), .045 if i % 2 == 0 else .028)
        if at >= start["first"] - .1 and at < start["cta"]:
            for i in range(4):
                x = np.arange(int(.18 * SR)) / SR
                add(music, at + i * BEAT, np.sin(2 * np.pi * (48 + 60 * np.exp(-x * 35)) * x) * np.exp(-x * 22), .16)
                hat = rng.standard_normal(int(.05 * SR)); hat = np.diff(hat, prepend=0) * np.exp(-np.arange(len(hat)) / SR * 90)
                add(music, at + i * BEAT + BEAT / 2, hat, .022)
    at = reveal if (not bright and at + BAR >= reveal) else at + BAR
    k = 0 if (not bright and at == reveal) else k + 1

def whoosh():
    d = int(.45 * SR); noise = rng.standard_normal(d)
    low = np.convolve(noise, np.ones(40) / 40, "same")
    return low * np.sin(np.linspace(0, np.pi, d)) ** 3

def click():
    x = np.arange(int(.05 * SR)) / SR
    return np.sin(2 * np.pi * 1900 * x) * np.exp(-x * 160)

def thud():
    x = np.arange(int(.4 * SR)) / SR
    return np.sin(2 * np.pi * (70 + 90 * np.exp(-x * 20)) * x) * np.exp(-x * 9)

fx = np.zeros(n)
for s in scenes[1:]:
    add(fx, s["start"] - .22, whoosh(), .35)
for sid, t_ in [("first", 2.4), ("recur", 1.3), ("teacher", 1.7), ("live", 1.6)]:
    add(fx, start[sid] + t_, click(), .25)
for sid, t_ in [("hook", .8), ("two", 2.6), ("checks", 2.4)]:
    add(fx, start[sid] + t_, thud(), .4)
for i, m in enumerate([72, 76, 79, 84]):
    add(fx, reveal + .25 + i * .09, tone(hz(m), 1.6, .005, 1.4), .07)
add(fx, start["live"] + 3.0, tone(hz(84), .8, .005, .7), .09)

voice = np.zeros(n)
for s in scenes:
    a, sr = sf.read(vo / f"{s['id']}.wav")
    a = np.interp(np.arange(0, len(a), sr / SR), np.arange(len(a)), a)
    add(voice, s["start"] + s["vo"], a)
voice *= .8 / np.max(np.abs(voice))

# duck the music under the voice
speaking = np.convolve((np.abs(voice) > .02).astype(float), np.ones(SR // 3) / (SR // 3), "same")
duck = 1 - .55 * np.clip(speaking * 3, 0, 1)
fade = np.minimum(1, np.minimum(np.arange(n) / (SR * .8), (total * SR - np.arange(n)) / (SR * 2.0))).clip(0, 1)
mix = voice + (music * duck * .85 + fx * .6) * fade
mix = np.tanh(mix * 1.1)[: int(total * SR)]
audio = shots / "mix.wav"
sf.write(audio, np.stack([mix, mix], 1), SR)

# ---------------------------------------------------------------- frames
with sync_playwright() as p:
    b = p.chromium.launch(args=["--allow-file-access-from-files"])
    pg = b.new_page(viewport={"width": 1920, "height": 1080})
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(page_file.as_uri()); pg.wait_for_load_state("networkidle")
    if errors:
        sys.exit(f"stage error: {errors}")
    if "--stills" in sys.argv:
        for spec in sys.argv[sys.argv.index("--stills") + 1].split(","):
            sid, _, off = spec.partition(":")
            pg.evaluate("T=>render(T)", start[sid] + float(off))
            pg.screenshot(path=str(shots / f"still_{sid}_{off}.jpg"), quality=85, type="jpeg")
        sys.exit(0)
    out.parent.mkdir(parents=True, exist_ok=True)
    ff = subprocess.Popen(
        [imageio_ffmpeg.get_ffmpeg_exe(), "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", str(FPS),
         "-i", "-", "-i", str(audio), "-c:v", "libx264", "-preset", "slow", "-crf", "21", "-pix_fmt", "yuv420p",
         "-af", "loudnorm=I=-15:TP=-1.5", "-ar", "48000", "-c:a", "aac", "-b:a", "192k",
         "-movflags", "+faststart", "-shortest", str(out)], stdin=subprocess.PIPE)
    for i in range(int(total * FPS)):
        pg.evaluate("T=>render(T)", i / FPS)
        ff.stdin.write(pg.screenshot(type="jpeg", quality=93))
    ff.stdin.close()
    if ff.wait():
        sys.exit("ffmpeg failed")
    if errors:
        sys.exit(f"stage error: {errors[:3]}")
print("wrote", out)
