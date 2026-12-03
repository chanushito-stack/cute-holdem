"""몽글 홀덤 v2 비주얼 확인: 타이머 배지 / 채팅 패널이 액션 바를 가리지 않는지"""
import json, os, threading, time
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = os.path.join(ROOT, 'tests', 'shots')
os.makedirs(SHOTS, exist_ok=True)
PORT = 8767


def serve():
    os.chdir(ROOT)
    ThreadingHTTPServer(('127.0.0.1', PORT), SimpleHTTPRequestHandler).serve_forever()


def main():
    threading.Thread(target=serve, daemon=True).start()
    time.sleep(0.6)
    out = {}
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch()
        for w, h, tag in [(390, 844, '390'), (360, 740, '360')]:
            ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, is_mobile=True, has_touch=True)
            pg = ctx.new_page()
            pg.on('pageerror', lambda e: errors.append(str(e)))
            pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
            pg.goto(f'http://127.0.0.1:{PORT}/', wait_until='networkidle')
            pg.fill('#nickInput', '짜누님')
            pg.click('#btnSolo')
            pg.wait_for_selector('#screenTable.active', timeout=8000)
            pg.wait_for_timeout(2600)
            pg.screenshot(path=os.path.join(SHOTS, f'v2q-table-{tag}.png'))
            out[f'overflow_{tag}'] = pg.evaluate('document.documentElement.scrollWidth - window.innerWidth')
            pg.click('#btnChat')
            pg.wait_for_timeout(450)
            pg.screenshot(path=os.path.join(SHOTS, f'v2q-chat-{tag}.png'))
            out[f'overflow_chat_{tag}'] = pg.evaluate('document.documentElement.scrollWidth - window.innerWidth')
            out[f'panel_bar_overlap_{tag}'] = pg.evaluate("""() => {
              const a = document.querySelector('#actionRow').getBoundingClientRect();
              const c = document.querySelector('#chatPanel').getBoundingClientRect();
              const inter = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top);
              return { over: Math.max(0, Math.round(inter)), actionTop: Math.round(a.top), actionBottom: Math.round(a.bottom), chatBottom: Math.round(c.bottom), chatTop: Math.round(c.top) };
            }""")
            out[f'chat_height_{tag}'] = pg.evaluate("Math.round(document.querySelector('#chatPanel').getBoundingClientRect().height)")
            # 채팅 열린 상태로 내 차례가 오면 20초 타이머가 계속 도는지(숫자 감소) 확인
            ctx.close()
        # 배지 위치 확인용: 좌석 turn-num 사각형
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = ctx.new_page()
        pg.goto(f'http://127.0.0.1:{PORT}/', wait_until='networkidle')
        pg.fill('#nickInput', '짜누님')
        pg.click('#btnSolo')
        pg.wait_for_selector('#screenTable.active', timeout=8000)
        for _ in range(80):
            if pg.evaluate('window.__CH.state().me.isTurn'):
                break
            pg.wait_for_timeout(250)
        pg.wait_for_timeout(500)
        out['seat_badge'] = pg.evaluate("""() => {
          const el = document.querySelector('.seat.active .turn-num');
          if (!el) return null;
          const r = el.getBoundingClientRect();
          const a = document.querySelector('.seat.active .avatar').getBoundingClientRect();
          const d = document.querySelector('.seat.active .dealer').getBoundingClientRect();
          const inter = (x, y) => Math.max(0, Math.min(r.right, y.right) - Math.max(r.left, y.left)) * Math.max(0, Math.min(r.bottom, y.bottom) - Math.max(r.top, y.top));
          return { text: el.textContent, box: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], overlapAvatar: Math.round(inter(r, a)), overlapDealer: Math.round(inter(r, d)) };
        }""")
        pg.screenshot(path=os.path.join(SHOTS, 'v2q-myturn-390.png'))
        ctx.close()
        b.close()
    out['errors'] = errors
    print(json.dumps(out, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
