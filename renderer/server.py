"""Private, network-isolated encoder. Only accept the Worker's normalized jobs."""

import base64
import json
import struct
import subprocess
import tempfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from cards import LANDSCAPE, SETTINGS, SIZE, frame

LIMIT = LANDSCAPE["maxAssetBytes"]
FPS = SETTINGS["media"]["framesPerSecond"]
SAMPLE_RATE = SETTINGS["media"]["audioSampleRate"]
MAX_FRAMES = FPS * LANDSCAPE["maxImportSeconds"]
WIDTH, HEIGHT = SIZE


def box(data, path):
    # Only read boxes written by our own FFmpeg process.
    for kind in path.split("/"):
        offset = 0
        while offset < len(data):
            size, tag = struct.unpack_from(">I4s", data, offset)
            if not 8 <= size <= len(data) - offset:
                raise ValueError("Invalid box")
            if tag.decode("ascii") == kind:
                data = data[offset + 8:offset + size]
                break
            offset += size
        else:
            raise ValueError("Missing box")
    return data


def package(path, audio, max_frames=MAX_FRAMES):
    if path.stat().st_size > LIMIT:
        raise ValueError("Output too large")
    data = path.read_bytes()
    samples = box(data, "mdat")
    table = box(data, "moov/trak/mdia/minf/stbl")
    stsd = box(table, "stsd")
    _, fixed, count = struct.unpack_from(">III", box(table, "stsz"))
    sizes = [fixed] * count if fixed else list(struct.unpack_from(
        f">{count}I", box(table, "stsz"), 12))
    if not count or sum(sizes) != len(samples) or (not audio and count > max_frames):
        raise ValueError("Invalid sample sizes")
    if audio:
        # AAC-LC at 48 kHz. Preserve the encoder delay in the movie edit list.
        edit = box(data, "moov/trak/edts/elst")
        if edit[0] != 0 or struct.unpack_from(">i", edit, 12)[0] != 1024:
            raise ValueError("Unexpected AAC priming")
        duration = struct.unpack_from(">I", box(data, "moov/trak/mdia/mdhd"), 16)[0] - 1024
    else:
        duration = count
    meta = json.dumps(dict(kind="audio" if audio else "video",
                           description=base64.b64encode(stsd).decode("ascii"),
                           sizes=sizes, duration=duration),
                      separators=(",", ":")).encode()
    return struct.pack(">I", len(meta)) + meta + samples


def encode(kind, body, directory):
    path = directory / "encoded.mp4"
    source = directory / "source"
    args = ["ffmpeg", "-nostdin", "-v", "error", "-threads", "2", "-filter_threads", "1"]
    if kind == "card":
        spec = json.loads(body)
        args += ["-f", "rawvideo", "-pixel_format", "rgb24", "-video_size", f"{WIDTH}x{HEIGHT}",
                 "-framerate", str(FPS), "-i", "pipe:0"]
    else:
        source.write_bytes(body)
        args += ["-protocol_whitelist", "file", "-f", "wav" if kind == "audio" else "mov",
                 "-i", str(source)]
    if kind == "audio":
        args += ["-map", "0:a:0", "-t", str(LANDSCAPE["maxMovieSeconds"] + 1), "-c:a", "aac", "-b:a", "128k",
                 "-ar", str(SAMPLE_RATE), "-ac", "2"]
    else:
        args += ["-map", "0:v:0", "-frames:v", str(MAX_FRAMES + 1), "-vf",
                 f"fps={FPS},scale={WIDTH}:{HEIGHT}:force_original_aspect_ratio=decrease,"
                 f"pad={WIDTH}:{HEIGHT}:(ow-iw)/2:(oh-ih)/2,setsar=1,format=yuv420p",
                 "-c:v", "libx264", "-threads", "2", "-preset", "veryfast",
                 "-crf", "19", "-g", str(MAX_FRAMES), "-bf", "0", "-sc_threshold", "0",
                 "-profile:v", "high", "-level:v", "3.1", "-color_range", "tv",
                 "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709"]
    args += ["-map_metadata", "-1", "-write_btrt", "0", "-fs", str(LIMIT+65536), str(path)]
    if kind == "card":
        # Feed the encoder while drawing. A 120-frame card would otherwise
        # write 332 MB of uncompressed RGB data to temporary storage.
        with subprocess.Popen(args, stdin=subprocess.PIPE, stderr=subprocess.DEVNULL) as process:
            try:
                with process.stdin as stream:
                    for index in range(spec["motion"]):
                        stream.write(frame(spec, index))
                if process.wait(timeout=60):
                    raise ValueError("Encoder failed")
            finally:
                if process.poll() is None:
                    process.kill()
    else:
        subprocess.run(args, check=True, timeout=60, stderr=subprocess.DEVNULL)
    return package(path, kind == "audio")


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def do_POST(self):
        kind = self.path.strip("/")
        length = int(self.headers.get("Content-Length", "0"))
        if kind not in {"card", "video", "audio"} or not 0 < length <= LIMIT:
            self.send_error(400)
            return
        body = self.rfile.read(length)
        try:
            with tempfile.TemporaryDirectory() as work:
                result = encode(kind, body, Path(work))
        except (ValueError, KeyError, BrokenPipeError, struct.error, subprocess.SubprocessError) as error:
            self.log_error("encoding failed %s %d/%d", type(error).__name__, len(body), length)
            self.send_error(422, "Cannot encode input")
            return
        self.send_response(200)
        self.send_header("Content-Length", str(len(result)))
        self.end_headers()
        self.wfile.write(result)


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", 8080), Handler).serve_forever()
