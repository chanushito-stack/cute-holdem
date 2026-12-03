/* 몽글 홀덤 — 화면 & 흐름 */
(function () {
  'use strict';

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const fmt = (n) => (Math.round(n) || 0).toLocaleString('ko-KR');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const AVATARS = ['bear', 'rabbit', 'cat', 'dog', 'fox', 'panda', 'frog', 'penguin'];
  const AVATAR_NAME = { bear: '곰', rabbit: '토끼', cat: '고양이', dog: '강아지', fox: '여우', panda: '판다', frog: '개구리', penguin: '펭귄' };
  const AVATAR_BG = { bear: '#ffe7d1', rabbit: '#ffe6f0', cat: '#fff0d6', dog: '#e7efff', fox: '#ffe3d3', panda: '#eef1f7', frog: '#e4f8e6', penguin: '#e6f0ff' };
  const POSITIONS = {
    1: ['me'],
    2: ['me', 'top'],
    3: ['me', 'tl', 'tr'],
    4: ['me', 'bl', 'top', 'br'],
    5: ['me', 'bl', 'tl', 'tr', 'br'],
    6: ['me', 'bl', 'tl', 'top', 'tr', 'br']
  };
  const EMOJIS = ['😆', '😂', '😭', '😎', '🔥', '👍', '🐣', '💸'];

  const S = {
    screen: 'home', nick: '', avatar: 'bear', sound: true,
    role: null, code: '', myId: '', game: null, view: null, viewAt: 0,
    inviteCode: '', startChips: 10000, breakOn: true,
    pushTimer: null, tickTimer: null, emoteTimer: null,
    lastCommunity: 0, lastMyCards: '', raiseTarget: 0, endShown: false,
    lastActionSeq: null, lastResultKey: '', lastBotChatAt: 0,
    chat: { open: false, unread: 0, msgs: [], seq: 0 }
  };

  const ACTION_WORD = { check: '체크', call: '콜', raise: '레이즈', fold: '폴드', allin: '올인' };
  const ACTION_SOUND = { check: 'click', call: 'chip', raise: 'chip', fold: 'fold', allin: 'chip' };

  /* ================= 아바타 ================= */
  function eyes(x1, y1, x2, y2, r) {
    r = r || 3.4;
    return `<circle cx="${x1}" cy="${y1}" r="${r}" fill="#3b3b4a"/><circle cx="${x2}" cy="${y2}" r="${r}" fill="#3b3b4a"/>` +
      `<circle cx="${x1 + 1.1}" cy="${y1 - 1.1}" r="${r * 0.34}" fill="#fff"/><circle cx="${x2 + 1.1}" cy="${y2 - 1.1}" r="${r * 0.34}" fill="#fff"/>`;
  }
  function blush(x1, y1, x2, y2) {
    return `<ellipse cx="${x1}" cy="${y1}" rx="5" ry="3.3" fill="#ffa3b8" opacity=".75"/><ellipse cx="${x2}" cy="${y2}" rx="5" ry="3.3" fill="#ffa3b8" opacity=".75"/>`;
  }
  function smile(cy, w) {
    const h = w || 5;
    return `<path d="M${50 - h} ${cy} q${h} ${h - 1} ${h * 2} 0" stroke="#6b4a3a" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  }

  function avatarSVG(id) {
    const bg = AVATAR_BG[id] || '#ffe7d1';
    let body = '';
    switch (id) {
      case 'rabbit':
        body = `
          <rect x="30" y="4" width="13" height="34" rx="6.5" fill="#fdfdff" transform="rotate(-9 36 21)"/>
          <rect x="57" y="4" width="13" height="34" rx="6.5" fill="#fdfdff" transform="rotate(9 63 21)"/>
          <rect x="33.5" y="9" width="6" height="23" rx="3" fill="#ffc0d5" transform="rotate(-9 36 21)"/>
          <rect x="60.5" y="9" width="6" height="23" rx="3" fill="#ffc0d5" transform="rotate(9 63 21)"/>
          <circle cx="50" cy="62" r="29" fill="#fdfdff"/>
          ${eyes(39, 58, 61, 58)}
          ${blush(27, 68, 73, 68)}
          <ellipse cx="50" cy="68" rx="3.6" ry="2.8" fill="#ff9fb8"/>
          <path d="M50 71 v4" stroke="#e3a0b2" stroke-width="1.8" stroke-linecap="round"/>
          <path d="M46 71 q4 4 8 0" stroke="#6b4a3a" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
        break;
      case 'cat':
        body = `
          <path d="M22 44 L26 16 L44 32 Z" fill="#ffc978"/><path d="M78 44 L74 16 L56 32 Z" fill="#ffc978"/>
          <path d="M27 39 L29 24 L39 33 Z" fill="#ffb0c4"/><path d="M73 39 L71 24 L61 33 Z" fill="#ffb0c4"/>
          <circle cx="50" cy="58" r="30" fill="#ffd08a"/>
          ${eyes(39, 54, 61, 54)}
          ${blush(26, 66, 74, 66)}
          <path d="M46 64 h8 l-4 4 z" fill="#ff8fa8"/>
          <path d="M43 70 q3.5 4 7 0 q3.5 4 7 0" stroke="#6b4a3a" stroke-width="2.2" fill="none" stroke-linecap="round"/>
          <path d="M20 60 l-10 -2 M20 66 l-10 3 M80 60 l10 -2 M80 66 l10 3" stroke="#e7b36a" stroke-width="2" stroke-linecap="round"/>`;
        break;
      case 'dog':
        body = `
          <ellipse cx="21" cy="55" rx="11" ry="20" fill="#a97a52" transform="rotate(12 21 55)"/>
          <ellipse cx="79" cy="55" rx="11" ry="20" fill="#a97a52" transform="rotate(-12 79 55)"/>
          <circle cx="50" cy="56" r="30" fill="#cf9f74"/>
          ${eyes(39, 51, 61, 51)}
          <ellipse cx="50" cy="68" rx="16" ry="11" fill="#f6e0c8"/>
          ${blush(25, 64, 75, 64)}
          <ellipse cx="50" cy="63" rx="4.4" ry="3.4" fill="#5b3b2a"/>
          <path d="M46 69 q4 6 8 0" stroke="#5b3b2a" stroke-width="2.2" fill="none" stroke-linecap="round"/>
          <path d="M50 72 q0 6 6 6 q4 0 4-4" fill="#ff8fa8" stroke="#ff8fa8" stroke-width="2"/>`;
        break;
      case 'fox':
        body = `
          <path d="M20 46 L24 12 L46 32 Z" fill="#ff9d5c"/><path d="M80 46 L76 12 L54 32 Z" fill="#ff9d5c"/>
          <path d="M26 40 L28 21 L40 33 Z" fill="#ffe0cc"/><path d="M74 40 L72 21 L60 33 Z" fill="#ffe0cc"/>
          <circle cx="50" cy="56" r="30" fill="#ffab6d"/>
          <path d="M50 66 q18 -4 22 8 q-10 12 -22 12 q-12 0 -22 -12 q4 -12 22 -8" fill="#fff4ea"/>
          ${eyes(39, 52, 61, 52)}
          ${blush(26, 64, 74, 64)}
          <ellipse cx="50" cy="68" rx="4" ry="3" fill="#5b3b2a"/>
          <path d="M45 75 q5 4 10 0" stroke="#5b3b2a" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
        break;
      case 'panda':
        body = `
          <circle cx="24" cy="28" r="13" fill="#3b3b4a"/><circle cx="76" cy="28" r="13" fill="#3b3b4a"/>
          <circle cx="50" cy="58" r="31" fill="#ffffff"/>
          <ellipse cx="38" cy="52" rx="9" ry="11" fill="#3b3b4a" transform="rotate(-14 38 52)"/>
          <ellipse cx="62" cy="52" rx="9" ry="11" fill="#3b3b4a" transform="rotate(14 62 52)"/>
          <circle cx="39" cy="52" r="3.6" fill="#fff"/><circle cx="62" cy="52" r="3.6" fill="#fff"/>
          <circle cx="40" cy="53.2" r="2.2" fill="#3b3b4a"/><circle cx="63" cy="53.2" r="2.2" fill="#3b3b4a"/>
          <ellipse cx="50" cy="64" rx="4.2" ry="3.2" fill="#3b3b4a"/>
          <path d="M44 70 q6 6 12 0" stroke="#3b3b4a" stroke-width="2.3" fill="none" stroke-linecap="round"/>
          ${blush(24, 65, 76, 65)}`;
        break;
      case 'frog':
        body = `
          <circle cx="32" cy="30" r="14" fill="#9be0a3"/><circle cx="68" cy="30" r="14" fill="#9be0a3"/>
          <circle cx="32" cy="30" r="9" fill="#fff"/><circle cx="68" cy="30" r="9" fill="#fff"/>
          <circle cx="32" cy="31" r="5" fill="#3b3b4a"/><circle cx="68" cy="31" r="5" fill="#3b3b4a"/>
          <circle cx="33.6" cy="29" r="1.8" fill="#fff"/><circle cx="69.6" cy="29" r="1.8" fill="#fff"/>
          <ellipse cx="50" cy="60" rx="34" ry="26" fill="#a8e8ae"/>
          ${blush(24, 64, 76, 64)}
          <path d="M32 62 q18 16 36 0" stroke="#4f8a5a" stroke-width="2.8" fill="none" stroke-linecap="round"/>`;
        break;
      case 'penguin':
        body = `
          <circle cx="50" cy="54" r="32" fill="#4a5b7a"/>
          <ellipse cx="50" cy="60" rx="22" ry="25" fill="#ffffff"/>
          ${eyes(40, 48, 60, 48, 3.6)}
          <path d="M44 62 l6 -6 l6 6 z" fill="#ffb34d"/>
          ${blush(30, 68, 70, 68)}
          <path d="M22 30 q28 -14 56 0" stroke="#3b4a66" stroke-width="6" fill="none" stroke-linecap="round"/>`;
        break;
      case 'bear':
      default:
        body = `
          <circle cx="24" cy="27" r="13" fill="#c9905f"/><circle cx="76" cy="27" r="13" fill="#c9905f"/>
          <circle cx="24" cy="27" r="7" fill="#f3c9a4"/><circle cx="76" cy="27" r="7" fill="#f3c9a4"/>
          <circle cx="50" cy="57" r="31" fill="#d29a68"/>
          <ellipse cx="50" cy="68" rx="15" ry="11" fill="#f7ddc4"/>
          ${eyes(39, 53, 61, 53)}
          <ellipse cx="50" cy="63" rx="4.2" ry="3.2" fill="#7a4a2c"/>
          ${smile(71)}
          ${blush(26, 66, 74, 66)}`;
    }
    return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="${bg}"/>${body}</svg>`;
  }

  /* ================= 사운드 ================= */
  function beep(kind) {
    if (!S.sound) return;
    Voice.beep(kind);
  }

  function syncSoundUI() {
    const b = $('#btnSound');
    if (b) {
      b.textContent = S.sound ? '🔊' : '🔇';
      b.classList.toggle('off', !S.sound);
      b.setAttribute('aria-pressed', String(S.sound));
    }
    const st = $('#soundState');
    if (st) st.textContent = S.sound ? '켜짐' : '꺼짐';
  }

  function toggleSound() {
    S.sound = !S.sound;
    Voice.enabled = S.sound;
    savePrefs();
    syncSoundUI();
    if (S.sound) { Voice.unlock(); beep('click'); toast('소리 켜짐 🔊'); }
    else toast('소리 꺼짐 🔇');
  }

  /* ================= 액션 음성/효과음 ================= */
  function handleActionEvent(view) {
    const ev = view.actionEvent;
    if (!ev || typeof ev.seq !== 'number') return;
    if (S.lastActionSeq === null) { S.lastActionSeq = ev.seq; return; }
    if (ev.seq === S.lastActionSeq) return;
    S.lastActionSeq = ev.seq;
    const word = ACTION_WORD[ev.kind];
    if (word) Voice.speak(word);
    beep(ACTION_SOUND[ev.kind] || 'chip');
    if (S.role === 'host' || S.role === 'solo') {
      const p = view.players.find(x => x.id === ev.id);
      if (p && p.isBot && Math.random() < 0.32) {
        setTimeout(() => botSay(ev.kind, p.id), 700 + Math.random() * 900);
      }
    }
  }

  /* ================= 채팅 ================= */
  const CHAT_MAX = 80;
  const QUICK_PHRASES = ['ㅋㅋㅋ', '좋아요!', '가보자!', '폴드할게요', '운 좋네요 😆', '한 판 더!'];
  const BOT_LINES = {
    check: ['체크~', '조용히 갈게요', '눈치 보는 중 👀', '여기서 한 번 쉬어갈게요'],
    call: ['콜!', '따라갈게요~', '좋아, 콜이야', '같이 가보죠'],
    raise: ['한번 올려볼까!', '긴장되는데?', '레이즈! 😎', '슬슬 올려볼게요'],
    allin: ['올인! 간다!', '다 걸었어!', '와아 올인이다', '한 방에 가죠 🚀'],
    fold: ['아쉽다아…', '이번엔 패스!', '다음에 갈게요', '카드가 안 따라와요 😢'],
    win: ['히히 내가 먹었어!', '고마워요 🍀', '운이 좋았네~', '한 잔 하세요 🥤'],
    idle: ['즐거워~', '집중집중', '이거 재밌다', '카드 잘 나오길 🍀']
  };

  function safeIncoming(msg) {
    if (!msg || typeof msg.text !== 'string') return null;
    const text = msg.text.replace(/\s+/g, ' ').trim().slice(0, 120);
    if (!text) return null;
    if (msg.sys) return { sys: true, name: '', text };
    return { name: String(msg.name || '친구').slice(0, 10), seat: Number(msg.seat) || 0, text };
  }

  function chatAdd(raw) {
    const msg = safeIncoming(raw);
    if (!msg) return null;
    const m = Object.assign({ id: 'c' + (++S.chat.seq), at: Date.now(), mine: false, sys: false }, msg, {
      mine: !!raw.mine, sys: !!msg.sys
    });
    S.chat.msgs.push(m);
    if (S.chat.msgs.length > CHAT_MAX) S.chat.msgs.shift();
    if (!m.sys) seatBubble(m.seat, m.text, m.mine);
    renderChat();
    if (!m.sys && !m.mine && !S.chat.open) {
      S.chat.unread = Math.min(99, S.chat.unread + 1);
      renderChatBadge();
      beep('pop');
    }
    return m;
  }

  /* ---------- 좌석 말풍선: 채팅을 캐릭터 옆에 4초간 띄움 ---------- */
  function seatBubble(seat, text, mine) {
    if (!S.view || !text) return;
    const layer = $('#seatLayer');
    if (!layer) return;
    const target = S.view.players.find(p => p.seat === Number(seat) && (mine ? p.id === S.myId : true));
    const el = target ? layer.querySelector(`.seat[data-id="${CSS.escape(target.id)}"]`) : null;
    const box = el && el.querySelector('.chat-pop');
    if (!box) return;
    const txt = box.querySelector('.chat-txt');
    if (txt) txt.textContent = text; else box.textContent = text;
    if (!placeBubble(el, box)) return;   // 카드·커뮤니티·액션바를 가리지 않고 놓을 자리가 없으면 띄우지 않음
    box.classList.add('show');
    clearTimeout(box._t);
    box._t = setTimeout(() => box.classList.remove('show'), 4000);
  }

  // 말풍선을 캐릭터 사방(위→옆→아래) 중 아무것도 가리지 않는 자리에 놓는다
  function placeBubble(seatEl, box) {
    const av = seatEl.querySelector('.avatar');
    const feltEl = $('.felt');
    if (!av || !feltEl) return false;
    box.classList.remove('show');
    const s = seatEl.getBoundingClientRect();
    const a = av.getBoundingClientRect();
    const felt = feltEl.getBoundingClientRect();
    const W = box.offsetWidth; const H = box.offsetHeight;
    if (!W || !H) return false;
    const gap = 6; const inset = 6;
    const ax = a.left + a.width / 2; const ay = a.top + a.height / 2;
    // 테이블 안쪽으로만 밀어 넣기 (모두 화면 좌표)
    const cx = x => Math.min(Math.max(x, felt.left + inset), Math.max(felt.left + inset, felt.right - inset - W));
    const cy = y => Math.min(Math.max(y, felt.top + inset), Math.max(felt.top + inset, felt.bottom - inset - H));
    const cands = [];
    const add = (dir, x, y) => cands.push([dir, cx(x), cy(y)]);
    add('above', ax - W / 2, a.top - gap - H);
    add('right', a.right + gap, ay - H / 2);
    add('left', a.left - gap - W, ay - H / 2);
    add('below', ax - W / 2, a.bottom + gap);
    add('above', a.left - W * 0.25, a.top - gap - H);
    add('above', a.right - W * 0.75, a.top - gap - H);
    add('below', a.left - W * 0.25, a.bottom + gap);
    add('below', a.right - W * 0.75, a.bottom + gap);
    add('right', a.right + gap, a.top);
    add('right', a.right + gap, a.bottom - H);
    add('left', a.left - gap - W, a.top);
    add('left', a.left - gap - W, a.bottom - H);
    const blocks = bubbleBlocks(seatEl, box);
    let best = null;
    cands.forEach(([dir, l, t], idx) => {
      const r = { l, t, r: l + W, b: t + H };
      let bad = 0;
      blocks.forEach(b => { bad += overlap2(r, b, 1); });
      const out = Math.max(0, -r.l) + Math.max(0, r.r - window.innerWidth) + Math.max(0, -r.t) + Math.max(0, r.b - window.innerHeight);
      const loose = Math.max(0, felt.left - r.l) + Math.max(0, r.r - felt.right) + Math.max(0, felt.top - r.t) + Math.max(0, r.b - felt.bottom);
      const score = (bad + out * 400) * 1000 + loose * 4 + idx;
      if (!best || score < best.score) best = { dir, l, t, score, bad, out };
    });
    if (!best || best.bad > 0 || best.out > 0) return false;
    box.style.left = Math.round(best.l - s.left) + 'px';
    box.style.top = Math.round(best.t - s.top) + 'px';
    box.style.right = 'auto';
    box.style.bottom = 'auto';
    // 꼬리가 캐릭터를 정확히 가리키게
    const tx = Math.min(Math.max(ax - best.l, 14), W - 14);
    const ty = Math.min(Math.max(ay - best.t, 12), H - 12);
    box.style.setProperty('--tail-x', Math.round(tx) + 'px');
    box.style.setProperty('--tail-y', Math.round(ty) + 'px');
    box.className = 'chat-pop dir-' + best.dir;
    box._rect = { left: best.l, top: best.t, right: best.l + W, bottom: best.t + H, width: W, height: H };
    return true;
  }

  function overlap2(a, b, pad) {
    const p = pad || 0;
    const w = Math.min(a.r, b.right + p) - Math.max(a.l, b.left - p);
    const h = Math.min(a.b, b.bottom + p) - Math.max(a.t, b.top - p);
    return w > 0 && h > 0 ? w * h : 0;
  }

  function bubbleBlocks(seatEl, box) {
    const out = [];
    const add = el => { if (!el) return; const r = el.getBoundingClientRect(); if (r.width && r.height) out.push(r); };
    $$('#communityRow .card').forEach(add);
    ['#myCards', '#myHint', '.pot-row', '#actionBar', '.topbar', '#resultToast', '.chat-panel'].forEach(sel => {
      const e = $(sel);
      if (e && !e.classList.contains('hidden')) add(e);
    });
    $$('.seat').forEach(s => {
      if (s === seatEl) {
        add(s.querySelector('.avatar'));
        add(s.querySelector('.plate'));
        if (s.classList.contains('reveal')) add(s.querySelector('.reveal-box'));
        return;
      }
      add(s.querySelector('.avatar'));
      add(s.querySelector('.plate'));
      if (s.classList.contains('reveal')) add(s.querySelector('.reveal-box'));
      const cp = s.querySelector('.chat-pop');
      if (cp && cp.classList.contains('show')) out.push(cp._rect || cp.getBoundingClientRect());
    });
    return out;
  }

  function renderChat() {
    const list = $('#chatList');
    if (!list) return;
    list.innerHTML = '';
    const frag = document.createDocumentFragment();
    S.chat.msgs.forEach(m => {
      const row = document.createElement('div');
      row.className = 'chat-msg' + (m.mine ? ' mine' : '') + (m.sys ? ' sys' : '');
      if (!m.sys) {
        const who = document.createElement('span');
        who.className = 'chat-who';
        who.textContent = m.name + (m.mine ? ' · 나' : '');
        row.appendChild(who);
      }
      const body = document.createElement('span');
      body.className = 'chat-text';
      body.textContent = m.text;
      row.appendChild(body);
      frag.appendChild(row);
    });
    list.appendChild(frag);
    list.scrollTop = list.scrollHeight;
  }

  function renderChatBadge() {
    const b = $('#chatBadge');
    if (!b) return;
    if (S.chat.unread > 0) {
      b.textContent = S.chat.unread > 9 ? '9+' : String(S.chat.unread);
      b.classList.remove('hidden');
    } else b.classList.add('hidden');
  }

  function renderQuickPhrases() {
    const row = $('#chatQuick');
    if (!row) return;
    row.innerHTML = '';
    QUICK_PHRASES.forEach(text => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.onclick = () => { chatSendText(text); };
      row.appendChild(b);
    });
  }

  function chatOpen(open) {
    S.chat.open = !!open;
    const panel = $('#chatPanel');
    if (!panel) return;
    panel.classList.toggle('hidden', !open);
    const btn = $('#btnChat');
    if (btn) btn.setAttribute('aria-expanded', String(!!open));
    if (open) {
      S.chat.unread = 0;
      renderChatBadge();
      if (!S.chat.msgs.length) chatAdd({ sys: true, text: '💬 테이블에 인사 한마디 남겨보세요!' });
      renderChat();
      beep('click');
    } else {
      const i = $('#chatInput');
      if (i) i.blur();
    }
  }

  function hostChatBroadcast(msg, fromId) {
    if (!S.game) return;
    S.game.players.forEach(p => {
      if (p.id === fromId || p.isBot) return;
      if (Net.conns.has(p.id)) Net.sendTo(p.id, { t: 'chat', msg });
    });
  }

  /** 방장: 친구가 보낸 채팅 검수 후 전체에 중계 */
  function hostChatReceive(raw, fromId) {
    const clean = safeIncoming(raw);
    if (!clean || clean.sys) return;
    const p = fromId && S.game ? S.game.byId(fromId) : null;
    const msg = { name: p ? p.name : clean.name, seat: p ? p.seat : clean.seat, text: clean.text };
    chatAdd(msg);
    hostChatBroadcast(msg, fromId);
  }

  function hostSystemChat(text) {
    if (chatAdd({ sys: true, text })) {
      if (S.game) S.game.players.forEach(p => {
        if (!p.isBot && p.id !== S.myId && Net.conns.has(p.id)) Net.sendTo(p.id, { t: 'chat', msg: { sys: true, text } });
      });
    }
  }

  function botSay(kind, id) {
    if (!S.game || (S.role !== 'host' && S.role !== 'solo')) return;
    const now = Date.now();
    if (now - S.lastBotChatAt < 5200) return;
    const bots = S.game.players.filter(p => p.isBot);
    if (!bots.length) return;
    const p = (id && bots.find(b => b.id === id)) || bots[Math.floor(Math.random() * bots.length)];
    const lines = BOT_LINES[kind] || BOT_LINES.idle;
    const text = lines[Math.floor(Math.random() * lines.length)];
    S.lastBotChatAt = now;
    const msg = { name: p.name, seat: p.seat, text };
    chatAdd(Object.assign({}, msg, { mine: false }));
    hostChatBroadcast(msg, p.id);
  }

  function chatSendText(raw) {
    const clean = safeIncoming({ text: raw });
    if (!clean || !S.view) return false;
    const meP = S.view.players.find(p => p.id === S.myId);
    const name = (meP && meP.name) || S.nick || '나';
    const seat = (S.view.me && S.view.me.seat) || 0;
    const msg = { name, seat, text: clean.text };
    chatAdd(Object.assign({}, msg, { mine: true }));
    beep('pop');
    if (S.role === 'guest') Net.sendGuest({ t: 'chat', msg });
    else if (S.role === 'host' || S.role === 'solo') hostChatBroadcast(msg, S.myId);
    return true;
  }

  /* ================= 화면 ================= */
  function showScreen(name) {
    S.screen = name;
    $$('.screen').forEach(el => el.classList.toggle('active', el.id === 'screen' + name[0].toUpperCase() + name.slice(1)));
    window.scrollTo(0, 0);
    if (name === 'table') startTick(); else stopTick();
  }

  function toast(text, ms) {
    const el = $('#toast');
    el.textContent = text;
    el.classList.remove('hidden');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.add('hidden'), ms || 2600);
  }

  /* ================= 홈 ================= */
  function renderAvatarGrid() {
    const grid = $('#avatarGrid');
    grid.innerHTML = AVATARS.map(id =>
      `<button class="avatar-choice${id === S.avatar ? ' on' : ''}" data-avatar="${id}" aria-label="${AVATAR_NAME[id]}">
         ${avatarSVG(id)}<span>${AVATAR_NAME[id]}</span>
       </button>`).join('');
  }

  function savePrefs() {
    try {
      localStorage.setItem('mh_nick', S.nick);
      localStorage.setItem('mh_avatar', S.avatar);
      localStorage.setItem('mh_sound', S.sound ? '1' : '0');
    } catch (e) {}
  }

  /* ================= 방 만들기 / 입장 ================= */
  function makeGame(roomCode, withNet) {
    const game = new Holdem.Game(
      { startChips: S.startChips, breakEnabled: S.breakOn, roomCode },
      { onUpdate: () => scheduleBroadcast() }
    );
    game.myId = 'host';
    game.addPlayer({ id: 'host', name: S.nick || '짜누님', avatar: S.avatar, isHost: true, seat: 0, connected: true });
    S.game = game;
    S.myId = 'host';
    S.code = roomCode;
    return game;
  }

  async function createRoom() {
    S.role = 'host';
    let code = makeRoomCode();
    makeGame(code, true);
    renderLobby();
    showScreen('lobby');
    setConnStatus('🟡 초대 연결 준비 중…');
    let res = { ok: false, reason: 'unavailable' };
    for (let attempt = 0; attempt < 3; attempt++) {
      res = await Net.host(code, { onData: onHostData, onClose: onHostClose, onError: () => {} });
      if (res.ok) break;
      if (res.reason !== 'unavailable-id' && res.reason !== 'error') break;
      try { Net.close(); } catch (e) {}
      code = makeRoomCode();
      S.code = code;
      if (S.game) S.game.roomCode = code;
      renderLobby();
      await new Promise(r => setTimeout(r, 400));
    }
    if (res.ok) setConnStatus('🟢 초대 준비 완료 · 친구는 링크만 누르면 들어와요');
    else setConnStatus('⚠️ 초대 연결 서버에 붙지 못했어요. 봇과는 그대로 즐길 수 있어요.');
  }

  function setConnStatus(text) {
    const el = $('#connStatus');
    if (el) el.textContent = text;
  }

  async function startSolo() {
    S.role = 'solo';
    makeGame('SOLO', false);
    for (let i = 0; i < 3; i++) addBot();
    renderLobby();
    showScreen('lobby');
    setTimeout(() => { startGame(); }, 150);
  }

  async function joinRoom(code) {
    code = (code || '').toUpperCase().trim();
    if (!/^[A-Z0-9]{4,6}$/.test(code)) { toast('방 코드 5자리를 확인해 주세요'); return; }
    S.role = 'guest';
    S.code = code;
    showScreen('lobby');
    renderLobby();
    setConnStatus('🟡 방에 연결하는 중…');
    let pid;
    try { pid = sessionStorage.getItem('mh_pid_' + code); } catch (e) {}
    if (!pid) { pid = 'g' + Math.random().toString(36).slice(2, 9); try { sessionStorage.setItem('mh_pid_' + code, pid); } catch (e) {} }
    S.myId = pid;
    S.guestPid = pid;

    const res = await Net.connect(code, { onData: onGuestData, onClose: onGuestClose, onError: () => {} });
    if (!res.ok) {
      const msg = res.reason === 'peer-unavailable' ? '그 방 코드를 찾지 못했어요. 방장이 방을 열어두었는지 확인해 주세요.'
        : res.reason === 'unavailable' ? '초대 연결을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.'
          : '방에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.';
      setConnStatus('⚠️ ' + msg);
      toast(msg, 4000);
      return;
    }
    Net.sendGuest({ t: 'join', pid, name: S.nick || '친구', avatar: S.avatar });
    setConnStatus('🟢 연결됨 · 방장이 시작하기를 기다리는 중');
  }

  /* ================= 방장 네트워크 ================= */
  function onHostData(conn, data) {
    if (!data || !S.game) return;
    if (data.t === 'join') {
      const pid = String(data.pid || '').slice(0, 24) || ('g' + Math.random().toString(36).slice(2, 9));
      const name = String(data.name || '친구').slice(0, 10).trim() || '친구';
      const avatar = AVATARS.includes(data.avatar) ? data.avatar : 'bear';
      const existing = S.game.byId(pid);
      if (existing) {
        existing.connected = true; existing.name = name; existing.avatar = avatar;
        Net.bind(pid, conn);
        conn.send({ t: 'joined', id: pid, code: S.code });
        broadcast();
        return;
      }
      const res = S.game.addPlayer({ id: pid, name, avatar, connected: true });
      if (!res.ok) { conn.send({ t: 'rejected', msg: res.msg }); return; }
      Net.bind(pid, conn);
      conn.send({ t: 'joined', id: pid, code: S.code });
      S.game.pushLog(`${name} 님이 들어왔어요`);
      hostSystemChat(`${name} 님이 들어왔어요 👋`);
      broadcast();
      renderLobby();
    } else if (data.t === 'act') {
      const pid = Net.playerIdOf(conn);
      if (pid && S.game.act(pid, data.action, data.amount)) broadcast();
    } else if (data.t === 'emote') {
      const pid = Net.playerIdOf(conn);
      const p = S.game.byId(pid);
      if (!p) return;
      showEmote(p.seat, data.emoji);
      S.game.players.forEach(x => { if (!x.isBot && x.id !== S.myId) Net.sendTo(x.id, { t: 'emote', seat: p.seat, emoji: data.emoji }); });
    } else if (data.t === 'chat') {
      const pid = Net.playerIdOf(conn);
      hostChatReceive(data.msg, pid);
    } else if (data.t === 'rebuy') {
      const pid = Net.playerIdOf(conn);
      const r = S.game.rebuy(pid);
      if (!r.ok) conn.send({ t: 'toast', text: r.msg });
      broadcast();
    }
  }

  function onHostClose(conn) {
    const pid = Net.playerIdOf(conn);
    if (!pid || !S.game) return;
    const p = S.game.byId(pid);
    if (!p) return;
    p.connected = false;
    S.game.pushLog(`${p.name} 님 연결이 끊겼어요`);
    broadcast();
  }

  /* ================= 게스트 네트워크 ================= */
  function onGuestData(conn, data) {
    if (!data) return;
    if (data.t === 'joined') {
      S.myId = data.id;
      if (data.code) S.code = data.code;
    } else if (data.t === 'view') {
      applyView(data);
    } else if (data.t === 'emote') {
      showEmote(data.seat, data.emoji);
    } else if (data.t === 'chat') {
      chatAdd(Object.assign({}, data.msg, { mine: false }));
    } else if (data.t === 'rejected') {
      toast(data.msg || '입장할 수 없어요', 3500);
      leaveRoom();
    } else if (data.t === 'toast') {
      toast(data.text);
    }
  }

  function onGuestClose() {
    if (S.role !== 'guest') return;
    setConnStatus('⚠️ 방장과의 연결이 끊겼어요');
    toast('방장과의 연결이 끊겼어요. 새로고침해 다시 들어와 주세요.', 4500);
  }

  /* ================= 상태 방송 ================= */
  function scheduleBroadcast() {
    if (S.pushTimer) return;
    S.pushTimer = setTimeout(() => { S.pushTimer = null; broadcast(); }, 70);
  }

  function broadcast() {
    if (!S.game) return;
    if (S.role === 'host') {
      S.game.players.forEach(p => {
        if (p.id === S.myId || p.isBot) return;
        if (Net.conns.has(p.id)) Net.sendTo(p.id, S.game.buildView(p.id));
      });
    }
    applyView(S.game.buildView(S.myId));
  }

  function applyView(view) {
    const first = !S.view;
    S.view = view;
    S.viewAt = performance.now();
    if (view.roomCode && !S.code) S.code = view.roomCode;
    handleActionEvent(view);

    const playing = view.phase !== 'idle';
    if (S.screen === 'lobby') {
      renderLobby();
      if (playing) showScreen('table');
    }
    if (S.screen === 'table') renderTable(view);

    if (view.result && view.result.ended) showEnd(view.result);
    else if (view.result && view.result.winners && view.result.winners.length && view.phase === 'showdown') {
      const key = view.handNo + ':' + view.result.pot + ':' + view.result.winners[0].id;
      const rt = $('#resultToast');
      if (rt) {
        const ws = view.result.winners;
        const head = ws.length > 1
          ? `${ws.map(w => w.name).join(' · ')} +${fmt(ws[0].amount)}씩`
          : `${ws[0].name} +${fmt(ws[0].amount)}`;
        rt.textContent = `🏆 ${head}${ws[0].handName ? ' · ' + ws[0].handName : ''}`;
        rt.classList.remove('hidden');
      }
      if (key !== S.lastResultKey) {
        S.lastResultKey = key;
        beep('win');
        const winP = view.players.find(p => p.id === view.result.winners[0].id);
        if (winP && winP.isBot && (S.role === 'host' || S.role === 'solo') && Math.random() < 0.45) {
          setTimeout(() => botSay('win', winP.id), 900 + Math.random() * 700);
        }
      }
    } else {
      const rt = $('#resultToast');
      if (rt) rt.classList.add('hidden');
    }
  }

  /* ================= 대기방 ================= */
  function renderLobby() {
    const view = S.view;
    const isHost = S.role === 'host' || S.role === 'solo';
    const players = view ? view.players : (S.game ? S.game.players.map(p => ({ id: p.id, name: p.name, avatar: p.avatar, isHost: p.isHost, isBot: p.isBot, seat: p.seat, entries: p.entries })) : []);
    const link = inviteLink();

    $('#lobbyTitle').textContent = S.role === 'guest' ? '친구 방' : '대기방';
    $('#inviteLinkText').textContent = link;
    $('#roomCodeText').textContent = S.code || '-----';
    $('#lobbyCount').textContent = players.length + '/6';

    $('#lobbyPlayers').innerHTML = players.map(p => `
      <li class="lobby-player">
        <div class="lp-avatar">${avatarSVG(p.avatar)}</div>
        <div class="lp-info">
          <strong>${esc(p.name)}</strong>
          <span>${p.isHost ? '방장' : p.isBot ? '귀여운 봇' : '친구'}${p.entries > 1 ? ' · 리바이 ' + (p.entries - 1) : ''}${p.id === S.myId ? ' · 나' : ''}</span>
        </div>
        <span class="lp-badge">${p.isBot ? '🤖' : p.isHost ? '👑' : '🙂'}</span>
      </li>`).join('') || '<li class="lp-empty">아직 아무도 없어요</li>';

    const canStart = isHost && players.length >= 2;
    const startBtn = $('#btnStart');
    startBtn.disabled = !canStart;
    startBtn.style.display = isHost ? '' : 'none';
    startBtn.textContent = players.length < 2 ? '친구를 기다리는 중… (2명 필요)' : '게임 시작 🎲';
    $('#btnAddBot').style.display = isHost ? '' : 'none';
    $('#lobbyHint').textContent = isHost
      ? '봇을 추가하면 친구를 기다리지 않고 바로 시작할 수 있어요.'
      : '방장이 게임을 시작하면 자동으로 테이블로 들어가요.';
    $('#segChips').classList.toggle('disabled', !isHost);
    $('#toggleBreak').disabled = !isHost;
    if (view) {
      if (view.startChips) S.startChips = view.startChips;
      $$('#segChips button').forEach(b => b.classList.toggle('on', Number(b.dataset.v) === S.startChips));
      const tb = $('#toggleBreak');
      if (typeof view.breakOn === 'boolean') { S.breakOn = view.breakOn; tb.classList.toggle('on', view.breakOn); tb.setAttribute('aria-checked', String(view.breakOn)); }
    }

    if (S.role === 'guest' && !view) setConnStatus('🟡 방 정보를 받는 중…');
  }

  function inviteLink() {
    const base = location.origin && location.origin !== 'null'
      ? location.origin + location.pathname
      : location.href.split('?')[0].split('#')[0];
    return base + '?room=' + (S.code || '-----');
  }

  function copyLink() {
    const text = inviteLink();
    const done = () => toast('초대 링크를 복사했어요! 카톡에 붙여넣기 하세요 💌');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else fallbackCopy(text, done);
  }
  function fallbackCopy(text, cb) {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); cb(); } catch (e) { toast('링크: ' + text, 6000); }
    document.body.removeChild(ta);
  }

  function addBot() {
    if (!S.game) return;
    if (S.game.players.length >= 6) { toast('자리가 다 찼어요 (최대 6명)'); return; }
    const used = new Set(S.game.players.map(p => p.avatar));
    const profile = Bots.BOT_PROFILES.find(b => !used.has(b.avatar)) || Bots.BOT_PROFILES[Math.floor(Math.random() * Bots.BOT_PROFILES.length)];
    const exists = S.game.players.some(p => p.name === profile.name);
    const p = S.game.addPlayer({
      id: 'bot_' + Math.random().toString(36).slice(2, 8),
      name: exists ? profile.name + Math.floor(Math.random() * 9 + 1) : profile.name,
      avatar: profile.avatar, isBot: true, chips: S.game.cfg.startChips, connected: true
    });
    if (p.ok) p.player.botStyle = Object.assign({}, profile.style);
    renderLobby();
  }

  function startGame() {
    if (!S.game) return;
    if (S.game.players.length < 2) { toast('2명 이상이어야 시작할 수 있어요'); return; }
    Voice.unlock();
    S.lastActionSeq = null;
    S.lastResultKey = '';
    showScreen('table');
    renderTable(S.game.buildView(S.myId));
    S.game.start();
  }

  function leaveRoom() {
    try { if (S.game) S.game.destroy(); } catch (e) {}
    try { Net.close(); } catch (e) {}
    S.game = null; S.view = null; S.role = null; S.code = ''; S.myId = '';
    S.endShown = false;
    S.lastActionSeq = null;
    S.lastResultKey = '';
    S.chat = { open: false, unread: 0, msgs: [], seq: 0 };
    chatOpen(false);
    renderChatBadge();
    renderChat();
    showScreen('home');
    renderAvatarGrid();
  }

  /* ================= 테이블 렌더 ================= */
  function seatHTML(p) {
    return `
      <div class="seat-cards"></div>
      <div class="avatar-wrap">
        <div class="avatar">${avatarSVG(p.avatar)}</div>
        <span class="ring" aria-hidden="true"></span>
        <span class="turn-num" aria-hidden="true"></span>
        <span class="crown">👑</span>
        <span class="dealer">D</span>
      </div>
      <div class="plate">
        <span class="pname"></span>
        <span class="pchips"></span>
      </div>
      <div class="bet"><i class="chip-dot"></i><span></span></div>
      <div class="bubble"></div>
      <div class="allin-badge">ALL-IN</div>
      <div class="emote-pop"></div>
      <div class="chat-pop" aria-hidden="true"><span class="chat-txt"></span></div>
      <div class="reveal-box down"><div class="hand-pill"></div><div class="rcards"></div></div>`;
  }

  function renderTable(view) {
    const me = view.me || { seat: 0, cards: [] };
    const mySeat = me.seat;
    const ordered = view.players.slice().sort((a, b) =>
      ((a.seat - mySeat + 6) % 6) - ((b.seat - mySeat + 6) % 6));
    const posList = POSITIONS[ordered.length] || POSITIONS[6];
    const layer = $('#seatLayer');
    const sd = view.phase === 'showdown' && !!(view.result && view.result.showdown);
    layer.className = 'seat-layer n' + ordered.length + (sd ? ' sd' : '');
    const anyOpen = ordered.some(p => p.id !== S.myId && !p.folded && p.cards && p.cards.length >= 2);
    const feltEl = layer.parentElement;
    if (feltEl) feltEl.classList.toggle('sd', sd || anyOpen);

    // 상단 정보
    const b = view.blinds;
    $('#lvText').textContent = 'Lv.' + view.level;
    $('#blindsText').textContent = `${fmt(b.sb)} / ${fmt(b.bb)}`;
    $('#tableMeta').textContent = `블라인드 ${fmt(b.sb)} / ${fmt(b.bb)} · 앤티 ${fmt(b.ante)}`;
    $('#potAmount').textContent = fmt(view.pot);

    // 좌석
    const keep = new Set();
    ordered.forEach((p, i) => {
      keep.add(p.id);
      let el = layer.querySelector(`.seat[data-id="${CSS.escape(p.id)}"]`);
      if (!el) {
        el = document.createElement('div');
        el.dataset.id = p.id;
        el.innerHTML = seatHTML(p);
        layer.appendChild(el);
      }
      const cls = ['seat', 'pos-' + posList[i]];
      const pos = posList[i];
      const isWin = sd && view.result && view.result.winners && view.result.winners.some(w => w.id === p.id);
      // 상대 카드가 공개된 좌석(쇼다운·올인 런아웃): 크게 펼쳐 보여줌
      const open = p.id !== S.myId && !p.folded && p.cards && p.cards.length >= 2;
      if (p.id === view.actorId) cls.push('active');
      if (p.folded && p.inHand) cls.push('folded');
      if (p.allIn) cls.push('allin');
      if (isWin) cls.push('winner');
      if (open) cls.push('reveal');
      if (p.chips <= 0) cls.push('away');
      if (p.id === S.myId) cls.push('is-me');
      if (!p.connected) cls.push('offline');
      el.className = cls.join(' ');

      el.querySelector('.pname').textContent = p.name;
      el.querySelector('.pchips').textContent = fmt(p.chips);
      const betEl = el.querySelector('.bet');
      betEl.querySelector('span').textContent = p.bet > 0 ? fmt(p.bet) : '';
      betEl.classList.toggle('show', p.bet > 0);
      const bubble = el.querySelector('.bubble');
      bubble.textContent = p.lastAction && p.lastAction !== 'SB' && p.lastAction !== 'BB' ? p.lastAction : '';
      bubble.classList.toggle('show', !!bubble.textContent);
      el.querySelector('.dealer').classList.toggle('show', view.buttonId === p.id);
      el.querySelector('.allin-badge').classList.toggle('show', !!p.allIn);
      el.querySelector('.avatar-wrap').classList.toggle('away-face', p.chips <= 0);

      // 카드 (내 좌석은 아래 큰 카드로 보여줌)
      const cardBox = el.querySelector('.seat-cards');
      const rbox = el.querySelector('.reveal-box');
      // 위쪽 좌석은 카드가 화면/중앙을 덮지 않도록 좌석 바깥(위)으로 펼침
      const boxDir = (pos === 'tl' || pos === 'tr') ? 'up' : 'down';
      if (rbox.dataset.dir !== boxDir) { rbox.dataset.dir = boxDir; rbox.className = 'reveal-box ' + boxDir; }
      if (p.id === S.myId) { cardBox.innerHTML = ''; }
      else if (open) {
        cardBox.innerHTML = '';
        const hn = p.handName || handNameOf(p.cards, view.community);
        const sig = p.cards.map(c => c.r + c.s).join(',') + '|' + hn + '|' + (isWin ? 1 : 0);
        if (rbox.dataset.sig !== sig) {
          rbox.dataset.sig = sig;
          rbox.querySelector('.rcards').innerHTML = p.cards.slice(0, 2).map(c => cardHTML(c, 'rx')).join('');
          const pill = rbox.querySelector('.hand-pill');
          pill.textContent = hn || '';
          pill.classList.toggle('long', hn.length >= 7);
          pill.classList.toggle('hidden', !hn);
        }
      } else {
        if (rbox.dataset.sig) { rbox.dataset.sig = ''; rbox.querySelector('.rcards').innerHTML = ''; }
        if (p.cards && p.cards.length) {
          cardBox.innerHTML = p.cards.map(c => c ? cardHTML(c, 'mini') : '<div class="card back mini"></div>').join('');
        } else if (p.inHand && !p.folded) {
          cardBox.innerHTML = '<div class="card back mini"></div><div class="card back mini"></div>';
        } else {
          cardBox.innerHTML = '';
        }
      }
      // 좌석 타이머 링은 updateTimers()가 매 틱 갱신합니다.
    });
    Array.from(layer.children).forEach(el => { if (!keep.has(el.dataset.id)) el.remove(); });

    // 커뮤니티
    const comm = $('#communityRow');
    if (view.community.length !== S.lastCommunity) {
      comm.innerHTML = '';
      for (let i = 0; i < 5; i++) {
        const c = view.community[i];
        const d = document.createElement('div');
        d.className = c ? 'card comm' : 'card comm empty';
        if (c) d.innerHTML = cardInner(c);
        else d.innerHTML = '<span class="slot-dot">·</span>';
        comm.appendChild(d);
      }
      S.lastCommunity = view.community.length;
      if (view.community.length) beep('card');
    }

    // 내 카드
    const myCards = (view.me && view.me.cards) || [];
    const sig = myCards.map(c => c.r + c.s).join(',') + '|' + view.handNo;
    if (sig !== S.lastMyCards) {
      const box = $('#myCards');
      box.innerHTML = myCards.length
        ? myCards.map(c => `<div class="card big ${c.s === 'h' || c.s === 'd' ? 'red' : 'dark'}">${cardInner(c)}</div>`).join('')
        : '<div class="card big empty"></div><div class="card big empty"></div>';
      S.lastMyCards = sig;
    }

    // 족보 힌트
    const hint = hintFor(view);
    $('#myHintText').textContent = hint.text;
    $('.hint-label').textContent = hint.label;

    // 브레이크
    const banner = $('#breakBanner');
    const breaking = view.breakLeft > 0;
    banner.classList.toggle('hidden', !breaking);

    renderActions(view);
    updateTimers();
  }

  function cardInner(c) {
    const red = c.s === 'h' || c.s === 'd';
    return `<span class="corner"><b>${Cards.rankChar(c.r)}</b><i class="${red ? 'red' : 'dark'}">${Cards.SUIT_CHAR[c.s]}</i></span>
            <span class="pip ${red ? 'red' : 'dark'}">${Cards.SUIT_CHAR[c.s]}</span>`;
  }
  function cardHTML(c, cls) {
    const red = c.s === 'h' || c.s === 'd';
    return `<div class="card ${cls || ''} ${red ? 'red' : 'dark'}">${cardInner(c)}</div>`;
  }

  // 공개된 홀카드 + 현재 보드의 족보명 (런아웃 중에는 보드가 늘 때마다 갱신)
  function handNameOf(cards, board) {
    if (!cards || cards.length < 2 || !board || board.length < 3) return '';
    const ev = Cards.evaluate(cards.slice(0, 2).concat(board));
    return ev ? ev.name : '';
  }

  function hintFor(view) {
    const me = view.me;
    if (!me || !me.cards || me.cards.length < 2) return { label: '족보 힌트', text: '카드를 기다리는 중…' };
    const board = view.community || [];
    if (board.length === 0) {
      const label = Cards.preflopLabel(me.cards);
      const chen = Cards.chenScore(me.cards);
      const grade = chen >= 13 ? '아주 강함' : chen >= 9 ? '강함' : chen >= 6 ? '보통' : chen >= 3 ? '약함' : '아주 약함';
      return { label: '프리플랍', text: `${label} · ${grade}` };
    }
    const ev = Cards.evaluate(me.cards.concat(board));
    if (!ev) return { label: '족보 힌트', text: '계산 중…' };
    const short = Cards.handShort(ev);
    const draw = Cards.drawNote(me.cards, board);
    return { label: ev.name, text: short + (draw ? ` · ${draw}` : '') };
  }

  function renderActions(view) {
    const me = view.me;
    const meP = me ? view.players.find(p => p.id === me.id) : null;
    const actor = view.players.find(p => p.id === view.actorId);
    const turnLine = $('#turnLine');
    const btnFold = $('#btnFold'), btnCall = $('#btnCall'), btnRaise = $('#btnRaise');
    const row = $('#actionRow');

    if (!me) { row.classList.add('hidden'); turnLine.textContent = '관전 중'; return; }
    row.classList.remove('hidden');

    if (me.busted && view.phase !== 'idle') {
      turnLine.textContent = '칩을 다 잃었어요';
      row.innerHTML = me.canRebuy
        ? `<button class="btn act rebuy" id="btnRebuy">다시 참가하기 · 리바이 ${Math.min(me.entries - 1, 10)}/10</button>`
        : `<button class="btn act" disabled>리바이할 수 없어요</button>`;
      const rb = $('#btnRebuy');
      if (rb) rb.onclick = () => requestRebuy();
      return;
    }
    if (!row.querySelector('#btnCall')) {
      row.innerHTML = `<button class="btn act fold" id="btnFold">폴드</button>
        <button class="btn act call" id="btnCall">체크</button>
        <button class="btn act raise" id="btnRaise">레이즈</button>`;
      bindActionButtons();
    }

    const f = $('#btnFold'), c = $('#btnCall'), r = $('#btnRaise');
    if (me.isTurn) {
      const L = me.legal;
      f.disabled = false; c.disabled = false;
      f.textContent = '폴드';
      if (L.check) c.textContent = '체크';
      else if (L.callAmount >= (meP ? meP.chips : 0)) c.textContent = '올인 콜';
      else c.textContent = '콜 ' + fmt(L.callAmount);
      r.textContent = view.currentBet === 0 ? '벳' : '레이즈';
      r.disabled = !L.raise;
      turnLine.innerHTML = `<span class="my-turn">내 차례!</span> <span id="turnCount">${Math.round((view.turnMs || 20000) / 1000)}</span>초`;
    } else {
      f.disabled = true; c.disabled = true; r.disabled = true;
      f.textContent = '폴드';
      c.textContent = '체크';
      r.textContent = view.currentBet === 0 ? '벳' : '레이즈';
      if (view.phase === 'showdown') turnLine.textContent = '쇼다운!';
      else if (view.phase === 'handover' || view.phase === 'idle') turnLine.textContent = '다음 핸드 준비 중…';
      else if (view.phase === 'ended') turnLine.textContent = '게임 종료';
      else if (actor) turnLine.textContent = `${actor.name} 님 차례`;
      else turnLine.textContent = '차례를 기다리는 중…';
    }
  }

  function bindActionButtons() {
    $('#btnFold').onclick = () => doAction('fold');
    $('#btnCall').onclick = () => doAction(meLegal().check ? 'check' : 'call');
    $('#btnRaise').onclick = () => openRaise();
  }

  function meLegal() {
    return (S.view && S.view.me && S.view.me.legal) || { check: false, call: false, raise: false, minRaiseTo: 0, maxRaiseTo: 0, callAmount: 0 };
  }

  function doAction(action, amount) {
    if (!S.view || !S.view.me) return;
    if (action === 'fold') beep('fold'); else beep('click');
    if (S.role === 'guest') Net.sendGuest({ t: 'act', action, amount });
    else if (S.game) { S.game.act(S.myId, action, amount); }
    closeRaise();
  }

  function requestRebuy() {
    if (S.role === 'guest') Net.sendGuest({ t: 'rebuy' });
    else if (S.game) { const r = S.game.rebuy(S.myId); if (!r.ok) toast(r.msg); }
    beep('chip');
  }

  /* ---------- 레이즈 시트 ---------- */
  function openRaise() {
    const v = S.view; if (!v || !v.me) return;
    const L = v.me.legal;
    if (!L.raise) return;
    const min = L.minRaiseTo, max = L.maxRaiseTo;
    const step = Math.max(1, v.blinds.bb);
    S.raiseTarget = clamp(min, min, max);
    const slider = $('#raiseSlider');
    slider.min = String(min); slider.max = String(max); slider.step = String(step);
    slider.value = String(S.raiseTarget);
    updateRaiseLabel();
    $('#raiseSheet').classList.remove('hidden');
    $('#sheetBackdrop').classList.remove('hidden');
    $('#raiseSheet').classList.add('up');
  }
  function closeRaise() {
    $('#raiseSheet').classList.add('hidden');
    $('#sheetBackdrop').classList.add('hidden');
  }
  function updateRaiseLabel() {
    const v = S.view; if (!v || !v.me) return;
    const L = v.me.legal;
    S.raiseTarget = clamp(Math.round(Number($('#raiseSlider').value)), L.minRaiseTo, L.maxRaiseTo);
    $('#raiseValue').textContent = fmt(S.raiseTarget);
    const pot = v.pot || 0;
    $('#raiseRangeLabel').textContent = S.raiseTarget >= L.maxRaiseTo ? '올인' : `팟의 ${pot ? Math.round((S.raiseTarget) / pot * 100) : 0}%`;
  }
  function quickRaise(q) {
    const v = S.view; if (!v || !v.me) return;
    const L = v.me.legal;
    const bb = v.blinds.bb;
    const pot = v.pot || 0;
    let target = L.minRaiseTo;
    if (q === 'min') target = L.minRaiseTo;
    else if (q === 'half') target = v.currentBet + Math.max(bb, Math.round(pot * 0.5 / bb) * bb);
    else if (q === 'pot') target = v.currentBet + Math.max(bb, Math.round(pot / bb) * bb);
    else if (q === 'allin') target = L.maxRaiseTo;
    $('#raiseSlider').value = String(clamp(target, L.minRaiseTo, L.maxRaiseTo));
    updateRaiseLabel();
  }

  /* ================= 타이머 ================= */
  function elapsed() { return Math.max(0, performance.now() - S.viewAt); }

  function startTick() {
    stopTick();
    S.tickTimer = setInterval(updateTimers, 220);
  }
  function stopTick() { if (S.tickTimer) clearInterval(S.tickTimer); S.tickTimer = null; }

  function mmss(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }

  function updateTimers() {
    const v = S.view; if (!v) return;
    const e = elapsed();
    const levelRem = Math.max(0, v.levelEndsIn - e);
    $('#levelTimer').textContent = '⏱ ' + mmss(levelRem);
    $('#levelTimer').classList.toggle('soon', levelRem < 60000);

    if (v.breakLeft > 0) {
      $('#breakRemain').textContent = mmss(v.breakLeft - e);
      $('#breakBanner').classList.remove('hidden');
    } else {
      $('#breakBanner').classList.add('hidden');
    }

    /* ---- 20초 턴 타이머 (하단 진행 바 + 숫자 / 좌석 배지) ---- */
    const total = v.turnMs || 20000;
    const left = v.actorId ? Math.max(0, (v.turnLeft || 0) - e) : 0;
    const sec = Math.ceil(left / 1000);
    const warn = !!v.actorId && left <= 5000;

    const meter = $('#turnMeter'), fill = $('#turnMeterFill'), num = $('#turnMeterNum');
    if (meter && fill && num) {
      const show = !!v.actorId && left > 0;
      meter.classList.toggle('hidden', !show);
      if (show) {
        fill.style.width = clamp(left / total * 100, 0, 100) + '%';
        num.textContent = sec + 's';
        meter.classList.toggle('mine', !!(v.me && v.me.isTurn));
        meter.classList.toggle('warn', warn);
      }
    }

    const tc = $('#turnCount');
    if (tc && v.me && v.me.isTurn) tc.textContent = String(sec);

    $$('.seat').forEach(el => {
      const ring = el.querySelector('.ring');
      const numEl = el.querySelector('.turn-num');
      const active = !!v.actorId && el.dataset.id === v.actorId && left > 0;
      el.classList.toggle('warn', active && warn);
      if (!ring) return;
      if (active) {
        const pct = clamp(left / total * 100, 0, 100);
        ring.style.background = `conic-gradient(${warn ? '#ff7ba3' : 'var(--mint-deep)'} ${pct}%, rgba(255,255,255,.25) 0)`;
        ring.classList.add('run');
      } else ring.classList.remove('run');
      if (numEl) {
        if (active) { numEl.textContent = sec + 's'; numEl.classList.add('show'); }
        else numEl.classList.remove('show');
      }
    });

    if (v.me && v.me.isTurn) {
      const btn = $('#btnCall');
      if (btn && !btn.disabled) {
        const L = v.me.legal;
        if (!L.check) {
          const meP = v.players.find(p => p.id === v.me.id);
          btn.textContent = L.callAmount >= (meP ? meP.chips : 0) ? '올인 콜' : '콜 ' + fmt(L.callAmount);
        }
      }
    }
  }

  /* ================= 이모티콘 ================= */
  function showEmote(seat, emoji) {
    const el = document.querySelector(`.seat[data-id]`);
    const target = Array.from(document.querySelectorAll('.seat')).find(s => {
      const p = S.view && S.view.players.find(x => x.id === s.dataset.id);
      return p && p.seat === seat;
    });
    if (!target) return;
    const pop = target.querySelector('.emote-pop');
    if (!pop) return;
    pop.textContent = emoji;
    pop.classList.remove('go');
    void pop.offsetWidth;
    pop.classList.add('go');
  }

  function openEmoteRow() {
    const row = $('#emoteRow');
    row.innerHTML = EMOJIS.map(e => `<button class="emoji" data-emoji="${e}">${e}</button>`).join('');
    row.classList.toggle('hidden');
    row.querySelectorAll('.emoji').forEach(btn => {
      btn.onclick = () => {
        const emoji = btn.dataset.emoji;
        row.classList.add('hidden');
        let seat = null;
        if (S.view && S.view.me) seat = S.view.me.seat;
        showEmote(seat, emoji);
        if (S.role === 'guest') Net.sendGuest({ t: 'emote', emoji });
        else if (S.game) S.game.players.forEach(p => { if (!p.isBot && p.id !== S.myId) Net.sendTo(p.id, { t: 'emote', seat, emoji }); });
        beep('click');
      };
    });
  }

  /* ================= 결과 / 종료 ================= */
  function showEnd(result) {
    if (S.endShown) return;
    S.endShown = true;
    const w = result.winners && result.winners[0];
    $('#endEmoji').textContent = S.role === 'guest' ? '🎉' : '🏆';
    $('#endTitle').textContent = w ? `${w.name} 우승!` : '게임 종료';
    $('#endText').innerHTML = w ? `최종 칩 <strong>${fmt(w.amount)}</strong>` : '';
    $('#endModal').classList.remove('hidden');
    beep('win');
  }

  /* ================= 초기화 ================= */
  function init() {
    try {
      S.nick = localStorage.getItem('mh_nick') || '';
      S.avatar = localStorage.getItem('mh_avatar') || 'bear';
      S.sound = localStorage.getItem('mh_sound') !== '0';
    } catch (e) {}
    if (!AVATARS.includes(S.avatar)) S.avatar = 'bear';
    Voice.enabled = S.sound;
    syncSoundUI();

    // 첫 터치/키 입력에서 iOS 오디오 잠금 해제
    const unlockAudio = () => { Voice.unlock(); };
    ['pointerdown', 'touchstart', 'keydown'].forEach(t =>
      document.addEventListener(t, unlockAudio, { once: true, passive: true }));

    $('#nickInput').value = S.nick;
    renderAvatarGrid();

    // 홈
    $('#avatarGrid').addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-avatar]');
      if (!btn) return;
      S.avatar = btn.dataset.avatar;
      renderAvatarGrid();
      beep('click');
    });
    $('#nickInput').addEventListener('input', (e) => { S.nick = e.target.value.slice(0, 10); savePrefs(); });

    $('#btnCreate').onclick = () => { savePrefs(); createRoom(); };
    $('#btnSolo').onclick = () => { savePrefs(); startSolo(); };
    $('#btnJoin').onclick = () => {
      savePrefs();
      if (S.inviteCode) { joinRoom(S.inviteCode); return; }
      $('#joinModal').classList.remove('hidden');
      $('#joinCode').value = '';
      $('#joinCode').focus();
    };
    $('#joinClose').onclick = () => $('#joinModal').classList.add('hidden');
    $('#joinGo').onclick = () => { const c = $('#joinCode').value.trim().toUpperCase(); if (c) { $('#joinModal').classList.add('hidden'); joinRoom(c); } };
    $('#joinCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#joinGo').click(); });

    // URL 초대
    const params = new URLSearchParams(location.search);
    const invite = (params.get('room') || '').toUpperCase();
    if (invite && /^[A-Z0-9]{4,6}$/.test(invite)) {
      S.inviteCode = invite;
      $('#inviteNotice').classList.remove('hidden');
      $('#inviteCodeLabel').textContent = invite;
      $('#btnJoin').classList.add('btn-primary');
      $('#btnJoin').classList.remove('btn-soft');
      $('#btnJoin').textContent = '초대받은 방 입장 🎉';
      $('#btnCreate').classList.remove('btn-primary');
      $('#btnCreate').classList.add('btn-soft');
    }

    // 대기방
    $('#lobbyBack').onclick = () => leaveRoom();
    $('#lobbyRules').onclick = openRules;
    $('#btnCopyLink').onclick = copyLink;
    $('#btnAddBot').onclick = addBot;
    $('#btnStart').onclick = startGame;
    $('#segChips').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (S.role === 'guest') return;
      S.startChips = Number(b.dataset.v);
      $$('#segChips button').forEach(x => x.classList.toggle('on', x === b));
      if (S.game) {
        S.game.cfg.startChips = S.startChips;
        S.game.players.forEach(p => { if (!S.game.running) { p.chips = S.startChips; } });
        scheduleBroadcast();
      }
      beep('click');
    });
    $('#toggleBreak').onclick = () => {
      if (S.role === 'guest') return;
      S.breakOn = !S.breakOn;
      const t = $('#toggleBreak');
      t.classList.toggle('on', S.breakOn);
      t.setAttribute('aria-checked', String(S.breakOn));
      if (S.game) { S.game.breakEnabled = S.breakOn; S.game.nextBreakAt = S.breakOn ? S.game.nextBreakAt : Infinity; }
      scheduleBroadcast();
    };

    // 테이블
    $('#btnMenu').onclick = () => $('#menuModal').classList.remove('hidden');
    $('#menuClose').onclick = () => $('#menuModal').classList.add('hidden');
    $('#menuRules').onclick = () => { $('#menuModal').classList.add('hidden'); openRules(); };
    $('#menuSound').onclick = () => { toggleSound(); };
    $('#menuCopy').onclick = () => { $('#menuModal').classList.add('hidden'); copyLink(); };
    $('#menuInvite').onclick = async () => {
      const text = `몽글 홀덤 같이 해요! 🃏\n${inviteLink()}`;
      if (navigator.share) { try { await navigator.share({ title: '몽글 홀덤', text, url: inviteLink() }); $('#menuModal').classList.add('hidden'); return; } catch (e) {} }
      copyLink(); $('#menuModal').classList.add('hidden');
    };
    $('#menuLeave').onclick = () => { if (confirm('방에서 나갈까요?')) { $('#menuModal').classList.add('hidden'); leaveRoom(); } };
    $('#btnRules').onclick = openRules;
    $('#rulesClose').onclick = () => $('#rulesModal').classList.add('hidden');
    $('#btnEmote').onclick = openEmoteRow;
    $('#btnSound').onclick = toggleSound;
    $('#btnChat').onclick = () => { Voice.unlock(); chatOpen(!S.chat.open); };
    $('#chatClose').onclick = () => chatOpen(false);
    $('#chatSend').onclick = () => { if (chatSendText($('#chatInput').value)) $('#chatInput').value = ''; };
    $('#chatInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (chatSendText($('#chatInput').value)) $('#chatInput').value = '';
      }
    });
    renderQuickPhrases();
    bindActionButtons();
    $('#raiseClose').onclick = closeRaise;
    $('#sheetBackdrop').onclick = closeRaise;
    $('#raiseSlider').addEventListener('input', updateRaiseLabel);
    $('#raiseConfirm').onclick = () => doAction('raise', S.raiseTarget);
    $$('.quick-row button').forEach(b => b.onclick = () => { quickRaise(b.dataset.q); beep('click'); });
    $('#endAgain').onclick = () => {
      $('#endModal').classList.add('hidden');
      S.endShown = false;
      if ((S.role === 'host' || S.role === 'solo') && S.game) {
        S.game.players.forEach(p => { p.chips = S.game.cfg.startChips; p.entries = 1; p.busted = false; });
        S.game.level = 1; S.game.handNo = 0; S.game.buttonSeat = -1;
        S.game.running = false;
        S.endShown = false;
        S.game.start();
      } else toast('방장이 다시 시작하기를 기다려 주세요');
    };
    $('#endHome').onclick = () => { $('#endModal').classList.add('hidden'); leaveRoom(); };

    // 룰 표 채우기
    renderBlindTable();
    renderRankList();

    // 초대 링크
    if (S.inviteCode) {
      $('#joinCode').value = S.inviteCode;
    }

    // 테스트/디버그용 훅
    window.__CH = {
      S,
      state: () => S.view,
      act: (a, amt) => doAction(a, amt),
      addBot, startGame, createRoom, joinRoom, addBots: (n) => { for (let i = 0; i < n; i++) addBot(); },
      chat: S.chat,
      getChat: () => S.chat,
      chatSend: chatSendText,
      chatOpen,
      chatReceive: (m) => chatAdd(m),
      chatBot: (kind, id) => botSay(kind, id),
      voiceLog: () => Voice.log,
      voiceEnabled: () => S.sound,
      toggleSound,
      startSolo,
      fast: () => { /* 봇 대기 시간 단축 */ }
    };
  }

  function openRules() {
    $('#rulesStartChips').textContent = fmt(S.startChips);
    $('#rulesModal').classList.remove('hidden');
    const cur = S.view ? S.view.level : 1;
    const rowEl = document.querySelector(`#blindTableBody tr[data-lv="${cur}"]`);
    if (rowEl) setTimeout(() => rowEl.scrollIntoView({ block: 'center' }), 60);
  }

  function renderBlindTable() {
    const body = $('#blindTableBody');
    body.innerHTML = Holdem.LADDER.map(b => {
      const special = b.level === 12 ? ' 리바이 마감' : '';
      return `<tr data-lv="${b.level}" class="${b.level === 12 ? 'mark' : ''}">
        <td>${b.level}${special ? ' <span class="tag">리바이 마감</span>' : ''}</td>
        <td>${fmt(b.sb)} / ${fmt(b.bb)}</td>
        <td>${fmt(b.ante)}</td></tr>`;
    }).join('');
  }

  function renderRankList() {
    const items = [
      ['스트레이트 플러시', '같은 무늬 5장 연속 (A K Q J 10 최강)'],
      ['포카드', '같은 숫자 4장'],
      ['풀하우스', '트리플 + 원 페어'],
      ['플러시', '같은 무늬 5장'],
      ['스트레이트', '숫자 5장 연속'],
      ['트리플', '같은 숫자 3장'],
      ['투 페어', '페어 2개'],
      ['원 페어', '같은 숫자 2장'],
      ['하이카드', '아무것도 없을 때 가장 높은 카드']
    ];
    $('#rankList').innerHTML = items.map(([n, d], i) =>
      `<li><span class="rk">${i + 1}</span><div><strong>${n}</strong><span>${d}</span></div></li>`).join('');
  }

  document.addEventListener('DOMContentLoaded', init);

  // 페이지 떠날 때 정리
  window.addEventListener('pagehide', () => { try { Net.close(); } catch (e) {} });
})();
