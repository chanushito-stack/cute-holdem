/* 몽글 홀덤 — 카드 & 족보 엔진 */
(function (global) {
  'use strict';

  const SUITS = ['s', 'h', 'd', 'c'];
  const SUIT_CHAR = { s: '♠', h: '♥', d: '♦', c: '♣' };
  const SUIT_NAME = { s: '스페이드', h: '하트', d: '다이아', c: '클럽' };
  const RANK_CHAR = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
  const CAT_NAME = ['하이카드', '원 페어', '투 페어', '트리플', '스트레이트', '플러시', '풀하우스', '포카드', '스트레이트 플러시'];

  function rankChar(r) { return RANK_CHAR[r] || String(r); }
  function cardText(c) { return c ? rankChar(c.r) + SUIT_CHAR[c.s] : ''; }

  function makeDeck() {
    const deck = [];
    for (const s of SUITS) for (let r = 2; r <= 14; r++) deck.push({ r, s });
    return deck;
  }

  function shuffle(deck, rng) {
    const rand = rng || Math.random;
    const a = deck.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function evaluate5(cs) {
    const vals = cs.map(c => c.r).sort((a, b) => b - a);
    const flush = cs.every(c => c.s === cs[0].s);

    const counts = new Map();
    for (const v of vals) counts.set(v, (counts.get(v) || 0) + 1);
    const groups = [...counts.entries()].sort((a, b) => (b[1] - a[1]) || (b[0] - a[0]));

    // 스트레이트 판정
    let straightHigh = 0;
    const uniq = [...new Set(vals)];
    if (uniq.length === 5) {
      if (uniq[0] - uniq[4] === 4) straightHigh = uniq[0];
      else if (uniq[0] === 14 && uniq[1] === 5 && uniq[4] === 2) straightHigh = 5; // A2345 휠
    }

    if (flush && straightHigh) return { cat: 8, tie: [straightHigh] };
    if (groups[0][1] === 4) return { cat: 7, tie: [groups[0][0], groups[1][0]] };
    if (groups[0][1] === 3 && groups[1][1] === 2) return { cat: 6, tie: [groups[0][0], groups[1][0]] };
    if (flush) return { cat: 5, tie: vals.slice() };
    if (straightHigh) return { cat: 4, tie: [straightHigh] };
    if (groups[0][1] === 3) return { cat: 3, tie: [groups[0][0], groups[1][0], groups[2][0]] };
    if (groups[0][1] === 2 && groups[1][1] === 2) return { cat: 2, tie: [groups[0][0], groups[1][0], groups[2][0]] };
    if (groups[0][1] === 2) return { cat: 1, tie: [groups[0][0], groups[1][0], groups[2][0], groups[3][0]] };
    return { cat: 0, tie: vals.slice() };
  }

  function cmp(a, b) {
    if (a.cat !== b.cat) return a.cat - b.cat;
    for (let i = 0; i < Math.max(a.tie.length, b.tie.length); i++) {
      const x = a.tie[i] || 0, y = b.tie[i] || 0;
      if (x !== y) return x - y;
    }
    return 0;
  }

  const COMBOS5 = (function () {
    const out = [];
    for (let a = 0; a < 7; a++) for (let b = a + 1; b < 7; b++) for (let c = b + 1; c < 7; c++)
      for (let d = c + 1; d < 7; d++) for (let e = d + 1; e < 7; e++) out.push([a, b, c, d, e]);
    return out;
  })();

  // 5~7장에서 최고 5장 족보
  function evaluate(cards) {
    if (!cards || cards.length < 5) return null;
    if (cards.length === 5) {
      const r = evaluate5(cards);
      return { cat: r.cat, tie: r.tie, best: cards.slice(), name: CAT_NAME[r.cat] };
    }
    let best = null, bestHand = null;
    const n = cards.length;
    // 7장 전용 조합, 그 외 길이는 일반 조합
    const combos = n === 7 ? COMBOS5 : (function () {
      const out = [];
      const idx = [0, 1, 2, 3, 4];
      while (true) {
        out.push(idx.slice());
        let i = 4;
        while (i >= 0 && idx[i] === n - 5 + i) i--;
        if (i < 0) break;
        idx[i]++;
        for (let j = i + 1; j < 5; j++) idx[j] = idx[j - 1] + 1;
      }
      return out;
    })();
    for (const cb of combos) {
      const hand = cb.map(i => cards[i]);
      const r = evaluate5(hand);
      if (!best || cmp(r, best) > 0) { best = r; bestHand = hand; }
    }
    return { cat: best.cat, tie: best.tie, best: bestHand, name: CAT_NAME[best.cat] };
  }

  function handDetail(ev) {
    if (!ev) return '';
    const t = ev.tie;
    switch (ev.cat) {
      case 8: return '스트레이트 플러시 ' + rankChar(t[0]) + ' 하이';
      case 7: return '포카드 ' + rankChar(t[0]);
      case 6: return '풀하우스 ' + rankChar(t[0]) + ' 위 ' + rankChar(t[1]);
      case 5: return '플러시 ' + rankChar(t[1] || t[0]) + ' 하이';
      case 4: return '스트레이트 ' + rankChar(t[0]) + ' 하이';
      case 3: return '트리플 ' + rankChar(t[0]);
      case 2: return '투 페어 ' + rankChar(t[0]) + ' · ' + rankChar(t[1]);
      case 1: return '원 페어 ' + rankChar(t[0]);
      default: return '하이카드 ' + rankChar(t[0]);
    }
  }

  // 배지 옆에 붙는 짧은 설명
  function handShort(ev) {
    if (!ev) return '';
    const t = ev.tie;
    switch (ev.cat) {
      case 8: return rankChar(t[0]) + ' 하이';
      case 7: return rankChar(t[0]) + ' 포카드';
      case 6: return rankChar(t[0]) + ' 위 ' + rankChar(t[1]);
      case 5: return rankChar(t[1] || t[0]) + ' 하이 플러시';
      case 4: return rankChar(t[0]) + ' 하이';
      case 3: return rankChar(t[0]) + ' 트리플';
      case 2: return rankChar(t[0]) + ' · ' + rankChar(t[1]);
      case 1: return rankChar(t[0]) + ' 페어';
      default: return rankChar(t[0]) + ' 하이';
    }
  }

  // 프리플랍 핸드 라벨
  function preflopLabel(hole) {
    if (!hole || hole.length < 2) return '';
    const [a, b] = hole.slice().sort((x, y) => y.r - x.r);
    if (a.r === b.r) return '포켓 ' + rankChar(a.r) + ' 페어';
    const suited = a.s === b.s;
    return rankChar(a.r) + rankChar(b.r) + (suited ? ' 수티드' : ' 오프수트');
  }

  function chenScore(hole) {
    const [a, b] = hole.slice().sort((x, y) => y.r - x.r);
    const pt = { 14: 10, 13: 8, 12: 7, 11: 6 };
    let s = pt[a.r] || a.r / 2;
    if (a.r === b.r) s = Math.max(5, s * 2);
    if (a.s === b.s) s += 2;
    if (a.r - b.r === 2) s += 1;
    else if (a.r - b.r === 1) s -= 1;
    if (a.r < 12 && a.r - b.r > 4) s -= 1;
    return s;
  }

  function drawNote(hole, board) {
    if (!hole || hole.length < 2 || !board || board.length < 3) return '';
    const all = hole.concat(board);
    const ev = evaluate(all);
    if (ev && ev.cat >= 4) return '';
    const suitCount = {};
    for (const c of all) suitCount[c.s] = (suitCount[c.s] || 0) + 1;
    const flushDraw = Object.values(suitCount).some(n => n === 4);
    const ranks = new Set(all.map(c => c.r));
    let straightDraw = false;
    for (let r = 2; r <= 14 && !straightDraw; r++) {
      if (ranks.has(r)) continue;
      const test = new Set(ranks); test.add(r);
      const arr = [...test].sort((x, y) => x - y);
      for (let i = 0; i + 4 < arr.length; i++) {
        if (arr[i + 4] - arr[i] === 4) { straightDraw = true; break; }
      }
      if (!straightDraw && test.has(14) && test.has(2) && test.has(3) && test.has(4) && test.has(5)) straightDraw = true;
    }
    if (flushDraw && straightDraw) return '플러시 + 스트레이트 드로우';
    if (flushDraw) return '플러시 드로우';
    if (straightDraw) return '스트레이트 드로우';
    return '';
  }

  global.Cards = {
    SUITS, SUIT_CHAR, SUIT_NAME, RANK_CHAR, CAT_NAME,
    rankChar, cardText, makeDeck, shuffle, evaluate, evaluate5, cmp,
    handDetail, handShort, preflopLabel, chenScore, drawNote
  };
})(window);
