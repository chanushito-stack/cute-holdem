"""몽글 홀덤 엔진 검증: 족보 판정, 사이드팟, 봇 멀티핸드 스트레스 테스트"""
import json, os, threading, time
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 8766


def serve():
    os.chdir(ROOT)

    class H(SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    ThreadingHTTPServer(('127.0.0.1', PORT), H).serve_forever()


JS_EVAL = r"""
(async () => {
  const C = window.Cards;
  const mk = s => ({ r: {A:14,K:13,Q:12,J:11,T:10,'9':9,'8':8,'7':7,'6':6,'5':5,'4':4,'3':3,'2':2}[s[0]], s: s[1] });
  const hand = str => str.split(' ').map(mk);
  const out = { tests: [], fail: [] };
  const eq = (name, got, want) => { out.tests.push(name); if (JSON.stringify(got) !== JSON.stringify(want)) out.fail.push(name + ' got=' + JSON.stringify(got) + ' want=' + JSON.stringify(want)); };

  // 족보
  eq('로열플러시', C.evaluate(hand('As Ks Qs Js Ts 2d 3c')).cat, 8);
  eq('휠 스트레이트', C.evaluate(hand('As 2d 3c 4h 5s Kd Qc')).cat, 4);
  eq('휠 하이', C.evaluate(hand('As 2d 3c 4h 5s Kd Qc')).tie[0], 5);
  eq('포카드', C.evaluate(hand('7s 7d 7c 7h As Kd Qc')).cat, 7);
  eq('풀하우스', C.evaluate(hand('Ks Kd Kc 2s 2d 7h 3c')).cat, 6);
  eq('플러시', C.evaluate(hand('Ah Kh 9h 7h 4h 2s 3c')).cat, 5);
  eq('스트레이트', C.evaluate(hand('9s 8d 7c 6h 5s Ad Kc')).cat, 4);
  eq('트리플', C.evaluate(hand('Qs Qd Qc 9s 4d 7h 2c')).cat, 3);
  eq('투페어', C.evaluate(hand('Js Jd 8c 8h 4s 7h 2c')).cat, 2);
  eq('원페어', C.evaluate(hand('Js Jd 8c 5h 4s 7h 2c')).cat, 1);
  eq('하이카드', C.evaluate(hand('As Jd 8c 5h 4s 7h 2c')).cat, 0);
  // 킥커 비교
  const a = C.evaluate(hand('As Ad Kc 9h 7s 5d 3c'));
  const b = C.evaluate(hand('Ah Ac Qc 9d 7h 5s 3d'));
  eq('킥커 비교', C.cmp(a, b) > 0, true);
  const s1 = C.evaluate(hand('As Ks Qs Js Ts 2d 3c'));
  const s2 = C.evaluate(hand('Ah Kh Qh Jh Th 4d 5c'));
  eq('동일 족보 무승부', C.cmp(s1, s2) === 0, true);
  eq('7장 중 최고 5장', C.evaluate(hand('2s 3d 4c 5h 6s 9d Kc')).best.length, 5);

  // 사이드팟
  const g = new window.Holdem.Game({ startChips: 1000 }, {});
  g.players = [
    { id: 'a', committed: 100, folded: false },
    { id: 'b', committed: 300, folded: false },
    { id: 'c', committed: 300, folded: false },
    { id: 'd', committed: 50, folded: true }
  ];
  const pots = g.computePots();
  out.pot_amounts = pots.map(p => p.amount);
  out.pot_total = pots.reduce((s, p) => s + p.amount, 0);
  out.pot_elig = pots.map(p => p.eligible.map(x => x.id));
  eq('사이드팟 합계', out.pot_total, 750);
  eq('메인팟 규모', pots[0].amount, 200);
  eq('사이드팟 규모', pots[2].amount, 400);

  // 봇 멀티핸드 스트레스 (타이머 단축)
  const realST = window.setTimeout;
  window.setTimeout = function (fn, ms, ...rest) { return realST(fn, ms >= 3000 ? 25 : Math.min(ms, 45), ...rest); };
  try {
    const g2 = new window.Holdem.Game({ startChips: 10000, breakEnabled: false }, {});
    const names = window.Bots.BOT_PROFILES;
    g2.addPlayer({ id: 'h', name: '나', avatar: 'bear', isHost: true, seat: 0 });
    for (let i = 0; i < 5; i++) {
      const pr = names[i];
      g2.addPlayer({ id: 'b' + i, name: pr.name, avatar: pr.avatar, isBot: true, chips: 10000 });
    }
    g2.start();
    const eater = setInterval(() => {
      const p = g2.currentActor();
      if (p && p.id === 'h') g2.act('h', g2.toCall(p) > 0 ? 'call' : 'check');
    }, 20);
    const snapshots = [];
    const errors = [];
    const checker = setInterval(() => {
      const betting = ['preflop', 'flop', 'turn', 'river'].includes(g2.phase);
      const total = g2.players.reduce((s, p) => s + p.chips + (betting ? p.committed : 0), 0);
      snapshots.push(total);
      for (const p of g2.players) { if (p.chips < 0 || p.committed < 0) errors.push('negative chips ' + p.name); }
    }, 30);

    await new Promise(r => realST(r, 6000));
    clearInterval(eater); clearInterval(checker);
    const hands = g2.handNo;
    const level = g2.level;
    g2.destroy();
    const totals = [...new Set(snapshots)];
    out.stress = { hands, distinct_totals: totals, errors: errors.slice(0, 5), level, snapshots: snapshots.length };
    eq('칩 총량 불변', totals.length === 1 && totals[0] === 60000, true);
    eq('다수 핸드 진행', hands >= 15, true);
    eq('칩 음수 없음', errors.length, 0);
  } finally {
    window.setTimeout = realST;
  }

  out.pass = out.fail.length === 0;
  return out;
})()
"""


def main():
    threading.Thread(target=serve, daemon=True).start()
    time.sleep(0.5)
    with sync_playwright() as p:
        b = p.chromium.launch()
        page = b.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        page.goto(f'http://127.0.0.1:{PORT}/', wait_until='networkidle')
        page.wait_for_timeout(400)
        res = page.evaluate(JS_EVAL)
        res['pageerrors'] = errs
        print(json.dumps(res, ensure_ascii=False, indent=2))
        b.close()


if __name__ == '__main__':
    main()
