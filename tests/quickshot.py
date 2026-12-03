import json
import os, time
from playwright.sync_api import sync_playwright
ROOT = '/workspace/repos/cute-holdem'
OUT = os.path.join(ROOT,'tests','shots')
stamp = time.strftime('%H%M%S')
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width':390,'height':844}, device_scale_factor=2, is_mobile=True)
    pg.goto('http://127.0.0.1:8793/', wait_until='networkidle')
    pg.fill('#nickInput','짜누님')
    pg.click('#btnCreate'); pg.wait_for_selector('#screenLobby.active'); pg.wait_for_timeout(400)
    for _ in range(5):
        pg.evaluate("() => document.querySelector('#btnAddBot').click()"); pg.wait_for_timeout(120)
    pg.evaluate("() => document.querySelector('#btnStart').click()")
    pg.wait_for_selector('#screenTable.active'); pg.wait_for_timeout(1800)
    done=False
    for i in range(120):
        st = pg.evaluate('window.__CH.state()')
        if st and st['phase']=='flop':
            pg.wait_for_timeout(400); done=True; break
        if st and st['me']['isTurn']:
            pg.evaluate("() => { const b=document.querySelector('#btnCall'); if(b && !b.disabled) b.click(); }")
        pg.wait_for_timeout(180)
    pg.screenshot(path=f'{OUT}/q-flop-{stamp}.png')
    print(json.dumps({'done':done,'stamp':stamp}))
    b.close()
