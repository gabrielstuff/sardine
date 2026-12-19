"""Exercise an empty cache, repeats, two burned edits and a subtitle-only edit."""

import argparse
import json
from pathlib import Path
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent


def ffmpeg(path, *args):
    return subprocess.check_output(
        ["ffmpeg", "-v", "error", "-xerror", "-i", path, *args, "-"], text=True
    )


def frames(path):
    return [s for s in ffmpeg(path, "-an", "-f", "framemd5").splitlines() if not s.startswith("#")]


def audio(path):
    return ffmpeg(path, "-vn", "-f", "hash")


def check_pair(original, edit):
    baseline, sound = frames(original), audio(original)
    assert len(baseline) == 540
    changes = [i for i, (a, b) in enumerate(zip(baseline, frames(edit), strict=True)) if a != b]
    assert changes == list(range(240, 300))
    assert sound == audio(edit)
    print("Verified caption five changed frames 240–299 only. Decoded sound matches.")


def check(directory):
    cut = directory / "cut.json"
    data = json.loads((HERE / "cut.json").read_text(encoding="utf-8"))

    def run(name, expected, sidecar=False):
        cut.write_text(json.dumps(data), encoding="utf-8")
        path = directory / f"{name}.mp4"
        cmd = [sys.executable, HERE / "render.py", "--cut", cut, "--output", path]
        if sidecar:
            cmd.append("--sidecar")
        report = json.loads(subprocess.check_output(cmd))
        print(name, report, flush=True)
        assert report["encoded"] == expected
        return path

    original = run("first", [*range(9), "music"])
    streams = json.loads(
        subprocess.check_output(
            ["ffprobe", "-v", "error", "-show_streams", "-of", "json", original]
        )
    )["streams"]
    assert [s["codec_name"] for s in streams] == ["h264", "aac"]
    assert (streams[0]["width"], streams[0]["height"]) == (720, 1280)
    assert all(float(s["duration"]) == 18 and float(s["start_time"]) == 0 for s in streams)
    assert original.read_bytes() == run("repeat", []).read_bytes()
    sound = audio(original)
    data["captions"][4]["text"] = "Only two exceed 100 seconds."
    edit = run("edit", [4])
    check_pair(original, edit)

    # Frames 57..126 overlap three blocks and the scene cut at frame 120.
    data["captions"][1]["text"] = "How long are the two giants?"
    cross = run("cross", [0, 1, 2])
    before, after = frames(edit), frames(cross)
    assert before[119] != after[119] and before[120] != after[120]
    assert before[180:] == after[180:] and sound == audio(cross)

    clean = run("clean", list(range(9)), True)
    data["captions"][1]["text"] = "A < B & C"
    other = run("subtitle", [], True)
    assert clean.read_bytes() == other.read_bytes() and sound == audio(clean)
    assert clean.with_suffix(".vtt").read_bytes() != other.with_suffix(".vtt").read_bytes()
    assert (
        "00:00:01.900 --> 00:00:04.233\nA &lt; B &amp; C" in other.with_suffix(".vtt").read_text()
    )
    print("Verified 540 frames, sound, cross-scene edits and identical subtitle-only MP4s.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", nargs=2, type=Path, metavar=("ORIGINAL", "EDIT"))
    args = parser.parse_args()
    if args.browser:
        check_pair(*args.browser)
    else:
        with tempfile.TemporaryDirectory() as tmp:
            check(Path(tmp))
