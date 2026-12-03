/* 몽글 홀덤 — 게임 엔진 (방장 브라우저가 딜러 역할) */
(function (global) {
  'use strict';

  const LEVEL_MS = 6 * 60 * 1000;
  const TURN_MS = 20 * 1000;
  const BREAK_MS = 5 * 60 * 1000;

  // WPL 기본 구조 Lv.1~18 (블라인드 SB/BB, 앤티 = BB의 10%)
  const WPL = [
    [25, 50], [50, 100], [75, 150], [100, 200], [125, 250], [150, 300],
    [200, 400], [250, 500], [300, 600], [400, 800], [500, 1000], [600, 1200],
    [800, 1600], [1000, 2000], [1200, 2400], [1400, 2800], [1600, 3200], [2000, 4000]
  ];

  function niceUp(x) {
    const m = Math.pow(10, Math.floor(Math.log10(x) + 1e-9));
    const cands = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
    for (const c of cands) { const v = c * m; if (v >= x - 1e-6) return Math.round(v); }
    return Math.round(10 * m);
  }

  function factorFor(level) {
    if (level <= 24) return 1.30;
    if (level <= 34) return 1.25;
    if (level <= 46) return 1.20;
    if (level <= 58) return 1.15;
    return 1.10;
  }

  // Lv.1~77 전체 블라인드 표 (Lv.18까지 WPL 그대로, 이후 자연 상승 / 앤티 = BB의 10%)
  const LADDER = (function build() {
    const out = WPL.map(([sb, bb], i) => ({ level: i + 1, sb, bb, ante: Math.round(bb / 10) }));
    let sb = out[out.length - 1].sb;
    for (let lv = 19; lv <= 77; lv++) {
      sb = niceUp(sb * factorFor(lv));
      const bb = sb * 2;
      out.push({ level: lv, sb, bb, ante: Math.round(bb / 10) });
    }
    return out;
  })();

  function blindAt(level) {
    if (level <= LADDER.length) return LADDER[Math.max(0, level - 1)];
    const last = LADDER[LADDER.length - 1];
    const extra = level - LADDER.length;
    const sb = niceUp(last.sb * Math.pow(1.1, extra));
    return { level, sb, bb: sb * 2, ante: Math.round(sb / 5) };
  }

  function fmt(n) { return (Math.round(n) || 0).toLocaleString('ko-KR'); }

  function nextHour55(from) {
    const d = new Date(from || Date.now());
    d.setSeconds(0, 0);
    d.setMinutes(55, 0, 0);
    if (d.getTime() <= (from || Date.now())) d.setHours(d.getHours() + 1);
    return d.getTime();
  }

  class Game {
    constructor(cfg, hooks) {
      this.cfg = Object.assign({ startChips: 10000, breakEnabled: true, maxPlayers: 6 }, cfg || {});
      this.hooks = hooks || {};
      this.players = [];
      this.roomCode = (cfg && cfg.roomCode) || '';
      this.hostId = null;
      this.level = 1;
      this.levelEndsAt = 0;
      this.breakEnabled = !!this.cfg.breakEnabled;
      this.breakUntil = 0;
      this.nextBreakAt = this.breakEnabled ? nextHour55(Date.now() + 3000) : Infinity;

      this.phase = 'idle';
      this.handNo = 0;
      this.buttonSeat = -1;
      this.sbId = null; this.bbId = null;
      this.deck = []; this.community = [];
      this.currentBet = 0; this.lastRaiseSize = 0; this.minRaiseTo = 0;
      this.actorId = null; this.deadline = 0;
      this.acted = new Set();
      this.lastResult = null;
      this.log = [];
      this.running = false;
      this.gen = 0;
      this.timers = [];
      this.clock = null;
      this.actionSeq = 0;
      this.lastActionEvent = null;
    }

    /* ---------- 플레이어 ---------- */
    playerAtSeat(seat) { return this.players.find(p => p.seat === seat) || null; }
    byId(id) { return this.players.find(p => p.id === id) || null; }
    freeSeat() {
      for (let s = 0; s < this.cfg.maxPlayers; s++) if (!this.playerAtSeat(s)) return s;
      return -1;
    }
    addPlayer(info) {
      if (this.players.length >= this.cfg.maxPlayers) return { ok: false, msg: '자리가 다 찼어요 (최대 6명)' };
      let seat = (typeof info.seat === 'number' && !this.playerAtSeat(info.seat)) ? info.seat : this.freeSeat();
      if (seat < 0) return { ok: false, msg: '자리가 다 찼어요' };
      const p = {
        id: info.id, name: info.name || '친구', avatar: info.avatar || 'bear',
        seat, chips: info.chips != null ? info.chips : this.cfg.startChips,
        isBot: !!info.isBot, isHost: !!info.isHost, connected: info.connected !== false,
        folded: true, allIn: false, bet: 0, committed: 0, cards: [], lastAction: '',
        winAmount: 0, revealed: false, handName: '', inHand: false,
        entries: 1, busted: false
      };
      this.players.push(p);
      this.players.sort((a, b) => a.seat - b.seat);
      if (p.isHost) this.hostId = p.id;
      this.emit();
      return { ok: true, player: p };
    }
    removePlayer(id) {
      const p = this.byId(id);
      if (!p) return;
      const wasTurn = this.actorId === id;
      this.players = this.players.filter(x => x.id !== id);
      this.acted.delete(id);
      this.emit();
      if (wasTurn && this.isBetting()) {
        const next = this.nextFrom(p.seat, x => this.canAct(x));
        if (next) this.beginTurn(next); else this.advanceStreet();
      }
    }
    setConnected(id, ok) {
      const p = this.byId(id);
      if (p) { p.connected = ok; this.emit(); }
    }

    playersWithChips() { return this.players.filter(p => p.chips > 0); }
    livePlayers() { return this.players.filter(p => p.inHand && !p.folded); }
    canActPlayers() { return this.players.filter(p => p.inHand && !p.folded && !p.allIn && p.chips > 0); }
    canAct(p) { return p && p.inHand && !p.folded && !p.allIn && p.chips > 0; }
    isBetting() { return ['preflop', 'flop', 'turn', 'river'].includes(this.phase); }
    blindInfo() { return blindAt(this.level); }
    onBreak() { return Date.now() < this.breakUntil; }
    toCall(p) { return Math.max(0, this.currentBet - p.bet); }

    nextFrom(seat, filter) {
      for (let i = 1; i <= this.cfg.maxPlayers; i++) {
        const p = this.playerAtSeat((seat + i) % this.cfg.maxPlayers);
        if (p && filter(p)) return p;
      }
      return null;
    }
    advanceSeatTo(seat, filter) {
      const p = this.nextFrom(seat, filter);
      return p ? p.seat : -1;
    }

    /* ---------- 진행 ---------- */
    start() {
      if (this.running) return;
      this.running = true;
      this.level = 1;
      this.levelEndsAt = Date.now() + LEVEL_MS;
      this.nextBreakAt = this.breakEnabled ? nextHour55(Date.now() + 3000) : Infinity;
      this.startClock();
      this.beginHand();
    }
    startClock() {
      clearInterval(this.clock);
      this.clock = setInterval(() => this.tickClock(), 1000);
    }
    tickClock() {
      const now = Date.now();
      let dirty = false;
      if (this.breakEnabled && !this.onBreak() && now >= this.nextBreakAt && this.running) {
        this.breakUntil = now + BREAK_MS;
        this.nextBreakAt = nextHour55(now + BREAK_MS + 2000);
        if (this.levelEndsAt) this.levelEndsAt += BREAK_MS;
        this.pushLog('☕ 5분 브레이크 타임이에요');
        dirty = true;
      }
      if (this.running && this.levelEndsAt && now >= this.levelEndsAt && !this.onBreak()) {
        this.level++;
        this.levelEndsAt = now + LEVEL_MS;
        const b = this.blindInfo();
        this.pushLog(`레벨 업! Lv.${this.level} · ${fmt(b.sb)}/${fmt(b.bb)}`);
        dirty = true;
      }
      if (dirty) this.emit();
    }

    pushLog(text) {
      this.log.push({ t: Date.now(), text });
      if (this.log.length > 40) this.log.shift();
    }

    beginHand() {
      if (!this.running) return;
      if (this.onBreak()) { this.scheduleNextHand(4000); return; }
      const seated = this.players.filter(p => p.chips > 0);
      if (seated.length < 2) { this.finishTournament(); return; }

      this.clearTimers();
      this.gen++;
      this.handNo++;
      this.phase = 'preflop';
      this.community = [];
      this.currentBet = 0; this.acted = new Set(); this.lastResult = null;
      this.actorId = null; this.deadline = 0;
      this.deck = global.Cards.shuffle(global.Cards.makeDeck());

      this.players.forEach(p => {
        const live = p.chips > 0;
        p.inHand = live; p.folded = !live; p.allIn = false;
        p.bet = 0; p.committed = 0; p.cards = []; p.lastAction = '';
        p.winAmount = 0; p.revealed = false; p.handName = ''; p.busted = !live;
      });

      this.buttonSeat = this.advanceSeatTo(this.buttonSeat, p => p.inHand);
      if (this.buttonSeat < 0) this.buttonSeat = seated[0].seat;

      const live = this.players.filter(p => p.inHand).sort((a, b) => a.seat - b.seat);
      live.forEach(p => { p.cards = [this.deck.pop(), this.deck.pop()]; });

      const b = this.blindInfo();
      live.forEach(p => {
        const a = Math.min(b.ante, p.chips);
        if (a > 0) { p.chips -= a; p.committed += a; if (p.chips === 0) p.allIn = true; }
      });

      let sbP, bbP;
      if (live.length === 2) {
        sbP = this.playerAtSeat(this.buttonSeat);
        bbP = live.find(p => p !== sbP);
      } else {
        sbP = this.nextFrom(this.buttonSeat, p => p.inHand);
        bbP = this.nextFrom(sbP.seat, p => p.inHand);
      }
      this.postBlind(sbP, b.sb);
      this.postBlind(bbP, b.bb);
      this.currentBet = b.bb;
      this.lastRaiseSize = b.bb;
      this.minRaiseTo = b.bb * 2;
      this.sbId = sbP ? sbP.id : null;
      this.bbId = bbP ? bbP.id : null;

      this.pushLog(`— ${this.handNo}번째 핸드 · Lv.${this.level} ${fmt(b.sb)}/${fmt(b.bb)} · 앤티 ${fmt(b.ante)}`);

      let first;
      if (live.length === 2) first = sbP;
      else first = this.nextFrom(bbP.seat, p => this.canAct(p));
      if (!first) { this.phase = 'flop'; this.dealCommunity(3); this.scheduleRunout(); this.emit(); return; }

      this.emit();
      this.beginTurn(first);
    }

    postBlind(p, amount) {
      if (!p) return;
      const a = Math.min(amount, p.chips);
      p.chips -= a; p.bet += a; p.committed += a;
      if (p.chips === 0) p.allIn = true;
      p.lastAction = a < amount ? '올인' : (amount === this.blindInfo().sb ? 'SB' : 'BB');
    }

    beginTurn(p) {
      const tok = this.gen;
      this.timers.forEach(t => clearTimeout(t));
      this.timers = [];
      this.actorId = p.id;
      this.deadline = Date.now() + TURN_MS;
      this.armTurnTimer(tok, p.id);
      this.emit();
      if (p.isBot) this.scheduleBot(p, tok);
    }

    armTurnTimer(tok, playerId) {
      this.timers.push(setTimeout(() => {
        if (tok !== this.gen) return;
        if (this.actorId !== playerId) return;
        const p = this.currentActor();
        if (!p) return;
        this.act(p.id, this.toCall(p) > 0 ? 'fold' : 'check');
      }, TURN_MS + 400));
    }

    currentActor() { return this.actorId ? this.byId(this.actorId) : null; }

    scheduleBot(p, tok) {
      const delay = 650 + Math.random() * 1100;
      this.timers.push(setTimeout(() => {
        if (tok !== this.gen) return;
        if (this.actorId !== p.id) return;
        let decision = { action: this.toCall(p) > 0 ? 'fold' : 'check' };
        try {
          if (global.Bots) decision = global.Bots.decide(this, p);
        } catch (e) { /* 봇 오류는 폴드/체크로 */ }
        const ok = this.act(p.id, decision.action, decision.amount);
        if (!ok && this.actorId === p.id) this.act(p.id, this.toCall(p) > 0 ? 'fold' : 'check');
      }, delay));
    }

    legal(p) {
      const toCall = this.toCall(p);
      const maxTo = p.bet + p.chips;
      return {
        fold: true,
        check: toCall === 0,
        call: toCall > 0,
        callAmount: Math.min(toCall, p.chips),
        raise: maxTo > this.currentBet && p.chips > toCall,
        minRaiseTo: Math.min(this.minRaiseTo, maxTo),
        maxRaiseTo: maxTo,
        allIn: p.chips > 0
      };
    }

    act(id, action, amount) {
      if (!this.isBetting()) return false;
      const p = this.byId(id);
      if (!p || this.actorId !== id || !this.canAct(p)) return false;
      const toCall = this.toCall(p);

      let kind = null;
      if (action === 'fold') {
        kind = 'fold';
        p.folded = true; p.lastAction = '폴드';
        this.acted.add(p.id);
        this.pushLog(`${p.name} 폴드`);
      } else if (action === 'check') {
        if (toCall > 0) return this.act(id, 'fold');
        kind = 'check';
        p.lastAction = '체크'; this.acted.add(p.id);
        this.pushLog(`${p.name} 체크`);
      } else if (action === 'call') {
        const amt = Math.min(toCall, p.chips);
        p.chips -= amt; p.bet += amt; p.committed += amt;
        if (p.chips === 0) p.allIn = true;
        kind = p.allIn ? 'allin' : 'call';
        p.lastAction = p.allIn ? '올인' : '콜';
        this.acted.add(p.id);
        this.pushLog(`${p.name} ${p.allIn ? '올인 ' : '콜 '}${fmt(amt)}`);
      } else if (action === 'raise') {
        let target = Math.floor(Number(amount) || 0);
        const maxTo = p.bet + p.chips;
        const minTo = Math.min(this.minRaiseTo, maxTo);
        if (target > maxTo) target = maxTo;
        if (target < minTo) target = minTo;
        const delta = target - p.bet;
        if (delta <= 0) return false;
        const isAllIn = delta >= p.chips;
        const prevBet = this.currentBet;
        p.chips -= delta; p.bet += delta; p.committed += delta;
        if (p.chips === 0) p.allIn = true;
        kind = isAllIn ? 'allin' : 'raise';
        p.lastAction = isAllIn ? '올인' : '레이즈 ' + fmt(target);
        if (target > prevBet) {
          this.lastRaiseSize = Math.max(this.lastRaiseSize, target - prevBet);
          this.currentBet = target;
          this.acted = new Set([p.id]);
          this.minRaiseTo = this.currentBet + this.lastRaiseSize;
        } else {
          this.acted.add(p.id);
        }
        this.pushLog(`${p.name} ${isAllIn ? '올인' : '레이즈'} ${fmt(target)}`);
      } else return false;

      this.actionSeq++;
      this.lastActionEvent = { seq: this.actionSeq, id: p.id, name: p.name, seat: p.seat, kind: kind || 'check', amount: Number(amount) || 0 };
      this.actorId = null; this.deadline = 0;
      this.emit();

      const live = this.livePlayers();
      if (live.length === 1) { this.endUncontested(live[0]); return true; }
      if (this.roundComplete()) { this.advanceStreet(); return true; }

      const next = this.nextFrom(p.seat, x => this.canAct(x));
      if (!next) { this.advanceStreet(); return true; }
      this.beginTurn(next);
      return true;
    }

    roundComplete() {
      const cont = this.canActPlayers();
      if (cont.length === 0) return true;
      return cont.every(p => this.acted.has(p.id) && p.bet === this.currentBet);
    }

    advanceStreet() {
      this.timers.forEach(t => clearTimeout(t)); this.timers = [];
      this.actorId = null; this.deadline = 0;
      this.players.forEach(p => { p.bet = 0; });
      this.acted = new Set();
      const bb = this.blindInfo().bb;
      this.currentBet = 0; this.lastRaiseSize = bb; this.minRaiseTo = bb;

      const order = { preflop: 'flop', flop: 'turn', turn: 'river', river: 'showdown' };
      const next = order[this.phase];
      if (next === 'showdown') { this.showdown(); return; }
      this.phase = next;
      this.dealCommunity(next === 'flop' ? 3 : 1);
      this.emit();

      if (this.canActPlayers().length <= 1) { this.scheduleRunout(); return; }
      const actor = this.nextFrom(this.buttonSeat, p => this.canAct(p));
      if (!actor) { this.scheduleRunout(); return; }
      this.beginTurn(actor);
    }

    dealCommunity(n) {
      this.deck.pop(); // 버너
      for (let i = 0; i < n; i++) { const c = this.deck.pop(); if (c) this.community.push(c); }
    }

    scheduleRunout() {
      const tok = this.gen;
      // 올인 런아웃: 더 이상 베팅이 없으므로 생존한 홀카드를 바로 공개 (쇼다운과 같은 크게 보기)
      this.livePlayers().forEach(p => { p.revealed = true; });
      this.emit();
      const step = () => {
        if (tok !== this.gen) return;
        const order = { preflop: 'flop', flop: 'turn', turn: 'river', river: 'showdown' };
        const next = order[this.phase];
        if (!next || next === 'showdown') { this.showdown(); return; }
        this.phase = next;
        this.dealCommunity(next === 'flop' ? 3 : 1);
        this.emit();
        this.timers.push(setTimeout(step, 850));
      };
      this.timers.push(setTimeout(step, 800));
    }

    computePots() {
      const ps = this.players.filter(p => p.committed > 0);
      const levels = [...new Set(ps.map(p => p.committed))].sort((a, b) => a - b);
      const pots = [];
      let prev = 0;
      for (const L of levels) {
        let amt = 0;
        for (const p of ps) amt += Math.max(0, Math.min(p.committed, L) - Math.min(p.committed, prev));
        const eligible = ps.filter(p => !p.folded && p.committed >= L);
        if (amt > 0) pots.push({ amount: amt, eligible });
        prev = L;
      }
      return pots;
    }

    showdown() {
      if (this.phase === 'showdown' || this.phase === 'ended') return;
      clearTimeout(this.timerNext);
      const live = this.livePlayers();
      live.forEach(p => {
        p.revealed = true;
        const ev = global.Cards.evaluate(p.cards.concat(this.community));
        p.handName = ev ? ev.name : '';
        p.eval = ev;
      });

      const pots = this.computePots();
      const winners = [];
      for (const pot of pots) {
        if (!pot.eligible.length) continue;
        let best = null; let win = [];
        for (const p of pot.eligible) {
          const ev = p.eval || global.Cards.evaluate(p.cards.concat(this.community));
          if (!best || global.Cards.cmp(ev, best) > 0) { best = ev; win = [p]; }
          else if (global.Cards.cmp(ev, best) === 0) win.push(p);
        }
        const share = Math.floor(pot.amount / win.length);
        let rem = pot.amount - share * win.length;
        win.forEach((p, i) => {
          const give = share + (i < rem ? 1 : 0);
          p.chips += give;
          p.winAmount += give;
        });
        win.forEach(p => {
          const w = winners.find(x => x.id === p.id);
          if (w) w.amount += Math.floor(pot.amount / win.length);
          else winners.push({ id: p.id, name: p.name, amount: Math.floor(pot.amount / win.length), handName: best.name });
        });
      }

      this.phase = 'showdown';
      this.actorId = null; this.deadline = 0;
      const totalPot = pots.reduce((s, x) => s + x.amount, 0);
      this.lastResult = { pot: totalPot, winners, showdown: true };
      winners.forEach(w => this.pushLog(`🏆 ${w.name} +${fmt(w.amount)} (${w.handName})`));
      this.emit();
      this.scheduleNextHand(6500);
    }

    endUncontested(winner) {
      clearTimeout(this.timerNext);
      const amount = this.players.reduce((s, p) => s + p.committed, 0);
      winner.chips += amount;
      winner.winAmount = amount;
      this.phase = 'showdown';
      this.actorId = null; this.deadline = 0;
      this.lastResult = { pot: amount, winners: [{ id: winner.id, name: winner.name, amount, handName: null }], showdown: false };
      this.pushLog(`${winner.name} 팟 ${fmt(amount)} 획득`);
      this.emit();
      this.scheduleNextHand(3600);
    }

    scheduleNextHand(delay) {
      clearTimeout(this.timerNext);
      const tok = this.gen;
      this.timerNext = setTimeout(() => {
        if (tok !== this.gen) return;
        this.phase = 'handover';
        this.emit();
        if (this.playersWithChips().length < 2) { this.finishTournament(); return; }
        if (this.onBreak()) { this.scheduleNextHand(5000); return; }
        this.beginHand();
      }, delay);
    }

    finishTournament() {
      clearTimeout(this.timerNext);
      this.phase = 'ended';
      this.actorId = null;
      const alive = this.playersWithChips();
      const champ = alive[0] || null;
      this.lastResult = { ended: true, winners: champ ? [{ id: champ.id, name: champ.name, amount: champ.chips, handName: null }] : [] };
      this.emit();
    }

    rebuy(id) {
      const p = this.byId(id);
      if (!p) return { ok: false, msg: '플레이어를 찾을 수 없어요' };
      if (this.level > 12) return { ok: false, msg: 'Lv.12 이후에는 리바이할 수 없어요' };
      if (p.entries - 1 >= 10) return { ok: false, msg: '리바이는 10회까지 가능해요' };
      if (p.chips > 0) return { ok: false, msg: '아직 칩이 남아 있어요' };
      p.chips = this.cfg.startChips;
      p.entries++;
      p.busted = false;
      this.pushLog(`${p.name} 다시 참가 (${fmt(p.chips)})`);
      this.emit();
      if (this.running && (this.phase === 'ended' || this.phase === 'handover' || this.phase === 'idle')) {
        if (this.playersWithChips().length >= 2) this.beginHand();
      }
      return { ok: true };
    }

    /* ---------- 뷰 ---------- */
    buildView(viewerId) {
      const me = this.byId(viewerId);
      const now = Date.now();
      const showAll = this.phase === 'showdown';
      const b = this.blindInfo();
      return {
        t: 'view',
        roomCode: this.roomCode, hostId: this.hostId,
        phase: this.phase, handNo: this.handNo, level: this.level,
        levelEndsIn: this.levelEndsAt ? Math.max(0, this.levelEndsAt - now) : 0,
        turnLeft: this.deadline ? Math.max(0, this.deadline - now) : 0,
        turnMs: TURN_MS,
        actionEvent: this.lastActionEvent,
        breakOn: this.breakEnabled,
        breakLeft: Math.max(0, this.breakUntil - now),
        breakAt: this.breakEnabled ? this.nextBreakAt : 0,
        blinds: { sb: b.sb, bb: b.bb, ante: b.ante },
        community: this.community.slice(),
        pot: this.players.reduce((s, p) => s + p.committed, 0),
        currentBet: this.currentBet,
        actorId: this.actorId,
        buttonId: (this.playerAtSeat(this.buttonSeat) || {}).id || null,
        sbId: this.sbId, bbId: this.bbId,
        players: this.players.map(p => ({
          id: p.id, name: p.name, avatar: p.avatar, seat: p.seat, chips: p.chips,
          bet: p.bet, committed: p.committed, folded: p.folded, allIn: p.allIn,
          inHand: p.inHand, isBot: p.isBot, isHost: p.isHost, connected: p.connected,
          lastAction: p.lastAction, winAmount: p.winAmount,
          revealed: !!(p.revealed || showAll && p.inHand && !p.folded || (me && p.id === me.id)),
          cards: (p.revealed || showAll && p.inHand && !p.folded || (me && p.id === me.id)) ? p.cards.slice() : null,
          handName: p.handName || '',
          busted: p.chips <= 0 && p.inHand === false,
          entries: p.entries,
          canRebuy: p.chips <= 0 && this.level <= 12 && p.entries - 1 < 10
        })),
        startChips: this.cfg.startChips,
        me: me ? {
          id: me.id, seat: me.seat, cards: me.cards.slice(),
          isTurn: this.actorId === me.id,
          legal: this.legal(me),
          busted: me.chips <= 0 && !me.inHand,
          entries: me.entries,
          canRebuy: me.chips <= 0 && !me.inHand && this.level <= 12 && me.entries - 1 < 10
        } : null,
        log: this.log.slice(-3),
        result: this.lastResult
      };
    }

    emit() { if (this.hooks.onUpdate) this.hooks.onUpdate(this.buildView()); }

    clearTimers() {
      this.timers.forEach(t => clearTimeout(t));
      this.timers = [];
      clearTimeout(this.timerNext);
    }

    destroy() {
      this.running = false;
      this.gen++;
      this.clearTimers();
      clearInterval(this.clock);
    }
  }

  global.Holdem = { Game, LADDER, blindAt, LEVEL_MS, TURN_MS, BREAK_MS, fmt };
})(window);
