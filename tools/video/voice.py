"""Generate the voiceover offline with Kokoro. Usage: python voice.py <model_dir> <outdir>"""
import json, sys, pathlib
import soundfile as sf
from kokoro_onnx import Kokoro

model, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
tts = Kokoro(str(model / "kokoro-v1.0.onnx"), str(model / "voices-v1.0.bin"))
lengths = {}
for line in json.loads((pathlib.Path(__file__).parent / "script.json").read_text(encoding="utf-8")):
    audio, sr = tts.create(line["say"], voice="af_heart", speed=1.0, lang="en-us")
    sf.write(out / f"{line['id']}.wav", audio, sr)
    lengths[line["id"]] = round(len(audio) / sr, 2)
(out / "lengths.json").write_text(json.dumps(lengths))
print(lengths, "total", round(sum(lengths.values()), 1))
