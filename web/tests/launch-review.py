import os
from playwright.sync_api import sync_playwright
with sync_playwright() as pl:
 b=pl.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--no-sandbox'])
 for mode in ['normal','reduce','restored','share','skip','tool']:
  p=b.new_page(viewport={'width':360,'height':780},reduced_motion='reduce' if mode=='reduce' else 'no-preference')
  errors=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.add_init_script('window.PrepMallowAndroid={ready(){},piePackState(){return "ready"},takeIntro(){return '+('false' if mode in ['restored','share'] else 'true')+'},stopPiePack(){},disablePie(){}}')
  p.goto('http://127.0.0.1:8251/'+('#/tools/resize-image' if mode=='tool' else ''))
  if mode in ['normal','skip']:
   assert p.locator('#mallow-launch').count()
   if mode=='skip': p.mouse.click(90,250)
   p.wait_for_selector('#mallow-launch',state='detached',timeout=3150 if mode=='normal' else 400)
   assert p.locator('.app-wordmark img').is_visible()
   assert not p.locator('.workspace').count()
   for i,route in enumerate(['smart-prep','photo-workflow','images-to-pdf','verify-download']):
    p.locator('.app-quick-card').nth(i).click()
    p.wait_for_selector('.workspace')
    assert route in p.url
    p.get_by_label('Back to tools').click()
    p.wait_for_selector('.app-home')
    assert not p.locator('#mallow-launch').count()
  else:assert not p.locator('#mallow-launch').count()
  assert not errors,errors
  print('PASS',mode)
  p.close()
