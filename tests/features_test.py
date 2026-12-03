"""몽글 홀덤 기능 테스트: 레벨업/브레이크/리바이/토너먼트 종료/이모티콘"""
import os, threading, time, json
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'tests', 'shots')
PORT = 8777
STAMP = time.strftime('%H%M%S')


def serve():
    os.chdir(ROOT)

    class H(SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    ThreadingHTTPServer(('127.0.0.1', PORT), H).serve_forever()


def main():
    threading.Thread(target=serve, daemon=True).start()
    time.sleep(0.5)
    out = {}
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True)
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto(f'http://127.0.0.1:{PORT}/', wait_until='networkidle')
        pg.click('#btnSolo')
        pg.wait_for_selector('#screenTable.active')
        pg.wait_for_timeout(1200)

        # 1) 레벨업
        pg.evaluate("() => { const g = window.__CH.S.game; g.levelEndsAt = Date.now() - 1000; }")
        pg.wait_for_timeout(1600)
        out['level_after'] = pg.evaluate('window.__CH.state().level')
        out['blinds_after'] = pg.evaluate('window.__CH.state().blinds')
        out['lv_text'] = pg.text_content('#lvText')

        # 2) 브레이크
        pg.evaluate("""() => { const g = window.__CH.S.game; g.breakEnabled = true; g.nextBreakAt = Date.now() - 500; g.emit(); }""")
        pg.wait_for_timeout(1600)
        out['break_left'] = pg.evaluate('window.__CH.state().breakLeft')
        out['break_banner_visible'] = pg.is_visible('#breakBanner')
        pg.screenshot(path=os.path.join(OUT, f'f-break-{STAMP}.png'))
        # 브레이크 해제
        pg.evaluate("() => { const g = window.__CH.S.game; g.breakUntil = 0; g.emit(); }")
        pg.wait_for_timeout(300)

        # 3) 리바이 (내 칩 0으로)
        pg.evaluate("""() => { const g = window.__CH.S.game; const me = g.byId('host'); me.chips = 0; me.inHand = false; me.folded = true; g.phase = 'handover'; g.emit(); }""")
        pg.wait_for_timeout(600)
        out['rebuy_btn'] = pg.is_visible('#btnRebuy')
        pg.screenshot(path=os.path.join(OUT, f'f-rebuy-{STAMP}.png'))
        if pg.is_visible('#btnRebuy'):
            pg.click('#btnRebuy')
            pg.wait_for_timeout(900)
        out['chips_after_rebuy'] = pg.evaluate("() => window.__CH.S.game.byId('host').chips")
        out['entries_after_rebuy'] = pg.evaluate("() => window.__CH.S.game.byId('host').entries")

        # 4) 이모티콘
        pg.evaluate("() => document.querySelector('#btnEmote').click()")
        pg.wait_for_timeout(300)
        pg.evaluate("() => document.querySelectorAll('#emoteRow .emoji')[4].click()")
        pg.wait_for_timeout(400)
        out['emote_visible'] = pg.evaluate("() => Array.from(document.querySelectorAll('.emote-pop')).some(e => e.classList.contains('go'))")

        # 5) 토너먼트 종료
        pg.evaluate("""() => { const g = window.__CH.S.game; g.players.forEach(p => { if (p.id !== 'host') p.chips = 0; }); g.phase = 'handover'; g.emit(); g.finishTournament(); }""")
        pg.wait_for_timeout(900)
        out['end_modal'] = pg.is_visible('#endModal')
        out['end_title'] = pg.text_content('#endTitle') if out['end_modal'] else None
        pg.screenshot(path=os.path.join(OUT, f'f-end-{STAMP}.png'))

        out['errors'] = errors
        print(json.dumps(out, ensure_ascii=False, indent=2))
        b.close()


main()
