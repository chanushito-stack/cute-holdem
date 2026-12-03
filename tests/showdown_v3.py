"""몽글 홀덤 v3 검증: 쇼다운 상대 카드 가독성 + 좌석 채팅 말풍선.

390x844 / 360x740 6인 테이블에서
 A) 일반 플레이 중 좌석마다 채팅 말풍선이 뜨고, 내 홀카드·커뮤니티·액션 바·상단바·
    다른 말풍선을 가리지 않는지
 B) 엔진 쇼다운(전원 공개)에서 오픈 카드/족보명이 화면·테이블 안에 들어오고
    좌석·커뮤니티·팟·내 카드·액션 바와 겹치지 않는지, 말풍선도 오픈 카드를 가리지 않는지
 C) 말풍선이 4초 뒤 사라지는지
를 검사한다. 결과 스크린샷은 browser/cute-holdem-showdown-v3.png (+ -360).
"""
import json, os, sys, threading, time
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WS = os.path.dirname(os.path.dirname(ROOT))
OUT = os.path.join(WS, 'browser')
SHOTS = os.path.join(ROOT, 'tests', 'shots')
os.makedirs(OUT, exist_ok=True)
os.makedirs(SHOTS, exist_ok=True)
ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]
LIVE = '--live' in sys.argv
PORT = int(ARGS[0]) if ARGS else 8795
BASE = 'https://cute-holdem.vercel.app' if LIVE else f'http://127.0.0.1:{PORT}/'

TEXTS = ['좋아요! 가보자!', '이번 판은 자신 있어요 😆', '체크~ 조용히 갈게요',
         '레이즈! 한번 올려볼까', '카드가 안 따라와요 😢', '한 판 더!']


def _chat_js():
    return "const T=%s;\nwindow.__chatSeat = (seat) => { window.__CH.chatReceive({name:['짜누님','냥이','토순이','곰곰','여우비','멍멍'][seat], seat, text:T[seat]}); return true; };" % json.dumps(TEXTS, ensure_ascii=False)


PROBE_JS = r"""() => {
  const R = el => { if (!el) return null; const b = el.getBoundingClientRect();
    if (!b.width && !b.height) return null;
    return {l:Math.round(b.left), t:Math.round(b.top), r:Math.round(b.right), b:Math.round(b.bottom), w:Math.round(b.width), h:Math.round(b.height)}; };
  const inter = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
  const q = s => document.querySelector(s);
  const protectedRects = [];
  const push = (el, tag) => { const r = R(el); if (r) protectedRects.push([tag, r]); };
  document.querySelectorAll('#communityRow .card').forEach(e => push(e, '커뮤니티'));
  push(q('.pot-row'), '팟');
  push(q('#myCards'), '내홀카드');
  push(q('#myHint'), '내힌트');
  push(q('#actionBar'), '액션바');
  push(q('.topbar'), '상단바');
  push(q('#resultToast'), '결과토스트');   // hidden 이면 rect 0 → 제외됨
  const chatPanel = q('#chatPanel');
  if (chatPanel && !chatPanel.classList.contains('hidden')) push(chatPanel, '채팅패널');
  const seats = [...document.querySelectorAll('.seat')].map(s => ({
    pos: [...s.classList].find(c => c.startsWith('pos-')),
    reveal: s.classList.contains('reveal'),
    rbox: s.classList.contains('reveal') ? R(s.querySelector('.reveal-box')) : null,
    avatar: R(s.querySelector('.avatar')), plate: R(s.querySelector('.plate')),
    crown: R(s.querySelector('.crown')),
    cards: [...s.querySelectorAll('.reveal-box .card')].map(R).filter(Boolean),
    pill: R(s.querySelector('.reveal-box .hand-pill')),
    pillText: (s.querySelector('.reveal-box .hand-pill') || {}).textContent || '',
    bubble: s.querySelector('.chat-pop').classList.contains('show') ? R(s.querySelector('.chat-pop')) : null,
    bubbleText: (s.querySelector('.chat-pop .chat-txt') || {}).textContent || '',
    bubblePE: getComputedStyle(s.querySelector('.chat-pop')).pointerEvents,
  }));
  seats.forEach(s => { if (s.reveal && s.rbox) protectedRects.push(['오픈카드[' + s.pos + ']', s.rbox]); });
  const probs = [];
  const felt = R(q('.felt'));
  // --- 오픈 카드 검사
  const revealed = seats.filter(s => s.reveal);
  revealed.forEach(s => {
    if (!s.rbox) { probs.push(`오픈카드[${s.pos}] 없음`); return; }
    if (s.cards.length < 2) probs.push(`오픈카드[${s.pos}] 카드 부족`);
    s.cards.forEach(c => {
      if (c.w < 27 || c.h >= 200) probs.push(`오픈카드[${s.pos}] 크기 이상`);
      if (c.w < 27) probs.push(`오픈카드[${s.pos}] 카드 작음 ${c.w}x${c.h}`);
      if (c.l < felt.l || c.r > felt.r || c.t < felt.t || c.b > felt.b) probs.push(`오픈카드[${s.pos}] 테이블 밖`);
      if (c.l < 0 || c.r > innerWidth) probs.push(`오픈카드[${s.pos}] 화면 밖`);
    });
    if (s.pill && !s.pillText.trim()) probs.push(`오픈카드[${s.pos}] 족보명 없음`);
    if (!s.pill) probs.push(`오픈카드[${s.pos}] 족보명 없음`);
    seats.forEach(o => { if (o === s) return; ['avatar', 'plate'].forEach(k => {
      const a = inter(s.rbox, o[k]); if (a > 4) probs.push(`오픈카드[${s.pos}] x 좌석 ${o.pos}.${k} ${a}px²`);
    }); });
    ['커뮤니티', '팟', '내홀카드', '액션바', '상단바'].forEach(tag => {
      protectedRects.filter(x => x[0] === tag || (tag === '커뮤니티' && x[0] === '커뮤니티')).forEach(([, r]) => {
        const a = inter(s.rbox, r); if (a > 4) probs.push(`오픈카드[${s.pos}] x ${tag} ${a}px²`);
      });
    });
    if (s.rbox.l < felt.l - 7 || s.rbox.r > felt.r + 7 || s.rbox.t < felt.t || s.rbox.b > felt.b) probs.push(`오픈카드[${s.pos}] 테이블 밖 ${JSON.stringify(s.rbox)}`);
    if (s.rbox.l < 0 || s.rbox.r > innerWidth) probs.push(`오픈카드[${s.pos}] 화면 밖 ${JSON.stringify(s.rbox)}`);
  });
  // --- 말풍선 검사
  seats.filter(s => s.bubble).forEach(s => {
    const b = s.bubble;
    if (b.l < 0 || b.r > innerWidth || b.t < 0 || b.b > innerHeight) probs.push(`말풍선[${s.pos}] 화면 밖 ${JSON.stringify(b)}`);
    protectedRects.forEach(([tag, r]) => { const a = inter(b, r); if (a > 0) probs.push(`말풍선[${s.pos}] x ${tag} ${a}px²`); });
    seats.forEach(o => {
      if (o === s) return;
      ['avatar', 'plate'].forEach(k => { const a = inter(b, o[k]); if (a > 0) probs.push(`말풍선[${s.pos}] x 좌석 ${o.pos}.${k} ${a}px²`); });
      if (o.bubble) { const a = inter(b, o.bubble); if (a > 0) probs.push(`말풍선[${s.pos}] x 말풍선[${o.pos}] ${a}px²`); }
    });
    if (s.bubblePE !== 'none') probs.push(`말풍선[${s.pos}] pointer-events ${s.bubblePE}`);
  });
  return {
    probs,
    info: {
      reveal: revealed.map(s => [s.pos, s.pillText, s.cards[0] ? s.cards[0].w + 'x' + s.cards[0].h : null]),
      bubbles: seats.filter(s => s.bubble).map(s => [s.pos, s.bubbleText, s.bubble.w + 'x' + s.bubble.h]),
      seats: seats.map(s => [s.pos, s.bubble ? 'bubble' : '', s.reveal ? 'reveal' : '']),
    }
  };
}"""

FORCE_SHOWDOWN_JS = r"""() => {
  const g = window.__CH && window.__CH.S && window.__CH.S.game;
  if (!g) return 'no-game';
  const suits = ['s','h','d','c'];
  const used = new Set();
  g.players.forEach(p => (p.cards || []).forEach(c => used.add(c.r + c.s)));
  const board = [];
  for (let guard = 0; board.length < 5 && guard < 500; guard++) {
    const r = 2 + Math.floor(Math.random() * 13);
    const s = suits[Math.floor(Math.random() * 4)];
    if (used.has(r + s)) continue;
    used.add(r + s); board.push({ r, s });
  }
  g.community = board;
  g.showdown();
  return 'ok';
}"""


def serve():
    os.chdir(ROOT)
    ThreadingHTTPServer(('127.0.0.1', PORT), SimpleHTTPRequestHandler).serve_forever()


def boot(pg, w, h):
    pg.set_viewport_size({'width': w, 'height': h})
    pg.goto(BASE, wait_until='networkidle')
    pg.fill('#nickInput', '짜누님')
    pg.click('#btnCreate')
    pg.wait_for_selector('#screenLobby.active', timeout=8000)
    for _ in range(5):
        pg.evaluate("() => document.querySelector('#btnAddBot').click()")
        pg.wait_for_timeout(110)
    pg.evaluate("() => document.querySelector('#btnStart').click()")
    pg.wait_for_selector('#screenTable.active', timeout=8000)
    pg.wait_for_timeout(1200)
    pg.evaluate(_chat_js())


def clear_bubbles(pg):
    pg.evaluate("() => document.querySelectorAll('.chat-pop.show').forEach(e => e.classList.remove('show'))")


def per_seat_bubbles(pg):
    """한 좌석씩 채팅을 보내 말풍선이 실제로 뜨고 아무것도 가리지 않는지 검사"""
    res = []
    for seat in range(6):
        clear_bubbles(pg)
        pg.wait_for_timeout(60)
        pg.evaluate(f"() => window.__chatSeat({seat})")
        pg.wait_for_timeout(220)
        d = pg.evaluate(PROBE_JS)
        shown = [x for x in d['info']['bubbles']]
        res.append({'seat': seat, 'shown': shown, 'probs': d['probs']})
    return res


def main():
    if not LIVE:
        threading.Thread(target=serve, daemon=True).start()
        time.sleep(0.6)
    out = {'errors': [], 'runs': {}}
    with sync_playwright() as p:
        b = p.chromium.launch()
        for w, h, tag in [(390, 844, '390'), (360, 740, '360')]:
            ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, is_mobile=True, has_touch=True)
            pg = ctx.new_page()
            pg.on('pageerror', lambda e: out['errors'].append(str(e)))
            pg.on('console', lambda m: out['errors'].append(m.text) if m.type == 'error' else None)
            boot(pg, w, h)
            r = {}
            r['overflowX_start'] = pg.evaluate('document.documentElement.scrollWidth - innerWidth')

            # A. 일반 플레이: 좌석별 말풍선
            r['normal_per_seat'] = per_seat_bubbles(pg)
            # 전체 동시(스트레스)
            clear_bubbles(pg)
            pg.wait_for_timeout(80)
            pg.evaluate("() => [...Array(6).keys()].forEach(i => window.__chatSeat(i))")
            pg.wait_for_timeout(350)
            r['normal_all'] = pg.evaluate(PROBE_JS)
            pg.screenshot(path=os.path.join(SHOTS, f'v3-normal-bubbles-{tag}.png'))
            # 4초 자동 사라짐
            pg.wait_for_timeout(4300)
            r['bubbles_after_4s'] = pg.evaluate("() => [...document.querySelectorAll('.chat-pop.show')].filter(e => %s.includes((e.querySelector('.chat-txt')||e).textContent)).length" % json.dumps(TEXTS, ensure_ascii=False))

            # B. 쇼다운
            clear_bubbles(pg)
            r['force'] = pg.evaluate(FORCE_SHOWDOWN_JS)
            pg.wait_for_timeout(650)
            st = pg.evaluate('window.__CH.state()')
            r['phase'] = st['phase'] if st else None
            r['live'] = [(x['name'], x['handName']) for x in (st['players'] if st else []) if x['inHand'] and not x['folded']]
            r['showdown_clean'] = pg.evaluate(PROBE_JS)
            pg.screenshot(path=os.path.join(SHOTS, f'v3-showdown-clean-{tag}.png'))
            r['showdown_per_seat'] = per_seat_bubbles(pg)
            clear_bubbles(pg)
            pg.wait_for_timeout(80)
            pg.evaluate("() => [...Array(6).keys()].forEach(i => window.__chatSeat(i))")
            pg.wait_for_timeout(350)
            r['showdown_all'] = pg.evaluate(PROBE_JS)
            shot = os.path.join(OUT, 'cute-holdem-showdown-v3.png' if tag == '390' else f'cute-holdem-showdown-v3-{tag}.png')
            pg.screenshot(path=shot)
            r['shot'] = shot
            # 긴 족보명(스트레이트 플러시)일 때도 좌석/카드가 안 겹치고 화면 안인지
            pg.evaluate("""() => { document.querySelectorAll('.seat.reveal .hand-pill').forEach(p => { p.textContent = '스트레이트 플러시'; p.classList.add('long'); p.classList.remove('hidden'); }); }""")
            pg.wait_for_timeout(150)
            r['longname'] = pg.evaluate(PROBE_JS)
            pg.screenshot(path=os.path.join(SHOTS, f'v3-longname-{tag}.png'))
            # 올인 런아웃 오픈(쇼다운 전 공개) 레이아웃
            r['runout_force'] = pg.evaluate("""() => {
              const g = window.__CH.S.game;
              const suits = ['s','h','d','c'];
              const used = new Set();
              g.players.forEach(p => (p.cards || []).forEach(c => used.add(c.r + c.s)));
              const board = [];
              for (let guard = 0; board.length < 4 && guard < 500; guard++) {
                const r = 2 + Math.floor(Math.random() * 13);
                const st = suits[Math.floor(Math.random() * 4)];
                if (used.has(r + st)) continue;
                used.add(r + st); board.push({ r, s: st });
              }
              g.community = board;
              g.phase = 'turn';
              g.players.forEach(p => { if (p.inHand && !p.folded) p.revealed = true; });
              g.emit();
              return true;
            }""")
            pg.wait_for_timeout(500)
            r['runout'] = pg.evaluate(PROBE_JS)
            pg.screenshot(path=os.path.join(SHOTS, f'v3-runout-{tag}.png'))
            r['overflowX_end'] = pg.evaluate('document.documentElement.scrollWidth - innerWidth')
            out['runs'][tag] = r
            ctx.close()
        b.close()

    report, ok = {}, True
    for tag, r in out['runs'].items():
        probs = list(out['errors'])
        probs += [f"일반/동시: {x}" for x in r['normal_all']['probs']]
        probs += [f"쇼다운: {x}" for x in r['showdown_clean']['probs']]
        probs += [f"긴족보명: {x}" for x in r['longname']['probs']]
        probs += [f"런아웃: {x}" for x in r['runout']['probs']]
        probs += [f"쇼다운/동시: {x}" for x in r['showdown_all']['probs']]
        warns = []
        for row in r['normal_per_seat']:
            probs += [f"일반/좌석{row['seat']}: {x}" for x in row['probs']]
            if not row['shown']:
                probs.append(f"일반/좌석{row['seat']}: 말풍선이 뜨지 않음")
        for row in r['showdown_per_seat']:
            warns += [f"좌석{row['seat']}: {x}" for x in row['probs']]
            if not row['shown']:
                warns.append(f"쇼다운/좌석{row['seat']}: 자리가 없어 말풍선 생략(로그·배지만)")
        if r['bubbles_after_4s'] != 0:
            probs.append(f"말풍선이 4초 뒤에도 남음: {r['bubbles_after_4s']}")
        if r['overflowX_start'] or r['overflowX_end']:
            probs.append(f"가로 넘침 {r['overflowX_start']}/{r['overflowX_end']}")
        report[tag] = {
            'problems': probs,
            'warnings': warns,
            'reveal': r['showdown_all']['info']['reveal'],
            'bubbles_showdown': r['showdown_all']['info']['bubbles'],
            'phase': r['phase'],
            'live': r['live'],
            'shot': r['shot'],
        }
        ok = ok and not probs
    print('JSON_START')
    print(json.dumps({'ok': ok, 'report': report}, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
