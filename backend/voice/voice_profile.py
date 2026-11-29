"""Fingerprint the local course voice and preserve its existing audio cache keys."""
import hashlib
import json


def digest(data):
    return hashlib.sha256(data).hexdigest()


def canonical(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")


def profile(repo, model, reference):
    files = [(p.relative_to(model).as_posix(), p.stat().st_size, p.stat().st_mtime_ns)
             for p in sorted(model.rglob("*")) if p.is_file() and ".cache" not in p.parts]
    code = [(p.relative_to(repo).as_posix(), digest(p.read_bytes()))
            for p in sorted((repo / "indextts").rglob("*.py"))]
    if not files or not code:
        raise ValueError("未找到课程使用的本地模型或推理代码")
    return dict(
        pipeline=1, generator="IndexTTS 2.5", locale="zh-CN",
        referenceSHA256=digest(reference.read_bytes()),
        configSHA256=digest((model / "config.yaml").read_bytes()),
        localModelMetadataSHA256=digest(canonical(files)),
        inferenceCodeSHA256=digest(canonical(code)),
        durationFactor=1.05, emotion=None, intervalSilence=350,
        bf16=False, device="cpu", cudaKernel=False,
        encoding="mono 24kHz MP3 64kbps; loudnorm I=-19 TP=-2 LRA=9",
    )


def seed_for(text):
    return int(digest(text.encode("utf-8"))[:8], 16) % (2**31)


def cache_key(text, settings):
    return digest(canonical(dict(text=text, seed=seed_for(text), profile=settings)))
