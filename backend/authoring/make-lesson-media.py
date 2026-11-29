"""Render the specimen close-ups and assemble the two halves of the tracing demonstration."""
import math
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw


COURSE = Path(__file__).resolve().parents[2] / "course"
VOICE = COURSE / "voice"
MEDIA = COURSE / "media"
WIDTH, HEIGHT, FPS = 960, 420, 25


def ease(x):
    x = min(1, max(0, x))
    return x * x * (3 - 2 * x)


def encode(name, size, frame):
    narration = VOICE / (name + ".mp3")
    duration = float(subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries", "format=duration",
        "-of", "default=nw=1:nk=1", narration], text=True))
    with subprocess.Popen([
        "ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{size[0]}x{size[1]}", "-r", str(FPS), "-i", "-", "-i", narration,
        "-c:v", "libx264", "-threads", "3", "-crf", "20", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", "-shortest",
        MEDIA / (name + ".mp4")], stdin=subprocess.PIPE) as encoder:
        for index in range(math.ceil(duration * FPS)):
            encoder.stdin.write(frame(index / FPS).tobytes())
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError(f"Encoding failed for {name}")


def specimen_film():
    photo = Image.open(COURSE / "resistor-study.webp").convert("RGB")

    def shot(x, span):
        half_height = span * HEIGHT / WIDTH / 2
        return photo.resize((WIDTH, HEIGHT), Image.Resampling.BICUBIC,
                            box=(x - span / 2, 314 - half_height, x + span / 2, 314 + half_height))

    # Cut on the teacher's pauses before “左边”, “右边” and “测这只电阻的电压”.
    def frame(t):
        wide = lambda: shot(640, 1260 - 28 * ease(t / 1.6))
        left = lambda: shot(421, 755 - 28 * ease((t - 1.55) / 2.2))
        right = lambda: shot(859, 740 - 21 * ease((t - 3.75) / 1.4))
        both = lambda: shot(640, 1110 + 120 * ease((t - 5.1) / 2.6))
        shots = [wide, left, right, both]
        for index, cut in enumerate([1.54, 3.76, 5.08]):
            if t < cut:
                return shots[index]()
            if t < cut + .23:
                return Image.blend(shots[index](), shots[index+1](), ease((t-cut) / .23))
        return both()

    encode("specimen", (WIDTH, HEIGHT), frame)


def cutaway_film(broken):
    # The cutaway is schematic. The external leads and housing stay in the same
    # positions across the student's change from a conducting path to an open one.
    photo=Image.open(COURSE / "resistor-study.webp").convert("RGB").crop((334,212,946,416))
    face=photo.copy()
    drawing=ImageDraw.Draw(face)
    drawing.rounded_rectangle((128,61,478,141),12,fill="#8c7e69",outline="#f1e3d0",width=2)
    drawing.rounded_rectangle((131,64,475,138),10,fill="#26393a",outline="#495454",width=2)
    left=[(132,103),(175,103),(188,87),(210,117),(232,87),(254,117),(276,87),(295,111)]
    right=[(311,89),(331,117),(353,87),(375,117),(397,87),(410,103),(474,103)]
    tracks=[left,right] if broken else [left+right]
    for points in tracks:
        drawing.line([(x,y+2) for x,y in points],fill="#101e21",width=7,joint="curve")
        drawing.line(points,fill="#c29365",width=5,joint="curve")
        drawing.line(points,fill="#efd6a8",width=2,joint="curve")
    path=left+right
    lengths=[math.dist(a,b) for a,b in zip(path,path[1:])]

    def frame(t):
        if broken:
            # Approach the gap while it is named, then recover the wide view
            # as the teacher draws attention back to the two probe positions.
            inset=123*(ease(t/1.45)-ease((t-4.4)/2.0))
            return face.resize(face.size,Image.Resampling.BICUBIC,box=(inset,inset/3,612-inset,204-inset/3))
        image=face.copy()
        distance=(t % 2.8)/2.8*sum(lengths)
        for (x,y),(bx,by),length in zip(path,path[1:],lengths):
            if distance<=length:
                x+=(bx-x)*distance/length; y+=(by-y)*distance/length
                spot=ImageDraw.Draw(image)
                spot.ellipse((x-5,y-5,x+5,y+5),fill="#76c8ac",outline="#f8fff1",width=2)
                break
            distance-=length
        return image

    encode("fault-broken" if broken else "fault-normal",photo.size,frame)


if __name__ == "__main__":
    MEDIA.mkdir(exist_ok=True)
    specimen_film()
    cutaway_film(False)
    cutaway_film(True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", VOICE / "trace-left.mp3",
                    "-i", VOICE / "trace-right.mp3", "-filter_complex", "concat=n=2:v=0:a=1",
                    "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", MEDIA / "trace.m4a"], check=True)
    # This cue starts when the learner presses the move-probes button. Start
    # on “现在把表笔移到…”, at the pause after the opening recap.
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", "3.32", "-i", VOICE / "fault-healthy.mp3",
                    "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", MEDIA / "fault-healthy.m4a"], check=True)
