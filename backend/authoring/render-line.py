"""试录一条课上声线，输出可听审的 MP3 和对应的课程清单条目。"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


def render_line(cue, text, output):
    if not re.fullmatch(r"[a-z][a-z0-9-]{0,47}", cue):
        raise ValueError("台词 ID 请使用小写字母、数字和连字符，以字母开头")
    text = text.strip()
    if not 1 <= len(text) <= 240:
        raise ValueError("台词长度应为 1 至 240 字")
    target = output / cue
    if target.exists():
        raise FileExistsError(f"已有试录 {target}。换一个试录目录即可保留两个版本。")
    config = Path(__file__).resolve().parents[1] / "voice/service.json"
    port = json.loads(config.read_text(encoding="utf-8"))["port"]
    request = Request(f"http://127.0.0.1:{port}/api/voice",
                      data=json.dumps({"text": text}).encode(),
                      headers={"Content-Type": "application/json"}, method="POST")
    try:
        with urlopen(request, timeout=900) as response:
            if response.headers.get_content_type() != "audio/mpeg":
                raise ValueError("本机试播服务未返回 MP3")
            mp3 = response.read()
    except HTTPError as err:
        raise ValueError(json.loads(err.read()).get("error", "合成失败")) from err
    except URLError as err:
        raise ConnectionError("请先双击 backend/voice/启动小知.cmd，再试录一次。") from err

    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output) as scratch:
        stage = Path(scratch) / cue
        stage.mkdir()
        filename = cue + ".mp3"
        (stage / filename).write_bytes(mp3)
        probe = ["ffprobe"]
        audio_path = str((stage / filename).resolve())
        if not shutil.which("ffprobe") and os.name == "nt" and shutil.which("wsl.exe"):
            wsl = ["wsl.exe", "-d", "Ubuntu", "--exec"]
            audio_path = subprocess.check_output(wsl + ["wslpath", "-u", audio_path],
                                                 encoding="utf-8").strip()
            probe = wsl + ["ffprobe"]
        duration = float(subprocess.check_output(probe + [
            "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", audio_path],
            text=True))
        if not duration > 0:
            raise ValueError("生成的语音没有可播放的时长")
        clip = dict(id=cue, text=text, file=filename, sha256=hashlib.sha256(mp3).hexdigest(),
                    bytes=len(mp3), duration=round(duration, 3))
        (stage / "clip.json").write_text(json.dumps(clip, ensure_ascii=False, indent=2) + "\n",
                                        encoding="utf-8")
        stage.rename(target)
    return target


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--id", required=True)
    parser.add_argument("--text", required=True)
    parser.add_argument("--out", required=True, type=Path, help="试录输出目录")
    args = parser.parse_args()
    try:
        print(render_line(args.id, args.text, args.out).resolve())
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        parser.exit(1, str(error) + "\n")
