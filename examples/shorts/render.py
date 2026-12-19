"""Render the study locally with independently timed captions and one AAC bed."""

import argparse
import hashlib
import html
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import time

import numpy
import PIL
from art import FONTS, W, H, draw
from score import SAMPLE_RATE, score

HERE = Path(__file__).resolve().parent
ENCODER = HERE.parents[1] / "renderer"
sys.path.insert(0, str(ENCODER))
from server import package  # noqa: E402

FPS, BLOCK, FRAMES = 30, 60, 540


def timeline(cues):
    """Expand cue intervals for precise cache keys. Cue starts are inclusive."""
    frames = []
    previous = -1
    for cue in cues:
        start, text = cue["start"], cue["text"]
        if type(start) is not int or not previous < start < FRAMES:
            raise ValueError("Use increasing start frames in 0..539")
        if (
            not isinstance(text, str)
            or not text.strip()
            or len(text) > 38
            or not text.isprintable()
        ):
            raise ValueError("Use a single printable caption line of 1–38 characters")
        frames.extend([frames[-1] if frames else None] * (start - len(frames)))
        frames.append({"start": start, "text": text})
        previous = start
    frames.extend([frames[-1] if frames else None] * (FRAMES - len(frames)))
    return frames


def webvtt(cues):
    def timestamp(n):
        secs, ms = divmod(round(n * 1000 / FPS), 1000)
        return f"00:00:{secs:02d}.{ms:03d}"

    body = ["WEBVTT\n"]
    for cue, end in zip(cues, [c["start"] for c in cues[1:]] + [FRAMES]):
        body.append(
            f"{timestamp(cue['start'])} --> {timestamp(end)}\n{html.escape(cue['text'], quote=False)}\n"
        )
    return "\n".join(body) if cues else "WEBVTT\n\n"


def encode(movie, block, videos, cues):
    args = ["ffmpeg", "-v", "error", "-nostdin", "-y"]
    output = ["-write_btrt", "0", str(movie)]
    if block == "music":
        args += [
            "-f",
            "s16le",
            "-ar",
            str(SAMPLE_RATE),
            "-ac",
            "1",
            "-i",
            "pipe:0",
            "-ac",
            "2",
            "-c:a",
            "aac",
            "-b:a",
            "128k",
        ]
        subprocess.run(args + output, input=score(), check=True)
    else:
        args += [
            "-f",
            "rawvideo",
            "-pixel_format",
            "rgb24",
            "-video_size",
            f"{W}x{H}",
            "-framerate",
            str(FPS),
            "-i",
            "pipe:0",
            "-pix_fmt",
            "yuv420p",
            "-c:v",
            "libx264",
            "-threads",
            "3",
            "-preset",
            "veryfast",
            "-crf",
            "17",
            "-g",
            str(BLOCK),
            "-bf",
            "0",
            "-sc_threshold",
            "0",
        ]
        with subprocess.Popen(args + output, stdin=subprocess.PIPE) as proc:
            with proc.stdin as stream:
                for n, cue in enumerate(cues, block * BLOCK):
                    stream.write(draw(n, videos, cue).tobytes())
            if proc.wait():
                raise RuntimeError("Video encoding failed")
    return package(movie, block == "music", max_frames=BLOCK)


def render(cut, output, sidecar, studio):
    start = time.perf_counter()
    videos = cut["videos"]
    if len(videos) != 10 or sum(v["seconds"] > 100 for v in videos) != 2:
        raise ValueError("This story expects ten videos and two longer than 100 seconds")
    frames = timeline(cut["captions"])
    if sidecar:
        frames = [None] * FRAMES
    cache = output.resolve().parent / "shorts-cache"
    cache.mkdir(parents=True, exist_ok=True)
    common = hashlib.sha256(Path(__file__).read_bytes())
    common.update((ENCODER / "server.py").read_bytes())
    common.update(subprocess.check_output(["ffmpeg", "-version"]))
    common.update(numpy.__version__.encode())
    graphics = common.copy()
    graphics.update(PIL.__version__.encode())
    for path in (HERE / "art.py", *FONTS):
        graphics.update(path.read_bytes())
    graphics.update(json.dumps(videos, sort_keys=True).encode())
    music = common.copy()
    music.update((HERE / "score.py").read_bytes())
    paths, encoded = [], []

    for block in [*range(FRAMES // BLOCK), "music"]:
        if block == "music":
            key, cues = music, []
        else:
            cues = frames[block * BLOCK : (block + 1) * BLOCK]
            key = graphics.copy()
            key.update(json.dumps([block, cues], sort_keys=True).encode())
        path = cache / key.hexdigest()
        if not path.exists():
            with tempfile.TemporaryDirectory(dir=cache) as tmp:
                staged = Path(tmp) / "asset"
                staged.write_bytes(encode(Path(tmp) / "source.mp4", block, videos, cues))
                staged.replace(path)
            encoded.append(block)
        paths.append(path)
    subprocess.run(
        ["node", HERE / "join.mjs", output, str(FPS), str(SAMPLE_RATE), str(FRAMES), *paths],
        input=json.dumps(cut).encode() if studio else b"",
        check=True,
    )
    if sidecar:
        output.with_suffix(".vtt").write_text(webvtt(cut["captions"]), encoding="utf-8")
    print(json.dumps(dict(encoded=encoded, elapsedSeconds=round(time.perf_counter() - start, 3))))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cut", type=Path, default=HERE / "cut.json")
    parser.add_argument("--output", type=Path)
    parser.add_argument(
        "--sidecar", action="store_true", help="Export a clean MP4 and a WebVTT subtitle file"
    )
    parser.add_argument(
        "--studio", action="store_true", help="Also build a standalone HTML caption editor"
    )
    args = parser.parse_args()
    if args.output is None:
        clean = args.sidecar or args.studio
        args.output = Path("out/clean.mp4" if clean else "out/ten-shorts.mp4")
    if args.output.suffix.lower() != ".mp4":
        parser.error("--output must end in .mp4")
    render(
        json.loads(args.cut.read_text(encoding="utf-8")),
        args.output,
        args.sidecar or args.studio,
        args.studio,
    )
