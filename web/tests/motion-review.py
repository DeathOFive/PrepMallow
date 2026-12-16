"""Run after npm run build. Checks live animations in the minified Android workspace."""
# SPDX-License-Identifier: GPL-3.0-only
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

origin = "https://appassets.androidplatform.net/workspace/"
assets = Path(__file__).resolve().parents[1] / "dist"

def serve(route):
    path = (assets / route.request.url.removeprefix(origin)).resolve()
    if path.is_relative_to(assets) and path.is_file():
        route.fulfill(path=path)
    else:
        route.fulfill(status=404)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"))
    page = browser.new_page(viewport={"width":366, "height":744}, is_mobile=True, has_touch=True,
                            reduced_motion="no-preference")
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.route("**/*", serve)
    page.add_init_script("""window.PrepMallowAndroid = {
        ready(){}, takeIntro(){return false}, piePackState(){return 'ready'}
    }""")
    page.goto(origin + "index.html")
    expect(page.locator(".app-tool-row")).to_have_count(60)

    def tap(selector):
        page.locator(selector).first.click()

    def motion(*names):
        # Measure the actual CSS and Web Animations timelines, including animation completion.
        data = page.evaluate("""async names => {
          const byName = a => a.animationName || a.id;
          const start = performance.now();
          while (performance.now() - start < 2400) {
            const active = document.getAnimations().filter(a => a.playState === 'running');
            const found = names.map(name => active.find(a => byName(a) === name));
            if (found.every(Boolean)) {
              const stats = found.map(a => [byName(a), a.effect.getTiming().duration]);
              await Promise.all(found.map(a => a.finished));
              return stats;
            }
            await new Promise(requestAnimationFrame);
          }
          return [];
        }""", list(names))
        assert data == [[n,300] for n in names], (names,data)
        print("PASS 300 ms", *names, flush=True)

    def device_back():
        assert page.evaluate("prepmallowHandleBack()")

    def check_exit(selector, name):
        dialog = page.locator(selector)
        expect(dialog).to_have_attribute("data-closing","true")
        assert dialog.evaluate("""async node => {
          const anim = node.getAnimations().find(a => a.animationName?.endsWith('-out'));
          if (!anim) return false;
          while (anim.playState === 'running' && anim.currentTime < 125)
            await new Promise(requestAnimationFrame);
          return node.open && getComputedStyle(node).transform !== 'none';
        }"""), name
        motion(name)
        expect(dialog).to_be_hidden()

    tap('.app-filters [aria-label="PDF"]')
    motion("pm-filter-forward","pm-underline","pm-press")
    tap('.app-filters [aria-label="All tools"]')
    motion("pm-filter-back")
    tap(".app-quick-card")
    motion("pm-push","pm-retreat")
    first = page.url
    tap(".app-related .app-tool-row")
    motion("pm-push","pm-retreat")
    device_back()
    motion("pm-pop","pm-return")
    assert page.url == first
    tap(".app-header-leading .app-icon-button")
    motion("pm-pop","pm-return")

    tap("#pie-opener")
    motion("pm-push","pm-fade-in")
    tap(".pie-nav button:last-child")
    motion("pm-pie-forward")
    tap(".pie-tool-list button")
    motion("pm-pie-forward")
    device_back()
    motion("pm-pie-back")
    tap(".pie-nav button")
    motion("pm-pie-back")
    tap(".pie-minimize")
    check_exit("#pie-drawer","pm-drawer-out")
    expect(page.locator("#pie-opener")).to_be_focused()

    page.evaluate("location.hash='#/tools/merge-pdf'")
    motion("pm-push","pm-retreat")
    tap(".sample-button")
    expect(page.locator(".entry")).to_have_count(2)
    motion("pm-rise")
    tap('.entry [aria-label="Move notes.pdf up"]')
    motion("pm-reorder")
    expect(page.locator(".entry-name strong").first).to_have_text("notes.pdf")
    tap(".run-button")
    tap(".result-actions [aria-label^='Preview ']")
    motion("pm-open")
    expect(page.locator(".app-preview-page")).to_be_visible()
    tap('[aria-label="Next page"]')
    motion("pm-preview-forward")
    tap('[aria-label="Previous page"]')
    motion("pm-preview-back")
    device_back()
    check_exit(".file-dialog","pm-preview-out")

    # No native view transitions on older WebViews.
    page.evaluate("Object.defineProperty(document,'startViewTransition',{value:undefined})")
    tap(".app-header-leading .app-icon-button")
    motion("pm-route-back")
    tap(".app-quick-card")
    motion("pm-route-forward")
    device_back()
    motion("pm-route-back")

    # Switching to reduced motion in flight must complete dismissal, including focus restoration.
    tap("#pie-opener")
    tap(".pie-minimize")
    page.emulate_media(reduced_motion="reduce")
    expect(page.locator("#pie-drawer")).to_be_hidden()
    tap(".app-quick-card")
    expect(page.locator(".workspace")).to_be_visible()
    tap("#pie-opener")
    tap(".pie-starters button")
    assert not page.evaluate("""document.getAnimations().some(a =>
        (a.animationName || a.id || '').startsWith('pm-'))""")
    tap(".pie-minimize")
    expect(page.locator("#pie-drawer")).to_be_hidden()
    assert not errors, errors
    print("PASS reduced motion, keyboard focus and Android Back")
    browser.close()
