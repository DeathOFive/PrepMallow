"""Run with Playwright and Chromium after building the workspace. No model download."""
# SPDX-License-Identifier: GPL-3.0-only
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

assets = Path(__file__).resolve().parents[1] / 'dist'
origin = 'https://appassets.androidplatform.net/workspace/'
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
    page = browser.new_page(viewport={"width": 366, "height": 744}, is_mobile=True, has_touch=True)
    page.set_default_timeout(5000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    def asset(route):
        file = (assets / route.request.url.removeprefix(origin)).resolve()
        if file.is_relative_to(assets) and file.is_file():
            route.fulfill(path=file)
        else:
            route.fulfill(status=404)
    page.route("**/*",asset)
    page.add_init_script("""window.PrepMallowAndroid = {
      ready(){}, piePackState(){return 'ready'}, takeIntro(){return false},
      askLocalPie(id,question,facts){ window.job = {id,question,facts} },
      stopPiePack(){window.stopped=true}, clearPieContext(){window.cleared=true}
    }""")
    page.goto(origin+'index.html')
    opener = page.locator("#pie-opener")
    drawer = page.locator("#pie-drawer")
    message = page.locator("#pie-request")
    expect(page.locator(".app-tool-row")).to_have_count(60)
    for width, height in [(320,590),(360,740),(366,744),(393,845),(412,880),(768,1024),(900,430)]:
        page.set_viewport_size({"width":width,"height":height})
        opener.click()
        expect(drawer).to_be_visible()
        page.wait_for_timeout(325)
        assert page.evaluate("""()=>{
          const panel = document.querySelector('#pie-drawer').getBoundingClientRect();
          const form = document.querySelector('.pie-session form').getBoundingClientRect();
          const fits = [...document.querySelectorAll('.app-header-inner,.app-filters,.pie-session,.pie-top')]
            .every(n=>n.scrollWidth<=n.clientWidth+1);
          return fits && panel.left>0 && Math.abs(panel.right-innerWidth)<1 &&
            document.documentElement.scrollWidth<=innerWidth && form.bottom<=innerHeight;
        }""")
        assert page.evaluate('prepmallowHandleBack()')
        expect(drawer).to_be_hidden()
    page.set_viewport_size({"width":366,"height":744})
    opener.click()
    message.fill("Hello")
    page.locator(".pie-minimize").click()
    expect(drawer).to_be_hidden()
    page.locator(".app-tool-row").first.click()
    opener.click()
    expect(message).to_have_value("Hello")
    page.locator(".pie-send").click()
    wait = page.locator(".pie-wait")
    expect(wait).to_be_visible()
    def event(kind, text):
        page.evaluate("""([type,text])=>dispatchEvent(new CustomEvent('pie-pack',
          {detail:{id:job.id,type,text}}))""",[kind,text])
    event('partial','Reading question · 12%')
    event('partial','TOOL:')
    expect(wait).to_be_visible()
    page.locator(".pie-stop").click()
    assert page.evaluate('stopped')
    message.fill("Hello")
    page.locator(".pie-send").click()
    event("partial","Hi there!")
    expect(wait).to_be_hidden()
    page.locator(".pie-minimize").click()
    expect(drawer).to_be_hidden()
    event("done","Hi there! What would you like to prepare?")
    expect(opener).to_have_attribute("data-activity","ready")
    opener.click()
    expect(page.locator(".pie-log")).to_contain_text("Hi there!")
    page.locator(".pie-settings summary").click()
    page.get_by_role("button",name="Clear chat").click()
    assert page.evaluate('cleared')
    expect(page.locator(".pie-starters")).to_be_visible()
    assert not errors, errors
    browser.close()
print("PASS responsive sidebar, draft, Android Back, stop, streaming, background reply and reset")
