"""React frontend acceptance: build contract, loader, skeleton, PDF, a11y, layout.

The Playwright flows run against the real FastAPI server serving the built
`apps/web` output, so they cover the same artefact Docker serves.
"""

import json
import re
import threading
from pathlib import Path

import pytest
import uvicorn
from fastapi.testclient import TestClient
from playwright.sync_api import expect

from services.api.main import app

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "apps" / "web"
FRONTEND = ROOT / "frontend"
AXE = FRONTEND / "node_modules" / "axe-core" / "axe.min.js"
PORT = 8779


@pytest.fixture(scope="module")
def web_server():
    config = uvicorn.Config(app, host="127.0.0.1", port=PORT, log_level="error")
    server = uvicorn.Server(config)
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    for _ in range(60):
        if server.started:
            break
        threading.Event().wait(0.1)
    if not server.started:
        pytest.fail("frontend server did not start")
    yield f"http://127.0.0.1:{PORT}"
    server.should_exit = True
    thread.join(timeout=5)


def say(page, text):
    page.locator("#text").fill(text)
    page.locator("#send").click()


def open_session(page, base_url):
    page.goto(base_url + "/")
    page.locator("#consent-yes").click()
    page.locator("#app").wait_for(state="visible")


HELPER_DELAY_SCRIPT = """
  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (/\\/v1\\/session\\/[^/]+\\/helper/.test(url)) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
    return originalFetch(input, init);
  };
"""

I18N_DELAY_SCRIPT = """
  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (url.includes('/i18n/en.json')) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
    return originalFetch(input, init);
  };
"""


def reach_review(page, base_url, delay_ms=0):
    if delay_ms:
        # Delay inside the page: sleeping in a route handler blocks the
        # Playwright sync dispatcher, so the skeleton would be gone by the time
        # the test could measure it.
        page.add_init_script(HELPER_DELAY_SCRIPT)
    open_session(page, base_url)
    say(page, "deposit")
    page.locator(".chip", has_text="State Bank of India").wait_for(state="visible")
    page.locator(".chip", has_text="State Bank of India").click()
    page.frame_locator("#portal-frame").locator("[data-field='account_no']").fill("12345678901")
    page.locator("#sensitive-done").click()
    page.locator("#text").wait_for(state="visible")
    say(page, "5000")
    page.locator(".choice[data-command='yes']").wait_for(state="visible")
    page.locator(".choice[data-command='yes']").click()
    page.locator("#sensitive-done").wait_for(state="visible")
    page.frame_locator("#portal-frame").locator("[data-field='otp']").fill("123456")
    page.locator("#sensitive-done").click()
    page.locator("[data-testid='review-card']").wait_for(state="visible")


def test_build_emits_only_paths_the_backend_serves():
    index = (WEB / "index.html").read_text(encoding="utf-8")
    assert 'src="/app.js"' in index
    assert 'href="/styles.css"' in index
    assert "/assets/" not in index
    assert (WEB / "app.js").stat().st_size < 500_000, "single entry bundle grew unexpectedly"
    # Runtime assets owned by the backend must survive a frontend build.
    for name in (
        "audio.js",
        "audio-worklet.js",
        "stt-policy.js",
        "site-open.js",
        "sw.js",
        "manifest.webmanifest",
        "icons/icon-192.png",
        "icons/icon-512.png",
    ):
        assert (WEB / name).exists(), f"{name} was removed by the build"


def test_served_html_carries_seo_metadata_and_crawlable_content():
    body = TestClient(app).get("/").text
    assert "<title>Bolo Sahayak" in body
    assert 'name="description"' in body
    assert 'property="og:title"' in body
    assert 'name="twitter:card"' in body
    assert 'name="theme-color"' in body
    assert "<main" in body and "<h1>" in body
    assert "voice-first" in body.lower()
    # No canonical until a production domain is confirmed.
    assert 'rel="canonical"' not in body


def test_initial_loader_is_white_centred_and_dismisses(page, web_server):
    page.add_init_script(I18N_DELAY_SCRIPT)
    page.goto(web_server + "/", wait_until="domcontentloaded")
    loader = page.locator(".initial-loader")
    expect(loader).to_be_visible(timeout=4000)
    background = page.evaluate("() => getComputedStyle(document.querySelector('.initial-loader')).backgroundColor")
    assert background == "rgb(255, 255, 255)"
    stage = page.evaluate(
        """() => {
          const ball = document.querySelector('.loader__ball canvas');
          const fallback = document.querySelector('.loader__fallback');
          return { webgl: Boolean(ball), fallback: Boolean(fallback) };
        }"""
    )
    assert stage["webgl"] or stage["fallback"], "loader rendered neither the ball nor its fallback"

    expect(loader).to_be_hidden(timeout=12000)
    expect(page.locator("#consent-gate")).to_be_visible()
    assert page.locator("#consent-gate").bounding_box()["width"] > 0


def test_review_skeleton_reserves_the_final_layout(page, web_server):
    reach_review(page, web_server, delay_ms=900)
    rows = page.locator("[data-testid='review-rows']")
    card = page.locator("[data-testid='review-card']")
    step_note = page.locator("#step-note")

    expect(rows.locator(".skeleton__line").first).to_be_visible(timeout=5000)
    during = {
        "rows": rows.bounding_box(),
        "card": card.bounding_box(),
        "step": step_note.bounding_box(),
        "height": page.evaluate("() => document.documentElement.scrollHeight"),
    }

    expect(rows.locator(".skeleton__line")).to_have_count(0, timeout=10000)
    after = {
        "rows": rows.bounding_box(),
        "card": card.bounding_box(),
        "step": step_note.bounding_box(),
        "height": page.evaluate("() => document.documentElement.scrollHeight"),
    }

    for key in ("rows", "card", "step"):
        assert abs(during[key]["x"] - after[key]["x"]) <= 1, f"{key} moved horizontally"
        assert abs(during[key]["width"] - after[key]["width"]) <= 1, f"{key} changed width"
    assert abs(during["rows"]["height"] - after["rows"]["height"]) <= 2, "skeleton height differs"
    assert abs(during["card"]["height"] - after["card"]["height"]) <= 2, "card height shifted"
    assert abs(during["height"] - after["height"]) <= 4, "page height shifted after loading"


def test_pdf_download_is_a_real_masked_summary(page, web_server, tmp_path):
    reach_review(page, web_server)
    card_text = page.locator("[data-testid='review-card']").inner_text()
    assert "12345678901" not in card_text
    assert "123456" not in card_text
    assert "Application review" in card_text

    with page.expect_download() as download_info:
        page.get_by_role("button", name=re.compile("Download PDF")).click()
    download = download_info.value
    target = tmp_path / "summary.pdf"
    download.save_as(target)
    data = target.read_bytes()

    assert download.suggested_filename.endswith(".pdf")
    assert data.startswith(b"%PDF-1.4"), "not a PDF document"
    assert b"/Subtype /Image" in data and b"/Filter /DCTDecode" in data
    assert b"%%EOF" in data
    assert len(data) > 20_000, "PDF is suspiciously small"


@pytest.mark.skipif(not AXE.exists(), reason="axe-core is not installed in frontend/")
def test_no_axe_violations_on_consent_and_assistant(page, web_server):
    # The app sets `script-src 'self'`, which blocks inline <script> tags. A
    # CDP evaluation is not an inline script, so axe loads without weakening
    # the production CSP.
    axe_source = AXE.read_text(encoding="utf-8")
    page.goto(web_server + "/")
    page.locator("#consent-yes").wait_for(state="visible")
    page.evaluate(axe_source)

    def violations():
        return page.evaluate(
            """async () => {
              const result = await axe.run(document, {
                runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] }
              });
              return result.violations.map((v) => ({
                id: v.id, impact: v.impact, nodes: v.nodes.map((n) => n.target.join(' '))
              }));
            }"""
        )

    consent = violations()
    assert consent == [], "consent gate: " + json.dumps(consent, indent=2)

    page.locator("#consent-yes").click()
    page.locator("#app").wait_for(state="visible")
    session = violations()
    assert session == [], "assistant: " + json.dumps(session, indent=2)


@pytest.mark.parametrize(
    "size", [(1440, 900), (1280, 800), (768, 1024), (390, 844), (360, 800)]
)
def test_layout_is_stable_and_has_no_overflow(page, web_server, size):
    errors = []
    page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
    page.set_viewport_size({"width": size[0], "height": size[1]})
    open_session(page, web_server)

    assert page.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1")
    for selector in ("#mic", "#send", "#mic-test", "#helper"):
        box = page.locator(selector).bounding_box()
        assert box and box["height"] >= 48, f"{selector} is below the 48px touch target"
    assert page.locator("#stepper li").count() == 4
    assert page.locator("#app").bounding_box()["width"] <= size[0]
    assert errors == [], f"console errors at {size}: {errors}"


def test_private_mode_masks_digits_and_wipe_returns_to_consent(page, web_server):
    open_session(page, web_server)
    page.locator("#private").check()
    say(page, "deposit")
    expect(page.locator("#heard")).to_contain_text("deposit")
    page.locator(".chip", has_text="State Bank of India").click()
    page.frame_locator("#portal-frame").locator("[data-field='account_no']").fill("12345678901")
    page.locator("#sensitive-done").click()
    say(page, "5000")
    expect(page.locator("#prompt")).to_contain_text("5,000")
    # Digits in the masked transcript never reach the "what I heard" line.
    assert not re.search(r"\d{4}", page.locator("#heard").inner_text())

    page.locator("#wipe").click()
    expect(page.locator("#consent-gate")).to_be_visible()
    assert page.locator("#app").count() == 0
    assert page.locator("#consent-lang").input_value() == "en"
