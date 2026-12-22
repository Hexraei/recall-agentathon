"""Screenshot real states of the running demo, with element positions, for the video.
Start `node tools/dev_server.mjs` first. Usage: python capture.py <outdir>"""
import json, sys, pathlib
from playwright.sync_api import sync_playwright

out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
bank = json.loads((pathlib.Path(__file__).parents[2] / "site/data/bank.json").read_text(encoding="utf-8"))
qs = {q["prompt"]: q for q in bank["robotics"]["questions"]}
right = lambda q: next(o["key"] for o in q["options"] if o["correct"])
meta = {}
changed = [o["key"] for q in bank["robotics"]["questions"] if q["id"] == "rb_t3_q1" for o in q["options"] if not o["correct"]]
W, H = 1280, 800

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": W, "height": H}, device_scale_factor=2)
    pg.goto("http://localhost:8123/"); pg.wait_for_selector(".ai-report")
    pg.add_style_tag(content=".top{position:static!important} html{scroll-behavior:auto!important}")

    def shot(name, anchor, offset=40, rects=None):
        pg.evaluate("([s,o])=>{const e=document.querySelector(s);scrollTo(0,e.getBoundingClientRect().top+scrollY-o)}", [anchor, offset])
        pg.wait_for_timeout(150)
        pg.screenshot(path=str(out / f"{name}.png"))
        meta[name] = {k: v.bounding_box() for k, v in (rects or {}).items()}

    app = pg.locator("#quiz-app")
    shot("choose", "#try", 0, {"btn": pg.get_by_role("button", name="Robotics")})
    pg.get_by_role("button", name="Robotics").click()

    def sit(wrong, tag):
        for i in range(8):
            prompt = app.locator(".q-prompt").inner_text()
            q = qs[prompt]; key = wrong.get(q["id"], right(q))
            opt = app.locator("button.opt", has=pg.locator(f"span.k:text-is('{key}')"))
            if q["id"] == "rb_t1_q2":
                shot(f"q_{tag}", "#quiz-app", 30, {"opt": opt, "card": app})
                opt.evaluate("e=>e.classList.add('picked')"); pg.wait_for_timeout(100)
                shot(f"q_{tag}_picked", "#quiz-app", 30, {"opt": opt, "card": app})
            opt.click()

    sit({"rb_t1_q2": "B", "rb_t3_q1": changed[0], "rb_t2_q2": "A"}, "one")
    shot("report1", "#quiz-app", 20, {"finding": app.locator(".finding").first, "again": app.get_by_role("button", name="Sit it again, three weeks later")})
    app.get_by_role("button", name="Sit it again, three weeks later").click()
    sit({"rb_t1_q2": "B", "rb_t3_q1": changed[1]}, "two")
    rec = app.locator(".finding.recurring").first
    shot("report2", "#quiz-app", 20, {"finding": rec, "cite": rec.locator(".cite"), "confirm": rec.get_by_role("button", name="Teacher: confirm")})
    rec.get_by_role("button", name="Teacher: confirm").click()
    shot("confirmed", "#quiz-app", 20, {"finding": rec, "status": rec.locator(".review .note")})

    ai = pg.locator(".ai-report").first
    ai.evaluate("e=>e.id='ai0'")
    btn = ai.get_by_role("button", name="Run it live")
    btn.evaluate("e=>e.scrollIntoView({block:'center'})"); pg.wait_for_timeout(150)
    pg.screenshot(path=str(out / "live_before.png")); meta["live_before"] = {"btn": btn.bounding_box()}
    btn.click()
    pg.wait_for_function("document.querySelector('#ai0 .ai-source').textContent.startsWith('Live')", timeout=40000)
    shot("live_after", "#ai0", 30, {"source": ai.locator(".ai-source"), "finding": ai.locator(".finding").first})

    shot("class", "#class", 0, {"row": pg.locator("#class-view table").first.locator("tr").nth(1)})
    b.close()
(out / "meta.json").write_text(json.dumps(meta))
print(sorted(meta))
