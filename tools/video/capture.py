"""Screenshot real states of the running demo, with element positions, for the video.
Start `node tools/dev_server.mjs` first. Usage: python capture.py <outdir>
The team credit in the footer is hidden so it never appears in the video."""
import json, sys, pathlib
from playwright.sync_api import sync_playwright

out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
bank = json.loads((pathlib.Path(__file__).parents[2] / "site/data/bank.json").read_text(encoding="utf-8"))
qs = {q["prompt"]: q for q in bank["robotics"]["questions"]}
right = lambda q: next(o["key"] for o in q["options"] if o["correct"])
meta = {}
W, H = 1280, 800
URL = "http://localhost:8123/"

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": W, "height": H}, device_scale_factor=2)
    pg.goto(URL); pg.wait_for_selector("#preview .entry"); pg.wait_for_selector(".ai-report", state="attached")
    # room to scroll any element to the top, and no footer (it names the team)
    pg.add_style_tag(content=".foot{display:none!important} main{padding-bottom:100vh!important} html{scroll-behavior:auto!important}")
    pg.evaluate("document.fonts.ready")

    def shot(name, anchor=None, offset=40, rects=None):
        """anchor None keeps the top of the page, with the navigation in view."""
        pg.evaluate("([s,o])=>scrollTo(0,s?document.querySelector(s).getBoundingClientRect().top+scrollY-o:0)", [anchor, offset])
        pg.wait_for_timeout(150)
        pg.screenshot(path=str(out / f"{name}.png"))
        meta[name] = {k: v.bounding_box() for k, v in (rects or {}).items()}

    app = pg.locator("#quiz-app")
    shot("choose", rects={"btn": pg.get_by_role("button", name="Start Robotics quiz")})
    pg.get_by_role("button", name="Start Robotics quiz").click()

    def sit(wrong, tag):
        for i in range(3):
            prompt = app.locator(".q-prompt").inner_text()
            q = qs[prompt]; key = wrong.get(q["id"], right(q))
            opt = app.locator("button.opt", has=pg.locator(f"span.k:text-is('{key}')"))
            if q["id"] == "rb_t1_q2":
                pg.mouse.move(0, 0)
                shot(f"q_{tag}", rects={"opt": opt, "card": app})
                opt.evaluate("e=>e.classList.add('picked')"); pg.wait_for_timeout(100)
                shot(f"q_{tag}_picked", rects={"opt": opt, "card": app})
            opt.click()

    # attempt 2 repeats one mistake and fixes the other
    sit({"rb_t1_q2": "B", "rb_t4_q3": "B"}, "one")
    pg.mouse.move(0, 0)
    shot("report1", rects={"finding": app.locator(".finding").first, "again": app.get_by_role("button", name="Sit it again, three weeks later").first})
    app.get_by_role("button", name="Sit it again, three weeks later").first.click()
    sit({"rb_t1_q2": "B"}, "two")
    pg.mouse.move(0, 0)
    rec = app.locator(".finding.recurring").first
    shot("report2", rects={"finding": rec, "cite": rec.locator(".cite"), "confirm": rec.get_by_role("button", name="Teacher: confirm"),
                  "fixed": app.locator(".finding.fixed").first})
    rec.get_by_role("button", name="Teacher: confirm").click()
    pg.mouse.move(0, 0)
    shot("confirmed", rects={"finding": rec, "status": rec.locator(".review .note")})

    pg.goto(URL + "#sim")
    ai = pg.locator(".ai-report").first
    ai.evaluate("e=>e.id='ai0'")
    btn = ai.get_by_role("button", name="Run it live")
    shot("live_before", "#ai0", 30, {"btn": btn})
    btn.click()
    pg.wait_for_function("document.querySelector('#ai0 .ai-source').textContent.startsWith('Live')", timeout=40000)
    pg.mouse.move(0, 0)
    shot("live_after", "#ai0", 30, {"source": ai.locator(".ai-source"), "finding": ai.locator(".finding").first,
                                "claim": ai.locator(".finding .claim").first, "cite": ai.locator(".finding .cite").first})

    pg.goto(URL + "#class")
    shot("class", rects={"row": pg.locator("#class-view table").first.locator("tr").nth(1)})
    b.close()
(out / "meta.json").write_text(json.dumps(meta))
print(sorted(meta))
