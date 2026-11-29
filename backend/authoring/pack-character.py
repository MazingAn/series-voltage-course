"""导出小知的独立源文件、可直接浏览的页面和同一套本机声线服务。"""
from pathlib import Path
import tempfile
import zipfile


FILES = {
    "backend/voice": (
        "README.md", "server.py", "service.json", "start.ps1", "teacher-01.json",
        "voice_profile.py", "启动小知.cmd",
    ),
    "frontend/components/digital-human": (
        "README.md", "build.mjs", "index.js", "package.json", "verify.py",
        "dist/demo.html", "dist/digital-human.js", "dist/studio.webp",
        "example/demo.html", "example/teacher.json", "example/teacher.mp3", "example/studio.webp",
        "example/NOTICE.txt", "example/MODEL-LICENSE.txt", "xiaozhi/sprites/portraits.webp",
        "xiaozhi/sprites/ART.md",
    ),
}


def package(root, target):
    entries = {}
    for folder, names in FILES.items():
        for name in names:
            relative = f"{folder}/{name}"
            data = (root / relative).read_bytes()
            if Path(name).suffix not in {".mp3", ".webp"}:
                data = data.replace(b"\r\n", b"\n")
                if name.endswith(".cmd"):
                    data = data.replace(b"\n", b"\r\n")
            entries[relative] = data
    entries["启动小知.cmd"] = (
        b'@echo off\r\npowershell.exe -ExecutionPolicy Bypass '
        b'-File "%~dp0backend\\voice\\start.ps1" %*\r\nif errorlevel 1 pause\r\n'
    )
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=target.parent) as directory:
        temporary = Path(directory) / target.name
        with zipfile.ZipFile(temporary, "w") as archive:
            for name, data in sorted(entries.items()):
                info = zipfile.ZipInfo("digital-human/" + name)
                info.create_system = 3
                info.external_attr = 0o100644 << 16
                archive.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
        with zipfile.ZipFile(temporary) as archive:
            if archive.testzip() or set(archive.namelist()) != {"digital-human/" + name for name in entries}:
                raise ValueError("压缩包文件清单或 CRC 校验失败")
        temporary.replace(target)
    print(target)


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[2]
    package(root, root / "exports" / "小知数字人组件.zip")
