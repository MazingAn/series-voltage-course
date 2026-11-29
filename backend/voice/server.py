"""Serve the local Xiao Zhi demo and the course's teacher-01 voice in Ubuntu."""

import concurrent.futures
import hashlib
import json
import os
from pathlib import Path
import random
import subprocess
import sys
import tempfile
import threading
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

from voice_profile import cache_key, profile, seed_for


LOCAL_VOICE = Path(__file__).resolve().parent
DIST = LOCAL_VOICE.parents[1] / "frontend/components/digital-human/dist"
SERVICE = json.loads((LOCAL_VOICE / "service.json").read_text(encoding="utf-8"))
REPO = Path(SERVICE["indexTtsRoot"])
MODEL = Path("/mnt/e/AI/models/IndexTTS-2.5")
REFERENCE = REPO / "examples/voice_09.wav"
CACHE = Path.home() / ".cache/physicalteach-xiaozhi/audio"
PORT = SERVICE["port"]
MAX_CHARS = 240
HOSTS = {f"localhost:{PORT}", f"127.0.0.1:{PORT}"}
STATIC = {
    "/": ("demo.html", "text/html; charset=utf-8"),
    "/demo.html": ("demo.html", "text/html; charset=utf-8"),
    "/digital-human.js": ("digital-human.js", "text/javascript; charset=utf-8"),
    "/studio.webp": ("studio.webp", "image/webp"),
}
MANIFEST = LOCAL_VOICE / "teacher-01.json"


class Voice:
    def __init__(self):
        self.lock = threading.RLock()
        self.worker = concurrent.futures.ThreadPoolExecutor(max_workers=1)
        self.pending = {}
        self.state = "loading"
        self.worker.submit(self.load)

    def load(self):
        try:
            os.environ.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1", CUDA_VISIBLE_DEVICES="")
            self.profile = profile(REPO, MODEL, REFERENCE)
            original = json.loads(MANIFEST.read_text(encoding="utf-8"))
            if original["voice"] != "teacher-01" or self.profile != original["profile"]:
                raise RuntimeError("Local voice/model profile differs from series-voltage manifest")
            CACHE.mkdir(parents=True, exist_ok=True)
            os.chdir(REPO)
            sys.path.insert(0, str(REPO))
            import torch
            from indextts.infer_v2_5 import IndexTTS2

            torch.set_num_threads(6)
            # Some original checkpoints contain CUDA tensors. Match course CPU loading.
            original_load = torch.load

            def cpu_load(path, *args, **kwargs):
                if isinstance(path, (str, bytes, Path)):
                    kwargs.setdefault("mmap", True)
                    kwargs["map_location"] = "cpu"
                return original_load(path, *args, **kwargs)

            torch.load = cpu_load
            try:
                self.model = IndexTTS2(cfg_path=str(MODEL / "config.yaml"), model_dir=str(MODEL),
                                       device="cpu", use_bf16=False, use_cuda_kernel=False)
            finally:
                torch.load = original_load
            with self.lock:
                self.state = "ready"
            print("teacher-01 ready", flush=True)
        except Exception:
            traceback.print_exc()
            with self.lock:
                self.state = "error"

    def status(self):
        with self.lock:
            return dict(service="xiaozhi-local-voice", state=self.state, voice="teacher-01",
                        maxChars=MAX_CHARS, pending=len(self.pending))

    def cached(self, path):
        # A single atomic cache entry contains a SHA-256 digest followed by the MP3.
        try:
            entry = path.read_bytes()
        except FileNotFoundError:
            return None
        data = entry[32:]
        return data if data and hashlib.sha256(data).digest() == entry[:32] else None

    def submit(self, text):
        with self.lock:
            if self.state != "ready":
                raise ApiError(503, "小知语音正在启动，请稍后重试。" if self.state == "loading"
                               else "小知语音启动失败，请查看本机启动日志。")
            key = cache_key(text, self.profile)
            path = CACHE / (key + ".audio")
            data = self.cached(path)
            if data:
                return data, "hit"
            if key in self.pending:
                return self.pending[key], "shared"
            if len(self.pending) >= 8:
                raise ApiError(429, "等待合成的台词较多，请稍后再试。")
            future = self.worker.submit(self.synthesize, text, path)
            self.pending[key] = future
            future.add_done_callback(lambda _: self.finished(key))
            return future, "miss"

    def finished(self, key):
        with self.lock:
            self.pending.pop(key, None)

    def synthesize(self, text, path):
        import numpy as np
        import soundfile as sf
        import torch

        seed = seed_for(text)
        random.seed(seed)
        np.random.seed(seed)
        torch.manual_seed(seed)
        with tempfile.TemporaryDirectory(dir=CACHE) as work:
            wav = Path(work) / "speech.wav"
            self.model.infer(spk_audio_prompt=str(REFERENCE), text=text, output_path=str(wav),
                             lang="ZH", emo_vector=None, emo_alpha=.6, use_random=False,
                             duration_factor=self.profile["durationFactor"],
                             interval_silence=self.profile["intervalSilence"], verbose=False)
            samples, rate = sf.read(wav)
            if len(samples) < rate * .08 or not np.isfinite(samples).all() or np.max(np.abs(samples)) < .001:
                raise ValueError("Empty or invalid speech output")
            mp3 = Path(work) / "speech.mp3"
            subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-i", str(wav), "-af",
                            "loudnorm=I=-19:TP=-2:LRA=9", "-ac", "1", "-ar", "24000",
                            "-b:a", "64k", "-map_metadata", "-1", str(mp3)], check=True)
            data = mp3.read_bytes()
            if not data:
                raise ValueError("Empty MP3 output")
            entry = Path(work) / "entry"
            entry.write_bytes(hashlib.sha256(data).digest() + data)
            entry.replace(path)
            return data


class ApiError(Exception):
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code


class Handler(BaseHTTPRequestHandler):
    def reply(self, status, data, mime, cache=None):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        if cache:
            self.send_header("X-Voice-Cache", cache)
        self.end_headers()
        self.wfile.write(data)

    def json_reply(self, status, value):
        self.reply(status, json.dumps(value, ensure_ascii=False).encode(), "application/json; charset=utf-8")

    def check_host(self):
        host = self.headers.get("Host", "").lower()
        if host not in HOSTS:
            raise ApiError(403, "请从小知的本机地址访问。")
        if self.headers.get("Origin") not in (None, "http://" + host):
            raise ApiError(403, "请从小知的本机页面提交台词。")

    def serve(self, post):
        try:
            self.check_host()
            route = urlsplit(self.path).path
            if post and route == "/api/voice":
                if self.headers.get_content_type() != "application/json":
                    raise ApiError(415, "请使用 JSON 格式提交台词。")
                length = self.headers.get("Content-Length", "")
                if not length.isascii() or not length.isdigit() or len(length) > 5 or int(length) > 8192:
                    raise ApiError(413, "台词请求过大或缺少内容长度。")
                try:
                    payload = json.loads(self.rfile.read(int(length)).decode("utf-8"))
                except (ValueError, UnicodeError, RecursionError):
                    raise ApiError(400, "台词格式有误。")
                text = payload.get("text") if isinstance(payload, dict) else None
                if not isinstance(text, str) or not 1 <= len(text.strip()) <= MAX_CHARS:
                    raise ApiError(400, f"请输入一到 {MAX_CHARS} 字的台词。")
                text = text.strip()
                if (not any(c.isalnum() for c in text)
                        or any(not c.isprintable() and not c.isspace() for c in text)):
                    raise ApiError(400, "请输入可朗读的文字。")
                result, cache = self.server.voice.submit(text)
                if isinstance(result, concurrent.futures.Future):
                    result = result.result()
                self.reply(200, result, "audio/mpeg", cache)
            elif not post and route == "/api/voice/status":
                self.json_reply(200, self.server.voice.status())
            elif not post and route in STATIC:
                filename, mime = STATIC[route]
                if not (DIST / filename).is_file():
                    raise ApiError(404, "尚未构建对应的试播页面资源。")
                self.reply(200, (DIST / filename).read_bytes(), mime)
            else:
                raise ApiError(404, "此地址不存在。")
        except (BrokenPipeError, ConnectionResetError):
            pass  # Browser stopped this request. The shared inference may still be in use.
        except ApiError as error:
            self.json_reply(error.code, {"error": str(error)})
        except Exception:
            traceback.print_exc()
            self.json_reply(500, {"error": "这句台词生成失败，请重试或查看本机日志。"})

    def do_POST(self):
        self.serve(True)

    def do_GET(self):
        self.serve(False)


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", PORT), Handler) as server:
        server.voice = Voice()
        print(f"Xiao Zhi: http://127.0.0.1:{PORT}/", flush=True)
        server.serve_forever()
