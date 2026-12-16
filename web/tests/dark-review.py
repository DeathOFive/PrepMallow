import os
from playwright.sync_api import sync_playwright
with sync_playwright() as pl:
 b=pl.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--no-sandbox'])
 for scheme in ['light','dark']:
  p=b.new_page(viewport={'width':390,'height':844},color_scheme=scheme,reduced_motion='reduce')
  p.set_default_timeout(3000)
  errors=set()
  p.on("pageerror",lambda e:errors.add(str(e)))
  p.add_init_script("""window.PrepMallowAndroid={ready(){},supportsPieOnline(){return true},piePackState(){return "ready"},disablePie(){},stopPiePack(){}}""")
  def check():
   assert p.evaluate('getComputedStyle(document.documentElement).colorScheme')=='dark'
   issues=p.evaluate("""()=>[...document.querySelectorAll('body *')].filter(e=>e.getClientRects().length&&e.tagName!=='CANVAS').flatMap(e=>{
    let s=getComputedStyle(e),rgb=v=>(v.match(/[0-9.]+/g)||[]).map(Number), [r,g,b,a=1]=rgb(s.backgroundColor);
    // The selected tab paints its colored background on a pseudo-element.
    if (e.matches('.app-filters [aria-pressed=true]') && a===0)
       [r,g,b,a=1]=rgb(getComputedStyle(e,'::before').backgroundColor);
    if(r>180&&b>170&&g>170&&a>.65&&!e.matches('[aria-pressed=true],.pie-send,.pie-process,.pie-stop'))return ['light: '+e.className+' '+s.backgroundColor];
    if([...e.childNodes].some(x=>x.nodeType===3&&x.textContent.trim())&&Math.max(...rgb(s.color))<132&&!(r>160||e.matches('.app-open')))return ['dim: '+e.className+' '+s.color];
    return []})""")
   errors.update(issues)
  p.goto('http://127.0.0.1:8251/');p.wait_for_selector('.app-tool-row');check()
  p.locator('#pie-opener').click();p.locator('#pie-request').fill('merge pdfs');p.locator('#pie-request').press('Enter');p.locator('.pie-settings summary').click();check()
  p.locator('.pie-settings summary').click();p.locator('.pie-minimize').click();p.locator('.app-privacy-link').click();p.wait_for_selector('.app-privacy');check()
  p.get_by_label('Back to tools').click();p.wait_for_selector('.app-tool-row')
  for i in range(60):
   p.locator('.app-tool-row').nth(i).click();p.wait_for_selector('.workspace');check()
   if p.locator('.sample-button').count():
    p.locator('.sample-button').first.click();p.wait_for_timeout(110);check()
    if i==0:
     p.locator('.run-button').click();p.wait_for_selector('.result-item',timeout=6000);check()
   p.get_by_label('Back to tools').click();p.wait_for_selector('.app-tool-row')
  print(scheme,errors);assert not errors,errors
  p.close()
