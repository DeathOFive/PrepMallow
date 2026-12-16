"""Run from the source root after npm run build. Pass the path of the pinned GGUF as argument 1."""
# SPDX-License-Identifier: GPL-3.0-only
import os,sys,tempfile,subprocess,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

root=Path(__file__).resolve().parents[2]
assets=root/"web/dist"
origin="https://appassets.androidplatform.net/workspace/"
model=Path(sys.argv[1]).resolve()
native=root/"app/src/main/java/com/saaimsohail/prepmallow"
with tempfile.TemporaryDirectory() as classes,sync_playwright() as pw:
    subprocess.run(["javac","-encoding","UTF-8","-d",classes,native/"PieModel.java",native/"PiePack.java",root/"native/tests/ReviewAnswer.java"],check=True)
    b=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"))
    page=b.new_page(viewport={"width":360,"height":760},is_mobile=True,reduced_motion="reduce")
    page.set_default_timeout(5000)
    def serve(route):
        path=(assets/route.request.url.removeprefix(origin)).resolve()
        assert path.is_relative_to(assets) and path.is_file()
        route.fulfill(path=path)
    page.route("**/*",serve)
    page.add_init_script("""window.PrepMallowAndroid={ready(){},takeIntro(){return false},piePackState(){return "ready"},
        askLocalPie(id,q,facts,history){window.job={id,q,facts,history}}}""")
    for passage,question,required in [
        ("The Bluebell project budget is 639 dollars in total.","What is the Bluebell budget?","639"),
        ("Please submit the finished report before May 9.","What is the deadline?","May 9")]:
        page.goto(origin+"index.html")
        page.locator("#pie-opener").click()
        page.locator(".pie-session input[type=file]").set_input_files(
            {"name":"report.txt","mimeType":"text/plain","buffer":passage.encode()})
        expect(page.locator(".pie-file-header")).to_contain_text("report.txt")
        page.locator("#pie-request").fill(question)
        page.locator("#pie-request").press("Enter")
        deadline=time.monotonic()+6
        while not page.evaluate("window.job"):
            assert time.monotonic()<deadline
            page.wait_for_timeout(25)
        job=page.evaluate("window.job")
        assert job["history"]=="[]" and job["facts"].startswith("FILE_EXCERPT ")
        generated=subprocess.check_output(["java","-cp",classes,"com.saaimsohail.prepmallow.ReviewAnswer",model,job["q"],job["facts"]],text=True,timeout=120)
        page.evaluate("""text=>dispatchEvent(new CustomEvent("pie-pack",{detail:{id:job.id,type:"done",text}}))""",generated)
        answer=page.locator(".pie-turn>p").last.inner_text()
        print(question,"\nModel",generated,"\nDisplayed",answer,flush=True)
        assert required in answer and "2023" not in answer and answer!=question
    b.close()
