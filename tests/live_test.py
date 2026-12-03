"""배포된 사이트 검증: 모바일/데스크톱 오류·오버플로·실제 플레이·스크린샷"""
import json, os, sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'https://cute-holdem.vercel.app'
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'tests', 'shots')
os.makedirs(OUT, exist_ok=True)


def main():
    res = {'base': BASE, 'errors': []}
    with sync_playwright() as p:
        b = p.chromium.launch()
        # 모바일
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = ctx.new_page()
        pg.on('console', lambda m: res['errors'].append('console: ' + m.text) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: res['errors'].append('pageerror: ' + str(e)))
        pg.on('requestfailed', lambda r: res['errors'].append('reqfail: ' + r.url + ' ' + str(r.failure)))
        pg.goto(BASE, wait_until='networkidle')
        pg.wait_for_timeout(900)
        pg.screenshot(path=os.path.join(OUT, 'live-home-390.png'))
        res['home_overflow'] = pg.evaluate('document.documentElement.scrollWidth - window.innerWidth')
        res['title'] = pg.title()

        pg.fill('#nickInput', '짜누님')
        pg.evaluate("() => document.querySelectorAll('.avatar-choice')[0].click()")
        pg.click('#btnSolo')
        pg.wait_for_selector('#screenTable.active', timeout=8000)
        pg.wait_for_timeout(1500)
        pg.screenshot(path=os.path.join(OUT, 'live-table-390.png'))

        hands = set(); shot_flop = False; shot_show = False
        for i in range(200):
            st = pg.evaluate('window.__CH && window.__CH.state()')
            if not st:
                pg.wait_for_timeout(200); continue
            if st.get('phase') in ('preflop', 'flop', 'turn', 'river'):
                hands.add(st['handNo'])
                if st['phase'] == 'flop' and not shot_flop:
                    pg.wait_for_timeout(250)
                    pg.screenshot(path=os.path.join(OUT, 'live-flop-390.png'))
                    shot_flop = True
            if st.get('phase') == 'showdown' and not shot_show:
                pg.wait_for_timeout(500)
                pg.screenshot(path=os.path.join(OUT, 'live-showdown-390.png'))
                shot_show = True
            if st.get('me', {}).get('isTurn'):
                pg.evaluate("() => { const b=document.querySelector('#btnCall'); if(b && !b.disabled) b.click(); }")
                pg.wait_for_timeout(120)
            else:
                pg.wait_for_timeout(170)
            if len(hands) >= 3 and shot_show:
                break

        st = pg.evaluate('window.__CH.state()')
        res['hands'] = sorted(hands)
        res['phase'] = st['phase']
        res['players'] = len(st['players'])
        betting = st['phase'] in ('preflop', 'flop', 'turn', 'river')
        res['chips_total'] = sum(p['chips'] for p in st['players']) + (st['pot'] if betting else 0)
        res['table_overflow'] = pg.evaluate('document.documentElement.scrollWidth - window.innerWidth')
        res['overflow_body'] = pg.evaluate('document.body.scrollHeight - window.innerHeight')

        # 룰 77레벨
        pg.evaluate("() => document.querySelector('#btnRules').click()")
        pg.wait_for_timeout(500)
        res['blind_rows'] = pg.eval_on_selector_all('#blindTableBody tr', 'e => e.length')
        res['last_row'] = pg.eval_on_selector('#blindTableBody tr:last-child', 'e => e.innerText')
        pg.screenshot(path=os.path.join(OUT, 'live-rules-390.png'))
        pg.evaluate("() => document.querySelector('#rulesClose').click()")

        # 데스크톱
        pg.set_viewport_size({'width': 1280, 'height': 900})
        pg.wait_for_timeout(700)
        pg.screenshot(path=os.path.join(OUT, 'live-table-1280.png'))
        res['desktop_overflow'] = pg.evaluate('document.documentElement.scrollWidth - window.innerWidth')
        ctx.close()

        # 데스크톱 홈
        ctx2 = b.new_context(viewport={'width': 1280, 'height': 900})
        pg2 = ctx2.new_page()
        pg2.on('console', lambda m: res['errors'].append('console(d): ' + m.text) if m.type == 'error' else None)
        pg2.on('pageerror', lambda e: res['errors'].append('pageerror(d): ' + str(e)))
        pg2.goto(BASE, wait_until='networkidle')
        pg2.wait_for_timeout(700)
        pg2.screenshot(path=os.path.join(OUT, 'live-home-1280.png'))
        res['home_desktop_overflow'] = pg2.evaluate('document.documentElement.scrollWidth - window.innerWidth')
        b.close()
    print(json.dumps(res, ensure_ascii=False, indent=2))


main()
