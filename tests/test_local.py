"""몽글 홀덤 로컬 자동 테스트 (모바일/데스크톱, 봇전 전체 핸드 진행)"""
import json, os, threading, time
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = os.path.join(ROOT, 'tests', 'shots')
os.makedirs(SHOTS, exist_ok=True)
PORT = 8765


class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    os.chdir(ROOT)
    srv = ThreadingHTTPServer(('127.0.0.1', PORT), Q)

    class H(SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    srv.serve_forever()


def main():
    threading.Thread(target=serve, daemon=True).start()
    time.sleep(0.6)
    errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                                  is_mobile=True, has_touch=True)
        page = ctx.new_page()
        page.on('console', lambda m: errors.append(f'console.{m.type}: {m.text}') if m.type == 'error' else None)
        page.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))

        page.goto(f'http://127.0.0.1:{PORT}/', wait_until='networkidle')
        page.set_default_timeout(3000)
        page.wait_for_timeout(600)
        page.screenshot(path=os.path.join(SHOTS, '01-home-mobile.png'))
        overflow_home = page.evaluate('document.documentElement.scrollWidth - window.innerWidth')

        page.click('#btnSolo')
        page.wait_for_selector('#screenTable.active', timeout=5000)
        page.wait_for_timeout(1500)
        page.screenshot(path=os.path.join(SHOTS, '02-table-start.png'))

        # 자동 플레이: 내 차례면 체크/콜
        hands = set()
        saw_flop = False
        saw_showdown = False
        zero_turn_streak = 0
        for i in range(300):
            st = page.evaluate('window.__CH && window.__CH.state && window.__CH.state()')
            if not st:
                page.wait_for_timeout(200)
                continue
            if st.get('phase') in ('preflop', 'flop', 'turn', 'river'):
                hands.add(st.get('handNo'))
                if st.get('phase') == 'flop' and not saw_flop:
                    page.wait_for_timeout(300)
                    page.screenshot(path=os.path.join(SHOTS, '03-flop.png'))
                    saw_flop = True
            if st.get('phase') == 'showdown' and not saw_showdown:
                page.wait_for_timeout(500)
                page.screenshot(path=os.path.join(SHOTS, '04-showdown.png'))
                saw_showdown = True
            me = st.get('me')
            if me and me.get('isTurn'):
                page.evaluate("() => { const b = document.querySelector('#btnCall'); if (b && !b.disabled) b.click(); }")
                page.wait_for_timeout(140)
            else:
                page.wait_for_timeout(180)
            if len(hands) >= 3 and saw_showdown:
                break

        # 상태 검증
        st = page.evaluate('window.__CH.state()')
        total = sum(p['chips'] for p in st['players']) + st['pot']
        info = {
            'hands_played': sorted(hands),
            'phase': st['phase'],
            'level': st['level'],
            'blinds': st['blinds'],
            'players': len(st['players']),
            'chips_total': total,
            'expected_total': 10000 * len(st['players']),
            'saw_flop': saw_flop,
            'saw_showdown': saw_showdown,
            'overflow_table': page.evaluate('document.documentElement.scrollWidth - window.innerWidth'),
            'overflow_home': overflow_home,
        }

        # 룰 모달 스크롤 확인 (1~77)
        page.click('#btnRules')
        page.wait_for_timeout(400)
        rows = page.eval_on_selector_all('#blindTableBody tr', 'els => els.length')
        info['blind_rows'] = rows
        info['last_blind_row'] = page.eval_on_selector('#blindTableBody tr:last-child', 'el => el.innerText')
        info['row12'] = page.eval_on_selector('#blindTableBody tr:nth-child(12)', 'el => el.innerText')
        page.screenshot(path=os.path.join(SHOTS, '05-rules.png'))
        page.click('#rulesClose')

        # 데스크톱
        page.set_viewport_size({'width': 1280, 'height': 900})
        page.wait_for_timeout(600)
        page.screenshot(path=os.path.join(SHOTS, '06-table-desktop.png'))
        info['overflow_desktop'] = page.evaluate('document.documentElement.scrollWidth - window.innerWidth')

        # 콘솔/페이지 오류
        info['errors'] = errors
        print(json.dumps(info, ensure_ascii=False, indent=2))
        browser.close()


if __name__ == '__main__':
    main()
