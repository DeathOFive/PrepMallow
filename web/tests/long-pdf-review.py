"""Exercise the built workspace with Playwright, PyMuPDF and a simulated Android bridge."""
# SPDX-License-Identifier: GPL-3.0-only
import base64
import os
import uuid
import time
from pathlib import Path
import fitz
from playwright.sync_api import sync_playwright, expect

assets = Path(__file__).resolve().parents[1] / "dist"
origin = "https://appassets.androidplatform.net/workspace/"

def fixture(start, stop):
    with fitz.open() as doc:
        for n in range(start,stop+1):
            page = doc.new_page(width=288, height=432)
            page.insert_text((32,80), "Sheet %04d" % n, fontsize=22)
            if n == 1001:
                page.insert_text((32,110), "Bluebell budget: 639.")
        return doc.tobytes(garbage=3,deflate=True)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"),args=["--no-sandbox"])
    page = browser.new_page(viewport={"width":366,"height":744},is_mobile=True,has_touch=True,reduced_motion="reduce")
    page.set_default_timeout(12000)
    errors = []
    page.on("pageerror",lambda e:errors.append(str(e)))
    def asset(route):
        target = (assets/route.request.url.removeprefix(origin)).resolve()
        if target.is_relative_to(assets) and target.is_file():
            route.fulfill(path=target)
        else:
            route.fulfill(status=404)
    page.route("**/*",asset)
    imports={}
    page.route("**/import/*",lambda r:r.fulfill(body=imports[r.request.url.split("/")[-1]],content_type="application/pdf"))
    page.add_init_script("""window.PrepMallowAndroid={
      ready(){}, takeIntro(){return false}, piePackState(){return 'ready'},
      stopPiePack(){}, askLocalPie(id,q,facts){window.job={id,q,facts}},
      pick(kind){window.picked=kind},
      beginExport(mode,name,mime,size){window.exp={name,mime,size,bytes:''};return 'id'},
      appendExport(id,data){window.exp.bytes+=atob(data);return true},
      finishExport(){window.ready=true;return true}
    }""")
    loc = page.locator
    def btn(label):
        return page.get_by_role("button",name=label,exact=True)
    def capture(name):
        if os.environ.get("SHOTS"):
            page.wait_for_timeout(120)
            page.screenshot(path=str(Path(os.environ["SHOTS"])/(name+".png")))
    def until(expression, timeout=12000):
        deadline = time.monotonic() + timeout / 1000
        while not page.evaluate(expression):
            assert time.monotonic() < deadline, expression
            page.wait_for_timeout(50)
    def pick(name,data,kind="pdf"):
        until("window.picked === '" + kind + "'")
        token=str(uuid.uuid4())
        imports[token]=data
        files=[{"name":name,"mime":"application/pdf","id":token}] if data else []
        page.evaluate("""files=>{window.picked=null;dispatchEvent(new CustomEvent("prepmallow-import",
            {detail:{source:'picker',files,warnings:[]}}))}""",files)
        expect(loc(".pie-attach")).to_be_enabled()
    def output(target):
        page.evaluate("window.ready=false")
        target.click()
        until("window.ready")
        data=base64.b64decode(page.evaluate("btoa(exp.bytes)"))
        assert len(data)==page.evaluate("exp.size")
        return data
    def load(slug,data):
        page.evaluate("slug=>location.hash='/tools/'+slug",slug)
        page.wait_for_url(origin+"index.html#/tools/"+slug)
        expect(loc(".workspace")).to_be_visible()
        expect(loc(".entry-name")).to_have_count(0)
        loc(".workspace input[type=file]").first.set_input_files(
            {"name":"ledger.pdf","mimeType":"application/pdf","buffer":data})
        expect(loc(".entry-name")).to_contain_text("ledger.pdf")
    def run():
        loc(".run-button").click()
        expect(loc(".result-save").first).to_be_visible(timeout=30000)
        return output(loc(".result-save").first)
    page.goto(origin+"index.html")
    loc("#pie-opener").click()
    loc("#pie-request").fill("Draft")
    loc(".pie-starters button").nth(1).click()
    btn("Back").click()
    expect(loc(".pie-starters")).to_be_visible()
    expect(loc("#pie-request")).to_have_value("Draft")
    loc("#pie-request").fill("")
    btn("Browse tools").click()
    query=loc(".pie-menu input[type=search]")
    query.fill("merge")
    btn("Merge PDFs").click()
    assert page.evaluate("prepmallowHandleBack()")
    expect(query).to_have_value("merge")
    btn("Merge PDFs").click()
    btn("Advanced settings").click()
    btn("Back to PIE").click()
    expect(loc(".pie-poll>strong")).to_have_text("Merge PDFs")
    print("PASS draft, search, Back, Android Back, advanced settings")
    btn("Choose PDFs").click()
    pick("Part A.pdf",fixture(1,501))
    btn("Add another PDF").click()
    pick(None,None)
    expect(loc(".pie-file-header strong")).to_have_text("Part A.pdf")
    btn("Add another PDF").click()
    pick("Part B.pdf",fixture(502,1001))
    expect(loc(".pie-merge-order li")).to_have_count(2)
    capture("order")
    btn("Merge PDFs").click()
    expect(btn("Save file")).to_be_visible(timeout=30000)
    capture("result")
    merged=output(btn("Save file"))
    with fitz.open(stream=merged,filetype="pdf") as doc:
        assert len(doc)==1001
        assert all(p.get_text().startswith("Sheet %04d"%(p.number+1)) for p in doc)
    print("PASS picker cancel, append and merge, verified text and order on 1001 pages")
    btn("Back").click()
    expect(btn("Save file")).to_be_visible()
    expect(loc(".pie-file-header strong")).to_contain_text("2 files")
    btn("Minimize PIE").click()
    load("organize-pdf",merged)
    expect(loc(".pdf-page")).to_have_count(8)
    expect(loc(".pdf-page img")).to_have_count(8,timeout=15000)
    loc(".page-controls summary").click()
    loc("#page-range").fill("1, 1001")
    btn("Select pages").click()
    expect(loc(".page-organizer-title")).to_contain_text("2 of 1001 kept")
    btn("Keep all").click()
    loc(".page-controls summary").click()
    btn("Next pages").click()
    expect(loc(".page-nav")).to_contain_text("9–16")
    btn("Previous pages").click()
    page.get_by_label("Go to page",exact=True).fill("1001")
    btn("Go to page").click()
    expect(loc(".pdf-page")).to_have_count(1)
    expect(loc(".pdf-page img")).to_have_count(1)
    btn("Rotate page 1001 clockwise").click()
    capture("jump")
    btn("Previous pages").click()
    btn("Next pages").click()
    assert "90deg" in loc(".pdf-page img").get_attribute("style")
    with fitz.open(stream=run(),filetype="pdf") as doc:
        assert len(doc)==1001 and doc[1000].rotation==90 and doc[999].rotation==0
        assert "Bluebell" in doc[1000].get_text()
    print("PASS bounded previews, jump, retained last-page rotation, full PDF export")
    load("extract-pdf-text",merged)
    text=run().decode("utf-8")
    assert text.count("Sheet ")==1001 and "Bluebell budget" in text
    print("PASS combined text extraction through page 1001")
    load("pdf-reverse",merged)
    with fitz.open(stream=run(),filetype="pdf") as doc:
        assert len(doc)==1001 and "Bluebell" in doc[0].get_text() and "Sheet 0001" in doc[-1].get_text()
    print("PASS reverse 1001 pages")
    load("split-pdf",merged)
    loc(".work-options select").first.select_option("fixed")
    page.get_by_label("Pages per part",exact=True).fill("550")
    with fitz.open(stream=run(),filetype="pdf") as doc:
        assert len(doc)==550
    with fitz.open(stream=output(loc(".result-save").last),filetype="pdf") as doc:
        assert len(doc)==451 and "Bluebell" in doc[-1].get_text()
    print("PASS fixed split into 550 + 451 pages")
    loc("#pie-opener").click()
    loc(".pie-settings summary").click()
    btn("Clear chat").click()
    loc(".pie-attach").click()
    pick("ledger.pdf",merged,"any")
    page.evaluate("""() => {
        const read = File.prototype.arrayBuffer;
        window.reads = 0;
        File.prototype.arrayBuffer = function() {
            if (this.name==='ledger.pdf') window.reads++;
            return read.call(this);
        };
    }""")
    loc("#pie-request").fill("What is the Bluebell budget?")
    loc("#pie-request").press("Enter")
    until("!!window.job",timeout=30000)
    facts=page.evaluate("job.facts")
    assert "p.1001" in facts and "639" in facts, facts
    print("PASS on-device excerpt selection includes the final page")
    assert page.evaluate("window.reads") == 1
    page.evaluate("""() => {
        dispatchEvent(new CustomEvent("pie-pack", {detail:{id:job.id,type:"done",text:"639."}}));
        window.job=null;
    }""")
    loc("#pie-request").fill("What is on Sheet 0789?")
    loc("#pie-request").press("Enter")
    until("!!window.job")
    assert "p.789" in page.evaluate("job.facts")
    assert page.evaluate("window.reads") == 1
    print("PASS follow-up ranked new evidence without reopening the PDF")
    assert not errors,errors
    browser.close()
