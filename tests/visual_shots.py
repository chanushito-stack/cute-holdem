"""몽글 홀덤 화면 캡처 (홈/대기방/레이즈/쇼다운/룰/데스크톱)"""
import os, threading, time, json
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'tests', 'shots')
PORT = 8773


def serve():
    os.chdir(ROOT)

    class H(SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    ThreadingHTTPServer(('127.0.0.1', PORT), H).serve_forever()


def main():
    threading.Thread(target=serve, daemon=True).start()
    time.sleep(0.5)
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = ctx.new_page()
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto(f'http://127.0.0.1:{PORT}/', wait_until='networkidle')
        pg.wait_for_timeout(800)
        pg.screenshot(path=os.path.join(OUT, 'v1-home.png'))

        pg.fill('#nickInput', '짜누님')
        pg.evaluate("() => document.querySelectorAll('.avatar-choice')[4].click()")
        pg.screenshot(path=os.path.join(OUT, 'v2-home-selected.png'))

        pg.click('#btnCreate')
        pg.wait_for_selector('#screenLobby.active')
        pg.wait_for_timeout(600)
        pg.screenshot(path=os.path.join(OUT, 'v3-lobby-empty.png'))
        pg.evaluate("() => { document.querySelector('#btnAddBot').click(); document.querySelector('#btnAddBot').click(); }")
        pg.wait_for_timeout(500)
        pg.screenshot(path=os.path.join(OUT, 'v4-lobby-bots.png'))

        pg.click('#btnStart')
        pg.wait_for_selector('#screenTable.active')
        pg.wait_for_timeout(1600)

        # 레이즈 시트 열기
        for _ in range(40):
            st = pg.evaluate('window.__CH.state()')
            if st and st.get('me', {}).get('isTurn'):
                break
            pg.wait_for_timeout(250)
        pg.evaluate("() => { const b = document.querySelector('#btnRaise'); if (b && !b.disabled) b.click(); }")
        pg.wait_for_timeout(500)
        pg.screenshot(path=os.path.join(OUT, 'v5-raise.png'))
        pg.evaluate("() => { const b = document.querySelector('#raiseClose'); if (b) b.click(); }")

        # 쇼다운까지
        for _ in range(120):
            st = pg.evaluate('window.__CH.state()')
            if not st:
                break
            if st.get('phase') == 'showdown':
                pg.wait_for_timeout(600)
                pg.screenshot(path=os.path.join(OUT, 'v6-showdown.png'))
                break
            if st.get('me', {}).get('isTurn'):
                pg.evaluate("() => { const b=document.querySelector('#btnCall'); if(b && !b.disabled) b.click(); }")
            pg.wait_for_timeout(200)

        # 룰 모달
        pg.evaluate("() => document.querySelector('#btnRules').click()")
        pg.wait_for_timeout(500)
        pg.screenshot(path=os.path.join(OUT, 'v7-rules.png'))
        pg.evaluate("() => { const m = document.querySelector('#rulesModal .modal-body'); m.scrollTop = m.scrollHeight; }")
        pg.wait_for_timeout(300)
        pg.screenshot(path=os.path.join(OUT, 'v8-rules-bottom.png'))
        pg.evaluate("() => document.querySelector('#rulesClose').click()")

        # 데스크톱
        pg.set_viewport_size({'width': 1280, 'height': 900})
        pg.wait_for_timeout(800)
        pg.screenshot(path=os.path.join(OUT, 'v9-desktop.png'))

        print(json.dumps({'errors': errors, 'overflow': pg.evaluate('document.documentElement.scrollWidth - window.innerWidth')}, ensure_ascii=False))
        b.close()


main()
