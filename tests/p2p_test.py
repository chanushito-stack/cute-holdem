"""몽글 홀덤 P2P 테스트: 방장 컨텍스트 + 친구 컨텍스트 (PeerJS/WebRTC)"""
import json, os, threading, time
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 8771
OUT = os.path.join(ROOT, 'tests', 'shots')


def serve():
    os.chdir(ROOT)

    class H(SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    ThreadingHTTPServer(('127.0.0.1', PORT), H).serve_forever()


def main():
    threading.Thread(target=serve, daemon=True).start()
    time.sleep(0.5)
    res = {'steps': [], 'errors': []}
    with sync_playwright() as p:
        b = p.chromium.launch()
        host_ctx = b.new_context(viewport={'width': 390, 'height': 844})
        guest_ctx = b.new_context(viewport={'width': 390, 'height': 844})
        host = host_ctx.new_page()
        guest = guest_ctx.new_page()
        for name, pg in (('host', host), ('guest', guest)):
            pg.on('console', lambda m, n=name: res['errors'].append(f'{n} console: {m.text}') if m.type == 'error' else None)
            pg.on('pageerror', lambda e, n=name: res['errors'].append(f'{n} pageerror: {e}'))

        # 1) 방장: 방 만들기
        host.goto(f'http://127.0.0.1:{PORT}/', wait_until='networkidle')
        host.fill('#nickInput', '짜누님')
        host.click('#btnCreate')
        host.wait_for_selector('#screenLobby.active', timeout=8000)
        try:
            host.wait_for_function("() => document.querySelector('#connStatus').textContent.includes('🟢')", timeout=20000)
            res['peer_host_ready'] = True
        except Exception:
            res['peer_host_ready'] = False
            res['conn_status'] = host.text_content('#connStatus')
        code = host.text_content('#roomCodeText').strip()
        res['room_code'] = code
        res['invite_link'] = host.text_content('#inviteLinkText').strip()
        res['steps'].append('host room created')

        # 2) 친구: 초대 링크로 입장
        guest.goto(f'http://127.0.0.1:{PORT}/?room={code}', wait_until='networkidle')
        res['invite_notice'] = guest.text_content('#inviteNotice').strip()[:60]
        guest.fill('#nickInput', '테스트친구')
        guest.click('#btnJoin')
        try:
            guest.wait_for_function("() => location.hash !== '' || document.querySelector('#lobbyCount').textContent.startsWith('2')", timeout=20000)
            res['guest_joined'] = True
        except Exception:
            res['guest_joined'] = False
            res['guest_status'] = guest.text_content('#connStatus')
        res['steps'].append('guest joined')
        res['guest_status2'] = guest.text_content('#connStatus') if guest.query_selector('#connStatus') else 'n/a'
        print('DEBUG', json.dumps({k: v for k, v in res.items() if k != 'steps'}, ensure_ascii=False))
        host.wait_for_timeout(1200)
        res['host_lobby_count'] = host.text_content('#lobbyCount')
        res['guest_lobby_count'] = guest.text_content('#lobbyCount')

        # 3) 봇 2마리 추가 후 시작
        host.click('#btnAddBot')
        host.wait_for_timeout(250)
        host.click('#btnAddBot')
        host.wait_for_timeout(400)
        res['count_with_bots'] = host.text_content('#lobbyCount')
        host.click('#btnStart')
        host.wait_for_selector('#screenTable.active', timeout=6000)
        try:
            guest.wait_for_selector('#screenTable.active', timeout=8000)
            res['guest_table'] = True
        except Exception:
            res['guest_table'] = False
        res['steps'].append('game started')
        host.wait_for_timeout(1500)

        # 4) 개인정보 확인: 친구 화면에는 자기 카드만
        host.wait_for_function("() => !!window.__CH && !!window.__CH.state()", timeout=8000)
        guest.wait_for_function("() => !!window.__CH && !!window.__CH.state()", timeout=8000)
        gv = guest.evaluate('window.__CH.state()')
        hv = host.evaluate('window.__CH.state()')
        if gv is None or hv is None:
            print(json.dumps(res, ensure_ascii=False, indent=2))
            raise SystemExit('state missing')
        res['guest_view'] = {
            'players': len(gv['players']),
            'my_cards': [c['r'] for c in (gv['me']['cards'] if gv['me'] else [])],
            'others_hidden': all((p['cards'] is None) for p in gv['players'] if p['id'] != gv['me']['id']) if gv['me'] else None,
            'pot': gv['pot'],
            'community': len(gv['community']),
        }
        res['host_view'] = {'players': len(hv['players']), 'pot': hv['pot']}

        # 5) 한 핸드 진행 (양쪽 모두 체크/콜)
        for i in range(160):
            for pg in (host, guest):
                try:
                    st = pg.evaluate('window.__CH.state()')
                    if st and st.get('me') and st['me'].get('isTurn'):
                        pg.evaluate("() => { const b=document.querySelector('#btnCall'); if(b && !b.disabled) b.click(); }")
                except Exception:
                    pass
            host.wait_for_timeout(200)
            hv = host.evaluate('window.__CH.state()')
            if hv.get('handNo', 0) >= 2:
                break
        hv = host.evaluate('window.__CH.state()')
        gv = guest.evaluate('window.__CH.state()')
        res['after'] = {
            'host_hand': hv['handNo'], 'guest_hand': gv['handNo'],
            'host_pot': hv['pot'], 'guest_pot': gv['pot'],
            'host_community': len(hv['community']), 'guest_community': len(gv['community']),
            'host_chips': sum(p['chips'] for p in hv['players']) + hv['pot'],
            'guest_chips': sum(p['chips'] for p in gv['players']) + gv['pot'],
            'phase_host': hv['phase'], 'phase_guest': gv['phase'],
        }
        host.screenshot(path=os.path.join(OUT, 'p2p-host.png'))
        guest.screenshot(path=os.path.join(OUT, 'p2p-guest.png'))
        b.close()
    print(json.dumps(res, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
