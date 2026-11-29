"""Exercise the portable sprite and media API in a browser without a running voice server."""
import argparse
import base64
from pathlib import Path

from playwright.sync_api import sync_playwright


def verify(browser, bundle):
    page = browser.new_page(reduced_motion="reduce")
    errors, remote = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda request: remote.append(request.url) if request.url.startswith("http") else None)
    page.set_content('<div id="left" style="width:260px;height:200px"></div>'
                     '<div id="right" style="width:160px;height:220px"></div>')
    page.add_script_tag(path=str(bundle))
    media = Path(__file__).parent / "example" / "teacher.mp3"
    page.evaluate("""source => {
      const {createDigitalHuman} = PhysicalTeachDigitalHuman;
      window.a = createDigitalHuman(left, {synthesize: ({signal})=>new Promise(resolve=>{
        window.signal = signal; window.late = resolve;
      })});
      window.b = createDigitalHuman(right);
      window.audio = new Audio(source);
      window.clip = source;
      window.frame = a.element.shadowRoot.querySelector('.frame');
      window.poses = [];
      a.element.addEventListener('digitalhumanchange', e=>poses.push(e.detail.pose));
      a.follow(audio);
    }""", "data:audio/mpeg;base64," + base64.b64encode(media.read_bytes()).decode())
    js, wait = page.evaluate, page.wait_for_function
    assert js("a.getState().renderer==='sprite' && a.getState().pose==='idle' && a.getState().reducedMotion")
    assert js("frame.offsetWidth === 200 && frame.offsetHeight === 200")
    js("audio.play()")
    wait("a.getState().pose==='talk' && a.getState().speaking")
    js("a.react('success')")
    wait("a.getState().pose === 'success'")
    js("audio.pause()")
    wait("!a.getState().speaking")
    assert js("b.getState().pose === 'idle'")
    js("a.react('retry',{hold:true});a.follow(audio);audio.play()")
    wait("a.getState().pose==='retry' && a.getState().speaking")
    js("a.setMuted(true)")
    assert js("!a.getState().speaking && !audio.paused && !audio.muted")
    js("a.setMuted(false);a.stop()")
    assert js("!audio.paused && a.getState().pose==='idle'")
    js("() => {audio.pause();window.pending=a.speak({text:'新句', gesture:'retry'});}")
    js("window.done=a.speak({src:clip, gesture:'victory'});late(clip)")
    assert js("pending") == "interrupted"
    assert js("signal.aborted")
    wait("a.getState().speaking && a.getState().pose==='victory'")
    position = js("frame.style.backgroundPosition")
    js("window.stable = poses.length")
    page.wait_for_timeout(440)
    assert js("poses.length===stable && frame.style.backgroundPosition") == position
    assert js("done") == "ended"
    wait("!a.getState().speaking")
    js("b.react('talk',{hold:true});a.dispose()")
    assert js("a.getState().disposed && !left.firstChild && b.getState().pose==='talk'")
    js("b.dispose()")
    assert not errors and not remote, (errors, remote)
    page.close()
    print("sprite poses, stable speaking pose, external playback, muting, interruption, isolation and disposal OK")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("bundle", type=Path, nargs="?", default=Path(__file__).parent / "dist/digital-human.js")
    parser.add_argument("--channel", default="msedge")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=args.channel, args=["--autoplay-policy=no-user-gesture-required"])
        verify(browser, args.bundle.resolve())
        browser.close()
