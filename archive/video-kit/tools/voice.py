"""Voice-over of a client video: Chatterbox Multilingual (local, free), 23 languages incl. FR NL EN ES PT IT.

Input JSON: {"lang": "fr", "lines": [{"text": "...", "out": "path/line-1.wav"}, ...], "exaggeration": 0.6}
Writes one WAV per line (silence trimmed) and prints a JSON list of durations in seconds.
The voice is the model's built-in narrator (no cloning of a real person). Chatterbox marks its audio with an
inaudible watermark (machine-readable marking, EU AI Act art. 50); the caption also says "voix générée par IA".

Usage: <venv python> voice.py <in.json>
"""
import json
import sys
from pathlib import Path

import torch
import torchaudio as ta
from chatterbox.mtl_tts import ChatterboxMultilingualTTS

job = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
lang = job.get("lang", "fr")
ex = float(job.get("exaggeration", 0.6))
device = "cuda" if torch.cuda.is_available() else "cpu"
model = ChatterboxMultilingualTTS.from_pretrained(device=device)

durations = []
for i, line in enumerate(job["lines"]):
    torch.manual_seed(1000 + i)
    wav = model.generate(line["text"], language_id=lang, exaggeration=ex, cfg_weight=0.5)[0]
    loud = (wav.abs() > 0.01).nonzero()
    a = max(0, int(loud[0]) - int(0.03 * model.sr)) if len(loud) else 0
    b = min(wav.shape[-1], int(loud[-1]) + int(0.08 * model.sr)) if len(loud) else wav.shape[-1]
    out = Path(line["out"])
    out.parent.mkdir(parents=True, exist_ok=True)
    ta.save(str(out), wav[a:b].unsqueeze(0).cpu(), model.sr)
    durations.append(round((b - a) / model.sr, 3))
    print(f"line {i + 1}: {durations[-1]:.2f} s", file=sys.stderr)

print(json.dumps(durations))
