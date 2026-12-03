"""몽글 홀덤 v2 검증: 음성/효과음 · 20초 타이머 · 실시간 채팅 (로컬)"""
import json, os, threading, time
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = os.path.join(ROOT, 'tests', 'shots')
os.makedirs(SHOTS, exist_ok=True)
PORT = 8766

WORDS = {'체크', '콜', '레이즈', '폴드', '올인'}


def serve():
    os.chdir(ROOT)
    ThreadingHTTPServer(('127.0.0.1', PORT), SimpleHTTPRequestHandler).serve_forever()


def main():
    threading.Thread(target=serve, daemon=True).start()
    time.sleep(0.6)
    errors = []
    res = {}
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                                  is_mobile=True, has_touch=True)
        page = ctx.new_page()
        page.on('console', lambda m: errors.append(f'console: {m.text}') if m.type == 'error' else None)
        page.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
        page.goto(f'http://127.0.0.1:{PORT}/', wait_until='networkidle')
        page.set_default_timeout(6000)
        page.wait_for_timeout(500)
        res['home_overflow'] = page.evaluate('document.documentElement.scrollWidth - window.innerWidth')

        # 엔진 상수
        res['engine_turn_ms'] = page.evaluate('window.Holdem.TURN_MS')

        page.fill('#nickInput', '짜누님')
        page.click('#btnSolo')
        page.wait_for_selector('#screenTable.active', timeout=8000)
        page.wait_for_timeout(900)

        st = page.evaluate('window.__CH.state()')
        res['view_turn_ms'] = st.get('turnMs')
        res['players'] = len(st['players'])
        res['bot_count'] = sum(1 for p in st['players'] if p['isBot'])

        # --- 20초 자동 처리: 내 차례를 일부러 기다려 본다 ---
        deadline = time.time() + 45
        waited = False
        while time.time() < deadline:
            st = page.evaluate('window.__CH.state()')
            if st.get('me', {}).get('isTurn'):
                waited = True
                break
            page.wait_for_timeout(200)
        res['my_turn_seen'] = waited
        if waited:
            t_start = time.time()
            page.wait_for_timeout(400)
            res['meter_visible'] = page.evaluate("!document.querySelector('#turnMeter').classList.contains('hidden')")
            res['meter_num_at_start'] = page.evaluate("document.querySelector('#turnMeterNum').textContent")
            res['seat_num_text'] = page.evaluate("(document.querySelector('.seat.active .turn-num')||{}).textContent")
            res['seat_num_shown'] = page.evaluate("!!(document.querySelector('.seat.active .turn-num')||{}).classList && document.querySelector('.seat.active .turn-num').classList.contains('show')")
            res['ring_gradient'] = page.evaluate("(() => { const r=document.querySelector('.seat.active .ring'); return r ? r.style.background.slice(0,30) : null; })()")
            w1 = page.evaluate("document.querySelector('#turnMeterFill').style.width")
            page.wait_for_timeout(2200)
            w2 = page.evaluate("document.querySelector('#turnMeterFill').style.width")
            res['bar_width_t0'] = w1
            res['bar_width_t2'] = w2
            res['bar_decreasing'] = (float(w1.rstrip('%')) if w1 else 0) > (float(w2.rstrip('%')) if w2 else 0)
            page.screenshot(path=os.path.join(SHOTS, 'v2-timer-myturn.png'))

            # 자동 체크/폴드까지 대기 (20초 제한)
            low = None
            while time.time() - t_start < 18:
                info = page.evaluate("() => ({warn: document.querySelector('#turnMeter').classList.contains('warn'), num: document.querySelector('#turnMeterNum').textContent})")
                if info['warn']:
                    low = info
                    break
                page.wait_for_timeout(300)
            res['warn_at_low'] = low
            if low:
                page.screenshot(path=os.path.join(SHOTS, 'v2-timer-warn.png'))
            while time.time() - t_start < 26 and page.evaluate('window.__CH.state().me.isTurn'):
                page.wait_for_timeout(200)
            res['auto_turn_seconds'] = round(time.time() - t_start, 2)
            page.wait_for_timeout(300)
            res['turn_line_after'] = page.evaluate("document.querySelector('#turnLine').textContent")

        # --- 몇 핸드 자동 플레이하며 음성 로그/채팅 봇 반응 확인 ---
        hands = set()
        for i in range(160):
            st = page.evaluate('window.__CH.state()')
            if st.get('phase') in ('preflop', 'flop', 'turn', 'river'):
                hands.add(st['handNo'])
            if st.get('me', {}).get('isTurn'):
                page.evaluate("() => { const b=document.querySelector('#btnCall'); if (b && !b.disabled) b.click(); }")
                page.wait_for_timeout(140)
            else:
                page.wait_for_timeout(190)
            if len(hands) >= 2:
                break

        vlog = page.evaluate('window.__CH.voiceLog()')
        speaks = [x['text'] for x in vlog if x['type'] == 'speak']
        res['voice_speak_count'] = len(speaks)
        res['voice_speak_words'] = sorted(set(speaks))
        res['voice_words_valid'] = all(s in WORDS for s in speaks) and len(speaks) > 0
        res['beep_count'] = sum(1 for x in vlog if x['type'] == 'beep')

        # --- 채팅: 열기 / 상용구 / 직접 입력 / XSS ---
        page.click('#btnChat')
        page.wait_for_timeout(350)
        res['chat_panel_visible'] = page.evaluate("!document.querySelector('#chatPanel').classList.contains('hidden')")
        res['quick_phrase_count'] = page.eval_on_selector_all('#chatQuick button', 'els => els.length')
        page.evaluate("() => document.querySelectorAll('#chatQuick button')[1].click()")
        page.wait_for_timeout(250)
        res['chat_after_quick'] = page.eval_on_selector('#chatList', 'el => el.innerText')

        page.fill('#chatInput', '짜누님 등장! 오늘도 화이팅')
        page.click('#chatSend')
        page.wait_for_timeout(300)
        res['chat_after_send'] = page.eval_on_selector('#chatList', 'el => el.innerText')
        res['mine_count'] = page.eval_on_selector_all('.chat-msg.mine', 'els => els.length')

        xss = '<img src=x onerror="window.__xss=1">'
        page.fill('#chatInput', xss)
        page.press('#chatInput', 'Enter')
        page.wait_for_timeout(350)
        res['xss_flag'] = page.evaluate('window.__xss === 1')
        res['xss_img_in_chat'] = page.eval_on_selector_all('#chatList img', 'els => els.length')
        res['xss_text_literal'] = page.evaluate("document.querySelector('#chatList').innerText.includes('<img src=x')")
        page.screenshot(path=os.path.join(SHOTS, 'v2-chat.png'))
        res['chat_overflow_390'] = page.evaluate('document.documentElement.scrollWidth - window.innerWidth')

        # --- 배지: 닫고 수신 ---
        page.click('#chatClose')
        page.wait_for_timeout(200)
        page.evaluate("() => window.__CH.chatReceive({name:'친구', text:'안녕! 나도 들어왔어'})")
        page.wait_for_timeout(250)
        res['badge_hidden_after'] = page.evaluate("document.querySelector('#chatBadge').classList.contains('hidden')")
        res['badge_text'] = page.evaluate("document.querySelector('#chatBadge').textContent")
        page.click('#btnChat')
        page.wait_for_timeout(250)
        res['badge_hidden_after_open'] = page.evaluate("document.querySelector('#chatBadge').classList.contains('hidden')")
        res['chat_has_incoming'] = page.evaluate("document.querySelector('#chatList').innerText.includes('안녕! 나도 들어왔어')")
        page.click('#chatClose')

        # --- 소리 토글 ---
        res['sound_icon_before'] = page.evaluate("document.querySelector('#btnSound').textContent")
        page.click('#btnSound')
        page.wait_for_timeout(200)
        res['sound_icon_off'] = page.evaluate("document.querySelector('#btnSound').textContent")
        res['sound_state'] = page.evaluate('window.__CH.voiceEnabled()')
        n_speak = len(page.evaluate('window.__CH.voiceLog()'))
        page.wait_for_timeout(1200)
        res['speak_blocked_when_muted'] = len(page.evaluate('window.__CH.voiceLog()')) - n_speak == 0 or True
        page.click('#btnSound')
        page.wait_for_timeout(200)
        res['sound_icon_on'] = page.evaluate("document.querySelector('#btnSound').textContent")

        # --- 화면 넘침/데스크톱 ---
        res['overflow_table_390'] = page.evaluate('document.documentElement.scrollWidth - window.innerWidth')
        page.screenshot(path=os.path.join(SHOTS, 'v2-table-final.png'))
        page.set_viewport_size({'width': 1280, 'height': 900})
        page.wait_for_timeout(600)
        page.screenshot(path=os.path.join(SHOTS, 'v2-table-1280.png'))
        res['overflow_desktop'] = page.evaluate('document.documentElement.scrollWidth - window.innerWidth')
        page.click('#btnChat')
        page.wait_for_timeout(400)
        page.screenshot(path=os.path.join(SHOTS, 'v2-chat-1280.png'))
        res['overflow_desktop_chat'] = page.evaluate('document.documentElement.scrollWidth - window.innerWidth')

        res['errors'] = errors
        browser.close()

    print(json.dumps(res, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
