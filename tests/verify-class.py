"""Walk the actual student lesson on a phone viewport and in an offline desktop browser."""
import argparse
from contextlib import contextmanager
from pathlib import Path
import re
import subprocess

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]


@contextmanager
def preview():
    server = subprocess.Popen(["node", str(ROOT / "backend" / "preview.mjs"), "0"], stdout=subprocess.PIPE)
    try:
        line = server.stdout.readline().decode("utf-8").strip()
        address = re.search(r"http://127\.0\.0\.1:\d+/", line)
        if not address:
            raise RuntimeError("未能启动课程预览")
        yield address.group()
    finally:
        if server.poll() is None:
            server.terminate()
        server.wait()
        server.stdout.close()


def click(page, action):
    page.locator(f'[data-act="{action}"]').click()


def drag_probe(page, lead, node, touch):
    tip = page.locator(f"#bench [data-lead={lead}]")
    tip.scroll_into_view_if_needed()

    def center(element):
        box = element.bounding_box()
        return box["x"] + box["width"] / 2, box["y"] + box["height"] / 2

    x, y = center(tip)
    tx, ty = center(page.locator(f"#bench [data-node={node}]"))
    if not touch:
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(tx, ty, steps=6)
        page.mouse.up()
        return
    client = page.context.new_cdp_session(page)
    try:
        client.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
        for fraction in (0.25, 0.5, 0.75, 1):
            point = {"x": x + fraction * (tx-x), "y": y + fraction * (ty-y)}
            client.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [point]})
        client.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    finally:
        client.detach()


def select_terminals(page):
    expect(page.locator("#task-title")).to_contain_text("先看看电阻的两端")
    click(page, "show-example")
    expect(page.locator(".teacher-trace")).to_have_count(2)
    click(page, "return-from-guide")
    for node in ("B", "C"):
        page.locator(f"[data-mark={node}]").click()
    expect(page.locator("#guide-line")).to_contain_text("乙")
    for node in ("C", "A"):
        page.locator(f"[data-mark={node}]").click()
    click(page, "start-wiring")


def measure(page, touch):
    for group, values in enumerate([("1.5", "1.5", "3"), ("1", "2", "3")]):
        for index, (points, value) in enumerate(zip(("AB", "BC", "AC"), values)):
            if not touch and group == index == 0:
                red = page.locator("#bench [data-lead=red]")
                red.press("ArrowRight")
                red.press("Enter")
                expect(red).to_have_attribute("aria-label", re.compile("已接 A 点"))
            else:
                drag_probe(page, "red", points[0], touch)
            drag_probe(page, "black", points[1], touch)
            click(page, "close")
            record = page.locator("[data-form=record] button")
            if group == index == 0:
                page.locator("#answer").fill("9")
                record.click()
                expect(page.locator("#guide-line")).to_contain_text("三伏")
            page.locator("#answer").fill(value)
            record.click()
            expect(page.locator("#record-count")).to_have_text(f"{3 * group + index + 1} / 6 次测量")
            click(page, "next-reading")
        if group == 0:
            for action in ("ambiguous", "replace", "guess-unsure"):
                click(page, action)
    click(page, "sometimes")
    click(page, "sum")
    expect(page.locator(".recap-row")).to_have_count(2)
    page.reload()
    expect(page.locator(".recap-row").last).to_contain_text("乙 2.0 V")


def study_break(page):
    click(page, "learn-fault")
    expect(page.locator("#fault-detail")).to_contain_text("33.3 mA")
    click(page, "fault-break")
    expect(page.locator("#fault-detail")).to_contain_text("0 mA")
    dial = page.locator("#bench .svb-diagram")
    expect(dial).to_have_attribute("aria-label", re.compile("读数 3 伏"))
    click(page, "fault-measure")
    expect(dial).to_have_attribute("aria-label", re.compile("读数 0 伏"))
    click(page, "fault-compare")
    click(page, "fault-both")
    expect(page.locator("#feedback")).to_contain_text("仍然连着")
    click(page, "fault-one")


def challenges(page):
    click(page, "start-game")

    def answer(value):
        page.locator("#game-answer").fill(value)
        page.locator("[data-game-form] button").click()

    def choose(value):
        page.locator(f"[data-game={value}]").click()

    answer("0.8")
    expect(page.locator("#circuit-state")).to_contain_text("再试一次")
    answer("2.8")
    choose("next")
    choose("read-b")
    answer("2.5")
    for action in ("next", "map-1", "path", "next", "fault-a", "drops"):
        choose(action)
    expect(page.locator("#score-dialog #guide-state")).to_contain_text("四关通关")
    expect(page.locator("#score-list li").first).to_contain_text("修正后通过")
    page.locator("#guide-script").click()
    expect(page.locator("#script-dialog")).to_be_visible()
    page.locator("[data-lines=reaction]").click()
    page.locator("[data-line=ends-ok]").click()
    page.wait_for_function("document.getElementById('guide-voice').currentTime > 0")
    page.locator("#script-dialog form button").click()
    page.locator("#score-dialog [value=review]").click()
    expect(page.locator("#guide-home #guide-dock")).to_be_visible()

    page.locator("#reset").click()
    page.locator("#reset-dialog [value=yes]").click()
    select_terminals(page)
    expect(page.locator("#record-count")).to_contain_text("0 / 6")


def walk(browser, address, width, height, offline):
    with browser.new_context(viewport={"width": width, "height": height},
                             has_touch=width == 390, offline=offline) as context:
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        if offline:
            def check_asset(request):
                if request.url != address and not request.url.startswith(("data:", "blob:")):
                    errors.append("离线课件引用了外部资源 " + request.url)
            page.on("request", check_asset)
        page.goto(address)
        first = page.locator("[data-act=show-example]").bounding_box()
        assert first["y"] + first["height"] <= height + 2, first
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if offline:
            assert page.locator(".specimen img").evaluate("image => image.naturalWidth > 0")
            page.locator("#media-toggle").click()
            page.wait_for_function("document.getElementById('specimen-film').currentTime > 0")
            page.locator("#media-toggle").click()
        select_terminals(page)
        if width in (390, 1366):
            measure(page, touch=width == 390)
            study_break(page)
            challenges(page)
        assert not errors, errors
        print(f"{width}x{height} {'offline' if offline else 'preview'} OK")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--channel", default="msedge", help="本机已安装的 Playwright 浏览器通道")
    args = parser.parse_args()
    with preview() as online, sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=args.channel, headless=True)
        walk(browser, online, 390, 844, False)
        walk(browser, (ROOT / "dist" / "串联电压一定平分吗.html").as_uri(), 1366, 768, True)
        walk(browser, online, 768, 1024, False)
        walk(browser, online, 844, 390, False)
        browser.close()
