"""몽글 홀덤 멀티플레이 프로토콜 검증
이 환경은 WebRTC ICE 후보를 하나도 만들지 못하므로(샌드박스/원격 브라우저 모두),
PeerJS 전송만 메모리 안 가짜 Peer로 바꿔 방장↔친구 프로토콜 전체를 검증한다.
"""
import json, os, sys, time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'https://cute-holdem.vercel.app'
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'tests', 'shots')
os.makedirs(OUT, exist_ok=True)

STUB = r"""
(function () {
  if (window.__fakePeerInstalled) return;
  window.__fakePeerInstalled = true;
  let hub;
  try { hub = window.top.__fakeHub || (window.top.__fakeHub = { peers: {} }); }
  catch (e) { hub = window.__fakeHub || (window.__fakeHub = { peers: {} }); }
  let seq = 0;

  function FakeConn(peer, remoteId, noHandshake) {
    this.peer = peer; this.remoteId = remoteId; this.open = false; this._h = {}; this._other = null;
    if (noHandshake) return;
    var self = this;
    setTimeout(function () { self._handshake(); }, 40);
  }
  FakeConn.prototype._handshake = function () {
    var hostPeer = hub.peers[this.remoteId];
    if (!hostPeer || !hostPeer.__isPeer) { this._emit('error', { type: 'peer-unavailable' }); return; }
    var other = new FakeConn(hostPeer, this.peer.id, true);
    other._other = this; this._other = other;
    other.open = true; this.open = true;
    hostPeer._emit('connection', other);
    this._emit('open'); other._emit('open');
  };
  FakeConn.prototype.on = function (ev, fn) { (this._h[ev] = this._h[ev] || []).push(fn); return this; };
  FakeConn.prototype._emit = function (ev, arg) {
    var l = (this._h[ev] || []).slice();
    var log = (window.top.__fakeHub.log = window.top.__fakeHub.log || []);
    if (ev === 'data') log.push('recv ' + (arg && arg.t) + ' handlers=' + l.length);
    setTimeout(function () { l.forEach(function (f) { try { f(arg); } catch (e) { log.push('handler-error: ' + e.message); } }); }, 0);
  };
  FakeConn.prototype.send = function (data) {
    var log = (window.top.__fakeHub.log = window.top.__fakeHub.log || []);
    var o = this._other; if (!o) { log.push('no-other'); return; }
    var copy;
    try { copy = JSON.parse(JSON.stringify(data)); } catch (e) { log.push('stringify-error: ' + e.message); return; }
    log.push('send ' + (data && data.t));
    setTimeout(function () { o._emit('data', copy); }, 8);
  };
  FakeConn.prototype.close = function () {
    if (this.open) { this.open = false; this._emit('close'); }
    if (this._other && this._other.open) { this._other.open = false; this._other._emit('close'); }
  };

  function FakePeer(id, opts) {
    this.__isPeer = true;
    this.id = id || ('fake-' + (++seq) + '-' + Math.random().toString(36).slice(2, 6));
    this.open = false; this.disconnected = false; this.destroyed = false; this._h = {};
    hub.peers[this.id] = this;
    var self = this;
    setTimeout(function () { self.open = true; self._emit('open', self.id); }, 10);
  }
  FakePeer.prototype.on = function (ev, fn) { (this._h[ev] = this._h[ev] || []).push(fn); return this; };
  FakePeer.prototype._emit = function (ev, arg) {
    var l = (this._h[ev] || []).slice();
    setTimeout(function () { l.forEach(function (f) { try { f(arg); } catch (e) {} }); }, 0);
  };
  FakePeer.prototype.connect = function (remoteId) { return new FakeConn(this, remoteId); };
  FakePeer.prototype.reconnect = function () {};
  FakePeer.prototype.destroy = function () { this.destroyed = true; this.open = false; delete hub.peers[this.id]; };
  try {
    Object.defineProperty(window, 'Peer', { configurable: true, get: function () { return FakePeer; }, set: function () {} });
  } catch (e) { window.Peer = FakePeer; }
})();
"""


def cf(page, js):
    return page.evaluate("() => { const f = document.querySelector('#gframe'); return f ? f.contentWindow.eval(arguments[0]) : null; }".replace('arguments[0]', '`' + js.replace('`', '\\`') + '`'))


def main():
    res = {'base': BASE, 'errors': []}
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': 1000, 'height': 900})
        page = ctx.new_page()
        page.add_init_script(STUB)
        page.on('console', lambda m: res['errors'].append('console: ' + m.text) if m.type == 'error' else None)
        page.on('pageerror', lambda e: res['errors'].append('pageerror: ' + str(e)))

        page.goto(BASE, wait_until='networkidle')
        page.fill('#nickInput', '짜누님')
        page.click('#btnCreate')
        page.wait_for_selector('#screenLobby.active')
        page.wait_for_function("() => document.querySelector('#connStatus').textContent.includes('🟢')", timeout=8000)
        code = page.text_content('#roomCodeText').strip()
        res['room_code'] = code

        # 친구를 iframe으로 띄워 같은 가짜 시그널링 허브에 연결
        page.evaluate("""(src) => {
            const f = document.createElement('iframe');
            f.id = 'gframe'; f.src = src;
            f.style.cssText = 'width:390px;height:844px;border:0;position:fixed;right:0;top:0;z-index:9999;background:#fff';
            document.body.appendChild(f);
        }""", f'{BASE}/?room={code}')
        page.wait_for_timeout(1500)
        fr = page.frame_locator('#gframe')
        fr.locator('#nickInput').fill('테스트친구')
        fr.locator('#btnJoin').click()
        page.wait_for_timeout(2500)
        res['debug'] = page.evaluate("""() => {
            const f = document.querySelector('#gframe'); if (!f) return 'no frame';
            const w = f.contentWindow;
            return { installed: !!w.__fakePeerInstalled, peerName: w.Peer && w.Peer.name,
                     hub: Object.keys((window.top.__fakeHub || {}).peers || {}),
                     net: w.Net ? { role: w.Net.role, ready: w.Net.ready, conn: !!w.Net.conn, connOpen: w.Net.conn && w.Net.conn.open } : null,
                     hash: w.location.hash, search: w.location.search };
        }""")

        res['host_players'] = page.text_content('#lobbyCount')
        res['guest_status'] = page.evaluate("() => document.querySelector('#gframe').contentWindow.document.querySelector('#connStatus').textContent")
        res['guest_players'] = page.evaluate("() => document.querySelector('#gframe').contentWindow.document.querySelector('#lobbyCount').textContent")
        page.screenshot(path=os.path.join(OUT, 'mp-lobby.png'))

        # 봇 2마리 + 시작
        page.click('#btnAddBot'); page.wait_for_timeout(200); page.click('#btnAddBot'); page.wait_for_timeout(400)
        page.click('#btnStart')
        page.wait_for_timeout(2500)

        res['sendlog'] = page.evaluate("() => (window.top.__fakeHub && window.top.__fakeHub.log || []).slice(-20)")
        res['debug2'] = page.evaluate("""() => {
            const f = document.querySelector('#gframe'); const w = f.contentWindow;
            const st = w.__CH.state();
            return { conns: Net.conns.size, hostPlayers: window.__CH.S.game.players.map(p => p.id + ':' + p.name),
                     guestScreen: w.__CH.S.screen, guestView: st ? { hand: st.handNo, phase: st.phase, players: st.players.length } : null,
                     guestConnOpen: w.Net.conn && w.Net.conn.open, hostRole: Net.role, guestRole: w.Net.role };
        }""")
        res['host_screen'] = page.evaluate("() => document.querySelector('#screenTable').classList.contains('active')")
        res['guest_screen'] = page.evaluate("() => document.querySelector('#gframe').contentWindow.document.querySelector('#screenTable').classList.contains('active')")

        hv = page.evaluate('window.__CH.state()')
        gv = page.evaluate("() => document.querySelector('#gframe').contentWindow.__CH.state()")
        if gv:
            res['guest_view'] = {
                'players': len(gv['players']),
                'my_id': gv['me']['id'] if gv['me'] else None,
                'my_cards': len(gv['me']['cards']) if gv['me'] else 0,
                'others_hidden': all(pp['cards'] is None for pp in gv['players'] if gv['me'] and pp['id'] != gv['me']['id']),
                'pot': gv['pot'], 'phase': gv['phase'], 'level': gv['level'],
            }
        res['host_players_view'] = len(hv['players']) if hv else None

        # 한 핸드 진행: 양쪽 모두 체크/콜
        for i in range(150):
            page.evaluate("""() => {
                const click = (w) => { const b = w.document.querySelector('#btnCall'); if (b && !b.disabled) b.click(); };
                click(window);
                const f = document.querySelector('#gframe'); if (f) click(f.contentWindow);
            }""")
            page.wait_for_timeout(180)
            hv = page.evaluate('window.__CH.state()')
            if hv and hv.get('handNo', 0) >= 2:
                break

        hv = page.evaluate('window.__CH.state()')
        gv = page.evaluate("() => document.querySelector('#gframe').contentWindow.__CH.state()")
        res['sync'] = {
            'host_hand': hv['handNo'], 'guest_hand': gv['handNo'] if gv else None,
            'host_pot': hv['pot'], 'guest_pot': gv['pot'] if gv else None,
            'host_community': len(hv['community']), 'guest_community': len(gv['community']) if gv else None,
            'host_phase': hv['phase'], 'guest_phase': gv['phase'] if gv else None,
            'host_chips_total': sum(x['chips'] for x in hv['players']) + hv['pot'],
            'guest_chips_total': (sum(x['chips'] for x in gv['players']) + gv['pot']) if gv else None,
        }
        # 친구의 액션이 방장에게 반영되는지
        guest_acted = False
        for i in range(120):
            st = page.evaluate("() => document.querySelector('#gframe').contentWindow.__CH.state()")
            if st and st.get('me', {}).get('isTurn'):
                before = st.get('actorId')
                page.evaluate("() => { const w = document.querySelector('#gframe').contentWindow; const b = w.document.querySelector('#btnCall'); if (b && !b.disabled) b.click(); }")
                page.wait_for_timeout(700)
                hv2 = page.evaluate('window.__CH.state()')
                gst = page.evaluate("() => document.querySelector('#gframe').contentWindow.__CH.state()")
                me = next((x for x in hv2['players'] if x['id'] == gst['me']['id']), None) if hv2 else None
                res['guest_action'] = {'before_actor': before, 'after_actor': hv2['actorId'] if hv2 else None,
                                       'guest_last_action': me['lastAction'] if me else None,
                                       'guest_bet': me['bet'] if me else None}
                guest_acted = (hv2 and hv2['actorId'] != before) or (me and me['lastAction'])
                break
            page.wait_for_timeout(250)
        res['guest_action_applied'] = bool(guest_acted)
        page.screenshot(path=os.path.join(OUT, 'mp-table2.png'))

        # 이모티콘 전달 (친구 → 방장)
        page.evaluate("""() => {
            const w = document.querySelector('#gframe').contentWindow;
            w.document.querySelector('#btnEmote').click();
            w.document.querySelectorAll('#emoteRow .emoji')[4].click();
        }""")
        page.wait_for_timeout(600)
        res['emote_on_host'] = page.evaluate("() => Array.from(document.querySelectorAll('.emote-pop')).some(e => e.classList.contains('go'))")

        # 채팅: 친구 → 방장 / 방장 → 친구 + 배지
        page.evaluate("""() => {
            const w = document.querySelector('#gframe').contentWindow;
            w.__CH.chatOpen(true);
            w.__CH.chatSend('안녕 방장님!');
        }""")
        page.wait_for_timeout(800)
        res['chat_guest_to_host'] = page.evaluate("() => document.querySelector('#chatList').innerText")
        res['chat_host_mine'] = page.eval_on_selector_all('#chatList .chat-msg:not(.mine)', 'els => els.length')
        page.evaluate("""() => {
            const w = document.querySelector('#gframe').contentWindow;
            w.__CH.chatOpen(false);
        }""")
        page.evaluate("""() => { window.__CH.chatOpen(true); window.__CH.chatSend('어서와!'); window.__CH.chatOpen(false); }""")
        page.wait_for_timeout(900)
        res['chat_host_to_guest'] = page.evaluate("() => document.querySelector('#gframe').contentWindow.document.querySelector('#chatList').innerText")
        res['chat_badge_guest'] = page.evaluate("() => { const b = document.querySelector('#gframe').contentWindow.document.querySelector('#chatBadge'); return b.classList.contains('hidden') ? 'hidden' : b.textContent; }")
        res['chat_preview'] = page.evaluate("() => document.querySelector('#chatList').innerText")
        page.screenshot(path=os.path.join(OUT, 'mp-table.png'))
        res['errors'] = [e for e in res['errors'] if 'favicon' not in e]
        b.close()
    print(json.dumps(res, ensure_ascii=False, indent=2))


main()
