"""배포 URL v2 검증: 음성/오디오 · 20초 타이머 · 채팅 · 넘침/오류 + 최종 스크린샷"""
import json, os, sys, time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'https://cute-holdem.vercel.app'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = os.path.join(ROOT, 'tests', 'shots')
BROWSER = os.path.join(os.path.dirname(ROOT), 'browser')
os.makedirs(SHOTS, exist_ok=True)
os.makedirs(BROWSER, exist_ok=True)
WORDS = {'체크', '콜', '레이즈', '폴드', '올인'}


def main():
    res = {'base': BASE, 'errors': []}
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = ctx.new_page()
        pg.on('console', lambda m: res['errors'].append('console: ' + m.text) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: res['errors'].append('pageerror: ' + str(e)))
        pg.goto(BASE, wait_until='networkidle')
        pg.set_default_timeout(8000)
        pg.wait_for_timeout(800)
        res['home_overflow'] = pg.evaluate('document.documentElement.scrollWidth - window.innerWidth')
        res['title'] = pg.title()
        pg.screenshot(path=os.path.join(SHOTS, 'live2-home-390.png'))

        pg.fill('#nickInput', '짜누님')
        pg.click('#btnSolo')
        pg.wait_for_selector('#screenTable.active', timeout=9000)
        pg.wait_for_timeout(1200)
        st = pg.evaluate('window.__CH.state()')
        res['turn_ms'] = st.get('turnMs')
        res['engine_turn_ms'] = pg.evaluate('window.Holdem.TURN_MS')
        res['players'] = len(st['players'])
        pg.screenshot(path=os.path.join(SHOTS, 'live2-table-390.png'))

        # 내 차례까지 대기 → 타이머 표시/감소 확인
        my_turn = False
        for _ in range(120):
            st = pg.evaluate('window.__CH.state()')
            if st.get('me', {}).get('isTurn'):
                my_turn = True
                break
            pg.wait_for_timeout(250)
        res['my_turn'] = my_turn
        if my_turn:
            pg.wait_for_timeout(400)
            res['meter_num'] = pg.evaluate("document.querySelector('#turnMeterNum').textContent")
            res['seat_num'] = pg.evaluate("(document.querySelector('.seat.active .turn-num')||{}).textContent")
            res['meter_visible'] = pg.evaluate("!document.querySelector('#turnMeter').classList.contains('hidden')")
            w1 = pg.evaluate("document.querySelector('#turnMeterFill').style.width")
            pg.wait_for_timeout(1800)
            w2 = pg.evaluate("document.querySelector('#turnMeterFill').style.width")
            res['bar'] = [w1, w2]
            pg.screenshot(path=os.path.join(BROWSER, 'cute-holdem-v2.png'))
            pg.evaluate("() => { const b=document.querySelector('#btnCall'); if (b && !b.disabled) b.click(); }")
            pg.wait_for_timeout(300)

        # 몇 핸드 진행하며 음성 로그
        hands = set()
        for i in range(120):
            st = pg.evaluate('window.__CH.state()')
            if st.get('phase') in ('preflop', 'flop', 'turn', 'river'):
                hands.add(st['handNo'])
            if st.get('me', {}).get('isTurn'):
                pg.evaluate("() => { const b=document.querySelector('#btnCall'); if (b && !b.disabled) b.click(); }")
                pg.wait_for_timeout(140)
            else:
                pg.wait_for_timeout(190)
            if len(hands) >= 2:
                break
        vlog = pg.evaluate('window.__CH.voiceLog()')
        speaks = [x['text'] for x in vlog if x['type'] == 'speak']
        res['voice_calls'] = len(speaks)
        res['voice_words'] = sorted(set(speaks))
        res['voice_valid'] = len(speaks) > 0 and all(s in WORDS for s in speaks)
        res['beep_calls'] = sum(1 for x in vlog if x['type'] == 'beep')

        # 채팅
        pg.click('#btnChat')
        pg.wait_for_timeout(400)
        res['chat_open'] = pg.evaluate("!document.querySelector('#chatPanel').classList.contains('hidden')")
        pg.fill('#chatInput', '안녕! 20초 안에 콜할게')
        pg.press('#chatInput', 'Enter')
        pg.wait_for_timeout(400)
        res['chat_text'] = pg.eval_on_selector('#chatList', 'el => el.innerText')
        res['chat_mine'] = pg.eval_on_selector_all('.chat-msg.mine', 'els => els.length')
        pg.fill('#chatInput', '<b onmouseover=window.__x=1>굵게</b>')
        pg.click('#chatSend')
        pg.wait_for_timeout(400)
        res['xss_flag'] = pg.evaluate('window.__x === 1')
        res['xss_tags'] = pg.eval_on_selector_all('#chatList b', 'els => els.length')
        res['chat_literal'] = pg.evaluate("document.querySelector('#chatList').innerText.includes('<b onmouseover')")
        pg.screenshot(path=os.path.join(SHOTS, 'live2-chat-390.png'))
        res['overflow_chat_390'] = pg.evaluate('document.documentElement.scrollWidth - window.innerWidth')
        res['chat_quick'] = pg.eval_on_selector_all('#chatQuick button', 'els => els.length')
        pg.click('#chatClose')
        pg.wait_for_timeout(200)
        pg.evaluate("() => window.__CH.chatReceive({name:'친구', text:'나도 왔어!'})")
        pg.wait_for_timeout(250)
        res['badge'] = pg.evaluate("document.querySelector('#chatBadge').classList.contains('hidden') ? 'hidden' : document.querySelector('#chatBadge').textContent")
        res['overflow_table_390'] = pg.evaluate('document.documentElement.scrollWidth - window.innerWidth')
        pg.click('#btnChat'); pg.wait_for_timeout(200)
        res['badge_after_open'] = pg.evaluate("document.querySelector('#chatBadge').classList.contains('hidden')")
        pg.click('#chatClose')

        # 소리 토글
        pg.click('#btnSound'); pg.wait_for_timeout(150)
        res['sound_off'] = pg.evaluate("document.querySelector('#btnSound').textContent")
        res['sound_flag'] = pg.evaluate('window.__CH.voiceEnabled()')
        pg.click('#btnSound'); pg.wait_for_timeout(150)
        res['sound_on'] = pg.evaluate("document.querySelector('#btnSound').textContent")

        # 데스크톱
        pg.set_viewport_size({'width': 1280, 'height': 900})
        pg.wait_for_timeout(700)
        res['overflow_desktop'] = pg.evaluate('document.documentElement.scrollWidth - window.innerWidth')
        pg.screenshot(path=os.path.join(SHOTS, 'live2-table-1280.png'))
        ctx.close()
        b.close()
    res['errors'] = [e for e in res['errors'] if 'favicon' not in e]
    print(json.dumps(res, ensure_ascii=False, indent=2))


main()
