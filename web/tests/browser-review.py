"""Build web, then run with Playwright and an installed Chromium browser."""
import argparse
import base64
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright


def run(chromium=None):
    assets = Path(__file__).resolve().parents[1] / "dist"
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=assets))
    Thread(target=server.serve_forever, daemon=True).start()
    origin = f"http://127.0.0.1:{server.server_port}/"
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=chromium)
            page = browser.new_page(viewport={"width": 360, "height": 800})
            remote = []
            page.on("request", lambda req: remote.append(req.url) if req.url.startswith("http") and not req.url.startswith(origin) else None)
            page.add_init_script("""window.PrepMallowAndroid={
                ready(){},piePackState(){return 'ready'},takeIntro(){return false},
                beginExport(a,name,type){window.transfer={name,type,bytes:[]};return "test"},
                appendExport(id,data){transfer.bytes.push(Uint8Array.from(atob(data),c=>c.charCodeAt(0)));return true},
                finishExport(){const link=document.createElement('a');link.download=transfer.name;
                  link.href=URL.createObjectURL(new Blob(transfer.bytes,{type:transfer.type}));link.click();return true;}
            }""")
            page.goto(origin)
            png = page.evaluate("""() => {
                const canvas = document.createElement('canvas');
                canvas.width = 1000; canvas.height = 260;
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = 'white'; ctx.fillRect(0, 0, 1000, 260);
                ctx.fillStyle = 'black'; ctx.font = '48px sans-serif';
                ctx.fillText('PrepMallow offline test', 35, 85);
                ctx.fillText('Sample text number 42', 35, 180);
                return canvas.toDataURL().split(',')[1];
            }""")
            image = {"name": "scan.png", "mimeType": "image/png", "buffer": base64.b64decode(png)}
            page.locator("#pie-opener").click()
            page.locator("#pie-request").fill("Make a WebP under 120 KB at 640x480")
            page.locator(".pie-send").click()
            page.get_by_role("button", name="Advanced settings").click()
            page.locator(".workspace input[type=file]").first.set_input_files(image)
            page.get_by_role("button", name="Prepare photos").click()
            expect(page.get_by_text("640 × 480 px", exact=True).first).to_be_visible()
            with page.expect_download() as download:
                page.get_by_role("button", name="Save scan-ready.webp").click()
            data = Path(download.value.path()).read_bytes()
            assert data[:4] == b"RIFF" and data[8:12] == b"WEBP" and len(data) <= 120_000

            page.goto(origin + "#/tools/image-ocr")
            # A view transition can still be taking its snapshot of the previous form.
            expect(page.locator(".workspace .run-button")).to_have_text("Read text")
            page.locator(".workspace input[type=file]").first.set_input_files(image)
            page.get_by_role("button", name="Read text", exact=True).click()
            page.get_by_role("button", name="Stop").click()
            expect(page.get_by_text("Stopped. Your files are still here.")).to_be_visible()
            page.get_by_role("button", name="Read text", exact=True).click()
            button = page.get_by_role("button", name="Save scan-text.txt")
            expect(button).to_be_visible(timeout=100000)
            with page.expect_download() as download:
                button.click()
            text = Path(download.value.path()).read_text()
            assert "PrepMallow offline test" in text and "Sample text number 42" in text

            page.goto(origin + "#/tools/privacy-review")
            expect(page.locator(".workspace .run-button")).to_have_text("Review file")
            page.get_by_role("button", name="Try a sample").click()
            page.get_by_role("button", name="Review file").click()
            expect(page.locator(".result-facts div").filter(has_text="Email addresses").locator("dd")).to_have_text("1")
            page.goto(origin)
            page.locator("#pie-opener").click()
            page.locator(".pie-settings summary").click()
            page.locator(".pie-settings select").select_option("ur")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            assert not remote, remote
            browser.close()
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--chromium", help="Path to an installed Chromium executable")
    run(parser.parse_args().chromium)
