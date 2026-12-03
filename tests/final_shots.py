import os, threading, time, json, shutil
from playwright.sync_api import sync_playwright

BASE = 'https://cute-holdem.vercel.app'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'tests', 'shots')
os.makedirs(OUT, exist_ok=True)
STAMP = time.strftime('%H%M%S')

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.goto(BASE, wait_until='networkidle'); pg.wait_for_timeout(700)
    pg.screenshot(path=f'{OUT}/final-home-{STAMP}.png')
    pg.fill('#nickInput', '짜누님')
    pg.evaluate("() => document.querySelectorAll('.avatar-choice')[0].click()")
    pg.click('#btnCreate'); pg.wait_for_selector('#screenLobby.active'); pg.wait_for_timeout(500)
    for _ in range(5):
        pg.evaluate("() => document.querySelector('#btnAddBot').click()")
        pg.wait_for_timeout(140)
    pg.screenshot(path=f'{OUT}/final-lobby-{STAMP}.png')
    pg.evaluate("() => document.querySelector('#btnStart').click()")
    pg.wait_for_selector('#screenTable.active'); pg.wait_for_timeout(2000)
    flop_done = show_done = False
    for i in range(260):
        st = pg.evaluate('window.__CH.state()')
        if not st: break
        if st['phase'] == 'flop' and not flop_done:
            pg.wait_for_timeout(400); pg.screenshot(path=f'{OUT}/final-flop-{STAMP}.png'); flop_done = True
        if st['phase'] == 'showdown' and flop_done and not show_done:
            pg.wait_for_timeout(900); pg.screenshot(path=f'{OUT}/final-showdown-{STAMP}.png'); show_done = True
            break
        if st['me']['isTurn']:
            pg.evaluate("() => { const b=document.querySelector('#btnCall'); if(b && !b.disabled) b.click(); }")
            pg.wait_for_timeout(120)
        else:
            pg.wait_for_timeout(170)
    pg.evaluate("() => document.querySelector('#btnRules').click()")
    pg.wait_for_timeout(600)
    pg.screenshot(path=f'{OUT}/final-rules-{STAMP}.png')
    pg.set_viewport_size({'width': 1280, 'height': 900})
    pg.wait_for_timeout(600)
    pg.screenshot(path=f'{OUT}/final-desktop-{STAMP}.png')
    print(json.dumps({'stamp': STAMP, 'flop': flop_done, 'showdown': show_done, 'errors': errs}, ensure_ascii=False))
    b.close()
