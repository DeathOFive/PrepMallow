"""Exercise the built chat UI and its real processors. Requires Chromium, Playwright, PyMuPDF and Pillow.
Optionally pass two image paths whose bytes are WebP and whose extension is JPG.
"""
# SPDX-License-Identifier: GPL-3.0-only
from pathlib import Path
from io import BytesIO
from zipfile import ZipFile
import os, sys, base64, uuid
import fitz
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright, expect

origin="https://appassets.androidplatform.net/workspace/"
root=Path(os.getenv("PIE_ASSETS",Path(__file__).resolve().parents[1]/"dist")).resolve()
def sample(index):
    if len(sys.argv)>index:
        return Path(sys.argv[index]).read_bytes()
    # Existing icon as the fixture. The app performs all output conversions.
    data=BytesIO()
    with Image.open(root/"icon.png") as im:
        im.convert("RGB").save(data,"WEBP",lossless=True)
    return data.getvalue()

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"))
    page=browser.new_page(viewport={"width":360,"height":780},is_mobile=True,has_touch=True,reduced_motion="reduce")
    page.set_default_timeout(7500)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    imports={}
    def serve(route):
        url=route.request.url
        if "/import/" in url:
            route.fulfill(body=imports[url.split("/")[-1]],content_type="application/octet-stream")
            return
        resource=(root/url.removeprefix(origin)).resolve()
        assert resource.is_relative_to(root) and resource.is_file(),url
        route.fulfill(path=resource)
    page.route("**/*",serve)
    page.add_init_script("""window.calls=[];window.PrepMallowAndroid={
      ready(){},takeIntro(){return false},piePackState(){return 'ready'},
      pick(){window.picking=true}, clearPieContext(){},stopPiePack(){},
      askLocalPie(id,q,facts,history){calls.push({id,q,facts,history})},
      beginExport(mode,name,mime,size){window.result={name,mime,size,bytes:''};return 'id'},
      appendExport(id,data){result.bytes+=atob(data);return true},
      finishExport(){window.saved=true;return true}
    }""")
    loc=page.locator
    def btn(name):return page.get_by_role("button",name=name,exact=True)
    def open_chat():
        page.goto(origin+"index.html")
        loc("#pie-opener").click()
    def submit(q):
        loc("#pie-request").fill(q)
        return page.evaluate("""() => {
          const now=performance.now();document.querySelector('.pie-session form').requestSubmit();
          return {ms:performance.now()-now,answer:document.querySelector('.pie-turn:last-child>p')?.textContent,
             calls:calls.length}
        }""")
    def immediate(q):
        r=submit(q)
        assert r["answer"] and not r["calls"],(q,r)
        return r["answer"]
    def event(kind,text):
        page.evaluate("""([type,text])=>dispatchEvent(new CustomEvent('pie-pack',
          {detail:{id:calls.at(-1).id,type,text}}))""",[kind,text])
    def until(expression):
        for _ in range(250):
            if page.evaluate(expression):return
            page.wait_for_timeout(30)
        raise AssertionError(expression)
    def attach(data,name,mime,via_plan=False):
        (loc(".pie-process") if via_plan else loc(".pie-attach")).click()
        until("window.picking===true")
        token=str(uuid.uuid4())
        imports[token]=data
        page.evaluate("""item=>{window.picking=false;dispatchEvent(new CustomEvent('prepmallow-import',
          {detail:{source:'picker',files:[item],warnings:[]}}))}""",{"name":name,"id":token,"mime":mime})
        expect(loc(".pie-attach")).to_be_enabled()
        expect(loc(".pie-file-header")).to_contain_text(name)
    def save():
        page.evaluate("window.saved=false")
        loc(".pie-process").click()
        btn("Save file").last.wait_for()
        expect(loc(".pie-process")).to_be_enabled()
        btn("Save file").last.click()
        until("window.saved")
        data=base64.b64decode(page.evaluate("btoa(result.bytes)"))
        assert len(data)==page.evaluate("result.size")
        return data
    def capture(name):
        if os.getenv("SHOTS"):page.screenshot(path=str(Path(os.environ["SHOTS"])/(name+".png")))
    open_chat()
    for q in ["Lossy or lossless?","Lossy or lossless","Explain?","Lossy or lossless?","Yes"]:
        res=submit(q)
        assert res["calls"]==0 and res["answer"] and res["answer"]!=q,res
        if q.startswith("Lossy"):
            assert all(w in res["answer"] for w in ["Lossy","Lossless","JPEG","PNG","photo"])
        if q=="Explain?":assert "tiny letters" in res["answer"]
        if q=="Yes":assert "Which result" in res["answer"]
    expect(loc(".pie-process")).to_have_count(0)
    expect(loc(".pie-advice button")).to_have_count(2)
    print("PASS immediate explanations, follow-up, no ambiguous execution, no model calls",flush=True)
    immediate("Lossless")
    expect(loc(".pie-poll>strong")).to_have_text("Convert images")
    attach(sample(1),"screen.jpg","image/jpeg",True)
    btn("Use detected WebP").click()
    expect(loc(".pie-file-header")).to_contain_text("screen.webp")
    expect(loc(".pie-poll>strong")).to_have_text("Convert images")
    expect(loc('.pie-poll [data-value="image/png"]')).to_have_attribute("aria-pressed","true")
    expect(loc(".pie-output")).to_have_count(0)
    data=save()
    pic=Image.open(BytesIO(data));source=Image.open(BytesIO(sample(1)))
    assert pic.format=="PNG" and pic.size==source.size
    assert ImageChops.difference(pic.convert("RGB"),source.convert("RGB")).getbbox() is None
    print("PASS WebP labelled JPG to same-pixel PNG",pic.size,len(data),"bytes",flush=True)
    capture("png")
    open_chat()
    attach(sample(2),"upload.jpg","image/jpeg")
    btn("Use detected WebP").click()
    expect(loc(".pie-file-header")).to_contain_text("upload.webp")
    assert "WebP" in immediate("What is the file size?")
    immediate("Make it JPEG under 100 KB at 640x480")
    immediate("Actually 65 KB")
    expect(page.get_by_label("Maximum size (KB)",exact=True)).to_have_value("65")
    expect(page.get_by_label("Width (px)",exact=True)).to_have_value("640")
    expect(loc('.pie-poll [data-value="image/jpeg"]')).to_have_attribute("aria-pressed","true")
    assert not loc(".pie-output").count()
    processed=save()
    out=Image.open(BytesIO(processed))
    assert out.format=="JPEG" and out.size==(640,480) and len(processed)<=65000
    print("PASS follow-up limit with preserved dimensions and JPEG",out.size,len(processed),"bytes",flush=True)
    capture("jpeg")
    open_chat()
    immediate("How do I turn a photo into a WebP under 80 KB?")
    immediate("Yes")
    attach(sample(1),"picture.webp","image/webp",True)
    expect(page.get_by_label("Maximum size (KB)",exact=True)).to_have_value("80")
    webp=save()
    assert Image.open(BytesIO(webp)).format=="WEBP" and len(webp)<=80000
    print("PASS advice to draft to real WebP",len(webp),"bytes",flush=True)
    open_chat()
    attach(sample(1),"photo.webp","image/webp")
    immediate("Make it lossless under 5 KB")
    loc(".pie-process").click()
    expect(loc(".pie-result")).to_contain_text("full-size PNG needs")
    expect(btn("Save file")).to_have_count(0)
    immediate("Use 2 MB instead")
    png=save()
    assert Image.open(BytesIO(png)).format=="PNG" and len(png)<=2000000
    print("PASS impossible PNG target failed visibly, higher target kept PNG",len(png),"bytes",flush=True)
    open_chat()
    attach(b"Bluebell budget is 639 dollars.\nDeadline is May 9.","memo.txt","text/plain")
    immediate("Convert this to Word")
    doc=save()
    assert b"Bluebell" in ZipFile(BytesIO(doc)).read("word/document.xml")
    btn("Use in next task").last.click()
    expect(loc(".pie-file-header")).to_contain_text(".docx")
    immediate("Make this a PDF")
    with fitz.open(stream=save(),filetype="pdf") as pdf:
        assert "Bluebell" in pdf[0].get_text()
    btn("Use in next task").last.click()
    expect(loc(".pie-file-header")).to_contain_text(".pdf")
    assert "images" in immediate("Is PDF compression lossy or lossless?")
    immediate("Compress to 0.5 MB")
    expect(page.get_by_label("Maximum size (KB)",exact=True)).to_have_value("500")
    scanned=save()
    with fitz.open(stream=scanned,filetype="pdf") as pdf:assert len(pdf)==1 and len(scanned)<=500000
    print("PASS text → DOCX → PDF → compressed scan",len(scanned),"bytes",flush=True)
    open_chat()
    attach(b"The Bluebell budget is 639 dollars. The other budget is 739 dollars.","memo.txt","text/plain")
    submit("What is the Bluebell budget?")
    until("calls.length===1")
    event("partial","The budget is 739 dollars.")
    expect(loc(".pie-turn>p").last).to_have_text("")
    event("done","The budget is 739 dollars.")
    expect(loc(".pie-turn>p").last).to_contain_text("639")
    assert "739" not in loc(".pie-turn>p").last.inner_text()
    open_chat()
    submit("Hello")
    event("partial","Hello?")
    expect(loc(".pie-turn>p").last).to_have_text("")
    event("done","Hello:\nHello:\nHello:")
    expect(loc(".pie-turn>p").last).to_contain_text("resize")
    print("PASS blocked echoed streams, repeated labels and unsupported number",flush=True)
    assert not errors, errors
    browser.close()
