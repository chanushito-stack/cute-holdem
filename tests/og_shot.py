import json, os, time
from playwright.sync_api import sync_playwright
ROOT = '/workspace/repos/cute-holdem'
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': 1280, 'height': 900}, device_scale_factor=2)
    pg.goto('https://cute-holdem.vercel.app', wait_until='networkidle'); pg.wait_for_timeout(600)
    pg.fill('#nickInput', '짜누님')
    pg.click('#btnCreate'); pg.wait_for_selector('#screenLobby.active'); pg.wait_for_timeout(400)
    for _ in range(3):
        pg.evaluate("() => document.querySelector('#btnAddBot').click()"); pg.wait_for_timeout(120)
    pg.evaluate("() => document.querySelector('#btnStart').click()")
    pg.wait_for_selector('#screenTable.active'); pg.wait_for_timeout(1600)
    for i in range(140):
        st = pg.evaluate('window.__CH.state()')
        if st and st['phase'] in ('flop', 'turn'):
            pg.wait_for_timeout(500); break
        if st and st['me']['isTurn']:
            pg.evaluate("() => { const b=document.querySelector('#btnCall'); if(b && !b.disabled) b.click(); }")
        pg.wait_for_timeout(200)
    pg.screenshot(path=os.path.join(ROOT, 'tests/shots/og-raw.png'))
    print('ok')
    b.close()
