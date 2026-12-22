"""Render the launch video: frames from stage.html, music and effects synthesised here.
Usage: python render.py <shots_dir> <voice_dir> <out.mp4> [--stills t1,t2,...]"""
import json, math, subprocess, sys, pathlib
import numpy as np, soundfile as sf, imageio_ffmpeg
from playwright.sync_api import sync_playwright

here = pathlib.Path(__file__).parent
shots, vo, out = (pathlib.Path(a).resolve() for a in sys.argv[1:4])
FPS, SR = 30, 48000
lengths = json.loads((vo / "lengths.json").read_text())

BPM = 100
BEAT = 60 / BPM
# scene: (voice delay, tail after the voice)
PLAN = {"hook": (.3, .5), "two": (.15, .6), "problem": (.2, .9), "reveal": (.35, 1.0), "question": (.2, .9),
        "once": (.25, .5), "again": (.1, .6), "recur": (.1, .7), "teacher": (.2, 1.0), "ai": (.3, 1.3),
        "real": (.2, 1.3), "sim": (.25, 1.0), "close": (.3, 2.0)}
scenes, t = [], 0.0
for sid, (delay, tail) in PLAN.items():
    dur = math.ceil((delay + lengths[sid] + tail) / BEAT) * BEAT      # every cut lands on a beat
    scenes.append({"id": sid, "start": round(t, 3), "dur": round(dur, 3), "vo": delay}); t += dur
total = t
print("length", round(total, 1), "s")
for s in scenes:
    print(f"  {s['id']:9} {s['start']:6.1f}  {s['dur']:.1f}")


def phrases(path):
    """Start time of each spoken phrase: speech that follows a pause."""
    a, sr = sf.read(path)
    step = sr // 100
    loud = [np.abs(a[i:i + step]).max() > .02 for i in range(0, len(a), step)]
    starts, quiet = [], 99
    for k, on in enumerate(loud):
        if on:
            if quiet >= 14:
                starts.append(k / 100)
            quiet = 0
        else:
            quiet += 1
    return starts


cfg = {"scenes": scenes, "meta": json.loads((shots / "meta.json").read_text()), "shots": shots.as_uri(),
       "phr": {s["id"]: phrases(vo / f"{s['id']}.wav") for s in scenes}}
fonts = here.parents[1] / "site/fonts"
face = "".join(f'@font-face{{font-family:"Atkinson Next";src:url("{(fonts / f"atkinson-hyperlegible-next-{n}-wght-normal.woff2").as_uri()}");'
               f'font-weight:200 800{r}}}' for n, r in [("latin", ""), ("latin-ext", ";unicode-range:U+0100-02BA")])
page_file = shots / "stage.html"
page_file.write_text((here / "stage.html").read_text(encoding="utf-8").replace(
    "<body>", f"<style>{face}</style><body><script>window.CFG={json.dumps(cfg)}</script>"), encoding="utf-8")


def open_stage(p):
    b = p.chromium.launch(args=["--allow-file-access-from-files"])
    pg = b.new_page(viewport={"width": 1920, "height": 1080})
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(page_file.as_uri()); pg.wait_for_load_state("networkidle")
    loaded = pg.evaluate("async()=>{await Promise.all([...document.fonts].map(f=>f.load()));"
                         "await Promise.all([...document.images].map(i=>i.decode()));"
                         "return [...document.fonts].filter(f=>f.status==='loaded').length}")
    if errors or not loaded:
        sys.exit(f"stage error: {errors or 'font did not load'}")
    return b, pg, errors


with sync_playwright() as p:
    b, pg, errors = open_stage(p)
    cues = pg.evaluate("window.CUES")
    if "--stills" in sys.argv:
        for spec in sys.argv[sys.argv.index("--stills") + 1].split(","):
            sid, _, off = spec.partition(":")
            pg.evaluate("T=>render(T)", next(s["start"] for s in scenes if s["id"] == sid) + float(off))
            pg.screenshot(path=str(shots / f"still_{sid}_{off}.jpg"), quality=88, type="jpeg")
        if errors:
            sys.exit(f"stage error: {errors[:3]}")
        sys.exit(0)

# ---------------------------------------------------------------- audio
# Sparse on purpose: a tick and a low note for the problem; a soft beat, a bass and a
# two-note figure once Recall arrives. Effects are pen, highlighter, click and thud.
n = int(total * SR) + SR
rng = np.random.default_rng(7)
start = {s["id"]: s["start"] for s in scenes}


def add(buf, at, sig, gain=1.0):
    i = int(at * SR); j = min(len(buf), i + len(sig))
    if i >= 0 and j > i:
        buf[i:j] += sig[:j - i] * gain


def clock(dur):
    return np.arange(int(dur * SR)) / SR


def key(freq, dur=1.2):
    """A soft piano-like note."""
    x = clock(dur)
    y = sum(a * np.sin(2 * np.pi * freq * k * x) * np.exp(-x * d) for k, a, d in [(1, 1, 3), (2, .35, 5), (3, .12, 8)])
    return y * np.minimum(1, x / .006) * np.minimum(1, (dur - x) / .1)


def noise(dur, smooth=1, high=False):
    y = rng.standard_normal(int(dur * SR))
    if smooth > 1:
        y = np.convolve(y, np.ones(smooth) / smooth, "same")
    return np.diff(y, prepend=0) if high else y


def kick():
    x = clock(.25)
    return np.sin(2 * np.pi * (50 * x + 55 / 30 * (1 - np.exp(-x * 30)))) * np.exp(-x * 16)


def wood(freq=900):
    x = clock(.06)
    return np.sin(2 * np.pi * freq * x) * np.exp(-x * 90)


def effect(kind):
    if kind == "pen":
        x = clock(.28)
        return noise(.28, 3, True) * np.sin(np.pi * x / .28) * (.6 + .4 * np.sin(2 * np.pi * 34 * x)), .35
    if kind == "hl":
        x = clock(.4)
        return noise(.4, 9) * np.sin(np.pi * x / .4) ** 2, .5
    if kind == "wipe":
        x = clock(.6)
        return noise(.6, 30) * np.sin(np.pi * x / .6) ** 2, .55
    if kind == "thud":
        x = clock(.25)
        return kick() + noise(.25, 6) * np.exp(-x * 60) * .7, .34
    if kind == "click":
        return wood(2000), .28
    return wood(1300), .13          # tick


hz = lambda midi: 440 * 2 ** ((midi - 69) / 12)
music = np.zeros(n)
reveal, real, close = start["reveal"], start["real"], start["close"]
BAR = 4 * BEAT
# before Recall: ticking and a low D
for i in range(int(round(reveal / BEAT)) - 1):      # the last beat before the reveal is silent
    add(music, i * BEAT, wood(700 if i % 4 else 1000), .09 if i % 4 else .13)
    if i % 4 == 0:
        add(music, i * BEAT, key(hz(38), BAR), .2)
        add(music, i * BEAT, key(hz(53), BAR), .05)
# after: C, Am, F, G
chords = [(36, [64, 67]), (33, [64, 69]), (29, [65, 69]), (31, [62, 67])]
beats = int(round((total - reveal) / BEAT))
for i in range(beats):
    at = reveal + i * BEAT
    root, top = chords[(i // 4) % 4]
    calm = real - .01 <= at < close - .01          # real numbers and simulation: no drums
    if at >= total - 3.2:
        break
    if i % 4 == 0:
        add(music, at, key(hz(root), BAR), .26)
        add(music, at, key(hz(root + 12), BAR), .08)
    if i % 4 in (0, 2):
        add(music, at, key(hz(top[i % 4 // 2]), 1.4), .09)
        if not calm:
            add(music, at, kick(), .2)
    elif not calm:
        add(music, at, wood(1100), .07)
    if calm:
        add(music, at, wood(700), .04)
for m, g in [(36, .26), (48, .12), (64, .1), (67, .09), (72, .08)]:
    add(music, total - 3.2, key(hz(m), 3.2), g)
for i, m in enumerate([60, 67, 72]):
    add(music, reveal + i * .1, key(hz(m), 2.0), .12)

fx = np.zeros(n)
for sid, at, kind in cues:
    sig, gain = effect(kind)
    add(fx, start[sid] + at, sig, gain)

voice = np.zeros(n)
for s in scenes:
    a, sr = sf.read(vo / f"{s['id']}.wav")
    a = np.interp(np.arange(0, len(a), sr / SR), np.arange(len(a)), a)
    add(voice, s["start"] + s["vo"], a)
voice *= .8 / np.max(np.abs(voice))

# duck the music under the voice
speaking = np.convolve((np.abs(voice) > .02).astype(float), np.ones(SR // 3) / (SR // 3), "same")
duck = 1 - .5 * np.clip(speaking * 3, 0, 1)
fade = np.minimum(1, (total * SR - np.arange(n)) / (SR * .8)).clip(0, 1)
mix = voice + (music * duck * .8 + fx * .55) * fade
mix = np.tanh(mix * 1.1)[: int(total * SR)]
audio = shots / "mix.wav"
sf.write(audio, np.stack([mix, mix], 1), SR)

# ---------------------------------------------------------------- frames
with sync_playwright() as p:
    b, pg, errors = open_stage(p)
    out.parent.mkdir(parents=True, exist_ok=True)
    ff = subprocess.Popen(
        [imageio_ffmpeg.get_ffmpeg_exe(), "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", str(FPS),
         "-i", "-", "-i", str(audio), "-c:v", "libx264", "-preset", "slow", "-crf", "19",
         "-vf", "scale=in_range=pc:out_range=tv,format=yuv420p", "-color_range", "tv",
         "-af", "loudnorm=I=-15:TP=-1.5", "-ar", "48000", "-c:a", "aac", "-b:a", "192k",
         "-movflags", "+faststart", "-shortest", str(out)], stdin=subprocess.PIPE)
    for i in range(int(total * FPS)):
        pg.evaluate("T=>render(T)", i / FPS)
        ff.stdin.write(pg.screenshot(type="jpeg", quality=94))
    ff.stdin.close()
    if ff.wait():
        sys.exit("ffmpeg failed")
    if errors:
        sys.exit(f"stage error: {errors[:3]}")
print("wrote", out)
