/* 몽글 홀덤 — 귀여운 AI 봇 */
(function (global) {
  'use strict';

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const BOT_PROFILES = [
    { name: '몽글이', avatar: 'bear', style: { aggr: 1.05, tight: 0.55 } },
    { name: '냥이', avatar: 'cat', style: { aggr: 1.35, tight: 0.4 } },
    { name: '토순이', avatar: 'rabbit', style: { aggr: 0.85, tight: 0.7 } },
    { name: '곰곰', avatar: 'panda', style: { aggr: 0.7, tight: 0.8 } },
    { name: '여우비', avatar: 'fox', style: { aggr: 1.25, tight: 0.45 } },
    { name: '멍멍', avatar: 'dog', style: { aggr: 1.1, tight: 0.5 } },
    { name: '개굴이', avatar: 'frog', style: { aggr: 0.95, tight: 0.6 } },
    { name: '펭펭', avatar: 'penguin', style: { aggr: 0.8, tight: 0.65 } }
  ];

  function strengthOf(game, p) {
    const hole = p.cards || [];
    const board = game.community || [];
    if (hole.length < 2) return 0.2;
    if (board.length === 0) {
      const chen = global.Cards.chenScore(hole);
      return clamp((chen + 2) / 19, 0.05, 1);
    }
    const ev = global.Cards.evaluate(hole.concat(board));
    if (!ev) return 0.2;
    const base = [0.14, 0.34, 0.52, 0.68, 0.78, 0.86, 0.92, 0.97, 0.995][ev.cat];
    let s = base;
    if (ev.cat === 0) s += (ev.tie[0] - 7) / 60;
    if (ev.cat === 1) s += (ev.tie[0] - 5) / 80;
    const draw = global.Cards.drawNote(hole, board);
    if (draw && board.length < 5) s += 0.07;
    return clamp(s, 0.03, 1);
  }

  function decide(game, p) {
    const style = p.botStyle || { aggr: 1, tight: 0.55 };
    const legal = game.legal(p);
    const toCall = game.toCall(p);
    const pot = game.players.reduce((s, x) => s + x.committed, 0);
    const bb = game.blindInfo().bb;
    const s = strengthOf(game, p);
    const r = Math.random();
    const potOdds = toCall > 0 ? toCall / (pot + toCall) : 0;
    const maxTo = legal.maxRaiseTo;
    const minTo = legal.minRaiseTo;

    const doRaise = (frac) => {
      let target = Math.round((p.bet + toCall + Math.max(bb, pot * frac)) / bb) * bb;
      target = clamp(target, minTo, maxTo);
      if (target <= game.currentBet) target = Math.min(maxTo, game.currentBet + bb);
      if (target <= game.currentBet) return { action: toCall > 0 ? 'call' : 'check' };
      return { action: 'raise', amount: target };
    };

    // 프리플랍
    if ((game.community || []).length === 0) {
      const openThreshold = 0.52 + (style.tight - 0.5) * 0.35;
      if (toCall === 0) {
        if (s > openThreshold + 0.12 && r < 0.75 * style.aggr) return doRaise(0.5);
        if (s > openThreshold && r < 0.45 * style.aggr) return doRaise(0.35);
        return { action: 'check' };
      }
      const cheap = toCall <= bb * 3;
      if (s < openThreshold - 0.12) {
        if (toCall <= bb && r < 0.35) return { action: 'call' };
        return { action: 'fold' };
      }
      if (s > 0.78 && r < 0.45 * style.aggr) return doRaise(0.6);
      if (cheap && r < 0.85) return { action: 'call' };
      if (s >= potOdds + 0.1) return { action: 'call' };
      return { action: 'fold' };
    }

    // 포스트플랍
    if (toCall === 0) {
      if (s > 0.72 && r < 0.75 * style.aggr) return doRaise(0.55);
      if (s > 0.52 && r < 0.5 * style.aggr) return doRaise(0.4);
      if (r < 0.07 * style.aggr) return doRaise(0.5); // 가끔 블러프
      return { action: 'check' };
    }

    const callCost = toCall / Math.max(1, p.chips);
    if (s > 0.85 && r < 0.5 * style.aggr) return doRaise(0.7);
    if (s > 0.7 && r < 0.28 * style.aggr) return doRaise(0.55);
    if (s + 0.04 >= potOdds && callCost < 0.6) return { action: 'call' };
    if (toCall <= bb && s > 0.28 && r < 0.5) return { action: 'call' };
    if (s > 0.6 && callCost < 0.35 && r < 0.5) return { action: 'call' };
    if (r < 0.05 * style.aggr) return doRaise(0.6); // 가끔 블러프 레이즈
    return { action: 'fold' };
  }

  global.Bots = { decide, BOT_PROFILES };
})(window);
